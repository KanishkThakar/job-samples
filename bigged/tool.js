/* Ad score backtest (demo). A synthetic year of paid social ads from twelve invented brands: each concept (angle) is
   launched as several versions that differ in format, hook, creator style, aspect ratio and offer. A score model
   (ridge regression plus learned vertical, brand, concept, concept-by-hook and concept-by-format adjustments) is
   retrained under four protocols, picks the top 2 or 3 versions of every test concept, and is compared with random
   picks and a simple baseline on the results those versions actually got. All protocols are scored on the same test
   concepts, so the gap between them is the flattery a leaky split adds. Every ad, brand and result is synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WIN = 2.5; // a "winner" returns ROAS of at least 2.5 (synthetic threshold)

  // ---------- Synthetic world ----------
  const VERT = { beauty: 0.85, supplements: 0.95, apparel: 0.7, home: 0.6, pets: 0.9, food: 0.55 }; // base log ROAS by vertical
  const BANDS = ["under $3M/yr", "$3M to $15M/yr", "over $15M/yr"], NOISE = [0.3, 0.22, 0.15]; // smaller accounts, noisier results
  const BRAND_NAMES = ["Lumora Skin", "Velvane Beauty", "Corevita Labs", "Nordleaf Nutrition", "Hallow & Hem", "Tidewear", "Brimfold Home", "Oakmere Living", "Pawberry", "Fetchly Goods", "Crumbwell Snacks", "Saltmarsh Pantry"];
  const FMT = ["static", "video", "carousel"], HOOK = ["problem", "testimonial", "demo", "founder"], ASPECT = ["1:1", "9:16", "4:5"];
  // True effects (log ROAS) relative to static, problem hook, no UGC, 1:1, no offer. Three of them drift over the year.
  const truth = (m) => { const t = m / 11; return { video: 0.15, carousel: -0.05, testimonial: 0.2, demo: 0.12, founder: -0.08, ugc: 0.12 - 0.14 * t, a916: 0.02 + 0.2 * t, a45: 0.08, offer: 0.18 - 0.16 * t }; };
  const KEYS = ["video", "carousel", "testimonial", "demo", "founder", "ugc", "a916", "a45", "offer"];
  const xOf = (a) => [a.fmt === "video", a.fmt === "carousel", a.hook === "testimonial", a.hook === "demo", a.hook === "founder", a.ugc, a.aspect === "9:16", a.aspect === "4:5", a.offer].map(Number);

  function build() {
    const r = rng(20261218), brands = [], concepts = [], ads = [];
    BRAND_NAMES.forEach((name, i) => { const vertical = Object.keys(VERT)[Math.floor(i / 2)]; brands.push({ id: i, name, vertical, band: i % 3, level: VERT[vertical] + 0.15 * gauss(r) }); });
    for (const b of brands) for (let m = 0; m < 12; m++) for (let k = 0; k < 3; k++) {
      const c = { id: concepts.length, brand: b.id, start: m, eff: 0.25 * gauss(r), hookEff: HOOK.map(() => 0.3 * gauss(r)), fmtEff: FMT.map(() => 0.25 * gauss(r)), ads: [] }; concepts.push(c);
      const n = 6 + Math.floor(r() * 5);
      for (let v = 0; v < n; v++) {
        const u = r(), month = Math.min(11, m + (u < 0.6 ? 0 : u < 0.9 ? 1 : 2));
        const a = { id: ads.length, concept: c.id, brand: b.id, month, v: v + 1, fmt: FMT[Math.floor(r() * 3)], hook: HOOK[Math.floor(r() * 4)], ugc: r() < 0.5, aspect: ASPECT[Math.floor(r() * 3)], offer: r() < 0.4 };
        const w = truth(month), x = xOf(a);
        a.logRoas = b.level + c.eff + c.hookEff[HOOK.indexOf(a.hook)] + c.fmtEff[FMT.indexOf(a.fmt)] + KEYS.reduce((s, k, j) => s + w[k] * x[j], 0) + NOISE[b.band] * gauss(r);
        a.roas = Math.exp(a.logRoas); a.win = a.roas >= WIN;
        ads.push(a); c.ads.push(a);
      }
      c.end = Math.max(...c.ads.map((a) => a.month));
    }
    return { brands, concepts, ads };
  }
  const W = build();
  const HOLD = [1, 3, 5, 7, 9, 11]; // brands held out for evaluation: one per vertical, two per spend band

  // ---------- Splits ----------
  // Every protocol is scored on the same evaluation set: concepts launched from the cutoff month on by the held-out
  // brands. The protocols differ only in what the model may train on.
  function split(kind, cut) {
    const r = rng(77), tr = []; let dropped = 0;
    const te = W.concepts.filter((c) => HOLD.includes(c.brand) && c.start >= cut).flatMap((c) => c.ads);
    if (kind === "random") { const folds = [[], [], [], [], []]; W.ads.forEach((a) => folds[Math.floor(r() * 5)].push(a)); return { folds, tr: W.ads.filter((a) => !te.includes(a)), te, dropped }; }
    for (const c of W.concepts) {
      const held = HOLD.includes(c.brand), before = c.end < cut;
      if (kind === "brand") { if (!held) tr.push(...c.ads); continue; }
      if (kind === "date" || kind === "both") { if (!before) { if (c.start < cut && (kind === "date" || !held)) dropped++; continue; } if (kind === "date" || !held) tr.push(...c.ads); }
    }
    return { tr, te, dropped };
  }

  // ---------- Score model: ridge on creative features + shrunk brand, concept and concept-by-hook adjustments ----------
  function ridge(rows, y, lam) {
    const p = rows[0].length + 1, A = [...Array(p)].map(() => Array(p).fill(0)), b = Array(p).fill(0);
    rows.forEach((x0, i) => { const x = [1, ...x0]; for (let j = 0; j < p; j++) { b[j] += x[j] * y[i]; for (let k = 0; k < p; k++) A[j][k] += x[j] * x[k]; } });
    for (let j = 1; j < p; j++) A[j][j] += lam;
    for (let i = 0; i < p; i++) { let mx = i; for (let k = i + 1; k < p; k++) if (Math.abs(A[k][i]) > Math.abs(A[mx][i])) mx = k; [A[i], A[mx]] = [A[mx], A[i]]; [b[i], b[mx]] = [b[mx], b[i]];
      for (let k = i + 1; k < p; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < p; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; } }
    const w = Array(p).fill(0); for (let i = p - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < p; j++) s -= A[i][j] * w[j]; w[i] = s / A[i][i]; }
    return w;
  }
  const lin = (w, a) => xOf(a).reduce((s, v, j) => s + w[j + 1] * v, w[0]);
  function train(tr) {
    const w = ridge(tr.map(xOf), tr.map((a) => a.logRoas), 5);
    const shrunk = (groups, k) => { const o = {}; for (const [g, v] of Object.entries(groups)) o[g] = v.s / (v.n + k); return o; };
    const acc = (key, res) => { const g = {}; tr.forEach((a) => { const kk = key(a); g[kk] = g[kk] || { s: 0, n: 0 }; g[kk].s += res(a); g[kk].n++; }); return g; };
    const vert = (a) => W.brands[a.brand].vertical;
    const vertAdj = shrunk(acc(vert, (a) => a.logRoas - lin(w, a)), 20);
    const l1 = (a) => lin(w, a) + (vertAdj[vert(a)] || 0);
    const brandAdj = shrunk(acc((a) => a.brand, (a) => a.logRoas - l1(a)), 10);
    const l2 = (a) => l1(a) + (brandAdj[a.brand] || 0);
    const conAdj = shrunk(acc((a) => a.concept, (a) => a.logRoas - l2(a)), 3);
    const l3 = (a) => l2(a) + (conAdj[a.concept] || 0);
    const hookAdj = shrunk(acc((a) => a.concept + "|" + a.hook, (a) => a.logRoas - l3(a)), 1);
    const l4 = (a) => l3(a) + (hookAdj[a.concept + "|" + a.hook] || 0);
    const fmtAdj = shrunk(acc((a) => a.concept + "|" + a.fmt, (a) => a.logRoas - l4(a)), 1);
    const predict = (a) => l4(a) + (fmtAdj[a.concept + "|" + a.fmt] || 0);
    // Uncertainty depends on what the model has seen: residual spread at the level of knowledge it has for this ad.
    const sd = (f) => Math.sqrt(tr.reduce((s, a) => s + (a.logRoas - f(a)) ** 2, 0) / tr.length);
    const sig = { seen: sd(predict), newConcept: sd(l2), newBrand: sd(l1) };
    const sigma = (a) => (brandAdj[a.brand] === undefined ? sig.newBrand : conAdj[a.concept] === undefined ? sig.newConcept : sig.seen);
    const base = {}; tr.forEach((a) => { base[a.fmt] = base[a.fmt] || { s: 0, n: 0 }; base[a.fmt].s += a.logRoas; base[a.fmt].n++; });
    const baseline = (a) => { const g = base[a.fmt]; return g ? g.s / g.n : 0; };
    return { w, predict, sigma, sig, baseline };
  }
  const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
  const pWin = (pred, sigma) => 0.5 * (1 + erf((pred - Math.log(WIN)) / (sigma * Math.SQRT2)));

  // ---------- Backtest ----------
  const mean = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length;
  function backtest(kind, cut, k) {
    const sp = split(kind, cut), { tr, te, dropped } = sp, P = new Map();
    // Each test ad gets its score from a model that never saw it. In the random split that is 5-fold cross-fitting by ad.
    const fit = (trn, tst) => { const m = train(trn); tst.forEach((a) => P.set(a, { s: m.predict(a), b: m.baseline(a), sd: m.sigma(a) })); return m; };
    const M = sp.folds ? sp.folds.map((f, i) => fit(sp.folds.filter((_, j) => j !== i).flat(), f.filter((a) => te.includes(a))))[0] : fit(tr, te);
    M.score = (a) => P.get(a).s;
    const byC = {}; te.forEach((a) => (byC[a.concept] = byC[a.concept] || []).push(a));
    const events = Object.entries(byC).filter(([, xs]) => xs.length >= k + 2).map(([cid, xs]) => {
      const avg = mean(xs.map((a) => a.roas)), top = xs.slice().sort((a, b) => b.roas - a.roas).slice(0, k);
      const pick = (f) => xs.slice().sort((a, b) => f(b) - f(a) || a.v - b.v).slice(0, k);
      const pm = pick((a) => P.get(a).s), pb = pick((a) => P.get(a).b);
      const lift = (ps) => mean(ps.map((a) => a.roas)) / avg - 1, hits = (ps) => ps.filter((a) => top.includes(a)).length / k;
      return { cid: +cid, xs, avg, pm, pb, model: lift(pm), base: lift(pb), hm: hits(pm), hb: hits(pb), hr: k / xs.length };
    });
    const r = rng(4242), boot = (f) => { const vs = []; for (let i = 0; i < 400; i++) { let s = 0; for (let j = 0; j < events.length; j++) s += f(events[Math.floor(r() * events.length)]); vs.push(s / events.length); } vs.sort((a, b) => a - b); return [vs[10], vs[389]]; };
    const cal = te.map((a) => ({ a, p: pWin(P.get(a).s, P.get(a).sd) }));
    return { kind, tr, te, dropped, M, events, k, lift: { model: mean(events.map((e) => e.model)), base: mean(events.map((e) => e.base)) }, ci: { model: boot((e) => e.model), base: boot((e) => e.base) },
      hit: { model: mean(events.map((e) => e.hm)), base: mean(events.map((e) => e.hb)), rand: mean(events.map((e) => e.hr)) }, beat: events.filter((e) => e.model > 0).length, cal };
  }

  // ---------- UI ----------
  const SPLITS = [["random", "Random 5-fold by ad"], ["date", "By launch date, concepts kept whole"], ["brand", "By brand (new accounts)"], ["both", "By date and brand"]];
  const $ = (id) => document.getElementById(id);
  const pc = (v, d = 1) => (v >= 0 ? "+" : "") + (100 * v).toFixed(d) + "%";
  let state = { kind: "both", cut: 8, k: 3 };
  function chart(all) {
    const w = 640, h = 230, L = 50, B = 40, max = Math.max(0.05, ...all.flatMap((b) => [b.lift.model, b.lift.base, b.ci.model[1]])), min = Math.min(0, ...all.flatMap((b) => [b.lift.base, b.ci.model[0]]));
    const y = (v) => 14 + (h - B - 14) * (max - v) / (max - min), gw = (w - L - 10) / all.length;
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Lift over random picks by split"><line x1="${L}" x2="${w - 6}" y1="${y(0)}" y2="${y(0)}" stroke="#999"/>`;
    for (let t = Math.ceil(min * 20) / 20; t <= max + 1e-9; t += 0.05) s += `<text x="${L - 6}" y="${y(t) + 4}" font-size="11" text-anchor="end" fill="#777">${Math.round(t * 100)}%</text><line x1="${L}" x2="${w - 6}" y1="${y(t)}" y2="${y(t)}" stroke="#eee"/>`;
    all.forEach((b, i) => { const x0 = L + i * gw + gw * 0.18, bw = gw * 0.3, on = b.kind === state.kind;
      [[b.lift.model, "var(--accent)", 0, b.ci.model], [b.lift.base, "#9aa3b5", 1, b.ci.base]].forEach(([v, col, j, ci]) => { const x = x0 + j * bw; s += `<rect x="${x}" y="${Math.min(y(v), y(0))}" width="${bw - 4}" height="${Math.abs(y(v) - y(0))}" fill="${col}" opacity="${on ? 1 : 0.55}"/><line x1="${x + (bw - 4) / 2}" x2="${x + (bw - 4) / 2}" y1="${y(ci[0])}" y2="${y(ci[1])}" stroke="#333"/><text x="${x + (bw - 4) / 2}" y="${Math.min(y(v), y(ci[1])) - 4}" font-size="10.5" text-anchor="middle">${pc(v, 0)}</text>`; });
      s += `<text x="${L + i * gw + gw / 2}" y="${h - 22}" font-size="11" text-anchor="middle" font-weight="${on ? 700 : 400}">${esc(SPLITS[i][1].split(" (")[0].replace(", concepts kept whole", ""))}</text>`; });
    return s + `<text x="${L}" y="${h - 4}" font-size="11" fill="#555">■ score model  <tspan fill="#9aa3b5">■ baseline (format average)</tspan>  · lines: 95% interval over concepts · 0% = random pick</text></svg>`;
  }
  function calTable(bt) {
    const seg = (name, key, order) => { const g = {}; bt.cal.forEach((c) => { const kk = key(c.a); g[kk] = g[kk] || { n: 0, p: 0, w: 0 }; g[kk].n++; g[kk].p += c.p; g[kk].w += c.a.win; }); return Object.entries(g).map(([kk, v]) => ({ name, kk, ...v })).sort((a, b) => order.indexOf(a.kk) - order.indexOf(b.kk)); };
    const rows = seg("Spend band", (a) => BANDS[W.brands[a.brand].band], BANDS).concat(seg("Vertical", (a) => W.brands[a.brand].vertical, Object.keys(VERT)));
    return `<table><tr><th>Segment</th><th>Test ads</th><th>Mean predicted chance of a winner</th><th>Actual winner rate</th><th>Gap</th></tr>${rows.map((r) => { const gap = (r.p - r.w) / r.n; return `<tr><td class="small">${r.name}: <b>${esc(r.kk)}</b></td><td class="mono">${r.n}</td><td class="mono">${(100 * r.p / r.n).toFixed(1)}%</td><td class="mono">${(100 * r.w / r.n).toFixed(1)}%</td><td><span class="pill ${Math.abs(gap) > 0.08 ? "bad" : Math.abs(gap) > 0.04 ? "warn" : "good"}">${(gap >= 0 ? "+" : "") + (100 * gap).toFixed(1)} pts</span></td></tr>`; }).join("")}</table>`;
  }
  function reliability(bt) {
    const bins = [...Array(10)].map(() => ({ n: 0, p: 0, w: 0 })); bt.cal.forEach((c) => { const b = bins[Math.min(9, Math.floor(c.p * 10))]; b.n++; b.p += c.p; b.w += c.a.win; });
    const S = 220, P = 30, sc = (v) => P + v * (S - P - 8);
    let s = `<svg viewBox="0 0 ${S} ${S}" width="100%" style="max-width:300px" role="img" aria-label="Reliability diagram"><rect x="${P}" y="8" width="${S - P - 8}" height="${S - P - 8}" fill="none" stroke="#ccc"/><line x1="${sc(0)}" y1="${S - P}" x2="${sc(1)}" y2="${8}" stroke="#bbb" stroke-dasharray="4 3"/>`;
    bins.forEach((b) => { if (b.n < 5) return; const px = sc(b.p / b.n), py = S - P - (b.w / b.n) * (S - P - 8); s += `<circle cx="${px}" cy="${py}" r="${Math.min(9, 2.5 + Math.sqrt(b.n) / 3)}" fill="var(--accent)" opacity="0.8"><title>${b.n} ads: predicted ${(100 * b.p / b.n).toFixed(0)}%, actual ${(100 * b.w / b.n).toFixed(0)}%</title></circle>`; });
    return s + `<text x="${(S + P) / 2}" y="${S - 6}" font-size="10" text-anchor="middle">predicted chance of a winner</text><text x="10" y="${S / 2}" font-size="10" text-anchor="middle" transform="rotate(-90 10 ${S / 2})">actual winner rate</text></svg>`;
  }
  const desc = (a) => `${a.fmt} · ${a.hook} hook · ${a.ugc ? "UGC" : "studio"} · ${a.aspect}${a.offer ? " · offer shown" : ""}`;
  function render() {
    const all = SPLITS.map(([k]) => backtest(k, state.cut, state.k)), bt = all.find((b) => b.kind === state.kind);
    $("bg-chart").innerHTML = chart(all);
    $("bg-cut-v").textContent = MONTHS[state.cut];
    $("bg-stats").innerHTML = `<div class="card"><div class="label">Top ${bt.k} picks vs random</div><div class="stat">${pc(bt.lift.model)}</div><div class="note">ROAS of the model's picks over the concept average; 95% interval ${pc(bt.ci.model[0])} to ${pc(bt.ci.model[1])}. Baseline: ${pc(bt.lift.base)}.</div></div>
      <div class="card"><div class="label">Picks that were really top ${bt.k}</div><div class="stat">${(100 * bt.hit.model).toFixed(0)}%</div><div class="note">Baseline ${(100 * bt.hit.base).toFixed(0)}%, random ${(100 * bt.hit.rand).toFixed(0)}%. The model beat random in ${bt.beat} of ${bt.events.length} concepts.</div></div>
      <div class="card"><div class="label">What the model trained on</div><div class="stat">${bt.kind === "random" ? "5 × 80%" : bt.tr.length + " ads"}</div><div class="note">${bt.kind === "random" ? `Five models, each trained on 80% of all ${W.ads.length} ads, so sibling versions of every test concept and later months are in training.` : `${bt.dropped ? `${bt.dropped} concepts left out because their versions straddle ${MONTHS[state.cut]}. ` : ""}No version of a test concept is in training.`} Test: ${bt.te.length} ads in ${bt.events.length} concepts.</div></div>`;
    $("bg-cal").innerHTML = calTable(bt); $("bg-rel").innerHTML = reliability(bt);
    const sel = $("bg-con"); const keep = sel.value; sel.innerHTML = bt.events.slice(0, 60).map((e) => { const c = W.concepts[e.cid]; return `<option value="${e.cid}">${esc(W.brands[c.brand].name)} · concept ${c.id} · launched ${MONTHS[c.start]} · ${e.xs.length} versions</option>`; }).join("");
    if ([...bt.events.slice(0, 60)].some((e) => String(e.cid) === keep)) sel.value = keep;
    showConcept(bt);
  }
  let lastBt = null;
  function showConcept(bt) {
    bt = bt || lastBt; lastBt = bt; const e = bt.events.find((x) => String(x.cid) === $("bg-con").value) || bt.events[0]; if (!e) return;
    const rows = e.xs.slice().sort((a, b) => bt.M.score(b) - bt.M.score(a));
    $("bg-concept").innerHTML = `<table><tr><th>Version</th><th>Creative</th><th>Launch</th><th>Model score (pred. ROAS)</th><th>Actual ROAS</th><th>Picked by</th></tr>${rows.map((a) => `<tr><td class="mono">v${a.v}</td><td class="small">${esc(desc(a))}</td><td class="small">${MONTHS[a.month]}</td><td class="mono">${Math.exp(bt.M.score(a)).toFixed(2)}</td><td class="mono"${a.win ? ' style="font-weight:700"' : ""}>${a.roas.toFixed(2)}</td><td>${e.pm.includes(a) ? '<span class="pill info">model</span> ' : ""}${e.pb.includes(a) ? '<span class="pill warn">baseline</span>' : ""}</td></tr>`).join("")}</table><div class="note small" style="padding:8px 12px">Concept average ROAS ${e.avg.toFixed(2)}. Model picks ${pc(e.model)}, baseline picks ${pc(e.base)} against it.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("bg-split").innerHTML = SPLITS.map(([k, t]) => `<option value="${k}"${k === state.kind ? " selected" : ""}>${t}</option>`).join("");
    $("bg-split").oninput = (e) => { state.kind = e.target.value; render(); };
    $("bg-k").oninput = (e) => { state.k = +e.target.value; render(); };
    $("bg-cut").oninput = (e) => { state.cut = +e.target.value; render(); };
    $("bg-con").oninput = () => showConcept();
    render();
  });
})();
