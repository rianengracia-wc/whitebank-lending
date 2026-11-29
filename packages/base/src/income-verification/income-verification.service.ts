import { Injectable } from '@nestjs/common';
import type { DocumentStoredEvent } from '../documents';

/** Reads a stored proof of income with the SIMULATED OCR and records the income check (S5b). Filled in by wave 3. */
@Injectable()
export class IncomeVerificationService {
  async handle(_event: DocumentStoredEvent): Promise<void> {
    // wave 1 skeleton: nothing is read yet
  }
}
