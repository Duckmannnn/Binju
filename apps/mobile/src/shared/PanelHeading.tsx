import { StyleSheet, Text, View } from "react-native";
import { colors } from "./theme";

export function PanelHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
        <Text style={styles.dot}>.</Text>
      </Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  heading: { gap: 6 },
  title: {
    fontSize: 34,
    fontFamily: "serif",
    color: colors.ink,
    letterSpacing: -1,
  },
  dot: { color: colors.rust },
  description: { fontSize: 14, lineHeight: 21, color: colors.muted },
});
