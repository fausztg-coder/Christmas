// Small DOM helpers shared by the views: element builder, dialogs, toast,
// live announcements, snow and the garland. No application state in here.

import { icon } from './art.js';
import { T } from './texts.js';

/** Hyperscript: h('button', { class: 'btn', onclick }, 'text', child). Text is never parsed as HTML. */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [key, val] of Object.entries(props || {})) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'class') el.className = val;
    else if (key.startsWith('on') && typeof val === 'function') el.addEventListener(key.slice(2), val);
    else if (key === 'value' || key === 'checked' || key === 'selected') el[key] = val;
    else if (key === 'fk') el.dataset.fk = val;
    else el.setAttribute(key, val === true ? '' : String(val));
  }
  append(el, kids);
  return el;
}

export function append(el, kids) {
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let seq = 0;
export const uid = (prefix = 'id') => `${prefix}-${++seq}`;

// ---------- announcements ----------

export function announce(message) {
  const live = document.getElementById('live');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => {
    live.textContent = message;
  }, 30);
}

let toastTimer = null;
export function toast(message, ms = 3200) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), ms);
}

// ---------- focus helpers ----------

/** Focus the element with this data-fk key (see h()). */
export function focusKey(key, root = document) {
  if (!key) return false;
  const el = root.querySelector(`[data-fk="${CSS.escape(key)}"]`);
  if (el) el.focus();
  return !!el;
}

// ---------- dialogs ----------

/**
 * Open a modal <dialog>.
 * actions: [{ label, kind: 'primary'|'secondary'|'danger', value, keepOpen, onClick }]
 * Resolves with the value of the clicked action ('' when dismissed).
 */
export function openDialog({ title, content, actions = [], wide = false }) {
  const opener = document.activeElement;
  const openerKey = opener && opener.dataset ? opener.dataset.fk : null;
  const titleId = uid('dlg');
  const dlg = h('dialog', { 'aria-labelledby': titleId });
  const bar = h('div', { class: 'btn-row spread' });
  const dialogApi = { el: dlg, close: (v = '') => dlg.close(v) };

  for (const a of actions) {
    const cls = `btn ${a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : 'btn-secondary'}`;
    bar.append(
      h(
        'button',
        {
          type: 'button',
          class: cls,
          fk: a.fk,
          onclick: async () => {
            if (a.onClick) {
              const r = await a.onClick(dialogApi);
              if (r === false) return;
            }
            if (!a.keepOpen) dlg.close(a.value ?? '');
          },
        },
        a.label
      )
    );
  }
  dlg.append(h('h2', { id: titleId }, title), content, actions.length ? bar : null);
  if (wide) dlg.style.width = 'min(94vw, 640px)';
  document.body.append(dlg);

  return new Promise((resolve) => {
    dlg.addEventListener('close', () => {
      const value = dlg.returnValue;
      dlg.remove();
      if (opener && opener.isConnected) opener.focus();
      else if (openerKey) focusKey(openerKey);
      resolve(value);
    });
    dlg.showModal();
  });
}

/** Convenience: confirmation dialog resolving to true / false. */
export async function confirmDialog({ title, text, confirmLabel, danger = false, extra = null }) {
  const body = h('div', null, h('p', null, text), extra);
  const v = await openDialog({
    title,
    content: body,
    actions: [
      { label: T.btn.cancel, kind: 'secondary', value: 'no' },
      { label: confirmLabel, kind: danger ? 'danger' : 'primary', value: 'yes' },
    ],
  });
  return v === 'yes';
}

export function alertDialog({ title, text }) {
  return openDialog({
    title,
    content: h('p', null, text),
    actions: [{ label: T.btn.ok, kind: 'primary', value: 'ok' }],
  });
}

// ---------- clipboard & files ----------

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  const ta = h('textarea', { 'aria-hidden': 'true', readonly: true, tabindex: '-1' });
  ta.value = text;
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.append(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export function downloadText(filename, text, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- decoration ----------

/** Fir garland with glowing bulbs (decorative). */
export function garland() {
  const bulbs = [];
  for (let i = 0; i < 9; i++) bulbs.push(h('span', { class: `bulb ${i % 2 ? 'red' : 'gold'}` }));
  return h('div', { class: 'garland', 'aria-hidden': 'true' }, bulbs);
}

let snowEl = null;
/** Show or hide the falling snow. Never shown with reduced motion. */
export function setSnow(on) {
  if (snowEl) {
    snowEl.remove();
    snowEl = null;
  }
  if (!on || reducedMotion()) return;
  snowEl = h('div', { class: 'snow', 'aria-hidden': 'true' });
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 40; i++) {
    const flake = h('div', { class: 'flake' }, h('i'));
    flake.style.cssText = [
      `--x:${rnd(0, 100).toFixed(1)}%`,
      `--s:${rnd(3, 8).toFixed(1)}px`,
      `--d:${rnd(11, 22).toFixed(1)}s`,
      `--dl:${(-rnd(0, 22)).toFixed(1)}s`,
      `--sw:${rnd(2.5, 5).toFixed(1)}s`,
      `--o:${rnd(0.55, 0.95).toFixed(2)}`,
    ].join(';');
    snowEl.append(flake);
  }
  document.body.prepend(snowEl);
}

/** The switch used for "Hóesés" in the footers. */
export function snowSwitch(checked, onChange) {
  const reduced = reducedMotion();
  const input = h('input', {
    type: 'checkbox',
    class: 'switch',
    role: 'switch',
    checked: checked && !reduced,
    disabled: reduced,
    fk: 'snow',
    onchange: (e) => onChange(e.target.checked),
  });
  return h(
    'label',
    { class: 'switch-label', title: reduced ? T.notice.reducedMotion : null },
    input,
    h('span', null, T.btn.snow)
  );
}

export { icon };
