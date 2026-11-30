import { describe, expect, it } from 'vitest';
import { RESTRICTED_DECLINE_CODE } from '@whitebank/core/shared';
import type { CollectionsPerformanceDto, CollectionsPerformanceFigures } from '@whitebank/core/shared';
import { businessTimeNote, buildRange, COLLECTIONS_NOTE, collectionsFigures, collectionsIsEmpty, collectionsRows, lowVolumeText, percentText, decisionMixIsEmpty, decisionMixView, durationText, funnelRows, periodText, presetRange, slaSentence, stageViews, targetText } from './reports-model';

describe('reports model', () => {
  it('AC-RPT-11 builds the range, empty for all time, and rejects a bad one before the API', () => {
    expect(buildRange('', '')).toEqual({ query: '' });
    expect(buildRange('2026-11-01', '2026-11-30')).toEqual({ query: '?from=2026-11-01&to=2026-11-30' });
    expect(buildRange('2026-11-01', '')).toEqual({ query: '?from=2026-11-01' });
    expect(buildRange('2026-11-30', '2026-11-01').error).toMatch(/To is before From/);
    expect(buildRange('2026-02-31', '').error).toMatch(/From is not a valid date/);
    expect(buildRange('', 'nope').error).toMatch(/To is not a valid date/);
  });

  it('AC-RPT-02 shows durations as seconds, minutes, hours', () => {
    expect(durationText(45)).toBe('45 s');
    expect(durationText(720)).toBe('12 min');
    expect(durationText(4800)).toBe('1 h 20 min');
    expect(durationText(7200)).toBe('2 h');
  });

  it('AC-RPT-03 words the SLA with integers', () => {
    expect(slaSentence({ targetSeconds: 86400, withinTarget: 8, ended: 10, openPastTarget: 2 })).toBe('8 of 10 referrals within 1 business day, 2 open past target');
    expect(slaSentence({ targetSeconds: 86400, withinTarget: 1, ended: 1, openPastTarget: 0 })).toBe('1 of 1 referral within 1 business day, 0 open past target');
  });

  it('AC-RPT-01 the period line says what the tables cover', () => {
    expect(periodText('')).toBe('Showing all time');
    expect(periodText('?from=2026-11-01&to=2026-11-30')).toBe('Showing 2026-11-01 to 2026-11-30');
    expect(periodText('?from=2026-11-01')).toBe('Showing from 2026-11-01');
    expect(periodText('?to=2026-11-30')).toBe('Showing up to 2026-11-30');
  });

  it('AC-RPT-01 the quick periods are UTC days ending today', () => {
    const today = new Date('2026-11-29T10:00:00Z');
    expect(presetRange('last7', today)).toEqual({ from: '2026-11-23', to: '2026-11-29' });
    expect(presetRange('month', today)).toEqual({ from: '2026-11-01', to: '2026-11-29' });
  });

  it('AC-RPT-05 a stage view carries the referrals open past target', () => {
    const base = { stage: 'referral' as const, label: 'Referred to Recommended', count: 1, medianSeconds: 5, maxSeconds: 5, byUser: [] };
    const [s] = stageViews({ from: null, to: null, businessDaysOnly: true, calendarVersion: 1, stages: [{ ...base, sla: { targetSeconds: 86400, withinTarget: 1, ended: 1, openPastTarget: 3 } }] });
    expect(s.slaOpen).toBe(3);
  });

  it('AC-RPT-05 with no referral finished the SLA line drops the 0 of 0', () => {
    expect(slaSentence({ targetSeconds: 86400, withinTarget: 0, ended: 0, openPastTarget: 1 })).toBe('1 referral open past the 1 business day target');
    expect(slaSentence({ targetSeconds: 86400, withinTarget: 0, ended: 0, openPastTarget: 3 })).toBe('3 referrals open past the 1 business day target');
    expect(slaSentence({ targetSeconds: 86400, withinTarget: 0, ended: 0, openPastTarget: 0 })).toBe('No referrals finished yet');
  });

  it('AC-RPT-01 funnel rows end with Totals only when there is more than one product', () => {
    const c = { submitted: 3, referred: 1, approved: 1, declined: 1, booked: 0 };
    const one = funnelRows({ from: null, to: null, rows: [{ productCode: 'P', productName: 'Personal', ...c }], totals: c });
    expect(one.map((r) => r.name)).toEqual(['Personal']);
    const rows = funnelRows({ from: null, to: null, rows: [{ productCode: 'P', productName: 'Personal', ...c }, { productCode: 'Q', productName: 'Auto', ...c }], totals: { ...c, submitted: 6 } });
    expect(rows.map((r) => r.name)).toEqual(['Personal', 'Auto', 'Totals']);
    expect(rows[2].figures[0]).toEqual({ label: 'Submitted', value: '6' });
  });

  it('AC-RPT-02 stages without data read None yet', () => {
    const [s] = stageViews({ from: null, to: null, businessDaysOnly: true, calendarVersion: 1, stages: [{ stage: 'referral', label: 'Referred to Recommended', count: 0, medianSeconds: 0, maxSeconds: 0, byUser: [] }] });
    expect(s.median).toBe('None yet');
    expect(s.sla).toBeNull();
  });

  it('AC-RPT-05 reason codes sort by count and the restricted bucket is named', () => {
    const v = decisionMixView({
      from: null, to: null, outcomes: { autoApproved: 1, declined: 2, referred: 0 }, overridden: 1,
      reasonCodes: [{ code: 'A', staffText: 'Low income', count: 1 }, { code: RESTRICTED_DECLINE_CODE, staffText: 'x', count: 3 }],
    });
    expect(v.reasons.map((r) => r.text)).toEqual(['Declined (restricted)', 'Low income']);
    expect(decisionMixIsEmpty({ from: null, to: null, outcomes: { autoApproved: 0, declined: 0, referred: 0 }, overridden: 0, reasonCodes: [] })).toBe(true);
  });

  it('AC-RPT5-12 shows a rate as a whole percent from its 4-digit string, and No data yet for null', () => {
    expect(percentText('0.7500')).toBe('75%');
    expect(percentText('0.3536')).toBe('35%');
    expect(percentText('0.3550')).toBe('36%');
    expect(percentText('1.0000')).toBe('100%');
    expect(percentText('0.0000')).toBe('0%');
    expect(percentText(null)).toBe('No data yet');
  });

  const fig = (o: Partial<CollectionsPerformanceFigures> = {}): CollectionsPerformanceFigures => ({
    cases: 4, cured: 1, contacts: 4, reached: 3, promises: 3, kept: 1, broken: 1, open: 1,
    overdue: '32950.50', recovered: '11650.50', contactRate: '0.7500', promiseKeptRate: '0.5000', cureRate: '0.2500', recoveryRate: '0.3536', ...o,
  });
  const dto = (o: Partial<CollectionsPerformanceDto> = {}): CollectionsPerformanceDto => ({
    simulated: true, from: null, to: null, lowVolume: false, rows: [{ bucket: '1-30', ...fig() }], totals: fig(), ...o,
  });

  it('AC-RPT5-12 words the four figures with their counts and the money helper', () => {
    expect(collectionsFigures(fig())).toEqual([
      { label: 'Contact rate', value: '75%', detail: '3 of 4 contacts reached the borrower' },
      { label: 'Promise-kept rate', value: '50%', detail: '1 kept, 1 broken, 1 open' },
      { label: 'Cure rate', value: '25%', detail: '1 of 4 cases cured' },
      { label: 'Overdue cleared', value: '35%', detail: 'PHP 11,650.50 of PHP 32,950.50 overdue cleared' },
    ]);
  });

  it('AC-RPT5-12 a null rate reads No data yet, never 0%, and keeps its counts', () => {
    const f = collectionsFigures(fig({ contacts: 0, reached: 0, contactRate: null }));
    expect(f[0]).toEqual({ label: 'Contact rate', value: 'No data yet', detail: '0 of 0 contacts reached the borrower' });
  });

  it('AC-RPT5-12 AC-RPT-11 detects an empty report from totals.cases, and words the low-volume note', () => {
    expect(collectionsIsEmpty(dto())).toBe(false);
    expect(collectionsIsEmpty(dto({ rows: [], totals: fig({ cases: 0 }) }))).toBe(true);
    expect(lowVolumeText(7)).toBe('Based on 7 cases: rates are indicative only.');
  });

  it('AC-RPT5-12 lists the bucket rows then a Totals row, and carries the footnote', () => {
    const rows = collectionsRows(dto({ rows: [{ bucket: '1-30', ...fig() }, { bucket: '90+', ...fig({ cases: 2, overdue: '10.00', recovered: '0.00' }) }] }));
    expect(rows.map((r) => r.name)).toEqual(['1-30', '90+', 'Totals']);
    expect(rows[1].figures).toEqual([
      { label: 'Cases', value: '2' }, { label: 'Cured', value: '1' }, { label: 'Contacts', value: '4' }, { label: 'Reached', value: '3' },
      { label: 'Promises kept', value: '1' }, { label: 'Promises broken', value: '1' }, { label: 'Overdue', value: 'PHP 10.00' }, { label: 'Recovered', value: 'PHP 0.00' },
    ]);
    expect(COLLECTIONS_NOTE).toBe('Cure and recovery mean the loan left the daily feed. The feed has no payments, so recovery is the overdue amount that cleared, not cash received.');
  });
});

describe('business time wording', () => {
  it('AC-HOL-16 says the figures are business time, with the calendar version and the simulated label', () => {
    expect(businessTimeNote({ calendarVersion: 1 })).toBe('Business time: weekends and holidays are not counted (calendar v1). Simulated calendar.');
    expect(businessTimeNote({ calendarVersion: 3 })).toContain('calendar v3');
  });

  it('AC-HOL-16 reads 86 400 s of the referral SLA as 1 business day and other targets as durations', () => {
    expect(targetText(86400)).toBe('1 business day');
    expect(targetText(172800)).toBe('2 business days');
    expect(targetText(7200)).toBe('2 h');
  });
});
