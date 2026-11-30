import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentUser, CASE_ROLES, RecommendationRequest, Roles } from '@whitebank/core';
import type { AuthUser, OverrideReasonDto, RecommendationDto } from '@whitebank/core';
import { RecommendationsService } from './recommendations.service';

@Controller()
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Roles('loan_officer')
  @Post('applications/:id/recommendation')
  recommend(@Param('id') id: string, @Body() body: RecommendationRequest, @CurrentUser() user: AuthUser): Promise<RecommendationDto> {
    return this.recommendations.recommend(id, body, user);
  }

  /** Any signed-in role; the service applies the case visibility rule. */
  @Roles(...CASE_ROLES)
  @Get('applications/:id/recommendation')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<RecommendationDto | null> {
    return this.recommendations.get(id, user);
  }

  @Roles('loan_officer', 'approver')
  @Get('override-reasons')
  overrideReasons(): Promise<OverrideReasonDto[]> {
    return this.recommendations.overrideReasons();
  }
}