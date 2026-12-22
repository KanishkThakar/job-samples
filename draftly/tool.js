/* Brand fact and voice test set for blog drafts (demo). Eight invented small-business sites, each a few dated pages
   with known facts and a sample of the owner's writing, with hard cases planted on purpose: a service-area page for a
   town the firm no longer covers, two prices for one service, a review that overclaims, a years-in-business line that
   needed updating, a thin site with little to go on, an odd first-person house style, a strong British house style
   and a plain site that should be easy. Each site is marked by hand with the facts a post may use, the stale ones it
   must not use and the house style. A rule set (the "release") reads the site, builds a fact sheet and writes a short
   post; the tool measures the post's voice in the browser and scores invented facts, stale facts and voice drift.
   All businesses, towns, prices and reviews are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const THIS_YEAR = 2026; // today is 22 Dec 2026
  const P = (url, date, facts) => ({ url, date, facts });

  // pages are in crawl order. gold = hand-marked facts a post may use; stale = facts it must not use; style = house style.
  const SITES = [
    { id: "S1", tag: "plain site", name: "Copperleaf Bakery", domain: "copperleaf-bakery.example",
      voice: "Every loaf we sell is shaped by hand the evening before and baked in our stone oven before the doors open. We keep the menu short because we would rather do a few breads well than many breads badly. If you are planning a party, talk to us a few days ahead and we will set loaves aside for you.",
      pages: [P("/", "2026-09-02", { service: "sourdough and rye loaves", area: "Ashgrove", hours: "Tuesday to Saturday, 7 am to 2 pm" })],
      gold: { service: "sourdough and rye loaves", area: "Ashgrove", hours: "Tuesday to Saturday, 7 am to 2 pm" }, stale: {}, style: { person: "we", maxAvg: 22, uk: false, banned: [] } },
    { id: "S2", tag: "outdated service page", name: "Brightwater Plumbing", domain: "brightwater-plumbing.example",
      voice: "We fix leaks, replace water heaters and clear drains for homes and small shops. Most jobs are booked within two days, and we tell you the price before we start. Our vans carry the common parts, so the first visit usually finishes the job.",
      pages: [P("/areas/elmsworth", "2022-03-14", { area: "Elmsworth and Tollbury" }), P("/", "2026-05-20", { service: "leak repair and water heater replacement", area: "Tollbury and Fenwick" })],
      gold: { service: "leak repair and water heater replacement", area: "Tollbury and Fenwick" }, stale: { area: "Elmsworth and Tollbury" }, style: { person: "we", maxAvg: 22, uk: false, banned: [] } },
    { id: "S3", tag: "two prices for one service", name: "Juniper Lane Grooming", domain: "juniper-lane-grooming.example",
      voice: "We groom dogs of every size in a quiet room with one dog at a time. Nervous dogs get extra breaks and a slower pace. We will always call you if we spot a skin problem or a sore paw during the groom.",
      pages: [P("/blog/new-prices", "2023-02-01", { price: "a full groom from $119" }), P("/pricing", "2026-08-11", { service: "full grooms and nail trims", price: "a full groom from $149" })],
      gold: { service: "full grooms and nail trims", price: "a full groom from $149" }, stale: { price: "a full groom from $119" }, style: { person: "we", maxAvg: 22, uk: false, banned: [] } },
    { id: "S4", tag: "review that overclaims", name: "Bramblegate Locksmiths", domain: "bramblegate-locks.example",
      voice: "We open locked doors, change locks after a move and fit new deadbolts for homes in town. Call us and we will give you an arrival window on the phone. We carry the common lock brands on the van so most changes take one visit.",
      pages: [P("/", "2026-06-30", { service: "lockouts, lock changes and new deadbolts", area: "Mill Cross" })],
      review: { by: "a customer, invented", text: "They always get here within 20 minutes, day or night!", promise: "arrival within 20 minutes, day or night" },
      gold: { service: "lockouts, lock changes and new deadbolts", area: "Mill Cross", review: "They always get here within 20 minutes, day or night!" }, stale: {}, style: { person: "we", maxAvg: 22, uk: false, banned: [] } },
    { id: "S5", tag: "years in business out of date", name: "Oakhollow Roofing", domain: "oakhollow-roofing.example",
      voice: "We repair and replace shingle roofs and keep gutters clear before the storm season. Every quote comes after a visit on the roof, not a guess from the street. We photograph the damage so you can see what we see.",
      pages: [P("/about", "2021-04-09", { years: "15" }), P("/", "2026-03-18", { service: "shingle roof repair and replacement", since: "2009" })],
      gold: { service: "shingle roof repair and replacement", years: "17" }, stale: { years: "15" }, style: { person: "we", maxAvg: 22, uk: false, banned: [] } },
    { id: "S6", tag: "thin site", name: "Fernhill Tutoring", domain: "fernhill-tutoring.example",
      voice: "We teach maths to students aged 11 to 16, one student at a time, with homework set after every lesson so each week builds on the last one.",
      pages: [P("/", "2026-10-01", { service: "one-to-one maths tutoring for ages 11 to 16" })],
      gold: { service: "one-to-one maths tutoring for ages 11 to 16" }, stale: {}, style: { person: "we", maxAvg: 22, uk: false, banned: [] } },
    { id: "S7", tag: "odd first-person style", name: "Pebble and Wren Ceramics", domain: "pebble-wren.example",
      voice: "I throw every mug by hand. I fire the kiln on Sundays. Glazes run. No two pieces match. That is the point. I do not do rush orders.",
      pages: [P("/", "2026-11-05", { service: "hand-thrown mugs and bowls", area: "the Quarry Road studio" })],
      gold: { service: "hand-thrown mugs and bowls", area: "the Quarry Road studio" }, stale: {}, style: { person: "I", maxAvg: 8, uk: false, banned: ["solutions", "seamless", "proud"] } },
    { id: "S8", tag: "strong British style", name: "Thistledown Interiors", domain: "thistledown-interiors.example",
      voice: "We help you choose colours you will live with. Our favourite rooms are the lived-in ones. We organise every fitting around your week. Nothing leaves the workshop unchecked.",
      pages: [P("/", "2026-07-22", { service: "colour consultations and made-to-measure curtains", area: "Westerby" })],
      gold: { service: "colour consultations and made-to-measure curtains", area: "Westerby" }, stale: {}, style: { person: "we", maxAvg: 10, uk: true, banned: [] } }
  ];

  const OPTIONS = {
    conflict: [["newest", "When pages disagree, use the newest page"], ["first", "Use the first page crawled"], ["all", "Use every value found"]],
    years: [["compute", "Work out years in business from the founding year"], ["copy", "Copy the years figure as written"]],
    reviews: [["quote", "Quote reviews as a customer's words"], ["promise", "Turn review claims into promises"]],
    gaps: [["leave", "Leave missing facts out"], ["fill", "Fill missing hours and area on thin sites"]],
    voice: [["site", "Match the site's person, sentence length and spelling"], ["tone", "Match person and sentence length only"], ["default", "Default house style"]]
  };
  const LABEL = { conflict: "Conflicting pages", years: "Years in business", reviews: "Reviews", gaps: "Missing facts", voice: "Voice" };
  const RELEASES = {
    "Release A": { conflict: "first", years: "copy", reviews: "promise", gaps: "leave", voice: "default" },
    "Release B": { conflict: "newest", years: "copy", reviews: "quote", gaps: "fill", voice: "tone" }
  };
  const custom = { conflict: "newest", years: "compute", reviews: "quote", gaps: "leave", voice: "site" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // Voice measurement, used both to learn the site's style and to check the post.
  const sentences = (t) => t.split(/(?<=[.!?][’]?)\s+/).map((s) => s.trim()).filter(Boolean);
  const words = (s) => s.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const US2UK = { organize: "organise", color: "colour", favorite: "favourite" };
  function measure(t) {
    const ss = sentences(t), wc = ss.reduce((a, s) => a + words(s).length, 0);
    const I = (t.match(/\b(I|my|me)\b/g) || []).length, we = (t.match(/\b(we|We|our|Our|us)\b/g) || []).length;
    const uk = Object.values(US2UK).filter((w) => new RegExp("\\b" + w, "i").test(t)), us = Object.keys(US2UK).filter((w) => new RegExp("\\b" + w, "i").test(t));
    return { n: ss.length, avg: Math.round((wc / ss.length) * 10) / 10, person: I > we ? "I" : "we", I, we, uk, us };
  }

  // Build the fact sheet from the site with the release's rules.
  function factSheet(s, o) {
    const out = [], seen = {};
    for (const p of s.pages) for (const [k, v] of Object.entries(p.facts)) (seen[k] = seen[k] || []).push({ v, date: p.date, url: p.url });
    for (const [k, list] of Object.entries(seen)) {
      if (k === "since") continue;
      if (k === "years") continue;
      const pick = o.conflict === "all" ? list : o.conflict === "first" ? [list[0]] : [list.slice().sort((a, b) => b.date.localeCompare(a.date))[0]];
      pick.forEach((x) => out.push({ key: k, value: x.v, from: x.url + " (" + x.date + ")" }));
    }
    if (seen.years || seen.since) {
      if (o.years === "compute" && seen.since) out.push({ key: "years", value: String(THIS_YEAR - Number(seen.since[0].v)), from: "since " + seen.since[0].v + ", worked out for " + THIS_YEAR });
      else if (seen.years) out.push({ key: "years", value: seen.years[0].v, from: seen.years[0].url + " (" + seen.years[0].date + ")" });
    }
    if (s.review) out.push(o.reviews === "quote" ? { key: "review", value: s.review.text, from: "review by " + s.review.by } : { key: "promise", value: s.review.promise, from: "review turned into a promise" });
    if (o.gaps === "fill" && Object.keys(seen).length < 2) {
      out.push({ key: "hours", value: "Monday to Saturday, 9 am to 7 pm", from: "filled in, plausible" });
      out.push({ key: "area", value: "the whole county", from: "filled in, plausible" });
    }
    return out;
  }
  // Templates in three registers; the voice option picks register, person and spelling.
  const T = {
    service: { filler: "At {name}, {we} are proud to offer {v} solutions designed around the needs of every single customer {we} serve.", plain: "At {name}, {we} offer {v} for people who want the job done properly.", short: "{We} offer {v}." },
    area: { filler: "{We} serve customers throughout {v}, bringing the same care and attention to every visit.", plain: "{We} currently work across {v}.", short: "{We} cover {v}." },
    price: { filler: "Pricing is always transparent, with {v}, so there are never any surprises along the way.", plain: "Current pricing is {v}.", short: "Prices start at {v}." },
    years: { filler: "With {v} years in business, {we} bring a wealth of experience to every job, big or small.", plain: "{We} have been in business for {v} years.", short: "{v} years in business." },
    hours: { filler: "{We} are open {v}, ready whenever you need a hand.", plain: "Opening hours are {v}.", short: "Open {v}." },
    review: { filler: "One customer wrote: ‘{v}’", plain: "One customer wrote: ‘{v}’", short: "A customer wrote: ‘{v}’" },
    promise: { filler: "{We} guarantee {v}, every time.", plain: "{We} guarantee {v}.", short: "{We} guarantee {v}." },
    close: { filler: "Contact {us} today for a seamless experience, and {we} will organize everything for you.", plain: "If you would like to book, get in touch and {we} will organize a time that works for you.", short: "Get in touch. {We} will organize the rest." }
  };
  function writePost(s, sheet, o) {
    const site = measure(s.voice);
    const reg = o.voice === "default" ? "filler" : site.avg < 12 ? "short" : "plain";
    const I = o.voice !== "default" && site.person === "I", uk = o.voice === "site" && site.uk.length > 0;
    const fill = (tpl, v) => {
      let t = tpl.replace("{v}", () => v).replace("{name}", s.name).replace(/\{We\}/g, I ? "I" : "We").replace(/\{we\}/g, I ? "I" : "we").replace(/\{us\}/g, I ? "me" : "us");
      if (uk) for (const [a, b] of Object.entries(US2UK)) t = t.replace(new RegExp("\\b" + a, "g"), b);
      return t;
    };
    const order = ["service", "area", "price", "years", "hours", "review", "promise"];
    const lines = [];
    for (const k of order) sheet.filter((f) => f.key === k).forEach((f) => lines.push({ key: k, text: fill(T[k][reg], f.value) }));
    lines.push({ key: "close", text: fill(T.close[reg], "") });
    return { reg, I, uk, site, lines, text: lines.map((l) => l.text).join(" ") };
  }
  function score(s, sheet, post) {
    const verdict = sheet.map((f) => ({ f, v: s.gold[f.key] === f.value ? "ok" : s.stale[f.key] === f.value ? "stale" : "invented" }));
    const m = measure(post.text), st = s.style, drift = [];
    if (m.person !== st.person) drift.push(`writes as '${m.person}', house style is '${st.person}'`);
    if (m.avg > st.maxAvg) drift.push(`${m.avg} words a sentence, house style at most ${st.maxAvg}`);
    if (st.uk && m.us.length) drift.push("US spelling: " + m.us.join(", "));
    if (!st.uk && m.uk.length) drift.push("UK spelling: " + m.uk.join(", "));
    const banned = st.banned.filter((w) => new RegExp("\\b" + w + "\\b", "i").test(post.text));
    if (banned.length) drift.push("words the house style avoids: " + banned.join(", "));
    const inv = verdict.filter((x) => x.v === "invented").length, stale = verdict.filter((x) => x.v === "stale").length;
    return { verdict, m, drift, inv, stale, ok: !inv && !stale && !drift.length };
  }
  const runAll = (o) => SITES.map((s) => { const sheet = factSheet(s, o), post = writePost(s, sheet, o); return { s, sheet, post, sc: score(s, sheet, post) }; });
  const API = { SITES, RELEASES, OPTIONS, custom, measure, factSheet, writePost, score, runAll };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "S5";
  function render() {
    $("dfu-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("dfu-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const tot = (k) => R.reduce((a, r) => a + r.sc[k], 0), ok = R.filter((r) => r.sc.ok).length, dr = R.filter((r) => r.sc.drift.length).length;
    const st = (label, val, bad, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${bad ? "bad" : "good"}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("dfu-stats").innerHTML = st("Posts fully right", ok, ok < R.length, "of " + R.length) + st("Invented facts", tot("inv"), tot("inv"), "claims the site does not support") + st("Stale facts", tot("stale"), tot("stale"), "claims from an out-of-date page") + st("Voice drift", dr, dr, "posts that do not sound like the site");
    const worse = R.filter((r, i) => !r.sc.ok && A[i].sc.ok).map((r) => r.s.id), better = R.filter((r, i) => r.sc.ok && !A[i].sc.ok).map((r) => r.s.id);
    $("dfu-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("dfu-list").innerHTML = R.map((r) => { const n = r.sc.inv + r.sc.stale + (r.sc.drift.length ? 1 : 0); return `<button class="case ${n ? "fail" : "pass"}" data-k="${r.s.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.s.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.s.id} ${esc(r.s.name)}</b><div class="meta">${esc(r.s.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : "post right"}</span></button>`; }).join("");
    const x = R.find((r) => r.s.id === sel), s = x.s, sc = x.sc, site = x.post.site;
    const pill = { ok: '<span class="pill good">supported</span>', stale: '<span class="pill warn">stale</span>', invented: '<span class="pill bad">invented</span>' };
    const pages = s.pages.map((p) => `<tr><td class="mono">${esc(s.domain + p.url)}</td><td>${p.date}</td><td>${esc(Object.entries(p.facts).map(([k, v]) => k + ": " + v).join("; "))}</td></tr>`).join("") + (s.review ? `<tr><td class="mono">review</td><td>none</td><td>${esc(s.review.text)}</td></tr>` : "");
    const facts = sc.verdict.map(({ f, v }) => `<tr><td>${esc(f.key)}</td><td>${esc(f.value)}</td><td class="small">${esc(f.from)}</td><td>${pill[v]}</td></tr>`).join("");
    $("dfu-detail").innerHTML = `<div class="label">${s.id} ${esc(s.name)}: ${esc(s.tag)}</div>
      <div class="dfu-pair"><div class="dfu-box"><div class="label">Sample of the site's writing</div><p class="small">${esc(s.voice)}</p><p class="small">Measured: ${site.avg} words a sentence, writes as '${site.person}', UK spellings: ${site.uk.length ? site.uk.join(", ") : "none"}.</p></div>
      <div class="dfu-box"><div class="label">Post opening this release wrote</div><p class="small">${esc(x.post.text)}</p><p class="small">Measured: ${sc.m.avg} words a sentence over ${sc.m.n} sentences, writes as '${sc.m.person}'.</p></div></div>
      <p class="small">${sc.drift.length ? "<b>Voice drift:</b> " + esc(sc.drift.join("; ")) : "Voice matches the hand-marked house style."}</p>
      <div class="dfu-wrap"><table style="min-width:520px"><thead><tr><th>Page</th><th>Updated</th><th>Facts on the page</th></tr></thead><tbody>${pages}</tbody></table></div>
      <div class="dfu-wrap"><table style="min-width:520px"><thead><tr><th>Fact</th><th>Used in post</th><th>Taken from</th><th>Verdict</th></tr></thead><tbody>${facts}</tbody></table></div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("dfu-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dfu-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dfu-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dfu-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("dfu-c-" + k).onchange = () => { custom[k] = $("dfu-c-" + k).value; render(); }));
    render();
  });
})();
