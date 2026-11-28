import { Injectable, NotImplementedException } from '@nestjs/common';
import type { TenantSettingsDto } from '@whitebank/core';

/**
 * Versioned tenant branding and localisation (LND-PLT-003). The highest active version is validated and served; an
 * invalid record yields the default theme. Frozen contract; filled in wave 2 (task 2.3).
 */
@Injectable()
export class TenantSettingsService {
  current(): Promise<TenantSettingsDto> {
    throw new NotImplementedException('Tenant settings are implemented in wave 2.');
  }
}