import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/s.js';
import { onRequestGet } from '../functions/api/s/[code].js';
import { encodeToken, decodeToken } from '../js/link.js';

function mockKv() {
  const map = new Map();
  return {
    async get(k, type) {
      if (!map.has(k)) return null;
      const v = map.get(k);
      return type === 'json' ? JSON.parse(v) : v;
    },
    async put(k, v) {
      map.set(k, v);
    },
  };
}

const req = (body) =>
  new Request('https://karacsony2026.fausztg.eu/api/s', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

test('short link API creates, fetches, updates with matching key, and rejects wrong key', async () => {
  const env = { LINKS: mockKv() };
  const t1 = encodeToken({ v: 1, id: 'W7R9', ad: 'Dani', kap: 'Bogi', e: 'Karácsony 2026', w: 'Könyv' });
  const t2 = encodeToken({ v: 1, id: 'W7R9', ad: 'Dani', kap: 'Bogi', e: 'Karácsony 2026', w: 'Társasjáték\nSál' });

  // Create
  const r1 = await onRequestPost({ request: req({ key: 'secret-key-1234567890', items: [{ pid: 'p1', token: t1 }] }), env });
  assert.equal(r1.status, 200);
  const d1 = await r1.json();
  assert.equal(d1.ok, true);
  assert.match(d1.items[0].code, /^[0-9A-Za-z]{10}$/);
  const code = d1.items[0].code;

  // Fetch
  const g1 = await onRequestGet({ params: { code }, env });
  assert.equal(g1.status, 200);
  assert.equal(g1.headers.get('cache-control'), 'no-store');
  const gd1 = await g1.json();
  assert.equal(decodeToken(gd1.token).w, 'Könyv');

  // Update with wrong key -> 403
  const rBad = await onRequestPost({
    request: req({ key: 'wrong-key-0987654321', items: [{ pid: 'p1', code, token: t2 }] }),
    env,
  });
  assert.equal(rBad.status, 403);

  // Update with correct key -> 200 and live data updates
  const rUpd = await onRequestPost({
    request: req({ key: 'secret-key-1234567890', items: [{ pid: 'p1', code, token: t2 }] }),
    env,
  });
  assert.equal(rUpd.status, 200);
  const g2 = await onRequestGet({ params: { code }, env });
  assert.equal(decodeToken((await g2.json()).token).w, 'Társasjáték\nSál');

  // Unknown code -> 404, bad code -> 400
  assert.equal((await onRequestGet({ params: { code: 'AbCdEf1234' }, env })).status, 404);
  assert.equal((await onRequestGet({ params: { code: '../bad' }, env })).status, 400);
});
