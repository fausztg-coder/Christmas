import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeToken, decodeToken, LinkError, crc32, toBase64Url, fromBase64Url, toBase62, fromBase62, tokenFromHash, shortCodeFromHash, buildUrl, buildShortUrl, baseUrl,
} from '../js/link.js';

const sample = {
  v: 1, id: 'K7F3', ad: 'Dani', kap: 'Bogi', e: 'Családi karácsony 2026',
  k: 10000, p: 'Ft', d: '2026-12-24', m: '17:00, Nagyiéknál', a: 'Gábor',
};

test('round trip keeps accents (ő, ű, á, é ...)', () => {
  const p = { ...sample, ad: 'Árvíztűrő Tükörfúrógép', kap: 'Őze Győző', m: 'Éjfél előtt, Nagyiéknál ű' };
  assert.deepEqual(decodeToken(encodeToken(p)), p);
});

test('optional fields can be missing', () => {
  const p = { v: 1, id: 'AB23', ad: 'A', kap: 'B', e: 'X' };
  assert.deepEqual(decodeToken(encodeToken(p)), p);
});

test('names are not readable in the token and links differ each time', () => {
  const a = encodeToken(sample);
  const b = encodeToken(sample);
  assert.notEqual(a, b);
  assert.equal(a.includes('Bogi'), false);
});

test('token length is in the expected range', () => {
  const len = encodeToken(sample).length;
  assert.ok(len > 100 && len < 280, `len ${len}`);
});

test('tokens are letters and digits only (chat apps cut or format at _ - ~ *)', () => {
  for (let i = 0; i < 300; i++) {
    const t = encodeToken({ ...sample, ad: `Név ${i}`, kap: 'Űrhajós Ödön' });
    assert.match(t, /^[0-9A-Za-z]+$/);
    assert.equal(decodeToken(t).ad, `Név ${i}`);
  }
});

test('older JSON-format links (base62 and base64url) keep working', () => {
  const legacy = encodeToken(sample, undefined, { scheme: 'b64', format: 'json' });
  assert.deepEqual(decodeToken(legacy), sample);
  assert.throws(() => decodeToken(legacy.slice(0, -5)), LinkError);
  assert.deepEqual(decodeToken(encodeToken(sample, undefined, { format: 'json' })), sample);
});

test('compact v2 links are much shorter than the JSON ones (Viber cuts at 200 characters)', () => {
  const v2 = encodeToken(sample).length;
  const json = encodeToken(sample, undefined, { format: 'json' }).length;
  assert.ok(v2 < json - 25, `v2 ${v2}, json ${json}`);
  assert.ok(v2 <= 140, `v2 ${v2}`);
});

test('control characters and the field separator are refused in text fields', () => {
  for (const bad of ['a\u001fb', 'a\nb', 'a\u0000b']) {
    assert.throws(() => encodeToken({ ...sample, kap: bad }), LinkError);
    assert.throws(() => encodeToken({ ...sample, m: bad }), LinkError);
  }
});

test('base62 keeps leading zero bytes', () => {
  for (const b of [[0], [0, 0, 1], [0, 255], [255, 0, 0], []]) {
    assert.deepEqual([...fromBase62(toBase62(Uint8Array.from(b)))], b);
  }
});

// T-10
test('T-10: truncated, extended or flipped tokens are rejected cleanly', () => {
  const t = encodeToken(sample);
  assert.throws(() => decodeToken(t.slice(0, -5)), LinkError);
  assert.throws(() => decodeToken(t + 'A'), LinkError);
  assert.throws(() => decodeToken(''), LinkError);
  assert.throws(() => decodeToken('%%%'), LinkError);
  assert.throws(() => decodeToken(t.slice(0, 20)), LinkError);
  for (let i = 0; i < t.length; i++) {
    const c = t[i] === 'A' ? 'B' : 'A';
    assert.throws(() => decodeToken(t.slice(0, i) + c + t.slice(i + 1)), LinkError, `pos ${i}`);
  }
});

test('invalid payloads are refused', () => {
  assert.throws(() => encodeToken({ ...sample, v: 2 }), LinkError);
  assert.throws(() => encodeToken({ ...sample, id: 'K7F0' }), LinkError);
  assert.throws(() => encodeToken({ ...sample, kap: '' }), LinkError);
  assert.throws(() => encodeToken({ ...sample, d: '2026-02-30' }), LinkError);
  assert.throws(() => encodeToken({ ...sample, p: 'USD' }), LinkError);
});

test('deterministic with a fixed salt, different salt gives different bytes', () => {
  const s1 = () => Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);
  const s2 = () => Uint8Array.from([8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(encodeToken(sample, s1), encodeToken(sample, s1));
  assert.notEqual(encodeToken(sample, s1), encodeToken(sample, s2));
  assert.deepEqual(decodeToken(encodeToken(sample, s2)), sample);
});

test('crc32 known vector and base64url round trips', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  for (let n = 0; n < 40; n++) {
    const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
    assert.deepEqual([...fromBase64Url(toBase64Url(b))], [...b]);
    assert.equal(toBase64Url(b), Buffer.from(b).toString('base64url'));
  }
});

test('hash helpers', () => {
  const t = encodeToken(sample);
  assert.equal(tokenFromHash('#h=' + t), t);
  assert.equal(tokenFromHash('#h=' + t + '.'), t);
  assert.equal(tokenFromHash('#h=' + t + '\n'), t);
  assert.equal(tokenFromHash('#h=' + t + ').'), t);
  assert.equal(tokenFromHash(''), null);
  assert.equal(tokenFromHash('#x=1'), null);
  assert.equal(buildUrl('https://u.github.io/ajandekhuzo/index.html?x=1#old', t), `https://u.github.io/ajandekhuzo/#h=${t}`);
  assert.equal(baseUrl('https://u.github.io/ajandekhuzo/'), 'https://u.github.io/ajandekhuzo/');
});

test('wishlist field supports multi-line text, accents, and optional omission', () => {
  const withWish = { ...sample, w: 'Társasjáték\nMeleg sál (kék)\nŐszi könyv' };
  assert.deepEqual(decodeToken(encodeToken(withWish)), withWish);
  const minimalWithWish = { v: 1, id: 'AB23', ad: 'A', kap: 'B', e: 'X', w: 'Csoki\nTea' };
  assert.deepEqual(decodeToken(encodeToken(minimalWithWish)), minimalWithWish);
  for (const bad of ['a\u001fb', 'a\u0000b', 'a\rb', 'x'.repeat(241)]) {
    assert.throws(() => encodeToken({ ...sample, w: bad }), LinkError);
  }
});

test('short link helpers build and parse #s= codes cleanly', () => {
  const url = buildShortUrl('https://karacsony2026.fausztg.eu/', 'Ab12Cd34Ef');
  assert.equal(url, 'https://karacsony2026.fausztg.eu/#s=Ab12Cd34Ef');
  assert.ok(url.length < 50);
  assert.equal(shortCodeFromHash('#s=Ab12Cd34Ef'), 'Ab12Cd34Ef');
  assert.equal(shortCodeFromHash('#s=Ab12Cd34Ef).'), 'Ab12Cd34Ef');
  assert.equal(shortCodeFromHash('#s=bad'), null);
  assert.equal(shortCodeFromHash('#h=Ab12Cd34Ef'), null);
});
