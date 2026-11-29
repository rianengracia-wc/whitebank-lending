import { Injectable } from '@nestjs/common';
import type { DecisionMixReportDto, FunnelReportDto, ReportRange, TurnaroundReportDto } from '@whitebank/core';

/** Frozen skeleton (contracts freeze): empty reports with the final shape; section 3 of tasks.md fills in the queries. */
@Injectable()
export class ReportsService {
  async funnel(range: ReportRange): Promise<FunnelReportDto> {
    const zero = { submitted: 0, referred: 0, approved: 0, declined: 0, booked: 0 };
    return { from: range.from ?? null, to: range.to ?? null, rows: [], totals: zero };
  }

  async turnaround(range: ReportRange): Promise<TurnaroundReportDto> {
    return { from: range.from ?? null, to: range.to ?? null, stages: [] };
  }

  async decisionMix(range: ReportRange): Promise<DecisionMixReportDto> {
    return { from: range.from ?? null, to: range.to ?? null, outcomes: { autoApproved: 0, declined: 0, referred: 0 }, overridden: 0, reasonCodes: [] };
  }
}
