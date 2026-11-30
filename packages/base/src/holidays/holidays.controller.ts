import { Controller, Get } from '@nestjs/common';
import { ROLES, Roles } from '@whitebank/core';
import type { HolidayCalendarDto } from '@whitebank/core';
import { HolidaysService } from './holidays.service';

@Controller('holiday-calendar')
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  /** Read only, any signed-in role: every staff role sees the case timer (ADR-003 R1 keeps every route closed without a token). There is no write route. */
  @Roles(...ROLES)
  @Get()
  current(): Promise<HolidayCalendarDto> {
    return this.holidays.current();
  }
}
