// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const DIRS = ['apps/backoffice/components', 'apps/backoffice/app', 'packages/ui/src'];
// Formatting lives in lib/format.ts, lib/tenant.ts and packages/core, none of which are scanned here.
const RULES: [string, RegExp][] = [
  ['hard-coded currency code', /(['"`])[^'"`\n]*\b(PHP|USD|EUR)\b[^'"`\n]*\1/],
  ['direct Intl call', /\bIntl\./],
  ['direct toLocale*String call', /\.toLocale\w*String\(/],
];

export function findViolations(source: string): string[] {
  return RULES.filter(([, re]) => re.test(source)).map(([name]) => name);
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'node_modules' || n === '.next' ? [] : sources(p);
    return /\.(ts|tsx)$/.test(n) && !/\.(test|spec)\.tsx?$/.test(n) ? [p] : [];
  });
}

describe('AC-PLT-09 components do not format on their own', () => {
  it('no component or app file hard-codes a currency or calls Intl / toLocale*String', () => {
    const bad = DIRS.flatMap((d) => sources(join(ROOT, d))).flatMap((f) =>
      findViolations(readFileSync(f, 'utf8')).map((v) => `${relative(ROOT, f)}: ${v}`),
    );
    expect(bad).toEqual([]);
  });

  it('the guard fails on a deliberately bad fixture', () => {
    expect(findViolations(`const label = 'Amount (PHP)';`)).toContain('hard-coded currency code');
    expect(findViolations(`new Intl.NumberFormat('en-PH')`)).toContain('direct Intl call');
    expect(findViolations(`d.toLocaleString('en-PH')`)).toContain('direct toLocale*String call');
    expect(findViolations(`const ok = fmt.money(a.amount);`)).toEqual([]);
  });
});
