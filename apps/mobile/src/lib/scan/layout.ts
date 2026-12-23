export type ScanCell = {
  id: string;
  group: "fabric" | "matrix" | "acc" | "unit";
  label: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
};

export const FABRICS = [
  "قطن",
  "كتان",
  "حرير",
  "جينز",
  "صوف",
  "بوليستر",
  "ساتان",
  "شيفون",
];
export const COLORS = [
  "أبيض",
  "أسود",
  "كحلي",
  "رمادي",
  "بيج",
  "أحمر",
  "أزرق",
  "أخضر",
  "وردي",
  "أخرى",
];
export const SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];
export const ACCESSORIES = [
  "زر",
  "سحاب",
  "خيط",
  "بطانة",
  "ملصق",
  "كبسون",
  "شريط مطاط",
  "دانتيل",
  "حزام",
  "إبزيم",
  "حشوة كتف",
  "فيلكرو",
  "عروة",
  "شرّاب",
  "تطريز",
  "أخرى",
];
export const UNITS = ["متر", "كيلو", "قطعة"];

export const ANCHORS: [number, number][] = [
  [12, 12],
  [198, 12],
  [198, 285],
  [12, 285],
];
export const BARS = [35, 57, 155, 205];

export const CELLS: ScanCell[] = [
  ...FABRICS.map((label, i): ScanCell => ({
    id: `fabric:${i}`,
    group: "fabric",
    label,
    cx: 181.12 - i * 21.75,
    cy: 46,
    w: 18,
    h: 6.6,
  })),
  ...COLORS.flatMap((color, row) =>
    SIZES.map((size, column): ScanCell => ({
      id: `color:${row}|size:${column}`,
      group: "matrix",
      label: `${color} / ${size}`,
      cx: 28 + column * 20,
      cy: 72 + row * 8,
      w: 18,
      h: 6.6,
    })),
  ),
  ...ACCESSORIES.map((label, i): ScanCell => ({
    id: `acc:${i}`,
    group: "acc",
    label,
    cx: 158.5 - (i % 4) * 43.5,
    cy: 166 + Math.floor(i / 4) * 9,
    w: 18,
    h: 6.6,
  })),
  ...UNITS.map((label, i): ScanCell => ({
    id: `unit:${i}`,
    group: "unit",
    label,
    cx: 29,
    cy: 219 + i * 10,
    w: 18,
    h: 6.6,
  })),
];
