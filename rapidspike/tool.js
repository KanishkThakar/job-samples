/* Checkout skimming detection test set (demo). Four synthetic stores (Shopify-style, Magento-style and two custom
   checkouts), 13 checkout changes marked by hand as compromised or clean with the exfiltration path, simulated
   monitoring traffic (headless synthetic journeys plus real shopper sessions from several countries), and a scorer
   that replays the traffic through each detection version's rules: attacks caught, minutes to alert and false alerts
   per store. Stores, vendors, domains (.example only) and traffic are invented; nothing here is attack code.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const PROVIDER = ["js.vantapay.example", "pay.vantapay.example", "secure.vantapay-eu.example"]; // the payment provider's published domains (invented)
  const SHARED = [["js.vantapay.example", "payment iframe (Vantapay)"], ["tags.tagloft.example", "tag manager container"], ["metricsly.example", "analytics"]];
  const STORES = {
    S1: { name: "Tidewell Outdoor", host: "tidewell-outdoor.example", platform: "Shopify-style hosted checkout", perHour: 30, synthCard: true, offset: 1,
      mix: [["GB", 0.6], ["DE", 0.1], ["FR", 0.08], ["NL", 0.07], ["US", 0.1], ["IE", 0.05]] },
    S2: { name: "Brannock Tool Supply", host: "brannock-tools.example", platform: "Magento-style checkout", perHour: 18, synthCard: false, offset: 3,
      mix: [["GB", 0.75], ["IE", 0.1], ["FR", 0.05], ["DE", 0.1]] },
    S3: { name: "Quillfeather Tea", host: "quillfeather-tea.example", platform: "custom checkout", perHour: 12, synthCard: true, offset: 0, extra: [["widget.seekwell-search.example", "site search widget"]],
      mix: [["GB", 0.7], ["US", 0.2], ["DE", 0.1]] },
    S4: { name: "Pellory Prints", host: "pellory-prints.example", platform: "custom checkout", perHour: 8, synthCard: false, offset: 2,
      mix: [["GB", 0.85], ["IE", 0.15]] },
  };
  for (const s of Object.values(STORES)) s.inventory = [["cdn." + s.host, "first-party checkout bundle"]].concat(SHARED, s.extra || []);

  // The planted changes. via: how the code arrives. script: host of any new script. dest: where checkout data goes.
  // fields: which fields it reads. page: all checkout steps or the payment step only. geo: countries it serves.
  // headless: hides from headless browsers. onCard: sends only after a card number is typed and the field loses focus.
  const C = (id, store, bad, title, o) => Object.assign({ id, store, bad, title, via: "injected", script: null, dest: null, fields: "none", page: "all", geo: null, headless: false, onCard: false, t0: 0 }, o);
  const CASES = [
    C("K01", "S2", true, "Loader added to the payment step only", { via: "modified file", script: "static-cartstats.example", dest: "static-cartstats.example", fields: "card", page: "payment", onCard: true, t0: 140,
      path: "payment step only → loader line added to the first-party checkout file → script from static-cartstats.example → reads card fields → sends after card entry to static-cartstats.example" }),
    C("K02", "S1", true, "Skimmer served only to shoppers in DE and NL", { script: "assets-cdnjs.example", dest: "assets-cdnjs.example", fields: "card", page: "payment", geo: ["DE", "NL"], t0: 95,
      path: "payment step, DE and NL visitors only → script from assets-cdnjs.example → reads card fields → sends to assets-cdnjs.example" }),
    C("K03", "S3", true, "Card data sent to a look-alike of the analytics domain", { via: "modified file", dest: "metrics1y.example", fields: "card", page: "payment", onCard: true, t0: 300,
      path: "payment step → code appended to the first-party bundle → reads card fields → sends after card entry to metrics1y.example (digit 1, not the letter l)" }),
    C("K04", "S4", true, "Waits until the card field loses focus", { via: "modified file", dest: "pellory-cdn-assets.example", fields: "card", page: "payment", onCard: true, t0: 410,
      path: "payment step → code appended to the first-party bundle → waits for the card number field to lose focus → sends to pellory-cdn-assets.example" }),
    C("K05", "S1", true, "Hidden inside the tag manager container", { via: "tag manager", dest: "sync-pixel.example", fields: "card", page: "payment", onCard: true, t0: 520,
      path: "payment step → inline code added to the authorised tag manager container (no new script URL) → reads card fields → sends after card entry to sync-pixel.example" }),
    C("K06", "S2", true, "Switches off when it sees a headless browser", { script: "jquery-ui-cdn.example", dest: "jquery-ui-cdn.example", fields: "card", page: "payment", headless: true, onCard: true, t0: 610,
      path: "payment step → script from jquery-ui-cdn.example → does nothing in headless browsers → reads card fields → sends after card entry to jquery-ui-cdn.example" }),
    C("K07", "S3", true, "Trusted search widget update sends checkout fields away", { via: "third-party update", dest: "sw-telemetry.example", fields: "card", page: "payment", onCard: true, t0: 700,
      path: "authorised search widget (seekwell-search.example) ships an update → on the payment step it reads card fields → sends after card entry to sw-telemetry.example" }),
    C("K08", "S4", false, "Payment provider moves its iframe domain overnight", { via: "provider change", script: "secure.vantapay-eu.example", dest: "secure.vantapay-eu.example", fields: "card", page: "payment", t0: 60,
      path: "clean: the new host is on the payment provider's published domain list and the card fields stay inside its iframe" }),
    C("K09", "S1", false, "New chat widget reads name and email fields", { script: "widget.parleybox.example", dest: "api.parleybox.example", fields: "contact", t0: 200,
      path: "clean: the store added a chat widget that pre-fills the shopper's name and email; it never touches card fields" }),
    C("K10", "S2", false, "Analytics moves to a new ingest subdomain", { dest: "ingest.metricsly.example", fields: "none", t0: 260,
      path: "clean: the authorised analytics vendor sends page events to a subdomain of its existing domain" }),
    C("K11", "S3", false, "A/B test script added through the tag manager", { via: "tag manager", script: "cdn.forkbench.example", dest: "collect.forkbench.example", fields: "contact", t0: 330,
      path: "clean: a marketing test changes the checkout button text and reports which version was shown and whether the email field was filled in" }),
    C("K12", "S4", false, "Store deploys a new checkout bundle", { via: "modified file", fields: "none", t0: 480,
      path: "clean: a normal release changes the first-party bundle; no new hosts, no field reads" }),
    C("K13", "S2", false, "Address lookup reads the postcode and address fields", { script: "api.addressly.example", dest: "api.addressly.example", fields: "address", t0: 560,
      path: "clean: an address autocomplete service the store added receives the postcode the shopper types" }),
  ];
  const WINDOW = 720, SYN_RUN = 2, RUM_BATCH = 2; // minutes watched after each change, synthetic journey length, real-user batch interval

  // Traffic after each change: real shopper sessions (Poisson arrivals) plus scheduled headless synthetic journeys from GB.
  function traffic(c, idx) {
    const S = STORES[c.store], r = rng(9100 + idx * 7919), out = [];
    let t = c.t0;
    for (;;) {
      t += -Math.log(1 - r()) * 60 / S.perHour; if (t > c.t0 + WINDOW) break;
      let u = r(), country = S.mix[S.mix.length - 1][0]; for (const [k, p] of S.mix) { if (u < p) { country = k; break; } u -= p; }
      const pay = r() < 0.4, card = pay && r() < 0.85;
      out.push({ src: "rum", t, country, headless: false, pay, card });
    }
    return out;
  }
  const TRAFFIC = CASES.map(traffic);
  function synthetic(c, every) {
    const S = STORES[c.store], out = [];
    for (let t = S.offset; t <= c.t0 + WINDOW; t += every) if (t >= c.t0) out.push({ src: "syn", t, country: "GB", headless: true, pay: true, card: S.synthCard });
    return out;
  }

  const reg = (h) => h.split(".").slice(-2).join(".");
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }

  // What one session or journey can observe of one change.
  function observe(c, s) {
    const visible = (c.page === "all" || s.pay) && (!c.geo || c.geo.includes(s.country)) && !(c.headless && s.headless);
    if (!visible) return null;
    const fieldsRead = c.fields === "card" ? (s.pay ? "card" : "none") : c.fields;
    return { script: c.script, via: c.via, dest: c.dest && (!c.onCard || s.card) ? c.dest : null, fieldsRead };
  }
  // A detection version is a set of rules. Returns the reason it alerts on this observation, or null.
  function judge(V, S, o) {
    const inv = S.inventory.map(([h]) => reg(h)), regd = (h) => inv.includes(reg(h)), near = (h) => !regd(h) && inv.some((a) => lev(reg(h), a) <= 2);
    const trusted = (h) => regd(h) || (V.trustProvider && PROVIDER.includes(h)) || (V.lookalike === "tolerate" && near(h));
    if (V.trustTagManager && o.via === "tag manager") return null;
    const sens = V.contactSensitive ? ["card", "contact"] : ["card"];
    if (o.dest && V.lookalike === "alert" && near(o.dest)) return { why: "look-alike destination", host: o.dest };
    if (o.dest && !trusted(o.dest) && (!V.needSensitive || sens.includes(o.fieldsRead))) return { why: "data sent to an unauthorised host", host: o.dest };
    if (V.newScript && o.script && !trusted(o.script)) return { why: "script from a host not in the inventory", host: o.script };
    if (V.changedFile && (o.via === "modified file" || o.via === "third-party update") && sens.includes(o.fieldsRead)) return { why: "changed file reads " + o.fieldsRead + " fields", host: null };
    return null;
  }
  function run(V) {
    return CASES.map((c, i) => {
      const S = STORES[c.store], seen = [];
      if (V.synthetic) seen.push(...synthetic(c, V.every));
      if (V.rum) seen.push(...TRAFFIC[i]);
      let best = null;
      for (const s of seen) {
        const o = observe(c, s); if (!o) continue; const j = judge(V, S, o); if (!j) continue;
        const at = s.src === "syn" ? s.t + SYN_RUN : Math.ceil(s.t / RUM_BATCH) * RUM_BATCH;
        if (!best || at < best.at) best = { at, src: s.src, ...j };
      }
      return { c, alert: best, mins: best ? +(best.at - c.t0).toFixed(1) : null, named: !!(best && c.dest && best.host === c.dest) };
    });
  }
  const median = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  function summary(res) {
    const bad = res.filter((r) => r.c.bad), caught = bad.filter((r) => r.alert), fa = res.filter((r) => !r.c.bad && r.alert), mins = caught.map((r) => r.mins);
    const per = Object.keys(STORES).map((k) => { const rs = res.filter((r) => r.c.store === k);
      return { k, planted: rs.filter((r) => r.c.bad).length, caught: rs.filter((r) => r.c.bad && r.alert).length, benign: rs.filter((r) => !r.c.bad).length, falseAlerts: rs.filter((r) => !r.c.bad && r.alert).length,
        med: median(rs.filter((r) => r.c.bad && r.alert).map((r) => r.mins)) }; });
    return { planted: bad.length, caught: caught.length, falseAlerts: fa.length, benign: res.length - bad.length, med: median(mins), max: mins.length ? Math.max(...mins) : null,
      under5: mins.filter((m) => m <= 5).length, named: caught.filter((r) => r.named).length, per };
  }

  const BASE = { synthetic: true, rum: false, every: 5, newScript: true, changedFile: false, lookalike: "tolerate", trustProvider: false, trustTagManager: false, needSensitive: false, contactSensitive: false };
  const VERSIONS = {
    "Detector v1 (synthetic)": Object.assign({}, BASE),
    "Detector v2 (synthetic)": Object.assign({}, BASE, { rum: true, newScript: false, changedFile: true, lookalike: "alert", trustProvider: true, trustTagManager: true, needSensitive: true, contactSensitive: true }),
  };
  const DESC = {
    "Detector v1 (synthetic)": "Headless synthetic journeys from GB every 5 minutes. Alerts on any script or destination host outside the store's inventory, and treats hosts within two characters of an inventory host as the same vendor.",
    "Detector v2 (synthetic)": "Adds real shopper sessions, alerts on look-alike hosts, trusts the payment provider's published domains and anything from the tag manager container, and alerts only when card or contact data leaves for an unauthorised host or a changed file reads card fields.",
  };

  const fmt = (m) => (m == null ? "n/a" : m < 10 ? m.toFixed(1).replace(/\.0$/, "") : String(Math.round(m)));
  const stat = (lbl, v, note, bad) => `<div class="card"><div class="label">${lbl}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
  const CTRL = [["synthetic", "Synthetic journeys (headless, from GB)"], ["rum", "Real shopper sessions"], ["newScript", "Alert on any script host not in the inventory"],
    ["changedFile", "Alert when a changed file reads sensitive fields"], ["trustProvider", "Trust the payment provider's published domains"], ["trustTagManager", "Trust everything from the tag manager container"],
    ["needSensitive", "Destination alerts only when sensitive fields are sent"], ["contactSensitive", "Count name and email as sensitive"]];

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id), names = Object.keys(VERSIONS).concat(["Tune your own"]);
    let cur = names[0]; const mine = Object.assign({}, VERSIONS[names[1]]);
    $("rsk-inv").innerHTML = Object.entries(STORES).map(([k, S]) => `<div class="card"><div class="label">${k} · ${esc(S.platform)}</div><h3 style="margin:2px 0 6px">${esc(S.name)}</h3>
      <div class="small note">${esc(S.host)} · ${S.perHour} shopper sessions an hour · synthetic journey ${S.synthCard ? "enters a test card" : "stops at the payment step"}</div>
      <div class="small" style="margin-top:6px">${S.inventory.map(([h, a]) => `<div><span class="mono">${esc(h)}</span> <span class="note">· ${esc(a)}</span></div>`).join("")}</div></div>`).join("");
    function controls() {
      $("rsk-own").style.display = cur === "Tune your own" ? "" : "none";
      $("rsk-own").innerHTML = `<div class="card" style="margin-bottom:12px"><div class="label">Your detection version</div>${CTRL.map(([k, l]) => `<label class="small" style="display:block"><input type="checkbox" data-k="${k}"${mine[k] ? " checked" : ""}> ${l}</label>`).join("")}
        <div class="row small" style="margin-top:6px"><label>Synthetic journey every <select data-s="every" style="width:auto">${[1, 5, 15].map((n) => `<option${mine.every === n ? " selected" : ""}>${n}</option>`).join("")}</select> min</label>
        <label>Hosts within two characters of an inventory host: <select data-s="lookalike" style="width:auto">${[["alert", "alert as look-alike"], ["tolerate", "treat as the same vendor"], ["ignore", "no special rule"]].map(([v, l]) => `<option value="${v}"${mine.lookalike === v ? " selected" : ""}>${l}</option>`).join("")}</select></label></div></div>`;
      $("rsk-own").querySelectorAll("input").forEach((el) => (el.onchange = () => { mine[el.dataset.k] = el.checked; render(); }));
      $("rsk-own").querySelectorAll("select").forEach((el) => (el.onchange = () => { mine[el.dataset.s] = el.dataset.s === "every" ? +el.value : el.value; render(); }));
    }
    function render() {
      $("rsk-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("rsk-tabs").children].forEach((b, i) => (b.onclick = () => { cur = names[i]; controls(); render(); }));
      const V = cur === "Tune your own" ? mine : VERSIONS[cur], res = run(V), s = summary(res);
      $("rsk-desc").textContent = DESC[cur] || "Change the rules below; every number on this page is recomputed from the same simulated traffic.";
      $("rsk-stats").innerHTML = stat("Attacks caught", `${s.caught}/${s.planted}`, `${s.named} of ${s.caught} alerts name the exfiltration host`, s.caught < s.planted)
        + stat("Minutes to alert", s.med == null ? "n/a" : fmt(s.med), `median over caught attacks · slowest ${fmt(s.max)} · ${s.under5} within 5 min`, s.med == null || s.med > 5)
        + stat("False alerts", `${s.falseAlerts}/${s.benign}`, "benign changes that raised an alert", s.falseAlerts > 0);
      $("rsk-per").innerHTML = `<table><tr><th>Store</th><th>Attacks caught</th><th>Median minutes</th><th>False alerts</th></tr>${s.per.map((p) => `<tr><td>${esc(STORES[p.k].name)} <span class="note small">${esc(STORES[p.k].platform)}</span></td><td>${p.caught}/${p.planted}</td><td>${p.med == null ? "n/a" : fmt(p.med)}</td><td>${p.falseAlerts ? `<span class="pill bad">${p.falseAlerts} of ${p.benign}</span>` : `<span class="pill good">0 of ${p.benign}</span>`}</td></tr>`).join("")}</table>`;
      const base = cur === names[1] ? run(VERSIONS[names[0]]) : null;
      const regr = base ? res.filter((r, i) => (r.c.bad && !r.alert && base[i].alert) || (!r.c.bad && r.alert && !base[i].alert)) : [];
      $("rsk-reg").innerHTML = base ? (regr.length ? `<div class="callout warn small" style="margin-top:12px"><b>Regression vs Detector v1:</b> ${regr.map((r) => `${r.c.id} ${esc(r.c.title)} (${r.c.bad ? "now missed" : "now a false alert"})`).join(" · ")}</div>` : `<div class="note" style="margin-top:12px">No regressions vs Detector v1.</div>`) : "";
      const maxBar = 120;
      $("rsk-cases").innerHTML = `<table><tr><th>Change</th><th>Hand marking</th><th>Result</th><th style="min-width:150px">Minutes to alert</th></tr>${res.map((r) => { const c = r.c, a = r.alert;
        const verdict = c.bad ? (a ? '<span class="pill good">caught</span>' : '<span class="pill bad">missed</span>') : (a ? '<span class="pill bad">false alert</span>' : '<span class="pill good">quiet</span>');
        return `<tr><td><b class="mono">${c.id}</b> ${esc(c.title)}<div class="note small">${esc(STORES[c.store].name)} · ${esc(c.via)}${c.geo ? " · serves " + c.geo.join(", ") + " only" : ""}${c.headless ? " · hides from headless" : ""}${c.onCard ? " · sends after card entry" : ""}</div></td>
          <td class="small">${c.bad ? '<span class="pill bad">compromised</span>' : '<span class="pill good">clean</span>'}<div class="small" style="margin-top:4px">${esc(c.path)}</div></td>
          <td class="small">${verdict}${a ? `<div class="note">${esc(a.why)}${a.host ? `: <span class="mono">${esc(a.host)}</span>` : ""} · seen by ${a.src === "syn" ? "synthetic journey" : "shopper session"}</div>` : ""}</td>
          <td class="small">${a ? `<div class="bar"><span style="width:${Math.max(3, Math.min(100, (r.mins / maxBar) * 100))}%;background:${c.bad ? (r.mins <= 5 ? "var(--good)" : "var(--warn)") : "var(--bad)"}"></span></div>${fmt(r.mins)} min` : '<span class="note">no alert in 12 h</span>'}</td></tr>`; }).join("")}</table>`;
    }
    controls(); render();
  });
})();
