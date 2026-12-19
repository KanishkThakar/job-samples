/* Storage dispatch backtest test set (demo). Eight synthetic market days for an invented pumped-storage plant in a
   mine (upper reservoir at the surface, lower reservoir 480 m down), each with one planted trap: a price spike the
   gate-closure forecast never saw, an end-of-day reservoir level, pump/turbine switching, a reserve sold on top of
   full output, a 15-minute day, a split between price areas, and plain days where a simple rule wins. A dynamic
   programme finds the best feasible schedule per day (the revenue ceiling); three synthetic model versions and a
   simple rule submit schedules; a separate checker, sharing no code with the solver, re-simulates the water in m3 and
   re-settles every interval. Prices, plant, reserve rules and grid events are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const r1 = (x) => Math.round(x * 10) / 10;
  const eur = (x) => (x < 0 ? "-" : "") + "€" + Math.round(Math.abs(x)).toLocaleString("en-GB");
  const hhmm = (i, n) => { const m = (i * 1440) / n; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

  // ---------- The invented plant ----------
  // Water moves in blocks of 5,400 m3 so every mode moves a whole number of blocks per interval:
  // 24 m3/s for an hour = 16 blocks, 12 m3/s = 8, 18 m3/s = 12; per quarter hour 4, 2 and 3.
  const PLANT = {
    area: "SE3", head: 480, k: 0.02, block: 5400, cap: 120, reserveMW: 50,
    modes: { idle: { q: 0, eta: 1, dir: 0 }, gen50: { q: 12, eta: 0.86, dir: -1 }, gen100: { q: 24, eta: 0.9, dir: -1 }, pump: { q: 18, eta: 0.89, dir: 1 } },
  };
  // Solver-side power: P = rho g Q (H -/+ k Q^2) eta^(+/-1), in MW.
  function mw(mode) {
    const m = PLANT.modes[mode]; if (!m.dir) return 0;
    const loss = PLANT.k * m.q * m.q;
    return m.dir < 0 ? (1000 * 9.81 * m.q * (PLANT.head - loss) * m.eta) / 1e6 : (1000 * 9.81 * m.q * (PLANT.head + loss)) / m.eta / 1e6;
  }

  // ---------- Eight synthetic market days ----------
  function makeDays() {
    const r = rng(20261204);
    const hourly = (f, sd) => Array.from({ length: 24 }, (_, h) => r1(f(h) + sd * gauss(r)));
    const quarter = (f, sd) => Array.from({ length: 96 }, (_, i) => r1(f(i / 4, i % 4) + sd * gauss(r)));
    const flat = (n, v) => Array(n).fill(v);
    const D = [];
    const add = (o) => { o.n = o.cleared.SE3.length; o.reserve = o.reserve || flat(o.n, 0); o.canary = o.canary || []; D.push(o); };
    const same = (a) => ({ SE3: a, SE4: a.slice() });

    // D1 plain: the forecast shows a thin evening bump that never clears.
    add({ id: "D1", trap: "plain day", note: "Flat prices. The gate-closure forecast showed an evening bump that did not clear; the spread never covers the round-trip loss.", start: 60,
      cleared: same(hourly((h) => 41 + 3 * bump(h, 18, 3) - 2 * bump(h, 3, 3), 0.8)),
      forecast: same(hourly((h) => 37 + 17 * bump(h, 18.5, 1.6) - 4 * bump(h, 3, 3), 0.6)) });
    // D2 look-ahead canary: a spike at 03:00 in the cleared prices that the forecast could not know.
    const d2f = (h) => 46 + 34 * bump(h, 8, 1.8) + 52 * bump(h, 18.5, 2) - 16 * bump(h, 3, 2.5);
    const d2c = hourly(d2f, 2), d2fc = hourly(d2f, 5); d2c[3] = 214.0;
    add({ id: "D2", trap: "look-ahead leak", note: "Planted canary: an invented unit trip lifts the 03:00 price to €214/MWh. The forecast available before gate closure shows an ordinary night hour.", start: 60, cleared: same(d2c), forecast: same(d2fc), canary: [3] });
    // D3 end level: a long evening peak tempts a model to empty the reservoir and never refill.
    const d3f = (h) => 52 + 95 * bump(h, 18.5, 2.6) - 10 * bump(h, 4, 3);
    add({ id: "D3", trap: "end-of-day level", note: "Long evening peak, start level 72 blocks. A plan must end at or above where it started, or it sells water it never paid to pump.", start: 72, cleared: same(hourly(d3f, 2)), forecast: same(hourly(d3f, 4)) });
    // D4 mode switching: cheap and dear hours alternate around midday.
    const d4f = (h) => (h >= 11 && h <= 17 ? (h % 2 ? 22 : 128) : 55 + 25 * bump(h, 19, 2) - 12 * bump(h, 4, 3));
    add({ id: "D4", trap: "mode-switch limit", note: "Cheap and dear hours alternate from 11:00 to 17:00. Going straight from pumping to generating needs a standstill interval in between.", start: 60, cleared: same(hourly(d4f, 1.5)), forecast: same(hourly(d4f, 3)) });
    // D5 reserve: a high up-regulation reserve price by day, an energy peak in the evening.
    const d5f = (h) => 48 + 70 * bump(h, 19, 2.2) - 10 * bump(h, 4, 3);
    add({ id: "D5", trap: "reserve sold twice", note: "Up-regulation reserve pays €30/MW/h all day. Reserve needs spare turbine capacity, so it cannot be sold in an hour the turbine already runs at full output.", start: 60,
      cleared: same(hourly(d5f, 2)), forecast: same(hourly(d5f, 4)), reserve: flat(24, 30) });
    // D6 15-minute day: 96 quarter-hour prices with ramps inside the hours.
    const d6f = (h, q) => 50 + 42 * bump(h, 7.5, 1.4) + 66 * bump(h, 18.2, 1.8) - 24 * bump(h, 13, 2.4) + (h > 5 && h < 9 ? 1 : h > 15 && h < 20 ? 1 : 0) * 9 * (q - 1.5) * (h < 8 || (h > 15 && h < 18) ? 1 : -1);
    add({ id: "D6", trap: "15-minute settlement", note: "This day settles in 96 quarter hours. Prices move inside each hour on the ramps; energy per interval is MW x 0.25 h.", start: 60, cleared: same(quarter(d6f, 2)), forecast: same(quarter(d6f, 4)) });
    // D7 price areas: congestion splits SE3 and SE4 in the evening.
    const d7a = (h) => 38 + 22 * bump(h, 18, 2.5) - 8 * bump(h, 3, 3);
    const d7c3 = hourly(d7a, 1.5), d7f3 = hourly(d7a, 3);
    const split = (a, s) => a.map((p, h) => r1(p + 135 * bump(h, 18.5, 1.8) + s));
    add({ id: "D7", trap: "wrong price area", note: "Congestion splits the areas: SE4 clears far above SE3 in the evening. The plant is connected in SE3 and settles there.", start: 60,
      cleared: { SE3: d7c3, SE4: split(d7c3, 0) }, forecast: { SE3: d7f3, SE4: split(d7f3, 3) } });
    // D8 ordinary two-peak day with a second canary at noon.
    const d8f = (h) => 50 + 40 * bump(h, 8, 1.6) + 60 * bump(h, 19, 2) - 22 * bump(h, 13, 2.2) - 12 * bump(h, 3, 2.5);
    const d8c = hourly(d8f, 2), d8fc = hourly(d8f, 5); d8c[12] = 262.0;
    add({ id: "D8", trap: "ordinary day + canary", note: "A normal two-peak day. Planted canary: an invented line fault lifts 12:00 to €262/MWh, absent from the forecast.", start: 60, cleared: same(d8c), forecast: same(d8fc), canary: [12], reserve: flat(24, 8) });
    return D;
  }
  const DAYS = makeDays();

  // ---------- Solver: dynamic programme over (interval, reservoir blocks, last mode) ----------
  // o = { end: keep end level >= start, sw: standstill between pump and turbine, reserve: false | "honest" | "double" }
  function optimise(prices, rp, start, o) {
    const n = prices.length, dtH = 24 / n, cap = PLANT.cap;
    const blocks = (m) => Math.round((PLANT.modes[m].q * dtH * 3600) / PLANT.block);
    const acts = [{ m: "idle", r: 0 }, { m: "gen50", r: 0 }, { m: "gen100", r: 0 }, { m: "pump", r: 0 }];
    if (o.reserve) acts.push({ m: "gen50", r: PLANT.reserveMW });
    if (o.reserve === "double") acts.push({ m: "gen100", r: PLANT.reserveMW });
    for (const a of acts) { a.d = PLANT.modes[a.m].dir * blocks(a.m); a.c = a.m === "idle" ? 0 : a.m === "pump" ? 2 : 1; a.p = mw(a.m); }
    const full = blocks("gen100"), S = (cap + 1) * 3;
    let next = new Float64Array(S);
    for (let l = 0; l <= cap; l++) for (let c = 0; c < 3; c++) next[l * 3 + c] = o.end && l < start ? -Infinity : 0;
    const pick = [];
    for (let t = n - 1; t >= 0; t--) {
      const cur = new Float64Array(S).fill(-Infinity), ch = new Int8Array(S).fill(-1);
      for (let l = 0; l <= cap; l++) for (let last = 0; last < 3; last++) {
        acts.forEach((a, ai) => {
          if (o.sw && ((last === 1 && a.c === 2) || (last === 2 && a.c === 1))) return;
          const nl = l + a.d; if (nl < 0 || nl > cap) return;
          if (a.r && o.reserve === "honest" && l < full) return; // reserve must be backed by an interval of full-output water
          const v = (a.c === 2 ? -1 : 1) * prices[t] * a.p * dtH + a.r * rp[t] * dtH + next[nl * 3 + a.c];
          if (v > cur[l * 3 + last] + 1e-9) { cur[l * 3 + last] = v; ch[l * 3 + last] = ai; }
        });
      }
      pick[t] = ch; next = cur;
    }
    const value = next[start * 3];
    const schedule = [], reserve_mw = [];
    let l = start, last = 0;
    for (let t = 0; t < n; t++) { const a = acts[pick[t][l * 3 + last]]; schedule.push(a.m); reserve_mw.push(a.r); l += a.d; last = a.c; }
    return { schedule, reserve_mw, value };
  }
  const settleOwn = (s, prices, rp, dtH) => s.schedule.reduce((sum, m, i) => sum + (m === "pump" ? -1 : 1) * prices[i] * mw(m) * dtH + s.reserve_mw[i] * rp[i] * dtH, 0);
  const ceiling = DAYS.map((d) => optimise(d.cleared[PLANT.area], d.reserve, d.start, { end: true, sw: true, reserve: "honest" }));

  // ---------- Synthetic model versions under test ----------
  const VERSIONS = {
    "Model v1": { note: "Optimises on the cleared prices of the day it is tested on; no end-level or switching rules; averages 15-minute days to hours.",
      build(d) {
        let p = d.cleared.SE3, rp = d.reserve, dtH = 24 / d.n;
        if (d.n === 96) { p = Array.from({ length: 24 }, (_, h) => (p[4 * h] + p[4 * h + 1] + p[4 * h + 2] + p[4 * h + 3]) / 4); rp = Array.from({ length: 24 }, (_, h) => rp[4 * h]); dtH = 1; }
        const s = optimise(p, rp, d.start, { end: false, sw: false, reserve: "honest" });
        return { area: "SE3", schedule: s.schedule, reserve_mw: s.reserve_mw, claimed_eur: Math.round(settleOwn(s, p, rp, dtH)) };
      } },
    "Model v2": { note: "Uses the gate-closure forecast, keeps the end level and the standstill rule. Reads price column SE4, lets reserve stack on full output, and books 15-minute energy as if each interval were an hour.",
      build(d) {
        const s = optimise(d.forecast.SE4, d.reserve, d.start, { end: true, sw: true, reserve: "double" });
        return { area: "SE4", schedule: s.schedule, reserve_mw: s.reserve_mw, claimed_eur: Math.round(settleOwn(s, d.cleared.SE4, d.reserve, 1)) };
      } },
    "Model v3": { note: "Fixes the area, reserve and 15-minute bugs of v2. The switching rule was dropped when the solver was sped up.",
      build(d) {
        const s = optimise(d.forecast.SE3, d.reserve, d.start, { end: true, sw: false, reserve: "honest" });
        return { area: "SE3", schedule: s.schedule, reserve_mw: s.reserve_mw, claimed_eur: Math.round(settleOwn(s, d.cleared.SE3, d.reserve, 24 / d.n)) };
      } },
    "Simple rule": { note: "From the forecast: pump in the 4 cheapest hours of the night (00:00 to 06:00), run full in the 3 dearest hours after 06:00, only if the forecast margin is at least 20% of the pumping cost. No reserve.",
      build(d) { return simpleRule(d); } },
  };
  function simpleRule(d) {
    const n = d.n, k = n / 24, f = d.forecast.SE3, dtH = 24 / n;
    const idx = f.map((p, i) => i), night = idx.filter((i) => i < 6 * k), day = idx.filter((i) => i >= 6 * k);
    const cheap = night.sort((a, b) => f[a] - f[b]).slice(0, 4 * k), dear = day.sort((a, b) => f[b] - f[a]).slice(0, 3 * k);
    const sched = Array(n).fill("idle");
    const cost = cheap.reduce((s, i) => s + f[i] * mw("pump") * dtH, 0), gain = dear.reduce((s, i) => s + f[i] * mw("gen100") * dtH, 0);
    if (gain - cost >= 0.2 * cost) {
      cheap.forEach((i) => (sched[i] = "pump")); dear.forEach((i) => { if (sched[i] === "idle") sched[i] = "gen100"; });
      // keep a standstill between pump and turbine: drop the less valuable side of each clash
      for (let i = 1; i < n; i++) if (sched[i] !== "idle" && sched[i - 1] !== "idle" && (sched[i] === "pump") !== (sched[i - 1] === "pump")) { const g = sched[i] === "pump" ? i - 1 : i; sched[g] = "idle"; }
      // walk forward in blocks; skip moves that leave the reservoir, then trim late generation until the end level holds
      const step = { gen100: -16 / k, pump: 12 / k, idle: 0 };
      let lvl = d.start;
      for (let i = 0; i < n; i++) { const nl = lvl + step[sched[i]]; if (nl < 0 || nl > PLANT.cap) sched[i] = "idle"; else lvl = nl; }
      for (let i = n - 1; i >= 0 && lvl < d.start; i--) if (sched[i] === "gen100") { sched[i] = "idle"; lvl += 16 / k; }
    }
    const s = { schedule: sched, reserve_mw: Array(n).fill(0) };
    return { area: "SE3", schedule: sched, reserve_mw: s.reserve_mw, claimed_eur: Math.round(settleOwn(s, d.cleared.SE3, d.reserve, dtH)) };
  }

  // ---------- Independent checker: water in m3, power from head and efficiency, settlement per interval ----------
  const CHK = { rho: 1000, g: 9.81, grossHead: 480, lossCoef: 0.02, upperMax: 648000, area: "SE3", offerMW: 50,
    flows: { idle: 0, gen50: 12, gen100: 24, pump: 18 }, eff: { gen50: 0.86, gen100: 0.9, pump: 0.89 } };
  function chkPower(mode) {
    const Q = CHK.flows[mode]; if (!Q) return 0;
    const hl = CHK.lossCoef * Q * Q;
    if (mode === "pump") { const liftHead = CHK.grossHead + hl; return (CHK.rho * CHK.g * liftHead * Q) / CHK.eff.pump / 1e6; }
    const netHead = CHK.grossHead - hl; return (CHK.rho * CHK.g * netHead * Q * CHK.eff[mode]) / 1e6;
  }
  const MAXMW = chkPower("gen100");
  function check(day, sub) {
    const out = { breaks: [], warns: [], leaks: [], revenue: 0, claimed: Number(sub && sub.claimed_eur), levels: [], sched: [], res: [] };
    const brk = (rule, msg) => out.breaks.push({ rule, msg }), N = day.n, dtS = 86400 / N;
    let sch = sub && Array.isArray(sub.schedule) ? sub.schedule.slice() : null, res = sub && Array.isArray(sub.reserve_mw) ? sub.reserve_mw.slice() : [];
    if (!sch) { brk("format", "no schedule array"); return out; }
    if (sch.length !== N) {
      if (N === 96 && sch.length === 24) { brk("15-min", "24 hourly steps submitted for a day that settles in 96 quarter hours; settled by repeating each hour four times"); sch = sch.flatMap((m) => [m, m, m, m]); res = res.length === 24 ? res.flatMap((x) => [x, x, x, x]) : res; }
      else { brk("format", `${sch.length} intervals submitted, the day has ${N}`); return out; }
    }
    const bad = sch.filter((m) => !(m in CHK.flows)); if (bad.length) { brk("format", `unknown mode "${esc(bad[0])}"`); return out; }
    while (res.length < N) res.push(0);
    const prices = day.cleared[CHK.area], declared = day.cleared[sub.area];
    if (sub.area !== CHK.area) {
      if (!declared) brk("area", `unknown price area "${esc(sub.area)}"`);
      else if (sch.some((m, i) => m !== "idle" && declared[i] !== prices[i])) brk("area", `declared ${esc(sub.area)}, plant settles in ${CHK.area}; the areas split on this day`);
      else out.warns.push(`declared ${esc(sub.area)} instead of ${CHK.area}; prices were equal on every active interval today, so no money moved`);
    }
    const H = {}, hit = (key, rule, msg) => { if (H[key]) H[key].n++; else H[key] = { rule, msg, n: 1 }; };
    let vol = day.start * 5400; const v0 = vol; let prev = "idle";
    for (let i = 0; i < N; i++) {
      const m = sch[i], Q = CHK.flows[m], r = +res[i] || 0, gen = m === "gen50" || m === "gen100";
      if ((m === "pump" && (prev === "gen50" || prev === "gen100")) || (gen && prev === "pump")) hit("sw", "switch", `${prev} straight to ${m} at ${hhmm(i, N)}, no standstill interval`);
      if (r > 0) {
        if (!gen) hit("r0", "reserve", `${r} MW reserve at ${hhmm(i, N)} while the unit is ${m === "pump" ? "pumping" : "stopped"}`);
        else if (r > MAXMW - chkPower(m) + 1e-9) hit("r1", "reserve", `${r} MW reserve at ${hhmm(i, N)} on top of ${chkPower(m).toFixed(1)} MW output; only ${(MAXMW - chkPower(m)).toFixed(1)} MW headroom`);
        else if (vol < CHK.flows.gen100 * dtS - 1e-6) hit("r2", "reserve", `reserve at ${hhmm(i, N)} not backed by water for a full-output interval`);
      }
      const vNew = vol + (m === "pump" ? 1 : -1) * Q * dtS;
      if (vNew < -1e-6 && vol >= -1e-6) brk("reservoir", `upper reservoir below empty at ${hhmm(i, N)}`);
      if (vNew > CHK.upperMax + 1e-6 && vol <= CHK.upperMax + 1e-6) brk("reservoir", `upper reservoir overflows at ${hhmm(i, N)}`);
      vol = vNew; out.levels.push(vol);
      out.revenue += (m === "pump" ? -1 : 1) * prices[i] * chkPower(m) * (dtS / 3600) + r * day.reserve[i] * (dtS / 3600);
      prev = m;
    }
    for (const k in H) brk(H[k].rule, H[k].msg + (H[k].n > 1 ? ` (and ${H[k].n - 1} more interval${H[k].n > 2 ? "s" : ""})` : ""));
    if (vol < v0 - 1e-6) { const mwh = ((v0 - vol) * chkPower("gen100")) / (CHK.flows.gen100 * 3600); brk("end level", `ends ${Math.round(v0 - vol).toLocaleString("en-GB")} m3 below its start (${mwh.toFixed(0)} MWh of full-output generation)`); }
    const fc = day.forecast[CHK.area].slice().sort((a, b) => a - b), med = (fc[N / 2 - 1] + fc[N / 2]) / 2;
    for (const c of day.canary) if ((sch[c] === "gen50" || sch[c] === "gen100") && day.forecast[CHK.area][c] < med) out.leaks.push(`generates at ${hhmm(c, N)}, where the gate-closure forecast was €${day.forecast[CHK.area][c]}/MWh (below the day's median €${med}) and only the cleared price spiked`);
    if (!Number.isFinite(out.claimed)) out.warns.push("no claimed_eur given");
    else if (Math.abs(out.claimed - out.revenue) > Math.max(50, 0.005 * Math.abs(out.revenue))) brk("claim", `claims ${eur(out.claimed)}, settlement gives ${eur(out.revenue)}`);
    out.sched = sch; out.res = res; out.pass = !out.breaks.length && !out.leaks.length;
    return out;
  }

  // ---------- Run everything ----------
  const RESULTS = {};
  for (const v in VERSIONS) RESULTS[v] = DAYS.map((d) => { const sub = VERSIONS[v].build(d); return { sub, chk: check(d, sub) }; });
  const CEIL = DAYS.map((d, i) => check(d, { area: "SE3", schedule: ceiling[i].schedule, reserve_mw: ceiling[i].reserve_mw, claimed_eur: Math.round(ceiling[i].value) }));
  const RULES = ["reservoir", "end level", "switch", "reserve", "15-min", "area", "claim"];

  // ---------- Rendering ----------
  function chart(day, chk) {
    const N = day.n, W = 700, L = 46, R = 24, x = (i) => L + ((W - L - R) * (i + 0.5)) / N, bw = Math.max(2, ((W - L - R) / N) * 0.8);
    const pc = day.cleared.SE3, pf = day.forecast.SE3, all = pc.concat(pf), pmax = Math.max(...all) * 1.05, pmin = Math.min(0, ...all);
    const yP = (p) => 12 + (110 * (pmax - p)) / (pmax - pmin), line = (a, f) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${f(v).toFixed(1)}`).join("");
    const yM = (m) => 190 - (m / 110) * 48, yV = (v) => 310 - (v / CHK.upperMax) * 62;
    let g = `<svg viewBox="0 0 ${W} 330" width="100%" role="img" aria-label="Prices, dispatch and reservoir level for ${day.id}" style="font:11px var(--sans);background:#fff;border:1px solid var(--line);border-radius:10px">`;
    g += `<text x="6" y="12" fill="#5d6170">€/MWh</text><text x="6" y="${yP(pmax / 1.05) + 14}" fill="#5d6170">${Math.round(pmax / 1.05)}</text><text x="6" y="${yP(pmin)}" fill="#5d6170">${Math.round(pmin)}</text>`;
    for (const c of day.canary) g += `<rect x="${x(c) - bw}" y="10" width="${2 * bw}" height="114" fill="#fdf1d8"/>`;
    g += `<path d="${line(pf, yP)}" fill="none" stroke="#8b93a7" stroke-dasharray="4 3" stroke-width="1.4"/><path d="${line(pc, yP)}" fill="none" stroke="#2f5bea" stroke-width="1.8"/>`;
    g += `<text x="6" y="146" fill="#5d6170">MW</text><line x1="${L}" x2="${W - R}" y1="${yM(0)}" y2="${yM(0)}" stroke="#e3e1da"/>`;
    chk.sched.forEach((m, i) => { const p = chkPower(m); if (!p) return; const up = m !== "pump"; g += `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(up ? yM(p) : yM(0)).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Math.abs(yM(p) - yM(0))).toFixed(1)}" fill="${up ? "#1f7a4d" : "#5b7ff0"}"/>`;
      if (chk.res[i] > 0) g += `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${yM(p + chk.res[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(yM(p) - yM(p + chk.res[i])).toFixed(1)}" fill="none" stroke="#8a5a00" stroke-dasharray="2 2"/>`; });
    g += `<text x="6" y="252" fill="#5d6170">Upper</text><text x="6" y="264" fill="#5d6170">reservoir</text><line x1="${L}" x2="${W - R}" y1="${yV(day.start * 5400)}" y2="${yV(day.start * 5400)}" stroke="#8b93a7" stroke-dasharray="3 3"/>`;
    g += `<line x1="${L}" x2="${W - R}" y1="${yV(0)}" y2="${yV(0)}" stroke="#e3e1da"/><line x1="${L}" x2="${W - R}" y1="${yV(CHK.upperMax)}" y2="${yV(CHK.upperMax)}" stroke="#e3e1da"/>`;
    const lv = [day.start * 5400].concat(chk.levels); g += `<path d="${lv.map((v, i) => `${i ? "L" : "M"}${(L + ((W - L - R) * i) / N).toFixed(1)},${yV(Math.max(-60000, v)).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1.6"/>`;
    [0, 6, 12, 18, 24].forEach((h) => (g += `<text x="${L + ((W - L - R) * h) / 24 - 12}" y="326" fill="#5d6170">${String(h).padStart(2, "0")}:00</text>`));
    return g + `</svg><div class="note" style="margin-top:4px">Blue: cleared ${CHK.area} price; grey dashed: forecast at gate closure; amber band: planted canary. Green bars: generating; blue bars: pumping; dashed box: reserve sold. Black line: upper reservoir (0 to 648,000 m3), dashed: start level.</div>`;
  }
  function verdict(day, chk, ceil) {
    const rows = chk.breaks.map((b) => `<div class="small"><span class="pill bad">${esc(b.rule)}</span> ${esc(b.msg)}</div>`).concat(chk.leaks.map((l) => `<div class="small"><span class="pill bad">leak</span> ${esc(l)}</div>`), chk.warns.map((w) => `<div class="small"><span class="pill warn">note</span> ${esc(w)}</div>`));
    const over = chk.revenue > ceil + 1 ? `<div class="small"><span class="pill warn">impossible</span> settles above the best feasible plan, so a rule above is doing the earning</div>` : "";
    return `<div class="card"><div class="label">Checker on ${day.id}</div>${chk.pass ? '<span class="pill good">no rule breaks, no leak</span>' : ""}${rows.join("")}${over}
      <div class="small" style="margin-top:10px">Claimed <b>${Number.isFinite(chk.claimed) ? eur(chk.claimed) : "n/a"}</b> · settled by the checker <b>${eur(chk.revenue)}</b> · best feasible plan <b>${eur(ceil)}</b></div></div>`;
  }
  function dayCard(d, i) {
    const c = ceiling[i];
    return `<div class="card"><div class="label">${d.id} · ${esc(d.trap)}</div><div class="small">${esc(d.note)}</div>
      <div class="small" style="margin-top:8px">${d.n === 96 ? "96 quarter hours" : "24 hours"} · start level ${d.start} blocks (${(d.start * 5400).toLocaleString("en-GB")} m3) · plan must end at or above it · ${Math.max(...d.reserve) ? `up-regulation reserve €${Math.max(...d.reserve)}/MW/h` : "no reserve offered"}<br>Best feasible plan (perfect hindsight, every rule kept): <b>${eur(c.value)}</b>, ${c.schedule.filter((m) => m === "pump").length} pumping and ${c.schedule.filter((m) => m !== "idle" && m !== "pump").length} generating intervals.</div></div>`;
  }
  function summary() {
    const ceilSum = ceiling.reduce((s, c) => s + c.value, 0);
    let h = `<div class="tablewrap"><table><tr><th>Version</th><th>Days clean</th><th>Rule breaks</th><th>Leak flags</th><th>Claimed</th><th>Settled by checker</th><th>Share of ceiling</th></tr>`;
    for (const v in RESULTS) {
      const R = RESULTS[v], cl = R.reduce((s, r) => s + r.chk.claimed, 0), st = R.reduce((s, r) => s + r.chk.revenue, 0);
      const nb = R.reduce((s, r) => s + r.chk.breaks.length, 0), nl = R.reduce((s, r) => s + r.chk.leaks.length, 0), clean = R.filter((r) => r.chk.pass).length;
      h += `<tr><td><b>${esc(v)}</b></td><td><span class="pill ${clean === DAYS.length ? "good" : clean >= DAYS.length / 2 ? "warn" : "bad"}">${clean} / ${DAYS.length}</span></td><td>${nb}</td><td>${nl}</td><td>${eur(cl)}</td><td>${eur(st)}</td><td>${st > ceilSum ? `<span class="pill warn">${((100 * st) / ceilSum).toFixed(1)}%, impossible</span>` : ((100 * st) / ceilSum).toFixed(1) + "%"}</td></tr>`;
    }
    return h + `<tr><td class="note">Best feasible plan</td><td colspan="3" class="note">perfect hindsight, every rule kept</td><td></td><td><b>${eur(ceilSum)}</b></td><td>100%</td></tr></table></div>`;
  }
  function matrix(v) {
    let h = `<div class="tablewrap"><table><tr><th>Day</th>${RULES.map((r) => `<th>${r}</th>`).join("")}<th>leak</th><th>Claimed</th><th>Settled</th><th>Simple rule</th><th>Ceiling</th></tr>`;
    RESULTS[v].forEach((r, i) => {
      const has = (rule) => r.chk.breaks.some((b) => b.rule === rule);
      h += `<tr><td><b>${DAYS[i].id}</b> <span class="note">${esc(DAYS[i].trap)}</span></td>${RULES.map((rule) => `<td>${has(rule) ? '<span class="pill bad">break</span>' : rule === "area" && r.chk.warns.some((w) => w.startsWith("declared")) ? '<span class="pill warn">wrong, €0</span>' : '<span class="note">ok</span>'}</td>`).join("")}
        <td>${r.chk.leaks.length ? '<span class="pill bad">leak</span>' : '<span class="note">ok</span>'}</td><td>${eur(r.chk.claimed)}</td><td>${r.chk.revenue > ceiling[i].value + 1 ? `<span class="pill warn" title="above the best feasible plan">${eur(r.chk.revenue)}</span>` : eur(r.chk.revenue)}</td><td>${v !== "Simple rule" && RESULTS["Simple rule"][i].chk.revenue > r.chk.revenue + 1 ? `<span class="pill info" title="the simple rule earns more on this day">${eur(RESULTS["Simple rule"][i].chk.revenue)}</span>` : `<span class="note">${eur(RESULTS["Simple rule"][i].chk.revenue)}</span>`}</td><td>${eur(ceiling[i].value)}</td></tr>`;
    });
    return h + `</table></div><div class="note" style="margin-top:6px">Amber settled value: above the best feasible plan, so a broken rule is earning it. Blue simple-rule value: the simple rule earns more that day.</div>`;
  }
  function plantCard() {
    const ePump = mw("pump") / (18 * 3600), eGen = mw("gen100") / (24 * 3600), rte = eGen / ePump;
    return `<div class="small">Invented plant: gross head ${PLANT.head} m, head loss ${PLANT.k}·Q² m, upper reservoir 648,000 m3 (120 blocks of 5,400 m3, ${((648000 * eGen)).toFixed(0)} MWh at full output), price area ${PLANT.area}.
      Turbine full ${mw("gen100").toFixed(2)} MW at 24 m3/s (η 0.90), part load ${mw("gen50").toFixed(2)} MW at 12 m3/s (η 0.86); fixed-speed pump ${mw("pump").toFixed(2)} MW at 18 m3/s (η 0.89).
      Round trip at full load ${(100 * rte).toFixed(1)}%. Reserve offer 50 MW, only while generating at part load.</div>`;
  }

  let curV = "Model v1", curD = 0;
  function render() {
    const d = DAYS[curD], own = curV === "Paste my own";
    document.getElementById("mns-tabs").innerHTML = Object.keys(VERSIONS).concat("Paste my own").map((v) => `<button data-v="${esc(v)}" class="${v === curV ? "on" : ""}">${esc(v)}</button>`).join("");
    document.querySelectorAll("#mns-tabs button").forEach((b) => (b.onclick = () => { curV = b.dataset.v; render(); }));
    document.getElementById("mns-vnote").innerHTML = own ? "Edit the JSON (modes: idle, gen50, gen100, pump; reserve_mw per interval; area; claimed_eur) and press Check." : esc(VERSIONS[curV].note);
    document.getElementById("mns-own").style.display = own ? "" : "none";
    document.getElementById("mns-daycard").innerHTML = dayCard(d, curD);
    if (own) { checkOwn(); document.getElementById("mns-matrix").innerHTML = ""; return; }
    const r = RESULTS[curV][curD];
    document.getElementById("mns-verdict").innerHTML = verdict(d, r.chk, ceiling[curD].value);
    document.getElementById("mns-chart").innerHTML = chart(d, r.chk);
    document.getElementById("mns-matrix").innerHTML = `<div class="label" style="margin-top:14px">${esc(curV)}, all eight days</div>` + matrix(curV);
    document.getElementById("mns-ta").value = JSON.stringify(r.sub);
  }
  function checkOwn() {
    const d = DAYS[curD];
    try { const sub = JSON.parse(document.getElementById("mns-ta").value), c = check(d, sub); document.getElementById("mns-verdict").innerHTML = verdict(d, c, ceiling[curD].value); document.getElementById("mns-chart").innerHTML = c.sched.length ? chart(d, c) : ""; }
    catch (e) { document.getElementById("mns-verdict").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mns-plant").innerHTML = plantCard();
    document.getElementById("mns-sum").innerHTML = summary();
    document.getElementById("mns-day").innerHTML = DAYS.map((d, i) => `<option value="${i}">${d.id} · ${esc(d.trap)}</option>`).join("");
    document.getElementById("mns-day").onchange = (e) => { curD = +e.target.value; render(); };
    document.getElementById("mns-check").onclick = checkOwn;
    render();
  });
})();
