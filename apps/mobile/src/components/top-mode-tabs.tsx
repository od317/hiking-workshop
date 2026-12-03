import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, rtl, spacing } from "@/styles/theme";

export type OrdersTabMode = "orders" | "today";

export function TopModeTabs({
  value,
  onChange,
}: {
  value: OrdersTabMode;
  onChange: (next: OrdersTabMode) => void;
}) {
  const tabs: { key: OrdersTabMode; label: string }[] = [
    { key: "orders", label: "طلباتي" }, // right side in RTL
    { key: "today", label: "عمل اليوم" }, // left side in RTL
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.track}>
        {tabs.map((tab) => {
          const active = value === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
              onPress={() => onChange(tab.key)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  track: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 6,
    backgroundColor: "#DCEBFE",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
  },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  tabTextActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
});
