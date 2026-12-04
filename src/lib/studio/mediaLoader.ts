import { decodeAudioBlob } from "./audio";
import { detectBeatGridFromBuffer } from "./beatSync";
import type { LoadedMediaMap } from "./renderer";
import type {
  StudioAudioClip,
  StudioClip,
  StudioLogo,
  StudioMusicTrack,
  StudioOverlay,
  StudioProject,
} from "./types";

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image file."));
    img.src = src;
  });
}

export function loadVideoElement(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.setAttribute("playsinline", "true");
    video.setAttribute("muted", "true");

    const onReady = () => {
      cleanup();
      resolve(video);
    };
    const onErr = () => {
      cleanup();
      reject(new Error("Could not load video file."));
    };
    const cleanup = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("canplay", onReady);
      video.removeEventListener("error", onErr);
    };

    video.addEventListener("loadeddata", onReady, { once: true });
    video.addEventListener("canplay", onReady, { once: true });
    video.addEventListener("error", onErr, { once: true });
    video.src = src;
    video.load();
  });
}

export function seekVideoElement(video: HTMLVideoElement, targetSec: number): Promise<void> {
  return new Promise((resolve) => {
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 60;
    const clamped = Math.max(0, Math.min(Math.max(0, dur - 0.04), targetSec));
    if (Math.abs(video.currentTime - clamped) < 0.012 && video.readyState >= 2) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeEventListener("seeked", finish);
      resolve();
    };
    // Guard against browsers that stall seeked on the very last frame
    const timer = setTimeout(finish, 450);
    video.addEventListener("seeked", finish, { once: true });
    try {
      video.currentTime = clamped;
    } catch {
      finish();
    }
  });
}

export async function loadMediaMapForProject(project: StudioProject): Promise<LoadedMediaMap> {
  const clips = new Map<string, HTMLImageElement | HTMLVideoElement>();
  await Promise.all(
    project.clips.map(async (clip) => {
      if (clip.isPlaceholder || !clip.objectUrl) return;
      try {
        if (clip.kind === "video") {
          const v = await loadVideoElement(clip.objectUrl);
          await seekVideoElement(v, clip.trimStart || 0);
          clips.set(clip.id, v);
        } else {
          const img = await loadImageElement(clip.objectUrl);
          clips.set(clip.id, img);
        }
      } catch {
        // Leave missing clip blank rather than crashing the whole studio
      }
    })
  );

  let logo: HTMLImageElement | null = null;
  if (project.logo?.objectUrl) {
    try {
      logo = await loadImageElement(project.logo.objectUrl);
    } catch {
      logo = null;
    }
  }

  const overlays = new Map<string, HTMLImageElement | HTMLVideoElement>();
  await Promise.all(
    (project.overlays ?? []).map(async (ov) => {
      try {
        if (ov.kind === "video") {
          const v = await loadVideoElement(ov.objectUrl);
          await seekVideoElement(v, ov.trimStart || 0);
          overlays.set(ov.id, v);
        } else {
          const img = await loadImageElement(ov.objectUrl);
          overlays.set(ov.id, img);
        }
      } catch {
        // Skip unreadable overlay
      }
    })
  );

  const stickers = new Map<string, HTMLImageElement>();
  await Promise.all(
    (project.stickers ?? []).map(async (st) => {
      if (st.kind !== "image" || !st.objectUrl) return;
      try {
        const img = await loadImageElement(st.objectUrl);
        stickers.set(st.id, img);
      } catch {
        // Skip unreadable sticker image
      }
    })
  );

  return { clips, logo, overlays, stickers };
}

export async function createOverlayFromFile(
  file: File,
  startSec = 0
): Promise<StudioOverlay> {
  const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
  const objectUrl = URL.createObjectURL(file);
  try {
    if (isVideo) {
      const video = await loadVideoElement(objectUrl);
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
      return {
        id: `ov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "video",
        name: file.name,
        mimeType: file.type || "video/mp4",
        blob: file,
        objectUrl,
        width: video.videoWidth || 720,
        height: video.videoHeight || 1280,
        sourceDuration: dur,
        trimStart: 0,
        startSec: Math.max(0, Number(startSec.toFixed(2))),
        durationSec: Math.min(8, Number(dur.toFixed(2))),
        x: 0.72,
        y: 0.28,
        scale: 0.42,
        rotation: 0,
        opacity: 1,
        mask: "rounded",
        blendMode: "source-over",
        animIn: "pop",
        animOut: "fade-out",
      };
    }
    const img = await loadImageElement(objectUrl);
    return {
      id: `ov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "image",
      name: file.name,
      mimeType: file.type || "image/png",
      blob: file,
      objectUrl,
      width: img.naturalWidth || 720,
      height: img.naturalHeight || 720,
      sourceDuration: 0,
      trimStart: 0,
      startSec: Math.max(0, Number(startSec.toFixed(2))),
      durationSec: 4,
      x: 0.72,
      y: 0.28,
      scale: 0.42,
      rotation: 0,
      opacity: 1,
      mask: "rounded",
      blendMode: "source-over",
      animIn: "pop",
      animOut: "fade-out",
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function createAudioClipFromFile(
  file: File,
  kind: StudioAudioClip["kind"] = "music",
  startSec = 0
): Promise<StudioAudioClip> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const decoded = await decodeAudioBlob(file);
    return {
      id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      name: file.name,
      mimeType: file.type || "audio/mpeg",
      blob: file,
      objectUrl,
      sourceDuration: decoded.duration,
      startSec: Math.max(0, Number(startSec.toFixed(2))),
      trimStart: 0,
      durationSec: Math.max(0.5, Number(Math.min(60, decoded.duration).toFixed(2))),
      volume: 0.85,
      speed: 1,
      fadeInSec: 0.2,
      fadeOutSec: 0.4,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function createClipFromFile(file: File): Promise<StudioClip> {
  const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
  const objectUrl = URL.createObjectURL(file);

  try {
    if (isVideo) {
      const video = await loadVideoElement(objectUrl);
      const width = video.videoWidth || 1080;
      const height = video.videoHeight || 1920;
      const sourceDuration = Number.isFinite(video.duration) ? video.duration : 5;
      return {
        id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "video",
        name: file.name,
        mimeType: file.type || "video/mp4",
        blob: file,
        objectUrl,
        width,
        height,
        sourceDuration,
        trimStart: 0,
        motion: "auto",
      };
    }

    const img = await loadImageElement(objectUrl);
    return {
      id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      kind: "image",
      name: file.name,
      mimeType: file.type || "image/jpeg",
      blob: file,
      objectUrl,
      width: img.naturalWidth || 1080,
      height: img.naturalHeight || 1920,
      sourceDuration: 0,
      trimStart: 0,
      motion: "auto",
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function createLogoFromFile(file: File): Promise<StudioLogo> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    return {
      name: file.name,
      mimeType: file.type || "image/png",
      blob: file,
      objectUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export const DEFAULT_SALON_LOGO_URL = "/studio/be-beauty-bar-logo.jpg";

export async function loadDefaultSalonLogo(): Promise<StudioLogo | null> {
  try {
    const res = await fetch(DEFAULT_SALON_LOGO_URL, { cache: "force-cache" });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(objectUrl);
      return {
        name: "be-beauty-bar-logo.jpg",
        mimeType: blob.type || "image/jpeg",
        blob,
        objectUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
      };
    } catch {
      URL.revokeObjectURL(objectUrl);
      return null;
    }
  } catch {
    return null;
  }
}

export async function createMusicFromFile(file: File): Promise<StudioMusicTrack> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const decoded = await decodeAudioBlob(file);
    const beatGrid = detectBeatGridFromBuffer(decoded);
    return {
      id: `music-${Date.now().toString(36)}`,
      name: file.name,
      mimeType: file.type || "audio/mpeg",
      blob: file,
      objectUrl,
      duration: decoded.duration,
      startOffset: 0,
      volume: 0.85,
      fadeInSec: 0.8,
      fadeOutSec: 1.4,
      detectedBpm: beatGrid.bpm,
      beatTimesSec: beatGrid.beatTimesSec,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}
