import { isAuthSessionMissingError } from "@supabase/supabase-js";

import { getSupabaseClient } from "../../shared/supabase/client";
import type {
  AnimalKind,
  MediaSource,
  SaveAttempt,
  SavedEncounter,
} from "./types";

const bucket = "encounter-images";

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase is not connected on this device.");
  return client;
}

export async function currentUserId() {
  const { data, error } = await requireClient().auth.getUser();
  if (error && isAuthSessionMissingError(error)) return null;
  if (error) throw error;
  return data.user?.id ?? null;
}

export async function uploadEncounterImage(attempt: SaveAttempt) {
  const { error } = await requireClient()
    .storage.from(bucket)
    .upload(attempt.objectPath, attempt.imageBytes, {
      contentType: "image/jpeg",
      upsert: false,
    });
  // A retry can see the object uploaded by the previous request. This path is
  // made from fresh UUIDs and is never reused for another encounter.
  if (error && String(error.statusCode) !== "409") throw error;
}

export async function saveEncounterRows(attempt: SaveAttempt) {
  const { error } = await requireClient().rpc("save_private_encounter", {
    p_encounter_id: attempt.encounterId,
    p_media_id: attempt.mediaId,
    p_animal_label: attempt.animalLabel,
    p_animal_kind: attempt.animalKind,
    p_observed_at: attempt.observedAt,
    p_object_path: attempt.objectPath,
    p_media_source: attempt.mediaSource,
    p_byte_size: attempt.imageBytes.byteLength,
  });
  if (error) throw error;
}

export async function encounterWasSaved(attempt: SaveAttempt) {
  const { data, error } = await requireClient()
    .from("media")
    .select("id, object_path")
    .eq("encounter_id", attempt.encounterId)
    .maybeSingle();
  if (error) throw error;
  return (
    data?.id === attempt.mediaId && data.object_path === attempt.objectPath
  );
}

export async function removeEncounterImage(path: string) {
  const { error } = await requireClient().storage.from(bucket).remove([path]);
  if (error) throw error;
}

export async function signedEncounterImage(path: string, expiresIn = 900) {
  const { data, error } = await requireClient()
    .storage.from(bucket)
    .createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

export async function listObservationTimesForMonth(
  ownerId: string,
  start: string,
  end: string,
) {
  const times: string[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await requireClient()
      .from("encounters")
      .select("observed_at")
      .eq("owner_id", ownerId)
      .gte("observed_at", start)
      .lt("observed_at", end)
      .order("observed_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    times.push(...(data ?? []).map((row) => row.observed_at));
    if (!data || data.length < pageSize) return times;
  }
}

export async function updateMyEncounter(
  encounterId: string,
  animalLabel: string,
  animalKind: AnimalKind,
) {
  const ownerId = await currentUserId();
  if (!ownerId) throw new Error("Sign in to edit this encounter.");
  const cleanLabel = animalLabel.trim();
  if (!cleanLabel || cleanLabel.length > 60) {
    throw new Error("Use a name between 1 and 60 characters.");
  }
  const { data, error } = await requireClient()
    .from("encounters")
    .update({ animal_label: cleanLabel, animal_kind: animalKind })
    .eq("id", encounterId)
    .eq("owner_id", ownerId)
    .select("id");
  if (error) throw error;
  if (data?.length !== 1)
    throw new Error("Could not edit this encounter. Refresh and try again.");
  return cleanLabel;
}

export async function setEncounterSharing(
  encounterId: string,
  shareWithFriends: boolean,
) {
  const ownerId = await currentUserId();
  if (!ownerId) throw new Error("Sign in to share this encounter.");
  const visibility = shareWithFriends ? "friends" : "private";
  const { data, error } = await requireClient()
    .from("encounters")
    .update({ visibility })
    .eq("id", encounterId)
    .eq("owner_id", ownerId)
    .select("id, visibility, shared_at")
    .single();
  if (error) throw error;
  if (
    data?.id !== encounterId ||
    data.visibility !== visibility ||
    (shareWithFriends && !data.shared_at)
  )
    throw new Error("Could not confirm sharing. Refresh and try again.");
  return visibility;
}

type EncounterRow = {
  id: string;
  animal_label: string;
  animal_kind: AnimalKind;
  observed_at: string;
  visibility: "private" | "friends" | "public";
};
type MediaRow = {
  encounter_id: string;
  object_path: string;
  media_source: MediaSource;
};

export async function listMyEncounters(
  ownerId: string,
  offset: number,
  limit: number,
  range?: { start: string; end: string },
): Promise<SavedEncounter[]> {
  let query = requireClient()
    .from("encounters")
    .select("id, animal_label, animal_kind, observed_at, visibility")
    .eq("owner_id", ownerId);
  if (range) {
    query = query.gte("observed_at", range.start).lt("observed_at", range.end);
  }
  const { data: encounters, error } = await query
    .order("observed_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  if (!encounters?.length) return [];

  const ids = encounters.map((item) => item.id);
  const { data: media, error: mediaError } = await requireClient()
    .from("media")
    .select("encounter_id, object_path, media_source")
    .in("encounter_id", ids);
  if (mediaError) throw mediaError;
  const mediaByEncounter = new Map(
    (media as MediaRow[]).map((item) => [item.encounter_id, item]),
  );

  return Promise.all(
    (encounters as EncounterRow[]).map(
      async (item): Promise<SavedEncounter> => {
        const photo = mediaByEncounter.get(item.id);
        let imageUrl: string | null = null;
        if (photo) {
          try {
            imageUrl = await signedEncounterImage(photo.object_path);
          } catch {
            // Keep the encounter visible so the user can retry loading its photo.
          }
        }
        return {
          id: item.id,
          animalLabel: item.animal_label,
          animalKind: item.animal_kind,
          observedAt: item.observed_at,
          visibility: item.visibility,
          mediaSource: photo?.media_source ?? null,
          imageUrl,
        };
      },
    ),
  );
}
