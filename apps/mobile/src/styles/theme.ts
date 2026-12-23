import { I18nManager, Platform } from "react-native";

// ── 1. Core Palette (Figma single source of truth) ───────────────────────
const palette = {
  // Surfaces
  bg: "#F8F9FD",
  surface: "#FFFFFF",
  panel: "#EAF2F9",
  homeCard: "#EAF2F9",

  // Text hierarchy
  tx: "#2A2420",
  txTitle: "#3A302A",
  tx2: "#605850",
  mu: "#605850",

  // Brand & accents
  pr: "#1D4ED8",
  prt: "#EAF2F9",
  okon: "#FFFFFF",

  // Semantic statuses
  ok: "#0F9D58",
  okb: "rgba(15, 157, 88, 0.12)",
  wn: "#9A5B13",
  wnb: "#FFF1E3",
  bad: "#C0392B",
  badSoft: "#BA4949",
  badb: "rgba(186, 73, 73, 0.12)",
  badBorder: "rgba(192, 57, 43, 0.66)",
  badt: "#BA4949",

  // Strokes & neutral fills
  pb: "rgba(52, 125, 181, 0.22)",
  bd: "#E8EFF6",
  headerLine: "#ECEFF4",
  idle: "#9E958E",
  neutralBadge: "rgba(216, 208, 200, 0.30)",

  // Progress / alerts
  ringTrack: "#D7E6F5",
  progressFill: "#1D4ED8",
  softPill: "#EAF2F9",
  alertBg: "#ffddaec2",
  alertBorder: "#E8C7A1",
  alertText: "#78350F",

  // Utility
  transparent: "transparent",
  white: "#FFFFFF",
  black: "#000000",
  backdrop: "rgba(42, 36, 32, 0.45)",
  rowFill: "#DBEAFE",
  rowStroke: "rgba(52, 125, 181, 0.22)",
} as const;

// ── 2. Global Design Tokens ──────────────────────────────────────────────
export const colors = {
  // Surfaces & containers
  background: palette.bg,
  card: "#DBEAFE",
  cardBorder: "#347db538",
  driver: "#8888882a",
  ok: palette.ok,
  surface: palette.surface,
  headerBackground: palette.bg,
  headerBorder: palette.headerLine,
  headerText: palette.txTitle,
  border: palette.bd,
  borderStrong: palette.pb,
  borderGray: "#d8d0c8b7",
  homeCard: palette.homeCard,
  addButtonbg: "#EAF2F9",
  // Brand & primary
  primary: palette.pr,
  primaryTint: palette.prt,
  onPrimary: palette.okon,
  rowFill: palette.rowFill,
  rowStroke: palette.rowStroke,

  // Tinted surfaces & inputs
  softSurface: palette.panel,
  inputBackground: palette.surface,
  inputBorder: palette.pb,
  neutralBadgeBg: palette.neutralBadge,

  // Destructive / remove
  remove: palette.bad,
  dangerBg: palette.badb,
  dangerText: palette.badt,
  dangerBorder: palette.badBorder,

  // Text
  textPrimary: palette.txTitle,
  textBody: palette.tx,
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
  progressTrack: palette.ringTrack,

  // Order thumbnails
  thumbBlue: palette.panel,
  thumbYellow: palette.wnb,
  thumbMint: palette.okb,
  thumbBorder: palette.pb,

  // Tinted panels
  panel: palette.panel,
  panelBorder: palette.pb,
  expandedBorder: palette.pb,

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
    bg: palette.alertBg,
    dropdownBg: palette.alertBg,
    border: palette.alertBorder,
    divider: palette.alertBorder,
    icon: palette.wn,
    title: palette.alertText,
    itemBorder: palette.pb,
    text: palette.tx,
    dot: palette.wn,
    action: palette.pr,
    lable: "#FFFCF0",
    stroke: "#c2642a69",
  },

  // Production step rows
  step: {
    done: {
      dot: palette.ok,
      pillBg: palette.okb,
      pillText: palette.ok,
      rowBg: palette.surface,
      chevron: palette.pr,
    },
    inProgress: {
      dot: palette.wn,
      pillBg: palette.wnb,
      pillText: palette.wn,
      rowBg: palette.surface,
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
      pillBg: palette.neutralBadge,
      pillText: palette.mu,
      rowBg: palette.surface,
      chevron: palette.idle,
    },
    blocked: {
      dot: palette.badSoft,
      pillBg: palette.badb,
      pillText: palette.badSoft,
      rowBg: palette.surface,
      chevron: palette.badSoft,
    },
  },

  // Order status badges
  status: {
    completed: {
      bg: palette.okb,
      border: palette.transparent,
      text: palette.ok,
      dot: palette.ok,
    },
    inProgress: {
      bg: palette.wnb,
      border: palette.transparent,
      text: palette.wn,
      dot: palette.wn,
    },
    stopped: {
      bg: palette.panel,
      border: palette.transparent,
      text: palette.mu,
      dot: palette.idle,
    },
  },

  // Cloth step panel (القماش والألوان)
  cloth: {
    cardBg: palette.panel,
    cardBorder: palette.pb,
    divider: palette.pb,
    indexBadgeBg: palette.neutralBadge,
    indexBadgeText: palette.txTitle,
    swatchDefault: palette.idle,
    photoBg: palette.surface,
    photoAddBorder: palette.pb,
    linkBg: palette.surface,
    linkHint: palette.mu,
    addBg: palette.panel,
    addText: palette.pr,
    tableHeadBg: palette.panel,
    tableHeadText: palette.tx2,
    tableRowBg: palette.surface,
    tableText: palette.tx,
    tablePrepared: palette.pr,
    complete: palette.ok,
    pending: palette.wn,
    editBg: palette.pr,
    editText: palette.okon,
    deleteBorder: palette.badBorder,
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
    fontSize: 16.5,
    color: colors.headerText,
  },
  orderNumber: { fontFamily: fonts.extraBold, fontSize: 15.5 },
  stageTitle: { fontFamily: fonts.bold, fontSize: 15 },
  kpiValue: { fontFamily: fonts.extraBold, fontSize: 17.5 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 16 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  body: { fontFamily: fonts.regular, fontSize: 15 },
  caption: { fontFamily: fonts.regular, fontSize: 14 },
  caption2: { fontFamily: fonts.regular, fontSize: 13.5 },
  smallMeta: { fontFamily: fonts.regular, fontSize: 12 },
  chip: { fontFamily: fonts.medium, fontSize: 14.5 },
  badge: { fontFamily: fonts.bold, fontSize: 13.5 },
} as const;

export const shadows = {
  card: {
    boxShadow: "0px 2px 12px 0px rgba(58, 48, 42, 0.03)",
  },
  fab: Platform.select({
    ios: {
      shadowColor: palette.pr,
      shadowOpacity: 0.25,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
    },
    default: { elevation: 5 },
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
