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

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // ── Header ────────────────────────────────────────────────
  header: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    backgroundColor: colors.headerBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    ...typography.screenTitle,
    fontSize: 17,
    fontWeight: 800,
    color: colors.textPrimary,
  },

  // ── Search ────────────────────────────────────────────────
  searchBox: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
    height: 56,
    marginHorizontal: spacing.xl,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    minHeight: 40,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: "#3A302A",
    textAlign: "right",
    writingDirection: "rtl",
    textAlignVertical: "center",
  },

  // ── Filter chips ──────────────────────────────────────────
  chipsRow: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.lg,
    marginBottom: spacing.lg,
  },
  chip: {
    paddingHorizontal: spacing.lg,
    height: 40,
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.chipBackground,
    borderWidth: 1,
    borderColor: colors.chipBorder,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.chip,
    fontSize: 13.5,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.onPrimary,
  },

  // ── List ──────────────────────────────────────────────────
  listContent: {
    paddingHorizontal: spacing.xl,
    paddingBottom: 140, // keeps the last card clear of the floating button
    gap: spacing.md,
  },
  loader: {
    marginTop: 40,
  },
  empty: {
    ...typography.body,
    fontSize: 14,
    textAlign: "center",
    marginTop: 40,
    color: colors.textMuted,
  },

  // ── Order card ────────────────────────────────────────────
  card: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  cardPressed: {
    opacity: 0.85,
  },
  thumb: {
    width: 52,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.thumbBorder,
  },
  thumbEmoji: {
    fontSize: 28,
  },
  cardBody: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  orderNumber: {
    ...typography.cardTitle,
    fontSize: 15,
    color: colors.textPrimary,
  },
  customer: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textMuted,
  },
  badge: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  badgeText: {
    ...typography.badge,
    fontSize: 13.5,
  },
  chevron: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.iconCircle,
  },

  // ── Floating action button ────────────────────────────────
  fab: {
    position: "absolute",
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    ...shadows.fab,
  },
});
