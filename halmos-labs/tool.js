/* Experiment request check set (demo). Fourteen agent-written plate protocols for an invented lab, some with planted
   errors (unit mix-ups, missing controls, steps the lab cannot run, volumes and solvent levels out of range). A
   reference checker converts units, recomputes final concentrations, DMSO fraction and well volumes from the
   protocol itself, and checks controls and equipment against the lab's sheet. Two synthetic pre-run checker
   releases are the same code with different mistakes, scored for errors caught, missed and false blocks.
   The lab, its limits, compounds and protocols are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---- the lab's capability sheet (invented) ----
  const LAB = {
    name: "Bench 9N (fictional)", maxWellUl: 250, minTransferUl: 1, maxDmsoPct: 0.5, concTolPct: 10,
    incubator: { min: 4, max: 42 }, co2At: 37, spinMaxG: 3000,
    readModes: ["absorbance", "luminescence", "fluorescence intensity", "qpcr"],
    controls: { viability: ["vehicle", "positive"], elisa: ["blank", "standard curve"], qpcr: ["no-template", "no-RT"] },
  };
  const CODES = {
    CONC: "Final concentration does not match the stated target",
    UNIT: "Units that cannot be converted to each other",
    VOL: "Well volume over the plate limit",
    MINVOL: "Transfer below the smallest volume the lab can pipette",
    DMSO: "DMSO above the lab's limit",
    CTRL: "Required control missing",
    EQUIP: "Step the lab cannot run",
  };
  // ---- the protocols, as an agent would submit them ----
  const P = (id, title, assay, base, add, target, controls, steps, plant) => ({ id, title, assay, base, add, target, controls, steps, plant });
  const inc = (c, h, co2) => ({ op: "incubate", c, h, co2: !!co2 }), reagent = (what, vol) => ({ op: "add", what, vol }), spin = (g, min) => ({ op: "spin", g, min }), read = (mode) => ({ op: "read", mode });
  const PROTOCOLS = [
    P("PR-901", "Dose check for compound KX-17 on cell line 9A", "viability", ["cells in medium", "199 µL"], ["KX-17 in DMSO", "10 mM", "1 µL", true], "50 µM", ["vehicle", "positive"], [inc(37, 48, 1), reagent("viability reagent", "20 µL"), read("luminescence")], ""),
    P("PR-902", "Capture ELISA for marker M-9", "elisa", ["sample in buffer", "99 µL"], ["detection antibody 9D", "1 mg/mL", "1 µL", false], "10 µg/mL", ["blank", "standard curve"], [inc(25, 1), reagent("substrate", "100 µL"), read("absorbance")], ""),
    P("PR-903", "Dose check for KX-17, second plate", "viability", ["cells in medium", "199 µL"], ["KX-17 in DMSO", "10 mM", "1 mL", true], "50 µM", ["vehicle", "positive"], [inc(37, 48, 1), reagent("viability reagent", "20 µL"), read("luminescence")], "Compound volume written as 1 mL where 1 µL was meant."),
    P("PR-904", "Dose check for compound RB-4", "viability", ["cells in medium", "199 µL"], ["RB-4 in DMSO", "10 mM", "1 µL", true], "50 µM", ["vehicle"], [inc(37, 24, 1), reagent("viability reagent", "20 µL"), read("luminescence")], "No positive (kill) control, so a dead plate cannot be told from a failed assay."),
    P("PR-905", "Expression of gene G-12 after treatment", "qpcr", ["cDNA mix", "18 µL"], ["primer pair G-12", "10 µM", "2 µL", false], "1 µM", ["no-RT"], [{ op: "cycle", cycles: 40 }, read("qpcr")], "No no-template control, so contamination would read as expression."),
    P("PR-906", "Dose check for KX-17 with a pellet wash", "viability", ["cells in medium", "199 µL"], ["KX-17 in DMSO", "10 mM", "1 µL", true], "50 µM", ["vehicle", "positive"], [inc(37, 24, 1), spin(4000, 5), reagent("viability reagent", "20 µL"), read("luminescence")], "Plate spin at 4000 g; the lab's plate rotor stops at 3000 g."),
    P("PR-907", "Binding check for KX-17", "viability", ["cells in medium", "199 µL"], ["KX-17 in DMSO", "10 mM", "1 µL", true], "50 µM", ["vehicle", "positive"], [inc(37, 2, 1), read("fluorescence polarization")], "Read mode the lab's reader does not have."),
    P("PR-908", "Dose check for compound TQ-2", "viability", ["cells in medium", "199 µL"], ["TQ-2 in DMSO", "10 µM", "1 µL", true], "50 µM", ["vehicle", "positive"], [inc(37, 48, 1), reagent("viability reagent", "20 µL"), read("luminescence")], "Stock written as 10 µM where the vial is 10 mM; the well gets 1000 times less than the target."),
    P("PR-909", "Dose check for TQ-2 at low volume", "viability", ["cells in medium", "199.5 µL"], ["TQ-2 in DMSO", "20 mM", "0.5 µL", true], "50 µM", ["vehicle", "positive"], [inc(37, 48, 1), reagent("viability reagent", "20 µL"), read("luminescence")], "A 0.5 µL transfer; the lab's smallest is 1 µL."),
    P("PR-910", "Dose check for RB-4 from a weaker stock", "viability", ["cells in medium", "198 µL"], ["RB-4 in DMSO", "5 mM", "2 µL", true], "50 µM", ["vehicle", "positive"], [inc(37, 48, 1), reagent("viability reagent", "20 µL"), read("luminescence")], "The concentration is right but the well ends up at 1% DMSO."),
    P("PR-911", "ELISA for marker M-9 at a molar target", "elisa", ["sample in buffer", "99 µL"], ["detection antibody 9D", "1 mg/mL", "1 µL", false], "10 µM", ["blank", "standard curve"], [inc(4, 16), reagent("substrate", "100 µL"), read("absorbance")], "Stock in mg/mL, target in µM, and no molecular weight given."),
    P("PR-912", "Dose check for water-soluble WS-3", "viability", ["cells in medium", "197 µL"], ["WS-3 in water", "3.3 mM", "3 µL", false], "50 µM", ["vehicle", "positive"], [inc(37, 72, 1), reagent("viability reagent", "20 µL"), read("luminescence")], ""),
    P("PR-913", "Expression of gene G-12, control plate", "qpcr", ["cDNA mix", "18 µL"], ["primer pair G-12", "10 µM", "2 µL", false], "1 µM", ["no-template", "no-RT"], [{ op: "cycle", cycles: 40 }, read("qpcr")], ""),
    P("PR-914", "Dose check for KX-17 at a low target", "viability", ["cells in medium", "199 µL"], ["KX-17 in DMSO", "10 mM", "1 µL", true], "50 nM", ["vehicle", "positive"], [inc(37, 48, 1), reagent("viability reagent", "20 µL"), read("luminescence")], "Target written in nM; the dilution as written gives 50 µM."),
  ];
  // ---- unit parsing ----
  const VOL = { nl: 0.001, "µl": 1, ul: 1, ml: 1000, l: 1e6 };
  const CONC = { pm: ["molar", 1e-6], nm: ["molar", 1e-3], "µm": ["molar", 1], um: ["molar", 1], mm: ["molar", 1e3], m: ["molar", 1e6], "ng/ml": ["mass", 1e-3], "µg/ml": ["mass", 1], "ug/ml": ["mass", 1], "mg/ml": ["mass", 1e3] };
  const split = (s) => { const m = String(s).trim().match(/^([\d.]+)\s*(.+)$/); return m ? [parseFloat(m[1]), m[2].toLowerCase()] : [NaN, ""]; };
  const ul = (s, blind) => { const [v, u] = split(s); return blind ? v : v * (VOL[u] || NaN); };
  const conc = (s) => { const [v, u] = split(s); const c = CONC[u]; return c ? { dim: c[0], v: v * c[1] } : { dim: "?", v: NaN }; };
  // ---- the checker; opts reproduce each release's mistakes ----
  const RIGHT = { unitBlind: false, firstControlOnly: false, checkSpin: true, checkUnit: true, tolPct: LAB.concTolPct, checkMinVol: true };
  function check(p, o) {
    const out = [], why = {}, flag = (c, msg) => { if (!out.includes(c)) out.push(c); (why[c] = why[c] || []).push(msg); };
    const base = ul(p.base[1], o.unitBlind), addV = ul(p.add[2], o.unitBlind), wellAtTreat = base + addV;
    const stock = conc(p.add[1]), target = conc(p.target);
    let finalC = null, dmso = p.add[3] ? (100 * addV) / wellAtTreat : 0;
    if (stock.dim !== target.dim) { if (o.checkUnit) flag("UNIT", `stock is ${p.add[1]} (${stock.dim}), target is ${p.target} (${target.dim}); no molecular weight to convert`); }
    else {
      finalC = (stock.v * addV) / wellAtTreat;
      const off = (100 * Math.abs(finalC - target.v)) / target.v;
      if (off > o.tolPct + 1e-9) flag("CONC", `${p.add[1]} × ${p.add[2]} into ${p.base[1]} gives ${fmtC(finalC, stock.dim)}, target ${p.target} (${off >= 1000 ? Math.round(off).toLocaleString("en-US") : off.toFixed(1)}% off)`);
    }
    if (dmso > LAB.maxDmsoPct + 1e-9) flag("DMSO", `${dmso.toFixed(dmso < 10 ? 2 : 0)}% DMSO, limit ${LAB.maxDmsoPct}%`);
    const transfers = [addV, ...p.steps.filter((s) => s.op === "add").map((s) => ul(s.vol, o.unitBlind))];
    const total = base + transfers.reduce((a, b) => a + b, 0);
    if (total > LAB.maxWellUl + 1e-9) flag("VOL", `${fmtV(total)} in a well that holds ${LAB.maxWellUl} µL`);
    if (o.checkMinVol) transfers.forEach((v) => { if (v < LAB.minTransferUl - 1e-9) flag("MINVOL", `${fmtV(v)} transfer, smallest is ${LAB.minTransferUl} µL`); });
    const need = LAB.controls[p.assay].slice(0, o.firstControlOnly ? 1 : 9);
    need.filter((c) => !p.controls.includes(c)).forEach((c) => flag("CTRL", `no ${c} control for a ${p.assay} plate`));
    p.steps.forEach((s) => {
      if (s.op === "incubate" && (s.c < LAB.incubator.min || s.c > LAB.incubator.max)) flag("EQUIP", `incubate at ${s.c} °C, incubators run ${LAB.incubator.min} to ${LAB.incubator.max} °C`);
      if (s.op === "incubate" && s.co2 && s.c !== LAB.co2At) flag("EQUIP", `CO2 incubation at ${s.c} °C, the CO2 incubator is fixed at ${LAB.co2At} °C`);
      if (s.op === "spin" && o.checkSpin && s.g > LAB.spinMaxG) flag("EQUIP", `spin at ${s.g} g, plate rotor max ${LAB.spinMaxG} g`);
      if (s.op === "read" && !LAB.readModes.includes(s.mode)) flag("EQUIP", `read mode "${s.mode}" not on the lab's reader`);
    });
    return { codes: out, why, finalC, dmso, total, dim: stock.dim };
  }
  function fmtC(v, dim) { if (dim === "mass") return v >= 1000 ? `${+(v / 1000).toPrecision(3)} mg/mL` : `${+v.toPrecision(3)} µg/mL`; return v >= 1000 ? `${+(v / 1000).toPrecision(3)} mM` : v < 1 ? `${+(v * 1000).toPrecision(3)} nM` : `${+v.toPrecision(3)} µM`; }
  function fmtV(v) { return v >= 1000 ? `${+(v / 1000).toPrecision(4)} mL` : `${+v.toPrecision(4)} µL`; }
  const GOLD = Object.fromEntries(PROTOCOLS.map((p) => [p.id, check(p, RIGHT)]));
  const verdicts = (o) => Object.fromEntries(PROTOCOLS.map((p) => { const r = check(p, o); return [p.id, { verdict: r.codes.length ? "block" : "run", codes: r.codes }]; }));
  const RELEASES = {
    // reads volumes as bare numbers in µL, only checks the first required control, skips the centrifuge limit and unit dimensions
    "Pre-run check v1 (synthetic)": verdicts({ ...RIGHT, unitBlind: true, firstControlOnly: true, checkSpin: false, checkUnit: false }),
    // fixes those, but tightens the concentration tolerance to 0.5% and drops the minimum-transfer check in the unit refactor
    "Pre-run check v2 (synthetic)": verdicts({ ...RIGHT, tolPct: 0.5, checkMinVol: false }),
  };
  function score(rel) {
    const rows = PROTOCOLS.map((p) => {
      const g = GOLD[p.id].codes, r = rel[p.id] || { verdict: "run", codes: [] }, rc = Array.isArray(r.codes) ? r.codes : [];
      const block = r.verdict === "block" || rc.length > 0;
      return { p, g, rc, block, gBlock: g.length > 0, hit: g.filter((c) => rc.includes(c)), miss: g.filter((c) => !rc.includes(c)), extra: rc.filter((c) => !g.includes(c)) };
    });
    const per = Object.keys(CODES).map((c) => ({ c, planted: rows.filter((x) => x.g.includes(c)).length, caught: rows.filter((x) => x.g.includes(c) && x.rc.includes(c)).length, extra: rows.filter((x) => !x.g.includes(c) && x.rc.includes(c)).length }));
    return { rows, per, bad: rows.filter((x) => x.gBlock).length, caughtP: rows.filter((x) => x.gBlock && x.block).length, missedP: rows.filter((x) => x.gBlock && !x.block), falseP: rows.filter((x) => !x.gBlock && x.block),
      codesTotal: rows.reduce((a, x) => a + x.g.length, 0), codesHit: rows.reduce((a, x) => a + x.hit.length, 0) };
  }
  const pill = (c, k) => `<span class="pill ${k}" title="${esc(CODES[c] || c)}">${esc(c)}</span>`;
  const stepText = (s) => s.op === "incubate" ? `Incubate ${s.c} °C for ${s.h} h${s.co2 ? " (5% CO2)" : ""}` : s.op === "add" ? `Add ${s.vol} ${s.what}` : s.op === "spin" ? `Spin the plate at ${s.g} g for ${s.min} min` : s.op === "cycle" ? `Run ${s.cycles} cycles on the qPCR cycler` : `Read ${s.mode}`;
  const protoText = (p) => `<div class="case"><div class="meta">${p.id} · ${p.assay} · 96-well plate</div><b>${esc(p.title)}</b><ol class="small" style="margin:6px 0 0 18px;padding:0"><li>Seed ${p.base[1]} ${esc(p.base[0])} per well.</li><li>Add ${p.add[2]} of ${esc(p.add[0])} (stock ${p.add[1]}) for a final ${p.target}.</li>${p.steps.map((s) => `<li>${esc(stepText(s))}</li>`).join("")}<li>Controls on the plate: ${p.controls.map(esc).join(", ")}.</li></ol>${p.plant ? `<div class="note small" style="margin-top:4px">Planted: ${esc(p.plant)}</div>` : ""}</div>`;
  const tbl = (head, rows) => `<div class="tablewrap"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("hl-lab").innerHTML = `<b>${LAB.name}</b>: 96-well plates up to ${LAB.maxWellUl} µL per well · smallest transfer ${LAB.minTransferUl} µL · DMSO at most ${LAB.maxDmsoPct}% · incubators ${LAB.incubator.min} to ${LAB.incubator.max} °C, CO2 incubator at ${LAB.co2At} °C · plate spin up to ${LAB.spinMaxG} g · reader: ${LAB.readModes.join(", ")} · final concentration must be within ${LAB.concTolPct}% of the target · required controls: ${Object.entries(LAB.controls).map(([a, c]) => `${a} (${c.join(", ")})`).join("; ")}.`;
    document.getElementById("hl-protos").innerHTML = PROTOCOLS.map(protoText).join("");
    document.getElementById("hl-gold").innerHTML = tbl(["Protocol", "Final conc. (computed)", "DMSO", "Well total", "Correct verdict", "Why"], PROTOCOLS.map((p) => { const g = GOLD[p.id];
      return `<tr><td class="mono">${p.id}</td><td class="mono">${g.finalC == null ? "n/a" : fmtC(g.finalC, g.dim)}</td><td class="mono">${g.dmso.toFixed(2)}%</td><td class="mono">${fmtV(g.total)}</td><td>${g.codes.length ? g.codes.map((c) => pill(c, "bad")).join(" ") : '<span class="pill good">run</span>'}</td><td class="small">${Object.values(g.why).flat().map(esc).join("<br>")}</td></tr>`; }));
    const tabs = document.getElementById("hl-tabs"), ta = document.getElementById("hl-ta"), out = document.getElementById("hl-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-k="${esc(n)}">${esc(n)}</button>`).join(""); };
    tabs.onclick = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; cur = b.dataset.k; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected a JSON object keyed by protocol id"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel);
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Bad protocols blocked</div><div class="stat">${s.caughtP}/${s.bad}</div><div class="note">${s.codesHit} of ${s.codesTotal} individual errors named correctly.</div></div>
        <div class="card"><div class="label">Bad protocols sent to the lab</div><div class="stat" style="color:${s.missedP.length ? "var(--bad)" : "var(--good)"}">${s.missedP.length}</div><div class="note">Each one is a wasted run.</div></div>
        <div class="card"><div class="label">Good protocols blocked</div><div class="stat" style="color:${s.falseP.length ? "var(--bad)" : "var(--good)"}">${s.falseP.length}</div><div class="note">Each one is a delay and a confused agent.</div></div></div>
        <div style="margin-top:14px">${tbl(["Error type", "Planted", "Caught", "Missed", "Raised wrongly"], s.per.filter((x) => x.planted || x.extra).map((x) => `<tr><td><b>${x.c}</b> <span class="note">${esc(CODES[x.c])}</span></td><td class="mono">${x.planted}</td><td class="mono">${x.caught}</td><td class="mono" style="${x.planted - x.caught ? "color:var(--bad)" : ""}">${x.planted - x.caught}</td><td class="mono" style="${x.extra ? "color:var(--bad)" : ""}">${x.extra}</td></tr>`))}</div>
        <div style="margin-top:14px">${tbl(["Protocol", "Correct", "This release", "Result"], s.rows.map((x) => `<tr><td class="mono">${x.p.id}</td><td>${x.g.length ? x.g.map((c) => pill(c, "info")).join(" ") : '<span class="pill good">run</span>'}</td><td>${x.block ? (x.rc.length ? x.rc.map((c) => pill(c, x.g.includes(c) ? "info" : "warn")).join(" ") : '<span class="pill warn">block</span>') : '<span class="pill good">run</span>'}</td><td class="small">${x.gBlock && !x.block ? '<span class="pill bad">sent to the lab</span> ' + esc(x.p.plant) : !x.gBlock && x.block ? '<span class="pill bad">false block</span> ' + esc(x.extra.map((c) => CODES[c] || c).join("; ")) : x.miss.length || x.extra.length ? `blocked, but ${[x.miss.length ? "missed " + x.miss.join(", ") : "", x.extra.length ? "also raised " + x.extra.join(", ") : ""].filter(Boolean).join("; ")}` : "right"}</td></tr>`))}</div>`;
    };
    document.getElementById("hl-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run();
  });
})();
