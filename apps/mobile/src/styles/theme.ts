import { I18nManager, Platform } from "react-native";

/**
 * Global design tokens. Every screen imports from here so the whole app
 * shares one look. Values were sampled from the Figma orders-list design.
 */

export const colors = {
  // surfaces
  background: "#F7F9FD",
  surface: "#FFFFFF",
  headerBackground: "#F8FAFE",
  border: "#E4EAF2",
  borderStrong: "#D3E0EE",

  // brand
  primary: "#337AB7",
  onPrimary: "#FFFFFF",

  // text
  textPrimary: "#2A3547",
  textSecondary: "#5F6C7B",
  textMuted: "#7B8794",

  // inputs / chips
  inputBackground: "#EDF4FB",
  chipBackground: "#EDF2F8",
  chipBorder: "#D5DFEA",
  iconCircle: "#EEF3FA",

  // order thumbnails (pastel tiles)
  thumbBlue: "#E8EEFD",
  thumbYellow: "#FFF6E0",
  thumbMint: "#DDF8EF",
  thumbBorder: "#E9EDF4",

  // tinted panels (order summary, etc.)
  panel: "#EEF5FB",
  panelBorder: "#DCE8F3",
  expandedBorder: "#A9C8E4",

  // production step rows (order detail)
  step: {
    done: {
      dot: "#337AB7",
      pillBg: "#E3EEF8",
      pillText: "#337AB7",
      rowBg: "#FFFFFF",
      chevron: "#7B8794",
    },
    inProgress: {
      dot: "#6FA3D0",
      pillBg: "#FDE6CC",
      pillText: "#5A3A14",
      rowBg: "#EEF5FB",
      chevron: "#337AB7",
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
    // sampled from the order summary design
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
  md: 14,
  lg: 20,
  pill: 999,
} as const;

/**
 * Cairo covers Arabic + Latin. Load these in the root layout (see setup notes).
 * Custom fonts on Android need one family per weight, so don't use fontWeight.
 * To change the app font, change it here only.
 */
export const fonts = {
  regular: "Cairo_400Regular",
  medium: "Cairo_600SemiBold",
  bold: "Cairo_700Bold",
} as const;

export const typography = {
  screenTitle: { fontFamily: fonts.bold, fontSize: 22 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 16 },
  body: { fontFamily: fonts.regular, fontSize: 15 },
  caption: { fontFamily: fonts.regular, fontSize: 12 },
  chip: { fontFamily: fonts.medium, fontSize: 14 },
  badge: { fontFamily: fonts.bold, fontSize: 13 },
} as const;

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: "#1D3557",
      shadowOpacity: 0.05,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
    },
    default: { elevation: 1 },
  }),
  fab: Platform.select({
    ios: {
      shadowColor: "#337AB7",
      shadowOpacity: 0.35,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
    },
    default: { elevation: 6 },
  }),
} as const;

/**
 * Layout helpers that give the same result whether or not the app has
 * I18nManager RTL enabled: the FIRST child of a row is always on the right.
 */
export const rtl = {
  row: (I18nManager.isRTL ? "row" : "row-reverse") as "row" | "row-reverse",
  alignStart: (I18nManager.isRTL ? "flex-start" : "flex-end") as
    "flex-start" | "flex-end",
  // physical LEFT edge, used by the floating action button
  leftEdge: (offset: number) =>
    I18nManager.isRTL ? { end: offset } : { left: offset },
};
