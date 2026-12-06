import assert from "node:assert/strict";
import {
  applySectionEditAction,
  buildSelectedSectionEdits,
} from "./sectionEdits";
import { computeTimeline, createDefaultProject } from "./templates";
import type { StudioClip } from "./types";

function makeClip(id: string): StudioClip {
  return {
    id,
    kind: "video",
    name: id,
    mimeType: "video/mp4",
    blob: new Blob([]),
    objectUrl: "",
    width: 1080,
    height: 1920,
    sourceDuration: 6,
    trimStart: 0,
    durationSec: 4,
    motion: "static",
    reversed: true,
    speed: 1.5,
    transitionIn: "crossfade",
    animIn: "fade-in",
    colorGrade: "warm-champagne",
    scale: 1.2,
    posX: 0.1,
  };
}

{
  const project = createDefaultProject();
  project.useManualTimeline = true;
  project.clips = [makeClip("a")];
  const tl = computeTimeline(project);
  const edits = buildSelectedSectionEdits(project, tl, { kind: "clip", id: "a" });
  const ids = edits.map((e) => e.id);
  assert.ok(ids.includes("reverse"));
  assert.ok(ids.includes("speed"));
  assert.ok(ids.includes("transition"));
  assert.ok(ids.includes("anim-in"));
  assert.ok(ids.includes("clip-filter"));
  assert.ok(ids.includes("transform"));

  const cleared = applySectionEditAction(project, "a", "reverse", "remove");
  assert.ok(cleared);
  assert.equal(cleared!.clips[0].reversed, false);
}

console.log("sectionEdits.test.ts: ok");
