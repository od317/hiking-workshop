import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

const figma = {
  groupBg: "#F2F7FB",
  groupBorder: "#DDE8F2",
  cardBorder: "rgba(216, 208, 200, 0.45)",
  inputBorder: "#E2EAF1",
  softBlueBg: "#F0F9FF",
  statBlueBg: "#E9F1F7",
  cutBlue: "#0284C7",
};

export const styles = StyleSheet.create({
  // ── Color Group Card ──────────────────────────────────────
  colorCard: {
    backgroundColor: figma.groupBg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: figma.groupBorder,
    padding: 12,
    gap: 12,
  },
  colorHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  colorTitleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    flexShrink: 0,
  },
  colorTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  groupMetaText: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.textSecondary,
    flexShrink: 0,
  },

  // ── Size Cards Grid (3 per row) ───────────────────────────
  sizeWrap: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 8,
  },
  sizeCard: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 80,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: figma.inputBorder,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 3,
  },
  sizeCardActive: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    ...shadows.card,
  },
  sizeTitle: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.textPrimary,
    textAlign: "center",
    marginBottom: 2,
  },
  sizeLine: {
    fontFamily: fonts.regular,
    fontSize: 10.5,
    color: colors.textSecondary,
    textAlign: "center",
  },
  sizeLineBlue: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: figma.cutBlue,
    textAlign: "center",
  },
  sizeLineStrong: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.textPrimary,
    textAlign: "center",
  },
  sizeLineDanger: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },

  // ── Inner White Action Form ───────────────────────────────
  formBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: figma.inputBorder,
    padding: 14,
    gap: 12,
    ...shadows.card,
  },
  formHeaderRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  formTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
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
    fontSize: 11,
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
    fontSize: 10,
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
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  input: {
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
  hint: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textMuted,
  },
  hintError: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.step.blocked.pillText,
  },

  // ── Actions Row (تأكيد + إلغاء) ───────────────────────────
  actionsRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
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
    fontSize: 11,
    color: colors.onPrimary,
  },
  cancelBtn: {
    minWidth: 64,
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: figma.statBlueBg,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.textSecondary,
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
    fontSize: 11.5,
    color: colors.warning.title,
  },
});
