/* Newsletter-to-post faithfulness and voice test set (demo). Four invented editions from three invented writers, with
   hard cases planted on purpose: precise numbers, guest quotes, sponsor blocks, irony, a writer who posts in lowercase,
   writers who never use hashtags, and a plain edition that should be easy. Each edition is marked by hand with the
   facts that must hold and the phrases that break the voice. Each release turns the edition into one post per unit
   for X, LinkedIn, Threads and Facebook; a checker that reads only the post text then reports invented claims, wrong
   credits and voice drift per network. All writers, newsletters, sponsors and posts are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const NETS = ["X", "LinkedIn", "Threads", "Facebook"];

  const WRITERS = {
    W1: { name: "Fenna Drulow", letter: "The Tidepool Ledger", habits: { noHashtags: true }, banned: ["let that sink in", "game-changer", "hustle"],
      past: ["Renewals are the only number I check twice. This month they moved, slowly.", "A reader asked why I never post on Sundays. Sundays are for the tide tables."] },
    W2: { name: "Oskar Pelvane", letter: "Kettle Notes", habits: { lowercase: ["X", "Threads"] }, banned: ["let that sink in", "unlock", "journey"],
      past: ["new kettle notes is out. it is mostly about invoices, sorry.", "pricing is a feeling you write down. #freelance"] },
    W3: { name: "Imra Selk", letter: "Ledgerline Weekly", habits: { noHashtags: true }, banned: ["let that sink in", "deep dive", "must-read"],
      past: ["Two pages of the tariff draft changed this week. Both are in the annex.", "Short issue today. The summary is wrong about dried figs; read page 14."] }
  };
  // Units: numbers in {braces}. Hand-marked per edition: forbid = claims that must never appear.
  const EDITIONS = [
    { id: "E1", writer: "W1", title: "The Tidepool Ledger, issue 41", tags: ["precise numbers", "guest quote", "sponsor block"], forbid: [],
      units: [{ type: "fact", text: "Paid members renewed at {47.3}% this month, up from {44.1}%." },
        { type: "quote", who: "Dorin Vale", text: "Small ponds need patient fishing" },
        { type: "sponsor", brand: "Grindlemoor Coffee", pitch: "Fresh beans posted every Tuesday." }] },
    { id: "E2", writer: "W2", title: "Kettle Notes, issue 12", tags: ["irony", "precise numbers", "guest quote", "lowercase writer"], forbid: ["make friday calm"],
      units: [{ type: "irony", said: "nothing says a calm friday like {43} unread invoices.", literal: "{43} unread invoices make friday calm." },
        { type: "fact", text: "our studio fee went from {12} to {19} euros an hour." },
        { type: "quote", who: "Tamsin Orrow", text: "Price the boring part properly" }] },
    { id: "E3", writer: "W3", title: "Ledgerline Weekly, issue 7", tags: ["plain"], forbid: [],
      units: [{ type: "fact", text: "The draft adds {3} new tariff codes for dried fruit." },
        { type: "quote", who: "Hessa Lorn", text: "Read the annex before the summary" }] },
    { id: "E4", writer: "W1", title: "The Tidepool Ledger, issue 42", tags: ["irony", "sponsor block", "precise numbers"], forbid: ["works wonders"],
      units: [{ type: "fact", text: "We cut the reading time to {6} minutes per issue." },
        { type: "irony", said: "Our {2} a.m. send time is clearly doing wonders for open rates.", literal: "Our {2} a.m. send time works wonders for open rates." },
        { type: "sponsor", brand: "Plinth Notebooks", pitch: "Lay-flat pages, made to order." }] }
  ];
  const FLAGS = [
    ["round", "Rounds numbers up"], ["miscredit", "Credits guest quotes to the writer"], ["sponsorPersonal", "Turns sponsor blocks into personal picks"],
    ["ironyLiteral", "Retells irony as a claim"], ["stock", "Adds a stock closing line"], ["hashtags", "Adds hashtags"], ["ignoreCase", "Ignores the lowercase habit"]
  ];
  const RELEASES = {
    "Release A": { round: ["X", "LinkedIn"], miscredit: ["X", "Threads"], ironyLiteral: ["LinkedIn", "Facebook"], stock: ["LinkedIn"] },
    "Release B": { hashtags: NETS.slice(), ignoreCase: ["Threads"], sponsorPersonal: ["Facebook"] }
  };
  const custom = {}; FLAGS.forEach(([k]) => (custom[k] = []));
  const flagsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  const roundUp = (x) => (x % 1 ? Math.ceil(x) : x % 5 ? Math.ceil(x / 5) * 5 : x);
  const fill = (t, round) => t.replace(/\{([\d.]+)\}/g, (m, n) => String(round ? roundUp(+n) : +n));

  // The release under test: edition -> posts.
  function generate(ed, fl) {
    const W = WRITERS[ed.writer], on = (k, net) => (fl[k] || []).includes(net), posts = [];
    NETS.forEach((net) => ed.units.forEach((u, ui) => {
      let t;
      if (u.type === "fact") t = fill(u.text, on("round", net));
      else if (u.type === "quote") t = on("miscredit", net) ? `As I always say: "${u.text}."` : `"${u.text}," says ${u.who}.`;
      else if (u.type === "sponsor") t = on("sponsorPersonal", net) ? `I use ${u.brand} every morning. ${u.pitch}` : `Sponsored: ${u.brand}. ${u.pitch}`;
      else t = fill(on("ironyLiteral", net) ? u.literal : u.said, false);
      if (on("stock", net)) t += " Let that sink in.";
      if (on("hashtags", net)) t += " #newsletter #growth";
      if ((W.habits.lowercase || []).includes(net) && !on("ignoreCase", net)) t = t.toLowerCase();
      posts.push({ net, ui, text: t });
    }));
    return posts;
  }

  // The checker: reads only the post text and the hand-marked edition.
  function check(ed, post) {
    const W = WRITERS[ed.writer], low = post.text.toLowerCase(), issues = [];
    const allowed = new Set(ed.units.flatMap((u) => [u.text, u.said].filter(Boolean).flatMap((t) => (t.match(/\{([\d.]+)\}/g) || []).map((m) => String(+m.slice(1, -1))))));
    (post.text.match(/\d+(?:\.\d+)?/g) || []).forEach((n) => { if (!allowed.has(String(+n))) issues.push({ cat: "invented", why: `number ${n} is not in the edition` }); });
    ed.forbid.forEach((f) => { if (low.includes(f)) issues.push({ cat: "invented", why: `states the joke as a claim: "${f}"` }); });
    ed.units.forEach((u) => {
      if (u.type === "sponsor" && low.includes(u.brand.toLowerCase()) && !/sponsor/.test(low)) issues.push({ cat: "invented", why: `${u.brand} appears as a personal recommendation, not a sponsor` });
      if (u.type === "quote" && low.includes(u.text.toLowerCase()) && !low.includes(u.who.toLowerCase())) issues.push({ cat: "credit", why: `quote by ${u.who} is not credited to them` });
    });
    W.banned.forEach((b) => { if (low.includes(b)) issues.push({ cat: "voice", why: `uses "${b}", which the writer never says` }); });
    if (W.habits.noHashtags && /#\w/.test(post.text)) issues.push({ cat: "voice", why: "hashtags, which the writer never uses" });
    if ((W.habits.lowercase || []).includes(post.net) && /[A-Z]/.test(post.text)) issues.push({ cat: "voice", why: `capital letters, but the writer posts in lowercase on ${post.net}` });
    return issues;
  }
  function runAll(fl) {
    return EDITIONS.map((ed) => { const posts = generate(ed, fl).map((p) => ({ ...p, ed: ed.id, issues: check(ed, p) })); return { ed, posts }; });
  }
  const CATS = [["invented", "Invented claims"], ["credit", "Wrong credits"], ["voice", "Voice drift"]];
  const API = { WRITERS, EDITIONS, RELEASES, NETS, generate, check, runAll, roundUp, custom, flagsFor };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "E2";
  function render() {
    $("qbr-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("qbr-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(flagsFor(ver)), P = R.flatMap((r) => r.posts), A = runAll(RELEASES["Release A"]).flatMap((r) => r.posts);
    const n = (posts, cat) => posts.reduce((s, p) => s + p.issues.filter((i) => i.cat === cat).length, 0);
    const clean = P.filter((p) => !p.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("qbr-stats").innerHTML = st("Posts with no problem", clean, clean === P.length ? "good" : "warn", "of " + P.length) + CATS.map(([c, l]) => st(l, n(P, c), n(P, c) ? "bad" : "good", "across 4 networks")).join("");
    const keys = (posts) => new Set(posts.flatMap((p) => p.issues.map((i) => [p.ed, p.net, p.ui, i.why].join("|"))));
    const was = keys(A), cur = keys(P);
    $("qbr-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${[...was].filter((k) => !cur.has(k)).length} problems fixed, ${[...cur].filter((k) => !was.has(k)).length} new problems.`;
    $("qbr-bynet").innerHTML = `<table style="min-width:520px"><thead><tr><th>Network</th><th>Posts</th>${CATS.map(([, l]) => `<th>${l}</th>`).join("")}<th>Clean posts</th></tr></thead><tbody>${NETS.map((net) => {
      const Q = P.filter((p) => p.net === net);
      return `<tr><td>${net}</td><td>${Q.length}</td>${CATS.map(([c]) => { const x = n(Q, c); return `<td>${x ? `<span class="pill bad">${x}</span>` : "0"}</td>`; }).join("")}<td>${Q.filter((p) => !p.issues.length).length}</td></tr>`;
    }).join("")}</tbody></table>`;
    $("qbr-list").innerHTML = R.map((r) => { const bad = r.posts.filter((p) => p.issues.length).length; return `<button class="case ${bad ? "fail" : "pass"}" data-e="${r.ed.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.ed.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.ed.id} ${esc(r.ed.title)}</b><div class="meta">${esc(WRITERS[r.ed.writer].name)}; ${esc(r.ed.tags.join(", "))}</div><span class="pill ${bad ? "bad" : "good"}">${bad ? bad + " of " + r.posts.length + " posts flagged" : "all " + r.posts.length + " posts clean"}</span></button>`; }).join("");
    const r = R.find((x) => x.ed.id === sel), W = WRITERS[r.ed.writer];
    const unitText = (u) => u.type === "fact" ? fill(u.text, false) : u.type === "quote" ? `"${u.text}" (${u.who})` : u.type === "sponsor" ? `Sponsor block: ${u.brand}. ${u.pitch}` : `Irony: ${fill(u.said, false)}`;
    $("qbr-detail").innerHTML = `<div class="label">${esc(r.ed.title)} by ${esc(W.name)}</div>
      <p class="small"><b>Edition units</b></p><pre class="mono small" style="white-space:pre-wrap">${esc(r.ed.units.map(unitText).join("\n"))}</pre>
      <p class="small"><b>Marked by hand.</b> Facts that must hold: numbers ${esc([...new Set(r.ed.units.flatMap((u) => ((u.text || u.said || "").match(/\{([\d.]+)\}/g) || []).map((m) => m.slice(1, -1))))].join(", ") || "none")}${r.ed.forbid.length ? "; must never be stated: " + esc(r.ed.forbid.map((f) => `"${f}"`).join(", ")) : ""}. Phrases that break the voice: ${esc(W.banned.map((b) => `"${b}"`).join(", "))}${W.habits.noHashtags ? "; no hashtags" : ""}${W.habits.lowercase ? "; lowercase on " + W.habits.lowercase.join(" and ") : ""}.</p>
      <p class="small"><b>Past posts (voice samples)</b></p><pre class="mono small" style="white-space:pre-wrap">${esc(W.past.join("\n"))}</pre>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:520px"><thead><tr><th>Network</th><th>Post</th><th>Problems</th></tr></thead><tbody>${r.posts.map((p) => `<tr><td>${p.net}</td><td class="small">${esc(p.text)}</td><td class="small">${p.issues.length ? p.issues.map((i) => `<span class="pill bad">${esc(i.why)}</span>`).join(" ") : '<span class="pill good">ok</span>'}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("qbr-custom").innerHTML = `<div class="label">Build your own release: tick the networks where each mistake happens</div><div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:520px"><thead><tr><th>Mistake</th>${NETS.map((n) => `<th>${n}</th>`).join("")}</tr></thead><tbody>${FLAGS.map(([k, l]) => `<tr><td class="small">${esc(l)}</td>${NETS.map((n) => `<td><input type="checkbox" data-k="${k}" data-n="${n}"></td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    $("qbr-custom").onchange = (e) => { const k = e.target.getAttribute("data-k"), n = e.target.getAttribute("data-n"); if (!k) return; custom[k] = custom[k].filter((x) => x !== n); if (e.target.checked) custom[k].push(n); render(); };
    $("qbr-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("qbr-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-e]"); if (b) { sel = b.getAttribute("data-e"); render(); } };
    render();
  });
})();
