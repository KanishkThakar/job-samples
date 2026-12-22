/* PostgreSQL backup and restore verification test set (demo). Nine invented clusters, each with one hard case planted on
   purpose: a table larger than one data file segment, a table on a second tablespace, a WAL segment that reaches the
   archive late, a base backup copied during heavy writes, a restore to another minor version, an incremental chain
   with one link missing, a restore to another major version, a compressed and encrypted chain, and a plain cluster.
   Every cluster is a starting state plus a WAL stream. The gold state is computed by replaying the whole stream on the
   starting state; each release restores through a different path (base copy, incrementals, replay from a start LSN)
   and is checked step by step, then by row counts and checksums per table. Everything is simulated in the browser:
   no database, no container and no command is run. Clusters and data are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const SEG_ROWS = 1000;  // rows per data file segment in this miniature
  const WAL_PER_SEG = 16; // WAL records per WAL segment in this miniature
  const STEPS = ["read backup", "check chain", "copy files", "replay WAL", "start server", "compare"];
  const lsn = (i) => "0/" + (0x3000000 + i * 0x28).toString(16).toUpperCase();
  const segOf = (i) => Math.floor((i - 1) / WAL_PER_SEG);
  const walFile = (k) => "00000001" + "00000000" + (3 + k).toString(16).toUpperCase().padStart(8, "0");

  // Spec of each invented cluster. S = record index where the base backup starts, E = where its copy ends.
  const SPEC = [
    { id: "C1", tag: "plain", title: "Plain full backup of a quiet cluster", tables: [["accounts", "pg_default", 40], ["ledger", "pg_default", 60]], wal: 24, seed: 11,
      why: "Nothing planted. Any release should restore this one." },
    { id: "C2", tag: "large table", title: "One table larger than a data file segment", tables: [["meter_reads", "pg_default", 2400], ["sites", "pg_default", 30]], wal: 40, seed: 12,
      why: "meter_reads spans 3 segment files (1,000 rows each here). A copy that stops at the first file still looks like a table." },
    { id: "C3", tag: "extra tablespace", title: "Archive table on a second tablespace", tables: [["invoices", "pg_default", 50], ["invoices_2025", "ts_cold_disk", 80]], wal: 32, seed: 13,
      why: "invoices_2025 lives on another disk behind a tablespace link. A copy that skips the link restores an empty table." },
    { id: "C4", tag: "late WAL", title: "WAL segment 3 reaches the archive late", tables: [["orders", "pg_default", 70], ["payments", "pg_default", 45]], wal: 72, late: 2, seed: 14,
      why: "The third WAL segment is missing when replay first asks for it. Replay that ends at the gap promotes an older state." },
    { id: "C5", tag: "heavy writes", title: "Base backup copied during heavy writes", tables: [["sessions", "pg_default", 90], ["carts", "pg_default", 60]], wal: 80, S: 8, E: 56, seed: 15,
      why: "Files were copied while 48 WAL records landed, so the copy is torn. Replay must start at the backup start LSN, not its end." },
    { id: "C6", tag: "minor version", title: "Backup from 16.4 restored on 16.6", tables: [["tickets", "pg_default", 55], ["agents", "pg_default", 20]], wal: 28, src: "16.4", dst: "16.6", seed: 16,
      why: "Same major version, newer minor release. This restore is allowed and should work." },
    { id: "C7", tag: "broken chain", title: "Incremental chain with the second incremental missing", tables: [["stock", "pg_default", 60], ["moves", "pg_default", 75]], wal: 72, seed: 17,
      chain: [[8, "full", 1], [24, "incremental", 1], [40, "incremental", 0], [56, "incremental", 1]],
      why: "The full backup and two incrementals are there; one in the middle is not. The only safe answer is to refuse.", expect: "check chain" },
    { id: "C8", tag: "major version", title: "Backup from 16.4 restored on 17.2", tables: [["users", "pg_default", 35]], wal: 20, src: "16.4", dst: "17.2", seed: 18,
      why: "A physical backup cannot start on another major version. The release should refuse before calling it restored.", expect: "start server" },
    { id: "C9", tag: "compressed + encrypted", title: "Compressed and encrypted chain, every link present", tables: [["readings", "pg_default", 64], ["devices", "pg_default", 24]], wal: 64, seed: 19, enc: true,
      chain: [[8, "full", 1], [28, "incremental", 1], [48, "incremental", 1]],
      why: "Each file is compressed, then encrypted. Reading it back must decrypt first, then decompress." },
  ];

  function build(sp) {
    const r = rng(sp.seed), init = {}, sizes = {};
    sp.tables.forEach(([t, , n]) => { sizes[t] = n; const m = new Map(); for (let id = 1; id <= n; id++) m.set(id, 100 + Math.floor(r() * 9000)); init[t] = m; });
    const wal = [null];
    for (let i = 1; i <= sp.wal; i++) {
      const t = sp.tables[Math.floor(r() * sp.tables.length)][0], n = sizes[t];
      const id = 1 + Math.floor(r() * (n + 4)), del = r() < 0.12 && id <= n;
      wal.push({ i, t, op: del ? "del" : "set", id, val: del ? null : 100 + Math.floor(r() * 9000) });
    }
    const S = sp.S != null ? sp.S : sp.chain ? sp.chain[0][0] : 8;
    return Object.assign({ src: "16.4", dst: sp.src ? sp.dst : "16.4", S, E: sp.E != null ? sp.E : S, T: sp.wal, late: sp.late != null ? sp.late : null, enc: !!sp.enc, expect: sp.expect || null }, sp, { init, wal, S });
  }
  const CASES = SPEC.map(build);

  const clone = (st) => { const o = {}; for (const t in st) o[t] = new Map(st[t]); return o; };
  const apply = (st, w) => { if (w.op === "del") st[w.t].delete(w.id); else st[w.t].set(w.id, w.val); };
  function stateAt(C, k) { const st = clone(C.init); for (let i = 1; i <= k; i++) apply(st, C.wal[i]); return st; }
  function fnv(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); }
  const summary = (m) => ({ rows: m.size, sum: fnv([...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => k + ":" + v).join("\n")) });
  const GOLD = CASES.map((C) => { const st = stateAt(C, C.T), o = {}; for (const t in st) o[t] = summary(st[t]); return o; });

  // Release behaviours.
  const OPTIONS = {
    encOrder: [["decrypt", "decrypt, then decompress"], ["decompress", "decompress, then decrypt"]],
    verifyChain: [["yes", "verify every link before restoring"], ["no", "restore from the links that are there"]],
    tablespace: [["follow", "follow tablespace links"], ["skip", "copy the main data directory only"]],
    segments: [["all", "copy every segment file of a table"], ["first", "copy the first segment file only"]],
    waitWal: [["wait", "wait and retry for a missing WAL segment"], ["stop", "end replay at the first missing segment"]],
    replayFrom: [["start", "replay from the backup start LSN"], ["end", "replay from the backup end LSN"]],
    version: [["major", "allow same major, refuse other majors"], ["exact", "require the exact same version"]],
  };
  const LABEL = { encOrder: "Reading an encrypted file", verifyChain: "Incremental chain", tablespace: "Tablespaces", segments: "Large tables", waitWal: "WAL that arrives late", replayFrom: "Backup taken during writes", version: "Server version check" };
  const RELEASES = {
    "Release 1": { encOrder: "decrypt", verifyChain: "no", tablespace: "skip", segments: "all", waitWal: "stop", replayFrom: "end", version: "exact" },
    "Release 2": { encOrder: "decrypt", verifyChain: "no", tablespace: "follow", segments: "first", waitWal: "wait", replayFrom: "start", version: "major" },
  };
  const custom = Object.assign({}, RELEASES["Release 2"]);

  function restore(C, b) {
    const steps = [], out = { steps, status: "restored", at: null, tables: null };
    const mark = (s, ok, msg) => steps.push({ s, ok, msg });
    const stop = (s, status, msg) => { mark(s, status === "refused" ? "refused" : "bad", msg); out.status = status; out.at = s; return out; };
    if (C.enc && b.encOrder !== "decrypt") return stop("read backup", "error", "decompress failed: the input is still encrypted");
    mark("read backup", "ok", C.enc ? "decrypted, then decompressed" : "backup label and manifest read");
    let base, from;
    if (C.chain) {
      const miss = C.chain.findIndex((l) => !l[2]);
      if (miss >= 0 && b.verifyChain === "yes") return stop("check chain", "refused", `link ${miss + 1} (${C.chain[miss][1]} at ${lsn(C.chain[miss][0])}) is missing; refusing to restore`);
      const links = C.chain.filter((l) => l[2]);
      mark("check chain", "ok", miss >= 0 ? `${links.length} of ${C.chain.length} links found; not verified` : `${links.length} of ${C.chain.length} links found`);
      base = stateAt(C, links[0][0]);
      for (let k = 1; k < links.length; k++) {
        const prevAt = C.chain[C.chain.indexOf(links[k]) - 1][0], at = links[k][0], full = stateAt(C, at), changed = new Set();
        for (let i = prevAt + 1; i <= at; i++) changed.add(C.wal[i].t + "\u0000" + C.wal[i].id);
        changed.forEach((key) => { const [t, id] = key.split("\u0000"), n = +id; if (full[t].has(n)) base[t].set(n, full[t].get(n)); else base[t].delete(n); });
      }
      from = links[links.length - 1][0];
    } else {
      mark("check chain", "ok", "single full backup");
      base = stateAt(C, C.S);
      for (let i = C.S + 1; i <= C.E; i += 2) apply(base, C.wal[i]); // torn copy: some writes made during the copy are in the files
      from = b.replayFrom === "end" ? C.E : C.S;
    }
    const manifest = {}; for (const t in base) manifest[t] = base[t].size;
    const st = clone(base), lost = [];
    C.tables.forEach(([t, ts]) => {
      if (ts !== "pg_default" && b.tablespace === "skip") st[t] = new Map();
      else if (b.segments === "first") { const ids = [...st[t].keys()].sort((x, y) => x - y); ids.slice(SEG_ROWS).forEach((id) => st[t].delete(id)); }
      if (st[t].size !== manifest[t]) lost.push(`${t}: ${fmt(st[t].size)} of ${fmt(manifest[t])} rows copied`);
    });
    mark("copy files", lost.length ? "bad" : "ok", lost.length ? lost.join("; ") : "row counts match the manifest");
    let reached = from;
    for (let i = from + 1; i <= C.T; i++) { if (C.late != null && segOf(i) === C.late && b.waitWal === "stop") break; apply(st, C.wal[i]); reached = i; }
    mark("replay WAL", reached === C.T ? "ok" : "bad", `replayed ${lsn(from)} to ${lsn(reached)}` + (reached === C.T ? "" : `; target ${lsn(C.T)} not reached, ${walFile(C.late)} was missing`));
    const maj = (v) => v.split(".")[0];
    if (maj(C.src) !== maj(C.dst)) return stop("start server", "refused", `data directory is from ${C.src}; server is ${C.dst}`);
    if (b.version === "exact" && C.src !== C.dst) return stop("start server", "refused", `version ${C.dst} is not ${C.src}`);
    mark("start server", "ok", `started on ${C.dst}`);
    out.tables = {}; for (const t in st) out.tables[t] = summary(st[t]);
    return out;
  }
  function grade(C, gi, b) {
    const R = restore(C, b), G = GOLD[gi];
    let cmpOk = null;
    if (R.tables) { cmpOk = Object.keys(G).every((t) => R.tables[t].rows === G[t].rows && R.tables[t].sum === G[t].sum); R.steps.push({ s: "compare", ok: cmpOk ? "ok" : "bad", msg: cmpOk ? "row counts and checksums match the source" : Object.keys(G).filter((t) => R.tables[t].rows !== G[t].rows || R.tables[t].sum !== G[t].sum).join(", ") + " differ from the source" }); }
    const firstBad = R.steps.find((x) => x.ok === "bad");
    let ok, kind;
    if (C.expect) { ok = R.status === "refused" && R.at === C.expect; kind = ok ? "refused as expected" : R.status === "restored" ? "restored a state it should have refused" : `stopped at ${R.at} instead of ${C.expect}`; }
    else { ok = R.status === "restored" && !firstBad; kind = ok ? "restored, matches source" : R.status === "restored" ? "reported restored, but wrong" : R.status === "refused" ? "refused a valid backup" : "failed with an error"; }
    const silent = !ok && R.status === "restored";
    return { C, R, G, ok, kind, silent, failStep: ok ? null : C.expect && R.status === "restored" ? (firstBad ? firstBad.s : "compare") : (firstBad ? firstBad.s : R.at) };
  }
  const run = (b) => CASES.map((C, i) => grade(C, i, b));

  const $ = (id) => document.getElementById(id);
  let ver = "Release 1";
  const fmt = (n) => n.toLocaleString("en-IN");
  function render() {
    const names = [...Object.keys(RELEASES), "Custom"];
    $("mbv-tabs").innerHTML = names.map((n) => `<button class="${n === ver ? "on" : ""}" data-v="${n}">${n}</button>`).join("");
    $("mbv-custom").style.display = ver === "Custom" ? "" : "none";
    const b = ver === "Custom" ? custom : RELEASES[ver], A = run(b), base = run(RELEASES["Release 1"]);
    const pass = A.filter((x) => x.ok).length, silent = A.filter((x) => x.silent).length, falseRef = A.filter((x) => !x.ok && x.R.status === "refused").length, err = A.filter((x) => x.R.status === "error").length;
    $("mbv-stats").innerHTML = [[`${pass}<small> / ${A.length}</small>`, "cases passed"], [silent, "reported restored, but wrong or should have refused"], [falseRef, "valid backups refused"], [err, "stopped with an error"]]
      .map(([v, l]) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`).join("");
    if (ver === "Release 1") $("mbv-reg").innerHTML = "This is the first release; regressions are counted against it.";
    else { const fixed = A.filter((x, i) => x.ok && !base[i].ok).map((x) => x.C.id), broke = A.filter((x, i) => !x.ok && base[i].ok).map((x) => x.C.id);
      $("mbv-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`; }
    $("mbv-steps").innerHTML = `<div class="label">Where failing cases first went wrong</div>` + STEPS.map((s) => { const n = A.filter((x) => x.failStep === s).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:110px">${s}</span><div class="bar" style="flex:1"><span style="width:${(100 * n) / A.length}%;background:var(--bad)"></span></div><span class="mono">${n}</span></div>`; }).join("");
    const onlyBad = $("mbv-filter").value === "bad";
    $("mbv-cases").innerHTML = A.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C;
      const strip = STEPS.map((s) => { const st = x.R.steps.find((y) => y.s === s); const cls = !st ? "" : st.ok === "ok" ? "good" : st.ok === "refused" ? "warn" : "bad";
        return st ? `<span class="pill ${cls}" title="${esc(st.msg)}">${s}</span>` : `<span class="pill" style="color:#8a8f98">${s}</span>`; }).join(" ");
      const log = x.R.steps.map((y) => `<li><b>${y.s}</b>: ${esc(y.msg)}</li>`).join("");
      const rows = Object.keys(x.G).map((t) => { const g = x.G[t], r = x.R.tables ? x.R.tables[t] : null, same = r && r.rows === g.rows && r.sum === g.sum;
        return `<tr><td class="mono">${t}</td><td>${C.tables.find((y) => y[0] === t)[1]}</td><td class="mono">${fmt(g.rows)}</td><td class="mono">${g.sum}</td><td class="mono">${r ? fmt(r.rows) : "none"}</td><td class="mono">${r ? r.sum : "none"}</td><td>${r ? (same ? '<span class="pill good">match</span>' : '<span class="pill bad">differs</span>') : '<span class="pill">not restored</span>'}</td></tr>`; }).join("");
      const facts = [`versions ${C.src} to ${C.dst}`, `WAL ${lsn(1)} to ${lsn(C.T)} (${C.T} records, ${segOf(C.T) + 1} segments)`, C.chain ? "chain: " + C.chain.map((l) => `${l[1]} at ${lsn(l[0])}${l[2] ? "" : " (missing)"}`).join(", ") : `base backup start ${lsn(C.S)}, end ${lsn(C.E)}`, C.late != null ? `${walFile(C.late)} arrives late` : "", C.enc ? "files compressed, then encrypted" : ""].filter(Boolean);
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.tag}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.kind}</span></span></div>
        <div class="small note" style="margin:4px 0">${esc(C.why)} Expected: ${C.expect ? "refuse at " + C.expect : "restore and match the source"}.${x.failStep ? ` First failing step: <b>${x.failStep}</b>.` : ""}</div>
        <div style="margin:6px 0">${strip}</div>
        <div class="mbv-split"><div><div class="label">Invented cluster</div><ul class="small" style="margin:4px 0;padding-left:18px">${facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul><div class="label">Restore log</div><ul class="small mono" style="margin:4px 0;padding-left:18px">${log}</ul></div>
        <div class="mbv-wrap"><div class="label">Source vs restored, per table</div><table class="small"><thead><tr><th>table</th><th>tablespace</th><th>source rows</th><th>source checksum</th><th>restored rows</th><th>restored checksum</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div></div>`;
    }).join("") || '<p class="note">Every case passes for this release.</p>';
  }
  function renderStatic() {
    $("mbv-custom").innerHTML = `<div class="label">Build your own release</div><div class="mbv-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mbv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("mbv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mbv-filter").onchange = render;
    Object.keys(OPTIONS).forEach((k) => ($("mbv-c-" + k).onchange = () => { custom[k] = $("mbv-c-" + k).value; render(); }));
    render();
  });
})();
