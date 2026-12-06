import assert from "node:assert/strict";
import {
  dropIndexFromTrackXZoomed,
  reorderClipsById,
  dropIndicatorX,
} from "./timelineReorder";

const clips = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
const segs = [
  { clipId: "a", clipIndex: 0, startSec: 0, endSec: 2 },
  { clipId: "b", clipIndex: 1, startSec: 2, endSec: 4 },
  { clipId: "c", clipIndex: 2, startSec: 4, endSec: 6 },
  { clipId: "d", clipIndex: 3, startSec: 6, endSec: 8 },
];
const zoom = 50; // 100px per 2s clip

{
  const next = reorderClipsById(clips, "a", 2);
  assert.deepEqual(
    next?.map((c) => c.id),
    ["b", "c", "a", "d"]
  );
}

{
  const next = reorderClipsById(clips, "d", 0);
  assert.deepEqual(
    next?.map((c) => c.id),
    ["d", "a", "b", "c"]
  );
}

assert.equal(reorderClipsById(clips, "b", 1), null);
assert.equal(reorderClipsById(clips, "missing", 0), null);

// Finger over mid of C while dragging A → insert before C among others = index 1 → final [b,a,c,d]?
// others = b,c,d mids at 150, 250, 350. Finger at 240 → before c (250) → insertAmongOthers=1 → [b,a,c,d]
assert.equal(dropIndexFromTrackXZoomed(240, segs, "a", zoom), 1);

// Finger past D mid while dragging A → insert at end
assert.equal(dropIndexFromTrackXZoomed(400, segs, "a", zoom), 3);

// Finger at start while dragging D → index 0
assert.equal(dropIndexFromTrackXZoomed(10, segs, "d", zoom), 0);

// Backward: drag C left before B (finger over A's right / B's left mid)
assert.equal(dropIndexFromTrackXZoomed(140, segs, "c", zoom), 1);
const movedBack = reorderClipsById(clips, "c", 1);
assert.deepEqual(
  movedBack?.map((c) => c.id),
  ["a", "c", "b", "d"]
);

// Backward to start: drag D all the way left
assert.equal(dropIndexFromTrackXZoomed(20, segs, "d", zoom), 0);

assert.ok(dropIndicatorX(segs, 0, "a", zoom) === 2 * zoom || dropIndicatorX(segs, 0, "a", zoom) === 100);
assert.equal(dropIndicatorX(segs, 0, "a", zoom), 2 * zoom); // first other (b) start

console.log("timelineReorder.test.ts: ok");
