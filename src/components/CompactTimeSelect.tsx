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

/** Compact time picker: one-line trigger + small scrollable popup (not native select). */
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
  const listId = useId();

  const updatePos = () => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const gap = 4;
    const preferredMax = 192; // ~max-h-48
    const spaceBelow = window.innerHeight - rect.bottom - gap - 8;
    const spaceAbove = rect.top - gap - 8;
    const openUp = spaceBelow < 120 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(preferredMax, Math.max(96, openUp ? spaceAbove : spaceBelow));
    const top = openUp ? rect.top - gap - maxHeight : rect.bottom + gap;
    setPos({
      top,
      left: rect.left,
      width: rect.width,
      maxHeight,
    });
  };

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePos();
    const onReposition = () => updatePos();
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

  useEffect(() => {
    if (!open || !listRef.current) return;
    const selected = listRef.current.querySelector<HTMLElement>('[aria-selected="true"]');
    selected?.scrollIntoView({ block: "center" });
  }, [open, value, pos]);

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
        style={{
          position: "fixed",
          top: pos.top,
          left: pos.left,
          width: pos.width,
          maxHeight: pos.maxHeight,
        }}
        className={`z-[60] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] rounded-lg border border-slate-200 bg-white py-1 shadow-lg ${menuClassName}`}
        data-compact-time-menu=""
        onMouseDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
      >
        {options.map((t) => {
          const selected = t === value;
          return (
            <li key={t} role="option" aria-selected={selected}>
              <button
                type="button"
                onClick={() => {
                  onChange(t);
                  setOpen(false);
                }}
                className={`w-full px-3 py-1.5 text-left text-sm tabular-nums transition ${
                  selected
                    ? "bg-navy/10 text-navy font-medium"
                    : "text-charcoal hover:bg-slate-50"
                }`}
              >
                {t}
              </button>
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
