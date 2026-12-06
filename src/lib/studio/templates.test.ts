import assert from "node:assert/strict";
import {
  STUDIO_TEMPLATES,
  applyClipsToProjectSlots,
  applyCustomTemplatePreset,
  applyTemplateTimeline,
  applyTemplateToProject,
  buildCustomTemplatePresetFromProject,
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
  insertFreezeFrameAtTime,
  splitClipAtTime,
} from "./templates";
import { computeBrandCardAnchor, computeLogoRect } from "./renderer";
import {
  autoTimeScriptToCaptions,
  exportCaptionsToSrt,
  parseSrtToCaptions,
} from "./captions";
import { SFX_PRESETS, generateSfxWavBlob } from "./sfx";
import { reverseFloat32SamplesInPlace } from "./audio";
import {
  advancePlaybackTime,
  computePlayStartTime,
  resolvePlaybackRange,
} from "./playbackScope";
import { AUTO_EDIT_VIBES, buildAutoEditProject } from "./autoEdit";
import {
  MAX_STACKED_EFFECTS_PER_CLIP,
  getEffectsForRange,
  resolveEffectTargetRange,
  toggleColorGrade,
  toggleVideoEffectOnRange,
} from "./effectStack";
import {
  TIMELINE_MAX_ZOOM,
  TIMELINE_MIN_ZOOM,
  clampClipPan,
  clampTransformScale,
  computeAnchoredTimelineZoom,
  computePinchTwistDelta,
  computeTwoFingerMetrics,
  computeTwoFingerPanDelta,
  normalizeAngleDeg,
  snapAngleDeg,
} from "./gestures";
import {
  detectBeatGridFromChannelData,
  getTimelineBeatTimes,
  snapClipsToBeats,
} from "./beatSync";
import {
  extractLocationFromAddress,
  generateSalonSocialPack,
  inferServiceCategory,
} from "./captionHelper";
import {
  PLATFORM_EXPORT_PRESETS,
  prepareProjectForExport,
} from "./exportPresets";
import { generateQrMatrix, normalizeBookingUrlForQr } from "./qrCode";
import { detectFocalPointFromRgba } from "./smartReframe";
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

// 2. Default project builds a valid timeline even with zero clips and starts on the main stage (top-left logo visible at t=0)
const emptyProj = createDefaultProject({ brandName: "Be Beauty Bar", handle: "@bebeautybar" });
const emptyTimeline = computeTimeline(emptyProj);
assert.ok(emptyTimeline.totalDurationSec >= 5 && emptyTimeline.totalDurationSec <= 60);
assert.equal(emptyTimeline.fps, 30);
assert.equal(emptyTimeline.segments[0]?.kind, "empty", "Empty project should start on main stage at t=0 so top-left logo is visible immediately");
assert.equal(emptyProj.branding.showOutroCard, false, "New blank projects must not include an outro by default");
assert.ok(
  !emptyTimeline.segments.some((s) => s.kind === "outro"),
  "Empty default timeline must not include an outro segment"
);

// 3. Multi-clip sequencing creates non-zero clip segments + outro card when enabled
const multiProj = {
  ...emptyProj,
  branding: { ...emptyProj.branding, showOutroCard: true },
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

// 14. Template timelines build pre-timed placeholder slots, transitions, preset text & stay clean (no forced filters/effects)
for (const tpl of STUDIO_TEMPLATES) {
  assert.ok(tpl.slots.length >= 3, `Template ${tpl.id} should define at least 3 slots`);
  const built = applyTemplateTimeline(emptyProj, tpl.id);
  assert.equal(built.useManualTimeline, true);
  assert.equal(built.clips.length, tpl.slots.length);
  assert.ok(built.clips.every((c) => c.isPlaceholder), `All empty slots should be placeholders for ${tpl.id}`);
  assert.ok((built.textLayers ?? []).length >= 2, `Template ${tpl.id} should include preset text layers`);
  assert.equal((built.effects ?? []).length, 0, `Template ${tpl.id} should start without forced preset effects`);
  assert.equal(built.colorGrade, "natural", `Template ${tpl.id} should start with natural colorGrade`);
  assert.equal(built.branding.showShimmer, false, `Template ${tpl.id} should start with shimmer off`);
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

// 17. Booking End Card QR Code generator produces valid ISO/IEC 18004 matrices
assert.equal(normalizeBookingUrlForQr("bbbar.co.uk"), "https://bbbar.co.uk/book");
assert.equal(normalizeBookingUrlForQr("bbbar.co.uk/treatments"), "https://bbbar.co.uk/treatments");
assert.equal(normalizeBookingUrlForQr("https://bbbar.co.uk/book"), "https://bbbar.co.uk/book");
assert.equal(normalizeBookingUrlForQr(""), "https://bbbar.co.uk/book");

const shortQr = generateQrMatrix("https://bbbar.co.uk");
assert.ok(shortQr && shortQr.size >= 21 && shortQr.size % 4 === 1, "QR size should be 4*v + 17");
// Verify top-left, top-right, bottom-left 7x7 finder pattern outer rings are dark
assert.equal(shortQr.modules[0][0], true);
assert.equal(shortQr.modules[0][6], true);
assert.equal(shortQr.modules[6][0], true);
assert.equal(shortQr.modules[0][shortQr.size - 1], true);
assert.equal(shortQr.modules[shortQr.size - 1][0], true);
// Longer booking URL upgrades to higher version cleanly
const longQr = generateQrMatrix("https://bbbar.co.uk/book?service=biab-gel-nails&ref=instagram-reels-swansea");
assert.ok(longQr && longQr.size > shortQr.size, "Longer URL should use a higher QR version");

// 18. Beat-Sync engine detects synthetic periodic pulses & snaps clip durations to beats
{
  const sampleRate = 8000;
  const durationSec = 10;
  const samples = new Float32Array(sampleRate * durationSec);
  // Inject crisp 120 BPM (every 0.5s) bass-kick pulses
  for (let beat = 0; beat < 20; beat++) {
    const startIdx = Math.floor(beat * 0.5 * sampleRate);
    for (let k = 0; k < 240 && startIdx + k < samples.length; k++) {
      samples[startIdx + k] = Math.sin((2 * Math.PI * 100 * k) / sampleRate) * (1 - k / 240);
    }
  }
  const detected = detectBeatGridFromChannelData(samples, sampleRate, durationSec);
  assert.ok(
    detected.bpm !== null && detected.bpm >= 114 && detected.bpm <= 126,
    `Expected ~120 BPM from 0.5s pulses, got ${detected.bpm}`
  );
  assert.ok(detected.beatTimesSec.length >= 12, "Expected full beat grid");

  const musicWithGrid: StudioMusicTrack = {
    ...makeMusic(16, detected.bpm ?? 120),
    beatTimesSec: detected.beatTimesSec,
  };
  const projectWithMusic = {
    ...emptyProj,
    clips: [makeClip("b1"), makeClip("b2"), makeClip("b3")],
    music: musicWithGrid,
  };
  const timelineBeats = getTimelineBeatTimes(musicWithGrid, 10);
  assert.ok(timelineBeats.length >= 16, "Expected timeline beat markers");

  const snapped = snapClipsToBeats(projectWithMusic, 4);
  assert.ok(snapped, "Expected beat snap to succeed");
  assert.equal(snapped.snappedCount, 3);
  assert.equal(snapped.project.useManualTimeline, true);
  assert.ok(
    Math.abs((snapped.project.clips[1].durationSec ?? 0) - snapped.beatIntervalSec) < 0.1,
    `Clip duration (${snapped.project.clips[1].durationSec}) should match 4-beat step (${snapped.beatIntervalSec})`
  );
}

// 19. Smart Reframe: focal point shifts cover-crop window & saliency detector finds off-center subject
{
  const leftCrop = computeCoverCrop(1920, 1080, 1080, 1920, 0.1, 0.5);
  const rightCrop = computeCoverCrop(1920, 1080, 1080, 1920, 0.9, 0.5);
  assert.ok(leftCrop.sx < rightCrop.sx, "Focal X=0.1 should crop farther left than Focal X=0.9");
  assert.ok(leftCrop.sx >= 0 && rightCrop.sx + rightCrop.sw <= 1920 + 0.5);

  // Create synthetic 64x64 RGBA buffer with neutral dark background and bright warm subject in upper-right
  const w = 64;
  const h = 64;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 20;
    data[i * 4 + 1] = 22;
    data[i * 4 + 2] = 26;
    data[i * 4 + 3] = 255;
  }
  for (let y = 10; y < 26; y++) {
    for (let x = 42; x < 56; x++) {
      const idx = (y * w + x) * 4;
      // Warm skin-tone / salon highlight with edge texture
      data[idx] = (x + y) % 2 === 0 ? 225 : 195;
      data[idx + 1] = (x + y) % 2 === 0 ? 168 : 140;
      data[idx + 2] = 138;
      data[idx + 3] = 255;
    }
  }
  const focal = detectFocalPointFromRgba(data, w, h);
  assert.ok(focal.focalX > 0.58, `Expected focalX in right half, got ${focal.focalX}`);
  assert.ok(focal.focalY < 0.45, `Expected focalY in upper half, got ${focal.focalY}`);
}

// 20. One-Tap Auto-Edit builds paced montage, trims shaky video starts, keeps top-left logo & clean brand card
{
  assert.ok(AUTO_EDIT_VIBES.length >= 4);
  const clips = [
    makeClip("ae1", "video", 8),
    makeClip("ae2", "image", 0),
    makeClip("ae3", "video", 6),
  ];
  const res = buildAutoEditProject(emptyProj, {
    vibeId: "luxury-glow",
    clips,
    service: { id: "s1", name: "BIAB Gel Nails", category: "Nails", price: 38, durationMin: 60 },
    includeText: true,
    includeEffect: true,
    includeOutroQr: true,
  });
  assert.equal(res.clipCount, 3);
  assert.equal(res.project.useManualTimeline, true);
  assert.equal(res.project.showTemplateText, false, "Auto-Edit must keep legacy brand card off");
  assert.equal(res.project.branding.logoPosition, "top-left");
  assert.equal(res.project.branding.showOutroCard, true);
  assert.equal(res.project.branding.showOutroQr, true);
  assert.ok(res.project.clips[0].trimStart > 0, "Shaky start trim should be applied to long video clip");
  assert.ok((res.project.textLayers?.length ?? 0) >= 2, "Auto-Edit should add title & price text layers");
  assert.ok((res.project.effects?.length ?? 0) >= 1, "Auto-Edit should add a subtle hero finish effect");
}

// 21. Salon Caption, Hashtag & CTA Helper
{
  assert.equal(extractLocationFromAddress("42 Uplands Crescent, Swansea, SA2 0PG"), "Swansea");
  assert.equal(extractLocationFromAddress(""), "Swansea");
  assert.equal(
    inferServiceCategory({ name: "Russian Volume Lashes", category: "Eyes" }),
    "lashes"
  );
  assert.equal(inferServiceCategory({ name: "BIAB French Tips", category: "Nails" }), "nails");

  const pack = generateSalonSocialPack({
    category: "nails",
    tone: "luxury",
    location: "Swansea",
    brandName: "Be Beauty Bar",
    bookingUrl: "bbbar.co.uk",
    handle: "@bebeautybar",
    customNote: "2 slots left Friday",
    includeCta: true,
    includeHashtags: true,
  });
  assert.ok(pack.fullPost.includes("bbbar.co.uk"));
  assert.ok(pack.fullPost.includes("2 slots left Friday"));
  assert.ok(pack.fullPost.includes("#SwanseaNails") || pack.hashtags.some((h) => h.toLowerCase().includes("swansea")));

  const noTagsPack = generateSalonSocialPack({
    category: "brows",
    tone: "punchy",
    location: "Swansea",
    brandName: "Be Beauty Bar",
    bookingUrl: "bbbar.co.uk",
    includeCta: false,
    includeHashtags: false,
  });
  assert.ok(!noTagsPack.fullPost.includes("#"), "Hashtags should be omitted when includeHashtags is false");
}

// 22. Save as My Template & re-applying custom preset preserves style & branding while filling current clips
{
  const styled = {
    ...applyTemplateTimeline(emptyProj, "rose-glow"),
    aspectRatio: "4:5" as const,
    colorGrade: "warm-champagne" as const,
    branding: {
      ...emptyProj.branding,
      brandName: "Be Beauty Bar",
      showOutroQr: true,
      outroQrLabel: "Scan to book your nails",
    },
  };
  const preset = buildCustomTemplatePresetFromProject(styled, "My Friday Nail Style");
  assert.equal(preset.name, "My Friday Nail Style");
  assert.equal(preset.aspectRatio, "4:5");
  assert.equal(preset.colorGrade, "warm-champagne");

  const fresh = { ...emptyProj, clips: [makeClip("u1"), makeClip("u2")] };
  const applied = applyCustomTemplatePreset(fresh, preset);
  assert.equal(applied.aspectRatio, "4:5");
  assert.equal(applied.colorGrade, "warm-champagne");
  assert.equal(applied.branding.outroQrLabel, "Scan to book your nails");
  assert.equal(applied.clips[0].isPlaceholder, false);
  assert.equal(applied.clips[1].isPlaceholder, false);
}

// 23. Platform Export Presets & Export without music (keeps voiceovers & SFX, strips background music)
{
  assert.ok(PLATFORM_EXPORT_PRESETS.length >= 4);
  const projectWithAllAudio = {
    ...emptyProj,
    clips: [makeClip("e1", "video", 6)],
    music: makeMusic(15, 120),
    audioTracks: [
      {
        id: "vo-1",
        kind: "voiceover" as const,
        name: "Salon Voiceover",
        mimeType: "audio/webm",
        blob: new Blob(["vo"]),
        objectUrl: "blob:vo",
        sourceDuration: 5,
        durationSec: 5,
        startSec: 0,
        trimStart: 0,
        speed: 1,
        volume: 1,
        fadeInSec: 0.1,
        fadeOutSec: 0.2,
      },
      {
        id: "bg-2",
        kind: "music" as const,
        name: "Secondary Bed",
        mimeType: "audio/mpeg",
        blob: new Blob(["bg"]),
        objectUrl: "blob:bg",
        sourceDuration: 12,
        durationSec: 12,
        startSec: 0,
        trimStart: 0,
        speed: 1,
        volume: 0.5,
        fadeInSec: 0.2,
        fadeOutSec: 0.2,
      },
      {
        id: "sfx-1",
        kind: "sfx" as const,
        name: "Whoosh",
        mimeType: "audio/wav",
        blob: new Blob(["sfx"]),
        objectUrl: "blob:sfx",
        sourceDuration: 0.6,
        durationSec: 0.6,
        startSec: 1.5,
        trimStart: 0,
        speed: 1,
        volume: 0.8,
        fadeInSec: 0,
        fadeOutSec: 0,
      },
    ],
  };

  const withMusic = prepareProjectForExport(projectWithAllAudio, { excludeMusic: false });
  assert.ok(withMusic.music, "Music should remain when excludeMusic is false");
  assert.equal(withMusic.audioTracks?.length, 3);

  const withoutMusic = prepareProjectForExport(projectWithAllAudio, { excludeMusic: true });
  assert.equal(withoutMusic.music, null, "Primary music track must be stripped when excludeMusic is true");
  assert.equal(withoutMusic.audioTracks?.length, 2, "Music audioTracks should be removed while keeping voiceover & SFX");
  assert.deepEqual(
    withoutMusic.audioTracks?.map((t) => t.kind),
    ["voiceover", "sfx"]
  );
  // Original project must not be mutated
  assert.ok(projectWithAllAudio.music, "Original project music must remain intact");
}

// 24. Clean defaults & naked newly added clips
{
  assert.equal(emptyProj.colorGrade, "natural", "New projects start with natural colorGrade");
  assert.equal(emptyProj.branding.showShimmer, false, "New projects start with shimmer off");
  assert.equal(emptyProj.branding.showOutroCard, false, "New projects start without an outro card");
  assert.equal(emptyProj.transition, "none", "New projects start with cut/no forced transition");
  assert.equal((emptyProj.effects ?? []).length, 0, "New projects start with zero video effects");

  const plainAdd = applyClipsToProjectSlots(emptyProj, [makeClip("raw-1", "video", 5)]);
  assert.equal(plainAdd.project.clips[0].transitionIn, "none", "Appended clip stays naked with no transition");
  assert.equal(plainAdd.project.clips[0].transitionDurationSec, 0);

  // Auto-Edit with default options keeps clean colorGrade and adds no effects unless opted in
  const cleanAuto = buildAutoEditProject(emptyProj, {
    vibeId: "luxury-glow",
    clips: [makeClip("c1", "video", 5), makeClip("c2", "image", 0)],
  });
  assert.equal(cleanAuto.project.colorGrade, "natural");
  assert.equal((cleanAuto.project.effects ?? []).length, 0);
}

// 25. Effect stacking (toggle off, no duplicates, max 3 per clip, conflict replacement) & filter toggle
{
  const clipRange1 = { startSec: 0, endSec: 4, label: "Clip 1", clipId: "c1", clipIndex: 0 };
  const clipRange2 = { startSec: 4, endSec: 8, label: "Clip 2", clipId: "c2", clipIndex: 1 };

  const r1 = toggleVideoEffectOnRange(emptyProj, "sparkle-stars", "Sparkle Stars", clipRange1);
  assert.equal(r1.action, "added");
  assert.equal((r1.project.effects ?? []).length, 1);

  // Re-tapping same effect on overlapping clip toggles it OFF (never duplicates)
  const toggledOff = toggleVideoEffectOnRange(r1.project, "sparkle-stars", "Sparkle Stars", clipRange1);
  assert.equal(toggledOff.action, "removed");
  assert.equal((toggledOff.project.effects ?? []).length, 0);

  // Stack up to MAX_STACKED_EFFECTS_PER_CLIP (3) distinct effects on a clip
  const r2 = toggleVideoEffectOnRange(r1.project, "dreamy-glow", "Dreamy Glow", clipRange1);
  assert.equal(r2.action, "added");
  const r3 = toggleVideoEffectOnRange(r2.project, "vhs", "VHS Retro", clipRange1);
  assert.equal(r3.action, "added");
  assert.equal((r3.project.effects ?? []).length, MAX_STACKED_EFFECTS_PER_CLIP);

  // 4th non-conflicting effect hits cap
  const r4 = toggleVideoEffectOnRange(r3.project, "film-grain", "Film Grain", clipRange1);
  assert.equal(r4.action, "limit-reached");
  assert.equal((r4.project.effects ?? []).length, MAX_STACKED_EFFECTS_PER_CLIP);

  // Conflicting effect replaces its sibling even at cap (bw-film replaces vhs)
  const rConflict = toggleVideoEffectOnRange(r3.project, "bw-film", "B&W Film", clipRange1);
  assert.equal(rConflict.action, "replaced");
  assert.equal((rConflict.project.effects ?? []).length, MAX_STACKED_EFFECTS_PER_CLIP);
  assert.ok((rConflict.project.effects ?? []).some((e) => e.type === "bw-film"));
  assert.ok(!(rConflict.project.effects ?? []).some((e) => e.type === "vhs"));

  // Effects on a non-overlapping second clip stack independently
  const secondClip = toggleVideoEffectOnRange(rConflict.project, "light-leak", "Light Leak", clipRange2);
  assert.equal(secondClip.action, "added");
  assert.equal(getEffectsForRange(secondClip.project.effects, 0, 4).length, 3);
  assert.equal(getEffectsForRange(secondClip.project.effects, 4, 8).length, 1);

  // Target range resolution uses selected clip
  const twoClipProj = {
    ...emptyProj,
    useManualTimeline: true,
    clips: [makeClip("a1", "video", 3), makeClip("a2", "video", 4)],
  };
  const twoTl = computeTimeline(twoClipProj);
  const target = resolveEffectTargetRange(twoClipProj, twoTl, { kind: "clip", id: "a2" }, 0);
  assert.equal(target.clipId, "a2");
  assert.ok(Math.abs(target.startSec - 3) < 0.05);

  // Filter toggle: tapping active filter turns it OFF to natural; tapping another replaces it
  assert.equal(toggleColorGrade("natural", "rose-film"), "rose-film");
  assert.equal(toggleColorGrade("rose-film", "rose-film"), "natural");
  assert.equal(toggleColorGrade("rose-film", "warm-champagne"), "warm-champagne");
}

// 26. Two-finger pinch zoom & twist rotate gesture math
{
  // Angle normalization & wraparound
  assert.equal(normalizeAngleDeg(0), 0);
  assert.equal(normalizeAngleDeg(360), 0);
  assert.equal(normalizeAngleDeg(270), -90);
  assert.equal(normalizeAngleDeg(-270), 90);
  assert.equal(normalizeAngleDeg(180), 180);

  // Cardinal snapping within ±4°
  assert.deepEqual(snapAngleDeg(3, 4), { angle: 0, snapped: true });
  assert.deepEqual(snapAngleDeg(88, 4), { angle: 90, snapped: true });
  assert.deepEqual(snapAngleDeg(-93, 4), { angle: -90, snapped: true });
  assert.deepEqual(snapAngleDeg(178, 4), { angle: 180, snapped: true });
  assert.deepEqual(snapAngleDeg(45, 4), { angle: 45, snapped: false });

  // Pinch + twist across ±180° boundary
  const startM = computeTwoFingerMetrics({ x: 100, y: 100 }, { x: 200, y: 100 }); // dist=100, angle=0
  const rot90M = computeTwoFingerMetrics({ x: 150, y: 0 }, { x: 150, y: 200 }); // dist=200, angle=90
  const delta = computePinchTwistDelta(startM, rot90M);
  assert.ok(Math.abs(delta.scaleFactor - 2) < 0.01);
  assert.ok(Math.abs(delta.deltaAngleDeg - 90) < 0.01);

  // Two-finger pan follows midpoint slide
  const panStart = computeTwoFingerMetrics({ x: 100, y: 100 }, { x: 200, y: 100 });
  const panMoved = computeTwoFingerMetrics({ x: 140, y: 130 }, { x: 240, y: 130 });
  const pan = computeTwoFingerPanDelta(panStart, panMoved);
  assert.ok(Math.abs(pan.deltaX - 40) < 0.01);
  assert.ok(Math.abs(pan.deltaY - 30) < 0.01);
  assert.equal(clampClipPan(1.5), 1);
  assert.equal(clampClipPan(-2), -1);
  assert.equal(clampClipPan(0.2555), 0.256);

  // Scale clamping
  assert.equal(clampTransformScale(10, 0.25, 4), 4);
  assert.equal(clampTransformScale(0.05, 0.25, 4), 0.25);

  // Anchored timeline zoom keeps timestamp under fingers fixed
  const oldZoom = 56;
  const scrollLeft = 100;
  const anchorViewportX = 200;
  const leftGutter = 62;
  const oldTimeAtAnchor = (scrollLeft + anchorViewportX - leftGutter) / oldZoom;
  const zoomed = computeAnchoredTimelineZoom({
    oldZoom,
    targetZoom: 112,
    scrollLeft,
    anchorViewportX,
    leftGutter,
  });
  assert.equal(zoomed.zoom, 112);
  const newTimeAtAnchor = (zoomed.scrollLeft + anchorViewportX - leftGutter) / zoomed.zoom;
  assert.ok(
    Math.abs(newTimeAtAnchor - oldTimeAtAnchor) < 0.01,
    `Anchor time drifted: ${oldTimeAtAnchor} -> ${newTimeAtAnchor}`
  );
  // Clamps to TIMELINE_MIN_ZOOM / TIMELINE_MAX_ZOOM
  assert.equal(
    computeAnchoredTimelineZoom({ oldZoom, targetZoom: 5, scrollLeft: 0, anchorViewportX: 100, leftGutter }).zoom,
    TIMELINE_MIN_ZOOM
  );
  assert.equal(
    computeAnchoredTimelineZoom({ oldZoom, targetZoom: 999, scrollLeft: 0, anchorViewportX: 100, leftGutter }).zoom,
    TIMELINE_MAX_ZOOM
  );
}

// 27. Reverse clip video timing & reversed audio samples
{
  const revClip = { ...makeClip("rev1", "video", 6), trimStart: 1, durationSec: 4, reversed: true };
  const tStart = computeClipSourceVideoTime(revClip, 0, 4);
  const tMid = computeClipSourceVideoTime(revClip, 2, 4);
  const tEnd = computeClipSourceVideoTime(revClip, 4, 4);
  assert.ok(tStart > tMid && tMid > tEnd, `Reversed timestamps must decrease monotonically: ${tStart} -> ${tMid} -> ${tEnd}`);
  assert.ok(Math.abs(tStart - 5) < 0.05 && Math.abs(tEnd - 1) < 0.05);

  const samples = new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5]);
  reverseFloat32SamplesInPlace(samples);
  assert.deepEqual(Array.from(samples).map((v) => Number(v.toFixed(1))), [0.5, 0.4, 0.3, 0.2, 0.1]);
}

// 27b. Freeze inserts a short still at playhead — does NOT duplicate the whole clip
{
  const src = {
    ...createDefaultProject(),
    useManualTimeline: true,
    branding: { ...createDefaultProject().branding, showOutroCard: false },
    clips: [{ ...makeClip("fz1", "video", 8), durationSec: 6, trimStart: 0 }],
  };
  const still: StudioClip = {
    ...makeClip("freeze-still", "image", 0),
    id: "freeze-still",
    durationSec: 2,
    name: "Freeze 2.0s",
  };
  const frozen = insertFreezeFrameAtTime(src, 2, still);
  assert.ok(frozen, "freeze at mid-clip should succeed");
  assert.equal(frozen!.freezeClipId, "freeze-still");
  assert.equal(frozen!.project.clips.length, 3, "left + freeze still + right");
  assert.equal(frozen!.project.clips[1].id, "freeze-still");
  assert.equal(frozen!.project.clips[1].kind, "image");
  assert.ok(Math.abs((frozen!.project.clips[1].durationSec ?? 0) - 2) < 0.05);
  assert.ok(Math.abs((frozen!.project.clips[0].durationSec ?? 0) - 2) < 0.05);
  assert.ok(Math.abs((frozen!.project.clips[2].durationSec ?? 0) - 4) < 0.05);
  assert.notEqual(frozen!.project.clips[2].id, "fz1"); // right half is a new id, not a full copy of source
}

// 28. Selection-scoped playback range, start time, stop-at-outPoint, loop, and full-project override
{
  const p = createDefaultProject();
  p.useManualTimeline = true;
  p.clips = [makeClip("s1", "video", 3), makeClip("s2", "video", 4)];
  const tl = computeTimeline(p);

  const fullRange = resolvePlaybackRange(p, tl, { kind: "none" }, false);
  assert.equal(fullRange.isScoped, false);
  assert.equal(fullRange.startSec, 0);
  assert.ok(fullRange.endSec >= 6.9);

  const clip2Range = resolvePlaybackRange(p, tl, { kind: "clip", id: "s2" }, false);
  assert.equal(clip2Range.isScoped, true);
  assert.ok(Math.abs(clip2Range.startSec - 3) < 0.05);
  assert.ok(Math.abs(clip2Range.endSec - 7) < 0.05);

  const forcedFull = resolvePlaybackRange(p, tl, { kind: "clip", id: "s2" }, true);
  assert.equal(forcedFull.isScoped, false);
  assert.equal(forcedFull.startSec, 0);

  // Starting outside selection jumps to selection startSec
  assert.equal(computePlayStartTime(0.5, clip2Range), clip2Range.startSec);
  // Starting inside selection resumes from playhead
  assert.equal(computePlayStartTime(4.2, clip2Range), 4.2);
  // Starting at/past endSec jumps back to startSec
  assert.equal(computePlayStartTime(clip2Range.endSec, clip2Range), clip2Range.startSec);

  // Non-looping scoped playback stops cleanly at outPoint
  const endStep = advancePlaybackTime(clip2Range.endSec - 0.02, 0.05, clip2Range, false);
  assert.equal(endStep.shouldPause, true);
  assert.equal(endStep.nextTime, clip2Range.endSec);

  // Looping scoped playback wraps back to inPoint and keeps overshoot (continuous loop)
  const loopStep = advancePlaybackTime(clip2Range.endSec - 0.02, 0.05, clip2Range, true);
  assert.equal(loopStep.shouldPause, false);
  assert.equal(loopStep.looped, true);
  assert.ok(
    Math.abs(loopStep.nextTime - (clip2Range.startSec + 0.03)) < 0.0001,
    `expected continuous wrap with overshoot, got ${loopStep.nextTime}`
  );

  // Outro selection scopes playback to the outro segment when present
  const withOutro = {
    ...p,
    branding: { ...p.branding, showOutroCard: true },
  };
  const tlOutro = computeTimeline(withOutro);
  const outroRange = resolvePlaybackRange(withOutro, tlOutro, { kind: "outro" }, false);
  assert.equal(outroRange.isScoped, true);
  assert.equal(outroRange.label, "Outro");
  assert.ok(outroRange.endSec > outroRange.startSec);
}

console.log("All Content Studio + CapCut engine unit tests passed!");
