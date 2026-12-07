import { StyleSheet } from "react-native";
import { colors, fonts, radius, rtl, shadows, spacing } from "./theme";

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loader: {
    marginTop: 48,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: 112,
    gap: spacing.lg,
  },

  // White elevated card (rx=12, subtle #D8D0C8 border)
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.6)",
    padding: spacing.xl,
    gap: spacing.md,
    ...shadows.card,
  },

  // Section header with blue vertical pill indicator
  sectionHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  sectionTitleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.sm,
  },
  sectionAccentBar: {
    width: 6,
    height: 20,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
  },
  countPill: {
    backgroundColor: "#C7E1F9",
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  countPillText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: "#334155",
  },

  // Inputs & Dropdowns (#DBEAFE fill, rgba(52,125,181,0.22) stroke)
  fieldBlock: {
    gap: spacing.sm,
  },
  fieldLabel: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.textPrimary,
    textAlign: "right",
  },
  input: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 46,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlign: "right",
  },
  compactInput: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 42,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlign: "right",
  },
  textarea: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 86,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.textPrimary,
    textAlign: "right",
    textAlignVertical: "top",
  },
  selectBtn: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 46,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectText: {
    fontFamily: fonts.medium,
    fontSize: 13.5,
    color: colors.textPrimary,
  },

  // Per-Color Card Header
  colorCardHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(216, 208, 200, 0.5)",
  },
  colorCardTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
  },
  trashBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: "#FFD7D7",
    alignItems: "center",
    justifyContent: "center",
  },

  // Dashed Photo Upload Box (h=82, rx=8)
  photoBox: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    padding: spacing.md,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
  },
  photoThumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.6)",
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  photoThumbImg: {
    width: "100%",
    height: "100%",
  },
  photoMetaCol: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  photoTitle: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.textPrimary,
    textAlign: "right",
  },
  photoSub: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
    textAlign: "right",
  },
  photoActionBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(52, 125, 181, 0.12)",
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 38,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  photoActionText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.textPrimary,
  },

  // Two-column numeric row (Quantity + Price)
  twoColRow: {
    flexDirection: rtl.row,
    gap: spacing.md,
  },
  col: {
    flex: 1,
    gap: spacing.sm,
  },

  // Full-width "+ إضافة لون آخر" button
  addColorBtn: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    borderRadius: radius.sm,
    height: 50,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  addColorBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },

  // Sticky Bottom Bar (#EAF2F9 0.77 + white cancel + blue save)
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(234, 242, 249, 0.94)",
    borderTopWidth: 1,
    borderTopColor: colors.rowStroke,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
  },
  saveBtn: {
    flex: 1,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.onPrimary,
  },
  cancelBtn: {
    width: 84,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.rowStroke,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textSecondary,
  },

  // Dropdown Picker Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(42, 36, 32, 0.45)",
    justifyContent: "center",
    padding: spacing.xl,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    textAlign: "right",
    marginBottom: spacing.xs,
  },
  modalOption: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalOptionActive: {
    backgroundColor: colors.rowFill,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  modalOptionText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.textPrimary,
  },
  modalOptionTextActive: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
});
