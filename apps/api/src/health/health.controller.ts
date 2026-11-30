import { Controller, Get, Res } from '@nestjs/common';
import { Public } from '@whitebank/core';
import type { Response } from 'express';
import { HealthService } from './health.service';

// Open on purpose (ADR-003 R1 exemption for the health probe), marked with @Public() like the sign-in route.
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  async get(@Res({ passthrough: true }) res: Response) {
    const up = await this.health.isDatabaseUp();
    res.status(up ? 200 : 503);
    return up ? { status: 'ok', database: 'up' } : { status: 'degraded', database: 'down' };
  }
}
