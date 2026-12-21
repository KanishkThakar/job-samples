/* Document engagement and bot filtering test set (demo). One invented seller sends the same five-page proposal as a
   tracked link to eight invented buyer accounts, and twelve visits come back. Hard cases are planted on purpose: an
   email security scanner that opens the link seconds after sending (once with a headless user agent, once with an
   ordinary one), a chat app link preview that loads only the first page, one reader on a phone and then a laptop, a
   forwarded link opened by a colleague behind the same office network, a tab left open overnight, a fast human opener,
   and plain visits that should count simply. Every visit is marked by hand as human or bot, with its reader and its
   reading time. Each filter version decides bot or human, groups visits into readers and computes reading time; the
   scorer reports bots counted as readers, merged or split readers, inflated reading times and wrong pipeline stages.
   IP addresses come only from the RFC 5737 documentation ranges. Everything here is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const T = (s) => Date.parse(s.replace(" ", "T") + "Z");

  const DOC = "Proposal and pricing (invented, 5 pages)";
  const PAGES = ["Cover", "Scope", "Pricing", "Timeline", "Security"];
  const UA = { desk: "Desktop browser (generic)", mob: "Mobile browser (generic)", head: "Headless browser (generic)", prev: "Link preview fetcher (generic)" };
  const NETS = [["198.51.100.", "cloud hosting range"], ["203.0.113.", "office or home broadband"], ["192.0.2.", "mobile network"]];
  const netOf = (ip) => (NETS.find((n) => ip.indexOf(n[0]) === 0) || [0, "unknown"])[1];
  const ENGAGED_MS = 180000, SPEED_MS = 120000, BEHAVIOUR_MS = 3000, IDLE_MS = 60000, CAP_MS = 600000;

  // One tracked link per account, all sent by the invented seller Quillfern Software on 14 Dec 2026 (times UTC).
  const LINKS = [
    { id: "L1", acct: "Brindlecote Freight", to: "Tamsin Quarrel", sent: "2026-12-14 09:00:00", trap: "email security scanner", stage: "Sent" },
    { id: "L2", acct: "Marrowfield Tools", to: "Odo Brackwell", sent: "2026-12-14 09:30:00", trap: "chat link preview", stage: "Opened" },
    { id: "L3", acct: "Tallowmere Studio", to: "Wren Hollinby", sent: "2026-12-14 10:00:00", trap: "one reader, two devices", stage: "Engaged" },
    { id: "L4", acct: "Oakhallow Logistics", to: "Caspian Durle", sent: "2026-12-14 11:00:00", trap: "forward inside one network", stage: "Engaged" },
    { id: "L5", acct: "Pennywick Labs", to: "Petra Vossage", sent: "2026-12-14 13:00:00", trap: "idle open tab", stage: "Opened" },
    { id: "L6", acct: "Sedgewater Foods", to: "Ilan Thrupp", sent: "2026-12-14 14:00:00", trap: "plain visits", stage: "Engaged" },
    { id: "L7", acct: "Kilnworth Partners", to: "Maud Ferrigan", sent: "2026-12-14 15:00:00", trap: "fast human opener", stage: "Opened" },
    { id: "L8", acct: "Hazelrig Analytics", to: "Nell Ashgrove", sent: "2026-12-14 16:00:00", trap: "plain visits", stage: "Sent" },
  ];
  const byLink = Object.fromEntries(LINKS.map((L) => [L.id, L]));

  // Page views: [page number, entered ms, left ms, [scroll, click or key times in ms]], all relative to the visit start.
  // gold: hand-set mark. reader is the person behind the visit; ms is reading time counted while someone was active.
  const V = (id, link, at, ua, ip, dev, email, pv, gold) => ({ id, link, at, ua, ip, dev, email, pv, gold });
  const VISITS = [
    V("V01", "L1", "2026-12-14 09:00:04", UA.head, "198.51.100.23", "d-9101", null, [[1, 0, 300, []], [2, 300, 600, []], [3, 600, 900, []], [4, 900, 1100, []], [5, 1100, 1300, []]],
      { bot: true, reader: null, ms: 0, why: "Email security scanner: headless fetch 4 seconds after sending, all 5 pages in 1.3 seconds, no input." }),
    V("V02", "L1", "2026-12-14 09:00:09", UA.desk, "198.51.100.24", "d-9102", null, [[1, 0, 350, []], [2, 350, 700, []], [3, 700, 1050, []], [4, 1050, 1350, []], [5, 1350, 1600, []]],
      { bot: true, reader: null, ms: 0, why: "The same scanner's second pass with an ordinary desktop user agent: 9 seconds after sending, all 5 pages in 1.6 seconds, no input, from a hosting range." }),
    V("V03", "L2", "2026-12-14 10:12:31", UA.prev, "198.51.100.77", "d-9103", null, [[1, 0, 800, []]],
      { bot: true, reader: null, ms: 0, why: "Chat app link preview: the link was pasted into a team channel, and the fetcher loaded the cover page only." }),
    V("V04", "L2", "2026-12-14 10:20:05", UA.desk, "203.0.113.12", "d-9104", null, [[1, 0, 15000, [6000, 12000]], [2, 15000, 52000, [25000, 38000, 50000]], [3, 52000, 97000, [64000, 80000, 95000]]],
      { bot: false, reader: "Odo Brackwell", ms: 97000, why: "Odo reads cover, scope and pricing." }),
    V("V05", "L3", "2026-12-14 12:41:10", UA.mob, "192.0.2.15", "d-9105", "wren.hollinby@example.com", [[1, 0, 9000, [4000]], [2, 9000, 48000, [20000, 33000, 46000]], [3, 48000, 71000, [60000, 70000]]],
      { bot: false, reader: "Wren Hollinby", ms: 71000, why: "Wren starts on a phone at lunch and gives an email address at the gate." }),
    V("V06", "L3", "2026-12-14 16:05:42", UA.desk, "203.0.113.88", "d-9106", "wren.hollinby@example.com", [[3, 0, 95000, [15000, 40000, 62000, 88000]], [4, 95000, 140000, [110000, 128000, 139000]], [5, 140000, 160000, [150000, 158000]]],
      { bot: false, reader: "Wren Hollinby", ms: 160000, why: "Wren again, on a laptop with the same email, picking up at pricing. One reader, a return visit." }),
    V("V07", "L4", "2026-12-14 11:47:20", UA.desk, "203.0.113.40", "d-9107", "caspian.durle@example.com", [[1, 0, 12000, [5000, 11000]], [2, 12000, 70000, [30000, 50000, 68000]], [3, 70000, 150000, [90000, 115000, 140000, 149000]]],
      { bot: false, reader: "Caspian Durle", ms: 150000, why: "Caspian reads at the office." }),
    V("V08", "L4", "2026-12-14 14:03:55", UA.desk, "203.0.113.40", "d-9108", null, [[3, 0, 64000, [14000, 30000, 47000, 62000]], [5, 64000, 106000, [80000, 95000, 104000]]],
      { bot: false, reader: "Colleague at Oakhallow (forwarded)", ms: 106000, why: "Caspian forwarded the link. A colleague opens it on another computer behind the same office address and goes to pricing and security. A second reader." }),
    V("V09", "L5", "2026-12-14 16:40:00", UA.desk, "203.0.113.61", "d-9109", null, [[1, 0, 10000, [4000, 9000]], [2, 10000, 44000, [22000, 35000, 43000]], [3, 44000, 33164000, [70000, 95000]]],
      { bot: false, reader: "Petra Vossage", ms: 155000, why: "Petra reads, then leaves the pricing page open overnight: it stays open 9h 12m with no input after its first 51 seconds." }),
    V("V10", "L6", "2026-12-14 15:22:10", UA.desk, "203.0.113.105", "d-9110", "ilan.thrupp@example.com", [[1, 0, 11000, [5000, 10000]], [2, 11000, 60000, [25000, 41000, 58000]], [3, 60000, 165000, [80000, 104000, 128000, 150000, 163000]], [4, 165000, 190000, [176000, 188000]], [5, 190000, 214000, [200000, 212000]]],
      { bot: false, reader: "Ilan Thrupp", ms: 214000, why: "A plain full read." }),
    V("V11", "L6", "2026-12-15 09:10:00", UA.desk, "203.0.113.105", "d-9110", null, [[3, 0, 58000, [12000, 30000, 47000, 57000]]],
      { bot: false, reader: "Ilan Thrupp", ms: 58000, why: "Ilan comes back the next morning on the same computer to check pricing. A return visit." }),
    V("V12", "L7", "2026-12-14 15:00:45", UA.mob, "192.0.2.44", "d-9112", null, [[1, 0, 8000, [3000, 7000]], [2, 8000, 50000, [19000, 31000, 44000, 49000]], [3, 50000, 130000, [66000, 85000, 104000, 122000, 129000]]],
      { bot: false, reader: "Maud Ferrigan", ms: 130000, why: "Maud has a phone in hand when the email arrives and opens the link 45 seconds later. A real read, just fast." }),
  ];
  const byVisit = Object.fromEntries(VISITS.map((v) => [v.id, v]));

  // Filter versions as behaviours. Custom starts from Filter v2.
  const VERSIONS = {
    "Filter v1": { bot: "ua", preview: "count", reader: "device", time: "raw" },
    "Filter v2": { bot: "ua_speed", preview: "drop", reader: "link", time: "cap10" },
  };
  const OPTIONS = {
    bot: [["ua", "headless user agents only"], ["ua_speed", "headless user agents, plus any open within 2 minutes of sending"], ["ua_behaviour", "headless user agents, plus no input and the whole visit under 3 seconds"]],
    preview: [["count", "count link preview fetches as views"], ["drop", "drop link preview fetchers as bots"]],
    reader: [["link", "one reader per tracked link"], ["device", "one reader per device"], ["ip", "one reader per IP address"], ["email_device", "same captured email or same device is one reader"]],
    time: [["raw", "page opened to page closed"], ["cap10", "page opened to closed, capped at 10 minutes a page"], ["idle60", "only up to 60 seconds after the last input on a page"]],
  };
  const LABEL = { bot: "Bot rule", preview: "Link previews", reader: "Readers", time: "Reading time" };
  let custom = Object.assign({}, VERSIONS["Filter v2"]);

  // Engine.
  const visitLen = (v) => v.pv[v.pv.length - 1][2];
  const inputs = (v) => v.pv.reduce((t, p) => t + p[3].length, 0);
  function pageMs(p, mode) {
    const len = p[2] - p[1];
    if (mode === "raw") return len;
    if (mode === "cap10") return Math.min(len, CAP_MS);
    const pts = [p[1]].concat(p[3], [p[2]]);
    let t = 0; for (let i = 1; i < pts.length; i++) t += Math.min(pts[i] - pts[i - 1], IDLE_MS);
    return t;
  }
  function runFilter(cfg) {
    const out = {};
    const uaList = [UA.head].concat(cfg.preview === "drop" ? [UA.prev] : []);
    VISITS.forEach((v) => {
      let bot = false, reason = "";
      if (uaList.indexOf(v.ua) >= 0) { bot = true; reason = "user agent on the bot list"; }
      else if (cfg.bot === "ua_speed" && T(v.at) - T(byLink[v.link].sent) < SPEED_MS) { bot = true; reason = "opened within 2 minutes of sending"; }
      else if (cfg.bot === "ua_behaviour" && inputs(v) === 0 && visitLen(v) < BEHAVIOUR_MS) { bot = true; reason = "no input and the whole visit under 3 seconds"; }
      const pages = PAGES.map(() => 0);
      v.pv.forEach((p) => (pages[p[0] - 1] += pageMs(p, cfg.time)));
      out[v.id] = { bot, reason, ms: bot ? 0 : pages.reduce((a, b) => a + b, 0), pages: bot ? PAGES.map(() => 0) : pages, reader: null };
    });
    LINKS.forEach((L) => {
      const hs = VISITS.filter((v) => v.link === L.id && !out[v.id].bot);
      if (cfg.reader === "email_device") {
        const par = {}, find = (x) => (par[x] === x ? x : (par[x] = find(par[x])));
        hs.forEach((v) => (par[v.id] = v.id));
        hs.forEach((a) => hs.forEach((b) => { if ((a.email && a.email === b.email) || a.dev === b.dev) par[find(a.id)] = find(b.id); }));
        const lab = {};
        hs.forEach((v) => { const r = find(v.id), em = hs.filter((x) => find(x.id) === r && x.email).map((x) => x.email)[0]; lab[r] = em || "device " + hs.find((x) => find(x.id) === r).dev; });
        hs.forEach((v) => (out[v.id].reader = lab[find(v.id)]));
      } else hs.forEach((v) => (out[v.id].reader = cfg.reader === "link" ? L.to : cfg.reader === "device" ? "device " + v.dev : "IP " + v.ip));
    });
    return out;
  }

  // Scoring. A pasted run gives {bot, reader, seconds} per visit; stage and reader counts are derived the same way.
  const stageOf = (ms, humans) => (!humans ? "Sent" : ms >= ENGAGED_MS ? "Engaged" : "Opened");
  function scoreRun(run) {
    const res = LINKS.map((L) => {
      const vs = VISITS.filter((v) => v.link === L.id), errs = [];
      const o = (v) => run[v.id] || { bot: true, reader: null, ms: 0 };
      const hum = vs.filter((v) => !o(v).bot), both = vs.filter((v) => !o(v).bot && !v.gold.bot);
      const ms = hum.reduce((t, v) => t + o(v).ms, 0), readers = new Set(hum.map((v) => o(v).reader)).size;
      const gMs = vs.filter((v) => !v.gold.bot).reduce((t, v) => t + v.gold.ms, 0), gReaders = new Set(vs.filter((v) => !v.gold.bot).map((v) => v.gold.reader)).size;
      const stage = stageOf(ms, hum.length);
      vs.forEach((v) => {
        if (v.gold.bot && !o(v).bot) errs.push({ kind: "bot counted as a reader", v: v.id, note: `${v.id} is a bot but was counted as ${o(v).reader === null || o(v).reader === undefined ? "a reader" : "reader ‘" + o(v).reader + "’"}.` });
        if (!v.gold.bot && o(v).bot) errs.push({ kind: "human dropped as a bot", v: v.id, note: `${v.id} is ${v.gold.reader} reading for ${dur(v.gold.ms)}, dropped as a bot${o(v).reason ? " (" + o(v).reason + ")" : ""}.` });
      });
      const merged = both.some((a) => both.some((b) => o(a).reader === o(b).reader && a.gold.reader !== b.gold.reader));
      const split = both.some((a) => both.some((b) => a.gold.reader === b.gold.reader && o(a).reader !== o(b).reader));
      if (merged) errs.push({ kind: "merged readers", note: `Different people were counted as one reader: ${both.map((v) => v.id + " ‘" + o(v).reader + "’").join(", ")}.` });
      if (split) errs.push({ kind: "split reader", note: `One person was counted as several readers: ${both.map((v) => v.id + " ‘" + o(v).reader + "’").join(", ")}.` });
      both.forEach((v) => {
        if (o(v).ms > v.gold.ms) errs.push({ kind: "inflated reading time", v: v.id, note: `${v.id}: ${dur(o(v).ms)} counted, ${dur(v.gold.ms)} of active reading.` });
        else if (o(v).ms < v.gold.ms) errs.push({ kind: "reading time too low", v: v.id, note: `${v.id}: ${dur(o(v).ms)} counted, ${dur(v.gold.ms)} of active reading.` });
      });
      if (stage !== L.stage) errs.push({ kind: "wrong pipeline stage", note: `Shown as ${stage}, should be ${L.stage}.` });
      return { L, vs, errs, ms, readers, stage, gMs, gReaders, views: hum.length, gViews: vs.filter((v) => !v.gold.bot).length };
    });
    const n = (k) => res.reduce((t, x) => t + x.errs.filter((e) => e.kind === k).length, 0);
    return { res, bots: n("bot counted as a reader"), dropped: n("human dropped as a bot"), readerErr: res.filter((x) => x.errs.some((e) => e.kind === "merged readers" || e.kind === "split reader")).length,
      inflated: n("inflated reading time"), low: n("reading time too low"), stageOk: res.filter((x) => x.stage === x.L.stage).length, passed: res.filter((x) => !x.errs.length).length };
  }

  // Formatting.
  function dur(ms) {
    if (ms < 60000 && ms % 1000) return (ms / 1000).toFixed(1) + "s";
    const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}h ${m}m ${r}s` : m ? `${m}m ${r}s` : `${r}s`;
  }

  // Rendering.
  let ver = "Filter v1", onlyBad = false, pasted = null, pasteErr = "";
  const runOf = (v) => (v === "Paste output" ? pasted || {} : runFilter(v === "Custom" ? custom : VERSIONS[v]));
  const exportRun = (run) => "{\n" + VISITS.map((v) => `"${v.id}": ${JSON.stringify({ bot: run[v.id].bot, reader: run[v.id].reader, seconds: run[v.id].ms / 1000 })}`).join(",\n") + "\n}";
  const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
  const pl = (n, one, many) => (n === 1 ? one : many);
  function board(A) {
    const col = (st) => `<div><div class="label">${st}</div>${A.res.filter((x) => x.stage === st).map((x) => `<div class="hvz-chip ${x.stage === x.L.stage ? "ok" : "no"}"><b>${esc(x.L.acct)}</b><br><span class="small">${x.views} ${pl(x.views, "view", "views")} · ${x.readers} ${pl(x.readers, "reader", "readers")} · ${dur(x.ms)}</span>${x.stage === x.L.stage ? "" : `<br><span class="small">should be ${x.L.stage}</span>`}</div>`).join("") || '<div class="small note">none</div>'}</div>`;
    return `<div class="label">Pipeline this version would show (synthetic)</div><p class="small note" style="margin:2px 0 8px">Opened needs one human visit; Engaged needs ${ENGAGED_MS / 60000} minutes of human reading in total. Red cards sit in the wrong column.</p><div class="grid3">${["Sent", "Opened", "Engaged"].map(col).join("")}</div>`;
  }
  function pageBars(x, run) {
    if (x.vs.some((v) => run[v.id] && !run[v.id].pages)) return '<div class="small note">Pasted output has no per-page times, so only the totals are scored.</div>';
    const ref = PAGES.map((_, i) => x.vs.filter((v) => !v.gold.bot).reduce((t, v) => t + v.pv.filter((p) => p[0] === i + 1).reduce((s, p) => s + pageMs(p, "idle60"), 0), 0));
    const got = PAGES.map((_, i) => x.vs.filter((v) => run[v.id] && !run[v.id].bot && run[v.id].pages).reduce((t, v) => t + run[v.id].pages[i], 0));
    const mx = Math.max(1, ...ref, ...got.map((g) => Math.min(g, 2 * Math.max(1, ...ref))));
    if (!ref.some((r) => r) && !got.some((g) => g)) return '<div class="small note">No reading on any page.</div>';
    return PAGES.map((p, i) => `<div class="row small" style="gap:8px;margin:2px 0"><span style="min-width:70px">${p}</span><div class="bar" style="flex:1"><span style="width:${Math.min(100, (100 * ref[i]) / mx)}%;background:#c9c6bb"></span></div><div class="bar" style="flex:1"><span style="width:${Math.min(100, (100 * got[i]) / mx)}%;background:var(--${got[i] === ref[i] ? "good" : "bad"})"></span></div><span class="mono" style="min-width:150px">${dur(got[i])} <span class="note">ref ${dur(ref[i])}</span></span></div>`).join("");
  }
  function render() {
    $("hvz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom", "Paste output"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("hvz-custom").style.display = ver === "Custom" ? "" : "none";
    $("hvz-paste").style.display = ver === "Paste output" ? "" : "none";
    $("hvz-perr").textContent = pasteErr;
    const run = runOf(ver), A = scoreRun(run), B = scoreRun(runOf("Filter v1")), isBase = ver === "Filter v1";
    $("hvz-stats").innerHTML = stat(A.bots, pl(A.bots, "bot visit counted as a reader", "bot visits counted as readers"), A.bots) + stat(A.dropped, pl(A.dropped, "human visit dropped as a bot", "human visits dropped as bots"), A.dropped)
      + stat(A.readerErr, pl(A.readerErr, "account with merged or split readers", "accounts with merged or split readers"), A.readerErr) + stat(A.inflated, pl(A.inflated, "inflated reading time", "inflated reading times") + (A.low ? ` <span class="mono">(${A.low} too low)</span>` : ""), A.inflated + A.low)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === LINKS.length ? "good" : "warn"})">${A.passed}<small> / ${LINKS.length}</small></div><div class="small note">accounts fully right (${A.stageOk} of ${LINKS.length} at the right stage)</div></div>`;
    if (isBase) $("hvz-reg").textContent = "Filter v1 is the baseline. An account is right when every visit is marked bot or human as by hand, readers are grouped as by hand, every reading time matches and the pipeline stage follows.";
    else {
      const fixed = A.res.filter((x, i) => !x.errs.length && B.res[i].errs.length).map((x) => x.L.acct), broke = A.res.filter((x, i) => x.errs.length && !B.res[i].errs.length).map((x) => x.L.acct);
      $("hvz-reg").innerHTML = `Against Filter v1: fixes <b>${esc(fixed.join(", ") || "none")}</b>; regresses <b>${esc(broke.join(", ") || "none")}</b>.`;
    }
    $("hvz-board").innerHTML = board(A);
    $("hvz-accts").innerHTML = A.res.filter((x) => !onlyBad || x.errs.length).map((x) => {
      const L = x.L, kinds = [...new Set(x.errs.map((e) => e.kind))];
      const pills = kinds.length ? kinds.map((k) => `<span class="pill bad">${k}</span>`).join(" ") : '<span class="pill good">right</span>';
      const rows = x.vs.map((v) => {
        const o = run[v.id] || { bot: true, reader: null, ms: 0 }, okB = o.bot === v.gold.bot, okT = o.bot || v.gold.bot || o.ms === v.gold.ms;
        const pages = v.pv.map((p) => p[0]).join(", ");
        return `<tr><td class="mono">${v.id}</td><td>${dur(T(v.at) - T(L.sent))}</td><td>${esc(v.ua)}</td><td class="mono">${esc(v.ip)}<br><span class="note">${netOf(v.ip)}</span></td><td class="mono">${esc(v.dev)}</td><td class="mono">${v.email ? esc(v.email) : "none"}</td><td>${pages} <span class="note">in ${dur(visitLen(v))}, ${inputs(v)} ${pl(inputs(v), "input", "inputs")}</span></td>
          <td><span class="pill ${okB ? "good" : "bad"}">${o.bot ? "bot" : "human"}</span>${o.reason ? `<br><span class="note">${esc(o.reason)}</span>` : ""}</td><td>${o.bot ? "none" : esc(o.reader === null || o.reader === undefined ? "none" : o.reader)}</td><td class="mono" style="color:var(--${okT ? "ink" : "bad"})">${o.bot ? "none" : dur(o.ms)}</td>
          <td>${v.gold.bot ? "bot" : esc(v.gold.reader) + ", " + dur(v.gold.ms)}</td></tr>`;
      }).join("");
      return `<div class="case ${x.errs.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${L.id} · ${esc(L.acct)} · link for ${esc(L.to)}</b><span><span class="pill info">${esc(L.trap)}</span> ${pills}</span></div>
        <div class="case meta">Sent ${esc(L.sent)} UTC · ${x.vs.length} ${pl(x.vs.length, "visit", "visits")} logged · this version: ${x.stage}, ${x.readers} ${pl(x.readers, "reader", "readers")}, ${dur(x.ms)} · hand-set: ${L.stage}, ${x.gReaders} ${pl(x.gReaders, "reader", "readers")}, ${dur(x.gMs)}</div>
        ${x.vs.length ? `<div class="tablewrap" style="margin-top:8px"><table class="small"><thead><tr><th>Visit</th><th>After send</th><th>User agent</th><th>IP</th><th>Device</th><th>Email given</th><th>Pages</th><th>${esc(ver)}</th><th>Reader</th><th>Reading time</th><th>Hand-set mark</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Page engagement (grey: reference, coloured: this version)</div>${pageBars(x, run)}</div><div><div class="label">Why each visit is marked that way</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${x.vs.map((v) => `<li><span class="mono">${v.id}</span> ${esc(v.gold.why)}</li>`).join("")}</ul></div></div>` : '<p class="small note">No visits: nobody has opened this link yet.</p>'}
        ${x.errs.length ? `<ul class="small err" style="margin:6px 0 0;padding-left:18px">${x.errs.map((e) => `<li>${e.kind}: ${esc(e.note)}</li>`).join("")}</ul>` : ""}</div>`;
    }).join("") || '<p class="note">Every account is right for this version.</p>';
  }
  function renderStatic() {
    $("hvz-custom").innerHTML = `<div class="label">Build your own filter version</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="hvz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("hvz-paste").innerHTML = `<div class="label">Paste a filter's output</div><p class="small note" style="margin:0 0 6px">One entry per visit: {"bot": true or false, "reader": any label (visits with the same label are one reader), "seconds": reading time}. A visit left out counts as a bot. Prefilled with Filter v1's output; edit it and press Score.</p><textarea id="hvz-out" spellcheck="false"></textarea><div class="row" style="margin-top:6px;gap:10px"><button class="btn small" id="hvz-go">Score this output</button><span class="err" id="hvz-perr"></span></div>`;
    $("hvz-out").value = exportRun(runFilter(VERSIONS["Filter v1"]));
    $("hvz-doc").innerHTML = `<div class="label">What was sent</div><p class="small" style="margin:4px 0">${esc(DOC)}: ${PAGES.map((p, i) => `${i + 1} ${p}`).join(", ")}. One tracked link per account, sent by the invented seller Quillfern Software on 14 Dec 2026 (UTC).</p><p class="small note" style="margin:4px 0 0">IP addresses use only the RFC 5737 documentation ranges, labelled here as ${NETS.map((n) => `<span class="mono">${n[0]}x</span> ${n[1]}`).join(", ")}. User agents are generic placeholders. Reference reading time counts a page only up to ${IDLE_MS / 1000} seconds after its last scroll, click or key.</p>`;
  }
  function parseOut() {
    try {
      const o = JSON.parse($("hvz-out").value);
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by visit id");
      const run = {};
      Object.keys(o).forEach((k) => {
        if (!byVisit[k]) throw new Error(`unknown visit ${k}`);
        const v = o[k];
        if (!v || typeof v.bot !== "boolean") throw new Error(`${k}: needs "bot" true or false`);
        if (!v.bot && (typeof v.seconds !== "number" || !isFinite(v.seconds) || v.seconds < 0)) throw new Error(`${k}: needs "seconds" as a number of 0 or more`);
        if (!v.bot && (v.reader === null || v.reader === undefined || v.reader === "")) throw new Error(`${k}: a human visit needs a "reader" label`);
        run[k] = { bot: v.bot, reason: "", reader: v.bot ? null : String(v.reader), ms: v.bot ? 0 : Math.round(v.seconds * 1000) };
      });
      pasted = run; pasteErr = "";
    } catch (e) { pasteErr = "Could not read the output: " + e.message; pasted = pasted || {}; }
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("hvz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; if (v === "Paste output" && !pasted) parseOut(); render(); } };
    $("hvz-filter").onchange = () => { onlyBad = $("hvz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("hvz-c-" + k).onchange = () => { custom[k] = $("hvz-c-" + k).value; render(); }));
    $("hvz-go").onclick = () => { parseOut(); render(); };
    render();
  });
})();
