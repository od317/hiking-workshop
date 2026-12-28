import { I18nManager, StyleSheet } from "react-native";
import { colors, fonts, radius, shadows, spacing } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);
const ALIGN_END = I18nManager.isRTL
  ? ("flex-end" as const)
  : ("flex-start" as const);

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl + 24,
  },

  // ── Date Filter Card ──────────────────────────────────────
  filterCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  presetRow: {
    flexDirection: ROW,
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.chipBackground,
    borderWidth: 1,
    borderColor: colors.chipBorder,
  },
  presetChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  presetText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  presetTextActive: {
    color: colors.onPrimary,
    fontFamily: fonts.bold,
  },

  dateRow: {
    flexDirection: ROW,
    gap: spacing.sm,
  },
  dateBtn: {
    flex: 1,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.softSurface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dateLabel: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
  },
  dateValue: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
  },

  // ── KPI Strip ─────────────────────────────────────────────
  kpiGrid: {
    flexDirection: ROW,
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  kpiBox: {
    flexGrow: 1,
    flexBasis: "47%",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.sm,
    alignItems: "center",
    gap: 2,
  },
  kpiBoxOk: {
    backgroundColor: colors.kpi.done.bg,
    borderColor: colors.borderStrong,
  },
  kpiValue: {
    fontFamily: fonts.extraBold,
    fontSize: 18,
    color: colors.primary,
  },
  kpiValueOk: {
    color: colors.ok,
  },
  kpiLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
  },

  // ── Main 3-Tab Switcher ───────────────────────────────────
  tabBar: {
    flexDirection: ROW,
    backgroundColor: colors.softSurface,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tabBtn: {
    flex: 1,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: radius.sm,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.onPrimary,
  },

  // ── Step Filter Chips & Search ────────────────────────────
  stepFilterWrap: {
    gap: 6,
  },
  filterHeaderRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textSecondary,
  },
  clearFilterText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.primary,
  },
  searchBox: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.textBody,
    paddingVertical: 2,
  },

  // ── Stats & Rows inside CollapsibleCard ───────────────────
  badgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  badgePillText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: colors.primary,
  },
  miniStatsRow: {
    flexDirection: ROW,
    flexWrap: "wrap",
    gap: 6,
  },
  miniStat: {
    flexGrow: 1,
    minWidth: 74,
    backgroundColor: colors.softSurface,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: "center",
  },
  miniStatVal: {
    fontFamily: fonts.extraBold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  miniStatValOk: {
    color: colors.ok,
  },
  miniStatLabel: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textMuted,
  },

  modelRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modelMain: {
    flex: 1,
    minWidth: 0,
    alignItems: ALIGN_START,
    gap: 2,
  },
  modelTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
  },
  modelSub: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
  },
  modelMetrics: {
    alignItems: ALIGN_END,
    gap: 2,
    flexShrink: 0,
  },
  modelQty: {
    fontFamily: fonts.extraBold,
    fontSize: 13.5,
    color: colors.primary,
  },
  doneTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.status.completed.bg,
  },
  doneTagText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.status.completed.text,
  },

  colorRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  colorNameRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  colorName: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  colorMeta: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textSecondary,
  },

  detailBtn: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  detailBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },

  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: "center",
    gap: 6,
  },
  emptyText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.dangerText,
    textAlign: "center",
  },
  exportPdfBtn: {
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...shadows.fab,
  },
  exportPdfBtnPressed: {
    opacity: 0.9,
  },
  exportPdfBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15.5,
    color: colors.onPrimary,
  },
  contentWithFab: {
    paddingBottom: 96,
  },
  adminFab: {
    position: "absolute",
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    ...shadows.fab,
  },
  adminFabPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
  headerPdfBtn: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  headerPdfBtnPressed: {
    opacity: 0.88,
  },
  headerPdfBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.onPrimary,
  },
});
