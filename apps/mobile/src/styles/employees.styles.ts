import { I18nManager, StyleSheet } from "react-native";
import { colors, fonts, radius, spacing } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F9FC",
  },

  // Top Header Bar
  header: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 10,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: "#E8EFFA",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnDanger: {
    backgroundColor: "#FEF2F2",
  },
  headerTitleWrap: {
    flex: 1,
    alignItems: ALIGN_START,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: fonts.extraBold,
    fontSize: 18,
    color: "#1E293B",
  },
  headerSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: "#64748B",
  },
  headerActions: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
  },
  addHeaderBtn: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 8,
  },
  addHeaderBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: "#FFFFFF",
  },

  // Mode Switcher (matches OrdersListScreen switcher)
  switchOuter: {
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 8,
  },
  switchWrap: {
    flexDirection: ROW,
    alignItems: "center",
    backgroundColor: "#DCEBFE",
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    padding: 4,
    gap: 6,
  },
  switchBtn: {
    flex: 1,
    height: 38,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  switchBtnActive: {
    backgroundColor: colors.primary,
  },
  switchText: {
    fontFamily: fonts.medium,
    fontSize: 14.5,
    color: colors.textSecondary,
  },
  switchTextActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },

  // Search & Filter Chips
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 10,
  },
  searchBox: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: "#1E293B",
    textAlign: "right",
    writingDirection: "rtl",
    paddingVertical: 0,
  },
  chipsScroll: {
    flexGrow: 0,
    marginBottom: 8,
  },
  chipsContent: {
    paddingHorizontal: spacing.lg,
    gap: 8,
    flexDirection: ROW,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: "#475569",
  },
  chipTextActive: {
    fontFamily: fonts.bold,
    color: "#FFFFFF",
  },

  // Lists & Empty/Loading
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: 4,
    paddingBottom: 32,
    gap: 10,
  },
  loader: {
    marginTop: 48,
  },
  emptyBox: {
    marginTop: 40,
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
  },
  emptyText: {
    fontFamily: fonts.medium,
    fontSize: 14.5,
    color: "#64748B",
    textAlign: "center",
  },

  // Employee Card
  empCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    gap: 10,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  empCardInactive: {
    opacity: 0.72,
    backgroundColor: "#F8FAFC",
  },
  empTopRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#E8EFFA",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarAdmin: {
    backgroundColor: "#1D4ED8",
  },
  avatarText: {
    fontFamily: fonts.extraBold,
    fontSize: 17,
    color: "#1D4ED8",
  },
  avatarTextAdmin: {
    color: "#FFFFFF",
  },
  empInfo: {
    flex: 1,
    alignItems: ALIGN_START,
    minWidth: 0,
  },
  empNameRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  empName: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: "#1E293B",
  },
  empUsername: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: "#64748B",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeAdmin: {
    backgroundColor: "#DBEAFE",
  },
  badgeEmp: {
    backgroundColor: "#F1F5F9",
  },
  badgeInactive: {
    backgroundColor: "#FEE2E2",
  },
  badgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  badgeTextAdmin: {
    color: "#1D4ED8",
  },
  badgeTextEmp: {
    color: "#475569",
  },
  badgeTextInactive: {
    color: "#DC2626",
  },
  statsRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 10,
  },
  statPill: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  statVal: {
    fontFamily: fonts.extraBold,
    fontSize: 14.5,
    color: "#1D4ED8",
  },
  statLbl: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: "#64748B",
  },
  empFooterRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  lastSeenText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: "#64748B",
    textAlign: "right",
  },
  cardActionRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
  },
  miniActionBtn: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: "#E8EFFA",
  },
  miniActionDanger: {
    backgroundColor: "#FEF2F2",
  },
  miniActionText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: "#1D4ED8",
  },
  miniActionTextDanger: {
    color: "#DC2626",
  },

  // Detail Profile Summary Card
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    marginHorizontal: spacing.lg,
    marginTop: 12,
    marginBottom: 10,
    gap: 10,
  },

  // Activity Log Row Card
  actCard: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    gap: 6,
  },
  actTopRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  actBadgesRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  actPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  actPillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  entityTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
  },
  entityTagText: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: "#334155",
  },
  actTime: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: "#64748B",
  },
  actSummary: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: "#1E293B",
    textAlign: "right",
  },
  actActorRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 5,
  },
  actActorText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: "#475569",
  },
  loadMoreBtn: {
    marginTop: 6,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#E8EFFA",
    alignItems: "center",
    justifyContent: "center",
  },
  loadMoreText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: "#1D4ED8",
  },
});
