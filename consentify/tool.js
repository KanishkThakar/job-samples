/* Pre-consent tracker detection test set (demo). Eight small invented client sites with trackers planted on purpose:
   a tag manager tag that loads after a delay, a heatmap that waits for a scroll, a pixel injected from inside a video
   iframe, analytics proxied through the site's own domain, a chat widget cookie set only on the second page view, a
   Consent Mode default that is granted for one region, and two clean sites (one with only strictly necessary
   cookies). Every site is marked with each tracker that fires before consent and when. Each scanner release is a set
   of crawl settings; the tool replays every site under those settings and reports missed trackers, false alarms and
   wrong Consent Mode results. Sites, vendors and hosts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const REGIONS = ["DE", "FR", "SE"];
  const DENIED = { analytics_storage: "denied", ad_storage: "denied" };
  // Each item: what the site loads, how it is triggered, and whether it fires before the visitor answers the banner.
  // Triggers: at (ms after load), scroll (% of page), iframe (inside an embedded frame), proxy (first-party path),
  // page (page view number), region (only for visitors in that region). Necessary items are not trackers.
  const SITES = [
    { id: "S1", site: "fernbrook-bakery.example", trap: "delayed tag", cm: { default: DENIED },
      items: [{ label: "Quillmetric analytics, loaded by the tag manager", req: "cdn.quillmetric.example/q.js", at: 4000, pre: true }] },
    { id: "S2", site: "harbourline-tours.example", trap: "scroll-triggered tag", cm: null,
      items: [{ label: "Glintmap heatmap", req: "rec.glintmap.example/session", at: 2600, scroll: 60, pre: true }] },
    { id: "S3", site: "pellow-ceramics.example", trap: "iframe pixel", cm: { default: DENIED },
      items: [{ label: "Adlumen pixel injected by the Vidnest player iframe", req: "px.adlumen.example/i.gif", at: 1200, iframe: "player.vidnest.example", pre: true }] },
    { id: "S4", site: "marrowgate-legal.example", trap: "first-party proxy", cm: { default: DENIED },
      items: [{ label: "Quillmetric analytics sent through the site's own /t/collect path", req: "marrowgate-legal.example/t/collect?qm_v=2&cid=9.41", at: 900, proxy: "qm_v=2", pre: true }] },
    { id: "S5", site: "tidewell-dental.example", trap: "second-page-view cookie", cm: { default: DENIED },
      items: [{ label: "Parlowire chat cookie pw_vid", req: "cookie pw_vid (widget.parlowire.example)", at: 700, page: 2, pre: true }] },
    { id: "S6", site: "kelpie-outdoor.example", trap: "regional Consent Mode default", cm: { default: DENIED, regions: { SE: { analytics_storage: "granted", ad_storage: "denied" } } },
      items: [{ label: "Quillmetric analytics with storage granted by default", req: "cdn.quillmetric.example/q.js", at: 1500, region: "SE", pre: true }] },
    { id: "S7", site: "brightlane-studio.example", trap: "clean site", cm: { default: DENIED },
      items: [{ label: "Quillmetric analytics, waits for a yes", req: "cdn.quillmetric.example/q.js", at: 300, pre: false }] },
    { id: "S8", site: "nettlefield-books.example", trap: "clean site", cm: { default: DENIED },
      items: [{ label: "Shop session cookie sid (strictly necessary)", req: "cookie sid (nettlefield-books.example)", at: 50, necessary: true, pre: true },
        { label: "Banner choice cookie (strictly necessary)", req: "cookie consent_choice (nettlefield-books.example)", at: 80, necessary: true, pre: true }] },
  ];
  const KNOWN_HOSTS = ["quillmetric.example", "glintmap.example", "adlumen.example", "parlowire.example"];

  const CORRECT = { wait: 10000, scroll: "full", iframes: "yes", proxy: "payload", pages: 2, regions: "all", necessary: "allowlist" };
  const OPTIONS = {
    wait: [[3000, "wait 3 s after load"], [10000, "wait 10 s after load"]],
    scroll: [["none", "do not scroll"], ["full", "scroll to the bottom"]],
    iframes: [["yes", "follow requests inside iframes"], ["no", "top frame only"]],
    proxy: [["host", "match known hosts only"], ["payload", "match hosts and request payloads"]],
    pages: [[1, "one page view"], [2, "two page views"]],
    regions: [["DE", "visit from DE only"], ["all", "visit from DE, FR and SE"]],
    necessary: [["allowlist", "skip strictly necessary cookies"], ["flag", "flag every cookie"]],
  };
  const LABEL = { wait: "Wait", scroll: "Scroll", iframes: "Iframes", proxy: "Proxy detection", pages: "Page views", regions: "Regions", necessary: "Necessary cookies" };
  const RELEASES = {
    "Release 1": { wait: 3000, scroll: "none", iframes: "yes", proxy: "host", pages: 1, regions: "DE", necessary: "allowlist" },
    "Release 2": { wait: 10000, scroll: "full", iframes: "no", proxy: "payload", pages: 2, regions: "all", necessary: "flag" },
  };

  // Would this crawl see the item fire before consent?
  function sees(it, cfg) {
    if (it.at > cfg.wait) return false;
    if (it.scroll && cfg.scroll !== "full") return false;
    if (it.iframe && cfg.iframes !== "yes") return false;
    if ((it.page || 1) > cfg.pages) return false;
    if (it.region && !(cfg.regions === "all" ? REGIONS : [cfg.regions]).includes(it.region)) return false;
    if (it.proxy) return cfg.proxy === "payload";
    return KNOWN_HOSTS.some((h) => it.req.includes(h)) || !!it.necessary;
  }
  function cmVerdict(cm, cfg) {
    if (!cm) return "no Consent Mode";
    const look = cfg.regions === "all" ? REGIONS : [cfg.regions], bad = [];
    look.forEach((r) => { const d = Object.assign({}, cm.default, (cm.regions || {})[r] || {}); if (d.analytics_storage === "granted" || d.ad_storage === "granted") bad.push(r); });
    return bad.length ? "granted by default in " + bad.join(", ") : "denied by default";
  }
  function when(it) {
    const p = [(it.at / 1000).toFixed(1) + " s after load"];
    if (it.scroll) p.push("at " + it.scroll + "% scroll");
    if (it.iframe) p.push("inside " + it.iframe);
    if (it.page) p.push("on page view " + it.page);
    if (it.region) p.push("for visitors in " + it.region);
    return p.join(", ");
  }
  function scan(S, cfg) {
    const found = S.items.filter((it) => it.pre && sees(it, cfg) && (!it.necessary || cfg.necessary === "flag"));
    const gold = S.items.filter((it) => it.pre && !it.necessary);
    const missed = gold.filter((it) => !found.includes(it)), falseAlarms = found.filter((it) => it.necessary);
    const cmGot = cmVerdict(S.cm, cfg), cmGold = cmVerdict(S.cm, CORRECT), cmWrong = cmGot !== cmGold;
    return { S, found, gold, missed, falseAlarms, cmGot, cmGold, cmWrong, ok: !missed.length && !falseAlarms.length && !cmWrong };
  }
  function scoreAll(cfg) {
    const res = SITES.map((S) => scan(S, cfg));
    const sum = (f) => res.reduce((n, r) => n + f(r), 0);
    return { res, missed: sum((r) => r.missed.length), falseAlarms: sum((r) => r.falseAlarms.length), cmWrong: sum((r) => (r.cmWrong ? 1 : 0)), passed: sum((r) => (r.ok ? 1 : 0)), goldTotal: sum((r) => r.gold.length) };
  }

  let ver = "Release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release 2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function timeline(r) {
    const W = 520, x = (ms) => 10 + (ms / 10000) * (W - 20);
    const dots = r.S.items.filter((it) => it.pre).map((it) => { const seen = r.found.includes(it), col = it.necessary ? (seen ? "#b4232a" : "#8a8f9c") : seen ? "#1d7a46" : "#b4232a";
      return `<circle cx="${x(it.at)}" cy="16" r="6" fill="${col}"><title>${esc(it.label)}</title></circle>`; }).join("");
    const waitLine = `<line x1="${x(cfgOf(ver).wait)}" x2="${x(cfgOf(ver).wait)}" y1="4" y2="28" stroke="#5d6170" stroke-dasharray="3 3"/>`;
    return `<svg viewBox="0 0 ${W} 40" width="100%" height="40" role="img" aria-label="Pre-consent timeline"><line x1="10" x2="${W - 10}" y1="16" y2="16" stroke="#d8d6cf"/>${waitLine}${dots}<text x="10" y="38" font-size="10" fill="#5d6170">0 s</text><text x="${W - 10}" y="38" font-size="10" text-anchor="end" fill="#5d6170">10 s</text></svg>`;
  }

  function render() {
    $("czv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("czv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = scoreAll(RELEASES["Release 1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("czv-stats").innerHTML = stat(A.missed, `missed trackers <span class="mono">(of ${A.goldTotal})</span>`) + stat(A.falseAlarms, "false alarms") + stat(A.cmWrong, "wrong Consent Mode results")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SITES.length ? "good" : "warn"})">${A.passed}<small> / ${SITES.length}</small></div><div class="small note">sites scanned right</div></div>`;
    if (ver === "Release 1") $("czv-reg").textContent = "Release 1 is the baseline. A site passes when the scan finds every tracker marked as firing before consent, flags nothing strictly necessary, and reads the Consent Mode defaults right for every region.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.S.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.S.id);
      $("czv-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("czv-sites").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const pills = x.ok ? '<span class="pill good">pass</span>' : [x.missed.length ? `<span class="pill bad">${x.missed.length} missed</span>` : "", x.falseAlarms.length ? `<span class="pill bad">${x.falseAlarms.length} false alarm${x.falseAlarms.length > 1 ? "s" : ""}</span>` : "", x.cmWrong ? '<span class="pill bad">wrong Consent Mode</span>' : ""].join(" ");
      const rows = x.S.items.map((it) => { const found = x.found.includes(it); let st;
        if (!it.pre) st = '<span class="pill info">fires after a yes</span>';
        else if (it.necessary) st = found ? '<span class="pill bad">flagged, false alarm</span>' : '<span class="pill good">not flagged</span>';
        else st = found ? '<span class="pill good">found</span>' : '<span class="pill bad">missed</span>';
        return `<tr><td>${esc(it.label)}<div class="mono small note">${esc(it.req)}</div></td><td class="small">${it.pre ? when(it) : "only after consent"}</td><td>${st}</td></tr>`; }).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${x.S.id} · <span class="mono">${esc(x.S.site)}</span></b><span><span class="pill info">${x.S.trap}</span> ${pills}</span></div>
        <div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>Planted item</th><th>Before consent, when</th><th>${esc(ver)}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="small" style="margin-top:6px">Consent Mode: marked <b>${esc(x.cmGold)}</b>; scan says <b style="color:var(--${x.cmWrong ? "bad" : "good"})">${esc(x.cmGot)}</b></div>${timeline(x)}</div>`;
    }).join("") || '<p class="note">Every site passes for this release.</p>';
  }
  function renderStatic() {
    $("czv-custom").innerHTML = `<div class="label">Build your own scanner settings</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="czv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${String(custom[k]) === String(v) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("czv-key").innerHTML = `<div class="label">How to read a site</div><p class="small" style="margin:4px 0">Each dot on a timeline is an item that fires before the visitor answers the banner. Green: the scan saw it. Red: a missed tracker, or a necessary cookie flagged by mistake. Grey: a necessary cookie correctly left alone. The dashed line is how long this release waits.</p><p class="small note" style="margin:4px 0 0">All sites, vendors and hosts are invented.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("czv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("czv-filter").onchange = () => { onlyBad = $("czv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("czv-c-" + k).onchange = () => { const v = $("czv-c-" + k).value; custom[k] = typeof OPTIONS[k][0][0] === "number" ? Number(v) : v; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { SITES, scoreAll, RELEASES, CORRECT };
})();
