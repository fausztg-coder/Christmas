import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareTargets, nextDay } from '../js/share.js';

const base = { text: 'Szia, Dani! Link: https://x.io/#h=abc_-1', url: 'https://x.io/#h=abc_-1', subject: 'Ajándékhúzás: Karácsony' };

test('all targets are built and encoded', () => {
  const t = shareTargets({ ...base, date: '2026-12-24', title: 'Ajándékátadás: Családi' });
  assert.match(t.whatsapp, /^https:\/\/wa\.me\/\?text=Szia%2C%20Dani/);
  assert.match(t.viber, /^viber:\/\/forward\?text=/);
  assert.equal(t.messenger, `fb-messenger://share/?link=${encodeURIComponent(base.url)}`);
  assert.match(t.email, /^mailto:\?subject=Aj%C3%A1nd%C3%A9kh%C3%BAz%C3%A1s/);
  const c = new URL(t.calendar);
  assert.equal(c.host, 'calendar.google.com');
  assert.equal(c.searchParams.get('action'), 'TEMPLATE');
  assert.equal(c.searchParams.get('dates'), '20261224/20261225');
  assert.equal(c.searchParams.get('text'), 'Ajándékátadás: Családi');
  assert.equal(c.searchParams.get('details'), base.text);
});

test('no date means no calendar entry; end of month/year rolls over', () => {
  assert.equal(shareTargets(base).calendar, null);
  assert.equal(nextDay('2026-12-31'), '2027-01-01');
  assert.equal(nextDay('2028-02-28'), '2028-02-29');
});

test('the link is the last thing in the message, alone on its line, nothing after it', async () => {
  const { T } = await import('../js/texts.js');
  const { encodeToken } = await import('../js/link.js');
  const url = 'https://karacsony2026.fausztg.eu/#h=' + encodeToken({ v: 1, id: 'K7F3', ad: 'Dani', kap: 'Bogi', e: 'Karácsony' });
  const text = T.links.shareText('Dani', 'Karácsony', 'K7F3', url);
  assert.ok(text.endsWith(`\n\n${url}`));
  assert.equal(text.includes('#K7F3'), false);
  const t = shareTargets({ text, url, subject: 's', date: '2026-12-24', title: 't' });
  for (const k of ['whatsapp', 'viber', 'email', 'calendar']) {
    const q = new URL(t[k]);
    const body = (k === 'calendar' ? q.searchParams.get('details') : q.searchParams.get('text') ?? q.searchParams.get('body'));
    assert.ok(body.endsWith(url), k);
  }
});
