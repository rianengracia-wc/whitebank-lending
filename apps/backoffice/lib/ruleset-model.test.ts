import { describe, expect, it } from 'vitest';
import type { RuleSetVersionDto } from '@whitebank/core/shared';
import { actionsFor, addableApprovers, approverName, changeLogLine, checkForm, diffView, effectiveNote, formFromVersion, formToBody, fromLocalInput, rejectHint, statusLabel, toLocalInput, versionByline } from './ruleset-model';
import { statusTone } from './status';

const RINA = '1c000000-0000-4000-8000-000000000002';
const CARLOS = '1c000000-0000-4000-8000-000000000007';
const APPROVERS = [{ id: RINA, name: 'Rina Aquino' }, { id: CARLOS, name: 'Carlos Mendoza' }];
const v = (over: Partial<RuleSetVersionDto> = {}): RuleSetVersionDto => ({
  id: 'r3', version: 'v3', status: 'draft', basedOnVersion: 'v2', draftedBy: 'me', draftedByName: 'Celia Ortiz', approvedBy: null, approvedByName: null,
  publishedAt: null, rejectionReason: null, createdAt: '2026-11-29T00:00:00.000Z', effectiveFrom: null, inForce: false,
  bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' }, authorityLimits: { [RINA]: '1000000.00' }, ...over,
});

describe('AC-S9A-17 which actions fit a version and a user', () => {
  it('the maker edits and submits a Draft and nothing else', () => {
    expect(actionsFor(v(), 'me')).toEqual({ edit: true, submit: true, approve: false, reject: false, rollback: false });
  });
  it('another user has no action on a Draft', () => {
    expect(actionsFor(v(), 'you')).toEqual({ edit: false, submit: false, approve: false, reject: false, rollback: false });
  });
  it('a different user publishes or rejects an In review version; the maker neither', () => {
    expect(actionsFor(v({ status: 'in_review' }), 'you')).toMatchObject({ approve: true, reject: true, edit: false, submit: false });
    expect(actionsFor(v({ status: 'in_review' }), 'me')).toEqual({ edit: false, submit: false, approve: false, reject: false, rollback: false });
  });
  it('only an Archived version offers rollback, and a Published one offers nothing', () => {
    expect(actionsFor(v({ status: 'archived' }), 'you').rollback).toBe(true);
    expect(actionsFor(v({ status: 'published' }), 'you')).toEqual({ edit: false, submit: false, approve: false, reject: false, rollback: false });
  });
});

describe('AC-S9A-17 wording', () => {
  it('uses the labels of the PRD badge and a tone for each', () => {
    expect(['draft', 'in_review', 'published', 'archived'].map((s) => statusLabel(s as never))).toEqual(['Draft', 'In review', 'Published', 'Archived']);
    expect(statusTone('Published')).toBe('success');
    expect(statusTone('In review')).toBe('warning');
  });
  it('names who drafted and approved', () => {
    expect(versionByline(v())).toBe('Drafted by Celia Ortiz from v2');
    expect(versionByline(v({ status: 'published', approvedByName: 'Leo Santiago' }))).toBe('Drafted by Celia Ortiz from v2, approved by Leo Santiago');
    expect(versionByline(v({ draftedByName: null, basedOnVersion: null, status: 'published' }))).toBe('Seeded');
  });
  it('words a diff row; an approver limit is named by the approver and an id never shows', () => {
    expect(diffView({ field: 'bands.maxAutoAmount', from: '150000.00', to: '200000.00' })).toEqual({ label: 'Largest automatic approval', kind: 'money', from: '150000.00', to: '200000.00' });
    expect(diffView({ field: `authorityLimits.${RINA}`, from: '1.00', to: null }, APPROVERS)).toMatchObject({ label: 'Approver limit: Rina Aquino', kind: 'money', to: null });
    expect(diffView({ field: `authorityLimits.${RINA}`, from: '1.00', to: null }).label).not.toContain('1c000000');
  });
  it('asks for a reason to reject', () => {
    expect(rejectHint('  ')).toMatch(/Give a reason/);
    expect(rejectHint('x'.repeat(501))).toMatch(/at most 500/);
    expect(rejectHint('too high')).toBeNull();
  });
});

describe('AC-S9A-17 form checks mirror the API', () => {
  it('a form made from a version is valid and round-trips to the body', () => {
    const form = formFromVersion(v());
    expect(checkForm(form, v())).toEqual({});
    expect(formToBody(form)).toEqual({ bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' }, authorityLimits: { [RINA]: '1000000.00' }, effectiveFrom: null });
  });
  it('flags approve below refer, an empty score, a number-like amount with three decimals and a non-positive limit', () => {
    const base = formFromVersion(v());
    expect(Object.keys(checkForm({ ...base, approveMin: '590' }, v()))).toEqual(['bands.approveMin']);
    expect(Object.keys(checkForm({ ...base, referMin: '' }, v()))).toEqual(['bands.referMin']);
    expect(Object.keys(checkForm({ ...base, maxAutoAmount: '1.555' }, v()))).toEqual(['bands.maxAutoAmount']);
    expect(Object.keys(checkForm({ ...base, limits: { [RINA]: '0' } }, v()))).toEqual([`authorityLimits.${RINA}`]);
  });
});

describe('AC-S9A-25 effective date and state in words', () => {
  const when = (iso: string) => `<${iso}>`;
  it('says in force, scheduled, replaced, and asks or waits for a date on a draft', () => {
    expect(effectiveNote(v({ status: 'published', inForce: true, effectiveFrom: '2026-11-29T01:00:00.000Z' }), when)).toBe('In force since <2026-11-29T01:00:00.000Z>');
    expect(effectiveNote(v({ status: 'published', inForce: false, effectiveFrom: '2026-12-05T01:00:00.000Z' }), when)).toBe('Scheduled: takes effect <2026-12-05T01:00:00.000Z>');
    expect(effectiveNote(v({ status: 'archived', effectiveFrom: '2026-11-01T00:00:00.000Z' }), when)).toBe('Was in force from <2026-11-01T00:00:00.000Z>');
    expect(effectiveNote(v({ status: 'archived' }), when)).toBe('Replaced by a newer version');
    expect(effectiveNote(v({ status: 'draft', effectiveFrom: '2026-12-05T01:00:00.000Z' }), when)).toBe('Asks to take effect <2026-12-05T01:00:00.000Z>');
    expect(effectiveNote(v({ status: 'in_review' }), when)).toBe('Takes effect when it is approved');
  });

  it('turns an instant into a date-time field value and back, and passes text that is not a date on to be flagged', () => {
    expect(toLocalInput(null)).toBe('');
    const iso = '2026-12-05T01:00:00.000Z';
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(fromLocalInput('')).toBeNull();
    expect(fromLocalInput('not a date')).toBe('not a date');
  });

  it('checks the date like the API: a past date and a bad text are flagged, a future date and none are fine', () => {
    const NOW = new Date('2026-11-29T00:00:00.000Z');
    const base = formFromVersion(v());
    expect(checkForm(base, v(), APPROVERS, NOW)).toEqual({});
    expect(Object.keys(checkForm({ ...base, effectiveFrom: toLocalInput('2026-11-28T00:00:00.000Z') }, v(), APPROVERS, NOW))).toEqual(['effectiveFrom']);
    expect(Object.keys(checkForm({ ...base, effectiveFrom: 'next week' }, v(), APPROVERS, NOW))).toEqual(['effectiveFrom']);
    expect(checkForm({ ...base, effectiveFrom: toLocalInput('2026-12-05T01:00:00.000Z') }, v(), APPROVERS, NOW)).toEqual({});
    expect(formToBody(base).effectiveFrom).toBeNull();
  });
});

describe('AC-S9A-27 AC-S9A-28 approvers by name and adding a limit', () => {
  it('names an approver and never falls back to an id', () => {
    expect(approverName(RINA, APPROVERS)).toBe('Rina Aquino');
    expect(approverName('unknown-id', APPROVERS)).toBe('Approver');
    expect(approverName(RINA, undefined)).toBe('Approver');
  });
  it('offers only the approvers the draft has no limit for', () => {
    expect(addableApprovers({ [RINA]: '1.00' }, APPROVERS)).toEqual([{ id: CARLOS, name: 'Carlos Mendoza' }]);
    expect(addableApprovers({ [RINA]: '1.00', [CARLOS]: '2.00' }, APPROVERS)).toEqual([]);
    expect(addableApprovers({}, undefined)).toEqual([]);
  });
  it('allows a limit for an approver from the list and flags an empty or bad amount', () => {
    const base = formFromVersion(v());
    expect(checkForm({ ...base, limits: { ...base.limits, [CARLOS]: '100000.00' } }, v(), APPROVERS)).toEqual({});
    expect(Object.keys(checkForm({ ...base, limits: { ...base.limits, [CARLOS]: '' } }, v(), APPROVERS))).toEqual([`authorityLimits.${CARLOS}`]);
    expect(Object.keys(checkForm({ ...base, limits: { ...base.limits, [CARLOS]: '1.555' } }, v(), APPROVERS))).toEqual([`authorityLimits.${CARLOS}`]);
    expect(Object.keys(checkForm({ ...base, limits: { ...base.limits, [CARLOS]: '100000.00' } }, v(), []))).toEqual([`authorityLimits.${CARLOS}`]);
  });
});

describe('AC-S9A-26 change-log line', () => {
  it('says who did what to which version', () => {
    expect(changeLogLine({ actorName: 'Celia Ortiz', action: 'submit', version: 'v3' })).toBe('Celia Ortiz submitted v3');
    expect(changeLogLine({ actorName: 'Leo Santiago', action: 'publish', version: 'v3' })).toBe('Leo Santiago approved v3');
    expect(changeLogLine({ actorName: 'Celia Ortiz', action: 'rollback', version: 'v4' })).toBe('Celia Ortiz started a rollback as v4');
  });
});

