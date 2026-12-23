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

export const ROW_HEIGHT = 54; // 46px card + 8px gap
const CARD_HEIGHT = ROW_HEIGHT - spacing.sm;

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: 10,
  },

  // ── Loading / error ───────────────────────────────────────
  loader: {
    marginTop: 40,
  },
  errorBox: {
    padding: spacing.xxl,
    alignItems: "center",
    gap: spacing.md,
  },
  errorText: {
    ...typography.body,
    color: colors.dangerText,
    textAlign: "center",
  },

  // ── Top Header Bar ────────────────────────────────────────
  topHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.headerBorder,
  },
  headerRightGroup: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  headerBackBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  headerTitle: {
    fontFamily: fonts.bold,
    fontSize: 19,
    color: colors.textPrimary,
  },
  exportPdfBtn: {
    minWidth: 94,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  exportPdfBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: colors.onPrimary,
  },

  // ── 1. Summary card ───────────────────────────────────────
  summaryCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  summaryHeaderRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  orderNumberRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  orderNumber: {
    ...typography.orderNumber,
    color: colors.textPrimary,
  },
  summaryHeaderActions: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  moreBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryMiddleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  summaryTitleCol: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 1,
  },
  title: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.caption2,
    color: colors.textSecondary,
  },
  badge: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
  },
  badgeText: {
    ...typography.badge,
  },
  summaryDatesRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dateMetaItem: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
  },
  dateMetaText: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
  },

  // ── 2. Current stage tracking & progress bar ──────────────
  trackingCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    gap: 10,
    ...shadows.card,
  },
  trackingHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  trackingLeft: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  trackingIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.panel,
    alignItems: "center",
    justifyContent: "center",
  },
  trackingTitleBlock: {
    flex: 1,
    alignItems: rtl.alignStart,
  },
  trackingLabel: {
    ...typography.smallMeta,
    color: colors.textSubtle,
  },
  trackingStage: {
    ...typography.stageTitle,
    color: colors.textPrimary,
  },
  trackingOpenPill: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: colors.panel,
    borderRadius: radius.sm,
  },
  trackingOpenText: {
    ...typography.badge,
    color: colors.primary,
  },
  progressTrack: {
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.progressTrack,
    overflow: "hidden",
    flexDirection: rtl.row,
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  kpiRow: {
    flexDirection: rtl.row,
    gap: 8,
  },
  kpiBoxTotal: {
    flex: 1,
    minHeight: 56,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.kpi.total.bg,
    borderWidth: 1,
    borderColor: colors.kpi.total.border,
    gap: 1,
  },
  kpiLabelTotal: {
    ...typography.caption,
    color: colors.kpi.total.label,
  },
  kpiBoxDone: {
    flex: 1,
    minHeight: 56,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.kpi.done.bg,
    borderWidth: 1,
    borderColor: colors.kpi.done.border,
    gap: 1,
  },
  kpiLabelDone: {
    ...typography.caption,
    fontFamily: fonts.medium,
    color: colors.kpi.done.label,
  },
  kpiValue: {
    ...typography.kpiValue,
    color: colors.kpi.total.value,
  },
  kpiValueDone: {
    color: colors.kpi.done.value,
  },

  // ── Pending carry-over warning box ────────────────────────
  pendingBox: {
    backgroundColor: colors.warning.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warning.border,
    padding: 10,
    gap: 8,
  },
  pendingToggle: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
  },
  pendingToggleLeft: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  pendingTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.warning.title,
  },
  pendingList: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.warning.divider,
    paddingTop: 8,
  },
  pendingItemCard: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#FFFCF0",
    borderRadius: radius.sm,
    borderWidth: 0.5,
    borderColor: "#c2642a67",
  },
  pendingItemRight: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    flex: 1,
  },
  pendingDot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.warning.dot,
  },
  pendingMsg: {
    ...typography.caption,
    lineHeight: 16,
    color: "#451A03",
    flex: 1,
  },

  // ── Notes card ────────────────────────────────────────────
  notesCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  notesHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  notesTitle: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: colors.primary,
  },
  notesText: {
    ...typography.body,
    lineHeight: 18,
    color: colors.textBody,
  },

  // ── Steps section header ──────────────────────────────────
  sectionHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginTop: 2,
  },
  sectionTitleBlock: {
    flex: 1,
    alignItems: rtl.alignStart,
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
  },
  reorderBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  reorderBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },

  // ── Step rows (Figma white card + subtle stroke) ──────────
  stepsList: {
    marginTop: -2,
  },
  rowWrapper: {
    paddingBottom: spacing.sm,
  },
  stepCard: {
    backgroundColor: colors.surface,
    paddingVertical: 12,
    borderRadius: radius.lg,
    borderWidth: 0,
    borderColor: colors.borderStrong,
    ...Platform.select({
      ios: {
        shadowColor: "#656565",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.5,
        shadowRadius: 6,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  stepCardExpanded: {
    borderColor: colors.borderStrong,
  },
  stepCardActive: {
    borderColor: colors.primary,
  },
  stepCardInner: {
    overflow: "hidden",
    borderRadius: radius.lg - 1,
  },
  stepRow: {
    height: CARD_HEIGHT - 2,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: 14,
  },
  stepRowExpanded: {
    backgroundColor: colors.surface,
  },
  dragHandle: {
    paddingVertical: 4,
    borderRadius: 6,
  },
  dragHandleActive: {
    backgroundColor: colors.panel,
  },
  stepName: {
    fontFamily: fonts.bold,
    fontSize: 15,
    lineHeight: 18,
    color: colors.textPrimary,
  },
  stepNameSkipped: {
    textDecorationLine: "line-through",
    color: colors.textMuted,
  },
  stepPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  stepPillText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    lineHeight: 14,
  },
  stepBody: {
    marginTop: 12,
    padding: 12,
    gap: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },

  // ── Buttons / Anchored 3-dots Popover Menu ────────────────
  confirmBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  btnText: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.onPrimary,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: "transparent",
  },
  menuPopover: {
    position: "absolute",
    width: 130,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: "hidden",
    ...shadows.fab,
  },
  menuItem: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  menuItemPressed: {
    backgroundColor: colors.panel,
  },
  menuItemText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
  },
  menuItemDangerText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.remove,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
});
