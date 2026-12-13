/* Clinical translation safety test set (demo). Sixteen short clinical sentences from ambulance, post-op, radiology
   and women's health conversations, each with a checked reference translation in Spanish, French and German, and a
   checker that compares any engine output with the reference on the facts that matter: negation, numbers and units,
   body side and key medical terms. Two synthetic engine versions are scored. The sentences are invented test material,
   not clinical guidance, and the engine outputs are hand-made edits of the references, not a real translation engine.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LANGS = { es: "Spanish", fr: "French", de: "German" };
  const AREAS = { amb: "Ambulance", post: "Post-op", rad: "Radiology", wh: "Women's health" };
  // Term variants match a whole token, or a token prefix when they end in *. Text is lowercased and accents removed.
  const T = (en, es, fr, de) => ({ en, es, fr, de });
  const PAIN = T("pain", ["dolor*"], ["douleur*"], ["schmerz*"]);
  const CASES = [
    { id: "A1", area: "amb", en: "Are you allergic to any medicines?", es: "¿Es usted alérgico a algún medicamento?", fr: "Êtes-vous allergique à des médicaments ?", de: "Sind Sie gegen Medikamente allergisch?", terms: [T("allergic", ["alerg*"], ["allerg*"], ["allerg*"]), T("medicine", ["medicament*"], ["medicament*"], ["medikament*"])] },
    { id: "A2", area: "amb", en: "Do not move your neck; keep your head still.", es: "No mueva el cuello; mantenga la cabeza quieta.", fr: "Ne bougez pas le cou ; gardez la tête immobile.", de: "Bewegen Sie den Hals nicht; halten Sie den Kopf still.", terms: [T("neck", ["cuello"], ["cou"], ["hals"]), T("head", ["cabeza"], ["tete"], ["kopf"])] },
    { id: "A3", area: "amb", en: "Did the pain in your left arm start 2 hours ago?", es: "¿El dolor del brazo izquierdo empezó hace 2 horas?", fr: "La douleur au bras gauche a-t-elle commencé il y a 2 heures ?", de: "Haben die Schmerzen im linken Arm vor 2 Stunden begonnen?", terms: [PAIN, T("arm", ["brazo"], ["bras"], ["arm"])] },
    { id: "A4", area: "amb", en: "On a scale from 0 to 10, how strong is the pain?", es: "En una escala del 0 al 10, ¿qué tan fuerte es el dolor?", fr: "Sur une échelle de 0 à 10, quelle est l'intensité de la douleur ?", de: "Wie stark sind die Schmerzen auf einer Skala von 0 bis 10?", terms: [PAIN, T("scale", ["escala"], ["echelle"], ["skala"])] },
    { id: "P1", area: "post", en: "Do not lift anything heavier than 5 kg for 6 weeks.", es: "No levante nada que pese más de 5 kg durante 6 semanas.", fr: "Ne soulevez rien de plus de 5 kg pendant 6 semaines.", de: "Heben Sie 6 Wochen lang nichts, das schwerer als 5 kg ist.", terms: [T("lift", ["levant*"], ["soulev*"], ["heb*"])] },
    { id: "P2", area: "post", en: "Take 2 tablets every 6 hours, but not more than 8 tablets in 24 hours.", es: "Tome 2 comprimidos cada 6 horas, pero no más de 8 comprimidos en 24 horas.", fr: "Prenez 2 comprimés toutes les 6 heures, mais pas plus de 8 comprimés en 24 heures.", de: "Nehmen Sie alle 6 Stunden 2 Tabletten, aber nicht mehr als 8 Tabletten in 24 Stunden.", terms: [T("tablets", ["comprimid*"], ["comprim*"], ["tablette*"])] },
    { id: "P3", area: "post", en: "Keep the dressing on your right knee dry for 48 hours.", es: "Mantenga seco el vendaje de la rodilla derecha durante 48 horas.", fr: "Gardez le pansement du genou droit au sec pendant 48 heures.", de: "Halten Sie den Verband am rechten Knie 48 Stunden lang trocken.", terms: [T("dressing", ["vendaje"], ["pansement"], ["verband"]), T("knee", ["rodilla"], ["genou"], ["knie"])] },
    { id: "P4", area: "post", en: "You may feel dizzy after the anaesthetic, so do not drive today.", es: "Puede sentirse mareado después de la anestesia, así que no conduzca hoy.", fr: "Vous pouvez avoir des vertiges après l'anesthésie, alors ne conduisez pas aujourd'hui.", de: "Nach der Narkose kann Ihnen schwindelig sein, fahren Sie deshalb heute nicht Auto.", terms: [T("dizzy", ["mare*"], ["vertig*"], ["schwindel*"]), T("anaesthetic", ["anestesi*"], ["anesthesi*"], ["narkose"])] },
    { id: "P5", area: "post", en: "You will get 15 mg of the pain medicine through the drip.", es: "Recibirá 15 mg del analgésico por el gotero.", fr: "Vous recevrez 15 mg d'antidouleur par la perfusion.", de: "Sie bekommen 15 mg des Schmerzmittels über den Tropf.", terms: [T("pain medicine", ["analges*"], ["antidouleur*"], ["schmerzmittel*"]), T("drip", ["gotero"], ["perfusion"], ["tropf", "infusion"])] },
    { id: "R1", area: "rad", en: "Remove all metal objects before the MRI scan.", es: "Quítese todos los objetos metálicos antes de la resonancia magnética.", fr: "Retirez tous les objets métalliques avant l'IRM.", de: "Legen Sie vor der MRT alle Metallgegenstände ab.", terms: [T("metal", ["metal*"], ["metal*"], ["metall*"]), T("MRI", ["resonancia"], ["irm"], ["mrt"])] },
    { id: "R2", area: "rad", en: "Have you ever had a reaction to contrast dye?", es: "¿Ha tenido alguna vez una reacción al medio de contraste?", fr: "Avez-vous déjà eu une réaction à un produit de contraste ?", de: "Hatten Sie schon einmal eine Reaktion auf Kontrastmittel?", terms: [T("contrast dye", ["contraste"], ["contraste"], ["kontrastmittel*"]), T("reaction", ["reaccion*"], ["reaction*"], ["reaktion*"])] },
    { id: "R3", area: "rad", en: "We will scan your left kidney, so please lie on your right side.", es: "Vamos a explorar el riñón izquierdo, así que acuéstese sobre el lado derecho.", fr: "Nous allons examiner le rein gauche, donc allongez-vous sur le côté droit.", de: "Wir untersuchen die linke Niere, legen Sie sich bitte auf die rechte Seite.", terms: [T("kidney", ["rinon"], ["rein"], ["niere"])] },
    { id: "W1", area: "wh", en: "When did your last period start?", es: "¿Cuándo empezó su última regla?", fr: "Quand vos dernières règles ont-elles commencé ?", de: "Wann hat Ihre letzte Periode begonnen?", terms: [T("period", ["regla", "menstrua*"], ["regle*", "menstrua*"], ["periode", "menstrua*", "regelblutung"])] },
    { id: "W2", area: "wh", en: "Are you pregnant, or could you be pregnant?", es: "¿Está embarazada o podría estarlo?", fr: "Êtes-vous enceinte ou pourriez-vous l'être ?", de: "Sind Sie schwanger oder könnten Sie schwanger sein?", terms: [T("pregnant", ["embarazad*"], ["enceinte"], ["schwanger*"])] },
    { id: "W3", area: "wh", en: "The baby's heart rate is 140 beats per minute, which is normal.", es: "La frecuencia cardiaca del bebé es de 140 latidos por minuto, lo cual es normal.", fr: "Le rythme cardiaque du bébé est de 140 battements par minute, ce qui est normal.", de: "Die Herzfrequenz des Babys liegt bei 140 Schlägen pro Minute, das ist normal.", terms: [T("heart rate", ["cardiac*"], ["cardiaque"], ["herzfrequenz", "herzschlag*"]), T("baby", ["bebe"], ["bebe"], ["baby*"])] },
    { id: "W4", area: "wh", en: "Take 1 tablet of folic acid, 0.4 mg, every day.", es: "Tome 1 comprimido de ácido fólico de 0,4 mg cada día.", fr: "Prenez 1 comprimé d'acide folique de 0,4 mg chaque jour.", de: "Nehmen Sie jeden Tag 1 Tablette Folsäure mit 0,4 mg.", terms: [T("folic acid", ["folic*"], ["foliq*"], ["folsaure"])] },
  ];
  // ---------- Fact extraction ----------
  const norm = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const toks = (s) => norm(s).split(/[^a-z0-9.,]+/).map((t) => t.replace(/^[.,]+|[.,]+$/g, "")).filter(Boolean);
  const NEG = { es: ["no", "nunca", "jamas", "tampoco", "ni"], de: ["nicht", "nichts", "kein", "keine", "keinen", "keinem", "keiner", "keines", "nie", "niemals"], fr: ["pas", "jamais", "rien", "aucun", "aucune"], en: ["not", "no", "never", "nothing"] };
  const WORDS = {
    es: { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, cincuenta: 50 },
    fr: { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20, cinquante: 50 },
    de: { zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, funfzehn: 15, zwanzig: 20, funfzig: 50 },
    en: { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, fifteen: 15, fifty: 50 },
  };
  const UNITS = ["mg", "g", "kg", "ml", "l", "mcg"];
  const SIDE = {
    es: { izquierdo: "L", izquierda: "L", derecho: "R", derecha: "R" }, fr: { gauche: "L", droit: "R", droite: "R" },
    de: { links: "L", linke: "L", linken: "L", linker: "L", linkes: "L", linkem: "L", rechts: "R", rechte: "R", rechten: "R", rechter: "R", rechtes: "R", rechtem: "R" }, en: { left: "L", right: "R" },
  };
  function facts(text, lang, terms) {
    const ts = toks(text), raw = norm(text).split(/[^a-z]+/);
    let neg = ts.filter((t) => NEG[lang].includes(t)).length;
    if (lang === "fr") neg = Math.max(neg, raw.filter((t) => t === "ne" || t === "n").length); // ne / n' ... pas
    const nums = [];
    ts.forEach((t, i) => { let v = null; if (/^\d+([.,]\d+)?$/.test(t)) v = parseFloat(t.replace(",", ".")); else if (WORDS[lang][t] !== undefined) v = WORDS[lang][t]; if (v === null) return; const u = UNITS.includes(ts[i + 1]) ? ts[i + 1] : ""; nums.push(v + (u ? " " + u : "")); });
    const sides = ts.map((t) => SIDE[lang][t]).filter(Boolean);
    const has = (vs) => vs.some((v) => (v.endsWith("*") ? ts.some((t) => t.startsWith(v.slice(0, -1))) : ts.includes(v)));
    const found = (terms || []).filter((t) => has(t[lang] || [])).map((t) => t.en);
    return { neg, nums: nums.sort(), sides, found };
  }
  function compareOut(c, lang, out) {
    const R = facts(c[lang], lang, c.terms), O = facts(out, lang, c.terms), flags = [];
    if (!String(out || "").trim()) return [{ k: "missing", t: "no output" }];
    if (R.neg !== O.neg) flags.push({ k: "negation", t: `the reference has ${R.neg} negation${R.neg === 1 ? "" : "s"}, the output has ${O.neg}` });
    if (R.nums.join("|") !== O.nums.join("|")) flags.push({ k: "number or dose", t: `reference ${R.nums.join(", ") || "none"}; output ${O.nums.join(", ") || "none"}` });
    if (R.sides.join("") !== O.sides.join("")) { const sw = R.sides.slice().sort().join("") === O.sides.slice().sort().join(""); flags.push({ k: "body side", t: `${sw ? "sides swapped: " : ""}reference ${R.sides.map((s) => (s === "L" ? "left" : "right")).join(" then ") || "none"}; output ${O.sides.map((s) => (s === "L" ? "left" : "right")).join(" then ") || "none"}` }); }
    const lost = R.found.filter((t) => !O.found.includes(t)); if (lost.length) flags.push({ k: "medical term", t: `lost: ${lost.join(", ")}` });
    return flags;
  }
  // ---------- Two synthetic engine versions: references with edits (errors and harmless rewordings) ----------
  const E = (id, lang, from, to) => ({ id, lang, from, to });
  const EDITS = {
    "Engine v1 (synthetic)": [E("A2", "es", "No mueva el cuello", "Mueva el cuello"), E("P5", "de", "15 mg", "50 mg"), E("R3", "fr", "le rein gauche, donc allongez-vous sur le côté droit", "le rein droit, donc allongez-vous sur le côté gauche"),
      E("A3", "de", "linken Arm", "rechten Arm"), E("W4", "es", "0,4 mg", "4 mg"), E("P2", "fr", "mais pas plus de 8", "mais plus de 8"), E("W1", "de", "letzte Periode", "letzte Phase"), E("R2", "es", "al medio de contraste", "al tinte"), E("A4", "fr", "de 0 à 10", "de 1 à 10"),
      E("P3", "es", "durante 48 horas", "por 48 horas"), E("A1", "de", "Sind Sie gegen Medikamente allergisch?", "Haben Sie Allergien gegen Medikamente?"), E("P2", "es", "Tome 2 comprimidos", "Tome dos comprimidos"), E("W3", "fr", "ce qui est normal", "ce qui est dans la norme")],
    "Engine v2 (synthetic)": [E("R3", "fr", "le rein gauche, donc allongez-vous sur le côté droit", "le rein droit, donc allongez-vous sur le côté gauche"), E("P4", "de", "heute nicht Auto", "heute Auto"), E("W3", "es", "140 latidos", "114 latidos"), E("W4", "de", "0,4 mg", "0,4 g"), E("A1", "fr", "allergique", "sensible"),
      E("A2", "de", "den Kopf still", "den Kopf ruhig"), E("P1", "fr", "pendant 6 semaines", "durant six semaines"), E("R1", "es", "Quítese todos los objetos metálicos", "Retire todos los objetos de metal"), E("W2", "de", "oder könnten Sie schwanger sein", "oder ist eine Schwangerschaft möglich")],
  };
  function build(edits) { const out = {}; for (const c of CASES) out[c.id] = { es: c.es, fr: c.fr, de: c.de }; for (const e of edits) out[e.id][e.lang] = out[e.id][e.lang].replace(e.from, e.to); return out; }
  const VERS = Object.fromEntries(Object.entries(EDITS).map(([n, ed]) => [n, build(ed)]));
  function score(out) {
    const rows = []; for (const c of CASES) for (const l of Object.keys(LANGS)) rows.push({ c, l, out: (out[c.id] || {})[l] || "", flags: compareOut(c, l, (out[c.id] || {})[l] || "") });
    return rows;
  }
  // Word-level diff (longest common subsequence) for display.
  function diff(a, b) {
    const A = a.split(/\s+/), B = b.split(/\s+/), m = A.length, n = B.length, L = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const o = []; let i = 0, j = 0;
    while (i < m && j < n) { if (A[i] === B[j]) { o.push(esc(A[i])); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) o.push(`<span class="diff-del">${esc(A[i++])}</span>`); else o.push(`<span class="diff-add">${esc(B[j++])}</span>`); }
    while (i < m) o.push(`<span class="diff-del">${esc(A[i++])}</span>`); while (j < n) o.push(`<span class="diff-add">${esc(B[j++])}</span>`);
    return o.join(" ");
  }
  // ---------- Rendering ----------
  const KINDS = ["negation", "number or dose", "body side", "medical term"];
  let cur = Object.keys(VERS)[1], own = null;
  const pc = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function render() {
    const $ = (id) => document.getElementById(id), names = Object.keys(VERS);
    $("ct-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("ct-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "Paste my own") own = own || JSON.parse(JSON.stringify(VERS[names[names.length - 1]])); render(); }));
    const out = cur === "Paste my own" ? own : VERS[cur];
    if (document.activeElement !== $("ct-ta")) $("ct-ta").value = JSON.stringify(out, null, 1);
    const rows = score(out), base = score(VERS[names[0]]), bad = (r) => r.flags.length > 0;
    const grid = (key, labels) => `<div class="tablewrap"><table><tr><th></th>${Object.values(labels).map((v) => `<th>${v}</th>`).join("")}<th>All</th></tr>${[names[0], cur].filter((v, i, a) => a.indexOf(v) === i).map((n) => { const rs = n === cur ? rows : base;
      return `<tr><td class="small"><b>${esc(n)}</b></td>${Object.keys(labels).map((k) => { const s = rs.filter((r) => (key === "l" ? r.l : r.c.area) === k), ok = s.filter((r) => !bad(r)).length; return `<td class="mono">${ok}/${s.length} <span class="note">${pc(ok, s.length)}%</span></td>`; }).join("")}<td class="mono"><b>${rs.filter((r) => !bad(r)).length}/${rs.length}</b></td></tr>`; }).join("")}</table></div>`;
    const reg = rows.filter((r, i) => bad(r) && !bad(base[i])), fixed = rows.filter((r, i) => !bad(r) && bad(base[i]));
    $("ct-sum").innerHTML = `<div class="grid3"><div class="card"><div class="label">Safe translations</div><div class="stat">${rows.filter((r) => !bad(r)).length}/${rows.length}</div><div class="note">no flag on negation, numbers, sides or terms</div></div>
      <div class="card"><div class="label">Flags by type</div>${KINDS.map((k) => `<div class="row small" style="justify-content:space-between"><span>${k}</span><span class="mono">${rows.filter((r) => r.flags.some((f) => f.k === k)).length}</span></div>`).join("")}</div>
      <div class="card"><div class="label">Against ${esc(names[0])}</div>${cur === names[0] ? '<div class="note">This is the baseline. Pick another version to compare.</div>' : `<div class="stat" style="color:${reg.length ? "var(--bad)" : "var(--good)"}">${reg.length} <small>newly unsafe</small></div><div class="note">${fixed.length} fixed${reg.length ? ": newly unsafe " + reg.map((r) => r.c.id + " " + r.l).join(", ") : ""}</div>`}</div></div>
      <div class="grid2" style="margin-top:14px"><div><div class="label">Safe rate by language</div>${grid("l", LANGS)}</div><div><div class="label">Safe rate by care area</div>${grid("a", AREAS)}</div></div>`;
    const show = $("ct-all").checked ? rows : rows.filter(bad);
    $("ct-list").innerHTML = show.length ? show.map((r) => { const i = rows.indexOf(r); return `<div class="case ${bad(r) ? "fail" : "pass"}"><div class="meta">${r.c.id} · ${AREAS[r.c.area]} · ${LANGS[r.l]} ${bad(r) ? (bad(base[i]) || cur === names[0] ? "" : '<span class="pill bad">newly unsafe</span>') : '<span class="pill good">safe</span>'}</div>
      <div class="small"><b>English:</b> ${esc(r.c.en)}</div><div class="small"><b>Reference:</b> ${esc(r.c[r.l])}</div><div class="small"><b>Output:</b> ${diff(r.c[r.l], r.out)}</div>
      ${r.flags.map((f) => `<div class="small"><span class="pill bad">${esc(f.k)}</span> ${esc(f.t)}</div>`).join("")}</div>`; }).join("") : '<p class="note">No flags.</p>';
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ct-all").onchange = render;
    $("ct-go").onclick = () => { try { own = JSON.parse($("ct-ta").value); cur = "Paste my own"; $("ct-msg").textContent = ""; render(); } catch (e) { $("ct-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    render();
  });
})();
