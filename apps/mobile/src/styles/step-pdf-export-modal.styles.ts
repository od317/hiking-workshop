import { StyleSheet } from "react-native";

import { colors, fonts, rtl } from "@/styles/theme";

const figma = {
  ink: "#1E293B",
  sectionTitle: "#334155",
  label: "#475569",
  subtitle: "#64748B",
  divider: "#F1F5F9",
  togglesBg: "#F8FAFC",
  softFill: "rgba(234, 242, 249, 0.77)",
  activeBg: "#DBEAFE",
  activeBorder: "#2563EB",
  activeText: "#1E40AF",
  primaryBtn: "#1D4ED8",
  switchTrackOn: "#BFDBFE",
  switchTrackOff: "#CBD5E1",
  switchThumbOn: "#2563EB",
  switchThumbOff: "#F8FAFC",
};

export const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 28,
  },
  sheet: {
    maxHeight: "88%",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    overflow: "hidden",
    boxShadow: "0px 20px 25px -5px rgba(0, 0, 0, 0.14)",
  },

  // ── Header ────────────────────────────────────────────────
  header: {
    flexDirection: rtl.row,
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: figma.divider,
    backgroundColor: "#FFFFFF",
  },
  headerRight: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 10,
  },
  accentBar: {
    width: 4,
    height: 24,
    borderRadius: 2,
    backgroundColor: figma.activeBorder,
    flexShrink: 0,
  },
  title: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: figma.ink,
    writingDirection: "rtl",
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: figma.subtitle,
    writingDirection: "rtl",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: figma.divider,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },

  // ── States ────────────────────────────────────────────────
  loader: {
    marginVertical: 40,
  },
  errorWrap: {
    padding: 24,
    alignItems: "center",
    gap: 12,
  },

  // ── Scroll Content ────────────────────────────────────────
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 20,
    gap: 18,
  },
  section: {
    gap: 10,
  },
  sectionHead: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: figma.sectionTitle,
    writingDirection: "rtl",
  },
  toggleAllText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: figma.activeBorder,
  },

  // ── Filter Chips ──────────────────────────────────────────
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

  // ── Toggles Card ──────────────────────────────────────────
  togglesCard: {
    backgroundColor: figma.togglesBg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: figma.divider,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  toggleRow: {
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
  },
  toggleRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: figma.divider,
  },
  toggleLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: figma.sectionTitle,
    writingDirection: "rtl",
  },
  warnText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.dangerText,
    textAlign: "center",
  },

  // ── Footer ────────────────────────────────────────────────
  footer: {
    flexDirection: rtl.row,
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: figma.divider,
    backgroundColor: "#FFFFFF",
  },
  exportBtn: {
    flex: 1,
    height: 44,
    borderRadius: 6,
    backgroundColor: figma.primaryBtn,
    flexDirection: rtl.row,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  exportBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  cancelBtn: {
    minWidth: 96,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 6,
    backgroundColor: figma.divider,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: figma.label,
  },
});

export const pdfModalPalette = figma;
