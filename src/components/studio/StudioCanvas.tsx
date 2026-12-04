"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  disposeVideoElement,
  loadImageElement,
  loadVideoElement,
} from "@/lib/studio/mediaLoader";
import {
  enableVideoFrameCache,
  getRequiredVideoSeeks,
  renderReelFrame,
  type LoadedMediaMap,
} from "@/lib/studio/renderer";
import {
  detectFocalPointForElement,
  SAFE_ZONE_GUIDES,
  type FocalPointResult,
} from "@/lib/studio/smartReframe";
import { computeTimeline, getPreviewDimensionsForAspect } from "@/lib/studio/templates";
import type { SafeZoneMode, SelectionTarget, StudioProject } from "@/lib/studio/types";

export interface StudioCanvasHandle {
  captureCurrentFrameBlob: () => Promise<Blob | null>;
  detectFocalForClip: (clipId: string) => Promise<FocalPointResult | null>;
  unlockPlayback: () => void;
}

interface StudioCanvasProps {
  project: StudioProject;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  selection: SelectionTarget;
  safeZoneMode?: SafeZoneMode;
  pickingFocalClipId?: string | null;
  onTimeChange: (sec: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onMoveLayer?: (target: SelectionTarget, x: number, y: number) => void;
  onPickFocalPoint?: (clipId: string, focalX: number, focalY: number) => void;
  onCancelFocalPick?: () => void;
  onFillSlotClick?: (clipId: string) => void;
  onDropFilesOnSlot?: (clipId: string, files: FileList) => void;
}

export const StudioCanvas = forwardRef<StudioCanvasHandle, StudioCanvasProps>(function StudioCanvas(
  {
    project,
    currentTime,
    isPlaying,
    isMuted,
    selection,
    safeZoneMode = "off",
    pickingFocalClipId = null,
    onTimeChange,
    onPlayingChange,
    onMoveLayer,
    onPickFocalPoint,
    onCancelFocalPick,
    onFillSlotClick,
    onDropFilesOnSlot,
  },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRef = useRef<LoadedMediaMap>({
    clips: new Map(),
    logo: null,
    overlays: new Map(),
    stickers: new Map(),
    clipErrors: new Map(),
    loadingClipIds: new Set(),
  });
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const extraAudiosRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastWallRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(currentTime);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const isMutedRef = useRef<boolean>(isMuted);
  const seekWatchRef = useRef<WeakSet<HTMLVideoElement>>(new WeakSet());
  const playBlockedRef = useRef<WeakSet<HTMLVideoElement>>(new WeakSet());
  const lastFallbackSeekMsRef = useRef<WeakMap<HTMLVideoElement, number>>(new WeakMap());
  const drawAtRef = useRef<(t: number) => void>(() => {});
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    moved: boolean;
    startClientX: number;
    startClientY: number;
  } | null>(null);

  const [mediaVersion, setMediaVersion] = useState(0);
  const [retryNonce, setRetryNonce] = useState(0);
  const [snapGuides, setSnapGuides] = useState<{ cx: boolean; cy: boolean }>({ cx: false, cy: false });
  const [isDragOver, setIsDragOver] = useState(false);

  currentTimeRef.current = currentTime;
  isPlayingRef.current = isPlaying;
  isMutedRef.current = isMuted;

  const timeline = useMemo(() => computeTimeline(project), [project]);
  const [canvasW, canvasH] = useMemo(
    () => getPreviewDimensionsForAspect(project.aspectRatio ?? "9:16"),
    [project.aspectRatio]
  );

  const projectRef = useRef(project);
  const timelineRef = useRef(timeline);
  projectRef.current = project;
  timelineRef.current = timeline;

  const unlockActiveVideos = useCallback(() => {
    const seeks = getRequiredVideoSeeks(
      projectRef.current,
      timelineRef.current,
      currentTimeRef.current
    );
    for (const [clipId] of seeks.entries()) {
      const el = clipId.startsWith("overlay:")
        ? mediaRef.current.overlays?.get(clipId.slice(8))
        : mediaRef.current.clips.get(clipId);
      if (el instanceof HTMLVideoElement) {
        playBlockedRef.current.delete(el);
        void el.play().catch(() => {
          playBlockedRef.current.add(el);
        });
      }
    }
  }, []);

  useImperativeHandle(ref, () => ({
    captureCurrentFrameBlob: () =>
      new Promise<Blob | null>((resolve) => {
        const canvas = canvasRef.current;
        if (!canvas) {
          resolve(null);
          return;
        }
        canvas.toBlob((blob) => resolve(blob), "image/png");
      }),
    detectFocalForClip: async (clipId: string) => {
      const el = mediaRef.current.clips.get(clipId);
      if (!el) return null;
      return detectFocalPointForElement(el);
    },
    unlockPlayback: unlockActiveVideos,
  }));

  // Sync loaded visual media (clips, logo, overlays, image stickers)
  const clipSig = useMemo(
    () =>
      project.clips
        .map((c) => `${c.id}:${c.isPlaceholder ? 1 : 0}:${c.objectUrl}:${c.kind}`)
        .join("|"),
    [project.clips]
  );
  const overlaySig = useMemo(
    () => (project.overlays ?? []).map((o) => `${o.id}:${o.objectUrl}:${o.kind}`).join("|"),
    [project.overlays]
  );
  const stickerSig = useMemo(
    () =>
      (project.stickers ?? [])
        .filter((s) => s.kind === "image" && s.objectUrl)
        .map((s) => `${s.id}:${s.objectUrl}`)
        .join("|"),
    [project.stickers]
  );
  const logoUrl = project.logo?.objectUrl ?? "";

  useEffect(() => {
    let cancelled = false;
    const prevClips = mediaRef.current.clips;
    const prevOverlays = mediaRef.current.overlays ?? new Map();
    const prevStickers = mediaRef.current.stickers ?? new Map();
    const clipErrors = mediaRef.current.clipErrors ?? new Map<string, string>();
    const loadingClipIds = mediaRef.current.loadingClipIds ?? new Set<string>();
    mediaRef.current.overlays = prevOverlays;
    mediaRef.current.stickers = prevStickers;
    mediaRef.current.clipErrors = clipErrors;
    mediaRef.current.loadingClipIds = loadingClipIds;

    const activeClipIds = new Set(project.clips.map((c) => c.id));
    for (const key of Array.from(prevClips.keys())) {
      if (!activeClipIds.has(key)) {
        const el = prevClips.get(key);
        if (el instanceof HTMLVideoElement) {
          disposeVideoElement(el);
        }
        prevClips.delete(key);
        clipErrors.delete(key);
        loadingClipIds.delete(key);
      }
    }
    for (const key of Array.from(clipErrors.keys())) {
      if (!activeClipIds.has(key)) clipErrors.delete(key);
    }
    for (const key of Array.from(loadingClipIds.values())) {
      if (!activeClipIds.has(key)) loadingClipIds.delete(key);
    }

    const activeOvIds = new Set((project.overlays ?? []).map((o) => o.id));
    for (const key of Array.from(prevOverlays.keys())) {
      if (!activeOvIds.has(key)) {
        const el = prevOverlays.get(key);
        if (el instanceof HTMLVideoElement) {
          disposeVideoElement(el);
        }
        prevOverlays.delete(key);
      }
    }

    const activeStIds = new Set((project.stickers ?? []).map((s) => s.id));
    for (const key of Array.from(prevStickers.keys())) {
      if (!activeStIds.has(key)) prevStickers.delete(key);
    }

    const attachVideoRedrawHooks = (v: HTMLVideoElement) => {
      const redraw = () => {
        if (!isPlayingRef.current) {
          drawAtRef.current(currentTimeRef.current);
        }
      };
      v.addEventListener("loadeddata", redraw);
      v.addEventListener("canplay", redraw);
      v.addEventListener("seeked", redraw);
    };

    const loadAll = async () => {
      let startedAny = false;
      for (const clip of project.clips) {
        if (clip.isPlaceholder || !clip.objectUrl) continue;
        const existing = prevClips.get(clip.id);
        if (existing && existing.src === clip.objectUrl && !clipErrors.has(clip.id)) continue;
        loadingClipIds.add(clip.id);
        clipErrors.delete(clip.id);
        startedAny = true;
      }
      if (startedAny && !cancelled) {
        setMediaVersion((v) => v + 1);
      }

      await Promise.all([
        ...project.clips.map(async (clip) => {
          if (clip.isPlaceholder || !clip.objectUrl) {
            const stale = prevClips.get(clip.id);
            if (stale) {
              if (stale instanceof HTMLVideoElement) {
                disposeVideoElement(stale);
              }
              prevClips.delete(clip.id);
            }
            clipErrors.delete(clip.id);
            loadingClipIds.delete(clip.id);
            return;
          }
          const existing = prevClips.get(clip.id);
          if (existing && existing.src === clip.objectUrl && !clipErrors.has(clip.id)) {
            loadingClipIds.delete(clip.id);
            return;
          }
          if (existing instanceof HTMLVideoElement) {
            disposeVideoElement(existing);
            prevClips.delete(clip.id);
          }
          try {
            if (clip.kind === "video") {
              const v = await loadVideoElement(clip.objectUrl, {
                attachToDom: true,
                primeFrame: true,
                targetSec: clip.trimStart || 0,
              });
              if (cancelled) {
                disposeVideoElement(v);
                return;
              }
              enableVideoFrameCache(v);
              attachVideoRedrawHooks(v);
              playBlockedRef.current.delete(v);
              prevClips.set(clip.id, v);
              clipErrors.delete(clip.id);
            } else {
              const img = await loadImageElement(clip.objectUrl);
              if (cancelled) return;
              prevClips.set(clip.id, img);
              clipErrors.delete(clip.id);
            }
          } catch (err) {
            if (!cancelled) {
              clipErrors.set(
                clip.id,
                err instanceof Error
                  ? err.message
                  : "Video couldn't be decoded. Try MP4 (H.264)."
              );
            }
          } finally {
            loadingClipIds.delete(clip.id);
            if (!cancelled) setMediaVersion((v) => v + 1);
          }
        }),
        ...(project.overlays ?? []).map(async (ov) => {
          const existing = prevOverlays.get(ov.id);
          if (existing && existing.src === ov.objectUrl) return;
          try {
            if (ov.kind === "video") {
              const v = await loadVideoElement(ov.objectUrl, {
                attachToDom: true,
                primeFrame: true,
                targetSec: ov.trimStart || 0,
              });
              if (cancelled) {
                disposeVideoElement(v);
                return;
              }
              enableVideoFrameCache(v);
              attachVideoRedrawHooks(v);
              prevOverlays.set(ov.id, v);
            } else {
              const img = await loadImageElement(ov.objectUrl);
              if (!cancelled) prevOverlays.set(ov.id, img);
            }
          } catch {
            // Skip unreadable overlay
          }
        }),
        ...(project.stickers ?? []).map(async (st) => {
          if (st.kind !== "image" || !st.objectUrl) return;
          const existing = prevStickers.get(st.id);
          if (existing && existing.src === st.objectUrl) return;
          try {
            const img = await loadImageElement(st.objectUrl);
            if (!cancelled) prevStickers.set(st.id, img);
          } catch {
            // Skip unreadable sticker
          }
        }),
      ]);

      if (!cancelled) setMediaVersion((v) => v + 1);
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipSig, overlaySig, stickerSig, retryNonce]);

  // Separate effect for logo loading so resolving the default salon logo never cancels in-flight video decodes
  useEffect(() => {
    let cancelled = false;
    if (!logoUrl) {
      mediaRef.current.logo = null;
      setMediaVersion((v) => v + 1);
      return;
    }
    void loadImageElement(logoUrl)
      .then((img) => {
        if (!cancelled) {
          mediaRef.current.logo = img;
          setMediaVersion((v) => v + 1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          mediaRef.current.logo = null;
          setMediaVersion((v) => v + 1);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);

  // Dispose hidden video elements on unmount
  useEffect(() => {
    const media = mediaRef.current;
    return () => {
      for (const el of media.clips.values()) {
        if (el instanceof HTMLVideoElement) disposeVideoElement(el);
      }
      media.clips.clear();
      for (const el of (media.overlays ?? new Map()).values()) {
        if (el instanceof HTMLVideoElement) disposeVideoElement(el);
      }
      media.overlays?.clear();
    };
  }, []);

  // Primary music element
  const musicUrl = project.music?.objectUrl ?? "";
  useEffect(() => {
    if (!musicUrl) {
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
        musicAudioRef.current = null;
      }
      return;
    }
    const audio = new Audio(musicUrl);
    audio.preload = "auto";
    audio.loop = true;
    musicAudioRef.current = audio;
    return () => {
      audio.pause();
      audio.src = "";
    };
  }, [musicUrl]);

  // Multi-track extra audio elements (SFX, voiceovers, extra music, extracted audio)
  const audioTracksSig = useMemo(
    () => (project.audioTracks ?? []).map((a) => `${a.id}:${a.objectUrl}`).join("|"),
    [project.audioTracks]
  );

  useEffect(() => {
    const map = extraAudiosRef.current;
    const activeIds = new Set((project.audioTracks ?? []).map((a) => a.id));
    for (const [id, el] of Array.from(map.entries())) {
      if (!activeIds.has(id)) {
        el.pause();
        el.src = "";
        map.delete(id);
      }
    }
    for (const track of project.audioTracks ?? []) {
      const existing = map.get(track.id);
      if (!existing || existing.src !== track.objectUrl) {
        const audio = new Audio(track.objectUrl);
        audio.preload = "auto";
        map.set(track.id, audio);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioTracksSig]);

  // Cleanup all audio elements on unmount
  useEffect(() => {
    const map = extraAudiosRef.current;
    return () => {
      for (const el of map.values()) {
        el.pause();
        el.src = "";
      }
      map.clear();
    };
  }, []);

  // Sync volumes live
  useEffect(() => {
    if (musicAudioRef.current && project.music) {
      musicAudioRef.current.volume = isMuted
        ? 0
        : Math.max(0, Math.min(1, project.music.volume));
    }
  }, [isMuted, project.music]);

  const syncExtraAudioAt = useCallback((tSec: number, playing: boolean) => {
    const tracks = projectRef.current.audioTracks ?? [];
    const muted = isMutedRef.current;
    for (const track of tracks) {
      const el = extraAudiosRef.current.get(track.id);
      if (!el) continue;
      const inRange = tSec >= track.startSec && tSec < track.startSec + track.durationSec;
      if (!playing || !inRange || track.muted || muted) {
        if (!el.paused) el.pause();
        continue;
      }
      const spd = Math.max(0.5, Math.min(2, track.speed || 1));
      const target = (track.trimStart || 0) + (tSec - track.startSec) * spd;
      el.volume = Math.max(0, Math.min(1, track.volume ?? 1));
      if (Math.abs(el.playbackRate - spd) > 0.02) el.playbackRate = spd;
      if (Math.abs(el.currentTime - target) > 0.25) {
        try {
          el.currentTime = Math.max(0, Math.min(Math.max(0, (el.duration || 60) - 0.05), target));
        } catch {
          // Ignore seek race
        }
      }
      if (el.paused) void el.play().catch(() => {});
    }
  }, []);

  const drawAt = useCallback((tSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const proj = projectRef.current;
    const tl = timelineRef.current;
    const seeks = getRequiredVideoSeeks(proj, tl, tSec);
    const playing = isPlayingRef.current;

    const syncVideoEl = (
      el: HTMLVideoElement,
      desiredSec: number | undefined,
      clipSpeed = 1,
      reversed = false,
      curve?: string
    ) => {
      if (desiredSec === undefined) {
        if (!el.paused) el.pause();
        return;
      }
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 60;
      const clamped = Math.max(0, Math.min(Math.max(0, dur - 0.05), desiredSec));
      const drift = Math.abs(el.currentTime - clamped);
      const canPlayNatively =
        playing &&
        !reversed &&
        (!curve || curve === "normal") &&
        !playBlockedRef.current.has(el);

      try {
        if (canPlayNatively) {
          const rate = Math.max(0.25, Math.min(4, clipSpeed));
          if (Math.abs(el.playbackRate - rate) > 0.05) el.playbackRate = rate;
          if (drift > 0.42 && !el.seeking) el.currentTime = clamped;
          if (el.paused && !el.seeking) {
            const p = el.play();
            if (p && typeof p.catch === "function") {
              p.catch(() => {
                // Autoplay policy blocked rAF play(); switch smoothly to seek-stepping
                playBlockedRef.current.add(el);
              });
            }
          }
        } else {
          if (!el.paused) el.pause();
          const nowMs = performance.now();
          const lastSeekMs = lastFallbackSeekMsRef.current.get(el) ?? 0;
          const minIntervalMs = playing ? 75 : 0;
          if (!el.seeking && drift > (playing ? 0.06 : 0.03) && nowMs - lastSeekMs >= minIntervalMs) {
            lastFallbackSeekMsRef.current.set(el, nowMs);
            el.currentTime = clamped;
          }
        }
      } catch {
        // Ignore seek race
      }
      if (el.seeking && !seekWatchRef.current.has(el)) {
        seekWatchRef.current.add(el);
        el.addEventListener(
          "seeked",
          () => {
            seekWatchRef.current.delete(el);
            if (!isPlayingRef.current) drawAtRef.current(currentTimeRef.current);
          },
          { once: true }
        );
      }
    };

    for (const [clipId, el] of mediaRef.current.clips.entries()) {
      if (!(el instanceof HTMLVideoElement)) continue;
      const clipMeta = proj.clips.find((c) => c.id === clipId);
      syncVideoEl(
        el,
        seeks.get(clipId),
        clipMeta?.speed ?? 1,
        Boolean(clipMeta?.reversed),
        clipMeta?.speedCurve
      );
    }

    for (const [ovId, el] of (mediaRef.current.overlays ?? new Map()).entries()) {
      if (!(el instanceof HTMLVideoElement)) continue;
      syncVideoEl(el, seeks.get(`overlay:${ovId}`), 1, false, "normal");
    }

    renderReelFrame(ctx, proj, tl, mediaRef.current, tSec);
  }, []);

  drawAtRef.current = drawAt;

  // Redraw when project, timeline, time, aspect ratio, or media updates
  useEffect(() => {
    drawAt(currentTime);
  }, [project, timeline, currentTime, canvasW, canvasH, mediaVersion, drawAt]);

  // Redraw once fonts finish loading
  useEffect(() => {
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        drawAtRef.current(currentTimeRef.current);
      });
    }
  }, []);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      musicAudioRef.current?.pause();
      syncExtraAudioAt(currentTimeRef.current, false);
      for (const el of mediaRef.current.clips.values()) {
        if (el instanceof HTMLVideoElement && !el.paused) el.pause();
      }
      for (const el of (mediaRef.current.overlays ?? new Map()).values()) {
        if (el instanceof HTMLVideoElement && !el.paused) el.pause();
      }
      return;
    }

    lastWallRef.current = performance.now();

    if (musicAudioRef.current && projectRef.current.music) {
      const m = projectRef.current.music;
      const mDur = Math.max(0.5, m.duration || 30);
      try {
        musicAudioRef.current.currentTime = (m.startOffset + currentTimeRef.current) % mDur;
        musicAudioRef.current.volume = isMutedRef.current ? 0 : Math.min(1, m.volume);
        void musicAudioRef.current.play().catch(() => {});
      } catch {
        // Autoplay restriction
      }
    }

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastWallRef.current) / 1000);
      lastWallRef.current = now;

      const dur = timelineRef.current.totalDurationSec;
      let nextTime = currentTimeRef.current + dt;
      if (nextTime >= dur) {
        nextTime = 0;
        if (musicAudioRef.current && projectRef.current.music) {
          try {
            musicAudioRef.current.currentTime = projectRef.current.music.startOffset;
          } catch {
            // Ignore
          }
        }
      }
      currentTimeRef.current = nextTime;
      onTimeChange(nextTime);
      syncExtraAudioAt(nextTime, true);
      drawAt(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      musicAudioRef.current?.pause();
      syncExtraAudioAt(currentTimeRef.current, false);
    };
  }, [isPlaying, drawAt, onTimeChange, syncExtraAudioAt]);

  // Direct on-canvas drag for Text / Sticker / Overlay / Brand Card layers
  const isDraggableSelection =
    selection.kind === "text" ||
    selection.kind === "sticker" ||
    selection.kind === "overlay" ||
    selection.kind === "brandCard";

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pickingFocalClipId && onPickFocalPoint) {
      const rect = canvasRef.current.getBoundingClientRect();
      const nx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
      onPickFocalPoint(pickingFocalClipId, Number(nx.toFixed(3)), Number(ny.toFixed(3)));
    }
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = dragStateRef.current;
    if (!st?.active || !canvasRef.current) return;

    if (pickingFocalClipId && onPickFocalPoint) {
      st.moved = true;
      const rect = canvasRef.current.getBoundingClientRect();
      const nx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
      onPickFocalPoint(pickingFocalClipId, Number(nx.toFixed(3)), Number(ny.toFixed(3)));
      return;
    }

    if (!isDraggableSelection || !onMoveLayer) return;
    const dist = Math.hypot(e.clientX - st.startClientX, e.clientY - st.startClientY);
    if (dist > 4) st.moved = true;
    if (!st.moved) return;

    const rect = canvasRef.current.getBoundingClientRect();
    let nx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    let ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    const snapX = Math.abs(nx - 0.5) < 0.025;
    const snapY = Math.abs(ny - 0.5) < 0.025;
    if (snapX) nx = 0.5;
    if (snapY) ny = 0.5;
    setSnapGuides({ cx: snapX, cy: snapY });
    onMoveLayer(selection, Number(nx.toFixed(3)), Number(ny.toFixed(3)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = dragStateRef.current;
    if (st && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasTap = st && !st.moved;
    dragStateRef.current = null;
    setSnapGuides({ cx: false, cy: false });
    if (wasTap && !pickingFocalClipId) {
      // Unlock muted hardware video playback synchronously inside the user tap gesture (iOS Safari)
      if (!isPlaying) {
        unlockActiveVideos();
      }
      onPlayingChange(!isPlaying);
    }
  };

  const pickingFocalClip = useMemo(
    () => (pickingFocalClipId ? project.clips.find((c) => c.id === pickingFocalClipId) ?? null : null),
    [pickingFocalClipId, project.clips]
  );

  const safeZoneSpec = safeZoneMode !== "off" ? SAFE_ZONE_GUIDES[safeZoneMode] : null;

  // Detect if playhead is currently on an empty template placeholder slot or a clip with a decode error
  const activeSegmentInfo = useMemo(() => {
    const seg =
      timeline.segments.find((s) => currentTime >= s.startSec && currentTime < s.endSec) ??
      timeline.segments[timeline.segments.length - 1];
    if (!seg || seg.kind !== "clip") return { placeholder: null, clipError: null };
    const clip = project.clips[seg.clipIndex];
    if (!clip) return { placeholder: null, clipError: null };
    if (clip.isPlaceholder) {
      return { placeholder: { clip, index: seg.clipIndex }, clipError: null };
    }
    const errMsg = mediaRef.current.clipErrors?.get(clip.id) ?? null;
    return {
      placeholder: null,
      clipError: errMsg ? { clip, message: errMsg } : null,
    };
    // mediaVersion ensures we recompute when decode errors resolve or occur
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeline.segments, currentTime, project.clips, mediaVersion]);

  const activePlaceholder = activeSegmentInfo.placeholder;
  const activeClipError = activeSegmentInfo.clipError;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden p-1.5 sm:p-3"
      onDragOver={(e) => {
        if (!activePlaceholder || !onDropFilesOnSlot) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        setIsDragOver(false);
        if (!activePlaceholder || !onDropFilesOnSlot) return;
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFilesOnSlot(activePlaceholder.clip.id, e.dataTransfer.files);
        }
      }}
    >
      <div
        className={`relative flex items-center justify-center overflow-hidden rounded-2xl border-2 bg-[#0f172a] shadow-[0_18px_42px_rgba(99,102,241,0.18),0_4px_14px_rgba(236,72,153,0.10)] transition-colors ${
          isDragOver ? "border-[#ec4899] ring-4 ring-[#ec4899]/30" : "border-[#ffffff]"
        }`}
        style={{
          aspectRatio: `${canvasW} / ${canvasH}`,
          maxHeight: "100%",
          maxWidth: "100%",
          height: canvasH >= canvasW ? "100%" : "auto",
          width: canvasW > canvasH ? "100%" : "auto",
        }}
      >
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block h-full w-full touch-none ${
            pickingFocalClipId
              ? "cursor-crosshair"
              : isDraggableSelection
                ? "cursor-move"
                : "cursor-pointer"
          }`}
        />

        {/* Preview-only Social Safe-Zone Guides (never rendered into exported video) */}
        {safeZoneSpec && (
          <div
            className="pointer-events-none absolute inset-0 z-10"
            data-safe-zone={safeZoneMode}
          >
            {safeZoneSpec.topPct > 0 && (
              <div
                className="absolute inset-x-0 top-0 border-b border-dashed border-[#fbbf24]/85 bg-[#0f172a]/35"
                style={{ height: `${safeZoneSpec.topPct}%` }}
              />
            )}
            {safeZoneSpec.bottomPct > 0 && (
              <div
                className="absolute inset-x-0 bottom-0 border-t border-dashed border-[#fbbf24]/85 bg-[#0f172a]/35"
                style={{ height: `${safeZoneSpec.bottomPct}%` }}
              />
            )}
            {safeZoneSpec.rightPct > 0 && (
              <div
                className="absolute right-0 border-l border-dashed border-[#fbbf24]/85 bg-[#0f172a]/25"
                style={{
                  top: `${safeZoneSpec.topPct}%`,
                  bottom: `${safeZoneSpec.bottomPct}%`,
                  width: `${safeZoneSpec.rightPct}%`,
                }}
              />
            )}
            {safeZoneSpec.leftPct > 0 && (
              <div
                className="absolute left-0 border-r border-dashed border-[#fbbf24]/85 bg-[#0f172a]/25"
                style={{
                  top: `${safeZoneSpec.topPct}%`,
                  bottom: `${safeZoneSpec.bottomPct}%`,
                  width: `${safeZoneSpec.leftPct}%`,
                }}
              />
            )}
            <div className="absolute left-1.5 top-1.5 rounded bg-[#0f172a]/80 px-1.5 py-0.5 text-[9px] font-semibold text-[#fde68a] backdrop-blur-sm">
              {safeZoneSpec.shortLabel} Safe Zone
            </div>
          </div>
        )}

        {/* Focal Point Picker Crosshair */}
        {pickingFocalClip && (
          <>
            <div
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${(pickingFocalClip.focalX ?? 0.5) * 100}%`,
                top: `${(pickingFocalClip.focalY ?? 0.5) * 100}%`,
              }}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#ffffff] bg-[#ec4899]/35 shadow-[0_0_0_2px_rgba(15,23,42,0.55)]">
                <div className="h-2 w-2 rounded-full bg-[#ffffff]" />
              </div>
            </div>
            <div className="absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#fbcfe8] bg-[#ffffff]/95 px-3 py-1 text-[10px] font-semibold text-[#9d174d] shadow-md backdrop-blur-sm whitespace-nowrap">
              <span>Tap subject to set focus</span>
              {onCancelFocalPick && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCancelFocalPick();
                  }}
                  className="rounded-full bg-[#ec4899] px-2 py-0.5 text-[9px] font-bold text-[#ffffff]"
                >
                  Done
                </button>
              )}
            </div>
          </>
        )}

        {/* Center snap guides while dragging text/sticker/overlay */}
        {snapGuides.cx && (
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[#ec4899]" />
        )}
        {snapGuides.cy && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[#ec4899]" />
        )}

        {/* Drag hint when a layer is selected */}
        {isDraggableSelection && !pickingFocalClip && (
          <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#ffffff]/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#6d28d9] backdrop-blur-sm border border-[#ddd6fe] shadow-sm whitespace-nowrap">
            Drag on video to reposition
          </div>
        )}

        {/* Interactive pill to fill the active empty template slot */}
        {activePlaceholder && !isDraggableSelection && !pickingFocalClip && onFillSlotClick && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFillSlotClick(activePlaceholder.clip.id);
            }}
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#6366f1] via-[#8b5cf6] to-[#ec4899] px-3.5 py-1.5 text-[11px] font-semibold text-[#ffffff] shadow-[0_6px_18px_rgba(124,58,237,0.45)] hover:brightness-110 active:scale-95 transition whitespace-nowrap max-w-[92%] truncate"
          >
            <span className="text-[13px] leading-none">+</span>
            <span className="truncate">
              Add to Slot {activePlaceholder.index + 1}: {activePlaceholder.clip.slotLabel || activePlaceholder.clip.name}
            </span>
          </button>
        )}

        {/* Interactive retry pill when a video clip failed to decode */}
        {activeClipError && (
          <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#fca5a5] bg-[#1e1b2e]/95 px-3 py-1.5 text-[10px] font-semibold text-[#fecaca] shadow-lg backdrop-blur-sm whitespace-nowrap max-w-[94%]">
            <span className="truncate">Decode error</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                mediaRef.current.clipErrors?.delete(activeClipError.clip.id);
                setRetryNonce((n) => n + 1);
              }}
              className="shrink-0 rounded-full bg-[#ef4444] px-2.5 py-0.5 text-[10px] font-bold text-[#ffffff] hover:bg-[#dc2626] transition"
            >
              Retry
            </button>
          </div>
        )}

        {/* Subtle center play badge when paused and empty/idle */}
        {!isPlaying && !isDraggableSelection && !activePlaceholder && !pickingFocalClip && !activeClipError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#ffffff]/80 bg-gradient-to-br from-[#6366f1] via-[#8b5cf6] to-[#ec4899] text-[#ffffff] backdrop-blur-md shadow-[0_8px_24px_rgba(124,58,237,0.45)]">
              <svg className="h-5 w-5 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5.14v14l11-7-11-7z" />
              </svg>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
