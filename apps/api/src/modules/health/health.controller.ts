import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { HealthResponse } from '@petawarga/contracts';
import type { Response } from 'express';
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  live(): HealthResponse {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const isReady = await this.healthService.ready();
    if (!isReady) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return { status: 'unavailable' };
    }
    res.status(HttpStatus.OK);
    return { status: 'ok' };
  }
}
