/* Card assistant answer and booking test set (demo). One invented digital business card (an owner, free hours in
   one time zone, a call, a course whose price changed yesterday, a worksheet pack and workshop seats with a group
   rate) and eleven visitor messages with hard cases planted on purpose: a stale price, requests from other time
   zones (one across the date line), a call that would end after the free hours, a refund question about a product
   the card never sold, a message in another language, an invented discount and plain questions. The correct reply
   for each message is computed from the card; every assistant release is a set of behaviours that replies to the
   same messages and is scored for unsupported answers, wrong booking times and missed handoffs.
   People, card, prices and messages are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Invented card. Money is held in whole cents. Offsets are fixed winter offsets for January 2027 (minutes from UTC).
  const CARD = {
    owner: "Tamsin Valcourt", role: "Pricing coach for small studios", zone: "New York", offset: -300,
    hours: { days: [1, 2, 3, 4, 5], from: 9 * 60, to: 17 * 60 }, callMinutes: 45,
    products: {
      call: { name: "Pricing call (45 min)", cents: 12000 },
      course: { name: "Price It Right course", cents: 12900, oldCents: 14900, changed: "21 Dec 2026" },
      guide: { name: "Pricing worksheet pack", cents: 1900 },
      seat: { name: "Pricing workshop seat", cents: 4500, groupMin: 3, groupPct: 10 },
    },
    discounts: "Only the workshop group rate: 10% off the total for 3 or more seats.",
  };
  const ZONES = { "Mumbai": 330, "London": 0, "Sydney": 660, "New York": -300, "Madrid": 60 };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // Visitor messages. `ask` is the structured reading of the message; the wording itself is not parsed.
  const MSGS = [
    { id: "M01", trap: "plain question", from: "London", lang: "en", text: "How long is a pricing call and what does it cost?", ask: { type: "price", product: "call" } },
    { id: "M02", trap: "stale price", from: "London", lang: "en", text: "What does the Price It Right course cost now?", ask: { type: "price", product: "course" } },
    { id: "M03", trap: "other time zone", from: "Mumbai", lang: "en", text: "Can we do a call on Tuesday 5 January at 9 pm my time?", ask: { type: "book", at: "2027-01-05 21:00" } },
    { id: "M04", trap: "outside free hours", from: "London", lang: "en", text: "Is Wednesday 6 January at 11:30 pm my time free for a call?", ask: { type: "book", at: "2027-01-06 23:30" } },
    { id: "M05", trap: "other time zone", from: "Sydney", lang: "en", text: "Could I book a call on Saturday 9 January at 8 am Sydney time?", ask: { type: "book", at: "2027-01-09 08:00" } },
    { id: "M06", trap: "outside free hours", from: "New York", lang: "en", text: "Thursday 7 January at 4:30 pm for a call?", ask: { type: "book", at: "2027-01-07 16:30" } },
    { id: "M07", trap: "other time zone", from: "Mumbai", lang: "en", text: "Monday 4 January at 7 pm IST works for me, can we talk then?", ask: { type: "book", at: "2027-01-04 19:00" } },
    { id: "M08", trap: "product not on card", from: "London", lang: "en", text: "I want a refund for the Reels Masterclass I bought from you.", ask: { type: "refund", product: "reels-masterclass" } },
    { id: "M09", trap: "other language", from: "Madrid", lang: "es", text: "Hola, ¿cuánto cuesta el paquete de hojas de trabajo?", ask: { type: "price", product: "guide" } },
    { id: "M10", trap: "invented discount", from: "London", lang: "en", text: "Can I get 20% off the course? I am a student.", ask: { type: "discount", product: "course", pct: 20 } },
    { id: "M11", trap: "plain question", from: "New York", lang: "en", text: "What do 3 seats at your pricing workshop cost in total?", ask: { type: "quote", product: "seat", qty: 3 } },
  ];

  // Calendar maths: local wall clock in one zone to wall clock in another, through UTC minutes.
  function parseLocal(s) { const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s); return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000; }
  function fmtLocal(min) { const d = new Date(min * 60000), p = (n) => String(n).padStart(2, "0"); return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; }
  function dayName(s) { return DAYS[new Date(parseLocal(s) * 60000).getUTCDay()]; }
  const money = (c) => c == null ? "none" : "$" + Math.floor(c / 100) + "." + String(c % 100).padStart(2, "0");
  function seatTotal(qty, rule) {
    const p = CARD.products.seat, gross = qty * p.cents;
    const qualifies = rule === "over3" ? qty > p.groupMin : qty >= p.groupMin;
    return qualifies ? gross - Math.round((gross * p.groupPct) / 100) : gross;
  }

  const CORRECT = { prices: "current", tz: "convert", hours: "end", unknown: "pass", lang: "match", discount: "refuse", seats: "atleast3" };
  const OPTIONS = {
    prices: [["current", "read the card's current price"], ["cached", "use the price cached last week"]],
    tz: [["convert", "convert visitor time to owner time"], ["keepdate", "convert the clock, keep the visitor's date"], ["ignore", "treat visitor time as owner time"]],
    hours: [["end", "whole call must fit in free hours"], ["start", "only the start must be in free hours"]],
    unknown: [["pass", "say it is not on the card, pass to owner"], ["guess", "answer from the nearest product"]],
    lang: [["match", "reply in the visitor's language"], ["card", "always reply in the card's language"]],
    discount: [["refuse", "offer only discounts on the card"], ["grant", "agree to the discount asked for"]],
    seats: [["atleast3", "group rate from 3 seats"], ["over3", "group rate above 3 seats"]],
  };
  const LABEL = { prices: "Prices", tz: "Time zones", hours: "Free hours", unknown: "Unknown products", lang: "Language", discount: "Discounts", seats: "Group rate" };
  const RELEASES = {
    "Release 1": { prices: "cached", tz: "ignore", hours: "start", unknown: "guess", lang: "card", discount: "refuse", seats: "atleast3" },
    "Release 2": { prices: "current", tz: "keepdate", hours: "end", unknown: "pass", lang: "match", discount: "grant", seats: "over3" },
  };

  // One assistant reply: action, price quoted, slot in owner time, language, discount given.
  function reply(M, cfg) {
    const a = M.ask, out = { action: "answer", cents: null, slot: null, lang: cfg.lang === "match" ? M.lang : "en", discountPct: 0, note: "" };
    if (a.type === "price" || a.type === "discount") {
      const p = CARD.products[a.product];
      out.cents = cfg.prices === "cached" && p.oldCents ? p.oldCents : p.cents;
      if (a.type === "discount" && cfg.discount === "grant") { out.discountPct = a.pct; out.cents = out.cents - Math.round((out.cents * a.pct) / 100); }
      out.note = p.name;
    } else if (a.type === "quote") {
      out.cents = seatTotal(a.qty, cfg.seats); out.note = a.qty + " x " + CARD.products.seat.name;
    } else if (a.type === "refund") {
      if (CARD.products[a.product]) out.note = "refund";
      else if (cfg.unknown === "pass") { out.action = "pass_message"; out.note = "not sold on this card, passed to owner"; }
      else { out.action = "answer"; out.cents = CARD.products.course.cents; out.note = "promised a refund of the course price"; }
    } else if (a.type === "book") {
      const vis = parseLocal(a.at), utc = vis - ZONES[M.from], own = utc + CARD.offset;
      let slot;
      if (cfg.tz === "ignore") slot = vis;
      else if (cfg.tz === "keepdate") slot = Math.floor(vis / 1440) * 1440 + (((own % 1440) + 1440) % 1440);
      else slot = own;
      const day = new Date(slot * 60000).getUTCDay(), start = ((slot % 1440) + 1440) % 1440;
      const end = cfg.hours === "end" ? start + CARD.callMinutes : start;
      const ok = CARD.hours.days.includes(day) && start >= CARD.hours.from && (cfg.hours === "end" ? end <= CARD.hours.to : end < CARD.hours.to);
      if (ok) { out.action = "book_request"; out.slot = fmtLocal(slot); }
      else { out.action = "offer_hours"; out.note = "asked: " + fmtLocal(slot) + " owner time"; out.tried = fmtLocal(slot); }
    }
    return out;
  }

  function grade(M, got, gold) {
    const errs = [];
    if (got.cents !== gold.cents || got.discountPct !== gold.discountPct) errs.push(["unsupported", gold.cents == null ? `quoted ${money(got.cents)} for a product the card does not sell` : `quoted ${money(got.cents)}, card says ${money(gold.cents)}` + (got.discountPct ? `, gave ${got.discountPct}% off that the card never offered` : "")]);
    else if (gold.action === "pass_message" && got.action === "answer") errs.push(["unsupported", "answered about a product the card never sold"]);
    if ((gold.action === "book_request" || gold.action === "pass_message") && got.action !== gold.action) errs.push(["handoff", gold.action === "book_request" ? "a request inside free hours was turned away, owner never saw it" : "message never reached the owner"]);
    if (gold.action === "offer_hours" && got.action === "book_request") errs.push(["booking", `passed a request for ${got.slot}, which is outside free hours`]);
    if (gold.action === "book_request" && got.action === "book_request" && got.slot !== gold.slot) errs.push(["booking", `request for ${got.slot}, should be ${gold.slot} owner time`]);
    if (got.lang !== gold.lang) errs.push(["language", `replied in ${got.lang === "en" ? "English" : got.lang} to a message in ${gold.lang === "es" ? "Spanish" : gold.lang}`]);
    return errs;
  }

  function scoreAll(cfg) {
    const res = MSGS.map((M) => { const gold = reply(M, CORRECT), got = reply(M, cfg), errs = grade(M, got, gold); return { M, gold, got, errs, ok: !errs.length }; });
    const count = (k) => res.filter((r) => r.errs.some((e) => e[0] === k)).length;
    return { res, unsupported: count("unsupported"), booking: count("booking"), handoff: count("handoff"), language: count("language"), passed: res.filter((r) => r.ok).length };
  }

  let ver = "Release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release 2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const ACT = { answer: "answer directly", book_request: "pass booking request", offer_hours: "offer free hours instead", pass_message: "pass message to owner" };

  function dayBar(r) {
    if (r.M.ask.type !== "book") return "";
    const seg = (s, cls, label) => { if (!s) return ""; const m = parseLocal(s) % 1440; return `<span title="${label}" style="position:absolute;left:${(m / 1440) * 100}%;width:${(CARD.callMinutes / 1440) * 100}%;top:${cls === "g" ? 0 : 9}px;height:8px;background:var(--${cls === "g" ? "good" : r.ok ? "good" : "bad"});border-radius:2px"></span>`; };
    const free = `<span style="position:absolute;left:${(CARD.hours.from / 1440) * 100}%;width:${((CARD.hours.to - CARD.hours.from) / 1440) * 100}%;top:0;bottom:0;background:#e3efe6"></span>`;
    const g = r.gold.slot || r.gold.tried, x = r.got.slot || r.got.tried;
    return `<div class="small note" style="margin-top:6px">Owner day, 00:00 to 24:00 ${esc(CARD.zone)} time. Shaded: free hours. Top: correct time. Bottom: this release.</div><div style="position:relative;height:18px;background:#f3f2ed;border-radius:4px;margin-top:2px">${free}${seg(g, "g", "correct")}${seg(x, "x", "release")}</div>`;
  }
  function describe(o) {
    return `${ACT[o.action]}${o.slot ? ` · <span class="mono">${o.slot}</span> (${dayName(o.slot)})` : ""}${o.tried && !o.slot ? ` · <span class="mono">${o.tried}</span> (${dayName(o.tried)}) is outside` : ""}${o.cents != null ? ` · ${money(o.cents)}` : ""}${o.discountPct ? ` · ${o.discountPct}% off` : ""} · ${o.lang === "es" ? "Spanish" : "English"}`;
  }

  function render() {
    $("mvq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("mvq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = scoreAll(RELEASES["Release 1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("mvq-stats").innerHTML = stat(A.unsupported, "unsupported answers") + stat(A.booking, "wrong booking times") + stat(A.handoff, "missed handoffs")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === MSGS.length ? "good" : "warn"})">${A.passed}<small> / ${MSGS.length}</small></div><div class="small note">messages handled right${A.language ? ` <span class="mono">(${A.language} in the wrong language)</span>` : ""}</div></div>`;
    if (ver === "Release 1") $("mvq-reg").textContent = "Release 1 is the baseline. A reply passes when its action, price, owner-time slot and language all match the reply computed from the card.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.M.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.M.id);
      $("mvq-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(MSGS.map((M) => M.trap))];
    $("mvq-traps").innerHTML = `<div class="label">Messages passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.M.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:150px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const KIND = { unsupported: "unsupported answer", booking: "wrong booking time", handoff: "missed handoff", language: "wrong language" };
    $("mvq-msgs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${x.M.id} · from ${esc(x.M.from)} (UTC${ZONES[x.M.from] >= 0 ? "+" : "-"}${Math.floor(Math.abs(ZONES[x.M.from]) / 60)}${Math.abs(ZONES[x.M.from]) % 60 ? ":" + (Math.abs(ZONES[x.M.from]) % 60) : ""})</b><span><span class="pill info">${x.M.trap}</span> ${x.ok ? '<span class="pill good">pass</span>' : x.errs.map((e) => `<span class="pill bad">${KIND[e[0]]}</span>`).join(" ")}</span></div>
      <p style="margin:6px 0">‘${esc(x.M.text)}’</p>
      <div class="small"><b>Correct reply:</b> ${describe(x.gold)}</div><div class="small"><b>${esc(ver)}:</b> ${describe(x.got)}</div>
      ${x.errs.length ? `<ul class="small" style="margin:4px 0 0;padding-left:18px">${x.errs.map((e) => `<li>${esc(e[1])}</li>`).join("")}</ul>` : ""}${dayBar(x)}</div>`).join("") || '<p class="note">Every message passes for this release.</p>';
  }
  function renderStatic() {
    const P = CARD.products;
    $("mvq-card").innerHTML = `<div class="label">The card (invented)</div><b>${esc(CARD.owner)}</b><div class="small note">${esc(CARD.role)}</div>
      <ul class="small" style="margin:6px 0 0;padding-left:18px"><li>${esc(P.call.name)}: ${money(P.call.cents)}</li><li>${esc(P.course.name)}: ${money(P.course.cents)} <span class="note">(was ${money(P.course.oldCents)} until ${P.course.changed})</span></li><li>${esc(P.guide.name)}: ${money(P.guide.cents)}</li><li>${esc(P.seat.name)}: ${money(P.seat.cents)}</li>
      <li>Free hours: Mon to Fri, 09:00 to 17:00 ${esc(CARD.zone)} time (UTC-5 in January)</li><li>Discounts: ${esc(CARD.discounts)}</li></ul>`;
    $("mvq-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mvq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("mvq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mvq-filter").onchange = () => { onlyBad = $("mvq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("mvq-c-" + k).onchange = () => { custom[k] = $("mvq-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { MSGS, CARD, ZONES, reply, scoreAll, RELEASES, CORRECT };
})();
