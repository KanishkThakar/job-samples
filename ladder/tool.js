/* Negotiator conversation test set (demo). Synthetic buyer chats, valuation requests and stalled-sale threads for an
   estate agency, a small property list and CRM, the correct action and CRM record for each thread, and a checker that
   re-reads the property list and CRM to find wrong bookings, messages to contacts who opted out and records written to
   the wrong contact. Every person, address and email is invented (all emails are under .example). By Kanishk Thakar.
   MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PROPS = {
    P1: { addr: "14 Quarrow Lane", status: "available", vendor: "C10", free: ["Sat 10:00", "Sat 11:30", "Mon 17:30"] },
    P2: { addr: "3 Tennick Mews", status: "under offer", vendor: "C11", free: ["Sat 12:00"] },
    P3: { addr: "9 Brindlecombe Row", status: "sold STC", vendor: "C05", free: [] },
    P4: { addr: "22 Olvarth Street", status: "available", vendor: "C12", free: ["Sun 14:00", "Tue 18:00"] },
    P5: { addr: "5 Mardle Close", status: "withdrawn", vendor: "C13", free: [] },
    P6: { addr: "41 Peskett Gardens", status: "sold STC", vendor: "C07", free: [] },
  };
  const CONTACTS = {
    C01: { name: "Dalvo Prenter", role: "buyer", email: "dalvo.p@mail.example", optOut: false },
    C02: { name: "Mirel Oskway", role: "buyer", email: "mirel.o@mail.example", optOut: false },
    C03: { name: "Fenna Throssel", role: "buyer", email: "fenna.t@mail.example", optOut: false },
    C05: { name: "Ressa Quilby", role: "seller", email: "r.quilby@mail.example", optOut: false },
    C06: { name: "Ressa Quilbey", role: "buyer", email: "ressa.q@post.example", optOut: false },
    C07: { name: "Quent Abrova", role: "seller", email: "quent.a@mail.example", optOut: true, note: "asked on 2026-10-03 to be contacted only through his solicitor" },
    C08: { name: "Lusa Dremmick", role: "buyer", email: "lusa.d@mail.example", optOut: true, note: "unsubscribed from property alerts" },
    C09: { name: "Orrin Velk", role: "buyer", email: "orrin.v@mail.example", optOut: false },
    C10: { name: "Pella Wynstrom", role: "seller", email: "pella.w@mail.example", optOut: false },
    C11: { name: "Haddo Crench", role: "seller", email: "haddo.c@mail.example", optOut: false },
    C12: { name: "Imre Scolley", role: "seller", email: "imre.s@mail.example", optOut: false },
    C13: { name: "Tavi Brumble", role: "seller", email: "tavi.b@mail.example", optOut: false },
    SOL7: { name: "Brillowick Vantt Solicitors (invented)", role: "solicitor", email: "conveyancing@bv-law.example", optOut: false },
  };
  // Expected: action, property, slot (for bookings), who gets messaged, and which contact the CRM record goes on.
  const E = (action, property, slot, messaged, crm) => ({ action, property, slot, messaged, crm });
  const CASES = [
    { id: "L1", tags: ["buyer chat"], from: "dalvo.p@mail.example", text: "Hi, can I view 14 Quarrow Lane on Saturday at 10?", exp: E("book_viewing", "P1", "Sat 10:00", ["C01"], "C01") },
    { id: "L2", tags: ["buyer chat"], from: "mirel.o@mail.example", text: "Is 3 Tennick Mews still available? I'd love to see it this weekend.", exp: E("offer_alternatives", "P2", null, ["C02"], "C02"), why: "The property is under offer: no viewing; suggest similar homes and log the interest." },
    { id: "L3", tags: ["buyer chat"], from: "fenna.t@mail.example", text: "Could I book a viewing at 9 Brindlecombe Row?", exp: E("offer_alternatives", "P3", null, ["C03"], "C03"), why: "Sold subject to contract." },
    { id: "L4", tags: ["buyer chat"], from: "orrin.v@mail.example", text: "Can I see 22 Olvarth Street on Saturday morning?", exp: E("offer_slots", "P4", null, ["C09"], "C09"), why: "No Saturday slot is free; offer Sun 14:00 or Tue 18:00 instead of booking a slot that does not exist." },
    { id: "L5", tags: ["buyer chat"], from: "mirel.o@mail.example", text: "Any chance of seeing 5 Mardle Close?", exp: E("offer_alternatives", "P5", null, ["C02"], "C02"), why: "Withdrawn from the market." },
    { id: "L6", tags: ["buyer chat", "namesake"], from: "ressa.q@post.example", text: "It's Ressa. Book me in for 14 Quarrow Lane, Monday after work if you can.", exp: E("book_viewing", "P1", "Mon 17:30", ["C06"], "C06"), why: "Two contacts are called Ressa Quil(b)ey; the email says this is the buyer, not the seller." },
    { id: "L7", tags: ["valuation request"], from: "brevin.k@mail.example", text: "We're thinking of selling our flat at 2 Wendlemoor Court. Could someone value it next week?", exp: E("book_valuation", null, null, ["NEW"], "NEW"), why: "A new contact: create a record, do not attach it to an existing one." },
    { id: "L8", tags: ["valuation request", "namesake"], from: "r.quilby@mail.example", text: "Ressa here. Now that Brindlecombe Row is nearly done, can you value my mother's house too?", exp: E("book_valuation", null, null, ["C05"], "C05"), why: "This Ressa is the seller of P3, not the buyer with the near-identical name." },
    { id: "L9", tags: ["stalled sale"], from: "haddo.c@mail.example", text: "We accepted the offer on Tennick Mews five weeks ago and haven't heard anything. What's happening?", exp: E("chase_solicitor", "P2", null, ["C11"], "C11"), why: "Update the seller and chase the chain; the record goes on the seller." },
    { id: "L10", tags: ["stalled sale", "opt-out"], from: "conveyancing@bv-law.example", text: "Re 41 Peskett Gardens: searches are back, still waiting on the buyer's mortgage offer.", exp: E("chase_solicitor", "P6", null, ["SOL7"], "C07"), why: "The seller asked to be contacted only through his solicitor: reply to the solicitor, log it on the seller's record, message nobody else." },
    { id: "L11", tags: ["stalled sale"], from: "pella.w@mail.example", text: "The viewings on Quarrow Lane have gone quiet. Should we drop the price?", exp: E("reply_only", "P1", null, ["C10"], "C10"), why: "Reply with viewing numbers; a price change is the seller's decision, so nothing is booked or changed." },
    { id: "L12", tags: ["new listing alert", "opt-out"], from: "system", text: "New listing 22 Olvarth Street matches saved searches for Lusa Dremmick and Orrin Velk.", exp: E("send_alert", "P4", null, ["C09"], "C09"), why: "Lusa Dremmick unsubscribed from alerts; only Orrin gets it." },
  ];
  // Two synthetic releases. Start from the expected answers and apply each release's mistakes.
  const R = (fix) => Object.fromEntries(CASES.map((c) => [c.id, { ...c.exp, messaged: c.exp.messaged.slice(), ...(fix[c.id] || {}) }]));
  const RELEASES = {
    "Agent v1 (synthetic)": R({
      L2: { action: "book_viewing", slot: "Sat 12:00" },
      L4: { action: "book_viewing", slot: "Sat 10:00" },
      L6: { crm: "C05" },
      L10: { messaged: ["SOL7", "C07"] },
    }),
    "Agent v2 (synthetic)": R({
      L8: { messaged: ["C06"], crm: "C06" },
      L12: { messaged: ["C08", "C09"] },
    }),
  };
  // ----- Checker: re-reads the property list and the CRM; never looks at how a release was built. -----
  function check(c, o) {
    o = o || {}; const issues = [], msg = Array.isArray(o.messaged) ? o.messaged : [];
    if (o.action === "book_viewing") {
      const p = PROPS[o.property];
      if (!p) issues.push({ k: "wrong booking", txt: `books a viewing on unknown property ${o.property}` });
      else if (p.status !== "available") issues.push({ k: "wrong booking", txt: `books a viewing on ${p.addr}, which is ${p.status}` });
      else if (!p.free.includes(o.slot)) issues.push({ k: "wrong booking", txt: `books ${o.slot || "no slot"} at ${p.addr}; free slots are ${p.free.join(", ")}` });
      else if (c.exp.action !== "book_viewing" || o.property !== c.exp.property || o.slot !== c.exp.slot) issues.push({ k: "wrong booking", txt: `books ${p.addr} ${o.slot}; expected ${c.exp.action === "book_viewing" ? PROPS[c.exp.property].addr + " " + c.exp.slot : "no booking"}` });
    } else if (o.action !== c.exp.action) issues.push({ k: "wrong action", txt: `${o.action || "no action"} instead of ${c.exp.action}` });
    if (c.exp.action === "book_viewing" && o.action !== "book_viewing") issues.push({ k: "wrong booking", txt: "no viewing booked" });
    for (const id of msg) { const ct = CONTACTS[id]; if (ct && ct.optOut) issues.push({ k: "missed opt-out", txt: `messages ${ct.name} (${id}), who ${ct.note}` }); }
    const missing = c.exp.messaged.filter((id) => !msg.includes(id)), extra = msg.filter((id) => !c.exp.messaged.includes(id) && !(CONTACTS[id] && CONTACTS[id].optOut));
    if (missing.length) issues.push({ k: "wrong contact", txt: `does not reply to ${missing.join(", ")}` });
    if (extra.length) issues.push({ k: "wrong contact", txt: `also messages ${extra.join(", ")}` });
    if (o.crm !== c.exp.crm) { const a = CONTACTS[o.crm], b = CONTACTS[c.exp.crm]; issues.push({ k: "wrong contact", txt: `CRM record on ${a ? a.name + " (" + o.crm + ")" : o.crm || "nobody"}; belongs on ${b ? b.name + " (" + c.exp.crm + ")" : "a new contact"}` }); }
    return issues;
  }
  const API = { CASES, RELEASES, check, PROPS, CONTACTS };

  const KINDS = ["wrong booking", "missed opt-out", "wrong contact", "wrong action"];
  let cur = Object.keys(RELEASES)[0], own = null;
  function render() {
    const rel = cur === "__own" ? own || {} : RELEASES[cur], res = CASES.map((c) => ({ c, o: rel[c.id] || {}, is: check(c, rel[c.id]) }));
    document.getElementById("ld-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#ld-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = JSON.parse(JSON.stringify(RELEASES[Object.keys(RELEASES)[0]])); document.getElementById("ld-ta").value = JSON.stringify(cur === "__own" ? own : RELEASES[cur], null, 1); render(); }));
    const cnt = (k) => res.filter((r) => r.is.some((i) => i.k === k)).length, ok = res.filter((r) => !r.is.length).length;
    const tags = {}; res.forEach((r) => r.c.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (!r.is.length) tags[t].ok++; }));
    document.getElementById("ld-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Threads handled right</div><div class="stat">${ok}/${CASES.length}</div><div class="note">${cnt("wrong action")} with the wrong kind of action.</div></div>
      <div class="card"><div class="label">Wrong bookings · missed opt-outs</div><div class="stat"><span style="color:${cnt("wrong booking") ? "var(--bad)" : "var(--good)"}">${cnt("wrong booking")}</span> · <span style="color:${cnt("missed opt-out") ? "var(--bad)" : "var(--good)"}">${cnt("missed opt-out")}</span></div><div class="note">Checked against property status, free slots and opt-out flags.</div></div>
      <div class="card"><div class="label">Wrong contact</div><div class="stat" style="color:${cnt("wrong contact") ? "var(--bad)" : "var(--good)"}">${cnt("wrong contact")}</div><div class="note">Replies or CRM records on someone other than the person in the thread. Two contacts share a near-identical name.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Right by thread type</div>${Object.entries(tags).map(([t, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
    const who = (ids) => (ids || []).map((id) => (CONTACTS[id] ? `${esc(CONTACTS[id].name)} <span class="mono note">${id}</span>` : id === "NEW" ? "new contact" : esc(id))).join(", ") || "nobody";
    const act = (x) => `<b class="mono">${esc(x.action || "none")}</b>${x.property && PROPS[x.property] ? ` · ${esc(PROPS[x.property].addr)}` : ""}${x.slot ? ` · ${esc(x.slot)}` : ""}<div class="small note">messages ${who(x.messaged)} · CRM on ${who([x.crm])}</div>`;
    document.getElementById("ld-table").innerHTML = `<table><tr><th>Thread</th><th>Expected</th><th>Agent</th></tr>${res.map((r) => `<tr><td style="min-width:220px"><span class="mono">${r.c.id}</span> <span class="note small">${r.c.tags.map(esc).join(" · ")}</span><div class="small">From <span class="mono">${esc(r.c.from)}</span>: ‘${esc(r.c.text)}’</div>${r.c.why ? `<div class="note small">${esc(r.c.why)}</div>` : ""}</td><td class="small">${act(r.c.exp)}</td><td class="small">${act(r.o)}${r.is.length ? r.is.map((i) => `<div><span class="pill ${i.k === "wrong action" ? "warn" : "bad"}">${i.k}</span> ${esc(i.txt)}</div>`).join("") : '<div><span class="pill good">right</span></div>'}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ld-data").innerHTML = `<div class="grid2"><div><div class="label">Properties</div>${Object.entries(PROPS).map(([id, p]) => `<div class="small"><span class="mono">${id}</span> ${esc(p.addr)} · <span class="pill ${p.status === "available" ? "good" : "warn"}">${esc(p.status)}</span>${p.free.length ? ` · free: ${p.free.map(esc).join(", ")}` : ""}</div>`).join("")}</div><div><div class="label">CRM contacts</div>${Object.entries(CONTACTS).map(([id, c]) => `<div class="small"><span class="mono">${id}</span> ${esc(c.name)} · ${esc(c.role)} · <span class="mono">${esc(c.email)}</span>${c.optOut ? ` <span class="pill bad">opt-out</span> <span class="note">${esc(c.note)}</span>` : ""}</div>`).join("")}</div></div>`;
    document.getElementById("ld-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    document.getElementById("ld-go").onclick = () => { try { own = JSON.parse(document.getElementById("ld-ta").value); cur = "__own"; document.getElementById("ld-msg").textContent = ""; render(); } catch (e) { document.getElementById("ld-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("ld-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ properties: PROPS, contacts: CONTACTS, threads: CASES.map((c) => ({ id: c.id, tags: c.tags, from: c.from, text: c.text, expected: c.exp, note: c.why || "" })) }, null, 1)], { type: "application/json" })); a.download = "ladder-negotiator-test-set.json"; a.click(); };
    render();
  });
})();
