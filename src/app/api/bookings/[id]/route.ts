import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendBookingConfirmationEmails, sendManualCancellationEmails } from "@/lib/email";
import { verifyAdminRequest } from "@/lib/auth";
import type { CancelledByRole } from "@/lib/cancelledBy";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { id } = params;
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: { service: true },
  });
  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  return NextResponse.json(booking);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = params;
  const body = await req.json();
  const { status } = body;

  if (!status || !["pending_deposit", "confirmed", "cancelled"].includes(status)) {
    return NextResponse.json(
      { error: "Invalid status. Use: pending_deposit | confirmed | cancelled" },
      { status: 400 }
    );
  }

  const before = await prisma.booking.findUnique({
    where: { id },
    select: { status: true, certificateItemId: true },
  });
  if (before?.certificateItemId && before.status === "cancelled" && status !== "cancelled") {
    const { reclaimCertificateItemForBooking } = await import("@/lib/giftVouchers");
    if (!(await reclaimCertificateItemForBooking(id))) {
      return NextResponse.json(
        { error: "This booking's gift certificate treatment has been used for another booking since." },
        { status: 409 }
      );
    }
  }
  const staffCancelRole: CancelledByRole =
    admin.role === "technician" ? "technician" : "owner";
  const booking = await prisma.booking.update({
    where: { id },
    data: {
      status,
      ...(status === "cancelled" && before?.status !== "cancelled"
        ? { cancelledBy: staffCancelRole }
        : {}),
    },
    include: { service: true },
  });

  // A deposit that was never paid by card means the voucher part was never "spent".
  if (status === "cancelled" && before?.status === "pending_deposit") {
    const { restoreVoucherForBooking } = await import("@/lib/giftVouchers");
    await restoreVoucherForBooking(id, "Returned – booking cancelled before deposit was paid");
  }
  if (status === "cancelled" && before?.certificateItemId) {
    const { releaseCertificateItemForBooking } = await import("@/lib/giftVouchers");
    await releaseCertificateItemForBooking(id, "Returned – booking cancelled by the salon");
  }

  if (status === "confirmed") {
    const r = await sendBookingConfirmationEmails(id);
    if (!r.ok) console.error("Failed to send confirmation emails:", r.error);
  }

  if (status === "cancelled") {
    if (before?.status !== "cancelled") {
      const { restoreWaitlistAfterCancelledBooking } = await import("@/lib/waitlist");
      await restoreWaitlistAfterCancelledBooking({
        serviceId: booking.serviceId,
        technicianId: booking.technicianId,
        customerEmail: booking.customerEmail,
        customerPhone: booking.customerPhone,
        date: booking.date,
      });
    }
    const r = await sendManualCancellationEmails(id);
    if (!r.ok) console.error("Failed to send cancellation emails:", r.error);
  }

  return NextResponse.json(booking);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = params;
  const booking = await prisma.booking.findUnique({ where: { id } });
  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  if (booking.status !== "cancelled") {
    return NextResponse.json(
      { error: "Only cancelled bookings can be removed" },
      { status: 400 }
    );
  }

  await prisma.booking.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
