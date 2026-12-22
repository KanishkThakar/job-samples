/* Document view analytics test set (demo). Nine simulated viewing sessions on an invented pitch deck shared as a
   unique link per recipient, with hard cases planted on purpose: a link forwarded to a partner who opens it on a phone,
   a tab hidden overnight, a tab left open with no input, a fast scroll through every page, an email security scanner
   that opens the link seconds after send, a deck re-uploaded with a new page inserted, and normal careful reads that
   should count cleanly. Each session is marked by hand with the true viewer and real reading time per page. Each
   analytics release is a set of behaviours; the script replays every session and reports wrong viewers, inflated
   read times, phantom views and time put on the wrong page. All people, emails and the deck are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function fmt(s) { s = Math.round(s); if (s < 60) return s + " s"; if (s < 3600) return Math.floor(s / 60) + " min " + (s % 60) + " s"; return Math.floor(s / 3600) + " h " + Math.floor((s % 3600) / 60) + " min"; }

  const DECK = "seed-round-deck.pdf";
  const VERS = {
    v1: ["Cover", "Problem", "Solution", "Market", "Product", "Traction", "Team", "Ask"],
    v2: ["Cover", "Problem", "Solution", "Market", "Product", "Pricing", "Traction", "Team", "Ask"],
  };
  const P = (t, n) => [t, "page", n];
  // events: [seconds since open, type, page number in the uploaded file]; openAfter = seconds from send to open
  const SESSIONS = [
    { id: "T1", what: "Careful read on a laptop", deck: "v1", owner: "mira.dalton@example.com", gate: "mira.dalton@example.com", device: "laptop", openAfter: 3600,
      ev: [P(0, 1), P(20, 2), P(55, 3), P(100, 4), P(160, 5), P(200, 6), P(260, 7), P(300, 8), [340, "close"]],
      hand: { viewer: "mira.dalton@example.com", phantom: false, secs: { Cover: 20, Problem: 35, Solution: 45, Market: 60, Product: 40, Traction: 60, Team: 40, Ask: 40 } } },
    { id: "T2", what: "Link forwarded to a partner, opened on a phone", deck: "v1", owner: "devan.rao@example.com", gate: "lio.partner@example.com", device: "phone", openAfter: 86400,
      ev: [P(0, 1), P(8, 2), P(30, 6), P(95, 7), [130, "close"]],
      hand: { viewer: "lio.partner@example.com", phantom: false, secs: { Cover: 8, Problem: 22, Traction: 65, Team: 35 } } },
    { id: "T3", what: "Tab hidden overnight, read again in the morning", deck: "v1", owner: "sana.ivers@example.com", gate: "sana.ivers@example.com", device: "laptop", openAfter: 1800,
      ev: [P(0, 1), P(15, 2), P(45, 3), [105, "hide"], [30105, "show"], [30125, "close"]],
      hand: { viewer: "sana.ivers@example.com", phantom: false, secs: { Cover: 15, Problem: 30, Solution: 80 } } },
    { id: "T4", what: "Tab left visible with no input for over an hour", deck: "v1", owner: "tomas.kerr@example.com", gate: "tomas.kerr@example.com", device: "laptop", openAfter: 7200,
      ev: [P(0, 1), P(25, 2), P(70, 6), [4270, "close"]],
      hand: { viewer: "tomas.kerr@example.com", phantom: false, secs: { Cover: 25, Problem: 45, Traction: 300 } } },
    { id: "T5", what: "Quick scroll that touches every page in eight seconds", deck: "v1", owner: "ines.vale@example.com", gate: "ines.vale@example.com", device: "laptop", openAfter: 900,
      ev: [P(0, 1), P(1, 2), P(2, 3), P(3, 4), P(4, 5), P(5, 6), P(6, 7), P(7, 8), [8, "close"]],
      hand: { viewer: "ines.vale@example.com", phantom: false, secs: {} } },
    { id: "T6", what: "Email security scanner opens the link before the person", deck: "v1", owner: "ravi.holm@example.com", gate: null, device: "unknown", openAfter: 4,
      ev: [P(0, 1), P(0.1, 2), P(0.2, 3), P(0.3, 4), P(0.4, 5), P(0.5, 6), P(0.6, 7), P(0.7, 8), [0.8, "close"]],
      hand: { viewer: null, phantom: true, secs: {} } },
    { id: "T7", what: "The same recipient reads it properly later", deck: "v1", owner: "ravi.holm@example.com", gate: "ravi.holm@example.com", device: "laptop", openAfter: 5400,
      ev: [P(0, 1), P(12, 4), P(70, 8), [100, "close"]],
      hand: { viewer: "ravi.holm@example.com", phantom: false, secs: { Cover: 12, Market: 58, Ask: 30 } } },
    { id: "T8", what: "Deck re-uploaded with a Pricing page inserted at page 6", deck: "v2", owner: "noor.besh@example.com", gate: "noor.besh@example.com", device: "laptop", openAfter: 2400,
      ev: [P(0, 1), P(10, 6), P(100, 7), P(150, 9), [175, "close"]],
      hand: { viewer: "noor.besh@example.com", phantom: false, secs: { Cover: 10, Pricing: 90, Traction: 50, Ask: 25 } } },
    { id: "T9", what: "Careful read on a phone", deck: "v1", owner: "keli.marsh@example.com", gate: "keli.marsh@example.com", device: "phone", openAfter: 600,
      ev: [P(0, 1), P(14, 2), P(40, 3), P(95, 4), [150, "close"]],
      hand: { viewer: "keli.marsh@example.com", phantom: false, secs: { Cover: 14, Problem: 26, Solution: 55, Market: 55 } } },
  ];

  const OPTIONS = {
    viewer: [["owner", "Credit the person the link was sent to"], ["gate", "Credit the email captured on first view"]],
    idle: [["raw", "Count all time between events"], ["visible", "Count only while the tab is visible"], ["cap", "Visible only, at most 300 s with no input"]],
    fast: [["all", "Every page shown counts as read"], ["min2", "A page counts only after 2 s on screen"]],
    scanner: [["count", "Count every open"], ["filter", "Drop opens within 30 s of send that flip every page in 2 s"]],
    pages: [["number", "Map page numbers to the first upload"], ["id", "Map page numbers to the version that was viewed"]],
  };
  const LABEL = { viewer: "Viewer", idle: "Idle time", fast: "Fast scrolls", scanner: "Scanner opens", pages: "Re-uploaded decks" };
  const RELEASES = {
    "Release 1": { viewer: "owner", idle: "raw", fast: "all", scanner: "count", pages: "id" },
    "Release 2": { viewer: "gate", idle: "visible", fast: "min2", scanner: "filter", pages: "number" },
  };
  const custom = { viewer: "gate", idle: "cap", fast: "min2", scanner: "filter", pages: "id" };
  const PROB = { viewer: "wrong viewer", phantom: "phantom view", lost: "real view dropped", inflated: "inflated read time", page: "time on the wrong page", read: "wrong pages read" };

  function analyse(s, cfg) {
    const scanner = s.openAfter <= 30 && s.ev.filter((e) => e[1] === "page").every((e) => e[0] <= 2);
    if (cfg.scanner === "filter" && scanner) return { counted: false, viewer: null, secs: {}, read: [] };
    const secs = {};
    let page = null, visible = true;
    for (let i = 0; i < s.ev.length - 1; i++) {
      const [t, type, n] = s.ev[i];
      if (type === "page") page = n; else if (type === "hide") visible = false; else if (type === "show") visible = true;
      let d = s.ev[i + 1][0] - t;
      if (cfg.idle !== "raw" && !visible) d = 0;
      if (cfg.idle === "cap") d = Math.min(d, 300);
      if (page === null || d <= 0) continue;
      const title = (cfg.pages === "id" ? VERS[s.deck] : VERS.v1)[page - 1] || "page " + page;
      secs[title] = (secs[title] || 0) + d;
    }
    if (cfg.fast === "min2") Object.keys(secs).forEach((k) => { if (secs[k] < 2) delete secs[k]; });
    Object.keys(secs).forEach((k) => (secs[k] = Math.round(secs[k] * 10) / 10));
    return { counted: true, viewer: cfg.viewer === "gate" ? s.gate || s.owner : s.owner, secs, read: Object.keys(secs) };
  }
  const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  function score(s, cfg) {
    const g = analyse(s, cfg), h = s.hand, probs = [];
    if (h.phantom) { if (g.counted) probs.push("phantom"); }
    else if (!g.counted) probs.push("lost");
    else {
      if (g.viewer !== h.viewer) probs.push("viewer");
      if (total(g.secs) > total(h.secs) + 3) probs.push("inflated");
      else if ([...new Set([...Object.keys(g.secs), ...Object.keys(h.secs)])].some((k) => Math.abs((g.secs[k] || 0) - (h.secs[k] || 0)) > 3)) probs.push("page");
      const hr = Object.keys(h.secs).sort().join("|"), gr = g.read.slice().sort().join("|");
      if (hr !== gr && !probs.includes("page")) probs.push("read");
    }
    return { s, g, probs, ok: !probs.length };
  }
  function run(cfg) {
    const res = SESSIONS.map((s) => score(s, cfg)), n = (k) => res.filter((r) => r.probs.includes(k)).length;
    return { res, pass: res.filter((r) => r.ok).length, viewer: n("viewer"), inflated: n("inflated"), phantom: n("phantom"), page: n("page") };
  }

  function bars(r) {
    const h = r.s.hand.secs, g = r.g.secs, keys = [...new Set([...VERS[r.s.deck], ...Object.keys(g)])].filter((k) => h[k] || g[k]);
    if (!keys.length) return '<p class="note small">No reading time, true or reported.</p>';
    const max = Math.max(...keys.map((k) => Math.max(h[k] || 0, g[k] || 0)));
    return keys.map((k) => { const a = h[k] || 0, b = g[k] || 0, bad = Math.abs(a - b) > 3;
      return `<div class="row small" style="gap:8px;margin:3px 0;flex-wrap:nowrap"><span style="width:70px;flex:none">${esc(k)}</span><div style="flex:1;min-width:0"><div class="bar" style="height:6px;margin-bottom:2px"><span style="width:${(100 * a) / max}%;background:#9aa0a6"></span></div><div class="bar" style="height:6px"><span style="width:${(100 * b) / max}%;background:var(--${bad ? "bad" : "good"})"></span></div></div><span class="mono" style="width:150px;flex:none;text-align:right">${fmt(a)} / ${fmt(b)}</span></div>`; }).join("");
  }
  let ver = "Release 1", onlyBad = false;
  function render() {
    const cfg = ver === "Custom" ? custom : RELEASES[ver];
    $("tdz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tdz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = run(cfg), base = run(RELEASES["Release 1"]);
    $("tdz-stats").innerHTML = [["Sessions right", `${A.pass}<small> / ${SESSIONS.length}</small>`], ["Wrong viewers", String(A.viewer)], ["Inflated read times", String(A.inflated)], ["Phantom views", String(A.phantom)]]
      .map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const reg = A.res.filter((r, i) => !r.ok && base.res[i].ok).map((r) => r.s.id);
    $("tdz-reg").textContent = ver === "Release 1" ? "Release 1 is the baseline for regressions." : reg.length ? `Sessions right on Release 1 and wrong here: ${reg.join(", ")}.` : "No session that was right on Release 1 is wrong here.";
    $("tdz-list").innerHTML = A.res.filter((r) => !onlyBad || !r.ok).map((r) => {
      const s = r.s, pills = r.ok ? '<span class="pill good">matches the hand marks</span>' : r.probs.map((p) => `<span class="pill bad">${PROB[p]}</span>`).join(" ");
      const evs = s.ev.map((e) => (e[1] === "page" ? `${e[0]} s p${e[2]}` : `${e[0]} s ${e[1]}`)).join(" · ");
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${s.id} · ${esc(s.what)}</b><span>${pills}</span></div>
        <div class="meta">${DECK} (${s.deck === "v2" ? "re-uploaded, 9 pages" : "first upload, 8 pages"}) · link sent to ${esc(s.owner)} · email at gate: ${esc(s.gate || "none")} · ${s.device} · opened ${fmt(s.openAfter)} after send</div>
        <div class="tdz-grid" style="margin-top:8px"><div style="min-width:0"><div class="label">Events</div><div class="mono small" style="overflow-wrap:anywhere">${evs}</div>
        <div class="small" style="margin-top:8px"><b>True viewer:</b> ${esc(s.hand.phantom ? "none (scanner, no person)" : s.hand.viewer)}<br><b>${esc(ver)} reports:</b> ${r.g.counted ? esc(r.g.viewer) + ", " + fmt(total(r.g.secs)) + " read, " + r.g.read.length + " pages read" : "no view counted"}</div></div>
        <div style="min-width:0"><div class="label">Seconds per page: true (grey) / reported</div>${bars(r)}</div></div></div>`;
    }).join("") || '<p class="note">Every session matches the hand marks for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("tdz-custom").innerHTML = `<div class="label">Build your own analytics behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tdz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tdz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tdz-filter").onchange = () => { onlyBad = $("tdz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("tdz-c-" + k).onchange = () => { custom[k] = $("tdz-c-" + k).value; render(); }));
    render();
  });
})();
