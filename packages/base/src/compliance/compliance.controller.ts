import { Controller, Get, Param } from '@nestjs/common';
import { Roles } from '@whitebank/core';
import type { ComplianceDetailDto, ComplianceRowDto } from '@whitebank/core';
import { ComplianceService } from './compliance.service';

/** Compliance only (ADR-003 R1). The service decides what is escalated. */
@Controller()
export class ComplianceController {
  constructor(private readonly compliance: ComplianceService) {}

  @Roles('compliance')
  @Get('queues/compliance')
  queue(): Promise<ComplianceRowDto[]> {
    return this.compliance.queue();
  }

  @Roles('compliance')
  @Get('applications/:id/compliance')
  detail(@Param('id') id: string): Promise<ComplianceDetailDto> {
    return this.compliance.detail(id);
  }
}
