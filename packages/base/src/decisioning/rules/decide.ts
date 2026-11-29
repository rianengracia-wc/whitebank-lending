import { Money } from '@whitebank/core';
import type {
  DecisionBand,
  DecisionInputs,
  DecisionOutcome,
  DecisionResult,
  FactorPoints,
  ReasonCodeEntry,
  ReferralTrigger,
  RuleResult,
  RuleSetConfig,
  Threshold,
} from '@whitebank/core';
import type { DecideFn } from './decide.contract';

type Dec = InstanceType<typeof Money>;

/** Full years between an ISO date of birth and the as-of date (only the first 10 characters are read). */
export function ageInYears(dateOfBirth: string, asOf: string): number {
  const [by, bm, bd] = dateOfBirth.slice(0, 10).split('-').map(Number);
  const [ay, am, ad] = asOf.slice(0, 10).split('-').map(Number);
  return ay - by - (am < bm || (am === bm && ad < bd) ? 1 : 0);
}

/** First entry whose bounds contain the value wins; an entry with no bound always matches. */
function pointsFor(value: Dec, table: Threshold[]): number {
  const hit = table.find(
    (t) =>
      (t.lt === undefined || value.lt(t.lt)) &&
      (t.lte === undefined || value.lte(t.lte)) &&
      (t.gte === undefined || value.gte(t.gte)),
  );
  return hit?.points ?? 0;
}

function reason(ruleSet: RuleSetConfig, code: string): ReasonCodeEntry {
  const text = ruleSet.reasonCodes[code];
  if (!text) throw new Error(`Rule set ${ruleSet.version} has no reason code ${code}`);
  return { code, staffText: text.staffText, borrowerText: text.borrowerText };
}

const KO_CODE = {
  age: 'KO_AGE',
  sanctions: 'KO_SANCTIONS',
  existing_default: 'KO_DEFAULT',
  debt_to_income: 'KO_DTI',
} as const;

type ConsultedInputs = DecisionInputs & { bureau: NonNullable<DecisionInputs['bureau']>; kyc: NonNullable<DecisionInputs['kyc']> };

export const decide: DecideFn = (given: DecisionInputs, ruleSet: RuleSetConfig): DecisionResult => {
  // Frozen in S3 wave 1; the path for an unavailable bureau or KYC/AML is task 3.1 (design D2).
  if (given.bureau === null || given.kyc === null) throw new Error('decide: unavailable inputs are not handled yet (task 3.1)');
  const inputs = given as ConsultedInputs;
  const { knockouts, scorecard, bands } = ruleSet;
  const income = new Money(inputs.customer.monthlyIncome);
  // A zero income has no ratio; it can never pass the cap.
  const dti: Dec | null = income.gt(0) ? new Money(inputs.bureau.monthlyObligations).div(income) : null;
  const age = ageInYears(inputs.customer.dateOfBirth, inputs.asOf);

  const ruleResults: RuleResult[] = [
    { rule: 'age', passed: age >= knockouts.minAge && age <= knockouts.maxAge, detail: `age ${age}` },
    { rule: 'sanctions', passed: !inputs.kyc.sanctionsHit },
    { rule: 'existing_default', passed: !inputs.bureau.existingDefault },
    {
      rule: 'debt_to_income',
      passed: dti !== null && dti.lte(knockouts.maxDebtToIncome),
      detail: dti ? `debt-to-income ${dti.toFixed(4)}` : 'no income',
    },
  ];

  const failed = ruleResults.filter((r) => !r.passed);
  if (failed.length > 0 || dti === null) {
    return {
      outcome: 'decline',
      score: null,
      grade: null,
      band: null,
      ruleResults,
      factorPoints: [],
      reasonCodes: failed.map((r) => reason(ruleSet, KO_CODE[r.rule])),
    };
  }

  const num = (n: number): Dec => new Money(n);
  const factorPoints: FactorPoints[] = [
    { factor: 'bureauFile', value: inputs.bureau.file, points: scorecard.bureauFile[inputs.bureau.file] },
    {
      factor: 'delinquencies12m',
      value: String(inputs.bureau.delinquencies12m),
      points: pointsFor(num(inputs.bureau.delinquencies12m), scorecard.delinquencies12m),
    },
    { factor: 'debtToIncome', value: dti.toFixed(4), points: pointsFor(dti, scorecard.debtToIncome) },
    {
      factor: 'creditHistoryYears',
      value: String(inputs.bureau.creditHistoryYears),
      points: pointsFor(num(inputs.bureau.creditHistoryYears), scorecard.creditHistoryYears),
    },
    {
      factor: 'employmentYears',
      value: String(inputs.customer.employmentYears),
      points: pointsFor(num(inputs.customer.employmentYears), scorecard.employmentYears),
    },
  ];
  const score = factorPoints.reduce((sum, f) => sum + f.points, scorecard.base);
  const grade = scorecard.grades.find((g) => score >= g.min)?.grade ?? null;

  let outcome: DecisionOutcome;
  let band: DecisionBand;
  const reasonCodes: ReasonCodeEntry[] = [];
  if (ruleSet.referral && score >= bands.referMin) {
    // Rule set v2: every enabled trigger that applies is listed, in priority order; the first is the primary trigger.
    const enabled = ruleSet.referral.triggers;
    const applies: [ReferralTrigger, string, boolean][] = [
      ['thin_file', 'RF_THIN_FILE', inputs.bureau.file === 'thin'],
      ['amount_above_limit', 'RF_AMOUNT_ABOVE_LIMIT', new Money(inputs.application.amount).gt(bands.maxAutoAmount)],
      ['grey_zone', 'RF_GREY_ZONE', score < bands.approveMin],
    ];
    for (const [trigger, code, hit] of applies) if (hit && enabled.includes(trigger)) reasonCodes.push(reason(ruleSet, code));
    outcome = reasonCodes.length > 0 ? 'refer' : 'auto_approve';
    band = outcome === 'refer' ? 'refer' : 'approve';
  } else if (score >= bands.approveMin) {
    if (new Money(inputs.application.amount).lte(bands.maxAutoAmount)) {
      outcome = 'auto_approve';
      band = 'approve';
    } else {
      outcome = 'refer';
      band = 'refer';
      reasonCodes.push(reason(ruleSet, 'RF_AMOUNT_ABOVE_LIMIT'));
    }
  } else if (score >= bands.referMin) {
    outcome = 'refer';
    band = 'refer';
    reasonCodes.push(reason(ruleSet, 'RF_GREY_ZONE'));
  } else {
    outcome = 'decline';
    band = 'decline';
    reasonCodes.push(reason(ruleSet, 'SC_LOW_SCORE'));
  }

  return { outcome, score, grade, band, ruleResults, factorPoints, reasonCodes };
};
