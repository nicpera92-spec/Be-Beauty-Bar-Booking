import { snapClipsToBeats } from "./beatSync";
import { getTemplateMeta } from "./templates";
import type {
  AutoEditVibeId,
  ColorGrade,
  MotionIntensity,
  MotionStyle,
  SfxPresetId,
  StudioClip,
  StudioEffectLayer,
  StudioProject,
  StudioServiceOption,
  StudioTextLayer,
  TemplateId,
  TransitionStyle,
} from "./types";

export type AutoEditVibeMeta = {
  id: AutoEditVibeId;
  name: string;
  tagline: string;
  badge: string;
  templateId: TemplateId;
  colorGrade: ColorGrade;
  filterIntensity: number;
  motionIntensity: MotionIntensity;
  defaultTransition: TransitionStyle;
  baseClipDurationSec: number;
  beatsPerCut: 2 | 4;
  accentSfx: SfxPresetId;
  gradient: [string, string];
  defaultHookText: string;
};

export const AUTO_EDIT_VIBES: AutoEditVibeMeta[] = [
  {
    id: "luxury-glow",
    name: "Luxury Glow",
    tagline: "Smooth cinematic zooms, warm gold shimmer & booking outro.",
    badge: "Signature",
    templateId: "midnight-editorial",
    colorGrade: "midnight-luxe",
    filterIntensity: 0.75,
    motionIntensity: "cinematic",
    defaultTransition: "crossfade",
    baseClipDurationSec: 2.6,
    beatsPerCut: 4,
    accentSfx: "shimmer-chime",
    gradient: ["#1e293b", "#d4b483"],
    defaultHookText: "EFFORTLESS LUXURY",
  },
  {
    id: "fast-montage",
    name: "Fast Montage",
    tagline: "Crisp rhythmic cuts for nails, lashes & behind-the-scenes clips.",
    badge: "Trending",
    templateId: "champagne-montage",
    colorGrade: "warm-champagne",
    filterIntensity: 0.8,
    motionIntensity: "dynamic",
    defaultTransition: "whip-blur",
    baseClipDurationSec: 1.7,
    beatsPerCut: 2,
    accentSfx: "whoosh",
    gradient: ["#3a2a21", "#e5c8a0"],
    defaultHookText: "FRESH SET ENERGY",
  },
  {
    id: "before-after",
    name: "Before & After",
    tagline: "Glowing gold wipe reveal from Before to finished After look.",
    badge: "Transformation",
    templateId: "before-after-reveal",
    colorGrade: "warm-champagne",
    filterIntensity: 0.72,
    motionIntensity: "subtle",
    defaultTransition: "wipe-left",
    baseClipDurationSec: 2.8,
    beatsPerCut: 4,
    accentSfx: "sparkle-sweep",
    gradient: ["#1e293b", "#e2c391"],
    defaultHookText: "THE REVEAL",
  },
  {
    id: "treatment-spotlight",
    name: "Treatment Card",
    tagline: "Highlights a salon service, process shots & booking QR end card.",
    badge: "Bookings",
    templateId: "service-spotlight",
    colorGrade: "clear-glow",
    filterIntensity: 0.7,
    motionIntensity: "cinematic",
    defaultTransition: "zoom-dissolve",
    baseClipDurationSec: 2.6,
    beatsPerCut: 4,
    accentSfx: "shimmer-chime",
    gradient: ["#0c1322", "#38bdf8"],
    defaultHookText: "SIGNATURE TREATMENT",
  },
  {
    id: "soft-rose",
    name: "Soft Rose",
    tagline: "Luminous soft-peach beauty finish with gentle dissolves.",
    badge: "Soft Luxe",
    templateId: "rose-glow",
    colorGrade: "rose-film",
    filterIntensity: 0.75,
    motionIntensity: "subtle",
    defaultTransition: "light-leak",
    baseClipDurationSec: 2.7,
    beatsPerCut: 4,
    accentSfx: "sparkle-sweep",
    gradient: ["#4c1d34", "#f0cfd5"],
    defaultHookText: "SOFT LUXE GLOW",
  },
  {
    id: "beat-drop",
    name: "Beat Drop",
    tagline: "High-energy zoom & light-leak cuts designed to lock onto music.",
    badge: "Music",
    templateId: "champagne-montage",
    colorGrade: "crisp-studio",
    filterIntensity: 0.85,
    motionIntensity: "dynamic",
    defaultTransition: "zoom-dissolve",
    baseClipDurationSec: 1.5,
    beatsPerCut: 2,
    accentSfx: "bass-drop",
    gradient: ["#312e81", "#ec4899"],
    defaultHookText: "GLOW UP",
  },
];

export function getAutoEditVibe(id: AutoEditVibeId): AutoEditVibeMeta {
  return AUTO_EDIT_VIBES.find((v) => v.id === id) ?? AUTO_EDIT_VIBES[0];
}

const MOTION_CYCLE: Exclude<MotionStyle, "auto">[] = [
  "zoom-in",
  "pan-right",
  "zoom-out",
  "pan-left",
];

/**
 * Builds a complete, immediately playable, fully editable Reel montage from clips + a vibe.
 * Preserves the user's logo placement (default top-left) and clean brand-card default (off).
 */
export function buildAutoEditProject(
  project: StudioProject,
  options: {
    vibeId: AutoEditVibeId;
    clips?: StudioClip[];
    service?: StudioServiceOption | null;
    includeText?: boolean;
    includeEffect?: boolean;
    includeOutroQr?: boolean;
    snapToMusicBeat?: boolean;
  }
): {
  project: StudioProject;
  vibe: AutoEditVibeMeta;
  clipCount: number;
  beatSnapped: boolean;
  heroCutSec: number;
} {
  const vibe = getAutoEditVibe(options.vibeId);
  const tpl = getTemplateMeta(vibe.templateId);
  const sourceClips = (options.clips ?? project.clips).filter((c) => !c.isPlaceholder);

  // Build paced clips mapped to the vibe's template slots (no empty placeholders left behind)
  let runningSec = 0;
  let heroCutSec = 0;

  const builtClips: StudioClip[] = sourceClips.map((clip, idx) => {
    const slot = tpl.slots[idx];
    const targetDur = slot?.durationSec ?? vibe.baseClipDurationSec;
    const speed = Math.max(0.25, Math.min(4, clip.speed ?? 1));

    let durationSec = targetDur;
    let trimStart = clip.trimStart || 0;

    if (clip.kind === "video" && clip.sourceDuration > 0.5) {
      // Skip initial camera wobble on longer raw phone recordings (>6s) when not already trimmed
      if (trimStart === 0 && clip.sourceDuration > 6 && clip.sourceDuration - targetDur > 1.5) {
        trimStart = Number(Math.min(1.1, clip.sourceDuration * 0.12).toFixed(2));
      }
      const avail = Math.max(0.5, (clip.sourceDuration - trimStart) / speed);
      durationSec = Number(Math.max(0.7, Math.min(targetDur, avail)).toFixed(2));
    } else {
      durationSec = Number(Math.max(0.8, targetDur).toFixed(2));
    }

    const transitionIn: TransitionStyle =
      idx === 0
        ? "none"
        : slot?.transitionIn && slot.transitionIn !== "none"
        ? slot.transitionIn
        : vibe.defaultTransition;

    const transitionDurationSec =
      idx === 0
        ? 0
        : Number(
            Math.min(slot?.transitionDurationSec ?? 0.5, durationSec * 0.42).toFixed(2)
          );

    const motion: MotionStyle = slot?.motion ?? MOTION_CYCLE[idx % MOTION_CYCLE.length];

    // Capture the reveal cut (second clip) for optional SFX accent placement
    if (idx === 1) {
      heroCutSec = Number(runningSec.toFixed(2));
    }
    runningSec += durationSec;

    return {
      ...clip,
      isPlaceholder: false,
      slotLabel: slot?.label ?? clip.slotLabel,
      durationSec,
      trimStart,
      motion,
      transitionIn,
      transitionDurationSec,
      animIn: idx === 0 ? slot?.animIn ?? "fade-in" : clip.animIn,
      caption:
        vibe.id === "before-after"
          ? idx === 0
            ? "BEFORE"
            : idx === 1
            ? "AFTER"
            : clip.caption
          : slot?.caption ?? clip.caption,
    };
  });

  // Replace previous template-generated text & effects while preserving user-authored layers
  const userTextLayers = (project.textLayers ?? []).filter((t) => !t.templateGenerated);
  const userEffects = (project.effects ?? []).filter((e) => !e.templateGenerated);
  const stamp = Date.now().toString(36);

  const generatedTextLayers: StudioTextLayer[] = [];
  if (options.includeText !== false && builtClips.length > 0) {
    const openerText = options.service
      ? options.service.name.toUpperCase()
      : vibe.defaultHookText;
    const firstDur = Math.min(2.6, Math.max(1.2, (builtClips[0]?.durationSec ?? 2.2) - 0.15));

    generatedTextLayers.push({
      id: `auto-txt-1-${stamp}`,
      text: openerText,
      startSec: 0.15,
      durationSec: Number(firstDur.toFixed(2)),
      x: 0.5,
      y: 0.76,
      fontFamily: vibe.templateId === "champagne-montage" ? "modern" : "editorial",
      fontSize: openerText.length > 20 ? 48 : 58,
      bold: true,
      italic: false,
      uppercase: true,
      letterSpacing: 3,
      align: "center",
      color: tpl.defaults.textColor,
      strokeColor: "#000000",
      strokeWidth: 0,
      bgColor: tpl.defaults.backgroundColor,
      bgOpacity: 0.48,
      shadow: true,
      rotation: 0,
      opacity: 1,
      animation: vibe.id === "fast-montage" || vibe.id === "beat-drop" ? "pop" : "slide-up",
      templateGenerated: true,
    });

    if (options.service && options.service.price > 0 && runningSec >= 3.2) {
      const badgeStart = Math.max(1.2, runningSec - Math.min(2.6, builtClips[builtClips.length - 1]?.durationSec ?? 2.2));
      const badgeDur = Math.max(1.2, Math.min(2.4, runningSec - badgeStart - 0.1));
      generatedTextLayers.push({
        id: `auto-txt-2-${stamp}`,
        text: `£${options.service.price.toFixed(0)} · ${options.service.durationMin} MINS`,
        startSec: Number(badgeStart.toFixed(2)),
        durationSec: Number(badgeDur.toFixed(2)),
        x: 0.5,
        y: 0.77,
        fontFamily: "modern",
        fontSize: 44,
        bold: true,
        italic: false,
        uppercase: true,
        letterSpacing: 2.5,
        align: "center",
        color: tpl.defaults.backgroundColor,
        strokeColor: "#000000",
        strokeWidth: 0,
        bgColor: tpl.defaults.accentColor,
        bgOpacity: 0.92,
        shadow: true,
        rotation: 0,
        opacity: 1,
        animation: "pop",
        templateGenerated: true,
      });
    }
  }

  // Subtle hero finish effect
  const generatedEffects: StudioEffectLayer[] = [];
  if (options.includeEffect !== false && builtClips.length > 0) {
    const fxStart = Math.max(0, runningSec - Math.min(3.0, runningSec * 0.45));
    const fxDur = Math.max(1.2, runningSec - fxStart);
    generatedEffects.push({
      id: `auto-fx-${stamp}`,
      type:
        vibe.id === "beat-drop"
          ? "flash-beat"
          : vibe.id === "soft-rose"
          ? "dreamy-glow"
          : vibe.id === "before-after"
          ? "light-leak"
          : "shimmer",
      name:
        vibe.id === "beat-drop"
          ? "Beat Flash"
          : vibe.id === "soft-rose"
          ? "Dreamy Bloom"
          : vibe.id === "before-after"
          ? "Warm Light Leak"
          : "Gold Shimmer",
      startSec: Number(fxStart.toFixed(2)),
      durationSec: Number(fxDur.toFixed(2)),
      intensity: vibe.id === "beat-drop" ? 0.55 : 0.48,
      speed: 1,
      templateGenerated: true,
    });
  }

  let nextProject: StudioProject = {
    ...project,
    templateId: vibe.templateId,
    useManualTimeline: true,
    clips: builtClips,
    transition: vibe.defaultTransition,
    motionIntensity: vibe.motionIntensity,
    colorGrade: vibe.colorGrade,
    filterIntensity: vibe.filterIntensity,
    // Keep the clean default (no forced bottom brand card)
    showTemplateText: false,
    text: {
      ...project.text,
      headline: options.service ? options.service.name : project.text.headline,
      subheadline: options.service
        ? `${options.service.category} · ${options.service.durationMin} mins`
        : project.text.subheadline,
      priceBadge:
        options.service && options.service.price > 0
          ? `£${options.service.price.toFixed(0)}`
          : project.text.priceBadge,
    },
    branding: {
      ...project.branding,
      accentColor: tpl.defaults.accentColor,
      backgroundColor: tpl.defaults.backgroundColor,
      textColor: tpl.defaults.textColor,
      fontStyle: tpl.defaults.fontStyle,
      showFrameBorder: false,
      showShimmer: tpl.defaults.showShimmer,
      showOutroCard: true,
      showOutroQr: options.includeOutroQr ?? project.branding.showOutroQr ?? true,
    },
    textLayers: [...userTextLayers, ...generatedTextLayers],
    effects: [...userEffects, ...generatedEffects],
    updatedAt: Date.now(),
  };

  let beatSnapped = false;
  if (options.snapToMusicBeat !== false && nextProject.music && builtClips.length > 0) {
    const snapped = snapClipsToBeats(nextProject, vibe.beatsPerCut, {
      applyPunchyTransitions: vibe.id === "beat-drop" || vibe.id === "fast-montage",
    });
    if (snapped) {
      nextProject = snapped.project;
      beatSnapped = true;
      if (nextProject.clips.length >= 2) {
        heroCutSec = Number((nextProject.clips[0].durationSec ?? heroCutSec).toFixed(2));
      }
    }
  }

  return {
    project: nextProject,
    vibe,
    clipCount: builtClips.length,
    beatSnapped,
    heroCutSec,
  };
}
