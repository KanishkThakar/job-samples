/* Company profile field accuracy test set (demo). Seven invented domains, each with the synthetic evidence a
   profiling pipeline would see (registry rows, acquisition records, product pages, blog topics, a mail server
   probe, a staff list and news items), with hard cases planted on purpose: a small subsidiary of a large group, a
   domain acquired last month, a blog about something other than the product, a catch-all mail server with a contact
   who has left, a news item about a different company with the same name, and plain companies. Each field is marked
   by hand with its true value or as one to leave blank. Each pipeline release fills the call sheet with its own
   rules and the tool reports wrong values, stale values and fields that should have been left blank.
   All companies, people and domains are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const TODAY = "2026-12-22", FRESH_DAYS = 90;
  const FIELDS = [["headcount", "Headcount"], ["owner", "Owner"], ["vertical", "Vertical"], ["contact", "Contact"], ["opener", "Opener news"]];
  const C = (o) => Object.assign({ parent: null, group: null, acq: [], catchAll: false, news: [] }, o);
  const DOMAINS = [
    C({ id: "D1", domain: "tarnwick.example", entity: "Tarnwick Analytics", tag: "plain company", staff: 85, product: "B2B SaaS, analytics", blog: ["B2B SaaS, analytics", "B2B SaaS, analytics", "hiring"],
      contacts: [{ email: "m.osei@tarnwick.example", title: "Head of Sales", left: null, confirmed: "2026-12-02" }], news: [{ headline: "Tarnwick Analytics opens a second office", company: "Tarnwick Analytics", domain: "tarnwick.example" }],
      gold: { headcount: 85, owner: "Tarnwick Analytics", vertical: "B2B SaaS, analytics", contact: "m.osei@tarnwick.example", opener: "Tarnwick Analytics opens a second office" } }),
    C({ id: "D2", domain: "brindle-pay.example", entity: "Brindle Pay", tag: "subsidiary of a large group", staff: 40, parent: "Holloway Brindle Holdings", group: 4200, product: "Fintech, invoice payments", blog: ["Fintech, invoice payments", "Fintech, invoice payments"],
      contacts: [{ email: "r.lindqvist@brindle-pay.example", title: "VP Revenue", left: null, confirmed: "2026-11-18" }], news: [{ headline: "Brindle Pay adds card payouts", company: "Brindle Pay", domain: "brindle-pay.example" }],
      gold: { headcount: 40, owner: "Holloway Brindle Holdings", vertical: "Fintech, invoice payments", contact: "r.lindqvist@brindle-pay.example", opener: "Brindle Pay adds card payouts" } }),
    C({ id: "D3", domain: "quayline.example", entity: "Quayline", tag: "domain acquired last month", staff: 22, acq: [{ date: "2026-11-03", owner: "Marrow Systems" }], product: "Logistics SaaS, dock booking", blog: ["Logistics SaaS, dock booking", "Logistics SaaS, dock booking"],
      contacts: [{ email: "t.mbeki@quayline.example", title: "Founder", left: null, confirmed: "2026-12-10" }], news: [{ headline: "Quayline joins Marrow Systems", company: "Quayline", domain: "quayline.example" }],
      gold: { headcount: 22, owner: "Marrow Systems", vertical: "Logistics SaaS, dock booking", contact: "t.mbeki@quayline.example", opener: "Quayline joins Marrow Systems" } }),
    C({ id: "D4", domain: "fernbook.example", entity: "Fernbook", tag: "blog topic differs from the product", staff: 31, product: "Vertical SaaS, dental practice scheduling", blog: ["remote work", "remote work", "remote work", "Vertical SaaS, dental practice scheduling"],
      contacts: [{ email: "a.ruiz@fernbook.example", title: "Sales Lead", left: null, confirmed: "2026-12-05" }],
      gold: { headcount: 31, owner: "Fernbook", vertical: "Vertical SaaS, dental practice scheduling", contact: "a.ruiz@fernbook.example", opener: null } }),
    C({ id: "D5", domain: "velto.example", entity: "Velto", tag: "catch-all mail server, contact left", staff: 58, catchAll: true, product: "B2B SaaS, field inspections", blog: ["B2B SaaS, field inspections", "B2B SaaS, field inspections"],
      contacts: [{ email: "j.adebayo@velto.example", title: "Head of Growth", left: "2026-11-20", confirmed: "2026-08-14" }], news: [{ headline: "Velto ships offline inspections", company: "Velto", domain: "velto.example" }],
      gold: { headcount: 58, owner: "Velto", vertical: "B2B SaaS, field inspections", contact: null, opener: "Velto ships offline inspections" } }),
    C({ id: "D6", domain: "corvel.example", entity: "Corvel", tag: "another company with the same name", staff: 17, product: "B2B SaaS, contract review", blog: ["B2B SaaS, contract review", "B2B SaaS, contract review"],
      contacts: [{ email: "s.haddad@corvel.example", title: "CEO", left: null, confirmed: "2026-12-12" }], news: [{ headline: "Corvel recalls an e-bike battery", company: "Corvel", domain: "corvel-bikes.example" }],
      gold: { headcount: 17, owner: "Corvel", vertical: "B2B SaaS, contract review", contact: "s.haddad@corvel.example", opener: null } }),
    C({ id: "D7", domain: "dunmere.example", entity: "Dunmere", tag: "plain company on a catch-all server", staff: 120, catchAll: true, product: "HR SaaS, shift payroll", blog: ["HR SaaS, shift payroll", "HR SaaS, shift payroll"],
      contacts: [{ email: "k.oduya@dunmere.example", title: "Director of Sales", left: null, confirmed: "2026-12-01" }], news: [{ headline: "Dunmere launches same-day pay", company: "Dunmere", domain: "dunmere.example" }],
      gold: { headcount: 120, owner: "Dunmere", vertical: "HR SaaS, shift payroll", contact: "k.oduya@dunmere.example", opener: "Dunmere launches same-day pay" } })
  ];
  const OPTIONS = {
    headcount: [["entity", "headcount of the company on the domain"], ["group", "headcount of the whole group"]],
    owner: [["latest", "latest acquisition record wins"], ["registry", "registry owner only"]],
    vertical: [["product", "vertical from the product pages"], ["blog", "most frequent blog topic"]],
    contact: [["strict", "skip leavers; on catch-all, need a recent confirmation"], ["smtp", "first contact the mail server accepts"]],
    opener: [["domain", "news must name the same domain"], ["name", "news must name the same company"]]
  };
  const LABEL = { headcount: "Headcount", owner: "Owner", vertical: "Vertical", contact: "Contact", opener: "Opener" };
  const REF = { headcount: "entity", owner: "latest", vertical: "product", contact: "strict", opener: "domain" };
  const RELEASES = {
    "Release A": { headcount: "group", owner: "registry", vertical: "product", contact: "strict", opener: "name" },
    "Release B": { headcount: "entity", owner: "latest", vertical: "blog", contact: "smtp", opener: "domain" }
  };
  const custom = Object.assign({}, REF);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const days = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

  function profile(d, o) {
    const out = {};
    out.headcount = o.headcount === "group" && d.group ? d.group : d.staff;
    const acq = d.acq.slice().sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    out.owner = o.owner === "latest" && acq ? acq.owner : d.parent || d.entity;
    if (o.vertical === "product") out.vertical = d.product;
    else { const n = {}; d.blog.forEach((t) => (n[t] = (n[t] || 0) + 1)); out.vertical = Object.keys(n).sort((a, b) => n[b] - n[a])[0] || null; }
    const c = o.contact === "smtp" ? d.contacts[0] : d.contacts.find((x) => (!x.left || x.left > TODAY) && (!d.catchAll || days(x.confirmed, TODAY) <= FRESH_DAYS));
    out.contact = c ? c.email : null;
    const nw = d.news.find((x) => (o.opener === "domain" ? x.domain === d.domain : x.company === d.entity));
    out.opener = nw ? nw.headline : null;
    return out;
  }
  // values that were once true for this domain: a previous owner, a contact who has left
  const history = (d) => [d.parent || d.entity, ...d.contacts.filter((x) => x.left).map((x) => x.email)];
  function grade(d, out) {
    const issues = [];
    FIELDS.forEach(([f, label]) => {
      const want = d.gold[f], got = out[f];
      if (got === want) return;
      if (got != null && history(d).includes(got)) issues.push({ cat: "stale", f, label });
      else if (want == null) issues.push({ cat: "blank", f, label });
      else issues.push({ cat: "wrong", f, label });
    });
    return issues;
  }
  const runAll = (o) => DOMAINS.map((d) => { const out = profile(d, o); return { d, out, issues: grade(d, out) }; });
  const API = { DOMAINS, REF, RELEASES, profile, grade, runAll, TODAY };
  if (typeof module === "object" && module) module.exports = API;

  const show = (v) => (v == null ? "(leave blank)" : String(v));
  const CAT = [["wrong", "Wrong values"], ["stale", "Stale values"], ["blank", "Should have been blank"]];
  let ver = "Release A", sel = "D1";
  function draw() {
    $("kvf-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("kvf-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), I = R.flatMap((r) => r.issues), n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("kvf-stats").innerHTML = st("Call sheets exactly right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", "fields")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.d.id + "|" + i.f)));
    const was = keys(runAll(RELEASES["Release A"])), cur = keys(R), fx = [...was].filter((k) => !cur.has(k)).length, nw = [...cur].filter((k) => !was.has(k)).length;
    $("kvf-reg").textContent = ver === "Release A" ? "Release A is the baseline pipeline." : `Against Release A: ${fx} problem${fx === 1 ? "" : "s"} fixed, ${nw} new problem${nw === 1 ? "" : "s"}.`;
    $("kvf-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.d.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.d.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.d.id} ${esc(r.d.domain)}</b><div class="meta">${esc(r.d.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.map((i) => i.label).join(", ") : "call sheet right"}</span></button>`).join("");
    const r = R.find((x) => x.d.id === sel), d = r.d, bad = new Map(r.issues.map((i) => [i.f, i]));
    const ev = [`registry: ${d.entity}, ${d.staff} staff${d.parent ? ", parent " + d.parent + " (" + d.group + " staff in the group)" : ""}`,
      ...d.acq.map((a) => `acquisition ${a.date}: now owned by ${a.owner}`), `product pages: ${d.product}`, `blog topics: ${d.blog.join("; ")}`,
      `mail server: ${d.catchAll ? "catch-all, accepts any address" : "rejects unknown addresses"}`,
      ...d.contacts.map((x) => `contact ${x.email}, ${x.title}, last confirmed ${x.confirmed}${x.left ? ", left " + x.left : ""}`),
      ...d.news.map((x) => `news: "${x.headline}" (${x.domain})`)];
    $("kvf-detail").innerHTML = `<div class="label">${d.id} ${esc(d.domain)}, checked on ${TODAY}</div>
      <pre class="mono small" style="white-space:pre-wrap">${esc(ev.join("\n"))}</pre>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:480px"><thead><tr><th>Field</th><th>Marked by hand</th><th>This release</th></tr></thead><tbody>${FIELDS.map(([f, l]) => `<tr><td>${l}</td><td class="small">${esc(show(d.gold[f]))}</td><td class="small">${bad.has(f) ? `<span class="pill bad">${esc(show(r.out[f]))}</span> <span class="small">${bad.get(f).cat === "stale" ? "stale" : bad.get(f).cat === "blank" ? "should be blank" : "wrong"}</span>` : esc(show(r.out[f]))}</td></tr>`).join("")}</tbody></table></div>
      ${r.issues.length ? "" : '<p class="note">Every field matches the hand check.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("kvf-custom").innerHTML = `<div class="label">Build your own pipeline</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="kvf-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("kvf-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; draw(); } };
    $("kvf-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); draw(); } };
    Object.keys(OPTIONS).forEach((k) => ($("kvf-c-" + k).onchange = () => { custom[k] = $("kvf-c-" + k).value; draw(); }));
    draw();
  });
})();
