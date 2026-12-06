// Share targets for a personal link. Pure: only builds URLs (no DOM, no network).

const enc = encodeURIComponent;

/** "2026-12-24" -> "20261224" */
const compact = (iso) => iso.replace(/-/g, '');

/** Next calendar day of an ISO date (all-day events end exclusively). */
export function nextDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  const p = (n) => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`;
}

/**
 * input: { text, url, subject, date?, title?, details? }
 * Returns { whatsapp, viber, messenger, email, calendar } (calendar only when a date is set).
 */
export function shareTargets({ text, url, subject, date, title, details }) {
  const targets = {
    whatsapp: `https://wa.me/?text=${enc(text)}`,
    viber: `viber://forward?text=${enc(text)}`,
    // App deep link: opens Messenger on phones. Desktop has no prefilled web share without an app id.
    messenger: `fb-messenger://share/?link=${enc(url)}`,
    messengerWeb: 'https://www.messenger.com/',
    email: `mailto:?subject=${enc(subject)}&body=${enc(text)}`,
    calendar: null,
  };
  if (date) {
    targets.calendar =
      'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      `&text=${enc(title)}&dates=${compact(date)}/${compact(nextDay(date))}&details=${enc(details ?? text)}`;
  }
  return targets;
}
