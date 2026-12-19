import { format } from "date-fns";

/** True when the month has at least one non-past day with an open appointment slot. */
export function monthHasBookableDay(
  monthDates: Date[],
  opts: {
    minBookableDateStr: string;
    waitlistAccessDate?: string | null;
    availability: Record<string, boolean>;
  }
): boolean {
  const { minBookableDateStr, waitlistAccessDate = null, availability } = opts;
  return monthDates.some((d) => {
    const dateStr = format(d, "yyyy-MM-dd");
    const isPast = dateStr < minBookableDateStr && dateStr !== waitlistAccessDate;
    const hasSlots = availability[dateStr] ?? false;
    return !isPast && hasSlots;
  });
}

/** Keep only months that have at least one bookable appointment day. */
export function filterMonthsWithBookableDays<T extends [string, Date[]]>(
  months: T[],
  opts: {
    minBookableDateStr: string;
    waitlistAccessDate?: string | null;
    availability: Record<string, boolean>;
  }
): T[] {
  return months.filter(([, monthDates]) => monthHasBookableDay(monthDates, opts));
}
