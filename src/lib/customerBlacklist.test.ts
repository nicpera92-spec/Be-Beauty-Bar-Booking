import assert from "node:assert/strict";
import {
  bookingSharesContact,
  contactMatchesBlacklist,
  contactsOverlap,
  mergeBlacklistContacts,
  uniqueNormalizedEmails,
  uniqueNormalizedPhones,
  BLACKLIST_BOOKING_ERROR,
  BLACKLIST_RESCHEDULE_ERROR,
} from "./customerBlacklist";

assert.deepEqual(uniqueNormalizedEmails([" Marti@iCloud.com ", "", null]), ["marti@icloud.com"]);
assert.deepEqual(uniqueNormalizedPhones(["07746731363", "+44 7746 731363"]), ["+447746731363"]);

const entry = {
  emails: ["marti2007lye@icloud.com"],
  phones: ["+447746731363"],
};

assert.ok(
  contactMatchesBlacklist({ email: "MARTI2007LYE@icloud.com", phone: null }, entry),
  "email match is case-insensitive"
);
assert.ok(
  contactMatchesBlacklist({ email: null, phone: "07746 731363" }, entry),
  "UK phone formats match"
);
assert.ok(
  !contactMatchesBlacklist({ email: "other@example.com", phone: "07000000000" }, entry),
  "unrelated contacts are not blocked"
);
assert.ok(
  !contactMatchesBlacklist({ email: null, phone: null }, entry),
  "missing contacts are not blocked"
);

assert.ok(
  bookingSharesContact(
    { customerEmail: null, customerPhone: "+447746731363" },
    { email: "marti2007lye@icloud.com", phone: "07746731363" }
  ),
  "same phone links another booking"
);
assert.ok(
  !bookingSharesContact(
    { customerEmail: "someone@example.com", customerPhone: "07111222333" },
    { email: "marti2007lye@icloud.com", phone: "07746731363" }
  ),
  "name is not used; different contacts stay separate"
);

assert.ok(
  contactsOverlap(entry, { emails: [], phones: ["07746731363"] }),
  "overlap by phone"
);
assert.ok(
  !contactsOverlap(entry, { emails: ["new@example.com"], phones: ["07000000000"] }),
  "no overlap"
);

assert.deepEqual(
  mergeBlacklistContacts(entry, { emails: ["alt@example.com"], phones: ["07746731363"] }),
  { emails: ["marti2007lye@icloud.com", "alt@example.com"], phones: ["+447746731363"] }
);

assert.equal(
  BLACKLIST_BOOKING_ERROR.toLowerCase().includes("blacklist"),
  false,
  "customer booking failure stays generic"
);
assert.equal(
  BLACKLIST_BOOKING_ERROR.toLowerCase().includes("please choose another"),
  false,
  "customer booking failure does not invite another slot"
);
assert.equal(
  BLACKLIST_RESCHEDULE_ERROR.toLowerCase().includes("please choose another"),
  false,
  "customer reschedule failure does not invite another slot"
);

console.log("customerBlacklist.test.ts: ok");
