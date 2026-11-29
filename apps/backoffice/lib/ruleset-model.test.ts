import { describe, expect, it } from 'vitest';
import type { RuleSetVersionDto } from '@whitebank/core/shared';
import { actionsFor, checkForm, diffView, formFromVersion, formToBody, rejectHint, statusLabel, versionByline } from './ruleset-model';
import { statusTone } from './status';

const RINA = '1c000000-0000-4000-8000-000000000002';
const v = (over: Partial<RuleSetVersionDto> = {}): RuleSetVersionDto => ({
  id: 'r3', version: 'v3', status: 'draft', basedOnVersion: 'v2', draftedBy: 'me', draftedByName: 'Celia Ortiz', approvedBy: null, approvedByName: null,
  publishedAt: null, rejectionReason: null, createdAt: '2026-11-29T00:00:00.000Z',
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
  it('words a diff row; an approver is named by the start of her id', () => {
    expect(diffView({ field: 'bands.maxAutoAmount', from: '150000.00', to: '200000.00' })).toEqual({ label: 'Largest automatic approval', kind: 'money', from: '150000.00', to: '200000.00' });
    expect(diffView({ field: `authorityLimits.${RINA}`, from: '1.00', to: null })).toMatchObject({ label: 'Approver limit (1c000000)', kind: 'money', to: null });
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
    expect(formToBody(form)).toEqual({ bands: { approveMin: 700, referMin: 600, maxAutoAmount: '150000.00' }, authorityLimits: { [RINA]: '1000000.00' } });
  });
  it('flags approve below refer, an empty score, a number-like amount with three decimals and a non-positive limit', () => {
    const base = formFromVersion(v());
    expect(Object.keys(checkForm({ ...base, approveMin: '590' }, v()))).toEqual(['bands.approveMin']);
    expect(Object.keys(checkForm({ ...base, referMin: '' }, v()))).toEqual(['bands.referMin']);
    expect(Object.keys(checkForm({ ...base, maxAutoAmount: '1.555' }, v()))).toEqual(['bands.maxAutoAmount']);
    expect(Object.keys(checkForm({ ...base, limits: { [RINA]: '0' } }, v()))).toEqual([`authorityLimits.${RINA}`]);
  });
});
