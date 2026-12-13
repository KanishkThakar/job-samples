/* Trade-in credit checks (demo). Six months of synthetic trade-in records for two invented brands, with grades,
   condition notes, credits and resale outcomes. The checks flag credits above recent resale prices, grading that
   differs for the same condition notes, repeat trade-ins of the same item and categories where credit and resale
   drift apart, and build a monthly report per brand. Anomalies are planted on purpose and the checks are scored
   against them. Brands, stores, products, serials and prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gbp = (n) => "£" + Math.round(n).toLocaleString("en-GB");
  const MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"], MN = { "06": "Jun", "07": "Jul", "08": "Aug", "09": "Sep", "10": "Oct", "11": "Nov" };
  const mlab = (m) => MN[m.slice(5)] + " " + m.slice(0, 4);
  const D0 = Date.UTC(2026, 5, 1), DAYS = 183, iso = (d) => new Date(D0 + d * 864e5).toISOString().slice(0, 10), monthOf = (d) => iso(d).slice(0, 7);
  const NOTES = { A: ["no visible wear", "worn once, tags removed"], B: ["light pilling", "minor scuff on toe", "faded colour"], C: ["small tear, repaired", "stain on cuff", "broken zip pull"] };
  // Resale price by grade (£), synthetic.
  const BRANDS = {
    "Kestrava Outdoor": { seed: 5, perMonth: 90, skus: [["KJ-901", "Jackets", { A: 96, B: 72, C: 41 }], ["KB-902", "Boots", { A: 78, B: 58, C: 30 }], ["KF-903", "Fleeces", { A: 38, B: 27, C: 15 }], ["KP-904", "Backpacks", { A: 52, B: 40, C: 22 }]] },
    "Plovina Kids": { seed: 9, perMonth: 75, skus: [["PC-911", "Coats", { A: 34, B: 25, C: 14 }], ["PS-912", "Snowsuits", { A: 46, B: 33, C: 18 }], ["PH-913", "Shoes", { A: 22, B: 16, C: 9 }]] },
  };
  const STORES = ["Store 01", "Store 02", "Store 03", "Store 04"];

  function generate(brand) {
    const B = BRANDS[brand], r = rng(B.seed), recs = [];
    let serial = 9100000 + B.seed * 10000;
    for (let d = 0; d < DAYS; d++) {
      const n = Math.floor(B.perMonth / 30 + (r() < (B.perMonth / 30) % 1 ? 1 : 0));
      for (let k = 0; k < n; k++) {
        const [sku, cat, price] = B.skus[Math.floor(r() * B.skus.length)], u = r(), trueGrade = u < 0.3 ? "A" : u < 0.75 ? "B" : "C";
        const notes = NOTES[trueGrade][Math.floor(r() * NOTES[trueGrade].length)], store = STORES[Math.floor(r() * 4)];
        let grade = trueGrade, planted = [];
        if (brand === "Kestrava Outdoor" && store === "Store 03" && trueGrade === "B" && r() < 0.6) { grade = "A"; planted.push("grade"); }
        const drifting = brand === "Kestrava Outdoor" && cat === "Boots", rate = drifting && d >= 92 ? 0.6 : 0.4; // boots credit raised from 1 Sep
        const trend = drifting ? Math.pow(0.975, Math.max(0, d - 61) / 30) : 1; // boots resale slides 2.5% a month from 1 Aug
        const credit = Math.round(price[grade] * rate * (0.95 + 0.1 * r()));
        const sold = r() < 0.85, sd = d + 5 + Math.floor(r() * 36);
        const resale = sold && sd < DAYS ? { day: sd, price: Math.round(price[trueGrade] * trend * (0.9 + 0.2 * r())) } : null;
        recs.push({ id: `T${serial - 9000000}`, day: d, sku, cat, store, notes, grade, credit, serial: `SN${serial++}`, resale, planted });
      }
    }
    // Planted credit errors: credit set above the resale price for the grade.
    const pr = rng(B.seed + 100);
    for (let i = 0; i < 7; i++) { const x = recs[Math.floor(recs.length * (0.3 + 0.68 * pr()))]; if (x.planted.length) continue; const p = BRANDS[brand].skus.find((s) => s[0] === x.sku)[2][x.grade]; x.credit = Math.round(p * (1.2 + 0.4 * pr())); x.planted.push("credit"); }
    // Planted repeat trade-ins: a later record reuses the serial of an earlier record of the same product.
    for (let i = 0; i < 4; i++) { const x = recs[Math.floor(recs.length * (0.4 + 0.58 * pr()))]; if (x.planted.length) continue; const prev = recs.filter((y) => y.sku === x.sku && y.day < x.day - 7 && y.day > x.day - 40 && !y.planted.length); if (!prev.length) continue; x.serial = prev[Math.floor(pr() * prev.length)].serial; x.planted.push("repeat"); }
    return recs;
  }
  const DATA = Object.fromEntries(Object.keys(BRANDS).map((b) => [b, generate(b)]));
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

  // The checks. Returns per-record flags and per-category monthly drift.
  function check(brand, thrPct, driftPts) {
    const recs = DATA[brand], flags = [];
    // 1. Credit above recent resale: median resale of the same product and grade sold in the 60 days before.
    for (const x of recs) {
      const pool = recs.filter((y) => y.sku === x.sku && y.grade === x.grade && y.resale && y.resale.day < x.day && y.resale.day >= x.day - 60).map((y) => y.resale.price);
      x.ref = pool.length >= 3 ? median(pool) : null;
      if (x.ref !== null && x.credit > (x.ref * thrPct) / 100) flags.push({ type: "credit", x, detail: `credit ${gbp(x.credit)} vs ${gbp(x.ref)} median resale (${pool.length} sales, 60 days)` });
    }
    // 2. Grading that differs for the same condition notes: compare with the brand's most common grade for those notes.
    const byNote = {};
    for (const x of recs) { const t = (byNote[x.notes] = byNote[x.notes] || {}); t[x.grade] = (t[x.grade] || 0) + 1; }
    const mode = Object.fromEntries(Object.entries(byNote).map(([k, t]) => [k, Object.keys(t).sort((a, b) => t[b] - t[a])[0]]));
    for (const x of recs) if (x.grade !== mode[x.notes]) flags.push({ type: "grade", x, detail: `graded ${x.grade} for “${x.notes}”, usually ${mode[x.notes]}` });
    // 3. Repeat trade-ins of the same serial.
    const seen = {};
    for (const x of recs) { if (seen[x.serial]) flags.push({ type: "repeat", x, detail: `serial ${x.serial} already traded in as ${seen[x.serial].id} on ${iso(seen[x.serial].day)}${seen[x.serial].resale && seen[x.serial].resale.day < x.day ? " (resold before this)" : " (not resold before this)"}` }); else seen[x.serial] = x; }
    // 4. Drift: median of credit / resale price per resold item, by category and trade-in month, against the first two
    // months. The median keeps one bad credit (already flagged above) from looking like a drifting category.
    const cats = [...new Set(recs.map((x) => x.cat))], drift = {};
    for (const c of cats) {
      const ratio = MONTHS.map((m) => { const xs = recs.filter((x) => x.cat === c && monthOf(x.day) === m && x.resale); return xs.length >= 5 ? median(xs.map((x) => (100 * x.credit) / x.resale.price)) : null; });
      const base = (ratio[0] + ratio[1]) / 2;
      drift[c] = { ratio, base, flagged: MONTHS.map((m, i) => i >= 2 && ratio[i] !== null && ratio[i] - base > driftPts) };
    }
    return { flags, drift, mode };
  }

  const COL = ["#2f5bea", "#c08a2c", "#5a9b78", "#a15fb0"];
  function chart(drift, upto) {
    const cats = Object.keys(drift), W = 600, H = 220, L = 40, R = 10, T = 10, Bm = 28, n = upto + 1;
    const vals = cats.flatMap((c) => drift[c].ratio.slice(0, n).filter((v) => v !== null)), hi = Math.max(80, ...vals) * 1.05;
    const x = (i) => L + (i / (MONTHS.length - 1)) * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - Bm);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Credit as a share of resale by category and month">`;
    for (let v = 0; v <= hi; v += 20) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text>`;
    MONTHS.forEach((m, i) => (s += `<text x="${x(i)}" y="${H - 9}" font-size="11" text-anchor="middle" fill="${i <= upto ? "#5d6170" : "#c9c7bf"}">${MN[m.slice(5)]}</text>`));
    cats.forEach((c, ci) => { const pts = drift[c].ratio.slice(0, n).map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean);
      s += `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("")}" fill="none" stroke="${COL[ci]}" stroke-width="2.2"/>`;
      drift[c].flagged.slice(0, n).forEach((f, i) => { if (f) s += `<circle cx="${x(i)}" cy="${y(drift[c].ratio[i])}" r="5" fill="none" stroke="#b3261e" stroke-width="2"/>`; }); });
    return s + `</svg><div class="row small" style="gap:14px">${cats.map((c, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COL[i]};vertical-align:middle"></span> ${c}</span>`).join("")}<span><span style="color:#b3261e">○</span> drift flag</span></div>`;
  }

  function render() {
    const $ = (id) => document.getElementById(id);
    const brand = $("rt-brand").value, mi = +$("rt-month").value, month = MONTHS[mi], thr = +$("rt-thr").value, dp = +$("rt-drift").value;
    $("rt-thr-v").textContent = thr + "%"; $("rt-drift-v").textContent = dp;
    const recs = DATA[brand], res = check(brand, thr, dp), inMonth = (x) => monthOf(x.day) === month;
    const mrecs = recs.filter(inMonth), sold = mrecs.filter((x) => x.resale), mflags = res.flags.filter((f) => inMonth(f.x));
    const credit = mrecs.reduce((a, x) => a + x.credit, 0), rs = sold.reduce((a, x) => a + x.resale.price, 0), crs = sold.reduce((a, x) => a + x.credit, 0);
    const card = (l, v, n) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`;
    const cnt = (t) => mflags.filter((f) => f.type === t).length, driftNow = Object.keys(res.drift).filter((c) => res.drift[c].flagged[mi]);
    $("rt-kpi").innerHTML = `<div class="grid3">${card("Trade-ins", mrecs.length, `${gbp(credit)} credit issued`)}${card("Credit vs resale", sold.length ? Math.round((100 * crs) / rs) + "%" : "n/a", `${sold.length} of ${mrecs.length} resold so far, for ${gbp(rs)}`)}${card("Flags this month", mflags.length + driftNow.length, `${cnt("credit")} credit · ${cnt("grade")} grading · ${cnt("repeat")} repeat · ${driftNow.length} category drift`)}</div>`;
    // Validation against what was planted, whole period for this brand.
    const val = ["credit", "grade", "repeat"].map((t) => { const planted = recs.filter((x) => x.planted.includes(t)), got = new Set(res.flags.filter((f) => f.type === t).map((f) => f.x.id)); const hit = planted.filter((x) => got.has(x.id)).length, extra = [...got].filter((id) => !planted.some((x) => x.id === id)).length; return `<td>${hit}/${planted.length}${extra ? ` <span class="pill warn">+${extra} not planted</span>` : ""}</td>`; }).join("");
    const plantedDrift = brand === "Kestrava Outdoor" ? ["Boots"] : [], gotDrift = Object.keys(res.drift).filter((c) => res.drift[c].flagged.some(Boolean));
    $("rt-val").innerHTML = `<div class="tablewrap"><table><tr><th>Check (Jun to Nov, ${esc(brand)})</th><th>Credit above resale</th><th>Grading differs</th><th>Repeat trade-in</th><th>Category drift</th></tr><tr><td class="small">Planted anomalies found</td>${val}<td>${plantedDrift.filter((c) => gotDrift.includes(c)).length}/${plantedDrift.length}${gotDrift.filter((c) => !plantedDrift.includes(c)).length ? ` <span class="pill warn">+${gotDrift.filter((c) => !plantedDrift.includes(c)).join(", ")} not planted</span>` : ""}</td></tr></table></div>`;
    const pill = { credit: '<span class="pill bad">credit</span>', grade: '<span class="pill warn">grading</span>', repeat: '<span class="pill bad">repeat</span>' };
    $("rt-flags").innerHTML = `<div class="label">Flagged records, ${mlab(month)}</div>` + (mflags.length ? `<div class="tablewrap" style="max-height:340px;overflow:auto"><table><tr><th>Check</th><th>Record</th><th>Date</th><th>Store</th><th>Product</th><th>Detail</th></tr>${mflags.sort((a, b) => a.x.day - b.x.day).map((f) => `<tr><td>${pill[f.type]}</td><td class="mono small">${f.x.id}</td><td class="mono small">${iso(f.x.day)}</td><td class="small">${f.x.store}</td><td class="small">${f.x.sku} ${f.x.cat}</td><td class="small">${esc(f.detail)}</td></tr>`).join("")}</table></div>` : `<p class="small note">No record-level flags this month.</p>`);
    const st = STORES.map((s) => { const xs = mrecs.filter((x) => x.store === s), off = xs.filter((x) => x.grade !== res.mode[x.notes]).length, share = xs.length ? off / xs.length : 0; return `<tr><td>${s}</td><td>${xs.length}</td><td>${off}</td><td style="width:40%"><div class="bar"><span style="width:${100 * share}%;background:${share > 0.15 ? "var(--bad)" : "var(--accent)"}"></span></div></td></tr>`; }).join("");
    $("rt-stores").innerHTML = `<div class="label">Grading by store, ${mlab(month)}</div><div class="tablewrap"><table><tr><th>Store</th><th>Trade-ins</th><th>Off the usual grade</th><th></th></tr>${st}</table></div>`;
    $("rt-chart").innerHTML = `<div class="label">Median credit as a share of resale price, by trade-in month</div>${chart(res.drift, mi)}<p class="small note">A category is flagged when its median share rises more than ${dp} points above its Jun and Jul average; months with fewer than 5 resold items are left out. ${driftNow.length ? `Flagged in ${mlab(month)}: ${driftNow.join(", ")}.` : `Nothing flagged in ${mlab(month)}.`}</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("rt-brand").innerHTML = Object.keys(BRANDS).map((b) => `<option>${b}</option>`).join("");
    $("rt-brand").value = Object.keys(BRANDS)[0];
    $("rt-month").innerHTML = MONTHS.map((m, i) => (i ? `<option value="${i}"${i === MONTHS.length - 1 ? " selected" : ""}>${mlab(m)}</option>` : "")).join("");
    $("rt-month").value = String(MONTHS.length - 1);
    ["rt-brand", "rt-month", "rt-thr", "rt-drift"].forEach((id) => ($(id).oninput = render));
    render();
  });
})();
