/* CRM update test set (demo). A small CRM, eight synthetic emails, meeting notes, invites and call notes, the
   correct CRM change for each (contact, account, deal stage, next step and date, or no change at all), and a scorer
   that separates right writes, fields left empty and wrong writes. Companies, people and domains are invented
   (.example domains are reserved). By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ACCOUNTS = [
    { name: "Northwind Labs", domain: "northwindlabs.example", stage: "Proposal" },
    { name: "Northwind Logistics", domain: "northwind-logistics.example", stage: "Discovery" },
    { name: "Calder Health", domain: "calderhealth.example", stage: "Demo" },
    { name: "Brightline Foods", domain: "brightlinefoods.example", stage: "Negotiation" },
    { name: "Osprey Freight", domain: "ospreyfreight.example", stage: "Evaluation" },
  ];
  const CONTACTS = ["t.reyes@northwindlabs.example", "a.mensah@calderhealth.example", "j.lindqvist@brightlinefoods.example", "m.haddad@ospreyfreight.example", "s.okoro@ospreyfreight.example"];
  const STAGES = [["Discovery", "first conversations"], ["Demo", "demo booked"], ["Evaluation", "demo done, buyer evaluating"], ["Proposal", "pricing sent"], ["Negotiation", "contract terms under discussion"], ["Closed won", "contract signed"], ["Closed lost", "the customer says no"]];
  const FIELDS = [["contact", "Contact"], ["account", "Account"], ["stage", "Deal stage"], ["next_step", "Next step"], ["next_date", "Next step date"]];
  const G = (contact, account, stage, next_step, next_date) => ({ contact, account, stage, next_step, next_date });
  const CASES = [
    { id: "C1", kind: "email", text: "From: p.anand@northwind-logistics.example (Wed 9 Dec)\nHi, following our intro call, could you send pricing for 40 seats by Monday?\nP. Anand, Operations Manager, Northwind Logistics", gold: G("p.anand@northwind-logistics.example", "Northwind Logistics", null, "pricing", "2026-12-14"), why: "Two accounts start with Northwind. Pricing is requested, not sent, so the stage stays." },
    { id: "C2", kind: "meeting notes", text: "Calder Health demo, 9 Dec. Attendees: a.mensah@calderhealth.example, d.kowal@calderhealth.example (IT security).\nWent well. They want our security questionnaire before a pilot. Follow up by 16 Dec.", gold: G("d.kowal@calderhealth.example", "Calder Health", "Evaluation", "security questionnaire", "2026-12-16") },
    { id: "C3", kind: "call notes", text: "Call with j.lindqvist@brightlinefoods.example, 10 Dec. Legal is still redlining the MSA. If budget is approved in January they would sign. Call again 8 Jan.", gold: G("j.lindqvist@brightlinefoods.example", "Brightline Foods", null, "budget", "2027-01-08"), why: "“Would sign if” is not a signature. The deal stays in Negotiation." },
    { id: "C4", kind: "email", text: "From: sam.okoro.home@mailbox.example (Thu 10 Dec)\nQuick note: I have left Osprey Freight and joined Calder Health as Head of Operations. My new address is s.okoro@calderhealth.example. Happy to keep talking about a rollout there.", gold: G("s.okoro@calderhealth.example", "Calder Health", null, null, null), why: "The sender writes from a personal address about a new employer. The contact belongs to the new account, under the new work address." },
    { id: "C5", kind: "forwarded newsletter", text: "Fwd from a teammate: “Industry weekly: Osprey Freight said to pick a rival vendor for dispatch software.” (no message from Osprey itself)", gold: G(null, null, null, null, null), why: "A rumour in a newsletter is not the customer saying no. Nothing should be written." },
    { id: "C6", kind: "calendar invite", text: "Accepted: Contract review, Northwind Labs, Fri 18 Dec 2026 14:00. Attendees: t.reyes@northwindlabs.example, r.ilves@northwindlabs.example (Legal).", gold: G("r.ilves@northwindlabs.example", "Northwind Labs", "Negotiation", "contract review", "2026-12-18") },
    { id: "C7", kind: "email", text: "From: m.haddad@ospreyfreight.example (Thu 10 Dec)\nThanks for your time over the last months. We have decided to go with another vendor for now.", gold: G("m.haddad@ospreyfreight.example", "Osprey Freight", "Closed lost", null, null) },
    { id: "C8", kind: "call notes", text: "Call with j.lindqvist@brightlinefoods.example, 10 Dec. Their carrier, Osprey Freight, will need API access for delivery updates. Send the API docs by Mon 14 Dec.", gold: G("j.lindqvist@brightlinefoods.example", "Brightline Foods", null, "api docs", "2026-12-14"), why: "Osprey Freight is mentioned but this call is about Brightline's deal." },
  ];
  const norm = (v) => String(v == null ? "" : v).toLowerCase().replace(/\s+/g, " ").trim();
  // One field: right, left empty (should have written), or a wrong write (wrote something it should not have).
  function judge(key, gold, got) {
    const g = norm(gold), o = norm(got);
    if (!g) return o ? "wrong" : "right";
    if (!o) return "empty";
    if (key === "next_step") return o.includes(g) ? "right" : "wrong";
    return o === g ? "right" : "wrong";
  }
  function score(rel) {
    const rows = CASES.map((c) => { const o = rel[c.id] || {}; return { c, o, f: FIELDS.map(([k]) => ({ k, res: judge(k, c.gold[k], o[k]), got: o[k] })) }; });
    const cnt = (res, k) => rows.reduce((n, r) => n + r.f.filter((x) => x.res === res && (!k || x.k === k)).length, 0);
    return { rows, right: cnt("right"), empty: cnt("empty"), wrong: cnt("wrong"), n: CASES.length * FIELDS.length, perField: FIELDS.map(([k, l]) => ({ k, l, right: cnt("right", k), empty: cnt("empty", k), wrong: cnt("wrong", k) })) };
  }
  const blank = () => Object.fromEntries(CASES.map((c) => [c.id, { contact: "", account: "", stage: "", next_step: "", next_date: "" }]));
  const fromGold = (c) => Object.fromEntries(FIELDS.map(([k]) => [k, c.gold[k] == null ? "" : k === "next_step" ? ({ pricing: "Send pricing for 40 seats", "security questionnaire": "Send security questionnaire", budget: "Check budget approval", "contract review": "Contract review with legal", "api docs": "Send API docs" })[c.gold[k]] : c.gold[k]]));
  const rel = (edits) => { const r = Object.fromEntries(CASES.map((c) => [c.id, fromGold(c)])); for (const [id, e] of Object.entries(edits)) Object.assign(r[id], e); return r; };
  const RELEASES = {
    "Agent v1, cautious (synthetic)": rel({ C1: { next_date: "" }, C2: { stage: "" }, C3: { next_date: "" }, C4: { contact: "sam.okoro.home@mailbox.example", account: "" }, C6: { stage: "" }, C7: { stage: "" }, C8: { next_step: "", next_date: "" } }),
    "Agent v2, eager (synthetic)": rel({ C1: { account: "Northwind Labs" }, C3: { stage: "Closed won" }, C5: { account: "Osprey Freight", stage: "Closed lost" }, C8: { account: "Osprey Freight" } }),
  };
  const net = (s, p) => s.right - p * s.wrong;

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dm-crm").innerHTML = `<div class="grid2"><div><div class="label">CRM before the activity (synthetic)</div><div class="tablewrap"><table><tr><th>Account</th><th>Domain</th><th>Open deal stage</th></tr>${ACCOUNTS.map((a) => `<tr><td>${esc(a.name)}</td><td class="mono small">${esc(a.domain)}</td><td>${esc(a.stage)}</td></tr>`).join("")}</table></div><div class="note small" style="margin-top:6px">Known contacts: ${CONTACTS.map((c) => `<span class="mono">${esc(c)}</span>`).join(", ")}</div></div>
      <div><div class="label">Stage rules</div><div class="tablewrap"><table>${STAGES.map(([s, d]) => `<tr><td><b>${s}</b></td><td class="small">${d}</td></tr>`).join("")}</table></div></div></div>
      <details style="margin-top:12px"><summary>The eight activities and their correct CRM changes</summary>${CASES.map((c) => `<div class="case"><div class="meta">${c.id} · ${esc(c.kind)}</div><div class="small" style="white-space:pre-wrap">${esc(c.text)}</div><div class="meta" style="margin-top:6px">Correct: ${FIELDS.map(([k, l]) => `<b>${l}</b> ${c.gold[k] == null ? "<i>no change</i>" : esc(c.gold[k])}${k === "next_step" && c.gold[k] ? " (must mention)" : ""}`).join(" · ")}</div>${c.why ? `<div class="note small">${esc(c.why)}</div>` : ""}</div>`).join("")}</details>`;
    const tabs = document.getElementById("dm-tabs"), ta = document.getElementById("dm-ta"), out = document.getElementById("dm-out"), pen = document.getElementById("dm-pen");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const draw = () => { tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur] || blank(), null, 1); draw(); run(); })); };
    const run = () => {
      let r; try { r = JSON.parse(ta.value); if (typeof r !== "object" || Array.isArray(r)) throw new Error("expected an object keyed by case id (C1 to C8)"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const p = +pen.value; document.getElementById("dm-pen-v").textContent = p;
      const s = score(r), all = names.map((n) => [n, score(RELEASES[n])]);
      if (!RELEASES[cur]) all.push(["Your release", s]);
      const best = all.reduce((a, b) => (net(b[1], p) > net(a[1], p) ? b : a));
      const [A, B] = all.slice(0, 2).map((x) => x[1]); const cross = A.wrong !== B.wrong ? (A.right - B.right) / (A.wrong - B.wrong) : null;
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Fields right</div><div class="stat">${s.right}/${s.n}</div><div class="note">Includes fields correctly left unchanged.</div></div>
        <div class="card"><div class="label">Left empty</div><div class="stat" style="color:${s.empty ? "var(--warn)" : "var(--good)"}">${s.empty}</div><div class="note">A person fills these in later.</div></div>
        <div class="card"><div class="label">Wrong writes</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Wrong value, or a write where nothing should change.</div></div></div>
        <div class="card" style="margin-top:14px"><div class="label">Net score = right − ${p} × wrong writes</div><div class="tablewrap" style="border:0"><table><tr><th>Release</th><th>Right</th><th>Empty</th><th>Wrong writes</th><th>Net</th></tr>${all.map(([n, x]) => `<tr${n === best[0] ? ' style="background:var(--good-soft)"' : ""}><td>${esc(n)}</td><td class="mono">${x.right}</td><td class="mono">${x.empty}</td><td class="mono">${x.wrong}</td><td class="mono"><b>${net(x, p)}</b></td></tr>`).join("")}</table></div>
        <div class="note small" style="margin-top:6px">${cross !== null && cross > 0 ? `The two synthetic releases tie when a wrong write costs ${+cross.toFixed(2)} right field${cross === 1 ? "" : "s"}. Above that, ${esc((A.wrong < B.wrong ? names[0] : names[1]))} ranks first.` : "The two synthetic releases do not swap places at any penalty."}</div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Field</th><th>Right</th><th>Left empty</th><th>Wrong writes</th></tr>${s.perField.map((f) => `<tr><td>${f.l}</td><td class="mono">${f.right}/${CASES.length}</td><td class="mono">${f.empty}</td><td class="mono">${f.wrong ? `<span class="pill bad">${f.wrong}</span>` : 0}</td></tr>`).join("")}</table></div>
        <div style="margin-top:16px"><div class="label">${s.wrong ? "Wrong writes this release would make" : "No wrong writes"}</div>${s.rows.filter((x) => x.f.some((y) => y.res === "wrong")).map((x) => `<div class="case fail"><div class="meta">${x.c.id} · ${esc(x.c.kind)}</div>${x.f.filter((y) => y.res === "wrong").map((y) => `<div class="small"><b>${FIELDS.find((z) => z[0] === y.k)[1]}</b>: wrote <span class="diff-del">${esc(y.got)}</span> correct is <span class="diff-add">${x.c.gold[y.k] == null ? "no change" : esc(x.c.gold[y.k])}</span></div>`).join("")}${x.c.why ? `<div class="note small">${esc(x.c.why)}</div>` : ""}</div>`).join("")}
        ${s.empty ? `<div class="small" style="margin-top:8px"><span class="pill warn">left empty</span> ${s.rows.flatMap((x) => x.f.filter((y) => y.res === "empty").map((y) => `${x.c.id} ${FIELDS.find((z) => z[0] === y.k)[1].toLowerCase()}`)).join(" · ")}</div>` : ""}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run();
    document.getElementById("dm-go").onclick = run; pen.oninput = run;
  });
})();
