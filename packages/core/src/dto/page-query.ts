import 'reflect-metadata';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { APPLICATION_STATUSES, type ApplicationStatus } from '../shared/status';
import { PAGE_MAX, TOTAL_COUNT_HEADER, type PageWindow } from '../shared/paging';

/** The optional window of a paged list. A value outside the range, or not an integer, is a 422 naming the field. */
export class PageQuery implements PageWindow {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PAGE_MAX)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  offset?: number;
}

/** `GET /applications`: the window and an optional status (AC-S14A-06). */
export class ApplicationsQuery extends PageQuery {
  @IsOptional()
  @IsIn(APPLICATION_STATUSES)
  status?: ApplicationStatus;
}

/** `GET /rulesets/change-log`: the window and the order, oldest first unless asked otherwise (AC-S14A-25). */
export class ChangeLogQuery extends PageQuery {
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}

/** A response that can carry a header; the Express response satisfies it. */
export interface HeaderSink {
  setHeader(name: string, value: string): unknown;
}

/** States how many rows the caller may see, whatever the window (AC-S14A-01). */
export function sendTotal(res: HeaderSink, total: number): void {
  res.setHeader(TOTAL_COUNT_HEADER, String(total));
}
