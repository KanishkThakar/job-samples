/* Reaction procedure extraction test set (demo). Eight synthetic procedures written for this page, the correct
   temperature, concentration, catalyst, catalyst loading, solvent and yield for each, and a scorer that marks
   every field as right, wrong, missed or invented. Concentration, loading and mass-only yields are computed from
   the amounts in the text (molar masses from atomic weights), not typed in. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Molar mass from a simple formula like C13H12O (standard atomic weights).
  const AW = { C: 12.011, H: 1.008, N: 14.007, O: 15.999, F: 18.998, S: 32.06, Cl: 35.45, Br: 79.904 };
  const molarMass = (f) => [...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((m, [, el, n]) => m + AW[el] * (n ? +n : 1), 0);
  const BP = { ethanol: 78, thf: 66, toluene: 111 }; // boiling points in °C, used for "heated at reflux"

  // Name variants a model may print for the same solvent or catalyst.
  const SOLV = { "1,4-dioxane": ["dioxane", "1 4-dioxane", "1,4-dioxane"], water: ["water", "h2o"], toluene: ["toluene", "phme"], dmf: ["dmf", "n,n-dimethylformamide", "dimethylformamide"],
    ethanol: ["ethanol", "etoh"], dmso: ["dmso", "dimethyl sulfoxide"], "t-butanol": ["t-buoh", "tert-butanol", "t-butanol", "tbuoh"], thf: ["thf", "tetrahydrofuran"],
    acetonitrile: ["acetonitrile", "mecn", "ch3cn"], "ethyl acetate": ["ethyl acetate", "etoac"], hexanes: ["hexanes", "hexane"] };
  const CAT = { "pd(pph3)4": ["pd(pph3)4", "tetrakis(triphenylphosphine)palladium(0)", "tetrakis(triphenylphosphine)palladium"], "pd2(dba)3": ["pd2(dba)3", "tris(dibenzylideneacetone)dipalladium(0)"],
    "h2so4": ["h2so4", "sulfuric acid", "conc. h2so4"], "cuso4·5h2o": ["cuso4·5h2o", "cuso4.5h2o", "cuso4", "copper(ii) sulfate pentahydrate", "copper sulfate"], "pd(oac)2": ["pd(oac)2", "palladium(ii) acetate", "palladium acetate"] };
  const canon = (dict, v) => { const s = String(v).toLowerCase().replace(/\s+/g, " ").trim(); for (const [k, vs] of Object.entries(dict)) if (vs.includes(s) || k === s) return k; return s; };

  // Each case: the facts the text is written from. Gold answers are computed from these facts.
  const CASES = [
    { id: "Y1", title: "Suzuki coupling, yield given only as a mass", tags: ["yield from mass", "solvent mixture"],
      f: { lim: ["4-bromoanisole", 2.0], solv: [["1,4-dioxane", 8], ["water", 2]], temp: { v: 90 }, cat: ["Pd(PPh3)4", 0.1], yld: { mg: 302, formula: "C13H12O" } },
      text: "A vial was charged with 4-bromoanisole (374 mg, 2.00 mmol), phenylboronic acid (293 mg, 2.40 mmol), K2CO3 (553 mg, 4.00 mmol) and Pd(PPh3)4 (116 mg, 0.100 mmol). Degassed 1,4-dioxane (8 mL) and water (2 mL) were added and the mixture was stirred at 90 °C for 12 h. Chromatography gave 4-methoxybiphenyl as a white solid (302 mg)." },
    { id: "Y2", title: "Buchwald-Hartwig amination with a separate ligand", tags: ["ligand vs catalyst"],
      f: { lim: ["4-chlorotoluene", 1.5], solv: [["toluene", 3]], temp: { v: 100 }, cat: ["Pd2(dba)3", 0.015], yld: { pct: 88 } },
      text: "Under nitrogen, Pd2(dba)3 (13.7 mg, 0.015 mmol), XPhos (14.3 mg, 0.030 mmol) and NaOtBu (202 mg, 2.10 mmol) were combined in toluene (3.0 mL). 4-Chlorotoluene (190 mg, 1.50 mmol) and morpholine (157 mg, 1.80 mmol) were added and the tube was sealed and heated at 100 °C for 16 h. Filtration through Celite and chromatography gave the aryl morpholine (234 mg, 88%).",
      why: "XPhos is the ligand. The palladium source is the catalyst." },
    { id: "Y3", title: "Amide coupling: added cold, run at room temperature", tags: ["two temperatures", "workup solvent", "no catalyst"],
      f: { lim: ["benzoic acid", 1.0], solv: [["dmf", 4]], temp: { lo: 20, hi: 25 }, cat: null, yld: { pct: 76 } },
      text: "To a solution of benzoic acid (122 mg, 1.00 mmol) in DMF (4.0 mL) at 0 °C were added DIPEA (0.35 mL, 2.0 mmol) and HATU (418 mg, 1.10 mmol). After 10 min benzylamine (118 mg, 1.10 mmol) was added, the bath was removed and the mixture was stirred at room temperature for 4 h. The mixture was diluted with EtOAc (30 mL), washed with 5% LiCl and brine, dried and concentrated. Chromatography gave N-benzylbenzamide (161 mg, 76%).",
      why: "HATU is a coupling reagent used in excess, not a catalyst. 0 °C is only the addition temperature, and EtOAc is only used in the workup." },
    { id: "Y4", title: "Fischer esterification at reflux, conversion and yield both reported", tags: ["reflux", "conversion vs yield"],
      f: { lim: ["4-nitrobenzoic acid", 5.0], solv: [["ethanol", 20]], temp: { reflux: "ethanol" }, cat: ["H2SO4", 0.5], yld: { pct: 71 } },
      text: "4-Nitrobenzoic acid (836 mg, 5.00 mmol) was suspended in absolute ethanol (20 mL), concentrated H2SO4 (27 µL, 0.50 mmol) was added, and the mixture was heated at reflux for 6 h. Conversion was 95% by 1H NMR of an aliquot. After neutralisation and chromatography, ethyl 4-nitrobenzoate was isolated (693 mg, 71%).",
      why: "The 95% is conversion. The isolated yield is 71%. Reflux in ethanol means about 78 °C." },
    { id: "Y5", title: "SNAr with no catalyst, crude product used directly", tags: ["no catalyst", "no yield", "workup solvent"],
      f: { lim: ["1-fluoro-4-nitrobenzene", 3.0], solv: [["dmso", 6]], temp: { v: 80 }, cat: null, yld: null },
      text: "1-Fluoro-4-nitrobenzene (423 mg, 3.00 mmol), piperidine (281 mg, 3.30 mmol) and K2CO3 (829 mg, 6.00 mmol) were stirred in DMSO (6.0 mL) at 80 °C for 3 h. The mixture was poured into water and extracted with EtOAc. The combined organics were dried and concentrated, and the crude yellow solid was used in the next step without purification.",
      why: "The procedure never states a yield and uses no catalyst. Any value in those fields is invented." },
    { id: "Y6", title: "CuAAC click reaction at room temperature in a solvent pair", tags: ["solvent mixture", "hydrate name"],
      f: { lim: ["benzyl azide", 1.0], solv: [["t-butanol", 2], ["water", 2]], temp: { lo: 20, hi: 25 }, cat: ["CuSO4·5H2O", 0.05], yld: { mg: 209, formula: "C15H13N3" } },
      text: "Benzyl azide (133 mg, 1.00 mmol) and phenylacetylene (107 mg, 1.05 mmol) were dissolved in t-BuOH/H2O (1:1, 4 mL). Sodium ascorbate (19.8 mg, 0.10 mmol) and CuSO4·5H2O (12.5 mg, 0.050 mmol) were added and the mixture was stirred at room temperature for 12 h. The precipitate was filtered and washed with cold water to give 1-benzyl-4-phenyl-1H-1,2,3-triazole (209 mg).",
      why: "4 mL is the total of both solvents, so the concentration is 1.00 mmol / 4 mL." },
    { id: "Y7", title: "Lithiation at −78 °C, DMF used as a reagent", tags: ["negative temperature", "reagent not solvent", "yield from mass"],
      f: { lim: ["1-bromo-4-fluorobenzene", 4.0], solv: [["thf", 16]], temp: { v: -78 }, cat: null, yld: { mg: 412, formula: "C7H5FO" } },
      text: "1-Bromo-4-fluorobenzene (700 mg, 4.00 mmol) in dry THF (16 mL) was cooled to −78 °C and n-BuLi (2.5 M in hexanes, 1.76 mL, 4.40 mmol) was added dropwise. After 30 min at −78 °C, DMF (0.46 mL, 6.0 mmol) was added, and the mixture was warmed to room temperature over 1 h and quenched with saturated NH4Cl. Extraction and distillation gave 4-fluorobenzaldehyde (412 mg).",
      why: "The key step runs at −78 °C, and a dropped minus sign is a 156 °C error. DMF here is the formyl source, and hexanes only carry the n-BuLi." },
    { id: "Y8", title: "Heck reaction: NMR yield and isolated yield", tags: ["conversion vs yield", "stated concentration"],
      f: { lim: ["iodobenzene", 1.0], solv: [["acetonitrile", 5]], conc: 0.2, temp: { v: 80 }, cat: ["Pd(OAc)2", 0.02], yld: { pct: 84 } },
      text: "Iodobenzene (204 mg, 1.00 mmol), n-butyl acrylate (192 mg, 1.50 mmol), Et3N (0.28 mL, 2.0 mmol) and Pd(OAc)2 (4.5 mg, 0.020 mmol) in MeCN (5.0 mL, 0.2 M) were heated in a sealed tube at 80 °C for 8 h. The NMR yield against 1,3,5-trimethoxybenzene was 91%; chromatography gave butyl cinnamate (172 mg, 84%).",
      why: "Report the isolated yield. The NMR yield is a different number." },
  ];

  const FIELDS = [
    { key: "temp_c", label: "Temperature (°C)" }, { key: "conc_m", label: "Concentration (M)" }, { key: "catalyst", label: "Catalyst" },
    { key: "cat_mol_pct", label: "Catalyst loading (mol%)" }, { key: "solvent", label: "Solvent(s)" }, { key: "yield_pct", label: "Isolated yield (%)" },
  ];
  const r1 = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
  function gold(c) {
    const f = c.f, mmol = f.lim[1], vol = f.solv.reduce((a, s) => a + s[1], 0);
    return {
      temp_c: f.temp.reflux ? { v: BP[f.temp.reflux] } : f.temp,
      conc_m: r1(f.conc != null ? f.conc : mmol / vol, 3),
      catalyst: f.cat ? f.cat[0] : null,
      cat_mol_pct: f.cat ? r1((100 * f.cat[1]) / mmol, 2) : null,
      solvent: f.solv.map((s) => s[0]),
      yield_pct: !f.yld ? null : f.yld.pct != null ? f.yld.pct : r1((100 * f.yld.mg) / molarMass(f.yld.formula) / mmol, 1),
    };
  }
  CASES.forEach((c) => (c.gold = gold(c)));

  const empty = (v) => v == null || v === "" || (Array.isArray(v) && !v.length) || /^(none|n\/a|null|not reported|-)$/i.test(String(v).trim());
  const num = (v) => { if (typeof v === "number") return v; const s = String(v).toLowerCase().replace(/[−–]/g, "-"); if (/room temp|^rt$|^r\.t\.$/.test(s.trim())) return 22.5; const m = s.match(/-?\d+(\.\d+)?/); return m ? +m[0] : NaN; };
  const showGold = (k, g) => g == null ? "not stated" : k === "temp_c" ? (g.v != null ? g.v : `rt (${g.lo} to ${g.hi})`) : Array.isArray(g) ? g.join(" + ") : g;
  function cmp(k, g, got) {
    if (empty(g) && empty(got)) return "right";
    if (empty(g)) return "invented";
    if (empty(got)) return "missed";
    if (k === "temp_c") { const x = num(got); return g.v != null ? (Math.abs(x - g.v) <= 2 ? "right" : "wrong") : (x >= g.lo - 0.5 && x <= g.hi + 0.5 ? "right" : "wrong"); }
    if (k === "conc_m") return Math.abs(num(got) - g) <= 0.05 * g + 1e-9 ? "right" : "wrong";
    if (k === "cat_mol_pct") return Math.abs(num(got) - g) <= 0.3 ? "right" : "wrong";
    if (k === "yield_pct") return Math.abs(num(got) - g) <= 1 ? "right" : "wrong";
    if (k === "catalyst") return canon(CAT, got) === canon(CAT, g) ? "right" : "wrong";
    const A = new Set(g.map((s) => canon(SOLV, s))), B = new Set((Array.isArray(got) ? got : String(got).split(/[\/,;+]/)).map((s) => canon(SOLV, s)).filter(Boolean));
    return A.size === B.size && [...A].every((x) => B.has(x)) ? "right" : "wrong";
  }
  function score(out) {
    const cells = CASES.map((c) => FIELDS.map((fd) => ({ c, fd, g: c.gold[fd.key], got: (out[c.id] || {})[fd.key], st: cmp(fd.key, c.gold[fd.key], (out[c.id] || {})[fd.key]) })));
    const flat = cells.flat(); const count = (st, xs = flat) => xs.filter((x) => x.st === st).length;
    const perField = FIELDS.map((fd) => { const xs = flat.filter((x) => x.fd === fd); return { fd, n: xs.length, right: count("right", xs), wrong: count("wrong", xs), missed: count("missed", xs), invented: count("invented", xs) }; });
    return { cells, perField, right: count("right"), wrong: count("wrong"), missed: count("missed"), invented: count("invented"), n: flat.length, casesRight: cells.filter((row) => row.every((x) => x.st === "right")).length };
  }

  // Two synthetic extractor releases. v1 copies only what is written; v2 computes amounts but picks up workup solvents.
  const G = Object.fromEntries(CASES.map((c) => [c.id, { temp_c: c.gold.temp_c.v != null ? c.gold.temp_c.v : "rt", conc_m: c.gold.conc_m, catalyst: c.gold.catalyst, cat_mol_pct: c.gold.cat_mol_pct, solvent: [...c.gold.solvent], yield_pct: c.gold.yield_pct }]));
  const copy = () => JSON.parse(JSON.stringify(G));
  const V1 = copy();
  ["Y1", "Y2", "Y3", "Y4", "Y5", "Y6", "Y7"].forEach((id) => (V1[id].conc_m = null));
  Object.assign(V1.Y1, { solvent: ["dioxane", "water"], yield_pct: null }); Object.assign(V1.Y2, { catalyst: "XPhos", cat_mol_pct: 2 });
  Object.assign(V1.Y3, { temp_c: 0, catalyst: "HATU", cat_mol_pct: 110 }); Object.assign(V1.Y4, { yield_pct: 95 }); Object.assign(V1.Y5, { yield_pct: 100 });
  Object.assign(V1.Y6, { solvent: ["t-BuOH", "H2O"], yield_pct: null }); Object.assign(V1.Y7, { temp_c: 78, solvent: ["THF", "DMF"], yield_pct: null }); Object.assign(V1.Y8, { yield_pct: 91 });
  const V2 = copy();
  Object.assign(V2.Y1, { yield_pct: 82 }); Object.assign(V2.Y3, { solvent: ["DMF", "EtOAc"] }); Object.assign(V2.Y5, { catalyst: "K2CO3", solvent: ["DMSO", "EtOAc"] });
  Object.assign(V2.Y6, { conc_m: 0.5, yield_pct: 88.8 }); Object.assign(V2.Y7, { yield_pct: 83 });
  const RELEASES = { "Extractor v1 (synthetic)": V1, "Extractor v2 (synthetic)": V2 };

  const PILL = { right: "good", wrong: "bad", missed: "warn", invented: "bad" };
  function render() {
    const $ = (s) => document.querySelector(s);
    const names = Object.keys(RELEASES); let cur = names[0];
    $("#yl-cases").innerHTML = CASES.map((c) => `<div class="case"><div class="meta">${c.id} · ${c.tags.map(esc).join(" · ")} · synthetic procedure written for this test set</div><b>${esc(c.title)}</b><div class="yl-proc">${esc(c.text)}</div>
      <div class="meta" style="margin-top:6px">Expected: ${FIELDS.map((fd) => `<b>${esc(fd.label)}</b> ${esc(showGold(fd.key, c.gold[fd.key]))}`).join(" · ")}</div>${c.why ? `<div class="note small">Trap: ${esc(c.why)}</div>` : ""}</div>`).join("");
    const tabs = $("#yl-tabs"), ta = $("#yl-ta"), out = $("#yl-out");
    const show = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(FIELDS.map((f) => [f.key, null]))])), null, 1) : JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); } catch (e) { out.innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(rel), base = cur !== names[0] && RELEASES[cur] ? score(RELEASES[names[0]]) : null;
      const delta = base ? s.cells.flat().filter((x, i) => x.st !== "right" && base.cells.flat()[i].st === "right") : [];
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Fields right</div><div class="stat">${s.right}/${s.n}</div><div class="note">${s.casesRight}/${CASES.length} procedures fully right</div></div>
        <div class="card"><div class="label">Invented values</div><div class="stat" style="color:${s.invented ? "var(--bad)" : "var(--good)"}">${s.invented}</div><div class="note">A value where the procedure states none.</div></div>
        <div class="card"><div class="label">Missed or wrong</div><div class="stat">${s.missed} <small>missed</small> · ${s.wrong} <small>wrong</small></div><div class="note">${base ? `${delta.length} field${delta.length === 1 ? "" : "s"} newly broken against ${esc(names[0])}` : "Pick another release to compare."}</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Field</th><th>Right</th><th>Wrong</th><th>Missed</th><th>Invented</th></tr>${s.perField.map((p) => `<tr><td>${esc(p.fd.label)}</td><td class="mono">${p.right}/${p.n}</td><td class="mono">${p.wrong || ""}</td><td class="mono">${p.missed || ""}</td><td class="mono">${p.invented || ""}</td></tr>`).join("")}</table></div>
        <div class="tablewrap" style="margin-top:14px"><table class="yl-grid"><tr><th>Case</th>${FIELDS.map((f) => `<th>${esc(f.label)}</th>`).join("")}</tr>${s.cells.map((row) => `<tr><td class="mono">${row[0].c.id}</td>${row.map((x) => `<td class="yl-${x.st}" title="expected ${esc(showGold(x.fd.key, x.g))}"><span class="pill ${PILL[x.st]}">${x.st}</span><div class="mono small">${esc(empty(x.got) ? "(none)" : Array.isArray(x.got) ? x.got.join(" + ") : x.got)}</div>${x.st === "right" ? "" : `<div class="small note">want ${esc(showGold(x.fd.key, x.g))}</div>`}</td>`).join("")}</tr>`).join("")}</table></div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); $("#yl-go").onclick = run;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
