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
  // ── List header: title (right) + add button (left) ────────
  headerRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.textSecondary,
    writingDirection: "rtl",
  },
  addBtn: {
    flexShrink: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 4,
    height: 30,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.addButtonbg,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.sm,
  },
  addBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.primary,
  },

  // ── One accessory card ────────────────────────────────────
  card: {
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  cardTop: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: spacing.md,
  },
  thumb: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: radius.sm,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    flexShrink: 0,
  },
  thumbImg: {
    width: "100%",
    height: "100%",
  },
  cardInfo: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 2,
    minWidth: 0,
  },
  cardName: {
    ...typography.cardTitle,
    fontSize: 15,
    color: colors.textPrimary,
    
    writingDirection: "rtl",
  },
  qtyLabel: {
    ...typography.caption,
    fontSize: 14,
    color: colors.textSecondary,
    
    writingDirection: "rtl",
  },
  qtyValue: {
    fontFamily: fonts.bold,
    fontSize: 14,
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
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.md,
  },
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
    ...StyleSheet.absoluteFill,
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
    flexShrink: 0,
  },
  colorInfo: {
    flex: 1,
    alignItems: rtl.alignStart,
    gap: 1,
    minWidth: 0,
  },
  colorName: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    
    writingDirection: "rtl",
  },
  colorSub: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textSecondary,
    
    writingDirection: "rtl",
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
    fontSize: 12.5,
    color: colors.warning.title,
  },
  note: {
    ...typography.caption,
    fontSize: 14,
    lineHeight: 17,
    color: colors.textSecondary,
    
    writingDirection: "rtl",
  },

  // ── Card footer: edit (right) + delete ────────────────────
  footerWrap: {
    gap: 6,
  },
  divider: {
    height: 1,
    backgroundColor: colors.driver,
  },
  footer: {
    flexDirection: rtl.row,
    gap: spacing.md,
  },
  footerBtn: {
    width: "36%",
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  editBtn: {
    backgroundColor: colors.cloth.editBg,
  },
  editText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.cloth.editText,
  },
  deleteBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cloth.deleteBorder,
  },
  deleteText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.cloth.deleteText,
  },
  btnDisabled: {
    opacity: 0.5,
  },

  // ── Retry / Empty / Error ─────────────────────────────────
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
  empty: {
    ...typography.caption,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  errorText: {
    ...typography.caption,
    fontSize: 14,
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },
});
