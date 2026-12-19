import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { currentUserId } from "../encounters/encounterRepository";
import { Icon } from "../../shared/Icon";
import { Thread } from "../chat/Thread";
import { previews, type Message } from "../chat/chatRepository";
import { getSupabaseClient } from "../../shared/supabase/client";
import { colors } from "../../shared/theme";
import {
  listMyFriendships,
  myPublicUsername,
  type FriendAction,
  type Friendship,
  type PublicPerson,
} from "./friendsRepository";
import { changeFriendship, searchUsername } from "./friendsService";

function Action({
  label,
  onPress,
  disabled,
  quiet,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  quiet?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.action,
        quiet && styles.quietAction,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.actionText, quiet && styles.quietText]}>
        {label}
      </Text>
    </Pressable>
  );
}

function PersonCard({
  item,
  busy,
  act,
  onPhotos,
}: {
  item: Friendship;
  onPhotos: (id: string) => void;
  busy: boolean;
  act: (id: string, action: FriendAction) => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.personName}>
        {item.display_name || `@${item.public_username ?? "explorer"}`}
      </Text>
      {!!item.public_username && (
        <Text style={styles.handle}>@{item.public_username}</Text>
      )}
      <Text style={styles.body}>
        {item.state === "pending"
          ? item.requested_by_me
            ? "Waiting for a reply"
            : "Sent you a request"
          : item.state === "accepted"
            ? "Friend"
            : item.state === "blocked"
              ? "Blocked by you"
              : "Request declined"}
      </Text>
      <View style={styles.actions}>
        {item.state === "accepted" && (
          <Action
            label="View photos"
            disabled={busy}
            onPress={() => onPhotos(item.other_id)}
          />
        )}
        {item.state === "pending" && !item.requested_by_me && (
          <>
            <Action
              label="Accept"
              disabled={busy}
              onPress={() => act(item.other_id, "accept")}
            />
            <Action
              label="Decline"
              quiet
              disabled={busy}
              onPress={() => act(item.other_id, "decline")}
            />
          </>
        )}
        {item.state === "pending" && item.requested_by_me && (
          <Action
            label="Cancel"
            quiet
            disabled={busy}
            onPress={() => act(item.other_id, "cancel")}
          />
        )}
        {(item.state === "pending" || item.state === "accepted") && (
          <Action
            label="Block"
            quiet
            disabled={busy}
            onPress={() => act(item.other_id, "block")}
          />
        )}
        {item.state === "blocked" && item.blocked_by_me && (
          <Action
            label="Unblock"
            quiet
            disabled={busy}
            onPress={() => act(item.other_id, "unblock")}
          />
        )}
      </View>
    </View>
  );
}

export function FriendsPanel({ onPhotos }: { onPhotos: (id: string) => void }) {
  const [manage, setManage] = useState(false);
  const [peer, setPeer] = useState<Friendship>();
  const [latest, setLatest] = useState<Message[]>([]);
  const [me, setMe] = useState("");
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [ready, setReady] = useState(false);
  const [username, setUsername] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [found, setFound] = useState<PublicPerson | null>(null);
  const [searched, setSearched] = useState(false);
  const [connections, setConnections] = useState<Friendship[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;
      generation.current += 1;
      setPeer(undefined);
      setLatest([]);
      setMe("");
      setManage(false);
      setFilter("");
      setNotice("");
      setError("");
      setFound(null);
      setSearched(false);
      setConnections([]);
      setUsername("");
      setSearchInput("");
      setSignedOut(!session);
      setReload((value) => value + 1);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    const current = generation.current;
    async function load() {
      setLoading(true);
      setError("");
      setReady(false);
      try {
        const userId = await currentUserId();
        if (!active || current !== generation.current) return;
        if (!userId) {
          setSignedOut(true);
          return;
        }
        setSignedOut(false);
        const [handle, rows] = await Promise.all([
          myPublicUsername(),
          listMyFriendships(),
        ]);
        if (!active || current !== generation.current) return;
        setSignedOut(false);
        setMe(userId);
        setUsername(handle ?? "");
        setConnections(rows);
        setReady(true);
        setLoading(false);
        const messages = await previews().catch(() => []);
        if (active && current === generation.current) setLatest(messages);
      } catch (cause) {
        if (active && current === generation.current)
          setError(
            cause instanceof Error ? cause.message : "Could not load friends.",
          );
      } finally {
        if (active && current === generation.current) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [reload]);

  useEffect(() => {
    if (!peer && !manage) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (peer) {
        setPeer(undefined);
        setReload((n) => n + 1);
      } else setManage(false);
      return true;
    });
    return () => back.remove();
  }, [peer, manage]);
  async function search() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setFound(null);
    setSearched(false);
    try {
      setFound(await searchUsername(searchInput));
      setSearched(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not search.");
    } finally {
      setBusy(false);
    }
  }

  async function act(targetId: string, action: FriendAction) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await changeFriendship(targetId, action);
      setConnections(await listMyFriendships());
      if (action === "block" || action === "unblock") {
        setFound(null);
        setSearched(false);
      }
      setNotice(
        {
          send: "Request sent.",
          accept: "You are friends now.",
          decline: "Request declined.",
          cancel: "Request cancelled.",
          block: "Account blocked.",
          unblock: "Account unblocked.",
        }[action],
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not update friendship.",
      );
    } finally {
      setBusy(false);
    }
  }

  const existing = found
    ? connections.find((item) => item.other_id === found.id)
    : null;
  const incoming = connections.filter(
    (item) => item.state === "pending" && !item.requested_by_me,
  );
  const outgoing = connections.filter(
    (item) => item.state === "pending" && item.requested_by_me,
  );
  const friends = connections.filter((item) => item.state === "accepted");
  const blocked = connections.filter((item) => item.state === "blocked");
  const declined = connections.filter((item) => item.state === "declined");
  const groups = [
    ["REQUESTS FOR YOU", incoming],

    ["SENT REQUESTS", outgoing],
    ["PAST REQUESTS", declined],
    ["BLOCKED ACCOUNTS", blocked],
  ] as const;

  if (peer)
    return (
      <Thread
        key={peer.other_id}
        peer={peer}
        back={() => {
          setPeer(undefined);
          setReload((n) => n + 1);
        }}
        photos={() => onPhotos(peer.other_id)}
        block={() => {
          setPeer(undefined);
          void act(peer.other_id, "block");
        }}
      />
    );
  const last = new Map(
    latest.map((m) => [m.sender_id === me ? m.recipient_id : m.sender_id, m]),
  );
  const rows = friends
    .filter((f) =>
      ((f.display_name || "") + " @" + f.public_username)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (last.get(b.other_id)?.id ?? 0) - (last.get(a.other_id)?.id ?? 0),
    );
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={manage ? "Back to chats" : "Add friends"}
          style={[styles.round, !manage && styles.plus]}
          onPress={() => {
            setManage(!manage);
            setNotice("");
            setError("");
          }}
        >
          <Icon
            name={manage ? "back" : "add"}
            color={manage ? colors.ink : colors.paper}
            size={26}
          />
          {!manage && incoming.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.count}>{incoming.length}</Text>
            </View>
          )}
        </Pressable>
        <Text style={styles.title}>
          {manage ? "Add friends" : "Chats"}
          <Text style={{ color: colors.rust }}>.</Text>
        </Text>
        <Pressable
          accessibilityLabel="Refresh friends"
          accessibilityRole="button"
          style={styles.round}
          disabled={busy || loading}
          onPress={() => setReload((n) => n + 1)}
        >
          <Icon name="refresh" size={21} color={colors.green} />
        </Pressable>
      </View>
      <ScrollView
        key={manage ? "manage" : "chats"}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {loading ? (
          <ActivityIndicator color={colors.green} style={styles.loading} />
        ) : signedOut ? (
          <View style={styles.card}>
            <Text style={styles.body}>Sign in to find friends.</Text>
            <Action
              label="Go to sign in"
              onPress={() => router.push("/account")}
            />
          </View>
        ) : !ready ? (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
            <Action
              label="Try again"
              onPress={() => setReload((value) => value + 1)}
            />
          </View>
        ) : !manage ? (
          <>
            {friends.length > 0 && (
              <TextInput
                accessibilityLabel="Search chats"
                value={filter}
                onChangeText={setFilter}
                placeholder="Search friends"
                placeholderTextColor={colors.muted}
                style={styles.search}
              />
            )}
            {incoming.length > 0 && (
              <Pressable
                style={styles.requests}
                onPress={() => setManage(true)}
              >
                <Icon name="friends" color={colors.green} />
                <Text style={styles.label}>
                  Friend requests · {incoming.length}
                </Text>
                <Icon name="next" size={20} />
              </Pressable>
            )}
            {!!error && <Text style={styles.error}>{error}</Text>}
            {!!notice && <Text style={styles.notice}>{notice}</Text>}
            {rows.map((f, i) => {
              const name = f.display_name || "@" + f.public_username;
              const msg = last.get(f.other_id);
              return (
                <View key={f.other_id} style={styles.row}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={"Chat with " + name}
                    style={styles.contact}
                    onPress={() => setPeer(f)}
                  >
                    <View
                      style={[
                        styles.avatar,
                        {
                          backgroundColor: [
                            "#DCE6D5",
                            "#F1DCC6",
                            "#D7E5E4",
                            "#E6DCEC",
                          ][i % 4],
                        },
                      ]}
                    >
                      <Text style={styles.initial}>
                        {Array.from(name.replace(/^@/, ""))[0]?.toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, gap: 5 }}>
                      <View style={styles.line}>
                        <Text numberOfLines={1} style={styles.label}>
                          {name}
                        </Text>
                        {msg && (
                          <Text style={styles.date}>
                            {new Date(msg.created_at).toLocaleDateString(
                              "en-US",
                              { month: "short", day: "numeric" },
                            )}
                          </Text>
                        )}
                      </View>
                      <Text numberOfLines={1} style={styles.body}>
                        {msg
                          ? (msg.sender_id === me ? "You: " : "") + msg.body
                          : "@" + f.public_username}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={"View photos by " + name}
                    style={styles.round}
                    onPress={() => onPhotos(f.other_id)}
                  >
                    <Icon name="gallery" size={21} color={colors.green} />
                  </Pressable>
                </View>
              );
            })}
            {!rows.length && (
              <View style={styles.empty}>
                <Icon name="chat" color={colors.green} size={34} />
                <Text style={styles.personName}>
                  {friends.length ? "No matches" : "Start a conversation"}
                </Text>
                <Text style={styles.body}>
                  {friends.length
                    ? "Try a name or @username."
                    : "Tap + to find a friend."}
                </Text>
              </View>
            )}
          </>
        ) : (
          <>
            {!!username && (
              <Text style={styles.ownHandle}>You are @{username}</Text>
            )}
            {!!username ? (
              <>
                <Text style={styles.sectionLabel}>FIND A FRIEND</Text>
                <View style={styles.card}>
                  <Text style={styles.body}>Search by exact @username.</Text>
                  <TextInput
                    accessibilityLabel="Find a public username"
                    value={searchInput}
                    onChangeText={setSearchInput}
                    onSubmitEditing={search}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={25}
                    placeholder="@username"
                    placeholderTextColor={colors.muted}
                    style={styles.input}
                  />
                  <Action
                    label="Find account"
                    onPress={search}
                    disabled={busy}
                  />
                  {searched && !found && (
                    <Text style={styles.body}>
                      No public account found with that username.
                    </Text>
                  )}
                  {found && (
                    <View style={styles.result}>
                      <Text style={styles.personName}>
                        {found.display_name || `@${found.public_username}`}
                      </Text>
                      <Text style={styles.handle}>
                        @{found.public_username}
                      </Text>
                      {existing ? (
                        <Text style={styles.body}>
                          {existing.state === "accepted"
                            ? "Already friends"
                            : existing.state === "pending"
                              ? existing.requested_by_me
                                ? "Request sent"
                                : "Reply below"
                              : "Previous request declined"}
                        </Text>
                      ) : (
                        <Action
                          label="Send friend request"
                          disabled={busy}
                          onPress={() => act(found.id, "send")}
                        />
                      )}
                    </View>
                  )}
                </View>
              </>
            ) : (
              <View style={styles.card}>
                <Text style={styles.body}>
                  This older account needs a one-time @username. Set it in
                  Account to start finding friends.
                </Text>
                <Action
                  label="Open account"
                  onPress={() => router.push("/account")}
                />
              </View>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
            {!!notice && (
              <Text accessibilityLiveRegion="polite" style={styles.notice}>
                {notice}
              </Text>
            )}
            {groups.map(
              ([heading, rows]) =>
                rows.length > 0 && (
                  <View key={heading} style={styles.group}>
                    <Text style={styles.sectionLabel}>{heading}</Text>
                    {rows.map((item) => (
                      <PersonCard
                        key={item.other_id}
                        item={item}
                        busy={busy}
                        act={act}
                        onPhotos={onPhotos}
                      />
                    ))}
                  </View>
                ),
            )}
            {!groups.some(([, items]) => items.length) && (
              <View style={styles.card}>
                <Text style={styles.body}>Invitations will appear here.</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.paper,
  },
  plus: { backgroundColor: colors.green },
  title: {
    fontFamily: "serif",
    fontSize: 30,
    fontWeight: "600",
    color: colors.ink,
  },
  badge: {
    position: "absolute",
    right: -4,
    top: -3,
    minWidth: 19,
    height: 19,
    borderRadius: 12,
    backgroundColor: colors.rust,
    alignItems: "center",
    justifyContent: "center",
  },
  count: { fontSize: 11, color: colors.paper, fontWeight: "700" },
  search: {
    borderRadius: 24,
    paddingHorizontal: 18,
    minHeight: 46,
    backgroundColor: colors.paper,
    fontSize: 15,
    color: colors.ink,
  },
  requests: {
    backgroundColor: colors.paleGreen,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  contact: { flex: 1, flexDirection: "row", alignItems: "center", gap: 13 },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontFamily: "serif", fontSize: 26, color: colors.ink },
  line: { flexDirection: "row", alignItems: "center", gap: 4 },
  label: { flex: 1, fontWeight: "600", fontSize: 16, color: colors.ink },
  date: { color: colors.muted, fontSize: 11 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 60 },
  ownHandle: {
    color: colors.green,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 8,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 45,
    gap: 12,
  },
  loading: { marginTop: 25 },
  sectionLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
    marginTop: 16,
  },
  group: { gap: 9 },
  card: {
    backgroundColor: colors.paper,
    borderRadius: 14,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  body: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  input: {
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 12,
    color: colors.ink,
    fontSize: 14,
  },
  action: {
    backgroundColor: colors.green,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    alignSelf: "flex-start",
  },
  quietAction: { backgroundColor: colors.paleGreen },
  actionText: { color: "#FFF", fontWeight: "700", fontSize: 14 },
  quietText: { color: colors.green },
  disabled: { opacity: 0.5 },
  result: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 12,
    gap: 5,
  },
  personName: { color: colors.ink, fontFamily: "serif", fontSize: 19 },
  handle: { color: colors.green, fontSize: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  error: { color: "#A4453C", fontSize: 14, lineHeight: 20 },
  notice: { color: colors.green, fontSize: 14, lineHeight: 20 },
});
