/* Part cost estimate backtest (demo). Past parts with geometry, material and batch size, plus the two quotes that came
   back for each (additive and conventional). Every estimator release is replayed against them: the script reports
   error by process, material and batch size, and lists the parts where the release's AM-or-not recommendation differs
   from what the quotes showed. Parts, quotes and every rate are synthetic, generated from a fixed seed; the rates are
   not market prices. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Materials (synthetic rates, € per cm³ of material, and AM machine rate per cm³ built).
  const MAT = {
    "PA12": { fam: "polymer", am: "Powder bed polymer", conv: "Injection moulding or CNC", mat: 0.12, mach: 0.25, stock: 0.02 },
    "Aluminium": { fam: "metal", am: "Laser powder bed metal", conv: "CNC", mat: 0.35, mach: 1.3, stock: 0.03 },
    "Stainless 316L": { fam: "metal", am: "Laser powder bed metal", conv: "CNC", mat: 0.5, mach: 1.7, stock: 0.06 },
  };
  const NAMES = ["bracket", "manifold", "housing", "clip", "duct", "gripper jaw", "heat sink", "cover", "lever", "nozzle"];
  const BATCHES = [1, 5, 20, 50, 200, 1000];

  // Hidden "true" cost models. They generate the quotes; no estimator sees them.
  function trueAM(p) {
    const m = MAT[p.mat]; const sup = m.fam === "metal" ? p.overhang * p.vol * 0.6 : 0;
    const post = m.fam === "metal" ? 38 + 160 / p.batch : 3 + 0.02 * p.vol;
    return m.mat * (p.vol + sup) + m.mach * (p.vol + sup) + 0.01 * p.box + post + (m.fam === "metal" ? 260 : 70) / p.batch;
  }
  function trueConv(p) {
    const m = MAT[p.mat]; const removed = p.box - p.vol;
    const cnc = m.stock * p.box * 10 + removed * (m.fam === "metal" ? 0.09 : 0.04) * (1 + 3 * p.complex) + 22 + (420 + 300 * p.complex) / p.batch;
    if (m.fam === "polymer" && p.complex < 0.7) return Math.min(cnc, 0.05 * p.vol + 0.6 + 9000 / p.batch);
    return cnc;
  }
  function makeParts() {
    const r = rng(5150); const out = []; const mats = Object.keys(MAT);
    for (let i = 0; i < 30; i++) {
      const mat = mats[i % 3]; const vol = +(8 + 140 * r() * r()).toFixed(1); const box = +(vol * (1.6 + 4 * r())).toFixed(1);
      const p = { id: `P-9${String(i + 1).padStart(2, "0")}`, name: NAMES[Math.floor(r() * NAMES.length)], mat, vol, box,
        overhang: +(0.05 + 0.6 * r()).toFixed(2), complex: +(r() * r() + (r() < 0.25 ? 0.5 : 0)).toFixed(2), batch: BATCHES[Math.floor(r() * BATCHES.length)] };
      p.complex = Math.min(1, p.complex);
      p.qAM = +(trueAM(p) * Math.exp(0.08 * gauss(r))).toFixed(2);
      p.qConv = +(trueConv(p) * Math.exp(0.08 * gauss(r))).toFixed(2);
      out.push(p);
    }
    return out;
  }
  const PARTS = makeParts();

  // Estimator releases: each returns { am, conv } in € per part from the visible fields only.
  const RELEASES = {
    "Estimator v1 (synthetic)": {
      note: "Prices AM on part volume only: no support material and no post-processing.",
      est: (p) => { const m = MAT[p.mat]; return { am: (m.mat + m.mach) * p.vol + 0.01 * p.box + (m.fam === "metal" ? 260 : 70) / p.batch, conv: convEst(p) }; },
    },
    "Estimator v2 (synthetic)": {
      note: "Adds support volume and post-processing for metal, but uses a flat €35 per part finishing cost for polymer, whatever the batch.",
      est: (p) => { const m = MAT[p.mat]; const sup = m.fam === "metal" ? p.overhang * p.vol * 0.6 : 0; const post = m.fam === "metal" ? 40 + 150 / p.batch : 35;
        return { am: (m.mat + m.mach) * (p.vol + sup) + 0.01 * p.box + post + (m.fam === "metal" ? 260 : 70) / p.batch, conv: convEst(p) }; },
    },
  };
  // Both releases share the same conventional estimator, so the comparison isolates the AM side.
  function convEst(p) {
    const m = MAT[p.mat]; const removed = p.box - p.vol;
    const cnc = m.stock * p.box * 10 + removed * (m.fam === "metal" ? 0.09 : 0.04) * (1 + 3 * p.complex) + 22 + (420 + 300 * p.complex) / p.batch;
    return m.fam === "polymer" && p.complex < 0.7 ? Math.min(cnc, 0.05 * p.vol + 0.6 + 9000 / p.batch) : cnc;
  }

  const bucket = (b) => (b <= 5 ? "1 to 5" : b <= 50 ? "20 to 50" : "200 or more");
  function replay(rel) {
    const rows = PARTS.map((p) => {
      const e = rel.est(p); const amErr = (e.am - p.qAM) / p.qAM, convErr = (e.conv - p.qConv) / p.qConv;
      const recAM = e.am < e.conv, trueAMbest = p.qAM < p.qConv;
      return { p, e, amErr, convErr, recAM, trueAMbest, flip: recAM !== trueAMbest, cost: recAM !== trueAMbest ? Math.abs(p.qAM - p.qConv) * p.batch : 0 };
    });
    const mape = (xs) => (xs.length ? (100 * xs.reduce((a, x) => a + Math.abs(x), 0)) / xs.length : 0);
    const bias = (xs) => (xs.length ? (100 * xs.reduce((a, x) => a + x, 0)) / xs.length : 0);
    const seg = (key) => { const g = {}; rows.forEach((r) => { const k = key(r.p); (g[k] = g[k] || []).push(r); }); return Object.entries(g).map(([k, rs]) => ({ k, n: rs.length, am: mape(rs.map((r) => r.amErr)), amBias: bias(rs.map((r) => r.amErr)), conv: mape(rs.map((r) => r.convErr)) })); };
    return { rows, am: mape(rows.map((r) => r.amErr)), conv: mape(rows.map((r) => r.convErr)), byProc: seg((p) => MAT[p.mat].am), byMat: seg((p) => p.mat), byBatch: seg((p) => bucket(p.batch)), flips: rows.filter((r) => r.flip) };
  }

  function scatter(res) {
    const W = 620, H = 260, L = 50, B = 32, T = 10, R = 10;
    const vals = res.rows.flatMap((r) => [r.e.am, r.p.qAM]).filter((v) => v > 0); const lo = Math.log10(Math.min(...vals) * 0.8), hi = Math.log10(Math.max(...vals) * 1.2);
    const x = (v) => L + ((Math.log10(v) - lo) / (hi - lo)) * (W - L - R), y = (v) => T + (1 - (Math.log10(v) - lo) / (hi - lo)) * (H - T - B);
    const col = { "PA12": "#2f5bea", "Aluminium": "#c08a2c", "Stainless 316L": "#a15fb0" };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Estimated against quoted AM cost per part">`;
    for (let e = Math.ceil(lo); e <= hi; e++) s += `<line x1="${x(10 ** e)}" x2="${x(10 ** e)}" y1="${T}" y2="${H - B}" stroke="#ecebe5"/><line x1="${L}" x2="${W - R}" y1="${y(10 ** e)}" y2="${y(10 ** e)}" stroke="#ecebe5"/><text x="${x(10 ** e)}" y="${H - B + 14}" font-size="11" text-anchor="middle" fill="#5d6170">€${10 ** e}</text><text x="${L - 6}" y="${y(10 ** e) + 4}" font-size="11" text-anchor="end" fill="#5d6170">€${10 ** e}</text>`;
    s += `<line x1="${x(10 ** lo)}" y1="${y(10 ** lo)}" x2="${x(10 ** hi)}" y2="${y(10 ** hi)}" stroke="#8b93a7" stroke-dasharray="4 3"/>`;
    s += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">quoted AM cost per part (log scale); dashed line = perfect estimate</text>`;
    res.rows.forEach((r) => (s += `<circle cx="${x(r.p.qAM).toFixed(1)}" cy="${y(Math.max(r.e.am, 10 ** lo)).toFixed(1)}" r="${r.flip ? 6 : 4.5}" fill="${col[r.p.mat]}" ${r.flip ? 'stroke="#b3261e" stroke-width="2.5"' : 'opacity=".8"'}><title>${r.p.id} quoted €${r.p.qAM.toFixed(2)}, estimated €${r.e.am.toFixed(2)}</title></circle>`));
    return s + `</svg><div class="row small" style="gap:14px">${Object.entries(col).map(([k, c]) => `<span><span style="color:${c}">●</span> ${k}</span>`).join("")}<span>red ring = AM-or-not recommendation flipped</span></div>`;
  }

  let cur = Object.keys(RELEASES)[1];
  function render() {
    document.getElementById("sl-tabs").innerHTML = Object.keys(RELEASES).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    const res = replay(RELEASES[cur]); const f = (v) => v.toFixed(1) + "%";
    const segTable = (title, rows) => `<div class="card"><div class="label">${title}</div><table><tr><th></th><th>Parts</th><th>AM error</th><th>AM bias</th><th>Conv. error</th></tr>${rows.map((s) => `<tr><td class="small">${esc(s.k)}</td><td class="mono">${s.n}</td><td class="mono"${s.am > 15 ? ' style="color:var(--bad)"' : ""}>${f(s.am)}</td><td class="mono">${s.amBias > 0 ? "+" : ""}${f(s.amBias)}</td><td class="mono">${f(s.conv)}</td></tr>`).join("")}</table></div>`;
    const saved = res.flips.reduce((a, r) => a + r.cost, 0);
    document.getElementById("sl-out").innerHTML = `<div class="note" style="margin-bottom:10px">${esc(RELEASES[cur].note)}</div>
      <div class="grid3">
        <div class="card"><div class="label">AM estimate error</div><div class="stat">${f(res.am)}</div><div class="note">Mean absolute % error against the AM quote, ${PARTS.length} parts.</div></div>
        <div class="card"><div class="label">Conventional estimate error</div><div class="stat">${f(res.conv)}</div><div class="note">Same conventional estimator in both releases.</div></div>
        <div class="card"><div class="label">AM-or-not flipped</div><div class="stat" style="color:${res.flips.length ? "var(--bad)" : "var(--good)"}">${res.flips.length}</div><div class="note">Extra spend if those calls had been followed: €${Math.round(saved).toLocaleString("en-GB")} across the batches. ${res.flips.filter((r) => Math.abs(r.p.qAM - r.p.qConv) / Math.min(r.p.qAM, r.p.qConv) < 0.1).length} of them are near ties.</div></div>
      </div>
      <div class="card" style="margin-top:14px">${scatter(res)}</div>
      <div class="grid3" style="margin-top:14px">${segTable("By AM process", res.byProc)}${segTable("By material", res.byMat)}${segTable("By batch size", res.byBatch)}</div>
      <div class="label" style="margin-top:16px">Parts where the recommendation flips</div>
      ${res.flips.length ? res.flips.map((r) => `<div class="case fail"><div class="meta">${r.p.id} · ${esc(r.p.name)} · ${esc(r.p.mat)} · batch ${r.p.batch} · ${r.p.vol} cm³ · overhang ${Math.round(100 * r.p.overhang)}%</div><div class="small">Release says <b>${r.recAM ? "AM" : "conventional"}</b> (AM €${r.e.am.toFixed(2)} vs conv. €${r.e.conv.toFixed(2)}). Quotes say <b>${r.trueAMbest ? "AM" : "conventional"}</b> (AM €${r.p.qAM.toFixed(2)} vs conv. €${r.p.qConv.toFixed(2)}). Cost of following the release: €${Math.round(r.cost).toLocaleString("en-GB")} for the batch.${Math.abs(r.p.qAM - r.p.qConv) / Math.min(r.p.qAM, r.p.qConv) < 0.1 ? ' <span class="pill warn">near tie: quotes within 10%</span>' : ""}</div></div>`).join("") : '<div class="small"><span class="pill good">none</span></div>'}
      <details style="margin-top:14px"><summary>All ${PARTS.length} parts with quotes and estimates</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>Part</th><th>Material</th><th>Volume cm³</th><th>Box cm³</th><th>Overhang</th><th>Complexity</th><th>Batch</th><th>AM quote</th><th>AM est.</th><th>Conv. quote</th><th>Conv. est.</th></tr>
      ${res.rows.map((r) => `<tr><td>${r.p.id} ${esc(r.p.name)}</td><td class="small">${esc(r.p.mat)}</td><td class="mono">${r.p.vol}</td><td class="mono">${r.p.box}</td><td class="mono">${Math.round(100 * r.p.overhang)}%</td><td class="mono">${r.p.complex}</td><td class="mono">${r.p.batch}</td><td class="mono">${r.p.qAM.toFixed(2)}</td><td class="mono">${r.e.am.toFixed(2)}</td><td class="mono">${r.p.qConv.toFixed(2)}</td><td class="mono">${r.e.conv.toFixed(2)}</td></tr>`).join("")}</table></div></details>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sl-tabs").onclick = (e) => { const b = e.target.closest("button[data-n]"); if (!b) return; cur = b.dataset.n; render(); };
    render();
  });
})();
