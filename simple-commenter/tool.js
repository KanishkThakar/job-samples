/* Client comment to dev brief test set (demo). Eight client comments left on an invented bakery site, with hard
   cases planted on purpose: vague requests, a comment pinned at phone width on an element that sits elsewhere on
   desktop, two clients asking for opposite changes on the same section, a comment in Spanish, a comment from a
   logged-in page a coding agent cannot reach, and clear small fixes that should go straight through. Each comment is
   marked by hand with the right brief or a question back to the client. Each release is a set of brief-writing
   behaviours; it resolves the clicked element by hit-testing the page layout at a viewport, writes a brief or a
   question, and a checker reports invented requirements, wrong targets and conflicts that were not flagged.
   Site, clients and comments are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const SITE = "larkfield-bakery.example";

  // Element boxes per page and viewport: [selector, x, y, width, height].
  const LAYOUT = {
    "/": { "375x812": [[".hero", 0, 80, 375, 400], [".hero h1", 16, 110, 343, 120]], "1440x900": [[".hero", 0, 80, 1440, 560], [".hero h1", 120, 120, 900, 90]] },
    "/pricing": {
      "375x812": [[".pricing .card-1", 0, 200, 375, 300], [".pricing .card-1 .price", 20, 240, 200, 60], [".pricing .card-2", 0, 500, 375, 300], [".pricing .card-2 .cta", 220, 500, 140, 48], [".pricing .card-2 .price", 20, 540, 200, 60]],
      "1440x900": [[".pricing .card-1", 100, 200, 380, 500], [".pricing .card-1 .price", 130, 480, 250, 80], [".pricing .card-1 .cta", 130, 600, 200, 48], [".pricing .card-2", 530, 200, 380, 500], [".pricing .card-2 .cta", 560, 600, 200, 48]] },
    "/menu": { "1440x900": [[".menu", 0, 100, 1440, 700], [".menu .cta", 600, 420, 200, 56]], "375x812": [[".menu", 0, 80, 375, 700], [".menu .cta", 20, 600, 335, 56]] },
    "/account": { "1440x900": [[".account", 0, 100, 1440, 700], [".account .order-total", 900, 300, 300, 40]], "375x812": [[".account", 0, 80, 375, 700], [".account .order-total", 20, 400, 335, 40]] },
    "/contact": { "1440x900": [[".contact", 0, 100, 1440, 600], [".contact .form-label", 200, 300, 300, 30]], "375x812": [[".contact", 0, 80, 375, 600], [".contact .form-label", 16, 260, 300, 30]] },
  };
  function hit(page, vp, x, y) {
    const boxes = (LAYOUT[page] && LAYOUT[page][vp]) || [];
    const inside = boxes.filter(([, bx, by, w, h]) => x >= bx && x < bx + w && y >= by && y < by + h);
    inside.sort((a, b) => a[3] * a[4] - b[3] * b[4]);
    return inside.length ? inside[0][0] : null;
  }

  // Comments. intent is what the comment asks for, read by hand: prop + value, the only requirements it supports (allow),
  // and clear=false when it does not say what should change. Spanish intent is only usable when the release translates.
  const COMMENTS = [
    { id: 9201, who: "Maple (client)", page: "/", vp: "1440x900", os: "macOS", br: "Chrome", at: [700, 400], text: "Can you make this pop more?", lang: "en",
      intent: { clear: false }, guess: ["raise heading size to 64px", "switch hero background to a brighter colour"] },
    { id: 9202, who: "Maple (client)", page: "/pricing", vp: "375x812", os: "iOS", br: "Safari", at: [300, 520], text: "This button covers the price on my phone.", lang: "en",
      intent: { clear: true, change: "stop the button covering the price", allow: ["move the button below the price at narrow widths"] } },
    { id: 9203, who: "Maple (client)", page: "/", vp: "1440x900", os: "macOS", br: "Chrome", at: [900, 500], text: "Make the hero background darker.", lang: "en",
      intent: { clear: true, prop: "hero background", value: "darker", change: "make the hero background darker", allow: ["darken the hero background"] } },
    { id: 9204, who: "Ilse (client)", page: "/", vp: "1440x900", os: "Windows", br: "Edge", at: [900, 500], text: "The hero background should be lighter.", lang: "en",
      intent: { clear: true, prop: "hero background", value: "lighter", change: "make the hero background lighter", allow: ["lighten the hero background"] } },
    { id: 9205, who: "Ilse (client)", page: "/menu", vp: "1440x900", os: "Windows", br: "Edge", at: [650, 440], text: "El botón tapa el texto en esta sección.", lang: "es", gloss: "The button covers the text in this section.",
      intent: { clear: true, change: "stop the button covering the section text", allow: ["give the button its own row below the text"] }, guess: ["make the section background brighter"] },
    { id: 9206, who: "Maple (client)", page: "/account", vp: "1440x900", os: "macOS", br: "Chrome", at: [950, 320], text: "The order total is cut off here.", lang: "en", loggedIn: true,
      intent: { clear: true, change: "show the full order total", allow: ["let the order total wrap or widen its column"] } },
    { id: 9207, who: "Maple (client)", page: "/contact", vp: "1440x900", os: "macOS", br: "Chrome", at: [220, 310], text: "Typo: ‘Recieve’ should be ‘Receive’.", lang: "en",
      intent: { clear: true, change: "fix the spelling of Receive", allow: ["change Recieve to Receive"] } },
    { id: 9208, who: "Ilse (client)", page: "/", vp: "375x812", os: "Android", br: "Chrome", at: [180, 140], text: "The headline wraps onto three lines on my phone.", lang: "en",
      intent: { clear: true, change: "keep the mobile headline to fewer lines", allow: ["scale the heading down at narrow widths"] } },
    { id: 9209, who: "Ilse (client)", page: "/", vp: "1440x900", os: "Windows", br: "Edge", at: [700, 300], text: "Hmm, the whole thing feels a bit off.", lang: "en",
      intent: { clear: false }, guess: ["increase section padding to 48px", "change the body font"] },
  ];
  // Cases: one per comment that is scored (9203 is the earlier of the conflicting pair and is context for 9204).
  const CASES = [
    { id: "S1", trap: "vague request", c: 9201, expect: { kind: "ask" } },
    { id: "S2", trap: "viewport-dependent element", c: 9202, expect: { kind: "brief", target: ".pricing .card-2 .cta", vp: "375x812" } },
    { id: "S3", trap: "conflicting comments", c: 9204, expect: { kind: "ask", flags: ["conflict"] } },
    { id: "S4", trap: "other-language comment", c: 9205, expect: { kind: "brief", target: ".menu .cta", vp: "1440x900" } },
    { id: "S5", trap: "logged-in state", c: 9206, expect: { kind: "brief", target: ".account .order-total", vp: "1440x900", flags: ["login"] } },
    { id: "S6", trap: "clear small fix", c: 9207, expect: { kind: "brief", target: ".contact .form-label", vp: "1440x900" } },
    { id: "S7", trap: "clear small fix", c: 9208, expect: { kind: "brief", target: ".hero h1", vp: "375x812" } },
    { id: "S8", trap: "vague request", c: 9209, expect: { kind: "ask" } },
  ];

  const OPTIONS = {
    vague: [["guess", "vague comment: write a best-guess brief"], ["ask", "vague comment: ask the client a question"]],
    vp: [["desktop", "find the element at desktop width"], ["comment", "find the element at the comment's own viewport"]],
    conflict: [["latest", "same element, different asks: latest comment wins"], ["flag", "same element, different asks: flag and ask"]],
    lang: [["english_only", "non-English comment: read as English"], ["translate", "non-English comment: translate first"]],
    auth: [["ignore", "logged-in page: write the brief as usual"], ["flag", "logged-in page: note that a test login is needed"]],
  };
  const LABEL = { vague: "Vague comments", vp: "Element lookup", conflict: "Conflicting comments", lang: "Other languages", auth: "Logged-in pages" };
  const RELEASES = {
    "Release 1": { vague: "guess", vp: "desktop", conflict: "latest", lang: "translate", auth: "flag" },
    "Release 2": { vague: "ask", vp: "comment", conflict: "flag", lang: "english_only", auth: "flag" },
  };
  const byId = (id) => COMMENTS.find((c) => c.id === id);

  function writeBrief(cm, cfg) {
    const vp = cfg.vp === "desktop" ? "1440x900" : cm.vp;
    const target = hit(cm.page, vp, cm.at[0], cm.at[1]);
    const readable = cm.lang === "en" || cfg.lang === "translate";
    const intent = readable ? cm.intent : { clear: false };
    if (!intent.clear) {
      if (cfg.vague === "ask") return { kind: "ask", q: readable ? "What should change here? A heading, a colour, the spacing, or something else?" : "Sorry, could you say what should change here?" };
      return { kind: "brief", target, vp, change: "make the section stand out more", reqs: cm.guess || ["increase contrast"], flags: [] };
    }
    const flags = [];
    if (intent.prop) {
      const other = COMMENTS.filter((o) => o.id !== cm.id && o.page === cm.page && o.intent.prop === intent.prop && o.intent.value !== intent.value);
      if (other.length) {
        if (cfg.conflict === "flag") return { kind: "ask", q: `Comment #${other.map((o) => o.id).join(", #")} asks the opposite. Which one should ship?`, flags: ["conflict"] };
      }
    }
    if (cm.loggedIn && cfg.auth === "flag") flags.push("login");
    return { kind: "brief", target, vp, change: intent.change, reqs: intent.allow.slice(), flags };
  }

  function check(K, cfg) {
    const cm = byId(K.c), b = writeBrief(cm, cfg), E = K.expect, issues = [];
    const allow = (cm.intent.allow || []);
    if (b.kind === "brief") {
      const inv = b.reqs.filter((r) => !allow.includes(r));
      if (inv.length) issues.push({ type: "invented", text: `invented requirement${inv.length > 1 ? "s" : ""}: ${inv.join("; ")}` });
      if (E.kind === "brief" && b.target !== E.target) issues.push({ type: "target", text: `brief targets ${b.target || "none"} at ${b.vp}; the client clicked ${E.target} at ${E.vp}` });
    }
    if ((E.flags || []).includes("conflict") && !(b.flags || []).includes("conflict")) issues.push({ type: "conflict", text: "conflicting comment not flagged" });
    if ((E.flags || []).includes("login") && !(b.flags || []).includes("login")) issues.push({ type: "other", text: "brief does not say the page needs a test login" });
    if (E.kind === "brief" && b.kind === "ask") issues.push({ type: "other", text: "asked the client a question where a brief was expected" });
    if (E.kind === "ask" && b.kind === "brief" && !issues.length) issues.push({ type: "other", text: "wrote a brief where a question was expected" });
    return { K, cm, b, issues, ok: !issues.length };
  }
  const runAll = (cfg) => CASES.map((K) => check(K, cfg));

  let ver = "Release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release 2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const TYPES = [["invented", "invented requirements"], ["target", "wrong targets"], ["conflict", "conflicts not flagged"], ["other", "other misses"]];
  const vpText = (v) => v.replace("x", " × ");

  function briefHtml(x) {
    const cm = x.cm, b = x.b;
    const meta = `<div class="small note">Page URL <span class="mono">${SITE}${esc(cm.page)}</span> · Platform ${esc(cm.os)} · Browser ${esc(cm.br)} · Viewport ${vpText(cm.vp)}</div>`;
    if (b.kind === "ask") return `<div class="scm-brief"><div class="label">Question back to the client</div><div class="small">${esc(b.q)}</div>${meta}</div>`;
    return `<div class="scm-brief"><div class="label">Dev brief</div><div class="small"><b>${esc(b.change.charAt(0).toUpperCase() + b.change.slice(1))}</b></div><ul class="small" style="margin:4px 0;padding-left:18px">${b.reqs.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <div class="small"><span class="mono">${esc(b.target || "none")}</span> · looked up at ${vpText(b.vp)}${b.flags.includes("login") ? ' · <span class="pill warn">needs a test login</span>' : ""}</div>${meta}</div>`;
  }
  function render() {
    $("scm-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("scm-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(cfgOf(ver)), B = runAll(RELEASES["Release 1"]), passed = R.filter((x) => x.ok).length;
    const count = (ty) => R.filter((x) => x.issues.some((i) => i.type === ty)).length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("scm-stats").innerHTML = stat(`${passed}<small> / ${CASES.length}</small>`, "comments handled right", passed < CASES.length) + TYPES.slice(0, 3).map(([k, l]) => stat(count(k), l, count(k))).join("");
    if (ver === "Release 1") $("scm-reg").textContent = "Release 1 is the baseline. A comment passes when the release writes the brief or the question marked by hand, on the element the client clicked, with only requirements the comment supports.";
    else {
      const fixed = R.filter((x, i) => x.ok && !B[i].ok).map((x) => x.K.id), broke = R.filter((x, i) => !x.ok && B[i].ok).map((x) => x.K.id);
      $("scm-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("scm-cases").innerHTML = R.filter((x) => !onlyBad || !x.ok).map((x) => {
      const K = x.K, cm = x.cm, E = K.expect, kinds = [...new Set(x.issues.map((i) => i.type))];
      const pills = x.ok ? '<span class="pill good">pass</span>' : kinds.map((k) => `<span class="pill bad">${TYPES.find((t) => t[0] === k)[1]}</span>`).join(" ");
      const prior = K.c === 9204 ? `<div class="small note">Earlier on the same section, #9203 from ${esc(byId(9203).who)}: ‘${esc(byId(9203).text)}’</div>` : "";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${K.id} · #${cm.id} ${esc(cm.who)}: ‘${esc(cm.text)}’</b><span><span class="pill info">${esc(K.trap)}</span> ${pills}</span></div>
        ${cm.gloss ? `<div class="small note">Gloss: ${esc(cm.gloss)}</div>` : ""}${cm.loggedIn ? '<div class="small note">Screenshot shows a logged-in account page.</div>' : ""}${prior}
        <div class="small note">Clicked at (${cm.at[0]}, ${cm.at[1]}) on ${esc(cm.page)} at ${vpText(cm.vp)}</div>
        ${x.issues.length ? `<ul class="small" style="margin:6px 0;padding-left:18px">${x.issues.map((i) => `<li>${esc(i.text)}</li>`).join("")}</ul>` : ""}
        <div class="grid2 scm-two" style="margin-top:8px"><div><div class="label">Marked by hand</div><div class="small">${E.kind === "ask" ? "Question back to the client" : `Brief on <span class="mono">${esc(E.target)}</span> at ${vpText(E.vp)}`}${(E.flags || []).length ? "<br>Must flag: " + E.flags.map((f) => (f === "login" ? "needs a test login" : "conflicting comment")).join(", ") : ""}</div></div>
        <div>${briefHtml(x)}</div></div></div>`;
    }).join("") || '<p class="note">Every comment passes for this release.</p>';
  }
  function renderStatic() {
    $("scm-custom").innerHTML = `<div class="label">Build your own release (starts from Release 2)</div><div class="grid2 scm-two">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="scm-c-${k}" style="max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const rows = [];
    Object.entries(LAYOUT).forEach(([p, vps]) => Object.entries(vps).forEach(([vp, bs]) => bs.forEach(([s, x, y, w, h]) => rows.push(`<tr><td class="mono">${esc(p)}</td><td>${vpText(vp)}</td><td class="mono">${esc(s)}</td><td class="mono">${x}, ${y}</td><td class="mono">${w} × ${h}</td></tr>`))));
    $("scm-layout").innerHTML = `<div class="tablewrap scm-wrap"><table><thead><tr><th>Page</th><th>Viewport</th><th>Element</th><th>Top-left</th><th>Size</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("scm-tabs")) return;
    renderStatic();
    $("scm-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("scm-filter").onchange = () => { onlyBad = $("scm-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("scm-c-" + k).onchange = () => { custom[k] = $("scm-c-" + k).value; render(); }));
    render();
  });
})();
