import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { GrayImage } from "./readSheet";
import { scanDebug } from "./scan-debug";

export async function decodePhoto(uri: string): Promise<GrayImage> {
  const {
    AdaptiveThresholdTypes,
    ColorConversionCodes,
    ContourApproximationModes,
    DataTypes,
    Mat,
    MatVector,
    OpenCV,
    RetrievalModes,
    ThresholdTypes,
  } = await import("react-native-fast-opencv");
  const preparationStartedAt = Date.now();
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: 1000, height: null });
  const rendered = await context.renderAsync();
  const photo = await rendered.saveAsync({
    base64: true,
    compress: 0.9,
    format: SaveFormat.JPEG,
  });
  if (!photo.base64) {
    throw new Error("تعذر تجهيز الصورة للمسح");
  }
  scanDebug("image.prepared", {
    durationMs: Date.now() - preparationStartedAt,
  });

  const jpegDecodeStartedAt = Date.now();
  const color = Mat.createFromBase64(photo.base64);
  scanDebug("opencv.jpeg-decoded", {
    width: color.cols,
    height: color.rows,
    durationMs: Date.now() - jpegDecodeStartedAt,
  });
  const gray = Mat.create(0, 0, DataTypes.CV_8UC1);
  const binary = Mat.create(0, 0, DataTypes.CV_8UC1);
  const contours = MatVector.create();
  const cornerSearchStartedAt = Date.now();
  try {
    OpenCV.cvtColor(color, gray, ColorConversionCodes.COLOR_BGR2GRAY);
    const { buffer, cols, rows, channels } = gray.toBuffer("uint8");
    if (
      cols < 100 ||
      rows < 100 ||
      channels !== 1 ||
      buffer.length !== cols * rows
    ) {
      throw new Error("تعذر فك ترميز صورة الورقة");
    }
    const data = new Uint8Array(buffer);

    OpenCV.adaptiveThreshold(
      gray,
      binary,
      255,
      AdaptiveThresholdTypes.ADAPTIVE_THRESH_MEAN_C,
      ThresholdTypes.THRESH_BINARY_INV,
      101,
      40,
    );
    OpenCV.findContours(
      binary,
      contours,
      RetrievalModes.RETR_LIST,
      ContourApproximationModes.CHAIN_APPROX_SIMPLE,
    );

    const cornerCandidates: [number, number][] = [];
    let sizeCandidates = 0;
    let aspectCandidates = 0;
    let solidCandidates = 0;
    for (let i = 0; i < contours.length; i++) {
      const contour = contours.get(i);
      try {
        const bounds = OpenCV.boundingRect(contour);
        try {
          if (
            bounds.width <= cols * 0.018 ||
            bounds.width >= cols * 0.06 ||
            bounds.height <= 0
          ) {
            continue;
          }
          sizeCandidates++;

          const aspect = bounds.width / bounds.height;
          if (aspect <= 0.65 || aspect >= 1.55) continue;
          aspectCandidates++;

          const areaRatio =
            OpenCV.contourArea(contour).value /
            (bounds.width * bounds.height);
          if (areaRatio <= 0.7) continue;
          solidCandidates++;
          cornerCandidates.push([
            bounds.x + bounds.width / 2,
            bounds.y + bounds.height / 2,
          ]);
        } finally {
          bounds.release();
        }
      } finally {
        contour.release();
      }
    }

    scanDebug("opencv.corner-search-completed", {
      contourCount: contours.length,
      sizeCandidates,
      aspectCandidates,
      solidCandidates,
      candidateCenters: cornerCandidates.slice(0, 12).map(([x, y]) => [
        Math.round(x),
        Math.round(y),
      ]),
      durationMs: Date.now() - cornerSearchStartedAt,
    });
    return { data, width: cols, height: rows, cornerCandidates };
  } finally {
    color.release();
    gray.release();
    binary.release();
    contours.release();
  }
}
