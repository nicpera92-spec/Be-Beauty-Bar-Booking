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
import {
  computeClipSourceVideoTime,
  computeCoverCrop,
  easeInOutCubic,
  easeOutQuint,
} from "./templates";
import type {
  ColorGrade,
  ComputedTimeline,
  FontStyle,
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
};

type DrawableSource = {
  el: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
  w: number;
  h: number;
};

const SNAPSHOT_MAX_SIDE = 720;
const frameCacheEnabled = new WeakSet<HTMLVideoElement>();
const frameSnapshots = new WeakMap<HTMLVideoElement, HTMLCanvasElement>();

/**
 * Live preview only: while a video element is mid-seek the browser exposes no frame,
 * which would paint a blank frame (visible as flashing). Keeping the last good frame
 * lets the preview hold it until the new one is ready.
 */
export function enableVideoFrameCache(el: HTMLVideoElement): void {
  frameCacheEnabled.add(el);
}

function snapshotVideoFrame(el: HTMLVideoElement): void {
  const scale = Math.min(1, SNAPSHOT_MAX_SIDE / Math.max(el.videoWidth, el.videoHeight));
  const sw = Math.max(1, Math.round(el.videoWidth * scale));
  const sh = Math.max(1, Math.round(el.videoHeight * scale));
  let snap = frameSnapshots.get(el);
  if (!snap) {
    snap = document.createElement("canvas");
    frameSnapshots.set(el, snap);
  }
  if (snap.width !== sw || snap.height !== sh) {
    snap.width = sw;
    snap.height = sh;
  }
  snap.getContext("2d")?.drawImage(el, 0, 0, sw, sh);
}

function getSourceDims(el: HTMLImageElement | HTMLVideoElement): DrawableSource | null {
  if (el instanceof HTMLVideoElement) {
    const hasDims = el.videoWidth > 0 && el.videoHeight > 0;
    const ready = el.readyState >= 2 && !el.seeking && hasDims;
    if (frameCacheEnabled.has(el)) {
      if (ready) {
        snapshotVideoFrame(el);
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
  extraScale = 1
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

  const crop = computeCoverCrop(source.w, source.h, dw, dh);
  const zoomedW = crop.sw / scale;
  const zoomedH = crop.sh / scale;
  const maxOffsetX = (source.w - zoomedW) / 2;
  const maxOffsetY = (source.h - zoomedH) / 2;

  const cx = source.w / 2 + panX * source.w * 0.25;
  const cy = source.h / 2 + panY * source.h * 0.25;

  const sx = Math.max(0, Math.min(source.w - zoomedW, cx - zoomedW / 2));
  const sy = Math.max(0, Math.min(source.h - zoomedH, cy - zoomedH / 2));

  // Clamp defensively if zoom is tiny
  const finalSx = Number.isFinite(sx) ? Math.max(0, Math.min(maxOffsetX * 2, sx)) : crop.sx;
  const finalSy = Number.isFinite(sy) ? Math.max(0, Math.min(maxOffsetY * 2, sy)) : crop.sy;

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
  centerX: number,
  y: number,
  letterSpacing: number
) {
  if (!text) return;
  if (letterSpacing <= 0.1) {
    ctx.textAlign = "center";
    ctx.fillText(text, centerX, y);
    return;
  }
  const chars = Array.from(text);
  let totalW = 0;
  for (let i = 0; i < chars.length; i++) {
    totalW += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) totalW += letterSpacing;
  }
  let cursor = centerX - totalW / 2;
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
  if (pos === "hidden") return;
  if (pos === "endcard" && !isOutro) return;

  const s = w / 1080;
  const scale = project.branding.logoScale || 1;
  const maxW = (isOutro ? 340 : pos === "watermark" ? 170 : 210) * s * scale;
  const maxH = (isOutro ? 200 : pos === "watermark" ? 110 : 120) * s * scale;

  const ratio = Math.min(maxW / logoImg.naturalWidth, maxH / logoImg.naturalHeight);
  const drawW = logoImg.naturalWidth * ratio;
  const drawH = logoImg.naturalHeight * ratio;

  let x = (w - drawW) / 2;
  let y = 96 * s;

  if (isOutro) {
    x = (w - drawW) / 2;
    y = h * 0.34 - drawH / 2;
  } else if (pos === "bottom") {
    x = (w - drawW) / 2;
    y = h - drawH - 96 * s;
  } else if (pos === "watermark") {
    x = w - drawW - 64 * s;
    y = 76 * s;
  }

  ctx.save();
  ctx.globalAlpha = isOutro
    ? 0.98
    : pos === "watermark"
      ? Math.min(0.65, project.branding.logoOpacity)
      : project.branding.logoOpacity;
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 16 * s;
  ctx.drawImage(logoImg, x, y, drawW, drawH);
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

function drawTypographyOverlay(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  w: number,
  h: number,
  timeSec: number,
  totalSec: number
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

  // Bottom readability gradient scrim
  const scrim = ctx.createLinearGradient(0, h * 0.52, 0, h);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(0.55, rgba(backgroundColor, 0.56));
  scrim.addColorStop(1, rgba(backgroundColor, 0.88));
  ctx.fillStyle = scrim;
  ctx.fillRect(0, h * 0.52, w, h * 0.48);

  const isServiceCard = project.templateId === "service-spotlight";
  const isMontage = project.templateId === "champagne-montage";

  ctx.save();
  ctx.globalAlpha = enterP;

  if (isServiceCard) {
    // Luxury frosted glass card near lower third
    const cardW = w - 128 * s;
    const cardX = 64 * s;
    const cardH = (priceBadge.trim() ? 450 : 370) * s;
    const cardY = h - cardH - 135 * s + lift;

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
      drawSpacedText(ctx, eyebrow.trim().toUpperCase(), w / 2, cy, 6 * s);
      cy += 58 * s;
    }

    if (headline.trim()) {
      ctx.font = `600 ${Math.round(68 * s)}px ${fonts.display}`;
      ctx.fillStyle = textColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = wrapText(ctx, headline, cardW - 76 * s, 2);
      for (const line of lines) {
        ctx.fillText(line, w / 2, cy);
        cy += 74 * s;
      }
    }

    if (subheadline.trim()) {
      ctx.font = `400 ${Math.round(31 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.82);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = wrapText(ctx, subheadline, cardW - 88 * s, 2);
      for (const line of lines) {
        ctx.fillText(line, w / 2, cy);
        cy += 42 * s;
      }
    }

    if (priceBadge.trim()) {
      cy += 18 * s;
      ctx.font = `600 ${Math.round(36 * s)}px ${fonts.body}`;
      const badgeText = priceBadge.trim();
      const bw = ctx.measureText(badgeText).width + 68 * s;
      const bh = 68 * s;
      drawRoundedRect(ctx, (w - bw) / 2, cy - bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.fillStyle = backgroundColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeText, w / 2, cy + 2 * s);
      cy += 64 * s;
    }

    const footerLine = ctaText.trim() || handle.trim();
    if (footerLine) {
      ctx.font = `500 ${Math.round(24 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.72);
      ctx.textBaseline = "middle";
      drawSpacedText(ctx, footerLine.toUpperCase(), w / 2, cardY + cardH - 42 * s, 3.5 * s);
    }
  } else {
    // Editorial typography layout
    const baseBottom = h - (project.branding.logoPosition === "bottom" ? 240 : 150) * s + lift;
    let cursorY = baseBottom;

    // Footer CTA / handle
    const footer = ctaText.trim() || handle.trim();
    if (footer) {
      ctx.font = `500 ${Math.round(25 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.82);
      ctx.textBaseline = "middle";
      drawSpacedText(ctx, footer.toUpperCase(), w / 2, cursorY, 4 * s);
      cursorY -= 54 * s;
    }

    // Price / offer pill
    if (priceBadge.trim()) {
      ctx.font = `600 ${Math.round(32 * s)}px ${fonts.body}`;
      const badge = priceBadge.trim();
      const bw = ctx.measureText(badge).width + 58 * s;
      const bh = 60 * s;
      drawRoundedRect(ctx, (w - bw) / 2, cursorY - bh / 2, bw, bh, bh / 2);
      ctx.fillStyle = rgba(backgroundColor, 0.72);
      ctx.fill();
      ctx.strokeStyle = rgba(accentColor, 0.9);
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badge, w / 2, cursorY + 1 * s);
      cursorY -= 68 * s;
    }

    // Subheadline
    if (subheadline.trim()) {
      ctx.font = `400 ${Math.round(32 * s)}px ${fonts.body}`;
      ctx.fillStyle = rgba(textColor, 0.88);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lines = wrapText(ctx, subheadline, w - 160 * s, 2);
      for (let i = lines.length - 1; i >= 0; i--) {
        ctx.fillText(lines[i], w / 2, cursorY);
        cursorY -= 44 * s;
      }
      cursorY -= 8 * s;
    }

    // Gold hairline divider
    if (headline.trim()) {
      const ruleW = 96 * s * enterP;
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(2, 2.5 * s);
      ctx.beginPath();
      ctx.moveTo(w / 2 - ruleW / 2, cursorY);
      ctx.lineTo(w / 2 + ruleW / 2, cursorY);
      ctx.stroke();
      cursorY -= 42 * s;
    }

    // Headline
    if (headline.trim()) {
      const fontSize = isMontage ? 78 : 88;
      ctx.font = `600 ${Math.round(fontSize * s)}px ${fonts.display}`;
      ctx.fillStyle = textColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 18 * s;
      const lines = wrapText(ctx, headline, w - 144 * s, 3);
      for (let i = lines.length - 1; i >= 0; i--) {
        ctx.fillText(lines[i], w / 2, cursorY);
        cursorY -= (fontSize + 8) * s;
      }
      ctx.shadowBlur = 0;
    }

    // Eyebrow
    if (eyebrow.trim()) {
      ctx.font = `500 ${Math.round(25 * s)}px ${fonts.body}`;
      ctx.fillStyle = accentColor;
      ctx.textBaseline = "middle";
      drawSpacedText(ctx, eyebrow.trim().toUpperCase(), w / 2, cursorY - 6 * s, 7 * s);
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
  if (hasLogo) {
    drawLogo(ctx, media.logo, project, w, h, true);
  } else {
    // Luxury monogram crest when no logo image uploaded
    const initials = brandName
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
      drawClipMedia(ctx, beforeSrc, 0, 0, w, midY, p, "zoom-in", project.motionIntensity);
    } else {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, w, midY);
    }

    // Bottom half: AFTER (slides smoothly in at start)
    const revealP = easeOutQuint(Math.min(1, p / 0.28));
    if (afterSrc) {
      ctx.save();
      ctx.globalAlpha = revealP;
      drawClipMedia(ctx, afterSrc, 0, midY, w, h - midY, p, "zoom-out", project.motionIntensity);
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
    drawClipMedia(ctx, beforeSrc, 0, 0, w, h, p, "zoom-in", project.motionIntensity);
  }

  const sweepRaw = (p - 0.26) / 0.4;
  const sweep = easeInOutCubic(Math.max(0, Math.min(1, sweepRaw)));
  const splitX = w * sweep;

  if (afterSrc && sweep > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, h);
    ctx.clip();
    drawClipMedia(ctx, afterSrc, 0, 0, w, h, p, "zoom-out", project.motionIntensity);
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
  const el = clip ? media.clips.get(clip.id) : undefined;
  const src = el ? getSourceDims(el) : null;
  if (!src || !clip) {
    ctx.fillStyle = project.canvasBgColor || project.branding.backgroundColor;
    ctx.fillRect(0, 0, w, h);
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
  } else if (active.kind === "before-after") {
    drawBeforeAfterSegment(ctx, active, project, media, w, h, localTime);
  } else {
    drawSingleClipSegment(ctx, active, project, media, w, h, localTime);
  }
  ctx.restore(); // end globalFilter

  // Cinematic grade & vignette (weighted by filterIntensity)
  if (project.colorGrade !== "natural" && (project.filterIntensity ?? 1) > 0.02) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, project.filterIntensity ?? 1));
    drawColorGradeAndVignette(ctx, w, h, project.colorGrade, project.branding.accentColor);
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

  // Logo & template typography (optional so users can also use purely custom CapCut text layers)
  drawLogo(ctx, media.logo, project, w, h, false);
  if (project.showTemplateText !== false) {
    drawTypographyOverlay(ctx, project, w, h, t, timeline.totalDurationSec);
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
    if (!clip || clip.kind !== "video") return;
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
