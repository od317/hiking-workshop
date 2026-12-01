import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

export const styles = StyleSheet.create({
  panel: {
    width: "100%",
    gap: spacing.sm,
  },

  // ── Section Header ────────────────────────────────────────
  sectionHeaderRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.textSecondary,
    textAlign: "right",
  },
  headerAddBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
  },
  headerAddBtnText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.primary,
  },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.md,
  },

  // ── Pattern Version Card ──────────────────────────────────
  // ── Pattern Version Card ──────────────────────────────────
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  itemCardLatest: {
    borderWidth: 1.5,
    borderColor: colors.expandedBorder,
  },

  // ── Card Header ───────────────────────────────────────────
  itemHeader: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  itemHeaderRight: {
    flex: 1,
    minWidth: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  itemBadge: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.step.notStarted.pillBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  itemBadgeLatest: {
    backgroundColor: colors.primary,
  },
  itemBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.textPrimary,
  },
  itemBadgeTextLatest: {
    color: colors.onPrimary,
  },
  itemTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.textPrimary,
    textAlign: "right",
  },
  approvedPill: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.inputBackground,
    flexShrink: 0,
  },
  approvedPillText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.primary,
  },

  // ── Meta & Note ───────────────────────────────────────────
  metaGrid: {
    width: "100%",
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  metaChip: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.softSurface,
  },
  metaChipText: {
    fontFamily: fonts.regular,
    fontSize: 10.5,
    color: colors.textSecondary,
  },
  itemNote: {
    width: "100%",
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 18,
    color: colors.textSecondary,
    textAlign: "right",
  },
});
