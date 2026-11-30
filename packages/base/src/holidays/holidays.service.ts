import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { HolidayCalendarDto, HolidayKind } from '@whitebank/core';
import { Repository } from 'typeorm';
import { HolidayCalendarEntity, HolidayEntity } from '../entities';
import { TENANT_ID } from '../seed-data';
import { TenantSettingsService } from '../tenant-settings';

/**
 * The tenant holiday calendar (LND-PLT-005): the highest active version of the tenant's calendar, SIMULATED seed data.
 * The time zone is the tenant setting, so there is one source of it. With no calendar the list is empty and only weekends
 * are skipped (version 0).
 */
@Injectable()
export class HolidaysService {
  constructor(
    @InjectRepository(HolidayCalendarEntity) private readonly calendars: Repository<HolidayCalendarEntity>,
    @InjectRepository(HolidayEntity) private readonly holidays: Repository<HolidayEntity>,
    private readonly settings: TenantSettingsService,
  ) {}

  async current(): Promise<HolidayCalendarDto> {
    const { timeZone } = await this.settings.current();
    const calendar = await this.calendars.findOne({ where: { tenantId: TENANT_ID, active: true }, order: { version: 'DESC' } });
    if (!calendar) return { version: 0, timeZone, simulated: true, holidays: [] };
    const rows = await this.holidays.find({ where: { tenantId: TENANT_ID, calendarVersion: calendar.version }, order: { holidayDate: 'ASC' } });
    return { version: calendar.version, timeZone, simulated: true, holidays: rows.map((r) => ({ date: r.holidayDate, name: r.name, kind: r.kind as HolidayKind })) };
  }
}
