import { MAX_PHOTO_BYTES } from '@petawarga/contracts';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  ImageSanitizationError,
  sanitizeAndStripImage,
} from '../src/modules/photos/image-sanitizer';

describe('image sanitizer (BR-12)', () => {
  it('rejects SVG, HTML, text renamed to jpg, empty, corrupt, and oversized buffers', async () => {
    await expect(sanitizeAndStripImage(Buffer.alloc(0))).rejects.toThrow(ImageSanitizationError);

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(sanitizeAndStripImage(svg)).rejects.toMatchObject({
      code: 'PW-PHOTO-INVALID-TYPE',
    });

    const html = Buffer.from('<html><body>not an image</body></html>');
    await expect(sanitizeAndStripImage(html)).rejects.toMatchObject({
      code: 'PW-PHOTO-INVALID-TYPE',
    });

    // Valid PNG magic header followed by garbage bytes
    const corruptPng = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from('corrupt-payload-data-12345'),
    ]);
    await expect(sanitizeAndStripImage(corruptPng)).rejects.toMatchObject({
      code: 'PW-PHOTO-CORRUPT',
    });

    const oversized = Buffer.alloc(MAX_PHOTO_BYTES + 1, 0xff);
    await expect(sanitizeAndStripImage(oversized)).rejects.toMatchObject({
      code: 'PW-PHOTO-TOO-LARGE',
    });
  });

  it('strips EXIF metadata including GPS tags and normalizes JPEG/PNG/WebP uploads to WebP', async () => {
    const jpegWithExif = await sharp({
      create: { width: 16, height: 12, channels: 3, background: { r: 40, g: 120, b: 80 } },
    })
      .jpeg()
      .withExif({
        IFD0: { Make: 'SynthCam', Model: 'UnitTest' },
        IFD3: { GPSLatitudeRef: 'S', GPSLongitudeRef: 'E' },
      })
      .toBuffer();

    const beforeMeta = await sharp(jpegWithExif).metadata();
    expect(beforeMeta.exif).toBeDefined();

    const sanitized = await sanitizeAndStripImage(jpegWithExif);
    expect(sanitized.contentType).toBe('image/webp');
    expect(sanitized.extension).toBe('webp');
    expect(sanitized.width).toBe(16);
    expect(sanitized.height).toBe(12);

    const afterMeta = await sharp(sanitized.buffer).metadata();
    expect(afterMeta.format).toBe('webp');
    expect(afterMeta.exif).toBeUndefined();

    const png = await sharp({
      create: { width: 10, height: 10, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 0.5 } },
    })
      .png()
      .toBuffer();
    const outPng = await sanitizeAndStripImage(png);
    expect(outPng.contentType).toBe('image/webp');
    expect(outPng.extension).toBe('webp');
    expect((await sharp(outPng.buffer).metadata()).format).toBe('webp');

    const webp = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 90, g: 50, b: 10 } },
    })
      .webp()
      .toBuffer();
    const outWebp = await sanitizeAndStripImage(webp);
    expect(outWebp.contentType).toBe('image/webp');
    expect(outWebp.extension).toBe('webp');
  });
});
