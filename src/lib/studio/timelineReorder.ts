/**
 * Pure helpers for press-and-hold timeline clip reorder.
 * Drop index uses finger X vs other clip midpoints so reorder stays
 * independent of tap-select, pinch-zoom, and trim controls.
 */

export type ReorderableSegment = {
  clipId: string;
  clipIndex: number;
  startSec: number;
  endSec: number;
};

/** Final array after moving `clipId` to `toIndex` (clamped). Null if unchanged/missing. */
export function reorderClipsById<T extends { id: string }>(
  clips: T[],
  clipId: string,
  toIndex: number
): T[] | null {
  const from = clips.findIndex((c) => c.id === clipId);
  if (from < 0) return null;
  const clamped = Math.max(0, Math.min(clips.length - 1, Math.round(toIndex)));
  if (from === clamped) return null;
  const next = [...clips];
  const [item] = next.splice(from, 1);
  next.splice(clamped, 0, item);
  return next;
}

/**
 * Track-local X (px, content coords including scroll) → destination clip index.
 * Works in both directions: finger left of other midpoints inserts earlier
 * (backward reorder); finger right inserts later (forward reorder).
 */
export function dropIndexFromTrackXZoomed(
  xInTrackPx: number,
  segments: ReorderableSegment[],
  draggingClipId: string,
  zoomPxPerSec: number
): number {
  if (segments.length === 0) return 0;
  const others = segments.filter((s) => s.clipId !== draggingClipId);
  if (others.length === 0) return 0;

  const zoom = Math.max(1, zoomPxPerSec);
  let insertAmongOthers = others.length;
  for (let i = 0; i < others.length; i++) {
    const midPx = ((others[i].startSec + others[i].endSec) / 2) * zoom;
    if (xInTrackPx < midPx) {
      insertAmongOthers = i;
      break;
    }
  }

  return Math.max(0, Math.min(segments.length - 1, insertAmongOthers));
}

/** Pixel X of the left edge of the drop gap (for the insertion indicator). */
export function dropIndicatorX(
  segments: ReorderableSegment[],
  dropIndex: number,
  draggingClipId: string,
  zoomPxPerSec: number
): number {
  const others = segments.filter((s) => s.clipId !== draggingClipId);
  if (others.length === 0) return 0;
  if (dropIndex <= 0) return others[0].startSec * zoomPxPerSec;
  if (dropIndex >= others.length) {
    const last = others[others.length - 1];
    return last.endSec * zoomPxPerSec;
  }
  return others[dropIndex].startSec * zoomPxPerSec;
}

export const REORDER_LONG_PRESS_MS = 320;
/** Allow slight finger jitter / vertical drift before cancelling long-press arming. */
export const REORDER_MOVE_CANCEL_PX = 18;
