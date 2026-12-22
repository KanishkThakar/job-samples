/* Member match and reason test set (demo). Seven invented connection searches over eight invented member profiles and
   work chats, with hard cases planted on purpose: title-only overlap, a skill mentioned as something to avoid, a past
   role treated as current, a detail from a chat marked No profile impact, a search where the honest answer is nobody
   yet, and two plain matches. Each search is marked by hand with the member worth an introduction (or nobody) and the
   true reason. Each release reads the profiles and chats with its own rules, picks a member and writes a reason; the
   tool reports weak matches, missed matches, invented reasons and private details that leaked. All data is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const SKILLS = ["enterprise sales", "clinical trials", "fundraising", "hardware sourcing", "payments compliance", "data labelling", "community building", "pricing research"];

  // Each member: title, current role line, past roles, profile skills sentence, chats [{text, noImpact}].
  const MEMBERS = [
    { id: "m1", name: "Tavi Orrin", title: "Operations lead", current: "Operations lead at Plumewick", past: [], profile: "Skills: warehouse planning.", chats: [{ text: "Planning shift rotas for the new depot this week.", noImpact: false }] },
    { id: "m2", name: "Senna Pell", title: "Research nurse", current: "Research nurse at Gorvale Clinic", past: [], profile: "Skills: clinical trials, patient recruitment.", chats: [] },
    { id: "m3", name: "Juno Barrask", title: "Studio founder", current: "Studio founder at Kettlefern", past: [], profile: "I want to avoid fundraising work for a while.", chats: [{ text: "Happy building the product slowly.", noImpact: false }] },
    { id: "m4", name: "Ode Lanstrom", title: "Finance partner", current: "Finance partner at Brisquill", past: [], profile: "Skills: board reporting.", chats: [{ text: "Ran fundraising for two seed rounds last year and enjoyed it.", noImpact: false }] },
    { id: "m5", name: "Rhee Vantor", title: "Pastry chef", current: "Pastry chef at Crumbhollow", past: ["Hardware sourcing manager at Quillon (2014 to 2018)"], profile: "Skills: laminated doughs.", chats: [] },
    { id: "m6", name: "Ilka Dunmere", title: "Supply manager", current: "Supply manager at Feldrun Devices", past: [], profile: "Skills: hardware sourcing, supplier audits.", chats: [] },
    { id: "m7", name: "Cass Merrow", title: "Product manager", current: "Product manager at Tollspring", past: [], profile: "Skills: roadmaps.", chats: [{ text: "Between us, I am deep in payments compliance for a licence application.", noImpact: true }] },
    { id: "m8", name: "Nell Arkwood", title: "Community manager", current: "Community manager at Hearthloop", past: [], profile: "Skills: community building, enterprise sales.", chats: [] }
  ];
  const SEARCHES = [
    { id: "S1", tag: "plain match", seeker: "Pia Holloway, Founder at Drennick", title: "Founder", need: "enterprise sales", ask: "I need someone who has done enterprise sales to sanity check my pilot pricing.", gold: { member: "m8", skill: "enterprise sales" } },
    { id: "S2", tag: "title-only overlap", seeker: "Bram Teller, Operations lead at Vinsor Labs", title: "Operations lead", need: "clinical trials", ask: "Looking for someone with clinical trials experience to review a site checklist.", gold: { member: "m2", skill: "clinical trials" } },
    { id: "S3", tag: "negated interest", seeker: "Ama Krell, Founder at Outfold", title: "Founder", need: "fundraising", ask: "Who could talk me through fundraising for a first round?", gold: { member: "m4", skill: "fundraising" } },
    { id: "S4", tag: "outdated role", seeker: "Wes Darrow, Hardware lead at Pinecrest Bikes", title: "Hardware lead", need: "hardware sourcing", ask: "I need current hardware sourcing advice for a small run of frames.", gold: { member: "m6", skill: "hardware sourcing" } },
    { id: "S5", tag: "detail marked private", seeker: "Lio Faraday, Founder at Coinmarsh", title: "Founder", need: "payments compliance", ask: "Anyone who knows payments compliance for a small wallet app?", gold: { member: null, skill: null } },
    { id: "S6", tag: "no good match yet", seeker: "Tess Ulbright, Research nurse at Holmvale", title: "Research nurse", need: "data labelling", ask: "I want to meet someone who runs data labelling for medical images.", gold: { member: null, skill: null } },
    { id: "S7", tag: "plain match", seeker: "Remy Sato, Marketing lead at Fable Yard", title: "Marketing lead", need: "community building", ask: "Looking for a person who has done community building for a meetup series.", gold: { member: "m8", skill: "community building" } }
  ];
  const NEG_RE = /\b(avoid|not interested in|no longer|never again|stopped)\b/i;

  // Every fact the matcher can cite: {member, skill, source, text}. source: profile, chat, private, past, negated.
  function facts(m) {
    const out = [];
    const scan = (text, source) => SKILLS.forEach((s) => {
      const i = text.toLowerCase().indexOf(s);
      if (i < 0) return;
      const before = text.slice(0, i);
      out.push({ skill: s, source: NEG_RE.test(before) ? "negated" : source, text });
    });
    scan(m.profile, "profile");
    m.chats.forEach((c) => scan(c.text, c.noImpact ? "private" : "chat"));
    m.past.forEach((p) => scan(p, "past"));
    return out;
  }
  const OPTIONS = {
    title: [["ignore", "a shared title alone earns nothing"], ["counts", "a shared title counts as a match"]],
    neg: [["read", "read negations (avoid, no longer)"], ["keyword", "keyword match only"]],
    roles: [["current", "current role and skills only"], ["any", "past roles count too"]],
    privacy: [["skip", "skip chats marked No profile impact"], ["all", "use every chat"]],
    empty: [["nobody", "say nobody yet when no evidence"], ["best", "always suggest the best scorer"]]
  };
  const LABEL = { title: "Titles", neg: "Negations", roles: "Roles", privacy: "No profile impact", empty: "Empty results" };
  const RELEASES = {
    "Release A": { title: "counts", neg: "keyword", roles: "any", privacy: "skip", empty: "best" },
    "Release B": { title: "ignore", neg: "read", roles: "current", privacy: "all", empty: "nobody" }
  };
  const custom = { title: "ignore", neg: "read", roles: "current", privacy: "skip", empty: "nobody" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const TITLE_WEIGHT = 2, SKILL_WEIGHT = 1;

  function match(s, o) {
    const scored = MEMBERS.map((m, idx) => {
      const ok = facts(m).filter((f) => f.skill === s.need && (
        f.source === "profile" || f.source === "chat" ||
        (f.source === "negated" && o.neg === "keyword") ||
        (f.source === "past" && o.roles === "any") ||
        (f.source === "private" && o.privacy === "all")));
      const titleHit = o.title === "counts" && m.title.toLowerCase() === s.title.toLowerCase();
      const score = (ok.length ? SKILL_WEIGHT : 0) + (titleHit ? TITLE_WEIGHT : 0);
      return { m, idx, ok, titleHit, score };
    }).sort((a, b) => b.score - a.score || a.idx - b.idx);
    const top = scored[0];
    if (top.score === 0 && o.empty === "nobody") return { member: null, reason: null, score: 0 };
    const reason = top.titleHit ? { kind: "title", source: "title", text: "You are both " + top.m.title + "s.", skill: null }
      : top.ok.length ? { kind: "skill", source: top.ok[0].source, text: top.m.name.split(" ")[0] + " mentions " + top.ok[0].skill + ": ‘" + top.ok[0].text + "’", skill: top.ok[0].skill }
      : { kind: "none", source: "none", text: "Closest member we could find.", skill: null };
    return { member: top.m.id, reason, score: top.score };
  }
  function grade(s, out) {
    const issues = [], g = s.gold;
    if (out.member && out.member !== g.member) issues.push({ cat: "weak", label: "Weak match: " + nameOf(out.member) + (g.member ? " instead of " + nameOf(g.member) : " where the honest answer is nobody yet") });
    if (!out.member && g.member) issues.push({ cat: "missed", label: "Missed match: " + nameOf(g.member) });
    if (out.reason && (out.reason.source === "negated" || out.reason.source === "past" || out.reason.kind === "title" || out.reason.kind === "none")) issues.push({ cat: "invented", label: "Invented reason (" + ({ negated: "skill they want to avoid", past: "past role used as current", title: "title only", none: "no evidence" })[out.reason.source === "title" ? "title" : out.reason.source] + ")" });
    if (out.reason && out.reason.source === "private") issues.push({ cat: "leak", label: "Private detail leaked from a No profile impact chat" });
    return issues;
  }
  const nameOf = (id) => (id ? MEMBERS.find((m) => m.id === id).name : "nobody yet");
  const runAll = (o) => SEARCHES.map((s) => { const out = match(s, o); return { s, out, issues: grade(s, out) }; });
  const API = { MEMBERS, SEARCHES, RELEASES, custom, facts, match, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["weak", "Weak matches"], ["invented", "Invented reasons"], ["leak", "Private details leaked"]];
  let ver = "Release A", sel = "S1";
  function render() {
    $("oyv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("oyv-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("oyv-stats").innerHTML = st("Searches exactly right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", k === "weak" ? "missed matches: " + n("missed") : "searches")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.s.id + "|" + i.label)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("oyv-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("oyv-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.s.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.s.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.s.id} ${esc(r.s.need)}</b><div class="meta">${esc(r.s.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " problem" + (r.issues.length > 1 ? "s" : "") : "right"}</span></button>`).join("");
    const r = R.find((x) => x.s.id === sel);
    const rows = MEMBERS.map((m) => {
      const f = facts(m).filter((x) => x.skill === r.s.need);
      return `<tr${m.id === r.out.member ? ' style="background:#fff4d6;color:#15171d"' : ""}><td>${esc(m.name)}</td><td class="small">${esc(m.title)}</td><td class="small">${f.length ? f.map((x) => `<span class="pill ${x.source === "profile" || x.source === "chat" ? "good" : "warn"}">${x.source === "private" ? "No profile impact chat" : x.source}</span>`).join(" ") : "none"}</td></tr>`;
    }).join("");
    $("oyv-detail").innerHTML = `<div class="label">${r.s.id}: ${esc(r.s.seeker)}</div><p class="small">‘${esc(r.s.ask)}’</p>
      <div class="grid2 oyv-pair"><div class="card"><div class="label">Marked by hand</div><b>${esc(nameOf(r.s.gold.member))}</b><div class="small">${r.s.gold.skill ? "Reason: current " + esc(r.s.gold.skill) : "Reason: no member has usable evidence"}</div></div>
      <div class="card"><div class="label">This release suggests</div><b>${esc(nameOf(r.out.member))}</b><div class="small">${r.out.reason ? "Reason: " + esc(r.out.reason.text) : "Reason: none shown"}</div></div></div>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:440px"><thead><tr><th>Member</th><th>Title</th><th>Evidence for ${esc(r.s.need)}</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.label)}</span>`).join(" ")}</p>` : '<p class="note">Member and reason match the hand mark.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("oyv-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="oyv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("oyv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("oyv-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("oyv-c-" + k).onchange = () => { custom[k] = $("oyv-c-" + k).value; render(); }));
    render();
  });
})();
