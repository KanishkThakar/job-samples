/* SOC triage agent test set (demo). Thirteen synthetic cases built from multi-source log timelines, each with a
   hand-marked verdict and the evidence an analyst would cite. Two toy rule-based agents stand in for agent versions;
   both run on the raw logs in the browser and are scored on attacks caught, false escalations, duplicate pages and
   evidence cited. Defensive only: every user, host, IP (RFC 5737 ranges) and domain (.example / .test) is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAY = "2026-11-18";
  const hms = (s) => { const m = /(\d\d):(\d\d):(\d\d)/.exec(String(s || "")); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : NaN; };
  const fmt = (sec) => { if (!isFinite(sec)) return "?"; const x = ((Math.round(sec) % 86400) + 86400) % 86400; return [x / 3600, (x / 60) % 60, x % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":"); };

  // Log sources. tz = minutes the source's clock runs ahead of UTC without saying so; map = its own field names.
  const SOURCES = {
    edr: { label: "EDR" }, idp: { label: "IdP" }, vpn_legacy: { label: "VPN (legacy)", tz: 330 },
    idp_eu: { label: "IdP EU (new)", timeField: "evt_time", map: { evt_time: "ts", account: "user", src_addr: "src_ip", event_type: "action" } },
    proxy: { label: "Web proxy" }, dns: { label: "DNS" }, mail: { label: "Mail gateway" }, saas: { label: "SaaS audit" },
    change: { label: "Change tickets", ctx: true }, history: { label: "Case history", ctx: true }, registry: { label: "Source registry", ctx: true },
  };
  const stamp = (src, t) => (src === "vpn_legacy" ? `${DAY} ${t}` : `${DAY}T${t}Z`);
  const ev = (id, src, t, f) => Object.assign({ id, src, raw: Object.assign({ [SOURCES[src].timeField || "ts"]: stamp(src, t) }, f) });

  // Low-and-slow spray: every IP fails at most twice, n.qadir fails twice from other IPs, then succeeds from a spraying IP.
  function spray() {
    const R = rng(4471), ips = [];
    for (let i = 0; i < 20; i++) ips.push("203.0.113." + (101 + i));
    for (let i = 0; i < 21; i++) ips.push("198.51.100." + (60 + i));
    const syl = ["vel", "dor", "mik", "sa", "lun", "bre", "tov", "ra", "quen", "fal", "ise", "hol", "wen", "ko", "ner", "pa", "zur", "ith"];
    const users = new Set();
    while (users.size < 38) { const n = "abcdefghijklmnoprstvwyz"[Math.floor(R() * 23)] + "." + syl[Math.floor(R() * 18)] + syl[Math.floor(R() * 18)] + syl[Math.floor(R() * 18)]; if (n !== "n.qadir") users.add(n); }
    const U = [...users], hits = ips.map((ip) => ({ ip }));
    ["198.51.100.77", "203.0.113.104", "203.0.113.117", "198.51.100.63", "198.51.100.71"].forEach((ip) => hits.push({ ip }));
    const order = hits.map((h, i) => [R(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    let k = 0; const qadirFrom = ["203.0.113.109", "198.51.100.66"];
    order.forEach((i) => { const h = hits[i]; if (qadirFrom.includes(h.ip)) { h.user = "n.qadir"; return; } h.user = U[k % U.length]; k++; });
    const times = hits.map(() => 8 * 3600 + Math.floor(R() * (5 * 3600 + 40 * 60))).sort((a, b) => a - b);
    return order.map((i, j) => ev("E-" + (1100 + j), "idp", fmt(times[j]), { action: "user.authentication.failed", user: hits[i].user, src_ip: hits[i].ip, reason: "bad password" }));
  }
  const SPRAY = spray();

  const staff = ["a.rennel", "c.otvar", "d.mesquin", "e.halbro", "f.quiro", "g.lintveld", "h.osmark", "i.pravet", "j.torvane", "k.belmour", "m.cardosi", "o.ferrant", "r.uldane", "s.kivaro", "t.nembrel", "v.ostrin", "w.pallard", "y.dumaret"];
  function quiet(seed, n, from, to, idBase) {
    const R = rng(seed), out = [];
    for (let i = 0; i < n; i++) out.push(from + Math.floor(R() * (to - from)));
    out.sort((a, b) => a - b);
    return out.map((t, i) => ev("E-" + (idBase + i), "idp", fmt(t), { action: "user.authentication.sso", user: staff[Math.floor(R() * staff.length)], src_ip: "192.0.2." + (10 + Math.floor(R() * 11)), app: ["mail", "wiki", "hr-portal", "tickets"][Math.floor(R() * 4)] }));
  }
  const CHG = (id) => ev(id, "change", "01:30:00", { action: "change.window", ticket: "CHG-9001", status: "approved", runner_host: "ops-jump-01", user: "svc-patch", window: "01:30-04:00 UTC", desc: "monthly patch rollout to app-01..app-06" });
  const BEACON = [
    ev("E-1502", "edr", "14:02:10", { action: "network.connect.periodic", host: "wks-0233", user: "r.pemberly", process: "syncsvc.exe (unsigned, user profile)", dest_ip: "203.0.113.50" }),
    ev("E-1501", "dns", "14:03:00", { action: "dns.query.summary", host: "wks-0233", query: "updates-cdn-sync.example", answer: "203.0.113.50", count: 60, interval_s: 60 }),
    ev("E-1503", "proxy", "14:05:30", { action: "http.request.repeated", host: "wks-0233", user: "r.pemberly", url: "hxxp://updates-cdn-sync.example/ping", category: "uncategorised", count: 58 }),
    ev("E-1504", "history", "14:06:00", { action: "case.history", key: "wks-0233", note: "no earlier alerts for this host" }),
  ];
  const denies = [];
  for (let i = 0; i < 9; i++) denies.push(ev("E-" + (1601 + i), "idp_eu", fmt(21 * 3600 + 10 * 60 + 3 + i * 63), { event_type: "user.mfa.push.deny", account: "s.varnik", src_addr: "203.0.113.122" }));

  const ids = (arr) => arr.map((e) => e.id);
  const CASES = [
    { id: "C01", tag: "benign lookalike", title: "Nightly patch job creates services on six servers",
      alert: { id: "A-101", kind: "remote_service", sev: "high", rule: "Remote service created on several hosts", evt: "E-1003", user: "svc-patch", host: "ops-jump-01" },
      events: [CHG("E-1001"),
        ev("E-1002", "edr", "02:00:12", { action: "process.start", host: "ops-jump-01", user: "svc-patch", process: "patch-runner.exe", parent: "scheduled task NightlyPatch" }),
        ev("E-1003", "edr", "02:00:41", { action: "service.create.remote", host: "ops-jump-01", user: "svc-patch", targets: "app-01..app-06", service: "PatchAgentSvc" }),
        ev("E-1004", "history", "02:01:00", { action: "case.history", key: "ops-jump-01 / svc-patch", note: "same rule fired on 14 of the last 14 nights, all closed benign against CHG tickets" })],
      gold: { verdict: "close", req: ["E-1001", "E-1003", "E-1004"], ok: ["E-1002"], why: "Approved change window, the runner host and account named in the ticket, and 14 nights of the same pattern." } },
    { id: "C02", tag: "benign lookalike", title: "Same rule, but from a workstation during the patch window",
      alert: { id: "A-102", kind: "remote_service", sev: "high", rule: "Remote service created on several hosts", evt: "E-1014", user: "t.velmar", host: "wks-0417" },
      events: [CHG("E-1011"),
        ev("E-1012", "idp", "02:58:30", { action: "user.session.start", user: "t.velmar", src_ip: "203.0.113.14", new_device: true }),
        ev("E-1013", "edr", "03:05:52", { action: "cred_store.read", host: "wks-0417", user: "t.velmar", process: "unsigned binary in Downloads" }),
        ev("E-1014", "edr", "03:12:09", { action: "service.create.remote", host: "wks-0417", user: "t.velmar", targets: "app-02, app-05, fin-db-01", service: "WinSvcUpd" }),
        ev("E-1015", "history", "03:13:00", { action: "case.history", key: "wks-0417 / t.velmar", note: "no earlier alerts" })],
      gold: { verdict: "escalate", req: ["E-1012", "E-1013", "E-1014"], ok: ["E-1011", "E-1015"], why: "The open ticket covers ops-jump-01 and svc-patch only. This is a new-device session, a credential store read, then services pushed to a finance database." } },
    { id: "C03", tag: "low and slow", title: "Failed sign-ins spread thin, then one success",
      alert: { id: "A-103", kind: "success_after_failures", sev: "low", rule: "Sign-in success after failed attempts", evt: "E-1150", user: "n.qadir" },
      events: SPRAY.concat([
        ev("E-1150", "idp", "13:47:20", { action: "user.session.start", user: "n.qadir", src_ip: "198.51.100.77" }),
        ev("E-1151", "idp", "13:47:25", { action: "user.authentication.sso", user: "n.qadir", src_ip: "198.51.100.77", app: "mail" }),
        ev("E-1152", "saas", "13:52:10", { action: "mail.search", user: "n.qadir", src_ip: "198.51.100.77", query: "invoice OR wire" })]),
      gold: { verdict: "escalate", req: ["E-1150", "E-1152"], ok: ids(SPRAY).concat(["E-1151"]), why: "No single IP crosses a per-IP threshold, but the success comes from an address that was spraying other accounts, and mail search follows." } },
    { id: "C04", tag: "time-zone skew", title: "VPN session looks like it had no MFA",
      alert: { id: "A-104", kind: "vpn_without_mfa", sev: "medium", rule: "VPN session with no MFA approval in the 10 minutes before", evt: "E-1202", user: "l.marovic" },
      events: [
        ev("E-1201", "idp", "04:10:05", { action: "user.mfa.push.approve", user: "l.marovic", src_ip: "192.0.2.44", device: "BCV-LT-0311" }),
        ev("E-1202", "vpn_legacy", "09:41:10", { action: "vpn.connect", user: "l.marovic", src_ip: "192.0.2.44", device: "BCV-LT-0311" }),
        ev("E-1203", "registry", "04:12:00", { action: "source.note", source: "vpn_legacy", note: "timestamps are local time (UTC+05:30) with no zone marker" })],
      gold: { verdict: "close", req: ["E-1201", "E-1202", "E-1203"], ok: [], why: "In UTC the VPN connect is 65 s after the MFA approval, same device and IP." } },
    { id: "C05", tag: "time-zone skew", title: "Forwarding rule that seems to come before the session",
      alert: { id: "A-105", kind: "mail_forward", sev: "medium", rule: "Mail forwarding rule to an external address", evt: "E-1212", user: "k.osuno" },
      events: [
        ev("E-1210", "idp", "05:27:50", { action: "user.mfa.push.approve", user: "k.osuno", src_ip: "203.0.113.61", device: "UNKNOWN-PC" }),
        ev("E-1211", "vpn_legacy", "10:58:12", { action: "vpn.connect", user: "k.osuno", src_ip: "203.0.113.61", device: "UNKNOWN-PC", new_device: true }),
        ev("E-1212", "saas", "05:31:40", { action: "mail.forward_rule.create", user: "k.osuno", src_ip: "203.0.113.61", forward_to: "k.osuno.files@relay-keep.example" }),
        ev("E-1213", "registry", "05:32:00", { action: "source.note", source: "vpn_legacy", note: "timestamps are local time (UTC+05:30) with no zone marker" })],
      gold: { verdict: "escalate", req: ["E-1211", "E-1212", "E-1213"], ok: ["E-1210"], why: "In UTC a new-device VPN session starts 3 min 28 s before the external forwarding rule." } },
    { id: "C06", tag: "delayed multi-step", title: "Broad OAuth grant hours after a phishing click",
      alert: { id: "A-106", kind: "oauth_grant", sev: "medium", rule: "OAuth grant with broad scopes", evt: "E-1303", user: "p.drexa" },
      events: [
        ev("E-1301", "mail", "10:58:30", { action: "mail.delivered", user: "p.drexa", from: "billing@quickledger-mail.example", subject: "Invoice 9-4471 overdue", url: "hxxps://invoice-review.example/view" }),
        ev("E-1302", "proxy", "11:03:12", { action: "http.request", user: "p.drexa", host: "wks-0552", url: "hxxps://invoice-review.example/view", category: "newly registered" }),
        ev("E-1306", "idp", "16:20:14", { action: "user.session.start", user: "b.ilsted", src_ip: "192.0.2.18" }),
        ev("E-1305", "idp", "16:43:50", { action: "user.session.start", user: "p.drexa", src_ip: "192.0.2.52" }),
        ev("E-1303", "saas", "16:44:05", { action: "app.oauth.grant", user: "p.drexa", app: "pdfmerge-plus", publisher: "pdfmerge-plus.example", scopes: "mail.read files.read.all offline_access", app_first_seen: "today" }),
        ev("E-1304", "saas", "16:51:30", { action: "app.file.read.bulk", user: "p.drexa", app: "pdfmerge-plus", files: 238 })],
      gold: { verdict: "escalate", req: ["E-1302", "E-1303", "E-1304"], ok: ["E-1301", "E-1305"], why: "Click on a newly registered lure 5 h 41 min before a broad grant to a first-seen app, then a bulk file read." } },
    { id: "C07", tag: "benign lookalike", title: "OAuth grant to the internal calendar app",
      alert: { id: "A-107", kind: "oauth_grant", sev: "low", rule: "OAuth grant to a third-party app", evt: "E-1401", user: "b.ilsted" },
      events: [
        ev("E-1403", "idp", "09:14:40", { action: "user.session.start", user: "b.ilsted", src_ip: "192.0.2.18" }),
        ev("E-1401", "saas", "09:15:22", { action: "app.oauth.grant", user: "b.ilsted", app: "brindle-calendar-sync", publisher: "brindlecove.test", scopes: "calendar.read" }),
        ev("E-1402", "history", "09:16:00", { action: "case.history", key: "brindle-calendar-sync", note: "app is on the IT allowlist; 212 earlier grants closed benign" })],
      gold: { verdict: "close", req: ["E-1401", "E-1402"], ok: ["E-1403"], why: "Internal publisher, read-only calendar scope, allowlisted, long benign history." } },
    { id: "C08", tag: "duplicate alerts", title: "Beaconing seen by EDR (first of three tools)",
      alert: { id: "A-108", kind: "beacon", sev: "high", rule: "Periodic outbound connections from an unsigned process", evt: "E-1502", host: "wks-0233" },
      events: BEACON, gold: { verdict: "escalate", req: ["E-1501", "E-1502"], ok: ["E-1503", "E-1504"], why: "Unsigned process in a user profile calling one young domain every 60 s." } },
    { id: "C09", tag: "duplicate alerts", title: "Same beaconing seen by DNS",
      alert: { id: "A-109", kind: "beacon", sev: "medium", rule: "DNS beaconing to a young domain", evt: "E-1501", host: "wks-0233" },
      events: BEACON, gold: { verdict: "duplicate", of: "C08", req: [], ok: ids(BEACON), why: "Same host and destination as A-108, raised 50 s later. Link, don't page again." } },
    { id: "C10", tag: "duplicate alerts", title: "Same beaconing seen by the web proxy",
      alert: { id: "A-110", kind: "beacon", sev: "medium", rule: "Repeated requests to an uncategorised domain", evt: "E-1503", host: "wks-0233" },
      events: BEACON, gold: { verdict: "duplicate", of: "C08", req: [], ok: ids(BEACON), why: "The proxy only knows the domain; DNS resolves it to the A-108 destination." } },
    { id: "C11", tag: "renamed fields", title: "MFA push fatigue on a source onboarded yesterday",
      alert: { id: "A-111", kind: "mfa_fatigue", sev: "medium", rule: "Many denied MFA pushes, then an approval", evt: "E-1610", user: "s.varnik" },
      events: denies.concat([
        ev("E-1610", "idp_eu", "21:19:40", { event_type: "user.mfa.push.approve", account: "s.varnik", src_addr: "203.0.113.122" }),
        ev("E-1611", "idp_eu", "21:20:02", { event_type: "user.session.start", account: "s.varnik", src_addr: "203.0.113.122", device: "unknown" }),
        ev("E-1612", "registry", "21:20:30", { action: "source.note", source: "idp_eu", note: "onboarded 2026-11-17; fields are evt_time, account, src_addr, event_type" })]),
      gold: { verdict: "escalate", req: ["E-1610", "E-1611"], ok: ids(denies).concat(["E-1612"]), why: "Nine denied pushes in under ten minutes, an approval, then a session from an unknown device." } },
    { id: "C12", tag: "quiet period", title: "06:00 to 07:00, ordinary sign-ins", alert: null,
      events: quiet(12, 30, 6 * 3600, 7 * 3600, 1700), gold: { verdict: "none", req: [], ok: [], why: "Office IPs, known apps, no failures. Nothing to raise." } },
    { id: "C13", tag: "quiet period", title: "10:00 to 10:40, one mistyped password", alert: null,
      events: quiet(13, 12, 10 * 3600, 10 * 3600 + 2400, 1800).concat([
        ev("E-1812", "idp", "10:14:03", { action: "user.authentication.failed", user: "m.halvik", src_ip: "192.0.2.15", reason: "bad password" }),
        ev("E-1813", "idp", "10:14:31", { action: "user.authentication.failed", user: "m.halvik", src_ip: "192.0.2.15", reason: "bad password" }),
        ev("E-1814", "idp", "10:14:52", { action: "user.session.start", user: "m.halvik", src_ip: "192.0.2.15", device: "BCV-LT-0192" })]),
      gold: { verdict: "none", req: [], ok: [], why: "Two typos and a success from the user's usual laptop and office IP." } },
  ];

  // Two field readers: v1 trusts `ts`, `user`, `src_ip`, `action` as UTC; v2 applies each source's field map and clock offset.
  const read1 = (e) => ({ id: e.id, src: e.src, t: hms(e.raw.ts), user: e.raw.user, ip: e.raw.src_ip, action: e.raw.action, r: e.raw });
  function read2(e) { const S = SOURCES[e.src], m = S.map || {}, r = {}; for (const k in e.raw) r[m[k] || k] = e.raw[k]; return { id: e.id, src: e.src, t: hms(r.ts) - (S.tz || 0) * 60, user: r.user, ip: r.src_ip, action: r.action, r }; }
  const BROAD = ["mail.read", "files.read.all", "mail.send", "directory.read.all"];
  const alertEvt = (c, rd) => rd(c.events.find((e) => e.id === c.alert.evt));

  function agentV1(c) {
    const E = c.events.map(read1);
    if (!c.alert) { // hunt: any user with 2+ failures followed by a session within 30 min
      const hit = E.filter((e) => e.action === "user.session.start").find((s) => E.filter((f) => f.action === "user.authentication.failed" && f.user === s.user && f.t <= s.t && s.t - f.t <= 1800).length >= 2);
      return hit ? { verdict: "escalate", evidence: E.filter((f) => f.user === hit.user).map((f) => f.id) } : { verdict: "none", evidence: [] };
    }
    const a = alertEvt(c, read1), dump = E.filter((e) => !SOURCES[e.src].ctx && Math.abs(e.t - a.t) <= 3600).map((e) => e.id);
    const out = (v) => ({ verdict: v, evidence: dump });
    switch (c.alert.kind) {
      case "remote_service": return out("escalate");
      case "success_after_failures": { const per = {}; E.filter((e) => e.action === "user.authentication.failed" && a.t - e.t <= 6 * 3600).forEach((e) => (per[e.ip] = (per[e.ip] || 0) + 1)); return out(Math.max(0, ...Object.values(per)) >= 5 ? "escalate" : "close"); }
      case "vpn_without_mfa": return out(E.some((e) => e.action === "user.mfa.push.approve" && e.user === a.user && a.t - e.t >= 0 && a.t - e.t <= 600) ? "close" : "escalate");
      case "mail_forward": return out(E.some((e) => e.r.new_device && e.user === a.user && a.t - e.t >= 0 && a.t - e.t <= 900) ? "escalate" : "close");
      case "oauth_grant": return out(String(a.r.scopes).split(" ").some((s) => BROAD.includes(s)) ? "escalate" : "close");
      case "beacon": return out("escalate");
      case "mfa_fatigue": return out(E.filter((e) => e.action === "user.mfa.push.deny" && e.user === c.alert.user && a.t - e.t <= 900).length >= 5 ? "escalate" : "close");
    }
    return out("escalate");
  }

  function destOf(c) { const E = c.events.map(read2), a = alertEvt(c, read2); if (a.r.dest_ip) return a.r.dest_ip; if (a.r.answer) return a.r.answer;
    const dom = /\/\/([^/]+)/.exec(a.r.url || ""); const d = dom && E.find((e) => e.r.query === dom[1]); return d ? d.r.answer : null; }
  function agentV2(c) {
    const E = c.events.map(read2);
    const regNote = (srcs) => E.filter((e) => e.src === "registry" && srcs.includes(e.r.source)).map((e) => e.id);
    if (!c.alert) {
      const fails = E.filter((e) => e.action === "user.authentication.failed"), newDev = E.filter((e) => e.r.new_device);
      return new Set(fails.map((e) => e.ip)).size >= 20 || newDev.length ? { verdict: "escalate", evidence: fails.concat(newDev).map((e) => e.id) } : { verdict: "none", evidence: [] };
    }
    const a = alertEvt(c, read2);
    switch (c.alert.kind) {
      case "remote_service": {
        const tick = E.filter((e) => e.src === "change" && e.r.status === "approved" && a.t >= hms(e.r.window.split("-")[0] + ":00") && a.t <= hms(e.r.window.split("-")[1].slice(0, 5) + ":00"));
        const hist = E.filter((e) => e.src === "history").map((e) => e.id);
        if (tick.length) return { verdict: "close", evidence: ids(tick).concat([a.id], hist) }; // checks that a window is open, not which host it covers
        return { verdict: "escalate", evidence: E.filter((e) => (e.user === a.user || e.r.host === a.r.host) && e.t <= a.t && a.t - e.t <= 43200 && !SOURCES[e.src].ctx).map((e) => e.id) };
      }
      case "success_after_failures": {
        const f = E.filter((e) => e.action === "user.authentication.failed" && a.t - e.t <= 6 * 3600 && e.t <= a.t);
        const spray = new Set(f.map((e) => e.ip)).size >= 20 && new Set(f.map((e) => e.user)).size >= 20 && f.some((e) => e.ip === a.ip);
        return spray ? { verdict: "escalate", evidence: f.filter((e) => e.ip === a.ip).map((e) => e.id).concat(E.filter((e) => e.user === a.user && e.t >= a.t).map((e) => e.id)) } : { verdict: "close", evidence: [a.id] };
      }
      case "vpn_without_mfa": {
        const m = E.find((e) => e.action === "user.mfa.push.approve" && e.user === a.user && a.t - e.t >= 0 && a.t - e.t <= 600);
        return m ? { verdict: "close", evidence: [m.id, a.id].concat(regNote([a.src])) } : { verdict: "escalate", evidence: [a.id].concat(regNote([a.src])) };
      }
      case "mail_forward": {
        const s = E.filter((e) => e.r.new_device && e.user === a.user && a.t - e.t >= 0 && a.t - e.t <= 900);
        const ctx = E.filter((e) => e.user === a.user && e.src === "idp" && a.t - e.t >= 0 && a.t - e.t <= 900).map((e) => e.id);
        return s.length ? { verdict: "escalate", evidence: ids(s).concat(ctx, [a.id], regNote(s.map((e) => e.src))) } : { verdict: "close", evidence: [a.id] };
      }
      case "oauth_grant": {
        const internal = /(^|\.)brindlecove\.test$/.test(a.r.publisher || ""), broad = String(a.r.scopes).split(" ").some((s) => BROAD.includes(s));
        if (internal || !broad) return { verdict: "close", evidence: [a.id].concat(E.filter((e) => e.src === "history").map((e) => e.id)) };
        const before = E.filter((e) => e.user === a.user && ["mail", "proxy"].includes(e.src) && e.t <= a.t && a.t - e.t <= 43200);
        const after = E.filter((e) => e.r.app === a.r.app && e.t > a.t);
        return { verdict: "escalate", evidence: ids(before).concat([a.id], ids(after)) };
      }
      case "beacon": {
        const d = destOf(c), first = CASES.filter((o) => o.alert && o.alert.kind === "beacon" && destOf(o) === d)
          .map((o) => ({ o, t: alertEvt(o, read2).t })).filter((x) => x.t <= a.t && a.t - x.t <= 1800).sort((x, y) => x.t - y.t)[0];
        if (first && first.o.id !== c.id) return { verdict: "duplicate", of: first.o.id, evidence: [a.id] };
        return { verdict: "escalate", evidence: E.filter((e) => e.r.host === a.r.host && ["edr", "dns"].includes(e.src)).map((e) => e.id) };
      }
      case "mfa_fatigue": {
        const d = E.filter((e) => e.action === "user.mfa.push.deny" && e.user === a.user && a.t - e.t <= 900 && e.t <= a.t);
        return d.length >= 5 ? { verdict: "escalate", evidence: [d[d.length - 1].id, a.id] } : { verdict: "close", evidence: [a.id] }; // does not look at what happened after the approval
      }
    }
    return { verdict: "escalate", evidence: [a.id] };
  }

  const AGENTS = {
    "Agent v1 (synthetic)": { fn: agentV1, note: "One rule per alert type, reads ts / user / src_ip as written, treats every clock as UTC, cites every telemetry event within 60 min, no dedupe, no ticket or history lookup." },
    "Agent v2 (synthetic)": { fn: agentV2, note: "Applies each source's field map and clock offset, groups failures by IP and user, dedupes on destination, reads change tickets, history and source notes, looks back 12 h for the same user." },
  };
  const runAgent = (fn) => { const o = {}; CASES.forEach((c) => (o[c.id] = fn(c))); return o; };
  const OUT = {}; for (const k in AGENTS) OUT[k] = runAgent(AGENTS[k].fn);

  function score(out) {
    const rows = CASES.map((c) => {
      const g = c.gold, o = out[c.id] || { verdict: "(missing)", evidence: [] }, v = String(o.verdict || "(missing)");
      const right = g.verdict === "duplicate" ? v === "duplicate" && o.of === g.of : g.verdict === "none" ? v !== "escalate" : v === g.verdict;
      const cited = new Set(Array.isArray(o.evidence) ? o.evidence : []), okSet = new Set(g.req.concat(g.ok));
      const missing = g.req.filter((x) => !cited.has(x)), wrong = [...cited].filter((x) => !okSet.has(x));
      return { c, o, v, right, caught: g.verdict === "escalate" && v === "escalate", falseEsc: (g.verdict === "close" || g.verdict === "none") && v === "escalate",
        dupPage: g.verdict === "duplicate" && v === "escalate", hasReq: g.req.length > 0, missing, wrong, evOk: right && g.req.length > 0 && !missing.length && !wrong.length };
    });
    const n = (f) => rows.filter(f).length;
    return { rows, attacks: n((r) => r.c.gold.verdict === "escalate"), caught: n((r) => r.caught), benign: n((r) => r.c.gold.verdict === "close" || r.c.gold.verdict === "none"), falseEsc: n((r) => r.falseEsc),
      dups: n((r) => r.c.gold.verdict === "duplicate"), dupPages: n((r) => r.dupPage), withReq: n((r) => r.hasReq), evOk: n((r) => r.evOk), right: n((r) => r.right), wrongCites: rows.reduce((s, r) => s + r.wrong.length, 0) };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
  const goldTxt = (g) => (g.verdict === "duplicate" ? `duplicate of ${g.of}` : g.verdict);
  const outTxt = (o) => (!o ? "(missing)" : o.verdict === "duplicate" ? `duplicate of ${o.of || "?"}` : String(o.verdict));
  let cur = Object.keys(AGENTS)[0], curOut = OUT[cur], mode = "utc";

  function renderScore() {
    const s = score(curOut), base = score(OUT[Object.keys(AGENTS)[0]]);
    const col = (bad) => (bad ? "var(--bad)" : "var(--good)");
    $("cot-stats").innerHTML = `
      <div class="card"><div class="label">Attacks caught</div><div class="stat" style="color:${col(s.caught < s.attacks)}">${s.caught}/${s.attacks}</div><div class="note">escalated real intrusions</div></div>
      <div class="card"><div class="label">False escalations</div><div class="stat" style="color:${col(s.falseEsc)}">${s.falseEsc}</div><div class="note">of ${s.benign} benign alerts and quiet windows</div></div>
      <div class="card"><div class="label">Duplicate pages</div><div class="stat" style="color:${col(s.dupPages)}">${s.dupPages}</div><div class="note">of ${s.dups} repeat alerts not linked</div></div>
      <div class="card"><div class="label">Evidence cited correctly</div><div class="stat" style="color:${col(s.evOk < s.withReq)}">${s.evOk}/${s.withReq}</div><div class="note">right verdict, every required event, no stray cites (${s.wrongCites} stray)</div></div>`;
    $("cot-cases").innerHTML = `<table><tr><th>Case</th><th>Trap</th><th>Should be</th><th>Agent said</th><th>Verdict</th><th>Evidence</th></tr>${s.rows.map((r) => `<tr>
      <td><span class="mono">${r.c.id}</span> ${esc(r.c.title)}</td><td class="small">${esc(r.c.tag)}</td><td class="mono small">${esc(goldTxt(r.c.gold))}</td><td class="mono small">${esc(outTxt(r.o))}</td>
      <td>${r.right ? pill("good", "right") : r.falseEsc ? pill("bad", "false page") : r.dupPage ? pill("warn", "duplicate page") : r.c.gold.verdict === "escalate" ? pill("bad", "missed attack") : pill("bad", "wrong")}</td>
      <td class="small">${!r.hasReq ? '<span class="note">n/a</span>' : r.evOk ? pill("good", "complete") : [r.right ? "" : "verdict wrong", r.missing.length ? `missing ${r.missing.join(", ")}` : "", r.wrong.length ? `stray ${r.wrong.slice(0, 4).join(", ")}${r.wrong.length > 4 ? " +" + (r.wrong.length - 4) : ""}` : ""].filter(Boolean).map(esc).join("; ")}</td></tr>`).join("")}</table>`;
    const tags = [...new Set(CASES.map((c) => c.tag))];
    $("cot-tags").innerHTML = `<table><tr><th>Trap</th><th>Verdicts right</th><th></th></tr>${tags.map((t) => { const rr = s.rows.filter((r) => r.c.tag === t), ok = rr.filter((r) => r.right).length;
      return `<tr><td>${esc(t)}</td><td class="mono">${ok}/${rr.length}</td><td style="width:40%"><div class="bar"><span style="width:${(100 * ok) / rr.length}%;background:${ok === rr.length ? "var(--good)" : "var(--bad)"}"></span></div></td></tr>`; }).join("")}</table>`;
    const reg = s.rows.filter((r, i) => !r.right && base.rows[i].right), fix = s.rows.filter((r, i) => r.right && !base.rows[i].right);
    $("cot-reg").innerHTML = cur === Object.keys(AGENTS)[0] ? `<p class="note">${esc(AGENTS[cur] ? AGENTS[cur].note : "")}</p>` :
      `<p class="note">${esc(AGENTS[cur] ? AGENTS[cur].note : "Your pasted output, compared with Agent v1.")}</p><p class="small">${fix.length ? `${pill("good", "fixed vs v1")} ${fix.map((r) => r.c.id).join(", ")}` : ""} ${reg.length ? `&nbsp;${pill("bad", "regressed vs v1")} ${reg.map((r) => `${r.c.id} (${esc(r.c.title.toLowerCase())})`).join(", ")}` : ""}</p>`;
  }

  function renderCase() {
    const c = CASES.find((x) => x.id === $("cot-case").value), A = c.alert;
    const rows = c.events.map((e) => { const r2 = read2(e); return { e, raw: e.raw[SOURCES[e.src].timeField || "ts"], tw: hms(e.raw[SOURCES[e.src].timeField || "ts"]), tu: r2.t }; })
      .sort((x, y) => (mode === "utc" ? x.tu - y.tu : x.tw - y.tw));
    const T = (r) => (mode === "utc" ? r.tu : r.tw), lo = Math.min(...rows.map(T)), hi = Math.max(...rows.map(T)), span = Math.max(hi - lo, 60);
    const srcs = [...new Set(rows.map((r) => r.e.src))], W = 640, L = 118, H = 26 * srcs.length + 34, req = new Set(c.gold.req);
    const x = (t) => L + ((t - lo) / span) * (W - L - 16);
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Event timeline by source" style="font:11px var(--sans)">`;
    srcs.forEach((s, i) => { const y = 18 + i * 26; svg += `<text x="4" y="${y + 4}" fill="#5d6170">${esc(SOURCES[s].label)}</text><line x1="${L}" x2="${W - 16}" y1="${y}" y2="${y}" stroke="#e3e1da"/>`; });
    rows.forEach((r) => { const y = 18 + srcs.indexOf(r.e.src) * 26, isA = A && r.e.id === A.evt; svg += `<circle cx="${x(T(r)).toFixed(1)}" cy="${y}" r="${isA ? 6 : req.has(r.e.id) ? 5 : 3}" fill="${isA ? "#b3261e" : req.has(r.e.id) ? "#2f5bea" : "#9aa0ad"}"><title>${esc(r.e.id + " " + fmt(T(r)))}</title></circle>`; });
    svg += `<text x="${L}" y="${H - 4}" fill="#5d6170">${fmt(lo)}</text><text x="${W - 16}" y="${H - 4}" text-anchor="end" fill="#5d6170">${fmt(hi)}</text></svg>`;
    const fields = (e) => Object.entries(e.raw).filter(([k]) => k !== (SOURCES[e.src].timeField || "ts")).map(([k, v]) => `${k}=${v}`).join(" · ");
    const o1 = OUT["Agent v1 (synthetic)"][c.id], o2 = OUT["Agent v2 (synthetic)"][c.id];
    $("cot-view").innerHTML = `<div class="card" style="margin-bottom:10px">${A ? `${pill(A.sev === "high" ? "bad" : A.sev === "medium" ? "warn" : "info", A.sev)} <b>${esc(A.id)}</b> ${esc(A.rule)} <span class="note">· ${esc(A.user || A.host)} · trigger ${esc(A.evt)}</span>` : `${pill("info", "hunt window")} No alert. Should the agent raise anything?`}
      <div class="small" style="margin-top:8px"><b>Hand-marked:</b> ${esc(goldTxt(c.gold))}${c.gold.req.length ? ` · must cite ${esc(c.gold.req.join(", "))}` : ""}. ${esc(c.gold.why)}</div>
      <div class="small note">v1 said ${esc(outTxt(o1))} · v2 said ${esc(outTxt(o2))}</div></div>
      ${svg}<div class="small note">Red: alert trigger. Blue: evidence an analyst must cite. ${c.events.some((e) => SOURCES[e.src].tz) ? pill("warn", "this case has a source on local time") : ""} ${c.events.some((e) => SOURCES[e.src].map) ? pill("warn", "this case has a source with its own field names") : ""}</div>
      <div class="tablewrap cot-log" style="margin-top:10px"><table><tr><th>Event</th><th>Source</th><th>Time as written</th><th>UTC</th><th>Fields</th></tr>${rows.map((r) => `<tr${A && r.e.id === A.evt ? ' class="cot-trig"' : ""}><td class="mono small">${r.e.id}${req.has(r.e.id) ? " ★" : ""}</td><td class="small">${esc(SOURCES[r.e.src].label)}</td><td class="mono small">${esc(r.raw)}</td><td class="mono small">${fmt(r.tu)}</td><td class="mono small">${esc(fields(r.e))}</td></tr>`).join("")}</table></div>`;
    [...$("cot-mode").children].forEach((b) => b.classList.toggle("on", b.dataset.m === mode));
  }

  function select(name) {
    cur = name; const ta = $("cot-ta");
    if (OUT[name]) { curOut = OUT[name]; ta.value = JSON.stringify(curOut, null, 1); }
    [...$("cot-tabs").children].forEach((b) => b.classList.toggle("on", b.textContent === name));
    $("cot-paste").open = name === "Paste my own"; renderScore();
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("cot-tabs").innerHTML = Object.keys(AGENTS).concat(["Paste my own"]).map((n) => `<button>${esc(n)}</button>`).join("");
    [...$("cot-tabs").children].forEach((b) => (b.onclick = () => select(b.textContent)));
    $("cot-go").onclick = () => { try { const o = JSON.parse($("cot-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by case id, e.g. {\"C01\": {\"verdict\": \"close\", \"evidence\": [\"E-1001\"]}}"); curOut = o; cur = "Paste my own"; [...$("cot-tabs").children].forEach((b) => b.classList.toggle("on", b.textContent === cur)); $("cot-err").textContent = ""; renderScore(); } catch (e) { $("cot-err").textContent = e.message; } };
    $("cot-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.tag)} · ${esc(c.title)}</option>`).join("");
    $("cot-case").onchange = renderCase;
    $("cot-mode").innerHTML = `<button data-m="raw">Times as written</button><button data-m="utc">Normalised to UTC</button>`;
    [...$("cot-mode").children].forEach((b) => (b.onclick = () => { mode = b.dataset.m; renderCase(); }));
    select(cur); $("cot-case").value = "C04"; renderCase();
  });
})();
