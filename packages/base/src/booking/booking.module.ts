import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications';
import { HistoryModule } from '../history/history.module';
import { SimulatorsModule } from '../simulators/simulators.module';
import { BookingController } from './booking.controller';
import { BookingQueueController } from './booking-queue.controller';
import { BookingService } from './booking.service';

@Module({
  imports: [ApplicationsModule, HistoryModule, SimulatorsModule],
  controllers: [BookingController, BookingQueueController],
  providers: [BookingService],
  exports: [BookingService],
})
export class BookingModule {}
