// Slice runner: `node scripts/run-slices.mjs [--plan] [--ready] [--add <id> [--depends a,b] [--scope <text>] [--migrations <range>]] [--base <ref>] [--hc] [<id>...]` makes a worktree and branch
// per slice and starts (or prints the command for) the Claude session at the step the slice is at: propose, plan or ship.
// `--plan` prints each slice of openspec/slices.json as merged, running, ready or blocked; `--ready` selects the ready ones;
// `--status <id>...` prints one line per slice. The session still stops at the human gates of each step.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/**
 * Where each slice is, from the plan (openspec/slices.json) and what exists on disk. `merged` = its change is archived on
 * develop; `running` = it has a worktree; `ready` = every dependency is merged; else `blocked` by the unmerged ones.
 */
export function slicePlan(slices, { merged, started }) {
  return slices.map((s) => {
    if (merged.has(s.id)) return { id: s.id, state: 'merged', waitingOn: [] };
    const waitingOn = (s.dependsOn ?? []).filter((d) => !merged.has(d));
    if (started.has(s.id)) return { id: s.id, state: 'running', waitingOn };
    return { id: s.id, state: waitingOn.length ? 'blocked' : 'ready', waitingOn };
  });
}

/** Problems with a plan: bad or duplicate ids, a dependency that is not in the plan, a dependency loop. Empty when sound. */
export function planProblems(slices) {
  const problems = [];
  const ids = new Set();
  for (const s of slices) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(s.id ?? '')) problems.push(`bad slice id: ${s.id}`);
    if (ids.has(s.id)) problems.push(`duplicate slice: ${s.id}`);
    ids.add(s.id);
  }
  for (const s of slices) for (const d of s.dependsOn ?? []) if (!ids.has(d)) problems.push(`${s.id} depends on unknown slice ${d}`);
  const deps = new Map(slices.map((s) => [s.id, s.dependsOn ?? []]));
  const visiting = new Set();
  const done = new Set();
  const visit = (id) => {
    if (done.has(id) || !deps.has(id)) return;
    if (visiting.has(id)) { problems.push(`dependency loop through ${id}`); return; }
    visiting.add(id);
    for (const d of deps.get(id)) visit(d);
    visiting.delete(id);
    done.add(id);
  };
  for (const id of deps.keys()) visit(id);
  return problems;
}

/** The plan with one slice added; throws when the result would not be sound. */
export function addSlice(slices, { id, dependsOn = [], scope, migrations }) {
  const entry = { id, dependsOn, ...(migrations ? { migrations } : {}), ...(scope ? { scope } : {}) };
  const next = [...slices, entry];
  const problems = planProblems(next);
  if (problems.length) throw new Error(problems.join('; '));
  return next;
}

export function planLine(r) {
  return `${r.id} | ${r.state}${r.waitingOn.length ? ` | waiting for ${r.waitingOn.join(', ')}` : ''}`;
}

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

const archivedIds = () => {
  const dir = join('openspec', 'changes', 'archive');
  return new Set(existsSync(dir) ? readdirSync(dir).map((n) => n.replace(/^\d{4}-\d{2}-\d{2}-/, '')) : []);
};

const PLAN_FILE = join('openspec', 'slices.json');
const loadSlices = () => {
  const slices = JSON.parse(readFileSync(PLAN_FILE, 'utf8')).slices;
  const problems = planProblems(slices);
  if (problems.length) throw new Error(`${PLAN_FILE}: ${problems.join('; ')}`);
  return slices;
};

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
  const scopeOption = takeOption(argv, '--scope');
  const addId = takeOption(argv, '--add');
  const depends = takeOption(argv, '--depends');
  const migrations = takeOption(argv, '--migrations');
  if (addId) {
    const current = existsSync(PLAN_FILE) ? loadSlices() : [];
    const next = addSlice(current, { id: addId, dependsOn: depends ? depends.split(',') : [], scope: scopeOption, migrations });
    writeFileSync(PLAN_FILE, JSON.stringify({ slices: next }, null, 2) + '\n');
    console.log(`added ${addId} to ${PLAN_FILE}`);
    return;
  }
  const status = argv.includes('--status');
  const launch = argv.includes('--hc');
  const slices = existsSync(join('openspec', 'slices.json')) ? loadSlices() : [];
  const rows = slicePlan(slices, { merged: archivedIds(), started: new Set(slices.map((s) => s.id).filter((id) => existsSync(join(ROOT, id)))) });
  if (argv.includes('--plan')) {
    for (const r of rows) console.log(planLine(r));
    return;
  }
  let ids = argv.filter((a) => !a.startsWith('--'));
  if (argv.includes('--ready')) ids = [...ids, ...rows.filter((r) => r.state === 'ready').map((r) => r.id)];
  if (!ids.length) throw new Error('usage: run-slices.mjs [--plan] [--ready] [--status] [--base <ref>] [--scope <text>] [--hc] [<id>...]');
  for (const id of ids) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`bad slice id: ${id}`);
    const row = rows.find((r) => r.id === id);
    if (row?.state === 'blocked' && !argv.includes('--force')) throw new Error(`${id} is blocked: waiting for ${row.waitingOn.join(', ')} to be merged (use --force to start it stacked on ${base})`);
    const dir = join(ROOT, id);
    if (status) {
      const f = join(dir, 'openspec', 'changes', id, 'ship-state.md');
      console.log(statusLine(id, existsSync(f) ? readFileSync(f, 'utf8') : null));
      continue;
    }
    if (!existsSync(dir)) git('worktree', 'add', dir, '-b', `feat/${id}`, base);
    const step = stepOf(id, dir);
    const scope = scopeOption ?? slices.find((x) => x.id === id)?.scope;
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
