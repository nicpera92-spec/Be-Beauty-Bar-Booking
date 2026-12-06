import type { ComputedTimeline, SelectionTarget, StudioProject } from "./types";

export interface PlaybackRange {
  startSec: number;
  endSec: number;
  label: string;
  isScoped: boolean;
}

/**
 * Resolves whether playback should be scoped to the currently selected clip/section
 * or play the entire project timeline.
 */
export function resolvePlaybackRange(
  project: StudioProject,
  timeline: ComputedTimeline,
  selection: SelectionTarget,
  forceFullProject = false
): PlaybackRange {
  const totalDur = Math.max(0.05, timeline.totalDurationSec);
  const fullRange: PlaybackRange = {
    startSec: 0,
    endSec: totalDur,
    label: "Full project",
    isScoped: false,
  };

  if (forceFullProject || selection.kind === "none") {
    return fullRange;
  }

  if (selection.kind === "outro") {
    const outro = timeline.segments.find((s) => s.kind === "outro");
    if (outro && outro.endSec > outro.startSec + 0.02) {
      return {
        startSec: outro.startSec,
        endSec: Math.min(totalDur, outro.endSec),
        label: "Outro",
        isScoped: true,
      };
    }
    return fullRange;
  }

  if (selection.kind === "clip") {
    const idx = project.clips.findIndex((c) => c.id === selection.id);
    if (idx >= 0) {
      const clip = project.clips[idx];
      if (!clip.isPlaceholder) {
        const seg = timeline.segments.find(
          (s) => s.kind === "clip" && s.clipIndex === idx
        );
        if (seg && seg.endSec > seg.startSec + 0.02) {
          return {
            startSec: seg.startSec,
            endSec: Math.min(totalDur, seg.endSec),
            label: clip.slotLabel || clip.name || "Clip",
            isScoped: true,
          };
        }
      }
    }
    return fullRange;
  }

  if (selection.kind === "effect") {
    const fx = (project.effects ?? []).find((e) => e.id === selection.id);
    if (fx && fx.durationSec > 0.05) {
      const start = Math.max(0, fx.startSec);
      const end = Math.min(totalDur, start + fx.durationSec);
      if (end > start + 0.02) {
        return {
          startSec: start,
          endSec: end,
          label: fx.name || "Effect",
          isScoped: true,
        };
      }
    }
    return fullRange;
  }

  if (selection.kind === "text") {
    const tx = (project.textLayers ?? []).find((t) => t.id === selection.id);
    if (tx && tx.durationSec > 0.05) {
      const start = Math.max(0, tx.startSec);
      const end = Math.min(totalDur, start + tx.durationSec);
      if (end > start + 0.02) {
        return {
          startSec: start,
          endSec: end,
          label: tx.text.slice(0, 14) || "Text",
          isScoped: true,
        };
      }
    }
    return fullRange;
  }

  if (selection.kind === "sticker") {
    const st = (project.stickers ?? []).find((s) => s.id === selection.id);
    if (st && st.durationSec > 0.05) {
      const start = Math.max(0, st.startSec);
      const end = Math.min(totalDur, start + st.durationSec);
      if (end > start + 0.02) {
        return {
          startSec: start,
          endSec: end,
          label: "Sticker",
          isScoped: true,
        };
      }
    }
    return fullRange;
  }

  if (selection.kind === "overlay") {
    const ov = (project.overlays ?? []).find((o) => o.id === selection.id);
    if (ov && ov.durationSec > 0.05) {
      const start = Math.max(0, ov.startSec);
      const end = Math.min(totalDur, start + ov.durationSec);
      if (end > start + 0.02) {
        return {
          startSec: start,
          endSec: end,
          label: ov.name || "Overlay",
          isScoped: true,
        };
      }
    }
    return fullRange;
  }

  if (selection.kind === "audio") {
    const au = (project.audioTracks ?? []).find((a) => a.id === selection.id);
    if (au && au.durationSec > 0.05) {
      const start = Math.max(0, au.startSec);
      const end = Math.min(totalDur, start + au.durationSec);
      if (end > start + 0.02) {
        return {
          startSec: start,
          endSec: end,
          label: au.name || "Audio",
          isScoped: true,
        };
      }
    }
    return fullRange;
  }

  return fullRange;
}

/**
 * Determines the playhead start time when pressing Play inside `range`.
 * If the current playhead is outside the range or at the end, jumps to `range.startSec`.
 */
export function computePlayStartTime(
  currentTime: number,
  range: PlaybackRange
): number {
  if (currentTime < range.startSec - 0.01 || currentTime >= range.endSec - 0.04) {
    return range.startSec;
  }
  return currentTime;
}

/**
 * Advances playback by `dtSec` within `range`, respecting scoped stop-at-outPoint
 * vs optional loop behavior.
 */
export function advancePlaybackTime(
  currentTime: number,
  dtSec: number,
  range: PlaybackRange,
  loopSelection: boolean
): { nextTime: number; shouldPause: boolean; looped: boolean } {
  const safeDt = Math.max(0, dtSec);
  const candidate = currentTime + safeDt;
  const span = Math.max(0.05, range.endSec - range.startSec);

  if (range.isScoped) {
    if (candidate >= range.endSec - 0.0005) {
      if (loopSelection) {
        // Carry overshoot so the loop stays continuous (no hitch at the seam).
        const overshoot = Math.max(0, candidate - range.endSec);
        const wrapped = range.startSec + (overshoot % span);
        return { nextTime: wrapped, shouldPause: false, looped: true };
      }
      return { nextTime: range.endSec, shouldPause: true, looped: false };
    }
    return {
      nextTime: Math.max(range.startSec, candidate),
      shouldPause: false,
      looped: false,
    };
  }

  if (candidate >= range.endSec - 0.0005) {
    const overshoot = Math.max(0, candidate - range.endSec);
    const fullSpan = Math.max(0.05, range.endSec);
    return {
      nextTime: overshoot % fullSpan,
      shouldPause: false,
      looped: true,
    };
  }
  return { nextTime: Math.max(0, candidate), shouldPause: false, looped: false };
}
