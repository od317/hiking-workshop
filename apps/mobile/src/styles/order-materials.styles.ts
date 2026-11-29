import { StyleSheet } from "react-native";

import { colors, rtl } from "@/styles/theme";

const ui = {
  surface: "#ffffff",
  soft: "#f7fafc",
  tint: "#e9f1f7",
  line: "#dbe5ee",
  text: "#1f2937",
  sub: "#6b7280",
  dashed: "#9ca3af",
};

export const styles = StyleSheet.create({
  wrap: { gap: 12 },

  headerRow: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: ui.text },
  addBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    backgroundColor: ui.tint,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addBtnText: { fontSize: 12, fontWeight: "700", color: colors.primary },

  formCard: {
    backgroundColor: ui.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: ui.line,
    gap: 10,
  },
  row: { flexDirection: rtl.row, gap: 8 },
  rowBetween: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  switchLabel: { fontSize: 13, color: ui.text },

  segment: {
    flexDirection: rtl.row,
    backgroundColor: ui.soft,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: ui.line,
  },
  segmentItem: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: "center",
  },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { fontSize: 13, fontWeight: "600", color: ui.text },
  segmentTextActive: { color: "#fff" },

  chipWrap: { flexDirection: rtl.row, flexWrap: "wrap", gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: ui.line,
    backgroundColor: ui.soft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipSel: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, color: ui.text },
  chipTextSel: { color: "#fff", fontWeight: "600" },

  input: {
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: ui.surface,
    color: ui.text,
  },

  photoRow: { flexDirection: rtl.row, alignItems: "center", gap: 10 },
  photoBtn: {
    flex: 1,
    flexDirection: rtl.row,
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: ui.dashed,
    borderRadius: 10,
    paddingVertical: 12,
  },
  photoBtnText: { color: ui.text, fontWeight: "600", fontSize: 13 },
  preview: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: ui.line,
  },
  previewRemove: {
    position: "absolute",
    top: -6,
    right: -6,
    backgroundColor: colors.step.blocked.dot,
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },

  submit: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  submitText: { color: "#fff", fontWeight: "700" },

  itemCard: {
    backgroundColor: ui.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: ui.line,
    gap: 10,
  },
  itemTop: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  itemTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: ui.text },
  qtyPill: {
    backgroundColor: ui.tint,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  qtyPillText: { fontSize: 12, fontWeight: "700", color: colors.primary },
  specBox: {
    backgroundColor: ui.soft,
    borderRadius: 10,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: ui.line,
  },
  specLabel: { fontSize: 12, fontWeight: "700", color: ui.text },
  specText: { fontSize: 13, color: ui.sub },

  empty: { textAlign: "center", color: colors.textMuted, paddingVertical: 8 },
});
