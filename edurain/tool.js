/* Listing data checks (demo). Forty synthetic landlord listings across three invented partner campuses, each with a
   rent per bed, a position on a local map grid, a claimed distance to campus and a landlord whose verification may be
   pending or expired. A checker flags missing or out-of-range rents, duplicate properties (also across colleges),
   wrong distances to campus and unverified landlords, and writes a weekly report per college marketplace. Problems
   were seeded on purpose, so the checker is scored against them. Every campus, street, landlord and number is
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const KM_PER_MI = 1.609344, REPORT = "2026-12-07";
  const CAMPUS = { BRK: { name: "Brackwyn College", x: 0, y: 0, bed: 850 }, TEL: { name: "Tellowdale University", x: 3.2, y: 0.6, bed: 950 }, QRN: { name: "Quorrin State College", x: 14, y: 9, bed: 650 } };
  const LANDLORDS = {
    "LL-901": ["Pemberlow Lets", "verified", "2026-03-02"], "LL-902": ["Corvane Housing", "verified", "2026-06-18"], "LL-903": ["Mirrowfield Rentals", "verified", "2025-11-20"],
    "LL-904": ["Tassock Property Co.", "pending", null], "LL-905": ["Hollinmere Homes", "verified", "2025-09-30"], "LL-906": ["Quisby Lettings", "verified", "2026-08-11"],
    "LL-907": ["Dunrowe Estates", "verified", "2026-01-15"], "LL-908": ["Brellwick Student Living", "rejected", null],
  };
  const STREETS = ["Corvell", "Pashwick", "Glenmarrow", "Tilsey", "Brannock", "Quillon", "Dorrance", "Fennimore", "Wexcombe", "Harrowdene", "Lusk", "Ombersley"];
  const SUF = [["Street", "St"], ["Avenue", "Ave"], ["Road", "Rd"], ["Lane", "Ln"]];
  const r = rng(77), LIST = [];
  const pickLL = (k) => (k === "QRN" ? ["LL-906", "LL-907", "LL-902"] : ["LL-901", "LL-902", "LL-903", "LL-905", "LL-907"])[Math.floor(r() * (k === "QRN" ? 3 : 5))];
  let n = 9001;
  for (const [k, c] of Object.entries(CAMPUS)) {
    const cnt = k === "QRN" ? 12 : 14;
    for (let i = 0; i < cnt; i++) {
      const ang = 2 * Math.PI * r(), dkm = 0.4 + 3.4 * r(), x = +(c.x + dkm * Math.cos(ang)).toFixed(3), y = +(c.y + dkm * Math.sin(ang)).toFixed(3);
      const suf = SUF[Math.floor(r() * 4)], unit = r() < 0.4 ? `, Apt ${1 + Math.floor(r() * 6)}` : "";
      LIST.push({ id: `L-${n++}`, campus: k, landlord: pickLL(k), address: `${10 + Math.floor(r() * 290)} ${STREETS[Math.floor(r() * STREETS.length)]} ${r() < 0.5 ? suf[0] : suf[1]}${unit}`, x, y, beds: 1 + Math.floor(r() * 4),
        rent: Math.round((c.bed * (0.82 + 0.4 * r())) / 5) * 5, dist_mi: +(Math.hypot(x - c.x, y - c.y) / KM_PER_MI).toFixed(1), seeded: [] });
    }
  }
  const L = (id) => LIST.find((l) => l.id === id), seed = (id, what, f) => { const l = L(id); f(l); l.seeded.push(what); };
  // Seeded problems.
  seed("L-9003", "rent", (l) => (l.rent = null));
  seed("L-9017", "rent", (l) => (l.rent = Math.round(l.rent / 4.33 / 5) * 5));       // weekly rent typed into the monthly field
  seed("L-9033", "rent", (l) => (l.rent = l.rent * 10));                              // extra zero
  seed("L-9038", "rent", (l) => (l.rent = null));
  // Same property listed under a second college, address typed differently (copied from L-9006 with its coordinates).
  const src = L("L-9006"); LIST.push({ id: `L-${n++}`, campus: "TEL", landlord: src.landlord, address: src.address.replace(/ (Street|St|Avenue|Ave|Road|Rd|Lane|Ln)\b/, (m, w) => " " + (SUF.find((s) => s.includes(w))[0] === w ? SUF.find((s) => s.includes(w))[1] : SUF.find((s) => s.includes(w))[0])).replace(/, Apt (\d)/, " #$1"),
    x: +(src.x + 0.012).toFixed(3), y: src.y, beds: src.beds, rent: src.rent + 25, dist_mi: +(Math.hypot(src.x - CAMPUS.TEL.x, src.y - CAMPUS.TEL.y) / KM_PER_MI).toFixed(1), seeded: ["duplicate"] }); src.seeded.push("duplicate");
  // Same campus re-listed by the landlord a month later with a new id.
  // Same campus, re-listed by the landlord with a new id, the street type left off and the pin dropped 8 m away.
  const src2 = L("L-9035"); LIST.push({ ...src2, id: `L-${n++}`, address: src2.address.replace(/ (Street|St|Avenue|Ave|Road|Rd|Lane|Ln)\b/, ""), x: +(src2.x + 0.008).toFixed(3), rent: src2.rent + 20, seeded: ["duplicate"] }); src2.seeded.push("duplicate");
  seed("L-9011", "distance", (l) => (l.dist_mi = +(l.dist_mi * KM_PER_MI).toFixed(1)));   // kilometres in the miles field
  seed("L-9020", "distance", (l) => (l.dist_mi = +(Math.hypot(l.x - CAMPUS.BRK.x, l.y - CAMPUS.BRK.y) / KM_PER_MI).toFixed(1)));  // distance to the other college
  seed("L-9027", "landlord", (l) => (l.landlord = "LL-904"));
  seed("L-9030", "landlord", (l) => (l.landlord = "LL-908"));
  seed("L-9014", "landlord", (l) => (l.landlord = "LL-905"));                         // verification older than 12 months
  for (const l of LIST) if (["LL-903", "LL-905"].includes(l.landlord) && !l.seeded.includes("landlord")) l.landlord = "LL-901";   // keep every other listing on a current landlord

  // ---- Checker (reads only the listing fields, never `seeded`) ----
  const norm = (a) => a.toLowerCase().replace(/[.,]/g, " ").replace(/\b(apt|apartment|unit)\b|#/g, " unit ").replace(/\bstreet\b/g, "st").replace(/\bavenue\b/g, "ave").replace(/\broad\b/g, "rd").replace(/\blane\b/g, "ln").replace(/\s+/g, " ").trim();
  const usd = (v) => "$" + Number(v).toLocaleString("en-US");
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const monthsBefore = (d, ref) => { const [y1, m1, d1] = d.split("-").map(Number), [y2, m2, d2] = ref.split("-").map(Number); return (y2 - y1) * 12 + (m2 - m1) + (d2 - d1) / 31; };
  function check(list, th) {
    const med = {}; for (const k of Object.keys(CAMPUS)) med[k] = median(list.filter((l) => l.campus === k && typeof l.rent === "number" && l.rent > 0).map((l) => l.rent));
    const out = Object.fromEntries(list.map((l) => [l.id, {}]));
    for (const l of list) {
      const c = CAMPUS[l.campus], o = out[l.id];
      if (typeof l.rent !== "number" || !(l.rent > 0)) o.rent = "rent missing";
      else if (l.rent < med[l.campus] / th.band || l.rent > med[l.campus] * th.band) o.rent = `rent ${usd(l.rent)} per bed against a ${c.name} median of ${usd(med[l.campus])}`;
      const real = Math.hypot(l.x - c.x, l.y - c.y) / KM_PER_MI;
      if (typeof l.dist_mi !== "number" || Math.abs(l.dist_mi - real) > th.dist) o.distance = `listed ${l.dist_mi} mi from campus, map position gives ${real.toFixed(2)} mi`;
      const ll = LANDLORDS[l.landlord];
      if (!ll) o.landlord = `unknown landlord ${l.landlord}`;
      else if (ll[1] !== "verified") o.landlord = `${ll[0]} is ${ll[1]}, not verified`;
      else if (monthsBefore(ll[2], REPORT) > th.months) o.landlord = `${ll[0]} last verified ${ll[2]}, more than ${th.months} months ago`;
    }
    const pairs = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], m = Math.hypot(a.x - b.x, a.y - b.y) * 1000, same = norm(a.address) === norm(b.address);
      if (same || (m <= th.radius && a.beds === b.beds)) { pairs.push({ a, b, m, same, cross: a.campus !== b.campus });
        const t = (x, y) => `${x.campus !== y.campus ? "counted under two colleges: " : "duplicate of "}${y.id} (${CAMPUS[y.campus].name}, ${same ? "same address after normalising" : Math.round(m) + " m apart, same beds"})`;
        out[a.id].duplicate = t(a, b); out[b.id].duplicate = t(b, a); }
    }
    return { out, med, pairs };
  }
  const CHECKS = { rent: "Rent", duplicate: "Duplicate", distance: "Distance", landlord: "Landlord" };
  const $ = (id) => document.getElementById(id);
  const th = () => ({ band: +$("er-band").value, radius: +$("er-rad").value, dist: +$("er-dist").value, months: +$("er-mon").value });
  let campus = "TEL";
  function map(res, k) {
    const W = 420, H = 300, c = CAMPUS[k], span = 4.6, X = (x) => W / 2 + ((x - c.x) / span) * (W / 2), Y = (y) => H / 2 - ((y - c.y) / span) * (W / 2);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Listings around ${esc(c.name)}"><rect width="${W}" height="${H}" fill="#fbfaf7"/>`;
    for (const mi of [1, 2]) s += `<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="${((mi * KM_PER_MI) / span) * (W / 2)}" fill="none" stroke="#e3e1da" stroke-dasharray="4 3"/><text x="${X(c.x) + ((mi * KM_PER_MI) / span) * (W / 2) + 3}" y="${Y(c.y) - 3}" font-size="10" fill="#5d6170">${mi} mi</text>`;
    for (const [kk, cc] of Object.entries(CAMPUS)) if (Math.abs(cc.x - c.x) < span * 1.2 && Math.abs(cc.y - c.y) < span) s += `<rect x="${X(cc.x) - 6}" y="${Y(cc.y) - 6}" width="12" height="12" fill="${kk === k ? "#17181c" : "#8b93a7"}"/><text x="${X(cc.x) + 9}" y="${Y(cc.y) + 4}" font-size="11" fill="#17181c">${esc(cc.name)}</text>`;
    res.pairs.filter((p) => p.a.campus === k || p.b.campus === k).forEach((p) => (s += `<line x1="${X(p.a.x)}" y1="${Y(p.a.y)}" x2="${X(p.b.x)}" y2="${Y(p.b.y)}" stroke="#b3261e" stroke-width="2"/>`));
    for (const l of LIST) { const mine = l.campus === k, bad = Object.keys(res.out[l.id]).length; if (Math.abs(X(l.x) - W / 2) > W / 2 || Math.abs(Y(l.y) - H / 2) > H / 2) continue;
      s += `<circle cx="${X(l.x)}" cy="${Y(l.y)}" r="${mine ? 5 : 3}" fill="${mine ? (bad ? "#b3261e" : "#1f7a4d") : "#c8c6be"}" stroke="#fff" stroke-width="1"><title>${l.id} ${esc(l.address)}</title></circle>`; }
    return s + `</svg><div class="small note">Squares: campuses. Dots: this college's listings (red: at least one flag); grey: other colleges. Red lines join duplicate pairs.</div>`;
  }
  function weekly(res, k) {
    const mine = LIST.filter((l) => l.campus === k), flagged = mine.filter((l) => Object.keys(res.out[l.id]).length);
    const lines = [`${CAMPUS[k].name} marketplace: weekly listing report, week of ${REPORT}`, `${mine.length} listings, ${flagged.length} with at least one flag. Median rent per bed ${usd(res.med[k])}.`];
    for (const [key, label] of Object.entries(CHECKS)) { const xs = mine.filter((l) => res.out[l.id][key]); lines.push(`${label}: ${xs.length}`); xs.forEach((l) => lines.push(`  ${l.id} ${l.address}: ${res.out[l.id][key]}`)); }
    return lines.join("\n");
  }
  function render() {
    const t = th(); $("er-band-v").textContent = t.band; $("er-rad-v").textContent = t.radius; $("er-dist-v").textContent = t.dist; $("er-mon-v").textContent = t.months;
    const res = check(LIST, t);
    let agree = 0, total = 0; const per = {};
    for (const key of Object.keys(CHECKS)) { per[key] = { tp: 0, fp: 0, fn: 0 }; for (const l of LIST) { const f = !!res.out[l.id][key], sd = l.seeded.includes(key); total++; if (f === sd) agree++; if (f && sd) per[key].tp++; else if (f) per[key].fp++; else if (sd) per[key].fn++; } }
    $("er-score").innerHTML = `<span class="pill ${agree === total ? "good" : "warn"}">${agree} of ${total}</span> listing and check results match what was seeded. ` + Object.entries(CHECKS).map(([key, lab]) => `${lab}: ${per[key].tp} caught${per[key].fp ? `, <span class="err">${per[key].fp} false</span>` : ""}${per[key].fn ? `, <span class="err">${per[key].fn} missed</span>` : ""}`).join(" · ");
    $("er-tabs").innerHTML = Object.entries(CAMPUS).map(([k, c]) => { const f = LIST.filter((l) => l.campus === k && Object.keys(res.out[l.id]).length).length; return `<button class="${k === campus ? "on" : ""}" data-c="${k}">${esc(c.name)} (${f})</button>`; }).join("");
    const mine = LIST.filter((l) => l.campus === campus);
    $("er-out").innerHTML = `<div class="grid2"><div class="card">${map(res, campus)}</div><div><pre style="white-space:pre-wrap;margin:0;font-size:12.5px;max-height:360px">${esc(weekly(res, campus))}</pre><button class="btn small ghost" id="er-dl" style="margin-top:8px">Download all listings with flags (CSV)</button></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Listing</th><th>Landlord</th><th>Beds</th><th>Rent / bed</th><th>Listed distance</th>${Object.values(CHECKS).map((h) => `<th>${h}</th>`).join("")}</tr>${mine.map((l) => `<tr><td><b>${l.id}</b><div class="small">${esc(l.address)}</div></td><td class="small">${esc((LANDLORDS[l.landlord] || [l.landlord])[0])}</td><td>${l.beds}</td><td class="mono">${l.rent == null ? "(blank)" : usd(l.rent)}</td><td class="mono">${l.dist_mi} mi</td>${Object.keys(CHECKS).map((key) => { const f = res.out[l.id][key], sd = l.seeded.includes(key); return `<td class="small">${f ? `<span class="pill ${sd ? "bad" : "warn"}" title="${esc(f)}">${sd ? "flagged" : "false flag"}</span><div class="note" style="font-size:12px">${esc(f)}</div>` : sd ? '<span class="pill warn">missed</span>' : '<span class="note">ok</span>'}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
    $("er-dl").onclick = () => { const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`; const rows = [["id", "college", "landlord", "address", "x_km", "y_km", "beds", "rent_per_bed", "dist_mi", ...Object.keys(CHECKS)].join(",")].concat(LIST.map((l) => [l.id, CAMPUS[l.campus].name, l.landlord, l.address, l.x, l.y, l.beds, l.rent, l.dist_mi, ...Object.keys(CHECKS).map((key) => res.out[l.id][key] || "")].map(q).join(","))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); a.download = "edurain-listing-checks.csv"; a.click(); };
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["er-band", "er-rad", "er-dist", "er-mon"].forEach((id) => ($(id).oninput = render));
    $("er-tabs").onclick = (e) => { const b = e.target.closest("[data-c]"); if (b) { campus = b.dataset.c; render(); } };
    render();
  });
})();
