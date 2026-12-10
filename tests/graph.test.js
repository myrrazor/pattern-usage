import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, pathFor, reviewText, trace } from '../pattern-ledger/assets/graph.js';
import { references } from '../demo/server.js';
import { documents } from '../demo/fixtures.js';

const index = buildIndex(documents.map(({ content, ...doc }) => ({ ...doc, refs: references(content) })));
const pattern = (id, refs) => ({ id, refs, type: 'wp_block', title: 'pattern ' + id, status: 'publish' });

test('uses the Gutenberg parser for nested groups and repeated placements', () => {
  assert.deepEqual(references('<!-- wp:group --><!-- wp:block {"ref":10} /--><!-- wp:block {"ref":10} /--><!-- /wp:group -->'), [10]);
  assert.deepEqual(references('<!-- wp:paragraph --><p>ref: 10</p><!-- /wp:paragraph -->'), []);
});

test('counts unique content, classifies direct + indirect as direct, and excludes detached copies', () => {
  const { uses, nextHop } = trace(index, 204);
  assert.equal(uses.length, 7);
  assert.equal(uses.filter((item) => item.status === 'publish').length, 5);
  assert.equal(uses.filter((item) => !item.direct).length, 3);
  assert.deepEqual(pathFor(index, nextHop, 315).map((doc) => doc.id), [315, 213, 209, 204]);
  assert.deepEqual(pathFor(index, nextHop, 317).map((doc) => doc.id), [317, 204]);
  assert.equal(uses.some((item) => item.id === 319), false);
});

test('cycles, missing patterns and equal-length routes yield finite deterministic paths', () => {
  const rows = [pattern(1, [2]), pattern(3, [1]), pattern(2, [1, 999]), { ...pattern(4, [3, 2]), type: 'page' }];
  for (const order of [rows, [...rows].reverse()]) {
    const graph = buildIndex(order);
    const report = trace(graph, 1);
    assert.equal(report.uses.length, 1);
    assert.deepEqual(pathFor(graph, report.nextHop, 4).map((item) => item.id), [4, 2, 1]);
    assert.deepEqual(trace(graph, 999).uses, []);
  }
});

test('long pattern chains do not exhaust the call stack', () => {
  const rows = Array.from({ length: 6000 }, (_, id) => pattern(id + 1, id ? [id] : []));
  rows.push({ ...pattern(6001, [6000]), type: 'post' });
  const graph = buildIndex(rows);
  const report = trace(graph, 1);
  assert.equal(pathFor(graph, report.nextHop, 6001).length, 6001);
});

test('review includes every item, a stable scan time, declared scope and partial coverage', () => {
  const text = reviewText(index, 204, trace(index, 204), 'Test paper', true, '2026-01-01T00:00:00Z');
  assert.equal(text.match(/^\[ \]/gm).length, 7);
  assert.match(text, /partial/);
  assert.match(text, /2026-01-01T00:00:00Z/);
  assert.match(text, /Weekend briefing \(#213\) → Field report footer \(#209\) → Harbor safety notice \(#204\)/);
});
