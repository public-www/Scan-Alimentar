/* Motor de analiză a compoziției — determinist, fără rețea, testabil în Node.
   Intrare: textul etichetei + profil (jurisdicție, condiții, alergii, data).
   Ieșire: verdict, substanțe identificate cu motive, ingrediente, alergeni. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var JUR = {
    UE: { name: "UE / România", name_en: "EU / Romania", applies: ["UE", "ALL"] },
    SUA: { name: "SUA (federal)", name_en: "USA (federal)", applies: ["SUA", "ALL"] },
    CA: { name: "SUA — California", name_en: "USA — California", applies: ["SUA", "CA", "ALL"] },
    UK: { name: "Regatul Unit", name_en: "United Kingdom", applies: ["UK", "ALL"] },
    CAN: { name: "Canada", name_en: "Canada", applies: ["CAN", "ALL"] },
    IND: { name: "India", name_en: "India", applies: ["IND", "ALL"] }
  };
  var JNAMES = {
    ro: { UE: "UE", SUA: "SUA", CA: "California", UK: "Regatul Unit", CAN: "Canada", IND: "India", ALL: "toate jurisdicțiile" },
    en: { UE: "EU", SUA: "USA", CA: "California", UK: "United Kingdom", CAN: "Canada", IND: "India", ALL: "all jurisdictions" }
  };
  var MSG = {
    ro: { adult: "Adulterant ilegal — nu este autorizat în alimente în nicio jurisdicție", banned: "Interzis / neautorizat în {j}: {n}",
      soon: "Interdicție programată în {j} de la {d}: {n}", elsewhere: "Permis în {j}, dar interzis în: {l}", restr: "Restricții importante — vezi statutul juridic",
      notin: "Neautorizat în: {l}", fav: "Profil favorabil la dozele autorizate" },
    en: { adult: "Illegal adulterant — not authorised in food in any jurisdiction", banned: "Banned / not authorised in {j}: {n}",
      soon: "Ban scheduled in {j} from {d}: {n}", elsewhere: "Permitted in {j}, but banned in: {l}", restr: "Significant restrictions — see legal status",
      notin: "Not authorised in: {l}", fav: "Favourable profile at authorised doses" }
  };
  function fill(t, o) { return t.replace(/\{(\w)\}/g, function (_, k) { return o[k]; }); }
  function F(item, field, lang) { return lang === "en" && item.en && item.en[field] ? item.en[field] : item[field]; }
  function jname(J, lang) { return lang === "en" ? J.name_en : J.name; }
  var RANK = { g: 0, i: 0, y: 1, r: 2 };

  var ALLERGENS = [
    { k: "gluten", n: "Gluten (cereale)", n_en: "Gluten (cereals)", w: ["gluten", "grau", "faina de grau", "orz", "secara", "ovaz", "spelta", "kamut", "malt de orz", "wheat", "barley", "rye", "oats"] },
    { k: "crustacee", n: "Crustacee", n_en: "Crustaceans", w: ["crustacee", "creveti", "crab", "homar", "langustine", "shrimp", "prawn"] },
    { k: "oua", n: "Ouă", n_en: "Eggs", w: ["ou", "oua", "albus", "galbenus", "praf de ou", "ou integral", "lizozim", "egg", "eggs"] },
    { k: "peste", n: "Pește", n_en: "Fish", w: ["peste", "ton", "somon", "hamsii", "ansoa", "sardine", "macrou", "fish", "tuna", "salmon"] },
    { k: "arahide", n: "Arahide", n_en: "Peanuts", w: ["arahide", "alune de pamant", "unt de arahide", "peanut", "peanuts"] },
    { k: "soia", n: "Soia", n_en: "Soy", w: ["soia", "soy", "soya", "tofu"] },
    { k: "lapte", n: "Lapte (inclusiv lactoză)", n_en: "Milk (including lactose)", w: ["lapte", "lactoza", "smantana", "unt", "branza", "zer", "cazeina", "cazeinat", "frisca", "iaurt", "lactoser", "proteine din lapte", "zara", "milk", "whey", "lactose", "butter", "buttermilk", "cream", "cheese"] },
    { k: "nuci", n: "Fructe cu coajă lemnoasă", n_en: "Tree nuts", w: ["fructe cu coaja lemnoasa", "fructe cu coaja tare", "fructe cu coaja", "tree nuts", "nuts", "nuci", "nuca", "migdale", "alune de padure", "alune", "caju", "fistic", "pecan", "macadamia", "nuci braziliene", "almond", "almonds", "hazelnut", "hazelnuts", "walnut", "cashew", "pistachio"] },
    { k: "telina", n: "Țelină", n_en: "Celery", w: ["telina", "celery"] },
    { k: "mustar", n: "Muștar", n_en: "Mustard", w: ["mustar", "mustard"] },
    { k: "susan", n: "Susan", n_en: "Sesame", w: ["susan", "tahini", "sesame"] },
    { k: "sulfiti", n: "Dioxid de sulf și sulfiți", n_en: "Sulphur dioxide and sulphites", w: ["sulfiti", "sulfit", "dioxid de sulf", "metabisulfit", "sulphites", "sulfites"] },
    { k: "lupin", n: "Lupin", n_en: "Lupin", w: ["lupin", "lupine"] },
    { k: "moluste", n: "Moluște", n_en: "Molluscs", w: ["moluste", "scoici", "midii", "calamar", "sepie", "caracatita", "stridii", "mussels", "squid"] }
  ];
  // fraze care conțin cuvinte-alergen, dar NU sunt alergenul respectiv
  var NOT_ALLERGEN = ["nuca de cocos", "nuci de cocos", "nuca muscata", "lapte de cocos", "lapte de ovaz", "lapte de orez", "lapte de migdale", "lapte de soia", "unt de cacao", "unt de shea", "coconut milk", "cocoa butter", "peanut butter", "faina de orez"];
  var SULFITE_CODES = ["e220", "e221", "e222", "e223", "e224", "e226", "e227", "e228"];

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[‐-―−]/g, "-")
      .replace(/[^a-z0-9%'\-\s]/g, " ")
      .replace(/\s+/g, " ").trim();
  }

  // normalizare cu păstrarea pozițiilor (pentru a lega potrivirile de ingrediente)
  function normMap(s) {
    var out = "", map = [], prevSpace = true;
    s = String(s || "");
    for (var i = 0; i < s.length; i++) {
      var c = s[i].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      c = c.replace(/[‐-―−]/g, "-");
      for (var j = 0; j < c.length; j++) {
        var ch = /[a-z0-9%'\-]/.test(c[j]) ? c[j] : " ";
        if (ch === " ") { if (prevSpace) continue; prevSpace = true; } else prevSpace = false;
        out += ch; map.push(i);
      }
    }
    return { t: out, map: map };
  }

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var rowMin = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  function isB(t, i) { return i < 0 || i >= t.length || !/[a-z0-9]/.test(t[i]); }

  // jurisdicția aplicației → cheia din alergeni.csv (California urmează regulile federale SUA)
  var AJUR = { UE: "UE", UK: "UK", SUA: "SUA", CA: "SUA", CAN: "CAN", IND: "IND" };
  var AMSG = {
    ro: { from: "Provine din {a}: {n}", maybe: "Poate proveni din {a}: {n}", cross: "Reacție încrucișată posibilă ({a}): {n}", exempt: "{a}: {n}", not: "{a}: {n}" },
    en: { from: "Derived from {a}: {n}", maybe: "May be derived from {a}: {n}", cross: "Possible cross-reaction ({a}): {n}", exempt: "{a}: {n}", not: "{a}: {n}" }
  };
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  // o singură expresie per listă de termeni (cei mai lungi primii), cu limite de cuvânt
  function termRx(terms) {
    var t = terms.filter(Boolean).slice().sort(function (a, b) { return b.length - a.length; }).map(esc);
    return t.length ? new RegExp("(^|[^a-z0-9])(" + t.join("|") + ")(?=[^a-z0-9]|$)", "g") : null;
  }
  function compileAllergens(list) {
    return list.map(function (a) {
      var w = a.w.map(norm), not = (a.not || []).map(norm), exc = (a.exc || []).map(norm);
      return { k: a.k, grp: a.grp || "UE", n: a.n, n_en: a.n_en, jur: a.jur || ["UE", "UK"], src: a, rx: termRx(w), notRx: termRx(not), excRx: termRx(exc) };
    });
  }
  // textul pregătit pentru căutare: fără declarațiile de absență („fără gluten”, „lactose-free”)
  function prep(text) {
    var t = " " + norm(text) + " ";
    t = t.replace(/ (fara|without|free from|sans|senza|ohne) (de )?[a-z]+( si [a-z]+)?/g, " # ").replace(/ [a-z]+[ -]free /g, " # ");
    return t;
  }
  function tracesCut(t) { var m = /(poate contine|poate sa contina|urme de|may contain|traces of)/.exec(t); return m ? m.index : t.length; }
  function blank(t, rx) { if (!rx) return t; rx.lastIndex = 0; return t.replace(rx, function (m, pre) { return pre + " # "; }); }

  function buildIndex(data) {
    var byKey = {}, byId = {}, aliases = [], families = {};
    data.items.forEach(function (it) {
      byId[it.id] = it;
      it.keys.forEach(function (k) {
        byKey[k] = it;
        var root = k.replace(/[a-z]$/, "").replace(/^e/, "");
        (families[root] = families[root] || []).push(it);
      });
      it.aliases.forEach(function (a) { aliases.push({ a: a, id: it.id, words: a.split(" ").length }); });
    });
    aliases.sort(function (x, y) { return y.a.length - x.a.length; });
    var src = data.allergens && data.allergens.length ? data.allergens : ALLERGENS.map(function (a) { return { k: a.k, grp: "UE", n: a.n, n_en: a.n_en, w: a.w, not: NOT_ALLERGEN, jur: ["UE", "UK"] }; });
    var allergens = compileAllergens(src), alByKey = {}, disp = {};
    function addDisp(l) { (l || []).forEach(function (x) { var d = String(x).split("|")[0].trim(), k = norm(d); if (k && !disp[k]) disp[k] = d; }); }
    allergens.forEach(function (a) { alByKey[a.k] = a; addDisp(a.src.wd); addDisp(a.src.excd); });
    Object.keys(data.conditions || {}).forEach(function (k) { addDisp(data.conditions[k].td); });
    var condRx = {};
    Object.keys(data.conditions || {}).forEach(function (k) {
      var c = data.conditions[k]; if (!c.terms || !c.terms.length) return;
      var sev = {}; c.terms.forEach(function (x) { if (!(x.t in sev)) sev[x.t] = x.s; });
      condRx[k] = { rx: termRx(Object.keys(sev)), sev: sev, notRx: termRx(c.not || []), nul: (c.nul || []).map(function (p) { return " " + p + " "; }) };
    });
    return { data: data, byKey: byKey, byId: byId, aliases: aliases, families: families, allergens: allergens, alByKey: alByKey, condRx: condRx, disp: disp };
  }

  // coduri E: tolerante la erori OCR (O->0, l/I->1) și la separatori
  function findCodes(nm, idx) {
    var t = nm.t, out = [];
    var re = /(^|[^a-z0-9])e\s?-?\s?([0-9oil]{3,4})(?:([a-h])(?![a-z0-9]))?(?![0-9])/g, m;
    [re].forEach(function (rx) {
      rx.lastIndex = 0;
      while ((m = rx.exec(t))) {
        var digits = m[2].replace(/o/g, "0").replace(/[il]/g, "1");
        if (!/^\d+$/.test(digits) || !/\d/.test(m[2])) continue;
        var start = m.index + m[1].length, end = rx.lastIndex;
        var k = "e" + digits + (m[3] || ""), it = idx.byKey[k], partial = false;
        if (!it) {
          it = idx.byKey["e" + digits];
          if (!it && idx.families[digits]) { // cod incomplet (ex. E150): cel mai sever din familie
            it = idx.families[digits].slice().sort(function (a, b) { return b.cat.length - a.cat.length; })[0];
            partial = true;
          }
        }
        out.push({ start: start, end: end, raw: "E" + digits + (m[3] || ""), item: it || null, partial: partial });
      }
    });
    // cod rupt de OCR printr-un spațiu („E41 2”, „E 16 0a”): se unește doar dacă rezultatul există
    var re2 = /(^|[^a-z0-9])e\s?-?\s?(\d{2})\s(\d{1,2})([a-h])?(?![0-9a-z])/g;
    while ((m = re2.exec(t))) {
      var k2 = "e" + m[2] + m[3] + (m[4] || ""), it2 = idx.byKey[k2] || idx.byKey["e" + m[2] + m[3]];
      if (it2) out.push({ start: m.index + m[1].length, end: re2.lastIndex, raw: "E" + m[2] + m[3] + (m[4] || ""), item: it2, partial: false });
    }
    return out;
  }

  function findAliases(nm, idx, taken) {
    var t = nm.t, out = [];
    function free(s, e) { for (var i = s; i < e; i++) if (taken[i]) return false; return true; }
    function take(s, e) { for (var i = s; i < e; i++) taken[i] = 1; }
    idx.aliases.forEach(function (al) {
      var from = 0, p;
      while ((p = t.indexOf(al.a, from)) !== -1) {
        var e = p + al.a.length;
        if (isB(t, p - 1) && isB(t, e) && free(p, e)) { take(p, e); out.push({ start: p, end: e, item: idx.byId[al.id], via: "nume", raw: al.a }); }
        from = p + 1;
      }
    });
    // potriviri aproximative (erori de citire) pentru denumiri lungi
    var tokens = [], rx = /[a-z0-9%'\-]+/g, m;
    while ((m = rx.exec(t))) tokens.push({ w: m[0], s: m.index, e: rx.lastIndex });
    idx.aliases.forEach(function (al) {
      if (al.a.length < 8) return;
      var max = al.a.length >= 14 ? 2 : 1;
      for (var i = 0; i + al.words <= tokens.length; i++) {
        var s = tokens[i].s, e = tokens[i + al.words - 1].e;
        if (!free(s, e)) continue;
        var cand = t.slice(s, e);
        if (cand[0] !== al.a[0]) continue;
        if (lev(cand, al.a, max) <= max) { take(s, e); out.push({ start: s, end: e, item: idx.byId[al.id], via: "aproximativ", raw: cand }); }
      }
    });
    return out;
  }

  function splitIngredients(text) {
    var src = String(text || ""), low = norm(src);
    var startRaw = 0, m = /ingrediente|ingredients|compozitie|zutaten|ingredienti/.exec(low);
    if (m) {
      var nm = normMap(src); startRaw = nm.map[m.index + m[0].length] || 0;
      var colon = src.indexOf(":", startRaw); if (colon !== -1 && colon - startRaw < 4) startRaw = colon + 1;
    }
    var endRaw = src.length, nmAll = normMap(src);
    var stop = /(poate contine|poate sa contina|may contain|a se pastra|valori nutritionale|declaratie nutritionala|valoare energetica|nutrition|a se consuma|termen de valabilitate|produs in|fabricat de|ambalat in)/g, sm;
    while ((sm = stop.exec(nmAll.t))) { var rawPos = nmAll.map[sm.index]; if (rawPos > startRaw) { endRaw = rawPos; break; } }
    var items = [], depth = 0, cur = "", curStart = startRaw;
    for (var i = startRaw; i < endRaw; i++) {
      var c = src[i];
      if (c === "(" || c === "[") depth++;
      if (c === ")" || c === "]") depth = Math.max(0, depth - 1);
      var isSep = depth === 0 && (c === "," || c === ";" || (c === "." && (i + 1 >= endRaw || /\s/.test(src[i + 1] || "")) && !/\d/.test(src[i + 1] || "")));
      if (isSep) { if (cur.trim()) items.push({ text: cur.trim(), start: curStart, end: i }); cur = ""; curStart = i + 1; }
      else cur += c;
    }
    if (cur.trim()) items.push({ text: cur.trim().replace(/[.\s]+$/, ""), start: curStart, end: endRaw });
    return items.filter(function (x) { return x.text.length > 1 && x.text.length < 220; });
  }

  // alergeni: termeni + denumiri ascunse, excluderi per alergen („unt de cacao” nu e lapte), excepții legale („sirop de glucoză din grâu”)
  function detectAllergens(text, idx) {
    var list = idx && idx.allergens ? idx.allergens : (DEFAULT_AL = DEFAULT_AL || compileAllergens(ALLERGENS.map(function (a) { return { k: a.k, n: a.n, n_en: a.n_en, w: a.w, not: NOT_ALLERGEN }; })));
    var base = prep(text), found = {}, exempt = [];
    list.forEach(function (al) {
      var t = blank(base, al.notRx);
      if (al.excRx) {
        al.excRx.lastIndex = 0;
        t = t.replace(al.excRx, function (m, pre, w) { var wd = (idx && idx.disp && idx.disp[w]) || w; if (!exempt.some(function (e) { return e.key === al.k && e.word === wd; })) exempt.push({ key: al.k, name: al.n, name_en: al.n_en, word: wd }); return pre + " # "; });
      }
      if (!al.rx) return;
      var cut = tracesCut(t), m; al.rx.lastIndex = 0;
      while ((m = al.rx.exec(t))) {
        var traces = m.index >= cut, prev = found[al.k];
        if (!prev || (prev.traces && !traces)) found[al.k] = { key: al.k, name: al.n, name_en: al.n_en, traces: traces, word: (idx && idx.disp && idx.disp[m[2]]) || m[2] };
      }
    });
    var codes = norm(text).replace(/\s/g, ""), sul = idx && idx.alByKey ? idx.alByKey.sulfiti : list.filter(function (a) { return a.k === "sulfiti"; })[0];
    if (sul && !found.sulfiti && SULFITE_CODES.some(function (c) { return codes.indexOf(c) !== -1; }))
      found.sulfiti = { key: "sulfiti", name: sul.n, name_en: sul.n_en, traces: false, word: "E 220–228" };
    var out = Object.keys(found).map(function (k) { return found[k]; });
    out.exempt = exempt;
    return out;
  }
  var DEFAULT_AL = null;

  // afecțiuni declanșate de ingrediente (nu doar de coduri E): „carne de porc” → alfa-gal, „miere” → intoleranță la fructoză
  function detectConditions(text, idx, conds, lang) {
    var hits = [], raw = " " + norm(text) + " ", base = prep(text);
    conds.forEach(function (c) {
      var cr = idx.condRx && idx.condRx[c], cd = idx.data.conditions && idx.data.conditions[c];
      if (!cr || !cd) return;
      if (cr.nul.some(function (p) { return raw.indexOf(p) !== -1; })) { hits.push({ cond: c, sev: "i", annulled: true, why: lang === "en" ? cd.nul_txt_en : cd.nul_txt, words: [] }); return; }
      var t = blank(base, cr.notRx), cut = tracesCut(t), m, sev = null, words = [], traces = true;
      cr.rx.lastIndex = 0;
      while ((m = cr.rx.exec(t))) {
        var w = m[2], s = cr.sev[w], tr = m.index >= cut;
        if (tr && s === "r") s = "y";
        var wd = (idx.disp && idx.disp[w]) || w; if (words.indexOf(wd) === -1) words.push(wd);
        if (!tr) traces = false;
        sev = sev ? (RANK[s] > RANK[sev] ? s : sev) : s;
      }
      if (sev) hits.push({ cond: c, sev: sev, traces: traces, why: lang === "en" ? cd.why_en : cd.why, words: words.slice(0, 6) });
    });
    return hits;
  }

  function status(item, jur, today, lang) {
    lang = lang === "en" ? "en" : "ro";
    var J = JUR[jur] || JUR.UE, M = MSG[lang], JN = JNAMES[lang], reasons = [], sev = "g";
    function note(b) { return lang === "en" ? (b.note_en || b.note) : b.note; }
    if (item.adulterant) return { sev: "r", reasons: [M.adult] };
    var active = [], soon = [], elsewhere = [];
    item.bans.forEach(function (b) {
      var here = J.applies.indexOf(b.j) !== -1;
      if (here && (!b.from || b.from <= today)) active.push(b);
      else if (here) soon.push(b);
      else elsewhere.push(b);
    });
    var others = function () { return uniq(elsewhere.map(function (b) { return JN[b.j]; })).join(", "); };
    if (active.length) { sev = "r"; active.forEach(function (b) { reasons.push(fill(M.banned, { j: JN[b.j], n: note(b) })); }); }
    else if (soon.length) { sev = "y"; soon.forEach(function (b) { reasons.push(fill(M.soon, { j: JN[b.j], d: fmtDate(b.from), n: note(b) })); }); }
    if (!active.length) {
      if (item.cat === "III") { sev = "y"; if (elsewhere.length) reasons.push(fill(M.elsewhere, { j: jname(J, lang), l: others() })); else { var st = F(item, "statut", lang); reasons.push(st.length > 230 ? st.slice(0, 227) + "…" : st); } }
      else if (item.cat === "II") { sev = "y"; reasons.push(firstClause(F(item, "risc", lang))); if (elsewhere.length) reasons.push(fill(M.notin, { l: others() })); }
      else if (!reasons.length) reasons.push(M.fav);
    }
    return { sev: sev, reasons: reasons };
  }

  function firstClause(s) { var x = String(s).split(/;|\. /)[0]; return x.length > 160 ? x.slice(0, 157) + "…" : x; }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function fmtDate(iso) { var p = String(iso).split("-"); return p[2] + "." + p[1] + "." + p[0]; }
  function worst(a, b) { return RANK[b] > RANK[a] ? b : a; }

  function analyze(text, idx, profile, extraCodes) {
    profile = profile || {};
    var jur = profile.jur || "UE", today = profile.today || "2026-12-04", lang = profile.lang === "en" ? "en" : "ro";
    var conds = profile.conditions || [], allergies = profile.allergies || [];
    var nm = normMap(text), taken = new Array(nm.t.length);
    var codes = findCodes(nm, idx);
    codes.forEach(function (c) { for (var i = c.start; i < c.end; i++) taken[i] = 1; });
    var names = findAliases(nm, idx, taken);
    var hits = codes.filter(function (c) { return c.item; }).map(function (c) { return { start: c.start, end: c.end, item: c.item, via: c.partial ? "cod incomplet" : "cod", raw: c.raw }; }).concat(names);
    (extraCodes || []).forEach(function (x) {
      var k = norm(String(x.code).replace(/^[a-z]{2}:/i, "")).replace(/\s/g, ""), it = idx.byKey[k] || idx.byKey[k.replace(/(iv|v|i{1,3})$/, "")];
      if (it) hits.push({ start: -1, end: -1, item: it, via: x.src || "AI", raw: x.text || x.code });
    });
    var unknownCodes = uniq(codes.filter(function (c) { return !c.item; }).map(function (c) { return c.raw; }));

    var byItem = {};
    hits.forEach(function (h) {
      var id = h.item.id, e = byItem[id];
      if (!e) e = byItem[id] = { item: h.item, via: [], raws: [], spans: [] };
      if (e.via.indexOf(h.via) === -1) e.via.push(h.via);
      if (e.raws.indexOf(h.raw) === -1) e.raws.push(h.raw);
      if (h.start >= 0) e.spans.push([nm.map[h.start], nm.map[h.end - 1] + 1]);
    });

    var allergens = detectAllergens(text, idx), exempt = allergens.exempt || [];
    var ajur = AJUR[jur] || "UE", AM = AMSG[lang];
    allergens.forEach(function (a) { var al = idx.alByKey && idx.alByKey[a.key]; a.mandatory = !!(al && al.jur.indexOf(ajur) !== -1); a.grp = al ? al.grp : "UE"; });
    var direct = {}; allergens.forEach(function (a) { if (!a.traces) direct[a.key] = true; });
    var results = Object.keys(byItem).map(function (id) {
      var e = byItem[id], st = status(e.item, jur, today, lang), personal = [];
      conds.forEach(function (c) {
        if (e.item.cond.indexOf(c) !== -1 && idx.data.conditions[c]) {
          var cd = idx.data.conditions[c], s = (e.item.condSev && e.item.condSev[c]) || cd.sev;
          personal.push({ cond: c, sev: s, why: lang === "en" ? cd.why_en : cd.why });
        }
      });
      // aditivi legați de alergenii aleși în profil (lecitină ← soia, lizozim ← ou, pectină ~ caju)
      (e.item.al || []).forEach(function (l) {
        if (allergies.indexOf(l.k) === -1) return;
        var al = idx.alByKey && idx.alByKey[l.k]; if (!al) return;
        var an = lang === "en" ? al.n_en : al.n, note = lang === "en" ? l.n_en : l.n, s, msg;
        if (l.tip === "derivat") { s = "r"; msg = AM.from; }
        else if (l.tip === "sursa") { if (direct[l.k]) return; s = al.jur.indexOf(ajur) !== -1 ? "i" : "y"; msg = AM.maybe; }
        else if (l.tip === "incrucisat") { s = "y"; msg = AM.cross; }
        else { s = "i"; msg = l.tip === "exceptat" ? AM.exempt : AM.not; }
        personal.push({ cond: "al:" + l.k, sev: s, why: fill(msg, { a: an, n: note }) });
      });
      var sev = st.sev;
      personal.forEach(function (p) { if (p.sev !== "i") sev = worst(sev, p.sev); });
      return { item: e.item, sev: sev, base: st.sev, reasons: st.reasons, personal: personal, via: e.via, raws: e.raws, spans: e.spans };
    });
    results.sort(function (a, b) { return RANK[b.sev] - RANK[a.sev] || (b.item.cat.length - a.item.cat.length) || a.item.cod.localeCompare(b.item.cod); });

    var allergyHits = allergens.filter(function (a) { return allergies.indexOf(a.key) !== -1; });
    var condHits = detectConditions(text, idx, conds, lang);
    // alergiile tale care NU sunt obligatoriu de declarat în jurisdicția aleasă (ex. muștarul în SUA)
    var notMandatory = allergies.map(function (k) { return idx.alByKey && idx.alByKey[k]; }).filter(function (al) { return al && al.jur.indexOf(ajur) === -1; })
      .map(function (al) { return { key: al.k, name: al.n, name_en: al.n_en }; });
    var verdict = "g";
    results.forEach(function (r) { verdict = worst(verdict, r.sev); });
    var baseVerdict = results.reduce(function (v, r) { return worst(v, r.base); }, "g");
    allergyHits.forEach(function (a) { verdict = worst(verdict, a.traces ? "y" : "r"); });
    condHits.forEach(function (h) { if (h.sev !== "i") verdict = worst(verdict, h.sev); });

    var ingredients = splitIngredients(text).map(function (ing) {
      var ids = results.filter(function (r) { return r.spans.some(function (s) { return s[0] < ing.end && s[1] > ing.start; }); }).map(function (r) { return r.item.id; });
      return { text: ing.text, ids: ids };
    });

    return {
      verdict: verdict, baseVerdict: baseVerdict, personal: verdict !== baseVerdict,
      jur: jur, jurName: jname(JUR[jur] || JUR.UE, lang), today: today, lang: lang,
      results: results, unknownCodes: unknownCodes, ingredients: ingredients,
      allergens: allergens, allergyHits: allergyHits, exempt: exempt, condHits: condHits, notMandatory: notMandatory,
      counts: { r: count(results, "r"), y: count(results, "y"), g: count(results, "g") },
      textLength: String(text || "").length
    };
  }
  function count(a, s) { return a.filter(function (r) { return r.sev === s; }).length; }

  return { F: F, jname: jname, norm: norm, buildIndex: buildIndex, analyze: analyze, splitIngredients: splitIngredients, detectAllergens: detectAllergens, detectConditions: detectConditions, status: status, JUR: JUR, AJUR: AJUR, ALLERGENS: ALLERGENS, lev: lev, fmtDate: fmtDate };
});
