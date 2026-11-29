// Cosmetic only: guesses a dot color from a color NAME. Unknown names get gray.
// More specific names come first ("زيتوني" before "اخضر").
const MAP: Array<[string[], string]> = [
  [["بيج رملي", "رملي"], "#d2b48c"],
  [["زيتوني", "olive"], "#556b2f"],
  [["بيج", "beige"], "#e0cda9"],
  [["كحلي", "navy"], "#1e2a4a"],
  [["سماوي", "sky"], "#7ec8e3"],
  [["ازرق", "blue"], "#2563eb"],
  [["اخضر", "green"], "#16a34a"],
  [["احمر", "red"], "#dc2626"],
  [["اصفر", "yellow"], "#facc15"],
  [["برتقالي", "orange"], "#f97316"],
  [["بنفسجي", "violet", "purple"], "#7c3aed"],
  [["وردي", "pink"], "#ec4899"],
  [["رمادي", "gray", "grey"], "#9ca3af"],
  [["بني", "brown"], "#8b5a2b"],
  [["ذهبي", "gold"], "#d4af37"],
  [["فضي", "silver"], "#c0c0c0"],
  [["اسود", "black"], "#111827"],
  [["ابيض", "white"], "#ffffff"],
];

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();

export function colorDot(name: string): string {
  const n = normalize(name);
  for (const [keys, hex] of MAP) {
    if (keys.some((k) => n.includes(normalize(k)))) return hex;
  }
  return "#9ca3af";
}
