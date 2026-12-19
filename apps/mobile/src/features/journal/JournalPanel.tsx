import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  currentUserId,
  listObservationTimesForMonth,
} from "../encounters/encounterRepository";
import { Icon } from "../../shared/Icon";
import { getSupabaseClient } from "../../shared/supabase/client";
import { colors } from "../../shared/theme";
import { EncounterFeed } from "./EncounterFeed";

const weekdays = ["M", "T", "W", "T", "F", "S", "S"];

export function JournalPanel({
  refreshKey,
  initialAlbum,
  notice,
}: {
  refreshKey: number;
  initialAlbum: boolean;
  notice: string;
}) {
  const [album, setAlbum] = useState(initialAlbum);
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selected, setSelected] = useState(() => new Date().getDate());
  const [markedDays, setMarkedDays] = useState<Set<number>>(new Set());
  const [monthError, setMonthError] = useState("");
  const [monthReload, setMonthReload] = useState(0);
  const [authVersion, setAuthVersion] = useState(0);
  const authGeneration = useRef(0);
  const today = new Date();
  const offset = (month.getDay() + 6) % 7;
  const count = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const cells = Array.from(
    { length: offset + count },
    (_, index) => index - offset + 1,
  );
  const selectedStart = new Date(
    month.getFullYear(),
    month.getMonth(),
    selected,
  );
  const selectedEnd = new Date(
    month.getFullYear(),
    month.getMonth(),
    selected + 1,
  );

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
        authGeneration.current += 1;
        setMarkedDays(new Set());
        setAuthVersion((value) => value + 1);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (album) return;
    let active = true;
    const generation = authGeneration.current;
    async function loadMonth() {
      await Promise.resolve();
      if (!active || generation !== authGeneration.current) return;
      setMonthError("");
      setMarkedDays(new Set());
      try {
        const ownerId = await currentUserId();
        if (!ownerId) return;
        const start = new Date(month.getFullYear(), month.getMonth(), 1);
        const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
        const times = await listObservationTimesForMonth(
          ownerId,
          start.toISOString(),
          end.toISOString(),
        );
        if (active && generation === authGeneration.current)
          setMarkedDays(
            new Set(times.map((value) => new Date(value).getDate())),
          );
      } catch {
        if (active && generation === authGeneration.current)
          setMonthError("Could not mark your saved days. Try again.");
      }
    }
    void loadMonth();
    return () => {
      active = false;
    };
  }, [album, month, refreshKey, monthReload, authVersion]);

  function moveMonth(delta: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
    setSelected(0);
  }

  return (
    <View style={styles.container}>
      <View style={styles.switcher}>
        {(["Calendar", "Album"] as const).map((label) => {
          const selectedTab = album === (label === "Album");
          const color = selectedTab ? colors.paper : colors.green;
          return (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: selectedTab }}
              style={[styles.tab, selectedTab && styles.activeTab]}
              onPress={() => setAlbum(label === "Album")}
            >
              <Icon
                name={label === "Calendar" ? "journal" : "album"}
                size={19}
                color={color}
              />
              <Text style={[styles.tabLabel, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView
        key={album ? "album" : "calendar"}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {album ? (
          <>
            {!!notice && (
              <Text accessibilityLiveRegion="polite" style={styles.notice}>
                {notice}
              </Text>
            )}
            <EncounterFeed refreshKey={refreshKey} />
          </>
        ) : (
          <>
            <View style={styles.calendar}>
              <View style={styles.monthRow}>
                <Text style={styles.month}>
                  {month.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </Text>
                <View style={styles.arrows}>
                  <Pressable
                    accessibilityLabel="Previous month"
                    onPress={() => moveMonth(-1)}
                    style={styles.arrow}
                  >
                    <Text style={styles.arrowText}>‹</Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Next month"
                    onPress={() => moveMonth(1)}
                    style={styles.arrow}
                  >
                    <Text style={styles.arrowText}>›</Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.grid}>
                {weekdays.map((day, index) => (
                  <Text key={`${day}-${index}`} style={styles.weekday}>
                    {day}
                  </Text>
                ))}
                {cells.map((day, index) => {
                  const isToday =
                    day === today.getDate() &&
                    month.getMonth() === today.getMonth() &&
                    month.getFullYear() === today.getFullYear();
                  return day > 0 ? (
                    <Pressable
                      key={index}
                      accessibilityLabel={`${day} ${month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`}
                      onPress={() => setSelected(day)}
                      style={[
                        styles.day,
                        isToday && styles.today,
                        day === selected && styles.selected,
                      ]}
                    >
                      <Text
                        style={[styles.dayText, isToday && styles.todayText]}
                      >
                        {day}
                      </Text>
                      {markedDays.has(day) && (
                        <View
                          style={[
                            styles.savedDot,
                            isToday && styles.savedDotToday,
                          ]}
                        />
                      )}
                    </Pressable>
                  ) : (
                    <View key={index} style={styles.day} />
                  );
                })}
              </View>
            </View>
            {!!monthError && (
              <Pressable onPress={() => setMonthReload((value) => value + 1)}>
                <Text accessibilityRole="alert" style={styles.monthError}>
                  {monthError}
                </Text>
              </Pressable>
            )}
            <View style={styles.sectionRow}>
              <Text style={styles.sectionLabel}>
                {selected
                  ? selectedStart
                      .toLocaleDateString("en-US", {
                        weekday: "long",
                        month: "short",
                        day: "numeric",
                      })
                      .toUpperCase()
                  : "ENCOUNTERS"}
              </Text>
              <Text style={styles.flower}>✳</Text>
            </View>
            {selected ? (
              <EncounterFeed
                refreshKey={refreshKey}
                range={{
                  start: selectedStart.toISOString(),
                  end: selectedEnd.toISOString(),
                }}
              />
            ) : (
              <Text style={styles.emptyText}>
                Choose a day to see its encounters.
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  switcher: {
    marginHorizontal: 18,
    marginVertical: 6,
    flexDirection: "row",
    backgroundColor: colors.paleGreen,
    borderRadius: 28,
    padding: 4,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: 24,
  },
  activeTab: { backgroundColor: colors.green },
  tabLabel: { fontSize: 14, fontWeight: "600" },
  notice: {
    color: colors.green,
    fontWeight: "600",
    marginBottom: 14,
    lineHeight: 21,
  },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 36 },
  calendar: {
    backgroundColor: colors.paper,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 20,
    padding: 17,
    marginTop: 0,
  },
  monthRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
  },
  month: {
    color: colors.ink,
    fontFamily: "serif",
    fontSize: 18,
    fontWeight: "600",
  },
  arrows: { flexDirection: "row", gap: 7 },
  arrow: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F0EEE5",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowText: { color: colors.green, fontSize: 22, lineHeight: 25 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  weekday: {
    width: "14.28%",
    textAlign: "center",
    color: colors.muted,
    fontSize: 10,
    marginBottom: 8,
  },
  day: {
    width: "14.28%",
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
  },
  dayText: { color: "#626C5C", fontSize: 14 },
  today: { backgroundColor: colors.green },
  todayText: { color: "#FFF" },
  savedDot: {
    position: "absolute",
    bottom: 3,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.rust,
  },
  savedDotToday: { backgroundColor: "#FFF" },
  selected: { borderColor: colors.rust, borderWidth: 2 },
  monthError: { color: "#A4453C", fontSize: 11, marginTop: 9 },
  sectionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 25,
    marginBottom: 12,
  },
  sectionLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
  },
  flower: { color: colors.rust, fontSize: 19 },
  emptyText: { color: colors.muted, fontSize: 12, lineHeight: 19 },
});
