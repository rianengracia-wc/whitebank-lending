import bcrypt from 'bcryptjs';
import { DataSource, EntityManager } from 'typeorm';
import { COLLECTIONS_CONFIG_V1, CONSENT_TEXTS, CONSENT_TEXT_VERSION, DEMO_PASSWORD, DOCUMENT_CHECKLIST_V1, DOCUMENT_RETENTION_YEARS, HOLIDAYS_V1, HOLIDAY_CALENDAR_VERSION, MARIA, OVERRIDE_REASONS, PRODUCT, RULESET_V1, RULESET_V2, SEED_IDS, SEED_USERS, SIM_DELINQUENT_LOANS, TENANT_ID, WHITEBANK_TENANT_SETTINGS } from './seed-data';
import { TEST_PERSONAS } from './simulators/personas';

/** One named unit of seed data. It runs at most once per database, recorded in the seeders table; it must be insert-only. */
export interface Seeder {
  name: string;
  run(m: EntityManager): Promise<void>;
}

const referenceData: Seeder = {
  name: 'reference-data',
  async run(m) {
    await m.query(
      `INSERT INTO products (id, tenant_id, code, name, min_amount, max_amount, min_tenor_months, max_tenor_months, annual_rate)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.product, TENANT_ID, PRODUCT.code, PRODUCT.name, PRODUCT.minAmount, PRODUCT.maxAmount, PRODUCT.minTenorMonths, PRODUCT.maxTenorMonths, PRODUCT.annualRate],
    );
    await m.query(
      `INSERT INTO ruleset_versions (id, tenant_id, product_id, version, config, status)
       VALUES ($1,$2,$3,$4,$5,'archived') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ruleSetV1, TENANT_ID, SEED_IDS.product, RULESET_V1.version, JSON.stringify(RULESET_V1)],
    );
    // v2 is the Published version, which intake pins to new applications; v1 is kept Archived so its decisions replay.
    await m.query(
      `INSERT INTO ruleset_versions (id, tenant_id, product_id, version, config, status, published_at, effective_from, created_at)
       VALUES ($1,$2,$3,$4,$5,'published', now(), now(), now() + interval '1 second') ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ruleSetV2, TENANT_ID, SEED_IDS.product, RULESET_V2.version, JSON.stringify(RULESET_V2)],
    );
    for (const o of OVERRIDE_REASONS) {
      await m.query(`INSERT INTO override_reason_codes (code, tenant_id, label) VALUES ($1,$2,$3) ON CONFLICT (code) DO NOTHING`, [o.code, TENANT_ID, o.label]);
    }
    const t = WHITEBANK_TENANT_SETTINGS;
    await m.query(
      `INSERT INTO tenant_settings (tenant_id, version, active, product_name, logo_url, theme, locale, currency, date_style, time_zone)
       VALUES ($1,$2,true,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (tenant_id, version) DO NOTHING`,
      [TENANT_ID, t.version, t.productName, t.logoUrl, JSON.stringify(t.theme), t.locale, t.currency, t.dateStyle, t.timeZone],
    );
  },
};

/** S5a: the document checklist and retention rules. Its own seeder so a database where reference-data already ran still gets them. */
const documentReferenceData: Seeder = {
  name: 'document-reference-data',
  async run(m) {
    await m.query(
      `INSERT INTO document_checklists (tenant_id, product_id, version, items)
       VALUES ($1,$2,$3,$4) ON CONFLICT (product_id, version) DO NOTHING`,
      [TENANT_ID, SEED_IDS.product, DOCUMENT_CHECKLIST_V1.version, JSON.stringify(DOCUMENT_CHECKLIST_V1.items)],
    );
    for (const [documentType, years] of Object.entries(DOCUMENT_RETENTION_YEARS)) {
      await m.query(`INSERT INTO document_retention_rules (document_type, tenant_id, years) VALUES ($1,$2,$3) ON CONFLICT (document_type) DO NOTHING`, [documentType, TENANT_ID, years]);
    }
  },
};

const demoUsers: Seeder = {
  name: 'demo-users',
  async run(m) {
    const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
    for (const u of SEED_USERS) {
      await m.query(
        `INSERT INTO users (id, tenant_id, username, full_name, role, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [u.id, TENANT_ID, u.username, u.fullName, u.role, hash],
      );
    }
  },
};

const demoApplicants: Seeder = {
  name: 'demo-applicants',
  async run(m) {
    await m.query(
      `INSERT INTO sim_customers (id, tenant_id, name, date_of_birth, monthly_income, employment_years)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.mariaCustomer, TENANT_ID, MARIA.name, MARIA.dateOfBirth, MARIA.monthlyIncome, MARIA.employmentYears],
    );
    await m.query(
      `INSERT INTO applicants (id, tenant_id, name, customer_id) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.mariaApplicant, TENANT_ID, MARIA.name, SEED_IDS.mariaCustomer],
    );
    // Joel Reyes (F2, a thin file) and Ramon Cruz (F6, a sanctions hit): personas in simulators/personas.ts.
    for (const [applicantId, persona] of [
      [SEED_IDS.joelApplicant, TEST_PERSONAS.joel],
      [SEED_IDS.ramonApplicant, TEST_PERSONAS.ramon],
    ] as const) {
      await m.query(
        `INSERT INTO sim_customers (id, tenant_id, name, date_of_birth, monthly_income, employment_years)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [persona.customerId, TENANT_ID, persona.name, persona.dateOfBirth, persona.monthlyIncome, persona.employmentYears],
      );
      await m.query(
        `INSERT INTO applicants (id, tenant_id, name, customer_id) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
        [applicantId, TENANT_ID, persona.name, persona.customerId],
      );
    }
  },
};

/** S10b: the simulated consent texts (v3.2). Its own seeder, so a database seeded before the consent tables existed still gets them. */
const consentTexts: Seeder = {
  name: 'consent-texts',
  async run(m) {
    for (const c of CONSENT_TEXTS) {
      await m.query(
        `INSERT INTO consent_texts (tenant_id, type, version, text, simulated) VALUES ($1,$2,$3,$4,true) ON CONFLICT (tenant_id, type, version) DO NOTHING`,
        [TENANT_ID, c.type, CONSENT_TEXT_VERSION, c.text],
      );
    }
  },
};

/**
 * S8a collections core: the collector Jun Ramos, the versioned collections configuration v1 and four SIMULATED delinquent
 * loans in the simulated core's feed. A separate seeder, so a database that ran the earlier ones (a deployed one) still gets
 * them; insert-only, so a fresh database where demo-users already added Jun is safe.
 */
const collectionsDemo: Seeder = {
  name: 'collections-demo',
  async run(m) {
    const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
    for (const u of SEED_USERS.filter((x) => x.role === 'collections')) {
      await m.query(
        `INSERT INTO users (id, tenant_id, username, full_name, role, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [u.id, TENANT_ID, u.username, u.fullName, u.role, hash],
      );
    }
    await m.query(
      `INSERT INTO collections_config (tenant_id, version, config) VALUES ($1,$2,$3) ON CONFLICT (tenant_id, version) DO NOTHING`,
      [TENANT_ID, COLLECTIONS_CONFIG_V1.version, JSON.stringify(COLLECTIONS_CONFIG_V1)],
    );
    for (const l of SIM_DELINQUENT_LOANS) {
      await m.query(
        `INSERT INTO sim_delinquent_loans (id, tenant_id, account_number, borrower_name, days_past_due, overdue_amount, outstanding_balance)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
        [l.id, TENANT_ID, l.accountNumber, l.borrowerName, l.daysPastDue, l.overdueAmount, l.outstandingBalance],
      );
    }
  },
};

/** S9c: the SIMULATED holiday calendar v1 (LND-PLT-005). Its own seeder, so a database seeded earlier still gets it; insert-only. */
const holidayCalendar: Seeder = {
  name: 'holiday-calendar',
  async run(m) {
    await m.query(`INSERT INTO holiday_calendars (tenant_id, version, active) VALUES ($1,$2,true) ON CONFLICT (tenant_id, version) DO NOTHING`, [TENANT_ID, HOLIDAY_CALENDAR_VERSION]);
    for (const h of HOLIDAYS_V1) {
      await m.query(
        `INSERT INTO holidays (tenant_id, calendar_version, holiday_date, name, kind) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (tenant_id, calendar_version, holiday_date) DO NOTHING`,
        [TENANT_ID, HOLIDAY_CALENDAR_VERSION, h.date, h.name, h.kind],
      );
    }
  },
};

/** In the order they run: later ones refer to rows of earlier ones. Append a new seeder; never edit one that has shipped. */
export const SEEDERS: Seeder[] = [referenceData, demoUsers, demoApplicants, documentReferenceData, consentTexts, collectionsDemo, holidayCalendar];

/**
 * Runs every seeder not yet recorded in the seeders table, in order, in one transaction with its record, and returns
 * the names it ran. Every statement is also insert-only (ON CONFLICT DO NOTHING), so a database seeded before the
 * table existed, or one that holds other data, is safe. Synthetic data only.
 */
export async function seed(dataSource: DataSource, seeders: Seeder[] = SEEDERS): Promise<string[]> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to seed demo users in production. Set ALLOW_DEMO_SEED=true to override.');
  }
  const ran: string[] = [];
  await dataSource.transaction(async (m) => {
    for (const s of seeders) {
      // A concurrent start waits on this key until the other transaction ends, then finds the name taken.
      const claimed = (await m.query(
        `WITH ins AS (INSERT INTO seeders (name) VALUES ($1) ON CONFLICT (name) DO NOTHING RETURNING name) SELECT name FROM ins`,
        [s.name],
      )) as unknown[];
      if (claimed.length === 0) continue;
      await s.run(m);
      ran.push(s.name);
    }
  });
  return ran;
}
