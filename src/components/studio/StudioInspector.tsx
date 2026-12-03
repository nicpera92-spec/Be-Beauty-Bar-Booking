"use client";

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
  patch: Partial<StudioTextLayer>;
}[] = [
  {
    id: "luxury-gold",
    label: "Luxury Gold",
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
}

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
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-[#e6c88a]">{display ?? value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#e6c88a]"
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
}: StudioInspectorProps) {
  if (selection.kind === "none") {
    return (
      <div className="p-4 text-center text-xs text-slate-400 space-y-2">
        <p className="font-medium text-slate-200">Nothing Selected</p>
        <p className="leading-relaxed">
          Tap any clip, text, sticker, overlay, effect, or audio track on the timeline to edit its
          speed, transform, keyframes, transitions, chroma key, and animations.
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
      <div className="space-y-4 p-3 text-xs">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div className="min-w-0">
            <div className="truncate font-semibold text-white">{clip.name}</div>
            <div className="text-[10px] text-slate-400">
              {clip.kind === "video" ? "Video Clip" : "Photo Clip"} · #{idx + 1}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDeleteClip(clip.id)}
            className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/25"
          >
            Delete
          </button>
        </div>

        {/* Quick CapCut Clip Actions */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={onSplitAtPlayhead}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] font-medium text-slate-100 hover:border-[#e6c88a]/60"
          >
            ✂ Split
          </button>
          <button
            type="button"
            onClick={() => onDuplicateClip(clip.id)}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] font-medium text-slate-100 hover:border-[#e6c88a]/60"
          >
            ⧉ Copy
          </button>
          <button
            type="button"
            onClick={onFreezeFrame}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] font-medium text-slate-100 hover:border-[#e6c88a]/60"
          >
            ❄ Freeze
          </button>
          <button
            type="button"
            onClick={() => onMoveClip(clip.id, -1)}
            disabled={idx <= 0}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-slate-200 disabled:opacity-35"
          >
            ← Left
          </button>
          <button
            type="button"
            onClick={() => onMoveClip(clip.id, 1)}
            disabled={idx >= project.clips.length - 1}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-slate-200 disabled:opacity-35"
          >
            Right →
          </button>
          {clip.kind === "video" ? (
            <button
              type="button"
              onClick={() => onExtractClipAudio(clip)}
              className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
            >
              ♪ Extract
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddKeyframe(clip.id)}
              className="rounded-lg border border-[#e6c88a]/40 bg-[#e6c88a]/15 px-2 py-1.5 text-[11px] text-[#e6c88a]"
            >
              ◆ Keyframe
            </button>
          )}
        </div>

        {/* Duration, Trim & Speed */}
        <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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
                <span className="text-[11px] text-slate-300">Speed Curve</span>
                <div className="flex flex-wrap gap-1">
                  {SPEED_CURVES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onUpdateClip(clip.id, { speedCurve: c.id })}
                      className={`rounded-md px-2 py-1 text-[10px] font-medium ${
                        (clip.speedCurve ?? "normal") === c.id
                          ? "bg-[#e6c88a] text-[#11131a]"
                          : "bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(clip.reversed)}
                    onChange={(e) => onUpdateClip(clip.id, { reversed: e.target.checked })}
                    className="accent-[#e6c88a]"
                  />
                  Reverse Video
                </label>
                <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(clip.muted)}
                    onChange={(e) => onUpdateClip(clip.id, { muted: e.target.checked })}
                    className="accent-[#e6c88a]"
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
        <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Transform &amp; Keyframes
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onAddKeyframe(clip.id)}
                className="rounded bg-[#e6c88a]/20 px-2 py-0.5 text-[10px] font-medium text-[#e6c88a] hover:bg-[#e6c88a]/30"
              >
                + ◆ Keyframe ({clip.keyframes?.length ?? 0})
              </button>
              {(clip.keyframes?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onClearKeyframes(clip.id)}
                  className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300"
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
              className={`rounded-md py-1 text-[10px] font-medium ${
                clip.fitMode === "contain" ? "bg-[#e6c88a] text-black" : "bg-white/5 text-slate-200"
              }`}
            >
              {clip.fitMode === "contain" ? "Fit" : "Fill"}
            </button>
            <button
              type="button"
              onClick={() => onUpdateClip(clip.id, { flipH: !clip.flipH })}
              className={`rounded-md py-1 text-[10px] font-medium ${
                clip.flipH ? "bg-[#e6c88a] text-black" : "bg-white/5 text-slate-200"
              }`}
            >
              Flip H
            </button>
            <button
              type="button"
              onClick={() => onUpdateClip(clip.id, { flipV: !clip.flipV })}
              className={`rounded-md py-1 text-[10px] font-medium ${
                clip.flipV ? "bg-[#e6c88a] text-black" : "bg-white/5 text-slate-200"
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
              className="rounded-md bg-white/5 py-1 text-[10px] font-medium text-slate-200 hover:bg-white/10"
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

        {/* Animations & Motion */}
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Clip Animations &amp; Motion
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">In Animation</span>
              <select
                value={clip.animIn ?? "none"}
                onChange={(e) => onUpdateClip(clip.id, { animIn: e.target.value as ClipAnimIn })}
                className="w-full rounded-lg border border-white/15 bg-[#121622] px-2 py-1.5 text-[11px] text-white"
              >
                {ANIM_IN_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">Out Animation</span>
              <select
                value={clip.animOut ?? "none"}
                onChange={(e) => onUpdateClip(clip.id, { animOut: e.target.value as ClipAnimOut })}
                className="w-full rounded-lg border border-white/15 bg-[#121622] px-2 py-1.5 text-[11px] text-white"
              >
                {ANIM_OUT_OPTIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-[10px] text-slate-400">Ken Burns Camera Motion</span>
            <select
              value={clip.motion}
              onChange={(e) => onUpdateClip(clip.id, { motion: e.target.value as MotionStyle })}
              className="w-full rounded-lg border border-white/15 bg-[#121622] px-2 py-1.5 text-[11px] text-white"
            >
              <option value="auto">Auto</option>
              <option value="zoom-in">Slow Zoom In</option>
              <option value="zoom-out">Slow Zoom Out</option>
              <option value="pan-left">Pan Left</option>
              <option value="pan-right">Pan Right</option>
              <option value="static">Still (No Camera Motion)</option>
            </select>
          </label>
        </div>

        {/* Transition Into This Clip */}
        {idx > 0 && (
          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Transition In
              </span>
              <button
                type="button"
                onClick={() =>
                  onApplyTransitionToAll(clip.transitionIn ?? project.transition)
                }
                className="text-[10px] text-[#e6c88a] hover:underline"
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
                      ? "bg-[#e6c88a] text-black"
                      : "bg-white/5 text-slate-300 hover:bg-white/10"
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
        <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Clip Filter &amp; Label
          </div>
          <select
            value={clip.colorGrade ?? "natural"}
            onChange={(e) => onUpdateClip(clip.id, { colorGrade: e.target.value as ColorGrade })}
            className="w-full rounded-lg border border-white/15 bg-[#121622] px-2 py-1.5 text-[11px] text-white"
          >
            {FILTER_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={clip.caption ?? ""}
            onChange={(e) => onUpdateClip(clip.id, { caption: e.target.value })}
            placeholder="Optional clip pill caption (e.g. Before, Detail)"
            className="w-full rounded-lg border border-white/15 bg-[#121622] px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-500"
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
      <div className="space-y-3 p-3 text-xs">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="truncate font-semibold text-white">Overlay · {ov.name}</span>
          <button
            type="button"
            onClick={() => onDeleteOverlay(ov.id)}
            className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] text-red-200"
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
          <span className="text-[11px] text-slate-300">Mask Shape</span>
          <div className="grid grid-cols-4 gap-1">
            {(["none", "rounded", "circle", "heart"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onUpdateOverlay(ov.id, { mask: m })}
                className={`rounded-md py-1 text-[10px] capitalize ${
                  ov.mask === m ? "bg-[#e6c88a] text-black font-semibold" : "bg-white/5 text-slate-300"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] text-slate-300">Blend Mode</span>
          <select
            value={ov.blendMode}
            onChange={(e) => onUpdateOverlay(ov.id, { blendMode: e.target.value as BlendMode })}
            className="w-full rounded-lg border border-white/15 bg-[#121622] px-2 py-1.5 text-[11px] text-white"
          >
            {BLEND_MODES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>

        {/* Chroma Key (Green Screen) */}
        <div className="space-y-2 rounded-xl border border-emerald-400/25 bg-emerald-950/20 p-2.5">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="font-semibold text-emerald-200">Chroma Key (Green Screen)</span>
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
              className="accent-emerald-400"
            />
          </label>
          {ov.chromaKey?.enabled && (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-300">Key Color</span>
                <input
                  type="color"
                  value={ov.chromaKey.color}
                  onChange={(e) =>
                    onUpdateOverlay(ov.id, {
                      chromaKey: { ...ov.chromaKey!, color: e.target.value },
                    })
                  }
                  className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverlay(ov.id, {
                      chromaKey: { ...ov.chromaKey!, color: "#00ff00" },
                    })
                  }
                  className="rounded bg-emerald-600/40 px-2 py-0.5 text-[10px] text-emerald-100"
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
                  className="rounded bg-blue-600/40 px-2 py-0.5 text-[10px] text-blue-100"
                >
                  Blue
                </button>
              </div>
              <SliderRow
                label="Intensity / Tolerance"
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
      <div className="space-y-3 p-3 text-xs">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="font-semibold text-white">
            {tx.isCaption ? "Caption Layer" : "Text Layer"}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onDuplicateTextLayer(tx.id)}
              className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-slate-200"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() => onDeleteTextLayer(tx.id)}
              className="rounded-lg border border-red-500/40 bg-red-500/15 px-2 py-1 text-[11px] text-red-200"
            >
              Delete
            </button>
          </div>
        </div>

        <textarea
          rows={2}
          value={tx.text}
          onChange={(e) => onUpdateTextLayer(tx.id, { text: e.target.value })}
          className="w-full rounded-xl border border-white/15 bg-[#121622] px-2.5 py-2 text-xs text-white focus:border-[#e6c88a] focus:outline-none"
          placeholder="Type text..."
        />

        {/* Quick Style Presets */}
        <div className="flex flex-wrap gap-1">
          {TEXT_STYLE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onUpdateTextLayer(tx.id, { ...p.patch, stylePreset: p.id })}
              className={`rounded-md px-2 py-1 text-[10px] font-medium ${
                tx.stylePreset === p.id
                  ? "bg-[#e6c88a] text-black"
                  : "bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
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

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[10px] text-slate-400">Font</span>
            <select
              value={tx.fontFamily}
              onChange={(e) =>
                onUpdateTextLayer(tx.id, { fontFamily: e.target.value as LayerFontFamily })
              }
              className="w-full rounded-lg border border-white/15 bg-[#121622] px-2 py-1.5 text-[11px] text-white"
            >
              <option value="editorial">Editorial Serif</option>
              <option value="modern">Modern Sans</option>
              <option value="classic">Classic Serif</option>
              <option value="impact">Bold Impact</option>
              <option value="script">Luxury Script</option>
              <option value="mono">Monospace</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-slate-400">Animation</span>
            <select
              value={tx.animation}
              onChange={(e) =>
                onUpdateTextLayer(tx.id, { animation: e.target.value as TextAnimationStyle })
              }
              className="w-full rounded-lg border border-white/15 bg-[#121622] px-2 py-1.5 text-[11px] text-white"
            >
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="typewriter">Typewriter</option>
              <option value="pop">Pop Up</option>
              <option value="slide-up">Slide Up</option>
              <option value="slide-left">Slide Left</option>
              <option value="bounce">Bounce</option>
              <option value="glow">Glow Pulse</option>
              <option value="karaoke">Karaoke Words</option>
            </select>
          </label>
        </div>

        <SliderRow
          label="Font Size"
          value={tx.fontSize}
          min={22}
          max={130}
          display={`${tx.fontSize}px`}
          onChange={(v) => onUpdateTextLayer(tx.id, { fontSize: v })}
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { bold: !tx.bold })}
            className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${
              tx.bold ? "bg-[#e6c88a] text-black" : "bg-white/5 text-slate-300"
            }`}
          >
            B
          </button>
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { italic: !tx.italic })}
            className={`rounded-md px-2.5 py-1 text-[11px] italic ${
              tx.italic ? "bg-[#e6c88a] text-black" : "bg-white/5 text-slate-300"
            }`}
          >
            I
          </button>
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { uppercase: !tx.uppercase })}
            className={`rounded-md px-2 py-1 text-[10px] ${
              tx.uppercase ? "bg-[#e6c88a] text-black font-semibold" : "bg-white/5 text-slate-300"
            }`}
          >
            AA
          </button>
          <button
            type="button"
            onClick={() => onUpdateTextLayer(tx.id, { shadow: !tx.shadow })}
            className={`rounded-md px-2 py-1 text-[10px] ${
              tx.shadow ? "bg-[#e6c88a] text-black font-semibold" : "bg-white/5 text-slate-300"
            }`}
          >
            Shadow
          </button>
          <label className="ml-auto flex items-center gap-1 text-[10px] text-slate-300">
            Text
            <input
              type="color"
              value={tx.color}
              onChange={(e) => onUpdateTextLayer(tx.id, { color: e.target.value })}
              className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent"
            />
          </label>
          <label className="flex items-center gap-1 text-[10px] text-slate-300">
            Bg
            <input
              type="color"
              value={tx.bgColor}
              onChange={(e) => onUpdateTextLayer(tx.id, { bgColor: e.target.value })}
              className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent"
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
      <div className="space-y-3 p-3 text-xs">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="font-semibold text-white">Sticker · {st.label || st.content}</span>
          <button
            type="button"
            onClick={() => onDeleteSticker(st.id)}
            className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] text-red-200"
          >
            Delete
          </button>
        </div>

        {st.kind === "badge" && (
          <input
            type="text"
            value={st.content}
            onChange={(e) => onUpdateSticker(st.id, { content: e.target.value })}
            className="w-full rounded-lg border border-white/15 bg-[#121622] px-2.5 py-1.5 text-xs text-white"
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
          <span className="text-[11px] text-slate-300">Animation</span>
          <div className="grid grid-cols-3 gap-1">
            {(["none", "pop", "float", "pulse", "bounce", "spin"] as StickerAnimationStyle[]).map(
              (a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => onUpdateSticker(st.id, { animation: a })}
                  className={`rounded-md py-1 text-[10px] capitalize ${
                    st.animation === a ? "bg-[#e6c88a] text-black font-semibold" : "bg-white/5 text-slate-300"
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
      <div className="space-y-3 p-3 text-xs">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="font-semibold text-white">Effect · {fx.name}</span>
          <button
            type="button"
            onClick={() => onDeleteEffect(fx.id)}
            className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] text-red-200"
          >
            Delete
          </button>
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
      <div className="space-y-3 p-3 text-xs">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="truncate font-semibold text-white">{aud.name}</span>
          <button
            type="button"
            onClick={() => onDeleteAudioClip(aud.id)}
            className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] text-red-200"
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
        <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(aud.muted)}
            onChange={(e) => onUpdateAudioClip(aud.id, { muted: e.target.checked })}
            className="accent-[#e6c88a]"
          />
          Mute this audio track
        </label>
      </div>
    );
  }

  return null;
}
