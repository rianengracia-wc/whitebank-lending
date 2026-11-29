import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CloseCaseRequest, DeclineRequest, RecommendationRequest } from './requests';

const fields = async <T extends object>(cls: new () => T, body: unknown) =>
  (await validate(plainToInstance(cls, body) as object)).map((e) => e.property).sort();

const counter = { decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income, short history' };

describe('RecommendationRequest', () => {
  it('accepts a counter-offer with decimal-string money', async () => {
    expect(await fields(RecommendationRequest, counter)).toEqual([]);
  });

  it('rejects money sent as a JSON number, with three decimals, or missing on a counter-offer', async () => {
    expect(await fields(RecommendationRequest, { ...counter, amount: 120000 })).toEqual(['amount']);
    expect(await fields(RecommendationRequest, { ...counter, amount: '120000.123' })).toEqual(['amount']);
    expect(await fields(RecommendationRequest, { ...counter, amount: undefined, tenorMonths: undefined })).toEqual(['amount', 'tenorMonths']);
  });

  it('needs no terms for approve or decline, but always a reason code and a rationale of at least 10 characters', async () => {
    const base = { decision: 'approve', reasonCode: 'OV_OTHER', rationale: 'Documents verified' };
    expect(await fields(RecommendationRequest, base)).toEqual([]);
    expect(await fields(RecommendationRequest, { ...base, reasonCode: '' })).toEqual(['reasonCode']);
    expect(await fields(RecommendationRequest, { ...base, rationale: 'too short' })).toEqual(['rationale']);
    expect(await fields(RecommendationRequest, { ...base, decision: 'maybe' })).toEqual(['decision']);
  });
});

describe('DeclineRequest', () => {
  it('needs a reason code and a rationale', async () => {
    expect(await fields(DeclineRequest, { reasonCode: 'OV_OTHER', rationale: 'Income cannot be verified' })).toEqual([]);
    expect(await fields(DeclineRequest, {})).toEqual(['rationale', 'reasonCode']);
  });
});
describe('CloseCaseRequest', () => {
  it('AC-S2B-05 needs a reason of 1 to 500 characters that is not blank', async () => {
    expect(await fields(CloseCaseRequest, { reason: 'Borrower changed their mind' })).toEqual([]);
    expect(await fields(CloseCaseRequest, { reason: 'x'.repeat(500) })).toEqual([]);
    for (const reason of [undefined, '', '   ', '\n\t', 'x'.repeat(501), 42]) expect(await fields(CloseCaseRequest, { reason })).toEqual(['reason']);
  });
});
