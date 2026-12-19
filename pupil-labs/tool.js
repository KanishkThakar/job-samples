/* Gaze estimation condition test set (demo). 42 synthetic two-second recording segments at 200 Hz, grouped by
   condition (clean reference, direct sunlight, frame slippage, makeup and squinting, small faces, blinks and blur,
   segments that look hard but are not), each labelled with its fixation targets on a 3 x 3 board in scene camera
   coordinates and the windows that should be marked low confidence. Two synthetic error models stand in for two
   versions of a gaze network; the scorer computes angular error per condition from 2D gaze points through an
   invented pinhole scene camera, with optional offset correction, and checks blinks and blur are flagged, not filled.
   No real recordings, people or images: every eye drawing is a schematic drawn in code. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

  // ---------- Invented scene camera (pinhole) and target board ----------
  const HZ = 200, N = 400, W = 1280, H = 960, F = 760, CX = 640, CY = 480, DEG = Math.PI / 180;
  const toPx = (az, el) => [CX + F * Math.tan(az * DEG), CY - F * Math.tan(el * DEG)];
  const dirOf = (x, y) => { const v = [(x - CX) / F, (CY - y) / F, 1]; const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; };
  const angle = (a, b) => { const u = dirOf(a[0], a[1]), v = dirOf(b[0], b[1]); return Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])) / DEG; };
  const BOARD = []; for (const el of [14, 0, -14]) for (const az of [-20, 0, 20]) BOARD.push([az, el]);

  // ---------- Conditions and hand labels ----------
  const COND = [
    { k: "clean", name: "Clean indoor (reference)", tags: ["indoor, even light", "indoor, seated", "indoor, standing"] },
    { k: "sun", name: "Direct sunlight on the eye cameras", tags: ["midday sun, eye cameras flooded", "low sun from the side", "sun through a window"] },
    { k: "slip", name: "Frame slipped down the nose", tags: ["frame slid down after a long session", "frame pushed up mid-segment", "loose fit while walking"] },
    { k: "face", name: "Heavy eye makeup and squinting", tags: ["heavy eyeliner", "dense mascara", "squinting"] },
    { k: "small", name: "Small face, narrow eye distance", tags: ["child-size frame, narrow eye distance", "small adult face", "child-size frame, looking down"] },
    { k: "blink", name: "Blinks and blur", tags: ["single long blink", "long blink run", "motion blur from a head jolt"] },
    { k: "easy", name: "Looks hard, is not", tags: ["complete darkness", "fast head turns, steady gaze", "contact lenses"] },
  ];
  const CODE = { clean: "CLN", sun: "SUN", slip: "SLP", face: "MKP", small: "SML", blink: "BLK", easy: "EZY" };
  function makeSegments() {
    const r = rng(9047); const segs = [];
    COND.forEach((c, ci) => {
      for (let k = 0; k < 6; k++) {
        const tag = c.tags[k % 3];
        const order = BOARD.map((_, i) => i).sort(() => r() - 0.5).slice(0, 4);
        const phase = [], fixIdx = [], truthAE = [];
        const lens = [124, 80, 80, 80];
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < lens[i]; j++) { phase.push(j < 6 ? "settle" : "fix"); fixIdx.push(i); truthAE.push(BOARD[order[i]].slice()); }
          if (i < 3) for (let j = 1; j <= 12; j++) { const a = BOARD[order[i]], b = BOARD[order[i + 1]], u = j / 13; phase.push("sac"); fixIdx.push(i); truthAE.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
        }
        // Fast head turns: the target moves across the scene camera image while the eye stays on it.
        if (tag.startsWith("fast head")) truthAE.forEach((p, t) => { p[0] -= 10 * Math.sin(2 * Math.PI * 1.3 * t / HZ); p[1] -= 3 * Math.sin(2 * Math.PI * 0.7 * t / HZ); });
        const low = [];
        if (c.k === "blink") {
          if (tag.startsWith("single")) low.push([170, 230, "blink"]);
          else if (tag.startsWith("long blink")) { low.push([150, 180, "blink"], [196, 226, "blink"], [242, 272, "blink"]); }
          else low.push([110, 130, "blur"], [300, 320, "blur"]);
        }
        const lowKind = Array(N).fill(null); for (const [s, e, kd] of low) for (let t = s; t < e; t++) lowKind[t] = kd;
        segs.push({ id: `${CODE[c.k]}-${k + 1}`, cond: c.k, tag, subject: `S-9${String(ci * 6 + k + 1).padStart(2, "0")}`, order, phase, fixIdx, truth: truthAE.map(([a, e]) => toPx(a, e)), low, lowKind });
      }
    });
    return segs;
  }
  const SEGS = makeSegments();

  // ---------- Synthetic error models standing in for two network versions ----------
  // Per condition: bias (deg, fixed per segment), noise (deg, autocorrelated), drift (deg/s, downward), gain (error that
  // grows with distance from the image centre, so one offset cannot remove it), falseFlag
  // (share of clean samples given low confidence). blinks: "fill" keeps confident output through closed eyes.
  const VERSIONS = {
    "Version 1": {
      cond: { clean: { bias: 0.9, noise: 0.35 }, sun: { bias: 2.6, noise: 1.1 }, slip: { bias: 0.9, noise: 0.4, drift: 1.6 }, face: { bias: 2.0, noise: 0.7 },
        small: { bias: 1.2, noise: 0.45 }, blink: { bias: 0.9, noise: 0.4 }, easy: { bias: 1.0, noise: 0.4 } },
      blinks: "fill", blinkFlag: 0.05, blurConf: 0.75,
    },
    "Version 2": {
      cond: { clean: { bias: 0.8, noise: 0.3 }, sun: { bias: 1.2, noise: 0.5 }, slip: { bias: 0.8, noise: 0.35, drift: 0.15 }, face: { bias: 1.1, noise: 0.45 },
        small: { bias: 1.4, noise: 0.5, gain: 0.1 }, blink: { bias: 0.8, noise: 0.3 }, easy: { bias: 0.9, noise: 0.35, falseFlag: 0.02 } },
      blinks: "flag", blinkFlag: 0.97, blurConf: 0.35,
    },
  };
  function simulate(name, ver, seg) {
    const p = ver.cond[seg.cond] || { bias: 1, noise: 0.4 }; const r = rng(hash(name + "|" + seg.id));
    const th = 2 * Math.PI * r(), b = (p.bias || 0) * (0.7 + 0.6 * r());
    let bx = b * Math.cos(th), by = b * Math.sin(th);
    if (seg.cond === "face") { by = -Math.abs(b) * 0.9; bx = b * 0.45 * Math.sign(bx || 1); } // lids and lashes pull the estimate down
    let ex = 0, ey = 0; const out = [];
    for (let t = 0; t < N; t++) {
      const sd = (p.noise || 0) * 0.6;
      ex = 0.8 * ex + gauss(r) * sd; ey = 0.8 * ey + gauss(r) * sd;
      const [taz, tel] = [Math.atan((seg.truth[t][0] - CX) / F) / DEG, Math.atan((CY - seg.truth[t][1]) / F) / DEG];
      const g = 1 + (p.gain || 0);
      let az = taz * g + bx + ex, el = tel * g + by + ey - (p.drift || 0) * t / HZ;
      let conf = 0.9 + 0.08 * r();
      const k = seg.lowKind[t];
      if (k === "blink") {
        const w = seg.low.find(([s, e]) => t >= s && t < e); const u = (t - w[0]) / (w[1] - w[0]);
        el -= 7 * Math.sin(Math.PI * u); az += gauss(r) * 1.5; // a closing lid drags the estimate down
        conf = ver.blinks === "flag" && r() < ver.blinkFlag ? 0.08 + 0.1 * r() : 0.85 + 0.1 * r();
      } else if (k === "blur") { az += gauss(r) * 4; el += gauss(r) * 4; conf = Math.min(1, Math.max(0, ver.blurConf + 0.12 * gauss(r))); }
      else if (p.falseFlag && r() < p.falseFlag) conf = 0.3;
      out.push({ px: toPx(az, el), conf });
    }
    return out;
  }

  // ---------- Scorer ----------
  function scoreSeg(seg, out, o) {
    // Offset correction: the mean error on the first fixation is subtracted, and that fixation is then left out.
    let off = [0, 0];
    if (o.offset) {
      let sx = 0, sy = 0, n = 0;
      for (let t = 0; t < N; t++) if (seg.fixIdx[t] === 0 && seg.phase[t] === "fix" && !seg.lowKind[t] && out[t].conf >= o.conf) { sx += out[t].px[0] - seg.truth[t][0]; sy += out[t].px[1] - seg.truth[t][1]; n++; }
      if (n) off = [sx / n, sy / n];
    }
    const errs = Array(N).fill(null); let valid = 0, lost = 0, lowN = 0, lowFlag = 0, filledMs = 0;
    for (let t = 0; t < N; t++) {
      const ok = out[t].conf >= o.conf;
      if (seg.lowKind[t]) { lowN++; if (!ok) lowFlag++; else if (seg.lowKind[t] === "blink") filledMs += 1000 / HZ; continue; }
      if (seg.phase[t] !== "fix" || (o.offset && seg.fixIdx[t] === 0)) continue;
      valid++;
      if (!ok) { lost++; continue; }
      errs[t] = angle([out[t].px[0] - off[0], out[t].px[1] - off[1]], seg.truth[t]);
    }
    const e = errs.filter((x) => x !== null);
    const mean = e.length ? e.reduce((a, b) => a + b, 0) / e.length : NaN;
    const recall = lowN ? lowFlag / lowN : null, loss = valid ? lost / valid : 0;
    const reasons = [];
    if (!(mean <= o.thr)) reasons.push(`mean angular error ${isNaN(mean) ? "n/a" : mean.toFixed(2) + "°"} > ${o.thr.toFixed(1)}°`);
    if (recall !== null && recall < 0.9) reasons.push(`only ${(100 * recall).toFixed(0)}% of ${seg.low[0][2]} samples marked low confidence${filledMs ? `, ${filledMs.toFixed(0)} ms of closed-eye gaze filled in` : ""}`);
    if (loss > 0.1) reasons.push(`${(100 * loss).toFixed(0)}% of good samples marked low confidence`);
    return { errs, e, mean, recall, loss, filledMs, lowN, valid, lost, pass: !reasons.length, reasons, off };
  }
  const pct = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  function scoreVersion(name, ver, o) {
    const segs = SEGS.map((seg) => { const out = simulate(name, ver, seg); return { seg, out, ...scoreSeg(seg, out, o) }; });
    const byCond = COND.map((c) => {
      const s = segs.filter((x) => x.seg.cond === c.k); const all = s.flatMap((x) => x.e);
      const lowN = s.reduce((a, x) => a + x.lowN, 0), lowF = s.reduce((a, x) => a + (x.recall === null ? 0 : x.recall * x.lowN), 0);
      return { k: c.k, mean: s.reduce((a, x) => a + x.mean, 0) / s.length, p95: pct(all, 0.95), recall: lowN ? lowF / lowN : null,
        loss: s.reduce((a, x) => a + x.lost, 0) / s.reduce((a, x) => a + x.valid, 0), pass: s.filter((x) => x.pass).length, n: s.length };
    });
    return { name, segs, byCond, pass: segs.filter((x) => x.pass).length, mean: segs.reduce((a, x) => a + x.mean, 0) / segs.length,
      clean: byCond[0].mean, filledMs: segs.reduce((a, x) => a + x.filledMs, 0), loss: segs.reduce((a, x) => a + x.lost, 0) / segs.reduce((a, x) => a + x.valid, 0) };
  }

  // ---------- Drawings (all schematic, drawn in code) ----------
  function eyeSVG(seg) {
    const t = seg.tag, c = seg.cond;
    const bg = c === "sun" ? "#e8e5dc" : "#2c3039", lid = t.includes("squint") ? 14 : 24, sm = c === "small" ? 0.72 : 1;
    const cx = c === "slip" ? 92 : c === "small" ? 108 : 80, cy = c === "slip" ? 42 : 55, rx = 46 * sm, ry = lid * sm;
    let s = `<svg viewBox="0 0 160 110" width="100%" style="max-width:220px;border-radius:8px;display:block" role="img" aria-label="Schematic eye camera view: ${esc(t)}">`;
    if (t.includes("blur")) s += `<defs><filter id="pup-bl"><feGaussianBlur stdDeviation="2.4"/></filter></defs>`;
    s += `<rect width="160" height="110" fill="${bg}"/><g ${t.includes("blur") ? 'filter="url(#pup-bl)"' : ""}>`;
    if (c === "blink" && !t.includes("blur")) s += `<path d="M${cx - rx},${cy} Q${cx},${cy + 10 * sm} ${cx + rx},${cy}" stroke="#9aa0ac" stroke-width="3" fill="none"/>`;
    else {
      s += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${c === "sun" ? "#f4f2ec" : "#8d929c"}"/>`;
      s += `<circle cx="${cx + 4}" cy="${cy + 2}" r="${17 * sm}" fill="${c === "sun" ? "#d9d5ca" : "#4a4f5a"}"/>`;
      if (t.includes("contact")) s += `<circle cx="${cx + 4}" cy="${cy + 2}" r="${21 * sm}" fill="none" stroke="#b9bdc6" stroke-width="1"/>`;
      s += `<circle cx="${cx + 4}" cy="${cy + 2}" r="${7 * sm}" fill="${c === "sun" ? "#c8c3b6" : "#0d0f13"}"/>`;
      if (lid < 24) s += `<rect x="${cx - rx}" y="${cy - 30}" width="${2 * rx}" height="${30 - ry + 4}" fill="${bg}"/><rect x="${cx - rx}" y="${cy + ry - 4}" width="${2 * rx}" height="30" fill="${bg}"/>`;
      s += `<circle cx="${cx - 2}" cy="${cy - 4}" r="2" fill="#fff"/><circle cx="${cx + 9}" cy="${cy - 3}" r="1.6" fill="#fff"/>`;
      if (c === "face" && !t.includes("squint")) s += `<path d="M${cx - rx},${cy} Q${cx},${cy - ry - 8} ${cx + rx},${cy}" stroke="#08090b" stroke-width="${t.includes("eyeliner") ? 6 : 3}" fill="none"/>` +
        (t.includes("mascara") ? Array.from({ length: 9 }, (_, i) => { const x = cx - rx * 0.8 + i * rx * 0.2; return `<line x1="${x}" y1="${cy - ry + 3}" x2="${x - 3}" y2="${cy - ry - 9}" stroke="#08090b" stroke-width="2"/>`; }).join("") : "");
    }
    s += `</g>`;
    if (c === "sun") s += `<circle cx="128" cy="24" r="26" fill="#fff" opacity=".85"/>`;
    if (t.includes("darkness")) s += `<text x="6" y="104" font-size="9" fill="#c9ccd3">IR image, room dark</text>`;
    return s + `</svg>`;
  }
  const COL = { "Version 1": "#c08a2c", "Version 2": "#2f5bea", Custom: "#5a9b78" };
  function sceneSVG(seg, runs) {
    const sc = 0.375, w = W * sc, h = H * sc;
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Scene camera frame with fixation targets and gaze points"><rect width="${w}" height="${h}" fill="#f3f2ee" stroke="#e3e1da"/>`;
    BOARD.forEach(([az, el], i) => { const [x, y] = toPx(az, el); const k = seg.order.indexOf(i); s += `<circle cx="${x * sc}" cy="${y * sc}" r="${k >= 0 ? 9 : 4}" fill="none" stroke="${k >= 0 ? "#17181c" : "#c9c7bf"}" stroke-width="1.5"/>${k >= 0 ? `<text x="${x * sc + 12}" y="${y * sc + 4}" font-size="11" fill="#17181c">${k + 1}</text>` : ""}`; });
    for (const r of runs) for (let t = 0; t < N; t += 2) {
      const o = r.seg.out[t]; if (o.conf < r.o.conf) continue;
      s += `<circle cx="${(o.px[0] * sc).toFixed(1)}" cy="${(o.px[1] * sc).toFixed(1)}" r="1.6" fill="${COL[r.name] || "#888"}" opacity=".55"/>`;
    }
    s += `<path d="${seg.truth.map(([x, y], t) => `${t ? "L" : "M"}${(x * sc).toFixed(1)},${(y * sc).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1" stroke-dasharray="3 3"/>`;
    return s + `</svg>`;
  }
  function timeSVG(seg, runs) {
    const Wd = 640, Ht = 170, L = 36, B = 22, T = 8, R = 8; const ymax = 10;
    const x = (t) => L + (t / (N - 1)) * (Wd - L - R), y = (v) => T + (1 - Math.min(v, ymax) / ymax) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${Wd} ${Ht}" width="100%" role="img" aria-label="Angular error over time">`;
    for (let t = 0; t < N; t++) if (seg.phase[t] === "sac") s += `<rect x="${x(t)}" y="${T}" width="${(Wd - L - R) / N + 0.5}" height="${Ht - T - B}" fill="#ecebe5"/>`;
    for (const [a, e, k] of seg.low) s += `<rect x="${x(a)}" y="${T}" width="${x(e) - x(a)}" height="${Ht - T - B}" fill="#fbe7e5"/><text x="${x(a) + 2}" y="${T + 11}" font-size="10" fill="#b3261e">${k}</text>`;
    for (const v of [0, 2, 4, 6, 8, 10]) s += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}°</text>`;
    for (const sec of [0, 0.5, 1, 1.5, 2]) s += `<text x="${x(Math.min(N - 1, sec * HZ))}" y="${Ht - 6}" font-size="10" text-anchor="middle" fill="#5d6170">${sec} s</text>`;
    runs.forEach((r, ri) => {
      // Error against the target for every sample the version reported (including blink samples it filled in).
      let d = ""; let pen = false;
      for (let t = 0; t < N; t++) {
        const o = r.seg.out[t]; const show = o.conf >= r.o.conf && seg.phase[t] !== "sac";
        if (!show) { pen = false; continue; }
        const v = angle([o.px[0] - r.seg.off[0], o.px[1] - r.seg.off[1]], seg.truth[t]);
        d += `${pen ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`; pen = true;
      }
      s += `<path d="${d}" fill="none" stroke="${COL[r.name] || "#888"}" stroke-width="1.3"/>`;
      for (let t = 0; t < N; t++) if (r.seg.out[t].conf < r.o.conf) s += `<rect x="${x(t)}" y="${Ht - B - 4 - ri * 5}" width="1.6" height="4" fill="${COL[r.name] || "#888"}"/>`;
    });
    return s + `</svg><div class="row small" style="gap:14px">${runs.map((r) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COL[r.name] || "#888"};vertical-align:middle"></span> ${esc(r.name)}</span>`).join("")}<span class="note">ticks at the bottom: samples marked low confidence · grey: saccades (not scored) · red: should be marked low confidence</span></div>`;
  }
  function barSVG(results) {
    const Wd = 640, Ht = 220, L = 36, B = 44, T = 10, R = 8; const max = Math.max(4, ...results.flatMap((r) => r.byCond.map((c) => c.mean))) * 1.05;
    const gw = (Wd - L - R) / COND.length, bw = (gw - 14) / results.length, y = (v) => T + (1 - v / max) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${Wd} ${Ht}" width="100%" role="img" aria-label="Mean angular error per condition and version">`;
    for (let v = 0; v <= max; v += 1) s += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}°</text>`;
    COND.forEach((c, i) => {
      results.forEach((r, j) => { const v = r.byCond[i].mean; s += `<rect x="${L + i * gw + 7 + j * bw}" y="${y(v)}" width="${bw - 2}" height="${y(0) - y(v)}" fill="${COL[r.name] || "#888"}"><title>${esc(r.name)}: ${v.toFixed(2)}°</title></rect>`; });
      const words = c.name.replace(/\(.*\)/, "").split(" "); const mid = Math.ceil(words.length / 2);
      s += `<text x="${L + i * gw + gw / 2}" y="${Ht - 26}" font-size="10" text-anchor="middle" fill="#5d6170">${esc(words.slice(0, mid).join(" "))}</text><text x="${L + i * gw + gw / 2}" y="${Ht - 14}" font-size="10" text-anchor="middle" fill="#5d6170">${esc(words.slice(mid).join(" "))}</text>`;
    });
    return s + `</svg>`;
  }

  // ---------- UI ----------
  let custom = null, view = "Version 2";
  const opts = () => ({ thr: +$("pup-thr").value, conf: +$("pup-conf").value, offset: $("pup-off").checked });
  const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="note small">${note}</div></div>`;
  let results = [];
  function run() {
    const o = opts();
    $("pup-thr-v").textContent = o.thr.toFixed(1); $("pup-conf-v").textContent = o.conf.toFixed(2);
    const vers = Object.entries(VERSIONS).concat(custom ? [["Custom", custom]] : []);
    results = vers.map(([n, v]) => ({ ...scoreVersion(n, v, o), o }));
    if (!results.some((r) => r.name === view)) view = "Version 2";
    $("pup-tabs").innerHTML = results.map((r) => `<button data-n="${esc(r.name)}" class="${r.name === view ? "on" : ""}">${esc(r.name)}</button>`).join("");
    $("pup-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { view = b.dataset.n; run(); }));
    const R = results.find((r) => r.name === view), base = results[0];
    const worst = R.byCond.slice(1).reduce((a, c) => (c.mean > a.mean ? c : a));
    $("pup-stats").innerHTML =
      stat("Segments passed", `${R.pass}<small>/${SEGS.length}</small>`, `Mean error ≤ ${o.thr.toFixed(1)}°, at least 90% of blink and blur samples marked low confidence, at most 10% of good samples lost.`) +
      stat("Clean reference error", `${R.clean.toFixed(2)}°`, R === base ? "Mean angular error on the clean indoor segments." : `${base.name}: ${base.clean.toFixed(2)}°.${Math.abs(R.clean - base.clean) < 0.2 ? " The clean set barely moves." : ""}`) +
      stat("All segments", `${R.mean.toFixed(2)}°`, R === base ? "Mean over all 42 segments." : `${base.name}: ${base.mean.toFixed(2)}°.`) +
      stat("Worst condition", `${worst.mean.toFixed(2)}°`, esc(COND.find((c) => c.k === worst.k).name)) +
      stat("Closed-eye gaze filled in", `${(R.filledMs / 1000).toFixed(2)}<small> s</small>`, "Blink samples reported with confidence instead of being marked missing.") +
      stat("Good samples lost", `${(100 * R.loss).toFixed(1)}%`, "Open-eye fixation samples wrongly marked low confidence.");
    $("pup-chart").innerHTML = barSVG(results) + `<div class="row small" style="gap:14px">${results.map((r) => `<span><span style="display:inline-block;width:12px;height:10px;background:${COL[r.name]};vertical-align:middle"></span> ${esc(r.name)}</span>`).join("")}</div>`;
    $("pup-cond").innerHTML = `<table><tr><th>Condition</th>${results.map((r) => `<th>${esc(r.name)}</th>`).join("")}</tr>` + COND.map((c, i) => `<tr><td>${esc(c.name)}</td>${results.map((r, j) => {
      const b = r.byCond[i], d = j ? b.mean - base.byCond[i].mean : 0;
      return `<td class="small"><span class="mono"><b>${b.mean.toFixed(2)}°</b> mean · ${b.p95.toFixed(2)}° p95</span>${j && d > 0.3 ? ` <span class="pill bad">worse by ${d.toFixed(2)}°</span>` : j && d < -0.3 ? ` <span class="pill good">better by ${(-d).toFixed(2)}°</span>` : ""}<br>passed ${b.pass}/${b.n}${b.recall !== null ? ` · low confidence marked ${(100 * b.recall).toFixed(0)}%` : ""}${b.loss > 0.005 ? ` · good samples lost ${(100 * b.loss).toFixed(1)}%` : ""}</td>`;
    }).join("")}</tr>`).join("") + `</table>`;
    const fails = R.segs.filter((x) => !x.pass);
    $("pup-fails").innerHTML = fails.length ? `<table><tr><th>Segment</th><th>Condition</th><th>Why it fails</th></tr>${fails.map((x) => `<tr><td class="mono">${x.seg.id}</td><td class="small">${esc(x.seg.tag)}</td><td class="small">${x.reasons.map(esc).join("<br>")}</td></tr>`).join("")}</table>` : '<p class="note" style="padding:10px">Every segment passes.</p>';
    drawSeg();
  }
  function drawSeg() {
    const i = +$("pup-seg").value || 0, seg = SEGS[i];
    const runs = results.map((r) => ({ name: r.name, o: r.o, seg: r.segs[i] }));
    const c = COND.find((x) => x.k === seg.cond);
    $("pup-eye").innerHTML = eyeSVG(seg) + `<div class="note small" style="margin-top:6px">Schematic eye camera view drawn in code, not a recording.</div>`;
    $("pup-lab").innerHTML = `<div class="label">Segment labels</div><div class="small"><b>${seg.id}</b> · subject ${seg.subject} (synthetic) · ${esc(c.name)}: ${esc(seg.tag)}<br>Fixation targets in order: ${seg.order.map((k) => `T${k + 1} (${BOARD[k][0]}°, ${BOARD[k][1]}°)`).join(" → ")}<br>Expected low confidence: ${seg.low.length ? seg.low.map(([a, e, k]) => `${k} ${(a / HZ).toFixed(2)}-${(e / HZ).toFixed(2)} s`).join(", ") : "none"}</div>
      <div style="margin-top:8px">${runs.map((r) => `<div class="small" style="margin:3px 0"><span class="pill ${r.seg.pass ? "good" : "bad"}">${esc(r.name)}</span> ${isNaN(r.seg.mean) ? "n/a" : r.seg.mean.toFixed(2) + "°"} mean${r.seg.recall !== null ? ` · ${(100 * r.seg.recall).toFixed(0)}% marked low` : ""}${r.seg.reasons.length ? " · " + r.seg.reasons.map(esc).join("; ") : ""}</div>`).join("")}</div>`;
    $("pup-scene").innerHTML = scene(seg, runs);
    $("pup-time").innerHTML = timeSVG(seg, runs);
  }
  const scene = (seg, runs) => sceneSVG(seg, runs) + `<div class="note small">Scene camera frame (invented ${W} x ${H} pinhole, f = ${F} px). Circles: target board, numbered in fixation order; dashed: true gaze path; dots: reported 2D gaze points.</div>`;
  function applyCustom() {
    try {
      const v = JSON.parse($("pup-ta").value);
      if (!v || typeof v.cond !== "object") throw new Error('expected {"cond": {...}, "blinks": "flag" or "fill", ...}');
      for (const c of COND) { const p = v.cond[c.k]; if (!p) throw new Error(`missing condition "${c.k}"`); for (const f of ["bias", "noise", "drift", "gain", "falseFlag"]) if (p[f] !== undefined && !(typeof p[f] === "number" && p[f] >= 0 && p[f] <= 20)) throw new Error(`${c.k}.${f} must be a number from 0 to 20`); }
      custom = { cond: v.cond, blinks: v.blinks === "fill" ? "fill" : "flag", blinkFlag: Math.min(1, Math.max(0, +v.blinkFlag || 0)), blurConf: Math.min(1, Math.max(0, +v.blurConf || 0)) };
      view = "Custom"; $("pup-msg").textContent = "Custom version scored."; run();
    } catch (e) { $("pup-msg").textContent = "Could not read that: " + e.message; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("pup-seg").innerHTML = SEGS.map((s, i) => `<option value="${i}">${s.id} · ${esc(s.tag)}</option>`).join("");
    $("pup-seg").value = String(SEGS.findIndex((s) => s.id === "SML-1"));
    $("pup-ta").value = JSON.stringify(VERSIONS["Version 2"], null, 1);
    ["pup-thr", "pup-conf", "pup-off"].forEach((id) => ($(id).oninput = $(id).onchange = run));
    $("pup-seg").onchange = drawSeg; $("pup-go").onclick = applyCustom;
    run();
  });
  if (typeof window !== "undefined") window.__pup = { SEGS, VERSIONS, COND, scoreVersion, simulate, angle, toPx };
})();
