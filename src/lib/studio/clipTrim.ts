import type { StudioClip } from "./types";

export const MIN_CLIP_DURATION_SEC = 0.25;

export type ClipTrimEdge = "left" | "right";

export type ClipTrimPatch = {
  trimStart?: number;
  durationSec: number;
};

/**
 * Computes a CapCut-style edge trim for a timeline clip.
 * Left edge: advances/retracts source trimStart and shortens/lengthens duration.
 * Right edge: changes visible duration only (keeps trimStart).
 */
export function computeClipEdgeTrim(
  clip: Pick<StudioClip, "kind" | "trimStart" | "durationSec" | "sourceDuration" | "speed">,
  edge: ClipTrimEdge,
  deltaSec: number,
  currentDurationSec: number
): ClipTrimPatch | null {
  const speed = Math.max(0.25, Math.min(4, clip.speed ?? 1));
  const curDur = Math.max(MIN_CLIP_DURATION_SEC, currentDurationSec);
  const trimStart = Math.max(0, clip.trimStart || 0);

  if (edge === "right") {
    const nextDur = Math.max(MIN_CLIP_DURATION_SEC, Number((curDur + deltaSec).toFixed(3)));
    if (clip.kind === "video" && clip.sourceDuration > 0) {
      const maxDur = Math.max(
        MIN_CLIP_DURATION_SEC,
        (clip.sourceDuration - trimStart) / speed
      );
      const clamped = Math.min(nextDur, Number(maxDur.toFixed(3)));
      if (Math.abs(clamped - curDur) < 0.001) return null;
      return { durationSec: clamped };
    }
    if (Math.abs(nextDur - curDur) < 0.001) return null;
    return { durationSec: nextDur };
  }

  // Left edge: positive deltaSec means finger moved right → trim more from start.
  const desiredDur = Math.max(MIN_CLIP_DURATION_SEC, Number((curDur - deltaSec).toFixed(3)));
  const appliedDelta = curDur - desiredDur; // >0 when shortening from left

  if (clip.kind === "video" && clip.sourceDuration > 0) {
    const nextTrim = Math.max(
      0,
      Math.min(
        Math.max(0, clip.sourceDuration - MIN_CLIP_DURATION_SEC * speed),
        Number((trimStart + appliedDelta * speed).toFixed(3))
      )
    );
    const maxDur = Math.max(
      MIN_CLIP_DURATION_SEC,
      (clip.sourceDuration - nextTrim) / speed
    );
    const nextDur = Math.min(desiredDur, Number(maxDur.toFixed(3)));
    if (Math.abs(nextTrim - trimStart) < 0.001 && Math.abs(nextDur - curDur) < 0.001) {
      return null;
    }
    return { trimStart: nextTrim, durationSec: nextDur };
  }

  // Images / placeholders: left edge only changes duration (no source trim).
  if (Math.abs(desiredDur - curDur) < 0.001) return null;
  return { durationSec: desiredDur };
}
