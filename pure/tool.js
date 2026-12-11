/* Coin and bar scan test set (demo). 24 synthetic scan photos of invented coins and bars under different light,
   angles, phones and wear, the correct product, weight and year for each, and two synthetic scanner releases scored
   by condition. Photos are simple canvas renders, not real photographs. Every product is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Invented products. Heron and Kestrel share a bird-on-branch design; the two Lynx coins differ only in size.
  const PRODUCTS = [
    { series: "Silver Heron", oz: 1, metal: "silver", kind: "coin", years: [2014, 2026] },
    { series: "Silver Kestrel", oz: 1, metal: "silver", kind: "coin", years: [2016, 2026] },
    { series: "Gold Lynx", oz: 0.1, metal: "gold", kind: "coin", years: [2010, 2026] },
    { series: "Gold Lynx", oz: 1, metal: "gold", kind: "coin", years: [2010, 2026] },
    { series: "Meridian Bar", oz: 10, metal: "silver", kind: "bar" },
    { series: "Meridian Bar", oz: 1, metal: "silver", kind: "bar" },
    { series: "Harbor Crown", oz: 0.5, metal: "silver", kind: "coin", years: [1958, 1969] },
  ];
  const LIGHT = ["daylight", "warm indoor", "low light", "flash glare"];
  const ANGLE = ["flat", "tilt 30°", "tilt 60°"];
  const PHONE = ["Phone A (12 MP)", "Phone B (48 MP)", "Phone C (8 MP, budget)"];
  const ozLabel = (oz) => (oz === 0.1 ? "1/10 oz" : oz === 0.5 ? "1/2 oz" : oz + " oz");

  // 24 photos: light and angle rotate so every pair appears; phone and year come from a seeded generator.
  function makePhotos() {
    const r = rng(2026); const out = [];
    for (let i = 0; i < 24; i++) {
      const p = PRODUCTS[i % PRODUCTS.length];
      const light = LIGHT[i % 4], angle = ANGLE[Math.floor(i / 4) % 3], phone = PHONE[(i + Math.floor(i / 3)) % 3];
      const w = r(); const wear = p.series === "Harbor Crown" ? (w < 0.5 ? "worn" : "circulated") : p.kind === "bar" ? (w < 0.7 ? "mint" : "circulated") : w < 0.55 ? "mint" : w < 0.85 ? "circulated" : "worn";
      const year = p.years ? String(p.years[0] + Math.floor(r() * (p.years[1] - p.years[0] + 1))) : undefined;
      const id = "S9" + String(i + 1).padStart(2, "0");
      const expected = { series: p.series, weight_oz: p.oz, condition: wear }; if (year) expected.year = year;
      out.push({ id, p, light, angle, phone, wear, year, title: `${p.series} ${ozLabel(p.oz)}${year ? " · " + year : ""}`, tags: [light, angle, phone.split(" (")[0], wear], expected });
    }
    return out;
  }
  const PHOTOS = makePhotos();

  // Two synthetic scanner releases, each a set of failure rules applied to the conditions of each photo.
  const DIGIT = { 0: "8", 1: "7", 2: "7", 3: "8", 4: "1", 5: "6", 6: "8", 7: "1", 8: "3", 9: "8" };
  const misreadYear = (y) => y.slice(0, 3) + DIGIT[y[3]];
  function scan(ph, release) {
    const o = { series: ph.p.series, weight_oz: ph.p.oz, condition: ph.wear }; if (ph.year) o.year = ph.year;
    const birds = { "Silver Heron": "Silver Kestrel", "Silver Kestrel": "Silver Heron" };
    if (release === 1) {
      if (ph.light === "flash glare" && ph.year) o.year = misreadYear(ph.year);           // glare hides the last digit
      if (ph.light === "low light" && birds[ph.p.series]) o.series = birds[ph.p.series];   // similar bird designs in the dark
      if (ph.p.kind === "bar" && ph.angle === "tilt 60°") o.weight_oz = ph.p.oz === 10 ? 1 : 10; // size guessed from a foreshortened bar
      if (ph.p.series === "Gold Lynx" && ph.phone.startsWith("Phone C")) o.weight_oz = ph.p.oz === 1 ? 0.1 : 1; // no scale cue on a soft image
      if (ph.light === "low light" && ph.wear !== "mint") o.condition = "mint";                    // scratches vanish in the dark
    } else {
      // Release 2 masks glare and adds a low-light model, keeps the Lynx size bug, and its new rim crop clips years on steep tilts.
      if (ph.p.series === "Gold Lynx" && ph.phone.startsWith("Phone C")) o.weight_oz = ph.p.oz === 1 ? 0.1 : 1;
      if (ph.angle === "tilt 60°" && ph.year) o.year = "";
      if (ph.p.kind === "bar" && ph.angle === "tilt 60°" && ph.light === "low light") o.weight_oz = ph.p.oz === 10 ? 1 : 10;
    }
    return o;
  }
  const RELEASES = { "Scanner 2.3 (synthetic)": Object.fromEntries(PHOTOS.map((ph) => [ph.id, scan(ph, 1)])), "Scanner 2.4 (synthetic)": Object.fromEntries(PHOTOS.map((ph) => [ph.id, scan(ph, 2)])) };
  const FIELDS = [
    { key: "series", label: "Product series", type: "label", critical: true },
    { key: "weight_oz", label: "Weight (oz)", type: "num", tol: 0.001, critical: true },
    { key: "year", label: "Year", type: "text", critical: true },
    { key: "condition", label: "Wear estimate", type: "label" },
  ];
  const CFG = { mount: "pu-scorer", slug: "pure-scan", cases: PHOTOS, fields: FIELDS, releases: RELEASES };

  // Pass rate per condition value, per release, grouped by dimension.
  function byCondition() {
    const dims = [["Lighting", LIGHT, (p) => p.light], ["Angle", ANGLE, (p) => p.angle], ["Phone", PHONE, (p) => p.phone], ["Wear", ["mint", "circulated", "worn"], (p) => p.wear]];
    const scores = Object.fromEntries(Object.entries(RELEASES).map(([n, r]) => [n, window.ReleaseScorer.score(CFG, r)]));
    return dims.map(([dim, vals, get]) => ({ dim, rows: vals.map((v) => ({ v, n: PHOTOS.filter((p) => get(p) === v).length, rel: Object.fromEntries(Object.entries(scores).map(([n, s]) => [n, s.rows.filter((r) => get(r.c) === v).filter((r) => r.pass).length])) })) }));
  }

  // A simple canvas render of each photo: background by light, ellipse by tilt, scratches by wear, pixelation by phone.
  const cache = {};
  function render(ph) {
    if (cache[ph.id]) return cache[ph.id];
    const W = 132, H = 100, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); const r = rng(parseInt(ph.id.slice(1), 10));
    g.fillStyle = { daylight: "#e6e1d4", "warm indoor": "#cfae7c", "low light": "#34343b", "flash glare": "#d9d6ce" }[ph.light]; g.fillRect(0, 0, W, H);
    const metal = ph.p.metal === "gold" ? ["#e3c066", "#a98425"] : ["#d6d9de", "#8c9098"];
    const squash = { flat: 1, "tilt 30°": 0.87, "tilt 60°": 0.5 }[ph.angle], dark = ph.light === "low light";
    g.save(); g.translate(W / 2, H / 2); g.scale(1, squash);
    const grad = g.createLinearGradient(-40, -40, 40, 40); grad.addColorStop(0, metal[0]); grad.addColorStop(1, metal[1]); g.fillStyle = grad; g.strokeStyle = "#555"; g.lineWidth = 1.5;
    if (ph.p.kind === "bar") { const bw = ph.p.oz === 10 ? 84 : 50, bh = ph.p.oz === 10 ? 56 : 34; g.fillRect(-bw / 2, -bh / 2, bw, bh); g.strokeRect(-bw / 2, -bh / 2, bw, bh); }
    else { const rad = ph.p.oz === 0.1 ? 22 : ph.p.oz === 0.5 ? 32 : 40; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, rad - 5, 0, 7); g.stroke(); }
    g.fillStyle = dark ? "#2a2a2a" : "#333"; g.textAlign = "center"; g.font = "bold 9px sans-serif";
    g.fillText(ph.p.series.split(" ")[1].toUpperCase(), 0, -4); g.font = "8px sans-serif"; g.fillText(ozLabel(ph.p.oz).toUpperCase(), 0, 7); if (ph.year) g.fillText(ph.year, 0, 17);
    g.restore();
    if (ph.wear !== "mint") { g.strokeStyle = "rgba(90,90,90,.55)"; g.lineWidth = 0.7; for (let k = 0; k < (ph.wear === "worn" ? 26 : 10); k++) { const x = 30 + r() * 72, y = 20 + r() * 60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 18, y + (r() - 0.5) * 10); g.stroke(); } }
    if (ph.light === "flash glare") { const gl = g.createRadialGradient(W / 2 + 10, H / 2 + 6, 2, W / 2 + 10, H / 2 + 6, 30); gl.addColorStop(0, "rgba(255,255,255,.98)"); gl.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gl; g.fillRect(0, 0, W, H); }
    if (dark) { g.fillStyle = "rgba(10,10,20,.45)"; g.fillRect(0, 0, W, H); }
    if (ph.light === "warm indoor") { g.fillStyle = "rgba(255,150,40,.18)"; g.fillRect(0, 0, W, H); }
    let out = c;
    if (ph.phone.startsWith("Phone C")) { const s = document.createElement("canvas"); s.width = W / 3; s.height = H / 3; s.getContext("2d").drawImage(c, 0, 0, W / 3, H / 3); const b = document.createElement("canvas"); b.width = W; b.height = H; const bg = b.getContext("2d"); bg.imageSmoothingEnabled = false; bg.drawImage(s, 0, 0, W, H); out = b; }
    return (cache[ph.id] = out.toDataURL());
  }
  const pills = (ph) => ph.tags.map((t) => `<span class="pill ${/glare|low light|60|Phone C|worn/.test(t) ? "warn" : "info"}">${esc(t)}</span>`).join(" ");

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pu-gallery").innerHTML = PHOTOS.map((ph) => `<figure class="pu-fig"><img src="${render(ph)}" alt="Synthetic render of ${esc(ph.title)}, ${esc(ph.tags.join(", "))}" width="132" height="100"><figcaption><b>${ph.id}</b> ${esc(ph.title)}<br>${pills(ph)}</figcaption></figure>`).join("");
    const names = Object.keys(RELEASES);
    document.getElementById("pu-cond").innerHTML = `<div class="tablewrap"><table><tr><th>Condition</th><th>Photos</th>${names.map((n) => `<th>${esc(n)} fully right</th>`).join("")}</tr>${byCondition().map((d) => `<tr><td colspan="${2 + names.length}" class="label" style="padding-top:14px">${d.dim}</td></tr>` + d.rows.map((r) => `<tr><td>${esc(r.v)}</td><td class="mono">${r.n}</td>${names.map((n) => { const k = r.rel[n]; return `<td class="mono"><span class="pill ${k === r.n ? "good" : k / r.n >= 0.6 ? "warn" : "bad"}">${k}/${r.n}</span></td>`; }).join("")}</tr>`).join("")).join("")}</table></div>`;
    window.ReleaseScorer.mount({ ...CFG,
      renderInput: (ph) => `<div class="row"><img src="${render(ph)}" alt="" width="132" height="100" style="border-radius:6px"><div><b>${esc(ph.title)}</b><br>${pills(ph)}<div class="note small">Phone: ${esc(ph.phone)}</div></div></div>`,
      criticalLabel: "Photos sent to the wrong listing", criticalNote: "A wrong series, weight or year opens a different product page." });
  });
})();
