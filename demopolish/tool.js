/* Demo script and voiceover alignment test set (demo). Seven invented screen recordings, each stored as an event
   timeline (cursor paths, clicks, typing, waits, elements appearing, numbers shown on screen) plus the presenter's
   rough spoken take. Hard cases are planted on purpose: a line that names a button before it appears, a product name
   with a hand-marked pronunciation, a short line that names a step the user clicked, a long wait with no narration,
   numbers that must be read exactly as the screen shows them, and plain demos that should pass. Each release is a set
   of behaviours that rewrites the take into timed voiceover lines; a checker scores early lines, dropped steps,
   mismatched words, silent waits and the video ending. Every app, name and number is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Timing constants. Voice: 150 words per minute, so every word takes exactly 400 ms.
  const WPM = 150, MS_PER_WORD = 60000 / WPM, CLICK_MS = 150, TYPE_MS_PER_CHAR = 80, CURSOR_PX_PER_S = 1000, LINE_GAP_MS = 200, MAX_SILENCE_MS = 3000, FILL_MIN_WAIT_MS = 4000;

  // Steps: cur = cursor path (points in px), click, type, wait, show (element appears), screen (numbers appear).
  // kw: the word a voiceover line must use to name that element or step.
  const RECS = [
    { id: "R1", trap: "line runs ahead of the screen", title: "Export the November report", app: "Ledgerkite",
      steps: [["wait", 1000, "app opens"], ["cur", [[120, 80], [420, 480]]], ["click", "Reports tab", "Reports"], ["wait", 3000, "reports list loads"],
        ["cur", [[420, 480], [600, 720]]], ["click", "November report", "November"], ["wait", 4000, "the report renders"], ["show", "Export button", "Export"],
        ["cur", [[600, 720], [840, 1040]]], ["click", "Export button", "Export"], ["wait", 2500, "file downloads"], ["show", "Download notice"], ["wait", 3000, "hold on result"]],
      take: [[300, "Um, this is Ledgerkite, and we start on the Reports tab."], [4500, "Open the November report from the list."], [7400, "Uh, then click Export to get the PDF."], [12300, "And the file lands in your downloads."]] },
    { id: "R2", trap: "hard product name", title: "Connect a bank feed with Qyrnex Sync", app: "Ledgerkite",
      lexicon: [{ name: "Qyrnex", say: "KEER-nex", naive: "kwir-NEX" }],
      steps: [["wait", 800, "settings open"], ["cur", [[100, 100], [400, 500]]], ["click", "Integrations tab", "Integrations"], ["wait", 1800, "list loads"], ["show", "Qyrnex Sync card", "Qyrnex"],
        ["wait", 2000, "presenter reads the card"], ["cur", [[400, 500], [700, 900]]], ["click", "Connect button", "Connect"], ["wait", 1500, "consent screen opens"], ["show", "Consent screen", "consent"],
        ["wait", 1600, "presenter reads the screen"], ["cur", [[700, 900], [790, 1020]]], ["click", "Allow button", "Allow"], ["wait", 1500, "sync starts"], ["show", "Synced badge", "synced"], ["wait", 3000, "hold on result"]],
      take: [[200, "So, here we go to Integrations in settings."], [3400, "Find the Qyrnex Sync card and hit Connect."], [7500, "Uh, Qyrnex asks for consent, click Allow."], [10900, "Now the account shows as synced."]] },
    { id: "R3", trap: "short line names a clicked step", title: "Rename a client and save", app: "Tallyroom",
      steps: [["wait", 2600, "client list"], ["cur", [[200, 160], [500, 560]]], ["click", "Edit button", "Edit"], ["wait", 650, "form opens"], ["show", "Name field", "name"],
        ["cur", [[500, 560], [560, 640]]], ["click", "Name field", "name"], ["type", "Brindle & Moss Studio"], ["wait", 1500, "presenter checks the name"], ["cur", [[560, 640], [740, 880]]], ["click", "Save button", "Save"],
        ["wait", 900, "saving"], ["show", "Saved notice", "saved"], ["wait", 4000, "hold on result"]],
      take: [[200, "Pick the client and press Edit on the right."], [4000, "Type the new name into the name field."], [7500, "Then, um, hit Save."], [8900, "The change is saved for everyone on the team."]] },
    { id: "R4", trap: "long wait with no narration", title: "Import last quarter's invoices", app: "Tallyroom",
      steps: [["wait", 2000, "dashboard"], ["cur", [[80, 60], [380, 460]]], ["click", "Import button", "Import"], ["wait", 900, "dialog opens"], ["show", "File picker", "file"],
        ["cur", [[380, 460], [560, 700]]], ["wait", 1800, "presenter finds the file"], ["click", "Choose file button", "file"], ["wait", 1000, "file chosen"], ["cur", [[560, 700], [650, 820]]], ["click", "Start import button", "Start"],
        ["wait", 9000, "the import runs"], ["show", "Import summary", "summary"], ["wait", 3500, "hold on result"]],
      take: [[200, "Click Import at the top of the dashboard."], [3600, "Choose the file with last quarter's invoices."], [6600, "Then press Start to begin."], [16200, "Here is the summary of what came in."]] },
    { id: "R5", trap: "numbers on screen", title: "Read the import summary", app: "Tallyroom",
      steps: [["wait", 1500, "summary page"], ["cur", [[100, 100], [400, 500]]], ["click", "Summary tab", "Summary"], ["wait", 800, "totals load"], ["screen", "Rows imported: 1,284", ["1,284"]],
        ["wait", 3600, "presenter reads the totals"], ["cur", [[400, 500], [490, 620]]], ["click", "Errors chip", "errors"], ["wait", 700, "error rate loads"], ["screen", "Error rate: 12.5%", ["12.5%"]],
        ["wait", 4500, "hold on result"]],
      take: [[200, "Open the Summary tab after the import."], [3100, "It shows 1,284 rows imported in total."], [6300, "Click the errors chip."], [8100, "The error rate here is 12.5% of rows."]] },
    { id: "R6", trap: "plain demo", title: "Add a teammate", app: "Tallyroom",
      steps: [["wait", 1200, "team page"], ["cur", [[100, 80], [400, 480]]], ["click", "Invite button", "Invite"], ["wait", 900, "dialog opens"], ["show", "Email field", "email"],
        ["cur", [[400, 480], [460, 560]]], ["click", "Email field", "email"], ["type", "rhea.n@example.com"], ["wait", 1600, "presenter checks the address"], ["cur", [[460, 560], [700, 880]]], ["click", "Send invite button", "Send"],
        ["wait", 2500, "sending"], ["show", "Invite sent notice", "sent"], ["wait", 3000, "hold on result"]],
      take: [[200, "On the team page, click Invite."], [2800, "Type their work email into the email field."], [6200, "Then press Send to share the invite."], [9200, "The invite is sent right away."]] },
    { id: "R7", trap: "plain demo, long ending", title: "Switch the dashboard to weekly", app: "Ledgerkite",
      steps: [["wait", 1200, "dashboard"], ["cur", [[300, 120], [600, 520]]], ["click", "Range menu", "range"], ["wait", 1200, "menu opens"], ["show", "Weekly option", "Weekly"],
        ["cur", [[600, 520], [690, 640]]], ["wait", 1000, "presenter reads the options"], ["click", "Weekly option", "Weekly"], ["wait", 1300, "charts redraw"], ["show", "Weekly charts", "charts"], ["wait", 6000, "hold on the new charts"]],
      take: [[200, "Open the range menu on the dashboard."], [3100, "Choose Weekly from the list."], [5700, "The charts redraw for this week."]] },
  ];

  // Hand-marked reference script per recording: [start ms, exact wording]. Lines may start later than this, never before what they name.
  const REF = {
    R1: [[300,"This is Ledgerkite, and we start on the Reports tab."], [4500,"Open the November report from the list."], [9100,"Then click Export to get the PDF."], [12300,"And the file lands in your downloads."]],
    R2: [[200,"Here we go to Integrations in settings."], [3400,"Find the Qyrnex Sync card and hit Connect."], [7500,"Qyrnex asks for consent, click Allow."], [10900,"Now the account shows as synced."]],
    R3: [[200,"Pick the client and press Edit on the right."], [4000,"Type the new name into the name field."], [7500,"Then hit Save."], [8900,"The change is saved for everyone on the team."]],
    R4: [[200,"Click Import at the top of the dashboard."], [3600,"Choose the file with last quarter's invoices."], [6600,"Then press Start to begin."], [10800,"Give it a moment while the import runs."], [16200,"Here is the summary of what came in."]],
    R5: [[200,"Open the Summary tab after the import."], [3200,"It shows 1,284 rows imported in total."], [6300,"Click the errors chip."], [8100,"The error rate here is 12.5% of rows."]],
    R6: [[200,"On the team page, click Invite."], [2800,"Type their work email into the email field."], [6200,"Then press Send to share the invite."], [9200,"The invite is sent right away."]],
    R7: [[200,"Open the range menu on the dashboard."], [3200,"Choose Weekly from the list."], [5700,"The charts redraw for this week."]],
  };

  // Build the timeline: absolute start and end of every step, in ms, with how each duration was computed.
  const pathLen = (pts) => pts.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
  function timeline(R) {
    let t = 0;
    const ev = R.steps.map((s) => {
      const k = s[0]; let dur = 0, how = "", label = "";
      if (k === "wait") { dur = s[1]; how = "wait"; label = s[2]; }
      else if (k === "cur") { const L = pathLen(s[1]); dur = Math.round((L / CURSOR_PX_PER_S) * 1000); how = `${L} px path at ${CURSOR_PX_PER_S} px/s`; label = "cursor " + s[1].map((p) => `(${p[0]}, ${p[1]})`).join(" to "); }
      else if (k === "click") { dur = CLICK_MS; how = "click"; label = s[1]; }
      else if (k === "type") { dur = s[1].length * TYPE_MS_PER_CHAR; how = `${s[1].length} characters × ${TYPE_MS_PER_CHAR} ms`; label = `types ‘${s[1]}’`; }
      else if (k === "show") { how = "appears"; label = s[1]; }
      else if (k === "screen") { how = "on screen"; label = s[1]; }
      const e = { k, t0: t, t1: t + dur, dur, how, label, el: k === "click" || k === "show" ? s[1] : null, kw: k === "click" || k === "show" ? s[2] || null : null, nums: k === "screen" ? s[2] : [] };
      t += dur; return e;
    });
    return { ev, end: t };
  }

  // Releases as behaviours. Custom starts from Build 42 so its mistake can be fixed by hand.
  const VERSIONS = {
    "Build 41": { anchor: "speech", names: "spelled", rewrite: "keep", gaps: "leave", numbers: "round", ending: "recording" },
    "Build 42": { anchor: "screen", names: "lexicon", rewrite: "tight", gaps: "fill", numbers: "screen", ending: "recording" },
  };
  const OPTIONS = {
    anchor: [["speech", "start each line where the presenter spoke it"], ["screen", "never start before the named element is on screen"]],
    rewrite: [["keep", "keep every line, drop the ums"], ["tight", "tighter: drop lines under 4 words"]],
    names: [["spelled", "voice product names as spelled"], ["lexicon", "voice product names from the lexicon"]],
    numbers: [["round", "round long numbers and decimals"], ["screen", "keep numbers exactly as spoken"]],
    gaps: [["leave", "leave long waits silent"], ["fill", "add a short line inside long waits"]],
    ending: [["recording", "video runs to the end of the recording"], ["last_line", "video stops after the last line"]],
  };
  const LABEL = { anchor: "Line timing", rewrite: "Script rewrite", names: "Product names", numbers: "Numbers", gaps: "Long waits", ending: "Video ending" };
  let custom = Object.assign({}, VERSIONS["Build 42"]);

  // Writer: rough take + timeline + behaviours -> timed voiceover lines.
  const clean = (s) => { const x = s.replace(/,?\s*\b(?:um+|uh+|erm)\b,?/gi, "").replace(/^so,?\s+/i, "").replace(/\s+/g, " ").trim(); return x.charAt(0).toUpperCase() + x.slice(1); };
  const words = (s) => s.split(/\s+/).filter(Boolean).length;
  const roundNums = (s) => s.replace(/\b\d{1,3}(?:,\d{3})+\b/g, (m) => "about " + (Math.round(Number(m.replace(/,/g, "")) / 100) * 100).toLocaleString("en-US")).replace(/\b(\d+\.\d+)%/g, (m, x) => Math.round(Number(x)) + "%");
  const mentions = (text, kw) => new RegExp("\\b" + kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(text);
  function write(R, cfg) {
    const T = timeline(R), shows = T.ev.filter((e) => e.k === "show" && e.kw);
    let lines = R.take.map(([t, raw]) => ({ start: t, text: clean(raw), from: "take" }));
    if (cfg.rewrite === "tight") lines = lines.filter((l) => words(l.text) >= 4);
    if (cfg.numbers === "round") lines.forEach((l) => (l.text = roundNums(l.text)));
    if (cfg.anchor === "screen") lines.forEach((l) => shows.forEach((e) => { if (mentions(l.text, e.kw) && l.start < e.t0) l.start = e.t0; }));
    const place = () => { lines.sort((a, b) => a.start - b.start); let prevEnd = -Infinity;
      lines.forEach((l) => { l.start = Math.max(l.start, prevEnd + LINE_GAP_MS); l.dur = words(l.text) * MS_PER_WORD; l.end = l.start + l.dur; prevEnd = l.end; }); };
    place();
    if (cfg.gaps === "fill") {
      const adds = [];
      T.ev.filter((e) => e.k === "wait" && e.dur >= FILL_MIN_WAIT_MS && e.t1 < T.end).forEach((e) => {
        for (let i = 1; i < lines.length; i++) {
          const gs = lines[i - 1].end, gap = lines[i].start - gs;
          if (gap > MAX_SILENCE_MS && gs < e.t1 && lines[i].start > e.t0) { const text = `Give it a moment while ${e.label}.`; adds.push({ start: gs + Math.max(LINE_GAP_MS, Math.round((gap - words(text) * MS_PER_WORD) / 200) * 100), text, from: "fill" }); }
        }
      });
      lines.push(...adds); place();
    }
    lines.forEach((l) => (l.say = (R.lexicon || []).filter((x) => mentions(l.text, x.name)).map((x) => ({ name: x.name, said: cfg.names === "lexicon" ? x.say : x.naive }))));
    const prevEnd = lines.length ? lines[lines.length - 1].end : 0;
    const videoEnd = cfg.ending === "recording" ? Math.max(T.end, prevEnd) : prevEnd;
    return { T, lines, videoEnd };
  }

  // Checker: rules derived from the hand-marked recording, applied to any release's lines.
  function check(R, out) {
    const { T, lines, videoEnd } = out, iss = [];
    T.ev.filter((e) => e.k === "show" && e.kw).forEach((e) => lines.forEach((l, i) => { if (mentions(l.text, e.kw) && l.start < e.t0) iss.push({ type: "early", line: i, msg: `names ${e.el} at ${s2(l.start)}, ${s2(e.t0 - l.start)} before it appears at ${s2(e.t0)}` }); }));
    const clicks = T.ev.filter((e) => e.k === "click"), seen = new Set();
    clicks.forEach((e) => { if (seen.has(e.kw)) return; seen.add(e.kw); if (!lines.some((l) => mentions(l.text, e.kw))) iss.push({ type: "dropped", line: null, msg: `no line names the ${e.el} the user clicked at ${s2(e.t0)}` }); });
    const shown = new Set(T.ev.flatMap((e) => e.nums));
    lines.forEach((l, i) => {
      (l.text.match(/\d[\d,]*(?:\.\d+)?%?/g) || []).map((n) => n.replace(/,$/, "")).forEach((n) => { if (!shown.has(n)) iss.push({ type: "words", line: i, msg: `says ${n}, the screen shows ${[...shown].join(" and ") || "no number"}` }); });
      (l.say || []).forEach((x) => { const lx = R.lexicon.find((y) => y.name === x.name); if (x.said !== lx.say) iss.push({ type: "words", line: i, msg: `voices ${x.name} as ‘${x.said}’, the lexicon says ‘${lx.say}’` }); });
    });
    for (let i = 1; i < lines.length; i++) { const g = lines[i].start - lines[i - 1].end; if (g > MAX_SILENCE_MS) iss.push({ type: "silent", line: null, gap: [lines[i - 1].end, lines[i].start], msg: `${s2(g)} with no narration from ${s2(lines[i - 1].end)} to ${s2(lines[i].start)} (limit ${s2(MAX_SILENCE_MS)})` }); }
    for (let i = 1; i < lines.length; i++) if (lines[i].start < lines[i - 1].end) iss.push({ type: "overlap", line: i, msg: "overlaps the line before" });
    if (videoEnd !== T.end) iss.push({ type: "ending", line: null, msg: `video ends at ${s2(videoEnd)}, the recording runs to ${s2(T.end)}` });
    return iss;
  }
  const s2 = (ms) => (ms / 1000).toFixed(2) + " s";
  const KINDS = [["early", "early lines"], ["dropped", "dropped steps"], ["words", "mismatched words"], ["silent", "silent waits"]];
  function scoreAll(cfg) {
    const res = RECS.map((R) => { const out = write(R, cfg), iss = check(R, out); return { R, out, iss, ok: iss.length === 0 }; });
    const tot = {}; KINDS.concat([["overlap"], ["ending"]]).forEach(([k]) => (tot[k] = res.reduce((t, x) => t + x.iss.filter((i) => i.type === k).length, 0)));
    return { res, tot, passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let ver = "Build 41", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  function svg(x) {
    const { T, lines } = x.out, W = 900, end = Math.max(T.end, x.out.videoEnd), sx = (ms) => 10 + ((W - 20) * ms) / end;
    const bad = new Set(x.iss.filter((i) => i.line !== null).map((i) => i.line));
    let g = `<rect x="${sx(0)}" y="8" width="${sx(T.end) - sx(0)}" height="30" fill="#f3f2ed"/>`;
    T.ev.forEach((e) => {
      if (e.k === "wait") g += `<rect x="${sx(e.t0)}" y="18" width="${Math.max(1, sx(e.t1) - sx(e.t0))}" height="10" fill="#d8d5cb"><title>wait ${s2(e.dur)}: ${esc(e.label)}</title></rect>`;
      if (e.k === "cur" || e.k === "type") g += `<rect x="${sx(e.t0)}" y="18" width="${Math.max(1, sx(e.t1) - sx(e.t0))}" height="10" fill="#9fb3f0"><title>${esc(e.label)} (${s2(e.dur)})</title></rect>`;
      if (e.k === "click") g += `<circle cx="${sx(e.t0)}" cy="23" r="4.5" fill="#17181c"><title>click ${esc(e.el)} at ${s2(e.t0)}</title></circle>`;
      if (e.k === "show" || e.k === "screen") g += `<path d="M${sx(e.t0)} 9 l5 8 h-10 z" fill="#2f5bea"><title>${esc(e.label)} appears at ${s2(e.t0)}</title></path>`;
    });
    x.iss.filter((i) => i.gap).forEach((i) => (g += `<rect x="${sx(i.gap[0])}" y="46" width="${sx(i.gap[1]) - sx(i.gap[0])}" height="22" fill="#fbe7e5" stroke="#b3261e" stroke-dasharray="3 2"/>`));
    lines.forEach((l, i) => (g += `<rect x="${sx(l.start)}" y="46" width="${sx(l.end) - sx(l.start)}" height="22" rx="4" fill="${bad.has(i) ? "#e8a33d" : "#1f7a4d"}"><title>${esc(l.text)} (${s2(l.start)} to ${s2(l.end)})</title></rect><text x="${sx(l.start) + 4}" y="61" font-size="10" fill="#fff">${i + 1}</text>`));
    if (x.out.videoEnd < T.end) g += `<line x1="${sx(x.out.videoEnd)}" x2="${sx(x.out.videoEnd)}" y1="4" y2="74" stroke="#b3261e" stroke-width="2"/>`;
    const ticks = []; for (let ms = 0; ms <= end; ms += 2000) ticks.push(`<text x="${sx(ms)}" y="88" font-size="9" fill="#5d6170" text-anchor="middle">${ms / 1000}s</text>`);
    return `<svg viewBox="0 0 ${W} 94" width="100%" role="img" aria-label="Recording timeline and voiceover lines"><text x="0" y="6" font-size="9" fill="#5d6170">screen</text>${g}${ticks.join("")}</svg>`;
  }
  function render() {
    $("dpv-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("dpv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Build 41"]);
    $("dpv-stats").innerHTML = KINDS.map(([k, l]) => `<div class="card"><div class="stat" style="color:var(--${A.tot[k] ? "bad" : "good"})">${A.tot[k]}</div><div class="small note">${l}</div></div>`).join("")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === RECS.length ? "good" : "warn"})">${A.passed}<small> / ${RECS.length}</small></div><div class="small note">recordings with no line to fix</div></div>`;
    const extra = [A.tot.ending ? `${A.tot.ending} video ending${A.tot.ending === 1 ? "" : "s"} cut short` : "", A.tot.overlap ? `${A.tot.overlap} overlapping lines` : ""].filter(Boolean).join("; ");
    if (ver === "Build 41") $("dpv-reg").textContent = "Build 41 is the baseline." + (extra ? " Also: " + extra + "." : "");
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.R.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.R.id);
      $("dpv-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.` + (extra ? " Also: " + esc(extra) + "." : "");
    }
    $("dpv-recs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const R = x.R, T = x.out.T, byLine = (i) => x.iss.filter((s) => s.line === i);
      const rows = x.out.lines.map((l, i) => { const is = byLine(i); return `<tr><td class="mono">${i + 1}</td><td class="mono">${s2(l.start)}</td><td class="mono">${s2(l.dur)}</td><td>${esc(l.text)}${l.from === "fill" ? ' <span class="pill info">added</span>' : ""}${l.say.length ? `<div class="note small">voiced: ${l.say.map((s) => `${esc(s.name)} as ‘${esc(s.said)}’`).join(", ")}</div>` : ""}</td><td class="mono small">${(() => { const r = REF[R.id].find((y) => y[1] === l.text); return r ? s2(r[0]) : "not in reference"; })()}</td><td>${is.length ? is.map((s) => `<div><span class="pill warn">needs a look</span> <span class="small">${esc(s.msg)}</span></div>`).join("") : '<span class="pill good">ok</span>'}</td></tr>`; }).join("");
      const whole = x.iss.filter((s) => s.line === null).map((s) => `<div class="small"><span class="pill bad">${s.type === "dropped" ? "dropped step" : s.type === "silent" ? "silent wait" : "ending"}</span> ${esc(s.msg)}</div>`).join("");
      const evRows = T.ev.map((e) => `<tr><td class="mono">${s2(e.t0)}</td><td class="mono">${s2(e.t1)}</td><td>${e.k}</td><td>${esc(e.label)}${e.kw ? ` <span class="note">(named as ‘${esc(e.kw)}’)</span>` : ""}</td><td class="small">${esc(e.how)}${e.dur ? " = " + e.dur + " ms" : ""}</td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${R.id} · ${esc(R.title)} <span class="note">(invented app ${esc(R.app)}, ${s2(T.end)})</span></b><span><span class="pill info">${esc(R.trap)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "ready" : x.iss.length + " to fix"}</span></span></div>
        ${svg(x)}<div class="note small">Top: screen events (blue: cursor and typing, grey: waits, dots: clicks, triangles: something appears). Bottom: voiceover lines, orange when a line needs a look, red box for a silent wait.</div>${whole}
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>#</th><th>start</th><th>length</th><th>voiceover line</th><th>reference start</th><th>check</th></tr></thead><tbody>${rows}</tbody></table></div>
        <details style="margin-top:8px"><summary class="small">Reference script, rough take and event timeline</summary><div class="label" style="margin-top:8px">Hand-marked reference script</div><ul class="small">${REF[R.id].map(([t, s]) => `<li><span class="mono">${s2(t)}</span> ‘${esc(s)}’</li>`).join("")}</ul><div class="label">Presenter's rough take</div><ul class="small">${R.take.map(([t, s]) => `<li><span class="mono">${s2(t)}</span> ‘${esc(s)}’</li>`).join("")}</ul>${R.lexicon ? `<p class="small">Lexicon: ${R.lexicon.map((l) => `${esc(l.name)} is voiced ‘${esc(l.say)}’`).join("; ")}</p>` : ""}<div class="tablewrap"><table><thead><tr><th>start</th><th>end</th><th>kind</th><th>what</th><th>duration</th></tr></thead><tbody>${evRows}</tbody></table></div></details></div>`;
    }).join("") || '<p class="note">Every recording passes for this release.</p>';
  }
  function renderStatic() {
    $("dpv-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dpv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dpv-rules").innerHTML = `<div class="label">How the checker reads a release</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>Voice speed ${WPM} words per minute: every word lasts ${MS_PER_WORD} ms, and lines keep at least ${LINE_GAP_MS} ms apart.</li><li>Early line: a line names an element before the timeline shows it.</li><li>Dropped step: no line names a control the user clicked.</li><li>Mismatched word: a number not on screen, or a product name not voiced as the lexicon says.</li><li>Silent wait: more than ${s2(MAX_SILENCE_MS)} between two lines.</li><li>The video must run to the end of the recording.</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("dpv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dpv-filter").onchange = () => { onlyBad = $("dpv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("dpv-c-" + k).onchange = () => { custom[k] = $("dpv-c-" + k).value; render(); }));
    render();
  });
})();
