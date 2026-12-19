import { currentUserId } from "../encounters/encounterRepository";
import { getSupabaseClient } from "../../shared/supabase/client";

export type PublicPerson = {
  id: string;
  public_username: string;
  display_name: string | null;
};

export type Friendship = {
  other_id: string;
  public_username: string | null;
  display_name: string | null;
  state: "pending" | "accepted" | "declined" | "blocked";
  requested_by_me: boolean;
  blocked_by_me: boolean;
  updated_at: string;
};

export type FriendAction =
  "send" | "accept" | "decline" | "cancel" | "block" | "unblock";

function client() {
  const value = getSupabaseClient();
  if (!value) throw new Error("Supabase is not connected on this device.");
  return value;
}

function checkFriendError(error: { code?: string; message: string }) {
  if (["PGRST202", "PGRST205", "42703", "42P01"].includes(error.code ?? "")) {
    throw new Error(
      "Friends need the new database migration before they can work.",
    );
  }
  throw error;
}

export async function myPublicUsername() {
  const userId = await currentUserId();
  if (!userId) return null;
  const { data, error } = await client()
    .from("profiles")
    .select("public_username")
    .eq("id", userId)
    .maybeSingle();
  if (error) checkFriendError(error);
  return (data?.public_username as string | null) ?? null;
}

export async function findPublicPerson(username: string) {
  const { data, error } = await client().rpc("find_friend", {
    p_username: username,
  });
  if (error) checkFriendError(error);
  return ((data as PublicPerson[] | null) ?? [])[0] ?? null;
}

export async function listMyFriendships() {
  const { data, error } = await client().rpc("my_friendships");
  if (error) checkFriendError(error);
  return (data as Friendship[] | null) ?? [];
}

export async function performFriendAction(
  targetId: string,
  action: FriendAction,
) {
  const { error } = await client().rpc("friend_action", {
    p_target: targetId,
    p_action: action,
  });
  if (error) checkFriendError(error);
}
