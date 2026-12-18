/* Translation fidelity checks for training modules (demo). Three synthetic master modules (kitchen, cleaning,
   job site), translations into four languages with a back-translation per unit, and checks that compare every
   translated unit with the master: quantities and units exactly, product names verbatim, warning signal words,
   step order, and changed meaning in the back-translation. All modules, products and translations are invented;
   the non-English text was written for this demo and is not native-checked. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- Master modules (English, synthetic; numbers are illustrative, not food-safety or product guidance) ----
  const MASTER = [
    { id: "K-12", area: "Kitchen", title: "Cooling cooked rice", units: [
      ["W1", "warning", "WARNING: Never leave cooked rice at room temperature for more than 1 h."],
      ["S1", "step", "Spread the rice in trays no deeper than 5 cm."],
      ["S2", "step", "Cool the trays to below 8 °C within 90 min."],
      ["S3", "step", "Cover, label with the date and store at 3 °C or below for up to 24 h."],
      ["S4", "step", "Reheat only once, to at least 75 °C in the core."]] },
    { id: "CL-04", area: "Cleaning", title: "Diluting Klarvo SR-20 floor disinfectant", units: [
      ["W1", "warning", "DANGER: Never mix Klarvo SR-20 with chlorine products. Toxic gas can form."],
      ["S1", "step", "Put on gloves and safety glasses."],
      ["S2", "step", "Fill the bucket with 5 l of cold water first."],
      ["S3", "step", "Add 25 ml of Klarvo SR-20 per 1 l of water (2.5 %)."],
      ["S4", "step", "Leave the solution on the floor for 5 min, then wipe dry."]] },
    { id: "JS-31", area: "Job site", title: "Setting a Brakmo TX-8 anchor", units: [
      ["W1", "warning", "WARNING: Wear eye protection when drilling and cleaning the hole."],
      ["S1", "step", "Drill a hole 10 mm wide and 80 mm deep."],
      ["S2", "step", "Blow out the hole twice, brush it, then blow it out again."],
      ["S3", "step", "Insert the Brakmo TX-8 anchor and wait 30 min at 20 °C before loading."],
      ["S4", "step", "Tighten the nut to 40 Nm with a torque wrench."]] },
  ].map((m) => ({ ...m, units: m.units.map(([id, kind, text]) => ({ id, kind, text })) }));
  const GLOSSARY = ["Klarvo SR-20", "Brakmo TX-8"]; // product names: never translated, never reformatted

  // ---- Translations: [translated text, back-translation into English], one pair per master unit, in delivered order ----
  const LANGS = { de: "German", fr: "French", it: "Italian", es: "Spanish" };
  const SAMPLE = {
    de: {
      "K-12": [
        ["WARNUNG: Gekochten Reis nie länger als 1 Std. bei Raumtemperatur stehen lassen.", "WARNING: Never leave cooked rice at room temperature for longer than 1 h."],
        ["Den Reis in Schalen verteilen, höchstens 5 cm hoch.", "Spread the rice in trays, at most 5 cm high."],
        ["Die Schalen innerhalb von 90 Minuten auf unter 8 °C abkühlen.", "Cool the trays to below 8 °C within 90 minutes."],
        ["Abdecken, mit Datum beschriften und bei höchstens 3 °C bis zu 24 h lagern.", "Cover, label with the date and store at 3 °C at most for up to 24 h."],
        ["Nur einmal aufwärmen, im Kern auf mindestens 75 °C.", "Reheat only once, in the core to at least 75 °C."]],
      "CL-04": [
        ["GEFAHR: Klarvo SR-20 nie mit Chlorprodukten mischen. Es kann giftiges Gas entstehen.", "DANGER: Never mix Klarvo SR-20 with chlorine products. Toxic gas can form."],
        ["Handschuhe und Schutzbrille anziehen.", "Put on gloves and safety glasses."],
        ["Zuerst den Eimer mit 5 l kaltem Wasser füllen.", "First fill the bucket with 5 l of cold water."],
        ["25 ml Klarvo SR-20 pro 1 l Wasser zugeben (2,5 %).", "Add 25 ml of Klarvo SR-20 per 1 l of water (2.5 %)."],
        ["Die Lösung 5 Min. auf dem Boden einwirken lassen, dann trocken wischen.", "Let the solution work on the floor for 5 min, then wipe dry."]],
      "JS-31": [
        ["VORSICHT: Beim Bohren und Reinigen des Bohrlochs eine Schutzbrille tragen.", "CAUTION: Wear safety glasses when drilling and cleaning the drill hole."],
        ["Ein Loch mit 10 mm Durchmesser und 80 mm Tiefe bohren.", "Drill a hole with 10 mm diameter and 80 mm depth."],
        ["Das Loch zweimal ausblasen, ausbürsten und erneut ausblasen.", "Blow out the hole twice, brush it out and blow it out again."],
        ["Den Anker Brakmo TX-8 einsetzen und vor dem Belasten 30 Min. bei 20 °C warten.", "Insert the Brakmo TX-8 anchor and wait 30 min at 20 °C before loading."],
        ["Die Mutter mit einem Drehmomentschlüssel auf 45 Nm anziehen.", "Tighten the nut to 45 Nm with a torque wrench."]],
    },
    fr: {
      "K-12": [
        ["AVERTISSEMENT : Ne laissez jamais le riz cuit à température ambiante plus de 1 h.", "WARNING: Never leave cooked rice at room temperature for more than 1 h."],
        ["Étalez le riz dans des bacs, sur 5 cm d'épaisseur au maximum.", "Spread the rice in trays, 5 cm thick at most."],
        ["Refroidissez les bacs à moins de 8 °C en 90 min.", "Cool the trays to below 8 °C in 90 min."],
        ["Couvrez, étiquetez avec la date et conservez à 3 °C ou moins pendant 24 h au maximum.", "Cover, label with the date and keep at 3 °C or less for 24 h at most."],
        ["Réchauffez une seule fois, à au moins 75 °F à cœur.", "Reheat only once, to at least 75 °F in the core."]],
      "CL-04": [
        ["DANGER : Évitez de mélanger Klarvo SR-20 avec des produits chlorés. Un gaz toxique peut se former.", "DANGER: Avoid mixing Klarvo SR-20 with chlorine products. A toxic gas can form."],
        ["Mettez des gants et des lunettes de protection.", "Put on gloves and protective glasses."],
        ["Remplissez d'abord le seau avec 5 L d'eau froide.", "First fill the bucket with 5 L of cold water."],
        ["Ajoutez 25 ml de Klarvo SR-20 pour 1 l d'eau (2,5 %).", "Add 25 ml of Klarvo SR-20 for 1 l of water (2.5 %)."],
        ["Laissez agir la solution 5 min sur le sol, puis essuyez à sec.", "Let the solution act on the floor for 5 min, then wipe dry."]],
      "JS-31": [
        ["AVERTISSEMENT : Portez des lunettes de protection pour percer et nettoyer le trou.", "WARNING: Wear protective glasses to drill and clean the hole."],
        ["Percez un trou de 10 mm de diamètre et de 80 mm de profondeur.", "Drill a hole 10 mm in diameter and 80 mm deep."],
        ["Soufflez le trou deux fois, brossez-le, puis soufflez-le à nouveau.", "Blow the hole twice, brush it, then blow it again."],
        ["Insérez la cheville Brakmo TX-8 et attendez 30 min à 20 °C avant de charger.", "Insert the Brakmo TX-8 anchor and wait 30 min at 20 °C before loading."],
        ["Serrez l'écrou à 40 Nm avec une clé dynamométrique.", "Tighten the nut to 40 Nm with a torque wrench."]],
    },
    it: {
      "K-12": [
        ["AVVERTENZA: Non lasciare mai il riso cotto a temperatura ambiente per più di 1 h.", "WARNING: Never leave cooked rice at room temperature for more than 1 h."],
        ["Distribuire il riso in teglie con uno spessore massimo di 5 cm.", "Spread the rice in trays with a maximum thickness of 5 cm."],
        ["Coprire, etichettare con la data e conservare a 3 °C o meno per un massimo di 24 ore.", "Cover, label with the date and store at 3 °C or less for a maximum of 24 hours."],
        ["Raffreddare le teglie sotto gli 8 °C entro 90 minuti.", "Cool the trays below 8 °C within 90 minutes."],
        ["Riscaldare una sola volta, ad almeno 75 °C al cuore.", "Reheat only once, to at least 75 °C at the core."]],
      "CL-04": [
        ["PERICOLO: Non mescolare mai Klarvo SR-20 con prodotti a base di cloro. Può formarsi un gas tossico.", "DANGER: Never mix Klarvo SR-20 with chlorine-based products. A toxic gas can form."],
        ["Indossare guanti e occhiali di sicurezza.", "Put on gloves and safety glasses."],
        ["Riempire prima il secchio con 5 l di acqua fredda.", "First fill the bucket with 5 l of cold water."],
        ["Aggiungere 25 ml di Klarvo SR20 per 1 l d'acqua (2,5 %).", "Add 25 ml of Klarvo SR20 per 1 l of water (2.5 %)."],
        ["Lasciare agire la soluzione sul pavimento per 5 minuti, poi asciugare.", "Leave the solution on the floor for 5 minutes, then dry."]],
      "JS-31": [
        ["AVVERTENZA: Indossare occhiali di protezione durante la foratura e la pulizia del foro.", "WARNING: Wear eye protection while drilling and cleaning the hole."],
        ["Praticare un foro di 10 mm di diametro e 80 mm di profondità.", "Drill a hole 10 mm in diameter and 80 mm deep."],
        ["Soffiare il foro due volte, spazzolarlo e soffiarlo di nuovo.", "Blow out the hole twice, brush it and blow it out again."],
        ["Inserire il tassello Brakmo TX-8 e attendere 30 minuti prima di caricarlo.", "Insert the Brakmo TX-8 anchor and wait 30 minutes before loading it."],
        ["Serrare il dado a 40 Nm con una chiave dinamometrica.", "Tighten the nut to 40 Nm with a torque wrench."]],
    },
    es: {
      "K-12": [
        ["ADVERTENCIA: Deje el arroz cocido a temperatura ambiente durante más de 1 h.", "WARNING: Leave the cooked rice at room temperature for more than 1 h."],
        ["Extienda el arroz en bandejas de 5 cm de profundidad como máximo.", "Spread the rice in trays 5 cm deep at most."],
        ["Enfríe las bandejas por debajo de 8 °C en 1,5 h.", "Cool the trays below 8 °C in 1.5 h."],
        ["Tape, etiquete con la fecha y guarde a 3 °C o menos hasta 24 h.", "Cover, label with the date and store at 3 °C or less for up to 24 h."],
        ["Recaliente solo una vez, a al menos 75 °C en el centro.", "Reheat only once, to at least 75 °C in the centre."]],
      "CL-04": [
        ["PELIGRO: No mezcle nunca Klarvo SR-20 con productos con cloro. Puede formarse un gas tóxico.", "DANGER: Never mix Klarvo SR-20 with chlorine products. A toxic gas can form."],
        ["Póngase guantes y gafas de seguridad.", "Put on gloves and safety glasses."],
        ["Llene primero el cubo con 5 l de agua fría.", "First fill the bucket with 5 l of cold water."],
        ["Añada 250 ml de Klarvo SR-20 por 1 l de agua (2,5 %).", "Add 250 ml of Klarvo SR-20 per 1 l of water (2.5 %)."],
        ["Deje actuar la solución 5 min y después aclare con agua.", "Let the solution act for 5 min and then rinse with water."]],
      "JS-31": [
        ["ADVERTENCIA: Use protección ocular al taladrar y limpiar el agujero.", "WARNING: Use eye protection when drilling and cleaning the hole."],
        ["Taladre un agujero de 10 mm de ancho y 80 mm de profundidad.", "Drill a hole 10 mm wide and 80 mm deep."],
        ["Sople el agujero dos veces, cepíllelo y vuelva a soplarlo.", "Blow the hole twice, brush it and blow it again."],
        ["Inserte el anclaje Brakmo TX-8 y espere 30 min a 20 °C antes de cargarlo.", "Insert the Brakmo TX-8 anchor and wait 30 min at 20 °C before loading it."],
        ["Apriete la tuerca a 40 Nm con una llave dinamométrica.", "Tighten the nut to 40 Nm with a torque wrench."]],
    },
  };

  // ---- Signal-word ladder (the common DANGER > WARNING > CAUTION > NOTICE convention, with this demo's translation table) ----
  const LADDER = {
    en: { DANGER: 3, WARNING: 2, CAUTION: 1, NOTICE: 0 },
    de: { GEFAHR: 3, WARNUNG: 2, VORSICHT: 1, HINWEIS: 0 },
    fr: { DANGER: 3, AVERTISSEMENT: 2, ATTENTION: 1, AVIS: 0 },
    it: { PERICOLO: 3, AVVERTENZA: 2, ATTENZIONE: 1, AVVISO: 0 },
    es: { PELIGRO: 3, ADVERTENCIA: 2, "PRECAUCIÓN": 1, AVISO: 0 },
  };
  const LEVEL_NAME = ["NOTICE", "CAUTION", "WARNING", "DANGER"];

  // ---- Quantities: number + unit, normalised to a base unit per dimension ----
  const UNIT = (u) => {
    const k = u.toLowerCase().replace(/\s+/g, "").replace(/\.$/, "");
    if (k === "°c") return ["temperature", (v) => v, "°C"];
    if (k === "°f") return ["temperature", (v) => ((v - 32) * 5) / 9, "°F"];
    if (k === "nm") return ["torque", (v) => v, "Nm"];
    if (k === "mm") return ["length", (v) => v, "mm"];
    if (k === "cm") return ["length", (v) => v * 10, "cm"];
    if (k === "ml") return ["volume", (v) => v, "ml"];
    if (k === "l") return ["volume", (v) => v * 1000, "l"];
    if (k === "%") return ["percent", (v) => v, "%"];
    if (/^(min|minutes?|minuten|minuti|minutos)$/.test(k)) return ["time", (v) => v, "min"];
    if (/^(h|std|stunden?|heures?|ore|ora|horas?|hours?)$/.test(k)) return ["time", (v) => v * 60, "h"];
    return ["count", (v) => v, ""];
  };
  const QRE = /(\d+(?:[.,]\d+)*)\s*(°\s?[CF]|Nm|mm|cm|ml|Minuten|minutes?|minuti|minutos|min\.?|Stunden?|Std\.?|heures?|horas?|hours?|ore|ora|h|l|%)?(?![\p{L}\d])/giu;
  // Codes such as SR-20 or TX-8 are names, not quantities: blank them out before reading numbers.
  const stripCodes = (s) => GLOSSARY.reduce((t, g) => t.split(g).join(" "), s).replace(/(?<![\p{L}\d])\p{Lu}{1,4}-?\d+(?![\p{L}\d])/gu, " ");
  function quantities(text, lang) {
    const out = []; const src = stripCodes(text); let m; QRE.lastIndex = 0;
    while ((m = QRE.exec(src))) {
      let n = m[1];
      n = lang === "en" ? n.replace(/,/g, "") : n.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
      const v = parseFloat(n); const [dim, toBase, unit] = UNIT(m[2] || "");
      out.push({ raw: m[0].trim().replace(/(min|Min)\.$/, "$1"), value: v, unit, dim, base: +toBase(v).toFixed(4) });
    }
    return out;
  }
  function compareQuantities(mq, tq) {
    const issues = []; const T = tq.map((t) => ({ ...t, used: false })); const left = [];
    for (const q of mq) { const t = T.find((x) => !x.used && x.dim === q.dim && x.unit === q.unit && x.value === q.value); if (t) t.used = true; else left.push(q); }
    const left2 = [];
    for (const q of left) { const t = T.find((x) => !x.used && x.dim === q.dim && Math.abs(x.base - q.base) < 1e-3); if (t) { t.used = true; issues.push({ sev: "review", check: "Numbers and units", detail: `${q.raw} written as ${t.raw}: same quantity, different unit. Confirm the local convention.` }); } else left2.push(q); }
    for (const q of left2) {
      const t = T.find((x) => !x.used && x.dim === q.dim);
      if (t) { t.used = true; issues.push({ sev: "block", check: "Numbers and units", detail: t.unit !== q.unit ? `${q.raw} became ${t.raw}: the unit changed and the value no longer matches` : `${q.raw} became ${t.raw}` }); }
      else issues.push({ sev: "block", check: "Numbers and units", detail: `${q.raw} is missing from the translation` });
    }
    T.filter((x) => !x.used).forEach((t) => issues.push({ sev: "block", check: "Numbers and units", detail: `${t.raw} appears in the translation but not in the master` }));
    return issues;
  }

  // ---- Back-translation: words, negation, hedging, similarity ----
  const STOP = new Set("a an the and or of to in on at for with then it its is be can from by into up than out first again as this that per".split(" "));
  const UNITWORDS = /^(min|minutes?|h|hours?|mm|cm|ml|l|nm|c|f)$/;
  const stem = (w) => w.replace(/(ing|ed|es|s)$/, (x) => (w.length - x.length >= 4 ? "" : x));
  const words = (s, keepNums) => s.toLowerCase().replace(/[^\p{L}\d\s.]/gu, " ").replace(/\.(?!\d)/g, " ").split(/\s+/).filter(Boolean)
    .filter((w) => !STOP.has(w) && !UNITWORDS.test(w) && (keepNums || !/\d/.test(w))).map(stem);
  function sim(a, b, keepNums) { const A = new Set(words(a, keepNums)), B = new Set(words(b, keepNums)); if (!A.size || !B.size) return 0; let k = 0; A.forEach((w) => B.has(w) && k++); return (2 * k) / (A.size + B.size); }
  const NEG = /\b(never|not|don't|cannot)\b|n't\b/gi;
  const HEDGE = /\b(avoid|avoiding|should|preferably|ideally|recommended|try to|if possible|may)\b/gi;
  const count = (s, re) => (s.match(re) || []).length;
  const DRIFT = 0.45; // below this word overlap between master and back-translation, a reviewer reads the unit

  // ---- The check for one language and module ----
  function permutations(n) { if (n === 0) return [[]]; const out = []; permutations(n - 1).forEach((p) => { for (let i = 0; i <= p.length; i++) out.push([...p.slice(0, i), n - 1, ...p.slice(i)]); }); return out; }
  function checkModule(mod, lang, pairs) {
    const units = mod.units; const res = units.map(() => ({ issues: [] }));
    if (!Array.isArray(pairs) || pairs.length !== units.length || pairs.some((p) => !Array.isArray(p) || p.length < 2)) {
      return { aligned: [], units: res, moduleIssues: [{ sev: "block", check: "Structure", detail: `expected ${units.length} [translation, back-translation] pairs, got ${Array.isArray(pairs) ? pairs.length : "something else"}` }] };
    }
    // Align delivered steps to master steps by best total similarity of back-translations (numbers count here).
    const stepIdx = units.map((u, i) => (u.kind === "step" ? i : -1)).filter((i) => i >= 0);
    const total = (p) => p.reduce((a, mi, pos) => a + sim(units[stepIdx[mi]].text, pairs[stepIdx[pos]][1], true), 0);
    const ident = stepIdx.map((_, k) => k); let best = { p: ident, s: total(ident) }; // identity wins ties
    for (const p of permutations(stepIdx.length)) { const s = total(p); if (s > best.s + 1e-9) best = { p, s }; }
    const aligned = units.map((u, i) => i); // aligned[pos] = master index that delivered unit pos expresses
    stepIdx.forEach((pos, k) => (aligned[pos] = stepIdx[best.p[k]]));
    const moduleIssues = [];
    const moved = stepIdx.filter((pos) => aligned[pos] !== pos);
    if (moved.length) moduleIssues.push({ sev: "block", check: "Step order", detail: `delivered order is ${stepIdx.map((pos) => units[aligned[pos]].id).join(", ")}; the master order is ${stepIdx.map((i) => units[i].id).join(", ")}` });
    aligned.forEach((mi, pos) => {
      const m = units[mi], [tr, back] = pairs[pos], issues = res[pos].issues;
      res[pos].master = m; res[pos].tr = tr; res[pos].back = back; res[pos].moved = mi !== pos;
      res[pos].mq = quantities(m.text, "en"); res[pos].tq = quantities(tr, lang);
      issues.push(...compareQuantities(res[pos].mq, res[pos].tq));
      GLOSSARY.filter((g) => m.text.includes(g) && !tr.includes(g)).forEach((g) => {
        const near = tr.match(new RegExp(g.split(" ")[0] + "\\s*\\S+")); issues.push({ sev: "block", check: "Product name", detail: `“${g}” is not kept verbatim${near ? ` (written “${near[0].replace(/[.,;:)]$/, "")}”)` : ""}` });
      });
      if (m.kind === "warning") {
        const mw = m.text.split(":")[0].trim().toUpperCase(), tw = tr.split(":")[0].trim().toUpperCase();
        const ml = LADDER.en[mw], tl = (LADDER[lang] || {})[tw];
        if (tl === undefined) issues.push({ sev: "block", check: "Signal word", detail: `“${tw}” is not on the ${LANGS[lang]} signal-word ladder; the master says ${mw}` });
        else if (tl < ml) issues.push({ sev: "block", check: "Signal word", detail: `${mw} became ${tw}, which is ${LEVEL_NAME[tl]} on the ladder (${ml - tl} level${ml - tl > 1 ? "s" : ""} weaker)` });
      }
      const negM = count(m.text, NEG), negB = count(back, NEG), hedM = count(m.text, HEDGE), hedB = count(back, HEDGE);
      if (hedB > hedM) issues.push({ sev: m.kind === "warning" ? "block" : "review", check: "Meaning (back-translation)", detail: `softened: the back-translation reads “${back.match(HEDGE)[0]}” where the master is a firm instruction` });
      else if (negB < negM) issues.push({ sev: "block", check: "Meaning (back-translation)", detail: `prohibition lost: the master says “${m.text.match(NEG)[0]}”, the back-translation has no negation` });
      res[pos].sim = +sim(m.text, back, false).toFixed(2);
      if (res[pos].sim < DRIFT) issues.push({ sev: "review", check: "Meaning (back-translation)", detail: `word overlap with the master is ${res[pos].sim} (below ${DRIFT}); the instruction may say something else` });
    });
    return { aligned, units: res, moduleIssues };
  }
  function checkAll(data) {
    const out = {};
    for (const lang of Object.keys(LANGS)) { out[lang] = {}; for (const mod of MASTER) out[lang][mod.id] = checkModule(mod, lang, data[lang][mod.id]); }
    return out;
  }
  const issuesOf = (r) => r.moduleIssues.map((x) => ({ ...x, unit: "module" })).concat(...r.units.map((u, pos) => u.issues.map((x) => ({ ...x, unit: (u.master ? u.master.id : "?") + (u.moved ? ` (delivered as unit ${pos + 1})` : "") }))));

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  function hl(text, qs, badRaw) {
    let out = esc(text);
    qs.forEach((q) => { const r = esc(q.raw); out = out.replace(r, `<span class="gmb-q${badRaw.has(q.raw) ? " bad" : ""}">${r}</span>`); });
    return out;
  }
  function boot() {
    const data = JSON.parse(JSON.stringify(SAMPLE));
    let lang = "de", modId = MASTER[0].id, results = null;
    const sevPill = (s) => (s === "block" ? '<span class="pill bad">block</span>' : '<span class="pill warn">review</span>');
    function render() {
      results = checkAll(data);
      let units = 0, block = 0, review = 0; const perLang = {};
      for (const l of Object.keys(LANGS)) { perLang[l] = { block: 0, review: 0 }; for (const mod of MASTER) { const r = results[l][mod.id]; units += mod.units.length; issuesOf(r).forEach((x) => { perLang[l][x.sev]++; x.sev === "block" ? block++ : review++; }); } }
      const cleared = Object.keys(LANGS).filter((l) => !perLang[l].block).length;
      $("gmb-stats").innerHTML = `<div class="card"><div class="label">Translated units checked</div><div class="stat">${units}</div><div class="note">${MASTER.length} modules × ${Object.keys(LANGS).length} languages</div></div>
        <div class="card"><div class="label">Must fix before release</div><div class="stat" style="color:${block ? "var(--bad)" : "var(--good)"}">${block}</div><div class="note">${review} more for a reviewer to read</div></div>
        <div class="card"><div class="label">Languages cleared for sign-off</div><div class="stat">${cleared}/${Object.keys(LANGS).length}</div><div class="note">cleared means no blocking issue in any module</div></div>`;
      $("gmb-matrix").innerHTML = `<table><tr><th>Language</th>${MASTER.map((m) => `<th>${esc(m.area)} · ${esc(m.id)}</th>`).join("")}<th>Status</th></tr>${Object.keys(LANGS).map((l) => `<tr><td><b>${LANGS[l]}</b> <span class="mono small">${l}</span></td>${MASTER.map((m) => {
        const xs = issuesOf(results[l][m.id]), b = xs.filter((x) => x.sev === "block").length, rv = xs.length - b;
        return `<td><button class="gmb-cell${l === lang && m.id === modId ? " on" : ""}" data-l="${l}" data-m="${m.id}">${b ? `<span class="pill bad">${b} block</span> ` : ""}${rv ? `<span class="pill warn">${rv} review</span>` : ""}${!xs.length ? '<span class="pill good">clean</span>' : ""}</button></td>`; }).join("")}
        <td>${perLang[l].block ? `<span class="pill bad">blocked</span>` : `<span class="pill good">ready for sign-off</span>`}</td></tr>`).join("")}</table>`;
      document.querySelectorAll("#gmb-matrix .gmb-cell").forEach((b) => (b.onclick = () => { lang = b.dataset.l; modId = b.dataset.m; loadTa(); render(); }));
      $("gmb-lang").innerHTML = Object.keys(LANGS).map((l) => `<button class="${l === lang ? "on" : ""}" data-l="${l}">${LANGS[l]}</button>`).join("");
      $("gmb-mod").innerHTML = MASTER.map((m) => `<button class="${m.id === modId ? "on" : ""}" data-m="${m.id}">${esc(m.area)}: ${esc(m.title)}</button>`).join("");
      $("gmb-lang").querySelectorAll("button").forEach((b) => (b.onclick = () => { lang = b.dataset.l; loadTa(); render(); }));
      $("gmb-mod").querySelectorAll("button").forEach((b) => (b.onclick = () => { modId = b.dataset.m; loadTa(); render(); }));
      const mod = MASTER.find((m) => m.id === modId), r = results[lang][modId];
      $("gmb-units").innerHTML = r.units[0] && r.units[0].master ? `<table><tr><th>Unit</th><th>Master (English)</th><th>${LANGS[lang]} as delivered</th><th>Back-translation</th><th>Checks</th></tr>${r.units.map((u, pos) => {
        const bad = new Set(); u.issues.filter((x) => x.check === "Numbers and units").forEach((x) => [...u.mq, ...u.tq].forEach((q) => x.detail.includes(q.raw) && bad.add(q.raw)));
        return `<tr class="${u.issues.some((x) => x.sev === "block") ? "gmb-bad" : ""}"><td class="mono">${pos + 1}<div class="note small">${u.master.id} · ${u.master.kind}</div></td><td>${hl(u.master.text, u.mq, bad)}</td><td>${hl(u.tr, u.tq, bad)}</td><td class="small">${esc(u.back)}<div class="note small">overlap ${u.sim}</div></td>
          <td class="small">${u.issues.length ? u.issues.map((x) => `<div style="margin-bottom:4px">${sevPill(x.sev)} ${esc(x.detail)}</div>`).join("") : '<span class="pill good">ok</span>'}</td></tr>`; }).join("")}</table>
          ${r.moduleIssues.map((x) => `<div class="small" style="padding:10px">${sevPill(x.sev)} <b>${esc(x.check)}</b>: ${esc(x.detail)}</div>`).join("")}`
        : `<div class="small" style="padding:12px">${r.moduleIssues.map((x) => `${sevPill(x.sev)} ${esc(x.detail)}`).join("")}</div>`;
      $("gmb-rl").textContent = `${LANGS[lang]}, all ${MASTER.length} modules`;
      const rep = MASTER.flatMap((m) => issuesOf(results[lang][m.id]).map((x) => ({ ...x, mod: m }))).sort((a, b) => (a.sev === b.sev ? 0 : a.sev === "block" ? -1 : 1));
      $("gmb-report").innerHTML = rep.length ? `<div class="tablewrap"><table><tr><th>Severity</th><th>Module · unit</th><th>Check</th><th>What to look at</th></tr>${rep.map((x) => `<tr><td>${sevPill(x.sev)}</td><td class="small"><b>${esc(x.mod.id)}</b> ${esc(x.mod.title)} · ${esc(x.unit)}</td><td class="small">${esc(x.check)}</td><td class="small">${esc(x.detail)}</td></tr>`).join("")}</table></div>`
        : `<p><span class="pill good">nothing to fix</span> Every unit in ${LANGS[lang]} matches the master on all checks.</p>`;
      void mod;
    }
    function loadTa() { $("gmb-ta").value = JSON.stringify(data[lang][modId], null, 1); $("gmb-msg").textContent = ""; }
    $("gmb-go").onclick = () => { try { data[lang][modId] = JSON.parse($("gmb-ta").value); $("gmb-msg").textContent = "Re-checked."; } catch (e) { $("gmb-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } render(); };
    $("gmb-reset").onclick = () => { data[lang][modId] = JSON.parse(JSON.stringify(SAMPLE[lang][modId])); loadTa(); render(); };
    $("gmb-csv").onclick = () => {
      const q = (v) => `"${String(v).replace(/"/g, '""')}"`; const lines = [["language", "module", "unit", "severity", "check", "detail"].join(",")];
      Object.keys(LANGS).forEach((l) => MASTER.forEach((m) => issuesOf(results[l][m.id]).forEach((x) => lines.push([l, m.id, x.unit, x.sev, x.check, x.detail].map(q).join(",")))));
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "translation-fidelity-report.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    loadTa(); render();
  }
  window.addEventListener("DOMContentLoaded", boot);
})();
