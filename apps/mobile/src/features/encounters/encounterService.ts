import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";

import {
  currentUserId,
  encounterWasSaved,
  removeEncounterImage,
  saveEncounterRows,
  setEncounterSharing,
  signedEncounterImage,
  uploadEncounterImage,
} from "./encounterRepository";
import type { EncounterInput, SaveAttempt } from "./types";

const maxBytes = 10 * 1024 * 1024;

export async function prepareEncounter(
  input: EncounterInput,
): Promise<SaveAttempt> {
  const animalLabel = input.animalLabel.trim();
  if (!animalLabel || animalLabel.length > 60) {
    throw new Error("Give this encounter a name (up to 60 characters).");
  }
  const observed = new Date(input.observedAt);
  if (
    Number.isNaN(observed.getTime()) ||
    observed.getTime() > Date.now() + 60_000
  ) {
    throw new Error(
      "Choose a valid observation time that is not in the future.",
    );
  }

  const ownerId = await currentUserId();
  if (!ownerId) throw new Error("Sign in before saving this encounter.");

  const longSide = Math.max(input.photo.width, input.photo.height);
  const context = ImageManipulator.manipulate(input.photo.uri);
  if (longSide > 2048) {
    context.resize(
      input.photo.width >= input.photo.height
        ? { width: 2048, height: null }
        : { width: null, height: 2048 },
    );
  }
  const image = await context.renderAsync();
  const result = await image.saveAsync({
    compress: 0.82,
    format: SaveFormat.JPEG,
  });
  const imageBytes =
    Platform.OS === "web"
      ? await (await fetch(result.uri)).arrayBuffer()
      : await new File(result.uri).arrayBuffer();
  if (!imageBytes.byteLength || imageBytes.byteLength > maxBytes) {
    throw new Error("This photo is too large to save. Choose another one.");
  }

  const encounterId = Crypto.randomUUID();
  const mediaId = Crypto.randomUUID();
  return {
    encounterId,
    mediaId,
    ownerId,
    objectPath: `${ownerId}/${encounterId}/${mediaId}.jpg`,
    imageBytes,
    animalLabel,
    animalKind: input.animalKind,
    observedAt: observed.toISOString(),
    mediaSource: input.photo.source,
  };
}

export type SaveStage = "uploading" | "recording" | "confirming" | "sharing";

export async function savePreparedEncounter(
  attempt: SaveAttempt,
  onStage?: (stage: SaveStage) => void,
  shareWithFriends = false,
) {
  if ((await currentUserId()) !== attempt.ownerId) {
    throw new Error(
      "The signed-in account changed. Retake or choose this photo again.",
    );
  }
  onStage?.("uploading");
  await uploadEncounterImage(attempt);
  onStage?.("recording");
  try {
    await saveEncounterRows(attempt);
  } catch (saveError) {
    // A lost response can happen after Postgres committed. Check before retrying.
    let committed: boolean;
    try {
      committed = await encounterWasSaved(attempt);
    } catch {
      throw new Error(
        "Could not confirm the save. Check your connection and tap Try again.",
      );
    }
    if (!committed) {
      try {
        await removeEncounterImage(attempt.objectPath);
      } catch {
        // Keep the same attempt/path; the next tap can reuse or clean it up.
      }
      throw saveError;
    }
  }
  // Require an authorized private photo URL before reporting success.
  onStage?.("confirming");
  await signedEncounterImage(attempt.objectPath);
  if (!shareWithFriends) return "private";
  // The photo is durable now. Never retry an upload because the visibility
  // update failed or its response was lost. The album reads back actual state.
  onStage?.("sharing");
  try {
    return await setEncounterSharing(attempt.encounterId, true);
  } catch {
    return "unknown";
  }
}
