import { I18nManager, StyleSheet } from "react-native";
import { fonts } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

export const EMP_MODAL_PALETTE = {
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
  textPrimary: "#1E293B",
  textSecondary: "#475569",
  textMuted: "#64748B",
  placeholder: "#64748B",
  switchOff: "#CBD5E1",
  danger: "#DC2626",
  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA",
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
    backgroundColor: EMP_MODAL_PALETTE.surface,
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
    backgroundColor: EMP_MODAL_PALETTE.surface,
  },
  headerTitle: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: EMP_MODAL_PALETTE.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: EMP_MODAL_PALETTE.primarySoft,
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
    gap: 16,
  },

  // Inputs (exact SVG rect: h=46, rx=6, #EAF2F9 77%, stroke #347DB5 11%)
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: EMP_MODAL_PALETTE.textSecondary,
    alignSelf: ALIGN_START,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: EMP_MODAL_PALETTE.textMuted,
    alignSelf: ALIGN_START,
  },
  inputBox: {
    minHeight: 46,
    flexDirection: ROW,
    alignItems: "center",
    gap: 10,
    backgroundColor: EMP_MODAL_PALETTE.inputBg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: EMP_MODAL_PALETTE.inputBorder,
    paddingHorizontal: 14,
  },
  inputBoxFocused: {
    borderColor: EMP_MODAL_PALETTE.primaryBorder,
    backgroundColor: EMP_MODAL_PALETTE.surface,
  },
  input: {
    flex: 1,
    height: 44,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: EMP_MODAL_PALETTE.textPrimary,
    textAlign: "right",
    writingDirection: "rtl",
    paddingVertical: 0,
  },

  // Role Selectable Pills (matches SVG chips: rx=6, #EAF2F9 unselected / #DBEAFE + #2563EB selected)
  segRow: {
    flexDirection: ROW,
    gap: 8,
  },
  segBtn: {
    flex: 1,
    height: 38,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 6,
    backgroundColor: EMP_MODAL_PALETTE.chipBg,
    borderWidth: 1,
    borderColor: "transparent",
  },
  segBtnActive: {
    backgroundColor: EMP_MODAL_PALETTE.chipActiveBg,
    borderColor: EMP_MODAL_PALETTE.chipActiveBorder,
  },
  segText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: EMP_MODAL_PALETTE.textSecondary,
  },
  segTextActive: {
    fontFamily: fonts.bold,
    color: EMP_MODAL_PALETTE.chipActiveText,
  },

  // Active Status Row
  toggleCard: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: EMP_MODAL_PALETTE.inputBg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: EMP_MODAL_PALETTE.inputBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toggleTextCol: {
    flex: 1,
    alignItems: ALIGN_START,
    gap: 2,
  },
  toggleTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: EMP_MODAL_PALETTE.textPrimary,
  },
  toggleSub: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: EMP_MODAL_PALETTE.textMuted,
  },

  // Error Banner
  errorBanner: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
    backgroundColor: EMP_MODAL_PALETTE.dangerBg,
    borderWidth: 1,
    borderColor: EMP_MODAL_PALETTE.dangerBorder,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: EMP_MODAL_PALETTE.danger,
    textAlign: "right",
  },

  // Footer (exact SVG: h=47, rx=6, #1D4ED8 primary + #E8EFFA cancel, 12px gap)
  footer: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: EMP_MODAL_PALETTE.surface,
  },
  primaryBtn: {
    flex: 1,
    height: 47,
    borderRadius: 6,
    backgroundColor: EMP_MODAL_PALETTE.primary,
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
    color: EMP_MODAL_PALETTE.white,
  },
  cancelBtn: {
    minWidth: 84,
    height: 47,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: EMP_MODAL_PALETTE.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnPressed: {
    opacity: 0.82,
  },
  cancelBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: EMP_MODAL_PALETTE.textPrimary,
  },
  disabled: {
    opacity: 0.55,
  },
});
