import { itWithDb, runScript, UNREACHABLE_URL } from './test-utils';

describe('H11 configuration fails fast', () => {
  it('H11 exits non-zero naming JWT_SECRET when it is missing and does not listen', () => {
    const r = runScript('main.ts', [], { DATABASE_URL: 'postgres://u:p@127.0.0.1:1/db', JWT_SECRET: '', PORT: '3998' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('JWT_SECRET');
    expect(r.stdout).not.toMatch(/successfully started|Listening/i);
  });

  it('H11 exits non-zero naming DATABASE_URL and does not listen', () => {
    const r = runScript('main.ts', [], { DATABASE_URL: '', PORT: '3999' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('DATABASE_URL');
    expect(r.stdout).not.toMatch(/successfully started|Listening/i);
  });
});

describe('migration scripts', () => {
  it('D9 exits non-zero with a "could not reach the database" message when unreachable', () => {
    const r = runScript('migrate.ts', ['run'], { DATABASE_URL: UNREACHABLE_URL });
    expect(r.status).not.toBe(0);
    expect(r.stderr.toLowerCase()).toContain('could not reach the database');
    expect(r.stderr + r.stdout).not.toContain('topsecretpw');
  });

  itWithDb('D8 with no pending migrations the script exits 0 and reports nothing to apply', () => {
    const first = runScript('migrate.ts', ['run'], {}); // applies the schema if it is not there yet
    expect(first.status).toBe(0);
    const r = runScript('migrate.ts', ['run'], {});
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('No migrations to apply');
  });
});
