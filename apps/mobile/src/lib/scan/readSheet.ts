import { ANCHORS, BARS, CELLS, type ScanCell } from "./layout";
import { scanDebug } from "./scan-debug";

export type GrayImage = {
  data: Uint8Array;
  width: number;
  height: number;
  cornerCandidates?: Point[];
};

export type ScanResult =
  | { verdict: "retake"; reason: "CORNERS_NOT_FOUND" | "WRONG_SHEET" }
  | { verdict: "ok" | "review"; marked: string[]; unsure: string[] };

type Point = [number, number];

function findCorners({ data, width, height }: GrayImage): Point[] | null {
  if (
    width < 100 ||
    height < 100 ||
    data.length !== width * height ||
    width * height > 3_000_000
  ) {
    return null;
  }

  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += data[y * width + x];
      integral[(y + 1) * stride + x + 1] =
        integral[y * stride + x + 1] + rowSum;
    }
  }

  const radius = Math.max(8, Math.round(width / 20));
  const dark = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius);
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(height, y + radius);
      const area = (x1 - x0) * (y1 - y0);
      const sum =
        integral[y1 * stride + x1] -
        integral[y0 * stride + x1] -
        integral[y1 * stride + x0] +
        integral[y0 * stride + x0];
      dark[y * width + x] = data[y * width + x] < (sum / area) * 0.6 ? 1 : 0;
    }
  }

  const squares: Point[] = [];
  const stack: number[] = [];
  const pixelCount = width * height;
  for (let i = 0; i < pixelCount; i++) {
    if (!dark[i]) continue;

    let count = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    dark[i] = 0;
    stack.push(i);

    while (stack.length) {
      const p = stack.pop()!;
      const x = p % width;
      const y = (p - x) / width;
      count++;
      sumX += x;
      sumY += y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);

      const neighbors = [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        p - width,
        p + width,
      ];
      for (const neighbor of neighbors) {
        if (neighbor >= 0 && neighbor < pixelCount && dark[neighbor]) {
          dark[neighbor] = 0;
          stack.push(neighbor);
        }
      }
    }

    const boxWidth = maxX - minX + 1;
    const boxHeight = maxY - minY + 1;
    const aspect = boxWidth / boxHeight;
    if (
      boxWidth > width * 0.018 &&
      boxWidth < width * 0.06 &&
      aspect > 0.65 &&
      aspect < 1.55 &&
      count / (boxWidth * boxHeight) > 0.72
    ) {
      squares.push([sumX / count, sumY / count]);
    }
  }

  return squares;
}

function pickCorners(squares: Point[]): Point[] | null {
  if (squares.length < 4) return null;
  const pick = (score: (point: Point) => number) =>
    squares.reduce((best, point) =>
      score(point) < score(best) ? point : best,
    );
  const corners = [
    pick((point) => point[0] + point[1]),
    pick((point) => point[1] - point[0]),
    pick((point) => -point[0] - point[1]),
    pick((point) => point[0] - point[1]),
  ];
  return new Set(corners).size === 4 ? corners : null;
}

function countCandidateQuadrants(
  points: Point[],
  width: number,
  height: number,
) {
  const counts = { topLeft: 0, topRight: 0, bottomLeft: 0, bottomRight: 0 };
  for (const [x, y] of points) {
    if (x < width / 2 && y < height / 2) counts.topLeft++;
    else if (x >= width / 2 && y < height / 2) counts.topRight++;
    else if (x < width / 2) counts.bottomLeft++;
    else counts.bottomRight++;
  }
  return counts;
}

function createPerspectiveMap(destination: Point[]) {
  const equations = ANCHORS.flatMap(([x, y], i) => {
    const [u, v] = destination[i];
    return [
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v],
    ];
  });

  for (let column = 0; column < 8; column++) {
    let pivot = column;
    for (let row = column + 1; row < 8; row++) {
      if (
        Math.abs(equations[row][column]) > Math.abs(equations[pivot][column])
      ) {
        pivot = row;
      }
    }
    if (Math.abs(equations[pivot][column]) < 1e-10) return null;
    [equations[column], equations[pivot]] = [
      equations[pivot],
      equations[column],
    ];

    const pivotValue = equations[column][column];
    for (let i = column; i < 9; i++) {
      equations[column][i] /= pivotValue;
    }
    for (let row = 0; row < 8; row++) {
      if (row === column) continue;
      const factor = equations[row][column];
      for (let i = column; i < 9; i++) {
        equations[row][i] -= factor * equations[column][i];
      }
    }
  }

  const homography = equations.map((row) => row[8]);
  return (x: number, y: number): Point => {
    const denominator = homography[6] * x + homography[7] * y + 1;
    if (Math.abs(denominator) < 1e-10) return [NaN, NaN];
    return [
      (homography[0] * x + homography[1] * y + homography[2]) / denominator,
      (homography[3] * x + homography[4] * y + homography[5]) / denominator,
    ];
  };
}

const SAMPLES_PER_MM = 5;
const SEARCH_MARGIN_MM = 3.5;

function inkAreaMm2(
  image: GrayImage,
  map: (x: number, y: number) => Point,
  cell: ScanCell,
): number {
  const sampleWidth = Math.round(
    (cell.w + 2 * SEARCH_MARGIN_MM) * SAMPLES_PER_MM,
  );
  const sampleHeight = Math.round(
    (cell.h + 2 * SEARCH_MARGIN_MM) * SAMPLES_PER_MM,
  );
  const patch = new Uint8Array(sampleWidth * sampleHeight);
  const histogram = new Uint32Array(256);

  for (let j = 0; j < sampleHeight; j++) {
    for (let i = 0; i < sampleWidth; i++) {
      const [u, v] = map(
        cell.cx - cell.w / 2 - SEARCH_MARGIN_MM + i / SAMPLES_PER_MM,
        cell.cy - cell.h / 2 - SEARCH_MARGIN_MM + j / SAMPLES_PER_MM,
      );
      if (!Number.isFinite(u) || !Number.isFinite(v)) return 0;
      const x = Math.max(0, Math.min(image.width - 2, u));
      const y = Math.max(0, Math.min(image.height - 2, v));
      const x0 = x | 0;
      const y0 = y | 0;
      const fx = x - x0;
      const fy = y - y0;
      const offset = y0 * image.width + x0;
      const top = image.data[offset] * (1 - fx) + image.data[offset + 1] * fx;
      const bottom =
        image.data[offset + image.width] * (1 - fx) +
        image.data[offset + image.width + 1] * fx;
      const value = Math.round(top * (1 - fy) + bottom * fy);
      patch[j * sampleWidth + i] = value;
      histogram[value]++;
    }
  }

  let paper = 255;
  let seen = 0;
  while (paper > 0 && seen < patch.length * 0.2) {
    seen += histogram[paper];
    paper--;
  }

  const boxWidth = Math.round(cell.w * SAMPLES_PER_MM);
  const boxHeight = Math.round(cell.h * SAMPLES_PER_MM);
  const base = Math.round(SEARCH_MARGIN_MM * SAMPLES_PER_MM);
  let best = -1;
  let offsetX = base;
  let offsetY = base;

  // Score only THIN dark lines (darker than the paper on both sides), so the
  // solid section bars above a box cannot pull the box out of place.
  const GAP = 4;
  const line = (p: number, step: number) =>
    Math.max(0, Math.min(patch[p - step], patch[p + step]) - patch[p]);
  const down = GAP * sampleWidth;

  for (let y = GAP; y <= sampleHeight - boxHeight - GAP; y++) {
    for (let x = GAP; x <= sampleWidth - boxWidth - GAP; x++) {
      let score = 0;
      for (let i = 6; i < boxWidth - 6; i += 3) {
        score +=
          line(y * sampleWidth + x + i, down) +
          line((y + boxHeight - 1) * sampleWidth + x + i, down);
      }
      for (let j = 6; j < boxHeight - 6; j += 2) {
        score +=
          line((y + j) * sampleWidth + x, GAP) +
          line((y + j) * sampleWidth + x + boxWidth - 1, GAP);
      }
      score -= (Math.abs(x - base) + Math.abs(y - base)) * 20;
      if (score > best) {
        best = score;
        offsetX = x;
        offsetY = y;
      }
    }
  }

  const inset = 5;
  let ink = 0;
  for (let y = offsetY + inset; y < offsetY + boxHeight - inset; y++) {
    for (let x = offsetX + inset; x < offsetX + boxWidth - inset; x++) {
      if (patch[y * sampleWidth + x] < paper * 0.89) ink++;
    }
  }
  return ink / (SAMPLES_PER_MM * SAMPLES_PER_MM);
}

export function readSheet(image: GrayImage): ScanResult {
  const primaryCandidates = image.cornerCandidates ?? findCorners(image) ?? [];
  const primarySource = image.cornerCandidates ? "opencv" : "javascript";
  scanDebug("corners.candidates", {
    source: primarySource,
    count: primaryCandidates.length,
    quadrants: countCandidateQuadrants(
      primaryCandidates,
      image.width,
      image.height,
    ),
    centers: primaryCandidates
      .slice(0, 12)
      .map(([x, y]) => [Math.round(x), Math.round(y)]),
  });

  let corners = pickCorners(primaryCandidates);
  let cornerSource = primarySource;
  if (!corners && image.cornerCandidates) {
    const fallbackStartedAt = Date.now();
    const fallbackCandidates = findCorners(image) ?? [];
    scanDebug("corners.javascript-fallback", {
      count: fallbackCandidates.length,
      quadrants: countCandidateQuadrants(
        fallbackCandidates,
        image.width,
        image.height,
      ),
      durationMs: Date.now() - fallbackStartedAt,
    });
    corners = pickCorners(fallbackCandidates);
    cornerSource = "javascript-fallback";
  }
  if (!corners) {
    scanDebug("corners.selection-failed", {
      primarySource,
      candidateCount: primaryCandidates.length,
    });
    return { verdict: "retake", reason: "CORNERS_NOT_FOUND" };
  }
  scanDebug("corners.selected", {
    source: cornerSource,
    centers: corners.map(([x, y]) => [Math.round(x), Math.round(y)]),
  });

  const map = createPerspectiveMap(corners);
  if (!map) {
    scanDebug("corners.perspective-map-failed", { source: cornerSource });
    return { verdict: "retake", reason: "CORNERS_NOT_FOUND" };
  }

  const sampleAt = (x: number, y: number) => {
    const [u, v] = map(x, y);
    if (
      !Number.isFinite(u) ||
      !Number.isFinite(v) ||
      u < 0 ||
      v < 0 ||
      u >= image.width ||
      v >= image.height
    ) {
      return 255;
    }
    return image.data[Math.round(v) * image.width + Math.round(u)] ?? 255;
  };

  const matchedBars = BARS.filter(
    (y) => sampleAt(60, y) < sampleAt(60, y - 8) * 0.6,
  ).length;
  if (matchedBars < 3) {
    scanDebug("sheet.validation-failed", {
      reason: "WRONG_SHEET",
      matchedBars,
      requiredBars: 3,
    });
    return { verdict: "retake", reason: "WRONG_SHEET" };
  }

  const marked: string[] = [];
  const unsure: string[] = [];
  for (const cell of CELLS) {
    const inkArea = inkAreaMm2(image, map, cell);
    if (inkArea >= 2.2) marked.push(cell.id);
    else if (inkArea >= 1.2) unsure.push(cell.id);
  }

  const multipleExclusiveMarks = ["fabric", "unit"].some(
    (group) => marked.filter((id) => id.startsWith(`${group}:`)).length > 1,
  );
  return {
    verdict: unsure.length || multipleExclusiveMarks ? "review" : "ok",
    marked,
    unsure,
  };
}
