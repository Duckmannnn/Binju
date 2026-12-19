import assert from "node:assert/strict";
import test from "node:test";
import {
  nextMomentIndex,
  opensMoments,
} from "../src/features/friends/momentSwipe.ts";

test("Capture settles back on a short or canceled pull and opens on a drag or flick", () => {
  for (const height of [460, 770]) {
    assert.equal(opensMoments(0.05, 0, height, false), false);
    assert.equal(opensMoments(0.4, 0, height, false), true);
    assert.equal(opensMoments(0.05, 1500, height, false), false);
    assert.equal(opensMoments(0.05, -1500, height, false), true);
    assert.equal(opensMoments(0.9, -1500, height, true), false);
  }
});

test("one swipe moves one frame at most and a canceled gesture keeps the photo", () => {
  assert.equal(nextMomentIndex(2, 8, 2.05, 0, 600, false), 2);
  assert.equal(nextMomentIndex(2, 8, 2.95, -3900, 600, false), 3);
  assert.equal(nextMomentIndex(2, 8, 1.54, 0, 600, false), 1);
  assert.equal(nextMomentIndex(2, 8, 2.95, -3900, 600, true), 2);
});

test("a flick cannot wrap around either end of the feed", () => {
  assert.equal(nextMomentIndex(0, 3, 0, 2200, 600, false), 0);
  assert.equal(nextMomentIndex(3, 3, 3, -2200, 600, false), 3);
  assert.equal(nextMomentIndex(0, 0, 0, -2200, 600, false), 0);
});
