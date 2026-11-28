import bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { DEMO_PASSWORD, MARIA, PRODUCT, RULESET_V1, SEED_IDS, SEED_USERS, TENANT_ID } from './seed-data';

/**
 * Idempotent seed: running it twice leaves exactly one of each row. Seeds the tenant's product, rule set v1,
 * the four staff users and Maria Santos in the simulated core. Synthetic data only.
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
      `INSERT INTO ruleset_versions (id, tenant_id, product_id, version, config)
       VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
      [SEED_IDS.ruleSetV1, TENANT_ID, SEED_IDS.product, RULESET_V1.version, JSON.stringify(RULESET_V1)],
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
  });
}
