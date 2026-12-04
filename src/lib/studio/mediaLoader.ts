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
    if (!src.startsWith("blob:") && !src.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image file."));
    img.src = src;
  });
}

const HIDDEN_VIDEO_HOST_ID = "studio-hidden-video-host";

function getHiddenVideoHost(): HTMLElement | null {
  if (typeof document === "undefined" || !document.body) return null;
  let host = document.getElementById(HIDDEN_VIDEO_HOST_ID);
  if (!host) {
    host = document.createElement("div");
    host.id = HIDDEN_VIDEO_HOST_ID;
    host.setAttribute("aria-hidden", "true");
    host.style.cssText =
      "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;";
    document.body.appendChild(host);
  }
  return host;
}

/**
 * Keeps active `<video>` elements attached in a hidden 2x2 DOM host so mobile Safari/WebKit
 * and mobile Chrome actually decode and upload GPU frames for `ctx.drawImage(video, ...)`.
 */
export function attachHiddenVideo(video: HTMLVideoElement): void {
  const host = getHiddenVideoHost();
  if (!host || video.parentElement === host) return;
  video.style.cssText = "width:2px;height:2px;display:block;";
  host.appendChild(video);
}

export function disposeVideoElement(video: HTMLVideoElement): void {
  try {
    video.pause();
    video.removeAttribute("src");
    video.load();
  } catch {
    // Ignore cleanup errors
  }
  if (video.parentElement) {
    video.parentElement.removeChild(video);
  }
}

export function cleanupLoadedMediaMap(media: LoadedMediaMap): void {
  for (const el of media.clips.values()) {
    if (el instanceof HTMLVideoElement) disposeVideoElement(el);
  }
  for (const el of (media.overlays ?? new Map()).values()) {
    if (el instanceof HTMLVideoElement) disposeVideoElement(el);
  }
}

function waitForNextVideoFrame(video: HTMLVideoElement, timeoutMs = 180): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    const rvfc = (
      video as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      }
    ).requestVideoFrameCallback;
    if (typeof rvfc === "function") {
      try {
        rvfc.call(video, () => finish());
        return;
      } catch {
        // Fall back to rAF
      }
    }
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => finish());
    } else {
      finish();
    }
  });
}

/**
 * Ensures the browser has decoded a real frame at `targetSec` (handling iOS Safari / WebKit
 * where a newly loaded `<video>` at `currentTime === 0` often paints solid black until primed).
 */
export async function primeVideoFrame(
  video: HTMLVideoElement,
  targetSec = 0
): Promise<void> {
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  // Slightly nudge 0 -> 0.001s when duration allows so WebKit/Chrome actually flushes frame 0
  const effectiveTarget =
    targetSec <= 0.0005 && dur > 0.08 ? Math.min(0.02, dur * 0.25) : Math.max(0, targetSec);

  if (video.readyState < 2) {
    // Kick decode with a brief muted play+pause (helps iOS Safari when preload is throttled)
    try {
      const p = video.play();
      if (p && typeof p.then === "function") {
        await Promise.race([
          p.then(() => {
            video.pause();
          }),
          new Promise<void>((r) => setTimeout(r, 350)),
        ]);
      }
    } catch {
      // Autoplay may be blocked; fall through to seek
    }
  }

  await seekVideoElement(video, effectiveTarget, { forceSeek: video.readyState < 2 || effectiveTarget > 0 });
  if (video.readyState >= 2) {
    await waitForNextVideoFrame(video, 120);
  }
}

export function loadVideoElement(
  src: string,
  options?: { attachToDom?: boolean; primeFrame?: boolean; targetSec?: number }
): Promise<HTMLVideoElement> {
  const attachToDom = options?.attachToDom !== false;
  const primeFrame = options?.primeFrame !== false;
  const targetSec = options?.targetSec ?? 0;

  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    if (!src.startsWith("blob:") && !src.startsWith("data:")) {
      video.crossOrigin = "anonymous";
    }
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.disableRemotePlayback = true;
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");
    video.setAttribute("muted", "true");

    if (attachToDom) {
      attachHiddenVideo(video);
    }

    let settled = false;
    let metadataFallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const hardTimeout = setTimeout(() => {
      if (settled) return;
      if (video.readyState >= 1 && video.videoWidth > 0 && video.videoHeight > 0) {
        void finalizeReady();
        return;
      }
      settled = true;
      cleanup();
      disposeVideoElement(video);
      reject(
        new Error(
          "Video took too long to decode. Try an MP4 (H.264) clip or re-import the file."
        )
      );
    }, 12_000);

    const cleanup = () => {
      clearTimeout(hardTimeout);
      if (metadataFallbackTimer) clearTimeout(metadataFallbackTimer);
      video.removeEventListener("loadeddata", onDataReady);
      video.removeEventListener("canplay", onDataReady);
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("error", onErr);
    };

    const finalizeReady = async () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        disposeVideoElement(video);
        reject(
          new Error(
            "This video codec could not be decoded by your browser (0×0 video track). Try MP4 (H.264)."
          )
        );
        return;
      }
      if (primeFrame) {
        try {
          await primeVideoFrame(video, targetSec);
        } catch {
          // Non-fatal; video still has metadata & dimensions
        }
      }
      resolve(video);
    };

    const onDataReady = () => {
      void finalizeReady();
    };

    const onMetadata = () => {
      // iOS Safari often pauses at loadedmetadata (readyState 1) without firing loadeddata.
      // Give loadeddata a short head start, then actively prime decode.
      if (video.readyState >= 2) {
        void finalizeReady();
        return;
      }
      if (metadataFallbackTimer) clearTimeout(metadataFallbackTimer);
      metadataFallbackTimer = setTimeout(() => {
        if (!settled) {
          void finalizeReady();
        }
      }, 350);
    };

    const onErr = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const mediaErr = video.error;
      disposeVideoElement(video);
      const hint =
        mediaErr?.code === 4 || mediaErr?.code === 3
          ? "Unsupported or corrupted video codec. Try an MP4 (H.264) video."
          : "Could not load video file.";
      reject(new Error(hint));
    };

    video.addEventListener("loadeddata", onDataReady, { once: true });
    video.addEventListener("canplay", onDataReady, { once: true });
    video.addEventListener("loadedmetadata", onMetadata, { once: true });
    video.addEventListener("error", onErr, { once: true });
    video.src = src;
    video.load();
  });
}

export function seekVideoElement(
  video: HTMLVideoElement,
  targetSec: number,
  options?: { forceSeek?: boolean }
): Promise<void> {
  return new Promise((resolve) => {
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 60;
    const clamped = Math.max(0, Math.min(Math.max(0, dur - 0.04), targetSec));
    if (
      !options?.forceSeek &&
      Math.abs(video.currentTime - clamped) < 0.012 &&
      video.readyState >= 2 &&
      !video.seeking
    ) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeEventListener("seeked", finish);
      video.removeEventListener("loadeddata", finish);
      resolve();
    };
    // Guard against browsers that stall seeked on the very last frame
    const timer = setTimeout(finish, 600);
    video.addEventListener("seeked", finish, { once: true });
    if (video.readyState < 2) {
      video.addEventListener("loadeddata", finish, { once: true });
    }
    try {
      video.currentTime = clamped;
    } catch {
      finish();
    }
  });
}

export async function loadMediaMapForProject(project: StudioProject): Promise<LoadedMediaMap> {
  const clips = new Map<string, HTMLImageElement | HTMLVideoElement>();
  const clipErrors = new Map<string, string>();
  await Promise.all(
    project.clips.map(async (clip) => {
      if (clip.isPlaceholder || !clip.objectUrl) return;
      try {
        if (clip.kind === "video") {
          const v = await loadVideoElement(clip.objectUrl, {
            attachToDom: true,
            primeFrame: true,
            targetSec: clip.trimStart || 0,
          });
          clips.set(clip.id, v);
        } else {
          const img = await loadImageElement(clip.objectUrl);
          clips.set(clip.id, img);
        }
      } catch (err) {
        clipErrors.set(
          clip.id,
          err instanceof Error ? err.message : "Could not decode media file."
        );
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
          const v = await loadVideoElement(ov.objectUrl, {
            attachToDom: true,
            primeFrame: true,
            targetSec: ov.trimStart || 0,
          });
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

  return { clips, logo, overlays, stickers, clipErrors };
}

export async function createOverlayFromFile(
  file: File,
  startSec = 0
): Promise<StudioOverlay> {
  const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
  const objectUrl = URL.createObjectURL(file);
  try {
    if (isVideo) {
      const video = await loadVideoElement(objectUrl, { primeFrame: false });
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
      const width = video.videoWidth || 720;
      const height = video.videoHeight || 1280;
      disposeVideoElement(video);
      return {
        id: `ov-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "video",
        name: file.name,
        mimeType: file.type || "video/mp4",
        blob: file,
        objectUrl,
        width,
        height,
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
      const video = await loadVideoElement(objectUrl, { primeFrame: false });
      const width = video.videoWidth || 1080;
      const height = video.videoHeight || 1920;
      const sourceDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
      disposeVideoElement(video);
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
        speed: 1,
        speedCurve: "normal",
        reversed: false,
        motion: "static",
        transitionIn: "none",
        transitionDurationSec: 0,
        colorGrade: "natural",
        filterIntensity: 1,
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
      speed: 1,
      speedCurve: "normal",
      reversed: false,
      motion: "static",
      transitionIn: "none",
      transitionDurationSec: 0,
      colorGrade: "natural",
      filterIntensity: 1,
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
    const res = await fetch(DEFAULT_SALON_LOGO_URL, { cache: "default" });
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
