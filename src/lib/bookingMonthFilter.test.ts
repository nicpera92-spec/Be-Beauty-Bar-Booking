import assert from "node:assert/strict";
import { eachDayOfInterval, format, parse } from "date-fns";
import { filterMonthsWithBookableDays, monthHasBookableDay } from "./bookingMonthFilter";

function daysIn(from: string, to: string): Date[] {
  return eachDayOfInterval({
    start: parse(from, "yyyy-MM-dd", new Date()),
    end: parse(to, "yyyy-MM-dd", new Date()),
  });
}

const january = daysIn("2027-01-01", "2027-01-31");
const february = daysIn("2027-02-01", "2027-02-28");

const availability: Record<string, boolean> = {};
for (const d of [...january, ...february]) {
  const key = format(d, "yyyy-MM-dd");
  // January has open slots; February has none (fully booked / closed).
  availability[key] = key.startsWith("2027-01");
}

assert.equal(
  monthHasBookableDay(january, {
    minBookableDateStr: "2026-12-20",
    availability,
  }),
  true,
  "January with open slots is bookable"
);

assert.equal(
  monthHasBookableDay(february, {
    minBookableDateStr: "2026-12-20",
    availability,
  }),
  false,
  "February with no open slots is not bookable"
);

const months: [string, Date[]][] = [
  ["January 2027", january],
  ["February 2027", february],
];

const visible = filterMonthsWithBookableDays(months, {
  minBookableDateStr: "2026-12-20",
  availability,
});

assert.deepEqual(
  visible.map(([title]) => title),
  ["January 2027"],
  "empty February is hidden; January with slots remains"
);

assert.equal(
  monthHasBookableDay(february, {
    minBookableDateStr: "2026-12-20",
    waitlistAccessDate: "2027-02-10",
    availability: { ...availability, "2027-02-10": true },
  }),
  true,
  "waitlist access day can keep an otherwise empty month"
);

console.log("bookingMonthFilter.test.ts: ok");
