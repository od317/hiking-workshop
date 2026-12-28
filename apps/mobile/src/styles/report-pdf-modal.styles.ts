import { I18nManager, StyleSheet } from "react-native";
import { fonts } from "@/styles/theme";

const ROW = I18nManager.isRTL ? ("row" as const) : ("row-reverse" as const);
const ALIGN_START = I18nManager.isRTL
  ? ("flex-start" as const)
  : ("flex-end" as const);

export const PDF_MODAL_PALETTE = {
  primary: "#1D4ED8",
  primarySoft: "#E8EFFA",
  primaryBorder: "#BFDBFE",
  surface: "#FFFFFF",
  surfaceMuted: "#F7F9FC",
  textPrimary: "#1E293B",
  textSecondary: "#475569",
  textMuted: "#64748B",
  placeholder: "#94A3B8",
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
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15, 23, 42, 0.48)",
  },
  keyboardWrap: {
    width: "100%",
    maxWidth: 420,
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
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 10,
  },

  // Header (matches Figma modal: 20px inset, 36x36 #E8EFFA close button rx=6)
  header: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: PDF_MODAL_PALETTE.border,
    backgroundColor: PDF_MODAL_PALETTE.surface,
  },
  headerTitleRow: {
    flex: 1,
    flexDirection: ROW,
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  headerIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 6,
    backgroundColor: PDF_MODAL_PALETTE.primarySoft,
    alignItems: "center",
    justifyContent: "center",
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
    paddingVertical: 16,
    gap: 14,
  },

  // Quick Presets
  presetsRow: {
    flexDirection: ROW,
    gap: 10,
  },
  presetBtn: {
    flex: 1,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: PDF_MODAL_PALETTE.surfaceMuted,
    borderWidth: 1,
    borderColor: PDF_MODAL_PALETTE.border,
  },
  presetBtnActive: {
    backgroundColor: PDF_MODAL_PALETTE.primarySoft,
    borderColor: PDF_MODAL_PALETTE.primary,
  },
  presetBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: PDF_MODAL_PALETTE.textSecondary,
  },
  presetBtnTextActive: {
    color: PDF_MODAL_PALETTE.primary,
  },

  // Section Cards
  groupCard: {
    backgroundColor: PDF_MODAL_PALETTE.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PDF_MODAL_PALETTE.border,
    padding: 14,
    gap: 10,
  },
  groupHeaderRow: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 8,
  },
  groupTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: PDF_MODAL_PALETTE.textPrimary,
    alignSelf: ALIGN_START,
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: PDF_MODAL_PALETTE.primarySoft,
  },
  countBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    color: PDF_MODAL_PALETTE.primary,
  },

  // Inputs (matches LoginScreen RTL & focus styling)
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: PDF_MODAL_PALETTE.textPrimary,
    alignSelf: ALIGN_START,
  },
  input: {
    minHeight: 44,
    backgroundColor: PDF_MODAL_PALETTE.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PDF_MODAL_PALETTE.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: PDF_MODAL_PALETTE.textPrimary,
    textAlign: "right",
    writingDirection: "rtl",
  },
  inputFocused: {
    borderColor: PDF_MODAL_PALETTE.primary,
    borderWidth: 1.5,
  },
  textarea: {
    minHeight: 68,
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
    borderTopWidth: 1,
    borderTopColor: PDF_MODAL_PALETTE.border,
    paddingTop: 10,
    gap: 10,
  },

  // Chips & Selectors
  pickerBlock: {
    gap: 8,
  },
  pickerHead: {
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "space-between",
  },
  subLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: PDF_MODAL_PALETTE.textMuted,
    alignSelf: ALIGN_START,
  },
  clearLink: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: PDF_MODAL_PALETTE.primary,
  },
  chipsWrap: {
    flexDirection: ROW,
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    flexDirection: ROW,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: PDF_MODAL_PALETTE.surface,
    borderWidth: 1,
    borderColor: PDF_MODAL_PALETTE.borderStrong,
  },
  chipActive: {
    backgroundColor: PDF_MODAL_PALETTE.primary,
    borderColor: PDF_MODAL_PALETTE.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: PDF_MODAL_PALETTE.textSecondary,
  },
  chipTextActive: {
    fontFamily: fonts.bold,
    color: PDF_MODAL_PALETTE.white,
  },

  // Page Layout Segments
  layoutRow: {
    flexDirection: ROW,
    gap: 10,
  },
  layoutCol: {
    flex: 1,
    gap: 6,
  },
  segRow: {
    flexDirection: ROW,
    backgroundColor: PDF_MODAL_PALETTE.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PDF_MODAL_PALETTE.borderStrong,
    padding: 3,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 7,
    alignItems: "center",
  },
  segBtnActive: {
    backgroundColor: PDF_MODAL_PALETTE.primary,
  },
  segText: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: PDF_MODAL_PALETTE.textSecondary,
  },
  segTextActive: {
    fontFamily: fonts.bold,
    color: PDF_MODAL_PALETTE.white,
  },

  // Footer CTA (matches LoginScreen primary button)
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: PDF_MODAL_PALETTE.border,
    backgroundColor: PDF_MODAL_PALETTE.surface,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: PDF_MODAL_PALETTE.primary,
    flexDirection: ROW,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: PDF_MODAL_PALETTE.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 7,
    elevation: 4,
  },
  primaryBtnPressed: {
    opacity: 0.9,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: PDF_MODAL_PALETTE.white,
  },
  btnDisabled: {
    opacity: 0.55,
    elevation: 0,
    shadowOpacity: 0,
  },
});
