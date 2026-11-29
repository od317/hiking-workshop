import { StyleSheet } from "react-native";

import { colors, rtl, spacing, typography } from "@/styles/theme";

export const styles = StyleSheet.create({
  header: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    backgroundColor: colors.headerBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    ...typography.screenTitle,
    color: colors.textPrimary,
  },
});
