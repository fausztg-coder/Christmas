# Karácsonyi ajándékhúzó

Egyetlen statikus webalkalmazás egy család (3–30 fő) karácsonyi ajándékhúzásához. A szuperadmin (aki maga nem vesz részt a húzásban) beállítja az eseményt, megnyomja a „Húzás!” gombot, majd mindenkinek elküldi a saját titkos linkjét. A résztvevő a linkre koppintva kibontja az ajándékdobozt, és meglátja, kit húzott.

**Kipróbálás:** https://fausztg-coder.github.io/Christmas/ (a GitHub Pages bekapcsolása után, lásd lent)

Szerver, fiók, analitika, cookie és külső hívás nincs: minden a böngészőben és a linkekben él. Sima HTML, CSS és JavaScript (natív ES modulok), build és függőség nélkül. A specifikáció: `Karácsonyi ajándékhúzó – specifikáció`.

## Kipróbálás helyben

```sh
python3 -m http.server 8080   # vagy: npm run serve
# majd: http://localhost:8080/
```

(Az ES modulok miatt `file://` alól nem működik, szerver kell hozzá.)

## Tesztek

```sh
npm test    # = node --test tests/*.test.js
```

Lefedett esetek: T-01–T-08, T-10–T-12, T-16, T-19 (húzó algoritmus, linkek, modell, mentés/betöltés). A böngészős esetek (T-09, T-13–T-15, T-17, T-18) kézi ellenőrzést igényelnek.

## Publikálás GitHub Pagesre

1. Repo, pl. `ajandekhuzo` (jelenleg: `fausztg-coder/Christmas`). Privát repóhoz fizetős GitHub-csomag kell a Pageshez, különben legyen nyilvános.
2. Settings → Pages → Source: „Deploy from a branch”, válaszd azt az ágat (pl. `main` vagy `ccr-218793f0-fi71f9`), mappa: `/ (root)`.
3. Elérhetőség: `https://<felhasználó>.github.io/<repo>/`, most: https://fausztg-coder.github.io/Christmas/. Minden hivatkozás relatív, így alkönyvtárban is működik.
4. Opcionális saját domain `CNAME` fájllal.

## Fájlok

| Fájl | Szerep |
| --- | --- |
| `index.html` | egyetlen oldal, mindkét nézettel |
| `css/style.css` | design tokenek és stílusok |
| `js/app.js` | útvonalválasztás (`#h=` → Felfedés), állapot, nézetek |
| `js/draw.js` | húzó algoritmus (tiszta, DOM nélkül) |
| `js/link.js` | link kódolás/dekódolás (XOR + CRC32 + base64url) |
| `js/model.js` | résztvevők, párok, kizárások, ellenőrzések (tiszta, tesztelt) |
| `js/storage.js` | localStorage, JSON export/import és validálás |
| `js/texts.js` | az összes felületi szöveg magyarul |
| `js/share.js` | megosztási linkek (WhatsApp, Viber, Messenger, e-mail, Google Naptár) |
| `js/ui.js`, `js/art.js` | DOM-segédek, párbeszédablakok, kézzel rajzolt SVG-k |
| `sw.js` | opcionális offline gyorsítótár (előbb hálózat, utána cache) |
| `assets/`, `fonts/` | SVG-k, saját hosztolású betűtípusok (OFL: Playfair Display, Great Vibes, Nunito) |

## Titkos linkek

`https://…/ajandekhuzo/#h=<token>`; a token: `só(8 bájt) + XOR-ral elrejtett UTF-8 JSON + CRC32`, base64url kódolva. Ez védelem a véletlen belátás ellen, **nem titkosítás**. A `#` utáni rész nem jut el a szerverre.

A JSON mezői a specifikációban szereplők (`v, id, ad, kap, e, k, p, d, m`) kiegészítve az `a` mezővel (szuperadmin neve), mert a Felfedés oldal alján a kapcsolattartó nevének (F-27, F-37) a linkből kell származnia.
