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
    padding: spacing.xl,
    paddingBottom: 140, // clear of the bottom action bar
    gap: spacing.md,
  },
  loader: {
    marginTop: 40,
  },
  notFound: {
    ...typography.body,
    textAlign: "center",
    marginTop: 40,
    color: colors.textMuted,
  },

  // ── Context banner (order + version) ──────────────────────
  banner: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    height: 41,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.md,
  },
  bannerOrder: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
  },
  bannerPill: {
    paddingHorizontal: 10,
    height: 21,
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.step.done.pillBg,
  },
  bannerPillText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.primary,
  },

  // ── White field card ──────────────────────────────────────
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    ...shadows.card,
  },
  cardHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardTitleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    textAlign: "right",
  },
  requiredStar: {
    color: colors.step.blocked.dot,
  },
  subLabel: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: "right",
  },

  // ── Tinted input surfaces ─────────────────────────────────
  softRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    height: 48,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.sm,
  },
  softInput: {
    flex: 1,
    height: "100%",
    ...typography.body,
    fontSize: 14,
    color: colors.textPrimary,
  },
  softTextarea: {
    minHeight: 106,
    padding: spacing.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.sm,
    ...typography.body,
    fontSize: 14,
    color: colors.textPrimary,
    textAlignVertical: "top",
  },
  charCounter: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textMuted,
  },

  // ── Photo card ────────────────────────────────────────────
  previewBox: {
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.sm,
  },
  previewRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
  },
  previewThumb: {
    width: 96,
    height: 96,
    borderRadius: radius.sm,
    backgroundColor: colors.chipBackground,
  },
  previewInfo: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: spacing.md,
  },
  previewName: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textPrimary,
    maxWidth: "100%",
  },
  previewActions: {
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  replaceBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
  },
  replaceBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  deleteBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    height: 30,
    paddingHorizontal: 10,
    backgroundColor: colors.step.blocked.pillBg,
    borderRadius: radius.sm,
  },
  deleteBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.step.blocked.pillText,
  },
  pickRow: {
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  pickBtn: {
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
    borderRadius: radius.sm,
  },
  pickBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },

  // ── Date & time card ──────────────────────────────────────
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
    fontSize: 13,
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
  pickerBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 48,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.sm,
  },
  pickerBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },

  // ── Quick notes ───────────────────────────────────────────
  quickNotesWrap: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  quickNotesLabel: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textSecondary,
  },
  quickNoteChip: {
    paddingHorizontal: 10,
    height: 25,
    justifyContent: "center",
    borderRadius: 4,
    backgroundColor: colors.panel,
  },
  quickNoteText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.textSecondary,
  },

  // ── Bottom action bar ─────────────────────────────────────
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: rtl.row,
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    backgroundColor: "rgba(255,255,255,0.96)",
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
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    ...shadows.fab,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  closeBtn: {
    width: 48,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.panel,
    borderRadius: radius.sm,
  },
  // ── Photo card ────────────────────────────────────────────
  photoGrid: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  photoTile: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.chipBackground,
    position: "relative",
  },
  photoTileImg: {
    width: "100%",
    height: "100%",
  },
  photoRemoveBadge: {
    position: "absolute",
    top: 6,
    left: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(42, 53, 71, 0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  addMoreTile: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addMoreText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
  },
});
