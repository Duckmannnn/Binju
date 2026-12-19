import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Icon } from "../../shared/Icon";
import { colors } from "../../shared/theme";
import { nextMomentIndex } from "./momentSwipe";
import {
  friendMomentImageUrl,
  type FriendMoment,
} from "./friendMomentsRepository";

function MomentPhoto({ item }: { item: FriendMoment }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    if (item.objectPath)
      void friendMomentImageUrl(item.objectPath)
        .then((value) => {
          if (live) setUrl(value);
        })
        .catch(() => {
          if (live) setFailed(true);
        });
    return () => {
      live = false;
    };
  }, [item.objectPath, attempt]);
  if (!item.objectPath)
    return <Text style={styles.meta}>Photo no longer available</Text>;
  if (failed)
    return (
      <Pressable
        accessibilityRole="button"
        style={styles.retry}
        onPress={() => {
          setUrl(null);
          setFailed(false);
          setAttempt((a) => a + 1);
        }}
      >
        <Icon name="refresh" />
        <Text style={styles.name}>Retry photo</Text>
      </Pressable>
    );
  return url ? (
    <Image
      source={{ uri: url }}
      resizeMode="cover"
      style={StyleSheet.absoluteFill}
      accessibilityLabel={item.animalLabel}
      onError={() => setFailed(true)}
    />
  ) : (
    <ActivityIndicator color={colors.green} />
  );
}

function shortDate(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function MomentPager({
  items,
  visible,
  onPerson,
  onNearEnd,
}: {
  items: FriendMoment[];
  visible: boolean;
  onPerson: (id: string) => void;
  onNearEnd: () => void;
}) {
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const position = useSharedValue(0);
  const start = useSharedValue(0);
  const last = items.length - 1;
  const current = items[index];

  function settle(next: number) {
    setIndex(next);
    if (next >= last - 2) onNearEnd();
  }
  const swipe = usePanGesture({
    enabled: visible && height > 0 && last > 0,
    activeOffsetY: [-6, 6],
    failOffsetX: [-20, 20],
    maxPointers: 1,
    onActivate: () => {
      cancelAnimation(position);
      start.value = position.value;
    },
    onUpdate: (event) => {
      const offset = start.value - event.translationY / height;
      position.value = Math.min(
        last,
        index + 1,
        Math.max(0, index - 1, offset),
      );
    },
    onDeactivate: (event) => {
      const next = nextMomentIndex(
        index,
        last,
        position.value,
        event.velocityY,
        height,
        event.canceled,
      );
      position.value = withTiming(next, { duration: 185 }, (finished) => {
        if (finished && next !== index) scheduleOnRN(settle, next);
      });
    },
  });
  const rail = useAnimatedStyle(() => ({
    transform: [{ translateY: -position.value * height }],
  }));
  function move(step: number) {
    const next = Math.max(0, Math.min(last, index + step));
    position.value = withTiming(next, { duration: 185 });
    settle(next);
  }
  const first = Math.max(0, index - 1);
  return (
    <GestureDetector gesture={swipe} touchAction="none">
      <View
        style={styles.viewport}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      >
        <Animated.View
          style={[styles.rail, { height: height * items.length }, rail]}
        >
          {height > 0 &&
            items
              .slice(first, visible ? index + 2 : index + 1)
              .map((item, i) => {
                const active = first + i === index;
                return (
                  <View
                    key={item.id}
                    style={[styles.page, { height, top: (first + i) * height }]}
                    pointerEvents={active ? "auto" : "none"}
                    accessibilityElementsHidden={!active}
                    importantForAccessibility={
                      active ? "auto" : "no-hide-descendants"
                    }
                  >
                    <View style={styles.frame}>
                      <MomentPhoto item={item} />
                      <View pointerEvents="none" style={styles.label}>
                        <Text numberOfLines={1} style={styles.labelText}>
                          {item.animalLabel}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={"Show moments by " + item.friendName}
                      onPress={() => onPerson(item.ownerId)}
                      style={styles.author}
                    >
                      <View style={styles.initial}>
                        <Text style={styles.name}>
                          {item.friendName.slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                      <Text numberOfLines={1} style={styles.name}>
                        {item.friendName}
                        {item.isPrivate ? " · Only me" : ""}
                      </Text>
                      <Text style={styles.meta}>
                        {shortDate(item.feedTime)}
                      </Text>
                    </Pressable>
                    <Text style={styles.meta} numberOfLines={1}>
                      Seen {shortDate(item.observedAt)} · {item.animalKind}
                    </Text>
                    <Text style={styles.meta}>
                      {item.mediaSource === "camera"
                        ? "Taken in app"
                        : item.mediaSource === "imported"
                          ? "Imported photo"
                          : "Source unavailable"}{" "}
                      · unverified
                    </Text>
                  </View>
                );
              })}
        </Animated.View>
        <View style={styles.steps}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Newer photo"
            disabled={!index}
            onPress={() => move(-1)}
            style={[styles.step, !index && styles.inactive]}
          >
            <Icon name="down" size={21} />
          </Pressable>
          <Text style={styles.counter} accessibilityLabel={current.animalLabel}>
            {" "}
            {index + 1} / {items.length}{" "}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Older photo"
            disabled={index === last}
            onPress={() => move(1)}
            style={[styles.step, index === last && styles.inactive]}
          >
            <Icon name="up" size={21} />
          </Pressable>
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: "hidden" },
  rail: { position: "absolute", top: 0, left: 0, right: 0 },
  page: {
    position: "absolute",
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 48,
    gap: 5,
  },
  frame: {
    flex: 1,
    maxHeight: 530,
    width: "100%",
    borderRadius: 32,
    backgroundColor: colors.paleGreen,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  label: {
    position: "absolute",
    bottom: 18,
    backgroundColor: "#142A24BD",
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 25,
    maxWidth: "88%",
  },
  labelText: { color: colors.paper, fontWeight: "600", fontSize: 16 },
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: 6,
    minHeight: 44,
    maxWidth: "96%",
  },
  initial: {
    width: 31,
    height: 31,
    borderRadius: 16,
    backgroundColor: "#E3D3B6",
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 15, fontWeight: "600", color: colors.ink, flexShrink: 1 },
  meta: { fontSize: 12, color: colors.muted },
  retry: { alignItems: "center", gap: 6, padding: 12 },
  steps: {
    position: "absolute",
    bottom: 0,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.cream,
    borderRadius: 24,
  },
  counter: { color: colors.muted, fontSize: 12, fontVariant: ["tabular-nums"] },
  step: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  inactive: { opacity: 0.25 },
});
