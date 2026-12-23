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
    fontSize: 12,
    color: colors.textPrimary,
    textAlign: "auto",
    writingDirection: "rtl",
  },
  addBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.cloth.addBg,
    borderWidth: 1,
    borderColor: colors.cloth.cardBorder,
  },
  statusBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 4,
    marginTop: 6,
    marginBottom: 8,
  },
  reserveInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
    flexWrap: "wrap",
  },
  reserveText: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  reserveSubText: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.textMuted,
  },
  cutStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  cutStatusDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  cutStatusText: {
    fontFamily: fonts.bold,
    fontSize: 15,
  },
  perPieceSub: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 1,
  },
  addBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.cloth.addText,
  },

  empty: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.lg,
  },

  // ── Color / fabric card ───────────────────────────────────
  card: {
    width: "100%",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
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
    fontSize: 13.5,
    color: colors.cloth.indexBadgeText,
  },
  cardTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 15,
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
    fontSize: 12,
    color: colors.cloth.linkHint,
  },

  // ── Sizes table ───────────────────────────────────────────
  // ── Table ─────────────────────────────────────────────────
  table: {
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  tableRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#E6EFF8",
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  tableHead: {
    backgroundColor: "#3287ff4c",
    borderBottomWidth: 0,
    paddingVertical: 10,
  },
  cell: {
    flex: 1,
    textAlign: "center",
    fontSize: 14,
  },
  headText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: "#5C6B7A",
  },
  sizeText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  requiredText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
  },
  preparedText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  deliveredText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: "#10B981",
  },
  noSizes: {
    fontFamily: fonts.regular,
    fontSize: 14,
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
    fontSize: 14,
    color: colors.cloth.editText,
  },
  deleteBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.surface,
    alignItems: "center",
  },
  deleteBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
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
    fontSize: 14,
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
    fontSize: 12,
    color: colors.cloth.linkHint,
    textAlign: "auto",
    writingDirection: "rtl",
  },
  cardFabric: {
    marginStart: "auto",
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textMuted,
  },
  fabricNamePill: {
    backgroundColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginStart: "auto",
  },
  fabricNameText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.primary,
  },
});
