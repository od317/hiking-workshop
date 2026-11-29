import { StyleSheet } from "react-native";

import {
  colors,
  fonts,
  radius,
  rtl,
  spacing,
  typography,
} from "@/styles/theme";

export const styles = StyleSheet.create({
  wrap: { gap: spacing.md },

  // ── Action buttons (complete / reopen / skip) ─────────────
  actionsRow: {
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  actionBtn: {
    flex: 1,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  actionBtnComplete: { backgroundColor: colors.status.completed.dot },
  actionBtnPrimary: { backgroundColor: colors.primary },
  actionBtnNeutral: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  actionBtnDisabled: { opacity: 0.5 },
  actionText: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.onPrimary,
  },
  actionTextNeutral: { color: colors.textSecondary },

  // ── Photos ────────────────────────────────────────────────
  photosCard: {
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },

  // ── Carry-over warnings ───────────────────────────────────
  warningCard: {
    padding: spacing.md,
    gap: 4,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FCD34D",
    borderRadius: radius.md,
  },
  warningTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: "#92400E",
    textAlign: "right",
  },
  warningItem: {
    ...typography.caption,
    color: "#78350F",
    textAlign: "right",
  },
});
