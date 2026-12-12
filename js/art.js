// Hand-made inline SVG graphics (icons, gift box, sack, bauble). Static strings only,
// no user data ever goes through here. Colours come from CSS (currentColor / classes).

const stroke =
  'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  // decorative set (single line)
  gift: `<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13"/><path d="M12 7c-1.5-3.5-5-4-5.5-2.2S9 7 12 7zm0 0c1.5-3.5 5-4 5.5-2.2S15 7 12 7z"/>`,
  ring: `<circle cx="9.5" cy="14" r="5"/><circle cx="14.5" cy="14" r="5"/><path d="M12 5.2l-1.3 1.6L12 8.4l1.3-1.6z"/>`,
  ban: `<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>`,
  link: `<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>`,
  star: `<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>`,
  flake: `<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M9.5 4.8L12 6.8l2.5-2M9.5 19.2L12 17.2l2.5 2"/>`,
  // interface icons
  edit: `<path d="M4 20l4.2-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M13.5 7.5l3 3"/>`,
  trash: `<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v5M13.5 11v5"/>`,
  up: `<path d="M6 14l6-6 6 6"/>`,
  down: `<path d="M6 10l6 6 6-6"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  close: `<path d="M6 6l12 12M18 6L6 18"/>`,
  chevron: `<path d="M9 6l6 6-6 6"/>`,
  lock: `<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`,
  share: `<circle cx="6.5" cy="12" r="2.3"/><circle cx="17.5" cy="6" r="2.3"/><circle cx="17.5" cy="18" r="2.3"/><path d="M8.5 11l7-4M8.5 13l7 4"/>`,
  copy: `<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>`,
  eye: `<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>`,
  eyeoff: `<path d="M3 3l18 18M10.6 5.7A9.5 9.5 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3.1 3.8M6.5 7.4A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 3.5-.7"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`,
  warn: `<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.3v.2"/>`,
  info: `<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.7v.2"/>`,
  download: `<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>`,
  upload: `<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>`,
  mail: `<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>`,
  chat: `<path d="M5 18.5l1-3.3A7.5 7.5 0 1 1 9 18z"/>`,
  calendar: `<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><path d="M12 13l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2L8.8 15.3 11 15z"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  help: `<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.9M12 16.8v.2"/>`,
  grid: `<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>`,
  list: `<path d="M8 6.5h12M8 12h12M8 17.5h12M4.2 6.5h.2M4.2 12h.2M4.2 17.5h.2"/>`,
  wish: `<path d="M12 20.5S4.5 15.6 4.5 9.8A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8c0 5.8-7.5 10.7-7.5 10.7z"/>`,
};

/** Inline SVG markup for a named icon (24x24, stroke = currentColor). */
export function iconSvg(name) {
  const body = ICONS[name];
  if (!body) throw new Error(`unknown icon: ${name}`);
  return `<svg viewBox="0 0 24 24" ${stroke} aria-hidden="true" focusable="false">${body}</svg>`;
}

/** Closed gift box with a gold bow. Parts have classes so CSS can animate them. */
export function giftSvg() {
  return `<svg class="gift-svg" viewBox="0 0 240 250" aria-hidden="true" focusable="false">
  <ellipse cx="120" cy="242" rx="92" ry="7" fill="#000" opacity=".22"/>
  <g class="gift-body">
    <rect x="30" y="118" width="180" height="120" rx="6" fill="#C62828"/>
    <rect x="30" y="118" width="180" height="12" fill="#6E1414"/>
    <rect x="30" y="226" width="180" height="12" rx="4" fill="#8E1B1B"/>
    <rect x="104" y="118" width="32" height="120" fill="#D4A017"/>
    <rect x="104" y="118" width="32" height="12" fill="#A87C0B"/>
    <path d="M130 130h6v108h-6z" fill="#F2C94C" opacity=".55"/>
  </g>
  <g class="gift-lid">
    <rect x="18" y="86" width="204" height="40" rx="7" fill="#D23A3A"/>
    <rect x="18" y="116" width="204" height="10" rx="3" fill="#8E1B1B"/>
    <rect x="104" y="86" width="32" height="40" fill="#F2C94C"/>
    <rect x="104" y="116" width="32" height="10" fill="#D4A017"/>
    <path d="M26 92h188" stroke="#fff" stroke-opacity=".28" stroke-width="3" stroke-linecap="round"/>
    <g class="gift-bow">
      <path class="bow-left" d="M120 84C98 58 62 60 66 82c3 16 34 12 54 2z" fill="#D4A017" stroke="#A87C0B" stroke-width="2"/>
      <path class="bow-right" d="M120 84c22-26 58-24 54-2-3 16-34 12-54 2z" fill="#D4A017" stroke="#A87C0B" stroke-width="2"/>
      <path class="bow-left" d="M92 71c-9 3-14 8-12 12" fill="none" stroke="#F2C94C" stroke-width="3" stroke-linecap="round"/>
      <path class="bow-right" d="M148 71c9 3 14 8 12 12" fill="none" stroke="#F2C94C" stroke-width="3" stroke-linecap="round"/>
      <path class="bow-tail" d="M114 88l-16 30 12-4 6 10zM126 88l16 30-12-4-6 10z" fill="#F2C94C" stroke="#A87C0B" stroke-width="1.6" stroke-linejoin="round"/>
      <ellipse class="bow-knot" cx="120" cy="84" rx="12" ry="10" fill="#F2C94C" stroke="#A87C0B" stroke-width="2"/>
    </g>
  </g>
</svg>`;
}

/** Sack used by the draw animation. */
export function sackSvg() {
  return `<svg class="sack-svg" viewBox="0 0 200 210" aria-hidden="true" focusable="false">
  <ellipse cx="100" cy="200" rx="70" ry="7" fill="#000" opacity=".25"/>
  <path d="M60 52c-6-8-4-18 6-20l68 0c10 2 12 12 6 20 26 22 42 56 38 100-3 28-26 44-78 44s-75-16-78-44C18 108 34 74 60 52z" fill="#C62828" stroke="#8E1B1B" stroke-width="3"/>
  <path d="M52 84c-14 22-16 52-8 72M148 84c14 22 16 52 8 72" stroke="#fff" stroke-opacity=".18" stroke-width="5" fill="none" stroke-linecap="round"/>
  <path d="M58 54c18 8 66 8 84 0" stroke="#D4A017" stroke-width="9" fill="none" stroke-linecap="round"/>
  <path d="M100 58l-22 26 16-6zM100 58l22 26-16-6z" fill="#F2C94C" stroke="#A87C0B" stroke-width="2" stroke-linejoin="round"/>
  <path d="M82 28c4-14 12-20 18-20s14 6 18 20" fill="none" stroke="#8E1B1B" stroke-width="3"/>
  <path d="M100 118l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z" fill="#F2C94C" stroke="#A87C0B" stroke-width="2" stroke-linejoin="round"/>
</svg>`;
}

/** Christmas bauble for the stepper. */
export function baubleSvg() {
  return `<svg viewBox="0 0 40 52" aria-hidden="true" focusable="false">
  <path class="b-string" d="M20 0v10" stroke="#D4A017" stroke-width="2" fill="none"/>
  <rect class="b-cap" x="14.5" y="8" width="11" height="7" rx="2" fill="#D4A017"/>
  <circle class="b-ball" cx="20" cy="31" r="16" />
  <path class="b-shine" d="M11 26a10 10 0 0 1 7-8" stroke="#fff" stroke-opacity=".6" stroke-width="2.4" fill="none" stroke-linecap="round"/>
</svg>`;
}

/** Small five-point star used for confetti / sparkles. */
export function sparkSvg() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 1.5l3 7.5 8 .7-6.1 5.3 1.9 7.9L12 18.5l-6.8 4.4 1.9-7.9L1 9.7 9 9z" fill="currentColor"/></svg>`;
}

/** Wrap markup into a DOM element (static markup only). */
export function svgEl(markup, className = '') {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  const el = t.content.firstElementChild;
  if (className) el.classList.add(...className.split(' '));
  return el;
}

/** An icon inside a span.icon wrapper. */
export function icon(name, className = '') {
  const span = document.createElement('span');
  span.className = `icon icon-${name}${className ? ` ${className}` : ''}`;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = iconSvg(name);
  return span;
}
