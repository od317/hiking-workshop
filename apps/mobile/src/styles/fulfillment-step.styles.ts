import { StyleSheet } from "react-native";

import { colors, rtl } from "@/styles/theme";

const ui = {
  surface: "#ffffff",
  soft: "#fafcfe",
  tint: "#eff5fa",
  tintStrong: "#e9f1f7",
  line: "#dbe5ee",
  text: "#1f2937",
  sub: "#6b7280",
};

export const styles = StyleSheet.create({
  // Section header
  sectionRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: ui.tintStrong,
  },
  sectionText: { fontSize: 13, color: ui.sub },

  // One color
  colorCard: {
    backgroundColor: ui.tint,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ui.line,
    padding: 10,
    gap: 10,
  },
  colorHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  colorTitleRow: { flexDirection: rtl.row, alignItems: "center", gap: 6 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: ui.line,
  },
  colorTitle: { fontSize: 13, fontWeight: "700", color: ui.text },
  badge: {
    backgroundColor: ui.surface,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ui.line,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 10, fontWeight: "700", color: ui.sub },

  // Size cards
  sizeWrap: { flexDirection: rtl.row, flexWrap: "wrap", gap: 8 },
  sizeCard: {
    flexGrow: 1,
    flexBasis: "30%",
    minWidth: 96,
    backgroundColor: ui.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ui.line,
    padding: 8,
    gap: 3,
  },
  sizeCardActive: { borderColor: colors.primary, backgroundColor: ui.soft },
  sizeTitle: { fontSize: 12, fontWeight: "800", color: ui.text },
  sizeLine: { fontSize: 10, color: ui.sub },
  sizeLineStrong: { fontSize: 10, fontWeight: "700", color: ui.text },
  sizeLineDanger: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.step.blocked.pillText,
  },
  sizeLineGood: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.status.completed.text,
  },

  // Form
  formBox: {
    backgroundColor: ui.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ui.line,
    padding: 10,
    gap: 10,
  },
  formTitle: { fontSize: 13, fontWeight: "700", color: ui.text },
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
  fieldRow: { flexDirection: rtl.row, gap: 8 },
  field: { flex: 1, gap: 4 },
  label: { fontSize: 12, fontWeight: "700", color: ui.text },
  input: {
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: ui.surface,
    color: ui.text,
  },
  hint: { fontSize: 11, color: ui.sub },
  actionsRow: { flexDirection: rtl.row, gap: 8, alignItems: "center" },
  saveBtn: {
    flex: 1,
    flexDirection: rtl.row,
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
  },
  saveBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  cancelBtn: {
    backgroundColor: ui.tintStrong,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  cancelText: { color: ui.sub, fontWeight: "700", fontSize: 13 },

  empty: { textAlign: "center", color: colors.textMuted, paddingVertical: 12 },
  errorText: { color: colors.step.blocked.pillText, textAlign: "center" },
});
