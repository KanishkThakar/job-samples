/* Telemetry query correctness test set (demo). Seven small synthetic datasets (logs, traces, metrics) for invented
   services, with hard cases planted on purpose: a field whose type changes halfway through, late and out-of-order
   events, duplicate spans resent by a retrying collector, a percentile over sparse buckets, an OpenTelemetry attribute
   sent nested by one SDK and flattened by another, and clean streams that should summarize simply. Every query has an
   answer marked by hand. Each engine build is a set of behaviours replayed by a small query engine and scored for wrong
   counts, shifted bins and mismatched percentiles. Query text is APL-style for display; services and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sec = (t) => { const p = t.split(":").map(Number); return p[0] * 3600 + p[1] * 60 + (p[2] || 0); };
  const hms = (x) => [Math.floor(x / 3600), Math.floor(x / 60) % 60, x % 60].map((v) => String(v).padStart(2, "0")).join(":");
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAY = "2026-11-12";
  const BIN = 60, GRACE = 60; // one-minute bins; a sealed rollup accepts events up to 60 s after the bin closes

  // Dense route for the percentile case: 40 requests to /api/cart, 8 per minute, 58 to 91 ms. Seeded, so fixed.
  function cartRequests() {
    const r = rng(4417), out = [];
    for (let m = 0; m < 5; m++) {
      const secs = []; while (secs.length < 8) { const s = 1 + Math.floor(r() * 58); if (!secs.includes(s)) secs.push(s); }
      secs.sort((a, b) => a - b).forEach((s) => out.push({ _time: hms(36000 + m * 60 + s), route: "/api/cart", status: 200, req_duration_ms: 58 + Math.floor(r() * 34), client_ip: "198.51.100." + (10 + Math.floor(r() * 80)) }));
    }
    return out;
  }
  const refunds = [["10:00:20", 38, 14], ["10:01:45", 44, 15], ["10:03:05", 1650, 16], ["10:04:30", 52, 17]]
    .map(([t, d, ip]) => ({ _time: t, route: "/api/refunds", status: 200, req_duration_ms: d, client_ip: "198.51.100." + ip }));

  const L = (t, route, status, ms, ip, extra) => Object.assign({ _time: t, route, status, req_duration_ms: ms, client_ip: "203.0.113." + ip }, extra || {});
  const W = (a, b) => `where _time >= datetime(${DAY}T${a}Z) and _time < datetime(${DAY}T${b}Z)`;

  // Cases. events: what was ingested, in ingest order; arrived = ingest time (defaults to 1 s after _time).
  // queries[].expect: answer marked by hand, keyed by group ("" for a single value).
  const CASES = [
    { id: "A1", trap: "type-changing field", ds: "quoll-gateway-logs", kind: "logs",
      title: "status turns from a number into a string after a collector change at 10:03",
      why: "The same field arrives as 503 and later as \"503\". Both are the same status code and must be counted together.",
      events: [L("10:00:04", "/api/cart", 200, 61, 21), L("10:00:31", "/api/checkout", 503, 2210, 40), L("10:01:12", "/api/cart", 200, 66, 21), L("10:01:40", "/api/checkout", 500, 1880, 55),
        L("10:02:05", "/api/coupons", 404, 9, 63), L("10:02:38", "/api/cart", 200, 70, 77), L("10:02:59", "/api/checkout", 200, 141, 40),
        L("10:03:10", "/api/cart", "200", 64, 21), L("10:03:44", "/api/checkout", "502", 3010, 55), L("10:04:02", "/api/checkout", "503", 2420, 40), L("10:04:30", "/api/cart", "200", 59, 77), L("10:04:51", "/api/coupons", "429", 4, 63)],
      queries: [
        { apl: "| where status >= 500 | summarize count()", where: { f: "status", op: ">=", v: 500 }, agg: { fn: "count" }, expect: { "": 4 } },
        { apl: "| summarize count() by status", by: "status", agg: { fn: "count" }, expect: { 200: 6, 404: 1, 429: 1, 500: 1, 502: 1, 503: 2 } }] },
    { id: "A2", trap: "late and out-of-order events", ds: "brindle-checkout-logs", kind: "logs",
      title: "Mobile clients flush buffered events minutes after they happened",
      why: "Bins follow the event's own _time. An event that arrives late still belongs to the minute it happened in, and an event from before the window stays out even if it arrives inside it.",
      events: [["10:00:12"], ["10:00:47"], ["10:01:05"], ["10:01:30"], ["09:58:50", "10:01:20"], ["10:02:10"], ["10:02:40"], ["10:00:55", "10:03:40"],
        ["10:03:15"], ["10:03:20"], ["10:04:05"], ["10:04:40"], ["10:02:20", "10:04:55"], ["10:01:50", "10:06:30"]]
        .map(([t, a], i) => ({ _time: t, arrived: a, event: ["cart.viewed", "checkout.started", "payment.submitted"][i % 3], app_version: "7.2." + (i % 4), session_id: "ses-90" + String(i + 10) })),
      queries: [
        { apl: `| ${W("10:00:00", "10:05:00")} | summarize count() by bin(_time, 1m)`, window: ["10:00:00", "10:05:00"], by: { bin: BIN }, agg: { fn: "count" }, expect: { "10:00": 3, "10:01": 3, "10:02": 3, "10:03": 2, "10:04": 2 } },
        { apl: `| ${W("10:00:00", "10:05:00")} | summarize count()`, window: ["10:00:00", "10:05:00"], agg: { fn: "count" }, expect: { "": 13 } }] },
    { id: "A3", trap: "duplicate spans", ds: "larkspur-traces", kind: "traces",
      title: "A collector retried one export batch, so three spans arrived twice",
      why: "A resent span keeps its trace_id and span_id. It is one unit of work and must be counted once.",
      events: (() => {
        const S = (t, tr, sp, parent, name, svc, ms) => ({ _time: t, trace_id: tr, span_id: sp, parent_span_id: parent, name, "service.name": svc, duration_ms: ms });
        const a = [S("10:10:01", "tr-9a01", "sp-9101", null, "POST /checkout", "checkout-api", 182), S("10:10:01", "tr-9a01", "sp-9102", "sp-9101", "reserve stock", "inventory-svc", 41),
          S("10:10:01", "tr-9a01", "sp-9103", "sp-9101", "charge card", "payments-svc", 96), S("10:10:01", "tr-9a01", "sp-9104", "sp-9103", "INSERT orders", "orders-db", 12),
          S("10:10:04", "tr-9a02", "sp-9105", null, "GET /cart", "checkout-api", 35), S("10:10:04", "tr-9a02", "sp-9106", "sp-9105", "load cart", "cart-svc", 22), S("10:10:04", "tr-9a02", "sp-9107", "sp-9106", "SELECT carts", "orders-db", 7)];
        const retry = [a[2], a[3], a[5]].map((s) => Object.assign({}, s, { arrived: "10:10:35" }));
        return a.concat(retry);
      })(),
      queries: [
        { apl: "| summarize count() by ['service.name']", by: "service.name", agg: { fn: "count" }, expect: { "checkout-api": 2, "inventory-svc": 1, "payments-svc": 1, "orders-db": 2, "cart-svc": 1 } },
        { apl: "| summarize sum(duration_ms) by ['service.name']", by: "service.name", agg: { fn: "sum", f: "duration_ms" }, expect: { "checkout-api": 217, "inventory-svc": 41, "payments-svc": 96, "orders-db": 19, "cart-svc": 22 } }] },
    { id: "A4", trap: "sparse percentile buckets", ds: "quoll-gateway-logs", kind: "logs",
      title: "p95 by route when one route has four requests in five minutes",
      why: "Marked as the nearest-rank p95 over raw values. With only four refunds, the p95 is the slowest one. A match within 5% counts as correct.",
      events: cartRequests().concat(refunds).sort((x, y) => sec(x._time) - sec(y._time)),
      queries: [
        { apl: "| summarize p95 = percentile(req_duration_ms, 95) by route", by: "route", agg: { fn: "pct", f: "req_duration_ms", p: 95 }, expect: { "/api/cart": 87, "/api/refunds": 1650 } }] },
    { id: "A5", trap: "nested attributes", ds: "larkspur-traces", kind: "traces",
      title: "Two SDKs send http.route, one flattened and one nested",
      why: "{\"http.route\": \"/cart\"} and {\"http\": {\"route\": \"/cart\"}} are the same OpenTelemetry attribute and must land in the same group.",
      events: (() => {
        const F = (t, sp, route, ms) => ({ _time: t, trace_id: "tr-9b" + sp.slice(-2), span_id: sp, "service.name": "checkout-api", "http.route": route, duration_ms: ms });
        const N = (t, sp, route, ms) => ({ _time: t, trace_id: "tr-9b" + sp.slice(-2), span_id: sp, service: { name: "loyalty-svc" }, http: { route }, duration_ms: ms });
        return [F("10:20:02", "sp-9201", "/cart", 30), N("10:20:05", "sp-9202", "/cart", 60), F("10:20:09", "sp-9203", "/cart", 34), F("10:20:15", "sp-9204", "/checkout", 120),
          N("10:20:21", "sp-9205", "/points", 45), F("10:20:30", "sp-9206", "/checkout", 110), N("10:20:41", "sp-9207", "/cart", 58), F("10:20:50", "sp-9208", "/cart", 28)];
      })(),
      queries: [
        { apl: "| summarize count() by ['http.route']", by: "http.route", agg: { fn: "count" }, expect: { "/cart": 5, "/checkout": 2, "/points": 1 } },
        { apl: "| where ['http.route'] == \"/cart\" | summarize sum(duration_ms)", where: { f: "http.route", op: "==", v: "/cart" }, agg: { fn: "sum", f: "duration_ms" }, expect: { "": 210 } }] },
    { id: "A6", trap: "clean streams", ds: "quoll-gateway-logs", kind: "logs",
      title: "Four quiet minutes of gateway logs",
      why: "Nothing unusual. Two probes hit /healthz in the same second from the same node, so their lines are identical, but they are two real requests.",
      events: [L("11:00:05", "/api/cart", 200, 64, 21), L("11:00:22", "/api/checkout", 200, 140, 40), L("11:00:48", "/api/cart", 200, 71, 21),
        L("11:01:00", "/healthz", 200, 1, 9, { message: "Health check passed" }), L("11:01:00", "/healthz", 200, 1, 9, { message: "Health check passed" }), L("11:01:37", "/api/cart", 200, 66, 55),
        L("11:02:14", "/api/checkout", 502, 3010, 40), L("11:02:40", "/api/cart", 200, 69, 21), L("11:03:09", "/api/cart", 200, 62, 77), L("11:03:31", "/api/checkout", 200, 133, 55)],
      queries: [
        { apl: `| ${W("11:00:00", "11:04:00")} | summarize count() by bin(_time, 1m)`, window: ["11:00:00", "11:04:00"], by: { bin: BIN }, agg: { fn: "count" }, expect: { "11:00": 3, "11:01": 3, "11:02": 2, "11:03": 2 } },
        { apl: "| where status >= 500 | summarize count()", where: { f: "status", op: ">=", v: 500 }, agg: { fn: "count" }, expect: { "": 1 } }] },
    { id: "A7", trap: "clean streams", ds: "kestrel-node-metrics", kind: "metrics",
      title: "CPU and memory gauges from three nodes, every 15 seconds",
      why: "Nothing unusual. Averages and maxima per host.",
      events: (() => {
        const H = { "kestrel-a1": [[41, 2210], [47, 2240], [44, 2235], [52, 2260]], "kestrel-a2": [[12, 980], [15, 990], [11, 1004], [14, 1001]], "kestrel-b1": [[88, 3550], [91, 3610], [86, 3590], [95, 3640]] };
        const out = []; [0, 15, 30, 45].forEach((s, i) => Object.keys(H).forEach((h) => out.push({ _time: hms(43200 + s), host: h, cpu_pct: H[h][i][0], mem_mb: H[h][i][1] }))); return out;
      })(),
      queries: [
        { apl: "| summarize avg(cpu_pct) by host", by: "host", agg: { fn: "avg", f: "cpu_pct" }, expect: { "kestrel-a1": 46, "kestrel-a2": 13, "kestrel-b1": 90 } },
        { apl: "| summarize max(mem_mb) by host", by: "host", agg: { fn: "max", f: "mem_mb" }, expect: { "kestrel-a1": 2260, "kestrel-a2": 1004, "kestrel-b1": 3640 } }] },
  ];
  CASES.forEach((C) => C.events.forEach((e) => { if (!e.arrived) e.arrived = hms(sec(e._time) + 1); }));

  // Engine builds as behaviours. Custom starts from Build 42 so its two mistakes can be fixed by hand.
  const BUILDS = {
    "Build 41": { types: "first_type", late: "ingest_time", dedup: "none", pct: "bin_avg", nest: "dotted_only" },
    "Build 42": { types: "coerce", late: "seal", dedup: "content_hash", pct: "exact", nest: "unify" },
  };
  const OPTIONS = {
    types: [["first_type", "lock each field to its first seen type"], ["coerce", "read numeric strings as numbers"]],
    late: [["ingest_time", "bin by arrival time"], ["seal", "bin by _time, drop events after the rollup seals"], ["event_time", "bin by _time, accept late events"]],
    dedup: [["none", "keep every event"], ["content_hash", "drop events with identical content"], ["span_key", "drop repeated trace_id + span_id"]],
    pct: [["bin_avg", "average of per-minute percentiles"], ["exact", "nearest rank over raw values"]],
    nest: [["dotted_only", "read the literal dotted key only"], ["unify", "dotted key or nested path"]],
  };
  const LABEL = { types: "Field types", late: "Late events", dedup: "Duplicates", pct: "Percentiles", nest: "Nested attributes" };
  let custom = Object.assign({}, BUILDS["Build 42"]);

  // Query engine.
  const canon = (v) => (v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v));
  const isNumStr = (v) => typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v);
  const nearestRank = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.max(1, Math.ceil((p / 100) * s.length)) - 1]; };
  const binKey = (t) => hms(Math.floor(t / BIN) * BIN).slice(0, 5);
  function load(C, cfg) {
    let evs = C.events.slice();
    if (cfg.dedup === "content_hash") { const seen = new Set(); evs = evs.filter((e) => { const o = Object.assign({}, e); delete o.arrived; const k = canon(o); if (seen.has(k)) return false; seen.add(k); return true; }); }
    if (cfg.dedup === "span_key") { const seen = new Set(); evs = evs.filter((e) => { if (!e.trace_id || !e.span_id) return true; const k = e.trace_id + "/" + e.span_id; if (seen.has(k)) return false; seen.add(k); return true; }); }
    const raw = (e, f) => { if (f in e) return e[f]; if (cfg.nest !== "unify") return undefined; let o = e; for (const p of f.split(".")) { if (o && typeof o === "object" && p in o) o = o[p]; else return undefined; } return o; };
    const lock = {}; // first seen type per field, in arrival order
    const byArrival = evs.slice().sort((a, b) => sec(a.arrived) - sec(b.arrived));
    const get = (e, f) => {
      const v = raw(e, f); if (v === undefined || v === null) return null;
      if (cfg.types === "first_type") { if (!(f in lock)) { const first = byArrival.map((x) => raw(x, f)).find((x) => x !== undefined && x !== null); lock[f] = typeof first; } if (typeof v !== lock[f]) return null; }
      return v;
    };
    const num = (v) => (typeof v === "number" ? v : cfg.types === "coerce" && isNumStr(v) ? Number(v) : null);
    const key = (v) => (v === null ? "(no value)" : cfg.types === "coerce" && isNumStr(v) ? String(Number(v)) : String(v));
    return { evs, get, num, key };
  }
  function runQuery(C, q, cfg) {
    const D = load(C, cfg);
    const tOf = (e) => (cfg.late === "ingest_time" ? sec(e.arrived) : sec(e._time));
    let evs = D.evs;
    if (q.window) { const a = sec(q.window[0]), b = sec(q.window[1]); evs = evs.filter((e) => tOf(e) >= a && tOf(e) < b); }
    if (cfg.late === "seal" && (q.window || q.by && q.by.bin)) evs = evs.filter((e) => sec(e.arrived) <= Math.floor(sec(e._time) / BIN) * BIN + BIN + GRACE);
    if (q.where) evs = evs.filter((e) => { const v = D.get(e, q.where.f); if (q.where.op === ">=") { const n = D.num(v); return n !== null && n >= q.where.v; } return v === q.where.v; });
    const groups = {};
    if (q.by && q.by.bin) { for (let t = sec(q.window[0]); t < sec(q.window[1]); t += BIN) groups[binKey(t)] = []; }
    evs.forEach((e) => { const k = !q.by ? "" : q.by.bin ? binKey(tOf(e)) : D.key(D.get(e, q.by)); (groups[k] = groups[k] || []).push(e); });
    if (!q.by && !groups[""]) groups[""] = [];
    const out = {};
    for (const [k, xs] of Object.entries(groups)) {
      const a = q.agg, vals = a.f ? xs.map((e) => D.num(D.get(e, a.f))).filter((v) => v !== null) : [];
      if (a.fn === "count") out[k] = xs.length;
      else if (a.fn === "sum") out[k] = vals.reduce((s, v) => s + v, 0);
      else if (a.fn === "avg") out[k] = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
      else if (a.fn === "max") out[k] = vals.length ? Math.max(...vals) : null;
      else if (a.fn === "pct") {
        if (cfg.pct === "exact") out[k] = vals.length ? nearestRank(vals, a.p) : null;
        else {
          const per = {}; xs.forEach((e) => { const v = D.num(D.get(e, a.f)); if (v !== null) (per[binKey(sec(e._time))] = per[binKey(sec(e._time))] || []).push(v); });
          const ps = Object.values(per).map((b) => nearestRank(b, a.p)); out[k] = ps.length ? ps.reduce((s, v) => s + v, 0) / ps.length : null;
        }
      }
    }
    return { out, n: D.evs.length };
  }

  // Scoring against the hand marks.
  const close = (q, e, g) => { if (e === undefined || g === undefined || g === null) return false; if (q.agg.fn === "pct") return Math.abs(g - e) <= 0.05 * e; if (q.agg.fn === "avg") return Math.abs(g - e) < 0.005; return g === e; };
  function scoreCase(C, cfg) {
    let wrongCounts = 0, shiftedBins = 0, badPct = 0;
    const qs = C.queries.map((q) => {
      const R = runQuery(C, q, cfg).out;
      const keys = [...new Set([...Object.keys(q.expect), ...Object.keys(R)])];
      const rows = keys.map((k) => ({ k, e: q.expect[k], g: R[k], ok: close(q, q.expect[k], R[k]) }));
      const bad = rows.filter((r) => !r.ok).length;
      let kind = "ok";
      if (bad) {
        if (q.agg.fn === "pct") { kind = "mismatched percentile"; badPct += bad; }
        else if (q.by && q.by.bin) {
          const tot = (o) => Object.values(o).reduce((s, v) => s + (v || 0), 0);
          if (tot(q.expect) === tot(R)) { kind = "shifted bins"; shiftedBins += bad; } else { kind = "wrong count"; wrongCounts += bad; }
        } else { kind = "wrong count"; wrongCounts += bad; }
      }
      return { q, rows, bad, kind };
    });
    return { C, qs, wrongCounts, shiftedBins, badPct, ok: !wrongCounts && !shiftedBins && !badPct, kept: load(C, cfg).evs.length };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => scoreCase(C, cfg));
    const sum = (k) => res.reduce((t, x) => t + x[k], 0);
    return { res, wrongCounts: sum("wrongCounts"), shiftedBins: sum("shiftedBins"), badPct: sum("badPct"), passed: res.filter((x) => x.ok).length,
      queries: res.reduce((t, x) => t + x.qs.length, 0), cells: res.reduce((t, x) => t + x.qs.reduce((u, y) => u + Object.keys(y.q.expect).length, 0), 0) };
  }

  // Rendering.
  let rel = "Build 41", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  const fmtV = (v) => (v === undefined ? '<span class="note">absent</span>' : v === null ? '<span class="note">null</span>' : Number.isInteger(v) ? String(v) : v.toFixed(2));
  function binChart(row) {
    const max = Math.max(1, ...row.map((r) => Math.max(r.e || 0, r.g || 0))), w = 46, h = 70;
    const bars = row.map((r, i) => { const x = 8 + i * w, he = (54 * (r.e || 0)) / max, hg = (54 * (r.g || 0)) / max;
      return `<rect x="${x}" y="${60 - he}" width="16" height="${he}" fill="#c9c6bb"/><rect x="${x + 18}" y="${60 - hg}" width="16" height="${hg}" fill="${r.ok ? "var(--good)" : "var(--bad)"}"/><text x="${x + 17}" y="${h}" font-size="9" text-anchor="middle" fill="#5d6170">${esc(r.k)}</text>`; }).join("");
    return `<svg viewBox="0 0 ${16 + row.length * w} ${h + 2}" width="${16 + row.length * w}" height="${h + 2}" role="img" aria-label="Marked count and build count per bin">${bars}</svg><div class="note small">Grey: marked by hand. Coloured: this build.</div>`;
  }
  function render() {
    $("axq-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("axq-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(BUILDS["Build 41"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("axq-stats").innerHTML = stat(A.wrongCounts, `wrong counts, sums or averages <span class="mono">(result cells)</span>`, A.wrongCounts)
      + stat(A.shiftedBins, `shifted time bins <span class="mono">(total right, bins wrong)</span>`, A.shiftedBins)
      + stat(A.badPct, A.badPct === 1 ? "mismatched percentile" : "mismatched percentiles", A.badPct)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">datasets where every query matches the hand marks (${A.queries} queries)</div></div>`;
    if (rel === "Build 41") $("axq-reg").textContent = "Build 41 is the baseline. A shifted bin is a time bin whose count is wrong while the total over the window is right.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("axq-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((C) => C.trap))];
    $("axq-traps").innerHTML = `<div class="label">Datasets passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("axq-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C;
      const qs = x.qs.map((y) => {
        const body = y.rows.map((r) => `<tr style="background:${r.ok ? "transparent" : "var(--bad-soft)"}"><td class="mono small">${r.k === "" ? "(single value)" : esc(r.k)}</td><td class="small">${fmtV(r.e)}</td><td class="small">${fmtV(r.g)}</td><td>${r.ok ? '<span class="pill good">match</span>' : '<span class="pill bad">mismatch</span>'}</td></tr>`).join("");
        return `<div style="margin-top:10px"><div class="mono small" style="margin-bottom:4px">['${C.ds}'] ${esc(y.q.apl)}</div>${y.bad ? `<span class="pill bad">${y.kind}</span> ` : ""}
          <div class="tablewrap"><table><thead><tr><th>Group</th><th>Marked by hand</th><th>This build</th><th></th></tr></thead><tbody>${body}</tbody></table></div>${y.q.by && y.q.by.bin ? binChart(y.rows) : ""}</div>`;
      }).join("");
      const lines = C.events.map((e) => { const o = Object.assign({}, e); const late = sec(o.arrived) - sec(o._time) > 1; delete o.arrived;
        return `<div class="mono" style="font-size:12px;white-space:pre-wrap;word-break:break-all">${esc(JSON.stringify(o))}${late ? ` <span class="pill warn">arrived ${e.arrived}</span>` : ""}</div>`; }).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="small note" style="margin:4px 0 0">${esc(C.why)}</div>${qs}
        <details style="margin-top:8px"><summary class="small">Dataset ['${C.ds}'], ${C.kind}: ${C.events.length} events ingested, ${x.kept} kept by this build</summary><div style="margin-top:6px">${lines}</div></details></div>`;
    }).join("") || '<p class="note">Every dataset passes on this build.</p>';
  }
  function renderStatic() {
    $("axq-custom").innerHTML = `<div class="label">Build your own engine</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="axq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("axq-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">A numeric field that later arrives as a numeric string is still the same number. Time bins and time windows use the event's own _time, so late events count in the minute they happened. A span resent with the same trace_id and span_id counts once, but identical log lines are separate events. Percentiles are nearest-rank over raw values, matched within 5%. A dotted attribute name and the same path sent as nested objects are one field.</div>
      <p class="note" style="margin:8px 0 0">Placeholder rules chosen for this demo, not a description of how Axiom or APL behave.</p>`;
    $("axq-ref").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Option</th>${Object.keys(BUILDS).map((b) => `<th>${b}</th>`).join("")}</tr></thead><tbody>${Object.keys(OPTIONS).map((k) => `<tr><td class="small">${LABEL[k]}</td>${Object.keys(BUILDS).map((b) => `<td class="small">${esc(OPTIONS[k].find((o) => o[0] === BUILDS[b][k])[1])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="note">All datasets are from one invented day, ${DAY}, in UTC. Services, routes, sessions and IP addresses (documentation ranges) are invented. A sealed rollup in this model accepts events up to ${GRACE} s after its one-minute bin closes.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("axq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("axq-filter").onchange = () => { onlyBad = $("axq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("axq-c-" + k).onchange = () => { custom[k] = $("axq-c-" + k).value; render(); }));
    render();
  });
})();
