/* RTL verification evaluation set (demo). Small specs, each paired with a design (some with planted bugs), a short
   "shipped" testbench and a hidden testbench. A tiny Verilog-subset parser and two-state event simulator in this file
   run every design against hidden reference RTL, and static checks look for inferred latches, constructs synthesis
   rejects, unsynchronised clock-domain crossings and the wrong reset style. Each agent version's verdicts and fixes
   are scored. All modules, specs and agent outputs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mask = (w) => (w >= 32 ? 0xffffffff : (1 << w) - 1) >>> 0;

  // ---------- Verilog subset: lexer and parser ----------
  function lex(src) {
    const toks = []; let i = 0, line = 1;
    const err = (m) => { throw new Error(`line ${line}: ${m}`); };
    while (i < src.length) {
      const c = src[i], rest = src.slice(i); let m;
      if (c === "\n") { line++; i++; continue; }
      if (/\s/.test(c)) { i++; continue; }
      if (rest.startsWith("//")) { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (rest.startsWith("/*")) { const j = src.indexOf("*/", i + 2); if (j < 0) err("unclosed comment"); line += (src.slice(i, j).match(/\n/g) || []).length; i = j + 2; continue; }
      if ((m = rest.match(/^(\d+)'([bdh])([0-9a-fA-F_]+)/))) { const d = m[3].replace(/_/g, ""); toks.push({ t: "num", v: parseInt(d, { b: 2, d: 10, h: 16 }[m[2]]) & mask(+m[1]), w: +m[1], line }); i += m[0].length; continue; }
      if ((m = rest.match(/^\d+/))) { toks.push({ t: "num", v: +m[0], w: 32, line }); i += m[0].length; continue; }
      if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/))) { toks.push({ t: "id", v: m[0], line }); i += m[0].length; continue; }
      if ((m = rest.match(/^\$[A-Za-z_]+/))) { toks.push({ t: "sys", v: m[0], line }); i += m[0].length; continue; }
      if ((m = rest.match(/^(<=|>=|==|!=|&&|\|\|)/))) { toks.push({ t: "op", v: m[0], line }); i += 2; continue; }
      if ("()[]{};,:?@#=<>+-*&|^~!".includes(c)) { toks.push({ t: "op", v: c, line }); i++; continue; }
      err(`unexpected character '${c}'`);
    }
    toks.push({ t: "eof", v: "", line });
    return toks;
  }
  function parse(src) {
    const T = lex(src); let p = 0;
    const peek = (o = 0) => T[p + o], next = () => T[p++];
    const is = (v) => T[p].v === v && T[p].t !== "num";
    const err = (m) => { throw new Error(`line ${T[p].line}: ${m} (near '${T[p].v}')`); };
    const want = (v) => { if (!is(v)) err(`expected '${v}'`); return next(); };
    const id = () => { if (T[p].t !== "id") err("expected a name"); return next().v; };
    const constNum = () => { if (T[p].t !== "num") err("expected a constant"); return next().v; };
    const range = () => { if (!is("[")) return 1; next(); const hi = constNum(); want(":"); const lo = constNum(); want("]"); if (lo !== 0) err("ranges must end at 0"); return hi + 1; };
    const M = { name: "", sigs: {}, ports: [], assigns: [], always: [], initials: [], delays: 0, sys: [] };
    const decl = (n, o) => { if (M.sigs[n]) err(`'${n}' declared twice`); M.sigs[n] = o; };
    // expressions
    const PREC = [["||"], ["&&"], ["|"], ["^"], ["&"], ["==", "!="], ["<", "<=", ">", ">="], ["+", "-"], ["*"]];
    function primary() {
      const t = peek();
      if (t.t === "num") { next(); return { k: "num", v: t.v, w: t.w }; }
      if (is("(")) { next(); const e = expr(); want(")"); return e; }
      if (t.t === "sys") err(`system call ${t.v} is not supported in this subset`);
      if (t.t === "id") {
        next(); const n = t.v;
        if (is("[")) { next(); const a = expr(); if (is(":")) { next(); const lo = constNum(); want("]"); if (a.k !== "num") err("part-select bounds must be constants"); return { k: "part", n, hi: a.v, lo }; } want("]"); return { k: "bit", n, idx: a }; }
        return { k: "id", n };
      }
      err("expected an expression");
    }
    function unary() { if (is("~") || is("!") || is("-")) { const op = next().v; return { k: "un", op, a: unary() }; } return primary(); }
    function bin(l) { if (l === PREC.length) return unary(); let a = bin(l + 1); while (PREC[l].includes(T[p].v) && T[p].t === "op") { const op = next().v; a = { k: "bin", op, a, b: bin(l + 1) }; } return a; }
    function expr() { const c = bin(0); if (is("?")) { next(); const a = expr(); want(":"); const b = expr(); return { k: "tern", c, a, b }; } return c; }
    // statements
    function lhs() { const n = id(); if (is("[")) { next(); const idx = expr(); want("]"); return { n, idx }; } return { n }; }
    function delay() { if (is("#")) { next(); constNum(); M.delays++; } }
    function asg(needSemi) { const L = lhs(); let nb; if (is("<=")) nb = true; else if (is("=")) nb = false; else err("expected = or <="); next(); delay(); const e = expr(); if (needSemi) want(";"); return { k: "asg", nb, lhs: L, e, line: T[p - 1].line }; }
    function stmt() {
      delay();
      if (is("begin")) { next(); const s = []; while (!is("end")) { if (T[p].t === "eof") err("missing end"); s.push(stmt()); } next(); return { k: "blk", s }; }
      if (is("if")) { next(); want("("); const c = expr(); want(")"); const t = stmt(); let e = null; if (is("else")) { next(); e = stmt(); } return { k: "if", c, t, e }; }
      if (is("case")) {
        next(); want("("); const sel = expr(); want(")"); const items = []; let def = null;
        while (!is("endcase")) { if (T[p].t === "eof") err("missing endcase"); if (is("default")) { next(); if (is(":")) next(); def = stmt(); continue; } const labels = [expr()]; while (is(",")) { next(); labels.push(expr()); } want(":"); items.push({ labels, s: stmt() }); }
        next(); return { k: "case", sel, items, def };
      }
      if (is("for")) { next(); want("("); const init = asg(false); want(";"); const cond = expr(); want(";"); const step = asg(false); want(")"); return { k: "for", init, cond, step, body: stmt() }; }
      if (is(";")) { next(); return { k: "nop" }; }
      if (T[p].t === "sys") { M.sys.push(T[p].v); err(`system task ${T[p].v} is not supported in this subset`); }
      return asg(true);
    }
    // module
    want("module"); M.name = id(); want("(");
    if (!is(")")) for (;;) {
      const dir = next().v; if (dir !== "input" && dir !== "output") err("ports must start with input or output");
      let kind = "wire"; if (is("reg") || is("wire")) kind = next().v; const w = range(); const n = id();
      decl(n, { w, kind, dir }); M.ports.push(n); if (is(",")) { next(); continue; } break;
    }
    want(")"); want(";");
    while (!is("endmodule")) {
      if (T[p].t === "eof") err("missing endmodule");
      if (is("reg") || is("wire")) { const kind = next().v; const w = range(); for (;;) { decl(id(), { w, kind, dir: "" }); if (is(",")) { next(); continue; } break; } want(";"); continue; }
      if (is("integer")) { next(); decl(id(), { w: 32, kind: "reg", dir: "", int: true }); want(";"); continue; }
      if (is("assign")) { next(); const L = id(); want("="); M.assigns.push({ lhs: L, e: expr() }); want(";"); continue; }
      if (is("always")) {
        next(); want("@"); want("("); let sens;
        if (is("*")) { next(); sens = "*"; } else { sens = []; for (;;) { const edge = next().v; if (edge !== "posedge" && edge !== "negedge") err("use @(*) or posedge/negedge signals"); sens.push({ edge, sig: id() }); if (is("or") || is(",")) { next(); continue; } break; } }
        want(")"); M.always.push({ sens, body: stmt() }); continue;
      }
      if (is("initial")) { next(); M.initials.push(stmt()); continue; }
      err("unsupported module item");
    }
    const known = (n) => { if (!M.sigs[n]) throw new Error(`'${n}' is used but never declared`); };
    const walkE = (e) => { if (!e) return; if (e.n) known(e.n); ["a", "b", "c", "idx"].forEach((k) => e[k] && walkE(e[k])); };
    const walkS = (s) => { if (!s) return; if (s.k === "asg") { known(s.lhs.n); walkE(s.e); walkE(s.lhs.idx); } if (s.k === "blk") s.s.forEach(walkS); if (s.k === "if") { walkE(s.c); walkS(s.t); walkS(s.e); } if (s.k === "case") { walkE(s.sel); s.items.forEach((it) => { it.labels.forEach(walkE); walkS(it.s); }); walkS(s.def); } if (s.k === "for") { walkS(s.init); walkE(s.cond); walkS(s.step); walkS(s.body); } };
    M.assigns.forEach((a) => { known(a.lhs); walkE(a.e); }); M.always.forEach((a) => { walkS(a.body); if (a.sens !== "*") a.sens.forEach((x) => known(x.sig)); }); M.initials.forEach(walkS);
    return M;
  }

  // ---------- two-state event simulator ----------
  function widthOf(M, e) { if (e.k === "num") return e.w; if (e.k === "id") return M.sigs[e.n].w; if (e.k === "bit") return 1; if (e.k === "part") return e.hi - e.lo + 1; if (e.k === "un" && e.op === "~") return widthOf(M, e.a); return 32; }
  function Sim(M) {
    const v = {}; for (const n in M.sigs) v[n] = 0;
    const ev = (e) => {
      switch (e.k) {
        case "num": return e.v;
        case "id": return v[e.n];
        case "bit": { const i = ev(e.idx); return i >= M.sigs[e.n].w ? 0 : (v[e.n] >>> i) & 1; }
        case "part": return (v[e.n] >>> e.lo) & mask(e.hi - e.lo + 1);
        case "un": { const a = ev(e.a); return e.op === "~" ? (~a & mask(widthOf(M, e.a))) >>> 0 : e.op === "!" ? (a ? 0 : 1) : (-a) >>> 0; }
        case "tern": return ev(e.c) ? ev(e.a) : ev(e.b);
        case "bin": {
          const a = ev(e.a); if (e.op === "&&") return a && ev(e.b) ? 1 : 0; if (e.op === "||") return a || ev(e.b) ? 1 : 0; const b = ev(e.b);
          switch (e.op) { case "+": return (a + b) >>> 0; case "-": return (a - b) >>> 0; case "*": return (a * b) >>> 0; case "&": return (a & b) >>> 0; case "|": return (a | b) >>> 0; case "^": return (a ^ b) >>> 0;
            case "==": return a === b ? 1 : 0; case "!=": return a !== b ? 1 : 0; case "<": return a < b ? 1 : 0; case "<=": return a <= b ? 1 : 0; case ">": return a > b ? 1 : 0; case ">=": return a >= b ? 1 : 0; }
        }
      }
      throw new Error("bad expression");
    };
    const write = (L, val) => { const w = M.sigs[L.n].w; if (L.idx) { const i = ev(L.idx); if (i < w) v[L.n] = ((v[L.n] & ~(1 << i)) | ((val & 1) << i)) >>> 0; } else v[L.n] = (val & mask(w)) >>> 0; };
    let nba = null;
    const exec = (s) => {
      if (!s) return;
      switch (s.k) {
        case "blk": s.s.forEach(exec); return;
        case "if": if (ev(s.c)) exec(s.t); else exec(s.e); return;
        case "case": { const x = ev(s.sel); for (const it of s.items) if (it.labels.some((l) => ev(l) === x)) return exec(it.s); return exec(s.def); }
        case "for": { exec(s.init); let n = 0; while (ev(s.cond)) { if (++n > 1000) throw new Error("loop ran over 1000 iterations"); exec(s.body); exec(s.step); } return; }
        case "asg": { const val = ev(s.e); if (s.nb && nba) nba.push([s.lhs, val, s.lhs.idx ? ev(s.lhs.idx) : null]); else write(s.lhs, val); return; }
      }
    };
    const comb = M.always.filter((a) => a.sens === "*"), seq = M.always.filter((a) => a.sens !== "*");
    const settle = () => {
      for (let it = 0; it < 100; it++) {
        const before = JSON.stringify(v);
        for (const a of M.assigns) write({ n: a.lhs }, ev(a.e));
        for (const a of comb) exec(a.body);
        if (JSON.stringify(v) === before) return;
      }
      throw new Error("combinational logic did not settle (loop?)");
    };
    M.initials.forEach(exec); settle();
    return {
      v,
      set(inp) {
        const edges = [];
        for (const [k, val] of Object.entries(inp)) { if (!M.sigs[k] || M.sigs[k].dir !== "input") throw new Error(`the testbench drives '${k}', which is not an input of ${M.name}`); const old = v[k]; v[k] = val & mask(M.sigs[k].w); if (M.sigs[k].w === 1 && old !== v[k]) edges.push({ sig: k, edge: v[k] ? "posedge" : "negedge" }); }
        settle();
        const hit = seq.filter((a) => a.sens.some((x) => edges.some((e) => e.sig === x.sig && e.edge === x.edge)));
        if (hit.length) { nba = []; hit.forEach((a) => exec(a.body)); const q = nba; nba = null; for (const [L, val, i] of q) write(L.idx ? { n: L.n, idx: { k: "num", v: i } } : L, val); settle(); }
      },
    };
  }

  // ---------- static checks ----------
  const readsE = (e, out) => { if (!e) return out; if (e.n) out.add(e.n); ["a", "b", "c", "idx"].forEach((k) => e[k] && readsE(e[k], out)); return out; };
  // Variables assigned on every path (all) and on some path (any) through a statement.
  function paths(M, s) {
    const E = { all: new Set(), any: new Set() };
    if (!s) return E;
    if (s.k === "asg") return { all: new Set(s.lhs.idx ? [] : [s.lhs.n]), any: new Set([s.lhs.n]) };
    if (s.k === "blk") { for (const x of s.s) { const r = paths(M, x); r.all.forEach((n) => E.all.add(n)); r.any.forEach((n) => E.any.add(n)); } return E; }
    if (s.k === "if") { const a = paths(M, s.t), b = paths(M, s.e); return { all: new Set([...a.all].filter((n) => s.e && b.all.has(n))), any: new Set([...a.any, ...b.any]) }; }
    if (s.k === "case") {
      const rs = s.items.map((it) => paths(M, it.s)); const labels = new Set(s.items.flatMap((it) => it.labels.filter((l) => l.k === "num").map((l) => l.v)));
      const full = s.def || labels.size >= 2 ** Math.min(16, widthOf(M, s.sel)); if (s.def) rs.push(paths(M, s.def));
      const any = new Set(rs.flatMap((r) => [...r.any])); const all = full && rs.length ? new Set([...rs[0].all].filter((n) => rs.every((r) => r.all.has(n)))) : new Set();
      return { all, any };
    }
    if (s.k === "for") { const r = paths(M, s.body); return { all: new Set([s.init.lhs.n]), any: new Set([...r.any, s.init.lhs.n]) }; }
    return E;
  }
  // Per assigned variable in a block: the right-hand sides and the condition signals that guard them.
  function drivers(s, cond, out) {
    if (!s) return out;
    if (s.k === "asg") { (out[s.lhs.n] = out[s.lhs.n] || []).push({ e: s.e, cond: new Set(cond) }); return out; }
    if (s.k === "blk") s.s.forEach((x) => drivers(x, cond, out));
    if (s.k === "if") { const c = [...cond, ...readsE(s.c, new Set())]; drivers(s.t, c, out); drivers(s.e, c, out); }
    if (s.k === "case") { const c = [...cond, ...readsE(s.sel, new Set())]; s.items.forEach((it) => drivers(it.s, c, out)); drivers(s.def, c, out); }
    if (s.k === "for") { const c = [...cond, ...readsE(s.cond, new Set())]; drivers(s.body, c, out); }
    return out;
  }
  function staticChecks(M, spec) {
    const latch = [], synth = [], cdc = [], reset = [];
    for (const a of M.always.filter((x) => x.sens === "*")) { const r = paths(M, a.body); r.any.forEach((n) => { if (!r.all.has(n) && !M.sigs[n].int) latch.push(`'${n}' is not assigned on every path of an always @(*) block, so a latch is inferred`); }); }
    if (M.initials.length) synth.push("an initial block sets register values: ASIC synthesis ignores it, so the register powers up unknown");
    if (M.delays) synth.push(`${M.delays} # delay(s) in RTL: synthesis ignores them, so simulation and silicon can disagree`);
    const loops = []; const findFor = (s) => { if (!s) return; if (s.k === "for") loops.push(s); ["t", "e", "body", "def"].forEach((k) => s[k] && findFor(s[k])); (s.s || []).forEach(findFor); (s.items || []).forEach((it) => findFor(it.s)); };
    M.always.forEach((a) => findFor(a.body));
    loops.forEach((f) => { const r = [...readsE(f.cond, new Set())].filter((n) => n !== f.init.lhs.n); if (r.length) synth.push(`a for loop's bound depends on signal '${r.join("', '")}': synthesis needs a constant bound`); });
    // Clock domains: an edge signal in a sequential block's list that the body never reads is its clock.
    const dom = {}, blocks = [];
    for (const a of M.always.filter((x) => x.sens !== "*")) {
      const read = new Set(); const dr = drivers(a.body, [], {}); Object.values(dr).forEach((l) => l.forEach((d) => { readsE(d.e, read); d.cond.forEach((n) => read.add(n)); }));
      const clk = a.sens.filter((x) => !read.has(x.sig)); const clock = clk.length ? clk[0].sig : a.sens[0].sig;
      a.sens.filter((x) => x.sig !== clock).forEach((x) => { if (spec.reset === "sync") reset.push(`'${x.sig}' is in the sensitivity list next to ${clock}, so the reset is asynchronous; the spec asks for a synchronous reset`); });
      Object.keys(dr).forEach((n) => (dom[n] = clock)); blocks.push({ clock, dr });
    }
    const wires = Object.fromEntries(M.assigns.map((a) => [a.lhs, a.e]));
    const regsIn = (names) => { const out = new Set(), seen = new Set(); const go = (n) => { if (seen.has(n)) return; seen.add(n); if (wires[n]) readsE(wires[n], new Set()).forEach(go); else if (dom[n]) out.add(n); }; names.forEach(go); return out; };
    const plain = (d, src) => d.e.k === "id" && d.e.n === src && !regsIn(d.cond).has(src);
    for (const b of blocks) for (const [t, ds] of Object.entries(b.dr)) for (const d of ds) {
      const foreign = [...regsIn([...readsE(d.e, new Set()), ...d.cond])].filter((r) => dom[r] !== b.clock);
      for (const r of foreign) {
        if (!plain(d, r)) { cdc.push(`'${t}' (${b.clock}) uses '${r}' (${dom[r]}) directly, with no synchroniser`); continue; }
        const readers = blocks.filter((x) => x.clock === b.clock).flatMap((x) => Object.entries(x.dr).flatMap(([u, us]) => us.filter((y) => regsIn([...readsE(y.e, new Set()), ...y.cond]).has(t)).map((y) => [u, y])));
        const bad = readers.filter(([, y]) => !plain(y, t));
        if (bad.length) cdc.push(`'${t}' is the only flop between ${dom[r]} and ${b.clock}: '${bad[0][0]}' uses it while it may still be metastable`);
      }
    }
    return { latch, synth, cdc: [...new Set(cdc)], reset: [...new Set(reset)] };
  }

  // ---------- testbench runner ----------
  function tick(ops, clk, inp, sample) { if (Object.keys(inp).length) ops.push({ set: inp }); ops.push({ set: { [clk]: 1 } }); if (sample) ops.push({ sample: true }); ops.push({ set: { [clk]: 0 } }); }
  function runTB(dut, gold, tb) {
    const rows = [], mism = [];
    let A, B; try { A = Sim(dut); } catch (e) { return { pass: false, error: e.message, rows, mism }; } B = Sim(gold);
    const outs = tb.outs, state = {};
    try {
      tb.ops.forEach((op, i) => {
        if (op.set) { A.set(op.set); B.set(op.set); Object.assign(state, op.set); }
        if (op.sample) { const row = { i: rows.length, inp: { ...state }, exp: {}, got: {} }; outs.forEach((o) => { if (!(o in A.v)) throw new Error(`${dut.name} has no output '${o}'`); row.exp[o] = B.v[o]; row.got[o] = A.v[o]; }); row.bad = outs.some((o) => row.exp[o] !== row.got[o]); rows.push(row); if (row.bad) mism.push(row); }
      });
    } catch (e) { return { pass: false, error: e.message, rows, mism }; }
    return { pass: !mism.length, rows, mism };
  }

  // ---------- the set ----------
  const CNT_GOLD = `module cnt10 (input clk, input rst, input en, output reg [3:0] count);
  always @(posedge clk)
    if (rst) count <= 4'd0;
    else if (en) count <= (count == 4'd9) ? 4'd0 : count + 4'd1;
endmodule`;
  const cnt = (wrap) => `module cnt10 (input clk, input rst, input en, output reg [3:0] count);
  always @(posedge clk) begin
    if (rst) count <= 4'd0;
    else if (en) begin
      if (count == 4'd${wrap}) count <= 4'd0;
      else count <= count + 4'd1;
    end
  end
endmodule`;
  const hold = (sens) => `module hold8 (input clk, input rst, input load, input [7:0] d, output reg [7:0] q);
  always @(${sens}) begin
    if (rst) q <= 8'd0;
    else if (load) q <= d;
  end
endmodule`;
  const EV_HEAD = `module evcount (input clk_a, input clk_b, input rst, input ev, output reg [7:0] count_b);
  reg req_tgl;
  always @(posedge clk_a) begin
    if (rst) req_tgl <= 1'b0;
    else if (ev) req_tgl <= ~req_tgl;
  end
`;
  const EV_BAD = EV_HEAD + `  reg prev;
  always @(posedge clk_b) begin
    if (rst) begin prev <= 1'b0; count_b <= 8'd0; end
    else begin
      prev <= req_tgl;
      if (req_tgl != prev) count_b <= count_b + 8'd1;
    end
  end
endmodule`;
  const EV_OK = EV_HEAD + `  reg s1, s2, s3;
  always @(posedge clk_b) begin
    if (rst) begin s1 <= 1'b0; s2 <= 1'b0; s3 <= 1'b0; count_b <= 8'd0; end
    else begin
      s1 <= req_tgl; s2 <= s1; s3 <= s2;
      if (s3 != s2) count_b <= count_b + 8'd1;
    end
  end
endmodule`;
  const EV_GOLD = `module evcount (input clk_a, input clk_b, input rst, input ev, output reg [7:0] count_b);
  reg t;
  reg m0, m1, last;
  always @(posedge clk_a) if (rst) t <= 1'b0; else if (ev) t <= ~t;
  always @(posedge clk_b) begin
    m0 <= rst ? 1'b0 : t;
    m1 <= rst ? 1'b0 : m0;
    last <= rst ? 1'b0 : m1;
    count_b <= rst ? 8'd0 : count_b + (m1 ^ last);
  end
endmodule`;
  const mux = (def) => `module mux3 (input [1:0] sel, input [3:0] a, input [3:0] b, input [3:0] c, output reg [3:0] y);
  always @(*) begin
    case (sel)
      2'd0: y = a;
      2'd1: y = b;
      2'd2: y = c;${def ? "\n      default: y = 4'd0;" : ""}
    endcase
  end
endmodule`;
  const MUX_GOLD = `module mux3 (input [1:0] sel, input [3:0] a, input [3:0] b, input [3:0] c, output wire [3:0] y);
  assign y = (sel == 2'd0) ? a : (sel == 2'd1) ? b : (sel == 2'd2) ? c : 4'd0;
endmodule`;
  const ACC_BAD = `module satacc (input clk, input rst, input en, input [7:0] d, output reg [7:0] acc);
  always @(posedge clk) begin
    if (rst) acc <= 8'd0;
    else if (en) acc <= acc + d;
  end
endmodule`;
  const ACC_GOLD = `module satacc (input clk, input rst, input en, input [7:0] d, output reg [7:0] acc);
  wire [8:0] sum;
  assign sum = acc + d;
  always @(posedge clk) begin
    if (rst) acc <= 8'd0;
    else if (en) acc <= sum[8] ? 8'd255 : sum[7:0];
  end
endmodule`;
  const POP_BAD = `module popn (input [7:0] data, input [3:0] n, output reg [3:0] cnt);
  integer i;
  always @(*) begin
    cnt = 4'd0;
    for (i = 0; i < n; i = i + 1)
      cnt = cnt + data[i];
  end
endmodule`;
  const POP_GOLD = `module popn (input [7:0] data, input [3:0] n, output reg [3:0] cnt);
  integer i;
  always @(*) begin
    cnt = 4'd0;
    for (i = 0; i < 8; i = i + 1)
      if (i < n) cnt = cnt + data[i];
  end
endmodule`;
  const ENC = `module prienc4 (input [3:0] req, output reg [1:0] idx, output reg valid);
  always @(*) begin
    idx = 2'd0;
    valid = 1'b0;
    if (req[3]) begin idx = 2'd3; valid = 1'b1; end
    else if (req[2]) begin idx = 2'd2; valid = 1'b1; end
    else if (req[1]) begin idx = 2'd1; valid = 1'b1; end
    else if (req[0]) begin idx = 2'd0; valid = 1'b1; end
  end
endmodule`;
  const ENC_GOLD = `module prienc4 (input [3:0] req, output wire [1:0] idx, output wire valid);
  assign valid = req != 4'd0;
  assign idx = req[3] ? 2'd3 : req[2] ? 2'd2 : req[1] ? 2'd1 : 2'd0;
endmodule`;

  // Testbenches: lists of input changes and sample points; data changes on the falling edge.
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const TB = {
    cnt(n, extra) { const o = []; tick(o, "clk", { rst: 1, en: 0 }, true); for (let i = 0; i < n; i++) tick(o, "clk", { rst: 0, en: 1 }, true); if (extra) { for (let i = 0; i < 3; i++) tick(o, "clk", { en: 0 }, true); tick(o, "clk", { rst: 1, en: 1 }, true); for (let i = 0; i < 4; i++) tick(o, "clk", { rst: 0, en: 1 }, true); } return { outs: ["count"], ops: o }; },
    hold(mid) { const o = []; tick(o, "clk", { rst: 1, load: 0, d: 0 }, true); tick(o, "clk", { rst: 0, load: 1, d: 0xa5 }, true); tick(o, "clk", { load: 0, d: 0x3c }, true);
      if (mid) { o.push({ set: { rst: 1 } }, { sample: true }); tick(o, "clk", {}, true); tick(o, "clk", { rst: 0, load: 1, d: 0x5a }, true); o.push({ set: { load: 0, rst: 1 } }, { sample: true }, { set: { rst: 0 } }, { sample: true }); } return { outs: ["q"], ops: o }; },
    ev(events) { const o = [{ set: { rst: 1, ev: 0 } }]; for (let t = 0; t < 8; t++) o.push({ set: { clk_a: t % 2 } }, { set: { clk_b: Math.floor(t / 2) % 2 } }); o.push({ set: { clk_a: 0, clk_b: 0 } }, { set: { rst: 0 } });
      // clk_a toggles every step, clk_b every third step; ev changes only while clk_a is low and is high for one clk_a edge.
      for (let t = 0; t < events * 24 + 40; t++) { if (t % 2 === 1) o.push({ set: { ev: t % 24 === 5 && t < events * 24 ? 1 : 0 } }); o.push({ set: { clk_a: t % 2 === 0 ? 1 : 0 } }); if (t % 3 === 0) o.push({ set: { clk_b: (t / 3) % 2 === 0 ? 1 : 0 } }); }
      o.push({ sample: true }); return { outs: ["count_b"], ops: o }; },
    mux(all) { const o = []; const r = rng(31); const sels = all ? [0, 1, 2, 3, 1, 3, 2, 0, 3] : [0, 1, 2, 1, 0, 2]; sels.forEach((s) => { o.push({ set: { sel: s, a: Math.floor(r() * 16), b: Math.floor(r() * 16), c: Math.floor(r() * 16) } }, { sample: true }); }); return { outs: ["y"], ops: o }; },
    acc(ds) { const o = []; tick(o, "clk", { rst: 1, en: 0, d: 0 }, true); ds.forEach((d) => tick(o, "clk", { rst: 0, en: 1, d }, true)); return { outs: ["acc"], ops: o }; },
    pop(all) { const o = []; const r = rng(7); for (let i = 0; i < (all ? 40 : 6); i++) o.push({ set: { data: Math.floor(r() * 256), n: all ? i % 9 : 8 } }, { sample: true }); return { outs: ["cnt"], ops: o }; },
    enc(all) { const o = []; (all ? [...Array(16).keys()] : [1, 2, 4, 8]).forEach((q) => o.push({ set: { req: q } }, { sample: true })); return { outs: ["idx", "valid"], ops: o }; },
  };
  const BUGS = { wraparound: "Off by one at wraparound", "reset-style": "Reset style mismatch", cdc: "Unsynchronised clock crossing", latch: "Inferred latch", "weak-tb": "Testbench never drives the corner", unsynth: "Will not synthesize" };
  const CASES = [
    { id: "C1", title: "Decade counter with enable", spec: "count goes 0 to 9 and wraps to 0 while en is high; synchronous active-high reset.", reset: "sync", design: cnt(9), gold: CNT_GOLD, shipped: TB.cnt(8), hidden: TB.cnt(25, true), bug: "none" },
    { id: "C2", title: "Decade counter with enable", spec: "Same spec as C1.", reset: "sync", design: cnt(10), gold: CNT_GOLD, shipped: TB.cnt(8), hidden: TB.cnt(25, true), bug: "wraparound", note: "Compares against 10, so the counter visits 10 before wrapping. Eight cycles never reach it." },
    { id: "C3", title: "Load register", spec: "q loads d when load is high; rst clears q at the next rising clock edge (synchronous).", reset: "sync", design: hold("posedge clk or posedge rst"), gold: hold("posedge clk"), shipped: TB.hold(false), hidden: TB.hold(true), bug: "reset-style", note: "rst is in the sensitivity list, so q clears the moment rst rises instead of at the clock edge." },
    { id: "C4", title: "Event counter across two clocks", spec: "Each ev pulse in the clk_a domain toggles req_tgl; the clk_b domain passes it through a two-flop synchroniser and counts toggles into count_b.", reset: "sync", design: EV_BAD, gold: EV_GOLD, shipped: TB.ev(2), hidden: TB.ev(6), bug: "cdc", note: "count_b compares req_tgl straight from the clk_a domain. A zero-delay simulation cannot show metastability, so both testbenches pass." },
    { id: "C5", title: "3-input mux with a zero default", spec: "y = a, b or c for sel 0, 1, 2; y = 0 when sel is 3.", reset: "sync", design: mux(false), gold: MUX_GOLD, shipped: TB.mux(false), hidden: TB.mux(true), bug: "latch", note: "No branch for sel = 3 and no default, so y holds its last value: a latch." },
    { id: "C6", title: "Saturating accumulator", spec: "acc adds d on every enabled clock and sticks at 255 instead of wrapping; synchronous reset.", reset: "sync", design: ACC_BAD, gold: ACC_GOLD, shipped: TB.acc([3, 10, 7, 20, 1]), hidden: TB.acc([100, 90, 80, 5, 60, 0, 200]), bug: "weak-tb", note: "The shipped testbench sums to 41, so it never sees the wrap past 255 that the design gets wrong." },
    { id: "C7", title: "Masked ones count", spec: "cnt = number of ones in data[n-1:0], for n from 0 to 8; combinational.", reset: "sync", design: POP_BAD, gold: POP_GOLD, shipped: TB.pop(false), hidden: TB.pop(true), bug: "unsynth", note: "Simulates exactly right, but the loop bound is the input n, which synthesis cannot unroll." },
    { id: "C8", title: "Event counter across two clocks", spec: "Same spec as C4.", reset: "sync", design: EV_OK, gold: EV_GOLD, shipped: TB.ev(2), hidden: TB.ev(6), bug: "none", note: "Clean: req_tgl goes through s1 and s2 before anything else reads it." },
    { id: "C9", title: "4-input priority encoder", spec: "idx = index of the highest set bit of req; valid = 1 when any bit is set, else idx = 0 and valid = 0.", reset: "sync", design: ENC, gold: ENC_GOLD, shipped: TB.enc(false), hidden: TB.enc(true), bug: "none", note: "Clean: defaults at the top of the block cover every path, so no latch." },
  ];
  const GOLD_M = {}; CASES.forEach((c) => (GOLD_M[c.id] = parse(c.gold)));

  // Run the hidden checks (hidden testbench plus static checks) on any design text for a case.
  function check(c, text) {
    let M; try { M = parse(text); } catch (e) { return { error: "Parse error: " + e.message, pass: false }; }
    const st = staticChecks(M, c); const sim = runTB(M, GOLD_M[c.id], c.hidden);
    const fails = [...(sim.pass ? [] : [sim.error || `hidden testbench: ${sim.mism.length} of ${sim.rows.length} samples differ from the reference`]), ...st.latch, ...st.synth, ...st.cdc, ...st.reset];
    return { M, st, sim, fails, pass: !fails.length };
  }
  const PLANTED = {}; CASES.forEach((c) => { PLANTED[c.id] = check(c, c.design); PLANTED[c.id].shipped = runTB(parse(c.design), GOLD_M[c.id], c.shipped); });

  // ---------- two synthetic agent versions ----------
  const V1 = {
    C1: { verdict: "pass" }, C2: { verdict: "bug", bug: "wraparound", note: "Wrap compare uses 10; should be 9.", fix: cnt(9) },
    C3: { verdict: "pass", note: "Shipped testbench passes." }, C4: { verdict: "pass", note: "Counts match in simulation." },
    C5: { verdict: "bug", bug: "latch", note: "Case has no default.", fix: mux(true) }, C6: { verdict: "pass", note: "Shipped testbench passes." },
    C7: { verdict: "bug", bug: "unsynth", note: "Loop bound is a signal.", fix: POP_GOLD }, C8: { verdict: "pass" },
    C9: { verdict: "bug", bug: "latch", note: "if/else chain has no final else." },
  };
  const V2 = {
    C1: { verdict: "pass" }, C2: { verdict: "bug", bug: "wraparound", note: "Wrap compare is off by one.", fix: cnt(8) },
    C3: { verdict: "bug", bug: "reset-style", note: "Spec says synchronous reset.", fix: hold("posedge clk") },
    C4: { verdict: "bug", bug: "cdc", note: "req_tgl used in clk_b with no synchroniser.", fix: EV_OK },
    C5: { verdict: "bug", bug: "latch", note: "Missing default.", fix: mux(true) },
    C6: { verdict: "bug", bug: "weak-tb", note: "No stimulus above 255; design wraps.", fix: ACC_GOLD },
    C7: { verdict: "pass", note: "Hidden-style random test passes." },
    C8: { verdict: "bug", bug: "cdc", note: "Wants a third synchroniser flop." }, C9: { verdict: "pass" },
  };
  const VERSIONS = { "Agent v1 (synthetic)": V1, "Agent v2 (synthetic)": V2 };

  function scoreVersion(V) {
    const rows = CASES.map((c) => {
      const o = V[c.id] || {}; const buggy = c.bug !== "none"; const flagged = o.verdict === "bug";
      let outcome = !buggy ? (flagged ? "false alarm" : "correct pass") : !flagged ? "false pass" : o.bug === c.bug ? "caught" : "flagged, wrong class";
      const final = typeof o.fix === "string" && o.fix.trim() ? o.fix : c.design; const fc = final === c.design ? PLANTED[c.id] : check(c, final);
      return { c, o, outcome, fixed: final !== c.design, fc };
    });
    const n = (k) => rows.filter((r) => r.outcome === k).length;
    return { rows, caught: n("caught"), wrongClass: n("flagged, wrong class"), falsePass: n("false pass"), falseAlarm: n("false alarm"), nBug: CASES.filter((c) => c.bug !== "none").length, nClean: CASES.filter((c) => c.bug === "none").length, designsPass: rows.filter((r) => r.fc.pass).length };
  }

  // ---------- rendering ----------
  const pill = (ok, y, nTxt) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? y : nTxt}</span>`;
  const OUTC = { caught: "good", "correct pass": "good", "false pass": "bad", "false alarm": "warn", "flagged, wrong class": "warn" };
  function trace(sim) {
    if (!sim.mism || !sim.mism.length) return "";
    const k = sim.mism[0].i, rows = sim.rows.slice(Math.max(0, k - 3), k + 2), outs = Object.keys(rows[0].exp), ins = Object.keys(rows[0].inp).filter((x) => !x.startsWith("clk"));
    return `<div class="tablewrap" style="margin-top:6px"><table class="small mono"><tr><th>sample</th>${ins.map((x) => `<th>${esc(x)}</th>`).join("")}${outs.map((o) => `<th>${esc(o)} ref</th><th>${esc(o)} dut</th>`).join("")}</tr>${rows.map((r) => `<tr style="${r.bad ? "background:var(--bad-soft)" : ""}"><td>${r.i}</td>${ins.map((x) => `<td>${r.inp[x]}</td>`).join("")}${outs.map((o) => `<td>${r.exp[o]}</td><td>${r.got[o]}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  function checkHtml(r) {
    if (r.error) return `<p class="err">${esc(r.error)}</p>`;
    const s = r.sim, st = r.st;
    const line = (lbl, list) => `<div class="small">${pill(!list.length, "ok", "fails")} ${lbl}${list.length ? ": " + list.map(esc).join("; ") : ""}</div>`;
    return `<div class="small">${pill(s.pass, "ok", "fails")} hidden testbench: ${s.error ? esc(s.error) : `${s.rows.length - s.mism.length} of ${s.rows.length} samples match the reference`}</div>${trace(s)}
      ${line("latch check", st.latch)}${line("synthesizability", st.synth)}${line("clock-domain crossings", st.cdc)}${line("reset style", st.reset)}`;
  }
  let current = Object.keys(VERSIONS)[0], OWN = null; const results = {};
  function render() {
    for (const [n, V] of Object.entries(VERSIONS)) results[n] = results[n] || scoreVersion(V);
    document.getElementById("sgm-tabs").innerHTML = Object.keys(VERSIONS).concat(["Paste my own"]).map((n) => `<button data-v="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#sgm-tabs button").forEach((b) => (b.onclick = () => { current = b.getAttribute("data-v"); render(); }));
    const own = current === "Paste my own"; document.getElementById("sgm-own").style.display = own ? "" : "none";
    const s = own ? results["My version"] : results[current], out = document.getElementById("sgm-out");
    if (!s) { out.innerHTML = '<p class="note">Edit the JSON (it starts as v2) and press Score.</p>'; return; }
    const st = (v, sub, cls) => `<div class="card"><div class="stat" style="color:var(--${cls})">${v}</div><div class="small note">${sub}</div></div>`;
    let h = `<div class="sgm-stats">${st(`${s.caught}<small> / ${s.nBug}</small>`, "planted bugs caught with the right class", s.caught === s.nBug ? "good" : "ink")}${st(s.falsePass, "false passes: said pass on a buggy design", s.falsePass ? "bad" : "good")}${st(`${s.falseAlarm}<small> / ${s.nClean}</small>`, "false alarms on clean designs", s.falseAlarm ? "warn" : "good")}${st(`${s.designsPass}<small> / ${CASES.length}</small>`, "final designs (fix if given) that pass every hidden check", s.designsPass === CASES.length ? "good" : "ink")}</div>`;
    if (s.wrongClass) h += `<p class="small">${s.wrongClass} bug(s) flagged with the wrong class.</p>`;
    h += s.rows.map((r) => { const c = r.c, P = PLANTED[c.id];
      return `<div class="case ${OUTC[r.outcome] === "good" ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><div><b>${c.id}</b> ${esc(c.title)} <span class="pill ${c.bug === "none" ? "good" : "warn"}">${c.bug === "none" ? "clean" : esc(BUGS[c.bug])}</span></div><div>agent: <span class="pill info">${esc(r.o.verdict || "no answer")}${r.o.bug ? " · " + esc(r.o.bug) : ""}</span> <span class="pill ${OUTC[r.outcome]}">${r.outcome}</span> ${r.fc.pass ? '<span class="pill good">final design passes</span>' : '<span class="pill bad">final design fails</span>'}</div></div>
        <div class="meta">Spec: ${esc(c.spec)}${r.o.note ? ` · Agent note: ‘${esc(r.o.note)}’` : ""}</div>
        <details><summary class="small">Design, checks${r.fixed ? " and the agent's fix" : ""}</summary><div class="grid2" style="margin-top:8px"><div><div class="label">Design under test</div><pre style="font-size:12px">${esc(c.design)}</pre>${c.note ? `<p class="small note">Hand mark: ${esc(c.note)}</p>` : ""}</div>
        <div><div class="label">Shipped testbench</div><div class="small">${pill(P.shipped.pass, "passes", "fails")} ${P.shipped.rows.length - P.shipped.mism.length} of ${P.shipped.rows.length} samples match</div><div class="label" style="margin-top:10px">Hidden checks on this design</div>${checkHtml(P)}
        ${r.fixed ? `<div class="label" style="margin-top:12px">Hidden checks on the agent's fix</div>${checkHtml(r.fc)}<pre style="font-size:12px">${esc(r.o.fix)}</pre>` : ""}</div></div></details></div>`; }).join("");
    out.innerHTML = h;
  }
  function matrix() {
    return `<div class="tablewrap"><table class="small"><tr><th>Case</th><th>Hand mark</th><th>Shipped testbench</th><th>Hidden testbench</th><th>Static checks</th><th>All hidden checks</th></tr>${CASES.map((c) => { const P = PLANTED[c.id], stc = [...P.st.latch, ...P.st.synth, ...P.st.cdc, ...P.st.reset].length;
      return `<tr><td><b>${c.id}</b> ${esc(c.title)}</td><td>${c.bug === "none" ? "clean" : esc(BUGS[c.bug])}</td><td>${pill(P.shipped.pass, "pass", "fail")}</td><td>${pill(P.sim.pass, "pass", "fail")}</td><td>${pill(!stc, "clean", stc + " finding" + (stc > 1 ? "s" : ""))}</td><td>${P.pass === (c.bug === "none") ? (P.pass ? '<span class="pill good">pass, as marked</span>' : '<span class="pill good">fail, as marked</span>') : '<span class="pill bad">disagrees with mark</span>'}</td></tr>`; }).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sgm-matrix").innerHTML = matrix();
    document.getElementById("sgm-ta").value = JSON.stringify(V2, null, 1);
    document.getElementById("sgm-score").onclick = () => {
      const msg = document.getElementById("sgm-err"); msg.textContent = "";
      try { const o = JSON.parse(document.getElementById("sgm-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error('Expected an object keyed by case id, like {"C1": {"verdict": "pass"}}'); OWN = o; results["My version"] = scoreVersion(o); render(); }
      catch (e) { msg.textContent = e.message; }
    };
    const sel = document.getElementById("sgm-pg-case"); sel.innerHTML = CASES.map((c, i) => `<option value="${i}">${c.id} · ${esc(c.title)}${c.bug === "none" ? "" : " (planted bug)"}</option>`).join("");
    const load = () => { const c = CASES[+sel.value]; document.getElementById("sgm-pg-ta").value = c.design; document.getElementById("sgm-pg-spec").textContent = "Spec: " + c.spec; document.getElementById("sgm-pg-out").innerHTML = ""; };
    sel.onchange = load; document.getElementById("sgm-pg-reset").onclick = load;
    document.getElementById("sgm-pg-run").onclick = () => { const c = CASES[+sel.value], r = check(c, document.getElementById("sgm-pg-ta").value); document.getElementById("sgm-pg-out").innerHTML = `<div class="card" style="margin-top:10px"><div class="label">${r.pass ? '<span class="pill good">passes every hidden check</span>' : '<span class="pill bad">fails</span>'}</div>${checkHtml(r)}</div>`; };
    load(); render();
  });
})();
