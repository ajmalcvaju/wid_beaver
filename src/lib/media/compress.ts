export interface ImageCompressOptions {
  /** Max width in pixels (default 1600) */
  maxWidth?: number;
  /** Max height in pixels (default 1600) */
  maxHeight?: number;
  /** Output quality 0..1 (default 0.86 — visually lossless) */
  quality?: number;
  /** Preferred output MIME type (default "image/webp"; use "image/jpeg" for WhatsApp Meta compatibility) */
  outputType?: "image/webp" | "image/jpeg";
}

/**
 * Client-side visually-lossless image compression using high-quality Canvas resampling.
 * - Preserves aspect ratio and never upscales small images.
 * - Skips SVGs, animated GIFs, and non-image files.
 * - Keeps the original file if compression doesn't meaningfully reduce size.
 */
export async function compressImageFile(
  file: File,
  options: ImageCompressOptions = {}
): Promise<File> {
  if (typeof window === "undefined") return file;
  if (!file.type.startsWith("image/")) return file;
  if (file.type === "image/svg+xml" || file.type === "image/gif") return file;

  const {
    maxWidth = 1600,
    maxHeight = 1600,
    quality = 0.86,
    outputType = "image/webp",
  } = options;

  try {
    const bitmap = await loadImageElement(file);
    const origW = bitmap.naturalWidth || bitmap.width;
    const origH = bitmap.naturalHeight || bitmap.height;
    if (!origW || !origH) return file;

    // Calculate target dimensions without upscaling
    const scale = Math.min(1, maxWidth / origW, maxHeight / origH);
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    // If file is already tiny (< 120 KB), already target format, and within dimensions, skip
    if (
      file.size < 120 * 1024 &&
      scale === 1 &&
      file.type === outputType
    ) {
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Fill white background when converting transparent PNGs to JPEG
    if (outputType === "image/jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), outputType, quality)
    );
    if (!blob) return file;

    // Only replace if compressed version is actually smaller (or if format conversion like JPEG for WhatsApp was requested)
    if (blob.size >= file.size && file.type === outputType) {
      return file;
    }

    const ext = outputType === "image/webp" ? "webp" : "jpg";
    const baseName = file.name.replace(/\.[^.]+$/, "") || "upload";
    return new File([blob], `${baseName}.${ext}`, {
      type: outputType,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}
