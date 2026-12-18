/* Modulator test data pipeline (demo). Synthetic sweep files for three electro-optic modulator designs, two devices
   each, four wavelength channels and three stage temperatures, with problems planted on purpose. The pipeline reads
   every file as text, checks it against the setup log, re-links or excludes it, extracts Vpi, extinction ratio,
   insertion loss and BER, and builds one comparison table per design. All devices, runs and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  // Complementary error function (Numerical Recipes erfcc, fractional error below 1.2e-7).
  function erfc(x) { const z = Math.abs(x), t = 1 / (1 + 0.5 * z); const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; }
  const berOfQ = (q) => 0.5 * erfc(q / Math.SQRT2); // NRZ, Gaussian noise
  const fmtBer = (b) => (b === 0 ? "0" : b.toExponential(1));

  const CH = [1271, 1291, 1311, 1331];      // the four channels of the 20 nm CWDM grid around 1300 nm
  const TEMPS = [25, 55, 85];               // stage setpoints, deg C
  const V0 = -4, V1 = 4, DV = 0.05, PIN = 10, BITS = 1e12;
  const DESIGNS = [
    { id: "A", what: "ridge waveguide, 2.0 mm phase shifter", vpi: 2.40, tc: 0.0015, il: 5.0, ilT: 0.004, er: 26, q25: 7.6, qT: 0.017 },
    { id: "B", what: "ridge waveguide, 3.0 mm phase shifter", vpi: 1.60, tc: 0.0005, il: 6.2, ilT: 0.002, er: 24, q25: 7.4, qT: 0.010 },
    { id: "C", what: "slot waveguide, 1.5 mm phase shifter", vpi: 2.90, tc: 0.0030, il: 4.4, ilT: 0.006, er: 28, q25: 8.2, qT: 0.037 },
  ];
  const DEVICES = (() => { const r = rng(4242), out = {}; for (const d of DESIGNS) for (const k of [1, 2]) out[d.id + k] = { design: d, vf: 1 + 0.02 * gauss(r), ilOff: 0.25 * gauss(r), erOff: gauss(r), qOff: 0.12 * gauss(r) }; return out; })();
  // Ground truth of the generator. The pipeline never reads this; it is only used to score the pipeline.
  function truth(dev, ch, T) {
    const D = DEVICES[dev], d = D.design;
    return { vpi: d.vpi * D.vf * (ch / 1311) * (1 + d.tc * (T - 25)), il: d.il + D.ilOff + d.ilT * (T - 25), er: d.er + D.erOff - 0.03 * (T - 25), q: d.q25 + D.qOff - d.qT * (T - 25) - 0.12 * CH.indexOf(ch) };
  }
  // Planted problems, keyed by device@temperature#repeat (the run's real conditions).
  const PLANTS = {
    "C1@85#2": { type: "temp_relabel", hdrT: 25, why: "header says 25 °C, the run was at 85 °C; setup log and stage sensor agree on 85" },
    "B2@25#1": { type: "temp_conflict", hdrT: 55, sensor: null, why: "header says 55 °C, setup log 25 °C, stage sensor not recorded" },
    "A2@55#3": { type: "wl_label", hdrCh: [1331, 1311, 1291, 1271], why: "wavelength labels written in reverse order in the header" },
    "B1@85#1": { type: "swap", swap: [1, 2], why: "1291 and 1311 nm fibres patched to each other's ports" },
    "C2@55#2": { type: "swap", swap: [2, 3], why: "1311 and 1331 nm fibres patched to each other's ports" },
    "A1@25#3": { type: "truncated", vEnd: -1.35, why: "sweep stopped at -1.35 V" },
    "C2@85#1": { type: "truncated", vEnd: 0.5, why: "sweep stopped at +0.50 V" },
    "A1@55#2": { type: "outlier", ilExtra: 3.0, why: "fibre coupling 3.0 dB worse than the other repeats" },
    "B2@85#3": { type: "outlier", ilExtra: 2.2, why: "fibre coupling 2.2 dB worse than the other repeats" },
  };
  const ORPHAN = { id: "R-9199", dev: "C1", T: 25, rep: 4, plant: { type: "orphan", why: "file with no entry in the setup log (an extra repeat saved under a new run id)" } };

  function poisson(lam, r) { if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * gauss(r))); let k = 0, p = 1; const L = Math.exp(-lam); do { k++; p *= r(); } while (p > L); return k - 1; }
  function makeRun(run, r) {
    const p = run.plant || {}, phys = CH.slice();
    if (p.swap) [phys[p.swap[0]], phys[p.swap[1]]] = [phys[p.swap[1]], phys[p.swap[0]]];
    const hdrCh = p.hdrCh || CH, bias = -1 + 2 * r(), ilx = p.ilExtra || 0, vEnd = p.vEnd !== undefined ? p.vEnd : V1;
    const n = Math.round((vEnd - V0) / DV) + 1, cols = [], errs = [], wm = [];
    phys.forEach((ch, i) => {
      const t = truth(run.dev, ch, run.T), eps = Math.pow(10, -t.er / 10), pmax = Math.pow(10, (PIN - t.il - ilx) / 10), b = bias + 0.3 * r();
      cols.push(Array.from({ length: n }, (_, k) => { const V = V0 + k * DV, c = Math.cos(Math.PI * (V - b) / (2 * t.vpi)); return 10 * Math.log10(pmax * (eps + (1 - eps) * c * c) * (1 + 0.003 * gauss(r)) + 2e-5 + 5e-6 * Math.abs(gauss(r))); }));
      errs.push(poisson(BITS * berOfQ(t.q * Math.pow(10, -ilx / 10)), r)); // thermal-noise-limited receiver: Q scales with received power
      wm.push((ch + 0.03 * gauss(r)).toFixed(2));
    });
    const sensor = p.sensor === null ? "n/a" : (run.T + 0.4 * gauss(r)).toFixed(1);
    const head = [`# HYC-SWEEP v1 (synthetic demo file)`, `# run_id: ${run.id}`, `# device: ${run.dev}`, `# temp_C: ${p.hdrT !== undefined ? p.hdrT : run.T}`, `# channels_nm: ${hdrCh.join(",")}`, `# wavemeter_nm: ${wm.join(",")}`, `# stage_sensor_C: ${sensor}`, `# p_in_dBm: ${PIN.toFixed(1)}`, `# sweep_V: ${V0.toFixed(2)}:${DV.toFixed(2)}:${V1.toFixed(2)}`, `# ber_bits: ${BITS.toExponential(1)}`, `# ber_errors: ${errs.join(",")}`];
    const rows = [`V,${hdrCh.map((c) => "P" + c + "_dBm").join(",")}`].concat(Array.from({ length: n }, (_, k) => [(V0 + k * DV).toFixed(2)].concat(cols.map((c) => c[k].toFixed(3))).join(",")));
    return head.concat(rows).join("\n");
  }
  function generate() {
    const r = rng(1311), runs = []; let id = 9101;
    for (const d of DESIGNS) for (const k of [1, 2]) for (const T of TEMPS) for (let rep = 1; rep <= 3; rep++) { const dev = d.id + k; runs.push({ id: "R-" + id++, dev, T, rep, plant: PLANTS[`${dev}@${T}#${rep}`] }); }
    runs.push(ORPHAN);
    const files = runs.map((run) => makeRun(run, r));
    const log = ["run_id,device,setpoint_C,laser_order_nm"].concat(runs.filter((x) => x !== ORPHAN).map((x) => `${x.id},${x.dev},${x.T},${CH.join("/")}`)).join("\n");
    return { runs, files, log };
  }

  // ---------- the pipeline: everything below reads only the file text and the setup log text ----------
  function parse(text) {
    const h = {}, lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean); let i = 0;
    for (; i < lines.length && lines[i].startsWith("#"); i++) { const m = lines[i].match(/^#\s*([a-zA-Z_]+):\s*(.*)$/); if (m) h[m[1]] = m[2].trim(); }
    for (const k of ["run_id", "device", "temp_C", "channels_nm", "wavemeter_nm", "stage_sensor_C", "p_in_dBm", "sweep_V", "ber_bits", "ber_errors"]) if (h[k] === undefined) throw new Error(`header line "${k}" is missing`);
    if (!lines[i] || !lines[i].startsWith("V,")) throw new Error("no data header row starting with V,");
    const ch = h.channels_nm.split(",").map(Number), wm = h.wavemeter_nm.split(",").map(Number), errors = h.ber_errors.split(",").map(Number);
    if (ch.length !== 4 || wm.length !== 4 || errors.length !== 4 || [...ch, ...wm, ...errors].some((x) => !isFinite(x))) throw new Error("channels, wavemeter and error lists need 4 numbers each");
    const V = [], P = [[], [], [], []];
    for (const l of lines.slice(i + 1)) { const v = l.split(",").map(Number); if (v.length !== 5 || v.some((x) => !isFinite(x))) throw new Error(`bad data row "${l.slice(0, 40)}"`); V.push(v[0]); for (let c = 0; c < 4; c++) P[c].push(v[c + 1]); }
    const sw = h.sweep_V.split(":").map(Number), sensor = h.stage_sensor_C === "n/a" ? null : +h.stage_sensor_C;
    return { id: h.run_id, device: h.device, T: +h.temp_C, ch, wm, sensor, pin: +h.p_in_dBm, sweep: { from: sw[0], step: sw[1], to: sw[2] }, bits: +h.ber_bits, errors, V, P };
  }
  function parseLog(text) { const m = {}; for (const l of text.split(/\r?\n/).slice(1)) { const [id, dev, T, order] = l.split(","); if (id) m[id.trim()] = { dev: dev.trim(), T: +T, order: order.split("/").map(Number) }; } return m; }
  function quadFit(xs, ys) { // least-squares y = a x^2 + b x + c, returns vertex
    const x0 = xs[Math.floor(xs.length / 2)]; let S = [0, 0, 0, 0, 0], T = [0, 0, 0];
    xs.forEach((x, i) => { const u = x - x0, y = ys[i]; for (let k = 0; k < 5; k++) S[k] += Math.pow(u, k); for (let k = 0; k < 3; k++) T[k] += y * Math.pow(u, k); });
    const M = [[S[4], S[3], S[2]], [S[3], S[2], S[1]], [S[2], S[1], S[0]]], det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(M), col = (j) => M.map((row, r) => row.map((v, c) => (c === j ? [T[2], T[1], T[0]][r] : v)));
    const a = det(col(0)) / D, b = det(col(1)) / D, c = det(col(2)) / D, u = -b / (2 * a);
    return { x: x0 + u, y: a * u * u + b * u + c };
  }
  // Vpi = distance from a transmission peak to the neighbouring null; ER = peak/null; IL = input power minus peak power.
  function extract(V, dBm, pin) {
    const mw = dBm.map((d) => Math.pow(10, d / 10)), n = mw.length;
    const sm = mw.map((_, i) => { let s = 0, c = 0; for (let k = i - 2; k <= i + 2; k++) if (k >= 0 && k < n) { s += mw[k]; c++; } return s / c; });
    let iMax = 0; sm.forEach((v, i) => { if (v > sm[iMax]) iMax = i; });
    const trough = (dir) => { let j = iMax, best = iMax; while (j + dir >= 0 && j + dir < n) { j += dir; if (sm[j] < sm[best]) best = j; if (sm[j] > 20 * sm[best] && sm[j] > 0.1 * sm[iMax]) break; } return best; };
    const win = (i, w) => { const lo = Math.max(0, i - w), hi = Math.min(n - 1, i + w); return [V.slice(lo, hi + 1), mw.slice(lo, hi + 1)]; };
    const inner = (i, w) => i - w >= 0 && i + w <= n - 1;
    const pk = inner(iMax, 5) ? quadFit(...win(iMax, 5)) : { x: V[iMax], y: mw[iMax] };
    const nulls = [trough(-1), trough(1)].filter((i) => i !== iMax).map((i) => ({ i, edge: !inner(i, 3), f: inner(i, 3) ? quadFit(...win(i, 3)) : { x: V[i], y: mw[i] } }));
    const good = nulls.filter((t) => !t.edge), use = good.length ? good : nulls;
    if (!use.length) return null;
    const vpi = use.reduce((s, t) => s + Math.abs(t.f.x - pk.x), 0) / use.length, ymin = Math.min(...use.map((t) => Math.max(t.f.y, 1e-9)));
    return { vpi, er: 10 * Math.log10(pk.y / ymin), il: pin - 10 * Math.log10(pk.y), vPeak: pk.x, vNull: use.map((t) => t.f.x), fromEdge: !good.length };
  }
  const near = (a, b, tol) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= tol);
  function checkFile(text, log) {
    const out = { notes: [], issues: [], status: "kept" };
    const fail = (type, msg) => { out.status = "excluded"; out.issues.push(type); out.notes.push({ k: "bad", t: msg }); return out; };
    const fix = (type, msg) => { if (out.status === "kept") out.status = "repaired"; out.issues.push(type); out.notes.push({ k: "warn", t: msg }); };
    let f; try { f = parse(text); } catch (e) { out.id = (text.match(/run_id:\s*(\S+)/) || [])[1] || "?"; return fail("unreadable", "Could not read the file: " + e.message); }
    out.f = f; out.id = f.id; out.device = f.device;
    const L = log[f.id];
    if (!L) return fail("orphan", `No setup log entry for ${f.id}, so its device and conditions cannot be confirmed.`);
    if (!DEVICES[f.device] || L.dev !== f.device) return fail("device", `Header says device ${f.device}, setup log says ${L.dev}.`);
    out.design = DEVICES[f.device].design.id;
    // Temperature: the header and the setup log must agree; if not, the stage sensor decides, and without it the run is out.
    out.T = f.T;
    if (Math.abs(f.T - L.T) > 1) {
      if (f.sensor !== null && Math.abs(f.sensor - L.T) <= 3) { out.T = L.T; fix("temp_relabel", `Header says ${f.T} °C, setup log ${L.T} °C, stage sensor ${f.sensor} °C: re-linked to ${L.T} °C.`); }
      else if (f.sensor !== null && Math.abs(f.sensor - f.T) <= 3) fix("temp_log", `Setup log says ${L.T} °C but header and stage sensor (${f.sensor} °C) agree on ${f.T} °C: kept at ${f.T} °C, setup log needs a fix.`);
      else return fail("temp_conflict", `Header says ${f.T} °C, setup log ${L.T} °C and the stage sensor ${f.sensor === null ? "was not recorded" : "reads " + f.sensor + " °C"}: no way to tell which is right.`);
    } else out.notes.push({ k: "good", t: `Temperature ${f.T} °C matches the setup log${f.sensor !== null ? ` (sensor ${f.sensor} °C)` : ""}.` });
    // Wavelength: each data column is linked to the channel the wavemeter saw in it.
    const snap = f.wm.map((w) => CH.find((c) => Math.abs(c - w) <= 2));
    if (snap.some((c) => c === undefined) || new Set(snap).size !== 4) return fail("wavelength", `Wavemeter readings ${f.wm.join(", ")} nm do not map one to one onto the ${CH.join("/")} nm channels.`);
    if (near(f.ch, snap, 0)) out.notes.push({ k: "good", t: "Column labels match the wavemeter." });
    else if (near(L.order, snap, 0)) fix("wl_label", `Header labels columns ${f.ch.join(", ")} nm; setup log and wavemeter say ${snap.join(", ")} nm: labels replaced.`);
    else if (near(f.ch, L.order, 0)) fix("swap", `Header and setup log say ${f.ch.join(", ")} nm but the wavemeter saw ${snap.join(", ")} nm: columns ${f.ch.map((c, i) => (c !== snap[i] ? c : null)).filter(Boolean).join(" and ")} nm were swapped and are re-linked.`);
    else return fail("wavelength", `Header, setup log and wavemeter give three different channel orders.`);
    out.cols = snap;
    // Sweep completeness.
    const expect = Math.round((f.sweep.to - f.sweep.from) / f.sweep.step) + 1;
    if (f.V.length < expect || Math.abs(f.V[f.V.length - 1] - f.sweep.to) > 1e-6) return fail("truncated", `Sweep declared ${f.sweep.from} to ${f.sweep.to} V (${expect} points) but stops at ${f.V[f.V.length - 1]} V after ${f.V.length} points.`);
    out.m = {};
    for (let c = 0; c < 4; c++) { const e = extract(f.V, f.P[c], f.pin); if (!e || e.fromEdge) return fail("no_null", `No complete peak-to-null half period in the ${snap[c]} nm column.`); out.m[snap[c]] = { ...e, errors: f.errors[c], bits: f.bits }; }
    out.notes.push({ k: "good", t: `Sweep complete (${f.V.length} points); Vπ, ER and IL extracted for all four channels.` });
    return out;
  }
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  function pipeline(files, logText) {
    const log = parseLog(logText), res = files.map((t) => checkFile(t, log));
    // Outlier repeats: compare each run with the median of its device-and-temperature group.
    const groups = {};
    res.filter((r) => r.status !== "excluded").forEach((r) => (groups[r.device + "@" + r.T] = groups[r.device + "@" + r.T] || []).push(r));
    for (const g of Object.values(groups)) {
      if (g.length < 3) continue;
      const il = g.map((r) => mean(CH.map((c) => r.m[c].il))), vp = g.map((r) => mean(CH.map((c) => r.m[c].vpi / c)));
      const mIl = median(il), mVp = median(vp);
      g.forEach((r, i) => {
        if (il[i] - mIl > 1.5) { r.status = "excluded"; r.issues.push("outlier"); r.notes.push({ k: "bad", t: `Mean insertion loss ${il[i].toFixed(2)} dB is ${(il[i] - mIl).toFixed(2)} dB above the median of its ${g.length} repeats (${r.device}, ${r.T} °C): likely a coupling fault, rerun.` }); }
        else if (Math.abs(vp[i] / mVp - 1) > 0.05) { r.status = "excluded"; r.issues.push("outlier"); r.notes.push({ k: "bad", t: `Vπ is ${(100 * (vp[i] / mVp - 1)).toFixed(1)}% off the median of its ${g.length} repeats.` }); }
      });
    }
    return res;
  }
  // Face-value reading: header labels as written, every file included, BER averaged over all runs of a channel.
  function faceValue(files) {
    const out = [];
    for (const t of files) { let f; try { f = parse(t); } catch (e) { continue; } if (!DEVICES[f.device]) continue; f.ch.forEach((ch, c) => { const e = extract(f.V, f.P[c], f.pin); out.push({ design: DEVICES[f.device].design.id, T: f.T, ch, vpi: e ? e.vpi : NaN, il: e ? e.il : NaN, er: e ? e.er : NaN, ber: f.errors[c] / f.bits }); }); }
    return out;
  }
  function tables(res, face, lim) {
    const T = {};
    for (const d of DESIGNS) {
      const rows = [];
      for (const ch of CH) for (const t of TEMPS) {
        const runs = res.filter((r) => r.status !== "excluded" && r.design === d.id && r.T === t), m = runs.map((r) => r.m[ch]);
        const err = m.reduce((s, x) => s + x.errors, 0), bits = m.reduce((s, x) => s + x.bits, 0);
        const per = m.map((x) => (x.errors ? x.errors / x.bits : 3 / x.bits)), over = per.filter((b) => b > lim).length;
        const fv = face.filter((x) => x.design === d.id && x.T === t && x.ch === ch);
        const tv = mean([1, 2].map((k) => truth(d.id + k, ch, t).vpi)), ti = mean([1, 2].map((k) => truth(d.id + k, ch, t).il));
        rows.push({ ch, T: t, n: runs.length, devs: new Set(runs.map((r) => r.device)).size, vpi: mean(m.map((x) => x.vpi)), er: mean(m.map((x) => x.er)), il: mean(m.map((x) => x.il)), ber: err ? err / bits : 3 / bits, zero: !err, worst: Math.max(...per), over,
          fVpi: mean(fv.map((x) => x.vpi)), fIl: mean(fv.map((x) => x.il)), fN: fv.length, tVpi: tv, tIl: ti });
      }
      const faceBer = {}; for (const ch of CH) faceBer[ch] = mean(face.filter((x) => x.design === d.id && x.ch === ch).map((x) => x.ber));
      T[d.id] = { rows, faceBer };
    }
    return T;
  }

  // ---------- rendering ----------
  let DATA, FILES, RES, FACE, TAB = "A", SEL = 0;
  const $ = (id) => document.getElementById(id);
  const pill = (k, t) => `<span class="pill ${k}">${t}</span>`;
  const LABEL = { temp_relabel: "temperature label", temp_log: "temperature label", temp_conflict: "temperature label", wl_label: "wavelength label", swap: "swapped channels", truncated: "truncated sweep", outlier: "outlier run", orphan: "no setup log entry", unreadable: "unreadable", device: "device mismatch", wavelength: "wavelength", no_null: "no full half period" };
  const PLANT_ISSUE = { temp_relabel: "temp_relabel", temp_conflict: "temp_conflict", wl_label: "wl_label", swap: "swap", truncated: "truncated", outlier: "outlier", orphan: "orphan" };
  function sweepSvg(r) {
    const f = r.f; if (!f) return '<p class="note">Nothing to plot.</p>';
    const W = 560, H = 220, L = 44, B = 28, Tp = 10, R = 10, cols = ["#2f5bea", "#1f7a4d", "#c08a2c", "#a15fb0"];
    const all = f.P.flat(), lo = Math.floor(Math.min(...all) / 5) * 5, hi = Math.ceil(Math.max(...all) / 5) * 5;
    const x = (v) => L + ((v - V0) / (V1 - V0)) * (W - L - R), y = (p) => Tp + (1 - (p - lo) / (hi - lo)) * (H - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Transmitted power against bias voltage">`;
    for (let p = lo; p <= hi; p += 10) s += `<line x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(p) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${p}</text>`;
    for (let v = V0; v <= V1; v += 2) s += `<text x="${x(v)}" y="${H - 12}" font-size="10" text-anchor="middle" fill="#5d6170">${v} V</text>`;
    f.P.forEach((col, c) => { s += `<path d="${col.map((p, k) => `${k ? "L" : "M"}${x(f.V[k]).toFixed(1)},${y(p).toFixed(1)}`).join("")}" fill="none" stroke="${cols[c]}" stroke-width="1.4"/>`; });
    if (r.m) r.cols.forEach((ch, c) => { const m = r.m[ch]; if (m) s += `<circle cx="${x(m.vPeak)}" cy="${y(f.pin - m.il)}" r="3.5" fill="${cols[c]}"/>`; });
    if (f.V.length && f.V[f.V.length - 1] < V1) s += `<line x1="${x(f.V[f.V.length - 1])}" x2="${x(f.V[f.V.length - 1])}" y1="${Tp}" y2="${H - B}" stroke="#b3261e" stroke-dasharray="4 3"/>`;
    const lab = r.cols || f.ch;
    return s + `<text x="${L}" y="${H}" font-size="10" fill="#5d6170">dBm</text></svg><div class="row small" style="gap:12px">${lab.map((c, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${cols[i]};vertical-align:middle"></span> column ${i + 1}: ${c} nm${r.cols && r.cols[i] !== f.ch[i] ? ` (labelled ${f.ch[i]})` : ""}</span>`).join("")}</div>`;
  }
  function render() {
    const lim = +$("hyc-lim").value, TB = tables(RES, FACE, lim);
    const cnt = (s) => RES.filter((r) => r.status === s).length;
    // Answer key check: compare what the pipeline found with what the generator planted.
    let found = 0, missed = [], extra = [];
    DATA.runs.forEach((run, i) => { const r = RES[i], want = run.plant && PLANT_ISSUE[run.plant.type]; if (want) { if (r.issues.includes(want)) found++; else missed.push(run.id); } else if (r.issues.length) extra.push(run.id); });
    const planted = DATA.runs.filter((x) => x.plant).length, edited = FILES.some((t, i) => t !== DATA.files[i]);
    $("hyc-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Files checked</div><div class="stat">${FILES.length}</div><div class="note">${cnt("kept")} kept as written · ${cnt("repaired")} re-linked · ${cnt("excluded")} excluded</div></div>
      <div class="card"><div class="label">Planted problems found</div><div class="stat">${found}/${planted}</div><div class="note">${missed.length ? "Missed: " + missed.join(", ") : "None missed"} · ${extra.length ? "Flagged but not planted: " + extra.join(", ") : "no false alarms"}${edited ? " · files edited by you" : ""}</div></div>
      <div class="card"><div class="label">Largest Vπ error vs the generator's truth</div><div class="stat">${(100 * Math.max(...DESIGNS.flatMap((d) => TB[d.id].rows.map((x) => Math.abs(x.vpi / x.tVpi - 1))))).toFixed(1)}% <small>checked</small></div><div class="note">Face value: ${(100 * Math.max(...DESIGNS.flatMap((d) => TB[d.id].rows.map((x) => Math.abs(x.fVpi / x.tVpi - 1))))).toFixed(1)}% in the worst condition.</div></div></div>`;
    $("hyc-designs").innerHTML = `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Design</th><th>Vπ at 1311 nm, 25 °C</th><th>Vπ change 25 to 85 °C</th><th>IL at 1311 nm, 25 °C</th><th>Conditions within the BER limit</th><th>Weakest condition</th></tr>${DESIGNS.map((d) => {
      const rs = TB[d.id].rows, a = rs.find((x) => x.ch === 1311 && x.T === 25), b = rs.find((x) => x.ch === 1311 && x.T === 85), ok = rs.filter((x) => !x.over).length, w = rs.slice().sort((p, q) => q.worst - p.worst)[0];
      return `<tr><td><b>${d.id}</b> <span class="note">${d.what}</span></td><td class="mono">${a.vpi.toFixed(2)} V</td><td class="mono">${(b.vpi / a.vpi - 1) >= 0 ? "+" : ""}${(100 * (b.vpi / a.vpi - 1)).toFixed(1)}%</td><td class="mono">${a.il.toFixed(2)} dB</td><td>${pill(ok === rs.length ? "good" : "bad", `${ok}/${rs.length}`)}</td><td class="small">${w.ch} nm, ${w.T} °C: worst run ${fmtBer(w.worst)}</td></tr>`; }).join("")}</table></div>`;
    $("hyc-tabs").innerHTML = DESIGNS.map((d) => `<button data-d="${d.id}" class="${d.id === TAB ? "on" : ""}">Design ${d.id}</button>`).join("");
    $("hyc-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { TAB = b.dataset.d; render(); }));
    const D = TB[TAB], rs = D.rows;
    $("hyc-table").innerHTML = `<div class="tablewrap"><table><tr><th>Channel</th><th>Stage</th><th>Runs kept</th><th>Vπ (V)</th><th>ER (dB)</th><th>IL (dB)</th><th>BER, pooled</th><th>Worst single run</th><th>Runs over limit</th></tr>${rs.map((x) => `<tr><td>${x.T === 25 ? `<b>${x.ch} nm</b>` : ""}</td><td>${x.T} °C</td><td>${x.n} <span class="note">(${x.devs} dev)</span></td>
      <td class="mono">${x.vpi.toFixed(3)}${Math.abs(x.fVpi / x.vpi - 1) > 0.01 ? `<div class="note">face value ${isNaN(x.fVpi) ? "n/a" : x.fVpi.toFixed(3)}</div>` : ""}</td><td class="mono">${x.er.toFixed(1)}</td>
      <td class="mono">${x.il.toFixed(2)}${Math.abs(x.fIl - x.il) > 0.2 ? `<div class="note">face value ${x.fIl.toFixed(2)}</div>` : ""}</td>
      <td class="mono">${x.zero ? "&lt; " : ""}${fmtBer(x.ber)}</td><td class="mono">${fmtBer(x.worst)}</td><td>${pill(x.over ? "bad" : "good", x.over ? `${x.over} of ${x.n}` : "none")}</td></tr>`).join("")}</table></div>`;
    // Runs excluded or re-linked for this design.
    const mine = RES.filter((r) => r.design === TAB || (!r.design && r.device && r.device[0] === TAB));
    const odd = mine.filter((r) => r.status !== "kept");
    $("hyc-excl").innerHTML = `<div class="card"><div class="label">Design ${TAB}: runs excluded or re-linked (${odd.length} of ${mine.length})</div>${odd.length ? odd.map((r) => `<div class="small" style="margin:8px 0">${pill(r.status === "excluded" ? "bad" : "warn", r.status === "excluded" ? "excluded" : "re-linked")} <b class="mono">${esc(r.id)}</b> ${esc(r.device || "")} · ${r.issues.map((i) => LABEL[i] || i).join(", ")}<div class="note">${r.notes.filter((n) => n.k !== "good").map((n) => esc(n.t)).join(" ")}</div></div>`).join("") : '<p class="note">None.</p>'}</div>`;
    // What reading the files at face value would have concluded.
    const diffs = rs.filter((x) => Math.abs(x.fVpi / x.vpi - 1) > 0.01 || isNaN(x.fVpi)).sort((p, q) => Math.abs(q.fVpi / q.vpi - 1) - Math.abs(p.fVpi / p.vpi - 1)).slice(0, 4);
    const verd = CH.map((ch) => { const fb = D.faceBer[ch], bad = rs.filter((x) => x.ch === ch && x.over); return { ch, fb, fOk: fb <= lim, cOk: !bad.length, bad }; });
    $("hyc-naive").innerHTML = `<div class="card"><div class="label">Face value vs checked, design ${TAB}</div>
      <div class="small"><b>BER averaged over all runs of a channel</b> (every temperature and device in one number) against the BER limit ${fmtBer(lim)}:</div>
      ${verd.map((v) => `<div class="small" style="margin:6px 0">${v.ch} nm: average ${fmtBer(v.fb)} ${pill(v.fOk ? "good" : "bad", v.fOk ? "passes" : "fails")} · run by run ${pill(v.cOk ? "good" : "bad", v.cOk ? "passes" : "fails at " + v.bad.map((x) => x.T + " °C").join(", "))}${v.fOk !== v.cOk ? ` ${pill("warn", v.fOk ? "average looks better" : "average looks worse")}` : ""}</div>`).join("")}
      <div class="small" style="margin-top:10px"><b>Vπ by header labels</b>, largest differences from the checked table:</div>
      ${diffs.length ? diffs.map((x) => `<div class="small mono">${x.ch} nm ${x.T} °C: ${isNaN(x.fVpi) ? "n/a" : x.fVpi.toFixed(3)} V vs ${x.vpi.toFixed(3)} V (generator truth ${x.tVpi.toFixed(3)}), ${x.fN} vs ${x.n} runs</div>`).join("") : '<p class="note">No condition differs by more than 1%.</p>'}</div>`;
    // File inspector.
    $("hyc-file").innerHTML = RES.map((r, i) => `<option value="${i}"${i === SEL ? " selected" : ""}>${esc(r.id)} · ${esc(r.device || "?")} · ${r.T !== undefined ? r.T + " °C" : "?"} · ${r.status}${r.issues.length ? " (" + r.issues.map((x) => LABEL[x] || x).join(", ") + ")" : ""}</option>`).join("");
    inspect();
  }
  function inspect() {
    const r = RES[SEL], plant = DATA.runs[SEL] && DATA.runs[SEL].plant;
    $("hyc-raw").value = FILES[SEL];
    $("hyc-plot").innerHTML = sweepSvg(r);
    $("hyc-checks").innerHTML = `<div class="label">Checks for ${esc(r.id)}: ${pill(r.status === "kept" ? "good" : r.status === "repaired" ? "warn" : "bad", r.status === "repaired" ? "re-linked" : r.status)}</div>${r.notes.map((n) => `<div class="small" style="margin:5px 0">${pill(n.k, n.k === "good" ? "ok" : n.k === "warn" ? "fixed" : "out")} ${esc(n.t)}</div>`).join("")}
      ${r.m ? `<div class="tablewrap" style="margin-top:8px"><table><tr><th>Channel</th><th>Vπ (V)</th><th>ER (dB)</th><th>IL (dB)</th><th>Errors / bits</th></tr>${CH.map((c) => r.m[c] ? `<tr><td>${c} nm</td><td class="mono">${r.m[c].vpi.toFixed(3)}</td><td class="mono">${r.m[c].er.toFixed(1)}</td><td class="mono">${r.m[c].il.toFixed(2)}</td><td class="mono">${r.m[c].errors} / ${r.m[c].bits.toExponential(0)}</td></tr>` : "").join("")}</table></div>` : ""}
      ${plant && FILES[SEL] === DATA.files[SEL] ? `<p class="small note" style="margin-top:8px">Answer key: planted ${esc(LABEL[plant.type] || plant.type)}, ${esc(plant.why)}.</p>` : ""}`;
  }
  function rerun() { RES = pipeline(FILES, DATA.log); FACE = faceValue(FILES); render(); }
  window.addEventListener("DOMContentLoaded", () => {
    DATA = generate(); FILES = DATA.files.slice();
    $("hyc-log").textContent = DATA.log.split("\n").slice(0, 6).join("\n") + `\n… ${DATA.runs.length - 1} runs in the log; file R-9199 has no entry`;
    $("hyc-lim").onchange = render;
    $("hyc-file").onchange = () => { SEL = +$("hyc-file").value; inspect(); };
    $("hyc-recheck").onclick = () => { FILES[SEL] = $("hyc-raw").value; rerun(); };
    $("hyc-reset").onclick = () => { FILES = DATA.files.slice(); rerun(); };
    rerun();
  });
})();
