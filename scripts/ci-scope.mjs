// Prints the turbo filter for CI: `--filter=...[<base>]`, or nothing (run everything)
// when a root file that affects every package changed.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT_FILES = ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'turbo.json', 'tsconfig.base.json', 'eslint.config.mjs'];

export function scopeFilter(changedFiles, base) {
  const global = changedFiles.some((f) => ROOT_FILES.includes(f) || f.startsWith('.github/workflows/'));
  return global ? '' : `--filter=...[${base}]`;
}

export function changedFiles(base) {
  const out = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' });
  return out.split('\n').map((l) => l.trim()).filter(Boolean);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2] ?? 'origin/develop';
  console.log(scopeFilter(changedFiles(base), base));
}
