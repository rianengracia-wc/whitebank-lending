import type { DataSource } from 'typeorm';
import { seed } from './seed';

describe('seed production guard', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('refuses to seed demo users in production, before touching the database', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_DEMO_SEED;
    await expect(seed({} as DataSource)).rejects.toThrow(/production/);
  });
});