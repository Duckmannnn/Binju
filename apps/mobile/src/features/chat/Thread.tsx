import { useEffect, useState, useRef } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { randomUUID } from "expo-crypto";
import { Icon } from "../../shared/Icon";
import { colors } from "../../shared/theme";
import type { Friendship } from "../friends/friendsRepository";
import { history, send, type Message } from "./chatRepository";

export function Thread({
  peer,
  back,
  photos,
  block,
}: {
  peer: Friendship;
  back: () => void;
  photos: () => void;
  block: () => void;
}) {
  const [rows, setRows] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "offline">(
    "loading",
  );
  const [reload, setReload] = useState(0);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  const request = useRef<string | null>(null);
  const lock = useRef(false);
  const id = peer.other_id;
  const name = peer.display_name || "@" + peer.public_username;
  useEffect(() => {
    let active = true;
    history(id)
      .then((page) => {
        if (active) {
          setRows(page);
          setMore(page.length === 30);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (active) {
          setRows([]);
          setStatus("offline");
        }
      });
    return () => {
      active = false;
    };
  }, [id, reload]);
  async function submit() {
    if (lock.current || !draft.trim() || status !== "ready") return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      request.current ??= randomUUID();
      const message = await send(id, draft.trim(), request.current);
      setRows((old) =>
        [message, ...old.filter((m) => m.id !== message.id)].sort(
          (a, b) => b.id - a.id,
        ),
      );
      request.current = null;
      setDraft("");
    } catch {
      setError("Delivery unconfirmed. Tap send to retry.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  async function older() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const page = await history(id, rows.at(-1)?.id);
      setRows((old) => [...old, ...page]);
      setMore(page.length === 30);
    } catch {
      setError("Couldn’t load earlier messages. Try again.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={s.bar}>
        <Pressable
          accessibilityLabel="Back to chats"
          onPress={back}
          style={s.tool}
        >
          <Icon name="back" />
        </Pressable>
        <Pressable
          onPress={() => setDetails(!details)}
          style={s.title}
          accessibilityLabel="Conversation details"
        >
          <Text numberOfLines={1} style={s.name}>
            {name}
          </Text>
          <Text style={s.meta}>@{peer.public_username}</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="View photos"
          onPress={photos}
          style={s.tool}
        >
          <Icon name="gallery" />
        </Pressable>
        <Pressable
          accessibilityLabel="Refresh messages"
          disabled={busy || status === "loading"}
          onPress={() => {
            setStatus("loading");
            setError("");
            setReload((n) => n + 1);
          }}
          style={s.tool}
        >
          <Icon name="refresh" size={20} />
        </Pressable>
      </View>
      {details && (
        <Pressable onPress={block} style={s.link}>
          <Text style={{ color: colors.rust }}>Block account</Text>
        </Pressable>
      )}
      {status === "ready" && rows.length ? (
        <FlatList
          inverted
          data={rows}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 14 }}
          ListFooterComponent={
            more ? (
              <Pressable onPress={older} style={s.link}>
                <Text style={s.meta}>Earlier messages</Text>
              </Pressable>
            ) : undefined
          }
          renderItem={({ item }) => {
            const mine = item.sender_id !== id;
            return (
              <View style={[s.bubble, mine && s.mine]}>
                <Text
                  style={{
                    color: mine ? colors.paper : colors.ink,
                    fontSize: 16,
                    lineHeight: 22,
                  }}
                >
                  {item.body}
                </Text>
                <Text
                  style={[
                    s.time,
                    { color: mine ? colors.paleGreen : colors.muted },
                  ]}
                >
                  {new Date(item.created_at).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </Text>
              </View>
            );
          }}
        />
      ) : (
        <View style={s.empty}>
          <View style={s.initial}>
            <Text style={s.letter}>{name[0].toUpperCase()}</Text>
          </View>
          <Text style={s.name}>{name}</Text>
          <Text style={s.meta}>
            {status === "ready"
              ? "Say hello to start your chat."
              : status === "loading"
                ? "Opening chat…"
                : "Chat is unavailable. You can still view shared photos."}
          </Text>
          <Pressable onPress={photos} style={s.link}>
            <Text style={s.green}>View photos</Text>
          </Pressable>
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.meta}>
          {error}
        </Text>
      )}
      {status === "ready" && (
        <View style={s.composer}>
          <TextInput
            accessibilityLabel="Message"
            placeholder="Message…"
            placeholderTextColor={colors.muted}
            value={draft}
            editable={!busy}
            multiline
            maxLength={2000}
            style={s.input}
            onChangeText={(v) => {
              request.current = null;
              setError("");
              setDraft(v);
            }}
          />
          <Pressable
            accessibilityLabel="Send message"
            accessibilityRole="button"
            disabled={busy || !draft.trim()}
            onPress={submit}
            style={[
              s.tool,
              s.send,
              (!draft.trim() || busy) && { opacity: 0.45 },
            ]}
          >
            <Icon name="send" color={colors.paper} />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    padding: 8,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  tool: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1, alignItems: "center" },
  name: { fontSize: 19, fontWeight: "600", color: colors.ink },
  meta: {
    color: colors.muted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
  bubble: {
    alignSelf: "flex-start",
    maxWidth: "83%",
    backgroundColor: colors.paper,
    borderRadius: 21,
    borderBottomLeftRadius: 6,
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginVertical: 3,
  },
  mine: {
    backgroundColor: colors.green,
    alignSelf: "flex-end",
    borderBottomLeftRadius: 21,
    borderBottomRightRadius: 6,
  },
  time: { fontSize: 10, marginTop: 4, alignSelf: "flex-end" },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    padding: 24,
  },
  initial: {
    backgroundColor: colors.paleGreen,
    borderRadius: 42,
    width: 84,
    height: 84,
    alignItems: "center",
    justifyContent: "center",
  },
  letter: { fontFamily: "serif", fontSize: 39, color: colors.green },
  green: { color: colors.green, fontWeight: "600" },
  link: { alignSelf: "center", padding: 12 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    padding: 12,
  },
  input: {
    flex: 1,
    backgroundColor: colors.paper,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
    minHeight: 46,
    maxHeight: 115,
    fontSize: 16,
    color: colors.ink,
  },
  send: { backgroundColor: colors.green, borderRadius: 23 },
});
