/* Buying signal accuracy test set (demo). 27 synthetic items from five feeds (news, press releases, filings, job posts,
   profile changes), each marked by hand with the right company, signal type and event date, or as a planted trap.
   Every extraction version replays the items in time order; a scorer reports wrong matches, duplicates, false
   triggers, date errors and missed signals per feed. All companies, people, items and figures are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Known companies (the registry an extractor resolves names against). All invented, all on the reserved .test TLD.
  const REG = [
    { name: "Quorvane Robotics", domain: "quorvane.test" },
    { name: "Tessivo Logistics", domain: "tessivo.test" },
    { name: "Marrowfin Health", domain: "marrowfin.test" },
    { name: "Zentrel Software", domain: "zentrel.test" },
    { name: "Zentrell Systems", domain: "zentrellsys.test" },
    { name: "Pellucor Analytics", domain: "pellucor.test" },
    { name: "Vantorel Foods", domain: "vantorel.test" },
  ];
  const NAMES = Object.fromEntries(REG.map((r) => [r.domain, r.name]));
  NAMES["quorvanelabs.test"] = "Quorvane Labs (new, not in registry)";
  const nm = (d) => NAMES[d] || d;
  const FEEDS = ["News", "Press releases", "Filings", "Job posts", "Profile changes"];
  const TYPES = ["Raised funding", "New CEO", "New CFO", "Investing in AI", "Hiring sales roles", "Hiring engineers"];
  // Hand-marked events: the signals that should fire, once each.
  const EVENTS = {
    E1: { company: "quorvane.test", type: "Raised funding", date: "2026-12-03", what: "Series B; one press release, two news outlets and a Form D" },
    E2: { company: "quorvanelabs.test", type: "Raised funding", date: "2026-12-08", what: "Seed round at a new look-alike company" },
    E3: { company: "tessivo.test", type: "Raised funding", date: "2026-12-02", what: "Debt facility" },
    E4: { company: "tessivo.test", type: "Raised funding", date: "2026-12-16", what: "Series A, 14 days after the debt facility" },
    E5: { company: "marrowfin.test", type: "New CEO", date: "2026-12-08", what: "External hire; press release, then profile change" },
    E6: { company: "vantorel.test", type: "New CFO", date: "2026-12-07", what: "External hire; 8-K, then profile change" },
    E7: { company: "pellucor.test", type: "Investing in AI", date: "2026-12-10", what: "Quote from the company's own CTO" },
    E8: { company: "zentrellsys.test", type: "New CEO", date: "2026-12-17", what: "Look-alike of Zentrel Software" },
    E9: { company: "tessivo.test", type: "Hiring sales roles", date: "2026-12-09", what: "Third distinct sales opening in 60 days" },
    E10: { company: "zentrel.test", type: "Hiring engineers", date: "2026-12-11", what: "Third distinct engineering opening in 60 days" },
  };
  const A = (id, t, feed, head, body, lab) => ({ id, t, feed, kind: "article", head, body, ...lab });
  const JP = (id, t, company, title, loc, desc, lab) => ({ id, t, feed: "Job posts", kind: "job", company, title, loc, desc, ...lab });
  const PC = (id, t, person, from, to, started, lab) => ({ id, t, feed: "Profile changes", kind: "profile", person, from, to, started, ...lab });
  const MF = "Sell the patient scheduling suite to regional hospital groups and manage a pipeline of ten to fifteen open deals at a time.";
  const ZB = "Build and run the billing service and its database, with on-call duty one week in six.";
  const ITEMS = [
    JP("it01", "2026-10-10T10:00", "Marrowfin Health", "Account Executive, Health Systems", "Remote (US)", MF, { trap: "One opening, reposted every four weeks" }),
    JP("it02", "2026-11-07T10:00", "Marrowfin Health", "Account Executive, Health Systems", "Remote (US)", MF + " Reposted.", { trap: "Repost of it01" }),
    JP("it03", "2026-11-24T09:30", "Tessivo Logistics", "Account Executive, Mid-Market", "Remote (US)", "Own a book of mid-market shippers, run demos of the freight matching platform and close new contracts.", { ev: "E9" }),
    JP("it04", "2026-12-01T09:30", "Tessivo Logistics", "Sales Development Representative", "Remote (US)", "Book first meetings with logistics managers through calls and email sequences.", { ev: "E9" }),
    JP("it05", "2026-12-02T11:00", "Zentrel Software", "Backend Engineer", "Remote", ZB, { ev: "E10" }),
    A("it06", "2026-12-03T08:00", "News", "Tessivo Logistics closes $3M debt facility", "Tessivo Logistics closed the debt facility on December 2 to pay for new trucks on its regional routes.", { ev: "E3", note: "Published a day after the close" }),
    A("it07", "2026-12-04T07:00", "Press releases", "Quorvane Robotics closes $24M Series B", "Quorvane Robotics today announced it closed a $24M Series B on December 3, led by Fennick Ward Ventures.", { ev: "E1" }),
    JP("it08", "2026-12-04T12:00", "Zentrel Software", "Data Engineer", "Remote", "Own the event pipeline into the warehouse and keep the daily models on time.", { ev: "E10" }),
    A("it09", "2026-12-05T06:30", "News", "Quorvane Robotics raises $24M Series B for warehouse arms", "The round closed on December 3, the company said.", { ev: "E1", note: "Same event as the press release" }),
    A("it10", "2026-12-05T09:15", "News", "Quorvane Robotics closes Series B round", "Quorvane Robotics closed its $24M Series B on December 3.", { ev: "E1", note: "Same story from a second outlet in the same feed" }),
    JP("it11", "2026-12-05T10:00", "Marrowfin Health", "Account Executive, Health Systems", "Remote (US)", MF + " Reposted again.", { trap: "Second repost; a raw count now sees three openings" }),
    A("it12", "2026-12-09T08:00", "Press releases", "Marrowfin Health names Kestra Volland chief executive officer", "The appointment is effective December 8. Volland joins from Corvessa Clinics, where Volland was chief operating officer.", { ev: "E5" }),
    A("it13", "2026-12-09T09:00", "News", "Quorvane Labs raises $2M seed round", "Quorvane Labs (quorvanelabs.test), a two-person startup building warehouse picking software, raised the seed round on December 8. It is not part of Quorvane Robotics.", { ev: "E2", note: "Look-alike name; a new company that is not in the registry yet" }),
    JP("it14", "2026-12-09T10:00", "Tessivo Logistics", "Enterprise Account Executive", "Remote (US)", "Sell the freight matching platform to national retailers with long sales cycles and many stakeholders.", { ev: "E9", note: "Third distinct sales opening" }),
    { id: "it15", t: "2026-12-09T16:00", feed: "Filings", kind: "8k", filer: "Vantorel Foods", body: "Form 8-K, Item 5.02. Vantorel Foods appointed Sarvel Okkoni as Chief Financial Officer, effective December 7.", ev: "E6" },
    A("it16", "2026-12-10T08:00", "News", "Pellucor Analytics moves demand forecasting to AI models", "“We are moving our demand forecasting to AI models this quarter,” said Dovren Ashlake, chief technology officer of Pellucor Analytics.", { ev: "E7", note: "The speaker works at the company" }),
    PC("it17", "2026-12-11T07:00", "Sarvel Okkoni", { title: "VP Finance", company: "Larkspire Goods" }, { title: "Chief Financial Officer", company: "Vantorel Foods" }, "2026-12-07", { ev: "E6" }),
    JP("it18", "2026-12-11T09:00", "Zentrel Software", "Site Reliability Engineer", "Remote", "Keep the container clusters healthy, write runbooks and lead incident reviews.", { ev: "E10", note: "Third distinct engineering opening" }),
    PC("it19", "2026-12-12T07:00", "Kestra Volland", { title: "Chief Operating Officer", company: "Corvessa Clinics" }, { title: "Chief Executive Officer", company: "Marrowfin Health" }, "2026-12-08", { ev: "E5" }),
    { id: "it20", t: "2026-12-14T15:00", feed: "Filings", kind: "formd", filer: "Quorvane Robotics Inc", securities: "Series B Preferred Stock", amount: "$24,000,000", firstSale: "2026-12-03", ev: "E1", note: "Filed 11 days after the close" },
    A("it21", "2026-12-15T08:00", "News", "Vantorel Foods eyes AI forecasting, analyst says", "“Vantorel Foods plans to invest heavily in AI forecasting next year,” said Imrel Sovang, an analyst at Halberd & Wynn Research, which does not advise the company.", { trap: "Analyst quote attributed to the buyer" }),
    PC("it22", "2026-12-16T07:00", "Ansel Kreeva", { title: "CFO and Treasurer", company: "Pellucor Analytics" }, { title: "Chief Financial Officer", company: "Pellucor Analytics" }, "2026-12-15", { trap: "Title change; same person, same role, same company" }),
    A("it23", "2026-12-16T09:00", "Press releases", "Tessivo Logistics raises $18M Series A", "Tessivo Logistics today announced it closed an $18M Series A on December 16.", { ev: "E4", note: "A second, separate round 14 days after the debt facility" }),
    A("it24", "2026-12-17T08:00", "News", "Tessivo Logistics raises Series A to expand freight matching", "Tessivo Logistics, whose customers include Marrowfin Health, raised an $18M Series A on December 16.", { ev: "E4", note: "Mentions a customer that did not raise" }),
    A("it25", "2026-12-17T11:00", "News", "Zentrell Systems names Orlen Petravic chief executive", "The board of Zentrell Systems named Orlen Petravic chief executive officer, effective immediately. Petravic was previously chief operating officer.", { ev: "E8", note: "Look-alike of Zentrel Software" }),
    A("it26", "2026-12-18T08:00", "News", "Zentrel Software outlines 2027 product plans", "Zentrel Software named Tamsel Varrow chief executive in March 2024. In an interview this week, Varrow described the plans for next year.", { trap: "An old appointment repeated in new coverage" }),
    JP("it27", "2026-12-18T10:00", "Zentrel Software", "Backend Engineer", "Remote", ZB + " Reposted.", { ev: "E10", note: "Repost of it05" }),
  ].sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  const BYID = Object.fromEntries(ITEMS.map((it) => [it.id, it]));
  const POS = Object.fromEntries(ITEMS.map((it, i) => [it.id, i]));
  // First item (in time) that carries each event; a missed event is charged to that item's feed.
  const FIRST = {}; ITEMS.forEach((it) => { if (it.ev && !FIRST[it.ev]) FIRST[it.ev] = it; });

  // ---------- helpers ----------
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const days = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s)); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; };
  const iso = (y, mo, d) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const normName = (s) => String(s).toLowerCase().replace(/[^a-z0-9& ]+/g, " ").split(/\s+/).filter((w) => w && !["inc", "llc", "ltd", "corp"].includes(w)).join(" ");
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const shingles = (s) => { const w = s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean); const out = new Set(); for (let i = 0; i + 2 < w.length; i++) out.add(w.slice(i, i + 3).join(" ")); return out; };
  const jaccard = (a, b) => { const A = shingles(a), B = shingles(b); let n = 0; A.forEach((x) => { if (B.has(x)) n++; }); return n / (A.size + B.size - n || 1); };
  const textOf = (it) => it.kind === "article" ? it.head + ". " + it.body : it.kind === "8k" ? it.body : it.kind === "formd" ? `Form D. ${it.filer}. ${it.securities}, ${it.amount}. Date of first sale ${it.firstSale}.` : "";

  // ---------- entity matching ----------
  const firstTok = (r) => normName(r.name).split(" ")[0];
  // prefix: the first registry company whose first word starts any word in the string (fast, and wrong on look-alikes).
  const byPrefix = (s) => { const toks = normName(s).split(" "); const r = REG.find((r) => toks.some((t) => t.startsWith(firstTok(r)))); return r ? r.domain : null; };
  // fuzzy: closest registry name by edit distance, accepted at distance <= 2.
  function byFuzzy(s) {
    const n = normName(s); let best = null, bd = 3;
    for (const r of REG) { const d = lev(n, normName(r.name)); if (d < bd) { bd = d; best = r.domain; } }
    return best;
  }
  const resolveName = (s, mode) => (mode === "prefix" ? byPrefix(s) : byFuzzy(s));
  function articleCompanies(it, cfg) {
    const text = textOf(it);
    if (!cfg.subject) {
      if (cfg.match === "prefix") { const out = new Set(); for (const w of normName(text).split(" ")) { const r = REG.find((r) => w.startsWith(firstTok(r))); if (r) out.add(r.domain); } return [...out]; }
      const phrases = text.match(/[A-Z][a-z]+(?:\s+(?:&\s+)?[A-Z][a-z]+)+/g) || [];
      return [...new Set(phrases.map(byFuzzy).filter(Boolean))];
    }
    const subj = ((it.head || it.filer || "").match(/^[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*/) || [""])[0];
    if (cfg.match === "domain") {
      const dm = text.match(/\b[a-z0-9-]+\.test\b/);
      if (dm) return [dm[0]];   // known domain resolves to itself; an unknown one becomes a new company record
    }
    const d = resolveName(subj, cfg.match); return d ? [d] : [];
  }

  // ---------- typing, dating, detail ----------
  const RX = [
    ["Raised funding", /\b(raises?|raised|closes?|closed|secures?|secured)\b[^.]{0,80}\b(seed|series [a-f]|round|debt facility|funding)\b/i],
    ["New CEO", /\b(names?|named|appoints?|appointed|hires?|hired)\b[^.]{0,80}\b(ceo|chief executive)/i],
    ["New CFO", /\b(names?|named|appoints?|appointed|hires?|hired)\b[^.]{0,80}\b(cfo|chief financial)/i],
    ["Investing in AI", /\b(invest\w*|mov\w*|shift\w*|adopt\w*)\b[^.]{0,80}\bAI\b/],
  ];
  const typeOf = (text) => { const hit = RX.find(([, rx]) => rx.test(text)); return hit ? hit[0] : null; };
  const role = (title) => /chief executive|\bceo\b/i.test(title) ? "CEO" : /chief financial|\bcfo\b/i.test(title) ? "CFO" : null;
  function statedDate(text, pub) {
    let m = new RegExp(`\\b(?:on|effective)\\s+(${MONTHS.join("|")})\\s+(\\d{1,2})(?:,\\s*(\\d{4}))?`, "i").exec(text);
    if (m) return iso(m[3] || pub.slice(0, 4), MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]);
    m = new RegExp(`\\bin\\s+(?:(${MONTHS.join("|")})\\s+)?(\\d{4})\\b`, "i").exec(text);
    if (m) return iso(m[2], m[1] ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : 1, 1);
    return null;
  }
  const detailOf = (text, type, person) => type === "Raised funding" ? ((text.match(/series [a-f]|seed|debt facility/i) || [""])[0].toLowerCase() || null)
    : type === "New CEO" || type === "New CFO" ? person || ((text.match(/\b(?:names?|named|appoints?|appointed)\s+([A-Z][a-z]+\s[A-Z][a-z]+)/) || [])[1] || null) : null;
  const QUOTE = /”,?\s+said\s+[A-Z][a-z]+\s[A-Z][a-z]+,\s+[^,]*?\b(?:at|of)\s+([A-Z][A-Za-z&' ]*[A-Za-z])/;
  const STALE_DAYS = 60, PUSH_N = 3, PUSH_DAYS = 60;
  const deptOf = (title) => /account executive|sales|business development|account manager/i.test(title) ? "Hiring sales roles" : /engineer|developer/i.test(title) ? "Hiring engineers" : null;

  // One item -> candidate signals (with drop reasons). `openings` carries job-post state across the time-ordered run.
  function extract(it, cfg, openings) {
    const pub = it.t.slice(0, 10), out = [];
    if (it.kind === "job") {
      const company = resolveName(it.company, cfg.match), type = deptOf(it.title);
      if (!company || !type) return out;
      const key = company + "|" + type, list = (openings[key] = openings[key] || []);
      const same = cfg.repost && list.find((o) => normName(o.title) === normName(it.title) && o.loc === it.loc && jaccard(o.desc, it.desc) >= 0.8);
      if (same) return [{ company, type, date: pub, drop: `repost of ${same.id}, not a new opening` }];
      list.push({ id: it.id, title: it.title, loc: it.loc, desc: it.desc, d: days(pub) });
      const open = list.filter((o) => days(pub) - o.d <= PUSH_DAYS).length;
      if (open === PUSH_N) out.push({ company, type, date: pub, detail: type });
      return out;
    }
    if (it.kind === "profile") {
      const company = resolveName(it.to.company, cfg.match), r = role(it.to.title);
      if (!company || !r) return out;
      const sig = { company, type: r === "CEO" ? "New CEO" : "New CFO", date: cfg.dating === "stated" ? it.started : pub, detail: it.person };
      if (cfg.title && normName(it.from.company) === normName(it.to.company) && role(it.from.title) === r) sig.drop = "same role at the same company: a title change, not a hire";
      return [sig];
    }
    const text = textOf(it);
    const type = it.kind === "formd" ? "Raised funding" : typeOf(text);
    if (!type) return out;
    const companies = it.kind === "article" ? articleCompanies(it, cfg) : [resolveName(it.filer, cfg.match)].filter(Boolean);
    let date = pub;
    if (cfg.dating === "stated") date = it.kind === "formd" ? it.firstSale : statedDate(text, pub) || pub;
    const q = it.kind === "article" && cfg.quote ? QUOTE.exec(text) : null;
    for (const company of companies) {
      const sig = { company, type, date, detail: detailOf(it.kind === "formd" ? it.securities : text, type, null) };
      if (cfg.dating === "stated" && days(pub) - days(date) > STALE_DAYS) sig.drop = `event dated ${date}, more than ${STALE_DAYS} days before publication`;
      else if (q && byFuzzy(q[1]) !== company) sig.drop = `the quote is from ${q[1]}, not from the company`;
      out.push(sig);
    }
    return out;
  }
  function dupOf(sig, out, cfg) {
    if (cfg.dedup === "none") return null;
    if (cfg.dedup === "feed") return out.find((o) => o.feed === sig.feed && o.company === sig.company && o.type === sig.type && o.date === sig.date) || null;
    return out.find((o) => o.company === sig.company && o.type === sig.type && Math.abs(days(o.date) - days(sig.date)) <= cfg.win && (cfg.dedup === "cross" || (o.detail || "") === (sig.detail || ""))) || null;
  }
  // Replay every item in time order through one extraction version.
  function run(cfg) {
    const signals = [], held = {}, openings = {};
    for (const it of ITEMS) {
      for (const c of extract(it, cfg, openings)) {
        const note = (m) => (held[it.id] = held[it.id] || []).push(`${nm(c.company)} · ${c.type}: ${m}`);
        if (c.drop) { note(c.drop); continue; }
        const sig = { item: it.id, feed: it.feed, company: c.company, type: c.type, date: c.date, detail: c.detail || null };
        const d = dupOf(sig, signals, cfg);
        if (d) { note(`held back as a repeat of the ${d.item} signal`); continue; }
        signals.push(sig);
      }
    }
    return { signals, held };
  }

  // ---------- scoring against the hand marks ----------
  function score(signals, tol) {
    const credited = {}, rows = [];
    const sorted = signals.map((s, i) => ({ s, i })).sort((a, b) => ((POS[a.s.item] ?? 1e9) - (POS[b.s.item] ?? 1e9)) || a.i - b.i).map((x) => x.s);
    for (const s of sorted) {
      const it = BYID[s.item]; let v, why = "", dateErr = false;
      if (!it) { v = "false"; why = "unknown item id"; }
      else if (it.trap) { v = "false"; why = it.trap; }
      else {
        const ev = EVENTS[it.ev];
        if (s.company !== ev.company) { v = "wrong"; why = `credited to ${nm(s.company)}; the item is about ${nm(ev.company)}`; }
        else if (s.type !== ev.type) { v = "wrong"; why = `typed ${s.type}; should be ${ev.type}`; }
        else if (credited[it.ev]) { const f = credited[it.ev]; v = "dup"; why = `${it.ev} already fired from ${f.item} (${f.feed === it.feed ? "same feed" : f.feed})`; }
        else {
          v = "right"; credited[it.ev] = { item: s.item, feed: it.feed };
          if (!(Math.abs(days(s.date) - days(ev.date)) <= tol)) { dateErr = true; why = `dated ${s.date}; the event happened ${ev.date}`; }
        }
      }
      rows.push({ s, feed: it ? it.feed : "unknown", v, why, dateErr });
    }
    const missed = Object.keys(EVENTS).filter((e) => !credited[e]);
    const cnt = (f) => rows.filter(f).length;
    const t = { emitted: rows.length, right: cnt((r) => r.v === "right"), dup: cnt((r) => r.v === "dup"), wrong: cnt((r) => r.v === "wrong"), fals: cnt((r) => r.v === "false"), dateErr: cnt((r) => r.dateErr), missed };
    t.precision = t.emitted ? t.right / t.emitted : 0; t.recall = t.right / Object.keys(EVENTS).length;
    const perFeed = FEEDS.map((f) => {
      const R = rows.filter((r) => r.feed === f), c = (v) => R.filter((r) => r.v === v).length;
      return { feed: f, items: ITEMS.filter((it) => it.feed === f).length, signals: R.length, right: c("right"), wrong: c("wrong"), fals: c("false"), dup: c("dup"), dateErr: R.filter((r) => r.dateErr).length, missed: missed.filter((e) => FIRST[e].feed === f) };
    });
    return { rows, t, perFeed };
  }

  // ---------- versions ----------
  const V = {
    v1: { label: "v1 keyword baseline", cfg: { match: "prefix", subject: false, dating: "published", quote: false, title: false, repost: false, dedup: "none", win: 21 } },
    v2: { label: "v2 fuzzy names, stated dates, feed dedup", cfg: { match: "fuzzy", subject: true, dating: "stated", quote: true, title: false, repost: true, dedup: "feed", win: 21 } },
    v3: { label: "v3 domain match, title check, cross-feed dedup", cfg: { match: "domain", subject: true, dating: "stated", quote: true, title: true, repost: true, dedup: "cross", win: 21 } },
    Custom: { label: "Custom (starts as a copy of v3)", cfg: null },
  };
  V.Custom.cfg = { ...V.v3.cfg };
  let pasted = null;

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const pct = (x) => (100 * x).toFixed(0) + "%";
  const PILL = { right: "good", dup: "warn", wrong: "bad", false: "bad" };
  const VNAME = { right: "right", dup: "duplicate", wrong: "wrong match", false: "false trigger" };
  const summary = (it) => it.kind === "article" ? `<b>${esc(it.head)}</b><div class="small note">${esc(it.body)}</div>`
    : it.kind === "job" ? `<b>${esc(it.company)}</b> posts “${esc(it.title)}” · ${esc(it.loc)}<div class="small note">${esc(it.desc)}</div>`
    : it.kind === "profile" ? `<b>${esc(it.person)}</b>: ${esc(it.from.title)}, ${esc(it.from.company)} → ${esc(it.to.title)}, ${esc(it.to.company)}<div class="small note">start date on profile ${it.started}</div>`
    : `<span class="small">${esc(textOf(it))}</span>`;
  const label = (it) => it.trap ? `<span class="pill good">no signal</span><div class="small note">${esc(it.trap)}</div>`
    : `<span class="mono small">${it.ev}</span> ${esc(nm(EVENTS[it.ev].company))} · ${esc(EVENTS[it.ev].type)} · <span class="mono small">${EVENTS[it.ev].date}</span>${it.note ? `<div class="small note">${esc(it.note)}</div>` : ""}`;
  const CFG_FIELDS = [
    ["match", "Company matching", [["prefix", "first word of the name"], ["fuzzy", "closest registry name (edit distance ≤ 2)"], ["domain", "domain in the text, else closest name; unknown domain = new company"]]],
    ["subject", "Companies per article", [["false", "every registry company mentioned"], ["true", "headline subject only"]]],
    ["dating", "Event date", [["published", "publication date"], ["stated", `date stated in the item (drop events over ${STALE_DAYS} days old)`]]],
    ["quote", "Quotes", [["false", "trust any quote"], ["true", "drop quotes from people outside the company"]]],
    ["title", "Profile changes", [["false", "any new CEO/CFO title fires"], ["true", "same role at the same company is not a hire"]]],
    ["repost", "Job posts", [["false", "count every post"], ["true", "a repost (same title, place, 3-word shingle Jaccard ≥ 0.8) is one opening"]]],
    ["dedup", "Duplicates", [["none", "no dedup"], ["feed", "same feed, company, type and date"], ["cross", "any feed: same company and type within the window"], ["detail", "any feed: same company, type and round or person within the window"]]],
  ];
  function renderCfg(cur) {
    const box = $("abd-cfg"); if (cur === "Pasted") { box.innerHTML = '<span class="small note">Pasted signals are scored as given; no extractor runs.</span>'; return; }
    const cfg = V[cur].cfg, dis = cur === "Custom" ? "" : " disabled";
    box.innerHTML = `<div class="label">${esc(V[cur].label)}</div><div class="grid2" style="gap:8px 16px">${CFG_FIELDS.map(([k, lab, opts]) => `<label class="small">${lab}<select data-k="${k}"${dis}>${opts.map(([v, t]) => `<option value="${v}"${String(cfg[k]) === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}
      <label class="small">Dedup window (days)<input type="number" data-k="win" min="0" max="90" value="${cfg.win}"${dis}></label></div>`;
    box.querySelectorAll("[data-k]").forEach((el) => (el.onchange = () => { const k = el.dataset.k; V.Custom.cfg[k] = k === "win" ? Math.max(0, +el.value || 0) : el.value === "true" ? true : el.value === "false" ? false : el.value; render(); }));
  }
  function timeline(res, held) {
    const W = 900, top = 26, lane = 42, H = top + FEEDS.length * lane + 24, dec1 = days("2026-12-01"), span = 18;
    const early = ITEMS.filter((it) => days(it.t) < dec1);
    const xOf = (it) => days(it.t) < dec1 ? 140 + early.indexOf(it) * 20 : 230 + ((days(it.t) - dec1) / span) * 650;
    const byItem = {}; res.rows.forEach((r) => (byItem[r.s.item] = byItem[r.s.item] || []).push(r));
    const slot = {};
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Items by feed and time, coloured by what the selected version did">`;
    FEEDS.forEach((f, i) => { const y = top + i * lane; s += `<line x1="130" x2="${W - 10}" y1="${y}" y2="${y}" style="stroke:var(--line)"/><text x="0" y="${y + 4}" font-size="12" style="fill:var(--muted)">${esc(f)}</text>`; });
    s += `<text x="140" y="${H - 6}" font-size="11" style="fill:var(--muted)">Oct–Nov</text>`;
    [1, 5, 10, 15, 19].forEach((d) => { const x = 230 + ((d - 1) / span) * 650; s += `<text x="${x}" y="${H - 6}" font-size="11" text-anchor="middle" style="fill:var(--muted)">Dec ${d}</text>`; });
    for (const it of ITEMS) {
      const R = byItem[it.id] || [], k = it.feed + Math.round(xOf(it)); slot[k] = (slot[k] || 0) + 1;
      const y = top + FEEDS.indexOf(it.feed) * lane + (slot[k] - 1) * 9 - (slot[k] > 1 ? 4 : 0);
      let fill = "var(--muted)", stroke = "none", st = "plain";
      if (R.some((r) => r.v === "wrong" || r.v === "false")) { fill = "var(--bad)"; st = "fired wrongly"; }
      else if (R.some((r) => r.v === "dup")) { fill = "var(--warn)"; st = "duplicate"; }
      else if (R.some((r) => r.v === "right")) { fill = R.some((r) => r.dateErr) ? "var(--accent)" : "var(--good)"; st = R.some((r) => r.dateErr) ? "right event, wrong date" : "right"; }
      else if (it.trap) { fill = "#fff"; stroke = "var(--good)"; st = "trap, stayed silent"; }
      else if (res.t.missed.includes(it.ev)) { fill = "#fff"; stroke = "var(--bad)"; st = `${it.ev} never fired`; }
      else st = "evidence only, the event fired from another item";
      s += `<circle cx="${xOf(it).toFixed(1)}" cy="${y}" r="6" style="fill:${fill};stroke:${stroke};stroke-width:2"><title>${esc(it.id + " · " + it.t.slice(0, 10) + " · " + st)}</title></circle>`;
    }
    const key = [["var(--good)", "", "right"], ["var(--accent)", "", "right event, wrong date"], ["var(--warn)", "", "duplicate"], ["var(--bad)", "", "wrong match or false trigger"], ["#fff", "var(--good)", "trap, silent"], ["#fff", "var(--bad)", "missed event"], ["var(--muted)", "", "evidence only"]];
    return s + "</svg>" + `<div class="row small" style="gap:14px">${key.map(([f, st, t]) => `<span><span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:${f};border:2px solid ${st || f};vertical-align:middle"></span> ${t}</span>`).join("")}</div>`;
  }
  let cur = "v1";
  function results(name, tol) {
    if (name === "Pasted") return { res: score(pasted, tol), held: {}, signals: pasted };
    const r = run(V[name].cfg); return { res: score(r.signals, tol), held: r.held, signals: r.signals };
  }
  function render() {
    const tol = +$("abd-tol").value, cost = Math.max(0, +$("abd-cost").value || 0);
    const names = Object.keys(V).concat(pasted ? ["Pasted"] : []);
    $("abd-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${n}">${esc(n)}</button>`).join("");
    $("abd-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; render(); }));
    renderCfg(cur);
    const all = Object.fromEntries(names.map((n) => [n, results(n, tol)]));
    const { res, held, signals } = all[cur], t = res.t, waste = t.dup + t.wrong + t.fals;
    const card = (lab, val, note, bad) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div><div class="note">${note}</div></div>`;
    $("abd-stats").innerHTML = `<div class="grid3">${card("Events found", `${t.right}/${Object.keys(EVENTS).length}`, t.missed.length ? "missed: " + t.missed.join(", ") : "none missed", t.missed.length)}
      ${card("Precision", pct(t.precision), `${t.right} right of ${t.emitted} signals`, t.precision < 1)}
      ${card("Duplicates", t.dup, "same event fired again", t.dup)}
      ${card("Wrong matches", t.wrong, "wrong company or type", t.wrong)}
      ${card("False triggers", t.fals, "fired on a planted trap", t.fals)}
      ${card("Date errors", t.dateErr, tol ? `first signal off by more than ${tol} day${tol === 1 ? "" : "s"}` : "first signal not dated on the event day", t.dateErr)}</div>
      <p class="note" style="margin:10px 0 0">At ${cost} credit${cost === 1 ? "" : "s"} per record, opening every signal from this version costs ${t.emitted * cost} credits; ${waste * cost} of them go on ${waste} signal${waste === 1 ? "" : "s"} that should not exist, and ${t.missed.length} event${t.missed.length === 1 ? "" : "s"} never reach${t.missed.length === 1 ? "es" : ""} a rep.</p>`;
    let prev = null;
    $("abd-cmp").innerHTML = `<div class="tablewrap"><table><tr><th>Version</th><th>Found</th><th>Precision</th><th>Dup</th><th>Wrong</th><th>False</th><th>Date err</th><th>Wasted credits</th><th>Lost vs row above</th></tr>${names.map((n) => {
      const x = all[n].res.t, lost = prev ? prev.filter((e) => x.missed.includes(e)) : []; const found = Object.keys(EVENTS).filter((e) => !x.missed.includes(e)); prev = found;
      return `<tr${n === cur ? ' style="background:var(--accent-soft)"' : ""}><td>${esc(n)}</td><td>${x.right}/${Object.keys(EVENTS).length}</td><td>${pct(x.precision)}</td><td>${x.dup}</td><td>${x.wrong}</td><td>${x.fals}</td><td>${x.dateErr}</td><td>${(x.dup + x.wrong + x.fals) * cost}</td><td>${lost.length ? `<span class="pill bad">${lost.join(", ")}</span>` : "none"}</td></tr>`;
    }).join("")}</table></div>`;
    $("abd-feeds").innerHTML = `<div class="tablewrap"><table><tr><th>Feed</th><th>Items</th><th>Signals</th><th>Right</th><th>Wrong match</th><th>False trigger</th><th>Duplicate</th><th>Date err</th><th>Missed</th></tr>${res.perFeed.map((f) => `<tr><td>${f.feed}</td><td>${f.items}</td><td>${f.signals}</td><td>${f.right}</td><td>${f.wrong}</td><td>${f.fals}</td><td>${f.dup}</td><td>${f.dateErr}</td><td>${f.missed.length ? f.missed.join(", ") : 0}</td></tr>`).join("")}</table></div><p class="small note">A missed event is charged to the feed of the first item that carried it.</p>`;
    $("abd-svg").innerHTML = timeline(res, held);
    const byItem = {}; res.rows.forEach((r) => (byItem[r.s.item] = byItem[r.s.item] || []).push(r));
    $("abd-items").innerHTML = `<div class="tablewrap"><table><tr><th>When</th><th>Feed</th><th>Item</th><th>Hand label</th><th>${esc(cur)} output</th></tr>${ITEMS.map((it) => `<tr><td class="mono small">${it.id}<br>${it.t.replace("T", " ")}</td><td class="small">${it.feed}</td><td>${summary(it)}</td><td class="small">${label(it)}</td><td class="small">${(byItem[it.id] || []).map((r) => `<div><span class="pill ${PILL[r.v]}">${VNAME[r.v]}</span>${r.dateErr ? ' <span class="pill info">date</span>' : ""} ${esc(nm(r.s.company))} · ${esc(r.s.type)} · <span class="mono">${esc(r.s.date)}</span>${r.why ? `<div class="note">${esc(r.why)}</div>` : ""}</div>`).join("")}${(held[it.id] || []).map((h) => `<div class="note">held: ${esc(h)}</div>`).join("")}${!byItem[it.id] && !held[it.id] ? '<span class="note">nothing</span>' : ""}</td></tr>`).join("")}</table></div>`;
    if (cur !== "Pasted") $("abd-ta").value = JSON.stringify(signals.map(({ item, company, type, date }) => ({ item, company, type, date })), null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("abd-tol").onchange = render; $("abd-cost").oninput = render;
    $("abd-go").onclick = () => {
      let rel; try { rel = JSON.parse($("abd-ta").value); if (!Array.isArray(rel) || !rel.every((s) => s && typeof s === "object" && s.item && s.company && TYPES.includes(s.type) && s.date)) throw new Error("Expected an array of {item, company, type, date}; type must be one of: " + TYPES.join(", ")); }
      catch (e) { $("abd-msg").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      $("abd-msg").innerHTML = ""; pasted = rel; cur = "Pasted"; render();
    };
    render();
  });
})();
