import test from 'node:test';
import assert from 'node:assert/strict';
import { parseState, statusLine, sessionCommand, nextStep, stepCommand } from './run-slices.mjs';

const md = `# Ship state: s3\nStatus: waiting-human\nWave: 2 of 5\nOpen decisions: UI check gate\nLast result: wave 2 merged abc1234, scoped gate green\n`;

test('parseState reads Key: value lines', () => {
  assert.equal(parseState(md).status, 'waiting-human');
});
test('statusLine is one line', () => {
  const l = statusLine('s3', md);
  assert.equal(l, 's3 | waiting-human | wave 2 of 5 | open: UI check gate | last: wave 2 merged abc1234, scoped gate green');
});
test('missing file and missing fields do not throw', () => {
  assert.match(statusLine('s4', null), /not started/);
  assert.equal(statusLine('s4', 'Status: running'), 's4 | running | wave - | open: - | last: -');
});
test('sessionCommand starts ship-change in the worktree by default', () => {
  assert.equal(sessionCommand('s3', 'C:/wbc/s3'), 'cd "C:/wbc/s3" && claude "/ship-change s3"');
});
test('nextStep: propose until the proposal and tasks exist, plan until waves.md is approved, then ship', () => {
  assert.equal(nextStep({ hasProposal: false, hasTasks: false, wavesMd: null }), 'propose');
  assert.equal(nextStep({ hasProposal: true, hasTasks: false, wavesMd: null }), 'propose');
  assert.equal(nextStep({ hasProposal: true, hasTasks: true, wavesMd: null }), 'plan');
  assert.equal(nextStep({ hasProposal: true, hasTasks: true, wavesMd: '# Waves\n\nStatus: draft\n' }), 'plan');
  assert.equal(nextStep({ hasProposal: true, hasTasks: true, wavesMd: '# Waves\n\nStatus: approved\n' }), 'ship');
});
test('stepCommand gives the slash command for each step and carries the scope into the proposal', () => {
  assert.equal(stepCommand('propose', 's3', 'bureau outage'), '/openspec-propose s3: bureau outage');
  assert.equal(stepCommand('propose', 's3'), '/openspec-propose s3');
  assert.equal(stepCommand('plan', 's3'), '/plan-change s3');
  assert.equal(stepCommand('ship', 's3'), '/ship-change s3');
});
