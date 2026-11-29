// Checks the submission deliverables in docs/submission: word limits, required parts
// and diagrams, and relative links. Exits 1 and prints each problem when one fails.
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';

export const EVIDENCE_MAX = 500;
export const NOTES_MAX = 3000;
export const NOTES_MIN = 1500;

const NOTE_PARTS = [
  ['problem and scope', /problem|scope/i],
  ['referred-loan journey', /journey/i],
  ['system view', /system|component/i],
  ['lifecycle and data model', /lifecycle|data model/i],
  ['security boundaries', /security/i],
  ['technical decisions', /decision/i],
  ['limitations and next steps', /limitation/i],
];
const SYSTEM_PART = 2;
const LIFECYCLE_PART = 3;
const DECISIONS_PART = 5;

const EVIDENCE_TOPICS = [
  ['task and context', /task|context/i],
  ['output reviewed', /output|reviewed/i],
  ['verification', /verif/i],
  ['correction or rejection', /correct|reject/i],
  ['AI versus human decisions', /human|decid|owner/i],
  ['tools', /tool/i],
  ['limitations', /limitation/i],
];

const FENCE = /```[\s\S]*?```/g;

// Markdown punctuation is not a word (assumption A2): a token needs a letter or digit.
export function wordCount(text) {
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

function withoutTitle(text) {
  return text.replace(/^# .*\r?\n?/m, '');
}

// Splits at `## ` headings; text before the first one is the intro.
// shortcut: a "# " or "## " line inside a code block is misread, upgrade to a fence-aware parse if the notes ever put headings in code.
function sections(text) {
  const parts = text.split(/^(?=## )/m);
  const intro = parts[0].startsWith('## ') ? '' : parts.shift();
  return { intro, list: parts.map((p) => ({ heading: p.split('\n')[0].replace(/^## /, '').trim(), body: p })) };
}

function checkLinks({ path, text }, exists) {
  const problems = [];
  for (const [, link] of text.matchAll(/\]\(([^)\s#]+)[^)]*\)/g)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue;
    if (!exists(posix.join(posix.dirname(path), link))) problems.push(`${path}: broken link ${link}`);
  }
  return problems;
}

function checkEvidence(evidence) {
  const problems = [];
  const body = withoutTitle(evidence.text);
  const words = wordCount(body);
  if (words > EVIDENCE_MAX) problems.push(`${evidence.path}: ${words} words, limit ${EVIDENCE_MAX}`);
  const headings = sections(body).list.map((s) => s.heading);
  for (const [name, re] of EVIDENCE_TOPICS) {
    if (!headings.some((h) => re.test(h))) problems.push(`${evidence.path}: missing topic "${name}"`);
  }
  return problems;
}

function checkNotes(notes) {
  const problems = [];
  const body = withoutTitle(notes.text);
  const all = sections(body);
  const refAt = all.list.findIndex((s) => /^references$/i.test(s.heading));
  const parts = refAt < 0 ? all.list : all.list.slice(0, refAt);
  const counted = [all.intro, ...parts.map((s) => s.body)].join('\n').replace(FENCE, ' ');
  const words = wordCount(counted);
  if (words > NOTES_MAX) problems.push(`${notes.path}: ${words} words in the body, limit ${NOTES_MAX}`);
  if (words < NOTES_MIN) problems.push(`${notes.path}: ${words} words in the body, minimum ${NOTES_MIN}`);

  const found = NOTE_PARTS.map(([name, re]) => {
    const at = parts.findIndex((s) => re.test(s.heading));
    if (at < 0) problems.push(`${notes.path}: missing part "${name}"`);
    return at;
  });
  const present = found.filter((i) => i >= 0);
  if (present.some((at, i) => i > 0 && at <= present[i - 1])) problems.push(`${notes.path}: parts are out of order`);

  const decisions = found[DECISIONS_PART] >= 0 ? parts[found[DECISIONS_PART]].body : null;
  if (decisions !== null) {
    const n = (decisions.replace(FENCE, '').match(/^### /gm) ?? []).length;
    if (n !== 3) problems.push(`${notes.path}: ${n} decisions under "technical decisions", exactly 3 required`);
  }
  for (const i of [SYSTEM_PART, LIFECYCLE_PART]) {
    if (found[i] >= 0 && !/```mermaid/.test(parts[found[i]].body)) {
      problems.push(`${notes.path}: no mermaid diagram under "${NOTE_PARTS[i][0]}"`);
    }
  }
  return problems;
}

export function checkDeliverables({ evidence, notes, exists }) {
  return [...checkEvidence(evidence), ...checkNotes(notes), ...checkLinks(evidence, exists), ...checkLinks(notes, exists)];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = { evidence: 'docs/submission/ai-evidence.md', notes: 'docs/submission/design-notes.md' };
  const missing = Object.values(paths).filter((p) => !existsSync(p));
  for (const p of missing) console.error(`${p}: missing file (run from the repo root)`);
  if (missing.length) process.exit(1);
  const read = (path) => ({ path, text: readFileSync(path, 'utf8') });
  const problems = checkDeliverables({ evidence: read(paths.evidence), notes: read(paths.notes), exists: existsSync });
  for (const p of problems) console.error(p);
  if (problems.length) process.exit(1);
  console.log('deliverables ok');
}
