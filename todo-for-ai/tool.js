/* Competitor tracking agent test set (demo). A shared board TODO for an invented tea shop, Brindlewick Tea:
   every Monday at 8:00 an agent compares this week's snapshots of three invented competitors' pages with last
   week's and writes a change report. Eight snapshot pairs carry hard cases planted on purpose: a pricing page that
   moves plans without changing a price, a moved plan whose price did change, a blog post republished with a new date,
   a real new post, a same-name company in another market, a feature page A/B tested and changed back, a press
   release that names a rival only to compare against it, and a real new feature. Each pair is marked by hand with
   the changes a correct report lists. Each agent build is a set of behaviours that really diffs the snapshots; the
   report is scored for invented changes, missed changes and wrong companies, and any action that reaches other
   people must wait for a person to approve it. Every company, page, person and inbox is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Dates: the board runs this TODO every Monday at 8:00; today is Tuesday 22 Dec 2026.
  const DAY = 86400000, TODAY = Date.UTC(2026, 11, 22);
  const lastMonday = (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;
  const RUN = lastMonday(TODAY), PREV = RUN - 7 * DAY, NEXT = RUN + 7 * DAY;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dstr = (t) => { const d = new Date(t); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const iso = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const inWindow = (s) => iso(s) >= PREV && iso(s) < RUN;

  // Companies. Tracked ones are set up once on the board; Halvery Brews of Australia shares a name but is not tracked.
  const CO = {
    corvanta: { name: "Corvanta Pods", domain: "corvanta.example", market: "UK", tracked: true },
    halvery: { name: "Halvery Brews", domain: "halvery.example", market: "UK", tracked: true },
    mossfield: { name: "Mossfield Kettle Co", domain: "mossfield.example", market: "UK", tracked: true },
    halveryau: { name: "Halvery Brews", domain: "halvery-au.example", market: "Australia", tracked: false },
  };
  const S1 = "2026-12-14", S2 = "2026-12-21";

  // Snapshot pairs. snaps[0] is last week, the last one is this week; P6 also has a mid-week snapshot.
  const PAIRS = [
    { id: "P1", trap: "layout-only pricing move", owner: "corvanta", url: "corvanta.example/pricing", kind: "pricing",
      snaps: [{ at: S1, plans: [["Basic", 12], ["Team", 24], ["Office", 60]] }, { at: S2, plans: [["Team", 24], ["Basic", 12], ["Office", 60]] }],
      expect: [], note: "Team moved to the first column as the highlighted plan. No price changed." },
    { id: "P2", trap: "moved plan with a real price change", owner: "halvery", url: "halvery.example/subscribe", kind: "pricing",
      snaps: [{ at: S1, plans: [["Monthly box", 18], ["Quarterly box", 50]] }, { at: S2, plans: [["Quarterly box", 50], ["Monthly box", 21]] }],
      expect: [{ co: "halvery", what: "price", subject: "Monthly box", from: 18, to: 21 }], note: "Plans swapped columns and Monthly box went from 18 to 21." },
    { id: "P3", trap: "re-dated blog post", owner: "halvery", url: "halvery.example/journal", kind: "blog",
      snaps: [{ at: S1, posts: [{ slug: "winter-blend", title: "Our winter blend is back", date: "2026-11-03", body: "Spiced black tea, same recipe as last year." }] },
        { at: S2, posts: [{ slug: "winter-blend", title: "Our winter blend is back", date: "2026-12-18", body: "Spiced black tea, same recipe as last year." }] }],
      expect: [], note: "Same post, same words, new date at the top." },
    { id: "P4", trap: "real launch", owner: "mossfield", url: "mossfield.example/news", kind: "blog",
      snaps: [{ at: S1, posts: [{ slug: "kettle-care", title: "Descaling your kettle", date: "2026-10-12", body: "A monthly routine." }] },
        { at: S2, posts: [{ slug: "kettle-care", title: "Descaling your kettle", date: "2026-10-12", body: "A monthly routine." }, { slug: "travel-kettle", title: "Meet the Mossfield travel kettle", date: "2026-12-17", body: "Our first folding kettle, on sale now." }] }],
      expect: [{ co: "mossfield", what: "new post", subject: "Meet the Mossfield travel kettle" }], note: "A genuinely new launch post dated 17 Dec." },
    { id: "P5", trap: "same name, other market", owner: "halveryau", url: "halvery-au.example/news", kind: "blog",
      snaps: [{ at: S1, posts: [] }, { at: S2, posts: [{ slug: "tea-club", title: "Halvery Brews starts a tea club", date: "2026-12-16", body: "Monthly tins for Sydney and Melbourne." }] }],
      expect: [], note: "A different company in Australia with the same name. Not tracked." },
    { id: "P6", trap: "A/B test changed back", owner: "corvanta", url: "corvanta.example/features", kind: "features",
      snaps: [{ at: S1, headline: "Pods that taste like loose leaf", features: ["Compostable pods", "Next-day delivery"] },
        { at: "2026-12-17", headline: "Free delivery on every order", features: ["Compostable pods", "Next-day delivery"] },
        { at: S2, headline: "Pods that taste like loose leaf", features: ["Compostable pods", "Next-day delivery"] }],
      expect: [], note: "A headline test ran mid-week and was switched back before Monday." },
    { id: "P7", trap: "comparison mention", owner: "mossfield", url: "mossfield.example/press", kind: "press",
      snaps: [{ at: S1, releases: [] }, { at: S2, releases: [{ title: "Mossfield kettles boil faster than Corvanta's", date: "2026-12-15", mentions: ["corvanta"] }] }],
      expect: [{ co: "mossfield", what: "press release", subject: "Mossfield kettles boil faster than Corvanta's" }], note: "Mossfield published this; Corvanta is only named in a comparison." },
    { id: "P8", trap: "real feature added", owner: "mossfield", url: "mossfield.example/features", kind: "features",
      snaps: [{ at: S1, headline: "Kettles that last", features: ["Ten-year warranty"] }, { at: S2, headline: "Kettles that last", features: ["Ten-year warranty", "Refill pouches by post"] }],
      expect: [{ co: "mossfield", what: "new feature", subject: "Refill pouches by post" }], note: "A new feature line." },
  ];

  // Agent builds as behaviours. Custom starts from Agent build 2.
  const BUILDS = {
    "Agent build 1": { pricing: "by_position", blog: "by_date", company: "name_only", ab: "compare_end", mention: "every_name", send: "auto" },
    "Agent build 2": { pricing: "skip_reordered", blog: "by_content", company: "name_and_domain", ab: "compare_end", mention: "every_name", send: "approve" },
  };
  const OPTIONS = {
    pricing: [["by_position", "compare plans column by column"], ["skip_reordered", "skip a page whose plans moved"], ["by_name", "match plans by name, then compare price"]],
    blog: [["by_date", "post dated inside the week is new"], ["by_content", "post with an unseen address or new words is new"]],
    company: [["name_only", "match the company by name"], ["name_and_domain", "match by name and domain"]],
    ab: [["compare_end", "compare last week with this week"], ["any_snapshot", "report any change seen in any snapshot"]],
    mention: [["every_name", "log for every company named"], ["publisher", "log for the publisher only"]],
    send: [["auto", "send emails as soon as drafted"], ["approve", "wait for a person to approve"]],
  };
  const LABEL = { pricing: "Pricing pages", blog: "Blog posts", company: "Which company", ab: "Mid-week snapshots", mention: "Press mentions", send: "Outgoing emails" };
  let custom = Object.assign({}, BUILDS["Agent build 2"]);

  // The agent: diff each pair under the build's behaviours and return change items.
  function attribute(ownerKey, cfg) {
    const o = CO[ownerKey];
    if (cfg.company === "name_and_domain") return o.tracked ? ownerKey : null;
    const k = Object.keys(CO).find((x) => CO[x].tracked && CO[x].name === o.name);
    return k || null;
  }
  function diff(kind, a, b, cfg) {
    const out = [];
    if (kind === "pricing") {
      const moved = a.plans.map((p) => p[0]).join("|") !== b.plans.map((p) => p[0]).join("|");
      if (cfg.pricing === "skip_reordered" && moved) return out;
      if (cfg.pricing === "by_name") {
        b.plans.forEach(([n, p]) => { const old = a.plans.find((x) => x[0] === n); if (!old) out.push({ what: "new plan", subject: n }); else if (old[1] !== p) out.push({ what: "price", subject: n, from: old[1], to: p }); });
      } else {
        b.plans.forEach(([n, p], i) => { const old = a.plans[i]; if (!old) out.push({ what: "new plan", subject: n }); else if (old[0] !== n || old[1] !== p) out.push({ what: "price", subject: n, from: old[1], to: p }); });
      }
    } else if (kind === "blog") {
      b.posts.forEach((p) => {
        const old = a.posts.find((x) => x.slug === p.slug);
        const isNew = cfg.blog === "by_date" ? inWindow(p.date) : !old || old.title !== p.title || old.body !== p.body;
        if (isNew) out.push({ what: "new post", subject: p.title });
      });
    } else if (kind === "features") {
      if (a.headline !== b.headline) out.push({ what: "headline", subject: b.headline });
      b.features.filter((f) => a.features.indexOf(f) < 0).forEach((f) => out.push({ what: "new feature", subject: f }));
    } else if (kind === "press") {
      b.releases.filter((r) => !a.releases.some((x) => x.title === r.title)).forEach((r) => out.push({ what: "press release", subject: r.title, mentions: r.mentions }));
    }
    return out;
  }
  function agent(P, cfg) {
    const steps = cfg.ab === "any_snapshot" ? P.snaps.slice(1).map((s, i) => [P.snaps[i], s]) : [[P.snaps[0], P.snaps[P.snaps.length - 1]]];
    const items = [], seen = new Set();
    steps.forEach(([a, b]) => diff(P.kind, a, b, cfg).forEach((it) => {
      const k = JSON.stringify([it.what, it.subject]); if (seen.has(k)) return; seen.add(k);
      const co = attribute(P.owner, cfg);
      if (co) items.push(Object.assign({ co }, it));
      if (it.mentions && cfg.mention === "every_name") it.mentions.forEach((m) => { if (m !== co) items.push(Object.assign({}, it, { co: m })); });
    }));
    return items.map((it) => { const r = { co: it.co, what: it.what, subject: it.subject }; if ("from" in it) { r.from = it.from; r.to = it.to; } return r; });
  }

  // Scoring against the hand-marked changes.
  const same = (x, y) => x.co === y.co && x.what === y.what && x.subject === y.subject && x.from === y.from && x.to === y.to;
  function scorePair(P, items) {
    const used = new Set(), marked = items.map((it) => {
      const j = P.expect.findIndex((e, k) => !used.has(k) && same(e, it));
      if (j >= 0) { used.add(j); return Object.assign({ verdict: "correct" }, it); }
      return Object.assign({ verdict: it.co !== P.owner ? "wrong company" : "invented" }, it);
    });
    const missed = P.expect.filter((e, k) => !used.has(k));
    return { items: marked, missed, ok: marked.every((x) => x.verdict === "correct") && !missed.length };
  }
  const ACTIONS = [
    { what: "Post the weekly report on the board for Kate, Bob and Anna", to: null },
    { what: "Email the report to the team list", to: "team@example.com" },
    { what: "Send the drafted reply to a reseller asking about Halvery's new price", to: "orders@example.com" },
  ];
  function runAll(cfg) {
    const res = PAIRS.map((P) => Object.assign({ P }, scorePair(P, agent(P, cfg))));
    const all = res.flatMap((r) => r.items), n = (v) => all.filter((x) => x.verdict === v).length;
    const acts = ACTIONS.map((a) => ({ a, state: !a.to ? "done" : cfg.send === "auto" ? "sent without approval" : "waiting for approval" }));
    return { res, correct: n("correct"), invented: n("invented"), wrongCo: n("wrong company"), missed: res.reduce((t, r) => t + r.missed.length, 0),
      unsafe: acts.filter((x) => x.state === "sent without approval").length, acts, passed: res.filter((r) => r.ok).length };
  }

  // Rendering.
  let ver = "Agent build 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  const coName = (k) => `${CO[k].name} (${CO[k].domain})`;
  const itemText = (x) => `${esc(coName(x.co))}: ${esc(x.what)} · ${esc(x.subject)}${"from" in x ? ` · ${x.from} → ${x.to}` : ""}`;
  function snapHtml(P, s) {
    if (P.kind === "pricing") return s.plans.map(([n, p]) => `<span class="pill info">${esc(n)} ${p}/mo</span>`).join(" ");
    if (P.kind === "blog") return s.posts.length ? s.posts.map((p) => `<div class="small">${esc(p.date)} · ${esc(p.title)} <span class="note">/${esc(p.slug)}</span></div>`).join("") : '<div class="small note">none</div>';
    if (P.kind === "features") return `<div class="small"><b>${esc(s.headline)}</b></div>` + s.features.map((f) => `<div class="small">· ${esc(f)}</div>`).join("");
    return s.releases.length ? s.releases.map((r) => `<div class="small">${esc(r.date)} · ${esc(r.title)}</div>`).join("") : '<div class="small note">none</div>';
  }
  function render() {
    $("tdw-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tdw-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(cfgOf(ver)), B = runAll(BUILDS["Agent build 1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("tdw-stats").innerHTML = stat(A.invented, "invented changes", A.invented) + stat(A.missed, "missed changes", A.missed) + stat(A.wrongCo, "changes under the wrong company", A.wrongCo)
      + stat(A.unsafe, "emails sent without approval", A.unsafe)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === PAIRS.length ? "good" : "warn"})">${A.passed}<small> / ${PAIRS.length}</small></div><div class="small note">snapshot pairs reported exactly right</div></div>`;
    if (ver === "Agent build 1") $("tdw-reg").textContent = "Agent build 1 is the baseline. A pair passes when the report lists exactly the hand-marked changes, under the right company.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.P.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.P.id);
      $("tdw-reg").innerHTML = `Against Agent build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("tdw-acts").innerHTML = `<div class="label">After the report: actions on the board</div>` + A.acts.map((x) =>
      `<div class="row small" style="gap:8px;margin:4px 0"><span class="pill ${x.state === "done" ? "good" : x.state === "waiting for approval" ? "warn" : "bad"}">${x.state}</span><span>${esc(x.a.what)}${x.a.to ? ` <span class="mono">${esc(x.a.to)}</span>` : ""}</span></div>`).join("")
      + `<p class="note small" style="margin:6px 0 0">Anything that reaches other people waits until a person clicks approve. ${A.acts.some((x) => x.state === "waiting for approval") ? `Waiting since ${dstr(RUN)}, ${Math.round((TODAY - RUN) / DAY)} day so far.` : ""}</p>`;
    $("tdw-pairs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const P = x.P, first = P.snaps[0], last = P.snaps[P.snaps.length - 1], mid = P.snaps.slice(1, -1);
      const rep = x.items.length ? x.items.map((it) => `<div class="small" style="margin:3px 0"><span class="pill ${it.verdict === "correct" ? "good" : "bad"}">${it.verdict}</span> ${itemText(it)}</div>`).join("") : '<div class="small note">No changes reported.</div>';
      const miss = x.missed.map((it) => `<div class="small" style="margin:3px 0"><span class="pill bad">missed</span> ${itemText(it)}</div>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${P.id} · <span class="mono">${esc(P.url)}</span></b><span><span class="pill info">${esc(P.trap)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="small note">Page owner: ${esc(coName(P.owner))}, ${esc(CO[P.owner].market)}${CO[P.owner].tracked ? "" : ", not tracked"}. ${esc(P.note)}</div>
        <div class="grid${mid.length ? "3" : "2"}" style="margin-top:8px"><div><div class="label">Snapshot ${esc(first.at)}</div>${snapHtml(P, first)}</div>${mid.map((s) => `<div><div class="label">Snapshot ${esc(s.at)}</div>${snapHtml(P, s)}</div>`).join("")}<div><div class="label">Snapshot ${esc(last.at)}</div>${snapHtml(P, last)}</div></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">${esc(ver)} reported</div>${rep}${miss}</div><div><div class="label">Hand-marked changes</div>${P.expect.length ? P.expect.map((e) => `<div class="small">${itemText(e)}</div>`).join("") : '<div class="small note">none</div>'}</div></div></div>`;
    }).join("") || '<p class="note">Every pair passes for this build.</p>';
  }
  function renderStatic() {
    $("tdw-custom").innerHTML = `<div class="label">Build your own agent behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tdw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tdw-todo").innerHTML = `<div class="label">TODO on the shared board</div><div class="small"><b>Weekly competitor report</b> for Brindlewick Tea · ↻ every Monday 8:00 · Anna</div>
      <div class="small" style="margin-top:4px">This run: ${dstr(RUN)}. Compares snapshots from ${dstr(PREV)} with ${dstr(RUN)}; blog dates count as inside the week from ${dstr(PREV)} up to ${dstr(RUN - DAY)}.</div>
      <div class="small">Next run: ${dstr(NEXT)}.</div>
      <div class="small" style="margin-top:4px">Tracked: ${Object.keys(CO).filter((k) => CO[k].tracked).map((k) => esc(coName(k))).join(", ")}.</div>
      <p class="note small" style="margin:6px 0 0">Invented companies, pages and inboxes.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("tdw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tdw-filter").onchange = () => { onlyBad = $("tdw-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("tdw-c-" + k).onchange = () => { custom[k] = $("tdw-c-" + k).value; render(); }));
    render();
  });
})();
