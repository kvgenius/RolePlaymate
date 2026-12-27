import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGpuStats, parseListeningPid, parseProcessMemory } from './gpuStats';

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

test('finds the listening process for a port, not a client connected to it', () => {
  const netstat = [
    '  TCP    127.0.0.1:50000        127.0.0.1:8004         ESTABLISHED     111',
    '  TCP    127.0.0.1:8004         127.0.0.1:50000        ESTABLISHED     222',
    '  TCP    0.0.0.0:8004           0.0.0.0:0              LISTENING       77332',
  ].join('\r\n');
  assert.equal(parseListeningPid(netstat, 8004), 77332);
  assert.equal(parseListeningPid(netstat, 800), null);
});

test('reads what a process holds and how much of it is on the card', () => {
  const path = (instance: string, counter: string) => `\\\\PC\\GPU Process Memory(${instance})\\${counter}`;
  const csv = [
    `"(PDH-CSV 4.0)","${path('a', 'Dedicated Usage')}","${path('b', 'Dedicated Usage')}","${path('a', 'Total Committed')}"`,
    '"12/27/2026 11:55:35.352","1000.000000","24.000000","5000.000000"',
    'Exiting, please wait...',
  ].join('\r\n');
  assert.deepEqual(parseProcessMemory(csv), { onCardBytes: 1024, heldBytes: 5000 });
  assert.equal(parseProcessMemory('Error: no valid counters.'), null);
});
