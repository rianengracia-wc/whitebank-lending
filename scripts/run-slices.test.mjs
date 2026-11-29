import test from 'node:test';
import assert from 'node:assert/strict';
import { parseState, statusLine, sessionCommand } from './run-slices.mjs';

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
test('sessionCommand starts ship-change in the worktree', () => {
  assert.equal(sessionCommand('s3', 'C:/wbc/s3'), 'cd "C:/wbc/s3" && claude "/ship-change s3"');
});
