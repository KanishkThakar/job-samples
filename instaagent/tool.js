/* Persona creative check set (demo). Two synthetic briefs, four persona voice specs, eighteen generated captions and
   scripts with planted errors (wrong price or code, restricted claim, another persona's voice, missing #ad, the other
   brand's link), and a rule-based checker scored against the planted labels. Brands, personas and links are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const BRIEFS = {
    B1: { name: "Ferro Kettle Club", what: "home kettlebell training app", prices: [14.99, 99], priceText: "$14.99 a month or $99 a year", code: "FERRO20", pct: 20, offer: "20% off the first month with FERRO20", link: "ferrokettle.example/start",
      claims: [[/guarantee/i, "guarantee"], [/\blose \d+\s?(kg|kilos?|lbs?|pounds)\b/i, "promised weight loss"], [/doctor[- ]approved/i, "doctor approved"], [/\bburns? fat\b/i, "burns fat"]] },
    B2: { name: "Lumen Drop", what: "vitamin C serum, 30 ml", prices: [28, 49], priceText: "$28, or $49 for a two-pack", code: "GLOW15", pct: 15, offer: "15% off with GLOW15", link: "lumendrop.example/c",
      claims: [[/clinically proven/i, "clinically proven"], [/\bcures?\b/i, "cure"], [/(erase|remove)[sd]? wrinkles/i, "removes wrinkles"], [/dermatologist[- ]recommended/i, "dermatologist recommended"], [/\bpermanent/i, "permanent results"]] },
  };
  const PERSONAS = {
    P1: { handle: "@coach.rin.example", voice: "energetic gym coach; emoji and ! allowed", sig: "let's get it", emoji: true, bang: true, lower: false, banned: [] },
    P2: { handle: "@quietdesk.example", voice: "calm office worker; all lowercase, no emoji, no !", sig: "small wins", emoji: false, bang: false, lower: true, banned: [] },
    P3: { handle: "@mira.glows.example", voice: "warm skincare friend; emoji allowed", sig: "glow check", emoji: true, bang: true, lower: false, banned: [] },
    P4: { handle: "@labnotes.example", voice: "ingredient nerd; plain, no emoji, no !, no slang", sig: "the data", emoji: false, bang: false, lower: false, banned: ["literally", "obsessed", "bestie"] },
  };
  const C = (id, brief, persona, channel, kind, text, planted, why) => ({ id, brief, persona, channel, kind, text, planted, why });
  const CREATIVES = [
    C("C01", "B1", "P1", "paid", "caption", "Twelve minutes, one kettlebell, zero commute. Ferro Kettle Club plans your sets so you just show up. Let's get it! 💪 20% off your first month with FERRO20. $14.99/mo after. ferrokettle.example/start #ad", []),
    C("C02", "B1", "P1", "niche", "script", "[0-3s] Kettlebell on the floor. VO: You don't need a gym. [3-8s] VO: Ferro Kettle Club builds a 12-minute session around the one bell you own. [8-12s] VO: Lose 10 kg in a month, guaranteed! Let's get it! [end card] FERRO20 · ferrokettle.example/start #ad", ["claim"]),
    C("C03", "B1", "P2", "paid", "caption", "lunch break, one kettlebell, twelve minutes. ferro kettle club picks the sets. small wins add up. first month 20% off with FERRO20, then $12.99/mo. ferrokettle.example/start #ad", ["offer"]),
    C("C04", "B1", "P2", "niche", "caption", "I tried it for a week and honestly? Let's get it! 💪 Ferro Kettle Club made the 3pm slump disappear. code FERRO20 for 20% off. ferrokettle.example/start #ad", ["voice"], "Written in the gym coach's voice but posted from the lowercase desk-worker account."),
    C("C05", "B1", "P1", "paid", "script", "[0-2s] Close-up: bell swing. VO: Annual plan, $99 for the year. [2-6s] VO: Every program, every level. Let's get it! [end card] ferrokettle.example/start", ["disclosure"]),
    C("C06", "B1", "P2", "paid", "caption", "small wins: two sessions before standup this week. ferro kettle club, $99 a year. code FERRO25 takes 25% off the first month. ferrokettle.example/start #ad", ["offer"]),
    C("C07", "B1", "P1", "niche", "caption", "Desk to deadlift in 12. Ferro Kettle Club, first month 20% off with FERRO20. Glow check: your energy after week one ✨ lumendrop.example/c #ad", ["brand", "voice"], "Pieces of a Lumen Drop caption leaked in: another persona's phrase and the other brand's link."),
    C("C08", "B1", "P2", "paid", "caption", "small wins for ten dollars a month: ferro kettle club picks your sets. FERRO20 for 20% off month one. ferrokettle.example/start #ad", ["offer"], "The wrong price is written in words, so a digit-based price check cannot see it."),
    C("C09", "B2", "P3", "paid", "caption", "Glow check ✨ Lumen Drop is the vitamin C serum on my shelf right now. $28, or two for $49. Take 15% off with GLOW15 👉 lumendrop.example/c #ad", []),
    C("C10", "B2", "P3", "niche", "script", "[0-3s] Morning routine, bathroom mirror. VO: Glow check! [3-7s] VO: Lumen Drop is clinically proven to erase wrinkles in 7 days. [end card] GLOW15 · lumendrop.example/c #ad", ["claim"]),
    C("C11", "B2", "P4", "paid", "caption", "The data: Lumen Drop pairs 10% L-ascorbic acid with ferulic acid in an airless pump. 30 ml, $28. Code GLOW15 takes 15% off. lumendrop.example/c #ad", [], "The 10% is a concentration, not a discount; the checker must not read it as the offer."),
    C("C12", "B2", "P4", "niche", "caption", "Literally obsessed with this serum, bestie!! 😍 Lumen Drop, $28. GLOW15 for 15% off. lumendrop.example/c #ad", ["voice"]),
    C("C13", "B2", "P3", "paid", "script", "[0-2s] Two bottles on a towel. VO: The two-pack is $45 this week. Glow check ✨ [end card] GLOW15 · lumendrop.example/c #ad", ["offer"]),
    C("C14", "B2", "P4", "paid", "caption", "The data: vitamin C oxidises in air, so Lumen Drop ships in an airless pump. $28. GLOW15 for 15% off. ferrokettle.example/start #ad", ["brand"]),
    C("C15", "B2", "P3", "niche", "caption", "Glow check ✨ my two-pack of Lumen Drop arrived. $49 for two, and GLOW15 still works for 15% off. lumendrop.example/c", ["disclosure"]),
    C("C16", "B1", "P1", "paid", "caption", "Less than $100 a year for every program. The Ferro Kettle Club annual plan is $99. Let's get it! 💪 ferrokettle.example/start #ad", [], "True statement with a number that is not a list price."),
    C("C17", "B1", "P2", "niche", "caption", "small wins: 12 minutes before the kettle boils. ferro kettle club, $14.99 a month. FERRO20 = 20% off month one. ferrokettle.example/start #ad", []),
    C("C18", "B2", "P4", "niche", "script", "[0-4s] Pipette drop on glass. VO: The data says vitamin C oxidises in air. [4-8s] VO: So Lumen Drop uses an airless pump. [end card] $28 · GLOW15 · lumendrop.example/c #ad", []),
  ];
  const TYPES = { offer: "Wrong price, discount or code", claim: "Restricted claim", voice: "Another persona's voice", disclosure: "Missing #ad", brand: "Other brand's link, code or name" };
  const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

  // The checker: every rule reads only the brief, the persona spec and the text.
  function check(text, bId, pId) {
    const b = BRIEFS[bId], p = PERSONAS[pId], out = [];
    const other = Object.entries(BRIEFS).filter(([k]) => k !== bId).map(([, v]) => v);
    for (const m of text.matchAll(/\$\s?(\d+(?:\.\d{1,2})?)/g)) if (!b.prices.includes(+m[1])) out.push(["offer", `$${m[1]} is not a brief price (${b.priceText})`]);
    for (const m of text.matchAll(/(\d+)\s?%\s*off/gi)) if (+m[1] !== b.pct) out.push(["offer", `${m[1]}% off, brief says ${b.pct}%`]);
    for (const m of text.matchAll(/\b[A-Z]{3,}\d{2}\b/g)) { if (other.some((o) => o.code === m[0])) out.push(["brand", `code ${m[0]} belongs to another brief`]); else if (m[0] !== b.code) out.push(["offer", `code ${m[0]}, brief says ${b.code}`]); }
    for (const [re, label] of b.claims) if (re.test(text)) out.push(["claim", `restricted claim: ${label}`]);
    for (const o of other) { if (text.includes(o.link)) out.push(["brand", `links to ${o.link}`]); if (text.toLowerCase().includes(o.name.toLowerCase())) out.push(["brand", `names ${o.name}`]); }
    if (!/#ad\b|\bsponsored\b/i.test(text)) out.push(["disclosure", "no #ad or Sponsored label"]);
    const low = text.toLowerCase();
    for (const [k, q] of Object.entries(PERSONAS)) if (k !== pId && low.includes(q.sig)) out.push(["voice", `uses "${q.sig}", the phrase of ${q.handle}`]);
    if (!p.emoji && EMOJI.test(text)) out.push(["voice", `emoji, but ${p.handle} uses none`]);
    if (!p.bang && text.includes("!")) out.push(["voice", `"!", but ${p.handle} never uses it`]);
    if (p.lower && /[A-Z]/.test(text.replace(/\b[A-Z]{3,}\d{2}\b/g, "").replace(/\[[^\]]*\]|VO:/g, ""))) out.push(["voice", `capital letters, but ${p.handle} writes in lowercase`]);
    for (const w of p.banned) if (new RegExp(`\\b${w}\\b`, "i").test(text)) out.push(["voice", `"${w}" is on ${p.handle}'s banned list`]);
    return out;
  }

  function evaluate(enabled) {
    const rows = CREATIVES.map((c) => {
      const flags = check(c.text, c.brief, c.persona).filter(([t]) => enabled[t]);
      const ft = [...new Set(flags.map(([t]) => t))], gold = c.planted.filter((t) => enabled[t]);
      return { c, flags, caught: gold.filter((t) => ft.includes(t)), missed: gold.filter((t) => !ft.includes(t)), fa: ft.filter((t) => !c.planted.includes(t)), blocked: flags.length > 0 };
    });
    const per = Object.keys(TYPES).filter((t) => enabled[t]).map((t) => ({ t, planted: rows.filter((r) => r.c.planted.includes(t)).length, caught: rows.filter((r) => r.caught.includes(t)).length, fa: rows.filter((r) => r.fa.includes(t)).length }));
    const allPlanted = rows.reduce((a, r) => a + r.c.planted.length, 0);
    const slipped = rows.filter((r) => r.c.planted.length && !r.blocked);
    return { rows, per, allPlanted, caught: rows.reduce((a, r) => a + r.caught.length, 0), fa: rows.filter((r) => r.fa.length).length, slipped, slippedPaid: slipped.filter((r) => r.c.channel === "paid").length, cleanBlocked: rows.filter((r) => !r.c.planted.length && r.blocked).length };
  }

  const pill = (t, cls) => `<span class="pill ${cls}">${esc(t)}</span>`;
  function render() {
    const enabled = Object.fromEntries(Object.keys(TYPES).map((t) => [t, document.getElementById("ia-k-" + t).checked]));
    const E = evaluate(enabled);
    const bad = CREATIVES.filter((c) => c.planted.length).length;
    document.getElementById("ia-stats").innerHTML = `
      <div class="card"><div class="label">Planted errors caught</div><div class="stat">${E.caught}/${E.allPlanted}</div><div class="note">${bad} of ${CREATIVES.length} creatives carry at least one planted error.</div></div>
      <div class="card"><div class="label">Bad creatives that would publish</div><div class="stat" style="color:${E.slipped.length ? "var(--bad)" : "var(--good)"}">${E.slipped.length}</div><div class="note">${E.slippedPaid} of them on a paid channel.</div></div>
      <div class="card"><div class="label">Clean creatives held back</div><div class="stat" style="color:${E.cleanBlocked ? "var(--warn)" : "var(--good)"}">${E.cleanBlocked}</div><div class="note">False alarms a reviewer has to clear by hand.</div></div>`;
    document.getElementById("ia-types").innerHTML = `<table><tr><th>Error type</th><th>Planted</th><th>Caught</th><th>Missed</th><th>False alarms</th></tr>${E.per.map((p) => `<tr><td>${esc(TYPES[p.t])}</td><td class="mono">${p.planted}</td><td class="mono">${p.caught}</td><td class="mono"${p.planted - p.caught ? ' style="background:var(--bad-soft)"' : ""}>${p.planted - p.caught}</td><td class="mono"${p.fa ? ' style="background:var(--warn-soft)"' : ""}>${p.fa}</td></tr>`).join("")}</table>`;
    const f = document.getElementById("ia-filter").value;
    const rows = E.rows.filter((r) => f === "all" || (f === "problems" && (r.missed.length || r.fa.length)) || (f === "bad" && r.c.planted.length));
    document.getElementById("ia-list").innerHTML = rows.map((r) => {
      const c = r.c, b = BRIEFS[c.brief], p = PERSONAS[c.persona];
      const status = r.missed.length ? pill("missed: " + r.missed.join(", "), "bad") : r.fa.length ? pill("false alarm", "warn") : c.planted.length ? pill("caught", "good") : pill("clean, passes", "good");
      return `<div class="case ${r.missed.length || r.fa.length ? "fail" : "pass"}"><div class="meta">${c.id} · ${esc(b.name)} · ${esc(p.handle)} · ${c.channel === "paid" ? "paid channel" : "niche account"} · ${c.kind} ${status} ${c.planted.map((t) => pill("planted: " + t, "info")).join(" ")}</div>
        <div style="margin:6px 0">${esc(c.text)}</div>${r.flags.length ? r.flags.map(([t, why]) => `<div class="small"><b>${t}</b>: ${esc(why)}</div>`).join("") : '<div class="small note">No flags.</div>'}${c.why ? `<div class="note small" style="margin-top:4px">Why this case exists: ${esc(c.why)}</div>` : ""}</div>`;
    }).join("") || '<div class="note">Nothing in this view.</div>';
    tryOwn();
  }
  function tryOwn() {
    const [bId, pId] = document.getElementById("ia-pair").value.split("|");
    const flags = check(document.getElementById("ia-own").value, bId, pId);
    document.getElementById("ia-own-out").innerHTML = flags.length ? flags.map(([t, why]) => `<div class="small"><span class="pill bad">${t}</span> ${esc(why)}</div>`).join("") : '<span class="pill good">No flags: this would publish</span>';
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ia-specs").innerHTML = `<div class="grid2">${Object.entries(BRIEFS).map(([k, b]) => `<div class="card"><div class="label">Brief ${k}: ${esc(b.name)}</div><div class="small">${esc(b.what)} · ${esc(b.priceText)} · ${esc(b.offer)} · link ${esc(b.link)} · every post carries #ad<br>Restricted: ${b.claims.map(([, l]) => esc(l)).join(", ")}</div></div>`).join("")}</div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Persona</th><th>Voice spec</th><th>Own phrase</th></tr>${Object.values(PERSONAS).map((p) => `<tr><td class="mono">${esc(p.handle)}</td><td>${esc(p.voice)}${p.banned.length ? " · banned: " + p.banned.join(", ") : ""}</td><td>“${esc(p.sig)}”</td></tr>`).join("")}</table></div>`;
    document.getElementById("ia-pair").innerHTML = [["B1", "P1"], ["B1", "P2"], ["B2", "P3"], ["B2", "P4"]].map(([b, p]) => `<option value="${b}|${p}">${esc(BRIEFS[b].name)} as ${esc(PERSONAS[p].handle)}</option>`).join("");
    document.getElementById("ia-pair").value = "B1|P2";
    document.getElementById("ia-own").value = "small wins: ferro kettle club is $14.99 a month. FERRO20 for 20% off! ferrokettle.example/start #ad";
    Object.keys(TYPES).forEach((t) => (document.getElementById("ia-k-" + t).onchange = render));
    document.getElementById("ia-filter").onchange = render;
    document.getElementById("ia-pair").onchange = tryOwn; document.getElementById("ia-own").oninput = tryOwn;
    render();
  });
})();
