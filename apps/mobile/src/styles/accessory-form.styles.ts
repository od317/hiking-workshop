import { Platform, StyleSheet } from "react-native";

import {
  colors,
  fonts,
  radius,
  rtl,
  shadows,
  spacing,
  typography,
} from "@/styles/theme";

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: spacing.md,
  },
  loader: {
    marginTop: 40,
  },

  // ── Top Order Banner ──────────────────────────────────────
  banner: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    height: 44,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.md,
  },
  bannerOrder: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
    textAlign: "right",
  },
  bannerPill: {
    paddingHorizontal: 12,
    height: 24,
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  bannerPillText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.primary,
  },

  // ── White Cards ───────────────────────────────────────────
  card: {
    width: "100%",
    alignItems: rtl.alignStart,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  cardHeader: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: colors.textPrimary,
    textAlign: "right",
  },
  requiredStar: {
    color: colors.step.blocked.dot,
  },
  fieldBlock: {
    width: "100%",
    alignItems: rtl.alignStart,
    gap: 6,
  },

  // ── Soft Inputs ───────────────────────────────────────────
  softInput: {
    width: "100%",
    height: 48,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "right",
    writingDirection: "rtl",
  },

  // ── Disabled / Empty Fabric Notice ────────────────────────
  emptyNoticeBox: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
  },
  emptyNoticeText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textSecondary,
    textAlign: "right",
  },

  // ── Fabric Selection List ─────────────────────────────────
  fabricList: {
    width: "100%",
    gap: spacing.sm,
  },
  fabricOptionRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    gap: spacing.sm,
  },
  fabricOptionRowActive: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  fabricOptionCol: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  fabricOptionTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlign: "right",
  },
  fabricOptionMeta: {
    ...typography.smallMeta,
    color: colors.textSecondary,
    textAlign: "right",
  },

  // ── Color Variant Card ────────────────────────────────────
  colorCard: {
    width: "100%",
    alignItems: rtl.alignStart,
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  colorCardTop: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
  },
  colorBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },
  removeCircleBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.remove,
    alignItems: "center",
    justifyContent: "center",
  },
  colorMainRow: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  thumbBtn: {
    width: 52,
    height: 52,
    borderRadius: radius.sm,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  thumbImg: {
    width: "100%",
    height: "100%",
    borderRadius: radius.sm,
  },
  thumbRemoveBadge: {
    position: "absolute",
    top: -6,
    left: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(42, 53, 71, 0.8)",
    alignItems: "center",
    justifyContent: "center",
  },
  colorInputWrap: {
    flex: 1,
    flexDirection: rtl.row,
    alignItems: "center",
    height: 48,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
    gap: 4,
  },
  colorInputInner: {
    flex: 1,
    height: "100%",
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
    textAlign: "right",
    writingDirection: "rtl",
  },

  // ── Cloth Color Link & Calculation Preview ────────────────
  linkSection: {
    width: "100%",
    alignItems: rtl.alignStart,
    gap: 8,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  linkLabel: {
    ...typography.caption,
    fontFamily: fonts.medium,
    color: colors.textSecondary,
    textAlign: "right",
  },
  calcBanner: {
    width: "100%",
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.primaryTint,
  },
  calcBannerMuted: {
    backgroundColor: colors.softSurface,
  },
  calcText: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
    textAlign: "right",
  },
  calcTextMuted: {
    fontFamily: fonts.regular,
    color: colors.textSecondary,
  },

  // ── Add Another Color Button ──────────────────────────────
  addColorBtn: {
    width: "100%",
    height: 44,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  addColorBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.primary,
  },

  // ── Chips ─────────────────────────────────────────────────
  chipWrap: {
    width: "100%",
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textPrimary,
  },
  chipTextActive: {
    color: colors.onPrimary,
  },

  // ── Notes Card ────────────────────────────────────────────
  charCounter: {
    ...typography.caption,
    color: colors.textMuted,
  },
  softTextarea: {
    width: "100%",
    minHeight: 100,
    padding: spacing.md,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textPrimary,
    textAlign: "right",
    textAlignVertical: "top",
    writingDirection: "rtl",
  },
  quickNotesWrap: {
    width: "100%",
    flexDirection: rtl.row,
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  quickNotesLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: "right",
  },
  quickNoteChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.softSurface,
  },
  quickNoteText: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.textSecondary,
  },

  // ── Sticky Bottom Bar ─────────────────────────────────────
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: rtl.row,
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...Platform.select({
      ios: {
        shadowColor: "#3A302A",
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -4 },
      },
      default: { elevation: 8 },
    }),
  },
  saveBtn: {
    flex: 1,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    ...shadows.fab,
  },
  saveBtnText: {
    fontFamily: fonts.bold,
    fontSize: 17,
    color: colors.onPrimary,
  },
  closeBtn: {
    width: 52,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.softSurface,
    borderRadius: radius.sm,
  },

  // ── Color Picker Modal ────────────────────────────────────
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    justifyContent: "center",
    padding: spacing.xl,
  },
  modalCard: {
    alignItems: rtl.alignStart,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
});
