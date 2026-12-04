import type {
  AspectRatio,
  ExportFps,
  ExportQuality,
  ExportResolution,
  PlatformExportPresetId,
  SafeZoneMode,
  StudioProject,
} from "./types";

export type PlatformExportPreset = {
  id: PlatformExportPresetId;
  label: string;
  shortLabel: string;
  detail: string;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: ExportFps;
  quality: ExportQuality;
  safeZone: SafeZoneMode;
};

export const PLATFORM_EXPORT_PRESETS: PlatformExportPreset[] = [
  {
    id: "ig-reels",
    label: "Instagram Reels",
    shortLabel: "IG Reels",
    detail: "9:16 · 1080p · 30fps · High",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 30,
    quality: "high",
    safeZone: "ig-reels",
  },
  {
    id: "ig-story",
    label: "Instagram Story",
    shortLabel: "IG Story",
    detail: "9:16 · 1080p · 30fps · Fast",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 30,
    quality: "standard",
    safeZone: "ig-story",
  },
  {
    id: "ig-feed-45",
    label: "IG Feed Portrait",
    shortLabel: "IG 4:5",
    detail: "4:5 · 1080×1350 · 30fps · High",
    aspectRatio: "4:5",
    resolution: "1080p",
    fps: 30,
    quality: "high",
    safeZone: "ig-feed",
  },
  {
    id: "tiktok",
    label: "TikTok",
    shortLabel: "TikTok",
    detail: "9:16 · 1080p · 30fps · High",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 30,
    quality: "high",
    safeZone: "tiktok",
  },
  {
    id: "ig-square",
    label: "Square Post",
    shortLabel: "1:1 Square",
    detail: "1:1 · 1080×1080 · 30fps · High",
    aspectRatio: "1:1",
    resolution: "1080p",
    fps: 30,
    quality: "high",
    safeZone: "off",
  },
];

export function getPlatformExportPreset(id: PlatformExportPresetId): PlatformExportPreset {
  return (
    PLATFORM_EXPORT_PRESETS.find((p) => p.id === id) ?? PLATFORM_EXPORT_PRESETS[0]
  );
}

/**
 * Returns a non-mutating export copy of the project.
 * When `excludeMusic` is true, strips the background music track and any layered music clips
 * while preserving voiceovers, SFX, and original clip sound so the owner can pick trending
 * licensed audio directly inside Instagram's Reels audio picker.
 */
export function prepareProjectForExport(
  project: StudioProject,
  options: { excludeMusic?: boolean } = {}
): StudioProject {
  if (!options.excludeMusic) return project;
  return {
    ...project,
    music: null,
    audioTracks: (project.audioTracks ?? []).filter((track) => track.kind !== "music"),
  };
}
