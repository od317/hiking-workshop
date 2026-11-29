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
  // Summary row
  summaryCard: {
    backgroundColor: ui.surface,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: ui.line,
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  summaryText: { fontSize: 12, color: ui.sub },
  summaryValue: { fontWeight: "800", color: ui.text },
  summaryDone: { fontSize: 12, color: colors.primary },
  summaryDoneValue: { fontWeight: "800", color: colors.primary },

  // One line (color + size)
  card: {
    backgroundColor: ui.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: ui.line,
    gap: 10,
  },
  cardHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: "700", color: ui.text },
  subRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    marginTop: 3,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: ui.line,
  },
  sub: { fontSize: 12, color: ui.sub },
  headerActions: { flexDirection: rtl.row, alignItems: "center", gap: 8 },
  progressPill: {
    backgroundColor: ui.tint,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  progressPillDone: { backgroundColor: colors.status.completed.bg },
  progressText: { fontSize: 11, fontWeight: "700", color: colors.primary },
  progressTextDone: { color: colors.status.completed.text },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  plusBtnActive: { backgroundColor: ui.sub },

  // Form
  formBox: {
    backgroundColor: ui.tint,
    borderRadius: 12,
    padding: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: ui.line,
  },
  field: { gap: 4 },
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
  timeRow: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: ui.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ui.line,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  timeLabelRow: { flexDirection: rtl.row, alignItems: "center", gap: 6 },
  timeLabel: { fontSize: 12, color: ui.sub },
  timeValue: { fontSize: 12, fontWeight: "700", color: ui.text },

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
