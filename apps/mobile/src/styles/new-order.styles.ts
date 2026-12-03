import { StyleSheet } from "react-native";

import { colors, rtl } from "@/styles/theme";

const ui = {
  page: "#f7f9fc",
  surface: "#ffffff",
  soft: "#fafcfe",
  tint: "#eff5fa",
  tintStrong: "#e9f1f7",
  line: "#dbe5ee",
  text: "#1f2937",
  sub: "#6b7280",
};

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.page },
  content: { padding: 16, gap: 16, paddingBottom: 24 },

  // Cards
  card: {
    backgroundColor: ui.surface,
    borderRadius: 16,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: ui.line,
  },
  sectionHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  sectionTitleRow: { flexDirection: rtl.row, alignItems: "center", gap: 8 },
  sectionTitle: { fontSize: 11, fontWeight: "800", color: ui.text },
  countText: { fontSize: 9, color: ui.sub },
  desc: { fontSize: 10, color: ui.sub },
  subLabel: { fontSize: 9, color: ui.sub },

  optionalPill: {
    backgroundColor: ui.tintStrong,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  optionalText: { fontSize: 9.5, color: ui.sub },

  // Customers
  chipWrap: { flexDirection: rtl.row, flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: ui.line,
    backgroundColor: ui.soft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontSize: 9.5, color: ui.text },
  chipTextSelected: { color: "#fff", fontWeight: "700" },
  inlineRow: { flexDirection: rtl.row, gap: 8, alignItems: "center" },
  input: {
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: ui.surface,
    color: ui.text,
    fontSize: 10,
  },
  smallBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  smallBtnText: { color: "#fff", fontWeight: "700", fontSize: 10 },

  // Photos
  photoGrid: { flexDirection: rtl.row, flexWrap: "wrap", gap: 10 },
  photoImg: { width: "100%", height: "100%", borderRadius: 16 },
  photoWrap: { borderRadius: 16, overflow: "hidden" },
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
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ui.line,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  addIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ui.tintStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  addText: { fontSize: 8, color: ui.sub },

  // Notes
  notesCard: {
    backgroundColor: ui.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: ui.line,
    gap: 8,
  },
  notesInput: {
    minHeight: 130,
    textAlignVertical: "top",
    fontSize: 10,
    color: ui.text,
  },
  notesFooter: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  charCount: { fontSize: 9, color: ui.sub },

  // Info card
  infoCard: {
    backgroundColor: ui.tintStrong,
    borderRadius: 16,
    padding: 14,
    flexDirection: rtl.row,
    gap: 10,
    alignItems: "flex-start",
  },
  infoTitle: { fontSize: 11, fontWeight: "800", color: ui.text },
  infoText: { fontSize: 10, color: ui.sub, marginTop: 4, lineHeight: 17 },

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
    borderTopColor: ui.tintStrong,
  },
  cancelBtn: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: ui.tintStrong,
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
  createText: { color: "#fff", fontSize: 11, fontWeight: "800" },
});
