import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { BookingReconciliationDto } from '@whitebank/core';
import { DataSource } from 'typeorm';

/** The booking reconciliation report: a read-only consistency check over our own records (A-S6C-1). Implemented in wave 2. */
@Injectable()
export class BookingReconciliationService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  report(): Promise<BookingReconciliationDto> {
    void this.dataSource;
    return Promise.reject(new Error('BookingReconciliationService.report is not implemented yet'));
  }
}
