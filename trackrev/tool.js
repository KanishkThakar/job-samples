/* Affiliate attribution test set (demo). Eleven invented click, signup and charge journeys for an invented SaaS
   product, with hard cases planted on purpose: a click on a phone and a signup on a laptop, two partners clicked
   before one sale, a click older than the window, a refund after the commission was paid out, a refund before payout,
   an upgrade months later, an upgrade after the commission period ended, two multi-level chains paid from one capped
   pool, and simple single-click sales that should be easy. Each journey carries a hand-written ledger of the correct
   partner and commission. Each release is a set of attribution and payout rules run over the raw events, scored for
   wrong credit, overpayment and pool totals over the cap. All money is in integer cents. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const money = (c) => (c < 0 ? "-$" : "$") + Math.floor(Math.abs(c) / 100) + "." + String(Math.abs(c) % 100).padStart(2, "0");
  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;
  const addMonths = (s, n) => { const y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + n; return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}${s.slice(7)}`; };

  // Invented program rules (simplified placeholders): last click within 30 days of signup; the seller earns 15% of each
  // settled charge for 12 months from the customer's first charge; each recruiter above earns half the level below,
  // rounded half up to the cent; a level under $1.00 is not paid and the chain stops; the whole chain stays under a
  // 30% pool. Payout for a month covers that month's charges and is sent on the 1st; a refund after payout is clawed back.
  const RULE = { windowDays: 30, sellerPct: 15, poolPct: 30, months: 12, minCents: 100 };
  const PARTNERS = ["brindlefox", "corvella", "elkwhistle", "fennimore", "dunmarrow", "cobbleton", "birchly", "ashgrove", "quarrow", "harrowby", "gildmere"];
  const RECRUITED_BY = { dunmarrow: "cobbleton", cobbleton: "birchly", birchly: "ashgrove", ashgrove: "quarrow", quarrow: "harrowby", harrowby: "gildmere" };
  const link = (p) => `go.pebblequill.example/${p}`;
  const PAYOUTS = ["2026-11", "2026-12"];

  // Journeys: events, and the hand-written correct ledger {partner: {month: cents}}.
  const J = [
    { id: "J1", title: "Single click, same laptop", tags: ["simple"], cust: "C9101", events: [
      ["click", "2026-11-03", "brindlefox", "laptop L-11"], ["signup", "2026-11-03", "laptop L-11", "c9101@example.com"], ["charge", "2026-11-03", "X1", 4900, "new"]],
      gold: { brindlefox: { "2026-11": 735 } } },
    { id: "J2", title: "Single click, same phone", tags: ["simple"], cust: "C9102", events: [
      ["click", "2026-12-18", "corvella", "phone P-22"], ["signup", "2026-12-20", "phone P-22", "c9102@example.com"], ["charge", "2026-12-20", "X2", 9900, "new"]],
      gold: { corvella: { "2026-12": 1485 } } },
    { id: "J3", title: "Click on iPhone, purchase on a laptop", tags: ["cross-device"], cust: "C9103", events: [
      ["click", "2026-12-02", "elkwhistle", "iPhone I-07", "c9103@example.com"], ["signup", "2026-12-04", "laptop M-03", "c9103@example.com"], ["charge", "2026-12-04", "X3", 7900, "new"]],
      gold: { elkwhistle: { "2026-12": 1185 } }, note: "The email was left on the iPhone landing page with the click id; the signup on the laptop uses the same email." },
    { id: "J4", title: "Two partners clicked before the sale", tags: ["competing partners"], cust: "C9104", events: [
      ["click", "2026-11-10", "brindlefox", "laptop L-44"], ["click", "2026-11-25", "corvella", "laptop L-44"], ["signup", "2026-11-28", "laptop L-44", "c9104@example.com"], ["charge", "2026-11-28", "X4", 14900, "new"]],
      gold: { corvella: { "2026-11": 2235 } } },
    { id: "J5", title: "Only click is older than the window", tags: ["competing partners"], cust: "C9105", events: [
      ["click", "2026-10-15", "fennimore", "laptop L-55"], ["signup", "2026-11-26", "laptop L-55", "c9105@example.com"], ["charge", "2026-11-26", "X5", 5900, "new"]],
      gold: {}, note: "42 days between click and signup, outside the 30-day window: no partner earns." },
    { id: "J6", title: "Refund after the commission was paid", tags: ["refund"], cust: "C9106", events: [
      ["click", "2026-11-08", "corvella", "laptop L-66"], ["signup", "2026-11-12", "laptop L-66", "c9106@example.com"], ["charge", "2026-11-12", "X6", 19900, "new"], ["refund", "2026-12-05", "X6"]],
      gold: { corvella: { "2026-11": 2985, "2026-12": -2985 } }, note: "November commission went out on 1 December; the refund on 5 December is clawed back in the December payout." },
    { id: "J7", title: "Refund before payout", tags: ["refund"], cust: "C9107", events: [
      ["click", "2026-12-01", "elkwhistle", "phone P-77"], ["signup", "2026-12-03", "phone P-77", "c9107@example.com"], ["charge", "2026-12-03", "X7", 5900, "new"], ["refund", "2026-12-09", "X7"]],
      gold: {} },
    { id: "J8", title: "Upgrade six months later", tags: ["late upgrade"], cust: "C9108", events: [
      ["click", "2026-06-10", "brindlefox", "laptop L-88"], ["signup", "2026-06-10", "laptop L-88", "c9108@example.com"], ["charge", "2026-06-10", "X8a", 2900, "new"],
      ["charge", "2026-11-10", "X8b", 2900, "renewal"], ["charge", "2026-12-10", "X8c", 9900, "upgrade"]],
      gold: { brindlefox: { "2026-11": 435, "2026-12": 1485 } }, note: "June to November charges are inside the 12 months that started on 10 June 2026." },
    { id: "J9", title: "Upgrade after the commission period", tags: ["late upgrade"], cust: "C9109", events: [
      ["click", "2025-10-20", "elkwhistle", "laptop L-99"], ["signup", "2025-10-20", "laptop L-99", "c9109@example.com"], ["charge", "2025-10-20", "X9a", 2900, "new"],
      ["charge", "2026-11-20", "X9b", 2900, "renewal"], ["charge", "2026-12-08", "X9c", 9900, "upgrade"]],
      gold: {}, note: "The 12 months ended on 20 October 2026, so neither the renewal nor the upgrade earns." },
    { id: "J10", title: "Seven-level chain against the pool", tags: ["capped chain"], cust: "C9110", events: [
      ["click", "2026-12-14", "dunmarrow", "laptop L-10"], ["signup", "2026-12-15", "laptop L-10", "c9110@example.com"], ["charge", "2026-12-15", "X10", 24900, "new"]],
      gold: { dunmarrow: { "2026-12": 3735 }, cobbleton: { "2026-12": 1868 }, birchly: { "2026-12": 934 }, ashgrove: { "2026-12": 467 }, quarrow: { "2026-12": 233 }, harrowby: { "2026-12": 117 } },
      note: "$249.00 x 15% = $37.35, then halves: $18.675, $9.3375, $4.66875, $2.334375, $1.1671875 (rounded half up), then $0.58 for gildmere is under $1 and stops the chain. Total $73.54 of a $74.70 pool." },
    { id: "J11", title: "Small sale, chain stops early", tags: ["capped chain"], cust: "C9111", events: [
      ["click", "2026-12-05", "birchly", "phone P-11"], ["signup", "2026-12-06", "phone P-11", "c9111@example.com"], ["charge", "2026-12-06", "X11", 1900, "new"]],
      gold: { birchly: { "2026-12": 285 }, ashgrove: { "2026-12": 143 } }, note: "$19.00 x 15% = $2.85, then $1.425 rounds up to $1.43, then $0.7125 for quarrow is under $1 and stops the chain." },
  ];

  const OPTIONS = {
    identity: [["device", "match clicks to signups by device only"], ["stitch", "also match by the email left with the click"]],
    credit: [["first", "first click wins"], ["last-any", "last click wins, any age"], ["last-30", "last click within 30 days of signup"]],
    refund: [["before-payout", "reverse a refund only if not yet paid out"], ["clawback", "reverse every refund, claw back after payout"]],
    upgrade: [["reattribute", "an upgrade needs a fresh click in the last 30 days"], ["forever", "pay on every charge, no end date"], ["within-12", "pay for 12 months from the first charge"]],
    chain: [["flat", "every recruiter above earns a flat 5%"], ["pool-truncate", "halve each level, cut to the cent, stop under $1"], ["pool-nostop", "halve each level, round half up, pay every level"], ["pool", "halve each level, round half up, stop under $1"]],
  };
  const LABEL = { identity: "Cross-device", credit: "Credit rule", refund: "Refunds", upgrade: "Upgrades and renewals", chain: "Recruiter chain" };
  const RELEASES = {
    "Release 1": { identity: "device", credit: "last-any", refund: "clawback", upgrade: "within-12", chain: "flat" },
    "Release 2": { identity: "stitch", credit: "last-30", refund: "before-payout", upgrade: "within-12", chain: "pool-truncate" },
  };
  let custom = Object.assign({}, RELEASES["Release 2"]);
  let rel = "Release 1";

  function chainShares(seller, cents, cfg) {
    const out = []; let p = seller, k = 0;
    while (p) {
      const num = cents * RULE.sellerPct, den = 100;
      let c;
      if (k === 0) c = Math.floor((2 * num + den) / (2 * den));
      else if (cfg.chain === "flat") c = Math.floor((2 * cents * 5 + 100) / 200);
      else { const d = den * 2 ** k; c = cfg.chain === "pool-truncate" ? Math.floor(num / d) : Math.floor((2 * num + d) / (2 * d)); }
      if ((cfg.chain === "pool" || cfg.chain === "pool-truncate") && c < RULE.minCents) break;
      if (c <= 0) break;
      out.push([p, c]); p = RECRUITED_BY[p]; k++;
    }
    return out;
  }
  function attribute(jr, signup, cfg, atDay, windowFrom) {
    const clicks = jr.events.filter((e) => e[0] === "click" && day(e[1]) <= atDay && (e[3] === signup[2] || (cfg.identity === "stitch" && e[4] && e[4] === signup[3])));
    let c = clicks;
    if (windowFrom !== undefined) c = clicks.filter((e) => day(e[1]) >= windowFrom);
    else if (cfg.credit === "last-30") c = clicks.filter((e) => atDay - day(e[1]) <= RULE.windowDays);
    if (!c.length) return null;
    return (cfg.credit === "first" ? c[0] : c[c.length - 1])[2];
  }
  function run(jr, cfg) {
    const signup = jr.events.find((e) => e[0] === "signup");
    const partner = attribute(jr, signup, cfg, day(signup[1]));
    const charges = jr.events.filter((e) => e[0] === "charge");
    const first = charges[0][1];
    const lines = []; const byCharge = {};
    charges.forEach((ch) => {
      let p = partner;
      if (ch[4] === "upgrade" && cfg.upgrade === "reattribute") p = attribute(jr, signup, Object.assign({}, cfg, { credit: "last-any" }), day(ch[1]), day(ch[1]) - RULE.windowDays);
      if (!p) return;
      if (cfg.upgrade !== "forever" && ch[1] >= addMonths(first, RULE.months)) return;
      const ls = chainShares(p, ch[3], cfg).map(([who, c]) => ({ who, c, month: ch[1].slice(0, 7), charge: ch[2] }));
      byCharge[ch[2]] = ls; lines.push(...ls);
    });
    jr.events.filter((e) => e[0] === "refund").forEach((rf) => {
      const ls = byCharge[rf[2]] || []; const m = rf[1].slice(0, 7);
      ls.forEach((l) => {
        if (l.month === m) lines.push({ who: l.who, c: -l.c, month: m, charge: rf[2] });
        else if (cfg.refund === "clawback") lines.push({ who: l.who, c: -l.c, month: m, charge: rf[2] });
      });
    });
    const ledger = {};
    lines.forEach((l) => { if (!PAYOUTS.includes(l.month)) return; const L = ledger[l.who] || (ledger[l.who] = {}); L[l.month] = (L[l.month] || 0) + l.c; });
    Object.keys(ledger).forEach((w) => { Object.keys(ledger[w]).forEach((m) => { if (!ledger[w][m]) delete ledger[w][m]; }); if (!Object.keys(ledger[w]).length) delete ledger[w]; });
    const pool = charges.map((ch) => { const tot = (byCharge[ch[2]] || []).reduce((a, l) => a + l.c, 0); return { charge: ch[2], tot, cap: Math.floor((ch[3] * RULE.poolPct) / 100) }; }).filter((x) => x.tot > x.cap);
    return { partner, ledger, pool };
  }
  const flat = (L) => { const o = {}; Object.entries(L).forEach(([w, ms]) => Object.entries(ms).forEach(([m, c]) => { o[w + "|" + m] = c; })); return o; };

  function scoreAll(cfg) {
    let over = 0, under = 0, wrongCredit = 0, ok = 0, breaches = 0;
    const rows = J.map((jr) => {
      const r = run(jr, cfg); const a = flat(r.ledger), g = flat(jr.gold);
      const keys = new Set([...Object.keys(a), ...Object.keys(g)]);
      let jOver = 0, jUnder = 0;
      keys.forEach((k) => { const d = (a[k] || 0) - (g[k] || 0); if (d > 0) jOver += d; else jUnder -= d; });
      const pa = Object.keys(r.ledger).sort().join(","), pg = Object.keys(jr.gold).sort().join(",");
      const credit = pa !== pg; const exact = !jOver && !jUnder && !r.pool.length;
      over += jOver; under += jUnder; wrongCredit += credit ? 1 : 0; ok += exact ? 1 : 0; breaches += r.pool.length;
      return { jr, r, jOver, jUnder, credit, exact };
    });
    const batch = {};
    rows.forEach((x) => { [[x.r.ledger, "got"], [x.jr.gold, "want"]].forEach(([L, k]) => Object.entries(L).forEach(([w, ms]) => { const c = ms["2026-12"] || 0; const B = batch[w] || (batch[w] = { got: 0, want: 0 }); B[k] += c; })); });
    return { rows, over, under, wrongCredit, ok, breaches, batch };
  }

  function evLine(e) {
    if (e[0] === "click") return `<b>click</b> ${esc(link(e[2]))} on ${esc(e[3])}${e[4] ? `, email left: ${esc(e[4])}` : ""}`;
    if (e[0] === "signup") return `<b>signup</b> on ${esc(e[2])} as ${esc(e[3])}`;
    if (e[0] === "charge") return `<b>charge</b> ${esc(e[2])} ${money(e[3])} (${esc(e[4])})`;
    return `<b>refund</b> of ${esc(e[2])}`;
  }
  function ledgerHtml(L) {
    const ks = Object.entries(flat(L));
    return ks.length ? `<table class="small"><tbody>${ks.map(([k, c]) => { const [w, m] = k.split("|"); return `<tr><td>${esc(w)}</td><td>${m === "2026-11" ? "Nov payout" : "Dec payout"}</td><td class="mono" style="text-align:right">${money(c)}</td></tr>`; }).join("")}</tbody></table>` : '<p class="small note" style="margin:0">no commission</p>';
  }

  function render() {
    const cfg = rel === "Custom" ? custom : RELEASES[rel];
    const S = scoreAll(cfg); const B = scoreAll(RELEASES["Release 1"]);
    $("tvq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tvq-custom").style.display = rel === "Custom" ? "block" : "none";
    const stat = (v, l, color) => `<div class="card"><div class="stat" style="color:var(--${color})">${v}</div><div class="small note">${l}</div></div>`;
    $("tvq-stats").innerHTML = stat(`${S.ok}<small> / ${J.length}</small>`, "journeys paid exactly right", S.ok === J.length ? "good" : "warn")
      + stat(S.wrongCredit, "journeys that credit the wrong partners", S.wrongCredit ? "bad" : "good")
      + stat(money(S.over), `overpaid in total (${money(S.under)} underpaid)`, S.over ? "bad" : "good")
      + stat(S.breaches, "sales whose commission went over the 30% pool", S.breaches ? "bad" : "good");
    if (rel === "Release 1") $("tvq-reg").textContent = "Release 1 is the baseline for regressions.";
    else {
      const fixed = S.rows.filter((x, i) => x.exact && !B.rows[i].exact).map((x) => x.jr.id), broke = S.rows.filter((x, i) => !x.exact && B.rows[i].exact).map((x) => x.jr.id);
      $("tvq-reg").textContent = `Against Release 1: journeys fixed ${fixed.join(", ") || "none"}; journeys broken ${broke.join(", ") || "none"}.`;
    }
    const names = Object.keys(S.batch).sort((a, b) => PARTNERS.indexOf(a) - PARTNERS.indexOf(b));
    const tg = names.reduce((a, w) => a + S.batch[w].got, 0), tw = names.reduce((a, w) => a + S.batch[w].want, 0);
    $("tvq-batch").innerHTML = `<div class="label">December payout batch</div><div class="tablewrap tvq-wrap"><table><thead><tr><th>Partner</th><th>Release</th><th>Correct</th></tr></thead><tbody>${names.map((w) => { const x = S.batch[w]; return `<tr><td>${esc(w)}</td><td class="mono">${money(x.got)}</td><td class="mono">${money(x.want)} ${x.got === x.want ? "" : `<span class="pill bad">${x.got > x.want ? "+" : ""}${money(x.got - x.want)}</span>`}</td></tr>`; }).join("")}<tr><td><b>Total</b></td><td class="mono"><b>${money(tg)}</b></td><td class="mono"><b>${money(tw)}</b></td></tr></tbody></table></div>`;
    const tags = [...new Set(J.flatMap((j) => j.tags))];
    $("tvq-tags").innerHTML = `<div class="label">Exact by hard case</div><div class="tablewrap tvq-wrap"><table><thead><tr><th>Hard case</th><th>Exact</th></tr></thead><tbody>${tags.map((t) => { const xs = S.rows.filter((x) => x.jr.tags.includes(t)); const n = xs.filter((x) => x.exact).length; return `<tr><td>${esc(t)}</td><td><span class="pill ${n === xs.length ? "good" : n ? "warn" : "bad"}">${n} / ${xs.length}</span></td></tr>`; }).join("")}</tbody></table></div>`;
    const onlyBad = $("tvq-filter").value === "bad";
    $("tvq-journeys").innerHTML = S.rows.filter((x) => !onlyBad || !x.exact).map((x) => {
      const why = [x.credit ? "wrong partners credited" : "", x.jOver ? `overpaid ${money(x.jOver)}` : "", x.jUnder ? `underpaid ${money(x.jUnder)}` : "", x.r.pool.length ? `${x.r.pool.map((p) => `${money(p.tot)} over the ${money(p.cap)} pool`).join(", ")}` : ""].filter(Boolean).join(" · ");
      return `<div class="case ${x.exact ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><strong>${x.jr.id} · ${esc(x.jr.title)}</strong><span class="pill ${x.exact ? "good" : "bad"}">${x.exact ? "exact" : esc(why)}</span></div><div class="meta">${esc(x.jr.cust)} · ${x.jr.tags.map(esc).join(", ")}</div>
        <ul class="small tvq-ev">${x.jr.events.map((e) => `<li><span class="mono">${e[1]}</span> ${evLine(e)}</li>`).join("")}</ul>${x.jr.note ? `<p class="note small" style="margin:4px 0">${esc(x.jr.note)}</p>` : ""}
        <div class="tvq-pair"><div><div class="label">Release ledger</div>${ledgerHtml(x.r.ledger)}</div><div><div class="label">Correct ledger (hand-marked)</div>${ledgerHtml(x.jr.gold)}</div></div></div>`;
    }).join("") || '<p class="note">Every journey is paid exactly right for this release.</p>';
  }
  function renderStatic() {
    $("tvq-custom").innerHTML = `<div class="label">Build your own release</div><div class="tvq-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tvq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tvq-rules").innerHTML = `<ul class="small" style="margin:0;padding-left:18px"><li>Credit: last click within ${RULE.windowDays} days before signup.</li><li>Seller earns ${RULE.sellerPct}% of each settled charge for ${RULE.months} months from the customer's first charge.</li><li>Each recruiter above earns half the level below, rounded half up to the cent; a level under ${money(RULE.minCents)} is not paid and stops the chain; the chain stays under a ${RULE.poolPct}% pool.</li><li>Recruiter chain: ${["dunmarrow", ...Object.values(RECRUITED_BY)].map(esc).join(" ← ")} (each recruited by the next).</li><li>A month's payout is sent on the 1st of the next month; a refund after payout is clawed back in the next batch.</li></ul><p class="note" style="margin:8px 0 0">Invented program rules for an invented product, as simplified placeholders.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("tvq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("tvq-filter").onchange = render;
    Object.keys(OPTIONS).forEach((k) => ($("tvq-c-" + k).onchange = () => { custom[k] = $("tvq-c-" + k).value; render(); }));
    render();
  });
})();
