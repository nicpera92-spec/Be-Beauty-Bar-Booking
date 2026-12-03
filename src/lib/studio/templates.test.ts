import assert from "node:assert/strict";
import {
  STUDIO_TEMPLATES,
  applyTemplateToProject,
  computeCoverCrop,
  computeTimeline,
  createDefaultProject,
  resolveTargetDuration,
} from "./templates";
import type { StudioClip, StudioMusicTrack } from "./types";

function makeClip(id: string, kind: "image" | "video" = "image", sourceDuration = 0): StudioClip {
  return {
    id,
    kind,
    name: `${id}.${kind === "video" ? "mp4" : "jpg"}`,
    mimeType: kind === "video" ? "video/mp4" : "image/jpeg",
    blob: new Blob(["test"]),
    objectUrl: `blob:${id}`,
    width: 1080,
    height: 1920,
    sourceDuration,
    trimStart: 0,
    motion: "auto",
  };
}

function makeMusic(duration = 20, detectedBpm = 120): StudioMusicTrack {
  return {
    id: "m1",
    name: "luxury-track.mp3",
    mimeType: "audio/mpeg",
    blob: new Blob(["audio"]),
    objectUrl: "blob:m1",
    duration,
    startOffset: 0,
    volume: 0.85,
    fadeInSec: 0.8,
    fadeOutSec: 1.2,
    detectedBpm,
  };
}

// 1. All 6 luxury templates exist and include before/after templates
assert.equal(STUDIO_TEMPLATES.length, 6);
const baTemplates = STUDIO_TEMPLATES.filter((t) => t.isBeforeAfter);
assert.equal(baTemplates.length, 2, "Expected 2 before-and-after templates");

// 2. Default project builds a valid timeline even with zero clips
const emptyProj = createDefaultProject({ brandName: "Be Beauty Bar", handle: "@bebeautybar" });
const emptyTimeline = computeTimeline(emptyProj);
assert.ok(emptyTimeline.totalDurationSec >= 5 && emptyTimeline.totalDurationSec <= 60);
assert.equal(emptyTimeline.fps, 30);

// 3. Multi-clip sequencing creates non-zero clip segments + outro card
const multiProj = {
  ...emptyProj,
  clips: [makeClip("c1"), makeClip("c2"), makeClip("c3")],
  timingMode: "custom" as const,
  durationSec: 15,
};
const multiTimeline = computeTimeline(multiProj);
assert.equal(multiTimeline.totalDurationSec, 15);
const clipSegs = multiTimeline.segments.filter((s) => s.kind === "clip");
const outroSeg = multiTimeline.segments.find((s) => s.kind === "outro");
assert.equal(clipSegs.length, 3);
assert.ok(outroSeg, "Expected outro segment when showOutroCard is true");
assert.equal(clipSegs[0].startSec, 0);
assert.ok(Math.abs(outroSeg.endSec - 15) < 0.05);

// 4. Before-and-After template creates a paired before-after segment
const baProj = applyTemplateToProject(
  { ...emptyProj, clips: [makeClip("before"), makeClip("after")] },
  "before-after-reveal"
);
const baTimeline = computeTimeline(baProj);
const baSeg = baTimeline.segments.find((s) => s.kind === "before-after");
assert.ok(baSeg, "Expected before-after segment");
assert.equal(baSeg.beforeIndex, 0);
assert.equal(baSeg.afterIndex, 1);
assert.equal(baSeg.mode, "curtain");

// 5. Timing modes: match-music and beat-sync snap cleanly within 5..60s bounds
const musicProj = {
  ...multiProj,
  music: makeMusic(22, 120),
  timingMode: "match-music" as const,
};
assert.equal(resolveTargetDuration(musicProj), 22);

const beatProj = {
  ...multiProj,
  music: makeMusic(25, 120),
  timingMode: "beat-sync" as const,
};
const beatDur = resolveTargetDuration(beatProj);
assert.ok(beatDur >= 5 && beatDur <= 60, `Beat-synced duration should be in bounds, got ${beatDur}`);

// 6. 9:16 Cover Crop computes centered aspect-preserving crops for landscape & portrait
const landscapeCrop = computeCoverCrop(1920, 1080, 1080, 1920);
assert.equal(Math.round(landscapeCrop.sh), 1080);
assert.equal(Math.round(landscapeCrop.sw), 608);
assert.ok(landscapeCrop.sx > 600);

const tallCrop = computeCoverCrop(1080, 2400, 1080, 1920);
assert.equal(Math.round(tallCrop.sw), 1080);
assert.equal(Math.round(tallCrop.sh), 1920);

console.log("All Content Studio unit tests passed!");
