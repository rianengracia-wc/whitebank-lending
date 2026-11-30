import { Module } from '@nestjs/common';
import { HistoryModule } from '../history';
import { CLOCK, systemClock } from './clock';
import { ExpiryService } from './expiry.service';

/** The expiry sweep alone, so the modules that read cases can import it without a cycle through ClosureModule. */
@Module({
  imports: [HistoryModule],
  providers: [ExpiryService, { provide: CLOCK, useValue: systemClock }],
  exports: [ExpiryService],
})
export class ExpiryModule {}
