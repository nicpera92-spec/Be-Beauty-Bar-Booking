/** Client-safe time-range helpers for customer booking history (no Node/server imports). */

export type HistoryRangeKey = "all" | "30d" | "90d" | "1y";

export const HISTORY_RANGE_OPTIONS: Array<{ value: HistoryRangeKey; label: string }> = [
  { value: "all", label: "All time" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "1y", label: "Last year" },
];

export function parseHistoryRange(raw: string | null | undefined): HistoryRangeKey {
  if (raw === "30d" || raw === "90d" || raw === "1y" || raw === "all") return raw;
  return "all";
}

export function historyRangeDays(range: HistoryRangeKey): number | null {
  if (range === "30d") return 30;
  if (range === "90d") return 90;
  if (range === "1y") return 365;
  return null;
}
