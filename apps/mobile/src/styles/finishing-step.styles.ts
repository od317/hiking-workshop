import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

const figma = {
  cardBorder: "#347db538",
  softBlueBg: "#F0F9FF",
  statBlueBg: "#E9F1F7",
  inputBorder: "rgba(52, 125, 181, 0.44)",
  cutBlue: "#0284C7",
  greenbg: "#DCFCE7",
  greenText: "#15803D",
};

export const styles = StyleSheet.create({
  // ── Summary Card ──────────────────────────────────────────
  summaryCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    ...shadows.card,
  },
  summaryTotalWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: rtl.row,
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
  },
  summaryDoneWrap: {
    flexShrink: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
  },
  summaryText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  summaryValue: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  summaryDoneValue: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: figma.cutBlue,
  },

  // ── Warning Banner when 0 pieces received from workshop ───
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
    fontSize: 14,
    color: colors.warning.title,
  },

  // ── Line Card ─────────────────────────────────────────────
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  lineMetaRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: figma.statBlueBg,
  },
  subRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 6,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    flexShrink: 0,
  },
  sub: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  pillsRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  availPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  availPillText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  progressPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: figma.greenbg,
    borderWidth: 1,
    borderColor: figma.statBlueBg,
  },
  progressPillDone: {
    backgroundColor: colors.status.completed.bg,
    borderColor: colors.status.completed.border,
  },
  progressText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: figma.greenText,
  },
  progressTextDone: {
    color: colors.status.completed.text,
  },

  // ── Inputs Row (العدد + سعر القطعة) ───────────────────────
  fieldRow: {
    width: "100%",
    flexDirection: rtl.row,
    gap: spacing.md,
  },
  field: {
    flex: 1,
    gap: 6,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  input: {
    width: "100%",
    height: 44,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: figma.inputBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "center",
  },
  currencyInputWrap: {
    width: "100%",
    height: 44,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: figma.inputBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    gap: 4,
  },
  currencyInputInner: {
    flex: 1,
    height: "100%",
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "center",
  },
  currencySuffix: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },
  hintError: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.step.blocked.pillText,
  },

  // ── Action Row (تأكيد + إلغاء) ────────────────────────────
  actionsRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  saveBtn: {
    flex: 1,
    height: 44,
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
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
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
});
