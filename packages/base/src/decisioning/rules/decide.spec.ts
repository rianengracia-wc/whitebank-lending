import type { DecisionInputs, DecisionResult, RuleSetConfig } from '@whitebank/core';
import { RULESET_V1, RULESET_V2 } from '../../seed-data';
import { MARIA_PERSONA, TEST_PERSONAS } from '../../simulators/personas';
import type { Persona } from '../../simulators/personas';
import { decide } from './decide';

const AS_OF = '2026-11-28';

const inputsFor = (p: Persona, amount = '150000.00', over: Partial<DecisionInputs> = {}): DecisionInputs => ({
  application: { amount, tenorMonths: 24 },
  customer: { dateOfBirth: p.dateOfBirth, monthlyIncome: p.monthlyIncome, employmentYears: p.employmentYears },
  bureau: { ...p.bureau },
  kyc: { sanctionsHit: p.kyc.sanctionsHit },
  asOf: AS_OF,
  ...over,
});

const run = (p: Persona, amount?: string, rs: RuleSetConfig = RULESET_V1): DecisionResult => decide(inputsFor(p, amount), rs);
const failedRules = (r: DecisionResult): string[] => r.ruleResults.filter((x) => !x.passed).map((x) => x.rule);
const codes = (r: DecisionResult): string[] => r.reasonCodes.map((c) => c.code);
const withBase = (base: number): RuleSetConfig => ({ ...RULESET_V1, scorecard: { ...RULESET_V1.scorecard, base } });

describe('decide knockouts', () => {
  it('AC-F1-11 age knockout declines the age-19 persona with KO_AGE only', () => {
    const r = run(TEST_PERSONAS.age19);
    expect(failedRules(r)).toEqual(['age']);
    expect(r.outcome).toBe('decline');
    expect(codes(r)).toEqual(['KO_AGE']);
  });

  it('AC-F1-11 age knockout declines the age-66 persona with KO_AGE only', () => {
    const r = run(TEST_PERSONAS.age66);
    expect(failedRules(r)).toEqual(['age']);
    expect(codes(r)).toEqual(['KO_AGE']);
  });

  it('AC-F1-11 sanctions knockout declines with KO_SANCTIONS only', () => {
    const r = run(TEST_PERSONAS.sanctionsHit);
    expect(failedRules(r)).toEqual(['sanctions']);
    expect(codes(r)).toEqual(['KO_SANCTIONS']);
  });

  it('AC-F1-11 existing default knockout declines with KO_DEFAULT only', () => {
    const r = run(TEST_PERSONAS.existingDefault);
    expect(failedRules(r)).toEqual(['existing_default']);
    expect(codes(r)).toEqual(['KO_DEFAULT']);
  });

  it('AC-F1-11 debt-to-income 50% declines with KO_DTI only', () => {
    const r = run(TEST_PERSONAS.dti50);
    expect(failedRules(r)).toEqual(['debt_to_income']);
    expect(codes(r)).toEqual(['KO_DTI']);
  });

  it('AC-F1-11 age boundaries: 20 fails, 21 passes, 65 passes, 66 fails', () => {
    const ageAt = (dob: string) => decide(inputsFor(MARIA_PERSONA, '150000.00', { customer: { dateOfBirth: dob, monthlyIncome: '90000.00', employmentYears: 5 } }), RULESET_V1);
    expect(failedRules(ageAt('2006-11-29'))).toEqual(['age']); // 20 until tomorrow
    expect(failedRules(ageAt('2005-11-28'))).toEqual([]); // 21 today
    expect(failedRules(ageAt('1961-11-29'))).toEqual([]); // 65 until tomorrow
    expect(failedRules(ageAt('1960-11-28'))).toEqual(['age']); // 66 today
    expect(failedRules(ageAt('1960-11-29'))).toEqual([]); // 65
  });

  it('AC-F1-11 debt-to-income exactly 0.45 passes and just above fails', () => {
    const dtiAt = (obligations: string) => decide(inputsFor(MARIA_PERSONA, '150000.00', { bureau: { ...MARIA_PERSONA.bureau, monthlyObligations: obligations } }), RULESET_V1);
    expect(failedRules(dtiAt('40500.00'))).toEqual([]);
    expect(failedRules(dtiAt('40500.01'))).toEqual(['debt_to_income']);
  });

  it('AC-F1-11 a knockout computes no score, grade, band or factor points and all four rules are recorded', () => {
    const r = run(TEST_PERSONAS.dti50);
    expect(r).toMatchObject({ score: null, grade: null, band: null, factorPoints: [] });
    expect(r.ruleResults.map((x) => x.rule)).toEqual(['age', 'sanctions', 'existing_default', 'debt_to_income']);
  });

  it('AC-F1-11 several failed knockouts all appear as reason codes', () => {
    const p: Persona = { ...TEST_PERSONAS.age19, kyc: { kyc: 'pass', sanctionsHit: true, fraud: 'low' } };
    expect(codes(run(p))).toEqual(['KO_AGE', 'KO_SANCTIONS']);
  });
});

describe('decide scorecard and bands', () => {
  it('AC-F1-12 Maria scores 742, grade A, auto-approve', () => {
    const r = run(MARIA_PERSONA);
    expect(r.score).toBe(742);
    expect(r.grade).toBe('A');
    expect(r.band).toBe('approve');
    expect(r.outcome).toBe('auto_approve');
    expect(r.reasonCodes).toEqual([]);
    expect(r.factorPoints.map((f) => f.points)).toEqual([60, 40, 30, 20, 12]);
  });

  it('AC-F1-13 score 700 auto-approves and 699 refers (grey zone)', () => {
    const at700 = run(TEST_PERSONAS.score700);
    expect(at700.score).toBe(700);
    expect(at700.outcome).toBe('auto_approve');
    const at699 = run(TEST_PERSONAS.score700, '150000.00', withBase(579));
    expect(at699.score).toBe(699);
    expect(at699.outcome).toBe('refer');
    expect(codes(at699)).toEqual(['RF_GREY_ZONE']);
  });

  it('AC-F1-13 score 600 refers and 599 declines', () => {
    const at600 = run(TEST_PERSONAS.joel, '150000.00', withBase(568));
    expect(at600.score).toBe(600);
    expect(at600.outcome).toBe('refer');
    const at599 = run(TEST_PERSONAS.joel, '150000.00', withBase(567));
    expect(at599.score).toBe(599);
    expect(at599.outcome).toBe('decline');
    expect(at599.band).toBe('decline');
    expect(codes(at599)).toEqual(['SC_LOW_SCORE']);
  });

  it('AC-F1-13 amount 150000.00 auto-approves and 150000.01 refers with RF_AMOUNT_ABOVE_LIMIT', () => {
    expect(run(MARIA_PERSONA, '150000.00').outcome).toBe('auto_approve');
    const over = run(MARIA_PERSONA, '150000.01');
    expect(over.outcome).toBe('refer');
    expect(over.score).toBe(742);
    expect(codes(over)).toEqual(['RF_AMOUNT_ABOVE_LIMIT']);
  });

  it('AC-F1-13 the thin-file persona scores 612 with the expected factor points', () => {
    const r = run(TEST_PERSONAS.joel);
    expect(r.factorPoints.map((f) => [f.factor, f.points])).toEqual([
      ['bureauFile', -30],
      ['delinquencies12m', 40],
      ['debtToIncome', 10],
      ['creditHistoryYears', 0],
      ['employmentYears', 12],
    ]);
    expect(r.score).toBe(612);
    expect(r.grade).toBe('C');
    expect(r.outcome).toBe('refer');
    expect(codes(r)).toEqual(['RF_GREY_ZONE']);
  });

  it('AC-F1-13 the refer-band persona scores 646 and is grade C', () => {
    const r = run(TEST_PERSONAS.referBand);
    expect(r.score).toBe(646);
    expect(r.grade).toBe('C');
    expect(r.band).toBe('refer');
  });
});

describe('decide reason codes', () => {
  const NOT_FOR_BORROWER = /\d|score|threshold|knockout|sanction|debt|default|income|\bage\b|bureau/i;

  it('AC-F1-14 every decline and referral has a reason code with staff and borrower text', () => {
    const results = [
      ...Object.values(TEST_PERSONAS).map((p) => run(p)),
      run(MARIA_PERSONA, '150000.01'),
      run(TEST_PERSONAS.joel, '150000.00', withBase(567)),
    ].filter((r) => r.outcome !== 'auto_approve');
    expect(results.length).toBeGreaterThanOrEqual(8);
    for (const r of results) {
      expect(r.reasonCodes.length).toBeGreaterThan(0);
      for (const c of r.reasonCodes) {
        expect(c.staffText).not.toBe('');
        expect(c.borrowerText).not.toBe('');
      }
    }
  });

  it('AC-F1-14 borrower text never shows the score, a threshold or a rule name', () => {
    for (const c of Object.values(RULESET_V1.reasonCodes)) expect(c.borrowerText).not.toMatch(NOT_FOR_BORROWER);
    for (const p of Object.values(TEST_PERSONAS)) {
      for (const c of run(p).reasonCodes) expect(c.borrowerText).not.toMatch(NOT_FOR_BORROWER);
    }
  });

  it('AC-F1-14 the sanctions borrower text does not mention sanctions', () => {
    const r = run(TEST_PERSONAS.sanctionsHit);
    expect(r.reasonCodes[0].code).toBe('KO_SANCTIONS');
    expect(r.reasonCodes[0].borrowerText).not.toMatch(/sanction|screening|watch/i);
    expect(r.reasonCodes[0].staffText).toMatch(/sanction/i);
  });
});

describe('decide referral triggers (rule set v2)', () => {
  const v2 = (p: Persona, amount?: string, rs: RuleSetConfig = RULESET_V2) => run(p, amount, rs);
  const v2Base = (base: number): RuleSetConfig => ({ ...RULESET_V2, scorecard: { ...RULESET_V2.scorecard, base } });
  const thinMaria: Persona = { ...MARIA_PERSONA, bureau: { ...MARIA_PERSONA.bureau, file: 'thin' } };

  it('AC-F2-01 a thin file in the approve band refers with RF_THIN_FILE as the primary trigger', () => {
    const r = v2(thinMaria, '100000.00', v2Base(790));
    expect(r.score).toBeGreaterThanOrEqual(700);
    expect(r.outcome).toBe('refer');
    expect(codes(r)).toEqual(['RF_THIN_FILE']);
  });

  it('AC-F2-01 Joel scores 612 grade C and refers with RF_THIN_FILE first', () => {
    const r = v2(TEST_PERSONAS.joel, '150000.00');
    expect([r.score, r.grade, r.outcome]).toEqual([612, 'C', 'refer']);
    expect(codes(r)[0]).toBe('RF_THIN_FILE');
  });

  it('AC-F2-02 grey zone and amount above the limit still refer under v2', () => {
    expect(codes(v2(TEST_PERSONAS.referBand, '100000.00'))).toEqual(['RF_GREY_ZONE']);
    expect(codes(v2(MARIA_PERSONA, '150000.01'))).toEqual(['RF_AMOUNT_ABOVE_LIMIT']);
    expect(v2(MARIA_PERSONA, '150000.00').outcome).toBe('auto_approve');
  });

  it('AC-F2-02 a thin file under 600 declines and a knockout is never turned into a referral', () => {
    const low = v2(TEST_PERSONAS.joel, '200000.00', v2Base(567));
    expect([low.score, low.outcome]).toEqual([599, 'decline']);
    expect(codes(low)).toEqual(['SC_LOW_SCORE']);
    const ko = v2({ ...thinMaria, kyc: { kyc: 'pass', sanctionsHit: true, fraud: 'low' } }, '200000.00');
    expect(ko.outcome).toBe('decline');
    expect(codes(ko)).toEqual(['KO_SANCTIONS']);
  });

  it('AC-F2-03 triggers are listed in priority order with the thin file first', () => {
    const r = v2(thinMaria, '200000.00', v2Base(790));
    expect(codes(r)).toEqual(['RF_THIN_FILE', 'RF_AMOUNT_ABOVE_LIMIT']);
    expect(codes(v2(TEST_PERSONAS.joel, '200000.00'))).toEqual(['RF_THIN_FILE', 'RF_AMOUNT_ABOVE_LIMIT', 'RF_GREY_ZONE']);
  });

  it('AC-F2-05 a config without referral behaves exactly as v1 for a thin file', () => {
    const r = run(thinMaria, '100000.00', withBase(790));
    expect(r.outcome).toBe('auto_approve');
    expect(codes(r)).toEqual([]);
  });
});

describe('decide related party (S10a)', () => {
  const rp = TEST_PERSONAS.relatedParty;
  const rpRun = (p: Persona, amount: string, rs: RuleSetConfig) =>
    decide(inputsFor(p, amount, { kyc: { sanctionsHit: p.kyc.sanctionsHit, relatedParty: p.kyc.relatedParty } }), rs);
  const v2Base790: RuleSetConfig = { ...RULESET_V2, scorecard: { ...RULESET_V2.scorecard, base: 790 } };

  it('AC-CMP-01 a related party in the approve band refers with RF_RELATED_PARTY as the primary trigger', () => {
    for (const rs of [RULESET_V1, RULESET_V2]) {
      const r = rpRun(rp, '100000.00', rs);
      expect([r.score, r.outcome, r.band]).toEqual([742, 'refer', 'refer']);
      expect(codes(r)).toEqual(['RF_RELATED_PARTY']);
    }
    // without the flag, or with it false, the same person auto-approves
    expect(run(MARIA_PERSONA, '100000.00').outcome).toBe('auto_approve');
    expect(decide(inputsFor(rp, '100000.00', { kyc: { sanctionsHit: false, relatedParty: false } }), RULESET_V1).outcome).toBe('auto_approve');
  });

  it('AC-CMP-02 a knockout still declines and a score under 600 declines with SC_LOW_SCORE', () => {
    const young = rpRun({ ...rp, dateOfBirth: TEST_PERSONAS.age19.dateOfBirth }, '100000.00', RULESET_V1);
    expect([young.outcome, codes(young)]).toEqual(['decline', ['KO_AGE']]);
    const low = rpRun(rp, '100000.00', withBase(430));
    expect([low.score, low.outcome, codes(low)]).toEqual([592, 'decline', ['SC_LOW_SCORE']]);
  });

  it('AC-CMP-03 RF_RELATED_PARTY is listed ahead of RF_THIN_FILE and RF_AMOUNT_ABOVE_LIMIT, with safe borrower text', () => {
    const thin: Persona = { ...rp, bureau: { ...rp.bureau, file: 'thin' } };
    const r = rpRun(thin, '200000.00', v2Base790);
    expect(codes(r)).toEqual(['RF_RELATED_PARTY', 'RF_THIN_FILE', 'RF_AMOUNT_ABOVE_LIMIT']);
    const [first] = r.reasonCodes;
    expect(first.staffText.length).toBeGreaterThan(0);
    expect(first.borrowerText).not.toMatch(/related|insider|relationship|score|threshold|rule/i);
  });
});
