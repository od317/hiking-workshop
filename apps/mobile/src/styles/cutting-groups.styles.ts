import { StyleSheet } from "react-native";

import {
  colors,
  fonts,
  radius,
  rtl,
  shadows,
  typography,
} from "@/styles/theme";

export const groupStyles = StyleSheet.create({
  colorCard: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadows.card,
  },
  colorHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  headerRight: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  headerLeft: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
  },
  colorTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.textPrimary,
    
    writingDirection: "rtl",
  },
  lastCutText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textMuted,
    
    writingDirection: "rtl",
  },
  countChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  countChipText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.primary,
  },

  sizesStack: {
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 8,
  },
  sizeCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  sizeHeader: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 8,
  },
  sizeTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.textPrimary,
    
    writingDirection: "rtl",
  },
  sizeMeta: {
    ...typography.caption,
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  sizeBody: {
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderStrong,
  },
});
