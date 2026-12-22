/* Provider fallback and prompt change regression suite (demo). Three mock providers and six requests from
   different app versions, with hard cases planted on purpose: a fallback provider that answers in a different
   JSON shape, a stream cut off halfway and retried, a slow first token, an old app version that never sends a new
   prompt variable, a rate limit used up by one busy user, and a plain request. Each release is a routing and
   prompt config; the tool simulates every request on a millisecond timeline and reports what the app receives,
   what breaks, on which app version, and how long the user waits. All providers, apps and users are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Mock providers: first token delay (ms), tokens per second, and the JSON shape they answer in.
  const PROVIDERS = {
    "Provider 1": { ft: 400, tps: 45, shape: "flat" },
    "Provider 2": { ft: 700, tps: 40, shape: "nested" },
    "Provider 3": { ft: 600, tps: 60, shape: "flat" }
  };
  const APP_TIMEOUT = 8000; // the app gives up (and the phone may dim) after 8 s
  const FIRST_TOKEN_LIMIT = 3000, TOTAL_LIMIT = 30000;
  const RATE = { project: 60, perUser: 20 }; // requests per minute
  const TEMPLATE = "Summarise this note in a {{tone}} tone for {{reader}}: {{note}}";

  // faults: down (fails after ms), cut (stream stops after n tokens), slow (first token delay override)
  const CASES = [
    { id: "M1", tag: "plain request", app: "2.3", user: "U-301", route: ["Provider 1", "Provider 3"], tokens: 90, vars: ["tone", "reader", "note"], faults: {} },
    { id: "M2", tag: "fallback changes JSON shape", app: "2.3", user: "U-302", route: ["Provider 1", "Provider 2"], tokens: 80, vars: ["tone", "reader", "note"], faults: { "Provider 1": { down: 250 } } },
    { id: "M3", tag: "stream cut off and retried", app: "2.1", user: "U-303", route: ["Provider 1", "Provider 3"], tokens: 90, vars: ["tone", "reader", "note"], faults: { "Provider 1": { cut: 36 } } },
    { id: "M4", tag: "slow first token", app: "2.3", user: "U-304", route: ["Provider 2", "Provider 3"], tokens: 120, vars: ["tone", "reader", "note"], faults: { "Provider 2": { slow: 9000 } } },
    { id: "M5", tag: "old app, missing variable", app: "1.4", user: "U-305", route: ["Provider 1", "Provider 3"], tokens: 90, vars: ["reader", "note"], faults: {} },
    { id: "M6", tag: "rate limit hit by one busy user", app: "2.2", user: "U-306", route: ["Provider 1", "Provider 3"], tokens: 90, vars: ["tone", "reader", "note"], faults: {}, rate: { busy: 58, others: 2 } }
  ];
  const DEFAULTS = { tone: "neutral", reader: "the app user", note: "" };

  const OPTIONS = {
    shape: [["normalise", "map every provider to the app's JSON shape"], ["passthrough", "pass provider JSON through"]],
    stream: [["reset", "send a reset event before a retry"], ["append", "retry and keep appending tokens"]],
    timeout: [["first", "fall back if no first token in 3 s"], ["total", "wait up to 30 s before falling back"]],
    vars: [["defaults", "fill missing variables with defaults"], ["raw", "send the template as written"]],
    rate: [["peruser", "cap each user at 20 a minute"], ["project", "one shared limit of 60 a minute"]]
  };
  const LABEL = { shape: "Response shape", stream: "Broken streams", timeout: "Slow providers", vars: "Prompt variables", rate: "Rate limits" };
  const RELEASES = {
    "Release A": { shape: "passthrough", stream: "append", timeout: "total", vars: "defaults", rate: "peruser" },
    "Release B": { shape: "normalise", stream: "reset", timeout: "first", vars: "raw", rate: "project" }
  };
  const custom = { shape: "normalise", stream: "reset", timeout: "first", vars: "defaults", rate: "peruser" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const genMs = (p, n) => Math.round((n / PROVIDERS[p].tps) * 1000);

  function simulate(c, o) {
    const log = [], problems = [];
    let t = 0;
    if (c.rate) {
      const busyCounted = o.rate === "peruser" ? Math.min(c.rate.busy, RATE.perUser) : c.rate.busy;
      const used = busyCounted + c.rate.others + 1;
      log.push(`${t} ms: request is number ${used} this minute against the shared limit of ${RATE.project}`);
      if (used > RATE.project) { problems.push("429 rate limit returned to a user who sent 1 request"); return { log, problems, wait: t, received: "HTTP 429" }; }
    }
    const missing = Object.keys(DEFAULTS).filter((v) => TEMPLATE.includes("{{" + v + "}}") && !c.vars.includes(v));
    let prompt = TEMPLATE;
    c.vars.forEach((v) => (prompt = prompt.replace("{{" + v + "}}", v === "note" ? "(note text)" : v === "tone" ? "friendly" : "a new user")));
    if (missing.length && o.vars === "defaults") missing.forEach((v) => (prompt = prompt.replace("{{" + v + "}}", DEFAULTS[v])));
    if (/\{\{\w+\}\}/.test(prompt)) problems.push("prompt sent with a raw " + prompt.match(/\{\{\w+\}\}/)[0] + " placeholder");
    log.push(`${t} ms: prompt "${prompt}"`);
    let tokens = 0, served = null;
    for (let i = 0; i < c.route.length && !served; i++) {
      const p = c.route[i], f = c.faults[p] || {}, ft = f.slow || PROVIDERS[p].ft, last = i === c.route.length - 1;
      if (f.down) { t += f.down; log.push(`${t} ms: ${p} returned 503, falling back`); continue; }
      const limit = o.timeout === "first" ? FIRST_TOKEN_LIMIT : TOTAL_LIMIT;
      if (ft > limit && !last) { t += limit; log.push(`${t} ms: no first token from ${p}, falling back`); continue; }
      if (f.cut) {
        t += ft + genMs(p, f.cut); tokens += f.cut; log.push(`${t} ms: ${p} stream cut after ${f.cut} tokens, retrying from the start`);
        if (o.stream === "reset") { tokens = 0; log.push(`${t} ms: reset event sent, app clears the partial text`); }
      }
      t += ft + genMs(p, c.tokens); tokens += c.tokens; served = p;
      log.push(`${t} ms: ${p} finished, app holds ${tokens} tokens`);
    }
    if (tokens > c.tokens) problems.push(`${tokens - c.tokens} tokens shown twice`);
    const shape = PROVIDERS[served].shape;
    if (t <= APP_TIMEOUT && shape !== "flat" && o.shape === "passthrough") problems.push("app could not parse the reply: {output:{text}} has no title or summary field");
    const received = shape === "flat" || o.shape === "normalise" ? "{title, summary}" : "{output:{text}}";
    let wait = t;
    if (t > APP_TIMEOUT) { problems.push(`no reply before the app timeout of ${APP_TIMEOUT / 1000} s`); wait = APP_TIMEOUT; }
    return { log, problems, wait, received: t > APP_TIMEOUT ? "timeout error" : received, served };
  }
  const runAll = (o) => CASES.map((c) => ({ c, s: simulate(c, o) }));
  const API = { PROVIDERS, CASES, RELEASES, custom, simulate, runAll, APP_TIMEOUT };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "M1";
  const secs = (ms) => (ms / 1000).toFixed(2) + " s";
  function render() {
    $("mgk-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("mgk-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const ok = R.filter((r) => !r.s.problems.length).length;
    const versions = [...new Set(R.filter((r) => r.s.problems.length).map((r) => r.c.app))].sort();
    const okWaits = R.filter((r) => !r.s.problems.length).map((r) => r.s.wait);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("mgk-stats").innerHTML = st("Requests that work on the device", ok, ok === R.length ? "good" : "warn", "of " + R.length) +
      st("App versions that break", versions.length, versions.length ? "bad" : "good", versions.length ? versions.join(", ") : "none") +
      st("Longest wait among working requests", okWaits.length ? secs(Math.max(...okWaits)) : "none", "info", "app timeout " + APP_TIMEOUT / 1000 + " s");
    const keys = (X) => new Set(X.flatMap((r) => r.s.problems.map((p) => r.c.id + "|" + p)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("mgk-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("mgk-list").innerHTML = `<div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:460px"><thead><tr><th>Request</th><th>App</th><th>Receives</th><th>Wait</th><th></th></tr></thead><tbody>${R.map((r) => `<tr data-k="${r.c.id}" style="cursor:pointer${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><td><b>${r.c.id}</b> <span class="small">${esc(r.c.tag)}</span></td><td class="small">${r.c.app}</td><td class="small mono">${esc(r.s.received)}</td><td class="small">${secs(r.s.wait)}</td><td><span class="pill ${r.s.problems.length ? "bad" : "good"}">${r.s.problems.length ? "breaks" : "works"}</span></td></tr>`).join("")}</tbody></table></div>`;
    const r = R.find((x) => x.c.id === sel);
    $("mgk-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.tag)}: app ${r.c.app}, user ${r.c.user}, route ${esc(r.c.route.join(" then "))}</div>
      <pre class="mono small" style="white-space:pre-wrap">${esc(r.s.log.join("\n"))}</pre>
      ${r.s.problems.length ? `<p class="small">${r.s.problems.map((p) => `<span class="pill bad">${esc(p)}</span>`).join(" ")}</p>` : `<p class="note">The app receives ${esc(r.s.received)} after ${secs(r.s.wait)}.</p>`}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("mgk-custom").innerHTML = `<div class="label">Build your own routing and prompt config</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mgk-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mgk-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mgk-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("mgk-c-" + k).onchange = () => { custom[k] = $("mgk-c-" + k).value; render(); }));
    render();
  });
})();
