import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ConsentRecordsQuery, RevokeConsentRequest } from '../dto/requests';
import { ALL_CONSENT_TYPES, BLOCKING_CONSENTS, CONSENT_BLOCKED_ACTIONS, OPTIONAL_CONSENT_TYPES, REVOCABLE_CONSENTS } from './consent';
import { ROLES, can } from './roles';
import { CONSENT_TYPES } from './status';

const fields = async <T extends object>(cls: new () => T, body: unknown) =>
  (await validate(plainToInstance(cls, body) as object)).map((e) => e.property).sort();

describe('consent constants (LND-CMP-001)', () => {
  it('AC-S10B-01 keeps the three F1 required types unchanged and adds marketing and data sharing as optional', () => {
    expect([...CONSENT_TYPES]).toEqual(['credit_check', 'data_processing', 'terms']);
    expect([...OPTIONAL_CONSENT_TYPES]).toEqual(['marketing', 'data_sharing']);
    expect([...ALL_CONSENT_TYPES]).toEqual(['credit_check', 'data_processing', 'terms', 'marketing', 'data_sharing']);
  });

  it('AC-S10B-14 terms is the only consent that cannot be revoked', () => {
    expect(ALL_CONSENT_TYPES.filter((t) => !REVOCABLE_CONSENTS.includes(t))).toEqual(['terms']);
  });

  it('AC-S10B-18 and 19 only credit check and data processing block, and they block the six forward actions', () => {
    expect([...BLOCKING_CONSENTS]).toEqual(['credit_check', 'data_processing']);
    expect([...CONSENT_BLOCKED_ACTIONS]).toEqual(['recommend', 'approve_referral', 'accept_offer', 'prepare_booking', 'approve_booking', 'retry_booking']);
  });
});

describe('consent permissions', () => {
  it('AC-S10B-10 and 13 only a loan officer grants and revokes', () => {
    for (const role of ROLES) {
      expect(can(role, 'grant_consent')).toBe(role === 'loan_officer');
      expect(can(role, 'revoke_consent')).toBe(role === 'loan_officer');
    }
  });
});

describe('RevokeConsentRequest', () => {
  it('AC-S10B-12 needs a reason of at most 500 characters', async () => {
    expect(await fields(RevokeConsentRequest, { reason: 'borrower withdrew at branch' })).toEqual([]);
    expect(await fields(RevokeConsentRequest, {})).toEqual(['reason']);
    expect(await fields(RevokeConsentRequest, { reason: '' })).toEqual(['reason']);
    expect(await fields(RevokeConsentRequest, { reason: 'x'.repeat(501) })).toEqual(['reason']);
    expect(await fields(RevokeConsentRequest, { reason: 'x'.repeat(500) })).toEqual([]);
  });
});

describe('ConsentRecordsQuery', () => {
  it('AC-S10B-28 accepts no filter or a known status and type, and rejects an unknown one', async () => {
    expect(await fields(ConsentRecordsQuery, {})).toEqual([]);
    expect(await fields(ConsentRecordsQuery, { status: 'revoked', type: 'marketing' })).toEqual([]);
    expect(await fields(ConsentRecordsQuery, { status: 'not_given' })).toEqual(['status']);
    expect(await fields(ConsentRecordsQuery, { status: 'gone', type: 'cookies' })).toEqual(['status', 'type']);
  });
});
