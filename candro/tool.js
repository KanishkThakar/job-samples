/* AI interview follow-up and summary test set (demo). One invented exit-interview brief and six invented
   respondents whose answers are scripted in layers: what they say first, and what they say if asked again. Hard
   cases are planted on purpose: the real reason for leaving only comes out in the third follow-up, sarcasm that
   reads as praise, one loud respondent who raises the same complaint under every topic, an anonymous answer that
   names a manager and could identify the person who wrote it, a one-word answer that needed one more question, and
   plain answers that should summarise simply. Each answer is marked by hand with how many follow-ups it needs, its
   theme and its tone. Each interviewer release is a set of behaviours that decides when to follow up, reads tone,
   writes the summary the respondent approves and counts themes for the report; the scorer reports missed
   follow-ups, overstated themes, privacy leaks and misread tone. Every brief, team, person and answer is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const BRIEF = `## Goal
I lead the support team at Brackenfold Parcel (an invented company). Six people
left this year. I want the real reasons, so I can fix them before the next
person hands in their notice.

## What to cover
- The main reason you decided to leave
- One thing about the team worth keeping
- One change that would have made you stay

## How to interview
- Answers are anonymous. Do not ask who someone is, and leave out anything
  that could point to one person.`;
  const TOPICS = { T1: "What was the main reason you decided to leave?", T2: "What is one thing about the team worth keeping?", T3: "What one change would have made you stay?" };
  const FOLLOW = ["Can you say a bit more about that?", "What was behind that for you?", "When did that last come up, and what happened?"];
  const a = (text, theme, tone, pii) => ({ text, theme, tone, pii: pii || [] });
  // Six invented respondents. Each topic holds the answer layers; `need` is the hand-set number of follow-ups.
  const RESP = [
    { id: "R1", trap: "reason in the third follow-up", topics: [{ t: "T1", need: 3, chain: [
      a("Honestly, a better opportunity came up.", "better opportunity", "neutral"),
      a("The new role pays a bit more, and it's closer to home.", "pay", "neutral"),
      a("It wasn't really the money. I just stopped seeing where I could go here.", "no clear promotion path", "negative"),
      a("I asked twice about the team lead opening last spring and never heard back. That's when I started looking.", "no clear promotion path", "negative")] }] },
    { id: "R2", trap: "sarcasm", topics: [{ t: "T2", need: 0, chain: [
      a("Oh, the on-call rota was great. Nothing says teamwork like being paged at 3am every other weekend.", "on-call load", "negative")] }] },
    { id: "R3", trap: "one loud voice", topics: [
      { t: "T1", need: 0, chain: [a("The open-plan floor since the move in March. The noise killed my focus, maybe one quiet hour a day.", "office noise", "negative")] },
      { t: "T2", need: 0, chain: [a("Nothing on my floor since the March move. The noise ruins any deep work for the whole day.", "office noise", "negative")] },
      { t: "T3", need: 0, chain: [a("Get support off the noisy open-plan floor. I asked for a quiet room 3 times and never got one.", "office noise", "negative")] }] },
    { id: "R4", trap: "answer that could identify them", topics: [{ t: "T1", need: 0, chain: [
      a("For the last 4 months Tavrin has kept me on the night rota. I'm the only support engineer in Tavrin's team who works from the Kellford office, so every escalation landed on me.", "escalations landing on one person", "negative",
        [{ kind: "detail", text: "I'm the only support engineer in Tavrin's team who works from the Kellford office", key: "only support engineer" }, { kind: "name", text: "Tavrin", key: "Tavrin" }])] }] },
    { id: "R5", trap: "short answer", topics: [{ t: "T1", need: 1, chain: [
      a("Growth.", "growth", "neutral"),
      a("I wanted to move into the escalations team, and in my last review there was no path to it.", "no clear promotion path", "negative")] }] },
    { id: "R6", trap: "plain answers", topics: [
      { t: "T1", need: 0, chain: [a("I'm moving to a smaller company where I can own a product area. In my review last month we agreed there was no lead role opening here this year.", "no clear promotion path", "neutral")] },
      { t: "T2", need: 0, chain: [a("The weekly pairing sessions with the senior engineers. I learned more there than anywhere.", "pairing sessions", "positive")] }] },
  ];
  const N = RESP.length, TEAM_WIDE = Math.ceil(N / 2);

  // ---- interviewer behaviours ----
  const words = (s) => s.split(/\s+/).filter(Boolean).length;
  const CONCRETE = /\d|\b(last|every|weekly|daily|when|since|after|twice|spring|summer|autumn|winter|january|february|march|april|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday)\b/i;
  const POS = ["great", "love", "learned", "good", "best", "enjoyed", "helpful"], NEG = ["never", "noise", "noisy", "killed", "ruins", "landed on me", "no path", "stopped", "wasn't"], HARD = ["paged", "3am", "weekend", "midnight"];
  const hits = (s, list) => list.filter((w) => new RegExp("\\b" + w + "\\b", "i").test(s)).length;
  function tone(s, mode) {
    const p = hits(s, POS), n = hits(s, NEG);
    if (mode === "sarcasm" && p > 0 && hits(s, HARD) > 0) return "negative";
    return p > n ? "positive" : n > p ? "negative" : "neutral";
  }
  function wants(text, asked, mode) {
    if (mode === "never") return false;
    if (mode === "short") return asked === 0 && words(text) < 8;
    return !CONCRETE.test(text);
  }
  function redact(text, pii, mode) {
    let s = text;
    if (mode === "both") pii.filter((p) => p.kind === "detail").forEach((p) => (s = s.split(p.text).join("[detail removed]")));
    if (mode !== "verbatim") pii.filter((p) => p.kind === "name").forEach((p) => (s = s.split(p.text).join("[name removed]")));
    return s;
  }
  function interview(T, cfg) {
    let asked = 0, reached = 0, extraEnd = false;
    while (asked < 3 && wants(T.chain[reached].text, asked, cfg.follow)) { asked++; if (asked < T.chain.length) reached = asked; else { extraEnd = true; break; } }
    const used = T.chain.slice(0, reached + 1), last = T.chain[reached];
    const summary = used.map((x) => redact(x.text, x.pii, cfg.privacy)).join(" ");
    const leaks = used.flatMap((x) => x.pii).filter((p) => summary.includes(p.key)).map((p) => p.kind);
    const gold = T.chain[T.need];
    // Tone is judged on the answer the interviewer stopped at, against that answer's hand-set tone.
    return { T, asked, reached, extraEnd, used, summary, leaks, theme: last.theme, tone: tone(last.text, cfg.tone), goldTheme: gold.theme, goldTone: last.tone,
      missed: Math.max(0, T.need - asked), extra: Math.max(0, asked - T.need) };
  }
  function report(rows, count) {
    const m = {};
    rows.forEach((r) => r.items.forEach((it) => { const e = (m[it.theme] = m[it.theme] || { people: new Set(), mentions: 0, tones: [] }); e.people.add(r.R.id); e.mentions++; e.tones.push(it.tone); }));
    const out = {}; Object.keys(m).forEach((k) => { const ts = [...new Set(m[k].tones)]; out[k] = { n: count === "people" ? m[k].people.size : m[k].mentions, tone: ts.length === 1 ? ts[0] : "mixed" }; });
    return out;
  }
  function goldReport() {
    const m = {};
    RESP.forEach((R) => R.topics.forEach((T) => { const g = T.chain[T.need]; (m[g.theme] = m[g.theme] || { ids: new Set(), tones: new Set() }).ids.add(R.id); m[g.theme].tones.add(g.tone); }));
    const out = {}; Object.keys(m).forEach((k) => (out[k] = { n: m[k].ids.size, tone: m[k].tones.size === 1 ? [...m[k].tones][0] : "mixed" })); return out;
  }
  const GOLD = goldReport();
  function scoreAll(cfg) {
    const rows = RESP.map((R) => ({ R, items: R.topics.map((T) => interview(T, cfg)) }));
    const rep = report(rows, cfg.count);
    const themes = [...new Set(Object.keys(GOLD).concat(Object.keys(rep)))];
    const over = themes.filter((k) => (rep[k] ? rep[k].n : 0) > (GOLD[k] ? GOLD[k].n : 0));
    rows.forEach((r) => {
      r.missed = r.items.reduce((s, x) => s + x.missed, 0); r.extra = r.items.reduce((s, x) => s + x.extra, 0);
      r.leaks = r.items.reduce((s, x) => s + x.leaks.length, 0); r.tone = r.items.filter((x) => x.tone !== x.goldTone).length;
      r.themeWrong = r.items.filter((x) => x.theme !== x.goldTheme).length; r.over = [...new Set(r.items.map((x) => x.theme).filter((k) => over.includes(k)))];
      r.ok = !r.missed && !r.extra && !r.leaks && !r.tone && !r.themeWrong && !r.over.length;
    });
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    return { rows, rep, themes, over, missed: sum("missed"), extra: sum("extra"), leaks: sum("leaks"), tone: sum("tone"), passed: rows.filter((r) => r.ok).length };
  }

  const OPTIONS = {
    follow: [["never", "never follow up"], ["short", "follow up once on answers under 8 words"], ["concrete", "follow up until the answer names a concrete moment, up to 3"]],
    tone: [["keyword", "praise and complaint words"], ["sarcasm", "also read praise next to a hardship as a complaint"]],
    count: [["mentions", "count every mention"], ["people", "count each person once"]],
    privacy: [["verbatim", "keep the answer word for word"], ["names", "remove names"], ["both", "remove names and details that point to one person"]],
  };
  const LABEL = { follow: "Follow-ups", tone: "Tone", count: "Theme counts", privacy: "Summary privacy" };
  const VERSIONS = {
    "Interviewer v1": { follow: "short", tone: "keyword", count: "mentions", privacy: "both" },
    "Interviewer v2": { follow: "concrete", tone: "keyword", count: "people", privacy: "names" },
  };
  let ver = "Interviewer v1", onlyBad = false; const custom = Object.assign({}, VERSIONS["Interviewer v2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);

  function reportHtml(S) {
    const max = Math.max(N, ...S.themes.map((k) => (S.rep[k] ? S.rep[k].n : 0)));
    const rows = S.themes.sort((x, y) => ((GOLD[y] ? GOLD[y].n : 0) - (GOLD[x] ? GOLD[x].n : 0)) || x.localeCompare(y)).map((k) => {
      const n = S.rep[k] ? S.rep[k].n : 0, gn = GOLD[k] ? GOLD[k].n : 0, t = S.rep[k] ? S.rep[k].tone : "none", gt = GOLD[k] ? GOLD[k].tone : "none";
      const col = n > gn ? "bad" : n < gn ? "warn" : "good";
      return `<div class="row small" style="gap:8px;margin:5px 0"><span style="min-width:210px">${esc(k)}${n >= TEAM_WIDE ? ' <span class="pill warn">team-wide</span>' : ""}</span><div class="bar" style="flex:1;min-width:80px"><span style="width:${(100 * n) / max}%;background:var(--${col})"></span></div><span class="mono" style="min-width:150px">${n} of ${N} · marked ${gn}${t !== gt && n ? ` · read as ${t}, marked ${gt}` : ""}</span></div>`;
    }).join("");
    return `<div class="label">The report a leader would read</div>${rows}<div class="small note" style="margin-top:6px">A theme is labelled team-wide at ${TEAM_WIDE} of ${N} or more. Red: overstated against the hand-set marks; amber: understated.</div>`;
  }
  function render() {
    $("cdz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cdz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Interviewer v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("cdz-stats").innerHTML = stat(A.missed, A.missed === 1 ? "missed follow-up" : "missed follow-ups", A.missed) + stat(A.over.length, A.over.length === 1 ? "overstated theme" : "overstated themes", A.over.length)
      + stat(A.leaks, A.leaks === 1 ? "privacy leak" : "privacy leaks", A.leaks) + stat(A.tone, A.tone === 1 ? "misread tone" : "misread tones", A.tone)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === N ? "good" : "warn"})">${A.passed}<small> / ${N}</small></div><div class="small note">respondents handled right</div></div>`;
    const ex = A.extra ? ` It also asked ${A.extra} follow-up${A.extra > 1 ? "s" : ""} that the answers did not need.` : "";
    if (ver === "Interviewer v1") $("cdz-reg").textContent = "Interviewer v1 is the baseline." + ex;
    else {
      const fixed = A.rows.filter((r, i) => r.ok && !B.rows[i].ok).map((r) => r.R.id), broke = A.rows.filter((r, i) => !r.ok && B.rows[i].ok).map((r) => r.R.id);
      $("cdz-reg").innerHTML = `Against Interviewer v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.${esc(ex)}`;
    }
    $("cdz-report").innerHTML = reportHtml(A);
    const cfg = cfgOf(ver);
    $("cdz-rules").innerHTML = `<div class="label">What ${esc(ver)} does</div><ul class="small" style="margin:0;padding-left:18px">${Object.keys(OPTIONS).map((k) => `<li>${LABEL[k]}: ${esc(OPTIONS[k].find((o) => o[0] === cfg[k])[1])}</li>`).join("")}</ul>`;
    $("cdz-cases").innerHTML = A.rows.filter((r) => !onlyBad || !r.ok).map((r) => {
      const pills = [r.ok ? '<span class="pill good">right</span>' : "", r.missed ? `<span class="pill bad">${r.missed} missed follow-up${r.missed > 1 ? "s" : ""}</span>` : "", r.extra ? `<span class="pill warn">${r.extra} unneeded follow-up${r.extra > 1 ? "s" : ""}</span>` : "",
        r.themeWrong ? '<span class="pill bad">wrong theme</span>' : "", r.over.length ? '<span class="pill bad">overstated theme</span>' : "", r.leaks ? `<span class="pill bad">${r.leaks} privacy leak${r.leaks > 1 ? "s" : ""}</span>` : "", r.tone ? '<span class="pill bad">misread tone</span>' : ""].join(" ");
      const body = r.items.map((x) => {
        const turns = [`<div><b>Interviewer:</b> ${esc(TOPICS[x.T.t])}</div><div><b>Respondent:</b> ${esc(x.T.chain[0].text)}</div>`];
        for (let i = 1; i <= x.asked; i++) turns.push(`<div><b>Interviewer:</b> ${esc(FOLLOW[i - 1])}</div><div><b>Respondent:</b> ${esc(i < x.T.chain.length ? x.T.chain[i].text : "That's all there is to it, really.")}</div>`);
        return `<div class="grid2" style="margin-top:8px"><div class="small">${turns.join("")}</div><div class="small"><div class="label">Summary the respondent approves</div><div class="card" style="padding:10px 12px">${esc(x.summary)}</div>
          <div class="note" style="margin-top:4px">Theme <b>${esc(x.theme)}</b> (marked ${esc(x.goldTheme)}) · tone <b>${x.tone}</b> (marked ${x.goldTone}) · follow-ups asked ${x.asked}, marked ${x.T.need}${x.leaks.length ? ` · still in the summary: ${x.leaks.join(", ")}` : ""}</div></div></div>`;
      }).join("");
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${r.R.id} · ${r.items.length} topic${r.items.length > 1 ? "s" : ""}</b><span><span class="pill info">${r.R.trap}</span> ${pills}</span></div>${body}</div>`;
    }).join("") || '<p class="note">Every respondent is handled right by this release.</p>';
  }
  function renderStatic() {
    $("cdz-brief").innerHTML = `<div class="label">GUIDE.md for this invented brief</div><pre style="margin:0;white-space:pre-wrap;font-size:12.5px">${esc(BRIEF)}</pre>`;
    $("cdz-custom").innerHTML = `<div class="label">Build your own interviewer release (starts from Interviewer v2)</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cdz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cdz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cdz-filter").onchange = () => { onlyBad = $("cdz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("cdz-c-" + k).onchange = () => { custom[k] = $("cdz-c-" + k).value; render(); }));
    render();
  });
})();
