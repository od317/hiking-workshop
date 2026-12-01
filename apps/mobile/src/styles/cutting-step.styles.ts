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
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  summaryHeader: {
    width: "100%",
    gap: 2,
  },
  summaryTitle: {
    width: "100%",
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "right",
    writingDirection: "rtl",
  },
  summarySub: {
    width: "100%",
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "right",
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
    backgroundColor: figma.statBlueBg,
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
    fontSize: 11.5,
    color: colors.textSecondary,
    textAlign: "center",
  },
  statLabelCut: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: figma.warnLabel,
    textAlign: "center",
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: colors.textPrimary,
    textAlign: "center",
  },
  statValueCut: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: figma.cutBlue,
    textAlign: "center",
  },

  // ── Cutting Batch Card ("دفعة قص") ────────────────────────
  lineCard: {
    backgroundColor: colors.surface,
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
    fontSize: 14,
    color: colors.textPrimary,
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
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "right",
    writingDirection: "rtl",
  },
  lineDivider: {
    width: "100%",
    height: 1,
    backgroundColor: figma.statBlueBg,
  },

  // ── Stats Toggle Pill Bar ─────────────────────────────────
  lineStatsBar: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    backgroundColor: figma.statBlueBg,
    borderRadius: radius.md,
    padding: 6,
    gap: 6,
  },
  lineStatCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    gap: 2,
  },
  lineStatCellActive: {
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  lineStatDivider: {
    width: 1,
    height: 36,
    backgroundColor: figma.divider,
  },
  lineStatLabel: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textSecondary,
    textAlign: "center",
  },
  lineStatValue: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: figma.cutBlue,
    textAlign: "center",
  },

  // ── Inline Input + Save Row ───────────────────────────────
  inputBlock: {
    width: "100%",
    gap: 8,
  },
  inputLabel: {
    width: "100%",
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.textPrimary,
    textAlign: "right",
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
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.statBlueBg,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlign: "right",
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
    fontSize: 13,
    color: colors.primary,
  },

  // ── Empty / Error ─────────────────────────────────────────
  empty: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    textAlign: "center",
    color: colors.textMuted,
    paddingVertical: 14,
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },
});
