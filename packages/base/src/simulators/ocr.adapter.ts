import { Inject, Injectable } from '@nestjs/common';
import type { OcrPort, OcrRequest, OcrResult } from '@whitebank/contracts';
import { parseIncomeLine } from '../income-verification/rules';
import { misbehave } from './adapters';
import { SimulatorSwitches } from './switches';

/**
 * The SIMULATED OCR (S5b): reads the first `MONTHLY-INCOME:` line of the file; the `ocr` switch makes it fail like the
 * other adapters. Never logs the bytes or the figure.
 */
@Injectable()
export class SimulatedOcr implements OcrPort {
  constructor(@Inject(SimulatorSwitches) private readonly switches: SimulatorSwitches) {}

  async extract(content: Uint8Array, _request: OcrRequest): Promise<OcrResult> {
    if ((await misbehave(this.switches, 'ocr')) === 'malformed') return 'not an ocr result' as unknown as OcrResult;
    return {
      documentType: 'proof_of_income',
      statedMonthlyIncome: parseIncomeLine(Buffer.from(content).toString('latin1')),
      simulated: true,
    };
  }
}
