import { Inject, Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';

export const READINESS_PROBE = Symbol('READINESS_PROBE');

export type ReadinessProbeFn = () => Promise<boolean>;

@Injectable()
export class HealthService {
  constructor(
    @Optional() private readonly dataSource?: DataSource,
    @Optional() @Inject(READINESS_PROBE) private readonly customProbe?: ReadinessProbeFn,
  ) {}

  async ready(): Promise<boolean> {
    if (this.customProbe) {
      try {
        return await this.customProbe();
      } catch {
        return false;
      }
    }

    if (!this.dataSource || !this.dataSource.isInitialized) {
      return false;
    }

    try {
      await this.dataSource.query('SELECT postgis_full_version()');
      return true;
    } catch {
      return false;
    }
  }
}
