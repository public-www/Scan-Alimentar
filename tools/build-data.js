#!/usr/bin/env node
/*
 * Construiește data.json și version.json din tabelele editabile:
 *   data/nomenclator.csv  — câte un rând pe substanță (RO + EN)
 *   data/surse.csv        — bibliografia numerotată
 *   data/config.json      — ediția și situațiile personale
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
  cond.forEach(c => { if (!cfg.conditii[c]) err(R, `situația „${c}” nu există în config.json`); });
  const aliases = [...new Set((r.aliasuri || "").split(";").map(norm).filter(a => a.length >= 3))].sort();
  items.push({
    id, cat: r.categorie, cod: r.cod === "-" ? "—" : r.cod, ins: r.ins || "—", nume: r.nume_ro, fct: r.functie_ro, adi: r.adi_ro || "—",
    risc: r.riscuri_ro, statut: r.statut_ro, refs: refs.map(Number), keys, aliases, bans,
    adulterant: /^(da|yes|1|true)$/i.test(r.adulterant), cond,
    en: { nume: r.nume_en, fct: r.functie_en || r.functie_ro, adi: r.adi_en || r.adi_ro || "—", risc: r.riscuri_en || r.riscuri_ro, statut: r.statut_en || r.statut_ro }
  });
});

if (errors.length) {
  console.error(`\n✖ Tabelul are ${errors.length} probleme. Corectează-le și rulează din nou:\n` + errors.join("\n") + "\n");
  process.exit(1);
}

const conditions = {};
for (const [k, v] of Object.entries(cfg.conditii)) conditions[k] = { sev: v.severitate, why: v.motiv_ro, why_en: v.motiv_en };
const data = { edition: cfg.editie, count: items.length, items, sources, conditions };
const json = JSON.stringify(data);
fs.writeFileSync(path.join(ROOT, "data.json"), json);
const hash = crypto.createHash("sha256").update(json).digest("hex").slice(0, 12);
const version = { app: pkg.version, edition: cfg.editie, count: items.length, dataHash: hash, built: new Date().toISOString() };
fs.writeFileSync(path.join(ROOT, "version.json"), JSON.stringify(version, null, 2));

// service worker: numele cache-ului se schimbă la fiecare versiune nouă, ca utilizatorii să primească actualizarea
const sw = fs.readFileSync(path.join(ROOT, "tools/sw.template.js"), "utf8").replace("__VERSION__", `${pkg.version}-${hash}`);
fs.writeFileSync(path.join(ROOT, "sw.js"), sw);
console.log(`✔ data.json: ${items.length} substanțe, ${Object.keys(sources).length} surse, ediția ${cfg.editie} (versiunea aplicației ${pkg.version}, amprentă ${hash})`);
