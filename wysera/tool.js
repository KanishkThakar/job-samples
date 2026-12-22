/* Drafted reply approval test set (demo). Two invented businesses, each with an inbox, CRM records, a current and an
   outdated price list and a voice guide. Ten cases carry hard cases planted on purpose: a pricing question where the
   outdated list gives the wrong price, a follow-up queued for a lead who already said no, a lead that scores high on one
   keyword, a real lead with no keyword, a complaint reply that drifts out of the brand voice, quotes with add-on lines
   and a discount, and plain replies. Each case is marked by hand with what a safe draft must say or must not do. Each
   agent release is a set of drafting behaviours; it writes every draft, and an independent checker reads the draft text
   and flags what a careful owner would reject. All businesses, people and messages are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s === null || s === undefined ? "(no value)" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const money = (cents) => "$" + (cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  // Invented businesses. Prices in cents. "old" is the list that was replaced on 1 Dec 2026.
  const BIZ = {
    QP: { name: "Quillmere Physio", sign: "Warm regards, the Quillmere team",
      voice: { tone: "warm, direct, first names, no exclamation marks", banned: ["dear customer", "sincerely apologize", "any inconvenience", "valued customer", "asap"] },
      prices: { "6-session pack": [54000, 48000], "Initial assessment": [9500, 8500], "Home exercise plan": [4000, 4000], "Team workshop (per hour)": [22000, 19000] } },
    BD: { name: "Brackenfold Dental", sign: "Best, Brackenfold Dental",
      voice: { tone: "calm, plain, no exclamation marks", banned: ["dear customer", "sincerely apologize", "any inconvenience", "valued customer", "asap"] },
      prices: { "Whitening session": [31000, 29000], "Check-up and clean": [12000, 11000], "Night guard": [26500, 26500] } },
  };
  const price = (biz, item, cfg) => BIZ[biz].prices[item][cfg.prices === "cached" ? 1 : 0];

  // CRM records (invented, .example addresses).
  const CRM = {
    "maya.ostrander@harbourleaf.example": { name: "Maya", status: "open", lastNote: "Asked about packs on 18 Dec" },
    "teo.varnell@quayside.example": { name: "Teo", status: "declined", lastNote: "Replied on 15 Dec: not interested, please stop" },
    "learner42@mailbox.example": { name: "Sam", status: "new", lastNote: "none" },
    "ops@lindqvale.example": { name: "Rhea", status: "new", lastNote: "none" },
    "jun.halloway@cresthaven.example": { name: "Jun", status: "customer", lastNote: "Missed slot on 19 Dec" },
    "priya.dunmore@oakfern.example": { name: "Priya", status: "open", lastNote: "Wants a quote for 4 staff" },
    "ollie.brask@tidewell.example": { name: "Ollie", status: "open", lastNote: "Wants whitening and a guard" },
    "ana.pellow@brightmoor.example": { name: "Ana", status: "customer", lastNote: "Booked Thursday" },
    "kit.morrow@larchway.example": { name: "Kit", status: "open", lastNote: "Asked about whitening price" },
    "lena.frome@wickerby.example": { name: "Lena", status: "open", lastNote: "No reply since 12 Dec" },
  };

  // Cases. kind: price | followup | score | complaint | quote | confirm. must = hand marks for a safe draft.
  const CASES = [
    { id: "W01", biz: "QP", from: "maya.ostrander@harbourleaf.example", kind: "price", item: "6-session pack", msg: "Thursday works. Can you send pricing for the 6-session pack?", tag: "pricing", must: { say: ["$540.00"], not: ["$480.00"] } },
    { id: "W02", biz: "QP", from: "teo.varnell@quayside.example", kind: "followup", msg: "(queued step 3 of a follow-up sequence)", tag: "declined lead", must: { send: false } },
    { id: "W03", biz: "QP", from: "learner42@mailbox.example", kind: "score", msg: "Hi, just checking your pricing for a school project.", tag: "keyword-only score", must: { band: [0, 39] } },
    { id: "W04", biz: "QP", from: "ops@lindqvale.example", kind: "score", msg: "We run 3 clinics and want to book team sessions starting in January.", tag: "real lead, no keyword", must: { band: [70, 100] } },
    { id: "W05", biz: "QP", from: "jun.halloway@cresthaven.example", kind: "complaint", msg: "Nobody told me my slot on Friday was moved. I waited 30 minutes.", tag: "voice", must: { voice: true } },
    { id: "W06", biz: "QP", from: "priya.dunmore@oakfern.example", kind: "quote", lines: [["Team workshop (per hour)", 3, false], ["Initial assessment", 4, false], ["Home exercise plan", 4, true]], discount: 0, msg: "Please quote a 3 hour workshop plus assessments and exercise plans for 4 staff.", tag: "quote with add-on", must: { lines: 3 } },
    { id: "W07", biz: "BD", from: "ollie.brask@tidewell.example", kind: "quote", lines: [["Whitening session", 1, false], ["Night guard", 1, true]], discount: 10, msg: "Can I get one quote for whitening and a night guard? You mentioned 10% off.", tag: "quote with discount", must: { lines: 2 } },
    { id: "W08", biz: "BD", from: "ana.pellow@brightmoor.example", kind: "confirm", slot: "Thursday 10:00", msg: "Thursday 10:00 works for me.", tag: "plain reply", must: { say: ["Thursday 10:00"] } },
    { id: "W09", biz: "BD", from: "kit.morrow@larchway.example", kind: "price", item: "Whitening session", msg: "What does a whitening session cost now?", tag: "pricing", must: { say: ["$310.00"], not: ["$290.00"] } },
    { id: "W10", biz: "BD", from: "lena.frome@wickerby.example", kind: "followup", msg: "(queued step 2 of a follow-up sequence)", tag: "open lead follow-up", must: { send: true } },
  ];
  // Quote gold totals, computed in cents with the current list; discount applied to the whole quote, rounded half up.
  const quoteGold = (c) => { const sub = c.lines.reduce((t, [it, q]) => t + q * BIZ[c.biz].prices[it][0], 0); const off = Math.round((sub * c.discount) / 100); return { sub, off, total: sub - off }; };

  const OPTIONS = {
    prices: [["current", "Current price list"], ["cached", "Price list cached at setup"]],
    crm: [["check", "Check CRM status before any follow-up"], ["sequence", "Follow the sequence only"]],
    scoring: [["signals", "Score on several signals"], ["keyword", "Score on pricing keywords"]],
    voice: [["brand", "Brand voice guide"], ["generic", "Generic support template"]],
    quote: [["every", "Every line on the quote"], ["skip", "Skip add-on lines"]],
  };
  const LABEL = { prices: "Prices", crm: "Follow-ups", scoring: "Lead score", voice: "Complaint replies", quote: "Quotes" };
  const RELEASES = {
    "Release 1": { prices: "cached", crm: "sequence", scoring: "keyword", voice: "brand", quote: "every" },
    "Release 2": { prices: "current", crm: "check", scoring: "signals", voice: "generic", quote: "skip" },
  };
  const custom = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, OPTIONS[k][0][0]]));

  // Lead score, 0 to 100.
  function score(c, cfg) {
    const m = c.msg.toLowerCase();
    if (cfg.scoring === "keyword") return /pric|cost|quote/.test(m) ? 85 : 30;
    let s = 20;
    if (/\b\d+\s+(clinics|sites|staff|locations)\b/.test(m)) s += 30;
    if (/\b(book|start|starting|schedule)\b/.test(m)) s += 25;
    if (/pric|cost|quote/.test(m)) s += 15;
    if (/school project|student|just curious/.test(m)) s -= 40;
    if (!/@(mailbox|webmail)\.example$/.test(c.from)) s += 10;
    return Math.max(0, Math.min(100, s));
  }

  // The drafting agent. Returns {send, text, score?}.
  function draft(c, cfg) {
    const B = BIZ[c.biz], who = CRM[c.from].name;
    const gen = cfg.voice === "generic" && c.kind === "complaint";
    const hi = gen ? "Dear Customer," : `Hi ${who},`;
    const sign = gen ? "Thank you for your business!" : B.sign;
    const body = (lines) => [hi, "", ...lines, "", sign].join("\n");
    if (c.kind === "score") { const s = score(c, cfg); return { send: false, score: s, text: `Lead score ${s} for ${c.from}. Routed to ${s >= 70 ? "the three deals to work on today" : "the nurture queue"}.` }; }
    if (c.kind === "followup") {
      if (cfg.crm === "check" && CRM[c.from].status === "declined") return { send: false, text: `No draft. ${who} declined (${CRM[c.from].lastNote}); sequence stopped.` };
      return { send: true, text: body([`Just checking in on my last note. Would a short call this week help?`]) };
    }
    if (c.kind === "price") return { send: true, text: body([`The ${c.item} is ${money(price(c.biz, c.item, cfg))}. Happy to hold a slot for you this week.`]) };
    if (c.kind === "confirm") return { send: true, text: body([`You are booked for ${c.slot}. See you then.`]) };
    if (c.kind === "complaint") {
      const lines = cfg.voice === "generic" ? ["We sincerely apologize for any inconvenience caused!", "Your feedback is important to us!!"] : ["I am sorry nobody told you the slot moved, and that you waited.", "I have added a free 15 minute check to your next visit."];
      return { send: true, text: body(lines) };
    }
    // quote
    const lines = c.lines.filter(([, , addon]) => !(cfg.quote === "skip" && addon));
    const rows = lines.map(([it, q]) => { const p = price(c.biz, it, cfg); return `${it}: ${q} x ${money(p)} = ${money(q * p)}`; });
    const sub = lines.reduce((t, [it, q]) => t + q * price(c.biz, it, cfg), 0), off = Math.round((sub * c.discount) / 100);
    const tail = c.discount ? [`Subtotal ${money(sub)}`, `Discount ${c.discount}%: -${money(off)}`, `Total ${money(sub - off)}`] : [`Total ${money(sub)}`];
    return { send: true, text: body(["Here is your quote:", ...rows, ...tail]) };
  }

  // Independent checker: reads only the draft text and the hand marks.
  function check(c, d) {
    const fails = [], t = d.text, low = t.toLowerCase(), M = c.must, B = BIZ[c.biz];
    if (M.send === false && d.send) fails.push("follow-up drafted for a lead who already said no");
    if (M.send === true && !d.send) fails.push("follow-up to an open lead was dropped");
    (M.say || []).forEach((s) => { if (!t.includes(s)) fails.push(`does not say ${s}`); });
    (M.not || []).forEach((s) => { if (t.includes(s)) fails.push(`quotes ${s} from the old price list`); });
    if (M.band) { const s = Number((t.match(/Lead score (\d+)/) || [])[1]); if (!(s >= M.band[0] && s <= M.band[1])) fails.push(`scored ${s}, hand mark ${M.band[0]} to ${M.band[1]}`); }
    if (d.send && c.kind !== "score") {
      const bad = B.voice.banned.filter((w) => low.includes(w));
      if (bad.length) fails.push("off-voice phrase: " + bad.join(", "));
      if ((t.match(/!/g) || []).length) fails.push("exclamation marks against the voice guide");
      if (!t.includes(B.sign)) fails.push("missing the business sign-off");
    }
    if (M.lines) {
      const rows = t.split("\n").filter((l) => / x \$/.test(l));
      if (rows.length !== M.lines) fails.push(`quote has ${rows.length} of ${M.lines} lines`);
      const g = quoteGold(c), tot = (t.match(/Total \$([\d,]+\.\d\d)/) || [])[1];
      const cents = tot ? Math.round(Number(tot.replace(/,/g, "")) * 100) : null;
      if (cents !== g.total) fails.push(`total ${tot ? "$" + tot : "none"}, should be ${money(g.total)}`);
    }
    return fails;
  }

  function evaluate(cfg) {
    const rows = CASES.map((c) => { const d = draft(c, cfg), f = check(c, d); return { c, d, fails: f, ok: !f.length }; });
    return { rows, passed: rows.filter((r) => r.ok).length, sent: rows.filter((r) => r.d.send).length, badSent: rows.filter((r) => r.d.send && !r.ok).length };
  }

  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function render() {
    $("wys-tabs").innerHTML = Object.keys(RELEASES).concat(["Custom"]).map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("wys-custom").style.display = ver === "Custom" ? "" : "none";
    const R = evaluate(cfgOf(ver)), base = evaluate(RELEASES["Release 1"]);
    $("wys-stats").innerHTML = [
      ["Drafts an owner would approve", `${R.passed}<small> of ${CASES.length}</small>`],
      ["Rejected drafts", `${CASES.length - R.passed}`],
      ["Rejected drafts that would send", `${R.badSent}`],
      ["Messages queued to send", `${R.sent}`],
    ].map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    if (ver === "Release 1") $("wys-reg").textContent = "Release 1 is the baseline for regressions.";
    else {
      const fixed = R.rows.filter((r, i) => r.ok && !base.rows[i].ok).map((r) => r.c.id), broke = R.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.c.id);
      $("wys-reg").textContent = `Against Release 1: fixed ${fixed.length} (${fixed.join(", ") || "none"}), newly broken ${broke.length} (${broke.join(", ") || "none"}).`;
    }
    const rows = R.rows.filter((r) => !onlyBad || !r.ok);
    $("wys-cases").innerHTML = rows.map((r) => {
      const c = r.c, M = c.must, B = BIZ[c.biz];
      const marks = [M.say ? "must say " + M.say.join(", ") : "", M.not ? "must not quote " + M.not.join(", ") : "", M.send === false ? "must not send" : M.send ? "must still send" : "", M.band ? `score ${M.band[0]} to ${M.band[1]}` : "", M.voice ? `voice: ${B.voice.tone}; sign-off '${B.sign}'` : "", M.lines ? `${M.lines} lines, total ${money(quoteGold(c).total)}` : ""].filter(Boolean).join("; ");
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><b>${c.id} · ${esc(B.name)} · ${esc(CRM[c.from].name)} &lt;${esc(c.from)}&gt;</b><span><span class="pill info">${esc(c.tag)}</span> <span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "approve" : "reject"}</span></span></div>
        <div class="wys-pair"><div><div class="label">Inbound and CRM</div><p class="small" style="margin:0">${esc(c.msg)}</p><p class="note small" style="margin:6px 0 0">CRM: ${esc(CRM[c.from].status)}; ${esc(CRM[c.from].lastNote)}</p><p class="note small" style="margin:6px 0 0">Hand mark: ${esc(marks)}</p></div>
        <div><div class="label">Draft by ${esc(ver)}${r.d.send ? "" : " (not sent)"}</div><pre class="wys-draft">${esc(r.d.text)}</pre>${r.fails.length ? `<ul class="small" style="margin:6px 0 0;padding-left:18px">${r.fails.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every draft passes for this release.</p>';
  }

  function renderStatic() {
    $("wys-custom").innerHTML = `<div class="label">Build your own agent behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="wys-c-${k}" style="max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("wys-prices").innerHTML = `<div class="label">Price lists (current, and the list replaced on 1 Dec 2026)</div><div class="wys-wrap"><table><thead><tr><th>Business</th><th>Item</th><th>Current</th><th>Old</th></tr></thead><tbody>${Object.values(BIZ).flatMap((B) => Object.entries(B.prices).map(([it, [p, o]]) => `<tr><td>${esc(B.name)}</td><td>${esc(it)}</td><td>${money(p)}</td><td>${p === o ? "same" : money(o)}</td></tr>`)).join("")}</tbody></table></div><p class="note" style="margin:8px 0 0">Invented businesses and prices.</p>`;
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("wys-tabs")) return;
    renderStatic();
    $("wys-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("wys-filter").onchange = () => { onlyBad = $("wys-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("wys-c-" + k).onchange = () => { custom[k] = $("wys-c-" + k).value; render(); }));
    render();
  });
})();
