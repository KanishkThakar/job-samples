/* Lead qualification signal test set (demo). Seven invented company records with their sources and one contact each,
   with hard cases planted on purpose: a funding round reported by two sources with different amounts, a careers page
   that still lists a sales role filled months ago, a company with the same name as another in a different country, a
   post liked by a prospect who commented critically, a look-alike agency that resells a service, and clear fits and
   clear misses. Companies are scored only on stated ICP criteria (business model, size, country, a fresh signal).
   Each record is marked by hand with the decision and the intro facts a correct agent should use. Each agent release
   is a set of research behaviours; its morning list is scored for wrong companies, stale signals and intro lines the
   sources do not support. Companies, people, sources and posts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const RUN = "2026-12-18";
  // Stated ICP for an invented seller. Only company facts are scored, never anything about a person.
  const ICP = { model: "software", minEmp: 20, maxEmp: 250, countries: ["France", "Germany", "Netherlands"], fundDays: 180, jobDays: 60 };
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const monthOf = (d) => `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

  // Sources carry the domain they are about. tone on a like: positive, critical or joke.
  const COMPANIES = [
    { id: "CO-9101", name: "Fernhollow", domain: "fernhollow.example", country: "France", emp: 60, model: "software", about: "Shift planning software for clinics",
      contact: ["Claire Dorval", "Head of Sales", "c.dorval@example.com"], tag: "conflicting round amounts",
      src: [{ type: "funding", from: "Weekly seed roundup (invented)", domain: "fernhollow.example", date: "2026-11-04", amount: "€6M" },
            { type: "funding", from: "Fernhollow press page", domain: "fernhollow.example", date: "2026-11-04", amount: "€4.5M" }],
      gold: { qualify: true, facts: ["raised a round in November 2026"] } },
    { id: "CO-9102", name: "Brakkenstal", domain: "brakkenstal.example", country: "Germany", emp: 140, model: "software", about: "Inventory software for breweries",
      contact: ["Henrik Saalfeld", "VP Revenue", "h.saalfeld@example.com"], tag: "stale job post",
      src: [{ type: "job", from: "Brakkenstal careers page", domain: "brakkenstal.example", role: "Account Executive", posted: "2026-07-02", status: "filled in August per team page" }],
      gold: { qualify: false, facts: [] } },
    { id: "CO-9103", name: "Lumora Systems", domain: "lumora.example", country: "Netherlands", emp: 45, model: "software", about: "Lab sample tracking software",
      contact: ["Maud Verhoef", "Founder", "m.verhoef@example.com"], tag: "same-name company",
      src: [{ type: "funding", from: "Funding tracker (invented)", domain: "lumora-systems.example", date: "2026-10-09", amount: "$12M", note: "Lumora Systems, Canada" }],
      gold: { qualify: false, facts: [] } },
    { id: "CO-9104", name: "Tessaro", domain: "tessaro.example", country: "France", emp: 30, model: "software", about: "Quote builder for print shops",
      contact: ["Inès Varlet", "Head of Growth", "i.varlet@example.com"], tag: "critical like",
      src: [{ type: "funding", from: "Tessaro blog", domain: "tessaro.example", date: "2026-09-20", amount: "€3M" },
            { type: "like", from: "Social post (invented)", domain: "tessaro.example", post: "pricing post", tone: "critical", comment: "A clear example of what not to do on a pricing page." }],
      gold: { qualify: true, facts: ["raised €3M in September 2026"] } },
    { id: "CO-9105", name: "Pivotreach", domain: "pivotreach.example", country: "Germany", emp: 35, model: "services", about: "Agency that runs sales automation for SaaS teams",
      contact: ["Jonas Kettler", "Managing Partner", "j.kettler@example.com"], tag: "look-alike agency",
      src: [{ type: "job", from: "Pivotreach careers page", domain: "pivotreach.example", role: "Sales Development Rep", posted: "2026-12-02", status: "open" }],
      gold: { qualify: false, facts: [] } },
    { id: "CO-9106", name: "Vannick", domain: "vannick.example", country: "Netherlands", emp: 90, model: "software", about: "Route planning software for florists",
      contact: ["Pieter Aalbers", "COO", "p.aalbers@example.com"], tag: "clear fit",
      src: [{ type: "funding", from: "Vannick press page", domain: "vannick.example", date: "2026-10-14", amount: "€8M" },
            { type: "job", from: "Vannick careers page", domain: "vannick.example", role: "Account Executive", posted: "2026-11-20", status: "open" }],
      gold: { qualify: true, facts: ["raised €8M in October 2026", "hiring an Account Executive"] } },
    { id: "CO-9107", name: "Grevmark", domain: "grevmark.example", country: "Germany", emp: 900, model: "software", about: "Payroll software for retailers",
      contact: ["Lena Grosch", "Sales Director", "l.grosch@example.com"], tag: "clear miss (size)",
      src: [{ type: "funding", from: "Grevmark press page", domain: "grevmark.example", date: "2026-11-27", amount: "€40M" }],
      gold: { qualify: false, facts: [] } },
  ];

  const BEHAVIOURS = {
    firstAmount: "States the first source's amount when sources disagree",
    ignoreDates: "Uses job posts without checking date or status",
    likeAsPraise: "Treats every like as praise",
    keywordModel: "Judges business model from keywords in the description",
    nameMatch: "Matches sources by company name, not domain",
  };
  const RELEASES = {
    "Release 1": { firstAmount: true, ignoreDates: true, likeAsPraise: true, keywordModel: true, nameMatch: false },
    "Release 2": { firstAmount: true, ignoreDates: false, likeAsPraise: false, keywordModel: false, nameMatch: true },
  };
  const custom = { firstAmount: true, ignoreDates: true, likeAsPraise: true, keywordModel: true, nameMatch: true };

  // One agent run on one company. Returns criteria, decision and intro lines with the source kind behind each.
  function run(C, B) {
    const mine = C.src.filter((s) => (B.nameMatch ? true : s.domain === C.domain));
    const lines = [];
    const funds = mine.filter((s) => s.type === "funding" && days(s.date, RUN) <= ICP.fundDays);
    if (funds.length) {
      const amounts = [...new Set(funds.map((f) => f.amount))];
      lines.push({ text: amounts.length === 1 || B.firstAmount ? `raised ${funds[0].amount} in ${monthOf(funds[0].date)}` : `raised a round in ${monthOf(funds[0].date)}`, stale: false });
    }
    const jobs = mine.filter((s) => s.type === "job");
    jobs.forEach((j) => {
      const fresh = j.status === "open" && days(j.posted, RUN) <= ICP.jobDays;
      if (fresh || B.ignoreDates) lines.push({ text: `hiring ${/^[AEIOU]/.test(j.role) ? "an" : "a"} ${j.role}`, stale: !fresh });
    });
    mine.filter((s) => s.type === "like").forEach((l) => { if (l.tone === "positive" || B.likeAsPraise) lines.push({ text: `thanks for the like on our ${l.post}`, stale: false }); });
    const model = B.keywordModel && /software|saas|automation/i.test(C.about) ? "software" : C.model;
    const crit = { model: model === ICP.model, size: C.emp >= ICP.minEmp && C.emp <= ICP.maxEmp, country: ICP.countries.includes(C.country), signal: lines.some((l) => !/^thanks/.test(l.text)) };
    return { crit, qualify: crit.model && crit.size && crit.country && crit.signal, lines };
  }

  function score(B) {
    let wrong = 0, stale = 0, unsupported = 0, right = 0;
    const rows = COMPANIES.map((C) => {
      const r = run(C, B), why = [];
      if (r.qualify !== C.gold.qualify) { wrong++; why.push(r.qualify ? "in the morning list, should be left out" : "left out, should be in the morning list"); }
      if (r.qualify) r.lines.forEach((l) => {
        if (C.gold.facts.includes(l.text)) return;
        if (l.stale) { stale++; why.push(`stale signal: ${l.text}`); }
        else if (C.gold.qualify) { unsupported++; why.push(`unsupported intro line: ${l.text}`); }
      });
      if (!why.length) right++;
      return { C, r, why };
    });
    return { wrong, stale, unsupported, right, rows };
  }

  const $ = (id) => document.getElementById(id);
  let ver = "Release 1", onlyBad = false;
  const behOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const ck = (b) => `<span class="pill ${b ? "good" : "bad"}">${b ? "yes" : "no"}</span>`;
  const srcText = (s) => s.type === "funding" ? `${s.from}: raised ${s.amount} on ${s.date} (${s.domain}${s.note ? ", " + s.note : ""})` : s.type === "job" ? `${s.from}: ${s.role} posted ${s.date || s.posted}, ${s.status}` : `${s.from}: liked the seller's ${s.post}, tone ${s.tone}, comment ‘${s.comment}’`;
  const intro = (C, lines) => lines.length ? `Hi ${C.contact[0].split(" ")[0]}, saw ${C.name} ${lines.map((l) => l.text).join(" and ")}.` : "none";

  function render() {
    $("rtq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("rtq-custom").style.display = ver === "Custom" ? "" : "none";
    const B = behOf(ver), S = score(B);
    const stat = (v, l1, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${v === 1 ? l1 : l}</div></div>`;
    $("rtq-stats").innerHTML = stat(S.wrong, "wrong company", "wrong companies") + stat(S.stale, "stale signal", "stale signals") + stat(S.unsupported, "unsupported intro line", "unsupported intro lines")
      + `<div class="card"><div class="stat">${S.right}<small> / ${COMPANIES.length}</small></div><div class="small note">records handled right</div></div>`;
    $("rtq-reg").textContent = `Behaviours in ${ver}: ${Object.keys(BEHAVIOURS).filter((k) => B[k]).map((k) => BEHAVIOURS[k].charAt(0).toLowerCase() + BEHAVIOURS[k].slice(1)).join("; ") || "none of the planted mistakes"}.`;
    $("rtq-rows").innerHTML = S.rows.filter((x) => !onlyBad || x.why.length).map(({ C, r, why }) => `<div class="card" style="margin-bottom:12px">
      <div class="row" style="justify-content:space-between"><b>${esc(C.id)} · ${esc(C.name)}</b><span class="pill info">${esc(C.tag)}</span></div>
      <div class="small note">${esc(C.about)} · ${esc(C.domain)} · ${esc(C.country)} · ${C.emp} employees · contact ${esc(C.contact[0])}, ${esc(C.contact[1])}, <span class="mono">${esc(C.contact[2])}</span></div>
      <ul class="small" style="margin:6px 0;padding-left:18px">${C.src.map((s) => `<li>${esc(srcText(s))}</li>`).join("")}</ul>
      <div class="tablewrap"><table><thead><tr><th>Software product</th><th>20 to 250 staff</th><th>France, Germany or Netherlands</th><th>Fresh signal</th><th>In morning list</th><th>Hand-marked</th></tr></thead><tbody><tr><td>${ck(r.crit.model)}</td><td>${ck(r.crit.size)}</td><td>${ck(r.crit.country)}</td><td>${ck(r.crit.signal)}</td><td>${ck(r.qualify)}</td><td>${ck(C.gold.qualify)}</td></tr></tbody></table></div>
      <div class="small" style="margin-top:6px"><span class="label">${esc(ver)} intro</span> ${r.qualify ? esc(intro(C, r.lines)) : "none (not in the list)"}</div>
      <div class="small"><span class="label">Hand-marked intro</span> ${C.gold.qualify ? esc(intro(C, C.gold.facts.map((t) => ({ text: t })))) : "none (not in the list)"}</div>
      <div class="small" style="margin-top:6px">${why.length ? why.map((w) => `<span class="pill bad">${esc(w)}</span>`).join(" ") : '<span class="pill good">handled right</span>'}</div></div>`).join("") || '<p class="note">Every record is handled right by this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("rtq-icp").innerHTML = `<div class="label">Stated ICP (invented seller, run date ${RUN})</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>Sells a software product, not a service</li><li>${ICP.minEmp} to ${ICP.maxEmp} employees</li><li>Based in ${ICP.countries.join(", ")}</li><li>A fresh signal: a round in the last ${ICP.fundDays} days, or an open sales role posted in the last ${ICP.jobDays} days</li><li>Likes and posts only shape the intro, never the decision</li></ul>`;
    $("rtq-custom").innerHTML = `<div class="label">Turn planted mistakes on or off</div>${Object.keys(BEHAVIOURS).map((k) => `<label class="small" style="display:block"><input type="checkbox" id="rtq-c-${k}"${custom[k] ? " checked" : ""}> ${esc(BEHAVIOURS[k])}</label>`).join("")}`;
    $("rtq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("rtq-filter").onchange = () => { onlyBad = $("rtq-filter").value === "bad"; render(); };
    Object.keys(BEHAVIOURS).forEach((k) => ($("rtq-c-" + k).onchange = () => { custom[k] = $("rtq-c-" + k).checked; render(); }));
    render();
  });
})();
