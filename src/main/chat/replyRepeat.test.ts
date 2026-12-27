import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hotterOptions, isSameAsVariant, repeatsEarlierTurn, withNoRepeatNote } from './replyRepeat';

const first = 'She folds her arms and looks toward the harbour, saying nothing for a long while.';

test('a near-copy of an earlier version counts as the same', () => {
  assert.ok(isSameAsVariant(first.replace('long', 'very long'), ['Something else entirely happens here.', first]));
});

test('a short reply that is word for word an earlier version counts', () => {
  assert.ok(isSameAsVariant('"Yes, of course."', ['Yes, of course.']));
});

test('a different reply does not count, nor does anything when there are no earlier versions', () => {
  assert.equal(isSameAsVariant('"Get out," he snaps, and slams the ledger shut on the table.', [first]), false);
  assert.equal(isSameAsVariant(first, []), false);
});

test('each retry runs hotter, capped, and never calmer than the user set', () => {
  assert.ok(hotterOptions({ temperature: 0.8 }, 2).temperature! > hotterOptions({ temperature: 0.8 }, 1).temperature!);
  assert.equal(hotterOptions({ temperature: 1.2 }, 2).temperature, 1.3);
  assert.equal(hotterOptions({ temperature: 1.6 }, 1).temperature, 1.6);
  assert.equal(hotterOptions({ repeat_penalty: 1.4 }, 1).repeat_penalty, 1.4);
});

test('a new turn that reuses most of the last reply is stale, a fresh one is not', () => {
  const before =
    '*I feel a wave of disbelief wash over me at his words.* **"You\'re... seriously telling me that?"** *I stand up abruptly, my hands moving to my hips.*';
  const again =
    '*I stare at him in disbelief.* **"You\'re... seriously telling me that?"** *I stand up abruptly, my hands moving to my hips.*';
  assert.ok(repeatsEarlierTurn(again, [before]));
  assert.equal(repeatsEarlierTurn('*I laugh and toss him the launch key.* **"Fine. You drive, then."**', [before]), false);
});

test('a short reply identical to the turn just before counts, an older short one does not', () => {
  assert.ok(repeatsEarlierTurn('"Why not?"', ['Something else.', 'Why not?']));
  assert.equal(repeatsEarlierTurn('"Why not?"', ['Why not?', 'Something else.']), false);
});

test('the no-repeat note goes on the end of the last turn and leaves the original alone', () => {
  const messages = [{ role: 'system', content: 'card' }, { role: 'user', content: 'why not?' }];
  const noted = withNoRepeatNote(messages);
  assert.match(noted[1].content, /^why not\?[\s\S]*Do not repeat prior turns/);
  assert.equal(noted[0].content, 'card');
  assert.equal(messages[1].content, 'why not?');
});
