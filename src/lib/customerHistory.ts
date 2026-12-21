import { addDays, format, parse } from "date-fns";
import { normalizeContactEmail, normalizeContactPhone } from "@/lib/rebookReminder";
import { businessDateStr } from "@/lib/business-time";

export const CUSTOMER_HISTORY_LIMIT = 100;

export type HistoryRangeKey = "all" | "30d" | "90d" | "1y";

export const HISTORY_RANGE_OPTIONS: Array<{ value: HistoryRangeKey; label: string }> = [
  { value: "all", label: "All time" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "1y", label: "Last year" },
];

export type CustomerHistoryFilter = {
  email: string | null;
  phone: string | null;
  name: string | null;
};

/** Collapse whitespace and lowercase for exact name matching. */
export function normalizeCustomerName(name: string | null | undefined): string | null {
  if (!name?.trim()) return null;
  const normalized = name.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized || null;
}

export function parseHistoryRange(raw: string | null | undefined): HistoryRangeKey {
  if (raw === "30d" || raw === "90d" || raw === "1y" || raw === "all") return raw;
  return "all";
}

/** Inclusive lower bound on booking.date (yyyy-MM-dd), or null for all time. */
export function historyRangeStartDate(
  range: HistoryRangeKey,
  today: string = businessDateStr()
): string | null {
  if (range === "all") return null;
  const days = range === "30d" ? 30 : range === "90d" ? 90 : 365;
  const start = addDays(parse(today, "yyyy-MM-dd", new Date()), -days);
  return format(start, "yyyy-MM-dd");
}

export function buildHistoryFilter(input: {
  email?: string | null;
  phone?: string | null;
  name?: string | null;
}): CustomerHistoryFilter | null {
  const email = normalizeContactEmail(input.email);
  const phone = normalizeContactPhone(input.phone);
  const name = normalizeCustomerName(input.name);
  if (!email && !phone && !name) return null;
  return { email, phone, name };
}

/**
 * Common phone spellings so DB `OR` can narrow candidates before E.164 normalize.
 * Always re-check with normalizeContactPhone in memory.
 */
export function phoneLookupVariants(phone: string | null | undefined): string[] {
  const e164 = normalizeContactPhone(phone);
  if (!e164) {
    const trimmed = phone?.trim();
    return trimmed ? [trimmed] : [];
  }
  const digits = e164.replace(/\D/g, "");
  const national = digits.startsWith("44") && digits.length > 2 ? digits.slice(2) : digits;
  const local = national.startsWith("0") ? national : `0${national}`;
  return Array.from(
    new Set(
      [e164, `+${digits}`, digits, local, national, phone?.trim()].filter(
        (v): v is string => Boolean(v)
      )
    )
  );
}

export function bookingMatchesHistoryFilter(
  booking: {
    customerEmail: string | null;
    customerPhone: string | null;
    customerName: string;
  },
  filter: CustomerHistoryFilter
): boolean {
  const email = normalizeContactEmail(booking.customerEmail);
  if (filter.email && email && email === filter.email) return true;
  const phone = normalizeContactPhone(booking.customerPhone);
  if (filter.phone && phone && phone === filter.phone) return true;
  const name = normalizeCustomerName(booking.customerName);
  if (filter.name && name && name === filter.name) return true;
  return false;
}
