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

  it('AC-RL-05 defaults PORT to 3001, the throttle to 600 per 60000 ms, and reads the settings', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: SECRET })).toEqual({
      databaseUrl: 'postgres://x',
      port: 3001,
      jwtSecret: SECRET,
      demoMode: false,
      portTimeoutMs: 2000,
      portMaxAttempts: 3,
      portBackoffMs: 200,
      throttleLimit: 600,
      throttleTtlMs: 60000,
      appEnv: 'develop',
    });
  });

  it.each(['0', 'many'])('AC-RL-05 THROTTLE_LIMIT %s fails naming the setting', (value) => {
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: SECRET, THROTTLE_LIMIT: value })).toThrow(/THROTTLE_LIMIT/);
  });

  describe('APP_ENV', () => {
    const base = { DATABASE_URL: 'postgres://x', JWT_SECRET: SECRET };

    it('is required in production and named in the message', () => {
      expect(() => loadConfig({ ...base, NODE_ENV: 'production' })).toThrow(/APP_ENV/);
    });

    it('refuses an unknown name in production without echoing it', () => {
      const attempt = () => loadConfig({ ...base, NODE_ENV: 'production', APP_ENV: 'prod-secret-name' });
      expect(attempt).toThrow(/APP_ENV/);
      expect(attempt).not.toThrow(/prod-secret-name/);
    });

    it('reads develop and staging in production', () => {
      expect(loadConfig({ ...base, NODE_ENV: 'production', APP_ENV: 'staging' }).appEnv).toBe('staging');
      expect(loadConfig({ ...base, NODE_ENV: 'production', APP_ENV: 'develop' }).appEnv).toBe('develop');
    });

    it('defaults to develop outside production, and still refuses an unknown name', () => {
      expect(loadConfig({ ...base, NODE_ENV: 'development' }).appEnv).toBe('develop');
      expect(loadConfig(base).appEnv).toBe('develop');
      expect(() => loadConfig({ ...base, APP_ENV: 'prod' })).toThrow(/APP_ENV/);
    });
  });

  it('reads DEMO_MODE and the port retry settings (A21, A23)', () => {
    const c = loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: SECRET, DEMO_MODE: 'true', PORT_TIMEOUT_MS: '50', PORT_MAX_ATTEMPTS: '2', PORT_BACKOFF_MS: '0' });
    expect(c).toMatchObject({ demoMode: true, portTimeoutMs: 50, portMaxAttempts: 2, portBackoffMs: 0 });
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x', JWT_SECRET: SECRET, DEMO_MODE: 'yes' })).toThrow(/DEMO_MODE/);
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
