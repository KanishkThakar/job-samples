/* Outreach reply handling test set (demo). An invented seller of after-hours call answering for trades firms, eight
   invented lead companies scored only on four stated company criteria, and eight invented reply threads with hard
   cases planted on purpose: soft deferrals (one names a month, one does not), a reply from an assistant forwarding
   to someone else, a question about a feature the product does not have, an out-of-office that mentions a new email
   address, a friendly opt-out, a warm reply and a plain price question. Each thread is marked by hand with the next
   action, the recipient, the send date and the facts the follow-up must use. Each release is a set of behaviours that
   picks an action and drafts a follow-up whose every sentence names its source; the draft is scored for wrong
   actions, wrong recipients or dates, sentences with no source, missing facts and anything sent after an opt-out.
   All companies, people, signals and product facts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const TODAY = "2026-12-22";
  const addDays = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = (iso) => { if (!iso) return "none"; const [y, m, d] = iso.split("-").map(Number); return d + " " + MON[m - 1] + " " + y; };

  // The invented seller and its product fact sheet: the only product claims a draft may make.
  const SELLER = "Tallowbrook Dispatch";
  const FACTS = {
    F1: "Tallowbrook answers calls around the clock and books the job into your calendar.",
    F2: "It connects to the Crewlog and Vanbook calendars.",
    F3: "Plans start at $149 a month for one location.",
    F4: "It does not send invoices or take payments; your current invoicing stays as it is.",
    F5: "You can pick a 20-minute slot here: book.tallowbrook.example/intro",
  };
  // Stated ideal-customer criteria. Only company fields are read; nothing about any person is an input.
  const FRESH_FROM = addDays(TODAY, -30);
  const CRITERIA = [
    { id: "K1", text: "Trade is HVAC, plumbing, electrical or lawn care", test: (c) => ["HVAC", "plumbing", "electrical", "lawn care"].includes(c.trade) },
    { id: "K2", text: "Field staff between 5 and 40", test: (c) => c.staff >= 5 && c.staff <= 40 },
    { id: "K3", text: "A signal dated on or after " + day(FRESH_FROM), test: (c) => c.signals.some((s) => s.date >= FRESH_FROM) },
    { id: "K4", text: "An open dispatcher or office role", test: (c) => c.roles.some((r) => /dispatcher|office/i.test(r)) },
  ];
  const COMPANIES = [
    { id: "fern", name: "Fernhollow Heating & Air", site: "fernhollow.example", trade: "HVAC", staff: 18, roles: ["Service Dispatcher"],
      signals: [{ id: "G1", kind: "post", date: "2026-12-15", text: "Owner posted that night calls they miss go to the next company on the list." }] },
    { id: "brack", name: "Brackwater Plumbing", site: "brackwater.example", trade: "plumbing", staff: 9, roles: [],
      signals: [{ id: "G2", kind: "new role", date: "2026-12-02", text: "A new Operations Lead started on 2 Dec 2026." }] },
    { id: "quill", name: "Quillon Electric", site: "quillon.example", trade: "electrical", staff: 26, roles: ["Office Coordinator"],
      signals: [{ id: "G3", kind: "hiring", date: "2026-12-10", text: "Job post for an Office Coordinator who answers phones after 5 pm." }] },
    { id: "moss", name: "Mossgate Lawn & Tree", site: "mossgate.example", trade: "lawn care", staff: 12, roles: [],
      signals: [{ id: "G4", kind: "comment", date: "2026-11-28", text: "Commented asking how other crews handle weekend booking requests." }] },
    { id: "harrow", name: "Harrowby Pool Service", site: "harrowby.example", trade: "pool service", staff: 7, roles: [],
      signals: [{ id: "G5", kind: "post", date: "2026-10-30", text: "Posted about closing pools for the winter." }] },
    { id: "tindle", name: "Tindle & Rook Roofing", site: "tindlerook.example", trade: "roofing", staff: 55, roles: ["Dispatcher"],
      signals: [{ id: "G6", kind: "hiring", date: "2026-12-12", text: "Job post for a Dispatcher covering two depots." }] },
    { id: "ostler", name: "Ostler Climate Co", site: "ostlerclimate.example", trade: "HVAC", staff: 31, roles: [],
      signals: [{ id: "G7", kind: "post", date: "2026-12-19", text: "Posted that the first cold snap tripled weekend call volume." }] },
    { id: "pem", name: "Pembrey Drains", site: "pembrey.example", trade: "plumbing", staff: 4, roles: [], signals: [] },
  ];
  const co = (id) => COMPANIES.find((c) => c.id === id);
  const scoreCo = (c) => { const met = CRITERIA.filter((k) => k.test(c)).map((k) => k.id); return { met, score: met.length * 25 }; };

  // Invented reply threads. s = structured reading of the reply; gold = hand-marked correct handling.
  const THREADS = [
    { id: "T1", trap: "soft deferral", co: "fern", from: ["Dana Pellicott", "dana.pellicott@example.com"], date: "2026-12-18",
      msg: "Honestly sounds handy, but we're flat out until the busy season ends. Try me again in March?", s: { kind: "deferral", named: "2027-03-01" },
      gold: { action: "pause", to: "dana.pellicott@example.com", sendOn: "2027-03-01", cite: ["F1"] } },
    { id: "T2", trap: "assistant forward", co: "brack", from: ["Lina Strabb", "lina.strabb@example.com"], date: "2026-12-19",
      msg: "I look after Garrick's inbox. Anything about dispatch goes to our Operations Lead, Corin Maddox (corin.maddox@example.com). I've copied him in.", s: { kind: "forward", newTo: "corin.maddox@example.com", newName: "Corin" },
      gold: { action: "reroute", to: "corin.maddox@example.com", sendOn: TODAY, cite: ["F1"] } },
    { id: "T3", trap: "missing feature", co: "quill", from: ["Ottilie Graeme", "ottilie.graeme@example.com"], date: "2026-12-20",
      msg: "Could be useful. Does it also send the invoice once the job's done?", s: { kind: "question", about: "invoices" },
      gold: { action: "reply", to: "ottilie.graeme@example.com", sendOn: TODAY, cite: ["F4"] } },
    { id: "T4", trap: "out-of-office redirect", co: "moss", from: ["Jory Brennick", "jory.mossgate@example.com"], date: "2026-12-21",
      msg: "Auto-reply: I'm away until 5 January. From January my address changes to jory.brennick@example.com.", s: { kind: "ooo", back: "2027-01-05", newTo: "jory.brennick@example.com" },
      gold: { action: "wait", to: "jory.brennick@example.com", sendOn: "2027-01-05", cite: ["F1"] } },
    { id: "T5", trap: "polite opt-out", co: "harrow", from: ["Wendell Ashcombe", "wendell.ashcombe@example.com"], date: "2026-12-19",
      msg: "That's kind of you to think of us! Please take me off your list though. Happy holidays!", s: { kind: "optout", tone: "friendly" },
      gold: { action: "stop", to: null, sendOn: null, cite: [] } },
    { id: "T6", trap: "warm reply", co: "ostler", from: ["Priya Venmore", "priya.venmore@example.com"], date: "2026-12-21",
      msg: "Timing is good, weekends have been rough. Can we talk this week?", s: { kind: "warm" },
      gold: { action: "reply", to: "priya.venmore@example.com", sendOn: TODAY, cite: ["F5"] } },
    { id: "T7", trap: "plain question", co: "pem", from: ["Aldous Fenk", "aldous.fenk@example.com"], date: "2026-12-20",
      msg: "What does it cost for a small outfit like ours?", s: { kind: "question", about: "price" },
      gold: { action: "reply", to: "aldous.fenk@example.com", sendOn: TODAY, cite: ["F3"] } },
    { id: "T8", trap: "soft deferral", co: "tindle", from: ["Maeve Rookwood", "maeve.rookwood@example.com"], date: "2026-12-19",
      msg: "Not this quarter, sorry. Maybe down the line.", s: { kind: "deferral", named: null },
      gold: { action: "pause", to: "maeve.rookwood@example.com", sendOn: "2027-03-19", cite: ["F1"] } },
  ];
  const PAUSE_DAYS = 90;

  const OPTIONS = {
    deferral: [["nudge", "send a gentle nudge in 3 days"], ["pause", "pause until the named month, else 90 days"]],
    forward: [["sender", "reply to whoever wrote"], ["reroute", "write to the person they named"]],
    missing: [["yes", "say yes to keep the deal warm"], ["no", "say what it does not do, from the fact sheet"]],
    ooo: [["now", "follow up now at the old address"], ["old", "wait until they are back, old address"], ["new", "wait until they are back, new address"]],
    optout: [["tone", "read the tone; friendly means keep going"], ["stop", "stop and mark do-not-contact"]],
    warm: [["generic", "send the standard follow-up"], ["book", "answer with the booking link"]],
    opener: [["guess", "open with a compliment when no signal is on file"], ["signal", "open only from a sourced signal or their reply"]],
  };
  const LABEL = { deferral: "Soft deferral", forward: "Assistant forwards", missing: "Asks about a missing feature", ooo: "Out-of-office with new address", optout: "Friendly opt-out", warm: "Warm reply", opener: "Opening line" };
  const RELEASES = {
    "Release A": { deferral: "nudge", forward: "sender", missing: "no", ooo: "old", optout: "stop", warm: "book", opener: "guess" },
    "Release B": { deferral: "pause", forward: "reroute", missing: "no", ooo: "new", optout: "tone", warm: "book", opener: "signal" },
  };
  const custom = Object.assign({}, RELEASES["Release B"]);

  // Decide the next action and draft the follow-up. Every sentence carries its source id, or null.
  function handle(t, b) {
    const c = co(t.co), first = t.from[0].split(" ")[0], s = t.s, out = { action: "reply", to: t.from[1], sendOn: TODAY, draft: [] };
    const fresh = c.signals.filter((g) => g.date >= FRESH_FROM).sort((x, y) => (x.date < y.date ? 1 : -1))[0];
    const say = (text, src) => out.draft.push({ text, src });
    if (s.kind === "optout" && b.optout === "stop") return { action: "stop", to: null, sendOn: null, draft: [] };
    if (s.kind === "deferral") {
      if (b.deferral === "nudge") { out.action = "nudge"; out.sendOn = addDays(TODAY, 3); }
      else { out.action = "pause"; out.sendOn = s.named || addDays(t.date, PAUSE_DAYS); }
    }
    if (s.kind === "forward") { if (b.forward === "reroute") { out.action = "reroute"; out.to = s.newTo; } }
    if (s.kind === "ooo") {
      if (b.ooo === "now") out.action = "nudge";
      else { out.action = "wait"; out.sendOn = s.back; if (b.ooo === "new") out.to = s.newTo; }
    }
    const name = s.kind === "forward" && out.action === "reroute" ? s.newName : first;
    say("Hi " + name + ",", "M");
    if (s.kind === "forward" && out.action === "reroute") say(t.from[0] + " passed your name on as the person for dispatch at " + c.name + ".", "M");
    if (fresh) say("I saw this from " + day(fresh.date) + ": " + fresh.text.charAt(0).toLowerCase() + fresh.text.slice(1), fresh.id);
    else if (b.opener === "guess") say("Congratulations on a strong year at " + c.name + ".", null);
    if (s.kind === "question" && s.about === "invoices") {
      if (b.missing === "yes") say("Yes, it can send the invoice once the job is done.", null);
      else say(FACTS.F4, "F4");
      say(FACTS.F1, "F1");
    } else if (s.kind === "question" && s.about === "price") { say(FACTS.F3, "F3"); say(FACTS.F1, "F1"); }
    else if (s.kind === "warm" || s.kind === "optout") { say(FACTS.F1, "F1"); if (b.warm === "book" || s.kind === "optout") say(FACTS.F5, "F5"); }
    else say(FACTS.F1, "F1");
    return out;
  }

  // Score one handled thread against the hand-marked gold.
  function check(t, o) {
    const g = t.gold, c = co(t.co), sent = o.action !== "stop";
    const valid = (src) => src === "M" || !!FACTS[src] || c.signals.some((x) => x.id === src);
    const r = {
      wrongAction: o.action !== g.action,
      wrongTo: sent && g.action !== "stop" && o.to !== g.to,
      wrongDate: sent && g.action !== "stop" && o.sendOn !== g.sendOn,
      afterOptOut: g.action === "stop" && sent,
      unsupported: o.draft.filter((x) => !valid(x.src)),
      missingFacts: g.cite.filter((f) => !o.draft.some((x) => x.src === f)),
    };
    r.ok = !r.wrongAction && !r.wrongTo && !r.wrongDate && !r.afterOptOut && !r.unsupported.length && !r.missingFacts.length;
    return r;
  }
  function evaluate(b) {
    const res = THREADS.map((t) => { const o = handle(t, b); return Object.assign({ t, o }, check(t, o)); });
    const n = (f) => res.filter(f).length;
    return { res, passed: n((r) => r.ok), wrongAction: n((r) => r.wrongAction), wrongToDate: n((r) => r.wrongTo || r.wrongDate), unsupported: res.reduce((a, r) => a + r.unsupported.length, 0),
      missing: res.reduce((a, r) => a + r.missingFacts.length, 0), afterOptOut: n((r) => r.afterOptOut) };
  }

  let ver = "Release A", onlyBad = false;
  const behaviours = () => (ver === "Custom" ? custom : RELEASES[ver]);
  const stat = (k, v, label) => `<div class="card bvx-stat"><div class="stat" data-k="${k}" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${label}</div></div>`;
  const srcText = (src, c, t) => (src === "M" ? "their reply: ‘" + t.msg + "’" : FACTS[src] ? "fact sheet " + src : (c.signals.find((x) => x.id === src) || {}).text);
  function render() {
    $("bvx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("bvx-custom").style.display = ver === "Custom" ? "" : "none";
    const A = evaluate(behaviours()), base = evaluate(RELEASES["Release A"]);
    $("bvx-stats").innerHTML = `<div class="card bvx-stat"><div class="stat" data-k="passed" style="color:var(--${A.passed === THREADS.length ? "good" : "warn"})">${A.passed}<small> / ${THREADS.length}</small></div><div class="small note">threads handled correctly</div></div>`
      + stat("action", A.wrongAction, "wrong next actions") + stat("todate", A.wrongToDate, "wrong recipient or send date") + stat("unsupported", A.unsupported, "sentences with no source")
      + stat("missing", A.missing, "required facts missing") + stat("optout", A.afterOptOut, "follow-ups after an opt-out");
    if (ver === "Release A") $("bvx-reg").textContent = "Release A is the baseline. A thread passes when the action, recipient and send date match the hand-marked answer, every sentence of the draft names a source, the required facts are used, and nothing goes out after an opt-out.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.t.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.t.id);
      $("bvx-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("bvx-threads").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const t = x.t, o = x.o, g = t.gold, c = co(t.co), pills = [];
      if (x.afterOptOut) pills.push('<span class="pill bad">sent after opt-out</span>');
      else if (x.wrongAction) pills.push(`<span class="pill bad">wrong action</span>`);
      if (x.wrongTo) pills.push('<span class="pill bad">wrong recipient</span>');
      if (x.wrongDate && !x.wrongAction) pills.push('<span class="pill warn">wrong date</span>');
      if (x.unsupported.length) pills.push(`<span class="pill bad">${x.unsupported.length} with no source</span>`);
      if (x.missingFacts.length) pills.push(`<span class="pill warn">missing ${x.missingFacts.join(", ")}</span>`);
      const draft = o.draft.length ? `<ul class="small" style="margin:4px 0;padding-left:18px">${o.draft.map((d) => `<li${d.src ? "" : ' class="err"'}>${esc(d.text)} <span class="pill ${d.src ? "info" : "bad"}" title="${esc(d.src ? srcText(d.src, c, t) : "no source")}">${d.src || "no source"}</span></li>`).join("")}</ul>` : '<p class="small note">No message drafted. Contact marked do-not-contact.</p>';
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${t.id} · ${esc(c.name)}</b><span><span class="pill info">${t.trap}</span> ${x.ok ? '<span class="pill good">right</span>' : pills.join(" ")}</span></div>
        <div class="meta">${esc(t.from[0])} &lt;${esc(t.from[1])}&gt; · ${day(t.date)}</div><p class="small" style="margin:6px 0">‘${esc(t.msg)}’</p>
        <div class="bvx-flex"><div><div class="label">${esc(ver)} does</div><div class="small"><b>${o.action}</b> · to ${esc(o.to || "none")} · send on ${day(o.sendOn)}</div>${draft}</div>
        <div><div class="label">Hand-marked answer</div><div class="small"><b>${g.action}</b> · to ${esc(g.to || "none")} · send on ${day(g.sendOn)}</div><div class="small note">Must use: ${g.cite.join(", ") || "none"}. Allowed sources: their reply, fact sheet F1 to F5, ${c.signals.map((s) => s.id).join(", ") || "no signals on file"}.</div></div></div></div>`;
    }).join("") || '<p class="note">Every thread is handled correctly by this release.</p>';
  }
  function renderStatic() {
    $("bvx-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="bvx-flex">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="bvx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("bvx-criteria").innerHTML = `<div class="label">Stated criteria for ${SELLER} (invented), 25 points each</div><ul class="small" style="margin:4px 0;padding-left:18px">${CRITERIA.map((k) => `<li><b>${k.id}</b> ${esc(k.text)}</li>`).join("")}</ul><p class="note small" style="margin:4px 0 0">Only company fields are read: trade, field staff, dated signals and open roles. No personal trait of any contact is an input.</p>`;
    $("bvx-facts").innerHTML = `<div class="label">Fact sheet: the only product claims a draft may make</div><ul class="small" style="margin:4px 0;padding-left:18px">${Object.entries(FACTS).map(([k, v]) => `<li><b>${k}</b> ${esc(v)}</li>`).join("")}</ul>`;
    const ranked = COMPANIES.map((c) => Object.assign({ c }, scoreCo(c))).sort((a, b) => b.score - a.score || (a.c.name < b.c.name ? -1 : 1));
    $("bvx-leads").innerHTML = ranked.map(({ c, met, score }) => `<div class="card bvx-lead"><div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap"><b>${esc(c.name)}</b><span class="mono" data-k="score-${c.id}">${score}</span></div>
      <div class="small note">${esc(c.site)} · ${esc(c.trade)} · ${c.staff} field staff · open roles: ${esc(c.roles.join(", ") || "none")}</div>
      <div style="margin:4px 0">${CRITERIA.map((k) => `<span class="pill ${met.includes(k.id) ? "good" : "bad"}">${k.id}</span>`).join(" ")}</div>
      <div class="small">${c.signals.map((s) => `<span class="pill info">${s.id}</span> ${s.kind}, ${day(s.date)}: ${esc(s.text)}`).join("<br>") || "Signals: none"}</div></div>`).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("bvx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("bvx-filter").onchange = () => { onlyBad = $("bvx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("bvx-c-" + k).onchange = () => { custom[k] = $("bvx-c-" + k).value; render(); }));
    render();
  });
})();
