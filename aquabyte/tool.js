/* Lice count test set (demo). Synthetic fish images and clips from six pens across seasons, turbidity, light and
   stocking density, each with lice marked by stage as a trained human counter would mark them. Three synthetic model
   versions are run on the same fish; detections are matched to the human marks by position, and every condition is
   scored on missed adult female lice, count error and false detections, worst condition first.
   Everything is generated in the browser from a fixed seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const poisson = (r, lam) => { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; };
  const pick = (r, probs, vals) => { let u = r(); for (let i = 0; i < vals.length; i++) { u -= probs[i]; if (u < 0) return vals[i]; } return vals[vals.length - 1]; };

  // ---------- Synthetic test set ----------
  const STAGES = ["af", "mob", "sta", "cal"];
  const STAGE_LABEL = { af: "Adult female", mob: "Mobile", sta: "Stationary", cal: "Caligus" };
  const STAGE_COLOR = { af: "#b3261e", mob: "#c08a2c", sta: "#2f5bea", cal: "#5a9b78" };
  const SEASONS = ["winter", "spring", "summer", "autumn"];
  const PENS = [ // invented pen codes at two made-up sites; m = lice pressure multiplier, crowd = chance a sampling is crowded
    { id: "Q-01", m: 0.7, crowd: 0.15 }, { id: "Q-02", m: 1.3, crowd: 0.55 }, { id: "Q-03", m: 1.0, crowd: 0.2 },
    { id: "R-01", m: 1.5, crowd: 0.25 }, { id: "R-02", m: 0.8, crowd: 0.2 }, { id: "R-03", m: 1.1, crowd: 0.6 },
  ];
  const AF_RATE = { winter: 0.35, spring: 0.45, summer: 0.9, autumn: 0.7 };           // mean adult females per fish (synthetic)
  const STAGE_RATIO = { af: 1, mob: 1.4, sta: 1.1, cal: 0.4 };
  const TURB_P = { winter: [0.2, 0.3, 0.5], spring: [0.35, 0.3, 0.35], summer: [0.55, 0.25, 0.2], autumn: [0.4, 0.3, 0.3] };
  const LOW_P = { winter: 0.7, spring: 0.3, summer: 0.1, autumn: 0.45 };
  const DAYS_PER_SEASON = 2, FISH_PER_SAMPLING = 20;
  // Fish outline in the SVG viewer: body ellipse, lice live inside it.
  const CX = 190, CY = 85, RX = 160, RY = 55, JITTER = 3, MATCH_R = 10;
  const inBody = (r) => { const a = 2 * Math.PI * r(), d = 0.92 * Math.sqrt(r()); return { x: +(CX + RX * d * Math.cos(a)).toFixed(1), y: +(CY + RY * d * Math.sin(a)).toFixed(1) }; };

  function buildSet() {
    const r = rng(20261218); const fish = [], samplings = []; let n = 0;
    for (const pen of PENS) for (const season of SEASONS) for (let day = 1; day <= DAYS_PER_SEASON; day++) {
      const cond = {
        turb: pick(r, TURB_P[season], ["clear", "moderate", "murky"]),
        light: r() < LOW_P[season] ? "low light" : "daylight",
        density: r() < pen.crowd ? "crowded" : "normal",
      };
      const sid = `${pen.id} ${season} day ${day}`; const ids = [];
      for (let k = 0; k < FISH_PER_SAMPLING; k++) {
        const lice = [];
        for (const st of STAGES) { const c = poisson(r, AF_RATE[season] * pen.m * STAGE_RATIO[st]); for (let i = 0; i < c; i++) lice.push({ stage: st, ...inBody(r) }); }
        const id = "9" + String(40000 + n++).padStart(5, "0");
        fish.push({ id, sampling: sid, pen: pen.id, season, media: r() < 0.3 ? "clip" : "image", ...cond, lice });
        ids.push(id);
      }
      samplings.push({ id: sid, pen: pen.id, season, ...cond, fish: ids });
    }
    return { fish, samplings };
  }

  // ---------- Synthetic model versions ----------
  const BASE_P = { af: 0.94, mob: 0.9, sta: 0.6, cal: 0.88 };
  const VERSIONS = [
    { name: "Model v1.0", note: "First synthetic release.", seed: 101,
      turb: { clear: 1, moderate: 0.9, murky: 0.7 }, low: 0.8, crowd: 0.88, clip: 1.1,
      fp: { base: 0.04, moderate: 0.03, murky: 0.1, low: 0.03, crowd: 0.06 }, afToMob: 0.07, afToMobLow: 0.08 },
    { name: "Model v1.1", note: "Synthetic story: retrained with more low-light images.", seed: 202,
      turb: { clear: 1, moderate: 0.88, murky: 0.58 }, low: 0.93, crowd: 0.88, clip: 1.1,
      fp: { base: 0.04, moderate: 0.03, murky: 0.12, low: 0.02, crowd: 0.07 }, afToMob: 0.05, afToMobLow: 0.03 },
    { name: "Model v2.0", note: "Synthetic story: retrained on turbid-water images with a new detector head.", seed: 303,
      turb: { clear: 1, moderate: 0.95, murky: 0.86 }, low: 0.92, crowd: 0.8, clip: 1.1,
      fp: { base: 0.04, moderate: 0.05, murky: 0.22, low: 0.02, crowd: 0.05 }, afToMob: 0.04, afToMobLow: 0.03 },
  ];
  const FP_STAGE = [0.2, 0.35, 0.35, 0.1];

  function detect(f, V, r) {
    const low = f.light === "low light", crowded = f.density === "crowded";
    const k = V.turb[f.turb] * (low ? V.low : 1) * (crowded ? V.crowd : 1) * (f.media === "clip" ? V.clip : 1);
    const dets = [];
    for (const l of f.lice) {
      if (r() >= Math.min(0.99, BASE_P[l.stage] * k)) continue;
      let st = l.stage; const u = r();
      if (st === "af" && u < V.afToMob + (low ? V.afToMobLow : 0)) st = "mob";
      else if (st === "mob" && u < 0.04) st = "af";
      else if (st === "sta" && u < 0.06) st = "mob";
      else if (st === "cal" && u < 0.03) st = "mob";
      dets.push({ stage: st, x: +(l.x + JITTER * gauss(r)).toFixed(1), y: +(l.y + JITTER * gauss(r)).toFixed(1) });
    }
    const lam = V.fp.base + (V.fp[f.turb] || 0) + (low ? V.fp.low : 0) + (crowded ? V.fp.crowd : 0);
    for (let i = poisson(r, lam); i > 0; i--) dets.push({ stage: pick(r, FP_STAGE, STAGES), ...inBody(r) });
    return dets; // the scorer only sees stage and position, never which lice a detection came from
  }

  // ---------- Scorer: match detections to human marks by position, then count ----------
  function scoreFish(f, dets) {
    const pairs = [];
    f.lice.forEach((g, i) => dets.forEach((d, j) => { const dist = Math.hypot(g.x - d.x, g.y - d.y); if (dist <= MATCH_R) pairs.push([dist, i, j]); }));
    pairs.sort((a, b) => a[0] - b[0]);
    const gm = new Array(f.lice.length).fill(-1), dm = new Array(dets.length).fill(-1);
    for (const [, i, j] of pairs) if (gm[i] < 0 && dm[j] < 0) { gm[i] = j; dm[j] = i; }
    const h = { af: 0, mob: 0, sta: 0, cal: 0 }, m = { af: 0, mob: 0, sta: 0, cal: 0 }, hit = { af: 0, mob: 0, sta: 0, cal: 0 };
    let missNoDet = 0, missWrongStage = 0, fp = 0;
    f.lice.forEach((g, i) => {
      h[g.stage]++;
      const ok = gm[i] >= 0 && dets[gm[i]].stage === g.stage; if (ok) hit[g.stage]++;
      if (g.stage === "af" && !ok) { if (gm[i] < 0) missNoDet++; else missWrongStage++; }
    });
    dets.forEach((d, j) => { m[d.stage]++; if (dm[j] < 0) fp++; });
    const tot = (o) => STAGES.reduce((a, s) => a + o[s], 0);
    return { h, m, hit, missNoDet, missWrongStage, fp, absTot: Math.abs(tot(m) - tot(h)), gm, dm };
  }

  function agg(rows) {
    const n = rows.length; let hAF = 0, mAF = 0, miss = 0, fp = 0, abs = 0;
    for (const s of rows) { hAF += s.h.af; mAF += s.m.af; miss += s.missNoDet + s.missWrongStage; fp += s.fp; abs += s.absTot; }
    return { n, hAF, mAF, missN: miss, hAFpf: hAF / n, mAFpf: mAF / n, miss: hAF ? miss / hAF : null, bias: hAF ? (mAF - hAF) / hAF : null, fp100: (100 * fp) / n, mae: abs / n };
  }

  const DIMS = [["turb", "Turbidity"], ["light", "Light"], ["density", "Stocking density"], ["season", "Season"], ["pen", "Pen"], ["media", "Media"]];
  const MIN_FISH = 40;
  function slices(SET, withPairs) {
    const out = [];
    for (const [k, lab] of DIMS) for (const v of [...new Set(SET.fish.map((f) => f[k]))]) out.push({ key: `${k}=${v}`, label: `${lab}: ${v}`, test: (f) => f[k] === v });
    if (withPairs) {
      const P = DIMS.slice(0, 4);
      for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
        const [ka, la] = P[a], [kb, lb] = P[b];
        for (const va of [...new Set(SET.fish.map((f) => f[ka]))]) for (const vb of [...new Set(SET.fish.map((f) => f[kb]))])
          out.push({ key: `${ka}=${va}&${kb}=${vb}`, label: `${la}: ${va} + ${lb.toLowerCase()}: ${vb}`, test: (f) => f[ka] === va && f[kb] === vb });
      }
    }
    return out;
  }

  const RANK = {
    miss: { label: "Missed adult females", get: (a) => a.miss, worse: 1, fmt: (v) => pct(v) },
    bias: { label: "Adult female count error", get: (a) => a.bias, worse: -1, fmt: (v) => sgnPct(v) },
    fp: { label: "False detections per 100 fish", get: (a) => a.fp100, worse: 1, fmt: (v) => v.toFixed(1) },
    mae: { label: "Count error per fish, all stages", get: (a) => a.mae, worse: 1, fmt: (v) => v.toFixed(2) },
  };
  const pct = (v) => (v == null ? "n/a" : (100 * v).toFixed(1) + "%");
  const sgnPct = (v) => (v == null ? "n/a" : (v > 0 ? "+" : "") + (100 * v).toFixed(1) + "%");

  // Everything the page shows, computed once per version.
  function evaluate() {
    const SET = buildSet();
    const runs = VERSIONS.map((V) => { const r = rng(V.seed); const dets = SET.fish.map((f) => detect(f, V, r)); return { V, dets, scores: SET.fish.map((f, i) => scoreFish(f, dets[i])) }; });
    return { SET, runs };
  }
  function sliceTable(E, vi, rankKey, withPairs) {
    const R = RANK[rankKey]; const sc = E.runs[vi].scores; const all = agg(sc);
    const rows = slices(E.SET, withPairs).map((s) => {
      const idx = E.SET.fish.map((f, i) => (s.test(f) ? i : -1)).filter((i) => i >= 0);
      const a = agg(idx.map((i) => sc[i]));
      const prev = vi > 0 ? agg(idx.map((i) => E.runs[vi - 1].scores[i])) : null;
      return { ...s, idx, a, prev };
    }).filter((s) => s.idx.length >= MIN_FISH && R.get(s.a) != null);
    rows.sort((x, y) => R.worse * (R.get(y.a) - R.get(x.a)));
    return { all, rows };
  }
  function thresholdCheck(E, vi, T) {
    const byId = new Map(E.SET.fish.map((f, i) => [f.id, i])); const sc = E.runs[vi].scores;
    return E.SET.samplings.map((s) => {
      const ix = s.fish.map((id) => byId.get(id));
      const h = ix.reduce((a, i) => a + sc[i].h.af, 0) / ix.length, m = ix.reduce((a, i) => a + sc[i].m.af, 0) / ix.length;
      return { ...s, h, m, missed: h >= T && m < T, falseAlarm: h < T && m >= T };
    });
  }

  // ---------- Rendering ----------
  let E = null; const st = { v: 0, rank: "miss", pairs: false, T: 0.5, slice: null, fish: null };
  const $ = (id) => document.getElementById(id);

  function fishSvg(f, dets, s) {
    let o = `<svg viewBox="0 0 400 170" width="100%" role="img" aria-label="Synthetic fish with human lice marks and model detections">`;
    o += `<path d="M ${CX + RX - 6} ${CY} L 396 ${CY - 42} L 384 ${CY} L 396 ${CY + 42} Z" fill="#e7eef2" stroke="#9fb3bf"/>`;
    o += `<ellipse cx="${CX}" cy="${CY}" rx="${RX}" ry="${RY}" fill="#eef3f6" stroke="#9fb3bf"/><circle cx="${CX - RX + 26}" cy="${CY - 12}" r="5" fill="#5d6170"/>`;
    f.lice.forEach((g, i) => {
      const ok = s.gm[i] >= 0 && dets[s.gm[i]].stage === g.stage; const missAF = g.stage === "af" && !ok;
      o += `<circle cx="${g.x}" cy="${g.y}" r="6" fill="${STAGE_COLOR[g.stage]}" fill-opacity="0.25" stroke="${STAGE_COLOR[g.stage]}" stroke-width="${missAF ? 3 : 1.2}"${missAF ? ' stroke-dasharray="3 2"' : ""}/>`;
    });
    dets.forEach((d, j) => {
      const c = STAGE_COLOR[d.stage];
      o += `<rect x="${d.x - 4}" y="${d.y - 4}" width="8" height="8" fill="none" stroke="${c}" stroke-width="1.6"/>`;
      if (s.dm[j] < 0) o += `<path d="M ${d.x - 7} ${d.y - 7} L ${d.x + 7} ${d.y + 7} M ${d.x + 7} ${d.y - 7} L ${d.x - 7} ${d.y + 7}" stroke="#17181c" stroke-width="1.4"/>`;
    });
    return o + "</svg>";
  }

  function render() {
    const R = RANK[st.rank]; const run = E.runs[st.v];
    $("aq-thr-v").textContent = st.T.toFixed(2);
    $("aq-ver").innerHTML = E.runs.map((x, i) => `<button data-v="${i}" class="${i === st.v ? "on" : ""}">${esc(x.V.name)}</button>`).join("");
    const { all, rows } = sliceTable(E, st.v, st.rank, st.pairs);
    const base = agg(E.runs[0].scores);
    const thr = thresholdCheck(E, st.v, st.T); const missedPD = thr.filter((t) => t.missed), faPD = thr.filter((t) => t.falseAlarm), overPD = thr.filter((t) => t.h >= st.T);
    const delta = (cur, b, worse, f) => (st.v === 0 ? "" : ` <span class="pill ${worse * (cur - b) > 0 ? "bad" : "good"}">${f(cur - b)} vs v1.0</span>`);
    $("aq-sum").innerHTML = `
      <div class="card"><div class="label">Missed adult female lice</div><div class="stat">${pct(all.miss)} <small>${all.missN} of ${all.hAF}</small></div><div class="note">Human-marked adult females with no matching detection labelled adult female.${delta(all.miss, base.miss, 1, (d) => (d > 0 ? "+" : "") + (100 * d).toFixed(1) + " pts")}</div></div>
      <div class="card"><div class="label">False detections per 100 fish</div><div class="stat">${all.fp100.toFixed(1)} <small>${all.n} fish</small></div><div class="note">Detections more than ${MATCH_R} px from any human mark.${delta(all.fp100, base.fp100, 1, (d) => (d > 0 ? "+" : "") + d.toFixed(1))}</div></div>
      <div class="card"><div class="label">Pen-days pushed under the threshold</div><div class="stat">${missedPD.length} <small>of ${overPD.length} over it</small></div><div class="note">Human mean at or above ${st.T.toFixed(2)} adult females per fish, model mean below it. ${faPD.length} false alarm${faPD.length === 1 ? "" : "s"} the other way.</div></div>`;
    const stageRows = STAGES.map((s) => { const h = run.scores.reduce((a, x) => a + x.h[s], 0), m = run.scores.reduce((a, x) => a + x.m[s], 0), hit = run.scores.reduce((a, x) => a + x.hit[s], 0); return `<tr><td>${STAGE_LABEL[s]}</td><td class="mono">${h}</td><td class="mono">${m}</td><td class="mono">${pct(h ? hit / h : null)}</td></tr>`; }).join("");
    $("aq-stage").innerHTML = `<div class="label" style="margin-top:16px">By stage, ${esc(run.V.name)} on all ${all.n} fish</div><div class="tablewrap"><table><tr><th>Stage</th><th>Human count</th><th>Model count</th><th>Found at the right stage</th></tr>${stageRows}</table></div><div class="note" style="margin-top:4px">${esc(run.V.note)} Count error over all stages: ${all.mae.toFixed(2)} lice per fish (mean absolute).</div>`;
    const ov = R.get(all);
    if (!st.slice || !rows.find((r) => r.key === st.slice)) st.slice = rows[0] ? rows[0].key : null;
    const trs = rows.map((s, i) => {
      const v = R.get(s.a); const gap = R.worse * (v - ov); const flag = gap > (st.rank === "fp" ? 3 : st.rank === "mae" ? 0.1 : 0.03);
      const pv = s.prev ? R.get(s.prev) : null; const ch = pv == null ? "" : R.worse * (v - pv);
      const chTxt = pv == null ? '<span class="note">first version</span>' : `<span class="pill ${ch > 0 ? "bad" : "good"}">${ch > 0 ? "worse" : "better"}: ${R.fmt(pv)} → ${R.fmt(v)}</span>`;
      return `<tr data-s="${esc(s.key)}" style="cursor:pointer${s.key === st.slice ? ";background:var(--accent-soft)" : ""}"><td class="mono">${i + 1}</td><td>${esc(s.label)}</td><td class="mono">${s.a.n}</td><td class="mono">${s.a.hAFpf.toFixed(2)} / ${s.a.mAFpf.toFixed(2)}</td><td class="mono">${pct(s.a.miss)}</td><td class="mono">${sgnPct(s.a.bias)}</td><td class="mono">${s.a.fp100.toFixed(1)}</td><td class="mono">${s.a.mae.toFixed(2)}</td><td>${flag ? '<span class="pill bad">drops</span>' : '<span class="pill good">holds</span>'}</td><td>${chTxt}</td></tr>`;
    }).join("");
    $("aq-slices").innerHTML = `<div class="label" style="margin-top:18px">Conditions ranked by ${esc(R.label.toLowerCase())}, worst first (all fish: ${R.fmt(ov)})</div><div class="tablewrap"><table><tr><th>#</th><th>Condition</th><th>Fish</th><th>Adult females per fish, human / model</th><th>Missed adult females</th><th>Adult female count error</th><th>False det. per 100 fish</th><th>Count error per fish</th><th>Vs all fish</th><th>Vs previous version</th></tr>${trs}</table></div><div class="note" style="margin-top:4px">Conditions with fewer than ${MIN_FISH} fish are left out. Click a row to see its worst fish.</div>`;
    // every version on single conditions, ranking metric
    const single = slices(E.SET, false).map((s) => { const idx = E.SET.fish.map((f, i) => (s.test(f) ? i : -1)).filter((i) => i >= 0); return { s, vals: E.runs.map((r) => R.get(agg(idx.map((i) => r.scores[i])))) }; });
    const allVals = E.runs.map((r) => R.get(agg(r.scores)));
    const cell = (vals, k) => { const v = vals[k]; if (k === 0 || v == null || vals[k - 1] == null) return `<td class="mono">${R.fmt(v)}</td>`; const worse = R.worse * (v - vals[k - 1]) > 0; return `<td class="mono"${worse ? ' style="background:var(--bad-soft)"' : ""}>${R.fmt(v)}</td>`; };
    $("aq-matrix").innerHTML = `<details style="margin-top:14px"><summary>Every version on every single condition (${esc(R.label.toLowerCase())})</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>Condition</th>${E.runs.map((r) => `<th>${esc(r.V.name)}</th>`).join("")}</tr><tr><td><b>All fish</b></td>${E.runs.map((_, k) => cell(allVals, k)).join("")}</tr>${single.map((x) => `<tr><td>${esc(x.s.label)}</td>${E.runs.map((_, k) => cell(x.vals, k)).join("")}</tr>`).join("")}</table></div><div class="note">Red cells got worse than the version before.</div></details>`;
    $("aq-thrbox").innerHTML = `<div class="label" style="margin-top:18px">Pen-days where the model mean fell under the example threshold and the human mean did not</div>${missedPD.length ? `<div class="tablewrap"><table><tr><th>Sampling</th><th>Conditions</th><th>Human mean</th><th>Model mean</th></tr>${missedPD.map((t) => `<tr><td>${esc(t.id)}</td><td>${esc(t.turb)} · ${esc(t.light)} · ${esc(t.density)}</td><td class="mono">${t.h.toFixed(2)}</td><td class="mono">${t.m.toFixed(2)}</td></tr>`).join("")}</table></div>` : '<div class="note">None at this threshold.</div>'}`;
    renderFish(rows);
  }

  function renderFish(rows) {
    const s = rows.find((r) => r.key === st.slice); const run = E.runs[st.v];
    if (!s) { $("aq-list").innerHTML = ""; $("aq-view").innerHTML = ""; return; }
    const worst = s.idx.map((i) => ({ i, sc: run.scores[i] })).sort((a, b) => (b.sc.missNoDet + b.sc.missWrongStage) - (a.sc.missNoDet + a.sc.missWrongStage) || b.sc.fp - a.sc.fp || b.sc.absTot - a.sc.absTot).slice(0, 8);
    if (st.fish == null || !worst.find((w) => w.i === st.fish)) st.fish = worst[0].i;
    $("aq-list").innerHTML = `<div class="label">Worst fish in “${esc(s.label)}”</div>${worst.map((w) => { const f = E.SET.fish[w.i]; return `<div class="case${w.i === st.fish ? " fail" : ""}" data-f="${w.i}" style="cursor:pointer"><b class="mono">${f.id}</b> <span class="meta">${esc(f.sampling)} · ${f.media}</span><div class="small">adult females human ${w.sc.h.af}, model ${w.sc.m.af} · missed ${w.sc.missNoDet + w.sc.missWrongStage} · false ${w.sc.fp}</div></div>`; }).join("")}`;
    const f = E.SET.fish[st.fish], d = run.dets[st.fish], sc = run.scores[st.fish];
    const legend = STAGES.map((x) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${STAGE_COLOR[x]};vertical-align:middle"></span> ${STAGE_LABEL[x]}</span>`).join(" ");
    $("aq-view").innerHTML = `<div class="card"><div class="label">Fish ${f.id} · ${esc(run.V.name)}</div>${fishSvg(f, d, sc)}<div class="row small" style="gap:10px">${legend}</div>
      <div class="note" style="margin-top:6px">Circles: human marks. Squares: model detections, coloured by the stage the model gave. Thick dashed circle: missed adult female. Cross: false detection.</div>
      <div class="tablewrap" style="margin-top:8px"><table><tr><th>Stage</th><th>Human</th><th>Model</th></tr>${STAGES.map((x) => `<tr><td>${STAGE_LABEL[x]}</td><td class="mono">${sc.h[x]}</td><td class="mono">${sc.m[x]}</td></tr>`).join("")}</table></div>
      <div class="small note" style="margin-top:6px">${esc(f.pen)} · ${esc(f.season)} · ${esc(f.turb)} water · ${esc(f.light)} · ${esc(f.density)} · ${f.media}</div></div>`;
  }

  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function exportSet() { return JSON.stringify({ note: "Synthetic lice count test set. Human marks are invented; x, y are positions on the fish outline in the 400 by 170 viewer.", fish: E.SET.fish }, null, 1); }
  function exportCsv() {
    const lines = ["version,condition,fish,human_af,model_af,missed_af_rate,af_count_error,false_det_per_100_fish,count_error_per_fish"];
    E.runs.forEach((r, vi) => { const { all, rows } = sliceTable(E, vi, "miss", true); [{ label: "All fish", a: all }, ...rows].forEach((s) => lines.push([r.V.name, `"${s.label}"`, s.a.n, s.a.hAF, s.a.mAF, s.a.miss.toFixed(4), s.a.bias.toFixed(4), s.a.fp100.toFixed(2), s.a.mae.toFixed(3)].join(","))); });
    return lines.join("\n");
  }

  window.addEventListener("DOMContentLoaded", () => {
    E = evaluate();
    $("aq-ver").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.v = +b.dataset.v; render(); } };
    $("aq-rank").oninput = () => { st.rank = $("aq-rank").value; st.slice = null; render(); };
    $("aq-pairs").onchange = () => { st.pairs = $("aq-pairs").checked; st.slice = null; render(); };
    $("aq-thr").oninput = () => { st.T = +$("aq-thr").value; render(); };
    $("aq-slices").onclick = (e) => { const tr = e.target.closest("tr[data-s]"); if (tr) { st.slice = tr.dataset.s; st.fish = null; render(); } };
    $("aq-list").onclick = (e) => { const c = e.target.closest("[data-f]"); if (c) { st.fish = +c.dataset.f; render(); } };
    $("aq-dl-set").onclick = () => download("lice-count-test-set-synthetic.json", exportSet(), "application/json");
    $("aq-dl-csv").onclick = () => download("lice-count-scores-synthetic.csv", exportCsv(), "text/csv");
    render();
  });
})();
