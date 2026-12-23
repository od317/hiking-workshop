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
  // rtl.row: the first child (main action) sits on the right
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
  actionBtnSkip: {
    flex: 0,
    width: 82,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: "rgba(242, 242, 242, 0.77)",
    borderWidth: 1,
    borderColor: "rgba(52, 125, 181, 0.1)",
  },
  actionBtnDisabled: { opacity: 0.5 },
  actionText: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.onPrimary,
  },
  actionTextSkip: {
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 14,
    color: "#6E7174",
  },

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
    backgroundColor: colors.warning.bg,
    borderWidth: 1,
    borderColor: colors.warning.border,
    borderRadius: radius.md,
  },
  warningTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.warning.title,
    textAlign: "right",
  },
  warningItem: {
    ...typography.caption,
    fontSize: 13,
    color: colors.warning.text,
    textAlign: "right",
  },
});
