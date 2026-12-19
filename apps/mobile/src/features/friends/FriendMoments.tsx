import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getSupabaseClient } from "../../shared/supabase/client";
import { Icon } from "../../shared/Icon";
import { colors } from "../../shared/theme";
import {
  listFriendMoments,
  loadCircle,
  type Circle,
  type FriendMoment,
} from "./friendMomentsRepository";
import { MomentPager } from "./MomentPager";

const pageSize = 12;
export type MomentStatus =
  "loading" | "ready" | "empty" | "signedOut" | "noFriends" | "error";
type Props = {
  visible: boolean;
  initialPerson?: string;
  pullRevision: number;
  onStatus: (status: MomentStatus) => void;
  onClose: () => void;
};

export function FriendMoments({
  visible,
  initialPerson,
  pullRevision,
  onStatus,
  onClose,
}: Props) {
  const [circle, setCircle] = useState<Circle | null>();
  const [person, setPerson] = useState(initialPerson);
  const [menu, setMenu] = useState(false);
  const [items, setItems] = useState<FriendMoment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [more, setMore] = useState(false);
  const [reload, setReload] = useState(0);
  const [checking, setChecking] = useState(true);
  const generation = useRef(0);
  const pending = useRef(false);
  const wasVisible = useRef(false);
  function reset() {
    generation.current++;
    setMore(false);
    setMoreError(false);
    setError(false);
    setMenu(false);
    setPerson(undefined);
    setCircle(undefined);
    setItems([]);
    setLoading(true);
    setReload((r) => r + 1);
  }
  const showFrame =
    !!person || items.length > 0 || !!(visible && loading && circle);
  const status: MomentStatus = showFrame
    ? "ready"
    : loading || checking
      ? "loading"
      : error
        ? "error"
        : !circle
          ? "signedOut"
          : circle.friends.length
            ? "empty"
            : "noFriends";
  useEffect(() => {
    onStatus(status);
  }, [onStatus, status]);
  useEffect(() => {
    const auth = getSupabaseClient()?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") reset();
    });
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") reset();
    });
    return () => {
      auth?.data.subscription.unsubscribe();
      app.remove();
    };
  }, []);
  useEffect(() => {
    if (!visible && wasVisible.current && showFrame) reset();
    wasVisible.current = visible;
  }, [visible, showFrame]);
  useEffect(() => {
    if (!menu) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenu(false);
      return true;
    });
    return () => back.remove();
  }, [menu]);
  useEffect(() => {
    const request = ++generation.current;
    pending.current = false;
    async function load() {
      try {
        // A friend can post while the camera is open. Recheck on the very
        // first movement, keeping the preloaded frame until the result arrives.
        setChecking(true);
        setError(false);
        const group = await loadCircle();
        if (request !== generation.current) return;
        setCircle(group);
        if (!group) {
          setItems([]);
          setMore(false);
          return;
        }
        const page = await listFriendMoments(group, pageSize, person);
        if (request !== generation.current) return;
        setItems(page);
        setMore(page.length === pageSize);
      } catch {
        if (request === generation.current) {
          setItems([]);
          setError(true);
        }
      } finally {
        if (request === generation.current) {
          setChecking(false);
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      generation.current = request + 1;
    };
  }, [reload, person, pullRevision]);
  function select(id?: string, force = false) {
    setMenu(false);
    if (id === person && !force) return;
    generation.current++;
    setError(false);
    setMoreError(false);
    setMore(false);
    setLoading(true);
    setItems([]);
    setPerson(id);
    setReload((r) => r + 1);
  }
  async function loadMore() {
    if (pending.current || !circle || !more) return;
    const request = generation.current;
    pending.current = true;
    setMoreError(false);
    try {
      const page = await listFriendMoments(
        circle,
        pageSize,
        person,
        items.at(-1),
      );
      if (request !== generation.current) return;
      setItems((previous) => [...previous, ...page]);
      setMore(page.length === pageSize);
    } catch {
      if (request === generation.current) setMoreError(true);
    } finally {
      if (request === generation.current) pending.current = false;
    }
  }

  const choices = [
    { id: undefined, name: "All", detail: "You and your friends" },
    ...(circle
      ? [
          {
            id: circle.userId,
            name: "You",
            detail: circle.myName || "All your photos",
          },
          ...circle.friends.map((friend) => ({
            id: friend.other_id,
            name: friend.display_name || "@" + friend.public_username,
            detail:
              friend.display_name && friend.public_username
                ? "@" + friend.public_username
                : "",
          })),
        ]
      : []),
  ];
  const selected = choices.find((c) => c.id === person)?.name ?? "All";
  if (!showFrame) {
    return (
      <View style={styles.pullStrip}>
        {loading || checking ? (
          <ActivityIndicator color={colors.green} />
        ) : (
          <Text style={styles.hint}>
            {error
              ? "Couldn’t refresh photos"
              : circle === null
                ? "Sign in to see photos"
                : "No photos yet"}
          </Text>
        )}
      </View>
    );
  }
  return (
    <View style={styles.viewer}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close photos"
          onPress={onClose}
          style={styles.tool}
        >
          <Icon name="back" color={colors.green} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Filter moments, " + selected}
          accessibilityState={{ expanded: menu }}
          disabled={!circle}
          onPress={() => setMenu(!menu)}
          style={styles.pill}
        >
          <Text style={styles.selected} numberOfLines={1}>
            {selected}
          </Text>
          {!!circle && <Icon name={menu ? "up" : "down"} size={20} />}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh moments"
          disabled={loading || checking}
          onPress={() => select(person, true)}
          style={styles.tool}
        >
          {checking ? (
            <ActivityIndicator color={colors.green} />
          ) : (
            <Icon name="refresh" color={colors.green} />
          )}
        </Pressable>
      </View>
      {loading ? (
        <View style={styles.empty}>
          <ActivityIndicator color={colors.green} />
        </View>
      ) : items.length > 0 ? (
        <MomentPager
          key={items[0].id}
          visible={visible && !menu && !checking}
          items={items}
          onPerson={select}
          onNearEnd={loadMore}
        />
      ) : (
        <View style={styles.empty}>
          <Text style={styles.title}>
            {error ? "Couldn’t load photos" : "No photos yet"}
          </Text>
          <Text style={styles.hint}>
            {error
              ? "Check your connection and try again."
              : person === circle?.userId
                ? "Save a photo to see it here."
                : "This friend hasn’t shared any photos yet."}
          </Text>
          <Pressable
            accessibilityRole="button"
            style={styles.cta}
            onPress={() => (error ? select(person, true) : select())}
          >
            <Text style={styles.ctaText}>
              {error ? "Try again" : "Show all"}
            </Text>
          </Pressable>
        </View>
      )}
      {moreError && (
        <Pressable onPress={loadMore} style={styles.retry}>
          <Text style={styles.hint}>Tap to retry older photos</Text>
        </Pressable>
      )}
      {menu && (
        <View style={styles.overlay} accessibilityViewIsModal>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close filter"
            onPress={() => setMenu(false)}
            style={styles.scrim}
          />
          <ScrollView style={styles.menu} showsVerticalScrollIndicator={false}>
            {choices.map((choice) => (
              <Pressable
                key={choice.id ?? "all"}
                accessibilityRole="button"
                accessibilityState={{ selected: choice.id === person }}
                onPress={() => select(choice.id)}
                style={styles.row}
              >
                <View style={styles.avatar}>
                  {choice.id ? (
                    <Text style={styles.selected}>
                      {choice.name.slice(0, 1).toUpperCase()}
                    </Text>
                  ) : (
                    <Icon name="friends" color={colors.green} size={20} />
                  )}
                </View>
                <View style={styles.copy}>
                  <Text numberOfLines={1} style={styles.selected}>
                    {choice.name}
                  </Text>
                  {!!choice.detail && (
                    <Text numberOfLines={1} style={styles.detail}>
                      {choice.detail}
                    </Text>
                  )}
                </View>
                {choice.id === person && (
                  <Icon name="check" color={colors.green} size={19} />
                )}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: colors.cream },
  header: {
    height: 66,
    flexDirection: "row",
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "space-between",
  },
  tool: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    minWidth: 100,
    maxWidth: "63%",
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 25,
    backgroundColor: colors.paper,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  selected: {
    fontWeight: "600",
    color: colors.ink,
    fontSize: 16,
    flexShrink: 1,
  },
  empty: {
    flex: 1,
    margin: 16,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    padding: 25,
    backgroundColor: colors.paper,
    gap: 12,
  },
  pullStrip: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 64,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    color: colors.ink,
    fontSize: 28,
    fontFamily: "serif",
    textAlign: "center",
  },
  hint: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 21,
    maxWidth: 260,
  },
  cta: {
    paddingHorizontal: 23,
    marginTop: 8,
    height: 46,
    borderRadius: 24,
    backgroundColor: colors.green,
    justifyContent: "center",
  },
  ctaText: { fontSize: 14, fontWeight: "600", color: colors.paper },
  retry: { padding: 10, alignItems: "center" },
  overlay: { ...StyleSheet.absoluteFill, top: 66, alignItems: "center" },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: "#1F312D55" },
  menu: {
    width: "82%",
    maxHeight: "74%",
    backgroundColor: colors.paper,
    borderRadius: 24,
    flexGrow: 0,
    marginTop: 5,
  },
  row: {
    minHeight: 63,
    paddingHorizontal: 16,
    gap: 12,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  avatar: {
    backgroundColor: colors.paleGreen,
    width: 37,
    height: 37,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: 2 },
  detail: { fontSize: 12, color: colors.muted },
});
