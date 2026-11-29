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

/**
 * Height of one step row INCLUDING the gap below it.
 * The drag-and-drop maths in the screen depends on this value, so the
 * row wrapper below is sized from it.
 */
export const ROW_HEIGHT = 56; // 48px card + 8px gap
const CARD_HEIGHT = ROW_HEIGHT - spacing.sm; // collapsed card height (48)

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    paddingBottom: 120, // clear of the confirm bar
    gap: spacing.lg,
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
    color: "#B42318",
    textAlign: "center",
  },

  // ── Summary card ──────────────────────────────────────────
  summaryCard: {
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  summaryTop: {
    flexDirection: rtl.row,
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  summaryInfo: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  orderNumber: {
    fontFamily: fonts.bold,
    fontSize: 28,
    color: colors.textPrimary,
  },
  badge: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  badgeText: {
    ...typography.badge,
  },
  actionBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    ...shadows.card,
  },
  actionBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.panelBorder,
  },
  title: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textSecondary,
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
    fontSize: 14,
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
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.textPrimary,
  },
  sectionHint: {
    ...typography.caption,
    color: colors.textMuted,
  },
  counterPill: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.step.done.pillBg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  counterDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  counterText: {
    ...typography.caption,
    color: colors.textSecondary,
  },

  // ── Step rows (collapsed header + expandable body) ───────
  stepsList: {
    marginTop: -spacing.xs,
  },
  rowWrapper: {
    // collapsed: this 8px gap + the 48px card = ROW_HEIGHT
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
    height: CARD_HEIGHT - 2, // minus the card's 1px borders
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
    width: 10,
    height: 10,
    borderRadius: radius.pill,
  },
  stepNumberBadge: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  stepNumberText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.onPrimary,
  },
  stepName: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.textPrimary,
  },
  stepNameSkipped: {
    textDecorationLine: "line-through",
    color: colors.textMuted,
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  stepPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  stepBody: {
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.panel,
    borderTopWidth: 1,
    borderTopColor: colors.panelBorder,
  },

  // ── Confirm bar (shown after reordering) ──────────────────
  confirmBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: rtl.row,
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancelBtn: {
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  cancelText: {
    fontFamily: fonts.bold,
    color: colors.textSecondary,
  },
  confirmBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
  },
  btnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.onPrimary,
  },
  // ── Current stage tracking & progress bar ─────────────────
  trackingCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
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
    gap: spacing.sm,
    flex: 1,
  },
  trackingIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.step.done.pillBg,
    alignItems: "center",
    justifyContent: "center",
  },
  trackingTitleBlock: {
    alignItems: rtl.alignStart,
  },
  trackingLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  trackingStage: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  trackingOpenPill: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 2,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  trackingOpenText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  progressSection: {
    gap: 6,
  },
  progressConnector: {
    width: 2,
    height: 10,
    backgroundColor: colors.primary,
    marginHorizontal: 16,
    alignSelf: rtl.alignStart,
    borderRadius: 1,
  },
  progressTrack: {
    flexDirection: rtl.row,
    gap: 4,
    height: 8,
  },
  progressSegment: {
    flex: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  progressSegmentDone: {
    backgroundColor: "#16a34a",
  },
  progressSegmentCurrent: {
    backgroundColor: colors.primary,
  },
  progressSegmentBlocked: {
    backgroundColor: "#dc2626",
  },
  progressMetaRow: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressMetaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  progressPercent: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },
  pendingBox: {
    backgroundColor: "#fffbeb",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "#fcd34d",
    padding: spacing.sm,
    gap: spacing.sm,
    marginTop: 2,
  },
  pendingToggle: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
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
    color: "#92400e",
  },
  pendingList: {
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: "#fde68a",
    paddingTop: spacing.sm,
  },
  pendingRow: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 4,
  },
  pendingMsg: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: "#78350f",
    flex: 1,
    textAlign: "right",
  },
});
