import assert from "node:assert/strict";
import test from "node:test";

import { cleanUsername } from "../src/features/friends/username.ts";

test("public handles normalize and reject unsuitable names", () => {
  assert.equal(cleanUsername(" @Duckman_7 "), "duckman_7");
  for (const invalid of ["ab", "7duck", "a space", "a@b", "a".repeat(25)]) {
    assert.throws(() => cleanUsername(invalid));
  }
});
