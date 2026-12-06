export type TemplateId =
  | "midnight-editorial"
  | "before-after-reveal"
  | "before-after-split"
  | "champagne-montage"
  | "service-spotlight"
  | "rose-glow";

export type AspectRatio = "9:16" | "16:9" | "1:1" | "4:5";

export type ExportFps = 24 | 30 | 60;

export type ExportQuality = "standard" | "high" | "ultra";

export type CanvasBgMode = "blur" | "color" | "gradient";

export type BlendMode =
  | "source-over"
  | "screen"
  | "multiply"
  | "overlay"
  | "lighten"
  | "darken"
  | "soft-light"
  | "hard-light";

export type MotionStyle =
  | "auto"
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "static";

export type MotionIntensity = "subtle" | "cinematic" | "dynamic";

export type ClipAnimIn =
  | "none"
  | "fade-in"
  | "zoom-in"
  | "zoom-out"
  | "slide-up"
  | "slide-down"
  | "slide-left"
  | "slide-right"
  | "pop"
  | "swing"
  | "blur-in";

export type ClipAnimOut =
  | "none"
  | "fade-out"
  | "zoom-out"
  | "slide-down"
  | "slide-left"
  | "blur-out";

export type SpeedCurveId =
  | "normal"
  | "montage"
  | "hero"
  | "bullet"
  | "jump-cut"
  | "flash-in"
  | "flash-out";

export type TransitionStyle =
  | "none"
  | "crossfade"
  | "dip-dark"
  | "dip-white"
  | "dip-gold"
  | "wipe-left"
  | "wipe-right"
  | "slide-left"
  | "slide-right"
  | "slide-up"
  | "slide-down"
  | "zoom-dissolve"
  | "zoom-out"
  | "whip-blur"
  | "spin"
  | "glitch"
  | "light-leak";

export type ColorGrade =
  | "natural"
  | "midnight-luxe"
  | "warm-champagne"
  | "rose-film"
  | "editorial-contrast"
  | "clear-glow"
  | "golden-hour"
  | "bw-noir"
  | "vintage-film"
  | "teal-orange"
  | "soft-peach"
  | "crisp-studio"
  | "moody-espresso";

export type ColorAdjustments = {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  exposure: number; // -100..100
  warmth: number; // -100..100
  tint: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  fade: number; // 0..100
  vignette: number; // 0..100
  grain: number; // 0..100
  sharpen: number; // 0..100
};

export const DEFAULT_COLOR_ADJUSTMENTS: ColorAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  warmth: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  fade: 0,
  vignette: 0,
  grain: 0,
  sharpen: 0,
};

export type FontStyle = "editorial" | "modern" | "classic";

export type LayerFontFamily =
  | "editorial"
  | "modern"
  | "classic"
  | "impact"
  | "script"
  | "mono";

export type TextAnimationStyle =
  | "none"
  | "fade"
  | "typewriter"
  | "pop"
  | "slide-up"
  | "slide-left"
  | "bounce"
  | "glow"
  | "karaoke";

export type StickerAnimationStyle =
  | "none"
  | "pop"
  | "float"
  | "spin"
  | "pulse"
  | "bounce";

export type VideoEffectType =
  | "shimmer"
  | "film-grain"
  | "vhs"
  | "rgb-glitch"
  | "dreamy-glow"
  | "flash-beat"
  | "camera-shake"
  | "light-leak"
  | "sparkle-stars"
  | "vignette-pulse"
  | "tilt-shift"
  | "bw-film"
  | "prism";

export type SfxPresetId =
  | "whoosh"
  | "shimmer-chime"
  | "camera-shutter"
  | "pop"
  | "bass-drop"
  | "sparkle-sweep"
  | "soft-click"
  | "riser"
  | "glitch-zap";

export type LogoPosition =
  | "top"
  | "bottom"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "watermark"
  | "endcard"
  | "hidden";

export type BrandCardPosition =
  | "top"
  | "middle"
  | "bottom"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "custom";

export type TimingMode = "auto" | "match-music" | "beat-sync" | "custom";

export type ClipKeyframe = {
  id: string;
  /** Normalized 0..1 position inside the clip's duration. */
  timeRatio: number;
  scale: number;
  posX: number; // -1..1
  posY: number; // -1..1
  rotation: number; // degrees
  opacity: number; // 0..1
};

export type StudioClip = {
  id: string;
  kind: "image" | "video";
  name: string;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
  /** Video length in seconds; 0 for photos. */
  sourceDuration: number;
  /** Start offset in seconds for video clips. */
  trimStart: number;
  motion: MotionStyle;
  /** Optional custom clip label (e.g. "Before", "After", "Detail"). */
  caption?: string;
  /** Optional explicit clip duration on timeline (seconds). Used in manual/CapCut editing. */
  durationSec?: number;
  /** Playback speed multiplier (0.25..4). Default 1. */
  speed?: number;
  /** Speed ramp curve preset. */
  speedCurve?: SpeedCurveId;
  /** Reverse video playback. */
  reversed?: boolean;
  /** Per-clip audio volume (0..2). Default 1. */
  volume?: number;
  /** Mute clip's original audio. */
  muted?: boolean;
  /** Transform properties (CapCut Edit > Transform). */
  scale?: number; // 0.5..3, default 1
  posX?: number; // -1..1, default 0
  posY?: number; // -1..1, default 0
  rotation?: number; // -180..180, default 0
  flipH?: boolean;
  flipV?: boolean;
  fitMode?: "cover" | "contain";
  opacity?: number; // 0..1, default 1
  /** Per-clip In / Out animations. */
  animIn?: ClipAnimIn;
  animOut?: ClipAnimOut;
  animDurationSec?: number;
  /** Per-cut transition coming into this clip (overrides project.transition if set). */
  transitionIn?: TransitionStyle;
  transitionDurationSec?: number;
  /** Per-clip color filter override & adjustments. */
  colorGrade?: ColorGrade;
  filterIntensity?: number;
  adjustments?: Partial<ColorAdjustments>;
  /** Diamond keyframe animations for scale/position/rotation/opacity. */
  keyframes?: ClipKeyframe[];
  /** True when this timeline clip is an unfilled template placeholder slot. */
  isPlaceholder?: boolean;
  /** Display title for a template slot (e.g. "Opening Hook", "Before", "After"). */
  slotLabel?: string;
  /** Helper prompt shown in an empty template slot. */
  slotHint?: string;
  /** Smart Reframe focal point X (0..1, default 0.5). Used to center cover crop across ratios. */
  focalX?: number;
  /** Smart Reframe focal point Y (0..1, default 0.5). Used to center cover crop across ratios. */
  focalY?: number;
  /** How the focal point was chosen. */
  focalSource?: "auto-face" | "auto-saliency" | "manual";
};

export type ChromaKeySettings = {
  enabled: boolean;
  color: string; // hex e.g. "#00ff00"
  threshold: number; // 0..1 (default 0.35)
  smoothness: number; // 0..1 (default 0.15)
};

export type StudioOverlay = {
  id: string;
  kind: "image" | "video";
  name: string;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
  sourceDuration: number;
  trimStart: number;
  startSec: number;
  durationSec: number;
  x: number; // 0..1 center X
  y: number; // 0..1 center Y
  scale: number; // 0.1..2 relative to canvas width
  rotation: number; // degrees
  opacity: number; // 0..1
  mask: "none" | "rounded" | "circle" | "heart";
  blendMode: BlendMode;
  chromaKey?: ChromaKeySettings;
  animIn: ClipAnimIn;
  animOut: ClipAnimOut;
};

export type StudioTextLayer = {
  id: string;
  text: string;
  startSec: number;
  durationSec: number;
  x: number; // 0..1
  y: number; // 0..1
  fontFamily: LayerFontFamily;
  fontSize: number; // relative to 1080px width (e.g. 54)
  bold: boolean;
  italic: boolean;
  uppercase: boolean;
  letterSpacing: number;
  align: "left" | "center" | "right";
  color: string;
  strokeColor: string;
  strokeWidth: number;
  bgColor: string;
  bgOpacity: number; // 0..1
  shadow: boolean;
  glowColor?: string;
  rotation: number;
  opacity: number; // 0..1
  animation: TextAnimationStyle;
  stylePreset?: string;
  isCaption?: boolean;
  /** True when auto-created by a template timeline (replaced if switching templates). */
  templateGenerated?: boolean;
};

export type StudioStickerLayer = {
  id: string;
  kind: "emoji" | "badge" | "image";
  content: string;
  label?: string;
  mimeType?: string;
  blob?: Blob;
  objectUrl?: string;
  startSec: number;
  durationSec: number;
  x: number; // 0..1
  y: number; // 0..1
  scale: number; // 0.3..3
  rotation: number;
  opacity: number;
  color?: string;
  bgColor?: string;
  animation: StickerAnimationStyle;
};

export type StudioEffectLayer = {
  id: string;
  type: VideoEffectType;
  name: string;
  startSec: number;
  durationSec: number;
  intensity: number; // 0..1
  speed: number; // 0.2..3
  /** True when auto-created by a template timeline (replaced if switching templates). */
  templateGenerated?: boolean;
};

export type StudioMusicTrack = {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
  duration: number;
  /** Start offset in seconds into the audio track. */
  startOffset: number;
  /** Volume 0..1. */
  volume: number;
  fadeInSec: number;
  fadeOutSec: number;
  /** Optional estimated BPM from audio analysis. */
  detectedBpm?: number | null;
  /** Detected beat timestamps (seconds from start of audio file) for beat-synced cutting. */
  beatTimesSec?: number[];
};

export type StudioAudioClip = {
  id: string;
  kind: "music" | "sfx" | "voiceover" | "extracted";
  name: string;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
  sourceDuration: number;
  startSec: number;
  trimStart: number;
  durationSec: number;
  volume: number; // 0..2
  speed: number; // 0.5..2
  fadeInSec: number;
  fadeOutSec: number;
  muted?: boolean;
  sfxPreset?: SfxPresetId;
};

export type StudioLogo = {
  name: string;
  mimeType: string;
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
};

export type StudioBranding = {
  brandName: string;
  handle: string;
  bookingUrl: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  fontStyle: FontStyle;
  logoPosition: LogoPosition;
  logoOpacity: number;
  logoScale: number;
  showFrameBorder: boolean;
  showShimmer: boolean;
  showOutroCard: boolean;
  /** Show an auto-generated scannable booking QR code on the outro card (defaults to true). */
  showOutroQr?: boolean;
  /** Short callout shown beneath the QR code on the booking end card. */
  outroQrLabel?: string;
  /** Placement of the optional Brand Card / Hero Text overlay. Defaults to "bottom". */
  brandCardPosition?: BrandCardPosition;
  /** Normalized 0..1 anchor when brandCardPosition === "custom" (dragged on preview). */
  brandCardX?: number;
  brandCardY?: number;
};

export type StudioTextContent = {
  eyebrow: string;
  headline: string;
  subheadline: string;
  priceBadge: string;
  ctaText: string;
  beforeLabel: string;
  afterLabel: string;
};

export type StudioProject = {
  id: string;
  name: string;
  updatedAt: number;
  templateId: TemplateId;
  clips: StudioClip[];
  music: StudioMusicTrack | null;
  logo: StudioLogo | null;
  keepClipAudio: boolean;
  timingMode: TimingMode;
  durationSec: number;
  transition: TransitionStyle;
  motionIntensity: MotionIntensity;
  colorGrade: ColorGrade;
  text: StudioTextContent;
  branding: StudioBranding;
  /** CapCut Pro Extensions (all optional for full backward compatibility). */
  aspectRatio?: AspectRatio;
  fps?: ExportFps;
  canvasBgMode?: CanvasBgMode;
  canvasBgColor?: string;
  filterIntensity?: number; // 0..1, default 1
  adjustments?: Partial<ColorAdjustments>;
  overlays?: StudioOverlay[];
  textLayers?: StudioTextLayer[];
  stickers?: StudioStickerLayer[];
  effects?: StudioEffectLayer[];
  audioTracks?: StudioAudioClip[];
  /** When true, each clip uses its own durationSec instead of dividing global durationSec. */
  useManualTimeline?: boolean;
  /** Hide template hero text overlay so users can work purely with custom Text Layers. */
  showTemplateText?: boolean;
};

export type StudioTemplatePreset = {
  id: string;
  name: string;
  createdAt: number;
  templateId: TemplateId;
  transition: TransitionStyle;
  motionIntensity: MotionIntensity;
  colorGrade: ColorGrade;
  timingMode: TimingMode;
  durationSec: number;
  text: Partial<StudioTextContent>;
  branding: StudioBranding;
  /** Extended full-template fields for "Save as My Template" reusable slot blueprints. */
  aspectRatio?: AspectRatio;
  fps?: ExportFps;
  filterIntensity?: number;
  showTemplateText?: boolean;
  slots?: TemplateSlotSpec[];
  presetTextLayers?: TemplateTextSpec[];
  presetEffects?: TemplateEffectSpec[];
};

export type SafeZoneMode = "off" | "ig-reels" | "ig-story" | "tiktok" | "ig-feed";

export type AutoEditVibeId =
  | "luxury-glow"
  | "fast-montage"
  | "before-after"
  | "treatment-spotlight"
  | "soft-rose"
  | "beat-drop";

export type PlatformExportPresetId =
  | "ig-reels"
  | "ig-story"
  | "ig-feed-45"
  | "tiktok"
  | "ig-square";

export type StudioServiceOption = {
  id: string;
  name: string;
  category: string;
  durationMin: number;
  price: number;
  technicianName?: string | null;
};

export type ExportResolution = "1080p" | "720p" | "1080x1920" | "720x1280";

export type ExportProgress = {
  stage: "preparing" | "rendering" | "audio" | "finalizing" | "done";
  percent: number;
  frame?: number;
  totalFrames?: number;
  message: string;
};

export type ExportResult = {
  blob: Blob;
  mimeType: string;
  fileExtension: "mp4" | "webm";
  filename: string;
  width: number;
  height: number;
  durationSec: number;
  engine: "webcodecs-mp4" | "mediarecorder-mp4" | "mediarecorder-webm";
  audioIncluded: boolean;
  warning?: string;
};

export type TemplateSlotSpec = {
  label: string;
  hint: string;
  durationSec: number;
  transitionIn: TransitionStyle;
  transitionDurationSec?: number;
  motion?: MotionStyle;
  animIn?: ClipAnimIn;
  caption?: string;
};

export type TemplateTextSpec = {
  text: string;
  startSec: number;
  durationSec: number;
  x: number;
  y: number;
  fontFamily: LayerFontFamily;
  fontSize: number;
  bold?: boolean;
  italic?: boolean;
  uppercase?: boolean;
  letterSpacing?: number;
  color: string;
  strokeColor?: string;
  strokeWidth?: number;
  bgColor?: string;
  bgOpacity?: number;
  glowColor?: string;
  animation: TextAnimationStyle;
};

export type TemplateEffectSpec = {
  type: VideoEffectType;
  name: string;
  startSec: number;
  durationSec: number;
  intensity: number;
  speed: number;
};

export type StudioTemplateMeta = {
  id: TemplateId;
  name: string;
  tagline: string;
  badge: string;
  isBeforeAfter: boolean;
  recommendedClips: string;
  previewGradient: [string, string, string];
  defaults: {
    transition: TransitionStyle;
    motionIntensity: MotionIntensity;
    colorGrade: ColorGrade;
    accentColor: string;
    backgroundColor: string;
    textColor: string;
    fontStyle: FontStyle;
    showFrameBorder: boolean;
    showShimmer: boolean;
    showOutroCard: boolean;
  };
  /** Pre-timed placeholder slots, transitions, text and effects for CapCut-style template timelines. */
  slots: TemplateSlotSpec[];
  presetText: Partial<StudioTextContent>;
  presetTextLayers: TemplateTextSpec[];
  presetEffects: TemplateEffectSpec[];
};

export type TimelineSegment =
  | {
      kind: "clip";
      clipIndex: number;
      startSec: number;
      endSec: number;
      durationSec: number;
      transitionInSec: number;
      transitionStyle?: TransitionStyle;
      motion: Exclude<MotionStyle, "auto">;
    }
  | {
      kind: "before-after";
      beforeIndex: number;
      afterIndex: number;
      mode: "curtain" | "split";
      startSec: number;
      endSec: number;
      durationSec: number;
      transitionInSec: number;
      transitionStyle?: TransitionStyle;
    }
  | {
      kind: "empty";
      startSec: number;
      endSec: number;
      durationSec: number;
      transitionInSec: number;
      transitionStyle?: TransitionStyle;
    }
  | {
      kind: "outro";
      startSec: number;
      endSec: number;
      durationSec: number;
      transitionInSec: number;
      transitionStyle?: TransitionStyle;
    };

export type ComputedTimeline = {
  totalDurationSec: number;
  segments: TimelineSegment[];
  fps: number;
};

export type SelectionTarget =
  | { kind: "none" }
  | { kind: "clip"; id: string }
  | { kind: "overlay"; id: string }
  | { kind: "text"; id: string }
  | { kind: "sticker"; id: string }
  | { kind: "effect"; id: string }
  | { kind: "audio"; id: string }
  | { kind: "brandCard" }
  | { kind: "outro" };
