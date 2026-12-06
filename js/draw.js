// Draw algorithm: a random, complete assignment in the "who draws whom" graph.
// Pure module: no DOM access, runs in the browser and in Node tests.
//
// Terms:
//   names    - array of unique participant names; index = participant
//   allowed  - matrix, allowed[a][b] === true when a may draw b
//   a draw   - a permutation: perm[a] = b ("a draws b")

/** Alphabet without ambiguous characters: no 0/O and no 1/I/L. */
export const ID_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ID_LENGTH = 4;
export const MAX_TRIES = 20000;
const BACKTRACK_NODE_LIMIT = 200000;

/** Raised when no valid draw exists. `info` is the result of checkFeasible(). */
export class DrawError extends Error {
  constructor(info) {
    super(info && info.code ? `draw impossible: ${info.code}` : 'draw failed');
    this.name = 'DrawError';
    this.info = info;
  }
}

/** Uniform random integer in [0, max) from crypto.getRandomValues (no modulo bias). */
export function secureRandomInt(max) {
  if (!Number.isInteger(max) || max <= 0 || max > 0x100000000) {
    throw new RangeError('max out of range');
  }
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  do {
    globalThis.crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
}

/** Fisher–Yates shuffle (in place). */
export function shuffle(arr, rng = secureRandomInt) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

/**
 * Build the permission matrix.
 * rules.couples:    [[nameA, nameB], ...]  (excluded in both directions)
 * rules.exclusions: [[from, to], ...]      (directed)
 * Unknown names in the rules are ignored.
 */
export function buildAllowed(names, rules = {}) {
  const n = names.length;
  const index = new Map(names.map((nm, i) => [nm, i]));
  const allowed = Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => a !== b)
  );
  for (const [x, y] of rules.couples || []) {
    const a = index.get(x);
    const b = index.get(y);
    if (a === undefined || b === undefined) continue;
    allowed[a][b] = false;
    allowed[b][a] = false;
  }
  for (const [x, y] of rules.exclusions || []) {
    const a = index.get(x);
    const b = index.get(y);
    if (a === undefined || b === undefined) continue;
    allowed[a][b] = false;
  }
  return allowed;
}

/**
 * Maximum bipartite matching with augmenting paths (Kuhn's algorithm).
 * Returns { size, matchOfTarget, unmatchedGivers }.
 */
export function maxMatching(allowed, order) {
  const n = allowed.length;
  const matchOfTarget = new Array(n).fill(-1);
  const givers = order || Array.from({ length: n }, (_, i) => i);

  function augment(u, seen) {
    const row = order ? order.targets[u] : null;
    const cand = row || allowed[u].map((ok, v) => (ok ? v : -1)).filter((v) => v >= 0);
    for (const v of cand) {
      if (!allowed[u][v] || seen[v]) continue;
      seen[v] = true;
      if (matchOfTarget[v] < 0 || augment(matchOfTarget[v], seen)) {
        matchOfTarget[v] = u;
        return true;
      }
    }
    return false;
  }

  let size = 0;
  for (const u of order ? order.givers : givers) {
    if (augment(u, new Array(n).fill(false))) size++;
  }
  const matchedGivers = new Set(matchOfTarget.filter((u) => u >= 0));
  const unmatchedGivers = [];
  for (let u = 0; u < n; u++) if (!matchedGivers.has(u)) unmatchedGivers.push(u);
  return { size, matchOfTarget, unmatchedGivers };
}

/**
 * Solvability check (F-17). Returns { ok: true } or
 * { ok: false, code, names } with code one of:
 *   'no-target'   - these people may not draw anybody
 *   'no-source'   - nobody may draw these people
 *   'no-matching' - no complete assignment exists; names = people left out
 */
export function checkFeasible(names, allowed) {
  const n = names.length;
  const noTarget = [];
  const noSource = [];
  for (let a = 0; a < n; a++) {
    if (!allowed[a].some(Boolean)) noTarget.push(names[a]);
    let any = false;
    for (let b = 0; b < n; b++) if (allowed[b][a]) any = true;
    if (!any) noSource.push(names[a]);
  }
  if (noTarget.length) return { ok: false, code: 'no-target', names: noTarget };
  if (noSource.length) return { ok: false, code: 'no-source', names: noSource };
  const m = maxMatching(allowed);
  if (m.size < n) {
    return { ok: false, code: 'no-matching', names: m.unmatchedGivers.map((i) => names[i]) };
  }
  return { ok: true };
}

/** True when perm is a permutation and every pair is allowed. */
export function isValidAssignment(allowed, perm) {
  const n = allowed.length;
  if (!Array.isArray(perm) || perm.length !== n) return false;
  const seen = new Array(n).fill(false);
  for (let a = 0; a < n; a++) {
    const b = perm[a];
    if (!Number.isInteger(b) || b < 0 || b >= n || seen[b] || !allowed[a][b]) return false;
    seen[b] = true;
  }
  return true;
}

function rejectionSample(allowed, rng, maxTries) {
  const n = allowed.length;
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t < maxTries; t++) {
    shuffle(perm, rng);
    let ok = true;
    for (let a = 0; a < n; a++) {
      if (!allowed[a][perm[a]]) {
        ok = false;
        break;
      }
    }
    if (ok) return perm.slice();
  }
  return null;
}

// Randomised backtracking: always continue with the giver who has the fewest
// remaining options, try candidates in random order.
function backtrack(allowed, rng) {
  const n = allowed.length;
  const perm = new Array(n).fill(-1);
  const taken = new Array(n).fill(false);
  let nodes = 0;

  function options(a) {
    const out = [];
    for (let b = 0; b < n; b++) if (allowed[a][b] && !taken[b]) out.push(b);
    return out;
  }

  function solve(done) {
    if (done === n) return true;
    if (++nodes > BACKTRACK_NODE_LIMIT) return false;
    let best = -1;
    let bestOpts = null;
    for (let a = 0; a < n; a++) {
      if (perm[a] >= 0) continue;
      const opts = options(a);
      if (opts.length === 0) return false;
      if (bestOpts === null || opts.length < bestOpts.length) {
        best = a;
        bestOpts = opts;
        if (opts.length === 1) break;
      }
    }
    shuffle(bestOpts, rng);
    for (const b of bestOpts) {
      perm[best] = b;
      taken[b] = true;
      if (solve(done + 1)) return true;
      perm[best] = -1;
      taken[b] = false;
    }
    return false;
  }

  return solve(0) ? perm : null;
}

// Last resort (still guaranteed to be valid): randomised augmenting paths.
function randomMatching(allowed, rng) {
  const n = allowed.length;
  const givers = shuffle(Array.from({ length: n }, (_, i) => i), rng);
  const targets = allowed.map((row) =>
    shuffle(row.map((ok, v) => (ok ? v : -1)).filter((v) => v >= 0), rng)
  );
  const m = maxMatching(allowed, { givers, targets });
  if (m.size < n) return null;
  const perm = new Array(n);
  m.matchOfTarget.forEach((u, v) => {
    perm[u] = v;
  });
  return perm;
}

/** Random draw id such as "K7F3". */
export function makeDrawId(rng = secureRandomInt) {
  let id = '';
  for (let i = 0; i < ID_LENGTH; i++) id += ID_ALPHABET[rng(ID_ALPHABET.length)];
  return id;
}

/**
 * Perform the draw. Returns { pairs: [{ad, kap}], id, method }.
 * Throws DrawError when no valid draw exists. The result is always re-verified
 * against the rules before it is returned, so no partial result can leak out.
 */
export function draw(names, allowed, options = {}) {
  const rng = options.rng || secureRandomInt;
  const maxTries = options.maxTries ?? MAX_TRIES;
  const feasible = checkFeasible(names, allowed);
  if (!feasible.ok) throw new DrawError(feasible);

  let method = 'rejection';
  let perm = rejectionSample(allowed, rng, maxTries);
  if (!perm) {
    method = 'backtracking';
    perm = backtrack(allowed, rng);
  }
  if (!perm) {
    method = 'matching';
    perm = randomMatching(allowed, rng);
  }
  if (!perm || !isValidAssignment(allowed, perm)) {
    throw new DrawError({ ok: false, code: 'no-matching', names: [] });
  }
  return {
    pairs: perm.map((b, a) => ({ ad: names[a], kap: names[b] })),
    id: makeDrawId(rng),
    method,
  };
}
