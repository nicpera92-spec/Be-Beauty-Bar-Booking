/**
 * Who cancelled a booking. Stored on Booking.cancelledBy at cancel time.
 * Older rows may be null; customerCancelledAt is a legacy customer-only signal.
 */
export type CancelledByRole = "customer" | "technician" | "owner" | "system";

export const CANCELLED_BY_ROLES: CancelledByRole[] = [
  "customer",
  "technician",
  "owner",
  "system",
];

export function isCancelledByRole(value: unknown): value is CancelledByRole {
  return typeof value === "string" && (CANCELLED_BY_ROLES as string[]).includes(value);
}

/** Human label for admin Cancelled cards (e.g. "Customer", "Technician"). */
export function cancelledByDisplayLabel(
  cancelledBy: string | null | undefined,
  customerCancelledAt?: Date | string | null
): string {
  const role = isCancelledByRole(cancelledBy) ? cancelledBy : null;
  if (role === "customer") return "Customer";
  if (role === "technician") return "Technician";
  if (role === "owner") return "Owner";
  if (role === "system") return "Automatic";
  // Legacy: only customer self-cancel stamped a timestamp.
  if (customerCancelledAt) return "Customer";
  return "Unknown";
}

/** Sentence for cancelled booking cards (e.g. "Cancelled by technician"). */
export function cancelledByInlinePhrase(
  cancelledBy: string | null | undefined,
  customerCancelledAt?: Date | string | null
): string {
  const who = cancelledByDisplayLabel(cancelledBy, customerCancelledAt);
  if (who === "Automatic") return "Cancelled automatically (deposit expired)";
  if (who === "Unknown") return "Cancelled by unknown";
  return `Cancelled by ${who.toLowerCase()}`;
}
