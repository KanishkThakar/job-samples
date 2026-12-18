/* Earnings story fact check (demo). Six invented companies, each with a hand-built fact sheet for one quarter (revenue,
   EPS on both bases, segments, guidance, consensus, share move, each with its source line), and generated stories from two
   synthetic story-writer versions with errors planted on purpose. A checker reads each story, matches every number to the
   fact sheet, and flags wrong periods, wrong direction words, GAAP versus adjusted mix-ups and numbers with no source.
   Every company, ticker and figure is made up. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const QW = ["first", "second", "third", "fourth"];

  // Fact sheets (synthetic). $ million unless per share; move = share price change in the session after the release, %.
  const CO = [
    { id: "BRVL", name: "Brevalo Systems", sector: "cloud software", q: 3, y: 2026, seg: ["Subscription", "Services"], segV: [301.2, 111.4], rev: 412.6, revPQ: 398.2, revPY: 367.1, cons: 405.0, adj: 0.48, gaap: 0.31, adjPY: 0.39, consEps: 0.41, nq: [425, 435], nqCons: 438, fy: [1610, 1630], fyOld: [1580, 1620], move: -4.2 },
    { id: "QNMK", name: "Quenmark Foods", sector: "packaged foods", q: 3, y: 2026, seg: ["Snacks", "Beverages"], segV: [781.0, 503.3], rev: 1284.3, revPQ: 1262.0, revPY: 1311.8, cons: 1301.0, adj: 0.72, gaap: 0.58, adjPY: 0.8, consEps: 0.75, nq: [1300, 1340], nqCons: 1310, fy: [5060, 5140], fyOld: [5180, 5260], move: -7.9 },
    { id: "TRWD", name: "Tarrowind Industrial", sector: "industrial equipment", q: 3, y: 2026, seg: ["Equipment", "Aftermarket"], segV: [448.9, 206.5], rev: 655.4, revPQ: 621.7, revPY: 598.0, cons: 640.2, adj: 1.36, gaap: 1.09, adjPY: 1.18, consEps: 1.22, nq: [680, 700], nqCons: 672, fy: [2560, 2620], fyOld: [2500, 2580], move: 8.3 },
    { id: "OLVX", name: "Olvexa Medical", sector: "medical devices", q: 3, y: 2026, seg: ["Devices", "Diagnostics"], segV: [171.6, 67.3], rev: 238.9, revPQ: 231.0, revPY: 219.4, cons: 241.5, adj: 0.17, gaap: 0.04, adjPY: 0.12, consEps: 0.15, nq: [248, 256], nqCons: 255, fy: [960, 990], fyOld: [950, 980], move: 3.1 },
    { id: "PLMH", name: "Pelluma Home", sector: "home furnishings retail", q: 2, y: 2026, seg: ["Furniture", "Decor"], segV: [344.1, 168.6], rev: 512.7, revPQ: 488.4, revPY: 541.2, cons: 530.0, adj: 0.21, gaap: 0.12, adjPY: 0.33, consEps: 0.27, nq: [600, 620], nqCons: 641, fy: [2040, 2100], fyOld: [2150, 2230], move: -11.6 },
    { id: "STVN", name: "Strivane Semiconductor", sector: "semiconductors", q: 3, y: 2026, seg: ["Data Center", "Automotive"], segV: [590.2, 256.6], rev: 846.8, revPQ: 790.5, revPY: 702.3, cons: 812.0, adj: 0.93, gaap: 0.66, adjPY: 0.71, consEps: 0.85, nq: [890, 930], nqCons: 880, fy: [3300, 3400], fyOld: [3150, 3250], move: 6.7 },
  ];
  const mid = (r) => (r[0] + r[1]) / 2;
  const per = (c) => `Q${c.q} ${c.y}`;
  function facts(c) {
    const P = per(c), PQ = c.q > 1 ? `Q${c.q - 1} ${c.y}` : `Q4 ${c.y - 1}`, PY = `Q${c.q} ${c.y - 1}`, NQ = c.q < 4 ? `Q${c.q + 1} ${c.y}` : `Q1 ${c.y + 1}`, FY = `FY${c.y}`;
    const F = []; const add = (metric, kind, period, value, unit, src, basis) => F.push({ metric, kind, period, value, unit, src, basis: basis || null });
    add("revenue", "actual", P, c.rev, "M", "Release, income statement");
    add("revenue", "actual", PQ, c.revPQ, "M", "Prior-quarter release");
    add("revenue", "actual", PY, c.revPY, "M", "Release, prior-year column");
    add("revenue", "consensus", P, c.cons, "M", "Consensus snapshot before the release");
    add("eps", "actual", P, c.adj, "$", "Release, non-GAAP reconciliation", "adjusted");
    add("eps", "actual", P, c.gaap, "$", "Release, income statement", "GAAP");
    add("eps", "actual", PY, c.adjPY, "$", "Prior-year release, non-GAAP reconciliation", "adjusted");
    add("eps", "consensus", P, c.consEps, "$", "Consensus snapshot (adjusted basis)", "adjusted");
    c.seg.forEach((s, i) => add("seg:" + s, "actual", P, c.segV[i], "M", "Release, segment table"));
    [["low end", c.nq[0]], ["high end", c.nq[1]], ["midpoint", mid(c.nq)]].forEach(([w, v]) => add("guideNQ", "actual", NQ, v, "M", `Release, outlook (${w})`));
    add("guideNQ", "consensus", NQ, c.nqCons, "M", "Consensus snapshot for next quarter");
    [["low end", c.fy[0]], ["high end", c.fy[1]], ["midpoint", mid(c.fy)]].forEach(([w, v]) => add("guideFY", "actual", FY, v, "M", `Release, full-year outlook (${w})`));
    [["low end", c.fyOld[0]], ["high end", c.fyOld[1]], ["midpoint", mid(c.fyOld)]].forEach(([w, v]) => add("guideFY", "prior", FY, v, "M", `Previous release, full-year outlook (${w})`));
    add("pct:yoy", "actual", `${P} vs ${PY}`, Math.abs(100 * (c.rev / c.revPY - 1)), "%", "Computed: revenue vs same quarter last year");
    add("pct:qoq", "actual", `${P} vs ${PQ}`, Math.abs(100 * (c.rev / c.revPQ - 1)), "%", "Computed: revenue vs previous quarter");
    add("pct:move", "actual", "session after release", Math.abs(c.move), "%", "Price feed, close vs prior close");
    add("pct:beat", "actual", P, Math.abs(100 * (c.rev / c.cons - 1)), "%", "Computed: revenue vs consensus");
    return F;
  }

  // ---------- the checker: reads plain text only ----------
  const KW = {
    guide: /\b(guidance|outlook|forecast|expects|guided)\b/i, fy: /\b(full-year|full year|annual|fiscal year)\b/i,
    nq: /\b(next quarter|(first|second|third|fourth) quarter|Q[1-4])\b/i,
    cons: /\b(consensus|analysts?|expectations?|estimates?|Wall Street)\b/i, prior: /\b(from|previous|prior|earlier)\b/i,
    rev: /\b(revenue|sales)\b/i, eps: /\b(EPS|earnings per share)\b/i, adj: /\b(adjusted|non-GAAP)\b/i, gaap: /(?<!non-)\bGAAP\b/i,
    shares: /\b(shares|stock)\b/i, yoy: /\b(year on year|year-over-year|year over year|a year (ago|earlier)|same quarter (of )?last year|y\/y)\b/i,
    qoq: /\b(sequentially|quarter on quarter|(previous|prior|last) quarter|q\/q)\b/i,
  };
  const DIR = {
    up: /\b(jumped|rose|climbed|gained|rallied|surged)\b/i, down: /\b(fell|dropped|slid|declined|sank|tumbled)\b/i,
    beat: /\b(beat|topped|ahead of|above|exceeded|surpassed)\b/i, miss: /\b(missed|below|fell short of|short of|trailed)\b/i,
    raise: /\b(raised|lifted|increased|boosted)\b/i, cut: /\b(cut|lowered|reduced|trimmed)\b/i,
    grow: /\b(up|grew|rose|increased)\b/i, shrink: /\b(down|fell|declined|decreased)\b/i,
  };
  const NUM = /(?<![\w.$])(\$)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(\s*(?:million|billion|%|percent))?/g;
  function sentences(text) {
    const out = []; const re = /[^.!?]*(?:\.(?=\d)[^.!?]*)*[.!?]+(?=\s|$)|[^.!?]+$/g; let m;
    while ((m = re.exec(text))) { if (m[0].trim()) out.push({ s: m[0], at: m.index }); if (m[0] === "") re.lastIndex++; }
    return out;
  }
  const disp = (v, d) => v.toFixed(d);
  function check(text, c) {
    const F = facts(c), P = per(c), PY = `Q${c.q} ${c.y - 1}`, PQ = c.q > 1 ? `Q${c.q - 1} ${c.y}` : `Q4 ${c.y - 1}`, marks = [], nums = [];
    const firstMatch = (re, s, base) => { const m = re.exec(s); return m ? { w: m[0], at: base + m.index } : null; };
    for (const { s, at } of sentences(text)) {
      const isGuide = KW.guide.test(s), isShares = KW.shares.test(s);
      let prevEnd = 0, prevMetric = null, basisClash = false; let m; NUM.lastIndex = 0;
      while ((m = NUM.exec(s))) {
        const dollar = !!m[1], unitW = (m[4] || "").trim().toLowerCase(), raw = m[0], d = m[3] ? m[3].length - 1 : 0;
        const val = parseFloat((m[2] + (m[3] || "")).replace(/,/g, ""));
        let unit = null, scale = 1;
        if (unitW === "%" || unitW === "percent") unit = "%";
        else if (unitW === "million" || unitW === "billion") { unit = "M"; scale = unitW === "billion" ? 1000 : 1; }
        else if (dollar) unit = "$";
        if (!unit) { prevEnd = m.index + raw.length; continue; }
        const win = s.slice(prevEnd, m.index), after = s.slice(m.index + raw.length).split(/[$\d]/)[0].slice(0, 40), upto = s.slice(0, m.index);
        const tok = { raw, at: at + m.index, len: raw.length };
        const eq = (f) => disp(f.value / scale, d) === disp(val, d);
        let metric, kind = "actual", basis = null;
        const loc = win + " " + after;
        if (unit === "%") metric = KW.shares.test(win) ? "pct:move" : KW.yoy.test(loc) ? "pct:yoy" : KW.qoq.test(loc) ? "pct:qoq" : KW.cons.test(loc) ? "pct:beat" : isShares ? "pct:move" : KW.yoy.test(s) ? "pct:yoy" : KW.qoq.test(s) ? "pct:qoq" : "pct:?";
        else if (unit === "$") metric = "eps";
        else {
          const seg = c.seg.find((x) => new RegExp("\\b" + x + "\\b", "i").test(win));
          metric = seg ? "seg:" + seg : isGuide ? (KW.fy.test(s) ? "guideFY" : KW.nq.test(s) ? "guideNQ" : "guide?") : KW.rev.test(win) ? "revenue" : prevMetric && !prevMetric.startsWith("pct") && prevMetric !== "eps" ? prevMetric : KW.rev.test(s) ? "revenue" : "unknown";
        }
        if (unit !== "%") { if (KW.cons.test(win)) kind = "consensus"; else if (metric.startsWith("guide") && (KW.prior.test(win) || /^\W*previously/i.test(after))) kind = "prior"; }
        const near = win + " " + after, expP = /\b(a year (ago|earlier)|last year|prior year)\b/i.test(near) ? PY : /\b(previous|prior|last) quarter\b/i.test(near) ? PQ : P;
        if (unit === "$") { const bw = upto.match(/non-GAAP|adjusted|GAAP/gi); basis = bw ? (/^GAAP$/i.test(bw[bw.length - 1]) ? "GAAP" : "adjusted") : null; }
        prevMetric = metric; prevEnd = m.index + raw.length;
        const sameMetric = (f) => metric === "unknown" || metric === "pct:?" ? f.unit === unit : metric === "guide?" ? f.metric.startsWith("guide") : f.metric === metric;
        const cands = F.filter((f) => f.unit === unit && sameMetric(f) && eq(f));
        const timeOk = (f) => f.metric.startsWith("guide") || f.metric.startsWith("pct") || f.period === expP;
        const basisOk = (f) => !basis || !f.basis || f.basis === basis;
        let res;
        const hit = cands.find((f) => f.kind === kind && timeOk(f) && basisOk(f));
        if (hit) res = { type: "ok", why: `${hit.src} · ${hit.period}${hit.basis ? " · " + hit.basis : ""}`, fact: hit };
        else if (unit === "%" && metric === "pct:yoy" && F.some((f) => f.metric === "pct:qoq" && eq(f))) res = { type: "period", why: "Called year on year, but this is the change against the previous quarter." };
        else if (unit === "%" && metric === "pct:qoq" && F.some((f) => f.metric === "pct:yoy" && eq(f))) res = { type: "period", why: "Called sequential, but this is the change against the same quarter last year." };
        else if (cands.some((f) => f.kind === kind && !timeOk(f) && basisOk(f))) { const f = cands.find((x) => x.kind === kind && !timeOk(x)); res = { type: "period", why: `This is the ${f.period} figure; the sentence is about ${expP}.` }; }
        else if (unit === "$" && basis && cands.some((f) => f.basis && f.basis !== basis)) { const f = cands.find((x) => x.basis && x.basis !== basis); res = { type: "basis", why: f.kind === "consensus" ? `The consensus is on an ${f.basis} basis; the sentence sets it against ${basis} EPS.` : `This is the ${f.basis} figure, written up as ${basis}.` }; if (f.kind === "consensus") basisClash = true; }
        else if (unit === "$" && basis === "GAAP" && kind === "consensus") { res = { type: "basis", why: "Consensus EPS here is on an adjusted basis; the sentence sets it against GAAP EPS." }; basisClash = true; }
        else if (cands.length) res = { type: "nosource", why: `Matches the ${cands[0].kind} figure (${cands[0].src}), not what the sentence says it is.` };
        else res = { type: "nosource", why: "No figure on the fact sheet matches this number." };
        nums.push({ ...tok, ...res });
      }
      // direction words, judged against the fact sheet rather than against the numbers printed in the story
      const dirFlag = (w, truthUp, what) => { if (!w) return; marks.push({ raw: w.w, at: w.at, len: w.w.length, type: "direction", why: `The facts say ${what}.` }); void truthUp; };
      if (isShares) {
        const u = firstMatch(DIR.up, s, at), dn = firstMatch(DIR.down, s, at);
        if (c.move < 0 && u) dirFlag(u, false, `the shares fell ${Math.abs(c.move)}%`); if (c.move > 0 && dn) dirFlag(dn, true, `the shares rose ${c.move}%`);
      } else if (isGuide) {
        const up = mid(c.fy) > mid(c.fyOld), r = firstMatch(DIR.raise, s, at), cu = firstMatch(DIR.cut, s, at);
        if (KW.fy.test(s)) { if (!up && r) dirFlag(r, up, "full-year guidance was cut"); if (up && cu) dirFlag(cu, up, "full-year guidance was raised"); }
        if (KW.cons.test(s) && KW.nq.test(s)) { const ab = mid(c.nq) > c.nqCons, b = firstMatch(DIR.beat, s, at), mi = firstMatch(DIR.miss, s, at); if (ab && mi) dirFlag(mi, ab, `the guidance midpoint (${mid(c.nq)}) is above the consensus (${c.nqCons})`); if (!ab && b) dirFlag(b, ab, `the guidance midpoint (${mid(c.nq)}) is below the consensus (${c.nqCons})`); }
      } else {
        if (KW.cons.test(s) && !basisClash) {
          const isEps = KW.eps.test(s), beat = isEps ? c.adj > c.consEps : c.rev > c.cons, b = firstMatch(DIR.beat, s, at), mi = firstMatch(DIR.miss, s, at);
          const what = isEps ? `adjusted EPS of $${c.adj.toFixed(2)} against a consensus of $${c.consEps.toFixed(2)}` : `revenue of $${c.rev} million against a consensus of $${c.cons} million`;
          if (beat && mi && (!b || mi.at < b.at)) dirFlag(mi, beat, what + ", a beat"); if (!beat && b && (!mi || b.at < mi.at)) dirFlag(b, beat, what + ", a miss");
        }
        if (KW.yoy.test(s) && KW.rev.test(s)) {
          const g = c.rev > c.revPY, s2 = s.replace(/fell short of/gi, "             "), u = firstMatch(DIR.grow, s2, at), dn = firstMatch(DIR.shrink, s2, at);
          if (!g && u) dirFlag(u, g, "revenue was lower than a year earlier"); if (g && dn) dirFlag(dn, g, "revenue was higher than a year earlier");
        }
        const ql = /\bQ([1-4])\b|\b(first|second|third|fourth) quarter\b/i.exec(s);
        if (ql) { const qn = ql[1] ? +ql[1] : QW.indexOf(ql[2].toLowerCase()) + 1; if (qn !== c.q) marks.push({ raw: ql[0], at: at + ql.index, len: ql[0].length, type: "period", why: `The release covers ${P}.` }); }
      }
    }
    return { nums, marks, flags: nums.filter((n) => n.type !== "ok").concat(marks) };
  }

  // ---------- synthetic story writers, with planted errors and the hand labels for them ----------
  const money = (v, d) => (v >= 1000 ? `$${(v / 1000).toFixed(2)} billion` : `$${v.toFixed(d)} million`);
  function story(c, e, alt) {
    const P = per(c), out = [], gold = [], g = (type, token) => gold.push({ type, token });
    const revShown = e.revPeriod ? c.revPQ : c.rev, label = e.qLabel ? `Q${c.q - 1} ${c.y}` : P;
    const beat = (c.rev > c.cons) !== !!e.revDir, w1 = alt ? (beat ? "above" : "below") : beat ? "ahead of" : "short of";
    out.push(alt ? `${c.name} (SYN:${c.id}) posted ${label} revenue of ${money(revShown, 1)}, ${w1} Wall Street's estimate of ${money(c.cons, 1)}.`
      : `${c.name} (SYN:${c.id}) reported ${label} results: revenue of ${money(revShown, 1)} came in ${w1} analysts' expectations of ${money(c.cons, 1)}.`);
    if (e.revPeriod) g("period", money(revShown, 1)); if (e.qLabel) g("period", `Q${c.q - 1}`); if (e.revDir) g("direction", w1);
    const yoy = 100 * (c.rev / c.revPY - 1), qoq = 100 * (c.rev / c.revPQ - 1), shown = e.yoyPeriod ? qoq : yoy, up = yoy > 0, pct = Math.abs(shown).toFixed(1) + "%";
    out.push(alt ? `Revenue ${up ? "grew" : "declined"} ${pct} from the same quarter last year.` : `Sales were ${up ? "up" : "down"} ${pct} year on year.`);
    if (e.yoyPeriod) g("period", pct);
    const truthBeat = c.adj > c.consEps;
    if (e.gaapVsCons) { out.push(`GAAP EPS of $${c.gaap.toFixed(2)} ${c.gaap > c.consEps ? "beat" : "fell short of"} the consensus of $${c.consEps.toFixed(2)}.`); g("basis", `$${c.consEps.toFixed(2)}`); }
    else {
      const shownEps = e.adjIsGaap ? c.gaap : c.adj; const pb = e.adjIsGaap ? shownEps > c.consEps : truthBeat !== !!e.epsDir; const w = pb ? "beat" : "fell short of";
      out.push(`Adjusted EPS of $${shownEps.toFixed(2)} ${w} the consensus of $${c.consEps.toFixed(2)}.`);
      if (e.adjIsGaap) g("basis", `$${shownEps.toFixed(2)}`); if (pb !== truthBeat) g("direction", w);
      if (!alt) { out.push(`GAAP EPS was $${c.gaap.toFixed(2)}.`); const py = e.adjPYwrong ? c.adj : c.adjPY; out.push(`A year earlier, adjusted EPS was $${py.toFixed(2)}.`); if (e.adjPYwrong) g("period", `$${py.toFixed(2)}`); }
    }
    const s0 = e.segTypo ? +String(c.segV[0].toFixed(1)).replace(/^(\d)(\d)/, "$2$1") : c.segV[0];
    out.push(`${c.seg[0]} revenue was ${money(s0, 1)} and ${c.seg[1]} revenue was ${money(c.segV[1], 1)}.`); if (e.segTypo) g("nosource", money(s0, 1));
    if (e.extra) { out.push(`Inventory ended the quarter at ${money(e.extra, 1)}.`); g("nosource", money(e.extra, 1)); }
    const raised = (mid(c.fy) > mid(c.fyOld)) !== !!e.guideDir, wr = raised ? "raised" : "cut";
    out.push(`Management ${wr} its full-year revenue guidance to ${money(mid(c.fy), 0)} at the midpoint, from ${money(mid(c.fyOld), 0)} previously.`); if (e.guideDir) g("direction", wr);
    const above = (mid(c.nq) > c.nqCons) !== !!e.guideConsDir, wa = above ? "above" : "below";
    out.push(`For the ${QW[c.q % 4]} quarter it expects revenue of ${money(c.nq[0], 0)} to ${money(c.nq[1], 0)}, ${wa} the consensus of ${money(c.nqCons, 0)}.`); if (e.guideConsDir) g("direction", wa);
    const mu = (c.move > 0) !== !!e.moveDir, wm = e.moveWord || (mu ? "jumped" : "fell");
    out.push(`Shares ${wm} ${Math.abs(c.move).toFixed(1)}% in the session after the report.`); if (e.moveDir) g("direction", wm);
    return { text: out.join(" "), gold };
  }
  const PLAN = {
    "Story writer v1": { BRVL: { revPeriod: 1, moveDir: 1 }, QNMK: { adjIsGaap: 1, segTypo: 1, guideDir: 1 }, TRWD: { yoyPeriod: 1 }, OLVX: {}, PLMH: { epsDir: 1, extra: 402.5 }, STVN: { qLabel: 1, guideConsDir: 1 } },
    "Story writer v2": { BRVL: { gaapVsCons: 1 }, QNMK: {}, TRWD: { adjPYwrong: 1 }, OLVX: { adjIsGaap: 1, moveDir: 1, moveWord: "slipped" }, PLMH: { extra: 402.5, guideDir: 1 }, STVN: { gaapVsCons: 1, revDir: 1 } },
  };
  const REL = Object.fromEntries(Object.entries(PLAN).map(([r, p]) => [r, CO.map((c, i) => ({ c, ...story(c, p[c.id], i % 2 === 1) }))]));

  const TYPES = { period: "Wrong period", direction: "Wrong direction word", basis: "GAAP vs adjusted", nosource: "No source" };
  const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const same = (f, g) => f.type === g.type && (norm(f.raw).includes(norm(g.token)) || norm(g.token).includes(norm(f.raw)));
  function evaluate(rel) {
    const T = Object.fromEntries(Object.keys(TYPES).map((k) => [k, { planted: 0, caught: 0, falseFlags: 0 }])); let nums = 0, ok = 0, flags = 0;
    for (const st of REL[rel]) {
      const r = check(st.text, st.c); nums += r.nums.length; ok += r.nums.filter((n) => n.type === "ok").length; flags += r.flags.length;
      st.gold.forEach((g) => { T[g.type].planted++; if (r.flags.some((f) => same(f, g))) T[g.type].caught++; });
      r.flags.forEach((f) => { if (!st.gold.some((g) => same(f, g))) T[f.type].falseFlags++; });
    }
    return { T, nums, ok, flags, planted: Object.values(T).reduce((a, x) => a + x.planted, 0), caught: Object.values(T).reduce((a, x) => a + x.caught, 0), falseFlags: Object.values(T).reduce((a, x) => a + x.falseFlags, 0) };
  }

  // ---------- rendering ----------
  let rel = "Story writer v1", idx = 0;
  function highlight(text, r) {
    const all = r.nums.concat(r.marks).sort((a, b) => a.at - b.at); let html = "", pos = 0;
    for (const t of all) { if (t.at < pos) continue; html += esc(text.slice(pos, t.at)) + `<span class="ss-${t.type === "ok" ? "ok" : "bad"}" title="${esc(t.type === "ok" ? "Source: " + t.why : TYPES[t.type] + ": " + t.why)}">${esc(text.slice(t.at, t.at + t.len))}</span>`; pos = t.at + t.len; }
    return html + esc(text.slice(pos));
  }
  function renderCheck() {
    const st = REL[rel][idx], text = document.getElementById("ss-text").value, r = check(text, st.c), edited = text !== st.text;
    document.getElementById("ss-story").innerHTML = `<div class="label">${esc(rel)} · ${esc(st.c.name)} · ${per(st.c)}${edited ? ' · <span class="pill warn">edited</span>' : ""}</div><p style="line-height:1.8;margin:0">${highlight(text, r)}</p>`;
    const fl = r.flags.sort((a, b) => a.at - b.at);
    document.getElementById("ss-flags").innerHTML = `<div class="label">${r.nums.length} numbers read · ${r.nums.filter((n) => n.type === "ok").length} traced to a source · ${fl.length} flag${fl.length === 1 ? "" : "s"}</div>` +
      (fl.length ? fl.map((f) => `<div class="small" style="margin:6px 0"><span class="pill bad">${TYPES[f.type]}</span> <span class="mono">${esc(f.raw)}</span> ${esc(f.why)}</div>`).join("") : '<div class="small"><span class="pill good">no flags</span></div>') +
      (edited ? "" : `<div class="note" style="margin-top:8px">Hand labels for this story: ${st.gold.length ? st.gold.map((g) => `${TYPES[g.type]} on <span class="mono">${esc(g.token)}</span>`).join("; ") : "no errors planted"}.</div>`);
  }
  function renderStory() {
    const st = REL[rel][idx];
    document.getElementById("ss-text").value = st.text;
    document.getElementById("ss-sheet").innerHTML = `<table><tr><th>Figure</th><th>Period</th><th>Value</th><th>Source</th></tr>${facts(st.c).map((f) => `<tr><td>${esc(f.metric.replace("seg:", "Segment: ").replace("pct:yoy", "Revenue growth y/y").replace("pct:qoq", "Revenue growth q/q").replace("pct:move", "Share move").replace("guideNQ", "Next-quarter revenue guide").replace("guideFY", "Full-year revenue guide").replace(/^revenue$/, "Revenue").replace(/^eps$/, "EPS"))}${f.kind !== "actual" ? ` <span class="pill info">${f.kind}</span>` : ""}${f.basis ? ` <span class="pill ${f.basis === "GAAP" ? "warn" : "info"}">${f.basis}</span>` : ""}</td><td class="small">${esc(f.period)}</td><td class="mono">${f.unit === "M" ? "$" + f.value.toLocaleString("en-US", { maximumFractionDigits: 1 }) + "M" : f.unit === "$" ? "$" + f.value.toFixed(2) : (f.metric === "pct:move" ? (st.c.move < 0 ? "−" : "+") : f.metric === "pct:yoy" ? (st.c.rev < st.c.revPY ? "−" : "+") : f.metric === "pct:qoq" ? (st.c.rev < st.c.revPQ ? "−" : "+") : "") + f.value.toFixed(2) + "%"}</td><td class="small">${esc(f.src)}</td></tr>`).join("")}</table>`;
    renderCheck();
  }
  function renderSummary() {
    const E = Object.fromEntries(Object.keys(REL).map((r) => [r, evaluate(r)])), R = Object.keys(REL);
    document.getElementById("ss-sum").innerHTML = `<table><tr><th></th>${R.map((r) => `<th>${esc(r)}</th>`).join("")}</tr>
      <tr><td>Numbers read / traced to a source</td>${R.map((r) => `<td class="mono">${E[r].nums} / ${E[r].ok}</td>`).join("")}</tr>
      ${Object.entries(TYPES).map(([k, l]) => `<tr><td>${l}: caught / planted</td>${R.map((r) => `<td class="mono">${E[r].T[k].caught} / ${E[r].T[k].planted}${E[r].T[k].falseFlags ? ` <span class="pill warn">${E[r].T[k].falseFlags} false</span>` : ""}</td>`).join("")}</tr>`).join("")}
      <tr><td><b>All planted errors caught</b></td>${R.map((r) => `<td class="mono"><b>${E[r].caught} / ${E[r].planted}</b></td>`).join("")}</tr>
      <tr><td>False flags</td>${R.map((r) => `<td class="mono">${E[r].falseFlags}</td>`).join("")}</tr>
      <tr><td>Stories with no flags</td>${R.map((r) => `<td class="mono">${REL[r].filter((s) => !check(s.text, s.c).flags.length).length} / ${REL[r].length}</td>`).join("")}</tr></table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("ss-tabs");
    tabs.innerHTML = Object.keys(REL).map((r) => `<button data-r="${esc(r)}"${r === rel ? ' class="on"' : ""}>${esc(r)}</button>`).join("");
    tabs.onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; rel = b.dataset.r; tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); renderStory(); };
    const sel = document.getElementById("ss-pick"); sel.innerHTML = CO.map((c, i) => `<option value="${i}">${esc(c.name)} (SYN:${c.id}) · ${esc(c.sector)}</option>`).join("");
    sel.oninput = () => { idx = +sel.value; renderStory(); };
    document.getElementById("ss-text").oninput = renderCheck;
    document.getElementById("ss-reset").onclick = () => { document.getElementById("ss-text").value = REL[rel][idx].text; renderCheck(); };
    renderSummary(); renderStory();
  });
})();
