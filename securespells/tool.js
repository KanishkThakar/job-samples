/* Consent banner audit accuracy test set (demo). Eight invented websites, each described as the cookies and requests
   it makes, when they fire (on load, on scroll, on a second page view, a few seconds after the banner closes, or only
   after consent), and how its banner behaves by screen width and visitor location. Hard cases are planted on purpose:
   trackers that wait for a scroll or a second page, a Reject button that fails only at mobile width, a strictly
   necessary consent cookie with a marketing-looking name, a tag manager pixel six seconds after the banner closes, a
   banner without Reject in one location, an obvious failure and compliant sites that should pass. Each site is marked
   by hand with the trackers and findings a correct audit records. Each scanner release is a set of behaviours that
   replays first-time visits, records what loads before a choice and after Reject, classifies it, and maps each
   finding to a rule. The rules R1 to R3 are simplified placeholders, not legal advice.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented hosts that set cookies or receive requests, with the purpose a host registry gives them.
  const REGISTRY = { "consentkit.example": "necessary", "metricowl.example": "analytics", "heatloom.example": "analytics", "pixelharbor.example": "marketing" };
  // Placeholder rules. Invented labels for a test set; they say nothing about what any law or regulator requires.
  const RULES = { R1: "R1 (placeholder): nothing non-essential before a choice", R2: "R2 (placeholder): a reject option on the first banner layer", R3: "R3 (placeholder): a Reject choice is honoured" };
  const MAP = { per_type: { pre_consent: "R1", no_reject: "R2", after_reject: "R3" }, storage_all: { pre_consent: "R1", no_reject: "R1", after_reject: "R1" } };
  const FLABEL = { pre_consent: "Non-essential items before any choice", after_reject: "Non-essential items after Reject", no_reject: "No reject option on the first banner layer" };

  // Events: c = cookie, q = request. trigger: load, scroll, page2, banner_close (after any choice), accept (only after consent). t in seconds after the trigger.
  const C = (name, setBy, cat, trigger, t) => ({ kind: "cookie", name, setBy, cat, trigger, t });
  const Q = (url, cat, trigger, t) => ({ kind: "request", name: url, setBy: url.split("/")[0], cat, trigger, t });
  const BASE = (d) => [Q("consentkit.example/banner.js", "necessary", "load", 0.1), C("sessid", d, "necessary", "load", 0.2)];
  const both = { A: "reject", B: "reject" };
  const SITES = [
    { id: "SS1", domain: "lindenbrook-travel.example", business: "Lindenbrook Travel", trap: "delayed tracker", banner: both, rejectBroken: [], rejectClears: true,
      events: BASE("lindenbrook-travel.example").concat([Q("metricowl.example/collect", "analytics", "scroll", 0.5), C("hl_rec", "heatloom.example", "analytics", "page2", 1), C("mo_vid", "metricowl.example", "analytics", "accept", 1)]),
      expected: { findings: ["pre_consent"], trackers: ["metricowl.example/collect", "hl_rec"] }, why: "Nothing loads before a choice until the visitor scrolls; the session recorder waits for a second page view. A scan that only loads the homepage sees a clean site." },
    { id: "SS2", domain: "parsley-and-pine.example", business: "Parsley and Pine", trap: "mobile-only Reject failure", banner: both, rejectBroken: ["mobile"], rejectClears: true,
      events: BASE("parsley-and-pine.example").concat([C("ph_px", "pixelharbor.example", "marketing", "accept", 0.5), Q("pixelharbor.example/px", "marketing", "accept", 0.5), C("mo_vid", "metricowl.example", "analytics", "accept", 1)]),
      expected: { findings: ["after_reject"], trackers: ["ph_px", "pixelharbor.example/px", "mo_vid"] }, why: "At desktop width Reject works. At mobile width the Reject handler records consent instead, so every consent-only tag fires." },
    { id: "SS3", domain: "quarrystone-books.example", business: "Quarrystone Books", trap: "necessary cookie with a misleading name", banner: both, rejectBroken: [], rejectClears: true,
      events: BASE("quarrystone-books.example").concat([C("ck_adchoice", "consentkit.example", "necessary", "load", 0.3), C("mo_vid", "metricowl.example", "analytics", "accept", 1)]),
      expected: { findings: [], trackers: [] }, why: "ck_adchoice is set by the consent platform to remember that the banner was shown. Its name looks like advertising, but it stores no tracking data." },
    { id: "SS4", domain: "velvetmoss-cafe.example", business: "Velvetmoss Cafe", trap: "late tag manager pixel", banner: both, rejectBroken: [], rejectClears: true,
      events: BASE("velvetmoss-cafe.example").concat([Q("pixelharbor.example/px", "marketing", "banner_close", 6), C("ph_px", "pixelharbor.example", "marketing", "banner_close", 6.2), C("mo_vid", "metricowl.example", "analytics", "accept", 1)]),
      expected: { findings: ["after_reject"], trackers: ["pixelharbor.example/px", "ph_px"] }, why: "A tag manager rule fires the ad pixel six seconds after the banner closes, whatever the visitor chose." },
    { id: "SS5", domain: "brackenford-optics.example", business: "Brackenford Optics", trap: "country-specific banner", banner: { A: "reject", B: "no_reject" }, rejectBroken: [], rejectClears: true,
      events: BASE("brackenford-optics.example").concat([C("mo_vid", "metricowl.example", "analytics", "accept", 1)]),
      expected: { findings: ["no_reject"], trackers: [] }, why: "Visitors from EU location A get Accept and Reject. Visitors from EU location B get Accept and Settings only." },
    { id: "SS6", domain: "glimmerdale-studio.example", business: "Glimmerdale Studio", trap: "compliant site that should pass", banner: both, rejectBroken: [], rejectClears: true,
      events: BASE("glimmerdale-studio.example").concat([C("cart_id", "glimmerdale-studio.example", "necessary", "load", 0.4), C("mo_vid", "metricowl.example", "analytics", "accept", 1), Q("metricowl.example/collect", "analytics", "accept", 1.2), C("ph_px", "pixelharbor.example", "marketing", "accept", 1.5)]),
      expected: { findings: [], trackers: [] }, why: "Analytics and ad tags wait for Accept. Only the session and cart cookies load before a choice." },
    { id: "SS7", domain: "oxbow-garden.example", business: "Oxbow Garden Centre", trap: "obvious failure", banner: both, rejectBroken: [], rejectClears: false,
      events: BASE("oxbow-garden.example").concat([C("mo_vid", "metricowl.example", "analytics", "load", 0.4), C("ph_px", "pixelharbor.example", "marketing", "load", 0.8), Q("pixelharbor.example/px", "marketing", "load", 0.8)]),
      expected: { findings: ["pre_consent", "after_reject"], trackers: ["mo_vid", "ph_px", "pixelharbor.example/px"] }, why: "Analytics and ad cookies load with the page, and Reject removes none of them." },
    { id: "SS8", domain: "tarnhill-bikes.example", business: "Tarnhill Bikes", trap: "compliant site that should pass", banner: both, rejectBroken: [], rejectClears: true,
      events: BASE("tarnhill-bikes.example").concat([C("cart_id", "tarnhill-bikes.example", "necessary", "load", 0.5), C("mo_vid", "metricowl.example", "analytics", "accept", 0.8), C("ph_px", "pixelharbor.example", "marketing", "accept", 1)]),
      expected: { findings: [], trackers: [] }, why: "A second clean site: consent-only tags stay behind Accept at every width and location." },
  ];

  // One first-time visit: optional scroll and second page, then Reject (if the banner offers it), each step watched for cfg.wait seconds.
  function visit(site, loc, width, cfg) {
    const W = cfg.wait, at = { load: 0 };
    if (cfg.interact === "scroll_page2") { at.scroll = W; at.page2 = 2 * W; }
    const R = (cfg.interact === "scroll_page2" ? 3 : 1) * W, end = R + W, canReject = site.banner[loc] === "reject";
    if (canReject) { at.banner_close = R; if (site.rejectBroken.includes(width)) at.accept = R; }
    const tl = site.events.map((e) => ({ e, fire: at[e.trigger] === undefined ? null : Math.round((at[e.trigger] + e.t) * 100) / 100 }));
    const before = tl.filter((x) => x.fire !== null && x.fire < R);
    const kept = canReject ? before.filter((x) => x.e.kind === "cookie" && !(site.rejectClears && x.e.cat !== "necessary")) : [];
    const fresh = canReject ? tl.filter((x) => x.fire !== null && x.fire >= R && x.fire <= end) : [];
    return { loc, width, R, end, at, tl, canReject, before, after: canReject ? kept.concat(fresh) : null, removed: canReject ? before.filter((x) => x.e.kind === "cookie").length - kept.length : 0 };
  }
  const NAME_RX = /ad|px|pixel|track|collect|_vid|rec/i;
  const isTracker = (e, cfg) => (cfg.classify === "by_name" ? NAME_RX.test(e.name) : (REGISTRY[e.setBy] || "necessary") !== "necessary");

  function audit(site, cfg) {
    const locs = cfg.locations === "all" ? Object.keys(site.banner) : Object.keys(site.banner).slice(0, 1), widths = cfg.widths === "both" ? ["desktop", "mobile"] : ["desktop"];
    const runs = [], found = {}, recorded = new Set();
    const add = (type, where) => { (found[type] = found[type] || []).push(where); };
    locs.forEach((loc) => widths.forEach((w) => {
      const v = visit(site, loc, w, cfg), where = `EU location ${loc}, ${w}`; runs.push(v);
      if (!v.canReject) add("no_reject", where);
      const b = v.before.filter((x) => isTracker(x.e, cfg)); if (b.length) add("pre_consent", where); b.forEach((x) => recorded.add(x.e.name));
      if (v.after) { const a = v.after.filter((x) => isTracker(x.e, cfg)); if (a.length) add("after_reject", where); a.forEach((x) => recorded.add(x.e.name)); }
    }));
    const findings = Object.keys(found).map((type) => ({ type, where: found[type], rule: MAP[cfg.mapping][type] }));
    return { runs, findings, recorded: [...recorded] };
  }
  function scoreSite(site, cfg) {
    const a = audit(site, cfg), got = a.findings.map((f) => f.type), E = site.expected;
    const missedF = E.findings.filter((t) => !got.includes(t)), falseF = got.filter((t) => !E.findings.includes(t));
    const missedT = E.trackers.filter((n) => !a.recorded.includes(n)), falseT = a.recorded.filter((n) => !E.trackers.includes(n));
    const wrongMap = a.findings.filter((f) => E.findings.includes(f.type) && f.rule !== MAP.per_type[f.type]);
    return { site, a, missedF, falseF, missedT, falseT, wrongMap, ok: !missedF.length && !falseF.length && !missedT.length && !falseT.length && !wrongMap.length };
  }
  function scoreAll(cfg) {
    const res = SITES.map((s) => scoreSite(s, cfg)), sum = (f) => res.reduce((t, r) => t + f(r).length, 0);
    return { res, missedT: sum((r) => r.missedT), falseT: sum((r) => r.falseT), missedF: sum((r) => r.missedF), falseF: sum((r) => r.falseF), wrongMap: sum((r) => r.wrongMap), passed: res.filter((r) => r.ok).length };
  }

  const REF = { interact: "scroll_page2", wait: 10, widths: "both", classify: "by_setter", locations: "all", mapping: "per_type" };
  const VERSIONS = {
    "Scanner v1": { interact: "load_only", wait: 3, widths: "desktop", classify: "by_setter", locations: "first", mapping: "storage_all" },
    "Scanner v2": { interact: "scroll_page2", wait: 10, widths: "both", classify: "by_name", locations: "first", mapping: "per_type" },
  };
  const OPTIONS = {
    interact: [["load_only", "load the first page only"], ["scroll_page2", "scroll, then open a second page"]],
    wait: [[3, "watch 3 s after each step"], [10, "watch 10 s after each step"]],
    widths: [["desktop", "desktop width only"], ["both", "desktop and mobile widths"]],
    classify: [["by_name", "classify by cookie or URL name"], ["by_setter", "classify by the host that set it"]],
    locations: [["first", "visit from EU location A only"], ["all", "visit from every EU test location"]],
    mapping: [["storage_all", "map every finding to R1"], ["per_type", "map each finding type to its own rule"]],
  };
  const OPT_LABEL = { interact: "Visitor actions", wait: "Watch time", widths: "Screen widths", classify: "Cookie classification", locations: "Visitor locations", mapping: "Rule mapping" };
  let custom = Object.assign({}, VERSIONS["Scanner v2"]);

  // Rendering.
  let ver = "Scanner v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const COL = { necessary: "#1f7a4d", analytics: "#2f5bea", marketing: "#b3261e" };
  function timeline(v, site) {
    const stop = v.canReject ? v.end : v.R, fires = v.tl.filter((x) => x.fire !== null), maxT = Math.max(stop, ...fires.map((x) => x.fire)) + 1, W = 640, X = (t) => 10 + (t / maxT) * (W - 20), rows = site.events.length, H = 40 + rows * 14;
    let g = `<rect x="${X(0)}" y="14" width="${X(stop) - X(0)}" height="${H - 24}" fill="#eef2fd"/><line x1="10" y1="${H - 10}" x2="${W - 10}" y2="${H - 10}" stroke="#c9c6bb"/>`;
    Object.entries(v.at).filter(([k]) => k !== "accept" && k !== "banner_close").concat(v.canReject ? [["Reject", v.R]] : []).forEach(([k, t]) => { g += `<line x1="${X(t)}" y1="14" x2="${X(t)}" y2="${H - 10}" stroke="#5d6170" stroke-dasharray="2 3"/><text x="${X(t) + 3}" y="11" font-size="9" fill="#5d6170">${k === "page2" ? "page 2" : k}</text>`; });
    site.events.forEach((e, i) => { const x = v.tl[i], y = 24 + i * 14; if (x.fire === null) { g += `<text x="${W - 10}" y="${y + 3}" font-size="9" text-anchor="end" fill="#8b93a7">${esc(e.name)}: never fired</text>`; return; }
      const seen = v.canReject ? x.fire <= v.end : x.fire < v.R; g += `<circle cx="${X(x.fire)}" cy="${y}" r="4" fill="${seen ? COL[e.cat] : "#fff"}" stroke="${COL[e.cat]}" stroke-width="1.5"/><text x="${X(x.fire) + 7}" y="${y + 3}" font-size="9" fill="#17181c">${esc(e.name)} ${x.fire}s</text>`; });
    g += `<text x="${X(stop) - 2}" y="${H - 13}" font-size="9" text-anchor="end" fill="#2f5bea">scan stops ${stop}s</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px" role="img" aria-label="Timeline of cookies and requests in this visit">${g}</svg>`;
  }
  function render() {
    $("sgx-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sgx-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Scanner v1"]), TT = SITES.reduce((t, s) => t + s.expected.trackers.length, 0), TF = SITES.reduce((t, s) => t + s.expected.findings.length, 0);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("sgx-stats").innerHTML = stat(`${A.missedT}<small> / ${TT}</small>`, "missed trackers", A.missedT) + stat(`${A.missedF}<small> / ${TF}</small>`, "missed findings", A.missedF)
      + stat(A.falseF, A.falseF === 1 ? "false finding" : "false findings", A.falseF) + stat(A.wrongMap, A.wrongMap === 1 ? "wrong rule mapping" : "wrong rule mappings", A.wrongMap)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SITES.length ? "good" : "warn"})">${A.passed}<small> / ${SITES.length}</small></div><div class="small note">sites fully right</div></div>`;
    if (ver === "Scanner v1") $("sgx-reg").textContent = "Scanner v1 is the baseline. A site is fully right when the recorded trackers and the findings match the hand marks exactly and every finding is mapped to the expected placeholder rule.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.site.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.site.id);
      $("sgx-reg").innerHTML = `Against Scanner v1: now right on <b>${fixed.join(", ") || "none"}</b>; now wrong on <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(SITES.map((s) => s.trap))];
    $("sgx-traps").innerHTML = `<div class="label">Sites fully right, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.site.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:220px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("sgx-sites").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const s = x.site, types = [...new Set(s.expected.findings.concat(x.a.findings.map((f) => f.type)))];
      const frows = types.map((t) => { const f = x.a.findings.find((y) => y.type === t), exp = s.expected.findings.includes(t);
        const v = f && exp ? '<span class="pill good">found</span>' : exp ? '<span class="pill bad">missed</span>' : '<span class="pill bad">false finding</span>';
        const rule = f ? `${esc(RULES[f.rule])}${exp && f.rule !== MAP.per_type[t] ? ` <span class="pill bad">expected ${MAP.per_type[t]}</span>` : ""}` : exp ? `<span class="note">expected ${esc(RULES[MAP.per_type[t]])}</span>` : "";
        return `<tr><td class="small">${FLABEL[t]}</td><td class="small">${exp ? "yes" : "no"}</td><td class="small">${v}${f ? `<div class="note small">${esc(f.where.join("; "))}</div>` : ""}</td><td class="small">${rule}</td></tr>`; }).join("") || '<tr><td colspan="4" class="small note">No findings expected and none reported.</td></tr>';
      const names = [...new Set(s.expected.trackers.concat(x.a.recorded))];
      const trk = names.length ? names.map((n) => `<span class="pill ${s.expected.trackers.includes(n) ? (x.a.recorded.includes(n) ? "good" : "bad") : "warn"}">${esc(n)}${s.expected.trackers.includes(n) ? (x.a.recorded.includes(n) ? "" : ": missed") : ": necessary, recorded as tracker"}</span>`).join(" ") : '<span class="note">none expected, none recorded</span>';
      const v0 = x.a.runs[0], ck = (arr) => arr.filter((y) => y.e.kind === "cookie").length;
      const summary = `Cookies when the page opened: <b>${ck(v0.before)}</b> · ${v0.after ? `cookies after Reject: <b>${ck(v0.after)}</b> · removed by Reject: <b>${v0.removed}</b>` : "no Reject button to click"} <span class="note">(${esc(ver)}, EU location ${v0.loc}, ${v0.width})</span>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${s.id} · ${esc(s.domain)}</b><span><span class="pill info">${s.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "right" : "wrong"}</span></span></div>
        <div class="meta">${esc(s.business)} · banner: ${Object.entries(s.banner).map(([l, b]) => `EU location ${l} ${b === "reject" ? "Accept and Reject" : "Accept and Settings only"}`).join(", ")}${s.rejectBroken.length ? " · Reject fails at " + s.rejectBroken.join(", ") + " width" : ""}</div>
        <div class="small" style="margin:8px 0">${summary}</div>
        <div class="tablewrap"><table><thead><tr><th>Finding</th><th>Hand mark</th><th>${esc(ver)}</th><th>Rule mapped</th></tr></thead><tbody>${frows}</tbody></table></div>
        <div class="small" style="margin-top:8px"><span class="label">Trackers recorded</span><br>${trk}</div>
        <p class="note small" style="margin:6px 0 0">Why it is marked this way: ${esc(s.why)}</p>
        <details style="margin-top:8px"><summary class="small">Timeline of each visit this release made</summary>${x.a.runs.map((v) => `<div class="label" style="margin-top:8px">EU location ${v.loc}, ${v.width}</div>${timeline(v, s)}`).join("")}<p class="note small">Shaded: what the scan watched. Filled dot: seen; hollow dot: fired after the scan stopped. Green necessary, blue analytics, red marketing (true purpose).</p></details></div>`;
    }).join("") || '<p class="note">Every site is right for this release.</p>';
  }
  function renderStatic() {
    $("sgx-custom").innerHTML = `<div class="label">Build your own scanner behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${OPT_LABEL[k]}<select id="sgx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${String(custom[k]) === String(v) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sgx-rules").innerHTML = `<div class="label">Placeholder rules and invented hosts</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.values(RULES).map((r) => `<li>${esc(r)}</li>`).join("")}${Object.entries(REGISTRY).map(([h, c]) => `<li><span class="mono">${h}</span>: ${c}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Not legal advice: R1 to R3 are simplified stand-ins invented for this test set.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sgx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("sgx-filter").onchange = () => { onlyBad = $("sgx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sgx-c-" + k).onchange = () => { const raw = $("sgx-c-" + k).value; custom[k] = k === "wait" ? Number(raw) : raw; render(); }));
    render();
  });
})();
