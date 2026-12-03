import type {
  ComputedTimeline,
  MotionStyle,
  StudioBranding,
  StudioClip,
  StudioProject,
  StudioTemplateMeta,
  TemplateId,
  TimelineSegment,
} from "./types";

export const REEL_FPS = 30;
export const MIN_REEL_DURATION = 5;
export const MAX_REEL_DURATION = 60;
export const OUTRO_DURATION_SEC = 2.4;

export const STUDIO_TEMPLATES: StudioTemplateMeta[] = [
  {
    id: "midnight-editorial",
    name: "Midnight Editorial",
    tagline: "Obsidian & champagne gold framing with slow cinematic push-ins.",
    badge: "Signature",
    isBeforeAfter: false,
    recommendedClips: "1–6 photos or clips",
    previewGradient: ["#07090f", "#141d2e", "#d4b483"],
    defaults: {
      transition: "crossfade",
      motionIntensity: "cinematic",
      colorGrade: "midnight-luxe",
      accentColor: "#d4b483",
      backgroundColor: "#080b12",
      textColor: "#f8f6f1",
      fontStyle: "editorial",
      showFrameBorder: true,
      showShimmer: true,
      showOutroCard: true,
    },
  },
  {
    id: "before-after-reveal",
    name: "Before & After Curtain",
    tagline: "Glowing gold wipe reveals the finished transformation seamlessly.",
    badge: "Before & After",
    isBeforeAfter: true,
    recommendedClips: "2+ photos or clips",
    previewGradient: ["#0b0e16", "#232a3b", "#e3c593"],
    defaults: {
      transition: "dip-gold",
      motionIntensity: "subtle",
      colorGrade: "warm-champagne",
      accentColor: "#e2c391",
      backgroundColor: "#0a0c12",
      textColor: "#ffffff",
      fontStyle: "editorial",
      showFrameBorder: true,
      showShimmer: true,
      showOutroCard: true,
    },
  },
  {
    id: "before-after-split",
    name: "Before & After Split",
    tagline: "Dual-frame luxury comparison with crisp Before & After labels.",
    badge: "Before & After",
    isBeforeAfter: true,
    recommendedClips: "2+ photos or clips",
    previewGradient: ["#0e1118", "#1e293b", "#cbd5e1"],
    defaults: {
      transition: "crossfade",
      motionIntensity: "subtle",
      colorGrade: "editorial-contrast",
      accentColor: "#d6dce5",
      backgroundColor: "#090b10",
      textColor: "#f8fafc",
      fontStyle: "modern",
      showFrameBorder: true,
      showShimmer: false,
      showOutroCard: true,
    },
  },
  {
    id: "service-spotlight",
    name: "Treatment & Price Card",
    tagline: "Frosted luxury glass card showcasing service name, price & booking link.",
    badge: "Bookings",
    isBeforeAfter: false,
    recommendedClips: "1–5 photos or clips",
    previewGradient: ["#0c1322", "#1e3a5f", "#c9d6ea"],
    defaults: {
      transition: "zoom-dissolve",
      motionIntensity: "cinematic",
      colorGrade: "midnight-luxe",
      accentColor: "#d8c3a5",
      backgroundColor: "#09101d",
      textColor: "#f8f9fb",
      fontStyle: "editorial",
      showFrameBorder: false,
      showShimmer: true,
      showOutroCard: true,
    },
  },
  {
    id: "champagne-montage",
    name: "Champagne Montage",
    tagline: "Smooth rhythmic showcase with alternating pans & warm film finish.",
    badge: "Multi-Clip",
    isBeforeAfter: false,
    recommendedClips: "3–8 photos or clips",
    previewGradient: ["#1c1512", "#3a2a21", "#e5c8a0"],
    defaults: {
      transition: "wipe-left",
      motionIntensity: "dynamic",
      colorGrade: "warm-champagne",
      accentColor: "#e5c8a0",
      backgroundColor: "#14100d",
      textColor: "#fffaf2",
      fontStyle: "classic",
      showFrameBorder: false,
      showShimmer: true,
      showOutroCard: true,
    },
  },
  {
    id: "rose-glow",
    name: "Soft Rose Atelier",
    tagline: "Warm pearl & rose-gold editorial style with gentle luminous glow.",
    badge: "Soft Luxe",
    isBeforeAfter: false,
    recommendedClips: "1–6 photos or clips",
    previewGradient: ["#2a1d21", "#5a3c43", "#f0cfd5"],
    defaults: {
      transition: "crossfade",
      motionIntensity: "subtle",
      colorGrade: "rose-film",
      accentColor: "#e8b4bc",
      backgroundColor: "#1b1316",
      textColor: "#fff8f9",
      fontStyle: "editorial",
      showFrameBorder: true,
      showShimmer: true,
      showOutroCard: true,
    },
  },
];

export type LuxuryPalette = {
  id: string;
  name: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
};

export const LUXURY_PALETTES: LuxuryPalette[] = [
  {
    id: "midnight-gold",
    name: "Midnight Gold",
    accentColor: "#d4b483",
    backgroundColor: "#080b12",
    textColor: "#f8f6f1",
  },
  {
    id: "obsidian-silver",
    name: "Obsidian Silver",
    accentColor: "#d6dce5",
    backgroundColor: "#07080b",
    textColor: "#f1f4f8",
  },
  {
    id: "royal-navy",
    name: "Royal Navy",
    accentColor: "#c9d6ea",
    backgroundColor: "#0e1d34",
    textColor: "#ffffff",
  },
  {
    id: "rose-champagne",
    name: "Rose Champagne",
    accentColor: "#e8b4bc",
    backgroundColor: "#1b1316",
    textColor: "#fff8f9",
  },
  {
    id: "espresso-cream",
    name: "Espresso Cream",
    accentColor: "#e5c8a0",
    backgroundColor: "#16110e",
    textColor: "#fffaf2",
  },
];

export function getTemplateMeta(id: TemplateId): StudioTemplateMeta {
  return STUDIO_TEMPLATES.find((t) => t.id === id) ?? STUDIO_TEMPLATES[0];
}

export function applyTemplateToProject(
  project: StudioProject,
  templateId: TemplateId
): StudioProject {
  const tpl = getTemplateMeta(templateId);
  return {
    ...project,
    templateId,
    updatedAt: Date.now(),
    transition: tpl.defaults.transition,
    motionIntensity: tpl.defaults.motionIntensity,
    colorGrade: tpl.defaults.colorGrade,
    branding: {
      ...project.branding,
      accentColor: tpl.defaults.accentColor,
      backgroundColor: tpl.defaults.backgroundColor,
      textColor: tpl.defaults.textColor,
      fontStyle: tpl.defaults.fontStyle,
      showFrameBorder: tpl.defaults.showFrameBorder,
      showShimmer: tpl.defaults.showShimmer,
      showOutroCard: tpl.defaults.showOutroCard,
    },
  };
}

export function clampDuration(sec: number): number {
  if (!Number.isFinite(sec)) return 12;
  return Math.max(MIN_REEL_DURATION, Math.min(MAX_REEL_DURATION, Math.round(sec)));
}

const AUTO_MOTIONS: Exclude<MotionStyle, "auto">[] = [
  "zoom-in",
  "pan-right",
  "zoom-out",
  "pan-left",
];

export function resolveClipMotion(
  clip: StudioClip | undefined,
  index: number
): Exclude<MotionStyle, "auto"> {
  if (!clip || clip.motion === "auto") {
    return AUTO_MOTIONS[index % AUTO_MOTIONS.length];
  }
  return clip.motion;
}

/**
 * Computes the ideal automatic total duration (seconds) based on clips, template, and music.
 */
export function resolveTargetDuration(project: Pick<
  StudioProject,
  "clips" | "templateId" | "timingMode" | "durationSec" | "music" | "branding"
>): number {
  if (project.timingMode === "custom") {
    return clampDuration(project.durationSec);
  }
  if (project.timingMode === "match-music" && project.music && project.music.duration > 0) {
    const remaining = Math.max(
      MIN_REEL_DURATION,
      project.music.duration - Math.max(0, project.music.startOffset)
    );
    return clampDuration(Math.min(30, remaining));
  }
  if (project.timingMode === "beat-sync" && project.music?.detectedBpm) {
    const beatSec = 60 / project.music.detectedBpm;
    const barsPerClip = 2; // 8 beats per visual beat unit
    const clipUnit = Math.max(1.8, Math.min(4.5, beatSec * 4 * barsPerClip));
    const count = Math.max(1, project.clips.length);
    const outro = project.branding.showOutroCard ? OUTRO_DURATION_SEC : 0;
    return clampDuration(count * clipUnit + outro);
  }

  // "auto" smart timing based on template & clip count
  const meta = getTemplateMeta(project.templateId);
  const outro = project.branding.showOutroCard ? OUTRO_DURATION_SEC : 0;
  const clipCount = project.clips.length;
  if (clipCount === 0) return clampDuration(9);

  if (meta.isBeforeAfter && clipCount >= 2) {
    const extraClips = Math.max(0, clipCount - 2);
    return clampDuration(6.2 + extraClips * 2.8 + outro);
  }

  const perClip = project.templateId === "champagne-montage" ? 2.6 : 3.4;
  return clampDuration(clipCount * perClip + outro);
}

/**
 * Builds the deterministic timeline for both live preview and 1080×1920 MP4 rendering.
 */
export function computeTimeline(
  project: Pick<
    StudioProject,
    "clips" | "templateId" | "timingMode" | "durationSec" | "music" | "branding"
  >
): ComputedTimeline {
  const total = resolveTargetDuration(project);
  const meta = getTemplateMeta(project.templateId);
  const segments: TimelineSegment[] = [];

  const includeOutro = project.branding.showOutroCard && total >= 6;
  const outroDur = includeOutro ? Math.min(OUTRO_DURATION_SEC, total * 0.28) : 0;
  const contentBudget = Math.max(2, total - outroDur);

  const clips = project.clips;
  if (clips.length === 0) {
    segments.push({
      kind: "outro",
      startSec: 0,
      endSec: total,
      durationSec: total,
      transitionInSec: 0,
    });
    return { totalDurationSec: total, segments, fps: REEL_FPS };
  }

  let cursor = 0;

  if (meta.isBeforeAfter && clips.length >= 2) {
    const extraCount = clips.length - 2;
    const baWeight = 2.1;
    const totalWeight = baWeight + extraCount;
    const baDur = (contentBudget * baWeight) / totalWeight;
    const transitionSec = Math.min(0.65, baDur * 0.18);

    segments.push({
      kind: "before-after",
      beforeIndex: 0,
      afterIndex: 1,
      mode: project.templateId === "before-after-split" ? "split" : "curtain",
      startSec: 0,
      endSec: baDur,
      durationSec: baDur,
      transitionInSec: 0,
    });
    cursor = baDur;

    if (extraCount > 0) {
      const eachDur = (contentBudget - baDur) / extraCount;
      for (let i = 2; i < clips.length; i++) {
        const segStart = cursor;
        const segEnd = i === clips.length - 1 ? contentBudget : cursor + eachDur;
        segments.push({
          kind: "clip",
          clipIndex: i,
          startSec: segStart,
          endSec: segEnd,
          durationSec: segEnd - segStart,
          transitionInSec: Math.min(transitionSec, (segEnd - segStart) * 0.25),
          motion: resolveClipMotion(clips[i], i),
        });
        cursor = segEnd;
      }
    }
  } else {
    // Weight video clips slightly longer when mixed with photos if sourceDuration is available
    const weights = clips.map((c) => (c.kind === "video" && c.sourceDuration > 2 ? 1.2 : 1));
    const sumWeights = weights.reduce((a, b) => a + b, 0);

    for (let i = 0; i < clips.length; i++) {
      const dur = (contentBudget * weights[i]) / sumWeights;
      const segStart = cursor;
      const segEnd = i === clips.length - 1 ? contentBudget : cursor + dur;
      const actualDur = segEnd - segStart;
      segments.push({
        kind: "clip",
        clipIndex: i,
        startSec: segStart,
        endSec: segEnd,
        durationSec: actualDur,
        transitionInSec: i === 0 ? 0 : Math.min(0.65, actualDur * 0.25),
        motion: resolveClipMotion(clips[i], i),
      });
      cursor = segEnd;
    }
  }

  if (includeOutro && outroDur > 0.5) {
    segments.push({
      kind: "outro",
      startSec: contentBudget,
      endSec: total,
      durationSec: outroDur,
      transitionInSec: Math.min(0.6, outroDur * 0.3),
    });
  }

  return {
    totalDurationSec: total,
    segments,
    fps: REEL_FPS,
  };
}

/**
 * Computes source cover-crop rectangle so any aspect ratio fills targetW x targetH cleanly.
 */
export function computeCoverCrop(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number
): { sx: number; sy: number; sw: number; sh: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const srcRatio = safeSrcW / safeSrcH;
  const targetRatio = targetW / targetH;

  if (srcRatio > targetRatio) {
    // Wider than 9:16: crop left & right
    const sw = safeSrcH * targetRatio;
    const sx = (safeSrcW - sw) / 2;
    return { sx, sy: 0, sw, sh: safeSrcH };
  }
  // Taller than 9:16: crop top & bottom
  const sh = safeSrcW / targetRatio;
  const sy = (safeSrcH - sh) / 2;
  return { sx: 0, sy, sw: safeSrcW, sh };
}

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutQuint(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 5);
}

export function createDefaultProject(opts?: {
  brandName?: string;
  handle?: string;
  bookingUrl?: string;
  templateId?: TemplateId;
  brandingOverride?: Partial<StudioBranding>;
}): StudioProject {
  const templateId = opts?.templateId ?? "midnight-editorial";
  const meta = getTemplateMeta(templateId);
  const handleRaw = (opts?.handle ?? "").trim();
  const handle = handleRaw
    ? handleRaw.startsWith("@")
      ? handleRaw
      : `@${handleRaw.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "")}`
    : "@bebeautybar";

  return {
    id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: "Untitled Reel",
    updatedAt: Date.now(),
    templateId,
    clips: [],
    music: null,
    logo: null,
    keepClipAudio: false,
    timingMode: "auto",
    durationSec: 12,
    transition: meta.defaults.transition,
    motionIntensity: meta.defaults.motionIntensity,
    colorGrade: meta.defaults.colorGrade,
    text: {
      eyebrow: "BE BEAUTY BAR",
      headline: "Effortless Luxury",
      subheadline: "Bespoke beauty crafted to perfection",
      priceBadge: "",
      ctaText: "Book online at bbbar.co.uk",
      beforeLabel: "BEFORE",
      afterLabel: "AFTER",
    },
    branding: {
      brandName: opts?.brandName?.trim() || "Be Beauty Bar",
      handle,
      bookingUrl: opts?.bookingUrl?.trim() || "bbbar.co.uk",
      accentColor: meta.defaults.accentColor,
      backgroundColor: meta.defaults.backgroundColor,
      textColor: meta.defaults.textColor,
      fontStyle: meta.defaults.fontStyle,
      logoPosition: "top",
      logoOpacity: 0.9,
      logoScale: 1,
      showFrameBorder: meta.defaults.showFrameBorder,
      showShimmer: meta.defaults.showShimmer,
      showOutroCard: meta.defaults.showOutroCard,
      ...opts?.brandingOverride,
    },
  };
}
