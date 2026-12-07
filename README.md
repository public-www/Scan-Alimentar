# Scan Alimentar

Scanezi codul de bare sau fotografiezi lista de ingrediente de pe un aliment și afli dacă este **sigur**, **mai puțin sigur** sau **interzis**, cu fișă pentru fiecare aditiv: cod E/INS, funcție, ADI, riscuri, statut pe jurisdicții și surse. Interfața și nomenclatorul sunt în română și engleză.

- **Aplicație web** (GitHub Pages): merge pe telefon și pe calculator, se poate instala ca aplicație (PWA) și funcționează fără internet.
- **Aplicație pentru calculator** (Windows, macOS, Linux): se construiește automat pe GitHub și se actualizează singură.
- **Manualul de folosire** explică pas cu pas publicarea, actualizarea și utilizarea.

## Publicare rapidă

1. Creează un depozit nou pe GitHub (de exemplu `scan-alimentar`) și urcă tot conținutul acestui folder.
2. În depozit: **Settings → Pages → Source: GitHub Actions**.
3. Orice modificare pe ramura `main` publică site-ul la `https://<utilizator>.github.io/scan-alimentar/`.
4. Pentru aplicația de calculator: **Releases → Draft a new release → Choose a tag → `v1.2.0` → Publish**. GitHub construiește installerele în 15–25 de minute și le atașează versiunii.

## Setări în `data/config.json` (versiunea 1.2)

- `"contact"`: adresa de e-mail la care ajung mesajele „Raportează o greșeală”. Gol = se deschide pagina **Issues** a depozitului GitHub.
- `"goatcounter"`: codul contului de pe goatcounter.com (de ex. `scan-alimentar`) pentru numărarea vizitelor fără cookie-uri. Gol = nimic nu se numără.

## Publicare în Google Play (opțional)

1. Site-ul trebuie să fie publicat pe GitHub Pages (adresă https).
2. Deschide **pwabuilder.com**, introdu adresa site-ului → **Package for stores → Android** → descarcă pachetul (`.aab` + cheia de semnare; păstrează cheia, e necesară la fiecare actualizare).
3. Urcă fișierul `assetlinks.json` primit de la PWABuilder în folderul `.well-known/` al depozitului (ca bara de adresă să dispară în aplicație).
4. În **Google Play Console** (taxă unică de înregistrare): aplicație nouă → urcă `.aab`, completează fișa (descriere, capturi), la **Politica de confidențialitate** pune `https://<utilizator>.github.io/scan-alimentar/confidentialitate.html`, la **Siguranța datelor**: „nu colectează date”, „nu partajează date”.
5. Conturile personale noi trebuie să facă un test închis (minimum 12 testeri, 14 zile) înainte de publicarea în producție.

Datele noi (nomenclatorul) se actualizează singure și în aplicația din Play, fără versiune nouă.

## Actualizarea nomenclatorului (de câteva ori pe an)

1. Editează `data/nomenclator.csv` (o substanță pe rând, coloane RO + EN) și, dacă e cazul, `data/surse.csv`, `data/alergeni.csv` sau `data/afectiuni.csv`.
2. Schimbă data din `data/config.json` → `"editie"`.
3. Salvează (commit) pe `main`. Robotul GitHub reconstruiește datele, rulează testele și publică site-ul.
   Dacă tabelul are o greșeală, publicarea se oprește și mesajul spune rândul și problema.

Utilizatorii văd la următoarea deschidere mesajul „Nomenclatorul a fost actualizat”. Aplicația de calculator încarcă automat site-ul actualizat, deci **pentru date noi nu e nevoie de o versiune desktop nouă**.

### Coloanele din `data/nomenclator.csv`

| Coloană | Conținut |
| --- | --- |
| `cod` | `E 330`, `E 284 / E 285` sau `—` pentru substanțe fără cod |
| `ins` | codul Codex INS |
| `categorie` | `I` (verde), `II` (galben), `III` (roșu) |
| `nume_ro`, `nume_en` … `statut_ro`, `statut_en` | textele afișate, în cele două limbi |
| `surse` | numerele din `surse.csv`, separate prin `;` |
| `coduri_extra` | coduri suplimentare recunoscute (ex. `e960a;e960b`) |
| `aliasuri` | denumiri de pe etichete, separate prin `;` (ex. `acid citric;citric acid`) |
| `interdictii` | `JURISDICȚIE\|AAAA-LL-ZZ\|notă RO\|notă EN`, mai multe separate prin `##`. Jurisdicții: `UE`, `SUA`, `CA` (California), `UK`, `CAN`, `IND`, `ALL` |
| `adulterant` | `da` pentru substanțe ilegale în orice aliment |
| `conditii` | situații personale din `afectiuni.csv` (ex. `pku;astm`) |

### Coloanele din `data/alergeni.csv` (un alergen pe rând)

| Coloană | Conținut |
|---|---|
| `cod` | cheie scurtă, litere mici fără diacritice (ex. `soia`) |
| `grup` | `UE` (cei 14 obligatorii în UE) sau `extra` |
| `obligatoriu` | jurisdicțiile unde declararea e obligatorie: `UE;UK;SUA;CAN;IND;AU;JP;CODEX` |
| `termeni` | denumirile căutate pe etichetă, separate prin `;` (cu diacritice, în RO și EN) |
| `excluderi` | expresii care conțin un termen, dar NU sunt alergenul (ex. `unt de cacao` la lapte) |
| `exceptii_termeni` | ingrediente exceptate legal (ex. `sirop de glucoză din grâu`) |
| `aditivi` | legături cu aditivi: `E322|sursa|explicație RO|explicație EN`, mai multe separate prin `##`; tipuri: `derivat`, `sursa`, `incrucisat`, `exceptat`, `nu`; mai multe coduri cu același text: `E1404;E1410|sursa|…` |
| `afectiuni` | coduri din `afectiuni.csv` asociate |
| `surse` | numere din `surse.csv` |

### Coloanele din `data/afectiuni.csv` (o situație personală pe rând)

| Coloană | Conținut |
|---|---|
| `cod`, `grup` | cheie scurtă; grupul din profil: `alimentare`, `aditivi`, `metabolice`, `dieta` |
| `severitate` | `r` (evitat strict), `y` (precauție) sau `i` (informativ) |
| `termeni` | ingrediente semnalate; severitate proprie cu `|`: `ovăz|y`; `@gluten` preia toți termenii alergenului |
| `coduri` | aditivi semnalați: `E407|y;E422|i` (fără `|` se folosește severitatea afecțiunii) |
| `anulare` + `anulare_ro/en` | mențiuni care anulează semnalarea (ex. `fără lactoză`) și textul afișat |
| `excluderi` | expresii ignorate (ex. `bob de cafea` la favism) |

## Lucru pe calculatorul tău (opțional)

Ai nevoie de [Node.js](https://nodejs.org) 18 sau mai nou.

```bash
npm run check     # construiește datele și rulează cele 92 de teste
npm start         # pornește aplicația la http://localhost:8080
```

Aplicația desktop, local:

```bash
node tools/copy-web.js desktop/web
cd desktop && npm install && npm start
```

## Structura

```
index.html, engine.js        aplicația și motorul de analiză (verdictul se calculează pe dispozitiv)
confidentialitate.html       politica de confidențialitate (RO + EN), cerută de Google Play
data.json, version.json, sw.js   generate de tools/build-data.js — nu le edita de mână
data/                        tabelele editabile (nomenclator, surse, configurare)
assets/                      logo, iconițe, ilustrații
vendor/                      Tesseract.js 5.1.1 (citire text, Apache-2.0), zxing-wasm 2.2.4 (cod de bare, MIT) și fontul Archivo (OFL)
tests/                       testele motorului (inclusiv etichete reale fotografiate)
desktop/                     aplicația Electron (main.js, configurare installere)
.github/workflows/           publicarea site-ului și construirea aplicației desktop
```

## Securitate și confidențialitate

- Citirea implicită se face local (Tesseract): fotografia nu părăsește dispozitivul.
- Citirea opțională cu Claude API trimite doar zona decupată la `api.anthropic.com`, cu cheia utilizatorului. Cheia stă doar pe dispozitivul lui.
- Codul de bare: se trimite doar numărul lui la `world.openfoodfacts.org` (se poate opri din Profil).
- Profilurile, alergiile, istoricul și „Produsele mele” rămân în browser. Nu există server, conturi sau bază de date. Cardul de trimis nu conține profilul.
- Pagina are politică de securitate strictă (CSP): încarcă doar fișierele proprii. Aplicația desktop rulează izolată (`contextIsolation`, `sandbox`) și deschide linkurile externe în browser.

## Note

- Installerele nu sunt semnate digital. La prima pornire, Windows poate afișa „Windows a protejat PC-ul” → **Mai multe informații → Rulează oricum**. Pe macOS: clic dreapta → **Deschide**. Actualizarea automată pe macOS cere semnare Apple.
- Informațiile sunt orientative, nu sfat medical sau juridic.
