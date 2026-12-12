/* Mass balance check set (demo). One quarter of synthetic records for an invented oilseed crusher: rapeseed
   collections under supplier and trader certificates, crushing runs, and oil sales with sustainability
   declarations. Errors are planted (double counting across certificates, mismatched declarations, out-of-period
   entries, and a sale that the real balance cannot cover). A reference checker computes the flags; two synthetic
   checker releases are the same code with different mistakes, scored for missed and false flags.
   Firms, certificates, amounts and the yield factor are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const PERIOD = { from: "2026-07-01", to: "2026-09-30" }, YIELD = 0.4, TOL = 0.05;
  const TYPES = { double: "Double counting", mismatch: "Declaration does not match", period: "Out of period", over: "Sold more than the balance holds" };
  const SUP = [["Alder Farm", "PL", "CERT-9001"], ["Brookmere Agri", "PL", "CERT-9002"], ["Cotswick Co-op", "DE", "CERT-9003"], ["Dunfield Farm", "DE", "CERT-9004"], ["Elmstead Growers", "FR", "CERT-9005"], ["Fernlow Farm", "FR", "CERT-9006"]];
  const TRADER = "CERT-9099";
  const day = (n) => { const d = new Date(Date.UTC(2026, 6, 1 + n)); return d.toISOString().slice(0, 10); };
  const r1 = (x) => Math.round(x * 10) / 10;
  // ---- generate the quarter ----
  function build() {
    const r = rng(20260930); const COL = [];
    for (let i = 0; i < 20; i++) { const s = SUP[Math.floor(r() * SUP.length)]; COL.push({ id: `C-${String(i + 1).padStart(2, "0")}`, date: day(Math.floor(i * 4.3 + r() * 3)), supplier: s[0], country: s[1], cert: s[2], dn: `DN-9${String(4100 + i * 7)}`, t: Math.round(60 + r() * 70) }); }
    // planted: the same delivery booked again under the trader's certificate (twice), and one keyed twice under the same certificate
    const dup = (id, of, cert, why) => { const o = COL.find((c) => c.id === of); COL.push({ ...o, id, cert, plant: "double", why }); };
    dup("C-21", "C-05", TRADER, "Same delivery note as C-05, booked again under the trader's certificate.");
    dup("C-22", "C-12", TRADER, "Same delivery note as C-12, booked again under the trader's certificate.");
    dup("C-23", "C-08", COL.find((c) => c.id === "C-08").cert, "C-08 keyed twice under the same certificate.");
    COL.push({ id: "C-24", date: "2026-10-02", supplier: "Fernlow Farm", country: "FR", cert: "CERT-9006", dn: "DN-94299", t: 88, plant: "period", why: "Delivered after the period closed." });
    const RUNS = [["P-01", 12, "PL"], ["P-02", 27, "PL"], ["P-03", 41, "DE"], ["P-04", 55, "FR"], ["P-05", 70, "DE"], ["P-06", 84, "FR"]].map(([id, d, o]) => ({ id, date: day(d), origin: o }));
    const credit = (upTo) => COL.filter((c) => !c.plant && c.date <= upTo).reduce((s, c) => s + c.t * YIELD, 0);
    const SAL = []; let sold = 0;
    const saleDays = [14, 20, 29, 35, 43, 50, 58, 63, 71, 78, 91];
    saleDays.forEach((d, i) => {
      const date = day(d), run = RUNS.filter((p) => p.date <= date).slice(-1)[0];
      const room = credit(date) - sold; let t = r1(room * (0.5 + 0.25 * r()));
      if (i === 2 || i === 8) t = +(t + 0.04).toFixed(2); // weighbridge precision; the declaration rounds to 0.1 t
      sold += t; SAL.push({ id: `S-${String(i + 1).padStart(2, "0")}`, date, buyer: i % 2 ? "Kestrel Fuels" : "Northbay Biofuels", t, batch: run.id, decl: { t: r1(t), origin: run.origin } });
    });
    // the last sale of the quarter: 8 t more than the real balance holds, but covered if a duplicate is counted
    const last = SAL[SAL.length - 1]; const before = credit(last.date) - (sold - last.t);
    last.t = r1(before + 8); last.decl.t = last.t; last.plant = "over"; last.why = "The real balance falls short by about 8 t; a checker that counts a duplicate delivery sees enough.";
    const s4 = SAL[3]; s4.decl.origin = "FR"; s4.plant = "mismatch"; s4.why = `Declaration says origin FR; batch ${s4.batch} is ${RUNS.find((p) => p.id === s4.batch).origin}.`;
    const s8 = SAL[7]; s8.decl.t = r1(s8.t + 10); s8.plant = "mismatch"; s8.why = "Declared tonnes are 10 t more than the sale.";
    SAL.push({ id: "S-12", date: "2026-06-29", buyer: "Northbay Biofuels", t: 14, batch: "P-00", decl: { t: 14, origin: "PL" }, plant: "period", why: "A June sale entered in this quarter's ledger." });
    return { COL, RUNS, SAL };
  }
  const { COL, RUNS, SAL } = build();
  // ---- the checker; opts reproduce each release's mistakes ----
  const RIGHT = { dupKey: "dn", endInclusive: true, fields: ["t", "origin"], tol: TOL };
  function check(o) {
    const flags = [];
    const inPeriod = (d) => d >= PERIOD.from && (o.endInclusive ? d <= PERIOD.to : d < PERIOD.to);
    const out = new Set();
    [...COL, ...SAL].forEach((x) => { if (!inPeriod(x.date)) { flags.push({ record: x.id, type: "period" }); out.add(x.id); } });
    const seen = {};
    COL.filter((c) => !out.has(c.id)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).forEach((c) => {
      const k = o.dupKey === "dn" ? c.dn : c.cert + "|" + c.dn;
      if (seen[k]) { flags.push({ record: c.id, type: "double" }); out.add(c.id); } else seen[k] = c.id;
    });
    SAL.filter((s) => !out.has(s.id)).forEach((s) => {
      const run = RUNS.find((p) => p.id === s.batch);
      const bad = (o.fields.includes("t") && Math.abs(s.decl.t - s.t) > o.tol + 1e-9) || (o.fields.includes("origin") && (!run || run.origin !== s.decl.origin));
      if (bad) flags.push({ record: s.id, type: "mismatch" });
    });
    // running balance in date order; credits on the delivery day are counted before sales on that day
    const evs = [...COL.filter((c) => !out.has(c.id)).map((c) => ({ date: c.date, k: 0, d: c.t * YIELD, id: c.id })), ...SAL.filter((s) => !out.has(s.id)).map((s) => ({ date: s.date, k: 1, d: -s.t, id: s.id }))]
      .sort((a, b) => a.date.localeCompare(b.date) || a.k - b.k);
    let bal = 0; const curve = [];
    evs.forEach((e) => { if (e.d < 0 && bal + e.d < -1e-9) { flags.push({ record: e.id, type: "over" }); curve.push({ date: e.date, bal, short: -(bal + e.d), id: e.id }); return; } bal += e.d; curve.push({ date: e.date, bal, id: e.id }); });
    return { flags, curve, closing: bal };
  }
  const GOLD = check(RIGHT);
  const RELEASES = {
    // duplicates only caught within one certificate, period end treated as exclusive, declarations checked on tonnes only
    "Checker v1 (synthetic)": check({ dupKey: "cert+dn", endInclusive: false, fields: ["t"], tol: TOL }).flags,
    // fixes those, but compares declared tonnes with no rounding tolerance
    "Checker v2 (synthetic)": check({ ...RIGHT, tol: 0 }).flags,
  };
  const key = (f) => f.record + "|" + f.type;
  function score(flags) {
    const G = new Set(GOLD.flags.map(key)), Rl = new Set(flags.map(key));
    const per = Object.keys(TYPES).map((t) => { const g = GOLD.flags.filter((f) => f.type === t), r = flags.filter((f) => f.type === t);
      return { t, planted: g.length, caught: g.filter((f) => Rl.has(key(f))).length, false: r.filter((f) => !G.has(key(f))).length }; });
    return { per, missed: GOLD.flags.filter((f) => !Rl.has(key(f))), falseF: flags.filter((f) => !G.has(key(f))) };
  }
  const find = (id) => COL.find((c) => c.id === id) || SAL.find((s) => s.id === id);
  function chart() {
    const W = 640, H = 220, L = 46, R = 12, T = 12, B = 28;
    const loose = check({ ...RIGHT, dupKey: "cert+dn" }).curve;
    const pts = (c) => c.map((p) => [Date.parse(p.date), p.bal]);
    const all = [...pts(GOLD.curve), ...pts(loose)]; const x0 = Date.parse(PERIOD.from), x1 = Date.parse(PERIOD.to), hi = Math.max(...all.map((p) => p[1])) * 1.1;
    const X = (t) => L + (t - x0) / (x1 - x0) * (W - L - R), Y = (v) => T + (1 - v / hi) * (H - T - B);
    const step = (ps) => ps.map((p, i) => `${i ? "H" + X(p[0]).toFixed(1) + "V" : "M" + X(p[0]).toFixed(1) + ","}${Y(p[1]).toFixed(1)}`).join("");
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Running balance of sustainable oil">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    ["2026-07-01", "2026-08-01", "2026-09-01", "2026-09-30"].forEach((d) => (s += `<text x="${X(Date.parse(d))}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${d.slice(5)}</text>`));
    s += `<path d="${step(pts(loose))}" fill="none" stroke="#c08a2c" stroke-width="1.6" stroke-dasharray="5 4"/><path d="${step(pts(GOLD.curve))}" fill="none" stroke="#2f5bea" stroke-width="2.4"/>`;
    GOLD.curve.filter((p) => p.short).forEach((p) => (s += `<circle cx="${X(Date.parse(p.date))}" cy="${Y(p.bal)}" r="6" fill="none" stroke="#b3261e" stroke-width="2"/><text x="${X(Date.parse(p.date)) - 8}" y="${Y(p.bal) - 10}" font-size="11" text-anchor="end" fill="#b3261e">${p.id} needs ${(p.bal + p.short).toFixed(1)} t, ${p.bal.toFixed(1)} t left</text>`));
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:3px;background:#2f5bea;vertical-align:middle"></span> balance after removing duplicates and out-of-period entries</span><span><span style="display:inline-block;width:14px;height:0;border-top:2px dashed #c08a2c;vertical-align:middle"></span> balance if the cross-certificate duplicates are counted</span></div>`;
  }
  const tbl = (head, rows) => `<div class="tablewrap"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bl-records").innerHTML = `<p class="small">Period ${PERIOD.from} to ${PERIOD.to} · oil credit = rapeseed tonnes × ${YIELD} (an invented yield factor) · declared tonnes may differ from the sale by up to ${TOL} t (rounding to 0.1 t) · trader certificate ${TRADER}.</p>
      <div class="label">Rapeseed collections (${COL.length})</div>${tbl(["Id", "Date", "Supplier", "Certificate", "Delivery note", "Tonnes", "Oil credit"], COL.map((c) => `<tr><td class="mono">${c.id}</td><td class="mono">${c.date}</td><td>${esc(c.supplier)} <span class="note">${c.country}</span></td><td class="mono">${c.cert}</td><td class="mono">${c.dn}</td><td class="mono">${c.t}</td><td class="mono">${(c.t * YIELD).toFixed(1)}</td></tr>`))}
      <div class="label" style="margin-top:12px">Crushing runs</div><div class="small">${RUNS.map((p) => `<span class="pill info">${p.id} ${p.date} origin ${p.origin}</span>`).join(" ")}</div>
      <div class="label" style="margin-top:12px">Oil sales and their declarations (${SAL.length})</div>${tbl(["Id", "Date", "Buyer", "Sold t", "Batch", "Declared t", "Declared origin"], SAL.map((s) => `<tr><td class="mono">${s.id}</td><td class="mono">${s.date}</td><td>${esc(s.buyer)}</td><td class="mono">${s.t}</td><td class="mono">${s.batch}</td><td class="mono">${s.decl.t}</td><td class="mono">${s.decl.origin}</td></tr>`))}`;
    document.getElementById("bl-chart").innerHTML = chart();
    document.getElementById("bl-gold").innerHTML = tbl(["Record", "Expected flag", "Why"], GOLD.flags.map((f) => `<tr><td class="mono">${f.record}</td><td><span class="pill bad">${TYPES[f.type]}</span></td><td class="small">${esc(find(f.record).why || "")}</td></tr>`));
    const tabs = document.getElementById("bl-tabs"), ta = document.getElementById("bl-ta"), out = document.getElementById("bl-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); })); };
    const run = () => {
      let fl; try { fl = JSON.parse(ta.value); if (!Array.isArray(fl)) throw new Error("expected a JSON array of {record, type} flags"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(fl); const caught = s.per.reduce((a, p) => a + p.caught, 0);
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Planted errors caught</div><div class="stat">${caught}/${GOLD.flags.length}</div></div>
        <div class="card"><div class="label">Missed</div><div class="stat" style="color:${s.missed.length ? "var(--bad)" : "var(--good)"}">${s.missed.length}</div></div>
        <div class="card"><div class="label">False flags</div><div class="stat" style="color:${s.falseF.length ? "var(--bad)" : "var(--good)"}">${s.falseF.length}</div><div class="note">Clean records an auditor would have to clear by hand.</div></div></div>
        <div style="margin-top:14px">${tbl(["Error type", "Planted", "Caught", "Missed", "False flags"], s.per.map((p) => `<tr><td>${TYPES[p.t]}</td><td class="mono">${p.planted}</td><td class="mono">${p.caught}</td><td class="mono" style="${p.planted - p.caught ? "color:var(--bad)" : ""}">${p.planted - p.caught}</td><td class="mono" style="${p.false ? "color:var(--bad)" : ""}">${p.false}</td></tr>`))}</div>
        <div style="margin-top:12px">${s.missed.map((f) => `<div class="small"><span class="pill bad">missed</span> <span class="mono">${esc(f.record)}</span> ${TYPES[f.type]}: ${esc(find(f.record).why || "")}</div>`).join("")}
        ${s.falseF.map((f) => { const x = find(f.record); return `<div class="small"><span class="pill warn">false flag</span> <span class="mono">${esc(f.record)}</span> flagged as ${esc(TYPES[f.type] || f.type)}${x ? ` (${x.date}${x.decl ? `, sold ${x.t} t, declared ${x.decl.t} t` : ""})` : ", no such record"}</div>`; }).join("")}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); document.getElementById("bl-go").onclick = run;
  });
})();
