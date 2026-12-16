import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_ALIAS_MAX_LENGTH, sanitizeModelAlias, sanitizeModelAliases } from '../../shared/utils/modelAlias';

test('an alias is trimmed and its whitespace collapsed', () => {
  assert.equal(sanitizeModelAlias('  Rocinante   X \n Q6 '), 'Rocinante X Q6');
});

test('an empty, blank or non-string alias means no alias', () => {
  assert.equal(sanitizeModelAlias(''), '');
  assert.equal(sanitizeModelAlias('   '), '');
  assert.equal(sanitizeModelAlias(null), '');
  assert.equal(sanitizeModelAlias(42), '');
});

test('an over-long alias is cut to the limit', () => {
  const alias = sanitizeModelAlias('x'.repeat(MODEL_ALIAS_MAX_LENGTH + 20));
  assert.equal(alias.length, MODEL_ALIAS_MAX_LENGTH);
});

test('a hand-edited alias map keeps only usable entries', () => {
  assert.deepEqual(
    sanitizeModelAliases({ 'a:1': ' Alpha ', 'b:2': '', 'c:3': 7, '': 'nameless' }),
    { 'a:1': 'Alpha' }
  );
  assert.deepEqual(sanitizeModelAliases('nope'), {});
  assert.deepEqual(sanitizeModelAliases(null), {});
});
