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
  panel: {
    gap: spacing.md,
  },

  // ── Section header ────────────────────────────────────────
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
    textAlign: "right",
  },

  // ── Add form ──────────────────────────────────────────────
  inputRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    ...typography.body,
    fontSize: 14,
    color: colors.textPrimary,
  },
  addBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    height: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
  },
  addBtnDisabled: {
    opacity: 0.5,
  },
  addBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },

  empty: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.sm,
  },

  // ── Item cards (patterns, ...) ────────────────────────────
  itemCard: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  itemCardLatest: {
    borderColor: colors.expandedBorder,
  },
  itemHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  itemBadge: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.chipBackground,
  },
  itemBadgeLatest: {
    backgroundColor: colors.primary,
  },
  itemBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.textSecondary,
  },
  itemBadgeTextLatest: {
    color: colors.onPrimary,
  },
  itemTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  itemNote: {
    ...typography.body,
    fontSize: 13,
    color: colors.textSecondary,
  },

  // ── Status pill on an item card ───────────────────────────
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },

  // ── Decision box (approve / reject) ───────────────────────
  decisionNote: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
  },
  decisionBox: {
    gap: spacing.sm,
    marginTop: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  decisionRow: {
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  decisionBtn: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
  },
  decisionBtnDisabled: {
    opacity: 0.5,
  },
  decisionBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.onPrimary,
  },

  // ── Fallback (steps not converted to a dropdown yet) ──────
  openBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
  },
  openBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },
});
