import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '@whitebank/core';
import type {
  AuthUser,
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
  queue(@Query('bucket') bucket?: string): Promise<CollectionQueueDto> {
    return this.collections.queue(bucket);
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
