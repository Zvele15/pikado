# Pikado – namestitev na tablico

Aplikacija je PWA (spletna aplikacija, ki se namesti kot prava aplikacija). Po namestitvi deluje brez interneta, vsi podatki ostanejo na tablici.

## 1. Objava na GitHub Pages (brezplačno, enkrat, ~10 min, na računalniku)

1. Prijavi se na https://github.com (ali ustvari račun).
2. Desno zgoraj **+ → New repository** → ime: `pikado` → **Public** → **Create repository**.
3. Na strani novega repozitorija klikni **uploading an existing file**.
4. V okno povleci **vso vsebino** mape `pikado-app` (datoteke `index.html`, `manifest.json`, `sw.js` in mape `css`, `js`, `icons`, `fonts`), ne same mape. → **Commit changes**.
5. **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main`, mapa `/ (root)` → **Save**.
6. Čez 1–2 minuti je aplikacija na naslovu: `https://TVOJE-UPORABNISKO-IME.github.io/pikado/`

## 2. Namestitev na tablico

1. Na tablici odpri **Chrome** (najprej ga posodobi v Trgovini Play).
2. Odpri zgornji naslov.
3. Meni ⋮ → **Namesti aplikacijo** (ali **Dodaj na začetni zaslon**).
4. Ikona 🎯 Pikado je zdaj na začetnem zaslonu. Odpre se čez cel zaslon in deluje tudi brez Wi-Fi.

## 3. Posodobitve

Ko popravim ali dodam funkcije, na GitHubu samo naložiš nove datoteke čez stare (Add file → Upload files). Ob naslednjem zagonu aplikacija na tablici pokaže gumb **Posodobi**. Podatki ostanejo.

## 4. Varnostna kopija – POMEMBNO

Podatki so shranjeni v Chromu na tablici. Če počistiš podatke Chroma, odstraniš aplikacijo ali se tablica pokvari, so izgubljeni.
**Nastavitve → Izvozi (JSON)** → deli na Gmail ali Google Drive. Aplikacija te opomni vsakih 14 dni.
Kopijo lahko uvoziš tudi na drugo napravo (Nastavitve → Uvozi kopijo).

## Hiter preizkus na računalniku

Datoteko `index.html` lahko odpreš tudi v Chromu na računalniku (dvojni klik). Igranje in statistika delujeta, namestitev in delovanje brez interneta pa samo prek https naslova (GitHub Pages).

## Kaj je v aplikaciji

- **Igre:** X01 (101–1001, double/master/straight in/out, legi in seti), Cricket (standard, cut-throat, brez točk), Shanghai, Killer, Halve-It (klasično, Bermuda)
- **Treningi:** Around the Clock (single/double/treble), Bob's 27, Catch 40, 121, naključni zaključki, JDC Challenge, High Score / 99-puščični scoring, trening na tarčo (T20, T19, D16, Bull …), kviz zaključkov in računanja
- **Rutine:** sestaviš zaporedje treningov (3 so že pripravljene)
- **DartBot:** 10 nivojev (povprečje ~30 do ~105)
- **Vnos:** skupni rezultat kroga, puščica po puščico ali klik na tarčo; razveljavi; predlogi zaključkov; glasovni klicatelj
- **Statistika:** 3-dart in First 9 povprečje, checkout %, 60+/100+/140+/180, najboljši leg, uspešnost po dvojnih, toplotna karta tarče, koledar treningov, grafi napredka z drsečim povprečjem, primerjava s prejšnjim obdobjem, osebni rekordi, cilji
- **Zgodovina:** vse igre s potekom krog za krogom, opombe, izvoz v CSV
