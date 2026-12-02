import { I18nManager, Platform } from "react-native";

// ── 1. Core Palette (blue2563 — single source of truth) ──────────────────
const palette = {
  // Main colors
  bg: "#F3F7FF",
  surface: "#FFFFFF",
  panel: "#E8EFFD",
  tx: "#0F1B3D",
  tx2: "#3B4A72",
  mu: "#6573A0",
  pr: "#2563EB",
  ok: "#0F9D58",
  wn: "#b55b00",
  bad: "#C81E1E",

  // Derived colors
  prt: "rgba(37, 99, 235, 0.12)", // #2563EB at 12%
  okb: "#E2F3EB",
  wnb: "#FAE5DD",
  badb: "#F8E4E4",
  badt: "#9d4a13",
  pb: "#D0D8E8",
  bd: "#ECEDEF",
  idle: "#CACDD4",
  okon: "#FFFFFF",
  homeCard: "#EFF3FB",
  // Utility
  transparent: "transparent",
  white: "#FFFFFF",
  black: "#000000",
  backdrop: "rgba(15, 27, 61, 0.45)", // --tx at 45%
} as const;

// ── 2. Global Design Tokens ──────────────────────────────────────────────
export const colors = {
  // Surfaces & containers
  background: palette.bg,
  surface: palette.surface,
  headerBackground: palette.bg,
  headerBorder: palette.pb,
  headerText: palette.tx,
  border: palette.bd,
  borderStrong: palette.pb,
  homeCard: palette.homeCard,
  // Brand & primary
  primary: palette.pr,
  primaryTint: palette.prt,
  onPrimary: palette.okon,

  // Tinted surfaces & inputs
  softSurface: palette.panel,
  inputBackground: palette.surface,
  inputBorder: palette.pb,

  // Destructive / remove
  remove: palette.bad,
  dangerBg: palette.badb,
  dangerText: palette.badt,
  dangerBorder: palette.badb,

  // Text
  textPrimary: palette.tx,
  textSecondary: palette.tx2,
  textMuted: palette.mu,
  textSubtle: palette.mu,
  placeholder: palette.idle,

  // Chips / buttons
  chipBackground: palette.panel,
  chipBorder: palette.pb,
  iconCircle: palette.panel,
  subtleBtnBg: palette.panel,
  subtleBtnBorder: palette.pb,
  progressTrack: palette.pb,

  // Order thumbnails
  thumbBlue: palette.prt,
  thumbYellow: palette.wnb,
  thumbMint: palette.okb,
  thumbBorder: palette.bd,

  // Tinted panels
  panel: palette.panel,
  panelBorder: palette.pb,
  expandedBorder: palette.pr,

  // Accent pill ("فتح المرحلة")
  warmPillBg: palette.prt,
  warmPillText: palette.pr,

  // KPI stat boxes
  kpi: {
    total: {
      bg: palette.panel,
      border: palette.pb,
      label: palette.mu,
      value: palette.tx,
    },
    done: {
      bg: palette.okb,
      border: palette.pb,
      label: palette.ok,
      value: palette.tx,
    },
  },

  // Warning box
  warning: {
    bg: palette.wnb,
    dropdownBg: palette.wnb,
    border: palette.wn,
    divider: palette.wn,
    icon: palette.wn,
    title: palette.wn,
    itemBorder: palette.pb,
    text: palette.wn,
    dot: palette.wn,
    action: palette.pr,
  },

  // Production step rows
  step: {
    done: {
      dot: palette.ok,
      pillBg: palette.okb,
      pillText: palette.ok,
      rowBg: palette.surface,
      chevron: palette.idle,
    },
    inProgress: {
      dot: palette.wn,
      pillBg: palette.wnb,
      pillText: palette.wn,
      rowBg: palette.panel,
      chevron: palette.pr,
    },
    notStarted: {
      dot: palette.idle,
      pillBg: palette.panel,
      pillText: palette.mu,
      rowBg: palette.surface,
      chevron: palette.idle,
    },
    skipped: {
      dot: palette.idle,
      pillBg: palette.panel,
      pillText: palette.mu,
      rowBg: palette.surface,
      chevron: palette.idle,
    },
    blocked: {
      dot: palette.bad,
      pillBg: palette.badb,
      pillText: palette.badt,
      rowBg: palette.surface,
      chevron: palette.idle,
    },
  },

  // Order status badges
  status: {
    completed: {
      bg: palette.okb,
      border: palette.bd,
      text: palette.ok,
      dot: palette.ok,
    },
    inProgress: {
      bg: palette.wnb,
      border: palette.bd,
      text: palette.wn,
      dot: palette.wn,
    },
    stopped: {
      bg: palette.panel,
      border: palette.bd,
      text: palette.mu,
      dot: palette.idle,
    },
  },

  // Cloth step panel (القماش والألوان)
  cloth: {
    cardBg: palette.surface,
    cardBorder: palette.bd,
    divider: palette.pb,
    indexBadgeBg: palette.panel,
    indexBadgeText: palette.tx,
    swatchDefault: palette.idle,
    photoBg: palette.panel,
    photoAddBorder: palette.idle,
    linkBg: palette.panel,
    linkHint: palette.mu,
    addBg: palette.prt,
    addText: palette.pr,
    tableHeadBg: palette.prt,
    tableHeadText: palette.tx2,
    tableRowBg: palette.surface,
    tableText: palette.tx,
    tablePrepared: palette.pr,
    complete: palette.ok,
    pending: palette.wn,
    editBg: palette.pr,
    editText: palette.okon,
    deleteBorder: palette.badb,
    deleteText: palette.bad,
    backdrop: palette.backdrop,
    radioBorder: palette.pb,
    linkText: palette.tx,
  },
} as const;

// ── 3. Layout, Typography & Shadows ──────────────────────────────────────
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
  extraBold: "Cairo_800ExtraBold",
  black: "Cairo_900Black",
} as const;

export const typography = {
  screenTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.headerText,
  },
  orderNumber: { fontFamily: fonts.black, fontSize: 11 },
  stageTitle: { fontFamily: fonts.extraBold, fontSize: 10.5 },
  kpiValue: { fontFamily: fonts.bold, fontSize: 14.5 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 13 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 13 },
  body: { fontFamily: fonts.regular, fontSize: 12 },
  caption: { fontFamily: fonts.regular, fontSize: 11 },
  caption2: { fontFamily: fonts.regular, fontSize: 9 },
  smallMeta: { fontFamily: fonts.regular, fontSize: 7.5 },
  chip: { fontFamily: fonts.medium, fontSize: 11.5 },
  badge: { fontFamily: fonts.bold, fontSize: 8 },
} as const;

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: palette.tx,
      shadowOpacity: 0.03,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 2 },
    },
    default: {
      elevation: 1,
      shadowColor: palette.tx,
    },
  }),
  fab: Platform.select({
    ios: {
      shadowColor: palette.pr,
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
