import type { User } from "@supabase/supabase-js";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { colors } from "../../shared/theme";
import { getSupabaseClient } from "../../shared/supabase/client";
import {
  claimUsername,
  getProfile,
  getUsername,
  finishPasswordRecovery,
  requestPasswordRecovery,
  resendSignUpEmail,
  signIn,
  signOut,
  signUp,
  updateProfile,
  verifyPasswordRecovery,
  verifyPasswordRecoveryCode,
} from "./accountService";

const defaultRecoveryEntry =
  process.env.EXPO_PUBLIC_RECOVERY_EMAIL_MODE === "otp" ? "code" : "link";

export function AccountPanel() {
  const client = getSupabaseClient();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(Boolean(client));
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [publicUsername, setPublicUsername] = useState<
    string | null | undefined
  >(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [recoveryStage, setRecoveryStage] = useState<
    "request" | "link" | "password" | null
  >(null);
  const [recoveryLink, setRecoveryLink] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryEntry, setRecoveryEntry] = useState<"code" | "link">(
    defaultRecoveryEntry,
  );
  const [recoveryAccount, setRecoveryAccount] = useState<{
    id: string;
    email: string;
  } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!client) return;
    let mounted = true;
    client.auth
      .getUser()
      .then(({ data }) => {
        if (mounted) {
          setUser(data.user);
          setChecking(false);
        }
      })
      .catch(() => {
        if (mounted) setChecking(false);
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setUser(session?.user ?? null);
        if (!session) setPublicUsername(undefined);
      }
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    Promise.all([getProfile(user.id), getUsername(user.id)])
      .then(([name, username]) => {
        if (mounted) {
          setDisplayName(name);
          setPublicUsername(username);
        }
      })
      .catch(() => {
        if (mounted)
          setMessage(
            "Could not load your name. Check your connection and reopen this screen.",
          );
      });
    return () => {
      mounted = false;
    };
  }, [user]);

  async function submitAuth() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage("Enter a valid email address.");
      return;
    }
    if (!password || (mode === "signup" && password.length < 6)) {
      setMessage(
        mode === "signup"
          ? "Use at least 6 characters for your password."
          : "Enter your password.",
      );
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signin") {
        const signedInUser = await signIn(email, password);
        setUser(signedInUser);
        setPassword("");
        setUsernameInput("");
        router.dismissTo("/");
      } else {
        const signedIn = await signUp(
          email,
          password,
          usernameInput,
          displayName,
        );
        setPassword("");
        setUsernameInput("");
        if (signedIn) router.dismissTo("/");
        else {
          setPendingEmail(email.trim());
          setMessage("We sent a confirmation link to your email.");
        }
      }
    } catch (error) {
      setMessage(
        error instanceof Error && error.message === "Invalid login credentials"
          ? "Email or password did not match. Check both, or use Forgot password."
          : error instanceof Error
            ? error.message
            : "Could not reach Supabase. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resendEmail() {
    setBusy(true);
    setMessage("");
    try {
      await resendSignUpEmail(pendingEmail);
      setMessage("A new confirmation link is on its way. Check your inbox.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not resend the email. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile() {
    if (!user) return;
    if (!displayName.trim() || displayName.trim().length > 50) {
      setMessage("Display name must be 1–50 characters.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await updateProfile(user.id, displayName);
      setMessage("Name saved.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not save profile. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function claimLegacyUsername() {
    setBusy(true);
    setMessage("");
    try {
      const username = await claimUsername(usernameInput);
      setPublicUsername(username);
      setUsernameInput("");
      router.dismissTo("/");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not set username.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    setMessage("");
    try {
      await signOut();
      setDisplayName("");
      setPublicUsername(undefined);
      setUsernameInput("");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not sign out.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendRecoveryEmail() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage("Enter the email address for your Binju account.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await requestPasswordRecovery(email);
      setRecoveryEmail(email.trim());
      setRecoveryEntry(defaultRecoveryEntry);
      setRecoveryStage("link");
      setMessage("If this account exists, Supabase will send a reset email.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not send the reset email.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function openRecoveryLink() {
    setBusy(true);
    setMessage("");
    try {
      const account = await verifyPasswordRecovery(recoveryLink);
      setRecoveryLink("");
      setRecoveryAccount(account);
      setRecoveryStage("password");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not verify the reset link.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function openRecoveryCode() {
    setBusy(true);
    setMessage("");
    try {
      const account = await verifyPasswordRecoveryCode(
        recoveryEmail,
        recoveryCode,
      );
      setRecoveryCode("");
      setRecoveryAccount(account);
      setRecoveryStage("password");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not verify the reset code.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword() {
    if (!recoveryAccount) return;
    if (newPassword.length < 8) {
      setMessage("Use at least 8 characters for the new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage("The two passwords do not match.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await finishPasswordRecovery(recoveryAccount.id, newPassword);
      setNewPassword("");
      setConfirmPassword("");
      setRecoveryAccount(null);
      setRecoveryStage(null);
      setMode("signin");
      setMessage(
        "Password updated. Sign out and sign in again to test the new password.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not update the password.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function leaveRecovery() {
    if (busy) return;
    if (recoveryStage === "password" && recoveryAccount) {
      setBusy(true);
      try {
        await signOut();
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Could not sign out. Try again.",
        );
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    setRecoveryStage(null);
    setRecoveryAccount(null);
    setRecoveryLink("");
    setRecoveryCode("");
    setRecoveryEmail("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage("");
  }

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          {recoveryStage
            ? recoveryStage === "password"
              ? "A fresh start."
              : "Find your way back."
            : user
              ? "Your profile"
              : pendingEmail
                ? "One last step."
                : mode === "signin"
                  ? "Welcome back."
                  : "Create an account"}
        </Text>
        <Text style={styles.intro}>
          {recoveryStage
            ? "Reset your password with the email connected to your Binju account."
            : pendingEmail
              ? "Open the confirmation link in your email. Then return to Binju and sign in."
              : "Your encounters are private until you share them."}
        </Text>
        {!client ? (
          <View style={styles.card}>
            <Text style={styles.body}>
              Supabase is not connected on this device yet. Add the project URL
              and publishable key to apps/mobile/.env.local, then restart Expo.
            </Text>
          </View>
        ) : checking ? (
          <ActivityIndicator color={colors.green} style={styles.loading} />
        ) : recoveryStage ? (
          <View style={styles.card}>
            {recoveryStage === "request" ? (
              <>
                <Text style={styles.label}>Account email</Text>
                <TextInput
                  accessibilityLabel="Recovery email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  autoComplete="email"
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.muted}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={sendRecoveryEmail}
                  style={styles.primary}
                >
                  <Text style={styles.primaryText}>
                    {busy ? "Sending…" : "Email me reset instructions"}
                  </Text>
                </Pressable>
              </>
            ) : recoveryStage === "link" ? (
              <>
                <Text style={styles.email}>Check your email</Text>
                <Text style={styles.fieldHint}>
                  {recoveryEntry === "code"
                    ? "Enter the 6-digit code if the reset email contains one. Keep it private."
                    : "The current Supabase email contains a one-time link. Long-press the Reset password button, copy its address without opening it, and paste it here."}
                </Text>
                {recoveryEntry === "code" ? (
                  <>
                    <TextInput
                      accessibilityLabel="Password reset code"
                      value={recoveryCode}
                      onChangeText={setRecoveryCode}
                      keyboardType="number-pad"
                      maxLength={6}
                      autoComplete="one-time-code"
                      style={styles.input}
                      placeholder="6-digit code"
                      placeholderTextColor={colors.muted}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy || recoveryCode.length !== 6}
                      onPress={openRecoveryCode}
                      style={styles.primary}
                    >
                      <Text style={styles.primaryText}>
                        {busy ? "Checking…" : "Verify code"}
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <TextInput
                      accessibilityLabel="Paste password reset link"
                      value={recoveryLink}
                      onChangeText={setRecoveryLink}
                      autoCapitalize="none"
                      autoCorrect={false}
                      secureTextEntry
                      style={styles.input}
                      placeholder="Paste the full link"
                      placeholderTextColor={colors.muted}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy || !recoveryLink.trim()}
                      onPress={openRecoveryLink}
                      style={styles.primary}
                    >
                      <Text style={styles.primaryText}>
                        {busy ? "Checking…" : "Continue to new password"}
                      </Text>
                    </Pressable>
                  </>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setRecoveryEntry(
                      recoveryEntry === "code" ? "link" : "code",
                    );
                    setMessage("");
                  }}
                  style={styles.secondary}
                >
                  <Text style={styles.secondaryText}>
                    {recoveryEntry === "code"
                      ? "Use the email link instead"
                      : "I have a 6-digit code"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={sendRecoveryEmail}
                  style={styles.secondary}
                >
                  <Text style={styles.secondaryText}>Send another email</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.email}>{recoveryAccount?.email}</Text>
                <Text style={styles.label}>New password</Text>
                <TextInput
                  accessibilityLabel="New password"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  style={styles.input}
                  placeholder="At least 8 characters"
                  placeholderTextColor={colors.muted}
                />
                <Text style={styles.label}>Confirm new password</Text>
                <TextInput
                  accessibilityLabel="Confirm new password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  style={styles.input}
                  placeholder="Type it again"
                  placeholderTextColor={colors.muted}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowPassword((current) => !current)}
                  style={styles.secondary}
                >
                  <Text style={styles.secondaryText}>
                    {showPassword ? "Hide passwords" : "Show passwords"}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={saveNewPassword}
                  style={styles.primary}
                >
                  <Text style={styles.primaryText}>
                    {busy ? "Updating…" : "Set new password"}
                  </Text>
                </Pressable>
              </>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={leaveRecovery}
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>
                {recoveryStage === "password"
                  ? "Cancel and sign out"
                  : "Back to sign in"}
              </Text>
            </Pressable>
          </View>
        ) : user ? (
          <View style={styles.card}>
            <View style={styles.accountBadge}>
              <Text style={styles.accountBadgeText}>● SIGNED IN</Text>
            </View>
            <Text style={styles.email}>{user.email}</Text>
            {publicUsername ? (
              <View style={styles.usernameBox}>
                <Text style={styles.label}>Public username</Text>
                <Text style={styles.fixedUsername}>@{publicUsername}</Text>
                <Text style={styles.fieldHint}>
                  This username is permanent.
                </Text>
              </View>
            ) : publicUsername === null ? (
              <View style={styles.usernameBox}>
                <Text style={styles.label}>
                  Choose your permanent @username
                </Text>
                <Text style={styles.fieldHint}>
                  This account was created before usernames were required. You
                  can set yours once.
                </Text>
                <TextInput
                  accessibilityLabel="Permanent public username"
                  value={usernameInput}
                  onChangeText={setUsernameInput}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={25}
                  style={styles.input}
                  placeholder="e.g. duckman"
                  placeholderTextColor={colors.muted}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={claimLegacyUsername}
                  style={styles.primary}
                >
                  <Text style={styles.primaryText}>
                    {busy ? "Saving…" : "Set permanent username"}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            <Text style={styles.label}>Display name</Text>
            <TextInput
              accessibilityLabel="Display name"
              value={displayName}
              onChangeText={setDisplayName}
              maxLength={50}
              style={styles.input}
              placeholder="Your name"
              placeholderTextColor={colors.muted}
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={saveProfile}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>
                {busy ? "Saving…" : "Save name"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={leave}
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>Sign out</Text>
            </Pressable>
          </View>
        ) : pendingEmail ? (
          <View style={styles.card}>
            <View style={styles.accountBadge}>
              <Text style={styles.accountBadgeText}>CHECK YOUR EMAIL</Text>
            </View>
            <Text style={styles.email}>{pendingEmail}</Text>
            <Text style={styles.fieldHint}>
              Tap the link in your email, then come back here. You can close
              Binju while checking your inbox.
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setPendingEmail("");
                setMode("signin");
                setMessage("");
              }}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>I confirmed it — sign in</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={resendEmail}
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>
                {busy ? "Sending…" : "Send the email again"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setPendingEmail("");
                setMode("signin");
                setMessage("");
              }}
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>
                Use a different email or sign in
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.modeRow}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === "signin" }}
                onPress={() => {
                  setMode("signin");
                  setPassword("");
                  setMessage("");
                }}
                style={[styles.mode, mode === "signin" && styles.modeActive]}
              >
                <Text
                  style={[
                    styles.modeText,
                    mode === "signin" && styles.modeTextActive,
                  ]}
                >
                  Sign in
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === "signup" }}
                onPress={() => {
                  setMode("signup");
                  setPassword("");
                  setMessage("");
                }}
                style={[styles.mode, mode === "signup" && styles.modeActive]}
              >
                <Text
                  style={[
                    styles.modeText,
                    mode === "signup" && styles.modeTextActive,
                  ]}
                >
                  Create account
                </Text>
              </Pressable>
            </View>
            {mode === "signup" && (
              <>
                <Text style={styles.label}>Permanent @username</Text>
                <TextInput
                  accessibilityLabel="Permanent public username"
                  value={usernameInput}
                  onChangeText={(value) => {
                    setUsernameInput(value);
                    setMessage("");
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={25}
                  style={styles.input}
                  placeholder="e.g. duckman"
                  placeholderTextColor={colors.muted}
                />
                <Text style={styles.fieldHint}>
                  People find you by this name. Choose carefully; it cannot be
                  changed later.
                </Text>
                <Text style={styles.label}>Display name</Text>
                <TextInput
                  accessibilityLabel="New account display name"
                  value={displayName}
                  onChangeText={(value) => {
                    setDisplayName(value);
                    setMessage("");
                  }}
                  maxLength={50}
                  style={styles.input}
                  placeholder="What friends call you"
                  placeholderTextColor={colors.muted}
                />
              </>
            )}
            <Text style={styles.label}>Email address</Text>
            <TextInput
              accessibilityLabel="Email address"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setMessage("");
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
            />
            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                accessibilityLabel="Password"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  setMessage("");
                }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                style={styles.passwordInput}
                placeholder={
                  mode === "signup" ? "At least 6 characters" : "Your password"
                }
                placeholderTextColor={colors.muted}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
                onPress={() => setShowPassword((current) => !current)}
                style={styles.passwordToggle}
              >
                <Text style={styles.toggleText}>
                  {showPassword ? "Hide" : "Show"}
                </Text>
              </Pressable>
            </View>
            {mode === "signup" && (
              <Text style={styles.fieldHint}>
                We will email a link to confirm this address.
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={submitAuth}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>
                {busy
                  ? "Please wait…"
                  : mode === "signin"
                    ? "Sign in to Binju"
                    : "Create my account"}
              </Text>
            </Pressable>
            {mode === "signin" && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  setRecoveryStage("request");
                  setPassword("");
                  setMessage("");
                }}
                style={styles.secondary}
              >
                <Text style={styles.secondaryText}>Forgot password?</Text>
              </Pressable>
            )}
          </View>
        )}
        {!!message && (
          <Text accessibilityRole="alert" style={styles.message}>
            {message}
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.cream },
  content: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    padding: 18,
    paddingBottom: 48,
  },
  title: {
    color: colors.ink,
    fontFamily: "serif",
    fontSize: 36,
    lineHeight: 43,
    marginTop: 12,
  },
  intro: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 10,
    maxWidth: 340,
  },
  card: {
    backgroundColor: colors.paper,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 22,
    padding: 20,
    marginTop: 18,
  },
  body: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  loading: { marginTop: 35 },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 17,
    marginBottom: 7,
  },
  email: { color: colors.ink, fontSize: 16, fontWeight: "700", marginTop: 15 },
  accountBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.paleGreen,
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  accountBadgeText: {
    color: colors.green,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  input: {
    backgroundColor: "#FFF",
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 11,
    minHeight: 48,
    paddingHorizontal: 14,
    color: colors.ink,
    fontSize: 15,
  },
  usernameBox: { marginTop: 12 },
  fixedUsername: {
    color: colors.ink,
    fontFamily: "serif",
    fontSize: 23,
  },
  passwordWrap: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    backgroundColor: "#FFF",
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 11,
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.ink,
    fontSize: 15,
  },
  passwordToggle: { paddingHorizontal: 14, paddingVertical: 12 },
  toggleText: { color: colors.green, fontSize: 12, fontWeight: "700" },
  fieldHint: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 8,
  },
  modeRow: {
    flexDirection: "row",
    backgroundColor: colors.cream,
    borderRadius: 12,
    padding: 4,
    marginBottom: 7,
  },
  mode: {
    flex: 1,
    minHeight: 42,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  modeActive: { backgroundColor: colors.paleGreen },
  modeText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  modeTextActive: { color: colors.ink },
  primary: {
    backgroundColor: colors.green,
    borderRadius: 11,
    minHeight: 50,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 22,
  },
  primaryText: { color: "#FFF", fontSize: 13, fontWeight: "700" },
  secondary: { padding: 13, alignItems: "center", marginTop: 8 },
  secondaryText: { color: colors.green, fontSize: 13, fontWeight: "700" },
  message: { color: colors.rust, fontSize: 12, lineHeight: 19, marginTop: 17 },
});
