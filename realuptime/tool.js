/* Regional outage detection test set: a job sample for RealUptime.
   Ten recorded probe timelines (30 one-minute checks from four regions) with hard cases planted on purpose,
   each marked by hand with when a correct monitor should open an incident, which regions the status page
   should name and what it should say. Each release is a set of monitor rules; the tool replays every
   timeline through it and reports missed incidents, false alarms and wrong regions.
   Services, probes and readings are invented. IPs come from the RFC 5737 documentation ranges. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);

  const REGIONS = ["US-East", "US-West", "Europe", "Asia-Pacific"];
  const IPS = ["192.0.2.10", "198.51.100.24", "203.0.113.41", "203.0.113.77"];
  const MIN = 30;
  const OK_BODY = '{"status":"ok"}';

  // Each case: service, what is planted, an override per (region index, minute), and the hand-marked answer.
  // gold.at = first minute the status page should leave Operational; gold.status = what it should say then;
  // gold.incident = minute a correct monitor opens an incident (null = stay quiet).
  const CASES = [
    { id: "RU-01", svc: "checkout-api.brackenfold.example", tag: "healthy, stay quiet", note: "Every region answers 200 with a normal body for all 30 minutes.",
      ev: () => null, gold: { at: null, status: "Operational", incident: null } },
    { id: "RU-02", svc: "login.quillmarsh.example", tag: "single-region DNS failure", note: "From minute 8 the Europe probe gets NXDOMAIN: a bad DNS record served only to that region. The other three regions resolve and answer 200.",
      ev: (r, m) => (r === 2 && m >= 8 ? { dns: "NXDOMAIN", code: 0, body: "" } : null), gold: { at: 9, status: "Degraded in Europe", incident: null } },
    { id: "RU-03", svc: "api.tallowfern.example", tag: "unhealthy probe location", note: "From minute 10 to 20 the Asia-Pacific probe fails its own control check (it cannot reach a known-good target either) and every check from it times out. The service itself is fine.",
      ev: (r, m) => (r === 3 && m >= 10 && m <= 20 ? { probe: "unhealthy", code: 0, body: "" } : null), gold: { at: null, status: "Operational", incident: null } },
    { id: "RU-04", svc: "orders.brackenfold.example", tag: "200 with error body", note: "From minute 12 every region still gets HTTP 200, but the body is an error message from the app.",
      ev: (r, m) => (m >= 12 ? { body: '{"error":"database unreachable"}' } : null), gold: { at: 13, status: "Down", incident: 13 } },
    { id: "RU-05", svc: "www.pellbrook.example", tag: "edge-only certificate expiry", note: "From minute 5 the CDN edge that serves Asia-Pacific presents an expired certificate (1 day past expiry). The other edges still have 41 days left.",
      ev: (r, m) => (r === 3 && m >= 5 ? { cert: -1 } : null), gold: { at: 6, status: "Degraded in Asia-Pacific", incident: null } },
    { id: "RU-06", svc: "search.quillmarsh.example", tag: "flapping endpoint", note: "From minute 10 US-West fails every even minute (503) and recovers in between, so no two failed checks are ever back to back.",
      ev: (r, m) => (r === 1 && m >= 10 && m % 2 === 0 ? { code: 503, body: "" } : null), gold: { at: 12, status: "Degraded in US-West", incident: null } },
    { id: "RU-07", svc: "cdn.tallowfern.example", tag: "single blip, stay quiet", note: "One Europe check times out at minute 15; every check before and after it is fine.",
      ev: (r, m) => (r === 2 && m === 15 ? { code: 0, body: "" } : null), gold: { at: null, status: "Operational", incident: null } },
    { id: "RU-08", svc: "api.pellbrook.example", tag: "full outage", note: "From minute 20 every region gets 503.",
      ev: (r, m) => (m >= 20 ? { code: 503, body: "" } : null), gold: { at: 21, status: "Down", incident: 21 } },
    { id: "RU-09", svc: "pay.brackenfold.example", tag: "outage while one probe is unhealthy", note: "The Asia-Pacific probe is unhealthy for the whole window. From minute 6 the three other regions get 503, so every region that can still check is failing.",
      ev: (r, m) => (r === 3 ? { probe: "unhealthy", code: 0, body: "" } : m >= 6 ? { code: 503, body: "" } : null), gold: { at: 7, status: "Down", incident: 7 } },
    { id: "RU-10", svc: "media.quillmarsh.example", tag: "two of four regions failing", note: "From minute 18 US-East and Europe get 503 while US-West and Asia-Pacific still reach the service.",
      ev: (r, m) => ((r === 0 || r === 2) && m >= 18 ? { code: 503, body: "" } : null), gold: { at: 19, status: "Degraded in US-East, Europe", incident: null } },
  ];
  CASES.forEach((c, i) => {
    const R = rng(4100 + i);
    c.reads = REGIONS.map((_, r) => Array.from({ length: MIN }, (_, m) => {
      const base = { dns: "ok", ip: IPS[r], code: 200, body: OK_BODY, ms: 80 + Math.floor(R() * 160), cert: 41, probe: "ok" };
      const o = c.ev(r, m);
      if (o && o.code === 0) base.ms = 10000;
      return Object.assign(base, o || {});
    }));
  });

  const OPTIONS = {
    window: [["1of1", "one failed check"], ["2consec", "two failed checks in a row"], ["2of3", "two of the last three checks failed"]],
    probe: [["ignore", "count its timeouts as failures"], ["exclude", "leave that region out until the probe is healthy"]],
    body: [["off", "status code only"], ["on", "also fail a 200 whose body holds an error"]],
    cert: [["first", "from the first region only"], ["every", "from every region"]],
    incident: [["any", "any region is failing"], ["majority", "most regions fail and none still reaches the service"]],
  };
  const LABEL = { window: "A region counts as failing after", probe: "When a probe fails its own control check", body: "Content check", cert: "Certificate check", incident: "Open an incident when" };
  const RELEASES = {
    "Release 1": { window: "1of1", probe: "ignore", body: "off", cert: "first", incident: "any" },
    "Release 2": { window: "2consec", probe: "exclude", body: "on", cert: "first", incident: "majority" },
  };
  const custom = { window: "2consec", probe: "exclude", body: "on", cert: "first", incident: "majority" };

  // Why one reading fails under a rule set, or "" if it passes. Unhealthy probes are handled by the caller.
  function failWhy(x, r, cfg) {
    if (x.dns !== "ok") return "DNS " + x.dns;
    if (x.code === 0) return "timeout";
    if (x.code >= 400) return "HTTP " + x.code;
    if (cfg.body === "on" && x.body.indexOf('"error"') >= 0) return "error in body";
    if (x.cert < 0 && (cfg.cert === "every" || r === 0)) return "certificate expired";
    return "";
  }
  // Replay one timeline: per-minute region state ("up" | "fail" | "unknown"), status text, incident minute.
  function replay(c, cfg) {
    const states = REGIONS.map(() => []), statuses = [];
    let incident = null;
    for (let m = 0; m < MIN; m++) {
      const F = [], K = [];
      REGIONS.forEach((_, r) => {
        const x = c.reads[r][m];
        const unknown = (k) => cfg.probe === "exclude" && c.reads[r][k].probe !== "ok";
        if (unknown(m)) { states[r].push("unknown"); return; }
        const bad = (k) => k >= 0 && !unknown(k) && failWhy(c.reads[r][k], r, cfg) !== "";
        let failing;
        if (cfg.window === "1of1") failing = bad(m);
        else if (cfg.window === "2consec") failing = bad(m) && bad(m - 1);
        else failing = bad(m) && [m - 2, m - 1, m].filter(bad).length >= 2;
        K.push(r); if (failing) F.push(r);
        states[r].push(failing ? "fail" : "up");
      });
      const st = F.length === 0 ? "Operational" : F.length === K.length ? "Down" : "Degraded in " + F.map((r) => REGIONS[r]).join(", ");
      statuses.push(st);
      const open = cfg.incident === "any" ? F.length > 0 : F.length * 2 > K.length && F.length === K.length;
      if (open && incident === null) incident = m;
    }
    const at = statuses.findIndex((s) => s !== "Operational");
    return { states, statuses, at: at < 0 ? null : at, status: at < 0 ? "Operational" : statuses[at], incident };
  }
  // Score one replay against the hand-marked answer. Timing is right within one minute either way.
  function score(c, got) {
    const g = c.gold, issues = [];
    if (g.incident !== null && got.incident === null) issues.push(["missed incident", "bad"]);
    if (g.incident === null && got.incident !== null) issues.push(["false alarm", "bad"]);
    if (g.incident !== null && got.incident !== null && Math.abs(got.incident - g.incident) > 1) issues.push(["incident at wrong time", "warn"]);
    if (g.at !== null && got.at === null) issues.push(["status page never showed it", "bad"]);
    if (g.at === null && got.at !== null) issues.push(["status page showed a problem that is not there", "bad"]);
    if (g.at !== null && got.at !== null && got.status !== g.status) issues.push(["wrong regions or status text", "warn"]);
    if (g.at !== null && got.at !== null && Math.abs(got.at - g.at) > 1) issues.push(["status changed at wrong time", "warn"]);
    return issues;
  }
  function minutesSummary(statuses) {
    const down = statuses.filter((s) => s === "Down").length, deg = statuses.filter((s) => s.indexOf("Degraded") === 0).length;
    const up = MIN - down;
    return { down, deg, up, pct: (Math.round((up * 10000) / MIN) / 100).toFixed(2) };
  }
  function runAll(cfg) {
    return CASES.map((c) => { const got = replay(c, cfg); return { c, got, issues: score(c, got) }; });
  }

  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const counts = (res) => {
    const k = (...ts) => res.filter((x) => x.issues.some((i) => ts.indexOf(i[0]) >= 0)).length;
    return { pass: res.filter((x) => !x.issues.length).length, missed: k("missed incident", "status page never showed it"), fa: k("false alarm", "status page showed a problem that is not there"), wrong: k("wrong regions or status text") };
  };
  function grid(c, got) {
    const W = 12, H = 14, L = 92;
    let s = `<svg viewBox="0 0 ${L + MIN * W + 4} ${REGIONS.length * H + 22}" width="100%" role="img" aria-label="Region state per minute">`;
    REGIONS.forEach((name, r) => {
      s += `<text x="0" y="${r * H + 11}" font-size="10" fill="#444">${name}</text>`;
      got.states[r].forEach((st, m) => {
        const raw = c.reads[r][m];
        const col = st === "unknown" ? "#c9c9c9" : st === "fail" ? "#c8463c" : failWhy(raw, r, { body: "on", cert: "every" }) || raw.probe !== "ok" ? "#e7b25a" : "#4c9a6a";
        s += `<rect x="${L + m * W}" y="${r * H}" width="${W - 2}" height="${H - 3}" rx="2" fill="${col}"><title>${name} minute ${m}: ${st}${raw.probe !== "ok" ? ", probe unhealthy" : ""}, ${raw.dns !== "ok" ? "DNS " + raw.dns : raw.code === 0 ? "timeout" : "HTTP " + raw.code}, ${raw.ms} ms</title></rect>`;
      });
    });
    for (let m = 0; m < MIN; m += 5) s += `<text x="${L + m * W}" y="${REGIONS.length * H + 10}" font-size="9" fill="#666">${m}</text>`;
    const mk = (m, col) => (m === null ? "" : `<rect x="${L + m * W - 1}" y="0" width="2" height="${REGIONS.length * H - 3}" fill="${col}"/>`);
    s += mk(c.gold.incident, "#1d3fb8") + mk(got.incident, "#15171d");
    return s + "</svg>";
  }
  function render() {
    const res = runAll(cfgOf(ver)), n = counts(res);
    $("ruq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="btn ${v === ver ? "" : "ghost"} small" data-v="${v}">${v}</button>`).join(" ");
    $("ruq-custom").style.display = ver === "Custom" ? "" : "none";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("ruq-stats").innerHTML = stat(`${n.pass}/${CASES.length}`, "timelines handled exactly as marked", n.pass < CASES.length) + stat(n.missed, "timelines with a missed incident or a problem the status page never showed", n.missed > 0) + stat(n.fa, "timelines with a false alarm or a problem shown that is not there", n.fa > 0) + stat(n.wrong, "timelines where the status page named the wrong regions", n.wrong > 0);
    if (ver !== "Release 1") {
      const base = runAll(RELEASES["Release 1"]);
      const fixed = res.filter((x, i) => !x.issues.length && base[i].issues.length).map((x) => x.c.id);
      const broke = res.filter((x, i) => x.issues.length && !base[i].issues.length).map((x) => x.c.id);
      const changed = res.filter((x, i) => x.issues.length && base[i].issues.length && x.issues.map((q) => q[0]).join() !== base[i].issues.map((q) => q[0]).join()).map((x) => x.c.id);
      $("ruq-reg").innerHTML = `Against Release 1: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly failing ${broke.length ? broke.join(", ") : "none"}; still failing for a different reason ${changed.length ? changed.join(", ") : "none"}.`;
    } else $("ruq-reg").innerHTML = "Release 1 is the baseline the other tabs are compared with.";
    $("ruq-cases").innerHTML = res.filter((x) => !onlyBad || x.issues.length).map(({ c, got, issues }) => {
      const ms = minutesSummary(got.statuses);
      const pills = issues.length ? issues.map(([t, k]) => `<span class="pill ${k}">${t}</span>`).join(" ") : '<span class="pill good">as marked</span>';
      const f = (v) => (v === null ? "none" : "minute " + v);
      return `<div class="case ${issues.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.id} · <span class="mono">${esc(c.svc)}</span></b><span><span class="pill info">${esc(c.tag)}</span> ${pills}</span></div>
        <p class="small" style="margin:6px 0">${esc(c.note)}</p>${grid(c, got)}
        <div class="tablewrap"><table class="small"><tr><th></th><th>Status page first changes</th><th>Says</th><th>Incident opened</th></tr>
        <tr><td>Marked by hand</td><td>${f(c.gold.at)}</td><td>${esc(c.gold.status)}</td><td>${f(c.gold.incident)}</td></tr>
        <tr><td>${esc(ver)}</td><td>${f(got.at)}</td><td>${esc(got.status)}</td><td>${f(got.incident)}</td></tr></table></div>
        <p class="note small" style="margin:6px 0 0">Under ${esc(ver)} the service shows Down for ${ms.down} of ${MIN} minutes and Degraded for ${ms.deg}, so the window's uptime is ${ms.up}/${MIN} = ${ms.pct}%.</p></div>`;
    }).join("") || '<p class="note">Every timeline is handled as marked under this release.</p>';
  }
  function renderStatic() {
    $("ruq-custom").innerHTML = `<div class="label">Build your own monitor rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ruq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ruq-rules").innerHTML = `<div class="label">Release rules</div><div class="tablewrap"><table class="small"><tr><th>Rule</th>${Object.keys(RELEASES).map((v) => `<th>${v}</th>`).join("")}</tr>${Object.keys(OPTIONS).map((k) => `<tr><td>${LABEL[k]}</td>${Object.keys(RELEASES).map((v) => `<td>${esc(OPTIONS[k].find((o) => o[0] === RELEASES[v][k])[1])}</td>`).join("")}</tr>`).join("")}</table></div>
      <p class="note small" style="margin:8px 0 0">Grid colours: green check passed, amber check had a problem the rules did not count, red region failing, grey no reading (probe left out). Blue line: incident minute marked by hand. Black line: incident minute from the release. Probe IPs: ${REGIONS.map((r, i) => r + " " + IPS[i]).join(", ")} (RFC 5737 documentation addresses).</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ruq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ruq-filter").onchange = () => { onlyBad = $("ruq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ruq-c-" + k).onchange = () => { custom[k] = $("ruq-c-" + k).value; render(); }));
    render();
  });
})();
