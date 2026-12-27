import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import {
  readS3ConfigFromEnv,
  S3CompatibleStorageProvider,
  validateObjectKey,
} from '../src/modules/photos/s3-storage.provider';

describe('S3 / Cloudflare R2 compatible storage adapter (D21, D28)', () => {
  it('validates required env config and rejects unsafe object keys', () => {
    expect(() => readS3ConfigFromEnv({})).toThrow(/S3_BUCKET/);
    expect(
      readS3ConfigFromEnv({
        S3_BUCKET: 'pw-private',
        S3_ACCESS_KEY_ID: 'synth-key',
        S3_SECRET_ACCESS_KEY: 'synth-secret',
        S3_ENDPOINT: 'https://r2.example.test',
      }),
    ).toMatchObject({
      bucket: 'pw-private',
      region: 'auto',
      endpoint: 'https://r2.example.test',
      forcePathStyle: false,
    });

    expect(() => validateObjectKey('../escape.jpg')).toThrow();
    expect(() => validateObjectKey('/leading.jpg')).toThrow();
    expect(() => validateObjectKey('a\\b.jpg')).toThrow();
    expect(validateObjectKey('workspaces/abc/houses/def/photo.jpg')).toBe(
      'workspaces/abc/houses/def/photo.jpg',
    );
  });

  it('sends private Put/Get/Delete commands and maps NoSuchKey to null', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({
        Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
      })
      .mockRejectedValueOnce(Object.assign(new Error('missing'), { name: 'NoSuchKey' }))
      .mockResolvedValueOnce({});

    const provider = new S3CompatibleStorageProvider(
      {
        bucket: 'pw-private',
        region: 'auto',
        accessKeyId: 'synth',
        secretAccessKey: 'synth',
      },
      { send } as unknown as S3Client,
    );

    const key = 'workspaces/w1/houses/h1/p1.jpg';
    await provider.putObject(key, Buffer.from([1, 2, 3]), 'image/jpeg');
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(PutObjectCommand);
    expect(send.mock.calls[0]?.[0].input).toMatchObject({
      Bucket: 'pw-private',
      Key: key,
      ContentType: 'image/jpeg',
      CacheControl: 'private, no-store',
    });

    const data = await provider.getObject(key);
    expect(send.mock.calls[1]?.[0]).toBeInstanceOf(GetObjectCommand);
    expect(data).toEqual(Buffer.from([1, 2, 3]));

    const missing = await provider.getObject(key);
    expect(missing).toBeNull();

    await provider.deleteObject(key);
    expect(send.mock.calls[3]?.[0]).toBeInstanceOf(DeleteObjectCommand);
  });
});
