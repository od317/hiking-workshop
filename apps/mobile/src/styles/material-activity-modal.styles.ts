import { StyleSheet } from "react-native";
import { colors, fonts, radius, rtl, shadows, spacing } from "./theme";

export const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(42, 36, 32, 0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "84%",
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: "hidden",
    ...shadows.card,
  },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.headerBorder,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  titleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  accentBar: {
    width: 5,
    height: 18,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    textAlign: "right",
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textSecondary,
    textAlign: "right",
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.softSurface,
    alignItems: "center",
    justifyContent: "center",
  },

  tabsRow: {
    flexDirection: rtl.row,
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
  },
  tabBtn: {
    flex: 1,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.onPrimary,
  },
  tabBadge: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.rowFill,
  },
  tabBadgeActive: {
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  tabBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.primary,
  },
  tabBadgeTextActive: {
    color: colors.onPrimary,
  },

  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  loader: {
    marginVertical: 40,
  },
  emptyText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: 36,
  },

  // Reservation Card
  resCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.6)",
    padding: spacing.md,
    gap: spacing.sm,
  },
  resHead: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  orderInfoWrap: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  orderNumberRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  orderNumber: {
    fontFamily: fonts.extraBold,
    fontSize: 13,
    color: colors.primary,
  },
  colorPill: {
    backgroundColor: colors.rowFill,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  colorPillText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.textPrimary,
  },
  orderSub: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textSecondary,
    textAlign: "right",
  },
  statusPill: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: fonts.bold,
    fontSize: 10,
  },
  metricsRow: {
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  metricBox: {
    flex: 1,
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  metricLabel: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: colors.textSecondary,
  },
  metricValue: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.textPrimary,
  },
  openOrderHint: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
  },
  openOrderText: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.primary,
  },

  // Movement Card
  moveCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.6)",
    padding: spacing.md,
    gap: 6,
  },
  moveTop: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  moveLeft: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    flex: 1,
  },
  moveTypePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  moveTypeText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
  },
  moveQty: {
    fontFamily: fonts.extraBold,
    fontSize: 13.5,
  },
  moveMetaRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  moveMetaText: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
  },
  moveNote: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textBody,
    textAlign: "right",
  },
});
