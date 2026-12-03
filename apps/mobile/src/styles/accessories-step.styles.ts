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
 * Accessories step panel (الإكسسوارات), measured from the Figma export.
 * rtl.row puts the FIRST child on the right in every row below.
 */
export const styles = StyleSheet.create({
  // ── List header: title (right) + add button (left) ────────
  headerRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  sectionTitle: {
    flexShrink: 1,
    fontFamily: fonts.medium,
    fontSize: 9,
    color: colors.textPrimary,
    textAlign: "right",
  },
  addBtn: {
    flexShrink: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    height: 30,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
  },
  addBtnText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.primary,
  },

  // ── One accessory card ────────────────────────────────────
  card: {
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  cardInfo: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
  },
  cardName: {
    ...typography.cardTitle,
    fontSize: 11,
    color: colors.textPrimary,
    textAlign: "right",
  },
  qtyLabel: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textSecondary,
    textAlign: "right",
  },
  qtyValue: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.primary,
  },

  // ── Color rows ────────────────────────────────────────────
  colorsList: {
    gap: 6,
  },
  colorRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.softSurface,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.md,
  },
  // Per-color photo slot (falls back to the dot)
  swatch: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: radius.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  swatchImg: {
    width: "100%",
    height: "100%",
  },
  cameraBadge: {
    position: "absolute",
    bottom: 2,
    left: 2,
    width: 14,
    height: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  swatchBusy: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.cloth.backdrop,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.placeholder,
  },
  colorInfo: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 1,
  },
  colorName: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.textPrimary,
    textAlign: "right",
  },
  colorSub: {
    ...typography.caption,
    fontSize: 9,
    color: colors.textSecondary,
    textAlign: "right",
  },
  qtyPill: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.status.inProgress.bg,
  },
  qtyPillText: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    color: colors.warmPillText,
  },
  note: {
    ...typography.caption,
    fontSize: 10,
    lineHeight: 17,
    color: colors.textSecondary,
    textAlign: "right",
  },

  // ── Card footer: edit (right) + delete ────────────────────
  footerWrap: {
    gap: 6,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  footer: {
    flexDirection: rtl.row,
    gap: spacing.md,
  },
  footerBtn: {
    width: "36%",
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  editBtn: {
    backgroundColor: colors.cloth.editBg,
  },
  editText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.cloth.editText,
  },
  deleteBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cloth.deleteBorder,
  },
  deleteText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.cloth.deleteText,
  },
  btnDisabled: {
    opacity: 0.5,
  },

  // ── Retry button (error state) ────────────────────────────
  retryBtn: {
    alignSelf: "center",
    minWidth: 120,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    backgroundColor: colors.cloth.editBg,
  },

  // ── Empty / error ─────────────────────────────────────────
  empty: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  errorText: {
    ...typography.caption,
    fontSize: 10,
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },
});
