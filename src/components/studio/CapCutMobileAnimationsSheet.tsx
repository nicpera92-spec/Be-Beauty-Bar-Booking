"use client";

import type { ClipAnimIn, ClipAnimOut, StudioClip } from "@/lib/studio/types";

export type MobileAnimPreset = {
  id: string;
  label: string;
  hint: string;
  animIn: ClipAnimIn;
  animOut: ClipAnimOut;
};

/** v1 salon-safe presets only — polished over a large inconsistent catalogue. */
export const MOBILE_V1_ANIM_PRESETS: MobileAnimPreset[] = [
  { id: "none", label: "None", hint: "Clear", animIn: "none", animOut: "none" },
  { id: "fade-in", label: "Fade In", hint: "Soft open", animIn: "fade-in", animOut: "none" },
  {
    id: "subtle-zoom",
    label: "Subtle Zoom",
    hint: "Gentle push",
    animIn: "zoom-in",
    animOut: "none",
  },
  {
    id: "simple-slide",
    label: "Simple Slide",
    hint: "Side in",
    animIn: "slide-left",
    animOut: "none",
  },
  { id: "fade-out", label: "Fade Out", hint: "Soft exit", animIn: "none", animOut: "fade-out" },
  {
    id: "zoom-out",
    label: "Zoom Out",
    hint: "Pull away",
    animIn: "none",
    animOut: "zoom-out",
  },
  {
    id: "slide-away",
    label: "Slide Away",
    hint: "Exit side",
    animIn: "none",
    animOut: "slide-left",
  },
  {
    id: "fade-zoom",
    label: "Fade + Zoom",
    hint: "Combo",
    animIn: "fade-in",
    animOut: "zoom-out",
  },
];

type AnimTab = "in" | "out" | "combo";

interface CapCutMobileAnimationsSheetProps {
  clip: StudioClip;
  tab: AnimTab;
  onTabChange: (tab: AnimTab) => void;
  onApply: (patch: Partial<StudioClip>) => void;
  onConfirm: () => void;
}

export function CapCutMobileAnimationsSheet({
  clip,
  tab,
  onTabChange,
  onApply,
  onConfirm,
}: CapCutMobileAnimationsSheetProps) {
  const durationSec = Math.max(0.1, Math.min(2.5, clip.animDurationSec ?? 0.5));
  const maxDur = Math.max(0.5, Math.min(2.5, (clip.durationSec ?? 3) * 0.45));

  const activePresetId =
    MOBILE_V1_ANIM_PRESETS.find(
      (p) => p.animIn === (clip.animIn ?? "none") && p.animOut === (clip.animOut ?? "none")
    )?.id ?? null;

  return (
    <div
      data-mobile-animations-sheet="true"
      className="flex shrink-0 flex-col border-t border-[#2a3344] bg-[#121821] text-[#e8eef8]"
    >
      <div className="flex items-center gap-2 border-b border-[#1e2633] px-3 py-2">
        <div className="flex flex-1 gap-1 rounded-lg bg-[#1a2230] p-0.5" role="tablist">
          {(
            [
              { id: "in", label: "In" },
              { id: "out", label: "Out" },
              { id: "combo", label: "Combo" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => onTabChange(t.id)}
              className={`flex-1 rounded-md py-1.5 text-[11px] font-bold touch-manipulation transition ${
                tab === t.id ? "bg-[#06b6d4] text-[#041016]" : "text-[#9aa8bc]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          data-anim-confirm="true"
          onClick={onConfirm}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#06b6d4] text-sm font-bold text-[#041016] touch-manipulation"
          aria-label="Confirm animation"
          title="Done"
        >
          ✓
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 px-3 py-3">
        {MOBILE_V1_ANIM_PRESETS.filter((p) => {
          if (tab === "in") return p.animOut === "none" && (p.id === "none" || p.animIn !== "none");
          if (tab === "out") return p.animIn === "none";
          return (p.animIn !== "none" && p.animOut !== "none") || p.id === "none";
        }).map((p) => {
          const active = activePresetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              data-mobile-anim-preset={p.id}
              aria-pressed={active}
              onClick={() => onApply({ animIn: p.animIn, animOut: p.animOut })}
              className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2 touch-manipulation transition ${
                active
                  ? "border-[#06b6d4] bg-[#0e3a45] ring-2 ring-[#06b6d4]/50"
                  : "border-[#2a3344] bg-[#1a2230]"
              }`}
            >
              <span
                className={`flex h-10 w-full items-center justify-center rounded-lg text-[11px] font-bold ${
                  active ? "bg-[#06b6d4]/20 text-[#67e8f9]" : "bg-[#0d121a] text-[#cbd5e1]"
                }`}
              >
                {p.id === "none"
                  ? "∅"
                  : p.id === "fade-in" || p.id === "fade-out"
                    ? "◐"
                    : p.id === "subtle-zoom" || p.id === "zoom-out" || p.id === "fade-zoom"
                      ? "＋"
                      : "→"}
              </span>
              <span className="text-[10px] font-semibold leading-tight text-center">{p.label}</span>
              <span className="text-[9px] text-[#7dd3fc]/80">{p.hint}</span>
            </button>
          );
        })}
      </div>

      <label className="block space-y-1 border-t border-[#1e2633] px-3 py-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#9aa8bc]">Duration</span>
          <span className="font-mono font-bold text-[#67e8f9]" data-anim-duration-value="true">
            {durationSec.toFixed(1)}s
          </span>
        </div>
        <input
          type="range"
          min={0.1}
          max={Number(maxDur.toFixed(1))}
          step={0.1}
          value={durationSec}
          data-anim-duration-slider="true"
          onChange={(e) =>
            onApply({ animDurationSec: Number(parseFloat(e.target.value).toFixed(1)) })
          }
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#2a3344] accent-[#06b6d4]"
        />
      </label>
    </div>
  );
}
