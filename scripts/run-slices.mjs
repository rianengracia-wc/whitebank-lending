// Slice runner: `node scripts/run-slices.mjs [--base <ref>] <id>...` makes a worktree and branch per slice
// and prints the command that starts its Claude session. `--status <id>...` prints one line per slice.
// It never launches a session: /ship-change has human gates, so a person starts and answers each one.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.env.WBC_ROOT ?? 'C:\wbc';

export function parseState(md) {
  const s = {};
  for (const line of md.split(/\r?\n/)) {
    const m = /^([A-Za-z ]+):\s*(.*)$/.exec(line);
    if (m) s[m[1].trim().toLowerCase()] = m[2].trim();
  }
  return s;
}

export function statusLine(id, md) {
  if (md == null) return `${id} | not started | no ship-state.md`;
  const s = parseState(md);
  const g = (k) => s[k] || '-';
  return `${id} | ${g('status')} | wave ${g('wave')} | open: ${g('open decisions')} | last: ${g('last result')}`;
}

export function sessionCommand(id, dir) {
  return `cd "${dir}" && claude "/ship-change ${id}"`;
}

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

function main(argv) {
  const baseAt = argv.indexOf('--base');
  const base = baseAt >= 0 ? argv.splice(baseAt, 2)[1] : 'develop';
  const status = argv.includes('--status');
  const ids = argv.filter((a) => !a.startsWith('--'));
  if (!ids.length) throw new Error('usage: run-slices.mjs [--status] [--base <ref>] <id>...');
  for (const id of ids) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`bad slice id: ${id}`);
    const dir = join(ROOT, id);
    if (status) {
      const f = join(dir, 'openspec', 'changes', id, 'ship-state.md');
      console.log(statusLine(id, existsSync(f) ? readFileSync(f, 'utf8') : null));
      continue;
    }
    if (!existsSync(dir)) git('worktree', 'add', dir, '-b', `feat/${id}`, base);
    console.log(`${id}: ${sessionCommand(id, dir)}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
