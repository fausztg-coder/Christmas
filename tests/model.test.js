import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/model.js';
import * as S from '../js/storage.js';
import { decodeToken } from '../js/link.js';

function sample(n = 6) {
  const st = M.createState();
  st.event.admin = 'Gábor';
  st.event.limit = 10000;
  st.event.date = '2026-12-24';
  for (const nm of ['Dani', 'Bogi', 'Anna', 'Béla', 'Ödön', 'Ilona', 'Kata', 'Zoli'].slice(0, n)) M.addPerson(st, nm);
  return st;
}
const id = (st, name) => st.people.find((p) => p.name === name).id;

// T-06, F-06
test('T-06: the 31st name is refused', () => {
  const st = M.createState();
  for (let i = 0; i < 30; i++) assert.ok(M.addPerson(st, `Név ${i}`).ok);
  assert.deepEqual(M.addPerson(st, 'Harmincegyedik'), { ok: false, error: 'full' });
  assert.equal(st.people.length, 30);
});

// T-07, F-05
test('T-07: "Anna" then " anna " is rejected, accents and NFC are respected', () => {
  const st = M.createState();
  assert.ok(M.addPerson(st, 'Anna').ok);
  assert.equal(M.addPerson(st, ' anna ').error, 'duplicate');
  assert.equal(M.addPerson(st, 'A n n a').error, 'duplicate');
  assert.ok(M.addPerson(st, 'Ő'.normalize('NFD')).ok);
  assert.equal(M.addPerson(st, 'ő').error, 'duplicate');
  assert.equal(M.addPerson(st, '   ').error, 'empty');
  assert.equal(M.addPerson(st, 'x'.repeat(31)).error, 'long');
});

// T-16, F-36
test('T-16: super-admin cannot be a participant (either direction)', () => {
  const st = sample(3);
  assert.equal(M.addPerson(st, ' gábor ').error, 'admin');
  st.event.admin = 'dani';
  assert.equal(M.eventErrors(st, '').admin, 'adminIsPerson');
  st.event.admin = '';
  assert.equal(M.eventErrors(st, '').admin, 'adminEmpty');
});

test('limit parsing', () => {
  assert.deepEqual(M.parseLimit(''), { ok: true, value: null });
  assert.deepEqual(M.parseLimit('10 000'), { ok: true, value: 10000 });
  assert.equal(M.parseLimit('12.5').ok, false);
  assert.equal(M.parseLimit('0').ok, false);
  assert.equal(M.parseLimit('abc').ok, false);
});

// F-07, F-10
test('couples are mutual, adjacent, and cleaned up on delete', () => {
  const st = sample();
  M.setPartner(st, id(st, 'Dani'), id(st, 'Anna'));
  assert.equal(st.people[0].name, 'Dani');
  assert.equal(st.people[1].name, 'Anna');
  assert.equal(M.byId(st, id(st, 'Anna')).partner, id(st, 'Dani'));
  M.toggleExclusion(st, id(st, 'Dani'), id(st, 'Bogi'), true);
  assert.equal(M.exclusionCount(st, id(st, 'Dani')), 1);
  M.removePerson(st, id(st, 'Dani'));
  assert.equal(M.byId(st, id(st, 'Anna')).partner, null);
  assert.equal(st.exclusions.length, 0);
  assert.equal(M.exclusionCount(st, id(st, 'Bogi')), 0);
});

test('moving a couple moves both members', () => {
  const st = sample(5);
  M.setPartner(st, id(st, 'Bogi'), id(st, 'Béla'));
  M.movePerson(st, id(st, 'Bogi'), 1);
  assert.deepEqual(st.people.map((p) => p.name), ['Dani', 'Anna', 'Bogi', 'Béla', 'Ödön']);
  M.movePerson(st, id(st, 'Béla'), -1);
  assert.deepEqual(st.people.map((p) => p.name), ['Dani', 'Bogi', 'Béla', 'Anna', 'Ödön']);
  assert.equal(M.movePerson(st, id(st, 'Dani'), -1), false);
});

// F-14
test('exclusions: mutual and one-way, never self or couple', () => {
  const st = sample();
  const [d, b] = [id(st, 'Dani'), id(st, 'Bogi')];
  M.toggleExclusion(st, d, b, true);
  assert.ok(M.isExcluded(st, d, b) && M.isExcluded(st, b, d));
  M.toggleExclusion(st, d, b, true);
  assert.ok(!M.isExcluded(st, d, b) && !M.isExcluded(st, b, d));
  M.toggleExclusion(st, d, b, false);
  assert.ok(M.isExcluded(st, d, b) && !M.isExcluded(st, b, d));
  assert.equal(M.setExclusion(st, d, d, true), false);
  M.setPartner(st, d, b);
  assert.equal(st.exclusions.length, 0);
  assert.equal(M.setExclusion(st, d, b, true), false);
});

test('bulk add reports what happened', () => {
  const st = M.createState();
  st.event.admin = 'Gábor';
  const r = M.addMany(st, 'Dani\nBogi\n\nDani\nGábor\n' + 'x'.repeat(40));
  assert.deepEqual(r, { added: 2, duplicate: 1, invalid: 1, admin: 1, full: 0 });
});

// F-17, T-03, T-04
test('feasibility messages inputs', () => {
  const st = sample(3);
  assert.equal(M.feasibility(st).ok, true);
  M.setPartner(st, id(st, 'Dani'), id(st, 'Bogi'));
  assert.equal(M.feasibility(st).code, 'no-matching');
  M.setPartner(st, id(st, 'Dani'), null);
  M.setExclusion(st, id(st, 'Dani'), id(st, 'Bogi'), true);
  M.setExclusion(st, id(st, 'Dani'), id(st, 'Anna'), true);
  assert.deepEqual([M.feasibility(st).code, M.feasibility(st).names], ['no-target', ['Dani']]);
  assert.equal(M.feasibility(sample(2)).code, 'too-few');
});

// F-18, F-19, F-31, T-08
test('T-08: draw output only lives in encoded links', () => {
  const st = sample(8);
  M.setPartner(st, id(st, 'Dani'), id(st, 'Bogi'));
  st.event.note = '17:00, Nagyiéknál';
  st.draw = M.makeDraw(st);
  assert.equal(st.draw.links.length, 8);
  const stored = JSON.stringify(M.toStored(st));
  assert.equal(stored.includes('"kap"'), false);
  const table = M.resultTable(st);
  assert.equal(new Set(table.map((r) => r.kap)).size, 8);
  const dani = table.find((r) => r.ad === 'Dani');
  assert.notEqual(dani.kap, 'Bogi');
  const tok = decodeToken(st.draw.links.find((l) => l.pid === id(st, 'Dani')).token);
  assert.equal(tok.a, 'Gábor');
  assert.equal(tok.k, 10000);
  assert.equal(tok.d, '2026-12-24');
  assert.equal(tok.id, st.draw.id);
  assert.equal(M.isLocked(st), true);
  assert.equal(M.addPerson(st, 'Új').error, 'locked');
});

// T-11
test('re-draw gets a new id; old tokens still decode with the old id', () => {
  const st = sample(5);
  const first = M.makeDraw(st);
  st.draw = first;
  M.unlock(st);
  assert.equal(st.draw, null);
  const second = M.makeDraw(st);
  assert.notDeepEqual(first.links, second.links);
  assert.equal(decodeToken(first.links[0].token).id, first.id);
});

// T-12, T-19
test('T-12/T-19: export and import give the same state and the same result table', () => {
  const st = sample(8);
  M.setPartner(st, id(st, 'Dani'), id(st, 'Bogi'));
  M.toggleExclusion(st, id(st, 'Anna'), id(st, 'Béla'), true);
  const settingsOnly = S.importJson(S.exportJson(st, true));
  assert.equal(settingsOnly.draw, null);
  assert.deepEqual(settingsOnly.people, st.people);
  assert.deepEqual(settingsOnly.exclusions, st.exclusions);

  st.draw = M.makeDraw(st);
  st.sent[id(st, 'Dani')] = true;
  const settings = S.importJson(S.exportJson(st, false));
  assert.equal(settings.draw, null);
  const full = S.importJson(S.exportJson(st, true));
  assert.deepEqual(M.resultTable(full), M.resultTable(st));
  assert.deepEqual(full.draw, st.draw);
  assert.deepEqual(full.sent, st.sent);
});

test('import rejects broken files and never half-applies', () => {
  const st = sample(5);
  st.draw = M.makeDraw(st);
  const good = JSON.parse(S.exportJson(st, true));
  const bad = (mut) => {
    const o = structuredClone(good);
    mut(o);
    assert.throws(() => S.importJson(JSON.stringify(o)), S.ImportError);
  };
  assert.throws(() => S.importJson('not json'), (e) => e.code === 'json');
  assert.throws(() => S.importJson('[]'), (e) => e.code === 'shape');
  bad((o) => { o.schema = 99; });
  bad((o) => { delete o.schema; });
  bad((o) => { o.people[0].name = o.people[1].name; });
  bad((o) => { o.people.push({ id: 'x', name: 'Új', partner: null }); });
  bad((o) => { o.people[0].partner = o.people[1].id; });
  bad((o) => { o.exclusions = [{ from: 'nope', to: o.people[0].id }]; });
  bad((o) => { o.draw.links[0].token += 'A'; });
  bad((o) => { o.draw.links.pop(); });
  bad((o) => { [o.draw.links[0].token, o.draw.links[1].token] = [o.draw.links[1].token, o.draw.links[0].token]; });
  bad((o) => { o.event.admin = o.people[0].name; });
  bad((o) => { o.event.date = '2026-13-45'; });
  assert.equal(S.exportFileName(new Date(2026, 11, 6)), 'ajandekhuzo-2026-12-06.json');
});

// F-30
test('F-30: storage failures are reported, not thrown', () => {
  const broken = { setItem() { throw new Error('denied'); }, getItem() { throw new Error('denied'); }, removeItem() {} };
  assert.equal(S.saveStored({}, broken), false);
  assert.deepEqual(S.loadStored(broken), { state: null, problem: null });
  const mem = new Map();
  const ok = { setItem: (k, v) => mem.set(k, v), getItem: (k) => mem.get(k) ?? null, removeItem: (k) => mem.delete(k) };
  const st = sample(4);
  assert.equal(S.saveStored(M.toStored(st), ok), true);
  assert.deepEqual(S.loadStored(ok).state.people, st.people);
  mem.set(S.STORAGE_KEY, '{oops');
  assert.equal(S.loadStored(ok).problem, 'corrupt');
});

// F-34
test('F-34: new event keeps or drops the participants', () => {
  const st = sample(5);
  st.draw = M.makeDraw(st);
  const kept = M.startNewEvent(st, true);
  assert.equal(kept.draw, null);
  assert.equal(kept.people.length, 5);
  assert.equal(M.startNewEvent(st, false).people.length, 0);
});
