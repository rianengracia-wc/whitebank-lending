import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { CurrentUser, PageQuery, Roles, sendTotal } from '@whitebank/core';
import type {
  AuthUser,
  HeaderSink,
  CollectionCaseDetailDto,
  CollectionQueueDto,
  CollectionsOverviewDto,
  FeedLoadResultDto,
  LogContactBody,
} from '@whitebank/core';
import { CollectionsService } from './collections.service';

/** The Collections role only (ADR-003 R1, AC-S8A-18). Every answer is simulated data and says so. */
@Controller('collections')
export class CollectionsController {
  constructor(private readonly collections: CollectionsService) {}

  @Roles('collections')
  @Post('feed/load')
  load(@CurrentUser() user: AuthUser): Promise<FeedLoadResultDto> {
    return this.collections.loadFeedFor(user);
  }

  @Roles('collections')
  @Get('overview')
  overview(): Promise<CollectionsOverviewDto> {
    return this.collections.overview();
  }

  @Roles('collections')
  @Get('queue')
  async queue(@Query('bucket') bucket: string | undefined, @Query() page: PageQuery, @Res({ passthrough: true }) res: HeaderSink): Promise<CollectionQueueDto> {
    const { rows, total } = await this.collections.queuePage(bucket, page);
    sendTotal(res, total);
    return { simulated: true, items: rows };
  }

  @Roles('collections')
  @Get('cases/:id')
  detail(@Param('id') id: string): Promise<CollectionCaseDetailDto> {
    return this.collections.detail(id);
  }

  @Roles('collections')
  @Post('cases/:id/contacts')
  logContact(@Param('id') id: string, @Body() body: LogContactBody, @CurrentUser() user: AuthUser): Promise<CollectionCaseDetailDto> {
    return this.collections.logContact(id, body, user);
  }
}
