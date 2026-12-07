// Teste de regresie pentru motorul de analiză: node test.js
const E = require("../engine.js");
const data = require("../data.json");
const idx = E.buildIndex(data);
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log("FAIL:", name, extra !== undefined ? JSON.stringify(extra) : ""); } }
const codes = r => r.results.map(x => x.item.cod);
const A = (t, p, x) => E.analyze(t, idx, Object.assign({ jur: "UE", today: "2026-12-04" }, p || {}), x);

// 1. coduri E simple și cu separatori / erori OCR
let r = A("Ingrediente: zahăr, apă, acidifiant: E330, conservant: E 211, colorant E-150d.");
ok("coduri simple", ["E 330", "E 211", "E 150d"].every(c => codes(r).includes(c)), codes(r));
ok("verdict galben (benzoat, caramel)", r.verdict === "y", r.verdict);
r = A("Ingrediente: zahar, E1O2, e 3 30");
ok("OCR O->0", codes(r).includes("E 102"), codes(r));
// 2. fals pozitive de evitat
r = A("Cafe 100% arabica, valori nutriționale: grăsimi 2 g, din care acizi grași saturați 0,5 g, sare 0,1 g");
ok("fără fals pozitive (cafe 100, acizi grași)", r.results.length === 0, codes(r));
r = A("Ingrediente: făină de amarant, nucă de cocos, unt de cacao, lapte de cocos");
ok("amarant boabe nu e E123", !codes(r).includes("E 123"), codes(r));
ok("nucă de cocos/unt de cacao nu sunt alergeni", !r.allergens.some(a => a.key === "nuci" || a.key === "lapte"), r.allergens);
// 3. denumiri fără cod
r = A("Ingredients: sugar, glucose syrup, titanium dioxide, soy lecithin, natural flavour");
ok("denumiri EN", codes(r).includes("E 171") && codes(r).includes("E 322"), codes(r));
ok("TiO2 roșu în UE", r.verdict === "r", r.verdict);
r = A("Ingredients: sugar, titanium dioxide", { jur: "SUA" });
ok("TiO2 galben în SUA", r.verdict === "y", r.verdict);
// 4. interdicții datate
r = A("Ingredients: sugar, corn syrup, Red 3, artificial flavor", { jur: "SUA", today: "2026-12-04" });
ok("Red 3 programat în SUA (galben)", r.verdict === "y", r.verdict);
r = A("Ingredients: sugar, Red 3", { jur: "SUA", today: "2027-02-01" });
ok("Red 3 interzis în SUA după 15.01.2027", r.verdict === "r", r.verdict);
r = A("enriched flour, potassium bromate, yeast", { jur: "SUA" });
ok("bromat permis federal => galben", r.verdict === "y", r.verdict);
r = A("enriched flour, potassium bromate, yeast", { jur: "CA", today: "2027-01-02" });
ok("bromat interzis California 2027 => roșu", r.verdict === "r", r.verdict);
r = A("Ingrediente: făină, bromat de potasiu");
ok("bromat interzis UE", r.verdict === "r", r.verdict);
// 5. diacritice și forme românești
r = A("Ingrediente: carne de porc 80%, apă, sare, stabilizatori: difosfați, trifosfați, antioxidant: ascorbat de sodiu, conservant: azotit de sodiu");
ok("forme RO (azotit, difosfați)", ["E 450", "E 451", "E 301", "E 250"].every(c => codes(r).includes(c)), codes(r));
// 6. profil personal
r = A("Ingrediente: apă, aromă, îndulcitori: aspartam, acesulfam K", { conditions: ["pku"] });
ok("aspartam roșu pentru fenilcetonurie", r.verdict === "r" && r.personal, { v: r.verdict, p: r.personal });
r = A("Ingrediente: apă, aspartam");
ok("aspartam galben fără profil", r.verdict === "y", r.verdict);
r = A("Ingrediente: făină de grâu, zahăr, ouă. Poate conține urme de arahide.", { allergies: ["arahide"] });
ok("urme de arahide => galben personal", r.verdict === "y" && r.allergyHits[0].traces, r.allergyHits);
r = A("Ingrediente: făină de grâu, zahăr, ouă, lapte praf", { allergies: ["lapte"] });
ok("lapte declarat + alergie => roșu", r.verdict === "r", r.verdict);
// 7. adulteranți
r = A("chilli powder, Sudan IV", { jur: "SUA" });
ok("Sudan roșu peste tot", r.verdict === "r", r.verdict);
// 8. potrivire aproximativă (OCR)
r = A("Ingrediente: zahar, glutamat monosdic, carboximetilceluloze");
ok("fuzzy glutamat / CMC", codes(r).includes("E 621") && codes(r).includes("E 466"), codes(r));
// 9. cod incomplet și necunoscut
r = A("colorant E150, E 999, E 9999");
ok("E150 => familie (cel mai sever)", codes(r).some(c => c.startsWith("E 150")), codes(r));
ok("cod necunoscut raportat", r.unknownCodes.includes("E9999"), r.unknownCodes);
// 10. ingrediente împărțite corect (paranteze)
r = A("Ingrediente: ciocolată (zahăr, unt de cacao, emulgator: lecitină din soia), alune 12%, sirop de glucoză.");
ok("ingrediente top-level", r.ingredients.length === 3, r.ingredients.map(i => i.text));
ok("lecitina legată de ciocolată", r.ingredients[0].ids.length === 1, r.ingredients[0]);
ok("alergeni: soia, nuci", ["soia", "nuci"].every(k => r.allergens.some(a => a.key === k)), r.allergens.map(a => a.key));
// 11. PHO și sulfiți ca alergen
r = A("Ingrediente: ulei vegetal parțial hidrogenat, vin, conservant: metabisulfit de potasiu", { jur: "SUA" });
ok("PHO roșu în SUA", r.verdict === "r", r.verdict);
ok("sulfiți detectați ca alergen", r.allergens.some(a => a.key === "sulfiti"), r.allergens);
// 12. coduri AI validate
r = E.analyze("Zutaten: Zucker, Emulgator", idx, { jur: "UE" }, [{ code: "E322", text: "Emulgator" }, { code: "E7777", text: "x" }]);
ok("cod AI acceptat doar dacă există", codes(r).length === 1 && r.results[0].via.includes("AI"), codes(r));
// 13. engleză
r = A("Ingredients: sugar, titanium dioxide, aspartame", { lang: "en" });
ok("motive în engleză", /Banned/.test(r.results[0].reasons[0]) && r.jurName === "EU / Romania", r.results[0].reasons);
ok("risc în engleză pentru cat. II", r.results.some(x => /phenylketonuria|Contraindicated/.test(x.reasons[0])), r.results.map(x => x.reasons));
ok("alergen cu nume englez", E.detectAllergens("milk powder")[0].name_en === "Milk (including lactose)");
// 14. etichete reale fotografiate (4.12.2026) — set de regresie
const REAL = [
  ["smântână de gătit RO", "Ingrediente: apă, grăsime de palmier și ulei de floarea-soarelui în proporții variabile, zer praf, amidon, maltodextrină, stabilizatori: E412, E410; emulsifiant: lecitina de soia, corector de aciditate: E339, colorant: E160a. Poate conține urme de arahide.", "y", ["E 339", "E 160a", "E 322", "E 410", "E 412"], ["arahide*", "soia", "lapte"]],
  ["smântână de gătit EN", "Ingredients: water, palm fat and sunflower oil in variable proportions, buttermilk powder, starch, maltodextrin, stabilizers: E412, E410; emulsifier: soya lecithin, acidity regulator: E339, colouring agent: E160a. May contain traces of peanuts.", "y", ["E 339", "E 160a", "E 322", "E 410", "E 412"], ["arahide*", "soia", "lapte"]],
  ["saleuri", "Ingrediente: făină de grâu, 28% unt, 10% brânză, drojdie, sare, lapte praf degresat, făină din malț de orz, zahăr.", "g", [], ["gluten", "lapte"]],
  ["suc mere-vișine", "INGREDIENTE: 80% suc de mere cu pulpă, 20% suc de vișine.", "g", [], []],
  ["muștar", "Ingrediente: apă, semințe de muștar (20%), oțet din vin, sare, condimente, îndulcitor (zaharină), betacaroten.", "y", ["E 954", "E 160a"], ["mustar"]],
  ["ciocolată", "Ingrediente: zahăr, masă de cacao, unt de cacao, emulsifiant: lecitine; extract de vanilie. Poate conține urme de cereale care conțin gluten, soia, lapte, fructe cu coajă lemnoasă și arahide.", "g", ["E 322"], ["gluten*", "soia*", "lapte*", "nuci*", "arahide*"]]
];
REAL.forEach(([n, txt, v, cs, al]) => {
  const x = A(txt), got = x.allergens.map(a => a.key + (a.traces ? "*" : "")).sort();
  ok("real: " + n + " verdict", x.verdict === v, x.verdict);
  ok("real: " + n + " substanțe", JSON.stringify(codes(x).sort()) === JSON.stringify(cs.slice().sort()), codes(x));
  ok("real: " + n + " alergeni", JSON.stringify(got) === JSON.stringify(al.slice().sort()), got);
});
// 15. erori OCR reale (Tesseract, 4.12.2026)
r = A("Produs pentru gatit. Fără gluten. Ingrediente: apa, zer praf, stabilizatori: E41 2, E410; emulsifiant: lecitina de soia. Poate contine urme de arahide.");
ok("„Fără gluten” nu e alergen", !r.allergens.some(a => a.key === "gluten"), r.allergens.map(a => a.key));
ok("cod rupt E41 2 -> E 412", codes(r).includes("E 412"), codes(r));
ok("gluten-free EN", !A("Ingredients: rice, salt. Gluten-free.").allergens.some(a => a.key === "gluten"));
ok("fructe cu coajă (OCR „lemnoasd”)", A("Poate conține urme de lapte, fructe cu coajă lemnoasd și arahide.").allergens.some(a => a.key === "nuci" && a.traces));
ok("E330 2% nu devine alt cod", JSON.stringify(codes(A("acid citric E330 2%"))) === JSON.stringify(["E 330"]), codes(A("acid citric E330 2%")));
// 17. alergeni 1.1.0: denumiri ascunse, excluderi per alergen, excepții legale, jurisdicții
const alk = r => r.allergens.map(a => a.key);
r = A("Ingrediente: făină de grâu, unt de arahide, zer praf, cașcaval, tahini, cușcuș");
ok("denumiri ascunse (zer, cașcaval, tahini, cușcuș)", ["gluten", "arahide", "lapte", "susan"].every(k => alk(r).includes(k)), alk(r));
ok("unt de arahide = arahide, nu lapte (doar prin zer/cașcaval)", alk(r).includes("arahide"), alk(r));
r = A("Ingrediente: zahăr, peanut butter, cocoa butter");
ok("peanut butter → arahide, nu lapte", alk(r).includes("arahide") && !alk(r).includes("lapte"), alk(r));
r = A("Ingrediente: apă, sirop de glucoză din grâu, dextroză din grâu, sare");
ok("sirop de glucoză din grâu = exceptat, nu gluten", !alk(r).includes("gluten") && r.exempt.some(e => e.key === "gluten"), { a: alk(r), e: r.exempt });
r = A("Ingrediente: alune de pământ prăjite, sare");
ok("alune de pământ = arahide, nu fructe cu coajă", alk(r).includes("arahide") && !alk(r).includes("nuci"), alk(r));
r = A("Ingrediente: ulei de soia complet rafinat, sare");
ok("ulei de soia complet rafinat = exceptat", !alk(r).includes("soia") && r.exempt.some(e => e.key === "soia"), alk(r));
r = A("Ingrediente: făină de grâu, muștar", { jur: "SUA", allergies: ["mustar"] });
ok("muștarul nu e obligatoriu în SUA (avertisment)", r.notMandatory.some(x => x.key === "mustar"), r.notMandatory);
ok("muștar detectat → interzis pentru tine", r.verdict === "r", r.verdict);
ok("obligativitate pe jurisdicție", r.allergens.find(a => a.key === "mustar").mandatory === false && r.allergens.find(a => a.key === "gluten").mandatory === true);
r = A("Ingrediente: pudră de larve de Tenebrio molitor (viermi de făină), sare", { allergies: ["insecte"] });
ok("insecte detectate", alk(r).includes("insecte") && r.verdict === "r", alk(r));
// 18. aditivi legați de alergeni
r = A("Ingrediente: zahăr, emulsifiant: E322", { allergies: ["soia"] });
ok("E322 + alergie soia în UE → informativ", r.results[0].personal.some(p => p.cond === "al:soia" && p.sev === "i") && r.verdict !== "r", r.results[0].personal);
r = A("Ingredients: sugar, emulsifier: E322", { allergies: ["soia"], jur: "IND" });
ok("E322 + alergie soia (IND, soia obligatorie) → informativ", r.results[0].personal.some(p => p.cond === "al:soia" && p.sev === "i"));
r = A("Ingrediente: lapte, cheag, sare, conservant: lizozim (E1105)", { allergies: ["oua"] });
ok("E1105 lizozim + alergie ou → roșu", r.verdict === "r", r.verdict);
r = A("Ingrediente: zahăr, gelifiant: pectine", { allergies: ["nuci"] });
ok("pectină + alergie fructe cu coajă → galben (încrucișat)", r.verdict === "y" && r.results[0].personal.some(p => p.cond === "al:nuci"), r.results[0].personal);
r = A("Ingrediente: iaurt, colorant: carmin", { allergies: ["carmin"] });
ok("carmin + alergie coșenilă → roșu", r.verdict === "r", r.verdict);
r = A("Ingrediente: carne de pui, acid lactic, lactat de sodiu", { allergies: ["lapte"] });
ok("acid lactic / lactat nu sunt lapte", !alk(r).includes("lapte") && r.verdict !== "r", { a: alk(r), v: r.verdict });
// 19. afecțiuni pe ingrediente
const ch = (r, c) => r.condHits.find(h => h.cond === c);
r = A("Ingrediente: carne de porc 80%, sare, condimente", { conditions: ["alfagal"] });
ok("alfa-gal: carne de porc → roșu", ch(r, "alfagal") && ch(r, "alfagal").sev === "r" && r.verdict === "r", r.condHits);
r = A("Ingrediente: piept de pui, unt de cacao, sare", { conditions: ["alfagal"] });
ok("alfa-gal: pui + unt de cacao → nimic", !ch(r, "alfagal"), r.condHits);
r = A("Ingrediente: iaurt, zahăr, caragenan", { conditions: ["alfagal"] });
ok("alfa-gal: caragenan → galben", r.results.some(x => x.item.cod === "E 407" && x.personal.some(p => p.cond === "alfagal" && p.sev === "y")));
r = A("Ingrediente: apă, sirop de glucoză-fructoză, sorbitol", { conditions: ["ifh"] });
ok("IFH: sirop glucoză-fructoză + sorbitol → roșu", r.verdict === "r" && ch(r, "ifh").sev === "r", r.condHits);
r = A("Ingrediente: suc de mere 100%", { conditions: ["ifh"] });
ok("IFH: suc → galben", ch(r, "ifh") && ch(r, "ifh").sev === "y", r.condHits);
r = A("Ingrediente: fulgi de ovăz 100%", { conditions: ["celiachie"] });
ok("celiachie: ovăz → galben", ch(r, "celiachie").sev === "y", r.condHits);
r = A("Ingrediente: făină de grâu, apă, drojdie", { conditions: ["celiachie"] });
ok("celiachie: grâu → roșu", ch(r, "celiachie").sev === "r" && r.verdict === "r");
r = A("Biscuiți fără gluten. Ingrediente: făină de orez, amidon de porumb, zahăr", { conditions: ["celiachie"] });
ok("celiachie: „fără gluten” → informativ", ch(r, "celiachie") && ch(r, "celiachie").annulled && r.verdict === "g", r.condHits);
r = A("Ingrediente: apă, sirop de glucoză din grâu", { conditions: ["celiachie"] });
ok("celiachie: sirop de glucoză din grâu nu declanșează", !ch(r, "celiachie"), r.condHits);
r = A("Lapte UHT fără lactoză. Ingrediente: lapte, enzimă lactază", { conditions: ["lactoza"] });
ok("lactoză: lapte fără lactoză → informativ", ch(r, "lactoza").annulled && r.verdict === "g", r.condHits);
r = A("Ingrediente: lapte, smântână", { conditions: ["lactoza"] });
ok("lactoză: lapte → galben", ch(r, "lactoza").sev === "y" && r.verdict === "y");
r = A("Ingrediente: făină de bob, condimente", { conditions: ["g6pd"] });
ok("G6PD: bob → roșu", ch(r, "g6pd").sev === "r");
r = A("Ingrediente: cafea, bob de cafea", { conditions: ["g6pd"] });
ok("G6PD: bob de cafea nu declanșează", !ch(r, "g6pd"), r.condHits);
r = A("Ingrediente: zahăr, E466", { conditions: ["intestin"] });
ok("BII: CMC → galben", r.results[0].personal.some(p => p.cond === "intestin"));
r = A("Ingrediente: suc de mere, morcov", { conditions: ["polen"] });
ok("polen: informativ, nu schimbă verdictul", ch(r, "polen").sev === "i" && r.verdict === "g", r.condHits);
r = A("Ingrediente: faina, zahar. Poate conține urme de grâu.", { conditions: ["celiachie"] });
ok("celiachie: urme de grâu → galben", ch(r, "celiachie").sev === "y" && ch(r, "celiachie").traces, r.condHits);
ok("toate afecțiunile au nume RO și EN", Object.values(data.conditions).every(c => c.n && c.n_en && c.why && c.why_en));
ok("toți alergenii au surse", data.allergens.every(a => a.refs.length && a.refs.every(n => data.sources[n])));
// 20. coduri primite din Open Food Facts (1.2)
r = A("Ingrediente: zahăr, cacao", {}, [{ code: "en:e322i", text: "Open Food Facts", src: "OFF" }, { code: "e471", src: "OFF" }, { code: "en:e999999", src: "OFF" }]);
ok("cod OFF „en:e322i” → E 322", r.results.some(x => x.item.cod === "E 322" && x.via.includes("OFF")), r.results.map(x => x.item.cod));
ok("cod OFF „e471” recunoscut, cod inexistent ignorat", r.results.some(x => x.item.cod === "E 471") && r.results.length === 2);
r = A("Ingrediente: zahăr, emulsifiant E322", {}, [{ code: "en:e322", src: "OFF" }]);
ok("același aditiv din text și din OFF → o singură fișă", r.results.filter(x => x.item.cod === "E 322").length === 1 && r.results[0].via.includes("cod"));
// 16. robustețe
ok("text gol", A("").verdict === "g");
ok("text uriaș rapid", (() => { const t0 = Date.now(); A("Ingrediente: " + "zahăr, apă, E330, lecitină, ".repeat(400)); return Date.now() - t0 < 1500; })());
ok("fără injectare HTML în date", !JSON.stringify(data).includes("<script"));
console.log(`\n${pass} trecute, ${fail} eșuate`);
process.exit(fail ? 1 : 0);
