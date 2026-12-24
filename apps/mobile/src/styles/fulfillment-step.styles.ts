import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

const figma = {
  groupBg: "#F2F7FB",
  cardBorder: "rgba(216, 208, 200, 0.45)",
  inputBorder: "#E2EAF1",
  softBlueBg: "#F0F9FF",
  statBlueBg: "#E9F1F7",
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
  statBoxDone: {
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
  statValue: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    textAlign: "center",
  },
  statValueDone: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.ok,
    textAlign: "center",
  },

  // ── Inside Size Accordion ─────────────────────────────────
  sizeBodyPad: {
    paddingTop: 10,
    gap: 10,
  },
  completeMeta: {
    color: colors.ok,
  },
  lineStatsBar: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingVertical: 10,
    paddingHorizontal: 6,
    gap: 4,
  },
  lineStatCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
    gap: 2,
  },
  lineStatDivider: {
    width: 1,
    height: 30,
    backgroundColor: colors.driver,
  },
  lineStatLabel: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "center",
  },
  lineStatValue: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "center",
  },
  lineStatValueBlue: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: figma.cutBlue,
    textAlign: "center",
  },
  lineStatValueDone: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.ok,
    textAlign: "center",
  },
  lineStatValueDanger: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },

  // ── Inline Action Form ────────────────────────────────────
  formHeaderRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  formTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
  availPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.statBlueBg,
    flexShrink: 0,
  },
  availPillText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.primary,
  },

  // ── Delivery / Return Segmented Toggle ────────────────────
  segment: {
    flexDirection: rtl.row,
    backgroundColor: figma.groupBg,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: figma.inputBorder,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentItemActive: {
    backgroundColor: colors.primary,
  },
  segmentText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textSecondary,
  },
  segmentTextActive: {
    fontFamily: fonts.extraBold,
    color: colors.onPrimary,
  },

  // ── Inputs ────────────────────────────────────────────────
  fieldRow: {
    flexDirection: rtl.row,
    gap: 10,
  },
  field: {
    flex: 1,
    gap: 6,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
  input: {
    height: 42,
    backgroundColor: "#EAF2F9",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "center",
  },
  hint: {
    width: "100%",
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textMuted,
    writingDirection: "rtl",
  },
  hintError: {
    width: "100%",
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.step.blocked.pillText,
    writingDirection: "rtl",
  },
  inlineWarningText: {
    width: "100%",
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.warning.title,
    writingDirection: "rtl",
  },

  // ── Actions Row (تأكيد + إلغاء) ───────────────────────────
  actionsRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
  },
  saveBtn: {
    flex: 1,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  saveBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.onPrimary,
  },
  cancelBtn: {
    minWidth: 64,
    height: 42,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: figma.statBlueBg,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textSecondary,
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

  // ── Info / Warning Banner ─────────────────────────────────
  warningBanner: {
    backgroundColor: colors.warning.bg,
    borderWidth: 1,
    borderColor: colors.warning.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  warningText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.warning.title,
    writingDirection: "rtl",
  },
});
