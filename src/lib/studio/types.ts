export type TemplateId =
  | "midnight-editorial"
  | "before-after-reveal"
  | "before-after-split"
  | "champagne-montage"
  | "service-spotlight"
  | "rose-glow";

export type MotionStyle =
  | "auto"
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "static";

export type MotionIntensity = "subtle" | "cinematic" | "dynamic";

export type TransitionStyle =
  | "crossfade"
  | "dip-dark"
  | "dip-gold"
  | "wipe-left"
  | "zoom-dissolve";

export type ColorGrade =
  | "natural"
  | "midnight-luxe"
  | "warm-champagne"
  | "rose-film"
  | "editorial-contrast";

export type FontStyle = "editorial" | "modern" | "classic";

export type LogoPosition = "top" | "bottom" | "watermark" | "endcard" | "hidden";

export type TimingMode = "auto" | "match-music" | "beat-sync" | "custom";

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
};

export type StudioServiceOption = {
  id: string;
  name: string;
  category: string;
  durationMin: number;
  price: number;
  technicianName?: string | null;
};

export type ExportResolution = "1080x1920" | "720x1280";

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
};

export type TimelineSegment =
  | {
      kind: "clip";
      clipIndex: number;
      startSec: number;
      endSec: number;
      durationSec: number;
      transitionInSec: number;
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
    }
  | {
      kind: "outro";
      startSec: number;
      endSec: number;
      durationSec: number;
      transitionInSec: number;
    };

export type ComputedTimeline = {
  totalDurationSec: number;
  segments: TimelineSegment[];
  fps: number;
};
