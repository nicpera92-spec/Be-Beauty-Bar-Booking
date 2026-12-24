"use client";

import { useEffect, useId, useRef, useState } from "react";
import CompactTimeSelect from "@/components/CompactTimeSelect";
import { formatBookingDateFriendly, formatCurrency, formatMadeAt } from "@/lib/format";
import { cancelledByInlinePhrase } from "@/lib/cancelledBy";
import {
  HISTORY_RANGE_OPTIONS,
  type HistoryRangeKey,
} from "@/lib/customerHistoryRange";

const HISTORY_RANGE_LABELS = HISTORY_RANGE_OPTIONS.map((opt) => opt.label);

function rangeLabel(key: HistoryRangeKey): string {
  return HISTORY_RANGE_OPTIONS.find((opt) => opt.value === key)?.label ?? "All time";
}

function rangeFromLabel(label: string): HistoryRangeKey {
  return HISTORY_RANGE_OPTIONS.find((opt) => opt.label === label)?.value ?? "all";
}

export type CustomerHistoryTarget = {
  bookingId?: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
};

type HistoryBooking = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  notes: string | null;
  cancelledBy: string | null;
  customerCancelledAt: string | null;
  customerName: string;
  serviceName: string;
  serviceCategory?: string | null;
  technicianName: string;
  depositAmount: number;
  rescheduleCount: number;
  rescheduledAt: string | null;
  createdAt: string;
};

type Props = {
  open: boolean;
  target: CustomerHistoryTarget | null;
  getAuthHeaders: () => Record<string, string>;
  onClose: () => void;
  canManageBlacklist?: boolean;
};

function statusLabel(status: string): string {
  if (status === "confirmed") return "Confirmed";
  if (status === "pending_deposit") return "Pending deposit";
  if (status === "cancelled") return "Cancelled";
  return status;
}

function statusClass(status: string): string {
  if (status === "confirmed") return "bg-green-100 text-green-800";
  if (status === "pending_deposit") return "bg-amber-100 text-amber-800";
  if (status === "cancelled") return "bg-slate-200 text-slate-700";
  return "bg-slate-100 text-slate-700";
}

function categoryLabel(category: string | null | undefined): string | null {
  if (!category?.trim()) return null;
  return category
    .trim()
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function CustomerBookingHistoryModal({
  open,
  target,
  getAuthHeaders,
  onClose,
  canManageBlacklist = false,
}: Props) {
  const titleId = useId();
  const rangeId = useId();
  const backdropRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef(0);
  const [range, setRange] = useState<HistoryRangeKey>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookings, setBookings] = useState<HistoryBooking[]>([]);
  const [resolvedName, setResolvedName] = useState<string | null>(null);
  const [blacklisted, setBlacklisted] = useState(false);
  const [blacklistId, setBlacklistId] = useState<string | null>(null);
  const [blacklistBusy, setBlacklistBusy] = useState(false);
  const [blacklistError, setBlacklistError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) {
      setRange("all");
      return;
    }
    setRange("all");
  }, [open, target?.bookingId, target?.customerEmail, target?.customerPhone, target?.customerName]);

  useEffect(() => {
    if (!open || !target) return;

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setBookings([]);
    setResolvedName(target.customerName);
    setBlacklisted(false);
    setBlacklistId(null);
    setBlacklistError(null);

    const params = new URLSearchParams();
    if (target.bookingId) params.set("bookingId", target.bookingId);
    if (target.customerEmail) params.set("email", target.customerEmail);
    if (target.customerPhone) params.set("phone", target.customerPhone);
    if (target.customerName) params.set("name", target.customerName);
    params.set("range", range);

    fetch(`/api/admin/customers/history?${params.toString()}`, {
      headers: getAuthHeaders(),
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Could not load history");
        return data as {
          customerName?: string | null;
          bookings?: HistoryBooking[];
          blacklisted?: boolean;
          blacklistId?: string | null;
        };
      })
      .then((data) => {
        setBookings(Array.isArray(data.bookings) ? data.bookings : []);
        if (data.customerName) setResolvedName(data.customerName);
        setBlacklisted(Boolean(data.blacklisted));
        setBlacklistId(data.blacklistId ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load history");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [open, target, getAuthHeaders, range, reloadKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Compact dropdown owns Escape while open (portaled listbox).
      if (document.querySelector("[data-compact-time-menu]")) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // iOS Safari: lock document scroll so gestures don't rubber-band the page behind the modal.
  useEffect(() => {
    if (!open) return;

    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverscroll: body.style.overscrollBehavior,
    };

    // Do not set body touch-action:none — CompactTimeSelect menus portal under body and must pan.
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";

    return () => {
      html.style.overflow = prev.htmlOverflow;
      html.style.overscrollBehavior = prev.htmlOverscroll;
      body.style.overflow = prev.bodyOverflow;
      body.style.overscrollBehavior = prev.bodyOverscroll;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.left = prev.bodyLeft;
      body.style.right = prev.bodyRight;
      body.style.width = prev.bodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, [open]);

  // iOS: only the booking list may receive touch-move; block backdrop/body chaining + edge bounce.
  useEffect(() => {
    if (!open) return;
    const backdrop = backdropRef.current;
    if (!backdrop) return;

    const onTouchStart = (e: TouchEvent) => {
      touchStartY.current = e.touches[0]?.clientY ?? 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      const scrollEl = scrollRef.current;
      const targetNode = e.target as Node | null;
      if (!scrollEl || !targetNode || !scrollEl.contains(targetNode)) {
        e.preventDefault();
        return;
      }

      const { scrollTop, scrollHeight, clientHeight } = scrollEl;
      if (scrollHeight <= clientHeight + 1) {
        e.preventDefault();
        return;
      }

      const currentY = e.touches[0]?.clientY ?? 0;
      const deltaY = currentY - touchStartY.current;
      const atTop = scrollTop <= 0;
      const atBottom = scrollTop + clientHeight >= scrollHeight - 1;
      // Dragging down at top, or up at bottom → would rubber-band; kill the gesture.
      if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
        e.preventDefault();
      }
    };

    backdrop.addEventListener("touchstart", onTouchStart, { passive: true });
    backdrop.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      backdrop.removeEventListener("touchstart", onTouchStart);
      backdrop.removeEventListener("touchmove", onTouchMove);
    };
  }, [open]);

  if (!open || !target) return null;

  const displayName = resolvedName || target.customerName;
  const contactBits = [target.customerPhone, target.customerEmail].filter(Boolean);
  const canMatch = Boolean(target.customerEmail || target.customerPhone || target.customerName);
  const canBlacklist = Boolean(target.customerEmail || target.customerPhone || target.bookingId);

  const toggleBlacklist = () => {
    if (!canManageBlacklist || blacklistBusy) return;
    if (blacklisted && blacklistId) {
      if (!confirm(`Allow ${displayName} to book online again?`)) return;
      setBlacklistBusy(true);
      setBlacklistError(null);
      fetch(`/api/admin/customers/blacklist/${encodeURIComponent(blacklistId)}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data?.error || "Could not update blacklist");
          setBlacklisted(false);
          setBlacklistId(null);
        })
        .catch((err: unknown) => {
          setBlacklistError(err instanceof Error ? err.message : "Could not update blacklist");
        })
        .finally(() => setBlacklistBusy(false));
      return;
    }

    if (
      !confirm(
        `Blacklist ${displayName}? They will not be able to book online. They will not be told they are blocked. Existing appointments stay as they are.`
      )
    ) {
      return;
    }
    setBlacklistBusy(true);
    setBlacklistError(null);
    fetch("/api/admin/customers/blacklist", {
      method: "POST",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: target.bookingId,
        customerName: displayName,
        customerEmail: target.customerEmail,
        customerPhone: target.customerPhone,
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Could not blacklist this customer");
        setReloadKey((n) => n + 1);
      })
      .catch((err: unknown) => {
        setBlacklistError(err instanceof Error ? err.message : "Could not blacklist this customer");
      })
      .finally(() => setBlacklistBusy(false));
  };

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden overscroll-none touch-none bg-[#16233b]/45 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        // max-h + grid minmax(0,1fr) (not flex-1 alone) gives the list a real scrollport when capped.
        className="grid max-h-[min(90dvh,40rem)] w-full max-w-lg min-h-0 touch-auto grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden rounded-2xl border border-slate-200 bg-white text-charcoal shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-navy truncate">
              {displayName}
            </h2>
            <p className="text-xs text-charcoal/60 mt-0.5">
              Booking history
              {contactBits.length > 0 ? ` · ${contactBits.join(" · ")}` : ""}
            </p>
            {canManageBlacklist && blacklisted && (
              <p className="mt-1 inline-flex rounded bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                Blacklisted — cannot book online
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg px-2 py-1 text-charcoal/55 hover:bg-slate-100 hover:text-charcoal"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="shrink-0 flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 sm:px-5">
          <label htmlFor={rangeId} className="text-xs text-charcoal/60 shrink-0">
            Time range
          </label>
          <CompactTimeSelect
            id={rangeId}
            className="min-w-0 flex-1"
            menuClassName="!z-[100]"
            value={rangeLabel(range)}
            options={HISTORY_RANGE_LABELS}
            onChange={(label) => setRange(rangeFromLabel(label))}
            aria-label="Time range"
          />
        </div>

        {/* Sole scroll container: explicit max-h (header+range+footer ≈ 10rem) so iOS always gets a scrollport. */}
        <div
          ref={scrollRef}
          data-history-scroll=""
          className="min-h-0 max-h-[calc(min(90dvh,40rem)-10rem)] overflow-y-auto overscroll-y-none touch-pan-y px-4 py-3 sm:px-5 space-y-3 [-webkit-overflow-scrolling:touch]"
        >
          {loading && <p className="text-sm text-charcoal/60 py-6 text-center">Loading history…</p>}
          {!loading && error && (
            <p className="text-sm text-red-600 py-6 text-center">{error}</p>
          )}
          {!loading && !error && bookings.length === 0 && (
            <p className="text-sm text-charcoal/60 py-6 text-center">
              {canMatch
                ? range === "all"
                  ? "No bookings found for this customer."
                  : "No bookings found in this time range."
                : "This booking has no email, phone, or name, so history can’t be matched."}
            </p>
          )}
          {!loading &&
            !error &&
            bookings.map((b) => {
              const category = categoryLabel(b.serviceCategory);
              return (
                <div
                  key={b.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-charcoal text-sm">
                      {formatBookingDateFriendly(b.date)} · {b.startTime}–{b.endTime}
                    </span>
                    <span className={`text-[11px] px-2 py-0.5 rounded shrink-0 ${statusClass(b.status)}`}>
                      {statusLabel(b.status)}
                    </span>
                  </div>
                  <p className="text-sm text-charcoal/80">
                    {b.serviceName}
                    {category ? ` · ${category}` : ""}
                    {b.technicianName ? ` · ${b.technicianName}` : ""}
                    {` · ${formatCurrency(b.depositAmount)} deposit`}
                  </p>
                  {b.status === "cancelled" && (
                    <p className="text-xs text-charcoal/55">
                      {cancelledByInlinePhrase(b.cancelledBy, b.customerCancelledAt)}
                    </p>
                  )}
                  {b.rescheduleCount > 0 && b.rescheduledAt && (
                    <p className="text-xs text-charcoal/55">
                      Rescheduled {b.rescheduleCount === 1 ? "once" : `${b.rescheduleCount} times`} · last{" "}
                      {formatMadeAt(b.rescheduledAt)}
                    </p>
                  )}
                  {b.createdAt && (
                    <p className="text-xs text-charcoal/45">Booked on {formatMadeAt(b.createdAt)}</p>
                  )}
                  {b.notes?.trim() && (
                    <p className="text-sm text-navy italic border-l-2 border-navy/30 pl-2 mt-1">
                      📝 {b.notes.trim()}
                    </p>
                  )}
                </div>
              );
            })}
        </div>

        <div className="shrink-0 border-t border-slate-200 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {canManageBlacklist && (
              <button
                type="button"
                onClick={toggleBlacklist}
                disabled={blacklistBusy || (!blacklisted && !canBlacklist)}
                className={
                  blacklisted
                    ? "px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-charcoal hover:bg-slate-50 disabled:opacity-50"
                    : "px-3 py-1.5 rounded-lg border border-red-200 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
                }
              >
                {blacklistBusy
                  ? "Saving…"
                  : blacklisted
                    ? "Remove from blacklist"
                    : "Blacklist"}
              </button>
            )}
            {blacklistError && <p className="mt-1 text-xs text-red-600">{blacklistError}</p>}
            {canManageBlacklist && !canBlacklist && !blacklisted && (
              <p className="mt-1 text-xs text-charcoal/50">Needs an email or phone to blacklist.</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-charcoal hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
