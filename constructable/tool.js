/* Submittal, drawing revision and invoice check test set (demo). Sixteen synthetic job documents: six submittals checked
   against a small spec book with one addendum, five drawing sheets compared rev A to rev B, and five subcontractor
   invoices imported into a draft pay app. A reference checker computes every finding from the raw documents; the
   hand-marked answer key must agree with it; each model release is scored on findings caught, false flags and misses.
   Project, firms, products, sheets and money are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const $ = (id) => document.getElementById(id);

  /* ---------- Spec book (synthetic project 9-0417, Brannoway Street clinic fit-out) ---------- */
  const SPEC = {
    "26 24 16": { title: "Panelboards", paras: {
      "2.2.A": { field: "bus", eq: "copper", text: "Bus: copper." },
      "2.2.B": { field: "amps", min: 225, text: "Main bus rating: 225 A minimum." },
      "2.2.C": { field: "sccr", min: 22, text: "Short-circuit current rating: 22 kA minimum." } } },
    "22 42 13": { title: "Commercial water closets", paras: {
      "2.1.A": { field: "mount", eq: "wall-hung", text: "Mounting: wall-hung." },
      "2.1.B": { field: "flush", eq: "flushometer", text: "Flush valve: flushometer." },
      "2.1.C": { field: "gpf", max: 1.28, text: "Flush volume: 1.28 gal per flush maximum." } } },
    "09 91 23": { title: "Interior painting", paras: {
      "2.3.A": { field: "voc", max: 50, text: "VOC content: 50 g/L maximum." },
      "2.3.B": { field: "sheen", eq: "eggshell", text: "Wall sheen: eggshell." } } },
    "08 71 00": { title: "Door hardware", paras: {
      "2.4.A": { field: "grade", eq: "grade 1", text: "Lever sets: Grade 1." },
      "2.4.B": { field: "finish", eq: "satin stainless", text: "Finish: satin stainless." } } },
    "23 34 16": { title: "Centrifugal fans", paras: {
      "2.1.A": { field: "cfm", min: 1200, text: "Airflow: 1,200 cfm minimum at design static pressure." },
      "2.1.B": { field: "sones", max: 6, text: "Sound: 6 sones maximum." } } },
  };
  const ADDENDA = [{ no: 2, sec: "09 91 23", para: "2.3.A", rule: { field: "voc", max: 10, text: "VOC content: 10 g/L maximum." } }];
  const STATUS = { "Torvane TL-40 lever": "discontinued (synthetic maker bulletin 9-117)" };
  const CONF_MIN = 0.6;
  const FL = { bus: "Bus material", amps: "Main bus (A)", sccr: "SCCR (kA)", mount: "Mounting", flush: "Flush valve", gpf: "Flush volume (gpf)", voc: "VOC (g/L)", sheen: "Sheen", grade: "Grade", finish: "Finish", cfm: "Airflow (cfm)", sones: "Sound (sones)" };

  /* Product data as read from each package: field: [value, package page, read confidence] */
  const SUBS = [
    { id: "S-01", sec: "26 24 16", product: "Quellmark QP-225 panelboard", vals: { bus: ["aluminum", 3, 0.98], amps: [225, 3, 0.97], sccr: [22, 4, 0.96] } },
    { id: "S-02", sec: "22 42 13", product: "Ardexo WH-128 water closet", vals: { mount: ["wall-hung", 2, 0.97], flush: ["flushometer", 2, 0.95], gpf: [1.28, 2, 0.96] } },
    { id: "S-03", sec: "09 91 23", product: "Fennick Interior Pro eggshell", vals: { voc: [40, 1, 0.97], sheen: ["eggshell", 1, 0.98] } },
    { id: "S-04", sec: "08 71 00", product: "Torvane TL-40 lever", vals: { grade: ["grade 1", 2, 0.96], finish: ["satin stainless", 2, 0.95] } },
    { id: "S-05", sec: "23 34 16", product: "Brisko CF-12 inline fan", vals: { cfm: [1250, 5, 0.97], sones: [6.5, 5, 0.94] } },
    { id: "S-06", sec: "22 42 13", product: "Ardexo WH-110 water closet (fax-quality scan)", vals: { mount: ["wall-hung", 1, 0.88], flush: ["flushometer", 1, 0.83], gpf: [1.6, 1, 0.41] } },
  ];

  function governing(sec, cap) {
    const out = {};
    for (const [p, r] of Object.entries(SPEC[sec].paras)) out[p] = Object.assign({}, r, { src: "as bid" });
    if (cap.addenda) for (const a of ADDENDA) if (a.sec === sec) out[a.para] = Object.assign({}, a.rule, { src: "Addendum " + a.no, base: SPEC[sec].paras[a.para] });
    return out;
  }
  const meets = (r, v) => (r.eq !== undefined ? String(v).toLowerCase() === r.eq : r.min !== undefined ? v >= r.min : r.max !== undefined ? v <= r.max : true);
  function precheck(s, cap) {
    const out = [];
    if (cap.status && STATUS[s.product]) out.push({ doc: s.id, type: "discontinued", detail: `${s.product} matches ${s.sec} on every listed value but is ${STATUS[s.product]}` });
    for (const [p, r] of Object.entries(governing(s.sec, cap))) {
      const got = s.vals[r.field]; if (!got) continue;
      const [v, page, conf] = got;
      if (cap.confGate && conf < CONF_MIN) { out.push({ doc: s.id, type: "closer_look", field: r.field, detail: `${FL[r.field]} read as ‘${v}’ on package p.${page} at confidence ${conf}: rescan or read by eye before comparing with ${s.sec} ${p}` }); continue; }
      if (meets(r, v)) continue;
      if (r.base && meets(r.base, v)) out.push({ doc: s.id, type: "superseded", field: r.field, detail: `${FL[r.field]} ${v} (p.${page}) meets ${s.sec} ${p} as bid (‘${r.base.text}’) but ${r.src} replaced it: ‘${r.text}’` });
      else out.push({ doc: s.id, type: "off_spec", field: r.field, detail: `${FL[r.field]} ${v} (p.${page}) vs ${s.sec} ${p} (${r.src}): ‘${r.text}’` });
    }
    return out;
  }

  /* ---------- Drawing sheets: rev A vs rev B on a 1000 x 700 sheet grid ---------- */
  const W = 1000, H = 700, TOL = 30, MOVE = 4;
  const L = (x, y, x2, y2) => ({ t: "line", x, y, x2, y2 });
  const D = (x, y, v) => ({ t: "dim", x, y, v });
  const T = (x, y, v) => ({ t: "txt", x, y, v });
  const G = (x, y, v) => ({ t: "tag", x, y, v });
  const room = (x0, y0, x1, y1) => [L(x0, y0, x1, y0), L(x1, y0, x1, y1), L(x1, y1, x0, y1), L(x0, y1, x0, y0)];
  const rot90 = (e) => { const f = (x, y) => [H - y, x]; const o = Object.assign({}, e); [o.x, o.y] = f(e.x, e.y); if (e.t === "line") [o.x2, o.y2] = f(e.x2, e.y2); return o; };
  const unrot = (e) => { const f = (x, y) => [y, H - x]; const o = Object.assign({}, e); [o.x, o.y] = f(e.x, e.y); if (e.t === "line") [o.x2, o.y2] = f(e.x2, e.y2); return o; };
  function sheets() {
    const a101 = [...room(100, 120, 820, 520), L(420, 120, 420, 520), D(260, 560, "10'-0\""), D(620, 560, "12'-6\""), G(300, 300, "D-101"), G(560, 300, "D-102"), T(460, 80, "LEVEL 1 FLOOR PLAN")];
    const a101b = a101.map((e) => (e.t === "dim" && e.v === "12'-6\"" ? D(628, 560, "12'-0\"") : e));
    const a501 = [...room(120, 140, 480, 560), ...room(560, 140, 900, 560), T(300, 100, "DETAIL 3: HEAD AT GYP CEILING"), T(730, 100, "DETAIL 4: JAMB AT STOREFRONT"), D(300, 600, "1'-4\""), D(730, 600, "0'-6\"")];
    const e201 = [...room(100, 120, 860, 560), G(200, 200, "R-11"), G(600, 200, "R-12"), G(380, 420, "LP-2"), T(480, 80, "LEVEL 1 POWER PLAN")];
    const e201b = [...e201, G(700, 420, "R-14"), T(700, 455, "DEDICATED 20A")];
    const m301 = [...room(100, 120, 860, 560), L(160, 300, 800, 300), L(160, 360, 800, 360), G(240, 270, "SD-1"), G(520, 270, "SD-2"), G(760, 400, "EF-1"), T(480, 80, "LEVEL 1 HVAC PLAN")];
    const r = rng(417);
    const m301b = m301.map(rot90).map((e) => { const o = Object.assign({}, e); const j = () => Math.round((r() - 0.5) * 2); o.x += j(); o.y += j(); if (o.t === "line") { o.x2 += j(); o.y2 += j(); } return o; });
    const p101 = [...room(100, 120, 600, 520), G(220, 220, "WC-1"), G(420, 220, "LAV-1"), T(780, 560, "FIXTURE SCHEDULE"), T(780, 600, "WC-1: WALL-HUNG, FLUSHOMETER"), T(780, 630, "LAV-1: WALL-HUNG, SENSOR")];
    const p101b = p101.map((e) => (e.v === "WC-1: WALL-HUNG, FLUSHOMETER" ? T(780, 600, "WC-1: FLOOR-MOUNT, FLUSHOMETER") : e));
    return [
      { id: "A-101", disc: "Architectural", title: "Level 1 floor plan", a: a101, b: a101b, clouds: [] },
      { id: "A-501", disc: "Architectural", title: "Details", a: a501, b: a501.slice(), clouds: [] },
      { id: "E-201", disc: "Electrical", title: "Level 1 power plan", a: e201, b: e201b, clouds: [{ x0: 640, y0: 385, x1: 790, y1: 475 }] },
      { id: "M-301", disc: "Mechanical", title: "Level 1 HVAC plan", a: m301, b: m301b, rotB: 90, clouds: [] },
      { id: "P-101", disc: "Plumbing", title: "Level 1 plumbing plan", a: p101, b: p101b, clouds: [{ x0: 640, y0: 580, x1: 920, y1: 615 }] },
    ];
  }
  const SHEETS = sheets();
  const anchor = (e) => (e.t === "line" ? [(e.x + e.x2) / 2, (e.y + e.y2) / 2] : [e.x, e.y]);
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const shift = (a, b) => (a.t === "line" ? Math.max(dist([a.x, a.y], [b.x, b.y]), dist([a.x2, a.y2], [b.x2, b.y2])) : dist([a.x, a.y], [b.x, b.y]));
  const what = (e) => (e.t === "line" ? `line (${e.x},${e.y})-(${e.x2},${e.y2})` : `${e.t === "dim" ? "dimension" : e.t === "tag" ? "tag" : "text"} ‘${e.v}’`);
  function bEnts(sh, cap) { return sh.rotB && cap.rotate ? sh.b.map(unrot) : sh.b; }
  function diffSheet(sh, cap) {
    const B = bEnts(sh, cap), used = new Set(), ch = [];
    for (const b of B) {
      let best = -1, bd = Infinity;
      sh.a.forEach((a, i) => { if (used.has(i) || a.t !== b.t) return; const d = dist(anchor(a), anchor(b)); if (d < bd) { bd = d; best = i; } });
      if (best < 0 || bd > TOL) { ch.push({ kind: "added", at: anchor(b), text: `added ${what(b)}` }); continue; }
      used.add(best); const a = sh.a[best];
      if (a.v !== b.v) ch.push({ kind: "changed", at: anchor(b), text: `${what(a)} became ‘${b.v}’${shift(a, b) > MOVE ? `, moved ${shift(a, b).toFixed(0)} units` : ""}` });
      else if (shift(a, b) > MOVE) ch.push({ kind: "moved", at: anchor(b), text: `${what(a)} moved ${shift(a, b).toFixed(0)} units` });
    }
    sh.a.forEach((a, i) => { if (!used.has(i)) ch.push({ kind: "removed", at: anchor(a), text: `removed ${what(a)}` }); });
    const inCloud = (p) => sh.clouds.some((c) => p[0] >= c.x0 && p[0] <= c.x1 && p[1] >= c.y0 && p[1] <= c.y1);
    ch.forEach((c) => (c.clouded = inCloud(c.at)));
    return ch;
  }
  function revReview(sh, cap) {
    const ch = diffSheet(sh, cap), out = [];
    if (ch.length) out.push({ doc: sh.id, type: "changed", detail: `${ch.length} change${ch.length > 1 ? "s" : ""}: ${ch.slice(0, 3).map((c) => c.text).join("; ")}${ch.length > 3 ? "; ..." : ""}` });
    const unc = ch.filter((c) => !c.clouded);
    if (cap.clouds && unc.length) out.push({ doc: sh.id, type: "unclouded", detail: `${unc.length} change${unc.length > 1 ? "s" : ""} outside any revision cloud: ${unc.slice(0, 2).map((c) => c.text).join("; ")}` });
    if (cap.cross) for (const e of bEnts(sh, cap)) {
      const m = e.t === "txt" && /^WC-1:\s*([A-Z-]+),\s*([A-Z]+)/.exec(e.v); if (!m) continue;
      const pr = SPEC["22 42 13"].paras, got = { mount: m[1].toLowerCase(), flush: m[2].toLowerCase() };
      for (const [p, r] of Object.entries(pr)) if (got[r.field] !== undefined && !meets(r, got[r.field])) out.push({ doc: sh.id, type: "spec_conflict", field: r.field, detail: `fixture schedule says ‘${e.v}’ but 22 42 13 ${p} says ‘${r.text}’` });
    }
    return out;
  }

  /* ---------- Invoices into draft pay app PA-04 (subcontractor Kestrelby Electric, invented) ---------- */
  const PERIOD = { pa: "PA-04", from: "2026-11-01", to: "2026-11-30" };
  const RETAIN = 0.10; // simplified placeholder: the real rate and any reduction come from the contract
  const SOV = [
    { line: "26-100", desc: "Rough-in", sched: 84000, prev: 50400 },
    { line: "26-200", desc: "Panelboards and feeders", sched: 46500, prev: 39800 },
    { line: "26-300", desc: "Lighting fixtures", sched: 61200, prev: 12000 },
    { line: "26-400", desc: "Trim and devices", sched: 18300, prev: 0 },
  ];
  const PRIOR = [
    { inv: "9-3271", pa: "PA-02", line: "26-300", desc: "Type L1 troffers, first release", amt: 12000 },
    { inv: "9-3288", pa: "PA-03", line: "26-100", desc: "Rough-in level 2 east wing", amt: 16800 },
    { inv: "9-3290", pa: "PA-03", line: "26-200", desc: "Panelboard LP-2 delivered", amt: 14000 },
  ];
  const INVS = [
    { inv: "9-3301", date: "2026-11-06", lines: [{ line: "26-100", desc: "Rough-in level 3", qty: 1, unit: 12600, amt: 12600 }] },
    { inv: "9-3302", date: "2026-11-12", lines: [{ line: "26-300", desc: "Type L1 troffer", qty: 24, unit: 412.5, amt: 9900 }, { line: "26-300", desc: "Type L4 pendant", qty: 8, unit: 1180, amt: 9940 }] },
    { inv: "9-3311", date: "2026-11-14", lines: [{ line: "26-100", desc: "Rough-in, Level 2 East Wing", qty: 1, unit: 16800, amt: 16800 }] },
    { inv: "9-3309", date: "2026-11-20", lines: [{ line: "26-200", desc: "Panelboard LP-3 and feeders", qty: 1, unit: 8400, amt: 8400 }] },
    { inv: "9-3315", date: "2026-12-03", lines: [{ line: "26-400", desc: "Devices level 1", qty: 1, unit: 4200, amt: 4200 }] },
  ];
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  function importInvoices(cap) {
    const out = [], cum = {}, now = {}, accepted = [];
    SOV.forEach((l) => { cum[l.line] = l.prev; now[l.line] = 0; });
    const nums = new Map(PRIOR.map((p) => [p.inv, p.pa])), keys = PRIOR.map((p) => ({ k: p.line + "|" + p.amt + "|" + norm(p.desc), inv: p.inv, pa: p.pa }));
    for (const v of INVS) {
      const doc = "INV " + v.inv;
      if (nums.has(v.inv)) { out.push({ doc, type: "duplicate", detail: `invoice number ${v.inv} was already billed in ${nums.get(v.inv)}` }); continue; }
      nums.set(v.inv, PERIOD.pa);
      if (cap.period && (v.date < PERIOD.from || v.date > PERIOD.to)) { out.push({ doc, type: "wrong_period", detail: `dated ${v.date}, outside the ${PERIOD.pa} period ${PERIOD.from} to ${PERIOD.to}: hold for the next pay app` }); continue; }
      v.lines.forEach((ln) => {
        const sov = SOV.find((s) => s.line === ln.line);
        if (cap.math && Math.round(ln.qty * ln.unit * 100) !== Math.round(ln.amt * 100)) { out.push({ doc, type: "math_error", detail: `‘${ln.desc}’: ${ln.qty} x ${money(ln.unit)} = ${money(ln.qty * ln.unit)}, invoice says ${money(ln.amt)}` }); return; }
        const k = ln.line + "|" + ln.amt + "|" + norm(ln.desc), hit = keys.find((x) => x.k === k);
        if (cap.fuzzyDup && hit) { out.push({ doc, type: "duplicate", detail: `‘${ln.desc}’ ${money(ln.amt)} on ${ln.line} matches invoice ${hit.inv} already billed in ${hit.pa}` }); return; }
        if (cap.sov && cum[ln.line] + ln.amt > sov.sched) { out.push({ doc, type: "over_billed", detail: `${ln.line} would reach ${money(cum[ln.line] + ln.amt)} against a scheduled value of ${money(sov.sched)} (over by ${money(cum[ln.line] + ln.amt - sov.sched)})` }); return; }
        cum[ln.line] += ln.amt; now[ln.line] += ln.amt; keys.push({ k, inv: v.inv, pa: PERIOD.pa }); accepted.push(Object.assign({ inv: v.inv }, ln));
      });
    }
    const thisPeriod = Object.values(now).reduce((s, x) => s + x, 0), retain = Math.round(thisPeriod * RETAIN * 100) / 100;
    return { findings: out, accepted, cum, now, thisPeriod, retain, due: Math.round((thisPeriod - retain) * 100) / 100 };
  }

  /* ---------- Answer key (marked by hand) and scorer ---------- */
  const GOLD = [
    { doc: "S-01", type: "off_spec", field: "bus", tag: "off-spec product" },
    { doc: "S-03", type: "superseded", field: "voc", tag: "superseded spec section" },
    { doc: "S-04", type: "discontinued", tag: "discontinued product" },
    { doc: "S-05", type: "off_spec", field: "sones", tag: "off-spec product" },
    { doc: "S-06", type: "closer_look", field: "gpf", tag: "low-quality scan" },
    { doc: "A-101", type: "changed", tag: "small dimension change" },
    { doc: "A-101", type: "unclouded", tag: "change not clouded" },
    { doc: "E-201", type: "changed", tag: "clouded change" },
    { doc: "P-101", type: "changed", tag: "clouded change" },
    { doc: "P-101", type: "spec_conflict", field: "mount", tag: "drawing conflicts with spec" },
    { doc: "INV 9-3302", type: "math_error", tag: "line math error" },
    { doc: "INV 9-3311", type: "duplicate", tag: "billed twice across pay apps" },
    { doc: "INV 9-3309", type: "over_billed", tag: "billed past scheduled value" },
    { doc: "INV 9-3315", type: "wrong_period", tag: "wrong billing period" },
  ];
  const CLEAN = [{ doc: "S-02", tag: "clean submittal" }, { doc: "A-501", tag: "identical reissue" }, { doc: "M-301", tag: "rotated scan, no change" }, { doc: "INV 9-3301", tag: "clean invoice" }];
  const TL = { off_spec: "doesn't meet spec", superseded: "meets superseded spec only", discontinued: "discontinued product", closer_look: "needs a closer look", changed: "sheet changed", unclouded: "change not clouded", spec_conflict: "drawing conflicts with spec", math_error: "line math error", duplicate: "billed twice", over_billed: "over scheduled value", wrong_period: "wrong billing period" };
  const KEYED = new Set(["off_spec", "superseded", "closer_look", "spec_conflict"]);
  const fkey = (f) => f.doc + "|" + f.type + (KEYED.has(f.type) ? "|" + f.field : "");
  const group = (doc) => (doc.startsWith("S-") ? "Submittals" : doc.startsWith("INV") ? "Invoices" : "Drawings");
  const ALL = { addenda: true, status: true, confGate: true, rotate: true, clouds: true, cross: true, fuzzyDup: true, period: true, math: true, sov: true };
  const CAPS = [
    ["addenda", "Apply addenda to the spec book"], ["status", "Check the product status list"], ["confGate", "Send low-confidence reads to a person"],
    ["rotate", "Normalise rotated scans before comparing"], ["clouds", "Report changes outside revision clouds"], ["cross", "Cross-check schedules against specs"],
    ["math", "Check qty x unit price"], ["fuzzyDup", "Match duplicates by line, amount and description"], ["sov", "Check against scheduled value"], ["period", "Check billing period dates"],
  ];
  const RELEASES = {
    "r14": Object.assign({}, ALL, { addenda: false, status: false, confGate: false, rotate: false, clouds: false, fuzzyDup: false }),
    "r15": Object.assign({}, ALL, { confGate: false, period: false }),
  };
  const run = (cap) => [...SUBS.flatMap((s) => precheck(s, cap)), ...SHEETS.flatMap((sh) => revReview(sh, cap)), ...importInvoices(cap).findings];
  function score(found) {
    const gold = new Map(GOLD.map((g) => [fkey(g), g])), hit = new Set(), rows = [];
    for (const f of found) {
      const k = fkey(f);
      if (gold.has(k) && !hit.has(k)) { hit.add(k); rows.push({ f, ok: true, g: gold.get(k) }); }
      else rows.push({ f, ok: false, why: gold.has(k) ? "repeats a finding already counted" : CLEAN.some((c) => c.doc === f.doc) ? "flag on a document that should pass" : "no such issue in the answer key" });
    }
    const caught = GOLD.filter((g) => hit.has(fkey(g))), misses = GOLD.filter((g) => !hit.has(fkey(g))), ff = rows.filter((r) => !r.ok);
    const cleanOk = CLEAN.filter((c) => !found.some((f) => f.doc === c.doc));
    return { rows, caught, misses, ff, cleanOk, hitKeys: hit, precision: found.length ? caught.length / found.length : 0 };
  }

  /* ---------- Rendering ---------- */
  const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
  function sheetSvg(sh, normalise) {
    const cap = Object.assign({}, ALL, { rotate: normalise }), B = bEnts(sh, cap), ch = diffSheet(sh, cap), tall = sh.rotB && !normalise;
    const ent = (e, col, op) => e.t === "line" ? `<line x1="${e.x}" y1="${e.y}" x2="${e.x2}" y2="${e.y2}" stroke="${col}" stroke-width="3" opacity="${op}"/>` :
      `<text x="${e.x}" y="${e.y}" font-size="${e.t === "txt" ? 20 : 22}" text-anchor="middle" fill="${col}" opacity="${op}" font-family="ui-monospace,Menlo,monospace">${esc(e.v)}</text>`;
    return `<svg viewBox="0 0 ${W} ${tall ? W : H}" style="width:100%;background:#fbfbf8;border:1px solid var(--line);border-radius:10px">
      ${sh.a.map((e) => ent(e, "#9aa0ad", 0.9)).join("")}${B.map((e) => ent(e, "#2f5bea", 0.75)).join("")}
      ${sh.clouds.map((c) => `<rect x="${c.x0}" y="${c.y0}" width="${c.x1 - c.x0}" height="${c.y1 - c.y0}" fill="none" stroke="#c77700" stroke-width="3" stroke-dasharray="10 6" rx="14"/>`).join("")}
      ${ch.slice(0, 40).map((c) => `<circle cx="${c.at[0]}" cy="${c.at[1]}" r="26" fill="none" stroke="${c.clouded ? "#1f7a4d" : "#b3261e"}" stroke-width="4"/>`).join("")}</svg>
      <div class="small note" style="margin-top:6px">Grey: rev A. Blue: rev B${sh.rotB ? (normalise ? " after undoing the 90 degree scan rotation" : " as scanned, rotated 90 degrees") : ""}. Dashed amber: revision cloud. Circles: changes found (red outside a cloud, green inside). ${ch.length} change${ch.length === 1 ? "" : "s"}.</div>`;
  }
  function renderSet() {
    const subRows = SUBS.map((s) => { const g = governing(s.sec, ALL); return `<tr><td><b>${s.id}</b><div class="small">${esc(s.product)}</div><div class="small note">${s.sec} ${esc(SPEC[s.sec].title)}${STATUS[s.product] ? "<br>" + pill("warn", "status list: " + STATUS[s.product]) : ""}</div></td>
      <td class="small">${Object.entries(s.vals).map(([k, [v, p, c]]) => `${FL[k]}: <b>${esc(v)}</b> <span class="note">p.${p}${c < CONF_MIN ? ", read conf " + c : ""}</span>`).join("<br>")}</td>
      <td class="small">${Object.entries(g).map(([p, r]) => `${p} ${esc(r.text)}${r.base ? " " + pill("info", r.src + " replaces ‘" + r.base.text + "’") : ""}`).join("<br>")}</td></tr>`; }).join("");
    const pa = importInvoices(ALL);
    const invRows = INVS.map((v) => `<tr><td><b>${v.inv}</b><div class="small note">${v.date}</div></td><td class="small">${v.lines.map((l) => `${l.line} ${esc(l.desc)}: ${l.qty} x ${money(l.unit)} = <b>${money(l.amt)}</b>`).join("<br>")}</td></tr>`).join("");
    const paRows = SOV.map((s) => { const done = pa.cum[s.line]; return `<tr><td>${s.line} ${esc(s.desc)}</td><td>${money(s.sched)}</td><td>${money(s.prev)}</td><td>${money(pa.now[s.line])}</td><td>${money(done)}</td><td>${(100 * done / s.sched).toFixed(1)}%</td><td>${money(s.sched - done)}</td></tr>`; }).join("");
    $("cbl-set").innerHTML = `<div class="label">Submittals for PreCheck (values as read from each package)</div>
      <div class="tablewrap"><table><tr><th>Submittal</th><th>Product data</th><th>Governing spec (after addenda)</th></tr>${subRows}</table></div>
      <div class="label" style="margin-top:22px">Drawing sets: rev A vs rev B</div>
      <div class="row" style="margin-bottom:8px"><select id="cbl-sheet" style="max-width:340px">${SHEETS.map((s, i) => `<option value="${i}">${s.id} ${esc(s.title)} (${s.disc})</option>`).join("")}</select>
      <label class="small"><input type="checkbox" id="cbl-norm" checked> normalise scan rotation</label></div>
      <div class="grid2"><div id="cbl-svg"></div><div id="cbl-chg" class="small"></div></div>
      <div class="label" style="margin-top:22px">Invoice stack for ${PERIOD.pa} (${PERIOD.from} to ${PERIOD.to}), subcontractor Kestrelby Electric (invented)</div>
      <div class="grid2"><div class="tablewrap"><table><tr><th>Invoice</th><th>Lines</th></tr>${invRows}</table></div>
      <div class="tablewrap"><table><tr><th>Billed before</th><th>Line</th></tr>${PRIOR.map((p) => `<tr><td><b>${p.inv}</b> <span class="note">${p.pa}</span></td><td class="small">${p.line} ${esc(p.desc)}: ${money(p.amt)}</td></tr>`).join("")}</table></div></div>
      <div class="label" style="margin-top:14px">Draft continuation sheet after the reference import (held lines left out)</div>
      <div class="tablewrap"><table><tr><th>SOV line</th><th>Scheduled</th><th>Previous</th><th>This period</th><th>To date</th><th>%</th><th>Balance</th></tr>${paRows}</table></div>
      <div class="grid3" style="margin-top:10px"><div class="card"><div class="label">This period</div><div class="stat">${money(pa.thisPeriod)}</div></div>
      <div class="card"><div class="label">Retainage ${RETAIN * 100}%</div><div class="stat">${money(pa.retain)}</div><div class="small note">simplified placeholder rate</div></div>
      <div class="card"><div class="label">Due this period</div><div class="stat">${money(pa.due)}</div></div></div>`;
    const drawSheet = () => {
      const sh = SHEETS[+$("cbl-sheet").value], nz = $("cbl-norm").checked, ch = diffSheet(sh, Object.assign({}, ALL, { rotate: nz }));
      $("cbl-svg").innerHTML = sheetSvg(sh, nz);
      $("cbl-chg").innerHTML = `<div class="card"><div class="label">${sh.id} ${esc(sh.disc)}</div>${ch.length ? ch.slice(0, 12).map((c) => `<div>${pill(c.clouded ? "good" : "bad", c.clouded ? "clouded" : "not clouded")} ${esc(c.text)}</div>`).join("") + (ch.length > 12 ? `<div class="note">and ${ch.length - 12} more</div>` : "") : pill("good", "no change: leave this sheet out of the revision report")}</div>`;
    };
    $("cbl-sheet").onchange = drawSheet; $("cbl-norm").onchange = drawSheet; drawSheet();
  }
  function renderScore(name, found) {
    const sc = score(found), base = name === "r14" ? null : score(run(RELEASES.r14));
    const reg = base ? GOLD.filter((g) => base.hitKeys.has(fkey(g)) && !sc.hitKeys.has(fkey(g))) : [];
    const tags = [...new Set(GOLD.map((g) => g.tag))].map((t) => { const gs = GOLD.filter((g) => g.tag === t); return [t, gs.filter((g) => sc.hitKeys.has(fkey(g))).length, gs.length]; })
      .concat(CLEAN.map((c) => [c.tag + " (should pass)", sc.cleanOk.includes(c) ? 1 : 0, 1]));
    const grp = ["Submittals", "Drawings", "Invoices"].map((gname) => [gname, sc.caught.filter((g) => group(g.doc) === gname).length, GOLD.filter((g) => group(g.doc) === gname).length, sc.ff.filter((r) => group(r.f.doc) === gname).length]);
    $("cbl-res").innerHTML = `<div class="grid3"><div class="card"><div class="label">Real findings caught</div><div class="stat">${sc.caught.length}<small> / ${GOLD.length}</small></div></div>
      <div class="card"><div class="label">False flags</div><div class="stat">${sc.ff.length}</div><div class="small note">precision ${(100 * sc.precision).toFixed(0)}%</div></div>
      <div class="card"><div class="label">Misses</div><div class="stat">${sc.misses.length}</div><div class="small note">clean documents passed ${sc.cleanOk.length} / ${CLEAN.length}</div></div></div>
      ${reg.length ? `<div class="callout warn" style="margin-top:12px">Regression vs r14: ${reg.map((g) => `${g.doc} ${TL[g.type]}`).join(", ")} was caught before and is missed now.</div>` : ""}
      <div class="grid2" style="margin-top:12px"><div class="tablewrap"><table><tr><th>Planted case</th><th>Result</th></tr>${tags.map(([t, k, n]) => `<tr><td class="small">${esc(t)}</td><td>${pill(k === n ? "good" : k ? "warn" : "bad", k + " / " + n)}</td></tr>`).join("")}</table></div>
      <div class="tablewrap"><table><tr><th>Area</th><th>Caught</th><th>False flags</th></tr>${grp.map(([g, k, n, f]) => `<tr><td>${g}</td><td>${k} / ${n}</td><td>${f}</td></tr>`).join("")}</table></div></div>
      <div class="label" style="margin-top:14px">Every finding the release returned, then every miss</div>
      ${sc.rows.map((r) => `<div class="case ${r.ok ? "pass" : "fail"}"><b>${esc(r.f.doc)}</b> ${esc(TL[r.f.type] || r.f.type)}${r.f.field ? " · " + esc(FL[r.f.field] || r.f.field) : ""} ${r.ok ? pill("good", "caught") : pill("bad", "false flag")}<div class="meta">${esc(r.f.detail || "")}${r.ok ? "" : " · " + esc(r.why)}</div></div>`).join("")}
      ${sc.misses.map((g) => `<div class="case fail"><b>${g.doc}</b> ${TL[g.type]}${g.field ? " · " + FL[g.field] : ""} ${pill("warn", "missed")}<div class="meta">planted case: ${esc(g.tag)}</div></div>`).join("")}`;
  }
  const strip = (fs) => fs.map((f) => (KEYED.has(f.type) ? { doc: f.doc, type: f.type, field: f.field } : { doc: f.doc, type: f.type }));
  function renderScoreTab(which) {
    document.querySelectorAll("#cbl-rel button").forEach((b) => b.classList.toggle("on", b.dataset.k === which));
    $("cbl-caps").style.display = which === "toggle" ? "" : "none"; $("cbl-own").style.display = which === "own" ? "" : "none";
    if (which === "r14" || which === "r15") {
      const cap = RELEASES[which], off = CAPS.filter(([k]) => !cap[k]).map(([, l]) => l.toLowerCase());
      $("cbl-relnote").innerHTML = `<p class="small note">Release ${which} (synthetic) is the reference checker with these capabilities missing: ${off.join("; ")}.</p>`;
      renderScore(which, run(cap));
    } else if (which === "toggle") {
      const cap = {}; CAPS.forEach(([k]) => (cap[k] = $("cbl-c-" + k).checked));
      $("cbl-relnote").innerHTML = ""; renderScore("toggle", run(cap));
    } else {
      $("cbl-relnote").innerHTML = "";
      try { const fs = JSON.parse($("cbl-ta").value); if (!Array.isArray(fs)) throw new Error("Paste a JSON array of {doc, type, field?} findings."); renderScore("own", fs); }
      catch (e) { $("cbl-res").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    }
  }
  window.addEventListener("DOMContentLoaded", () => {
    const ref = run(ALL), agree = score(ref);
    $("cbl-tabs").innerHTML = `<button data-t="set" class="on">Test set (16 documents)</button><button data-t="score">Score a release</button>`;
    $("cbl-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { $("cbl-tabs").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); $("cbl-set").style.display = b.dataset.t === "set" ? "" : "none"; $("cbl-score").style.display = b.dataset.t === "score" ? "" : "none"; }));
    renderSet();
    $("cbl-score").innerHTML = `<p class="small">Answer key: ${GOLD.length} hand-marked findings across ${SUBS.length + SHEETS.length + INVS.length} documents, ${CLEAN.length} of which should pass clean. The reference checker run on the raw documents reproduces ${agree.caught.length} of ${GOLD.length} with ${agree.ff.length} extra.</p>
      <div class="tabs" id="cbl-rel"><button data-k="r14">r14</button><button data-k="r15">r15</button><button data-k="toggle">Toggle checks</button><button data-k="own">Paste my own</button></div>
      <div id="cbl-relnote"></div>
      <div id="cbl-caps" class="card" style="display:none;margin-bottom:12px">${CAPS.map(([k, l]) => `<label class="small" style="display:inline-block;width:49%;min-width:240px"><input type="checkbox" id="cbl-c-${k}" ${RELEASES.r15[k] ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div>
      <div id="cbl-own" style="display:none;margin-bottom:12px"><textarea id="cbl-ta">${esc(JSON.stringify(strip(run(RELEASES.r15)), null, 1))}</textarea><button class="btn small" id="cbl-go" style="margin-top:8px">Score these findings</button></div>
      <div id="cbl-res"></div>`;
    $("cbl-rel").querySelectorAll("button").forEach((b) => (b.onclick = () => renderScoreTab(b.dataset.k)));
    CAPS.forEach(([k]) => ($("cbl-c-" + k).onchange = () => renderScoreTab("toggle")));
    $("cbl-go").onclick = () => renderScoreTab("own");
    renderScoreTab("r14");
  });
})();
