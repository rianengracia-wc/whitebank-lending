import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CaseHistoryEntity } from '../entities';
import { HistoryService } from './history.service';
import { HISTORY_SERVICE } from './history.types';

@Module({
  imports: [TypeOrmModule.forFeature([CaseHistoryEntity])],
  providers: [{ provide: HISTORY_SERVICE, useClass: HistoryService }],
  exports: [HISTORY_SERVICE],
})
export class HistoryModule {}
