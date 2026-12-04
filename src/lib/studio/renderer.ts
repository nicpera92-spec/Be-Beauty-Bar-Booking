import {
  buildCssFilterString,
  drawAdjustmentOverlays,
  drawCapCutClip,
  drawOverlayLayer,
  drawStickerLayer,
  drawTextLayer,
  drawVideoEffectLayer,
  getCameraShakeOffset,
} from "./capcutEffects";
import { drawQrCodeOnCanvas, normalizeBookingUrlForQr } from "./qrCode";
import {
  computeClipSourceVideoTime,
  computeCoverCrop,
  easeInOutCubic,
  easeOutQuint,
} from "./templates";
import type {
  BrandCardPosition,
  ColorGrade,
  ComputedTimeline,
  FontStyle,
  LogoPosition,
  MotionIntensity,
  MotionStyle,
  StudioProject,
  TimelineSegment,
} from "./types";

export type LoadedMediaMap = {
  clips: Map<string, HTMLImageElement | HTMLVideoElement>;
  logo: HTMLImageElement | null;
  overlays?: Map<string, HTMLImageElement | HTMLVideoElement>;
  stickers?: Map<string, HTMLImageElement>;
  clipErrors?: Map<string, string>;
  loadingClipIds?: Set<string>;
};

type DrawableSource = {
  el: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
  w: number;
  h: number;
};

const SNAPSHOT_MAX_SIDE = 720;
const frameCacheEnabled = new WeakSet<HTMLVideoElement>();
const frameSnapshots = new WeakMap<HTMLVideoElement, HTMLCanvasElement>();
const frameHasNonBlackContent = new WeakSet<HTMLVideoElement>();

/**
 * Live preview only: while a video element is mid-seek the browser exposes no frame,
 * which would paint a blank frame (visible as flashing). Keeping the last good frame
 * lets the preview hold it until the new one is ready.
 */
export function enableVideoFrameCache(el: HTMLVideoElement): void {
  frameCacheEnabled.add(el);
}

function sampleCanvasHasPixels(canvas: HTMLCanvasElement): boolean {
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return true;
    const w = canvas.width;
    const h = canvas.height;
    if (w < 2 || h < 2) return false;
    const pts = [
      [Math.floor(w * 0.25), Math.floor(h * 0.25)],
      [Math.floor(w * 0.5), Math.floor(h * 0.5)],
      [Math.floor(w * 0.75), Math.floor(h * 0.75)],
      [Math.floor(w * 0.25), Math.floor(h * 0.75)],
      [Math.floor(w * 0.75), Math.floor(h * 0.25)],
    ];
    for (const [x, y] of pts) {
      const d = ctx.getImageData(x, y, 1, 1).data;
      if (d[3] > 0 && (d[0] > 2 || d[1] > 2 || d[2] > 2)) return true;
    }
    return false;
  } catch {
    return true;
  }
}

function snapshotVideoFrame(el: HTMLVideoElement): void {
  const scale = Math.min(1, SNAPSHOT_MAX_SIDE / Math.max(el.videoWidth, el.videoHeight));
  const sw = Math.max(1, Math.round(el.videoWidth * scale));
  const sh = Math.max(1, Math.round(el.videoHeight * scale));
  const existing = frameSnapshots.get(el);
  const probe = document.createElement("canvas");
  probe.width = sw;
  probe.height = sh;
  const pCtx = probe.getContext("2d", { willReadFrequently: true });
  if (!pCtx) return;
  try {
    pCtx.drawImage(el, 0, 0, sw, sh);
  } catch {
    return;
  }
  const hasPixels = sampleCanvasHasPixels(probe);
  // Don't overwrite a known-good frame snapshot with an unprimed all-black GPU texture
  if (!hasPixels && existing && frameHasNonBlackContent.has(el)) {
    return;
  }
  if (hasPixels) {
    frameHasNonBlackContent.add(el);
  }
  if (!existing) {
    frameSnapshots.set(el, probe);
    return;
  }
  if (existing.width !== sw || existing.height !== sh) {
    existing.width = sw;
    existing.height = sh;
  }
  existing.getContext("2d")?.drawImage(probe, 0, 0, sw, sh);
}

function getSourceDims(el: HTMLImageElement | HTMLVideoElement): DrawableSource | null {
  if (el instanceof HTMLVideoElement) {
    const hasDims = el.videoWidth > 0 && el.videoHeight > 0;
    const ready = el.readyState >= 2 && !el.seeking && hasDims;
    if (frameCacheEnabled.has(el)) {
      if (ready) {
        snapshotVideoFrame(el);
        const snap = frameSnapshots.get(el);
        if (snap && frameHasNonBlackContent.has(el)) {
          return { el, w: el.videoWidth, h: el.videoHeight };
        }
        return { el, w: el.videoWidth, h: el.videoHeight };
      }
      const snap = frameSnapshots.get(el);
      if (snap) return { el: snap, w: snap.width, h: snap.height };
      return null;
    }
    if (el.readyState < 2 || !hasDims) return null;
    return { el, w: el.videoWidth, h: el.videoHeight };
  }
  if (!el.complete || el.naturalWidth === 0 || el.naturalHeight === 0) return null;
  return { el, w: el.naturalWidth, h: el.naturalHeight };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r || 20, g || 20, b || 25];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [
      Number.isFinite(r) ? r : 20,
      Number.isFinite(g) ? g : 20,
      Number.isFinite(b) ? b : 25,
    ];
  }
  return [14, 20, 32];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function getFonts(style: FontStyle): { display: string; body: string } {
  if (style === "modern") {
    return {
      display: '"Jost", "Helvetica Neue", system-ui, sans-serif',
      body: '"Jost", system-ui, sans-serif',
    };
  }
  if (style === "classic") {
    return {
      display: 'Georgia, "Cormorant Garamond", serif',
      body: '"Jost", system-ui, sans-serif',
    };
  }
  return {
    display: '"Cormorant Garamond", Georgia, serif',
    body: '"Jost", system-ui, sans-serif',
  };
}

function motionScaleDelta(intensity: MotionIntensity): number {
  if (intensity === "subtle") return 0.06;
  if (intensity === "dynamic") return 0.16;
  return 0.11;
}

/**
 * Draws a photo or video frame into rect (dx, dy, dw, dh) with cover crop + smooth Ken Burns motion.
 */
function drawClipMedia(
  ctx: CanvasRenderingContext2D,
  source: DrawableSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  progress: number,
  motion: Exclude<MotionStyle, "auto">,
  intensity: MotionIntensity,
  extraScale = 1,
  focalX = 0.5,
  focalY = 0.5
) {
  const p = easeInOutCubic(progress);
  const delta = motionScaleDelta(intensity);

  let scale = 1;
  let panX = 0;
  let panY = 0;

  if (motion === "zoom-in") {
    scale = 1 + delta * p;
  } else if (motion === "zoom-out") {
    scale = 1 + delta * (1 - p);
  } else if (motion === "pan-left") {
    scale = 1 + delta * 0.9;
    panX = (0.5 - p) * delta * 0.65;
  } else if (motion === "pan-right") {
    scale = 1 + delta * 0.9;
    panX = (p - 0.5) * delta * 0.65;
  } else {
    scale = 1.01;
  }

  scale *= extraScale;

  const crop = computeCoverCrop(source.w, source.h, dw, dh, focalX, focalY);
  const zoomedW = crop.sw / scale;
  const zoomedH = crop.sh / scale;
  const maxOffsetX = Math.max(0, source.w - zoomedW);
  const maxOffsetY = Math.max(0, source.h - zoomedH);

  const cx = crop.sx + crop.sw / 2 + panX * source.w * 0.25;
  const cy = crop.sy + crop.sh / 2 + panY * source.h * 0.25;

  const sx = Math.max(0, Math.min(maxOffsetX, cx - zoomedW / 2));
  const sy = Math.max(0, Math.min(maxOffsetY, cy - zoomedH / 2));

  // Clamp defensively if zoom is tiny
  const finalSx = Number.isFinite(sx) ? sx : crop.sx;
  const finalSy = Number.isFinite(sy) ? sy : crop.sy;

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.drawImage(source.el, finalSx, finalSy, zoomedW, zoomedH, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * Applies cinematic colour grading + luxury vignette using pure Canvas operations
 * (avoids ctx.filter inconsistencies across iOS Safari & Chrome).
 */
function drawColorGradeAndVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  grade: ColorGrade,
  accentHex: string
) {
  ctx.save();

  if (grade === "midnight-luxe") {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(10, 18, 36, 0.22)");
    grad.addColorStop(0.5, "rgba(12, 16, 28, 0.05)");
    grad.addColorStop(1, "rgba(6, 9, 18, 0.34)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (grade === "warm-champagne") {
    ctx.fillStyle = "rgba(218, 178, 126, 0.11)";
    ctx.fillRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "rgba(255, 224, 178, 0.10)");
    grad.addColorStop(1, "rgba(24, 15, 10, 0.24)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (grade === "rose-film") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "rgba(244, 194, 204, 0.14)");
    grad.addColorStop(0.6, "rgba(180, 118, 134, 0.08)");
    grad.addColorStop(1, "rgba(38, 22, 28, 0.26)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (grade === "editorial-contrast") {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.22)");
    grad.addColorStop(0.45, "rgba(255, 255, 255, 0.03)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0.32)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // Soft luxury edge vignette
  const radial = ctx.createRadialGradient(
    w * 0.5,
    h * 0.45,
    w * 0.28,
    w * 0.5,
    h * 0.5,
    Math.hypot(w, h) * 0.62
  );
  radial.addColorStop(0, "rgba(0, 0, 0, 0)");
  radial.addColorStop(0.7, "rgba(0, 0, 0, 0.14)");
  radial.addColorStop(1, "rgba(0, 0, 0, 0.48)");
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, w, h);

  // Subtle top accent ambience
  const topGlow = ctx.createRadialGradient(w * 0.5, 0, 0, w * 0.5, 0, w * 0.85);
  topGlow.addColorStop(0, rgba(accentHex, 0.11));
  topGlow.addColorStop(1, rgba(accentHex, 0));
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, w, h * 0.45);

  ctx.restore();
}

/**
 * Deterministic luminous bokeh / gold dust particles for a luxury beauty sheen.
 */
function drawLuxuryShimmer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  accentHex: string
) {
  ctx.save();
  const count = 16;
  for (let i = 0; i < count; i++) {
    const seed = (i + 1) * 1.6180339;
    const baseX = ((seed * 37.3) % 1) * w;
    const baseY = ((seed * 19.7) % 1) * h;
    const speedY = 18 + (i % 5) * 9;
    const driftX = Math.sin(timeSec * (0.6 + (i % 4) * 0.25) + seed * 10) * (w * 0.03);
    const x = (baseX + driftX + w) % w;
    const y = (baseY - timeSec * speedY + h * 10) % h;
    const pulse = 0.22 + 0.32 * (0.5 + 0.5 * Math.sin(timeSec * 2.1 + i * 1.9));
    const radius = (w / 1080) * (4 + (i % 4) * 3.8);

    const g = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.4);
    g.addColorStop(0, rgba("#ffffff", pulse * 0.9));
    g.addColorStop(0.45, rgba(accentHex, pulse * 0.55));
    g.addColorStop(1, rgba(accentHex, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  y: number,
  letterSpacing: number,
  align: "left" | "center" | "right" = "center"
) {
  if (!text) return;
  if (letterSpacing <= 0.1) {
    ctx.textAlign = align;
    ctx.fillText(text, anchorX, y);
    return;
  }
  const chars = Array.from(text);
  let totalW = 0;
  for (let i = 0; i < chars.length; i++) {
    totalW += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) totalW += letterSpacing;
  }
  let cursor =
    align === "left"
      ? anchorX
      : align === "right"
        ? anchorX - totalW
        : anchorX - totalW / 2;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += ctx.measureText(chars[i]).width + letterSpacing;
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i).join(" ");
        lines.push(rest);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function drawEditorialFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  accentHex: string,
  isRose: boolean
) {
  const s = w / 1080;
  const inset = 42 * s;
  ctx.save();
  ctx.strokeStyle = rgba(accentHex, isRose ? 0.55 : 0.42);
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);

  if (isRose) {
    const inner = inset + 12 * s;
    ctx.strokeStyle = rgba(accentHex, 0.24);
    ctx.lineWidth = Math.max(1, 1.2 * s);
    ctx.strokeRect(inner, inner, w - inner * 2, h - inner * 2);
  } else {
    // Luxury corner ticks
    const corner = 26 * s;
    ctx.strokeStyle = rgba(accentHex, 0.9);
    ctx.lineWidth = Math.max(2, 3.5 * s);
    const pts: [number, number, number, number][] = [
      [inset, inset, 1, 1],
      [w - inset, inset, -1, 1],
      [inset, h - inset, 1, -1],
      [w - inset, h - inset, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of pts) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * corner, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * corner);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function computeLogoRect(
  pos: StudioProject["branding"]["logoPosition"],
  logoW: number,
  logoH: number,
  w: number,
  h: number,
  scale = 1,
  isOutro = false
): { x: number; y: number; drawW: number; drawH: number } | null {
  if (pos === "hidden" || logoW <= 0 || logoH <= 0) return null;
  if (pos === "endcard" && !isOutro) return null;

  const s = w / 1080;
  const isCorner =
    pos === "top-left" ||
    pos === "top-right" ||
    pos === "bottom-left" ||
    pos === "bottom-right";

  // Keep corner logos small and tidy (~136px on 1080w) so they never crowd faces or top bars.
  const maxW = (isOutro ? 280 : pos === "watermark" ? 124 : isCorner ? 136 : 180) * s * scale;
  const maxH = (isOutro ? 200 : pos === "watermark" ? 124 : isCorner ? 136 : 112) * s * scale;

  const ratio = Math.min(maxW / logoW, maxH / logoH);
  const drawW = logoW * ratio;
  const drawH = logoH * ratio;

  // Respect safe areas & editorial borders; clear social top/bottom UI chrome and captions.
  const marginX = 60 * s;
  const topSafeY = 96 * s;
  const bottomSafeY = 128 * s;

  let x = (w - drawW) / 2;
  let y = topSafeY;

  if (isOutro) {
    x = (w - drawW) / 2;
    y = h * 0.34 - drawH / 2;
  } else if (pos === "bottom") {
    x = (w - drawW) / 2;
    y = h - drawH - bottomSafeY;
  } else if (pos === "top-left") {
    x = marginX;
    y = topSafeY;
  } else if (pos === "top-right") {
    x = w - drawW - marginX;
    y = topSafeY;
  } else if (pos === "bottom-left") {
    x = marginX;
    y = h - drawH - bottomSafeY;
  } else if (pos === "bottom-right") {
    x = w - drawW - marginX;
    y = h - drawH - bottomSafeY;
  } else if (pos === "watermark") {
    x = w - drawW - marginX;
    y = topSafeY;
  }

  return { x, y, drawW, drawH };
}

function drawLogo(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  project: StudioProject,
  w: number,
  h: number,
  isOutro: boolean
) {
  if (!logoImg || !logoImg.complete || logoImg.naturalWidth === 0) return;
  const pos = project.branding.logoPosition;
  const rect = computeLogoRect(
    pos,
    logoImg.naturalWidth,
    logoImg.naturalHeight,
    w,
    h,
    project.branding.logoScale || 1,
    isOutro
  );
  if (!rect) return;

  const s = w / 1080;
  const alpha = isOutro
    ? 0.98
    : pos === "watermark"
      ? Math.min(0.65, project.branding.logoOpacity)
      : project.branding.logoOpacity;
  const isOpaqueBadge = (project.logo?.mimeType ?? "image/jpeg") !== "image/png";
  const radius = Math.min(rect.drawW, rect.drawH) * 0.22;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (isOpaqueBadge) {
    // Soft elevation shadow behind the rounded badge silhouette
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.42)";
    ctx.shadowBlur = 18 * s;
    ctx.shadowOffsetY = 4 * s;
    drawRoundedRect(ctx, rect.x, rect.y, rect.drawW, rect.drawH, radius);
    ctx.fillStyle = "rgba(0,0,0,0.92)";
    ctx.fill();
    ctx.restore();

    // Clipped rounded-square logo
    ctx.save();
    drawRoundedRect(ctx, rect.x, rect.y, rect.drawW, rect.drawH, radius);
    ctx.clip();
    ctx.drawImage(logoImg, rect.x, rect.y, rect.drawW, rect.drawH);
    ctx.restore();

    // Crisp subtle hairline border so dark-backed logos read cleanly on dark & light scenes
    drawRoundedRect(ctx, rect.x, rect.y, rect.drawW, rect.drawH, radius);
    ctx.strokeStyle = "rgba(229,193,123,0.42)";
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.stroke();
  } else {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 16 * s;
    ctx.drawImage(logoImg, rect.x, rect.y, rect.drawW, rect.drawH);
  }

  ctx.restore();
}

function drawLabelPill(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  w: number,
  accentHex: string,
  textHex: string,
  bodyFont: string,
  alpha = 1
) {
  if (!label.trim()) return;
  const s = w / 1080;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${Math.round(28 * s)}px ${bodyFont}`;
  const text = label.trim().toUpperCase();
  const textW = ctx.measureText(text).width + text.length * 4 * s;
  const padX = 28 * s;
  const pillW = textW + padX * 2;
  const pillH = 58 * s;

  drawRoundedRect(ctx, x - pillW / 2, y - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fillStyle = "rgba(8, 11, 18, 0.72)";
  ctx.fill();
  ctx.strokeStyle = rgba(accentHex, 0.75);
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.stroke();

  ctx.fillStyle = textHex;
  ctx.textBaseline = "middle";
  drawSpacedText(ctx, text, x, y + 1 * s, 4 * s);
  ctx.restore();
}

export function computeBrandCardAnchor(
  position: BrandCardPosition | undefined,
  customX: number | undefined,
  customY: number | undefined,
  logoPos: LogoPosition,
  hasLogo: boolean,
  w: number,
  h: number,
  blockW: number,
  blockH: number
): {
  anchorX: number;
  topY: number;
  align: "left" | "center" | "right";
  scrimZone: "top" | "middle" | "bottom";
} {
  const pos: BrandCardPosition = position ?? "bottom";
  const s = w / 1080;
  const marginX = 72 * s;
  const activeLogo = hasLogo && logoPos !== "hidden" && logoPos !== "endcard";

  let topSafe = 112 * s;
  let bottomSafe = 128 * s;

  if (activeLogo) {
    if (pos === "top" && (logoPos === "top" || logoPos === "top-left" || logoPos === "top-right")) {
      topSafe = 248 * s;
    } else if (pos === "top-left" && (logoPos === "top-left" || logoPos === "top")) {
      topSafe = 236 * s;
    } else if (
      pos === "top-right" &&
      (logoPos === "top-right" || logoPos === "top" || logoPos === "watermark")
    ) {
      topSafe = 236 * s;
    } else if (
      pos === "bottom" &&
      (logoPos === "bottom" || logoPos === "bottom-left" || logoPos === "bottom-right")
    ) {
      bottomSafe = 246 * s;
    } else if (pos === "bottom-left" && (logoPos === "bottom-left" || logoPos === "bottom")) {
      bottomSafe = 246 * s;
    } else if (pos === "bottom-right" && (logoPos === "bottom-right" || logoPos === "bottom")) {
      bottomSafe = 246 * s;
    }
  }

  let align: "left" | "center" | "right" = "center";
  let anchorX = w / 2;
  let topY = h - bottomSafe - blockH;
  let scrimZone: "top" | "middle" | "bottom" = "bottom";

  if (pos === "top") {
    topY = topSafe;
    scrimZone = "top";
  } else if (pos === "middle") {
    topY = (h - blockH) / 2;
    scrimZone = "middle";
  } else if (pos === "bottom") {
    topY = h - bottomSafe - blockH;
    scrimZone = "bottom";
  } else if (pos === "top-left") {
    align = "left";
    anchorX = marginX;
    topY = topSafe;
    scrimZone = "top";
  } else if (pos === "top-right") {
    align = "right";
    anchorX = w - marginX;
    topY = topSafe;
    scrimZone = "top";
  } else if (pos === "bottom-left") {
    align = "left";
    anchorX = marginX;
    topY = h - bottomSafe - blockH;
    scrimZone = "bottom";
  } else if (pos === "bottom-right") {
    align = "right";
    anchorX = w - marginX;
    topY = h - bottomSafe - blockH;
    scrimZone = "bottom";
  } else if (pos === "custom") {
    const nx = Math.max(0.08, Math.min(0.92, customX ?? 0.5));
    const ny = Math.max(0.08, Math.min(0.92, customY ?? 0.8));
    const halfW = Math.min(blockW / 2, w / 2 - 48 * s);
    anchorX = Math.max(48 * s + halfW, Math.min(w - 48 * s - halfW, nx * w));
    const rawTop = ny * h - blockH / 2;
    topY = Math.max(88 * s, Math.min(h - 88 * s - blockH, rawTop));
    scrimZone = ny < 0.34 ? "top" : ny > 0.66 ? "bottom" : "middle";
  }

  topY = Math.max(76 * s, Math.min(h - 76 * s - blockH, topY));
  return { anchorX, topY, align, scrimZone };
}

function drawTypographyOverlay(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  w: number,
  h: number,
  timeSec: number,
  totalSec: number,
  hasLogo: boolean
) {
  const s = w / 1080;
  const fonts = getFonts(project.branding.fontStyle);
  const { eyebrow, headline, subheadline, priceBadge, ctaText } = project.text;
  const { accentColor, textColor, backgroundColor, handle } = project.branding;

  const hasAnyText = Boolean(
    eyebrow.trim() || headline.trim() || subheadline.trim() || priceBadge.trim() || ctaText.trim()
  );
  if (!hasAnyText) return;

  const enterP = easeOutQuint(Math.min(1, timeSec / 1.1));
  const lift = (1 - enterP) * 34 * s;
  const cardPos: BrandCardPosition = project.branding.brandCardPosition ?? "bottom";
  const isCornerPos =
    cardPos === "top-left" ||
    cardPos === "top-right" ||
    cardPos === "bottom-left" ||
    cardPos === "bottom-right";

  const isServiceCard = project.templateId === "service-spotlight";
  const isMontage = project.templateId === "champagne-montage";

  const drawScrim = (zone: "top" | "middle" | "bottom", centerY: number, bandH: number) => {
    if (zone === "top") {
      const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.46);
      scrim.addColorStop(0, rgba(backgroundColor, 0.86));
      scrim.addColorStop(0.55, rgba(backgroundColor, 0.48));
      scrim.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h * 0.46);
    } else if (zone === "middle") {
      const top = Math.max(0, centerY - bandH * 0.85);
      const bot = Math.min(h, centerY + bandH * 0.85);
      const scrim = ctx.createLinearGradient(0, top, 0, bot);
      scrim.addColorStop(0, "rgba(0,0,0,0)");
      scrim.addColorStop(0.5, rgba(backgroundColor, 0.62));
      scrim.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = scrim;
      ctx.fillRect(0, top, w, bot - top);
    } else {
      const scrim = ctx.createLinearGradient(0, h * 0.52, 0, h);
      scrim.addColorStop(0, "rgba(0,0,0,0)");
      scrim.addColorStop(0.55, rgba(backgroundColor, 0.56));
      scrim.addColorStop(1, rgba(backgroundColor, 0.88));
      ctx.fillStyle = scrim;
      ctx.fillRect(0, h * 0.52, w, h * 0.48);
    }
  };

  if (isServiceCard) {
    const cardW = isCornerPos ? Math.min(w - 144 * s, w * 0.72) : w - 128 * s;
    const cardH = (priceBadge.trim() ? 450 : 370) * s;
    const placement = computeBrandCardAnchor(
      cardPos,
      project.branding.brandCardX,
      project.branding.brandCardY,
      project.branding.logoPosition,
      hasLogo,
      w,
      h,
      cardW,
      cardH
    );

    const cardX =
      placement.align === "left"
        ? placement.anchorX
        : placement.align === "right"
          ? placement.anchorX - cardW
          : placement.anchorX - cardW / 2;
    const cardY = placement.topY + (placement.scrimZone === "top" ? -lift : lift);
    const cardCenterX = cardX + cardW / 2;

    drawScrim(placement.scrimZone, cardY + cardH / 2, cardH);

    ctx.save();
    ctx.globalAlpha = enterP;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32 * s);
    ctx.fillStyle = rgba(backgroundColor, 0.78);
    ctx.fill();
    ctx.strokeStyle = rgba(accentColor, 0.55);
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.stroke();

    let cy = cardY + 62 * s;
    if (eyebrow.trim()) {
      ctx.font = `500 ${Math.round(25 * s)}px ${fonts.body}`;
      ctx.fillStyle = accentColor;
      ctx.textBaseline = "middle";
      drawSpacedText(ctx, eyebrow.trim().toUpperCase(), cardCenterX, cy, 6 * s, "center");
      cy += 58 * s;
    }

    if (headline.trim()) {
      ctx.font = `600 ${Math.round(64 * s)}px ${fonts.display}`;
      ctx.fillStyle = textColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = wrapText(ctx, headline, cardW - 76 * s, 2);
      for (const line of lines) {
        ctx.fillText(line, cardCenterX, cy);
        cy += 70 * s;
      }
    }

    if (subheadline.trim()) {
      ctx.font = `400 ${Math.round(30 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.82);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = wrapText(ctx, subheadline, cardW - 88 * s, 2);
      for (const line of lines) {
        ctx.fillText(line, cardCenterX, cy);
        cy += 42 * s;
      }
    }

    if (priceBadge.trim()) {
      cy += 18 * s;
      ctx.font = `600 ${Math.round(36 * s)}px ${fonts.body}`;
      const badgeText = priceBadge.trim();
      const bw = ctx.measureText(badgeText).width + 68 * s;
      const bh = 68 * s;
      drawRoundedRect(ctx, cardCenterX - bw / 2, cy - bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.fillStyle = backgroundColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeText, cardCenterX, cy + 2 * s);
      cy += 64 * s;
    }

    const footerLine = ctaText.trim() || handle.trim();
    if (footerLine) {
      ctx.font = `500 ${Math.round(24 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.72);
      ctx.textBaseline = "middle";
      drawSpacedText(
        ctx,
        footerLine.toUpperCase(),
        cardCenterX,
        cardY + cardH - 42 * s,
        3.5 * s,
        "center"
      );
    }
  } else {
    // Editorial typography layout — measure block height first so it can live at any position
    const maxTextW = isCornerPos ? w * 0.68 : w - 144 * s;
    const headlineSize = isCornerPos ? 64 : isMontage ? 78 : 88;
    const subSize = isCornerPos ? 28 : 32;
    const footer = ctaText.trim() || handle.trim();

    ctx.font = `600 ${Math.round(headlineSize * s)}px ${fonts.display}`;
    const headLines = headline.trim() ? wrapText(ctx, headline, maxTextW, 3) : [];
    ctx.font = `400 ${Math.round(subSize * s)}px ${fonts.body}`;
    const subLines = subheadline.trim() ? wrapText(ctx, subheadline, maxTextW, 2) : [];

    let blockH = 0;
    if (eyebrow.trim()) blockH += 44 * s;
    if (headLines.length > 0) blockH += headLines.length * (headlineSize + 8) * s + 36 * s;
    if (subLines.length > 0) blockH += subLines.length * (subSize + 12) * s + 14 * s;
    if (priceBadge.trim()) blockH += 72 * s;
    if (footer) blockH += 44 * s;
    blockH = Math.max(80 * s, blockH);

    const placement = computeBrandCardAnchor(
      cardPos,
      project.branding.brandCardX,
      project.branding.brandCardY,
      project.branding.logoPosition,
      hasLogo,
      w,
      h,
      maxTextW,
      blockH
    );

    const yOffset = placement.scrimZone === "top" ? -lift : lift;
    const startY = placement.topY + yOffset;

    drawScrim(placement.scrimZone, startY + blockH / 2, blockH);

    ctx.save();
    ctx.globalAlpha = enterP;

    let cursorY = startY;
    const ax = placement.anchorX;
    const align = placement.align;

    // Eyebrow
    if (eyebrow.trim()) {
      ctx.font = `500 ${Math.round(25 * s)}px ${fonts.body}`;
      ctx.fillStyle = accentColor;
      ctx.textBaseline = "middle";
      drawSpacedText(ctx, eyebrow.trim().toUpperCase(), ax, cursorY + 14 * s, 7 * s, align);
      cursorY += 44 * s;
    }

    // Headline
    if (headLines.length > 0) {
      ctx.font = `600 ${Math.round(headlineSize * s)}px ${fonts.display}`;
      ctx.fillStyle = textColor;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 18 * s;
      for (const line of headLines) {
        ctx.fillText(line, ax, cursorY + (headlineSize * s) / 2);
        cursorY += (headlineSize + 8) * s;
      }
      ctx.shadowBlur = 0;

      // Gold hairline divider
      const ruleW = 96 * s * enterP;
      const ruleStartX =
        align === "left" ? ax : align === "right" ? ax - ruleW : ax - ruleW / 2;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(2, 2.5 * s);
      ctx.beginPath();
      ctx.moveTo(ruleStartX, cursorY + 10 * s);
      ctx.lineTo(ruleStartX + ruleW, cursorY + 10 * s);
      ctx.stroke();
      cursorY += 36 * s;
    }

    // Subheadline
    if (subLines.length > 0) {
      ctx.font = `400 ${Math.round(subSize * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.88);
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      for (const line of subLines) {
        ctx.fillText(line, ax, cursorY + (subSize * s) / 2);
        cursorY += (subSize + 12) * s;
      }
      cursorY += 14 * s;
    }

    // Price / offer pill
    if (priceBadge.trim()) {
      ctx.font = `600 ${Math.round(32 * s)}px ${fonts.body}`;
      const badge = priceBadge.trim();
      const bw = ctx.measureText(badge).width + 58 * s;
      const bh = 60 * s;
      const bx = align === "left" ? ax : align === "right" ? ax - bw : ax - bw / 2;
      const by = cursorY + bh / 2;
      drawRoundedRect(ctx, bx, by - bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = rgba(backgroundColor, 0.72);
      ctx.fill();
      ctx.strokeStyle = rgba(accentColor, 0.9);
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badge, bx + bw / 2, by + 1 * s);
      cursorY += 72 * s;
    }

    // Footer CTA / handle
    if (footer) {
      ctx.font = `500 ${Math.round(25 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.82);
      ctx.textBaseline = "middle";
      drawSpacedText(ctx, footer.toUpperCase(), ax, cursorY + 16 * s, 4 * s, align);
    }
  }

  // Montage bottom progress hairline
  if (isMontage && totalSec > 0) {
    const pct = Math.max(0, Math.min(1, timeSec / totalSec));
    ctx.fillStyle = rgba(textColor, 0.2);
    ctx.fillRect(64 * s, h - 42 * s, w - 128 * s, 4 * s);
    ctx.fillStyle = accentColor;
    ctx.fillRect(64 * s, h - 42 * s, (w - 128 * s) * pct, 4 * s);
  }

  ctx.restore();
}

function drawOutroCard(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  media: LoadedMediaMap,
  w: number,
  h: number,
  localProgress: number
) {
  const s = w / 1080;
  const p = easeOutQuint(Math.min(1, localProgress * 1.9));
  const { backgroundColor, accentColor, textColor, brandName, handle, bookingUrl, fontStyle } =
    project.branding;
  const fonts = getFonts(fontStyle);

  // Rich luxury gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, backgroundColor);
  bg.addColorStop(0.5, rgba(accentColor, 0.14));
  bg.addColorStop(1, backgroundColor);
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.44, 0, w * 0.5, h * 0.44, w * 0.72);
  glow.addColorStop(0, rgba(accentColor, 0.22 * p));
  glow.addColorStop(1, rgba(accentColor, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  if (project.branding.showFrameBorder) {
    drawEditorialFrame(ctx, w, h, accentColor, project.templateId === "rose-glow");
  }

  ctx.save();
  ctx.globalAlpha = p;

  const hasLogo = Boolean(media.logo && project.branding.logoPosition !== "hidden");
  const showQr =
    project.branding.showOutroQr !== false && Boolean((bookingUrl || "").trim());
  const isLandscape = w > h * 1.15;
  const qrUrl = showQr ? normalizeBookingUrlForQr(bookingUrl) : "";
  const qrLabel = (project.branding.outroQrLabel || "Scan to book online").trim();

  if (showQr && isLandscape) {
    // Landscape (16:9): Brand identity left, scannable QR card right
    const leftX = w * 0.34;
    const rightX = w * 0.74;
    const lift = (1 - p) * 20 * s;

    if (hasLogo && media.logo) {
      const box = Math.round(112 * s);
      const ratio = media.logo.naturalWidth / Math.max(1, media.logo.naturalHeight);
      const lw = ratio >= 1 ? box : box * ratio;
      const lh = ratio >= 1 ? box / ratio : box;
      const lx = leftX - lw / 2;
      const ly = h * 0.28 - lh / 2 + lift;
      ctx.save();
      drawRoundedRect(ctx, lx, ly, lw, lh, Math.min(lw, lh) * 0.2);
      ctx.clip();
      ctx.drawImage(media.logo, lx, ly, lw, lh);
      ctx.restore();
    }

    const titleY = h * 0.49 + lift;
    ctx.font = `600 ${Math.round(52 * s)}px ${fonts.display}`;
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(brandName || "Be Beauty Bar", leftX, titleY);

    const lineW = 100 * s * p;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(leftX - lineW / 2, titleY + 40 * s);
    ctx.lineTo(leftX + lineW / 2, titleY + 40 * s);
    ctx.stroke();

    const ctaLine = project.text.ctaText.trim() || `BOOK ONLINE · ${bookingUrl.toUpperCase()}`;
    ctx.font = `500 ${Math.round(21 * s)}px ${fonts.body}`;
    ctx.fillStyle = rgba(textColor, 0.9);
    drawSpacedText(ctx, ctaLine.toUpperCase(), leftX, titleY + 86 * s, 2.5 * s);

    if (handle.trim()) {
      ctx.font = `400 ${Math.round(20 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(accentColor, 0.92);
      ctx.fillText(handle.trim(), leftX, titleY + 128 * s);
    }

    const qrSize = Math.round(Math.min(h * 0.46, w * 0.22));
    const qrX = rightX - qrSize / 2;
    const qrY = h * 0.46 - qrSize / 2 + lift;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 24 * s;
    drawQrCodeOnCanvas(ctx, qrUrl, qrX, qrY, qrSize, {
      fgColor: "#0b1220",
      bgColor: "#ffffff",
      borderRadius: Math.round(qrSize * 0.08),
    });
    ctx.restore();
    drawRoundedRect(ctx, qrX - 3 * s, qrY - 3 * s, qrSize + 6 * s, qrSize + 6 * s, Math.round(qrSize * 0.09));
    ctx.strokeStyle = rgba(accentColor, 0.72);
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.stroke();

    ctx.font = `600 ${Math.round(18 * s)}px ${fonts.body}`;
    ctx.fillStyle = rgba(accentColor, 0.95);
    ctx.textAlign = "center";
    ctx.fillText(qrLabel.toUpperCase(), rightX, qrY + qrSize + 30 * s);
  } else if (showQr) {
    // Portrait / Square (9:16, 4:5, 1:1): Balanced stacked luxury card + scannable QR code
    const isCompactH = h < w * 1.15;
    const lift = (1 - p) * 24 * s;

    if (hasLogo && media.logo) {
      const maxDim = Math.round((isCompactH ? 132 : 168) * s);
      const ratio = media.logo.naturalWidth / Math.max(1, media.logo.naturalHeight);
      const lw = ratio >= 1 ? maxDim : maxDim * ratio;
      const lh = ratio >= 1 ? maxDim / ratio : maxDim;
      const lx = w / 2 - lw / 2;
      const ly = h * (isCompactH ? 0.14 : 0.21) - lh / 2 + lift;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.4)";
      ctx.shadowBlur = 18 * s;
      drawRoundedRect(ctx, lx, ly, lw, lh, Math.min(lw, lh) * 0.22);
      ctx.clip();
      ctx.drawImage(media.logo, lx, ly, lw, lh);
      ctx.restore();
      drawRoundedRect(ctx, lx, ly, lw, lh, Math.min(lw, lh) * 0.22);
      ctx.strokeStyle = rgba(accentColor, 0.45);
      ctx.lineWidth = Math.max(1.2, 2 * s);
      ctx.stroke();
    } else {
      const initials =
        brandName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() ?? "")
          .join("") || "BB";
      const crestY = h * (isCompactH ? 0.16 : 0.22) + lift;
      const r = (isCompactH ? 54 : 68) * s;
      ctx.strokeStyle = rgba(accentColor, 0.85);
      ctx.lineWidth = Math.max(2, 3 * s);
      ctx.beginPath();
      ctx.arc(w / 2, crestY, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `600 ${Math.round((isCompactH ? 42 : 52) * s)}px ${fonts.display}`;
      ctx.fillStyle = accentColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(initials, w / 2, crestY + 3 * s);
    }

    const titleY = h * (isCompactH ? 0.31 : 0.36) + lift;
    ctx.font = `600 ${Math.round((isCompactH ? 58 : 70) * s)}px ${fonts.display}`;
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(brandName || "Be Beauty Bar", w / 2, titleY);

    const lineW = 132 * s * p;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2, 2.5 * s);
    ctx.beginPath();
    ctx.moveTo(w / 2 - lineW / 2, titleY + (isCompactH ? 42 : 52) * s);
    ctx.lineTo(w / 2 + lineW / 2, titleY + (isCompactH ? 42 : 52) * s);
    ctx.stroke();

    const hasPrice = Boolean(project.text.priceBadge.trim());
    if (hasPrice) {
      ctx.font = `600 ${Math.round((isCompactH ? 26 : 30) * s)}px ${fonts.body}`;
      ctx.fillStyle = accentColor;
      ctx.fillText(project.text.priceBadge.trim(), w / 2, titleY + (isCompactH ? 76 : 94) * s);
    }

    const qrSize = Math.round(Math.min(w * (isCompactH ? 0.32 : 0.36), h * (isCompactH ? 0.30 : 0.21)));
    const qrX = Math.round(w / 2 - qrSize / 2);
    const qrY = Math.round(
      titleY + (isCompactH ? (hasPrice ? 104 : 74) : hasPrice ? 136 : 96) * s
    );

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
    ctx.shadowBlur = 28 * s;
    ctx.shadowOffsetY = 8 * s;
    drawQrCodeOnCanvas(ctx, qrUrl, qrX, qrY, qrSize, {
      fgColor: "#0b1220",
      bgColor: "#ffffff",
      borderRadius: Math.round(qrSize * 0.08),
    });
    ctx.restore();

    drawRoundedRect(
      ctx,
      qrX - 4 * s,
      qrY - 4 * s,
      qrSize + 8 * s,
      qrSize + 8 * s,
      Math.round(qrSize * 0.09)
    );
    ctx.strokeStyle = rgba(accentColor, 0.72);
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.stroke();

    const afterQrY = qrY + qrSize + (isCompactH ? 34 : 46) * s;
    ctx.font = `600 ${Math.round((isCompactH ? 22 : 25) * s)}px ${fonts.body}`;
    ctx.fillStyle = rgba(accentColor, 0.95);
    drawSpacedText(ctx, qrLabel.toUpperCase(), w / 2, afterQrY, 3 * s);

    const urlDisplay = (bookingUrl || "bbbar.co.uk").trim().replace(/^https?:\/\//i, "").toUpperCase();
    ctx.font = `500 ${Math.round((isCompactH ? 22 : 26) * s)}px ${fonts.body}`;
    ctx.fillStyle = rgba(textColor, 0.9);
    drawSpacedText(ctx, urlDisplay, w / 2, afterQrY + (isCompactH ? 34 : 42) * s, 3.2 * s);

    if (handle.trim()) {
      ctx.font = `400 ${Math.round((isCompactH ? 21 : 25) * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.72);
      ctx.textAlign = "center";
      ctx.fillText(handle.trim(), w / 2, afterQrY + (isCompactH ? 66 : 84) * s);
    }
  } else {
    // Classic Outro Card without QR
    if (hasLogo) {
      drawLogo(ctx, media.logo, project, w, h, true);
    } else {
      const initials =
        brandName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() ?? "")
          .join("") || "BB";
      const crestY = h * 0.36;
      const r = 82 * s;
      ctx.strokeStyle = rgba(accentColor, 0.85);
      ctx.lineWidth = Math.max(2, 3 * s);
      ctx.beginPath();
      ctx.arc(w / 2, crestY, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = `600 ${Math.round(64 * s)}px ${fonts.display}`;
      ctx.fillStyle = accentColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(initials, w / 2, crestY + 4 * s);
    }

    const lift = (1 - p) * 26 * s;
    const titleY = h * 0.52 + lift;
    ctx.font = `600 ${Math.round(78 * s)}px ${fonts.display}`;
    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(brandName || "Be Beauty Bar", w / 2, titleY);

    const lineW = 140 * s * p;
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = Math.max(2, 2.5 * s);
    ctx.beginPath();
    ctx.moveTo(w / 2 - lineW / 2, titleY + 62 * s);
    ctx.lineTo(w / 2 + lineW / 2, titleY + 62 * s);
    ctx.stroke();

    if (project.text.priceBadge.trim()) {
      ctx.font = `500 ${Math.round(32 * s)}px ${fonts.body}`;
      ctx.fillStyle = accentColor;
      ctx.textAlign = "center";
      ctx.fillText(project.text.priceBadge.trim(), w / 2, titleY + 118 * s);
    }

    const ctaLine = project.text.ctaText.trim() || `BOOK ONLINE · ${bookingUrl.toUpperCase()}`;
    ctx.font = `500 ${Math.round(28 * s)}px ${fonts.body}`;
    ctx.fillStyle = rgba(textColor, 0.9);
    drawSpacedText(
      ctx,
      ctaLine.toUpperCase(),
      w / 2,
      titleY + (project.text.priceBadge.trim() ? 180 : 134) * s,
      4 * s
    );

    if (handle.trim()) {
      ctx.font = `400 ${Math.round(28 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(accentColor, 0.9);
      ctx.textAlign = "center";
      ctx.fillText(handle.trim(), w / 2, titleY + (project.text.priceBadge.trim() ? 236 : 194) * s);
    }
  }

  ctx.restore();
}

function drawBeforeAfterSegment(
  ctx: CanvasRenderingContext2D,
  seg: Extract<TimelineSegment, { kind: "before-after" }>,
  project: StudioProject,
  media: LoadedMediaMap,
  w: number,
  h: number,
  localTime: number
) {
  const s = w / 1080;
  const p = Math.max(0, Math.min(1, localTime / Math.max(0.01, seg.durationSec)));
  const beforeClip = project.clips[seg.beforeIndex];
  const afterClip = project.clips[seg.afterIndex];
  const beforeEl = beforeClip ? media.clips.get(beforeClip.id) : undefined;
  const afterEl = afterClip ? media.clips.get(afterClip.id) : undefined;
  const beforeSrc = beforeEl ? getSourceDims(beforeEl) : null;
  const afterSrc = afterEl ? getSourceDims(afterEl) : null;
  const fonts = getFonts(project.branding.fontStyle);
  const { accentColor, textColor, backgroundColor } = project.branding;

  if (seg.mode === "split") {
    const midY = Math.round(h / 2);
    // Top half: BEFORE
    if (beforeSrc) {
      drawClipMedia(
        ctx,
        beforeSrc,
        0,
        0,
        w,
        midY,
        p,
        "zoom-in",
        project.motionIntensity,
        1,
        beforeClip?.focalX ?? 0.5,
        beforeClip?.focalY ?? 0.5
      );
    } else {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, w, midY);
    }

    // Bottom half: AFTER (slides smoothly in at start)
    const revealP = easeOutQuint(Math.min(1, p / 0.28));
    if (afterSrc) {
      ctx.save();
      ctx.globalAlpha = revealP;
      drawClipMedia(
        ctx,
        afterSrc,
        0,
        midY,
        w,
        h - midY,
        p,
        "zoom-out",
        project.motionIntensity,
        1,
        afterClip?.focalX ?? 0.5,
        afterClip?.focalY ?? 0.5
      );
      ctx.restore();
    } else {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, midY, w, h - midY);
    }

    // Glowing horizontal champagne divider
    ctx.save();
    const divW = w * easeOutQuint(Math.min(1, p / 0.32));
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 18 * s;
    ctx.fillStyle = accentColor;
    ctx.fillRect((w - divW) / 2, midY - 3 * s, divW, 6 * s);
    ctx.restore();

    drawLabelPill(
      ctx,
      project.text.beforeLabel || "BEFORE",
      w * 0.5,
      150 * s,
      w,
      accentColor,
      textColor,
      fonts.body,
      0.95
    );
    drawLabelPill(
      ctx,
      project.text.afterLabel || "AFTER",
      w * 0.5,
      midY + 86 * s,
      w,
      accentColor,
      textColor,
      fonts.body,
      revealP
    );
    return;
  }

  // Curtain reveal mode: hold BEFORE (0..0.28), sweep gold curtain (0.28..0.68), showcase AFTER (0.68..1)
  if (beforeSrc) {
    drawClipMedia(
      ctx,
      beforeSrc,
      0,
      0,
      w,
      h,
      p,
      "zoom-in",
      project.motionIntensity,
      1,
      beforeClip?.focalX ?? 0.5,
      beforeClip?.focalY ?? 0.5
    );
  }

  const sweepRaw = (p - 0.26) / 0.4;
  const sweep = easeInOutCubic(Math.max(0, Math.min(1, sweepRaw)));
  const splitX = w * sweep;

  if (afterSrc && sweep > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    drawClipMedia(
      ctx,
      afterSrc,
      0,
      0,
      w,
      h,
      p,
      "zoom-out",
      project.motionIntensity,
      1,
      afterClip?.focalX ?? 0.5,
      afterClip?.focalY ?? 0.5
    );
    ctx.restore();
  }

  // Luminous golden curtain edge while sweeping
  if (sweep > 0.005 && sweep < 0.995) {
    ctx.save();
    const beam = ctx.createLinearGradient(splitX - 36 * s, 0, splitX + 36 * s, 0);
    beam.addColorStop(0, rgba(accentColor, 0));
    beam.addColorStop(0.5, rgba(accentColor, 0.85));
    beam.addColorStop(1, rgba(accentColor, 0));
    ctx.fillStyle = beam;
    ctx.fillRect(splitX - 36 * s, 0, 72 * s, h);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(splitX - 2.5 * s, 0, 5 * s, h);
    ctx.restore();
  }

  // Editorial BEFORE / AFTER pills
  const beforeAlpha = sweep < 0.55 ? 1 - Math.max(0, (sweep - 0.35) / 0.2) : 0;
  const afterAlpha = sweep > 0.45 ? Math.min(1, (sweep - 0.45) / 0.25) : 0;
  if (beforeAlpha > 0.02) {
    drawLabelPill(
      ctx,
      project.text.beforeLabel || "BEFORE",
      w * 0.5,
      230 * s,
      w,
      accentColor,
      textColor,
      fonts.body,
      beforeAlpha
    );
  }
  if (afterAlpha > 0.02) {
    drawLabelPill(
      ctx,
      project.text.afterLabel || "AFTER",
      w * 0.5,
      230 * s,
      w,
      accentColor,
      textColor,
      fonts.body,
      afterAlpha
    );
  }
}

function drawPlaceholderSlotFrame(
  ctx: CanvasRenderingContext2D,
  clip: StudioProject["clips"][number],
  slotIndex: number,
  totalSlots: number,
  durationSec: number,
  project: StudioProject,
  w: number,
  h: number,
  localTime: number
) {
  const s = w / 1080;
  const { backgroundColor, accentColor, textColor, fontStyle } = project.branding;
  const fonts = getFonts(fontStyle);

  // Rich template-themed backdrop
  ctx.save();
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, Math.max(w, h) * 0.72);
  grad.addColorStop(0, rgba(accentColor, 0.24));
  grad.addColorStop(0.55, rgba(accentColor, 0.08));
  grad.addColorStop(1, rgba(backgroundColor, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle dashed placeholder frame
  const padX = 96 * s;
  const padY = Math.min(200 * s, h * 0.14);
  const boxW = w - padX * 2;
  const boxH = h - padY * 2;
  ctx.save();
  ctx.setLineDash([16 * s, 12 * s]);
  ctx.strokeStyle = rgba(accentColor, 0.48);
  ctx.lineWidth = Math.max(2, 3 * s);
  drawRoundedRect(ctx, padX, padY, boxW, boxH, 36 * s);
  ctx.stroke();
  ctx.restore();

  // Gentle pulse on the + badge
  const pulse = 1 + Math.sin(localTime * 3.5) * 0.04;
  const cx = w / 2;
  const cy = h * 0.43;
  const r = 64 * s * pulse;

  ctx.fillStyle = rgba(accentColor, 0.18);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(accentColor, 0.85);
  ctx.lineWidth = Math.max(2, 3 * s);
  ctx.stroke();

  // Plus symbol
  const arm = 24 * s;
  ctx.strokeStyle = textColor;
  ctx.lineWidth = Math.max(3, 5 * s);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - arm, cy);
  ctx.lineTo(cx + arm, cy);
  ctx.moveTo(cx, cy - arm);
  ctx.lineTo(cx, cy + arm);
  ctx.stroke();

  // Slot index badge
  const pillText = `SLOT ${slotIndex + 1} OF ${Math.max(1, totalSlots)} · ${durationSec.toFixed(1)}S`;
  ctx.font = `600 ${Math.round(24 * s)}px ${fonts.body}`;
  const pillW = ctx.measureText(pillText).width + 44 * s;
  const pillH = 48 * s;
  const pillY = cy - r - 56 * s;
  drawRoundedRect(ctx, cx - pillW / 2, pillY - pillH / 2, pillW, pillH, pillH / 2);
  ctx.fillStyle = rgba(accentColor, 0.22);
  ctx.fill();
  ctx.strokeStyle = rgba(accentColor, 0.6);
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.stroke();
  ctx.fillStyle = accentColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, cx, pillY + 1 * s);

  // Slot title
  const title = clip.slotLabel || clip.name || `Slot ${slotIndex + 1}`;
  ctx.font = `600 ${Math.round(62 * s)}px ${fonts.display}`;
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, cx, cy + r + 58 * s);

  // Slot hint
  const hint = clip.slotHint || "Tap slot to add photo or video";
  ctx.font = `400 ${Math.round(30 * s)}px ${fonts.body}`;
  ctx.fillStyle = rgba(textColor, 0.78);
  ctx.fillText(hint, cx, cy + r + 114 * s);

  ctx.restore();
}

function drawClipStatusFallback(
  ctx: CanvasRenderingContext2D,
  clip: StudioProject["clips"][number] | undefined,
  status: "loading" | "error",
  detailMessage: string,
  project: StudioProject,
  w: number,
  h: number
) {
  const s = w / 1080;
  const fonts = getFonts(project.branding.fontStyle);
  const bg = project.canvasBgColor || project.branding.backgroundColor || "#0b1120";
  const accent = status === "error" ? "#f87171" : project.branding.accentColor || "#d4b483";

  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, status === "error" ? "#1f1218" : "#111827");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const cardW = Math.min(w * 0.84, 780 * s);
  const cardH = (status === "error" ? 310 : 220) * s;
  const cx = w / 2;
  const cy = h / 2;
  const x = cx - cardW / 2;
  const y = cy - cardH / 2;

  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.strokeStyle = rgba(accent, 0.65);
  ctx.lineWidth = Math.max(1.5, 2.5 * s);
  drawRoundedRect(ctx, x, y, cardW, cardH, 28 * s);
  ctx.fill();
  ctx.stroke();

  // Icon badge
  const iconR = 34 * s;
  const iconY = y + 58 * s;
  ctx.beginPath();
  ctx.arc(cx, iconY, iconR, 0, Math.PI * 2);
  ctx.fillStyle = rgba(accent, 0.18);
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.85);
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.stroke();

  ctx.font = `700 ${Math.round(34 * s)}px ${fonts.body}`;
  ctx.fillStyle = accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(status === "error" ? "!" : "…", cx, iconY + 1 * s);

  // Title
  ctx.font = `600 ${Math.round(34 * s)}px ${fonts.display}`;
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(
    status === "error"
      ? clip?.kind === "video"
        ? "Video couldn't be decoded"
        : "Media unavailable"
      : clip?.kind === "video"
        ? "Loading video frame…"
        : "Loading media…",
    cx,
    iconY + 66 * s
  );

  // Clip name
  const nameRaw = clip?.name || "Clip";
  const shortName = nameRaw.length > 34 ? `${nameRaw.slice(0, 31)}…` : nameRaw;
  ctx.font = `500 ${Math.round(22 * s)}px ${fonts.body}`;
  ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
  ctx.fillText(shortName, cx, iconY + 108 * s);

  // Detail / hint
  if (detailMessage) {
    ctx.font = `400 ${Math.round(21 * s)}px ${fonts.body}`;
    ctx.fillStyle = status === "error" ? "rgba(254, 202, 202, 0.92)" : "rgba(203, 213, 225, 0.72)";
    const words = detailMessage.split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const word of words) {
      const candidate = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(candidate).width > cardW - 72 * s && cur) {
        lines.push(cur);
        cur = word;
      } else {
        cur = candidate;
      }
    }
    if (cur) lines.push(cur);
    lines.slice(0, 2).forEach((line, idx) => {
      ctx.fillText(line, cx, iconY + 152 * s + idx * 30 * s);
    });
  }

  ctx.restore();
}

function drawSingleClipSegment(
  ctx: CanvasRenderingContext2D,
  seg: Extract<TimelineSegment, { kind: "clip" }>,
  project: StudioProject,
  media: LoadedMediaMap,
  w: number,
  h: number,
  localTime: number,
  extraScale = 1
) {
  const clip = project.clips[seg.clipIndex];
  if (clip?.isPlaceholder) {
    drawPlaceholderSlotFrame(
      ctx,
      clip,
      seg.clipIndex,
      project.clips.length,
      seg.durationSec,
      project,
      w,
      h,
      localTime
    );
    return;
  }
  const el = clip ? media.clips.get(clip.id) : undefined;
  const src = el ? getSourceDims(el) : null;
  if (!src || !clip) {
    const errMsg = clip ? media.clipErrors?.get(clip.id) : undefined;
    const isLoading =
      Boolean(clip && media.loadingClipIds?.has(clip.id)) ||
      (el instanceof HTMLVideoElement && el.readyState < 2 && !errMsg);
    drawClipStatusFallback(
      ctx,
      clip,
      isLoading ? "loading" : "error",
      isLoading
        ? "Preparing frames for preview…"
        : errMsg || "Re-import this clip as MP4 (H.264) or tap Retry.",
      project,
      w,
      h
    );
    return;
  }
  drawCapCutClip(
    ctx,
    src,
    clip,
    project,
    w,
    h,
    localTime,
    seg.durationSec,
    seg.motion,
    project.motionIntensity,
    extraScale
  );
}

function drawEmptyStage(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  w: number,
  h: number
) {
  const s = w / 1080;
  const bgGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.42,
    0,
    w * 0.5,
    h * 0.45,
    Math.max(w, h) * 0.72
  );
  bgGrad.addColorStop(0, rgba(project.branding.accentColor, 0.14));
  bgGrad.addColorStop(0.55, rgba(project.branding.backgroundColor, 0.96));
  bgGrad.addColorStop(1, "#05070b");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle center canvas hint so empty projects clearly show top-left logo + framing
  const fonts = getFonts(project.branding.fontStyle);
  const boxW = Math.min(w * 0.76, 620 * s);
  const boxH = 190 * s;
  const bx = (w - boxW) / 2;
  const by = (h - boxH) / 2;
  ctx.save();
  ctx.setLineDash([10 * s, 10 * s]);
  drawRoundedRect(ctx, bx, by, boxW, boxH, 28 * s);
  ctx.strokeStyle = rgba(project.branding.accentColor, 0.34);
  ctx.lineWidth = Math.max(1.5, 2.2 * s);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(32 * s)}px ${fonts.display}`;
  ctx.fillStyle = rgba(project.branding.textColor, 0.85);
  ctx.fillText(project.branding.brandName || "Be Beauty Bar", w / 2, by + boxH * 0.38);

  ctx.font = `500 ${Math.round(21 * s)}px ${fonts.body}`;
  ctx.fillStyle = rgba(project.branding.textColor, 0.56);
  ctx.fillText("Add photos or videos to begin", w / 2, by + boxH * 0.66);
  ctx.restore();
}

function drawPrevSegment(
  ctx: CanvasRenderingContext2D,
  prev: TimelineSegment,
  project: StudioProject,
  media: LoadedMediaMap,
  w: number,
  h: number,
  extraScale = 1
) {
  if (prev.kind === "clip") {
    drawSingleClipSegment(ctx, prev, project, media, w, h, prev.durationSec, extraScale);
  } else if (prev.kind === "before-after") {
    drawBeforeAfterSegment(ctx, prev, project, media, w, h, prev.durationSec);
  } else if (prev.kind === "empty") {
    drawEmptyStage(ctx, project, w, h);
  }
}

/**
 * Pure frame renderer for any timestamp t (in seconds).
 * Used identically by both the real-time preview canvas and the MP4 export pipeline.
 */
export function renderReelFrame(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  timeline: ComputedTimeline,
  media: LoadedMediaMap,
  timeSec: number
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const t = Math.max(0, Math.min(timeline.totalDurationSec, timeSec));

  ctx.save();
  ctx.fillStyle = project.canvasBgColor || project.branding.backgroundColor;
  ctx.fillRect(0, 0, w, h);

  // Locate active segment
  let segIndex = timeline.segments.findIndex((seg) => t >= seg.startSec && t < seg.endSec);
  if (segIndex === -1) segIndex = timeline.segments.length - 1;
  const active = timeline.segments[segIndex];
  const prev = segIndex > 0 ? timeline.segments[segIndex - 1] : null;
  const localTime = Math.max(0, t - active.startSec);

  const transDur = active.transitionInSec;
  const inTransition = prev !== null && transDur > 0 && localTime < transDur;
  const transP = inTransition ? easeInOutCubic(localTime / transDur) : 1;

  // Apply active camera shake to base footage
  const shake = getCameraShakeOffset(project.effects, t, w);
  const hasShake = Math.abs(shake.dx) > 0.1 || Math.abs(shake.dy) > 0.1 || Math.abs(shake.rot) > 0.0005;

  // Global CSS color filter (Filter preset + intensity + global manual Adjust)
  const globalFilter = buildCssFilterString(
    project.colorGrade,
    project.filterIntensity ?? 1,
    project.adjustments
  );

  ctx.save();
  if (hasShake) {
    ctx.translate(w / 2 + shake.dx, h / 2 + shake.dy);
    ctx.rotate(shake.rot);
    ctx.scale(1.04, 1.04);
    ctx.translate(-w / 2, -h / 2);
  }

  if (active.kind === "outro") {
    if (inTransition && prev) {
      drawPrevSegment(ctx, prev, project, media, w, h);
      drawColorGradeAndVignette(ctx, w, h, project.colorGrade, project.branding.accentColor);
      ctx.save();
      ctx.globalAlpha = transP;
      drawOutroCard(ctx, project, media, w, h, localTime / Math.max(0.01, active.durationSec));
      ctx.restore();
    } else {
      drawOutroCard(ctx, project, media, w, h, localTime / Math.max(0.01, active.durationSec));
    }
    if (project.branding.showShimmer) {
      drawLuxuryShimmer(ctx, w, h, t, project.branding.accentColor);
    }
    // Still render custom text/stickers/effects that extend onto the outro
    for (const fx of project.effects ?? []) {
      drawVideoEffectLayer(ctx, fx, w, h, t, project.branding.accentColor);
    }
    for (const layer of project.textLayers ?? []) {
      drawTextLayer(ctx, layer, w, h, t, project.branding.accentColor);
    }
    for (const st of project.stickers ?? []) {
      const img = media.stickers?.get(st.id) ?? null;
      drawStickerLayer(ctx, st, img, w, h, t, project.branding.accentColor);
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Apply global CSS filter to base footage & transitions
  ctx.save();
  if (globalFilter !== "none") {
    try {
      ctx.filter = globalFilter;
    } catch {
      // Fallback
    }
  }

  // Draw base + per-cut or global transition from previous segment
  if (inTransition && prev && active.kind === "clip") {
    const style = active.transitionStyle ?? project.transition;
    if (style === "none") {
      drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
    } else if (style === "dip-dark" || style === "dip-gold" || style === "dip-white") {
      const dipColor =
        style === "dip-gold"
          ? project.branding.accentColor
          : style === "dip-white"
          ? "#ffffff"
          : project.branding.backgroundColor;
      if (transP < 0.5) {
        drawPrevSegment(ctx, prev, project, media, w, h);
        ctx.fillStyle = rgba(dipColor, transP * 2);
        ctx.fillRect(0, 0, w, h);
      } else {
        drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
        ctx.fillStyle = rgba(dipColor, 1 - (transP - 0.5) * 2);
        ctx.fillRect(0, 0, w, h);
      }
    } else if (style === "wipe-left" || style === "wipe-right") {
      drawPrevSegment(ctx, prev, project, media, w, h);
      const xStart = style === "wipe-left" ? w * (1 - transP) : 0;
      const clipW = style === "wipe-left" ? w - xStart : w * transP;
      ctx.save();
      ctx.beginPath();
      ctx.rect(xStart, 0, clipW, h);
      ctx.clip();
      drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
      ctx.restore();
      const lineX = style === "wipe-left" ? xStart : clipW;
      ctx.fillStyle = rgba(project.branding.accentColor, 0.85);
      ctx.fillRect(lineX - 2, 0, 4, h);
    } else if (
      style === "slide-left" ||
      style === "slide-right" ||
      style === "slide-up" ||
      style === "slide-down"
    ) {
      const dxPrev =
        style === "slide-left" ? -w * transP : style === "slide-right" ? w * transP : 0;
      const dyPrev =
        style === "slide-up" ? -h * transP : style === "slide-down" ? h * transP : 0;
      const dxNew =
        style === "slide-left"
          ? w * (1 - transP)
          : style === "slide-right"
          ? -w * (1 - transP)
          : 0;
      const dyNew =
        style === "slide-up"
          ? h * (1 - transP)
          : style === "slide-down"
          ? -h * (1 - transP)
          : 0;

      ctx.save();
      ctx.translate(dxPrev, dyPrev);
      drawPrevSegment(ctx, prev, project, media, w, h);
      ctx.restore();

      ctx.save();
      ctx.translate(dxNew, dyNew);
      drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
      ctx.restore();
    } else if (style === "zoom-dissolve" || style === "zoom-out") {
      const outScale = style === "zoom-dissolve" ? 1 + transP * 0.14 : 1 - transP * 0.1;
      const inScale = style === "zoom-dissolve" ? 1 + (1 - transP) * 0.14 : 0.88 + transP * 0.12;
      drawPrevSegment(ctx, prev, project, media, w, h, outScale);
      ctx.save();
      ctx.globalAlpha = transP;
      drawSingleClipSegment(ctx, active, project, media, w, h, localTime, inScale);
      ctx.restore();
    } else if (style === "whip-blur") {
      const blur = Math.sin(transP * Math.PI) * 14;
      ctx.save();
      try {
        ctx.filter = `${globalFilter === "none" ? "" : `${globalFilter} `}blur(${blur.toFixed(1)}px)`;
      } catch {
        // Fallback
      }
      ctx.translate(-w * transP, 0);
      drawPrevSegment(ctx, prev, project, media, w, h);
      ctx.translate(w, 0);
      drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
      ctx.restore();
    } else if (style === "spin") {
      const angle = (transP < 0.5 ? transP : transP - 1) * Math.PI * 0.65;
      const sc = 1 + Math.sin(transP * Math.PI) * 0.22;
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(angle);
      ctx.scale(sc, sc);
      ctx.translate(-w / 2, -h / 2);
      if (transP < 0.5) drawPrevSegment(ctx, prev, project, media, w, h);
      else drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
      ctx.restore();
    } else if (style === "glitch") {
      const shift = Math.sin(transP * Math.PI * 6) * w * 0.04;
      ctx.save();
      ctx.translate(shift, 0);
      if (transP < 0.5) drawPrevSegment(ctx, prev, project, media, w, h);
      else drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = `rgba(0, 240, 255, ${(Math.sin(transP * Math.PI) * 0.35).toFixed(3)})`;
      ctx.fillRect(shift, 0, w, h);
      ctx.fillStyle = `rgba(255, 20, 110, ${(Math.sin(transP * Math.PI) * 0.35).toFixed(3)})`;
      ctx.fillRect(-shift, 0, w, h);
      ctx.restore();
    } else if (style === "light-leak") {
      if (transP < 0.5) drawPrevSegment(ctx, prev, project, media, w, h);
      else drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
      const peak = Math.sin(transP * Math.PI);
      const lg = ctx.createRadialGradient(w * transP, h * 0.4, 0, w * transP, h * 0.4, Math.max(w, h) * 0.85);
      lg.addColorStop(0, `rgba(255, 232, 185, ${(peak * 0.92).toFixed(3)})`);
      lg.addColorStop(0.5, `rgba(255, 160, 95, ${(peak * 0.55).toFixed(3)})`);
      lg.addColorStop(1, "rgba(255, 120, 60, 0)");
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } else {
      // Crossfade
      drawPrevSegment(ctx, prev, project, media, w, h);
      ctx.save();
      ctx.globalAlpha = transP;
      drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
      ctx.restore();
    }
  } else if (active.kind === "empty") {
    drawEmptyStage(ctx, project, w, h);
  } else if (active.kind === "before-after") {
    drawBeforeAfterSegment(ctx, active, project, media, w, h, localTime);
  } else {
    drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
  }
  ctx.restore(); // end globalFilter

  // Cinematic grade & vignette (weighted by filterIntensity; per-clip grade overrides project grade)
  const activeClipForGrade =
    active.kind === "clip" ? project.clips[active.clipIndex] : null;
  const hasClipOverrideGrade = Boolean(
    activeClipForGrade?.colorGrade && activeClipForGrade.colorGrade !== "natural"
  );
  const effectiveGrade = hasClipOverrideGrade
    ? activeClipForGrade!.colorGrade!
    : project.colorGrade;
  const effectiveGradeIntensity = hasClipOverrideGrade
    ? activeClipForGrade?.filterIntensity ?? 1
    : project.filterIntensity ?? 1;
  if (effectiveGrade !== "natural" && effectiveGradeIntensity > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, effectiveGradeIntensity));
    drawColorGradeAndVignette(ctx, w, h, effectiveGrade, project.branding.accentColor);
    ctx.restore();
  }

  // Global manual CapCut Adjustments (warmth, highlights, shadows, fade, vignette, grain)
  drawAdjustmentOverlays(ctx, w, h, project.adjustments, t);

  // Subtle golden shimmer (template toggle)
  if (project.branding.showShimmer) {
    drawLuxuryShimmer(ctx, w, h, t, project.branding.accentColor);
  }

  // Picture-in-Picture / Overlay track
  for (const ov of project.overlays ?? []) {
    const ovEl = media.overlays?.get(ov.id);
    const ovSrc = ovEl ? getSourceDims(ovEl) : null;
    if (ovSrc) {
      drawOverlayLayer(ctx, ov, ovSrc, w, h, t);
    }
  }

  // Timed Video Effects track
  for (const fx of project.effects ?? []) {
    drawVideoEffectLayer(ctx, fx, w, h, t, project.branding.accentColor);
  }

  ctx.restore(); // end shake

  // Editorial frame border
  if (project.branding.showFrameBorder) {
    drawEditorialFrame(
      ctx,
      w,
      h,
      project.branding.accentColor,
      project.templateId === "rose-glow"
    );
  }

  // Optional clip caption pill (if set on clip)
  if (active.kind === "clip") {
    const clip = project.clips[active.clipIndex];
    if (clip?.caption?.trim()) {
      const fonts = getFonts(project.branding.fontStyle);
      const pillY = project.branding.logoPosition === "top" ? (245 * w) / 1080 : (140 * w) / 1080;
      drawLabelPill(
        ctx,
        clip.caption,
        w * 0.5,
        pillY,
        w,
        project.branding.accentColor,
        project.branding.textColor,
        fonts.body,
        0.92
      );
    }
  }

  // Logo & optional brand card typography
  drawLogo(ctx, media.logo, project, w, h, false);
  if (project.showTemplateText !== false) {
    drawTypographyOverlay(ctx, project, w, h, t, timeline.totalDurationSec, Boolean(media.logo));
  }

  // Custom Multi-Layer Text & Captions track
  for (const layer of project.textLayers ?? []) {
    drawTextLayer(ctx, layer, w, h, t, project.branding.accentColor);
  }

  // Stickers & Badges track
  for (const st of project.stickers ?? []) {
    const img = media.stickers?.get(st.id) ?? null;
    drawStickerLayer(ctx, st, img, w, h, t, project.branding.accentColor);
  }

  ctx.restore();
}

/**
 * Computes which video clips and video overlays need to be positioned at what timestamp
 * for a given timeline time (accounting for trimStart, speed, speed curves & reverse).
 */
export function getRequiredVideoSeeks(
  project: StudioProject,
  timeline: ComputedTimeline,
  timeSec: number
): Map<string, number> {
  const seeks = new Map<string, number>();
  const t = Math.max(0, Math.min(timeline.totalDurationSec, timeSec));
  let segIndex = timeline.segments.findIndex((seg) => t >= seg.startSec && t < seg.endSec);
  if (segIndex === -1) segIndex = timeline.segments.length - 1;
  const active = timeline.segments[segIndex];
  const prev = segIndex > 0 ? timeline.segments[segIndex - 1] : null;
  const localTime = Math.max(0, t - active.startSec);

  const registerClip = (clipIndex: number, offsetSec: number, segDur: number) => {
    const clip = project.clips[clipIndex];
    if (!clip || clip.isPlaceholder || clip.kind !== "video") return;
    const dur = Math.max(0.1, clip.sourceDuration || 10);
    const target = computeClipSourceVideoTime(clip, offsetSec, segDur);
    const looped = target % dur;
    seeks.set(clip.id, Math.max(0, Math.min(dur - 0.04, looped)));
  };

  if (active.kind === "clip") {
    registerClip(active.clipIndex, localTime, active.durationSec);
  } else if (active.kind === "before-after") {
    registerClip(active.beforeIndex, localTime, active.durationSec);
    registerClip(active.afterIndex, localTime, active.durationSec);
  }

  if (prev && active.transitionInSec > 0 && localTime < active.transitionInSec) {
    if (prev.kind === "clip") registerClip(prev.clipIndex, prev.durationSec, prev.durationSec);
    else if (prev.kind === "before-after") {
      registerClip(prev.beforeIndex, prev.durationSec, prev.durationSec);
      registerClip(prev.afterIndex, prev.durationSec, prev.durationSec);
    }
  }

  // Video overlays (keyed by `overlay:<id>`)
  for (const ov of project.overlays ?? []) {
    if (ov.kind !== "video") continue;
    if (t >= ov.startSec && t <= ov.startSec + ov.durationSec) {
      const dur = Math.max(0.1, ov.sourceDuration || 10);
      const raw = (ov.trimStart || 0) + (t - ov.startSec);
      seeks.set(`overlay:${ov.id}`, Math.max(0, Math.min(dur - 0.04, raw % dur)));
    }
  }

  return seeks;
}
