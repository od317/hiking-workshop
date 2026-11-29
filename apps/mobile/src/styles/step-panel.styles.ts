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
  formActions: {
    flexDirection: rtl.row,
    gap: spacing.sm,
    marginTop: 2,
  },
  formCancelBtn: {
    paddingHorizontal: 18,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  formCancelText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textSecondary,
  },
  formSaveBtn: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  formSaveText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.onPrimary,
  },
  cardActions: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
  },
  iconBtn: {
    padding: 4,
  },
  metaGrid: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  metaChip: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.panel,
  },
  metaChipText: {
    ...typography.caption,
    color: colors.textSecondary,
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
  // ── Pattern header & form ─────────────────────────────────
  // ── Pattern header & form ─────────────────────────────────
  sectionHeaderRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap", // Allows wrapping on small screens
    gap: spacing.xs, // Reduced gap from sm (8px) to xs (4px) to prevent crowded wrap
    marginVertical: spacing.xs,
  },

  headerAddBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8, // Reduced from 10
    paddingVertical: 4, // Reduced from 5
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignSelf: "flex-start",
  },
  headerAddBtnText: {
    fontFamily: fonts.bold,
    fontSize: 11, // Slightly smaller (from 12 to 11) to avoid overflowing
    color: colors.primary,
  },

  formCard: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.expandedBorder,
    borderRadius: radius.md,
  },
  formTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
    textAlign: "right",
  },
  inputMultiline: {
    height: 76,
    paddingVertical: spacing.sm,
    textAlignVertical: "top",
  },
  datePickerRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.xs,
  },
  datePickerText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textPrimary,
  },
  clearDateBtn: {
    width: 36,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  datePickerBtn: {
    flex: 1,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.md,
  },
  // ── Pattern header & form ─────────────────────────────────
  patternFormStack: {
    gap: spacing.sm,
  },
  fieldCard: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  fieldCardHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  fieldCardTitleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  fieldCardTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "right",
  },
  requiredStar: {
    color: "#dc2626",
  },
  softInputRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    height: 46,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.panel,
    borderRadius: radius.md,
  },
  softInputText: {
    flex: 1,
    ...typography.body,
    fontSize: 14,
    color: colors.textPrimary,
  },
  nowBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  nowBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  dateTimeGrid: {
    flexDirection: rtl.row,
    alignItems: "flex-end",
    gap: spacing.sm,
  },
  dateTimeCol: {
    flex: 1,
    gap: 6,
  },
  fieldSubLabel: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "right",
  },
  softPickerBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 46,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.panel,
    borderRadius: radius.md,
  },
  softPickerText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  charCounter: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textMuted,
  },
  softTextarea: {
    minHeight: 96,
    padding: spacing.md,
    backgroundColor: colors.panel,
    borderRadius: radius.md,
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
    textAlignVertical: "top",
  },
  quickNotesWrap: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  quickNotesLabel: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
  },
  quickNoteChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  quickNoteText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
  },
  pendingPhotosStrip: {
    flexDirection: rtl.row,
    gap: spacing.sm,
    paddingVertical: 4,
  },
  pendingPhotoWrap: {
    position: "relative",
  },
  pendingPhotoThumb: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
  },
  pendingPhotoRemove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#dc2626",
    alignItems: "center",
    justifyContent: "center",
  },
  photoActionRow: {
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  photoActionBtn: {
    flex: 1,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.panel,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  photoActionText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.textPrimary,
  },
});
