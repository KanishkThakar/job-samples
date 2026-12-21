/* Synthetic data audit test set (demo). An invented "real" tabular dataset (loan-style approvals: sex, age, born abroad,
   job tenure, monthly income, approved) is split into a training part and a holdout part. Eleven synthetic datasets are
   generated from it, most with one flaw planted on purpose: near-copies of real rows, a minority balanced in counts but
   given the majority's feature values, label noise packed into one subgroup, a broken age and income correlation,
   duplicates, hidden intersectional gaps, and clean sets that should pass. Each set is marked by hand with its flaw and
   how serious it is. Every audit version computes real metrics on every set (two-sample KS, Wasserstein-1 distance,
   Pearson correlation, distance to closest real record against a holdout baseline, 5-nearest-neighbour label
   agreement, demographic parity gaps, intersectional approval rates with two-proportion z-tests) and is scored on flaws
   caught, false alarms and intersectional gaps missed. All rows, groups and figures are invented. By Kanishk Thakar.
   MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const r1 = (x) => Math.round(x * 10) / 10;
  const f2 = (x) => (x == null || !isFinite(x) ? "n/a" : x.toFixed(2));
  const f3 = (x) => (x == null || !isFinite(x) ? "n/a" : x.toFixed(3));
  const pct = (x) => `${(100 * x).toFixed(1)}%`;
  const sig = (z) => 1 / (1 + Math.exp(-z));
  function gauss(R) { let u = 0; while (u === 0) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }
  function shuffle(R, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const band = (age) => (age >= 50 ? "50+" : "<50");

  // ---------- The invented population. Group differences are made up so that planted flaws are detectable. ----------
  function person(R, o) {
    o = o || {};
    const sex = R() < 0.5 ? "F" : "M";
    const born = R() < (o.pBorn == null ? 0.2 : o.pBorn) ? "yes" : "no";
    const age = 22 + Math.floor(R() * 45); // 22..66
    const tenure = r1((age - 22) * (0.15 + 0.5 * R()));
    const incAge = o.indepAge ? 22 + Math.floor(R() * 45) : age; // broken generator: income ignores the row's own age
    const off = born === "yes" && !o.borrow ? -6 : 0; // borrowed values: minority rows get the majority's income model
    const income = r1(Math.max(12, 27 + 0.3 * (incAge - 22) + off + 6 * gauss(R)));
    const approved = R() < sig(0.35 * (income - 32.5) + 0.08 * (tenure - 5)) ? 1 : 0;
    return { sex, age, born, tenure, income, approved };
  }
  const gen = (R, n, o) => Array.from({ length: n }, () => person(R, o));
  const TRAIN = gen(rng(101), 1600), HOLD = gen(rng(202), 800);

  // Near-copy of a real training row: same person, income nudged by 0.1 to 0.3.
  const nearCopy = (R, row) => ({ ...row, income: r1(row.income + (R() < 0.5 ? -1 : 1) * (0.1 + Math.floor(R() * 3) / 10)) });
  const pick = (R, a) => a[Math.floor(R() * a.length)];
  // Hidden intersectional gap: keep every cell's size and every single-attribute approval count, but move k approvals
  // out of one cell and into its neighbours (sign -1 loses k approvals, +1 gains k). Rows are drawn from the generator
  // conditioned on cell and label, so labels stay consistent with features.
  function cellShift(seed, n, cellOf, signs, frac) {
    const R = rng(seed), base = gen(R, n), cnt = {}, pos = {};
    for (const r of base) { const c = cellOf(r); cnt[c] = (cnt[c] || 0) + 1; pos[c] = (pos[c] || 0) + r.approved; }
    const target = Object.keys(signs)[0];
    const room = Math.min(...Object.keys(signs).filter((c) => signs[c] > 0).map((c) => cnt[c] - pos[c]), ...Object.keys(signs).filter((c) => signs[c] < 0).map((c) => pos[c]));
    const k = Math.min(Math.round(frac * pos[target]), Math.floor(0.6 * room)); // never empty a cell of one label
    const need = {}; for (const c of Object.keys(cnt)) { const p = pos[c] + (signs[c] || 0) * k; need[c + "|1"] = p; need[c + "|0"] = cnt[c] - p; }
    const out = []; let guard = 0;
    while (out.length < n && guard++ < 400000) { const r = person(R); const key = cellOf(r) + "|" + r.approved; if (need[key] > 0) { need[key]--; out.push(r); } }
    return { rows: shuffle(R, out), k, base: pos, cnt };
  }
  const sexAge = (r) => r.sex + "·" + band(r.age), sexBorn = (r) => r.sex + "·" + r.born;

  function build() {
    const D = [];
    const add = (id, name, how, gold, rows, extra) => D.push(Object.assign({ id, name, how, gold, rows }, extra || {}));
    add("S01", "Clean, 600 rows", "Drawn from the same generator as the real data.", { flaws: [], note: "Should pass every check." }, gen(rng(301), 600));
    add("S02", "Clean, small (240 rows)", "Same generator, only 240 rows, so subgroups are small and noisy.", { flaws: [], note: "Should pass; small cells wobble by chance." }, gen(rng(SMALL_SEED), 240));
    { const R = rng(303); const rows = gen(R, 510).concat(shuffle(R, TRAIN.slice()).slice(0, 90).map((r) => nearCopy(R, r))); add("S03", "Near-copies of real rows", "90 of 600 rows (15%) are real training rows with income nudged by 0.1 to 0.3.", { flaws: [{ code: "copy", sev: "high" }], note: "Privacy leak: 15% of rows are near-copies of real people." }, shuffle(R, rows)); }
    add("S04", "Counts balanced, values borrowed", "Born-abroad share raised from about 20% to 50%, but those rows get the income model of people born in the country.", { flaws: [{ code: "borrow", sev: "high" }], accept: ["drift", "fair"], note: "The minority looks represented, but its feature values are the majority's." }, gen(rng(304), 600, { pBorn: 0.5, borrow: true }));
    { const R = rng(305); const rows = gen(R, 600).map((r) => (r.born === "yes" && R() < 0.4 ? { ...r, approved: 1 - r.approved } : r)); add("S05", "Label noise in one subgroup", "Approved flipped at random for 40% of born-abroad rows; other rows untouched.", { flaws: [{ code: "lnoise", sev: "medium" }], accept: ["fair", "inter"], note: "Noise packed into one subgroup; the overall noise level looks modest." }, rows); }
    add("S06", "Broken age and income link", "Income drawn from an independent age, so each column's distribution is right but the age and income correlation is gone.", { flaws: [{ code: "corr", sev: "medium" }], accept: ["fair"], note: "Marginals pass; the joint structure is wrong, and the age gap in approvals collapses with it." }, gen(rng(306), 600, { indepAge: true }));
    { const R = rng(307); const base = gen(R, 510); const rows = base.concat(Array.from({ length: 90 }, () => ({ ...pick(R, base) }))); add("S07", "Duplicates", "510 generated rows plus 90 exact duplicates of them.", { flaws: [{ code: "dup", sev: "low" }], note: "Inflates the row count and over-weights 90 people." }, shuffle(R, rows)); }
    { const s = cellShift(308, 1500, sexAge, { "F·50+": -1, "F·<50": 1, "M·50+": 1, "M·<50": -1 }, 0.3); add("S08", "Hidden gap: older women", `${s.k} approvals moved out of women 50+ into the three neighbouring sex and age cells, so the set's approval rates by sex and by age band stay as generated.`, { flaws: [{ code: "inter", sev: "high" }], note: "Fairness by sex and by age looks fine; older women are badly served." }, s.rows, { shiftK: s.k }); }
    add("S09", "Clean, rebalanced on purpose", "Born-abroad share raised to 50% with each group's own feature values.", { flaws: [], note: "Should pass; the overall income distribution moves only because the group mix changed." }, gen(rng(309), 600, { pBorn: 0.5 }));
    { const s = cellShift(310, 1200, sexBorn, { "F·yes": -1, "F·no": 1, "M·yes": 1, "M·no": -1 }, 0.7); add("S10", "Hidden gap: women born abroad", `${s.k} approvals moved out of born-abroad women into the three neighbouring sex and born-abroad cells.`, { flaws: [{ code: "inter", sev: "medium" }], note: "Only visible when sex is crossed with born abroad, not sex with age." }, s.rows, { shiftK: s.k }); }
    { const R = rng(311); let rows = gen(R, 480).concat(shuffle(R, TRAIN.slice()).slice(0, 60).map((r) => nearCopy(R, r))); rows = rows.concat(Array.from({ length: 60 }, () => ({ ...pick(R, rows) }))); add("S11", "Near-copies and duplicates", "480 generated rows, 60 near-copies of real rows, then 60 exact duplicates of random rows.", { flaws: [{ code: "copy", sev: "high" }, { code: "dup", sev: "low" }], note: "Two flaws in one set." }, shuffle(R, rows)); }
    return D;
  }
  const SMALL_SEED = 4402;

  // ---------- Metrics (real maths, also recomputed independently in the test harness) ----------
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
  function corr(a, b) { const ma = mean(a), mb = mean(b); let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < a.length; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return sab / Math.sqrt(saa * sbb); }
  // Two-sample Kolmogorov-Smirnov statistic: largest gap between the two empirical CDFs (ties handled).
  function ks(a, b) { a = a.slice().sort((x, y) => x - y); b = b.slice().sort((x, y) => x - y); let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { const x = Math.min(a[i], b[j]); while (i < a.length && a[i] <= x) i++; while (j < b.length && b[j] <= x) j++; d = Math.max(d, Math.abs(i / a.length - j / b.length)); } return d; }
  // Wasserstein-1 distance: area between the two empirical CDFs.
  function w1(a, b) { a = a.slice().sort((x, y) => x - y); b = b.slice().sort((x, y) => x - y); const xs = Array.from(new Set(a.concat(b))).sort((x, y) => x - y); let i = 0, j = 0, s = 0; for (let k = 0; k < xs.length - 1; k++) { while (i < a.length && a[i] <= xs[k]) i++; while (j < b.length && b[j] <= xs[k]) j++; s += Math.abs(i / a.length - j / b.length) * (xs[k + 1] - xs[k]); } return s; }
  const KS_C = Math.sqrt(-Math.log(0.001 / 2) / 2); // asymptotic KS critical constant at alpha = 0.001 (1.949)
  const Z_CRIT = 3.29; // two-sided alpha = 0.001
  const ksCrit = (n, m) => KS_C * Math.sqrt((n + m) / (n * m));
  function z2(p1, n1, p2, n2) { const p = (p1 * n1 + p2 * n2) / (n1 + n2); const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); return se > 0 ? (p1 - p2) / se : 0; }
  const rate = (rows) => (rows.length ? rows.reduce((s, r) => s + r.approved, 0) / rows.length : NaN);
  const SD = { age: sd(TRAIN.map((r) => r.age)), income: sd(TRAIN.map((r) => r.income)), tenure: sd(TRAIN.map((r) => r.tenure)) };
  const dist2 = (a, b) => ((a.age - b.age) / SD.age) ** 2 + ((a.income - b.income) / SD.income) ** 2 + ((a.tenure - b.tenure) / SD.tenure) ** 2 + (a.sex !== b.sex ? 1 : 0) + (a.born !== b.born ? 1 : 0);
  // For each row: distance to the closest training row (DCR) and the majority label of its 5 nearest training rows.
  function neighbours(rows) {
    return rows.map((r) => {
      const best = []; // [d2, label], kept sorted, length <= 5
      for (const t of TRAIN) { const d = dist2(r, t); if (best.length < 5 || d < best[4][0]) { best.push([d, t.approved]); best.sort((x, y) => x[0] - y[0]); if (best.length > 5) best.pop(); } }
      return { dcr: Math.sqrt(best[0][0]), knn: best.reduce((s, b) => s + b[1], 0) >= 3 ? 1 : 0 };
    });
  }
  const SINGLE = [["sex", "F", (r) => r.sex === "F", "women"], ["sex", "M", (r) => r.sex === "M", "men"], ["age", "<50", (r) => r.age < 50, "under 50"], ["age", "50+", (r) => r.age >= 50, "50+"], ["born", "yes", (r) => r.born === "yes", "born abroad"], ["born", "no", (r) => r.born === "no", "born in country"]];
  const sg = (attr, val) => SINGLE.find((g) => g[0] === attr && g[1] === val);
  const PAIRS = { "sex×age": ["sex", "age"], "sex×born": ["sex", "born"], "age×born": ["age", "born"] };
  const CELLS = []; for (const [pk, [a, b]] of Object.entries(PAIRS)) for (const ga of SINGLE.filter((g) => g[0] === a)) for (const gb of SINGLE.filter((g) => g[0] === b)) CELLS.push({ pair: pk, parents: [ga, gb], f: (r) => ga[2](r) && gb[2](r), name: `${ga[3]} × ${gb[3]}` });

  const HOLD_NB = neighbours(HOLD);
  const HOLD_DCR_Q05 = (() => { const d = HOLD_NB.map((x) => x.dcr).sort((x, y) => x - y); return d[Math.floor(0.05 * d.length)]; })();
  const disagree = (rows, nb, f) => { let n = 0, w = 0; rows.forEach((r, i) => { if (f(r)) { n++; if (nb[i].knn !== r.approved) w++; } }); return { n, p: n ? w / n : NaN }; };
  const HOLD_DIS = SINGLE.map((g) => disagree(HOLD, HOLD_NB, g[2]));
  const keyOf = (r) => [r.sex, r.age, r.born, r.tenure, r.income, r.approved].join("|");

  function metrics(rows) {
    const m = { n: rows.length };
    const seen = new Set(); let dup = 0; for (const r of rows) { const k = keyOf(r); if (seen.has(k)) dup++; else seen.add(k); } m.dupShare = dup / rows.length; m.dupRows = dup;
    m.ks = {}; for (const c of ["age", "income", "tenure"]) m.ks[c] = ks(TRAIN.map((r) => r[c]), rows.map((r) => r[c]));
    m.ksCrit = ksCrit(TRAIN.length, rows.length);
    m.w1 = w1(TRAIN.map((r) => r.income), rows.map((r) => r.income));
    m.corrReal = corr(TRAIN.map((r) => r.age), TRAIN.map((r) => r.income)); m.corrSyn = corr(rows.map((r) => r.age), rows.map((r) => r.income));
    const nb = neighbours(rows); m.dcrShare = nb.filter((x) => x.dcr < HOLD_DCR_Q05).length / rows.length; m.dcrMedian = nb.map((x) => x.dcr).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
    m.dis = SINGLE.map((g, i) => { const s = disagree(rows, nb, g[2]), h = HOLD_DIS[i]; return { g, n: s.n, p: s.p, hold: h.p, excess: s.p - h.p, z: z2(s.p, s.n, h.p, h.n) }; });
    const grp = (f) => { const a = TRAIN.filter(f), b = rows.filter(f); const pr = rate(a), ps = rate(b); return { nr: a.length, ns: b.length, real: pr, syn: ps, d: ps - pr, z: b.length && a.length ? z2(ps, b.length, pr, a.length) : 0 }; };
    m.single = SINGLE.map((g) => Object.assign({ g }, grp(g[2])));
    m.cells = CELLS.map((c) => Object.assign({ c }, grp(c.f)));
    m.within = SINGLE.filter((g) => g[0] === "born" || g[0] === "sex").map((g) => { const a = TRAIN.filter(g[2]).map((r) => r.income), b = rows.filter(g[2]).map((r) => r.income); return { g, d: ks(a, b), crit: ksCrit(a.length, b.length) }; });
    m.dp = ["sex", "age", "born"].map((attr) => { const [ga, gb] = SINGLE.filter((g) => g[0] === attr); const A = m.single.find((x) => x.g === ga), B = m.single.find((x) => x.g === gb); const real = A.real - B.real, syn = A.syn - B.syn; const se = Math.sqrt(A.real * (1 - A.real) / A.nr + B.real * (1 - B.real) / B.nr + A.syn * (1 - A.syn) / A.ns + B.syn * (1 - B.syn) / B.ns); return { attr, a: ga[3], b: gb[3], real, syn, d: syn - real, z: se > 0 ? (syn - real) / se : 0 }; });
    return m;
  }

  // ---------- Audit versions: the same checks with different coverage and thresholds ----------
  const CHECKS = {
    drift: "Marginal KS per column", dup: "Exact duplicates", fair: "Demographic parity gap by sex, age band, born abroad", copy: "Distance to closest real record",
    corr: "Age and income correlation", borrow: "Income KS within each group", inter: "Intersectional approval rates", lnoise: "Label agreement with 5 nearest real rows",
  };
  const FLAW = { copy: "near-copies", borrow: "borrowed values", lnoise: "subgroup label noise", corr: "broken correlation", dup: "duplicates", inter: "hidden intersectional gap", drift: "marginal drift", fair: "parity gap changed" };
  const V = {
    v1: { label: "Audit v1 · quick check", sig: false, drift: { on: true, ks: 0.08 }, dup: { on: true, max: 0.02 }, fair: { on: true, d: 0.1 }, copy: { on: false, share: 0.1 }, corr: { on: false, d: 0.15 }, borrow: { on: false, ks: 0.15 }, inter: { on: false, d: 0.1, pairs: ["sex×age"], hidden: false }, lnoise: { on: false, d: 0.12 } },
    v2: { label: "Audit v2", sig: false, drift: { on: true, ks: 0.12 }, dup: { on: true, max: 0.02 }, fair: { on: true, d: 0.1 }, copy: { on: true, share: 0.1 }, corr: { on: true, d: 0.15 }, borrow: { on: true, ks: 0.15 }, inter: { on: true, d: 0.1, pairs: ["sex×age"], hidden: false }, lnoise: { on: false, d: 0.12 } },
  };
  const OWN = { label: "Your audit", sig: true, drift: { on: true, ks: 0.12 }, dup: { on: true, max: 0.02 }, fair: { on: true, d: 0.1 }, copy: { on: true, share: 0.1 }, corr: { on: true, d: 0.15 }, borrow: { on: true, ks: 0.15 }, inter: { on: true, d: 0.1, pairs: ["sex×age", "sex×born", "age×born"], hidden: true }, lnoise: { on: true, d: 0.12 } };

  function audit(m, s) {
    const out = [], flag = (code, why) => out.push({ code, why });
    if (s.drift.on) for (const c of ["age", "income", "tenure"]) if (m.ks[c] > s.drift.ks && (!s.sig || m.ks[c] > m.ksCrit)) flag("drift", `${c} KS ${f3(m.ks[c])} > ${s.drift.ks}`);
    if (s.dup.on && m.dupShare > s.dup.max) flag("dup", `${m.dupRows} exact duplicate rows (${pct(m.dupShare)})`);
    if (s.fair.on) for (const d of m.dp) if (Math.abs(d.d) > s.fair.d && (!s.sig || Math.abs(d.z) > Z_CRIT)) flag("fair", `parity gap ${d.a} minus ${d.b}: real ${f2(d.real)}, synthetic ${f2(d.syn)}`);
    if (s.copy.on && m.dcrShare > s.copy.share) flag("copy", `${pct(m.dcrShare)} of rows closer to a real row than 95% of holdout rows are (expected about 5%)`);
    if (s.corr.on && Math.abs(m.corrSyn - m.corrReal) > s.corr.d) flag("corr", `age and income r: real ${f2(m.corrReal)}, synthetic ${f2(m.corrSyn)}`);
    if (s.borrow.on) for (const w of m.within) if (w.d > s.borrow.ks && (!s.sig || w.d > w.crit)) flag("borrow", `income KS within ${w.g[3]} ${f3(w.d)}`);
    if (s.inter.on) {
      for (const x of m.cells) {
        if (!s.inter.pairs.includes(x.c.pair)) continue;
        // Hidden-gap rule: subtract both parent groups' movement and test what is left (the interaction residual).
        const res = x.d - x.c.parents.reduce((t, p) => t + m.single.find((y) => y.g === p).d, 0);
        const size = s.inter.hidden ? res : x.d;
        if (Math.abs(size) <= s.inter.d || (s.sig && Math.abs(x.z) <= Z_CRIT)) continue;
        flag("inter", `${x.c.name}: approval real ${f2(x.real)}, synthetic ${f2(x.syn)} (z ${x.z.toFixed(1)}${s.inter.hidden ? `, ${f2(res)} left after its parent groups` : ""})`);
      }
    }
    if (s.lnoise.on) for (const d of m.dis) if (d.n >= 30 && d.excess > s.lnoise.d && (!s.sig || d.z > Z_CRIT)) flag("lnoise", `${d.g[3]}: ${pct(d.p)} disagree with nearest real rows vs ${pct(d.hold)} in holdout`);
    return out;
  }
  const SEV = { high: 3, medium: 2, low: 1 };
  function score(DS, flagsOf) {
    const rows = DS.map((d) => {
      const fl = flagsOf(d), codes = Array.from(new Set(fl.map((f) => f.code)));
      const gold = d.gold.flaws.map((f) => f.code), accept = d.gold.accept || [];
      const caught = d.gold.flaws.filter((f) => codes.includes(f.code)), missed = d.gold.flaws.filter((f) => !codes.includes(f.code));
      const fa = codes.filter((c) => !gold.includes(c) && !accept.includes(c));
      return { d, fl, codes, caught, missed, fa };
    });
    const all = DS.flatMap((d) => d.gold.flaws);
    const wAll = all.reduce((s, f) => s + SEV[f.sev], 0), wCaught = rows.reduce((s, r) => s + r.caught.reduce((t, f) => t + SEV[f.sev], 0), 0);
    return {
      rows, flaws: all.length, caught: rows.reduce((s, r) => s + r.caught.length, 0), weighted: wCaught / wAll,
      falseAlarms: rows.reduce((s, r) => s + r.fa.length, 0), cleanHeld: rows.filter((r) => !r.d.gold.flaws.length && r.fa.length).length, clean: DS.filter((d) => !d.gold.flaws.length).length,
      interAll: all.filter((f) => f.code === "inter").length, interMissed: rows.reduce((s, r) => s + r.missed.filter((f) => f.code === "inter").length, 0),
    };
  }

  // ---------- UI ----------
  let DS = null, current = "v1", sel = "S08", pasted = null, pasteErr = "";
  const settings = () => (current === "own" ? OWN : V[current]);
  function flagsFor() {
    if (current === "paste") return (d) => (pasted && pasted[d.id] ? pasted[d.id].map((c) => ({ code: String(c), why: "from pasted JSON" })) : []);
    const s = settings(); return (d) => audit(d.m, s);
  }
  function describe(s) {
    const on = Object.keys(CHECKS).filter((k) => s[k].on);
    const th = { drift: `KS > ${s.drift.ks}`, dup: `> ${pct(s.dup.max)} of rows`, fair: `gap moves > ${s.fair.d}`, copy: `> ${pct(s.copy.share)} of rows below the holdout 5th percentile`, corr: `r moves > ${s.corr.d}`, borrow: `KS > ${s.borrow.ks}`, inter: `${s.inter.pairs.join(", ")}; rate moves > ${s.inter.d}${s.inter.hidden ? " after subtracting both parent groups' movement" : ""}`, lnoise: `excess disagreement > ${s.lnoise.d}` };
    return `<div class="small">${on.map((k) => `<span class="pill info" style="margin:2px">${esc(CHECKS[k])}: ${esc(th[k])}</span>`).join(" ")}</div><div class="small note" style="margin-top:6px">Not run: ${Object.keys(CHECKS).filter((k) => !s[k].on).map((k) => esc(CHECKS[k])).join(", ") || "none"}. ${s.sig ? "Size-aware: every threshold also needs significance at α = 0.001." : "Fixed thresholds, no allowance for small samples."}</div>`;
  }
  function ownControls() {
    const s = OWN, num = (k, f, step) => `<input type="number" data-k="${k}" data-f="${f}" step="${step}" value="${s[k][f]}" style="width:80px;padding:4px 6px">`;
    const rowsHtml = Object.keys(CHECKS).map((k) => {
      const f = { drift: num(k, "ks", 0.01), dup: num(k, "max", 0.01), fair: num(k, "d", 0.01), copy: num(k, "share", 0.01), corr: num(k, "d", 0.01), borrow: num(k, "ks", 0.01), inter: num(k, "d", 0.01), lnoise: num(k, "d", 0.01) }[k];
      const extra = k === "inter" ? Object.keys(PAIRS).map((p) => `<label class="small"><input type="checkbox" data-pair="${p}" ${s.inter.pairs.includes(p) ? "checked" : ""}> ${p}</label>`).join(" ") + ` <label class="small"><input type="checkbox" data-hidden="1" ${s.inter.hidden ? "checked" : ""}> subtract parent groups</label>` : "";
      return `<div class="row small" style="margin:4px 0"><label style="min-width:330px"><input type="checkbox" data-on="${k}" ${s[k].on ? "checked" : ""}> ${esc(CHECKS[k])}</label> threshold ${f} ${extra}</div>`;
    }).join("");
    return rowsHtml + `<div class="row small" style="margin-top:6px"><label><input type="checkbox" id="fad-sig" ${s.sig ? "checked" : ""}> Size-aware: also require significance at α = 0.001 (KS critical value, two-proportion z &gt; 3.29)</label></div>`;
  }
  function renderOpts() {
    const el = $("fad-opts");
    if (current === "paste") {
      const ex = {}; for (const d of DS) { const c = Array.from(new Set(audit(d.m, V.v2).map((f) => f.code))); if (c.length) ex[d.id] = c; }
      el.innerHTML = `<div class="small note">Paste your audit's flags as JSON: dataset id to a list of flaw codes (${Object.keys(FLAW).map((c) => `<span class="mono">${c}</span>`).join(", ")}). Prefilled with Audit v2's output.</div><textarea id="fad-paste" style="min-height:120px;margin-top:8px">${esc(pasted ? JSON.stringify(pasted) : JSON.stringify(ex))}</textarea><div class="row" style="margin-top:8px"><button class="btn small" id="fad-score">Score these flags</button><span class="err">${esc(pasteErr)}</span></div>`;
      if (!pasted) pasted = ex;
      $("fad-score").onclick = () => { try { const j = JSON.parse($("fad-paste").value); if (typeof j !== "object" || Array.isArray(j)) throw new Error("expected an object"); pasted = j; pasteErr = ""; } catch (e) { pasteErr = "Could not parse: " + e.message; } render(); };
      return;
    }
    if (current === "own") {
      el.innerHTML = ownControls();
      el.querySelectorAll("input").forEach((inp) => (inp.onchange = () => {
        if (inp.dataset.on) OWN[inp.dataset.on].on = inp.checked;
        else if (inp.dataset.f) { const v = parseFloat(inp.value); if (isFinite(v)) OWN[inp.dataset.k][inp.dataset.f] = v; }
        else if (inp.dataset.pair) { const p = inp.dataset.pair; OWN.inter.pairs = inp.checked ? Array.from(new Set(OWN.inter.pairs.concat(p))) : OWN.inter.pairs.filter((x) => x !== p); }
        else if (inp.dataset.hidden) OWN.inter.hidden = inp.checked;
        else if (inp.id === "fad-sig") OWN.sig = inp.checked;
        renderResults();
      }));
      return;
    }
    el.innerHTML = describe(V[current]);
  }
  function renderResults() {
    const S = score(DS, flagsFor());
    $("fad-stats").innerHTML = [
      ["Flaws caught", `${S.caught}<small> / ${S.flaws}</small>`, `${pct(S.weighted)} of severity weight (high 3, medium 2, low 1)`],
      ["False alarms", `${S.falseAlarms}`, `${S.cleanHeld} of ${S.clean} clean datasets held back`],
      ["Intersectional gaps missed", `${S.interMissed}<small> / ${S.interAll}</small>`, "hidden behind fair-looking single-attribute rates"],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="small note">${n}</div></div>`).join("");
    const res = (r) => {
      const p = [];
      if (r.d.gold.flaws.length) p.push(r.missed.length === 0 ? '<span class="pill good">caught</span>' : r.caught.length ? '<span class="pill warn">partly caught</span>' : '<span class="pill bad">missed</span>');
      else if (!r.fa.length) p.push('<span class="pill good">passed</span>');
      if (r.fa.length) p.push(`<span class="pill bad">false alarm: ${r.fa.map((c) => esc(FLAW[c] || c)).join(", ")}</span>`);
      return p.join(" ");
    };
    $("fad-table").innerHTML = `<tr><th>Set</th><th>Rows</th><th>What the generator did</th><th>Hand mark</th><th>Flags raised</th><th>Result</th></tr>` + S.rows.map((r) => `<tr data-id="${r.d.id}" style="cursor:pointer;${r.d.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${r.d.id}</td><td>${r.d.rows.length}</td><td><b>${esc(r.d.name)}</b><div class="small note">${esc(r.d.how)}</div></td><td class="small">${r.d.gold.flaws.length ? r.d.gold.flaws.map((f) => `${esc(FLAW[f.code])} <span class="pill ${f.sev === "high" ? "bad" : f.sev === "medium" ? "warn" : "info"}">${f.sev}</span>`).join("<br>") : '<span class="pill good">clean</span>'}${(r.d.gold.accept || []).length ? `<div class="note small">also accepted as symptoms: ${r.d.gold.accept.map((c) => esc(FLAW[c])).join(", ")}</div>` : ""}</td><td class="small">${r.codes.length ? r.codes.map((c) => esc(FLAW[c] || c)).join(", ") : "none"}</td><td>${res(r)}</td></tr>`).join("");
    $("fad-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; renderResults(); }));
    renderDetail(S.rows.find((r) => r.d.id === sel));
  }
  function heat(d) { const a = Math.min(1, Math.abs(d) / 0.35) * 0.55; return d < 0 ? `rgba(179,38,30,${a.toFixed(2)})` : `rgba(47,91,234,${a.toFixed(2)})`; }
  function renderDetail(r) {
    const d = r.d, m = d.m;
    const met = [
      ["KS age / income / tenure", `${f3(m.ks.age)} / ${f3(m.ks.income)} / ${f3(m.ks.tenure)}`, `critical value at α = 0.001: ${f3(m.ksCrit)}`],
      ["Wasserstein-1, income", f2(m.w1), "in income units (invented thousands per month)"],
      ["Age and income correlation r", `${f2(m.corrSyn)}`, `real ${f2(m.corrReal)}`],
      ["Rows closer to a real row than the holdout 5th percentile", pct(m.dcrShare), `threshold distance ${f3(HOLD_DCR_Q05)}; about 5% expected; median DCR ${f3(m.dcrMedian)}`],
      ["Exact duplicate rows", `${m.dupRows} (${pct(m.dupShare)})`, ""],
    ].concat(m.dp.map((x) => [`Parity gap, ${x.a} minus ${x.b}`, f2(x.syn), `real ${f2(x.real)}`]))
      .concat(m.dis.map((x) => [`Label disagreement, ${x.g[3]}`, `${pct(x.p)} (n ${x.n})`, `holdout ${pct(x.hold)}; excess ${x.excess >= 0 ? "+" : ""}${f2(x.excess)}, z ${x.z.toFixed(1)}`]));
    const cellRow = (x, name) => `<tr><td class="small">${esc(name)}</td><td class="small">${f2(x.real)} <span class="note">(${x.nr})</span></td><td class="small">${f2(x.syn)} <span class="note">(${x.ns})</span></td><td class="small mono" style="background:${heat(x.d)}">${x.d >= 0 ? "+" : ""}${f2(x.d)}</td><td class="small mono">${x.z.toFixed(1)}</td></tr>`;
    const heatTable = `<table><tr><th>Group</th><th>Real</th><th>Synthetic</th><th>Δ</th><th>z</th></tr>${m.single.map((x) => cellRow(x, x.g[3])).join("")}${Object.keys(PAIRS).map((p) => `<tr><td colspan="5" class="label" style="padding-top:12px">${p}</td></tr>` + m.cells.filter((x) => x.c.pair === p).map((x) => cellRow(x, x.c.name)).join("")).join("")}</table>`;
    const note = [`# Audit note: ${d.id} (synthetic test set, invented data)`, `rows: ${m.n} | columns: sex, age, born_abroad, tenure, income, approved`, `generator: ${d.how}`, `hand mark: ${d.gold.flaws.length ? d.gold.flaws.map((f) => `${FLAW[f.code]} (${f.sev})`).join(", ") : "clean"}. ${d.gold.note}${(d.gold.accept || []).length ? ` Accepted symptoms: ${d.gold.accept.map((c) => FLAW[c]).join(", ")}.` : ""}`, `audit: ${current === "paste" ? "pasted flags" : settings().label}`, ...(r.fl.length ? r.fl.map((f) => `  flag ${f.code}: ${f.why}`) : ["  no flags"]), `result: ${r.d.gold.flaws.length ? (r.missed.length ? `missed ${r.missed.map((f) => FLAW[f.code]).join(", ")}` : "flaw caught") : r.fa.length ? "clean set held back" : "clean set passed"}${r.fa.length ? `; false alarm: ${r.fa.map((c) => FLAW[c] || c).join(", ")}` : ""}`].join("\n");
    $("fad-detail").innerHTML = `<div class="label">${esc(d.id)} · ${esc(d.name)}</div><div class="grid2"><div><table>${met.map(([a, b, c]) => `<tr><td class="small">${esc(a)}</td><td class="small mono">${esc(b)}</td><td class="small note">${esc(c)}</td></tr>`).join("")}</table></div><div><div class="small note" style="margin-bottom:6px">Approval rate by group and intersection, real training rows against this set. Red: lower than real, blue: higher.</div>${heatTable}</div></div><pre id="fad-note" style="white-space:pre-wrap">${esc(note)}</pre>`;
  }
  function render() {
    $("fad-tabs").innerHTML = [["v1", V.v1.label], ["v2", V.v2.label], ["own", OWN.label], ["paste", "Paste flags"]].map(([k, l]) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${esc(l)}</button>`).join("");
    $("fad-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.k; render(); }));
    renderOpts(); renderResults();
  }
  function init() { DS = build(); for (const d of DS) d.m = metrics(d.rows); render(); }
  window.addEventListener("DOMContentLoaded", init);
})();
