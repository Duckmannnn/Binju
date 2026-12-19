import { router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SafeAreaView } from "react-native-safe-area-context";

import { CapturePanel } from "../features/capture/CapturePanel";
import {
  FriendMoments,
  type MomentStatus,
} from "../features/friends/FriendMoments";
import { opensMoments } from "../features/friends/momentSwipe";
import { FriendsPanel } from "../features/friends/FriendsPanel";
import { JournalPanel } from "../features/journal/JournalPanel";

import { getSupabaseClient } from "../shared/supabase/client";
import { Icon } from "../shared/Icon";
import { colors } from "../shared/theme";

const panels = ["journal", "capture", "friends"] as const;
type Panel = (typeof panels)[number];

export default function HomeScreen() {
  const pathname = usePathname();
  const [panel, setPanel] = useState<Panel>("capture");
  const [viewer, setViewer] = useState(false);
  const [album, setAlbum] = useState(false);
  const [friend, setFriend] = useState<string>();
  const [pullRevision, setPullRevision] = useState(0);
  const [status, setStatus] = useState<MomentStatus>("loading");
  const [saveNotice, setSaveNotice] = useState("");
  const [draft, setDraft] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [height, setHeight] = useState(0);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const progress = useSharedValue(0);
  const start = useSharedValue(0);
  const canPull = pathname === "/" && panel === "capture" && !viewer && !draft;

  // The detector stays still. Only the content above the tab bar follows the finger.
  const reveal = status === "ready";
  const travel = useSharedValue(0);
  useEffect(() => {
    travel.set(withTiming(reveal ? height : 64, { duration: 160 }));
  }, [height, reveal, travel]);
  const cameraStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -progress.value * travel.value }],
  }));
  const momentsStyle = useAnimatedStyle(() => ({
    // Reveal the photo first, instead of pulling its caption and controls
    // across the camera before any image is visible.
    transform: [
      {
        translateY: reveal
          ? (1 - progress.value) * Math.min(height * 0.32, 206)
          : height - progress.value * travel.value,
      },
    ],
  }));
  function checkLatest() {
    setPullRevision((value) => value + 1);
  }
  const pull = usePanGesture({
    enabled: canPull && height > 0,
    activeOffsetY: -4,
    failOffsetX: [-24, 24],
    maxPointers: 1,
    onActivate: () => {
      cancelAnimation(progress);
      start.value = progress.value;
      scheduleOnRN(checkLatest);
    },
    onUpdate: (event) => {
      progress.value = Math.max(
        0,
        Math.min(1, start.value - event.translationY / height),
      );
    },
    onDeactivate: (event) => {
      const open = opensMoments(
        progress.value,
        event.velocityY,
        height,
        event.canceled,
      );
      progress.value = withTiming(
        open ? 1 : 0,
        { duration: 190 },
        (finished) => {
          if (finished && open) scheduleOnRN(setViewer, true);
        },
      );
    },
  });
  function showFriend(id: string) {
    setFriend(id);
    setStatus("ready");
    setPanel("capture");
    setViewer(true);
    progress.set(1);
    travel.set(height);
  }
  const finishClose = useCallback(() => {
    setViewer(false);
    setFriend(undefined);
  }, []);
  const closeMoments = useCallback(() => {
    // Keep the current photo on screen throughout the slide back to Capture.
    progress.set(
      withTiming(0, { duration: 200 }, (finished) => {
        if (finished) scheduleOnRN(finishClose);
      }),
    );
  }, [progress, finishClose]);
  function goTo(target: Panel) {
    if (target === "capture" && viewer) {
      closeMoments();
      return;
    }
    if (target === panel) return;
    setPanel(target);
    setFriend(undefined);
    setSaveNotice("");
    setAlbum(false);
    setStatus("loading");
    setViewer(false);
    progress.set(0);
  }

  useEffect(() => {
    const auth = getSupabaseClient()?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" && pathname === "/account") {
        setPanel("capture");
        setViewer(false);
        setAlbum(false);
        setFriend(undefined);
        setSaveNotice("");
        progress.set(0);
      }
    });
    return () => auth?.data.subscription.unsubscribe();
  }, [pathname, progress]);

  useEffect(() => {
    if (!viewer || reveal || status === "loading") return;
    closeMoments();
  }, [viewer, reveal, status, closeMoments]);

  useEffect(() => {
    if (pathname !== "/" || !viewer) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      closeMoments();
      return true;
    });
    return () => listener.remove();
  }, [viewer, pathname, closeMoments]);

  const viewingPhoto = viewer && reveal;
  const hint =
    status === "error"
      ? "Couldn’t load photos. Swipe up to retry."
      : status === "signedOut"
        ? "Sign in to see shared photos."
        : status === "noFriends"
          ? "Add a friend to see their photos."
          : status === "empty"
            ? "No shared photos yet · Share from Journal"
            : "";

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.layout}>
        <GestureDetector gesture={pull} touchAction={canPull ? "none" : "auto"}>
          <View
            collapsable={false}
            style={styles.viewport}
            onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
            onTouchStart={(event) => {
              gesture.current = {
                x: event.nativeEvent.pageX,
                y: event.nativeEvent.pageY,
              };
            }}
            onTouchCancel={() => {
              gesture.current = null;
            }}
            onTouchEnd={(event) => {
              const origin = gesture.current;
              gesture.current = null;
              if (!origin || viewer || (draft && panel === "capture")) return;
              const dx = event.nativeEvent.pageX - origin.x;
              const dy = event.nativeEvent.pageY - origin.y;
              if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
                goTo(
                  panels[
                    Math.max(
                      0,
                      Math.min(2, panels.indexOf(panel) + (dx < 0 ? 1 : -1)),
                    )
                  ],
                );
              }
            }}
          >
            <Animated.View
              style={[styles.stage, styles.foreground, cameraStyle]}
              pointerEvents={viewingPhoto ? "none" : "auto"}
              accessibilityElementsHidden={viewingPhoto}
              importantForAccessibility={
                viewingPhoto ? "no-hide-descendants" : "auto"
              }
            >
              {panel !== "friends" && (
                <View style={styles.header}>
                  <View style={styles.tool} />
                  <Text style={styles.logo}>
                    binju<Text style={styles.dot}>.</Text>
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Account"
                    onPress={() => router.push("/account")}
                    style={styles.tool}
                  >
                    <Icon name="account" size={28} color={colors.green} />
                  </Pressable>
                </View>
              )}
              <View
                style={[styles.panel, panel !== "capture" && styles.hidden]}
              >
                <CapturePanel
                  active={
                    pathname === "/" && panel === "capture" && !viewingPhoto
                  }
                  onDraft={setDraft}
                  hint={hint}
                  onSaved={(notice) => {
                    setRefreshKey((value) => value + 1);
                    goTo("journal");
                    setAlbum(true);
                    setSaveNotice(notice);
                  }}
                />
              </View>
              {panel === "journal" && (
                <JournalPanel
                  refreshKey={refreshKey}
                  initialAlbum={album}
                  notice={saveNotice}
                />
              )}
              {panel === "friends" && <FriendsPanel onPhotos={showFriend} />}
            </Animated.View>
            {height > 0 &&
              panel === "capture" &&
              (!draft || !!friend) &&
              pathname === "/" && (
                <Animated.View
                  style={[styles.stage, momentsStyle]}
                  pointerEvents={viewingPhoto ? "auto" : "none"}
                  accessibilityElementsHidden={!viewingPhoto}
                  importantForAccessibility={
                    viewingPhoto ? "auto" : "no-hide-descendants"
                  }
                >
                  <FriendMoments
                    visible={viewer}
                    initialPerson={friend}
                    pullRevision={pullRevision}
                    onStatus={setStatus}
                    onClose={closeMoments}
                  />
                </Animated.View>
              )}
          </View>
        </GestureDetector>
        <View style={styles.nav}>
          {panels.map((item) => {
            const selected = item === panel && !viewingPhoto;
            const color = selected ? colors.green : colors.muted;
            return (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityLabel={
                  item === "capture" && viewingPhoto
                    ? "Back to camera"
                    : undefined
                }
                accessibilityState={{ selected }}
                onPress={() => goTo(item)}
                style={styles.navItem}
              >
                <View style={[styles.navIcon, selected && styles.selected]}>
                  <Icon
                    name={item === "capture" ? "camera" : item}
                    size={23}
                    color={color}
                  />
                </View>
                <Text
                  style={[styles.navText, { color }, selected && styles.bold]}
                >
                  {item === "capture"
                    ? "Capture"
                    : item === "friends"
                      ? "Friends"
                      : "Journal"}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  layout: {
    flex: 1,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    overflow: "hidden",
  },
  viewport: { flex: 1, overflow: "hidden" },
  foreground: { zIndex: 1 },
  stage: { ...StyleSheet.absoluteFill, backgroundColor: colors.cream },
  header: {
    height: 66,
    paddingHorizontal: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logo: {
    fontFamily: "serif",
    fontWeight: "700",
    fontSize: 34,
    letterSpacing: -2,
    color: colors.ink,
  },
  dot: { color: colors.rust },
  tool: {
    height: 46,
    width: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  panel: { flex: 1 },
  hidden: { display: "none" },
  nav: {
    flexDirection: "row",
    height: 72,
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    minHeight: 58,
  },
  navIcon: {
    alignItems: "center",
    justifyContent: "center",
    width: 59,
    height: 32,
    borderRadius: 19,
  },
  selected: { backgroundColor: colors.paleGreen },
  navText: { fontSize: 11 },
  bold: { fontWeight: "700" },
});
