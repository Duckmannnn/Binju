import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AccountPanel } from "../features/account/AccountPanel";
import { colors } from "../shared/theme";

export default function AccountScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Back to Binju"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/");
          }}
          style={styles.back}
        >
          <Text style={styles.backText}>‹ Back</Text>
        </Pressable>
        <Text style={styles.logo}>
          binju<Text style={styles.dot}>.</Text>
        </Text>
        <View style={styles.spacer} />
      </View>
      <AccountPanel />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cream },
  header: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 23,
  },
  back: { width: 65 },
  backText: { color: colors.green, fontSize: 14 },
  logo: {
    color: colors.ink,
    fontFamily: "serif",
    fontSize: 25,
    fontWeight: "700",
  },
  dot: { color: colors.rust },
  spacer: { width: 65 },
});
