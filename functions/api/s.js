// Cloudflare Pages Function: POST /api/s
// Creates or updates short link records in KV (env.LINKS).
// Each record stores only the already-obscured token and a SHA-256 hash of the
// draw's edit key so only the creator can update an existing short link.

const CODE_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CODE_LEN = 10;
const CODE_RE = /^[0-9A-Za-z]{6,16}$/;
const TOKEN_RE = /^[0-9A-Za-z_-]{20,2000}$/;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_ITEMS = 30;
const TTL_SECONDS = 180 * 24 * 60 * 60; // 180 days

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function randomCode() {
  const limit = Math.floor(256 / CODE_ALPHABET.length) * CODE_ALPHABET.length;
  const buf = new Uint8Array(CODE_LEN * 2);
  let out = '';
  while (out.length < CODE_LEN) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < CODE_LEN; i++) {
      if (buf[i] < limit) out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
    }
  }
  return out;
}

async function sha256Bytes(text) {
  const data = new TextEncoder().encode(text);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data));
}

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex) {
  if (typeof hex !== 'string' || hex.length !== 64 || !/^[0-9a-f]+$/.test(hex)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function equalBytes(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function readBoundedText(request, maxBytes) {
  const cl = Number(request.headers.get('content-length'));
  if (Number.isFinite(cl) && cl > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8').decode(merged);
}

export async function onRequestPost({ request, env }) {
  if (!env.LINKS) return json({ error: 'unavailable' }, 503);

  const raw = await readBoundedText(request, MAX_BODY_BYTES);
  if (raw === null) return json({ error: 'too_large' }, 413);

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  if (
    !body ||
    typeof body.key !== 'string' ||
    body.key.length < 16 ||
    body.key.length > 128 ||
    !Array.isArray(body.items) ||
    body.items.length < 1 ||
    body.items.length > MAX_ITEMS
  ) {
    return json({ error: 'invalid_body' }, 400);
  }

  for (const item of body.items) {
    if (!item || typeof item.token !== 'string' || !TOKEN_RE.test(item.token)) {
      return json({ error: 'invalid_token' }, 400);
    }
    if (item.code !== undefined && (typeof item.code !== 'string' || !CODE_RE.test(item.code))) {
      return json({ error: 'invalid_code' }, 400);
    }
  }

  const keyBytes = await sha256Bytes(body.key);
  const keyHex = toHex(keyBytes);
  const results = [];

  for (const item of body.items) {
    let code = item.code || null;
    if (code) {
      const existing = await env.LINKS.get(`s:${code}`, 'json');
      if (existing) {
        const storedBytes = fromHex(existing.h);
        if (!storedBytes || !equalBytes(keyBytes, storedBytes)) {
          return json({ error: 'forbidden' }, 403);
        }
      }
    } else {
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = randomCode();
        if ((await env.LINKS.get(`s:${candidate}`)) === null) {
          code = candidate;
          break;
        }
      }
      if (!code) return json({ error: 'collision' }, 500);
    }

    await env.LINKS.put(`s:${code}`, JSON.stringify({ t: item.token, h: keyHex }), {
      expirationTtl: TTL_SECONDS,
    });
    results.push({ pid: typeof item.pid === 'string' ? item.pid : null, code });
  }

  return json({ ok: true, items: results });
}
