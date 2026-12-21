/* Loyalty points and rewards rule test set (demo). Synthetic members, orders, refunds, identity links, referral
   checkouts and redemptions from store, web and app, each marked by hand with the right balance and tier. One rules
   engine with switchable behaviours replays the set as several rules versions and reports wrong balances, missed
   clawbacks, double credits and points that expired early. Brand, members, orders and figures are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (n) => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("en-US");
  const sgn = (n) => (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n).toLocaleString("en-US");
  const usd = (c) => "$" + (c / 100).toFixed(2);

  // Program rules for "Brindlewick Rewards", an invented apparel brand. Program time zone is a fixed UTC−05:00.
  const H = 3600e3, PROG = -5, STORE = -8;               // the store in this set keeps its POS clock at UTC−08:00
  const TIERS = ["Member", "Silver", "Gold"], MULT = [100, 125, 150], SILVER = 2000, GOLD = 6000;
  const REF_BONUS = 750, REF_MIN = 4000, EXPIRY_DAYS = 180, PT_CENTS = 1;
  const lvl = (q) => (q >= GOLD ? 2 : q >= SILVER ? 1 : 0);
  const T = (s) => Date.parse(s);
  const norm = (e) => { const [l, d] = e.toLowerCase().split("@"); return l.split("+")[0] + "@" + d; };

  const MEMBERS = [
    { id: "M-9101", name: "Oriel K.", email: "oriel.k@example.com", qual: { 2025: 1500 }, lots: [[400, "2025-12-02T16:00:00Z"]] },
    { id: "M-9102", name: "Pasco D.", email: "pasco.d@example.com", qual: { 2025: 2400 }, lots: [[1200, "2025-11-10T15:00:00Z"]] },
    { id: "M-9103", name: "Wren A.", email: "wren.a@example.com", qual: { 2025: 900 }, lots: [[250, "2025-12-20T18:00:00Z"]] },
    { id: "M-9203", name: "Wren A. (store sign-up)", email: "wren.alt@example.com", qual: {}, lots: [] },
    { id: "M-9104", name: "Idris M.", email: "idris.m@example.com", qual: { 2024: 7000, 2025: 2600 }, lots: [[1800, "2025-10-04T14:00:00Z"]] },
    { id: "M-9105", name: "Saffi R.", email: "saffi.r@example.com", code: "SAFFI-9", qual: { 2025: 1000 }, lots: [[300, "2025-12-10T17:00:00Z"]] },
    { id: "M-9106", name: "Tobin E.", email: "tobin.e@example.com", qual: { 2025: 500 }, lots: [[150, "2025-09-02T15:00:00Z"], [800, "2025-09-15T15:00:00Z"]] },
    { id: "M-9107", name: "Juno P.", email: "juno.p@example.com", qual: {}, lots: [] },
    { id: "M-9108", name: "Lior B.", email: "lior.b@example.com", qual: {}, lots: [] },
  ];
  const NAME = Object.fromEntries(MEMBERS.map((m) => [m.id, m.name]));

  // Events (UTC). x = the hand marks: balance and tier of every member the event touches, under the program rules.
  const E = (id, at, ch, type, who, tag, o, x) => Object.assign({ id, at, ch, type, who, tag, x }, o);
  const EVENTS = [
    E("E01", "2026-01-01T04:20:00Z", "web", "order", "idris.m@example.com", "Tier at year end", { sub: 9500, disc: 1000, tax: 760 }, { "M-9104": [3075, "Gold"] }),
    E("E02", "2026-01-01T05:30:00Z", "system", "check", "idris.m@example.com", "Tier at year end", {}, { "M-9104": [3075, "Silver"] }),
    E("E03", "2026-01-01T06:40:00Z", "store", "order", "idris.m@example.com", "Tier at year end", { sub: 6000, tax: 510 }, { "M-9104": [3825, "Silver"] }),
    E("E04", "2026-01-12T14:05:00Z", "web", "order", "oriel.k@example.com", "Clean order", { sub: 6400, ship: 500 }, { "M-9101": [1040, "Member"] }),
    E("E05", "2026-01-17T22:10:00Z", "store", "order", "wren.alt@example.com", "Duplicate identity", { sub: 7200, tax: 610 }, { "M-9203": [720, "Member"] }),
    E("E06", "2026-01-20T16:00:00Z", "web", "order", "tobin.e@example.com", "Expiry on redemption day", { sub: 6000 }, { "M-9106": [1550, "Member"] }),
    E("E07", "2026-02-02T19:40:00Z", "app", "order", "oriel.k@example.com", "Clean order", { sub: 9800, disc: 1000 }, { "M-9101": [1920, "Member"] }),
    E("E08", "2026-02-03T13:00:00Z", "web", "order", "pasco.d@example.com", "Partial refund", { sub: 18000, disc: 2000, tax: 1280, ship: 600 }, { "M-9102": [3200, "Silver"] }),
    E("E09", "2026-02-06T20:00:00Z", "app", "redeem", "pasco.d@example.com", "Partial refund", { pts: 2500 }, { "M-9102": [700, "Silver"] }),
    E("E10", "2026-02-07T23:30:00Z", "store", "order", "wren.alt@example.com", "Duplicate identity", { sub: 6400 }, { "M-9203": [1360, "Member"] }),
    E("E11", "2026-02-09T15:00:00Z", "web", "order", "wren.a@example.com", "Duplicate identity", { sub: 9500 }, { "M-9103": [1200, "Member"] }),
    E("E12", "2026-02-10T16:45:00Z", "web", "refund", "pasco.d@example.com", "Partial refund", { order: "E08", amt: 4500 }, { "M-9102": [137, "Silver"] }),
    E("E13", "2026-02-11T12:00:00Z", "app", "link", "wren.a@example.com", "Duplicate identity", { other: "wren.alt@example.com" }, { "M-9103": [2560, "Silver"] }),
    E("E14", "2026-02-14T17:20:00Z", "app", "order", "wren.a@example.com", "Duplicate identity", { sub: 8000 }, { "M-9103": [3560, "Silver"] }),
    E("E15", "2026-02-17T15:20:00Z", "store", "refund", "pasco.d@example.com", "Partial refund", { order: "E08", amt: 3000 }, { "M-9102": [-238, "Silver"] }),
    E("E16", "2026-02-20T21:15:00Z", "store", "order", "oriel.k@example.com", "Clean order", { sub: 13000, tax: 1100 }, { "M-9101": [3220, "Silver"] }),
    E("E17", "2026-02-21T19:00:00Z", "store", "order", "wren.alt@example.com", "Duplicate identity", { sub: 4000 }, { "M-9103": [4060, "Silver"] }),
    E("E18", "2026-02-24T18:00:00Z", "app", "order", "pasco.d@example.com", "Partial refund", { sub: 4000 }, { "M-9102": [262, "Silver"] }),
    E("E19", "2026-03-01T16:30:00Z", "app", "order", "oriel.k@example.com", "Clean order", { sub: 5000 }, { "M-9101": [3845, "Silver"] }),
    E("E20", "2026-03-02T05:00:00Z", "system", "check", "tobin.e@example.com", "Expiry on redemption day", {}, { "M-9106": [1400, "Member"] }),
    E("E21", "2026-03-03T17:05:00Z", "web", "order", "juno.p@example.com", "Double referral", { sub: 7300, disc: 1500, ref: "SAFFI-9" }, { "M-9107": [580, "Member"], "M-9105": [1050, "Member"] }),
    E("E22", "2026-03-03T17:26:00Z", "app", "order", "juno.p@example.com", "Double referral", { sub: 6100, disc: 1500, ref: "SAFFI-9" }, { "M-9107": [1040, "Member"], "M-9105": [1050, "Member"] }),
    E("E23", "2026-03-05T20:10:00Z", "web", "order", "saffi.r+deals@example.com", "Self-referral", { sub: 6500, disc: 1500, ref: "SAFFI-9" }, { "M-9105": [1550, "Member"] }),
    E("E24", "2026-03-06T15:00:00Z", "store", "order", "lior.b@example.com", "Referral threshold", { sub: 4700, disc: 1500, ref: "SAFFI-9" }, { "M-9108": [320, "Member"], "M-9105": [1550, "Member"] }),
    E("E25", "2026-03-08T18:00:00Z", "app", "redeem", "oriel.k@example.com", "Clean order", { pts: 1000 }, { "M-9101": [2845, "Silver"] }),
    E("E26", "2026-03-10T19:30:00Z", "web", "order", "lior.b@example.com", "Referral threshold", { sub: 5500, ref: "SAFFI-9" }, { "M-9108": [870, "Member"], "M-9105": [2300, "Member"] }),
    E("E27", "2026-03-15T01:30:00Z", "app", "redeem", "tobin.e@example.com", "Expiry on redemption day", { pts: 1000 }, { "M-9106": [400, "Member"] }),
    E("E28", "2026-03-15T05:00:00Z", "system", "check", "tobin.e@example.com", "Expiry on redemption day", {}, { "M-9106": [400, "Member"] }),
  ];
  const TAGS = ["Clean order", "Partial refund", "Duplicate identity", "Tier at year end", "Double referral", "Self-referral", "Referral threshold", "Expiry on redemption day"];

  // Behaviours a rules version can have. The first option of each is the program rule.
  const KNOBS = [
    ["earnOn", "Points earned on", [["merch", "net merchandise"], ["total", "order total incl. tax and shipping"]]],
    ["claw", "Partial refund clawback", [["proportional", "recompute on what is kept"], ["perRefund", "floor each refund on its own"], ["full", "claw the whole order"], ["none", "ignore refunds"]]],
    ["refDedupe", "Referral credit", [["person", "once per friend (resolved identity)"], ["order", "every qualifying order"]]],
    ["selfCheck", "Self-referral check", [["on", "on (email aliases folded)"], ["off", "off"]]],
    ["year", "Year boundary clock", [["program", "program time zone"], ["utc", "UTC server clock"], ["orderLocal", "store POS clock for store orders"]]],
    ["expiry", "Expiry clock", [["program", "end of program day"], ["utc", "end of UTC day"]]],
    ["redeem", "Redemption spends", [["fifo", "oldest points first"], ["lifo", "newest points first"]]],
    ["merge", "Identity merge", [["full", "balance and qualifying points"], ["balanceOnly", "balance only"], ["replay", "re-credit the store orders"]]],
  ];
  const REF = Object.fromEntries(KNOBS.map(([k, , o]) => [k, o[0][0]]));
  const VERSIONS = {
    "Rules v1 (live)": { ...REF, claw: "full", refDedupe: "order", year: "utc", expiry: "utc", merge: "balanceOnly" },
    "Rules v2 (candidate)": { ...REF, selfCheck: "off", year: "orderLocal", redeem: "lifo", merge: "replay" },
    "Rules v3 (fix branch)": { ...REF, claw: "perRefund" },
    "Build your own": { ...REF },
  };

  function run(cfg) {
    const M = {}, idx = {}, orders = {}, codes = {}, credited = new Set();
    const tot = { opening: 0, earned: 0, bonus: 0, clawed: 0, redeemed: 0, expired: 0 };
    const off = (ch) => (cfg.year === "utc" ? 0 : cfg.year === "orderLocal" && ch === "store" ? STORE : PROG);
    const yearOf = (t, ch) => new Date(t + off(ch) * H).getUTCFullYear();
    const eo = cfg.expiry === "utc" ? 0 : PROG;
    const expAt = (t) => { const d = new Date(t + eo * H); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + EXPIRY_DAYS + 1) - eo * H; };
    for (const m of MEMBERS) {
      M[m.id] = { lots: [], debt: 0, qual: { ...m.qual }, into: null, orders: [], hist: [] };
      idx[norm(m.email)] = m.id; if (m.code) codes[m.code] = m.id;
      for (const [p, at] of m.lots) { M[m.id].lots.push({ left: p, at: T(at), exp: expAt(T(at)) }); tot.opening += p; }
    }
    const res = (id) => { while (M[id].into) id = M[id].into; return id; };
    const who = (e) => res(idx[norm(e)]);
    const bal = (id) => M[id].lots.reduce((s, l) => s + l.left, 0) - M[id].debt;
    const tierAt = (id, Y) => Math.max(lvl(M[id].qual[Y] || 0), lvl(M[id].qual[Y - 1] || 0));
    const credit = (id, p, t) => { const m = M[id], r = Math.min(m.debt, p); m.debt -= r; p -= r; if (p > 0) { const lot = { left: p, at: t, exp: expAt(t) }; m.lots.push(lot); return lot; } return null; };
    const debit = (id, p, first) => {
      if (first && first.left) { const r = Math.min(first.left, p); first.left -= r; p -= r; }
      for (const l of M[id].lots.slice().sort((a, b) => a.at - b.at)) { if (!p) break; const r = Math.min(l.left, p); l.left -= r; p -= r; }
      M[id].debt += p;
    };
    const rows = [];
    for (const e of EVENTS) {
      const t = T(e.at), main = who(e.who), ids = [main];
      if (e.ref && !ids.includes(res(codes[e.ref]))) ids.push(res(codes[e.ref]));
      const g = {}; ids.forEach((id) => (g[id] = { before: bal(id), earn: 0, bonus: 0, merge: 0, claw: 0, redeem: 0, expired: 0, rejected: false }));
      for (const id in M) for (const l of M[id].lots) if (l.left && l.exp <= t) { if (g[id]) g[id].expired += l.left; tot.expired += l.left; M[id].hist.push([t, -l.left, "expired"]); l.left = 0; }
      let note = "", why = "";
      if (e.type === "order") {
        const Y = yearOf(t, e.ch), tier = tierAt(main, Y), mult = MULT[tier];
        const net = e.sub - (e.disc || 0) + (cfg.earnOn === "total" ? (e.tax || 0) + (e.ship || 0) : 0);
        const pts = Math.floor((net * mult) / 1000), base = Math.floor(net / 10);
        const lot = credit(main, pts, t); tot.earned += pts; g[main].earn = pts;
        M[main].qual[Y] = (M[main].qual[Y] || 0) + base; M[main].hist.push([t, pts, e.ch + " order " + e.id]);
        orders[e.id] = { id: main, net, mult, pts, base, Y, refunded: 0, clawed: 0, bclawed: 0, lot };
        M[main].orders.push(e.id);
        note = `${usd(net)} × 10 × ${mult / 100} (${TIERS[tier]}, ${Y}) = ${fmt(pts)}`;
        if (e.ref) {
          const r = res(codes[e.ref]);
          if (net < REF_MIN) why = "net under $40";
          else if (cfg.selfCheck === "on" && r === main) why = "self-referral blocked";
          else if (cfg.refDedupe === "person" && credited.has(main)) why = "friend already credited";
          if (!why) { credited.add(main); credit(r, REF_BONUS, t); tot.bonus += REF_BONUS; g[r].bonus += REF_BONUS; M[r].hist.push([t, REF_BONUS, "referral bonus " + e.id]); }
          note += why ? `; no referral credit (${why})` : `; referral +${REF_BONUS} to ${r}`;
        }
      } else if (e.type === "refund") {
        const o = orders[e.order], id = res(o.id); o.refunded += e.amt; const left = o.net - o.refunded;
        let claw = 0, bc = 0;
        if (cfg.claw === "proportional") { claw = o.pts - Math.floor((left * o.mult) / 1000) - o.clawed; bc = o.base - Math.floor(left / 10) - o.bclawed; }
        else if (cfg.claw === "perRefund") { claw = Math.floor((e.amt * o.mult) / 1000); bc = Math.floor(e.amt / 10); }
        else if (cfg.claw === "full") { claw = o.pts - o.clawed; bc = o.base - o.bclawed; }
        o.clawed += claw; o.bclawed += bc; debit(id, claw, o.lot); tot.clawed += claw; M[id].qual[o.Y] -= bc;
        if (g[id]) g[id].claw = claw; M[id].hist.push([t, -claw, "clawback " + e.id]);
        note = `refund ${usd(e.amt)} of ${e.order}; kept ${usd(left)}; clawed ${fmt(claw)} (order total ${fmt(o.clawed)} of ${fmt(o.pts)})`;
      } else if (e.type === "redeem") {
        const b = bal(main);
        if (b < e.pts) { g[main].rejected = true; note = `rejected: balance ${fmt(b)} < ${fmt(e.pts)}`; }
        else {
          let p = e.pts;
          for (const l of M[main].lots.filter((l) => l.left).sort((a, b) => (cfg.redeem === "fifo" ? a.at - b.at : b.at - a.at))) { const r = Math.min(l.left, p); l.left -= r; p -= r; if (!p) break; }
          tot.redeemed += e.pts; g[main].redeem = e.pts; M[main].hist.push([t, -e.pts, "reward " + e.id]);
          note = `redeemed ${fmt(e.pts)} for ${usd(e.pts * PT_CENTS)} off`;
        }
      } else if (e.type === "link") {
        const b = who(e.other), A = M[main], B = M[b];
        if (b !== main) {
          A.lots.push(...B.lots); B.lots = []; A.debt += B.debt; B.debt = 0;
          if (cfg.merge !== "balanceOnly") for (const y in B.qual) A.qual[y] = (A.qual[y] || 0) + B.qual[y];
          if (cfg.merge === "replay") for (const oid of B.orders) { const o = orders[oid], p = o.pts - o.clawed; credit(main, p, t); tot.earned += p; g[main].merge += p; A.qual[o.Y] = (A.qual[o.Y] || 0) + o.base - o.bclawed; A.hist.push([t, p, "re-credit " + oid]); }
          A.hist.push(...B.hist); A.orders.push(...B.orders); B.orders = []; B.into = main;
          note = `merged ${b} into ${main}`;
        }
      } else note = "balance and tier check";
      ids.forEach((id) => { g[id].after = bal(id); g[id].tier = TIERS[tierAt(id, yearOf(t, e.ch))]; });
      rows.push({ e, g, note, why });
    }
    const closing = Object.keys(M).reduce((s, id) => s + bal(id), 0);
    return { rows, tot, closing, hist: (id) => M[res(id)].hist.slice().sort((a, b) => a[0] - b[0]), res };
  }

  // Compare one rules version with the hand marks and explain every mismatch.
  function compare(ref, ver) {
    const S = { checks: 0, pass: 0, root: 0, wrongBal: 0, wrongTier: 0, missedClaw: 0, overClaw: 0, double: 0, over: 0, under: 0, lost: 0, rejected: 0 };
    const out = [];
    ref.rows.forEach((rr, i) => {
      const vr = ver.rows[i];
      for (const id in rr.e.x) {
        const [xb, xt] = rr.e.x[id], a = rr.g[id], b = vr.g[id]; S.checks++;
        const okB = b.after === xb, okT = b.tier === xt, why = [];
        if (!okB) S.wrongBal++; if (!okT) { S.wrongTier++; why.push(`tier ${b.tier}, should be ${xt}`); }
        if (b.earn !== a.earn) { const d = b.earn - a.earn; d > 0 ? (S.over += d) : (S.under -= d); why.push(`${d > 0 ? "over" : "under"}-credit ${sgn(d)} (${vr.note.split(";")[0]})`); }
        if (b.bonus !== a.bonus) { const d = b.bonus - a.bonus; if (d > 0) { S.double += d; why.push(`${rr.why === "self-referral blocked" ? "self-referral credited" : "double referral credit"} ${sgn(d)}`); } else { S.under -= d; why.push(`missed referral credit ${sgn(d)}`); } }
        if (b.merge !== a.merge) { const d = b.merge - a.merge; S.double += Math.max(0, d); why.push(`double credit on merge ${sgn(d)}`); }
        if (b.claw !== a.claw) { const d = a.claw - b.claw; d > 0 ? (S.missedClaw += d) : (S.overClaw -= d); why.push(d > 0 ? `missed clawback ${fmt(d)} (clawed ${fmt(b.claw)}, should be ${fmt(a.claw)})` : `over-clawback ${fmt(-d)} (clawed ${fmt(b.claw)}, should be ${fmt(a.claw)})`); }
        if (b.expired !== a.expired) { const d = b.expired - a.expired; if (d > 0) { S.lost += d; why.push(`${fmt(d)} pts expired before the program day ended`); } else why.push(`kept ${fmt(-d)} pts that should have expired`); }
        if (b.rejected !== a.rejected) { S.rejected++; why.push(b.rejected ? `reward rejected (${vr.note.replace("rejected: ", "")})` : "reward allowed that should be rejected"); }
        if (b.redeem === a.redeem && !b.rejected && a.rejected === b.rejected && b.redeem && b.after !== xb && !why.length) why.push("spent the wrong points");
        if (!okB && !why.length) why.push(`carried over from an earlier error (${sgn(b.after - xb)})`);
        if (okB && okT && why.length) why.length = 0;
        const carried = !(okB && okT) && why.length === 1 && why[0].startsWith("carried");
        if (okB && okT) S.pass++; else if (!carried) S.root++;
        out.push({ e: rr.e, id, xb, xt, xd: xb - a.before, vb: b.after, vt: b.tier, vd: b.after - b.before, ok: okB && okT, carried, why, xnote: rr.note, vnote: vr.note });
      }
    });
    return { S, out };
  }

  const progTime = (s) => { const d = new Date(T(s) + PROG * H); return d.toUTCString().slice(5, 11) + " " + d.toUTCString().slice(17, 22); };
  const $ = (id) => document.getElementById(id);
  let cur = "Rules v1 (live)", custom = { ...REF }, refRun = null;

  function chart(xs, vs) {
    const W = 520, Hh = 170, P = 34, all = xs.concat(vs), t0 = Math.min(...all.map((p) => p[0])), t1 = Math.max(...all.map((p) => p[0])) || t0 + 1;
    const lo = Math.min(0, ...all.map((p) => p[1])), hi = Math.max(1, ...all.map((p) => p[1]));
    const X = (t) => P + ((t - t0) / (t1 - t0 || 1)) * (W - P - 8), Y = (v) => Hh - 22 - ((v - lo) / (hi - lo)) * (Hh - 34);
    const step = (pts) => pts.map((p, i) => (i ? `H${X(p[0]).toFixed(1)}V${Y(p[1]).toFixed(1)}` : `M${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`)).join("");
    return `<svg viewBox="0 0 ${W} ${Hh}" style="width:100%;height:auto" role="img" aria-label="Balance over time, hand marks against this rules version">
      <line x1="${P}" x2="${W - 8}" y1="${Y(0)}" y2="${Y(0)}" stroke="#ccc"/><text x="2" y="${Y(hi) + 4}" font-size="10" fill="#777">${fmt(hi)}</text><text x="2" y="${Y(0) + 4}" font-size="10" fill="#777">0</text>
      <path d="${step(xs)}" fill="none" stroke="#2f7d4f" stroke-width="2.5"/><path d="${step(vs)}" fill="none" stroke="#c0392b" stroke-width="1.6" stroke-dasharray="5 3"/>
      <text x="${P}" y="${Hh - 4}" font-size="10.5" fill="#2f7d4f">━ hand marks</text><text x="${P + 110}" y="${Hh - 4}" font-size="10.5" fill="#c0392b">╍ ${esc(cur)}</text></svg>`;
  }

  function render() {
    const cfg = cur === "Build your own" ? custom : VERSIONS[cur];
    const ver = run(cfg), { S, out } = compare(refRun, ver);
    $("bub-tabs").innerHTML = Object.keys(VERSIONS).map((k) => `<button class="${k === cur ? "on" : ""}" data-v="${esc(k)}">${esc(k)}</button>`).join("");
    $("bub-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; render(); }));
    $("bub-custom").style.display = cur === "Build your own" ? "" : "none";
    $("bub-cfg").innerHTML = KNOBS.map(([k, label, opts]) => `<div class="small"><b>${label}:</b> ${esc(opts.find((o) => o[0] === cfg[k])[1])}${cfg[k] !== REF[k] ? ' <span class="pill warn">differs</span>' : ""}</div>`).join("");
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:${bad ? "var(--bad)" : "inherit"}">${v}</div><div class="note">${l}</div></div>`;
    $("bub-stats").innerHTML = stat(`${S.pass}/${S.checks}`, "balance and tier checks passed", S.pass < S.checks) +
      stat(S.wrongBal, `wrong balances${S.wrongBal ? ` (${S.root} where the fault starts, the rest carried)` : ""} · ${S.wrongTier} wrong tier${S.wrongTier === 1 ? "" : "s"}`, S.wrongBal + S.wrongTier > 0) +
      stat(fmt(S.missedClaw), `points of missed clawback · ${fmt(S.overClaw)} over-clawed`, S.missedClaw + S.overClaw > 0) +
      stat(fmt(S.double), "points double credited (referrals, merges)", S.double > 0) +
      stat(`${fmt(S.over)} / ${fmt(S.under)}`, "points over / under credited on orders", S.over + S.under > 0) +
      stat(fmt(S.lost), `points expired early · ${S.rejected} reward${S.rejected === 1 ? "" : "s"} wrongly rejected`, S.lost + S.rejected > 0);
    $("bub-cases").innerHTML = TAGS.map((tg) => { const r = out.filter((o) => o.e.tag === tg), f = r.filter((o) => !o.ok && !o.carried).length, c = r.filter((o) => o.carried).length;
      return `<span class="pill ${f ? "bad" : c ? "warn" : "good"}" style="margin:0 6px 6px 0">${esc(tg)}: ${f ? f + " fault" + (f > 1 ? "s" : "") : "no new fault"}${c ? ` · ${c} carried` : ""}</span>`; }).join("");
    const only = $("bub-only").checked, mf = $("bub-fmem").value;
    const show = out.filter((o) => (!only || !o.ok) && (!mf || o.id === mf));
    $("bub-table").innerHTML = `<tr><th>#</th><th>Program time</th><th>Channel</th><th>Member</th><th>Event</th><th>Hand mark</th><th>${esc(cur)}</th><th>Verdict</th></tr>` +
      (show.length ? show.map((o) => `<tr><td class="mono small">${o.e.id}</td><td class="small">${progTime(o.e.at)}<div class="note mono" style="font-size:11px">${o.e.at.slice(5, 16).replace("T", " ")} UTC</div></td><td class="small">${o.e.ch}</td>
        <td class="small">${esc(NAME[o.id])}<div class="note mono" style="font-size:11px">${o.id}</div></td><td class="small"><b>${o.e.type}</b> <span class="note">${esc(o.e.tag)}</span><div class="note" style="font-size:12px">${esc(o.xnote)}</div></td>
        <td class="small mono">${sgn(o.xd)} → ${fmt(o.xb)}<div class="note">${o.xt}</div></td><td class="small mono">${sgn(o.vd)} → ${fmt(o.vb)}<div class="note">${o.vt}</div></td>
        <td class="small">${o.ok ? '<span class="pill good">pass</span>' : (o.carried ? '<span class="pill warn">carried</span> ' : '<span class="pill bad">fail</span> ') + o.why.map(esc).join("; ")}</td></tr>`).join("") : `<tr><td colspan="8" class="note">No rows match.</td></tr>`);
    const mid = $("bub-mem").value, hs = refRun.hist(mid), vs = ver.hist(mid);
    const opening = MEMBERS.filter((m) => refRun.res(m.id) === refRun.res(mid)).reduce((s, m) => s + m.lots.reduce((a, l) => a + l[0], 0), 0);
    const line = (h) => { let b = opening; const p = [[T("2025-12-31T00:00:00Z"), b]]; h.forEach((r) => { b += r[1]; p.push([r[0], b]); }); p.push([T("2026-03-16T00:00:00Z"), b]); return p; };
    $("bub-chart").innerHTML = chart(line(hs), line(vs));
    $("bub-ledger").innerHTML = vs.map((r) => `<div class="small mono">${progTime(new Date(r[0]).toISOString())} <b style="color:${r[1] < 0 ? "var(--bad)" : "var(--good)"}">${sgn(r[1])}</b> ${esc(r[2])}</div>`).join("") || '<div class="note">No activity in this window.</div>';
    const liab = (r) => [r.tot.opening, r.tot.earned, r.tot.bonus, -r.tot.clawed, -r.tot.redeemed, -r.tot.expired, r.closing];
    const L = ["Opening balance", "Earned on orders", "Referral bonuses", "Clawed back", "Redeemed", "Expired", "Closing balance"], a = liab(refRun), b = liab(ver);
    const brk = (r) => (100 * r.tot.expired / (r.tot.opening + r.tot.earned + r.tot.bonus - r.tot.clawed)).toFixed(2) + "%";
    $("bub-liab").innerHTML = `<tr><th></th><th>Hand marks</th><th>${esc(cur)}</th></tr>` + L.map((l, i) => `<tr><td class="small">${l}</td><td class="mono small">${fmt(a[i])}</td><td class="mono small" style="${a[i] !== b[i] ? "color:var(--bad);font-weight:650" : ""}">${fmt(b[i])}</td></tr>`).join("") +
      `<tr><td class="small">Liability at $0.01 a point</td><td class="mono small">${usd(a[6] * PT_CENTS)}</td><td class="mono small">${usd(b[6] * PT_CENTS)}</td></tr><tr><td class="small">Breakage (expired ÷ points issued)</td><td class="mono small">${brk(refRun)}</td><td class="mono small">${brk(ver)}</td></tr>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    refRun = run(REF);
    const miss = refRun.rows.flatMap((r) => Object.entries(r.e.x).filter(([id, [b, t]]) => r.g[id].after !== b || r.g[id].tier !== t).map(([id]) => r.e.id + " " + id));
    $("bub-selfcheck").innerHTML = miss.length ? `<span class="pill bad">program rules disagree with ${miss.length} hand marks: ${esc(miss.join(", "))}</span>`
      : `<span class="pill good">program rules reproduce all ${refRun.rows.reduce((s, r) => s + Object.keys(r.e.x).length, 0)} hand marks</span>`;
    $("bub-knobs").innerHTML = KNOBS.map(([k, label, opts]) => `<label class="small" style="flex:1;min-width:210px">${label}<select data-k="${k}">${opts.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select></label>`).join("");
    $("bub-knobs").querySelectorAll("select").forEach((s) => (s.onchange = () => { custom[s.dataset.k] = s.value; render(); }));
    const opts = MEMBERS.filter((m) => m.id !== "M-9203").map((m) => `<option value="${m.id}">${esc(m.name)} · ${m.id}</option>`).join("");
    $("bub-mem").innerHTML = opts; $("bub-fmem").innerHTML = `<option value="">All members</option>` + MEMBERS.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
    ["bub-mem", "bub-fmem", "bub-only"].forEach((id) => ($(id).onchange = render));
    render();
  });
})();
