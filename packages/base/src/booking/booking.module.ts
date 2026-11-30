import { Module } from '@nestjs/common';
import { ComplianceModule } from '../compliance/compliance.module';
import { ConsentsModule } from '../consents/consents.module';
import { ApplicationsModule } from '../applications';
import { ExpiryModule } from '../closure/expiry.module';
import { HistoryModule } from '../history/history.module';
import { SimulatorsModule } from '../simulators/simulators.module';
import { BookingController } from './booking.controller';
import { BookingQueueController } from './booking-queue.controller';
import { BookingReconciliationService } from './booking-reconciliation.service';
import { BookingService } from './booking.service';

@Module({
  imports: [ExpiryModule, ApplicationsModule, HistoryModule, SimulatorsModule, ComplianceModule, ConsentsModule],
  controllers: [BookingController, BookingQueueController],
  providers: [BookingService, BookingReconciliationService],
  exports: [BookingService],
})
export class BookingModule {}
