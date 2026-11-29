import { bucketFor, bucketLabels } from '@whitebank/core';
import { COLLECTIONS_CONFIG_V1 } from '../seed-data';
import { checkContactRules } from './contact-rules';

const Z = 'Asia/Manila';
const C = COLLECTIONS_CONFIG_V1;
// Manila is UTC+8: 08:00 Manila is 00:00Z.
const manila = (iso: string) => new Date(`${iso}+08:00`);

describe('AC-S8A-02 buckets', () => {
  it.each([
    [1, '1-30'],
    [30, '1-30'],
    [31, '31-60'],
    [60, '31-60'],
    [61, '61-90'],
    [90, '61-90'],
    [91, '90+'],
    [400, '90+'],
  ])('%i days past due is in %s', (days, label) => {
    expect(bucketFor(C.bucketBounds, days)).toBe(label);
  });

  it('the labels follow the configured bounds', () => {
    expect(bucketLabels([15, 45, 75])).toEqual(['1-15', '16-45', '46-75', '75+']);
    expect(bucketFor([15, 45, 75], 16)).toBe('16-45');
  });
});

describe('AC-S8A-15 the hour edges', () => {
  it.each([
    ['2026-11-30T07:59:00', true],
    ['2026-11-30T08:00:00', false],
    ['2026-11-30T18:59:00', false],
    ['2026-11-30T19:00:00', true],
    ['2026-11-30T22:30:00', true],
    ['2026-11-30T03:00:00', true],
  ])('%s Manila is refused: %s', (iso, refused) => {
    const f = checkContactRules(C, Z, manila(iso), []);
    expect(f?.code ?? null).toBe(refused ? 'CONTACT_OUTSIDE_HOURS' : null);
  });

  it('AC-S8A-14 the refusal names the hours', () => {
    expect(checkContactRules(C, Z, manila('2026-11-30T22:30:00'), [])?.message).toBe(
      'Contacts are allowed from 08:00 to 19:00 (Asia/Manila). It is 22:30 now.',
    );
  });

  it('uses the tenant zone, not UTC: 23:30Z the day before is 07:30 Manila (refused) and 00:00Z is 08:00 (allowed)', () => {
    expect(checkContactRules(C, Z, new Date('2026-11-29T23:30:00Z'), [])?.code).toBe('CONTACT_OUTSIDE_HOURS');
    expect(checkContactRules(C, Z, new Date('2026-11-30T00:00:00Z'), [])).toBeNull();
  });
});

describe('AC-S8A-16 frequency', () => {
  it('a second contact the same Manila day is refused, one the day after is allowed', () => {
    const first = manila('2026-11-30T09:00:00');
    expect(checkContactRules(C, Z, manila('2026-11-30T15:00:00'), [first])?.code).toBe('CONTACT_FREQUENCY_LIMIT');
    expect(checkContactRules(C, Z, manila('2026-12-01T09:00:00'), [first])).toBeNull();
  });

  it('a fourth contact in a rolling 7 days is refused; the window rolls on', () => {
    const three = [manila('2026-11-24T09:00:00'), manila('2026-11-26T09:00:00'), manila('2026-11-28T09:00:00')];
    const f = checkContactRules(C, Z, manila('2026-11-30T09:00:00'), three);
    expect(f?.code).toBe('CONTACT_FREQUENCY_LIMIT');
    expect(f?.message).toBe('This case already has 3 contacts in the last 7 days; the limit is 3.');
    expect(checkContactRules(C, Z, manila('2026-12-01T10:00:00'), three)).toBeNull();
  });

  it('the day rule names its limit', () => {
    const f = checkContactRules(C, Z, manila('2026-11-30T15:00:00'), [manila('2026-11-30T09:00:00')]);
    expect(f?.message).toBe('This case already has 1 contact today; the limit is 1 per day.');
  });
});
