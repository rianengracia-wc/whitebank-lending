import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '@whitebank/core';
import type { CollectionsPerformanceDto, DecisionMixReportDto, FunnelReportDto, TurnaroundReportDto } from '@whitebank/core';
import { ReportsService } from './reports.service';

/** Read-only reports for the loan ops supervisor (ADR-003 R1). GET only: there is no write route. */
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Roles('loan_ops_supervisor')
  @Get('funnel')
  funnel(@Query('from') from?: string, @Query('to') to?: string): Promise<FunnelReportDto> {
    return this.reports.funnel({ from, to });
  }

  @Roles('loan_ops_supervisor')
  @Get('turnaround')
  turnaround(@Query('from') from?: string, @Query('to') to?: string): Promise<TurnaroundReportDto> {
    return this.reports.turnaround({ from, to });
  }

  @Roles('loan_ops_supervisor')
  @Get('decision-mix')
  decisionMix(@Query('from') from?: string, @Query('to') to?: string): Promise<DecisionMixReportDto> {
    return this.reports.decisionMix({ from, to });
  }

  @Roles('loan_ops_supervisor')
  @Get('collections-performance')
  collectionsPerformance(@Query('from') from?: string, @Query('to') to?: string): Promise<CollectionsPerformanceDto> {
    return this.reports.collectionsPerformance({ from, to });
  }
}
