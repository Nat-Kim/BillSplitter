// Shrink a photo before uploading it for scanning: phone photos are 3–8 MB, the scanner
// only needs ~1600px on the long side, and smaller uploads are faster and cheaper.

/** Longest side, in pixels, sent to the scanner. */
export const SCAN_MAX_SIDE = 1600;
const JPEG_QUALITY = 0.8;

export interface ImageUpload {
  /** Base64 JPEG data, without the "data:..." prefix. */
  image: string;
  mediaType: 'image/jpeg';
}

/** Width and height that fit within `max` on the long side, keeping the shape. Never enlarges. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Decode, rotate upright (phones store rotation separately), shrink and re-encode as JPEG.
 * Throws if the browser can't decode the file (e.g. HEIC on desktop Chrome).
 */
export async function shrinkPhoto(file: Blob): Promise<ImageUpload> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, SCAN_MAX_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob) throw new Error('Could not encode the photo');
    return { image: await toBase64(blob), mediaType: 'image/jpeg' };
  } finally {
    bitmap.close();
  }
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the photo'));
    reader.readAsDataURL(blob);
  });
}
