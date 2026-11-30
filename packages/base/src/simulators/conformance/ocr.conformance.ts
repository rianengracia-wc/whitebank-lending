import { parseOcrResult } from '@whitebank/contracts';
import type { OcrPort, OcrRequest } from '@whitebank/contracts';
import { Check, ConformanceFactory, ConformanceHarness, failureOf, quick, register } from './harness';

const REQUEST: OcrRequest = { documentType: 'proof_of_income', mediaType: 'text/plain' };

/** Written against the port contract and its validator only, so a real OCR adapter can run it too. */
export const ocrChecks = (h: ConformanceHarness<OcrPort>): Check[] => {
  const extract = () => quick.call('ocr', () => h.port.extract(Buffer.from('MONTHLY-INCOME: 85,000.00'), REQUEST), parseOcrResult);
  return [
    ['AC-S5B-08 a readable file gives the stated income, matches the contract and is labelled simulated', async () => {
      const r = await h.port.extract(Buffer.from('MONTHLY-INCOME: 85,000.00'), REQUEST);
      expect(parseOcrResult(r)).toBe(r);
      expect(r).toMatchObject({ documentType: 'proof_of_income', statedMonthlyIncome: '85000.00', simulated: true });
    }],
    ['AC-S5B-08 a file with no figure gives a null income that still matches the contract', async () => {
      const r = await h.port.extract(Buffer.from('hello'), REQUEST);
      expect(parseOcrResult(r)).toBe(r);
      expect(r).toMatchObject({ statedMonthlyIncome: null, simulated: true });
    }],
    ['AC-S5B-08 an outage is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('outage');
      expect(await failureOf('ocr', extract())).toMatchObject({ cause: 'outage', attempts: 3 });
    }],
    ['AC-S5B-08 a timeout is reported as unavailable after 3 attempts', async () => {
      if (!h.setMode) return;
      h.setMode('timeout');
      expect(await failureOf('ocr', extract())).toMatchObject({ cause: 'timeout', attempts: 3 });
    }],
    ['AC-S5B-08 a malformed reply is reported as unavailable after 1 attempt with the raw reply', async () => {
      if (!h.setMode) return;
      h.setMode('malformed');
      const e = await failureOf('ocr', extract());
      expect(e).toMatchObject({ cause: 'malformed', attempts: 1 });
      expect(e.raw).toBeDefined();
    }],
  ];
};

export const runOcrConformance = (factory: ConformanceFactory<OcrPort>): void => register('OCR conformance', factory, ocrChecks);
