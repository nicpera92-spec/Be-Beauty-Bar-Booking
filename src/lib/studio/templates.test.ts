import assert from "node:assert/strict";
import {
  STUDIO_TEMPLATES,
  applyTemplateToProject,
  computeClipSourceVideoTime,
  computeCoverCrop,
  computeTimeline,
  createDefaultProject,
  getDimensionsForAspect,
  interpolateClipKeyframes,
  resolveTargetDuration,
  splitClipAtTime,
} from "./templates";
import {
  autoTimeScriptToCaptions,
  exportCaptionsToSrt,
  parseSrtToCaptions,
} from "./captions";
import { SFX_PRESETS, generateSfxWavBlob } from "./sfx";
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

// 7. Aspect ratio dimensions (9:16, 16:9, 1:1, 4:5)
assert.deepEqual(getDimensionsForAspect("9:16", "1080p"), [1080, 1920]);
assert.deepEqual(getDimensionsForAspect("16:9", "1080p"), [1920, 1080]);
assert.deepEqual(getDimensionsForAspect("1:1", "1080p"), [1080, 1080]);
assert.deepEqual(getDimensionsForAspect("4:5", "1080p"), [1080, 1350]);

// 8. Split clip at playhead creates two manual clips preserving total duration & video trimStart
const splitSource = {
  ...emptyProj,
  clips: [makeClip("vid1", "video", 12)],
  timingMode: "custom" as const,
  durationSec: 10,
  branding: { ...emptyProj.branding, showOutroCard: false },
};
const splitRes = splitClipAtTime(splitSource, 4);
assert.ok(splitRes, "Expected split to succeed inside clip");
assert.equal(splitRes.project.clips.length, 2);
assert.equal(splitRes.project.useManualTimeline, true);
assert.ok(Math.abs((splitRes.project.clips[0].durationSec ?? 0) - 4) < 0.05);
assert.ok(Math.abs((splitRes.project.clips[1].durationSec ?? 0) - 6) < 0.05);
assert.ok(Math.abs(splitRes.project.clips[1].trimStart - 4) < 0.1);

// 9. Speed, speed curves & reverse video time computation
const fastClip = { ...makeClip("v2", "video", 10), speed: 2, trimStart: 1 };
assert.ok(Math.abs(computeClipSourceVideoTime(fastClip, 2, 4) - 5) < 0.05);
const revClip = { ...makeClip("v3", "video", 10), reversed: true, trimStart: 1 };
assert.ok(computeClipSourceVideoTime(revClip, 0, 4) > computeClipSourceVideoTime(revClip, 3.5, 4));

// 10. Keyframe interpolation smoothly interpolates scale, position & opacity
const kfClip: StudioClip = {
  ...makeClip("kf1"),
  keyframes: [
    { id: "k1", timeRatio: 0, scale: 1, posX: 0, posY: 0, rotation: 0, opacity: 0.5 },
    { id: "k2", timeRatio: 1, scale: 2, posX: 0.2, posY: -0.2, rotation: 20, opacity: 1 },
  ],
};
const midKf = interpolateClipKeyframes(kfClip, 0.5);
assert.ok(Math.abs(midKf.scale - 1.5) < 0.01);
assert.ok(Math.abs(midKf.posX - 0.1) < 0.01);
assert.ok(Math.abs(midKf.rotation - 10) < 0.1);
assert.ok(Math.abs(midKf.opacity - 0.75) < 0.01);

// 11. Captions: auto-timing & SRT round-trip
const generatedCaps = autoTimeScriptToCaptions("Welcome to Be Beauty Bar\nBook your luxury set today", 10, 0);
assert.equal(generatedCaps.length, 2);
const srtText = exportCaptionsToSrt(generatedCaps);
const parsedCaps = parseSrtToCaptions(srtText);
assert.equal(parsedCaps.length, 2);
assert.equal(parsedCaps[0].text, "Welcome to Be Beauty Bar");

// 12. Synthesized SFX WAV library generates valid RIFF/WAVE blobs for all presets
assert.ok(SFX_PRESETS.length >= 8);
for (const preset of SFX_PRESETS) {
  const { blob, durationSec } = generateSfxWavBlob(preset.id);
  assert.ok(blob.size > 1000, `Expected non-empty WAV for ${preset.id}`);
  assert.ok(durationSec > 0.1);
}

console.log("All Content Studio + CapCut engine unit tests passed!");
