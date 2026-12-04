"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { computeTimeline } from "@/lib/studio/templates";
import type { StudioProject } from "@/lib/studio/types";

interface StudioPreviewProps {
  project: StudioProject;
  compact?: boolean;
  mini?: boolean;
}

const PREVIEW_W = 540;
const PREVIEW_H = 960;

function formatTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function StudioPreview({ project, compact = false, mini = false }: StudioPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRef = useRef<LoadedMediaMap>({ clips: new Map(), logo: null });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameWallRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const isPlayingRef = useRef(false);
  const seekWatchRef = useRef<WeakSet<HTMLVideoElement>>(new WeakSet());
  const drawAtRef = useRef<(t: number) => void>(() => {});

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaVersion, setMediaVersion] = useState(0);

  isPlayingRef.current = isPlaying;

  const timeline = useMemo(() => computeTimeline(project), [project]);
  const totalSec = timeline.totalDurationSec;

  // Keep latest project/timeline accessible inside rAF loop without restarting playback
  const projectRef = useRef(project);
  const timelineRef = useRef(timeline);
  projectRef.current = project;
  timelineRef.current = timeline;

  // Clamp currentTime if duration shrinks
  useEffect(() => {
    if (currentTimeRef.current > totalSec) {
      currentTimeRef.current = 0;
      setCurrentTime(0);
    }
  }, [totalSec]);

  // Synchronise loaded media elements with project clips & logo
  const clipSignature = useMemo(
    () => project.clips.map((c) => `${c.id}:${c.objectUrl}:${c.kind}`).join("|"),
    [project.clips]
  );
  const logoUrl = project.logo?.objectUrl ?? "";

  useEffect(() => {
    let cancelled = false;
    const prevClips = mediaRef.current.clips;
    const clipErrors = mediaRef.current.clipErrors ?? new Map<string, string>();
    const loadingClipIds = mediaRef.current.loadingClipIds ?? new Set<string>();
    mediaRef.current.clipErrors = clipErrors;
    mediaRef.current.loadingClipIds = loadingClipIds;
    const activeIds = new Set(project.clips.map((c) => c.id));

    // Remove deleted clips from cache
    for (const key of Array.from(prevClips.keys())) {
      if (!activeIds.has(key)) {
        const el = prevClips.get(key);
        if (el instanceof HTMLVideoElement) {
          disposeVideoElement(el);
        }
        prevClips.delete(key);
        clipErrors.delete(key);
        loadingClipIds.delete(key);
      }
    }

    const loadAll = async () => {
      await Promise.all(
        project.clips.map(async (clip) => {
          if (clip.isPlaceholder || !clip.objectUrl) return;
          const existing = prevClips.get(clip.id);
          if (existing && existing.src === clip.objectUrl) return;
          loadingClipIds.add(clip.id);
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
              prevClips.set(clip.id, v);
              clipErrors.delete(clip.id);
            } else {
              const img = await loadImageElement(clip.objectUrl);
              if (!cancelled) {
                prevClips.set(clip.id, img);
                clipErrors.delete(clip.id);
              }
            }
          } catch (err) {
            if (!cancelled) {
              clipErrors.set(
                clip.id,
                err instanceof Error ? err.message : "Could not decode media file."
              );
            }
          } finally {
            loadingClipIds.delete(clip.id);
            if (!cancelled) setMediaVersion((v) => v + 1);
          }
        })
      );

      if (logoUrl) {
        try {
          const logoImg = await loadImageElement(logoUrl);
          if (!cancelled) mediaRef.current.logo = logoImg;
        } catch {
          if (!cancelled) mediaRef.current.logo = null;
        }
      } else {
        mediaRef.current.logo = null;
      }

      if (!cancelled) {
        setMediaVersion((v) => v + 1);
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipSignature, logoUrl]);

  useEffect(() => {
    const media = mediaRef.current;
    return () => {
      for (const el of media.clips.values()) {
        if (el instanceof HTMLVideoElement) disposeVideoElement(el);
      }
      media.clips.clear();
    };
  }, []);

  // Manage background preview music audio element
  const musicUrl = project.music?.objectUrl ?? "";
  useEffect(() => {
    if (!musicUrl) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      return;
    }
    const audio = new Audio(musicUrl);
    audio.preload = "auto";
    audio.loop = true;
    audioRef.current = audio;
    return () => {
      audio.pause();
      audio.src = "";
    };
  }, [musicUrl]);

  // Keep music volume / mute synced
  useEffect(() => {
    if (audioRef.current && project.music) {
      audioRef.current.volume = isMuted ? 0 : Math.max(0, Math.min(1, project.music.volume));
    }
  }, [isMuted, project.music]);

  const drawAt = useCallback((tSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const proj = projectRef.current;
    const tl = timelineRef.current;
    const seeks = getRequiredVideoSeeks(proj, tl, tSec);
    const playing = isPlayingRef.current;

    for (const [clipId, el] of mediaRef.current.clips.entries()) {
      if (!(el instanceof HTMLVideoElement)) continue;
      const desiredSec = seeks.get(clipId);
      if (desiredSec === undefined) {
        if (!el.paused) el.pause();
        continue;
      }
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 60;
      const clamped = Math.max(0, Math.min(Math.max(0, dur - 0.05), desiredSec));
      const drift = Math.abs(el.currentTime - clamped);
      try {
        if (playing) {
          // Let the browser decode continuously instead of seeking every few frames.
          if (drift > 0.4) el.currentTime = clamped;
          if (el.paused && !el.seeking) void el.play().catch(() => {});
        } else {
          if (!el.paused) el.pause();
          if (drift > 0.04) el.currentTime = clamped;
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
    }

    renderReelFrame(ctx, proj, tl, mediaRef.current, tSec);
  }, []);

  drawAtRef.current = drawAt;

  // Re-render current frame whenever any project visual setting or loaded media updates
  useEffect(() => {
    drawAt(currentTimeRef.current);
  }, [project, timeline, mediaVersion, drawAt]);

  // Also redraw once fonts finish loading so serif/sans match export immediately
  useEffect(() => {
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        drawAt(currentTimeRef.current);
      });
    }
  }, [drawAt]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      audioRef.current?.pause();
      for (const el of mediaRef.current.clips.values()) {
        if (el instanceof HTMLVideoElement && !el.paused) el.pause();
      }
      return;
    }

    lastFrameWallRef.current = performance.now();

    // Sync audio playback with current timeline time
    if (audioRef.current && projectRef.current.music) {
      const music = projectRef.current.music;
      const musicDur = Math.max(0.5, music.duration || 30);
      const targetAudioTime = (music.startOffset + currentTimeRef.current) % musicDur;
      try {
        audioRef.current.currentTime = targetAudioTime;
        audioRef.current.volume = isMuted ? 0 : music.volume;
        void audioRef.current.play().catch(() => {});
      } catch {
        // Autoplay restriction handled silently
      }
    }

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameWallRef.current) / 1000);
      lastFrameWallRef.current = now;

      const dur = timelineRef.current.totalDurationSec;
      let nextTime = currentTimeRef.current + dt;
      if (nextTime >= dur) {
        nextTime = 0;
        if (audioRef.current && projectRef.current.music) {
          try {
            audioRef.current.currentTime = projectRef.current.music.startOffset;
          } catch {
            // Ignore
          }
        }
      }

      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);
      drawAt(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      audioRef.current?.pause();
    };
  }, [isPlaying, isMuted, drawAt]);

  const handleTogglePlay = () => {
    setIsPlaying((prev) => !prev);
  };

  const handleScrub = (val: number) => {
    currentTimeRef.current = val;
    setCurrentTime(val);
    if (audioRef.current && project.music) {
      const musicDur = Math.max(0.5, project.music.duration || 30);
      try {
        audioRef.current.currentTime = (project.music.startOffset + val) % musicDur;
      } catch {
        // Ignore
      }
    }
    drawAt(val);
  };

  const handleRestart = () => {
    handleScrub(0);
    setIsPlaying(true);
  };

  if (mini) {
    return (
      <div className="flex items-stretch gap-3">
        <div
          className="relative aspect-[9/16] w-[92px] shrink-0 cursor-pointer select-none overflow-hidden rounded-xl border border-slate-200 bg-[#0b090c] shadow-lg"
          onClick={handleTogglePlay}
          role="button"
          tabIndex={0}
          aria-label={isPlaying ? "Pause Reel preview" : "Play Reel preview"}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              handleTogglePlay();
            }
          }}
        >
          <canvas
            ref={canvasRef}
            width={PREVIEW_W}
            height={PREVIEW_H}
            className="block h-full w-full object-contain"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6c88a] text-[#120d14] touch-manipulation"
              title={isPlaying ? "Pause" : "Play"}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? (
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                </svg>
              ) : (
                <svg className="h-4 w-4 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5.14v14l11-7-11-7z" />
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-300 text-charcoal/80 touch-manipulation"
              title="Replay from start"
              aria-label="Replay from start"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
            {project.music && (
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-300 text-charcoal/80 touch-manipulation"
                title={isMuted ? "Unmute music" : "Mute music"}
                aria-label={isMuted ? "Unmute music" : "Mute music"}
              >
                {isMuted ? (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                  </svg>
                ) : (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  </svg>
                )}
              </button>
            )}
          </div>
          <input
            type="range"
            min={0}
            max={totalSec}
            step={0.05}
            value={Math.min(totalSec, currentTime)}
            onChange={(e) => handleScrub(parseFloat(e.target.value))}
            aria-label="Timeline position"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-400/40 accent-[#d4af68]"
          />
          <div className="font-mono text-[11px] text-charcoal/70">
            <span className="text-charcoal">{formatTime(currentTime)}</span>
            <span className="mx-1 opacity-50">/</span>
            <span>{formatTime(totalSec)}</span>
            <span className="ml-2 font-sans opacity-70">
              {project.clips.length} clip{project.clips.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {/* 9:16 Luxury Phone Stage */}
      <div
        className={`relative w-full ${
          compact ? "max-w-[230px]" : "max-w-[310px] sm:max-w-[330px]"
        } overflow-hidden rounded-[28px] border border-slate-200 bg-[#0b090c] shadow-[0_24px_60px_rgba(0,0,0,0.45)]`}
      >
        <div
          className="relative aspect-[9/16] w-full cursor-pointer select-none"
          onClick={handleTogglePlay}
          role="button"
          tabIndex={0}
          aria-label={isPlaying ? "Pause Reel preview" : "Play Reel preview"}
          onKeyDown={(e) => {
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              handleTogglePlay();
            }
          }}
        >
          <canvas
            ref={canvasRef}
            width={PREVIEW_W}
            height={PREVIEW_H}
            className="h-full w-full block object-contain"
          />

          {/* Subtle top badge */}
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-[#f5efe6]/90 backdrop-blur-md border border-white/10">
            <span className="h-1.5 w-1.5 rounded-full bg-[#e6c88a]" />
            9:16 Live Preview
          </div>

          {/* Center play icon overlay when paused */}
          {!isPlaying && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 transition-opacity">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#e6c88a]/50 bg-black/55 text-[#f7f2ea] backdrop-blur-md shadow-lg">
                <svg className="h-6 w-6 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5.14v14l11-7-11-7z" />
                </svg>
              </div>
            </div>
          )}
        </div>

        {/* Integrated playback controls */}
        <div className="border-t border-white/10 bg-[#141016]/95 px-3.5 py-3 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={0}
              max={totalSec}
              step={0.05}
              value={Math.min(totalSec, currentTime)}
              onChange={(e) => handleScrub(parseFloat(e.target.value))}
              aria-label="Timeline position"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#d4af68]"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#e6c88a] text-[#120d14] hover:opacity-90 transition-opacity"
                title={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? (
                  <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                  </svg>
                ) : (
                  <svg className="h-3.5 w-3.5 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5.14v14l11-7-11-7z" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-slate-300 hover:text-white hover:border-white/30 transition-colors"
                title="Replay from start"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>

              {project.music && (
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 text-slate-300 hover:text-white hover:border-white/30 transition-colors"
                  title={isMuted ? "Unmute music" : "Mute music"}
                >
                  {isMuted ? (
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                    </svg>
                  ) : (
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                  )}
                </button>
              )}
            </div>

            <div className="font-mono text-[11px] text-slate-400">
              <span className="text-white">{formatTime(currentTime)}</span>
              <span className="mx-1 opacity-50">/</span>
              <span>{formatTime(totalSec)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Helpful info pill beneath preview */}
      <p className="mt-2.5 text-center text-[11px] text-charcoal/60">
        {project.clips.length === 0
          ? "Upload photos or videos to see your live Reel"
          : `${project.clips.length} clip${project.clips.length === 1 ? "" : "s"} · ${timeline.totalDurationSec.toFixed(1)}s · 1080×1920 vertical`}
      </p>
    </div>
  );
}
