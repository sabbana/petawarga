import { Inject, Injectable } from '@nestjs/common';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { APP_CONFIG } from '../../common/config/config.module';
import type { AppConfig } from '../../common/config/env';
import type { ObjectStorageProvider } from './object-storage.port';

const SAFE_KEY_PATTERN = /^[a-zA-Z0-9/_.-]+$/;

/**
 * Private non-public filesystem object storage adapter for local dev and CI (D21).
 * Never serves files via static web middleware; all reads pass through authorized API routes.
 */
@Injectable()
export class LocalDiskStorageProvider implements ObjectStorageProvider {
  private readonly baseDir: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const configured = config.photoStorageDir;
    this.baseDir = configured ? resolve(configured) : resolve(process.cwd(), '.private-storage');
  }

  private resolveSafePath(objectKey: string): string {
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

    const fullPath = resolve(this.baseDir, objectKey);
    if (!fullPath.startsWith(`${this.baseDir}${sep}`)) {
      throw new Error('Object key escapes storage root');
    }
    return fullPath;
  }

  async putObject(objectKey: string, body: Buffer, _contentType: string): Promise<void> {
    const target = this.resolveSafePath(objectKey);
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, body, { mode: 0o600 });
  }

  async getObject(objectKey: string): Promise<Buffer | null> {
    const target = this.resolveSafePath(objectKey);
    try {
      return await readFile(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  }

  async deleteObject(objectKey: string): Promise<void> {
    const target = this.resolveSafePath(objectKey);
    await rm(target, { force: true });
  }
}
