/* Signal significance and source-link test set (demo). One invented investor-desk Interest watching three invented
   companies, and a two-week stream of twelve signals from job posts, repositories, product releases, filings, team
   pages and news reports, with hard cases planted on purpose: a role reposted by one recruiter, a star spike from one
   viral thread, a filing amendment that only fixes a typo, a founder's quiet title change, the same event reported
   twice a week apart, and plain material changes. Each signal is marked by hand as worth acting on or not, with the
   source every claim must cite. Each engine version is a set of behaviours that computes its decision from the raw
   evidence and writes source-linked claims; the scorer reports false alarms, missed changes and claims without their
   source. Every company, person, source and story here is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  const INTEREST = "Fleet robotics tooling companies that may raise in the next two quarters";
  const FIRE = "Senior Firmware Engineer", FIRE_TXT = "Own motor-control firmware for our warehouse robots. Five years of embedded C.";
  const post = (title, text, by, date, loc) => ({ title, text, by, date, loc });
  // Twelve invented signals in the order they arrive. Sources use .example domains.
  const SIGNALS = [
    { id: "S01", date: "2026-12-03", src: "News reports", type: "news", co: "Brokkwater Systems", url: "https://harbornote.example/2026/12/03/brokkwater-cendrel",
      head: "Brokkwater Systems signs supply deal with Cendrel Freight", p: { event: { kind: "supply deal", a: "Brokkwater Systems", b: "Cendrel Freight", on: "2026-12-02" } } },
    { id: "S02", date: "2026-12-04", src: "Filings", type: "filing", co: "Quillmarsh Robotics", url: "https://registry.example/filings/9-55120-A1",
      head: "Amended company filing 9-55120-A1", p: { before: { company_name: "Quilmarsh Robotics Ltd", registered_office: "4 Tannery Row, Kellford", authorised_shares: 800000, directors: ["Arlo Fennimore", "Juna Halloway"] },
        after: { company_name: "Quillmarsh Robotics Ltd", registered_office: "4 Tannery Row, Kellford", authorised_shares: 800000, directors: ["Arlo Fennimore", "Juna Halloway"] } } },
    { id: "S03", date: "2026-12-05", src: "Product releases", type: "release", co: "Tessaline Labs", url: "https://tessaline.example/releases/2-0-0",
      head: "Tessaline Route 2.0.0 release notes", p: { prev: "1.9.2", ver: "2.0.0", changes: [{ text: "a paid Fleet tier for teams running more than ten robots", kind: "pricing" }, { text: "route replay for past shifts", kind: "feature" }] } },
    { id: "S04", date: "2026-12-08", src: "Filings", type: "filing", co: "Brokkwater Systems", url: "https://registry.example/filings/9-55187-A1",
      head: "Amended company filing 9-55187-A1", p: { before: { company_name: "Brokkwater Systems Ltd", registered_office: "Unit 9, Saltgate Yard", authorised_shares: 1000000, directors: ["Maren Vellacott", "Ilko Pendry"] },
        after: { company_name: "Brokkwater Systems Ltd", registered_office: "Unit 9, Saltgate Yard", authorised_shares: 1450000, directors: ["Maren Vellacott", "Ilko Pendry", "Sabel Quint"] } } },
    { id: "S05", date: "2026-12-10", src: "News reports", type: "news", co: "Brokkwater Systems", url: "https://dailyfen.example/business/brokkwater-cendrel-deal",
      head: "Cendrel Freight and Brokkwater Systems agree supply terms", p: { event: { kind: "supply deal", a: "Cendrel Freight", b: "Brokkwater Systems", on: "2026-12-02" } } },
    { id: "S06", date: "2026-12-11", src: "Team pages", type: "people", co: "Tessaline Labs", url: "https://tessaline.example/team",
      head: "Team page snapshot, 4 Dec against 11 Dec", p: { person: "Oriel Vantzer", before: "Co-founder and CTO", after: "Co-founder, Advisor", founder: true, mentions: 0 } },
    { id: "S07", date: "2026-12-11", src: "Team pages", type: "people", co: "Quillmarsh Robotics", url: "https://quillmarsh.example/team",
      head: "Team page snapshot, 4 Dec against 11 Dec", p: { person: "Dovan Reyl", before: "Engineer", after: "Senior Engineer", founder: false, mentions: 0 } },
    { id: "S08", date: "2026-12-12", src: "Product releases", type: "release", co: "Quillmarsh Robotics", url: "https://codehost.example/quillmarsh/qm-sdk/releases/1-4-4",
      head: "qm-sdk 1.4.4 release notes", p: { prev: "1.4.3", ver: "1.4.4", changes: [{ text: "dependency updates", kind: "maintenance" }] } },
    { id: "S09", date: "2026-12-13", src: "Repositories", type: "stars", co: "Tessaline Labs", url: "https://codehost.example/tessaline/tessa-route",
      head: "tessa-route stars, 30 Nov to 13 Dec", p: { repo: "tessa-route", prior: [12, 10, 13, 11, 14, 12, 12], last: [9, 11, 1840, 18, 14, 12, 10],
        refs: [["forum.example/t/99812", 1690], ["codehost.example/explore", 92], ["newsletter.example/issue-41", 41], ["direct", 17]] } },
    { id: "S10", date: "2026-12-13", src: "Repositories", type: "stars", co: "Brokkwater Systems", url: "https://codehost.example/brokkwater/fleetkit",
      head: "fleetkit stars, 30 Nov to 13 Dec", p: { repo: "fleetkit", prior: [28, 31, 26, 30, 33, 29, 27], last: [71, 84, 96, 99, 104, 97, 112],
        refs: [["docs.brokkwater.example", 24], ["codehost.example/explore", 22], ["forum.example/t/99877", 21], ["newsletter.example/issue-42", 19], ["blog.example/fleet-notes", 14], ["direct", 12]] } },
    { id: "S11", date: "2026-12-14", src: "Hiring", type: "hiring", co: "Quillmarsh Robotics", url: "https://jobs.quillmarsh.example/openings",
      head: "Job posts, 8 to 14 Dec", p: { baseline: [2, 1, 2, 3, 2, 1, 2, 2], baseLocs: ["Kellford HQ"], posts: [
        post(FIRE, FIRE_TXT, "Talvi Merrow, recruiter", "2026-12-08", "Kellford HQ"), post(FIRE, FIRE_TXT, "Talvi Merrow, recruiter", "2026-12-08", "Kellford HQ"),
        post("Senior firmware engineer", FIRE_TXT + " ", "Talvi Merrow, recruiter", "2026-12-09", "Kellford HQ"), post(FIRE, FIRE_TXT, "Talvi Merrow, recruiter", "2026-12-10", "Kellford HQ"),
        post("Office Coordinator", "Run the front desk, visitors and supplies for a team of forty.", "Pell Ravensby, office lead", "2026-12-10", "Kellford HQ"),
        post(FIRE, FIRE_TXT, "Talvi Merrow, recruiter", "2026-12-11", "Kellford HQ"), post(FIRE, "Own motor-control firmware for our warehouse robots.  Five years of embedded C.", "Talvi Merrow, recruiter", "2026-12-12", "Kellford HQ"),
        post(FIRE, FIRE_TXT, "Talvi Merrow, recruiter", "2026-12-13", "Kellford HQ"), post(FIRE, FIRE_TXT, "Talvi Merrow, recruiter", "2026-12-14", "Kellford HQ")] } },
    { id: "S12", date: "2026-12-14", src: "Hiring", type: "hiring", co: "Brokkwater Systems", url: "https://careers.brokkwater.example/jobs",
      head: "Job posts, 8 to 14 Dec", p: { baseline: [0, 1, 0, 0, 1, 0, 0, 1], baseLocs: ["Saltgate Yard"], posts: [
        post("Field Robotics Technician", "Install and service robot fleets on customer sites.", "Nia Calloway, people team", "2026-12-08", "Port Elvane"),
        post("Controls Engineer", "Tune navigation and safety controllers for mixed fleets.", "Nia Calloway, people team", "2026-12-09", "Port Elvane"),
        post("Fleet Operations Manager", "Run day and night shifts for a fifty-robot deployment.", "Nia Calloway, people team", "2026-12-10", "Port Elvane"),
        post("Supply Chain Lead", "Own parts sourcing and freight scheduling.", "Nia Calloway, people team", "2026-12-11", "Port Elvane"),
        post("Safety Engineer", "Write and audit site safety cases for robot operations.", "Nia Calloway, people team", "2026-12-12", "Port Elvane"),
        post("Customer Success Lead", "Own onboarding for the first fleet customers on site.", "Nia Calloway, people team", "2026-12-13", "Port Elvane")] } },
  ];
  // Hand-set marks: worth acting on or not, and the source each claim must cite.
  const GOLD = {
    S01: { act: true, claims: [["event", "S01"]], why: "First report of a supply deal; material for a company that may raise.", counter: "One trade-press report; terms and size are not public yet." },
    S02: { act: false, why: "The amendment only corrects the spelling of the company name. Nothing else changed." },
    S03: { act: true, claims: [["version", "S03"], ["pricing", "S03"]], why: "A major release that adds a paid tier: a pricing change, not routine upkeep.", counter: "No sign yet of how many teams pay for it." },
    S04: { act: true, claims: [["shares", "S04"], ["directors", "S04"]], why: "More authorised shares and a new director often come before a round.", counter: "Share changes can also serve an option pool; the filing does not say which." },
    S05: { act: false, why: "Same deal as S01, reported a week later. Merge it; the claim keeps S01, the first report, as its source." },
    S06: { act: true, claims: [["title", "S06"]], why: "A founder moving from CTO to advisor with no announcement is the real story here.", counter: "A planned move to an advisory role would look the same; nothing yet confirms a departure." },
    S07: { act: false, why: "A routine promotion of an engineer who is not a founder or executive." },
    S08: { act: false, why: "A patch release with dependency updates only." },
    S09: { act: false, why: "1,690 of 1,840 stars on the peak day came from one forum thread; without it the week is flat." },
    S10: { act: true, claims: [["stars", "S10"]], why: "Weekly stars more than tripled, spread across many referrers, for a week.", counter: "Stars measure attention, not use; check downloads next." },
    S11: { act: false, why: "Eight of the nine posts are one firmware role reposted by the same recruiter; two distinct roles is a normal week." },
    S12: { act: true, claims: [["roles", "S12"], ["site", "S12"]], why: "Six distinct roles in one week, all at a site not seen before.", counter: "The site could be a customer deployment rather than a new office." },
  };

  // Engine behaviours (invented). Each version picks one option per behaviour.
  const VERSIONS = {
    "Engine v1": { hiring: "raw", stars: "raw", filings: "any", people: "volume", dupes: "new", releases: "any", cites: "headline" },
    "Engine v2": { hiring: "dedupe", stars: "discount", filings: "diff", people: "any", dupes: "earliest", releases: "major", cites: "headline" },
  };
  const OPTIONS = {
    hiring: [["raw", "count every post"], ["dedupe", "count distinct roles (same title and text once)"]],
    stars: [["raw", "raw weekly star count"], ["discount", "remove a single referrer that sent over half the peak day"]],
    filings: [["any", "every amendment is material"], ["diff", "diff the amendment; typo fixes do not count"]],
    people: [["volume", "title changes with 3 or more mentions"], ["any", "every title change"], ["founder", "founder and executive title changes"]],
    dupes: [["new", "every report is a new event"], ["latest", "merge same event, cite the latest report"], ["earliest", "merge same event, cite the first report"]],
    releases: [["any", "every release"], ["major", "major or minor releases, or a pricing change"]],
    cites: [["headline", "link the headline claim only"], ["each", "link every claim to its source"]],
  };
  const LABEL = { hiring: "Job posts", stars: "Repository stars", filings: "Filing amendments", people: "Team page titles", dupes: "Repeat reports", releases: "Releases", cites: "Source links" };
  let custom = Object.assign({}, VERSIONS["Engine v2"]);

  // Evidence features, computed from the raw signal.
  const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i].concat(Array(b.length).fill(0)));
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const semver = (v) => v.split(".").map(Number);
  function features(S) {
    const p = S.p;
    if (S.type === "hiring") {
      const keys = p.posts.map((x) => norm(x.title) + "|" + norm(x.text)), distinct = new Set(keys).size;
      const newLoc = p.posts.every((x) => !p.baseLocs.includes(x.loc)) && new Set(p.posts.map((x) => x.loc)).size === 1 ? p.posts[0].loc : null;
      return { raw: p.posts.length, distinct, base: sum(p.baseline) / p.baseline.length, newLoc, keys };
    }
    if (S.type === "stars") {
      const peak = Math.max(...p.last), top = p.refs.reduce((a, b) => (b[1] > a[1] ? b : a)), share = top[1] / sum(p.refs.map((r) => r[1]));
      return { prior: sum(p.prior), last: sum(p.last), peak, top, share };
    }
    if (S.type === "filing") {
      const ch = [];
      Object.keys(p.before).forEach((k) => {
        const a = p.before[k], b = p.after[k];
        if (Array.isArray(a)) { const add = b.filter((x) => !a.includes(x)), rem = a.filter((x) => !b.includes(x)); if (add.length || rem.length) ch.push({ k, add, rem, material: true }); }
        else if (a !== b) ch.push({ k, a, b, material: typeof a === "number" || lev(String(a), String(b)) > 2, dist: typeof a === "number" ? null : lev(String(a), String(b)) });
      });
      return { ch };
    }
    if (S.type === "release") { const a = semver(S.p.prev), b = semver(S.p.ver); return { major: b[0] > a[0], minor: b[0] === a[0] && b[1] > a[1], pricing: S.p.changes.some((c) => c.kind === "pricing") }; }
    if (S.type === "news") { const e = S.p.event; return { key: [e.kind, [e.a, e.b].sort().join(" + "), e.on].join(" | ") }; }
    return {};
  }
  const FEAT = Object.fromEntries(SIGNALS.map((S) => [S.id, features(S)]));
  const byId = Object.fromEntries(SIGNALS.map((S) => [S.id, S]));
  const short = (n) => (n < 10 ? n.toFixed(1).replace(/\.0$/, "") : String(Math.round(n)));

  // Claim text from the evidence, by claim id.
  function claimText(S, cl) {
    const f = FEAT[S.id], p = S.p, id = cl.id;
    if (id === "event") return `${p.event.a} and ${p.event.b} agreed a ${p.event.kind} on ${p.event.on}.`;
    if (id === "version") return `${S.co} released version ${p.ver} (previous ${p.prev}).`;
    if (id === "pricing") return `The release adds ${p.changes.find((c) => c.kind === "pricing").text}.`;
    if (id === "maintenance") return `The release contains ${p.changes.map((c) => c.text).join(", ")}.`;
    if (id === "shares") { const c = f.ch.find((x) => x.k === "authorised_shares"); return `Authorised shares changed from ${fmt(c.a)} to ${fmt(c.b)}.`; }
    if (id === "directors") { const c = f.ch.find((x) => x.k === "directors"); return `Director added: ${c.add.join(", ")}.`; }
    if (id === "name") { const c = f.ch.find((x) => x.k === "company_name"); return `Company name changed from ${c.a} to ${c.b}.`; }
    if (id === "title") return `${p.person}'s title changed from ${p.before} to ${p.after}.`;
    if (id === "stars") return `${p.repo} gained ${fmt(f.last)} stars in 7 days, against ${fmt(f.prior)} the week before; the largest referrer sent ${Math.round(100 * f.share)}% of the peak day.`;
    if (id === "roles") return cl.unit === "posts" ? `${S.co} published ${f.raw} job posts in 7 days, against about ${short(f.base)} distinct roles a week over the previous 8 weeks.` : `${S.co} posted ${f.distinct} distinct roles in 7 days, against about ${short(f.base)} a week over the previous 8 weeks.`;
    if (id === "site") return `All ${f.distinct} roles are based at ${f.newLoc}, a location not seen in earlier posts.`;
    return "(no text for this claim id)";
  }
  // Run one engine version over the stream, in arrival order.
  function runEngine(c) {
    const out = {}, events = {};
    SIGNALS.forEach((S) => {
      const f = FEAT[S.id], p = S.p; let act = false, ids = [], reason = "";
      if (S.type === "hiring") {
        const n = c.hiring === "raw" ? f.raw : f.distinct;
        act = n >= 4 && n >= 3 * f.base; reason = `${n} ${c.hiring === "raw" ? "posts" : "distinct roles"} against a weekly baseline of ${short(f.base)}; acts at 4 or more and at least 3 times the baseline`;
        ids = ["roles"].concat(f.newLoc ? ["site"] : []);
      } else if (S.type === "stars") {
        const cut = c.stars === "discount" && f.share > 0.5 ? f.top[1] : 0, n = f.last - cut;
        act = n >= 3 * f.prior; reason = `${fmt(n)} stars this week${cut ? ` after removing ${fmt(cut)} from ${f.top[0]}` : ""} against ${fmt(f.prior)} the week before; acts at 3 times`;
        ids = ["stars"];
      } else if (S.type === "filing") {
        const counted = c.filings === "any" ? f.ch : f.ch.filter((x) => x.material);
        act = counted.length > 0; reason = c.filings === "any" ? `${f.ch.length} changed field(s); every amendment counts` : `${f.ch.length} changed field(s), ${counted.length} material` + (f.ch.some((x) => !x.material) ? ` (${f.ch.filter((x) => !x.material).map((x) => `${x.k.replace(/_/g, " ")} differs by ${x.dist} character${x.dist === 1 ? "" : "s"}`).join(", ")})` : "");
        ids = counted.map((x) => ({ authorised_shares: "shares", directors: "directors", company_name: "name" }[x.k] || x.k));
      } else if (S.type === "people") {
        const changed = p.before !== p.after;
        act = changed && (c.people === "volume" ? p.mentions >= 3 : c.people === "any" ? true : p.founder);
        reason = `title changed; ${p.founder ? "founder" : "not a founder or executive"}; ${p.mentions} mentions elsewhere`;
        ids = ["title"];
      } else if (S.type === "release") {
        act = c.releases === "any" ? true : f.major || f.minor || f.pricing;
        reason = `${p.prev} to ${p.ver}: ${f.major ? "major" : f.minor ? "minor" : "patch"} release${f.pricing ? " with a pricing change" : ""}`;
        ids = ["version"].concat(f.pricing ? ["pricing"] : ["maintenance"]);
      } else if (S.type === "news") {
        const prev = events[f.key];
        if (c.dupes !== "new" && prev) {
          act = false; reason = `same event as ${prev}; merged`;
          if (c.dupes === "latest") out[prev].claims.forEach((cl) => { if (cl.cites.length) cl.cites = [S.id]; });
        } else { act = true; reason = prev ? `treated as a new event (same as ${prev})` : "first report of this event"; if (!prev) events[f.key] = S.id; }
        ids = ["event"];
      }
      const claims = act ? ids.map((id, i) => Object.assign({ id, cites: c.cites === "each" || i === 0 ? [S.id] : [] }, S.type === "hiring" && id === "roles" && c.hiring === "raw" ? { unit: "posts" } : {})) : [];
      out[S.id] = { act, claims, reason };
    });
    return out;
  }
  // Scoring against the hand-set marks.
  function scoreRun(run) {
    const res = SIGNALS.map((S) => {
      const g = GOLD[S.id], o = run[S.id] || { act: false, claims: [] }, errs = [];
      if (o.act && !g.act) errs.push({ kind: "false alarm", note: "surfaced, but marked as not worth acting on" });
      if (!o.act && g.act) errs.push({ kind: "missed change", note: "kept private, but marked as worth acting on" });
      if (o.act && g.act) g.claims.forEach(([id, src]) => {
        const cl = (o.claims || []).find((x) => x.id === id);
        if (!cl) errs.push({ kind: "claim without its source", note: `claim ${id} is missing; it must cite ${src}` });
        else if (!(cl.cites || []).includes(src)) errs.push({ kind: "claim without its source", note: `claim ${id} cites ${(cl.cites || []).join(", ") || "nothing"}; it must cite ${src}` });
      });
      return { S, o, g, errs };
    });
    const n = (k) => res.reduce((a, x) => a + x.errs.filter((e) => e.kind === k).length, 0);
    return { res, fa: n("false alarm"), mc: n("missed change"), cs: n("claim without its source"), passed: res.filter((x) => !x.errs.length).length };
  }

  // Rendering.
  let ver = "Engine v1", onlyBad = false, pasted = null, pasteErr = "";
  const SRCS = [...new Set(SIGNALS.map((S) => S.src))];
  const exportRun = (run) => JSON.stringify(Object.fromEntries(Object.entries(run).map(([k, v]) => [k, { act: v.act, claims: v.claims }]))).replace(/\},"S/g, '},\n"S');
  const runOf = (v) => (v === "Paste output" ? pasted || {} : runEngine(v === "Custom" ? custom : VERSIONS[v]));
  function bars(vals, opts) {
    const W = 300, H = 70, bw = W / vals.length, mx = Math.max(...vals.map((v) => v[0]), 1);
    return `<svg viewBox="0 0 ${W} ${H + 14}" width="100%" style="max-width:${W}px" role="img" aria-label="${esc(opts.aria)}">` + vals.map((v, i) => {
      const h = (v[0] / mx) * H, h2 = v[2] !== undefined ? (v[2] / mx) * H : null;
      return `<rect x="${i * bw + 2}" y="${H - h}" width="${bw - 4}" height="${Math.max(h, 0.5)}" fill="${v[1]}"><title>${esc(v[3] || "")}</title></rect>` + (h2 !== null ? `<rect x="${i * bw + 2}" y="${H - h2}" width="${bw - 4}" height="${Math.max(h2, 0.5)}" fill="#2f5bea"/>` : "")
        + (opts.labels ? `<text x="${i * bw + bw / 2}" y="${H + 11}" font-size="9" text-anchor="middle" fill="#5d6170">${esc(opts.labels[i])}</text>` : "");
    }).join("") + "</svg>";
  }
  function evidence(S) {
    const p = S.p, f = FEAT[S.id];
    if (S.type === "hiring") {
      const seen = {};
      const rows = p.posts.map((x, i) => { const k = f.keys[i], rep = seen[k]; seen[k] = true; return `<tr><td>${esc(x.date)}</td><td>${esc(x.title)}</td><td>${esc(x.by)}</td><td>${esc(x.loc)}</td><td>${rep ? '<span class="pill warn">repost</span>' : ""}</td></tr>`; }).join("");
      return bars(p.baseline.map((v, i) => [v, "#c9c7bf", undefined, `week ${i + 1}: ${v} distinct roles`]).concat([[f.raw, "#e8b4ae", f.distinct, `this week: ${f.raw} posts, ${f.distinct} distinct`]]), { aria: "Weekly roles", labels: ["w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "now"] })
        + `<div class="small note">Grey: distinct roles a week before. Last bar: all posts this week (pale red) and distinct roles (blue).</div><div class="tablewrap"><table class="small"><tr><th>Date</th><th>Title</th><th>Posted by</th><th>Location</th><th></th></tr>${rows}</table></div>`;
    }
    if (S.type === "stars") {
      const all = p.prior.concat(p.last), d0 = Date.UTC(2026, 10, 30);
      const lab = all.map((_, i) => { const d = new Date(d0 + i * 86400000); return i % 2 ? "" : `${d.getUTCDate()}`; });
      return bars(all.map((v, i) => [v, i < 7 ? "#c9c7bf" : "#2f5bea", undefined, `${v} stars`]), { aria: "Daily stars", labels: lab })
        + `<div class="small note">Daily stars, 30 Nov to 13 Dec. Week before ${fmt(f.prior)}, this week ${fmt(f.last)}, peak day ${fmt(f.peak)}.</div><div class="small" style="margin-top:4px">Peak-day referrers: ${p.refs.map((r) => `<span class="mono">${esc(r[0])}</span> ${fmt(r[1])}`).join(" · ")}</div>`;
    }
    if (S.type === "filing") {
      const cell = (k) => { const a = p.before[k], b = p.after[k]; if (Array.isArray(a)) return b.map((x) => (a.includes(x) ? esc(x) : `<span class="diff-add">${esc(x)}</span>`)).concat(a.filter((x) => !b.includes(x)).map((x) => `<span class="diff-del">${esc(x)}</span>`)).join(", "); return a === b ? esc(typeof a === "number" ? fmt(a) : a) : `<span class="diff-del">${esc(typeof a === "number" ? fmt(a) : a)}</span> <span class="diff-add">${esc(typeof b === "number" ? fmt(b) : b)}</span>`; };
      return `<div class="tablewrap"><table class="small"><tr><th>Field</th><th>Original filing against amendment</th></tr>${Object.keys(p.before).map((k) => `<tr><td>${esc(k.replace(/_/g, " "))}</td><td>${cell(k)}</td></tr>`).join("")}</table></div>`;
    }
    if (S.type === "people") return `<div class="small"><b>${esc(p.person)}</b>: <span class="diff-del">${esc(p.before)}</span> <span class="diff-add">${esc(p.after)}</span><br><span class="note">${p.founder ? "Listed as a founder." : "Not a founder or executive."} Mentions elsewhere this week: ${p.mentions}.</span></div>`;
    if (S.type === "release") return `<div class="small">Version <span class="mono">${esc(p.prev)}</span> to <span class="mono">${esc(p.ver)}</span>. Changes: ${p.changes.map((c) => `${esc(c.text)} <span class="pill info">${c.kind}</span>`).join(", ")}.</div>`;
    if (S.type === "news") return `<div class="small">Headline: ‘${esc(S.head)}’<br><span class="note">Event key: <span class="mono">${esc(f.key)}</span></span></div>`;
    return "";
  }
  const chip = (id) => `<span class="pill info mono" title="${esc(byId[id] ? byId[id].url : "unknown source")}">${esc(id)}</span>`;
  function claimsHtml(S, claims) {
    return `<ul class="small" style="margin:4px 0 0;padding-left:18px">${claims.map((cl) => `<li>${esc(claimText(S, cl))} ${(cl.cites || []).length ? cl.cites.map(chip).join(" ") : '<span class="pill bad">no source</span>'}</li>`).join("")}</ul>`;
  }
  function render() {
    $("sxq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom", "Paste output"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sxq-custom").style.display = ver === "Custom" ? "" : "none";
    $("sxq-paste").style.display = ver === "Paste output" ? "" : "none";
    $("sxq-perr").textContent = pasteErr;
    const A = scoreRun(runOf(ver)), B = scoreRun(runOf("Engine v1")), isBase = ver === "Engine v1";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("sxq-stats").innerHTML = stat(A.fa, A.fa === 1 ? "false alarm" : "false alarms", A.fa) + stat(A.mc, A.mc === 1 ? "missed change" : "missed changes", A.mc) + stat(A.cs, A.cs === 1 ? "claim without its source" : "claims without their source", A.cs)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SIGNALS.length ? "good" : "warn"})">${A.passed}<small> / ${SIGNALS.length}</small></div><div class="small note">signals handled right</div></div>`;
    if (isBase) $("sxq-reg").textContent = "Engine v1 is the baseline. A signal is handled right when the decision matches the mark and, if it is surfaced, every marked claim cites its marked source.";
    else {
      const fixed = A.res.filter((x, i) => !x.errs.length && B.res[i].errs.length).map((x) => x.S.id), broke = A.res.filter((x, i) => x.errs.length && !B.res[i].errs.length).map((x) => x.S.id);
      $("sxq-reg").innerHTML = `Against Engine v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("sxq-srcs").innerHTML = `<div class="label">Signals handled right, by source</div>` + SRCS.map((s) => {
      const xs = A.res.filter((x) => x.S.src === s), p = xs.filter((x) => !x.errs.length).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:130px">${esc(s)}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const up = A.res.filter((x) => x.o.act);
    $("sxq-brief").innerHTML = `<div class="label">Daily Brief this version would send, 14 Dec 2026 (synthetic)</div><p class="small note" style="margin:2px 0 6px">Interest: ${esc(INTEREST)}. ${up.length} finding${up.length === 1 ? "" : "s"} surfaced, ${SIGNALS.length - up.length} kept private.</p>`
      + (up.map((x) => `<div class="small" style="margin:6px 0"><b>${x.S.id} · ${esc(x.S.co)}</b> ${x.g.act ? "" : '<span class="pill bad">false alarm</span>'}${claimsHtml(x.S, x.o.claims || [])}</div>`).join("") || '<p class="small note">Nothing surfaced.</p>');
    $("sxq-sigs").innerHTML = A.res.filter((x) => !onlyBad || x.errs.length).map((x) => {
      const S = x.S, pills = x.errs.length ? x.errs.map((e) => `<span class="pill bad">${e.kind}</span>`).join(" ") : '<span class="pill good">right</span>';
      return `<div class="case ${x.errs.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${S.id} · ${esc(S.co)} · ${esc(S.head)}</b><span><span class="pill info">${esc(S.src)}</span> ${pills}</span></div>
        <div class="case meta">${esc(S.date)} · <span class="mono">${esc(S.url)}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Evidence</div>${evidence(S)}</div>
        <div><div class="label">${esc(ver)} decision</div><div class="small">${x.o.act ? '<span class="pill warn">surface in the brief</span>' : '<span class="pill info">keep private</span>'}${x.o.reason ? ` <span class="note">${esc(x.o.reason)}</span>` : ""}</div>${x.o.act ? claimsHtml(S, x.o.claims || []) : ""}
        <div class="label" style="margin-top:10px">Hand-set mark</div><div class="small">${x.g.act ? '<span class="pill warn">worth acting on</span>' : '<span class="pill info">not worth acting on</span>'} ${esc(x.g.why)}</div>
        ${x.g.act ? `<div class="small" style="margin-top:4px">Claims that must be sourced: ${x.g.claims.map(([id, src]) => `<span class="mono">${id}</span> ${chip(src)}`).join(", ")}</div>${x.g.counter ? `<div class="small note" style="margin-top:4px">Countercase: ${esc(x.g.counter)}</div>` : ""}` : ""}
        ${x.errs.length ? `<ul class="small err" style="margin:6px 0 0;padding-left:18px">${x.errs.map((e) => `<li>${e.kind}: ${esc(e.note)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every signal is handled right by this version.</p>';
  }
  function renderStatic() {
    $("sxq-custom").innerHTML = `<div class="label">Build your own engine version</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sxq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sxq-paste").innerHTML = `<div class="label">Paste an engine's output</div><p class="small note" style="margin:0 0 6px">One entry per signal: {"act": true or false, "claims": [{"id": claim id, "cites": [signal ids]}]}. Claim ids: event, version, pricing, maintenance, shares, directors, name, title, stars, roles, site. Prefilled with Engine v1's output; edit it and press Score.</p><textarea id="sxq-out" spellcheck="false"></textarea><div class="row" style="margin-top:6px;gap:10px"><button class="btn small" id="sxq-go">Score this output</button><span class="err" id="sxq-perr"></span></div>`;
    $("sxq-out").value = exportRun(runEngine(VERSIONS["Engine v1"]));
  }
  function parseOut() {
    try {
      const o = JSON.parse($("sxq-out").value);
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by signal id");
      Object.keys(o).forEach((k) => { if (!byId[k]) throw new Error(`unknown signal ${k}`); const v = o[k]; if (typeof v.act !== "boolean" || (v.claims && !Array.isArray(v.claims))) throw new Error(`${k}: needs "act" true or false and a "claims" list`); (v.claims || []).forEach((c) => { if (typeof c.id !== "string" || (c.cites && !Array.isArray(c.cites))) throw new Error(`${k}: each claim needs an "id" and a "cites" list`); }); });
      pasted = o; pasteErr = "";
    } catch (e) { pasteErr = "Could not read the output: " + e.message; pasted = pasted || {}; }
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sxq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; if (v === "Paste output" && !pasted) parseOut(); render(); } };
    $("sxq-filter").onchange = () => { onlyBad = $("sxq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sxq-c-" + k).onchange = () => { custom[k] = $("sxq-c-" + k).value; render(); }));
    $("sxq-go").onclick = () => { parseOut(); render(); };
    render();
  });
})();
