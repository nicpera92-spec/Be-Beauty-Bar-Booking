import assert from "node:assert/strict";
import { computeClipEdgeTrim, MIN_CLIP_DURATION_SEC } from "./clipTrim";

const video = {
  kind: "video" as const,
  trimStart: 1,
  durationSec: 4,
  sourceDuration: 10,
  speed: 1,
};

{
  const right = computeClipEdgeTrim(video, "right", -1, 4);
  assert.ok(right);
  assert.equal(right!.durationSec, 3);
  assert.equal(right!.trimStart, undefined);
}

{
  const left = computeClipEdgeTrim(video, "left", 1, 4);
  assert.ok(left);
  assert.equal(left!.trimStart, 2);
  assert.equal(left!.durationSec, 3);
}

{
  const tooSmall = computeClipEdgeTrim(video, "right", -10, 4);
  assert.ok(tooSmall);
  assert.equal(tooSmall!.durationSec, MIN_CLIP_DURATION_SEC);
}

{
  const image = {
    kind: "image" as const,
    trimStart: 0,
    durationSec: 2,
    sourceDuration: 0,
    speed: 1,
  };
  const leftImg = computeClipEdgeTrim(image, "left", 0.5, 2);
  assert.ok(leftImg);
  assert.equal(leftImg!.durationSec, 1.5);
  assert.equal(leftImg!.trimStart, undefined);
}

console.log("clipTrim.test.ts: ok");
