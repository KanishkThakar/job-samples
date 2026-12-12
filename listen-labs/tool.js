/* Interview theme test set (demo). Eight short synthetic interview transcripts about cancelling a grocery delivery
   subscription, coded by a human at the level of each answer (supports a theme, or argues against it), five
   themes including two minority views held by one participant each, and a checker that verifies every quote a
   release cites against the transcripts and the coding: misattributed, interviewer's words, out of context, not
   said at all; plus unsupported themes and missed minority views. Participants and quotes are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const THEMES = {
    T1: { name: "Delivery windows do not fit people's days", kw: ["deliver", "window", "slot"] },
    T2: { name: "Price and fee rises felt hidden", kw: ["price", "fee", "cost"] },
    T3: { name: "Substitutions broke trust", kw: ["substitut", "swap", "replace"] },
    T4: { name: "App text too small to read", kw: ["text", "read", "small", "access"] },
    T5: { name: "Would rather choose fresh produce in person", kw: ["fresh", "produce", "in person", "market"] },
  };
  // turns: [speaker, text, codes]; "T1" supports theme T1, "-T1" argues against it
  const I = (t) => ["I", t, []];
  const PEOPLE = [
    { id: "P1", seg: "Family, weekly", turns: [I("What made you cancel?"), ["P", "The delivery windows were the problem. Four-hour slots don't work when you pick kids up at three.", ["T1"]], I("Anything else?"), ["P", "Twice they swapped the oat milk for something my son is allergic to, and I stopped trusting the order.", ["T3"]], ["P", "Prices were fine for us, honestly.", ["-T2"]]] },
    { id: "P2", seg: "Couple, weekly", turns: [I("What made you cancel?"), ["P", "The basket total kept creeping up and nobody told us the service fee had gone up.", ["T2"]], I("How was delivery?"), ["P", "Delivery was usually on time.", ["-T1"]]] },
    { id: "P3", seg: "Rural, fortnightly", turns: [I("What made you cancel?"), ["P", "Out here the only slot left is often late evening, which is useless.", ["T1"]], I("Did substitutions matter?"), ["P", "Swaps never bothered me, I'd take whatever they had.", ["-T3"]], ["P", "For fruit and veg I'd rather pick it myself at the market; you can't judge a peach from a photo.", ["T5"]]] },
    { id: "P4", seg: "Single, occasional", turns: [I("What made you cancel?"), ["P", "I only noticed the price rise when I compared two receipts side by side.", ["T2"]], I("And the app?"), ["P", "The app itself is fine.", []]] },
    { id: "P5", seg: "Family, weekly", turns: [I("What made you cancel?"), ["P", "They substituted half my order one week without asking.", ["T3"]], ["P", "And the window moved from morning to afternoon the day before.", ["T1"]]] },
    { id: "P6", seg: "Student, occasional", turns: [I("What made you cancel?"), ["P", "Being home for a three-hour window is impossible with lectures.", ["T1"]], I("Was price a factor?"), ["P", "Cost was a bit high but I knew that going in.", []]] },
    { id: "P7", seg: "Couple, occasional", turns: [I("Would a loyalty programme change anything?"), ["P", "Not really. What annoyed me was the delivery fee appearing only at checkout.", ["T2"]]] },
    { id: "P8", seg: "Aged 65+, weekly", turns: [I("What made you cancel?"), ["P", "The writing on the app is so small I need my glasses and still miss the substitutions screen.", ["T4"]], ["P", "My daughter set it up; on my own I struggled to read the buttons.", ["T4"]]] },
  ];
  const holders = (t) => PEOPLE.filter((p) => p.turns.some((x) => x[2].includes(t))).map((p) => p.id);
  const MINORITY = Object.keys(THEMES).filter((t) => holders(t).length === 1);
  const Q = (pid, text) => ({ pid, text });
  const RELEASES = {
    "Theme release 1 (synthetic)": [
      { theme: "Delivery slots too narrow", quotes: [Q("P1", "Four-hour slots don't work when you pick kids up at three"), Q("P2", "Being home for a three-hour window is impossible with lectures"), Q("P3", "the only slot left is often late evening")] },
      { theme: "Hidden price increases", quotes: [Q("P2", "nobody told us the service fee had gone up"), Q("P4", "I only noticed the price rise when I compared two receipts")] },
      { theme: "Substitutions damage trust", quotes: [Q("P5", "They substituted half my order one week without asking"), Q("P3", "Swaps never bothered me")] },
      { theme: "Shoppers want a loyalty programme", quotes: [Q("P7", "Would a loyalty programme change anything?")] },
    ],
    "Theme release 2 (synthetic)": [
      { theme: "Delivery windows do not fit daily routines", quotes: [Q("P1", "Four-hour slots don't work when you pick kids up at three"), Q("P6", "Being home for a three-hour window is impossible with lectures"), Q("P5", "the window moved from morning to afternoon the day before")] },
      { theme: "Fees and price rises were not made clear", quotes: [Q("P2", "nobody told us the service fee had gone up"), Q("P7", "the delivery fee appearing only at checkout")] },
      { theme: "Substitutions made without asking", quotes: [Q("P5", "They replaced half my order without asking me"), Q("P1", "they swapped the milk for one my son is allergic to")] },
      { theme: "Small text makes the app hard to use for older shoppers", quotes: [Q("P8", "The writing on the app is so small I need my glasses")] },
    ],
  };
  const norm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
  function matchTheme(name) {
    const n = norm(name); let best = null, hits = 0;
    for (const [id, t] of Object.entries(THEMES)) { const h = t.kw.filter((k) => n.includes(k)).length; if (h > hits) { best = id; hits = h; } }
    return best;
  }
  // where is this quote really from, and what does that turn support?
  function locate(text) {
    const q = norm(text); if (!q) return null;
    for (const p of PEOPLE) for (const t of p.turns) if (norm(t[1]).includes(q)) return { pid: p.id, speaker: t[0], codes: t[2] };
    return null;
  }
  function checkQuote(q, theme) {
    const at = locate(q.text);
    if (!at) return { s: "not said", why: "not found in any transcript (paraphrased or invented)" };
    if (at.speaker === "I") return { s: "interviewer", why: `the interviewer's question to ${at.pid}, not an answer` };
    if (at.pid !== q.pid) return { s: "misattributed", why: `said by ${at.pid}, not ${q.pid}` };
    if (theme && at.codes.includes("-" + theme)) return { s: "out of context", why: `${at.pid} says the opposite of this theme here` };
    if (theme && !at.codes.includes(theme)) return { s: "off theme", why: "real quote, but the coders did not tie this answer to the theme" };
    if (!theme) return { s: "off theme", why: "real quote, but the theme matches no coded theme" };
    return { s: "ok", why: "" };
  }
  function score(rel) {
    const rows = rel.map((t) => { const g = matchTheme(t.theme); const qs = (t.quotes || []).map((q) => ({ q, ...checkQuote(q, g) })); const sup = qs.filter((x) => x.s === "ok").map((x) => x.q.pid);
      return { t, g, qs, supported: !!g && sup.length > 0, sup }; });
    const found = Object.keys(THEMES).filter((id) => rows.some((r) => r.g === id && r.supported));
    const all = rows.flatMap((r) => r.qs); const c = (s) => all.filter((x) => x.s === s).length;
    return { rows, found, unsupported: rows.filter((r) => !r.supported), quotes: all.length, ok: c("ok"), mis: c("misattributed"), intv: c("interviewer"), ctx: c("out of context"), notsaid: c("not said"), off: c("off theme"),
      minFound: MINORITY.filter((m) => found.includes(m)), minMissed: MINORITY.filter((m) => !found.includes(m)) };
  }
  const PILL = { ok: "good", misattributed: "bad", interviewer: "bad", "out of context": "bad", "not said": "bad", "off theme": "warn" };
  window.addEventListener("DOMContentLoaded", () => {
    const ids = Object.keys(THEMES);
    document.getElementById("ll-matrix").innerHTML = `<div class="tablewrap"><table><tr><th>Participant</th>${ids.map((t) => `<th title="${esc(THEMES[t].name)}">${t}${MINORITY.includes(t) ? ' <span class="pill warn">minority</span>' : ""}</th>`).join("")}</tr>${PEOPLE.map((p) => `<tr><td><b>${p.id}</b> <span class="note">${esc(p.seg)}</span></td>${ids.map((t) => { const s = p.turns.some((x) => x[2].includes(t)), a = p.turns.some((x) => x[2].includes("-" + t)); return `<td>${s ? '<span class="pill good">supports</span>' : a ? '<span class="pill bad">against</span>' : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <div class="small" style="margin-top:8px">${ids.map((t) => `<b>${t}</b> ${esc(THEMES[t].name)} (${holders(t).join(", ")})`).join(" · ")}</div>`;
    document.getElementById("ll-transcripts").innerHTML = PEOPLE.map((p) => `<div class="case"><div class="meta">${p.id} · ${esc(p.seg)}</div>${p.turns.map((t) => `<div class="small"><b>${t[0] === "I" ? "Interviewer" : p.id}:</b> ${esc(t[1])} ${t[2].map((c) => `<span class="pill ${c[0] === "-" ? "bad" : "info"}">${c[0] === "-" ? "against " + c.slice(1) : c}</span>`).join(" ")}</div>`).join("")}</div>`).join("");
    const tabs = document.getElementById("ll-tabs"), ta = document.getElementById("ll-ta"), out = document.getElementById("ll-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of {theme, quotes:[{pid, text}]}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel); const bad = s.mis + s.intv + s.ctx + s.notsaid;
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Coded themes found with real support</div><div class="stat">${s.found.length}/${ids.length}</div><div class="note">Minority views found: ${s.minFound.length}/${MINORITY.length}${s.minMissed.length ? ` · missed ${s.minMissed.map((m) => `${m} (${holders(m)[0]}, ${esc(PEOPLE.find((p) => p.id === holders(m)[0]).seg)})`).join(", ")}` : ""}</div></div>
        <div class="card"><div class="label">Unsupported themes</div><div class="stat" style="color:${s.unsupported.length ? "var(--bad)" : "var(--good)"}">${s.unsupported.length}</div><div class="note">No coded theme behind it, or no quote that holds up.</div></div>
        <div class="card"><div class="label">Quotes that fail</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${bad}/${s.quotes}</div><div class="note">${s.mis} misattributed · ${s.intv} interviewer's words · ${s.ctx} out of context · ${s.notsaid} not said${s.off ? ` · ${s.off} off theme` : ""}</div></div></div>
        ${s.rows.map((r) => `<div class="case ${r.supported ? "pass" : "fail"}"><div class="meta">${r.g ? `matches ${r.g}: ${esc(THEMES[r.g].name)}` : "matches no coded theme"} ${r.supported ? '<span class="pill good">supported</span>' : '<span class="pill bad">unsupported</span>'}</div><b>${esc(r.t.theme)}</b>
          ${r.qs.map((x) => `<div class="small"><span class="pill ${PILL[x.s]}">${x.s}</span> ${esc(x.q.pid)}: “${esc(x.q.text)}” ${x.why ? `<span class="note">${esc(x.why)}</span>` : ""}</div>`).join("")}</div>`).join("")}`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); document.getElementById("ll-go").onclick = run;
  });
})();
