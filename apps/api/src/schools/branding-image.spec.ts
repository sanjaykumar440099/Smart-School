import sharp from 'sharp';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { normalizeBrandingImage } from './branding-image.js';

describe('normalizeBrandingImage', () => {
  it('decodes and normalizes a supported image to WebP', async () => {
    const buffer = await sharp({
      create: { width: 32, height: 16, channels: 4, background: '#4267d5' },
    }).png().toBuffer();

    const result = await normalizeBrandingImage({ buffer, size: buffer.length, mimetype: 'image/png' }, 'logo');
    const metadata = await sharp(result.buffer).metadata();
    expect(metadata.format).toBe('webp');
    expect(result.width).toBe(32);
    expect(result.height).toBe(16);
  });

  it('rejects a file that is not a supported decoded image', async () => {
    const buffer = Buffer.from('not an image');
    await expect(normalizeBrandingImage({ buffer, size: buffer.length, mimetype: 'image/png' }, 'logo'))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an image that is too large', async () => {
    const buffer = Buffer.alloc(3 * 1024 * 1024 + 1);
    await expect(normalizeBrandingImage({ buffer, size: buffer.length, mimetype: 'image/png' }, 'logo'))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});
