import { Platform, StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "./theme";

const svg = {
  bg: "#F7F9FC",
  headerBorder: "#E3E8EF",
  headerInk: "#334155",
  moreBtnBg: "rgba(14, 61, 71, 0.04)",
  moreBtnBorder: "rgba(14, 61, 71, 0.08)",
  softBlue: "#DBEAFE",
  searchBorder: "rgba(52, 125, 181, 0.10)",
  chipBorder: "rgba(203, 213, 225, 0.70)",
  chipText: "#64748B",
  cardBorder: "rgba(216, 208, 200, 0.60)",
  variantsBorder: "rgba(52, 125, 181, 0.22)",
  adjustBorder: "#BFDBFE",
  adjustText: "#2563EB",
  rollText: "#475569",
  titleInk: "#3A302A",
  supplierInk: "#605850",
  mutedIcon: "#9A9088",
};

const subtleShadow = Platform.select({
  ios: {
    shadowColor: "#000000",
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  default: { elevation: 1 },
});

const cardShadow = Platform.select({
  ios: {
    shadowColor: "#3A302A",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  default: { elevation: 2 },
});

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: svg.bg,
  },

  // ── Top Header Bar ────────────────────────────────────────
  header: {
    backgroundColor: svg.bg,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: svg.headerBorder,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  screenTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: svg.headerInk,
    writingDirection: "rtl",
  },
  moreBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: svg.moreBtnBg,
    borderWidth: 1,
    borderColor: svg.moreBtnBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Header overflow menu ──────────────────────────────────
  menuBackdrop: {
    flex: 1,
    backgroundColor: "transparent",
  },
  menuPopover: {
    position: "absolute",
    width: 148,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: svg.variantsBorder,
    overflow: "hidden",
    ...shadows.fab,
  },
  menuItem: {
    alignItems: rtl.alignStart,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  menuItemPressed: {
    backgroundColor: svg.softBlue,
  },
  menuItemText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 16,
    color: svg.titleInk,
    writingDirection: "rtl",
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.border,
  },

  // ── Search + Filter Chips ─────────────────────────────────
  controlsWrap: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  searchWrap: {
    height: 54,
    borderRadius: 12,
    backgroundColor: svg.softBlue,
    borderWidth: 1,
    borderColor: svg.searchBorder,
    paddingHorizontal: 14,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
    ...subtleShadow,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: svg.titleInk,
    textAlign: "right",
    writingDirection: "rtl",
    textAlignVertical: "center",
  },

  filterScrollContent: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  filterChip: {
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 6,
    backgroundColor: svg.softBlue,
    borderWidth: 1,
    borderColor: svg.chipBorder,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    ...subtleShadow,
  },
  filterText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    lineHeight: 16,
    color: svg.chipText,
  },
  filterTextActive: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },

  // ── Material Cards List ───────────────────────────────────
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 100,
    gap: 10,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: svg.cardBorder,
    padding: 20,
    gap: 14,
    ...cardShadow,
  },

  cardHeaderGroup: {
    gap: 8,
  },
  cardHeadRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 22,
    color: svg.titleInk,
    writingDirection: "rtl",
  },
  kindPill: {
    height: 24,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: svg.softBlue,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  kindPillText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 15,
    color: svg.headerInk,
  },
  supplierRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  supplierText: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 17,
    color: svg.supplierInk,
    writingDirection: "rtl",
  },

  // ── Grouped #DBEAFE Color Variants Box ────────────────────
  variantsBox: {
    backgroundColor: svg.softBlue,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: svg.variantsBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  variantItem: {
    gap: 6,
  },
  variantItemDivider: {
    paddingTop: 2,
  },
  variantMainRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  variantRightGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  variantThumb: {
    width: 34,
    height: 34,
    flexShrink: 0,
    borderRadius: 6,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: svg.variantsBorder,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  variantThumbImg: {
    width: 32,
    height: 32,
    borderRadius: 5,
  },
  variantNameCol: {
    flex: 1,
    minWidth: 0,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  variantColor: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 18,
    color: svg.titleInk,
    writingDirection: "rtl",
  },
  variantColorLegacy: {
    flex: 1,
    minWidth: 0,
  },
  variantMetaText: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 15,
    color: svg.rollText,
    writingDirection: "rtl",
  },
  reservedLinkText: {
    fontFamily: fonts.medium,
    fontSize: 11.5,
    lineHeight: 15,
    color: svg.adjustText,
  },

  // Left side: optional qty/price + white "تسوية" button
  variantLeftGroup: {
    flexDirection: rtl.row,
    alignItems: "center",
    flexShrink: 0,
    gap: 8,
  },
  variantQtyCol: {
    alignItems: rtl.alignEnd,
    gap: 1,
  },
  variantQtyText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 16,
    color: svg.titleInk,
  },
  variantPriceText: {
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 14,
    color: svg.rollText,
  },
  adjustBtn: {
    height: 25,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: svg.adjustBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  adjustBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 15,
    color: svg.adjustText,
  },

  // White roll/weight/meter chips inside #DBEAFE box
  rollsChipsRow: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  rollChip: {
    minHeight: 25,
    backgroundColor: "#FFFFFF",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    justifyContent: "center",
  },
  rollChipText: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 15,
    color: svg.rollText,
    writingDirection: "rtl",
  },

  // ── Card Footer (kept subtle to match SVG palette) ────────
  cardFooter: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerRightGroup: {
    flexShrink: 1,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  historyPillBtn: {
    flexShrink: 1,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: svg.softBlue,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
  },
  historyPillText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 15,
    color: svg.adjustText,
  },
  deleteIconBtn: {
    width: 28,
    height: 28,
    flexShrink: 0,
    borderRadius: 8,
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: colors.cloth.deleteBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  editLinkBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 4,
    paddingVertical: 4,
    flexShrink: 0,
  },
  editLinkText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    lineHeight: 16,
    color: svg.adjustText,
  },

  empty: {
    fontFamily: fonts.regular,
    fontSize: 13.5,
    lineHeight: 18,
    color: svg.chipText,
    textAlign: "center",
    marginTop: 40,
    writingDirection: "rtl",
  },
});
