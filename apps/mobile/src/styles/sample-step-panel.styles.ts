import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

const figma = {
  cardBorder: "rgba(216, 208, 200, 0.45)",
  badgeNeutralBg: "#ECE8E4",
  customerBoxBg: "#F7F9FB",
  customerBoxBorder: "#E6ECF2",
  rejectedBg: "#FDF2F2",
  rejectedText: "#C53030",
  approvedBg: "#EDF7F1",
  approvedText: "#2F855A",
  softBlueBg: "#F0F9FF",
  statBlueBg: "#E9F1F7",
};

export const styles = StyleSheet.create({
  panel: {
    gap: spacing.md,
  },

  // ── Section Header ────────────────────────────────────────
  sectionHeaderRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  headerAddBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.statBlueBg,
    flexShrink: 0,
  },
  headerAddBtnText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.primary,
  },
  empty: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.md,
  },

  // ── Add Attempt Inline Card ───────────────────────────────
  addCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.expandedBorder,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  addCardTitle: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.textPrimary,
  },

  // ── Attempt Card ──────────────────────────────────────────
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    padding: spacing.md,
    gap: spacing.md,
    ...shadows.card,
  },
  itemCardApproved: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },

  // ── Card Header (Badge + Title) ───────────────────────────
  itemHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  itemBadge: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: figma.badgeNeutralBg,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  itemBadgeApproved: {
    backgroundColor: colors.primary,
  },
  itemBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.textPrimary,
  },
  itemBadgeTextApproved: {
    color: colors.onPrimary,
  },
  itemTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
  },

  // ── Body Row (Photos on Start + Decision & Note on End) ───
  bodyRow: {
    flexDirection: rtl.row,
    alignItems: "flex-start",
    gap: 10,
  },
  photosRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  thumbWrap: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    position: "relative",
  },
  thumbImg: {
    width: "100%",
    height: "100%",
  },
  thumbMoreOverlay: {
    position: "absolute",
    bottom: 4,
    left: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: "rgba(42, 53, 71, 0.78)",
  },
  thumbMoreText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.onPrimary,
  },
  emptyPhotoTile: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.inputBorder,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    flexShrink: 0,
  },
  emptyPhotoText: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.primary,
  },

  bodyTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  pillEndRow: {
    flexDirection: rtl.row,
    justifyContent: "flex-end",
  },
  decisionPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  decisionPillRejected: {
    backgroundColor: figma.rejectedBg,
  },
  decisionPillApproved: {
    backgroundColor: figma.approvedBg,
  },
  decisionPillPending: {
    backgroundColor: colors.status.inProgress.bg,
  },
  decisionPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  decisionPillTextRejected: {
    color: figma.rejectedText,
  },
  decisionPillTextApproved: {
    color: figma.approvedText,
  },
  decisionPillTextPending: {
    color: colors.status.inProgress.text,
  },
  itemNote: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  itemNoteEmpty: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
  },

  // ── Customer Notes Box ("ملاحظات الزبون:") ────────────────
  customerNotesBox: {
    backgroundColor: figma.customerBoxBg,
    borderWidth: 1,
    borderColor: figma.customerBoxBorder,
    borderRadius: radius.md,
    padding: 12,
    gap: 4,
  },
  customerNotesHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  customerNotesTitle: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  customerNotesText: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 18,
    color: colors.textSecondary,
  },

  // ── Inline Edit & Decision Forms ──────────────────────────
  formBox: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  fieldLabel: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.textSecondary,
  },
  input: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textPrimary,
  },

  // ── Full-screen Preview Modal ─────────────────────────────
  previewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.9)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
  },
  previewCloseBtn: {
    position: "absolute",
    top: 48,
    right: 20,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  previewImg: {
    width: "100%",
    height: "75%",
    borderRadius: radius.md,
  },
  // ── Creation Photos Strip ─────────────────────────────────
  createPhotosRow: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  createThumbWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: figma.cardBorder,
    position: "relative",
  },
  createThumbImg: {
    width: "100%",
    height: "100%",
  },
  createThumbRemove: {
    position: "absolute",
    top: 3,
    left: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(197, 48, 48, 0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  createPhotoAddBtn: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.inputBorder,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  createPhotoAddText: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.primary,
  },
});
