/* Fault classification benchmark (demo). Synthetic disturbance recordings from eight substations over two years:
   external events (switching, weather) and the precursor events that come before a cable, transformer or breaker
   failure. Each substation's sensors read slightly differently and each failing asset has its own signature, so a
   random split leaks. The benchmark scores models on a random split, on held-out substations and on a later period,
   with precision, recall and warning lead time per asset type. All recordings are generated here; none are real.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 720, CUT = 480, PRE = 60, WARN = 90, SITES = 10, HELD = ["S08", "S09", "S10"];
  const TYPES = ["cable", "transformer", "breaker"], CLASSES = ["external", ...TYPES];
  const FEATS = ["sag depth (pu)", "duration (ms)", "THD (%)", "zero-sequence ratio", "events on asset, last 7 days"];
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---- synthetic recordings ----
  function generate(seed) {
    const r = rng(seed), recs = [], assets = [];
    for (let si = 0; si < SITES; si++) {
      const site = "S" + String(si + 1).padStart(2, "0");
      const cal = { sag: 0.6 + 0.9 * r(), thd: 0.6 + 1.0 * r(), zs: -0.2 + 0.4 * r() };   // sensor calibration per site
      const ext = { sag: 0.15 + 0.3 * r(), dur: Math.log(25 + 90 * r()), thd: 2 + 3 * r(), zs: 0.08 + 0.3 * r() }; // local weather and switching style
      const kinds = [...Array(4)].map(() => "cable").concat([...Array(3)].map(() => "transformer"), [...Array(4)].map(() => "breaker"));
      kinds.forEach((type, ai) => {
        const a = { id: `${site}-${type[0].toUpperCase()}${ai + 1}`, site, type, fail: r() < 0.45 ? Math.floor(150 + (DAYS - 160) * r()) : null,
          fp: { sag: 0.08 * gauss(r), dur: 0.25 * gauss(r), thd: 1.2 * gauss(r), zs: 0.07 * gauss(r) } };   // this asset's own signature
        assets.push(a);
        for (let d = Math.floor(25 * r()); d < DAYS; d += 8 + Math.floor(44 * r())) {
          if (a.fail !== null && d >= a.fail) break;
          recs.push({ asset: a, day: d, cls: "external", raw: { sag: Math.max(0.02, ext.sag + 0.15 * gauss(r)), dur: Math.exp(ext.dur + 0.55 * gauss(r)), thd: Math.max(0.5, ext.thd + 1.2 * gauss(r)), zs: Math.max(0, ext.zs + 0.12 * gauss(r)) } });
        }
        if (a.fail !== null) {
          for (let d = a.fail - PRE; d < a.fail; ) {
            const sev = 1 - (a.fail - d) / PRE, w = 0.25 + 0.75 * sev, fp = a.fp;
            const sig = type === "cable" ? { sag: 0.25 + fp.sag, dur: 8 * Math.exp(fp.dur), thd: 3 + fp.thd, zs: 0.6 + fp.zs }
              : type === "transformer" ? { sag: 0.15 + fp.sag, dur: 160 * Math.exp(fp.dur), thd: 9 + fp.thd, zs: 0.1 + fp.zs }
                : { sag: 0.6 + fp.sag, dur: 260 * Math.exp(fp.dur), thd: 3.5 + fp.thd, zs: 0.35 + fp.zs };
            const e = { sag: ext.sag + 0.15 * gauss(r), dur: Math.exp(ext.dur + 0.55 * gauss(r)), thd: ext.thd + 1.2 * gauss(r), zs: ext.zs + 0.12 * gauss(r) };
            recs.push({ asset: a, day: d, cls: type, raw: { sag: Math.max(0.02, lerp(e.sag, sig.sag, w) + 0.04 * gauss(r)), dur: Math.max(2, Math.exp(lerp(Math.log(e.dur), Math.log(sig.dur), w) + 0.15 * gauss(r))), thd: Math.max(0.5, lerp(e.thd, sig.thd, w) + 0.5 * gauss(r)), zs: Math.max(0, lerp(e.zs, sig.zs, w) + 0.04 * gauss(r)) } });
            d += Math.max(1, Math.round((14 - 12 * sev) * (0.5 + r())));
          }
        }
        assets[assets.length - 1].cal = cal;
      });
    }
    recs.sort((x, y) => x.day - y.day);
    for (const x of recs) {
      const c = x.asset.cal;
      x.site = x.asset.site;
      x.f = [x.raw.sag * c.sag, x.raw.dur, x.raw.thd * c.thd, Math.max(0, x.raw.zs + c.zs), recs.filter((y) => y.asset === x.asset && y.day < x.day && y.day >= x.day - 7).length];
    }
    return { recs, assets };
  }

  // ---- splits ----
  function splits(recs, seed) {
    const r = rng(seed), rand = recs.map(() => r() < 0.3);
    return {
      "Random 70/30": recs.map((x, i) => rand[i]),
      "Held-out substations": recs.map((x) => HELD.includes(x.site)),
      "Later period": recs.map((x) => x.day >= CUT),
    };
  }

  // ---- models ----
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const tf = (f) => [f[0], Math.log(f[1]), f[2], f[3], f[4]];
  function siteNorm(recs) {   // per-site median and MAD of every feature, from all recordings of that site (no labels)
    const by = {}; recs.forEach((x) => (by[x.site] = by[x.site] || []).push(tf(x.f)));
    const st = {}; for (const [s, rows] of Object.entries(by)) st[s] = [0, 1, 2, 3].map((j) => { const m = median(rows.map((v) => v[j])); return [m, median(rows.map((v) => Math.abs(v[j] - m))) * 1.4826 || 1]; });
    return (x) => { const v = tf(x.f); return v.map((u, j) => (j < 4 ? (u - st[x.site][j][0]) / st[x.site][j][1] : u / 2)); };
  }
  function knn(k, featOf) {
    return (train, test) => {
      const T = train.map(featOf), mu = T[0].map((_, j) => T.reduce((a, v) => a + v[j], 0) / T.length), sd = T[0].map((_, j) => Math.sqrt(T.reduce((a, v) => a + (v[j] - mu[j]) ** 2, 0) / T.length) || 1);
      const Z = T.map((v) => v.map((u, j) => (u - mu[j]) / sd[j]));
      return test.map((x) => {
        const q = featOf(x).map((u, j) => (u - mu[j]) / sd[j]), best = [];
        Z.forEach((v, i) => { let d = 0; for (let j = 0; j < v.length; j++) d += (v[j] - q[j]) ** 2; if (best.length < k || d < best[best.length - 1][0]) { best.push([d, train[i].cls]); best.sort((a, b) => a[0] - b[0]); if (best.length > k) best.pop(); } });
        const votes = {}; best.forEach(([, c]) => (votes[c] = (votes[c] || 0) + 1));
        return Object.keys(votes).sort((a, b) => votes[b] - votes[a] || CLASSES.indexOf(a) - CLASSES.indexOf(b))[0];
      });
    };
  }
  const rules = (train, test) => test.map((x) => { const [sag, dur, thd, zs] = x.f; return dur < 15 && zs > 0.45 ? "cable" : thd > 7.5 ? "transformer" : dur > 180 && sag > 0.4 ? "breaker" : "external"; });
  function models(recs) {
    const norm = siteNorm(recs);
    return {
      "Always external": (tr, te) => te.map(() => "external"),
      "Threshold rules": rules,
      "Release 1: k-NN, raw features": knn(5, (x) => tf(x.f)),
      "Release 2: k-NN, per-substation normalised": knn(5, norm),
    };
  }

  // ---- metrics ----
  function evaluate(recs, isTest, model) {
    const train = recs.filter((x, i) => !isTest[i]), test = recs.filter((x, i) => isTest[i]);
    const pred = model(train, test), per = {};
    for (const t of TYPES) {
      let tp = 0, fp = 0, fn = 0;
      test.forEach((x, i) => { const p = pred[i] === t, a = x.cls === t; if (p && a) tp++; else if (p) fp++; else if (a) fn++; });
      const failing = [...new Set(test.filter((x) => x.cls === t).map((x) => x.asset))];
      const leads = []; failing.forEach((a) => { const hit = test.map((x, i) => [x, pred[i]]).filter(([x, p]) => x.asset === a && p === t && a.fail - x.day <= WARN).map(([x]) => x.day); if (hit.length) leads.push(a.fail - Math.min(...hit)); });
      const P = tp + fp ? tp / (tp + fp) : NaN, R = tp + fn ? tp / (tp + fn) : NaN;
      per[t] = { P, R, F: P + R > 0 ? (2 * P * R) / (P + R) : 0, n: tp + fn, falseAlarms: fp, failures: failing.length, warned: leads.length, lead: median(leads) };
    }
    return { per, macroF: TYPES.reduce((a, t) => a + per[t].F, 0) / TYPES.length, nTest: test.length };
  }
  function runAll() {
    const { recs, assets } = generate(20271), sp = splits(recs, 7), ms = models(recs), res = {};
    for (const m of Object.keys(ms)) { res[m] = {}; for (const s of Object.keys(sp)) res[m][s] = evaluate(recs, sp[s], ms[m]); }
    return { recs, assets, sp, res };
  }

  // ---- UI ----
  const f2 = (x) => (isNaN(x) ? "–" : x.toFixed(2));
  const COLORS = ["#8b93a7", "#c08a2c", "#a15fb0", "#2f5bea"];
  function chart(res) {
    const ms = Object.keys(res), ss = Object.keys(res[ms[0]]), W = 640, H = 250, L = 40, B = 40, T = 12, R = 10, gw = (W - L - R) / ss.length, bw = (gw - 30) / ms.length;
    const y = (v) => T + (1 - v) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Macro F1 by split and model">`;
    for (let i = 0; i <= 4; i++) s += `<line x1="${L}" x2="${W - R}" y1="${y(i / 4)}" y2="${y(i / 4)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(i / 4) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${(i / 4).toFixed(2)}</text>`;
    ss.forEach((sn, si) => { ms.forEach((m, mi) => { const v = res[m][sn].macroF, x = L + si * gw + 15 + mi * bw; s += `<rect x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${(y(0) - y(v)).toFixed(1)}" fill="${COLORS[mi]}"/><text x="${(x + bw / 2 - 1.5).toFixed(1)}" y="${(y(v) - 4).toFixed(1)}" font-size="10" text-anchor="middle" fill="#33363f">${v.toFixed(2)}</text>`; });
      s += `<text x="${L + si * gw + gw / 2}" y="${H - 18}" font-size="12" text-anchor="middle" fill="#33363f">${sn}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px">${ms.map((m, i) => `<span><span style="display:inline-block;width:11px;height:11px;background:${COLORS[i]};vertical-align:middle"></span> ${m}</span>`).join("")}</div>`;
  }
  let R0 = null;
  function table() {
    const m = document.getElementById("ey-model").value, res = R0.res[m], ss = Object.keys(res);
    document.getElementById("ey-table").innerHTML = `<div class="tablewrap"><table><tr><th>Asset type</th>${ss.map((s) => `<th>${s}<br><span class="note" style="text-transform:none;letter-spacing:0">precision · recall · lead time</span></th>`).join("")}</tr>
      ${TYPES.map((t) => `<tr><td><b>${t}</b></td>${ss.map((s) => { const p = res[s].per[t]; return `<td class="mono small">P ${f2(p.P)} · R ${f2(p.R)}<br>${p.warned}/${p.failures} failures warned${p.warned ? `, median ${p.lead} days ahead` : ""}<br><span class="note">${p.falseAlarms} false alarm${p.falseAlarms === 1 ? "" : "s"} · ${p.n} precursor recordings</span></td>`; }).join("")}</tr>`).join("")}
      <tr><td><b>macro F1</b></td>${ss.map((s) => `<td class="mono"><b>${res[s].macroF.toFixed(2)}</b> <span class="note">${res[s].nTest} test recordings</span></td>`).join("")}</tr></table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    R0 = runAll();
    const { recs, assets, res } = R0, failing = assets.filter((a) => a.fail !== null);
    document.getElementById("ey-data").innerHTML = `<div class="grid3"><div class="card"><div class="label">Recordings</div><div class="stat">${recs.length}</div><div class="note">${recs.filter((x) => x.cls === "external").length} external events, ${recs.filter((x) => x.cls !== "external").length} failure precursors</div></div>
      <div class="card"><div class="label">Assets</div><div class="stat">${assets.length}</div><div class="note">${SITES} substations; ${failing.length} assets fail (${TYPES.map((t) => `${failing.filter((a) => a.type === t).length} ${t}`).join(", ")})</div></div>
      <div class="card"><div class="label">Splits</div><div class="note">Random: 30% of recordings. Held-out: ${HELD.join(", ")}, never seen in training. Later period: train on days 0 to ${CUT - 1}, test on ${CUT} to ${DAYS - 1}.</div></div></div>`;
    document.getElementById("ey-chart").innerHTML = chart(res);
    const sel = document.getElementById("ey-model");
    sel.innerHTML = Object.keys(res).map((m) => `<option value="${m}">${m}</option>`).join(""); sel.value = Object.keys(res)[2]; sel.oninput = table; table();
  });
})();
