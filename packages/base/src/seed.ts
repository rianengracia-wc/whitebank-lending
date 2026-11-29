import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { DEMO_PASSWORD, DOCUMENT_CHECKLIST_V1, DOCUMENT_RETENTION_YEARS, MARIA, OVERRIDE_REASONS, PRODUCT, RULESET_V1, RULESET_V2, SEED_IDS, SEED_USERS, TENANT_ID, WHITEBANK_TENANT_SETTINGS } from './seed-data';
import { TEST_PERSONAS } from './simulators/personas';

/**
 * Idempotent seed: running it twice leaves exactly one of each row. Seeds the tenant's product, rule set v1,
 * the staff users and Maria Santos in the simulated core. Synthetic data only.
 */
export async function seed(dataSource: DataSource): Promise<void> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to seed demo users in production. Set ALLOW_DEMO_SEED=true to override.');
  }
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  await dataSource.transaction(async (m) => {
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
    await m.query(
      `INSERT INTO document_checklists (tenant_id, product_id, version, items)
       VALUES ($1,$2,$3,$4) ON CONFLICT (product_id, version) DO NOTHING`,
      [TENANT_ID, SEED_IDS.product, DOCUMENT_CHECKLIST_V1.version, JSON.stringify(DOCUMENT_CHECKLIST_V1.items)],
    );
    for (const [documentType, years] of Object.entries(DOCUMENT_RETENTION_YEARS)) {
      await m.query(`INSERT INTO document_retention_rules (document_type, tenant_id, years) VALUES ($1,$2,$3) ON CONFLICT (document_type) DO NOTHING`, [documentType, TENANT_ID, years]);
    }
    for (const o of OVERRIDE_REASONS) {
      await m.query(`INSERT INTO override_reason_codes (code, tenant_id, label) VALUES ($1,$2,$3) ON CONFLICT (code) DO NOTHING`, [o.code, TENANT_ID, o.label]);
    }
    const t = WHITEBANK_TENANT_SETTINGS;
    await m.query(
      `INSERT INTO tenant_settings (tenant_id, version, active, product_name, logo_url, theme, locale, currency, date_style, time_zone)
       VALUES ($1,$2,true,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (tenant_id, version) DO NOTHING`,
      [TENANT_ID, t.version, t.productName, t.logoUrl, JSON.stringify(t.theme), t.locale, t.currency, t.dateStyle, t.timeZone],
    );
    for (const u of SEED_USERS) {
      await m.query(
        `INSERT INTO users (id, tenant_id, username, full_name, role, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
        [u.id, TENANT_ID, u.username, u.fullName, u.role, hash],
      );
    }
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
  });
}
