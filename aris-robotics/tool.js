/* Waste recognition test set (demo). Synthetic scans from three invented recycling sites with different lighting
   and table or belt colours, traps planted on purpose (crushed and unlabelled items, black plastics, items inside
   bags, wet materials, mixed-material objects, site changes) and easy items as a baseline. Each scan's right class
   (or "no confident class") comes from how it was generated. Two small model versions are trained in the browser
   and scored on accuracy per class, wrong sorts at high confidence, calibration and the drop at an unseen site.
   The images are drawn in code; classes, fractions and features are simplified placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const clamp = (x) => Math.max(0, Math.min(1, x));

  // Classes with a placeholder waste fraction for an imaginary recycling centre. Appearance: hue range (deg),
  // saturation, brightness, gloss, texture, elongation, flatness.
  const C = (name, fraction, hue, sat, bright, gloss, texture, elong, flat) => ({ name, fraction, hue, sat, bright, gloss, texture, elong, flat });
  const CLASSES = [
    C("detergent_bottle", "Hard plastic", [180, 260], 0.65, 0.70, 0.55, 0.08, 0.72, 0.20),
    C("drink_can", "Metal", [0, 360], 0.60, 0.72, 0.90, 0.05, 0.60, 0.12),
    C("magazine", "Paper", [0, 360], 0.45, 0.72, 0.45, 0.15, 0.30, 0.95),
    C("cardboard", "Cardboard", [28, 38], 0.45, 0.58, 0.05, 0.32, 0.30, 0.80),
    C("mineral_wool", "Mineral wool", [45, 55], 0.55, 0.76, 0.05, 0.88, 0.40, 0.45),
    C("textile", "Textiles", [200, 340], 0.45, 0.48, 0.05, 0.75, 0.42, 0.62),
    C("brick", "Rubble", [8, 18], 0.60, 0.45, 0.05, 0.55, 0.50, 0.30),
    C("glass_bottle", "Glass", [110, 140], 0.45, 0.50, 0.85, 0.02, 0.85, 0.10),
    C("cd_cover", "Hard plastic", [0, 360], 0.08, 0.82, 0.95, 0.02, 0.10, 0.92),
    C("black_plastic_tray", "Hard plastic", [0, 360], 0.05, 0.12, 0.40, 0.05, 0.30, 0.72),
    C("plastic_bag", "Soft plastic", [0, 360], 0.15, 0.86, 0.50, 0.30, 0.50, 0.62),
  ];
  const CI = Object.fromEntries(CLASSES.map((c, i) => [c.name, i]));
  const NONE = "none";
  const fractionOf = (name) => (name === NONE ? "Ask staff" : CLASSES[CI[name]].fraction);

  // Sites (invented). gain = light level, bg = table or belt brightness, cast = colour cast added to the hue vector.
  const SITES = [
    { id: "A", name: "Site A: grey table, daylight", gain: 1.0, bg: 0.55, hue: 60, sat: 0.05, bgCol: "#9b9a93", cast: [0, 0], noise: 0.035, train: true },
    { id: "B", name: "Site B: dark green table, evening LED", gain: 0.8, bg: 0.15, hue: 140, sat: 0.4, bgCol: "#2f4a3a", cast: [-0.07, 0.07], noise: 0.045 },
    { id: "C", name: "Site C: blue belt, dim hall", gain: 0.62, bg: 0.2, hue: 215, sat: 0.5, bgCol: "#2d4f7c", cast: [-0.05, -0.1], noise: 0.06 },
  ];

  // What a scan looks like before the camera: a class sample plus an optional trap.
  function appearance(cls, r, trap) {
    const n = (x, sd = 0.05) => clamp(x + gauss(r) * sd);
    const a = { hue: cls.hue[0] + r() * (cls.hue[1] - cls.hue[0]), sat: n(cls.sat), bright: n(cls.bright), gloss: n(cls.gloss), texture: n(cls.texture), elong: n(cls.elong), flat: n(cls.flat) };
    if (trap === "crushed") Object.assign(a, { elong: clamp(a.elong - 0.3), flat: clamp(a.flat + 0.32), gloss: clamp(a.gloss - 0.2), texture: clamp(a.texture + 0.12) });
    if (trap === "unlabelled") Object.assign(a, { sat: clamp(a.sat - 0.5), bright: clamp(a.bright + 0.15) });
    if (trap === "wet") Object.assign(a, { bright: clamp(a.bright - 0.2), sat: clamp(a.sat - 0.2), gloss: clamp(a.gloss + 0.1), hue: 90 + r() * 40 }); // darker, duller, greyer
    return a;
  }
  // Mix two appearances (an item inside a bag, or two materials glued together).
  const mixA = (a, b, w) => ({ hue: w > 0.5 ? b.hue : a.hue, sat: a.sat * (1 - w) + b.sat * w, bright: a.bright * (1 - w) + b.bright * w, gloss: a.gloss * (1 - w) + b.gloss * w, texture: a.texture * (1 - w) + b.texture * w, elong: a.elong * (1 - w) + b.elong * w, flat: a.flat * (1 - w) + b.flat * w });
  // The camera: lighting, colour cast, contrast against the table, sensor noise. Output is the feature vector.
  function camera(a, site, r) {
    const h = (a.hue * Math.PI) / 180, b0 = a.bright * site.gain, s0 = a.sat * (0.55 + 0.45 * site.gain);
    // When the item is dark and almost as dark as the table, the camera loses its outline: the crop falls back to a
    // patch that is mostly table, and auto exposure lifts it to mid grey.
    const edge = Math.abs(b0 - site.bg), lost = b0 < 0.22 && edge < 0.15 ? 1 : 0;
    const mixT = (x, t) => x + (t - x) * lost, th = (site.hue * Math.PI) / 180;
    const s = mixT(s0, site.sat), b = mixT(b0, 0.45);
    const f = [(s0 * Math.cos(h)) * (1 - lost) + s * Math.cos(th) * lost + site.cast[0], (s0 * Math.sin(h)) * (1 - lost) + s * Math.sin(th) * lost + site.cast[1], b, mixT(a.gloss * site.gain, 0.15), mixT(a.texture, 0.2), mixT(a.elong, 0.5), mixT(a.flat, 0.5), edge];
    return f.map((x) => x + gauss(r) * site.noise);
  }

  // Test set: easy items at every site plus planted traps. Gold is set by construction.
  const TRAPS = [
    { key: "easy", label: "easy item" },
    { key: "crushed", label: "crushed", cls: ["detergent_bottle", "drink_can"] },
    { key: "unlabelled", label: "label torn off", cls: ["detergent_bottle", "detergent_bottle"] },
    { key: "wet", label: "wet or dirty", cls: ["mineral_wool", "mineral_wool"] },
    { key: "bagged", label: "inside a bag", cls: ["drink_can", "glass_bottle"] },
    { key: "mixed", label: "mixed material", cls: ["magazine", "cardboard"] },
  ];
  function buildTest() {
    const r = rng(20261220); const out = []; let k = 0;
    for (const site of SITES) {
      for (const cls of CLASSES) for (let j = 0; j < 2; j++) { const a = appearance(cls, r, null); out.push({ id: "S" + String(++k).padStart(3, "0"), site: site.id, trap: cls.name === "black_plastic_tray" ? "black plastic" : "easy item", cls: cls.name, gold: cls.name, a, f: camera(a, site, r) }); }
      for (const t of TRAPS.slice(1)) for (const name of t.cls) {
        const cls = CLASSES[CI[name]]; let a, gold = name, what = name;
        if (t.key === "bagged") { a = mixA(appearance(cls, r, null), appearance(CLASSES[CI.plastic_bag], r, null), 0.68); gold = NONE; what = name + " in plastic_bag"; }
        else if (t.key === "mixed") { a = mixA(appearance(cls, r, null), appearance(CLASSES[CI.detergent_bottle], r, null), 0.5); gold = NONE; what = name + " glued to plastic"; }
        else a = appearance(cls, r, t.key);
        out.push({ id: "S" + String(++k).padStart(3, "0"), site: site.id, trap: t.label, cls: name, what, gold, a, f: camera(a, site, r) });
      }
    }
    return out;
  }
  // Gaussian naive Bayes, trained in the page. Confidence = softmax of the log-likelihoods divided by TEMP.
  const TEMP = 3;
  function train(rows) {
    return CLASSES.map((c) => {
      const xs = rows.filter((x) => x.label === c.name).map((x) => x.f); const d = xs[0].length;
      const mu = Array.from({ length: d }, (_, j) => xs.reduce((a, x) => a + x[j], 0) / xs.length);
      const v = Array.from({ length: d }, (_, j) => Math.max(0.004, xs.reduce((a, x) => a + (x[j] - mu[j]) ** 2, 0) / xs.length));
      return { mu, v, n: xs.length };
    });
  }
  function predict(model, f) {
    const lp = model.map((m) => m.mu.reduce((a, mu, j) => a - 0.5 * Math.log(2 * Math.PI * m.v[j]) - ((f[j] - mu) ** 2) / (2 * m.v[j]), 0) / TEMP);
    const mx = Math.max(...lp), ex = lp.map((x) => Math.exp(x - mx)), z = ex.reduce((a, b) => a + b, 0);
    let best = 0; ex.forEach((e, i) => { if (e > ex[best]) best = i; });
    return { cls: CLASSES[best].name, conf: ex[best] / z };
  }
  // v1: trained on 30 clean scans per class from site A. v2: v1 plus 400 field scans from site B, each added with
  // v1's own label when v1 was at least 80 percent sure ("learns from every scan"), including its mistakes.
  function buildModels() {
    const r = rng(77); const tr = [];
    for (const cls of CLASSES) for (let j = 0; j < 30; j++) tr.push({ label: cls.name, f: camera(appearance(cls, r, null), SITES[0], r) });
    const v1 = train(tr);
    const field = []; const rB = rng(1234);
    for (let j = 0; j < 400; j++) {
      const cls = CLASSES[Math.floor(rB() * CLASSES.length)];
      const wet = cls.name === "mineral_wool" && rB() < 0.6;
      const f = camera(appearance(cls, rB, wet ? "wet" : null), SITES[1], rB);
      const p = predict(v1, f); if (p.conf >= 0.8) field.push({ label: p.cls, f, truth: cls.name });
    }
    const v2 = train(tr.concat(field));
    return { "Model v1, trained on site A (synthetic)": v1, "Model v2, also learns from site B scans (synthetic)": v2, _field: field };
  }

  function evaluate(model, test, thr, hiConf) {
    const rows = test.map((x) => { const p = predict(model, x.f); const decision = p.conf >= thr ? p.cls : NONE; return { x, p, decision, ok: decision === x.gold, wrongStream: decision !== NONE && fractionOf(decision) !== fractionOf(x.gold) }; });
    const acc = (rs) => (rs.length ? rs.filter((r) => r.ok).length / rs.length : 0);
    const perClass = CLASSES.map((c) => c.name).concat([NONE]).map((n) => { const rs = rows.filter((r) => r.x.gold === n); return { n, k: rs.filter((r) => r.ok).length, t: rs.length }; });
    const perSite = SITES.map((s) => { const rs = rows.filter((r) => r.x.site === s.id); return { s, acc: acc(rs), k: rs.filter((r) => r.ok).length, t: rs.length }; });
    const perTrap = {}; rows.forEach((r) => { const t = (perTrap[r.x.trap] = perTrap[r.x.trap] || { k: 0, t: 0 }); t.t++; if (r.ok) t.k++; });
    const wrongSorts = rows.filter((r) => r.decision !== NONE && !r.ok);
    // Calibration of the top-1 prediction, 5 bins from 0.5 to 1 (everything under 0.5 goes in the first bin).
    const bins = Array.from({ length: 5 }, (_, i) => ({ lo: 0.5 + i * 0.1, n: 0, conf: 0, hit: 0 }));
    rows.forEach((r) => { const b = bins[Math.min(4, Math.max(0, Math.floor((r.p.conf - 0.5) / 0.1)))]; b.n++; b.conf += r.p.conf; if (r.p.cls === r.x.gold) b.hit++; });
    const ece = bins.reduce((a, b) => a + (b.n ? (b.n / rows.length) * Math.abs(b.hit / b.n - b.conf / b.n) : 0), 0);
    return {
      rows, perClass, perSite, perTrap, bins, ece, acc: acc(rows), n: rows.length,
      wrong: wrongSorts.length, wrongHi: wrongSorts.filter((r) => r.p.conf >= hiConf).length,
      wrongStream: rows.filter((r) => r.wrongStream).length, wrongStreamHi: rows.filter((r) => r.wrongStream && r.p.conf >= hiConf).length,
      siteDrop: perSite[0].acc - perSite[2].acc, siteDropB: perSite[0].acc - perSite[1].acc,
    };
  }

  // ---------- drawing ----------
  function thumb(x, site) {
    const a = x.a, L = Math.round(100 * clamp(a.bright * (0.55 + 0.45 * site.gain))), col = `hsl(${Math.round(a.hue)},${Math.round(a.sat * 100)}%,${L}%)`;
    const crushed = x.trap === "crushed";
    const T = crushed ? "translate(48 40) rotate(-14) scale(1.15 0.55) translate(-48 -36)" : "";
    const base = x.cls;
    const shape = (n, c) => ({
      detergent_bottle: `<rect x="34" y="18" width="28" height="44" rx="7" fill="${c}"/><rect x="42" y="9" width="12" height="11" rx="2" fill="${c}"/>${x.trap === "unlabelled" ? "" : `<rect x="37" y="32" width="22" height="16" rx="2" fill="#fff" opacity=".7"/>`}`,
      drink_can: `<rect x="36" y="16" width="24" height="42" rx="4" fill="${c}"/><ellipse cx="48" cy="16" rx="12" ry="3" fill="#ddd"/><rect x="36" y="30" width="24" height="5" fill="#fff" opacity=".5"/>`,
      magazine: `<rect x="22" y="14" width="52" height="44" rx="2" fill="${c}"/>${[22, 30, 38, 46].map((y) => `<rect x="28" y="${y}" width="40" height="3" fill="#fff" opacity=".55"/>`).join("")}`,
      cardboard: `<polygon points="22,26 48,16 74,26 74,56 48,64 22,56" fill="${c}"/><polyline points="22,26 48,36 74,26 M48,36 48,64" stroke="#000" stroke-opacity=".25" fill="none"/>`,
      mineral_wool: Array.from({ length: 22 }, (_, i) => `<circle cx="${30 + ((i * 37) % 38)}" cy="${22 + ((i * 23) % 30)}" r="${6 + (i % 3)}" fill="${c}" opacity=".85"/>`).join(""),
      textile: `<path d="M22 30 Q34 14 50 24 T76 26 L72 56 Q56 62 40 54 T22 58 Z" fill="${c}"/><path d="M30 34 Q46 44 66 36" stroke="#000" stroke-opacity=".2" fill="none"/>`,
      brick: `<rect x="20" y="24" width="56" height="26" rx="2" fill="${c}"/>${[32, 48, 64].map((cx) => `<circle cx="${cx}" cy="37" r="4" fill="#000" opacity=".25"/>`).join("")}`,
      glass_bottle: `<rect x="38" y="24" width="20" height="38" rx="6" fill="${c}" opacity=".75"/><rect x="44" y="8" width="8" height="18" rx="2" fill="${c}" opacity=".75"/>`,
      cd_cover: `<rect x="26" y="14" width="44" height="44" rx="2" fill="${c}" stroke="#fff" stroke-opacity=".6"/><circle cx="48" cy="36" r="13" fill="none" stroke="#fff" stroke-opacity=".5"/>`,
      black_plastic_tray: `<rect x="18" y="22" width="60" height="32" rx="6" fill="${c}"/><rect x="24" y="27" width="48" height="22" rx="4" fill="#000" opacity=".25"/>`,
      plastic_bag: `<path d="M26 24 Q30 14 40 20 L56 20 Q66 14 70 24 L74 60 Q48 66 22 60 Z" fill="${c}" opacity=".9"/>`,
    }[n]);
    let body = shape(base, col);
    if (x.trap === "inside a bag") body = shape(base, col) + `<path d="M20 22 Q26 10 38 18 L58 18 Q70 10 76 22 L80 62 Q48 70 16 62 Z" fill="hsl(0,0%,${Math.round(80 * (0.55 + 0.45 * site.gain))}%)" opacity=".72"/>`;
    if (x.trap === "mixed material") body = shape(base, col) + `<rect x="48" y="16" width="24" height="42" rx="5" fill="hsl(220,60%,${L}%)" opacity=".85"/>`;
    if (x.trap === "wet or dirty") body += [30, 44, 58, 66].map((cx, i) => `<ellipse cx="${cx}" cy="${30 + i * 7}" rx="3" ry="2" fill="#cfe3ff" opacity=".7"/>`).join("") + `<rect x="0" y="0" width="96" height="72" fill="#3a2a10" opacity=".18"/>`;
    return `<svg viewBox="0 0 96 72" width="96" height="72" style="display:block;border-radius:6px"><rect width="96" height="72" fill="${site.bgCol}"/><g transform="${T}">${body}</g><rect width="96" height="72" fill="#000" opacity="${(1 - site.gain) * 0.55}"/></svg>`;
  }
  function reliability(ev) {
    const W = 220, H = 180, p = 28, X = (v) => p + ((v - 0.5) / 0.5) * (W - p - 8), Y = (v) => H - p - v * (H - p - 8);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:300px;font:10px var(--sans)" role="img" aria-label="Reliability diagram"><line x1="${X(0.5)}" y1="${Y(0.5)}" x2="${X(1)}" y2="${Y(1)}" stroke="#8b93a7" stroke-dasharray="3 3"/>`;
    g += `<line x1="${p}" x2="${W - 8}" y1="${H - p}" y2="${H - p}" stroke="#ccc"/><line x1="${p}" x2="${p}" y1="8" y2="${H - p}" stroke="#ccc"/>`;
    [0.5, 0.75, 1].forEach((v) => { g += `<text x="${X(v)}" y="${H - p + 12}" text-anchor="middle" fill="#5d6170">${v}</text>`; });
    [0, 0.5, 1].forEach((v) => { g += `<text x="${p - 4}" y="${Y(v) + 3}" text-anchor="end" fill="#5d6170">${v}</text>`; });
    ev.bins.forEach((b) => { if (!b.n) return; const c = b.conf / b.n, h = b.hit / b.n; g += `<circle cx="${X(Math.max(0.5, c))}" cy="${Y(h)}" r="${3 + Math.sqrt(b.n)}" fill="${h < c - 0.1 ? "#b3261e" : "#2f5bea"}" opacity=".75"><title>${b.n} scans, mean confidence ${c.toFixed(2)}, right ${(100 * h).toFixed(0)}%</title></circle>`; });
    return g + `<text x="${W / 2}" y="${H - 2}" text-anchor="middle" fill="#5d6170">confidence</text><text x="8" y="${H / 2}" transform="rotate(-90 8 ${H / 2})" text-anchor="middle" fill="#5d6170">share right</text></svg>`;
  }

  // ---------- page ----------
  const TEST = buildTest();
  const MODELS = buildModels();
  const NAMES = Object.keys(MODELS).filter((k) => k[0] !== "_");
  let current = NAMES[0];
  const pct = (v) => `${Math.round(100 * v)}%`;
  function render() {
    const thr = +$("ari-thr").value / 100; $("ari-thr-v").textContent = thr.toFixed(2);
    const ev = evaluate(MODELS[current], TEST, thr, 0.9);
    const stat = (label, v, sub, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${sub}</div></div>`;
    $("ari-stats").innerHTML =
      stat("Scans handled right", `${ev.rows.filter((r) => r.ok).length}/${ev.n}`, `right class, or "ask staff" when no class is right`, ev.acc < 0.9) +
      stat("Wrong sorts at high confidence", `${ev.wrongHi}`, `confidence at least 0.90; ${ev.wrong} wrong sorts in all, ${ev.wrongStream} into a different fraction`, ev.wrongHi > 0) +
      stat("Calibration error", ev.ece.toFixed(3), "expected calibration error over 5 confidence bins; 0 means confidence matches being right", ev.ece > 0.05) +
      stat("Drop at unseen site C", `${ev.siteDrop >= 0 ? "-" : "+"}${Math.round(100 * Math.abs(ev.siteDrop))} pts`, ev.perSite.map((p) => `${p.s.id} ${pct(p.acc)}`).join(" · "), ev.siteDrop > 0.1);
    $("ari-class").innerHTML = ev.perClass.map((c) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="mono small">${esc(c.n === NONE ? "no confident class" : c.n)}</span><span class="mono small">${c.k}/${c.t}</span></div><div class="bar"><span style="width:${c.t ? (100 * c.k) / c.t : 0}%;background:${c.k === c.t ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("");
    $("ari-trap").innerHTML = Object.entries(ev.perTrap).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono small">${v.k}/${v.t}</span></div><div class="bar"><span style="width:${(100 * v.k) / v.t}%;background:${v.k === v.t ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("") + `<div class="label" style="margin-top:14px">Confidence vs being right</div>${reliability(ev)}`;
    const fs = $("ari-f-site").value, ft = $("ari-f-trap").value, fw = $("ari-f-wrong").checked;
    const shown = ev.rows.filter((r) => (!fs || r.x.site === fs) && (!ft || r.x.trap === ft) && (!fw || !r.ok));
    $("ari-log").innerHTML = shown.length ? shown.map((r) => {
      const site = SITES.find((s) => s.id === r.x.site);
      return `<div class="case ${r.ok ? "pass" : "fail"}" style="margin:0"><div class="row" style="gap:10px;align-items:flex-start;flex-wrap:nowrap">${thumb(r.x, site)}<div class="small" style="min-width:0"><div class="meta">${esc(r.x.id)} · site ${esc(r.x.site)} · ${esc(r.x.trap)}</div><div class="mono">${esc(r.p.cls)} <b>${(100 * r.p.conf).toFixed(2)}</b></div><div>${r.decision === NONE ? '<span class="pill warn">ask staff</span>' : `<span class="pill ${r.ok ? "good" : "bad"}">${esc(fractionOf(r.decision))}</span>`}</div><div class="note small">right: ${esc(r.x.gold === NONE ? "no confident class (" + (r.x.what || "") + ")" : r.x.gold)}</div></div></div></div>`;
    }).join("") : '<div class="note">No scans match these filters.</div>';
    $("ari-log-n").textContent = `${shown.length} of ${ev.n} scans`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("ari-tabs").innerHTML = NAMES.map((n) => `<button data-n="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join("");
    $("ari-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; $("ari-tabs").querySelectorAll("button").forEach((x) => (x.className = x.dataset.n === current ? "on" : "")); render(); }));
    $("ari-f-site").innerHTML = `<option value="">all sites</option>` + SITES.map((s) => `<option value="${s.id}">${esc(s.name)}${s.train ? " (training site)" : s.id === "C" ? " (never seen)" : ""}</option>`).join("");
    $("ari-f-trap").innerHTML = `<option value="">all scan types</option>` + [...new Set(TEST.map((x) => x.trap))].map((t) => `<option>${esc(t)}</option>`).join("");
    ["ari-thr", "ari-f-site", "ari-f-trap", "ari-f-wrong"].forEach((id) => ($(id).oninput = $(id).onchange = render));
    render();
  });
  void { TEST, MODELS, NAMES, evaluate, predict, SITES, CLASSES };
})();
