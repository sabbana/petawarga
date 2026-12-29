import { MAX_PHOTO_BYTES, type PhotoContentType } from '@petawarga/contracts';
import type { Metadata, OutputInfo } from 'sharp';

type SharpFn = (typeof import('sharp'))['default'];
let cachedSharpPromise: Promise<SharpFn> | null = null;

/**
 * Lazy-loads sharp (native libvips binding) on first photo upload instead of API cold start.
 */
async function loadSharp(): Promise<SharpFn> {
  if (!cachedSharpPromise) {
    cachedSharpPromise = import('sharp').then((mod) =>
      typeof mod === 'function' ? (mod as unknown as SharpFn) : mod.default,
    );
  }
  return cachedSharpPromise;
}

export interface SanitizedImage {
  buffer: Buffer;
  contentType: PhotoContentType;
  extension: 'jpg' | 'png' | 'webp';
  width: number;
  height: number;
  byteSize: number;
}

export class ImageSanitizationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const MAX_INPUT_PIXELS = 25_000_000;
const MAX_DIMENSION_PX = 2048;

export function detectImageMagicBytes(buffer: Buffer): PhotoContentType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Validates magic bytes + actual decoded image pixels and re-encodes via sharp
 * without copying EXIF/GPS/XMP/IPTC metadata (BR-12).
 */
export async function sanitizeAndStripImage(input: Buffer): Promise<SanitizedImage> {
  if (!input || input.length === 0) {
    throw new ImageSanitizationError('PW-PHOTO-EMPTY', 'Empty image file');
  }
  if (input.length > MAX_PHOTO_BYTES) {
    throw new ImageSanitizationError('PW-PHOTO-TOO-LARGE', 'Image exceeds 4 MB limit');
  }

  const detected = detectImageMagicBytes(input);
  if (!detected) {
    throw new ImageSanitizationError(
      'PW-PHOTO-INVALID-TYPE',
      'Only valid JPEG, PNG, or WebP images are accepted',
    );
  }

  const sharp = await loadSharp();

  let metadata: Metadata;
  try {
    metadata = await sharp(input, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    }).metadata();
  } catch {
    throw new ImageSanitizationError('PW-PHOTO-CORRUPT', 'Image could not be decoded safely');
  }

  if (metadata.format !== 'jpeg' && metadata.format !== 'png' && metadata.format !== 'webp') {
    throw new ImageSanitizationError(
      'PW-PHOTO-INVALID-TYPE',
      'Only JPEG, PNG, or WebP formats are allowed',
    );
  }

  // Auto-orient into pixels first, then re-encode without calling .withMetadata() so EXIF/GPS/XMP/IPTC are stripped.
  const base = sharp(input, {
    limitInputPixels: MAX_INPUT_PIXELS,
    failOn: 'error',
  })
    .rotate()
    .resize({
      width: MAX_DIMENSION_PX,
      height: MAX_DIMENSION_PX,
      fit: 'inside',
      withoutEnlargement: true,
    });

  let output: { data: Buffer; info: OutputInfo };
  let contentType: PhotoContentType;
  let extension: 'jpg' | 'png' | 'webp';

  try {
    if (metadata.format === 'jpeg') {
      output = await base.jpeg({ quality: 85, mozjpeg: true }).toBuffer({ resolveWithObject: true });
      contentType = 'image/jpeg';
      extension = 'jpg';
    } else if (metadata.format === 'png') {
      output = await base.png({ compressionLevel: 8 }).toBuffer({ resolveWithObject: true });
      contentType = 'image/png';
      extension = 'png';
    } else {
      output = await base.webp({ quality: 85 }).toBuffer({ resolveWithObject: true });
      contentType = 'image/webp';
      extension = 'webp';
    }
  } catch {
    throw new ImageSanitizationError('PW-PHOTO-CORRUPT', 'Image re-encoding failed');
  }

  if (output.data.length === 0 || output.data.length > MAX_PHOTO_BYTES) {
    throw new ImageSanitizationError('PW-PHOTO-TOO-LARGE', 'Processed image exceeds 4 MB limit');
  }

  return {
    buffer: output.data,
    contentType,
    extension,
    width: output.info.width,
    height: output.info.height,
    byteSize: output.data.length,
  };
}
