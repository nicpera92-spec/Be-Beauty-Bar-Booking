import assert from "node:assert/strict";
import { eachDayOfInterval, parse } from "date-fns";
import {
  bookingMonthKey,
  filterVisibleBookingMonths,
  isBookingMonthVisible,
  normalizeHiddenBookingMonths,
  setBookingMonthHidden,
} from "./bookingMonthFilter";

function daysIn(from: string, to: string): Date[] {
  return eachDayOfInterval({
    start: parse(from, "yyyy-MM-dd", new Date()),
    end: parse(to, "yyyy-MM-dd", new Date()),
  });
}

const january = daysIn("2027-01-01", "2027-01-31");
const february = daysIn("2027-02-01", "2027-02-28");
const march = daysIn("2027-03-01", "2027-03-31");

assert.equal(bookingMonthKey(january[0]!), "2027-01");
assert.equal(bookingMonthKey(february[0]!), "2027-02");

assert.deepEqual(normalizeHiddenBookingMonths(null), []);
assert.deepEqual(normalizeHiddenBookingMonths(undefined), []);
assert.deepEqual(normalizeHiddenBookingMonths("2027-02"), []);
assert.deepEqual(
  normalizeHiddenBookingMonths(["2027-02", "bad", "2027-02", " 2027-03 ", 12]),
  ["2027-02", "2027-03"],
  "keeps unique valid yyyy-MM keys"
);

assert.equal(isBookingMonthVisible("2027-02", []), true, "default visible");
assert.equal(isBookingMonthVisible("2027-02", null), true, "null = all visible");
assert.equal(isBookingMonthVisible("2027-02", ["2027-02"]), false, "explicitly hidden");
assert.equal(isBookingMonthVisible("2027-01", ["2027-02"]), true, "other months stay visible");

const months: [string, Date[]][] = [
  ["January 2027", january],
  ["February 2027", february],
  ["March 2027", march],
];

assert.deepEqual(
  filterVisibleBookingMonths(months, []).map(([title]) => title),
  ["January 2027", "February 2027", "March 2027"],
  "empty hidden list shows every month (including empty ones)"
);

assert.deepEqual(
  filterVisibleBookingMonths(months, ["2027-02"]).map(([title]) => title),
  ["January 2027", "March 2027"],
  "admin-hidden February is removed; others remain"
);

assert.deepEqual(
  setBookingMonthHidden([], "2027-02", true),
  ["2027-02"],
  "hiding adds the month key"
);
assert.deepEqual(
  setBookingMonthHidden(["2027-02"], "2027-02", false),
  [],
  "showing removes the month key"
);
assert.deepEqual(
  setBookingMonthHidden(["2027-02"], "2027-02", true),
  ["2027-02"],
  "hiding twice is idempotent"
);

console.log("bookingMonthFilter.test.ts: ok");
