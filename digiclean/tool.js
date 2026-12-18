/* Fluid sensor alert backtest (demo). Six weeks of synthetic 15-minute concentration and temperature histories for
   four process baths, recorded under manual practice (a daily titration and a dose to target). Faults are planted on
   purpose: two drifting concentration sensors, a stuck reading, mixing spikes after every dose, temperature spikes after
   each weekly top-up, a thermostat overshoot, a heater relay fault, double doses and a full bath change. Each alert and
   dosing rule is replayed week by week on the readings available at the time and scored against the reference
   concentration: deviations caught or missed, false alarms, out-of-range hours before the first alert and dose error,
   with the daily manual titration as the baseline. Baths, limits and readings are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };

  // ---------- Time base: 15-minute readings, Monday 00:00 of week 1 is step 0 ----------
  const SPD = 96, WEEKS = 6, N = SPD * 7 * WEEKS, MIN_RUN = 3; // a deviation is out of range for at least 3 readings (45 min)
  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const day = (i) => Math.floor(i / SPD), dow = (i) => day(i) % 7, hour = (i) => (i % SPD) / 4, week = (i) => Math.floor(day(i) / 7);
  const at = (d, h) => d * SPD + Math.round(h * 4);
  const inProd = (i) => dow(i) < 5 && hour(i) >= 6 && hour(i) < 22; // two shifts, weekdays
  const stamp = (i) => `W${week(i) + 1} ${DOW[dow(i)]} ${String(Math.floor(hour(i))).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
  const CONC = 100; // dosing concentrate strength, % v/v
  const doseFor = (V, T, c) => (c < T - 0.05 ? (V * (T - c)) / (CONC - T) : 0); // litres of concentrate to bring c back to target T

  // ---------- Baths and planted faults (all synthetic) ----------
  const BATHS = [
    { id: "B1", name: "Alkaline degreaser, washer 1", app: "Technical cleanliness", V: 1200, T: 3.0, lo: 2.5, hi: 3.5, tT: 55, tlo: 50, thi: 60, r: 0.024, seed: 11, topup: true,
      faults: [{ kind: "drift", s: at(12, 0), rate: 0.03, label: "Concentration sensor drifts high (+0.03 %/day)" }, { kind: "heater", s: at(23, 14.25), len: 12, to: 62.6, label: "Thermostat overshoot after the Wednesday top-up" }] },
    { id: "B2", name: "Phosphate pretreatment bath", app: "Pretreatment", V: 2500, T: 4.0, lo: 3.5, hi: 4.5, tT: 50, tlo: 45, thi: 55, r: 0.026, seed: 23, topup: true,
      faults: [{ kind: "stuck", s: at(23, 10), len: 120, label: "Concentration reading stuck for 30 h" }, { kind: "change", s: at(26, 8), len: 48, label: "Bath change: drain, clean, remake" }] },
    { id: "B3", name: "Ultrasonic cleaning tank", app: "Technical cleanliness", V: 400, T: 2.0, lo: 1.6, hi: 2.4, tT: 60, tlo: 55, thi: 65, r: 0.019, seed: 37, topup: false,
      faults: [{ kind: "double", s: at(8, 7.25), label: "Morning dose added twice" }, { kind: "double", s: at(30, 7.25), label: "Morning dose added twice" }, { kind: "relay", s: at(28, 15), len: 5, to: 52.5, label: "Heater relay drops out for 75 min" }] },
    { id: "B4", name: "Machining fluid central system", app: "Machining fluids", V: 6000, T: 6.0, lo: 5.0, hi: 7.0, tT: 26, tlo: 18, thi: 32, r: 0.045, seed: 41, topup: false,
      faults: [{ kind: "drift", s: at(22, 0), rate: -0.05, label: "Concentration sensor drifts low (-0.05 %/day)" }] },
  ];

  // Recorded history under manual practice. Rules are replayed on it afterwards (open loop, as a backtest of logs is).
  function history(b) {
    const r = rng(b.seed), load = Array.from({ length: 7 * WEEKS }, () => 0.6 + 0.9 * r());
    const c = new Float64Array(N), tp = new Float64Array(N), sc = new Float64Array(N), st = new Float64Array(N), exc = new Float64Array(N), ext = new Float64Array(N), excl = new Uint8Array(N);
    const doses = [], topups = [], labs = [], titr = [];
    let cc = b.T, tt = b.tT;
    const F = (k) => b.faults.filter((f) => f.kind === k);
    const change = F("change")[0];
    const spike = (i, delta, arr, amp) => { for (let j = 1; j <= 4 && i + j < N; j++) arr[i + j] += delta * amp * Math.pow(0.55, j - 1); };
    for (let i = 0; i < N; i++) {
      cc -= (inProd(i) ? b.r * load[day(i)] : b.r * 0.04) / 4 * (1 + 0.15 * gauss(r));
      tt += (b.tT - tt) * 0.35 + 0.12 * gauss(r);
      const h = hour(i);
      if (dow(i) < 5 && i % SPD === at(0, 7)) { // 07:00 titration and dose to target
        const v = cc + 0.03 * gauss(r), tv = tt + 0.3 * gauss(r); titr.push({ i, v, tv });
        const x = doseFor(b.V, b.T, v);
        if (x > 0) { const before = cc; cc = (b.V * cc + CONC * x) / (b.V + x); doses.push({ i, x, extra: false }); spike(i, cc - before, exc, 0.8 + 0.9 * r()); }
      }
      for (const f of F("double")) if (i === f.s) { const d = doses[doses.length - 1]; const before = cc; cc = (b.V * cc + CONC * d.x) / (b.V + d.x); doses.push({ i, x: d.x, extra: true }); spike(i, cc - before, exc, 0.8 + 0.9 * r()); }
      if (b.topup && dow(i) === 2 && i % SPD === at(0, 14)) { cc *= 0.94; topups.push({ i }); spike(i, 4 + 4 * r(), ext, 1); } // Wednesday make-up water top-up
      for (const f of F("heater").concat(F("relay"))) if (i >= f.s && i < f.s + f.len) tt = f.to + 0.2 * gauss(r);
      if (change && i >= change.s && i < change.s + change.len) {
        excl[i] = 1; const k = i - change.s;
        if (k < 16) { cc = 0; tt = 20; } else { if (k === 16) cc = b.T; tt = Math.min(b.tT, 20 + (k - 16) * 1.25); }
      }
      if (dow(i) % 2 === 1 && dow(i) < 5 && i % SPD === at(0, 10)) labs.push({ i, v: cc + 0.02 * gauss(r) }); // lab samples Tue and Thu 10:00
      c[i] = cc; tp[i] = tt; void h;
    }
    for (let i = 0; i < N; i++) { sc[i] = c[i] + 0.03 * gauss(r) + exc[i]; st[i] = tp[i] + 0.2 * gauss(r) + ext[i]; }
    for (const f of F("drift")) for (let i = f.s; i < N; i++) sc[i] += (f.rate * (i - f.s)) / SPD;
    for (const f of F("stuck")) for (let i = f.s; i < f.s + f.len; i++) sc[i] = sc[f.s];
    // Gold deviations from the reference series (outside the bath-change window), at least MIN_RUN readings long.
    const gold = [];
    for (const kind of ["conc", "temp"]) {
      let s = -1;
      for (let i = 0; i <= N; i++) {
        const out = i < N && !excl[i] && (kind === "conc" ? c[i] < b.lo || c[i] > b.hi : tp[i] < b.tlo || tp[i] > b.thi);
        if (out && s < 0) s = i;
        if (!out && s >= 0) { if (i - s >= MIN_RUN) gold.push({ kind, s, e: i - 1, side: (kind === "conc" ? c[s] < b.lo : tp[s] < b.tlo) ? "low" : "high" }); s = -1; }
      }
    }
    return { b, c, tp, sc, st, excl, doses, topups, labs, titr, gold };
  }

  // ---------- Rules ----------
  // Each rule returns per-step alert flags (conc, temp), the concentration it believes at each step, and sensor flags.
  const RULES = [
    { key: "manual", name: "Manual sampling (baseline)", desc: "Daily 07:00 titration on weekdays; alert if outside the range; dose to target and assume target until the next titration." },
    { key: "raw", name: "Sensor, raw limits", desc: "Alert on any reading outside the range; dose advice from the latest reading." },
    { key: "persist", name: "Sensor, confirm window", desc: "Alert after k readings in a row outside the range; k tuned per week." },
    { key: "health", name: "Sensor, confirm window + health checks", desc: "As above, plus correction by the latest lab offset and its trend, stuck-reading detection, a 45 min hold after logged doses and top-ups, and silence during a logged bath change." },
  ];
  function replay(H, rule, k) {
    const { b, sc, st, excl, doses, topups, labs, titr } = H;
    const ac = new Uint8Array(N), at_ = new Uint8Array(N), belief = new Float64Array(N), flags = [];
    if (rule === "manual") {
      let bel = b.T, ti = 0;
      for (let i = 0; i < N; i++) {
        if (ti < titr.length && titr[ti].i === i) { const t = titr[ti++]; if (t.v < b.lo || t.v > b.hi) ac[i] = 1; if (t.tv < b.tlo || t.tv > b.thi) at_[i] = 1; bel = doseFor(b.V, b.T, t.v) > 0 ? b.T : t.v; }
        belief[i] = bel;
      }
      return { ac, at: at_, belief, flags };
    }
    const kk = rule === "raw" ? 1 : k, health = rule === "health";
    const hist = [], doseAt = new Set(doses.map((d) => d.i)), topAt = new Set(topups.map((t) => t.i));
    let offset = 0, slope = 0, offI = 0, li = 0, runC = 0, runT = 0, holdC = 0, holdT = 0, flat = 0, stuck = false, lastRef = b.T, ti = 0;
    for (let i = 0; i < N; i++) {
      while (ti < titr.length && titr[ti].i <= i) lastRef = titr[ti++].v;
      if (health && li < labs.length && labs[li].i === i) {
        const o = labs[li++].v - sc[i]; lastRef = labs[li - 1].v; hist.push({ i, o });
        if (Math.abs(o) > 0.15) { // correct by the lab offset and its trend since the previous lab sample
          const P = hist.slice(-4), mi = P.reduce((a, p) => a + p.i, 0) / P.length, mo = P.reduce((a, p) => a + p.o, 0) / P.length; // least-squares trend over the last 4 lab samples
          const sxx = P.reduce((a, p) => a + (p.i - mi) ** 2, 0); slope = sxx ? P.reduce((a, p) => a + (p.i - mi) * (p.o - mo), 0) / sxx : 0;
          if (!offset) flags.push({ i, what: `lab sample differs from sensor by ${o > 0 ? "+" : ""}${o.toFixed(2)} %: recalibrate (trend ${(slope * SPD > 0 ? "+" : "") + (slope * SPD).toFixed(3)} %/day)`, kind: "drift" });
          offset = o; offI = i;
        } else { offset = 0; slope = 0; }
      }
      flat = i > 0 && sc[i] === sc[i - 1] ? flat + 1 : 0;
      if (health && flat >= 7 && !stuck) { stuck = true; flags.push({ i, what: "reading unchanged for 2 h: sensor stuck, take a manual sample", kind: "stuck" }); }
      if (flat === 0) stuck = false;
      const v = sc[i] + (health && offset ? offset + slope * (i - offI) : 0);
      if (health && doseAt.has(i)) holdC = 3;
      if (health && topAt.has(i)) holdT = 3;
      runC = v < b.lo || v > b.hi ? runC + 1 : 0;
      runT = st[i] < b.tlo || st[i] > b.thi ? runT + 1 : 0;
      const silent = health && excl[i];
      if (runC >= kk && !(health && (holdC > 0 || stuck)) && !silent) ac[i] = 1;
      if (runT >= kk && !(health && holdT > 0) && !silent) at_[i] = 1;
      if (holdC > 0) holdC--; if (holdT > 0) holdT--;
      belief[i] = health && stuck ? lastRef : v;
    }
    return { ac, at: at_, belief, flags };
  }

  // Match alerts to gold deviations. An alert episode (gaps under 2 h merged) that does not touch a deviation of its kind, with 1 h slack, is a false alarm.
  function match(H, rep) {
    const devs = H.gold.map((g) => {
      const arr = g.kind === "conc" ? rep.ac : rep.at; let first = -1;
      for (let i = g.s; i <= Math.min(N - 1, g.e + 1); i++) if (arr[i]) { first = i; break; }
      return { ...g, caught: first >= 0, delay: first >= 0 ? first - g.s : g.e - g.s + 1 };
    });
    const fas = [];
    for (const kind of ["conc", "temp"]) {
      const arr = kind === "conc" ? rep.ac : rep.at, eps = [];
      for (let i = 0, s = -1; i <= N; i++) { // alert episodes; gaps under 2 h are merged into one episode
        const on = i < N && arr[i];
        if (on && s < 0) s = i;
        if (!on && s >= 0) { const last = eps[eps.length - 1]; if (last && s - last.e <= 8) last.e = i - 1; else eps.push({ s, e: i - 1 }); s = -1; }
      }
      for (const { s, e } of eps) if (!H.gold.some((g) => g.kind === kind && g.s <= e + 4 && g.e >= s - 4)) fas.push({ kind, s, e });
    }
    return { devs, fas };
  }
  // Dose advice every 2 h in production: litres the rule would advise, against litres the reference concentration called for.
  function doseErr(H, rep) {
    let n = 0, abs = 0, under = 0, over = 0;
    for (let i = 0; i < N; i += 8) {
      if (!inProd(i) || H.excl[i]) continue;
      const adv = doseFor(H.b.V, H.b.T, rep.belief[i]), need = doseFor(H.b.V, H.b.T, H.c[i]);
      n++; abs += Math.abs(adv - need); under += Math.max(0, need - adv); over += Math.max(0, adv - need);
    }
    return { n, mae: abs / n, under, over };
  }

  // ---------- Week-by-week replay with k tuned walk-forward or on the judged week itself ----------
  const KS = [1, 2, 3, 4, 5, 6], FA_W = 0.5;
  const objective = (m, w) => m.devs.filter((d) => week(d.s) === w && d.caught).length - FA_W * m.fas.filter((f) => week(f.s) === w).length - 0.001 * m.devs.filter((d) => week(d.s) === w).reduce((a, d) => a + d.delay, 0);
  function backtest(Hs, tuning) {
    const out = {};
    for (const R of RULES) {
      const tuned = R.key === "persist" || R.key === "health";
      const byK = {}; for (const k of tuned ? KS : [1]) byK[k] = Hs.map((H) => { const rep = replay(H, R.key, k); return { rep, m: match(H, rep) }; });
      const obj = (k, w) => byK[k].reduce((a, x) => a + objective(x.m, w), 0);
      const ks = [];
      for (let w = 0; w < WEEKS; w++) {
        if (!tuned) { ks.push(1); continue; }
        const score = (k) => (tuning === "leaky" ? obj(k, w) : Array.from({ length: w }, (_, u) => obj(k, u)).reduce((a, x) => a + x, 0));
        ks.push(w === 0 && tuning !== "leaky" ? 2 : KS.reduce((best, k) => (score(k) > score(best) + 1e-9 ? k : best), KS[0]));
      }
      const devs = [], fas = [], perBath = Hs.map(() => ({ devs: [], fas: [] }));
      Hs.forEach((H, bi) => {
        H.gold.forEach((g, gi) => { const d = { ...byK[ks[week(g.s)]][bi].m.devs[gi], bath: H.b.id }; devs.push(d); perBath[bi].devs.push(d); });
        for (const k of Object.keys(byK)) byK[k][bi].m.fas.forEach((f) => { if (ks[week(f.s)] === +k) { const x = { ...f, bath: H.b.id }; fas.push(x); perBath[bi].fas.push(x); } });
      });
      const dose = Hs.map((H, bi) => doseErr(H, byK[ks[0]][bi].rep)); // dose advice does not depend on k
      const flags = Hs.flatMap((H, bi) => byK[ks[0]][bi].rep.flags.map((f) => ({ ...f, bath: H.b.id })));
      const reps = Hs.map((H, bi) => { const ac = new Uint8Array(N), at2 = new Uint8Array(N); for (let i = 0; i < N; i++) { const r = byK[ks[week(i)]][bi].rep; ac[i] = r.ac[i]; at2[i] = r.at[i]; } return { ac, at: at2 }; });
      out[R.key] = { R, ks, devs, fas, perBath, dose, flags, reps };
    }
    return out;
  }
  const summary = (x) => {
    const caught = x.devs.filter((d) => d.caught), delays = caught.map((d) => d.delay * 15).sort((a, b) => a - b);
    const n = x.dose.reduce((a, d) => a + d.n, 0);
    return { total: x.devs.length, caught: caught.length, missed: x.devs.length - caught.length, fa: x.fas.length,
      median: delays.length ? delays[Math.floor((delays.length - 1) / 2)] : null, unseenH: x.devs.reduce((a, d) => a + d.delay, 0) / 4,
      doseMae: x.dose.reduce((a, d) => a + d.mae * d.n, 0) / n, under: x.dose.reduce((a, d) => a + d.under, 0), over: x.dose.reduce((a, d) => a + d.over, 0) };
  };

  // Planted-fault windows for the "what each rule did" table.
  function faultRows(Hs) {
    const rows = [];
    Hs.forEach((H) => {
      for (const f of H.b.faults) {
        const e = f.kind === "drift" ? N - 1 : f.kind === "double" ? f.s + 96 : f.s + (f.len || 0) + 8;
        const temp = f.kind === "heater" || f.kind === "relay";
        rows.push({ bath: H.b.id, label: f.label, when: stamp(f.s), s: f.s, e, kind: f.kind, dk: f.kind === "change" ? null : temp ? "temp" : "conc", fk: f.kind === "change" ? ["conc", "temp"] : [temp ? "temp" : "conc"] });
      }
      if (H.doses.length) rows.push({ bath: H.b.id, label: `Mixing spike after each of ${H.doses.length} logged doses`, when: "weekdays 07:00", wins: H.doses.map((d) => [d.i + 1, d.i + 8]), kind: "mix", dk: null, fk: ["conc"] });
      if (H.topups.length) rows.push({ bath: H.b.id, label: `Temperature spike after each of ${H.topups.length} weekly top-ups`, when: "Wednesdays 14:00", wins: H.topups.map((t) => [t.i + 1, t.i + 8]), kind: "topup", dk: null, fk: ["temp"] });
    });
    return rows;
  }
  const inWin = (row, i) => (row.wins ? row.wins.some(([s, e]) => i >= s && i <= e) : i >= row.s && i <= row.e);
  function faultStats(x, f) {
    const ds = f.dk ? x.devs.filter((d) => d.bath === f.bath && d.kind === f.dk && inWin(f, d.s)) : [];
    const fa = x.fas.filter((a) => a.bath === f.bath && f.fk.includes(a.kind) && inWin(f, a.s)).length;
    const fl = x.flags.find((g) => g.bath === f.bath && g.kind === f.kind && g.i >= f.s);
    return { n: ds.length, caught: ds.filter((d) => d.caught).length, fa, flagH: fl ? (fl.i - f.s) / 4 : null };
  }

  // ---------- Rendering ----------
  let HS = null;
  const COL = { manual: "#8b93a7", raw: "#c08a2c", persist: "#a15fb0", health: "#2f5bea" };
  function chart(H, res, ruleKey, kind) {
    const W = 900, Ht = 250, L = 44, R = 10, T = 10, B = 26;
    const conc = kind === "conc", ref = conc ? H.c : H.tp, sen = conc ? H.sc : H.st, lo = conc ? H.b.lo : H.b.tlo, hi = conc ? H.b.hi : H.b.thi;
    let mn = Infinity, mx = -Infinity; for (let i = 0; i < N; i++) if (!H.excl[i]) { mn = Math.min(mn, ref[i], sen[i]); mx = Math.max(mx, ref[i], sen[i]); }
    mn = Math.min(mn, lo) - (conc ? 0.2 : 2); mx = Math.max(mx, hi) + (conc ? 0.2 : 2);
    const x = (i) => L + (i / (N - 1)) * (W - L - R), y = (v) => T + (1 - (Math.max(mn, Math.min(mx, v)) - mn) / (mx - mn)) * (Ht - T - B - 14);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Reference and sensor ${conc ? "concentration" : "temperature"} for ${esc(H.b.name)}">`;
    s += `<rect x="${L}" y="${y(hi)}" width="${W - L - R}" height="${y(lo) - y(hi)}" fill="#e3f4ea" opacity=".6"/>`;
    for (let w = 0; w <= WEEKS; w++) { const xx = x(Math.min(N - 1, w * 7 * SPD)); s += `<line x1="${xx}" x2="${xx}" y1="${T}" y2="${Ht - B - 14}" stroke="#ecebe5"/>${w < WEEKS ? `<text x="${xx + 4}" y="${Ht - 4}" font-size="11" fill="#5d6170">W${w + 1}</text>` : ""}`; }
    for (const v of [lo, hi]) s += `<text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${conc ? v.toFixed(1) : v}</text>`;
    H.gold.filter((g) => g.kind === kind).forEach((g) => (s += `<rect x="${x(g.s)}" y="${T}" width="${Math.max(1.5, x(g.e) - x(g.s))}" height="${Ht - T - B - 14}" fill="#fbe7e5" opacity=".75"/>`));
    const path = (arr, step) => { let d = ""; for (let i = 0; i < N; i += step) d += `${d ? "L" : "M"}${x(i).toFixed(1)},${y(arr[i]).toFixed(1)}`; return d; };
    s += `<path d="${path(sen, 1)}" fill="none" stroke="#c08a2c" stroke-width="0.8" opacity=".85"/><path d="${path(ref, 2)}" fill="none" stroke="#17181c" stroke-width="1.4"/>`;
    if (conc) H.labs.forEach((l) => (s += `<circle cx="${x(l.i)}" cy="${y(l.v)}" r="2.6" fill="#1f7a4d"/>`));
    const al = conc ? res[ruleKey].reps[HS.indexOf(H)].ac : res[ruleKey].reps[HS.indexOf(H)].at;
    for (let i = 0; i < N; i++) if (al[i]) s += `<rect x="${x(i) - 0.5}" y="${Ht - B - 11}" width="1.6" height="9" fill="${COL[ruleKey]}"/>`;
    s += `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:2px;background:#17181c;vertical-align:middle"></span> reference</span><span><span style="display:inline-block;width:14px;height:2px;background:#c08a2c;vertical-align:middle"></span> sensor reading</span>${conc ? '<span><span style="display:inline-block;width:7px;height:7px;border-radius:9px;background:#1f7a4d"></span> lab sample</span>' : ""}<span><span style="display:inline-block;width:12px;height:9px;background:#e3f4ea"></span> operating range</span><span><span style="display:inline-block;width:12px;height:9px;background:#fbe7e5"></span> deviation (reference)</span><span><span style="display:inline-block;width:3px;height:9px;background:${COL[ruleKey]}"></span> alert from the selected rule</span></div>`;
    return s;
  }
  function render() {
    const tuning = document.getElementById("dg-tune").value, bi = +document.getElementById("dg-bath").value, rk = document.getElementById("dg-rule").value, kind = document.getElementById("dg-kind").value;
    const res = backtest(HS, tuning), S = Object.fromEntries(RULES.map((R) => [R.key, summary(res[R.key])]));
    const other = backtest(HS, tuning === "leaky" ? "walk" : "leaky"), So = summary(other.health);
    const walkH = tuning === "leaky" ? So : S.health, leakH = tuning === "leaky" ? S.health : So;
    const m = S.manual, h = S.health, rw = S.raw;
    document.getElementById("dg-stats").innerHTML = `
      <div class="card"><div class="label">Deviations caught</div><div class="stat">${h.caught}/${h.total} <small>health-checked sensor rule</small></div><div class="note">Manual sampling catches ${m.caught}/${m.total}, with a median delay of ${(m.median / 60).toFixed(1)} h against ${h.median} min.</div></div>
      <div class="card"><div class="label">False alarms in 6 weeks</div><div class="stat">${h.fa} <small>vs ${rw.fa} on raw limits</small></div><div class="note">Raw limits fire on mixing spikes, top-up spikes, drift and the bath change.</div></div>
      <div class="card"><div class="label">Dose error per 2-hour check</div><div class="stat">${h.doseMae.toFixed(2)} L <small>vs ${m.doseMae.toFixed(2)} L manual</small></div><div class="note">Mean absolute gap between advised and needed concentrate.</div></div>`;
    const row = (R) => { const x = S[R.key]; return `<tr><td><b>${esc(R.name)}</b><div class="note small">${esc(R.desc)}</div></td><td class="mono">${x.caught}/${x.total}</td><td class="mono">${x.missed}</td><td class="mono">${x.fa}</td><td class="mono">${x.median == null ? "-" : x.median >= 120 ? (x.median / 60).toFixed(1) + " h" : x.median + " min"}</td><td class="mono">${x.unseenH.toFixed(1)}</td><td class="mono">${x.doseMae.toFixed(2)}</td><td class="mono">${x.under.toFixed(0)} / ${x.over.toFixed(0)}</td></tr>`; };
    document.getElementById("dg-table").innerHTML = `<table><tr><th>Rule</th><th>Caught</th><th>Missed</th><th>False alarms</th><th>Median delay</th><th>Out-of-range hours before first alert</th><th>Dose MAE (L)</th><th>Under / over-advised (L)</th></tr>${RULES.map(row).join("")}</table>`;
    document.getElementById("dg-weeks").innerHTML = `<table><tr><th>Week</th>${Array.from({ length: WEEKS }, (_, w) => `<th>W${w + 1}</th>`).join("")}</tr>
      <tr><td>k, confirm window</td>${res.persist.ks.map((k) => `<td class="mono">${k}</td>`).join("")}</tr><tr><td>k, health-checked</td>${res.health.ks.map((k) => `<td class="mono">${k}</td>`).join("")}</tr>
      <tr><td>Missed / false alarms, health-checked</td>${Array.from({ length: WEEKS }, (_, w) => `<td class="mono">${res.health.devs.filter((d) => week(d.s) === w && !d.caught).length} / ${res.health.fas.filter((f) => week(f.s) === w).length}</td>`).join("")}</tr></table>`;
    document.getElementById("dg-leak").innerHTML = `With k tuned on the weeks it is judged on, the health-checked rule reports ${leakH.caught}/${leakH.total} caught and ${leakH.fa} false alarms. Tuned only on earlier weeks, as it would be live, it gets ${walkH.caught}/${walkH.total} and ${walkH.fa}. The first number is the one a backtest should not quote.`;
    const fr = faultRows(HS);
    document.getElementById("dg-faults").innerHTML = `<table><tr><th>Bath</th><th>Planted problem</th><th>When</th>${RULES.map((R) => `<th>${esc(R.name)}</th>`).join("")}</tr>${fr.map((f) => `<tr><td class="mono">${f.bath}</td><td>${esc(f.label)}</td><td class="small">${esc(f.when)}</td>${RULES.map((R) => {
      const st = faultStats(res[R.key], f), parts = [];
      if (st.n) parts.push(`<span class="pill ${st.caught < st.n ? "bad" : "good"}">${st.caught}/${st.n} caught</span>`);
      if (st.fa) parts.push(`<span class="pill warn">${st.fa} false</span>`); if (st.flagH != null) parts.push(`<span class="pill info">flagged after ${st.flagH.toFixed(1)} h</span>`);
      return `<td class="small">${parts.join(" ") || '<span class="note">no effect</span>'}</td>`; }).join("")}</tr>`).join("")}</table>`;
    const H = HS[bi];
    document.getElementById("dg-chart").innerHTML = chart(H, res, rk, kind);
    const bs = res[rk].perBath[bi], cg = bs.devs.filter((d) => d.caught).length;
    document.getElementById("dg-bathnote").innerHTML = `<b>${esc(H.b.name)}</b> (${esc(H.b.app)}, ${H.b.V} L, range ${H.b.lo} to ${H.b.hi} % and ${H.b.tlo} to ${H.b.thi} °C): ${bs.devs.length} reference deviations, ${cg} caught by ${esc(RULES.find((R) => R.key === rk).name.toLowerCase())}, ${bs.fas.length} false alarm${bs.fas.length === 1 ? "" : "s"}. ${H.labs.length} lab samples, ${H.titr.length} titrations, ${H.doses.length} logged doses.${res[rk].flags.filter((f) => f.bath === H.b.id).map((f) => `<div class="small" style="margin-top:4px"><span class="pill info">sensor</span> ${stamp(f.i)}: ${esc(f.what)}</div>`).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    HS = BATHS.map(history);
    document.getElementById("dg-bath").innerHTML = BATHS.map((b, i) => `<option value="${i}">${b.id} · ${esc(b.name)}</option>`).join("");
    document.getElementById("dg-rule").innerHTML = RULES.map((R) => `<option value="${R.key}"${R.key === "health" ? " selected" : ""}>${esc(R.name)}</option>`).join("");
    ["dg-tune", "dg-bath", "dg-rule", "dg-kind"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
