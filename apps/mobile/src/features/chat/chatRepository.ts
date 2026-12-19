import { getSupabaseClient } from "../../shared/supabase/client";
export type Message = {
  id: number;
  sender_id: string;
  recipient_id: string;
  request_id: string;
  body: string;
  created_at: string;
};
function db() {
  const client = getSupabaseClient();
  if (!client) throw new Error("No connection");
  return client;
}
export async function previews() {
  const { data, error } = await db().rpc("inbox_previews");
  if (error) throw error;
  return data as Message[];
}
export async function history(peer: string, before?: number) {
  const { data, error } = await db().rpc("thread_messages", {
    p_friend: peer,
    p_before: before ?? null,
  });
  if (error) throw error;
  return data as Message[];
}
export async function send(peer: string, body: string, request: string) {
  const { data, error } = await db()
    .from("messages")
    .insert({ recipient_id: peer, body, request_id: request })
    .select()
    .single();
  if (!error) return data as Message;
  if (error.code !== "23505") throw error;
  // A previous attempt may have committed before its response was lost.
  const prior = await db()
    .from("messages")
    .select()
    .eq("recipient_id", peer)
    .eq("request_id", request)
    .single();
  if (prior.error || prior.data.body !== body) throw error;
  return prior.data as Message;
}
