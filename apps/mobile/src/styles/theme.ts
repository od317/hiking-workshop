import { I18nManager, Platform } from "react-native";

// Raw palette, named after the Figma styles. Screens use colors.* only, never hex.
export const figma = {
  strokeSubtle: "rgba(52, 125, 181, 0.10)", // SUBULSTRKColor
  card: "#E9F1F7", // SUBILCARDColor
  primary: "#347DB5", // SUBULPRIMARYColor
  warnStrong: "#92400E", // WARN-Color 2
  ink: "#3A302A",
  inkDeep: "#2A2420",
  textSecondary: "#605850",
  textWarm: "#78706A",
  placeholder: "#9A9088",
  white: "#FFFFFF",
  paper: "#FDFCF7",
  surfaceTint: "#EAF2F9",
  sand: "#D2B48C",
  sandSoft: "#EAE2DA",
  stone40: "rgba(216, 208, 200, 0.40)", // D8D0C8 40%
  tableBlue: "rgba(50, 134, 255, 0.22)", // 3286FF 22%
  danger: "#C0392B",
  dangerSoft: "rgba(192, 57, 43, 0.66)", // C0392B 66%
  success: "#15B37E",
  orange: "#C2652A",
} as const;

/**
 * Global design tokens. Every screen imports from here so the whole app
 * shares one look.
 */
export const colors = {
  // surfaces
  background: "#F7F9FC",
  surface: "#FFFFFF",
  headerBackground: "#F7F9FC",
  headerBorder: "#E3E8EF",
  headerText: "#334155",
  border: "#EBF0F5",
  borderStrong: "#D3E0EE",

  // brand
  primary: "#347DB5",
  primaryTint: "rgba(52, 125, 181, 0.11)", // #347DB5 at 11% (attempt/version pill)
  onPrimary: "#FFFFFF",

  // tinted surfaces & inputs (from Figma)
  softSurface: "rgba(234, 242, 249, 0.77)", // #EAF2F9 at 77% (top order banner, subtle tiles)
  inputBackground: "#EAF2F9",
  inputBorder: "rgba(52, 125, 181, 0.10)", // #347DB5 at 10% stroke

  // destructive / remove
  remove: "#FB7185",
  dangerBg: "#FCE0E0",
  dangerText: "#B9382C",
  dangerBorder: "#DC8278",
  // text
  textPrimary: "#3A302A",
  textSecondary: "#605850",
  textMuted: "#6A625B",
  textSubtle: "#746D66",
  placeholder: "#9A9088",

  // chips / buttons
  chipBackground: "#EDF2F8",
  chipBorder: "#D5DFEA",
  iconCircle: "#EBF2F8",
  subtleBtnBg: "#F5F7F8",
  subtleBtnBorder: "#E5EAF0",
  progressTrack: "#EFEEE7",

  // order thumbnails (pastel tiles)
  thumbBlue: "#E8EEFD",
  thumbYellow: "#FFF6E0",
  thumbMint: "#DDF8EF",
  thumbBorder: "#E9EDF4",

  // tinted panels (order summary, etc.)
  panel: "#EFF5FA",
  panelBorder: "#DEEBF4",
  expandedBorder: "#A9C8E4",

  // warm accent pill ("فتح المرحلة")
  warmPillBg: "#F2ECE4",
  warmPillText: "#C2652A",

  // KPI stat boxes
  kpi: {
    total: {
      bg: "#EFF5FA",
      border: "#DEEBF4",
      label: "#69625B",
      value: "#3A302A",
    },
    done: {
      bg: "#CCF2E5",
      border: "#A3E6CF",
      label: "#15B37E",
      value: "#3A1F0D",
    },
  },

  // pending carry-over warning box
  warning: {
    bg: "#FFFDF2",
    dropdownBg: "rgba(252, 211, 77, 0.22)",
    border: "#FDE68A",
    divider: "#FDE68A",
    icon: "#B45309",
    title: "#78350F",
    itemBorder: "#F1DCCE",
    text: "#451A03",
    dot: "#D97706",
    action: "#C2652A",
  },

  // production step rows (order detail)
  step: {
    done: {
      dot: "#347DB5",
      pillBg: "#E3EEF8",
      pillText: "#347DB5",
      rowBg: "#FFFFFF",
      chevron: "#7B8794",
    },
    inProgress: {
      dot: "#6FA3D0",
      pillBg: "#FDE6CC",
      pillText: "#5A3A14",
      rowBg: "#EEF5FB",
      chevron: "#347DB5",
    },
    notStarted: {
      dot: "#D8CFC8",
      pillBg: "#EFE8E2",
      pillText: "#6B625B",
      rowBg: "#FFFFFF",
      chevron: "#7B8794",
    },
    skipped: {
      dot: "#D8CFC8",
      pillBg: "#EFE8E2",
      pillText: "#6B625B",
      rowBg: "#FFFFFF",
      chevron: "#7B8794",
    },
    blocked: {
      dot: "#D9534F",
      pillBg: "#FBE3E1",
      pillText: "#B42318",
      rowBg: "#FFFFFF",
      chevron: "#7B8794",
    },
  },

  // order status badges
  status: {
    completed: {
      bg: "#E9FBF3",
      border: "#A9EBCF",
      text: "#0B8F5E",
      dot: "#12A66E",
    },
    inProgress: {
      bg: "#FBE8D8",
      border: "#EBC5AB",
      text: "#4C2715",
      dot: "#C2652A",
    },
    stopped: {
      bg: "#EEF1F6",
      border: "#CBD3DF",
      text: "#5E6A7C",
      dot: "#9AA5B5",
    },
  },
  // Cloth step panel (القماش والألوان)
  cloth: {
    cardBg: figma.white,
    cardBorder: figma.strokeSubtle,
    divider: figma.stone40,
    indexBadgeBg: figma.sandSoft,
    indexBadgeText: figma.ink,
    swatchDefault: figma.sand,
    photoBg: figma.sandSoft,
    photoAddBorder: figma.stone40,
    linkBg: figma.card,
    linkHint: figma.placeholder,
    addBg: figma.surfaceTint,
    addText: figma.primary,
    tableHeadBg: figma.tableBlue,
    tableHeadText: figma.textSecondary,
    tableRowBg: figma.surfaceTint,
    tableText: figma.ink,
    tablePrepared: figma.primary,
    complete: figma.success,
    pending: figma.orange,
    editBg: figma.primary,
    editText: figma.white,
    deleteBorder: figma.dangerSoft,
    deleteText: figma.danger,
    backdrop: "rgba(42, 36, 32, 0.45)", // inkDeep at 45%

    radioBorder: figma.stone40,
    linkText: figma.ink,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const fonts = {
  regular: "Cairo_400Regular",
  medium: "Cairo_600SemiBold",
  bold: "Cairo_700Bold",
} as const;

export const typography = {
  screenTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.headerText,
  },
  orderNumber: { fontFamily: fonts.bold, fontSize: 17 },
  stageTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  kpiValue: { fontFamily: fonts.bold, fontSize: 18 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 16 },
  body: { fontFamily: fonts.regular, fontSize: 13.5 },
  caption: { fontFamily: fonts.regular, fontSize: 11.5 },
  smallMeta: { fontFamily: fonts.regular, fontSize: 10.5 },
  chip: { fontFamily: fonts.medium, fontSize: 13 },
  badge: { fontFamily: fonts.bold, fontSize: 11 },
} as const;

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: "#3A302A",
      shadowOpacity: 0.03,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 2 },
    },
    default: {
      elevation: 1,
      shadowColor: "#3A302A",
    },
  }),
  fab: Platform.select({
    ios: {
      shadowColor: "#347DB5",
      shadowOpacity: 0.35,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
    },
    default: { elevation: 6 },
  }),
} as const;

export const rtl = {
  row: (I18nManager.isRTL ? "row" : "row-reverse") as "row" | "row-reverse",
  alignStart: (I18nManager.isRTL ? "flex-start" : "flex-end") as
    "flex-start" | "flex-end",
  alignEnd: (I18nManager.isRTL ? "flex-end" : "flex-start") as
    "flex-start" | "flex-end",
  leftEdge: (offset: number) =>
    I18nManager.isRTL ? { end: offset } : { left: offset },
};
