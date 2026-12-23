import { Platform, StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, spacing } from "@/styles/theme";

const figma = {
  cardFill: "#EAF2F9",
  cardStroke: "rgba(52, 125, 181, 0.22)",
  badgeNeutralBg: "rgba(216, 208, 200, 0.30)",
  titleDark: "#3A302A",
  bodyDark: "#2A2420",
  textMuted: "#605850",
  white: "#FFFFFF",
  rejectedBg: "rgba(186, 73, 73, 0.12)",
  rejectedText: "#BA4949",
  approvedBg: "rgba(15, 157, 88, 0.12)",
  approvedText: "#0F9D58",
  danger: "#C0392B",
  dangerBorder: "rgba(192, 57, 43, 0.66)",
};

export const styles = StyleSheet.create({
  panel: {
    gap: 12,
  },

  // ── Section Header ────────────────────────────────────────
  sectionHeaderRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 2,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: figma.textMuted,
    flexShrink: 1,
  },
  headerAddBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    backgroundColor: figma.cardFill,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  headerAddBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },

  // ── Add / Edit Form Card ──────────────────────────────────
  addCard: {
    backgroundColor: figma.cardFill,
    borderWidth: 1,
    borderColor: figma.cardStroke,
    borderRadius: 16,
    padding: 12,
    gap: 8,
  },
  addCardTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: figma.titleDark,
  },
  formBox: {
    gap: 8,
    marginTop: 4,
  },
  fieldLabel: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: figma.textMuted,
  },
  input: {
    backgroundColor: figma.white,
    borderWidth: 1,
    borderColor: figma.cardStroke,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 42,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: figma.bodyDark,
    textAlignVertical: "top",
  },
  createPhotosRow: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 8,
  },
  createThumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 10,
    overflow: "hidden",
    position: "relative",
  },
  createThumbImg: {
    width: "100%",
    height: "100%",
  },
  createThumbRemove: {
    position: "absolute",
    top: 4,
    ...rtl.leftEdge(4),
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: figma.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  createPhotoAddBtn: {
    width: 64,
    height: 64,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: figma.cardStroke,
    backgroundColor: figma.white,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  createPhotoAddText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.primary,
  },

  // ── Empty State ───────────────────────────────────────────
  empty: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: figma.textMuted,
    textAlign: "center",
    paddingVertical: 14,
  },

  // ── Sample Attempt Card ───────────────────────────────────
  itemCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  itemCardApproved: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
  },

  // ── Card Header (Badge + Compact Title) ───────────────────
  itemHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  itemBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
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
    fontSize: 13.5,
    color: figma.titleDark,
  },
  itemBadgeTextApproved: {
    color: figma.white,
  },
  itemTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 15,
    color: figma.titleDark,
  },

  // ── Card Body (Photos + Decision Pill & Note) ─────────────
  bodyRow: {
    flexDirection: rtl.row,
    alignItems: "flex-start",
    gap: 10,
  },
  photosRow: {
    flexDirection: rtl.row,
    gap: 8,
    flexShrink: 0,
  },
  thumbWrap: {
    width: 68,
    height: 68,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: figma.white,
    position: "relative",
  },
  thumbImg: {
    width: "100%",
    height: "100%",
  },
  thumbMoreOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(42, 36, 32, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbMoreText: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: figma.white,
  },
  emptyPhotoTile: {
    width: 68,
    height: 68,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: figma.cardStroke,
    backgroundColor: figma.white,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    flexShrink: 0,
  },
  emptyPhotoText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.primary,
  },

  bodyTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  pillEndRow: {
    flexDirection: rtl.row,
    justifyContent: "flex-end",
  },
  decisionPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  decisionPillApproved: {
    backgroundColor: figma.approvedBg,
  },
  decisionPillRejected: {
    backgroundColor: figma.rejectedBg,
  },
  decisionPillPending: {
    backgroundColor: colors.step.inProgress.pillBg,
  },
  decisionPillText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
  },
  decisionPillTextApproved: {
    color: figma.approvedText,
  },
  decisionPillTextRejected: {
    color: figma.rejectedText,
  },
  decisionPillTextPending: {
    color: colors.step.inProgress.pillText,
  },

  itemNote: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 17,
    color: figma.textMuted,
  },
  itemNoteDashedLine: {
    marginTop: 12,
    borderBottomWidth: 1,
    borderStyle: "dashed",
    borderColor: figma.textMuted,
    opacity: 0.45,
  },
  itemNoteEmpty: {
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: figma.textMuted,
    opacity: 0.55,
  },

  // ── Customer Notes White Box ──────────────────────────────
  customerNotesBox: {
    backgroundColor: figma.white,
    borderWidth: 1,
    borderColor: figma.cardStroke,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  customerNotesHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  customerNotesTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  customerNotesText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 17,
    color: figma.bodyDark,
  },

  // ── Full-screen Image Preview ─────────────────────────────
  previewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.88)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  previewCloseBtn: {
    position: "absolute",
    top: 48,
    ...rtl.leftEdge(20),
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  previewImg: {
    width: "100%",
    height: "80%",
  },
  metaRow: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  metaChip: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    backgroundColor: figma.white,
    borderWidth: 1,
    borderColor: figma.cardStroke,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: figma.titleDark,
  },
  datePickerBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: figma.white,
    borderWidth: 1,
    borderColor: figma.cardStroke,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  datePickerText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: figma.bodyDark,
  },
});
