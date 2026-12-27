import { StyleSheet } from "react-native";

import { colors, fonts, rtl } from "@/styles/theme";

const figma = {
  ink: "#1E293B",
  label: "#475569",
  softFill: "rgba(234, 242, 249, 0.77)",
  softBtn: "#E8EFFA",
  inputBorder: "rgba(52, 125, 181, 0.11)",
  activeBg: "#DBEAFE",
  activeBorder: "#2563EB",
  activeText: "#1E40AF",
  primaryBtn: "#1D4ED8",
  sendBackGreen: "#019939",
};

export const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 20,
    gap: 18,
    overflow: "hidden",
    boxShadow: "0px -10px 40px rgba(0, 0, 0, 0.18)",
  },

  // ── Header ────────────────────────────────────────────────
  header: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: figma.ink,
    writingDirection: "rtl",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: figma.softBtn,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  // ── Body ──────────────────────────────────────────────────
  scroll: {
    maxHeight: 460,
  },
  body: {
    gap: 16,
    paddingBottom: 2,
  },
  field: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: figma.label,
    writingDirection: "rtl",
  },

  // ── Chips ─────────────────────────────────────────────────
  chipWrap: {
    flexDirection: rtl.row,
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    minHeight: 30,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: figma.softFill,
    borderWidth: 1,
    borderColor: "transparent",
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
  },
  chipActive: {
    backgroundColor: figma.activeBg,
    borderColor: figma.activeBorder,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: figma.label,
  },
  chipTextActive: {
    fontFamily: fonts.bold,
    color: figma.activeText,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.14)",
  },

  // ── Inputs ────────────────────────────────────────────────
  input: {
    height: 46,
    borderRadius: 6,
    backgroundColor: figma.softFill,
    borderWidth: 1,
    borderColor: figma.inputBorder,
    paddingHorizontal: 12,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: figma.ink,
    textAlign: "center",
  },
  textarea: {
    minHeight: 46,
    maxHeight: 110,
    borderRadius: 6,
    backgroundColor: figma.softFill,
    borderWidth: 1,
    borderColor: figma.inputBorder,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: figma.ink,
    textAlignVertical: "top",
    writingDirection: "rtl",
  },
  errorHint: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.dangerText,
    writingDirection: "rtl",
  },

  // ── Footer ────────────────────────────────────────────────
  footer: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 12,
    marginTop: 2,
  },
  submitBtn: {
    flex: 1,
    height: 47,
    borderRadius: 6,
    backgroundColor: figma.primaryBtn,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  submitBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: "#FFFFFF",
  },
  cancelBtn: {
    minWidth: 82,
    height: 47,
    paddingHorizontal: 18,
    borderRadius: 6,
    backgroundColor: figma.softBtn,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: figma.ink,
  },

  // ── Inline Trigger Button (Legacy) ────────────────────────
  inlineTriggerBtn: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: figma.sendBackGreen,
  },
  inlineTriggerText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.onPrimary,
  },
});

export const sendBackPalette = figma;
