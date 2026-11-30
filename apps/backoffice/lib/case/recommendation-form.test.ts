import { describe, expect, it } from 'vitest';
import { ApiError } from '../api';
import { declineSchema, placeDeclineError, placeRecommendationError, recommendationSchema, toNewDecline, toNewRecommendation } from './recommendation-form';

const counter = { decision: 'counter_offer', amount: '120000.00', tenorMonths: '36', reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income, short file' };
const issues = (input: unknown) => {
  const r = recommendationSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0])).sort();
};

describe('recommendationSchema', () => {
  it('AC-F2-09 accepts a counter-offer and needs terms only for a counter-offer', () => {
    expect(issues(counter)).toEqual([]);
    expect(issues({ ...counter, decision: 'approve', amount: '', tenorMonths: '' })).toEqual([]);
    expect(issues({ ...counter, amount: '120000.123', tenorMonths: '2.5' })).toEqual(['amount', 'tenorMonths']);
  });

  it('AC-F2-10 needs a reason and a rationale of at least 10 characters', () => {
    expect(issues({ ...counter, reasonCode: '' })).toEqual(['reasonCode']);
    expect(issues({ ...counter, rationale: 'too short' })).toEqual(['rationale']);
    expect(issues({ ...counter, decision: undefined })).toEqual(['decision']);
  });
});

describe('request bodies and API errors', () => {
  it('AC-F2-09 sends money as a string and the tenor as a number, only for a counter-offer', () => {
    const parsed = recommendationSchema.parse(counter);
    expect(toNewRecommendation(parsed)).toEqual({ decision: 'counter_offer', amount: '120000.00', tenorMonths: 36, reasonCode: 'OV_MITIGATING_FACTORS', rationale: 'Stable income, short file' });
    expect(toNewRecommendation(recommendationSchema.parse({ ...counter, decision: 'decline' }))).not.toHaveProperty('amount');
  });

  it('AC-F2-10 puts the API field errors beside their fields and everything else in one message', () => {
    const e = new ApiError(422, 'Invalid', { amount: 'Above the product limit', reasonCode: 'Unknown reason' });
    expect(placeRecommendationError(e)).toEqual({ fields: [['amount', 'Above the product limit'], ['reasonCode', 'Unknown reason']], message: null });
    expect(placeRecommendationError(new ApiError(409, 'This case already has a recommendation.'))).toEqual({ fields: [], message: 'This case already has a recommendation.' });
  });

  it('AC-F2-17 a decline needs a reason and a rationale', () => {
    expect(declineSchema.safeParse({ reasonCode: '', rationale: 'short' }).success).toBe(false);
    expect(toNewDecline(declineSchema.parse({ reasonCode: 'OV_OTHER', rationale: '  Income cannot be verified  ' }))).toEqual({ reasonCode: 'OV_OTHER', rationale: 'Income cannot be verified' });
    expect(placeDeclineError(new ApiError(422, 'Invalid', { rationale: 'Too short' })).fields).toEqual([['rationale', 'Too short']]);
  });
});
describe('declineHint', () => {
  it('names what is still missing', async () => {
    const { declineHint } = await import('./recommendation-form');
    expect(declineHint('', 'short')).toBe('To decline, choose a reason and write a rationale of at least 10 characters.');
    expect(declineHint('X', 'long enough text')).toBeNull();
  });
});
