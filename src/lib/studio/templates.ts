import type {
  AspectRatio,
  ClipKeyframe,
  ComputedTimeline,
  ExportResolution,
  MotionStyle,
  SpeedCurveId,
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

/**
 * Returns exact pixel dimensions for any supported CapCut aspect ratio & export tier.
 */
export function getDimensionsForAspect(
  aspectRatio: AspectRatio = "9:16",
  resolution: ExportResolution = "1080p"
): [number, number] {
  const is720 = resolution === "720p" || resolution === "720x1280";
  switch (aspectRatio) {
    case "16:9":
      return is720 ? [1280, 720] : [1920, 1080];
    case "1:1":
      return is720 ? [720, 720] : [1080, 1080];
    case "4:5":
      return is720 ? [720, 900] : [1080, 1350];
    case "9:16":
    default:
      return is720 ? [720, 1280] : [1080, 1920];
  }
}

export function getPreviewDimensionsForAspect(aspectRatio: AspectRatio = "9:16"): [number, number] {
  switch (aspectRatio) {
    case "16:9":
      return [960, 540];
    case "1:1":
      return [720, 720];
    case "4:5":
      return [540, 675];
    case "9:16":
    default:
      return [540, 960];
  }
}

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
 * Evaluates a CapCut speed curve over normalized progress (0..1) and returns
 * the normalized source progress (0..1) scaled by baseSpeed.
 */
export function evaluateSpeedCurveProgress(
  curve: SpeedCurveId | undefined,
  progress: number
): number {
  const p = Math.max(0, Math.min(1, progress));
  switch (curve) {
    case "montage":
      // Fast start, slow middle highlight, fast exit
      return p < 0.25
        ? p * 1.6
        : p < 0.75
        ? 0.4 + (p - 0.25) * 0.4
        : 0.6 + (p - 0.75) * 1.6;
    case "hero":
      // Normal, dramatic slow-mo peak, fast finish
      return p < 0.3
        ? p * 1.2
        : p < 0.7
        ? 0.36 + (p - 0.3) * 0.35
        : 0.5 + (p - 0.7) * 1.667;
    case "bullet":
      // Super fast entry into crisp slow-mo hold
      return Math.pow(p, 0.55);
    case "jump-cut":
      // Snappy ramp bursts
      return Math.min(1, p + Math.sin(p * Math.PI * 4) * 0.04);
    case "flash-in":
      // Fast in, smooth settle
      return 1 - Math.pow(1 - p, 2.2);
    case "flash-out":
      // Smooth start, accelerate out
      return Math.pow(p, 2.2);
    case "normal":
    default:
      return p;
  }
}

/**
 * Computes source video timestamp for a clip at localTime, accounting for trimStart,
 * speed, speedCurve, and reverse playback.
 */
export function computeClipSourceVideoTime(
  clip: StudioClip,
  localTime: number,
  segDurationSec: number
): number {
  const speed = Math.max(0.25, Math.min(4, clip.speed ?? 1));
  const safeDur = Math.max(0.05, segDurationSec);
  const progress = Math.max(0, Math.min(1, localTime / safeDur));
  const curvedProgress = evaluateSpeedCurveProgress(clip.speedCurve, progress);
  const spanSec = safeDur * speed;
  const trimStart = Math.max(0, clip.trimStart || 0);
  const srcDur = clip.sourceDuration > 0 ? clip.sourceDuration : trimStart + spanSec;

  if (clip.reversed) {
    const endPos = Math.min(Math.max(0.05, srcDur - 0.04), trimStart + spanSec);
    return Math.max(trimStart, endPos - curvedProgress * Math.min(spanSec, endPos - trimStart));
  }
  return Math.max(0, Math.min(Math.max(0, srcDur - 0.04), trimStart + curvedProgress * spanSec));
}

export type ResolvedClipTransform = {
  scale: number;
  posX: number;
  posY: number;
  rotation: number;
  opacity: number;
};

/**
 * Interpolates CapCut diamond keyframes for a clip at normalized localRatio (0..1).
 * Falls back to clip's static transform properties if no keyframes exist.
 */
export function interpolateClipKeyframes(
  clip: StudioClip,
  localRatio: number
): ResolvedClipTransform {
  const base: ResolvedClipTransform = {
    scale: clip.scale ?? 1,
    posX: clip.posX ?? 0,
    posY: clip.posY ?? 0,
    rotation: clip.rotation ?? 0,
    opacity: clip.opacity ?? 1,
  };
  const kfs = clip.keyframes;
  if (!kfs || kfs.length === 0) return base;

  const sorted = [...kfs].sort((a, b) => a.timeRatio - b.timeRatio);
  const r = Math.max(0, Math.min(1, localRatio));
  if (r <= sorted[0].timeRatio) {
    const k = sorted[0];
    return { scale: k.scale, posX: k.posX, posY: k.posY, rotation: k.rotation, opacity: k.opacity };
  }
  if (r >= sorted[sorted.length - 1].timeRatio) {
    const k = sorted[sorted.length - 1];
    return { scale: k.scale, posX: k.posX, posY: k.posY, rotation: k.rotation, opacity: k.opacity };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a: ClipKeyframe = sorted[i];
    const b: ClipKeyframe = sorted[i + 1];
    if (r >= a.timeRatio && r <= b.timeRatio) {
      const span = Math.max(0.0001, b.timeRatio - a.timeRatio);
      const t = easeInOutCubic((r - a.timeRatio) / span);
      return {
        scale: a.scale + (b.scale - a.scale) * t,
        posX: a.posX + (b.posX - a.posX) * t,
        posY: a.posY + (b.posY - a.posY) * t,
        rotation: a.rotation + (b.rotation - a.rotation) * t,
        opacity: a.opacity + (b.opacity - a.opacity) * t,
      };
    }
  }
  return base;
}

/**
 * Computes the ideal automatic total duration (seconds) based on clips, template, and music.
 */
export function resolveTargetDuration(
  project: Pick<
    StudioProject,
    | "clips"
    | "templateId"
    | "timingMode"
    | "durationSec"
    | "music"
    | "branding"
    | "useManualTimeline"
  >
): number {
  if (project.useManualTimeline && project.clips.length > 0) {
    const sumClips = project.clips.reduce(
      (sum, c) =>
        sum +
        Math.max(
          0.4,
          c.durationSec ??
            (c.kind === "video" && c.sourceDuration > 0
              ? Math.min(10, Math.max(1.5, (c.sourceDuration - (c.trimStart || 0)) / (c.speed || 1)))
              : 3.2)
        ),
      0
    );
    const outro = project.branding.showOutroCard ? OUTRO_DURATION_SEC : 0;
    return Math.max(1, Math.min(180, Number((sumClips + outro).toFixed(2))));
  }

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
 * Builds the deterministic timeline for both live preview and MP4 rendering.
 * Supports both automatic template pacing and CapCut per-clip manual timeline editing.
 */
export function computeTimeline(
  project: Pick<
    StudioProject,
    | "clips"
    | "templateId"
    | "timingMode"
    | "durationSec"
    | "music"
    | "branding"
    | "useManualTimeline"
    | "fps"
  >
): ComputedTimeline {
  const fps = project.fps ?? REEL_FPS;
  const clips = project.clips;
  const segments: TimelineSegment[] = [];

  if (clips.length === 0) {
    const total = resolveTargetDuration(project);
    segments.push({
      kind: "outro",
      startSec: 0,
      endSec: total,
      durationSec: total,
      transitionInSec: 0,
    });
    return { totalDurationSec: total, segments, fps };
  }

  // Manual CapCut timeline mode: every clip honours its own durationSec & per-cut transition
  if (project.useManualTimeline) {
    let cursor = 0;
    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      const dur = Math.max(
        0.4,
        clip.durationSec ??
          (clip.kind === "video" && clip.sourceDuration > 0
            ? Math.min(10, Math.max(1.5, (clip.sourceDuration - (clip.trimStart || 0)) / (clip.speed || 1)))
            : 3.2)
      );
      const segStart = cursor;
      const segEnd = Number((cursor + dur).toFixed(3));
      const transStyle = clip.transitionIn;
      const transDur =
        i === 0 || transStyle === "none"
          ? 0
          : Math.min(clip.transitionDurationSec ?? 0.55, dur * 0.45);
      segments.push({
        kind: "clip",
        clipIndex: i,
        startSec: segStart,
        endSec: segEnd,
        durationSec: dur,
        transitionInSec: transDur,
        transitionStyle: transStyle,
        motion: resolveClipMotion(clip, i),
      });
      cursor = segEnd;
    }

    if (project.branding.showOutroCard) {
      const outroDur = OUTRO_DURATION_SEC;
      segments.push({
        kind: "outro",
        startSec: cursor,
        endSec: Number((cursor + outroDur).toFixed(3)),
        durationSec: outroDur,
        transitionInSec: 0.55,
      });
      cursor = Number((cursor + outroDur).toFixed(3));
    }

    return { totalDurationSec: Math.max(0.5, cursor), segments, fps };
  }

  const total = resolveTargetDuration(project);
  const meta = getTemplateMeta(project.templateId);
  const includeOutro = project.branding.showOutroCard && total >= 6;
  const outroDur = includeOutro ? Math.min(OUTRO_DURATION_SEC, total * 0.28) : 0;
  const contentBudget = Math.max(2, total - outroDur);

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
        const actualDur = segEnd - segStart;
        const transStyle = clips[i].transitionIn;
        const customTrans = clips[i].transitionDurationSec;
        segments.push({
          kind: "clip",
          clipIndex: i,
          startSec: segStart,
          endSec: segEnd,
          durationSec: actualDur,
          transitionInSec:
            transStyle === "none"
              ? 0
              : Math.min(customTrans ?? transitionSec, actualDur * 0.35),
          transitionStyle: transStyle,
          motion: resolveClipMotion(clips[i], i),
        });
        cursor = segEnd;
      }
    }
  } else {
    const weights = clips.map((c) => (c.kind === "video" && c.sourceDuration > 2 ? 1.2 : 1));
    const sumWeights = weights.reduce((a, b) => a + b, 0);

    for (let i = 0; i < clips.length; i++) {
      const dur = (contentBudget * weights[i]) / sumWeights;
      const segStart = cursor;
      const segEnd = i === clips.length - 1 ? contentBudget : cursor + dur;
      const actualDur = segEnd - segStart;
      const transStyle = clips[i].transitionIn;
      const customTrans = clips[i].transitionDurationSec;
      segments.push({
        kind: "clip",
        clipIndex: i,
        startSec: segStart,
        endSec: segEnd,
        durationSec: actualDur,
        transitionInSec:
          i === 0 || transStyle === "none"
            ? 0
            : Math.min(customTrans ?? 0.65, actualDur * 0.35),
        transitionStyle: transStyle,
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
    fps,
  };
}

/**
 * Splits the clip at the given timeline timestamp into two sequential clips (CapCut Split tool).
 * Automatically freezes existing clip durations into manual timeline mode so nothing shifts.
 */
export function splitClipAtTime(
  project: StudioProject,
  timeSec: number
): { project: StudioProject; newClipId: string } | null {
  const tl = computeTimeline(project);
  const seg = tl.segments.find(
    (s) => s.kind === "clip" && timeSec > s.startSec + 0.25 && timeSec < s.endSec - 0.25
  );
  if (!seg || seg.kind !== "clip") return null;

  // Materialize current durations on all clips before splitting
  const segDurByClipIndex = new Map<number, number>();
  for (const s of tl.segments) {
    if (s.kind === "clip") segDurByClipIndex.set(s.clipIndex, s.durationSec);
  }

  const targetClip = project.clips[seg.clipIndex];
  if (!targetClip) return null;

  const firstDur = Number((timeSec - seg.startSec).toFixed(2));
  const secondDur = Number((seg.endSec - timeSec).toFixed(2));
  if (firstDur < 0.25 || secondDur < 0.25) return null;

  const speed = Math.max(0.25, Math.min(4, targetClip.speed ?? 1));
  const newClipId = `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const firstClip: StudioClip = {
    ...targetClip,
    durationSec: firstDur,
  };

  const secondTrimStart =
    targetClip.kind === "video"
      ? Math.min(
          Math.max(0, targetClip.sourceDuration - 0.1),
          (targetClip.trimStart || 0) + firstDur * speed
        )
      : 0;

  const secondClip: StudioClip = {
    ...targetClip,
    id: newClipId,
    name: `${targetClip.name.replace(/ \(pt 2\)$/, "")} (pt 2)`,
    durationSec: secondDur,
    trimStart: Number(secondTrimStart.toFixed(2)),
    transitionIn: "none",
    keyframes: undefined,
  };

  const nextClips: StudioClip[] = [];
  project.clips.forEach((c, idx) => {
    if (idx === seg.clipIndex) {
      nextClips.push(firstClip, secondClip);
    } else {
      nextClips.push({
        ...c,
        durationSec: c.durationSec ?? Number((segDurByClipIndex.get(idx) ?? 3).toFixed(2)),
      });
    }
  });

  return {
    newClipId,
    project: {
      ...project,
      useManualTimeline: true,
      clips: nextClips,
      updatedAt: Date.now(),
    },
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
    const sw = safeSrcH * targetRatio;
    const sx = (safeSrcW - sw) / 2;
    return { sx, sy: 0, sw, sh: safeSrcH };
  }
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
    name: "Untitled Project",
    updatedAt: Date.now(),
    templateId,
    aspectRatio: "9:16",
    fps: 30,
    canvasBgMode: "blur",
    canvasBgColor: meta.defaults.backgroundColor,
    filterIntensity: 1,
    adjustments: {},
    clips: [],
    overlays: [],
    textLayers: [],
    stickers: [],
    effects: [],
    audioTracks: [],
    music: null,
    logo: null,
    keepClipAudio: false,
    timingMode: "auto",
    durationSec: 12,
    transition: meta.defaults.transition,
    motionIntensity: meta.defaults.motionIntensity,
    colorGrade: meta.defaults.colorGrade,
    useManualTimeline: false,
    showTemplateText: true,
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
