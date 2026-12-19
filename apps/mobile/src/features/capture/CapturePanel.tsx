import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  AppState,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  prepareEncounter,
  savePreparedEncounter,
  type SaveStage,
} from "../encounters/encounterService";
import type {
  AnimalKind,
  EncounterPhoto,
  SaveAttempt,
} from "../encounters/types";
import { getSupabaseClient } from "../../shared/supabase/client";
import { Icon } from "../../shared/Icon";
import { colors } from "../../shared/theme";

type Props = {
  active: boolean;
  hint: string;
  onDraft: (draft: boolean) => void;
  onSaved: (notice: string) => void;
};

function localDateParts(value: string) {
  const date = new Date(value);
  const pad = (number: number) => String(number).padStart(2, "0");
  return {
    day: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

function observationTime(day: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) {
    throw new Error("Enter the date as YYYY-MM-DD and time as HH:mm.");
  }
  const date = new Date(`${day}T${time}:00`);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Choose a valid observation date and time.");
  }
  const parts = localDateParts(date.toISOString());
  if (parts.day !== day || parts.time !== time) {
    throw new Error("Choose a valid observation date and time.");
  }
  return date.toISOString();
}

export function CapturePanel({ active, hint, onSaved, onDraft }: Props) {
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [foreground, setForeground] = useState(
    AppState.currentState !== "background",
  );
  const [cameraEnabled, setCameraEnabled] = useState(Platform.OS !== "web");
  const cameraActive =
    active && foreground && cameraEnabled && !!permission?.granted;
  const [cameraReady, setCameraReady] = useState(false);
  const [facing, setFacing] = useState<"front" | "back">("back");
  const [photo, setPhoto] = useState<EncounterPhoto | null>(null);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState<AnimalKind>("wild");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [share, setShare] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStage, setSaveStage] = useState<"preparing" | SaveStage>(
    "preparing",
  );
  const [retryPending, setRetryPending] = useState(false);
  const savingRef = useRef(false);
  const attemptRef = useRef<SaveAttempt | null>(null);
  const accountRef = useRef<string | null>(null);
  const saveGeneration = useRef(0);
  const [error, setError] = useState("");
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setForeground(state === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (
        event !== "INITIAL_SESSION" &&
        event !== "SIGNED_IN" &&
        event !== "SIGNED_OUT"
      )
        return;
      const nextOwner = session?.user.id ?? null;
      if (accountRef.current && accountRef.current !== nextOwner) {
        saveGeneration.current += 1;
        savingRef.current = false;
        attemptRef.current = null;
        setPhoto(null);
        setShare(false);
        setLabel("");
        setKind("wild");
        setCameraReady(false);
        setSaving(false);
        setRetryPending(false);
        setError("");
        setNeedsSignIn(false);
      }
      accountRef.current = nextOwner;
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    onDraft(!!photo);
  }, [photo, onDraft]);

  async function openCamera() {
    setError("");
    setNeedsSignIn(false);
    try {
      const result = permission?.granted
        ? permission
        : await requestPermission();
      if (!result.granted) {
        setError("Camera access was denied. You can choose a photo instead.");
        return;
      }
      setCameraReady(false);
      setCameraEnabled(true);
    } catch {
      setError("Could not open the camera. Try again or choose a photo.");
    }
  }

  async function takePhoto() {
    if (!cameraActive) return openCamera();
    if (!cameraReady || !camera.current) return;
    try {
      const result = await camera.current?.takePictureAsync({ quality: 0.8 });
      if (!result?.uri) throw new Error("No photo returned");
      const capturedAt = new Date().toISOString();
      setPhoto({
        uri: result.uri,
        source: "camera",
        width: result.width,
        height: result.height,
        capturedAt,
      });
      const parts = localDateParts(capturedAt);
      setDay(parts.day);
      setTime(parts.time);
      setCameraReady(false);
    } catch {
      setError("The photo could not be taken. Please try again.");
    }
  }

  async function choosePhoto() {
    setError("");
    setNeedsSignIn(false);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        const capturedAt = new Date().toISOString();
        setPhoto({
          uri: result.assets[0].uri,
          source: "imported",
          width: result.assets[0].width,
          height: result.assets[0].height,
          capturedAt,
        });
        const parts = localDateParts(capturedAt);
        setDay(parts.day);
        setTime(parts.time);
        setCameraReady(false);
      }
    } catch {
      setError("Could not read that photo. Please try another one.");
    }
  }

  function discardPhoto() {
    if (savingRef.current || attemptRef.current) return;
    setPhoto(null);
    setShare(false);
    setLabel("");
    setKind("wild");
    setError("");
    setNeedsSignIn(false);
  }

  async function savePhoto() {
    if (!photo || savingRef.current) return;
    const generation = saveGeneration.current;
    savingRef.current = true;
    setSaving(true);
    setSaveStage("preparing");
    setError("");
    setNeedsSignIn(false);
    try {
      const attempt =
        attemptRef.current ??
        (await prepareEncounter({
          photo,
          animalLabel: label,
          animalKind: kind,
          observedAt: observationTime(day, time),
        }));
      if (generation !== saveGeneration.current) return;
      attemptRef.current = attempt;
      setRetryPending(true);
      const result = await savePreparedEncounter(attempt, setSaveStage, share);
      if (generation !== saveGeneration.current) return;
      attemptRef.current = null;
      setRetryPending(false);
      setPhoto(null);
      setShare(false);
      setLabel("");
      setKind("wild");
      onSaved(
        result === "friends"
          ? "Saved and shared with friends."
          : result === "unknown"
            ? "Photo saved. Sharing couldn’t be confirmed. Refresh the album to check before trying again."
            : "Saved privately.",
      );
    } catch (cause) {
      if (generation !== saveGeneration.current) return;
      setNeedsSignIn(
        cause instanceof Error &&
          cause.message.includes("Sign in before saving"),
      );
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save. Check your connection and try again.",
      );
    } finally {
      if (generation === saveGeneration.current) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }

  if (photo) {
    return (
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.previewContent}
          keyboardShouldPersistTaps="handled"
        >
          <Image source={{ uri: photo.uri }} style={styles.previewImage} />

          <Text style={styles.previewTitle}>New encounter</Text>
          <Text style={styles.source}>
            {photo.source === "imported"
              ? "Imported photo · unverified"
              : "Taken in app · unverified"}
          </Text>
          {photo.source === "imported" && (
            <Text style={styles.sourceDetail}>
              Check when you saw this animal.
            </Text>
          )}
          <Text style={styles.label}>Animal</Text>
          <TextInput
            accessibilityLabel="Animal label"
            value={label}
            onChangeText={setLabel}
            placeholder="For example: the cat by the gate"
            maxLength={60}
            style={styles.input}
            placeholderTextColor={colors.muted}
            editable={!saving && !retryPending}
          />
          <Text style={styles.label}>Encounter type</Text>
          <View style={styles.typeRow}>
            {(["wild", "pet", "zoo"] as const).map((type) => (
              <Pressable
                key={type}
                onPress={() => setKind(type)}
                disabled={saving || retryPending}
                style={[
                  styles.typeChip,
                  kind === type && styles.typeChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.typeText,
                    kind === type && styles.typeTextActive,
                  ]}
                >
                  {type === "wild" ? "Wild" : type === "pet" ? "Pet" : "Zoo"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>When did you see it?</Text>
          <View style={styles.dateRow}>
            <TextInput
              accessibilityLabel="Observation date"
              value={day}
              onChangeText={setDay}
              placeholder="YYYY-MM-DD"
              style={[styles.input, styles.dateInput]}
              editable={!saving && !retryPending}
              keyboardType="numbers-and-punctuation"
            />
            <TextInput
              accessibilityLabel="Observation time"
              value={time}
              onChangeText={setTime}
              placeholder="HH:mm"
              style={[styles.input, styles.timeInput]}
              editable={!saving && !retryPending}
              keyboardType="numbers-and-punctuation"
            />
          </View>
          <Text style={styles.label}>Who can see this photo?</Text>
          <View style={styles.typeRow}>
            {(["Only me", "Friends"] as const).map((title) => {
              const selected = share === (title === "Friends");
              return (
                <Pressable
                  key={title}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  disabled={saving || retryPending}
                  onPress={() => setShare(title === "Friends")}
                  style={[styles.audience, selected && styles.typeChipActive]}
                >
                  {selected && (
                    <Icon name="check" size={18} color={colors.green} />
                  )}
                  <Text
                    style={[styles.typeText, selected && styles.typeTextActive]}
                  >
                    {title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {!!error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          {needsSignIn && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/account")}
              style={styles.discard}
            >
              <Text style={styles.discardText}>Sign in to save this photo</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={savePhoto}
            disabled={saving}
            style={[styles.retake, saving && styles.disabledButton]}
          >
            <Text style={styles.retakeText}>
              {saving
                ? saveStage === "preparing"
                  ? "Preparing photo…"
                  : saveStage === "uploading"
                    ? "Uploading photo…"
                    : saveStage === "recording"
                      ? "Saving encounter…"
                      : saveStage === "sharing"
                        ? "Sharing…"
                        : "Checking photo…"
                : retryPending
                  ? "Try saving again"
                  : share
                    ? "Save & share with friends"
                    : "Save privately"}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={discardPhoto}
            disabled={saving || retryPending}
            style={styles.discard}
          >
            <Text style={styles.discardText}>Retake or choose another</Text>
          </Pressable>
          {!saving && retryPending && (
            <Text style={styles.saveNote}>
              This save may have reached the server. Try again to confirm it
              before leaving this screen.
            </Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.content}>
      <View style={styles.viewfinder}>
        {cameraActive ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <CameraView
              ref={camera}
              style={StyleSheet.absoluteFill}
              key={facing}
              facing={facing}
              onCameraReady={() => setCameraReady(true)}
              onMountError={() => {
                setCameraEnabled(false);
                setCameraReady(false);
                setError(
                  "Could not start the camera. Try again or choose a photo.",
                );
              }}
            />
          </View>
        ) : (
          <Pressable
            style={styles.scene}
            onPress={openCamera}
            accessibilityRole="button"
            accessibilityLabel="Open camera"
          >
            <Image
              style={{
                ...StyleSheet.absoluteFill,
                width: "100%",
                height: "100%",
              }}
              resizeMode="cover"
              source={require("../../../assets/images/orchard.jpg")}
            />
            <View style={styles.openCamera}>
              <Icon name="camera" color={colors.paper} size={21} />
              <Text style={styles.openCameraText}>Open camera</Text>
            </View>
          </Pressable>
        )}
        <View pointerEvents="none" style={styles.date}>
          <Text style={styles.dateText}>
            {new Date()
              .toLocaleDateString("en-US", { month: "short", day: "numeric" })
              .toUpperCase()}
          </Text>
        </View>
      </View>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {permission &&
        !permission.granted &&
        !permission.canAskAgain &&
        Platform.OS !== "web" && (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openSettings()}
            style={styles.settingsAction}
          >
            <Text style={styles.settingsText}>Open camera settings</Text>
          </Pressable>
        )}
      <View style={styles.controls}>
        <Pressable
          onPress={choosePhoto}
          accessibilityRole="button"
          accessibilityLabel="Choose a photo"
          style={styles.sideButton}
        >
          <Icon name="gallery" size={25} />
        </Pressable>
        <Pressable
          onPress={takePhoto}
          accessibilityRole="button"
          accessibilityLabel={cameraActive ? "Take a photo" : "Start camera"}
          style={({ pressed }) => [
            styles.shutter,
            pressed && { transform: [{ scale: 0.92 }] },
          ]}
        >
          <View style={styles.shutterInner} />
        </Pressable>
        <Pressable
          onPress={() => {
            setCameraReady(false);
            setFacing(facing === "back" ? "front" : "back");
            if (!cameraActive) void openCamera();
          }}
          accessibilityRole="button"
          accessibilityLabel="Switch camera"
          style={styles.sideButton}
        >
          <Icon name="flip" size={26} />
        </Pressable>
      </View>
      <View pointerEvents="none" style={styles.pullHint}>
        {!hint && <Icon name="up" size={19} color={colors.green} />}
        <Text style={styles.hintText} accessibilityLiveRegion="polite">
          {hint || "Swipe up for photos"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 6,
    justifyContent: "center",
  },
  viewfinder: {
    flex: 1,
    maxHeight: 590,
    borderRadius: 34,
    overflow: "hidden",
    backgroundColor: "#ADCBC2",
  },
  scene: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  openCamera: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "#1C332DEB",
    borderRadius: 32,
    paddingHorizontal: 23,
    height: 50,
    borderWidth: 1,
    borderColor: "#FFFFFF55",
    marginBottom: "8%",
  },
  openCameraText: { color: colors.paper, fontWeight: "600", fontSize: 15 },
  date: {
    position: "absolute",
    left: 19,
    top: 18,
    backgroundColor: "#213B33A8",
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  dateText: {
    fontWeight: "700",
    fontSize: 10,
    letterSpacing: 1.4,
    color: "#FFFDF4",
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingTop: 18,
  },
  sideButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#E7E6D9",
    alignItems: "center",
    justifyContent: "center",
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    padding: 5,
    borderWidth: 2.5,
    borderColor: colors.green,
  },
  shutterInner: { flex: 1, borderRadius: 36, backgroundColor: colors.green },
  error: { color: "#A4453C", fontSize: 13, lineHeight: 18, marginTop: 8 },
  settingsAction: { alignSelf: "center", padding: 10 },
  settingsText: { color: colors.green, fontWeight: "700" },
  pullHint: {
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    alignSelf: "center",
    justifyContent: "center",
    minHeight: 44,
    marginBottom: 4,
  },
  hintText: {
    color: colors.muted,
    fontSize: 12,
    textAlign: "center",
    flexShrink: 1,
  },
  previewContent: { padding: 22, paddingBottom: 35 },
  previewImage: { height: 200, borderRadius: 16, marginBottom: 22 },
  previewTitle: {
    color: colors.ink,
    fontFamily: "serif",
    fontSize: 30,
    lineHeight: 35,
    marginTop: 8,
  },
  source: { color: colors.rust, fontSize: 12, marginTop: 10 },
  sourceDetail: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },
  label: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 20,
    marginBottom: 7,
  },
  input: {
    backgroundColor: colors.paper,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    color: colors.ink,
    fontSize: 13,
  },
  typeRow: { flexDirection: "row", gap: 8 },
  typeChip: {
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: colors.paper,
  },
  typeChipActive: {
    borderColor: colors.green,
    backgroundColor: colors.paleGreen,
  },
  typeText: { color: colors.muted, fontSize: 12 },
  typeTextActive: { color: colors.green, fontWeight: "700" },
  dateRow: { flexDirection: "row", gap: 8 },
  dateInput: { flex: 2, minWidth: 0 },
  timeInput: { flex: 1, minWidth: 0 },
  audience: {
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  retake: {
    backgroundColor: colors.green,
    borderRadius: 11,
    padding: 14,
    marginTop: 20,
    alignItems: "center",
  },
  retakeText: { color: "#FFF", fontSize: 13, fontWeight: "700" },
  disabledButton: { opacity: 0.6 },
  discard: { padding: 14, marginTop: 8, alignItems: "center" },
  discardText: { color: colors.green, fontSize: 12, fontWeight: "700" },
  saveNote: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 14,
    textAlign: "center",
  },
});
