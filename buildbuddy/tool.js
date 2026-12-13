/* Rebuild cause benchmark (demo). A small model of a Bazel-style build: nine actions whose cache keys hash their
   inputs, tools, relevant flags and environment, with content-addressed outputs so an unchanged output stops the
   rebuild from spreading. Eight pairs of invocations differ in one change that matters plus changes that do not.
   The benchmark finds the true cause of every pair by replaying each difference on its own, and scores any
   root-cause explanation against it. Targets, files, versions and the key model are simplified and invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fnv = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, "0"); };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // ---- The build: actions, what each one reads, and the target it belongs to. ----
  const ACTIONS = [
    { id: "A1", target: "//proto:api", mn: "ProtoGen", files: ["proto/api.proto"], deps: [], tool: "protoc", flags: [], shellEnv: false },
    { id: "A2", target: "//proto:api", mn: "CppCompile", files: [], deps: ["A1"], tool: "cc", flags: ["--copt", "--compilation_mode"], shellEnv: true },
    { id: "A3", target: "//lib/util:util", mn: "CppCompile", files: ["lib/util/util.cc", "lib/util/util.h"], deps: [], tool: "cc", flags: ["--copt", "--compilation_mode"], shellEnv: true },
    { id: "A4", target: "//lib/net:net", mn: "CppCompile", files: ["lib/net/net.cc", "lib/util/util.h"], deps: [], tool: "cc", flags: ["--copt", "--compilation_mode"], shellEnv: true },
    { id: "A5", target: "//app:server", mn: "CppCompile", files: ["app/main.cc"], deps: ["A1"], tool: "cc", flags: ["--copt", "--compilation_mode"], shellEnv: true },
    { id: "A6", target: "//app:server", mn: "CppLink", files: [], deps: ["A2", "A3", "A4", "A5"], tool: "cc", flags: ["--compilation_mode"], shellEnv: true },
    { id: "A7", target: "//app:server_test", mn: "TestRunner", files: [], deps: ["A6"], tool: null, flags: ["--test_env"], shellEnv: false },
    { id: "A8", target: "//web:bundle", mn: "NodeBundle", files: ["web/index.ts"], deps: [], tool: "node", flags: [], shellEnv: true },
    { id: "A9", target: "//docs:site", mn: "Genrule", files: ["docs/index.md"], deps: [], tool: null, flags: [], shellEnv: true },
  ];
  const TARGETS = [...new Set(ACTIONS.map((a) => a.target))];
  const BASE = {
    flags: { "--compilation_mode": "fastbuild", "--action_env": ["NODE_ENV"] },
    tools: { cc: "clang 17.0.6", protoc: "25.1", node: "20.11.0" },
    env: { HOME: "/home/ci", USER: "ci", NODE_ENV: "development" },
    meta: { COMMIT_SHA: "9f3a2c1", BUILD_URL: "https://ci.example/run/9001" },
    files: { "proto/api.proto": 'syntax = "proto3"; message Ping { string id = 1; }', "lib/util/util.cc": "int clamp(int v){ return v < 0 ? 0 : v; }", "lib/util/util.h": "int clamp(int v);", "lib/net/net.cc": "int retries(){ return 3; }", "app/main.cc": "int main(){ return 0; }", "web/index.ts": "export const ok = true;", "docs/index.md": "# Service docs" },
  };
  const semantic = (txt) => txt.replace(/\/\/[^\n]*/g, "").replace(/\s+/g, " ").trim(); // comments and whitespace do not change the compiled output
  // Cache key: raw input digests, input outputs, tool version, relevant flags, environment. Output digest: the same, but semantic file content.
  function build(cfg) {
    const out = {}, key = {};
    for (const a of ACTIONS) {
      const env = a.shellEnv ? (cfg.flags["--action_env"] || []).map((k) => `${k}=${cfg.env[k] || ""}`) : [];
      const parts = (fileFn) => JSON.stringify([a.mn, a.files.map((f) => [f, fileFn(cfg.files[f])]), a.deps.map((d) => out[d]), a.tool ? cfg.tools[a.tool] : null, a.flags.map((f) => [f, cfg.flags[f] === undefined ? null : cfg.flags[f]]), env]);
      key[a.id] = fnv(parts((t) => fnv(t))); out[a.id] = fnv(parts((t) => fnv(semantic(t))));
    }
    return key;
  }
  function apply(cfg, ch) {
    const c = clone(cfg);
    if (ch.kind === "flag") { if (ch.value === null) delete c.flags[ch.key]; else c.flags[ch.key] = ch.value; }
    if (ch.kind === "toolchain") c.tools[ch.key] = ch.value;
    if (ch.kind === "env") c.env[ch.key] = ch.value;
    if (ch.kind === "source") c.files[ch.key] = ch.value;
    if (ch.kind === "metadata") c.meta[ch.key] = ch.value;
    return c;
  }
  const label = (ch) => (ch.kind === "metadata" ? `metadata ${ch.key}` : `${ch.kind} ${ch.key}`);
  const shown = (ch) => ch.kind === "source" ? `edited ${ch.key}: <span class="mono">${esc(ch.value)}</span>` : ch.kind === "flag" ? `<span class="mono">${esc(ch.key)}${ch.value === null ? "" : "=" + esc(ch.value)}</span>` : ch.kind === "metadata" ? `<span class="mono">--build_metadata=${esc(ch.key)}=${esc(ch.value)}</span>` : ch.kind === "env" ? `client env <span class="mono">${esc(ch.key)}=${esc(ch.value)}</span>` : `${esc(ch.key)} toolchain ${esc(ch.value)}`;
  // ---- Eight invocation pairs: invocation B = invocation A plus these differences. ----
  const C = (kind, key, value) => ({ kind, key, value });
  const PAIRS = [
    { id: "P1", title: "Optimisation flag added on a CI job", diff: [C("env", "HOME", "/home/runner"), C("metadata", "COMMIT_SHA", "9f3a2c2"), C("flag", "--copt", "-O2")] },
    { id: "P2", title: "protoc bumped", diff: [C("metadata", "COMMIT_SHA", "9f3a2c3"), C("toolchain", "protoc", "25.2")] },
    { id: "P3", title: "Env var passed through --action_env", diff: [C("env", "USER", "release-bot"), C("env", "NODE_ENV", "production")] },
    { id: "P4", title: "Comment-only edit in a library", diff: [C("source", "lib/util/util.cc", "int clamp(int v){ return v < 0 ? 0 : v; } // never negative")] },
    { id: "P5", title: "Real edit in a library", diff: [C("metadata", "BUILD_URL", "https://ci.example/run/9002"), C("source", "lib/net/net.cc", "int retries(){ return 5; }")] },
    { id: "P6", title: "Only metadata and client env differ", diff: [C("env", "HOME", "/home/runner"), C("env", "USER", "release-bot"), C("metadata", "COMMIT_SHA", "9f3a2c4")] },
    { id: "P7", title: "Test env flag", diff: [C("flag", "--test_env", "LOG_LEVEL=debug")] },
    { id: "P8", title: "Java flag in a repo with no Java, plus a node bump", diff: [C("flag", "--javacopt", "-Xlint"), C("toolchain", "node", "20.11.1")] },
  ];
  // Gold answers: misses from the full diff, and the cause found by replaying each difference alone.
  const KA = build(BASE);
  const missed = (cfg) => { const k = build(cfg); return ACTIONS.filter((a) => k[a.id] !== KA[a.id]).map((a) => a.id); };
  for (const p of PAIRS) {
    let cfg = BASE; for (const ch of p.diff) cfg = apply(cfg, ch);
    p.miss = missed(cfg); p.rebuilt = TARGETS.filter((t) => ACTIONS.some((a) => a.target === t && p.miss.includes(a.id)));
    p.effect = p.diff.map((ch) => missed(apply(BASE, ch)).length);
    const causes = p.diff.filter((_, i) => p.effect[i] > 0).map(label);
    p.cause = causes.length ? causes.join(" + ") : "none";
  }
  // ---- Two synthetic explainer releases. ----
  const E = (cause, rebuilt) => ({ cause, rebuilt });
  const g = (id) => PAIRS.find((p) => p.id === id);
  const V1 = { P1: E("env HOME", g("P1").rebuilt), P2: E(g("P2").cause, g("P2").rebuilt), P3: E("env NODE_ENV", ["//web:bundle"]), P4: E("source lib/util/util.cc", ["//lib/util:util", "//lib/net:net", "//app:server", "//app:server_test"]),
    P5: E(g("P5").cause, g("P5").rebuilt), P6: E("metadata COMMIT_SHA", []), P7: E(g("P7").cause, g("P7").rebuilt), P8: E("flag --javacopt", ["//web:bundle"]) };
  const V2 = Object.fromEntries(PAIRS.map((p) => [p.id, E(p.cause, p.rebuilt.slice())])); V2.P7 = E("flag --test_env", ["//app:server", "//app:server_test"]);
  const RELEASES = { "Explainer v1 (synthetic)": V1, "Explainer v2 (synthetic)": V2 };

  // ---- Scoring any explanation. ----
  const normCause = (s) => String(s == null ? "" : s).toLowerCase().replace(/=\S*/g, "").replace(/^(build_)?metadata\b/, "metadata").replace(/\s+/g, " ").trim();
  function score(rel) {
    const rows = PAIRS.map((p) => { const e = rel[p.id] || {}; const got = Array.isArray(e.rebuilt) ? e.rebuilt.map(String) : [];
      const causeOk = normCause(e.cause) === normCause(p.cause), extra = got.filter((t) => !p.rebuilt.includes(t)), missing = p.rebuilt.filter((t) => !got.includes(t));
      return { p, e, causeOk, extra, missing, ok: causeOk && !extra.length && !missing.length }; });
    return { rows, cause: rows.filter((r) => r.causeOk).length, targets: rows.filter((r) => !r.extra.length && !r.missing.length).length, ok: rows.filter((r) => r.ok).length };
  }
  function matrix() {
    return `<div class="tablewrap"><table><tr><th>Pair</th>${ACTIONS.map((a) => `<th title="${esc(a.target)}" class="small">${a.id}<br><span class="note" style="text-transform:none">${a.mn}</span></th>`).join("")}<th>True cause</th></tr>${PAIRS.map((p) => `<tr><td class="mono">${p.id}</td>${ACTIONS.map((a) => `<td style="background:${p.miss.includes(a.id) ? "var(--bad-soft)" : "var(--good-soft)"};text-align:center" class="mono small">${p.miss.includes(a.id) ? "miss" : "hit"}</td>`).join("")}<td class="mono small">${esc(p.cause)}</td></tr>`).join("")}</table></div>
      <div class="note" style="margin-top:6px">${ACTIONS.map((a) => `${a.id} ${esc(a.target)}`).join(" · ")}</div>`;
  }
  let current = Object.keys(RELEASES)[0];
  function render(rel) {
    const s = score(rel);
    document.getElementById("bb-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Pairs fully right</div><div class="stat">${s.ok}/${PAIRS.length}</div></div>
      <div class="card"><div class="label">Right cause</div><div class="stat">${s.cause}/${PAIRS.length}</div><div class="note">Blaming a difference that changes no cache key counts as wrong.</div></div>
      <div class="card"><div class="label">Right rebuilt targets</div><div class="stat">${s.targets}/${PAIRS.length}</div><div class="note">Exact set of targets with at least one cache miss.</div></div></div>
      ${(() => { const first = Object.keys(RELEASES)[0]; if (rel === RELEASES[first]) return ""; const b = score(RELEASES[first]); const fixed = s.rows.filter((r, i) => r.ok && !b.rows[i].ok).map((r) => r.p.id), broke = s.rows.filter((r, i) => !r.ok && b.rows[i].ok).map((r) => r.p.id); return `<p class="small" style="margin-top:10px">Against ${esc(first)}: fixed ${fixed.join(", ") || "none"} · <span style="color:var(--bad)">newly broken ${broke.join(", ") || "none"}</span></p>`; })()}
      ${s.rows.map((r) => `<div class="case ${r.ok ? "pass" : "fail"}"><div class="meta">${r.p.id} · ${esc(r.p.title)} ${r.ok ? '<span class="pill good">right</span>' : `${r.causeOk ? "" : '<span class="pill bad">wrong cause</span>'} ${r.extra.length || r.missing.length ? '<span class="pill bad">wrong targets</span>' : ""}`}</div>
        <div class="small">Differences between the invocations: ${r.p.diff.map((ch, i) => `${shown(ch)} <span class="pill ${r.p.effect[i] ? "warn" : "info"}">${r.p.effect[i] ? `alone: ${r.p.effect[i]} action${r.p.effect[i] === 1 ? "" : "s"} miss` : "alone: no misses"}</span>`).join(" · ")}</div>
        <div class="small" style="margin-top:4px">True cause <b class="mono">${esc(r.p.cause)}</b>, rebuilt ${r.p.rebuilt.length ? r.p.rebuilt.map((t) => `<span class="mono">${esc(t)}</span>`).join(", ") : "nothing"}</div>
        <div class="small">Explanation: cause <span class="mono ${r.causeOk ? "" : "diff-del"}">${esc(r.e.cause || "(none given)")}</span>${r.missing.length ? ` · missing <span class="diff-add mono">${r.missing.map(esc).join(", ")}</span>` : ""}${r.extra.length ? ` · extra <span class="diff-del mono">${r.extra.map(esc).join(", ")}</span>` : ""}</div></div>`).join("")}`;
  }
  function tabs() { document.getElementById("bb-tabs").innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button data-r="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join(""); }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bb-matrix").innerHTML = matrix();
    document.getElementById("bb-tabs").onclick = (e) => { const b = e.target.closest ? e.target.closest("button") : e.target; if (!b || !b.dataset.r) return; current = b.dataset.r; tabs();
      if (RELEASES[current]) { render(RELEASES[current]); document.getElementById("bb-ta").value = JSON.stringify(RELEASES[current], null, 1); }
      else { document.getElementById("bb-ta").value = JSON.stringify(Object.fromEntries(PAIRS.map((p) => [p.id, { cause: "", rebuilt: [] }])), null, 1); document.getElementById("bb-out").innerHTML = '<p class="note">Write a cause such as "flag --copt", "toolchain protoc", "env NODE_ENV", "source lib/util/util.cc" or "none", and the rebuilt targets, then press Score.</p>'; } };
    document.getElementById("bb-go").onclick = () => { try { render(JSON.parse(document.getElementById("bb-ta").value)); document.getElementById("bb-msg").textContent = ""; } catch (e) { document.getElementById("bb-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    tabs(); render(RELEASES[current]); document.getElementById("bb-ta").value = JSON.stringify(RELEASES[current], null, 1);
  });
})();
