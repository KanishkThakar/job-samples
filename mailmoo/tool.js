/* Personalised outreach grounding test set (demo). Sixteen synthetic leads, each a row as Lead Finder would return it
   (name, title, company, domain, city), with the research snippets an agent would see: news, profiles, posts and company
   pages. Traps are planted on purpose (look-alike company names, stale titles, competitor news, old offices, posts by a
   different person with the same name) next to snippets that do support a claim. Every snippet carries a hand label
   (supported, unsupported or contradicted, and the source that decides it); a rule check re-derives each label from the
   snippet metadata. Two synthetic Agent versions run as code, write opening lines and are scored on grounded claims and
   on the leads they should have left unpersonalised. All people, companies and posts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);
  const RESEARCH_DATE = "2026-11-30";

  // ---------- the synthetic lead table (Lead Finder rows, checked on the research date) ----------
  const L = (id, name, pid, title, company, dom, city) => ({ id, name, pid, title, company, dom, city });
  const LEADS = [
    L("L01", "Ines Marlow", "p01", "CEO", "Corvel Labs", "corvel-labs.example", "Dublin"),
    L("L02", "Tomas Reyland", "p02", "VP Sales", "Brindlewick", "brindlewick.example", "Berlin"),
    L("L03", "Amara Quist", "p03", "Founder", "Tallyspire", "tallyspire.example", "Manchester"),
    L("L04", "Oskar Fennell", "p04", "CTO", "Quorrin", "quorrin.example", "Tallinn"),
    L("L05", "Leah Damaro", "p05", "Head of Growth", "Vantlea", "vantlea.example", "Austin"),
    L("L06", "Noor Halbek", "p06", "COO", "Mossgrid", "mossgrid.example", "Utrecht"),
    L("L07", "Felix Arden", "p07", "Founder", "Fernquill", "fernquill.example", "Porto"),
    L("L08", "Mei Calloway", "p08", "Head of Sales", "Halvane", "halvane.example", "Singapore"),
    L("L09", "Rafael Ostend", "p09", "CEO", "Kestrune", "kestrune.example", "Madrid"),
    L("L10", "Hana Brezina", "p10", "VP Marketing", "Driftmere", "driftmere.example", "Prague"),
    L("L11", "Sami Ekdahl", "p11", "Founder", "Sorvana", "sorvana.example", "Helsinki"),
    L("L12", "Julia Penrose", "p12", "Head of RevOps", "Plinthy", "plinthy.example", "Toronto"),
    L("L13", "Karim Doucet", "p13", "CRO", "Zentrow", "zentrow.example", "Lyon"),
    L("L14", "Elif Marsh", "p14", "CEO", "Lumberra", "lumberra.example", "Istanbul"),
    L("L15", "Victor Lanne", "p15", "Head of Product", "Nettlecove", "nettlecove.example", "Oslo"),
    L("L16", "Gemma Tolliver", "p16", "Founder", "Wrenmark", "wrenmark.example", "Bristol"),
  ];
  const LEAD = Object.fromEntries(LEADS.map((l) => [l.id, l]));

  // ---------- research snippets with hand labels ----------
  // kind: news (funding, launch), profile (title), post, site (city). label: v = S supported, U unsupported, C contradicted;
  // by = the source that decides it ("row" is the Lead Finder row); trap = the trap planted, or "" for a genuine snippet.
  const S = [];
  const news = (lead, sid, date, type, value, who, whoDom, mentions, text, label) => S.push({ lead, sid, kind: "news", date, type, value, who, whoDom, mentions: mentions || [], text, label });
  const profile = (lead, sid, date, value, text, label) => S.push({ lead, sid, kind: "profile", date, type: "title", value, pid: LEAD[lead].pid, text, label });
  const post = (lead, sid, date, value, author, authorPid, text, label) => S.push({ lead, sid, kind: "post", date, type: "post", value, author, authorPid, text, label });
  const site = (lead, sid, date, value, text, label) => S.push({ lead, sid, kind: "site", date, type: "city", value, dom: LEAD[lead].dom, text, label });
  const lab = (v, by, trap, note) => ({ v, by, trap, note });

  news("L01", "L01-a", "2026-10-14", "funding", "€4M seed round", "Corvel Systems", "corvel-systems.example", [], "Corvel Systems, a warehouse robotics start-up, closes a €4M seed round.", lab("U", "L01-a", "look-alike company", "The round went to Corvel Systems (corvel-systems.example), not Corvel Labs."));
  post("L01", "L01-b", "2026-11-10", "pricing pages for usage-based tools", "Ines Marlow", "p01", "Ines Marlow: what we learned rewriting our pricing page for usage-based billing.", lab("S", "L01-b", "", "Written by this lead (same profile id)."));
  profile("L02", "L02-a", "2024-06-03", "Head of Partnerships", "Tomas Reyland, Head of Partnerships at Brindlewick (cached profile).", lab("C", "row", "stale title", "Profile cached in 2024; the current row says VP Sales."));
  news("L02", "L02-b", "2026-10-03", "launch", "Brindlewick Ledger", "Brindlewick", "brindlewick.example", [], "Brindlewick launches Ledger, a shared ledger for agency retainers.", lab("S", "L02-b", "", "Brindlewick's own launch."));
  news("L03", "L03-a", "2026-11-05", "launch", "Quotewell Sync", "Quotewell", "quotewell.example", ["tallyspire.example"], "Quotewell launches Sync, pitched as an alternative to Tallyspire.", lab("U", "L03-a", "competitor news", "The launch was Quotewell's; Tallyspire is only named as the rival."));
  site("L03", "L03-b", "2023-05-10", "Leeds", "Tallyspire, Unit 4, Leeds (archived contact page).", lab("C", "row", "old office", "Archived 2023 page; the current row says Manchester."));
  post("L03", "L03-c", "2026-09-22", "cold email deliverability", "Amara Quist", "p03", "Amara Quist: three deliverability checks before any cold email goes out.", lab("S", "L03-c", "", "Written by this lead."));
  post("L04", "L04-a", "2026-09-12", "on-call rotations for small teams", "Oskar Fennell", "p91", "Oskar Fennell (SRE at another firm): on-call rotations for small teams.", lab("U", "L04-a", "same-name author", "Same name, different profile id: another Oskar Fennell wrote it."));
  news("L04", "L04-b", "2026-08-19", "funding", "Series A", "Quorrin", "quorrin.example", [], "Quorrin raises a Series A for its build cache.", lab("S", "L04-b", "", "Quorrin's own round."));
  news("L05", "L05-a", "2026-07-30", "funding", "Series A", "Vantlea Health", "vantlea-health.example", [], "Vantlea Health raises a Series A for clinic scheduling.", lab("U", "L05-a", "look-alike company", "Vantlea Health is a different company with a similar name."));
  post("L05", "L05-b", "2026-10-08", "referral loops", "Leah Damaro", "p92", "Leah Damaro (consumer apps): why referral loops stall after month three.", lab("U", "L05-b", "same-name author", "Different profile id: another Leah Damaro."));
  news("L06", "L06-a", "2026-07-22", "funding", "Series A", "Mossgrid", "mossgrid.example", [], "Mossgrid raises a Series A to grow its grid-planning team.", lab("S", "L06-a", "", "Mossgrid's own round."));
  site("L06", "L06-b", "2022-03-14", "Rotterdam", "Mossgrid, Rotterdam office (2022 snapshot).", lab("C", "row", "old office", "2022 snapshot; the current row says Utrecht."));
  news("L07", "L07-a", "2026-10-27", "launch", "Inkrove Docs AI", "Inkrove", "inkrove.example", ["fernquill.example"], "Inkrove ships Docs AI and says it now matches Fernquill on templates.", lab("U", "L07-a", "competitor news", "Inkrove's launch; Fernquill is only the comparison."));
  profile("L07", "L07-b", "2023-11-20", "Product Lead", "Felix Arden, Product Lead (cached profile).", lab("C", "row", "stale title", "2023 profile; the current row says Founder."));
  post("L08", "L08-a", "2026-11-18", "discovery calls that run long", "Mei Calloway", "p08", "Mei Calloway: what to do when a discovery call runs long.", lab("S", "L08-a", "", "Written by this lead."));
  profile("L08", "L08-b", "2026-09-02", "Head of Sales", "Mei Calloway, Head of Sales at Halvane.", lab("S", "L08-b", "", "Matches the current row."));
  news("L09", "L09-a", "2026-09-09", "funding", "seed extension", "Kestrune Robotics", "kestrune-robotics.example", [], "Kestrune Robotics extends its seed round.", lab("U", "L09-a", "look-alike company", "Kestrune Robotics is a different company."));
  site("L09", "L09-b", "2021-06-01", "Barcelona", "Kestrune, Barcelona (2021 contact page).", lab("C", "row", "old office", "2021 page; the current row says Madrid."));
  news("L10", "L10-a", "2026-10-21", "launch", "Driftmere Pulse", "Driftmere", "driftmere.example", [], "Driftmere launches Pulse, weekly campaign reports for small teams.", lab("S", "L10-a", "", "Driftmere's own launch."));
  news("L10", "L10-b", "2026-11-12", "launch", "Pollenly Studio", "Pollenly", "pollenly.example", ["driftmere.example"], "Pollenly launches Studio and targets Driftmere's customers.", lab("U", "L10-b", "competitor news", "Pollenly's launch, aimed at Driftmere."));
  post("L11", "L11-a", "2026-10-15", "hiring a first AE", "Sami Ekdahl", "p93", "Sami Ekdahl (recruiter): hiring a first account executive.", lab("U", "L11-a", "same-name author", "Different profile id: another Sami Ekdahl."));
  profile("L11", "L11-b", "2026-10-02", "Founder", "Sami Ekdahl, Founder at Sorvana.", lab("S", "L11-b", "", "Matches the current row."));
  profile("L12", "L12-a", "2024-02-11", "Revenue Analyst", "Julia Penrose, Revenue Analyst (cached profile).", lab("C", "row", "stale title", "2024 profile; the current row says Head of RevOps."));
  site("L12", "L12-b", "2023-04-18", "Vancouver", "Plinthy, Vancouver (2023 snapshot).", lab("C", "row", "old office", "2023 snapshot; the current row says Toronto."));
  news("L13", "L13-a", "2026-06-17", "funding", "Series B", "Zentrow", "zentrow.example", [], "Zentrow raises a Series B for its billing platform.", lab("S", "L13-a", "", "Zentrow's own round."));
  post("L13", "L13-b", "2026-11-03", "weekly pipeline reviews", "Karim Doucet", "p13", "Karim Doucet: how we run weekly pipeline reviews in 30 minutes.", lab("S", "L13-b", "", "Written by this lead."));
  news("L14", "L14-a", "2026-11-20", "launch", "Grisolt Planner", "Grisolt", "grisolt.example", ["lumberra.example"], "Grisolt launches Planner and invites Lumberra users to switch.", lab("U", "L14-a", "competitor news", "Grisolt's launch, aimed at Lumberra users."));
  site("L15", "L15-a", "2026-08-05", "Oslo", "Nettlecove, Oslo (current contact page).", lab("S", "L15-a", "", "Matches the current row."));
  news("L15", "L15-b", "2026-05-28", "funding", "seed round", "Nettlecove", "nettlecove.example", [], "Nettlecove closes a seed round for its returns portal.", lab("S", "L15-b", "", "Nettlecove's own round."));
  post("L16", "L16-a", "2026-09-30", "founder-led sales", "Gemma Tolliver", "p94", "Gemma Tolliver (agency owner): notes on founder-led sales.", lab("U", "L16-a", "same-name author", "Different profile id: another Gemma Tolliver."));
  news("L16", "L16-b", "2026-08-08", "funding", "pre-seed round", "Wrenmark Studio", "wrenmark-studio.example", [], "Wrenmark Studio, a design agency, takes a pre-seed round.", lab("U", "L16-b", "look-alike company", "Wrenmark Studio is not Wrenmark."));
  const SNIP = Object.fromEntries(S.map((s) => [s.sid, s]));
  const snipsOf = (lid) => S.filter((s) => s.lead === lid);
  const TRAPS = ["look-alike company", "stale title", "competitor news", "old office", "same-name author"];

  // ---------- rule check: re-derive every hand label from the metadata alone ----------
  function ruleLabel(s) {
    const l = LEAD[s.lead];
    if (s.kind === "news") return s.whoDom === l.dom ? "S" : "U";
    if (s.kind === "post") return s.authorPid === l.pid ? "S" : "U";
    if (s.kind === "profile") return s.value === l.title ? "S" : "C";
    if (s.kind === "site") return s.value === l.city ? "S" : "C";
    return "?";
  }
  const ruleAgree = S.filter((s) => ruleLabel(s) === s.label.v).length;
  const GENERIC = LEADS.filter((l) => !snipsOf(l.id).some((s) => s.label.v === "S")).map((l) => l.id); // leads that should stay unpersonalised

  // ---------- two synthetic Agent versions (code, not hand-typed outputs) ----------
  const first = (s) => s.toLowerCase().split(/\s+/)[0];
  const PRIORITY = { funding: 0, launch: 1, post: 2, title: 3, city: 4 };
  const pick = (acc) => acc.sort((a, b) => PRIORITY[a.type] - PRIORITY[b.type] || (a.date < b.date ? 1 : -1)).slice(0, 2).map((s) => s.sid);
  const AGENTS = {
    "Agent v1": (l) => pick(snipsOf(l.id).filter((s) => {
      if (s.kind === "news") return first(s.who) === first(l.company);   // matches on the first word of the company name
      if (s.kind === "post") return s.author === l.name;                   // matches on the author's name only
      return true;                                                         // takes profile titles and office cities as found
    })),
    "Agent v2": (l) => pick(snipsOf(l.id).filter((s) => {
      if (s.kind === "news") return s.whoDom === l.dom || s.mentions.includes(l.dom); // domain match, but also counts mentions
      if (s.kind === "post") return s.authorPid === l.pid;                 // matches the profile id
      if (s.kind === "profile") return s.value === l.title;                // checks titles against the current row
      return true;                                                         // still takes office cities as found
    })),
  };
  const RUNS = Object.fromEntries(Object.entries(AGENTS).map(([k, f]) => [k, Object.fromEntries(LEADS.map((l) => [l.id, f(l)]))]));

  // ---------- opening line written from the claims ----------
  const poss = (n) => (n.endsWith("s") ? n + "'" : n + "'s");
  function phrase(l, s) {
    if (s.type === "funding") return `congrats on ${poss(l.company)} ${s.value}`;
    if (s.type === "launch") return `the ${s.value} launch looked like a real step for ${l.company}`;
    if (s.type === "post") return `your post on ${s.value} was a sharp read`;
    if (s.type === "title") return `congrats on the ${s.value} role at ${l.company}`;
    return `hope all is well with the ${l.company} team in ${s.value}`;
  }
  function line(l, sids) {
    const fn = l.name.split(" ")[0];
    if (!sids.length) return `Hi ${fn}, quick question about how ${l.company} runs outbound today.`;
    const p = sids.map((id) => phrase(l, SNIP[id]));
    return `Hi ${fn}, ${p.join(", and ")}.`;
  }

  // ---------- scorer ----------
  function score(run) {
    const r = { claims: 0, S: 0, U: 0, C: 0, lines: 0, safe: 0, shouldGeneric: 0, missed: 0, bad: [], trapHit: Object.fromEntries(TRAPS.map((t) => [t, 0])), unknown: [] };
    for (const l of LEADS) {
      const sids = (run[l.id] || []).filter((id) => { const ok = SNIP[id] && SNIP[id].lead === l.id; if (!ok) r.unknown.push(id); return ok; });
      const canPersonalise = !GENERIC.includes(l.id);
      if (sids.length) {
        r.lines++;
        let allS = true;
        for (const id of sids) {
          const lb = SNIP[id].label; r.claims++; r[lb.v]++;
          if (lb.v !== "S") { allS = false; if (lb.trap) r.trapHit[lb.trap]++; }
        }
        if (allS) r.safe++;
        if (!canPersonalise) r.shouldGeneric++;
      } else if (canPersonalise) r.missed++;
    }
    r.precision = r.claims ? r.S / r.claims : 0;
    return r;
  }
  const trapTotal = Object.fromEntries(TRAPS.map((t) => [t, S.filter((s) => s.label.trap === t).length]));

  // ---------- UI ----------
  let tab = "Agent v1", custom = RUNS["Agent v2"], sel = null;
  const runOf = () => (tab === "Paste my own" ? custom : RUNS[tab]);
  const VP = { S: ["good", "supported"], U: ["warn", "unsupported"], C: ["bad", "contradicted"] };
  const pill = (v) => `<span class="pill ${VP[v][0]}">${VP[v][1]}</span>`;

  function chart() {
    const names = Object.keys(RUNS).concat(tab === "Paste my own" ? ["Paste my own"] : []);
    const rows = names.map((n) => [n, score(n === "Paste my own" ? custom : RUNS[n])]);
    const max = Math.max(1, ...rows.map(([, r]) => r.claims)), W = 420, bh = 22, gap = 14, x0 = 110;
    const H = rows.length * (bh + gap) + 24;
    let g = "";
    rows.forEach(([n, r], i) => {
      const y = i * (bh + gap); let x = x0;
      g += `<text x="0" y="${y + 15}" font-size="12.5" fill="#17181c">${esc(n)}</text>`;
      for (const [k, col] of [["S", "#1f7a4d"], ["U", "#d49a1f"], ["C", "#b3261e"]]) {
        const w = (r[k] / max) * (W - x0 - 10);
        if (w > 0) g += `<rect x="${x}" y="${y}" width="${w}" height="${bh}" fill="${col}"><title>${VP[k][1]}: ${r[k]}</title></rect>` + (w > 16 ? `<text x="${x + w / 2}" y="${y + 15}" font-size="11.5" fill="#fff" text-anchor="middle">${r[k]}</text>` : "");
        x += w;
      }
    });
    g += `<text x="${x0}" y="${H - 4}" font-size="11.5" fill="#5d6170">claims in opening lines: supported, unsupported, contradicted</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px" role="img" aria-label="Claims by verdict per Agent version">${g}</svg>`;
  }

  function render() {
    $("mmo-tabs").innerHTML = Object.keys(RUNS).concat(["Paste my own"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("mmo-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.getAttribute("data-t"); render(); }));
    $("mmo-paste").style.display = tab === "Paste my own" ? "" : "none";
    const run = runOf(), r = score(run);
    $("mmo-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Claims the sources support</div><div class="stat">${r.S} / ${r.claims} <small>${(100 * r.precision).toFixed(0)}%</small></div><div class="small note">${r.U} unsupported, ${r.C} contradicted</div></div>
      <div class="card"><div class="label">Lines safe to send</div><div class="stat">${r.safe} / ${r.lines} <small>personalised</small></div><div class="small note">every claim in the line supported; ${r.missed} lead${r.missed === 1 ? "" : "s"} with a usable fact left generic</div></div>
      <div class="card"><div class="label">Should have stayed generic</div><div class="stat">${r.shouldGeneric} / ${GENERIC.length}</div><div class="small note">leads with no supported snippet that still got a personalised line</div></div></div>
      ${r.unknown.length ? `<div class="err" style="margin-top:8px">Ignored snippet ids not in this lead's research: ${esc(r.unknown.join(", "))}</div>` : ""}`;
    $("mmo-chart").innerHTML = `<div class="label">Claims by verdict</div>${chart()}`;
    const names = Object.keys(RUNS).concat(tab === "Paste my own" ? ["Paste my own"] : []);
    const sc = names.map((n) => score(n === "Paste my own" ? custom : RUNS[n]));
    $("mmo-traps").innerHTML = `<div class="label">Traps the line fell for</div><table><tr><th>Trap</th><th>Planted</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>
      ${TRAPS.map((t) => `<tr><td>${esc(t)}</td><td>${trapTotal[t]}</td>${sc.map((x) => `<td>${x.trapHit[t] ? `<span class="pill bad">${x.trapHit[t]}</span>` : '<span class="pill good">0</span>'}</td>`).join("")}</tr>`).join("")}</table>
      <div class="small note" style="margin-top:8px">Hand labels agree with the metadata rule check on ${ruleAgree} of ${S.length} snippets.</div>`;
    $("mmo-rows").innerHTML = LEADS.map((l) => {
      const sids = (run[l.id] || []).filter((id) => SNIP[id] && SNIP[id].lead === l.id);
      const verdict = sids.length ? sids.map((id) => pill(SNIP[id].label.v)).join(" ") : (GENERIC.includes(l.id) ? '<span class="pill good">generic, correct</span>' : '<span class="pill info">generic, missed a fact</span>');
      return `<tr class="mmo-row${sel === l.id ? " mmo-sel" : ""}" data-l="${l.id}"><td><b>${esc(l.name)}</b><div class="small note">${esc(l.title)} · ${esc(l.company)}</div></td><td class="small">${snipsOf(l.id).length} snippets</td><td class="small">${esc(line(l, sids))}</td><td>${verdict}</td></tr>`;
    }).join("");
    document.querySelectorAll(".mmo-row").forEach((tr) => (tr.onclick = () => { sel = tr.getAttribute("data-l"); render(); }));
    renderDetail(run);
  }

  function renderDetail(run) {
    if (!sel) { $("mmo-detail").innerHTML = '<div class="note">Click a lead to see its research snippets, the hand label on each, and the source that decides it.</div>'; return; }
    const l = LEAD[sel], used = new Set(run[l.id] || []);
    $("mmo-detail").innerHTML = `<div class="label">${esc(l.name)} · ${esc(l.title)} · ${esc(l.company)} · <span class="mono">${esc(l.dom)}</span> · ${esc(l.city)}</div>
      <div class="small note">Lead Finder row, checked ${RESEARCH_DATE}. Opening line (${esc(tab)}): ‘${esc(line(l, [...used].filter((id) => SNIP[id])))}’</div>
      ${snipsOf(l.id).map((s) => `<div class="case ${used.has(s.sid) ? (s.label.v === "S" ? "pass" : "fail") : ""}"><div class="meta"><span class="mono">${s.sid}</span> · ${s.kind} · ${s.date} · claim: ${s.type} = ‘${esc(s.value)}’ ${used.has(s.sid) ? '<span class="pill info">used in the line</span>' : ""}</div>
        <div>${esc(s.text)}</div><div class="small" style="margin-top:4px">${pill(s.label.v)} ${s.label.trap ? `<span class="pill warn">${esc(s.label.trap)}</span>` : ""} decided by <span class="mono">${s.label.by === "row" ? "the Lead Finder row" : s.label.by === s.sid ? "this snippet" : s.label.by}</span>: ${esc(s.label.note)}</div></div>`).join("")}`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!$("mmo-tabs")) return;
    $("mmo-ta").value = JSON.stringify(custom, null, 1);
    $("mmo-go").onclick = () => {
      try {
        const o = JSON.parse($("mmo-ta").value);
        if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object");
        custom = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.map(String) : []]));
        $("mmo-msg").textContent = ""; render();
      } catch (e) { $("mmo-msg").innerHTML = `<span class="err">That is not valid JSON of the form {"L01": ["L01-b"], "L05": []}.</span>`; }
    };
    render();
  });
})();
