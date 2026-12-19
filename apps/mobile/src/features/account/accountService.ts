import { getSupabaseClient } from "../../shared/supabase/client";
import { cleanUsername } from "../friends/username";
import {
  claimMyUsername,
  loadMyProfile,
  loadMyUsername,
  saveMyProfile,
} from "./accountRepository";
import { recoveryTokenFromLink } from "./recoveryLink";

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error("Connect a Supabase project first.");
  return client;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await requireClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data.user;
}

export async function signUp(
  email: string,
  password: string,
  usernameInput: string,
  displayNameInput: string,
) {
  const username = cleanUsername(usernameInput);
  const displayName = displayNameInput.trim();
  if (!displayName || displayName.length > 50)
    throw new Error("Display name must be 1–50 characters.");
  const { data, error } = await requireClient().auth.signUp({
    email: email.trim(),
    password,
    options: { data: { public_username: username, display_name: displayName } },
  });
  if (error) {
    if (error.message === "Database error saving new user")
      throw new Error("Could not create account. That @username may be taken.");
    throw error;
  }
  return data.session !== null;
}

export async function resendSignUpEmail(email: string) {
  const { error } = await requireClient().auth.resend({
    type: "signup",
    email: email.trim(),
  });
  if (error) throw error;
}

export async function requestPasswordRecovery(email: string) {
  const { error } = await requireClient().auth.resetPasswordForEmail(
    email.trim(),
  );
  if (error) throw error;
}

export async function verifyPasswordRecovery(link: string) {
  const projectUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!projectUrl) throw new Error("Supabase is not connected on this device.");
  const token_hash = recoveryTokenFromLink(link, projectUrl);
  const { data, error } = await requireClient().auth.verifyOtp({
    token_hash,
    type: "recovery",
  });
  if (error) throw error;
  if (!data.user?.id)
    throw new Error("Could not confirm the recovery account.");
  return { id: data.user.id, email: data.user.email ?? "your account" };
}

export async function verifyPasswordRecoveryCode(email: string, code: string) {
  const token = code.trim();
  if (!/^\d{6}$/.test(token))
    throw new Error("Enter the 6-digit code from the reset email.");
  const { data, error } = await requireClient().auth.verifyOtp({
    email: email.trim(),
    token,
    type: "recovery",
  });
  if (error) throw error;
  if (!data.user?.id)
    throw new Error("Could not confirm the recovery account.");
  return { id: data.user.id, email: data.user.email ?? "your account" };
}

export async function finishPasswordRecovery(userId: string, password: string) {
  const client = requireClient();
  const { data: current, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (current.user?.id !== userId) {
    throw new Error("The recovery session changed. Request a new reset link.");
  }
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await requireClient().auth.signOut();
  if (error) throw error;
}

export async function getProfile(userId: string) {
  return loadMyProfile(userId);
}

export async function getUsername(userId: string) {
  return loadMyUsername(userId);
}

export async function claimUsername(input: string) {
  return claimMyUsername(cleanUsername(input));
}

export async function updateProfile(userId: string, displayName: string) {
  const cleanName = displayName.trim();
  if (!cleanName || cleanName.length > 50)
    throw new Error("Display name must be 1–50 characters.");
  await saveMyProfile(userId, cleanName);
}
