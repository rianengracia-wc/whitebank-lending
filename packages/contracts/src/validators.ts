import { PortMalformedError, type PortName } from './errors';
import type { BureauResult, DelinquencyFeedResult, KycAmlResult, LoanAccountResult, OcrResult, VirusScanResult } from './index';

const DECIMAL = /^\d+(\.\d{1,2})?$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function must(ok: boolean, port: PortName, raw: unknown, problem: string): void {
  if (!ok) throw new PortMalformedError(port, raw, problem);
}

/** Checks a bureau reply against the contract and returns it typed; throws PortMalformedError otherwise. */
export function parseBureauResult(raw: unknown): BureauResult {
  must(isObject(raw), 'bureau', raw, 'not an object');
  const r = raw as Record<string, unknown>;
  must(r.file === 'full' || r.file === 'thin' || r.file === 'none', 'bureau', raw, 'file');
  must(typeof r.monthlyObligations === 'string' && DECIMAL.test(r.monthlyObligations), 'bureau', raw, 'monthlyObligations');
  must(typeof r.existingDefault === 'boolean', 'bureau', raw, 'existingDefault');
  must(Number.isInteger(r.delinquencies12m) && (r.delinquencies12m as number) >= 0, 'bureau', raw, 'delinquencies12m');
  must(typeof r.creditHistoryYears === 'number' && r.creditHistoryYears >= 0, 'bureau', raw, 'creditHistoryYears');
  must(r.simulated === true, 'bureau', raw, 'simulated');
  return raw as BureauResult;
}

export function parseKycAmlResult(raw: unknown): KycAmlResult {
  must(isObject(raw), 'kyc_aml', raw, 'not an object');
  const r = raw as Record<string, unknown>;
  must(r.kyc === 'pass' || r.kyc === 'fail', 'kyc_aml', raw, 'kyc');
  must(typeof r.sanctionsHit === 'boolean', 'kyc_aml', raw, 'sanctionsHit');
  must(r.relatedParty === undefined || typeof r.relatedParty === 'boolean', 'kyc_aml', raw, 'relatedParty');
  must(r.fraud === 'low' || r.fraud === 'medium' || r.fraud === 'high', 'kyc_aml', raw, 'fraud');
  must(r.simulated === true, 'kyc_aml', raw, 'simulated');
  return raw as KycAmlResult;
}

export function parseLoanAccountResult(raw: unknown): LoanAccountResult {
  must(isObject(raw), 'core', raw, 'not an object');
  const r = raw as Record<string, unknown>;
  must(typeof r.accountNumber === 'string' && r.accountNumber.length > 0, 'core', raw, 'accountNumber');
  must(typeof r.principal === 'string' && DECIMAL.test(r.principal), 'core', raw, 'principal');
  must(Number.isInteger(r.tenorMonths), 'core', raw, 'tenorMonths');
  must(typeof r.annualRate === 'string', 'core', raw, 'annualRate');
  must(Array.isArray(r.schedule) && r.schedule.length > 0, 'core', raw, 'schedule');
  must(typeof r.totalInterest === 'string' && typeof r.totalPaid === 'string', 'core', raw, 'totals');
  must(typeof r.created === 'boolean', 'core', raw, 'created');
  must(r.simulated === true, 'core', raw, 'simulated');
  return raw as LoanAccountResult;
}

export function parseOcrResult(raw: unknown): OcrResult {
  must(isObject(raw), 'ocr', raw, 'not an object');
  const r = raw as Record<string, unknown>;
  must(r.documentType === 'proof_of_income', 'ocr', raw, 'documentType');
  must(r.statedMonthlyIncome === null || (typeof r.statedMonthlyIncome === 'string' && /^\d+\.\d{2}$/.test(r.statedMonthlyIncome)), 'ocr', raw, 'statedMonthlyIncome');
  must(r.simulated === true, 'ocr', raw, 'simulated');
  return raw as OcrResult;
}

/** Checks a delinquency feed reply against the contract; throws PortMalformedError otherwise (S8a). */
export function parseDelinquencyFeed(raw: unknown): DelinquencyFeedResult {
  must(isObject(raw), 'delinquency_feed', raw, 'not an object');
  const r = raw as Record<string, unknown>;
  must(r.simulated === true, 'delinquency_feed', raw, 'simulated');
  must(typeof r.asOf === 'string', 'delinquency_feed', raw, 'asOf');
  must(Array.isArray(r.loans), 'delinquency_feed', raw, 'loans');
  const seen = new Set<string>();
  for (const l of r.loans as unknown[]) {
    must(isObject(l), 'delinquency_feed', raw, 'loan');
    const x = l as Record<string, unknown>;
    must(typeof x.accountNumber === 'string' && x.accountNumber.length > 0, 'delinquency_feed', raw, 'accountNumber');
    must(!seen.has(x.accountNumber as string), 'delinquency_feed', raw, 'duplicate accountNumber');
    seen.add(x.accountNumber as string);
    must(typeof x.borrowerName === 'string', 'delinquency_feed', raw, 'borrowerName');
    must(Number.isInteger(x.daysPastDue) && (x.daysPastDue as number) > 0, 'delinquency_feed', raw, 'daysPastDue');
    must(typeof x.overdueAmount === 'string' && DECIMAL.test(x.overdueAmount), 'delinquency_feed', raw, 'overdueAmount');
    must(typeof x.outstandingBalance === 'string' && DECIMAL.test(x.outstandingBalance), 'delinquency_feed', raw, 'outstandingBalance');
    must(typeof x.source === 'string', 'delinquency_feed', raw, 'source');
    must(x.simulated === true, 'delinquency_feed', raw, 'simulated');
    must(x.applicationId === undefined || (typeof x.applicationId === 'string' && x.applicationId.length > 0), 'delinquency_feed', raw, 'applicationId');
    must(x.missedInstallments === undefined || Array.isArray(x.missedInstallments), 'delinquency_feed', raw, 'missedInstallments');
    for (const i of (x.missedInstallments ?? []) as unknown[]) {
      must(isObject(i), 'delinquency_feed', raw, 'missedInstallment');
      const m = i as Record<string, unknown>;
      must(Number.isInteger(m.number) && (m.number as number) > 0, 'delinquency_feed', raw, 'missedInstallment.number');
      must(typeof m.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.dueDate), 'delinquency_feed', raw, 'missedInstallment.dueDate');
      must(typeof m.amount === 'string' && DECIMAL.test(m.amount), 'delinquency_feed', raw, 'missedInstallment.amount');
    }
  }
  return raw as DelinquencyFeedResult;
}

export function parseVirusScanResult(raw: unknown): VirusScanResult {
  must(isObject(raw), 'virus_scan', raw, 'not an object');
  const r = raw as Record<string, unknown>;
  must(r.verdict === 'clean' || r.verdict === 'infected', 'virus_scan', raw, 'verdict');
  must(r.signature === undefined || typeof r.signature === 'string', 'virus_scan', raw, 'signature');
  must(r.simulated === true, 'virus_scan', raw, 'simulated');
  return raw as VirusScanResult;
}
