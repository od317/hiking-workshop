import { StyleSheet } from "react-native";

import { colors, rtl, spacing, typography } from "@/styles/theme";

export const styles = StyleSheet.create({
  header: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    backgroundColor: colors.headerBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.headerBorder,
  },
  title: {
    ...typography.screenTitle,
    fontWeight: 700,
  },
});
