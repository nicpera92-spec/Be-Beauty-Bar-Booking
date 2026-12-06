import { getEffectsForRange, hasClipColorFilter } from "./effectStack";
import type {
  ComputedTimeline,
  SelectionTarget,
  StudioClip,
  StudioProject,
} from "./types";

export type SectionEditKind =
  | "filter"
  | "effect"
  | "transition"
  | "animation"
  | "reverse"
  | "speed"
  | "volume"
  | "transform"
  | "motion"
  | "curve"
  | "other";

export type SectionEditAction = "remove" | "toggle" | "open";

export type SectionEditItem = {
  id: string;
  kind: SectionEditKind;
  label: string;
  detail?: string;
  /** Soft-off without deleting underlying data when possible. */
  canToggle: boolean;
  active: boolean;
};

/**
 * Lists every meaningful edit currently applied to the selected timeline section
 * so the UI can show a clear remove/toggle strip under the timeline.
 */
export function buildSelectedSectionEdits(
  project: StudioProject,
  timeline: ComputedTimeline,
  selection: SelectionTarget
): SectionEditItem[] {
  if (selection.kind !== "clip") return [];
  const clip = project.clips.find((c) => c.id === selection.id);
  if (!clip || clip.isPlaceholder) return [];

  const idx = project.clips.findIndex((c) => c.id === clip.id);
  const seg = timeline.segments.find((s) => s.kind === "clip" && s.clipIndex === idx);
  const items: SectionEditItem[] = [];

  if (hasClipColorFilter(clip)) {
    items.push({
      id: "clip-filter",
      kind: "filter",
      label: `Filter: ${clip.colorGrade}`,
      detail: clip.filterIntensity != null ? `${Math.round(clip.filterIntensity * 100)}%` : undefined,
      canToggle: true,
      active: true,
    });
  } else if (project.colorGrade !== "natural") {
    items.push({
      id: "project-filter",
      kind: "filter",
      label: `Filter: ${project.colorGrade}`,
      canToggle: true,
      active: true,
    });
  }

  if (seg) {
    const fx = getEffectsForRange(project.effects, seg.startSec, seg.endSec);
    for (const effect of fx) {
      items.push({
        id: `effect:${effect.id}`,
        kind: "effect",
        label: effect.name || "Effect",
        canToggle: true,
        active: true,
      });
    }
  }

  if (clip.transitionIn && clip.transitionIn !== "none") {
    items.push({
      id: "transition",
      kind: "transition",
      label: `Transition: ${clip.transitionIn}`,
      detail:
        clip.transitionDurationSec != null
          ? `${clip.transitionDurationSec.toFixed(2)}s`
          : undefined,
      canToggle: true,
      active: true,
    });
  }

  if (clip.animIn && clip.animIn !== "none") {
    items.push({
      id: "anim-in",
      kind: "animation",
      label: `Anim In: ${clip.animIn}`,
      canToggle: true,
      active: true,
    });
  }
  if (clip.animOut && clip.animOut !== "none") {
    items.push({
      id: "anim-out",
      kind: "animation",
      label: `Anim Out: ${clip.animOut}`,
      canToggle: true,
      active: true,
    });
  }

  if (clip.reversed) {
    items.push({
      id: "reverse",
      kind: "reverse",
      label: "Reverse",
      canToggle: true,
      active: true,
    });
  }

  if ((clip.speed ?? 1) !== 1) {
    items.push({
      id: "speed",
      kind: "speed",
      label: `Speed ${clip.speed}×`,
      canToggle: true,
      active: true,
    });
  }

  if (clip.speedCurve && clip.speedCurve !== "normal") {
    items.push({
      id: "speed-curve",
      kind: "curve",
      label: `Curve: ${clip.speedCurve}`,
      canToggle: true,
      active: true,
    });
  }

  if (clip.muted) {
    items.push({
      id: "muted",
      kind: "volume",
      label: "Muted",
      canToggle: true,
      active: true,
    });
  } else if (clip.volume != null && Math.abs(clip.volume - 1) > 0.02) {
    items.push({
      id: "volume",
      kind: "volume",
      label: `Volume ${Math.round(clip.volume * 100)}%`,
      canToggle: true,
      active: true,
    });
  }

  if (clip.motion && clip.motion !== "auto" && clip.motion !== "static") {
    items.push({
      id: "motion",
      kind: "motion",
      label: `Motion: ${clip.motion}`,
      canToggle: true,
      active: true,
    });
  }

  const transformBits: string[] = [];
  if (clip.scale != null && Math.abs(clip.scale - 1) > 0.02) {
    transformBits.push(`Scale ${clip.scale.toFixed(2)}×`);
  }
  if (clip.posX != null && Math.abs(clip.posX) > 0.01) transformBits.push("Pan X");
  if (clip.posY != null && Math.abs(clip.posY) > 0.01) transformBits.push("Pan Y");
  if (clip.rotation != null && Math.abs(clip.rotation) > 0.5) {
    transformBits.push(`Rot ${Math.round(clip.rotation)}°`);
  }
  if (clip.flipH) transformBits.push("Flip H");
  if (clip.flipV) transformBits.push("Flip V");
  if (clip.opacity != null && clip.opacity < 0.98) {
    transformBits.push(`Opacity ${Math.round(clip.opacity * 100)}%`);
  }
  if (transformBits.length > 0) {
    items.push({
      id: "transform",
      kind: "transform",
      label: transformBits.join(" · "),
      canToggle: true,
      active: true,
    });
  }

  if ((clip.keyframes?.length ?? 0) > 0) {
    items.push({
      id: "keyframes",
      kind: "other",
      label: `Keyframes (${clip.keyframes!.length})`,
      canToggle: false,
      active: true,
    });
  }

  return items;
}

/** Applies remove/toggle for a section-edit chip back onto the clip/project. */
export function applySectionEditAction(
  project: StudioProject,
  clipId: string,
  editId: string,
  action: SectionEditAction
): StudioProject | null {
  if (action === "open") return null;
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return null;

  const clearClip = (patch: Partial<StudioClip>): StudioProject => ({
    ...project,
    clips: project.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
    updatedAt: Date.now(),
  });

  if (editId === "clip-filter" || editId === "project-filter") {
    if (editId === "project-filter") {
      return {
        ...project,
        colorGrade: "natural",
        filterIntensity: 1,
        updatedAt: Date.now(),
      };
    }
    return clearClip({ colorGrade: "natural", filterIntensity: 1 });
  }
  if (editId.startsWith("effect:")) {
    const fxId = editId.slice("effect:".length);
    return {
      ...project,
      effects: (project.effects ?? []).filter((e) => e.id !== fxId),
      updatedAt: Date.now(),
    };
  }
  if (editId === "transition") {
    return clearClip({ transitionIn: "none", transitionDurationSec: 0 });
  }
  if (editId === "anim-in") return clearClip({ animIn: "none" });
  if (editId === "anim-out") return clearClip({ animOut: "none" });
  if (editId === "reverse") return clearClip({ reversed: false });
  if (editId === "speed") return clearClip({ speed: 1 });
  if (editId === "speed-curve") return clearClip({ speedCurve: "normal" });
  if (editId === "muted") return clearClip({ muted: false });
  if (editId === "volume") return clearClip({ volume: 1 });
  if (editId === "motion") return clearClip({ motion: "static" });
  if (editId === "transform") {
    return clearClip({
      scale: 1,
      posX: 0,
      posY: 0,
      rotation: 0,
      flipH: false,
      flipV: false,
      opacity: 1,
    });
  }
  if (editId === "keyframes") return clearClip({ keyframes: undefined });
  return null;
}
