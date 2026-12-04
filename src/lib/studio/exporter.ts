import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny";
import { buildMixedAudioBuffer } from "./audio";
import {
  cleanupLoadedMediaMap,
  loadMediaMapForProject,
  seekVideoElement,
} from "./mediaLoader";
import { enableVideoFrameCache, getRequiredVideoSeeks, renderReelFrame } from "./renderer";
import { computeTimeline, getDimensionsForAspect } from "./templates";
import type {
  AspectRatio,
  ExportProgress,
  ExportQuality,
  ExportResolution,
  ExportResult,
  StudioProject,
} from "./types";

export type ExportCapabilities = {
  webCodecsMp4: boolean;
  webCodecsAac: boolean;
  webCodecsOpus: boolean;
  mediaRecorderMp4: boolean;
  mediaRecorderWebm: boolean;
  preferredEngine: "webcodecs-mp4" | "mediarecorder-mp4" | "mediarecorder-webm" | "unsupported";
  summary: string;
};

const RECORDER_MP4_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4;codecs=avc1",
  "video/mp4",
];

const RECORDER_WEBM_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

function pickRecorderMime(candidates: string[]): string | null {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return null;
  }
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser-specific errors
    }
  }
  return null;
}

export async function detectExportCapabilities(
  resolution: ExportResolution = "1080p",
  aspectRatio: AspectRatio = "9:16",
  fps = 30
): Promise<ExportCapabilities> {
  const [width, height] = getDimensionsForAspect(aspectRatio, resolution);
  let webCodecsMp4 = false;
  let webCodecsAac = false;
  let webCodecsOpus = false;

  if (typeof window !== "undefined" && typeof VideoEncoder !== "undefined") {
    try {
      webCodecsMp4 = await canEncodeVideo("avc", {
        width,
        height,
        frameRate: fps,
        quality: new Quality("high"),
      });
    } catch {
      webCodecsMp4 = false;
    }

    if (typeof AudioEncoder !== "undefined") {
      try {
        webCodecsAac = await canEncodeAudio("aac", {
          numberOfChannels: 2,
          sampleRate: 48000,
          quality: new Quality({ bitrate: 192_000 }),
        });
      } catch {
        webCodecsAac = false;
      }
      try {
        webCodecsOpus = await canEncodeAudio("opus", {
          numberOfChannels: 2,
          sampleRate: 48000,
          quality: new Quality({ bitrate: 160_000 }),
        });
      } catch {
        webCodecsOpus = false;
      }
    }
  }

  const mediaRecorderMp4 = Boolean(pickRecorderMime(RECORDER_MP4_CANDIDATES));
  const mediaRecorderWebm = Boolean(pickRecorderMime(RECORDER_WEBM_CANDIDATES));

  if (webCodecsMp4) {
    return {
      webCodecsMp4,
      webCodecsAac,
      webCodecsOpus,
      mediaRecorderMp4,
      mediaRecorderWebm,
      preferredEngine: "webcodecs-mp4",
      summary: webCodecsAac
        ? "Hardware H.264 + AAC MP4 export ready on this device (30 fps)."
        : webCodecsOpus
        ? "Hardware H.264 MP4 export ready on this device (30 fps)."
        : "Hardware H.264 MP4 export ready (silent mode — add audio in Instagram).",
    };
  }
  if (mediaRecorderMp4) {
    return {
      webCodecsMp4,
      webCodecsAac,
      webCodecsOpus,
      mediaRecorderMp4,
      mediaRecorderWebm,
      preferredEngine: "mediarecorder-mp4",
      summary: "Native browser MP4 export ready (real-time recording mode).",
    };
  }
  if (mediaRecorderWebm) {
    return {
      webCodecsMp4,
      webCodecsAac,
      webCodecsOpus,
      mediaRecorderMp4,
      mediaRecorderWebm,
      preferredEngine: "mediarecorder-webm",
      summary: "This browser supports WebM export. Use Chrome or Safari 26+ for direct MP4.",
    };
  }
  return {
    webCodecsMp4,
    webCodecsAac,
    webCodecsOpus,
    mediaRecorderMp4,
    mediaRecorderWebm,
    preferredEngine: "unsupported",
    summary: "Video export is not supported in this browser. Please open in Chrome or Safari.",
  };
}

function sanitizeFilename(name: string, ext: "mp4" | "webm"): string {
  const slug = (name || "be-beauty-bar-reel")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug || "be-beauty-bar-reel"}.${ext}`;
}

async function waitForFonts(): Promise<void> {
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch {
      // Continue with fallback fonts
    }
  }
}

/**
 * Exports the StudioProject directly on-device as a vertical 1080×1920 (or 720×1280) MP4.
 * Uses hardware-accelerated WebCodecs + Mediabunny (H.264/AAC), with automatic MediaRecorder fallback.
 */
export async function exportReelVideo(params: {
  project: StudioProject;
  resolution?: ExportResolution;
  quality?: ExportQuality;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportResult> {
  const {
    project,
    resolution = "1080p",
    quality = "high",
    onProgress,
    signal,
  } = params;
  const aspectRatio = project.aspectRatio ?? "9:16";
  const [width, height] = getDimensionsForAspect(aspectRatio, resolution);
  const timeline = computeTimeline(project);
  const fps = timeline.fps;
  const totalFrames = Math.max(1, Math.round(timeline.totalDurationSec * fps));

  const checkAborted = () => {
    if (signal?.aborted) {
      throw new DOMException("Export cancelled", "AbortError");
    }
  };

  onProgress?.({
    stage: "preparing",
    percent: 2,
    message: "Preparing media, layers & fonts…",
  });

  await waitForFonts();
  checkAborted();

  const media = await loadMediaMapForProject(project);
  try {
    checkAborted();

    if (media.clipErrors && media.clipErrors.size > 0) {
      const firstErr = Array.from(media.clipErrors.values())[0];
      throw new Error(
        `Export stopped because a video clip could not be decoded: ${firstErr}`
      );
    }

    // Pre-mix audio if music, SFX/voiceover tracks, or clip audio is configured
    let mixedAudio: AudioBuffer | null = null;
    const wantsAudio = Boolean(
      project.music ||
        (project.audioTracks && project.audioTracks.some((t) => !t.muted && t.volume > 0.01)) ||
        (project.keepClipAudio &&
          project.clips.some((c) => !c.isPlaceholder && c.kind === "video" && !c.muted))
    );
    if (wantsAudio) {
      onProgress?.({
        stage: "audio",
        percent: 6,
        message: "Mixing audio tracks, SFX & fades…",
      });
      mixedAudio = await buildMixedAudioBuffer(project, timeline).catch(() => null);
      checkAborted();
    }

    const caps = await detectExportCapabilities(resolution, aspectRatio, fps);
    checkAborted();

    const webCodecsAudioCodec: "aac" | "opus" | null = caps.webCodecsAac
      ? "aac"
      : caps.webCodecsOpus
      ? "opus"
      : null;

    const bitrateScale = quality === "ultra" ? 1.5 : quality === "standard" ? 0.65 : 1;

    if (caps.webCodecsMp4) {
      try {
        return await exportViaWebCodecs({
          project,
          timeline,
          media,
          mixedAudio: webCodecsAudioCodec ? mixedAudio : null,
          audioCodec: webCodecsAudioCodec,
          audioDroppedBecauseNoEncoder: Boolean(mixedAudio && !webCodecsAudioCodec),
          width,
          height,
          fps,
          bitrateScale,
          totalFrames,
          onProgress,
          signal,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") throw err;
        if (caps.mediaRecorderMp4 || caps.mediaRecorderWebm) {
          return await exportViaMediaRecorder({
            project,
            timeline,
            media,
            mixedAudio,
            width,
            height,
            fps,
            onProgress,
            signal,
          });
        }
        throw err;
      }
    }

    if (caps.mediaRecorderMp4 || caps.mediaRecorderWebm) {
      return await exportViaMediaRecorder({
        project,
        timeline,
        media,
        mixedAudio,
        width,
        height,
        fps,
        onProgress,
        signal,
      });
    }

    throw new Error(
      "Your browser cannot encode MP4 video locally. Please try Safari 26+ on iPhone or Google Chrome."
    );
  } finally {
    cleanupLoadedMediaMap(media);
  }
}

async function exportViaWebCodecs(args: {
  project: StudioProject;
  timeline: ReturnType<typeof computeTimeline>;
  media: Awaited<ReturnType<typeof loadMediaMapForProject>>;
  mixedAudio: AudioBuffer | null;
  audioCodec: "aac" | "opus" | null;
  audioDroppedBecauseNoEncoder: boolean;
  width: number;
  height: number;
  fps: number;
  bitrateScale: number;
  totalFrames: number;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportResult> {
  const {
    project,
    timeline,
    media,
    mixedAudio,
    audioCodec,
    audioDroppedBecauseNoEncoder,
    width,
    height,
    fps,
    bitrateScale,
    totalFrames,
    onProgress,
    signal,
  } = args;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not initialize 2D rendering canvas.");

  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });

  const baseBitrate = Math.max(width, height) >= 1350 ? 9_000_000 : 5_000_000;
  const bitrate = Math.round(baseBitrate * bitrateScale * (fps >= 50 ? 1.35 : 1));
  const videoSource = new CanvasSource(canvas, {
    codec: "avc",
    quality: new Quality({ bitrate }),
    keyFrameInterval: 2,
  });
  output.addVideoTrack(videoSource, { frameRate: fps });

  let audioSource: AudioBufferSource | null = null;
  if (mixedAudio && audioCodec) {
    audioSource = new AudioBufferSource({
      codec: audioCodec,
      quality: new Quality({ bitrate: audioCodec === "aac" ? 192_000 : 160_000 }),
    });
    output.addAudioTrack(audioSource);
  }

  output.setMetadataTags({
    title: project.name || "Be Beauty Bar Reel",
    artist: project.branding.brandName || "Be Beauty Bar",
  });

  await output.start();

  const frameDur = 1 / fps;
  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal?.aborted) {
        await output.cancel().catch(() => {});
        throw new DOMException("Export cancelled", "AbortError");
      }

      const timestamp = frame * frameDur;
      const seeks = getRequiredVideoSeeks(project, timeline, timestamp);
      if (seeks.size > 0) {
        await Promise.all(
          Array.from(seeks.entries()).map(async ([clipId, sec]) => {
            const el = clipId.startsWith("overlay:")
              ? media.overlays?.get(clipId.slice(8))
              : media.clips.get(clipId);
            if (el instanceof HTMLVideoElement) {
              await seekVideoElement(el, sec);
            }
          })
        );
      }

      renderReelFrame(ctx, project, timeline, media, timestamp);
      // Explicit timestamp + duration ensures iOS Safari & Chrome produce valid MP4 timing
      await videoSource.add(timestamp, frameDur, { keyFrame: frame % (fps * 2) === 0 });

      if (frame % 4 === 0 || frame === totalFrames - 1) {
        const pct = Math.min(88, Math.round(10 + ((frame + 1) / totalFrames) * 78));
        onProgress?.({
          stage: "rendering",
          percent: pct,
          frame: frame + 1,
          totalFrames,
          message: `Rendering frame ${frame + 1} of ${totalFrames} (${width}×${height})…`,
        });
        // Yield briefly so mobile UI stays responsive
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (audioSource && mixedAudio) {
      onProgress?.({
        stage: "audio",
        percent: 91,
        message: "Encoding AAC soundtrack…",
      });
      await audioSource.add(mixedAudio);
    }

    onProgress?.({
      stage: "finalizing",
      percent: 96,
      message: "Finalising Instagram-ready MP4…",
    });
    await output.finalize();
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  }

  const buffer = target.buffer;
  if (!buffer || buffer.byteLength === 0) {
    throw new Error("MP4 encoding finished with empty output.");
  }

  const blob = new Blob([buffer], { type: "video/mp4" });
  onProgress?.({
    stage: "done",
    percent: 100,
    message: "Your 1080×1920 MP4 Reel is ready.",
  });

  return {
    blob,
    mimeType: "video/mp4",
    fileExtension: "mp4",
    filename: sanitizeFilename(project.name, "mp4"),
    width,
    height,
    durationSec: timeline.totalDurationSec,
    engine: "webcodecs-mp4",
    audioIncluded: Boolean(audioSource && mixedAudio),
    warning: audioDroppedBecauseNoEncoder
      ? "This browser does not support in-browser audio encoding, so the MP4 was exported without audio. You can attach trending music directly in Instagram or export using Chrome/Safari 26+."
      : undefined,
  };
}

/**
 * Fallback real-time exporter for browsers without WebCodecs VideoEncoder (e.g. older iOS 16–18 Safari).
 * Captures the canvas at full resolution + WebAudio stream into native MP4 (Safari) or WebM.
 */
async function exportViaMediaRecorder(args: {
  project: StudioProject;
  timeline: ReturnType<typeof computeTimeline>;
  media: Awaited<ReturnType<typeof loadMediaMapForProject>>;
  mixedAudio: AudioBuffer | null;
  width: number;
  height: number;
  fps: number;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}): Promise<ExportResult> {
  const { project, timeline, media, mixedAudio, width, height, fps, onProgress, signal } = args;

  const mp4Mime = pickRecorderMime(RECORDER_MP4_CANDIDATES);
  const webmMime = pickRecorderMime(RECORDER_WEBM_CANDIDATES);
  const chosenMime = mp4Mime || webmMime;
  if (!chosenMime) {
    throw new Error("MediaRecorder is not supported in this browser.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not initialize rendering canvas.");

  const canvasStream = canvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  let audioSourceNode: AudioBufferSourceNode | null = null;
  let audioAttached = false;

  if (mixedAudio) {
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        audioCtx = new Ctor();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => {});
        }
        const dest = audioCtx.createMediaStreamDestination();
        audioSourceNode = audioCtx.createBufferSource();
        audioSourceNode.buffer = mixedAudio;
        audioSourceNode.connect(dest);
        for (const t of dest.stream.getAudioTracks()) {
          tracks.push(t);
        }
        audioAttached = dest.stream.getAudioTracks().length > 0;
      }
    } catch {
      audioAttached = false;
    }
  }

  const combinedStream = new MediaStream(tracks);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosenMime,
    videoBitsPerSecond: width >= 1080 ? 8_000_000 : 4_500_000,
  });

  const finishedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => reject(new Error("Browser video recording failed."));
    recorder.onstop = () => {
      const realType = recorder.mimeType || chosenMime;
      resolve(new Blob(chunks, { type: realType }));
    };
  });

  // Enable frame snapshot caching so real-time MediaRecorder never flashes black mid-seek
  for (const el of media.clips.values()) {
    if (el instanceof HTMLVideoElement) enableVideoFrameCache(el);
  }
  for (const el of (media.overlays ?? new Map()).values()) {
    if (el instanceof HTMLVideoElement) enableVideoFrameCache(el);
  }

  // Render first frame before recording starts
  renderReelFrame(ctx, project, timeline, media, 0);
  recorder.start(250);
  audioSourceNode?.start(0);

  const totalSec = timeline.totalDurationSec;
  const startWall = performance.now();

  try {
    await new Promise<void>((resolve, reject) => {
      let busy = false;
      const step = async () => {
        if (signal?.aborted) {
          reject(new DOMException("Export cancelled", "AbortError"));
          return;
        }
        if (busy) {
          requestAnimationFrame(step);
          return;
        }
        busy = true;
        try {
          const elapsedSec = (performance.now() - startWall) / 1000;
          if (elapsedSec >= totalSec) {
            renderReelFrame(ctx, project, timeline, media, totalSec);
            resolve();
            return;
          }

          const seeks = getRequiredVideoSeeks(project, timeline, elapsedSec);
          const pendingSeeks: Promise<void>[] = [];
          for (const [clipId, sec] of seeks.entries()) {
            const isOverlay = clipId.startsWith("overlay:");
            const el = isOverlay
              ? media.overlays?.get(clipId.slice(8))
              : media.clips.get(clipId);
            const clipMeta = isOverlay
              ? null
              : project.clips.find((c) => c.id === clipId) ?? null;
            if (el instanceof HTMLVideoElement) {
              const canPlayNatively =
                !clipMeta?.reversed && (!clipMeta?.speedCurve || clipMeta.speedCurve === "normal");
              if (canPlayNatively) {
                const rate = Math.max(0.25, Math.min(4, clipMeta?.speed ?? 1));
                if (Math.abs(el.playbackRate - rate) > 0.05) el.playbackRate = rate;
                if (Math.abs(el.currentTime - sec) > 0.35 && !el.seeking) {
                  pendingSeeks.push(seekVideoElement(el, sec));
                }
                if (el.paused && !el.seeking) {
                  void el.play().catch(() => {});
                }
              } else {
                if (!el.paused) el.pause();
                if (Math.abs(el.currentTime - sec) > 0.06 && !el.seeking) {
                  pendingSeeks.push(seekVideoElement(el, sec));
                }
              }
            }
          }
          if (pendingSeeks.length > 0) {
            await Promise.race([
              Promise.all(pendingSeeks),
              new Promise<void>((r) => setTimeout(r, 120)),
            ]);
          }

          renderReelFrame(ctx, project, timeline, media, elapsedSec);
          const pct = Math.min(94, Math.round(10 + (elapsedSec / totalSec) * 84));
          onProgress?.({
            stage: "rendering",
            percent: pct,
            message: `Recording Reel in real time (${elapsedSec.toFixed(1)}s / ${totalSec.toFixed(0)}s)…`,
          });

          requestAnimationFrame(step);
        } finally {
          busy = false;
        }
      };
      requestAnimationFrame(step);
    });
  } finally {
    for (const el of media.clips.values()) {
      if (el instanceof HTMLVideoElement && !el.paused) el.pause();
    }
    for (const el of (media.overlays ?? new Map()).values()) {
      if (el instanceof HTMLVideoElement && !el.paused) el.pause();
    }
    try {
      audioSourceNode?.stop();
    } catch {
      // Ignore
    }
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    for (const track of tracks) track.stop();
    await audioCtx?.close().catch(() => {});
  }

  onProgress?.({
    stage: "finalizing",
    percent: 97,
    message: "Finalising video file…",
  });

  const blob = await finishedPromise;
  const isMp4 = (blob.type || chosenMime).includes("mp4");
  const ext: "mp4" | "webm" = isMp4 ? "mp4" : "webm";

  onProgress?.({
    stage: "done",
    percent: 100,
    message: isMp4 ? "Your MP4 Reel is ready." : "Your WebM Reel is ready.",
  });

  return {
    blob,
    mimeType: blob.type || chosenMime,
    fileExtension: ext,
    filename: sanitizeFilename(project.name, ext),
    width,
    height,
    durationSec: totalSec,
    engine: isMp4 ? "mediarecorder-mp4" : "mediarecorder-webm",
    audioIncluded: audioAttached,
    warning: isMp4
      ? "Exported using native browser MP4 recording mode."
      : "This browser only supports WebM recording. For direct MP4 export for Instagram, open Studio in Chrome or Safari 26+.",
  };
}
