"use client";

import { useEffect, useRef } from "react";
import { buildCssFilterString, drawVideoEffectLayer } from "@/lib/studio/capcutEffects";
import type { ColorGrade, VideoEffectType } from "@/lib/studio/types";

/**
 * Generates a rich, editorial studio beauty stock image on an offscreen canvas
 * (sunlit salon backdrop, warm porcelain skin tones, botanical emerald leaves,
 * deep espresso hair, rose blush/lip accents, gold hoop earring & soft bokeh)
 * so every Filter & Effect button previews highlights, shadows, saturation,
 * grain, glitch, light leaks, and B&W — with zero external network calls.
 */
let cachedStockCanvas: HTMLCanvasElement | null = null;

function getStockBeautyCanvas(): HTMLCanvasElement {
  if (cachedStockCanvas) return cachedStockCanvas;
  const w = 220;
  const h = 138;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  // Sunlit cream-champagne salon wall backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#f9efe4");
  bg.addColorStop(0.5, "#ebd2be");
  bg.addColorStop(1, "#bc917c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft architectural window shadow & warm sunbeam
  const sun = ctx.createRadialGradient(w * 0.2, h * 0.14, 6, w * 0.24, h * 0.2, w * 0.72);
  sun.addColorStop(0, "rgba(255, 252, 245, 0.95)");
  sun.addColorStop(0.45, "rgba(255, 236, 210, 0.42)");
  sun.addColorStop(1, "rgba(255, 220, 190, 0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Deep teal-navy ceramic vase (gives rich cool tones for filter contrast)
  const vaseGrad = ctx.createLinearGradient(w * 0.08, h * 0.65, w * 0.26, h);
  vaseGrad.addColorStop(0, "#3b6582");
  vaseGrad.addColorStop(1, "#1e3a52");
  ctx.fillStyle = vaseGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.16, h * 0.94, 28, 40, 0, 0, Math.PI * 2);
  ctx.fill();

  // Botanical eucalyptus / monstera leaves (vivid greens for saturation & hue checks)
  ctx.save();
  ctx.fillStyle = "#347259";
  ctx.beginPath();
  ctx.ellipse(w * 0.1, h * 0.56, 18, 8, -0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#529678";
  ctx.beginPath();
  ctx.ellipse(w * 0.22, h * 0.48, 16, 7, 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6fb194";
  ctx.beginPath();
  ctx.ellipse(w * 0.14, h * 0.37, 13, 5.5, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Luxury editorial beauty portrait silhouette
  // Rich espresso hair waves (deep shadow reference)
  const hairGrad = ctx.createRadialGradient(w * 0.54, h * 0.34, 6, w * 0.58, h * 0.48, 48);
  hairGrad.addColorStop(0, "#4a322a");
  hairGrad.addColorStop(0.55, "#2b1c17");
  hairGrad.addColorStop(1, "#180f0c");
  ctx.fillStyle = hairGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.58, h * 0.47, 36, 44, 0.05, 0, Math.PI * 2);
  ctx.fill();

  // Silk ivory shoulders/neckline + warm porcelain skin
  const skin = ctx.createRadialGradient(w * 0.55, h * 0.38, 4, w * 0.58, h * 0.46, 52);
  skin.addColorStop(0, "#fce4d2");
  skin.addColorStop(0.55, "#e2ab8a");
  skin.addColorStop(1, "#ab6f54");

  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(w * 0.58, h * 1.01, 56, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w * 0.52, h * 0.63, 25, 28);

  // Subtle cream silk collar drape
  ctx.fillStyle = "#faf5ee";
  ctx.beginPath();
  ctx.ellipse(w * 0.58, h * 1.12, 58, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Face oval with soft warm rim light
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(w * 0.58, h * 0.44, 24, 31, 0.03, 0, Math.PI * 2);
  ctx.fill();

  // Soft rose cheek blush (reveals warm/rose/cool color shifts immediately)
  const blushL = ctx.createRadialGradient(w * 0.51, h * 0.49, 1, w * 0.51, h * 0.49, 11);
  blushL.addColorStop(0, "rgba(222, 108, 124, 0.48)");
  blushL.addColorStop(1, "rgba(222, 108, 124, 0)");
  ctx.fillStyle = blushL;
  ctx.fillRect(w * 0.42, h * 0.38, 38, 26);

  const blushR = ctx.createRadialGradient(w * 0.65, h * 0.49, 1, w * 0.65, h * 0.49, 10);
  blushR.addColorStop(0, "rgba(222, 108, 124, 0.38)");
  blushR.addColorStop(1, "rgba(222, 108, 124, 0)");
  ctx.fillStyle = blushR;
  ctx.fillRect(w * 0.56, h * 0.38, 30, 26);

  // Feathered brows
  ctx.strokeStyle = "#3a251e";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.quadraticCurveTo(w * 0.52, h * 0.33, w * 0.555, h * 0.355);
  ctx.moveTo(w * 0.485, h * 0.36);
  ctx.quadraticCurveTo(w * 0.52, h * 0.33, w * 0.555, h * 0.355);
  ctx.moveTo(w * 0.605, h * 0.355);
  ctx.quadraticCurveTo(w * 0.64, h * 0.33, w * 0.675, h * 0.36);
  ctx.stroke();

  // Soft glam lash arcs
  ctx.strokeStyle = "#1b110e";
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(w * 0.52, h * 0.43, 5.8, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w * 0.64, h * 0.43, 5.8, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  // Satin rose-berry lips + tiny gloss highlight
  ctx.fillStyle = "#b84459";
  ctx.beginPath();
  ctx.ellipse(w * 0.58, h * 0.56, 7.6, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 240, 244, 0.65)";
  ctx.beginPath();
  ctx.ellipse(w * 0.57, h * 0.552, 2.8, 0.9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gold hoop earring
  ctx.strokeStyle = "#f2cf7e";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(w * 0.44, h * 0.57, 6.2, 0, Math.PI * 2);
  ctx.stroke();

  // Luxury glass perfume bottle on right for bright specular highlights
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.fillRect(w * 0.8, h * 0.58, 26, 40);
  ctx.fillStyle = "#d4a44a";
  ctx.fillRect(w * 0.86, h * 0.47, 14, 11);
  ctx.fillStyle = "rgba(244, 198, 118, 0.62)";
  ctx.fillRect(w * 0.82, h * 0.66, 22, 26);

  // Soft golden studio bokeh orbs
  const orbs = [
    [0.85, 0.2, 13, "rgba(255, 248, 228, 0.75)"],
    [0.74, 0.13, 7, "rgba(255, 232, 184, 0.7)"],
    [0.36, 0.19, 9, "rgba(255, 255, 255, 0.6)"],
  ] as const;
  for (const [ox, oy, r, col] of orbs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(w * ox, h * oy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  cachedStockCanvas = c;
  return c;
}

interface EffectPreviewThumbProps {
  mode: "filter" | "effect";
  colorGrade?: ColorGrade;
  effectType?: VideoEffectType;
  /** Effect or filter strength (0..1, default 0.92 for effects, 1 for filters) */
  intensity?: number;
  /** Animate effect live (e.g. while user hovers the button) */
  animate?: boolean;
  /** Optional user photo URL so swatches can preview on the user's own photo */
  customImageUrl?: string;
  /** Optional custom height class (defaults to h-[68px]) */
  heightClass?: string;
}

export function EffectPreviewThumb({
  mode,
  colorGrade = "natural",
  effectType,
  intensity,
  animate = false,
  customImageUrl,
  heightClass = "h-[68px]",
}: EffectPreviewThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const effStrength = intensity ?? (mode === "effect" ? 0.92 : 1);

    let resolvedSource: CanvasImageSource | null = null;
    let sourceW = w;
    let sourceH = h;

    const renderFrame = (timeSec: number) => {
      if (cancelled || !resolvedSource) return;
      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // Cover crop source cleanly into thumbnail
      const srcRatio = sourceW / Math.max(1, sourceH);
      const dstRatio = w / h;
      let sx = 0;
      let sy = 0;
      let cw = sourceW;
      let ch = sourceH;
      if (srcRatio > dstRatio) {
        cw = sourceH * dstRatio;
        sx = (sourceW - cw) / 2;
      } else {
        ch = sourceW / dstRatio;
        sy = (sourceH - ch) / 2;
      }

      if (mode === "filter") {
        ctx.filter = buildCssFilterString(colorGrade, effStrength);
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, 0, 0, w, h);
        ctx.filter = "none";
        ctx.restore();
        return;
      }

      // Effect mode — make every effect unmistakable right on the button
      if (effectType === "bw-film") {
        ctx.filter = `grayscale(${Math.round(effStrength * 100)}%) contrast(${(1 + 0.2 * effStrength).toFixed(2)})`;
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, 0, 0, w, h);
      } else if (effectType === "dreamy-glow") {
        ctx.filter = `brightness(${(1 + 0.1 * effStrength).toFixed(2)}) saturate(${(1 + 0.12 * effStrength).toFixed(2)})`;
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, 0, 0, w, h);
        ctx.save();
        ctx.globalAlpha = 0.38 * effStrength;
        ctx.filter = "blur(3px) brightness(1.18)";
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, 0, 0, w, h);
        ctx.restore();
      } else if (effectType === "camera-shake") {
        const dx = animate
          ? Math.sin(timeSec * 22) * 4.5 * effStrength
          : -3.5 * effStrength;
        const dy = animate
          ? Math.cos(timeSec * 19) * 2.5 * effStrength
          : -1.5 * effStrength;
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, dx - 4, dy - 3, w + 8, h + 6);
        ctx.globalAlpha = 0.42 * effStrength;
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, -dx - 2, -dy - 1, w + 6, h + 4);
        ctx.globalAlpha = 1;
      } else if (effectType === "tilt-shift") {
        // Sharp center band + blurred top & bottom for unmistakable focus framing
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, 0, 0, w, h);
        ctx.save();
        ctx.filter = `blur(${(2.4 * effStrength).toFixed(1)}px)`;
        ctx.beginPath();
        ctx.rect(0, 0, w, h * 0.27);
        ctx.rect(0, h * 0.73, w, h * 0.27);
        ctx.clip();
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, 0, 0, w, h);
        ctx.restore();
      } else {
        ctx.filter = "none";
        ctx.drawImage(resolvedSource, sx, sy, cw, ch, 0, 0, w, h);
      }
      ctx.filter = "none";

      if (effectType) {
        drawVideoEffectLayer(
          ctx,
          {
            id: "thumb",
            type: effectType,
            name: effectType,
            startSec: 0,
            durationSec: 4,
            intensity: effStrength,
            speed: 1,
          },
          w,
          h,
          timeSec,
          "#e6c88a"
        );
      }

      ctx.restore();
    };

    const startRender = (src: CanvasImageSource, sw: number, sh: number) => {
      resolvedSource = src;
      sourceW = sw;
      sourceH = sh;
      if (!animate || mode !== "effect") {
        renderFrame(1.35);
        return;
      }
      const startMs = performance.now();
      let lastTick = 0;
      const tick = (now: number) => {
        if (cancelled) return;
        // ~20fps is silky smooth for a small button thumbnail while staying super light on CPU
        if (now - lastTick >= 48) {
          lastTick = now;
          const elapsed = ((now - startMs) / 1000) % 4;
          renderFrame(elapsed);
        }
        rafId = requestAnimationFrame(tick);
      };
      renderFrame(1.35);
      rafId = requestAnimationFrame(tick);
    };

    if (customImageUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => startRender(img, img.naturalWidth || w, img.naturalHeight || h);
      img.onerror = () => {
        const stock = getStockBeautyCanvas();
        startRender(stock, stock.width, stock.height);
      };
      img.src = customImageUrl;
    } else {
      const stock = getStockBeautyCanvas();
      startRender(stock, stock.width, stock.height);
    }

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mode, colorGrade, effectType, intensity, animate, customImageUrl]);

  return (
    <canvas
      ref={canvasRef}
      width={180}
      height={112}
      className={`block ${heightClass} w-full rounded-lg object-cover bg-[#e9eef6]`}
    />
  );
}
