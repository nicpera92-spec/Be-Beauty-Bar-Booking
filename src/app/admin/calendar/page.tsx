"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { format, startOfWeek, endOfWeek, eachDayOfInterval, parse, endOfMonth, startOfDay, addDays } from "date-fns";
import { formatCurrency } from "@/lib/format";
import { CopyPhoneButton } from "@/components/CopyPhoneButton";
import { RescheduledNote } from "@/components/RescheduledNote";
import {
  CustomerBookingHistoryModal,
  type CustomerHistoryTarget,
} from "@/components/CustomerBookingHistoryModal";
import CalendarTimeOffAdd from "@/components/CalendarTimeOffAdd";
import CalendarWorkingHoursEdit from "@/components/CalendarWorkingHoursEdit";
import { getCustomerBookableRange } from "@/lib/booking-calendar-range";
import {
  bookingMonthKey,
  isBookingMonthVisible,
  normalizeHiddenBookingMonths,
  setBookingMonthHidden,
} from "@/lib/bookingMonthFilter";
import { resolveHoursForDate, type WeeklyWorkingHours } from "@/lib/workingHours";

const ADMIN_TOKEN_KEY = "admin-token";

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const t = sessionStorage.getItem(ADMIN_TOKEN_KEY);
  return t ? { Authorization: `Bearer ${t}` } : {};
}

type Booking = {
  id: string;
  technicianId: string;
  service: { name: string };
  technician?: { id: string; name: string } | null;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  depositAmount: number;
  certificateItemId?: string | null;
  status: string;
  notifyByEmail: boolean;
  notifyBySMS: boolean;
  notes: string | null;
  rescheduleCount?: number;
  rescheduledAt?: string | null;
};

type TimeOffBlock = {
  id: string;
  technicianId?: string | null;
  technician?: { id: string; name: string } | null;
  startDate: string; // yyyy-MM-dd
  startTime: string;
  endDate: string;
  endTime: string;
};

type Technician = {
  id: string;
  name: string;
  active: boolean;
  role?: string;
  workingHours?: WeeklyWorkingHours;
};

export default function AdminCalendarPage() {
  const [token, setToken] = useState<string | null>(null);
  const [isMaster, setIsMaster] = useState(false);
  const [myTechnicianId, setMyTechnicianId] = useState<string | null>(null);
  const [salonOpen, setSalonOpen] = useState("09:00");
  const [salonClose, setSalonClose] = useState("17:00");
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [technicianFilter, setTechnicianFilter] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [timeOffBlocks, setTimeOffBlocks] = useState<TimeOffBlock[]>([]);
  /** Weekly hours of a technician who can't load the staff list (non-owner login). */
  const [myWorkingHours, setMyWorkingHours] = useState<WeeklyWorkingHours | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [scrollRequest, setScrollRequest] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [historyTarget, setHistoryTarget] = useState<CustomerHistoryTarget | null>(null);
  /** Months hidden from the public booking date picker (yyyy-MM). Owner-only control. */
  const [hiddenBookingMonths, setHiddenBookingMonths] = useState<string[]>([]);
  const [savingMonthKey, setSavingMonthKey] = useState<string | null>(null);
  const detailPanelRef = useRef<HTMLDivElement>(null);

  const bookableRange = useMemo(() => getCustomerBookableRange(), []);

  const calendarMonths = useMemo(() => {
    return bookableRange.monthStarts.map((monthStart) => {
      const monthEnd = endOfMonth(monthStart);
      const weekStart = startOfWeek(monthStart, { weekStartsOn: 1 });
      const weekEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
      return {
        monthStart,
        monthEnd,
        days: eachDayOfInterval({ start: weekStart, end: weekEnd }),
        title: format(monthStart, "MMMM yyyy"),
      };
    });
  }, [bookableRange.monthStarts]);

  const viewWeekStart = calendarMonths[0]?.days[0];
  const viewWeekEnd = calendarMonths[calendarMonths.length - 1]?.days.at(-1);

  useEffect(() => {
    const t = typeof window !== "undefined" ? sessionStorage.getItem(ADMIN_TOKEN_KEY) : null;
    if (t) {
      setToken(t);
      fetch("/api/admin/verify-session", { headers: getAuthHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.role === "master") {
            setIsMaster(true);
            fetch("/api/admin/technicians", { headers: getAuthHeaders() })
              .then((r) => (r.ok ? r.json() : []))
              .then((list) => {
                const techs = Array.isArray(list) ? list : [];
                setTechnicians(techs);
                const ownerId =
                  data.technicianId ??
                  techs.find((tech: Technician) => tech.role === "master")?.id ??
                  null;
                if (ownerId) {
                  setMyTechnicianId(ownerId);
                }
                // Owner calendar opens on Everyone so every technician's bookings and hours show.
                setTechnicianFilter("all");
                setSessionReady(true);
              })
              .catch(() => {
                if (data.technicianId) {
                  setMyTechnicianId(data.technicianId);
                }
                setTechnicianFilter("all");
                setSessionReady(true);
              });
          } else if (data?.technicianId) {
            setMyTechnicianId(data.technicianId);
            setTechnicianFilter(data.technicianId);
            setSessionReady(true);
            fetch("/api/admin/my-working-hours", { headers: getAuthHeaders(), cache: "no-store" })
              .then((r) => (r.ok ? r.json() : null))
              .then((mine) => {
                if (mine?.workingHours) setMyWorkingHours(mine.workingHours);
              })
              .catch(() => {});
          } else {
            setSessionReady(true);
          }
        })
        .catch(() => setSessionReady(true));
    } else {
      window.location.href = "/admin";
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    fetch("/api/admin/settings", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.openTime) setSalonOpen(data.openTime);
        if (data.closeTime) setSalonClose(data.closeTime);
        setHiddenBookingMonths(normalizeHiddenBookingMonths(data.hiddenBookingMonths));
      })
      .catch(() => {});
  }, [token]);

  const togglePublicBookingMonth = useCallback(
    (monthKey: string, show: boolean) => {
      if (!isMaster) return;
      const next = setBookingMonthHidden(hiddenBookingMonths, monthKey, !show);
      const previous = hiddenBookingMonths;
      setHiddenBookingMonths(next);
      setSavingMonthKey(monthKey);
      fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ hiddenBookingMonths: next }),
      })
        .then((r) => {
          if (r.status === 401) {
            sessionStorage.removeItem(ADMIN_TOKEN_KEY);
            window.location.href = "/admin";
            return;
          }
          if (!r.ok) {
            setHiddenBookingMonths(previous);
          }
        })
        .catch(() => setHiddenBookingMonths(previous))
        .finally(() => setSavingMonthKey((current) => (current === monthKey ? null : current)));
    },
    [hiddenBookingMonths, isMaster]
  );

  const fetchData = useCallback((from: string, to: string, techFilter: string) => {
    if (!token) return;
    setLoading(true);
    const headers = getAuthHeaders();
    const blocksUrl =
      techFilter && techFilter !== "all"
        ? `/api/admin/blocks?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&technicianId=${encodeURIComponent(techFilter)}`
        : `/api/admin/blocks?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&technicianId=all`;
    Promise.all([
      fetch("/api/bookings", { headers }).then((r) => {
        if (r.status === 401) {
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          window.location.href = "/admin";
          return [];
        }
        return r.json();
      }),
      fetch(blocksUrl, { headers }).then((r) => {
        if (r.status === 401) return [];
        return r.json();
      }),
    ])
      .then(([bookingsData, blocksData]) => {
        setBookings(Array.isArray(bookingsData) ? bookingsData : []);
        setTimeOffBlocks(Array.isArray(blocksData) ? blocksData : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!token || !viewWeekStart || !viewWeekEnd || !sessionReady) return;
    if (isMaster && technicianFilter === null) return;
    const techFilter = isMaster ? technicianFilter ?? "all" : "all";
    fetchData(format(viewWeekStart, "yyyy-MM-dd"), format(viewWeekEnd, "yyyy-MM-dd"), techFilter);
  }, [token, viewWeekStart, viewWeekEnd, technicianFilter, isMaster, sessionReady, fetchData]);

  // If the selected schedule is a technician who was just hidden, fall back to Everyone.
  useEffect(() => {
    if (!isMaster || !technicianFilter || technicianFilter === "all") return;
    const selected = technicians.find((tech) => tech.id === technicianFilter);
    if (selected && !selected.active) {
      setTechnicianFilter("all");
    }
  }, [isMaster, technicianFilter, technicians]);

  useEffect(() => {
    if (!sessionReady) return;
    setSelectedDate(format(startOfDay(new Date()), "yyyy-MM-dd"));
    // Mobile shows the day panel below the calendars, so bring today's bookings into view.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setScrollRequest((n) => n + 1);
    }
  }, [sessionReady]);

  const selectDate = (dateStr: string | null) => {
    setSelectedDate(dateStr);
    if (dateStr) setScrollRequest((n) => n + 1);
  };

  const confirmDeposit = useCallback(
    (bookingId: string) => {
      setConfirmingId(bookingId);
      fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ status: "confirmed" }),
      })
        .then((r) => {
          if (r.status === 401) {
            sessionStorage.removeItem(ADMIN_TOKEN_KEY);
            window.location.href = "/admin";
            return;
          }
          if (viewWeekStart && viewWeekEnd) {
            fetchData(
              format(viewWeekStart, "yyyy-MM-dd"),
              format(viewWeekEnd, "yyyy-MM-dd"),
              isMaster ? technicianFilter ?? "all" : "all"
            );
          }
        })
        .catch(() => {})
        .finally(() => setConfirmingId(null));
    },
    [fetchData, viewWeekStart, viewWeekEnd, isMaster, technicianFilter]
  );

  const cancelBooking = useCallback(
    (bookingId: string) => {
      if (!confirm("Cancel this booking?")) return;
      setCancellingId(bookingId);
      fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ status: "cancelled" }),
      })
        .then((r) => {
          if (r.status === 401) {
            sessionStorage.removeItem(ADMIN_TOKEN_KEY);
            window.location.href = "/admin";
            return;
          }
          if (viewWeekStart && viewWeekEnd) {
            fetchData(
              format(viewWeekStart, "yyyy-MM-dd"),
              format(viewWeekEnd, "yyyy-MM-dd"),
              isMaster ? technicianFilter ?? "all" : "all"
            );
          }
        })
        .catch(() => {})
        .finally(() => setCancellingId(null));
    },
    [fetchData, viewWeekStart, viewWeekEnd, isMaster, technicianFilter]
  );

  const refreshCalendar = useCallback(() => {
    if (!viewWeekStart || !viewWeekEnd) return;
    fetchData(
      format(viewWeekStart, "yyyy-MM-dd"),
      format(viewWeekEnd, "yyyy-MM-dd"),
      isMaster ? technicianFilter ?? "all" : "all"
    );
  }, [fetchData, viewWeekStart, viewWeekEnd, isMaster, technicianFilter]);

  const removeTimeOff = useCallback(
    (blockId: string) => {
      if (!confirm("Remove this time off?")) return;
      fetch(`/api/admin/blocks/${blockId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      })
        .then((r) => {
          if (r.status === 401) {
            sessionStorage.removeItem(ADMIN_TOKEN_KEY);
            window.location.href = "/admin";
            return;
          }
          if (r.ok) refreshCalendar();
        })
        .catch(() => {});
    },
    [refreshCalendar]
  );

  // Waits for loading to finish: the day panel isn't rendered while "Loading calendar…" shows.
  useEffect(() => {
    if (!scrollRequest || loading) return;
    const timer = window.setTimeout(() => {
      detailPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [scrollRequest, loading]);

  const resolvedTechnicianFilter = isMaster ? technicianFilter ?? "all" : "all";
  const calendarReady = sessionReady && (!isMaster || technicianFilter !== null);

  // Hidden in Settings (Technicians Hide) → active=false; keep off the calendar UI.
  const visibleTechnicians = technicians.filter((t) => t.active);
  const hiddenTechnicianIds = new Set(
    technicians.filter((t) => !t.active).map((t) => t.id)
  );
  const isHiddenTechnician = (technicianId: string | null | undefined) =>
    Boolean(technicianId && hiddenTechnicianIds.has(technicianId));

  if (!token || !calendarReady || loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <p className="text-charcoal/60">Loading calendar...</p>
      </div>
    );
  }

  const weekStart = viewWeekStart!;
  const weekEnd = viewWeekEnd!;

  const isCustomerBookableDate = (date: Date) => {
    const d = startOfDay(date);
    return d >= startOfDay(bookableRange.minBookableDate) && d <= startOfDay(bookableRange.rangeEnd);
  };

  const activeBookings = bookings.filter((b) => {
    if (b.status === "cancelled") return false;
    if (isMaster && isHiddenTechnician(b.technicianId)) return false;
    if (isMaster && resolvedTechnicianFilter !== "all" && b.technicianId !== resolvedTechnicianFilter) {
      return false;
    }
    const bookingDate = parse(b.date, "yyyy-MM-dd", new Date());
    return bookingDate >= weekStart && bookingDate <= weekEnd;
  });

  const showAllTechnicians = isMaster && resolvedTechnicianFilter === "all";

  // Group bookings by date
  const bookingsByDate: Record<string, Booking[]> = {};
  activeBookings.forEach((booking) => {
    if (!bookingsByDate[booking.date]) {
      bookingsByDate[booking.date] = [];
    }
    bookingsByDate[booking.date].push(booking);
  });

  const getBookingsForDate = (date: Date): Booking[] => {
    const dateStr = format(date, "yyyy-MM-dd");
    return bookingsByDate[dateStr] || [];
  };

  const visibleTimeOffBlocks = isMaster
    ? timeOffBlocks.filter((block) => !isHiddenTechnician(block.technicianId))
    : timeOffBlocks;

  // Build set of dates that have time off (any block overlapping that day)
  const timeOffByDate: Record<string, boolean> = {};
  visibleTimeOffBlocks.forEach((block) => {
    let d = parse(block.startDate, "yyyy-MM-dd", new Date());
    const end = parse(block.endDate, "yyyy-MM-dd", new Date());
    while (d <= end) {
      timeOffByDate[format(d, "yyyy-MM-dd")] = true;
      d = addDays(d, 1);
    }
  });

  const hasTimeOff = (date: Date) => timeOffByDate[format(date, "yyyy-MM-dd")] === true;

  // Weekly working hours of whoever's calendar is shown ("Everyone" = only days nobody works).
  const scheduleHours = (techId: string | null | undefined): WeeklyWorkingHours | null =>
    (techId && technicians.find((t) => t.id === techId)?.workingHours) ||
    (techId && techId === myTechnicianId ? myWorkingHours : null) ||
    null;
  const shownSchedules: WeeklyWorkingHours[] = (
    resolvedTechnicianFilter === "all" && isMaster
      ? visibleTechnicians.map((t) => scheduleHours(t.id))
      : [scheduleHours(isMaster ? resolvedTechnicianFilter : myTechnicianId)]
  ).filter((h): h is WeeklyWorkingHours => h !== null);
  const hoursForDate = (dateStr: string) =>
    shownSchedules.map((week) => resolveHoursForDate(dateStr, week, salonOpen, salonClose));
  const isNotWorking = (dateStr: string) => {
    const days = hoursForDate(dateStr);
    return days.length > 0 && days.every((d) => d.isOff);
  };
  const workingHoursLabel = (dateStr: string): string | null => {
    if (shownSchedules.length !== 1) return null;
    const day = hoursForDate(dateStr)[0];
    return day && !day.isOff ? `${day.openTime}–${day.closeTime}` : null;
  };

  const getBlocksForDate = (dateStr: string): TimeOffBlock[] => {
    return visibleTimeOffBlocks.filter((block) => {
      const sel = parse(dateStr, "yyyy-MM-dd", new Date());
      const start = parse(block.startDate, "yyyy-MM-dd", new Date());
      const end = parse(block.endDate, "yyyy-MM-dd", new Date());
      return sel >= start && sel <= end;
    });
  };

  // Use today's calendar date (yyyy-MM-dd) so the highlighted square always matches the actual current day
  const todayDateStr = format(startOfDay(new Date()), "yyyy-MM-dd");
  const isToday = (date: Date) => format(startOfDay(date), "yyyy-MM-dd") === todayDateStr;
  const isPast = (date: Date) => date < startOfDay(new Date()) && !isToday(date);

  const selectedBookings = selectedDate ? bookingsByDate[selectedDate] || [] : [];
  const selectedBookingsByTime = [...selectedBookings].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
  const selectedBookingGroups = (() => {
    if (!isMaster) return [];
    const groups = new Map<string, { technicianId: string; name: string; bookings: Booking[] }>();
    for (const booking of selectedBookingsByTime) {
      const technicianId = booking.technicianId || "unknown";
      if (isHiddenTechnician(technicianId)) continue;
      const existing = groups.get(technicianId);
      if (existing) {
        existing.bookings.push(booking);
        continue;
      }
      groups.set(technicianId, {
        technicianId,
        name:
          booking.technician?.name ||
          visibleTechnicians.find((tech) => tech.id === technicianId)?.name ||
          "Technician",
        bookings: [booking],
      });
    }
    const ordered: { technicianId: string; name: string; bookings: Booking[] }[] = [];
    for (const tech of visibleTechnicians) {
      const group = groups.get(tech.id);
      if (!group) continue;
      group.name = tech.name;
      ordered.push(group);
      groups.delete(tech.id);
    }
    for (const group of groups.values()) ordered.push(group);
    return ordered;
  })();
  const selectedBlocks = selectedDate ? getBlocksForDate(selectedDate) : [];
  const canManageOwnTimeOff =
    Boolean(myTechnicianId) &&
    (!isMaster || resolvedTechnicianFilter === "all" || resolvedTechnicianFilter === myTechnicianId);

  const ownerTechnician =
    visibleTechnicians.find((tech) => tech.id === myTechnicianId) ??
    visibleTechnicians.find((tech) => tech.role === "master");
  const otherTechnicians = visibleTechnicians.filter((tech) => tech.id !== ownerTechnician?.id);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 min-w-0">
      <div className="mb-4 sm:mb-6">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h1 className="font-serif text-2xl font-semibold text-charcoal shrink-0">Calendar</h1>
          <Link
            href="/admin"
            title="Admin home"
            aria-label="Admin home"
            className="inline-flex items-center justify-center h-[38px] w-[38px] rounded-lg border border-slate-200 text-charcoal/70 hover:text-navy hover:bg-slate-50 hover:border-slate-300 transition shrink-0"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="w-[18px] h-[18px]">
              <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
            </svg>
          </Link>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isMaster && technicians.length > 0 && (
            <select
              id="calendar-technician-filter"
              value={technicianFilter ?? "all"}
              onChange={(e) => setTechnicianFilter(e.target.value)}
              aria-label="Technician schedule"
              title="Technician schedule"
              className="h-[38px] min-w-[140px] max-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-charcoal"
            >
              {ownerTechnician && (
                <option value={ownerTechnician.id}>{ownerTechnician.name}</option>
              )}
              {otherTechnicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.name}
                </option>
              ))}
              <option value="all">Everyone</option>
            </select>
          )}
          {canManageOwnTimeOff && (
            <CalendarTimeOffAdd
              openTime={salonOpen}
              closeTime={salonClose}
              defaultDate={selectedDate}
              onSuccess={refreshCalendar}
              getAuthHeaders={getAuthHeaders}
            />
          )}
          {myTechnicianId && (
            <CalendarWorkingHoursEdit
              technicianId={myTechnicianId}
              isMaster={isMaster}
              getAuthHeaders={getAuthHeaders}
              onSaved={(workingHours) => {
                setMyWorkingHours(workingHours);
                setTechnicians((list) =>
                  list.map((t) => (t.id === myTechnicianId ? { ...t, workingHours } : t))
                );
              }}
            />
          )}
        </div>
      </div>

      {/* Calendar grids, then day detail below on mobile / right on desktop */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <div className="flex-1 min-w-0 w-full flex flex-col sm:flex-row sm:flex-wrap gap-6">
          {calendarMonths.map(({ days, monthStart, monthEnd, title }) => {
            const monthKey = bookingMonthKey(monthStart);
            const publicVisible = isBookingMonthVisible(monthKey, hiddenBookingMonths);
            return (
            <div
              key={title}
              className={`bg-white rounded-xl border p-4 sm:p-6 flex-1 min-w-[300px] ${
                isMaster && !publicVisible ? "border-slate-200 opacity-75" : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-charcoal">{title}</h3>
                  {isMaster && (
                    <p className="text-[11px] text-charcoal/45 mt-0.5">
                      {publicVisible ? "Shown on public booking" : "Hidden from public booking"}
                    </p>
                  )}
                </div>
                {isMaster && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-charcoal/45">
                      {savingMonthKey === monthKey ? "Saving…" : publicVisible ? "Shown" : "Hidden"}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={publicVisible}
                      aria-label={`Show ${title} on public booking`}
                      disabled={savingMonthKey === monthKey}
                      onClick={() => togglePublicBookingMonth(monthKey, !publicVisible)}
                      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors touch-manipulation disabled:opacity-60 ${
                        publicVisible ? "bg-navy" : "bg-slate-200"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                          publicVisible ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>
              {/* Day Headers */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                  <div key={day} className="text-center text-sm font-medium text-charcoal/60 py-2">
                    {day}
                  </div>
                ))}
              </div>
              {/* Calendar Days */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {days.map((day) => {
                  const dayBookings = getBookingsForDate(day);
                  const dateStr = format(day, "yyyy-MM-dd");
                  const isSelected = selectedDate === dateStr;
                  const isCurrentMonth = day >= monthStart && day <= monthEnd;
                  const dayHasTimeOff = hasTimeOff(day);
                  const dayOff = isNotWorking(dateStr);

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => selectDate(isSelected ? null : dateStr)}
                      className={`
                        relative aspect-square overflow-hidden p-1.5 sm:p-2 rounded-lg border-2 transition-all touch-manipulation min-h-[44px]
                        ${isToday(day) ? "border-navy bg-navy/5" : "border-slate-200"}
                        ${isPast(day) ? "bg-slate-300 text-slate-500 hover:bg-slate-300" : ""}
                        ${!isPast(day) && !isCurrentMonth ? "bg-slate-50/50 text-slate-400" : ""}
                        ${dayOff && !isPast(day) ? "bg-slate-100 border-dashed border-slate-300" : ""}
                        ${dayHasTimeOff && !dayOff && !isPast(day) ? "bg-violet-50/80 border-violet-200/60" : ""}
                        ${isSelected ? "ring-2 ring-navy ring-offset-2" : ""}
                        ${isCurrentMonth && !isPast(day) && isCustomerBookableDate(day) ? "hover:border-navy/50 hover:bg-slate-50" : ""}
                        ${isCurrentMonth && !isPast(day) && !isCustomerBookableDate(day) ? "opacity-70" : ""}
                      `}
                    >
                      <div className="flex flex-col h-full">
                        <div className={`text-sm font-medium mb-1 ${isToday(day) ? "text-navy" : isPast(day) ? "text-slate-500" : !isCurrentMonth ? "text-slate-400" : "text-charcoal"}`}>
                          {format(day, "d")}
                        </div>
                        {dayOff ? (
                          <div className="text-[10px] sm:text-xs text-slate-500 font-medium truncate" title="Not working (weekly hours)">
                            Off
                          </div>
                        ) : (
                          dayHasTimeOff && (
                            <div className="text-[10px] sm:text-xs text-violet-600 font-medium truncate" title="Time off">
                              Time off
                            </div>
                          )
                        )}
                        {dayBookings.length > 0 && (
                          <div
                            className={`absolute bottom-1 left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 text-[10px] sm:text-xs leading-none font-semibold px-1.5 py-0.5 sm:py-1 rounded-full whitespace-nowrap ${
                              dayBookings.some((b) => b.status !== "confirmed")
                                ? "bg-amber-100 text-amber-800"
                                : "bg-green-100 text-green-800"
                            }`}
                            title={[...dayBookings]
                              .sort((a, b) => a.startTime.localeCompare(b.startTime))
                              .map(
                                (b) =>
                                  `${b.startTime} ${b.customerName}${showAllTechnicians && b.technician?.name ? ` (${b.technician.name})` : ""}${b.status !== "confirmed" ? " · deposit pending" : ""}${(b.rescheduleCount ?? 0) > 0 ? " · rescheduled" : ""}`
                              )
                              .join("\n")}
                          >
                            {dayBookings.length}
                            {dayBookings.some((b) => (b.rescheduleCount ?? 0) > 0) && <span aria-label="includes a rescheduled booking">↻</span>}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            );
          })}
        </div>

        <div ref={detailPanelRef} className="w-full lg:w-80 lg:shrink-0 lg:top-4 scroll-mt-6">
          {selectedDate && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-charcoal">
                  {format(parse(selectedDate, "yyyy-MM-dd", new Date()), "EEEE, d MMMM yyyy")}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-sm text-charcoal/60 hover:text-charcoal shrink-0"
                >
                  Close
                </button>
              </div>

              {isNotWorking(selectedDate) ? (
                <p className="text-sm text-slate-600 bg-slate-100 border border-dashed border-slate-300 rounded-lg px-3 py-2">
                  Not working — this day is off in the weekly Hours, so customers can&apos;t book it.
                </p>
              ) : (
                workingHoursLabel(selectedDate) && (
                  <p className="text-sm text-charcoal/60">Working hours {workingHoursLabel(selectedDate)}</p>
                )
              )}

              {selectedBlocks.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-violet-700 mb-2">Time off</p>
                  <div className="space-y-2">
                    {selectedBlocks.map((block) => {
                      const canRemove = block.technicianId === myTechnicianId;
                      const techName =
                        block.technician?.name ??
                        technicians.find((t) => t.id === block.technicianId)?.name;
                      return (
                        <div
                          key={block.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-lg border border-violet-200 bg-violet-50/80 text-sm text-charcoal"
                        >
                          <div className="min-w-0">
                            {techName && (
                              <p className="font-medium text-violet-900 mb-0.5">{techName}</p>
                            )}
                            <p className="text-charcoal/80">
                              {block.startDate === block.endDate ? (
                                <>{block.startTime} – {block.endTime}</>
                              ) : (
                                <>
                                  {block.startDate} {block.startTime} – {block.endDate}{" "}
                                  {block.endTime}
                                </>
                              )}
                            </p>
                          </div>
                          {canRemove && (
                            <button
                              type="button"
                              onClick={() => removeTimeOff(block.id)}
                              className="shrink-0 text-xs text-red-600 hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedBookings.length > 0 ? (
                <div className="space-y-4">
                  {(isMaster
                    ? selectedBookingGroups
                    : [{ technicianId: "self", name: "Bookings", bookings: selectedBookingsByTime }]
                  ).map((group) => (
                    <div key={group.technicianId} className="space-y-3">
                      <p className="text-sm font-medium text-charcoal">{group.name}</p>
                      {group.bookings.map((booking) => (
                        <div
                          key={booking.id}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setHistoryTarget({
                              bookingId: booking.id,
                              customerName: booking.customerName,
                              customerEmail: booking.customerEmail,
                              customerPhone: booking.customerPhone,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setHistoryTarget({
                                bookingId: booking.id,
                                customerName: booking.customerName,
                                customerEmail: booking.customerEmail,
                                customerPhone: booking.customerPhone,
                              });
                            }
                          }}
                          title="View customer booking history"
                          className="relative flex flex-wrap items-center justify-between gap-4 p-4 pr-10 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer hover:border-navy/30 hover:bg-slate-100/80 transition"
                        >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cancelBooking(booking.id);
                          }}
                          disabled={cancellingId === booking.id}
                          aria-label="Cancel booking"
                          title="Cancel booking"
                          className="absolute top-2 right-2 inline-flex items-center justify-center w-6 h-6 rounded-full text-red-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                          </svg>
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium text-charcoal">{booking.customerName}</span>
                            <span
                              className={`text-xs px-2 py-0.5 rounded shrink-0 ${
                                booking.status === "confirmed"
                                  ? "bg-green-100 text-green-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {booking.status === "confirmed" ? "Confirmed" : "Pending deposit"}
                            </span>
                          </div>
                          <p className="text-sm text-charcoal/80">
                            {booking.service.name} · {booking.startTime}–{booking.endTime}
                            {booking.technician?.name && <> · {booking.technician.name}</>}
                          </p>
                          <p className="text-xs text-charcoal/60 mt-1">
                            {booking.customerPhone ? (
                              <CopyPhoneButton phone={booking.customerPhone} />
                            ) : (
                              booking.customerEmail || "No contact"
                            )}
                            {" · "}
                            {booking.certificateItemId
                              ? "Paid in full by gift certificate"
                              : `${formatCurrency(booking.depositAmount)} deposit`}
                          </p>
                          <RescheduledNote booking={booking} />
                          {booking.notes && booking.notes.trim() && (
                            <p className="text-sm text-navy mt-2 italic border-l-2 border-navy/30 pl-2">
                              📝 Special request: {booking.notes}
                            </p>
                          )}
                          {booking.status === "pending_deposit" && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                confirmDeposit(booking.id);
                              }}
                              disabled={confirmingId === booking.id}
                              className="mt-3 px-3 py-1.5 rounded-lg bg-navy text-white text-sm font-medium hover:bg-navy-light disabled:opacity-50 transition"
                            >
                              {confirmingId === booking.id ? "Confirming…" : "Mark deposit paid"}
                            </button>
                          )}
                        </div>
                      </div>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                selectedBlocks.length === 0 && (
                  <p className="text-sm text-charcoal/60 text-center py-2">No bookings on this day.</p>
                )
              )}

              {isMaster &&
                resolvedTechnicianFilter !== "all" &&
                resolvedTechnicianFilter !== myTechnicianId &&
                !canManageOwnTimeOff && (
                  <p className="text-xs text-charcoal/50">
                    To add your own time off, choose your name in the schedule dropdown.
                  </p>
                )}
            </div>
          )}

          {!selectedDate && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 text-center">
              <p className="text-sm text-charcoal/60">Choose date</p>
            </div>
          )}
        </div>
      </div>

      <CustomerBookingHistoryModal
        open={historyTarget !== null}
        target={historyTarget}
        getAuthHeaders={getAuthHeaders}
        onClose={() => setHistoryTarget(null)}
        canManageBlacklist={isMaster}
      />
    </div>
  );
}
