import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDeliverables, wordCount } from './check-deliverables.mjs';

const filler = (n) => Array(n).fill('word').join(' ');
const exists = () => true;

// Pads the text with filler so its words, minus the title line, total exactly `total`.
function padTo(text, total, title) {
  const have = wordCount(text.replace(title, '').replace(/```[\s\S]*?```/g, ' '));
  return text + '\n' + filler(total - have);
}

const EV_TITLE = '# Evidence';
const evidenceBase = `${EV_TITLE}
## Task and context
x
## AI output reviewed
x
## Verification
x
## Correction
x
## Human decisions
x
## Tools
x
## Limitations
x`;
const evidence = (total, text = evidenceBase) => ({ path: 'docs/submission/ai-evidence.md', text: padTo(text, total, EV_TITLE) });

const NT_TITLE = '# Notes';
const diagram = '```mermaid\nflowchart LR\n  A --> B\n```';
const decisions = (n) => Array.from({ length: n }, (_, i) => `### Decision ${i + 1}\nx`).join('\n');
function notesText({ drop, swap = false, decisionCount = 3, system = diagram, lifecycle = diagram, references = '' } = {}) {
  const parts = [
    ['1. Problem and scope', 'x'],
    ['2. Referred-loan journey', 'x'],
    ['3. System view', system],
    ['4. Lifecycle and data model', lifecycle],
    ['5. Security boundaries', 'x'],
    ['6. Three technical decisions', decisions(decisionCount)],
    ['7. Limitations and next steps', 'x'],
  ].filter(([h]) => !drop || !h.includes(drop));
  if (swap) [parts[2], parts[3]] = [parts[3], parts[2]];
  const refs = references ? `\n## References\n${references}` : '';
  return `${NT_TITLE}\n${parts.map(([h, b]) => `## ${h}\n${b}`).join('\n')}${refs}`;
}
const notes = (total, opts) => ({ path: 'docs/submission/design-notes.md', text: padTo(notesText(opts), total, NT_TITLE) });
const run = (e, n, ex = exists) => checkDeliverables({ evidence: e, notes: n, exists: ex });

test('submission-deliverables: evidence within the limit passes', () => {
  assert.deepEqual(run(evidence(480), notes(2000)), []);
});

test('submission-deliverables: evidence at 501 words fails naming file and count', () => {
  const problems = run(evidence(501), notes(2000));
  assert.deepEqual(problems, ['docs/submission/ai-evidence.md: 501 words, limit 500']);
});

test('submission-deliverables: evidence without a limitations heading fails naming the topic', () => {
  const text = evidenceBase.replace('## Limitations\nx', '');
  const problems = run(evidence(480, text), notes(2000));
  assert.deepEqual(problems, ['docs/submission/ai-evidence.md: missing topic "limitations"']);
});

test('submission-deliverables: notes within budget with all parts pass', () => {
  assert.deepEqual(run(evidence(480), notes(2900)), []);
});

test('submission-deliverables: notes at 1,499 words fail the floor', () => {
  const problems = run(evidence(480), notes(1499));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: 1499 words in the body, minimum 1500']);
});

// Pads the body first, then appends a References section, so the filler stays in the body.
const notesWithRefs = (total, refsWords) => ({
  path: 'docs/submission/design-notes.md',
  text: `${padTo(notesText(), total, NT_TITLE)}\n## References\n${filler(refsWords)}`,
});

test('submission-deliverables: notes at 3,001 words fail and the References words are not counted', () => {
  const problems = run(evidence(480), notesWithRefs(3001, 400));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: 3001 words in the body, limit 3000']);
});

test('submission-deliverables: a 400-word References section does not push notes over the limit', () => {
  assert.deepEqual(run(evidence(480), notesWithRefs(2900, 400)), []);
});

test('submission-deliverables: mermaid blocks are not counted as words', () => {
  const big = '```mermaid\n' + filler(2000) + '\n```';
  assert.deepEqual(run(evidence(480), notes(2900, { system: big })), []);
});

test('submission-deliverables: a missing part fails naming it', () => {
  const problems = run(evidence(480), notes(2000, { drop: 'Security' }));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: missing part "security boundaries"']);
});

test('submission-deliverables: parts out of order fail', () => {
  const problems = run(evidence(480), notes(2000, { swap: true }));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: parts are out of order']);
});

test('submission-deliverables: two decisions fail, exactly three required', () => {
  const problems = run(evidence(480), notes(2000, { decisionCount: 2 }));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: 2 decisions under "technical decisions", exactly 3 required']);
});

test('submission-deliverables: four decisions fail, exactly three required', () => {
  const problems = run(evidence(480), notes(2000, { decisionCount: 4 }));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: 4 decisions under "technical decisions", exactly 3 required']);
});

test('submission-deliverables: component and lifecycle diagrams present pass', () => {
  const both = notes(2000);
  assert.equal((both.text.match(/```mermaid/g) ?? []).length, 2);
  assert.deepEqual(run(evidence(480), both), []);
});

test('submission-deliverables: system part without a mermaid block fails naming part 3', () => {
  const problems = run(evidence(480), notes(2000, { system: 'x' }));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: no mermaid diagram under "system view"']);
});

test('submission-deliverables: the exact limits pass (500 evidence words, 1,500 and 3,000 notes words)', () => {
  assert.deepEqual(run(evidence(500), notes(1500)), []);
  assert.deepEqual(run(evidence(500), notes(3000)), []);
});

test('submission-deliverables: lifecycle part without a mermaid block fails naming part 4', () => {
  const problems = run(evidence(480), notes(2000, { lifecycle: 'x' }));
  assert.deepEqual(problems, ['docs/submission/design-notes.md: no mermaid diagram under "lifecycle and data model"']);
});

test('submission-deliverables: a broken relative link fails naming file and link', () => {
  const ev = { ...evidence(480), text: evidence(480).text + '\n[ADR](../adr/099-missing.md)' };
  const problems = run(ev, notes(2000), (p) => p !== 'docs/adr/099-missing.md');
  assert.deepEqual(problems, ['docs/submission/ai-evidence.md: broken link ../adr/099-missing.md']);
});

test('submission-deliverables: external and anchor links are not resolved against files', () => {
  const ev = { ...evidence(480), text: evidence(480).text + '\n[x](https://example.com) [y](#top)' };
  assert.deepEqual(run(ev, notes(2000), () => false), []);
});
