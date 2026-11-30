import { StyleSheet } from "react-native";

import { colors, fonts, radius, rtl, shadows, spacing } from "@/styles/theme";

// No raw colors here: everything comes from the theme (colors.cloth.* etc.)
export const styles = StyleSheet.create({
  panel: {
    width: "100%",
    gap: spacing.md,
  },

  // ── Section header: title + add button ────────────────────
  sectionRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textPrimary,
    textAlign: "auto",
    writingDirection: "rtl",
  },
  addBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.cloth.addBg,
    borderWidth: 1,
    borderColor: colors.cloth.cardBorder,
  },
  addBtnText: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.cloth.addText,
  },

  empty: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.lg,
  },

  // ── Color / fabric card ───────────────────────────────────
  card: {
    width: "100%",
    backgroundColor: colors.cloth.cardBg,
    borderWidth: 1,
    borderColor: colors.cloth.cardBorder,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
    ...shadows.card,
  },
  cardHead: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  indexBadge: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.cloth.indexBadgeBg,
    alignItems: "center",
    justifyContent: "center",
  },
  indexBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.cloth.indexBadgeText,
  },
  cardTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlign: "auto",
    writingDirection: "rtl",
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.cloth.swatchDefault,
  },

  // ── Photos ────────────────────────────────────────────────
  photoRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  photoThumb: {
    width: 72,
    height: 72,
    borderRadius: radius.sm,
    backgroundColor: colors.cloth.photoBg,
  },
  photoAdd: {
    width: 72,
    height: 72,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.cloth.photoAddBorder,
    backgroundColor: colors.cloth.linkBg,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  photoAddText: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.cloth.linkHint,
  },

  // ── Sizes table ───────────────────────────────────────────
  table: {
    borderRadius: radius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.cloth.cardBorder,
  },
  tableRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.cloth.tableRowBg,
    borderTopWidth: 1,
    borderTopColor: colors.cloth.divider,
  },
  tableHead: {
    backgroundColor: colors.cloth.tableHeadBg,
    borderTopWidth: 0,
  },
  cell: {
    flex: 1,
    textAlign: "center",
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.cloth.tableText,
  },
  cellStatus: {
    flex: 1.3,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  headText: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    color: colors.cloth.tableHeadText,
  },
  sizeText: {
    fontFamily: fonts.bold,
    color: colors.cloth.tableText,
  },
  preparedText: {
    fontFamily: fonts.bold,
    color: colors.cloth.tablePrepared,
  },
  statusComplete: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.cloth.complete,
  },
  statusPending: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.cloth.pending,
  },
  noSizes: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.md,
    backgroundColor: colors.cloth.tableRowBg,
  },

  // ── Actions ───────────────────────────────────────────────
  cardDivider: {
    height: 1,
    backgroundColor: colors.cloth.divider,
  },
  actions: {
    flexDirection: rtl.row,
    gap: spacing.sm,
  },
  editBtn: {
    flex: 2,
    paddingVertical: 11,
    borderRadius: radius.sm,
    backgroundColor: colors.cloth.editBg,
    alignItems: "center",
  },
  editBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.cloth.editText,
  },
  deleteBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.cloth.deleteBorder,
    alignItems: "center",
  },
  deleteBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.cloth.deleteText,
  },
  disabled: { opacity: 0.5 },

  // ── Accessory link box (next to the photos) ───────────────
  mediaRow: {
    flexDirection: rtl.row,
    alignItems: "stretch",
    gap: spacing.sm,
  },
  linkBox: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    gap: 6,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.cloth.linkBg,
    borderWidth: 1,
    borderColor: colors.cloth.cardBorder,
  },
  linkField: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.cloth.cardBg,
    borderWidth: 1,
    borderColor: colors.cloth.cardBorder,
  },
  linkLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 11.5,
    color: colors.cloth.linkText,
    textAlign: "auto",
    writingDirection: "rtl",
  },
  linkLabelEmpty: {
    color: colors.cloth.linkHint,
  },
  radio: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.cloth.radioBorder,
  },
  linkHint: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.cloth.linkHint,
    textAlign: "auto",
    writingDirection: "rtl",
  },
  cardFabric: {
    marginStart: "auto",
    fontFamily: fonts.regular,
    fontSize: 10.5,
    color: colors.textMuted,
  },
  fabricNamePill: {
    backgroundColor: "#F1F5F9", // Light gray/blue
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginStart: "auto", // Pushes it to the opposite end of the row
  },
  fabricNameText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#475569",
  },
});
