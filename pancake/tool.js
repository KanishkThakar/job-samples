/* Account scoring backtest (demo). Synthetic CRM, product, billing and market-signal histories for 400 B2B accounts
   over 18 months. A replay harness rebuilds each month's view from data available at the time, trains each targeting
   version only on outcomes already known, and scores how well it ranked the accounts that went on to convert, expand
   or churn, next to two simple baselines and next to a naive notebook backtest. A feature audit flags fields that are
   filled in after the outcome and signals carried by one parent company. All accounts and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const poisson = (r, l) => { let k = 0, p = Math.exp(-l), s = p; const u = r(); while (u > s && k < 30) { k++; p *= l / k; s += p; } return k; };

  const N = 400, T = 18, H = 3;                 // accounts, months of history, outcome window in months
  const EVAL = [7, 8, 9, 10, 11, 12, 13, 14, 15]; // cutoffs scored; each looks at outcomes in the next 3 months
  const ROWS_FROM = 3;                           // first month used as a training row
  const mon = (m) => `M${String(m).padStart(2, "0")}`;
  const GROUP = "Quillmarsh Holdings";

  // ---------- Synthetic accounts ----------
  function makeName(r, used) {
    const A = ["Vel", "Bram", "Tiv", "Zan", "Ost", "Pell", "Fen", "Dro", "Lix", "Mor", "Quen", "Sar", "Brin", "Cael", "Dun", "Hask", "Jorv", "Nim", "Rook", "Tal", "Wex", "Yor", "Grel", "Plim"];
    const B = ["ora", "ex", "ant", "ivo", "umi", "eth", "ara", "obi", "elt", "iska", "una", "orin", "ast", "ique"];
    const C = ["", " Labs", " Systems", " Cloud", " Works", " Data", " Freightways", " Health", " Pay"];
    for (;;) { const n = A[Math.floor(r() * A.length)] + B[Math.floor(r() * B.length)] + C[Math.floor(r() * C.length)]; if (!used.has(n)) { used.add(n); return n; } }
  }
  const zeros = () => Array(T + 1).fill(0);
  function buildAccounts() {
    const r = rng(9031); const used = new Set(); const accts = [];
    const INDS = ["SaaS", "SaaS", "SaaS", "Fintech", "Logistics", "Health", "Retail"];
    for (let i = 0; i < N; i++) {
      const grp = i >= N - 12;                    // 12 subsidiaries of one made-up parent company
      const ind = grp ? "Retail" : INDS[Math.floor(r() * INDS.length)];
      const hc = grp ? 1200 + Math.floor(r() * 1800) : Math.round(Math.exp(Math.log(15) + r() * Math.log(5000 / 15)));
      const a = { id: `A${9000 + i}`, name: grp ? `${GROUP} · ${["North", "South", "East", "West", "Harbour", "Inland", "Coastal", "Metro", "Upland", "River", "Central", "Lakes"][i - (N - 12)]}` : makeName(r, used),
        ind, hc, icp: ind === "SaaS" && hc >= 50 && hc <= 1000 ? 1 : 0, group: grp ? GROUP : null,
        ev: {}, au: zeros(), status: Array(T + 1).fill("prospect"), fields: [], wins: [], expands: [], churn: null };
      for (const k of ["vp", "hiring", "funding", "office", "pricing", "likes", "webinar", "newteam", "paid", "skipped", "champion", "apistop"]) a.ev[k] = zeros();
      const setF = (key, m, value) => a.fields.push({ key, m, value });
      let state = r() < 0.4 ? "customer" : "prospect", opp = null, kick = 0, decline = -9, champ = -9, lastExp = -9, tier = 0;
      if (state === "customer") { tier = 1 + (r() < 0.35 ? 1 : 0); setF("deal_amount", 0, 1); setF("onboarding", 0, 1); setF("close_reason", 0, "Won"); setF("plan_tier", 0, tier); a.au[0] = Math.max(3, a.hc * 0.03 * (0.5 + r())); }
      a.status[0] = state;
      const recent = (k, m, w) => { for (let j = Math.max(1, m - w + 1); j <= m; j++) if (a.ev[k][j]) return 1; return 0; };
      for (let m = 1; m <= T; m++) {
        if (state !== "churned") { // market signals happen to every live account
          if (r() < 0.02) a.ev.vp[m] = 1; if (r() < 0.05) a.ev.hiring[m] = 2 + Math.floor(r() * 5); if (r() < 0.02) a.ev.funding[m] = 1;
          if (grp ? m === 9 : r() < 0.012) a.ev.office[m] = 1;
        }
        if (state === "prospect") {
          if (!opp) {
            const h = (a.icp ? 0.03 : 0.012) + 0.1 * recent("vp", m, 3) + 0.06 * (recent("hiring", m, 3)) + 0.08 * recent("funding", m, 3) + 0.01 * recent("office", m, 3);
            if (grp ? m === 9 : r() < h) { const won = grp || r() < (a.icp ? 0.6 : 0.4) + 0.2 * recent("vp", m, 3); opp = { close: grp ? 10 + (i % 2) : m + 1 + Math.floor(r() * 3), won }; }
          }
          if (!kick && r() < 0.03) kick = 2; // tire kickers: pricing visits with no deal behind them
          a.ev.pricing[m] = poisson(r, 0.15 + (opp ? 1.6 : 0) + (kick ? 1.2 : 0)); a.ev.likes[m] = poisson(r, 0.2 + (opp ? 0.6 : 0)); if (r() < 0.03 + (opp ? 0.15 : 0)) a.ev.webinar[m] = 1;
          if (kick) kick--;
          if (opp && opp.close === m) {
            if (opp.won) { state = "customer"; tier = 1; a.wins.push(m); setF("deal_amount", m, 1); setF("onboarding", m, 1); setF("close_reason", m, "Won"); setF("plan_tier", m, 1); a.au[m] = Math.max(3, a.hc * 0.03 * (0.5 + r())); }
            else setF("close_reason", m, "Lost");
            opp = null;
          }
        } else if (state === "customer") {
          // Outcomes this month depend on signals from earlier months (the lead time a target list can use).
          const ex = 0.005 + 0.22 * recent("newteam", m - 1, 2) + 0.12 * recent("paid", m - 1, 2) + 0.06 * recent("funding", m - 1, 3);
          const ch = 0.003 + (decline > 0 && m - decline <= 3 ? 0.22 : 0) + (champ > 0 && m - champ <= 3 ? 0.15 : 0);
          if (!a.au[m]) a.au[m] = a.au[m - 1] * Math.exp(0.01 + 0.08 * gauss(r));
          if (m - lastExp >= 3 && r() < ex) { tier++; lastExp = m; a.expands.push(m); setF("plan_tier", m, tier); a.au[m] *= 1.2; }
          if (r() < ch) { state = "churned"; a.churn = m; setF("cancel_reason", m, 1); }
          else {
            if (r() < 0.04) { a.ev.newteam[m] = 1; a.au[m] *= 1.3; }
            if (r() < 0.05) a.ev.paid[m] = 1;
            if (!(decline > 0 && m - decline <= 3) && r() < 0.025) { decline = m; a.au[m] *= 0.45; if (r() < 0.5) a.ev.apistop[m] = 1; } // logins down by half
            if (decline > 0 && m - decline <= 2) a.ev.skipped[m] = poisson(r, 1.2);
            if (r() < 0.012) { a.ev.champion[m] = 1; champ = m; }
            if (champ > 0 && m - champ <= 2) a.ev.skipped[m] += poisson(r, 0.5);
          }
        }
        a.status[m] = state;
      }
      accts.push(a);
    }
    return accts;
  }

  // ---------- Features: everything a row can see is computed "as of" a month ----------
  // Event streams carry timestamps, so they are always cut at the row's month. CRM and billing fields are stored as
  // current values only; fieldAsOf(a, key, A) reads them as they stood at month A. A naive pipeline reads them as of
  // "today" (month 18), which is where the leaks come from.
  function fieldAsOf(a, key, A) { let v = 0; for (const f of a.fields) if (f.key === key && f.m <= A) v = f.value; return v; }
  const sum = (arr, from, to) => { let s = 0; for (let j = Math.max(1, from); j <= to; j++) s += arr[j]; return s; };
  const FEATURES = [
    { key: "icp", src: "CRM", label: "In ICP (SaaS, 50 to 1,000 people)", f: (a) => a.icp },
    { key: "size", src: "Market", label: "Headcount (log)", f: (a) => Math.log10(a.hc) },
    { key: "vp90", src: "Market", label: "New VP of Sales, last 90 days", f: (a, c) => sum(a.ev.vp, c - 2, c) > 0 ? 1 : 0 },
    { key: "hiring90", src: "Market", label: "Hiring reps, last 90 days", f: (a, c) => sum(a.ev.hiring, c - 2, c) > 0 ? 1 : 0 },
    { key: "funding90", src: "Market", label: "Raised a round, last 90 days", f: (a, c) => sum(a.ev.funding, c - 2, c) > 0 ? 1 : 0 },
    { key: "office90", src: "Market", label: "New office, last 90 days", f: (a, c) => sum(a.ev.office, c - 2, c) > 0 ? 1 : 0 },
    { key: "pricing30", src: "Web", label: "Visits to your pricing page, last 30 days", f: (a, c) => a.ev.pricing[c] },
    { key: "likes30", src: "Social", label: "Liked your post, last 30 days", f: (a, c) => a.ev.likes[c] },
    { key: "webinar90", src: "Events", label: "Came to your webinar, last 90 days", f: (a, c) => sum(a.ev.webinar, c - 2, c) > 0 ? 1 : 0 },
    { key: "newteam60", src: "Product", label: "New team joined, last 60 days", f: (a, c) => sum(a.ev.newteam, c - 1, c) > 0 ? 1 : 0 },
    { key: "paid60", src: "Product", label: "Tried a paid feature, last 60 days", f: (a, c) => sum(a.ev.paid, c - 1, c) > 0 ? 1 : 0 },
    { key: "usage2m", src: "Product", label: "Active users vs 2 months ago (log ratio)", f: (a, c) => (a.au[c] && a.au[Math.max(0, c - 2)] ? Math.log(a.au[c] / a.au[Math.max(0, c - 2)]) : 0) },
    { key: "skipped60", src: "CRM", label: "Skipped calls, last 60 days", f: (a, c) => sum(a.ev.skipped, c - 1, c) },
    { key: "champion90", src: "Market", label: "Champion changed role, last 90 days", f: (a, c) => sum(a.ev.champion, c - 2, c) > 0 ? 1 : 0 },
    { key: "apistop90", src: "Product", label: "Stopped using the API, last 90 days", f: (a, c) => sum(a.ev.apistop, c - 2, c) > 0 ? 1 : 0 },
    { key: "deal_amount", src: "CRM", field: true, label: "Deal amount filled in", f: (a, c, A) => fieldAsOf(a, "deal_amount", A) },
    { key: "onboarding", src: "CRM", field: true, label: "Onboarding owner set", f: (a, c, A) => fieldAsOf(a, "onboarding", A) },
    { key: "lost_before", src: "CRM", field: true, label: "Close reason is Lost", f: (a, c, A) => (fieldAsOf(a, "close_reason", A) === "Lost" ? 1 : 0) },
    { key: "plan_tier", src: "Billing", field: true, label: "Plan tier", f: (a, c, A) => fieldAsOf(a, "plan_tier", A) },
    { key: "cancel_reason", src: "CRM", field: true, label: "Cancellation reason filled in", f: (a, c, A) => fieldAsOf(a, "cancel_reason", A) },
  ];
  const FKEYS = FEATURES.map((f) => f.key);

  const TARGETS = {
    converted: { label: "Converted", verb: "won a deal", who: "prospect", hit: (a, c) => a.wins.some((w) => w > c && w <= c + H), signals: ["pricing30", "likes30", "webinar90", "vp90", "hiring90", "funding90"] },
    expanded: { label: "Expanded", verb: "moved to a bigger plan", who: "customer", hit: (a, c) => a.expands.some((w) => w > c && w <= c + H), signals: ["newteam60", "paid60", "usage2m", "funding90"] },
    churned: { label: "Churned", verb: "churned", who: "customer", hit: (a, c) => a.churn !== null && a.churn > c && a.churn <= c + H, signals: ["skipped60", "champion90", "apistop90", "usage2m:-"] },
  };
  // A row: one eligible account at one month, with features as of `asOfFields` for CRM/billing fields.
  function row(a, c, asOfFields, tgt) { return { a, c, y: tgt.hit(a, c) ? 1 : 0, x: FEATURES.map((F) => F.f(a, c, F.field ? asOfFields : c)) }; }
  function rowsFor(accts, tgt, months, fieldsAt) { const out = []; for (const c of months) for (const a of accts) if (a.status[c] === tgt.who) out.push(row(a, c, fieldsAt(c), tgt)); return out; }

  // ---------- Metrics ----------
  function auc(scores, ys) {
    const idx = scores.map((s, i) => i).sort((i, j) => scores[i] - scores[j]); let rank = 0, pos = 0, sumR = 0;
    for (let i = 0; i < idx.length;) { let j = i; while (j < idx.length && scores[idx[j]] === scores[idx[i]]) j++; const avg = (i + j + 1) / 2; for (let k = i; k < j; k++) if (ys[idx[k]]) { sumR += avg; pos++; } i = j; }
    const neg = ys.length - pos; return pos && neg ? (sumR - pos * (pos + 1) / 2) / (pos * neg) : null;
  }
  // Top 10% of eligible accounts that month, ties broken by account id so the list is reproducible.
  function topHits(rows, scores) { const k = Math.max(5, Math.round(rows.length * 0.1)); const ord = rows.map((r, i) => i).sort((i, j) => scores[j] - scores[i] || (rows[i].a.id < rows[j].a.id ? -1 : 1)); let h = 0; for (let i = 0; i < k; i++) h += rows[ord[i]].y; return { k, h, ord }; }

  // ---------- Logistic regression (gradient descent, standardised features, small L2) ----------
  function train(rows, use) {
    const cols = FKEYS.map((k, j) => j).filter((j) => use[j]); const n = rows.length;
    const mu = cols.map((j) => rows.reduce((s, r) => s + r.x[j], 0) / n), sd = cols.map((j, q) => Math.sqrt(rows.reduce((s, r) => s + (r.x[j] - mu[q]) ** 2, 0) / n) || 1);
    const Z = rows.map((r) => cols.map((j, q) => (r.x[j] - mu[q]) / sd[q])); const w = Array(cols.length).fill(0); let b = 0;
    const base = rows.reduce((s, r) => s + r.y, 0) / n; b = Math.log((base + 1e-3) / (1 - base + 1e-3));
    for (let it = 0; it < 250; it++) {
      const g = Array(cols.length).fill(0); let gb = 0;
      for (let i = 0; i < n; i++) { let z = b; for (let q = 0; q < cols.length; q++) z += w[q] * Z[i][q]; const e = 1 / (1 + Math.exp(-z)) - rows[i].y; gb += e; for (let q = 0; q < cols.length; q++) g[q] += e * Z[i][q]; }
      b -= 0.8 * gb / n; for (let q = 0; q < cols.length; q++) w[q] -= 0.8 * (g[q] / n + 0.01 * w[q]);
    }
    return { cols, mu, sd, w, b, score: (x) => { let z = b; cols.forEach((j, q) => (z += w[q] * (x[j] - mu[q]) / sd[q])); return z; },
      why: (x) => cols.map((j, q) => ({ j, v: w[q] * (x[j] - mu[q]) / sd[q] })).filter((t) => t.v > 0.05).sort((p, q) => q.v - p.v).slice(0, 3).map((t) => t.j) };
  }

  // ---------- Feature audit ----------
  // Leak check: compare each feature's single-feature AUC when CRM/billing fields are read as of the row's month and
  // as of today, and count positive rows whose value was filled in or changed after the cutoff.
  // Concentration check: of the positive rows where a 0/1 signal is on, how many come from one parent company.
  function audit(accts, tgt) {
    const honest = rowsFor(accts, tgt, EVAL, (c) => c), naive = rowsFor(accts, tgt, EVAL, () => T); const ys = honest.map((r) => r.y);
    return FEATURES.map((F, j) => {
      const aH = auc(honest.map((r) => r.x[j]), ys), aN = auc(naive.map((r) => r.x[j]), ys);
      const pos = honest.map((r, i) => i).filter((i) => ys[i]); const changed = pos.filter((i) => honest[i].x[j] !== naive[i].x[j]).length;
      const on = pos.filter((i) => honest[i].x[j] > 0); const grp = {}; for (const i of on) { const g = honest[i].a.group || honest[i].a.name; grp[g] = (grp[g] || 0) + 1; }
      const top = Object.entries(grp).sort((p, q) => q[1] - p[1])[0] || [null, 0];
      const binary = honest.every((r) => r.x[j] === 0 || r.x[j] === 1);
      const leak = changed / Math.max(1, pos.length) >= 0.2 && Math.abs((aN ?? 0.5) - (aH ?? 0.5)) > 0.05;
      const conc = binary && on.length >= 8 && top[1] / on.length >= 0.5;
      return { key: F.key, label: F.label, src: F.src, aucAsOf: aH, aucToday: aN, changed, pos: pos.length, on: on.length, topName: top[0], topN: top[1], leak, conc };
    });
  }

  // ---------- Harnesses ----------
  // Replay: at each cutoff c, rows from months up to c-3 (their 3-month outcome is already known) train the model.
  //   "v1" builds those training rows the way a pipeline on live tables would at month c: events cut at each row's
  //   month, but CRM and billing fields as they stand at c. "v2" rebuilds every field as of each row's month and drops
  //   features the audit flags. Scoring rows at c are as of c for every version (that is all anyone has at c).
  // Naive notebook backtest: every field read as of today, a random half of all account-months used for training,
  //   and the score reported on every month from M07 to M15, so about half the scored rows were also training rows.
  function runTarget(accts, tgtKey, extra) {
    const tgt = TARGETS[tgtKey]; const aud = audit(accts, tgt);
    const safe = FKEYS.map((k, j) => !aud[j].leak && !aud[j].conc), all = FKEYS.map(() => true);
    const sig = (x) => tgt.signals.reduce((s, k) => { const [kk, neg] = k.split(":"); const j = FKEYS.indexOf(kk); return s + (neg ? -x[j] : x[j]); }, 0);
    const versions = {
      "Baseline: ICP fit": { fixed: (x) => x[0] * 10 + x[1] * 0.001 },
      "Baseline: most signals, last 30 to 90 days": { fixed: sig },
      "v1 learned from all fields": { use: all, mode: "live" },
      "v2 time-safe, audited fields": { use: safe, mode: "asof" },
    };
    if (extra) versions["Your rule"] = { fixed: extra };
    const res = {};
    for (const [name, V] of Object.entries(versions)) res[name] = { replay: [], naive: [], lists: {} };
    // Replay
    for (const c of EVAL) {
      const scoreRows = rowsFor(accts, tgt, [c], () => c); const ys = scoreRows.map((r) => r.y); const base = ys.reduce((s, y) => s + y, 0) / ys.length;
      const trMonths = []; for (let m = ROWS_FROM; m <= c - H; m++) trMonths.push(m);
      for (const [name, V] of Object.entries(versions)) {
        let model = null, sc;
        if (V.fixed) sc = scoreRows.map((r) => V.fixed(r.x));
        else { model = train(rowsFor(accts, tgt, trMonths, V.mode === "live" ? () => c : (m) => m), V.use); sc = scoreRows.map((r) => model.score(r.x)); }
        const t = topHits(scoreRows, sc);
        res[name].replay.push({ c, auc: auc(sc, ys), hit: t.h / t.k, base, k: t.k, pos: ys.reduce((s, y) => s + y, 0), n: ys.length });
        res[name].lists[c] = t.ord.slice(0, 10).map((i) => ({ r: scoreRows[i], why: model ? model.why(scoreRows[i].x) : null }));
      }
    }
    // Naive notebook backtest
    const pool = rowsFor(accts, tgt, Array.from({ length: EVAL[EVAL.length - 1] - ROWS_FROM + 1 }, (_, i) => ROWS_FROM + i), () => T);
    const rs = rng(77); const split = pool.map(() => rs() < 0.5); const trainRows = pool.filter((_, i) => split[i]), test = pool.filter((r) => EVAL.includes(r.c));
    for (const [name, V] of Object.entries(versions)) {
      const model = V.fixed ? null : train(trainRows, V.use);
      for (const c of EVAL) {
        const rows = test.filter((r) => r.c === c); const sc = rows.map((r) => (V.fixed ? V.fixed(r.x) : model.score(r.x))); const ys = rows.map((r) => r.y); const t = topHits(rows, sc);
        res[name].naive.push({ c, auc: auc(sc, ys), hit: t.h / t.k });
      }
    }
    const mean = (arr, k) => { const v = arr.map((o) => o[k]).filter((x) => x !== null); return v.reduce((s, x) => s + x, 0) / v.length; };
    for (const name of Object.keys(res)) { const R = res[name]; R.sum = { nAuc: mean(R.naive, "auc"), nHit: mean(R.naive, "hit"), rAuc: mean(R.replay, "auc"), rHit: mean(R.replay, "hit"), base: mean(R.replay, "base") }; }
    return { tgt, aud, res };
  }

  // ---------- "Your rule": a linear formula over feature keys, e.g. 2*pricing30 + 3*vp90 - lost_before ----------
  function parseRule(text) {
    const terms = text.replace(/\s+/g, "").replace(/-/g, "+-").split("+").filter(Boolean);
    if (!terms.length) throw new Error("Write at least one term, for example 2*pricing30 + vp90.");
    const parts = terms.map((t) => { const m = t.match(/^(-?\d*\.?\d*)\*?([a-z_0-9]+)$/); if (!m) throw new Error(`Cannot read "${t}".`); const j = FKEYS.indexOf(m[2]); if (j < 0) throw new Error(`Unknown feature "${m[2]}". Use one of: ${FKEYS.join(", ")}.`); const c = m[1] === "" || m[1] === "-" ? (m[1] === "-" ? -1 : 1) : +m[1]; if (!isFinite(c)) throw new Error(`Bad weight in "${t}".`); return [c, j]; });
    return (x) => parts.reduce((s, [c, j]) => s + c * x[j], 0);
  }

  // ---------- Rendering ----------
  const ACCTS = buildAccounts();
  const cache = {}; let ruleFn = null, ruleText = "";
  const $ = (id) => document.getElementById(id);
  const f2 = (v) => (v === null || isNaN(v) ? "n/a" : v.toFixed(2)), p0 = (v) => (100 * v).toFixed(0) + "%";
  const COLORS = ["#8b93a7", "#c08a2c", "#b3261e", "#2f5bea", "#5a9b78"];
  function get(t) { const key = t + "|" + ruleText; if (!cache[key]) cache[key] = runTarget(ACCTS, t, ruleFn); return cache[key]; }

  function chart(R) {
    const names = Object.keys(R.res), W = 640, Ht = 240, L = 40, B = 30, Tp = 10, Rr = 12;
    const vals = names.flatMap((n) => R.res[n].replay.map((o) => o.hit)).concat(R.res[names[0]].replay.map((o) => o.base)); const hi = Math.min(1, Math.max(...vals) * 1.1 + 0.02);
    const x = (i) => L + (i / (EVAL.length - 1)) * (W - L - Rr), y = (v) => Tp + (1 - v / hi) * (Ht - Tp - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Top 10% hit rate by month in the replay">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${(100 * v).toFixed(0)}%</text>`; }
    EVAL.forEach((c, i) => (s += `<text x="${x(i)}" y="${Ht - 10}" font-size="11" text-anchor="middle" fill="#5d6170">${mon(c)}</text>`));
    const line = (arr, col, wd, dash) => `<path d="${arr.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="${wd}"${dash ? ' stroke-dasharray="5 4"' : ""}/>`;
    s += line(R.res[names[0]].replay.map((o) => o.base), "#17181c", 1.5, true);
    names.forEach((n, i) => (s += line(R.res[n].replay.map((o) => o.hit), COLORS[i % COLORS.length], n.startsWith("v2") ? 3 : 1.8)));
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;border-top:2px dashed #17181c;vertical-align:middle"></span> base rate</span>${names.map((n, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i % COLORS.length]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }

  function why(R, x, j) {
    const v = x[j], k = FKEYS[j];
    const named = { pricing30: `On your pricing page ×${v}`, likes30: `Liked your post ×${v}`, skipped60: `Skipped ${v} call${v === 1 ? "" : "s"}`, usage2m: `Usage ${v >= 0 ? "up" : "down"} ${Math.abs(100 * (Math.exp(v) - 1)).toFixed(0)}% in 2 months`, plan_tier: `Plan tier ${v}`, size: `${Math.round(10 ** v).toLocaleString("en-US")} people` };
    return named[k] || FEATURES[j].label.replace(/, last \d+ days/, "");
  }

  function render() {
    const t = $("pk-target").value; const R = get(t); const names = Object.keys(R.res);
    const rows = names.map((n) => { const s = R.res[n].sum; const over = s.nHit - s.rHit; return `<tr${n.startsWith("v2") ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(n)}</td><td class="mono">${f2(s.nAuc)}</td><td class="mono">${p0(s.nHit)}</td><td class="mono"><b>${f2(s.rAuc)}</b></td><td class="mono"><b>${p0(s.rHit)}</b></td><td class="mono">${(s.rHit / s.base).toFixed(1)}×</td><td>${Math.abs(over) < 0.03 ? '<span class="pill good">holds up</span>' : over > 0 ? `<span class="pill bad">overstated by ${(100 * over).toFixed(0)} pts</span>` : `<span class="pill info">${(100 * -over).toFixed(0)} pts better in replay</span>`}</td></tr>`; }).join("");
    const r0 = R.res[names[0]].replay; const avgN = r0.reduce((s, o) => s + o.n, 0) / r0.length, avgP = r0.reduce((s, o) => s + o.pos, 0) / r0.length;
    $("pk-summary").innerHTML = `<div class="label">${esc(R.tgt.label)}: eligible ${R.tgt.who}s each month ${avgN.toFixed(0)} on average, of whom ${avgP.toFixed(1)} ${esc(R.tgt.verb)} within the next 3 months (base rate ${p0(R.res[names[0]].sum.base)}). Averages over the ${EVAL.length} monthly cutoffs ${mon(EVAL[0])} to ${mon(EVAL[EVAL.length - 1])}.</div>
      <div class="tablewrap"><table><tr><th>Targeting version</th><th>Naive AUC</th><th>Naive top 10% hit rate</th><th>Replay AUC</th><th>Replay top 10% hit rate</th><th>Replay lift</th><th>Naive vs replay</th></tr>${rows}</table></div>`;
    $("pk-chart").innerHTML = `<div class="label">Replay: share of each month's top 10% that ${esc(R.tgt.verb)} within 3 months</div>${chart(R)}`;
    $("pk-audit").innerHTML = `<div class="tablewrap"><table><tr><th>Feature</th><th>Source</th><th>AUC as of the month</th><th>AUC read today</th><th>Positive rows changed after the cutoff</th><th>Flag</th></tr>${R.aud.map((a) => `<tr><td>${esc(a.label)} <span class="mono small note">${a.key}</span></td><td>${a.src}</td><td class="mono">${f2(a.aucAsOf)}</td><td class="mono">${f2(a.aucToday)}</td><td class="mono">${a.changed}/${a.pos}</td><td>${a.leak ? '<span class="pill bad">leaks the outcome</span> ' : ""}${a.conc ? `<span class="pill warn">${a.topN} of ${a.on} from ${esc(a.topName)}</span>` : ""}${!a.leak && !a.conc ? '<span class="pill good">ok</span>' : ""}</td></tr>`).join("")}</table></div>`;
    const lsel = $("pk-list-ver"); const keep = lsel.value; lsel.innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join(""); lsel.value = names.includes(keep) ? keep : names.find((n) => n.startsWith("v2"));
    const c = +$("pk-month").value; const list = R.res[lsel.value].lists[c]; const hits = list.filter((o) => o.r.y).length;
    $("pk-list").innerHTML = `<div class="label">Call list as of ${mon(c)} · ${esc(lsel.value)} · ${hits} of 10 ${esc(R.tgt.verb)} by ${mon(c + H)}</div>` + list.map((o, i) => {
      const a = o.r.a; const when = t === "converted" ? a.wins.find((w) => w > c && w <= c + H) : t === "expanded" ? a.expands.find((w) => w > c && w <= c + H) : a.churn;
      const reasons = o.why ? o.why.map((j) => why(R, o.r.x, j)) : [];
      return `<div class="case ${o.r.y ? "pass" : ""}"><span class="mono small">${i + 1}.</span> <b>${esc(a.name)}</b> <span class="small note">${esc(a.ind)} · ${a.hc.toLocaleString("en-US")} people</span> ${o.r.y ? `<span class="pill good">${esc(R.tgt.verb)} in ${mon(when)}</span>` : '<span class="pill">no</span>'}${reasons.length ? `<div class="meta">Why: ${reasons.map(esc).join(" · ")}</div>` : ""}</div>`;
    }).join("");
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("pk-month").innerHTML = EVAL.map((c) => `<option value="${c}">${mon(c)}</option>`).join(""); $("pk-month").value = "8";
    ["pk-target", "pk-month", "pk-list-ver"].forEach((id) => { $(id).onchange = render; $(id).oninput = render; });
    $("pk-rule-go").onclick = () => { try { const txt = $("pk-rule").value.trim(); ruleFn = txt ? parseRule(txt) : null; ruleText = txt; $("pk-rule-err").textContent = txt ? "Scored as “Your rule” in both harnesses." : ""; render(); } catch (e) { $("pk-rule-err").textContent = e.message; } };
    $("pk-keys").textContent = FKEYS.join(", ");
    render();
  });
})();
