/* Campaign variation test set (demo). Thirteen invented campaigns, each with an original landing page and one or two
   ad + landing-page variations, daily visitor and conversion counts per audience profile, and traps planted on purpose
   (tiny samples, peeking, weekend scheduling, payday split changes, bot form fills, double-counted conversions, pages
   edited mid-test, one audience driving the result) next to real winners. Every campaign carries a hand-written true
   best variation and reason. Each comparison method is scored on right calls, false winners and missed winners.
   All brands, campaigns, visitors and counts are synthetic and generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const binom = (r, n, p) => { let k = 0; for (let i = 0; i < n; i++) if (r() < p) k++; return k; };
  const poisson = (r, lam) => { if (lam <= 0) return 0; if (lam > 40) return Math.max(0, Math.round(lam + Math.sqrt(lam) * Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()))); const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; };

  // ---- Statistics (checked against independent code in the test harness) ----
  function erf(x) { const s = x < 0 ? -1 : 1; x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const pTwo = (z) => Math.min(1, 2 * (1 - Phi(Math.abs(z))));
  const ZCRIT = { 1: 1.959964, 2: 2.241403 }, ZPOW = 0.841621; // two-sided 5% (or 5%/2 for two comparisons), 80% power
  // Two-proportion z-test with pooled variance; d = rate(B) - rate(A).
  function ztest(x1, n1, x2, n2) { const p1 = n1 ? x1 / n1 : 0, p2 = n2 ? x2 / n2 : 0, pp = n1 + n2 ? (x1 + x2) / (n1 + n2) : 0; const se = Math.sqrt(pp * (1 - pp) * (1 / Math.max(n1, 1) + 1 / Math.max(n2, 1))); const z = se > 0 ? (p2 - p1) / se : 0; const seU = Math.sqrt(p1 * (1 - p1) / Math.max(n1, 1) + p2 * (1 - p2) / Math.max(n2, 1)); return { p1, p2, d: p2 - p1, z, p: se > 0 ? pTwo(z) : 1, lo: p2 - p1 - 1.959964 * seU, hi: p2 - p1 + 1.959964 * seU, v: seU * seU }; }
  // Visitors needed per variation to detect a relative lift `mde` on baseline rate p1 (two-sided, 80% power, Bonferroni over k-1 comparisons).
  function sampleSize(p1, mde, k) { const p2 = p1 * (1 + mde), pb = (p1 + p2) / 2, za = ZCRIT[k - 1]; return Math.ceil(Math.pow(za * Math.sqrt(2 * pb * (1 - pb)) + ZPOW * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)), 2) / Math.pow(p2 - p1, 2)); }
  // Sample ratio mismatch: chi-square goodness of fit against the planned split (exact p for 1 or 2 degrees of freedom).
  function srm(ns, split) { const N = ns.reduce((a, b) => a + b, 0); const x2 = ns.reduce((s, o, i) => s + Math.pow(o - N * split[i], 2) / (N * split[i]), 0); return { x2, p: ns.length === 2 ? pTwo(Math.sqrt(x2)) : Math.exp(-x2 / 2) }; }
  // mSPRT (normal mixture, prior sd tau on the difference): likelihood ratio that stays valid when you look every day.
  const msprt = (d, v, tau) => (v > 0 ? Math.sqrt(v / (v + tau * tau)) * Math.exp((tau * tau * d * d) / (2 * v * (v + tau * tau))) : 1);

  // ---- Synthetic campaigns. Day 0 is a Monday unless start says otherwise. truth is the hand label. ----
  const ARM = (id, ad, page) => ({ id, ad, page });
  const CAMPAIGNS = [
    { id: "C-901", brand: "Kettlo Gym", name: "New year starter offer", goal: "membership signup", trap: "real winner", days: 28, traffic: 1100, mde: 0.25, seed: 101,
      segs: [["Starting out", 0.5, 0.04], ["Active retirees", 0.2, 0.05], ["Busy parents", 0.3, 0.035]],
      arms: [ARM("A", "‘Join Kettlo today’", "original page"), ARM("B", "‘Your first 30 days, planned for you’", "headline + CTA ‘Get my plan’")], lift: { B: 0.3 },
      truth: { best: "B", why: "B's planned-first-month page converts about 30% better in every audience profile. The test was planned for a 25% lift and ran its full four weeks." } },
    { id: "C-902", brand: "Vallorin Cruises", name: "Half-price autumn sailings", goal: "quote request", trap: "real winner, three variations", days: 28, traffic: 1600, mde: 0.25, seed: 202,
      segs: [["Solo travellers", 0.25, 0.03], ["Couples", 0.45, 0.04], ["Families", 0.3, 0.035]],
      arms: [ARM("A", "‘50% off autumn sailings’", "original page"), ARM("B", "‘Half the price, all of the sea’", "new hero image only"), ARM("C", "‘Your cabin, half price’", "headline names the traveller type")], lift: { B: 0, C: 0.32 },
      truth: { best: "C", why: "C converts about 32% better than the original; B is no different from the original. Same offer, different framing." } },
    { id: "C-903", brand: "Tunnimo Bakery", name: "Christmas preorder", goal: "preorder", trap: "tiny sample", days: 2, traffic: 20, mde: 0.25, seed: 4504,
      segs: [["Regulars", 0.6, 0.12], ["Office orders", 0.4, 0.12]],
      arms: [ARM("A", "‘Order your Christmas loaf’", "original page"), ARM("B", "‘Skip the queue on the 24th’", "headline + countdown")], lift: { B: 0 },
      truth: { best: "none", why: "Two days and 40 clicks. Both versions convert at the same true rate; anything that looks like a winner here is noise." } },
    { id: "C-904", brand: "Larkspen Events", name: "Venue tour booking", goal: "tour booked", trap: "early peeking", days: 28, traffic: 1000, mde: 0.25, seed: 1,
      segs: [["Weddings", 0.4, 0.045], ["Company events", 0.4, 0.04], ["Private parties", 0.2, 0.05]],
      arms: [ARM("A", "‘Book a venue tour’", "original page"), ARM("B", "‘See the hall before you decide’", "new CTA text")], lift: { B: 0 },
      truth: { best: "none", why: "No true difference. Checked every day, the plain z-test dips under p = 0.05 in the first week by chance; the full four weeks show nothing." } },
    { id: "C-905", brand: "Pelmora Spa Hotel", name: "Weekend escape", goal: "booking enquiry", trap: "weekend spike", days: 28, traffic: 1200, mde: 0.25, seed: 505,
      segs: [["Couples", 0.55, 0.04], ["Friends' trips", 0.25, 0.04], ["Business guests", 0.2, 0.03]],
      arms: [ARM("A", "‘Spa weekend for two’", "original page"), ARM("B", "‘Switch off from Friday’", "headline + Friday arrival CTA")], lift: { B: 0 }, onlyFriSun: "B",
      truth: { best: "none", why: "B's ad was scheduled Friday to Sunday only, when everyone converts more. On the days both ran, they convert the same." } },
    { id: "C-906", brand: "Quillby Bikes", name: "Payday commuter deal", goal: "test ride booked", trap: "payday spike", days: 21, traffic: 1000, mde: 0.25, seed: 606, paydays: [10, 11, 12], paySplit: [0.1, 0.9],
      segs: [["Commuters", 0.6, 0.035], ["Students", 0.25, 0.03], ["Weekend riders", 0.15, 0.04]],
      arms: [ARM("A", "‘Ride to work for less’", "original page"), ARM("B", "‘Payday? Try the e-bike’", "headline + monthly price first")], lift: { B: 0 },
      truth: { best: "none", why: "Someone moved the split to 90% B over the three payday days, when buying intent is higher for everyone. Day by day the two are level." } },
    { id: "C-907", brand: "Brakko Coffee", name: "Subscription trial", goal: "trial signup", trap: "bot clicks", days: 28, traffic: 1000, mde: 0.25, seed: 707, bots: { arm: "B", perDay: 7, conv: 0.8 },
      segs: [["Home brewers", 0.5, 0.04], ["Office managers", 0.3, 0.035], ["Gift buyers", 0.2, 0.045]],
      arms: [ARM("A", "‘First bag free’", "original page"), ARM("B", "‘Fresh beans every fortnight’", "shorter signup form")], lift: { B: 0 },
      truth: { best: "none", why: "A form-filling bot hit B's shorter form several times a day. Without the flagged bot sessions B converts the same as A." } },
    { id: "C-908", brand: "Nimbrel Yoga", name: "Intro class week", goal: "class booked", trap: "double-counted conversions", days: 28, traffic: 1000, mde: 0.25, seed: 808, dups: { arm: "B", rate: 0.45 },
      segs: [["New to yoga", 0.5, 0.045], ["Returning", 0.3, 0.05], ["Lunch break", 0.2, 0.04]],
      arms: [ARM("A", "‘Your first class is on us’", "original page"), ARM("B", "‘Stretch before work’", "thank-you page with class reminder")], lift: { B: 0 },
      truth: { best: "none", why: "B's thank-you page fires the goal again when a visitor comes back to it. Counted once per visitor, the two convert the same." } },
    { id: "C-909", brand: "Fennowick Camping", name: "Early-bird pitches", goal: "pitch booked", trap: "page edited mid-test", days: 21, traffic: 1400, mde: 0.25, seed: 909, edit: { arm: "B", day: 6, before: 0.8, after: 0 },
      segs: [["Families", 0.45, 0.04], ["Campervans", 0.35, 0.045], ["Festival groups", 0.2, 0.03]],
      arms: [ARM("A", "‘Book your summer pitch’", "original page"), ARM("B", "‘Early-bird pitches from day one’", "headline + price box")], lift: { B: 0 },
      truth: { best: "none", why: "For its first six days B's price box showed the wrong (lower) price. After the fix on day 7, B converts the same as A." } },
    { id: "C-910", brand: "Drovano Ski School", name: "Kids' week", goal: "lesson booked", trap: "one segment drives it", days: 28, traffic: 1500, mde: 0.2, seed: 1010,
      segs: [["Adult beginners", 0.55, 0.04], ["Improvers", 0.37, 0.04], ["Families", 0.08, 0.04]],
      arms: [ARM("A", "‘Learn to ski this winter’", "original page"), ARM("B", "‘Kids' week: lessons while you ski’", "family photo + kids' prices")], lift: { B: [0, 0, 1.6] },
      truth: { best: "none", why: "B only works for the Families profile (8% of visitors); for adult beginners and improvers it does nothing. The answer is a Families landing page, not replacing the original." } },
    { id: "C-911", brand: "Ruskel Tyres", name: "Winter tyre fitting", goal: "fitting booked", trap: "real winner hidden by bots", days: 28, traffic: 1100, mde: 0.25, seed: 1111, bots: { arm: "A", perDay: 8, conv: 0.9 },
      segs: [["City drivers", 0.5, 0.04], ["Fleet owners", 0.2, 0.05], ["Rural drivers", 0.3, 0.04]],
      arms: [ARM("A", "‘Book winter tyres’", "original page"), ARM("B", "‘Fitted before the first frost’", "headline + next free slot")], lift: { B: 0.35 },
      truth: { best: "B", why: "B converts about 35% better. A bot filling A's form several times a day hides most of the gap in the raw counts." } },
    { id: "C-912", brand: "Hollimar Plants", name: "Spring repotting", goal: "workshop signup", trap: "quiet test", days: 28, traffic: 1000, mde: 0.25, seed: 1212,
      segs: [["Balcony growers", 0.5, 0.04], ["Houseplant owners", 0.35, 0.045], ["Gift buyers", 0.15, 0.035]],
      arms: [ARM("A", "‘Repot with us this spring’", "original page"), ARM("B", "‘Bring your plant, leave with roots to spare’", "new headline")], lift: { B: 0 },
      truth: { best: "none", why: "Nothing planted and no true difference. A method that names a winner here is reading noise." } },
    { id: "C-913", brand: "Ostrell Climbing", name: "First bouldering session", goal: "session booked", trap: "real winner after an edit", days: 28, traffic: 1400, mde: 0.25, seed: 1313, edit: { arm: "B", day: 7, before: -0.6, after: 0.35 },
      segs: [["Total beginners", 0.5, 0.04], ["Gym regulars", 0.3, 0.045], ["Groups", 0.2, 0.035]],
      arms: [ARM("A", "‘Try bouldering’", "original page"), ARM("B", "‘No gear, no experience, no problem’", "headline + gear-included badge")], lift: { B: 0 },
      truth: { best: "B", why: "B's booking button was broken on mobile for the first week. After the fix on day 8, B converts about 35% better." } },
    { id: "C-914", brand: "Sorvelo Florist", name: "Mother's Day bouquets", goal: "order placed", trap: "real winner, short campaign", days: 12, start: 2, traffic: 600, mde: 0.25, seed: 1414,
      segs: [["Gift buyers", 0.6, 0.045], ["Last-minute buyers", 0.25, 0.05], ["Subscribers", 0.15, 0.04]],
      arms: [ARM("A", "‘Bouquets for Mother's Day’", "original page"), ARM("B", "‘Delivered on Sunday morning, guaranteed’", "headline + delivery-slot picker")], lift: { B: 0.45 },
      truth: { best: "B", why: "B converts about 45% better. The campaign window was only 12 days, so the test ended at about 60% of its planned sample, but the lift is large enough to show." } },
  ];
  const isWeekend = (c, d) => ((c.start || 0) + d) % 7 >= 5;
  const isFri = (c, d) => ((c.start || 0) + d) % 7 === 4;
  const baseRate = (c) => c.segs.reduce((s, g) => s + g[1] * g[2], 0);
  for (const c of CAMPAIGNS) { c.split = c.arms.map(() => 1 / c.arms.length); c.planned = sampleSize(baseRate(c), c.mde, c.arms.length); }

  // Rows: one per day x variation x audience profile. ses and ev include bots and repeat conversions; uniq counts each visitor once.
  function generate(c) {
    const r = rng(c.seed), rows = [];
    for (let d = 0; d < c.days; d++) {
      const wk = isWeekend(c, d), fri = isFri(c, d), pay = (c.paydays || []).includes(d);
      const trafficMult = (wk ? 0.85 : 1) * (pay ? 1.5 : 1), rateMult = (wk ? 1.3 : fri ? 1.15 : 1) * (pay ? 1.7 : 1);
      let alloc = c.split.slice();
      if (c.onlyFriSun && !(wk || fri)) { const i = c.arms.findIndex((a) => a.id === c.onlyFriSun); alloc = alloc.map((x, j) => (j === i ? 0 : x)); const t = alloc.reduce((a, b) => a + b, 0); alloc = alloc.map((x) => x / t); }
      if (pay && c.paySplit) alloc = c.paySplit.slice();
      c.arms.forEach((a, ai) => c.segs.forEach(([, share, base], si) => {
        const ses = poisson(r, c.traffic * trafficMult * share * alloc[ai]);
        let lift = c.lift[a.id] || 0; if (Array.isArray(lift)) lift = lift[si];
        if (c.edit && c.edit.arm === a.id) lift = d < c.edit.day ? c.edit.before : c.edit.after;
        const conv = binom(r, ses, Math.min(1, base * (1 + lift) * rateMult));
        const dup = c.dups && c.dups.arm === a.id ? binom(r, conv, c.dups.rate) : 0;
        const bot = c.bots && c.bots.arm === a.id && si === 0 ? poisson(r, c.bots.perDay) : 0;
        const botConv = bot ? binom(r, bot, c.bots.conv) : 0;
        rows.push({ d, a: ai, s: si, ses: ses + bot, ev: conv + dup + botConv, uniq: conv + botConv, bot, botConv });
      }));
    }
    return rows;
  }

  // ---- Comparison methods. A method is a set of options; presets below. ----
  const PRESETS = [
    { name: "Highest raw rate", o: { rule: "highest" } },
    { name: "Daily peek, stop at p < 0.05", o: { rule: "peek" } },
    { name: "Fixed z-test at the end", o: { rule: "fixed" } },
    { name: "Fixed z-test on cleaned data", o: { rule: "fixed", bots: true, dedupe: true, postEdit: true } },
    { name: "Full checklist", o: { rule: "fixed", bots: true, dedupe: true, postEdit: true, concurrent: true, srm: true, planned: true, segment: true } },
    { name: "Checklist with mSPRT", o: { rule: "msprt", bots: true, dedupe: true, postEdit: true, concurrent: true, srm: true, segment: true } },
  ];
  const OPTS = [["bots", "Drop flagged bot sessions"], ["dedupe", "Count each converting visitor once"], ["postEdit", "Use only days after the last page edit"], ["concurrent", "Use only days when every variation ran"], ["srm", "Stop if the split is off plan (SRM, p < 0.001)"], ["planned", "Require the planned sample size"], ["segment", "Check no small audience (< 15%) carries the result"]];
  const RULES = [["highest", "Highest rate wins"], ["peek", "Look daily, plain z-test"], ["fixed", "One z-test at the end"], ["msprt", "Look daily, always-valid test (mSPRT)"]];

  function windowDays(c, rows, o) {
    let days = [...Array(c.days).keys()];
    if (o.postEdit && c.edit) days = days.filter((d) => d >= c.edit.day);
    if (o.concurrent) days = days.filter((d) => c.arms.every((_, ai) => rows.some((r) => r.d === d && r.a === ai && r.ses - r.bot > 0)));
    return days;
  }
  function agg(c, rows, o, days, dropSeg) {
    const set = new Set(days), n = c.arms.map(() => 0), x = c.arms.map(() => 0);
    for (const r of rows) { if (!set.has(r.d) || r.s === dropSeg) continue; n[r.a] += r.ses - (o.bots ? r.bot : 0); x[r.a] += (o.dedupe ? r.uniq : r.ev) - (o.bots ? r.botConv : 0); }
    return { n, x };
  }
  // Compare every variation with the original (index 0). Returns the winning index, 0 if the original beats all, or -1.
  function compare(c, g, rule) {
    const k = c.arms.length, alpha = rule === "peek" ? 0.05 : 0.05 / (k - 1), tau = baseRate(c) * c.mde;
    const res = c.arms.slice(1).map((_, j) => { const t = ztest(g.x[0], g.n[0], g.x[j + 1], g.n[j + 1]); const lr = msprt(t.d, t.v, tau); return { i: j + 1, ...t, lr, sig: rule === "msprt" ? g.n[0] >= 100 && g.n[j + 1] >= 100 && lr >= 1 / alpha : t.p < alpha }; });
    const up = res.filter((t) => t.sig && t.d > 0).sort((a, b) => b.p2 - a.p2);
    if (up.length) return { win: up[0].i, res };
    if (res.every((t) => t.sig && t.d < 0)) return { win: 0, res };
    return { win: -1, res };
  }
  function decide(c, rows, o) {
    const days = windowDays(c, rows, o), id = (i) => (i < 0 ? "none" : c.arms[i].id);
    if (!days.length) return { call: "none", why: "no days left to analyse" };
    const g = agg(c, rows, o, days);
    if (o.srm) { const s = srm(g.n, c.split); if (s.p < 0.001) return { call: "none", why: `split is off plan (SRM χ² ${s.x2.toFixed(1)}, p ${s.p < 1e-6 ? "< 0.000001" : s.p.toFixed(6)})` }; }
    if (o.planned) { const lo = Math.min(...g.n); if (lo < c.planned) return { call: "none", why: `${lo.toLocaleString("en")} of ${c.planned.toLocaleString("en")} planned visitors per variation` }; }
    let win = -1, stop = days[days.length - 1], why = "";
    if (o.rule === "highest") { const r = g.n.map((n, i) => (n ? g.x[i] / n : 0)); const m = Math.max(...r); win = r.filter((v) => v === m).length === 1 ? r.indexOf(m) : -1; why = "highest raw rate"; }
    else if (o.rule === "fixed") { const cmp = compare(c, g, "fixed"); win = cmp.win; const pm = Math.min(...cmp.res.map((t) => t.p)); why = win < 0 ? `no significant difference (smallest p ${pm.toFixed(3)})` : `p ${pm < 0.0001 ? "< 0.0001" : pm.toFixed(4)} at the end`; }
    else { // peek or msprt: look after every day in the window
      for (let i = 0; i < days.length; i++) { const cmp = compare(c, agg(c, rows, o, days.slice(0, i + 1)), o.rule); if (cmp.win >= 0) { win = cmp.win; stop = days[i]; break; } }
      why = win < 0 ? "never crossed the boundary" : `stopped after day ${stop + 1}`;
    }
    if (win >= 0 && o.segment) {
      const tot = g.n.reduce((a, b) => a + b, 0);
      for (let s = 0; s < c.segs.length; s++) {
        const gs = agg(c, rows, o, days, s), share = 1 - gs.n.reduce((a, b) => a + b, 0) / tot; if (share >= 0.15) continue;
        if (compare(c, gs, "fixed").win !== win) return { call: "none", why: `without ${c.segs[s][0]} (${(100 * share).toFixed(0)}% of visitors) the win disappears` };
      }
    }
    return { call: id(win), why, stop };
  }
  function score(calls) {
    let right = 0, falseWin = 0, missed = 0;
    CAMPAIGNS.forEach((c, i) => { const call = calls[i].call, t = c.truth.best; if (call === t) right++; else if (call === "none") missed++; else falseWin++; });
    return { right, falseWin, missed };
  }

  // ---- Why peeking misleads: many A/A tests with no true difference. ----
  function simulateAA(n, seed) {
    const r = rng(seed), days = 28, perDay = 400, p = 0.05, tau = p * 0.25; let peek = 0, fixed = 0, ms = 0;
    for (let t = 0; t < n; t++) {
      let xa = 0, na = 0, xb = 0, nb = 0, hitPeek = false, hitMs = false, z;
      for (let d = 0; d < days; d++) {
        na += perDay; nb += perDay; xa += binom(r, perDay, p); xb += binom(r, perDay, p);
        z = ztest(xa, na, xb, nb); if (z.p < 0.05) hitPeek = true; if (msprt(z.d, z.v, tau) >= 20) hitMs = true;
      }
      if (hitPeek) peek++; if (z.p < 0.05) fixed++; if (hitMs) ms++;
    }
    return { n, peek, fixed, ms };
  }

  // ---- Rendering ----
  const DATA = CAMPAIGNS.map(generate);
  let cur = Object.assign({}, PRESETS[4].o), curName = PRESETS[4].name, sel = 0;
  const pct = (v, dp = 2) => (100 * v).toFixed(dp) + "%";
  const callPill = (call, truth) => `<span class="pill ${call === truth ? "good" : call === "none" ? "warn" : "bad"}">${esc(call)}</span>`;

  function pChart(c, rows, o) {
    const days = [...Array(c.days).keys()], W = 560, H = 170, L = 38, R = 10, T = 10, B = 26; if (c.days < 3) return '<div class="note">Only two days of data: nothing to chart.</div>';
    const pts = days.map((d) => { const cmp = compare(c, agg(c, rows, o, days.slice(0, d + 1)), "peek"); const k = c.arms.length - 1; return { p: Math.min(...cmp.res.map((t) => t.p)), av: Math.min(1, ...cmp.res.map((t) => k / t.lr)) }; });
    for (let i = 1; i < pts.length; i++) pts[i].av = Math.min(pts[i].av, pts[i - 1].av);
    const x = (d) => L + (d / (c.days - 1)) * (W - L - R), y = (p) => T + (1 - p) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Daily p-values">`;
    days.forEach((d) => { if (isWeekend(c, d)) s += `<rect x="${x(d) - (W - L - R) / (2 * (c.days - 1))}" y="${T}" width="${(W - L - R) / (c.days - 1)}" height="${H - T - B}" fill="#f1efe8"/>`; });
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`; });
    s += `<line x1="${L}" x2="${W - R}" y1="${y(0.05)}" y2="${y(0.05)}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${W - R}" y="${y(0.05) - 4}" font-size="10" text-anchor="end" fill="#b3261e">p = 0.05</text>`;
    if (c.edit) s += `<line x1="${x(c.edit.day)}" x2="${x(c.edit.day)}" y1="${T}" y2="${H - B}" stroke="#8a5a00" stroke-dasharray="3 3"/><text x="${x(c.edit.day) + 4}" y="${T + 10}" font-size="10" fill="#8a5a00">page edited</text>`;
    const line = (key, col, w) => `<path d="${pts.map((p, d) => `${d ? "L" : "M"}${x(d).toFixed(1)},${y(p[key]).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
    s += line("p", "#c08a2c", 2) + line("av", "#2f5bea", 2);
    days.forEach((d) => { if (d % 7 === 0 || d === c.days - 1) s += `<text x="${x(d)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">day ${d + 1}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#c08a2c;vertical-align:middle"></span> plain z-test p, recomputed daily</span><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> always-valid p (mSPRT)</span><span class="note">shaded: weekends</span></div>`;
  }

  function renderDetail(calls) {
    const c = CAMPAIGNS[sel], rows = DATA[sel], all = [...Array(c.days).keys()];
    const raw = agg(c, rows, {}, all), clean = agg(c, rows, { bots: true, dedupe: true }, all), post = c.edit ? agg(c, rows, { bots: true, dedupe: true }, all.filter((d) => d >= c.edit.day)) : null;
    const s = srm(clean.n, c.split), dec = calls[sel];
    const armRows = c.arms.map((a, i) => { const t = i ? ztest(clean.x[0], clean.n[0], clean.x[i], clean.n[i]) : null; return `<tr><td><b>${a.id}</b> <span class="note">${esc(a.ad)} → ${esc(a.page)}</span></td><td class="mono">${raw.n[i].toLocaleString("en")}</td><td class="mono">${raw.x[i]} (${pct(raw.x[i] / Math.max(raw.n[i], 1))})</td><td class="mono">${clean.n[i].toLocaleString("en")}</td><td class="mono">${clean.x[i]} (${pct(clean.x[i] / Math.max(clean.n[i], 1))})</td><td class="mono">${t ? `${t.d >= 0 ? "+" : ""}${(100 * t.d).toFixed(2)} pts [${(100 * t.lo).toFixed(2)}, ${(100 * t.hi).toFixed(2)}]` : "baseline"}</td>${post ? `<td class="mono">${post.x[i]}/${post.n[i].toLocaleString("en")} (${pct(post.x[i] / Math.max(post.n[i], 1))})</td>` : ""}</tr>`; }).join("");
    const segRows = c.segs.map(([name, share], si) => { const g = agg(c, rows, { bots: true, dedupe: true }, all.filter((d) => !c.edit || d >= c.edit.day)), gs = { n: c.arms.map(() => 0), x: c.arms.map(() => 0) }; rows.forEach((r) => { if (r.s !== si || (c.edit && r.d < c.edit.day)) return; gs.n[r.a] += r.ses - r.bot; gs.x[r.a] += r.uniq - r.botConv; }); return `<tr><td>${esc(name)} <span class="note">${(100 * share).toFixed(0)}% planned</span></td>${c.arms.map((_, i) => `<td class="mono">${pct(gs.x[i] / Math.max(gs.n[i], 1))}</td>`).join("")}<td class="note">${(100 * gs.n.reduce((a, b) => a + b, 0) / g.n.reduce((a, b) => a + b, 0)).toFixed(1)}%</td></tr>`; }).join("");
    document.getElementById("wyb-detail").innerHTML = `<div class="card">
      <div class="row" style="justify-content:space-between"><div><b>${esc(c.id)} · ${esc(c.brand)}</b> · ${esc(c.name)} <span class="note">goal: ${esc(c.goal)} · ${c.days} days</span></div><span class="pill info">${esc(c.trap)}</span></div>
      <div class="small" style="margin:8px 0"><b>Hand label:</b> ${callPill(c.truth.best, c.truth.best)} ${esc(c.truth.why)}</div>
      <div class="small" style="margin-bottom:10px"><b>${esc(curName)}:</b> ${callPill(dec.call, c.truth.best)} ${esc(dec.why)}</div>
      <div class="tablewrap"><table><tr><th>Variation</th><th>Raw visits</th><th>Raw conversions</th><th>Visits without bots</th><th>Converting visitors</th><th>Difference vs A, 95% CI</th>${post ? "<th>After the edit</th>" : ""}</tr>${armRows}</table></div>
      <div class="small note" style="margin:6px 0 12px">Planned sample: ${c.planned.toLocaleString("en")} visitors per variation for a ${(100 * c.mde).toFixed(0)}% lift on a ${pct(baseRate(c))} baseline${c.arms.length > 2 ? " (two comparisons, 2.5% each)" : ""}. Split check on cleaned visits: χ² ${s.x2.toFixed(2)}, p ${s.p < 1e-6 ? "&lt; 0.000001" : s.p.toFixed(4)}.</div>
      <div class="grid2"><div><div class="label">p-value if you check every day (data as in the current method)</div>${pChart(c, rows, cur)}</div>
      <div><div class="label">Conversion rate by audience profile${c.edit ? " (after the edit)" : ""}</div><div class="tablewrap"><table><tr><th>Audience</th>${c.arms.map((a) => `<th>${a.id}</th>`).join("")}<th>Share seen</th></tr>${segRows}</table></div></div></div></div>`;
  }

  function render() {
    const methods = PRESETS.map((p) => ({ name: p.name, o: p.o })).concat(PRESETS.some((p) => JSON.stringify(p.o) === JSON.stringify(cur)) ? [] : [{ name: "Your method", o: cur }]);
    const results = methods.map((m) => { const calls = CAMPAIGNS.map((c, i) => decide(c, DATA[i], m.o)); return { m, calls, sc: score(calls) }; });
    const mine = results.find((r) => r.m.name === curName) || results[results.length - 1];
    document.getElementById("wyb-score").innerHTML = `<table><tr><th>Method</th><th>Right calls</th><th>False winners</th><th>Missed winners</th></tr>${results.map((r) => `<tr${r === mine ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(r.m.name)}</td><td class="mono">${r.sc.right}/${CAMPAIGNS.length}</td><td class="mono">${r.sc.falseWin}</td><td class="mono">${r.sc.missed}</td></tr>`).join("")}</table>`;
    document.getElementById("wyb-table").innerHTML = `<table><tr><th>Campaign</th><th>Trap</th><th>True best</th>${results.map((r) => `<th title="${esc(r.m.name)}">${esc(r.m.name.split(",")[0])}</th>`).join("")}</tr>${CAMPAIGNS.map((c, i) => `<tr data-i="${i}" style="cursor:pointer${i === sel ? ";background:var(--accent-soft)" : ""}"><td><b>${esc(c.id)}</b> <span class="note">${esc(c.brand)}</span></td><td class="small">${esc(c.trap)}</td><td>${callPill(c.truth.best, c.truth.best)}</td>${results.map((r) => `<td>${callPill(r.calls[i].call, c.truth.best)}</td>`).join("")}</tr>`).join("")}</table>`;
    document.querySelectorAll("#wyb-table tr[data-i]").forEach((tr) => (tr.onclick = () => { sel = +tr.getAttribute("data-i"); render(); }));
    document.getElementById("wyb-tabs").innerHTML = methods.map((m) => `<button class="${m.name === curName ? "on" : ""}" data-m="${esc(m.name)}">${esc(m.name)}</button>`).join("");
    document.querySelectorAll("#wyb-tabs button").forEach((b) => (b.onclick = () => { const p = PRESETS.find((x) => x.name === b.getAttribute("data-m")); if (p) { cur = Object.assign({}, p.o); curName = p.name; syncControls(); render(); } }));
    renderDetail(mine.calls);
  }
  function syncControls() {
    document.getElementById("wyb-rule").value = cur.rule;
    OPTS.forEach(([k]) => (document.getElementById("wyb-o-" + k).checked = !!cur[k]));
  }
  function readControls() {
    const o = { rule: document.getElementById("wyb-rule").value }; OPTS.forEach(([k]) => { if (document.getElementById("wyb-o-" + k).checked) o[k] = true; });
    cur = o; const p = PRESETS.find((x) => JSON.stringify(x.o) === JSON.stringify(o)); curName = p ? p.name : "Your method"; render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("wyb-rule").innerHTML = RULES.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
    document.getElementById("wyb-opts").innerHTML = OPTS.map(([k, l]) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" id="wyb-o-${k}"> ${l}</label>`).join("");
    document.getElementById("wyb-rule").onchange = readControls; OPTS.forEach(([k]) => (document.getElementById("wyb-o-" + k).onchange = readControls));
    document.getElementById("wyb-sim-go").onclick = () => { const s = simulateAA(1000, 31337); document.getElementById("wyb-sim").innerHTML = `<div class="grid3"><div><div class="label">Plain z-test, checked daily</div><div class="stat">${pct(s.peek / s.n, 1)}</div><div class="note">${s.peek} of ${s.n} A/A tests show a “winner” at some point</div></div><div><div class="label">One z-test on day 28</div><div class="stat">${pct(s.fixed / s.n, 1)}</div><div class="note">${s.fixed} of ${s.n}, close to the 5% it promises</div></div><div><div class="label">mSPRT, checked daily</div><div class="stat">${pct(s.ms / s.n, 1)}</div><div class="note">${s.ms} of ${s.n}; stays under 5% however often you look</div></div></div>`; };
    syncControls(); render();
  });
})();
