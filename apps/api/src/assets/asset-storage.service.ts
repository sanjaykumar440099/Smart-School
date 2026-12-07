import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, Logger } from '@nestjs/common';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

export interface StoredAsset {
  body: Buffer;
  contentType: string;
}

const ASSET_KEY_PATTERN = /^schools\/[0-9a-f-]{36}\/branding\/(?:logo|favicon)-[0-9a-f-]{36}\.webp$/;

@Injectable()
export class AssetStorageService {
  private readonly logger = new Logger(AssetStorageService.name);
  private readonly driver = process.env.ASSET_STORAGE_DRIVER ?? 'local';
  private readonly localRoot = resolve(process.cwd(), process.env.ASSET_LOCAL_DIRECTORY ?? '../../.local-assets');
  private readonly bucket = process.env.S3_BUCKET;
  private readonly client: S3Client | null;

  constructor() {
    if (this.driver !== 'local' && this.driver !== 's3') {
      throw new Error('ASSET_STORAGE_DRIVER must be local or s3.');
    }
    if (process.env.NODE_ENV === 'production' && this.driver !== 's3') {
      throw new Error('Production requires S3-compatible asset storage.');
    }
    if (this.driver === 's3') {
      if (!this.bucket || !process.env.PUBLIC_ASSET_BASE_URL) {
        throw new Error('S3_BUCKET and PUBLIC_ASSET_BASE_URL are required for S3 asset storage.');
      }
      if (Boolean(process.env.S3_ACCESS_KEY_ID) !== Boolean(process.env.S3_SECRET_ACCESS_KEY)) {
        throw new Error('Set both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or use the runtime credential provider.');
      }
      const endpoint = process.env.S3_ENDPOINT;
      this.client = new S3Client({
        region: process.env.S3_REGION ?? 'us-east-1',
        ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
        ...(process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
          ? { credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } }
          : {}),
      });
    } else {
      this.client = null;
    }
  }

  async put(key: string, body: Buffer): Promise<void> {
    this.assertKey(key);
    if (this.client && this.bucket) {
      await this.client.send(new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=31536000, immutable',
      }));
      return;
    }

    const path = this.localPath(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body, { flag: 'wx', mode: 0o600 });
  }

  async get(key: string): Promise<StoredAsset> {
    this.assertKey(key);
    if (this.client && this.bucket) {
      const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      if (!result.Body) throw new Error('Asset object has an empty body.');
      return { body: Buffer.from(await result.Body.transformToByteArray()), contentType: result.ContentType ?? 'image/webp' };
    }
    return { body: await readFile(this.localPath(key)), contentType: 'image/webp' };
  }

  async delete(key: string): Promise<void> {
    this.assertKey(key);
    if (this.client && this.bucket) {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
      return;
    }
    try {
      await unlink(this.localPath(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  logCleanupFailure(key: string): void {
    this.logger.warn(`Could not remove a superseded branding asset: ${key}`);
  }

  private assertKey(key: string): void {
    if (!ASSET_KEY_PATTERN.test(key)) throw new Error('Invalid tenant branding asset key.');
  }

  private localPath(key: string): string {
    const path = resolve(this.localRoot, ...key.split('/'));
    const withinRoot = relative(this.localRoot, path);
    if (!withinRoot || withinRoot.startsWith('..') || isAbsolute(withinRoot)) {
      throw new Error('Asset key resolves outside local storage.');
    }
    return path;
  }
}
