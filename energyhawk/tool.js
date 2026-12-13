/* Model accuracy benchmark (demo). A held-out set of synthetic commercial and industrial buildings with billed annual
   kWh, billed peak demand and, for some, a surveyed solar capacity. Two synthetic model releases are compared against
   it: errors by industry, size and utility zone, how many top-demand leads are real, and estimates that break physics
   (load factor above 1, solar capacity larger than the roof can hold). Every building and number is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const HOURS = 8760;
  // Synthetic intensity (kWh per ft² per year) and load factor per industry. Illustrative values, not survey data.
  const IND = {
    office: { eui: 15, lf: 0.45, stories: [2, 8] }, retail: { eui: 14, lf: 0.5, stories: [1, 2] }, warehouse: { eui: 6, lf: 0.35, stories: [1, 1] },
    hospital: { eui: 30, lf: 0.7, stories: [3, 7] }, school: { eui: 10, lf: 0.3, stories: [1, 3] }, manufacturing: { eui: 25, lf: 0.6, stories: [1, 2] },
  };
  const ZONES = ["Zone 1", "Zone 2", "Zone 3", "Zone 4"];
  const sizeBand = (ft2) => (ft2 < 50000 ? "under 50k ft²" : ft2 < 200000 ? "50k to 200k ft²" : "over 200k ft²");
  function buildings() {
    const r = rng(200000), names = Object.keys(IND), out = [];
    for (let i = 0; i < 48; i++) {
      const ind = names[i % names.length], I = IND[ind];
      const floor = Math.round(Math.exp(Math.log(20000) + r() * Math.log(25)) / 100) * 100; // 20k to 500k ft²
      const stories = I.stories[0] + Math.floor(r() * (I.stories[1] - I.stories[0] + 1));
      const roof = Math.round(floor / stories / 10) * 10;
      const kwh = Math.round(floor * I.eui * Math.exp(0.18 * gauss(r)));
      const lf = Math.min(0.85, Math.max(0.15, I.lf + 0.06 * gauss(r)));
      const kw = Math.round(kwh / (HOURS * lf));
      const surveyed = r() < 0.45 ? Math.round(roof * (0.55 + 0.2 * r()) * 0.0186) : null; // usable roof x 18.6 W/ft²
      out.push({ id: "B-9" + String(i + 101), ind, zone: ZONES[Math.floor(r() * 4)], floor, stories, roof, kwh, kw, surveyed });
    }
    return out;
  }
  const B = buildings();
  // Two synthetic model releases with different, realistic mistakes.
  function model(version) {
    const r = rng(version === 1 ? 7101 : 7202), out = {};
    for (const b of B) {
      let kwh = b.kwh * Math.exp(0.16 * gauss(r) + 0.02), kw = b.kw * Math.exp(0.18 * gauss(r));
      let solarRoof = b.roof;
      if (version === 1 && b.ind === "warehouse") kw *= 1.45;              // v1: warehouse demand modelled too high
      if (version === 2 && b.stories >= 3) solarRoof = b.floor;          // v2: uses floor area as roof area on taller buildings
      let solar = solarRoof * 0.6 * 0.0186 * Math.exp(0.06 * gauss(r));
      out[b.id] = { kwh: Math.round(kwh), kw: Math.round(kw), solar_kw: Math.round(solar) };
    }
    if (version === 1) { out["B-9113"].kw = Math.round(out["B-9113"].kwh / HOURS * 0.8); } // a demand estimate below the average load
    return out;
  }
  const MODELS = { "Model v1 (synthetic)": model(1), "Model v2 (synthetic)": model(2) };

  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  function stats(rows, f) { const e = rows.map((x) => (x.m[f] - x.b[f]) / x.b[f]); return { n: e.length, bias: mean(e), mdape: median(e.map(Math.abs)), within: e.filter((v) => Math.abs(v) <= 0.2).length / e.length }; }
  function evaluate(M, opt) {
    const rows = B.map((b) => ({ b, m: M[b.id] || {} })).filter((x) => x.m.kwh > 0 && x.m.kw > 0);
    rows.forEach((x) => (x.m.solar = x.m.solar_kw));
    const flags = [];
    for (const x of rows) {
      const lf = x.m.kwh / (x.m.kw * HOURS); if (lf > 1) flags.push({ b: x.b, txt: `load factor ${lf.toFixed(2)}: ${x.m.kwh.toLocaleString("en-US")} kWh a year needs an average ${Math.round(x.m.kwh / HOURS)} kW, above the modelled peak of ${x.m.kw} kW` });
      const cap = (x.b.roof * opt.usable * opt.density) / 1000; if (x.m.solar_kw > cap) flags.push({ b: x.b, txt: `solar ${x.m.solar_kw} kW, but a ${x.b.roof.toLocaleString("en-US")} ft² roof holds at most ${Math.round(cap)} kW at ${Math.round(opt.usable * 100)}% usable and ${opt.density} W/ft²` });
    }
    const sv = rows.filter((x) => x.b.surveyed != null), solarErr = sv.map((x) => Math.abs(x.m.solar_kw - x.b.surveyed) / x.b.surveyed);
    // Lead list: top quarter by demand intensity (kW per 1,000 ft²), modelled vs billed.
    const k = Math.round(rows.length / 4), top = (g) => rows.slice().sort((a, c) => g(c) - g(a)).slice(0, k).map((x) => x.b.id);
    const tm = top((x) => x.m.kw / x.b.floor), tb = top((x) => x.b.kw / x.b.floor), hit = tm.filter((id) => tb.includes(id));
    return { rows, flags, kwh: stats(rows, "kwh"), kw: stats(rows, "kw"), solar: { n: sv.length, mdape: median(solarErr) }, lead: { k, hit: hit.length, falseLeads: tm.filter((id) => !tb.includes(id)) } };
  }
  const groupOf = { industry: (b) => b.ind, size: (b) => sizeBand(b.floor), zone: (b) => b.zone };
  const sgn = (v) => (v >= 0 ? "+" : "−") + Math.abs(100 * v).toFixed(1) + "%";
  function bars(groups) {
    const W = 640, row = 26, H = groups.length * row * 2 + 40, L = 150, R = 50, mid = L + (W - L - R) / 2, lim = Math.max(0.3, ...groups.flatMap((g) => [Math.abs(g.kwh.bias), Math.abs(g.kw.bias)]));
    const x = (v) => mid + (v / lim) * ((W - L - R) / 2);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Mean signed error by group">`;
    s += `<line x1="${mid}" x2="${mid}" y1="4" y2="${H - 26}" stroke="#5d6170"/>`;
    [-lim, -lim / 2, lim / 2, lim].forEach((v) => (s += `<line x1="${x(v)}" x2="${x(v)}" y1="4" y2="${H - 26}" stroke="#ecebe5"/><text x="${x(v)}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${sgn(v)}</text>`));
    groups.forEach((g, i) => {
      const y = 8 + i * row * 2; s += `<text x="${L - 8}" y="${y + row - 4}" font-size="12" text-anchor="end" fill="#17181c">${esc(g.name)} (${g.kwh.n})</text>`;
      [["kwh", "#8b93a7"], ["kw", "#2f5bea"]].forEach(([f, c], j) => { const v = g[f].bias, y0 = y + j * (row - 4); s += `<rect x="${Math.min(x(0), x(v)).toFixed(1)}" y="${y0}" width="${Math.abs(x(v) - x(0)).toFixed(1)}" height="${row - 8}" fill="${c}"/><text x="${(v >= 0 ? x(v) + 4 : x(v) - 4).toFixed(1)}" y="${y0 + row - 12}" font-size="11" text-anchor="${v >= 0 ? "start" : "end"}" fill="#5d6170">${sgn(v)}</text>`; });
    });
    return s + "</svg>" + `<div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:10px;background:#8b93a7"></span> annual kWh</span><span><span style="display:inline-block;width:12px;height:10px;background:#2f5bea"></span> peak demand kW</span><span class="note">Mean signed error, modelled vs billed. Right of the line means the model is too high.</span></div>`;
  }

  let cur = Object.keys(MODELS)[0], own = null;
  function render() {
    const opt = { usable: +document.getElementById("eh-usable").value, density: +document.getElementById("eh-density").value || 18.6 };
    document.getElementById("eh-usable-v").textContent = Math.round(opt.usable * 100);
    const by = groupOf[document.getElementById("eh-group").value] ? document.getElementById("eh-group").value : "industry";
    const names = Object.keys(MODELS).concat(["__own"]);
    document.getElementById("eh-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#eh-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = JSON.parse(JSON.stringify(MODELS[Object.keys(MODELS)[0]])); document.getElementById("eh-ta").value = JSON.stringify(cur === "__own" ? own : MODELS[cur], null, 1); render(); }));
    const M = cur === "__own" ? own || {} : MODELS[cur], e = evaluate(M, opt);
    const groups = [...new Set(B.map(groupOf[by]))].sort().map((name) => { const rs = e.rows.filter((x) => groupOf[by](x.b) === name); return { name, kwh: stats(rs, "kwh"), kw: stats(rs, "kw") }; });
    const col = (n) => `color:${n ? "var(--bad)" : "var(--good)"}`;
    document.getElementById("eh-out").innerHTML = `<div class="grid3" style="margin-top:12px">
      <div class="card"><div class="label">Annual kWh</div><div class="stat">${(100 * e.kwh.mdape).toFixed(1)}% <small>median abs. error</small></div><div class="note">Bias ${sgn(e.kwh.bias)} · ${Math.round(100 * e.kwh.within)}% of ${e.kwh.n} buildings within ±20%.</div></div>
      <div class="card"><div class="label">Peak demand kW</div><div class="stat">${(100 * e.kw.mdape).toFixed(1)}% <small>median abs. error</small></div><div class="note">Bias ${sgn(e.kw.bias)} · ${Math.round(100 * e.kw.within)}% within ±20%. Solar vs ${e.solar.n} site surveys: ${(100 * e.solar.mdape).toFixed(1)}% median abs. error.</div></div>
      <div class="card"><div class="label">Top-demand leads that are real</div><div class="stat" style="${col(e.lead.falseLeads.length)}">${e.lead.hit}/${e.lead.k}</div><div class="note">Of the ${e.lead.k} buildings with the highest modelled kW per ft², ${e.lead.hit} are also in the billed top ${e.lead.k}.${e.lead.falseLeads.length ? " Not in it: " + e.lead.falseLeads.map((id) => `${id} (${B.find((b) => b.id === id).ind})`).join(", ") + "." : ""}</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Error by ${by === "size" ? "size band" : by === "zone" ? "utility zone" : "industry"}</div>${bars(groups)}
      <div class="tablewrap" style="margin-top:10px;border:0"><table><tr><th>Group</th><th>Buildings</th><th>kWh bias</th><th>kWh median abs. error</th><th>kW bias</th><th>kW median abs. error</th></tr>${groups.map((g) => `<tr><td>${esc(g.name)}</td><td class="mono">${g.kwh.n}</td><td class="mono"${Math.abs(g.kwh.bias) > 0.15 ? ' style="background:var(--bad-soft)"' : ""}>${sgn(g.kwh.bias)}</td><td class="mono">${(100 * g.kwh.mdape).toFixed(1)}%</td><td class="mono"${Math.abs(g.kw.bias) > 0.15 ? ' style="background:var(--bad-soft)"' : ""}>${sgn(g.kw.bias)}</td><td class="mono">${(100 * g.kw.mdape).toFixed(1)}%</td></tr>`).join("")}</table></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Physically implausible estimates: ${e.flags.length}</div>${e.flags.map((f) => `<div class="small" style="margin:5px 0"><span class="pill bad">${f.txt.startsWith("solar") ? "roof too small" : "load factor"}</span> <span class="mono">${f.b.id}</span> ${esc(f.b.ind)}, ${f.b.stories} stor${f.b.stories > 1 ? "eys" : "ey"}: ${esc(f.txt)}</div>`).join("") || '<div class="note">None at these settings.</div>'}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("eh-data").innerHTML = `<div class="tablewrap"><table><tr><th>Building</th><th>Industry</th><th>Zone</th><th>Floor ft²</th><th>Stories</th><th>Roof ft²</th><th>Billed kWh/yr</th><th>Billed peak kW</th><th>Surveyed solar kW</th></tr>${B.map((b) => `<tr><td class="mono">${b.id}</td><td>${b.ind}</td><td>${b.zone}</td><td class="mono">${b.floor.toLocaleString("en-US")}</td><td class="mono">${b.stories}</td><td class="mono">${b.roof.toLocaleString("en-US")}</td><td class="mono">${b.kwh.toLocaleString("en-US")}</td><td class="mono">${b.kw.toLocaleString("en-US")}</td><td class="mono">${b.surveyed == null ? "" : b.surveyed}</td></tr>`).join("")}</table></div>`;
    ["eh-usable", "eh-density", "eh-group"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("eh-ta").value = JSON.stringify(MODELS[cur], null, 1);
    document.getElementById("eh-go").onclick = () => { try { own = JSON.parse(document.getElementById("eh-ta").value); cur = "__own"; document.getElementById("eh-msg").textContent = ""; render(); } catch (err) { document.getElementById("eh-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(err.message)}</span>`; } };
    document.getElementById("eh-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ buildings: B, models: MODELS }, null, 1)], { type: "application/json" })); a.download = "energyhawk-holdout-set.json"; a.click(); };
    render();
  });
})();
