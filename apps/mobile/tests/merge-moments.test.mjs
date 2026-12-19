import assert from "node:assert/strict";
import test from "node:test";
import { mergeMoments } from "../src/features/friends/mergeMoments.ts";
test("private saves and shares interleave by feed time with stable page boundaries", () => {
  const a = {
    id: "a",
    created_at: "2026-12-01T00:00:00.123451Z",
    shared_at: null,
  };
  const b = { ...a, id: "b", shared_at: "2026-12-01T00:00:00.123450Z" };
  const c = { ...a, id: "c" };
  assert.deepEqual(mergeMoments([b], [c, a], 2), [c, a]);
  assert.deepEqual(mergeMoments([b], [a], 2), [a, b]);
  assert.deepEqual(mergeMoments([b], [{ ...a, id: "b" }], 2), [b]);
});
