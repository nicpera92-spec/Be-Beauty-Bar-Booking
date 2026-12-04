import { computeCoverCrop, easeInOutCubic, easeOutQuint, interpolateClipKeyframes } from "./templates";
import type {
  ClipAnimIn,
  ClipAnimOut,
  ColorAdjustments,
  ColorGrade,
  LayerFontFamily,
  MotionIntensity,
  MotionStyle,
  StudioClip,
  StudioEffectLayer,
  StudioOverlay,
  StudioProject,
  StudioStickerLayer,
  StudioTextLayer,
} from "./types";

export type RenderSource = {
  el: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;
  w: number;
  h: number;
};

let chromaCanvas: HTMLCanvasElement | null = null;
let grainCanvas: HTMLCanvasElement | null = null;

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || "#ffffff").replace("#", "").trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [255, 255, 255];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function getLayerFontFamily(family: LayerFontFamily): string {
  switch (family) {
    case "editorial":
      return '"Cormorant Garamond", Georgia, serif';
    case "classic":
      return 'Georgia, "Times New Roman", serif';
    case "impact":
      return 'Impact, "Arial Black", "Jost", sans-serif';
    case "script":
      return '"Brush Script MT", "Snell Roundhand", "Cormorant Garamond", cursive';
    case "mono":
      return 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace';
    case "modern":
    default:
      return '"Jost", "Helvetica Neue", system-ui, sans-serif';
  }
}

export function buildCssFilterString(
  grade: ColorGrade,
  intensity: number,
  adj?: Partial<ColorAdjustments>
): string {
  const k = Math.max(0, Math.min(1, intensity));
  let b = 1 + ((adj?.brightness ?? 0) + (adj?.exposure ?? 0) * 0.7) / 100;
  let c = 1 + ((adj?.contrast ?? 0) + (adj?.sharpen ?? 0) * 0.25) / 100;
  let s = 1 + (adj?.saturation ?? 0) / 100;
  let sepia = 0;
  let grayscale = 0;
  let hue = ((adj?.tint ?? 0) / 100) * 28;

  if (grade === "clear-glow") {
    b += 0.08 * k;
    c += 0.06 * k;
    s += 0.14 * k;
  } else if (grade === "golden-hour") {
    b += 0.05 * k;
    s += 0.22 * k;
    sepia += 0.24 * k;
    hue -= 6 * k;
  } else if (grade === "bw-noir") {
    grayscale = 1 * k;
    c += 0.28 * k;
    b -= 0.04 * k;
  } else if (grade === "vintage-film") {
    sepia += 0.34 * k;
    c -= 0.08 * k;
    s -= 0.14 * k;
    b += 0.03 * k;
  } else if (grade === "teal-orange") {
    c += 0.16 * k;
    s += 0.26 * k;
    hue -= 8 * k;
  } else if (grade === "soft-peach") {
    b += 0.07 * k;
    c -= 0.06 * k;
    s += 0.1 * k;
    sepia += 0.12 * k;
  } else if (grade === "crisp-studio") {
    b += 0.05 * k;
    c += 0.18 * k;
    s += 0.08 * k;
  } else if (grade === "moody-espresso") {
    b -= 0.1 * k;
    c += 0.18 * k;
    s -= 0.16 * k;
    sepia += 0.22 * k;
  } else if (grade === "editorial-contrast") {
    c += 0.14 * k;
    s -= 0.06 * k;
  } else if (grade === "warm-champagne") {
    sepia += 0.14 * k;
    s += 0.08 * k;
  } else if (grade === "rose-film") {
    b += 0.04 * k;
    s += 0.06 * k;
  }

  const parts: string[] = [];
  if (Math.abs(b - 1) > 0.01) parts.push(`brightness(${Math.max(0.2, Math.min(2.2, b)).toFixed(3)})`);
  if (Math.abs(c - 1) > 0.01) parts.push(`contrast(${Math.max(0.2, Math.min(2.4, c)).toFixed(3)})`);
  if (Math.abs(s - 1) > 0.01) parts.push(`saturate(${Math.max(0, Math.min(2.6, s)).toFixed(3)})`);
  if (sepia > 0.01) parts.push(`sepia(${Math.min(1, sepia).toFixed(3)})`);
  if (grayscale > 0.01) parts.push(`grayscale(${Math.min(1, grayscale).toFixed(3)})`);
  if (Math.abs(hue) > 0.5) parts.push(`hue-rotate(${hue.toFixed(1)}deg)`);

  return parts.length > 0 ? parts.join(" ") : "none";
}

/**
 * Draws post-grade canvas overlays (warmth, highlights/shadows, fade, grain, vignette, tint)
 * so manual CapCut Adjust sliders work reliably across all browsers.
 */
export function drawAdjustmentOverlays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  adj?: Partial<ColorAdjustments>,
  timeSec = 0
): void {
  if (!adj) return;
  ctx.save();

  const warmth = adj.warmth ?? 0;
  if (Math.abs(warmth) > 1) {
    ctx.fillStyle =
      warmth > 0
        ? `rgba(255, 168, 76, ${(warmth / 100) * 0.22})`
        : `rgba(80, 155, 255, ${(-warmth / 100) * 0.22})`;
    ctx.fillRect(0, 0, w, h);
  }

  const highlights = adj.highlights ?? 0;
  if (Math.abs(highlights) > 1) {
    ctx.globalCompositeOperation = highlights > 0 ? "screen" : "multiply";
    ctx.fillStyle =
      highlights > 0
        ? `rgba(255, 255, 255, ${(highlights / 100) * 0.18})`
        : `rgba(180, 180, 190, ${(-highlights / 100) * 0.22})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }

  const shadows = adj.shadows ?? 0;
  if (Math.abs(shadows) > 1) {
    ctx.fillStyle =
      shadows > 0
        ? `rgba(235, 238, 245, ${(shadows / 100) * 0.15})`
        : `rgba(4, 6, 12, ${(-shadows / 100) * 0.3})`;
    ctx.fillRect(0, 0, w, h);
  }

  const fade = adj.fade ?? 0;
  if (fade > 1) {
    ctx.fillStyle = `rgba(225, 220, 215, ${(fade / 100) * 0.28})`;
    ctx.fillRect(0, 0, w, h);
  }

  const vignette = adj.vignette ?? 0;
  if (vignette > 1) {
    const strength = (vignette / 100) * 0.78;
    const rad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.22,
      w * 0.5,
      h * 0.5,
      Math.hypot(w, h) * 0.58
    );
    rad.addColorStop(0, "rgba(0,0,0,0)");
    rad.addColorStop(1, `rgba(0,0,0,${strength.toFixed(3)})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);
  }

  const grain = adj.grain ?? 0;
  if (grain > 1) {
    drawFilmGrain(ctx, w, h, (grain / 100) * 0.35, timeSec);
  }

  ctx.restore();
}

export function drawFilmGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  alpha: number,
  timeSec: number
): void {
  if (typeof document === "undefined") return;
  if (!grainCanvas) {
    grainCanvas = document.createElement("canvas");
    grainCanvas.width = 160;
    grainCanvas.height = 160;
    const gctx = grainCanvas.getContext("2d");
    if (gctx) {
      const img = gctx.createImageData(160, 160);
      let s = 1337;
      for (let i = 0; i < img.data.length; i += 4) {
        s = (s * 1664525 + 1013904223) >>> 0;
        const v = (s >>> 24) & 255;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      gctx.putImageData(img, 0, 0);
    }
  }
  const jitterX = ((Math.floor(timeSec * 24) * 53) % 160) - 160;
  const jitterY = ((Math.floor(timeSec * 24) * 97) % 160) - 160;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(0.65, alpha));
  ctx.globalCompositeOperation = "overlay";
  const pattern = ctx.createPattern(grainCanvas, "repeat");
  if (pattern) {
    ctx.translate(jitterX, jitterY);
    ctx.fillStyle = pattern;
    ctx.fillRect(-jitterX, -jitterY, w + 320, h + 320);
  }
  ctx.restore();
}

/**
 * Computes CapCut In/Out animation transform offsets for clips or overlays.
 */
export function computeAnimOffset(
  animIn: ClipAnimIn | undefined,
  animOut: ClipAnimOut | undefined,
  localTime: number,
  durationSec: number,
  animDurSec = 0.55,
  w = 1080,
  h = 1920
): { tx: number; ty: number; scale: number; rotDeg: number; alpha: number; blurPx: number } {
  const dur = Math.max(0.15, Math.min(animDurSec, durationSec * 0.45));
  let tx = 0;
  let ty = 0;
  let scale = 1;
  let rotDeg = 0;
  let alpha = 1;
  let blurPx = 0;

  if (animIn && animIn !== "none" && localTime < dur) {
    const p = easeOutQuint(localTime / dur);
    switch (animIn) {
      case "fade-in":
        alpha *= p;
        break;
      case "zoom-in":
        scale *= 0.72 + 0.28 * p;
        alpha *= Math.min(1, p * 1.4);
        break;
      case "zoom-out":
        scale *= 1.32 - 0.32 * p;
        alpha *= Math.min(1, p * 1.4);
        break;
      case "slide-up":
        ty += (1 - p) * h * 0.25;
        alpha *= Math.min(1, p * 1.5);
        break;
      case "slide-down":
        ty -= (1 - p) * h * 0.25;
        alpha *= Math.min(1, p * 1.5);
        break;
      case "slide-left":
        tx += (1 - p) * w * 0.3;
        alpha *= Math.min(1, p * 1.5);
        break;
      case "slide-right":
        tx -= (1 - p) * w * 0.3;
        alpha *= Math.min(1, p * 1.5);
        break;
      case "pop": {
        const overshoot = p < 0.7 ? (p / 0.7) * 1.12 : 1.12 - ((p - 0.7) / 0.3) * 0.12;
        scale *= Math.max(0.05, overshoot);
        alpha *= Math.min(1, p * 2.5);
        break;
      }
      case "swing":
        rotDeg += Math.sin((1 - p) * Math.PI * 2) * 14 * (1 - p);
        scale *= 0.85 + 0.15 * p;
        alpha *= Math.min(1, p * 1.6);
        break;
      case "blur-in":
        blurPx += (1 - p) * 18;
        alpha *= Math.min(1, p * 1.3);
        break;
    }
  }

  const remaining = durationSec - localTime;
  if (animOut && animOut !== "none" && remaining < dur) {
    const p = easeInOutCubic(Math.max(0, remaining) / dur); // 1 -> 0
    switch (animOut) {
      case "fade-out":
        alpha *= p;
        break;
      case "zoom-out":
        scale *= 0.75 + 0.25 * p;
        alpha *= p;
        break;
      case "slide-down":
        ty += (1 - p) * h * 0.25;
        alpha *= p;
        break;
      case "slide-left":
        tx -= (1 - p) * w * 0.3;
        alpha *= p;
        break;
      case "blur-out":
        blurPx += (1 - p) * 16;
        alpha *= p;
        break;
    }
  }

  return { tx, ty, scale, rotDeg, alpha, blurPx };
}

/**
 * Draws a clip with full CapCut capabilities: Canvas background (blur/color/gradient),
 * Cover/Contain fit, Ken Burns motion, Transform (scale/x/y/rotation/flip/opacity),
 * Keyframe interpolation, In/Out animation, and per-clip filter/adjustments.
 */
export function drawCapCutClip(
  ctx: CanvasRenderingContext2D,
  source: RenderSource,
  clip: StudioClip,
  project: StudioProject,
  w: number,
  h: number,
  localTime: number,
  durationSec: number,
  motion: Exclude<MotionStyle, "auto">,
  intensity: MotionIntensity,
  extraScale = 1
): void {
  const progress = Math.max(0, Math.min(1, localTime / Math.max(0.01, durationSec)));
  const kf = interpolateClipKeyframes(clip, progress);
  const anim = computeAnimOffset(
    clip.animIn,
    clip.animOut,
    localTime,
    durationSec,
    clip.animDurationSec ?? 0.55,
    w,
    h
  );

  // Ken Burns motion
  const p = easeInOutCubic(progress);
  const delta = intensity === "subtle" ? 0.05 : intensity === "dynamic" ? 0.15 : 0.1;
  let kbScale = 1;
  let kbPanX = 0;
  let kbPanY = 0;
  if (motion === "zoom-in") kbScale = 1 + delta * p;
  else if (motion === "zoom-out") kbScale = 1 + delta * (1 - p);
  else if (motion === "pan-left") {
    kbScale = 1 + delta * 0.85;
    kbPanX = (0.5 - p) * delta * 0.55;
  } else if (motion === "pan-right") {
    kbScale = 1 + delta * 0.85;
    kbPanX = (p - 0.5) * delta * 0.55;
  }

  const totalScale = Math.max(0.1, kf.scale * anim.scale * kbScale * extraScale);
  const flipX = clip.flipH ? -1 : 1;
  const flipY = clip.flipV ? -1 : 1;
  const rotRad = ((kf.rotation + anim.rotDeg) * Math.PI) / 180;
  const effectiveOpacity = Math.max(0, Math.min(1, kf.opacity * anim.alpha));

  // Only draw the canvas background when the foreground clip doesn't completely cover the frame.
  // Skipping the redundant blur(26px) video pass avoids unnecessary GPU filter readbacks on mobile.
  const needsCanvasBg =
    clip.fitMode === "contain" ||
    totalScale < 0.995 ||
    effectiveOpacity < 0.995 ||
    Math.abs(kf.posX) > 0.001 ||
    Math.abs(kf.posY) > 0.001 ||
    Math.abs(anim.tx) > 0.5 ||
    Math.abs(anim.ty) > 0.5 ||
    Math.abs(rotRad) > 0.001;

  if (needsCanvasBg) {
    const bgMode = project.canvasBgMode ?? "blur";
    if (bgMode === "blur") {
      ctx.save();
      try {
        ctx.filter = "blur(26px) brightness(0.65)";
      } catch {
        // Fallback
      }
      const bgCrop = computeCoverCrop(source.w, source.h, w, h);
      ctx.drawImage(source.el, bgCrop.sx, bgCrop.sy, bgCrop.sw, bgCrop.sh, -24, -24, w + 48, h + 48);
      ctx.restore();
    } else if (bgMode === "gradient") {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, project.canvasBgColor || project.branding.backgroundColor);
      g.addColorStop(1, project.branding.accentColor);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = project.canvasBgColor || project.branding.backgroundColor;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // Build clip-level CSS filter (per-clip filter/adjustments + blur animation)
  const clipFilter = buildCssFilterString(
    clip.colorGrade ?? "natural",
    clip.filterIntensity ?? 1,
    clip.adjustments
  );
  const finalFilter =
    anim.blurPx > 0.5
      ? `${clipFilter === "none" ? "" : `${clipFilter} `}blur(${anim.blurPx.toFixed(1)}px)`
      : clipFilter;

  ctx.save();
  ctx.globalAlpha = effectiveOpacity;
  if (finalFilter !== "none") {
    try {
      ctx.filter = finalFilter;
    } catch {
      // Ignore unsupported filter
    }
  }

  ctx.translate(w * 0.5 + kf.posX * w * 0.5 + anim.tx + kbPanX * w * 0.22, h * 0.5 + kf.posY * h * 0.5 + anim.ty + kbPanY * h * 0.22);
  ctx.rotate(rotRad);
  ctx.scale(totalScale * flipX, totalScale * flipY);

  if (clip.fitMode === "contain") {
    const srcRatio = source.w / Math.max(1, source.h);
    const dstRatio = w / Math.max(1, h);
    let drawW = w;
    let drawH = h;
    if (srcRatio > dstRatio) {
      drawH = w / srcRatio;
    } else {
      drawW = h * srcRatio;
    }
    ctx.drawImage(source.el, 0, 0, source.w, source.h, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    const crop = computeCoverCrop(
      source.w,
      source.h,
      w,
      h,
      clip.focalX ?? 0.5,
      clip.focalY ?? 0.5
    );
    ctx.drawImage(source.el, crop.sx, crop.sy, crop.sw, crop.sh, -w / 2, -h / 2, w, h);
  }

  ctx.restore();

  // Per-clip non-CSS adjustments (warmth, fade, vignette, grain)
  if (clip.adjustments) {
    drawAdjustmentOverlays(ctx, w, h, clip.adjustments, localTime);
  }
}

/**
 * Draws a CapCut Picture-in-Picture / Overlay layer with Mask, Blend Mode, Animation & Chroma Key.
 */
export function drawOverlayLayer(
  ctx: CanvasRenderingContext2D,
  overlay: StudioOverlay,
  source: RenderSource,
  w: number,
  h: number,
  timeSec: number
): void {
  const localTime = timeSec - overlay.startSec;
  if (localTime < 0 || localTime > overlay.durationSec) return;

  const anim = computeAnimOffset(
    overlay.animIn,
    overlay.animOut,
    localTime,
    overlay.durationSec,
    0.45,
    w,
    h
  );

  const targetW = w * Math.max(0.08, Math.min(2.2, overlay.scale));
  const aspect = source.w / Math.max(1, source.h);
  const targetH = targetW / aspect;

  let drawEl: CanvasImageSource = source.el;

  // Real Green Screen / Chroma Key pixel alpha removal
  if (overlay.chromaKey?.enabled && typeof document !== "undefined") {
    const kw = Math.min(360, Math.max(64, Math.round(source.w)));
    const kh = Math.max(64, Math.round(kw / aspect));
    if (!chromaCanvas) chromaCanvas = document.createElement("canvas");
    if (chromaCanvas.width !== kw || chromaCanvas.height !== kh) {
      chromaCanvas.width = kw;
      chromaCanvas.height = kh;
    }
    const cctx = chromaCanvas.getContext("2d", { willReadFrequently: true });
    if (cctx) {
      cctx.clearRect(0, 0, kw, kh);
      cctx.drawImage(source.el, 0, 0, kw, kh);
      try {
        const img = cctx.getImageData(0, 0, kw, kh);
        const [kr, kg, kb] = hexToRgb(overlay.chromaKey.color || "#00ff00");
        const thresh = (overlay.chromaKey.threshold ?? 0.35) * 441;
        const smooth = Math.max(8, (overlay.chromaKey.smoothness ?? 0.15) * 200);
        const data = img.data;
        for (let i = 0; i < data.length; i += 4) {
          const dr = data[i] - kr;
          const dg = data[i + 1] - kg;
          const db = data[i + 2] - kb;
          const dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist < thresh) {
            data[i + 3] = 0;
          } else if (dist < thresh + smooth) {
            data[i + 3] = Math.round(((dist - thresh) / smooth) * data[i + 3]);
          }
        }
        cctx.putImageData(img, 0, 0);
        drawEl = chromaCanvas;
      } catch {
        // Cross-origin fallback
      }
    }
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, overlay.opacity * anim.alpha));
  ctx.globalCompositeOperation = overlay.blendMode || "source-over";
  ctx.translate(overlay.x * w + anim.tx, overlay.y * h + anim.ty);
  ctx.rotate(((overlay.rotation + anim.rotDeg) * Math.PI) / 180);
  ctx.scale(anim.scale, anim.scale);

  // Shape masks
  if (overlay.mask === "circle") {
    const r = Math.min(targetW, targetH) * 0.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
  } else if (overlay.mask === "rounded") {
    const r = Math.min(targetW, targetH) * 0.14;
    const x = -targetW / 2;
    const y = -targetH / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + targetW, y, x + targetW, y + targetH, r);
    ctx.arcTo(x + targetW, y + targetH, x, y + targetH, r);
    ctx.arcTo(x, y + targetH, x, y, r);
    ctx.arcTo(x, y, x + targetW, y, r);
    ctx.closePath();
    ctx.clip();
  } else if (overlay.mask === "heart") {
    const s = Math.min(targetW, targetH) * 0.48;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.3, s * 0.1, -s * 1.1, -s * 1.0, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 1.1, -s * 1.0, s * 1.3, s * 0.1, 0, s * 0.85);
    ctx.closePath();
    ctx.clip();
  }

  ctx.drawImage(drawEl, -targetW / 2, -targetH / 2, targetW, targetH);
  ctx.restore();
}

/**
 * Draws a CapCut Video Effect layer (timed FX track).
 */
export function drawVideoEffectLayer(
  ctx: CanvasRenderingContext2D,
  effect: StudioEffectLayer,
  w: number,
  h: number,
  timeSec: number,
  accentHex: string
): void {
  if (timeSec < effect.startSec || timeSec > effect.startSec + effect.durationSec) return;
  const k = Math.max(0.05, Math.min(1, effect.intensity));
  const spd = Math.max(0.2, Math.min(3, effect.speed || 1));
  const t = (timeSec - effect.startSec) * spd;

  ctx.save();

  switch (effect.type) {
    case "film-grain":
      drawFilmGrain(ctx, w, h, 0.45 * k, t);
      break;

    case "vhs": {
      // Horizontal scanlines + subtle chromatic bands
      ctx.fillStyle = `rgba(0, 0, 0, ${(0.22 * k).toFixed(3)})`;
      const step = Math.max(3, Math.round(h / 180));
      for (let y = 0; y < h; y += step * 2) {
        ctx.fillRect(0, y, w, step * 0.65);
      }
      const barY = ((t * 220) % (h + 120)) - 60;
      const g = ctx.createLinearGradient(0, barY - 30, 0, barY + 30);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, `rgba(255,255,255,${(0.18 * k).toFixed(3)})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, barY - 30, w, 60);
      drawFilmGrain(ctx, w, h, 0.25 * k, t);
      break;
    }

    case "rgb-glitch": {
      const pulse = Math.sin(t * 24) > 0.45 ? 1 : 0.25;
      const shift = (w * 0.018) * k * pulse;
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = `rgba(255, 25, 85, ${(0.18 * k * pulse).toFixed(3)})`;
      ctx.fillRect(-shift, 0, w, h);
      ctx.fillStyle = `rgba(0, 235, 255, ${(0.18 * k * pulse).toFixed(3)})`;
      ctx.fillRect(shift, 0, w, h);
      // Glitch slices
      for (let i = 0; i < 6; i++) {
        const sy = ((Math.sin(t * 17 + i * 3.1) * 0.5 + 0.5) * h);
        const sh = (8 + (i % 4) * 10) * (h / 1080);
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(0, 255, 240, ${(0.28 * k * pulse).toFixed(3)})`
            : `rgba(255, 0, 120, ${(0.28 * k * pulse).toFixed(3)})`;
        ctx.fillRect(0, sy, w, sh);
      }
      break;
    }

    case "dreamy-glow": {
      ctx.globalCompositeOperation = "screen";
      const g = ctx.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.72);
      g.addColorStop(0, `rgba(255, 242, 224, ${(0.28 * k).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(245, 210, 185, ${(0.14 * k).toFixed(3)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "flash-beat": {
      const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2.5)), 6);
      ctx.fillStyle = `rgba(255, 255, 255, ${(beat * 0.55 * k).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "light-leak": {
      ctx.globalCompositeOperation = "screen";
      const cx = (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.2))) * w;
      const cy = (0.2 + 0.5 * (0.5 + 0.5 * Math.cos(t * 0.9))) * h;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.65);
      g.addColorStop(0, `rgba(255, 196, 118, ${(0.52 * k).toFixed(3)})`);
      g.addColorStop(0.4, `rgba(255, 118, 92, ${(0.26 * k).toFixed(3)})`);
      g.addColorStop(1, "rgba(255, 100, 50, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "sparkle-stars": {
      const count = 14;
      for (let i = 0; i < count; i++) {
        const seed = (i + 1) * 1.618;
        const x = ((seed * 41.7) % 1) * w;
        const y = ((seed * 23.9) % 1) * h;
        const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 4.2 + i * 2.3), 3);
        const sz = (w / 1080) * (10 + (i % 4) * 9) * k * (0.5 + 0.8 * tw);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 0.4 + i);
        ctx.fillStyle = `rgba(255, 248, 232, ${(tw * 0.9 * k).toFixed(3)})`;
        ctx.beginPath();
        for (let p = 0; p < 8; p++) {
          const r = p % 2 === 0 ? sz : sz * 0.18;
          const a = (p * Math.PI) / 4;
          if (p === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case "vignette-pulse": {
      const pulse = 0.55 + 0.45 * Math.sin(t * Math.PI * 2);
      const rad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.18, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.55);
      rad.addColorStop(0, "rgba(0,0,0,0)");
      rad.addColorStop(1, `rgba(0,0,0,${(0.75 * k * pulse).toFixed(3)})`);
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "tilt-shift": {
      const band = h * 0.24;
      const gTop = ctx.createLinearGradient(0, 0, 0, band);
      gTop.addColorStop(0, `rgba(8, 10, 16, ${(0.55 * k).toFixed(3)})`);
      gTop.addColorStop(1, "rgba(8, 10, 16, 0)");
      ctx.fillStyle = gTop;
      ctx.fillRect(0, 0, w, band);
      const gBot = ctx.createLinearGradient(0, h - band, 0, h);
      gBot.addColorStop(0, "rgba(8, 10, 16, 0)");
      gBot.addColorStop(1, `rgba(8, 10, 16, ${(0.55 * k).toFixed(3)})`);
      ctx.fillStyle = gBot;
      ctx.fillRect(0, h - band, w, band);
      break;
    }

    case "bw-film": {
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = `rgba(128, 128, 128, ${k.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      drawFilmGrain(ctx, w, h, 0.25 * k, t);
      break;
    }

    case "prism": {
      ctx.globalCompositeOperation = "screen";
      const g = ctx.createLinearGradient(0, 0, w, h);
      const shift = (0.5 + 0.5 * Math.sin(t * 1.4)) * 0.2;
      g.addColorStop(0, `rgba(255, 110, 199, ${(0.22 * k).toFixed(3)})`);
      g.addColorStop(Math.min(0.95, 0.45 + shift), `rgba(120, 219, 255, ${(0.2 * k).toFixed(3)})`);
      g.addColorStop(1, `rgba(255, 224, 130, ${(0.24 * k).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      break;
    }

    case "shimmer":
    default: {
      const count = 18;
      for (let i = 0; i < count; i++) {
        const seed = (i + 1) * 1.6180339;
        const bx = ((seed * 37.3) % 1) * w;
        const by = ((seed * 19.7) % 1) * h;
        const x = (bx + Math.sin(t * (0.7 + (i % 4) * 0.2) + seed * 10) * w * 0.03 + w) % w;
        const y = (by - t * (20 + (i % 5) * 9) + h * 10) % h;
        const pulse = (0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.9))) * k;
        const r = (w / 1080) * (5 + (i % 4) * 4.5);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
        g.addColorStop(0, rgba("#ffffff", pulse));
        g.addColorStop(0.5, rgba(accentHex, pulse * 0.6));
        g.addColorStop(1, rgba(accentHex, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

/**
 * Computes camera-shake pixel offset if an active camera-shake effect is running at timeSec.
 */
export function getCameraShakeOffset(
  effects: StudioEffectLayer[] | undefined,
  timeSec: number,
  w: number
): { dx: number; dy: number; rot: number } {
  if (!effects || effects.length === 0) return { dx: 0, dy: 0, rot: 0 };
  let dx = 0;
  let dy = 0;
  let rot = 0;
  for (const fx of effects) {
    if (fx.type !== "camera-shake") continue;
    if (timeSec < fx.startSec || timeSec > fx.startSec + fx.durationSec) continue;
    const t = (timeSec - fx.startSec) * (fx.speed || 1);
    const amp = (w * 0.016) * Math.max(0.1, fx.intensity);
    dx += Math.sin(t * 29) * amp;
    dy += Math.cos(t * 37) * amp;
    rot += Math.sin(t * 23) * 0.018 * fx.intensity;
  }
  return { dx, dy, rot };
}

/**
 * Draws a CapCut Multi-Layer Text or Caption block with animations, stroke, pill bg, glow, shadow.
 */
export function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: StudioTextLayer,
  w: number,
  h: number,
  timeSec: number,
  accentHex = "#d4b483"
): void {
  const localTime = timeSec - layer.startSec;
  if (localTime < 0 || localTime > layer.durationSec) return;
  const rawText = (layer.uppercase ? layer.text.toUpperCase() : layer.text).trim();
  if (!rawText) return;

  const scaleUnit = Math.min(w, h) / 1080;
  const fontSize = Math.max(12, layer.fontSize * scaleUnit);
  const animDur = Math.min(0.45, layer.durationSec * 0.35);
  const enterP = animDur > 0 ? easeOutQuint(Math.min(1, localTime / animDur)) : 1;
  const exitRem = layer.durationSec - localTime;
  const exitP = exitRem < 0.22 ? Math.max(0, exitRem / 0.22) : 1;

  let displayText = rawText;
  let tx = 0;
  let ty = 0;
  let animScale = 1;
  let alpha = layer.opacity * exitP;

  switch (layer.animation) {
    case "fade":
      alpha *= enterP;
      break;
    case "typewriter": {
      const charCount = Math.max(1, Math.ceil((localTime / Math.max(0.2, layer.durationSec * 0.7)) * rawText.length));
      displayText = rawText.slice(0, charCount);
      break;
    }
    case "pop": {
      const p = Math.min(1, localTime / Math.max(0.15, animDur));
      animScale = p < 0.65 ? (p / 0.65) * 1.15 : 1.15 - ((p - 0.65) / 0.35) * 0.15;
      alpha *= Math.min(1, p * 2.5);
      break;
    }
    case "slide-up":
      ty = (1 - enterP) * fontSize * 1.1;
      alpha *= enterP;
      break;
    case "slide-left":
      tx = (1 - enterP) * w * 0.18;
      alpha *= enterP;
      break;
    case "bounce": {
      const p = Math.min(1, localTime / 0.6);
      ty = -Math.abs(Math.sin(p * Math.PI * 2.5)) * fontSize * 0.55 * (1 - p);
      alpha *= Math.min(1, p * 3);
      break;
    }
    case "glow":
      alpha *= enterP;
      break;
    case "karaoke":
      alpha *= Math.min(1, localTime * 6);
      break;
    case "none":
    default:
      break;
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(layer.x * w + tx, layer.y * h + ty);
  ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
  ctx.scale(animScale, animScale);

  const fontWeight = layer.bold ? "700" : "400";
  const fontItalic = layer.italic ? "italic " : "";
  ctx.font = `${fontItalic}${fontWeight} ${fontSize}px ${getLayerFontFamily(layer.fontFamily)}`;
  ctx.textAlign = layer.align || "center";
  ctx.textBaseline = "middle";

  // Wrap lines cleanly within 86% of canvas width
  const maxWidth = w * 0.86;
  const rawLines = displayText.split("\n");
  const lines: string[] = [];
  for (const rl of rawLines) {
    const words = rl.split(/\s+/);
    let curr = "";
    for (const word of words) {
      const cand = curr ? `${curr} ${word}` : word;
      if (ctx.measureText(cand).width > maxWidth && curr) {
        lines.push(curr);
        curr = word;
      } else {
        curr = cand;
      }
    }
    if (curr) lines.push(curr);
  }
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const lineHeight = fontSize * 1.24;
  const totalH = lines.length * lineHeight;
  let widest = 0;
  for (const line of lines) {
    widest = Math.max(widest, ctx.measureText(line).width);
  }

  // Optional pill/box background
  if (layer.bgOpacity > 0.02) {
    const padX = fontSize * 0.5;
    const padY = fontSize * 0.3;
    const bx =
      layer.align === "left"
        ? -padX
        : layer.align === "right"
        ? -widest - padX
        : -widest / 2 - padX;
    const by = -totalH / 2 - padY;
    const bw = widest + padX * 2;
    const bh = totalH + padY * 2;
    const r = Math.min(20 * scaleUnit, bh * 0.35);

    ctx.fillStyle = rgba(layer.bgColor || "#000000", layer.bgOpacity);
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    ctx.arcTo(bx + bw, by, bx + bw, by + bh, r);
    ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
    ctx.arcTo(bx, by + bh, bx, by, r);
    ctx.arcTo(bx, by, bx + bw, by, r);
    ctx.closePath();
    ctx.fill();
  }

  if (layer.shadow || layer.animation === "glow" || layer.glowColor) {
    ctx.shadowColor =
      layer.animation === "glow"
        ? layer.glowColor || accentHex
        : layer.glowColor || "rgba(0,0,0,0.72)";
    ctx.shadowBlur =
      (layer.animation === "glow" ? 22 + Math.sin(localTime * 5) * 8 : 12) * scaleUnit;
    ctx.shadowOffsetY = layer.animation === "glow" ? 0 : 4 * scaleUnit;
  }

  // Karaoke word-by-word highlight
  if (layer.animation === "karaoke") {
    const allWords = displayText.split(/\s+/).filter(Boolean);
    const activeWordIdx = Math.min(
      allWords.length - 1,
      Math.floor((localTime / Math.max(0.2, layer.durationSec)) * allWords.length)
    );
    let globalIdx = 0;
    lines.forEach((line, li) => {
      const y = -totalH / 2 + (li + 0.5) * lineHeight;
      const lineWords = line.split(/\s+/).filter(Boolean);
      const lineWidth = ctx.measureText(line).width;
      const spaceW = ctx.measureText(" ").width;
      let cursorX =
        layer.align === "left" ? 0 : layer.align === "right" ? -lineWidth : -lineWidth / 2;
      ctx.textAlign = "left";
      for (const word of lineWords) {
        const ww = ctx.measureText(word).width;
        const isActive = globalIdx === activeWordIdx;
        if (isActive) {
          ctx.fillStyle = rgba(accentHex, 0.92);
          ctx.fillRect(cursorX - 6 * scaleUnit, y - fontSize * 0.56, ww + 12 * scaleUnit, fontSize * 1.12);
        }
        if (layer.strokeWidth > 0) {
          ctx.lineWidth = layer.strokeWidth * scaleUnit;
          ctx.strokeStyle = layer.strokeColor || "#000000";
          ctx.lineJoin = "round";
          ctx.strokeText(word, cursorX, y);
        }
        ctx.fillStyle = isActive ? "#0b0d14" : layer.color || "#ffffff";
        ctx.fillText(word, cursorX, y);
        cursorX += ww + spaceW;
        globalIdx++;
      }
    });
  } else {
    lines.forEach((line, li) => {
      const y = -totalH / 2 + (li + 0.5) * lineHeight;
      if (layer.strokeWidth > 0) {
        ctx.lineWidth = layer.strokeWidth * scaleUnit;
        ctx.strokeStyle = layer.strokeColor || "#000000";
        ctx.lineJoin = "round";
        ctx.strokeText(line, 0, y);
      }
      ctx.fillStyle = layer.color || "#ffffff";
      ctx.fillText(line, 0, y);
    });
  }

  ctx.restore();
}

/**
 * Draws a CapCut Sticker / Badge / Uploaded PNG Sticker layer.
 */
export function drawStickerLayer(
  ctx: CanvasRenderingContext2D,
  sticker: StudioStickerLayer,
  imageEl: HTMLImageElement | null,
  w: number,
  h: number,
  timeSec: number,
  accentHex = "#d4b483"
): void {
  const localTime = timeSec - sticker.startSec;
  if (localTime < 0 || localTime > sticker.durationSec) return;

  const scaleUnit = Math.min(w, h) / 1080;
  let animScale = 1;
  let ty = 0;
  let rotOffset = 0;
  let alpha = sticker.opacity;

  if (sticker.animation === "pop") {
    const p = Math.min(1, localTime / 0.35);
    animScale = p < 0.65 ? (p / 0.65) * 1.18 : 1.18 - ((p - 0.65) / 0.35) * 0.18;
    alpha *= Math.min(1, p * 3);
  } else if (sticker.animation === "float") {
    ty = Math.sin(localTime * 3.2) * 14 * scaleUnit;
  } else if (sticker.animation === "spin") {
    rotOffset = localTime * 90;
  } else if (sticker.animation === "pulse") {
    animScale = 1 + 0.09 * Math.sin(localTime * 5.5);
  } else if (sticker.animation === "bounce") {
    ty = -Math.abs(Math.sin(localTime * 5.2)) * 24 * scaleUnit;
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(sticker.x * w, sticker.y * h + ty);
  ctx.rotate(((sticker.rotation + rotOffset) * Math.PI) / 180);
  ctx.scale(sticker.scale * animScale, sticker.scale * animScale);

  if (sticker.kind === "image" && imageEl && imageEl.complete && imageEl.naturalWidth > 0) {
    const baseW = 220 * scaleUnit;
    const baseH = baseW * (imageEl.naturalHeight / imageEl.naturalWidth);
    ctx.drawImage(imageEl, -baseW / 2, -baseH / 2, baseW, baseH);
  } else if (sticker.kind === "badge") {
    const text = sticker.content || "NEW";
    const fontSize = 32 * scaleUnit;
    ctx.font = `700 ${fontSize}px "Jost", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(text).width;
    const bw = tw + 48 * scaleUnit;
    const bh = 68 * scaleUnit;
    const r = bh / 2;

    ctx.fillStyle = sticker.bgColor || accentHex;
    ctx.beginPath();
    ctx.moveTo(-bw / 2 + r, -bh / 2);
    ctx.arcTo(bw / 2, -bh / 2, bw / 2, bh / 2, r);
    ctx.arcTo(bw / 2, bh / 2, -bw / 2, bh / 2, r);
    ctx.arcTo(-bw / 2, bh / 2, -bw / 2, -bh / 2, r);
    ctx.arcTo(-bw / 2, -bh / 2, bw / 2, -bh / 2, r);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2.5 * scaleUnit;
    ctx.stroke();

    ctx.fillStyle = sticker.color || "#0b0d14";
    ctx.fillText(text, 0, 1 * scaleUnit);
  } else {
    // Emoji / Symbol sticker
    const fontSize = 110 * scaleUnit;
    ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sticker.content || "✨", 0, 0);
  }

  ctx.restore();
}
