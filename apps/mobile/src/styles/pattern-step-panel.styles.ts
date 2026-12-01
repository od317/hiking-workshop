import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

const figma = {
  cardBorder: "rgba(216, 208, 200, 0.45)",
  badgeNeutralBg: "#ECE8E4",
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
    flexWrap: "wrap",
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

  // ── Pattern Version Card ──────────────────────────────────
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  itemCardLatest: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },

  // ── Card Header ───────────────────────────────────────────
  headerBlock: {
    gap: 6,
  },
  itemHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  itemBadge: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: figma.badgeNeutralBg,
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
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  approvedRow: {
    flexDirection: rtl.row,
    alignItems: "center",
  },
  approvedPill: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.statBlueBg,
  },
  approvedPillText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.primary,
  },

  // ── Body Row (Thumbnail + Note Only) ──────────────────────
  bodyRow: {
    flexDirection: rtl.row,
    alignItems: "flex-start",
    gap: 10,
  },
  thumbWrap: {
    width: 74,
    height: 74,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.cardBorder,
    position: "relative",
    flexShrink: 0,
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
    width: 74,
    height: 74,
    borderRadius: radius.md,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.inputBorder,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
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
    gap: 3,
  },
  noteLabel: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.textSecondary,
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

  // ── Full-Width Meta Row (Designer & Received Date) ────────
  metaRow: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  metaChip: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: figma.softBlueBg,
    borderWidth: 1,
    borderColor: figma.statBlueBg,
    maxWidth: "100%",
  },
  metaText: {
    flexShrink: 1,
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.textSecondary,
  },

  // ── Full-screen Image Preview Modal ───────────────────────
  previewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.92)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.lg,
    gap: spacing.md,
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
    height: "70%",
    borderRadius: radius.md,
  },
  previewThumbsRow: {
    flexDirection: rtl.row,
    gap: 8,
  },
  previewThumbBtn: {
    width: 52,
    height: 52,
    borderRadius: radius.sm,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
    opacity: 0.65,
  },
  previewThumbBtnActive: {
    borderColor: colors.onPrimary,
    opacity: 1,
  },
});
