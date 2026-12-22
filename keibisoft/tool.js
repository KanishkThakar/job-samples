/* Cross-platform mount regression suite (demo). A simulated remote folder is "mounted" on a simulated Linux, macOS
   and Windows machine. Each case runs file operations a normal program would do, then checks the bytes the program
   received against a checksum of the true bytes, and the bytes that crossed the link against what the reads needed.
   Two invented builds of a mount layer carry different bugs. Everything is synthetic; the checksum is FNV-1a 32,
   used only to compare contents, not for security. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const KiB = 1024, MiB = 1024 * KiB, GiB = 1024 * MiB;
  const CHUNK = 16 * KiB;            // unit that crosses the link
  const OSES = ["Linux (FUSE)", "macOS (macFUSE)", "Windows (WinFsp)"];
  const OSK = ["linux", "macos", "windows"];
  const WIN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

  // Deterministic content: byte at offset `off` of a file with seed `seed`.
  function byteAt(seed, off) {
    let h = Math.imul(seed ^ (off % 4294967296), 2654435761) ^ Math.imul(Math.floor(off / 4294967296) + 1, 40503);
    h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
    return h & 255;
  }
  function fnvStart() { return 2166136261; }
  function fnvAdd(h, b) { return Math.imul(h ^ b, 16777619) >>> 0; }
  function sumRange(seed, off, len) { let h = fnvStart(); for (let i = 0; i < len; i++) h = fnvAdd(h, byteAt(seed, off + i)); return h >>> 0; }
  const hex = (n) => (n >>> 0).toString(16).padStart(8, "0");
  const fmtB = (n) => n >= GiB ? (n / GiB).toFixed(2) + " GiB" : n >= MiB ? (n / MiB).toFixed(2) + " MiB" : n >= KiB ? (n / KiB).toFixed(0) + " KiB" : n + " B";
  const chunksFor = (off, len) => { const a = Math.floor(off / CHUNK), b = Math.floor((off + len - 1) / CHUNK); const s = []; for (let i = a; i <= b; i++) s.push(i); return s; };

  // Remote folder (the other computer). Invented file names and seeds.
  function remoteFolder() {
    return {
      "notes.txt": { seed: 911, size: 48 * KiB },
      "caf\u00e9 \u2615 plan \uD83C\uDF9E\uFE0F.md": { seed: 912, size: 12 * KiB },
      "aux.log": { seed: 913, size: 4 * KiB },
      "harbour-cut-final.mov": { seed: 914, size: 20 * GiB },
      "budget.xlsx": { seed: 915, size: 36 * KiB },
      "shared-roster.csv": { seed: 916, size: 48 * KiB },
      "scan-0042.tif": { seed: 917, size: 1 * MiB },
    };
  }

  // A mount of the remote folder on one OS, with a build's behaviour flags.
  function Mount(fs, os, flags) {
    this.fs = fs; this.os = os; this.f = flags; this.sent = 0; this.cache = {}; this.attr = {};
  }
  Mount.prototype.list = function () {
    return Object.keys(this.fs).map((n) => (this.os === "macos" && this.f.nfdNamesOnMac ? n.normalize("NFD") : n));
  };
  Mount.prototype.lookup = function (name) {
    if (this.os === "windows" && WIN_RESERVED.test(name)) {
      if (this.f.passReservedToWindows) return { error: "TIMEOUT", ms: 30000 };       // device name opened, program waits
      return { error: "EINVAL reserved name on Windows", ms: 2 };
    }
    const listed = this.list();
    const want = this.os === "macos" && !this.f.nfdNamesOnMac ? name.normalize("NFC") : name;
    const hit = listed.find((n) => (this.f.nfdNamesOnMac ? n === want : n.normalize("NFC") === want.normalize("NFC")));
    if (!hit) return { error: "ENOENT not found", ms: 1 };
    return { real: hit.normalize("NFC") };
  };
  Mount.prototype.stat = function (real) {
    if (this.f.staleAttrOn.includes(this.os) && this.attr[real]) return this.attr[real];
    const e = this.fs[real]; this.attr[real] = { size: e.size, seed: e.seed }; return this.attr[real];
  };
  // Read `len` bytes at `off`. Returns the checksum of what the program got, or an error.
  Mount.prototype.read = function (name, off, len, dropAtFrac) {
    const lk = this.lookup(name); if (lk.error) return lk;
    const st = this.stat(lk.real);
    const real = this.fs[lk.real];
    const n = Math.max(0, Math.min(len, st.size - off));
    const key = lk.real; const c = (this.cache[key] = this.cache[key] || {});
    const need = chunksFor(off, n);
    const ra = this.f.readaheadMiB * MiB / CHUNK;
    const last = need.length ? need[need.length - 1] : 0, maxChunk = Math.floor((real.size - 1) / CHUNK);
    for (let i = 1; i <= ra && last + i <= maxChunk; i++) need.push(last + i);
    let h = fnvStart(), got = 0;
    const dropAt = dropAtFrac === undefined ? Infinity : Math.floor(n * dropAtFrac);
    for (const ch of need) {
      if (c[ch] && c[ch] !== real.seed) delete c[ch];
      if (!c[ch]) {
        const chStart = ch * CHUNK;
        if (chStart >= off + dropAt) break;            // link is down from here on
        this.sent += Math.min(CHUNK, real.size - chStart); c[ch] = real.seed;
      }
    }
    for (let i = 0; i < n; i++) {
      if (i >= dropAt) {
        if (this.f.zeroFillOnDrop) { h = fnvAdd(h, 0); got++; continue; }
        return { error: "EIO link dropped", ms: 5000, partial: got };
      }
      h = fnvAdd(h, byteAt(real.seed, off + i)); got++;
    }
    return { sum: h >>> 0, got };
  };
  Mount.prototype.writeTempThenRename = function (tmp, target, seed, size) {
    this.fs[tmp] = { seed, size }; this.sent += size;
    if (this.os === "windows" && this.f.renameNoReplaceOnWindows && this.fs[target]) return { error: "EEXIST rename refused" };
    this.fs[target] = this.fs[tmp]; delete this.fs[tmp]; delete this.attr[target]; return { ok: true };
  };

  // Builds: invented behaviour flags. The reference build has every flag off.
  const REFERENCE = { readaheadMiB: 0, nfdNamesOnMac: false, passReservedToWindows: false, zeroFillOnDrop: false, renameNoReplaceOnWindows: false, staleAttrOn: [] };
  const BUILDS = {
    "Build 1": { readaheadMiB: 8, nfdNamesOnMac: true, passReservedToWindows: true, zeroFillOnDrop: true, renameNoReplaceOnWindows: false, staleAttrOn: ["macos"] },
    "Build 2": { readaheadMiB: 0, nfdNamesOnMac: false, passReservedToWindows: false, zeroFillOnDrop: false, renameNoReplaceOnWindows: true, staleAttrOn: ["macos"] },
  };

  // Cases. Each `run(m, fs)` does what a program would do and returns an observation.
  // `expect(os)` is the correct observation, computed from the true bytes, not from any build.
  const CASES = [
    { id: "plain-copy", title: "Plain copy of a small text file", tag: "easy",
      run: (m) => { const r = m.read("notes.txt", 0, 48 * KiB); return { ...r, sent: m.sent, need: 48 * KiB }; },
      expect: () => ({ sum: sumRange(911, 0, 48 * KiB), need: 48 * KiB }) },
    { id: "odd-name", title: "Open a file named with an accent and emoji", tag: "names",
      run: (m) => { const r = m.read("caf\u00e9 \u2615 plan \uD83C\uDF9E\uFE0F.md", 0, 12 * KiB); return { ...r, sent: m.sent, need: 12 * KiB }; },
      expect: () => ({ sum: sumRange(912, 0, 12 * KiB), need: 12 * KiB }) },
    { id: "reserved-name", title: "Remote file named aux.log", tag: "names",
      run: (m) => { const r = m.read("aux.log", 0, 4 * KiB); return { ...r, sent: m.sent, need: 4 * KiB }; },
      expect: (os) => (os === "windows" ? { error: "EINVAL reserved name on Windows" } : { sum: sumRange(913, 0, 4 * KiB), need: 4 * KiB }) },
    { id: "scrub-20g", title: "Scrub a 20 GiB video: three 64 KiB reads out of order", tag: "large",
      run: (m) => {
        const offs = [Math.floor(9.1 * GiB), 12 * GiB, 0]; let h = fnvStart();
        for (const o of offs) { const r = m.read("harbour-cut-final.mov", o, 64 * KiB); if (r.error) return { ...r, sent: m.sent }; h = fnvAdd(h, r.sum & 255) ^ r.sum; }
        return { sum: h >>> 0, sent: m.sent, need: offs.reduce((a, o) => a + chunksFor(o, 64 * KiB).length * CHUNK, 0) };
      },
      expect: () => { const offs = [Math.floor(9.1 * GiB), 12 * GiB, 0]; let h = fnvStart(); for (const o of offs) { const s = sumRange(914, o, 64 * KiB); h = fnvAdd(h, s & 255) ^ s; } return { sum: h >>> 0, need: offs.reduce((a, o) => a + (Math.floor((o + 64 * KiB - 1) / CHUNK) - Math.floor(o / CHUNK) + 1) * CHUNK, 0) }; } },
    { id: "save-rename", title: "Spreadsheet app saves: write temp file, rename over budget.xlsx", tag: "save",
      run: (m, fs) => {
        m.read("budget.xlsx", 0, 36 * KiB);
        const w = m.writeTempThenRename("~budget.tmp", "budget.xlsx", 925, 40 * KiB);
        if (w.error) return { error: w.error, sent: m.sent, leftover: Object.keys(fs).filter((n) => n.endsWith(".tmp")) };
        const r = m.read("budget.xlsx", 0, 40 * KiB);
        return { ...r, need: 116 * KiB, sent: m.sent, leftover: Object.keys(fs).filter((n) => n.endsWith(".tmp")) };
      },
      expect: () => ({ sum: sumRange(925, 0, 40 * KiB), need: 116 * KiB, leftover: [] }) },
    { id: "drop-mid-read", title: "Link drops 40% into a 1 MiB read", tag: "network",
      run: (m) => { const r = m.read("scan-0042.tif", 0, 1 * MiB, 0.4); return { ...r, sent: m.sent, need: 1 * MiB }; },
      expect: () => ({ error: "EIO link dropped" }) },
    { id: "concurrent", title: "Same folder mounted on another OS, which rewrites the file; this OS reads it again", tag: "concurrent",
      run: (m, fs) => {
        m.read("shared-roster.csv", 0, 48 * KiB);
        fs["shared-roster.csv"] = { seed: 926, size: 80 * KiB };       // the other machine's write lands on the remote
        const r = m.read("shared-roster.csv", 0, 80 * KiB);
        return { ...r, sent: m.sent, need: 128 * KiB };
      },
      expect: () => ({ sum: sumRange(926, 0, 80 * KiB), need: 128 * KiB }) },
  ];
  const SEND_BUDGET = 2;   // bytes sent may be at most 2x the bytes the reads needed (chunk aligned)
  const TIMEOUT_MS = 10000;

  function judge(c, os, got) {
    const exp = c.expect(os);
    if (got.ms !== undefined && got.ms > TIMEOUT_MS) return { pass: false, kind: "hung", why: `program waited ${got.ms / 1000} s with no answer` };
    if (exp.error) {
      if (got.error === exp.error) return { pass: true, kind: "clear error", why: got.error };
      if (got.error) return { pass: false, kind: "wrong error", why: `got ${got.error}, expected ${exp.error}` };
      return { pass: false, kind: "corrupt", why: `read reported success (${got.got} bytes, checksum ${hex(got.sum)}) where ${exp.error} was expected` };
    }
    if (got.error) return { pass: false, kind: "error", why: got.error + (got.leftover && got.leftover.length ? `; temp file left: ${got.leftover.join(", ")}` : "") };
    if (got.sum !== exp.sum) return { pass: false, kind: "corrupt", why: `checksum ${hex(got.sum)}, expected ${hex(exp.sum)}` };
    if (exp.leftover && got.leftover && got.leftover.length) return { pass: false, kind: "leftover", why: `temp file left: ${got.leftover.join(", ")}` };
    if (got.sent > SEND_BUDGET * exp.need) return { pass: false, kind: "over-send", why: `${fmtB(got.sent)} crossed the link for ${fmtB(exp.need)} of reads` };
    return { pass: true, kind: "ok", why: `checksum ${hex(got.sum)}, ${fmtB(got.sent)} sent` };
  }
  function runBuild(flags) {
    const rows = [];
    for (const c of CASES) for (let k = 0; k < 3; k++) {
      const fs = remoteFolder(); const m = new Mount(fs, OSK[k], flags);
      const got = c.run(m, fs); const j = judge(c, OSK[k], got);
      rows.push({ id: c.id, title: c.title, tag: c.tag, os: OSK[k], osLabel: OSES[k], sent: got.sent || 0, ...j });
    }
    return rows;
  }

  let current = "Build 1";
  function render() {
    const base = runBuild(BUILDS["Build 1"]);
    const rows = runBuild(BUILDS[current]);
    const passN = rows.filter((r) => r.pass).length;
    const regress = rows.filter((r, i) => !r.pass && base[i].pass);
    const fixed = rows.filter((r, i) => r.pass && !base[i].pass);
    document.getElementById("kdm-tabs").innerHTML = Object.keys(BUILDS).map((b) => `<button class="btn small ${b === current ? "" : "ghost"}" data-b="${esc(b)}">${esc(b)}</button>`).join(" ");
    document.querySelectorAll("#kdm-tabs button").forEach((el) => (el.onclick = () => { current = el.getAttribute("data-b"); render(); }));
    document.getElementById("kdm-stats").innerHTML =
      `<div class="kdm-card"><div class="kdm-num">${passN} / ${rows.length}</div><div class="kdm-lab">case and platform runs passed</div></div>` +
      `<div class="kdm-card"><div class="kdm-num">${rows.length - passN}</div><div class="kdm-lab">failed</div></div>` +
      `<div class="kdm-card"><div class="kdm-num">${current === "Build 1" ? 0 : regress.length}</div><div class="kdm-lab">regressions vs Build 1</div></div>` +
      `<div class="kdm-card"><div class="kdm-num">${current === "Build 1" ? 0 : fixed.length}</div><div class="kdm-lab">fixed vs Build 1</div></div>`;
    const cell = (r) => `<span class="pill ${r.pass ? "good" : r.kind === "hung" || r.kind === "corrupt" ? "bad" : "warn"}">${esc(r.kind)}</span>`;
    let t = `<table><thead><tr><th>Case</th><th>Kind</th>${OSES.map((o) => `<th>${esc(o)}</th>`).join("")}</tr></thead><tbody>`;
    for (const c of CASES) {
      const rr = rows.filter((r) => r.id === c.id);
      t += `<tr><td>${esc(c.title)}</td><td><span class="pill info">${esc(c.tag)}</span></td>${rr.map((r) => `<td title="${esc(r.why)}">${cell(r)}<div class="small note mono">${fmtB(r.sent)} sent</div></td>`).join("")}</tr>`;
    }
    document.getElementById("kdm-matrix").innerHTML = t + "</tbody></table>";
    const fails = rows.filter((r) => !r.pass);
    document.getElementById("kdm-fails").innerHTML = fails.length
      ? fails.map((r) => `<div class="small" style="margin:6px 0"><span class="pill bad">${esc(r.osLabel)}</span> <b>${esc(r.id)}</b>: ${esc(r.why)}${regress.includes(r) ? ' <span class="pill warn">regression</span>' : ""}</div>`).join("")
      : '<div class="small"><span class="pill good">every case passed</span></div>';
    document.getElementById("kdm-cmd").textContent =
      `$ mount-suite run --release "${current}"\n` +
      rows.map((r) => `${r.pass ? "PASS" : "FAIL"}  ${r.os.padEnd(8)} ${r.id.padEnd(14)} ${r.why}`).join("\n") +
      `\n${passN}/${rows.length} passed`;
  }
  document.addEventListener("DOMContentLoaded", () => { if (document.getElementById("kdm-matrix")) render(); });
  if (typeof module !== "undefined") module.exports = { runBuild, BUILDS, REFERENCE, CASES, sumRange, byteAt };
})();
