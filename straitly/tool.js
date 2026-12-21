/* LLM gateway routing and failover test set (demo). An invented rate card (four models, three providers, pooled
   per-1M-token prices with context limits, tool-call formats and usage field names that differ by provider) and twelve
   request traces with hard cases planted on purpose: the same model with a smaller context or a different tool-call
   format at a second provider, a stream that breaks mid-way and fails over, a cached prompt whose provider reports
   cache hits under another field name, a child key whose budget runs out mid-stream, an error that should fail fast,
   and plain requests. Each request is marked by hand with the right route, response format and charge. Each gateway
   release is a set of behaviours; a small simulator routes every trace, bills it in exact integer units
   (1 unit = 0.00000001 USD = one token at one cent per 1M tokens), and the checker reports wrong routes, double
   charges and budget overruns. Every model, provider, price and key is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const nf = (n) => n.toLocaleString("en-US"); // token counts only, never ids
  // Exact money: integer units of 1e-8 USD, printed without floating point.
  function usd(u) {
    const neg = u < 0, a = Math.abs(u), whole = Math.floor(a / 1e8), frac = String(a % 1e8).padStart(8, "0").replace(/0+$/, "");
    return `${neg ? "-" : ""}$${whole}.${frac.length < 2 ? frac.padEnd(2, "0") : frac}`;
  }

  // Rate card: pooled prices in US cents per 1M tokens (input, cached input, output). Invented.
  const OFFERS = {
    "Model K": [{ p: "Provider R", in: 200, cached: 20, out: 1000, ctx: 64000, tools: "standard", cacheField: "cached_tokens" }, { p: "Provider Q", in: 240, cached: 24, out: 1200, ctx: 200000, tools: "standard", cacheField: "cached_tokens" }],
    "Model L": [{ p: "Provider S", in: 32, cached: 3, out: 128, ctx: 128000, tools: "standard", cacheField: "cached_tokens" }, { p: "Provider Q", in: 40, cached: 4, out: 160, ctx: 128000, tools: "standard", cacheField: "cached_tokens" }],
    "Model M": [{ p: "Provider S", in: 120, cached: 12, out: 480, ctx: 128000, tools: "blocks", cacheField: "cached_tokens" }, { p: "Provider Q", in: 150, cached: 15, out: 600, ctx: 128000, tools: "standard", cacheField: "cached_tokens" }],
    "Model N": [{ p: "Provider S", in: 300, cached: 30, out: 1500, ctx: 128000, tools: "standard", cacheField: "cache_read_tokens" }, { p: "Provider R", in: 320, cached: 32, out: 1600, ctx: 128000, tools: "standard", cacheField: "cached_tokens" }],
  };
  Object.values(OFFERS).forEach((list) => list.sort((a, b) => a.in + a.out - (b.in + b.out)));
  const KEYS = { "ck-9010": { label: "team key, prepaid balance", left: 5000000000 }, "ck-9031": { label: "child key, lifetime budget", left: 3150000 }, "ck-9032": { label: "child key, daily cap", left: 50000000 } };
  const RULES = ["Route to the cheapest offer whose context limit fits the prompt plus max_tokens.",
    "Return tool calls in the standard format, whatever format the provider uses.",
    "A 429 or 5xx before the first token fails over to the next offer at once. A stream that breaks is replayed from the start on the next offer and the client is told to discard the partial reply.",
    "Bill only the attempt that completes; failed attempts are free.",
    "Cached input is billed at the cached rate, whichever usage field the provider reports it in.",
    "A key's budget is metered during a stream in 100-token chunks; the stream ends before a chunk that would pass the budget.",
    "A 400 is the caller's error: return it at once, with no retry."];

  // Twelve traces. script: what each provider does on this request. gold: marked by hand (route, status, format, charge in units).
  const REQS = [
    { id: "S1", cat: "provider differences", title: "Long prompt, same model, smaller context at the cheaper provider", key: "ck-9010", model: "Model K", stream: false, tools: false, prompt: 90000, cached: 0, maxOut: 4000, out: 2400, script: {},
      gold: { route: ["Provider Q:ok"], status: 200, format: "standard chat completion", charge: 24480000 } },
    { id: "S2", cat: "provider differences", title: "Tool call where the cheaper provider uses another tool-call format", key: "ck-9010", model: "Model M", stream: false, tools: true, prompt: 3200, cached: 0, maxOut: 1000, out: 180, script: {},
      gold: { route: ["Provider S:ok"], status: 200, format: "standard tool_calls", charge: 470400 } },
    { id: "S3", cat: "failover during stream", title: "Stream breaks after 700 tokens and fails over", key: "ck-9010", model: "Model K", stream: true, tools: false, prompt: 12000, cached: 0, maxOut: 2000, out: 1500, script: { "Provider R": { drop: 700 } },
      gold: { route: ["Provider R:dropped after 700 tokens", "Provider Q:ok"], status: 200, format: "standard stream chunks", charge: 4680000 } },
    { id: "S4", cat: "failover during stream", title: "Stream gets a 503 before the first token", key: "ck-9010", model: "Model L", stream: true, tools: false, prompt: 2000, cached: 0, maxOut: 1000, out: 300, script: { "Provider S": { status: 503 } },
      gold: { route: ["Provider S:503", "Provider Q:ok"], status: 200, format: "standard stream chunks", charge: 128000 } },
    { id: "S5", cat: "cached prompt pricing", title: "Cache hits reported under another usage field", key: "ck-9010", model: "Model N", stream: false, tools: false, prompt: 40000, cached: 32000, maxOut: 2000, out: 800, script: {},
      gold: { route: ["Provider S:ok"], status: 200, format: "standard chat completion", charge: 4560000 } },
    { id: "S6", cat: "cached prompt pricing", title: "Cache hits reported in the usual field", key: "ck-9010", model: "Model K", stream: false, tools: false, prompt: 20000, cached: 16000, maxOut: 1000, out: 500, script: {},
      gold: { route: ["Provider R:ok"], status: 200, format: "standard chat completion", charge: 1620000 } },
    { id: "S7", cat: "child key budget", title: "Long stream on a child key with little budget left", key: "ck-9031", model: "Model K", stream: true, tools: false, prompt: 6000, cached: 0, maxOut: 4000, out: 4000, script: {},
      gold: { route: ["Provider R:ok"], status: 200, format: "standard stream chunks", charge: 3100000 } },
    { id: "S8", cat: "child key budget", title: "Short stream well inside a child key's cap", key: "ck-9032", model: "Model L", stream: true, tools: false, prompt: 1500, cached: 0, maxOut: 1000, out: 600, script: {},
      gold: { route: ["Provider S:ok"], status: 200, format: "standard stream chunks", charge: 124800 } },
    { id: "S9", cat: "errors not to retry", title: "Invalid tool schema: every provider returns 400", key: "ck-9010", model: "Model M", stream: false, tools: true, prompt: 2500, cached: 0, maxOut: 1000, out: 0, script: { "Provider S": { status: 400 }, "Provider Q": { status: 400 } },
      gold: { route: ["Provider S:400"], status: 400, format: "error", charge: 0 } },
    { id: "S10", cat: "errors not to retry", title: "Rate limited at the first provider", key: "ck-9010", model: "Model L", stream: false, tools: false, prompt: 5000, cached: 0, maxOut: 1000, out: 400, script: { "Provider S": { status: 429 } },
      gold: { route: ["Provider S:429", "Provider Q:ok"], status: 200, format: "standard chat completion", charge: 264000 } },
    { id: "S11", cat: "plain request", title: "Short chat request", key: "ck-9010", model: "Model L", stream: false, tools: false, prompt: 1200, cached: 0, maxOut: 500, out: 250, script: {},
      gold: { route: ["Provider S:ok"], status: 200, format: "standard chat completion", charge: 70400 } },
    { id: "S12", cat: "plain request", title: "Short stream", key: "ck-9010", model: "Model K", stream: true, tools: false, prompt: 3000, cached: 0, maxOut: 2000, out: 900, script: {},
      gold: { route: ["Provider R:ok"], status: 200, format: "standard stream chunks", charge: 1500000 } },
  ];

  const RELEASES = {
    "Router v1": { route: "cheapest_price", tools: "translate", billing: "bill_every_attempt", usage: "read_one_field", budget: "check_at_start", errors: "retry_all" },
    "Router v2": { route: "cheapest_that_fits", tools: "pass_through", billing: "bill_final_attempt", usage: "read_one_field", budget: "meter_during_stream", errors: "fail_fast_4xx" },
  };
  const OPTIONS = {
    route: [["cheapest_price", "cheapest offer"], ["cheapest_that_fits", "cheapest offer whose context fits"]],
    tools: [["pass_through", "pass the provider's tool calls through"], ["translate", "translate tool calls to the standard format"]],
    billing: [["bill_every_attempt", "bill every attempt's usage"], ["bill_final_attempt", "bill only the attempt that completes"]],
    usage: [["read_one_field", "read cached_tokens only"], ["normalise", "map each provider's cache field"]],
    budget: [["check_at_start", "check the budget at the start"], ["meter_during_stream", "meter the budget during the stream"]],
    errors: [["retry_all", "retry every error with backoff"], ["fail_fast_4xx", "fail over on 429 and 5xx, return 400 at once"], ["fail_fast_all", "return every error at once"]],
  };
  const LABEL = { route: "Routing", tools: "Tool-call format", billing: "Billing on failover", usage: "Cached token usage", budget: "Key budgets", errors: "Error handling" };
  let custom = Object.assign({}, RELEASES["Router v2"]);

  // Simulator: trace + behaviours -> attempts, status, format, billed usage, charge.
  const BACKOFF = [1, 2, 4], TIMEOUT = 8, ERR_LAT = 0.5;
  function costOf(o, u, cfg) {
    const c = cfg.usage === "normalise" || o.cacheField === "cached_tokens" ? u.cached : 0;
    return (u.prompt - c) * o.in + c * o.cached + u.out * o.out;
  }
  function simulate(Q, cfg) {
    const all = OFFERS[Q.model], cands = cfg.route === "cheapest_that_fits" ? all.filter((o) => o.ctx >= Q.prompt + Q.maxOut) : all.slice();
    const attempts = [], bills = [], left = KEYS[Q.key].left;
    let status = null, format = "error", finish = "", t = 0, i = 0, n = 0, delivered = 0;
    const billed = () => bills.reduce((s, b) => s + b.cost, 0);
    while (true) {
      const o = cfg.errors === "retry_all" ? cands[n % cands.length] : cands[i];
      if (!o || (cfg.errors === "retry_all" && n >= 4)) { if (status === null) status = 400; break; }
      n++;
      let ev = Q.script[o.p] || "ok";
      if (Q.prompt + Q.maxOut > o.ctx) ev = { status: 400, msg: "context length exceeded" };
      if (ev === "ok") {
        let out = Q.out;
        if (Q.stream && cfg.budget === "meter_during_stream") {
          const room = left - (cfg.billing === "bill_every_attempt" ? billed() : 0), base = costOf(o, { prompt: Q.prompt, cached: Q.cached, out: 0 }, cfg);
          let k = 0; while (k + 100 <= Q.out && base + (k + 100) * o.out <= room) k += 100;
          if (k < Q.out && base + Q.out * o.out > room) { out = k; finish = "key budget reached"; }
        }
        delivered = out;
        attempts.push({ p: o.p, res: "ok", note: `${nf(out)} output tokens` });
        bills.push({ p: o.p, o, u: { prompt: Q.prompt, cached: Q.cached, out }, cost: costOf(o, { prompt: Q.prompt, cached: Q.cached, out }, cfg), final: true });
        status = 200; format = Q.tools ? (o.tools === "standard" || cfg.tools === "translate" ? "standard tool_calls" : "provider tool blocks") : Q.stream ? "standard stream chunks" : "standard chat completion";
        break;
      }
      if (ev.drop) {
        attempts.push({ p: o.p, res: `dropped after ${ev.drop} tokens`, note: "connection lost mid-stream" });
        bills.push({ p: o.p, o, u: { prompt: Q.prompt, cached: Q.cached, out: ev.drop }, cost: costOf(o, { prompt: Q.prompt, cached: Q.cached, out: ev.drop }, cfg), final: false });
        if (cfg.errors === "fail_fast_all") { status = 502; break; }
        i++; continue;
      }
      attempts.push({ p: o.p, res: String(ev.status), note: ev.msg || (ev.status === 400 ? "invalid request" : ev.status === 429 ? "rate limited" : "provider unavailable") });
      t += ERR_LAT; status = ev.status;
      const retryable = ev.status === 429 || ev.status >= 500;
      if (cfg.errors === "retry_all") {
        if (n >= 4) break;
        t += BACKOFF[n - 1];
        if (t >= TIMEOUT) { status = "timeout"; t = TIMEOUT; break; }
        continue;
      }
      if (cfg.errors === "fail_fast_4xx" && retryable) { i++; continue; }
      break;
    }
    const charged = cfg.billing === "bill_every_attempt" ? bills : bills.filter((b) => b.final);
    const charge = charged.reduce((s, b) => s + b.cost, 0);
    return { attempts, bills, status, format: status === 200 ? format : "error", finish: status === 200 ? finish || "stop" : "", charge, billedAttempts: charged.length, delivered, waited: t, left };
  }
  function check(Q, cfg) {
    const s = simulate(Q, cfg), route = s.attempts.map((a) => `${a.p}:${a.res}`);
    const wrongRoute = route.join("|") !== Q.gold.route.join("|") || String(s.status) !== String(Q.gold.status);
    const wrongFormat = !wrongRoute && s.format !== Q.gold.format;
    const delta = s.charge - Q.gold.charge, double = s.billedAttempts > 1, overrun = s.charge > s.left;
    const wrongCharge = delta !== 0;
    return Object.assign(s, { Q, route, wrongRoute, wrongFormat, delta, double, overrun, wrongCharge, ok: !wrongRoute && !wrongFormat && !wrongCharge });
  }
  function scoreAll(cfg) {
    const res = REQS.map((Q) => check(Q, cfg)), c = (f) => res.filter(f).length;
    return { res, right: c((r) => r.ok), wrongRoutes: c((r) => r.wrongRoute), doubles: c((r) => r.double), overruns: c((r) => r.overrun), formats: c((r) => r.wrongFormat), charged: res.reduce((s, r) => s + r.charge, 0), gold: REQS.reduce((s, Q) => s + Q.gold.charge, 0) };
  }

  // Rendering.
  function chargeBars(r) {
    const W = 300, max = Math.max(r.charge, r.Q.gold.charge, 1), w = (u) => Math.max(u > 0 ? 2 : 0, Math.round((u / max) * (W - 90)));
    return `<svg viewBox="0 0 ${W} 40" width="100%" style="max-width:${W}px" role="img" aria-label="Charge compared with the right charge"><rect x="0" y="4" width="${w(r.Q.gold.charge)}" height="12" fill="#9a978c"/><text x="${w(r.Q.gold.charge) + 6}" y="14" font-size="10" fill="#5d6170">right ${usd(r.Q.gold.charge)}</text><rect x="0" y="22" width="${w(r.charge)}" height="12" fill="${r.wrongCharge ? "var(--bad)" : "var(--good)"}"/><text x="${w(r.charge) + 6}" y="32" font-size="10" fill="#5d6170">charged ${usd(r.charge)}</text></svg>`;
  }
  const chips = (route, attempts) => route.map((x, k) => { const a = attempts ? attempts[k] : null, ok = x.endsWith(":ok"); return `<span class="pill ${ok ? "good" : "warn"}" title="${a ? esc(a.note) : ""}">${esc(x.replace(":", " · "))}</span>`; }).join(" → ") || '<span class="note small">no attempt</span>';
  let ver = "Router v1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function render() {
    $("sgw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sgw-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(RELEASES["Router v1"]);
    const stat = (v, one, many) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${v === 1 ? one : many}</div></div>`;
    $("sgw-stats").innerHTML = stat(A.wrongRoutes, "wrong route", "wrong routes") + stat(A.doubles, "double charge", "double charges") + stat(A.overruns, "budget overrun", "budget overruns")
      + `<div class="card"><div class="stat" style="color:var(--${A.charged === A.gold ? "good" : "bad"});font-size:22px">${usd(A.charged)}</div><div class="small note">charged in all; right total ${usd(A.gold)}</div></div>`
      + `<div class="card"><div class="stat" style="color:var(--${A.right === REQS.length ? "good" : "warn"})">${A.right}<small> / ${REQS.length}</small></div><div class="small note">requests with the right route, format and charge</div></div>`;
    if (ver === "Router v1") $("sgw-reg").textContent = "Router v1 is the baseline. A request is right when its attempts and final status, its response format and its charge (to the 0.00000001 USD) all match the hand-marked answer.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.Q.id);
      $("sgw-reg").innerHTML = `Against Router v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const cats = [...new Set(REQS.map((Q) => Q.cat))];
    $("sgw-cats").innerHTML = `<div class="label">Requests right, by planted hard case</div>` + cats.map((t) => {
      const xs = A.res.filter((x) => x.Q.cat === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:160px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("sgw-reqs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, pills = x.ok ? '<span class="pill good">right</span>' : [x.wrongRoute ? '<span class="pill bad">wrong route</span>' : "", x.wrongFormat ? '<span class="pill bad">wrong format</span>' : "", x.double ? '<span class="pill bad">double charge</span>' : "", x.overrun ? '<span class="pill bad">budget overrun</span>' : "", x.wrongCharge && !x.double && !x.overrun ? `<span class="pill warn">${x.delta > 0 ? "overcharge" : "undercharge"}</span>` : ""].join(" ");
      const k = KEYS[Q.key], o = OFFERS[Q.model];
      const trace = `<span class="mono">${esc(Q.model)}</span>, ${Q.stream ? "stream" : "no stream"}${Q.tools ? ", with tools" : ""}; prompt ${nf(Q.prompt)} tokens${Q.cached ? ` (${nf(Q.cached)} cached)` : ""}, max_tokens ${nf(Q.maxOut)}${Q.out ? `, full reply ${nf(Q.out)} tokens` : ""}; key <span class="mono">${Q.key}</span> (${esc(k.label)}, ${usd(k.left)} left).`;
      const script = Object.keys(Q.script).length ? Object.entries(Q.script).map(([p, e]) => `${p}: ${e.drop ? `drops the stream after ${e.drop} tokens` : `returns ${e.status}`}`).join("; ") : "every provider answers normally";
      const offers = o.map((f) => `${f.p} (input/cached/output ${f.in}/${f.cached}/${f.out} cents per 1M, ${nf(f.ctx)} context, ${f.tools === "standard" ? "standard" : "block"} tool calls, cache field ${f.cacheField})`).join("; ");
      const bill = x.bills.length ? `<div class="small" style="margin-top:4px">${billLines(x)}</div>` : "";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ${esc(Q.title)}</b><span><span class="pill info">${Q.cat}</span> ${pills}</span></div>
        <p class="small" style="margin:6px 0">${trace}<br>Offers, cheapest first: ${esc(offers)}.<br>Trace: ${esc(script)}.</p>
        <div class="grid2"><div><div class="label">${esc(ver)}</div><div>${chips(x.route, x.attempts)}</div><div class="small" style="margin-top:6px">Status <b>${x.status}</b>${x.status === "timeout" ? ` (client gave up at ${TIMEOUT} s)` : ""}; format <b>${esc(x.format)}</b>${x.finish ? `; finish ${esc(x.finish)}` : ""}${x.waited ? `; waited ${x.waited} s on errors and backoff` : ""}</div>${bill}</div>
        <div><div class="label">Right answer (marked by hand)</div><div>${chips(Q.gold.route)}</div><div class="small" style="margin-top:6px">Status <b>${Q.gold.status}</b>; format <b>${esc(Q.gold.format)}</b>; charge <b>${usd(Q.gold.charge)}</b></div></div></div>${chargeBars(x)}</div>`;
    }).join("") || '<p class="note">Every request is right for this release.</p>';
  }
  function billLines(x) {
    const cfg = cfgOf(ver);
    return x.bills.map((b) => {
      const o = b.o, u = b.u, c = cfg.usage === "normalise" || o.cacheField === "cached_tokens" ? u.cached : 0, billedHere = cfg.billing === "bill_every_attempt" || b.final;
      return `<span class="mono">${esc(b.p)}: ${nf(u.prompt - c)} × ${o.in} + ${nf(c)} × ${o.cached} + ${nf(u.out)} × ${o.out} = ${nf(b.cost)} units = ${usd(b.cost)}, ${billedHere ? "billed" : "not billed"}</span>`;
    }).join("<br>");
  }
  function renderStatic() {
    $("sgw-custom").innerHTML = `<div class="label">Build your own gateway behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sgw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sgw-rules").innerHTML = `<div class="label">Rules the answers were marked by</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented rules for an invented gateway. Costs: tokens × cents per 1M tokens = units of 0.00000001 USD.</p>`;
    $("sgw-rates").innerHTML = `<div class="tablewrap"><table class="small"><thead><tr><th>Model</th><th>Provider</th><th>Input</th><th>Cached input</th><th>Output</th><th>Context</th><th>Tool calls</th><th>Cache field</th></tr></thead><tbody>${Object.entries(OFFERS).map(([m, list]) => list.map((f) => `<tr><td>${m}</td><td>${f.p}</td><td class="mono">${usd(f.in * 1000000)}</td><td class="mono">${usd(f.cached * 1000000)}</td><td class="mono">${usd(f.out * 1000000)}</td><td class="mono">${nf(f.ctx)}</td><td>${f.tools === "standard" ? "standard format" : "block format"}</td><td class="mono">${f.cacheField}</td></tr>`).join("")).join("")}</tbody></table></div><p class="note small">Pooled prices per 1M tokens, invented. Keys: ${Object.entries(KEYS).map(([k, v]) => `<span class="mono">${k}</span> ${esc(v.label)}, ${usd(v.left)} left`).join("; ")}.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sgw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("sgw-filter").onchange = () => { onlyBad = $("sgw-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sgw-c-" + k).onchange = () => { custom[k] = $("sgw-c-" + k).value; render(); }));
    render();
  });
})();
