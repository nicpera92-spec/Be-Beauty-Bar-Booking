import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminRequest } from "@/lib/auth";
import { normalizeContactEmail, normalizeContactPhone } from "@/lib/rebookReminder";

export const dynamic = "force-dynamic";

const HISTORY_LIMIT = 50;

type ContactFilter = {
  email: string | null;
  phone: string | null;
};

function contactFromParams(emailRaw: string | null, phoneRaw: string | null): ContactFilter | null {
  const email = normalizeContactEmail(emailRaw);
  const phone = normalizeContactPhone(phoneRaw);
  if (!email && !phone) return null;
  return { email, phone };
}

function bookingMatchesFilter(
  booking: { customerEmail: string | null; customerPhone: string | null },
  filter: ContactFilter
): boolean {
  const email = normalizeContactEmail(booking.customerEmail);
  if (filter.email && email && email === filter.email) return true;
  const phone = normalizeContactPhone(booking.customerPhone);
  if (filter.phone && phone && phone === filter.phone) return true;
  return false;
}

/** Admin: past/upcoming bookings for a customer matched by email OR phone. */
export async function GET(req: NextRequest) {
  const admin = await verifyAdminRequest(req);
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const bookingId = req.nextUrl.searchParams.get("bookingId")?.trim() || null;
  let filter = contactFromParams(
    req.nextUrl.searchParams.get("email"),
    req.nextUrl.searchParams.get("phone")
  );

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
    filter = contactFromParams(seed.customerEmail, seed.customerPhone);
    if (!filter) {
      return NextResponse.json({
        customerName: seed.customerName,
        customerEmail: seed.customerEmail,
        customerPhone: seed.customerPhone,
        bookings: [],
      });
    }
  }

  if (!filter) {
    return NextResponse.json({ error: "email, phone, or bookingId required" }, { status: 400 });
  }

  const or: Array<Record<string, unknown>> = [];
  if (filter.email) {
    or.push({ customerEmail: { equals: filter.email, mode: "insensitive" } });
  }
  if (filter.phone) {
    or.push({ customerPhone: { not: null } });
  }

  const candidates = await prisma.booking.findMany({
    where: { OR: or },
    include: {
      service: { select: { name: true } },
      technician: { select: { name: true } },
    },
    orderBy: [{ date: "desc" }, { startTime: "desc" }],
    take: 200,
  });

  const bookings = candidates
    .filter((b) => bookingMatchesFilter(b, filter!))
    .slice(0, HISTORY_LIMIT)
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
      technicianName: b.technician.name,
      depositAmount: b.depositAmount,
      rescheduleCount: b.rescheduleCount,
      rescheduledAt: b.rescheduledAt,
      createdAt: b.createdAt,
    }));

  const latestName = bookings[0]?.customerName ?? null;

  return NextResponse.json({
    customerName: latestName,
    customerEmail: filter.email,
    customerPhone: filter.phone,
    bookings,
  });
}
