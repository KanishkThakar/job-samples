/* Progress label check set (demo). Twelve synthetic site captures (four zones, three lighting conditions), each with
   ducts, conduit runs and drywall panels at known stages, the correct installed / not-installed label for every
   component, and a scorer that compares any model release per trade and lighting condition and flags trades whose
   progress is over-counted. Stages, contract values and releases are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // "done" is the first stage that counts as installed in this test set.
  const TRADES = [
    { key: "D", name: "Ductwork", stages: ["not started", "hung, not connected", "connected and sealed", "insulated"], done: 2, value: 480000 },
    { key: "C", name: "Conduit", stages: ["not started", "stubbed up", "run and strapped", "wire pulled"], done: 2, value: 260000 },
    { key: "W", name: "Drywall", stages: ["not started", "framed only", "boarded, not taped", "taped and finished"], done: 3, value: 350000 },
  ];
  const T = Object.fromEntries(TRADES.map((t) => [t.key, t]));
  const ZONES = ["L2 east", "L2 west", "L3 east", "L3 west"];
  const LIGHT = ["daylight", "dim temp lighting", "backlit by windows"];
  const PER = 8; // components per trade per capture

  function build() {
    const r = rng(9041), caps = [], comps = [];
    ZONES.forEach((z, zi) => LIGHT.forEach((l) => {
      const id = "S" + String(caps.length + 1).padStart(2, "0"); caps.push({ id, zone: z, light: l });
      TRADES.forEach((t) => { for (let k = 1; k <= PER; k++) {
        const ahead = zi < 2 ? 1.3 : 0.5; // level 2 is further along than level 3
        const stage = Math.max(0, Math.min(3, Math.floor(ahead + r() * 2.4)));
        comps.push({ id: `${id}-${t.key}${k}`, cap: id, trade: t.key, light: l, zone: z, stage, installed: stage >= t.done });
      } });
    }));
    return { caps, comps };
  }
  const { caps: CAPS, comps: COMPS } = build();

  // A synthetic model release: copies the gold label unless the first matching error rule fires.
  function release(seed, rules) {
    const r = rng(seed), out = {};
    CAPS.forEach((c) => (out[c.id] = []));
    for (const x of COMPS) {
      let lab = x.installed; const roll = r();
      const rule = rules.find((u) => u.trade === x.trade && (u.stage === undefined || u.stage === x.stage) && (u.installed === undefined || u.installed === x.installed) && (!u.light || u.light === x.light));
      if (rule && roll < rule.p) lab = !x.installed;
      if (lab) out[x.cap].push(x.id.split("-")[1]);
    }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join(" ")]));
  }
  const RELEASES = {
    "Model v1 (synthetic)": release(71, [
      { trade: "D", stage: 1, light: "dim temp lighting", p: 0.45 }, { trade: "D", stage: 1, p: 0.05 },
      { trade: "C", installed: true, light: "backlit by windows", p: 0.3 }, { trade: "W", stage: 2, p: 0.12 }]),
    "Model v2 (synthetic)": release(72, [
      { trade: "D", stage: 1, light: "dim temp lighting", p: 0.05 }, { trade: "C", installed: true, light: "backlit by windows", p: 0.05 },
      { trade: "W", stage: 2, p: 0.25 }]),
  };

  function parse(out) {
    const lab = {};
    for (const c of CAPS) { const s = out[c.id]; const set = new Set(String(Array.isArray(s) ? s.join(" ") : s || "").toUpperCase().split(/[\s,;]+/).filter(Boolean)); COMPS.filter((x) => x.cap === c.id).forEach((x) => (lab[x.id] = set.has(x.id.split("-")[1]))); }
    return lab;
  }
  function score(out, thr) {
    const lab = parse(out);
    const trades = TRADES.map((t) => {
      const xs = COMPS.filter((x) => x.trade === t.key), n = xs.length;
      const gold = xs.filter((x) => x.installed).length, pred = xs.filter((x) => lab[x.id]).length;
      const over = xs.filter((x) => lab[x.id] && !x.installed), miss = xs.filter((x) => !lab[x.id] && x.installed);
      const g = (100 * gold) / n, p = (100 * pred) / n, d = p - g;
      return { t, n, gold, pred, g, p, d, over, miss, money: (d / 100) * t.value, flag: d > 0 && d >= thr };
    });
    const cells = TRADES.map((t) => LIGHT.map((l) => { const xs = COMPS.filter((x) => x.trade === t.key && x.light === l); return { n: xs.length, ok: xs.filter((x) => lab[x.id] === x.installed).length, over: xs.filter((x) => lab[x.id] && !x.installed).length, miss: xs.filter((x) => !lab[x.id] && x.installed).length }; }));
    const ok = COMPS.filter((x) => lab[x.id] === x.installed).length;
    return { lab, trades, cells, ok, n: COMPS.length, over: COMPS.filter((x) => lab[x.id] && !x.installed), miss: COMPS.filter((x) => !lab[x.id] && x.installed) };
  }

  const money = (v) => (v < 0 ? "−" : "+") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
  const pts = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
  function svg(s) {
    const TW = 196, TH = 92, G = 10, W = 3 * TW + 2 * G + 70, H = 4 * TH + 3 * G + 24;
    let o = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Every component in every capture, coloured by result" style="max-width:${W}px;font:11px var(--sans)">`;
    LIGHT.forEach((l, li) => (o += `<text x="${70 + li * (TW + G) + TW / 2}" y="14" text-anchor="middle" fill="#5d6170">${l}</text>`));
    ZONES.forEach((z, zi) => {
      const y0 = 24 + zi * (TH + G); o += `<text x="0" y="${y0 + TH / 2 + 4}" fill="#5d6170">${z}</text>`;
      LIGHT.forEach((l, li) => {
        const cap = CAPS.find((c) => c.zone === z && c.light === l), x0 = 70 + li * (TW + G);
        o += `<rect x="${x0}" y="${y0}" width="${TW}" height="${TH}" rx="8" fill="${li === 1 ? "#eceae3" : li === 2 ? "#f3f1ea" : "#fff"}" stroke="#e3e1da"/><text x="${x0 + 6}" y="${y0 + 13}" fill="#5d6170">${cap.id}</text>`;
        TRADES.forEach((t, ti) => { o += `<text x="${x0 + 6}" y="${y0 + 34 + ti * 24}" fill="#5d6170">${t.key}</text>`;
          COMPS.filter((x) => x.cap === cap.id && x.trade === t.key).forEach((x, k) => {
            const p = s.lab[x.id], fill = p && !x.installed ? "#b3261e" : !p && x.installed ? "#e0a100" : x.installed ? "#1f7a4d" : "#d9d7cf";
            o += `<rect x="${x0 + 22 + k * 21}" y="${y0 + 22 + ti * 24}" width="18" height="17" rx="4" fill="${fill}"><title>${x.id}: ${esc(t.stages[x.stage])}, ${x.installed ? "installed" : "not installed"}; release says ${p ? "installed" : "not installed"}</title></rect>`;
          }); });
      });
    });
    return o + "</svg>";
  }

  let current = Object.keys(RELEASES)[1];
  function render() {
    const $ = (id) => document.getElementById(id); let out;
    try { out = JSON.parse($("dx-ta").value); $("dx-msg").textContent = ""; } catch (e) { $("dx-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const thr = parseFloat($("dx-thr").value) || 0, s = score(out, thr), flagged = s.trades.filter((x) => x.flag);
    $("dx-stats").innerHTML = `<div class="card"><div class="label">Labels right</div><div class="stat">${s.ok}/${s.n} <small>${Math.round((100 * s.ok) / s.n)}%</small></div></div>
      <div class="card"><div class="label">Counted as installed, but not</div><div class="stat" style="color:${s.over.length ? "var(--bad)" : "var(--good)"}">${s.over.length}</div><div class="note">${s.miss.length} installed components missed</div></div>
      <div class="card"><div class="label">Trades over-counted by ≥ ${thr} pts</div><div class="stat" style="color:${flagged.length ? "var(--bad)" : "var(--good)"}">${flagged.length ? flagged.map((x) => x.t.name).join(", ") : "none"}</div></div>`;
    $("dx-trades").innerHTML = `<table><tr><th>Trade</th><th>True progress</th><th>Release says</th><th>Difference</th><th>Over-counted</th><th>Missed</th><th>Earned value shift</th><th></th></tr>${s.trades.map((x) => `<tr><td><b>${x.t.name}</b> <span class="note">${x.n} components</span></td><td class="mono">${x.g.toFixed(1)}%</td><td class="mono">${x.p.toFixed(1)}%</td><td class="mono">${pts(x.d)} pts</td><td class="mono">${x.over.length}</td><td class="mono">${x.miss.length}</td><td class="mono">${money(x.money)}</td><td>${x.flag ? '<span class="pill bad">over-counted</span>' : x.d < 0 && x.d <= -thr ? '<span class="pill warn">under-counted</span>' : '<span class="pill good">ok</span>'}</td></tr>`).join("")}</table>`;
    $("dx-light").innerHTML = `<table><tr><th>Accuracy</th>${LIGHT.map((l) => `<th>${l}</th>`).join("")}</tr>${TRADES.map((t, ti) => `<tr><td><b>${t.name}</b></td>${s.cells[ti].map((c) => `<td class="mono" style="${c.ok < c.n ? "background:var(--bad-soft)" : ""}">${c.ok}/${c.n}${c.over ? ` <span class="pill bad">+${c.over}</span>` : ""}${c.miss ? ` <span class="pill warn">−${c.miss}</span>` : ""}</td>`).join("")}</tr>`).join("")}</table>`;
    $("dx-map").innerHTML = svg(s) + `<div class="note small">Grey: not installed, labelled right. Green: installed, labelled right. <b style="color:#b3261e">Red</b>: labelled installed but not. <b style="color:#a07000">Amber</b>: installed but missed. Hover a box for its stage.</div>`;
    $("dx-list").innerHTML = s.over.length ? s.over.map((x) => `<div class="small"><span class="pill bad">over</span> <span class="mono">${x.id}</span> ${T[x.trade].name.toLowerCase()} at "${esc(T[x.trade].stages[x.stage])}", ${x.zone}, ${x.light}</div>`).join("") : '<span class="pill good">nothing over-counted</span>';
  }
  function tabs() {
    const names = Object.keys(RELEASES).concat("Paste my own");
    document.getElementById("dx-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("dx-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("dx-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(CAPS.map((c) => [c.id, ""])), null, 1); tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dx-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("dx-go").onclick = render; document.getElementById("dx-thr").oninput = render;
    tabs(); render();
  });
})();
