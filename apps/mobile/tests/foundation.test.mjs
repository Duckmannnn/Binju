import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url)),
);
const appJson = JSON.parse(
  readFileSync(new URL("../app.json", import.meta.url)),
);

test("the app boots through Expo Router under the Binju identity", () => {
  assert.equal(packageJson.main, "expo-router/entry");
  assert.equal(appJson.expo.name, "Binju");
  assert.equal(appJson.expo.slug, "binju");
});
