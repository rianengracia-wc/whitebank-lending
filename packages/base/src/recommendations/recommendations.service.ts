import { Injectable, NotImplementedException } from '@nestjs/common';
import type { AuthUser, OverrideReasonDto, RecommendationDto, RecommendationRequest } from '@whitebank/core';

/** A loan officer's recommendation on a referred case (LND-WF-006, LND-AIS-011). Frozen contract; filled in wave 3 (task 4.1). */
@Injectable()
export class RecommendationsService {
  /** Records the one recommendation of a Referred case; the case becomes Recommended. */
  recommend(_applicationId: string, _body: RecommendationRequest, _user: AuthUser): Promise<RecommendationDto> {
    throw new NotImplementedException('Recommendations are implemented in wave 3.');
  }

  /** The recommendation of a case the user may see; null when there is none. */
  get(_applicationId: string, _user: AuthUser): Promise<RecommendationDto | null> {
    throw new NotImplementedException('Recommendations are implemented in wave 3.');
  }

  /** The seeded override reason codes, for the recommendation form. */
  overrideReasons(): Promise<OverrideReasonDto[]> {
    throw new NotImplementedException('Recommendations are implemented in wave 3.');
  }
}