import { Module } from '@nestjs/common';
import { ComplianceModule } from '../compliance/compliance.module';
import { ApplicationsModule } from '../applications';
import { HistoryModule } from '../history';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  imports: [ApplicationsModule, HistoryModule, ComplianceModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
