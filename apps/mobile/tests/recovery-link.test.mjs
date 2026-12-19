import assert from "node:assert/strict";
import test from "node:test";

import { recoveryTokenFromLink } from "../src/features/account/recoveryLink.ts";

const project = "https://sample-project.supabase.co";

test("a recovery link must belong to this project and contain a recovery token", () => {
  const link = `${project}/auth/v1/verify?token=one-time-hash&type=recovery&redirect_to=https%3A%2F%2Fexample.com`;
  assert.equal(recoveryTokenFromLink(link, project), "one-time-hash");
  assert.throws(() =>
    recoveryTokenFromLink(
      link.replace("sample-project", "other-project"),
      project,
    ),
  );
  assert.throws(() =>
    recoveryTokenFromLink(
      link.replace("type=recovery", "type=signup"),
      project,
    ),
  );
  assert.throws(() =>
    recoveryTokenFromLink(link.replace("token=one-time-hash", ""), project),
  );
  assert.throws(() => recoveryTokenFromLink("not a link", project));
});
