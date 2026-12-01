import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, spacing } from "@/styles/theme";

export const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  row: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
  },
  editBtn: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  editBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  deleteBtn: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.dangerBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.dangerText,
  },
  disabled: {
    opacity: 0.5,
  },
});
