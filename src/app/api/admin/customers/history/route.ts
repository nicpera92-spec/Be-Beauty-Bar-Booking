import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminRequest } from "@/lib/auth";
import {
  CUSTOMER_HISTORY_LIMIT,
  bookingMatchesHistoryFilter,
  buildHistoryFilter,
  historyRangeStartDate,
  parseHistoryRange,
  phoneLookupVariants,
  type CustomerHistoryFilter,
} from "@/lib/customerHistory";
import { findBlacklistEntryForContact } from "@/lib/customerBlacklist";

export const dynamic = "force-dynamic";

function prismaContactOr(filter: CustomerHistoryFilter): Array<Record<string, unknown>> {
  const or: Array<Record<string, unknown>> = [];
  if (filter.email) {
    or.push({ customerEmail: { equals: filter.email, mode: "insensitive" } });
  }
  for (const variant of phoneLookupVariants(filter.phone)) {
    or.push({ customerPhone: variant });
    or.push({ customerPhone: { contains: variant.replace(/^\+/, "") } });
  }
  if (filter.name) {
    or.push({ customerName: { equals: filter.name, mode: "insensitive" } });
    // First token catches spacing/casing variants; in-memory normalize does the exact match.
    const firstToken = filter.name.split(" ")[0];
    if (firstToken && firstToken.length >= 2) {
      or.push({ customerName: { contains: firstToken, mode: "insensitive" } });
    }
  }
  return or;
}

/** Admin: all service types for a customer matched by email OR phone OR exact name. */
export async function GET(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const bookingId = req.nextUrl.searchParams.get("bookingId")?.trim() || null;
  const range = parseHistoryRange(req.nextUrl.searchParams.get("range"));
  const rangeFrom = historyRangeStartDate(range);

  let filter = buildHistoryFilter({
    email: req.nextUrl.searchParams.get("email"),
    phone: req.nextUrl.searchParams.get("phone"),
    name: req.nextUrl.searchParams.get("name"),
  });
  let seedName: string | null = null;

  if (bookingId) {
    const seed = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        customerName: true,
        customerEmail: true,
        customerPhone: true,
        technicianId: true,
      },
    });
    if (!seed) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    if (admin.role === "technician" && admin.technicianId && seed.technicianId !== admin.technicianId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }
    seedName = seed.customerName;
    filter = buildHistoryFilter({
      email: seed.customerEmail,
      phone: seed.customerPhone,
      name: seed.customerName,
    });
    if (!filter) {
      return NextResponse.json({
        customerName: seed.customerName,
        customerEmail: seed.customerEmail,
        customerPhone: seed.customerPhone,
        range,
        bookings: [],
        blacklisted: false,
        blacklistId: null,
      });
    }
  }

  if (!filter) {
    return NextResponse.json({ error: "email, phone, name, or bookingId required" }, { status: 400 });
  }

  const or = prismaContactOr(filter);
  const blacklist =
    admin.role === "master"
      ? await findBlacklistEntryForContact({ email: filter.email, phone: filter.phone }).catch((e) => {
          console.error("Could not load blacklist:", e);
          return null;
        })
      : null;

  if (or.length === 0) {
    return NextResponse.json({
      customerName: seedName,
      customerEmail: filter.email,
      customerPhone: filter.phone,
      range,
      bookings: [],
      blacklisted: Boolean(blacklist),
      blacklistId: blacklist?.id ?? null,
    });
  }

  const candidates = await prisma.booking.findMany({
    where: {
      AND: [
        { OR: or },
        ...(rangeFrom ? [{ date: { gte: rangeFrom } }] : []),
      ],
    },
    include: {
      service: { select: { name: true, category: true } },
      technician: { select: { name: true } },
    },
    orderBy: [{ date: "desc" }, { startTime: "desc" }],
    // Broad enough for phone-variant false positives; final list is matched + capped.
    take: 500,
  });

  const bookings = candidates
    .filter((b) => bookingMatchesHistoryFilter(b, filter!))
    .slice(0, CUSTOMER_HISTORY_LIMIT)
    .map((b) => ({
      id: b.id,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      notes: b.notes,
      cancelledBy: b.cancelledBy,
      customerCancelledAt: b.customerCancelledAt,
      customerName: b.customerName,
      serviceName: b.service.name,
      serviceCategory: b.service.category,
      technicianName: b.technician.name,
      depositAmount: b.depositAmount,
      rescheduleCount: b.rescheduleCount,
      rescheduledAt: b.rescheduledAt,
      createdAt: b.createdAt,
    }));

  const latestName = bookings[0]?.customerName ?? seedName;

  return NextResponse.json({
    customerName: latestName,
    customerEmail: filter.email,
    customerPhone: filter.phone,
    range,
    bookings,
    blacklisted: Boolean(blacklist),
    blacklistId: blacklist?.id ?? null,
  });
}
