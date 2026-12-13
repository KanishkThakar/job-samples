/* Location score backtest (demo). Past store openings with the area data that was available on the opening date
   (a point-in-time snapshot) and how each store did in its first year. Every model release is replayed against the
   snapshots: it scores and ranks the openings, and the script reports how often its top-ranked areas were stores that
   did well. Two traps are seeded: shopping-centre footfall that the sensor feed counts twice, and competitors that
   opened in the 90 days before the store and only appear in the fresher feed. All stores, areas and numbers are
   synthetic, generated from a fixed seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const N = 32, TOP = 8;

  // Past openings. Snapshot fields are what a model could have known on the opening date.
  // foot_true is never shown to a model: it is the real weekly passers-by, used only to generate the outcome.
  function makeStores() {
    const r = rng(4021); const out = [];
    for (let i = 0; i < N; i++) {
      const mall = r() < 0.34;
      const foot_true = +(mall ? 9 + 18 * r() : 10 + 26 * r()).toFixed(1);
      const comp_listed = Math.floor(4 * r());
      const comp_new = r() < 0.3 ? 1 + (r() < 0.25 ? 1 : 0) : 0;
      const spend = Math.round(70 + 60 * r());
      const rent = Math.round(70 + 80 * r() + (mall ? 18 : 0));
      const y = 2022 + Math.floor(3 * r()), m = 1 + Math.floor(12 * r());
      const rev = 1 + 0.016 * (foot_true - 22) + 0.005 * (spend - 100) - 0.07 * comp_listed - 0.16 * comp_new + 0.14 - 0.0015 * (rent - 105) + 0.05 * gauss(r);
      out.push({
        id: `S-9${String(i + 1).padStart(2, "0")}`, area: `Zone ${9}-${String(10 + Math.floor(80 * r()))}`, opened: `${y}-${String(m).padStart(2, "0")}`,
        mall, foot_raw: +(mall ? 2 * foot_true : foot_true).toFixed(1), foot_true, comp_listed, comp_new, spend, rent,
        rev: +rev.toFixed(3), well: rev >= 1,
      });
    }
    return out;
  }
  const STORES = makeStores();

  // A release is a config: weights on standardised features plus two data-handling switches.
  const RELEASES = {
    "Location model v1 (synthetic)": { w: { foot: 1.0, comp: -0.6, spend: 0.4, rent: -0.1 }, dedupeMall: false, newComp: false,
      note: "Uses raw footfall and the main competitor dataset only." },
    "Location model v2 (synthetic)": { w: { foot: 1.0, comp: -0.6, spend: 0.4, rent: -0.1 }, dedupeMall: true, newComp: false,
      note: "Halves shopping-centre footfall; still uses the main competitor dataset only." },
    "Location model v3 (synthetic)": { w: { foot: 1.0, comp: -0.6, spend: 0.0, rent: -0.9 }, dedupeMall: true, newComp: true,
      note: "Adds competitors from the 90-day feed, but drops local spend and leans hard on cheap rent." },
  };

  function features(s, cfg) {
    return { foot: cfg.dedupeMall && s.mall ? s.foot_raw / 2 : s.foot_raw, comp: s.comp_listed + (cfg.newComp ? s.comp_new : 0), spend: s.spend, rent: s.rent };
  }
  function replay(cfg) {
    const F = STORES.map((s) => features(s, cfg));
    const keys = ["foot", "comp", "spend", "rent"]; const st = {};
    keys.forEach((k) => { const v = F.map((f) => f[k]); const m = v.reduce((a, b) => a + b, 0) / v.length; const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1; st[k] = { m, sd }; });
    const rows = STORES.map((s, i) => ({ s, f: F[i], score: keys.reduce((a, k) => a + (cfg.w[k] || 0) * (F[i][k] - st[k].m) / st[k].sd, 0) }));
    rows.sort((a, b) => b.score - a.score || a.s.id.localeCompare(b.s.id));
    rows.forEach((r, i) => (r.rank = i + 1));
    const top = rows.slice(0, TOP), bottom = rows.slice(-TOP);
    const wellN = STORES.filter((s) => s.well).length;
    // Spearman rank correlation between score rank and revenue rank.
    const revRank = {}; [...STORES].sort((a, b) => b.rev - a.rev).forEach((s, i) => (revRank[s.id] = i + 1));
    const d2 = rows.reduce((a, r) => a + (r.rank - revRank[r.s.id]) ** 2, 0);
    const rho = 1 - (6 * d2) / (N * (N * N - 1));
    const reasons = (r) => {
      const x = [];
      if (r.s.mall && !cfg.dedupeMall) x.push("shopping-centre footfall counted twice");
      if (r.s.comp_new && !cfg.newComp) x.push(`${r.s.comp_new} competitor${r.s.comp_new > 1 ? "s" : ""} opened in the 90 days before`);
      if (r.s.spend < 85 && !(cfg.w.spend > 0)) x.push(`low local spend (${r.s.spend}) not weighted`);
      if (r.s.comp_listed + r.s.comp_new >= 3) x.push(`${r.s.comp_listed + r.s.comp_new} competitors within 500 m`);
      return x.length ? x : ["no seeded trap: noise or a factor the data does not hold"];
    };
    const slice = (pred) => { const t = top.filter((r) => pred(r.s)); return { n: t.length, bad: t.filter((r) => !r.s.well).length }; };
    return { rows, top, hitTop: top.filter((r) => r.s.well).length, missBottom: bottom.filter((r) => r.s.well).length, wellN, base: wellN / N, rho,
      mall: slice((s) => s.mall), fresh: slice((s) => s.comp_new > 0), flops: top.filter((r) => !r.s.well).map((r) => ({ r, why: reasons(r) })) };
  }

  function scatter(res) {
    const W = 620, H = 240, L = 44, B = 30, T = 10, R = 10;
    const ys = STORES.map((s) => s.rev), lo = Math.min(...ys) - 0.03, hi = Math.max(...ys) + 0.03;
    const x = (k) => L + ((k - 1) / (N - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="First-year revenue against model rank">`;
    s += `<rect x="${L}" y="${T}" width="${x(TOP + 0.5) - L}" height="${H - T - B}" fill="#e8eefe"/>`;
    for (const v of [0.8, 0.9, 1, 1.1, 1.2, 1.3]) if (v > lo && v < hi) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 1 ? "#8b93a7" : "#ecebe5"}"${v === 1 ? ' stroke-dasharray="4 3"' : ""}/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`;
    for (const k of [1, 8, 16, 24, 32]) s += `<text x="${x(k)}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${k}</text>`;
    s += `<text x="${(L + W) / 2}" y="${H}" font-size="11" text-anchor="middle" fill="#5d6170">rank given by the release (1 = most promising)</text>`;
    res.rows.forEach((r) => {
      const c = r.s.well ? "#1f7a4d" : "#b3261e", cx = x(r.rank).toFixed(1), cy = y(r.s.rev).toFixed(1);
      s += r.s.mall ? `<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" fill="${c}" opacity=".85"><title>${r.s.id} (shopping centre) rev ${r.s.rev}</title></rect>`
        : `<circle cx="${cx}" cy="${cy}" r="5" fill="${c}" opacity=".85"><title>${r.s.id} rev ${r.s.rev}</title></circle>`;
    });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="color:#1f7a4d">●</span> did well (revenue ≥ plan)</span><span><span style="color:#b3261e">●</span> missed plan</span><span>■ shopping centre</span><span style="background:#e8eefe;padding:0 6px">top ${TOP}</span></div>`;
  }

  let cur = Object.keys(RELEASES)[2];
  const own = { w: { foot: 1.0, comp: -0.6, spend: 0.4, rent: -0.3 }, dedupeMall: true, newComp: true, note: "Your weights and switches." };
  const cfgOf = (n) => (n === "__own" ? own : RELEASES[n]);

  function render() {
    const tabs = document.getElementById("pl-tabs");
    tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-n="__own" class="${cur === "__own" ? "on" : ""}">Set my own weights</button>`;
    const cfg = cfgOf(cur);
    document.getElementById("pl-own").style.display = cur === "__own" ? "" : "none";
    const res = replay(cfg); const others = Object.keys(RELEASES).map((n) => [n, replay(RELEASES[n])]);
    const pct = (a, b) => Math.round((100 * a) / b);
    document.getElementById("pl-out").innerHTML = `
      <div class="note" style="margin-bottom:10px">${esc(cfg.note)} Weights: footfall ${cfg.w.foot}, competitors ${cfg.w.comp}, local spend ${cfg.w.spend}, rent ${cfg.w.rent} · shopping-centre dedupe <b>${cfg.dedupeMall ? "on" : "off"}</b> · 90-day competitor feed <b>${cfg.newComp ? "on" : "off"}</b></div>
      <div class="grid3">
        <div class="card"><div class="label">Top ${TOP} that did well</div><div class="stat">${res.hitTop}/${TOP} <small>${pct(res.hitTop, TOP)}%</small></div><div class="note">Picking at random gives ${pct(res.wellN, N)}% (${res.wellN} of ${N} stores did well).</div></div>
        <div class="card"><div class="label">Rank vs revenue (Spearman)</div><div class="stat">${res.rho.toFixed(2)}</div><div class="note">1 means the ranking orders all ${N} stores exactly by first-year revenue.</div></div>
        <div class="card"><div class="label">Good stores ranked bottom ${TOP}</div><div class="stat" style="color:${res.missBottom ? "var(--warn)" : "var(--good)"}">${res.missBottom}</div><div class="note">Areas the release would have told you to skip.</div></div>
      </div>
      <div class="card" style="margin-top:14px">${scatter(res)}</div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Trap slices inside the top ${TOP}</div>
          <div class="small" style="margin:6px 0">Shopping-centre stores: <b>${res.mall.n}</b> in the top ${TOP}, <b style="color:${res.mall.bad ? "var(--bad)" : "inherit"}">${res.mall.bad}</b> missed plan</div>
          <div class="small" style="margin:6px 0">Stores with a competitor opened in the 90 days before: <b>${res.fresh.n}</b> in the top ${TOP}, <b style="color:${res.fresh.bad ? "var(--bad)" : "inherit"}">${res.fresh.bad}</b> missed plan</div>
          <div class="label" style="margin-top:12px">All releases on the same ${N} openings</div>
          <table>${others.map(([n, o]) => `<tr><td class="small">${esc(n)}</td><td class="mono">${o.hitTop}/${TOP}</td><td class="mono">ρ ${o.rho.toFixed(2)}</td></tr>`).join("")}${cur === "__own" ? `<tr><td class="small"><b>Your weights</b></td><td class="mono">${res.hitTop}/${TOP}</td><td class="mono">ρ ${res.rho.toFixed(2)}</td></tr>` : ""}</table></div>
        <div class="card"><div class="label">Top-ranked areas that missed plan</div>${res.flops.length ? res.flops.map((f) => `<div class="case fail"><div class="meta">#${f.r.rank} · ${esc(f.r.s.id)} · ${esc(f.r.s.area)} · opened ${f.r.s.opened} · revenue ${f.r.s.rev.toFixed(2)}× plan</div><div class="small">${f.why.map(esc).join("; ")}</div></div>`).join("") : '<div class="small"><span class="pill good">none</span> every top-ranked store did well</div>'}</div>
      </div>
      <details style="margin-top:14px"><summary>All ${N} openings with the snapshot the release saw</summary><div class="tablewrap" style="margin-top:8px"><table>
        <tr><th>Rank</th><th>Store</th><th>Opened</th><th>Footfall raw (k/wk)</th><th>Used</th><th>Competitors listed + 90-day</th><th>Spend</th><th>Rent</th><th>Revenue vs plan</th></tr>
        ${res.rows.map((r) => `<tr><td class="mono">${r.rank}</td><td>${esc(r.s.id)}${r.s.mall ? ' <span class="pill info">centre</span>' : ""}</td><td class="mono">${r.s.opened}</td><td class="mono">${r.s.foot_raw}</td><td class="mono">${+r.f.foot.toFixed(1)}</td><td class="mono">${r.s.comp_listed} + ${r.s.comp_new}</td><td class="mono">${r.s.spend}</td><td class="mono">${r.s.rent}</td><td><span class="pill ${r.s.well ? "good" : "bad"}">${r.s.rev.toFixed(2)}</span></td></tr>`).join("")}
      </table></div></details>`;
  }

  function readOwn() {
    ["foot", "comp", "spend", "rent"].forEach((k) => { own.w[k] = +document.getElementById("pl-w-" + k).value; document.getElementById("pl-v-" + k).textContent = own.w[k].toFixed(1); });
    own.dedupeMall = document.getElementById("pl-dedupe").checked; own.newComp = document.getElementById("pl-fresh").checked;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pl-tabs").onclick = (e) => { const b = e.target.closest("button[data-n]"); if (!b) return; cur = b.dataset.n; render(); };
    const sl = (k, lab, min, max) => `<label class="small" style="flex:1;min-width:150px">${lab} <b id="pl-v-${k}"></b><input id="pl-w-${k}" type="range" min="${min}" max="${max}" step="0.1" value="${own.w[k]}" style="width:100%"></label>`;
    document.getElementById("pl-own").innerHTML = `<div class="row" style="gap:14px">${sl("foot", "Footfall", -1, 2)}${sl("comp", "Competitors", -2, 1)}${sl("spend", "Local spend", -1, 2)}${sl("rent", "Rent", -2, 1)}</div>
      <div class="row small" style="gap:18px;margin-top:6px"><label><input type="checkbox" id="pl-dedupe" checked> Halve shopping-centre footfall</label><label><input type="checkbox" id="pl-fresh" checked> Add competitors from the 90-day feed</label></div>`;
    ["foot", "comp", "spend", "rent"].forEach((k) => (document.getElementById("pl-w-" + k).oninput = () => { readOwn(); render(); }));
    ["pl-dedupe", "pl-fresh"].forEach((id) => (document.getElementById(id).onchange = () => { readOwn(); render(); }));
    readOwn(); render();
  });
})();
