import { writeFileSync } from "node:fs";
import { ANCHORS, CELLS, COLORS, SIZES } from "../mobile/src/lib/scan/layout";

const div = (
  x: number,
  y: number,
  width: number,
  height: number,
  css = "",
  text = "",
) => {
  const mm = (value: number) => Number(value.toFixed(2));
  return `<div style="left:${mm(x)}mm;top:${mm(y)}mm;width:${mm(width)}mm;height:${mm(height)}mm;${css}">${text}</div>`;
};
const rect = (x: number, y: number, width: number, height: number) => {
  const mm = (value: number) => Number(value.toFixed(2));
  return `<svg aria-hidden="true" style="left:${mm(x)}mm;top:${mm(y)}mm;width:${mm(width)}mm;height:${mm(height)}mm" viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill="#000"/></svg>`;
};

const output: string[] = ANCHORS.map(([x, y]) => rect(x - 4, y - 4, 8, 8));
output.push(
  div(18, 14, 174, 10, "font-size:6mm;font-weight:bold", "ورقة مواد الطلب"),
);
[
  "١ — نوع القماش (اختر واحداً)",
  "٢ — اللون × المقاس",
  "٣ — الإكسسوارات",
  "٤ — الوحدة",
].forEach((text, index) => {
  const y = [32, 54, 152, 202][index];
  output.push(rect(18, y, 174, 6));
  output.push(
    div(
      18,
      y,
      174,
      6,
      "color:#fff;display:flex;align-items:center;padding:0 2mm",
      text,
    ),
  );
});

for (const cell of CELLS) {
  output.push(
    div(
      cell.cx - cell.w / 2,
      cell.cy - cell.h / 2,
      cell.w,
      cell.h,
      "border:.35mm solid #555;border-radius:1mm",
    ),
  );
  if (cell.group === "fabric") {
    output.push(
      div(cell.cx - 10, 38.5, 20, 4, "text-align:center", cell.label),
    );
  }
  if (cell.group === "acc" || cell.group === "unit") {
    output.push(div(cell.cx + 10.5, cell.cy - 2.5, 22, 5, "", cell.label));
  }
}

SIZES.forEach((size, index) =>
  output.push(div(19 + index * 20, 62.5, 18, 5, "text-align:center", size)),
);
COLORS.forEach((color, index) =>
  output.push(div(158, 69.5 + index * 8, 33, 5, "", color)),
);
output.push(
  div(18, 262, 174, 5, "", "ضع أي علامة بقلم غامق داخل المربع"),
  div(18, 275, 40, 5, "", "form v3"),
);

const html = `<!doctype html>
<html dir="rtl" lang="ar">
<meta charset="utf-8">
<title>ورقة مواد الطلب v3</title>
<style>
@page { size: A4; margin: 0 }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact }
body { margin: 0; width: 210mm; height: 297mm; position: relative; font: 3.2mm Tahoma, Arial }
div, svg { position: absolute; white-space: nowrap }
</style>
<body>${output.join("")}</body>
</html>`;

writeFileSync(new URL("./order_sheet_v3.html", import.meta.url), html);
