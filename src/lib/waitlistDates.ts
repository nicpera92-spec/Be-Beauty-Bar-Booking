/** Pure waitlist date helpers — safe to import from client components. */

export type WaitlistDatePreference = {
  preferredDate: string;
  preferredDateEnd: string | null;
  notifyEarliest: boolean;
};

/** Inclusive end of the customer's requested date range. */
export function waitlistRangeEnd(entry: WaitlistDatePreference): string {
  if (entry.preferredDateEnd && entry.preferredDateEnd >= entry.preferredDate) {
    return entry.preferredDateEnd;
  }
  return entry.preferredDate;
}

export function waitlistHasExplicitRange(entry: WaitlistDatePreference): boolean {
  return Boolean(entry.preferredDateEnd && entry.preferredDateEnd > entry.preferredDate);
}

export function formatWaitlistDateRange(
  entry: WaitlistDatePreference,
  formatDate: (dateStr: string) => string
): string {
  if (waitlistHasExplicitRange(entry)) {
    return `${formatDate(entry.preferredDate)} – ${formatDate(waitlistRangeEnd(entry))}`;
  }
  if (entry.notifyEarliest) {
    return `${formatDate(entry.preferredDate)} · earlier dates too`;
  }
  return formatDate(entry.preferredDate);
}

function londonDateStr(at: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

function londonTimeStr(at: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(at);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

/** True when this appointment start is already in the past in UK time. */
export function waitlistAppointmentIsPast(
  date: string,
  startTime: string,
  at: Date = new Date()
): boolean {
  const today = londonDateStr(at);
  if (date < today) return true;
  if (date > today) return false;
  return startTime < londonTimeStr(at);
}
