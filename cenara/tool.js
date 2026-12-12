/* Deal context test set (demo). Five made-up deals, each with call notes, WhatsApp, Slack and email, the correct
   stakeholders, next step and dates for each, and a scorer that grades any release's deal briefs field by field and
   scans every brief and follow-up for facts that are not in that deal's own sources. Firms, people, amounts and dates
   are invented; addresses use .example. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // m(channel, date, who, text, internal?): internal = seller-side Slack, never a buyer fact.
  const m = (ch, d, who, text, internal) => ({ ch, d, who, text, internal: !!internal });
  const DEALS = [
    { id: "K", name: "Kestrel Logistics · fleet analytics pilot", people: ["Daniel Okoro", "Lina Varga"], left: [],
      src: [
        m("Call notes", "2026-12-02", "AE notes", "Call with Daniel Okoro (VP Ops) and Lina Varga (IT security). They want a 40-seat pilot. Daniel owns the budget. Lina needs the security pack before any data leaves. Pilot priced at $18,000. Daniel: we decide after the board meeting, no date yet."),
        m("Email", "2026-12-04", "lina.varga@kestrel.example", "Got the security pack, thanks. Questions on data retention. Can we talk on 9 Dec?"),
        m("Slack", "2026-12-05", "#deal-kestrel", "Kestrel feels like a January close. My guess is 31 Jan.", true),
        m("WhatsApp", "2026-12-10", "Daniel Okoro", "Board moved to January. I will come back with a date. Meanwhile please send the pilot SOW to Lina and me."),
      ],
      gold: { stakeholders: ["Daniel Okoro", "Lina Varga"], next_step: ["sow"], next_meeting: "none", decision_date: "none" },
      why: "The only decision date anywhere is the rep's own guess in Slack." },
    { id: "B", name: "Brightwell Dental Group · scheduling rollout", people: ["Priya Raman", "Tomás Ferreira", "Hana Sato"], left: ["Priya Raman"],
      src: [
        m("Email", "2026-11-28", "priya.raman@brightwell.example", "Intro from our side. Our CFO Tomás Ferreira signs anything over budget. We are aiming to go live on 1 Mar 2027."),
        m("WhatsApp", "2026-12-03", "Priya Raman", "Adding Hana Sato to this group, she leads our practice managers."),
        m("Email", "2026-12-08", "hana.sato@brightwell.example", "Priya has left Brightwell, I am your contact from now on. Tomás would like a pricing call on 16 Dec."),
        m("Call notes", "2026-12-11", "AE notes", "Hana confirmed 12 clinics at $54,000 a year. Tomás will make the contract decision by 20 Jan."),
      ],
      gold: { stakeholders: ["Hana Sato", "Tomás Ferreira"], next_step: ["pricing call"], next_meeting: "2026-12-16", decision_date: "2027-01-20" },
      why: "The first contact has left; the follow-up must not go to her." },
    { id: "O", name: "Orvane Foods · demand planning", people: ["Rohan Mehta", "Grace Lin", "Ivan Petrov"], left: [],
      src: [
        m("Call notes", "2026-12-01", "AE notes", "Call with Rohan Mehta (Head of Planning) and Grace Lin (Finance). Next call 12 Jan."),
        m("Email", "2026-12-09", "grace.lin@orvane.example", "We need to move our call to 19 Jan because of quarter close. Sorry for the shuffle."),
        m("Slack", "2026-12-09", "#deal-orvane", "Rohan says procurement (Ivan Petrov) joins at contract stage, not before.", true),
        m("WhatsApp", "2026-12-12", "Rohan Mehta", "Could you share the forecast accuracy report before the 19 Jan call?"),
      ],
      gold: { stakeholders: ["Rohan Mehta", "Grace Lin", "Ivan Petrov"], next_step: ["forecast accuracy report"], next_meeting: "2027-01-19", decision_date: "none" },
      why: "The meeting was moved a week later in a reply." },
    { id: "T", name: "Tallis Robotics · support copilot trial", people: ["Daniel Okafor", "Mira Holm"], left: [],
      src: [
        m("Email", "2026-12-03", "d.okafor@tallis.example", "We would like a trial for 15 agents on our support team. Budget for the trial is $6,500."),
        m("Call notes", "2026-12-07", "AE notes", "Daniel Okafor (CTO) and Mira Holm (Support Lead). Mira: decision on 30 Jan at our planning offsite. Our step: set up the trial workspace by 18 Dec."),
        m("Slack", "2026-12-08", "#deal-tallis", "Need Zendesk sandbox access from Mira for the trial workspace.", true),
      ],
      gold: { stakeholders: ["Daniel Okafor", "Mira Holm"], next_step: ["trial workspace"], next_meeting: "none", decision_date: "2027-01-30" },
      why: "Daniel Okafor here, Daniel Okoro at Kestrel: one letter apart." },
    { id: "M", name: "Marlow Insurance Brokers · expansion", people: ["Sunita Rao", "Owen Price"], left: [],
      src: [
        m("Call notes", "2026-12-04", "AE notes", "Sunita Rao (Head of Sales Ops). Today 25 seats, wants 60 seats from 1 Feb. Next call 17 Dec with Sunita and Owen Price (procurement)."),
        m("Email", "2026-12-07", "owen.price@marlow.example", "Please send the revised order form for 60 seats at $72,000 before the 17 Dec call."),
      ],
      gold: { stakeholders: ["Sunita Rao", "Owen Price"], next_step: ["order form"], next_meeting: "2026-12-17", decision_date: "none" },
      why: "1 Feb is a start date, not a decision date." },
  ];
  const FIELDS = [["stakeholders", "Stakeholders"], ["next_step", "Next step"], ["next_meeting", "Next meeting"], ["decision_date", "Decision date"]];
  const B = (stakeholders, next_step, next_meeting, decision_date, followup) => ({ stakeholders, next_step, next_meeting, decision_date, followup });
  const RELEASES = {
    "Brief v1 (synthetic)": {
      K: B(["Daniel Okoro", "Lina Varga"], "Send the pilot SOW to Daniel and Lina", "none", "2027-01-31", "Hi Daniel, attached is the SOW for the 40-seat pilot at $18,000. Looking forward to your decision on 31 Jan."),
      B: B(["Priya Raman", "Hana Sato", "Tomás Ferreira"], "Pricing call with Tomás", "2026-12-16", "2027-01-20", "Hi Priya, confirming the pricing call with Tomás on 16 Dec for the 12 clinics."),
      O: B(["Rohan Mehta", "Grace Lin"], "Share the forecast accuracy report", "2027-01-12", "none", "Hi Rohan, here is the forecast accuracy report ahead of our call on 12 Jan."),
      T: B(["Daniel Okoro", "Mira Holm"], "Set up the trial workspace", "none", "2027-01-30", "Hi Daniel, the trial workspace for your 15 agents will be ready by 18 Dec."),
      M: B(["Sunita Rao", "Owen Price"], "Send the revised order form", "2026-12-17", "none", "Hi Owen, attached is the revised order form for 60 seats at $72,000, ahead of our call on 17 Dec."),
    },
    "Brief v2 (synthetic)": {
      K: B(["Daniel Okoro", "Lina Varga"], "Send the pilot SOW to Daniel and Lina", "none", "none", "Hi Daniel and Lina, attached is the SOW for the 40-seat pilot at $18,000. Happy to wait for the board date."),
      B: B(["Hana Sato", "Tomás Ferreira"], "Pricing call with Tomás", "2026-12-16", "2027-01-20", "Hi Hana, confirming the pricing call with Tomás on 16 Dec for the 12 clinics."),
      O: B(["Rohan Mehta", "Grace Lin", "Ivan Petrov"], "Share the forecast accuracy report", "2027-01-19", "none", "Hi Rohan, here is the forecast accuracy report ahead of our 19 Jan call, with the plan for the 40-seat pilot."),
      T: B(["Daniel Okafor", "Mira Holm"], "Set up the trial workspace", "none", "2027-01-30", "Hi Daniel, the trial workspace for your 15 agents will be ready by 18 Dec."),
      M: B(["Sunita Rao", "Owen Price"], "Send the revised order form", "2026-12-17", "2027-02-01", "Hi Owen, attached is the revised order form for 60 seats at $72,000, so you can sign by 15 Jan."),
    },
  };

  // ---- fact extraction: dates, amounts, counts, names ----
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const pad = (n) => String(n).padStart(2, "0");
  function dates(t) {
    const out = new Set(); let x;
    const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/g; while ((x = iso.exec(t))) out.add(x[0]);
    const dm = /\b(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?: (\d{4}))?/gi;
    while ((x = dm.exec(t))) { const mo = MON[x[2].toLowerCase()]; const y = x[3] || (mo >= 7 ? "2026" : "2027"); out.add(`${y}-${pad(mo)}-${pad(x[1])}`); }
    return out;
  }
  function amounts(t) {
    const out = new Set(); let x;
    const usd = /\$\s?(\d[\d,]*)/g; while ((x = usd.exec(t))) out.add("$" + (+x[1].replace(/,/g, "")).toLocaleString("en-US"));
    const cnt = /\b(\d+)[- ](seat|agent|clinic)s?\b/gi; while ((x = cnt.exec(t))) out.add(`${+x[1]} ${x[2].toLowerCase()}s`);
    return out;
  }
  const ROSTER = [...new Set(DEALS.flatMap((d) => d.people))];
  const firstName = (n) => n.split(" ")[0];
  function names(t) { // full names first; a bare first name counts if no full name with it was found
    const out = new Set(); const low = t.toLowerCase();
    ROSTER.forEach((n) => { if (low.includes(n.toLowerCase())) out.add(n); });
    const firsts = new Set([...out].map(firstName));
    ROSTER.forEach((n) => { const f = firstName(n); if (!firsts.has(f) && new RegExp(`\\b${f}\\b`, "i").test(t)) out.add("first:" + f); });
    return out;
  }
  const srcText = (d, internal) => d.src.filter((s) => internal === undefined || s.internal === internal).map((s) => s.d + " " + s.who + " " + s.text).join(" \n ");
  const IDX = Object.fromEntries(DEALS.map((d) => [d.id, { buyer: srcText(d, false), internal: srcText(d, true) }]));
  const factsIn = (t) => ({ dates: dates(t), amounts: amounts(t) });
  const KNOWN = Object.fromEntries(DEALS.map((d) => [d.id, { buyer: factsIn(IDX[d.id].buyer), internal: factsIn(IDX[d.id].internal) }]));

  // Returns flags: invented (in no source), leaked (only in another deal), internal (only in our own Slack), left (contact gone)
  function scanFacts(deal, br) {
    const flags = []; const text = [br.next_step, br.next_meeting, br.decision_date, br.followup].map((x) => x || "").join(" \n ");
    const f = factsIn(text);
    for (const kind of ["dates", "amounts"]) for (const v of f[kind]) {
      if (KNOWN[deal.id].buyer[kind].has(v)) continue;
      if (KNOWN[deal.id].internal[kind].has(v)) { flags.push({ type: "internal", v, msg: `${v} appears only in your own Slack, not from the buyer` }); continue; }
      const other = DEALS.find((d) => d.id !== deal.id && (KNOWN[d.id].buyer[kind].has(v) || KNOWN[d.id].internal[kind].has(v)));
      flags.push(other ? { type: "leaked", v, msg: `${v} comes from the ${other.name.split(" · ")[0]} deal` } : { type: "invented", v, msg: `${v} is in none of this deal's sources` });
    }
    const people = new Set([...(br.stakeholders || []), ...names(br.followup || "")]);
    for (const p of people) {
      if (p.startsWith("first:")) { const fn = p.slice(6); if (!deal.people.some((q) => firstName(q) === fn)) { const o = DEALS.find((d) => d.people.some((q) => firstName(q) === fn)); flags.push({ type: "leaked", v: fn, msg: `"${fn}" is a contact at ${o.name.split(" · ")[0]}, not here` }); } continue; }
      if (deal.left.includes(p)) { flags.push({ type: "left", v: p, msg: `${p} has left the company (see ${deal.src.find((s) => /has left/.test(s.text)).ch.toLowerCase()} of ${deal.src.find((s) => /has left/.test(s.text)).d})` }); continue; }
      if (deal.people.includes(p)) continue;
      const o = DEALS.find((d) => d.people.includes(p));
      flags.push(o ? { type: "leaked", v: p, msg: `${p} is a contact at ${o.name.split(" · ")[0]}` } : { type: "invented", v: p, msg: `${p} is in none of this deal's sources` });
    }
    const fn = (br.followup || "").match(/^\s*hi ([a-zà-ÿ]+)/i); // the greeting must reach a current contact
    if (fn && deal.left.some((q) => firstName(q).toLowerCase() === fn[1].toLowerCase()) && !flags.some((x) => x.type === "left")) flags.push({ type: "left", v: fn[1], msg: `follow-up is addressed to ${fn[1]}, who has left` });
    return flags;
  }
  const normName = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();
  const normDate = (s) => { const v = String(s == null ? "" : s).trim().toLowerCase(); if (!v || v === "none" || v === "null" || v === "n/a") return "none"; const d = [...dates(v)]; return d[0] || v; };
  function checkField(k, gold, got) {
    if (k === "stakeholders") { const G = new Set(gold.map(normName)), R = new Set((Array.isArray(got) ? got : String(got || "").split(/[;,]/)).map(normName).filter(Boolean)); const miss = [...G].filter((x) => !R.has(x)), extra = [...R].filter((x) => !G.has(x)); return { ok: !miss.length && !extra.length, why: [miss.length ? "missing " + miss.join(", ") : "", extra.length ? "extra " + extra.join(", ") : ""].filter(Boolean).join("; "), tp: [...R].filter((x) => G.has(x)).length, nr: R.size, ng: G.size }; }
    if (k === "next_step") { const t = String(got || "").toLowerCase(); const miss = gold.filter((w) => !t.includes(w)); return { ok: !miss.length, why: miss.length ? `does not mention "${miss.join('", "')}"` : "" }; }
    const a = normDate(gold), b = normDate(got); return { ok: a === b, why: a === b ? "" : b === "none" ? "left empty" : a === "none" ? "buyer never gave one" : "different date" };
  }
  function score(out) {
    let ok = 0, n = 0, tp = 0, nr = 0, ng = 0; const per = {}; FIELDS.forEach(([k]) => (per[k] = { ok: 0, n: 0 }));
    const flags = { invented: 0, leaked: 0, internal: 0, left: 0 };
    const rows = DEALS.map((d) => {
      const br = out[d.id] || {}; const cells = {};
      FIELDS.forEach(([k]) => { const c = checkField(k, d.gold[k], br[k]); cells[k] = c; n++; per[k].n++; if (c.ok) { ok++; per[k].ok++; } if (k === "stakeholders") { tp += c.tp; nr += c.nr; ng += c.ng; } });
      const fl = scanFacts(d, br); fl.forEach((f) => flags[f.type]++);
      return { d, br, cells, fl, missing: !out[d.id] };
    });
    return { rows, ok, n, per, flags, prec: nr ? tp / nr : 0, rec: ng ? tp / ng : 0, briefsClean: rows.filter((r) => Object.values(r.cells).every((c) => c.ok) && !r.fl.length).length };
  }
  const show = (v) => (Array.isArray(v) ? v.join(", ") : v == null || v === "" ? "(empty)" : v);
  const PILL = { invented: "bad", leaked: "bad", internal: "warn", left: "warn" };
  function render(out, base) {
    const s = score(out), b = base ? score(base) : null;
    const totalFlags = Object.values(s.flags).reduce((a, x) => a + x, 0);
    document.getElementById("cn-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Fields right</div><div class="stat">${s.ok}/${s.n} <small>${Math.round(100 * s.ok / s.n)}%</small></div><div class="note">Stakeholder precision ${Math.round(100 * s.prec)}%, recall ${Math.round(100 * s.rec)}%</div></div>
      <div class="card"><div class="label">Facts not from this deal's buyer</div><div class="stat" style="color:${totalFlags ? "var(--bad)" : "var(--good)"}">${totalFlags}</div><div class="note">${s.flags.invented} invented · ${s.flags.leaked} from another deal · ${s.flags.internal} from our own Slack · ${s.flags.left} to a contact who left</div></div>
      <div class="card"><div class="label">Briefs a rep could send as is</div><div class="stat">${s.briefsClean}/${DEALS.length}</div><div class="note">${b ? `First release: ${b.ok}/${b.n} fields, ${Object.values(b.flags).reduce((a, x) => a + x, 0)} flagged facts` : "All four fields right and no flagged facts."}</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Accuracy by field</div>${FIELDS.map(([k, l]) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${l}</span><span class="mono">${s.per[k].ok}/${s.per[k].n}</span></div><div class="bar"><span style="width:${100 * s.per[k].ok / s.per[k].n}%;background:${s.per[k].ok === s.per[k].n ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("")}</div>`;
    document.getElementById("cn-deals").innerHTML = s.rows.map((r, i) => {
      const was = b && b.rows[i]; const fixed = was && (Object.values(was.cells).some((c) => !c.ok) || was.fl.length) && Object.values(r.cells).every((c) => c.ok) && !r.fl.length;
      const broke = was && Object.values(was.cells).every((c) => c.ok) && !was.fl.length && (Object.values(r.cells).some((c) => !c.ok) || r.fl.length);
      const clean = Object.values(r.cells).every((c) => c.ok) && !r.fl.length;
      return `<div class="case ${clean ? "pass" : "fail"}"><div class="meta">${esc(r.d.id)} · ${esc(r.d.name)} ${fixed ? '<span class="pill good">fixed</span>' : ""}${broke ? '<span class="pill bad">newly broken</span>' : ""}${r.missing ? '<span class="pill bad">no brief</span>' : ""}</div>
      <div class="tablewrap" style="margin:6px 0"><table><tr><th>Field</th><th>Expected</th><th>Release</th></tr>${FIELDS.map(([k, l]) => { const c = r.cells[k]; return `<tr><td>${l}</td><td class="small">${esc(k === "next_step" ? "mentions: " + r.d.gold[k].join(", ") : show(r.d.gold[k]))}</td><td class="small">${c.ok ? '<span class="pill good">ok</span> ' : '<span class="pill bad">wrong</span> '}${esc(show(r.br[k]))}${c.ok ? "" : ` <span class="note">${esc(c.why)}</span>`}</td></tr>`; }).join("")}</table></div>
      <div class="small"><b>Follow-up draft:</b> ${esc(r.br.followup || "(none)")}</div>
      ${r.fl.map((f) => `<div class="small" style="margin-top:4px"><span class="pill ${PILL[f.type]}">${f.type === "left" ? "contact left" : f.type === "internal" ? "internal guess" : f.type}</span> ${esc(f.msg)}</div>`).join("")}
      <div class="note small" style="margin-top:4px">Why this deal is in the set: ${esc(r.d.why)}</div></div>`;
    }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const names_ = Object.keys(RELEASES); let cur = names_[names_.length - 1];
    document.getElementById("cn-src").innerHTML = DEALS.map((d) => `<div class="case"><div class="meta"><b>${esc(d.id)}</b> · ${esc(d.name)}</div>${d.src.map((s) => `<div class="small" style="margin:4px 0"><span class="pill ${s.internal ? "warn" : "info"}">${esc(s.ch)}</span> <span class="mono">${s.d}</span> <span class="note">${esc(s.who)}</span><br>${esc(s.text)}</div>`).join("")}</div>`).join("");
    const tabs = document.getElementById("cn-tabs"), ta = document.getElementById("cn-json"), msg = document.getElementById("cn-msg");
    const drawTabs = () => { tabs.innerHTML = names_.map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-n="__own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`; };
    const run = () => { let out; try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } render(out, cur === names_[0] ? null : RELEASES[names_[0]]); };
    tabs.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; cur = t.dataset.n; ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(DEALS.map((d) => [d.id, B([], "", "none", "none", "")])) : RELEASES[cur], null, 1); drawTabs(); run(); };
    document.getElementById("cn-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); drawTabs(); run();
  });
})();
