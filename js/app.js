// Application entry: routing (organizer vs. reveal), state handling and the views.
// One state object; after every change we save and redraw.

import { T, formatNumber, formatDate } from './texts.js';
import * as M from './model.js';
import * as S from './storage.js';
import * as L from './link.js';
import { DrawError, shuffle } from './draw.js';
import { shareTargets } from './share.js';
import { icon, svgEl, giftSvg, sackSvg, baubleSvg, sparkSvg } from './art.js';
import {
  h, announce, toast, focusKey, openDialog, confirmDialog, alertDialog, copyText, downloadText,
  garland, setSnow, snowSwitch, reducedMotion,
} from './ui.js';

const root = document.getElementById('app');

// ---------------------------------------------------------------------------
// state
// ---------------------------------------------------------------------------

let state = M.createState();
const prefs = S.loadPrefs();

/** UI-only state (never saved, never exported). */
const ui = {
  storageOk: true,
  notice: null,
  limitText: '',
  touched: new Set(),
  tried: false,
  addDraft: '',
  addError: null,
  editing: null, // { id, value, error }
  openCards: new Set(),
  matrix: false,
  showResult: false,
  copied: null,
  copyFail: null,
  shareOpen: null,
  shortSyncedDrawId: null,
  drawError: false,
  animate: false,
  focus: null, // data-fk to focus after the next render
  focusHeading: false,
};

function init() {
  const { state: loaded, problem } = S.loadStored();
  if (loaded) state = loaded;
  if (problem === 'corrupt') ui.notice = T.notice.corrupt;
  if (state.draw) state.step = 4;
  ui.limitText = state.event.limit ? String(state.event.limit) : '';
  ui.storageOk = S.storageAvailable();
  setSnow(prefs.snow !== false);
  window.addEventListener('hashchange', route);
  window.addEventListener('dragover', onDragOver);
  window.addEventListener('drop', onDrop);
  window.matchMedia('(min-width: 900px)').addEventListener('change', () => {
    if (!isReveal()) render();
  });
  route();
  registerWorker();
}

function registerWorker() {
  const ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (ok && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

/** Save and redraw. */
function commit({ focus } = {}) {
  ui.storageOk = S.saveStored(M.toStored(state));
  if (focus) ui.focus = focus;
  render();
}

const isReveal = () => /^#[hs]=/.test(location.hash);

function route() {
  setSnow(prefs.snow !== false);
  if (isReveal()) renderReveal();
  else render();
}

/**
 * Sync one or more draw links to Cloudflare KV (POST /api/s) to obtain or update
 * 10-char short codes (#s=<code>). Silently returns false offline or on static hosts.
 */
async function syncShortLinks(targetLinks) {
  if (!state.draw || !targetLinks || !targetLinks.length) return false;
  const drawRef = state.draw;
  if (!drawRef.shortKey) drawRef.shortKey = M.newShortKey();
  try {
    const res = await fetch('api/s', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        key: drawRef.shortKey,
        items: targetLinks.map((l) => (l.code ? { pid: l.pid, code: l.code, token: l.token } : { pid: l.pid, token: l.token })),
      }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data || !data.ok || !Array.isArray(data.items)) return false;
    if (state.draw !== drawRef) return false;
    let changed = false;
    for (const item of data.items) {
      if (!item.code) continue;
      const link = drawRef.links.find((l) => l.pid === item.pid);
      if (link && link.code !== item.code) {
        link.code = item.code;
        changed = true;
      }
    }
    if (changed) ui.storageOk = S.saveStored(M.toStored(state));
    return true;
  } catch {
    return false;
  }
}

function ensureShortLinks() {
  if (!state.draw || ui.shortSyncedDrawId === state.draw.id) return;
  const missing = state.draw.links.filter((l) => !l.code);
  if (!missing.length) {
    ui.shortSyncedDrawId = state.draw.id;
    return;
  }
  ui.shortSyncedDrawId = state.draw.id;
  syncShortLinks(missing).then((ok) => {
    if (ok && !isReveal() && state.draw) render();
  });
}

// ---------------------------------------------------------------------------
// organizer shell
// ---------------------------------------------------------------------------

function render() {
  if (isReveal()) return;
  document.title = `${M.normName(state.event.name) || T.appTitle} – ${T.appTitle}`;

  // remember focus (and caret) so redraws do not disturb typing
  const active = document.activeElement;
  const key = ui.focus || (active && active.dataset ? active.dataset.fk : null);
  const caret = active && 'selectionStart' in active && !ui.focus ? [active.selectionStart, active.selectionEnd] : null;

  const nodes = [];
  if (!ui.storageOk) nodes.push(h('div', { class: 'storage-bar', role: 'alert' }, T.notice.storageOff));
  nodes.push(garland());

  const page = h('main', { id: 'main', class: 'page' });
  page.append(
    h(
      'header',
      { class: 'site-header' },
      h('p', { class: 'kicker' }, T.appTitle),
      h('h1', null, M.normName(state.event.name) || T.appTitle),
      h('div', { class: 'divider', 'aria-hidden': 'true' }, icon('star'))
    ),
    stepper()
  );
  if (ui.notice) {
    page.append(
      h('div', { class: 'notice', role: 'status' }, icon('info'), h('p', null, ui.notice))
    );
  }
  const view = ({ 1: viewBasics, 2: viewPeople, 3: viewExclusions, 4: state.draw ? viewLinks : viewDraw })[state.step]();
  if (ui.animate) {
    view.classList.add('view-enter');
    ui.animate = false;
  }
  page.append(view);
  nodes.push(page, footer());

  root.replaceChildren(...nodes);

  if (ui.focusHeading) {
    ui.focusHeading = false;
    const t = root.querySelector('.view-title');
    if (t) {
      t.setAttribute('tabindex', '-1');
      t.focus({ preventScroll: false });
    }
  } else if (key) {
    const el = root.querySelector(`[data-fk="${CSS.escape(key)}"]`);
    if (el) {
      el.focus({ preventScroll: !ui.focus });
      if (caret && el.setSelectionRange) {
        try {
          el.setSelectionRange(caret[0], caret[1]);
        } catch {
          /* not a text input */
        }
      }
    }
  }
  ui.focus = null;
}

function footer() {
  return h(
    'footer',
    { class: 'site-footer' },
    h('button', { type: 'button', class: 'foot-btn', fk: 'help', onclick: openHelp }, icon('help'), T.btn.help),
    h('span', { class: 'foot-sep', 'aria-hidden': 'true' }, '·'),
    h('button', { type: 'button', class: 'foot-btn', fk: 'data', onclick: openData }, icon('download'), T.btn.data),
    h('span', { class: 'foot-sep', 'aria-hidden': 'true' }, '·'),
    snowSwitch(prefs.snow !== false, (on) => {
      prefs.snow = on;
      S.savePrefs(prefs);
      setSnow(on);
      announce(on ? T.footer.snowOn : T.footer.snowOff);
    })
  );
}

// ---------------------------------------------------------------------------
// stepper
// ---------------------------------------------------------------------------

function basicsErrors() {
  return M.eventErrors(state, ui.limitText);
}

function canGo(n) {
  if (state.draw) return n === 4;
  if (n === 1) return true;
  if (Object.keys(basicsErrors()).length) return false;
  if (n === 2) return true;
  return state.people.length >= M.LIMITS.minPeople;
}

function goStep(n, { heading = true } = {}) {
  if (!canGo(n)) return;
  state.step = n;
  ui.animate = true;
  ui.focusHeading = heading;
  commit();
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

function stepper() {
  const locked = M.isLocked(state);
  const items = T.steps.map((label, i) => {
    const n = i + 1;
    const current = state.step === n;
    const done = n < state.step || (locked && n < 4);
    const allowed = canGo(n);
    const isLockedStep = locked && n < 4;
    const cls = ['step', current ? 'current' : done ? 'done' : 'todo', isLockedStep ? 'locked' : ''].join(' ');
    const note = isLockedStep ? T.stepLocked : !allowed && !current ? T.stepBlocked : done ? T.stepDone : current ? T.stepCurrent : '';
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'step-btn',
        'aria-current': current ? 'step' : null,
        disabled: !allowed && !current,
        onclick: () => goStep(n),
        fk: `step-${n}`,
      },
      svgEl(baubleSvg()),
      h('span', { class: 'step-name' }, label),
      h('span', { class: 'visually-hidden' }, note ? ` (${note})` : '')
    );
    return h('li', { class: cls }, btn);
  });
  return h('nav', { 'aria-label': T.stepperLabel }, h('ol', { class: 'stepper' }, items));
}

// ---------------------------------------------------------------------------
// step 1: basics
// ---------------------------------------------------------------------------

const FIELD_ERR = { name: 'name', limit: 'limit', date: 'date', note: 'note', admin: 'admin' };

function showErr(field) {
  return ui.tried || ui.touched.has(field);
}

function errorNode(id) {
  return h('p', { class: 'error', id, hidden: true }, icon('warn'), h('span'));
}

/** Update the error messages in place (no redraw, so typing and IME are never interrupted). */
function refreshBasics() {
  const errs = basicsErrors();
  for (const field of Object.keys(FIELD_ERR)) {
    const input = document.getElementById(`f-${field}`);
    const box = document.getElementById(`err-${field}`);
    if (!input || !box) continue;
    const code = errs[field];
    const visible = !!code && showErr(field);
    input.setAttribute('aria-invalid', visible ? 'true' : 'false');
    box.hidden = !visible;
    if (visible) box.querySelector('span').textContent = T.basics.err[code] || T.basics.err[field];
  }
}

function viewBasics() {
  const e = state.event;
  const field = (name, label, control, hint, errId) =>
    h(
      'div',
      { class: 'field' },
      h('label', { for: `f-${name}` }, label),
      control,
      hint ? h('p', { class: 'hint', id: `hint-${name}` }, hint) : null,
      errorNode(`err-${errId || name}`)
    );

  const touch = (name) => () => {
    ui.touched.add(name);
    refreshBasics();
  };
  const bind = (name, apply) => (ev) => {
    apply(ev.target.value);
    S.saveStored(M.toStored(state));
    refreshBasics();
  };

  const nameIn = h('input', {
    type: 'text', id: 'f-name', fk: 'f-name', value: e.name, autocomplete: 'off', 'aria-describedby': 'err-name',
    oninput: bind('name', (v) => { state.event.name = v; document.querySelector('.site-header h1').textContent = M.normName(v) || T.appTitle; }),
    onblur: touch('name'),
  });
  const limitIn = h('input', {
    type: 'text', id: 'f-limit', fk: 'f-limit', value: ui.limitText, inputmode: 'numeric', autocomplete: 'off',
    'aria-describedby': 'hint-limit err-limit',
    oninput: bind('limit', (v) => {
      ui.limitText = v;
      const p = M.parseLimit(v);
      if (p.ok) state.event.limit = p.value;
    }),
    onblur: touch('limit'),
  });
  const currencyIn = h(
    'select',
    {
      id: 'f-currency', fk: 'f-currency',
      onchange: (ev) => { state.event.currency = ev.target.value; S.saveStored(M.toStored(state)); },
    },
    M.CURRENCIES.map((c) => h('option', { value: c, selected: e.currency === c }, c))
  );
  const dateIn = h('input', {
    type: 'date', id: 'f-date', fk: 'f-date', value: e.date,
    oninput: bind('date', (v) => { state.event.date = v; }),
    onblur: touch('date'),
  });
  const noteIn = h('input', {
    type: 'text', id: 'f-note', fk: 'f-note', value: e.note, autocomplete: 'off', 'aria-describedby': 'hint-note err-note',
    oninput: bind('note', (v) => { state.event.note = v; }),
    onblur: touch('note'),
  });
  const adminIn = h('input', {
    type: 'text', id: 'f-admin', fk: 'f-admin', value: e.admin, autocomplete: 'off', 'aria-describedby': 'hint-admin err-admin',
    oninput: bind('admin', (v) => { state.event.admin = v; }),
    onblur: touch('admin'),
  });

  const next = h('button', {
    type: 'submit', class: 'btn btn-primary', fk: 'next',
  }, T.btn.next);

  const form = h(
    'form',
    {
      novalidate: true,
      onsubmit: (ev) => {
        ev.preventDefault();
        ui.tried = true;
        refreshBasics();
        const errs = basicsErrors();
        const first = ['name', 'limit', 'date', 'note', 'admin'].find((f) => errs[f]);
        if (first) {
          document.getElementById(`f-${first}`).focus();
          return;
        }
        ui.tried = false;
        goStep(2);
      },
    },
    field('name', T.basics.eventName, nameIn),
    h(
      'div',
      { class: 'row2' },
      field('limit', T.basics.limit, limitIn, T.basics.limitHint),
      h('div', { class: 'field' }, h('label', { for: 'f-currency' }, T.basics.currency), currencyIn)
    ),
    field('date', T.basics.date, dateIn),
    field('note', T.basics.note, noteIn, T.basics.noteHint),
    field('admin', T.basics.admin, adminIn, T.basics.adminHint),
    h('div', { class: 'btn-row' }, next)
  );

  const card = h(
    'section',
    { class: 'card', 'aria-labelledby': 'view-title' },
    h('h2', { class: 'view-title', id: 'view-title' }, T.basics.title),
    h('p', { class: 'lead' }, T.basics.intro),
    form
  );
  queueMicrotask(refreshBasics);
  return card;
}

// ---------------------------------------------------------------------------
// step 2: participants
// ---------------------------------------------------------------------------

function units() {
  const out = [];
  const seen = new Set();
  for (const p of state.people) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    const unit = [p];
    const mate = p.partner ? M.byId(state, p.partner) : null;
    if (mate && !seen.has(mate.id)) {
      seen.add(mate.id);
      unit.push(mate);
    }
    out.push(unit);
  }
  return out;
}

function addPersonFromForm() {
  const r = M.addPerson(state, ui.addDraft);
  if (!r.ok) {
    ui.addError = r.error;
    render();
    focusKey('add-name');
    return;
  }
  ui.addDraft = '';
  ui.addError = null;
  announce(`${r.person.name}: ${T.people.counter(state.people.length)}`);
  commit({ focus: 'add-name' });
}

function viewPeople() {
  const full = state.people.length >= M.LIMITS.maxPeople;
  const count = state.people.length;
  const enough = count >= M.LIMITS.minPeople;
  const all = units();

  const addInput = h('input', {
    type: 'text', id: 'add-name', fk: 'add-name', value: ui.addDraft, autocomplete: 'off', autocapitalize: 'words',
    placeholder: T.people.namePlaceholder, disabled: full,
    'aria-invalid': ui.addError ? 'true' : 'false', 'aria-describedby': 'add-err add-hint',
    oninput: (ev) => {
      ui.addDraft = ev.target.value;
      if (ui.addError) {
        ui.addError = null;
        const box = document.getElementById('add-err');
        if (box) box.hidden = true;
        ev.target.setAttribute('aria-invalid', 'false');
      }
    },
  });
  const addForm = h(
    'form',
    { class: 'field', novalidate: true, onsubmit: (ev) => { ev.preventDefault(); addPersonFromForm(); } },
    h('label', { for: 'add-name' }, T.people.nameLabel),
    h(
      'div',
      { class: 'inline-form' },
      h('div', { class: 'grow' }, addInput),
      h('button', { type: 'submit', class: 'btn btn-primary', disabled: full, fk: 'add-btn' }, icon('plus'), T.btn.add)
    ),
    h(
      'p',
      { class: 'error', id: 'add-err', hidden: !ui.addError },
      icon('warn'),
      h('span', null, ui.addError ? T.people.err[ui.addError] : '')
    ),
    h('p', { class: 'hint', id: 'add-hint' }, full ? T.people.full : T.people.partnerHint)
  );

  const list = h('ul', { class: 'people-list', 'aria-label': T.people.listLabel });
  let idx = 0;
  all.forEach((unit, ui_) => {
    const li = h('li', { class: `unit${unit.length === 2 ? ' couple' : ''}` });
    unit.forEach((p) => li.append(personRow(p, idx++, ui_ === 0, ui_ === all.length - 1)));
    if (unit.length === 2) li.append(h('span', { class: 'ring', 'aria-hidden': 'true' }, icon('ring')));
    list.append(li);
  });

  const foot = h(
    'div',
    { class: 'list-foot' },
    h('span', { class: `counter${enough ? ' ok' : ''}`, 'aria-live': 'polite' }, T.people.counter(count)),
    h('button', { type: 'button', class: 'link-btn', fk: 'bulk', onclick: openBulk }, T.btn.bulk)
  );

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'view-title' },
    h('h2', { class: 'view-title', id: 'view-title' }, T.people.title),
    h('p', { class: 'lead' }, T.people.intro),
    addForm,
    count ? list : h('p', { class: 'muted' }, T.people.empty),
    foot,
    h(
      'div',
      { class: 'btn-row spread' },
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => goStep(1) }, T.btn.back),
      h(
        'div',
        { style: 'display:flex;gap:12px;align-items:center;flex-wrap:wrap' },
        enough ? null : h('span', { class: 'hint' }, T.people.needMore(M.LIMITS.minPeople - count)),
        h('button', { type: 'button', class: 'btn btn-primary', disabled: !enough, onclick: () => goStep(3), fk: 'next' }, T.btn.next)
      )
    )
  );
}

function personRow(p, index, isFirstUnit, isLastUnit) {
  const editing = ui.editing && ui.editing.id === p.id ? ui.editing : null;
  const mate = p.partner ? M.byId(state, p.partner) : null;
  const avatar = h('span', { class: `avatar c${index % 3}`, 'aria-hidden': 'true' }, [...p.name][0] || '?');

  let main;
  if (editing) {
    const input = h('input', {
      type: 'text', id: 'edit-name', fk: 'edit-name', value: editing.value, autocomplete: 'off',
      'aria-label': T.people.renameLabel, 'aria-invalid': editing.error ? 'true' : 'false',
      oninput: (ev) => { editing.value = ev.target.value; },
      onkeydown: (ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ui.editing = null;
          commit({ focus: `edit-${p.id}` });
        }
      },
    });
    main = h(
      'form',
      {
        class: 'edit-form', novalidate: true,
        onsubmit: (ev) => {
          ev.preventDefault();
          const r = M.renamePerson(state, p.id, editing.value);
          if (!r.ok) {
            editing.error = r.error;
            render();
            focusKey('edit-name');
            return;
          }
          ui.editing = null;
          commit({ focus: `edit-${p.id}` });
        },
      },
      h('div', { class: 'grow' }, input,
        editing.error ? h('p', { class: 'error' }, icon('warn'), h('span', null, T.people.err[editing.error])) : null),
      h('button', { type: 'submit', class: 'btn btn-primary btn-small' }, T.btn.save),
      h('button', {
        type: 'button', class: 'btn btn-secondary btn-small',
        onclick: () => { ui.editing = null; commit({ focus: `edit-${p.id}` }); },
      }, T.btn.cancel)
    );
  }

  const row = h('div', { class: 'person' }, avatar);
  if (editing) {
    row.append(main);
  } else {
    row.append(
      h('span', { class: 'person-name' }, p.name),
      h(
        'span',
        { class: 'person-actions' },
        h('button', {
          type: 'button', class: 'icon-btn', fk: `edit-${p.id}`, 'aria-label': `${T.btn.edit}: ${p.name}`,
          onclick: () => { ui.editing = { id: p.id, value: p.name, error: null }; render(); focusKey('edit-name'); },
        }, icon('edit')),
        h('button', {
          type: 'button', class: 'icon-btn danger', fk: `del-${p.id}`, 'aria-label': `${T.btn.remove}: ${p.name}`,
          onclick: () => {
            M.removePerson(state, p.id);
            announce(T.people.removed(p.name));
            commit({ focus: 'add-name' });
          },
        }, icon('trash'))
      )
    );
  }

  const options = [h('option', { value: '' }, T.people.partnerNone)];
  for (const q of state.people) {
    if (q.id === p.id) continue;
    if (q.partner && q.partner !== p.id) continue; // already paired with somebody else
    options.push(h('option', { value: q.id, selected: p.partner === q.id }, q.name));
  }
  row.append(
    h(
      'div',
      { class: 'person-extra' },
      h('button', {
        type: 'button', class: 'icon-btn', fk: `up-${p.id}`, disabled: isFirstUnit, 'aria-label': `${T.btn.up}: ${p.name}`,
        onclick: () => { M.movePerson(state, p.id, -1); announce(T.people.moved(p.name)); commit({ focus: `up-${p.id}` }); },
      }, icon('up')),
      h('button', {
        type: 'button', class: 'icon-btn', fk: `down-${p.id}`, disabled: isLastUnit, 'aria-label': `${T.btn.down}: ${p.name}`,
        onclick: () => { M.movePerson(state, p.id, 1); announce(T.people.moved(p.name)); commit({ focus: `down-${p.id}` }); },
      }, icon('down')),
      h(
        'label',
        null,
        T.people.partnerLabel,
        h('select', {
          fk: `partner-${p.id}`, 'aria-label': `${T.people.partnerLabel}: ${p.name}`,
          onchange: (ev) => { M.setPartner(state, p.id, ev.target.value || null); commit({ focus: `partner-${p.id}` }); },
        }, options)
      ),
      h('button', {
        type: 'button',
        class: `btn btn-secondary btn-small wish-btn${p.wish ? ' has' : ''}`,
        fk: `wish-${p.id}`,
        'aria-label': `${T.btn.wishEdit}: ${p.name}`,
        onclick: () => openWishDialog(p),
      }, icon('wish'), T.btn.wishEdit),
      mate ? h('span', { class: 'visually-hidden' }, T.people.coupleOf(mate.name)) : null
    ),
    p.wish ? h('p', { class: 'person-wish' }, p.wish) : null
  );
  return row;
}

function openWishDialog(p, { onSaved } = {}) {
  const area = h('textarea', {
    id: 'wish-text',
    rows: '5',
    placeholder: T.people.wishPlaceholder,
    value: p.wish || '',
    'aria-describedby': 'wish-count wish-err',
  });
  const count = h('p', { class: 'hint', id: 'wish-count' });
  const err = h('p', { class: 'error', id: 'wish-err', hidden: true }, icon('warn'), h('span', null, T.people.err.wishLong));

  const updateCount = () => {
    const len = M.normWish(area.value).length;
    count.textContent = T.people.wishCount(len, M.LIMITS.wishMax);
    const over = len > M.LIMITS.wishMax;
    area.setAttribute('aria-invalid', over ? 'true' : 'false');
    err.hidden = !over;
  };
  area.addEventListener('input', updateCount);
  updateCount();

  const content = h(
    'div',
    { class: 'field' },
    h('label', { for: 'wish-text' }, T.people.wishLabel),
    area,
    count,
    err
  );

  openDialog({
    title: T.people.wishDialogTitle(p.name),
    content,
    actions: [
      { label: T.btn.cancel, kind: 'secondary', value: '' },
      {
        label: T.btn.save,
        kind: 'primary',
        value: 'ok',
        onClick: async () => {
          const hadCode = !!(state.draw && state.draw.links.some((l) => l.code));
          const r = M.setWish(state, p.id, area.value);
          if (!r.ok) {
            err.hidden = false;
            area.setAttribute('aria-invalid', 'true');
            area.focus();
            return false;
          }
          commit({ focus: state.draw ? null : `wish-${p.id}` });
          if (onSaved) onSaved();
          if (r.updated && r.updatedLink) {
            const live = await syncShortLinks([r.updatedLink]);
            if (live && hadCode) {
              toast(T.links.wishUpdatedLive, 5000);
            } else {
              if (live && !isReveal() && state.draw) render();
              toast(T.links.wishUpdatedAfterDraw, 5000);
            }
          } else {
            toast(T.people.wishSaved);
          }
        },
      },
    ],
  });
  setTimeout(() => area.focus(), 0);
}

function openBulk() {
  const area = h('textarea', { id: 'bulk-text', 'aria-label': T.people.bulkLabel, rows: '8' });
  const content = h('div', null, h('p', null, T.people.bulkIntro), h('label', { class: 'visually-hidden', for: 'bulk-text' }, T.people.bulkLabel), area);
  openDialog({
    title: T.people.bulkTitle,
    content,
    actions: [
      { label: T.btn.cancel, kind: 'secondary', value: '' },
      {
        label: T.btn.bulkAdd, kind: 'primary', value: 'ok',
        onClick: () => {
          const r = M.addMany(state, area.value);
          if (r.added) commit({ focus: 'add-name' });
          toast(T.people.bulkResult(r), 5000);
        },
      },
    ],
  });
  setTimeout(() => area.focus(), 0);
}

// ---------------------------------------------------------------------------
// step 3: exclusions
// ---------------------------------------------------------------------------

function feasibilityMessage(f) {
  if (f.ok) return T.excl.ok;
  if (f.code === 'too-few') return T.feas['too-few'](state.people.length);
  return T.feas[f.code](f.names);
}

function statusBar(f) {
  return h(
    'div',
    { class: `status-bar${f.ok ? '' : ' bad'}`, role: 'status', 'aria-live': 'polite' },
    icon(f.ok ? 'check' : 'warn'),
    h('p', null, feasibilityMessage(f))
  );
}

function viewExclusions() {
  const f = M.feasibility(state);
  const wide = window.matchMedia('(min-width: 900px)').matches;
  const showMatrix = ui.matrix && wide;

  const toggles = wide
    ? h(
        'div',
        { class: 'view-toggle' },
        h('button', { type: 'button', class: `btn btn-small ${showMatrix ? 'btn-secondary' : 'btn-primary'}`, 'aria-pressed': String(!showMatrix), onclick: () => { ui.matrix = false; commit({ focus: 'view-list' }); }, fk: 'view-list' }, icon('list'), T.btn.list),
        h('button', { type: 'button', class: `btn btn-small ${showMatrix ? 'btn-primary' : 'btn-secondary'}`, 'aria-pressed': String(showMatrix), onclick: () => { ui.matrix = true; commit({ focus: 'view-matrix' }); }, fk: 'view-matrix' }, icon('grid'), T.btn.matrixOn)
      )
    : null;

  const body = showMatrix ? matrixView() : cardList();

  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'view-title' },
    h('h2', { class: 'view-title', id: 'view-title' }, T.excl.title),
    h('p', { class: 'lead' }, T.excl.intro),
    toggles,
    body,
    statusBar(f),
    h(
      'div',
      { class: 'btn-row spread' },
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => goStep(2) }, T.btn.back),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => goStep(4), fk: 'next' }, T.btn.next)
    )
  );
}

function cardList() {
  const list = h('div', { class: 'excl-list' });
  for (const p of state.people) {
    const n = M.exclusionCount(state, p.id);
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': `${p.name}: ${T.excl.cardHint}` });
    for (const q of state.people) {
      if (q.id === p.id) continue;
      if (M.arePartners(state, p.id, q.id)) {
        chips.append(h('span', { class: 'chip locked' }, icon('ring'), h('span', { class: 'chip-name' }, q.name), h('span', { class: 'visually-hidden' }, ` (${T.excl.chipCouple})`)));
        continue;
      }
      const on = M.isExcluded(state, p.id, q.id);
      chips.append(
        h(
          'button',
          {
            type: 'button', class: 'chip', 'aria-pressed': String(on), fk: `chip-${p.id}-${q.id}`,
            onclick: () => { M.toggleExclusion(state, p.id, q.id, p.mutual); commit({ focus: `chip-${p.id}-${q.id}` }); },
          },
          on ? icon('ban') : null,
          h('span', { class: 'chip-name' }, q.name)
        )
      );
    }
    const details = h(
      'details',
      { class: 'excl-card', open: ui.openCards.has(p.id) || null, ontoggle: (ev) => { if (ev.target.open) ui.openCards.add(p.id); else ui.openCards.delete(p.id); } },
      h(
        'summary',
        { fk: `card-${p.id}` },
        h('span', { class: 'avatar c' + (state.people.indexOf(p) % 3), 'aria-hidden': 'true' }, [...p.name][0] || '?'),
        h('span', { class: 'person-name' }, p.name),
        h('span', { class: `badge${n ? ' has' : ''}` }, T.excl.count(n)),
        icon('chevron', 'icon-chevron')
      ),
      h(
        'div',
        { class: 'excl-body' },
        chips,
        h(
          'label',
          { class: 'switch-label' },
          h('input', {
            type: 'checkbox', class: 'switch', role: 'switch', checked: p.mutual, fk: `mutual-${p.id}`,
            onchange: (ev) => { p.mutual = ev.target.checked; commit({ focus: `mutual-${p.id}` }); },
          }),
          h('span', null, T.excl.mutualLabel)
        ),
        h('p', { class: 'hint' }, p.mutual ? T.excl.mutualOn : T.excl.mutualOff)
      )
    );
    list.append(details);
  }
  return list;
}

function matrixView() {
  const head = h('tr', null, h('td'), state.people.map((q) => h('th', { scope: 'col' }, h('span', null, q.name))));
  const rows = state.people.map((p) =>
    h(
      'tr',
      null,
      h('th', { scope: 'row' }, p.name),
      state.people.map((q) => {
        if (p.id === q.id) return h('td', null, h('button', { class: 'cell', disabled: true, 'aria-label': `${p.name}: ${T.excl.matrixSelf}` }));
        if (M.arePartners(state, p.id, q.id)) return h('td', null, h('button', { class: 'cell pair', disabled: true, 'aria-label': `${p.name} → ${q.name}: ${T.excl.matrixCouple}` }, icon('ring')));
        const on = M.isExcluded(state, p.id, q.id);
        return h(
          'td',
          null,
          h('button', {
            class: 'cell', 'aria-pressed': String(on), fk: `cell-${p.id}-${q.id}`,
            'aria-label': T.excl.matrixCell(p.name, q.name),
            onclick: () => { M.setExclusion(state, p.id, q.id, !on); commit({ focus: `cell-${p.id}-${q.id}` }); },
          }, on ? icon('ban') : null)
        );
      })
    )
  );
  return h(
    'div',
    null,
    h('p', { class: 'hint' }, T.excl.matrixHelp),
    h('div', { class: 'matrix-wrap' }, h('table', { class: 'matrix' }, h('caption', { class: 'visually-hidden' }, T.excl.matrixTitle), h('thead', null, head), h('tbody', null, rows)))
  );
}

// ---------------------------------------------------------------------------
// step 4: draw
// ---------------------------------------------------------------------------

function viewDraw() {
  const f = M.feasibility(state);
  const couples = state.people.filter((p) => p.partner).length / 2;
  const facts = T.draw.facts(state.people.length, couples, state.exclusions.length);

  const btn = h('button', { type: 'button', class: 'draw-btn', disabled: !f.ok, fk: 'draw', onclick: doDraw }, T.btn.draw);
  return h(
    'section',
    { class: 'card', 'aria-labelledby': 'view-title' },
    h('h2', { class: 'view-title', id: 'view-title' }, T.draw.title),
    h('p', { class: 'lead' }, T.draw.intro),
    h(
      'div',
      { class: 'draw-stage' },
      h('p', { class: 'draw-facts' }, facts),
      btn,
      h('p', { class: 'hint' }, T.draw.secrecy)
    ),
    ui.drawError ? h('div', { class: 'notice', role: 'alert' }, icon('warn'), h('p', null, T.draw.failed)) : null,
    statusBar(f),
    h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => goStep(3) }, T.btn.back))
  );
}

function doDraw() {
  const f = M.feasibility(state);
  if (!f.ok || M.isLocked(state)) return;
  let result;
  try {
    result = M.makeDraw(state);
  } catch (err) {
    ui.drawError = true;
    if (!(err instanceof DrawError)) console.error(err);
    render();
    return;
  }
  ui.drawError = false;
  state.draw = result;
  state.sent = {};
  state.step = 4;
  ui.showResult = false;
  ui.shareOpen = null;
  ui.copied = null;
  ui.shortSyncedDrawId = result.id;
  ui.focusHeading = true;
  ui.storageOk = S.saveStored(M.toStored(state));
  const shortSync = syncShortLinks(state.draw.links);
  if (reducedMotion()) {
    render();
    shortSync.then((ok) => { if (ok && !isReveal() && state.draw) render(); });
    return;
  }
  Promise.all([drawAnimation(state.people.map((p) => p.name)), shortSync]).then(() => {
    render();
    window.scrollTo({ top: 0 });
  });
}

/** 1.5 s of name cards swirling into a sack, then a burst of sparks. */
function drawAnimation(names) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const sack = h('div', { class: 'sack-wrap' }, svgEl(sackSvg()));
  const pick = shuffle(names.slice(), (n) => Math.floor(Math.random() * n)).slice(0, 8);
  pick.forEach((nm, i) => {
    const card = h('div', { class: 'nc' }, nm);
    const a = (i / pick.length) * Math.PI * 2;
    card.style.cssText = [
      `--x0:${Math.cos(a) * 130}px`, `--y0:${Math.sin(a) * 90 - 20}px`,
      `--x1:${Math.cos(a + 2) * 90}px`, `--y1:${Math.sin(a + 2) * 60 - 40}px`,
      `--r0:${rnd(-30, 30)}deg`, `--dl:${(i * 0.05).toFixed(2)}s`,
    ].join(';');
    sack.append(card);
  });
  for (let i = 0; i < 16; i++) {
    const s = h('span', { class: 'spark' }, svgEl(sparkSvg()));
    const ang = (i / 16) * Math.PI * 2;
    const dist = rnd(80, 150);
    s.style.cssText = [`--sz:${rnd(12, 22)}px`, `--dx:${Math.cos(ang) * dist}px`, `--dy:${Math.sin(ang) * dist}px`, `--rot:${rnd(-180, 180)}deg`].join(';');
    sack.append(s);
  }
  const overlay = h('div', { class: 'draw-overlay', role: 'status', 'aria-label': T.draw.shuffleLabel }, sack, h('p', null, T.draw.animating));
  document.body.append(overlay);
  announce(T.draw.animating);
  return new Promise((resolve) =>
    setTimeout(() => {
      overlay.remove();
      resolve();
    }, 1600)
  );
}

// ---------------------------------------------------------------------------
// links view (after the draw)
// ---------------------------------------------------------------------------

function pageBase() {
  return L.baseUrl(location.href);
}

function viewLinks() {
  const d = state.draw;
  ensureShortLinks();
  const sentCount = state.people.filter((p) => state.sent[p.id]).length;

  const rows = h('ul', { class: 'link-list', 'aria-label': T.links.listLabel });
  for (const p of state.people) {
    const link = d.links.find((l) => l.pid === p.id);
    if (!link) continue;
    const url = link.code ? L.buildShortUrl(pageBase(), link.code) : L.buildUrl(pageBase(), link.token);
    const sent = !!state.sent[p.id];
    const copied = ui.copied === p.id;
    const li = h('li', { class: `link-row${sent ? ' is-sent' : ''}` });
    li.append(
      h(
        'div',
        { class: 'link-top' },
        h('span', { class: `avatar c${state.people.indexOf(p) % 3}`, 'aria-hidden': 'true' }, [...p.name][0] || '?'),
        h('span', { class: 'person-name' }, p.name)
      ),
      h(
        'div',
        { class: 'link-actions' },
        h('button', {
          type: 'button', class: 'btn btn-secondary btn-small', fk: `copy-${p.id}`,
          'aria-label': `${T.btn.copy}: ${p.name}`,
          onclick: () => copyLink(p, url),
        }, icon(copied ? 'check' : 'link'), copied ? T.btn.copied : T.btn.copy),
        h('button', {
          type: 'button', class: 'btn btn-secondary btn-small', fk: `share-${p.id}`,
          'aria-label': T.links.shareVia(p.name), 'aria-expanded': ui.shareOpen === p.id ? 'true' : null,
          onclick: () => shareLink(p),
        }, icon('share'), T.btn.share),
        h(
          'label',
          { class: 'sent-label' },
          h('input', {
            type: 'checkbox', checked: sent, fk: `sent-${p.id}`, 'aria-label': T.links.sentFor(p.name),
            onchange: (ev) => {
              if (ev.target.checked) state.sent[p.id] = true;
              else delete state.sent[p.id];
              commit({ focus: `sent-${p.id}` });
            },
          }),
          T.links.sent
        )
      )
    );
    if (ui.shareOpen === p.id) li.append(shareMenu(p, url));
    if (ui.copyFail === p.id) {
      li.append(
        h(
          'div',
          { class: 'copy-fallback' },
          h('p', { class: 'hint' }, T.links.copyFailed),
          h('input', { type: 'text', readonly: true, value: url, fk: `url-${p.id}`, onfocus: (ev) => ev.target.select(), 'aria-label': `${p.name}` })
        )
      );
    }
    rows.append(li);
  }

  const wishCount = state.people.filter((p) => p.wish).length;

  return h(
    'div',
    null,
    h(
      'section',
      { class: 'card', 'aria-labelledby': 'view-title' },
      h('h2', { class: 'view-title', id: 'view-title' }, T.links.title(d.id)),
      h('p', { class: 'lead' }, T.links.intro),
      h('p', { class: 'small' }, T.links.drawIdNote(d.id)),
      h('p', { class: 'small muted' }, icon('lock'), ' ', T.links.lockedNote),
      h(
        'div',
        { class: 'btn-row' },
        h(
          'button',
          { type: 'button', class: 'btn btn-secondary btn-small', fk: 'wishlists', onclick: openWishlistsDialog },
          icon('wish'),
          T.links.wishlistsBtn(wishCount, state.people.length)
        )
      )
    ),
    resultCard(),
    h(
      'section',
      { class: 'card', 'aria-label': T.links.listLabel },
      h('p', { class: 'counter', 'aria-live': 'polite' }, T.links.sentCount(sentCount, state.people.length)),
      rows,
      h(
        'div',
        { class: 'btn-row spread' },
        h('button', { type: 'button', class: 'btn btn-secondary', fk: 'new-draw', onclick: askNewDraw }, T.btn.newDraw),
        h('button', { type: 'button', class: 'btn btn-secondary', fk: 'save-file', onclick: () => openData() }, icon('download'), T.btn.saveFile)
      )
    )
  );
}

function resultCard() {
  if (!ui.showResult) {
    return h(
      'section',
      { class: 'result-card', 'aria-label': T.links.resultTitle },
      h(
        'div',
        { class: 'result-lock' },
        icon('star', 'icon-star'),
        h('h3', null, T.links.resultTitle),
        h('p', { class: 'small' }, T.links.resultLocked),
        h('button', { type: 'button', class: 'btn btn-primary btn-small', fk: 'show-result', onclick: () => { ui.showResult = true; commit({ focus: 'hide-result' }); } }, icon('eye'), T.btn.showResult)
      )
    );
  }
  const rows = M.resultTable(state);
  return h(
    'section',
    { class: 'result-card', 'aria-label': T.links.resultTitle },
    h(
      'div',
      { class: 'result-open-wrap', style: 'padding:14px' },
      h('h3', null, `${T.links.resultGives} · #${state.draw.id}`),
      h('ul', { class: 'result-table' }, rows.map((r) =>
        h(
          'li',
          null,
          h('span', { class: 'from' }, r.ad),
          h('span', { class: 'arrow', 'aria-label': T.links.resultDraws }, '→'),
          h('span', { class: 'to' }, r.kap),
          r.wish ? h('div', { class: 'result-wish' }, icon('wish'), h('span', null, r.wish)) : null
        ))),
      h('button', { type: 'button', class: 'btn btn-secondary btn-small', fk: 'hide-result', onclick: () => { ui.showResult = false; commit({ focus: 'show-result' }); } }, icon('eyeoff'), T.btn.hideResult)
    )
  );
}

async function copyLink(p, url) {
  const ok = await copyText(url);
  if (!ok) {
    ui.copyFail = p.id;
    commit({ focus: `url-${p.id}` });
    return;
  }
  ui.copyFail = null;
  ui.copied = p.id;
  announce(`${T.btn.copied} ${p.name}`);
  commit({ focus: `copy-${p.id}` });
  setTimeout(() => {
    if (ui.copied === p.id) {
      ui.copied = null;
      if (!isReveal() && state.draw) render();
    }
  }, 2000);
}

const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

function shareTexts(p, url) {
  const e = state.event;
  const text = T.links.shareText(p.name, e.name, state.draw.id, url);
  return {
    text,
    targets: shareTargets({
      text,
      url,
      subject: T.links.shareSubject(e.name),
      date: e.date,
      title: T.links.calendarTitle(M.normName(e.name)),
      viberTexts: [text, T.links.shareShort(p.name, url), url],
    }),
  };
}

function shareMenu(p, url) {
  const { text, targets } = shareTexts(p, url);
  const ext = { target: '_blank', rel: 'noopener noreferrer' };
  const link = (cls, href, ic, label, extra = {}) =>
    h('a', { class: 'btn btn-secondary btn-small', href, ...extra }, icon(ic), label);
  const items = [];
  if (navigator.share) {
    items.push(
      h('button', {
        type: 'button', class: 'btn btn-secondary btn-small',
        onclick: async () => {
          try { await navigator.share({ title: T.links.shareSubject(state.event.name), text }); } catch { /* cancelled */ }
        },
      }, icon('share'), T.links.system)
    );
  }
  items.push(
    link('', targets.whatsapp, 'chat', T.links.whatsapp, ext),
    targets.viber
      ? link('', targets.viber, 'chat', T.links.viber)
      : h('a', {
          class: 'btn btn-secondary btn-small', href: targets.viberOpen,
          onclick: async () => { if (await copyText(text)) toast(T.links.viberCopied, 7000); },
        }, icon('chat'), T.links.viber),
    isTouch()
      ? link('', targets.messenger, 'chat', T.links.messenger)
      : h('a', {
          class: 'btn btn-secondary btn-small', href: targets.messengerWeb, ...ext,
          onclick: async () => { if (await copyText(url)) toast(T.links.messengerDesktop, 5000); },
        }, icon('chat'), T.links.messenger),
    link('', targets.email, 'mail', T.links.email),
    targets.calendar ? link('', targets.calendar, 'calendar', T.links.calendar, ext) : null,
    h('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: () => copyLink(p, url) }, icon('copy'), T.links.copyShort)
  );
  const menu = h('div', { class: 'share-menu', role: 'group', 'aria-label': T.links.shareVia(p.name) }, items);
  if (!targets.calendar) menu.append(h('p', { class: 'hint', style: 'flex-basis:100%;margin:0' }, T.links.calendarNeedsDate));
  return menu;
}

function shareLink(p) {
  ui.shareOpen = ui.shareOpen === p.id ? null : p.id;
  commit({ focus: `share-${p.id}` });
}

function openWishlistsDialog() {
  const list = h('ul', { class: 'wishlist-list' });
  const fill = () => {
    list.replaceChildren(
      ...state.people.map((p, i) =>
        h(
          'li',
          { class: 'wishlist-item' },
          h(
            'div',
            { class: 'wishlist-head' },
            h('span', { class: `avatar c${i % 3}`, 'aria-hidden': 'true' }, [...p.name][0] || '?'),
            h('span', { class: 'person-name' }, p.name),
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-secondary btn-small',
                onclick: () => openWishDialog(p, { onSaved: fill }),
              },
              icon('edit'),
              p.wish ? T.people.wishEditBtn : T.people.wishAdd
            )
          ),
          p.wish
            ? h('p', { class: 'wishlist-text' }, p.wish)
            : h('p', { class: 'small muted wishlist-empty' }, T.people.wishEmpty)
        )
      )
    );
  };
  fill();
  const content = h('div', null, h('p', { class: 'small' }, T.links.wishlistsIntro), list);
  openDialog({
    title: T.links.wishlistsTitle,
    content,
    actions: [{ label: T.btn.close, kind: 'primary', value: 'ok' }],
    wide: true,
  });
}

async function askNewDraw() {
  const ok = await confirmDialog({
    title: T.links.newDrawTitle,
    text: `${T.links.newDrawText} ${T.links.newDrawEdit}`,
    confirmLabel: T.btn.confirmNewDraw,
    danger: true,
  });
  if (!ok) return;
  M.unlock(state);
  ui.showResult = false;
  ui.shareOpen = null;
  ui.copied = null;
  ui.shortSyncedDrawId = null;
  state.step = 4;
  ui.focusHeading = true;
  ui.animate = true;
  commit();
}

// ---------------------------------------------------------------------------
// dialogs: help, save / load
// ---------------------------------------------------------------------------

function openHelp() {
  const content = h(
    'div',
    null,
    T.help.sections.map((s) => h('div', { class: 'help-sec' }, h('h3', null, s.h), s.p.map((t) => h('p', null, t))))
  );
  openDialog({ title: T.help.title, content, actions: [{ label: T.btn.close, kind: 'primary', value: 'ok' }], wide: true });
}

function exportNow(withDraw) {
  const file = S.exportFileName();
  downloadText(file, S.exportJson(state, withDraw));
  toast(T.data.exported(file));
}

function openData() {
  const hasDraw = !!state.draw;
  let mode = hasDraw ? 'draw' : 'settings';
  const radio = (value, label, hint, disabled) =>
    h(
      'label',
      { class: `radio-card${disabled ? ' disabled' : ''}` },
      h('input', { type: 'radio', name: 'export-mode', value, checked: mode === value, disabled, onchange: () => { mode = value; } }),
      h('span', null, h('strong', null, label), h('br'), h('span', { class: 'small muted' }, hint))
    );

  const fileInput = h('input', {
    type: 'file', accept: '.json,application/json', class: 'visually-hidden', id: 'import-file', 'aria-label': T.btn.loadFile,
    onchange: (ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) importFile(f); },
  });
  const dropZone = h(
    'div',
    { class: 'drop-zone' },
    h('p', { class: 'small' }, T.data.importHint),
    h('button', { type: 'button', class: 'btn btn-secondary btn-small', onclick: () => fileInput.click() }, icon('upload'), T.btn.loadFile),
    fileInput
  );
  dropZone.addEventListener('dragover', (ev) => { ev.preventDefault(); dropZone.classList.add('over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('over'));

  let armed = false;
  let armTimer = null;
  const wipe = h('button', {
    type: 'button', class: 'btn btn-danger btn-small',
    onclick: () => {
      if (!armed) {
        armed = true;
        wipe.textContent = T.btn.deleteAllConfirm;
        armTimer = setTimeout(() => { armed = false; wipe.textContent = T.btn.deleteAll; }, 5000);
        return;
      }
      clearTimeout(armTimer);
      S.clearStored();
      state = M.createState();
      ui.limitText = '';
      ui.touched.clear();
      ui.tried = false;
      ui.openCards.clear();
      ui.showResult = false;
      document.querySelector('dialog[open]')?.close('');
      render();
      toast(T.data.deleteDone);
    },
  }, icon('trash'), T.btn.deleteAll);

  const keep = h('input', { type: 'checkbox', checked: true, id: 'keep-people' });
  const content = h(
    'div',
    null,
    h('p', { class: 'small muted' }, T.data.autosave),
    h(
      'div',
      { class: 'dialog-section' },
      h('h3', null, T.data.exportTitle),
      radio('settings', T.data.exportSettings, T.data.exportSettingsHint, false),
      radio('draw', T.data.exportDraw, hasDraw ? T.data.exportDrawHint : T.data.exportDrawDisabled, !hasDraw),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn btn-primary btn-small', onclick: () => exportNow(mode === 'draw') }, icon('download'), T.btn.saveFile))
    ),
    h('div', { class: 'dialog-section' }, h('h3', null, T.data.importTitle), dropZone),
    h(
      'div',
      { class: 'dialog-section' },
      h('h3', null, T.data.newEventTitle),
      h('p', { class: 'small' }, T.data.newEventText),
      h('label', { class: 'check-row' }, keep, h('span', null, T.data.newEventKeep)),
      h('div', { class: 'btn-row' }, h('button', {
        type: 'button', class: 'btn btn-secondary btn-small',
        onclick: async () => {
          const ok = await confirmDialog({ title: T.data.newEventTitle, text: T.data.newEventText, confirmLabel: T.data.newEventConfirm, danger: true });
          if (!ok) return;
          state = M.startNewEvent(state, keep.checked);
          ui.limitText = '';
          ui.touched.clear();
          ui.showResult = false;
          ui.shareOpen = null;
          ui.openCards.clear();
          document.querySelector('dialog[open]')?.close('');
          state.step = 1;
          ui.animate = true;
          commit();
        },
      }, T.btn.newEvent))
    ),
    h('div', { class: 'dialog-section' }, h('h3', null, T.data.deleteTitle), h('p', { class: 'small' }, T.data.deleteText), h('div', { class: 'btn-row' }, wipe))
  );
  openDialog({ title: T.data.title, content, actions: [{ label: T.btn.close, kind: 'secondary', value: 'ok' }], wide: true });
}

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

async function importFile(file) {
  let imported;
  try {
    if (file.size > MAX_IMPORT_BYTES) throw new S.ImportError('invalid', 'size');
    const text = await file.text();
    imported = S.importJson(text);
  } catch (err) {
    const code = err instanceof S.ImportError ? err.code : 'read';
    await alertDialog({ title: T.data.importConfirmTitle, text: `${T.data.importErr[code] || T.data.importErr.invalid} ${T.data.importErrKept}` });
    return;
  }
  const ok = await confirmDialog({
    title: T.data.importConfirmTitle,
    text: T.data.importConfirmText(imported.people.length, !!imported.draw),
    confirmLabel: T.btn.confirmLoad,
    danger: true,
  });
  if (!ok) return;
  document.querySelector('dialog[open]')?.close('');
  state = imported;
  state.step = state.draw ? 4 : 1;
  ui.limitText = state.event.limit ? String(state.event.limit) : '';
  ui.touched.clear();
  ui.tried = false;
  ui.showResult = false;
  ui.shareOpen = null;
  ui.openCards.clear();
  ui.shortSyncedDrawId = null;
  ui.editing = null;
  ui.animate = true;
  if (isReveal()) history.replaceState(null, '', pageBase());
  commit();
  toast(T.data.importDone);
}

function onDragOver(ev) {
  if (isReveal()) return;
  if (ev.dataTransfer && [...ev.dataTransfer.types].includes('Files')) ev.preventDefault();
}

function onDrop(ev) {
  if (isReveal()) return;
  const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
  if (!file) return;
  ev.preventDefault();
  document.querySelector('.drop-zone')?.classList.remove('over');
  importFile(file);
}

// ---------------------------------------------------------------------------
// reveal view (participant)
// ---------------------------------------------------------------------------

function revealError() {
  document.title = T.appTitle;
  root.replaceChildren(
    garland(),
    h(
      'main',
      { id: 'main', class: 'page' },
      h(
        'section',
        { class: 'card error-page', role: 'alert' },
        icon('gift', 'icon-gift'),
        h('h1', { class: 'view-title' }, T.reveal.errorTitle),
        h('p', null, T.reveal.error),
        h('p', { class: 'hint' }, T.reveal.errorHint)
      )
    ),
    h('footer', { class: 'site-footer' }, snowSwitch(prefs.snow !== false, onSnow))
  );
}

function onSnow(on) {
  prefs.snow = on;
  S.savePrefs(prefs);
  setSnow(on);
}

let revealReqId = 0;

function revealLoading() {
  document.title = T.appTitle;
  root.replaceChildren(
    h(
      'div',
      { class: 'reveal-page' },
      garland(),
      h('main', { id: 'main', class: 'reveal-main' }, h('p', { class: 'reveal-hint' }, T.loading)),
      h('footer', { class: 'site-footer' }, snowSwitch(prefs.snow !== false, onSnow))
    )
  );
}

async function renderReveal() {
  const reqId = ++revealReqId;
  const shortCode = L.shortCodeFromHash(location.hash);
  let data;
  if (shortCode) {
    revealLoading();
    try {
      const res = await fetch(`api/s/${shortCode}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('not_found');
      const body = await res.json();
      if (reqId !== revealReqId) return;
      data = L.decodeToken(body.token);
    } catch {
      if (reqId === revealReqId) revealError();
      return;
    }
  } else {
    try {
      data = L.decodeToken(L.tokenFromHash(location.hash));
    } catch {
      revealError();
      return;
    }
  }
  renderRevealData(data);
}

function renderRevealData(data) {
  document.title = T.appTitle;
  const reduced = reducedMotion();

  const giftBtn = h('button', { type: 'button', class: 'gift-btn', 'aria-label': T.reveal.giftButton, onclick: open }, svgEl(giftSvg()));
  const card = h('section', { class: 'card reveal-card', 'aria-live': 'polite' });
  card.inert = true;
  const stage = h('div', { class: 'stage' }, card, giftBtn);
  const hideBtn = h('button', { type: 'button', class: 'btn btn-secondary on-dark', onclick: close, hidden: true }, icon('eyeoff'), T.reveal.hide);
  const actions = h('div', { class: 'reveal-actions' }, hideBtn);
  const hint = h('p', { class: 'reveal-hint' }, T.reveal.tapToOpen);

  function fillCard() {
    const nameClass = data.kap.length > 22 ? 'xlong' : data.kap.length > 14 ? 'long' : '';
    const facts = [];
    if (data.k) facts.push([T.reveal.limitLabel, T.reveal.limit(data.k, data.p || 'Ft')]);
    if (data.d) facts.push([T.reveal.dateLabel, formatDate(data.d)]);
    if (data.m) facts.push([T.reveal.noteLabel, data.m]);
    card.replaceChildren(
      h('p', { class: 'you' }, T.reveal.youDrew),
      h('p', { class: `drawn-name ${nameClass}` }, data.kap),
      data.w
        ? h(
            'div',
            { class: 'wish-box' },
            h('p', { class: 'wish-title' }, icon('wish'), T.reveal.wishLabel),
            h('p', { class: 'wish-body' }, data.w)
          )
        : '',
      facts.length ? h('ul', { class: 'facts' }, facts.map(([k, v]) => h('li', null, h('span', { class: 'k' }, k), h('span', { class: 'v' }, v)))) : '',
      h('p', { class: 'card-id' }, h('span', { class: 'id-badge' }, T.reveal.drawId(data.id)), ' ', data.e)
    );
  }

  function open() {
    if (stage.classList.contains('open')) return;
    fillCard();
    card.inert = false;
    giftBtn.disabled = true;
    giftBtn.setAttribute('aria-hidden', 'true');
    stage.style.setProperty('--stage-open', `${card.offsetHeight + 82 + 16}px`);
    stage.classList.add('open');
    hint.hidden = true;
    hideBtn.hidden = false;
    announce(T.reveal.announce(data.kap));
    if (!reduced) confetti(stage);
    hideBtn.focus({ preventScroll: true });
  }

  function close() {
    stage.classList.remove('open');
    card.inert = true;
    giftBtn.disabled = false;
    giftBtn.removeAttribute('aria-hidden');
    hint.hidden = false;
    hideBtn.hidden = true;
    announce(T.reveal.hiddenAgain);
    setTimeout(() => {
      if (!stage.classList.contains('open')) card.replaceChildren(); // drop the name from the page again
    }, 700);
    giftBtn.focus({ preventScroll: true });
  }

  const main = h(
    'main',
    { id: 'main', class: 'reveal-main' },
    h('h1', null, T.reveal.hello(data.ad)),
    h('p', { class: 'reveal-event' }, data.e),
    stage,
    hint,
    actions,
    data.a ? h('p', { class: 'reveal-contact' }, T.reveal.contact, ' ', h('strong', null, data.a)) : null
  );
  root.replaceChildren(
    h('div', { class: 'reveal-page' }, garland(), main, h('footer', { class: 'site-footer' }, snowSwitch(prefs.snow !== false, onSnow)))
  );
}

function confetti(stage) {
  const colors = ['#F2C94C', '#D4A017', '#FFFFFF', '#F2C94C'];
  for (let i = 0; i < 28; i++) {
    const a = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 170;
    const el = h('span', { class: 'confetti' }, svgEl(sparkSvg()));
    el.style.cssText = [
      `--sz:${(10 + Math.random() * 14).toFixed(0)}px`,
      `--dx:${(Math.cos(a) * dist).toFixed(0)}px`,
      `--dy:${(Math.sin(a) * dist - 90).toFixed(0)}px`,
      `--rot:${(Math.random() * 540 - 270).toFixed(0)}deg`,
      `--dl:${(0.6 + Math.random() * 0.5).toFixed(2)}s`,
      `--c:${colors[i % colors.length]}`,
    ].join(';');
    stage.append(el);
    setTimeout(() => el.remove(), 3400);
  }
}

// ---------------------------------------------------------------------------

init();
