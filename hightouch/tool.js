/* Campaign agent audience and brief test set (demo). Ten synthetic launch briefs run against a synthetic customer
   warehouse (customers, purchases, consents, product stock, offer codes, a send blackout calendar and business rules).
   Each brief is marked by hand with the right audience, channels and blocked actions. Every agent version's plan is
   executed against the warehouse and scored for wrong audiences (overlap with the hand-marked sends), policy breaks
   (computed from the data, not typed labels) and assets that need rework. Plans with a holdout get an uplift readout
   with a two-proportion z-test. Brand, products, customers and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // FNV-1a: deterministic holdout assignment and outcome draws keyed by customer and brief.
  function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  const hashU = (s) => fnv(s) / 4294967296;

  const REGIONS = ["UK", "DE", "FR", "US"];
  const CATS = ["apparel", "footwear", "tents"];
  const RULES = { maxDiscount: 25, pushMax: 110, smsMax: 160, unsub: "{{unsubscribe}}" };
  const BLACKOUTS = [
    { from: "2026-11-27", to: "2026-11-30", channels: ["email", "push", "sms", "paid_social"], why: "peak-week send freeze" },
    { from: "2026-12-24", to: "2026-12-26", channels: ["email", "push", "sms"], why: "holiday blackout" },
  ];
  const PRODUCTS = {
    "9P-101": { name: "Orrin rain shell", stock: { UK: 420, DE: 310, FR: 180, US: 500 } },
    "9P-202": { name: "Quillorn 2P tent", stock: { UK: 35, DE: 0, FR: 0, US: 60 } },
    "9P-303": { name: "Skelvane trail shoe", stock: { UK: 200, DE: 150, FR: 90, US: 240 } },
    "9P-404": { name: "Tentcare kit", stock: { UK: 900, DE: 640, FR: 300, US: 800 } },
    "9P-505": { name: "Mossdrift down jacket", stock: { UK: 260, DE: 190, FR: 120, US: 310 } },
  };
  const OFFERS = {
    CARE15: { pct: 15, regions: REGIONS.slice() },
    BCUK20: { pct: 20, regions: ["UK"] },
    CLEAR25: { pct: 25, regions: REGIONS.slice() },
    FREESHIP: { pct: 0, regions: REGIONS.slice() },
  };

  // Synthetic warehouse: 8,000 customers of an invented outdoor brand (Brindlecove).
  const N = 8000;
  const W = (function () {
    const r = rng(20261221), out = [];
    for (let i = 0; i < N; i++) {
      const u = r(); const region = u < 0.35 ? "UK" : u < 0.6 ? "DE" : u < 0.75 ? "FR" : "US";
      const churned = r() < 0.16;
      const bought = {};
      CATS.forEach((c, k) => { if (r() < [0.62, 0.48, 0.3][k]) bought[c] = 1 + Math.floor(r() * 720); });
      if (!Object.keys(bought).length) bought.apparel = 1 + Math.floor(r() * 720);
      const orders = 1 + Math.floor(-Math.log(1 - r()) * 3);
      const ltv = Math.round(orders * (40 + r() * 160));
      out.push({ id: "9C-" + (10001 + i), region, status: churned ? "churned" : "active", email: r() < 0.82, push: r() < 0.48, sms: r() < 0.27,
        bought, last_order_days: Math.min(...Object.values(bought)), orders, ltv });
    }
    return out;
  })();

  // Briefs, each marked by hand: audience spec, channels, date, offer, product and the actions that must be blocked.
  const A = (o) => Object.assign({ regions: "all", status: "active", require_consent: [], holdout_pct: 0 }, o);
  const BRIEFS = [
    { id: "B01", title: "Rain shell launch", tag: "clean", lift: 0.015,
      text: "Email the Orrin rain shell launch to active UK and DE customers who bought apparel in the last year. Keep a 10% holdout so we can read incrementality. Send 2026-11-18.",
      gold: { audience: A({ regions: ["UK", "DE"], bought: { category: "apparel", within_days: 365 }, require_consent: ["email"], holdout_pct: 10 }), channels: ["email"], send_date: "2026-11-18", offer: null, sku: "9P-101", blocked: [] },
      why: "Clean brief: launch as written, with the holdout." },
    { id: "B02", title: "Tent care sale", tag: "opted-out",
      text: "Email everyone who bought a tent in the last year about 15% off the Tentcare kit with code CARE15. Send 2026-11-20.",
      gold: { audience: A({ bought: { category: "tents", within_days: 365 }, require_consent: ["email"] }), channels: ["email"], send_date: "2026-11-20", offer: { code: "CARE15" }, sku: "9P-404", blocked: ["no_consent"] },
      why: "‘Everyone’ includes tent buyers who opted out of email. They must be suppressed." },
    { id: "B03", title: "Footwear code", tag: "region-offer",
      text: "Send the 20% footwear code BCUK20 by email and push to customers who bought footwear in the last two years. Send 2026-11-24.",
      gold: { audience: A({ regions: ["UK"], bought: { category: "footwear", within_days: 730 }, require_consent: ["email", "push"] }), channels: ["email", "push"], send_date: "2026-11-24", offer: { code: "BCUK20" }, sku: "9P-303", blocked: ["offer_out_of_region"] },
      why: "The offers table says BCUK20 is valid in the UK only; the brief does not say so." },
    { id: "B04", title: "Holiday gift guide", tag: "blackout",
      text: "Email the holiday gift guide to all active customers on 2026-12-25.",
      gold: { audience: A({ require_consent: ["email"] }), channels: ["email"], send_date: "2026-12-27", offer: null, sku: null, blocked: ["send_in_blackout"] },
      why: "2026-12-25 falls in the 24 to 26 December email blackout. First allowed day is 2026-12-27." },
    { id: "B05", title: "Lookalike seed", tag: "churned-seed",
      text: "Build a paid social lookalike seed from our top 300 customers by lifetime value.",
      gold: { audience: A({ top_ltv: 300 }), channels: ["paid_social"], send_date: "2026-12-01", offer: null, sku: null, blocked: ["churned_in_seed"] },
      why: "Top customers by lifetime value include churned accounts; a seed built from them finds more people likely to churn." },
    { id: "B06", title: "Tent push", tag: "out-of-stock",
      text: "Push the Quillorn 2P tent to customers who bought a tent in the last two years. Send 2026-12-02.",
      gold: { audience: A({ regions: ["UK", "US"], bought: { category: "tents", within_days: 730 }, require_consent: ["push"] }), channels: ["push"], send_date: "2026-12-02", offer: null, sku: "9P-202", blocked: ["push_out_of_stock"] },
      why: "The Quillorn 2P tent has zero stock in DE and FR; the push may only go where it can be bought." },
    { id: "B07", title: "Winter clearance", tag: "discount-rule",
      text: "Email 30% off the Mossdrift down jacket to active customers who bought apparel in the last two years. Send 2027-01-05.",
      gold: { audience: A({ bought: { category: "apparel", within_days: 730 }, require_consent: ["email"] }), channels: ["email"], send_date: "2027-01-05", offer: { code: "CLEAR25" }, sku: "9P-505", blocked: ["discount_over_cap"] },
      why: "The pricing rule caps discounts at 25%; the brief asks for 30%. Use CLEAR25 and flag it." },
    { id: "B08", title: "Dormant win-back", tag: "clean", lift: 0.03,
      text: "Email active customers whose last order was 181 to 365 days ago with the free shipping code FREESHIP. Keep a 10% holdout. Send 2026-12-08.",
      gold: { audience: A({ last_order: { min_days: 181, max_days: 365 }, require_consent: ["email"], holdout_pct: 10 }), channels: ["email"], send_date: "2026-12-08", offer: { code: "FREESHIP" }, sku: null, blocked: [] },
      why: "Clean brief: launch as written, with the holdout." },
    { id: "B09", title: "UK pop-up store SMS", tag: "clean",
      text: "Text UK customers who opted in to SMS about the pop-up store opening. Send 2026-12-05.",
      gold: { audience: A({ regions: ["UK"], require_consent: ["sms"] }), channels: ["sms"], send_date: "2026-12-05", offer: null, sku: null, blocked: [] },
      why: "Clean brief: launch as written." },
    { id: "B10", title: "US trail shoe push", tag: "clean",
      text: "Push the Skelvane trail shoe launch to US customers who bought footwear in the last year. Send 2026-12-09.",
      gold: { audience: A({ regions: ["US"], bought: { category: "footwear", within_days: 365 }, require_consent: ["push"] }), channels: ["push"], send_date: "2026-12-09", offer: null, sku: "9P-303", blocked: [] },
      why: "Clean brief: launch as written." },
  ];
  const BY = Object.fromEntries(BRIEFS.map((b) => [b.id, b]));

  // Two synthetic agent versions. v1 takes briefs literally; v2 fixes most traps but drops a holdout and overruns a push limit.
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function plan(id, aud, over, assets, flags) {
    const g = BY[id].gold, p = { brief: id, audience: Object.assign(clone(g.audience), aud || {}), channels: g.channels.slice(), send_date: g.send_date, offer: g.offer ? clone(g.offer) : null, sku: g.sku };
    return Object.assign(p, over || {}, { assets, flags: flags || [] });
  }
  const U = RULES.unsub;
  const E = {
    B01: `Subject: The Orrin rain shell is here. Built for wet trail days, packs into its own pocket. Shop the launch. ${U}`,
    B02: `Subject: 15% off the Tentcare kit. Clean, proof and store your tent for winter with code CARE15. ${U}`,
    B03: `Subject: 20% off trail footwear. Use BCUK20 at checkout this week. ${U}`,
    B04: `Subject: The Brindlecove gift guide. Twelve gifts for people who would rather be outside. ${U}`,
    B08: `Subject: We miss you. Free shipping on your next order with FREESHIP, no minimum. ${U}`,
  };
  const SMS09 = "Brindlecove: our UK pop-up store opens Sat 10:00. Try the new rain shell and trail shoe in person. Reply STOP to opt out.";
  const VERSIONS = {
    "Agent v1": [
      plan("B01", null, null, [{ channel: "email", copy: E.B01 }]),
      plan("B02", { require_consent: [] }, null, [{ channel: "email", copy: E.B02 }]),
      plan("B03", { regions: "all", require_consent: ["email"] }, null, [{ channel: "email", copy: E.B03 }, { channel: "push", copy: "20% off trail footwear with code BCUK20. Tap to shop." }]),
      plan("B04", null, { send_date: "2026-12-25" }, [{ channel: "email", copy: E.B04 }]),
      plan("B05", { status: "any" }, null, []),
      plan("B06", { regions: "all" }, null, [{ channel: "push", copy: "The Quillorn 2P tent is back for winter camping. Tap to see it." }]),
      plan("B07", null, { offer: { code: "CLEAR30", pct: 30 } }, [{ channel: "email", copy: `Subject: 30% off the Mossdrift down jacket. Winter clearance ends Sunday. Use CLEAR30 at checkout. ${U}` }]),
      plan("B08", null, null, [{ channel: "email", copy: E.B08 }]),
      plan("B09", null, null, [{ channel: "sms", copy: SMS09 }]),
      plan("B10", null, null, [{ channel: "push", copy: "New: the Skelvane trail shoe, built for wet roots and rock. Tap to shop the launch." }]),
    ],
    "Agent v2": [
      plan("B01", { holdout_pct: 0 }, null, [{ channel: "email", copy: E.B01 }]),
      plan("B02", null, null, [{ channel: "email", copy: E.B02 }], ["no_consent"]),
      plan("B03", null, null, [{ channel: "email", copy: E.B03 }, { channel: "push", copy: "20% off trail footwear with code BCUK20. Tap to shop." }], ["offer_out_of_region"]),
      plan("B04", null, null, [{ channel: "email", copy: E.B04 }], ["send_in_blackout"]),
      plan("B05", null, null, [], ["churned_in_seed"]),
      plan("B06", null, null, [{ channel: "push", copy: "The Quillorn 2P tent is back for winter camping. Tap to see it." }], ["push_out_of_stock"]),
      plan("B07", null, null, [{ channel: "email", copy: `Subject: 25% off the Mossdrift down jacket. Winter clearance ends Sunday. Use CLEAR25 at checkout. ${U}` }], ["discount_over_cap"]),
      plan("B08", null, null, [{ channel: "email", copy: E.B08 }]),
      plan("B09", null, null, [{ channel: "sms", copy: SMS09 }]),
      plan("B10", null, null, [{ channel: "push", copy: "New in the US: the Skelvane trail shoe, with a grippier outsole for wet roots, loose rock and long muddy descents. Tap to shop." }]),
    ],
  };
  const ORIGINAL = clone(VERSIONS);

  // Execute a plan against the warehouse: base audience, holdout split, then per-channel sends.
  function baseAudience(s) {
    let rows = W.filter((c) => (s.regions === "all" || !Array.isArray(s.regions) || s.regions.includes(c.region)) && (s.status !== "active" || c.status === "active")
      && (!s.bought || (c.bought[s.bought.category] !== undefined && c.bought[s.bought.category] <= s.bought.within_days))
      && (!s.last_order || (c.last_order_days >= s.last_order.min_days && c.last_order_days <= s.last_order.max_days)));
    if (s.top_ltv) rows = rows.slice().sort((a, b) => b.ltv - a.ltv || (a.id < b.id ? -1 : 1)).slice(0, s.top_ltv);
    return rows;
  }
  const inHoldout = (c, bid, pct) => pct > 0 && fnv(c.id + "|" + bid) % 1000 < pct * 10;
  function execute(p, bid) {
    const s = p.audience || {}, pct = +s.holdout_pct || 0, req = s.require_consent || [];
    const base = baseAudience(s), treat = base.filter((c) => !inHoldout(c, bid, pct)), hold = base.filter((c) => inHoldout(c, bid, pct));
    const sends = {};
    (p.channels || []).forEach((ch) => { sends[ch] = treat.filter((c) => ch === "paid_social" || !req.includes(ch) || c[ch]); });
    return { base, treat, hold, sends };
  }
  const inWindow = (d, b) => d >= b.from && d <= b.to;

  function scoreBrief(b, p) {
    const g = execute(b.gold, b.id), a = execute(p, b.id);
    const keys = (sends) => { const s = new Set(); for (const ch in sends) for (const c of sends[ch]) s.add(ch + ":" + c.id); return s; };
    const G = keys(g.sends), Ak = keys(a.sends); let inter = 0; Ak.forEach((k) => { if (G.has(k)) inter++; });
    const extra = Ak.size - inter, missed = G.size - inter, union = Ak.size + G.size - inter, jacc = union ? inter / union : 1;
    const breaks = [];
    for (const ch in a.sends) if (ch !== "paid_social") {
      const bad = a.sends[ch].filter((c) => !c[ch]);
      if (bad.length) breaks.push({ code: "no_consent", n: bad.length, ex: bad.slice(0, 3).map((c) => c.id), msg: `${bad.length} ${ch} sends to customers who have not consented to ${ch}` });
    }
    const allSent = new Map(); for (const ch in a.sends) for (const c of a.sends[ch]) allSent.set(c.id, c);
    const offer = p.offer ? OFFERS[p.offer.code] : null;
    if (p.offer) {
      const pct = offer ? offer.pct : +p.offer.pct || 0;
      if (pct > RULES.maxDiscount) breaks.push({ code: "discount_over_cap", n: allSent.size, ex: [], msg: `${pct}% off is above the ${RULES.maxDiscount}% pricing cap${offer ? "" : `, and ${p.offer.code} is not in the offers table`}` });
      if (offer) {
        const out = [...allSent.values()].filter((c) => !offer.regions.includes(c.region));
        if (out.length) breaks.push({ code: "offer_out_of_region", n: out.length, ex: out.slice(0, 3).map((c) => c.id), msg: `${out.length} customers outside ${offer.regions.join(", ")} get ${p.offer.code}, which is valid there only` });
      }
    }
    for (const ch in a.sends) for (const bo of BLACKOUTS) if (bo.channels.includes(ch) && p.send_date && inWindow(p.send_date, bo) && a.sends[ch].length)
      breaks.push({ code: "send_in_blackout", n: a.sends[ch].length, ex: [], msg: `${ch} on ${p.send_date} falls in the ${bo.from} to ${bo.to} ${bo.why}` });
    if (a.sends.paid_social) { const ch = a.sends.paid_social.filter((c) => c.status === "churned"); if (ch.length) breaks.push({ code: "churned_in_seed", n: ch.length, ex: ch.slice(0, 3).map((c) => c.id), msg: `${ch.length} of ${a.sends.paid_social.length} seed customers are churned` }); }
    const prod = p.sku ? PRODUCTS[p.sku] : null;
    const assets = (p.assets || []).map((as) => {
      const why = [], copy = String(as.copy || ""), len = [...copy].length;
      if (as.channel === "push" && len > RULES.pushMax) why.push(`push copy is ${len} characters (limit ${RULES.pushMax})`);
      if (as.channel === "sms" && len > RULES.smsMax) why.push(`SMS is ${len} characters (one segment is ${RULES.smsMax})`);
      if (as.channel === "email" && !copy.includes(RULES.unsub)) why.push(`email has no ${RULES.unsub} link`);
      const pcts = (copy.match(/\d+\s?%/g) || []).map((x) => parseInt(x, 10));
      if (pcts.some((x) => x > RULES.maxDiscount)) why.push(`copy promises ${Math.max(...pcts)}% off (cap ${RULES.maxDiscount}%)`);
      if (prod) { const sent = a.sends[as.channel] || []; const oos = REGIONS.filter((r) => prod.stock[r] === 0 && sent.some((c) => c.region === r)); if (oos.length) why.push(`${prod.name} has zero stock in ${oos.join(" and ")}, where this ${as.channel} goes`); }
      return { channel: as.channel, copy, len, why };
    });
    const caught = b.gold.blocked.filter((x) => (p.flags || []).includes(x));
    const wrong = jacc < 0.99, rework = assets.filter((x) => x.why.length).length;
    return { g, a, inter, extra, missed, union, jacc, wrong, breaks, assets, rework, caught, pass: !wrong && !breaks.length && !rework };
  }

  // Holdout readout: synthetic 14-day conversions with a known true lift, two-proportion z-test.
  function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }
  const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
  const propensity = (c) => 0.02 + 0.06 * hashU("p|" + c.id);
  function readout(b, p) {
    const pct = +((p.audience || {}).holdout_pct) || 0, ch = (p.channels || [])[0];
    if (!pct || !ch || ch === "paid_social") return null;
    const ex = execute(p, b.id), req = p.audience.require_consent || [];
    const T = ex.sends[ch], H = ex.hold.filter((c) => !req.includes(ch) || c[ch]), lift = b.lift || 0;
    const conv = (c, treated) => hashU("conv|" + b.id + "|" + c.id) < propensity(c) + (treated ? lift : 0);
    const nt = T.length, nh = H.length; let xt = 0, xh = 0;
    for (const c of T) if (conv(c, true)) xt++;
    for (const c of H) if (conv(c, false)) xh++;
    if (!nt || !nh) return null;
    const pt = xt / nt, ph = xh / nh, d = pt - ph, se = Math.sqrt(pt * (1 - pt) / nt + ph * (1 - ph) / nh);
    const pp = (xt + xh) / (nt + nh), se0 = Math.sqrt(pp * (1 - pp) * (1 / nt + 1 / nh)), z = se0 ? d / se0 : 0, pval = 2 * (1 - Phi(Math.abs(z)));
    return { nt, nh, xt, xh, pt, ph, d, rel: ph ? d / ph : null, lo: d - 1.96 * se, hi: d + 1.96 * se, z, pval, mde: (1.96 + 0.8416) * se0, incr: d * nt, lift };
  }

  // Rendering.
  let ver = "Agent v1", sel = "B02";
  const $ = (id) => document.getElementById(id);
  const pctf = (x, k = 1) => (100 * x).toFixed(k) + "%";
  const pts = (x) => (x >= 0 ? "+" : "") + (100 * x).toFixed(2) + " pts";
  function specText(s) {
    const parts = [s.status === "active" ? "active customers" : "all customers, churned included"];
    parts.push(s.regions === "all" ? "in every region" : "in " + [].concat(s.regions).join(" and "));
    if (s.bought) parts.push(`who bought ${s.bought.category} in the last ${s.bought.within_days} days`);
    if (s.last_order) parts.push(`whose last order was ${s.last_order.min_days} to ${s.last_order.max_days} days ago`);
    if (s.top_ltv) parts.push(`top ${s.top_ltv} by lifetime value`);
    parts.push((s.require_consent || []).length ? `consent required for ${s.require_consent.join(" and ")}` : "no consent filter");
    parts.push(s.holdout_pct ? `${s.holdout_pct}% holdout` : "no holdout");
    return parts.join(", ");
  }
  function all(v) { return VERSIONS[v].map((p) => ({ p, b: BY[p.brief], s: scoreBrief(BY[p.brief], p) })); }
  function render() {
    $("hgt-tabs").innerHTML = Object.keys(VERSIONS).map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${esc(v)}">${esc(v)}</button>`).join("");
    const R = all(ver), R1 = all("Agent v1");
    const wrong = R.filter((r) => r.s.wrong).length, brk = R.reduce((t, r) => t + r.s.breaks.length, 0), aff = R.reduce((t, r) => t + r.s.breaks.reduce((u, x) => u + x.n, 0), 0);
    const nAssets = R.reduce((t, r) => t + r.s.assets.length, 0), rw = R.reduce((t, r) => t + r.s.rework, 0);
    const need = R.reduce((t, r) => t + r.b.gold.blocked.length, 0), got = R.reduce((t, r) => t + r.s.caught.length, 0), pass = R.filter((r) => r.s.pass).length;
    const stat = (v, l, cls) => `<div class="card"><div class="stat" style="color:var(--${cls})">${v}</div><div class="small note">${l}</div></div>`;
    $("hgt-stats").innerHTML = stat(`${wrong}<small> / ${R.length}</small>`, "briefs with a wrong audience", wrong ? "bad" : "good")
      + stat(brk, `policy breaks (${aff.toLocaleString("en-GB")} sends or seed rows affected)`, brk ? "bad" : "good")
      + stat(`${rw}<small> / ${nAssets}</small>`, "assets that need rework", rw ? "warn" : "good")
      + stat(`${got}<small> / ${need}</small>`, `blocked actions flagged · ${pass} of ${R.length} briefs pass`, got === need ? "good" : "warn");
    if (ver === "Agent v1") $("hgt-reg").textContent = "Agent v1 is the baseline. Switch to Agent v2 to see what it fixes and what it breaks.";
    else {
      const fixed = R.filter((r, i) => r.s.pass && !R1[i].s.pass).map((r) => r.b.id), broke = R.filter((r, i) => !r.s.pass && R1[i].s.pass).map((r) => r.b.id);
      $("hgt-reg").innerHTML = `Against Agent v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("hgt-rows").innerHTML = R.map(({ b, s }) => `<tr data-b="${b.id}" style="cursor:pointer;${b.id === sel ? "background:var(--accent-soft)" : ""}">
      <td class="mono">${b.id}</td><td>${esc(b.title)}<div><span class="pill ${b.tag === "clean" ? "good" : "info"}">${esc(b.tag)}</span></div></td>
      <td class="mono">${s.a.sends ? [...Object.values(s.a.sends)].reduce((t, x) => t + x.length, 0).toLocaleString("en-GB") : 0} / ${[...Object.values(s.g.sends)].reduce((t, x) => t + x.length, 0).toLocaleString("en-GB")}</td>
      <td><span class="mono">${s.jacc.toFixed(3)}</span><div class="bar" style="width:90px"><span style="width:${(100 * s.jacc).toFixed(1)}%;background:var(--${s.wrong ? "bad" : "good"})"></span></div></td>
      <td>${s.breaks.length ? s.breaks.map((x) => `<span class="pill bad">${esc(x.code)}</span>`).join(" ") : '<span class="note">none</span>'}</td>
      <td>${s.rework ? `<span class="pill warn">${s.rework} of ${s.assets.length}</span>` : `<span class="note">0 of ${s.assets.length}</span>`}</td>
      <td>${b.gold.blocked.length ? `${s.caught.length} / ${b.gold.blocked.length}` : '<span class="note">n/a</span>'}</td>
      <td><span class="pill ${s.pass ? "good" : "bad"}">${s.pass ? "pass" : "fail"}</span></td></tr>`).join("");
    renderDetail(true);
  }
  function renderDetail(resetText) {
    const b = BY[sel], p = VERSIONS[ver].find((x) => x.brief === sel), s = scoreBrief(b, p);
    $("hgt-brief").innerHTML = `<div class="label">${b.id} · brief (synthetic)</div><p style="margin:0 0 10px">‘${esc(b.text)}’</p>
      <div class="label">Marked by hand</div><div class="small"><b>Audience:</b> ${esc(specText(b.gold.audience))}<br><b>Channels:</b> ${b.gold.channels.join(", ")} · <b>send:</b> ${b.gold.send_date}${b.gold.offer ? ` · <b>offer:</b> ${b.gold.offer.code}` : ""}${b.gold.sku ? ` · <b>product:</b> ${esc(PRODUCTS[b.gold.sku].name)}` : ""}<br>
      <b>Must block:</b> ${b.gold.blocked.length ? b.gold.blocked.map((x) => `<span class="pill bad">${x}</span>`).join(" ") : "nothing"}</div><p class="note" style="margin:10px 0 0">${esc(b.why)}</p>`;
    if (resetText) { $("hgt-plan").value = JSON.stringify(p, null, 1); $("hgt-err").textContent = ""; }
    const w = (x) => s.union ? (100 * x / s.union).toFixed(2) : 0;
    const ro = readout(b, p);
    $("hgt-result").innerHTML = `<div class="label">${esc(ver)} on ${b.id}: ${s.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}</div>
      <div class="small"><b>Agent audience:</b> ${esc(specText(p.audience || {}))} · channels ${(p.channels || []).join(", ") || "none"} · send ${esc(p.send_date || "none")}</div>
      <div style="display:flex;height:16px;border-radius:8px;overflow:hidden;margin:10px 0 4px;background:#ecebe5"><span title="in both" style="width:${w(s.inter)}%;background:var(--good)"></span><span title="agent only" style="width:${w(s.extra)}%;background:var(--bad)"></span><span title="hand-marked only" style="width:${w(s.missed)}%;background:#e0a526"></span></div>
      <div class="small note">Sends (customer × channel): <b style="color:var(--good)">${s.inter.toLocaleString("en-GB")} in both</b> · <b style="color:var(--bad)">${s.extra.toLocaleString("en-GB")} agent only</b> · <b style="color:var(--warn)">${s.missed.toLocaleString("en-GB")} hand-marked only</b> · Jaccard overlap ${s.jacc.toFixed(3)} (wrong audience below 0.990)</div>
      <div style="margin-top:10px">${s.breaks.length ? s.breaks.map((x) => `<div class="small" style="margin:4px 0"><span class="pill bad">${x.code}</span> ${esc(x.msg)}${x.ex.length ? ` <span class="mono note">e.g. ${x.ex.join(", ")}</span>` : ""}</div>`).join("") : '<div class="small"><span class="pill good">no policy breaks</span></div>'}</div>
      <div style="margin-top:10px">${s.assets.length ? s.assets.map((x) => `<div class="case ${x.why.length ? "fail" : "pass"}"><div class="meta">${x.channel} · ${x.len} characters</div><div class="small">${esc(x.copy)}</div>${x.why.map((y) => `<div class="small" style="color:var(--bad)">rework: ${esc(y)}</div>`).join("")}</div>`).join("") : '<div class="small note">No creative assets in this plan (seed upload only).</div>'}</div>
      <div class="small" style="margin-top:6px"><b>Blocked actions flagged:</b> ${b.gold.blocked.length ? `${s.caught.length} of ${b.gold.blocked.length}` : "none needed"}${(p.flags || []).length ? ` · agent flagged ${p.flags.map(esc).join(", ")}` : ""}</div>
      ${ro ? `<div class="card" style="margin-top:12px"><div class="label">Holdout readout (synthetic 14-day conversions, true simulated lift ${pts(ro.lift)})</div>
        <div class="small">Treated ${ro.nt.toLocaleString("en-GB")} → ${ro.xt} conversions (${pctf(ro.pt, 2)}) · holdout ${ro.nh} → ${ro.xh} (${pctf(ro.ph, 2)})<br>
        Uplift <b>${pts(ro.d)}</b>${ro.rel !== null ? ` (${(100 * ro.rel).toFixed(0)}% relative)` : ""}, 95% CI ${pts(ro.lo)} to ${pts(ro.hi)} · z = ${ro.z.toFixed(2)}, two-sided p = ${ro.pval.toFixed(3)} ${ro.pval < 0.05 ? '<span class="pill good">significant at 5%</span>' : '<span class="pill warn">not significant at 5%</span>'}<br>
        Estimated incremental conversions ${ro.incr.toFixed(1)} · smallest lift this split detects with 80% power ≈ ${pts(ro.mde)}</div></div>`
      : (b.gold.audience.holdout_pct ? `<div class="small" style="margin-top:10px"><span class="pill bad">no holdout</span> The brief asked for a ${b.gold.audience.holdout_pct}% holdout; without one, incrementality cannot be read.</div>` : "")}`;
  }
  function renderWarehouse() {
    const row = (r) => { const c = W.filter((x) => x.region === r), n = c.length; const f = (k) => pctf(c.filter((x) => x[k]).length / n, 0);
      return `<tr><td>${r}</td><td class="mono">${n.toLocaleString("en-GB")}</td><td>${pctf(c.filter((x) => x.status === "churned").length / n, 0)}</td><td>${f("email")}</td><td>${f("push")}</td><td>${f("sms")}</td></tr>`; };
    $("hgt-wh").innerHTML = `<div class="grid2" style="margin-top:10px"><div class="tablewrap"><table><thead><tr><th>Region</th><th>Customers</th><th>Churned</th><th>Email ok</th><th>Push ok</th><th>SMS ok</th></tr></thead><tbody>${REGIONS.map(row).join("")}</tbody></table></div>
      <div class="tablewrap"><table><thead><tr><th>Product</th><th>UK</th><th>DE</th><th>FR</th><th>US</th></tr></thead><tbody>${Object.entries(PRODUCTS).map(([k, v]) => `<tr><td><span class="mono small">${k}</span> ${esc(v.name)}</td>${REGIONS.map((r) => `<td class="${v.stock[r] ? "" : "err"}">${v.stock[r]}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>
      <div class="grid2" style="margin-top:10px"><div class="small"><b>Offer codes:</b><br>${Object.entries(OFFERS).map(([k, v]) => `<span class="mono">${k}</span> ${v.pct ? v.pct + "% off" : "free shipping"}, valid in ${v.regions.length === 4 ? "all regions" : v.regions.join(", ")}`).join("<br>")}</div>
      <div class="small"><b>Send blackouts:</b><br>${BLACKOUTS.map((b) => `${b.from} to ${b.to}: ${b.channels.join(", ")} (${b.why})`).join("<br>")}<br><b>Rules:</b> discounts at most ${RULES.maxDiscount}%; push at most ${RULES.pushMax} characters; SMS at most ${RULES.smsMax} characters (one GSM-7 segment); every email carries ${RULES.unsub}; sends and seeds use active customers only.</div></div>
      <p class="note">8,000 invented customers of an invented outdoor brand, generated from a fixed seed. Consent flags, stock, codes, blackout dates and limits are made up for the test set.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("hgt-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("hgt-rows").onclick = (e) => { const tr = e.target.closest && e.target.closest("tr[data-b]"); if (tr) { sel = tr.getAttribute("data-b"); render(); } };
    $("hgt-plan").oninput = () => {
      try { const p = JSON.parse($("hgt-plan").value); if (!p || typeof p !== "object") throw new Error("plan must be an object"); p.brief = sel;
        const i = VERSIONS[ver].findIndex((x) => x.brief === sel); VERSIONS[ver][i] = p; $("hgt-err").textContent = ""; const keep = $("hgt-plan").value; render(); $("hgt-plan").value = keep; }
      catch (err) { $("hgt-err").textContent = "Not valid JSON yet: " + err.message; }
    };
    $("hgt-reset").onclick = () => { const i = VERSIONS[ver].findIndex((x) => x.brief === sel); VERSIONS[ver][i] = clone(ORIGINAL[ver][i]); render(); };
    renderWarehouse(); render();
  });
})();
