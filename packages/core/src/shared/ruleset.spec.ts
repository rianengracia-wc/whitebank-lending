import { DEFAULT_OFFER_VALIDITY_DAYS, offerExpiry } from './ruleset';

describe('offerExpiry', () => {
  const from = new Date('2026-11-29T10:00:00.000Z');

  it('AC-S2B-13 adds the validity in whole days, to the millisecond', () => {
    expect(offerExpiry({ offerValidityDays: 3 }, from).toISOString()).toBe('2026-12-02T10:00:00.000Z');
  });

  it('AC-S2B-14 a rule set without the setting gives 7 days', () => {
    expect(DEFAULT_OFFER_VALIDITY_DAYS).toBe(7);
    expect(offerExpiry({}, from).toISOString()).toBe('2026-12-06T10:00:00.000Z');
  });
});
