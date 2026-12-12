// All user-facing strings live here (Hungarian) so a translation only needs this file.
// Functions are used where a sentence needs values; names are always placed at the end
// of a sentence or used unchanged, so no Hungarian suffixes are needed.

const nbsp = ' ';

/** 10000 -> "10 000" (non-breaking space as thousands separator). */
export const formatNumber = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, nbsp);

export const T = {
  appTitle: 'Karácsonyi ajándékhúzó',
  skip: 'Ugrás a tartalomra',
  loading: 'Betöltés…',
  noScript: 'Az ajándékhúzó működéséhez JavaScript szükséges.',

  steps: ['Alapok', 'Résztvevők', 'Kizárások', 'Húzás'],
  stepperLabel: 'Lépések',
  stepDone: 'kész',
  stepCurrent: 'aktuális lépés',
  stepLocked: 'zárolva, új húzás után szerkeszthető',
  stepBlocked: 'előbb töltsd ki az előző lépést',

  btn: {
    next: 'Tovább',
    back: 'Vissza',
    add: 'Hozzáadás',
    save: 'Mentés',
    cancel: 'Mégse',
    close: 'Bezárás',
    ok: 'Rendben',
    edit: 'Átnevezés',
    remove: 'Törlés',
    up: 'Feljebb',
    down: 'Lejjebb',
    bulk: 'Több név egyszerre',
    bulkAdd: 'Nevek felvétele',
    draw: 'Húzás!',
    newDraw: 'Új húzás',
    copy: 'Link másolása',
    copied: 'Másolva ✓',
    share: 'Megosztás',
    showResult: 'Eredmény megmutatása',
    hideResult: 'Elrejtés',
    saveFile: 'Mentés fájlba',
    loadFile: 'Betöltés fájlból',
    newEvent: 'Új esemény kezdése',
    deleteAll: 'Minden törlése',
    deleteAllConfirm: 'Biztosan? Kattints még egyszer',
    confirmLoad: 'Betöltés és felülírás',
    confirmNewDraw: 'Új húzás indítása',
    hide: 'Elrejtés',
    matrixOn: 'Mátrix nézet',
    help: 'Súgó',
    list: 'Lista',
    data: 'Mentés / Betöltés',
    snow: 'Hóesés',
    wishlists: 'Kívánságlisták',
    wishEdit: 'Kívánságlista',
  },

  // ----- step 1: basics -----
  basics: {
    title: 'Alapok',
    intro: 'Add meg az esemény adatait. Csak a szuperadmin neve és az esemény neve kötelező.',
    eventName: 'Az esemény neve',
    limit: 'Ajándék-keret (nem kötelező)',
    limitHint: 'Egész szám, pl. 10000.',
    currency: 'Pénznem',
    date: 'Átadás dátuma (nem kötelező)',
    note: 'Megjegyzés az átadáshoz (nem kötelező)',
    noteHint: 'Pl. helyszín vagy időpont. Legfeljebb 80 karakter.',
    admin: 'Szuperadmin neve',
    adminHint:
      'Ő végzi a húzást ezen az eszközön, de maga nem vesz részt benne. Ha valaki elveszti a linkjét, hozzá fordulhat.',
    err: {
      name: 'Adj nevet az eseménynek (legfeljebb 60 karakter).',
      limit: 'Az ajándék-keret pozitív egész szám legyen, vagy hagyd üresen.',
      date: 'Ez a dátum nem érvényes.',
      note: 'A megjegyzés legfeljebb 80 karakter lehet.',
      adminEmpty: 'Add meg a szuperadmin nevét.',
      adminLong: 'A név legfeljebb 30 karakter lehet.',
      adminIsPerson: 'A szuperadmin nem lehet résztvevő.',
    },
  },

  // ----- step 2: participants -----
  people: {
    title: 'Résztvevők',
    intro: 'Vedd fel a húzásban részt vevőket (3–30 fő). A szuperadmint ne add hozzá.',
    nameLabel: 'Új résztvevő neve',
    namePlaceholder: 'Pl. Dani',
    empty: 'Még nincs senki a listán.',
    counter: (n) => `${n} / 30 fő`,
    needMore: (n) => `Még ${n} résztvevő kell a húzáshoz.`,
    full: 'Elérted a 30 fős maximumot. Törölj valakit, ha újat szeretnél felvenni.',
    listLabel: 'Résztvevők listája',
    partnerLabel: 'Pár',
    partnerNone: 'Nincs pár',
    partnerHint:
      'A házastársak vagy élettársak automatikusan nem húzhatják egymást. A pár tagjai egymás alatt jelennek meg.',
    coupleOf: (name) => `Párja: ${name}`,
    renameLabel: 'Új név',
    wishLabel: 'Kívánságlista (nem kötelező)',
    wishPlaceholder: 'Pl. társasjáték, meleg sál, könyv… (legfeljebb 200 karakter)',
    wishCount: (len, max) => `${len} / ${max} karakter`,
    wishDialogTitle: (name) => `${name} kívánságlistája`,
    wishEmpty: 'Nincs megadva',
    wishAdd: 'Hozzáadás',
    wishEditBtn: 'Szerkesztés',
    wishSaved: 'Kívánságlista elmentve.',
    err: {
      empty: 'Írj be egy nevet.',
      long: 'A név legfeljebb 30 karakter lehet.',
      duplicate: 'Ez a név már szerepel.',
      admin: 'A szuperadmin nem lehet résztvevő.',
      full: 'Elérted a 30 fős maximumot.',
      wishLong: 'A kívánságlista legfeljebb 200 karakter lehet.',
    },
    added: (n) => `${n} név felvéve.`,
    removed: (name) => `Törölve: ${name}`,
    moved: (name) => `Áthelyezve: ${name}`,
    bulkTitle: 'Több név egyszerre',
    bulkIntro: 'Írj vagy illessz be soronként egy nevet.',
    bulkLabel: 'Nevek (soronként egy)',
    bulkResult: (r) => {
      const parts = [`${r.added} név felvéve`];
      if (r.duplicate) parts.push(`${r.duplicate} már szerepelt`);
      if (r.admin) parts.push(`${r.admin} a szuperadmin neve`);
      if (r.invalid) parts.push(`${r.invalid} érvénytelen volt`);
      if (r.full) parts.push(`${r.full} nem fért be a 30 fős keretbe`);
      return parts.join(', ') + '.';
    },
  },

  // ----- step 3: exclusions -----
  excl: {
    title: 'Kizárások',
    intro:
      'Jelöld meg személyenként, kit nem húzhat. Önmagát senki sem húzhatja, a párok pedig automatikusan nem húzhatják egymást.',
    count: (n) => (n === 0 ? 'nincs kizárás' : `${n} kizárás`),
    cardHint: 'Koppints a névre a kizáráshoz. A piros chip azt jelenti, hogy nem húzhatja.',
    chipExcluded: 'kizárva',
    chipAllowed: 'húzhatja',
    chipCouple: 'pár, mindig kizárva',
    mutualOn: 'Kétirányú: egymást nem húzhatják',
    mutualOff: 'Egyirányú: csak ő nem húzhatja a megjelölteket, ők viszont igen',
    mutualLabel: 'Kétirányú kizárás',
    matrixTitle: 'Kizárások mátrixa',
    matrixHelp: 'Sor: aki húz. Oszlop: akit húz. A cellára kattintva a kizárás be- vagy kikapcsolható.',
    matrixCell: (from, to) => `Kizárás: ${from} → ${to}`,
    matrixSelf: 'önmagát nem húzhatja',
    matrixCouple: 'pár, mindig kizárva',
    ok: 'A húzás lehetséges',
    summary: 'Kizárások összesítése',
  },

  // ----- feasibility messages (F-17) -----
  feas: {
    'too-few': (n) => `Legalább 3 résztvevő kell a húzáshoz (jelenleg: ${n}).`,
    'no-target': (names) =>
      names.length === 1
        ? `${names[0]} senkit nem húzhat. Oldj fel legalább egy kizárást.`
        : `Ők senkit nem húzhatnak: ${names.join(', ')}. Oldj fel legalább egy kizárást.`,
    'no-source': (names) =>
      names.length === 1
        ? `Ezt a résztvevőt senki nem húzhatja: ${names[0]}.`
        : `Ezeket a résztvevőket senki nem húzhatja: ${names.join(', ')}.`,
    'no-matching': (names) =>
      `A kizárások miatt nincs érvényes húzás. Túl sok a kizárás ezeknél: ${names.join(', ')}.`,
  },

  // ----- step 4: draw -----
  draw: {
    title: 'Húzás',
    intro: 'Minden rendben? A gomb megnyomása után a rendszer véletlenszerűen kiosztja az ajándékozottakat.',
    secrecy: 'A húzottak sehol nem látszanak, csak a személyes linkekben.',
    facts: (people, couples, exclusions) =>
      `${people} résztvevő · ${couples} pár · ${exclusions} egyéni kizárás`,
    animating: 'Húzás folyamatban…',
    failed: 'A húzás nem sikerült. Próbáld újra, vagy oldj fel néhány kizárást.',
    back: 'Vissza a kizárásokhoz',
    shuffleLabel: 'Névkártyák keverése',
  },

  // ----- links -----
  links: {
    title: (id) => `Kész! Húzás #${id}`,
    intro:
      'Küldd el mindenkinek a saját linkjét. A húzottak sehol nem látszanak, csak a linkre koppintva derülnek ki.',
    listLabel: 'Személyes linkek',
    sent: 'elküldve',
    sentFor: (name) => `${name}: elküldve`,
    sentCount: (n, total) => `${n} / ${total} link elküldve`,
    copyFailed: 'A másolás nem sikerült. Jelöld ki és másold ki a linket kézzel:',
    shareVia: (name) => `${name} linkjének megosztása`,
    whatsapp: 'WhatsApp',
    viber: 'Viber',
    messenger: 'Messenger',
    calendar: 'Google Naptár',
    system: 'Más alkalmazás…',
    messengerDesktop: 'A link a vágólapra került. Illeszd be a Messengerben.',
    calendarTitle: (event) => `Ajándékátadás: ${event}`,
    calendarNeedsDate: 'Naptárbejegyzéshez add meg az átadás dátumát az Alapok lépésben.',
    email: 'E-mail',
    copyShort: 'Másolás',
    // The link sits alone on the last line: chat apps detect it best that way.
    shareText: (name, event, id, url) =>
      `Szia, ${name}! Itt a titkos linked az ajándékhúzáshoz (${event}, azonosító: ${id}):\n\n${url}`,
    shareShort: (name, url) => `Szia, ${name}! Itt a titkos linked:\n\n${url}`,
    viberCopied: 'A Viber az előre kitöltött üzenetet 200 karakterre vágja, ezért a teljes szöveget a vágólapra tettem. Illeszd be a Viberben.',
    shareSubject: (event) => `Ajándékhúzás: ${event}`,
    lockedNote: 'A beállítások zárolva vannak. Módosításhoz kezdj új húzást.',
    drawIdNote: (id) =>
      `Írd be az azonosítót (#${id}) a családi csoportba is, hogy mindenki ellenőrizhesse, a friss linket használja-e.`,
    resultTitle: 'Eredménytábla (csak a szuperadminnak)',
    resultLocked: 'A teljes eredmény le van zárva. Csak akkor nyisd meg, ha senki nem lát a képernyőre.',
    resultGives: 'Ki kit húzott',
    resultDraws: 'húzta',
    wishlistsBtn: (filled, total) => `Kívánságlisták (${filled}/${total})`,
    wishlistsTitle: 'Kívánságlisták',
    wishlistsIntro:
      'Itt megnézheted és módosíthatod a résztvevők kívánságlistáját anélkül, hogy a párosítás látszana. Ha húzás után módosítasz egy listát, a párosítás marad, de az érintett titkos link frissül.',
    wishUpdatedAfterDraw: 'Kívánságlista mentve. Az érintett titkos link frissült.',
    wishUpdatedWasSent:
      'Kívánságlista mentve. Az érintett titkos link frissült, és az „elküldve” jelölés lekerült róla – küldd el újra!',
    linkUpdated: 'frissült',
    newDrawTitle: 'Új húzás?',
    newDrawText: 'A korábbi linkek elavulnak, az újakat mindenkinek ki kell küldeni.',
    newDrawEdit: 'Az új húzás előtt a beállítások újra szerkeszthetők.',
  },

  // ----- reveal (participant view) -----
  reveal: {
    hello: (name) => `Szia, ${name}!`,
    tapToOpen: 'Koppints a kibontáshoz',
    giftButton: 'Ajándék kibontása',
    youDrew: 'Te őt húztad:',
    limit: (n, cur) => `max.${nbsp}${formatNumber(n)}${nbsp}${cur}`,
    limitLabel: 'Ajándék-keret',
    dateLabel: 'Átadás',
    noteLabel: 'Megjegyzés',
    wishLabel: 'Kívánságlista',
    drawId: (id) => `Húzás #${id}`,
    hide: 'Elrejtés',
    contact: 'Elveszett a linked, vagy kérdésed van? Szólj neki:',
    announce: (name) => `Kibontva. Te ezt a személyt húztad: ${name}`,
    hiddenAgain: 'Az ajándék újra be van csomagolva.',
    errorTitle: 'Hoppá!',
    error: 'Ez a link nem olvasható. Kérj újat a szervezőtől.',
    errorHint: 'Lehet, hogy a link a másoláskor csonka lett.',
  },

  // ----- save / load -----
  data: {
    title: 'Mentés és betöltés',
    autosave: 'A beállítások automatikusan mentődnek ebben a böngészőben.',
    exportTitle: 'Mentés fájlba',
    exportSettings: 'Csak beállítások',
    exportSettingsHint: 'Résztvevők, párok és kizárások. A húzás nincs benne.',
    exportDraw: 'Beállítások + húzás',
    exportDrawHint:
      'A linkeket is tartalmazza, így másik gépről újra elküldhetők. A fájlt kezeld bizalmasan: a teljes eredmény kiolvasható belőle.',
    exportDrawDisabled: 'Még nincs húzás, ezért csak a beállítások menthetők.',
    importTitle: 'Betöltés fájlból',
    importHint: 'Válassz egy korábban mentett .json fájlt, vagy húzd ide.',
    dropHere: 'Húzd ide a fájlt',
    importConfirmTitle: 'Felülírod a jelenlegi adatokat?',
    importConfirmText: (people, hasDraw) =>
      `A fájl ${people} résztvevőt tartalmaz${hasDraw ? ', és egy kész húzást is' : ''}. A betöltés felülírja a jelenlegi beállításokat.`,
    importDone: 'A fájl betöltve.',
    importErr: {
      json: 'Ez a fájl nem érvényes JSON.',
      shape: 'Ez nem az ajándékhúzó mentésfájlja.',
      schema: 'A fájl verziója nem ismert.',
      newer: 'A fájl újabb verzióban készült, mint ez az alkalmazás. Frissítsd az oldalt.',
      invalid: 'A fájl tartalma hibás vagy sérült.',
      read: 'A fájlt nem sikerült beolvasni.',
    },
    importErrKept: 'A jelenlegi adatok nem változtak.',
    newEventTitle: 'Új esemény kezdése',
    newEventText:
      'Törli a jelenlegi húzást és a linkeket. A résztvevőket, párokat és kizárásokat megtarthatod a jövő évi újrahasználathoz.',
    newEventKeep: 'A résztvevők, párok és kizárások maradjanak',
    newEventConfirm: 'Új esemény indítása',
    deleteTitle: 'Minden törlése',
    deleteText: 'Letörli az ebben a böngészőben tárolt összes adatot. Ez nem vonható vissza.',
    deleteDone: 'Minden adat törölve.',
    exported: (file) => `Elmentve: ${file}`,
  },

  // ----- notices -----
  notice: {
    storageOff:
      'A böngésző nem engedi a mentést (például privát módban vagy tiltott tárhely miatt). Az alkalmazás működik, de az adatok az oldal bezárásakor elvesznek. Használd a „Mentés fájlba” funkciót.',
    corrupt: 'A korábban mentett adat sérült volt, ezért üres állapotból indultunk.',
    restored: 'Az előző állapot visszatöltődött.',
    offline: 'Nincs hálózat, de az alkalmazás tovább működik.',
    reducedMotion: 'A rendszer csökkentett mozgást kér, ezért a hóesés ki van kapcsolva.',
    locked: 'Zárolva',
  },

  help: {
    title: 'Súgó',
    sections: [
      {
        h: 'Hogyan működik?',
        p: [
          'A szuperadmin (aki maga nem vesz részt a húzásban) végigmegy a négy lépésen, megnyomja a „Húzás!” gombot, majd mindenkinek elküldi a saját titkos linkjét.',
          'A résztvevő a linkre koppint, kibontja az ajándékdobozt, és meglátja, kit húzott. A link bármikor újra megnyitható, az eredmény mindig ugyanaz.',
        ],
      },
      {
        h: 'Hol vannak az adatok?',
        p: [
          'Szerver nincs: minden a böngészőben és a linkekben él. Ha másik eszközről is szeretnéd elérni, használd a „Mentés fájlba” funkciót a „Beállítások + húzás” választással.',
        ],
      },
      {
        h: 'Mennyire titkos?',
        p: [
          'A link a húzott nevét tartalmazza, de nem látszik rajta ránézésre. Ez védelem a véletlen belátás ellen, nem titkosítás: aki megnyitja más linkjét, látja a húzottat.',
          'Ha a szervező maga is résztvevő, a felület akkor sem mutatja a húzottakat, de más linkjének megnyitását technikailag nem lehet megakadályozni.',
        ],
      },
      {
        h: 'Elveszett link, új húzás',
        p: [
          'Ha valaki elveszti a linkjét, a szuperadmin ugyanazon a böngészőn a Linkek nézetben újra kimásolhatja.',
          'Új húzás után a régi linkek is megnyílnak, de a régi húzásazonosítót mutatják. Írd be az új azonosítót a családi csoportba, így mindenki ellenőrizheti, hogy a friss linket használja.',
        ],
      },
    ],
  },

  footer: {
    snowOn: 'Hóesés bekapcsolva',
    snowOff: 'Hóesés kikapcsolva',
    madeWith: 'Boldog karácsonyt!',
  },

  months: [
    'január', 'február', 'március', 'április', 'május', 'június',
    'július', 'augusztus', 'szeptember', 'október', 'november', 'december',
  ],
  weekdays: ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'],
};

/** "2026-12-24" -> "2026. december 24., csütörtök" */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const wd = T.weekdays[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  return `${y}. ${T.months[mo - 1]} ${d}., ${wd}`;
}
