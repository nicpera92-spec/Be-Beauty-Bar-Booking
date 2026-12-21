import assert from "node:assert/strict";
import {
  bookingMatchesHistoryFilter,
  buildHistoryFilter,
  historyRangeStartDate,
  normalizeCustomerName,
  parseHistoryRange,
  phoneLookupVariants,
} from "./customerHistory";

assert.equal(normalizeCustomerName("  Mariana   Silva "), "mariana silva");
assert.equal(normalizeCustomerName("   "), null);

assert.equal(parseHistoryRange(null), "all");
assert.equal(parseHistoryRange("90d"), "90d");
assert.equal(parseHistoryRange("nope"), "all");

assert.equal(historyRangeStartDate("all", "2026-03-21"), null);
assert.equal(historyRangeStartDate("30d", "2026-03-21"), "2026-02-19");
assert.equal(historyRangeStartDate("90d", "2026-03-21"), "2025-12-21");
assert.equal(historyRangeStartDate("1y", "2026-03-21"), "2025-03-21");

const filter = buildHistoryFilter({
  email: " Mariana@Example.com ",
  phone: "07718 933160",
  name: "Mariana Silva",
});
assert.ok(filter);
assert.equal(filter!.email, "mariana@example.com");
assert.equal(filter!.phone, "+447718933160");
assert.equal(filter!.name, "mariana silva");

assert.equal(buildHistoryFilter({ email: null, phone: null, name: "  " }), null);

const variants = phoneLookupVariants("07718933160");
assert.ok(variants.includes("+447718933160"));
assert.ok(variants.includes("07718933160"));
assert.ok(variants.includes("447718933160"));

assert.ok(
  bookingMatchesHistoryFilter(
    { customerEmail: "other@x.com", customerPhone: null, customerName: "Mariana Silva" },
    filter!
  ),
  "name match links bookings across services"
);
assert.ok(
  bookingMatchesHistoryFilter(
    { customerEmail: null, customerPhone: "+44 7718 933160", customerName: "Someone Else" },
    filter!
  ),
  "phone formats match"
);
assert.ok(
  bookingMatchesHistoryFilter(
    { customerEmail: "mariana@example.com", customerPhone: null, customerName: "Alias" },
    filter!
  ),
  "email match"
);
assert.ok(
  !bookingMatchesHistoryFilter(
    { customerEmail: "a@b.com", customerPhone: "07000000000", customerName: "Other Person" },
    filter!
  ),
  "unrelated booking excluded"
);

console.log("customerHistory.test.ts: ok");
