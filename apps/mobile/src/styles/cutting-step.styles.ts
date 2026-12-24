import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

const figma = {
  cardBorder: "rgba(216, 208, 200, 0.45)",
  softBlueBg: "#F0F9FF",
  statBlueBg: "#E9F1F7",
  divider: "rgba(154, 144, 136, 0.22)",
  saveBorder: "rgba(52, 125, 181, 0.44)",
  warnLabel: "#8A4518",
  cutBlue: "#0284C7",
};

export const styles = StyleSheet.create({
  // ── Summary Card ──────────────────────────────────────────
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  summaryHeader: {
    width: "100%",
    gap: 4,
  },
  summaryTopRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  summaryTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  summaryActionsWrap: {
    flexShrink: 0,
  },
  summarySubRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  summarySub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
  statsRow: {
    width: "100%",
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  statBoxTotal: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: figma.cardBorder,
  },
  statBoxCut: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: figma.statBlueBg,
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
  },
  statLabelCut: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    textAlign: "center",
  },
  statValueCut: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.ok,
    textAlign: "center",
  },

  // ── Cutting Batch Card ("دفعة قص") ────────────────────────
  lineCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  lineHeader: {
    width: "100%",
    gap: 4,
  },
  lineTitle: {
    width: "100%",
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  lineSubRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 6,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    flexShrink: 0,
  },
  lineSub: {
    flexShrink: 1,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
  lineDivider: {
    width: "100%",
    height: 1,
    backgroundColor: colors.driver,
  },

  // ── Stats Toggle Pill Bar ─────────────────────────────────
  lineStatsBar: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: 10,
    gap: 14,
  },
  lineStatCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  lineStatCellActive: {
    backgroundColor: colors.primary,
    ...shadows.card,
  },
  lineStatDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.driver,
  },
  lineStatLabel: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "center",
  },
  lineStatLabelActive: {
    color: colors.onPrimary,
  },
  lineStatValue: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "center",
  },
  lineStatValueActive: {
    color: colors.onPrimary,
  },

  // ── Inline Input + Save Row ───────────────────────────────
  inputBlock: {
    width: "100%",
    gap: 8,
  },
  inputLabel: {
    width: "100%",
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  inputRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    height: 42,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
    writingDirection: "rtl",
  },
  saveBtn: {
    minWidth: 74,
    height: 42,
    paddingHorizontal: spacing.md,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.saveBorder,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },

  // ── Empty / Error ─────────────────────────────────────────
  empty: {
    fontFamily: fonts.regular,
    fontSize: 14,
    textAlign: "center",
    color: colors.textMuted,
    paddingVertical: 14,
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },
});
