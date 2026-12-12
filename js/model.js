// Pure application state logic (no DOM): participants, couples, exclusions,
// validation and the draw itself. Everything the UI mutates goes through here
// so it can be tested in Node.

import { buildAllowed, checkFeasible, draw as runDraw, DrawError } from './draw.js';
import { encodeToken, decodeToken, isIsoDate } from './link.js';

export const SCHEMA = 1;
export const LIMITS = {
  minPeople: 3,
  maxPeople: 30,
  nameMax: 30,
  eventMax: 60,
  noteMax: 80,
  wishMax: 200,
  limitMax: 999999999,
};
export const CURRENCIES = ['Ft', 'EUR'];
export const DEFAULT_EVENT_NAME = 'Karácsonyi ajándékhúzás 2026';

// ---------- names ----------

/** Trim, collapse inner whitespace, normalise accents to NFC. */
export function normName(raw) {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Comparison key: case- and whitespace-insensitive (F-05). */
export function nameKey(raw) {
  return normName(raw).replace(/\s+/g, '').toLowerCase();
}

/** Normalise a multi-line wishlist: NFC, LF line endings, trimmed, max 2 consecutive newlines. */
export function normWish(raw) {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------- state ----------

export function createState() {
  return {
    schema: SCHEMA,
    event: { name: DEFAULT_EVENT_NAME, limit: null, currency: 'Ft', date: '', note: '', admin: '' },
    people: [], // { id, name, partner: id|null, mutual: boolean, wish: string }
    exclusions: [], // { from, to } directed
    draw: null, // { id, links: [{ pid, token }] }
    sent: {}, // { [pid]: true }
    step: 1,
  };
}

let idCounter = 0;
export function newId(rng) {
  let r;
  if (rng) r = rng(0x7fffffff).toString(36);
  else {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    r = buf[0].toString(36);
  }
  return `p${(idCounter++).toString(36)}${r}`;
}

/** Random 24-char key used to authorize short-link updates in Cloudflare KV. */
export function newShortKey() {
  const alpha = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const buf = new Uint8Array(24);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (b) => alpha[b % alpha.length]).join('');
}

export const isLocked = (state) => !!state.draw;
export const byId = (state, id) => state.people.find((p) => p.id === id) || null;

// ---------- validation ----------

/**
 * Check a participant name. Returns { ok: true, name } or { ok: false, error }
 * with error in: empty | long | duplicate | admin | full
 */
export function checkName(state, raw, { ignoreId = null, forAdd = false } = {}) {
  const name = normName(raw);
  if (!name) return { ok: false, error: 'empty' };
  if (name.length > LIMITS.nameMax) return { ok: false, error: 'long' };
  if (forAdd && state.people.length >= LIMITS.maxPeople) return { ok: false, error: 'full' };
  const key = nameKey(name);
  if (state.people.some((p) => p.id !== ignoreId && nameKey(p.name) === key)) {
    return { ok: false, error: 'duplicate' };
  }
  if (state.event.admin && nameKey(state.event.admin) === key) return { ok: false, error: 'admin' };
  return { ok: true, name };
}

/** Parse the gift limit text. Empty is fine (no limit). */
export function parseLimit(text) {
  const t = String(text ?? '').replace(/[\s ]/g, '');
  if (t === '') return { ok: true, value: null };
  if (!/^\d{1,9}$/.test(t)) return { ok: false, value: null };
  const v = Number(t);
  if (v < 1 || v > LIMITS.limitMax) return { ok: false, value: null };
  return { ok: true, value: v };
}

/** Errors of the "Alapok" step. limitText is the raw field content. */
export function eventErrors(state, limitText) {
  const e = state.event;
  const errors = {};
  const name = normName(e.name);
  if (!name || name.length > LIMITS.eventMax) errors.name = 'name';
  if (limitText !== undefined ? !parseLimit(limitText).ok : false) errors.limit = 'limit';
  if (e.date && !isIsoDate(e.date)) errors.date = 'date';
  if (String(e.note || '').length > LIMITS.noteMax) errors.note = 'note';
  const admin = normName(e.admin);
  if (!admin) errors.admin = 'adminEmpty';
  else if (admin.length > LIMITS.nameMax) errors.admin = 'adminLong';
  else if (state.people.some((p) => nameKey(p.name) === nameKey(admin))) errors.admin = 'adminIsPerson';
  return errors;
}

// ---------- participants ----------

/** Keep couples directly under each other (F-12). */
export function normalizeOrder(state) {
  const placed = new Set();
  const out = [];
  for (const p of state.people) {
    if (placed.has(p.id)) continue;
    placed.add(p.id);
    out.push(p);
    if (p.partner) {
      const mate = byId(state, p.partner);
      if (mate && !placed.has(mate.id)) {
        placed.add(mate.id);
        out.push(mate);
      }
    }
  }
  state.people = out;
}

export function addPerson(state, raw) {
  if (isLocked(state)) return { ok: false, error: 'locked' };
  const res = checkName(state, raw, { forAdd: true });
  if (!res.ok) return res;
  const person = { id: newId(), name: res.name, partner: null, mutual: true, wish: '' };
  state.people.push(person);
  return { ok: true, person };
}

/** Add many names (one per line). Returns counts of what happened. */
export function addMany(state, text) {
  const result = { added: 0, duplicate: 0, invalid: 0, admin: 0, full: 0 };
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) continue;
    const r = addPerson(state, line);
    if (r.ok) result.added++;
    else if (r.error === 'duplicate') result.duplicate++;
    else if (r.error === 'admin') result.admin++;
    else if (r.error === 'full') result.full++;
    else result.invalid++;
  }
  return result;
}

export function renamePerson(state, id, raw) {
  if (isLocked(state)) return { ok: false, error: 'locked' };
  const res = checkName(state, raw, { ignoreId: id });
  if (!res.ok) return res;
  const p = byId(state, id);
  if (!p) return { ok: false, error: 'missing' };
  p.name = res.name;
  return { ok: true };
}

/**
 * Set a participant's wishlist. Allowed both before and after the draw.
 * After a draw, the pairing stays unchanged and the matching giver's token is
 * silently regenerated without touching `state.sent` (so the UI never leaks
 * who drew whom).
 */
export function setWish(state, id, raw, { randomBytes } = {}) {
  const p = byId(state, id);
  if (!p) return { ok: false, error: 'missing' };
  const wish = normWish(raw);
  if (wish.length > LIMITS.wishMax) return { ok: false, error: 'wishLong' };
  const changed = (p.wish || '') !== wish;
  p.wish = wish;
  if (!state.draw || !changed) return { ok: true, wish, updated: false };

  for (const link of state.draw.links) {
    let d;
    try {
      d = decodeToken(link.token);
    } catch {
      continue;
    }
    if (d.kap !== p.name) continue;
    const payload = { v: d.v, id: d.id, ad: d.ad, kap: d.kap, e: d.e };
    if (d.k !== undefined) {
      payload.k = d.k;
      if (d.p !== undefined) payload.p = d.p;
    }
    if (d.d !== undefined) payload.d = d.d;
    if (d.m !== undefined) payload.m = d.m;
    if (d.a !== undefined) payload.a = d.a;
    if (wish) payload.w = wish;
    link.token = encodeToken(payload, randomBytes);
    return { ok: true, wish, updated: true, updatedLink: link };
  }
  return { ok: true, wish, updated: false, updatedLink: null };
}

export function removePerson(state, id) {
  if (isLocked(state)) return false;
  const p = byId(state, id);
  if (!p) return false;
  if (p.partner) {
    const mate = byId(state, p.partner);
    if (mate) mate.partner = null;
  }
  state.people = state.people.filter((x) => x.id !== id);
  state.exclusions = state.exclusions.filter((x) => x.from !== id && x.to !== id);
  delete state.sent[id];
  return true;
}

/** Link two people as a couple (or unlink with partnerId = null). */
export function setPartner(state, id, partnerId) {
  if (isLocked(state)) return false;
  const p = byId(state, id);
  if (!p) return false;
  if (p.partner) {
    const old = byId(state, p.partner);
    if (old) old.partner = null;
    p.partner = null;
  }
  if (partnerId) {
    const mate = byId(state, partnerId);
    if (!mate || mate.id === id) return false;
    if (mate.partner) {
      const old = byId(state, mate.partner);
      if (old) old.partner = null;
    }
    p.partner = mate.id;
    mate.partner = p.id;
    // The couple rule replaces any explicit exclusion between the two.
    state.exclusions = state.exclusions.filter(
      (x) => !((x.from === id && x.to === mate.id) || (x.from === mate.id && x.to === id))
    );
  }
  normalizeOrder(state);
  return true;
}

/** Move a person (or a whole couple) one place up (-1) or down (+1). */
export function movePerson(state, id, dir) {
  if (isLocked(state)) return false;
  normalizeOrder(state);
  const units = [];
  const seen = new Set();
  for (const p of state.people) {
    if (seen.has(p.id)) continue;
    const unit = [p];
    seen.add(p.id);
    if (p.partner) {
      const mate = byId(state, p.partner);
      if (mate) {
        unit.push(mate);
        seen.add(mate.id);
      }
    }
    units.push(unit);
  }
  const i = units.findIndex((u) => u.some((p) => p.id === id));
  const j = i + dir;
  if (i < 0 || j < 0 || j >= units.length) return false;
  [units[i], units[j]] = [units[j], units[i]];
  state.people = units.flat();
  return true;
}

// ---------- exclusions ----------

export function isExcluded(state, from, to) {
  return state.exclusions.some((x) => x.from === from && x.to === to);
}

export function arePartners(state, a, b) {
  const p = byId(state, a);
  return !!p && p.partner === b;
}

export function setExclusion(state, from, to, value) {
  if (isLocked(state) || from === to || arePartners(state, from, to)) return false;
  const has = isExcluded(state, from, to);
  if (value && !has) state.exclusions.push({ from, to });
  else if (!value && has) state.exclusions = state.exclusions.filter((x) => !(x.from === from && x.to === to));
  return true;
}

/** Toggle from→to; with `mutual` the reverse direction follows (F-14). */
export function toggleExclusion(state, from, to, mutual) {
  const next = !isExcluded(state, from, to);
  const a = setExclusion(state, from, to, next);
  if (a && mutual) setExclusion(state, to, from, next);
  return a;
}

export function exclusionCount(state, from) {
  return state.exclusions.filter((x) => x.from === from).length;
}

// ---------- draw ----------

export function drawInput(state) {
  const names = state.people.map((p) => p.name);
  const couples = [];
  for (const p of state.people) {
    if (p.partner && p.id < p.partner) couples.push([p.name, byId(state, p.partner).name]);
  }
  const exclusions = state.exclusions
    .map((x) => [byId(state, x.from), byId(state, x.to)])
    .filter(([a, b]) => a && b)
    .map(([a, b]) => [a.name, b.name]);
  return { names, allowed: buildAllowed(names, { couples, exclusions }) };
}

/** Live solvability check (F-17). */
export function feasibility(state) {
  if (state.people.length < LIMITS.minPeople) return { ok: false, code: 'too-few', names: [] };
  const { names, allowed } = drawInput(state);
  return checkFeasible(names, allowed);
}

/**
 * Run the draw and build the encoded links. Returns the new `draw` object
 * { id, links: [{ pid, token }] }. Only encoded tokens are kept (F-31).
 */
export function makeDraw(state, { rng, randomBytes } = {}) {
  if (state.people.length < LIMITS.minPeople) throw new DrawError({ ok: false, code: 'too-few', names: [] });
  const { names, allowed } = drawInput(state);
  const result = runDraw(names, allowed, rng ? { rng } : {});
  const e = state.event;
  const byName = new Map(state.people.map((p) => [p.name, p.id]));
  const wishByName = new Map(state.people.map((p) => [p.name, normWish(p.wish)]));
  const links = result.pairs.map(({ ad, kap }) => {
    const payload = { v: 1, id: result.id, ad, kap, e: normName(e.name) };
    if (e.limit) {
      payload.k = e.limit;
      payload.p = e.currency;
    }
    if (e.date) payload.d = e.date;
    if (normName(e.note)) payload.m = normName(e.note);
    if (normName(e.admin)) payload.a = normName(e.admin);
    const w = wishByName.get(kap);
    if (w) payload.w = w;
    return { pid: byName.get(ad), token: encodeToken(payload, randomBytes) };
  });
  // Final self-check on what the links actually say (never hand out a broken draw).
  const decoded = links.map((l) => decodeToken(l.token));
  const targets = new Set(decoded.map((d) => d.kap));
  if (targets.size !== names.length) throw new DrawError({ ok: false, code: 'no-matching', names: [] });
  return { id: result.id, shortKey: newShortKey(), links };
}

/** Decode the stored links into the full result table (super-admin only). */
export function resultTable(state) {
  if (!state.draw) return [];
  const rows = [];
  for (const p of state.people) {
    const link = state.draw.links.find((l) => l.pid === p.id);
    if (!link) continue;
    try {
      const d = decodeToken(link.token);
      rows.push({ ad: p.name, kap: d.kap, wish: d.w || '' });
    } catch {
      rows.push({ ad: p.name, kap: '?', wish: '' });
    }
  }
  return rows;
}

/** What gets written to localStorage: no plain-text draw result (F-31). */
export function toStored(state) {
  return {
    schema: SCHEMA,
    event: state.event,
    people: state.people,
    exclusions: state.exclusions,
    draw: state.draw,
    sent: state.sent,
    step: state.step,
  };
}

/** "New event": drop the draw, optionally keep people / couples / exclusions (F-34). */
export function startNewEvent(state, keepPeople) {
  const fresh = createState();
  fresh.event.admin = state.event.admin;
  fresh.event.currency = state.event.currency;
  if (keepPeople) {
    fresh.people = state.people.map((p) => ({ ...p }));
    fresh.exclusions = state.exclusions.map((x) => ({ ...x }));
    fresh.step = 1;
  }
  return fresh;
}

/** Forget the current draw so the settings can be edited again (F-22/F-24). */
export function unlock(state) {
  state.draw = null;
  state.sent = {};
}
