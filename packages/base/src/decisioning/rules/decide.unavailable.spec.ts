import type { DecisionInputs, DecisionResult, RuleSetConfig } from '@whitebank/core';
import { RULESET_V1, RULESET_V2 } from '../../seed-data';
import { MARIA_PERSONA, TEST_PERSONAS } from '../../simulators/personas';
import type { Persona } from '../../simulators/personas';
import { decide } from './decide';

const inputsFor = (p: Persona, amount: string, over: Partial<DecisionInputs>): DecisionInputs => ({
  application: { amount, tenorMonths: 24 },
  customer: { dateOfBirth: p.dateOfBirth, monthlyIncome: p.monthlyIncome, employmentYears: p.employmentYears },
  bureau: { ...p.bureau },
  kyc: { sanctionsHit: p.kyc.sanctionsHit },
  asOf: '2026-11-28',
  ...over,
});
const codes = (r: DecisionResult): string[] => r.reasonCodes.map((c) => c.code);
const unevaluated = (r: DecisionResult): string[] => r.ruleResults.filter((x) => x.evaluated === false).map((x) => x.rule);
const withBase = (base: number): RuleSetConfig => ({ ...RULESET_V1, scorecard: { ...RULESET_V1.scorecard, base } });

const noBureau = (p: Persona, amount = '100000.00', rs: RuleSetConfig = RULESET_V1) => decide(inputsFor(p, amount, { bureau: null }), rs);
const noKyc = (p: Persona, amount = '100000.00', rs: RuleSetConfig = RULESET_V1) => decide(inputsFor(p, amount, { kyc: null }), rs);
const noBoth = (p: Persona, amount = '100000.00') => decide(inputsFor(p, amount, { bureau: null, kyc: null }), RULESET_V1);

describe('decide with an unavailable bureau or KYC/AML (S3)', () => {
  it('AC-S3-01 no bureau: no score, grade or band, refer, RF_BUREAU_UNAVAILABLE is the primary trigger', () => {
    for (const rs of [RULESET_V1, RULESET_V2]) {
      const r = noBureau(MARIA_PERSONA, '100000.00', rs);
      expect([r.outcome, r.score, r.grade, r.band]).toEqual(['refer', null, null, null]);
      expect(codes(r)).toEqual(['RF_BUREAU_UNAVAILABLE']);
      expect(r.factorPoints).toEqual([]);
      expect(unevaluated(r)).toEqual(['existing_default', 'debt_to_income']);
      expect(r.reasonCodes[0].staffText).toMatch(/bureau/i);
    }
  });

  it('AC-S3-01 an amount above the limit is listed second', () => {
    expect(codes(noBureau(MARIA_PERSONA, '150000.01'))).toEqual(['RF_BUREAU_UNAVAILABLE', 'RF_AMOUNT_ABOVE_LIMIT']);
  });

  it('AC-S3-01 thin file and grey zone are not evaluated with no bureau', () => {
    expect(codes(noBureau(TEST_PERSONAS.joel, '100000.00', RULESET_V2))).toEqual(['RF_BUREAU_UNAVAILABLE']);
  });

  it('AC-S3-01 a knockout still declines: Ramon with the bureau down is KO_SANCTIONS, age 19 is KO_AGE', () => {
    const ramon = noBureau(TEST_PERSONAS.ramon);
    expect([ramon.outcome, ramon.score]).toEqual(['decline', null]);
    expect(codes(ramon)).toEqual(['KO_SANCTIONS']);
    expect(codes(noBureau(TEST_PERSONAS.age19))).toEqual(['KO_AGE']);
  });

  it('AC-S3-09 KYC down with the bureau present keeps the score and refers with RF_KYC_UNAVAILABLE first', () => {
    const r = noKyc(MARIA_PERSONA);
    expect([r.outcome, r.score, r.grade, r.band]).toEqual(['refer', 742, 'A', 'refer']);
    expect(codes(r)).toEqual(['RF_KYC_UNAVAILABLE']);
    expect(unevaluated(r)).toEqual(['sanctions']);
    expect(codes(noKyc(MARIA_PERSONA, '150000.01'))).toEqual(['RF_KYC_UNAVAILABLE', 'RF_AMOUNT_ABOVE_LIMIT']);
    expect(codes(noKyc(MARIA_PERSONA, '100000.00', RULESET_V2))).toEqual(['RF_KYC_UNAVAILABLE']);
  });

  it('AC-S3-09 KYC down with a low score still declines SC_LOW_SCORE', () => {
    const r = decide(inputsFor(TEST_PERSONAS.joel, '150000.00', { kyc: null }), withBase(567));
    expect([r.outcome, r.band, r.score]).toEqual(['decline', 'decline', 599]);
    expect(codes(r)).toEqual(['SC_LOW_SCORE']);
  });

  it('AC-S3-09 both down lists both codes, bureau first', () => {
    const r = noBoth(MARIA_PERSONA);
    expect(codes(r)).toEqual(['RF_BUREAU_UNAVAILABLE', 'RF_KYC_UNAVAILABLE']);
    expect(r.score).toBeNull();
    expect(codes(noBoth(MARIA_PERSONA, '150000.01'))).toEqual(['RF_BUREAU_UNAVAILABLE', 'RF_KYC_UNAVAILABLE', 'RF_AMOUNT_ABOVE_LIMIT']);
  });

  it('AC-S3-04 replay of a stored record with bureau null gives the same outcome', () => {
    const stored = noBureau(MARIA_PERSONA, '150000.01');
    const inputs = JSON.parse(JSON.stringify(inputsFor(MARIA_PERSONA, '150000.01', { bureau: null }))) as DecisionInputs;
    expect(decide(inputs, RULESET_V1)).toEqual(stored);
  });
});
