import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toSrt } from './make-srt.mjs';

test('captions run back to back, comments and gaps are handled', () => {
  const { srt, captions, totalSeconds } = toSrt('# note\n5 | First\n2 | \n3.5 | Second\n');
  assert.equal(captions, 2);
  assert.equal(totalSeconds, 10.5);
  assert.equal(
    srt,
    '1\n00:00:00,000 --> 00:00:05,000\nFirst\n\n2\n00:00:07,000 --> 00:00:10,500\nSecond\n',
  );
});

test('a caption over a minute gets a minute stamp', () => {
  const { srt } = toSrt('60 | a\n4 | b\n');
  assert.match(srt, /00:01:00,000 --> 00:01:04,000\nb/);
});
