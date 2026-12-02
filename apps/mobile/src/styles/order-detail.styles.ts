import { StyleSheet } from "react-native";

import {
  colors,
  fonts,
  radius,
  rtl,
  shadows,
  spacing,
  typography,
} from "@/styles/theme";

export const ROW_HEIGHT = 56; // 48px card + 8px gap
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
    gap: spacing.md,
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
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },

  // ── 1. Summary card ───────────────────────────────────────
  summaryCard: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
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
  summaryLabel1: {
    ...typography.caption,
    color: colors.textMuted,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  orderNumber: {
    ...typography.orderNumber,
    color: colors.textPrimary,
    fontWeight: 800,
  },
  moreBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.subtleBtnBg,
    borderWidth: 1,
    borderColor: colors.subtleBtnBorder,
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
    textAlign: "right",
  },
  meta: {
    ...typography.caption2,
    color: colors.textSecondary,
    textAlign: "right",
  },
  badge: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  badgeText: {
    ...typography.badge,
  },
  summaryDatesRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 2,
  },
  dateMetaContent: {
    display: "flex",
    flexDirection: "row",
  },
  dateMetaLabel: {
    fontFamily: fonts.medium,
    fontSize: 9,
    color: colors.textSecondary,
  },
  dateMetaItem: {
    flexDirection: rtl.row,
    gap: 4,
    flexShrink: 1,
  },
  dateMetaText: {
    ...typography.smallMeta,
    color: colors.textSecondary,
  },

  // ── 2. Current stage tracking & progress bar ──────────────
  trackingCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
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
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.iconCircle,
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
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.warmPillBg,
    borderRadius: radius.pill,
  },
  trackingOpenText: {
    ...typography.badge,
    color: colors.warmPillText,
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
    gap: 10,
  },
  kpiBoxTotal: {
    flex: 1,
    minHeight: 68,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.kpi.total.bg,
    borderWidth: 1,
    borderColor: colors.kpi.total.border,
    gap: 2,
  },
  kpiLabelTotal: {
    ...typography.caption,
    color: colors.kpi.total.label,
  },
  kpiBoxDone: {
    flex: 1,
    minHeight: 68,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.kpi.done.bg,
    borderWidth: 1,
    borderColor: colors.kpi.done.border,
    gap: 2,
  },
  kpiLabelDone: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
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
    padding: spacing.md,
    gap: 10,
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
    fontSize: 9,
    color: colors.warning.title,
    textAlign: "right",
  },
  pendingList: {
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.warning.divider,
    paddingTop: 10,
  },
  pendingItemCard: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.warning.itemBorder,
  },
  pendingItemRight: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    flex: 1,
  },
  pendingDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.warning.dot,
  },
  pendingMsg: {
    ...typography.caption,
    lineHeight: 18,
    color: colors.warning.text,
    flex: 1,
  },
  pendingActionText: {
    fontFamily: fonts.extraBold,
    textDecorationLine: "underline",
    fontSize: 13.5,
    color: "#0F1B3D",
  },

  // ── Notes card ────────────────────────────────────────────
  notesCard: {
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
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
    fontSize: 13,
    color: colors.textPrimary,
  },
  notesText: {
    ...typography.body,
    color: colors.textPrimary,
  },

  // ── Steps section header ──────────────────────────────────
  sectionHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  sectionTitleBlock: {
    flex: 1,
    alignItems: rtl.alignStart,
  },
  sectionTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
  },
  sectionHint: {
    ...typography.smallMeta,
    color: colors.textMuted,
  },
  reorderBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 0,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  reorderBtnText: {
    fontFamily: fonts.bold,
    fontSize: 8,
    color: colors.primary,
  },
  reorderActions: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  reorderCancelBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    backgroundColor: colors.surface,
  },
  reorderCancelText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.textSecondary,
  },
  reorderSaveBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
  },
  reorderSaveText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.onPrimary,
  },

  // ── Step rows ─────────────────────────────────────────────
  stepsList: {
    marginTop: -spacing.xs,
  },
  rowWrapper: {
    paddingBottom: spacing.sm,
  },
  stepCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  stepCardExpanded: {
    borderColor: colors.expandedBorder,
  },
  stepCardActive: {
    borderColor: colors.primary,
  },
  stepCardInner: {
    overflow: "hidden",
    borderRadius: radius.md - 1,
  },
  stepRow: {
    height: CARD_HEIGHT - 2,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  stepRowExpanded: {
    backgroundColor: colors.panel,
  },
  dragHandle: {
    paddingVertical: 6,
    borderRadius: 6,
  },
  dragHandleActive: {
    backgroundColor: colors.step.done.pillBg,
  },
  stepDot: {
    width: 9,
    height: 9,
    borderRadius: radius.pill,
  },
  stepNumberBadge: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  stepNumberText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.onPrimary,
  },
  stepName: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  stepNameSkipped: {
    textDecorationLine: "line-through",
    color: colors.textMuted,
  },
  stepPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  stepPillText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
  },
  stepBody: {
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.panel,
    borderTopWidth: 1,
    borderTopColor: colors.panelBorder,
  },

  // ── Buttons / 3-dots menu ─────────────────────────────────
  confirmBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  btnText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.onPrimary,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  menuSheet: {
    width: "100%",
    maxWidth: 300,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.fab,
  },
  menuItem: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  menuItemText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  summaryHeaderActions: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  exportPdfBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  exportPdfBtnText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.primary,
  },
});
