import { Platform, StyleSheet } from "react-native";

import { colors, fonts, rtl } from "@/styles/theme";

const cardShadow = Platform.select({
  ios: {
    shadowColor: "#3A302A",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
  },
  default: { elevation: 2 },
});

const ui = {
  page: "#F7F9FC",
  surface: "#FFFFFF",
  softBlue: "#DBEAFE",
  tint: "#EFF6FF",
  tintStrong: "#DBEAFE",
  line: "#E3E8EF",
  inputLine: "#347db538",
  text: "#334155",
  title: "#3A302A",
  sub: "#605850",
};

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.page },
  content: { padding: 16, gap: 16, paddingBottom: 24 },

  // Cards
  card: {
    backgroundColor: ui.surface,
    borderRadius: 12,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.6)",
    ...cardShadow,
  },
  sectionHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  sectionTitleRow: { flexDirection: rtl.row, alignItems: "center", gap: 8 },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    lineHeight: 16,
    color: ui.text,
    writingDirection: "rtl",
  },
  countText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 14,
    color: ui.sub,
  },
  desc: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 14,
    color: ui.sub,
  },
  subLabel: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 14,
    color: ui.sub,
    writingDirection: "rtl",
  },

  optionalPill: {
    backgroundColor: ui.tintStrong,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  optionalText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    lineHeight: 13,
    color: ui.sub,
  },

  // Customers
  chipWrap: { flexDirection: rtl.row, flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: "rgba(203, 213, 225, 0.7)",
    backgroundColor: ui.softBlue,
    borderRadius: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 14,
    color: ui.text,
  },
  chipTextSelected: {
    fontFamily: fonts.bold,
    color: "#fff",
  },
  inlineRow: { flexDirection: rtl.row, gap: 8, alignItems: "center" },
  input: {
    borderWidth: 1,
    borderColor: ui.inputLine,
    backgroundColor: ui.softBlue,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 42,
    color: ui.text,
    fontFamily: fonts.regular,
    fontSize: 14,
    textAlign: "right",
    writingDirection: "rtl",
  },
  smallBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  smallBtnText: {
    fontFamily: fonts.bold,
    color: "#fff",
    fontSize: 13,
  },

  // Photos
  photoGrid: { flexDirection: rtl.row, flexWrap: "wrap", gap: 10 },
  photoImg: { width: "100%", height: "100%", borderRadius: 10 },
  photoWrap: { borderRadius: 10, overflow: "hidden" },
  removeBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(233,241,247,0.95)",
    alignItems: "center",
    justifyContent: "center",
  },
  addTile: {
    backgroundColor: ui.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(52, 125, 181, 0.22)",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  addIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ui.softBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  addText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 12,
    color: ui.sub,
  },

  // Notes
  notesCard: {
    backgroundColor: ui.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(216, 208, 200, 0.6)",
    gap: 8,
    ...cardShadow,
  },
  notesInput: {
    minHeight: 130,
    textAlignVertical: "top",
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: ui.text,
    writingDirection: "rtl",
  },
  notesFooter: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  charCount: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 13,
    color: ui.sub,
  },

  // Info card
  infoCard: {
    backgroundColor: ui.tint,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(52, 125, 181, 0.22)",
    flexDirection: rtl.row,
    gap: 10,
    alignItems: "flex-start",
  },
  infoTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 15,
    color: ui.text,
  },
  infoText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: ui.sub,
    marginTop: 4,
    lineHeight: 14,
  },

  // Bottom bar
  bottomBar: {
    flexGrow: 0,
    flexShrink: 0,
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: ui.surface,
    borderTopWidth: 1,
    borderTopColor: ui.line,
  },
  cancelBtn: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  createBtn: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  createText: {
    fontFamily: fonts.bold,
    color: "#fff",
    fontSize: 14,
    lineHeight: 15,
  },
});
