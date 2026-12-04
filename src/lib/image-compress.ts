/**
 * Client-side HD-preserving image optimization utility.
 *
 * Pure policy and dimension helpers contain zero `@/` or top-level DOM imports
 * so `node --test` can exercise them directly in Node.
 */

export type ImageCompressPreset = 'ticket' | 'document' | 'avatar';

export interface ImageCompressPolicy {
  maxEdge: number;
  quality: number;
  preferredMimeType: 'image/webp';
  fallbackMimeType: 'image/jpeg';
}

export interface TargetDimensions {
  width: number;
  height: number;
  resized: boolean;
}

export type ImageCompressReason =
  | 'compressed'
  | 'unsupported-type'
  | 'environment-unavailable'
  | 'not-smaller'
  | 'decode-failed';

export interface ImageCompressResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  outputBytes: number;
  originalWidth?: number;
  originalHeight?: number;
  outputWidth?: number;
  outputHeight?: number;
  reason: ImageCompressReason;
}

export const IMAGE_COMPRESS_PRESETS: Record<ImageCompressPreset, ImageCompressPolicy> = {
  ticket: {
    maxEdge: 1920,
    quality: 0.85,
    preferredMimeType: 'image/webp',
    fallbackMimeType: 'image/jpeg',
  },
  document: {
    maxEdge: 1920,
    quality: 0.85,
    preferredMimeType: 'image/webp',
    fallbackMimeType: 'image/jpeg',
  },
  avatar: {
    maxEdge: 512,
    quality: 0.82,
    preferredMimeType: 'image/webp',
    fallbackMimeType: 'image/jpeg',
  },
};

const COMPRESSIBLE_RASTER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/avif',
]);

const COMPRESSIBLE_RASTER_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'bmp',
  'avif',
]);

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
};

function getFileExtension(filename: string): string {
  const trimmed = filename.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return '';
  return trimmed.slice(lastDot + 1).toLowerCase();
}

export function getCompressionPolicy(preset: ImageCompressPreset): ImageCompressPolicy {
  return IMAGE_COMPRESS_PRESETS[preset];
}

/**
 * Determines whether a file should undergo client-side raster compression.
 * GIFs, PDFs, SVGs, and non-raster files pass through untouched.
 */
export function shouldCompressImage(file: { name?: string; type?: string }): boolean {
  const mime = (file.type ?? '').trim().toLowerCase();
  const ext = getFileExtension(file.name ?? '');

  if (mime === 'image/gif' || ext === 'gif') return false;
  if (mime === 'application/pdf' || ext === 'pdf') return false;
  if (mime === 'image/svg+xml' || ext === 'svg') return false;

  if (mime !== '') {
    return COMPRESSIBLE_RASTER_MIME_TYPES.has(mime);
  }

  return COMPRESSIBLE_RASTER_EXTENSIONS.has(ext);
}

/**
 * Calculates proportional target dimensions capped at `maxEdge` on the longest side.
 * Smaller images are never upscaled.
 */
export function calculateTargetDimensions(
  width: number,
  height: number,
  maxEdge: number
): TargetDimensions {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(maxEdge) ||
    width <= 0 ||
    height <= 0 ||
    maxEdge <= 0
  ) {
    return {
      width: Math.max(0, Math.round(Number.isFinite(width) ? width : 0)),
      height: Math.max(0, Math.round(Number.isFinite(height) ? height : 0)),
      resized: false,
    };
  }

  const roundedWidth = Math.round(width);
  const roundedHeight = Math.round(height);
  const longestEdge = Math.max(roundedWidth, roundedHeight);

  if (longestEdge <= maxEdge) {
    return {
      width: roundedWidth,
      height: roundedHeight,
      resized: false,
    };
  }

  const scale = maxEdge / longestEdge;
  return {
    width: Math.min(maxEdge, Math.max(1, Math.round(roundedWidth * scale))),
    height: Math.min(maxEdge, Math.max(1, Math.round(roundedHeight * scale))),
    resized: true,
  };
}

/**
 * Normalizes a filename's extension to match the target compressed MIME type.
 */
export function normalizeCompressedFilename(filename: string, targetMimeType: string): string {
  const targetExt = MIME_TO_EXTENSION[targetMimeType.trim().toLowerCase()] ?? 'webp';
  const trimmed = filename.trim();
  if (!trimmed) {
    return `image.${targetExt}`;
  }

  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot > 0) {
    const base = trimmed.slice(0, lastDot);
    if (base) {
      return `${base}.${targetExt}`;
    }
  }

  return `${trimmed}.${targetExt}`;
}

/**
 * Guard against bloat: keep the original file whenever the compressed output is
 * empty or greater than or equal to the original byte size.
 */
export function shouldKeepOriginalFile(originalBytes: number, compressedBytes: number): boolean {
  if (!Number.isFinite(compressedBytes) || compressedBytes <= 0) return true;
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return false;
  return compressedBytes >= originalBytes;
}

/** Formats byte counts into a compact human-readable label (e.g. `284 KB`, `1.4 MB`). */
export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Formats a concise optimization summary when compression reduced file size,
 * or returns `null` when the original file was kept unchanged.
 */
export function formatOptimizationNote(result: {
  compressed: boolean;
  originalBytes: number;
  outputBytes: number;
}): string | null {
  if (!result.compressed || result.outputBytes >= result.originalBytes) {
    return null;
  }
  return `optimized ${formatByteSize(result.originalBytes)} → ${formatByteSize(result.outputBytes)}`;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image in browser.'));
    };
    img.src = objectUrl;
  });
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Compresses a browser `File` according to the requested preset while preserving HD
 * detail and guarding against file bloat. Falls back cleanly to the original file
 * for non-raster files, unsupported environments, decode failures, or non-smaller outputs.
 */
export async function compressImage(
  file: File,
  preset: ImageCompressPreset = 'ticket'
): Promise<ImageCompressResult> {
  const originalBytes = file.size;

  if (!shouldCompressImage(file)) {
    return {
      file,
      compressed: false,
      originalBytes,
      outputBytes: originalBytes,
      reason: 'unsupported-type',
    };
  }

  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return {
      file,
      compressed: false,
      originalBytes,
      outputBytes: originalBytes,
      reason: 'environment-unavailable',
    };
  }

  try {
    const img = await loadImage(file);
    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;
    const policy = getCompressionPolicy(preset);
    const target = calculateTargetDimensions(originalWidth, originalHeight, policy.maxEdge);

    if (target.width <= 0 || target.height <= 0) {
      return {
        file,
        compressed: false,
        originalBytes,
        outputBytes: originalBytes,
        reason: 'decode-failed',
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        file,
        compressed: false,
        originalBytes,
        outputBytes: originalBytes,
        originalWidth,
        originalHeight,
        reason: 'environment-unavailable',
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, target.width, target.height);

    let encodedBlob = await encodeCanvas(canvas, policy.preferredMimeType, policy.quality);
    let outputMimeType: string = policy.preferredMimeType;

    // Some browsers silently fall back to PNG when WebP canvas encoding is unsupported.
    if (!encodedBlob || encodedBlob.type.toLowerCase() !== policy.preferredMimeType) {
      // Paint a white backdrop beneath transparent pixels before encoding opaque JPEG.
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, target.width, target.height);
      ctx.restore();

      const jpegBlob = await encodeCanvas(canvas, policy.fallbackMimeType, policy.quality);
      if (jpegBlob && jpegBlob.type.toLowerCase() === policy.fallbackMimeType) {
        encodedBlob = jpegBlob;
        outputMimeType = policy.fallbackMimeType;
      } else {
        encodedBlob = null;
      }
    }

    if (!encodedBlob || shouldKeepOriginalFile(originalBytes, encodedBlob.size)) {
      return {
        file,
        compressed: false,
        originalBytes,
        outputBytes: originalBytes,
        originalWidth,
        originalHeight,
        outputWidth: originalWidth,
        outputHeight: originalHeight,
        reason: encodedBlob ? 'not-smaller' : 'decode-failed',
      };
    }

    const optimizedFilename = normalizeCompressedFilename(file.name, outputMimeType);
    const optimizedFile = new File([encodedBlob], optimizedFilename, {
      type: outputMimeType,
      lastModified: file.lastModified,
    });

    return {
      file: optimizedFile,
      compressed: true,
      originalBytes,
      outputBytes: optimizedFile.size,
      originalWidth,
      originalHeight,
      outputWidth: target.width,
      outputHeight: target.height,
      reason: 'compressed',
    };
  } catch {
    return {
      file,
      compressed: false,
      originalBytes,
      outputBytes: originalBytes,
      reason: 'decode-failed',
    };
  }
}
