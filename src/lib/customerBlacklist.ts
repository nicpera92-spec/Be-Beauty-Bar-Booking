import { prisma } from "@/lib/prisma";
import {
  normalizeContactEmail,
  normalizeContactPhone,
  phoneLookupVariants,
} from "@/lib/customerHistory";

/** Shown to the customer. Ordinary booking wording, with no hint they are blocked. */
export const BLACKLIST_BOOKING_ERROR = "This time slot is no longer available. Please choose another.";
export const BLACKLIST_WAITLIST_ERROR = "Could not join the waiting list. Please try again later.";
export const BLACKLIST_RESCHEDULE_ERROR = "Sorry, that time is no longer available. Please choose another.";
export const BLACKLIST_PAYMENT_ERROR = "Payment could not be started. Please try again.";

export type BlacklistContact = {
  email?: string | null;
  phone?: string | null;
};

export type BlacklistEntryContacts = {
  emails: string[];
  phones: string[];
};

export function uniqueNormalizedEmails(values: Array<string | null | undefined>): string[] {
  const emails = new Set<string>();
  for (const value of values) {
    const email = normalizeContactEmail(value);
    if (email) emails.add(email);
  }
  return Array.from(emails);
}

export function uniqueNormalizedPhones(values: Array<string | null | undefined>): string[] {
  const phones = new Set<string>();
  for (const value of values) {
    const phone = normalizeContactPhone(value);
    if (phone) phones.add(phone);
  }
  return Array.from(phones);
}

/** True when the booking email or phone is on this blacklist row. Name is never used. */
export function contactMatchesBlacklist(
  contact: BlacklistContact,
  entry: BlacklistEntryContacts
): boolean {
  const email = normalizeContactEmail(contact.email);
  if (email && entry.emails.some((stored) => normalizeContactEmail(stored) === email)) {
    return true;
  }
  const phone = normalizeContactPhone(contact.phone);
  if (phone && entry.phones.some((stored) => normalizeContactPhone(stored) === phone)) {
    return true;
  }
  return false;
}

export function contactsOverlap(a: BlacklistEntryContacts, b: BlacklistEntryContacts): boolean {
  const emails = new Set(uniqueNormalizedEmails(a.emails));
  if (uniqueNormalizedEmails(b.emails).some((email) => emails.has(email))) return true;
  const phones = new Set(uniqueNormalizedPhones(a.phones));
  return uniqueNormalizedPhones(b.phones).some((phone) => phones.has(phone));
}

export function mergeBlacklistContacts(
  a: BlacklistEntryContacts,
  b: BlacklistEntryContacts
): BlacklistEntryContacts {
  return {
    emails: uniqueNormalizedEmails([...a.emails, ...b.emails]),
    phones: uniqueNormalizedPhones([...a.phones, ...b.phones]),
  };
}

/**
 * Bookings that belong to this person by email or phone. Name-only matches are ignored
 * so two customers with the same name are not blocked together.
 */
export function bookingSharesContact(
  booking: { customerEmail: string | null; customerPhone: string | null },
  contact: BlacklistContact
): boolean {
  const email = normalizeContactEmail(contact.email);
  const bookingEmail = normalizeContactEmail(booking.customerEmail);
  if (email && bookingEmail && email === bookingEmail) return true;
  const phone = normalizeContactPhone(contact.phone);
  const bookingPhone = normalizeContactPhone(booking.customerPhone);
  if (phone && bookingPhone && phone === bookingPhone) return true;
  return false;
}

function asContactList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export async function loadBlacklistEntries() {
  const rows = await prisma.customerBlacklist.findMany({
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => ({
    ...row,
    emails: uniqueNormalizedEmails(asContactList(row.emails)),
    phones: uniqueNormalizedPhones(asContactList(row.phones)),
  }));
}

export async function findBlacklistEntryForContact(contact: BlacklistContact) {
  const email = normalizeContactEmail(contact.email);
  const phone = normalizeContactPhone(contact.phone);
  if (!email && !phone) return null;
  const entries = await loadBlacklistEntries();
  return entries.find((entry) => contactMatchesBlacklist({ email, phone }, entry)) ?? null;
}

export async function isCustomerBlacklisted(contact: BlacklistContact): Promise<boolean> {
  try {
    return Boolean(await findBlacklistEntryForContact(contact));
  } catch (e) {
    // If the table is not migrated yet, keep public booking working.
    console.error("Could not check customer blacklist:", e);
    return false;
  }
}

async function collectKnownContacts(contact: BlacklistContact): Promise<BlacklistEntryContacts> {
  const email = normalizeContactEmail(contact.email);
  const phone = normalizeContactPhone(contact.phone);
  const or: Array<Record<string, unknown>> = [];
  if (email) {
    or.push({ customerEmail: { equals: email, mode: "insensitive" } });
  }
  for (const variant of phoneLookupVariants(phone)) {
    or.push({ customerPhone: variant });
    or.push({ customerPhone: { contains: variant.replace(/^\+/, "") } });
  }

  const emails = uniqueNormalizedEmails([email]);
  const phones = uniqueNormalizedPhones([phone]);
  if (or.length === 0) return { emails, phones };

  const candidates = await prisma.booking.findMany({
    where: { OR: or },
    select: { customerEmail: true, customerPhone: true },
    take: 500,
  });
  for (const booking of candidates) {
    if (!bookingSharesContact(booking, { email, phone })) continue;
    const bookingEmail = normalizeContactEmail(booking.customerEmail);
    const bookingPhone = normalizeContactPhone(booking.customerPhone);
    if (bookingEmail) emails.push(bookingEmail);
    if (bookingPhone) phones.push(bookingPhone);
  }
  return {
    emails: uniqueNormalizedEmails(emails),
    phones: uniqueNormalizedPhones(phones),
  };
}

async function removeWaitlistEntriesForContacts(contacts: BlacklistEntryContacts) {
  const active = await prisma.waitingListEntry.findMany({
    where: { status: "active" },
    select: { id: true, customerEmail: true, customerPhone: true },
  });
  const ids = active
    .filter((entry) =>
      contactMatchesBlacklist(
        { email: entry.customerEmail, phone: entry.customerPhone },
        contacts
      )
    )
    .map((entry) => entry.id);
  if (ids.length === 0) return;
  await prisma.waitingListEntry.updateMany({
    where: { id: { in: ids } },
    data: { status: "expired" },
  });
}

export async function blacklistCustomer(input: {
  customerName: string;
  email?: string | null;
  phone?: string | null;
}) {
  const name = input.customerName.trim() || "Customer";
  const collected = await collectKnownContacts({ email: input.email, phone: input.phone });
  if (collected.emails.length === 0 && collected.phones.length === 0) {
    throw new Error("Add an email or phone number before blacklisting this customer.");
  }

  const existing = await loadBlacklistEntries();
  const overlapping = existing.filter((entry) => contactsOverlap(entry, collected));
  let saved;
  if (overlapping.length === 0) {
    saved = await prisma.customerBlacklist.create({
      data: {
        customerName: name,
        emails: collected.emails,
        phones: collected.phones,
      },
    });
    saved = {
      ...saved,
      emails: collected.emails,
      phones: collected.phones,
    };
  } else {
    const [primary, ...extras] = overlapping;
    const merged = overlapping.reduce(
      (acc, entry) => mergeBlacklistContacts(acc, entry),
      collected
    );
    saved = await prisma.customerBlacklist.update({
      where: { id: primary.id },
      data: {
        customerName: name,
        emails: merged.emails,
        phones: merged.phones,
      },
    });
    saved = {
      ...saved,
      emails: merged.emails,
      phones: merged.phones,
    };
    if (extras.length > 0) {
      await prisma.customerBlacklist.deleteMany({
        where: { id: { in: extras.map((entry) => entry.id) } },
      });
    }
  }

  await removeWaitlistEntriesForContacts({ emails: saved.emails, phones: saved.phones });
  return saved;
}

export async function removeBlacklistEntry(id: string) {
  await prisma.customerBlacklist.delete({ where: { id } });
}
