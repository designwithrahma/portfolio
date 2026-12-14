const MAX_EDGE = 2400;
const THUMB_EDGE = 560;

function hasSupportedSignature(bytes: Uint8Array) {
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  const webp = bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  return jpeg || png || webp;
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The browser could not encode this image."));
    }, "image/webp", quality);
  });
}

function canvasFor(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

export interface ProcessedImage {
  image: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
}

/** Decode, resize, and re-encode through Canvas; this strips EXIF/GPS metadata. */
export async function processImage(file: File): Promise<ProcessedImage> {
  if (file.size <= 0 || file.size > 25 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 25 MB before optimization.");
  }
  const signature = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!hasSupportedSignature(signature)) {
    throw new Error("This file is not a supported JPEG, PNG, or WebP image.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("The image is damaged or the browser cannot decode it.");
  }

  try {
    const ratio = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * ratio));
    const height = Math.max(1, Math.round(bitmap.height * ratio));
    const mainCanvas = canvasFor(width, height);
    const mainContext = mainCanvas.getContext("2d", { alpha: false });
    if (!mainContext) throw new Error("Image processing is not available in this browser.");
    mainContext.drawImage(bitmap, 0, 0, width, height);
    const image = await canvasBlob(mainCanvas, 0.9);

    const thumbRatio = Math.min(1, THUMB_EDGE / Math.max(width, height));
    const thumbWidth = Math.max(1, Math.round(width * thumbRatio));
    const thumbHeight = Math.max(1, Math.round(height * thumbRatio));
    const thumbCanvas = canvasFor(thumbWidth, thumbHeight);
    const thumbContext = thumbCanvas.getContext("2d", { alpha: false });
    if (!thumbContext) throw new Error("Thumbnail generation is not available in this browser.");
    thumbContext.drawImage(mainCanvas, 0, 0, thumbWidth, thumbHeight);
    const thumbnail = await canvasBlob(thumbCanvas, 0.82);

    if (image.size > 10 * 1024 * 1024) throw new Error("The optimized image exceeds the 10 MB upload limit.");
    if (thumbnail.size > 1024 * 1024) throw new Error("The generated thumbnail exceeds the 1 MB limit.");
    return { image, thumbnail, width, height };
  } finally {
    bitmap.close();
  }
}
