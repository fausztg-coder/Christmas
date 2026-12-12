// Cloudflare Pages Function: GET /api/s/:code
// Returns the obscured link token stored under the given short code.

const CODE_RE = /^[0-9A-Za-z]{6,16}$/;

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

export async function onRequestGet({ params, env }) {
  if (!env.LINKS) return json({ error: 'unavailable' }, 503);
  const code = params.code;
  if (typeof code !== 'string' || !CODE_RE.test(code)) {
    return json({ error: 'invalid_code' }, 400);
  }
  const entry = await env.LINKS.get(`s:${code}`, 'json');
  if (!entry || typeof entry.t !== 'string') {
    return json({ error: 'not_found' }, 404);
  }
  return json({ token: entry.t });
}
