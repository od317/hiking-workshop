import { I18nManager, StyleSheet } from "react-native";

import { fonts, radius, spacing } from "@/styles/theme";

// Direction-agnostic: works whether the app is in RTL mode or not
const row: "row" | "row-reverse" = I18nManager.isRTL ? "row" : "row-reverse";

// Values from the Figma panel
export const palette = {
  bg: "rgba(255, 251, 235, 0.7)", // FFFBEB 70%
  border: "rgba(252, 211, 77, 0.22)", // FCD34D 22%
  divider: "rgba(252, 211, 77, 0.5)",
  amber: "#FCD34D",
  accent: "#D97706", // active tab
  dot: "#C2652A",
  textDark: "#451A03",
  textMuted: "#605850",
  white: "#FFFFFF",
  tabBorder: "#E2E8F0",
  badgeBg: "#F1F5F9",
};

export const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    backgroundColor: palette.bg,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.sm,
  },

  // ── Header (title + chevron, no icon) ─────────────────────
  header: {
    width: "100%",
    flexDirection: row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  headerTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 12,
    color: palette.textDark,
    textAlign: "auto", // was "right"
    writingDirection: "rtl",
  },
  chevron: { flexShrink: 0 },

  // ── Selected chips (with remove button) ───────────────────
  selectedWrap: {
    width: "100%",
    flexDirection: row,
    flexWrap: "wrap",
    gap: 6,
  },
  selectedChip: {
    flexDirection: row,
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.amber,
  },
  selectedChipText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: palette.textDark,
    textAlign: "right",
    writingDirection: "rtl",
  },

  // ── Tabs (material groups) ────────────────────────────────
  tabsRow: {
    width: "100%",
    flexDirection: row,
    flexWrap: "wrap",
    gap: 6,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: palette.divider,
  },
  tab: {
    flexDirection: row,
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.tabBorder,
  },
  tabActive: {
    backgroundColor: palette.accent,
    borderColor: palette.accent,
  },
  tabDisabled: { opacity: 0.55 },
  tabText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: palette.textMuted,
    writingDirection: "rtl",
  },
  tabTextActive: { color: palette.white },
  badge: {
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: radius.pill,
    backgroundColor: palette.badgeBg,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeActive: { backgroundColor: "rgba(255, 255, 255, 0.3)" },
  badgeText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: palette.textMuted,
  },
  badgeTextActive: { color: palette.white },

  // ── Options list under the active tab ─────────────────────
  optionsList: {
    width: "100%",
    gap: 6,
  },
  optionRow: {
    width: "100%",
    minHeight: 40,
    flexDirection: row,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: "transparent",
    gap: spacing.sm,
  },
  optionRowActive: {
    borderColor: palette.amber,
  },
  optionRight: {
    flex: 1,
    minWidth: 0,
    flexDirection: row,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: palette.dot,
    flexShrink: 0,
  },
  optionLabel: {
    flexShrink: 1,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: palette.textMuted,
    textAlign: "right",
    writingDirection: "rtl",
  },
  optionLabelActive: {
    fontFamily: fonts.bold,
    color: palette.textDark,
  },
  optionMeta: {
    flexShrink: 0,
    fontFamily: fonts.regular,
    fontSize: 10,
    color: palette.textMuted,
  },
});
