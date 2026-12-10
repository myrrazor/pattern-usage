import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from '../demo/server.js';

test('HTTP demo serves UI assets and serializes the same paginated contract as WordPress', async (t) => {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const home = await fetch(base);
  assert.match(await home.text(), /data-endpoint="\.\/api\/documents"/);
  assert.match(home.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.equal((await fetch(base + '/assets/main.js')).status, 200);
  const api = base + '/api/documents';
  const cold = await (await fetch(api)).json();
  const warm = await (await fetch(api)).json();
  assert.equal(cold.reused, 0);
  assert.equal(warm.reused, warm.rows.length);
  assert.deepEqual(cold.rows, warm.rows);
  const ids = new Set();
  let after = 0;
  do {
    const response = await fetch(api + '?after=' + after);
    const data = await response.json();
    for (const record of data.rows) {
      assert.ok(record.id > after);
      assert.equal(ids.has(record.id), false);
      assert.equal(Object.hasOwn(record, 'content'), false);
      ids.add(record.id);
    }
    after = data.next;
  } while (after !== null);
  assert.equal(ids.size, 13);
  assert.equal((await fetch(api + '?after=-2')).status, 400);
  assert.equal((await fetch(api, { method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/package.json')).status, 404);
});
