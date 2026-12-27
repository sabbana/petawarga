import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import type { ObjectStorageProvider } from './object-storage.port';

const SAFE_KEY_PATTERN = /^[a-zA-Z0-9/_.-]+$/;

export interface S3StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

export function validateObjectKey(objectKey: string): string {
  if (
    !objectKey ||
    objectKey.startsWith('/') ||
    objectKey.includes('..') ||
    objectKey.includes('\\') ||
    objectKey.includes('\0') ||
    !SAFE_KEY_PATTERN.test(objectKey)
  ) {
    throw new Error('Invalid object key');
  }
  return objectKey;
}

export function readS3ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): S3StorageConfig {
  const bucket = env.S3_BUCKET?.trim() ?? '';
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim() ?? '';
  const region = env.S3_REGION?.trim() || 'auto';
  const endpoint = env.S3_ENDPOINT?.trim() || undefined;
  const forcePathStyle = env.S3_FORCE_PATH_STYLE === 'true';

  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'PHOTO_STORAGE_BACKEND=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY',
    );
  }

  return {
    bucket,
    region,
    endpoint,
    accessKeyId,
    secretAccessKey,
    forcePathStyle,
  };
}

/**
 * Private S3 / Cloudflare R2 compatible object storage adapter (D21, D28 — never MinIO).
 * Objects are stored privately without public ACLs and served only via authorized API proxy routes.
 */
@Injectable()
export class S3CompatibleStorageProvider implements ObjectStorageProvider {
  private readonly bucket: string;
  private readonly client: S3Client;

  constructor(config: S3StorageConfig, client?: S3Client) {
    this.bucket = config.bucket;
    this.client =
      client ??
      new S3Client({
        region: config.region,
        endpoint: config.endpoint,
        forcePathStyle: config.forcePathStyle,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });
  }

  async putObject(objectKey: string, body: Buffer, contentType: string): Promise<void> {
    const key = validateObjectKey(objectKey);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'private, no-store',
      }),
    );
  }

  async getObject(objectKey: string): Promise<Buffer | null> {
    const key = validateObjectKey(objectKey);
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      if (!response.Body) return null;
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err) {
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata
        ?.httpStatusCode;
      if (code === 'NoSuchKey' || status === 404) {
        return null;
      }
      throw err;
    }
  }

  async deleteObject(objectKey: string): Promise<void> {
    const key = validateObjectKey(objectKey);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}
