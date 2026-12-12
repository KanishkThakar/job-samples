/* Site screening check set (demo). Eighteen candidate restoration sites, nine in Kenya and nine in Cameroon, each with
   values from two land-cover maps, a tree-cover layer (canopy and loss year) and two rainfall products, plus the
   answer a field check gave. The screen runs every rule against every source, flags rules where the sources disagree,
   and reruns when a dataset edition is swapped. Sites, coordinates and every data value are synthetic stand-ins, and
   the screening rule is a placeholder, not any standard's rule. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const START = 2026;
  const S = (id, lat, lon, lcA, lcB, lcB2, canopy, loss, rainA, rainB, field, note) => ({ id, country: id.startsWith("KE") ? "Kenya" : "Cameroon", lat, lon, lcA, lcB, lcB2, canopy, loss, rainA, rainB, field, note });
  const SITES = [
    S("KE-901", -0.41, 36.95, "grassland", "grassland", "grassland", 4, null, 720, 760, "eligible", "Open grazing land."),
    S("KE-902", 0.12, 37.41, "shrubland", "tree cover", "shrubland", 8, null, 810, 780, "eligible", "Scattered acacia; the older map B edition called it tree cover."),
    S("KE-903", -1.02, 37.88, "cropland", "cropland", "cropland", 3, 2018, 690, 705, "ineligible", "Cleared of trees in 2018, then farmed."),
    S("KE-904", 0.58, 36.42, "grassland", "grassland", "grassland", 2, null, 580, 640, "eligible", "Rainfall close to the limit; the two products disagree."),
    S("KE-905", -0.85, 35.71, "shrubland", "shrubland", "shrubland", 12, null, 930, 900, "ineligible", "Open woodland, canopy above 10%."),
    S("KE-906", -1.35, 36.62, "grassland", "grassland", "built-up", 1, null, 760, 740, "ineligible", "New housing since 2020."),
    S("KE-907", 1.84, 38.05, "bare", "grassland", "grassland", 1, null, 450, 480, "ineligible", "Too dry for the planned species."),
    S("KE-908", -0.22, 34.91, "grassland", "cropland", "cropland", 5, null, 900, 870, "eligible", "Smallholder fields and pasture."),
    S("KE-909", -2.11, 37.31, "wetland", "grassland", "grassland", 2, null, 640, 610, "ineligible", "Seasonal swamp; excluded."),
    S("CM-901", 3.61, 11.92, "tree cover", "tree cover", "tree cover", 65, null, 1650, 1700, "ineligible", "Standing forest."),
    S("CM-902", 4.92, 11.38, "cropland", "cropland", "cropland", 6, 2012, 1480, 1520, "eligible", "Cleared in 2012, farmed since."),
    S("CM-903", 5.48, 10.71, "grassland", "tree cover", "tree cover", 9, 2019, 1820, 1760, "ineligible", "Tree loss in 2019."),
    S("CM-904", 6.31, 12.85, "shrubland", "shrubland", "shrubland", 7, null, 1500, 1450, "eligible", "Degraded savanna."),
    S("CM-905", 4.12, 9.83, "tree cover", "cropland", "cropland", 22, null, 2400, 2550, "ineligible", "Old rubber plantation, canopy 22%."),
    S("CM-906", 5.02, 12.21, "cropland", "grassland", "tree cover", 9, null, 1600, 1580, "eligible", "Young fallow regrowth below 10% canopy."),
    S("CM-907", 7.18, 13.52, "grassland", "grassland", "grassland", 2, null, 1900, 2100, "eligible", "Highland grassland."),
    S("CM-908", 3.95, 11.05, "cropland", "cropland", "cropland", 4, 2017, 1560, 1610, "ineligible", "Tree loss in 2017."),
    S("CM-909", 4.55, 13.36, "tree cover", "shrubland", "shrubland", 11, null, 1580, 1540, "ineligible", "Woodland edge, canopy 11%."),
  ];
  const BAD_CLASS = ["tree cover", "wetland", "built-up"];
  // Each rule is checked separately for each source that can answer it.
  function screen(site, cfg) {
    const lcB = cfg.edition === "2023" ? site.lcB2 : site.lcB, lcBname = `Land-cover map B (${cfg.edition})`;
    const rules = [
      { rule: "Not forest, wetland or built-up at baseline", res: [["Land-cover map A", !BAD_CLASS.includes(site.lcA), site.lcA], [lcBname, !BAD_CLASS.includes(lcB), lcB]] },
      { rule: `Canopy below ${cfg.canopy}%`, res: [["Tree-cover layer", site.canopy < cfg.canopy, site.canopy + "%"]] },
      { rule: `No tree-cover loss ${START - cfg.lookback}-${START - 1}`, res: [["Tree-cover layer", !(site.loss && site.loss >= START - cfg.lookback), site.loss ? "loss " + site.loss : "no loss"]] },
      { rule: `Rainfall at least ${cfg.rain} mm/yr`, res: [["Rainfall product A", site.rainA >= cfg.rain, site.rainA + " mm"], ["Rainfall product B", site.rainB >= cfg.rain, site.rainB + " mm"]] },
    ];
    rules.forEach((r) => { const ps = r.res.map((x) => x[1]); r.status = ps.every(Boolean) ? "pass" : ps.some(Boolean) ? "disagree" : "fail"; });
    const verdict = rules.some((r) => r.status === "fail") ? "ineligible" : rules.some((r) => r.status === "disagree") ? "review" : "eligible";
    return { rules, verdict };
  }
  const $ = (id) => document.getElementById(id);
  const PILL = { eligible: "good", ineligible: "bad", review: "warn" };
  function cfgFrom(edition) { return { canopy: +$("ir-canopy").value, lookback: +$("ir-look").value, rain: +$("ir-rain").value, edition }; }
  function scatter(rows, cfg) {
    const W = 640, H = 240, L = 44, B = 30, T = 10, R = 10, xmax = 2600, ymax = 70;
    const x = (v) => L + (v / xmax) * (W - L - R), y = (v) => T + (1 - Math.sqrt(v) / Math.sqrt(ymax)) * (H - T - B);
    const col = { eligible: "#1f7a4d", ineligible: "#b3261e", review: "#c08a2c" };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Sites by rainfall and canopy, coloured by screen result">`;
    s += `<rect x="${x(cfg.rain)}" y="${y(cfg.canopy)}" width="${x(xmax) - x(cfg.rain)}" height="${y(0) - y(cfg.canopy)}" fill="#e3f4ea" opacity=".7"/>`;
    [0, 500, 1000, 1500, 2000, 2500].forEach((v) => (s += `<text x="${x(v)}" y="${H - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${v}</text>`));
    [0, 5, 10, 20, 40, 65].forEach((v) => (s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text>`));
    s += `<text x="${(L + W) / 2}" y="${H}" font-size="11" text-anchor="middle" fill="#5d6170">mean of the two rainfall products, mm/yr</text>`;
    rows.forEach(({ site, now }) => { const cx = x((site.rainA + site.rainB) / 2), cy = y(site.canopy); s += `<circle cx="${cx}" cy="${cy}" r="6" fill="${col[now.verdict]}" stroke="#fff"/><text x="${cx + 8}" y="${cy + 4}" font-size="10" fill="#17181c">${site.id}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px"><span style="color:#1f7a4d">● eligible</span><span style="color:#c08a2c">● sources disagree, review</span><span style="color:#b3261e">● ineligible</span><span><span style="display:inline-block;width:10px;height:10px;background:#e3f4ea"></span> passes canopy and rainfall</span></div>`;
  }
  function run() {
    ["canopy", "look", "rain"].forEach((k) => ($(`ir-${k}-v`).textContent = $(`ir-${k}`).value));
    const ed = $("ir-ed").checked ? "2023" : "2019", other = ed === "2023" ? "2019" : "2023";
    const rows = SITES.map((site) => ({ site, now: screen(site, cfgFrom(ed)), alt: screen(site, cfgFrom(other)) }));
    const n = (f) => rows.filter(f).length;
    const wrong = rows.filter((r) => r.now.verdict !== "review" && r.now.verdict !== r.site.field), changed = rows.filter((r) => r.now.verdict !== r.alt.verdict);
    $("ir-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Screen result</div><div class="small"><span class="pill good">${n((r) => r.now.verdict === "eligible")} eligible</span> <span class="pill warn">${n((r) => r.now.verdict === "review")} review</span> <span class="pill bad">${n((r) => r.now.verdict === "ineligible")} ineligible</span></div><div class="note" style="margin-top:6px">Using land-cover map B, ${ed} edition.</div></div>
      <div class="card"><div class="label">Screen contradicts the field check</div><div class="stat" style="color:${wrong.length ? "var(--bad)" : "var(--good)"}">${wrong.length}</div><div class="note">${wrong.length ? wrong.map((r) => `${r.site.id} (screen ${r.now.verdict}, field ${r.site.field})`).join(", ") : "Every definite answer matches the field check."}</div></div>
      <div class="card"><div class="label">Changes if map B is swapped to ${other}</div><div class="stat">${changed.length}</div><div class="note">${changed.map((r) => `${r.site.id}: ${r.now.verdict} → ${r.alt.verdict}`).join(", ") || "No site changes."}</div></div></div>`;
    $("ir-chart").innerHTML = `<div class="card" style="margin-top:14px">${scatter(rows, cfgFrom(ed))}</div>`;
    const cell = (r) => `<td class="small" style="background:${r.status === "pass" ? "var(--good-soft)" : r.status === "fail" ? "var(--bad-soft)" : "var(--warn-soft)"}">${r.res.map((x) => `${x[1] ? "✓" : "✗"} ${esc(x[0])}: ${esc(x[2])}`).join("<br>")}</td>`;
    const ruleNames = rows[0].now.rules.map((r) => r.rule);
    $("ir-table").innerHTML = `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Site</th>${ruleNames.map((r) => `<th>${esc(r)}</th>`).join("")}<th>Screen</th><th>Field check</th></tr>${rows.map((r) => `<tr><td><b>${r.site.id}</b><div class="note">${r.site.country} · ${r.site.lat.toFixed(2)}, ${r.site.lon.toFixed(2)}</div></td>${r.now.rules.map(cell).join("")}<td><span class="pill ${PILL[r.now.verdict]}">${r.now.verdict}</span>${r.now.verdict !== r.alt.verdict ? `<div class="note">${other}: ${r.alt.verdict}</div>` : ""}</td><td><span class="pill ${PILL[r.site.field]}">${r.site.field}</span><div class="note">${esc(r.site.note)}</div></td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["ir-canopy", "ir-look", "ir-rain", "ir-ed"].forEach((id) => ($(id).oninput = run)); $("ir-ed").onchange = run;
    $("ir-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(SITES, null, 1)], { type: "application/json" })); a.download = "iroko-site-check-set.json"; a.click(); };
    run();
  });
})();
