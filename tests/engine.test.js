// Teste de regresie pentru motorul de analiză: node test.js
const E = require("../engine.js");
const data = require("../data.json");
const idx = E.buildIndex(data);
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log("FAIL:", name, extra !== undefined ? JSON.stringify(extra) : ""); } }
const codes = r => r.results.map(x => x.item.cod);
const A = (t, p) => E.analyze(t, idx, Object.assign({ jur: "UE", today: "2026-12-04" }, p || {}));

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
// 16. robustețe
ok("text gol", A("").verdict === "g");
ok("text uriaș rapid", (() => { const t0 = Date.now(); A("Ingrediente: " + "zahăr, apă, E330, lecitină, ".repeat(400)); return Date.now() - t0 < 1500; })());
ok("fără injectare HTML în date", !JSON.stringify(data).includes("<script"));
console.log(`\n${pass} trecute, ${fail} eșuate`);
process.exit(fail ? 1 : 0);
