import assert from "node:assert/strict";
import {
  STUDIO_TEMPLATES,
  applyClipsToProjectSlots,
  applyTemplateTimeline,
  applyTemplateToProject,
  clearTemplateSlot,
  computeClipSourceVideoTime,
  computeCoverCrop,
  computeTimeline,
  createDefaultProject,
  fillTemplateSlot,
  getDimensionsForAspect,
  getTemplateTotalDuration,
  interpolateClipKeyframes,
  resolveTargetDuration,
  splitClipAtTime,
} from "./templates";
import { computeBrandCardAnchor, computeLogoRect } from "./renderer";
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

// 13. New projects start with top-left logo ON and brand card text overlay OFF
assert.equal(emptyProj.showTemplateText, false, "Brand card text overlay should default to off");
assert.equal(emptyProj.branding.logoPosition, "top-left", "Default logo position should be top-left");

// 14. Template timelines build pre-timed placeholder slots, transitions, preset text & effects
for (const tpl of STUDIO_TEMPLATES) {
  assert.ok(tpl.slots.length >= 3, `Template ${tpl.id} should define at least 3 slots`);
  const built = applyTemplateTimeline(emptyProj, tpl.id);
  assert.equal(built.useManualTimeline, true);
  assert.equal(built.clips.length, tpl.slots.length);
  assert.ok(built.clips.every((c) => c.isPlaceholder), `All empty slots should be placeholders for ${tpl.id}`);
  assert.ok((built.textLayers ?? []).length >= 2, `Template ${tpl.id} should include preset text layers`);
  assert.ok((built.effects ?? []).length >= 1, `Template ${tpl.id} should include preset effects`);
  const tl = computeTimeline(built);
  assert.ok(
    Math.abs(tl.totalDurationSec - getTemplateTotalDuration(tpl)) < 0.25,
    `Computed duration should match template total for ${tpl.id}`
  );
}

// 15. Filling slots preserves timing & transitions, auto-fits short/long video, and clearing resets slot
const tplProj = applyTemplateTimeline(emptyProj, "midnight-editorial");
const slot0 = tplProj.clips[0];
const slot1 = tplProj.clips[1];
const longVideo = makeClip("vid-long", "video", 14);
const shortVideo = makeClip("vid-short", "video", 1.5);
const photo = makeClip("img-1", "image", 0);

const filledLong = fillTemplateSlot(slot0, longVideo);
assert.equal(filledLong.isPlaceholder, false);
assert.equal(filledLong.durationSec, slot0.durationSec);
assert.equal(filledLong.transitionIn, slot0.transitionIn);
assert.equal(filledLong.speed, 1);

const filledShort = fillTemplateSlot(slot1, shortVideo);
assert.equal(filledShort.isPlaceholder, false);
assert.equal(filledShort.durationSec, slot1.durationSec);
assert.ok((filledShort.speed ?? 1) < 1 && (filledShort.speed ?? 1) >= 0.5, "Short video slows smoothly to fit slot");

// Batch filling fills empty slots in sequence and appends overflow
const batchRes = applyClipsToProjectSlots(
  tplProj,
  [photo, longVideo, shortVideo, makeClip("img-4"), makeClip("img-extra")],
  slot1.id
);
assert.equal(batchRes.filledCount, 4, "Should fill all 4 template slots");
assert.equal(batchRes.appendedCount, 1, "Should append 1 leftover clip");
assert.equal(batchRes.project.clips.length, 5);
assert.equal(batchRes.project.clips[1].id, slot1.id, "Targeted slot should keep its slot ID");
assert.equal(batchRes.project.clips[1].isPlaceholder, false);
assert.equal(batchRes.project.clips[1].transitionIn, slot1.transitionIn);

// Clearing a filled slot reverts it to an empty placeholder keeping timing & transition
const cleared = clearTemplateSlot(batchRes.project.clips[1]);
assert.equal(cleared.isPlaceholder, true);
assert.equal(cleared.durationSec, slot1.durationSec);
assert.equal(cleared.transitionIn, slot1.transitionIn);
assert.equal(cleared.slotLabel, slot1.slotLabel);

// 16. Logo corner placements & Brand Card positioning respect safe areas and avoid collisions
const tlLogo = computeLogoRect("top-left", 500, 500, 1080, 1920, 1, false);
const trLogo = computeLogoRect("top-right", 500, 500, 1080, 1920, 1, false);
const blLogo = computeLogoRect("bottom-left", 500, 500, 1080, 1920, 1, false);
const brLogo = computeLogoRect("bottom-right", 500, 500, 1080, 1920, 1, false);
assert.ok(tlLogo && trLogo && blLogo && brLogo, "All 4 corner logo rects should compute");
assert.ok(tlLogo.x >= 50 && tlLogo.y >= 80, "Top-left logo should respect safe margins");
assert.ok(trLogo.x > 800 && trLogo.x + trLogo.drawW <= 1030, "Top-right logo inside right safe margin");
assert.ok(blLogo.x === tlLogo.x && blLogo.y > 1500, "Bottom-left logo aligned to left bottom safe area");
assert.ok(brLogo.x === trLogo.x && brLogo.y === blLogo.y, "Bottom-right logo aligned to right bottom safe area");
assert.equal(computeLogoRect("hidden", 500, 500, 1080, 1920, 1, false), null);

const topCardWithLogo = computeBrandCardAnchor("top-left", undefined, undefined, "top-left", true, 1080, 1920, 600, 300);
const topCardNoLogo = computeBrandCardAnchor("top-left", undefined, undefined, "hidden", false, 1080, 1920, 600, 300);
assert.ok(topCardWithLogo.topY > topCardNoLogo.topY, "Brand card at top-left should shift down below top-left logo");
assert.equal(topCardWithLogo.align, "left");

const midCard = computeBrandCardAnchor("middle", undefined, undefined, "top-left", true, 1080, 1920, 700, 320);
assert.equal(midCard.align, "center");
assert.ok(Math.abs(midCard.topY - (1920 - 320) / 2) < 2, "Middle brand card should center vertically");

const customCard = computeBrandCardAnchor("custom", 0.3, 0.4, "top-left", true, 1080, 1920, 400, 200);
assert.ok(customCard.topY > 500 && customCard.topY < 800, "Custom dragged brand card should track Y anchor");

console.log("All Content Studio + CapCut engine unit tests passed!");
