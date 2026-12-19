import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  currentUserId,
  listMyEncounters,
  setEncounterSharing,
  updateMyEncounter,
} from "../encounters/encounterRepository";
import type { AnimalKind, SavedEncounter } from "../encounters/types";
import { getSupabaseClient } from "../../shared/supabase/client";
import { colors } from "../../shared/theme";

const pageSize = 12;
type Props = { refreshKey: number; range?: { start: string; end: string } };

function PrivatePhoto({ uri, label }: { uri: string | null; label: string }) {
  const [failed, setFailed] = useState(false);
  return uri && !failed ? (
    <Image
      accessibilityLabel={`Photo of ${label}`}
      source={{ uri }}
      style={styles.photo}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  ) : (
    <View style={[styles.photo, styles.photoError]}>
      <Text style={styles.message}>Photo unavailable. Tap Refresh.</Text>
    </View>
  );
}

function EncounterCard({
  item,
  onUpdated,
  onSharingChanged,
}: {
  item: SavedEncounter;
  onUpdated: (label: string, kind: AnimalKind) => void;
  onSharingChanged: (visibility: "private" | "friends") => void;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(item.animalLabel);
  const [kind, setKind] = useState(item.animalKind);
  const [busy, setBusy] = useState(false);
  const [editError, setEditError] = useState("");
  const [sharingBusy, setSharingBusy] = useState(false);
  const [sharingError, setSharingError] = useState("");

  async function changeSharing() {
    if (sharingBusy) return;
    setSharingBusy(true);
    setSharingError("");
    try {
      const visibility = await setEncounterSharing(
        item.id,
        item.visibility !== "friends",
      );
      onSharingChanged(visibility);
    } catch (error) {
      setSharingError(
        error instanceof Error ? error.message : "Could not change sharing.",
      );
    } finally {
      setSharingBusy(false);
    }
  }

  async function saveEdit() {
    if (busy) return;
    setBusy(true);
    setEditError("");
    try {
      const cleanLabel = await updateMyEncounter(item.id, label, kind);
      setLabel(cleanLabel);
      onUpdated(cleanLabel, kind);
      setEditing(false);
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : "Could not save this edit.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <PrivatePhoto
        key={item.imageUrl}
        uri={item.imageUrl}
        label={item.animalLabel}
      />
      <View style={styles.cardBody}>
        {editing ? (
          <>
            <Text style={styles.editLabel}>Animal name</Text>
            <TextInput
              accessibilityLabel="Edit animal name"
              value={label}
              onChangeText={setLabel}
              editable={!busy}
              maxLength={60}
              style={styles.editInput}
            />
            <View style={styles.kindRow}>
              {(["wild", "pet", "zoo"] as const).map((choice) => (
                <Pressable
                  key={choice}
                  onPress={() => setKind(choice)}
                  disabled={busy}
                  style={[
                    styles.kindChip,
                    kind === choice && styles.kindChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.kindText,
                      kind === choice && styles.kindTextSelected,
                    ]}
                  >
                    {choice === "wild"
                      ? "Wild"
                      : choice === "pet"
                        ? "Pet"
                        : "Zoo"}
                  </Text>
                </Pressable>
              ))}
            </View>
            {!!editError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {editError}
              </Text>
            )}
            <View style={styles.editActions}>
              <Pressable
                onPress={() => {
                  setLabel(item.animalLabel);
                  setKind(item.animalKind);
                  setEditError("");
                  setEditing(false);
                }}
                disabled={busy}
                style={styles.action}
              >
                <Text style={styles.actionText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={saveEdit}
                disabled={busy}
                style={styles.action}
              >
                <Text style={styles.actionText}>
                  {busy ? "Saving…" : "Save changes"}
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <View style={styles.titleRow}>
              <Text style={styles.name}>{item.animalLabel}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${item.animalLabel}`}
                onPress={() => setEditing(true)}
                style={styles.editAction}
              >
                <Text style={styles.actionText}>Edit</Text>
              </Pressable>
            </View>
            <Text style={styles.detail}>
              Seen {new Date(item.observedAt).toLocaleString()} ·{" "}
              {item.animalKind}
            </Text>
            <Text style={styles.detail}>
              {item.visibility === "friends"
                ? "Shared with friends"
                : "Private"}{" "}
              ·{" "}
              {item.mediaSource === null
                ? "Photo record missing"
                : item.mediaSource === "imported"
                  ? "Imported photo"
                  : "Taken in app"}{" "}
              · unverified
            </Text>
            {item.visibility !== "public" && (
              <Pressable
                accessibilityRole="button"
                onPress={changeSharing}
                disabled={sharingBusy || item.mediaSource === null}
                style={styles.shareAction}
              >
                <Text style={styles.shareText}>
                  {sharingBusy
                    ? "Updating…"
                    : item.visibility === "friends"
                      ? "Make private again"
                      : "Share with friends"}
                </Text>
              </Pressable>
            )}
            {!!sharingError && (
              <Text accessibilityRole="alert" style={styles.error}>
                {sharingError}
              </Text>
            )}
          </>
        )}
      </View>
    </View>
  );
}

export function EncounterFeed({ refreshKey, range }: Props) {
  const [items, setItems] = useState<SavedEncounter[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [reload, setReload] = useState(0);
  const accountGeneration = useRef(0);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
      accountGeneration.current += 1;
      setItems([]);
      setSignedOut(!session);
      setLoading(true);
      setLoadingMore(false);
      setReload((value) => value + 1);
    });
    return () => subscription.unsubscribe();
  }, []);

  const start = range?.start;
  const end = range?.end;
  useEffect(() => {
    let active = true;
    const generation = accountGeneration.current;
    async function load() {
      await Promise.resolve();
      if (!active || generation !== accountGeneration.current) return;
      setLoading(true);
      setError("");
      setItems([]);
      try {
        const ownerId = await currentUserId();
        if (!ownerId) {
          if (active && generation === accountGeneration.current)
            setSignedOut(true);
          return;
        }
        const page = await listMyEncounters(
          ownerId,
          0,
          pageSize,
          start && end ? { start, end } : undefined,
        );
        if (active && generation === accountGeneration.current) {
          setSignedOut(false);
          setItems(page);
          setHasMore(page.length === pageSize);
        }
      } catch {
        if (active && generation === accountGeneration.current)
          setError(
            "Could not load your memories. Check your connection and try again.",
          );
      } finally {
        if (active && generation === accountGeneration.current)
          setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [refreshKey, reload, start, end]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const generation = accountGeneration.current;
    setLoadingMore(true);
    setError("");
    try {
      const ownerId = await currentUserId();
      if (!ownerId) throw new Error("Signed out");
      const page = await listMyEncounters(
        ownerId,
        items.length,
        pageSize,
        start && end ? { start, end } : undefined,
      );
      if (generation === accountGeneration.current) {
        setItems((previous) => [...previous, ...page]);
        setHasMore(page.length === pageSize);
      }
    } catch {
      if (generation === accountGeneration.current)
        setError("Could not load more memories. Try again.");
    } finally {
      if (generation === accountGeneration.current) setLoadingMore(false);
    }
  }, [end, hasMore, items.length, loadingMore, start]);

  if (loading)
    return <Text style={styles.message}>Opening your memories…</Text>;
  if (signedOut)
    return (
      <View style={styles.signedOut}>
        <Text style={styles.message}>
          Sign in to see your private memories.
        </Text>
        <Pressable
          onPress={() => router.push("/account")}
          style={styles.action}
        >
          <Text style={styles.actionText}>Go to sign in</Text>
        </Pressable>
      </View>
    );
  return (
    <View style={styles.feed}>
      {!items.length && !error && (
        <Text style={styles.message}>No encounters saved here yet.</Text>
      )}
      {items.map((item) => (
        <EncounterCard
          key={item.id}
          item={item}
          onUpdated={(animalLabel, animalKind) => {
            setItems((previous) =>
              previous.map((entry) =>
                entry.id === item.id
                  ? { ...entry, animalLabel, animalKind }
                  : entry,
              ),
            );
          }}
          onSharingChanged={(visibility) => {
            setItems((previous) =>
              previous.map((entry) =>
                entry.id === item.id ? { ...entry, visibility } : entry,
              ),
            );
          }}
        />
      ))}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <Pressable
        onPress={() => setReload((value) => value + 1)}
        style={styles.action}
      >
        <Text style={styles.actionText}>Refresh</Text>
      </Pressable>
      {hasMore && (
        <Pressable
          onPress={loadMore}
          disabled={loadingMore}
          style={styles.action}
        >
          <Text style={styles.actionText}>
            {loadingMore ? "Loading…" : "Load more"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  feed: { gap: 13 },
  signedOut: { alignItems: "center" },
  message: { color: colors.muted, fontSize: 12, lineHeight: 19, padding: 16 },
  card: {
    backgroundColor: colors.paper,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.line,
  },
  photo: { width: "100%", height: 190, backgroundColor: colors.paleGreen },
  photoError: { justifyContent: "center", alignItems: "center" },
  cardBody: { padding: 13 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  name: { color: colors.ink, fontFamily: "serif", fontSize: 21 },
  editAction: { paddingHorizontal: 8, paddingVertical: 6 },
  shareAction: { alignSelf: "flex-start", paddingVertical: 10, marginTop: 4 },
  shareText: { color: colors.green, fontWeight: "700", fontSize: 12 },
  editLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "700",
    marginBottom: 6,
  },
  editInput: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: "#FFF",
    borderRadius: 8,
    padding: 10,
    color: colors.ink,
    fontSize: 13,
  },
  kindRow: { flexDirection: "row", gap: 7, marginTop: 10 },
  kindChip: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  kindChipSelected: {
    backgroundColor: colors.paleGreen,
    borderColor: colors.green,
  },
  kindText: { color: colors.muted, fontSize: 11 },
  kindTextSelected: { color: colors.green, fontWeight: "700" },
  editActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 8,
  },
  detail: { color: colors.muted, fontSize: 11, marginTop: 5 },
  error: { color: "#A4453C", fontSize: 12 },
  action: { alignSelf: "center", padding: 10 },
  actionText: { color: colors.green, fontWeight: "700", fontSize: 12 },
});
