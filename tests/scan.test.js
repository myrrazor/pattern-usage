import test from 'node:test';
import assert from 'node:assert/strict';
import { newScan, scanBatch } from '../pattern-ledger/assets/scan.js';

const doc = (id) => ({ id, type: 'post', title: 'Post ' + id, status: 'publish', refs: [] });
const page = (id, next) => ({ rows: [doc(id)], next, skipped: 0, reused: 0 });
const progress = () => {};

test('scan resumes at the next cursor after a budget pause or network failure', async () => {
  const scan = newScan();
  const requests = [];
  const read = async (cursor) => {
    requests.push(cursor);
    if (cursor === 3 && requests.length === 3) throw new Error('connection lost');
    return cursor === 0 ? page(2, 2) : cursor === 2 ? page(3, 3) : { ...page(4, null), reused: 1 };
  };
  await scanBatch(scan, read, progress, 2);
  assert.equal(scan.next, 3);
  await assert.rejects(scanBatch(scan, read, progress), /connection/);
  assert.deepEqual(scan.rows.map((row) => row.id), [2, 3]);
  await scanBatch(scan, read, progress);
  assert.deepEqual(scan.rows.map((row) => row.id), [2, 3, 4]);
  assert.deepEqual(requests, [0, 2, 3, 3]);
  assert.equal(scan.next, null);
  assert.equal(scan.reused, 1);
});

test('a malformed page cannot change rows, counts or cursor', async () => {
  for (const invalid of [
    { ...page(3, 4), rows: [doc(3), doc(2)] },
    { ...page(3, 4), rows: [doc(3), { ...doc(4), refs: ['not an ID'] }] },
    page(7, 5), page(3, 2), { ...page(3, 5), skipped: -1 },
  ]) {
    const scan = newScan();
    await scanBatch(scan, async () => page(2, 2), progress, 1);
    const before = structuredClone(scan);
    await assert.rejects(scanBatch(scan, async () => invalid, progress));
    assert.deepEqual(scan, before);
  }
});

test('scans follow empty permission-filtered pages and accept the legacy API without cache counts', async () => {
  const scan = newScan();
  await scanBatch(scan, async (cursor) => cursor === 0 ? { rows: [], skipped: 0, next: 50 } :
    { rows: [doc(52)], skipped: 1, next: null }, progress);
  assert.equal(scan.cacheReported, false);
  assert.equal(scan.pages, 2);
  assert.equal(scan.skipped, 1);
  assert.deepEqual(scan.rows.map((row) => row.id), [52]);
});
