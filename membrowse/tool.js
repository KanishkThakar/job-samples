/* Firmware memory attribution test set (demo). Two small invented firmware projects (a Zephyr-style sensor app built
   for two invented board variants with different Kconfig options, and a bare-metal motor controller) with commits planted
   on purpose: a buffer that moves from .bss to .data, a library update that trades .text for .rodata, link-time
   optimisation that inlines a function into three callers and renames them, a new board variant, a renamed linker
   region, and plain commits. Every build is a symbol table plus linker regions; every case (one commit on one target)
   is marked by hand with the expected region, section and symbol deltas and the build it must be compared against.
   Each analyzer release is a set of behaviours that turns builds into a memory report; the report is scored for wrong
   sections, missed symbols and changes credited to the wrong commit. Projects, boards and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const SECS = [".text", ".rodata", ".data", ".bss"];

  // Symbol tables: [name, section, size in bytes, object file, only built with CONFIG_LOG=y].
  const WREN_BASE = [
    ["vector_table", ".text", 256, "arch/vectors.o"], ["main", ".text", 164, "src/main.o"], ["sensor_poll", ".text", 412, "src/sensor.o"],
    ["fusion_step", ".text", 1880, "lib/fusion/fusion.o"], ["pkt_encode", ".text", 520, "src/packet.o"], ["pkt_decode", ".text", 604, "src/packet.o"],
    ["crc16_update", ".text", 180, "src/crc.o"], ["cfg_store_write", ".text", 344, "src/cfg_store.o"], ["ble_adv_start", ".text", 2210, "drivers/radio/ble_adv.o"],
    ["radio_irq_handler", ".text", 396, "drivers/radio/radio.o"], ["sched_switch", ".text", 1240, "kernel/sched.o"], ["timer_wheel_tick", ".text", 688, "kernel/timer.o"],
    ["heap_alloc", ".text", 912, "kernel/heap.o"], ["fmt_vprintf", ".text", 3460, "lib/libc_mini.a(fmt.o)"], ["memcpy", ".text", 236, "lib/libc_mini.a(mem.o)"],
    ["memset", ".text", 148, "lib/libc_mini.a(mem.o)"], ["log_core_process", ".text", 1460, "subsys/log/log_core.o", 1], ["log_backend_uart_put", ".text", 520, "subsys/log/log_backend_uart.o", 1],
    ["sensor_cal_defaults", ".rodata", 96, "src/sensor.o"], ["ble_adv_payload", ".rodata", 64, "drivers/radio/ble_adv.o"], ["dev_name_table", ".rodata", 64, "src/main.o"],
    ["fmt_digits", ".rodata", 40, "lib/libc_mini.a(fmt.o)"], ["log_strings_main", ".rodata", 248, "src/main.o", 1],
    ["sys_clock_cfg", ".data", 24, "kernel/timer.o"], ["radio_cfg", ".data", 48, "drivers/radio/radio.o"],
    ["main_stack", ".bss", 2048, "src/main.o"], ["ble_tx_pool", ".bss", 4096, "drivers/radio/ble_adv.o"], ["sensor_samples", ".bss", 1536, "src/sensor.o"],
    ["heap_pool", ".bss", 8192, "kernel/heap.o"], ["log_buffer", ".bss", 1024, "subsys/log/log_core.o", 1]];
  const TALLOW_BASE = [
    ["reset_handler", ".text", 96, "startup.o"], ["startup_copy_data", ".text", 84, "startup.o"], ["main", ".text", 220, "main.o"],
    ["motor_pwm_update", ".text", 740, "motor.o"], ["pid_step", ".text", 512, "pid.o"], ["adc_isr", ".text", 188, "adc.o"], ["uart_write", ".text", 260, "uart.o"],
    ["sinf_fast", ".text", 1320, "libm_mini.a(sinf.o)"], ["sine_table", ".rodata", 1024, "motor.o"], ["banner_text", ".rodata", 40, "main.o"],
    ["pid_defaults", ".rodata", 48, "pid.o"], ["pid_state", ".data", 64, "pid.o"], ["motor_cfg", ".data", 32, "motor.o"],
    ["adc_samples", ".bss", 512, "adc.o"], ["uart_rx_buf", ".bss", 256, "uart.o"], ["main_stack", ".bss", 1024, "startup.o"]];

  const add = (t, ...rows) => t.concat(rows);
  const edit = (t, name, f) => t.map((s) => (s[0] === name ? f(s.slice()) : s));
  const lto = (t, name, grow) => edit(t, name, (s) => { s[0] = name + ".lto_priv.0"; s[2] += grow; return s; });

  // Commits, oldest first. apply(table, kconfig) returns the source state after the commit.
  const PROJECTS = {
    wrenlight: { kind: "Zephyr-style app", base: WREN_BASE, commits: [
      { id: "9a3f1c2", msg: "Initial sensor loop", apply: (t) => t },
      { id: "9b7e044", msg: "Add ring buffer for BLE packets", apply: (t) => add(t, ["rb_push", ".text", 212, "src/ringbuf.o"], ["rb_pop", ".text", 188, "src/ringbuf.o"], ["rb_storage", ".bss", 1024, "src/ringbuf.o"]) },
      { id: "9c12d8a", msg: "Pre-fill packet buffer with header pattern", apply: (t) => edit(t, "rb_storage", (s) => { s[1] = ".data"; return s; }) },
      { id: "9d5a913", msg: "Update sensor fusion library to table-driven gains", apply: (t) => add(edit(t, "fusion_step", (s) => { s[2] -= 640; return s; }), ["fusion_gain_table", ".rodata", 640, "lib/fusion/fusion_tables.o"]) },
      { id: "9e08b7f", msg: "Enable link-time optimisation", apply: (t) => edit(lto(lto(lto(t.filter((s) => s[0] !== "crc16_update"), "pkt_encode", 96), "pkt_decode", 104), "cfg_store_write", 68), "sensor_poll", (s) => { s[2] -= 32; return s; }) },
      { id: "9f6c3d1", msg: "Add brindle-dk1-lite board variant", apply: (t) => t },
      { id: "94e2a60", msg: "Add tap gesture detection", apply: (t, k) => add(edit(t, "log_strings_main", (s) => { s[2] += 32; return s; }), ["tap_detect", ".text", k.LOG ? 560 : 520, "src/gesture.o"], ["tap_thresholds", ".rodata", 32, "src/gesture.o"], ["tap_window", ".bss", 256, "src/gesture.o"]) }] },
    tallowmere: { kind: "bare-metal", base: TALLOW_BASE, commits: [
      { id: "95b8e13", msg: "Initial PWM and PID loop", apply: (t) => t },
      { id: "96d0a4c", msg: "Split linker script per board, rename FLASH region to APP_FLASH", apply: (t) => t, flashName: "APP_FLASH" },
      { id: "97f3b29", msg: "Add CAN bus driver", apply: (t) => add(t, ["can_tx", ".text", 640, "can.o"], ["can_rx_isr", ".text", 420, "can.o"], ["can_filter_table", ".rodata", 96, "can.o"], ["can_mailboxes", ".bss", 512, "can.o"]) }] },
  };
  // Invented boards. Regions: origin and length from the linker script; budget is the team's own limit per region.
  const TARGETS = {
    "brindle-dk1": { project: "wrenlight", kconfig: "CONFIG_LOG=y", LOG: true, flash: [0x00000000, 131072, 98304], ram: [0x20000000, 32768, 28672] },
    "brindle-dk1-lite": { project: "wrenlight", kconfig: "CONFIG_LOG=n", LOG: false, flash: [0x00000000, 65536, 57344], ram: [0x20000000, 24576, 20480] },
    "quillon-evb": { project: "tallowmere", kconfig: "no Kconfig", LOG: true, flash: [0x00000000, 65536, 61440], ram: [0x20000000, 16384, 15360] },
  };
  // CI uploads, in the order the builds arrived. The lite variant is built from commit 9f6c3d1 on.
  const UPLOADS = [["wrenlight", "brindle-dk1", [0, 1, 2, 3, 4, 5]], ["wrenlight", "brindle-dk1-lite", [5]], ["wrenlight", "brindle-dk1", [6]], ["wrenlight", "brindle-dk1-lite", [6]], ["tallowmere", "quillon-evb", [0, 1, 2]]];
  const BUILDS = [];
  UPLOADS.forEach(([p, tg, idxs]) => idxs.forEach((i) => {
    const P = PROJECTS[p], T = TARGETS[tg];
    let t = P.base.map((s) => s.slice()), flashName = "FLASH";
    for (let j = 0; j <= i; j++) { t = P.commits[j].apply(t, T); if (P.commits[j].flashName) flashName = P.commits[j].flashName; }
    if (!T.LOG) t = t.filter((s) => !s[4]);
    BUILDS.push({ id: `${tg}@${P.commits[i].id}`, project: p, target: tg, ci: i, commit: P.commits[i].id, msg: P.commits[i].msg, parent: i ? P.commits[i - 1].id : null, syms: t,
      regions: [{ name: flashName, origin: T.flash[0], length: T.flash[1], budget: T.flash[2], kind: "flash" }, { name: "RAM", origin: T.ram[0], length: T.ram[1], budget: T.ram[2], kind: "ram" }] });
  }));
  const buildOf = (tg, commit) => BUILDS.find((b) => b.target === tg && b.commit === commit) || null;

  // Hand-marked cases: one commit on one target. Region deltas are keyed by the region name in the new build.
  const S = (n, d, from, to) => ({ n, d, from, to });
  const CASES = [
    { id: "M1", trap: "plain commit", target: "brindle-dk1", commit: "9b7e044", base: "brindle-dk1@9a3f1c2", regions: { FLASH: 400, RAM: 1024 }, secs: [400, 0, 0, 1024],
      syms: [S("rb_push", 212, null, ".text"), S("rb_pop", 188, null, ".text"), S("rb_storage", 1024, null, ".bss")] },
    { id: "M2", trap: "section move", target: "brindle-dk1", commit: "9c12d8a", base: "brindle-dk1@9b7e044", regions: { FLASH: 1024, RAM: 0 }, secs: [0, 0, 1024, -1024],
      syms: [S("rb_storage", 0, ".bss", ".data")] },
    { id: "M3", trap: "offsetting library change", target: "brindle-dk1", commit: "9d5a913", base: "brindle-dk1@9c12d8a", regions: { FLASH: 0, RAM: 0 }, secs: [-640, 640, 0, 0],
      syms: [S("fusion_step", -640, ".text", ".text"), S("fusion_gain_table", 640, null, ".rodata")] },
    { id: "M4", trap: "LTO inlining", target: "brindle-dk1", commit: "9e08b7f", base: "brindle-dk1@9d5a913", regions: { FLASH: 56, RAM: 0 }, secs: [56, 0, 0, 0],
      syms: [S("crc16_update", -180, ".text", null), S("pkt_encode", 96, ".text", ".text"), S("pkt_decode", 104, ".text", ".text"), S("cfg_store_write", 68, ".text", ".text"), S("sensor_poll", -32, ".text", ".text")] },
    { id: "M5", trap: "plain commit", target: "brindle-dk1", commit: "9f6c3d1", base: "brindle-dk1@9e08b7f", regions: { FLASH: 0, RAM: 0 }, secs: [0, 0, 0, 0], syms: [] },
    { id: "M6", trap: "board variant config", target: "brindle-dk1-lite", commit: "9f6c3d1", base: null, first: true },
    { id: "M7", trap: "board variant config", target: "brindle-dk1", commit: "94e2a60", base: "brindle-dk1@9f6c3d1", regions: { FLASH: 624, RAM: 256 }, secs: [560, 64, 0, 256],
      syms: [S("tap_detect", 560, null, ".text"), S("tap_thresholds", 32, null, ".rodata"), S("log_strings_main", 32, ".rodata", ".rodata"), S("tap_window", 256, null, ".bss")] },
    { id: "M8", trap: "board variant config", target: "brindle-dk1-lite", commit: "94e2a60", base: "brindle-dk1-lite@9f6c3d1", regions: { FLASH: 552, RAM: 256 }, secs: [520, 32, 0, 256],
      syms: [S("tap_detect", 520, null, ".text"), S("tap_thresholds", 32, null, ".rodata"), S("tap_window", 256, null, ".bss")] },
    { id: "M9", trap: "renamed linker region", target: "quillon-evb", commit: "96d0a4c", base: "quillon-evb@95b8e13", regions: { APP_FLASH: 0, RAM: 0 }, secs: [0, 0, 0, 0], syms: [] },
    { id: "M10", trap: "plain commit", target: "quillon-evb", commit: "97f3b29", base: "quillon-evb@96d0a4c", regions: { APP_FLASH: 1156, RAM: 512 }, secs: [1060, 96, 0, 512],
      syms: [S("can_tx", 640, null, ".text"), S("can_rx_isr", 420, null, ".text"), S("can_filter_table", 96, null, ".rodata"), S("can_mailboxes", 512, null, ".bss")] },
  ];

  // Analyzer behaviours. Custom starts from Build 42 so its one regression can be fixed by hand.
  const RELEASES = {
    "Build 41": { load: "ram", region: "name", zero: "skip", sym: "exact", base: "parent" },
    "Build 42": { load: "both", region: "origin", zero: "always", sym: "strip", base: "upload" },
  };
  const OPTIONS = {
    load: [["ram", "count .data in RAM only"], ["both", "count .data in RAM and its load copy in flash"]],
    region: [["name", "match regions by name"], ["origin", "match regions by origin address"]],
    zero: [["skip", "skip the section diff when region totals are flat"], ["always", "diff sections on every build"]],
    sym: [["exact", "match symbols by exact name"], ["strip", "strip GCC clone suffixes (.lto_priv, .constprop, .isra, .part)"]],
    base: [["upload", "previous upload in CI order"], ["parent", "parent commit on the same target"]],
  };
  const LABEL = { load: "Initialised data", region: "Linker regions", zero: "Flat totals", sym: "Symbol names", base: "Baseline build" };
  let custom = Object.assign({}, RELEASES["Build 42"]);

  // Analyzer.
  const secTotals = (b) => SECS.map((sec) => b.syms.filter((s) => s[1] === sec).reduce((t, s) => t + s[2], 0));
  function regionUse(b, load) {
    const [tx, ro, da, bs] = secTotals(b);
    return b.regions.map((r) => Object.assign({}, r, { used: r.kind === "flash" ? tx + ro + (load === "both" ? da : 0) : da + bs }));
  }
  const keyOf = (name, mode) => { if (mode !== "strip") return name; let n = name, m; while ((m = n.match(/^(.+)\.(lto_priv|constprop|isra|part)\.\d+$/))) n = m[1]; return n; };
  function baselineOf(b, cfg) {
    if (cfg.base === "parent") return b.parent ? buildOf(b.target, b.parent) : null;
    const i = BUILDS.indexOf(b), prev = BUILDS.slice(0, i).filter((x) => x.project === b.project);
    return prev.length ? prev[prev.length - 1] : null;
  }
  function analyze(b, cfg) {
    const base = baselineOf(b, cfg), now = regionUse(b, cfg.load);
    if (!base) return { base: null, first: true, now };
    const old = regionUse(base, cfg.load), regions = {};
    now.forEach((r) => { const o = old.find((x) => (cfg.region === "name" ? x.name === r.name : x.origin === r.origin)); regions[r.name] = r.used - (o ? o.used : 0); });
    old.forEach((o) => { if (!now.some((r) => (cfg.region === "name" ? r.name === o.name : r.origin === o.origin))) regions[o.name] = -o.used; });
    const flat = Object.values(regions).every((d) => d === 0);
    if (flat && cfg.zero === "skip") return { base: base.id, regions, secs: [0, 0, 0, 0], syms: [], skipped: true, now };
    const A = secTotals(base), B = secTotals(b), secs = B.map((v, i) => v - A[i]);
    const idx = (t) => { const m = new Map(); t.forEach((s) => m.set(keyOf(s[0], cfg.sym), s)); return m; };
    const mo = idx(base.syms), mn = idx(b.syms), syms = [];
    new Set([...mo.keys(), ...mn.keys()]).forEach((k) => {
      const o = mo.get(k), n = mn.get(k), d = (n ? n[2] : 0) - (o ? o[2] : 0), from = o ? o[1] : null, to = n ? n[1] : null;
      if (d !== 0 || from !== to) syms.push({ n: k, d, from, to, shown: n ? n[0] : o[0] });
    });
    return { base: base.id, regions, secs, syms, now };
  }

  // Scoring against the hand-marked case.
  const sameSym = (a, b) => a.n === b.n && a.d === b.d && a.from === b.from && a.to === b.to;
  function scoreCase(C, cfg) {
    const b = buildOf(C.target, C.commit), r = analyze(b, cfg);
    const wrongCommit = r.base !== C.base;
    let wrongSec, missed, extra;
    if (C.first) { wrongSec = !r.first; missed = []; extra = r.first ? [] : r.syms; }
    else if (r.first) { wrongSec = true; missed = C.syms.slice(); extra = []; }
    else {
      const ek = Object.keys(C.regions).sort(), rk = Object.keys(r.regions).sort();
      wrongSec = ek.join() !== rk.join() || ek.some((k) => C.regions[k] !== r.regions[k]) || C.secs.some((v, i) => v !== r.secs[i]);
      missed = C.syms.filter((e) => !r.syms.some((x) => sameSym(x, e)));
      extra = r.syms.filter((x) => !C.syms.some((e) => e.n === x.n));
    }
    return { C, b, r, wrongCommit, wrongSec, missed, extra, ok: !wrongCommit && !wrongSec && !missed.length && !extra.length };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => scoreCase(C, cfg)), n = (f) => res.filter(f).length;
    return { res, passed: n((x) => x.ok), wrongSec: n((x) => x.wrongSec), wrongCommit: n((x) => x.wrongCommit),
      missed: res.reduce((t, x) => t + x.missed.length, 0), extra: res.reduce((t, x) => t + x.extra.length, 0) };
  }

  // Rendering.
  let rel = "Build 41", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const dB = (d) => (d > 0 ? "+" : "") + d + " B";
  const kb = (n) => (n / 1024).toFixed(2) + " KB";
  const pct = (a, b) => ((100 * a) / b).toFixed(2) + "%";
  const hex = (n) => "0x" + n.toString(16).padStart(8, "0");
  const symTxt = (s) => (s ? `${dB(s.d)}${s.from === s.to ? "" : ` (${s.from || "new"} to ${s.to || "removed"})`}` : "none");
  function deltaTable(x) {
    const C = x.C, r = x.r;
    if (C.first || r.first) {
      const e = C.first ? "first build on this target: no delta" : `compare with ${C.base}`, g = r.first ? "first build on this target: no delta" : `compared with ${r.base}`;
      return `<div class="small"><b>Expected:</b> ${esc(e)}<br><b>Reported:</b> ${esc(g)}</div>`;
    }
    const keys = [...new Set(Object.keys(C.regions).concat(Object.keys(r.regions)))];
    const row = (lab, e, g) => `<tr><td class="mono small">${esc(lab)}</td><td class="mono small">${e === undefined ? "none" : dB(e)}</td><td class="mono small" style="color:var(--${e === g ? "good" : "bad"})">${g === undefined ? "none" : dB(g)}</td></tr>`;
    return `<div class="tablewrap"><table><thead><tr><th>Region or section</th><th>Hand-marked</th><th>Reported</th></tr></thead><tbody>${keys.map((k) => row(k, C.regions[k], r.regions[k])).join("")}${SECS.map((s, i) => row(s, C.secs[i], r.secs[i])).join("")}</tbody></table></div>${r.skipped ? '<div class="note small">Region totals were flat, so this release skipped the section and symbol diff.</div>' : ""}`;
  }
  function symTable(x) {
    const C = x.C, rs = x.r.syms || [], es = C.syms || [];
    const names = [...new Set(es.map((e) => e.n).concat(rs.map((s) => s.n)))];
    if (!names.length) return '<div class="note small">No symbol changes expected or reported.</div>';
    return `<div class="tablewrap"><table><thead><tr><th>Symbol</th><th>Hand-marked</th><th>Reported</th></tr></thead><tbody>${names.map((n) => {
      const e = es.find((s) => s.n === n), g = rs.find((s) => s.n === n), ok = e && g && sameSym(e, g);
      return `<tr><td class="mono small">${esc(g && g.shown !== n ? `${n} (as ${g.shown})` : n)}</td><td class="mono small">${esc(symTxt(e))}</td><td class="mono small" style="color:var(--${ok ? "good" : "bad"})">${esc(symTxt(g))}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }
  function chart(A) {
    return Object.keys(TARGETS).map((tg) => {
      const bs = BUILDS.filter((b) => b.target === tg).sort((a, b) => a.ci - b.ci), R = TARGETS[tg].flash[1];
      const W = 300, H = 70, xs = (i) => 24 + (bs.length === 1 ? 0 : (i * (W - 40)) / (bs.length - 1)), ys = (v) => H - 12 - ((H - 24) * v) / R;
      const use = bs.map((b) => regionUse(b, "both")[0].used);
      const pts = bs.map((b, i) => {
        const c = A.res.find((x) => x.b === b), col = !c ? "#9aa0ad" : c.ok ? "var(--good)" : "var(--bad)";
        return `<circle cx="${xs(i)}" cy="${ys(use[i])}" r="4" fill="${col}"><title>${esc(b.commit + " " + b.msg + ": " + use[i] + " B")}</title></circle><text x="${xs(i)}" y="${H - 1}" font-size="8" text-anchor="middle" fill="#5d6170">${b.commit.slice(0, 4)}</text>`;
      }).join("");
      const line = bs.map((b, i) => `${xs(i)},${ys(use[i])}`).join(" ");
      return `<div class="small mono" style="margin-top:6px">${tg} · flash used of ${kb(R)}</div><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Flash used per commit on ${tg}"><line x1="20" x2="${W - 10}" y1="${ys(TARGETS[tg].flash[2])}" y2="${ys(TARGETS[tg].flash[2])}" stroke="#c9c6bb" stroke-dasharray="3 3"/><polyline points="${line}" fill="none" stroke="#9aa0ad"/>${pts}</svg>`;
    }).join("") + '<div class="note small">One point per commit (true flash use, .data load copy included). Dashed: budget. Green or red: that case passes or fails for this release; grey: not a case.</div>';
  }
  function render() {
    $("mwq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("mwq-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Build 41"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("mwq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">cases reported exactly right</div></div>`
      + stat(A.wrongSec, A.wrongSec === 1 ? "case with a wrong region or section delta" : "cases with a wrong region or section delta", A.wrongSec)
      + stat(A.missed, `missed symbol changes <span class="mono">(${A.extra} reported that should not be)</span>`, A.missed + A.extra)
      + stat(A.wrongCommit, A.wrongCommit === 1 ? "case credited against the wrong build" : "cases credited against the wrong build", A.wrongCommit);
    if (rel === "Build 41") $("mwq-reg").textContent = "Build 41 is the baseline release. A case passes when the baseline build, every region and section delta, and every symbol change match the hand-marked values exactly.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("mwq-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((C) => C.trap))];
    $("mwq-traps").innerHTML = `<div class="label">Cases passed, by planted change</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("mwq-chart").innerHTML = `<div class="label">Flash per commit, per target</div>` + chart(A);
    $("mwq-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, b = x.b, T = TARGETS[b.target];
      const pills = [x.ok ? '<span class="pill good">exact</span>' : "", x.wrongSec ? '<span class="pill bad">wrong section</span>' : "", x.missed.length ? `<span class="pill bad">${x.missed.length} missed symbol${x.missed.length === 1 ? "" : "s"}</span>` : "", x.extra.length ? `<span class="pill warn">${x.extra.length} extra symbol${x.extra.length === 1 ? "" : "s"}</span>` : "", x.wrongCommit ? '<span class="pill bad">wrong commit</span>' : ""].join(" ");
      const use = x.r.now.map((r) => `${r.name} ${pct(r.used, r.length)} of ${kb(r.length)}`).join(" · ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · <span class="mono">${b.commit}</span> ${esc(b.msg)}</b><span><span class="pill info">${C.trap}</span> ${pills}</span></div>
        <div class="meta">${b.project} (${PROJECTS[b.project].kind}) · target ${b.target} (${T.kconfig}) · parent <span class="mono">${b.parent || "none"}</span> · this release compared with <span class="mono">${esc(x.r.base || "nothing (first build)")}</span> · ${esc(use)}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Regions and sections</div>${deltaTable(x)}</div><div><div class="label">Symbols</div>${symTable(x)}</div></div></div>`;
    }).join("") || '<p class="note">Every case passes for this release.</p>';
  }
  function mapText(b) {
    const u = regionUse(b, "both"), [tx, ro, da, bs] = secTotals(b);
    const lines = ["Memory region         Used Size  Region Size  %age Used        Budget"].concat(u.map((r) => `${(r.name + ":").padStart(16)} ${String(r.used).padStart(11)} B ${String(r.length / 1024).padStart(9)} KB ${pct(r.used, r.length).padStart(10)} ${String(r.budget).padStart(11)} B`));
    lines.push("", `.text ${tx}  .rodata ${ro}  .data ${da}  .bss ${bs}   (flash = text + rodata + data load copy; RAM = data + bss)`, "", "Regions:");
    b.regions.forEach((r) => lines.push(`  ${r.name.padEnd(10)} ORIGIN = ${hex(r.origin)}, LENGTH = ${r.length / 1024}K`));
    lines.push("", "Symbols (size, section, name, object):");
    b.syms.slice().sort((a, c) => SECS.indexOf(a[1]) - SECS.indexOf(c[1]) || c[2] - a[2]).forEach((s) => lines.push(`  ${String(s[2]).padStart(6)}  ${s[1].padEnd(8)} ${s[0].padEnd(28)} ${s[3]}`));
    return lines.join("\n");
  }
  function renderStatic() {
    $("mwq-custom").innerHTML = `<div class="label">Build your own analyzer behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mwq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mwq-builds").innerHTML = BUILDS.map((b) => `<div style="margin-top:12px"><div class="label">${esc(b.id)} · ${esc(b.msg)}</div><pre class="mono small">${esc(mapText(b))}</pre></div>`).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("mwq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("mwq-filter").onchange = () => { onlyBad = $("mwq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("mwq-c-" + k).onchange = () => { custom[k] = $("mwq-c-" + k).value; render(); }));
    render();
  });
})();
