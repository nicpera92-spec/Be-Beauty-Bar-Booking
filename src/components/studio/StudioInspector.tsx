"use client";

import { useMemo, useState } from "react";
import { EffectPreviewThumb } from "./EffectPreviewThumb";
import { toggleColorGrade } from "@/lib/studio/effectStack";
import { FOCAL_PRESET_POINTS } from "@/lib/studio/smartReframe";
import type {
  BlendMode,
  ClipAnimIn,
  ClipAnimOut,
  ColorGrade,
  LayerFontFamily,
  MotionStyle,
  SelectionTarget,
  SpeedCurveId,
  StickerAnimationStyle,
  StudioAudioClip,
  StudioClip,
  StudioEffectLayer,
  StudioOverlay,
  StudioProject,
  StudioStickerLayer,
  StudioTextLayer,
  TextAnimationStyle,
  TransitionStyle,
} from "@/lib/studio/types";

export const TRANSITION_OPTIONS: { id: TransitionStyle; label: string }[] = [
  { id: "none", label: "None (Cut)" },
  { id: "crossfade", label: "Crossfade" },
  { id: "dip-dark", label: "Dip Black" },
  { id: "dip-white", label: "Dip White" },
  { id: "dip-gold", label: "Gold Glow" },
  { id: "slide-left", label: "Slide Left" },
  { id: "slide-right", label: "Slide Right" },
  { id: "slide-up", label: "Slide Up" },
  { id: "slide-down", label: "Slide Down" },
  { id: "wipe-left", label: "Wipe Left" },
  { id: "wipe-right", label: "Wipe Right" },
  { id: "zoom-dissolve", label: "Zoom In" },
  { id: "zoom-out", label: "Zoom Out" },
  { id: "whip-blur", label: "Whip Blur" },
  { id: "spin", label: "Spin" },
  { id: "glitch", label: "Glitch" },
  { id: "light-leak", label: "Light Leak" },
];

export const FILTER_OPTIONS: { id: ColorGrade; label: string }[] = [
  { id: "natural", label: "Original" },
  { id: "midnight-luxe", label: "Midnight Luxe" },
  { id: "warm-champagne", label: "Warm Gold" },
  { id: "clear-glow", label: "Clear Glow" },
  { id: "golden-hour", label: "Golden Hour" },
  { id: "rose-film", label: "Rose Silk" },
  { id: "soft-peach", label: "Soft Peach" },
  { id: "editorial-contrast", label: "Editorial" },
  { id: "crisp-studio", label: "Crisp Studio" },
  { id: "teal-orange", label: "Teal & Orange" },
  { id: "vintage-film", label: "Vintage 35mm" },
  { id: "moody-espresso", label: "Espresso" },
  { id: "bw-noir", label: "B&W Noir" },
];

export const ANIM_IN_OPTIONS: { id: ClipAnimIn; label: string }[] = [
  { id: "none", label: "None" },
  { id: "fade-in", label: "Fade In" },
  { id: "zoom-in", label: "Zoom In" },
  { id: "zoom-out", label: "Zoom Out" },
  { id: "slide-up", label: "Slide Up" },
  { id: "slide-down", label: "Slide Down" },
  { id: "slide-left", label: "Slide Left" },
  { id: "slide-right", label: "Slide Right" },
  { id: "pop", label: "Pop" },
  { id: "swing", label: "Swing" },
  { id: "blur-in", label: "Blur In" },
];

export const ANIM_OUT_OPTIONS: { id: ClipAnimOut; label: string }[] = [
  { id: "none", label: "None" },
  { id: "fade-out", label: "Fade Out" },
  { id: "zoom-out", label: "Zoom Out" },
  { id: "slide-down", label: "Slide Down" },
  { id: "slide-left", label: "Slide Left" },
  { id: "blur-out", label: "Blur Out" },
];

/** CapCut-style combo presets (In + Out applied together). */
export const ANIM_COMBO_OPTIONS: {
  id: string;
  label: string;
  animIn: ClipAnimIn;
  animOut: ClipAnimOut;
}[] = [
  { id: "none", label: "None", animIn: "none", animOut: "none" },
  { id: "fade", label: "Fade", animIn: "fade-in", animOut: "fade-out" },
  { id: "zoom", label: "Subtle Zoom", animIn: "zoom-in", animOut: "zoom-out" },
  { id: "slide", label: "Simple Slide", animIn: "slide-left", animOut: "slide-left" },
  { id: "pop-fade", label: "Pop + Fade", animIn: "pop", animOut: "fade-out" },
  { id: "blur", label: "Blur", animIn: "blur-in", animOut: "blur-out" },
];

type AnimTab = "in" | "out" | "combo";

function ClipAnimationsPanel({
  clip,
  onUpdateClip,
}: {
  clip: StudioClip;
  onUpdateClip: (clipId: string, patch: Partial<StudioClip>, enableManual?: boolean) => void;
}) {
  const [tab, setTab] = useState<AnimTab>("in");
  const durationSec = Math.max(0.1, Math.min(2.5, clip.animDurationSec ?? 0.5));
  const maxDur = Math.max(0.5, Math.min(2.5, (clip.durationSec ?? 3) * 0.45));

  const activeComboId = useMemo(() => {
    const match = ANIM_COMBO_OPTIONS.find(
      (c) =>
        c.animIn === (clip.animIn ?? "none") && c.animOut === (clip.animOut ?? "none")
    );
    return match?.id ?? null;
  }, [clip.animIn, clip.animOut]);

  return (
    <div className={CARD_CLS} data-clip-animations-panel="true">
      <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
        Animations
      </div>
      <div className="flex gap-1 rounded-lg bg-[#e8eef8] p-0.5" role="tablist" aria-label="Animation type">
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
            data-anim-tab={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-md py-1.5 text-[11px] font-bold touch-manipulation transition ${
              tab === t.id
                ? "bg-[#1e3a5f] text-[#ffffff] shadow-2xs"
                : "text-[#3b506e] hover:bg-[#ffffff]/70"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "in" && (
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4" data-anim-in-grid="true">
          {ANIM_IN_OPTIONS.map((a) => {
            const active = (clip.animIn ?? "none") === a.id;
            return (
              <button
                key={a.id}
                type="button"
                data-anim-in={a.id}
                aria-pressed={active}
                onClick={() => onUpdateClip(clip.id, { animIn: a.id })}
                className={`rounded-lg px-1.5 py-2 text-[10px] font-semibold touch-manipulation transition ${
                  active
                    ? "bg-[#1e3a5f] text-[#ffffff] ring-2 ring-[#38bdf8] shadow-2xs"
                    : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                }`}
              >
                {a.label}
              </button>
            );
          })}
        </div>
      )}

      {tab === "out" && (
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4" data-anim-out-grid="true">
          {ANIM_OUT_OPTIONS.map((a) => {
            const active = (clip.animOut ?? "none") === a.id;
            return (
              <button
                key={a.id}
                type="button"
                data-anim-out={a.id}
                aria-pressed={active}
                onClick={() => onUpdateClip(clip.id, { animOut: a.id })}
                className={`rounded-lg px-1.5 py-2 text-[10px] font-semibold touch-manipulation transition ${
                  active
                    ? "bg-[#1e3a5f] text-[#ffffff] ring-2 ring-[#38bdf8] shadow-2xs"
                    : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                }`}
              >
                {a.label}
              </button>
            );
          })}
        </div>
      )}

      {tab === "combo" && (
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4" data-anim-combo-grid="true">
          {ANIM_COMBO_OPTIONS.map((c) => {
            const active = activeComboId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                data-anim-combo={c.id}
                aria-pressed={active}
                onClick={() =>
                  onUpdateClip(clip.id, { animIn: c.animIn, animOut: c.animOut })
                }
                className={`rounded-lg px-1.5 py-2 text-[10px] font-semibold touch-manipulation transition ${
                  active
                    ? "bg-[#1e3a5f] text-[#ffffff] ring-2 ring-[#38bdf8] shadow-2xs"
                    : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      )}

      <label className="block space-y-1 border-t border-[#e2e8f0] pt-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-[#3b506e]">Duration</span>
          <span className="font-mono font-bold text-[#0e7490]" data-anim-duration-value="true">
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
            onUpdateClip(clip.id, {
              animDurationSec: Number(parseFloat(e.target.value).toFixed(1)),
            })
          }
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#d8e3f2] accent-[#06b6d4]"
        />
      </label>
    </div>
  );
}

export const CAMERA_MOTION_OPTIONS: { id: MotionStyle; label: string; icon: string }[] = [
  { id: "auto", label: "Auto", icon: "✦" },
  { id: "zoom-in", label: "Zoom In", icon: "＋" },
  { id: "zoom-out", label: "Zoom Out", icon: "－" },
  { id: "pan-left", label: "Pan Left", icon: "←" },
  { id: "pan-right", label: "Pan Right", icon: "→" },
  { id: "static", label: "Still", icon: "■" },
];

export const TEXT_ANIM_OPTIONS: { id: TextAnimationStyle; label: string }[] = [
  { id: "none", label: "None" },
  { id: "fade", label: "Fade" },
  { id: "typewriter", label: "Typewriter" },
  { id: "pop", label: "Pop Up" },
  { id: "slide-up", label: "Slide Up" },
  { id: "slide-left", label: "Slide Left" },
  { id: "bounce", label: "Bounce" },
  { id: "glow", label: "Glow" },
  { id: "karaoke", label: "Karaoke" },
];

export const SPEED_CURVES: { id: SpeedCurveId; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "montage", label: "Montage" },
  { id: "hero", label: "Hero" },
  { id: "bullet", label: "Bullet" },
  { id: "jump-cut", label: "Jump Cut" },
  { id: "flash-in", label: "Flash In" },
  { id: "flash-out", label: "Flash Out" },
];

export const BLEND_MODES: { id: BlendMode; label: string }[] = [
  { id: "source-over", label: "Normal" },
  { id: "screen", label: "Screen" },
  { id: "multiply", label: "Multiply" },
  { id: "overlay", label: "Overlay" },
  { id: "lighten", label: "Lighten" },
  { id: "darken", label: "Darken" },
  { id: "soft-light", label: "Soft Light" },
  { id: "hard-light", label: "Hard Light" },
];

export const TEXT_STYLE_PRESETS: {
  id: string;
  label: string;
  sampleBg: string;
  sampleColor: string;
  sampleClass?: string;
  patch: Partial<StudioTextLayer>;
}[] = [
  {
    id: "luxury-gold",
    label: "Luxury Gold",
    sampleBg: "#172033",
    sampleColor: "#f5e3be",
    sampleClass: "font-serif tracking-widest uppercase",
    patch: {
      fontFamily: "editorial",
      color: "#f5e3be",
      strokeWidth: 0,
      bgOpacity: 0.45,
      bgColor: "#090c14",
      bold: false,
      uppercase: true,
      shadow: true,
    },
  },
  {
    id: "caption-pill",
    label: "Caption Pill",
    sampleBg: "#111827",
    sampleColor: "#ffffff",
    sampleClass: "font-sans font-bold",
    patch: {
      fontFamily: "modern",
      color: "#ffffff",
      strokeWidth: 3,
      strokeColor: "#000000",
      bgOpacity: 0.72,
      bgColor: "#080b12",
      bold: true,
      uppercase: false,
    },
  },
  {
    id: "bold-hook",
    label: "Viral Hook",
    sampleBg: "#e9eff8",
    sampleColor: "#111827",
    sampleClass: "font-black uppercase tracking-tight",
    patch: {
      fontFamily: "impact",
      color: "#ffffff",
      strokeWidth: 7,
      strokeColor: "#000000",
      bgOpacity: 0,
      bold: true,
      uppercase: true,
      shadow: true,
    },
  },
  {
    id: "neon-glow",
    label: "Neon Glow",
    sampleBg: "#1b2540",
    sampleColor: "#fde7b0",
    sampleClass: "font-bold drop-shadow-[0_0_6px_rgba(230,200,138,0.9)]",
    patch: {
      fontFamily: "modern",
      color: "#ffffff",
      strokeWidth: 2,
      strokeColor: "#e6c88a",
      glowColor: "#e6c88a",
      bgOpacity: 0,
      bold: true,
      animation: "glow",
    },
  },
  {
    id: "frosted",
    label: "Glass Card",
    sampleBg: "#dce6f5",
    sampleColor: "#1e3a5f",
    sampleClass: "font-semibold",
    patch: {
      fontFamily: "modern",
      color: "#ffffff",
      strokeWidth: 0,
      bgColor: "#ffffff",
      bgOpacity: 0.22,
      bold: true,
      shadow: false,
    },
  },
  {
    id: "price-pill",
    label: "Gold Badge",
    sampleBg: "#e6c88a",
    sampleColor: "#151d2e",
    sampleClass: "font-bold uppercase tracking-wider",
    patch: {
      fontFamily: "modern",
      color: "#0b0d14",
      strokeWidth: 0,
      bgColor: "#e6c88a",
      bgOpacity: 0.96,
      bold: true,
      uppercase: true,
      shadow: false,
    },
  },
];

interface StudioInspectorProps {
  project: StudioProject;
  selection: SelectionTarget;
  currentTime: number;
  totalDurationSec: number;
  onUpdateClip: (clipId: string, patch: Partial<StudioClip>, enableManual?: boolean) => void;
  onApplyTransitionToAll: (style: TransitionStyle) => void;
  onSplitAtPlayhead: () => void;
  onFreezeFrame: () => void;
  onExtractClipAudio: (clip: StudioClip) => void;
  onDuplicateClip: (clipId: string) => void;
  onMoveClip: (clipId: string, dir: -1 | 1) => void;
  onDeleteClip: (clipId: string) => void;
  onAddKeyframe: (clipId: string) => void;
  onClearKeyframes: (clipId: string) => void;
  onUpdateOverlay: (id: string, patch: Partial<StudioOverlay>) => void;
  onDeleteOverlay: (id: string) => void;
  onUpdateTextLayer: (id: string, patch: Partial<StudioTextLayer>) => void;
  onDuplicateTextLayer: (id: string) => void;
  onDeleteTextLayer: (id: string) => void;
  onUpdateSticker: (id: string, patch: Partial<StudioStickerLayer>) => void;
  onDeleteSticker: (id: string) => void;
  onUpdateEffect: (id: string, patch: Partial<StudioEffectLayer>) => void;
  onDeleteEffect: (id: string) => void;
  onUpdateAudioClip: (id: string, patch: Partial<StudioAudioClip>) => void;
  onDeleteAudioClip: (id: string) => void;
  onFillOrReplaceClip?: (clipId: string) => void;
  onClearSlot?: (clipId: string) => void;
  pickingFocalClipId?: string | null;
  onTogglePickFocal?: (clipId: string) => void;
  onAutoFocusClip?: (clipId: string) => void;
}

const INPUT_CLS =
  "w-full rounded-lg border border-[#cdd9ea] bg-[#ffffff] px-2.5 py-1.5 text-[11px] text-[#16233b] placeholder:text-[#8697b0] focus:border-[#1e3a5f] focus:outline-none";

const CARD_CLS = "space-y-2.5 rounded-xl border border-[#dce5f2] bg-[#f8fafd] p-2.5";

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#3b506e]">{label}</span>
        <span className="font-mono font-semibold text-[#1e3a5f]">{display ?? value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#d8e3f2] accent-[#1e3a5f]"
      />
    </label>
  );
}

export function StudioInspector({
  project,
  selection,
  totalDurationSec,
  onUpdateClip,
  onApplyTransitionToAll,
  onSplitAtPlayhead,
  onFreezeFrame,
  onExtractClipAudio,
  onDuplicateClip,
  onMoveClip,
  onDeleteClip,
  onAddKeyframe,
  onClearKeyframes,
  onUpdateOverlay,
  onDeleteOverlay,
  onUpdateTextLayer,
  onDuplicateTextLayer,
  onDeleteTextLayer,
  onUpdateSticker,
  onDeleteSticker,
  onUpdateEffect,
  onDeleteEffect,
  onUpdateAudioClip,
  onDeleteAudioClip,
  onFillOrReplaceClip,
  onClearSlot,
  pickingFocalClipId,
  onTogglePickFocal,
  onAutoFocusClip,
}: StudioInspectorProps) {
  if (selection.kind === "none") {
    return (
      <div className="p-4 text-center text-xs text-[#526580] space-y-2">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#eaf1fb] text-base text-[#1e3a5f]">
          ✦
        </div>
        <p className="font-semibold text-[#16233b]">Tap a clip to edit</p>
        <p className="leading-relaxed">
          Choose something on the timeline — clip, text, sticker, or sound — then tweak it here.
        </p>
      </div>
    );
  }

  // ── CLIP INSPECTOR ──────────────────────────────────────────────────────────
  if (selection.kind === "clip") {
    const idx = project.clips.findIndex((c) => c.id === selection.id);
    const clip = project.clips[idx];
    if (!clip) return null;

    return (
      <div className="space-y-3.5 p-3 text-xs text-[#16233b]">
        <div className="flex items-center justify-between gap-2 border-b border-[#e2eaf5] pb-2">
          <div className="min-w-0">
            <div className="truncate font-semibold text-[#16233b]">
              {clip.isPlaceholder ? clip.slotLabel || clip.name : clip.name}
            </div>
            <div className="text-[10px] text-[#5e718d]">
              {clip.isPlaceholder
                ? `Empty Template Slot · #${idx + 1}`
                : `${clip.kind === "video" ? "Video Clip" : "Photo Clip"} · ${
                    clip.slotLabel ? `Slot ${idx + 1}: ${clip.slotLabel}` : `Clip #${idx + 1}`
                  }`}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDeleteClip(clip.id)}
            className="rounded-lg border border-[#f5c2ca] bg-[#fff0f2] px-2.5 py-1 text-[11px] font-semibold text-[#b4233b] hover:bg-[#ffe1e6]"
          >
            Delete
          </button>
        </div>

        {/* Template slot fill / replace / clear controls */}
        {clip.isPlaceholder ? (
          <div className="space-y-2 rounded-xl border border-dashed border-[#a78bfa] bg-[#f5f3ff] p-2.5">
            <div className="text-[11px] font-semibold text-[#4c1d95]">
              {clip.slotHint || "Add a photo or video clip for this slot"}
            </div>
            <p className="text-[10px] text-[#6d28d9]">
              Your media auto-fits this slot&apos;s {(clip.durationSec ?? 3).toFixed(1)}s duration
              and keeps its transition.
            </p>
            {onFillOrReplaceClip && (
              <button
                type="button"
                onClick={() => onFillOrReplaceClip(clip.id)}
                className="w-full rounded-lg bg-gradient-to-r from-[#6366f1] via-[#8b5cf6] to-[#ec4899] py-2 text-[11px] font-semibold text-[#ffffff] shadow-sm hover:brightness-110"
              >
                + Add Photo or Video to Slot
              </button>
            )}
          </div>
        ) : (
          (onFillOrReplaceClip || (clip.slotLabel && onClearSlot)) && (
            <div className="flex gap-1.5">
              {onFillOrReplaceClip && (
                <button
                  type="button"
                  onClick={() => onFillOrReplaceClip(clip.id)}
                  className="flex-1 rounded-lg border border-[#c4b5fd] bg-[#f5f3ff] px-2 py-1.5 text-[11px] font-semibold text-[#5b21b6] hover:bg-[#ede9fe]"
                >
                  ↻ Replace Media
                </button>
              )}
              {clip.slotLabel && onClearSlot && (
                <button
                  type="button"
                  onClick={() => onClearSlot(clip.id)}
                  className="rounded-lg border border-[#d5e0ef] bg-[#ffffff] px-2.5 py-1.5 text-[11px] font-medium text-[#526580] hover:border-[#1e3a5f]"
                  title="Reset back to an empty template slot while keeping duration & transition"
                >
                  Clear Slot
                </button>
              )}
            </div>
          )
        )}

        {/* Quick CapCut Clip Actions */}
        <div className="grid grid-cols-3 gap-1.5">
          {!clip.isPlaceholder && (
            <button
              type="button"
              onClick={onSplitAtPlayhead}
              className="rounded-lg border border-[#d5e0ef] bg-[#ffffff] px-2 py-1.5 text-[11px] font-medium text-[#16233b] shadow-2xs hover:border-[#1e3a5f] hover:bg-[#f0f5fc]"
            >
              ✂ Split
            </button>
          )}
          <button
            type="button"
            onClick={() => onDuplicateClip(clip.id)}
            className="rounded-lg border border-[#d5e0ef] bg-[#ffffff] px-2 py-1.5 text-[11px] font-medium text-[#16233b] hover:border-[#1e3a5f] hover:bg-[#f0f5fc]"
          >
            ⧉ Copy
          </button>
          {!clip.isPlaceholder && (
            <button
              type="button"
              onClick={onFreezeFrame}
              className="rounded-lg border border-[#d5e0ef] bg-[#ffffff] px-2 py-1.5 text-[11px] font-medium text-[#16233b] hover:border-[#1e3a5f] hover:bg-[#f0f5fc]"
            >
              ❄ Freeze
            </button>
          )}
          <button
            type="button"
            onClick={() => onMoveClip(clip.id, -1)}
            disabled={idx <= 0}
            className="rounded-lg border border-[#d5e0ef] bg-[#ffffff] px-2 py-1.5 text-[11px] text-[#3b506e] disabled:opacity-35 hover:border-[#1e3a5f]"
          >
            ← Left
          </button>
          <button
            type="button"
            onClick={() => onMoveClip(clip.id, 1)}
            disabled={idx >= project.clips.length - 1}
            className="rounded-lg border border-[#d5e0ef] bg-[#ffffff] px-2 py-1.5 text-[11px] text-[#3b506e] disabled:opacity-35 hover:border-[#1e3a5f]"
          >
            Right →
          </button>
          {clip.kind === "video" ? (
            <button
              type="button"
              onClick={() => onExtractClipAudio(clip)}
              className="rounded-lg border border-[#a8e2cb] bg-[#ecfaf4] px-2 py-1.5 text-[11px] font-medium text-[#0f684c] hover:bg-[#daf5e9]"
            >
              ♪ Extract
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddKeyframe(clip.id)}
              className="rounded-lg border border-[#e3c78d] bg-[#fdf6e6] px-2 py-1.5 text-[11px] font-semibold text-[#8a5d16] hover:bg-[#faeccd]"
            >
              ◆ Keyframe
            </button>
          )}
        </div>

        {/* Duration, Trim & Speed */}
        <div className={CARD_CLS}>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
            Timing &amp; Speed
          </div>
          <SliderRow
            label="Clip Duration"
            value={clip.durationSec ?? 3.2}
            min={0.5}
            max={30}
            step={0.1}
            display={`${(clip.durationSec ?? 3.2).toFixed(1)}s`}
            onChange={(v) => onUpdateClip(clip.id, { durationSec: v }, true)}
          />
          {clip.kind === "video" && (
            <>
              <SliderRow
                label="Trim Start"
                value={clip.trimStart || 0}
                min={0}
                max={Math.max(0.5, (clip.sourceDuration || 10) - 0.5)}
                step={0.1}
                display={`${(clip.trimStart || 0).toFixed(1)}s`}
                onChange={(v) => onUpdateClip(clip.id, { trimStart: v })}
              />
              <SliderRow
                label="Speed"
                value={clip.speed ?? 1}
                min={0.25}
                max={4}
                step={0.05}
                display={`${(clip.speed ?? 1).toFixed(2)}×`}
                onChange={(v) => onUpdateClip(clip.id, { speed: v })}
              />
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[#3b506e]">Speed Curve</span>
                <div className="flex flex-wrap gap-1">
                  {SPEED_CURVES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onUpdateClip(clip.id, { speedCurve: c.id })}
                      className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                        (clip.speedCurve ?? "normal") === c.id
                          ? "bg-[#1e3a5f] text-[#ffffff]"
                          : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-[11px] font-medium text-[#16233b] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(clip.reversed)}
                    onChange={(e) => onUpdateClip(clip.id, { reversed: e.target.checked })}
                    className="accent-[#1e3a5f]"
                  />
                  Reverse Video
                </label>
                <label className="flex items-center gap-2 text-[11px] font-medium text-[#16233b] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(clip.muted)}
                    onChange={(e) => onUpdateClip(clip.id, { muted: e.target.checked })}
                    className="accent-[#1e3a5f]"
                  />
                  Mute Clip
                </label>
              </div>
              {!clip.muted && (
                <SliderRow
                  label="Clip Audio Volume"
                  value={Math.round((clip.volume ?? 1) * 100)}
                  min={0}
                  max={200}
                  display={`${Math.round((clip.volume ?? 1) * 100)}%`}
                  onChange={(v) => onUpdateClip(clip.id, { volume: v / 100 })}
                />
              )}
            </>
          )}
        </div>

        {/* Transform & Keyframes */}
        <div className={CARD_CLS}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
              Transform &amp; Keyframes
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onAddKeyframe(clip.id)}
                className="rounded-md border border-[#e3c78d] bg-[#fdf6e6] px-2 py-0.5 text-[10px] font-semibold text-[#8a5d16] hover:bg-[#faeccd]"
              >
                + ◆ Keyframe ({clip.keyframes?.length ?? 0})
              </button>
              {(clip.keyframes?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onClearKeyframes(clip.id)}
                  className="rounded-md border border-[#d5e0ef] bg-[#ffffff] px-1.5 py-0.5 text-[10px] text-[#526580]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdateClip(clip.id, {
                  fitMode: clip.fitMode === "contain" ? "cover" : "contain",
                })
              }
              className={`rounded-md py-1 text-[10px] font-semibold ${
                clip.fitMode === "contain"
                  ? "bg-[#1e3a5f] text-[#ffffff]"
                  : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
              }`}
            >
              {clip.fitMode === "contain" ? "Fit" : "Fill"}
            </button>
            <button
              type="button"
              onClick={() => onUpdateClip(clip.id, { flipH: !clip.flipH })}
              className={`rounded-md py-1 text-[10px] font-semibold ${
                clip.flipH
                  ? "bg-[#1e3a5f] text-[#ffffff]"
                  : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
              }`}
            >
              Flip H
            </button>
            <button
              type="button"
              onClick={() => onUpdateClip(clip.id, { flipV: !clip.flipV })}
              className={`rounded-md py-1 text-[10px] font-semibold ${
                clip.flipV
                  ? "bg-[#1e3a5f] text-[#ffffff]"
                  : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
              }`}
            >
              Flip V
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateClip(clip.id, {
                  rotation: (((clip.rotation ?? 0) + 90 + 180) % 360) - 180,
                })
              }
              className="rounded-md border border-[#d5e0ef] bg-[#ffffff] py-1 text-[10px] font-semibold text-[#3b506e] hover:border-[#1e3a5f]"
            >
              90° ↻
            </button>
          </div>

          <SliderRow
            label="Scale"
            value={Math.round((clip.scale ?? 1) * 100)}
            min={40}
            max={250}
            display={`${Math.round((clip.scale ?? 1) * 100)}%`}
            onChange={(v) => onUpdateClip(clip.id, { scale: v / 100 })}
          />
          <div className="grid grid-cols-2 gap-2">
            <SliderRow
              label="Pos X"
              value={Math.round((clip.posX ?? 0) * 100)}
              min={-100}
              max={100}
              display={`${Math.round((clip.posX ?? 0) * 100)}%`}
              onChange={(v) => onUpdateClip(clip.id, { posX: v / 100 })}
            />
            <SliderRow
              label="Pos Y"
              value={Math.round((clip.posY ?? 0) * 100)}
              min={-100}
              max={100}
              display={`${Math.round((clip.posY ?? 0) * 100)}%`}
              onChange={(v) => onUpdateClip(clip.id, { posY: v / 100 })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <SliderRow
              label="Rotate"
              value={Math.round(clip.rotation ?? 0)}
              min={-180}
              max={180}
              display={`${Math.round(clip.rotation ?? 0)}°`}
              onChange={(v) => onUpdateClip(clip.id, { rotation: v })}
            />
            <SliderRow
              label="Opacity"
              value={Math.round((clip.opacity ?? 1) * 100)}
              min={0}
              max={100}
              display={`${Math.round((clip.opacity ?? 1) * 100)}%`}
              onChange={(v) => onUpdateClip(clip.id, { opacity: v / 100 })}
            />
          </div>
        </div>

        {/* Smart Reframe / Focal Point */}
        {!clip.isPlaceholder && (
          <div className={CARD_CLS}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Smart Reframe Focus
              </span>
              <span className="font-mono text-[10px] text-[#526580]">
                {Math.round((clip.focalX ?? 0.5) * 100)}%, {Math.round((clip.focalY ?? 0.5) * 100)}%
                {clip.focalSource === "auto-face"
                  ? " · Face"
                  : clip.focalSource === "auto-saliency"
                    ? " · Auto"
                    : clip.focalSource === "manual"
                      ? " · Custom"
                      : ""}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {onAutoFocusClip && (
                <button
                  type="button"
                  onClick={() => onAutoFocusClip(clip.id)}
                  className="rounded-lg border border-[#c4b5fd] bg-[#f5f3ff] px-2 py-1.5 text-[10px] font-semibold text-[#5b21b6] hover:bg-[#ede9fe]"
                >
                  ✦ Auto-Focus
                </button>
              )}
              {onTogglePickFocal && (
                <button
                  type="button"
                  onClick={() => onTogglePickFocal(clip.id)}
                  className={`rounded-lg px-2 py-1.5 text-[10px] font-semibold ${
                    pickingFocalClipId === clip.id
                      ? "bg-[#ec4899] text-[#ffffff]"
                      : "border border-[#d5e0ef] bg-[#ffffff] text-[#1e3a5f] hover:border-[#1e3a5f]"
                  }`}
                >
                  {pickingFocalClipId === clip.id ? "✓ Picking on Video" : "◎ Tap Video"}
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {FOCAL_PRESET_POINTS.map((pt) => {
                const active =
                  Math.abs((clip.focalX ?? 0.5) - pt.x) < 0.04 &&
                  Math.abs((clip.focalY ?? 0.5) - pt.y) < 0.04;
                return (
                  <button
                    key={pt.label}
                    type="button"
                    onClick={() =>
                      onUpdateClip(clip.id, {
                        focalX: pt.x,
                        focalY: pt.y,
                        focalSource: pt.x === 0.5 && pt.y === 0.5 ? undefined : "manual",
                      })
                    }
                    className={`rounded py-1 text-[10px] font-semibold transition ${
                      active
                        ? "bg-[#1e3a5f] text-[#ffffff]"
                        : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                    }`}
                  >
                    {pt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* CapCut-style Animations: In / Out / Combo flat buttons + duration slider */}
        <ClipAnimationsPanel clip={clip} onUpdateClip={onUpdateClip} />

        <div className={CARD_CLS}>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
            Camera Motion
          </div>
          <div className="grid grid-cols-3 gap-1" data-camera-motion-grid="true">
            {CAMERA_MOTION_OPTIONS.map((m) => {
              const active = clip.motion === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-camera-motion={m.id}
                  aria-pressed={active}
                  onClick={() => onUpdateClip(clip.id, { motion: m.id })}
                  className={`inline-flex flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-1.5 text-[10px] font-semibold touch-manipulation transition ${
                    active
                      ? "bg-[#1e3a5f] text-[#ffffff] shadow-2xs"
                      : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                  }`}
                >
                  <span className="text-[12px] leading-none">{m.icon}</span>
                  <span className="leading-tight">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Transition Into This Clip */}
        {idx > 0 && (
          <div className={CARD_CLS}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Transition In
              </span>
              <button
                type="button"
                onClick={() => onApplyTransitionToAll(clip.transitionIn ?? project.transition)}
                className="text-[10px] font-semibold text-[#1e3a5f] hover:underline"
              >
                Apply to all cuts
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {TRANSITION_OPTIONS.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => onUpdateClip(clip.id, { transitionIn: tr.id })}
                  className={`rounded-md px-1.5 py-1 text-[10px] font-medium truncate ${
                    (clip.transitionIn ?? project.transition) === tr.id
                      ? "bg-[#1e3a5f] text-[#ffffff]"
                      : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                  }`}
                >
                  {tr.label}
                </button>
              ))}
            </div>
            <SliderRow
              label="Transition Duration"
              value={clip.transitionDurationSec ?? 0.55}
              min={0.1}
              max={1.5}
              step={0.05}
              display={`${(clip.transitionDurationSec ?? 0.55).toFixed(2)}s`}
              onChange={(v) => onUpdateClip(clip.id, { transitionDurationSec: v })}
            />
          </div>
        )}

        {/* Per-Clip Filter & Label */}
        <div className={CARD_CLS}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
              Clip Filter &amp; Label
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-semibold text-[#1e3a5f]">
                {FILTER_OPTIONS.find((f) => f.id === (clip.colorGrade ?? "natural"))?.label ??
                  "Natural"}
              </span>
              {(clip.colorGrade ?? "natural") !== "natural" && (
                <button
                  type="button"
                  onClick={() => onUpdateClip(clip.id, { colorGrade: "natural" })}
                  className="rounded-md border border-[#fdba74] bg-[#fff7ed] px-1.5 py-0.5 text-[9px] font-semibold text-[#c2410c] hover:bg-[#ffedd5]"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
            {FILTER_OPTIONS.map((f) => {
              const active = (clip.colorGrade ?? "natural") === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    onUpdateClip(clip.id, {
                      colorGrade: toggleColorGrade(clip.colorGrade, f.id),
                    })
                  }
                  title={
                    active && f.id !== "natural"
                      ? `${f.label} active — tap again to switch off`
                      : `Apply ${f.label} to this clip`
                  }
                  className={`overflow-hidden rounded-lg border p-1 text-left transition ${
                    active
                      ? "border-[#ea580c] bg-[#fff7ed] ring-1 ring-[#fb923c]/50"
                      : "border-[#dce5f2] bg-[#ffffff] hover:border-[#8da9cf]"
                  }`}
                >
                  <div className="relative overflow-hidden rounded">
                    <EffectPreviewThumb
                      mode="filter"
                      colorGrade={f.id}
                      heightClass="h-[36px]"
                    />
                    {active && f.id !== "natural" && (
                      <span className="absolute right-0.5 top-0.5 rounded-full bg-[#ea580c] px-1 text-[8px] font-bold text-[#ffffff]">
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="mt-1 truncate text-[9px] font-semibold text-[#16233b]">
                    {f.label}
                  </div>
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={clip.caption ?? ""}
            onChange={(e) => onUpdateClip(clip.id, { caption: e.target.value })}
            placeholder="Optional clip pill caption (e.g. Before, Detail)"
            className={INPUT_CLS}
          />
        </div>
      </div>
    );
  }

  // ── OVERLAY / PIP INSPECTOR ─────────────────────────────────────────────────
  if (selection.kind === "overlay") {
    const ov = (project.overlays ?? []).find((o) => o.id === selection.id);
    if (!ov) return null;

    return (
      <div className="space-y-3 p-3 text-xs text-[#16233b]">
        <div className="flex items-center justify-between border-b border-[#e2eaf5] pb-2">
          <span className="truncate font-semibold text-[#16233b]">Overlay · {ov.name}</span>
          <button
            type="button"
            onClick={() => onDeleteOverlay(ov.id)}
            className="rounded-lg border border-[#f5c2ca] bg-[#fff0f2] px-2.5 py-1 text-[11px] font-semibold text-[#b4233b]"
          >
            Delete
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Start"
            value={ov.startSec}
            min={0}
            max={Math.max(0.5, totalDurationSec - 0.5)}
            step={0.1}
            display={`${ov.startSec.toFixed(1)}s`}
            onChange={(v) => onUpdateOverlay(ov.id, { startSec: v })}
          />
          <SliderRow
            label="Duration"
            value={ov.durationSec}
            min={0.5}
            max={Math.max(1, totalDurationSec)}
            step={0.1}
            display={`${ov.durationSec.toFixed(1)}s`}
            onChange={(v) => onUpdateOverlay(ov.id, { durationSec: v })}
          />
        </div>

        <SliderRow
          label="Size"
          value={Math.round(ov.scale * 100)}
          min={15}
          max={150}
          display={`${Math.round(ov.scale * 100)}%`}
          onChange={(v) => onUpdateOverlay(ov.id, { scale: v / 100 })}
        />
        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Rotate"
            value={Math.round(ov.rotation)}
            min={-180}
            max={180}
            display={`${Math.round(ov.rotation)}°`}
            onChange={(v) => onUpdateOverlay(ov.id, { rotation: v })}
          />
          <SliderRow
            label="Opacity"
            value={Math.round(ov.opacity * 100)}
            min={0}
            max={100}
            display={`${Math.round(ov.opacity * 100)}%`}
            onChange={(v) => onUpdateOverlay(ov.id, { opacity: v / 100 })}
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-[#3b506e]">Mask Shape</span>
          <div className="grid grid-cols-4 gap-1">
            {(["none", "rounded", "circle", "heart"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onUpdateOverlay(ov.id, { mask: m })}
                className={`rounded-md py-1 text-[10px] capitalize font-semibold ${
                  ov.mask === m
                    ? "bg-[#1e3a5f] text-[#ffffff]"
                    : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[#3b506e]">Blend Mode</span>
          <select
            value={ov.blendMode}
            onChange={(e) => onUpdateOverlay(ov.id, { blendMode: e.target.value as BlendMode })}
            className={INPUT_CLS}
          >
            {BLEND_MODES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>

        {/* Chroma Key (Green Screen) */}
        <div className="space-y-2 rounded-xl border border-[#a8e2cb] bg-[#effbf6] p-2.5">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="font-semibold text-[#0e5a41]">Chroma Key (Green Screen)</span>
            <input
              type="checkbox"
              checked={Boolean(ov.chromaKey?.enabled)}
              onChange={(e) =>
                onUpdateOverlay(ov.id, {
                  chromaKey: {
                    enabled: e.target.checked,
                    color: ov.chromaKey?.color ?? "#00ff00",
                    threshold: ov.chromaKey?.threshold ?? 0.35,
                    smoothness: ov.chromaKey?.smoothness ?? 0.15,
                  },
                })
              }
              className="accent-[#0e5a41]"
            />
          </label>
          {ov.chromaKey?.enabled && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-medium text-[#3b506e]">Key Color</span>
                <input
                  type="color"
                  value={ov.chromaKey.color}
                  onChange={(e) =>
                    onUpdateOverlay(ov.id, {
                      chromaKey: { ...ov.chromaKey!, color: e.target.value },
                    })
                  }
                  className="h-6 w-8 cursor-pointer rounded border border-[#cdd9ea] bg-[#ffffff]"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverlay(ov.id, {
                      chromaKey: { ...ov.chromaKey!, color: "#00ff00" },
                    })
                  }
                  className="rounded bg-[#16a34a] px-2 py-0.5 text-[10px] font-semibold text-[#ffffff]"
                >
                  Green
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverlay(ov.id, {
                      chromaKey: { ...ov.chromaKey!, color: "#0044ff" },
                    })
                  }
                  className="rounded bg-[#2563eb] px-2 py-0.5 text-[10px] font-semibold text-[#ffffff]"
                >
                  Blue
                </button>
              </div>
              <SliderRow
                label="Tolerance"
                value={Math.round((ov.chromaKey.threshold ?? 0.35) * 100)}
                min={5}
                max={85}
                display={`${Math.round((ov.chromaKey.threshold ?? 0.35) * 100)}%`}
                onChange={(v) =>
                  onUpdateOverlay(ov.id, {
                    chromaKey: { ...ov.chromaKey!, threshold: v / 100 },
                  })
                }
              />
              <SliderRow
                label="Edge Smoothness"
                value={Math.round((ov.chromaKey.smoothness ?? 0.15) * 100)}
                min={0}
                max={60}
                display={`${Math.round((ov.chromaKey.smoothness ?? 0.15) * 100)}%`}
                onChange={(v) =>
                  onUpdateOverlay(ov.id, {
                    chromaKey: { ...ov.chromaKey!, smoothness: v / 100 },
                  })
                }
              />
            </>
          )}
        </div>
      </div>
    );
  }

  // ── TEXT LAYER INSPECTOR ────────────────────────────────────────────────────
  if (selection.kind === "text") {
    const tx = (project.textLayers ?? []).find((t) => t.id === selection.id);
    if (!tx) return null;

    return (
      <div className="space-y-3 p-3 text-xs text-[#16233b]">
        <div className="flex items-center justify-between border-b border-[#e2eaf5] pb-2">
          <span className="font-semibold text-[#16233b]">
            {tx.isCaption ? "Caption Layer" : "Text Layer"}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onDuplicateTextLayer(tx.id)}
              className="rounded-lg border border-[#d5e0ef] bg-[#ffffff] px-2 py-1 text-[11px] text-[#3b506e]"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => onDeleteTextLayer(tx.id)}
              className="rounded-lg border border-[#f5c2ca] bg-[#fff0f2] px-2 py-1 text-[11px] font-semibold text-[#b4233b]"
            >
              Delete
            </button>
          </div>
        </div>

        <textarea
          rows={2}
          value={tx.text}
          onChange={(e) => onUpdateTextLayer(tx.id, { text: e.target.value })}
          className={INPUT_CLS}
          placeholder="Type text..."
        />

        {/* Quick Style Presets */}
        <div className="grid grid-cols-3 gap-1">
          {TEXT_STYLE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onUpdateTextLayer(tx.id, { ...p.patch, stylePreset: p.id })}
              className={`rounded-lg border px-1.5 py-1.5 text-[10px] truncate transition ${
                tx.stylePreset === p.id
                  ? "border-[#1e3a5f] ring-2 ring-[#1e3a5f]/30"
                  : "border-[#d5e0ef]"
              } ${p.sampleClass ?? ""}`}
              style={{ backgroundColor: p.sampleBg, color: p.sampleColor }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Start"
            value={tx.startSec}
            min={0}
            max={Math.max(0.5, totalDurationSec - 0.3)}
            step={0.1}
            display={`${tx.startSec.toFixed(1)}s`}
            onChange={(v) => onUpdateTextLayer(tx.id, { startSec: v })}
          />
          <SliderRow
            label="Duration"
            value={tx.durationSec}
            min={0.4}
            max={Math.max(1, totalDurationSec)}
            step={0.1}
            display={`${tx.durationSec.toFixed(1)}s`}
            onChange={(v) => onUpdateTextLayer(tx.id, { durationSec: v })}
          />
        </div>

        <label className="block space-y-1">
          <span className="text-[10px] font-medium text-[#526580]">Font</span>
          <select
            value={tx.fontFamily}
            onChange={(e) =>
              onUpdateTextLayer(tx.id, { fontFamily: e.target.value as LayerFontFamily })
            }
            className={INPUT_CLS}
          >
            <option value="editorial">Editorial Serif</option>
            <option value="modern">Modern Sans</option>
            <option value="classic">Classic Serif</option>
            <option value="impact">Bold Impact</option>
            <option value="script">Luxury Script</option>
            <option value="mono">Monospace</option>
          </select>
        </label>
        <div className="space-y-1.5">
          <span className="text-[10px] font-medium text-[#526580]">Animation</span>
          <div className="flex flex-wrap gap-1" data-text-anim-grid="true">
            {TEXT_ANIM_OPTIONS.map((a) => {
              const active = tx.animation === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  data-text-anim={a.id}
                  aria-pressed={active}
                  onClick={() => onUpdateTextLayer(tx.id, { animation: a.id })}
                  className={`rounded-md px-2 py-1.5 text-[10px] font-semibold touch-manipulation transition ${
                    active
                      ? "bg-[#1e3a5f] text-[#ffffff] shadow-2xs"
                      : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                  }`}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        </div>

        <SliderRow
          label="Font Size"
          value={tx.fontSize}
          min={22}
          max={130}
          display={`${tx.fontSize}px`}
          onChange={(v) => onUpdateTextLayer(tx.id, { fontSize: v })}
        />

        {/* Quick Placement Presets (also draggable directly on preview) */}
        <div className={CARD_CLS}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
              Position
            </span>
            <span className="text-[9px] text-[#6b7d97]">or drag on video</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { label: "Top Left", x: 0.24, y: 0.14 },
                { label: "Top", x: 0.5, y: 0.14 },
                { label: "Top Right", x: 0.76, y: 0.14 },
                { label: "Left", x: 0.24, y: 0.5 },
                { label: "Middle", x: 0.5, y: 0.5 },
                { label: "Right", x: 0.76, y: 0.5 },
                { label: "Bottom Left", x: 0.24, y: 0.84 },
                { label: "Bottom", x: 0.5, y: 0.84 },
                { label: "Bottom Right", x: 0.76, y: 0.84 },
              ] as const
            ).map((pos) => {
              const active =
                Math.abs(tx.x - pos.x) < 0.04 && Math.abs(tx.y - pos.y) < 0.04;
              return (
                <button
                  key={pos.label}
                  type="button"
                  onClick={() => onUpdateTextLayer(tx.id, { x: pos.x, y: pos.y })}
                  className={`rounded py-1 text-[10px] font-semibold transition ${
                    active
                      ? "bg-[#1e3a5f] text-[#ffffff]"
                      : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                  }`}
                >
                  {pos.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { bold: !tx.bold })}
            className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
              tx.bold
                ? "bg-[#1e3a5f] text-[#ffffff]"
                : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
            }`}
          >
            B
          </button>
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { italic: !tx.italic })}
            className={`rounded-md px-2.5 py-1 text-[11px] italic ${
              tx.italic
                ? "bg-[#1e3a5f] text-[#ffffff]"
                : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
            }`}
          >
            I
          </button>
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { uppercase: !tx.uppercase })}
            className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
              tx.uppercase
                ? "bg-[#1e3a5f] text-[#ffffff]"
                : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
            }`}
          >
            AA
          </button>
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { shadow: !tx.shadow })}
            className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
              tx.shadow
                ? "bg-[#1e3a5f] text-[#ffffff]"
                : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
            }`}
          >
            Shadow
          </button>
          <label className="ml-auto flex items-center gap-1 text-[10px] font-medium text-[#3b506e]">
            Text
            <input
              type="color"
              value={tx.color}
              onChange={(e) => onUpdateTextLayer(tx.id, { color: e.target.value })}
              className="h-6 w-6 cursor-pointer rounded border border-[#cdd9ea] bg-[#ffffff]"
            />
          </label>
          <label className="flex items-center gap-1 text-[10px] font-medium text-[#3b506e]">
            Bg
            <input
              type="color"
              value={tx.bgColor}
              onChange={(e) => onUpdateTextLayer(tx.id, { bgColor: e.target.value })}
              className="h-6 w-6 cursor-pointer rounded border border-[#cdd9ea] bg-[#ffffff]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Bg Pill Opacity"
            value={Math.round(tx.bgOpacity * 100)}
            min={0}
            max={100}
            display={`${Math.round(tx.bgOpacity * 100)}%`}
            onChange={(v) => onUpdateTextLayer(tx.id, { bgOpacity: v / 100 })}
          />
          <SliderRow
            label="Outline"
            value={tx.strokeWidth}
            min={0}
            max={14}
            display={`${tx.strokeWidth}px`}
            onChange={(v) => onUpdateTextLayer(tx.id, { strokeWidth: v })}
          />
        </div>
        <SliderRow
          label="Rotate"
          value={Math.round(tx.rotation)}
          min={-45}
          max={45}
          display={`${Math.round(tx.rotation)}°`}
          onChange={(v) => onUpdateTextLayer(tx.id, { rotation: v })}
        />
      </div>
    );
  }

  // ── STICKER INSPECTOR ───────────────────────────────────────────────────────
  if (selection.kind === "sticker") {
    const st = (project.stickers ?? []).find((s) => s.id === selection.id);
    if (!st) return null;

    return (
      <div className="space-y-3 p-3 text-xs text-[#16233b]">
        <div className="flex items-center justify-between border-b border-[#e2eaf5] pb-2">
          <span className="font-semibold text-[#16233b]">Sticker · {st.label || st.content}</span>
          <button
            type="button"
            onClick={() => onDeleteSticker(st.id)}
            className="rounded-lg border border-[#f5c2ca] bg-[#fff0f2] px-2.5 py-1 text-[11px] font-semibold text-[#b4233b]"
          >
            Delete
          </button>
        </div>

        {st.kind === "badge" && (
          <input
            type="text"
            value={st.content}
            onChange={(e) => onUpdateSticker(st.id, { content: e.target.value })}
            className={INPUT_CLS}
            placeholder="Badge label"
          />
        )}

        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Start"
            value={st.startSec}
            min={0}
            max={Math.max(0.5, totalDurationSec - 0.3)}
            step={0.1}
            display={`${st.startSec.toFixed(1)}s`}
            onChange={(v) => onUpdateSticker(st.id, { startSec: v })}
          />
          <SliderRow
            label="Duration"
            value={st.durationSec}
            min={0.4}
            max={Math.max(1, totalDurationSec)}
            step={0.1}
            display={`${st.durationSec.toFixed(1)}s`}
            onChange={(v) => onUpdateSticker(st.id, { durationSec: v })}
          />
        </div>

        <SliderRow
          label="Scale"
          value={Math.round(st.scale * 100)}
          min={30}
          max={260}
          display={`${Math.round(st.scale * 100)}%`}
          onChange={(v) => onUpdateSticker(st.id, { scale: v / 100 })}
        />
        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Rotate"
            value={Math.round(st.rotation)}
            min={-180}
            max={180}
            display={`${Math.round(st.rotation)}°`}
            onChange={(v) => onUpdateSticker(st.id, { rotation: v })}
          />
          <SliderRow
            label="Opacity"
            value={Math.round(st.opacity * 100)}
            min={0}
            max={100}
            display={`${Math.round(st.opacity * 100)}%`}
            onChange={(v) => onUpdateSticker(st.id, { opacity: v / 100 })}
          />
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-medium text-[#3b506e]">Animation</span>
          <div className="grid grid-cols-3 gap-1">
            {(["none", "pop", "float", "pulse", "bounce", "spin"] as StickerAnimationStyle[]).map(
              (a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => onUpdateSticker(st.id, { animation: a })}
                  className={`rounded-md py-1 text-[10px] capitalize font-semibold ${
                    st.animation === a
                      ? "bg-[#1e3a5f] text-[#ffffff]"
                      : "border border-[#d5e0ef] bg-[#ffffff] text-[#3b506e]"
                  }`}
                >
                  {a}
                </button>
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── EFFECT INSPECTOR ────────────────────────────────────────────────────────
  if (selection.kind === "effect") {
    const fx = (project.effects ?? []).find((e) => e.id === selection.id);
    if (!fx) return null;

    return (
      <div className="space-y-3 p-3 text-xs text-[#16233b]">
        <div className="flex items-center justify-between border-b border-[#e2eaf5] pb-2">
          <span className="font-semibold text-[#16233b]">Effect · {fx.name}</span>
          <button
            type="button"
            onClick={() => onDeleteEffect(fx.id)}
            className="rounded-lg border border-[#f5c2ca] bg-[#fff0f2] px-2.5 py-1 text-[11px] font-semibold text-[#b4233b]"
          >
            Delete
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#dce5f2] bg-[#ffffff] p-1.5 shadow-2xs">
          <EffectPreviewThumb
            mode="effect"
            effectType={fx.type}
            intensity={fx.intensity}
            animate
            heightClass="h-[96px]"
          />
          <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-[#526580]">
            <span>Live effect preview</span>
            <span className="font-mono font-semibold text-[#1e3a5f]">
              {Math.round(fx.intensity * 100)}%
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Start"
            value={fx.startSec}
            min={0}
            max={Math.max(0.5, totalDurationSec - 0.3)}
            step={0.1}
            display={`${fx.startSec.toFixed(1)}s`}
            onChange={(v) => onUpdateEffect(fx.id, { startSec: v })}
          />
          <SliderRow
            label="Duration"
            value={fx.durationSec}
            min={0.5}
            max={Math.max(1, totalDurationSec)}
            step={0.1}
            display={`${fx.durationSec.toFixed(1)}s`}
            onChange={(v) => onUpdateEffect(fx.id, { durationSec: v })}
          />
        </div>
        <SliderRow
          label="Intensity"
          value={Math.round(fx.intensity * 100)}
          min={5}
          max={100}
          display={`${Math.round(fx.intensity * 100)}%`}
          onChange={(v) => onUpdateEffect(fx.id, { intensity: v / 100 })}
        />
        <SliderRow
          label="Speed"
          value={fx.speed}
          min={0.2}
          max={3}
          step={0.1}
          display={`${fx.speed.toFixed(1)}×`}
          onChange={(v) => onUpdateEffect(fx.id, { speed: v })}
        />
      </div>
    );
  }

  // ── AUDIO CLIP INSPECTOR ────────────────────────────────────────────────────
  if (selection.kind === "audio") {
    const aud = (project.audioTracks ?? []).find((a) => a.id === selection.id);
    if (!aud) return null;

    return (
      <div className="space-y-3 p-3 text-xs text-[#16233b]">
        <div className="flex items-center justify-between border-b border-[#e2eaf5] pb-2">
          <span className="truncate font-semibold text-[#16233b]">{aud.name}</span>
          <button
            type="button"
            onClick={() => onDeleteAudioClip(aud.id)}
            className="rounded-lg border border-[#f5c2ca] bg-[#fff0f2] px-2.5 py-1 text-[11px] font-semibold text-[#b4233b]"
          >
            Delete
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Start At"
            value={aud.startSec}
            min={0}
            max={Math.max(0.5, totalDurationSec - 0.2)}
            step={0.1}
            display={`${aud.startSec.toFixed(1)}s`}
            onChange={(v) => onUpdateAudioClip(aud.id, { startSec: v })}
          />
          <SliderRow
            label="Duration"
            value={aud.durationSec}
            min={0.2}
            max={Math.max(0.5, aud.sourceDuration)}
            step={0.1}
            display={`${aud.durationSec.toFixed(1)}s`}
            onChange={(v) => onUpdateAudioClip(aud.id, { durationSec: v })}
          />
        </div>
        <SliderRow
          label="Volume"
          value={Math.round(aud.volume * 100)}
          min={0}
          max={200}
          display={`${Math.round(aud.volume * 100)}%`}
          onChange={(v) => onUpdateAudioClip(aud.id, { volume: v / 100 })}
        />
        <SliderRow
          label="Speed"
          value={aud.speed}
          min={0.5}
          max={2}
          step={0.05}
          display={`${aud.speed.toFixed(2)}×`}
          onChange={(v) => onUpdateAudioClip(aud.id, { speed: v })}
        />
        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="Fade In"
            value={aud.fadeInSec}
            min={0}
            max={3}
            step={0.1}
            display={`${aud.fadeInSec.toFixed(1)}s`}
            onChange={(v) => onUpdateAudioClip(aud.id, { fadeInSec: v })}
          />
          <SliderRow
            label="Fade Out"
            value={aud.fadeOutSec}
            min={0}
            max={3}
            step={0.1}
            display={`${aud.fadeOutSec.toFixed(1)}s`}
            onChange={(v) => onUpdateAudioClip(aud.id, { fadeOutSec: v })}
          />
        </div>
        <label className="flex items-center gap-2 text-[11px] font-medium text-[#16233b] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(aud.muted)}
            onChange={(e) => onUpdateAudioClip(aud.id, { muted: e.target.checked })}
            className="accent-[#1e3a5f]"
          />
          Mute this audio track
        </label>
      </div>
    );
  }

  return null;
}
