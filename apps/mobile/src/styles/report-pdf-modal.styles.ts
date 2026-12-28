import { I18nManager, StyleSheet } from "react-native";
import { fonts } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

export const PDF_MODAL_PALETTE = {
  primary: "#1D4ED8",
  primarySoft: "#E8EFFA",
  primaryBorder: "#2563EB",
  chipBg: "rgba(234, 242, 249, 0.77)",
  chipActiveBg: "#DBEAFE",
  chipActiveBorder: "#2563EB",
  chipActiveText: "#1E40AF",
  inputBg: "rgba(234, 242, 249, 0.77)",
  inputBorder: "rgba(52, 125, 181, 0.11)",
  surface: "#FFFFFF",
  surfaceMuted: "#F8FAFC",
  textPrimary: "#1E293B",
  textSecondary: "#475569",
  textMuted: "#64748B",
  placeholder: "#64748B",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  switchOff: "#CBD5E1",
  white: "#FFFFFF",
};

export const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
  },
  keyboardWrap: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "90%",
    alignItems: "center",
    justifyContent: "center",
  },
  sheet: {
    width: "100%",
    maxHeight: "100%",
    backgroundColor: PDF_MODAL_PALETTE.surface,
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 12,
  },

  // Header: 20px inset, clean title on right, 36x36 rx=6 #E8EFFA close button on left
  header: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    backgroundColor: PDF_MODAL_PALETTE.surface,
  },
  headerTitleRow: {
    flex: 1,
    flexDirection: ROW,
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  headerTitleCol: {
    flex: 1,
    alignItems: ALIGN_START,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: PDF_MODAL_PALETTE.textPrimary,
  },
  headerSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: PDF_MODAL_PALETTE.textMuted,
    marginTop: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnPressed: {
    opacity: 0.78,
  },

  // Scroll Body
  bodyScroll: {
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 18,
  },

  // Quick Presets (matches SVG selectable chip pills)
  presetsRow: {
    flexDirection: ROW,
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    height: 34,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.chipBg,
    borderWidth: 1,
    borderColor: "transparent",
  },
  presetBtnActive: {
    backgroundColor: PDF_MODAL_PALETTE.chipActiveBg,
    borderColor: PDF_MODAL_PALETTE.chipActiveBorder,
  },
  presetBtnText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: PDF_MODAL_PALETTE.textSecondary,
  },
  presetBtnTextActive: {
    fontFamily: fonts.bold,
    color: PDF_MODAL_PALETTE.chipActiveText,
  },

  // Flat Sections (no gray boxes — sits directly on white sheet like SVG)
  groupCard: {
    backgroundColor: PDF_MODAL_PALETTE.surface,
    gap: 10,
  },
  groupDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  groupHeaderRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 6,
  },
  groupTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: PDF_MODAL_PALETTE.textSecondary,
    alignSelf: ALIGN_START,
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.chipBg,
  },
  countBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: PDF_MODAL_PALETTE.chipActiveText,
  },

  // Inputs (exact SVG rect: h=46, rx=6, #EAF2F9 77%, stroke #347DB5 11%)
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: PDF_MODAL_PALETTE.textSecondary,
    alignSelf: ALIGN_START,
  },
  input: {
    minHeight: 46,
    backgroundColor: PDF_MODAL_PALETTE.inputBg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: PDF_MODAL_PALETTE.inputBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: PDF_MODAL_PALETTE.textPrimary,
    textAlign: "right",
    writingDirection: "rtl",
  },
  inputFocused: {
    borderColor: PDF_MODAL_PALETTE.primaryBorder,
    backgroundColor: PDF_MODAL_PALETTE.surface,
  },
  textarea: {
    minHeight: 72,
    textAlignVertical: "top",
  },

  // Toggles
  toggleRow: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 2,
  },
  toggleLabelWrap: {
    flex: 1,
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  toggleLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: PDF_MODAL_PALETTE.textSecondary,
    textAlign: "right",
  },
  toggleLabelBold: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: PDF_MODAL_PALETTE.textPrimary,
  },
  subControls: {
    paddingTop: 6,
    gap: 10,
  },

  // Chips (exact SVG: h=30, rx=6, #EAF2F9 77% unselected / #DBEAFE + #2563EB border + #1E40AF text selected)
  pickerBlock: {
    gap: 8,
  },
  pickerHead: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
  },
  subLabel: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: PDF_MODAL_PALETTE.textSecondary,
    alignSelf: ALIGN_START,
  },
  clearLink: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: PDF_MODAL_PALETTE.primaryBorder,
  },
  chipsWrap: {
    flexDirection: ROW,
    flexWrap: "wrap",
    gap: 6,
    rowGap: 8,
  },
  chip: {
    minHeight: 30,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.chipBg,
    borderWidth: 1,
    borderColor: "transparent",
  },
  chipActive: {
    backgroundColor: PDF_MODAL_PALETTE.chipActiveBg,
    borderColor: PDF_MODAL_PALETTE.chipActiveBorder,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: PDF_MODAL_PALETTE.textSecondary,
  },
  chipTextActive: {
    fontFamily: fonts.bold,
    color: PDF_MODAL_PALETTE.chipActiveText,
  },

  // Page Layout Segments (matches chip pills)
  layoutRow: {
    flexDirection: ROW,
    gap: 10,
  },
  layoutCol: {
    flex: 1,
    gap: 8,
  },
  segRow: {
    flexDirection: ROW,
    gap: 6,
  },
  segBtn: {
    flex: 1,
    height: 34,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.chipBg,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  segBtnActive: {
    backgroundColor: PDF_MODAL_PALETTE.chipActiveBg,
    borderColor: PDF_MODAL_PALETTE.chipActiveBorder,
  },
  segText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: PDF_MODAL_PALETTE.textSecondary,
  },
  segTextActive: {
    fontFamily: fonts.bold,
    color: PDF_MODAL_PALETTE.chipActiveText,
  },

  // Footer (matches SVG: h=47, rx=6, primary #1D4ED8 on right + #E8EFFA cancel on left, 12px gap)
  footer: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: PDF_MODAL_PALETTE.surface,
  },
  primaryBtn: {
    flex: 1,
    height: 47,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.primary,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnPressed: {
    opacity: 0.9,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: PDF_MODAL_PALETTE.white,
  },
  cancelBtn: {
    minWidth: 84,
    height: 47,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnPressed: {
    opacity: 0.82,
  },
  cancelBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: PDF_MODAL_PALETTE.textPrimary,
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
