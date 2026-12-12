// Secret link encoding / decoding. Pure module (no DOM), usable from Node tests.
//
// Layout of the encoded token bytes (then base62, see below):
//   [ salt: 8 bytes ][ obscured UTF-8 JSON ][ CRC32 of salt+ciphertext: 4 bytes, big endian ]
//
// The JSON is XOR-ed with a keystream derived from the per-link random salt.
// This only protects against accidental peeking (the name is not readable at
// a glance). It is NOT encryption.

import { ID_ALPHABET } from './draw.js';

export const LINK_VERSION = 1;
export const SALT_BYTES = 8;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export class LinkError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'LinkError';
    this.code = code;
  }
}

// ---------- base64url ----------

export function toBase64Url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += B64[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += B64[b2 & 63];
  }
  return out;
}

export function fromBase64Url(str) {
  const clean = String(str).replace(/=+$/, '');
  if (clean.length % 4 === 1) throw new LinkError('base64', 'bad length');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    let acc = 0;
    let chars = 0;
    for (let j = 0; j < 4 && i + j < clean.length; j++) {
      const v = B64.indexOf(clean[i + j]);
      if (v < 0) throw new LinkError('base64', 'bad character');
      acc = (acc << 6) | v;
      chars++;
    }
    acc <<= 6 * (4 - chars);
    if (chars >= 2) out[o++] = (acc >> 16) & 255;
    if (chars >= 3) out[o++] = (acc >> 8) & 255;
    if (chars >= 4) out[o++] = acc & 255;
  }
  return out;
}

// ---------- base62 (letters and digits only) ----------
// Chat apps treat "_", "-" and "~" in text as formatting (italic, strike-through) or
// word boundaries and can cut or corrupt a link at those characters. Tokens therefore use
// only [0-9A-Za-z]. A leading 0x01 byte keeps leading zero bytes.

const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function toBase62(bytes) {
  let n = 1n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = '';
  while (n > 0n) {
    out = B62[Number(n % 62n)] + out;
    n /= 62n;
  }
  return out;
}

export function fromBase62(str) {
  if (!/^[0-9A-Za-z]+$/.test(str)) throw new LinkError('base62', 'bad character');
  let n = 0n;
  for (const c of str) n = n * 62n + BigInt(B62.indexOf(c));
  const bytes = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 255n));
    n >>= 8n;
  }
  if (bytes.shift() !== 1) throw new LinkError('base62', 'bad marker');
  return Uint8Array.from(bytes);
}

// ---------- CRC32 (IEEE) ----------

let crcTable = null;
export function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// ---------- keystream (xoshiro128** seeded from the salt) ----------

const rotl = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;

function keystream(salt) {
  const view = new DataView(salt.buffer, salt.byteOffset, salt.byteLength);
  const a = view.getUint32(0, true);
  const b = view.getUint32(4, true);
  const s = new Uint32Array([a, b, a ^ 0x9e3779b9, b ^ 0x85ebca6b]);
  if (!(s[0] | s[1] | s[2] | s[3])) s[0] = 1;
  const next = () => {
    const result = Math.imul(rotl(Math.imul(s[1], 5), 7), 9) >>> 0;
    const t = s[1] << 9;
    s[2] ^= s[0];
    s[3] ^= s[1];
    s[1] ^= s[2];
    s[0] ^= s[3];
    s[2] ^= t;
    s[3] = rotl(s[3], 11);
    return result;
  };
  for (let i = 0; i < 16; i++) next(); // warm-up
  let word = 0;
  let left = 0;
  return () => {
    if (left === 0) {
      word = next();
      left = 4;
    }
    const byte = word & 255;
    word >>>= 8;
    left--;
    return byte;
  };
}

function obscure(bytes, salt) {
  const ks = keystream(salt);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ ks();
  return out;
}

export function secureBytes(n) {
  const buf = new Uint8Array(n);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

// ---------- payload validation ----------

const MAX = { ad: 60, kap: 60, e: 120, m: 160, a: 60, w: 240 };
const CURRENCIES = ['Ft', 'EUR'];
const CONTROL = /[\u0000-\u001f\u007f]/; // also keeps the field separator out of the text
const CONTROL_MULTI = /[\u0000-\u0009\u000b-\u001f\u007f]/; // allows \n for multi-line wishlists
const SEP = '\u001f';

export function isIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isDrawId(s) {
  return typeof s === 'string' && s.length === 4 && [...s].every((c) => ID_ALPHABET.includes(c));
}

/**
 * Validate and normalise a link payload.
 * Fields: v version, id draw id, ad giver, kap receiver, e event name,
 *         k limit, p currency, d date, m note, a super-admin name, w receiver's wishlist.
 */
export function normalizePayload(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new LinkError('shape');
  if (o.v !== LINK_VERSION) throw new LinkError('version');
  if (!isDrawId(o.id)) throw new LinkError('id');
  const out = { v: LINK_VERSION, id: o.id };
  for (const key of ['ad', 'kap', 'e']) {
    if (typeof o[key] !== 'string' || !o[key].trim() || o[key].length > MAX[key] || CONTROL.test(o[key])) {
      throw new LinkError('field', key);
    }
    out[key] = o[key];
  }
  if (o.k !== undefined) {
    if (!Number.isInteger(o.k) || o.k < 0 || o.k > 1e9) throw new LinkError('field', 'k');
    out.k = o.k;
    if (o.p !== undefined) {
      if (!CURRENCIES.includes(o.p)) throw new LinkError('field', 'p');
      out.p = o.p;
    }
  }
  if (o.d !== undefined) {
    if (!isIsoDate(o.d)) throw new LinkError('field', 'd');
    out.d = o.d;
  }
  for (const key of ['m', 'a']) {
    if (o[key] !== undefined) {
      if (typeof o[key] !== 'string' || o[key].length > MAX[key] || CONTROL.test(o[key])) throw new LinkError('field', key);
      if (o[key]) out[key] = o[key];
    }
  }
  if (o.w !== undefined) {
    if (typeof o.w !== 'string' || o.w.length > MAX.w || CONTROL_MULTI.test(o.w)) throw new LinkError('field', 'w');
    if (o.w) out.w = o.w;
  }
  return out;
}

// ---------- encode / decode ----------

// Plaintext formats:
//   v2 (current, short): fields joined by U+001F, in this order, trailing empty ones dropped:
//        id, ad, kap, e, k, p, d, m, a, w
//   json (older links):  {"v":1,"id":...}; recognised by the leading "{" (a draw id never starts with it)
const ORDER = ['id', 'ad', 'kap', 'e', 'k', 'p', 'd', 'm', 'a', 'w'];

function packV2(clean) {
  const f = ORDER.map((k) => (clean[k] === undefined ? '' : String(clean[k])));
  while (f.length && f[f.length - 1] === '') f.pop();
  return f.join(SEP);
}

function unpackV2(text) {
  const f = text.split(SEP);
  if (f.length < 4) throw new LinkError('shape');
  const o = { v: LINK_VERSION, id: f[0], ad: f[1], kap: f[2], e: f[3] };
  if (f[4]) {
    if (!/^\d{1,10}$/.test(f[4])) throw new LinkError('field', 'k');
    o.k = Number(f[4]);
    if (f[5]) o.p = f[5];
  }
  if (f[6]) o.d = f[6];
  if (f[7]) o.m = f[7];
  if (f[8]) o.a = f[8];
  if (f[9]) o.w = f[9];
  return o;
}

/**
 * Encode a payload into a token (the part after "#h=").
 * options.scheme: 'b62' (current) | 'b64' (legacy base64url); options.format: 'v2' | 'json' (legacy).
 * The legacy options exist for tests only.
 */
export function encodeToken(payload, randomBytes = secureBytes, options = {}) {
  const { scheme = 'b62', format = 'v2' } = options;
  const clean = normalizePayload(payload);
  let text;
  if (format === 'json') {
    // Fixed key order keeps the JSON stable.
    const ordered = {};
    for (const k of ['v', ...ORDER]) if (clean[k] !== undefined) ordered[k] = clean[k];
    text = JSON.stringify(ordered);
  } else {
    text = packV2(clean);
  }
  const plain = new TextEncoder().encode(text);
  const salt = randomBytes(SALT_BYTES);
  const cipher = obscure(plain, salt);
  const body = new Uint8Array(SALT_BYTES + cipher.length + 4);
  body.set(salt, 0);
  body.set(cipher, SALT_BYTES);
  const crc = crc32(body.subarray(0, SALT_BYTES + cipher.length));
  new DataView(body.buffer).setUint32(SALT_BYTES + cipher.length, crc, false);
  return scheme === 'b64' ? toBase64Url(body) : toBase62(body);
}

function parseBody(body) {
  if (body.length < SALT_BYTES + 2 + 4) throw new LinkError('short');
  const split = body.length - 4;
  const expected = new DataView(body.buffer, body.byteOffset).getUint32(split, false);
  if (crc32(body.subarray(0, split)) !== expected) throw new LinkError('crc');
  const salt = body.slice(0, SALT_BYTES);
  const plain = obscure(body.slice(SALT_BYTES, split), salt);
  let obj;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(plain);
    obj = text.startsWith('{') ? JSON.parse(text) : unpackV2(text);
  } catch (err) {
    if (err instanceof LinkError) throw err;
    throw new LinkError('json');
  }
  return normalizePayload(obj);
}

/**
 * Decode a token. Throws LinkError for anything damaged, truncated or unknown.
 * Current links are base62; older base64url links still open (the CRC tells them apart).
 */
export function decodeToken(token) {
  if (typeof token !== 'string' || !token) throw new LinkError('empty');
  let failure = null;
  for (const decode of [fromBase62, fromBase64Url]) {
    try {
      return parseBody(decode(token));
    } catch (err) {
      if (!(err instanceof LinkError)) throw err;
      failure = failure || err;
    }
  }
  throw failure;
}

/** Page URL without hash and without a trailing index.html. */
export function baseUrl(href) {
  return String(href).split('#')[0].split('?')[0].replace(/index\.html$/, '');
}

export const SHORT_CODE_RE = /^[0-9A-Za-z]{6,16}$/;

export function buildUrl(base, token) {
  return `${baseUrl(base)}#h=${token}`;
}

export function buildShortUrl(base, code) {
  return `${baseUrl(base)}#s=${code}`;
}

/** Extract the token from location.hash; null when it is not a reveal link. */
export function tokenFromHash(hash) {
  const m = /^#h=(.*)$/s.exec(String(hash || ''));
  if (!m) return null;
  // Chat apps like to append punctuation or whitespace; ignore trailing junk.
  return m[1].replace(/[^A-Za-z0-9_-]+$/, '').replace(/^[^A-Za-z0-9_-]+/, '');
}

/** Extract the short code from location.hash (#s=<code>); null when not a short reveal link. */
export function shortCodeFromHash(hash) {
  const m = /^#s=(.*)$/s.exec(String(hash || ''));
  if (!m) return null;
  const code = m[1].replace(/[^A-Za-z0-9]+$/, '').replace(/^[^A-Za-z0-9]+/, '');
  return SHORT_CODE_RE.test(code) ? code : null;
}
