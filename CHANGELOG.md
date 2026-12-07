# Istoric versiuni

## 1.1.0 — 7 decembrie 2026

- Alergeni: 17 (cei 14 din UE + hrișcă, insecte comestibile, carmin), cu peste 300 de denumiri ascunse în română și engleză, excluderi („unt de cacao” nu e lapte, „alune de pământ” sunt arahide) și excepții legale („sirop de glucoză din grâu”, „ulei de soia complet rafinat”).
- Obligativitatea declarării pe jurisdicții (UE, Regatul Unit, SUA după ghidul FDA din 2025, Canada, India, Australia, Japonia, Codex 2024); avertisment când alergia ta nu e obligatoriu de declarat în jurisdicția aleasă.
- Aditivi legați de alergeni: lecitină ← soia/ou, lizozim ← ou, pectină ~ caju/fistic, carmin ← coșenilă, amidonuri modificate ← grâu, sulfiți; „nu provine din lapte” pentru acid lactic și lactați.
- 11 situații personale noi, semnalate și după ingrediente: boală celiacă, intoleranță la lactoză, sindrom alfa-gal, intoleranță la histamină, sindrom polen–aliment, latex–fructe, anafilaxie la efort cu grâu, urticarie cronică, boală inflamatorie intestinală, intoleranță ereditară la fructoză, deficit de G6PD.
- Nomenclator: secțiuni noi „Alergeni” și „Afecțiuni”, cu surse; fișele aditivilor arată legăturile cu alergenii și situațiile personale.
- Date editabile: `data/alergeni.csv` și `data/afectiuni.csv` (înlocuiesc situațiile din `config.json`); 32 de surse noi (47–78).
- 92 de teste automate (34 noi).

## 1.0.1 — 5 decembrie 2026

- Telefon: avertisment când linkul e deschis în browserul unei aplicații (WhatsApp, Facebook, Messenger, Instagram etc.), cu buton „Deschide în Chrome” pe Android.
- Telefon: dacă după apăsarea „Fotografiază eticheta” / „Încarcă o imagine” nu se deschide nimic, apare explicația și unde se dă permisiunea pentru cameră.
- Telefon: dacă Android închide pagina cât timp camera e deschisă, la revenire apare soluția (poză cu aplicația Cameră + „Încarcă o imagine”).
- Erorile de imagine apar acum lângă butoane, nu mai jos în pagină; mesaj clar pentru fotografiile HEIC; acceptă imagini fără tip declarat (unele galerii Android).

## 1.0.0 — 4 decembrie 2026

- Prima versiune de sine stătătoare: aplicație web (GitHub Pages, instalabilă, offline) și aplicație pentru calculator (Windows, macOS, Linux).
- Citire locală cu Tesseract (română + engleză), cu unealtă de decupare; citire opțională cu Claude API.
- Nomenclatorul ediția 2026-12-04: 311 substanțe, 44 de surse, 30 de interdicții datate, în română și engleză.
- Verdict pe 6 jurisdicții (UE/România, SUA, California, Regatul Unit, Canada, India), profil personal (8 situații, 14 alergeni).
- 58 de teste automate, inclusiv 5 etichete reale fotografiate.
