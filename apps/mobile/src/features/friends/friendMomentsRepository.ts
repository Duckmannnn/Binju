import {
  currentUserId,
  signedEncounterImage,
} from "../encounters/encounterRepository";
import { mergeMoments, momentTime } from "./mergeMoments";
import type { AnimalKind, MediaSource } from "../encounters/types";
import { getSupabaseClient } from "../../shared/supabase/client";
import { loadMyProfile } from "../account/accountRepository";
import { listMyFriendships } from "./friendsRepository";

export type FriendMoment = {
  id: string;
  ownerId: string;
  friendName: string;
  animalLabel: string;
  animalKind: AnimalKind;
  observedAt: string;
  feedTime: string;
  isPrivate: boolean;
  mediaSource: MediaSource | null;
  objectPath: string | null;
};

type EncounterRow = {
  id: string;
  owner_id: string;
  animal_label: string;
  animal_kind: AnimalKind;
  observed_at: string;
  shared_at: string | null;
  created_at: string;
  visibility: "friends" | "private";
};

type MediaRow = {
  encounter_id: string;
  object_path: string;
  media_source: MediaSource;
};

export async function loadCircle() {
  const userId = await currentUserId();
  if (!userId) return null;
  const [friendships, myName] = await Promise.all([
    listMyFriendships(),
    loadMyProfile(userId),
  ]);
  return {
    userId,
    myName,
    friends: friendships.filter((person) => person.state === "accepted"),
  };
}

export type Circle = NonNullable<Awaited<ReturnType<typeof loadCircle>>>;

export async function listFriendMoments(
  { userId, friends }: Circle,
  limit: number,
  personId?: string,
  before?: FriendMoment,
) {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase is not connected on this device.");
  if (
    personId &&
    personId !== userId &&
    !friends.some((person) => person.other_id === personId)
  )
    return [];
  const names = new Map(friends.map((person) => [person.other_id, person]));
  const ownerIds = personId
    ? [personId]
    : [userId, ...friends.map((person) => person.other_id)];
  // Both streams use the same (time, id) cursor, even when the last
  // item on the previous page came from the other stream.
  async function stream(visibility: "friends" | "private", owners: string[]) {
    const time = visibility === "private" ? "created_at" : "shared_at";
    const query = client!
      .from("encounters")
      .select(
        "id, owner_id, animal_label, animal_kind, observed_at, visibility, created_at, shared_at",
      )
      .in("owner_id", owners)
      .eq("visibility", visibility);
    if (before)
      query.or(
        `${time}.lt.${before.feedTime},and(${time}.eq.${before.feedTime},id.lt.${before.id})`,
      );
    const { data, error } = await query
      .order(time, { ascending: false })
      .order("id", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as EncounterRow[];
  }
  const [shared, personal] = await Promise.all([
    stream("friends", ownerIds),
    !personId || personId === userId ? stream("private", [userId]) : [],
  ]);
  const encounters = mergeMoments(shared, personal, limit);
  if (!encounters.length) return [];

  const { data: media, error: mediaError } = await client
    .from("media")
    .select("encounter_id, object_path, media_source")
    .in(
      "encounter_id",
      encounters.map((item) => item.id),
    );
  if (mediaError) throw mediaError;
  const photoById = new Map(
    ((media ?? []) as MediaRow[]).map((item) => [item.encounter_id, item]),
  );

  return encounters.map((item): FriendMoment => {
    const friend = names.get(item.owner_id);
    const photo = photoById.get(item.id);
    return {
      id: item.id,
      ownerId: item.owner_id,
      friendName:
        item.owner_id === userId
          ? "You"
          : friend?.display_name || `@${friend?.public_username ?? "friend"}`,
      animalLabel: item.animal_label,
      animalKind: item.animal_kind,
      observedAt: item.observed_at,
      feedTime: momentTime(item),
      isPrivate: item.visibility === "private",
      mediaSource: photo?.media_source ?? null,
      objectPath: photo?.object_path ?? null,
    };
  });
}

export async function friendMomentImageUrl(path: string) {
  // A blocked friend cannot mint another URL. Already issued URLs expire soon.
  return signedEncounterImage(path, 60);
}
