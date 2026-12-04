import type { SafeZoneMode } from "./types";

export type FocalPointResult = {
  focalX: number;
  focalY: number;
  source: "auto-face" | "auto-saliency";
};

/**
 * Pure-JS focal point detector for portrait & beauty photography.
 * Combines warm skin/beauty-detail salience, local edge contrast, and a gentle upper-center
 * portrait prior on a small downsampled RGBA buffer (fast on phones, <2ms, zero ML downloads).
 */
export function detectFocalPointFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number
): FocalPointResult {
  if (!data || width < 4 || height < 4 || data.length < width * height * 4) {
    return { focalX: 0.5, focalY: 0.44, source: "auto-saliency" };
  }

  let sumW = 0;
  let sumX = 0;
  let sumY = 0;

  const lumaAt = (x: number, y: number): number => {
    const i = (y * width + x) * 4;
    return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  };

  for (let y = 1; y < height - 1; y++) {
    const ny = (y + 0.5) / height;
    // Gentle upper-portrait prior (faces, lashes, brows, nails in foreground sit slightly above center)
    const verticalPrior = Math.exp(-Math.pow((ny - 0.42) / 0.38, 2));

    for (let x = 1; x < width - 1; x++) {
      const nx = (x + 0.5) / width;
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a < 20) continue;

      // Edge contrast (captures lashes, nail art, eyes, contours)
      const gx = Math.abs(lumaAt(x + 1, y) - lumaAt(x - 1, y));
      const gy = Math.abs(lumaAt(x, y + 1) - lumaAt(x, y - 1));
      const edge = (gx + gy) / 510; // 0..1

      // Inclusive skin/warm beauty tone detector in YCbCr space
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const isWarmSkin = cb >= 75 && cb <= 132 && cr >= 130 && cr <= 178 && r > 45;
      const skinBoost = isWarmSkin ? 0.55 : 0;

      // Subtle center bias to avoid background corner clutter pulling the frame away
      const centerPrior = 0.65 + 0.35 * Math.exp(-Math.pow((nx - 0.5) / 0.45, 2));

      const weight = (edge * 1.15 + skinBoost) * verticalPrior * centerPrior;
      if (weight > 0.04) {
        sumW += weight;
        sumX += nx * weight;
        sumY += ny * weight;
      }
    }
  }

  if (sumW <= 1e-4) {
    return { focalX: 0.5, focalY: 0.44, source: "auto-saliency" };
  }

  const focalX = Number(Math.max(0.15, Math.min(0.85, sumX / sumW)).toFixed(3));
  const focalY = Number(Math.max(0.15, Math.min(0.85, sumY / sumW)).toFixed(3));
  return { focalX, focalY, source: "auto-saliency" };
}

type BrowserFaceDetectorCtor = new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
  detect: (
    image: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
  ) => Promise<Array<{ boundingBox: { x: number; y: number; width: number; height: number } }>>;
};

/**
 * Detects the best focal point for an image or video element.
 * Uses the browser's native Shape Detection `FaceDetector` API when available,
 * and falls back smoothly to fast canvas saliency/skin portrait detection.
 */
export async function detectFocalPointForElement(
  el: HTMLImageElement | HTMLVideoElement
): Promise<FocalPointResult> {
  const srcW = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth || el.width;
  const srcH = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight || el.height;
  if (!srcW || !srcH) {
    return { focalX: 0.5, focalY: 0.45, source: "auto-saliency" };
  }

  // 1. Try native FaceDetector API when supported by the browser
  const win = typeof window !== "undefined" ? (window as unknown as { FaceDetector?: BrowserFaceDetectorCtor }) : null;
  if (win?.FaceDetector) {
    try {
      const detector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
      const faces = await detector.detect(el);
      if (faces && faces.length > 0) {
        // Pick primary (largest) detected face
        const primary = [...faces].sort(
          (a, b) => b.boundingBox.width * b.boundingBox.height - a.boundingBox.width * a.boundingBox.height
        )[0];
        const box = primary.boundingBox;
        const cx = (box.x + box.width * 0.5) / srcW;
        // Slightly favour upper half of face (eyes/brows/lashes)
        const cy = (box.y + box.height * 0.44) / srcH;
        if (Number.isFinite(cx) && Number.isFinite(cy)) {
          return {
            focalX: Number(Math.max(0.1, Math.min(0.9, cx)).toFixed(3)),
            focalY: Number(Math.max(0.1, Math.min(0.9, cy)).toFixed(3)),
            source: "auto-face",
          };
        }
      }
    } catch {
      // Fall through to canvas saliency detector
    }
  }

  // 2. Pure canvas downsampled saliency fallback (works in Safari, Firefox, Chrome & mobile)
  try {
    const sampleSize = 64;
    const canvas = document.createElement("canvas");
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return { focalX: 0.5, focalY: 0.45, source: "auto-saliency" };
    ctx.drawImage(el, 0, 0, sampleSize, sampleSize);
    const imgData = ctx.getImageData(0, 0, sampleSize, sampleSize);
    return detectFocalPointFromRgba(imgData.data, sampleSize, sampleSize);
  } catch {
    return { focalX: 0.5, focalY: 0.45, source: "auto-saliency" };
  }
}

export type SafeZoneGuideSpec = {
  id: Exclude<SafeZoneMode, "off">;
  label: string;
  shortLabel: string;
  /** Safe box margins as percentages of canvas width/height. */
  topPct: number;
  bottomPct: number;
  leftPct: number;
  rightPct: number;
  /** Optional hint overlays explaining platform UI clutter zones. */
  hints: Array<{
    text: string;
    position: "top" | "bottom" | "right";
  }>;
};

export const SAFE_ZONE_GUIDES: Record<Exclude<SafeZoneMode, "off">, SafeZoneGuideSpec> = {
  "ig-reels": {
    id: "ig-reels",
    label: "Instagram Reels",
    shortLabel: "IG Reels",
    topPct: 12,
    bottomPct: 24,
    leftPct: 5,
    rightPct: 16,
    hints: [
      { text: "Reels Header", position: "top" },
      { text: "Like / Share", position: "right" },
      { text: "Caption & Audio", position: "bottom" },
    ],
  },
  "ig-story": {
    id: "ig-story",
    label: "Instagram Story",
    shortLabel: "IG Story",
    topPct: 14,
    bottomPct: 18,
    leftPct: 5,
    rightPct: 5,
    hints: [
      { text: "Profile & Progress", position: "top" },
      { text: "Reply / Link Sticker", position: "bottom" },
    ],
  },
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    shortLabel: "TikTok",
    topPct: 11,
    bottomPct: 25,
    leftPct: 5,
    rightPct: 18,
    hints: [
      { text: "Following / For You", position: "top" },
      { text: "Icons", position: "right" },
      { text: "Caption & Sound", position: "bottom" },
    ],
  },
  "ig-feed": {
    id: "ig-feed",
    label: "IG Feed (4:5)",
    shortLabel: "4:5 Feed",
    topPct: 6,
    bottomPct: 10,
    leftPct: 5,
    rightPct: 5,
    hints: [
      { text: "Safe Margin", position: "top" },
      { text: "Feed Edge", position: "bottom" },
    ],
  },
};

export const FOCAL_PRESET_POINTS: Array<{ label: string; x: number; y: number }> = [
  { label: "Top L", x: 0.28, y: 0.28 },
  { label: "Top", x: 0.5, y: 0.28 },
  { label: "Top R", x: 0.72, y: 0.28 },
  { label: "Left", x: 0.28, y: 0.5 },
  { label: "Center", x: 0.5, y: 0.5 },
  { label: "Right", x: 0.72, y: 0.5 },
  { label: "Bot L", x: 0.28, y: 0.72 },
  { label: "Bottom", x: 0.5, y: 0.72 },
  { label: "Bot R", x: 0.72, y: 0.72 },
];
