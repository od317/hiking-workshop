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
  wrap: { gap: 12 },

  // Summary
  summaryCard: {
    backgroundColor: ui.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: ui.line,
    gap: 12,
  },
  summaryTop: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  summaryTitleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
    flexShrink: 1,
  },
  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: ui.tintStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: { fontSize: 14, fontWeight: "700", color: ui.text },
  summarySub: { fontSize: 12, color: ui.sub, marginTop: 2 },
  percentPill: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: ui.soft,
  },
  percentText: { fontSize: 15, fontWeight: "800", color: colors.primary },
  percentLabel: { fontSize: 11, fontWeight: "600", color: ui.sub },

  statsRow: { flexDirection: rtl.row, gap: 8 },
  statBox: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    gap: 2,
    backgroundColor: ui.tint,
    borderWidth: 1,
    borderColor: ui.line,
  },
  statBoxCut: { backgroundColor: ui.soft, borderColor: colors.primary },
  statLabel: { fontSize: 11, color: ui.sub },
  statLabelCut: { fontSize: 11, color: "#b45309", fontWeight: "600" },
  statValue: { fontSize: 15, fontWeight: "800", color: ui.text },
  statValueCut: { fontSize: 15, fontWeight: "800", color: colors.primary },
  holdNote: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.step.blocked.pillText,
    textAlign: "center",
  },

  // One line (color + size)
  lineCard: {
    backgroundColor: ui.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: ui.line,
    gap: 10,
  },
  lineHeader: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  lineTitle: { fontSize: 14, fontWeight: "700", color: ui.text },
  lineSubRow: {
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
  lineSub: { fontSize: 12, color: ui.sub },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  plusBtnActive: { backgroundColor: ui.sub },
  lineDivider: { height: 1, backgroundColor: ui.tintStrong },

  lineStats: {
    flexDirection: rtl.row,
    backgroundColor: ui.tint,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ui.line,
    paddingVertical: 10,
  },
  lineStatCell: { flex: 1, alignItems: "center", gap: 2 },
  lineStatDivider: { width: 1, backgroundColor: ui.line },
  lineStatLabel: { fontSize: 11, color: ui.sub },
  lineStatValue: { fontSize: 14, fontWeight: "800", color: ui.text },
  lineStatValueCut: { fontSize: 14, fontWeight: "800", color: colors.primary },

  metaRow: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  meta: { fontSize: 12, color: ui.sub },
  metaHold: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.step.blocked.pillText,
  },
  holdLink: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: colors.step.blocked.pillBg,
  },
  holdLinkText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.step.blocked.pillText,
  },

  // Inline forms
  row: { flexDirection: rtl.row, gap: 8, alignItems: "center" },
  input: {
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: ui.surface,
    color: ui.text,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
    justifyContent: "center",
  },
  dangerBtn: {
    backgroundColor: colors.step.blocked.dot,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 13 },

  // Open holds
  sectionTitle: { fontSize: 15, fontWeight: "700", color: ui.text },
  holdCard: {
    backgroundColor: ui.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.step.blocked.dot,
    gap: 8,
  },
  holdTop: {
    flexDirection: rtl.row,
    justifyContent: "space-between",
    alignItems: "center",
  },
  holdTitle: { fontSize: 14, fontWeight: "700", color: ui.text },
  resolveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
  },

  empty: {
    textAlign: "center",
    color: colors.textMuted,
    paddingVertical: 12,
  },
  errorText: { color: colors.step.blocked.pillText, textAlign: "center" },
});
