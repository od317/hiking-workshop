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

/** Colors sampled from the order summary / current-stage design. */
const ds = {
  cardBorder: "#EBF0F5",
  textStrong: "#3A302A",
  textBody: "#605850",
  textLabel: "#6A625B",
  textStageLabel: "#746D66",
  moreBg: "#F5F7F8",
  moreBorder: "#EEF1F3",

  iconCircle: "#EBF2F8",
  openPillBg: "#F2ECE4",
  openPillText: "#C2652A",
  trackBg: "#EFEEE7",

  kpiTotalBg: "#EFF5FA",
  kpiTotalBorder: "#DEEBF4",
  kpiTotalLabel: "#69625B",
  kpiDoneBg: "#CAF0E3",
  kpiDoneBorder: "#ABE7D3",
  kpiDoneLabel: "#1BBD87",
  kpiDoneValue: "#401A08",

  pendingBg: "#FFFCF1",
  pendingLine: "#FEF3C7",
  pendingTitle: "#78350F",
  pendingItemBorder: "#F1DCCE",
  pendingText: "#451A03",
  pendingDot: "#D97706",
  pendingAction: "#C2652A",
} as const;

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
    gap: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: ds.cardBorder,
    borderRadius: 16,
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
    gap: 8,
  },
  summaryLabel: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: ds.textLabel,
  },
  orderNumber: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: ds.textStrong,
  },
  moreBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: ds.moreBg,
    borderWidth: 1,
    borderColor: ds.moreBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryMiddleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  summaryTitleCol: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: ds.textStrong,
    textAlign: "right",
  },
  meta: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: ds.textBody,
    textAlign: "right",
  },
  badge: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    height: 22,
    paddingHorizontal: 10,
    paddingVertical: 0,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  badgeText: {
    fontFamily: fonts.bold,
    fontSize: 12,
  },
  summaryDatesRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: 2,
  },
  dateMetaItem: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },
  dateMetaText: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: ds.textBody,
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
    borderRadius: 16,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: ds.cardBorder,
    gap: spacing.md,
    ...shadows.card,
  },
  trackingHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  trackingLeft: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
    flex: 1,
  },
  trackingIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: ds.iconCircle,
    alignItems: "center",
    justifyContent: "center",
  },
  trackingTitleBlock: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 0,
  },
  trackingLabel: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: ds.textStageLabel,
  },
  trackingStage: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: ds.textStrong,
  },
  trackingOpenPill: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    height: 23,
    backgroundColor: ds.openPillBg,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
  },
  trackingOpenText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: ds.openPillText,
  },
  progressTrack: {
    height: 5,
    marginTop: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: ds.trackBg,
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
    height: 69,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: ds.kpiTotalBg,
    borderWidth: 1,
    borderColor: ds.kpiTotalBorder,
    gap: 0,
  },
  kpiLabelTotal: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: ds.kpiTotalLabel,
  },
  kpiBoxDone: {
    flex: 1,
    height: 69,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: ds.kpiDoneBg,
    borderWidth: 1,
    borderColor: ds.kpiDoneBorder,
    gap: 0,
  },
  kpiLabelDone: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: ds.kpiDoneLabel,
  },
  kpiValue: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: ds.textStrong,
  },
  kpiValueDone: {
    color: ds.kpiDoneValue,
  },
  pendingBox: {
    backgroundColor: ds.pendingBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: ds.pendingLine,
    padding: 10,
  },
  pendingToggle: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    height: 22,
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
    color: ds.pendingTitle,
  },
  pendingList: {
    gap: 7,
    borderTopWidth: 2,
    borderTopColor: ds.pendingLine,
    paddingTop: 5,
  },
  pendingItemCard: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    height: 27,
    paddingHorizontal: 4,
    backgroundColor: colors.surface,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: ds.pendingItemBorder,
  },
  pendingItemRight: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  pendingDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: ds.pendingDot,
  },
  pendingMsg: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: ds.pendingText,
    flex: 1,
    textAlign: "right",
  },
  pendingActionText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: ds.pendingAction,
  },

  // ── 3-Dots Action Menu ────────────────────────────────────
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
    fontSize: 15,
    color: colors.textPrimary,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
});
