import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';

export interface UploadedBrandingImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

const MAX_FILE_SIZE = 3 * 1024 * 1024;
const MAX_DIMENSION = 4096;
const MAX_PIXELS = MAX_DIMENSION * MAX_DIMENSION;

export async function normalizeBrandingImage(
  file: UploadedBrandingImage | undefined,
  kind: 'logo' | 'favicon',
): Promise<{ buffer: Buffer; width: number; height: number }> {
  if (!file?.buffer?.length) {
    throw new BadRequestException({ code: 'BRANDING_IMAGE_REQUIRED', message: 'Select an image file to upload.' });
  }
  if (file.size > MAX_FILE_SIZE || file.buffer.byteLength > MAX_FILE_SIZE) {
    throw new BadRequestException({ code: 'BRANDING_IMAGE_TOO_LARGE', message: 'Branding images must be 3 MB or smaller.' });
  }

  try {
    const input = sharp(file.buffer, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
    const metadata = await input.metadata();
    if (!metadata.format || !['png', 'jpeg', 'webp'].includes(metadata.format)) {
      throw new Error('Only PNG, JPEG, and WebP images are accepted.');
    }
    if (metadata.width == null || metadata.height == null || metadata.width < 1 || metadata.height < 1
      || metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION
      || metadata.width * metadata.height > MAX_PIXELS) {
      throw new Error(`Images must be at most ${MAX_DIMENSION} × ${MAX_DIMENSION} pixels.`);
    }
    if (kind === 'favicon' && (Math.abs(metadata.width - metadata.height) > 1 || metadata.width > 1024)) {
      throw new Error('Favicon images must be square and no larger than 1024 × 1024 pixels.');
    }

    const fit = kind === 'logo' ? { width: 1600, height: 800 } : { width: 256, height: 256 };
    const result = await input.rotate().resize({ ...fit, fit: 'inside', withoutEnlargement: true }).webp({ quality: 86, effort: 4 }).toBuffer({ resolveWithObject: true });
    return { buffer: result.data, width: result.info.width, height: result.info.height };
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException({
      code: 'INVALID_BRANDING_IMAGE',
      message: error instanceof Error ? error.message : 'Image could not be decoded.',
    });
  }
}
