import { itWithDb, runScript, UNREACHABLE_URL } from './test-utils';

describe('H11 configuration fails fast', () => {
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

  itWithDb('D8 an empty migration set exits 0 and reports nothing to apply', () => {
    const r = runScript('migrate.ts', ['run'], {});
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('No migrations to apply');
  });
});
