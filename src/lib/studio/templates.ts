import type {
  AspectRatio,
  ClipKeyframe,
  ComputedTimeline,
  ExportResolution,
  MotionStyle,
  SpeedCurveId,
  StudioBranding,
  StudioClip,
  StudioEffectLayer,
  StudioProject,
  StudioTemplateMeta,
  StudioTemplatePreset,
  StudioTextLayer,
  TemplateId,
  TemplateSlotSpec,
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
    recommendedClips: "4 slots · 13.4s",
    previewGradient: ["#07090f", "#141d2e", "#d4b483"],
    defaults: {
      transition: "crossfade",
      motionIntensity: "cinematic",
      colorGrade: "natural",
      accentColor: "#d4b483",
      backgroundColor: "#080b12",
      textColor: "#f8f6f1",
      fontStyle: "editorial",
      showFrameBorder: true,
      showShimmer: false,
      showOutroCard: true,
    },
    slots: [
      {
        label: "Opening Hook",
        hint: "Portrait or studio intro",
        durationSec: 2.6,
        transitionIn: "none",
        motion: "zoom-in",
        animIn: "fade-in",
      },
      {
        label: "Detail Close-Up",
        hint: "Close-up of the work",
        durationSec: 2.4,
        transitionIn: "crossfade",
        transitionDurationSec: 0.55,
        motion: "pan-right",
      },
      {
        label: "Process / Motion",
        hint: "Short video or angle",
        durationSec: 2.8,
        transitionIn: "dip-gold",
        transitionDurationSec: 0.5,
        motion: "zoom-out",
      },
      {
        label: "Hero Finish",
        hint: "Final reveal shot",
        durationSec: 3.2,
        transitionIn: "zoom-dissolve",
        transitionDurationSec: 0.6,
        motion: "zoom-in",
      },
    ],
    presetText: {
      eyebrow: "BE BEAUTY BAR",
      headline: "Effortless Luxury",
      subheadline: "Bespoke beauty crafted to perfection",
      ctaText: "Book online at bbbar.co.uk",
    },
    presetTextLayers: [
      {
        text: "EFFORTLESS LUXURY",
        startSec: 0.2,
        durationSec: 2.3,
        x: 0.5,
        y: 0.78,
        fontFamily: "editorial",
        fontSize: 64,
        bold: true,
        uppercase: true,
        letterSpacing: 4,
        color: "#f8f6f1",
        bgColor: "#080b12",
        bgOpacity: 0.45,
        animation: "fade",
      },
      {
        text: "CRAFTED TO PERFECTION",
        startSec: 7.9,
        durationSec: 2.9,
        x: 0.5,
        y: 0.8,
        fontFamily: "editorial",
        fontSize: 54,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#d4b483",
        bgColor: "#080b12",
        bgOpacity: 0.5,
        animation: "slide-up",
      },
    ],
    presetEffects: [],
  },
  {
    id: "before-after-reveal",
    name: "Before & After Curtain",
    tagline: "Glowing gold wipe reveals the finished transformation seamlessly.",
    badge: "Before & After",
    isBeforeAfter: true,
    recommendedClips: "3 slots · 11.2s",
    previewGradient: ["#0b0e16", "#232a3b", "#e3c593"],
    defaults: {
      transition: "wipe-left",
      motionIntensity: "subtle",
      colorGrade: "natural",
      accentColor: "#e2c391",
      backgroundColor: "#0a0c12",
      textColor: "#ffffff",
      fontStyle: "editorial",
      showFrameBorder: true,
      showShimmer: false,
      showOutroCard: true,
    },
    slots: [
      {
        label: "Before",
        hint: "Before photo or clip",
        durationSec: 2.6,
        transitionIn: "none",
        motion: "zoom-in",
        caption: "BEFORE",
      },
      {
        label: "After Reveal",
        hint: "Finished transformation",
        durationSec: 3.4,
        transitionIn: "wipe-left",
        transitionDurationSec: 0.75,
        motion: "zoom-out",
        caption: "AFTER",
      },
      {
        label: "Close-Up Glow",
        hint: "Detail shot of result",
        durationSec: 2.8,
        transitionIn: "dip-gold",
        transitionDurationSec: 0.55,
        motion: "pan-right",
      },
    ],
    presetText: {
      eyebrow: "TRANSFORMATION",
      headline: "The Reveal",
      subheadline: "Before & after magic",
      beforeLabel: "BEFORE",
      afterLabel: "AFTER",
    },
    presetTextLayers: [
      {
        text: "THE TRANSFORMATION",
        startSec: 0.2,
        durationSec: 2.2,
        x: 0.5,
        y: 0.8,
        fontFamily: "editorial",
        fontSize: 58,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#ffffff",
        bgColor: "#0a0c12",
        bgOpacity: 0.5,
        animation: "fade",
      },
      {
        text: "GLOW UP COMPLETE",
        startSec: 2.9,
        durationSec: 2.8,
        x: 0.5,
        y: 0.8,
        fontFamily: "editorial",
        fontSize: 60,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#e2c391",
        glowColor: "#e2c391",
        bgColor: "#0a0c12",
        bgOpacity: 0.45,
        animation: "pop",
      },
    ],
    presetEffects: [],
  },
  {
    id: "before-after-split",
    name: "Before & After Split",
    tagline: "Crisp luxury comparison with bold Before & After labels.",
    badge: "Before & After",
    isBeforeAfter: true,
    recommendedClips: "3 slots · 11.0s",
    previewGradient: ["#0e1118", "#1e293b", "#cbd5e1"],
    defaults: {
      transition: "slide-left",
      motionIntensity: "subtle",
      colorGrade: "natural",
      accentColor: "#d6dce5",
      backgroundColor: "#090b10",
      textColor: "#f8fafc",
      fontStyle: "modern",
      showFrameBorder: true,
      showShimmer: false,
      showOutroCard: true,
    },
    slots: [
      {
        label: "Before",
        hint: "Starting look",
        durationSec: 2.5,
        transitionIn: "none",
        motion: "zoom-in",
        caption: "BEFORE",
      },
      {
        label: "The Result",
        hint: "After photo or clip",
        durationSec: 3.3,
        transitionIn: "slide-left",
        transitionDurationSec: 0.5,
        motion: "zoom-out",
        caption: "AFTER",
      },
      {
        label: "Final Angle",
        hint: "Second angle or smile",
        durationSec: 2.8,
        transitionIn: "crossfade",
        transitionDurationSec: 0.5,
        motion: "pan-left",
      },
    ],
    presetText: {
      eyebrow: "BEFORE & AFTER",
      headline: "Fresh Result",
      subheadline: "Precision beauty tailored to you",
      beforeLabel: "BEFORE",
      afterLabel: "AFTER",
    },
    presetTextLayers: [
      {
        text: "BEFORE & AFTER",
        startSec: 0.2,
        durationSec: 2.1,
        x: 0.5,
        y: 0.8,
        fontFamily: "modern",
        fontSize: 58,
        bold: true,
        uppercase: true,
        letterSpacing: 4,
        color: "#f8fafc",
        bgColor: "#090b10",
        bgOpacity: 0.55,
        animation: "slide-up",
      },
      {
        text: "FRESH RESULT",
        startSec: 2.8,
        durationSec: 2.8,
        x: 0.5,
        y: 0.8,
        fontFamily: "modern",
        fontSize: 60,
        bold: true,
        uppercase: true,
        letterSpacing: 4,
        color: "#ffffff",
        bgColor: "#1e293b",
        bgOpacity: 0.65,
        animation: "pop",
      },
    ],
    presetEffects: [],
  },
  {
    id: "service-spotlight",
    name: "Treatment & Price Card",
    tagline: "Luxury spotlight showcasing your service, process & booking CTA.",
    badge: "Bookings",
    isBeforeAfter: false,
    recommendedClips: "3 slots · 11.2s",
    previewGradient: ["#0c1322", "#1e3a5f", "#c9d6ea"],
    defaults: {
      transition: "zoom-dissolve",
      motionIntensity: "cinematic",
      colorGrade: "natural",
      accentColor: "#d8c3a5",
      backgroundColor: "#09101d",
      textColor: "#f8f9fb",
      fontStyle: "editorial",
      showFrameBorder: false,
      showShimmer: false,
      showOutroCard: true,
    },
    slots: [
      {
        label: "Treatment Intro",
        hint: "Client or studio shot",
        durationSec: 2.6,
        transitionIn: "none",
        motion: "zoom-in",
      },
      {
        label: "In Action",
        hint: "Treatment in progress",
        durationSec: 3.0,
        transitionIn: "zoom-dissolve",
        transitionDurationSec: 0.55,
        motion: "pan-right",
      },
      {
        label: "Finished Look",
        hint: "Hero final result",
        durationSec: 3.2,
        transitionIn: "light-leak",
        transitionDurationSec: 0.6,
        motion: "zoom-out",
      },
    ],
    presetText: {
      eyebrow: "TREATMENT SPOTLIGHT",
      headline: "Signature Service",
      subheadline: "Book your appointment online",
      ctaText: "Book online at bbbar.co.uk",
    },
    presetTextLayers: [
      {
        text: "SIGNATURE TREATMENT",
        startSec: 0.2,
        durationSec: 2.3,
        x: 0.5,
        y: 0.78,
        fontFamily: "editorial",
        fontSize: 58,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#f8f9fb",
        bgColor: "#09101d",
        bgOpacity: 0.5,
        animation: "fade",
      },
      {
        text: "BOOK YOUR SPOT",
        startSec: 5.8,
        durationSec: 2.8,
        x: 0.5,
        y: 0.8,
        fontFamily: "modern",
        fontSize: 52,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#09101d",
        bgColor: "#d8c3a5",
        bgOpacity: 0.92,
        animation: "slide-up",
      },
    ],
    presetEffects: [],
  },
  {
    id: "champagne-montage",
    name: "Champagne Montage",
    tagline: "Fast rhythmic 5-clip showcase with energetic cuts & warm film finish.",
    badge: "Multi-Clip",
    isBeforeAfter: false,
    recommendedClips: "5 slots · 11.9s",
    previewGradient: ["#1c1512", "#3a2a21", "#e5c8a0"],
    defaults: {
      transition: "wipe-left",
      motionIntensity: "dynamic",
      colorGrade: "natural",
      accentColor: "#e5c8a0",
      backgroundColor: "#14100d",
      textColor: "#fffaf2",
      fontStyle: "classic",
      showFrameBorder: false,
      showShimmer: false,
      showOutroCard: true,
    },
    slots: [
      {
        label: "Hook",
        hint: "Fast attention opener",
        durationSec: 1.8,
        transitionIn: "none",
        motion: "zoom-in",
      },
      {
        label: "Prep",
        hint: "Tools or prep clip",
        durationSec: 1.8,
        transitionIn: "wipe-left",
        transitionDurationSec: 0.4,
        motion: "pan-right",
      },
      {
        label: "Action",
        hint: "Mid-treatment clip",
        durationSec: 1.9,
        transitionIn: "whip-blur",
        transitionDurationSec: 0.35,
        motion: "zoom-out",
      },
      {
        label: "Detail",
        hint: "Close-up texture/shine",
        durationSec: 1.8,
        transitionIn: "slide-left",
        transitionDurationSec: 0.4,
        motion: "pan-left",
      },
      {
        label: "Finale",
        hint: "Best finished shot",
        durationSec: 2.2,
        transitionIn: "light-leak",
        transitionDurationSec: 0.5,
        motion: "zoom-in",
      },
    ],
    presetText: {
      eyebrow: "BEHIND THE SCENES",
      headline: "Behind the Glow",
      subheadline: "Every detail matters",
      ctaText: "Book online at bbbar.co.uk",
    },
    presetTextLayers: [
      {
        text: "BEHIND THE GLOW",
        startSec: 0.15,
        durationSec: 1.6,
        x: 0.5,
        y: 0.78,
        fontFamily: "classic",
        fontSize: 60,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#fffaf2",
        bgColor: "#14100d",
        bgOpacity: 0.5,
        animation: "pop",
      },
      {
        text: "TAP LINK TO BOOK",
        startSec: 7.4,
        durationSec: 2.0,
        x: 0.5,
        y: 0.8,
        fontFamily: "modern",
        fontSize: 48,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#14100d",
        bgColor: "#e5c8a0",
        bgOpacity: 0.92,
        animation: "slide-up",
      },
    ],
    presetEffects: [],
  },
  {
    id: "rose-glow",
    name: "Soft Rose Atelier",
    tagline: "Warm pearl & rose-gold editorial style with gentle luminous glow.",
    badge: "Soft Luxe",
    isBeforeAfter: false,
    recommendedClips: "4 slots · 13.2s",
    previewGradient: ["#2a1d21", "#5a3c43", "#f0cfd5"],
    defaults: {
      transition: "crossfade",
      motionIntensity: "subtle",
      colorGrade: "natural",
      accentColor: "#e8b4bc",
      backgroundColor: "#1b1316",
      textColor: "#fff8f9",
      fontStyle: "editorial",
      showFrameBorder: true,
      showShimmer: false,
      showOutroCard: true,
    },
    slots: [
      {
        label: "Soft Intro",
        hint: "Gentle studio or portrait",
        durationSec: 2.6,
        transitionIn: "none",
        motion: "zoom-in",
      },
      {
        label: "Glow Detail",
        hint: "Close-up beauty detail",
        durationSec: 2.6,
        transitionIn: "crossfade",
        transitionDurationSec: 0.6,
        motion: "pan-left",
      },
      {
        label: "Movement",
        hint: "Slow clip or hair/lash turn",
        durationSec: 2.6,
        transitionIn: "light-leak",
        transitionDurationSec: 0.6,
        motion: "zoom-out",
      },
      {
        label: "Final Portrait",
        hint: "Luminous final look",
        durationSec: 3.0,
        transitionIn: "crossfade",
        transitionDurationSec: 0.6,
        motion: "zoom-in",
      },
    ],
    presetText: {
      eyebrow: "ROSE ATELIER",
      headline: "Soft Luxe Glow",
      subheadline: "Timeless beauty, effortlessly yours",
      ctaText: "Book online at bbbar.co.uk",
    },
    presetTextLayers: [
      {
        text: "SOFT LUXE GLOW",
        startSec: 0.2,
        durationSec: 2.3,
        x: 0.5,
        y: 0.78,
        fontFamily: "editorial",
        fontSize: 60,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#fff8f9",
        bgColor: "#1b1316",
        bgOpacity: 0.45,
        animation: "fade",
      },
      {
        text: "TIMELESS BEAUTY",
        startSec: 7.9,
        durationSec: 2.7,
        x: 0.5,
        y: 0.8,
        fontFamily: "editorial",
        fontSize: 58,
        bold: true,
        uppercase: true,
        letterSpacing: 3,
        color: "#f0cfd5",
        glowColor: "#e8b4bc",
        bgColor: "#1b1316",
        bgOpacity: 0.4,
        animation: "glow",
      },
    ],
    presetEffects: [],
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

export function getTemplateTotalDuration(tpl: StudioTemplateMeta): number {
  const slotsDur = tpl.slots.reduce((sum, s) => sum + s.durationSec, 0);
  const outro = tpl.defaults.showOutroCard ? OUTRO_DURATION_SEC : 0;
  return Number((slotsDur + outro).toFixed(1));
}

export function createPlaceholderClip(
  slot: TemplateSlotSpec,
  index: number,
  templateId: TemplateId
): StudioClip {
  return {
    id: `slot-${templateId}-${index + 1}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    kind: "image",
    name: slot.label,
    mimeType: "",
    blob: new Blob([]),
    objectUrl: "",
    width: 1080,
    height: 1920,
    sourceDuration: 0,
    trimStart: 0,
    motion: slot.motion ?? "auto",
    caption: slot.caption,
    durationSec: slot.durationSec,
    speed: 1,
    transitionIn: index === 0 ? "none" : slot.transitionIn,
    transitionDurationSec: index === 0 ? 0 : slot.transitionDurationSec ?? 0.55,
    animIn: slot.animIn,
    isPlaceholder: true,
    slotLabel: slot.label,
    slotHint: slot.hint,
  };
}

/**
 * Places an incoming photo or video clip into an allocated template slot while keeping
 * the slot's duration, transition, motion, and styling. Automatically fits/trims video clips.
 */
export function fillTemplateSlot(slot: StudioClip, incoming: StudioClip): StudioClip {
  const slotDur = Math.max(0.4, slot.durationSec ?? 3);
  let speed = 1;
  if (incoming.kind === "video" && incoming.sourceDuration > 0 && incoming.sourceDuration < slotDur) {
    speed = Math.max(0.5, Number((incoming.sourceDuration / slotDur).toFixed(2)));
  }

  return {
    ...slot,
    kind: incoming.kind,
    name: incoming.name,
    mimeType: incoming.mimeType,
    blob: incoming.blob,
    objectUrl: incoming.objectUrl,
    width: incoming.width,
    height: incoming.height,
    sourceDuration: incoming.sourceDuration,
    trimStart: 0,
    durationSec: slotDur,
    speed,
    speedCurve: "normal",
    reversed: false,
    isPlaceholder: false,
  };
}

/**
 * Empties a filled template slot back into a tappable placeholder while keeping its timing and transition.
 */
export function clearTemplateSlot(slot: StudioClip): StudioClip {
  return {
    ...slot,
    kind: "image",
    name: slot.slotLabel || slot.name || "Empty Slot",
    mimeType: "",
    blob: new Blob([]),
    objectUrl: "",
    width: 1080,
    height: 1920,
    sourceDuration: 0,
    trimStart: 0,
    speed: 1,
    speedCurve: "normal",
    reversed: false,
    isPlaceholder: true,
  };
}

/**
 * Builds a CapCut-style pre-timed template timeline with placeholder slots, transitions,
 * preset text layers, and preset effects. Any existing real clips auto-fill the slots in order.
 */
export function applyTemplateTimeline(
  project: StudioProject,
  templateId: TemplateId
): StudioProject {
  const tpl = getTemplateMeta(templateId);
  const existingReal = project.clips.filter((c) => !c.isPlaceholder);

  const slottedClips: StudioClip[] = tpl.slots.map((slotSpec, idx) => {
    const placeholder = createPlaceholderClip(slotSpec, idx, templateId);
    const existing = existingReal[idx];
    return existing ? fillTemplateSlot(placeholder, existing) : placeholder;
  });

  if (existingReal.length > tpl.slots.length) {
    for (const extra of existingReal.slice(tpl.slots.length)) {
      slottedClips.push({
        ...extra,
        durationSec:
          extra.durationSec ??
          (extra.kind === "video" && extra.sourceDuration > 0
            ? Number(Math.min(5, Math.max(1.5, extra.sourceDuration)).toFixed(1))
            : 3),
        transitionIn: extra.transitionIn ?? tpl.defaults.transition,
        transitionDurationSec: extra.transitionDurationSec ?? 0.5,
      });
    }
  }

  const userTextLayers = (project.textLayers ?? []).filter((l) => !l.templateGenerated);
  const templateTextLayers: StudioTextLayer[] = tpl.presetTextLayers.map((spec, idx) => ({
    id: `tpl-tx-${templateId}-${idx + 1}-${Date.now().toString(36)}`,
    text: spec.text,
    startSec: spec.startSec,
    durationSec: spec.durationSec,
    x: spec.x,
    y: spec.y,
    fontFamily: spec.fontFamily,
    fontSize: spec.fontSize,
    bold: spec.bold ?? true,
    italic: spec.italic ?? false,
    uppercase: spec.uppercase ?? true,
    letterSpacing: spec.letterSpacing ?? 2,
    align: "center",
    color: spec.color,
    strokeColor: spec.strokeColor ?? "#000000",
    strokeWidth: spec.strokeWidth ?? 0,
    bgColor: spec.bgColor ?? tpl.defaults.backgroundColor,
    bgOpacity: spec.bgOpacity ?? 0,
    shadow: true,
    glowColor: spec.glowColor,
    rotation: 0,
    opacity: 1,
    animation: spec.animation,
    templateGenerated: true,
  }));

  const userEffects = (project.effects ?? []).filter((fx) => !fx.templateGenerated);
  const templateEffects: StudioEffectLayer[] = tpl.presetEffects.map((spec, idx) => ({
    id: `tpl-fx-${templateId}-${idx + 1}-${Date.now().toString(36)}`,
    type: spec.type,
    name: spec.name,
    startSec: spec.startSec,
    durationSec: spec.durationSec,
    intensity: spec.intensity,
    speed: spec.speed,
    templateGenerated: true,
  }));

  return {
    ...applyTemplateToProject(project, templateId),
    useManualTimeline: true,
    showTemplateText: false,
    canvasBgColor: tpl.defaults.backgroundColor,
    clips: slottedClips,
    text: {
      ...project.text,
      ...tpl.presetText,
      ctaText:
        project.branding.bookingUrl && tpl.presetText.ctaText
          ? `Book online at ${project.branding.bookingUrl}`
          : tpl.presetText.ctaText ?? project.text.ctaText,
    },
    textLayers: [...templateTextLayers, ...userTextLayers],
    effects: [...templateEffects, ...userEffects],
  };
}

/**
 * Inserts uploaded media into a targeted slot (and/or any remaining empty template slots in order),
 * appending any extra files to the end of the timeline.
 */
export function applyClipsToProjectSlots(
  project: StudioProject,
  incomingClips: StudioClip[],
  targetSlotId?: string
): {
  project: StudioProject;
  selectedClipId: string | null;
  filledCount: number;
  appendedCount: number;
} {
  if (incomingClips.length === 0) {
    return { project, selectedClipId: null, filledCount: 0, appendedCount: 0 };
  }

  const nextClips = [...project.clips];
  const queue = [...incomingClips];
  let selectedClipId: string | null = null;
  let filledCount = 0;
  let appendedCount = 0;

  if (targetSlotId) {
    const idx = nextClips.findIndex((c) => c.id === targetSlotId);
    if (idx !== -1 && queue.length > 0) {
      const next = queue.shift()!;
      nextClips[idx] = fillTemplateSlot(nextClips[idx], next);
      selectedClipId = nextClips[idx].id;
      filledCount++;
    }
  }

  // Fill remaining empty placeholder slots in timeline order
  for (let i = 0; i < nextClips.length && queue.length > 0; i++) {
    if (nextClips[i].isPlaceholder) {
      const next = queue.shift()!;
      nextClips[i] = fillTemplateSlot(nextClips[i], next);
      if (!selectedClipId) selectedClipId = nextClips[i].id;
      filledCount++;
    }
  }

  // Append any remaining clips to the end of the timeline completely untouched (no forced transitions/motion/filters)
  for (const extra of queue) {
    const extraTrans = extra.transitionIn ?? "none";
    const prepared: StudioClip = {
      ...extra,
      ...(project.useManualTimeline
        ? {
            durationSec:
              extra.durationSec ??
              (extra.kind === "video" && extra.sourceDuration > 0
                ? Number(Math.min(10, Math.max(1.5, extra.sourceDuration)).toFixed(1))
                : 3.0),
          }
        : {}),
      transitionIn: extraTrans,
      transitionDurationSec:
        extraTrans === "none" ? 0 : extra.transitionDurationSec ?? 0.5,
    };
    nextClips.push(prepared);
    if (!selectedClipId) selectedClipId = prepared.id;
    appendedCount++;
  }

  return {
    project: {
      ...project,
      clips: nextClips,
      updatedAt: Date.now(),
    },
    selectedClipId,
    filledCount,
    appendedCount,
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
  > & { transition?: StudioProject["transition"] }
): ComputedTimeline {
  const fps = project.fps ?? REEL_FPS;
  const clips = project.clips;
  const segments: TimelineSegment[] = [];

  if (clips.length === 0) {
    const total = resolveTargetDuration(project);
    const hasOutro = project.branding.showOutroCard && total > OUTRO_DURATION_SEC + 1;
    if (hasOutro) {
      const stageDur = Number((total - OUTRO_DURATION_SEC).toFixed(2));
      segments.push({
        kind: "empty",
        startSec: 0,
        endSec: stageDur,
        durationSec: stageDur,
        transitionInSec: 0,
      });
      segments.push({
        kind: "outro",
        startSec: stageDur,
        endSec: total,
        durationSec: OUTRO_DURATION_SEC,
        transitionInSec: 0.5,
      });
    } else {
      segments.push({
        kind: "empty",
        startSec: 0,
        endSec: total,
        durationSec: total,
        transitionInSec: 0,
      });
    }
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
      const effectiveTrans = transStyle ?? project.transition;
      const transDur =
        i === 0 || effectiveTrans === "none"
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
      const effectiveTrans = transStyle ?? project.transition;
      const customTrans = clips[i].transitionDurationSec;
      segments.push({
        kind: "clip",
        clipIndex: i,
        startSec: segStart,
        endSec: segEnd,
        durationSec: actualDur,
        transitionInSec:
          i === 0 || effectiveTrans === "none"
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

export type FreezeFrameInsertResult = {
  project: StudioProject;
  freezeClipId: string;
  seekSec: number;
};

/**
 * CapCut-style freeze: split the clip under `timeSec` and insert a still-frame clip
 * at the playhead so preview/export hold that frame for `freezeClip.durationSec`.
 */
export function insertFreezeFrameAtTime(
  project: StudioProject,
  timeSec: number,
  freezeClip: StudioClip
): FreezeFrameInsertResult | null {
  const tl = computeTimeline(project);
  const t = Math.max(0, Math.min(tl.totalDurationSec, timeSec));
  const seg = tl.segments.find(
    (s) => s.kind === "clip" && t >= s.startSec - 0.001 && t <= s.endSec + 0.001
  );
  if (!seg || seg.kind !== "clip") return null;

  const targetClip = project.clips[seg.clipIndex];
  if (!targetClip || targetClip.isPlaceholder) return null;

  const segDurByClipIndex = new Map<number, number>();
  for (const s of tl.segments) {
    if (s.kind === "clip") segDurByClipIndex.set(s.clipIndex, s.durationSec);
  }

  const freezeDur = Math.max(0.4, freezeClip.durationSec ?? 2);
  const clampedTime = Math.max(seg.startSec, Math.min(seg.endSec, t));
  const firstDur = Number((clampedTime - seg.startSec).toFixed(3));
  const secondDur = Number((seg.endSec - clampedTime).toFixed(3));
  const speed = Math.max(0.25, Math.min(4, targetClip.speed ?? 1));
  const freezeClipId = freezeClip.id;

  const freezeStill: StudioClip = {
    ...freezeClip,
    id: freezeClipId,
    durationSec: freezeDur,
    trimStart: 0,
    speed: 1,
    speedCurve: "normal",
    reversed: false,
    muted: true,
    transitionIn: firstDur >= 0.2 ? "none" : targetClip.transitionIn,
    transitionDurationSec: firstDur >= 0.2 ? 0 : targetClip.transitionDurationSec,
    isPlaceholder: false,
  };

  const nextClips: StudioClip[] = [];
  project.clips.forEach((c, idx) => {
    if (idx !== seg.clipIndex) {
      nextClips.push({
        ...c,
        durationSec: c.durationSec ?? Number((segDurByClipIndex.get(idx) ?? 3).toFixed(2)),
      });
      return;
    }

    if (firstDur >= 0.2) {
      nextClips.push({
        ...targetClip,
        durationSec: firstDur,
      });
    }

    nextClips.push(freezeStill);

    if (secondDur >= 0.2) {
      const secondTrimStart =
        targetClip.kind === "video"
          ? Math.min(
              Math.max(0, targetClip.sourceDuration - 0.05),
              (targetClip.trimStart || 0) + Math.max(0, firstDur) * speed
            )
          : 0;
      nextClips.push({
        ...targetClip,
        id: `${targetClip.id}-after-${Date.now().toString(36).slice(-4)}`,
        name: `${targetClip.name.replace(/ \(pt 2\)$/, "")} (pt 2)`,
        durationSec: secondDur,
        trimStart: Number(secondTrimStart.toFixed(3)),
        transitionIn: "none",
        transitionDurationSec: 0,
        keyframes: undefined,
      });
    }
    // Never duplicate the whole source clip. If the playhead is at the very start
    // with no meaningful tail, the freeze still alone replaces that moment.
  });

  const seekSec = firstDur >= 0.2 ? Number((seg.startSec + firstDur).toFixed(3)) : seg.startSec;

  return {
    freezeClipId,
    seekSec,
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
 * Optional focalX/focalY (0..1) centers the crop on the subject (face, nails, lashes) safely clamped inside bounds.
 */
export function computeCoverCrop(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  focalX = 0.5,
  focalY = 0.5
): { sx: number; sy: number; sw: number; sh: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const fx = Number.isFinite(focalX) ? Math.max(0, Math.min(1, focalX)) : 0.5;
  const fy = Number.isFinite(focalY) ? Math.max(0, Math.min(1, focalY)) : 0.5;
  const srcRatio = safeSrcW / safeSrcH;
  const targetRatio = targetW / targetH;

  if (srcRatio > targetRatio) {
    const sw = safeSrcH * targetRatio;
    const rawSx = fx * safeSrcW - sw / 2;
    const sx = Math.max(0, Math.min(safeSrcW - sw, rawSx));
    return { sx, sy: 0, sw, sh: safeSrcH };
  }
  const sh = safeSrcW / targetRatio;
  const rawSy = fy * safeSrcH - sh / 2;
  const sy = Math.max(0, Math.min(safeSrcH - sh, rawSy));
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
    transition: "none",
    motionIntensity: meta.defaults.motionIntensity,
    colorGrade: "natural",
    useManualTimeline: false,
    showTemplateText: false,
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
      logoPosition: "top-left",
      logoOpacity: 0.94,
      logoScale: 1,
      showFrameBorder: false,
      showShimmer: meta.defaults.showShimmer,
      showOutroQr: true,
      outroQrLabel: "Scan to book online",
      brandCardPosition: "bottom",
      brandCardX: 0.5,
      brandCardY: 0.8,
      ...opts?.brandingOverride,
      // Blank / new projects stay outro-free even if a brand kit override sets it;
      // templates and Brand tools opt the outro back in explicitly.
      showOutroCard: false,
    },
  };
}

/**
 * Captures the current project's slot timings, transitions, look, branding, text & effects
 * as a reusable "My Template" blueprint (without storing personal video blobs).
 */
export function buildCustomTemplatePresetFromProject(
  project: StudioProject,
  name: string
): StudioTemplatePreset {
  const tl = computeTimeline(project);
  const clipDurByIdx = new Map<number, number>();
  for (const seg of tl.segments) {
    if (seg.kind === "clip") clipDurByIdx.set(seg.clipIndex, seg.durationSec);
  }

  const slots: TemplateSlotSpec[] =
    project.clips.length > 0
      ? project.clips.map((clip, idx) => ({
          label: clip.slotLabel || (clip.caption ? clip.caption : `Shot ${idx + 1}`),
          hint: clip.slotHint || (clip.kind === "video" ? "Photo or short video" : "Photo or clip"),
          durationSec: Number(Math.max(0.6, clip.durationSec ?? clipDurByIdx.get(idx) ?? 2.6).toFixed(2)),
          transitionIn: idx === 0 ? "none" : clip.transitionIn ?? project.transition,
          transitionDurationSec: idx === 0 ? 0 : clip.transitionDurationSec ?? 0.5,
          motion: clip.motion === "auto" ? undefined : clip.motion,
          animIn: clip.animIn,
          caption: clip.caption,
        }))
      : getTemplateMeta(project.templateId).slots;

  const presetTextLayers = (project.textLayers ?? []).slice(0, 6).map((t) => ({
    text: t.text,
    startSec: t.startSec,
    durationSec: t.durationSec,
    x: t.x,
    y: t.y,
    fontFamily: t.fontFamily,
    fontSize: t.fontSize,
    bold: t.bold,
    italic: t.italic,
    uppercase: t.uppercase,
    letterSpacing: t.letterSpacing,
    color: t.color,
    strokeColor: t.strokeColor,
    strokeWidth: t.strokeWidth,
    bgColor: t.bgColor,
    bgOpacity: t.bgOpacity,
    glowColor: t.glowColor,
    animation: t.animation,
  }));

  const presetEffects = (project.effects ?? []).slice(0, 4).map((e) => ({
    type: e.type,
    name: e.name,
    startSec: e.startSec,
    durationSec: e.durationSec,
    intensity: e.intensity,
    speed: e.speed,
  }));

  return {
    id: `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: name.trim() || "My Salon Template",
    createdAt: Date.now(),
    templateId: project.templateId,
    transition: project.transition,
    motionIntensity: project.motionIntensity,
    colorGrade: project.colorGrade,
    timingMode: project.timingMode,
    durationSec: project.durationSec,
    aspectRatio: project.aspectRatio ?? "9:16",
    fps: project.fps ?? 30,
    filterIntensity: project.filterIntensity ?? 1,
    showTemplateText: project.showTemplateText ?? false,
    text: { ...project.text },
    branding: { ...project.branding },
    slots,
    presetTextLayers,
    presetEffects,
  };
}

/**
 * Applies a saved "My Template" blueprint onto the current project.
 * Existing real clips fill the saved slots in order; any remaining slots become tappable placeholders.
 */
export function applyCustomTemplatePreset(
  project: StudioProject,
  preset: StudioTemplatePreset
): StudioProject {
  const realClips = project.clips.filter((c) => !c.isPlaceholder);
  const stamp = Date.now().toString(36);
  const slots = preset.slots && preset.slots.length > 0 ? preset.slots : null;

  const nextClips: StudioClip[] = slots
    ? slots.map((slot, idx) => {
        const placeholder = createPlaceholderClip(slot, idx, preset.templateId);
        const existing = realClips[idx];
        return existing ? fillTemplateSlot(placeholder, existing) : placeholder;
      })
    : project.clips;

  if (slots && realClips.length > slots.length) {
    for (let i = slots.length; i < realClips.length; i++) {
      nextClips.push(realClips[i]);
    }
  }

  const userTextLayers = (project.textLayers ?? []).filter((t) => !t.templateGenerated);
  const presetTextLayers: StudioTextLayer[] = (preset.presetTextLayers ?? []).map((spec, idx) => ({
    id: `my-tpl-txt-${idx}-${stamp}`,
    text: spec.text,
    startSec: spec.startSec,
    durationSec: spec.durationSec,
    x: spec.x,
    y: spec.y,
    fontFamily: spec.fontFamily,
    fontSize: spec.fontSize,
    bold: spec.bold ?? true,
    italic: spec.italic ?? false,
    uppercase: spec.uppercase ?? false,
    letterSpacing: spec.letterSpacing ?? 1,
    align: "center",
    color: spec.color,
    strokeColor: spec.strokeColor ?? "#000000",
    strokeWidth: spec.strokeWidth ?? 0,
    bgColor: spec.bgColor ?? "#080b12",
    bgOpacity: spec.bgOpacity ?? 0.45,
    shadow: true,
    glowColor: spec.glowColor,
    rotation: 0,
    opacity: 1,
    animation: spec.animation,
    templateGenerated: true,
  }));

  const userEffects = (project.effects ?? []).filter((e) => !e.templateGenerated);
  const presetEffects: StudioEffectLayer[] = (preset.presetEffects ?? []).map((spec, idx) => ({
    id: `my-tpl-fx-${idx}-${stamp}`,
    type: spec.type,
    name: spec.name,
    startSec: spec.startSec,
    durationSec: spec.durationSec,
    intensity: spec.intensity,
    speed: spec.speed,
    templateGenerated: true,
  }));

  return {
    ...project,
    templateId: preset.templateId,
    aspectRatio: preset.aspectRatio ?? project.aspectRatio ?? "9:16",
    fps: preset.fps ?? project.fps ?? 30,
    transition: preset.transition,
    motionIntensity: preset.motionIntensity,
    colorGrade: preset.colorGrade,
    filterIntensity: preset.filterIntensity ?? project.filterIntensity ?? 1,
    timingMode: preset.timingMode,
    durationSec: preset.durationSec,
    useManualTimeline: slots ? true : project.useManualTimeline,
    showTemplateText: preset.showTemplateText ?? false,
    clips: nextClips,
    text: { ...project.text, ...preset.text },
    branding: { ...project.branding, ...preset.branding },
    textLayers: presetTextLayers.length > 0 ? [...userTextLayers, ...presetTextLayers] : project.textLayers,
    effects: presetEffects.length > 0 ? [...userEffects, ...presetEffects] : project.effects,
    updatedAt: Date.now(),
  };
}
