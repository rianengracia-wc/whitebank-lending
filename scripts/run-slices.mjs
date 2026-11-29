// Slice runner: `node scripts/run-slices.mjs [--base <ref>] [--scope <text>] [--hc] <id>...` makes a worktree and branch
// per slice and starts (or prints the command for) the Claude session at the step the slice is at: propose, plan or ship.
// `--status <id>...` prints one line per slice. The session still stops at the human gates of each step.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.env.WBC_ROOT ?? 'C:/wbc';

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

/** Where a slice is: no finished proposal -> propose; no approved waves.md -> plan; else ship. `wavesMd` is null when absent. */
export function nextStep({ hasProposal, hasTasks, wavesMd }) {
  if (!hasProposal || !hasTasks) return 'propose';
  if (wavesMd == null || !/^Status:\s*approved\s*$/im.test(wavesMd)) return 'plan';
  return 'ship';
}

/** The slash command that runs a step. A proposal takes the scope as its description when one is given. */
export function stepCommand(step, id, scope) {
  if (step === 'propose') return scope ? `/openspec-propose ${id}: ${scope}` : `/openspec-propose ${id}`;
  if (step === 'plan') return `/plan-change ${id}`;
  return `/ship-change ${id}`;
}

export function sessionCommand(id, dir, step = 'ship', scope) {
  return `cd "${dir}" && claude "${stepCommand(step, id, scope)}"`;
}

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

function stepOf(id, dir) {
  const change = join(dir, 'openspec', 'changes', id);
  const waves = join(change, 'waves.md');
  return nextStep({
    hasProposal: existsSync(join(change, 'proposal.md')),
    hasTasks: existsSync(join(change, 'tasks.md')),
    wavesMd: existsSync(waves) ? readFileSync(waves, 'utf8') : null,
  });
}

function takeOption(argv, name) {
  const at = argv.indexOf(name);
  return at >= 0 ? argv.splice(at, 2)[1] : undefined;
}

function main(argv) {
  const base = takeOption(argv, '--base') ?? 'develop';
  const scope = takeOption(argv, '--scope');
  const status = argv.includes('--status');
  const launch = argv.includes('--hc');
  const ids = argv.filter((a) => !a.startsWith('--'));
  if (!ids.length) throw new Error('usage: run-slices.mjs [--status] [--base <ref>] [--scope <text>] [--hc] <id>...');
  for (const id of ids) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`bad slice id: ${id}`);
    const dir = join(ROOT, id);
    if (status) {
      const f = join(dir, 'openspec', 'changes', id, 'ship-state.md');
      console.log(statusLine(id, existsSync(f) ? readFileSync(f, 'utf8') : null));
      continue;
    }
    if (!existsSync(dir)) git('worktree', 'add', dir, '-b', `feat/${id}`, base);
    const step = stepOf(id, dir);
    if (launch) {
      // shortcut: assumes `hc` is on PATH and a name is free; a name clash makes hc fail loudly, rename the old terminal.
      execFileSync('hc', ['run', '--bg', '--name', id, '--cwd', dir, '--outlive-parent', 'claude', stepCommand(step, id, scope)], { stdio: 'inherit' });
      console.log(`${id}: started the ${step} step in ${dir} (hc attach ${id})`);
    } else {
      console.log(`${id} [${step}]: ${sessionCommand(id, dir, step, scope)}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
