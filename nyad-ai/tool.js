/* Microscope image benchmark (demo). 240 synthetic "images" (feature vectors drawn as small sketches) of six
   activated sludge classes from four sources that differ by plant, microscope, magnification and stain. A fixed
   split keeps two sources entirely out of training. Two model releases are trained in the page (a Gaussian
   classifier on raw image measurements, and the same classifier on calibrated size with per-source normalisation)
   and scored for accuracy and calibration (expected calibration error) per source. Everything is generated;
   the sizes and source effects are invented, not measured. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(6061); const gauss = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  // class: [size (invented units), elongation, base contrast, texture] means and spreads
  const CLASSES = {
    "Stalked ciliate": { m: [60, 1.6, 0.5, 0.7], s: [12, 0.25, 0.06, 0.08] },
    "Free-swimming ciliate": { m: [85, 1.9, 0.48, 0.62], s: [15, 0.3, 0.06, 0.08] },
    "Rotifer": { m: [240, 2.3, 0.55, 0.5], s: [45, 0.35, 0.06, 0.08] },
    "Filament": { m: [300, 8, 0.4, 0.22], s: [80, 2, 0.06, 0.06] },
    "Compact floc": { m: [380, 1.35, 0.7, 0.36], s: [90, 0.2, 0.06, 0.07] },
    "Pin floc": { m: [40, 1.25, 0.66, 0.3], s: [10, 0.15, 0.06, 0.07] },
  };
  const CN = Object.keys(CLASSES);
  // px per size unit at 100x, texture kept after blur, contrast added by stain or optics
  const SOURCES = [
    { id: "S1", plant: "Plant A", scope: "Microscope M1", mag: 100, stain: "none", px: 1.0, blur: 1.0, dc: 0, train: true },
    { id: "S2", plant: "Plant B", scope: "Microscope M1", mag: 400, stain: "none", px: 1.0, blur: 1.0, dc: 0, train: true },
    { id: "S3", plant: "Plant C", scope: "Microscope M2", mag: 100, stain: "none", px: 0.8, blur: 0.72, dc: -0.04, train: false },
    { id: "S4", plant: "Plant D", scope: "Microscope M3", mag: 400, stain: "crystal violet", px: 1.2, blur: 0.9, dc: 0.2, train: false },
  ];
  const PER = 10; const IMGS = [];
  SOURCES.forEach((S) => CN.forEach((c) => { for (let k = 0; k < PER; k++) {
    const p = CLASSES[c]; const size = Math.max(8, p.m[0] + gauss() * p.s[0]), el = Math.max(1, p.m[1] + gauss() * p.s[1]);
    const con = Math.min(1, Math.max(0.05, p.m[2] + S.dc + gauss() * p.s[2])), tex = Math.max(0.02, (p.m[3] + gauss() * p.s[3]) * S.blur);
    IMGS.push({ id: `${S.id}-${String(IMGS.filter((x) => x.src === S.id).length + 1).padStart(3, "0")}`, src: S.id, label: c, sizePx: size * S.mag / 100 * S.px * Math.exp(gauss() * 0.05), el, con, tex });
  } }));
  // fixed split: 7 of 10 per class in S1 and S2 for training, the other 3 for in-source testing; S3 and S4 never seen
  IMGS.forEach((x, i) => { const S = SOURCES.find((s) => s.id === x.src); x.split = S.train ? (i % PER < 7 ? "train" : "test (seen source)") : "test (new source)"; });
  const SRC = Object.fromEntries(SOURCES.map((s) => [s.id, s]));
  // ---- feature maps for the two releases ----
  const stats = (xs, f) => { const v = xs.map(f); const m = v.reduce((a, b) => a + b, 0) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1]; };
  const srcStats = {}; SOURCES.forEach((S) => { const xs = IMGS.filter((x) => x.src === S.id); srcStats[S.id] = { con: stats(xs, (x) => x.con), tex: stats(xs, (x) => x.tex) }; });
  const FEATS = {
    raw: (x) => [Math.log(x.sizePx), x.el, x.con, x.tex],
    // calibrated size (uses magnification and the microscope's own calibration) and contrast/texture standardised per source from unlabelled images
    norm: (x) => { const S = SRC[x.src], st = srcStats[x.src]; return [Math.log(x.sizePx / (S.mag / 100) / S.px), x.el, (x.con - st.con[0]) / st.con[1], (x.tex - st.tex[0]) / st.tex[1]]; },
  };
  function trainGNB(rows, f) {
    const model = {}; CN.forEach((c) => { const xs = rows.filter((x) => x.label === c).map(f); const d = xs[0].length;
      const mu = [...Array(d)].map((_, j) => xs.reduce((a, v) => a + v[j], 0) / xs.length);
      const sd = [...Array(d)].map((_, j) => Math.sqrt(xs.reduce((a, v) => a + (v[j] - mu[j]) ** 2, 0) / xs.length) + 1e-3); model[c] = { mu, sd }; });
    return (x) => { const v = f(x); const ll = CN.map((c) => v.reduce((a, vj, j) => a - Math.log(model[c].sd[j]) - 0.5 * ((vj - model[c].mu[j]) / model[c].sd[j]) ** 2, 0));
      const mx = Math.max(...ll), e = ll.map((l) => Math.exp(l - mx)), z = e.reduce((a, b) => a + b, 0); const k = e.indexOf(Math.max(...e)); return { pred: CN[k], conf: +(e[k] / z).toFixed(4) }; };
  }
  const TRAIN = IMGS.filter((x) => x.split === "train"), TEST = IMGS.filter((x) => x.split !== "train");
  const predsOf = (clf) => TEST.map((x) => ({ id: x.id, ...clf(x) }));
  const RELEASES = { "Model r1 (raw measurements)": predsOf(trainGNB(TRAIN, FEATS.raw)), "Model r2 (calibrated size, per-source normalisation)": predsOf(trainGNB(TRAIN, FEATS.norm)) };
  // the same r1 recipe evaluated on a random split that mixes all four sources, to show how much a mixed split flatters it
  const RANDOM = (() => { const q = rng(77); const idx = IMGS.map((x) => [q(), x]).sort((a, b) => a[0] - b[0]).map((p) => p[1]); const tr = idx.slice(0, 168), te = idx.slice(168); const clf = trainGNB(tr, FEATS.raw); return te.filter((x) => clf(x).pred === x.label).length / te.length; })();
  // ---- metrics ----
  const BINS = 5;
  function evaluate(preds) {
    const by = Object.fromEntries(preds.map((p) => [p.id, p])); const rows = TEST.map((x) => ({ x, p: by[x.id] })).filter((r) => r.p);
    const grp = (rs) => { const n = rs.length; if (!n) return null; const acc = rs.filter((r) => r.p.pred === r.x.label).length / n, conf = rs.reduce((a, r) => a + +r.p.conf, 0) / n;
      const bins = [...Array(BINS)].map(() => ({ n: 0, ok: 0, c: 0 })); rs.forEach((r) => { const b = Math.min(BINS - 1, Math.floor(+r.p.conf * BINS)); bins[b].n++; bins[b].c += +r.p.conf; if (r.p.pred === r.x.label) bins[b].ok++; });
      const ece = bins.reduce((a, b) => a + (b.n ? b.n / n * Math.abs(b.ok / b.n - b.c / b.n) : 0), 0); return { n, acc, conf, ece, bins }; };
    const per = SOURCES.map((S) => ({ S, ...grp(rows.filter((r) => r.x.src === S.id)) }));
    const newRows = rows.filter((r) => !SRC[r.x.src].train);
    const M = CN.map(() => CN.map(() => 0)); newRows.forEach((r) => { const j = CN.indexOf(r.p.pred); if (j >= 0) M[CN.indexOf(r.x.label)][j]++; });
    return { per, seen: grp(rows.filter((r) => SRC[r.x.src].train)), unseen: grp(newRows), M, missing: TEST.length - rows.length };
  }
  const pct = (v) => (v * 100).toFixed(0) + "%";
  // ---- drawing ----
  function sketch(x) {
    const S = SRC[x.src], bg = S.stain === "none" ? "#eef2ee" : "#efe9f4", g = Math.round(235 - 200 * x.con), col = S.stain === "none" ? `rgb(${g},${g},${g - 8})` : `rgb(${g},${g - 30},${g + 10})`;
    const R = Math.min(30, 3 + 4.2 * Math.log(1 + x.sizePx / 12)), ry = Math.max(1.5, R / x.el), dots = Math.round(x.tex * 14); const q = rng(x.id.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
    let s = `<svg viewBox="0 0 72 72" width="72" height="72" role="img" aria-label="${esc(x.label)} sketch"><rect width="72" height="72" fill="${bg}"/>`;
    if (x.label === "Filament") s += `<path d="M${36 - R},${40 - 6} Q36,${24 + q() * 20} ${36 + R},${34 + q() * 8}" stroke="${col}" stroke-width="${Math.max(1.4, ry / 2)}" fill="none"/>`;
    else { if (x.label === "Stalked ciliate") s += `<line x1="36" y1="${36 + ry}" x2="${30 + q() * 12}" y2="70" stroke="${col}" stroke-width="1"/>`;
      s += `<ellipse cx="36" cy="36" rx="${R.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${col}" opacity="${x.label.includes("floc") ? 0.75 : 0.55}" transform="rotate(${Math.round(q() * 180)} 36 36)"/>`; }
    for (let i = 0; i < dots; i++) s += `<circle cx="${(36 + (q() - 0.5) * R * 1.4).toFixed(1)}" cy="${(36 + (q() - 0.5) * ry * 1.4).toFixed(1)}" r="0.9" fill="#1d2420" opacity="0.5"/>`;
    return s + "</svg>";
  }
  function bars(evs) {
    const names = Object.keys(evs), W = 640, H = 200, L = 40, B = 34, cols = ["#8b93a7", "#2f5bea"], gw = (W - L - 10) / SOURCES.length;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Accuracy by source">`;
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => { const y = 10 + (1 - v) * (H - B - 10); s += `<line x1="${L}" x2="${W - 10}" y1="${y}" y2="${y}" stroke="#ecebe5"/><text x="${L - 6}" y="${y + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v * 100}%</text>`; });
    SOURCES.forEach((S, i) => { names.forEach((n, k) => { const e = evs[n].per[i]; if (!e.n) return; const h = e.acc * (H - B - 10), x = L + i * gw + 14 + k * (gw - 28) / names.length;
      s += `<rect x="${x}" y="${10 + (H - B - 10) - h}" width="${(gw - 28) / names.length - 4}" height="${h}" fill="${cols[k % 2]}"/><text x="${x + ((gw - 28) / names.length - 4) / 2}" y="${6 + (H - B - 10) - h}" font-size="10.5" text-anchor="middle" fill="#17181c">${pct(e.acc)}</text>`; });
      s += `<text x="${L + i * gw + gw / 2}" y="${H - 18}" font-size="11" text-anchor="middle" fill="#5d6170">${S.id} ${S.mag}x${S.stain === "none" ? "" : " stained"}</text><text x="${L + i * gw + gw / 2}" y="${H - 5}" font-size="10.5" text-anchor="middle" fill="${S.train ? "#5d6170" : "#b3261e"}">${S.train ? "seen in training" : "new source"}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n, k) => `<span><span style="display:inline-block;width:12px;height:10px;background:${cols[k % 2]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  function reliability(g) {
    const W = 260, H = 220, L = 34, B = 28, P = (v) => L + v * (W - L - 8), Q = (v) => 8 + (1 - v) * (H - B - 8);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:300px" role="img" aria-label="Reliability diagram"><line x1="${P(0)}" y1="${Q(0)}" x2="${P(1)}" y2="${Q(1)}" stroke="#c9c7bf" stroke-dasharray="4 3"/>`;
    [0, 0.5, 1].forEach((v) => (s += `<text x="${P(v)}" y="${H - 12}" font-size="10.5" text-anchor="middle" fill="#5d6170">${v}</text><text x="${L - 5}" y="${Q(v) + 4}" font-size="10.5" text-anchor="end" fill="#5d6170">${v}</text>`));
    g.bins.forEach((b, i) => { if (!b.n) return; const a = b.ok / b.n, w = (W - L - 8) / BINS; s += `<rect x="${P(i / BINS) + 2}" y="${Q(a)}" width="${w - 4}" height="${Q(0) - Q(a)}" fill="#2f5bea" opacity="0.75"/><circle cx="${P(b.c / b.n)}" cy="${Q(b.c / b.n)}" r="3" fill="#b3261e"/><text x="${P(i / BINS) + w / 2}" y="${Q(a) - 3}" font-size="9.5" text-anchor="middle" fill="#5d6170">n=${b.n}</text>`; });
    return s + `<text x="${(L + W) / 2}" y="${H}" font-size="10.5" text-anchor="middle" fill="#5d6170">confidence</text></svg><div class="note">Bars: accuracy in each confidence bin. Red dots: mean confidence. Bars below the diagonal mean overconfidence.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ny-sources").innerHTML = `<div class="tablewrap"><table><tr><th>Source</th><th>Plant</th><th>Microscope</th><th>Magnification</th><th>Stain</th><th>Images</th><th>Split</th></tr>${SOURCES.map((S) => `<tr><td class="mono">${S.id}</td><td>${S.plant}</td><td>${S.scope}</td><td>${S.mag}x</td><td>${S.stain}</td><td class="mono">${IMGS.filter((x) => x.src === S.id).length}</td><td>${S.train ? "42 train · 18 test" : '<span class="pill warn">all 60 held out</span>'}</td></tr>`).join("")}</table></div>`;
    document.getElementById("ny-gallery").innerHTML = `<div class="tablewrap"><table><tr><th></th>${CN.map((c) => `<th style="font-size:11px">${c}</th>`).join("")}</tr>${SOURCES.map((S) => `<tr><td class="mono small">${S.id}<br><span class="note">${S.mag}x${S.stain === "none" ? "" : ", stained"}</span></td>${CN.map((c) => `<td>${sketch(IMGS.find((x) => x.src === S.id && x.label === c))}</td>`).join("")}</tr>`).join("")}</table></div>`;
    const evs = Object.fromEntries(Object.entries(RELEASES).map(([n, p]) => [n, evaluate(p)]));
    document.getElementById("ny-bars").innerHTML = bars(evs);
    const tabs = document.getElementById("ny-tabs"), ta = document.getElementById("ny-ta"), out = document.getElementById("ny-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = "[\n" + RELEASES[cur].map((p) => JSON.stringify(p)).join(",\n") + "\n]"; draw(); run(); })); };
    const run = () => {
      let p; try { p = JSON.parse(ta.value); if (!Array.isArray(p)) throw new Error("expected a JSON array of {id, pred, conf}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const e = evaluate(p);
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Accuracy, sources seen in training</div><div class="stat">${e.seen ? pct(e.seen.acc) : "n/a"}</div><div class="note">${e.seen ? `${e.seen.n} held-out images from S1 and S2 · ECE ${e.seen.ece.toFixed(3)}` : ""}</div></div>
        <div class="card"><div class="label">Accuracy, new sources</div><div class="stat" style="color:${e.unseen && e.seen && e.unseen.acc < e.seen.acc - 0.1 ? "var(--bad)" : "inherit"}">${e.unseen ? pct(e.unseen.acc) : "n/a"}</div><div class="note">${e.unseen ? `${e.unseen.n} images from S3 and S4 · mean confidence ${pct(e.unseen.conf)} · ECE ${e.unseen.ece.toFixed(3)}` : ""}</div></div>
        <div class="card"><div class="label">What a mixed random split would have said</div><div class="stat">${pct(RANDOM)}</div><div class="note">Model r1's recipe trained and tested on a random 70/30 split that mixes all four sources.</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Source</th><th>Images scored</th><th>Accuracy</th><th>Mean confidence</th><th>ECE (${BINS} bins)</th></tr>${e.per.map((g) => `<tr><td><b>${g.S.id}</b> <span class="note">${g.S.plant} · ${g.S.scope} · ${g.S.mag}x · ${g.S.stain}</span></td><td class="mono">${g.n || 0}</td><td class="mono">${g.n ? pct(g.acc) : ""}</td><td class="mono">${g.n ? pct(g.conf) : ""}</td><td class="mono" style="${g.n && g.ece > 0.1 ? "color:var(--bad)" : ""}">${g.n ? g.ece.toFixed(3) : ""}</td></tr>`).join("")}</table></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Reliability on new sources</div>${e.unseen ? reliability(e.unseen) : ""}</div>
        <div class="card"><div class="label">New sources: true class (rows) vs predicted (columns)</div><div class="tablewrap" style="border:0"><table style="font-size:12px"><tr><th></th>${CN.map((c, j) => `<th title="${c}">${j + 1}</th>`).join("")}</tr>${CN.map((c, i) => `<tr><th style="font-size:11px">${i + 1} ${c}</th>${e.M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div></div></div>
        ${e.missing ? `<p class="note">${e.missing} test images have no prediction in this JSON and are left out.</p>` : ""}`;
    };
    ta.value = "[\n" + RELEASES[cur].map((p) => JSON.stringify(p)).join(",\n") + "\n]"; draw(); run(); document.getElementById("ny-go").onclick = run;
  });
})();
