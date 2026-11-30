import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../closure/clock';
import { HolidaysModule } from '../holidays';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [HolidaysModule],
  controllers: [ReportsController],
  providers: [ReportsService, { provide: CLOCK, useValue: systemClock }],
})
export class ReportsModule {}
