"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type CompactTimeSelectProps = {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  className?: string;
  /** Extra classes for the portaled listbox (e.g. higher z-index over modals). */
  menuClassName?: string;
  "aria-label"?: string;
  id?: string;
};

type MenuPos = { top: number; left: number; width: number; maxHeight: number };

function samePos(a: MenuPos | null, b: MenuPos): boolean {
  if (!a) return false;
  return (
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.maxHeight === b.maxHeight
  );
}

/**
 * Compact time picker: one-line trigger + small scrollable popup (not native select).
 *
 * Important: do not re-run scrollIntoView on every scroll/reposition — a capture-phase
 * window scroll listener + scrollIntoView caused the list to rubber-band on mobile.
 */
export default function CompactTimeSelect({
  value,
  options,
  onChange,
  className = "",
  menuClassName = "",
  "aria-label": ariaLabel,
  id,
}: CompactTimeSelectProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const centeredForOpenRef = useRef(false);
  const listId = useId();

  const updatePos = () => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const gap = 4;
    const preferredMax = 224; // ~max-h-56 — short enough for a popover, tall enough to scroll
    const spaceBelow = window.innerHeight - rect.bottom - gap - 8;
    const spaceAbove = rect.top - gap - 8;
    const openUp = spaceBelow < 120 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(preferredMax, Math.max(120, openUp ? spaceAbove : spaceBelow));
    const top = openUp ? rect.top - gap - maxHeight : rect.bottom + gap;
    const next: MenuPos = {
      top,
      left: rect.left,
      width: Math.max(rect.width, 96),
      maxHeight,
    };
    setPos((prev) => (samePos(prev, next) ? prev : next));
  };

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      centeredForOpenRef.current = false;
      return;
    }
    updatePos();
    const onReposition = (e: Event) => {
      // Ignore scrolls that happen inside the listbox itself — otherwise every
      // wheel/touch scroll updates `pos` and used to snap the list back.
      const target = e.target;
      if (
        e.type === "scroll" &&
        listRef.current &&
        target instanceof Node &&
        (target === listRef.current || listRef.current.contains(target))
      ) {
        return;
      }
      updatePos();
    };
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (listRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Center the selected option once when the menu opens — never on subsequent scrolls.
  useEffect(() => {
    if (!open || !pos || !listRef.current || centeredForOpenRef.current) return;
    centeredForOpenRef.current = true;
    const selected = listRef.current.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!selected) return;
    // Set scrollTop directly so we don't fire a bubbling scroll that parents react to.
    const list = listRef.current;
    const selectedTop = selected.offsetTop;
    const selectedHeight = selected.offsetHeight;
    list.scrollTop = Math.max(0, selectedTop - list.clientHeight / 2 + selectedHeight / 2);
  }, [open, pos]);

  // Keep wheel / touch scrolling on the listbox; don't let parent panels steal it.
  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    if (!list) return;

    const onWheel = (e: WheelEvent) => {
      e.stopPropagation();
      const { scrollTop, scrollHeight, clientHeight } = list;
      const atTop = scrollTop <= 0 && e.deltaY < 0;
      const atBottom = scrollTop + clientHeight >= scrollHeight - 1 && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.stopPropagation();
    };

    list.addEventListener("wheel", onWheel, { passive: false });
    list.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      list.removeEventListener("wheel", onWheel);
      list.removeEventListener("touchmove", onTouchMove);
    };
  }, [open, pos]);

  const menu =
    open &&
    pos &&
    typeof document !== "undefined" &&
    createPortal(
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={ariaLabel}
        data-compact-time-menu=""
        style={{
          position: "fixed",
          top: pos.top,
          left: pos.left,
          width: pos.width,
          maxHeight: pos.maxHeight,
          height: pos.maxHeight,
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
          touchAction: "pan-y",
        }}
        className={`z-[60] overflow-y-auto overscroll-y-contain rounded-lg border border-slate-200 bg-white py-1 shadow-lg ${menuClassName}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {options.map((t) => {
          const selected = t === value;
          return (
            <li key={t} role="presentation">
              {/*
                Use a div (not <button>) so iOS Safari can pan-scroll the list —
                nested buttons commonly eat touch and only rubber-band.
              */}
              <div
                role="option"
                aria-selected={selected}
                tabIndex={-1}
                onClick={() => {
                  onChange(t);
                  setOpen(false);
                }}
                className={`w-full cursor-pointer px-3 py-1.5 text-left text-sm tabular-nums transition select-none ${
                  selected
                    ? "bg-navy/10 text-navy font-medium"
                    : "text-charcoal hover:bg-slate-50"
                }`}
              >
                {t}
              </div>
            </li>
          );
        })}
      </ul>,
      document.body
    );

  return (
    <div className={`relative ${className}`} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        id={id}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-left text-charcoal tabular-nums focus:border-navy/40 focus:ring-2 focus:ring-navy/10 outline-none inline-flex items-center justify-between gap-2"
      >
        <span>{value}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className={`w-4 h-4 text-charcoal/45 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {menu}
    </div>
  );
}
