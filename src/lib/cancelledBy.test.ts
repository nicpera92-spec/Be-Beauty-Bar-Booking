import {
  cancelledByDisplayLabel,
  cancelledByInlinePhrase,
  isCancelledByRole,
} from "./cancelledBy";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

assert(isCancelledByRole("customer"), "customer is a role");
assert(isCancelledByRole("technician"), "technician is a role");
assert(isCancelledByRole("owner"), "owner is a role");
assert(isCancelledByRole("system"), "system is a role");
assert(!isCancelledByRole("admin"), "admin is not a stored role");
assert(!isCancelledByRole(null), "null is not a role");

assert(cancelledByDisplayLabel("customer") === "Customer", "customer label");
assert(cancelledByDisplayLabel("technician") === "Technician", "technician label");
assert(cancelledByDisplayLabel("owner") === "Owner", "owner label");
assert(cancelledByDisplayLabel("system") === "Automatic", "system label");
assert(cancelledByDisplayLabel(null) === "Unknown", "null → Unknown");
assert(
  cancelledByDisplayLabel(null, "2026-01-01T00:00:00Z") === "Customer",
  "legacy customerCancelledAt → Customer"
);
assert(
  cancelledByDisplayLabel(undefined, null) === "Unknown",
  "no signals → Unknown"
);

assert(
  cancelledByInlinePhrase("technician") === "Cancelled by technician",
  "technician phrase"
);
assert(
  cancelledByInlinePhrase("customer") === "Cancelled by customer",
  "customer phrase"
);
assert(
  cancelledByInlinePhrase("owner") === "Cancelled by owner",
  "owner phrase"
);
assert(
  cancelledByInlinePhrase("system") === "Cancelled automatically (deposit expired)",
  "system phrase"
);
assert(
  cancelledByInlinePhrase(null) === "Cancelled by unknown",
  "unknown phrase"
);
assert(
  cancelledByInlinePhrase(null, new Date()) === "Cancelled by customer",
  "legacy phrase"
);

console.log("cancelledBy.test.ts: ok");
