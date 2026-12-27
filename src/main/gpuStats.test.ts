import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGpuStats } from './gpuStats';

test('reads memory and load from one card', () => {
  const stats = parseGpuStats('NVIDIA GeForce RTX 5070 Ti, 12688, 16303, 4\r\n');
  assert.equal(stats?.name, 'NVIDIA GeForce RTX 5070 Ti');
  assert.equal(stats?.vramUsedBytes, 12688 * 1024 * 1024);
  assert.equal(stats?.vramTotalBytes, 16303 * 1024 * 1024);
  assert.equal(stats?.loadPercent, 4);
});

test('picks the card with the most memory, tolerates a missing load, and ignores noise', () => {
  const stats = parseGpuStats('Small, 100, 4096, 0\nBig, 200, 24576, [N/A]\n');
  assert.equal(stats?.name, 'Big');
  assert.equal(stats?.loadPercent, null);
  assert.equal(parseGpuStats('No devices were found\n'), null);
  assert.equal(parseGpuStats(''), null);
});
