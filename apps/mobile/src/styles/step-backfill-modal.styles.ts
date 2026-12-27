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
  headerTitleWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: figma.ink,
    writingDirection: "rtl",
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: figma.label,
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

  // ── Scroll Body ───────────────────────────────────────────
  scroll: {
    maxHeight: 460,
  },
  body: {
    gap: 16,
    paddingBottom: 2,
  },
  savedBanner: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: "rgba(15, 157, 88, 0.10)",
    borderWidth: 1,
    borderColor: "rgba(15, 157, 88, 0.28)",
  },
  savedBannerText: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.ok,
    writingDirection: "rtl",
  },

  // ── Fields & Inputs ───────────────────────────────────────
  field: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: figma.label,
    writingDirection: "rtl",
  },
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
    writingDirection: "rtl",
  },
  inputCentered: {
    textAlign: "center",
  },
  inlineAddRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 8,
  },
  inlineAddBtn: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: figma.primaryBtn,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineAddBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: "#FFFFFF",
  },

  // ── Chips (Color / Size / Workshop / Sub-stage) ───────────
  modeRow: {
    flexDirection: rtl.row,
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    minHeight: 34,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: figma.softFill,
    borderWidth: 1,
    borderColor: "transparent",
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  modeBtnActive: {
    backgroundColor: figma.activeBg,
    borderColor: figma.activeBorder,
  },
  modeText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: figma.label,
  },
  modeTextActive: {
    fontFamily: fonts.bold,
    color: figma.activeText,
  },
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
  addChip: {
    backgroundColor: figma.softFill,
    borderStyle: "dashed",
    borderColor: figma.activeBorder,
  },
  addChipActive: {
    backgroundColor: figma.activeBg,
    borderStyle: "solid",
    borderColor: figma.activeBorder,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: figma.label,
  },
  addChipText: {
    fontFamily: fonts.bold,
    color: figma.activeText,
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
  suggestWrap: {
    gap: 6,
    marginTop: 2,
  },
  suggestLabel: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: figma.label,
    writingDirection: "rtl",
  },
  suggestChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: figma.softFill,
  },
  suggestChipText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: figma.label,
  },

  // ── Preview View ──────────────────────────────────────────
  summaryBanner: {
    backgroundColor: figma.activeBg,
    borderWidth: 1,
    borderColor: figma.activeBorder,
    borderRadius: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  summaryBannerTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: figma.activeText,
  },
  previewRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    padding: 10,
    borderRadius: 6,
    backgroundColor: figma.softFill,
    borderWidth: 1,
    borderColor: figma.inputBorder,
  },
  previewRowTarget: {
    backgroundColor: figma.activeBg,
    borderColor: figma.activeBorder,
  },
  previewStepName: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: figma.ink,
    writingDirection: "rtl",
  },
  previewSub: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: figma.label,
    writingDirection: "rtl",
  },
  previewDelta: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: figma.activeText,
  },
  warnBox: {
    backgroundColor: colors.warning.bg,
    borderWidth: 1,
    borderColor: colors.warning.border,
    borderRadius: 6,
    padding: 10,
    gap: 4,
  },
  warnText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.warning.title,
    writingDirection: "rtl",
  },

  // ── Footer Buttons ────────────────────────────────────────
  footerCol: {
    gap: 10,
    marginTop: 2,
  },
  footerRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 12,
  },
  primaryBtn: {
    flex: 1,
    height: 47,
    borderRadius: 6,
    backgroundColor: figma.primaryBtn,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    minWidth: 82,
    height: 47,
    paddingHorizontal: 18,
    borderRadius: 6,
    backgroundColor: figma.softBtn,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: figma.ink,
  },
  saveAnotherBtn: {
    height: 44,
    borderRadius: 6,
    backgroundColor: figma.activeBg,
    borderWidth: 1,
    borderColor: figma.activeBorder,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  saveAnotherBtnText: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: figma.activeText,
  },
});

export const modalPalette = figma;
