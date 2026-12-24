import { addDays, format, parse } from "date-fns";
import { formatUKPhoneToE164 } from "@/lib/sms";
import { businessDateStr } from "@/lib/business-time";
import { historyRangeDays, type HistoryRangeKey } from "@/lib/customerHistoryRange";

export {
  HISTORY_RANGE_OPTIONS,
  parseHistoryRange,
  historyRangeDays,
  type HistoryRangeKey,
} from "@/lib/customerHistoryRange";

export const CUSTOMER_HISTORY_LIMIT = 100;

export type CustomerHistoryFilter = {
  email: string | null;
  phone: string | null;
  name: string | null;
};

export function normalizeContactEmail(email: string | null | undefined): string | null {
  if (!email?.trim()) return null;
  return email.trim().toLowerCase();
}

export function normalizeContactPhone(phone: string | null | undefined): string | null {
  if (!phone?.trim()) return null;
  try {
    const e164 = formatUKPhoneToE164(phone.trim());
    return e164 || null;
  } catch {
    return null;
  }
}

/** Collapse whitespace and lowercase for exact name matching. */
export function normalizeCustomerName(name: string | null | undefined): string | null {
  if (!name?.trim()) return null;
  const normalized = name.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized || null;
}

/** Inclusive lower bound on booking.date (yyyy-MM-dd), or null for all time. */
export function historyRangeStartDate(
  range: HistoryRangeKey,
  today: string = businessDateStr()
): string | null {
  const days = historyRangeDays(range);
  if (days === null) return null;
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
