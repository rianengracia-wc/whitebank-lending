import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { PageQuery, Roles, sendTotal } from '@whitebank/core';
import type { ComplianceDetailDto, ComplianceRowDto, HeaderSink } from '@whitebank/core';
import { ComplianceService } from './compliance.service';

/** Compliance only (ADR-003 R1). The service decides what is escalated. */
@Controller()
export class ComplianceController {
  constructor(private readonly compliance: ComplianceService) {}

  @Roles('compliance')
  @Get('queues/compliance')
  async queue(@Query() page: PageQuery, @Res({ passthrough: true }) res: HeaderSink): Promise<ComplianceRowDto[]> {
    const { rows, total } = await this.compliance.queuePage(page);
    sendTotal(res, total);
    return rows;
  }

  @Roles('compliance')
  @Get('applications/:id/compliance')
  detail(@Param('id') id: string): Promise<ComplianceDetailDto> {
    return this.compliance.detail(id);
  }
}
