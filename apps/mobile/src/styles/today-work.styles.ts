import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";
import { I18nManager, StyleSheet } from "react-native";

const physRight = I18nManager.isRTL ? { start: 0 } : { right: 0 };
const physLeft = I18nManager.isRTL ? { end: 0 } : { left: 0 };
const RING_SIZE = 66;
const RING_STROKE = 7;

export const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: 108,
    gap: 10,
  },

  // ── Date Subtitle ─────────────────────────────────────────
  dateText: {
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 17,
    color: colors.textMuted,
    marginBottom: 2,
  },

  // ── Summary Card ──────────────────────────────────────────
  summaryCard: {
    padding: 14,
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  summaryTopRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
  },
  summaryBody: {
    flex: 1,
    minWidth: 0,
    alignItems: rtl.alignStart,
  },
  summaryTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    lineHeight: 21,
    color: colors.textPrimary,
  },
  summarySubtitle: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 19,
    color: colors.textSecondary,
    marginTop: 2,
  },
  summaryNum: {
    fontFamily: fonts.extraBold,
    fontSize: 12.5,
    color: colors.textPrimary,
  },
  ringTrack: {
    position: "absolute",
    top: 0,
    left: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: colors.panel,
  },
  ringFull: {
    position: "absolute",
    top: 0,
    left: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: colors.primary,
  },
  ringRightMask: {
    position: "absolute",
    top: 0,
    ...physRight,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: "hidden",
  },
  ringLeftMask: {
    position: "absolute",
    top: 0,
    ...physLeft,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: "hidden",
  },
  ringRightArc: {
    position: "absolute",
    top: 0,
    ...physRight,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderTopColor: colors.primary,
    borderRightColor: colors.primary,
    borderBottomColor: "transparent",
    borderLeftColor: "transparent",
  },
  ringLeftArc: {
    position: "absolute",
    top: 0,
    ...physLeft,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderBottomColor: colors.primary,
    borderLeftColor: colors.primary,
    borderTopColor: "transparent",
    borderRightColor: "transparent",
  },
  ringCapLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    width: RING_SIZE,
    height: RING_SIZE,
  },
  ringCapDot: {
    position: "absolute",
    top: 0,
    left: (RING_SIZE - RING_STROKE) / 2,
    width: RING_STROKE,
    height: RING_STROKE,
    borderRadius: RING_STROKE / 2,
    backgroundColor: colors.primary,
  },
  // ── Progress Ring (Left Side) ─────────────────────────────
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  ringSvg: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  ringPctText: {
    fontFamily: fonts.extraBold,
    fontSize: 14,
    color: colors.textPrimary,
  },

  // ── Summary Chips (Full Width Under Top Row) ──────────────
  summaryChips: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 6,
  },
  summaryChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  summaryChipText: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 16,
    color: colors.textSecondary,
  },

  summaryChipBad: {
    backgroundColor: colors.dangerBg,
    borderColor: "transparent",
  },
  summaryChipBadText: {
    color: colors.dangerText,
  },

  ringHalfRightMask: {
    position: "absolute",
    top: 0,
    right: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: "hidden",
  },
  ringHalfLeftMask: {
    position: "absolute",
    top: 0,
    left: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: "hidden",
  },
  ringRotatorRight: {
    position: "absolute",
    top: 0,
    right: 0,
    width: RING_SIZE,
    height: RING_SIZE,
  },
  ringRotatorLeft: {
    position: "absolute",
    top: 0,
    left: 0,
    width: RING_SIZE,
    height: RING_SIZE,
  },
  ringArcRightClip: {
    position: "absolute",
    top: 0,
    right: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: "hidden",
  },
  ringArcLeftClip: {
    position: "absolute",
    top: 0,
    left: 0,
    width: RING_SIZE / 2,
    height: RING_SIZE,
    overflow: "hidden",
  },
  ringArcCircleRight: {
    position: "absolute",
    top: 0,
    right: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: colors.primary,
  },
  ringArcCircleLeft: {
    position: "absolute",
    top: 0,
    left: 0,
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: RING_STROKE,
    borderColor: colors.primary,
  },

  // ── Segmented Filter ──────────────────────────────────────
  // ── Top Mode Tabs (Figma) ─────────────────────────────────
  segWrap: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 6,
    marginTop: 4,
    marginBottom: 4,
    backgroundColor: "#DCEBFE",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
  },
  segBtn: {
    flex: 1,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    height: 38,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  segBtnActive: {
    backgroundColor: colors.primary,
  },
  segLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  segLabelActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
  segCount: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    color: colors.textSecondary,
    opacity: 0.75,
  },
  segCountActive: {
    color: colors.onPrimary,
    opacity: 0.9,
  },

  // ── Station Accordion Card ────────────────────────────────
  stationCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadows.card,
  },
  stationHead: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  stationIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  stationTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  stationTitle: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  stationTitleEmpty: {
    color: colors.textMuted,
  },
  stationMeta: {
    fontFamily: fonts.regular,
    fontSize: 10.5,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  stationCountCol: {
    minWidth: 42,
    alignItems: "center",
    flexShrink: 0,
  },
  ltrFractionRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  stationCountDone: {
    fontFamily: fonts.extraBold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  stationCountTotal: {
    fontFamily: fonts.regular,
    fontSize: 10.5,
    color: colors.textMuted,
  },
  stationCountUnit: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.textMuted,
    marginTop: -3,
  },
  stationBarTrack: {
    height: 4.5,
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 4,
    backgroundColor: colors.panel,
    overflow: "hidden",
    flexDirection: rtl.row,
  },
  stationBarFill: {
    height: "100%",
    borderRadius: 4,
  },

  // ── Accordion Body & Group Labels ─────────────────────────
  stationBody: {
    padding: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  groupLabelRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 5,
    marginTop: 2,
    marginHorizontal: 2,
  },
  groupLabelText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.textMuted,
  },
  groupCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.panel,
  },
  groupCountText: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    color: colors.textMuted,
  },

  // ── Order Row Inside Station ──────────────────────────────
  rowCard: {
    flexDirection: rtl.row,
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.md,
  },
  rowCardDone: {
    backgroundColor: colors.rowFill,
  },
  rowThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
  },
  rowThumbImg: {
    width: "100%",
    height: "100%",
  },
  rowThumbEmoji: {
    fontSize: 18,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  rowTitleLine: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  rowOrderNum: {
    fontFamily: fonts.extraBold,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.textPrimary,
  },
  rowStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 1.5,
    borderRadius: radius.pill,
  },
  rowStatusPillText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 15,
  },
  rowOrderTitle: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    lineHeight: 18,
    color: colors.textSecondary,
    width: "100%",
  },
  rowSub: {
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 17,
    color: colors.textSecondary,
    width: "100%",
  },
  rowSubWarnNum: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.step.inProgress.dot,
  },
  rowSubDone: {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 17,
    color: colors.step.done.dot,
  },
  rowBarTrack: {
    height: 4,
    width: "100%",
    marginTop: 5,
    borderRadius: 4,
    backgroundColor: colors.panel,
    overflow: "hidden",
    flexDirection: rtl.row,
  },
  rowBarFill: {
    height: "100%",
    borderRadius: 4,
  },
  tagsRow: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 5,
    marginTop: 5,
  },
  tag: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tagText: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 15,
    color: colors.textSecondary,
  },
  tagBad: {
    backgroundColor: colors.dangerBg,
    borderColor: "transparent",
  },
  tagBadText: {
    color: colors.dangerText,
  },

  // ── Row Side Column (Fraction + عرض) ──────────────────────
  rowSide: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minWidth: 42,
    flexShrink: 0,
  },
  rowFractionDone: {
    fontFamily: fonts.extraBold,
    fontSize: 12,
    color: colors.textPrimary,
  },
  rowFractionTotal: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: colors.textMuted,
  },
  viewBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  viewBtnPressed: {
    backgroundColor: colors.primaryTint,
  },
  viewBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.primary,
  },

  // ── Empty State ───────────────────────────────────────────
  emptyState: {
    marginVertical: 28,
    textAlign: "center",
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
  },
});
