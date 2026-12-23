import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { GrayImage } from "./readSheet";

export async function decodePhoto(uri: string): Promise<GrayImage> {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: 1000, height: null });
  const rendered = await context.renderAsync();
  const image = await rendered.saveAsync({
    base64: true,
    compress: 0.9,
    format: SaveFormat.JPEG,
  });
  if (!image.base64) {
    throw new Error("تعذر تجهيز الصورة للمسح");
  }
  if (typeof document === "undefined") {
    throw new Error("معالجة الصور في المتصفح غير متاحة");
  }

  const source = new Image();
  source.src = `data:image/jpeg;base64,${image.base64}`;
  await source.decode();

  const canvas = document.createElement("canvas");
  canvas.width = source.naturalWidth;
  canvas.height = source.naturalHeight;
  const context2d = canvas.getContext("2d", { willReadFrequently: true });
  if (!context2d) {
    throw new Error("تعذر تجهيز الصورة للمسح");
  }
  context2d.drawImage(source, 0, 0);

  const pixels = context2d.getImageData(0, 0, canvas.width, canvas.height).data;
  const gray = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] =
      (pixels[i * 4] * 77 +
        pixels[i * 4 + 1] * 150 +
        pixels[i * 4 + 2] * 29) >>
      8;
  }
  return { data: gray, width: canvas.width, height: canvas.height };
}
