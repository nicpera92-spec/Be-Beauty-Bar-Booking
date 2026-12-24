import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMaster, verifyAdminRequest } from "@/lib/auth";
import { blacklistCustomer, loadBlacklistEntries } from "@/lib/customerBlacklist";
import { buildHistoryFilter } from "@/lib/customerHistory";

export const dynamic = "force-dynamic";

function serialize(entry: {
  id: string;
  customerName: string;
  emails: string[];
  phones: string[];
  createdAt: Date;
}) {
  return {
    id: entry.id,
    customerName: entry.customerName,
    emails: entry.emails,
    phones: entry.phones,
    createdAt: entry.createdAt,
  };
}

/** Owner: list blacklisted customers. */
export async function GET(req: NextRequest) {
  const staff = await verifyAdminRequest(req);
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const master = await requireMaster(req);
  if (!master) {
    return NextResponse.json({ error: "Only the owner can manage the blacklist" }, { status: 403 });
  }

  try {
    const entries = await loadBlacklistEntries();
    return NextResponse.json({ entries: entries.map(serialize) });
  } catch (e) {
    console.error("blacklist GET:", e);
    return NextResponse.json({ error: "Could not load the blacklist" }, { status: 500 });
  }
}

/** Owner: blacklist a customer by email and/or phone. */
export async function POST(req: NextRequest) {
  const staff = await verifyAdminRequest(req);
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const master = await requireMaster(req);
  if (!master) {
    return NextResponse.json({ error: "Only the owner can manage the blacklist" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const bookingId = typeof body?.bookingId === "string" ? body.bookingId.trim() : "";

  let customerName = typeof body?.customerName === "string" ? body.customerName : "";
  let email = typeof body?.customerEmail === "string" ? body.customerEmail : null;
  let phone = typeof body?.customerPhone === "string" ? body.customerPhone : null;

  if (bookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { customerName: true, customerEmail: true, customerPhone: true },
    });
    if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    customerName = customerName.trim() || booking.customerName;
    email = email?.trim() || booking.customerEmail;
    phone = phone?.trim() || booking.customerPhone;
  }

  const filter = buildHistoryFilter({ email, phone, name: customerName });
  if (!filter?.email && !filter?.phone) {
    return NextResponse.json(
      { error: "This customer needs an email or phone number before they can be blacklisted." },
      { status: 400 }
    );
  }

  try {
    const entry = await blacklistCustomer({
      customerName: customerName || "Customer",
      email: filter.email,
      phone: filter.phone,
    });
    return NextResponse.json({ entry: serialize(entry) });
  } catch (e) {
    console.error("blacklist POST:", e);
    const message =
      e instanceof Error && e.message.startsWith("Add an email or phone")
        ? e.message
        : "Could not save the blacklist. Please try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
