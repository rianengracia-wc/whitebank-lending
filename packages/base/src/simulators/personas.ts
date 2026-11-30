import type { DataSource, EntityManager } from 'typeorm';
import { MARIA, SEED_IDS, TENANT_ID } from '../seed-data';

/** One simulated person: the core's customer record plus the bureau and KYC answers. Synthetic data only. */
export interface Persona {
  customerId: string;
  name: string;
  dateOfBirth: string;
  monthlyIncome: string;
  employmentYears: number;
  bureau: {
    file: 'full' | 'thin' | 'none';
    monthlyObligations: string;
    existingDefault: boolean;
    delinquencies12m: number;
    creditHistoryYears: number;
  };
  kyc: { kyc: 'pass' | 'fail'; sanctionsHit: boolean; fraud: 'low' | 'medium' | 'high'; relatedParty?: boolean };
}

const CLEAN_BUREAU: Persona['bureau'] = {
  file: 'full',
  monthlyObligations: '16200.00',
  existingDefault: false,
  delinquencies12m: 0,
  creditHistoryYears: 6,
};
const CLEAN_KYC: Persona['kyc'] = { kyc: 'pass', sanctionsHit: false, fraud: 'low' };

type Override = Partial<Omit<Persona, 'customerId' | 'bureau'>> & { bureau?: Partial<Persona['bureau']> };

const make = (n: number, name: string, over: Override): Persona => ({
  customerId: `1f000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  name,
  dateOfBirth: MARIA.dateOfBirth,
  monthlyIncome: MARIA.monthlyIncome,
  employmentYears: MARIA.employmentYears,
  kyc: CLEAN_KYC,
  ...over,
  bureau: { ...CLEAN_BUREAU, ...over.bureau },
});

export const MARIA_PERSONA: Persona = {
  customerId: SEED_IDS.mariaCustomer,
  name: MARIA.name,
  dateOfBirth: MARIA.dateOfBirth,
  monthlyIncome: MARIA.monthlyIncome,
  employmentYears: MARIA.employmentYears,
  bureau: { ...CLEAN_BUREAU },
  kyc: { ...CLEAN_KYC },
};

/** Test-only personas. Each hits only its own knockout (or lands in its own band) at asOf 2026-11-28. */
export const TEST_PERSONAS = {
  age19: make(1, 'Test Age 19', { dateOfBirth: '2007-06-15' }),
  age66: make(2, 'Test Age 66', { dateOfBirth: '1960-01-01' }),
  existingDefault: make(3, 'Test Existing Default', { bureau: { existingDefault: true } }),
  dti50: make(4, 'Test DTI 50', { bureau: { monthlyObligations: '45000.00' } }),
  sanctionsHit: make(5, 'Test Sanctions Hit', { kyc: { kyc: 'pass', sanctionsHit: true, fraud: 'low' } }),
  // 580 + 60 file + 0 (1 delinquency) - 10 (dti 0.40) + 10 (3 years) + 6 (1 year) = 646
  referBand: make(6, 'Test Refer Band', {
    employmentYears: 1,
    bureau: { monthlyObligations: '36000.00', delinquencies12m: 1, creditHistoryYears: 3 },
  }),
  // 580 + 60 + 40 + 10 (dti 0.30) + 10 + 0 = 700. Every scorecard value is even, so 699 is not reachable by a persona.
  score700: make(7, 'Test Score 700', {
    employmentYears: 0,
    bureau: { monthlyObligations: '27000.00', creditHistoryYears: 3 },
  }),
  /** S2 Joel: thin file, score 612 (refer band). */
  joel: make(8, 'Joel Reyes', {
    dateOfBirth: '1995-05-20',
    monthlyIncome: '60000.00',
    employmentYears: 3,
    bureau: { file: 'thin', monthlyObligations: '15000.00', creditHistoryYears: 1 },
  }),
  /** S3 F6: Ramon Cruz, a simulated sanctions hit; everything else is clean, so only KO_SANCTIONS fails. */
  ramon: make(9, 'Ramon Cruz', {
    dateOfBirth: '1988-02-11',
    monthlyIncome: '55000.00',
    kyc: { kyc: 'pass', sanctionsHit: true, fraud: 'low' },
  }),
  /** S10a: clean KYC but a related party; Maria's values, so score 742 (approve band) and a referral only because of the flag. */
  relatedParty: make(10, 'Test Related Party', { kyc: { kyc: 'pass', sanctionsHit: false, fraud: 'low', relatedParty: true } }),
} satisfies Record<string, Persona>;

export const ALL_PERSONAS: Persona[] = [MARIA_PERSONA, ...Object.values(TEST_PERSONAS)];

export const personaFor = (customerId: string): Persona | undefined =>
  ALL_PERSONAS.find((p) => p.customerId === customerId);

/** Inserts the sim_customers rows of the test personas (idempotent). Tests only. */
export async function insertTestPersonas(db: DataSource | EntityManager): Promise<void> {
  for (const p of Object.values(TEST_PERSONAS)) {
    await db.query(
      `INSERT INTO sim_customers (id, tenant_id, name, date_of_birth, monthly_income, employment_years)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
      [p.customerId, TENANT_ID, p.name, p.dateOfBirth, p.monthlyIncome, p.employmentYears],
    );
  }
}
