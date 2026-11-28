import { Module } from '@nestjs/common';
import { HistoryModule } from '../history/history.module';
import { SimulatorsModule } from '../simulators/simulators.module';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';

@Module({
  imports: [HistoryModule, SimulatorsModule],
  controllers: [BookingController],
  providers: [BookingService],
  exports: [BookingService],
})
export class BookingModule {}
