"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { extractAudioFromVideoClip } from "@/lib/studio/audio";
import { AUTO_EDIT_VIBES, buildAutoEditProject, getAutoEditVibe } from "@/lib/studio/autoEdit";
import { snapClipsToBeats } from "@/lib/studio/beatSync";
import {
  CAPTION_TONES,
  SALON_SERVICE_CATEGORIES,
  extractLocationFromAddress,
  generateSalonSocialPack,
  inferServiceCategory,
  type CaptionToneId,
  type SalonServiceCategoryId,
} from "@/lib/studio/captionHelper";
import {
  autoTimeScriptToCaptions,
  exportCaptionsToSrt,
  parseSrtToCaptions,
} from "@/lib/studio/captions";
import {
  MAX_STACKED_EFFECTS_PER_CLIP,
  getConflictingEffectTypes,
  getEffectsForRange,
  hasClipColorFilter,
  resolveEffectTargetRange,
  toggleColorGrade,
  toggleVideoEffectOnRange,
} from "@/lib/studio/effectStack";
import {
  computePlayStartTime,
  resolvePlaybackRange,
  type PlaybackRange,
} from "@/lib/studio/playbackScope";
import {
  PLATFORM_EXPORT_PRESETS,
  getPlatformExportPreset,
  prepareProjectForExport,
} from "@/lib/studio/exportPresets";
import {
  detectExportCapabilities,
  exportReelVideo,
  type ExportCapabilities,
} from "@/lib/studio/exporter";
import {
  createAudioClipFromFile,
  createClipFromFile,
  createLogoFromFile,
  createMusicFromFile,
  createOverlayFromFile,
  loadDefaultSalonLogo,
} from "@/lib/studio/mediaLoader";
import { normalizeBookingUrlForQr } from "@/lib/studio/qrCode";
import { SFX_PRESETS, createSfxAudioClip, generateSfxWavBlob } from "@/lib/studio/sfx";
import { SAFE_ZONE_GUIDES } from "@/lib/studio/smartReframe";
import {
  clearStudioDraft,
  deleteSavedProject,
  deleteTemplatePreset,
  listSavedProjects,
  listTemplatePresets,
  loadBrandKit,
  loadSavedProject,
  loadStudioDraft,
  saveBrandKit,
  saveStudioDraft,
  saveStudioProject,
  saveTemplatePreset,
  type SavedProjectSummary,
} from "@/lib/studio/storage";
import {
  LUXURY_PALETTES,
  STUDIO_TEMPLATES,
  applyClipsToProjectSlots,
  applyCustomTemplatePreset,
  applyTemplateTimeline,
  buildCustomTemplatePresetFromProject,
  clearTemplateSlot,
  computeClipSourceVideoTime,
  computeTimeline,
  createDefaultProject,
  getDimensionsForAspect,
  getTemplateTotalDuration,
  insertFreezeFrameAtTime,
  splitClipAtTime,
} from "@/lib/studio/templates";
import { reorderClipsById } from "@/lib/studio/timelineReorder";
import {
  applySectionEditAction,
  buildSelectedSectionEdits,
} from "@/lib/studio/sectionEdits";
import type {
  AspectRatio,
  AutoEditVibeId,
  BrandCardPosition,
  CanvasBgMode,
  ColorAdjustments,
  ExportFps,
  ExportProgress,
  ExportQuality,
  ExportResolution,
  ExportResult,
  LogoPosition,
  MotionIntensity,
  PlatformExportPresetId,
  SafeZoneMode,
  SelectionTarget,
  SfxPresetId,
  StudioAudioClip,
  StudioBranding,
  StudioClip,
  StudioEffectLayer,
  StudioLogo,
  StudioOverlay,
  StudioProject,
  StudioServiceOption,
  StudioStickerLayer,
  StudioTemplatePreset,
  StudioTextLayer,
  TemplateId,
  TimingMode,
  VideoEffectType,
} from "@/lib/studio/types";
import TutorialPopover, { type TutorialStep } from "@/components/TutorialPopover";
import { EffectPreviewThumb } from "./EffectPreviewThumb";
import { useStudioTheme } from "./useStudioTheme";
import { StudioCanvas, type StudioCanvasHandle } from "./StudioCanvas";
import {
  FILTER_OPTIONS,
  StudioInspector,
  TEXT_STYLE_PRESETS,
  TRANSITION_OPTIONS,
} from "./StudioInspector";
import { StudioTimeline } from "./StudioTimeline";
import { CapCutMobileAnimationsSheet } from "./CapCutMobileAnimationsSheet";

const STUDIO_TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: "Welcome to Studio",
    body: "Add photos or videos, or open Templates for a ready-made salon Reel. Everything edits and exports on your device.",
    tip: "On phone, drag the handle between the preview and timeline to resize them.",
  },
  {
    title: "1. Add, edit, look good",
    body: "Use Add for media, Edit for the selected clip, and Look for effects, filters, and color. Advanced tools live one tap away under More.",
  },
  {
    title: "2. Music, text & brand",
    body: "Sound adds a track (and beat-snap cuts). Text covers titles and captions. Brand places your logo, card, and booking QR.",
    tip: "Undo is the top-left arrow. Drafts autosave as you go.",
  },
  {
    title: "3. Share to Instagram",
    body: "Tap Export, pick IG Reels / Story / Feed / TikTok, generate a caption, then post or download.",
    tip: "Pin Timeline on phone keeps your clips visible while you use tools. Press & hold a clip, then drag to reorder.",
  },
];

const SAFE_ZONE_CYCLE: SafeZoneMode[] = ["off", "ig-reels", "ig-story", "tiktok", "ig-feed"];

const MOBILE_SPLIT_STORAGE_KEY = "studio-mobile-preview-ratio";
const MOBILE_PIN_TIMELINE_STORAGE_KEY = "studio-mobile-pin-timeline";
const DEFAULT_MOBILE_PREVIEW_RATIO = 0.38;
const MIN_MOBILE_PREVIEW_RATIO = 0.22;
const MAX_MOBILE_PREVIEW_RATIO = 0.62;

const LOGO_POSITION_OPTIONS: { id: LogoPosition; label: string }[] = [
  { id: "top-left", label: "Top Left" },
  { id: "top", label: "Top" },
  { id: "top-right", label: "Top Right" },
  { id: "bottom-left", label: "Bottom Left" },
  { id: "bottom", label: "Bottom" },
  { id: "bottom-right", label: "Bottom Right" },
  { id: "watermark", label: "Watermark" },
  { id: "endcard", label: "Endcard" },
  { id: "hidden", label: "Hidden" },
];

const BRAND_CARD_POSITION_OPTIONS: { id: BrandCardPosition; label: string }[] = [
  { id: "top-left", label: "Top Left" },
  { id: "top", label: "Top" },
  { id: "top-right", label: "Top Right" },
  { id: "middle", label: "Middle" },
  { id: "bottom-left", label: "Bottom Left" },
  { id: "bottom", label: "Bottom" },
  { id: "bottom-right", label: "Bottom Right" },
];

export type StudioToolTab =
  | "timeline"
  | "edit"
  | "media"
  | "audio"
  | "text"
  | "captions"
  | "stickers"
  | "overlay"
  | "effects"
  | "filters"
  | "adjust"
  | "canvas"
  | "templates"
  | "brand";

type DockGroupId =
  | "media"
  | "edit"
  | "look"
  | "audio"
  | "text"
  | "templates"
  | "brand"
  | "more";

type ToolVisualMeta = {
  id: StudioToolTab;
  label: string;
  shortLabel: string;
  icon: string;
  activeCls: string;
  iconPillCls: string;
  headerBadgeCls: string;
};

type PrimaryDockItem = {
  id: DockGroupId;
  label: string;
  icon: string;
  activeCls: string;
  iconPillCls: string;
  headerBadgeCls: string;
  /** Tool opened when this dock item is tapped */
  defaultTool: StudioToolTab;
  /** Progressive-disclosure tools nested under this dock item */
  tools?: DrawableTool[];
};

type DrawableTool = Exclude<StudioToolTab, "timeline">;
const LOOK_TOOLS: DrawableTool[] = ["effects", "filters", "adjust"];
const TEXT_TOOLS: DrawableTool[] = ["text", "captions"];
const MORE_TOOLS: DrawableTool[] = ["stickers", "overlay", "canvas"];

const VIDEO_EFFECT_LIBRARY: { type: VideoEffectType; name: string; tag: string }[] = [
  { type: "shimmer", name: "Gold Shimmer", tag: "Glamour" },
  { type: "dreamy-glow", name: "Dreamy Bloom", tag: "Beauty" },
  { type: "light-leak", name: "Warm Light Leak", tag: "Cinema" },
  { type: "sparkle-stars", name: "Sparkle Stars", tag: "Glamour" },
  { type: "film-grain", name: "35mm Film Grain", tag: "Retro" },
  { type: "vhs", name: "VHS Scanlines", tag: "Retro" },
  { type: "rgb-glitch", name: "RGB Glitch", tag: "Trending" },
  { type: "flash-beat", name: "Beat Flash", tag: "Trending" },
  { type: "camera-shake", name: "Camera Shake", tag: "Action" },
  { type: "prism", name: "Prism Rainbow", tag: "Aesthetic" },
  { type: "vignette-pulse", name: "Vignette Pulse", tag: "Mood" },
  { type: "tilt-shift", name: "Focus Framing", tag: "Cinema" },
  { type: "bw-film", name: "Noir Film", tag: "Retro" },
];

const EMOJI_STICKERS = [
  "✨",
  "💅",
  "👁️",
  "💋",
  "👑",
  "💎",
  "🤍",
  "🖤",
  "🔥",
  "💫",
  "🌸",
  "🥂",
  "⭐",
  "💖",
  "🦋",
  "🎀",
];

const BADGE_STICKERS = [
  { text: "NEW", bg: "#e6c88a", fg: "#0b0d14" },
  { text: "BOOK NOW", bg: "#1e3a5f", fg: "#ffffff" },
  { text: "BEFORE", bg: "#334155", fg: "#ffffff" },
  { text: "AFTER", bg: "#e6c88a", fg: "#0b0d14" },
  { text: "LIMITED SLOTS", bg: "#9f1239", fg: "#ffffff" },
  { text: "VIP GLOW", bg: "#d4b483", fg: "#0b0d14" },
  { text: "LINK IN BIO", bg: "#ffffff", fg: "#1e3a5f" },
  { text: "BBBAR.CO.UK", bg: "#0f172a", fg: "#e6c88a" },
];

const ADJUST_SLIDERS: {
  key: keyof ColorAdjustments;
  label: string;
  min: number;
  max: number;
}[] = [
  { key: "brightness", label: "Brightness", min: -100, max: 100 },
  { key: "contrast", label: "Contrast", min: -100, max: 100 },
  { key: "saturation", label: "Saturation", min: -100, max: 100 },
  { key: "exposure", label: "Exposure", min: -100, max: 100 },
  { key: "warmth", label: "Warmth / Temp", min: -100, max: 100 },
  { key: "tint", label: "Tint", min: -100, max: 100 },
  { key: "highlights", label: "Highlights", min: -100, max: 100 },
  { key: "shadows", label: "Shadows", min: -100, max: 100 },
  { key: "fade", label: "Matte Fade", min: 0, max: 100 },
  { key: "vignette", label: "Vignette", min: 0, max: 100 },
  { key: "grain", label: "Grain", min: 0, max: 100 },
  { key: "sharpen", label: "Clarity", min: 0, max: 100 },
];

const TOOL_META: Record<DrawableTool, ToolVisualMeta> = {
  edit: {
    id: "edit",
    label: "Edit",
    shortLabel: "Edit",
    icon: "✂",
    activeCls: "bg-gradient-to-br from-[#0284c7] to-[#2563eb] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#e0f2fe] text-[#0369a1]",
    headerBadgeCls: "bg-[#e0f2fe] text-[#0369a1]",
  },
  media: {
    id: "media",
    label: "Add",
    shortLabel: "Add",
    icon: "＋",
    activeCls: "bg-gradient-to-br from-[#e11d48] to-[#f43f5e] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#ffe4e6] text-[#be123c]",
    headerBadgeCls: "bg-[#ffe4e6] text-[#be123c]",
  },
  audio: {
    id: "audio",
    label: "Sound",
    shortLabel: "Sound",
    icon: "♪",
    activeCls: "bg-gradient-to-br from-[#059669] to-[#14b8a6] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#d1fae5] text-[#047857]",
    headerBadgeCls: "bg-[#d1fae5] text-[#047857]",
  },
  text: {
    id: "text",
    label: "Text",
    shortLabel: "Text",
    icon: "T",
    activeCls: "bg-gradient-to-br from-[#7c3aed] to-[#6366f1] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#ede9fe] text-[#6d28d9]",
    headerBadgeCls: "bg-[#ede9fe] text-[#6d28d9]",
  },
  captions: {
    id: "captions",
    label: "Captions",
    shortLabel: "CC",
    icon: "CC",
    activeCls: "bg-gradient-to-br from-[#4f46e5] to-[#3b82f6] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#e0e7ff] text-[#4338ca]",
    headerBadgeCls: "bg-[#e0e7ff] text-[#4338ca]",
  },
  stickers: {
    id: "stickers",
    label: "Stickers",
    shortLabel: "Stickers",
    icon: "✦",
    activeCls: "bg-gradient-to-br from-[#d97706] to-[#f59e0b] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#fef3c7] text-[#b45309]",
    headerBadgeCls: "bg-[#fef3c7] text-[#b45309]",
  },
  overlay: {
    id: "overlay",
    label: "Overlay",
    shortLabel: "Overlay",
    icon: "⧉",
    activeCls: "bg-gradient-to-br from-[#0891b2] to-[#06b6d4] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#cffafe] text-[#0e7490]",
    headerBadgeCls: "bg-[#cffafe] text-[#0e7490]",
  },
  effects: {
    id: "effects",
    label: "Effects",
    shortLabel: "Effects",
    icon: "✧",
    activeCls: "bg-gradient-to-br from-[#c026d3] to-[#9333ea] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#fae8ff] text-[#a21caf]",
    headerBadgeCls: "bg-[#fae8ff] text-[#a21caf]",
  },
  filters: {
    id: "filters",
    label: "Filters",
    shortLabel: "Filters",
    icon: "◐",
    activeCls: "bg-gradient-to-br from-[#ea580c] to-[#f97316] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#ffedd5] text-[#c2410c]",
    headerBadgeCls: "bg-[#ffedd5] text-[#c2410c]",
  },
  adjust: {
    id: "adjust",
    label: "Color",
    shortLabel: "Color",
    icon: "⚙",
    activeCls: "bg-gradient-to-br from-[#0d9488] to-[#0891b2] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#ccfbf1] text-[#0f766e]",
    headerBadgeCls: "bg-[#ccfbf1] text-[#0f766e]",
  },
  canvas: {
    id: "canvas",
    label: "Size",
    shortLabel: "Size",
    icon: "▭",
    activeCls: "bg-gradient-to-br from-[#3b82f6] to-[#6366f1] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#dbeafe] text-[#1d4ed8]",
    headerBadgeCls: "bg-[#dbeafe] text-[#1d4ed8]",
  },
  templates: {
    id: "templates",
    label: "Templates",
    shortLabel: "Templates",
    icon: "❖",
    activeCls: "bg-gradient-to-br from-[#8b5cf6] to-[#ec4899] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#f3e8ff] text-[#7e22ce]",
    headerBadgeCls: "bg-[#f3e8ff] text-[#7e22ce]",
  },
  brand: {
    id: "brand",
    label: "Brand",
    shortLabel: "Brand",
    icon: "♛",
    activeCls: "bg-gradient-to-br from-[#ca8a04] to-[#eab308] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#fef9c3] text-[#a16207]",
    headerBadgeCls: "bg-[#fef9c3] text-[#a16207]",
  },
};

/** Primary dock: fewer competing controls; nested tools open via one-tap groups. */
const PRIMARY_DOCK: PrimaryDockItem[] = [
  {
    id: "media",
    label: "Add",
    icon: "＋",
    defaultTool: "media",
    activeCls: TOOL_META.media.activeCls,
    iconPillCls: TOOL_META.media.iconPillCls,
    headerBadgeCls: TOOL_META.media.headerBadgeCls,
  },
  {
    id: "edit",
    label: "Edit",
    icon: "✂",
    defaultTool: "edit",
    activeCls: TOOL_META.edit.activeCls,
    iconPillCls: TOOL_META.edit.iconPillCls,
    headerBadgeCls: TOOL_META.edit.headerBadgeCls,
  },
  {
    id: "look",
    label: "Look",
    icon: "✧",
    defaultTool: "effects",
    tools: LOOK_TOOLS,
    activeCls: TOOL_META.effects.activeCls,
    iconPillCls: TOOL_META.effects.iconPillCls,
    headerBadgeCls: TOOL_META.effects.headerBadgeCls,
  },
  {
    id: "audio",
    label: "Sound",
    icon: "♪",
    defaultTool: "audio",
    activeCls: TOOL_META.audio.activeCls,
    iconPillCls: TOOL_META.audio.iconPillCls,
    headerBadgeCls: TOOL_META.audio.headerBadgeCls,
  },
  {
    id: "text",
    label: "Text",
    icon: "T",
    defaultTool: "text",
    tools: TEXT_TOOLS,
    activeCls: TOOL_META.text.activeCls,
    iconPillCls: TOOL_META.text.iconPillCls,
    headerBadgeCls: TOOL_META.text.headerBadgeCls,
  },
  {
    id: "templates",
    label: "Templates",
    icon: "❖",
    defaultTool: "templates",
    activeCls: TOOL_META.templates.activeCls,
    iconPillCls: TOOL_META.templates.iconPillCls,
    headerBadgeCls: TOOL_META.templates.headerBadgeCls,
  },
  {
    id: "brand",
    label: "Brand",
    icon: "♛",
    defaultTool: "brand",
    activeCls: TOOL_META.brand.activeCls,
    iconPillCls: TOOL_META.brand.iconPillCls,
    headerBadgeCls: TOOL_META.brand.headerBadgeCls,
  },
  {
    id: "more",
    label: "More",
    icon: "···",
    defaultTool: "stickers",
    tools: MORE_TOOLS,
    activeCls: "bg-gradient-to-br from-[#64748b] to-[#475569] text-[#ffffff] shadow-sm",
    iconPillCls: "bg-[#e2e8f0] text-[#475569]",
    headerBadgeCls: "bg-[#e2e8f0] text-[#475569]",
  },
];

function findDockItemForTool(tool: StudioToolTab): PrimaryDockItem | undefined {
  if (tool === "timeline") return undefined;
  return PRIMARY_DOCK.find((item) =>
    item.tools ? item.tools.includes(tool) : item.defaultTool === tool
  );
}

function dockGroupForTool(tool: StudioToolTab): DrawableTool[] | null {
  if ((LOOK_TOOLS as StudioToolTab[]).includes(tool)) return LOOK_TOOLS;
  if ((TEXT_TOOLS as StudioToolTab[]).includes(tool)) return TEXT_TOOLS;
  if ((MORE_TOOLS as StudioToolTab[]).includes(tool)) return MORE_TOOLS;
  return null;
}

const SFX_CATEGORY_BADGE: Record<string, string> = {
  Transition: "bg-[#e0f2fe] text-[#0369a1]",
  Glamour: "bg-[#fae8ff] text-[#a21caf]",
  UI: "bg-[#ede9fe] text-[#6d28d9]",
  Rhythm: "bg-[#fef3c7] text-[#b45309]",
};

const FIELD_CLS =
  "w-full rounded-lg border border-[#cdd9ea] bg-[#ffffff] px-2.5 py-1.5 text-[11px] text-[#16233b] placeholder:text-[#8697b0] focus:border-[#1e3a5f] focus:outline-none";

interface CapCutStudioProps {
  services: StudioServiceOption[];
  businessName?: string;
  instagramHandle?: string;
  businessAddress?: string;
}

export function CapCutStudio({
  services,
  businessName,
  instagramHandle,
  businessAddress,
}: CapCutStudioProps) {
  const router = useRouter();
  const { theme, setTheme, toggleTheme } = useStudioTheme();
  const canvasHandleRef = useRef<StudioCanvasHandle | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const autoEditInputRef = useRef<HTMLInputElement | null>(null);
  const overlayInputRef = useRef<HTMLInputElement | null>(null);
  const stickerImgInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const extraAudioInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSlotIdRef = useRef<string | null>(null);
  const defaultLogoRef = useRef<StudioLogo | null>(null);
  const mobileWorkspaceRef = useRef<HTMLDivElement | null>(null);
  const mobileSplitDragRef = useRef<{ active: boolean; pointerId: number } | null>(null);

  const [project, setProject] = useState<StudioProject>(() =>
    createDefaultProject({
      brandName: businessName || "Be Beauty Bar",
      handle: instagramHandle || "@bebeautybar",
      bookingUrl: "bbbar.co.uk",
    })
  );

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<StudioProject[]>([]);
  const [redoStack, setRedoStack] = useState<StudioProject[]>([]);

  const updateProject = useCallback(
    (updater: (prev: StudioProject) => StudioProject, recordHistory = true) => {
      hasUserEditedRef.current = true;
      setProject((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        if (recordHistory) {
          setUndoStack((u) => [...u.slice(-34), prev]);
          setRedoStack([]);
        }
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const last = u[u.length - 1];
      setProject((curr) => {
        setRedoStack((r) => [...r.slice(-34), curr]);
        return last;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setProject((curr) => {
        setUndoStack((u) => [...u.slice(-34), curr]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  // Playback & UI state
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  /** Selection play loops the chosen section until the user pauses (default on). */
  const [loopSelection, setLoopSelection] = useState(true);
  const [playFullOverride, setPlayFullOverride] = useState(false);
  const [selection, setSelection] = useState<SelectionTarget>({ kind: "none" });
  const autoPreviewTimerRef = useRef<number | null>(null);
  const [desktopTool, setDesktopTool] = useState<StudioToolTab>("media");
  const [mobileSheet, setMobileSheet] = useState<StudioToolTab>("timeline");
  const [zoomPxPerSec, setZoomPxPerSec] = useState(56);
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [isPopout, setIsPopout] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [useStockPreview, setUseStockPreview] = useState(true);
  const [hoveredEffectType, setHoveredEffectType] = useState<VideoEffectType | null>(null);
  const [mobilePreviewRatio, setMobilePreviewRatio] = useState(DEFAULT_MOBILE_PREVIEW_RATIO);
  const [pinTimeline, setPinTimeline] = useState(true);
  /** Mobile CapCut-style animations bottom sheet (keeps preview visible). */
  const [mobileAnimSheetOpen, setMobileAnimSheetOpen] = useState(false);
  const [mobileAnimTab, setMobileAnimTab] = useState<"in" | "out" | "combo">("in");
  /** When pinch/pan zooms the preview past its frame, let edges paint over the editor below. */
  const [previewOverflowing, setPreviewOverflowing] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [savedBrandKit, setSavedBrandKit] = useState<{
    branding: StudioBranding;
    logo: StudioLogo | null;
  } | null>(null);
  const [effectCategory, setEffectCategory] = useState<string>("All");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // CapCut mobile reel: charcoal/cyan dark canvas so portrait framing is obvious.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      setTheme("dark");
      setPinTimeline(true);
      setMobilePreviewRatio((r) => Math.max(r, 0.48));
    }
  }, [setTheme]);

  useEffect(() => {
    if (selection.kind !== "clip") setMobileAnimSheetOpen(false);
  }, [selection]);

  // Modals & status
  const [notice, setNotice] = useState<{ type: "ok" | "error" | "info"; text: string } | null>(
    null
  );
  const [showExportModal, setShowExportModal] = useState(false);
  const [igCaption, setIgCaption] = useState<string | null>(null);
  const [showLibraryModal, setShowLibraryModal] = useState(false);

  // Storage & Presets
  const [savedProjects, setSavedProjects] = useState<SavedProjectSummary[]>([]);
  const [savedPresets, setSavedPresets] = useState<StudioTemplatePreset[]>([]);
  const [savingProject, setSavingProject] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState("");
  const [draftAvailable, setDraftAvailable] = useState<StudioProject | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const draftCheckDoneRef = useRef(false);
  const hasUserEditedRef = useRef(false);

  // One-Tap Auto-Edit
  const [autoEditVibe, setAutoEditVibe] = useState<AutoEditVibeId>("luxury-glow");
  const [autoEditServiceId, setAutoEditServiceId] = useState<string>("");
  const [autoEditAddText, setAutoEditAddText] = useState<boolean>(true);
  const [autoEditAddEffect, setAutoEditAddEffect] = useState<boolean>(false);
  const [autoEditAddOutroQr, setAutoEditAddOutroQr] = useState<boolean>(true);

  // Beat-Sync, Smart Reframe & Safe Zones
  const [beatsPerCut, setBeatsPerCut] = useState<2 | 4 | 8>(4);
  const [safeZoneMode, setSafeZoneMode] = useState<SafeZoneMode>("off");
  const [pickingFocalClipId, setPickingFocalClipId] = useState<string | null>(null);
  const [isAutoReframing, setIsAutoReframing] = useState(false);

  // Platform Export Presets & Salon Caption Helper
  const [selectedExportPreset, setSelectedExportPreset] =
    useState<PlatformExportPresetId>("ig-reels");
  const [captionCategory, setCaptionCategory] = useState<SalonServiceCategoryId>("nails");
  const [captionTone, setCaptionTone] = useState<CaptionToneId>("luxury");
  const [captionVariant, setCaptionVariant] = useState<number>(0);
  const [captionLocation, setCaptionLocation] = useState<string>(() =>
    extractLocationFromAddress(businessAddress)
  );
  const [captionNote, setCaptionNote] = useState<string>("");
  const [captionIncludeHashtags, setCaptionIncludeHashtags] = useState<boolean>(true);
  const [captionIncludeCta, setCaptionIncludeCta] = useState<boolean>(true);
  const [captionCopied, setCaptionCopied] = useState<boolean>(false);

  // Voiceover recording
  const [isRecordingVo, setIsRecordingVo] = useState(false);
  const [voSeconds, setVoSeconds] = useState(0);
  const voRecorderRef = useRef<MediaRecorder | null>(null);
  const voChunksRef = useRef<Blob[]>([]);
  const voTimerRef = useRef<number | null>(null);
  const voStartAtRef = useRef<number>(0);

  // Captions / Speech-to-Text
  const [captionScript, setCaptionScript] = useState("");
  const [isDictating, setIsDictating] = useState(false);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  // Export state
  const [exportRes, setExportRes] = useState<ExportResolution>("1080p");
  const [exportQuality, setExportQuality] = useState<ExportQuality>("high");
  const [exportWithoutMusic, setExportWithoutMusic] = useState(false);
  const [exportCaps, setExportCaps] = useState<ExportCapabilities | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportResultUrl, setExportResultUrl] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const timeline = useMemo(() => computeTimeline(project), [project]);

  // Reset full-project override whenever the user selects a different timeline item
  const selectionKey =
    selection.kind === "none" ||
    selection.kind === "brandCard" ||
    selection.kind === "outro"
      ? selection.kind
      : `${selection.kind}:${selection.id}`;
  useEffect(() => {
    setPlayFullOverride(false);
  }, [selectionKey]);

  // If outro is removed while selected, drop the dangling selection (never wipe other edits).
  useEffect(() => {
    if (selection.kind === "outro" && !project.branding.showOutroCard) {
      setSelection({ kind: "none" });
    }
  }, [selection.kind, project.branding.showOutroCard]);

  useEffect(() => {
    return () => {
      if (autoPreviewTimerRef.current !== null) {
        window.clearTimeout(autoPreviewTimerRef.current);
      }
    };
  }, []);

  const scopedRangeWithoutOverride = useMemo(
    () => resolvePlaybackRange(project, timeline, selection, false),
    [project, timeline, selection]
  );

  const playbackRange: PlaybackRange = useMemo(
    () => resolvePlaybackRange(project, timeline, selection, playFullOverride),
    [project, timeline, selection, playFullOverride]
  );

  const handleTogglePlay = useCallback(
    (opts?: { forceFull?: boolean }) => {
      if (autoPreviewTimerRef.current !== null) {
        window.clearTimeout(autoPreviewTimerRef.current);
        autoPreviewTimerRef.current = null;
      }
      if (opts?.forceFull) {
        setPlayFullOverride(true);
        const fullRange: PlaybackRange = {
          startSec: 0,
          endSec: Math.max(0.05, timeline.totalDurationSec),
          label: "Full project",
          isScoped: false,
        };
        canvasHandleRef.current?.unlockPlayback();
        setCurrentTime(computePlayStartTime(currentTime, fullRange));
        setIsPlaying(true);
        return;
      }
      if (isPlaying) {
        setIsPlaying(false);
        return;
      }
      canvasHandleRef.current?.unlockPlayback();
      const startAt = computePlayStartTime(currentTime, playbackRange);
      setCurrentTime(startAt);
      setIsPlaying(true);
    },
    [currentTime, isPlaying, playbackRange, timeline.totalDurationSec]
  );

  /**
   * Immediately previews the active edit in-place:
   * unlocks video playback synchronously inside the user tap gesture,
   * then smoothly starts selection-scoped playback (debounced so rapid taps don't stutter).
   */
  const triggerEditAutoPreview = useCallback(
    (overrideRange?: { startSec: number; endSec: number }) => {
      if (project.clips.every((c) => c.isPlaceholder)) return;
      canvasHandleRef.current?.unlockPlayback();
      if (autoPreviewTimerRef.current !== null) {
        window.clearTimeout(autoPreviewTimerRef.current);
      }
      const targetStart = overrideRange
        ? overrideRange.startSec
        : playbackRange.isScoped
          ? playbackRange.startSec
          : currentTime >= Math.max(0.1, timeline.totalDurationSec - 0.15)
            ? 0
            : currentTime;
      autoPreviewTimerRef.current = window.setTimeout(() => {
        autoPreviewTimerRef.current = null;
        setCurrentTime(Number(Math.max(0, targetStart).toFixed(3)));
        setIsPlaying(true);
      }, 75);
    },
    [currentTime, playbackRange, project.clips, timeline.totalDurationSec]
  );

  /** Seek/play a short window around a clip cut so a transition is visible in preview. */
  const triggerTransitionAutoPreview = useCallback(
    (clipId: string, transitionDurationSec?: number) => {
      const idx = project.clips.findIndex((c) => c.id === clipId);
      const seg =
        idx >= 0
          ? timeline.segments.find((s) => s.kind === "clip" && s.clipIndex === idx)
          : undefined;
      if (!seg) {
        triggerEditAutoPreview();
        return;
      }
      const clip = project.clips[idx];
      const transDur = Math.max(
        0.25,
        transitionDurationSec ?? clip?.transitionDurationSec ?? 0.55
      );
      const startSec = Math.max(0, seg.startSec - Math.min(0.55, transDur * 0.65));
      const endSec = Math.min(
        timeline.totalDurationSec,
        seg.startSec + Math.max(0.85, Math.min(1.6, transDur * 1.6))
      );
      triggerEditAutoPreview({ startSec, endSec });
    },
    [project.clips, timeline.segments, timeline.totalDurationSec, triggerEditAutoPreview]
  );
  const firstImageUrl = useMemo(
    () => project.clips.find((c) => c.kind === "image")?.objectUrl,
    [project.clips]
  );
  const thumbSourceUrl = useStockPreview ? undefined : firstImageUrl;

  const showToast = useCallback((type: "ok" | "error" | "info", text: string) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setIsPopout(Boolean(window.opener) || params.get("popout") === "1");
    }
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const [projs, presets] = await Promise.all([listSavedProjects(), listTemplatePresets()]);
      setSavedProjects(projs);
      setSavedPresets(presets);
    } catch {
      // Ignore if IndexedDB unavailable
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
    let cancelled = false;
    void Promise.all([
      loadBrandKit().catch(() => null),
      loadDefaultSalonLogo().catch(() => null),
      loadStudioDraft().catch(() => null),
    ]).then(([kit, defaultLogo, existingDraft]) => {
      if (cancelled) return;
      if (defaultLogo) defaultLogoRef.current = defaultLogo;
      if (kit) setSavedBrandKit(kit);
      if (
        existingDraft?.project &&
        (existingDraft.project.clips.length > 0 ||
          (existingDraft.project.textLayers?.length ?? 0) > 0 ||
          Boolean(existingDraft.project.music))
      ) {
        setDraftAvailable(existingDraft.project);
      }
      draftCheckDoneRef.current = true;
      setProject((prev) => ({
        ...prev,
        branding: kit
          ? {
              ...prev.branding,
              ...kit.branding,
              // Keep top-left logo placement and shimmer off by default on fresh sessions
              logoPosition: "top-left",
              showShimmer: false,
            }
          : prev.branding,
        logo: prev.logo ?? kit?.logo ?? defaultLogo ?? null,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [refreshLibrary]);

  // Sync salon location from business address when available
  useEffect(() => {
    if (!businessAddress) return;
    setCaptionLocation(extractLocationFromAddress(businessAddress));
  }, [businessAddress]);

  // Silent debounced draft autosave in IndexedDB once the owner edits
  useEffect(() => {
    if (!draftCheckDoneRef.current || !hasUserEditedRef.current || draftAvailable) return;
    const hasContent =
      project.clips.length > 0 ||
      (project.textLayers?.length ?? 0) > 0 ||
      Boolean(project.music) ||
      (project.audioTracks?.length ?? 0) > 0 ||
      (project.overlays?.length ?? 0) > 0;
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      void saveStudioDraft(project)
        .then(() => setDraftSavedAt(Date.now()))
        .catch(() => {});
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [project, draftAvailable]);

  // Clear focal-point pick mode when selecting something else
  useEffect(() => {
    if (pickingFocalClipId && (selection.kind !== "clip" || selection.id !== pickingFocalClipId)) {
      setPickingFocalClipId(null);
    }
  }, [selection, pickingFocalClipId]);

  // Load saved mobile preview/timeline split ratio
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = parseFloat(localStorage.getItem(MOBILE_SPLIT_STORAGE_KEY) || "");
      if (Number.isFinite(saved)) {
        setMobilePreviewRatio(
          Math.max(MIN_MOBILE_PREVIEW_RATIO, Math.min(MAX_MOBILE_PREVIEW_RATIO, saved))
        );
      }
      const savedPin = localStorage.getItem(MOBILE_PIN_TIMELINE_STORAGE_KEY);
      if (savedPin === "1" || savedPin === "true") {
        setPinTimeline(true);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleTogglePinTimeline = useCallback(() => {
    setPinTimeline((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MOBILE_PIN_TIMELINE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const clampMobilePreviewRatio = useCallback((rawRatio: number): number => {
    let minR = MIN_MOBILE_PREVIEW_RATIO;
    let maxR = MAX_MOBILE_PREVIEW_RATIO;
    const containerH = mobileWorkspaceRef.current?.clientHeight ?? 0;
    if (containerH > 340) {
      // Keep preview >= 132px and bottom area (transport 40px + dock 56px + timeline >= 148px) >= 244px
      minR = Math.max(minR, 132 / containerH);
      maxR = Math.min(maxR, (containerH - 244) / containerH);
      if (maxR < minR) maxR = minR;
    }
    return Number(Math.max(minR, Math.min(maxR, rawRatio)).toFixed(4));
  }, []);

  const persistMobilePreviewRatio = useCallback((ratio: number) => {
    try {
      localStorage.setItem(MOBILE_SPLIT_STORAGE_KEY, String(ratio));
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleMobileSplitPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      mobileSplitDragRef.current = { active: true, pointerId: e.pointerId };
      setIsDraggingSplit(true);
    },
    []
  );

  const handleMobileSplitPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!mobileSplitDragRef.current?.active) return;
      const container = mobileWorkspaceRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.height <= 0) return;
      const nextRatio = clampMobilePreviewRatio((e.clientY - rect.top) / rect.height);
      setMobilePreviewRatio(nextRatio);
    },
    [clampMobilePreviewRatio]
  );

  const handleMobileSplitPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = mobileSplitDragRef.current;
      if (!drag?.active) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      mobileSplitDragRef.current = null;
      setIsDraggingSplit(false);
      const container = mobileWorkspaceRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        if (rect.height > 0) {
          const finalRatio = clampMobilePreviewRatio((e.clientY - rect.top) / rect.height);
          setMobilePreviewRatio(finalRatio);
          persistMobilePreviewRatio(finalRatio);
          return;
        }
      }
      persistMobilePreviewRatio(mobilePreviewRatio);
    },
    [clampMobilePreviewRatio, persistMobilePreviewRatio, mobilePreviewRatio]
  );

  useEffect(() => {
    if (!businessName && !instagramHandle) return;
    setProject((prev) => ({
      ...prev,
      branding: {
        ...prev.branding,
        brandName: businessName || prev.branding.brandName,
        handle: instagramHandle || prev.branding.handle,
      },
      text: {
        ...prev.text,
        eyebrow: (businessName || prev.branding.brandName).toUpperCase(),
      },
    }));
  }, [businessName, instagramHandle]);

  useEffect(() => {
    if (!showExportModal) return;
    void detectExportCapabilities(exportRes, project.aspectRatio ?? "9:16", project.fps ?? 30)
      .then(setExportCaps)
      .catch(() => {});
  }, [showExportModal, exportRes, project.aspectRatio, project.fps]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime((t) => Math.max(0, t - 1 / (project.fps ?? 30)));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime((t) => Math.min(timeline.totalDurationSec, t + 1 / (project.fps ?? 30)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleUndo, handleRedo, handleTogglePlay, project.fps, timeline.totalDurationSec]);

  // ── NAVIGATION: Back to Admin & Pop Out to New Window ───────────────────────
  const handleBackToAdmin = () => {
    if (typeof window !== "undefined" && window.opener && !window.opener.closed) {
      window.opener.focus();
      window.close();
      return;
    }
    router.push("/admin");
  };

  const handleOpenInNewWindow = () => {
    if (typeof window === "undefined") return;
    try {
      const tok = sessionStorage.getItem("admin-token");
      const role = sessionStorage.getItem("admin-role");
      if (tok) {
        localStorage.setItem(
          "admin-studio-handoff",
          JSON.stringify({ token: tok, role: role || "master", ts: Date.now() })
        );
      }
    } catch {
      // Ignore storage error
    }
    const win = window.open(
      "/admin/studio?popout=1",
      "be-beauty-capcut-studio",
      "width=1440,height=900,menubar=no,toolbar=no,location=yes,resizable=yes"
    );
    if (!win) {
      showToast("info", "Popup blocked by browser — you are already in full-screen Studio mode.");
    }
  };

  // ── MEDIA HANDLERS ──────────────────────────────────────────────────────────
  const handleAddMediaFiles = async (files: FileList | null, explicitTargetSlotId?: string) => {
    const targetSlotId = explicitTargetSlotId ?? pendingSlotIdRef.current ?? undefined;
    pendingSlotIdRef.current = null;
    if (!files || files.length === 0) return;
    const loaded: StudioClip[] = [];
    let failed = 0;
    for (const file of Array.from(files)) {
      try {
        loaded.push(await createClipFromFile(file));
      } catch {
        failed++;
      }
    }
    if (loaded.length > 0) {
      let summary = { filledCount: 0, appendedCount: 0, firstUpdatedId: loaded[0].id };
      let targetStartSec: number | null = null;
      updateProject((prev) => {
        const res = applyClipsToProjectSlots(prev, loaded, targetSlotId);
        summary = {
          filledCount: res.filledCount,
          appendedCount: res.appendedCount,
          firstUpdatedId: res.selectedClipId ?? loaded[0].id,
        };
        const nextTl = computeTimeline(res.project);
        const seg = nextTl.segments.find(
          (s) => s.kind === "clip" && res.project.clips[s.clipIndex]?.id === summary.firstUpdatedId
        );
        if (seg) targetStartSec = seg.startSec;
        return res.project;
      });
      setSelection({ kind: "clip", id: summary.firstUpdatedId });
      if (targetStartSec !== null) {
        setIsPlaying(false);
        setCurrentTime(targetStartSec);
      }
      if (summary.filledCount > 0 && summary.appendedCount > 0) {
        showToast(
          "ok",
          `Filled ${summary.filledCount} template slot${summary.filledCount === 1 ? "" : "s"} and added ${summary.appendedCount} extra clip${summary.appendedCount === 1 ? "" : "s"}.`
        );
      } else if (summary.filledCount > 0) {
        showToast(
          "ok",
          `Filled ${summary.filledCount} template slot${summary.filledCount === 1 ? "" : "s"} — timings & transitions kept.`
        );
      } else {
        showToast("ok", `Added ${loaded.length} clip${loaded.length === 1 ? "" : "s"} to timeline.`);
      }
    }
    if (failed > 0) {
      showToast("error", `${failed} file${failed === 1 ? "" : "s"} could not be read.`);
    }
  };

  const handleFillSlotClick = useCallback((clipId: string) => {
    pendingSlotIdRef.current = clipId;
    mediaInputRef.current?.click();
  }, []);

  const handleFillNextEmptySlot = useCallback(() => {
    const nextSlot = project.clips.find((c) => c.isPlaceholder);
    if (!nextSlot) {
      pendingSlotIdRef.current = null;
      mediaInputRef.current?.click();
      return;
    }
    const seg = timeline.segments.find(
      (s) => s.kind === "clip" && project.clips[s.clipIndex]?.id === nextSlot.id
    );
    if (seg) {
      setIsPlaying(false);
      setCurrentTime(seg.startSec);
    }
    setSelection({ kind: "clip", id: nextSlot.id });
    pendingSlotIdRef.current = nextSlot.id;
    mediaInputRef.current?.click();
  }, [project.clips, timeline.segments]);

  const handleClearSlot = useCallback(
    (clipId: string) => {
      updateProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === clipId ? clearTemplateSlot(c) : c)),
        updatedAt: Date.now(),
      }));
      showToast("info", "Slot cleared — tap it anytime to drop in new media.");
    },
    [updateProject, showToast]
  );

  const handleAddOverlayFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const ov = await createOverlayFromFile(file, currentTime);
      updateProject((prev) => ({
        ...prev,
        overlays: [...(prev.overlays ?? []), ov],
        updatedAt: Date.now(),
      }));
      setSelection({ kind: "overlay", id: ov.id });
      showToast("ok", "Overlay added! Drag it on the video or adjust Mask & Chroma Key.");
    } catch {
      showToast("error", "Could not load overlay file.");
    }
  };

  const handleUploadStickerImage = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const st: StudioStickerLayer = {
      id: `st-${Date.now().toString(36)}`,
      kind: "image",
      content: file.name,
      label: file.name.replace(/\.[^.]+$/, ""),
      mimeType: file.type || "image/png",
      blob: file,
      objectUrl: url,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: Math.min(4, Math.max(1.5, timeline.totalDurationSec - currentTime)),
      x: 0.5,
      y: 0.5,
      scale: 1,
      rotation: 0,
      opacity: 1,
      animation: "pop",
    };
    updateProject((prev) => ({
      ...prev,
      stickers: [...(prev.stickers ?? []), st],
      updatedAt: Date.now(),
    }));
    setSelection({ kind: "sticker", id: st.id });
    showToast("ok", "Image sticker added — drag it on the preview to position.");
  };

  const handleUploadMusic = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const track = await createMusicFromFile(file);
      updateProject((prev) => ({ ...prev, music: track, updatedAt: Date.now() }));
      showToast(
        "ok",
        track.detectedBpm
          ? `Added "${track.name}" (${track.detectedBpm} BPM detected!).`
          : `Added "${track.name}" to Audio track.`
      );
    } catch {
      showToast("error", "Could not decode audio file. Try MP3, M4A, or WAV.");
    }
  };

  const handleUploadExtraAudio = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const clip = await createAudioClipFromFile(file, "music", currentTime);
      updateProject((prev) => ({
        ...prev,
        audioTracks: [...(prev.audioTracks ?? []), clip],
        updatedAt: Date.now(),
      }));
      setSelection({ kind: "audio", id: clip.id });
      showToast("ok", `Added audio track "${clip.name}" at ${currentTime.toFixed(1)}s.`);
    } catch {
      showToast("error", "Could not decode audio file.");
    }
  };

  const handleUploadLogo = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const logo = await createLogoFromFile(file);
      const preferredPos: LogoPosition =
        savedBrandKit?.branding.logoPosition && savedBrandKit.branding.logoPosition !== "hidden"
          ? savedBrandKit.branding.logoPosition
          : "top-left";
      updateProject((prev) => ({
        ...prev,
        logo,
        branding: {
          ...prev.branding,
          logoPosition:
            prev.branding.logoPosition === "hidden" ? preferredPos : prev.branding.logoPosition,
        },
        updatedAt: Date.now(),
      }));
      showToast("ok", "Brand logo uploaded — choose any corner or position below.");
    } catch {
      showToast("error", "Could not load logo image.");
    }
  };

  // ── CAPCUT EDIT ACTIONS ─────────────────────────────────────────────────────
  const handleSplitAtPlayhead = useCallback(() => {
    const res = splitClipAtTime(project, currentTime);
    if (!res) {
      showToast("info", "Move the playhead inside a clip (at least 0.3s from its edges) to split.");
      return;
    }
    updateProject(() => res.project);
    setSelection({ kind: "clip", id: res.newClipId });
    showToast("ok", `Clip split at ${currentTime.toFixed(1)}s.`);
  }, [project, currentTime, updateProject, showToast]);

  const handleFreezeFrame = useCallback(async () => {
    // Prefer the selected clip; clamp playhead into that section so Freeze never
    // duplicates the whole clip — it splits at the playhead and inserts a still.
    const selectedClip =
      selection.kind === "clip"
        ? project.clips.find((c) => c.id === selection.id && !c.isPlaceholder) ?? null
        : null;
    const tl = timeline;
    let freezeAt = currentTime;
    let targetClip = selectedClip;

    if (selectedClip) {
      const idx = project.clips.findIndex((c) => c.id === selectedClip.id);
      const seg = tl.segments.find((s) => s.kind === "clip" && s.clipIndex === idx);
      if (seg) {
        if (freezeAt < seg.startSec || freezeAt > seg.endSec) {
          freezeAt = Math.min(seg.endSec - 0.01, seg.startSec + Math.min(0.35, seg.durationSec * 0.4));
        }
      }
    } else {
      const seg = tl.segments.find(
        (s) => s.kind === "clip" && freezeAt >= s.startSec && freezeAt <= s.endSec
      );
      if (seg && seg.kind === "clip") {
        targetClip = project.clips[seg.clipIndex] ?? null;
        if (targetClip?.isPlaceholder) targetClip = null;
      }
    }

    if (!targetClip) {
      showToast("info", "Select a clip (or move the playhead onto one) to freeze a frame.");
      return;
    }

    const idx = project.clips.findIndex((c) => c.id === targetClip!.id);
    const seg = tl.segments.find((s) => s.kind === "clip" && s.clipIndex === idx);
    if (!seg || seg.kind !== "clip") {
      showToast("error", "Could not find that clip on the timeline.");
      return;
    }

    const localTime = Math.max(0, Math.min(seg.durationSec, freezeAt - seg.startSec));
    const sourceTime =
      targetClip.kind === "video"
        ? computeClipSourceVideoTime(targetClip, localTime, seg.durationSec)
        : 0;

    let blob: Blob | null = null;
    if (targetClip.kind === "image" && targetClip.blob && targetClip.blob.size > 0) {
      blob = targetClip.blob;
    } else {
      blob =
        (await canvasHandleRef.current?.captureClipFrameBlob(targetClip.id, sourceTime)) ??
        (await canvasHandleRef.current?.captureCurrentFrameBlob()) ??
        null;
    }
    if (!blob) {
      showToast("error", "Could not capture freeze frame from the playhead.");
      return;
    }

    const url = URL.createObjectURL(blob);
    const [w, h] = getDimensionsForAspect(project.aspectRatio ?? "9:16", "1080p");
    const freezeId = `freeze-${Date.now().toString(36)}`;
    const freezeClip: StudioClip = {
      id: freezeId,
      kind: "image",
      name: `Freeze ${freezeAt.toFixed(1)}s`,
      mimeType: blob.type || "image/png",
      blob,
      objectUrl: url,
      width: targetClip.width || w,
      height: targetClip.height || h,
      sourceDuration: 0,
      trimStart: 0,
      durationSec: 2,
      motion: "static",
      transitionIn: "none",
      muted: true,
    };

    const result = insertFreezeFrameAtTime(project, freezeAt, freezeClip);
    if (!result) {
      URL.revokeObjectURL(url);
      showToast("error", "Freeze needs the playhead on a filled clip section.");
      return;
    }

    flushSync(() => {
      updateProject(() => result.project);
    });
    setSelection({ kind: "clip", id: result.freezeClipId });
    setCurrentTime(result.seekSec);
    setIsPlaying(false);
    showToast("ok", "Freeze frame (2.0s still) inserted at playhead.");
  }, [
    currentTime,
    project,
    selection,
    timeline,
    project.aspectRatio,
    updateProject,
    showToast,
  ]);

  const handleExtractClipAudio = async (clip: StudioClip) => {
    try {
      const seg = timeline.segments.find(
        (s) => s.kind === "clip" && project.clips[s.clipIndex]?.id === clip.id
      );
      const startAt = seg ? seg.startSec : currentTime;
      const extracted = await extractAudioFromVideoClip(clip, startAt);
      updateProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => (c.id === clip.id ? { ...c, muted: true } : c)),
        audioTracks: [...(prev.audioTracks ?? []), extracted],
        updatedAt: Date.now(),
      }));
      setSelection({ kind: "audio", id: extracted.id });
      showToast("ok", "Audio extracted onto Audio track (original clip muted).");
    } catch {
      showToast("error", "This video clip has no decodable audio track.");
    }
  };

  // ── CLIP / LAYER CRUD ───────────────────────────────────────────────────────
  const handleUpdateClip = useCallback(
    (clipId: string, patch: Partial<StudioClip>, enableManual = false) => {
      updateProject((prev) => ({
        ...prev,
        useManualTimeline: enableManual ? true : prev.useManualTimeline,
        clips: prev.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
        updatedAt: Date.now(),
      }));

      // Instant-apply preview for transitions + visual/timing edits (same behaviour as filters/effects).
      const isTransitionEdit =
        patch.transitionIn !== undefined || patch.transitionDurationSec !== undefined;
      const isVisualOrTimingEdit =
        patch.colorGrade !== undefined ||
        patch.filterIntensity !== undefined ||
        patch.adjustments !== undefined ||
        patch.reversed !== undefined ||
        patch.speed !== undefined ||
        patch.speedCurve !== undefined ||
        patch.motion !== undefined ||
        patch.scale !== undefined ||
        patch.posX !== undefined ||
        patch.posY !== undefined ||
        patch.rotation !== undefined ||
        patch.opacity !== undefined ||
        patch.flipH !== undefined ||
        patch.flipV !== undefined ||
        patch.fitMode !== undefined ||
        patch.animIn !== undefined ||
        patch.animOut !== undefined ||
        patch.animDurationSec !== undefined ||
        patch.keyframes !== undefined ||
        patch.volume !== undefined ||
        patch.muted !== undefined ||
        patch.trimStart !== undefined ||
        patch.durationSec !== undefined;

      if (isTransitionEdit) {
        triggerTransitionAutoPreview(clipId, patch.transitionDurationSec);
        return;
      }
      if (isVisualOrTimingEdit) {
        const idx = project.clips.findIndex((c) => c.id === clipId);
        const seg =
          idx >= 0
            ? timeline.segments.find((s) => s.kind === "clip" && s.clipIndex === idx)
            : undefined;
        if (!seg) {
          triggerEditAutoPreview();
          return;
        }
        // Combo (in+out together): preview the whole section.
        if (patch.animIn !== undefined && patch.animOut !== undefined) {
          triggerEditAutoPreview({ startSec: seg.startSec, endSec: seg.endSec });
          return;
        }
        // Anim In: play the opening beat of the clip so the entrance is visible.
        if (patch.animIn !== undefined || patch.animDurationSec !== undefined) {
          const windowSec = Math.min(1.5, Math.max(0.7, seg.durationSec * 0.45));
          triggerEditAutoPreview({
            startSec: seg.startSec,
            endSec: Math.min(seg.endSec, seg.startSec + windowSec),
          });
          return;
        }
        // Anim Out: play the closing beat of the clip so the exit is visible.
        if (patch.animOut !== undefined) {
          const windowSec = Math.min(1.5, Math.max(0.7, seg.durationSec * 0.45));
          triggerEditAutoPreview({
            startSec: Math.max(seg.startSec, seg.endSec - windowSec),
            endSec: seg.endSec,
          });
          return;
        }
        triggerEditAutoPreview({ startSec: seg.startSec, endSec: seg.endSec });
      }
    },
    [
      project.clips,
      timeline.segments,
      triggerEditAutoPreview,
      triggerTransitionAutoPreview,
      updateProject,
    ]
  );

  const handleDuplicateClip = (clipId: string) => {
    updateProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === clipId);
      if (idx === -1) return prev;
      const orig = prev.clips[idx];
      const copy: StudioClip = {
        ...orig,
        id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: `${orig.name} (copy)`,
      };
      const next = [...prev.clips];
      next.splice(idx + 1, 0, copy);
      return { ...prev, clips: next, updatedAt: Date.now() };
    });
  };

  const handleMoveClip = (clipId: string, dir: -1 | 1) => {
    updateProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === clipId);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.clips.length) return prev;
      const next = [...prev.clips];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, clips: next, updatedAt: Date.now() };
    });
  };

  const handleReorderClip = (clipId: string, toIndex: number) => {
    updateProject((prev) => {
      const tl = computeTimeline(prev);
      const durById = new Map<string, number>();
      for (const seg of tl.segments) {
        if (seg.kind === "clip") {
          const c = prev.clips[seg.clipIndex];
          if (c) durById.set(c.id, seg.durationSec);
        }
      }
      const materialized = prev.clips.map((c) => ({
        ...c,
        durationSec: c.durationSec ?? durById.get(c.id) ?? 3,
      }));
      const nextClips = reorderClipsById(materialized, clipId, toIndex);
      if (!nextClips) return prev;
      return {
        ...prev,
        useManualTimeline: true,
        clips: nextClips,
        updatedAt: Date.now(),
      };
    });
    showToast("ok", "Clip moved on the timeline.");
  };

  const handleTrimClip = useCallback(
    (clipId: string, patch: Pick<StudioClip, "trimStart" | "durationSec">) => {
      updateProject((prev) => ({
        ...prev,
        useManualTimeline: true,
        clips: prev.clips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                trimStart: patch.trimStart ?? c.trimStart,
                durationSec: patch.durationSec ?? c.durationSec,
              }
            : c
        ),
        updatedAt: Date.now(),
      }));
    },
    [updateProject]
  );

  const handleSectionEditRemove = useCallback(
    (clipId: string, editId: string) => {
      updateProject((prev) => {
        const next = applySectionEditAction(prev, clipId, editId, "remove");
        return next ?? prev;
      });
      showToast("info", "Removed edit from section.");
    },
    [updateProject, showToast]
  );

  const handleDeleteClip = (clipId: string) => {
    updateProject((prev) => ({
      ...prev,
      clips: prev.clips.filter((c) => c.id !== clipId),
      updatedAt: Date.now(),
    }));
    setSelection({ kind: "none" });
  };

  const handleAddKeyframe = (clipId: string) => {
    const seg = timeline.segments.find(
      (s) => s.kind === "clip" && project.clips[s.clipIndex]?.id === clipId
    );
    const ratio = seg
      ? Math.max(0, Math.min(1, (currentTime - seg.startSec) / Math.max(0.1, seg.durationSec)))
      : 0.5;
    updateProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => {
        if (c.id !== clipId) return c;
        const existing = (c.keyframes ?? []).filter((k) => Math.abs(k.timeRatio - ratio) > 0.03);
        const kf = {
          id: `kf-${Date.now().toString(36)}`,
          timeRatio: Number(ratio.toFixed(3)),
          scale: c.scale ?? 1,
          posX: c.posX ?? 0,
          posY: c.posY ?? 0,
          rotation: c.rotation ?? 0,
          opacity: c.opacity ?? 1,
        };
        return { ...c, keyframes: [...existing, kf] };
      }),
    }));
    showToast("ok", `Keyframe ◆ added at ${Math.round(ratio * 100)}% of clip.`);
  };

  const handleClearKeyframes = (clipId: string) => {
    handleUpdateClip(clipId, { keyframes: [] });
  };

  const handleAddTextLayer = (presetId?: string) => {
    const preset = TEXT_STYLE_PRESETS.find((p) => p.id === presetId);
    const layer: StudioTextLayer = {
      id: `txt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      text: "Your Headline Here",
      startSec: Number(currentTime.toFixed(2)),
      durationSec: Math.min(4, Math.max(1.5, timeline.totalDurationSec - currentTime)),
      x: 0.5,
      y: 0.5,
      fontFamily: "editorial",
      fontSize: 58,
      bold: true,
      italic: false,
      uppercase: false,
      letterSpacing: 0.5,
      align: "center",
      color: "#ffffff",
      strokeColor: "#000000",
      strokeWidth: 0,
      bgColor: "#080b12",
      bgOpacity: 0.45,
      shadow: true,
      rotation: 0,
      opacity: 1,
      animation: "pop",
      stylePreset: presetId,
      ...(preset?.patch ?? {}),
    };
    updateProject((prev) => ({
      ...prev,
      textLayers: [...(prev.textLayers ?? []), layer],
      updatedAt: Date.now(),
    }));
    setSelection({ kind: "text", id: layer.id });
    setMobileSheet("edit");
  };

  const handleAddSticker = (
    kind: "emoji" | "badge",
    content: string,
    opts?: { bgColor?: string; color?: string }
  ) => {
    const st: StudioStickerLayer = {
      id: `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      kind,
      content,
      label: content,
      startSec: Number(currentTime.toFixed(2)),
      durationSec: Math.min(4, Math.max(1.5, timeline.totalDurationSec - currentTime)),
      x: 0.5,
      y: 0.35,
      scale: 1,
      rotation: 0,
      opacity: 1,
      bgColor: opts?.bgColor,
      color: opts?.color,
      animation: "pop",
    };
    updateProject((prev) => ({
      ...prev,
      stickers: [...(prev.stickers ?? []), st],
      updatedAt: Date.now(),
    }));
    setSelection({ kind: "sticker", id: st.id });
    showToast("ok", "Sticker added — drag it directly on the video preview!");
  };

  const handleToggleVideoEffect = (type: VideoEffectType, name: string) => {
    const target = resolveEffectTargetRange(
      project,
      timeline,
      selection,
      currentTime
    );
    const result = toggleVideoEffectOnRange(project, type, name, target);

    if (result.action === "limit-reached") {
      showToast(
        "info",
        `Max ${result.max} stacked effects on ${target.label}. Tap an active effect to turn it off first.`
      );
      return;
    }

    updateProject(() => result.project);

    if (result.action === "removed") {
      if (
        selection.kind === "effect" &&
        !(result.project.effects ?? []).some((e) => e.id === selection.id)
      ) {
        setSelection({ kind: "none" });
      }
      showToast("info", `Removed "${name}" from ${target.label}.`);
    } else if (result.action === "replaced") {
      showToast(
        "ok",
        `Replaced ${result.replacedNames.join(", ")} with "${name}" on ${target.label}.`
      );
      triggerEditAutoPreview({ startSec: target.startSec, endSec: target.endSec });
    } else {
      showToast("ok", `Added "${name}" to ${target.label}.`);
      triggerEditAutoPreview({ startSec: target.startSec, endSec: target.endSec });
    }
  };

  const handleRemoveEffectById = (effectId: string, name?: string) => {
    updateProject((prev) => ({
      ...prev,
      effects: (prev.effects ?? []).filter((e) => e.id !== effectId),
      updatedAt: Date.now(),
    }));
    if (selection.kind === "effect" && selection.id === effectId) {
      setSelection({ kind: "none" });
    }
    if (name) showToast("info", `Removed "${name}".`);
  };

  const handleClearAllFiltersAndEffects = () => {
    updateProject((prev) => ({
      ...prev,
      colorGrade: "natural",
      filterIntensity: 1,
      effects: [],
      clips: prev.clips.map((c) =>
        hasClipColorFilter(c) ? { ...c, colorGrade: "natural" } : c
      ),
      branding: prev.branding.showShimmer
        ? { ...prev.branding, showShimmer: false }
        : prev.branding,
      updatedAt: Date.now(),
    }));
    if (selection.kind === "effect") {
      setSelection({ kind: "none" });
    }
    showToast("info", "Cleared all filters & effects.");
  };

  const handlePreviewSfx = (preset: SfxPresetId) => {
    const { blob } = generateSfxWavBlob(preset);
    const url = URL.createObjectURL(blob);
    const a = new Audio(url);
    a.volume = 0.85;
    a.onended = () => URL.revokeObjectURL(url);
    void a.play().catch(() => {});
  };

  const handleAddSfxToTimeline = (preset: SfxPresetId) => {
    const clip = createSfxAudioClip(preset, currentTime);
    updateProject((prev) => ({
      ...prev,
      audioTracks: [...(prev.audioTracks ?? []), clip],
      updatedAt: Date.now(),
    }));
    setSelection({ kind: "audio", id: clip.id });
    handlePreviewSfx(preset);
    showToast("ok", `Added "${clip.name}" SFX at ${currentTime.toFixed(1)}s.`);
  };

  // ── VOICEOVER RECORDER ──────────────────────────────────────────────────────
  const handleToggleVoiceover = async () => {
    if (isRecordingVo) {
      voRecorderRef.current?.stop();
      setIsRecordingVo(false);
      if (voTimerRef.current) clearInterval(voTimerRef.current);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast("error", "Microphone recording is not available in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      voChunksRef.current = [];
      voStartAtRef.current = currentTime;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) voChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voChunksRef.current, { type: rec.mimeType || "audio/webm" });
        const dur = Math.max(0.5, voSeconds || 1);
        const voClip: StudioAudioClip = {
          id: `vo-${Date.now().toString(36)}`,
          kind: "voiceover",
          name: `Voiceover ${voStartAtRef.current.toFixed(1)}s`,
          mimeType: blob.type || "audio/webm",
          blob,
          objectUrl: URL.createObjectURL(blob),
          sourceDuration: dur,
          startSec: Number(voStartAtRef.current.toFixed(2)),
          trimStart: 0,
          durationSec: Number(dur.toFixed(2)),
          volume: 1.2,
          speed: 1,
          fadeInSec: 0.08,
          fadeOutSec: 0.12,
        };
        updateProject((prev) => ({
          ...prev,
          audioTracks: [...(prev.audioTracks ?? []), voClip],
          updatedAt: Date.now(),
        }));
        setSelection({ kind: "audio", id: voClip.id });
        setVoSeconds(0);
        showToast("ok", "Voiceover recorded onto Audio track!");
      };
      voRecorderRef.current = rec;
      setVoSeconds(0);
      setIsRecordingVo(true);
      setIsPlaying(true);
      rec.start(200);
      const startWall = performance.now();
      voTimerRef.current = window.setInterval(() => {
        setVoSeconds((performance.now() - startWall) / 1000);
      }, 100);
    } catch {
      showToast("error", "Microphone permission denied.");
    }
  };

  // ── LIVE SPEECH-TO-CAPTIONS (Web Speech API) ────────────────────────────────
  const handleToggleSpeechCaptions = () => {
    if (isDictating) {
      speechRecRef.current?.stop();
      setIsDictating(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (ev: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (ev: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      showToast(
        "info",
        "Live dictation is unavailable in this browser — paste your lines below to auto-time captions."
      );
      return;
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = "en-GB";
    rec.onresult = (ev) => {
      const finals: string[] = [];
      for (let i = 0; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) finals.push(ev.results[i][0].transcript.trim());
      }
      if (finals.length > 0) {
        setCaptionScript((prev) =>
          prev ? `${prev}\n${finals[finals.length - 1]}` : finals[finals.length - 1]
        );
      }
    };
    rec.onerror = () => setIsDictating(false);
    rec.onend = () => setIsDictating(false);
    speechRecRef.current = rec;
    setIsDictating(true);
    rec.start();
  };

  const handleGenerateCaptionsFromScript = () => {
    const layers = autoTimeScriptToCaptions(captionScript, timeline.totalDurationSec, currentTime);
    if (layers.length === 0) {
      showToast("info", "Type or dictate a script first.");
      return;
    }
    updateProject((prev) => ({
      ...prev,
      textLayers: [...(prev.textLayers ?? []), ...layers],
      updatedAt: Date.now(),
    }));
    setSelection({ kind: "text", id: layers[0].id });
    showToast("ok", `Generated ${layers.length} synced karaoke captions!`);
  };

  const handleImportSrt = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const text = await file.text();
    const layers = parseSrtToCaptions(text);
    if (layers.length === 0) {
      showToast("error", "No valid SRT captions found in that file.");
      return;
    }
    updateProject((prev) => ({
      ...prev,
      textLayers: [...(prev.textLayers ?? []), ...layers],
      updatedAt: Date.now(),
    }));
    showToast("ok", `Imported ${layers.length} captions from ${file.name}.`);
  };

  const handleExportSrt = () => {
    const caps = (project.textLayers ?? []).filter((t) => t.isCaption || t.text.trim());
    if (caps.length === 0) {
      showToast("info", "Add text or caption layers first.");
      return;
    }
    const srt = exportCaptionsToSrt(caps);
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "captions"}.srt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleMoveLayerOnCanvas = useCallback(
    (target: SelectionTarget, x: number, y: number) => {
      if (target.kind === "text") {
        setProject((prev) => ({
          ...prev,
          textLayers: (prev.textLayers ?? []).map((t) =>
            t.id === target.id ? { ...t, x, y } : t
          ),
        }));
      } else if (target.kind === "sticker") {
        setProject((prev) => ({
          ...prev,
          stickers: (prev.stickers ?? []).map((s) =>
            s.id === target.id ? { ...s, x, y } : s
          ),
        }));
      } else if (target.kind === "overlay") {
        setProject((prev) => ({
          ...prev,
          overlays: (prev.overlays ?? []).map((o) =>
            o.id === target.id ? { ...o, x, y } : o
          ),
        }));
      } else if (target.kind === "brandCard") {
        setProject((prev) => ({
          ...prev,
          branding: {
            ...prev.branding,
            brandCardPosition: "custom",
            brandCardX: x,
            brandCardY: y,
          },
        }));
      }
    },
    []
  );

  const handleTransformLayerOnCanvas = useCallback(
    (
      target: SelectionTarget,
      transform: {
        scale?: number;
        rotation?: number;
        posX?: number;
        posY?: number;
        x?: number;
        y?: number;
      }
    ) => {
      hasUserEditedRef.current = true;
      if (target.kind === "clip") {
        setProject((prev) => ({
          ...prev,
          clips: prev.clips.map((c) =>
            c.id === target.id
              ? {
                  ...c,
                  ...(transform.scale !== undefined ? { scale: transform.scale } : {}),
                  ...(transform.rotation !== undefined ? { rotation: transform.rotation } : {}),
                  ...(transform.posX !== undefined ? { posX: transform.posX } : {}),
                  ...(transform.posY !== undefined ? { posY: transform.posY } : {}),
                }
              : c
          ),
          updatedAt: Date.now(),
        }));
      } else if (target.kind === "overlay") {
        setProject((prev) => ({
          ...prev,
          overlays: (prev.overlays ?? []).map((o) =>
            o.id === target.id
              ? {
                  ...o,
                  ...(transform.scale !== undefined ? { scale: transform.scale } : {}),
                  ...(transform.rotation !== undefined ? { rotation: transform.rotation } : {}),
                  ...(transform.x !== undefined ? { x: transform.x } : {}),
                  ...(transform.y !== undefined ? { y: transform.y } : {}),
                }
              : o
          ),
          updatedAt: Date.now(),
        }));
      } else if (target.kind === "sticker") {
        setProject((prev) => ({
          ...prev,
          stickers: (prev.stickers ?? []).map((s) =>
            s.id === target.id
              ? {
                  ...s,
                  ...(transform.scale !== undefined ? { scale: transform.scale } : {}),
                  ...(transform.rotation !== undefined ? { rotation: transform.rotation } : {}),
                  ...(transform.x !== undefined ? { x: transform.x } : {}),
                  ...(transform.y !== undefined ? { y: transform.y } : {}),
                }
              : s
          ),
          updatedAt: Date.now(),
        }));
      } else if (target.kind === "text") {
        setProject((prev) => ({
          ...prev,
          textLayers: (prev.textLayers ?? []).map((t) =>
            t.id === target.id
              ? {
                  ...t,
                  ...(transform.scale !== undefined
                    ? { fontSize: Math.round(Math.max(16, Math.min(180, transform.scale * 52))) }
                    : {}),
                  ...(transform.rotation !== undefined ? { rotation: transform.rotation } : {}),
                  ...(transform.x !== undefined ? { x: transform.x } : {}),
                  ...(transform.y !== undefined ? { y: transform.y } : {}),
                }
              : t
          ),
          updatedAt: Date.now(),
        }));
      }
    },
    []
  );

  // ── SMART STUDIO TOOLS: AUTO-EDIT, BEAT-SYNC, SMART REFRAME, SAFE ZONES ─────
  const handleRunAutoEdit = async (files?: FileList | null) => {
    let sourceClips: StudioClip[] = [];
    if (files && files.length > 0) {
      let failed = 0;
      for (const file of Array.from(files)) {
        try {
          sourceClips.push(await createClipFromFile(file));
        } catch {
          failed++;
        }
      }
      if (failed > 0) {
        showToast("error", `${failed} file${failed === 1 ? "" : "s"} could not be read.`);
      }
    } else {
      sourceClips = project.clips.filter((c) => !c.isPlaceholder);
      if (sourceClips.length === 0) {
        autoEditInputRef.current?.click();
        return;
      }
    }
    if (sourceClips.length === 0) return;

    const svc = services.find((s) => s.id === autoEditServiceId) ?? null;
    const vibe = getAutoEditVibe(autoEditVibe);
    let firstClipId: string | null = null;
    updateProject((prev) => {
      const res = buildAutoEditProject(prev, {
        vibeId: autoEditVibe,
        clips: sourceClips,
        service: svc,
        includeText: autoEditAddText,
        includeEffect: autoEditAddEffect,
        includeOutroQr: autoEditAddOutroQr,
        snapToMusicBeat: Boolean(prev.music),
      });
      firstClipId = res.project.clips[0]?.id ?? null;
      return res.project;
    });
    if (svc) {
      setCaptionCategory(inferServiceCategory(svc));
    }
    setIsPlaying(false);
    setCurrentTime(0);
    if (firstClipId) setSelection({ kind: "clip", id: firstClipId });
    setMobileSheet("timeline");
    showToast(
      "ok",
      `Auto-Edit built "${vibe.name}" with ${sourceClips.length} clip${sourceClips.length === 1 ? "" : "s"}!`
    );
  };

  const handleSnapToBeats = useCallback(
    (overrideBeats?: 2 | 4 | 8) => {
      if (!project.music) {
        showToast("info", "Upload a music track in Audio first to sync cuts to the beat.");
        return;
      }
      const cadence = overrideBeats ?? beatsPerCut;
      const res = snapClipsToBeats(project, cadence);
      if (!res) {
        showToast("info", "Add at least one clip to snap cuts to the beat.");
        return;
      }
      updateProject(() => res.project);
      showToast(
        "ok",
        `Snapped ${res.snappedCount} cut${res.snappedCount === 1 ? "" : "s"} to ${cadence}-beat rhythm (${res.bpm} BPM).`
      );
    },
    [project, beatsPerCut, updateProject, showToast]
  );

  const handleAutoFocusClip = useCallback(
    async (clipId: string) => {
      const res = await canvasHandleRef.current?.detectFocalForClip(clipId);
      if (!res) {
        showToast("info", "Wait a moment for the clip to finish loading, then tap Auto-Focus again.");
        return;
      }
      handleUpdateClip(clipId, {
        focalX: res.focalX,
        focalY: res.focalY,
        focalSource: res.source,
      });
      showToast(
        "ok",
        res.source === "auto-face"
          ? "Face detected & framed cleanly!"
          : "Subject auto-focused for this frame."
      );
    },
    [handleUpdateClip, showToast]
  );

  const handleSmartReframeAll = useCallback(async () => {
    const filled = project.clips.filter((c) => !c.isPlaceholder);
    if (filled.length === 0) {
      showToast("info", "Add photos or videos first to run Smart Reframe.");
      return;
    }
    setIsAutoReframing(true);
    try {
      const updates = new Map<
        string,
        { focalX: number; focalY: number; focalSource: "auto-face" | "auto-saliency" }
      >();
      let faceCount = 0;
      for (const clip of filled) {
        const res = await canvasHandleRef.current?.detectFocalForClip(clip.id);
        if (res) {
          updates.set(clip.id, {
            focalX: res.focalX,
            focalY: res.focalY,
            focalSource: res.source,
          });
          if (res.source === "auto-face") faceCount++;
        }
      }
      if (updates.size === 0) {
        showToast("info", "Clips are still loading — try Smart Reframe again in a second.");
        return;
      }
      updateProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          const hit = updates.get(c.id);
          return hit ? { ...c, ...hit } : c;
        }),
        updatedAt: Date.now(),
      }));
      showToast(
        "ok",
        faceCount > 0
          ? `Smart Reframed ${updates.size} clip${updates.size === 1 ? "" : "s"} (${faceCount} face-centered).`
          : `Smart Reframed ${updates.size} clip${updates.size === 1 ? "" : "s"} around the main subject.`
      );
    } finally {
      setIsAutoReframing(false);
    }
  }, [project.clips, updateProject, showToast]);

  const handlePickFocalPoint = useCallback((clipId: string, focalX: number, focalY: number) => {
    hasUserEditedRef.current = true;
    setProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        c.id === clipId ? { ...c, focalX, focalY, focalSource: "manual" } : c
      ),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleTogglePickFocal = useCallback(
    (clipId: string) => {
      setPickingFocalClipId((cur) => {
        const next = cur === clipId ? null : clipId;
        if (next) {
          const seg = timeline.segments.find(
            (s) => s.kind === "clip" && project.clips[s.clipIndex]?.id === clipId
          );
          if (seg) {
            setIsPlaying(false);
            setCurrentTime(seg.startSec + Math.min(0.4, seg.durationSec * 0.25));
          }
          showToast("info", "Tap or drag on the video preview to set the focus point.");
        }
        return next;
      });
    },
    [timeline.segments, project.clips, showToast]
  );

  const handleCycleSafeZone = useCallback(() => {
    setSafeZoneMode((cur) => {
      const idx = SAFE_ZONE_CYCLE.indexOf(cur);
      const next = SAFE_ZONE_CYCLE[(idx + 1) % SAFE_ZONE_CYCLE.length];
      showToast(
        "info",
        next === "off"
          ? "Safe-zone guide hidden."
          : `${SAFE_ZONE_GUIDES[next].label} safe-zone guide on (preview only).`
      );
      return next;
    });
  }, [showToast]);

  const handleJumpToOutro = useCallback(() => {
    if (!project.branding.showOutroCard) {
      updateProject((p) => ({
        ...p,
        branding: { ...p.branding, showOutroCard: true },
      }));
    }
    const outroSeg = timeline.segments.find((s) => s.kind === "outro");
    setIsPlaying(false);
    setCurrentTime(
      outroSeg
        ? outroSeg.startSec + Math.min(1.1, outroSeg.durationSec * 0.55)
        : Math.max(0, timeline.totalDurationSec - 0.8)
    );
  }, [project.branding.showOutroCard, timeline.segments, timeline.totalDurationSec, updateProject]);

  // ── SAVE / LOAD / PRESETS / EXPORT ──────────────────────────────────────────
  const handleSaveProject = async () => {
    setSavingProject(true);
    try {
      await saveStudioProject(project);
      await refreshLibrary();
      showToast("ok", `Saved "${project.name}" locally on this device.`);
    } catch {
      showToast("error", "Could not save project to browser storage.");
    } finally {
      setSavingProject(false);
    }
  };

  const handleLoadSavedProject = async (id: string) => {
    try {
      const loaded = await loadSavedProject(id);
      if (!loaded) return;
      setProject(loaded);
      setDraftAvailable(null);
      setCurrentTime(0);
      setIsPlaying(false);
      setSelection({ kind: "none" });
      setShowLibraryModal(false);
      showToast("ok", `Loaded "${loaded.name}".`);
    } catch {
      showToast("error", "Could not load saved project.");
    }
  };

  const handleResumeDraft = () => {
    if (!draftAvailable) return;
    setProject(draftAvailable);
    setDraftAvailable(null);
    hasUserEditedRef.current = true;
    setCurrentTime(0);
    setIsPlaying(false);
    setSelection({ kind: "none" });
    showToast("ok", `Resumed your unsaved draft "${draftAvailable.name}".`);
  };

  const handleDismissDraft = async () => {
    setDraftAvailable(null);
    await clearStudioDraft().catch(() => {});
  };

  const handleSavePreset = async (explicitName?: string) => {
    const name = (explicitName ?? presetNameInput).trim() || `${project.name || "Salon"} Template`;
    const preset = buildCustomTemplatePresetFromProject(project, name);
    await saveTemplatePreset(preset);
    setPresetNameInput("");
    await refreshLibrary();
    showToast("ok", `Saved "${name}" to My Templates!`);
  };

  const handleApplyCustomTemplate = (pr: StudioTemplatePreset) => {
    let firstSlotId: string | null = null;
    updateProject((prev) => {
      const next = applyCustomTemplatePreset(prev, pr);
      const firstEmpty = next.clips.find((c) => c.isPlaceholder);
      firstSlotId = firstEmpty?.id ?? next.clips[0]?.id ?? null;
      return next;
    });
    setIsPlaying(false);
    setCurrentTime(0);
    if (firstSlotId) setSelection({ kind: "clip", id: firstSlotId });
    setShowLibraryModal(false);
    setMobileSheet("timeline");
    showToast("ok", `Applied your template "${pr.name}".`);
  };

  const handleApplyExportPreset = (presetId: PlatformExportPresetId) => {
    const preset = getPlatformExportPreset(presetId);
    setSelectedExportPreset(presetId);
    setExportRes(preset.resolution);
    setExportQuality(preset.quality);
    setSafeZoneMode(preset.safeZone);
    updateProject((p) => ({
      ...p,
      aspectRatio: preset.aspectRatio,
      fps: preset.fps,
    }));
    showToast("ok", `Export preset: ${preset.label} (${preset.detail})`);
  };

  const handleStartExport = async () => {
    if (isExporting) return;
    setIsPlaying(false);
    setIsExporting(true);
    setExportResult(null);
    if (exportResultUrl) {
      URL.revokeObjectURL(exportResultUrl);
      setExportResultUrl(null);
    }
    const ctrl = new AbortController();
    exportAbortRef.current = ctrl;
    try {
      const exportProject = prepareProjectForExport(project, {
        excludeMusic: exportWithoutMusic,
      });
      const res = await exportReelVideo({
        project: exportProject,
        resolution: exportRes,
        quality: exportQuality,
        onProgress: setExportProgress,
        signal: ctrl.signal,
      });
      setExportResult(res);
      const url = URL.createObjectURL(res.blob);
      setExportResultUrl(url);
      showToast(
        "ok",
        exportWithoutMusic
          ? `Exported ${res.width}×${res.height} ${res.fileExtension.toUpperCase()} (no music — ready for Instagram audio)!`
          : `Exported ${res.width}×${res.height} ${res.fileExtension.toUpperCase()}!`
      );
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        showToast("error", err instanceof Error ? err.message : "Export failed.");
      }
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  };

  const handleDownloadExport = () => {
    if (!exportResult || !exportResultUrl) return;
    const a = document.createElement("a");
    a.href = exportResultUrl;
    a.download = exportResult.filename;
    a.click();
  };

  const handleShareExport = async () => {
    if (!exportResult) return;
    const file = new File([exportResult.blob], exportResult.filename, {
      type: exportResult.mimeType,
    });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: project.name }).catch(() => {});
    } else {
      handleDownloadExport();
    }
  };

  const defaultInstagramCaption = useMemo(() => {
    const selectedSvc = services.find((s) => s.id === autoEditServiceId) ?? null;
    const inferred = inferServiceCategory(
      selectedSvc ?? {
        name: project.text.headline?.trim() || project.name || "",
        category: project.text.subheadline?.trim() || "",
      }
    );
    const pack = generateSalonSocialPack({
      category: inferred,
      tone: "luxury",
      service: selectedSvc,
      brandName: project.branding.brandName || "Be Beauty Bar",
      handle: project.branding.handle || "@bebeautybar",
      bookingUrl: project.branding.bookingUrl || "bbbar.co.uk",
      location: captionLocation,
      includeHashtags: true,
      includeCta: true,
      isBeforeAfter:
        project.templateId === "before-after-reveal" ||
        project.templateId === "before-after-split",
    });
    return pack.fullPost;
  }, [
    services,
    autoEditServiceId,
    project.text.headline,
    project.text.subheadline,
    project.name,
    project.templateId,
    project.branding.brandName,
    project.branding.handle,
    project.branding.bookingUrl,
    captionLocation,
  ]);

  const instagramCaption = igCaption ?? defaultInstagramCaption;

  const handleGenerateSocialCaption = () => {
    const selectedSvc = services.find((s) => s.id === autoEditServiceId) ?? null;
    const nextVariant = captionVariant + 1;
    setCaptionVariant(nextVariant);
    const pack = generateSalonSocialPack({
      category: captionCategory,
      tone: captionTone,
      service: selectedSvc,
      customNote: captionNote.trim() || undefined,
      brandName: project.branding.brandName || "Be Beauty Bar",
      handle: project.branding.handle || "@bebeautybar",
      bookingUrl: project.branding.bookingUrl || "bbbar.co.uk",
      location: captionLocation,
      includeHashtags: captionIncludeHashtags,
      includeCta: captionIncludeCta,
      isBeforeAfter:
        project.templateId === "before-after-reveal" ||
        project.templateId === "before-after-split",
      variantIndex: nextVariant,
    });
    setIgCaption(pack.fullPost);
    showToast("ok", "Generated salon caption, CTA & local hashtags!");
  };

  const handleCopySocialCaption = async () => {
    try {
      await navigator.clipboard?.writeText(instagramCaption);
      setCaptionCopied(true);
      showToast("ok", "Caption & hashtags copied — ready to paste in Instagram.");
      window.setTimeout(() => setCaptionCopied(false), 2000);
    } catch {
      showToast("info", "Select and copy the caption text directly below.");
    }
  };

  const handlePostToInstagram = async () => {
    if (!exportResult) return;
    try {
      await navigator.clipboard?.writeText(instagramCaption);
    } catch {
      // Clipboard may be unavailable; caption stays visible in the modal.
    }
    const file = new File([exportResult.blob], exportResult.filename, {
      type: exportResult.mimeType,
    });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: project.name, text: instagramCaption });
        showToast("ok", "Pick Instagram, then paste your caption (already copied).");
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          showToast("error", "Could not open the share sheet.");
        }
      }
      return;
    }
    handleDownloadExport();
    showToast(
      "info",
      "Video downloaded and caption copied. Open Instagram, tap +, and choose the video."
    );
  };

  const openTool = (tool: StudioToolTab) => {
    setDesktopTool(tool);
    setMobileSheet((prev) => (prev === tool ? "timeline" : tool));
  };

  const openDockItem = (item: PrimaryDockItem) => {
    const current = isDesktop ? desktopTool : mobileSheet;
    if (item.tools && item.tools.length > 0) {
      const groupTools = item.tools as StudioToolTab[];
      if (!isDesktop && groupTools.includes(current)) {
        setMobileSheet("timeline");
        return;
      }
      const next = groupTools.includes(current) ? current : item.defaultTool;
      setDesktopTool(next);
      if (!isDesktop) setMobileSheet(next);
      return;
    }
    openTool(item.defaultTool);
  };

  const isDockItemActive = (item: PrimaryDockItem, current: StudioToolTab) =>
    item.tools
      ? (item.tools as StudioToolTab[]).includes(current)
      : current === item.defaultTool;

  const dockBadgeCount = (item: PrimaryDockItem) => {
    if (item.id === "look") return activeFiltersCount + activeEffectsCount;
    if (item.defaultTool === "filters") return activeFiltersCount;
    if (item.defaultTool === "effects") return activeEffectsCount;
    return 0;
  };

  const renderDrawerChrome = (activeTool: StudioToolTab, opts?: { onClose?: () => void }) => {
    const meta = activeTool === "timeline" ? null : TOOL_META[activeTool];
    const group = dockGroupForTool(activeTool);
    const dockItem = findDockItemForTool(activeTool);
    return (
      <div className="shrink-0 border-b border-[#e8ecf6] bg-[#fafbfe]">
        <div className="flex items-center justify-between px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16233b]">
            <span
              className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] ${
                meta?.headerBadgeCls ?? dockItem?.headerBadgeCls ?? "bg-[#ede9fe] text-[#6d28d9]"
              }`}
            >
              {meta?.icon ?? dockItem?.icon ?? "✦"}
            </span>
            {dockItem?.label ?? meta?.label ?? "Tools"}
          </span>
          {opts?.onClose ? (
            <button
              type="button"
              onClick={opts.onClose}
              aria-label="Close tools"
              title="Close"
              className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg border border-[#d8e2f0] bg-[#ffffff] px-1.5 text-[11px] font-bold text-[#475569] hover:bg-[#f1f5f9] touch-manipulation"
            >
              ✕
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLibraryModal(true)}
              className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[10px] font-semibold text-[#b45309] hover:bg-[#fde68a] transition"
            >
              Library
            </button>
          )}
        </div>
        {group && (
          <div
            role="tablist"
            aria-label="Tool options"
            className="flex gap-1 px-2 pb-2"
          >
            {group.map((toolId) => {
              const toolMeta = TOOL_META[toolId];
              const selected = activeTool === toolId;
              return (
                <button
                  key={toolId}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => openTool(toolId)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold touch-manipulation transition ${
                    selected
                      ? "bg-[#16233b] text-[#ffffff] shadow-sm"
                      : "bg-[#ffffff] text-[#475569] border border-[#d8e2f0] hover:bg-[#f8fafc]"
                  }`}
                >
                  {toolMeta.shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  /**
   * Timeline / strip selection: update selection only — never mutate clip/project edits.
   * Immediately seek the playhead into the selected section so the preview shows its frame.
   */
  const handleSelectOnTimeline = useCallback(
    (target: SelectionTarget) => {
      setSelection(target);
      if (target.kind === "none" || target.kind === "brandCard") return;

      const range = resolvePlaybackRange(project, timeline, target, false);
      if (!range.isScoped) return;

      // Pause and show the selected section's frame (slightly inset from the in-point).
      setIsPlaying(false);
      if (autoPreviewTimerRef.current !== null) {
        window.clearTimeout(autoPreviewTimerRef.current);
        autoPreviewTimerRef.current = null;
      }
      const inset = Math.min(0.12, Math.max(0, (range.endSec - range.startSec) * 0.08));
      setCurrentTime(Number((range.startSec + inset).toFixed(3)));
      canvasHandleRef.current?.unlockPlayback();
    },
    [project, timeline]
  );

  const handleSelectTransitionForClip = (clipId: string) => {
    handleSelectOnTimeline({ kind: "clip", id: clipId });
    setMobileSheet("edit");
    // Show the cut transition immediately when the transition handle is pressed.
    triggerTransitionAutoPreview(clipId);
  };

  const handleDeleteOutro = useCallback(() => {
    updateProject((p) => ({
      ...p,
      branding: { ...p.branding, showOutroCard: false },
      updatedAt: Date.now(),
    }));
    setSelection({ kind: "none" });
    showToast("info", "Outro removed from the timeline.");
  }, [showToast, updateProject]);

  const inspectorNode = (
    <StudioInspector
      project={project}
      selection={selection}
      currentTime={currentTime}
      totalDurationSec={timeline.totalDurationSec}
      onUpdateClip={handleUpdateClip}
      onApplyTransitionToAll={(style) => {
        updateProject((prev) => ({
          ...prev,
          transition: style,
          clips: prev.clips.map((c) => ({ ...c, transitionIn: style })),
        }));
        // Preview the first real cut so the transition is visible immediately.
        const firstCut = project.clips.find(
          (c, i) => i > 0 && !c.isPlaceholder && (c.transitionIn ?? style) !== "none"
        );
        if (firstCut) {
          triggerTransitionAutoPreview(firstCut.id);
        } else if (selection.kind === "clip") {
          triggerTransitionAutoPreview(selection.id);
        } else {
          triggerEditAutoPreview();
        }
      }}
      onSplitAtPlayhead={handleSplitAtPlayhead}
      onFreezeFrame={() => void handleFreezeFrame()}
      onExtractClipAudio={(c) => void handleExtractClipAudio(c)}
      onDuplicateClip={handleDuplicateClip}
      onMoveClip={handleMoveClip}
      onDeleteClip={handleDeleteClip}
      onAddKeyframe={handleAddKeyframe}
      onClearKeyframes={handleClearKeyframes}
      onUpdateOverlay={(id, patch) =>
        updateProject((prev) => ({
          ...prev,
          overlays: (prev.overlays ?? []).map((o) => (o.id === id ? { ...o, ...patch } : o)),
        }))
      }
      onDeleteOverlay={(id) => {
        updateProject((prev) => ({
          ...prev,
          overlays: (prev.overlays ?? []).filter((o) => o.id !== id),
        }));
        setSelection({ kind: "none" });
      }}
      onUpdateTextLayer={(id, patch) => {
        updateProject((prev) => ({
          ...prev,
          textLayers: (prev.textLayers ?? []).map((t) => (t.id === id ? { ...t, ...patch } : t)),
        }));
        if (patch.animation !== undefined) {
          const tx = (project.textLayers ?? []).find((t) => t.id === id);
          if (tx) {
            triggerEditAutoPreview({
              startSec: tx.startSec,
              endSec: tx.startSec + Math.max(0.8, Math.min(2.2, tx.durationSec)),
            });
          }
        }
      }}
      onDuplicateTextLayer={(id) =>
        updateProject((prev) => {
          const orig = (prev.textLayers ?? []).find((t) => t.id === id);
          if (!orig) return prev;
          const copy: StudioTextLayer = {
            ...orig,
            id: `txt-${Date.now().toString(36)}`,
            y: Math.min(0.88, orig.y + 0.08),
          };
          return { ...prev, textLayers: [...(prev.textLayers ?? []), copy] };
        })
      }
      onDeleteTextLayer={(id) => {
        updateProject((prev) => ({
          ...prev,
          textLayers: (prev.textLayers ?? []).filter((t) => t.id !== id),
        }));
        setSelection({ kind: "none" });
      }}
      onUpdateSticker={(id, patch) => {
        updateProject((prev) => ({
          ...prev,
          stickers: (prev.stickers ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s)),
        }));
        if (patch.animation !== undefined) {
          const st = (project.stickers ?? []).find((s) => s.id === id);
          if (st) {
            triggerEditAutoPreview({
              startSec: st.startSec,
              endSec: st.startSec + Math.max(0.8, Math.min(2.2, st.durationSec)),
            });
          }
        }
      }}
      onDeleteSticker={(id) => {
        updateProject((prev) => ({
          ...prev,
          stickers: (prev.stickers ?? []).filter((s) => s.id !== id),
        }));
        setSelection({ kind: "none" });
      }}
      onUpdateEffect={(id, patch) =>
        updateProject((prev) => ({
          ...prev,
          effects: (prev.effects ?? []).map((e) => (e.id === id ? { ...e, ...patch } : e)),
        }))
      }
      onDeleteEffect={(id) => {
        updateProject((prev) => ({
          ...prev,
          effects: (prev.effects ?? []).filter((e) => e.id !== id),
        }));
        setSelection({ kind: "none" });
      }}
      onUpdateAudioClip={(id, patch) =>
        updateProject((prev) => ({
          ...prev,
          audioTracks: (prev.audioTracks ?? []).map((a) =>
            a.id === id ? { ...a, ...patch } : a
          ),
        }))
      }
      onDeleteAudioClip={(id) => {
        updateProject((prev) => ({
          ...prev,
          audioTracks: (prev.audioTracks ?? []).filter((a) => a.id !== id),
        }));
        setSelection({ kind: "none" });
      }}
      onFillOrReplaceClip={handleFillSlotClick}
      onClearSlot={handleClearSlot}
      pickingFocalClipId={pickingFocalClipId}
      onTogglePickFocal={handleTogglePickFocal}
      onAutoFocusClip={(clipId) => void handleAutoFocusClip(clipId)}
    />
  );

  const emptySlotCount = project.clips.filter((c) => c.isPlaceholder).length;

  const renderBrandCardControls = () => {
    const enabled = project.showTemplateText !== false;
    const cardPos = project.branding.brandCardPosition ?? "bottom";
    const isDraggingBrandCard = selection.kind === "brandCard";

    return (
      <div className="space-y-2 rounded-xl border border-[#dce5f2] bg-[#f8fafd] p-2.5">
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <div>
            <div className="font-semibold text-[#16233b]">Brand Card Overlay</div>
            <div className="text-[10px] text-[#5b6f8c]">
              Optional salon title, subtitle &amp; booking line
            </div>
          </div>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              const checked = e.target.checked;
              updateProject((p) => ({ ...p, showTemplateText: checked }));
              if (!checked && selection.kind === "brandCard") {
                setSelection({ kind: "none" });
              }
            }}
            className="h-4 w-4 accent-[#1e3a5f]"
          />
        </label>

        {enabled && (
          <div className="space-y-2 pt-1">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                  Card Position
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (isDraggingBrandCard) {
                      setSelection({ kind: "none" });
                    } else {
                      setSelection({ kind: "brandCard" });
                      showToast("info", "Drag directly on the video preview to move the Brand Card.");
                    }
                  }}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                    isDraggingBrandCard
                      ? "bg-[#7c3aed] text-[#ffffff]"
                      : "border border-[#c4b5fd] bg-[#f5f3ff] text-[#6d28d9] hover:bg-[#ede9fe]"
                  }`}
                >
                  {isDraggingBrandCard ? "✓ Dragging on Video" : "✋ Drag on Video"}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {BRAND_CARD_POSITION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateProject((p) => ({
                        ...p,
                        branding: { ...p.branding, brandCardPosition: opt.id },
                      }))
                    }
                    className={`rounded py-1 text-[10px] font-semibold transition ${
                      opt.id === "middle" ? "col-span-3" : ""
                    } ${
                      cardPos === opt.id
                        ? "bg-[#1e3a5f] text-[#ffffff]"
                        : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {cardPos === "custom" && (
                <div className="text-[10px] text-[#6d28d9]">
                  Custom position ({Math.round((project.branding.brandCardX ?? 0.5) * 100)}%,{" "}
                  {Math.round((project.branding.brandCardY ?? 0.8) * 100)}%) — pick a preset above
                  or keep dragging on the preview.
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <input
                type="text"
                value={project.text.eyebrow}
                onChange={(e) =>
                  updateProject((p) => ({
                    ...p,
                    text: { ...p.text, eyebrow: e.target.value },
                  }))
                }
                placeholder="Eyebrow (e.g. BE BEAUTY BAR)"
                className={FIELD_CLS}
              />
              <input
                type="text"
                value={project.text.headline}
                onChange={(e) =>
                  updateProject((p) => ({
                    ...p,
                    text: { ...p.text, headline: e.target.value },
                  }))
                }
                placeholder="Headline"
                className={FIELD_CLS}
              />
              <input
                type="text"
                value={project.text.subheadline}
                onChange={(e) =>
                  updateProject((p) => ({
                    ...p,
                    text: { ...p.text, subheadline: e.target.value },
                  }))
                }
                placeholder="Subheadline"
                className={FIELD_CLS}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={project.text.priceBadge}
                  onChange={(e) =>
                    updateProject((p) => ({
                      ...p,
                      text: { ...p.text, priceBadge: e.target.value },
                    }))
                  }
                  placeholder="Price (e.g. £45)"
                  className={FIELD_CLS}
                />
                <input
                  type="text"
                  value={project.text.ctaText}
                  onChange={(e) =>
                    updateProject((p) => ({
                      ...p,
                      text: { ...p.text, ctaText: e.target.value },
                    }))
                  }
                  placeholder="CTA line"
                  className={FIELD_CLS}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ── SHARED TOOL DRAWERS ─────────────────────────────────────────────────────
  const renderToolDrawer = (activeTool: StudioToolTab) => {
    switch (activeTool) {
      case "edit":
        return inspectorNode;

      case "media":
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            <button
              type="button"
              onClick={() => {
                pendingSlotIdRef.current = null;
                mediaInputRef.current?.click();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e11d48] to-[#f43f5e] py-3.5 text-sm font-bold text-[#ffffff] shadow-[0_6px_16px_rgba(225,29,72,0.28)] hover:opacity-95 transition"
            >
              {emptySlotCount > 0
                ? `+ Fill ${emptySlotCount} empty slot${emptySlotCount === 1 ? "" : "s"}`
                : "+ Add photos & videos"}
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleSplitAtPlayhead}
                className="rounded-lg border border-[#bae6fd] bg-[#f0f9ff] py-2 text-[11px] font-semibold text-[#0369a1] hover:bg-[#e0f2fe] transition"
              >
                ✂ Split here
              </button>
              <button
                type="button"
                onClick={() => void handleFreezeFrame()}
                className="rounded-lg border border-[#a5f3fc] bg-[#ecfeff] py-2 text-[11px] font-semibold text-[#0e7490] hover:bg-[#cffafe] transition"
              >
                ❄ Freeze shot
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setDesktopTool("templates");
                setMobileSheet("templates");
              }}
              className="flex w-full items-center justify-between rounded-xl border border-[#ddd6fe] bg-gradient-to-r from-[#f5f3ff] via-[#fdf2f8] to-[#fffbeb] px-3 py-2.5 text-left transition hover:border-[#a78bfa]"
            >
              <div>
                <div className="text-[11px] font-bold text-[#6d28d9]">✦ Quick Auto-Edit</div>
                <div className="text-[10px] text-[#526580]">
                  Pick a vibe — we build the Reel for you
                </div>
              </div>
              <span className="rounded-full bg-[#7c3aed] px-2.5 py-1 text-[10px] font-semibold text-[#ffffff]">
                Open
              </span>
            </button>

            {project.clips.length === 0 ? (
              <div className="rounded-2xl border border-[#e9d5ff] bg-gradient-to-br from-[#faf5ff] via-[#ffffff] to-[#fff1f2] p-4 text-center space-y-2">
                <p className="text-sm font-bold text-[#7e22ce]">Make a Reel in minutes</p>
                <p className="text-[11px] text-[#526580] leading-relaxed">
                  Start with photos from your camera roll, or browse a ready-made salon template.
                  Your edits stay on this device.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDesktopTool("templates");
                    setMobileSheet("templates");
                  }}
                  className="w-full rounded-xl border border-[#c4b5fd] bg-[#ffffff] py-2.5 text-[12px] font-bold text-[#6d28d9] hover:bg-[#f5f3ff] transition"
                >
                  Browse templates
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {project.clips.map((clip, i) => {
                  const isSel = selection.kind === "clip" && selection.id === clip.id;
                  if (clip.isPlaceholder) {
                    return (
                      <div
                        key={clip.id}
                        onClick={() => handleFillSlotClick(clip.id)}
                        className={`flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed p-2 transition ${
                          isSel
                            ? "border-[#7c3aed] bg-[#ede9fe]"
                            : "border-[#c4b5fd] bg-[#f5f3ff] hover:border-[#7c3aed]"
                        }`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7c3aed] text-sm font-bold text-[#ffffff]">
                          +
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold text-[#4c1d95]">
                            Slot {i + 1}: {clip.slotLabel || clip.name}
                          </div>
                          <div className="truncate text-[10px] text-[#6d28d9]">
                            {(clip.durationSec ?? 3).toFixed(1)}s · {clip.slotHint || "Tap to add media"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFillSlotClick(clip.id);
                          }}
                          className="rounded-lg bg-[#7c3aed] px-2.5 py-1 text-[10px] font-semibold text-[#ffffff] hover:bg-[#6d28d9]"
                        >
                          + Add
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={clip.id}
                      onClick={() => handleSelectOnTimeline({ kind: "clip", id: clip.id })}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2 transition ${
                        isSel
                          ? "border-[#1e3a5f] bg-[#e9f2ff] ring-1 ring-[#1e3a5f]/25"
                          : "border-[#dce5f2] bg-[#ffffff] hover:border-[#9eb7da]"
                      }`}
                    >
                      {clip.kind === "image" && clip.objectUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={clip.objectUrl}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded-lg object-cover border border-[#d5e0ef]"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e6effb] text-xs font-bold text-[#1e3a5f]">
                          ▶
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-[#16233b]">
                          {i + 1}. {clip.slotLabel ? `${clip.slotLabel} · ${clip.name}` : clip.name}
                        </div>
                        <div className="text-[10px] text-[#5b6f8c]">
                          {clip.kind.toUpperCase()}
                          {clip.durationSec ? ` · ${clip.durationSec.toFixed(1)}s` : ""}
                          {clip.speed && clip.speed !== 1 ? ` · ${clip.speed}×` : ""}
                          {clip.reversed ? " · REV" : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFillSlotClick(clip.id);
                        }}
                        title="Replace media in this slot"
                        className="rounded-lg border border-[#c4b5fd] bg-[#f5f3ff] px-2 py-1 text-[10px] font-semibold text-[#5b21b6] hover:bg-[#ede9fe]"
                      >
                        ↻
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectOnTimeline({ kind: "clip", id: clip.id });
                          setMobileSheet("edit");
                        }}
                        className="rounded-lg border border-[#cdd9ea] bg-[#f4f7fc] px-2.5 py-1 text-[10px] font-semibold text-[#1e3a5f] hover:bg-[#e5eefb]"
                      >
                        Edit
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case "audio":
        return (
          <div className="space-y-3.5 p-3 text-xs text-[#16233b]">
            <div className="space-y-2 rounded-xl border border-[#a7f3d0] bg-[#ecfdf5] p-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#065f46]">Soundtrack / Music</span>
                <button
                  type="button"
                  onClick={() => musicInputRef.current?.click()}
                  className="rounded-lg bg-gradient-to-r from-[#059669] to-[#14b8a6] px-2.5 py-1 text-[10px] font-bold text-[#ffffff] shadow-2xs hover:opacity-95 transition"
                >
                  {project.music ? "Replace" : "+ Upload Audio"}
                </button>
              </div>
              {!project.music && (
                <p className="text-[10px] leading-snug text-[#047857]">
                  Upload a track to auto-detect BPM &amp; snap cuts to the beat — or export without
                  music to add trending Reels audio in Instagram.
                </p>
              )}
              {project.music && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate font-semibold text-[#047857]">
                      ♪ {project.music.name}
                      {project.music.detectedBpm ? ` (${project.music.detectedBpm} BPM)` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateProject((p) => ({ ...p, music: null }))}
                      className="font-semibold text-[#e11d48] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px] text-[#3b506e]">
                      <span>Music Volume</span>
                      <span className="font-mono font-semibold text-[#047857]">
                        {Math.round(project.music.volume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(project.music.volume * 100)}
                      onChange={(e) =>
                        updateProject((p) =>
                          p.music ? { ...p, music: { ...p.music, volume: +e.target.value / 100 } } : p
                        )
                      }
                      className="h-1.5 w-full rounded-full bg-[#d1fae5] accent-[#059669]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px] text-[#3b506e]">
                      <span>Start Offset</span>
                      <span className="font-mono font-semibold text-[#047857]">
                        {project.music.startOffset.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, project.music.duration - 2)}
                      step={0.5}
                      value={project.music.startOffset}
                      onChange={(e) =>
                        updateProject((p) =>
                          p.music ? { ...p, music: { ...p.music, startOffset: +e.target.value } } : p
                        )
                      }
                      className="h-1.5 w-full rounded-full bg-[#d1fae5] accent-[#059669]"
                    />
                  </label>

                  {/* Beat-Sync Cuts */}
                  <div className="space-y-1.5 rounded-xl border border-[#fde68a] bg-[#fffbeb] p-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#92400e]">
                        ♪ Beat-Synced Cuts
                      </span>
                      <span className="rounded-full bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#b45309]">
                        {project.music.detectedBpm ?? 116} BPM
                        {project.music.beatTimesSec?.length
                          ? ` · ${project.music.beatTimesSec.length} beats`
                          : ""}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {([2, 4, 8] as const).map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setBeatsPerCut(b)}
                          className={`rounded-lg py-1 text-[10px] font-semibold transition ${
                            beatsPerCut === b
                              ? "bg-[#b45309] text-[#ffffff]"
                              : "border border-[#fcd34d] bg-[#ffffff] text-[#92400e] hover:bg-[#fef3c7]"
                          }`}
                        >
                          Every {b} beats
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSnapToBeats(beatsPerCut)}
                        className="flex-1 rounded-lg bg-gradient-to-r from-[#d97706] to-[#f59e0b] py-1.5 text-[11px] font-bold text-[#ffffff] shadow-2xs hover:brightness-105 transition"
                      >
                        Snap Cuts to Beat
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleVideoEffect("flash-beat", "Beat Flash")}
                        className="rounded-lg border border-[#fcd34d] bg-[#ffffff] px-2 py-1.5 text-[10px] font-semibold text-[#92400e] hover:bg-[#fef3c7]"
                        title="Toggle rhythmic Beat Flash effect on the current clip"
                      >
                        + Flash
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <label className="flex items-center gap-2 pt-1 text-[11px] font-medium text-[#065f46] cursor-pointer">
                <input
                  type="checkbox"
                  checked={project.keepClipAudio}
                  onChange={(e) =>
                    updateProject((p) => ({ ...p, keepClipAudio: e.target.checked }))
                  }
                  className="accent-[#059669]"
                />
                Keep original video clip audio
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleToggleVoiceover()}
                className={`rounded-xl border py-2.5 px-2 text-[11px] font-semibold transition ${
                  isRecordingVo
                    ? "border-[#e11d48] bg-[#e11d48] text-[#ffffff] animate-pulse shadow-sm"
                    : "border-[#fecdd3] bg-[#fff1f2] text-[#be123c] hover:bg-[#ffe4e6]"
                }`}
              >
                {isRecordingVo ? `■ Stop VO (${voSeconds.toFixed(1)}s)` : "🎙 Record Voiceover"}
              </button>
              <button
                type="button"
                onClick={() => extraAudioInputRef.current?.click()}
                className="rounded-xl border border-[#c7d2fe] bg-[#eef2ff] py-2.5 px-2 text-[11px] font-semibold text-[#4338ca] hover:bg-[#e0e7ff] transition"
              >
                + Layer Audio Track
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#047857]">
                Built-in Sound Effects (Play ▶ or Add at {currentTime.toFixed(1)}s)
              </div>
              <div className="space-y-1.5">
                {SFX_PRESETS.map((sfx) => (
                  <div
                    key={sfx.id}
                    className="flex items-center justify-between rounded-xl border border-[#e2e8f5] bg-[#ffffff] px-2.5 py-2 shadow-2xs hover:border-[#a7f3d0] transition"
                  >
                    <button
                      type="button"
                      onClick={() => handlePreviewSfx(sfx.id)}
                      className="flex items-center gap-2 text-left text-[11px] font-semibold text-[#16233b] hover:text-[#059669]"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#d1fae5] text-[9px] text-[#047857]">
                        ▶
                      </span>
                      <span>{sfx.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          SFX_CATEGORY_BADGE[sfx.category] ?? "bg-[#f1f5f9] text-[#475569]"
                        }`}
                      >
                        {sfx.category}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddSfxToTimeline(sfx.id)}
                      className="rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] px-2.5 py-1 text-[10px] font-bold text-[#047857] hover:bg-[#059669] hover:text-[#ffffff] transition"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case "text":
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            <button
              type="button"
              onClick={() => handleAddTextLayer("luxury-gold")}
              className="w-full rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#6366f1] py-2.5 font-semibold text-[#ffffff] shadow-sm hover:opacity-95 transition"
            >
              + Add Text at {currentTime.toFixed(1)}s
            </button>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Visual Text Styles (Tap to add)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {TEXT_STYLE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleAddTextLayer(p.id)}
                    className={`flex h-11 items-center justify-center rounded-xl border border-[#cdd9ea] px-2 text-center text-[11px] shadow-2xs transition hover:scale-[1.02] hover:border-[#1e3a5f] ${p.sampleClass ?? ""}`}
                    style={{ backgroundColor: p.sampleBg, color: p.sampleColor }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {(project.textLayers?.length ?? 0) > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                  Active Text Layers
                </div>
                {(project.textLayers ?? []).map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      setSelection({ kind: "text", id: tx.id });
                      setMobileSheet("edit");
                    }}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left ${
                      selection.kind === "text" && selection.id === tx.id
                        ? "border-[#1e3a5f] bg-[#e9f2ff] font-semibold text-[#16233b]"
                        : "border-[#dce5f2] bg-[#ffffff] text-[#3b506e]"
                    }`}
                  >
                    <span className="truncate">{tx.text}</span>
                    <span className="ml-2 shrink-0 font-mono text-[10px] text-[#5b6f8c]">
                      {tx.startSec.toFixed(1)}s
                    </span>
                  </button>
                ))}
              </div>
            )}

            {renderBrandCardControls()}
          </div>
        );

      case "captions":
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            <p className="text-[11px] text-[#526580]">
              Speak into your mic, paste a script, or import an `.srt` file to create synced
              karaoke-style captions.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleToggleSpeechCaptions}
                className={`rounded-xl border py-2 px-2 text-[11px] font-semibold ${
                  isDictating
                    ? "border-[#dc2626] bg-[#dc2626] text-[#ffffff] animate-pulse"
                    : "border-[#cdd9ea] bg-[#edf3fc] text-[#1e3a5f] hover:bg-[#dfeafb]"
                }`}
              >
                {isDictating ? "■ Stop Dictation" : "🎙 Dictate Captions"}
              </button>
              <button
                type="button"
                onClick={() => srtInputRef.current?.click()}
                className="rounded-xl border border-[#cdd9ea] bg-[#ffffff] py-2 px-2 text-[11px] font-semibold text-[#16233b] hover:border-[#1e3a5f]"
              >
                ↑ Import .SRT
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Auto-Time Script into Karaoke Captions
              </label>
              <textarea
                rows={4}
                value={captionScript}
                onChange={(e) => setCaptionScript(e.target.value)}
                placeholder={"Paste lines or dictate...\nEach line becomes a synced caption block."}
                className="w-full rounded-xl border border-[#cdd9ea] bg-[#ffffff] p-2.5 text-xs text-[#16233b] placeholder:text-[#8697b0] focus:border-[#1e3a5f] focus:outline-none"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleGenerateCaptionsFromScript}
                  className="flex-1 rounded-xl bg-[#1e3a5f] py-2 font-semibold text-[#ffffff] hover:bg-[#294c7a]"
                >
                  Generate Timed Captions
                </button>
                <button
                  type="button"
                  onClick={handleExportSrt}
                  className="rounded-xl border border-[#cdd9ea] bg-[#ffffff] px-3 py-2 text-[11px] font-semibold text-[#1e3a5f] hover:bg-[#f0f5fc]"
                >
                  ↓ .SRT
                </button>
              </div>
            </div>
          </div>
        );

      case "stickers":
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            <button
              type="button"
              onClick={() => stickerImgInputRef.current?.click()}
              className="w-full rounded-xl border-2 border-dashed border-[#1e3a5f]/40 bg-[#edf3fc] py-2 font-semibold text-[#1e3a5f] hover:bg-[#dfeafb]"
            >
              + Upload Custom PNG Sticker
            </button>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Luxury Badges (Tap to add, drag on video)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {BADGE_STICKERS.map((b) => (
                  <button
                    key={b.text}
                    type="button"
                    onClick={() =>
                      handleAddSticker("badge", b.text, { bgColor: b.bg, color: b.fg })
                    }
                    className="rounded-lg border border-[#cdd9ea] py-1.5 text-[10px] font-bold tracking-wider shadow-2xs transition hover:scale-[1.02]"
                    style={{ backgroundColor: b.bg, color: b.fg }}
                  >
                    {b.text}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Beauty &amp; Accent Stickers
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {EMOJI_STICKERS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleAddSticker("emoji", em)}
                    className="flex h-11 items-center justify-center rounded-xl border border-[#dce5f2] bg-[#ffffff] text-2xl hover:border-[#1e3a5f] hover:bg-[#f0f5fc]"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case "overlay":
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            <button
              type="button"
              onClick={() => overlayInputRef.current?.click()}
              className="w-full rounded-xl bg-gradient-to-r from-[#0891b2] to-[#06b6d4] py-2.5 font-semibold text-[#ffffff] shadow-sm hover:opacity-95 transition"
            >
              + Add Photo / Video Overlay (PIP)
            </button>
            <p className="text-[11px] text-[#526580] leading-relaxed">
              Layer videos or images over your main video with Circle/Heart/Rounded Masks, Blend
              Modes (Screen, Overlay, Multiply), and Green-Screen Chroma Key.
            </p>
            {(project.overlays ?? []).map((ov) => (
              <button
                key={ov.id}
                type="button"
                onClick={() => {
                  setSelection({ kind: "overlay", id: ov.id });
                  setMobileSheet("edit");
                }}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left ${
                  selection.kind === "overlay" && selection.id === ov.id
                    ? "border-[#1e3a5f] bg-[#e9f2ff] font-semibold text-[#16233b]"
                    : "border-[#dce5f2] bg-[#ffffff] text-[#3b506e]"
                }`}
              >
                <span className="truncate">{ov.name}</span>
                <span className="text-[10px] font-semibold text-[#0e6b7e]">
                  {ov.chromaKey?.enabled ? "Chroma Key" : ov.blendMode}
                </span>
              </button>
            ))}
          </div>
        );

      case "effects": {
        const categories = [
          { id: "All", label: "All" },
          { id: "Glam", label: "Glam", tags: ["Glamour", "Beauty", "Aesthetic"] },
          { id: "Cinema", label: "Cinema", tags: ["Cinema", "Mood"] },
          { id: "Retro", label: "Retro", tags: ["Retro"] },
          { id: "Motion", label: "Motion", tags: ["Trending", "Action"] },
        ];
        const activeCat = categories.find((c) => c.id === effectCategory);
        const visibleEffects =
          !activeCat || activeCat.id === "All"
            ? VIDEO_EFFECT_LIBRARY
            : VIDEO_EFFECT_LIBRARY.filter((fx) => activeCat.tags?.includes(fx.tag));

        const targetRange = resolveEffectTargetRange(
          project,
          timeline,
          selection,
          currentTime
        );
        const activeTargetEffects = getEffectsForRange(
          project.effects,
          targetRange.startSec,
          targetRange.endSec
        );
        const activeTargetTypes = new Set(activeTargetEffects.map((e) => e.type));
        const stackFull = activeTargetEffects.length >= MAX_STACKED_EFFECTS_PER_CLIP;

        return (
          <div className="space-y-2.5 p-3 text-xs text-[#16233b]">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#f0abfc] bg-gradient-to-r from-[#fdf4ff] to-[#faf5ff] px-2.5 py-2">
              <div className="min-w-0">
                <div className="truncate text-[11px] font-bold text-[#86198f]">
                  {targetRange.label}
                </div>
                <div className="text-[10px] text-[#a21caf]">
                  {activeTargetEffects.length}/{MAX_STACKED_EFFECTS_PER_CLIP} stacked · tap to toggle
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {activeTargetEffects.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const ids = new Set(activeTargetEffects.map((e) => e.id));
                      updateProject((prev) => ({
                        ...prev,
                        effects: (prev.effects ?? []).filter((e) => !ids.has(e.id)),
                        updatedAt: Date.now(),
                      }));
                      showToast("info", `Cleared effects on ${targetRange.label}.`);
                    }}
                    className="rounded-md border border-[#f0abfc] bg-[#ffffff] px-2 py-0.5 text-[10px] font-semibold text-[#a21caf] hover:bg-[#fae8ff]"
                  >
                    Clear
                  </button>
                )}
                {firstImageUrl && (
                  <button
                    type="button"
                    onClick={() => setUseStockPreview((s) => !s)}
                    className="rounded-full border border-[#cdd9ea] bg-[#ffffff] px-2 py-0.5 text-[10px] font-medium text-[#1e3a5f] hover:bg-[#eef4fc]"
                  >
                    {useStockPreview ? "My photo" : "Stock"}
                  </button>
                )}
              </div>
            </div>

            {/* Category filter pills — compact horizontal scroll row */}
            <div className="flex flex-nowrap gap-1 overflow-x-auto pb-0.5">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setEffectCategory(cat.id)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap touch-manipulation transition ${
                    effectCategory === cat.id
                      ? "bg-gradient-to-r from-[#c026d3] to-[#9333ea] text-[#ffffff] shadow-2xs"
                      : "border border-[#e9d5ff] bg-[#faf5ff] text-[#7e22ce] hover:border-[#c084fc]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {visibleEffects.map((fx) => {
                const isApplied = activeTargetTypes.has(fx.type);
                const replacesConflict =
                  !isApplied &&
                  getConflictingEffectTypes(fx.type).some((t) => activeTargetTypes.has(t));
                const isCappedOut = !isApplied && !replacesConflict && stackFull;
                const isHovered = hoveredEffectType === fx.type;
                return (
                  <button
                    key={fx.type}
                    type="button"
                    data-effect-card={fx.type}
                    data-effect-active={isApplied ? "true" : "false"}
                    aria-pressed={isApplied}
                    onClick={() => handleToggleVideoEffect(fx.type, fx.name)}
                    onMouseEnter={() => setHoveredEffectType(fx.type)}
                    onMouseLeave={() =>
                      setHoveredEffectType((cur) => (cur === fx.type ? null : cur))
                    }
                    className={`group overflow-hidden rounded-xl border p-1.5 text-left transition hover:shadow-md ${
                      isApplied
                        ? "border-[#c026d3] bg-[#fdf4ff] ring-2 ring-[#c026d3]/40 shadow-sm"
                        : isCappedOut
                          ? "border-[#e2e8f5] bg-[#ffffff] opacity-60 hover:opacity-85"
                          : "border-[#e2e8f5] bg-[#ffffff] hover:border-[#c026d3]"
                    }`}
                  >
                    <div className="relative overflow-hidden rounded-lg">
                      <EffectPreviewThumb
                        mode="effect"
                        effectType={fx.type}
                        animate={isHovered}
                        customImageUrl={thumbSourceUrl}
                      />
                      <span className="absolute right-1 top-1 rounded-full bg-[#ffffff]/92 px-1.5 py-0.5 text-[9px] font-semibold text-[#9333ea] shadow-2xs">
                        {fx.tag}
                      </span>
                      {isApplied && (
                        <span className="absolute left-1 top-1 rounded-full bg-gradient-to-r from-[#c026d3] to-[#9333ea] px-1.5 py-0.5 text-[9px] font-bold text-[#ffffff] shadow-2xs">
                          ✓ Active
                        </span>
                      )}
                      <span
                        className={`pointer-events-none absolute inset-x-1.5 bottom-1.5 flex items-center justify-center rounded-md py-0.5 text-[9px] font-semibold text-[#ffffff] transition ${
                          isApplied
                            ? "bg-[#86198f]/90 opacity-0 group-hover:opacity-100"
                            : isCappedOut
                              ? "bg-[#475569]/90 opacity-0 group-hover:opacity-100"
                              : "bg-gradient-to-r from-[#c026d3]/92 to-[#9333ea]/92 opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        {isApplied
                          ? "Tap to remove"
                          : replacesConflict
                            ? "Switch to this"
                            : isCappedOut
                              ? `Max ${MAX_STACKED_EFFECTS_PER_CLIP} stacked`
                              : "+ Add Effect"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between px-0.5">
                      <span className="truncate text-[11px] font-semibold text-[#16233b]">
                        {fx.name}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          isApplied ? "text-[#a21caf]" : "text-[#c026d3]"
                        }`}
                      >
                        {isApplied ? "✓" : "+"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case "filters": {
        const activeFilterLabel =
          FILTER_OPTIONS.find((f) => f.id === project.colorGrade)?.label ?? "Natural";
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            <div className="rounded-xl border border-[#fed7aa] bg-gradient-to-br from-[#fff7ed] to-[#ffffff] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#16233b]">
                  Strength · <span className="text-[#c2410c]">{activeFilterLabel}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-semibold text-[#ea580c]">
                    {Math.round((project.filterIntensity ?? 1) * 100)}%
                  </span>
                  {project.colorGrade !== "natural" && (
                    <button
                      type="button"
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          colorGrade: "natural",
                          filterIntensity: 1,
                        }))
                      }
                      className="rounded-md border border-[#fdba74] bg-[#ffffff] px-1.5 py-0.5 text-[10px] font-semibold text-[#c2410c] hover:bg-[#ffedd5]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round((project.filterIntensity ?? 1) * 100)}
                onChange={(e) =>
                  updateProject((p) => ({ ...p, filterIntensity: +e.target.value / 100 }))
                }
                className="h-1.5 w-full rounded-full bg-[#fed7aa] accent-[#ea580c]"
              />
            </div>

            {firstImageUrl && (
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#c2410c]">
                  Color Presets · tap active to turn off
                </span>
                <button
                  type="button"
                  onClick={() => setUseStockPreview((s) => !s)}
                  className="rounded-full border border-[#fdba74] bg-[#fff7ed] px-2 py-0.5 text-[10px] font-medium text-[#c2410c] hover:bg-[#ffedd5]"
                >
                  {useStockPreview ? "My photo" : "Stock"}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {FILTER_OPTIONS.map((f) => {
                const active = project.colorGrade === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    data-filter-card={f.id}
                    data-filter-active={active ? "true" : "false"}
                    aria-pressed={active}
                    onClick={() => {
                      const nextGrade = toggleColorGrade(project.colorGrade, f.id);
                      updateProject((p) => ({
                        ...p,
                        colorGrade: nextGrade,
                      }));
                      if (nextGrade === "natural" && f.id !== "natural") {
                        showToast("info", `Turned off "${f.label}" filter.`);
                      } else {
                        triggerEditAutoPreview();
                      }
                    }}
                    className={`overflow-hidden rounded-xl border p-1.5 text-left transition hover:shadow-sm ${
                      active
                        ? "border-[#ea580c] bg-[#fff7ed] ring-2 ring-[#fb923c]/45 shadow-sm"
                        : "border-[#e2e8f5] bg-[#ffffff] hover:border-[#fdba74]"
                    }`}
                  >
                    <div className="relative overflow-hidden rounded-lg">
                      <EffectPreviewThumb
                        mode="filter"
                        colorGrade={f.id}
                        intensity={active ? project.filterIntensity ?? 1 : 1}
                        customImageUrl={thumbSourceUrl}
                      />
                      {active && (
                        <span className="absolute right-1 top-1 rounded-full bg-gradient-to-r from-[#ea580c] to-[#f97316] px-1.5 py-0.5 text-[9px] font-bold text-[#ffffff] shadow-2xs">
                          ✓ Active
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
                      <span className="truncate text-[11px] font-semibold text-[#16233b]">
                        {f.label}
                      </span>
                      {active && f.id !== "natural" && (
                        <span className="shrink-0 text-[9px] font-medium text-[#c2410c]">
                          tap to off
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case "adjust":
        return (
          <div className="space-y-2.5 p-3 text-xs text-[#16233b]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Color Adjustments
              </span>
              <button
                type="button"
                onClick={() => updateProject((p) => ({ ...p, adjustments: {} }))}
                className="rounded-md border border-[#cdd9ea] bg-[#ffffff] px-2 py-0.5 text-[10px] font-semibold text-[#1e3a5f] hover:bg-[#eef4fc]"
              >
                Reset All
              </button>
            </div>
            <div className="space-y-2.5 rounded-xl border border-[#dce5f2] bg-[#f8fafd] p-2.5">
              {ADJUST_SLIDERS.map((s) => {
                const val = project.adjustments?.[s.key] ?? 0;
                return (
                  <label key={s.key} className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium text-[#3b506e]">{s.label}</span>
                      <span className="font-mono font-semibold text-[#1e3a5f]">{val}</span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      value={val}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          adjustments: { ...(p.adjustments ?? {}), [s.key]: +e.target.value },
                        }))
                      }
                      className="h-1.5 w-full rounded-full bg-[#d8e3f2] accent-[#1e3a5f]"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        );

      case "canvas":
        return (
          <div className="space-y-3.5 p-3 text-xs text-[#16233b]">
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Aspect Ratio
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "9:16", label: "9:16 Reels / TikTok" },
                    { id: "16:9", label: "16:9 YouTube" },
                    { id: "1:1", label: "1:1 Square" },
                    { id: "4:5", label: "4:5 IG Portrait" },
                  ] as { id: AspectRatio; label: string }[]
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => updateProject((p) => ({ ...p, aspectRatio: r.id }))}
                    className={`rounded-xl border py-2 px-2 text-[11px] font-semibold ${
                      (project.aspectRatio ?? "9:16") === r.id
                        ? "border-[#1e3a5f] bg-[#1e3a5f] text-[#ffffff]"
                        : "border-[#dce5f2] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Smart Reframe & Social Safe-Zone Guides */}
            <div className="space-y-2 rounded-xl border border-[#ddd6fe] bg-gradient-to-br from-[#f5f3ff] to-[#ffffff] p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6d28d9]">
                  Smart Reframe
                </span>
                <span className="text-[9px] font-medium text-[#7c3aed]">
                  Face / Subject Focus
                </span>
              </div>
              <p className="text-[10px] leading-relaxed text-[#526580]">
                Automatically finds the face or main detail (nails, lashes, brows) in each clip so
                switching between 9:16, 4:5, and 1:1 never crops off the subject.
              </p>
              <button
                type="button"
                disabled={isAutoReframing}
                onClick={() => void handleSmartReframeAll()}
                className="w-full rounded-lg bg-gradient-to-r from-[#6366f1] via-[#8b5cf6] to-[#ec4899] py-2 text-[11px] font-bold text-[#ffffff] shadow-2xs hover:brightness-105 disabled:opacity-50 transition"
              >
                {isAutoReframing ? "Detecting subjects…" : "✦ Smart Reframe All Clips"}
              </button>
              <p className="text-[9px] text-[#6b7d97]">
                Tip: Tap any clip → Edit → Smart Reframe Focus to tap a custom focal point on the
                video.
              </p>
            </div>

            <div className="space-y-1.5 rounded-xl border border-[#fde68a] bg-[#fffbeb] p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#92400e]">
                  Social Safe-Zone Guides
                </span>
                <span className="text-[9px] text-[#b45309]">Preview only</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "off", label: "Off" },
                    { id: "ig-reels", label: "IG Reels" },
                    { id: "ig-story", label: "IG Story" },
                    { id: "tiktok", label: "TikTok" },
                    { id: "ig-feed", label: "4:5 Feed" },
                  ] as { id: SafeZoneMode; label: string }[]
                ).map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => setSafeZoneMode(sz.id)}
                    className={`rounded-lg py-1.5 text-[10px] font-semibold transition ${
                      safeZoneMode === sz.id
                        ? "bg-[#b45309] text-[#ffffff]"
                        : "border border-[#fcd34d] bg-[#ffffff] text-[#92400e] hover:bg-[#fef3c7]"
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
              <p className="text-[9px] leading-snug text-[#78350f]">
                Shaded edges mark where Instagram &amp; TikTok place buttons and captions. Guides
                never appear in exported videos.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Frame Rate
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([24, 30, 60] as ExportFps[]).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => updateProject((p) => ({ ...p, fps }))}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                      (project.fps ?? 30) === fps
                        ? "bg-[#1e3a5f] text-[#ffffff]"
                        : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e]"
                    }`}
                  >
                    {fps} fps
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Canvas Background (Fit / Scaled)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "blur", label: "Blur Video" },
                    { id: "color", label: "Solid" },
                    { id: "gradient", label: "Gradient" },
                  ] as { id: CanvasBgMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateProject((p) => ({ ...p, canvasBgMode: m.id }))}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                      (project.canvasBgMode ?? "blur") === m.id
                        ? "bg-[#1e3a5f] text-[#ffffff]"
                        : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <label className="flex items-center justify-between pt-1 text-[11px] font-medium text-[#3b506e]">
                <span>Background Colour</span>
                <input
                  type="color"
                  value={project.canvasBgColor || project.branding.backgroundColor}
                  onChange={(e) =>
                    updateProject((p) => ({ ...p, canvasBgColor: e.target.value }))
                  }
                  className="h-7 w-10 cursor-pointer rounded border border-[#cdd9ea] bg-[#ffffff]"
                />
              </label>
            </div>

            <div className="space-y-2 rounded-xl border border-[#dce5f2] bg-[#f8fafd] p-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Timeline Pacing Mode
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "auto", label: "Auto Pacing" },
                    { id: "beat-sync", label: "Beat Sync" },
                    { id: "match-music", label: "Match Music" },
                    { id: "custom", label: "Custom Length" },
                  ] as { id: TimingMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      updateProject((p) => ({
                        ...p,
                        timingMode: m.id,
                        useManualTimeline: false,
                      }))
                    }
                    className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                      !project.useManualTimeline && project.timingMode === m.id
                        ? "bg-[#1e3a5f] text-[#ffffff]"
                        : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {project.useManualTimeline && (
                <p className="text-[10px] font-medium text-[#8a5d16]">
                  Manual per-clip timing active (tap any mode above to switch back to auto).
                </p>
              )}
              {!project.useManualTimeline && project.timingMode === "custom" && (
                <label className="block space-y-1 pt-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#3b506e]">Total Duration</span>
                    <span className="font-mono font-semibold text-[#1e3a5f]">
                      {project.durationSec}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={60}
                    value={project.durationSec}
                    onChange={(e) =>
                      updateProject((p) => ({ ...p, durationSec: +e.target.value }))
                    }
                    className="h-1.5 w-full rounded-full bg-[#d8e3f2] accent-[#1e3a5f]"
                  />
                </label>
              )}
            </div>
          </div>
        );

      case "templates": {
        const filledClipCount = project.clips.filter((c) => !c.isPlaceholder).length;
        const selectedVibe = getAutoEditVibe(autoEditVibe);
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            {/* One-Tap Auto-Edit (Magic Montage Builder) */}
            <div className="space-y-2.5 rounded-2xl border border-[#ddd6fe] bg-[#f5f3ff] p-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#5b21b6]">✦ One-Tap Auto-Edit</div>
                  <div className="text-[10px] text-[#526580]">
                    Pick a vibe &amp; turn raw clips into an editable montage
                  </div>
                </div>
                <span className="rounded-full bg-[#ffffff] px-2 py-0.5 text-[9px] font-bold text-[#7c3aed] border border-[#ddd6fe]">
                  Instant
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {AUTO_EDIT_VIBES.map((v) => {
                  const active = autoEditVibe === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setAutoEditVibe(v.id)}
                      className={`rounded-xl border p-2 text-left transition ${
                        active
                          ? "border-[#7c3aed] bg-[#ffffff] ring-2 ring-[#7c3aed]/30 shadow-2xs"
                          : "border-[#e5e0f8] bg-[#ffffff]/80 hover:border-[#a78bfa]"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            background: `linear-gradient(135deg, ${v.gradient[0]}, ${v.gradient[1]})`,
                          }}
                        />
                        <span className="truncate text-[10px] font-bold text-[#16233b]">
                          {v.name}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[9px] text-[#64748b]">{v.tagline}</div>
                    </button>
                  );
                })}
              </div>

              {services.length > 0 && (
                <select
                  value={autoEditServiceId}
                  onChange={(e) => setAutoEditServiceId(e.target.value)}
                  className={FIELD_CLS}
                  aria-label="Optional salon service for Auto-Edit"
                >
                  <option value="">Optional: tag a salon treatment…</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.price > 0 ? `(£${s.price})` : ""}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#3b506e]">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoEditAddText}
                    onChange={(e) => setAutoEditAddText(e.target.checked)}
                    className="accent-[#7c3aed]"
                  />
                  Title text
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoEditAddEffect}
                    onChange={(e) => setAutoEditAddEffect(e.target.checked)}
                    className="accent-[#7c3aed]"
                  />
                  Glow effect
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoEditAddOutroQr}
                    onChange={(e) => setAutoEditAddOutroQr(e.target.checked)}
                    className="accent-[#7c3aed]"
                  />
                  QR end card
                </label>
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => autoEditInputRef.current?.click()}
                  className="flex-1 rounded-xl bg-gradient-to-r from-[#6366f1] via-[#8b5cf6] to-[#ec4899] py-2 text-[11px] font-bold text-[#ffffff] shadow-sm hover:brightness-105 transition"
                >
                  ✦ Pick Clips &amp; Auto-Edit
                </button>
                {filledClipCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleRunAutoEdit(null)}
                    className="rounded-xl border border-[#c4b5fd] bg-[#ffffff] px-2.5 py-2 text-[10px] font-bold text-[#6d28d9] hover:bg-[#f5f3ff]"
                    title={`Rebuild your ${filledClipCount} timeline clip${filledClipCount === 1 ? "" : "s"} with ${selectedVibe.name}`}
                  >
                    Use {filledClipCount} Clip{filledClipCount === 1 ? "" : "s"}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Built-in Salon Templates
              </div>
              <p className="text-[11px] leading-relaxed text-[#526580]">
                Pick a template to build a pre-timed timeline with transitions, text, and effects.
                Tap any empty slot on the timeline to drop in your clips.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {STUDIO_TEMPLATES.map((tpl) => {
                const totalSec = getTemplateTotalDuration(tpl);
                const isSelected = project.templateId === tpl.id && project.useManualTimeline;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      let firstSlotId: string | null = null;
                      let emptyCount = 0;
                      updateProject((p) => {
                        const next = applyTemplateTimeline(p, tpl.id as TemplateId);
                        const firstEmpty = next.clips.find((c) => c.isPlaceholder);
                        firstSlotId = firstEmpty?.id ?? next.clips[0]?.id ?? null;
                        emptyCount = next.clips.filter((c) => c.isPlaceholder).length;
                        return next;
                      });
                      setIsPlaying(false);
                      setCurrentTime(0);
                      if (firstSlotId) setSelection({ kind: "clip", id: firstSlotId });
                      setMobileSheet("timeline");
                      showToast(
                        "ok",
                        emptyCount > 0
                          ? `"${tpl.name}" loaded (${tpl.slots.length} slots) — tap any empty slot on the timeline to add media.`
                          : `"${tpl.name}" timeline applied with your clips.`
                      );
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? "border-[#7c3aed] bg-[#f5f3ff] ring-1 ring-[#7c3aed]/30"
                        : "border-[#dce5f2] bg-[#ffffff] hover:border-[#8da9cf]"
                    }`}
                  >
                    <div
                      className="mb-2 h-1.5 w-full rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${tpl.previewGradient[0]}, ${tpl.defaults.accentColor}, ${tpl.previewGradient[1]})`,
                      }}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#16233b]">{tpl.name}</span>
                      <span className="rounded-full bg-[#f5ecd9] px-2 py-0.5 text-[9px] font-bold text-[#8a5d16]">
                        {tpl.slots.length} slots · {totalSec.toFixed(0)}s
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-[#526580]">{tpl.tagline}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {tpl.slots.map((slot, sIdx) => (
                        <span
                          key={sIdx}
                          className="rounded-md border border-[#e2e8f5] bg-[#f8fafd] px-1.5 py-0.5 text-[9px] font-medium text-[#475569]"
                        >
                          {sIdx + 1}. {slot.label} · {slot.durationSec.toFixed(1)}s
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Default Transition Between Clips
              </div>
              <div className="grid grid-cols-3 gap-1">
                {TRANSITION_OPTIONS.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => updateProject((p) => ({ ...p, transition: tr.id }))}
                    className={`rounded-md px-1.5 py-1 text-[10px] font-medium truncate ${
                      project.transition === tr.id
                        ? "bg-[#1e3a5f] text-[#ffffff]"
                        : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e]"
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Camera Motion Intensity
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["subtle", "cinematic", "dynamic"] as MotionIntensity[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateProject((p) => ({ ...p, motionIntensity: m }))}
                    className={`rounded-lg py-1.5 text-[11px] capitalize font-semibold ${
                      project.motionIntensity === m
                        ? "bg-[#1e3a5f] text-[#ffffff]"
                        : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Save as My Template & Reusable Personal Templates */}
            <div className="space-y-2 rounded-xl border border-[#c7d2fe] bg-[#eef2ff]/60 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#4338ca]">
                  Save as My Template
                </span>
                <span className="text-[9px] text-[#6366f1]">
                  {savedPresets.length} saved
                </span>
              </div>
              <p className="text-[10px] text-[#526580] leading-snug">
                Captures your clip timings, transitions, filter, ratio, branding &amp; text layers
                so you can reuse the exact look on future shoots.
              </p>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  placeholder="Template name (e.g. BIAB Reveal)"
                  className={FIELD_CLS}
                />
                <button
                  type="button"
                  onClick={() => void handleSavePreset()}
                  className="shrink-0 rounded-lg bg-[#4f46e5] px-2.5 py-1.5 text-[10px] font-bold text-[#ffffff] hover:bg-[#4338ca]"
                >
                  Save Template
                </button>
              </div>
              {savedPresets.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {savedPresets.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#dce5f2] bg-[#ffffff] px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleApplyCustomTemplate(pr)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-[11px] font-semibold text-[#16233b] hover:text-[#4f46e5]">
                          {pr.name}
                        </div>
                        <div className="text-[9px] text-[#5b6f8c]">
                          {pr.slots?.length ? `${pr.slots.length} slots · ` : ""}
                          {pr.aspectRatio ?? "9:16"} · {pr.colorGrade}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteTemplatePreset(pr.id);
                          await refreshLibrary();
                        }}
                        className="text-[10px] font-semibold text-[#b4233b] hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-[#dce5f2] bg-[#f8fafd] p-2.5">
              <label className="flex items-center justify-between text-[11px] font-medium text-[#16233b] cursor-pointer">
                <span>Editorial Frame Border</span>
                <input
                  type="checkbox"
                  checked={project.branding.showFrameBorder}
                  onChange={(e) =>
                    updateProject((p) => ({
                      ...p,
                      branding: { ...p.branding, showFrameBorder: e.target.checked },
                    }))
                  }
                  className="accent-[#1e3a5f]"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] font-medium text-[#16233b] cursor-pointer">
                <span>Gold Shimmer Bokeh</span>
                <input
                  type="checkbox"
                  checked={project.branding.showShimmer}
                  onChange={(e) =>
                    updateProject((p) => ({
                      ...p,
                      branding: { ...p.branding, showShimmer: e.target.checked },
                    }))
                  }
                  className="accent-[#1e3a5f]"
                />
              </label>
              <label className="flex items-center justify-between text-[11px] font-medium text-[#16233b] cursor-pointer">
                <span>Branded Outro Card</span>
                <input
                  type="checkbox"
                  checked={project.branding.showOutroCard}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    updateProject((p) => ({
                      ...p,
                      branding: { ...p.branding, showOutroCard: enabled },
                    }));
                    if (!enabled) {
                      setSelection({ kind: "none" });
                    } else {
                      setSelection({ kind: "outro" });
                      // Preview after timeline recomputes with the new outro segment
                      window.setTimeout(() => handleJumpToOutro(), 0);
                    }
                  }}
                  className="accent-[#1e3a5f]"
                />
              </label>
            </div>
          </div>
        );
      }

      case "brand":
        return (
          <div className="space-y-3 p-3 text-xs text-[#16233b]">
            {services.length > 0 && (
              <label className="block space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                  Fill From Salon Treatment
                </span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const svc = services.find((s) => s.id === e.target.value);
                    if (!svc) return;
                    updateProject((p) => ({
                      ...p,
                      text: {
                        ...p.text,
                        headline: svc.name,
                        subheadline: `${svc.category} · ${svc.durationMin} mins`,
                        priceBadge: svc.price > 0 ? `£${svc.price.toFixed(0)}` : "",
                      },
                    }));
                  }}
                  className={FIELD_CLS}
                >
                  <option value="">Choose a Be Beauty Bar service…</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (£{s.price})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Brand Identity
              </div>
              <input
                type="text"
                value={project.branding.brandName}
                onChange={(e) =>
                  updateProject((p) => ({
                    ...p,
                    branding: { ...p.branding, brandName: e.target.value },
                  }))
                }
                placeholder="Brand Name"
                className={FIELD_CLS}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={project.branding.handle}
                  onChange={(e) =>
                    updateProject((p) => ({
                      ...p,
                      branding: { ...p.branding, handle: e.target.value },
                    }))
                  }
                  placeholder="@handle"
                  className={FIELD_CLS}
                />
                <input
                  type="text"
                  value={project.branding.bookingUrl}
                  onChange={(e) =>
                    updateProject((p) => ({
                      ...p,
                      branding: { ...p.branding, bookingUrl: e.target.value },
                    }))
                  }
                  placeholder="bbbar.co.uk"
                  className={FIELD_CLS}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                Luxury Video Palettes
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {LUXURY_PALETTES.map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() =>
                      updateProject((p) => ({
                        ...p,
                        branding: {
                          ...p.branding,
                          accentColor: pal.accentColor,
                          backgroundColor: pal.backgroundColor,
                          textColor: pal.textColor,
                        },
                      }))
                    }
                    className="flex items-center gap-2 rounded-lg border border-[#dce5f2] bg-[#ffffff] px-2 py-1.5 text-[10px] font-medium text-[#16233b] hover:border-[#1e3a5f]"
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#cdd9ea]"
                      style={{ backgroundColor: pal.accentColor }}
                    />
                    <span className="truncate">{pal.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#dce5f2] bg-[#f8fafd] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#16233b]">Salon Logo</div>
                  <div className="text-[10px] text-[#5b6f8c]">
                    {project.logo
                      ? project.branding.logoPosition === "hidden"
                        ? "Hidden — pick any corner or position below"
                        : `Shown at ${
                            LOGO_POSITION_OPTIONS.find(
                              (o) => o.id === project.branding.logoPosition
                            )?.label ?? project.branding.logoPosition
                          }`
                      : "Salon logo (top-left by default)"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="shrink-0 rounded-lg bg-[#1e3a5f] px-2.5 py-1 text-[10px] font-semibold text-[#ffffff]"
                >
                  {project.logo ? "Change" : "+ Upload PNG"}
                </button>
              </div>
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                  Logo Placement
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {LOGO_POSITION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          branding: { ...p.branding, logoPosition: opt.id },
                        }))
                      }
                      className={`rounded py-1 text-[10px] font-semibold transition ${
                        project.branding.logoPosition === opt.id
                          ? "bg-[#1e3a5f] text-[#ffffff]"
                          : "border border-[#dce5f2] bg-[#ffffff] text-[#3b506e] hover:border-[#1e3a5f]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {!project.logo && project.branding.logoPosition !== "hidden" && (
                  <p className="text-[10px] text-[#8a5d16]">
                    Upload your salon PNG above to display it in this spot.
                  </p>
                )}
              </div>
              {project.logo && project.branding.logoPosition !== "hidden" && (
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[#526580]">Size</span>
                      <span className="font-mono font-semibold text-[#1e3a5f]">
                        {Math.round((project.branding.logoScale || 1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.8}
                      step={0.05}
                      value={project.branding.logoScale || 1}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          branding: { ...p.branding, logoScale: parseFloat(e.target.value) },
                        }))
                      }
                      className="h-1.5 w-full rounded-full bg-[#d8e3f2] accent-[#1e3a5f]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-[#526580]">Opacity</span>
                      <span className="font-mono font-semibold text-[#1e3a5f]">
                        {Math.round((project.branding.logoOpacity ?? 0.9) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={project.branding.logoOpacity ?? 0.9}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          branding: { ...p.branding, logoOpacity: parseFloat(e.target.value) },
                        }))
                      }
                      className="h-1.5 w-full rounded-full bg-[#d8e3f2] accent-[#1e3a5f]"
                    />
                  </label>
                </div>
              )}
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await saveBrandKit(project.branding, project.logo);
                    setSavedBrandKit({ branding: project.branding, logo: project.logo });
                    showToast("ok", "Brand Kit saved as your default.");
                  }}
                  className="flex-1 rounded-lg border border-[#cdd9ea] bg-[#ffffff] py-1.5 text-[11px] font-semibold text-[#1e3a5f] hover:bg-[#edf3fc]"
                >
                  Save Brand Kit
                </button>
                {savedBrandKit && (
                  <button
                    type="button"
                    onClick={() => {
                      updateProject((p) => ({
                        ...p,
                        branding: { ...p.branding, ...savedBrandKit.branding },
                        logo: savedBrandKit.logo ?? p.logo,
                      }));
                      showToast("ok", "Applied your saved Brand Kit.");
                    }}
                    className="rounded-lg border border-[#c4b5fd] bg-[#f5f3ff] px-2.5 py-1.5 text-[11px] font-semibold text-[#5b21b6] hover:bg-[#ede9fe]"
                  >
                    Apply Kit
                  </button>
                )}
              </div>
            </div>

            {/* Booking End Card & Auto-Generated QR Code */}
            <div className="space-y-2 rounded-xl border border-[#fde68a] bg-[#fffbeb] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#16233b]">Booking End Card &amp; QR Code</div>
                  <div className="text-[10px] text-[#78350f]">
                    Scannable QR linking straight to your booking page
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleJumpToOutro}
                  className="shrink-0 rounded-lg border border-[#fcd34d] bg-[#ffffff] px-2 py-1 text-[10px] font-semibold text-[#92400e] hover:bg-[#fef3c7]"
                >
                  Preview
                </button>
              </div>
              <label className="flex items-center justify-between text-[11px] font-medium text-[#16233b] cursor-pointer">
                <span>Include Booking End Card</span>
                <input
                  type="checkbox"
                  checked={project.branding.showOutroCard}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    updateProject((p) => ({
                      ...p,
                      branding: { ...p.branding, showOutroCard: enabled },
                    }));
                    if (!enabled) {
                      setSelection({ kind: "none" });
                    } else {
                      setSelection({ kind: "outro" });
                      window.setTimeout(() => handleJumpToOutro(), 0);
                    }
                  }}
                  className="accent-[#b45309]"
                />
              </label>
              {project.branding.showOutroCard && (
                <>
                  <label className="flex items-center justify-between text-[11px] font-medium text-[#16233b] cursor-pointer">
                    <span>Auto-Generated Booking QR Code</span>
                    <input
                      type="checkbox"
                      checked={project.branding.showOutroQr !== false}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          branding: { ...p.branding, showOutroQr: e.target.checked },
                        }))
                      }
                      className="accent-[#b45309]"
                    />
                  </label>
                  {project.branding.showOutroQr !== false && (
                    <div className="space-y-1.5 pt-0.5">
                      <input
                        type="text"
                        value={project.branding.outroQrLabel ?? "Scan to book online"}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            branding: { ...p.branding, outroQrLabel: e.target.value },
                          }))
                        }
                        placeholder="Scan to book online"
                        className={FIELD_CLS}
                      />
                      <div className="truncate font-mono text-[10px] text-[#92400e]">
                        QR target: {normalizeBookingUrlForQr(project.branding.bookingUrl)}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {renderBrandCardControls()}
          </div>
        );

      default:
        return null;
    }
  };

  // Always-visible summary of active filters & effects (even when Filters/Effects tabs are closed)
  const selectedClipForBar =
    selection.kind === "clip"
      ? project.clips.find((c) => c.id === selection.id) ?? null
      : null;
  const activeProjectFilterObj =
    project.colorGrade !== "natural"
      ? FILTER_OPTIONS.find((f) => f.id === project.colorGrade) ?? null
      : null;
  const activeSelectedClipFilterObj =
    selectedClipForBar && hasClipColorFilter(selectedClipForBar)
      ? FILTER_OPTIONS.find((f) => f.id === selectedClipForBar.colorGrade) ?? null
      : null;
  const activeEffectsCount =
    (project.effects?.length ?? 0) + (project.branding.showShimmer ? 1 : 0);
  const activeFiltersCount =
    (activeProjectFilterObj ? 1 : 0) +
    project.clips.filter((c) => hasClipColorFilter(c)).length;

  const activeEffectsIndicatorItems = [
    ...(activeProjectFilterObj
      ? [
          {
            key: "project-filter",
            kind: "filter" as const,
            label: `Filter: ${activeProjectFilterObj.label}`,
            onOpen: () => openTool("filters"),
            onRemove: () =>
              updateProject((p) => ({
                ...p,
                colorGrade: "natural",
                filterIntensity: 1,
                updatedAt: Date.now(),
              })),
          },
        ]
      : []),
    ...(activeSelectedClipFilterObj && selectedClipForBar
      ? [
          {
            key: `clip-filter-${selectedClipForBar.id}`,
            kind: "filter" as const,
            label: `Clip: ${activeSelectedClipFilterObj.label}`,
            onOpen: () => openTool("edit"),
            onRemove: () =>
              handleUpdateClip(selectedClipForBar.id, { colorGrade: "natural" }),
          },
        ]
      : []),
    ...(project.effects ?? []).map((fx) => ({
      key: `fx-${fx.id}`,
      kind: "effect" as const,
      label: fx.name,
      onOpen: () => {
        setSelection({ kind: "effect", id: fx.id });
        openTool("effects");
      },
      onRemove: () => handleRemoveEffectById(fx.id, fx.name),
    })),
    ...(project.branding.showShimmer
      ? [
          {
            key: "brand-shimmer",
            kind: "effect" as const,
            label: "Gold Shimmer",
            onOpen: () => openTool("brand"),
            onRemove: () =>
              updateProject((p) => ({
                ...p,
                branding: { ...p.branding, showShimmer: false },
                updatedAt: Date.now(),
              })),
          },
        ]
      : []),
  ];

  const activeIndicatorsBar =
    activeEffectsIndicatorItems.length > 0 ? (
      <div
        data-active-fx-bar="true"
        className="flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-t border-[#e2e7f4] bg-[#fafbfe] px-2 py-0.5 text-[10px]"
      >
        <span className="shrink-0 font-bold uppercase tracking-wider text-[#64748b]">
          On
        </span>
        {activeEffectsIndicatorItems.map((item) => (
          <span
            key={item.key}
            data-active-fx-pill={item.key}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border pl-2 pr-1 py-0.5 font-semibold ${
              item.kind === "filter"
                ? "border-[#fdba74] bg-[#fff7ed] text-[#c2410c]"
                : "border-[#f0abfc] bg-[#fdf4ff] text-[#a21caf]"
            }`}
          >
            <button
              type="button"
              onClick={item.onOpen}
              className="leading-none hover:underline"
              title={`Open ${item.kind === "filter" ? "Filters" : "Effects"} for ${item.label}`}
            >
              {item.kind === "filter" ? "◐" : "✨"} {item.label}
            </button>
            <button
              type="button"
              onClick={item.onRemove}
              aria-label={`Remove ${item.label}`}
              title={`Remove ${item.label}`}
              className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-black/10 text-[10px] leading-none"
            >
              ×
            </button>
          </span>
        ))}
        {activeEffectsIndicatorItems.length > 1 && (
          <button
            type="button"
            onClick={handleClearAllFiltersAndEffects}
            className="ml-auto shrink-0 rounded-full border border-[#cbd5e1] bg-[#ffffff] px-2 py-0.5 text-[10px] font-semibold text-[#475569] hover:bg-[#f1f5f9]"
          >
            Clear all
          </button>
        )}
      </div>
    ) : null;

  // Selection-scoped playback indicator chip (shown in transport bar when a clip/section is selected)
  const selectionPlaybackChip = playbackRange.isScoped ? (
    <div
      data-selection-play-chip="true"
      data-play-scope="selection"
      className="inline-flex h-8 sm:h-6 shrink-0 items-center gap-0.5 rounded-full border border-[#c7d2fe] bg-[#eef2ff] pl-1.5 pr-0.5 text-[10px] font-semibold text-[#3730a3]"
    >
      <span className="truncate max-w-[92px] sm:max-w-[118px]" title={`Playing ${playbackRange.label}`}>
        {isPlaying ? "▶" : "Clip"} {playbackRange.startSec.toFixed(1)}–{playbackRange.endSec.toFixed(1)}s
      </span>
      <button
        type="button"
        data-loop-selection-btn="true"
        aria-pressed={loopSelection}
        onClick={() => setLoopSelection((v) => !v)}
        title={
          loopSelection
            ? "Looping this section until you pause (tap to play once)"
            : "Play this section once (tap to loop until pause)"
        }
        aria-label={loopSelection ? "Turn off section loop" : "Loop section until pause"}
        className={`inline-flex h-7 w-7 sm:h-5 sm:w-5 items-center justify-center rounded-full text-[11px] sm:text-[10px] font-bold touch-manipulation transition ${
          loopSelection
            ? "bg-[#4f46e5] text-[#ffffff]"
            : "bg-[#ffffff] text-[#4338ca] hover:bg-[#e0e7ff]"
        }`}
      >
        ↻
      </button>
      <button
        type="button"
        data-play-full-btn="true"
        onClick={() => handleTogglePlay({ forceFull: true })}
        title="Play full project instead of only this selection"
        aria-label="Play full project"
        className="inline-flex h-7 sm:h-5 items-center rounded-full bg-[#ffffff] px-1.5 text-[10px] font-bold text-[#475569] hover:bg-[#f1f5f9] touch-manipulation"
      >
        Full
      </button>
    </div>
  ) : scopedRangeWithoutOverride.isScoped && playFullOverride ? (
    <button
      type="button"
      data-selection-play-chip="true"
      data-play-scope="full"
      onClick={() => setPlayFullOverride(false)}
      title="Switch Play back to selected clip only"
      aria-label="Scope playback to selected clip"
      className="inline-flex h-8 sm:h-6 shrink-0 items-center gap-1 rounded-full border border-[#cbd5e1] bg-[#f8fafc] px-2 text-[10px] font-semibold text-[#475569] hover:bg-[#eef2ff] hover:text-[#4338ca] touch-manipulation"
    >
      <span>Full</span>
      <span className="text-[#6366f1]">· Sel</span>
    </button>
  ) : null;

  // Floating Clip Selection Action Bar (anchored directly above the timeline when a real clip is selected)
  const QUICK_SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
  const selectedRealClip =
    selectedClipForBar && !selectedClipForBar.isPlaceholder ? selectedClipForBar : null;
  const outroSelected = selection.kind === "outro" && project.branding.showOutroCard;

  const outroSelectionActionBar = outroSelected ? (
    <div
      data-clip-action-bar="true"
      data-outro-action-bar="true"
      role="toolbar"
      aria-label="Selected outro actions"
      className="flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-t border-[#fcd34d] bg-gradient-to-r from-[#fffbeb] via-[#fef3c7] to-[#fde68a] px-1.5 py-1 text-[11px] shadow-2xs"
    >
      <span className="max-w-[96px] shrink-0 truncate rounded-md border border-[#f59e0b] bg-[#ffffff]/90 px-1.5 py-0.5 text-[10px] font-bold text-[#92400e]">
        Outro
      </span>
      <button
        type="button"
        data-action-jump-outro="true"
        onClick={handleJumpToOutro}
        title="Jump preview to outro"
        aria-label="Jump preview to outro"
        className="inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#fbbf24] bg-[#ffffff] px-2 text-[11px] font-semibold text-[#92400e] hover:bg-[#fffbeb] touch-manipulation"
      >
        <span>▶</span>
        <span>Preview</span>
      </button>
      <button
        type="button"
        data-action-delete-outro="true"
        onClick={handleDeleteOutro}
        title="Delete outro from timeline"
        aria-label="Delete outro"
        className="inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#fecdd3] bg-[#fff1f2] px-2 text-[11px] font-semibold text-[#be123c] hover:bg-[#ffe4e6] touch-manipulation"
      >
        <span>🗑</span>
        <span>Delete</span>
      </button>
      <button
        type="button"
        data-action-deselect="true"
        onClick={() => setSelection({ kind: "none" })}
        title="Deselect outro"
        aria-label="Deselect outro"
        className="ml-auto inline-flex h-[36px] w-[36px] sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-lg border border-[#cbd5e1] bg-[#ffffff] text-xs font-bold text-[#64748b] hover:bg-[#f1f5f9] touch-manipulation"
      >
        ✕
      </button>
    </div>
  ) : null;

  const clipSelectionActionBar = selectedRealClip ? (
    <div
      data-clip-action-bar="true"
      role="toolbar"
      aria-label="Selected clip actions"
      className="flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-t border-[#c7d2fe] bg-gradient-to-r from-[#eef2ff] via-[#f5f3ff] to-[#fdf2f8] px-1.5 py-1 text-[11px] shadow-2xs"
    >
      <span className="max-w-[74px] sm:max-w-[96px] shrink-0 truncate rounded-md bg-[#ffffff]/85 px-1.5 py-0.5 text-[10px] font-bold text-[#4338ca] border border-[#c7d2fe]">
        {selectedRealClip.slotLabel || selectedRealClip.name}
      </span>
      <button
        type="button"
        data-action-split="true"
        onClick={handleSplitAtPlayhead}
        title="Split clip at playhead"
        aria-label="Split clip at playhead"
        className="inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#bae6fd] bg-[#ffffff] px-2 text-[11px] font-semibold text-[#0369a1] hover:bg-[#f0f9ff] touch-manipulation"
      >
        <span>✂</span>
        <span>Split</span>
      </button>
      {selectedRealClip.kind === "video" && (
        <button
          type="button"
          data-action-reverse="true"
          aria-pressed={Boolean(selectedRealClip.reversed)}
          onClick={() => {
            const nextRev = !selectedRealClip.reversed;
            // Commit reversed flag before auto-preview so seek-stepping sees it immediately.
            flushSync(() => {
              handleUpdateClip(selectedRealClip.id, { reversed: nextRev });
            });
            showToast(
              "ok",
              nextRev
                ? "Reversed section playback (preview & export, video + audio)."
                : "Restored forward section playback."
            );
          }}
          title={selectedRealClip.reversed ? "Turn off reverse playback" : "Reverse clip playback"}
          aria-label="Toggle reverse clip"
          className={`inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold touch-manipulation transition ${
            selectedRealClip.reversed
              ? "border-[#7c3aed] bg-[#7c3aed] text-[#ffffff] shadow-2xs"
              : "border-[#ddd6fe] bg-[#ffffff] text-[#6d28d9] hover:bg-[#f5f3ff]"
          }`}
        >
          <span>⇄</span>
          <span>{selectedRealClip.reversed ? "Reverse ✓" : "Reverse"}</span>
        </button>
      )}
      {selectedRealClip.kind === "video" && (
        <button
          type="button"
          data-action-speed="true"
          onClick={() => {
            const cur = selectedRealClip.speed ?? 1;
            const idx = QUICK_SPEED_STEPS.findIndex((s) => Math.abs(s - cur) < 0.05);
            const nextSpd = QUICK_SPEED_STEPS[(idx + 1) % QUICK_SPEED_STEPS.length];
            handleUpdateClip(selectedRealClip.id, { speed: nextSpd });
            showToast("ok", `Clip speed set to ${nextSpd}×.`);
          }}
          title="Cycle clip speed (0.5× to 2×)"
          aria-label="Cycle clip speed"
          className={`inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold touch-manipulation transition ${
            (selectedRealClip.speed ?? 1) !== 1
              ? "border-[#4f46e5] bg-[#4f46e5] text-[#ffffff]"
              : "border-[#c7d2fe] bg-[#ffffff] text-[#4338ca] hover:bg-[#eef2ff]"
          }`}
        >
          <span>⚡</span>
          <span>{selectedRealClip.speed ?? 1}×</span>
        </button>
      )}
      {selectedRealClip.kind === "video" && (
        <button
          type="button"
          data-action-mute="true"
          aria-pressed={Boolean(selectedRealClip.muted)}
          onClick={() => {
            const nextMuted = !selectedRealClip.muted;
            handleUpdateClip(selectedRealClip.id, { muted: nextMuted });
            showToast("info", nextMuted ? "Clip audio muted." : "Clip audio unmuted.");
          }}
          title={selectedRealClip.muted ? "Unmute clip audio" : "Mute clip audio"}
          aria-label={selectedRealClip.muted ? "Unmute clip" : "Mute clip"}
          className={`inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold touch-manipulation transition ${
            selectedRealClip.muted
              ? "border-[#f59e0b] bg-[#fef3c7] text-[#92400e]"
              : "border-[#a7f3d0] bg-[#ffffff] text-[#047857] hover:bg-[#ecfdf5]"
          }`}
        >
          <span>{selectedRealClip.muted ? "🔇" : "🔊"}</span>
          <span className="hidden sm:inline">
            {selectedRealClip.muted ? "Muted" : `${Math.round((selectedRealClip.volume ?? 1) * 100)}%`}
          </span>
        </button>
      )}
      <button
        type="button"
        data-action-freeze="true"
        onClick={() => void handleFreezeFrame()}
        title="Capture freeze frame at playhead"
        aria-label="Freeze frame at playhead"
        className="inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#a5f3fc] bg-[#ffffff] px-2 text-[11px] font-semibold text-[#0e7490] hover:bg-[#ecfeff] touch-manipulation"
      >
        <span>❄</span>
        <span>Freeze</span>
      </button>
      <button
        type="button"
        data-action-duplicate="true"
        onClick={() => {
          handleDuplicateClip(selectedRealClip.id);
          showToast("ok", "Clip duplicated.");
        }}
        title="Duplicate clip"
        aria-label="Duplicate clip"
        className="inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#cbd5e1] bg-[#ffffff] px-2 text-[11px] font-semibold text-[#334155] hover:bg-[#f1f5f9] touch-manipulation"
      >
        <span>⧉</span>
        <span>Copy</span>
      </button>
      <button
        type="button"
        data-action-delete="true"
        onClick={() => {
          handleDeleteClip(selectedRealClip.id);
          showToast("info", "Clip deleted.");
        }}
        title="Delete clip"
        aria-label="Delete clip"
        className="inline-flex h-[36px] sm:h-7 min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#fecdd3] bg-[#fff1f2] px-2 text-[11px] font-semibold text-[#be123c] hover:bg-[#ffe4e6] touch-manipulation"
      >
        <span>🗑</span>
        <span className="hidden sm:inline">Delete</span>
      </button>
      <button
        type="button"
        data-action-deselect="true"
        onClick={() => setSelection({ kind: "none" })}
        title="Deselect clip"
        aria-label="Deselect clip"
        className="ml-auto inline-flex h-[36px] w-[36px] sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-lg border border-[#cbd5e1] bg-[#ffffff] text-xs font-bold text-[#64748b] hover:bg-[#f1f5f9] touch-manipulation"
      >
        ✕
      </button>
    </div>
  ) : null;

  const selectionActionBar = outroSelectionActionBar ?? clipSelectionActionBar;

  const selectedSectionEditItems = selectedRealClip
    ? buildSelectedSectionEdits(project, timeline, selection)
    : [];

  const sectionEditsBar =
    selectedRealClip && selectedSectionEditItems.length > 0 ? (
      <div
        data-section-edits-bar="true"
        className="flex shrink-0 flex-col gap-1 border-t border-[#e2e7f4] bg-[#f8fafc] px-2 py-1.5"
      >
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
            Edits on section
          </span>
          <span className="truncate text-[10px] font-semibold text-[#4338ca]">
            {selectedRealClip.slotLabel || selectedRealClip.name}
          </span>
          {selectedSectionEditItems.length > 1 && (
            <button
              type="button"
              className="ml-auto rounded-full border border-[#cbd5e1] bg-[#ffffff] px-2 py-0.5 text-[10px] font-semibold text-[#475569] hover:bg-[#f1f5f9]"
              onClick={() => {
                for (const item of selectedSectionEditItems) {
                  handleSectionEditRemove(selectedRealClip.id, item.id);
                }
              }}
            >
              Clear all
            </button>
          )}
        </div>
        <div className="flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5">
          {selectedSectionEditItems.map((item) => (
            <span
              key={item.id}
              data-section-edit={item.id}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#c7d2fe] bg-[#ffffff] pl-2 pr-1 py-1 text-[11px] font-semibold text-[#312e81]"
            >
              <span className="max-w-[160px] truncate" title={item.detail ? `${item.label} (${item.detail})` : item.label}>
                {item.label}
                {item.detail ? ` · ${item.detail}` : ""}
              </span>
              <button
                type="button"
                aria-label={`Remove ${item.label}`}
                title={`Remove ${item.label}`}
                onClick={() => handleSectionEditRemove(selectedRealClip.id, item.id)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[#be123c] hover:bg-[#fff1f2]"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>
    ) : selectedRealClip ? (
      <div
        data-section-edits-bar="true"
        data-section-edits-empty="true"
        className="flex shrink-0 items-center gap-2 border-t border-[#e2e7f4] bg-[#f8fafc] px-2 py-1 text-[10px] text-[#64748b]"
      >
        <span className="font-bold uppercase tracking-wider">Edits on section</span>
        <span>No filter, effects, reverse, speed, or transform on this clip yet.</span>
      </div>
    ) : null;

  return (
    <div
      data-capcut-mobile={!isDesktop ? "true" : "false"}
      className="studio-bright-theme fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#f4f7fc] text-[#16233b] select-none"
    >
      {/* Hidden file inputs */}
      <input
        ref={mediaInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          void handleAddMediaFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={autoEditInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          void handleRunAutoEdit(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={overlayInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          void handleAddOverlayFile(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={stickerImgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadStickerImage(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={musicInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadMusic(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={extraAudioInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadExtraAudio(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleUploadLogo(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={srtInputRef}
        type="file"
        accept=".srt,text/plain"
        className="hidden"
        onChange={(e) => {
          void handleImportSrt(e.target.files);
          e.target.value = "";
        }}
      />

      {/* ── COMPACT TOP HEADER BAR (44px) ───────────────────────────────────── */}
      <header className="relative flex h-[44px] shrink-0 items-center justify-between gap-1 sm:gap-2 border-b border-[#e2e7f4] bg-[#ffffff] px-1.5 sm:px-2.5 shadow-2xs">
        {/* Subtle vibrant multi-color studio accent bar along very top edge */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#6366f1] via-[#ec4899] to-[#f59e0b]" />
        <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={handleBackToAdmin}
            className="inline-flex h-[36px] min-w-[36px] sm:h-8 shrink-0 items-center justify-center gap-1 rounded-lg border border-[#c7d2fe] bg-[#eef2ff] px-2 text-xs font-semibold text-[#4338ca] hover:border-[#818cf8] hover:bg-[#e0e7ff] touch-manipulation transition"
            title={isPopout ? "Close Studio window" : "Return to Admin Dashboard"}
            aria-label={isPopout ? "Back" : "Back to Admin Dashboard"}
          >
            <span>←</span>
            <span className="hidden sm:inline">{isPopout ? "Back" : "Admin"}</span>
          </button>

          <input
            type="text"
            aria-label="Project name"
            value={project.name}
            onChange={(e) =>
              setProject((p) => ({ ...p, name: e.target.value, updatedAt: Date.now() }))
            }
            className="min-w-0 w-20 min-[400px]:w-28 sm:w-44 rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs sm:text-sm font-bold text-[#16233b] hover:border-[#d8e2f0] focus:border-[#8b5cf6] focus:bg-[#f5f3ff] focus:outline-none truncate"
          />

          <button
            type="button"
            onClick={() => openTool("canvas")}
            className="hidden sm:inline-flex items-center rounded-full border border-[#fde68a] bg-[#fffbeb] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#b45309] hover:border-[#f59e0b] transition"
            title="Change Aspect Ratio & FPS"
            aria-label="Change aspect ratio and FPS"
          >
            {project.aspectRatio ?? "9:16"} · {project.fps ?? 30}fps
          </button>

          {draftSavedAt && (
            <span
              className="hidden lg:inline-flex items-center gap-1 rounded-full border border-[#a7f3d0] bg-[#ecfdf5] px-2 py-0.5 text-[10px] font-medium text-[#047857]"
              title="Automatically saved as a local draft on this device"
            >
              ● Draft
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="flex h-[36px] w-[36px] sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-[#e2e7f4] bg-[#ffffff] text-xs font-semibold text-[#4f46e5] disabled:opacity-35 hover:bg-[#eef2ff] touch-manipulation transition"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="flex h-[36px] w-[36px] sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-[#e2e7f4] bg-[#ffffff] text-xs font-semibold text-[#4f46e5] disabled:opacity-35 hover:bg-[#eef2ff] touch-manipulation transition"
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
          >
            ↷
          </button>

          <button
            type="button"
            onClick={() => setShowLibraryModal(true)}
            title="Open saved projects library"
            aria-label="Saved projects library"
            className="hidden md:inline-flex h-8 items-center gap-1 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-2 text-xs font-semibold text-[#b45309] hover:bg-[#fef3c7] transition"
          >
            <span>📁</span>
            <span>{savedProjects.length}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveProject()}
            disabled={savingProject}
            title="Save project"
            aria-label="Save project"
            className="inline-flex h-[36px] min-w-[36px] sm:h-8 items-center justify-center gap-1 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] px-2 text-xs font-semibold text-[#047857] hover:bg-[#d1fae5] disabled:opacity-50 touch-manipulation transition"
          >
            <span className="sm:hidden" aria-hidden>{savingProject ? "…" : "💾"}</span>
            <span className="hidden sm:inline">{savingProject ? "…" : "Save"}</span>
          </button>

          {!isPopout && (
            <button
              type="button"
              onClick={handleOpenInNewWindow}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#ddd6fe] bg-[#f5f3ff] text-xs font-semibold text-[#6d28d9] hover:bg-[#ede9fe] transition"
              title="Open Studio in a dedicated browser window"
              aria-label="Open Studio in new window"
            >
              ↗
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={theme === "dark"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-[36px] w-[36px] sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-[#fde68a] bg-[#fffbeb] text-[#b45309] transition hover:bg-[#fef3c7] touch-manipulation"
          >
            {theme === "dark" ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
              </svg>
            )}
          </button>

          <TutorialPopover
            steps={STUDIO_TUTORIAL_STEPS}
            storageKey="studio-tutorial-seen"
            label="How to use Studio"
            buttonClassName="h-[36px] w-[36px] sm:h-8 sm:w-8 rounded-lg"
            idleClassName="border border-[#e2e7f4] bg-[#ffffff] text-[#4f46e5] hover:bg-[#eef2ff]"
            activeClassName="border border-[#6366f1] bg-[#6366f1] text-[#ffffff]"
          />

          <button
            type="button"
            data-export-btn="true"
            onClick={() => setShowExportModal(true)}
            title="Export final video"
            aria-label="Export video"
            className="inline-flex h-[36px] sm:h-8 items-center gap-1 rounded-lg bg-[#06b6d4] px-2.5 sm:px-3 text-xs font-bold text-[#041016] shadow-[0_3px_10px_rgba(6,182,212,0.35)] hover:bg-[#22d3ee] touch-manipulation transition lg:bg-gradient-to-r lg:from-[#6366f1] lg:via-[#8b5cf6] lg:to-[#ec4899] lg:text-[#ffffff] lg:shadow-[0_3px_10px_rgba(124,58,237,0.3)]"
          >
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Autosaved Draft Resume Banner */}
      {draftAvailable && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#ddd6fe] bg-[#f5f3ff] px-3 py-1.5 text-[11px] text-[#4c1d95]">
          <span className="min-w-0 truncate">
            <strong>Unsaved draft found:</strong> {draftAvailable.name} (
            {draftAvailable.clips.filter((c) => !c.isPlaceholder).length} clip
            {draftAvailable.clips.filter((c) => !c.isPlaceholder).length === 1 ? "" : "s"})
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleResumeDraft}
              className="rounded-md bg-[#7c3aed] px-2.5 py-1 text-[10px] font-bold text-[#ffffff] hover:bg-[#6d28d9]"
            >
              Resume Draft
            </button>
            <button
              type="button"
              onClick={() => void handleDismissDraft()}
              className="rounded-md border border-[#c4b5fd] bg-[#ffffff] px-2 py-1 text-[10px] font-semibold text-[#6d28d9] hover:bg-[#ede9fe]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {notice && (
        <div
          className={`pointer-events-none fixed left-1/2 top-14 z-[70] -translate-x-1/2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md ${
            notice.type === "error"
              ? "border-[#fecdd3] bg-[#fff1f2] text-[#be123c]"
              : notice.type === "ok"
              ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#047857]"
              : "border-[#ddd6fe] bg-[#f5f3ff] text-[#6d28d9]"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* ── DESKTOP CAPCUT WORKSPACE (lg+) ──────────────────────────────────── */}
      {isDesktop ? (
        <div
          className={`flex flex-1 min-h-0 flex-col ${
            previewOverflowing ? "overflow-visible" : "overflow-hidden"
          }`}
        >
          <div
            className={`grid flex-1 min-h-0 grid-cols-[72px_315px_minmax(0,1fr)_305px] ${
              previewOverflowing ? "overflow-visible" : "overflow-hidden"
            }`}
          >
            {/* Left Icon Rail — primary groups only */}
            <aside className="flex flex-col items-center gap-1 overflow-y-auto border-r border-[#e2e7f4] bg-[#f7f8fc] py-2 px-1.5">
              {PRIMARY_DOCK.filter((item) => item.id !== "edit").map((item) => {
                const active = isDockItemActive(item, desktopTool);
                const badgeCount = dockBadgeCount(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    aria-pressed={active}
                    onClick={() => openDockItem(item)}
                    className={`relative flex w-full flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 transition ${
                      active
                        ? item.activeCls
                        : "text-[#495e7d] hover:bg-[#ffffff] hover:shadow-2xs"
                    }`}
                  >
                    {badgeCount > 0 && (
                      <span
                        data-dock-badge={item.id}
                        className="absolute right-1.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#c026d3] px-1 text-[9px] font-bold text-[#ffffff] shadow-2xs"
                      >
                        {badgeCount}
                      </span>
                    )}
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs leading-none transition ${
                        active ? "bg-[#ffffff]/20 text-[#ffffff]" : item.iconPillCls
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className="text-[10px] font-semibold leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </aside>

            {/* Left Active Tool Drawer */}
            <section className="flex min-h-0 flex-col border-r border-[#e2e7f4] bg-[#ffffff]">
              {renderDrawerChrome(desktopTool)}
              <div className="flex-1 overflow-y-auto">{renderToolDrawer(desktopTool)}</div>
            </section>

            {/* Center Always-Visible Preview Stage + Transport */}
            <section
              className={`relative flex min-h-0 flex-col bg-[#f3f5fc] bg-[radial-gradient(circle_at_15%_18%,rgba(167,139,250,0.22),transparent_48%),radial-gradient(circle_at_85%_20%,rgba(244,114,182,0.18),transparent_48%),radial-gradient(circle_at_50%_92%,rgba(56,189,248,0.18),transparent_52%)] ${
                previewOverflowing ? "z-30 overflow-visible" : ""
              }`}
            >
              <div
                className={`flex-1 min-h-0 ${
                  previewOverflowing ? "relative z-40 overflow-visible" : ""
                }`}
              >
                <StudioCanvas
                  ref={canvasHandleRef}
                  project={project}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  isMuted={isMuted}
                  selection={selection}
                  safeZoneMode={safeZoneMode}
                  pickingFocalClipId={pickingFocalClipId}
                  playbackRange={playbackRange}
                  loopSelection={loopSelection}
                  onTimeChange={setCurrentTime}
                  onPlayingChange={setIsPlaying}
                  onTogglePlay={() => handleTogglePlay()}
                  onMoveLayer={handleMoveLayerOnCanvas}
                  onTransformLayer={handleTransformLayerOnCanvas}
                  onPickFocalPoint={handlePickFocalPoint}
                  onCancelFocalPick={() => setPickingFocalClipId(null)}
                  onFillSlotClick={handleFillSlotClick}
                  onDropFilesOnSlot={(clipId, files) => void handleAddMediaFiles(files, clipId)}
                  onViewOverflowChange={setPreviewOverflowing}
                />
              </div>

              {/* Active Filters & Effects Indicator Bar (Desktop) */}
              {activeIndicatorsBar}

              {/* Desktop Transport Bar */}
              <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-t border-[#e2e7f4] bg-[#ffffff] px-3">
                <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-[#526580]">
                  <span className="font-bold text-[#4f46e5]">{currentTime.toFixed(2)}s</span>
                  <span className="text-[#9eb0c9]">/</span>
                  <span>{timeline.totalDurationSec.toFixed(2)}s</span>
                  {selectionPlaybackChip}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentTime((t) => Math.max(0, t - 1 / (project.fps ?? 30)));
                    }}
                    className="rounded-lg border border-[#e0e7ff] bg-[#eef2ff] px-2 py-1 text-xs font-semibold text-[#4338ca] hover:bg-[#e0e7ff] transition"
                    title="Previous frame"
                  >
                    ◀|
                  </button>
                  <button
                    type="button"
                    data-play-btn="true"
                    data-play-scope={playbackRange.isScoped ? "selection" : "full"}
                    onClick={() => handleTogglePlay()}
                    className={`flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#6366f1] via-[#8b5cf6] to-[#ec4899] text-[#ffffff] shadow-[0_3px_10px_rgba(124,58,237,0.35)] hover:opacity-95 transition ${
                      playbackRange.isScoped ? "ring-2 ring-[#6366f1]/45 ring-offset-1" : ""
                    }`}
                    title={
                      isPlaying
                        ? "Pause (Space)"
                        : playbackRange.isScoped
                          ? `Play selection (${playbackRange.startSec.toFixed(1)}–${playbackRange.endSec.toFixed(1)}s) (Space)`
                          : "Play full project (Space)"
                    }
                    aria-label={
                      isPlaying
                        ? "Pause"
                        : playbackRange.isScoped
                          ? "Play selection"
                          : "Play full project"
                    }
                  >
                    {isPlaying ? "❚❚" : "▶"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentTime((t) =>
                        Math.min(timeline.totalDurationSec, t + 1 / (project.fps ?? 30))
                      );
                    }}
                    className="rounded-lg border border-[#e0e7ff] bg-[#eef2ff] px-2 py-1 text-xs font-semibold text-[#4338ca] hover:bg-[#e0e7ff] transition"
                    title="Next frame"
                  >
                    |▶
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="ml-2 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] px-2 py-1 text-xs text-[#047857] hover:bg-[#d1fae5] transition"
                    title={isMuted ? "Unmute" : "Mute"}
                  >
                    {isMuted ? "🔇" : "🔊"}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCycleSafeZone}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      safeZoneMode !== "off"
                        ? "border-[#f59e0b] bg-[#fef3c7] text-[#92400e]"
                        : "border-[#fde68a] bg-[#fffbeb] text-[#b45309] hover:bg-[#fef3c7]"
                    }`}
                    title="Cycle Instagram / TikTok safe-zone preview guides"
                  >
                    {safeZoneMode === "off"
                      ? "⊞ Safe"
                      : `⊞ ${SAFE_ZONE_GUIDES[safeZoneMode].shortLabel}`}
                  </button>
                  <button
                    type="button"
                    onClick={handleSplitAtPlayhead}
                    className="rounded-lg border border-[#bae6fd] bg-[#f0f9ff] px-2.5 py-1 text-[11px] font-semibold text-[#0369a1] hover:bg-[#e0f2fe] transition"
                  >
                    ✂ Split
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFreezeFrame()}
                    className="rounded-lg border border-[#a5f3fc] bg-[#ecfeff] px-2.5 py-1 text-[11px] font-semibold text-[#0e7490] hover:bg-[#cffafe] transition"
                  >
                    ❄ Freeze
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullscreenPreview(true)}
                    className="rounded-lg border border-[#ddd6fe] bg-[#f5f3ff] px-2 py-1 text-[11px] text-[#6d28d9] hover:bg-[#ede9fe] transition"
                    title="Fullscreen preview"
                  >
                    ⛶
                  </button>
                </div>
              </div>
            </section>

            {/* Right Contextual Inspector */}
            <aside className="flex min-h-0 flex-col border-l border-[#e2e7f4] bg-[#ffffff]">
              <div className="border-b border-[#e8ecf6] bg-[#fafbfe] px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#6d28d9] shrink-0">
                Inspector
              </div>
              <div className="flex-1 overflow-y-auto">{inspectorNode}</div>
            </aside>
          </div>

          {/* Floating Clip Selection Action Bar (Desktop) */}
          {selectionActionBar}

          {/* Bottom Full-Width Multi-Track Timeline */}
          <div className="flex h-[248px] shrink-0 flex-col">
            <div className="min-h-0 flex-1">
              <StudioTimeline
                project={project}
                currentTime={currentTime}
                selection={selection}
                zoomPxPerSec={zoomPxPerSec}
                onZoomChange={setZoomPxPerSec}
                onSeek={(s) => {
                  setIsPlaying(false);
                  setCurrentTime(s);
                }}
                onSelect={handleSelectOnTimeline}
                onSelectTransitionForClip={handleSelectTransitionForClip}
                onAddMediaClick={() => {
                  pendingSlotIdRef.current = null;
                  mediaInputRef.current?.click();
                }}
                onFillSlotClick={handleFillSlotClick}
                onDropFilesOnSlot={(clipId, files) => void handleAddMediaFiles(files, clipId)}
                onFillNextEmptySlot={handleFillNextEmptySlot}
                onQuickBeatSnap={() => handleSnapToBeats()}
                onReorderClip={handleReorderClip}
                onTrimClip={handleTrimClip}
              />
            </div>
            {sectionEditsBar}
          </div>
        </div>
      ) : (
        /* ── MOBILE CAPCUT WORKSPACE (< lg): RESIZABLE PREVIEW + TIMELINE ──── */
        <div
          ref={mobileWorkspaceRef}
          data-pinned-layout={pinTimeline ? "true" : "false"}
          className={`flex flex-1 min-h-0 flex-col ${
            previewOverflowing ? "overflow-visible" : "overflow-hidden"
          }`}
        >
          <div
            data-mobile-preview-pane="true"
            className={`shrink-0 bg-[#0a0e14] bg-[radial-gradient(circle_at_50%_40%,rgba(6,182,212,0.12),transparent_55%),radial-gradient(circle_at_20%_80%,rgba(30,41,59,0.9),transparent_50%)] ${
              previewOverflowing
                ? "relative z-40 overflow-visible"
                : "overflow-hidden"
            } ${
              pinTimeline && mobileSheet !== "timeline"
                ? "max-h-[172px] [@media(min-height:740px)]:max-h-none"
                : ""
            }`}
            style={{
              height: `${(
                (pinTimeline && mobileSheet !== "timeline"
                  ? Math.min(mobilePreviewRatio, 0.36)
                  : mobilePreviewRatio) * 100
              ).toFixed(2)}%`,
            }}
          >
            <StudioCanvas
              ref={canvasHandleRef}
              project={project}
              currentTime={currentTime}
              isPlaying={isPlaying}
              isMuted={isMuted}
              selection={selection}
              safeZoneMode={safeZoneMode}
              pickingFocalClipId={pickingFocalClipId}
              playbackRange={playbackRange}
              loopSelection={loopSelection}
              onTimeChange={setCurrentTime}
              onPlayingChange={setIsPlaying}
              onTogglePlay={() => handleTogglePlay()}
              onMoveLayer={handleMoveLayerOnCanvas}
              onTransformLayer={handleTransformLayerOnCanvas}
              onPickFocalPoint={handlePickFocalPoint}
              onCancelFocalPick={() => setPickingFocalClipId(null)}
              onFillSlotClick={handleFillSlotClick}
              onDropFilesOnSlot={(clipId, files) => void handleAddMediaFiles(files, clipId)}
              onViewOverflowChange={setPreviewOverflowing}
            />
          </div>

          {/* Draggable Split Divider Handle (resize preview vs timeline on mobile) */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Drag to resize preview and timeline"
            aria-valuemin={Math.round(MIN_MOBILE_PREVIEW_RATIO * 100)}
            aria-valuemax={Math.round(MAX_MOBILE_PREVIEW_RATIO * 100)}
            aria-valuenow={Math.round(mobilePreviewRatio * 100)}
            tabIndex={0}
            onPointerDown={handleMobileSplitPointerDown}
            onPointerMove={handleMobileSplitPointerMove}
            onPointerUp={handleMobileSplitPointerUp}
            onPointerCancel={handleMobileSplitPointerUp}
            onDoubleClick={() => {
              const reset = clampMobilePreviewRatio(DEFAULT_MOBILE_PREVIEW_RATIO);
              setMobilePreviewRatio(reset);
              persistMobilePreviewRatio(reset);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const delta = e.key === "ArrowDown" ? 0.04 : -0.04;
                const next = clampMobilePreviewRatio(mobilePreviewRatio + delta);
                setMobilePreviewRatio(next);
                persistMobilePreviewRatio(next);
              }
            }}
            className={`group flex h-3.5 shrink-0 cursor-row-resize items-center justify-center border-t border-[#dbe4f0] touch-none select-none transition-colors ${
              isDraggingSplit
                ? "bg-[#ede9fe]"
                : "bg-[#f8f9fd] hover:bg-[#eef2ff] active:bg-[#ede9fe]"
            }`}
          >
            <span
              className={`h-1 w-10 rounded-full transition-colors ${
                isDraggingSplit
                  ? "bg-[#7c3aed]"
                  : "bg-[#94a3b8] group-hover:bg-[#6366f1]"
              }`}
            />
          </div>

          {/* Active Filters & Effects Indicator Bar (Mobile) */}
          {activeIndicatorsBar}

          {/* Compact Mobile Transport: expand · play · time · undo/redo (CapCut reel layout) */}
          <div className="flex h-[44px] shrink-0 flex-nowrap items-center justify-between gap-1 overflow-x-auto border-b border-[#1e2633] bg-[#121821] px-1.5">
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setFullscreenPreview(true)}
                className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-lg border border-[#2a3344] bg-[#1a2230] text-xs text-[#67e8f9] touch-manipulation"
                title="Expand preview"
                aria-label="Expand preview"
              >
                ⛶
              </button>
              <button
                type="button"
                data-play-btn="true"
                data-play-scope={playbackRange.isScoped ? "selection" : "full"}
                onClick={() => handleTogglePlay()}
                className={`flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[#06b6d4] text-xs text-[#041016] shadow-sm touch-manipulation ${
                  playbackRange.isScoped ? "ring-2 ring-[#67e8f9]/55 ring-offset-1 ring-offset-[#121821]" : ""
                }`}
                title={
                  isPlaying
                    ? "Pause"
                    : playbackRange.isScoped
                      ? `Play selection (${playbackRange.startSec.toFixed(1)}–${playbackRange.endSec.toFixed(1)}s)`
                      : "Play full project"
                }
                aria-label={
                  isPlaying
                    ? "Pause"
                    : playbackRange.isScoped
                      ? "Play selection"
                      : "Play full project"
                }
              >
                {isPlaying ? "❚❚" : "▶"}
              </button>
              <span className="font-mono text-[11px] font-bold text-[#67e8f9] whitespace-nowrap">
                {currentTime.toFixed(1)}s
                <span className="font-normal text-[#7c8aa0]">
                  /{timeline.totalDurationSec.toFixed(1)}s
                </span>
              </span>
              {selectionPlaybackChip}
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-lg border border-[#2a3344] bg-[#1a2230] text-xs text-[#e8eef8] disabled:opacity-35 touch-manipulation"
                title="Undo"
                aria-label="Undo"
              >
                ↶
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-lg border border-[#2a3344] bg-[#1a2230] text-xs text-[#e8eef8] disabled:opacity-35 touch-manipulation"
                title="Redo"
                aria-label="Redo"
              >
                ↷
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-pin-timeline-btn="true"
                aria-pressed={pinTimeline}
                aria-label={pinTimeline ? "Unpin timeline" : "Pin timeline above tools"}
                title={
                  pinTimeline
                    ? "Timeline pinned — always visible while tools are open (tap to unpin)"
                    : "Pin timeline so it stays visible while using tools"
                }
                onClick={handleTogglePinTimeline}
                className={`inline-flex h-[36px] min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-semibold touch-manipulation transition ${
                  pinTimeline
                    ? "border-[#6366f1] bg-[#6366f1] text-[#ffffff] shadow-2xs"
                    : "border-[#c7d2fe] bg-[#eef2ff] text-[#4338ca] hover:bg-[#e0e7ff]"
                }`}
              >
                <svg
                  className="h-3.5 w-3.5 shrink-0"
                  viewBox="0 0 24 24"
                  fill={pinTimeline ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M12 17v5" />
                  <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a1 1 0 0 1 1-1h.5V3h-9v2H8a1 1 0 0 1 1 1z" />
                </svg>
                <span>{pinTimeline ? "Pinned" : "Pin"}</span>
              </button>
              <button
                type="button"
                onClick={handleCycleSafeZone}
                className={`inline-flex h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border px-1.5 text-[11px] font-semibold touch-manipulation ${
                  safeZoneMode !== "off"
                    ? "border-[#f59e0b] bg-[#fef3c7] text-[#92400e]"
                    : "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
                }`}
                aria-label="Toggle Instagram / TikTok safe-zone guide"
                title="Safe-zone preview guide"
              >
                {safeZoneMode === "off" ? "⊞" : `⊞ ${SAFE_ZONE_GUIDES[safeZoneMode].shortLabel}`}
              </button>
              <button
                type="button"
                onClick={handleSplitAtPlayhead}
                title="Split clip at playhead"
                aria-label="Split clip at playhead"
                className="inline-flex h-[36px] min-w-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] px-2 text-[11px] font-semibold text-[#0369a1] touch-manipulation"
              >
                <span>✂</span>
                <span className="hidden min-[410px]:inline">Split</span>
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className="inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-lg border border-[#a7f3d0] bg-[#ecfdf5] text-xs text-[#047857] touch-manipulation"
                title={isMuted ? "Unmute preview audio" : "Mute preview audio"}
                aria-label={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? "🔇" : "🔊"}
              </button>
            </div>
          </div>

          {/* Lower Pane: Pinned 3-part stack (Preview + Pinned Timeline + Scrollable Tools) OR standard sheet swap */}
          {(() => {
            const mobileTimelineEl = (
              <StudioTimeline
                project={project}
                currentTime={currentTime}
                selection={selection}
                zoomPxPerSec={zoomPxPerSec}
                onZoomChange={setZoomPxPerSec}
                onSeek={(s) => {
                  setIsPlaying(false);
                  setCurrentTime(s);
                }}
                onSelect={handleSelectOnTimeline}
                onSelectTransitionForClip={handleSelectTransitionForClip}
                onAddMediaClick={() => {
                  pendingSlotIdRef.current = null;
                  mediaInputRef.current?.click();
                }}
                onFillSlotClick={handleFillSlotClick}
                onDropFilesOnSlot={(clipId, files) => void handleAddMediaFiles(files, clipId)}
                onFillNextEmptySlot={handleFillNextEmptySlot}
                onQuickBeatSnap={() => handleSnapToBeats()}
                onReorderClip={handleReorderClip}
                onTrimClip={handleTrimClip}
              />
            );

            const mobileClipTools =
              selectedRealClip && !mobileAnimSheetOpen ? (
                <div
                  data-mobile-clip-tools="true"
                  className="flex shrink-0 flex-nowrap items-center gap-1 overflow-x-auto border-t border-[#1e2633] bg-[#121821] px-2 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => setSelection({ kind: "none" })}
                    className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#2a3344] bg-[#1a2230] px-2 text-[10px] font-bold text-[#9aa8bc] touch-manipulation"
                  >
                    ← Tools
                  </button>
                  <button
                    type="button"
                    onClick={handleSplitAtPlayhead}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#2a3344] bg-[#1a2230] px-2 text-[10px] font-semibold text-[#e8eef8] touch-manipulation"
                  >
                    ✂ Split
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !selectedRealClip.muted;
                      handleUpdateClip(selectedRealClip.id, { muted: nextMuted });
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#2a3344] bg-[#1a2230] px-2 text-[10px] font-semibold text-[#e8eef8] touch-manipulation"
                  >
                    {selectedRealClip.muted ? "🔇 Vol" : "🔊 Vol"}
                  </button>
                  <button
                    type="button"
                    data-open-animations="true"
                    onClick={() => {
                      setMobileAnimTab("in");
                      setMobileAnimSheetOpen(true);
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#06b6d4]/50 bg-[#0e3a45] px-2 text-[10px] font-bold text-[#67e8f9] touch-manipulation"
                  >
                    ✦ Anim
                  </button>
                  <button
                    type="button"
                    onClick={() => openTool("effects")}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#2a3344] bg-[#1a2230] px-2 text-[10px] font-semibold text-[#e8eef8] touch-manipulation"
                  >
                    ✧ FX
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cur = selectedRealClip.speed ?? 1;
                      const steps = [0.5, 0.75, 1, 1.25, 1.5, 2];
                      const idx = steps.findIndex((s) => Math.abs(s - cur) < 0.05);
                      const next = steps[(idx + 1) % steps.length];
                      handleUpdateClip(selectedRealClip.id, { speed: next });
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#2a3344] bg-[#1a2230] px-2 text-[10px] font-semibold text-[#e8eef8] touch-manipulation"
                  >
                    ⚡ {selectedRealClip.speed ?? 1}×
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteClip(selectedRealClip.id);
                      showToast("info", "Clip deleted — Undo to restore.");
                    }}
                    className="ml-auto inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#7f1d1d] bg-[#3f1212] px-2 text-[10px] font-semibold text-[#fda4af] touch-manipulation"
                  >
                    🗑 Delete
                  </button>
                </div>
              ) : null;

            const mobileAnimSheet =
              mobileAnimSheetOpen && selectedRealClip ? (
                <CapCutMobileAnimationsSheet
                  clip={selectedRealClip}
                  tab={mobileAnimTab}
                  onTabChange={setMobileAnimTab}
                  onApply={(patch) => handleUpdateClip(selectedRealClip.id, patch)}
                  onConfirm={() => setMobileAnimSheetOpen(false)}
                />
              ) : null;

            if (mobileSheet === "timeline") {
              return (
                <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#0d121a]">
                  {selectionActionBar}
                  <div
                    data-mobile-timeline-pane="true"
                    className="flex-1 min-h-0 overflow-hidden bg-[#0d121a]"
                  >
                    {mobileTimelineEl}
                  </div>
                  {sectionEditsBar}
                  {mobileClipTools}
                  {mobileAnimSheet}
                </div>
              );
            }

            if (pinTimeline) {
              return (
                <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#0d121a]">
                  {selectionActionBar}
                  <div
                    data-mobile-timeline-pane="true"
                    data-pinned-timeline="true"
                    className="h-[108px] [@media(min-height:740px)]:h-[136px] shrink-0 overflow-hidden border-b border-[#1e2633]"
                  >
                    {mobileTimelineEl}
                  </div>
                  {sectionEditsBar}
                  {mobileClipTools}
                  {mobileAnimSheet}
                  <div
                    data-pinned-drawer="true"
                    className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[#ffffff]"
                  >
                    {renderDrawerChrome(mobileSheet, {
                      onClose: () => setMobileSheet("timeline"),
                    })}
                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#ffffff]">
                      {renderToolDrawer(mobileSheet)}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div className="flex-1 min-h-0 overflow-hidden bg-[#ffffff]">
                <div className="flex h-full flex-col">
                  {renderDrawerChrome(mobileSheet, {
                    onClose: () => setMobileSheet("timeline"),
                  })}
                  <div className="flex-1 overflow-y-auto bg-[#ffffff]">
                    {renderToolDrawer(mobileSheet)}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Compact Bottom Dock — primary groups only */}
          <nav
            aria-label="Studio tools"
            className="flex shrink-0 flex-nowrap items-center justify-around gap-0.5 border-t border-[#e2e7f4] bg-[#f8f9fd] px-1 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
          >
            {PRIMARY_DOCK.map((item) => {
              const active = isDockItemActive(item, mobileSheet);
              const badgeCount = dockBadgeCount(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  aria-pressed={active}
                  onClick={() => openDockItem(item)}
                  className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 touch-manipulation transition ${
                    active
                      ? `${item.activeCls} font-semibold shadow-2xs`
                      : "text-[#425878] hover:bg-[#ffffff]"
                  }`}
                >
                  {badgeCount > 0 && (
                    <span
                      data-dock-badge={item.id}
                      className="absolute right-1 top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#c026d3] px-1 text-[8px] font-bold text-[#ffffff] shadow-2xs"
                    >
                      {badgeCount}
                    </span>
                  )}
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-lg text-[12px] leading-none ${
                      active ? "bg-[#ffffff]/20 text-[#ffffff]" : item.iconPillCls
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* ── FULLSCREEN PREVIEW MODAL ────────────────────────────────────────── */}
      {fullscreenPreview && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-[#e9eff8]/95 backdrop-blur-md p-3">
          <div className="flex items-center justify-between pb-2">
            <span className="font-mono text-xs font-semibold text-[#1e3a5f]">
              {currentTime.toFixed(1)}s / {timeline.totalDurationSec.toFixed(1)}s
            </span>
            <button
              type="button"
              onClick={() => setFullscreenPreview(false)}
              className="rounded-lg bg-[#1e3a5f] px-3 py-1.5 text-xs font-semibold text-[#ffffff]"
            >
              Close Fullscreen ✕
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <StudioCanvas
              project={project}
              currentTime={currentTime}
              isPlaying={isPlaying}
              isMuted={isMuted}
              selection={{ kind: "none" }}
              playbackRange={playbackRange}
              loopSelection={loopSelection}
              onTimeChange={setCurrentTime}
              onPlayingChange={setIsPlaying}
              onTogglePlay={() => handleTogglePlay()}
            />
          </div>
        </div>
      )}

      {/* ── EXPORT MODAL ────────────────────────────────────────────────────── */}
      {showExportModal && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-[#16233b]/45 p-3 sm:p-4 backdrop-blur-sm">
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-2xl border border-[#d8e2f0] bg-[#ffffff] p-4 sm:p-5 text-xs text-[#16233b] shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-[#e2eaf5] pb-3">
              <h2 className="font-serif text-lg font-semibold text-[#1e3a5f]">
                Share your Reel
              </h2>
              <button
                type="button"
                onClick={() => !isExporting && setShowExportModal(false)}
                className="rounded-lg px-2 py-1 text-[#526580] hover:bg-[#f4f7fc] hover:text-[#16233b]"
                aria-label="Close export dialog"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 flex-1 space-y-3.5 overflow-y-auto pr-0.5">
              {exportCaps && (
                <div className="rounded-xl border border-[#a8e2cb] bg-[#ecfaf4] p-2.5 text-[11px] font-medium text-[#0e5a41]">
                  {exportCaps.summary}
                </div>
              )}

              {emptySlotCount > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#fcd34d] bg-[#fffbeb] p-2.5 text-[11px] text-[#92400e]">
                  <span>
                    <strong>
                      {emptySlotCount} template slot{emptySlotCount === 1 ? "" : "s"}
                    </strong>{" "}
                    still empty. Fill them first or export as-is.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportModal(false);
                      handleFillNextEmptySlot();
                    }}
                    className="shrink-0 rounded-lg bg-[#d97706] px-2.5 py-1 text-[10px] font-semibold text-[#ffffff] hover:bg-[#b45309]"
                  >
                    Fill Slot
                  </button>
                </div>
              )}

              {/* One-Tap Platform Export Presets */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                    One-Tap Platform Preset
                  </span>
                  <span className="font-mono text-[10px] text-[#6d28d9]">
                    {project.aspectRatio ?? "9:16"} · {exportRes}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {PLATFORM_EXPORT_PRESETS.map((preset) => {
                    const active =
                      selectedExportPreset === preset.id &&
                      (project.aspectRatio ?? "9:16") === preset.aspectRatio &&
                      exportRes === preset.resolution;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isExporting}
                        onClick={() => handleApplyExportPreset(preset.id)}
                        className={`rounded-xl border px-1.5 py-2 text-center transition ${
                          active
                            ? "border-[#7c3aed] bg-[#f5f3ff] text-[#5b21b6] ring-1 ring-[#7c3aed]/40 font-bold"
                            : "border-[#dce5f2] bg-[#f8fafd] text-[#3b506e] hover:border-[#8da9cf] font-semibold"
                        }`}
                        title={preset.detail}
                      >
                        <div className="truncate text-[10px]">{preset.shortLabel}</div>
                        <div className="text-[9px] font-mono opacity-75">{preset.aspectRatio}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#526580]">
                    Resolution ({project.aspectRatio ?? "9:16"})
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(["1080p", "720p"] as const).map((r) => {
                      const [w, h] = getDimensionsForAspect(project.aspectRatio ?? "9:16", r);
                      return (
                        <button
                          key={r}
                          type="button"
                          disabled={isExporting}
                          onClick={() => setExportRes(r)}
                          className={`rounded-xl border py-2 text-center font-semibold ${
                            exportRes === r
                              ? "border-[#1e3a5f] bg-[#1e3a5f] text-[#ffffff]"
                              : "border-[#dce5f2] bg-[#f8fafd] text-[#3b506e]"
                          }`}
                        >
                          <div>{r.toUpperCase()}</div>
                          <div className="text-[10px] opacity-80">
                            {w}×{h}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#526580]">Frame Rate</span>
                    <div className="grid grid-cols-3 gap-1">
                      {([24, 30, 60] as ExportFps[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          disabled={isExporting}
                          onClick={() => updateProject((p) => ({ ...p, fps: f }))}
                          className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                            (project.fps ?? 30) === f
                              ? "bg-[#1e3a5f] text-[#ffffff]"
                              : "border border-[#dce5f2] bg-[#f8fafd] text-[#3b506e]"
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] font-medium text-[#526580]">Quality</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(["standard", "high", "ultra"] as ExportQuality[]).map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={isExporting}
                          onClick={() => setExportQuality(q)}
                          className={`rounded-lg py-1.5 text-[10px] capitalize font-semibold ${
                            exportQuality === q
                              ? "bg-[#1e3a5f] text-[#ffffff]"
                              : "border border-[#dce5f2] bg-[#f8fafd] text-[#3b506e]"
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Export Without Music Option + Trending Instagram Audio Tip Card */}
              <div className="space-y-2 rounded-xl border border-[#fde68a] bg-[#fffbeb] p-2.5">
                <label className="flex items-start justify-between gap-2.5 cursor-pointer">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#16233b]">
                      Export without music (silent track)
                    </div>
                    <div className="text-[10px] leading-snug text-[#78350f]">
                      Mutes background music for this export while keeping voiceovers &amp; clip
                      sound.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={isExporting}
                    checked={exportWithoutMusic}
                    onChange={(e) => setExportWithoutMusic(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#b45309]"
                  />
                </label>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#fcd34d]/80 bg-[#ffffff] px-2.5 py-2">
                  <p className="text-[10px] leading-snug text-[#526580]">
                    <strong className="text-[#92400e]">Tip:</strong> Add trending licensed music
                    in Instagram&apos;s Reels audio picker when posting — tap Copy Caption below so
                    it&apos;s ready to paste.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopySocialCaption()}
                    className="shrink-0 rounded-lg bg-[#f59e0b] px-2.5 py-1.5 text-[10px] font-bold text-[#ffffff] hover:bg-[#d97706] transition whitespace-nowrap"
                  >
                    {captionCopied ? "✓ Copied" : "Copy Caption"}
                  </button>
                </div>
              </div>

              {/* Salon Caption, Hashtags & CTA Helper */}
              <div className="space-y-2 rounded-xl border border-[#f5d0fe] bg-[#fdf4ff]/65 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#a21caf]">
                    ✦ Salon Caption, Hashtags &amp; CTA
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySocialCaption()}
                    className="rounded-md border border-[#e9d5ff] bg-[#ffffff] px-2 py-0.5 text-[10px] font-semibold text-[#7e22ce] hover:bg-[#f5f3ff]"
                  >
                    {captionCopied ? "✓ Copied!" : "Copy"}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1">
                  {SALON_SERVICE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCaptionCategory(cat.id)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                        captionCategory === cat.id
                          ? "bg-[#a21caf] text-[#ffffff]"
                          : "border border-[#e9d5ff] bg-[#ffffff] text-[#6b21a8] hover:border-[#c084fc]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {CAPTION_TONES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCaptionTone(t.id)}
                      className={`rounded-lg py-1 text-[10px] font-semibold transition ${
                        captionTone === t.id
                          ? "bg-[#6d28d9] text-[#ffffff]"
                          : "border border-[#e9d5ff] bg-[#ffffff] text-[#5b21b6]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={captionLocation}
                    onChange={(e) => setCaptionLocation(e.target.value)}
                    placeholder="Area (e.g. Swansea)"
                    aria-label="Local area for hashtags"
                    className={FIELD_CLS}
                  />
                  <input
                    type="text"
                    value={captionNote}
                    onChange={(e) => setCaptionNote(e.target.value)}
                    placeholder="Detail (e.g. BIAB french)"
                    aria-label="Treatment detail or offer"
                    className={FIELD_CLS}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-[10px] text-[#5b21b6]">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={captionIncludeCta}
                        onChange={(e) => setCaptionIncludeCta(e.target.checked)}
                        className="accent-[#a21caf]"
                      />
                      Booking CTA
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={captionIncludeHashtags}
                        onChange={(e) => setCaptionIncludeHashtags(e.target.checked)}
                        className="accent-[#a21caf]"
                      />
                      Hashtags
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateSocialCaption}
                    className="rounded-lg bg-gradient-to-r from-[#8b5cf6] to-[#ec4899] px-2.5 py-1 text-[10px] font-bold text-[#ffffff] shadow-2xs hover:brightness-105 transition"
                  >
                    ✦ Generate
                  </button>
                </div>

                <textarea
                  rows={4}
                  value={instagramCaption}
                  onChange={(e) => setIgCaption(e.target.value)}
                  aria-label="Instagram caption"
                  className="w-full rounded-lg border border-[#e9d5ff] bg-[#ffffff] p-2 text-[11px] text-[#16233b] focus:border-[#c026d3] focus:outline-none"
                />
              </div>

              {isExporting && exportProgress && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#3b506e]">{exportProgress.message}</span>
                    <span className="font-mono font-semibold text-[#1e3a5f]">
                      {exportProgress.percent}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2eaf5]">
                    <div
                      className="h-full bg-[#1e3a5f] transition-all"
                      style={{ width: `${exportProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {exportResult && exportResultUrl && (
                <div className="space-y-2 rounded-xl border border-[#b9d3f5] bg-[#eef5ff] p-3">
                  <div className="font-semibold text-[#1e3a5f]">
                    Ready · {exportResult.width}×{exportResult.height} ·{" "}
                    {(exportResult.blob.size / (1024 * 1024)).toFixed(1)} MB
                    {exportWithoutMusic ? " · No Music" : ""}
                  </div>
                  {exportResult.warning && (
                    <p className="text-[10px] text-[#8a5d16]">{exportResult.warning}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => void handlePostToInstagram()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f59e0b] via-[#ec4899] to-[#8b5cf6] py-2.5 text-xs font-bold text-[#ffffff] shadow-sm hover:opacity-95"
                  >
                    Post to Instagram
                  </button>
                  <p className="text-[10px] leading-snug text-[#6b7a90]">
                    Opens your phone&apos;s share sheet — choose Instagram (Reels or Story), pick
                    trending audio if desired, and paste your copied caption.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadExport}
                      className="flex-1 rounded-xl bg-[#1e3a5f] py-2 font-bold text-[#ffffff]"
                    >
                      Download {exportResult.fileExtension.toUpperCase()}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareExport()}
                      className="rounded-xl border border-[#cdd9ea] bg-[#ffffff] px-3 py-2 font-semibold text-[#1e3a5f]"
                    >
                      Share
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex shrink-0 gap-2 border-t border-[#e2eaf5] pt-3 mt-3">
              {isExporting ? (
                <button
                  type="button"
                  onClick={() => exportAbortRef.current?.abort()}
                  className="w-full rounded-xl border border-[#f5c2ca] bg-[#fff0f2] py-2.5 font-semibold text-[#b4233b]"
                >
                  Cancel Export
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartExport()}
                  className="w-full rounded-xl bg-[#1e3a5f] py-2.5 font-bold text-[#ffffff] hover:bg-[#2a4d7d]"
                >
                  {exportResult
                    ? exportWithoutMusic
                      ? "Re-Export (No Music)"
                      : "Re-Export Video"
                    : exportWithoutMusic
                      ? "Start Export (No Music)"
                      : "Start Export"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── SAVED PROJECTS & PRESETS MODAL ──────────────────────────────────── */}
      {showLibraryModal && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-[#16233b]/45 p-4 backdrop-blur-sm">
          <div className="flex max-h-[82dvh] w-full max-w-lg flex-col rounded-2xl border border-[#d8e2f0] bg-[#ffffff] p-5 text-xs text-[#16233b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e2eaf5] pb-3">
              <h2 className="font-serif text-lg font-semibold text-[#1e3a5f]">
                Projects &amp; Reusable Presets
              </h2>
              <button
                type="button"
                onClick={() => setShowLibraryModal(false)}
                className="text-[#526580] hover:text-[#16233b]"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const fresh = createDefaultProject({
                      brandName: businessName || "Be Beauty Bar",
                      handle: instagramHandle || "@bebeautybar",
                      brandingOverride: savedBrandKit?.branding
                        ? {
                            ...savedBrandKit.branding,
                            logoPosition: "top-left",
                            showShimmer: false,
                          }
                        : undefined,
                    });
                    const logoToUse = savedBrandKit?.logo ?? defaultLogoRef.current ?? null;
                    setProject({
                      ...fresh,
                      logo: logoToUse,
                    });
                    if (!logoToUse) {
                      void loadDefaultSalonLogo().then((fallbackLogo) => {
                        if (!fallbackLogo) return;
                        defaultLogoRef.current = fallbackLogo;
                        setProject((p) => (p.logo ? p : { ...p, logo: fallbackLogo }));
                      });
                    }
                    void clearStudioDraft().catch(() => {});
                    setDraftAvailable(null);
                    setDraftSavedAt(null);
                    hasUserEditedRef.current = false;
                    setCurrentTime(0);
                    setSelection({ kind: "none" });
                    setShowLibraryModal(false);
                  }}
                  className="flex-1 rounded-xl border border-[#cdd9ea] bg-[#f8fafd] py-2 font-semibold text-[#1e3a5f] hover:bg-[#eaf1fb]"
                >
                  + New Blank Project
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveProject()}
                  className="flex-1 rounded-xl bg-[#1e3a5f] py-2 font-bold text-[#ffffff]"
                >
                  Save Current Project
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                  Saved Projects (On This Device)
                </div>
                {savedProjects.length === 0 ? (
                  <p className="text-[#6f829e]">No saved projects yet.</p>
                ) : (
                  savedProjects.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-[#dce5f2] bg-[#f8fafd] px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => void handleLoadSavedProject(p.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate font-semibold text-[#16233b]">{p.name}</div>
                        <div className="text-[10px] text-[#5b6f8c]">
                          {p.clipCount} clips · {p.durationSec}s
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteSavedProject(p.id);
                          await refreshLibrary();
                        }}
                        className="ml-2 font-semibold text-[#b4233b] hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 border-t border-[#e2eaf5] pt-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#5b6f8c]">
                  My Saved Templates
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={presetNameInput}
                    onChange={(e) => setPresetNameInput(e.target.value)}
                    placeholder="Template name (e.g. Lash Reel Look)"
                    className={FIELD_CLS}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSavePreset()}
                    className="shrink-0 rounded-lg bg-[#1e3a5f] px-3 py-1.5 font-semibold text-[#ffffff]"
                  >
                    Save as My Template
                  </button>
                </div>
                {savedPresets.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between rounded-xl border border-[#dce5f2] bg-[#f8fafd] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyCustomTemplate(pr)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate font-semibold text-[#16233b] hover:text-[#1e3a5f]">
                        {pr.name}
                      </div>
                      <div className="text-[10px] text-[#5b6f8c]">
                        {pr.slots?.length ? `${pr.slots.length} slots · ` : ""}
                        {pr.aspectRatio ?? "9:16"} · {pr.colorGrade}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteTemplatePreset(pr.id);
                        await refreshLibrary();
                      }}
                      className="font-semibold text-[#b4233b] hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
