"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type TutorialStep = {
  title: string;
  body: string;
  tip?: string;
};

type TutorialPopoverProps = {
  steps: TutorialStep[];
  storageKey: string;
  label: string;
  buttonClassName?: string;
  idleClassName?: string;
  activeClassName?: string;
  autoOpen?: boolean;
};

export default function TutorialPopover({
  steps,
  storageKey,
  label,
  buttonClassName = "",
  idleClassName = "border border-[#c7d2fe] bg-[#eef2ff] text-[#4338ca] hover:border-[#818cf8] hover:bg-[#e0e7ff]",
  activeClassName = "border border-[#6366f1] bg-[#6366f1] text-[#ffffff]",
  autoOpen = true,
}: TutorialPopoverProps) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(0);

  const markSeen = useCallback(() => {
    try {
      localStorage.setItem(storageKey, "1");
    } catch {
      // Storage unavailable; tutorial may show again next visit.
    }
  }, [storageKey]);

  useEffect(() => {
    if (!autoOpen) return;
    try {
      if (!localStorage.getItem(storageKey)) {
        const t = window.setTimeout(() => setOpen(true), 700);
        return () => window.clearTimeout(t);
      }
    } catch {
      // Ignore storage errors
    }
  }, [autoOpen, storageKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !panelRef.current || !rootRef.current) return;
    const width = panelRef.current.offsetWidth;
    const rect = rootRef.current.getBoundingClientRect();
    const margin = 8;
    const desired = rect.right - width;
    const clamped = Math.min(Math.max(desired, margin), window.innerWidth - width - margin);
    setLeft(clamped - rect.left);
  }, [open]);

  function close() {
    setOpen(false);
    markSeen();
  }

  function toggle() {
    if (open) {
      close();
    } else {
      setIndex(0);
      setOpen(true);
    }
  }

  const step = steps[index];
  const isLast = index === steps.length - 1;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-expanded={open}
        title={label}
        className={`inline-flex items-center justify-center text-sm font-bold transition touch-manipulation ${
          open ? activeClassName : idleClassName
        } ${buttonClassName}`}
      >
        ?
      </button>

      {open && step && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={label}
          style={{ left }}
          className="absolute top-full z-[90] mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-[#ddd6fe] bg-[#ffffff] p-4 text-left text-xs text-[#16233b] shadow-[0_12px_32px_rgba(76,29,149,0.22)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="rounded-full bg-gradient-to-r from-[#6366f1] to-[#ec4899] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ffffff]">
              Step {index + 1} of {steps.length}
            </span>
            <button
              type="button"
              onClick={close}
              className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[#6b7a90] hover:bg-[#f1f5f9] hover:text-[#16233b]"
            >
              Skip
            </button>
          </div>

          <h3 className="text-sm font-bold text-[#1e3a5f]">{step.title}</h3>
          <p className="mt-1 leading-relaxed text-[#3b4b63]">{step.body}</p>
          {step.tip && (
            <p className="mt-2 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-2.5 py-1.5 text-[11px] leading-snug text-[#8a5d16]">
              Tip: {step.tip}
            </p>
          )}

          <div className="mt-3 flex items-center justify-between">
            <div className="flex gap-1" aria-hidden>
              {steps.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === index ? "w-4 bg-[#8b5cf6]" : "w-1.5 bg-[#d8e2f0]"
                  }`}
                />
              ))}
            </div>
            <div className="flex gap-1.5">
              {index > 0 && (
                <button
                  type="button"
                  onClick={() => setIndex((i) => i - 1)}
                  className="rounded-lg border border-[#d8e2f0] bg-[#ffffff] px-3 py-1.5 font-semibold text-[#1e3a5f] hover:bg-[#f8fafc]"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => (isLast ? close() : setIndex((i) => i + 1))}
                className="rounded-lg bg-gradient-to-r from-[#6366f1] via-[#8b5cf6] to-[#ec4899] px-3.5 py-1.5 font-bold text-[#ffffff] hover:opacity-95"
              >
                {isLast ? "Got it" : "Next"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
