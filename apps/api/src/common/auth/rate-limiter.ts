import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiHttpException } from '../errors/api-error';

interface BucketEntry {
  timestamps: number[];
}

/**
 * Simple bounded in-memory sliding-window rate limiter for Phase 1 single-instance API.
 */
@Injectable()
export class AuthRateLimiter {
  private readonly buckets = new Map<string, BucketEntry>();
  private readonly windowMs = 15 * 60 * 1000;
  private readonly maxAttempts = 60;

  check(key: string, nowMs = Date.now()): void {
    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(key) ?? { timestamps: [] };
    const recent = existing.timestamps.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxAttempts) {
      throw new ApiHttpException(HttpStatus.TOO_MANY_REQUESTS, 'PW-RATE-LIMITED', {
        id: 'Terlalu banyak percobaan, coba lagi nanti',
        en: 'Too many attempts, please try again later',
      });
    }

    recent.push(nowMs);
    this.buckets.set(key, { timestamps: recent });

    // Prevent unbounded growth on many distinct keys.
    if (this.buckets.size > 10000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }
  }
}
