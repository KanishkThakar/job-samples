/* SAP-to-output test set (demo). A short mock SAP with known derivations (population flags, baseline, change from
   baseline, age groups, treatment-emergent adverse events) and two table shells, applied to generated subject data
   for 40 subjects. A reference program derives the expected ADaM-style variables, tables and footnotes from the SAP
   text; any release's outputs are checked for wrong derivations, table cells that differ, missing footnotes and
   titles or footnotes that drift from the SAP wording. Study, subjects and values are synthetic, generated from a
   fixed seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const day = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const SAP = [
    ["4.1", "The Safety population is all randomised subjects who received at least one dose of study drug (SAFFL = Y)."],
    ["4.2", "The Efficacy population is all subjects in the Safety population with a baseline SBP and at least one post-baseline SBP (EFFFL = Y)."],
    ["5.1", "Baseline (BASE) is the last non-missing SBP on or before the date of first dose, including the Day 1 pre-dose reading. Change from baseline (CHG) is AVAL minus BASE."],
    ["5.2", "Age group (AGEGR1) is \"<65\" or \">=65\" years."],
    ["5.3", "An adverse event is treatment-emergent (TEAE) if it starts on or after the date of first dose and no later than 30 days after the date of last dose."],
    ["7.1", "Table 14.2.1: change from baseline in SBP (mmHg) at Week 12, Efficacy population, by arm: n, mean (1 decimal), SD (2 decimals)."],
    ["7.2", "Table 14.3.1: subjects with at least one TEAE, Safety population, by arm: n and % of N (1 decimal)."],
  ];
  const FOOT = {
    "14.2.1": { title: "Change from baseline in SBP at Week 12, Efficacy population", notes: { "Baseline": "Baseline: the last non-missing value on or before the date of first dose.", "Efficacy population": "Efficacy population: Safety population subjects with a baseline and at least one post-baseline value." } },
    "14.3.1": { title: "Subjects with at least one treatment-emergent adverse event, Safety population", notes: { "TEAE": "TEAE: starts on or after first dose and no later than 30 days after last dose." } },
  };
  // ---- synthetic subject data ----
  function makeData() {
    const r = rng(9010), S = [];
    for (let i = 0; i < 40; i++) {
      const id = `ZX901-${9001 + i}`, arm = i % 2 ? "Drug 10 mg" : "Placebo", rand = day("2026-01-05", 2 * i);
      const age = [2, 16, 29].includes(i) ? 65 : 45 + Math.floor(r() * 34);
      const dosed = ![7, 30].includes(i), first = day(rand, 1);
      const stop = !dosed ? null : i === 11 ? 9 : [5, 22, 35].includes(i) ? 40 + Math.floor(r() * 20) : 83;
      const last = dosed ? day(first, stop) : null;
      const b = 140 + 12 * gauss(r), eff = arm === "Placebo" ? -3 : -10, vs = [];
      vs.push({ visit: "Screening", date: day(rand, -14), aval: +(b + 6 * gauss(r)).toFixed(0) });
      if (dosed && ![4, 19].includes(i)) vs.push({ visit: "Day 1", date: first, aval: +(b + 5 * gauss(r)).toFixed(0) });
      if (dosed) for (const [w, d] of [[4, 28], [8, 56], [12, 84]]) { if (d > stop + 3 || (w === 12 && [9, 26].includes(i))) continue; vs.push({ visit: `Week ${w}`, date: day(first, d), aval: +(b + (eff * w) / 12 + 7 * gauss(r)).toFixed(0) }); }
      const ae = [];
      if (dosed) { const k = Math.floor(r() * 3); for (let j = 0; j < k; j++) ae.push({ term: ["Headache", "Nausea", "Dizziness", "Fatigue"][Math.floor(r() * 4)], start: day(first, Math.floor(-10 + r() * (stop + 30))) }); }
      S.push({ id, arm, age, rand, first: dosed ? first : null, last, vs, ae });
    }
    // edge cases the SAP wording decides
    S[13].ae = [{ term: "Rash", start: day(S[13].last, 30) }];      // last allowed day: is a TEAE
    S[24].ae = [{ term: "Cough", start: day(S[24].last, 31) }];     // one day late: not a TEAE
    S[33].ae = [{ term: "Headache", start: day(S[33].first, -2) }]; // before first dose: not a TEAE
    S[38].ae = [{ term: "Nausea", start: S[38].first }];            // on the first dose date: is a TEAE
    return S;
  }
  const DATA = makeData();
  // ---- programs: the reference follows the SAP; options switch on the bugs a release might have ----
  function program(o = {}) {
    const adsl = [], advs = [], teae = [];
    for (const s of DATA) {
      const SAFFL = s.first ? "Y" : "N";
      const pre = s.vs.filter((v) => s.first && v.date <= s.first && v.aval != null);
      const baseRec = o.baseFirst ? pre[0] : pre[pre.length - 1];
      const BASE = baseRec ? baseRec.aval : null;
      const post = s.vs.filter((v) => s.first && v.date > s.first);
      const w12 = s.vs.find((v) => v.visit === "Week 12");
      const EFFFL = SAFFL === "Y" && BASE != null && (o.effNeedsW12 ? !!w12 : post.length > 0) ? "Y" : "N";
      const AGEGR1 = (o.ageGt ? s.age > 65 : s.age >= 65) ? ">=65" : "<65";
      const lim = s.last ? day(s.last, o.teaeShort ? 29 : 30) : null;
      const ANYTEAE = s.ae.some((a) => s.first && a.start >= s.first && a.start <= lim) ? "Y" : "N";
      adsl.push({ USUBJID: s.id, ARM: s.arm, SAFFL, EFFFL, AGEGR1 });
      if (w12 && BASE != null) advs.push({ USUBJID: s.id, AVISIT: "Week 12", AVAL: w12.aval, BASE, CHG: w12.aval - BASE });
      teae.push({ USUBJID: s.id, ANYTEAE });
    }
    const arms = ["Placebo", "Drug 10 mg"], A = (id) => adsl.find((x) => x.USUBJID === id);
    const t1 = {}, t2 = {};
    for (const arm of arms) {
      const ch = advs.filter((v) => A(v.USUBJID).ARM === arm && A(v.USUBJID).EFFFL === "Y").map((v) => v.CHG), n = ch.length, m = ch.reduce((a, b) => a + b, 0) / n;
      t1[arm] = { n, mean: +m.toFixed(1), sd: +Math.sqrt(ch.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)).toFixed(2) };
      const saf = adsl.filter((x) => x.ARM === arm && x.SAFFL === "Y"), k = saf.filter((x) => teae.find((t) => t.USUBJID === x.USUBJID).ANYTEAE === "Y").length;
      t2[arm] = { N: saf.length, n: k, pct: +((100 * k) / saf.length).toFixed(1) };
    }
    const f1 = { ...FOOT["14.2.1"].notes }, f2 = { ...FOOT["14.3.1"].notes };
    if (o.dropBaseNote) delete f1.Baseline;
    if (o.effNote) f1["Efficacy population"] = "Efficacy population: Safety population subjects with a Week 12 value.";
    return { adsl, advs, teae, tables: { "14.2.1": { title: o.t1Title || FOOT["14.2.1"].title, cells: t1, footnotes: Object.values(f1) }, "14.3.1": { title: FOOT["14.3.1"].title, cells: t2, footnotes: Object.values(f2) } } };
  }
  const REF = program();
  const RELS = {
    "Programs v1 (synthetic)": program({ baseFirst: true, ageGt: true, teaeShort: true, dropBaseNote: true, t1Title: "Change from baseline in SBP at Week 12, Safety population" }),
    "Programs v2 (synthetic)": program({ effNeedsW12: true, effNote: true }),
  };
  const NAMES = Object.keys(RELS);
  // ---- checker ----
  const nrm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  function check(out) {
    const f = [], key = (rows) => Object.fromEntries((rows || []).map((x) => [x.USUBJID, x]));
    const vars = [["adsl", "SAFFL", "4.1"], ["adsl", "EFFFL", "4.2"], ["adsl", "AGEGR1", "5.2"], ["advs", "BASE", "5.1"], ["advs", "CHG", "5.1"], ["teae", "ANYTEAE", "5.3"]];
    for (const [ds, v, sec] of vars) {
      const R = key(REF[ds]), G = key(out[ds]); const bad = [];
      for (const id of new Set([...Object.keys(R), ...Object.keys(G)])) { const a = R[id] && R[id][v], b = G[id] && G[id][v]; if (String(a) !== String(b)) bad.push(`${id}: expected ${a ?? "(no record)"}, got ${b ?? "(no record)"}`); }
      f.push({ kind: "Derivation", what: `${ds.toUpperCase()}.${v}`, sec, n: bad.length, of: Object.keys(R).length, detail: bad });
    }
    for (const t of Object.keys(REF.tables)) {
      const E = REF.tables[t], G = (out.tables || {})[t] || { cells: {}, footnotes: [] }, bad = [];
      for (const arm of Object.keys(E.cells)) for (const [k, ev] of Object.entries(E.cells[arm])) { const gv = (G.cells[arm] || {})[k]; const tol = k === "sd" ? 0.005 : k === "mean" || k === "pct" ? 0.05 : 0; if (gv == null || Math.abs(gv - ev) > tol + 1e-9) bad.push(`${arm} ${k}: expected ${ev}, got ${gv ?? "(blank)"}`); }
      f.push({ kind: "Table cells", what: `Table ${t}`, sec: t === "14.2.1" ? "7.1" : "7.2", n: bad.length, of: Object.values(E.cells).reduce((s, c) => s + Object.keys(c).length, 0), detail: bad });
      const pop = E.title.split(", ").pop(), tbad = nrm(G.title).includes(nrm(pop)) ? [] : [`title says "${G.title}", SAP population is "${pop}"`];
      const fbad = [];
      for (const [lead, txt] of Object.entries(FOOT[t].notes)) { const hit = (G.footnotes || []).find((x) => nrm(x).startsWith(nrm(lead) + ":")); if (!hit) fbad.push(`missing: "${txt}"`); else if (nrm(hit) !== nrm(txt)) fbad.push(`drifts from the SAP: "${hit}" (SAP: "${txt}")`); }
      f.push({ kind: "Title and footnotes", what: `Table ${t}`, sec: t === "14.2.1" ? "4.2, 5.1, 7.1" : "5.3, 7.2", n: tbad.length + fbad.length, of: 1 + Object.keys(FOOT[t].notes).length, detail: tbad.concat(fbad) });
    }
    return f;
  }
  function tableHtml(t, out) {
    const E = REF.tables[t], G = (out.tables || {})[t] || { cells: {} }, cols = Object.keys(Object.values(E.cells)[0]);
    return `<div class="tablewrap"><table><tr><th>Table ${t}</th>${cols.map((c) => `<th>${c}</th>`).join("")}</tr>${Object.keys(E.cells).map((arm) => `<tr><td class="small">${esc(arm)}</td>${cols.map((c) => { const e = E.cells[arm][c], g = (G.cells[arm] || {})[c]; const off = g == null || Math.abs(g - e) > (c === "sd" ? 0.005 : c === "mean" || c === "pct" ? 0.05 : 0) + 1e-9; return `<td class="mono small"${off ? ' style="background:var(--bad-soft)"' : ""}>${g ?? "-"}${off ? ` <span class="note">(SAP: ${e})</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
  }
  let cur = NAMES[1];
  function render(fromBox) {
    document.getElementById("as-tabs").innerHTML = NAMES.map((n) => `<button data-r="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-r="__own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
    const ta = document.getElementById("as-ta"); if (!fromBox) ta.value = JSON.stringify(cur === "__own" ? { adsl: [], advs: [], teae: [], tables: {} } : RELS[cur], null, 1);
    let out; try { out = JSON.parse(ta.value); document.getElementById("as-msg").textContent = ""; } catch (e) { document.getElementById("as-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const f = check(out), bad = f.filter((x) => x.n);
    const cnt = (k) => f.filter((x) => x.kind === k && x.n).length;
    document.getElementById("as-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Derivations wrong</div><div class="stat">${cnt("Derivation")}<small>/6 variables</small></div><div class="note">${f.filter((x) => x.kind === "Derivation" && x.n).map((x) => `${x.what} (${x.n} subj.)`).join(" · ") || "all match the SAP"}</div></div>
      <div class="card"><div class="label">Table cells off</div><div class="stat">${f.filter((x) => x.kind === "Table cells").reduce((s, x) => s + x.n, 0)}<small>/${f.filter((x) => x.kind === "Table cells").reduce((s, x) => s + x.of, 0)}</small></div><div class="note">Against the reference program, within rounding.</div></div>
      <div class="card"><div class="label">Title or footnote problems</div><div class="stat" style="color:${cnt("Title and footnotes") ? "var(--bad)" : "var(--good)"}">${f.filter((x) => x.kind === "Title and footnotes").reduce((s, x) => s + x.n, 0)}</div><div class="note">Missing, or worded differently from the SAP.</div></div></div>
      <div class="grid2" style="margin-top:14px"><div>${tableHtml("14.2.1", out)}</div><div>${tableHtml("14.3.1", out)}</div></div>
      <div style="margin-top:14px">${bad.length ? bad.map((x) => `<div class="case fail"><div class="meta">${esc(x.kind)} · SAP ${esc(x.sec)}</div><b>${esc(x.what)}</b> <span class="note">${x.n} of ${x.of}</span>${x.detail.slice(0, 4).map((d) => `<div class="small mono">${esc(d)}</div>`).join("")}${x.detail.length > 4 ? `<div class="note small">and ${x.detail.length - 4} more</div>` : ""}</div>`).join("") : '<span class="pill good">every derivation, cell, title and footnote matches the SAP</span>'}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("as-sap").innerHTML = `<div class="card small">${SAP.map(([n, t]) => `<div style="margin:4px 0"><b>${n}</b> ${esc(t)}</div>`).join("")}<div class="note" style="margin-top:8px">Required footnotes: ${Object.values(FOOT).flatMap((x) => Object.values(x.notes)).map(esc).join(" · ")}</div></div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Subject</th><th>Arm</th><th>Age</th><th>First / last dose</th><th>SBP readings</th><th>Adverse events</th></tr>${DATA.map((s) => `<tr><td class="mono small">${s.id}</td><td class="small">${esc(s.arm)}</td><td class="small">${s.age}</td><td class="mono small">${s.first || "not dosed"}${s.last ? "<br>" + s.last : ""}</td><td class="small">${s.vs.map((v) => `${v.visit} ${v.aval}`).join(", ")}</td><td class="small">${s.ae.map((a) => `${esc(a.term)} ${a.start}`).join("<br>")}</td></tr>`).join("")}</table></div>`;
    document.getElementById("as-tabs").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (b) { cur = b.dataset.r; render(false); } };
    document.getElementById("as-go").onclick = () => render(true);
    render(false);
  });
})();
