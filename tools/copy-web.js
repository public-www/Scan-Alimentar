#!/usr/bin/env node
/* Copiază doar fișierele aplicației web într-un folder țintă.
   Folosit pentru GitHub Pages (_site) și pentru aplicația desktop (desktop/web).
   Rulare: node tools/copy-web.js <folder-țintă> */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const target = process.argv[2];
if (!target) { console.error("Folosire: node tools/copy-web.js <folder-țintă>"); process.exit(1); }
const FILES = ["index.html", "confidentialitate.html", "engine.js", "data.json", "version.json", "sw.js", "manifest.webmanifest"];
const DIRS = ["assets", "vendor"];
const dest = path.resolve(ROOT, target);
fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(dest, { recursive: true });
for (const f of FILES) {
  if (!fs.existsSync(path.join(ROOT, f))) { console.error(`Lipsește ${f}. Rulează întâi: npm run build`); process.exit(1); }
  fs.copyFileSync(path.join(ROOT, f), path.join(dest, f));
}
for (const d of DIRS) fs.cpSync(path.join(ROOT, d), path.join(dest, d), { recursive: true });
if (fs.existsSync(path.join(ROOT, ".well-known"))) fs.cpSync(path.join(ROOT, ".well-known"), path.join(dest, ".well-known"), { recursive: true }); // assetlinks.json pentru Google Play
fs.writeFileSync(path.join(dest, ".nojekyll"), "");
console.log(`✔ Aplicația web a fost copiată în ${path.relative(ROOT, dest) || "."}`);
