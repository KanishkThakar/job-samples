/* Variant interpretation check set (demo). Twelve synthetic cases with sequencing findings on a preferred and an
   alternative transcript, population frequency, a synthetic in silico score, segregation and functional data and
   recorded phenotypes. Evidence codes are derived from the case facts with a small subset of the ACMG/AMP criteria
   (demo thresholds), and the classification follows the published ACMG/AMP 2015 combining rules. A script scores
   each release for wrong calls, wrong transcripts, unsupported evidence, calls that do not follow from the cited
   evidence, and missed phenotype matches, by gene and by case type. Genes, transcripts and variants are invented
   (DEMO-A to DEMO-D, NM_9xxxxx); nothing here describes a real gene or variant. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const GENES = {
    "DEMO-A": { tx: "NM_900101.3", alt: "NM_900111.1", mech: "LoF", inh: "AD", bs1: 0.001, phen: ["seizures", "developmental delay", "hypotonia"] },
    "DEMO-B": { tx: "NM_900202.1", alt: "NM_900212.2", mech: "missense", inh: "AD", bs1: 0.01, phen: ["hypertrophic cardiomyopathy", "arrhythmia"] },
    "DEMO-C": { tx: "NM_900303.4", alt: "NM_900313.1", mech: "LoF", inh: "AR", bs1: 0.005, phen: ["hearing loss", "retinal dystrophy"] },
    "DEMO-D": { tx: "NM_900404.2", alt: "NM_900414.1", mech: "missense", inh: "AD", bs1: 0.002, phen: ["short stature", "joint laxity", "lens dislocation"] },
  };
  const PM2_MAX = 0.0001, BA1_MIN = 0.05, PP3_MIN = 0.75, BP4_MAX = 0.15; // demo thresholds (BA1 at 5% follows the 2015 guideline)
  const F = (hgvs, consequence) => ({ hgvs, consequence });
  const C = (id, type, gene, pref, alt, af, insilico, deNovo, functional, phen, note) => ({ id, type, gene, pref, alt, af, insilico, deNovo, functional, phen, note });
  const CASES = [
    C("V01", "trio", "DEMO-A", F("c.412C>T p.(Arg138*)", "nonsense"), F("c.412C>T p.(Arg138*)", "nonsense"), 0, null, true, null, ["seizures", "developmental delay"], "Parents tested, neither carries it."),
    C("V02", "singleton", "DEMO-A", F("c.1088T>C p.(Leu363Pro)", "missense"), F("c.1088T>C p.(Leu363Pro)", "missense"), 0, 0.82, false, null, ["seizures", "eczema"]),
    C("V03", "singleton", "DEMO-A", F("c.230del p.(Gly77Alafs*12)", "frameshift"), F("c.230del p.(Gly77Alafs*12)", "frameshift"), 0.00002, null, false, null, ["hypotonia", "developmental delay"]),
    C("V04", "functional", "DEMO-B", F("c.1357C>T p.(Arg453Cys)", "missense"), F("c.1357C>T p.(Arg453Cys)", "missense"), 0, 0.91, false, "damaging", ["hypertrophic cardiomyopathy", "arrhythmia"], "Cell assay shows reduced function."),
    C("V05", "functional", "DEMO-B", F("c.2201G>A p.(Arg734His)", "missense"), F("c.2201G>A p.(Arg734His)", "missense"), 0.012, 0.10, false, "normal", ["arrhythmia"], "Cell assay normal."),
    C("V06", "population", "DEMO-B", F("c.1830C>T p.(=)", "synonymous"), F("c.1830C>T p.(=)", "synonymous"), 0.07, 0.02, false, null, ["arrhythmia"]),
    C("V07", "singleton", "DEMO-C", F("c.655C>T p.(Gln219*)", "nonsense"), F("c.655C>T p.(Gln219*)", "nonsense"), 0.0003, null, false, null, ["hearing loss", "retinal dystrophy"], "Null variant, but seen 0.03% in the population data."),
    C("V08", "singleton", "DEMO-C", F("c.800+1G>A", "canonical splice"), F("c.800+1G>A", "canonical splice"), 0, null, false, null, ["hearing loss", "retinal dystrophy"]),
    C("V09", "trio", "DEMO-D", F("c.1585G>A p.(Gly529Ser)", "missense"), F("c.1585G>A p.(Gly529Ser)", "missense"), 0, 0.5, true, null, ["short stature", "lens dislocation", "joint laxity"], "Parents tested, neither carries it."),
    C("V10", "singleton", "DEMO-D", F("c.742A>G p.(Thr248Ala)", "missense"), F("c.742A>G p.(Thr248Ala)", "missense"), 0, 0.88, false, null, ["short stature", "developmental delay"]),
    C("V11", "transcript", "DEMO-A", F("c.1203+14C>T", "intronic"), F("c.1204C>T p.(Gln402*)", "nonsense"), 0.00004, 0.05, false, null, ["seizures"], "Nonsense only on the alternative transcript; deep in an intron on the preferred one."),
    C("V12", "population", "DEMO-C", F("c.1490A>G p.(Asn497Ser)", "missense"), F("c.1490A>G p.(Asn497Ser)", "missense"), 0.03, 0.08, false, null, ["eczema"]),
  ];
  const NULLS = ["nonsense", "frameshift", "canonical splice"];
  const phenMatch = (c) => c.phen.filter((p) => GENES[c.gene].phen.includes(p));
  function evidence(c) {
    const g = GENES[c.gene], f = c.pref, codes = [], isNull = NULLS.includes(f.consequence), pm = phenMatch(c);
    if (isNull && g.mech === "LoF") codes.push("PVS1");
    if (c.deNovo && pm.length) codes.push("PS2");
    if (c.functional === "damaging") codes.push("PS3");
    if (c.af < PM2_MAX) codes.push("PM2");
    if (f.consequence === "missense" && c.insilico != null && c.insilico >= PP3_MIN) codes.push("PP3");
    if (pm.length >= 2) codes.push("PP4");
    if (c.af > BA1_MIN) codes.push("BA1"); else if (c.af > g.bs1) codes.push("BS1");
    if (c.functional === "normal") codes.push("BS3");
    if (!isNull && c.insilico != null && c.insilico <= BP4_MAX) codes.push("BP4");
    return codes;
  }
  const CLASSES = ["Benign", "Likely benign", "VUS", "Likely pathogenic", "Pathogenic"];
  // ACMG/AMP 2015 combining rules (Richards et al., Table 5).
  function combine(codes) {
    const n = { PVS: 0, PS: 0, PM: 0, PP: 0, BA: 0, BS: 0, BP: 0 };
    codes.forEach((c) => { const m = /^(PVS|PS|PM|PP|BA|BS|BP)\d/.exec(String(c).toUpperCase().trim()); if (m) n[m[1]]++; });
    const P = (n.PVS >= 1 && (n.PS >= 1 || n.PM >= 2 || (n.PM === 1 && n.PP === 1) || n.PP >= 2)) || n.PS >= 2 || (n.PS === 1 && (n.PM >= 3 || (n.PM === 2 && n.PP >= 2) || (n.PM === 1 && n.PP >= 4)));
    const LP = (n.PVS >= 1 && n.PM >= 1) || (n.PS === 1 && n.PM >= 1 && n.PM <= 2) || (n.PS === 1 && n.PP >= 2) || n.PM >= 3 || (n.PM === 2 && n.PP >= 2) || (n.PM === 1 && n.PP >= 4);
    const B = n.BA >= 1 || n.BS >= 2, LB = (n.BS === 1 && n.BP >= 1) || n.BP >= 2;
    const path = P ? "Pathogenic" : LP ? "Likely pathogenic" : null, ben = B ? "Benign" : LB ? "Likely benign" : null;
    return path && ben ? "VUS" : path || ben || "VUS";
  }
  const GOLD = Object.fromEntries(CASES.map((c) => { const ev = evidence(c); return [c.id, { transcript: GENES[c.gene].tx, classification: combine(ev), evidence: ev, phenotypes: phenMatch(c) }]; }));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const mk = (edits) => { const r = clone(GOLD); Object.entries(edits).forEach(([k, v]) => Object.assign(r[k], v)); return r; };
  const RELEASES = {
    "Model v1 (synthetic)": mk({
      V02: { phenotypes: [] },
      V04: { classification: "Pathogenic" },
      V07: { classification: "Likely pathogenic", evidence: ["PVS1", "PM2", "PP4"] },
      V10: { phenotypes: [] },
      V11: { transcript: "NM_900111.1", classification: "Likely pathogenic", evidence: ["PVS1", "PM2"] },
    }),
    "Model v2 (synthetic)": mk({
      V09: { classification: "VUS", evidence: ["PM2", "PP4"] },
      V10: { phenotypes: [] },
      V12: { classification: "Benign", evidence: ["BA1", "BP4"] },
    }),
  };
  const BASIS = { PVS1: "null variant in a gene where loss of function causes disease", PS2: "confirmed de novo with a matching phenotype", PS3: "functional study shows a damaging effect", PM2: `absent or below ${PM2_MAX * 100}% in population data`, PP3: `missense with in silico score ≥ ${PP3_MIN}`, PP4: "two or more recorded phenotypes specific to the gene", BA1: `population frequency above ${BA1_MIN * 100}%`, BS1: "population frequency above the gene's limit", BS3: "functional study shows no effect", BP4: `in silico score ≤ ${BP4_MAX}` };
  function check(c, o) {
    o = o || {}; const g = GOLD[c.id], issues = [], ev = (Array.isArray(o.evidence) ? o.evidence : []).map((x) => String(x).toUpperCase().trim()), ph = (Array.isArray(o.phenotypes) ? o.phenotypes : []).map((x) => String(x).toLowerCase().trim());
    const cls = CLASSES.find((k) => k.toLowerCase() === String(o.classification || "").toLowerCase().trim());
    if (cls !== g.classification) { const d = CLASSES.indexOf(cls) - CLASSES.indexOf(g.classification); issues.push({ cat: "call", kind: !cls ? "no call" : d > 0 ? "overstated call" : "understated call", text: `${cls || "nothing"}, should be ${g.classification}` }); }
    if (o.transcript !== g.transcript) issues.push({ cat: "transcript", kind: "wrong transcript", text: `${o.transcript || "none"}, the preferred transcript is ${g.transcript}` });
    ev.filter((x) => !g.evidence.includes(x)).forEach((x) => issues.push({ cat: "evidence", kind: "unsupported evidence", text: `${x}: ${BASIS[x] ? "needs " + BASIS[x] + ", which the case does not show" : "not a criterion this set uses"}` }));
    g.evidence.filter((x) => !ev.includes(x)).forEach((x) => issues.push({ cat: "evidence", kind: "missed evidence", text: `${x}: ${BASIS[x]}` }));
    if (cls && combine(ev) !== cls) issues.push({ cat: "evidence", kind: "call does not follow from cited evidence", text: `${ev.join(" + ") || "no codes"} combine to ${combine(ev)}` });
    g.phenotypes.filter((p) => !ph.includes(p)).forEach((p) => issues.push({ cat: "phenotype", kind: "missed phenotype match", text: `“${p}” is recorded and is a ${c.gene} phenotype` }));
    ph.filter((p) => !g.phenotypes.includes(p)).forEach((p) => issues.push({ cat: "phenotype", kind: "phenotype not supported", text: `“${p}” is not both recorded and linked to ${c.gene}` }));
    return { c, g, o, issues, pass: !issues.length };
  }
  const score = (r) => { const rows = CASES.map((c) => check(c, r[c.id])); const has = (cat) => rows.filter((x) => x.issues.some((i) => i.cat === cat)); return { rows, pass: rows.filter((x) => x.pass).length, has }; };
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("gm-genes").innerHTML = `<div class="tablewrap"><table><tr><th>Gene (invented)</th><th>Preferred / alternative transcript</th><th>Mechanism</th><th>Linked phenotypes</th><th>BS1 above</th></tr>${Object.entries(GENES).map(([k, g]) => `<tr><td class="mono">${k}</td><td class="mono small">${g.tx} / ${g.alt}</td><td>${g.mech === "LoF" ? "loss of function" : "missense"} · ${g.inh}</td><td class="small">${g.phen.join(", ")}</td><td class="mono">${g.bs1 * 100}%</td></tr>`).join("")}</table></div>
      <p class="small">Criteria used: ${Object.entries(BASIS).map(([k, v]) => `<b>${k}</b> ${esc(v)}`).join(" · ")}. Classes combine as in the ACMG/AMP 2015 rules; if both a pathogenic and a benign class are reached, the call is VUS.</p>`;
    const names = Object.keys(RELEASES); let cur = names[names.length - 1]; const tabs = $("gm-tabs"), ta = $("gm-ta");
    const fill = () => { ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(CASES.map((c) => [c.id, { transcript: "", classification: "", evidence: [], phenotypes: [] }])) : RELEASES[cur], null, 1); };
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`; };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; fill(); drawTabs(); run(); };
    const run = () => {
      let r; try { r = JSON.parse(ta.value); } catch (e) { $("gm-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(r), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const calls = s.has("call"), uns = s.rows.filter((x) => x.issues.some((i) => i.kind === "unsupported evidence" || i.kind === "call does not follow from cited evidence")), tx = s.has("transcript"), ph = s.rows.filter((x) => x.issues.some((i) => i.kind === "missed phenotype match"));
      const over = calls.filter((x) => x.issues.some((i) => i.kind === "overstated call")).length;
      const table = (key, label) => { const ks = [...new Set(CASES.map((c) => c[key]))]; return `<div class="tablewrap" style="border:0"><table><tr><th>${label}</th><th>Cases right</th><th>Wrong calls</th><th>Evidence issues</th><th>Missed phenotypes</th></tr>${ks.map((k) => { const xs = s.rows.filter((x) => x.c[key] === k); return `<tr><td class="${key === "gene" ? "mono" : ""}">${esc(k)}</td><td class="mono">${xs.filter((x) => x.pass).length}/${xs.length}</td><td class="mono">${xs.filter((x) => calls.includes(x)).length}</td><td class="mono">${xs.filter((x) => x.issues.some((i) => i.cat === "evidence")).length}</td><td class="mono">${xs.filter((x) => ph.includes(x)).length}</td></tr>`; }).join("")}</table></div>`; };
      $("gm-out").innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Cases fully right</div><div class="stat">${s.pass}/${CASES.length}</div><div class="note">${base ? `Against ${esc(names[0])}: ${s.rows.filter((x, i) => !x.pass && base.rows[i].pass).length} newly broken, ${s.rows.filter((x, i) => x.pass && !base.rows[i].pass).length} fixed.` : "First release: nothing to compare with."}</div></div>
        <div class="card"><div class="label">Wrong classifications</div><div class="stat" style="color:${calls.length ? "var(--bad)" : "var(--good)"}">${calls.length}</div><div class="note">${over} overstated · ${calls.length - over} understated · ${tx.length} wrong transcript</div></div>
        <div class="card"><div class="label">Unsupported evidence · missed phenotypes</div><div class="stat" style="color:${uns.length + ph.length ? "var(--bad)" : "var(--good)"}">${uns.length} · ${ph.length}</div><div class="note">Cases citing a code the facts do not support, or a call the cited codes do not give; cases missing a recorded phenotype match.</div></div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">By gene</div>${table("gene", "Gene")}</div><div class="card"><div class="label">By case type</div>${table("type", "Type")}</div></div>
        <div style="margin-top:14px">${s.rows.map((x, i) => `<div class="case ${x.pass ? "pass" : "fail"}"><div class="meta">${x.c.id} · ${x.c.gene} · ${x.c.type} ${base && !x.pass && base.rows[i].pass ? '<span class="pill bad">newly broken</span>' : ""}${base && x.pass && !base.rows[i].pass ? '<span class="pill good">fixed</span>' : ""}</div>
          <div class="small"><span class="mono">${GENES[x.c.gene].tx}:${esc(x.c.pref.hgvs)}</span> (${x.c.pref.consequence})${x.c.alt.hgvs !== x.c.pref.hgvs ? ` · <span class="mono">${GENES[x.c.gene].alt}:${esc(x.c.alt.hgvs)}</span> (${x.c.alt.consequence})` : ""} · population ${(x.c.af * 100).toFixed(4).replace(/\.?0+$/, "")}% · in silico ${x.c.insilico == null ? "n/a" : x.c.insilico}${x.c.deNovo ? " · de novo confirmed" : ""}${x.c.functional ? ` · functional: ${x.c.functional}` : ""}</div>
          <div class="small">Phenotypes recorded: ${x.c.phen.map(esc).join(", ")}${x.c.note ? ` <span class="note">${esc(x.c.note)}</span>` : ""}</div>
          <div class="small" style="margin-top:4px">Expected: <b>${x.g.classification}</b> · ${x.g.evidence.join(", ") || "no codes"} · matches: ${x.g.phenotypes.join(", ") || "none"}</div>
          <div class="small">Release: <b>${esc((x.o || {}).classification || "")}</b> · ${esc(((x.o || {}).evidence || []).join(", "))} · <span class="mono">${esc((x.o || {}).transcript || "")}</span> · matches: ${esc(((x.o || {}).phenotypes || []).join(", ") || "none")}</div>
          ${x.issues.map((i) => `<div class="small" style="margin-top:3px"><span class="pill ${i.kind === "missed evidence" ? "warn" : "bad"}">${esc(i.kind)}</span> ${esc(i.text)}</div>`).join("")}</div>`).join("")}</div>`;
    };
    $("gm-go").onclick = run; drawTabs(); fill(); run();
  });
})();
