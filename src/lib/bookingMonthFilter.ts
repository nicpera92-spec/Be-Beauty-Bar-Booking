import { format } from "date-fns";

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Calendar month key used for admin show/hide (e.g. "2027-02"). */
export function bookingMonthKey(date: Date): string {
  return format(date, "yyyy-MM");
}

/** Normalize persisted JSON into a clean list of yyyy-MM keys. */
export function normalizeHiddenBookingMonths(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const key = item.trim();
    if (!MONTH_KEY_RE.test(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/** Months are visible unless the owner has explicitly hidden them. */
export function isBookingMonthVisible(
  monthKey: string,
  hiddenMonths: readonly string[] | unknown
): boolean {
  const hidden = normalizeHiddenBookingMonths(hiddenMonths);
  return !hidden.includes(monthKey);
}

/**
 * Keep months the owner has not hidden.
 * Month entries are [displayTitle, days]; visibility is keyed by the first day's yyyy-MM.
 */
export function filterVisibleBookingMonths<T extends [string, Date[]]>(
  months: T[],
  hiddenMonths: readonly string[] | unknown
): T[] {
  const hidden = new Set(normalizeHiddenBookingMonths(hiddenMonths));
  return months.filter(([, monthDates]) => {
    const first = monthDates[0];
    if (!first) return false;
    return !hidden.has(bookingMonthKey(first));
  });
}

/** Toggle a month key in the hidden list. visible=true removes it from hidden. */
export function setBookingMonthHidden(
  hiddenMonths: readonly string[] | unknown,
  monthKey: string,
  hidden: boolean
): string[] {
  const current = normalizeHiddenBookingMonths(hiddenMonths);
  if (!MONTH_KEY_RE.test(monthKey)) return current;
  if (hidden) {
    if (current.includes(monthKey)) return current;
    return [...current, monthKey].sort();
  }
  return current.filter((k) => k !== monthKey);
}
