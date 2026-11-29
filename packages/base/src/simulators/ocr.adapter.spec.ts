import { PortMalformedError, parseOcrResult } from '@whitebank/contracts';
import type { OcrRequest } from '@whitebank/contracts';
import { SimulatedOcr } from './ocr.adapter';
import { SimulatorSwitches } from './switches';

const REQUEST: OcrRequest = { documentType: 'proof_of_income', mediaType: 'text/plain' };
const switches = new SimulatorSwitches();
const ocr = new SimulatedOcr(switches);
const pending = (p: Promise<unknown>) => Promise.race([p.then(() => 'answered'), new Promise((r) => setTimeout(() => r('pending'), 30))]);

describe('SimulatedOcr (AC-S5B-08)', () => {
  afterEach(() => switches.reset());

  it('AC-S5B-08 reads the stated income and labels the result simulated', async () => {
    const r = await ocr.extract(Buffer.from('Payslip\nMONTHLY-INCOME: 85,000.5\n'), REQUEST);
    expect(r).toEqual({ documentType: 'proof_of_income', statedMonthlyIncome: '85000.50', simulated: true });
    expect(parseOcrResult(r)).toBe(r);
  });

  it('AC-S5B-08 gives a null income when nothing is readable', async () => {
    expect(await ocr.extract(Buffer.from([0xff, 0x00, 0x41]), REQUEST)).toMatchObject({ statedMonthlyIncome: null, simulated: true });
  });

  it('AC-S5B-08 outage throws at once', async () => {
    switches.set('ocr', 'outage');
    await expect(ocr.extract(Buffer.from('x'), REQUEST)).rejects.toThrow(/down/);
  });

  it('AC-S5B-08 timeout never answers', async () => {
    switches.set('ocr', 'timeout');
    expect(await pending(ocr.extract(Buffer.from('x'), REQUEST))).toBe('pending');
  });

  it('AC-S5B-08 malformed fails the contract validator', async () => {
    switches.set('ocr', 'malformed');
    const reply = await ocr.extract(Buffer.from('x'), REQUEST);
    expect(typeof reply).toBe('string');
    expect(() => parseOcrResult(reply)).toThrow(PortMalformedError);
  });
});
