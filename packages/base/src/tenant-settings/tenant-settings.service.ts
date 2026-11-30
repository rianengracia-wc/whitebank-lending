import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DEFAULT_TENANT_SETTINGS, resolveTenantSettings, validateTenantSettings } from '@whitebank/core';
import type { DateStyle, TenantSettingsDto, ThemeColours } from '@whitebank/core';
import { Repository } from 'typeorm';
import { TenantSettingsEntity } from '../entities';
import { TENANT_ID } from '../seed-data';

/**
 * Versioned tenant branding and localisation (LND-PLT-003). The highest active version is validated and served; an
 * invalid or missing record yields the default theme and the failed check names are logged, never the values.
 */
@Injectable()
export class TenantSettingsService {
  private readonly logger = new Logger(TenantSettingsService.name);

  constructor(@InjectRepository(TenantSettingsEntity) private readonly rows: Repository<TenantSettingsEntity>) {}

  async current(): Promise<TenantSettingsDto> {
    const row = await this.rows.findOne({ where: { tenantId: TENANT_ID, active: true }, order: { version: 'DESC' } });
    if (!row) {
      this.logger.warn('No active tenant settings: serving the default theme.');
      return DEFAULT_TENANT_SETTINGS;
    }
    const candidate: TenantSettingsDto = {
      version: row.version,
      productName: row.productName,
      logoUrl: row.logoUrl,
      theme: row.theme as unknown as ThemeColours,
      locale: row.locale,
      currency: row.currency,
      dateStyle: row.dateStyle as DateStyle,
      timeZone: row.timeZone,
    };
    const check = validateTenantSettings(candidate);
    if (!check.ok) this.logger.warn(`Tenant settings version ${row.version} failed checks (${check.failed.join(', ')}): serving the default theme.`);
    return resolveTenantSettings(candidate);
  }
}
