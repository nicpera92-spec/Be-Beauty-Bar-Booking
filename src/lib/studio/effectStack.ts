import type {
  ColorGrade,
  ComputedTimeline,
  SelectionTarget,
  StudioClip,
  StudioEffectLayer,
  StudioProject,
  VideoEffectType,
} from "./types";

/**
 * Maximum number of simultaneous video effects stacked on a single clip/range.
 * Keeps real-time mobile preview and Canvas export crisp and visually balanced.
 */
export const MAX_STACKED_EFFECTS_PER_CLIP = 3;

/**
 * Groups of video effects that visually conflict with each other.
 * Applying one from a group automatically replaces any other active effect in the same group.
 */
export const CONFLICTING_EFFECT_GROUPS: VideoEffectType[][] = [
  ["vhs", "bw-film"],
  ["rgb-glitch", "prism"],
];

export type EffectTargetRange = {
  startSec: number;
  endSec: number;
  label: string;
  clipId: string | null;
  clipIndex: number | null;
};

export function getConflictingEffectTypes(type: VideoEffectType): VideoEffectType[] {
  for (const group of CONFLICTING_EFFECT_GROUPS) {
    if (group.includes(type)) {
      return group.filter((t) => t !== type);
    }
  }
  return [];
}

/**
 * Returns true if a timed video effect overlaps the [startSec, endSec] range.
 */
export function effectOverlapsRange(
  fx: Pick<StudioEffectLayer, "startSec" | "durationSec">,
  startSec: number,
  endSec: number
): boolean {
  const fxStart = fx.startSec;
  const fxEnd = fx.startSec + Math.max(0.05, fx.durationSec);
  const overlap = Math.min(fxEnd, endSec) - Math.max(fxStart, startSec);
  return overlap > 0.05;
}

/**
 * Returns all video effects overlapping a given clip or time range.
 */
export function getEffectsForRange(
  effects: StudioEffectLayer[] | undefined,
  startSec: number,
  endSec: number
): StudioEffectLayer[] {
  if (!effects || effects.length === 0) return [];
  return effects.filter((fx) => effectOverlapsRange(fx, startSec, endSec));
}

/**
 * Resolves the target clip (or timeline range) for applying/toggling effects:
 * 1) Selected clip if `selection.kind === "clip"`
 * 2) Clip under the current playhead `currentTime`
 * 3) First clip if timeline has clips, otherwise the opening stage window
 */
export function resolveEffectTargetRange(
  project: Pick<StudioProject, "clips">,
  timeline: ComputedTimeline,
  selection: SelectionTarget,
  currentTime: number
): EffectTargetRange {
  if (selection.kind === "clip") {
    const clipIndex = project.clips.findIndex((c) => c.id === selection.id);
    if (clipIndex !== -1) {
      const seg = timeline.segments.find(
        (s) =>
          (s.kind === "clip" && s.clipIndex === clipIndex) ||
          (s.kind === "before-after" &&
            (s.beforeIndex === clipIndex || s.afterIndex === clipIndex))
      );
      if (seg) {
        const clip = project.clips[clipIndex];
        return {
          startSec: Number(seg.startSec.toFixed(2)),
          endSec: Number(seg.endSec.toFixed(2)),
          label: clip?.slotLabel
            ? `Clip ${clipIndex + 1} (${clip.slotLabel})`
            : `Clip ${clipIndex + 1}`,
          clipId: clip?.id ?? null,
          clipIndex,
        };
      }
    }
  }

  const activeSeg = timeline.segments.find(
    (s) =>
      (s.kind === "clip" || s.kind === "before-after") &&
      currentTime >= s.startSec - 0.01 &&
      currentTime < s.endSec + 0.01
  );
  if (activeSeg) {
    const clipIndex =
      activeSeg.kind === "clip"
        ? activeSeg.clipIndex
        : activeSeg.kind === "before-after"
          ? activeSeg.beforeIndex
          : 0;
    const clip = project.clips[clipIndex];
    return {
      startSec: Number(activeSeg.startSec.toFixed(2)),
      endSec: Number(activeSeg.endSec.toFixed(2)),
      label: clip?.slotLabel
        ? `Clip ${clipIndex + 1} (${clip.slotLabel})`
        : `Clip ${clipIndex + 1}`,
      clipId: clip?.id ?? null,
      clipIndex,
    };
  }

  const firstClipSeg = timeline.segments.find(
    (s) => s.kind === "clip" || s.kind === "before-after"
  );
  if (firstClipSeg) {
    const clipIndex =
      firstClipSeg.kind === "clip"
        ? firstClipSeg.clipIndex
        : firstClipSeg.kind === "before-after"
          ? firstClipSeg.beforeIndex
          : 0;
    const clip = project.clips[clipIndex];
    return {
      startSec: Number(firstClipSeg.startSec.toFixed(2)),
      endSec: Number(firstClipSeg.endSec.toFixed(2)),
      label: clip?.slotLabel
        ? `Clip ${clipIndex + 1} (${clip.slotLabel})`
        : `Clip ${clipIndex + 1}`,
      clipId: clip?.id ?? null,
      clipIndex,
    };
  }

  const stageSeg = timeline.segments.find((s) => s.kind === "empty");
  const start = stageSeg ? stageSeg.startSec : 0;
  const end = stageSeg
    ? stageSeg.endSec
    : Math.max(1.5, Math.min(4, timeline.totalDurationSec || 4));
  return {
    startSec: Number(start.toFixed(2)),
    endSec: Number(end.toFixed(2)),
    label: "Canvas",
    clipId: null,
    clipIndex: null,
  };
}

export type ToggleEffectResult =
  | { action: "added"; project: StudioProject; effect: StudioEffectLayer }
  | { action: "removed"; project: StudioProject; removedCount: number }
  | {
      action: "replaced";
      project: StudioProject;
      effect: StudioEffectLayer;
      replacedNames: string[];
    }
  | { action: "limit-reached"; project: StudioProject; max: number };

/**
 * Toggles a video effect on the resolved clip/range:
 * - If the same effect type is already active on that range -> removes it (no duplicates).
 * - If a conflicting effect type (e.g. shake-subtle vs shake-heavy) is active -> replaces it.
 * - Otherwise adds it, up to MAX_STACKED_EFFECTS_PER_CLIP (3) simultaneous effects per clip.
 */
export function toggleVideoEffectOnRange(
  project: StudioProject,
  type: VideoEffectType,
  name: string,
  range: EffectTargetRange
): ToggleEffectResult {
  const existing = project.effects ?? [];
  const overlapping = getEffectsForRange(existing, range.startSec, range.endSec);

  // 1. Toggle OFF if already active on this clip/range (removes any duplicates too)
  const sameType = overlapping.filter((fx) => fx.type === type);
  if (sameType.length > 0) {
    const removeIds = new Set(sameType.map((fx) => fx.id));
    return {
      action: "removed",
      removedCount: sameType.length,
      project: {
        ...project,
        effects: existing.filter((fx) => !removeIds.has(fx.id)),
        updatedAt: Date.now(),
      },
    };
  }

  // 2. Replace conflicting effect(s) on the same clip/range (e.g. Gentle Shake <-> Beat Shake)
  const conflictingTypes = new Set(getConflictingEffectTypes(type));
  const conflicting = overlapping.filter((fx) => conflictingTypes.has(fx.type));

  const distinctActiveCount = new Set(overlapping.map((fx) => fx.type)).size;
  if (conflicting.length === 0 && distinctActiveCount >= MAX_STACKED_EFFECTS_PER_CLIP) {
    return {
      action: "limit-reached",
      project,
      max: MAX_STACKED_EFFECTS_PER_CLIP,
    };
  }

  const durationSec = Number(Math.max(0.5, range.endSec - range.startSec).toFixed(2));
  const newEffect: StudioEffectLayer = {
    id: `fx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    type,
    name,
    startSec: Number(range.startSec.toFixed(2)),
    durationSec,
    intensity: 0.75,
    speed: 1,
  };

  if (conflicting.length > 0) {
    const replaceIds = new Set(conflicting.map((fx) => fx.id));
    return {
      action: "replaced",
      effect: newEffect,
      replacedNames: conflicting.map((fx) => fx.name),
      project: {
        ...project,
        effects: [...existing.filter((fx) => !replaceIds.has(fx.id)), newEffect],
        updatedAt: Date.now(),
      },
    };
  }

  return {
    action: "added",
    effect: newEffect,
    project: {
      ...project,
      effects: [...existing, newEffect],
      updatedAt: Date.now(),
    },
  };
}

/**
 * Toggles a color grade:
 * - Tapping the already-active grade turns it OFF ("natural").
 * - Tapping a different grade replaces the previous one (only one color grade at a time).
 */
export function toggleColorGrade(
  current: ColorGrade | undefined,
  next: ColorGrade
): ColorGrade {
  const cur = current ?? "natural";
  if (next === "natural") return "natural";
  return cur === next ? "natural" : next;
}

/**
 * Returns whether a clip has its own non-natural color filter active.
 */
export function hasClipColorFilter(clip: Pick<StudioClip, "colorGrade"> | null | undefined): boolean {
  return Boolean(clip?.colorGrade && clip.colorGrade !== "natural");
}
