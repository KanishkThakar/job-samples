/* End-of-line supercapacitor test data set (demo). Six synthetic rolls of an invented thin pouch cell, 240 logged
   units with capacitance, ESR and leakage readings, and problems planted on purpose: warm units measured straight
   off the line, a worn fixture that adds contact resistance, leakage read before the hold time is over, a slow
   capacitance drift and a slow ESR drift within a roll, one real defect, eight units logged under the wrong roll,
   and a roll whose wider spread is in fact normal. Each unit is marked pass, fail or retest with the reason, from the
   hidden true values and the known test conditions. Two simulated pass/fail and process-alarm versions are scored on
   units judged correctly, weak units passed, good units scrapped, false alarms and drifts caught before they cross
   the limit. The cell, its limits, the temperature coefficients and every reading are invented placeholders.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const R = rng(20261208);
  const gauss = () => { const u = 1 - R(), v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  // ---------------- invented cell and test plan (simplified placeholders, not a real datasheet or standard) ----------------
  const SPEC = { Cmin: 340, Cmax: 460, Cnom: 400, ESRmax: 1.5, ESRnom: 0.95, Lmax: 4.0, hold: 1800 };
  const TC = { C: 0.003, ESR: -0.012, Ldouble: 10 }; // per °C from 25 °C; leakage doubles every 10 °C
  const WEAR = 0.55; // Ω of contact resistance from the worn fixture
  const holdFactor = (t) => (1 + 4 * Math.exp(-t / 400)) / (1 + 4 * Math.exp(-SPEC.hold / 400)); // leakage still decaying
  const PARAMS = { C: { label: "Capacitance", unit: "mF", d: 1 }, ESR: { label: "ESR", unit: "Ω", d: 3 }, L: { label: "Leakage", unit: "µA", d: 2 } };

  // ---------------- physical units (hidden truth) ----------------
  const phys = [];
  function make(roll, i, cm, cs, em, es, extra) {
    const u = Object.assign({ roll, i, C: cm + cs * gauss(), ESR: em + es * gauss(), L: 1.6 * Math.exp(0.35 * gauss()), tags: [] }, extra || {});
    phys.push(u); return u;
  }
  for (let i = 1; i <= 40; i++) make("R1", i, 400, 16, 0.95, 0.08, { tags: ["normal wide spread"] });
  for (let i = 1; i <= 40; i++) make("R2", i, 401, 9, 0.95, 0.08);
  for (let i = 1; i <= 40; i++) make("R3", i, 398, 9, 0.95, 0.08);
  for (let i = 1; i <= 40; i++) make("R4", i, 404 - 1.9 * (i - 1), 5, 0.95, 0.08, { tags: ["capacitance drift"] });
  for (let i = 1; i <= 48; i++) make("R5", i, 408, 8, 0.95, 0.08);
  for (let i = 1; i <= 32; i++) make("R6", i, 392, 8, i <= 14 ? 0.95 : 0.95 + 0.04 * (i - 14), i <= 14 ? 0.07 : 0.05, { tags: i > 14 ? ["ESR drift"] : [] });
  const P = (roll, i) => phys.find((u) => u.roll === roll && u.i === i);
  Object.assign(P("R2", 4), { ESR: 1.56 }); P("R2", 4).tags.push("weak unit, warm");
  Object.assign(P("R2", 7), { C: 452 }); P("R2", 7).tags.push("good unit, warm");
  Object.assign(P("R3", 17), { C: 318, ESR: 4.8, L: 22 }); P("R3", 17).tags.push("real defect");

  // ---------------- the end-of-line log (what the tester recorded) ----------------
  const START = { R1: "07:00", R2: "08:00", R3: "09:00", R4: "10:00", R5: "11:00", R6: "13:30" };
  const clock = (hhmm, sec) => { const s = +hhmm.slice(0, 2) * 3600 + +hhmm.slice(3) * 60 + sec; return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, "0")).join(":"); };
  const LOG = [];
  function logUnit(u, roll, unit, testedIn, pos) {
    const warm = u.roll === "R2" && u.i <= 10, T = warm ? 36 + 4 * R() : 24.8 + 0.4 * R();
    const seq = pos + 1; // position in the test session
    const fixture = seq % 2 ? "F1" : ["R4", "R5", "R6"].includes(testedIn) ? "F2b" : "F2";
    const worn = fixture === "F2" && (testedIn === "R3" || (testedIn === "R2" && seq >= 21));
    const hold = testedIn === "R5" && seq >= 8 && seq <= 15 ? 60 : SPEC.hold;
    const dT = T - 25;
    const row = { key: roll + "-" + String(unit).padStart(2, "0"), roll, unit, time: clock(START[testedIn], pos * 25), T: +T.toFixed(1), fixture, hold,
      Cm: +(u.C * (1 + TC.C * dT)).toFixed(1), ESRm: +(u.ESR * (1 + TC.ESR * dT) + (worn ? WEAR : 0)).toFixed(3), Lm: +(u.L * Math.pow(2, dT / TC.Ldouble) * holdFactor(hold)).toFixed(2),
      truth: u, warm, worn, mixed: roll !== u.roll };
    LOG.push(row);
  }
  ["R1", "R2", "R3", "R4"].forEach((r) => phys.filter((u) => u.roll === r).forEach((u) => logUnit(u, r, u.i, r, u.i - 1)));
  phys.filter((u) => u.roll === "R5" && u.i <= 40).forEach((u) => logUnit(u, "R5", u.i, "R5", u.i - 1));
  phys.filter((u) => u.roll === "R5" && u.i > 40).forEach((u) => logUnit(u, "R6", u.i - 40, "R5", u.i - 1)); // last 8 units of R5 logged as R6
  phys.filter((u) => u.roll === "R6").forEach((u) => logUnit(u, "R6", u.i + 8, "R6", u.i - 1));
  const ROLLS = ["R1", "R2", "R3", "R4", "R5", "R6"];

  // ---------------- hand marks (gold), from the hidden truth and the known test conditions ----------------
  function mark(r) {
    const t = r.truth, why = [], badESRreading = r.worn && r.ESRm > SPEC.ESRmax, badLreading = r.hold < SPEC.hold && r.Lm > SPEC.Lmax;
    if (t.C < SPEC.Cmin || t.C > SPEC.Cmax) why.push(`capacitance ${t.C.toFixed(1)} mF at 25 °C is outside ${SPEC.Cmin}–${SPEC.Cmax}`);
    if (!badESRreading && t.ESR > SPEC.ESRmax) why.push(`ESR ${t.ESR.toFixed(2)} Ω at 25 °C is above ${SPEC.ESRmax}`);
    if (!badLreading && t.L > SPEC.Lmax) why.push(`leakage ${t.L.toFixed(2)} µA is above ${SPEC.Lmax}`);
    const ctx = [r.warm ? `warm unit (${r.T} °C), judged at 25 °C` : "", r.mixed ? `logged as ${r.roll}, belongs to ${t.roll} (tested ${r.time})` : "", t.tags.includes("real defect") ? "single real defect" : ""].filter(Boolean);
    if (why.length) return { v: "fail", why: why.concat(ctx).join("; ") };
    if (badESRreading) return { v: "retest", why: `worn fixture F2 adds about ${WEAR} Ω; retest on another fixture` };
    if (badLreading) return { v: "retest", why: `leakage read after ${r.hold} s instead of ${SPEC.hold} s` };
    return { v: "pass", why: ctx.length ? ctx.join("; ") : r.worn ? "worn fixture, but still within limits" : r.hold < SPEC.hold ? "short hold, but leakage still within limit" : "within limits" };
  }
  LOG.forEach((r) => (r.gold = mark(r)));
  const crossAt = (roll, f) => { const r = LOG.find((x) => x.roll === roll && !x.mixed && f(x.truth)); return r ? r.unit : null; };
  const GOLD_ALARMS = [
    { roll: "R4", param: "C", type: "drift", cross: crossAt("R4", (t) => t.C < SPEC.Cmin), what: "capacitance drifting down across the roll" },
    { roll: "R6", param: "ESR", type: "drift", cross: crossAt("R6", (t) => t.ESR > SPEC.ESRmax), what: "ESR creeping up in the second half of the roll" },
    { roll: "R6", param: null, type: "mix", cross: null, what: "units 1–8 are the last 8 units of R5 (tested 11:16–11:19, before R6 started at 13:30)" },
  ];

  // ---------------- two simulated versions ----------------
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function v1() {
    const verdicts = {}, alarms = [];
    for (const r of LOG) {
      const why = [];
      if (r.Cm < SPEC.Cmin || r.Cm > SPEC.Cmax) why.push("capacitance out of limits"); if (r.ESRm > SPEC.ESRmax) why.push("ESR above limit"); if (r.Lm > SPEC.Lmax) why.push("leakage above limit");
      verdicts[r.key] = why.length ? { v: "fail", why: why.join("; ") } : { v: "pass", why: "raw readings within limits" };
    }
    for (const roll of ROLLS) for (const [p, bad] of [["C", (r) => r.Cm < SPEC.Cmin || r.Cm > SPEC.Cmax], ["ESR", (r) => r.ESRm > SPEC.ESRmax], ["L", (r) => r.Lm > SPEC.Lmax]]) {
      let run = 0; for (const r of LOG.filter((x) => x.roll === roll)) { run = bad(r) ? run + 1 : 0; if (run === 3) { alarms.push({ roll, unit: r.unit, param: p, type: "run", note: "3 units in a row out of limits" }); break; } }
    }
    return { verdicts, alarms };
  }
  const NB = 8, LW = 3, GZ = 6; // v2: baseline units, EWMA limit width, glitch threshold (robust z)
  function v2() {
    const verdicts = {}, alarms = [], c = {};
    for (const r of LOG) { const dT = r.T - 25; c[r.key] = { C: r.Cm / (1 + TC.C * dT), ESR: r.ESRm / (1 + TC.ESR * dT), L: r.Lm / Math.pow(2, dT / TC.Ldouble) }; }
    for (const roll of ROLLS) {
      const rows = LOG.filter((x) => x.roll === roll);
      const f2 = rows.filter((x) => x.fixture === "F2"), f1 = rows.filter((x) => x.fixture === "F1");
      const suspect = f2.length > 4 && median(f2.map((x) => c[x.key].ESR)) - median(f1.map((x) => c[x.key].ESR)) > 0.2;
      const rz = {}; for (const p of ["C", "ESR", "L"]) { const vals = rows.map((x) => (p === "L" ? Math.log(c[x.key][p]) : c[x.key][p])), m = median(vals), mad = median(vals.map((v) => Math.abs(v - m))) * 1.4826; rz[p] = (x) => Math.abs(((p === "L" ? Math.log(c[x.key][p]) : c[x.key][p]) - m) / mad); }
      for (const r of rows) {
        const k = c[r.key], why = [];
        if (r.hold < SPEC.hold && k.L > SPEC.Lmax) { verdicts[r.key] = { v: "retest", why: "hold time too short for the leakage reading" }; continue; }
        if (suspect && r.fixture === "F2" && k.ESR > SPEC.ESRmax) { verdicts[r.key] = { v: "retest", why: "fixture F2 reads high on this roll" }; continue; }
        if (["C", "ESR", "L"].some((p) => rz[p](r) > GZ)) { verdicts[r.key] = { v: "retest", why: "far from the rest of the roll: treated as a measurement glitch" }; continue; }
        if (k.C < SPEC.Cmin || k.C > SPEC.Cmax) why.push("capacitance out of limits at 25 °C"); if (k.ESR > SPEC.ESRmax) why.push("ESR above limit at 25 °C"); if (k.L > SPEC.Lmax) why.push("leakage above limit");
        verdicts[r.key] = why.length ? { v: "fail", why: why.join("; ") } : { v: "pass", why: "within limits after temperature correction" };
      }
      // EWMA drift alarm per roll, baseline = mean of the first NB usable units, sigma from history
      const lam = 0.2, SIG = { C: 9, ESR: 0.08 }, k = Math.sqrt(lam / (2 - lam));
      for (const p of ["C", "ESR"]) {
        const use = rows.filter((x) => verdicts[x.key].v !== "retest" && !(p === "ESR" && suspect && x.fixture === "F2"));
        if (use.length < 8) continue;
        const base = use.slice(0, NB).reduce((a, x) => a + c[x.key][p], 0) / NB; let z = base;
        for (const x of use.slice(NB)) { z = lam * c[x.key][p] + (1 - lam) * z; if (Math.abs(z - base) > LW * SIG[p] * k) { alarms.push({ roll, unit: x.unit, param: p, type: "drift", note: `EWMA moved ${(z - base > 0 ? "+" : "") + (z - base).toFixed(p === "C" ? 1 : 3)} ${PARAMS[p].unit} from the roll's first ${NB} units` }); break; } }
      }
    }
    return { verdicts, alarms };
  }
  const VERSIONS = {
    "Line rules v1": { note: "Simulated first version: raw readings against the limits, nothing else; an alarm after 3 units in a row out of limits.", out: v1() },
    "Line rules v2": { note: "Simulated second version: corrects readings to 25 °C, retests short-hold leakage and a fixture that reads high, treats far outliers as measurement glitches, and runs an EWMA drift alarm per roll against the mean of the roll's first 8 usable units.", out: v2() },
  };

  // ---------------- scorer ----------------
  function score(out) {
    out = out || {}; const V = out.verdicts || {}, A = out.alarms || [];
    const rows = LOG.map((r) => { const got = V[r.key] ? (typeof V[r.key] === "string" ? { v: V[r.key] } : V[r.key]) : { v: "missing" }; return { r, got, ok: got.v === r.gold.v }; });
    const weak = rows.filter((x) => x.r.gold.v === "fail" && x.got.v === "pass"), scrapped = rows.filter((x) => x.r.gold.v !== "fail" && x.got.v === "fail");
    const used = new Set();
    const gold = GOLD_ALARMS.map((g) => {
      const hit = A.find((a) => a.roll === g.roll && (g.type === "mix" ? a.type === "mix" : a.param === g.param && a.type !== "mix"));
      if (hit) used.add(hit);
      return { g, hit, inTime: !!hit && (g.type === "mix" || (g.cross !== null && hit.unit < g.cross)) };
    });
    const falseA = A.filter((a) => !used.has(a));
    const drifts = gold.filter((x) => x.g.type === "drift");
    return { rows, ok: rows.filter((x) => x.ok).length, n: rows.length, weak, scrapped, gold, falseA,
      driftsInTime: drifts.filter((x) => x.inTime).length, driftsN: drifts.length, mixFound: gold.filter((x) => x.g.type === "mix" && x.hit).length };
  }

  // ---------------- UI ----------------
  let cur = Object.keys(VERSIONS)[0], roll = "R4", param = "C", custom = null;
  const outFor = () => (cur === "Your output" ? custom : VERSIONS[cur].out);
  const COL = { pass: "#1f7a4d", fail: "#b3261e", retest: "#b07800" };
  const PLANT = { R1: "normal wide spread", R2: "warm units 1–10 · fixture F2 wears from unit 21", R3: "worn fixture F2 · one real defect", R4: "slow capacitance drift", R5: "short leakage hold, units 8–15", R6: "8 units from R5 · slow ESR drift" };
  const val = (r, p) => (p === "C" ? r.Cm : p === "ESR" ? r.ESRm : r.Lm);
  function chart(S) {
    const rows = LOG.filter((x) => x.roll === roll), W = 660, H = 270, l = 52, rgt = 12, t = 14, b = 34;
    const lim = param === "C" ? [SPEC.Cmin, SPEC.Cmax] : param === "ESR" ? [SPEC.ESRmax] : [SPEC.Lmax];
    let lo = Math.min(...rows.map((r) => val(r, param)), ...lim), hi = Math.max(...rows.map((r) => val(r, param)), ...lim);
    if (param !== "C") lo = 0; const pad = (hi - lo) * 0.08; lo -= param === "C" ? pad : 0; hi += pad;
    const x = (u) => l + ((u - 0.5) / 40) * (W - l - rgt), y = (v) => t + (1 - (v - lo) / (hi - lo)) * (H - t - b);
    const res = Object.fromEntries(S.rows.filter((q) => q.r.roll === roll).map((q) => [q.r.key, q]));
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${PARAMS[param].label} readings for ${roll}">`;
    for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4; g += `<line x1="${l}" x2="${W - rgt}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${l - 6}" y="${y(v) + 4}" font-size="10.5" text-anchor="end" fill="#5d6170">${v.toFixed(PARAMS[param].d === 1 ? 0 : 2)}</text>`; }
    for (let u = 5; u <= 40; u += 5) g += `<text x="${x(u)}" y="${H - b + 15}" font-size="10.5" text-anchor="middle" fill="#5d6170">${u}</text>`;
    g += `<text x="${(W + l) / 2}" y="${H - 4}" font-size="11" text-anchor="middle" fill="#5d6170">unit in the log for ${roll}</text>`;
    lim.forEach((v) => (g += `<line x1="${l}" x2="${W - rgt}" y1="${y(v)}" y2="${y(v)}" stroke="#b3261e" stroke-dasharray="5 4"/><text x="${l + 4}" y="${y(v) - 4}" font-size="10.5" text-anchor="start" fill="#b3261e">limit ${v}</text>`));
    GOLD_ALARMS.filter((a) => a.roll === roll && a.type === "drift" && a.param === param && a.cross).forEach((a) => (g += `<line x1="${x(a.cross)}" x2="${x(a.cross)}" y1="${t}" y2="${H - b}" stroke="#b3261e" stroke-dasharray="2 3"/><text x="${x(a.cross) - 3}" y="${H - b - 6}" font-size="10.5" text-anchor="end" fill="#b3261e">crosses at unit ${a.cross}</text>`));
    if (roll === "R6") g += `<rect x="${x(0.5)}" y="${t}" width="${x(8.5) - x(0.5)}" height="${H - t - b}" fill="#e8eefe" opacity=".7"/><text x="${x(0.7)}" y="${H - b - 6}" font-size="10.5" fill="#2f5bea">really R5</text>`;
    ((outFor() || {}).alarms || []).filter((a) => a.roll === roll && (a.param === param || a.type === "mix")).forEach((a) => (g += `<line x1="${x(a.unit)}" x2="${x(a.unit)}" y1="${t}" y2="${H - b}" stroke="#2f5bea" stroke-width="2"/><text x="${x(a.unit) + 3}" y="${t + 24}" font-size="10.5" fill="#2f5bea">alarm (${esc(a.type)})</text>`));
    for (const r of rows) {
      const q = res[r.key], cx = x(r.unit), cy = y(val(r, param));
      g += `<circle cx="${cx}" cy="${cy}" r="4.2" fill="${COL[r.gold.v]}"${r.fixture === "F2" && r.worn ? ' fill-opacity=".45"' : ""}><title>${esc(r.key)} · ${r.time} · ${r.T} °C · ${r.fixture} · hold ${r.hold} s · ${val(r, param)} ${PARAMS[param].unit} · hand mark ${r.gold.v}: ${esc(r.gold.why)}${q ? ` · version: ${esc(q.got.v)}` : ""}</title></circle>`;
      if (q && !q.ok) g += `<circle cx="${cx}" cy="${cy}" r="8" fill="none" stroke="#17181c" stroke-width="1.5"/>`;
    }
    return g + "</svg>";
  }
  function render() {
    const S = score(outFor());
    $("lig-tabs").innerHTML = Object.keys(VERSIONS).concat(custom ? ["Your output"] : []).map((n) => `<button data-v="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    $("lig-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; $("lig-ta").value = JSON.stringify(outFor(), null, 1); render(); }));
    $("lig-note").textContent = VERSIONS[cur] ? VERSIONS[cur].note : "Your pasted output.";
    $("lig-stats").innerHTML = `<div class="card"><div class="label">Units judged correctly</div><div class="stat">${S.ok}<small> / ${S.n}</small></div><div class="note small">pass, fail or retest, as marked by hand</div></div>
      <div class="card"><div class="label">Weak passed · good scrapped</div><div class="stat">${S.weak.length}<small> · ${S.scrapped.length}</small></div><div class="note small">fail marked pass · pass or retest marked fail</div></div>
      <div class="card"><div class="label">Drifts caught before the limit</div><div class="stat">${S.driftsInTime}<small> / ${S.driftsN}</small></div><div class="note small">roll mix-up found ${S.mixFound}/1 · ${S.falseA.length} false alarm${S.falseA.length === 1 ? "" : "s"}</div></div>`;
    $("lig-rolls").innerHTML = ROLLS.map((rl) => { const rr = S.rows.filter((q) => q.r.roll === rl), ok = rr.filter((q) => q.ok).length, fa = S.falseA.filter((a) => a.roll === rl).length;
      return `<div class="case lig-item ${rl === roll ? "lig-sel" : ""}" data-r="${rl}"><b>${rl}</b> <span class="meta">${esc(PLANT[rl])}</span><div class="bar" style="margin:6px 0"><span style="width:${(100 * ok) / rr.length}%"></span></div><div class="small">${ok}/${rr.length} judged right${fa ? ` · <span class="pill warn">${fa} false alarm${fa === 1 ? "" : "s"}</span>` : ""}</div></div>`; }).join("");
    $("lig-rolls").querySelectorAll(".lig-item").forEach((d) => (d.onclick = () => { roll = d.dataset.r; render(); }));
    $("lig-params").innerHTML = Object.entries(PARAMS).map(([k, p]) => `<button data-p="${k}" class="${k === param ? "on" : ""}">${p.label}</button>`).join("");
    $("lig-params").querySelectorAll("button").forEach((b) => (b.onclick = () => { param = b.dataset.p; render(); }));
    $("lig-chart").innerHTML = chart(S) + `<div class="note small">Dots are the logged readings, coloured by the hand mark: <span style="color:${COL.pass}">pass</span>, <span style="color:${COL.fail}">fail</span>, <span style="color:${COL.retest}">retest</span>. A black ring means this version judged the unit differently. Pale dots were measured on the worn fixture. Blue lines are this version's alarms. Hover a dot for its log line.</div>`;
    const alarmRows = S.gold.filter((x) => x.g.roll === roll).map((x) => `<div class="case ${x.inTime ? "pass" : "fail"} small"><b>${x.g.type === "mix" ? "Roll mix-up" : PARAMS[x.g.param].label + " drift"}</b>: ${esc(x.g.what)}${x.g.cross ? `; first unit past the limit is ${x.g.cross}` : ""}. ${x.hit ? (x.inTime ? `<span class="pill good">caught at unit ${x.hit.unit}</span>` : `<span class="pill bad">caught late, at unit ${x.hit.unit}</span>`) : '<span class="pill bad">missed</span>'}</div>`)
      .concat(S.falseA.filter((a) => a.roll === roll).map((a) => `<div class="case fail small"><span class="pill warn">false alarm</span> ${esc(PARAMS[a.param] ? PARAMS[a.param].label : a.param)} at unit ${a.unit}: ${esc(a.note || "")}. ${roll === "R1" ? "The hand marks call this roll's wider spread normal: every unit is inside the limits." : roll === "R6" ? "The step comes from the 8 R5 units at the top of the log, not from the process." : roll === "R5" ? "These are the short-hold leakage readings, not a process change." : roll === "R3" ? "On this roll the worn fixture inflates ESR on every other unit, and unit 17 is a single real defect: no process change." : ""}</div>`)).join("");
    $("lig-alarms").innerHTML = alarmRows || '<div class="note small">No process problem planted on this roll and no alarm raised.</div>';
    const diff = S.rows.filter((q) => q.r.roll === roll && !q.ok);
    const tr = (q) => `<tr><td class="mono small">${q.r.key}</td><td class="mono small">${q.r.time}</td><td class="mono small">${q.r.T}</td><td class="mono small">${q.r.fixture}</td><td class="mono small">${q.r.hold}</td><td class="mono small">${q.r.Cm}</td><td class="mono small">${q.r.ESRm}</td><td class="mono small">${q.r.Lm}</td>
      <td class="small"><span class="pill ${q.r.gold.v === "pass" ? "good" : q.r.gold.v === "fail" ? "bad" : "warn"}">${q.r.gold.v}</span> ${esc(q.r.gold.why)}</td><td class="small"><span class="pill ${q.ok ? "good" : "bad"}">${esc(q.got.v)}</span> ${esc(q.got.why || "")}</td></tr>`;
    const head = "<tr><th>Unit</th><th>Time</th><th>°C</th><th>Fixture</th><th>Hold s</th><th>C mF</th><th>ESR Ω</th><th>Leak µA</th><th>Hand mark</th><th>This version</th></tr>";
    $("lig-diff").innerHTML = diff.length ? `<div class="label">${diff.length} unit${diff.length === 1 ? "" : "s"} on ${roll} judged differently from the hand marks</div><div class="tablewrap"><table>${head}${diff.map(tr).join("")}</table></div>` : `<div class="note small">Every unit on ${roll} is judged as marked by hand.</div>`;
    $("lig-log").innerHTML = `<summary>Full end-of-line log for ${roll} (${S.rows.filter((q) => q.r.roll === roll).length} units)</summary><div class="tablewrap" style="margin-top:8px"><table>${head}${S.rows.filter((q) => q.r.roll === roll).map(tr).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("lig-spec").innerHTML = `<div class="label">Invented cell and test plan (placeholders)</div><div class="small">Capacitance ${SPEC.Cmin}–${SPEC.Cmax} mF (nominal ${SPEC.Cnom}), ESR at most ${SPEC.ESRmax} Ω, leakage at most ${SPEC.Lmax} µA after a ${SPEC.hold} s hold, all at 25 °C. Readings are corrected to 25 °C with +${(TC.C * 100).toFixed(1)}%/°C for capacitance and ${(TC.ESR * 100).toFixed(1)}%/°C for ESR; leakage doubles every ${TC.Ldouble} °C. Fixtures alternate F1/F2 by unit; F2 was replaced (F2b) before R4.</div>`;
    $("lig-ta").value = JSON.stringify(outFor(), null, 1);
    $("lig-go").onclick = () => {
      try { const o = JSON.parse($("lig-ta").value); if (!o || typeof o !== "object" || !o.verdicts) throw new Error("expected {verdicts: {...}, alarms: [...]}"); custom = o; cur = "Your output"; $("lig-msg").textContent = "Scored."; render(); }
      catch (e) { $("lig-msg").textContent = "Could not read JSON: " + e.message; }
    };
    render();
  });
})();
