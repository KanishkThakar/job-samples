/* Webinar lead sync checks (demo). Four synthetic webinars with full event logs (registrations, joins and leaves,
   chat, poll answers, call-to-action clicks) and a synthetic CRM snapshot written by a sync with planted faults.
   The checks rebuild each person's engagement from the events, compare it with the CRM, and write a short
   per-webinar report. People, companies and emails are invented (.example domains). By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const FIRST = ["Aino", "Bilal", "Clara", "Dev", "Elin", "Farid", "Greta", "Hugo", "Ines", "Jonas", "Kaia", "Leo", "Maja", "Nils", "Olga", "Pavel", "Rosa", "Sami", "Tilde", "Umar", "Vera", "Wilma", "Yusuf", "Zoe"];
  const LAST = ["Berg", "Castell", "Dahl", "Ekman", "Fors", "Grahn", "Holm", "Ivarsson", "Juhl", "Krantz", "Lind", "Moberg", "Nyqvist", "Orre", "Palm", "Rask", "Sund", "Thorn", "Vik", "Wall"];
  const COMPANIES = ["Blorvik", "Quenzaro", "Mivotta", "Drakkly", "Ostrabel", "Fennwyx", "Talqora", "Zubrinet"];
  // Engagement score rule used by this demo (synthetic). The CRM is expected to hold the same number.
  const RULE = { registered: 5, attended: 15, watchedHalf: 10, chat: 3, chatMax: 3, poll: 5, cta: 20 };
  const WEBINARS = [
    { id: "W1", title: "Spring product update", date: "4 March", n: 64, dur: 45, polls: 2, fault: "outage" },
    { id: "W2", title: "Hiring playbook live", date: "18 March", n: 52, dur: 40, polls: 1, fault: "dupes" },
    { id: "W3", title: "Customer panel: onboarding", date: "1 April", n: 58, dur: 50, polls: 2, fault: "early" },
    { id: "W4", title: "Pricing questions answered", date: "15 April", n: 47, dur: 35, polls: 3, fault: "score" },
  ];
  const norm = (e) => String(e || "").trim().toLowerCase();

  // ---------- synthetic events ----------
  function makeEvents(w, r, people) {
    const ev = []; const used = new Set();
    for (let k = 0; k < w.n; k++) {
      let f, l; do { f = FIRST[Math.floor(r() * FIRST.length)]; l = LAST[Math.floor(r() * LAST.length)]; } while (used.has(f + l)); used.add(f + l);
      const co = COMPANIES[Math.floor(r() * COMPANIES.length)];
      let email = `${f}.${l}@${co.toLowerCase()}.example`.toLowerCase();
      if (w.fault === "dupes" && k % 13 === 5) email = `${f}.${l}@${co.toLowerCase()}.example`; // typed with capitals
      const p = { email, name: `${f} ${l}`, company: co }; people.push(p);
      let reg = -Math.round(20160 * r()); if (w.fault === "outage" && k % 12 === 3) reg = -2880 + Math.round(170 * r()); else if (reg > -2880 && reg < -2700) reg -= 400;
      ev.push({ t: reg, type: "register", email, name: p.name, company: co });
      if (r() < 0.56) {
        const late = r() < 0.22; let join = late ? 11 + Math.round((w.dur * 0.5) * r()) : Math.round(-2 + 9 * r());
        const brief = r() < 0.07; let leave = brief ? join + 0.5 : Math.min(w.dur, join + Math.max(2, Math.round((w.dur - join) * (0.25 + 0.75 * r()))));
        const sessions = [[join, leave]];
        if (!brief && leave < w.dur - 5 && r() < 0.3) { const j2 = leave + 2 + Math.round(3 * r()); sessions.push([j2, w.dur]); }
        for (const [a, b] of sessions) { ev.push({ t: a, type: "join", email }); ev.push({ t: b, type: "leave", email }); }
        const present = (t) => sessions.some(([a, b]) => t >= a && t <= b);
        if (r() < 0.32) { const m = 1 + Math.floor(r() * 4); for (let i = 0; i < m; i++) { const t = join + (leave - join) * r(); ev.push({ t: +t.toFixed(1), type: "chat", email }); } }
        for (let q = 0; q < w.polls; q++) { const t = Math.round((w.dur * (q + 1)) / (w.polls + 1)); if (present(t) && r() < 0.62) ev.push({ t, type: "poll", email, poll: `P${q + 1}`, answer: "ABC"[Math.floor(r() * 3)] }); }
        const tc = Math.round(w.dur * 0.85); if (present(tc) && r() < 0.45) ev.push({ t: tc, type: "cta", email });
      }
    }
    return ev.sort((a, b) => a.t - b.t);
  }

  // ---------- the sync under test (with the planted faults) ----------
  function sync(w, ev, crm, nextId, planted) {
    const contacts = new Map(); const byPerson = {};
    const key = (e) => (w.fault === "dupes" ? e.trim() : norm(e)); // fault: case-sensitive matching
    for (const e of ev) {
      if (e.type !== "register") continue;
      if (w.fault === "outage" && e.t >= -2880 && e.t <= -2700) { planted.push({ email: norm(e.email), type: "missing" }); continue; }
      const k = key(e.email);
      if (!contacts.has(k)) { const existing = crm.find((c) => key(c.email) === k && c.webinar === w.id); if (!existing) { const row = { crm_id: "9" + String(nextId.v++).padStart(5, "0"), email: e.email, name: e.name, webinar: w.id, status: "registered", score: RULE.registered }; crm.push(row); contacts.set(k, row); } }
      byPerson[norm(e.email)] = byPerson[norm(e.email)] || [];
    }
    if (w.fault === "dupes") {
      // the same people registered earlier from a lowercase form, so case-sensitive matching made a second record
      const caps = ev.filter((e) => e.type === "register" && e.email !== norm(e.email));
      for (const e of caps) { crm.push({ crm_id: "9" + String(nextId.v++).padStart(5, "0"), email: norm(e.email), name: e.name, webinar: w.id, status: "registered", score: RULE.registered }); planted.push({ email: norm(e.email), type: "duplicate" }); }
    }
    // engagement as the sync computes it
    const agg = {};
    for (const e of ev) { const a = (agg[norm(e.email)] = agg[norm(e.email)] || { joins: [], open: null, chat: 0, polls: 0, cta: 0 });
      if (e.type === "join") a.open = e.t; if (e.type === "leave") { a.joins.push([a.open, e.t]); a.open = null; }
      if (e.type === "chat") a.chat++; if (e.type === "poll") a.polls++; if (e.type === "cta") a.cta = 1; }
    for (const row of crm.filter((c) => c.webinar === w.id)) {
      const a = agg[norm(row.email)]; if (!a) continue;
      const joinedAt = a.joins.length ? a.joins[0][0] : null;
      const attended = joinedAt !== null && (w.fault !== "early" || joinedAt <= 10); // fault: status written 10 minutes in
      const watch = a.joins.reduce((s, [x, y]) => s + (y - x), 0);
      row.status = attended ? "attended" : "registered";
      row.score = RULE.registered + (joinedAt !== null ? RULE.attended : 0) + (watch >= w.dur / 2 ? RULE.watchedHalf : 0) + RULE.chat * Math.min(RULE.chatMax, a.chat)
        + (w.fault === "score" ? 0 : RULE.poll * a.polls + RULE.cta * a.cta); // fault: polls and CTA ignored
      if (w.fault === "early" && joinedAt !== null && joinedAt > 10) { row.score -= RULE.attended + (watch >= w.dur / 2 ? RULE.watchedHalf : 0); planted.push({ email: norm(row.email), type: "status" }, { email: norm(row.email), type: "score" }); }
      if (w.fault === "score" && a.polls + a.cta > 0) planted.push({ email: norm(row.email), type: "score" });
    }
    if (w.fault === "dupes") {
      // an attendee re-synced on join: second membership row for the same email
      const att = crm.filter((c) => c.webinar === w.id && c.status === "attended").slice(0, 2);
      for (const a of att) { crm.push({ ...a, crm_id: "9" + String(nextId.v++).padStart(5, "0") }); planted.push({ email: norm(a.email), type: "duplicate" }); }
      crm.push({ crm_id: "9" + String(nextId.v++).padStart(5, "0"), email: "qa-test@internal.example", name: "QA Test", webinar: w.id, status: "attended", score: 40 });
      planted.push({ email: "qa-test@internal.example", type: "orphan" });
    }
  }

  function build() {
    const r = rng(4102); const crm = [], nextId = { v: 10001 }, data = {};
    for (const w of WEBINARS) { const people = [], planted = []; const ev = makeEvents(w, r, people); sync(w, ev, crm, nextId, planted); data[w.id] = { w, ev, people, planted }; }
    return { crm, data };
  }

  // ---------- the checks (independent of the sync code above) ----------
  function engagement(w, ev, attendRule) {
    const P = {};
    for (const e of ev) {
      const k = norm(e.email); const p = (P[k] = P[k] || { email: k, name: "", registered: false, sessions: [], open: null, chat: 0, polls: new Set(), cta: false });
      if (e.type === "register") { p.registered = true; p.name = e.name; }
      else if (e.type === "join") p.open = e.t;
      else if (e.type === "leave" && p.open !== null) { p.sessions.push([p.open, Math.min(e.t, w.dur)]); p.open = null; }
      else if (e.type === "chat") p.chat++;
      else if (e.type === "poll") p.polls.add(e.poll);
      else if (e.type === "cta") p.cta = true;
    }
    for (const p of Object.values(P)) {
      p.watch = p.sessions.reduce((s, [a, b]) => s + Math.max(0, b - Math.max(a, 0)), 0);
      p.attended = attendRule === "any" ? p.sessions.length > 0 : p.watch >= 5;
      p.score = (p.registered ? RULE.registered : 0) + (p.sessions.length ? RULE.attended : 0) + (p.watch >= w.dur / 2 ? RULE.watchedHalf : 0) + RULE.chat * Math.min(RULE.chatMax, p.chat) + RULE.poll * p.polls.size + (p.cta ? RULE.cta : 0);
    }
    return P;
  }
  function check(D, crm, attendRule, tol) {
    const { w, ev } = D; const P = engagement(w, ev, attendRule); const rows = crm.filter((c) => c.webinar === w.id);
    const issues = [];
    for (const p of Object.values(P).filter((x) => x.registered)) {
      const m = rows.filter((c) => norm(c.email) === p.email);
      const what = `${p.sessions.length ? `joined, watched ${p.watch < 10 ? p.watch.toFixed(1) : p.watch.toFixed(0)} min` : "never joined"}${p.polls.size ? `, ${p.polls.size} poll answer${p.polls.size > 1 ? "s" : ""}` : ""}${p.cta ? ", clicked the CTA" : ""}`;
      if (!m.length) { issues.push({ type: "missing", email: p.email, p, detail: `Registered but not in the CRM (${what}).` }); continue; }
      if (m.length > 1) issues.push({ type: "duplicate", email: p.email, p, detail: `${m.length} CRM records: ${m.map((c) => `${c.crm_id} (${c.email})`).join(", ")}.` });
      const c = m[0];
      if ((c.status === "attended") !== p.attended) issues.push({ type: "status", email: p.email, p, detail: `CRM says ${c.status}; events say ${p.attended ? "attended" : "did not attend"} (${what}).` });
      if (Math.abs(c.score - p.score) > tol) issues.push({ type: "score", email: p.email, p, detail: `CRM score ${c.score}, engagement recorded gives ${p.score} (${what}).` });
    }
    for (const c of rows) if (!P[norm(c.email)] || !P[norm(c.email)].registered) issues.push({ type: "orphan", email: norm(c.email), detail: `CRM record ${c.crm_id} has no registration for this webinar.` });
    const regs = Object.values(P).filter((x) => x.registered);
    const synced = new Set(rows.map((c) => norm(c.email)));
    return { P, regs, rows, issues,
      funnel: { events: { registered: regs.length, attended: regs.filter((x) => x.attended).length, cta: regs.filter((x) => x.cta).length },
        crm: { registered: synced.size, attended: new Set(rows.filter((c) => c.status === "attended").map((c) => norm(c.email))).size, records: rows.length } } };
  }

  const LABEL = { missing: "Missing from CRM", duplicate: "Duplicate contact", status: "Attendance status wrong", score: "Lead score disagrees", orphan: "In CRM, not registered" };
  const TYPES = Object.keys(LABEL);
  function compare(res, planted) {
    const key = (x) => x.type + "|" + x.email; const P = new Set(planted.map(key)), F = new Set(res.issues.map(key));
    return { found: [...P].filter((k) => F.has(k)).length, total: P.size, extra: res.issues.filter((x) => !P.has(key(x))) };
  }
  function report(D, res) {
    const { w } = D; const c = (t) => res.issues.filter((x) => x.type === t);
    const miss = c("missing"), lostAtt = miss.filter((x) => x.p.attended).length, lostCta = miss.filter((x) => x.p.cta).length;
    const lines = [`${w.title} (${w.date}, ${w.id})`, `Registrations ${res.funnel.events.registered} · attended ${res.funnel.events.attended} · CTA clicks ${res.funnel.events.cta}`,
      `CRM: ${res.funnel.crm.registered} people in ${res.funnel.crm.records} records, ${res.funnel.crm.attended} marked attended`, ""];
    if (!res.issues.length) lines.push("No sync issues found. The CRM matches the webinar events.");
    else {
      if (miss.length) lines.push(`- ${miss.length} registrant${miss.length > 1 ? "s are" : " is"} missing from the CRM (${lostAtt} attended, ${lostCta} clicked the CTA).`);
      if (c("duplicate").length) lines.push(`- ${c("duplicate").length} ${c("duplicate").length > 1 ? "people have" : "person has"} more than one CRM record for this webinar; merge before counting leads.`);
      if (c("status").length) lines.push(`- ${c("status").length} attendance status${c("status").length > 1 ? "es do" : " does"} not match the join events.`);
      if (c("score").length) { const under = c("score").filter((x) => res.rows.find((r) => norm(r.email) === x.email).score < x.p.score).length; lines.push(`- ${c("score").length} lead score${c("score").length > 1 ? "s disagree" : " disagrees"} with the engagement recorded (${under} too low).`); }
      if (c("orphan").length) lines.push(`- ${c("orphan").length} CRM record${c("orphan").length > 1 ? "s have" : " has"} no matching registration (test or manual entries?).`);
    }
    return lines.join("\n");
  }

  let B = null;
  function bar(label, a, b) { const m = Math.max(a, b, 1); return `<div style="margin:8px 0"><div class="row small" style="justify-content:space-between"><span>${label}</span><span class="mono">events ${a} · CRM ${b}</span></div><div class="bar" style="margin-bottom:3px"><span style="width:${(100 * a) / m}%"></span></div><div class="bar"><span style="width:${(100 * b) / m}%;background:${a === b ? "var(--good)" : "var(--warn)"}"></span></div></div>`; }
  function render() {
    const wid = document.getElementById("uv-web").value, rule = document.getElementById("uv-attend").value, tol = +document.getElementById("uv-tol").value;
    document.getElementById("uv-tol-v").textContent = tol;
    const all = WEBINARS.map((w) => { const D = B.data[w.id], res = check(D, B.crm, rule, tol); return { w, D, res, cmp: compare(res, D.planted) }; });
    document.getElementById("uv-all").innerHTML = `<div class="tablewrap"><table><tr><th>Webinar</th>${TYPES.map((t) => `<th>${LABEL[t]}</th>`).join("")}<th>Planted faults found</th></tr>${all.map(({ w, res, cmp }) => `<tr${w.id === wid ? ' style="background:var(--accent-soft)"' : ""}><td><b>${w.id}</b> ${esc(w.title)}</td>${TYPES.map((t) => { const n = res.issues.filter((x) => x.type === t).length; return `<td class="mono">${n ? `<span class="pill bad">${n}</span>` : "0"}</td>`; }).join("")}<td class="mono">${cmp.found}/${cmp.total}${cmp.extra.length ? ` <span class="pill warn">+${cmp.extra.length} other</span>` : ""}</td></tr>`).join("")}</table></div>`;
    const { D, res, cmp } = all.find((x) => x.w.id === wid);
    document.getElementById("uv-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Issues in ${wid}</div><div class="stat" style="color:${res.issues.length ? "var(--bad)" : "var(--good)"}">${res.issues.length}</div><div class="note">${res.regs.length} registrants checked against ${res.rows.length} CRM records.</div></div>
      <div class="card"><div class="label">Planted faults found</div><div class="stat">${cmp.found}/${cmp.total}</div><div class="note">${cmp.total - cmp.found ? `${cmp.total - cmp.found} missed at this tolerance.` : "None missed."}</div></div>
      <div class="card"><div class="label">Flags not from a planted fault</div><div class="stat">${cmp.extra.length}</div><div class="note">${cmp.extra.length ? "These come from the attendance rule you picked, not from the sync." : "No false alarms."}</div></div></div>`;
    document.getElementById("uv-funnel").innerHTML = `<div class="label">Event log against CRM (top bar events, bottom bar CRM)</div>${bar("Registered (people)", res.funnel.events.registered, res.funnel.crm.registered)}${bar("Attended", res.funnel.events.attended, res.funnel.crm.attended)}${bar("Records per person", res.funnel.crm.registered, res.funnel.crm.records)}`;
    document.getElementById("uv-issues").innerHTML = res.issues.length ? res.issues.map((x) => `<div class="case fail"><div class="meta"><span class="pill ${x.type === "missing" || x.type === "duplicate" ? "bad" : "warn"}">${LABEL[x.type]}</span> <span class="mono">${esc(x.email)}</span>${D.planted.some((p) => p.type === x.type && p.email === x.email) ? "" : ' <span class="pill info">rule difference</span>'}</div><div class="small">${esc(x.detail)}</div></div>`).join("") : '<div class="case pass small">Every registrant is in the CRM once, with the right status and a score within tolerance.</div>';
    document.getElementById("uv-report").textContent = report(D, res);
  }
  window.addEventListener("DOMContentLoaded", () => {
    B = build();
    document.getElementById("uv-web").innerHTML = WEBINARS.map((w) => `<option value="${w.id}">${w.id}: ${esc(w.title)} (${w.date})</option>`).join("");
    ["uv-web", "uv-attend", "uv-tol"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("uv-copy").onclick = () => { const t = document.getElementById("uv-report").textContent; if (navigator.clipboard) navigator.clipboard.writeText(t); };
    render();
  });
})();
