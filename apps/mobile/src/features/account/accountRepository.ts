import { getSupabaseClient } from "../../shared/supabase/client";

export async function loadMyProfile(userId: string) {
  const client = getSupabaseClient();
  if (!client) throw new Error("Connect a Supabase project first.");
  const { data, error } = await client
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.display_name ?? "";
}

export async function loadMyUsername(userId: string) {
  const client = getSupabaseClient();
  if (!client) throw new Error("Connect a Supabase project first.");
  const { data, error } = await client
    .from("profiles")
    .select("public_username")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data?.public_username as string | null) ?? null;
}

export async function claimMyUsername(username: string) {
  const client = getSupabaseClient();
  if (!client) throw new Error("Connect a Supabase project first.");
  const { data, error } = await client.rpc("claim_public_username", {
    p_username: username,
  });
  if (error) {
    if (error.code === "23505")
      throw new Error("That @username is already taken.");
    throw error;
  }
  return data as string;
}

export async function saveMyProfile(userId: string, displayName: string) {
  const client = getSupabaseClient();
  if (!client) throw new Error("Connect a Supabase project first.");

  // Update only the editable column. An upsert also tries to update the primary
  // key on conflict, which our column-level grants intentionally do not allow.
  const { data: updated, error: updateError } = await client
    .from("profiles")
    .update({ display_name: displayName.trim() })
    .eq("id", userId)
    .select("id");
  if (updateError) throw updateError;
  if (updated?.length) return;

  const { error: insertError } = await client
    .from("profiles")
    .insert({ id: userId, display_name: displayName.trim() });
  if (!insertError) return;

  // A second device can create the same profile between our update and insert.
  if (insertError.code !== "23505") throw insertError;
  const { data: retried, error: retryError } = await client
    .from("profiles")
    .update({ display_name: displayName.trim() })
    .eq("id", userId)
    .select("id");
  if (retryError) throw retryError;
  if (!retried?.length) throw new Error("Could not save your name. Try again.");
}
