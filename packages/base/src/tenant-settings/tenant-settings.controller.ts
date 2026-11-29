import { Controller, Get } from '@nestjs/common';
import { ROLES, Roles } from '@whitebank/core';
import type { TenantSettingsDto } from '@whitebank/core';
import { TenantSettingsService } from './tenant-settings.service';

@Controller('tenant-config')
export class TenantSettingsController {
  constructor(private readonly settings: TenantSettingsService) {}

  /** Branding and formatting only. Any signed-in role: ADR-003 R1 keeps every route closed except health and sign-in. */
  @Roles(...ROLES)
  @Get()
  current(): Promise<TenantSettingsDto> {
    return this.settings.current();
  }
}