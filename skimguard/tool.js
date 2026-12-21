/* Card reader wireless scan test set (demo). Nine recorded guided inspections from invented stores, each a set of
   per-reader scans (three sweeps per reader) with the device names and signal strengths the phone reported, and hard
   cases planted on purpose: a crowded counter with a dozen everyday devices, a vehicle passing a pump, the same device
   reported differently by an older Android phone and an iPhone, a check done offline that syncs hours later, and two
   neighbouring stores in one arcade that hear each other, plus clean scans that should pass quietly. Every session is
   marked by hand with the readers that should be flagged and the inspection log entry it should produce. Each app
   build is a set of detection and logging behaviours; the tool runs every build through the set and reports false
   alerts, missed devices and log entries with the wrong store or time. Stores, device names, watch list, readings
   and the decision rule are invented placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Invented watch list of device names, and invented stores.
  const WATCH = ["VANTA-LINK", "KESTREL-9", "ORBIT-T2"];
  const STORES = { "ST-9101": "Pebblewick Pantry", "ST-9102": "Marrowby Grocers", "ST-9103": "Corvellan Fuel 7", "ST-9104": "Fennick Quickstop", "ST-9105": "Brindlecove Fuel Stop",
    "ST-9106": "Ashlowe Corner Store", "ST-9107": "Thistlebank Market (Fernhollow Arcade, unit 14)", "ST-9108": "Glimmerton Snacks (Fernhollow Arcade, unit 15)", "ST-9109": "Quillby Mart" };
  const DUE = "09:00"; // invented: the daily check is due before opening
  const RULES = ["A device is a match when its reported name equals a watch-list name after ignoring case, spaces, hyphens and underscores.",
    "A match counts only if the reader's scan heard it in at least 2 of its 3 sweeps, with a peak signal of -70 dBm or stronger.",
    "Flag only the one reader whose scan heard that device strongest; other readers in the same inspection pass.",
    "The log entry belongs to the store chosen at the start of the inspection and carries the time the check was done, not the time it synced."];

  // Sessions. dev(addr, name, {reader: [sweep1, sweep2, sweep3]}); null = not heard in that sweep. exp is marked by hand.
  const dev = (addr, name, rssi) => ({ addr, name, rssi });
  function crowd(readers, names, seed) {
    const r = rng(seed);
    return names.map((n, i) => { const rs = {}; const a = readers[Math.floor(r() * readers.length)]; let b = readers[Math.floor(r() * readers.length)]; if (b === a) b = readers[(readers.indexOf(a) + 1) % readers.length];
      [[a, -48], [b, -64]].forEach(([rd, base]) => (rs[rd] = [0, 1, 2].map(() => (r() < 0.15 ? null : base - Math.floor(r() * 12)))));
      return dev("dev-" + (0x7a10 + i * 7).toString(16).toUpperCase(), n, rs); });
  }
  const L = (n) => Array.from({ length: n }, (_, i) => "Lane " + (i + 1));
  const SESS = [
    { id: "K1", trap: "clean scan", store: "ST-9101", gps: "ST-9101", phone: "iPhone", checkedAt: "07:55", syncedAt: "07:55", readers: ["Lane 1", "Lane 2", "Spare 1"],
      devices: [dev("dev-11C4", "Till Printer 2", { "Lane 1": [-60, -62, -61], "Lane 2": [-74, -73, null] }), dev("dev-11D9", "Headset 14", { "Lane 2": [-70, -72, null] })],
      exp: { flag: [], store: "ST-9101", time: "07:55" } },
    { id: "K2", trap: "crowded counter", store: "ST-9102", gps: "ST-9102", phone: "iPad", checkedAt: "06:48", syncedAt: "06:48", readers: [...L(4), "Self-checkout 1"],
      devices: crowd([...L(4), "Self-checkout 1"], ["Counter Printer 1", "Counter Printer 2", "Label Printer", "Headset 03", "Headset 07", "Headset 11", "Headset 12", "Scanner Gun 2", "Staff Tablet 4", "Kiosk Speaker", "Price Checker 1"], 9102)
        .concat([dev("dev-7B02", "Vanta Linkbuds", { "Lane 3": [-52, -54, -53], "Lane 4": [-66, -65, -68] })]),
      exp: { flag: [], store: "ST-9102", time: "06:48" } },
    { id: "K3", trap: "nearby vehicle", store: "ST-9103", gps: "ST-9103", phone: "iPhone", checkedAt: "06:20", syncedAt: "06:20", readers: ["Pump 1", "Pump 2", "Pump 3", "Pump 4"],
      devices: [dev("dev-3A71", "Pump Display 3", { "Pump 3": [-58, -59, -57] }), dev("dev-3C05", "ORBIT-T2", { "Pump 3": [null, -58, null], "Pump 4": [null, -74, null] })],
      exp: { flag: [], store: "ST-9103", time: "06:20" } },
    { id: "K4", trap: "older Android phone", store: "ST-9104", gps: "ST-9104", phone: "older Android phone", checkedAt: "08:05", syncedAt: "08:06", readers: ["Lane 1", "Lane 2", "Lane 3"],
      devices: [dev("dev-4E10", "", { "Lane 1": [-62, -63, -60] }), dev("dev-4E2B", "vanta_link ", { "Lane 1": [-81, -83, null], "Lane 2": [-55, -57, -54], "Lane 3": [-66, -64, -67] }), dev("dev-4E3F", "", { "Lane 3": [-69, null, -71] })],
      exp: { flag: ["Lane 2"], store: "ST-9104", time: "08:05" } },
    { id: "K5", trap: "same device on iPhone", store: "ST-9105", gps: "ST-9105", phone: "iPhone", checkedAt: "06:35", syncedAt: "06:35", readers: ["Pump 4", "Pump 5", "Pump 6"],
      devices: [dev("dev-5A90", "VANTA-LINK", { "Pump 4": [-49, -51, -50], "Pump 5": [-63, -61, -65], "Pump 6": [-78, -80, -79] }), dev("dev-5AB2", "Fuel Kiosk Tablet", { "Pump 6": [-57, -56, -58] })],
      exp: { flag: ["Pump 4"], store: "ST-9105", time: "06:35" } },
    { id: "K6", trap: "offline check synced late", store: "ST-9106", gps: "ST-9106", phone: "older Android phone", checkedAt: "07:42", syncedAt: "13:15", offline: true, readers: ["Lane 1", "Lane 2"],
      devices: [dev("dev-6D01", "", { "Lane 1": [-67, -66, -69] }), dev("dev-6D1C", "Back Office Printer", { "Lane 2": [-77, -79, -78] })],
      exp: { flag: [], store: "ST-9106", time: "07:42" } },
    { id: "K7", trap: "neighbouring store", store: "ST-9107", gps: "ST-9108", phone: "iPhone", checkedAt: "08:12", syncedAt: "08:12", readers: ["Lane 1", "Lane 2"],
      devices: [dev("dev-8F44", "KESTREL-9", { "Lane 1": [-83, -82, -84], "Lane 2": [-86, -85, null] }), dev("dev-7C10", "Arcade Music Box", { "Lane 1": [-71, -70, -72], "Lane 2": [-65, -66, -64] })],
      exp: { flag: [], store: "ST-9107", time: "08:12" } },
    { id: "K8", trap: "neighbouring store", store: "ST-9108", gps: "ST-9108", phone: "iPhone", checkedAt: "08:31", syncedAt: "08:31", readers: ["Counter 1", "Counter 2"],
      devices: [dev("dev-8F44", "KESTREL-9", { "Counter 1": [-61, -60, -62], "Counter 2": [-71, -73, -72] }), dev("dev-7C10", "Arcade Music Box", { "Counter 2": [-68, -69, -67] })],
      exp: { flag: ["Counter 1"], store: "ST-9108", time: "08:31" } },
    { id: "K9", trap: "clean scan", store: "ST-9109", gps: "ST-9109", phone: "older Android phone", checkedAt: "08:10", syncedAt: "08:10", readers: ["Lane 1", "Lane 2", "Spare 1"],
      devices: [dev("dev-9B07", "", { "Lane 1": [-59, -61, -60], "Lane 2": [-72, null, -73] }), dev("dev-9B1A", "", { "Spare 1": [-64, -66, -65] })],
      exp: { flag: [], store: "ST-9109", time: "08:10" } },
  ];

  // App builds: detection and logging behaviours. Custom lets you pick each one.
  const OPTIONS = {
    match: [["exact", "exact text as reported"], ["contains", "watch name appears inside the name"], ["norm", "equal after ignoring case, spaces, - and _"]],
    persist: [["1", "heard in 1 sweep"], ["2", "heard in 2 of 3 sweeps"]],
    threshold: [["-90", "-90 dBm or stronger"], ["-70", "-70 dBm or stronger"]],
    pick: [["all", "every reader that heard it"], ["strongest", "only the reader that heard it strongest"]],
    logTime: [["sync", "time it synced"], ["check", "time the check was done"]],
    logStore: [["nearest", "store nearest the phone's location"], ["selected", "store chosen at the start"]],
  };
  const LABEL = { match: "Name match", persist: "Sweeps needed", threshold: "Signal needed", pick: "Readers flagged", logTime: "Log time", logStore: "Log store" };
  const VERSIONS = {
    "Build A": { match: "exact", persist: "1", threshold: "-90", pick: "all", logTime: "sync", logStore: "nearest" },
    "Build B": { match: "contains", persist: "2", threshold: "-70", pick: "strongest", logTime: "check", logStore: "selected" },
  };
  const custom = Object.assign({}, VERSIONS["Build A"]);

  const norm = (s) => s.toUpperCase().replace(/[\s_-]/g, "");
  const matchOf = (name, how) => (name === "" ? null : WATCH.find((w) => (how === "exact" ? name === w : how === "contains" ? norm(name).includes(norm(w)) : norm(name) === norm(w))) || null);
  function decide(X, cfg) {
    const persist = Number(cfg.persist), thr = Number(cfg.threshold), hits = [];
    for (const d of X.devices) {
      const w = matchOf(d.name, cfg.match);
      if (!w) continue;
      const ok = X.readers.map((r) => { const s = (d.rssi[r] || []).filter((v) => v !== null); return { r, heard: s.length, peak: s.length ? Math.max(...s) : null }; })
        .filter((p) => p.heard >= persist && p.peak >= thr);
      if (!ok.length) continue;
      const chosen = cfg.pick === "all" ? ok : [ok.reduce((a, b) => (b.peak > a.peak ? b : a))];
      chosen.forEach((p) => hits.push({ reader: p.r, addr: d.addr, name: d.name, watch: w, peak: p.peak, heard: p.heard }));
    }
    const flag = X.readers.filter((r) => hits.some((h) => h.reader === r));
    return { flag, hits, store: cfg.logStore === "selected" ? X.store : X.gps, time: cfg.logTime === "check" ? X.checkedAt : X.syncedAt };
  }
  function scoreAll(cfg) {
    const res = SESS.map((X) => {
      const o = decide(X, cfg);
      const falseAlerts = o.flag.filter((r) => !X.exp.flag.includes(r)), missed = X.exp.flag.filter((r) => !o.flag.includes(r));
      const wrongStore = o.store !== X.exp.store, wrongTime = o.time !== X.exp.time;
      return { X, o, falseAlerts, missed, wrongStore, wrongTime, ok: !falseAlerts.length && !missed.length && !wrongStore && !wrongTime };
    });
    const sum = (f) => res.reduce((t, x) => t + f(x), 0);
    return { res, falseAlerts: sum((x) => x.falseAlerts.length), missed: sum((x) => x.missed.length), wrongStore: sum((x) => (x.wrongStore ? 1 : 0)), wrongTime: sum((x) => (x.wrongTime ? 1 : 0)), passed: res.filter((x) => x.ok).length };
  }
  // Group view: which stores have an on-time check in the log this build wrote.
  function storeView(A) {
    return Object.keys(STORES).map((id) => {
      const es = A.res.filter((x) => x.o.store === id);
      const st = !es.length ? "missed" : es.some((x) => x.o.time < DUE) ? "checked on time" : "checked late";
      return { id, st, n: es.length };
    });
  }

  // Rendering.
  let ver = "Build A", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const nm = (s) => (s === "" ? '<span class="note">(no name)</span>' : `<span class="mono">${esc(s)}</span>`);
  function heat(X, o) {
    const head = `<tr><th>Device as reported</th>${X.readers.map((r) => `<th>${esc(r)}</th>`).join("")}</tr>`;
    const rows = X.devices.map((d) => `<tr><td class="small">${nm(d.name)}<div class="note mono">${esc(d.addr)}</div></td>${X.readers.map((r) => {
      const s = d.rssi[r], hit = o.hits.some((h) => h.addr === d.addr && h.reader === r);
      const heard = s ? s.filter((v) => v !== null) : [];
      if (!heard.length) return '<td class="small note">none</td>';
      const pk = Math.max(...heard), a = Math.max(0.08, Math.min(0.85, (pk + 95) / 55));
      return `<td class="small mono" style="background:rgba(47,91,234,${a.toFixed(2)});color:${a > 0.5 ? "#fff" : "#17181c"};${hit ? "outline:3px solid #b3261e;outline-offset:-3px" : ""}">${pk} dBm<div style="font-size:11px">${heard.length}/3 sweeps</div></td>`;
    }).join("")}</tr>`).join("");
    return `<div class="tablewrap"><table>${head}${rows}</table></div>`;
  }
  function render() {
    $("sgz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sgz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = ver === "Build A" ? null : scoreAll(VERSIONS["Build A"]);
    const stat = (v, l, tone) => `<div class="card"><div class="stat" style="color:var(--${tone})">${v}</div><div class="small note">${l}</div></div>`;
    $("sgz-stats").innerHTML = stat(`${A.passed}<small> / ${SESS.length}</small>`, "inspections fully right", A.passed === SESS.length ? "good" : "warn")
      + stat(A.falseAlerts, A.falseAlerts === 1 ? "false alert (reader flagged)" : "false alerts (readers flagged)", A.falseAlerts ? "bad" : "good")
      + stat(A.missed, A.missed === 1 ? "missed device" : "missed devices", A.missed ? "bad" : "good")
      + stat(A.wrongStore + A.wrongTime, `log entries with the wrong store (${A.wrongStore}) or time (${A.wrongTime})`, A.wrongStore + A.wrongTime ? "bad" : "good");
    if (!base) $("sgz-reg").textContent = "Build A is the baseline. An inspection is right when the flagged readers and the log entry both match the hand-marked result.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.X.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.X.id);
      $("sgz-reg").innerHTML = `Against Build A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("sgz-log").innerHTML = `<div class="label">Inspection log this build writes</div><div class="tablewrap"><table><thead><tr><th>Session</th><th>Store</th><th>Time</th><th>Result</th></tr></thead><tbody>${A.res.map((x) =>
      `<tr><td class="small mono">${x.X.id}</td><td class="small">${esc(STORES[x.o.store])}${x.wrongStore ? ' <span class="pill bad">wrong store</span>' : ""}</td><td class="small mono">${x.o.time}${x.wrongTime ? ' <span class="pill bad">wrong time</span>' : ""}</td><td class="small">${x.o.flag.length ? '<span class="pill bad">flag ' + esc(x.o.flag.join(", ")) + "</span>" : '<span class="pill good">pass</span>'}</td></tr>`).join("")}</tbody></table></div>`;
    $("sgz-group").innerHTML = `<div class="label">Stores checked before ${DUE}, as the group view would show them</div>` + storeView(A).map((s) =>
      `<div class="row small" style="justify-content:space-between;margin:3px 0"><span>${esc(STORES[s.id])}</span><span class="pill ${s.st === "checked on time" ? "good" : s.st === "missed" ? "bad" : "warn"}">${s.st}${s.n > 1 ? " (" + s.n + " entries)" : ""}</span></div>`).join("");
    $("sgz-sessions").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const X = x.X, pills = [x.falseAlerts.length ? `<span class="pill bad">false alert: ${esc(x.falseAlerts.join(", "))}</span>` : "", x.missed.length ? `<span class="pill bad">missed: ${esc(x.missed.join(", "))}</span>` : "",
        x.wrongStore ? '<span class="pill bad">wrong store</span>' : "", x.wrongTime ? '<span class="pill bad">wrong time</span>' : "", x.ok ? '<span class="pill good">matches hand-marked result</span>' : ""].join(" ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${X.id} · ${esc(STORES[X.store])}</b><span><span class="pill info">${X.trap}</span> ${pills}</span></div>
        <div class="meta">Scanned on an ${esc(X.phone)} · check done ${X.checkedAt} · synced ${X.syncedAt}${X.offline ? " (done offline)" : ""} · phone location nearest to ${esc(STORES[X.gps])} · ${X.devices.length} devices heard</div>
        <div style="margin-top:8px">${heat(X, x.o)}</div>
        <div class="grid2 small" style="margin-top:8px"><div><b>This build:</b> ${x.o.flag.length ? "flag " + esc(x.o.flag.join(", ")) : "pass"}; log ${esc(STORES[x.o.store])} at ${x.o.time}</div><div><b>Hand-marked:</b> ${X.exp.flag.length ? "flag " + esc(X.exp.flag.join(", ")) : "pass"}; log ${esc(STORES[X.exp.store])} at ${X.exp.time}</div></div></div>`;
    }).join("") || '<p class="note">Every inspection matches the hand-marked result for this build.</p>';
  }
  function renderStatic() {
    $("sgz-custom").innerHTML = `<div class="label">Build your own detection and logging behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sgz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sgz-rules").innerHTML = `<div class="label">Decision rule used for the hand marking</div><p class="small" style="margin:0 0 6px">Watch list (invented names): <span class="mono">${WATCH.join(", ")}</span></p><ol class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ol><p class="note" style="margin:8px 0 0">An invented placeholder rule over invented readings, for testing detection decisions only.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sgz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("sgz-filter").onchange = () => { onlyBad = $("sgz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sgz-c-" + k).onchange = () => { custom[k] = $("sgz-c-" + k).value; render(); }));
    render();
  });
})();
