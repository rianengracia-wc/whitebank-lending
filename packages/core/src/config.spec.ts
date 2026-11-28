import { loadConfig, loadDatabaseConfig } from './config';

const SECRET = 'a-test-secret-at-least-32-chars-long';

describe('loadConfig', () => {
  it('H11 fails with a message naming the missing DATABASE_URL', () => {
    expect(() => loadConfig({ JWT_SECRET: SECRET })).toThrow(/DATABASE_URL/);
  });

  it('H11 fails with a message naming the missing JWT_SECRET', () => {
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x' })).toThrow(/JWT_SECRET/);
  });

  it('H11 refuses a JWT_SECRET that is too short without echoing it', () => {
    const attempt = () => loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: 'short-secret' });
    expect(attempt).toThrow(/JWT_SECRET/);
    expect(attempt).not.toThrow(/short-secret/);
  });

  it('H11 refuses the placeholder secret in production but not in development', () => {
    const env = { DATABASE_URL: 'postgres://x', JWT_SECRET: 'change-me-to-a-long-random-local-secret' };
    expect(() => loadConfig({ ...env, NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(loadConfig({ ...env, NODE_ENV: 'development' }).jwtSecret).toBe(env.JWT_SECRET);
  });

  it('defaults PORT to 3001 and reads the settings', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: SECRET })).toEqual({
      databaseUrl: 'postgres://x',
      port: 3001,
      jwtSecret: SECRET,
    });
  });

  it('H11 names an invalid PORT without echoing values', () => {
    const env = { DATABASE_URL: 'postgres://secret', JWT_SECRET: SECRET, PORT: 'abc' };
    expect(() => loadConfig(env)).toThrow(/PORT/);
    expect(() => loadConfig(env)).not.toThrow(/secret/);
  });
});

describe('loadDatabaseConfig', () => {
  it('needs only DATABASE_URL, so migrations and the seed run without a token secret', () => {
    expect(loadDatabaseConfig({ DATABASE_URL: 'postgres://x' })).toEqual({ databaseUrl: 'postgres://x' });
  });

  it('names DATABASE_URL when it is missing', () => {
    expect(() => loadDatabaseConfig({})).toThrow(/DATABASE_URL/);
  });
});
