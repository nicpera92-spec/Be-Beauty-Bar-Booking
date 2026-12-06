"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getTimelineBeatTimes } from "@/lib/studio/beatSync";
import { getEffectsForRange, hasClipColorFilter } from "@/lib/studio/effectStack";
import {
  TIMELINE_MAX_ZOOM,
  TIMELINE_MIN_ZOOM,
  computeAnchoredTimelineZoom,
  computeTwoFingerMetrics,
} from "@/lib/studio/gestures";
import { computeClipEdgeTrim, type ClipTrimEdge } from "@/lib/studio/clipTrim";
import { computeTimeline } from "@/lib/studio/templates";
import {
  REORDER_LONG_PRESS_MS,
  REORDER_MOVE_CANCEL_PX,
  dropIndexFromTrackXZoomed,
  dropIndicatorX,
  type ReorderableSegment,
} from "@/lib/studio/timelineReorder";
import type { SelectionTarget, StudioClip, StudioProject } from "@/lib/studio/types";

interface StudioTimelineProps {
  project: StudioProject;
  currentTime: number;
  selection: SelectionTarget;
  zoomPxPerSec: number;
  onZoomChange: (px: number) => void;
  onSeek: (sec: number) => void;
  onSelect: (target: SelectionTarget) => void;
  onSelectTransitionForClip: (clipId: string) => void;
  onAddMediaClick: () => void;
  onFillSlotClick?: (clipId: string) => void;
  onDropFilesOnSlot?: (clipId: string, files: FileList) => void;
  onFillNextEmptySlot?: () => void;
  onQuickBeatSnap?: () => void;
  /** Press-and-hold then drag a main-track section to a new index. */
  onReorderClip?: (clipId: string, toIndex: number) => void;
  /** Drag left/right edges of a selected clip to trim (distinct from reorder). */
  onTrimClip?: (clipId: string, patch: Pick<StudioClip, "trimStart" | "durationSec">) => void;
}

const LEFT_GUTTER = 48;

function fmtTick(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function StudioTimeline({
  project,
  currentTime,
  selection,
  zoomPxPerSec,
  onZoomChange,
  onSeek,
  onSelect,
  onSelectTransitionForClip,
  onAddMediaClick,
  onFillSlotClick,
  onDropFilesOnSlot,
  onFillNextEmptySlot,
  onQuickBeatSnap,
  onReorderClip,
  onTrimClip,
}: StudioTimelineProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const trackAreaRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);
  const [dragOverClipId, setDragOverClipId] = useState<string | null>(null);
  const [pinchZoomHud, setPinchZoomHud] = useState<number | null>(null);
  const zoomRef = useRef(zoomPxPerSec);
  zoomRef.current = zoomPxPerSec;
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const pendingScrollLeftRef = useRef<number | null>(null);
  const pinchHudTimerRef = useRef<number | null>(null);

  type ReorderDragState = {
    clipId: string;
    fromIndex: number;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    grabOffsetX: number;
    originLeftPx: number;
    widthPx: number;
    heightPx: number;
    currentClientX: number;
    currentClientY: number;
    dropIndex: number;
    armed: boolean;
    /** True after the lift keyframe settles — ghost follows the finger freely. */
    lifted: boolean;
    label: string;
  };
  type TrimDragState = {
    clipId: string;
    edge: ClipTrimEdge;
    pointerId: number;
    startClientX: number;
    originDurationSec: number;
    originTrimStart: number;
  };
  const [reorderDrag, setReorderDrag] = useState<ReorderDragState | null>(null);
  const reorderDragRef = useRef<ReorderDragState | null>(null);
  reorderDragRef.current = reorderDrag;
  const [trimDrag, setTrimDrag] = useState<TrimDragState | null>(null);
  const trimDragRef = useRef<TrimDragState | null>(null);
  trimDragRef.current = trimDrag;
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const onReorderClipRef = useRef(onReorderClip);
  onReorderClipRef.current = onReorderClip;
  const onTrimClipRef = useRef(onTrimClip);
  onTrimClipRef.current = onTrimClip;
  const projectRef = useRef(project);
  projectRef.current = project;

  // Apply anchored scrollLeft immediately after zoomPxPerSec commits so the pinched timestamp stays locked
  useLayoutEffect(() => {
    if (pendingScrollLeftRef.current !== null && scrollRef.current) {
      scrollRef.current.scrollLeft = pendingScrollLeftRef.current;
      pendingScrollLeftRef.current = null;
    }
  }, [zoomPxPerSec]);

  // Two-finger touch pinch zoom & desktop trackpad Ctrl+Wheel zoom on the timeline scroll area
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let pinchStart: {
      distance: number;
      startZoom: number;
      startScrollLeft: number;
      anchorViewportX: number;
    } | null = null;

    const showZoomHud = (nextZoom: number) => {
      setPinchZoomHud(Math.round((nextZoom / 56) * 100));
      if (pinchHudTimerRef.current) window.clearTimeout(pinchHudTimerRef.current);
      pinchHudTimerRef.current = window.setTimeout(() => {
        setPinchZoomHud(null);
      }, 900);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        scrubbingRef.current = false;
        // Pinch wins over press-hold reorder
        if (longPressTimerRef.current !== null) {
          window.clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
        if (reorderDragRef.current) {
          setReorderDrag(null);
        }
        const rect = el.getBoundingClientRect();
        const m = computeTwoFingerMetrics(
          { x: e.touches[0].clientX, y: e.touches[0].clientY },
          { x: e.touches[1].clientX, y: e.touches[1].clientY }
        );
        pinchStart = {
          distance: m.distance,
          startZoom: zoomRef.current,
          startScrollLeft: el.scrollLeft,
          anchorViewportX: m.midX - rect.left,
        };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinchStart) return;
      e.preventDefault();
      const m = computeTwoFingerMetrics(
        { x: e.touches[0].clientX, y: e.touches[0].clientY },
        { x: e.touches[1].clientX, y: e.touches[1].clientY }
      );
      const scaleFactor = m.distance / Math.max(1, pinchStart.distance);
      const res = computeAnchoredTimelineZoom({
        oldZoom: pinchStart.startZoom,
        targetZoom: pinchStart.startZoom * scaleFactor,
        scrollLeft: pinchStart.startScrollLeft,
        anchorViewportX: pinchStart.anchorViewportX,
        leftGutter: LEFT_GUTTER,
      });
      if (res.zoom !== zoomRef.current) {
        pendingScrollLeftRef.current = res.scrollLeft;
        zoomRef.current = res.zoom;
        onZoomChangeRef.current(res.zoom);
      } else {
        el.scrollLeft = res.scrollLeft;
      }
      showZoomHud(res.zoom);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStart = null;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * 0.0045);
      const res = computeAnchoredTimelineZoom({
        oldZoom: zoomRef.current,
        targetZoom: zoomRef.current * factor,
        scrollLeft: el.scrollLeft,
        anchorViewportX: e.clientX - rect.left,
        leftGutter: LEFT_GUTTER,
      });
      if (res.zoom !== zoomRef.current) {
        pendingScrollLeftRef.current = res.scrollLeft;
        zoomRef.current = res.zoom;
        onZoomChangeRef.current(res.zoom);
      }
      showZoomHud(res.zoom);
    };

    el.addEventListener("touchstart", handleTouchStart, { passive: true });
    el.addEventListener("touchmove", handleTouchMove, { passive: false });
    el.addEventListener("touchend", handleTouchEnd, { passive: true });
    el.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    el.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      el.removeEventListener("touchstart", handleTouchStart);
      el.removeEventListener("touchmove", handleTouchMove);
      el.removeEventListener("touchend", handleTouchEnd);
      el.removeEventListener("touchcancel", handleTouchEnd);
      el.removeEventListener("wheel", handleWheel);
      if (pinchHudTimerRef.current) window.clearTimeout(pinchHudTimerRef.current);
    };
  }, []);

  const emptySlotCount = project.clips.filter((c) => c.isPlaceholder).length;
  const filledClipCount = project.clips.length - emptySlotCount;

  const timeline = useMemo(() => computeTimeline(project), [project]);
  const totalSec = Math.max(5, timeline.totalDurationSec);
  const trackWidth = Math.max(320, Math.ceil((totalSec + 2) * zoomPxPerSec));

  const reorderableSegments: ReorderableSegment[] = useMemo(() => {
    const list: ReorderableSegment[] = [];
    for (const seg of timeline.segments) {
      if (seg.kind === "clip") {
        const clip = project.clips[seg.clipIndex];
        if (!clip) continue;
        list.push({
          clipId: clip.id,
          clipIndex: seg.clipIndex,
          startSec: seg.startSec,
          endSec: seg.endSec,
        });
      } else if (seg.kind === "before-after") {
        const before = project.clips[seg.beforeIndex];
        if (before) {
          list.push({
            clipId: before.id,
            clipIndex: seg.beforeIndex,
            startSec: seg.startSec,
            endSec: seg.endSec,
          });
        }
      }
    }
    return list;
  }, [timeline.segments, project.clips]);

  const trackXFromClientX = (clientX: number): number => {
    const area = trackAreaRef.current;
    const scroller = scrollRef.current;
    if (!area || !scroller) return 0;
    const rect = area.getBoundingClientRect();
    return clientX - rect.left - LEFT_GUTTER + scroller.scrollLeft;
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const beginClipReorderPress = (
    clipId: string,
    clipIndex: number,
    e: React.PointerEvent<HTMLElement>,
    originLeftPx: number,
    widthPx: number,
    label: string
  ) => {
    if (!onReorderClip || project.clips.length < 2) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    clearLongPressTimer();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    e.currentTarget.dataset.reorderStartX = String(startClientX);
    e.currentTarget.dataset.reorderStartY = String(startClientY);
    const grabOffsetX = trackXFromClientX(e.clientX) - originLeftPx;
    const pointerId = e.pointerId;
    const targetEl = e.currentTarget;
    const heightPx = Math.max(36, targetEl.getBoundingClientRect().height);
    // Capture immediately so scroll/pinch can't steal the gesture before long-press arms.
    try {
      targetEl.setPointerCapture?.(pointerId);
    } catch {
      /* ignore */
    }
    targetEl.style.touchAction = "none";
    if (scrollRef.current) scrollRef.current.style.touchAction = "none";
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      scrubbingRef.current = false;
      suppressClickRef.current = true;
      const dropIndex = dropIndexFromTrackXZoomed(
        trackXFromClientX(startClientX),
        reorderableSegments,
        clipId,
        zoomRef.current
      );
      const next: ReorderDragState = {
        clipId,
        fromIndex: clipIndex,
        pointerId,
        startClientX,
        startClientY,
        grabOffsetX,
        originLeftPx,
        widthPx,
        heightPx,
        currentClientX: startClientX,
        currentClientY: startClientY,
        dropIndex,
        armed: true,
        lifted: false,
        label,
      };
      setReorderDrag(next);
      // Settle the pick-up animation, then follow the finger freely.
      window.setTimeout(() => {
        const cur = reorderDragRef.current;
        if (cur?.clipId === clipId && cur.armed && !cur.lifted) {
          setReorderDrag({ ...cur, lifted: true });
        }
      }, 160);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate?.(12);
        } catch {
          /* ignore */
        }
      }
    }, REORDER_LONG_PRESS_MS);
  };

  const applyReorderPointer = (clientX: number, clientY: number, pointerId: number) => {
    const active = reorderDragRef.current;
    if (!active || !active.armed || pointerId !== active.pointerId) return;
    const xInTrack = trackXFromClientX(clientX);
    const dropIndex = dropIndexFromTrackXZoomed(
      xInTrack,
      reorderableSegments,
      active.clipId,
      zoomRef.current
    );
    setReorderDrag({
      ...active,
      currentClientX: clientX,
      currentClientY: clientY,
      dropIndex,
      lifted: true,
    });

    const scroller = scrollRef.current;
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      const edge = 48;
      // Scroll both directions so backward reorder can reach earlier clips.
      if (clientX < rect.left + edge) scroller.scrollLeft -= 18;
      else if (clientX > rect.right - edge) scroller.scrollLeft += 18;
    }
  };

  const finishReorderPointer = (clientX: number, pointerId: number, targetEl?: HTMLElement) => {
    clearLongPressTimer();
    if (targetEl) {
      try {
        targetEl.style.touchAction = "";
        targetEl.releasePointerCapture?.(pointerId);
      } catch {
        /* ignore */
      }
    }
    if (scrollRef.current) scrollRef.current.style.touchAction = "";
    const active = reorderDragRef.current;
    if (!active || pointerId !== active.pointerId) {
      return;
    }
    // Recompute drop from final finger X so backward drops aren't stale.
    const finalDrop = dropIndexFromTrackXZoomed(
      trackXFromClientX(clientX),
      reorderableSegments,
      active.clipId,
      zoomRef.current
    );
    const { clipId, fromIndex, armed } = active;
    setReorderDrag(null);
    if (!armed) return;
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);
    if (finalDrop !== fromIndex) {
      onReorderClipRef.current?.(clipId, finalDrop);
    }
  };

  const updateClipReorderDrag = (e: React.PointerEvent<HTMLElement>) => {
    const pending = longPressTimerRef.current !== null;
    const active = reorderDragRef.current;
    if (!pending && !active) return;

    if (pending) {
      const startX = Number(e.currentTarget.dataset.reorderStartX ?? e.clientX);
      const startY = Number(e.currentTarget.dataset.reorderStartY ?? e.clientY);
      // Only cancel arming on clear vertical scroll intent — allow horizontal
      // pre-move so backward/forward drags aren't killed before lift.
      const dx = Math.abs(e.clientX - startX);
      const dy = Math.abs(e.clientY - startY);
      if (dy > REORDER_MOVE_CANCEL_PX && dy > dx * 1.15) {
        clearLongPressTimer();
        if (scrollRef.current) scrollRef.current.style.touchAction = "";
      }
      return;
    }

    if (!active || !active.armed || e.pointerId !== active.pointerId) return;
    e.preventDefault();
    applyReorderPointer(e.clientX, e.clientY, e.pointerId);
  };

  const endClipReorderDrag = (e: React.PointerEvent) => {
    finishReorderPointer(e.clientX, e.pointerId, e.currentTarget as HTMLElement);
  };

  // Window-level tracking so the lifted section can move backward/forward
  // even if the finger leaves the original clip hit-target.
  useEffect(() => {
    if (!reorderDrag?.armed) return;
    const pointerId = reorderDrag.pointerId;
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      ev.preventDefault();
      applyReorderPointer(ev.clientX, ev.clientY, ev.pointerId);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      finishReorderPointer(ev.clientX, ev.pointerId);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only rebind when arm/pointer changes
  }, [reorderDrag?.armed, reorderDrag?.pointerId, reorderableSegments]);

  const handleClipSelectClick = (clipId: string, seekSec: number) => {
    if (suppressClickRef.current || reorderDragRef.current || trimDragRef.current) return;
    onSelect({ kind: "clip", id: clipId });
    onSeek(seekSec);
  };

  const beginClipEdgeTrim = (
    clipId: string,
    edge: ClipTrimEdge,
    e: React.PointerEvent<HTMLElement>,
    originDurationSec: number,
    originTrimStart: number
  ) => {
    if (!onTrimClip) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    clearLongPressTimer();
    if (reorderDragRef.current) setReorderDrag(null);
    suppressClickRef.current = true;
    const targetEl = e.currentTarget;
    try {
      targetEl.setPointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
    setTrimDrag({
      clipId,
      edge,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      originDurationSec,
      originTrimStart,
    });
  };

  const updateClipEdgeTrim = (e: React.PointerEvent<HTMLElement>) => {
    const active = trimDragRef.current;
    if (!active || e.pointerId !== active.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const clip = projectRef.current.clips.find((c) => c.id === active.clipId);
    if (!clip) return;
    const deltaPx = e.clientX - active.startClientX;
    const deltaSec = deltaPx / Math.max(1, zoomRef.current);
    const patch = computeClipEdgeTrim(
      { ...clip, trimStart: active.originTrimStart, durationSec: active.originDurationSec },
      active.edge,
      deltaSec,
      active.originDurationSec
    );
    if (!patch) return;
    onTrimClipRef.current?.(active.clipId, {
      trimStart: patch.trimStart ?? active.originTrimStart,
      durationSec: patch.durationSec,
    });
  };

  const endClipEdgeTrim = (e: React.PointerEvent<HTMLElement>) => {
    const active = trimDragRef.current;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
    if (!active || e.pointerId !== active.pointerId) return;
    setTrimDrag(null);
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);
  };

  const renderTrimHandles = (
    clipId: string,
    isSelected: boolean,
    durationSec: number,
    trimStart: number
  ) => {
    if (!isSelected || !onTrimClip) return null;
    return (
      <>
        <span
          data-trim-handle="left"
          role="slider"
          aria-label="Trim clip start"
          title="Drag to trim start"
          onPointerDown={(e) => beginClipEdgeTrim(clipId, "left", e, durationSec, trimStart)}
          onPointerMove={updateClipEdgeTrim}
          onPointerUp={endClipEdgeTrim}
          onPointerCancel={endClipEdgeTrim}
          className="absolute left-0 top-0 z-20 h-full w-3 -translate-x-1/2 cursor-ew-resize touch-none"
        >
          <span className="absolute inset-y-1 left-1/2 w-1 -translate-x-1/2 rounded-full bg-[#1e3a5f] shadow-sm" />
        </span>
        <span
          data-trim-handle="right"
          role="slider"
          aria-label="Trim clip end"
          title="Drag to trim end"
          onPointerDown={(e) => beginClipEdgeTrim(clipId, "right", e, durationSec, trimStart)}
          onPointerMove={updateClipEdgeTrim}
          onPointerUp={endClipEdgeTrim}
          onPointerCancel={endClipEdgeTrim}
          className="absolute right-0 top-0 z-20 h-full w-3 translate-x-1/2 cursor-ew-resize touch-none"
        >
          <span className="absolute inset-y-1 left-1/2 w-1 -translate-x-1/2 rounded-full bg-[#1e3a5f] shadow-sm" />
        </span>
      </>
    );
  };

  const timeFromClientX = (clientX: number): number => {
    const el = trackAreaRef.current;
    if (!el) return currentTime;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    return Math.max(0, Math.min(timeline.totalDurationSec, x / zoomPxPerSec));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubbingRef.current = true;
    onSeek(timeFromClientX(e.clientX));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    onSeek(timeFromClientX(e.clientX));
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    scrubbingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const tickStep = zoomPxPerSec < 36 ? 2 : 1;
  const ticks: number[] = [];
  for (let s = 0; s <= Math.ceil(totalSec); s += tickStep) ticks.push(s);

  const beatMarks = useMemo(
    () => getTimelineBeatTimes(project.music, totalSec),
    [project.music, totalSec]
  );

  const overlays = project.overlays ?? [];
  const textLayers = project.textLayers ?? [];
  const stickers = project.stickers ?? [];
  const effects = project.effects ?? [];
  const audioTracks = project.audioTracks ?? [];

  const playheadX = Math.max(0, Math.min(totalSec, currentTime)) * zoomPxPerSec;

  return (
    <div className="flex h-full flex-col bg-[#f4f7fc] border-t border-[#d8e2f0]">
      {/* Slim Timeline Utility Header */}
      <div className="flex h-8 items-center justify-between gap-1.5 border-b border-[#dbe4f0] bg-[#ffffff] px-2 text-[11px] text-[#4e607c] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
          <span className="hidden lg:inline font-mono font-semibold text-[#16233b] whitespace-nowrap">
            {currentTime.toFixed(1)}s
            <span className="font-normal text-[#72849e]"> / {timeline.totalDurationSec.toFixed(1)}s</span>
          </span>
          {emptySlotCount > 0 ? (
            <div className="flex items-center gap-1 min-w-0">
              <span className="rounded bg-[#f3e8ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#6d28d9] whitespace-nowrap">
                {filledClipCount}/{project.clips.length}
              </span>
              {onFillNextEmptySlot && (
                <button
                  type="button"
                  onClick={onFillNextEmptySlot}
                  title="Fill next empty template slot"
                  aria-label="Fill next empty slot"
                  className="inline-flex h-6 items-center rounded-md bg-[#7c3aed] px-2 text-[10px] font-semibold text-[#ffffff] hover:bg-[#6d28d9] whitespace-nowrap touch-manipulation"
                >
                  + Fill
                </button>
              )}
            </div>
          ) : (
            <span className="rounded bg-[#eef3fa] px-1.5 py-0.5 text-[10px] font-medium text-[#3b506e] whitespace-nowrap">
              {project.clips.length} {project.clips.length === 1 ? "clip" : "clips"}
            </span>
          )}
          {project.music && onQuickBeatSnap && project.clips.length > 0 && (
            <button
              type="button"
              onClick={onQuickBeatSnap}
              className="inline-flex h-6 items-center rounded-md border border-[#f5d08a] bg-[#fff7e6] px-1.5 text-[10px] font-semibold text-[#92400e] hover:bg-[#ffefc9] whitespace-nowrap touch-manipulation"
              title="Snap clip cuts to the detected music beats"
              aria-label="Snap cuts to music beats"
            >
              ♪ Beats{project.music.detectedBpm ? ` ${project.music.detectedBpm}` : ""}
            </button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(TIMELINE_MIN_ZOOM, zoomPxPerSec - 12))}
            className="flex h-7 w-7 sm:h-6 sm:w-6 items-center justify-center rounded border border-[#d8e2f0] bg-[#f7faff] text-xs font-bold text-[#1e3a5f] hover:bg-[#eaf1fb] touch-manipulation"
            title="Zoom out timeline"
            aria-label="Zoom out timeline"
          >
            −
          </button>
          <span
            data-timeline-zoom-pct="true"
            className="w-8 text-center text-[10px] font-mono font-medium text-[#526580]"
          >
            {Math.round((zoomPxPerSec / 56) * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(TIMELINE_MAX_ZOOM, zoomPxPerSec + 12))}
            className="flex h-7 w-7 sm:h-6 sm:w-6 items-center justify-center rounded border border-[#d8e2f0] bg-[#f7faff] text-xs font-bold text-[#1e3a5f] hover:bg-[#eaf1fb] touch-manipulation"
            title="Zoom in timeline"
            aria-label="Zoom in timeline"
          >
            +
          </button>
        </div>
      </div>

      {/* Scrollable Multi-Track Body */}
      <div
        ref={scrollRef}
        data-timeline-scroll="true"
        className="relative flex-1 overflow-auto bg-[#f6f9fd]"
      >
        {pinchZoomHud !== null && (
          <div
            data-timeline-pinch-hud="true"
            className="pointer-events-none sticky left-1/2 top-7 z-40 -ml-10 inline-flex w-20 items-center justify-center rounded-full bg-[#0f172a]/85 px-2 py-0.5 text-[10px] font-bold text-[#ffffff] shadow-md backdrop-blur-sm"
          >
            Zoom {pinchZoomHud}%
          </div>
        )}
        <div className="relative min-h-full" style={{ width: LEFT_GUTTER + trackWidth + 80 }}>
          {/* Ruler Row */}
          <div className="sticky top-0 z-20 flex h-5 border-b border-[#d8e2f0] bg-[#eef3fa]">
            <div
              className="sticky left-0 z-30 flex items-center justify-center border-r border-[#d8e2f0] bg-[#eef3fa] text-[8px] font-semibold uppercase tracking-wider text-[#5b6f8c] shrink-0"
              style={{ width: LEFT_GUTTER }}
            >
              Time
            </div>
            <div
              ref={trackAreaRef}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              onPointerCancel={handleRulerPointerUp}
              className="relative flex-1 cursor-ew-resize touch-none select-none"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  className="pointer-events-none absolute top-0 bottom-0 border-l border-[#cad6e8] pl-1 text-[9px] font-mono text-[#526580] leading-5"
                  style={{ left: sec * zoomPxPerSec }}
                >
                  {fmtTick(sec)}
                </div>
              ))}
              {beatMarks.map((bt, idx) => {
                const isBar = idx % 4 === 0;
                return (
                  <div
                    key={idx}
                    className={`pointer-events-none absolute bottom-0.5 -translate-x-1/2 rounded-full ${
                      isBar ? "h-2 w-2 bg-[#d97706] shadow-2xs" : "h-1.5 w-1.5 bg-[#eab308]/85"
                    }`}
                    style={{ left: bt * zoomPxPerSec }}
                    title={isBar ? `Bar beat · ${bt.toFixed(2)}s` : `Beat · ${bt.toFixed(2)}s`}
                  />
                );
              })}
            </div>
          </div>

          {/* Track Rows Container */}
          <div className="relative divide-y divide-[#e4e8f5]">
            {/* Playhead line spanning all tracks */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-gradient-to-b from-[#ec4899] to-[#8b5cf6] shadow-[0_0_10px_rgba(236,72,153,0.5)]"
              style={{ left: LEFT_GUTTER + playheadX }}
            >
              <div className="absolute -top-6 -left-[6px] h-3.5 w-3.5 rounded-full border-2 border-[#ffffff] bg-gradient-to-br from-[#ec4899] to-[#8b5cf6] shadow-md" />
            </div>

            {/* 1. MAIN VIDEO / PHOTO TRACK */}
            <div className="flex min-h-[46px] sm:min-h-[52px] items-center">
              <div
                className="sticky left-0 z-20 flex h-[46px] sm:h-[52px] flex-col items-center justify-center border-r border-[#d8e2f0] bg-[#eff6ff] text-[9px] font-bold text-[#1d4ed8] shrink-0"
                style={{ width: LEFT_GUTTER }}
              >
                <span>Main</span>
                <span className="text-[8px] font-medium text-[#3b82f6]">Video</span>
              </div>
              <div className="relative h-[46px] sm:h-[52px] flex-1">
                {project.clips.length === 0 ? (
                  <button
                    type="button"
                    onClick={onAddMediaClick}
                    className="absolute left-2 top-2 bottom-2 flex items-center gap-1.5 rounded-xl border border-dashed border-[#f43f5e]/50 bg-gradient-to-r from-[#fff1f2] to-[#fdf4ff] px-3 text-xs font-semibold text-[#be123c] hover:from-[#ffe4e6] hover:to-[#fae8ff] transition"
                  >
                    + Add Photos or Videos
                  </button>
                ) : (
                  <>
                    {timeline.segments.map((seg, segIdx) => {
                      const left = seg.startSec * zoomPxPerSec;
                      const width = Math.max(24, seg.durationSec * zoomPxPerSec);

                      if (seg.kind === "empty") {
                        return (
                          <div
                            key={`empty-${segIdx}`}
                            className="absolute top-1.5 bottom-1.5 flex items-center justify-center rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-2 text-[10px] font-medium text-[#64748b] overflow-hidden"
                            style={{ left, width: Math.max(24, width - 2) }}
                          >
                            <span className="truncate">Add photos or videos</span>
                          </div>
                        );
                      }

                      if (seg.kind === "outro") {
                        const isSel = selection.kind === "outro";
                        return (
                          <button
                            key={`outro-${segIdx}`}
                            type="button"
                            data-outro-segment="true"
                            aria-pressed={isSel}
                            onClick={() => {
                              onSelect({ kind: "outro" });
                              onSeek(seg.startSec + Math.min(0.35, seg.durationSec * 0.2));
                            }}
                            className={`absolute top-1.5 bottom-1.5 flex items-center justify-center rounded-lg border px-1.5 text-[10px] font-semibold overflow-hidden transition ${
                              isSel
                                ? "border-[#b45309] bg-[#fde68a] text-[#78350f] ring-2 ring-[#b45309]/40"
                                : "border-[#e3c894] bg-[#fdf5e4] text-[#855a18] hover:border-[#b45309]"
                            }`}
                            style={{ left, width: Math.max(24, width - 2) }}
                            title={`Outro · ${seg.durationSec.toFixed(1)}s — tap to select`}
                          >
                            <span className="truncate">Outro</span>
                          </button>
                        );
                      }

                      if (seg.kind === "before-after") {
                        const cBefore = project.clips[seg.beforeIndex];
                        const isSel =
                          selection.kind === "clip" &&
                          (selection.id === cBefore?.id ||
                            selection.id === project.clips[seg.afterIndex]?.id);
                        return (
                          <button
                            key={`ba-${segIdx}`}
                            type="button"
                            onClick={() =>
                              cBefore && onSelect({ kind: "clip", id: cBefore.id })
                            }
                            className={`absolute top-1.5 bottom-1.5 flex flex-col justify-center rounded-lg border px-2 text-left overflow-hidden transition ${
                              isSel
                                ? "border-[#1e3a5f] bg-[#fbe9c5] ring-2 ring-[#1e3a5f]/40"
                                : "border-[#e6c27b] bg-[#fef4df] hover:border-[#c99535]"
                            }`}
                            style={{ left, width: Math.max(28, width - 2) }}
                          >
                            <span className="truncate text-[10px] font-semibold text-[#7a4f10]">
                              Before &amp; After
                            </span>
                            <span className="text-[9px] text-[#9b6c22]">
                              {seg.durationSec.toFixed(1)}s
                            </span>
                          </button>
                        );
                      }

                      const clip = project.clips[seg.clipIndex];
                      if (!clip) return null;
                      const isSel = selection.kind === "clip" && selection.id === clip.id;
                      const isDragTarget = dragOverClipId === clip.id;
                      const hasCutTransition = Boolean(
                        clip.transitionIn && clip.transitionIn !== "none"
                      );

                      return (
                        <div key={clip.id}>
                          {clip.isPlaceholder ? (
                            <button
                              type="button"
                              data-timeline-clip={clip.id}
                              onClick={() => {
                                if (suppressClickRef.current || reorderDragRef.current) return;
                                onSelect({ kind: "clip", id: clip.id });
                                onSeek(seg.startSec);
                                onFillSlotClick?.(clip.id);
                              }}
                              onPointerDown={(e) =>
                                beginClipReorderPress(
                                  clip.id,
                                  seg.clipIndex,
                                  e,
                                  left,
                                  Math.max(44, width - 2),
                                  clip.slotLabel || clip.name
                                )
                              }
                              onPointerMove={updateClipReorderDrag}
                              onPointerUp={endClipReorderDrag}
                              onPointerCancel={endClipReorderDrag}
                              onDragOver={(e) => {
                                if (!onDropFilesOnSlot) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "copy";
                                if (dragOverClipId !== clip.id) setDragOverClipId(clip.id);
                              }}
                              onDragLeave={() => {
                                if (dragOverClipId === clip.id) setDragOverClipId(null);
                              }}
                              onDrop={(e) => {
                                setDragOverClipId(null);
                                if (!onDropFilesOnSlot) return;
                                e.preventDefault();
                                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                                  onDropFilesOnSlot(clip.id, e.dataTransfer.files);
                                }
                              }}
                              className={`absolute top-1.5 bottom-1.5 flex items-center gap-1.5 rounded-lg border-2 border-dashed px-2 text-left overflow-hidden transition touch-manipulation ${
                                reorderDrag?.clipId === clip.id && reorderDrag.armed
                                  ? "z-20 border-[#a5b4fc] bg-[#e0e7ff]/70 opacity-40"
                                  : isDragTarget
                                  ? "border-[#ec4899] bg-[#fdf2f8] ring-2 ring-[#ec4899]/40"
                                  : isSel
                                    ? "border-[#7c3aed] bg-[#ede9fe] ring-2 ring-[#7c3aed]/35"
                                    : "border-[#a78bfa] bg-[#f5f3ff] hover:border-[#7c3aed] hover:bg-[#ede9fe]"
                              }`}
                              style={{
                                left,
                                width: Math.max(44, width - 2),
                              }}
                              title={`Empty slot ${seg.clipIndex + 1}: ${clip.slotLabel || clip.name} — tap to fill, press & hold to reorder`}
                            >
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#7c3aed] text-[12px] font-bold text-[#ffffff]">
                                +
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[10px] font-bold text-[#4c1d95]">
                                  {seg.clipIndex + 1}. {clip.slotLabel || clip.name}
                                </div>
                                <div className="truncate text-[9px] font-medium text-[#6d28d9]">
                                  {seg.durationSec.toFixed(1)}s · Tap to add
                                </div>
                              </div>
                            </button>
                          ) : (() => {
                            const clipEffects = getEffectsForRange(
                              project.effects,
                              seg.startSec,
                              seg.endSec
                            );
                            const hasOwnFilter = hasClipColorFilter(clip);
                            const hasGlobalFilter = project.colorGrade !== "natural";
                            const hasFilter = hasOwnFilter || hasGlobalFilter;
                            const badgeSummaryParts: string[] = [];
                            if (hasOwnFilter) badgeSummaryParts.push(`Clip filter: ${clip.colorGrade}`);
                            else if (hasGlobalFilter) badgeSummaryParts.push(`Filter: ${project.colorGrade}`);
                            if (clipEffects.length > 0) {
                              badgeSummaryParts.push(
                                `Effects (${clipEffects.length}): ${clipEffects.map((e) => e.name).join(", ")}`
                              );
                            }
                            if (project.branding.showShimmer) badgeSummaryParts.push("Gold Shimmer");
                            const fxCount =
                              clipEffects.length + (project.branding.showShimmer ? 1 : 0);

                            return (
                            <div
                              className={`absolute top-1.5 bottom-1.5 ${
                                reorderDrag?.clipId === clip.id || trimDrag?.clipId === clip.id
                                  ? "z-30"
                                  : isSel
                                    ? "z-20"
                                    : "z-10"
                              }`}
                              style={{
                                left,
                                width: Math.max(28, width - 2),
                              }}
                            >
                            <button
                              type="button"
                              data-timeline-clip={clip.id}
                              onClick={() =>
                                handleClipSelectClick(
                                  clip.id,
                                  seg.startSec + Math.min(0.12, seg.durationSec * 0.08)
                                )
                              }
                              title={
                                badgeSummaryParts.length > 0
                                  ? `${clip.name} · ${badgeSummaryParts.join(" · ")} · drag edges to trim · press & hold to reorder`
                                  : `${clip.name} · drag edges to trim · press & hold to reorder`
                              }
                              onPointerDown={(e) => {
                                if (trimDragRef.current) return;
                                beginClipReorderPress(
                                  clip.id,
                                  seg.clipIndex,
                                  e,
                                  left,
                                  Math.max(28, width - 2),
                                  clip.slotLabel || clip.name
                                );
                              }}
                              onPointerMove={updateClipReorderDrag}
                              onPointerUp={endClipReorderDrag}
                              onPointerCancel={endClipReorderDrag}
                              onDragOver={(e) => {
                                if (!onDropFilesOnSlot) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "copy";
                                if (dragOverClipId !== clip.id) setDragOverClipId(clip.id);
                              }}
                              onDragLeave={() => {
                                if (dragOverClipId === clip.id) setDragOverClipId(null);
                              }}
                              onDrop={(e) => {
                                setDragOverClipId(null);
                                if (!onDropFilesOnSlot) return;
                                e.preventDefault();
                                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                                  onDropFilesOnSlot(clip.id, e.dataTransfer.files);
                                }
                              }}
                              className={`flex h-full w-full items-center gap-1.5 rounded-lg border px-1.5 text-left overflow-hidden transition touch-manipulation ${
                                reorderDrag?.clipId === clip.id && reorderDrag.armed
                                  ? "border-dashed border-[#a5b4fc] bg-[#e0e7ff]/70 opacity-40"
                                  : isDragTarget
                                  ? "border-[#ec4899] bg-[#fdf2f8] ring-2 ring-[#ec4899]/40"
                                  : isSel
                                    ? "border-[#1e3a5f] bg-[#d6e7ff] ring-2 ring-[#1e3a5f]/35"
                                    : "border-[#b9d3f5] bg-[#e8f2ff] hover:border-[#7daae6]"
                              }`}
                            >
                              {clip.kind === "image" && clip.objectUrl && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={clip.objectUrl}
                                  alt=""
                                  className="h-7 w-5 shrink-0 rounded object-cover"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-[10px] font-semibold text-[#16233b]">
                                  {clip.slotLabel ? `${seg.clipIndex + 1}. ${clip.slotLabel}` : clip.name}
                                </div>
                                <div className="flex items-center gap-1 text-[9px] text-[#455b7a] overflow-hidden">
                                  <span className="shrink-0">{seg.durationSec.toFixed(1)}s</span>
                                  {(clip.speed ?? 1) !== 1 && (
                                    <span className="shrink-0 rounded bg-[#1e3a5f] px-1 text-[#ffffff]">
                                      {clip.speed}×
                                    </span>
                                  )}
                                  {clip.reversed && (
                                    <span className="shrink-0 rounded bg-[#7c3aed] px-1 text-[#ffffff]">
                                      REV
                                    </span>
                                  )}
                                  {hasFilter && (
                                    <span
                                      data-clip-filter-badge="true"
                                      className="shrink-0 rounded bg-[#ea580c] px-1 text-[8px] font-bold text-[#ffffff]"
                                    >
                                      ✦ FLT
                                    </span>
                                  )}
                                  {fxCount > 0 && (
                                    <span
                                      data-clip-fx-badge="true"
                                      className="shrink-0 rounded bg-[#c026d3] px-1 text-[8px] font-bold text-[#ffffff]"
                                    >
                                      ✨{fxCount > 1 ? `×${fxCount}` : "FX"}
                                    </span>
                                  )}
                                  {(clip.keyframes?.length ?? 0) > 0 && (
                                    <span className="shrink-0 text-[#b88224]">◆</span>
                                  )}
                                </div>
                              </div>
                            </button>
                            {renderTrimHandles(
                              clip.id,
                              isSel,
                              seg.durationSec,
                              clip.trimStart || 0
                            )}
                            </div>
                            );
                          })()}

                          {/* Per-cut transition button between adjacent clips */}
                          {segIdx > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTransitionForClip(clip.id);
                              }}
                              title={
                                hasCutTransition
                                  ? `Transition: ${clip.transitionIn} (${(clip.transitionDurationSec ?? 0.5).toFixed(2)}s)`
                                  : "Edit transition"
                              }
                              aria-label={`Transition before ${clip.slotLabel || clip.name}`}
                              className={`absolute top-1/2 z-10 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border text-[9px] font-bold shadow-sm hover:scale-110 transition ${
                                hasCutTransition
                                  ? "border-[#c4b5fd] bg-[#f5f3ff] text-[#7c3aed] hover:border-[#6d28d9]"
                                  : "border-[#c7d6eb] bg-[#ffffff] text-[#b88224] hover:border-[#1e3a5f]"
                              }`}
                              style={{ left }}
                            >
                              ✦
                            </button>
                          )}
                        </div>
                      );
                    })}

                    {/* Quick + add media button at end of track */}
                    <button
                      type="button"
                      onClick={onAddMediaClick}
                      className="absolute top-2 bottom-2 flex w-9 items-center justify-center rounded-lg border border-dashed border-[#9db4d4] bg-[#ffffff] text-sm font-semibold text-[#1e3a5f] hover:border-[#1e3a5f] hover:bg-[#eaf2fc]"
                      style={{ left: timeline.totalDurationSec * zoomPxPerSec + 6 }}
                      title="Add photo or video"
                      aria-label="Add photo or video"
                    >
                      +
                    </button>

                    {/* Press-hold reorder drop indicator */}
                    {reorderDrag?.armed && (
                      <div
                        data-reorder-drop-indicator="true"
                        className="pointer-events-none absolute top-1 bottom-1 z-40 w-1 rounded-full bg-[#6366f1] shadow-[0_0_0_2px_rgba(99,102,241,0.25)]"
                        style={{
                          left: dropIndicatorX(
                            reorderableSegments,
                            reorderDrag.dropIndex,
                            reorderDrag.clipId,
                            zoomPxPerSec
                          ),
                        }}
                      />
                    )}
                  </>
                )}

            {/* Lifted reorder ghost — fixed so it can move freely backward & forward */}
            {reorderDrag?.armed && (
              <div
                data-reorder-lift-ghost="true"
                data-reorder-lifted={reorderDrag.lifted ? "true" : "false"}
                className="pointer-events-none fixed z-[80] flex items-center gap-1.5 rounded-xl border-2 border-[#4f46e5] bg-[#eef2ff] px-2 shadow-[0_18px_36px_rgba(79,70,229,0.45)] studio-reorder-lift-ghost"
                style={{
                  left: reorderDrag.currentClientX - Math.min(reorderDrag.grabOffsetX, reorderDrag.widthPx * 0.45),
                  top: reorderDrag.currentClientY - reorderDrag.heightPx * 0.55,
                  width: reorderDrag.widthPx,
                  height: reorderDrag.heightPx,
                }}
              >
                <span className="truncate text-[11px] font-bold text-[#312e81]">
                  {reorderDrag.label}
                </span>
                <span className="ml-auto shrink-0 rounded-full bg-[#4f46e5] px-1.5 py-0.5 text-[9px] font-bold text-[#ffffff]">
                  Move
                </span>
              </div>
            )}
              </div>
            </div>

            {/* 2. OVERLAY / PIP TRACK */}
            {overlays.length > 0 && (
              <div className="flex h-9 items-center">
                <div
                  className="sticky left-0 z-20 flex h-9 items-center justify-center border-r border-[#d8e2f0] bg-[#f0f5fc] text-[9px] font-semibold text-[#0e6b7e] shrink-0"
                  style={{ width: LEFT_GUTTER }}
                >
                  Overlay
                </div>
                <div className="relative h-9 flex-1">
                  {overlays.map((ov) => {
                    const isSel = selection.kind === "overlay" && selection.id === ov.id;
                    return (
                      <button
                        key={ov.id}
                        type="button"
                        onClick={() => onSelect({ kind: "overlay", id: ov.id })}
                        className={`absolute top-1 bottom-1 flex items-center gap-1 rounded-md border px-2 text-[10px] font-medium overflow-hidden ${
                          isSel
                            ? "border-[#1e3a5f] bg-[#bdeef7] text-[#083c47] ring-1 ring-[#1e3a5f]"
                            : "border-[#91dce9] bg-[#dff7fb] text-[#0c5363]"
                        }`}
                        style={{
                          left: ov.startSec * zoomPxPerSec,
                          width: Math.max(32, ov.durationSec * zoomPxPerSec),
                        }}
                      >
                        <span className="truncate">{ov.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. TEXT & CAPTIONS TRACK */}
            {textLayers.length > 0 && (
              <div className="flex h-9 items-center">
                <div
                  className="sticky left-0 z-20 flex h-9 items-center justify-center border-r border-[#d8e2f0] bg-[#f0f5fc] text-[9px] font-semibold text-[#a62655] shrink-0"
                  style={{ width: LEFT_GUTTER }}
                >
                  Text
                </div>
                <div className="relative h-9 flex-1">
                  {textLayers.map((tx) => {
                    const isSel = selection.kind === "text" && selection.id === tx.id;
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onSelect({ kind: "text", id: tx.id })}
                        className={`absolute top-1 bottom-1 flex items-center rounded-md border px-2 text-[10px] font-medium overflow-hidden ${
                          isSel
                            ? "border-[#1e3a5f] bg-[#f9ccdc] text-[#6d1234] ring-1 ring-[#1e3a5f]"
                            : "border-[#f3b1c9] bg-[#fde6ef] text-[#8a1c46]"
                        }`}
                        style={{
                          left: tx.startSec * zoomPxPerSec,
                          width: Math.max(32, tx.durationSec * zoomPxPerSec),
                        }}
                      >
                        <span className="truncate">
                          {tx.isCaption ? "CC " : "T "}
                          {tx.text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. STICKERS TRACK */}
            {stickers.length > 0 && (
              <div className="flex h-8 items-center">
                <div
                  className="sticky left-0 z-20 flex h-8 items-center justify-center border-r border-[#d8e2f0] bg-[#f0f5fc] text-[9px] font-semibold text-[#9a6012] shrink-0"
                  style={{ width: LEFT_GUTTER }}
                >
                  Stickers
                </div>
                <div className="relative h-8 flex-1">
                  {stickers.map((st) => {
                    const isSel = selection.kind === "sticker" && selection.id === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onSelect({ kind: "sticker", id: st.id })}
                        className={`absolute top-1 bottom-1 flex items-center rounded-md border px-2 text-[10px] font-medium overflow-hidden ${
                          isSel
                            ? "border-[#1e3a5f] bg-[#fde09b] text-[#693f07] ring-1 ring-[#1e3a5f]"
                            : "border-[#f3cf7c] bg-[#fef3d2] text-[#804f0c]"
                        }`}
                        style={{
                          left: st.startSec * zoomPxPerSec,
                          width: Math.max(30, st.durationSec * zoomPxPerSec),
                        }}
                      >
                        <span className="truncate">{st.label || st.content}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 5. VIDEO EFFECTS TRACK */}
            {effects.length > 0 && (
              <div className="flex h-8 items-center">
                <div
                  className="sticky left-0 z-20 flex h-8 items-center justify-center border-r border-[#d8e2f0] bg-[#f0f5fc] text-[9px] font-semibold text-[#6432b3] shrink-0"
                  style={{ width: LEFT_GUTTER }}
                >
                  Effects
                </div>
                <div className="relative h-8 flex-1">
                  {effects.map((fx) => {
                    const isSel = selection.kind === "effect" && selection.id === fx.id;
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => onSelect({ kind: "effect", id: fx.id })}
                        className={`absolute top-1 bottom-1 flex items-center rounded-md border px-2 text-[10px] font-medium overflow-hidden ${
                          isSel
                            ? "border-[#1e3a5f] bg-[#dfd0fd] text-[#3d1580] ring-1 ring-[#1e3a5f]"
                            : "border-[#ccb5fa] bg-[#efe7fe] text-[#5523a6]"
                        }`}
                        style={{
                          left: fx.startSec * zoomPxPerSec,
                          width: Math.max(32, fx.durationSec * zoomPxPerSec),
                        }}
                      >
                        <span className="truncate">✦ {fx.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6. AUDIO / MUSIC / SFX / VOICEOVER TRACK */}
            {(project.music || audioTracks.length > 0) && (
              <div className="flex min-h-[38px] items-center">
                <div
                  className="sticky left-0 z-20 flex h-[38px] items-center justify-center border-r border-[#d8e2f0] bg-[#f0f5fc] text-[9px] font-semibold text-[#116e51] shrink-0"
                  style={{ width: LEFT_GUTTER }}
                >
                  Audio
                </div>
                <div className="relative h-[38px] flex-1">
                  {project.music && (
                    <div
                      className="absolute top-1 bottom-1 flex items-center rounded-md border border-[#96dfc2] bg-[#def7ed] px-2 text-[10px] font-medium text-[#0e5a41] overflow-hidden"
                      style={{
                        left: 0,
                        width: Math.max(40, timeline.totalDurationSec * zoomPxPerSec),
                      }}
                    >
                      <span className="truncate">
                        ♪ {project.music.name}
                        {project.music.detectedBpm ? ` · ${project.music.detectedBpm} BPM` : ""}
                      </span>
                    </div>
                  )}
                  {audioTracks.map((aud) => {
                    const isSel = selection.kind === "audio" && selection.id === aud.id;
                    return (
                      <button
                        key={aud.id}
                        type="button"
                        onClick={() => onSelect({ kind: "audio", id: aud.id })}
                        className={`absolute top-1 bottom-1 flex items-center rounded-md border px-2 text-[10px] font-medium overflow-hidden ${
                          isSel
                            ? "border-[#1e3a5f] bg-[#b9efe4] text-[#09473a] ring-1 ring-[#1e3a5f]"
                            : "border-[#8edbcf] bg-[#daf7f2] text-[#0d5d4e]"
                        }`}
                        style={{
                          left: aud.startSec * zoomPxPerSec,
                          width: Math.max(30, aud.durationSec * zoomPxPerSec),
                        }}
                      >
                        <span className="truncate">
                          {aud.kind === "voiceover" ? "🎙 " : aud.kind === "sfx" ? "⚡ " : "♪ "}
                          {aud.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
