"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatCurrency, formatBookingDateFriendly, formatMadeAt } from "@/lib/format";
import { formatWaitlistDateRange, waitlistAppointmentIsPast } from "@/lib/waitlistDates";
import AdminNav from "@/components/AdminNav";

const ADMIN_TOKEN_KEY = "admin-token";
const ADMIN_ROLE_KEY = "admin-role";
const ADMIN_NAME_KEY = "admin-name";

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const t = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  return t ? { Authorization: `Bearer ${t}` } : {};
}

import { CopyPhoneButton } from "@/components/CopyPhoneButton";
import { RescheduledNote } from "@/components/RescheduledNote";
import {
  CustomerBookingHistoryModal,
  type CustomerHistoryTarget,
} from "@/components/CustomerBookingHistoryModal";
import { cancelledByInlinePhrase } from "@/lib/cancelledBy";

type Booking = {
  id: string;
  service: { name: string };
  technician?: { name: string } | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  date: string;
  startTime: string;
  endTime: string;
  depositAmount: number;
  certificateItemId?: string | null;
  /** Already reviewed on Google: opened our review link, or marked by the owner. */
  customerReviewed?: "link" | "owner" | null;
  balancePaidOnline: boolean;
  status: string;
  notifyByEmail: boolean;
  notifyBySMS: boolean;
  notes: string | null;
  stripeDepositPaymentIntentId: string | null;
  stripeBalancePaymentIntentId: string | null;
  depositRefundedAt: string | null;
  balanceRefundedAt: string | null;
  customerCancelledAt: string | null;
  /** customer | technician | owner | system — null on older cancelled rows */
  cancelledBy?: string | null;
  rescheduleCount?: number;
  rescheduledAt?: string | null;
  createdAt: string;
};

type WaitlistEntry = {
  id: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  notifyByEmail: boolean;
  notifyBySMS: boolean;
  preferredDate: string;
  preferredDateEnd: string | null;
  notifyEarliest: boolean;
  status: string;
  lastNotifiedAt: string | null;
  createdAt: string;
  service: { name: string };
  technician: { name: string };
  matchedBooking: {
    id: string;
    date: string;
    startTime: string;
    status: string;
    serviceName: string;
    createdAt: string;
  } | null;
};

function WaitlistBookingStatus({ entry }: { entry: WaitlistEntry }) {
  const booking = entry.matchedBooking;
  if (!booking) {
    if (!entry.lastNotifiedAt) return null;
    return entry.status === "active" ? (
      <p className="text-xs font-medium text-amber-700 mt-1.5">Not booked yet</p>
    ) : (
      <p className="text-xs font-medium text-charcoal/55 mt-1.5">Notified, didn&apos;t book</p>
    );
  }
  const when = `${formatBookingDateFriendly(booking.date)} at ${booking.startTime}`;
  if (booking.status === "cancelled") {
    return (
      <p className="text-xs font-medium text-charcoal/55 mt-1.5">
        Booked {when}, then cancelled
      </p>
    );
  }
  const afterNotification =
    entry.lastNotifiedAt && booking.createdAt >= entry.lastNotifiedAt;
  return (
    <p className="text-xs font-medium text-green-700 mt-1.5">
      ✓ Booked for {when} · {booking.serviceName}
      {booking.status === "pending_deposit" && " · deposit pending"}
      {afterNotification && " · after being notified"}
      <span className="block font-normal text-charcoal/60 mt-0.5">
        Booked on {formatMadeAt(booking.createdAt)}
      </span>
    </p>
  );
}

type StatusFilter = "confirmed" | "pending_deposit" | "cancelled" | "waitlist";

export default function AdminPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("confirmed");
  const [waitlistEntries, setWaitlistEntries] = useState<WaitlistEntry[]>([]);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [waitlistNotifyBusy, setWaitlistNotifyBusy] = useState(false);
  const [waitlistNotifyResult, setWaitlistNotifyResult] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [dateFilter, setDateFilter] = useState<string>(""); // yyyy-MM-dd; empty = all dates
  const [search, setSearch] = useState("");
  const [monthFilter] = useState<string>("all"); // bookings list shows all time
  const [staffRole, setStaffRole] = useState<"master" | "technician">("master");
  const [staffName, setStaffName] = useState<string | null>(null);
  const [historyTarget, setHistoryTarget] = useState<CustomerHistoryTarget | null>(null);

  useEffect(() => {
    const t = typeof window !== "undefined" ? sessionStorage.getItem(ADMIN_TOKEN_KEY) : null;
    const role = typeof window !== "undefined" ? sessionStorage.getItem(ADMIN_ROLE_KEY) : null;
    const name = typeof window !== "undefined" ? sessionStorage.getItem(ADMIN_NAME_KEY) : null;
    if (t) {
      setToken(t);
      setStaffRole(role === "technician" ? "technician" : "master");
      setStaffName(name);

      // Sync role from server so older sessions (token without admin-role) work.
      fetch("/api/admin/verify-session", {
        headers: { Authorization: `Bearer ${t}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.role) return;
          sessionStorage.setItem(ADMIN_ROLE_KEY, data.role);
          setStaffRole(data.role === "technician" ? "technician" : "master");
          if (data.name) {
            sessionStorage.setItem(ADMIN_NAME_KEY, data.name);
            setStaffName(data.name);
          }
        })
        .catch(() => {});
    } else {
      // Ensure email is cleared if no token exists
      setEmail("");
      setPassword("");
    }
  }, []);

  useEffect(() => {
    if (searchParams.get("tab") === "waitlist") {
      setStatusFilter("waitlist");
    }
  }, [searchParams]);

  const selectStatusFilter = (key: StatusFilter) => {
    setStatusFilter(key);
    if (key === "waitlist") {
      router.replace("/admin?tab=waitlist", { scroll: false });
    } else {
      router.replace("/admin", { scroll: false });
    }
  };

  const refreshWaitlist = () => {
    if (!token || staffRole !== "master") return;
    setWaitlistLoading(true);
    fetch("/api/admin/waitlist", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setWaitlistEntries(Array.isArray(data) ? data : []))
      .catch(() => setWaitlistEntries([]))
      .finally(() => setWaitlistLoading(false));
  };

  const notifyWaitlistNow = () => {
    if (!token || staffRole !== "master") return;
    setWaitlistNotifyBusy(true);
    setWaitlistNotifyResult(null);
    fetch("/api/admin/waitlist/notify", {
      method: "POST",
      headers: getAuthHeaders(),
    })
      .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
      .then(({ ok, data }) => {
        setWaitlistNotifyResult(ok ? data.message : data.error ?? "Could not send notifications");
        if (ok) refreshWaitlist();
      })
      .catch(() => setWaitlistNotifyResult("Request failed"))
      .finally(() => setWaitlistNotifyBusy(false));
  };

  const login = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), password }),
    })
      .then((r) => r.json())
      .then(async (data) => {
        if (data.error) throw new Error(data.error);
        sessionStorage.setItem(ADMIN_TOKEN_KEY, data.token);
        if (data.role) {
          sessionStorage.setItem(ADMIN_ROLE_KEY, data.role);
          setStaffRole(data.role === "technician" ? "technician" : "master");
        }
        if (data.name) {
          sessionStorage.setItem(ADMIN_NAME_KEY, data.name);
          setStaffName(data.name);
        }
        setToken(data.token);
        const bookRes = await fetch("/api/bookings", {
          headers: { Authorization: `Bearer ${data.token}` },
        });
        if (bookRes.status === 401) return [];
        return bookRes.json();
      })
      .then((data) => setBookings(Array.isArray(data) ? data : []))
      .catch((err) => {
        setError(err?.message ?? "Login failed");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!token) return;
    fetch("/api/bookings", { headers: getAuthHeaders() })
      .then((r) => {
        if (r.status === 401) {
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          setToken(null);
          return [];
        }
        return r.json();
      })
      .then((data) => setBookings(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token || staffRole !== "master") return;
    refreshWaitlist();
  }, [token, staffRole]);

  useEffect(() => {
    // Reset pagination when switching tabs / filters
    setPage(1);
  }, [statusFilter]);

  useEffect(() => {
    // Reset pagination when switching sorting or date filter
    setPage(1);
  }, [sortDir, dateFilter, search]);

  useEffect(() => {
    // Reset pagination when switching month
    setPage(1);
  }, [monthFilter]);

  useEffect(() => {
    if (!token) return;
    const interval = setInterval(() => {
      fetch("/api/bookings", { headers: getAuthHeaders() })
        .then((r) => {
          if (r.status === 401) return null;
          return r.json();
        })
        .then((data) => {
          if (Array.isArray(data)) setBookings(data);
        })
        .catch(() => {});
    }, 30000);
    return () => clearInterval(interval);
  }, [token]);

  const refreshBookings = () => {
    if (!token) return;
    fetch("/api/bookings", { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((data) => setBookings(Array.isArray(data) ? data : []))
      .catch(() => {});
  };

  const logout = () => {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_ROLE_KEY);
    sessionStorage.removeItem(ADMIN_NAME_KEY);
    setToken(null);
    setStaffRole("master");
    setStaffName(null);
    setEmail("");
    setPassword("");
  };

  if (!token) {
    return (
      <div className="max-w-sm mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <h1 className="font-serif text-2xl font-semibold text-charcoal mb-6 text-center">
          Admin
        </h1>
        <form onSubmit={login} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-charcoal mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 focus:border-sky-400 focus:ring-1 focus:ring-sky-200 outline-none bg-white min-h-[48px]"
              required
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-charcoal mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-200 focus:border-sky-400 focus:ring-1 focus:ring-sky-200 outline-none bg-white min-h-[48px]"
              placeholder="••••••••"
              required
            />
          </div>
          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-navy text-white py-3 rounded-lg font-medium hover:bg-navy-light disabled:opacity-50 transition touch-manipulation min-h-[48px]"
          >
            {loading ? "Signing in…" : "Log in"}
          </button>
        </form>
        <p className="text-xs text-charcoal/50 mt-4 text-center">
          Enter your admin email and password to sign in.
        </p>
      </div>
    );
  }

  function nextMonthStart(key: string) {
    const [yStr, mStr] = key.split("-");
    const y = Number(yStr);
    const m = Number(mStr);
    if (!y || !m) return null;
    const d = new Date(Date.UTC(y, m - 1, 1));
    d.setUTCMonth(d.getUTCMonth() + 1);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    return `${yyyy}-${mm}-01`;
  }

  const rangeStartStr = monthFilter === "all" ? null : `${monthFilter}-01`;
  const rangeEndStr = monthFilter === "all" ? null : nextMonthStart(monthFilter);

  // Search by customer name, email or phone (phone ignores spaces and +44/0 differences).
  const searchTerm = search.trim().toLowerCase();
  const searchDigits = searchTerm.replace(/\D/g, "").replace(/^(44|0)/, "");
  const matchesSearch = (p: { customerName: string; customerEmail: string | null; customerPhone: string | null }) => {
    if (!searchTerm) return true;
    if (p.customerName.toLowerCase().includes(searchTerm)) return true;
    if (p.customerEmail?.toLowerCase().includes(searchTerm)) return true;
    const phone = (p.customerPhone ?? "").replace(/\D/g, "");
    return searchDigits.length >= 3 && phone.includes(searchDigits);
  };

  const inVisibleRange = (b: Booking) => {
    if (!matchesSearch(b)) return false;
    if (dateFilter) return b.date === dateFilter;
    if (!rangeStartStr || !rangeEndStr) return true;
    return b.date >= rangeStartStr && b.date < rangeEndStr;
  };

  const pending = bookings.filter(
    (b) => b.status === "pending_deposit" && inVisibleRange(b)
  );
  const confirmed = bookings.filter(
    (b) => b.status === "confirmed" && inVisibleRange(b)
  );
  const cancelled = bookings.filter(
    (b) => b.status === "cancelled" && inVisibleRange(b)
  );

  const searchedWaitlist = waitlistEntries.filter(matchesSearch);
  const activeWaitlist = searchedWaitlist.filter((e) => e.status === "active");
  const inactiveWaitlist = searchedWaitlist.filter((e) => e.status !== "active");
  const bookedFromWaitlist = inactiveWaitlist
    .filter((e) => e.status === "fulfilled")
    .filter((e) => {
      const booking = e.matchedBooking;
      if (!booking || booking.status === "cancelled") return false;
      return !waitlistAppointmentIsPast(booking.date, booking.startTime);
    })
    .slice()
    .sort((a, b) => {
      const ta = a.matchedBooking?.createdAt ?? a.createdAt ?? "";
      const tb = b.matchedBooking?.createdAt ?? b.createdAt ?? "";
      return tb.localeCompare(ta);
    })
    .filter((entry, index, list) => {
      const bookingId = entry.matchedBooking?.id;
      if (!bookingId) return true;
      return list.findIndex((other) => other.matchedBooking?.id === bookingId) === index;
    });
  const expiredWaitlist = inactiveWaitlist.filter((e) => e.status !== "fulfilled");

  const waitlistFiltered = activeWaitlist
    .filter((e) => {
      if (!dateFilter) return true;
      const end = e.preferredDateEnd && e.preferredDateEnd >= e.preferredDate
        ? e.preferredDateEnd
        : e.preferredDate;
      return dateFilter >= e.preferredDate && dateFilter <= end;
    })
    .slice()
    .sort((a, b) => {
      const da = a.createdAt ?? "";
      const db = b.createdAt ?? "";
      return sortDir === "desc" ? db.localeCompare(da) : da.localeCompare(db);
    });

  const filtered = (
    statusFilter === "waitlist"
      ? []
      : statusFilter === "confirmed"
        ? confirmed
        : statusFilter === "pending_deposit"
          ? pending
          : cancelled
  )
    .slice()
    .sort((a, b) => {
      // "Newest" = most recently booked (by creation time), not appointment date.
      const da = a.createdAt ?? "";
      const db = b.createdAt ?? "";
      return sortDir === "desc" ? db.localeCompare(da) : da.localeCompare(db);
    });

  const totalPages = Math.max(
    1,
    Math.ceil(
      (statusFilter === "waitlist" ? waitlistFiltered.length : filtered.length) / pageSize
    )
  );
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const bookingPaged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const waitlistPaged = waitlistFiltered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const statusTabs: { key: StatusFilter; label: string; count: number }[] = [
    { key: "confirmed", label: "Confirmed", count: confirmed.length },
    { key: "pending_deposit", label: "Pending", count: pending.length },
    { key: "cancelled", label: "Cancelled", count: cancelled.length },
    ...(staffRole === "master"
      ? [{ key: "waitlist" as const, label: "Waiting list", count: activeWaitlist.length }]
      : []),
  ];

  return (
    <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <AdminNav staffRole={staffRole} staffName={staffName} onLogout={logout} />

      <section>
        <div className="mb-4 rounded-xl border border-slate-200 bg-white p-2 space-y-2">
          {/* Status tabs with live counts (replaces the heading) */}
          <div
            className={`grid gap-1 ${
              staffRole === "master" ? "grid-cols-4" : "grid-cols-3"
            }`}
          >
            {statusTabs.map((t) => {
              const active = statusFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => selectStatusFilter(t.key)}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-lg transition ${
                    active ? "bg-navy text-white" : "text-charcoal hover:bg-slate-50"
                  }`}
                >
                  <span className="text-sm font-medium leading-tight">{t.label}</span>
                  <span className={`text-xs tabular-nums ${active ? "text-white/80" : "text-charcoal/50"}`}>
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative mb-2">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden
            >
              <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.08 3.08a.75.75 0 1 1-1.06 1.06l-3.08-3.08A7 7 0 0 1 2 9Z" clipRule="evenodd" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, phone or email"
              aria-label="Search bookings by name, phone or email"
              className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-charcoal placeholder-charcoal/45"
            />
          </div>

          {/* Compact controls: sort · date · per page */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
              title="Toggle sort order"
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-charcoal text-sm font-medium hover:bg-slate-50 transition"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-slate-400">
                <path fillRule="evenodd" d="M2.24 6.8a.75.75 0 0 0 1.06-.04l1.95-2.1v8.59a.75.75 0 0 0 1.5 0V4.66l1.95 2.1a.75.75 0 1 0 1.1-1.02l-3.25-3.5a.75.75 0 0 0-1.1 0L2.2 5.74a.75.75 0 0 0 .04 1.06Zm8 6.4a.75.75 0 0 0-.04 1.06l3.25 3.5a.75.75 0 0 0 1.1 0l3.25-3.5a.75.75 0 1 0-1.1-1.02l-1.95 2.1V6.25a.75.75 0 0 0-1.5 0v9.09l-1.95-2.1a.75.75 0 0 0-1.06-.04Z" clipRule="evenodd" />
              </svg>
              {sortDir === "desc" ? "Newest" : "Oldest"}
            </button>

            <div className="relative flex-1 min-w-[130px]">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                title="Filter by date"
                aria-label="Filter by date"
                className={`w-full rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 py-2 text-sm text-charcoal ${
                  !dateFilter ? "date-input-empty text-transparent" : ""
                }`}
              />
              {!dateFilter && (
                <span
                  className="pointer-events-none absolute inset-0 flex items-center gap-1.5 pl-2.5 pr-7 text-sm text-charcoal/50"
                  aria-hidden
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className="w-4 h-4 shrink-0 text-slate-400"
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.75 2a.75.75 0 0 1 .75.75V4h7V2.75a.75.75 0 0 1 1.5 0V4h.25A2.75 2.75 0 0 1 18 6.75v8.5A2.75 2.75 0 0 1 15.25 18H4.75A2.75 2.75 0 0 1 2 15.25v-8.5A2.75 2.75 0 0 1 4.75 4H5V2.75A.75.75 0 0 1 5.75 2Zm-1 5.5c-.69 0-1.25.56-1.25 1.25v6.5c0 .69.56 1.25 1.25 1.25h10.5c.69 0 1.25-.56 1.25-1.25v-6.5c0-.69-.56-1.25-1.25-1.25H4.75Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  Choose date
                </span>
              )}
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter("")}
                  aria-label="Clear date filter"
                  title="Clear date"
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-5 h-5 rounded-full text-charcoal/50 hover:bg-slate-100 hover:text-charcoal transition"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                    <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                  </svg>
                </button>
              )}
            </div>

            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              title="Results per page"
              className="shrink-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm text-charcoal"
            >
              {[5, 10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>
        </div>

        {statusFilter === "waitlist" ? (
          waitlistLoading ? (
            <p className="text-charcoal/60 text-sm">Loading waiting list…</p>
          ) : waitlistFiltered.length === 0 && inactiveWaitlist.length === 0 ? (
            <p className="text-charcoal/60 text-sm">No one on the waiting list right now.</p>
          ) : (
            <div className="space-y-3">
              {staffRole === "master" && activeWaitlist.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-charcoal/70">
                    Check for open slots and email or text anyone who should be notified.
                  </p>
                  <button
                    type="button"
                    onClick={notifyWaitlistNow}
                    disabled={waitlistNotifyBusy}
                    className="px-4 py-2 rounded-lg bg-navy text-white text-sm font-medium hover:bg-navy-light disabled:opacity-50 shrink-0"
                  >
                    {waitlistNotifyBusy ? "Sending…" : "Notify waiting list now"}
                  </button>
                </div>
              )}
              {waitlistNotifyResult && (
                <p className="text-sm text-charcoal/80 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  {waitlistNotifyResult}
                </p>
              )}
              {waitlistFiltered.length === 0 ? (
                <p className="text-charcoal/60 text-sm">No active waiting list entries match this filter.</p>
              ) : (
                waitlistPaged.map((entry) => (
                  <AdminWaitlistRow
                    key={entry.id}
                    entry={entry}
                    getAuthHeaders={getAuthHeaders}
                    onUpdate={refreshWaitlist}
                    canNotify={staffRole === "master"}
                  />
                ))
              )}

              {waitlistFiltered.length > 0 && totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-charcoal text-sm hover:bg-slate-50 disabled:opacity-50"
                  >
                    Prev
                  </button>
                  <span className="text-sm text-charcoal/70 tabular-nums">
                    {safePage}/{totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-charcoal text-sm hover:bg-slate-50 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              )}

              {bookedFromWaitlist.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-emerald-700 mb-2">
                    Booked from the waiting list ({bookedFromWaitlist.length})
                  </p>
                  <div className="space-y-2">
                    {bookedFromWaitlist.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm text-charcoal flex justify-between gap-2"
                      >
                        <div>
                          {entry.customerName} · {entry.service.name} ·{" "}
                          {formatWaitlistDateRange(entry, formatBookingDateFriendly)}
                          <WaitlistBookingStatus entry={entry} />
                        </div>
                        <span className="text-xs font-medium text-emerald-700 shrink-0">Booked</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {expiredWaitlist.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-charcoal/45 mb-2">
                    Expired / inactive
                  </p>
                  <div className="space-y-2 opacity-70">
                    {expiredWaitlist.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-charcoal/70 flex justify-between gap-2"
                      >
                        <div>
                          {entry.customerName} · {entry.service.name} ·{" "}
                          {formatWaitlistDateRange(entry, formatBookingDateFriendly)}
                          <WaitlistBookingStatus entry={entry} />
                        </div>
                        <span className="text-xs capitalize shrink-0">{entry.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        ) : filtered.length === 0 ? (
          <p className="text-charcoal/60 text-sm">
            {statusFilter === "confirmed"
              ? "No confirmed bookings yet."
              : statusFilter === "pending_deposit"
                ? "No bookings awaiting deposit."
                : "No cancelled bookings."}
          </p>
        ) : (
          <div className="space-y-3">
            {bookingPaged.map((b) => (
              <AdminBookingRow
                key={b.id}
                booking={b}
                getAuthHeaders={getAuthHeaders}
                onUpdate={refreshBookings}
                readOnly={statusFilter === "cancelled"}
                onOpenHistory={() =>
                  setHistoryTarget({
                    bookingId: b.id,
                    customerName: b.customerName,
                    customerEmail: b.customerEmail,
                    customerPhone: b.customerPhone,
                  })
                }
              />
            ))}

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-charcoal text-sm hover:bg-slate-50 disabled:opacity-50"
                >
                  Prev
                </button>
                <span className="text-sm text-charcoal/70 tabular-nums">
                  {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-charcoal text-sm hover:bg-slate-50 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <CustomerBookingHistoryModal
        open={historyTarget !== null}
        target={historyTarget}
        getAuthHeaders={getAuthHeaders}
        onClose={() => setHistoryTarget(null)}
      />
    </div>
  );
}

function AdminWaitlistRow({
  entry,
  getAuthHeaders,
  onUpdate,
  canNotify = false,
}: {
  entry: WaitlistEntry;
  getAuthHeaders: () => Record<string, string>;
  onUpdate: () => void;
  canNotify?: boolean;
}) {
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyMessage, setNotifyMessage] = useState<string | null>(null);

  const remove = () => {
    if (!confirm("Remove this person from the waiting list?")) return;
    fetch(`/api/admin/waitlist/${entry.id}`, { method: "DELETE", headers: getAuthHeaders() })
      .then((r) => {
        if (r.ok) onUpdate();
      })
      .catch(() => {});
  };

  const notify = () => {
    setNotifyBusy(true);
    setNotifyMessage(null);
    fetch(`/api/admin/waitlist/${entry.id}/notify`, {
      method: "POST",
      headers: getAuthHeaders(),
    })
      .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
      .then(({ ok, data }) => {
        setNotifyMessage(
          ok ? (data.message ?? "Done.") : (data.error ?? "Could not send notification.")
        );
        if (ok && data.sent) onUpdate();
      })
      .catch(() => setNotifyMessage("Request failed"))
      .finally(() => setNotifyBusy(false));
  };

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-white">
      <div className="min-w-0">
        <p className="font-medium text-charcoal">{entry.customerName}</p>
        <p className="text-sm text-charcoal/80 mt-0.5">
          {entry.service.name} · {entry.technician.name}
        </p>
        <p className="text-sm text-charcoal/70 mt-1">
          Wants: {formatWaitlistDateRange(entry, formatBookingDateFriendly)}
        </p>
        <p className="text-xs text-charcoal/55 mt-2">
          {entry.customerPhone ? (
            <CopyPhoneButton phone={entry.customerPhone} />
          ) : (
            entry.customerEmail || "No contact"
          )}
          {" · "}
          {entry.notifyByEmail && entry.notifyBySMS
            ? "Email + SMS"
            : entry.notifyByEmail
              ? "Email"
              : "SMS"}
          {entry.lastNotifiedAt && (
            <> · Notified {new Date(entry.lastNotifiedAt).toLocaleDateString("en-GB")}</>
          )}
        </p>
        <WaitlistBookingStatus entry={entry} />
        {notifyMessage && (
          <p className="text-xs text-charcoal/70 mt-2 bg-slate-50 border border-slate-100 rounded px-2 py-1.5">
            {notifyMessage}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 shrink-0">
        {canNotify && (
          <button
            type="button"
            onClick={notify}
            disabled={notifyBusy}
            className="text-sm text-navy hover:underline disabled:opacity-50"
          >
            {notifyBusy ? "Sending…" : entry.lastNotifiedAt ? "Notify again" : "Notify"}
          </button>
        )}
        <button
          type="button"
          onClick={remove}
          className="text-sm text-red-600 hover:underline"
        >
          Remove
        </button>
      </div>
    </div>
  );
}

function AdminBookingRow({
  booking,
  getAuthHeaders,
  onUpdate,
  readOnly = false,
  onOpenHistory,
}: {
  booking: Booking;
  getAuthHeaders: () => Record<string, string>;
  onUpdate: () => void;
  readOnly?: boolean;
  onOpenHistory: () => void;
}) {
  const [updating, setUpdating] = useState(false);
  const [refunding, setRefunding] = useState<"deposit" | "balance" | null>(null);
  const [refundError, setRefundError] = useState<string | null>(null);

  const confirmDeposit = () => {
    setUpdating(true);
    setRefundError(null);
    fetch(`/api/bookings/${booking.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ status: "confirmed" }),
    })
      .then(() => onUpdate())
      .finally(() => setUpdating(false));
  };

  const cancel = () => {
    if (!confirm("Cancel this booking?")) return;
    setUpdating(true);
    setRefundError(null);
    fetch(`/api/bookings/${booking.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ status: "cancelled" }),
    })
      .then(() => onUpdate())
      .finally(() => setUpdating(false));
  };

  const refund = (type: "deposit" | "balance") => {
    const label = type === "deposit" ? "deposit" : "balance";
    if (!confirm(`Refund ${label} via Stripe? The customer will be refunded.`)) return;
    setRefunding(type);
    setRefundError(null);
    fetch("/api/admin/refund", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ bookingId: booking.id, type }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        onUpdate();
      })
      .catch((err) => setRefundError(err?.message ?? "Refund failed"))
      .finally(() => setRefunding(null));
  };

  const [reviewed, setReviewed] = useState(booking.customerReviewed ?? null);
  useEffect(() => setReviewed(booking.customerReviewed ?? null), [booking.customerReviewed]);
  const toggleReviewed = () => {
    const next = !reviewed;
    setUpdating(true);
    setRefundError(null);
    fetch("/api/admin/reviewed", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ bookingId: booking.id, reviewed: next }),
    })
      .then((r) => r.json().then((data) => ({ ok: r.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) throw new Error(data?.error ?? "Could not update");
        setReviewed(next ? "owner" : null);
        onUpdate();
      })
      .catch((err) => setRefundError(err?.message ?? "Could not update"))
      .finally(() => setUpdating(false));
  };

  const canRefundDeposit =
    booking.status === "confirmed" &&
    booking.stripeDepositPaymentIntentId &&
    !booking.depositRefundedAt;
  const canRefundBalance =
    booking.balancePaidOnline &&
    booking.stripeBalancePaymentIntentId &&
    !booking.balanceRefundedAt;

  const actionBtn =
    "shrink-0 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap disabled:opacity-50 touch-manipulation min-h-[32px]";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpenHistory}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenHistory();
        }
      }}
      title="View customer booking history"
      className={`flex flex-col gap-2.5 p-3 sm:p-4 rounded-xl border bg-white cursor-pointer hover:border-navy/30 transition sm:flex-row sm:items-start sm:justify-between sm:gap-3 ${readOnly ? "border-slate-100 bg-slate-50/50" : "border-slate-200"}`}
    >
      <div className="min-w-0 w-full sm:flex-1">
        <p className="font-medium text-charcoal text-[15px] sm:text-base leading-snug">
          <span className="break-words">{booking.service.name}</span>
          <span className="text-charcoal/35"> · </span>
          <span className="whitespace-nowrap">
            {formatBookingDateFriendly(booking.date)} {booking.startTime}–{booking.endTime}
          </span>
          {booking.technician?.name && (
            <span className="text-charcoal/60 font-normal">
              {" "}
              · {booking.technician.name}
            </span>
          )}
        </p>
        <p className="text-sm text-charcoal/60 mt-0.5 leading-snug">
          {booking.customerName} ·{" "}
          {booking.customerPhone ? (
            <CopyPhoneButton phone={booking.customerPhone} />
          ) : (
            booking.customerEmail || "No contact"
          )}{" "}
          ·{" "}
          {booking.certificateItemId
            ? "paid in full by gift certificate"
            : `${formatCurrency(booking.depositAmount)} deposit`}
          {booking.balancePaidOnline && " · balance paid online"}
          {booking.depositRefundedAt && " · deposit refunded"}
          {booking.balanceRefundedAt && " · balance refunded"}
          {reviewed === "owner" && " · ⭐ reviewed on Google"}
          {reviewed === "link" && " · ⭐ opened the review link"}
        </p>
        {booking.status === "cancelled" && (
          <p className="text-xs text-charcoal/55 mt-0.5">
            {cancelledByInlinePhrase(booking.cancelledBy, booking.customerCancelledAt)}
          </p>
        )}
        {booking.createdAt && (
          <p className="text-xs text-charcoal/45 mt-0.5">Booked on {formatMadeAt(booking.createdAt)}</p>
        )}
        <RescheduledNote booking={booking} />
        {booking.notes && booking.notes.trim() && (
          <p className="text-sm text-navy mt-1.5 italic">
            📝 Special request: {booking.notes}
          </p>
        )}
        {refundError && (
          <p className="text-sm text-red-600 mt-1.5">{refundError}</p>
        )}
      </div>
      {readOnly ? (
        <div
          className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto sm:justify-end sm:shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              if (!confirm("Remove this cancelled booking from the list? This cannot be undone.")) return;
              setUpdating(true);
              fetch(`/api/bookings/${booking.id}`, {
                method: "DELETE",
                headers: getAuthHeaders(),
              })
                .then((r) => (r.ok ? onUpdate() : Promise.reject()))
                .catch(() => {})
                .finally(() => setUpdating(false));
            }}
            disabled={updating}
            className={`${actionBtn} border border-slate-200 text-charcoal/70 hover:bg-slate-100`}
          >
            Remove
          </button>
        </div>
      ) : (
        <div
          className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto sm:justify-end sm:shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {canRefundDeposit && (
            <button
              type="button"
              onClick={() => refund("deposit")}
              disabled={updating || refunding !== null}
              className={`${actionBtn} border border-amber-200 text-amber-700 hover:bg-amber-50`}
            >
              {refunding === "deposit" ? "Refunding…" : "Refund deposit"}
            </button>
          )}
          {canRefundBalance && (
            <button
              type="button"
              onClick={() => refund("balance")}
              disabled={updating || refunding !== null}
              className={`${actionBtn} border border-amber-200 text-amber-700 hover:bg-amber-50`}
            >
              {refunding === "balance" ? "Refunding…" : "Refund balance"}
            </button>
          )}
          {booking.status === "pending_deposit" && (
            <button
              type="button"
              onClick={confirmDeposit}
              disabled={updating}
              className={`${actionBtn} bg-navy text-white hover:bg-navy-light`}
            >
              Mark deposit paid
            </button>
          )}
          {booking.status === "confirmed" && (booking.customerEmail || booking.customerPhone) && (
            <button
              type="button"
              onClick={toggleReviewed}
              disabled={updating}
              title={
                reviewed
                  ? "They won't be sent review requests. Click to allow them again."
                  : "Mark that they've left a Google review, so they're never asked again."
              }
              className={`${actionBtn} border border-slate-200 text-charcoal/70 hover:bg-slate-50`}
            >
              {reviewed ? "Undo reviewed" : "Mark reviewed"}
            </button>
          )}
          {booking.status !== "cancelled" && (
            <button
              type="button"
              onClick={cancel}
              disabled={updating}
              className={`${actionBtn} border border-red-200 text-red-600 hover:bg-red-50`}
            >
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  );
}
