"use client";

import { useCallback, useEffect, useState } from "react";

type BlacklistEntry = {
  id: string;
  customerName: string;
  emails: string[];
  phones: string[];
  createdAt: string;
};

export default function BlacklistedCustomersPanel({
  getAuthHeaders,
}: {
  getAuthHeaders: () => Record<string, string>;
}) {
  const [entries, setEntries] = useState<BlacklistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    fetch("/api/admin/customers/blacklist", {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Could not load blacklist");
        setEntries(Array.isArray(data.entries) ? data.entries : []);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load blacklist");
      })
      .finally(() => setLoading(false));
  }, [getAuthHeaders]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = (entry: BlacklistEntry) => {
    if (!confirm(`Allow ${entry.customerName} to book online again?`)) return;
    setBusyId(entry.id);
    setError(null);
    fetch(`/api/admin/customers/blacklist/${encodeURIComponent(entry.id)}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Could not update blacklist");
        setEntries((current) => current.filter((row) => row.id !== entry.id));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not update blacklist");
      })
      .finally(() => setBusyId(null));
  };

  return (
    <div className="pt-3 border-t border-slate-100 space-y-2">
      <div>
        <p className="text-sm font-medium text-charcoal">Blacklisted customers</p>
        <p className="text-xs text-charcoal/55 mt-0.5">
          These people cannot book online. They are not told they are blocked. Open a customer&apos;s
          booking history to add someone.
        </p>
      </div>
      {loading && <p className="text-sm text-charcoal/50">Loading…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!loading && entries.length === 0 && (
        <p className="text-sm text-charcoal/50">No one is blacklisted.</p>
      )}
      {!loading &&
        entries.map((entry) => {
          const contacts = [...entry.phones, ...entry.emails].filter(Boolean);
          return (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/30 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-charcoal truncate">{entry.customerName}</p>
                {contacts.length > 0 && (
                  <p className="text-xs text-charcoal/55 truncate">{contacts.join(" · ")}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => remove(entry)}
                disabled={busyId === entry.id}
                className="text-xs text-navy hover:underline disabled:opacity-50"
              >
                {busyId === entry.id ? "Removing…" : "Remove"}
              </button>
            </div>
          );
        })}
    </div>
  );
}
