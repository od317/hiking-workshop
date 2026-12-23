import { StyleSheet } from "react-native";

import { colors, rtl } from "@/styles/theme";

const ui = {
  surface: "#ffffff",
  soft: "#f7fafc",
  tint: "#eff5fa",
  tintStrong: "#e9f1f7",
  line: "#dbe5ee",
  text: "#1f2937",
  sub: "#6b7280",
};

export const styles = StyleSheet.create({
  wrap: { gap: 12 },

  headerRow: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: ui.text },

  row: { flexDirection: rtl.row, gap: 8, alignItems: "center" },
  rowBetween: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },

  input: {
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: ui.surface,
    color: ui.text,
    fontSize: 14,
  },
  inputError: {
    borderColor: colors.step.blocked.dot,
    backgroundColor: colors.step.blocked.pillBg,
  },

  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  softBtn: {
    backgroundColor: ui.tintStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  softBtnText: { color: colors.primary, fontWeight: "700", fontSize: 13 },

  // Add-color form
  formCard: {
    backgroundColor: ui.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: ui.line,
    gap: 10,
  },

  // One color
  colorCard: {
    backgroundColor: ui.tint,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  colorHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  colorName: { fontSize: 15, fontWeight: "700", color: ui.text },
  colorActions: { flexDirection: rtl.row, alignItems: "center", gap: 10 },
  colorTotalPill: {
    backgroundColor: ui.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  colorTotalText: { fontSize: 13.5, fontWeight: "700", color: colors.primary },

  // Sizes inside the color, in a white box like the design's quantity box
  sizesBox: {
    backgroundColor: ui.surface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  sizeRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  sizeLabel: {
    width: 44,
    fontSize: 14,
    fontWeight: "700",
    color: ui.text,
  },
  qtyInput: { flex: 1, backgroundColor: ui.soft },
  cutNote: {
    fontSize: 13,
    color: colors.status.completed.text,
    fontWeight: "600",
    minWidth: 60,
  },

  chipWrap: { flexDirection: rtl.row, flexWrap: "wrap", gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: ui.line,
    backgroundColor: ui.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: { fontSize: 13.5, fontWeight: "600", color: ui.text },

  // Footer: total on one side, add-color on the other
  footerRow: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  footerTotal: { fontSize: 14, color: ui.sub },
  footerTotalValue: { fontWeight: "800", color: ui.text },
  addColorLink: { flexDirection: rtl.row, alignItems: "center", gap: 4 },
  addColorText: { fontSize: 14, fontWeight: "700", color: colors.primary },

  // Save bar
  saveBtn: {
    flex: 1,
    backgroundColor: colors.status.completed.dot,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  cancelBtn: {
    borderWidth: 1,
    borderColor: ui.line,
    backgroundColor: ui.surface,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
  cancelText: { color: ui.text, fontWeight: "700", fontSize: 14 },
  errorText: { color: colors.step.blocked.pillText, fontSize: 13 },
});
