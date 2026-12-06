/**
 * Pure two-finger pinch-zoom, twist-rotate & pan gesture math helpers for Content Studio.
 * Shared across timeline pinch zoom, preview canvas pinch/twist/pan, and unit tests.
 */

export const TIMELINE_MIN_ZOOM = 24;
/** Pinch/button zoom ceiling (px per second). High enough for frame-level trimming. */
export const TIMELINE_MAX_ZOOM = 960;

export const CARDINAL_ANGLES = [0, 90, -90, 180] as const;

export interface GesturePoint {
  x: number;
  y: number;
}

export interface TwoFingerMetrics {
  distance: number;
  angleDeg: number;
  midX: number;
  midY: number;
}

/**
 * Normalizes any angle in degrees into the canonical (-180, 180] range.
 */
export function normalizeAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let n = ((deg + 180) % 360 + 360) % 360 - 180;
  if (n <= -180) n += 360;
  // Avoid -0
  return Math.abs(n) < 1e-6 ? 0 : n;
}

/**
 * Snaps an angle to 0°, 90°, -90°, or 180° when within `thresholdDeg`.
 */
export function snapAngleDeg(
  deg: number,
  thresholdDeg = 4
): { angle: number; snapped: boolean } {
  const norm = normalizeAngleDeg(deg);
  for (const target of CARDINAL_ANGLES) {
    const diff = Math.abs(normalizeAngleDeg(norm - target));
    if (diff <= thresholdDeg) {
      return { angle: target, snapped: true };
    }
  }
  return { angle: Math.round(norm), snapped: false };
}

/**
 * Computes distance, angle (in degrees), and midpoint between two touch/pointer coordinates.
 */
export function computeTwoFingerMetrics(
  p1: GesturePoint,
  p2: GesturePoint
): TwoFingerMetrics {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return {
    distance: Math.max(1, Math.hypot(dx, dy)),
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
    midX: (p1.x + p2.x) * 0.5,
    midY: (p1.y + p2.y) * 0.5,
  };
}

/**
 * Computes multiplicative scale ratio and shortest-path angle delta (handles ±180° wraparound).
 */
export function computePinchTwistDelta(
  start: TwoFingerMetrics,
  current: TwoFingerMetrics
): { scaleFactor: number; deltaAngleDeg: number } {
  const scaleFactor = current.distance / Math.max(1, start.distance);
  const deltaAngleDeg = normalizeAngleDeg(current.angleDeg - start.angleDeg);
  return { scaleFactor, deltaAngleDeg };
}

/**
 * Midpoint translation of a two-finger gesture in screen pixels (positive = right/down).
 */
export function computeTwoFingerPanDelta(
  start: TwoFingerMetrics,
  current: TwoFingerMetrics
): { deltaX: number; deltaY: number } {
  return {
    deltaX: current.midX - start.midX,
    deltaY: current.midY - start.midY,
  };
}

/**
 * Clamps a numeric scale factor cleanly rounded to 3 decimal places.
 */
export function clampTransformScale(
  scale: number,
  min = 0.25,
  max = 4
): number {
  if (!Number.isFinite(scale)) return 1;
  return Number(Math.max(min, Math.min(max, scale)).toFixed(3));
}

/**
 * Clamps clip-style pan offsets (normalized -1..1) to 3 decimal places.
 */
export function clampClipPan(pos: number, min = -1, max = 1): number {
  if (!Number.isFinite(pos)) return 0;
  return Number(Math.max(min, Math.min(max, pos)).toFixed(3));
}

/**
 * Clamps layer center coordinates (normalized 0..1) used by overlays/text/stickers.
 */
export function clampLayerCenter(pos: number, min = 0.05, max = 0.95): number {
  if (!Number.isFinite(pos)) return 0.5;
  return Number(Math.max(min, Math.min(max, pos)).toFixed(3));
}

/**
 * Keeps the exact timeline timestamp under the user's fingers/cursor anchored when zooming.
 */
export function computeAnchoredTimelineZoom(params: {
  oldZoom: number;
  targetZoom: number;
  scrollLeft: number;
  /** X offset from the scroll container's left edge */
  anchorViewportX: number;
  leftGutter: number;
  minZoom?: number;
  maxZoom?: number;
}): { zoom: number; scrollLeft: number } {
  const minZ = params.minZoom ?? TIMELINE_MIN_ZOOM;
  const maxZ = params.maxZoom ?? TIMELINE_MAX_ZOOM;
  const zoom = Math.round(Math.max(minZ, Math.min(maxZ, params.targetZoom)));
  const safeOld = Math.max(1, params.oldZoom);
  // Content-space pixel offset into the tracks area (after the sticky left gutter)
  const contentTrackX = Math.max(
    0,
    params.scrollLeft + params.anchorViewportX - params.leftGutter
  );
  const anchorTimeSec = contentTrackX / safeOld;
  const nextContentTrackX = anchorTimeSec * zoom;
  const nextScrollLeft = Math.max(
    0,
    nextContentTrackX + params.leftGutter - params.anchorViewportX
  );
  return { zoom, scrollLeft: nextScrollLeft };
}
