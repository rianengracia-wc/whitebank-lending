import { loadConfig } from './config';

describe('loadConfig', () => {
  it('H11 fails with a message naming the missing DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it('defaults PORT to 3001 and reads DATABASE_URL', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://x' })).toEqual({
      databaseUrl: 'postgres://x',
      port: 3001,
    });
  });

  it('H11 names an invalid PORT without echoing values', () => {
    expect(() => loadConfig({ DATABASE_URL: 'postgres://secret', PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ DATABASE_URL: 'postgres://secret', PORT: 'abc' })).not.toThrow(/secret/);
  });
});
