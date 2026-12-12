// Persistence: localStorage autosave, JSON export and import.
// Validation is strict: an import either yields a fully valid state or fails
// and leaves the caller's current state untouched.

import { SCHEMA, LIMITS, CURRENCIES, createState, normName, normWish, nameKey, byId } from './model.js';
import { isIsoDate, isDrawId, decodeToken, SHORT_CODE_RE } from './link.js';
import { buildAllowed, isValidAssignment } from './draw.js';

export const STORAGE_KEY = 'ajandekhuzo.v1';
export const PREF_KEY = 'ajandekhuzo.prefs';

export class ImportError extends Error {
  constructor(code, detail) {
    super(detail || code);
    this.name = 'ImportError';
    this.code = code; // json | shape | schema | newer | invalid
    this.detail = detail || '';
  }
}

// ---------- localStorage (never throws) ----------

function backend() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null; // access itself can throw (blocked cookies)
  }
}

/** True when localStorage can really be written. */
export function storageAvailable() {
  const ls = backend();
  if (!ls) return false;
  try {
    const probe = `${STORAGE_KEY}.probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** Returns { state, problem }. problem: null | 'corrupt'. */
export function loadStored(store) {
  const ls = store || backend();
  let raw = null;
  try {
    raw = ls ? ls.getItem(STORAGE_KEY) : null;
  } catch {
    return { state: null, problem: null };
  }
  if (raw == null) return { state: null, problem: null };
  try {
    const state = validateState(JSON.parse(raw), { keepStep: true });
    return { state, problem: null };
  } catch {
    try {
      ls.setItem(`${STORAGE_KEY}.corrupt`, raw); // keep a backup of what we could not read
    } catch {
      /* ignore */
    }
    return { state: null, problem: 'corrupt' };
  }
}

/** Save the state. Returns false when the browser refuses (private mode, quota). */
export function saveStored(storedObject, store) {
  const ls = store || backend();
  if (!ls) return false;
  try {
    ls.setItem(STORAGE_KEY, JSON.stringify(storedObject));
    return true;
  } catch {
    return false;
  }
}

export function clearStored(store) {
  const ls = store || backend();
  try {
    if (ls) {
      ls.removeItem(STORAGE_KEY);
      ls.removeItem(`${STORAGE_KEY}.corrupt`);
    }
  } catch {
    /* ignore */
  }
}

export function loadPrefs() {
  try {
    return JSON.parse(backend()?.getItem(PREF_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function savePrefs(prefs) {
  try {
    backend()?.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

// ---------- validation / migration ----------

const fail = (detail) => {
  throw new ImportError('invalid', detail);
};

/** Older schema versions are upgraded here, one step at a time. */
const MIGRATIONS = {
  // 0: (obj) => ({ ...obj, schema: 1 }),  (no older versions exist yet)
};

export function migrate(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new ImportError('shape');
  let v = obj.schema;
  if (!Number.isInteger(v) || v < 0) throw new ImportError('schema');
  if (v > SCHEMA) throw new ImportError('newer');
  let cur = obj;
  while (v < SCHEMA) {
    const step = MIGRATIONS[v];
    if (!step) throw new ImportError('schema');
    cur = step(cur);
    v = cur.schema;
  }
  return cur;
}

/** Validate an arbitrary object and return a clean state, or throw ImportError. */
export function validateState(input, { keepStep = false } = {}) {
  const obj = migrate(input);
  const state = createState();

  const e = obj.event;
  if (!e || typeof e !== 'object') fail('event');
  const name = normName(e.name);
  if (!name || name.length > LIMITS.eventMax) fail('event.name');
  state.event.name = name;
  if (e.limit != null) {
    if (!Number.isInteger(e.limit) || e.limit < 1 || e.limit > LIMITS.limitMax) fail('event.limit');
    state.event.limit = e.limit;
  }
  if (e.currency != null) {
    if (!CURRENCIES.includes(e.currency)) fail('event.currency');
    state.event.currency = e.currency;
  }
  if (e.date) {
    if (!isIsoDate(e.date)) fail('event.date');
    state.event.date = e.date;
  }
  if (e.note != null) {
    if (typeof e.note !== 'string' || e.note.length > LIMITS.noteMax) fail('event.note');
    state.event.note = e.note;
  }
  if (e.admin != null) {
    if (typeof e.admin !== 'string' || normName(e.admin).length > LIMITS.nameMax) fail('event.admin');
    state.event.admin = normName(e.admin);
  }

  if (!Array.isArray(obj.people) || obj.people.length > LIMITS.maxPeople) fail('people');
  const ids = new Set();
  const keys = new Set();
  for (const p of obj.people) {
    if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 40 || ids.has(p.id)) fail('people.id');
    const nm = normName(p.name);
    if (!nm || nm.length > LIMITS.nameMax || keys.has(nameKey(nm))) fail('people.name');
    let wish = '';
    if (p.wish != null) {
      if (typeof p.wish !== 'string') fail('people.wish');
      wish = normWish(p.wish);
      if (wish.length > LIMITS.wishMax) fail('people.wish');
    }
    ids.add(p.id);
    keys.add(nameKey(nm));
    state.people.push({ id: p.id, name: nm, partner: p.partner || null, mutual: p.mutual !== false, wish });
  }
  for (const p of state.people) {
    if (p.partner) {
      const mate = byId(state, p.partner);
      if (!mate || mate.id === p.id || mate.partner !== p.id) fail('people.partner');
    }
  }
  if (state.event.admin && keys.has(nameKey(state.event.admin))) fail('event.admin');

  const seen = new Set();
  if (!Array.isArray(obj.exclusions)) fail('exclusions');
  for (const x of obj.exclusions) {
    if (!x || !ids.has(x.from) || !ids.has(x.to) || x.from === x.to) fail('exclusions');
    const k = `${x.from}>${x.to}`;
    if (seen.has(k)) continue;
    seen.add(k);
    state.exclusions.push({ from: x.from, to: x.to });
  }

  if (obj.draw != null) state.draw = validateDraw(obj.draw, state);
  if (obj.sent && typeof obj.sent === 'object' && state.draw) {
    for (const id of Object.keys(obj.sent)) if (ids.has(id) && obj.sent[id] === true) state.sent[id] = true;
  }
  if (keepStep && Number.isInteger(obj.step) && obj.step >= 1 && obj.step <= 4) state.step = obj.step;
  return state;
}

// An imported draw must be internally consistent: every link decodes, belongs
// to its participant, the result is a valid permutation and obeys all rules.
function validateDraw(d, state) {
  if (!d || typeof d !== 'object' || !isDrawId(d.id) || !Array.isArray(d.links)) fail('draw');
  if (d.links.length !== state.people.length) fail('draw.links');
  const names = state.people.map((p) => p.name);
  const couples = state.people
    .filter((p) => p.partner && p.id < p.partner)
    .map((p) => [p.name, byId(state, p.partner).name]);
  const exclusions = state.exclusions.map((x) => [byId(state, x.from).name, byId(state, x.to).name]);
  const allowed = buildAllowed(names, { couples, exclusions });
  const perm = new Array(names.length).fill(-1);
  const links = [];
  for (const link of d.links) {
    if (!link || typeof link.token !== 'string') fail('draw.token');
    const idx = state.people.findIndex((p) => p.id === link.pid);
    if (idx < 0 || perm[idx] >= 0) fail('draw.pid');
    let data;
    try {
      data = decodeToken(link.token);
    } catch {
      fail('draw.token');
    }
    if (data.id !== d.id || data.ad !== names[idx]) fail('draw.token');
    const target = names.indexOf(data.kap);
    if (target < 0) fail('draw.token');
    perm[idx] = target;
    const item = { pid: link.pid, token: link.token };
    if (link.code !== undefined) {
      if (typeof link.code !== 'string' || !SHORT_CODE_RE.test(link.code)) fail('draw.code');
      item.code = link.code;
    }
    links.push(item);
  }
  if (!isValidAssignment(allowed, perm)) fail('draw.rules');
  const out = { id: d.id, links };
  if (d.shortKey !== undefined) {
    if (typeof d.shortKey !== 'string' || d.shortKey.length < 16 || d.shortKey.length > 128) fail('draw.shortKey');
    out.shortKey = d.shortKey;
  }
  return out;
}

// ---------- export / import ----------

export function exportFileName(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `ajandekhuzo-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`;
}

/** Build the JSON text. withDraw = "settings + draw" (F-32). */
export function exportJson(state, withDraw, now = new Date()) {
  const out = {
    schema: SCHEMA,
    app: 'ajandekhuzo',
    exportedAt: now.toISOString(),
    event: state.event,
    people: state.people,
    exclusions: state.exclusions,
  };
  if (withDraw && state.draw) {
    out.draw = state.draw;
    out.sent = state.sent;
  }
  return JSON.stringify(out, null, 2);
}

/** Parse + validate an exported file. Throws ImportError. */
export function importJson(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new ImportError('json');
  }
  const state = validateState(obj);
  state.step = 1;
  return state;
}
