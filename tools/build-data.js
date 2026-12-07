#!/usr/bin/env node
/*
 * Construiește data.json și version.json din tabelele editabile:
 *   data/nomenclator.csv  — câte un rând pe substanță (RO + EN)
 *   data/surse.csv        — bibliografia numerotată
 *   data/alergeni.csv     — alergenii: denumiri ascunse, jurisdicții, excepții, aditivi legați
 *   data/afectiuni.csv    — situațiile personale (afecțiuni): termeni, coduri E, severitate
 *   data/config.json      — ediția
 * Rulare: node tools/build-data.js   (sau: npm run build)
 * Oprește construirea și explică problema dacă tabelul are erori.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const JURS = ["UE", "SUA", "CA", "UK", "CAN", "IND", "ALL"];
const CATS = ["I", "II", "III"];
const errors = [];
const err = (row, msg) => errors.push(`  • rândul ${row}: ${msg}`);

function readCSV(file) {
  let s = fs.readFileSync(path.join(ROOT, file), "utf8").replace(/^﻿/, "");
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = ""; if (row.some(x => x.trim() !== "")) rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); if (row.some(x => x.trim() !== "")) rows.push(row); }
  const head = rows.shift().map(h => h.trim());
  return rows.map((r, i) => { const o = { _row: i + 2 }; head.forEach((h, j) => { o[h] = (r[j] || "").trim(); }); return o; });
}

function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[‐-―−]/g, "-").replace(/[^a-z0-9%'\-\s]/g, " ").replace(/\s+/g, " ").trim();
}
function keysFor(cod) {
  if (!cod || cod === "—" || cod === "-") return [];
  return cod.split("/").map(p => p.trim().match(/^E\s*(\d{3,4})([a-z]?)/i)).filter(Boolean).map(m => "e" + m[1] + m[2].toLowerCase());
}
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/config.json"), "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
if (!isDate(cfg.editie)) errors.push(`  • data/config.json: „editie” trebuie să fie o dată AAAA-LL-ZZ (acum: ${cfg.editie})`);

const sources = {};
readCSV("data/surse.csv").forEach(s => {
  if (!/^\d+$/.test(s.nr)) return err(s._row, `surse.csv: numărul „${s.nr}” nu este valid`);
  if (sources[s.nr]) err(s._row, `surse.csv: numărul ${s.nr} apare de două ori`);
  if (!s.titlu_ro) err(s._row, `surse.csv: lipsește titlul sursei ${s.nr}`);
  if (s.url && !/^https:\/\//.test(s.url)) err(s._row, `surse.csv: adresa sursei ${s.nr} trebuie să înceapă cu https://`);
  sources[s.nr] = { t: s.titlu_ro, t_en: s.titlu_en || s.titlu_ro, u: s.url };
});

/* ---------- afecțiuni (data/afectiuni.csv) și alergeni (data/alergeni.csv) ---------- */
const SEVS = ["r", "y", "i"];
const AJURS = ["UE", "UK", "SUA", "CAN", "IND", "AU", "JP", "CODEX"];
const LINK_TYPES = ["derivat", "sursa", "incrucisat", "exceptat", "nu"];
const list = s => String(s || "").split(";").map(x => x.trim()).filter(Boolean);
const refsOf = (s, where, R) => { const r = list(s); r.forEach(n => { if (!sources[n]) err(R, `${where}: sursa ${n} nu există în surse.csv`); }); return r.map(Number); };
const codeKey = c => { const m = String(c).trim().match(/^E\s*(\d{3,4})([a-z]?)$/i); return m ? "e" + m[1] + m[2].toLowerCase() : null; };
const termsOf = (s, defSev, where, R, allergenTerms) => {
  const out = [], seen = new Set();
  list(s).forEach(x => {
    if (x.startsWith("@")) {
      const k = x.slice(1); if (!allergenTerms[k]) return err(R, `${where}: „${x}” nu este un alergen din alergeni.csv`);
      allergenTerms[k].forEach(t => { if (!seen.has(t)) { seen.add(t); out.push({ t, s: defSev }); } });
      return;
    }
    const [p, sv] = x.split("|").map(y => y.trim()); const t = norm(p);
    if (sv && !SEVS.includes(sv)) err(R, `${where}: severitatea „${sv}” pentru „${p}” trebuie să fie r, y sau i`);
    if (t.length >= 2 && !seen.has(t)) { seen.add(t); out.push({ t, s: sv || defSev }); }
  });
  return out;
};

const allergens = [], allergenTerms = {}, alRows = readCSV("data/alergeni.csv");
alRows.forEach(r => { if (r.cod) allergenTerms[r.cod] = list(r.termeni).map(norm).filter(t => t.length >= 2); });
const condRows = readCSV("data/afectiuni.csv"), conditions = {};
condRows.forEach(r => {
  const R = r._row, w = "afectiuni.csv";
  if (!/^[a-z0-9]+$/.test(r.cod)) return err(R, `${w}: codul „${r.cod}” trebuie să conțină doar litere mici fără diacritice și cifre`);
  if (conditions[r.cod]) err(R, `${w}: codul „${r.cod}” apare de două ori`);
  for (const f of ["nume_ro", "motiv_ro", "severitate"]) if (!r[f]) err(R, `${w}: coloana „${f}” este goală`);
  if (!SEVS.includes(r.severitate)) err(R, `${w}: severitatea trebuie să fie r, y sau i`);
  conditions[r.cod] = {
    grp: r.grup || "alte", n: r.nume_ro, n_en: r.nume_en || r.nume_ro, d: r.descriere_ro, d_en: r.descriere_en || r.descriere_ro,
    sev: r.severitate, why: r.motiv_ro, why_en: r.motiv_en || r.motiv_ro,
    terms: termsOf(r.termeni, r.severitate, w, R, allergenTerms), td: list(r.termeni).filter(x => !x.startsWith("@")).map(x => x.split("|")[0].trim()), nul: list(r.anulare).map(norm), nul_txt: r.anulare_ro, nul_txt_en: r.anulare_en || r.anulare_ro,
    not: list(r.excluderi).map(norm), refs: refsOf(r.surse, w, R), _codes: list(r.coduri), _row: R
  };
});
const linksByCode = {};
alRows.forEach(r => {
  const R = r._row, w = "alergeni.csv";
  if (!/^[a-z0-9]+$/.test(r.cod)) return err(R, `${w}: codul „${r.cod}” trebuie să conțină doar litere mici fără diacritice și cifre`);
  if (allergens.some(a => a.k === r.cod)) err(R, `${w}: codul „${r.cod}” apare de două ori`);
  if (!r.nume_ro || !r.termeni) err(R, `${w}: „nume_ro” și „termeni” sunt obligatorii`);
  const jur = list(r.obligatoriu); jur.forEach(j => { if (!AJURS.includes(j)) err(R, `${w}: jurisdicția „${j}” nu este una dintre: ${AJURS.join(", ")}`); });
  const conds = list(r.afectiuni); conds.forEach(c => { if (!conditions[c]) err(R, `${w}: afecțiunea „${c}” nu există în afectiuni.csv`); });
  String(r.aditivi || "").split("##").map(x => x.trim()).filter(Boolean).forEach(l => {
    const [codes, tip, note, note_en] = l.split("|").map(x => (x || "").trim());
    if (!LINK_TYPES.includes(tip)) err(R, `${w}: tipul legăturii „${tip}” trebuie să fie unul dintre: ${LINK_TYPES.join(", ")}`);
    if (!note) err(R, `${w}: legătura pentru ${codes} nu are explicație în română`);
    list(codes).forEach(c => { const k = codeKey(c); if (!k) return err(R, `${w}: codul „${c}” nu are forma „E 123”`);
      (linksByCode[k] = linksByCode[k] || []).push({ k: r.cod, tip, n: note, n_en: note_en || note, _row: R }); });
  });
  allergens.push({
    k: r.cod, grp: r.grup || "extra", n: r.nume_ro, n_en: r.nume_en || r.nume_ro, jur, nj: r.nota_jur_ro, nj_en: r.nota_jur_en || r.nota_jur_ro,
    w: allergenTerms[r.cod] || [], wd: list(r.termeni), not: list(r.excluderi).map(norm), exc: list(r.exceptii_termeni).map(norm), excd: list(r.exceptii_termeni),
    exc_txt: r.exceptii_ro, exc_txt_en: r.exceptii_en || r.exceptii_ro, cross: r.incrucisat_ro, cross_en: r.incrucisat_en || r.incrucisat_ro,
    conds, refs: refsOf(r.surse, w, R)
  });
});

const seenKeys = {}, items = [];
readCSV("data/nomenclator.csv").forEach((r, id) => {
  const R = r._row;
  for (const f of ["cod", "categorie", "nume_ro", "nume_en", "functie_ro", "riscuri_ro", "statut_ro"]) if (!r[f]) err(R, `coloana „${f}” este goală`);
  if (!CATS.includes(r.categorie)) err(R, `categoria „${r.categorie}” trebuie să fie I, II sau III`);
  const keys = keysFor(r.cod).concat(r.coduri_extra ? r.coduri_extra.split(";").map(x => norm(x).replace(/\s/g, "")).filter(Boolean) : []);
  if (r.cod && r.cod !== "—" && r.cod !== "-" && !keysFor(r.cod).length) err(R, `codul „${r.cod}” nu are forma „E 123” (sau „—” pentru substanțe fără cod)`);
  keys.forEach(k => { if (seenKeys[k]) err(R, `codul ${k.toUpperCase()} apare și la rândul ${seenKeys[k]}`); else seenKeys[k] = R; });
  const refs = (r.surse || "").split(";").map(x => x.trim()).filter(Boolean);
  if (!refs.length) err(R, "coloana „surse” trebuie să conțină cel puțin un număr din surse.csv");
  refs.forEach(n => { if (!sources[n]) err(R, `sursa ${n} nu există în surse.csv`); });
  const bans = (r.interdictii || "").split("##").map(x => x.trim()).filter(Boolean).map(b => {
    const [j, from, note, note_en] = b.split("|").map(x => (x || "").trim());
    if (!JURS.includes(j)) err(R, `jurisdicția „${j}” nu este una dintre: ${JURS.join(", ")}`);
    if (from && !isDate(from)) err(R, `data interdicției „${from}” trebuie să fie AAAA-LL-ZZ`);
    if (!note) err(R, `interdicția pentru ${j} nu are notă în română`);
    return { j, from: from || null, note, note_en: note_en || note };
  });
  const cond = (r.conditii || "").split(";").map(x => x.trim()).filter(Boolean);
  cond.forEach(c => { if (!conditions[c]) err(R, `situația „${c}” nu există în afectiuni.csv`); });
  const aliases = [...new Set((r.aliasuri || "").split(";").map(norm).filter(a => a.length >= 3))].sort();
  items.push({
    id, cat: r.categorie, cod: r.cod === "-" ? "—" : r.cod, ins: r.ins || "—", nume: r.nume_ro, fct: r.functie_ro, adi: r.adi_ro || "—",
    risc: r.riscuri_ro, statut: r.statut_ro, refs: refs.map(Number), keys, aliases, bans,
    adulterant: /^(da|yes|1|true)$/i.test(r.adulterant), cond,
    en: { nume: r.nume_en, fct: r.functie_en || r.functie_ro, adi: r.adi_en || r.adi_ro || "—", risc: r.riscuri_en || r.riscuri_ro, statut: r.statut_en || r.statut_ro }
  });
});

// legături: afecțiune → coduri E (coloana „coduri” din afectiuni.csv) și alergen → aditivi (coloana „aditivi” din alergeni.csv)
const byKey = {}; items.forEach(it => it.keys.forEach(k => { byKey[k] = it; }));
for (const [ck, c] of Object.entries(conditions)) {
  c._codes.forEach(x => {
    const [code, sv] = x.split("|").map(y => y.trim()), k = codeKey(code);
    if (!k) return err(c._row, `afectiuni.csv: codul „${code}” nu are forma „E 123”`);
    if (sv && !SEVS.includes(sv)) return err(c._row, `afectiuni.csv: severitatea „${sv}” pentru ${code} trebuie să fie r, y sau i`);
    const it = byKey[k]; if (!it) return err(c._row, `afectiuni.csv: codul ${code} nu există în nomenclator.csv`);
    if (!it.cond.includes(ck)) it.cond.push(ck);
    if (sv && sv !== c.sev) (it.condSev = it.condSev || {})[ck] = sv;
  });
  delete c._codes; delete c._row;
}
for (const [k, links] of Object.entries(linksByCode)) {
  const it = byKey[k]; if (!it) { links.forEach(l => err(l._row, `alergeni.csv: codul ${k.toUpperCase()} nu există în nomenclator.csv`)); continue; }
  it.al = (it.al || []).concat(links.map(l => ({ k: l.k, tip: l.tip, n: l.n, n_en: l.n_en })));
}

if (errors.length) {
  console.error(`\n✖ Tabelul are ${errors.length} probleme. Corectează-le și rulează din nou:\n` + errors.join("\n") + "\n");
  process.exit(1);
}

const contact = String(cfg.contact || "").trim(), stats = String(cfg.goatcounter || "").trim().toLowerCase();
if (contact && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) { console.error("✖ config.json: „contact” trebuie să fie o adresă de e-mail sau gol."); process.exit(1); }
if (stats && !/^[a-z0-9-]{2,40}$/.test(stats)) { console.error("✖ config.json: „goatcounter” trebuie să fie codul contului (litere mici, cifre, cratimă) sau gol."); process.exit(1); }
const data = { edition: cfg.editie, count: items.length, items, sources, conditions, allergens, contact, stats };
const json = JSON.stringify(data);
fs.writeFileSync(path.join(ROOT, "data.json"), json);
const hash = crypto.createHash("sha256").update(json).digest("hex").slice(0, 12);
const version = { app: pkg.version, edition: cfg.editie, count: items.length, dataHash: hash, built: new Date().toISOString() };
fs.writeFileSync(path.join(ROOT, "version.json"), JSON.stringify(version, null, 2));

// service worker: numele cache-ului se schimbă la fiecare versiune nouă, ca utilizatorii să primească actualizarea
const sw = fs.readFileSync(path.join(ROOT, "tools/sw.template.js"), "utf8").replace("__VERSION__", `${pkg.version}-${hash}`);
fs.writeFileSync(path.join(ROOT, "sw.js"), sw);
console.log(`✔ data.json: ${items.length} substanțe, ${allergens.length} alergeni, ${Object.keys(conditions).length} afecțiuni, ${Object.keys(sources).length} surse, ediția ${cfg.editie} (versiunea aplicației ${pkg.version}, amprentă ${hash})`);
