/* Tile quality test set (demo). Fourteen synthetic production batches of a foam-formed wood fibre ceiling tile
   (40 mm, hung with a 200 mm air gap), from fibre intake through forming, drying and fire-salt treatment to the
   finished board, recorded the way a plant would: fibre lot, line, inline basis-weight scanner and thickness gauges
   per lane and hour, dryer log, a shift-end reference plate check and one lab sample. Traps are planted on purpose:
   a fibre supply change, a dryer running warm late in the run, scanner drift over a long shift, uneven thickness,
   a lab sample taken from the best part of the run, a new line that behaves differently from the pilot line, and
   normal batches. Each batch carries a hand-marked pass or fail and the reason, checked against the true board.
   Quality check versions run on the recorded data and are scored on failed batches caught, good batches rejected,
   and per line. Acoustics: Miki's porous-layer model with an air gap, field incidence, rated by the EN ISO 11654
   method. The flow resistivity calibration, fire-salt rule and tolerances are invented placeholders.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Acoustics: porous layer + air gap, statistical absorption, EN ISO 11654 rating ----------
  const C = (re, im) => ({ re, im: im || 0 });
  const add = (a, b) => C(a.re + b.re, a.im + b.im), sub = (a, b) => C(a.re - b.re, a.im - b.im);
  const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
  const csqrt = (a) => { const r = Math.hypot(a.re, a.im); const im = Math.sqrt(Math.max(0, (r - a.re) / 2)); return C(Math.sqrt((r + a.re) / 2), a.im < 0 ? -im : im); };
  const ctan = (z) => { const d = Math.cos(2 * z.re) + Math.cosh(2 * z.im); return C(Math.sin(2 * z.re) / d, Math.sinh(2 * z.im) / d); };
  const RHO0 = 1.204, C0 = 343, Z0 = RHO0 * C0, J = C(0, 1), GAP = 0.2;
  // Miki (1990) characteristic impedance and wavenumber of a porous layer of flow resistivity sig (Pa·s/m²), e^{jwt} convention.
  function miki(f, sig) { const X = f / sig, w = 2 * Math.PI * f; return { Zc: C(Z0 * (1 + 0.0699 * X ** -0.632), -Z0 * 0.107 * X ** -0.632), k: C((w / C0) * (1 + 0.1093 * X ** -0.618), -(w / C0) * 0.1597 * X ** -0.618) }; }
  // Absorption at incidence angle th of a layer of thickness d (m) over an air gap on a rigid backing (extended reaction).
  function alphaAt(f, sig, d, th) {
    const k0 = (2 * Math.PI * f) / C0, { Zc, k } = miki(f, sig), ct = Math.cos(th), kx = k0 * Math.sin(th);
    const kz = csqrt(sub(mul(k, k), C(kx * kx))), Zn = mul(Zc, div(k, kz));
    const Zb = C(0, -(Z0 / ct) / Math.tan(k0 * ct * GAP)), T = ctan(mul(kz, C(d)));
    const Zs = div(mul(Zn, add(Zb, mul(J, mul(Zn, T)))), add(Zn, mul(J, mul(Zb, T))));
    const z = mul(Zs, C(ct)), r = div(sub(z, C(Z0)), add(z, C(Z0)));
    return 1 - (r.re * r.re + r.im * r.im);
  }
  const LIM = (78 * Math.PI) / 180, NA = 60; // field incidence, 0 to 78 degrees, Paris weighting sin(2θ)
  function alphaStat(f, sig, d) { let s = 0, n = 0; for (let i = 0; i < NA; i++) { const th = ((i + 0.5) * LIM) / NA, w = Math.sin(2 * th); s += alphaAt(f, sig, d, th) * w; n += w; } return s / n; }
  const OCT = [125, 250, 500, 1000, 2000, 4000];
  const r05 = (x) => Math.min(1, Math.max(0, Math.round(x * 20) / 20));
  // EN ISO 11654: practical coefficient per octave = mean of the three one-third-octave values, rounded to 0.05, capped at 1.00.
  const practical = (sig, d) => OCT.map((f) => r05([f / 2 ** (1 / 3), f, f * 2 ** (1 / 3)].reduce((s, g) => s + alphaStat(g, sig, d), 0) / 3));
  const REF = [0.8, 1, 1, 1, 0.9]; // reference curve, 250 Hz to 4 kHz
  // Shift the reference curve down in 0.05 steps until the unfavourable deviations sum to 0.10 or less; alpha_w is its 500 Hz value.
  function rate(ap) { for (let s = 20; s >= 0; s--) { const ref = REF.map((r) => Math.max(0, r - (20 - s) / 20)); const dev = ap.slice(1).reduce((t, v, i) => t + Math.max(0, ref[i] - v), 0); if (dev <= 0.1 + 1e-9) return { aw: s / 20, ref }; } return { aw: 0, ref: REF.map(() => 0) }; }
  const CLASS = (aw) => (aw >= 0.9 ? "A" : aw >= 0.8 ? "B" : aw >= 0.6 ? "C" : aw >= 0.3 ? "D" : aw >= 0.15 ? "E" : "not classified");
  const cache = {};
  function awOf(sig, tmm) { const key = Math.round(sig / 50) + ":" + Math.round(tmm * 10); if (!cache[key]) { const ap = practical(Math.round(sig / 50) * 50, Math.round(tmm * 10) / 10000); cache[key] = { ap, ...rate(ap) }; } return cache[key]; }

  // ---------- Plant constants (all invented) ----------
  const SIG0 = 19000, RHO_REF = 60, EXP = 1.6;          // synthetic calibration: sig = SIG0 * (rho / 60)^1.6 on the pilot line
  const LINE_PHI = { "PL-1": 1, "L-2": 0.65 };          // the new line forms a more open structure at the same density (invented)
  const T_NOM = 40, T_TOL = 1.5, AW_MIN = 0.9, SALT_MIN = 8.0, WIN = [55, 65], LANES = 5, SET = 140;
  const LOTS = { "FL-9301": { sup: "Fibrelka CTMP (invented)", coarse: 18.2 }, "FL-9302": { sup: "Fibrelka CTMP (invented)", coarse: 18.5 }, "FL-9310": { sup: "Norvantis Pulp (invented), first delivery", coarse: 24.9 } };
  // Batch plans. dW: fractional basis-weight change, dT: thickness change in mm, for a given lane (0-4) and hour.
  const NONE = () => ({ dW: 0, dT: 0 });
  const PLANS = [
    { id: "B-9301", line: "PL-1", tag: "normal batch", title: "Pilot line, standard run", lot: "FL-9301", rho: 60, phi: 1, S: 205, H: 8, smp: [2, 1], mod: NONE, gold: { pass: true, why: "Every lane and hour is in spec: class A absorption, salt above 8.0 %, thickness within ±1.5 mm." } },
    { id: "B-9302", line: "PL-1", tag: "normal batch", title: "Pilot line, standard run, later lot", lot: "FL-9302", rho: 60.5, phi: 1, S: 205, H: 8, smp: [1, 4], mod: NONE, gold: { pass: true, why: "In spec everywhere." } },
    { id: "B-9303", line: "PL-1", tag: "fibre supply change", title: "First delivery from a new pulp supplier", lot: "FL-9310", rho: 57, phi: 0.7, S: 205, H: 8, smp: [2, 2], mod: NONE, gold: { pass: false, reason: "absorption", why: "The coarser fibre gives a lower density and a more open structure: airflow resistivity falls to about 12 000 Pa·s/m² and the whole board rates αw 0.85 (class B). The density is still inside the pilot window." } },
    { id: "B-9304", line: "PL-1", tag: "dryer running warm", title: "Dryer zone 3 drifts warm in the last three hours", lot: "FL-9301", rho: 60, phi: 1, S: 205, H: 8, smp: [2, 1], dry: (h) => (h >= 5 ? 3.6 + 0.6 * (h - 5) : 0), mod: (l, h) => ({ dW: 0, dT: h >= 5 ? -2.2 : 0 }), gold: { pass: false, reason: "thickness", why: "In hours 6 to 8 the board shrinks by about 2.2 mm (invented response), so 15 of 40 lane-hours are under 38.5 mm. The lab sample was taken in hour 2." } },
    { id: "B-9305", line: "PL-1", tag: "normal batch with a dryer blip", title: "One hour 4.5 °C over set point, no effect on the board", lot: "FL-9302", rho: 60, phi: 1, S: 205, H: 8, smp: [3, 5], dry: (h) => (h === 3 ? 4.5 : 0), mod: NONE, gold: { pass: true, why: "The excursion lasted one hour and the gauges show no change in thickness or weight. In spec everywhere." } },
    { id: "B-9306", line: "PL-1", tag: "uneven thickness", title: "Lane 5 formed thin for the whole run", lot: "FL-9301", rho: 60, phi: 1, S: 205, H: 8, smp: [2, 3], mod: (l) => ({ dW: l === 4 ? -2 / 40 : 0, dT: l === 4 ? -2 : 0 }), gold: { pass: false, reason: "thickness", why: "Lane 5 is about 38.0 mm for all 8 hours: 8 of 40 lane-hours (20 %) out of tolerance. The lab sample came from lane 3." } },
    { id: "B-9307", line: "PL-1", tag: "unrepresentative test sample", title: "Heavy edges, sample cut from the centre in hour 1", lot: "FL-9302", rho: 60, phi: 1, S: 205, H: 8, smp: [2, 0], mod: (l) => ({ dW: l === 0 || l === 4 ? 0.15 : 0, dT: 0 }), gold: { pass: false, reason: "fire", why: "Lanes 1 and 5 carry 15 % more fibre, so the same salt spray gives about 7.4 % salt there, under the 8.0 % placeholder: 16 of 40 lane-hours. The centre sample looks fine." } },
    { id: "B-9308", line: "PL-1", tag: "sensor drift over a long shift", title: "Ten-hour shift, basis-weight scanner reads heavier as it warms", lot: "FL-9301", rho: 60, phi: 1, S: 205, H: 10, smp: [2, 6], drift: 0.03, mod: NONE, gold: { pass: true, why: "The board is in spec. The scanner drifts by +0.03 kg/m² per hour (the shift-end reference plate reads +0.30 kg/m²), which makes late hours look heavy and under-salted." } },
    { id: "B-9309", line: "L-2", tag: "new line, normal batch", title: "New line, standard recipe for L-2", lot: "FL-9302", rho: 66.5, phi: 1, S: 228, H: 8, smp: [2, 2], mod: NONE, gold: { pass: true, why: "In spec everywhere. L-2 runs denser than the pilot line to reach the same absorption, so its density is outside the pilot window." } },
    { id: "B-9310", line: "L-2", tag: "new line, normal batch", title: "New line, standard recipe, second shift", lot: "FL-9301", rho: 66.5, phi: 1, S: 228, H: 8, smp: [1, 5], mod: NONE, gold: { pass: true, why: "In spec everywhere." } },
    { id: "B-9311", line: "L-2", tag: "new line behaves differently", title: "New line run at the pilot line's density", lot: "FL-9302", rho: 61, phi: 1, S: 228, H: 8, smp: [2, 3], mod: NONE, gold: { pass: false, reason: "absorption", why: "At 61 kg/m³ the L-2 structure has an airflow resistivity of about 12 700 Pa·s/m² and rates αw 0.85 everywhere. On the pilot line the same density would be class A." } },
    { id: "B-9312", line: "L-2", tag: "uneven thickness", title: "New line, lane 1 formed thick", lot: "FL-9301", rho: 66.5, phi: 1, S: 228, H: 8, smp: [3, 4], mod: (l) => ({ dW: l === 0 ? 2 / 40 : 0, dT: l === 0 ? 2 : 0 }), gold: { pass: false, reason: "thickness", why: "Lane 1 is about 42 mm for the whole run: 8 of 40 lane-hours out of tolerance." } },
    { id: "B-9313", line: "L-2", tag: "salt recipe copied from the pilot line", title: "New line sprayed at the pilot line's salt rate", lot: "FL-9302", rho: 66.5, phi: 1, S: 205, H: 8, smp: [2, 1], mod: NONE, gold: { pass: false, reason: "fire", why: "205 g/m² on a 2.66 kg/m² board is about 7.7 % salt everywhere, under the 8.0 % placeholder." } },
    { id: "B-9314", line: "L-2", tag: "new line, normal batch", title: "New line, standard recipe, after a lot change", lot: "FL-9301", rho: 66.5, phi: 1, S: 228, H: 8, smp: [0, 6], mod: NONE, gold: { pass: true, why: "In spec everywhere." } },
  ];

  // ---------- Generate the true board and the recorded data ----------
  const gauss = (r) => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) / Math.sqrt(0.5); };
  const BATCHES = PLANS.map((p, bi) => {
    const r = rng(9301 + bi * 101), n = () => gauss(r), cells = [], seen = [], dry = [];
    for (let l = 0; l < LANES; l++) {
      cells.push([]); seen.push([]);
      for (let h = 0; h < p.H; h++) {
        const m = p.mod(l, h), w = (p.rho * T_NOM) / 1000 * (1 + m.dW + 0.004 * n()), t = T_NOM + m.dT + 0.12 * n(), rho = (w / t) * 1000;
        const sig = SIG0 * LINE_PHI[p.line] * p.phi * (rho / RHO_REF) ** EXP, salt = (p.S / (w * 1000)) * 100;
        cells[l].push({ w, t, rho, sig, salt });
        seen[l].push({ w: w * (1 + 0.003 * n()) + (p.drift || 0) * (h + 1), t: t + 0.06 * n() });
      }
    }
    for (let h = 0; h < p.H; h++) dry.push(SET + 0.6 * n() + (p.dry ? p.dry(h) : 0));
    const sc = cells[p.smp[0]][p.smp[1]];
    const sample = { lane: p.smp[0], hour: p.smp[1], rho: sc.rho * (1 + 0.006 * n()), t: sc.t + 0.04 * n(), sig: sc.sig * (1 + 0.02 * n()), salt: sc.salt * (1 + 0.006 * n()) };
    const refPlate = (p.drift || 0) * p.H + 0.002 * n();
    return { ...p, cells, seen, dry, sample, refPlate };
  });
  const cellOk = (aw, salt, t, checkT) => ({ abs: aw >= AW_MIN, fire: salt >= SALT_MIN, thick: !checkT || Math.abs(t - T_NOM) <= T_TOL });
  function truth(b) {
    const grid = b.cells.map((row) => row.map((c) => { const a = awOf(c.sig, c.t); return { ...cellOk(a.aw, c.salt, c.t, true), aw: a.aw, c }; }));
    const all = grid.flat(), bad = all.filter((x) => !x.abs || !x.fire || !x.thick);
    return { grid, bad: bad.length, n: all.length, pass: bad.length / all.length <= 0.05, abs: all.filter((x) => !x.abs).length, fire: all.filter((x) => !x.fire).length, thick: all.filter((x) => !x.thick).length };
  }
  const TRUTH = BATCHES.map(truth);

  // ---------- Quality check versions ----------
  const OPTS = [
    { k: "abs", label: "Absorption check", sel: [["window", "pilot density window, 55 to 65 kg/m³"], ["density", "predict αw from density (pilot calibration)"], ["airflow", "predict αw from the lab sample's airflow resistivity"]] },
    { k: "where", label: "Judge the batch on", sel: [["sample", "the lab sample only"], ["board", "every lane and hour from the inline gauges"]] },
    { k: "drift", label: "Correct scanner drift using the shift-end reference plate check" },
    { k: "thick", label: "Check thickness against ±1.5 mm (placeholder tolerance)" },
    { k: "dryer", label: "Dryer log", sel: [["ignore", "ignore it"], ["alarm", "reject if any hour runs more than 3 °C over set point"]] },
    { k: "share", label: "Allowed out-of-spec share of the board (placeholder)", sel: [["0", "0 %"], ["5", "5 %"], ["10", "10 %"]] },
  ];
  const VERSIONS = {
    v1: { abs: "window", where: "sample", drift: false, thick: true, dryer: "ignore", share: "5" },
    v2: { abs: "density", where: "board", drift: false, thick: true, dryer: "alarm", share: "5" },
  };
  function check(b, o) {
    const s = b.sample, absOk = (rho, t, sigS, rhoS) => {
      if (o.abs === "window") return { ok: rho >= WIN[0] && rho <= WIN[1], aw: null };
      const sig = o.abs === "density" ? SIG0 * (rho / RHO_REF) ** EXP : sigS * (rho / rhoS) ** EXP;
      const aw = awOf(sig, t).aw; return { ok: aw >= AW_MIN, aw };
    };
    let grid;
    if (o.where === "sample") {
      const a = absOk(s.rho, s.t, s.sig, s.rho);
      grid = [[{ abs: a.ok, fire: s.salt >= SALT_MIN, thick: !o.thick || Math.abs(s.t - T_NOM) <= T_TOL, aw: a.aw, rho: s.rho, salt: s.salt, t: s.t }]];
    } else {
      grid = b.seen.map((row) => row.map((c, h) => {
        const w = c.w - (o.drift ? (b.refPlate * (h + 1)) / b.H : 0), rho = (w / c.t) * 1000, salt = (b.S / (w * 1000)) * 100, a = absOk(rho, c.t, s.sig, s.rho);
        return { abs: a.ok, fire: salt >= SALT_MIN, thick: !o.thick || Math.abs(c.t - T_NOM) <= T_TOL, aw: a.aw, rho, salt, t: c.t };
      }));
    }
    const all = grid.flat(), bad = all.filter((x) => !x.abs || !x.fire || !x.thick).length, why = [];
    const cnt = (k) => all.filter((x) => !x[k]).length;
    if (cnt("abs")) why.push(`absorption: ${cnt("abs")} of ${all.length} ${o.where === "sample" ? "sample" : "lane-hours"} ${o.abs === "window" ? "outside the density window" : "below αw 0.90"}`);
    if (cnt("fire")) why.push(`fire salt: ${cnt("fire")} of ${all.length} under ${SALT_MIN.toFixed(1)} %`);
    if (cnt("thick")) why.push(`thickness: ${cnt("thick")} of ${all.length} out of tolerance`);
    const hot = o.dryer === "alarm" ? b.dry.findIndex((x) => x > SET + 3) : -1;
    if (hot >= 0) why.push(`dryer alarm in hour ${hot + 1} (${b.dry[hot].toFixed(1)} °C)`);
    const share = bad / all.length, pass = (o.where === "sample" ? bad === 0 : share <= +o.share / 100) && hot < 0;
    const reasons = new Set([cnt("abs") && "absorption", cnt("fire") && "fire", cnt("thick") && "thickness", hot >= 0 && "dryer"].filter(Boolean));
    return { grid, pass, why, share, reasons };
  }
  function scoreAll(o) {
    const S = BATCHES.map((b, i) => { const r = check(b, o), g = b.gold; return { b, r, t: TRUTH[i], pass: r.pass === g.pass, caught: !g.pass && !r.pass, falseRej: g.pass && !r.pass, rightReason: !g.pass && !r.pass && r.reasons.has(g.reason) }; });
    const by = (line) => { const xs = S.filter((x) => !line || x.b.line === line); return { fails: xs.filter((x) => !x.b.gold.pass).length, good: xs.filter((x) => x.b.gold.pass).length, caught: xs.filter((x) => x.caught).length, fr: xs.filter((x) => x.falseRej).length, right: xs.filter((x) => x.pass).length, n: xs.length, reason: xs.filter((x) => x.rightReason).length }; };
    return { S, all: by(null), pl: by("PL-1"), l2: by("L-2") };
  }

  // ---------- Rendering ----------
  let current = "v1", own = { ...VERSIONS.v2 }, sel = 0;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  const COL = { ok: "#cfe9d9", abs: "#e8796f", fire: "#f2b84b", thick: "#9b8bd6" };
  const cellCol = (x) => (!x.abs ? COL.abs : !x.fire ? COL.fire : !x.thick ? COL.thick : COL.ok);
  function heat(grid, title, sample) {
    const H = grid[0].length;
    return `<div class="label">${title}</div><table class="ais-heat"><tr><th></th>${Array.from({ length: H }, (_, h) => `<th>${grid.length === 1 ? "lab sample" : "h" + (h + 1)}</th>`).join("")}</tr>${grid.map((row, l) => `<tr><th>lane ${grid.length === 1 ? sample.lane + 1 : l + 1}</th>${row.map((x, h) => { const c = x.c || x;
      return `<td style="background:${cellCol(x)}" title="ρ ${c.rho.toFixed(1)} kg/m³ · t ${c.t.toFixed(1)} mm · salt ${c.salt.toFixed(2)} %${x.aw != null ? " · αw " + x.aw.toFixed(2) : ""}">${grid.length === 1 ? `sample, hour ${sample.hour + 1}` : sample && sample.lane === l && sample.hour === h ? "S" : ""}</td>`; }).join("")}</tr>`).join("")}</table>`;
  }
  function spectrum(b, t) {
    const s = b.cells[b.sample.lane][b.sample.hour], worst = t.grid.flat().reduce((m, x) => (x.aw < m.aw ? x : m), t.grid[0][0]);
    const A = awOf(s.sig, s.t), Wc = awOf(worst.c.sig, worst.c.t), W = 420, Ht = 190, X = (i) => 46 + i * 66, Y = (v) => 160 - v * 135;
    const line = (ap, col) => `<polyline fill="none" stroke="${col}" stroke-width="2" points="${ap.map((v, i) => `${X(i)},${Y(v)}`).join(" ")}"/>` + ap.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="${col}"/>`).join("");
    const ref = `<polyline fill="none" stroke="#5d6170" stroke-dasharray="4 3" stroke-width="1.5" points="${A.ref.map((v, i) => `${X(i + 1)},${Y(v)}`).join(" ")}"/>`;
    return `<div class="label">True practical absorption αp (model), EN ISO 11654 rating</div><svg viewBox="0 0 ${W} ${Ht}" style="width:100%;max-width:${W}px;background:#fff">
      ${[0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="40" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="34" y="${Y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(2)}</text>`).join("")}
      ${OCT.map((f, i) => `<text x="${X(i)}" y="178" font-size="10" text-anchor="middle" fill="#5d6170">${f >= 1000 ? f / 1000 + "k" : f}</text>`).join("")}
      ${ref}${line(Wc.ap, "#e8796f")}${line(A.ap, "#2f5bea")}</svg>
      <div class="small"><span style="color:#2f5bea">●</span> lab sample position: ${A.ap.map((v) => v.toFixed(2)).join(" / ")} → αw ${A.aw.toFixed(2)} (class ${CLASS(A.aw)}) · <span style="color:#e8796f">●</span> weakest lane-hour: αw ${Wc.aw.toFixed(2)} (class ${CLASS(Wc.aw)}) · dashed: reference curve shifted for the sample</div>`;
  }
  function render() {
    const o = opts(), R = scoreAll(o);
    $("ais-tabs").innerHTML = ["v1", "v2", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your check" : "Quality check " + k}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("ais-opts").innerHTML = `<div class="label">What this check does ${current === "own" ? "(change it)" : "(pick ‘Your check’ to change it)"}</div>` + OPTS.map((x) => x.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(x.label)} <select data-o="${x.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${x.sel.map(([v, l]) => `<option value="${v}" ${String(o[x.k]) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${dis}> ${esc(x.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">Always checked: salt ≥ ${SALT_MIN.toFixed(1)} % of board mass (an invented stand-in for the fire class, not a fire test) and αw ≥ 0.90 when absorption is predicted. Both v1 and v2 were tuned on the pilot line PL-1.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const a = R.all;
    $("ais-stats").innerHTML = card("Failed batches caught", `${a.caught}/${a.fails}`, `${a.reason} of them for the hand-marked reason`, a.caught < a.fails) + card("Good batches rejected", `${a.fr}/${a.good}`, "batches in spec that this check would scrap or hold", a.fr > 0) +
      `<div class="card" style="grid-column:1/-1"><div class="label">By line: tuned on PL-1, never tuned on L-2</div><table><tr><th>Line</th><th>Failed caught</th><th>Good rejected</th><th>Batches right</th></tr>${[["Pilot line PL-1", R.pl], ["New line L-2", R.l2]].map(([n, x]) => `<tr><td>${n}</td><td>${x.caught}/${x.fails}</td><td>${x.fr}/${x.good}</td><td>${x.right}/${x.n}</td></tr>`).join("")}</table></div>`;
    $("ais-table").innerHTML = `<tr><th>Batch</th><th>Line</th><th>Trap</th><th>Hand mark</th><th>This check</th><th>Result</th></tr>` + R.S.map((x, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${x.b.id}</b><div class="small note">${esc(x.b.title)}</div></td><td class="small">${x.b.line}</td><td class="small">${esc(x.b.tag)}</td>
      <td class="small">${x.b.gold.pass ? '<span class="pill good">pass</span>' : `<span class="pill bad">fail</span> ${x.b.gold.reason}`}</td><td class="small">${x.r.pass ? "pass" : "reject"}${x.r.pass ? "" : `<div class="note">${[...x.r.reasons].join(", ")}</div>`}</td>
      <td>${x.pass ? '<span class="pill good">right</span>' : x.falseRej ? '<span class="pill warn">good batch rejected</span>' : '<span class="pill bad">failed batch passed</span>'}</td></tr>`).join("");
    const x = R.S[sel], b = x.b, t = x.t, lot = LOTS[b.lot];
    $("ais-find").innerHTML = `<div class="label">${b.id} · ${b.line === "PL-1" ? "pilot line PL-1" : "new line L-2"} · hand mark</div><div class="small"><span class="pill ${b.gold.pass ? "good" : "bad"}">${b.gold.pass ? "pass" : "fail: " + b.gold.reason}</span> ${esc(b.gold.why)}</div>
      <div class="small note" style="margin-top:4px">True board: ${t.bad} of ${t.n} lane-hours out of spec (${t.abs} absorption, ${t.fire} fire salt, ${t.thick} thickness); a batch fails above 5 % (placeholder).</div>
      <div class="label" style="margin-top:12px">This check says: ${x.r.pass ? "pass" : "reject"}</div><div class="small">${x.r.why.length ? x.r.why.map(esc).join("; ") : "nothing out of spec"}${o.where === "board" ? ` · ${(x.r.share * 100).toFixed(1)} % of the board out of spec` : ""}</div>
      <div class="grid2" style="margin-top:12px"><div>${heat(x.r.grid, "What the check sees", b.sample)}</div><div>${heat(t.grid, "The true board (behind the hand mark)", b.sample)}</div></div>
      <div class="small note" style="margin-top:6px"><span class="ais-key" style="background:${COL.ok}"></span> in spec <span class="ais-key" style="background:${COL.abs}"></span> absorption <span class="ais-key" style="background:${COL.fire}"></span> fire salt <span class="ais-key" style="background:${COL.thick}"></span> thickness · S = lab sample position · hover a cell for its values</div>
      <div style="margin-top:12px">${spectrum(b, t)}</div>`;
    const s = b.sample;
    $("ais-rec").innerHTML = `<div class="label">Production record ${b.id} (synthetic)</div><div class="tablewrap" style="border:0"><table>
      <tr><td>Fibre intake</td><td class="small">lot ${b.lot}, ${esc(lot.sup)}, fibre coarseness ${lot.coarse} mg/100 m</td></tr>
      <tr><td>Foam forming</td><td class="small">line ${b.line}, ${LANES} lanes, target ${b.rho} kg/m³ at ${T_NOM} mm, ${b.H}-hour run</td></tr>
      <tr><td>Drying</td><td class="small">zone 3 hourly max, set point ${SET} °C: ${b.dry.map((v) => `<span class="${v > SET + 3 ? "pill bad" : ""}">${v.toFixed(1)}</span>`).join(" ")}</td></tr>
      <tr><td>Fire treatment</td><td class="small">potassium-salt spray ${b.S} g/m²</td></tr>
      <tr><td>Inline gauges</td><td class="small">basis-weight scanner and thickness gauge per lane and hour · shift-end reference plate check: ${b.refPlate >= 0 ? "+" : ""}${b.refPlate.toFixed(3)} kg/m² (expected 0)</td></tr>
      <tr><td>Lab sample</td><td class="small">lane ${s.lane + 1}, hour ${s.hour + 1}: density ${s.rho.toFixed(1)} kg/m³, thickness ${s.t.toFixed(2)} mm, airflow resistivity ${Math.round(s.sig).toLocaleString("en-GB")} Pa·s/m², salt ${s.salt.toFixed(2)} %</td></tr></table></div>
      <div class="note small" style="margin-top:8px">Model: Miki's porous-layer equations over a ${GAP * 1000} mm air gap, field incidence 0 to 78°, practical coefficients and αw by the EN ISO 11654 method; class A taken as αw ≥ 0.90 (placeholder until checked against the standard). This is a calculation, not an EN ISO 354 reverberation room measurement. The density to airflow resistivity relation (${SIG0.toLocaleString("en-GB")} Pa·s/m² × (ρ/60)^1.6 on PL-1, 0.65 times that on L-2), the drying shrinkage, the 8.0 % salt rule and all tolerances are invented.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("ais-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("ais-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((x) => x.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("ais-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
