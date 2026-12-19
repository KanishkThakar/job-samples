/* Adjoint sensitivity accuracy test set (demo). Ten invented pricing cases, written as short C++ or Python snippets and
   mirrored here, with traps planted on purpose: a digital payoff, a barrier, a branch on market data, early exercise,
   a max at a tie, a calibration inside the valuation, a long Monte Carlo run in 32-bit, and plain smooth controls.
   A small reverse-mode tape written for this page records each calculation, replays it as a saved kernel with new
   inputs, and returns adjoint sensitivities. Two invented integration builds use that tape in different ways; every
   output is scored against references from bumped high-precision runs, against a hand-written note on when a saved
   kernel may be reused, and 64-bit against 32-bit. Nothing here is output of AADC or any other library; trades,
   curves and figures are invented, and conventions (no day counts, single-curve swap) are simplified placeholders.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const f32 = Math.fround;

  // ---------------------------------------------------------------- normal distribution to near machine precision
  const SQ2 = Math.SQRT2, SQPI = Math.sqrt(Math.PI);
  function erfc(x) {
    if (x < 0) return 2 - erfc(-x);
    if (x < 2.5) { let s = 0, t = x, n = 0; while (Math.abs(t) > 1e-17 * Math.abs(s) || n < 3) { s += t / (2 * n + 1); n++; t *= (-x * x) / n; if (n > 200) break; } return 1 - (2 / SQPI) * s; }
    let f = x, C = x, D = 0, i = 1;                                     // continued fraction (modified Lentz)
    for (; i < 300; i++) { const a = i / 2; D = x + a * D; D = 1 / D; C = x + a / C; const d = C * D; f *= d; if (Math.abs(d - 1) < 1e-16) break; }
    return Math.exp(-x * x) / (f * SQPI);
  }
  const ncdf = (x) => 0.5 * erfc(-x / SQ2);
  const npdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  function invn(p) {                                                    // Acklam's rational start, then two Newton steps
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    let x; const q0 = Math.min(p, 1 - p);
    if (q0 < 0.02425) { const q = Math.sqrt(-2 * Math.log(q0)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); if (p > 0.5) x = -x; }
    else { const q = p - 0.5, r = q * q; x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    for (let i = 0; i < 2; i++) x -= (ncdf(x) - p) / npdf(x);
    return x;
  }

  // ---------------------------------------------------------------- the tape: record, replay as a saved kernel, adjoint sweep
  const OP = { IN: 0, K: 1, ADD: 2, SUB: 3, MUL: 4, DIV: 5, NEG: 6, EXP: 7, LOG: 8, SQRT: 9, NCDF: 10, CMP: 11, SEL: 12, SIGM: 13, CHECK: 14 };
  // Plain doubles: the same pricing code runs unrecorded for references and bumps.
  const PLAIN = { input: (n, v) => v, k: (x) => x, add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, neg: (a) => -a, exp: Math.exp, log: Math.log, sqrt: Math.sqrt, ncdf,
    gt: (a, b) => a > b, iif: (a, b, x, y) => (a > b ? x : y), val: (a) => a, id: (a) => a, check: () => {}, plain: true };
  function recorder(opt) {
    opt = opt || {};
    const op = [], A = [], B = [], C = [], K = [], V = [], LINE = [], inputs = [], names = [];
    const push = (o, a, b, c, k, v, line) => { op.push(o); A.push(a); B.push(b); C.push(c); K.push(k); V.push(v); LINE.push(line || 0); return op.length - 1; };
    const M = {
      input(n, v) { const i = push(OP.IN, -1, -1, -1, 0, v); inputs.push(i); names.push(n); return i; },
      k: (x) => push(OP.K, -1, -1, -1, x, x),
      add: (a, b) => push(OP.ADD, a, b, -1, 0, V[a] + V[b]), sub: (a, b) => push(OP.SUB, a, b, -1, 0, V[a] - V[b]),
      mul: (a, b) => push(OP.MUL, a, b, -1, 0, V[a] * V[b]), div: (a, b) => push(OP.DIV, a, b, -1, 0, V[a] / V[b]),
      neg: (a) => push(OP.NEG, a, -1, -1, 0, -V[a]), exp: (a) => push(OP.EXP, a, -1, -1, 0, Math.exp(V[a])), log: (a) => push(OP.LOG, a, -1, -1, 0, Math.log(V[a])),
      sqrt: (a) => push(OP.SQRT, a, -1, -1, 0, Math.sqrt(V[a])), ncdf: (a) => push(OP.NCDF, a, -1, -1, 0, ncdf(V[a])),
      // A native if on recorded values: the tape keeps only the path taken. A CHECK node remembers the decision and its source line.
      gt(a, b, line) { const d = V[a] > V[b]; push(OP.CHECK, a, b, -1, d ? 1 : 0, d ? 1 : 0, line); return d; },
      check(a, b, line) { const d = V[a] > V[b]; push(OP.CHECK, a, b, -1, d ? 1 : 0, d ? 1 : 0, line); },
      // A recorded if-then-else: re-evaluated on every replay; the derivative flows only into the branch taken.
      iif(a, b, x, y) {
        if (opt.smooth) { const d = M.div(M.sub(a, b), M.k(opt.smooth)), s = push(OP.SIGM, d, -1, -1, 0, 1 / (1 + Math.exp(-V[d]))); return M.add(y, M.mul(s, M.sub(x, y))); }
        const c = push(OP.CMP, a, b, -1, 0, V[a] > V[b] ? 1 : 0); return push(OP.SEL, c, x, y, 0, V[c] ? V[x] : V[y]);
      },
      val: (a) => V[a], id: (a) => a, plain: false,
    };
    M.finish = (out) => {
      const n = op.length;
      return { n, out, op: Uint8Array.from(op), a: Int32Array.from(A), b: Int32Array.from(B), c: Int32Array.from(C), k: Float64Array.from(K), v: Float64Array.from(V), line: Int32Array.from(LINE),
        inputs: Int32Array.from(inputs), names: names.slice(), adj: new Float64Array(n), checks: op.reduce((s, o) => s + (o === OP.CHECK ? 1 : 0), 0) };
    };
    return M;
  }
  // Replay a saved kernel with new input values. In 32-bit mode every result is rounded to single precision.
  function forward(t, vals, single) {
    const { op, a, b, c, k, v, n } = t; let flips = 0, flipLines = null;
    for (let j = 0; j < t.inputs.length; j++) v[t.inputs[j]] = single ? f32(vals[j]) : vals[j];
    for (let i = 0; i < n; i++) {
      let x;
      switch (op[i]) {
        case 0: continue;
        case 1: x = k[i]; break;
        case 2: x = v[a[i]] + v[b[i]]; break;
        case 3: x = v[a[i]] - v[b[i]]; break;
        case 4: x = v[a[i]] * v[b[i]]; break;
        case 5: x = v[a[i]] / v[b[i]]; break;
        case 6: x = -v[a[i]]; break;
        case 7: x = Math.exp(v[a[i]]); break;
        case 8: x = Math.log(v[a[i]]); break;
        case 9: x = Math.sqrt(v[a[i]]); break;
        case 10: x = ncdf(v[a[i]]); break;
        case 11: x = v[a[i]] > v[b[i]] ? 1 : 0; break;
        case 12: x = v[a[i]] ? v[b[i]] : v[c[i]]; break;
        case 13: x = 1 / (1 + Math.exp(-v[a[i]])); break;
        case 14: x = v[a[i]] > v[b[i]] ? 1 : 0; if (x !== k[i]) { flips++; flipLines = flipLines || {}; flipLines[t.line[i]] = (flipLines[t.line[i]] || 0) + 1; } break;
      }
      v[i] = single ? f32(x) : x;
    }
    t.flips = flips; t.flipLines = flipLines || {};
    return v[t.out];
  }
  function reverse(t, single) {                         // adjoints land in t.adj; read them at t.inputs
    const { op, a, b, c, v, n, adj } = t; adj.fill(0); adj[t.out] = 1;
    for (let i = n - 1; i >= 0; i--) {
      const g = adj[i]; if (g === 0) continue;
      let ja = -1, ga = 0, jb = -1, gb = 0;
      switch (op[i]) {
        case 2: ja = a[i]; ga = g; jb = b[i]; gb = g; break;
        case 3: ja = a[i]; ga = g; jb = b[i]; gb = -g; break;
        case 4: ja = a[i]; ga = g * v[b[i]]; jb = b[i]; gb = g * v[a[i]]; break;
        case 5: ja = a[i]; ga = g / v[b[i]]; jb = b[i]; gb = (-g * v[i]) / v[b[i]]; break;
        case 6: ja = a[i]; ga = -g; break;
        case 7: ja = a[i]; ga = g * v[i]; break;
        case 8: ja = a[i]; ga = g / v[a[i]]; break;
        case 9: ja = a[i]; ga = (0.5 * g) / v[i]; break;
        case 10: ja = a[i]; ga = g * npdf(v[a[i]]); break;
        case 12: ja = v[a[i]] ? b[i] : c[i]; ga = g; break;
        case 13: ja = a[i]; ga = g * v[i] * (1 - v[i]); break;
        default: continue;
      }
      if (single) { adj[ja] = f32(adj[ja] + f32(ga)); if (jb >= 0) adj[jb] = f32(adj[jb] + f32(gb)); }
      else { adj[ja] += ga; if (jb >= 0) adj[jb] += gb; }
    }
  }

  // Compile a small path kernel into one straight-line JavaScript function (forward then adjoint sweep), so a Monte Carlo
  // run replays it millions of times without interpreting the tape. Checked against the interpreter in the test harness.
  function compile(t, single) {
    const W = single ? (e) => `F(${e})` : (e) => e, L = [], R = [], pos = new Map(Array.from(t.inputs, (j, i) => [j, i]));
    for (let i = 0; i < t.n; i++) {
      const a = t.a[i], b = t.b[i], c = t.c[i];
      switch (t.op[i]) {
        case 0: L.push(`const v${i}=${W(`x[${pos.get(i)}]`)};`); break;
        case 1: L.push(`const v${i}=${single ? f32(t.k[i]) : t.k[i]};`); break;
        case 2: L.push(`const v${i}=${W(`v${a}+v${b}`)};`); R.push(`g${a}=${W(`g${a}+g${i}`)};g${b}=${W(`g${b}+g${i}`)};`); break;
        case 3: L.push(`const v${i}=${W(`v${a}-v${b}`)};`); R.push(`g${a}=${W(`g${a}+g${i}`)};g${b}=${W(`g${b}-g${i}`)};`); break;
        case 4: L.push(`const v${i}=${W(`v${a}*v${b}`)};`); R.push(`g${a}=${W(`g${a}+${W(`g${i}*v${b}`)}`)};g${b}=${W(`g${b}+${W(`g${i}*v${a}`)}`)};`); break;
        case 5: L.push(`const v${i}=${W(`v${a}/v${b}`)};`); R.push(`g${a}=${W(`g${a}+${W(`g${i}/v${b}`)}`)};g${b}=${W(`g${b}-${W(`g${i}*v${i}/v${b}`)}`)};`); break;
        case 6: L.push(`const v${i}=-v${a};`); R.push(`g${a}=${W(`g${a}-g${i}`)};`); break;
        case 7: L.push(`const v${i}=${W(`Math.exp(v${a})`)};`); R.push(`g${a}=${W(`g${a}+${W(`g${i}*v${i}`)}`)};`); break;
        case 8: L.push(`const v${i}=${W(`Math.log(v${a})`)};`); R.push(`g${a}=${W(`g${a}+${W(`g${i}/v${a}`)}`)};`); break;
        case 9: L.push(`const v${i}=${W(`Math.sqrt(v${a})`)};`); R.push(`g${a}=${W(`g${a}+${W(`0.5*g${i}/v${i}`)}`)};`); break;
        case 10: L.push(`const v${i}=${W(`N(v${a})`)};`); R.push(`g${a}=${W(`g${a}+${W(`g${i}*P(v${a})`)}`)};`); break;
        case 11: L.push(`const v${i}=v${a}>v${b}?1:0;`); break;
        case 12: L.push(`const v${i}=v${a}?v${b}:v${c};`); R.push(`if(v${a})g${b}=${W(`g${b}+g${i}`)};else g${c}=${W(`g${c}+g${i}`)};`); break;
        case 13: L.push(`const v${i}=${W(`1/(1+Math.exp(-v${a}))`)};`); R.push(`g${a}=${W(`g${a}+${W(`g${i}*v${i}*(1-v${i})`)}`)};`); break;
        default: L.push(`const v${i}=0;`); break;
      }
    }
    const body = L.join("\n") + `\nlet ${Array.from({ length: t.n }, (_, i) => `g${i}=0`).join(",")};\ng${t.out}=1;\n` + R.reverse().join("\n") + "\n" + Array.from(t.inputs, (j, i) => `o[${i}]=g${j};`).join("") + `\nreturn v${t.out};`;
    return new Function("F", "N", "P", "x", "o", body).bind(null, f32, ncdf, npdf);
  }

  // ---------------------------------------------------------------- pricing code (each mirrors the snippet shown for its case)
  function bsCall(M, S, sig, r, K, T) {
    const vs = M.mul(sig, M.k(Math.sqrt(T)));
    const d1 = M.div(M.add(M.log(M.div(S, M.k(K))), M.mul(M.add(r, M.mul(M.k(0.5), M.mul(sig, sig))), M.k(T))), vs), d2 = M.sub(d1, vs);
    return M.sub(M.mul(S, M.ncdf(d1)), M.mul(M.mul(M.k(K), M.exp(M.mul(M.neg(r), M.k(T)))), M.ncdf(d2)));
  }
  const terminal = (M, S, sig, r, T, z) => M.mul(S, M.exp(M.add(M.mul(M.sub(r, M.mul(M.k(0.5), M.mul(sig, sig))), M.k(T)), M.mul(M.mul(sig, M.k(Math.sqrt(T))), z))));
  const disc = (M, r, T) => M.exp(M.mul(M.neg(r), M.k(T)));
  const PILLARS = [0.5, 1, 2, 3, 5, 7];
  function swapPV(M, Z) {                                 // receive 3.40% annual fixed on 10m for 7y, pay float; single curve, no day counts
    const N = 1e7, cpn = 0.034, df = (t) => { let j = 0; while (j < PILLARS.length - 2 && t > PILLARS[j + 1]) j++; const w = Math.min(1, Math.max(0, (t - PILLARS[j]) / (PILLARS[j + 1] - PILLARS[j])));
      return M.exp(M.mul(M.neg(M.add(M.mul(M.k(1 - w), Z[j]), M.mul(M.k(w), Z[j + 1]))), M.k(t))); };
    let fixed = M.k(0); for (let t = 1; t <= 7; t++) fixed = M.add(fixed, M.mul(M.k(cpn), df(t)));
    return M.mul(M.k(N), M.sub(fixed, M.sub(M.k(1), df(7))));
  }
  function smileCall(M, I) {                             // vol from a two-wing smile in moneyness K/S, chosen by a native if
    const K = 105, m = M.div(M.k(K), I.S);
    const sig = M.gt(m, M.k(1), 3) ? M.add(I.sigATM, M.mul(M.k(0.05), M.sub(m, M.k(1)))) : M.add(I.sigATM, M.mul(M.k(0.3), M.sub(M.k(1), m)));
    return bsCall(M, I.S, sig, I.r, K, 0.5);
  }
  function americanPut(M, I, N) {                        // Cox-Ross-Rubinstein tree, early exercise by a native if at every node
    const K = 100, T = 1, dt = T / N, vsd = M.mul(I.sig, M.k(Math.sqrt(dt))), u = M.exp(vsd), d = M.div(M.k(1), u);
    const p = M.div(M.sub(M.exp(M.mul(I.r, M.k(dt))), d), M.sub(u, d)), q = M.sub(M.k(1), p), D = M.exp(M.mul(M.neg(I.r), M.k(dt)));
    const lev = []; for (let e = -N; e <= N; e++) lev.push(M.mul(I.S, M.exp(M.mul(vsd, M.k(e)))));   // S u^e, each level once
    const node = (i, j) => lev[2 * j - i + N];
    const V = []; for (let j = 0; j <= N; j++) { const ex = M.sub(M.k(K), node(N, j)); V.push(M.gt(ex, M.k(0), 5) ? ex : M.k(0)); }
    for (let i = N - 1; i >= 0; i--) for (let j = 0; j <= i; j++) { const cont = M.mul(D, M.add(M.mul(p, V[j + 1]), M.mul(q, V[j]))), ex = M.sub(M.k(K), node(i, j)); V[j] = M.gt(ex, cont, 10) ? ex : cont; }
    return V[0];
  }
  function bisectVol(M, S, q, r) {                       // calibration inside the valuation: bisection on the ATM quote
    let lo = 0.01, hi = 1.0;
    for (let it = 0; it < 60; it++) { const mid = 0.5 * (lo + hi); if (M.gt(bsCall(M, S, M.k(mid), r, 100, 1), q, 5)) hi = mid; else lo = mid; }
    return M.k(0.5 * (lo + hi));
  }
  function newtonVol(S, q, r) { let s = 0.3; for (let it = 0; it < 100; it++) { const d1 = (Math.log(S / 100) + (r + 0.5 * s * s)) / s, f = bsCall(PLAIN, S, s, r, 100, 1) - q, v = S * npdf(d1); const step = f / v; s -= step; if (Math.abs(step) < 1e-15) break; } return s; }
  function implicitVol(M, S, q, r) {                     // implicit function theorem: solve off the tape, record one Newton step
    const s0 = newtonVol(M.val(S), M.val(q), M.val(r)), d1 = (Math.log(M.val(S) / 100) + (M.val(r) + 0.5 * s0 * s0)) / s0, vega0 = M.val(S) * npdf(d1);
    const resid = M.sub(q, bsCall(M, S, M.k(s0), r, 100, 1));
    M.check(M.k(1e-9), resid, 8); M.check(resid, M.k(-1e-9), 8);   // calibration residual check: flips when the quote moves
    return M.add(M.k(s0), M.div(resid, M.k(vega0)));
  }

  // ---------------------------------------------------------------- the ten cases
  const GPU_TOL = 1e-5, REL_TOL = 0.01;
  const strat = (N) => { const z = new Float64Array(N); for (let i = 0; i < N; i++) z[i] = invn((i + 0.5) / N); return (i, out) => { out[0] = z[i]; }; };
  const boxMuller = (seed, dim, anti) => { const r = rng(seed), keep = new Float64Array(dim); let spare = NaN;
    const next = () => { if (spare === spare) { const x = spare; spare = NaN; return x; } const u = r() || 1e-300, v = r(), m = Math.sqrt(-2 * Math.log(u)); spare = m * Math.sin(2 * Math.PI * v); return m * Math.cos(2 * Math.PI * v); };
    return (i, out) => { if (anti && i % 2) { for (let k = 0; k < dim; k++) out[k] = -keep[k]; return; } for (let k = 0; k < dim; k++) out[k] = keep[k] = next(); }; };
  const CASES = [
    { id: "M1", lang: "Python", title: "European call, Black-Scholes closed form", trap: "smooth control", inputs: { S: 100, sig: 0.25, r: 0.03 }, move: { S: 106, sig: 0.27 }, reuse: "ok",
      greeks: [["delta", "S"], ["vega", "sig"], ["rho", "r"]], fn: (M, I) => bsCall(M, I.S, I.sig, I.r, 105, 1), hp: (x) => bsCall(PLAIN, x.S, x.sig, x.r, 105, 1),
      note: "Smooth, no branches. A saved kernel may be reused for any spot, vol or rate.",
      src: ["def price(S, sigma, r, K=105.0, T=1.0):", "    vs = sigma * sqrt(T)", "    d1 = (log(S / K) + (r + 0.5 * sigma**2) * T) / vs", "    d2 = d1 - vs", "    return S * N(d1) - K * exp(-r * T) * N(d2)"] },
    { id: "M2", lang: "C++", title: "Receive-fixed swap on a six-pillar zero curve", trap: "smooth control, many inputs", inputs: { z0: 0.031, z1: 0.032, z2: 0.0335, z3: 0.0345, z4: 0.036, z5: 0.037 }, move: { z0: 0.0335, z1: 0.0345, z2: 0.036, z3: 0.037, z4: 0.0385, z5: 0.0395 }, reuse: "ok",
      greeks: PILLARS.map((t, i) => ["PV01 " + t + "y", "z" + i]), perBp: true, fn: (M, I) => swapPV(M, [I.z0, I.z1, I.z2, I.z3, I.z4, I.z5]), hp: (x) => swapPV(PLAIN, [x.z0, x.z1, x.z2, x.z3, x.z4, x.z5]),
      note: "Linear interpolation picks its segment from payment times, not from market data, so a parallel or twisted curve move may reuse the kernel.",
      src: ["double pv(const std::vector<adouble>& z) {", "  adouble fixed = 0.0;", "  for (int t = 1; t <= 7; ++t)", "    fixed += 0.034 * df(z, t);   // zero rate linear in t", "  return 1e7 * (fixed - (1.0 - df(z, 7)));", "}"] },
    { id: "M3", lang: "Python", title: "Digital call paying 10 above 105, Monte Carlo", trap: "digital payoff", inputs: { S: 100, sig: 0.25, r: 0.03 }, move: { S: 104 }, reuse: "ok", mc: { N: 1 << 14, dim: 1, strat: true, gen: () => strat(1 << 14) },
      greeks: [["delta", "S"], ["vega", "sig"]], path: (M, I, Z) => M.mul(disc(M, I.r, 1), M.iif(terminal(M, I.S, I.sig, I.r, 1, Z[0]), M.k(105), M.k(10), M.k(0))),
      hp: (x) => { const d2 = (Math.log(x.S / 105) + (x.r - 0.5 * x.sig * x.sig)) / x.sig; return 10 * Math.exp(-x.r) * ncdf(d2); },
      note: "The payoff jumps at 105, so the path-by-path derivative is zero almost everywhere and the true delta lives in the jump. Reuse is fine: the if-then-else is recorded and re-evaluated on every path.",
      src: ["def path(S, sigma, r, z, K=105.0, T=1.0):", "    ST = S * exp((r - 0.5*sigma**2)*T + sigma*sqrt(T)*z)", "    pay = iif(ST > K, 10.0, 0.0)", "    return exp(-r*T) * pay"] },
    { id: "M4", lang: "C++", title: "Up-and-out call, barrier 130 checked monthly, Monte Carlo", trap: "barrier", inputs: { S: 100, sig: 0.25, r: 0.03 }, move: { S: 104 }, reuse: "ok", mc: { N: 1 << 17, dim: 12, gen: () => boxMuller(404, 12, true) },
      greeks: [["delta", "S"], ["vega", "sig"]],
      path: (M, I, Z) => { const dt = 1 / 12; let s = I.S, alive = M.k(1); for (let i = 0; i < 12; i++) { s = terminal(M, s, I.sig, I.r, dt, Z[i]); alive = M.iif(s, M.k(130), M.k(0), alive); } return M.mul(disc(M, I.r, 1), M.mul(alive, M.iif(s, M.k(100), M.sub(s, M.k(100)), M.k(0)))); },
      hp: (x) => barrierLattice(x.S, x.sig, x.r),
      note: "Knock-out is a jump in the payoff on every monitoring date. Pathwise adjoints miss the paths that cross the barrier. Reuse is fine: the checks are recorded if-then-else.",
      src: ["adouble path(adouble S, adouble sig, adouble r, const double* z) {", "  adouble alive = 1.0;", "  for (int i = 0; i < 12; ++i) {", "    S *= exp((r - 0.5*sig*sig)*dt + sig*sqrt(dt)*z[i]);", "    alive = iif(S > 130.0, 0.0, alive);", "  }", "  return exp(-r) * alive * iif(S > 100.0, S - 100.0, 0.0);", "}"] },
    { id: "M5", lang: "Python", title: "Call priced off a two-wing smile, wing picked by a plain if", trap: "input-dependent branch", inputs: { S: 100, sigATM: 0.22, r: 0.03 }, move: { S: 110 }, reuse: "rerecord",
      greeks: [["delta", "S"], ["vega (ATM)", "sigATM"]], fn: smileCall, hp: (x) => smileCall(PLAIN, x),
      note: "Recorded with K/S above 1, so the tape holds only the call wing. Reuse is safe while K/S stays above 1; after spot passes 105 the kernel must be re-recorded.",
      src: ["def price(S, sig_atm, r, K=105.0, T=0.5):", "    m = K / S", "    if m > 1.0:", "        sig = sig_atm + 0.05 * (m - 1.0)", "    else:", "        sig = sig_atm + 0.30 * (1.0 - m)", "    return bs_call(S, sig, r, K, T)"] },
    { id: "M6", lang: "C++", title: "American put, 200-step binomial tree", trap: "early exercise", inputs: { S: 100, sig: 0.25, r: 0.05 }, move: { S: 94 }, reuse: "rerecord",
      greeks: [["delta", "S"], ["vega", "sig"]], fn: (M, I) => americanPut(M, I, 200), hp: (x) => americanPut(PLAIN, x, 1000), hpBump: { S: 0.5, sig: 0.002 },
      note: "Every node's exercise decision is a native if, so the tape freezes the exercise boundary seen at recording. Reuse only for moves too small to flip a node (in practice: re-record after any spot move).",
      src: ["adouble price(adouble S, adouble sig, adouble r, int N) {", "  // u, d, p, disc from sig, r and dt = T / N", "  for (int j = 0; j <= N; ++j) {", "    adouble ex = K - node(S, N, j);", "    V[j] = ex > 0.0 ? ex : 0.0; }", "  for (int i = N - 1; i >= 0; --i)", "    for (int j = 0; j <= i; ++j) {", "      adouble cont = disc * (p*V[j+1] + (1-p)*V[j]);", "      adouble ex = K - node(S, i, j);", "      V[j] = ex > cont ? ex : cont; }", "  return V[0];", "}"] },
    { id: "M7", lang: "Python", title: "Best of two fixings of one index, legs tied on every path", trap: "max at a tie", inputs: { SA: 100, SB: 100, sig: 0.25, r: 0.03 }, move: { SA: 103, SB: 103 }, reuse: "ok", mc: { N: 1 << 14, dim: 1, strat: true, gen: () => strat(1 << 14) },
      greeks: [["delta A", "SA"], ["delta B", "SB"]],
      path: (M, I, Z) => { const a = terminal(M, I.SA, I.sig, I.r, 1, Z[0]), b = terminal(M, I.SB, I.sig, I.r, 1, Z[0]), best = M.iif(b, a, b, a); return M.mul(disc(M, I.r, 1), M.iif(best, M.k(100), M.sub(best, M.k(100)), M.k(0))); },
      hp: (x) => bsCall(PLAIN, Math.max(x.SA, x.SB), x.sig, x.r, 100, 1), hpBump: { SA: 1e-4, SB: 1e-4 },
      note: "Both legs fix on the same index with the same spot, so max(A, B) is a tie on every path. The bumped reference splits the delta evenly; a tape that takes one side of the tie gives it all to one leg. Reuse is fine.",
      src: ["def path(SA, SB, sigma, r, z, K=100.0, T=1.0):", "    g = exp((r - 0.5*sigma**2)*T + sigma*sqrt(T)*z)", "    a, b = SA * g, SB * g          # same index, same shock", "    best = iif(b > a, b, a)", "    return exp(-r*T) * iif(best > K, best - K, 0.0)"] },
    { id: "M8", lang: "C++", title: "Call at 110 with vol calibrated to the ATM quote inside the valuation", trap: "calibration inside the valuation", inputs: { S: 100, q: 0, r: 0.03 }, move: { q: 1.05 }, reuse: "rerecord",
      greeks: [["dV/dquote", "q"], ["delta (quote held)", "S"]], fn: (M, I, o) => bsCall(M, I.S, (o && o.ift ? implicitVol : bisectVol)(M, I.S, I.q, I.r), I.r, 110, 1),
      hp: (x) => bsCall(PLAIN, x.S, newtonVol(x.S, x.q, x.r), x.r, 110, 1),
      note: "The vol solver should not be differentiated through: its iterations depend on the quote only through comparisons. Sensitivities need the implicit-function derivative, and a saved kernel must be re-recorded whenever the quote moves.",
      src: ["adouble price(adouble S, adouble quote, adouble r) {", "  double lo = 0.01, hi = 1.0;", "  for (int it = 0; it < 60; ++it) {", "    double mid = 0.5 * (lo + hi);", "    if (bs_call(S, mid, r, 100.0, 1.0) > quote) hi = mid;", "    else lo = mid; }", "  adouble vol = 0.5 * (lo + hi);", "  // build B: solve off the tape, then vol = v0 + (quote - Q(v0)) / vega(v0)", "  return bs_call(S, vol, r, 110.0, 1.0);", "}"] },
    { id: "M9", lang: "Python", title: "European call, 2,097,152 Monte Carlo paths, CPU 64-bit against GPU 32-bit", trap: "GPU 32-bit against CPU 64-bit", inputs: { S: 100, sig: 0.25, r: 0.03 }, move: { S: 103 }, reuse: "ok", gpu: true, mc: { N: 1 << 21, dim: 1, gen: () => boxMuller(909, 1, false) },
      greeks: [["delta", "S"], ["vega", "sig"]], path: (M, I, Z) => { const s = terminal(M, I.S, I.sig, I.r, 1, Z[0]); return M.mul(disc(M, I.r, 1), M.iif(s, M.k(100), M.sub(s, M.k(100)), M.k(0))); },
      hp: (x) => bsCall(PLAIN, x.S, x.sig, x.r, 100, 1),
      note: "Smooth enough for pathwise adjoints. The risk is the sum over two million paths: in 32-bit a running total loses the low digits of each new path once it is large.",
      src: ["def path(S, sigma, r, z, K=100.0, T=1.0):", "    ST = S * exp((r - 0.5*sigma**2)*T + sigma*sqrt(T)*z)", "    return exp(-r*T) * iif(ST > K, ST - K, 0.0)", "", "# summed over 2**21 paths, once in 64-bit on the CPU, once in 32-bit"] },
    { id: "M10", lang: "C++", title: "Three-month European put, 8,192 paths, CPU against GPU", trap: "smooth control, short run", inputs: { S: 100, sig: 0.25, r: 0.03 }, move: { S: 97 }, reuse: "ok", gpu: true, mc: { N: 1 << 13, dim: 1, strat: true, gen: () => strat(1 << 13) },
      greeks: [["delta", "S"], ["vega", "sig"]], path: (M, I, Z) => { const s = terminal(M, I.S, I.sig, I.r, 0.25, Z[0]); return M.mul(disc(M, I.r, 0.25), M.iif(M.k(95), s, M.sub(M.k(95), s), M.k(0))); },
      hp: (x) => { const T = 0.25, d1 = (Math.log(x.S / 95) + (x.r + 0.5 * x.sig * x.sig) * T) / (x.sig * Math.sqrt(T)), d2 = d1 - x.sig * Math.sqrt(T); return 95 * Math.exp(-x.r * T) * ncdf(-d2) - x.S * ncdf(-d1); },
      note: "A short smooth run where 32-bit and 64-bit should agree. Reuse is fine.",
      src: ["adouble path(adouble S, adouble sig, adouble r, double z) {", "  adouble ST = S * exp((r - 0.5*sig*sig)*0.25 + sig*0.5*z);", "  return exp(-r*0.25) * iif(95.0 > ST, 95.0 - ST, 0.0);", "}"] },
  ];
  CASES[7].inputs.q = bsCall(PLAIN, 100, 0.24, 0.03, 100, 1); CASES[7].move = { q: CASES[7].inputs.q * 1.05 };

  // Discretely monitored up-and-out call by backward integration on a fine log-price grid (a high-precision run, no Monte Carlo).
  function barrierLattice(S0, sig, r, fine) {
    const K = 100, B = 130, n = 12, dt = 1 / n, sd = sig * Math.sqrt(dt), mu = (r - 0.5 * sig * sig) * dt, top = Math.log(B), dx = sd / (fine || 24), M = Math.ceil((top - Math.log(20)) / dx);
    const xs = new Float64Array(M); let V = new Float64Array(M), W = new Float64Array(M);
    for (let i = 0; i < M; i++) { xs[i] = top - (i + 0.5) * dx; V[i] = Math.max(Math.exp(xs[i]) - K, 0); }
    const span = Math.ceil((10 * sd) / dx), w = new Float64Array(2 * span + 1), c = dx / (sd * Math.sqrt(2 * Math.PI));
    for (let k = -span; k <= span; k++) { const u = (k * dx - mu) / sd; w[k + span] = Math.exp(-0.5 * u * u) * c; }   // weight for x_j - x_i = k dx
    const D = Math.exp(-r * dt);
    for (let step = n - 1; step >= 1; step--) {
      for (let i = 0; i < M; i++) { let s = 0; const j0 = Math.max(0, i - span), j1 = Math.min(M - 1, i + span); for (let j = j0; j <= j1; j++) s += w[i - j + span] * V[j]; W[i] = D * s; }
      [V, W] = [W, V];
    }
    let s = 0; const x0 = Math.log(S0) + mu; for (let j = 0; j < M; j++) { const u = (xs[j] - x0) / sd; if (u > -10 && u < 10) s += Math.exp(-0.5 * u * u) * V[j]; }
    return D * s * c;
  }

  // ---------------------------------------------------------------- references: bumped high-precision runs
  const keysOf = (c) => Object.keys(c.inputs);
  const scaleOut = (c, v) => (c.perBp ? v * 1e-4 : v);
  function reference(c, x) {
    const out = { price: c.hp(x) };
    for (const [lab, key] of c.greeks) { const h = (c.hpBump && c.hpBump[key]) || (key === "S" && c.id === "M4" ? 0.05 : Math.max(Math.abs(x[key]) * 1e-4, 1e-7)); const up = { ...x, [key]: x[key] + h }, dn = { ...x, [key]: x[key] - h }; out[lab] = scaleOut(c, (c.hp(up) - c.hp(dn)) / (2 * h)); }
    return out;
  }
  CASES.forEach((c) => { c.base = { ...c.inputs }; c.moved = { ...c.inputs, ...c.move }; c.ref = reference(c, c.base); c.refMoved = c.hp(c.moved); });

  // ---------------------------------------------------------------- two invented integration builds, both on the tape above
  const BUILDS = {
    "Build A (synthetic)": { smooth: 0, checks: false, ift: false, reduce: "naive", note: "Records each calculation once and replays the saved kernel for every later input. Per-path if-then-else is recorded as is, the vol solver is recorded with the valuation, nothing checks recorded decisions on replay, and the 32-bit route keeps one running total." },
    "Build B (synthetic)": { smooth: 1, checks: true, ift: true, reduce: "pairwise", note: "Replaces every per-path if-then-else with a sigmoid blend of width 1 (in the units being compared), checks every recorded decision on replay and re-records if one flips, solves the vol off the tape and records the implicit-function step with a residual check, and sums the 32-bit route pairwise." },
  };
  function record(c, x, b) {
    const R = recorder({ smooth: b.smooth }), I = {};
    for (const k of keysOf(c)) I[k] = R.input(k, x[k]);
    if (c.mc) { const Z = []; for (let d = 0; d < c.mc.dim; d++) Z.push(R.input("z" + d, 0)); return R.finish(c.path(R, I, Z)); }
    return R.finish(c.fn(R, I, { ift: b.ift }));
  }
  function pairwise(a, n) { const b = Float32Array.from(a.subarray(0, n)); let m = n; while (m > 1) { const h = m >> 1; for (let i = 0; i < h; i++) b[i] = f32(b[2 * i] + b[2 * i + 1]); if (m & 1) { b[h] = b[m - 1]; m = h + 1; } else m = h; } return b[0]; }
  // Evaluate a kernel at inputs x: closed form or tree once, Monte Carlo path by path (yielding now and then so the page
  // stays responsive). single: 32-bit, summed the build's way. track: keep the 32-bit drift at each power of two.
  function* evalGen(c, t, x, b, single, track, maxN) {
    const ks = keysOf(c), vals = ks.map((k) => x[k]), labs = ["price"].concat(c.greeks.map((g) => g[0])), idx = c.greeks.map((g) => ks.indexOf(g[1]));
    if (!c.mc) { const price = forward(t, vals, single); reverse(t, single); const o = { price }; c.greeks.forEach((gg, j) => { o[gg[0]] = scaleOut(c, t.adj[t.inputs[idx[j]]]); }); return { out: o, se: {}, flips: t.flips, flipLines: t.flipLines }; }
    const N = Math.min(c.mc.N, maxN || Infinity), dim = c.mc.dim, gen = c.mc.gen(), z = new Float64Array(dim), all = Float64Array.from(vals.concat(Array(dim).fill(0))), adj = new Float64Array(all.length), nOut = labs.length, kern = compile(t, single);
    const s = new Float64Array(nOut), q = new Float64Array(nOut), run32 = new Float64Array(nOut), keep = single ? labs.map(() => new Float32Array(N)) : null, curve = track ? { n: [], naive: labs.map(() => []), exact: labs.map(() => []) } : null;
    for (let p = 0; p < N; p++) {
      gen(p, z); for (let d = 0; d < dim; d++) all[ks.length + d] = z[d];
      const price = kern(all, adj);
      for (let o = 0; o < nOut; o++) { const v = o === 0 ? price : adj[idx[o - 1]]; s[o] += v; q[o] += v * v; if (single) { keep[o][p] = v; run32[o] = f32(run32[o] + v); } }
      if (track && p + 1 >= 1024 && ((p + 1) & p) === 0) { curve.n.push(p + 1); for (let o = 0; o < nOut; o++) { curve.naive[o].push(run32[o]); curve.exact[o].push(s[o]); } }
      if ((p & 4095) === 4095) yield;
    }
    const o = {}, se = {};
    labs.forEach((l, j) => { o[l] = single ? f32((b.reduce === "pairwise" ? pairwise(keep[j], N) : run32[j]) / N) : s[j] / N; const mean = s[j] / N; se[l] = c.mc.strat ? 0 : Math.sqrt(Math.max(q[j] / N - mean * mean, 0) / N); });
    if (track) curve.pair = labs.map((l, j) => curve.n.map((n) => pairwise(keep[j], n)));
    return { out: o, se, flips: 0, flipLines: {}, curve, n: N };
  }
  const MOVED_N = 1 << 16;
  function* runBuildGen(c, b) {
    const t = record(c, c.base, b), base = yield* evalGen(c, t, c.base, b, false, false);
    const replay = yield* evalGen(c, t, c.moved, b, false, false, MOVED_N);
    let moved = replay, rerecorded = false;
    if (b.checks && replay.flips > 0) { rerecorded = true; moved = yield* evalGen(c, record(c, c.moved, b), c.moved, b, false, false, MOVED_N); }
    const res = { out: { ...base.out, rerecorded, moved_price: moved.out.price }, se: base.se, movedSe: moved.se.price || 0, flips: replay.flips, flipLines: replay.flipLines, tape: t };
    if (c.gpu) { const g = yield* evalGen(c, t, c.base, b, true, c.id === "M9"); res.out.gpu = g.out; res.curve = g.curve; }
    return res;
  }

  // ---------------------------------------------------------------- scoring
  const labsOf = (c) => ["price"].concat(c.greeks.map((g) => g[0]));
  const relErr = (v, ref) => (ref === 0 ? (v === 0 ? 0 : Math.sign(v)) : (v - ref) / Math.abs(ref));
  function scoreCase(c, o, se, movedSe) {
    se = se || {};
    const items = labsOf(c).map((l) => { const v = +o[l], ref = c.ref[l], tol = Math.max(REL_TOL * Math.abs(ref), 3 * (se[l] || 0), 1e-12); return { l, v, ref, tol, ok: isFinite(v) && Math.abs(v - ref) <= tol }; });
    const mtol = Math.max(REL_TOL * Math.abs(c.refMoved), 3 * (movedSe || 0)), mv = +o.moved_price, movedOk = isFinite(mv) && Math.abs(mv - c.refMoved) <= mtol;
    const stale = c.reuse === "rerecord" && !o.rerecorded, unneeded = c.reuse === "ok" && !!o.rerecorded;
    const gpu = c.gpu ? labsOf(c).map((l) => { const g = o.gpu ? +o.gpu[l] : NaN, v = +o[l], d = Math.abs(g - v) / Math.abs(v); return { l, d, ok: isFinite(d) && d <= GPU_TOL }; }) : [];
    const bad = items.filter((x) => !x.ok).length;
    return { c, items, bad, mv, mtol, movedOk, stale, unneeded, gpu, gpuBad: gpu.filter((x) => !x.ok).length, ok: !bad && movedOk && !stale && gpu.every((x) => x.ok) };
  }
  function score(outs, ses, pasted) {
    const rows = CASES.map((c) => (outs[c.id] || pasted ? scoreCase(c, outs[c.id] || {}, ses && ses[c.id] && ses[c.id].se, ses && ses[c.id] && ses[c.id].movedSe) : { c, pending: true }));
    const done = rows.filter((r) => !r.pending);
    return { rows, done, pending: rows.filter((r) => r.pending).map((r) => r.c.id), nOut: done.reduce((s, r) => s + r.items.length, 0), badOut: done.reduce((s, r) => s + r.bad, 0), casesOk: done.filter((r) => r.ok).length,
      nRe: done.filter((r) => r.c.reuse === "rerecord").length, stale: done.filter((r) => r.stale).length, staleWrong: done.filter((r) => r.stale && !r.movedOk).length, movedWrong: done.filter((r) => !r.movedOk).length,
      unneeded: done.filter((r) => r.unneeded).length, gpuN: done.reduce((s, r) => s + r.gpu.length, 0), gpuOk: done.reduce((s, r) => s + r.gpu.filter((x) => x.ok).length, 0) };
  }
  const issues = (r) => (r.pending ? [] : r.items.filter((x) => !x.ok).map((x) => `${r.c.id} ${x.l}`).concat(r.stale ? [`${r.c.id} stale replay`] : []).concat(!r.movedOk && !r.stale ? [`${r.c.id} moved price`] : []).concat(r.gpu.filter((x) => !x.ok).map((x) => `${r.c.id} GPU ${x.l}`)));

  // ---------------------------------------------------------------- running both builds in slices
  const NAMES = Object.keys(BUILDS), BASE = NAMES[0], RES = {}; NAMES.forEach((n) => { RES[n] = {}; });
  const JOBS = []; for (const c of CASES.slice().sort((x, y) => (x.mc ? x.mc.N * x.mc.dim : 0) - (y.mc ? y.mc.N * y.mc.dim : 0))) for (const n of NAMES) JOBS.push({ c, n });
  let jobAt = 0, gen = null;
  function step(budgetMs, now) {
    const t0 = now(); let finished = 0;
    while (jobAt < JOBS.length && now() - t0 < budgetMs) {
      const j = JOBS[jobAt]; if (!gen) gen = runBuildGen(j.c, BUILDS[j.n]);
      const r = gen.next(); if (r.done) { RES[j.n][j.c.id] = r.value; gen = null; jobAt++; finished++; }
    }
    return finished;
  }
  const outsOf = (n) => Object.fromEntries(Object.entries(RES[n]).map(([k, v]) => [k, v.out]));

  // ---------------------------------------------------------------- charts
  const COLS = ["#b06d00", "#2f5bea"], fmt = (v) => (!isFinite(v) ? "n/a" : Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(4) : Math.abs(v) < 1e-12 ? "0" : v.toPrecision(4));
  function lines(o) {
    const W = 460, Ht = 240, m = { l: 54, r: 12, t: 14, b: 38 }, iw = W - m.l - m.r, ih = Ht - m.t - m.b;
    const ys = o.series.flatMap((s) => s.ys).filter(isFinite); let y0 = o.y0 !== undefined ? o.y0 : Math.min(...ys), y1 = o.y1 !== undefined ? o.y1 : Math.max(...ys); if (o.y0 === undefined) { const pd = (y1 - y0) * 0.08 || 1; y0 -= pd; y1 += pd; }
    const x0 = o.xs[0], x1 = o.xs[o.xs.length - 1], X = (x) => m.l + ((x - x0) / (x1 - x0)) * iw, Y = (y) => m.t + (1 - (Math.max(Math.min(y, y1), y0) - y0) / (y1 - y0)) * ih;
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="${esc(o.aria)}">`;
    (o.shade || []).forEach(([a, b2, col, lab]) => { s += `<rect x="${X(a)}" y="${m.t}" width="${Math.max(X(b2) - X(a), 1)}" height="${ih}" fill="${col}"/>${lab ? `<text x="${(X(a) + X(b2)) / 2}" y="${m.t + 12}" font-size="10" text-anchor="middle" fill="#8a5a00">${esc(lab)}</text>` : ""}`; });
    for (let i = 0; i <= 4; i++) { const y = y0 + ((y1 - y0) * i) / 4; s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(y)}" y2="${Y(y)}" stroke="#eceae4"/><text x="${m.l - 6}" y="${Y(y) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${esc(o.ytick ? o.ytick(y) : fmt(y))}</text>`; }
    (o.xticks || [0, 1, 2, 3, 4].map((i) => x0 + ((x1 - x0) * i) / 4)).forEach((x) => { s += `<text x="${X(x)}" y="${Ht - 20}" font-size="10" text-anchor="middle" fill="#5d6170">${esc(o.xtick ? o.xtick(x) : fmt(x))}</text>`; });
    s += `<text x="${m.l + iw / 2}" y="${Ht - 4}" font-size="11" text-anchor="middle" fill="#5d6170">${esc(o.xlabel)}</text>`;
    (o.hlines || []).forEach(([y, lab]) => { s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(y)}" y2="${Y(y)}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${W - m.r - 4}" y="${Y(y) - 4}" font-size="10" text-anchor="end" fill="#b3261e">${esc(lab)}</text>`; });
    (o.vlines || []).forEach(([x, lab]) => { s += `<line x1="${X(x)}" x2="${X(x)}" y1="${m.t}" y2="${m.t + ih}" stroke="#5d6170" stroke-dasharray="3 3"/><text x="${X(x) + 3}" y="${m.t + ih - 5}" font-size="10" fill="#5d6170">${esc(lab)}</text>`; });
    for (const se of o.series) { const d = se.ys.map((y, i) => (isFinite(y) ? `${X(o.xs[i]).toFixed(1)},${Y(y).toFixed(1)}` : null)).filter(Boolean).join(" "); s += `<polyline points="${d}" fill="none" stroke="${se.color}" stroke-width="${se.w || 2}"${se.dash ? ` stroke-dasharray="${se.dash}"` : ""}/>`; }
    return s + `</svg><div class="row small" style="gap:14px">${o.series.map((se) => `<span><span style="display:inline-block;width:14px;height:3px;background:${se.color};vertical-align:middle"></span> ${esc(se.name)}</span>`).join("")}</div>`;
  }
  function errorDots(c, pasted) {
    const labs = labsOf(c), W = 460, rh = 30, Ht = 40 + labs.length * rh, l = 118, r = 14, iw = W - l - r, X = (p) => l + ((Math.max(-100, Math.min(100, p)) + 100) / 200) * iw;
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Error of each output against the bumped reference, ${esc(c.id)}"><rect x="${X(-REL_TOL * 100)}" y="10" width="${X(REL_TOL * 100) - X(-REL_TOL * 100)}" height="${labs.length * rh}" fill="#e3f4ea"/>`;
    [-100, -50, 0, 50, 100].forEach((p) => { s += `<line x1="${X(p)}" x2="${X(p)}" y1="10" y2="${10 + labs.length * rh}" stroke="#eceae4"/><text x="${X(p)}" y="${Ht - 14}" font-size="10" text-anchor="middle" fill="#5d6170">${p > 0 ? "+" : ""}${p}%${Math.abs(p) === 100 ? " or more" : ""}</text>`; });
    labs.forEach((lab, i) => { const y = 10 + i * rh + rh / 2; s += `<text x="0" y="${y + 4}" font-size="11" fill="#17181c">${esc(lab)}</text>`;
      NAMES.forEach((n, k) => { const R = RES[n][c.id]; if (!R) return; const p = 100 * relErr(R.out[lab], c.ref[lab]); s += `<circle cx="${X(p)}" cy="${y + (k ? 5 : -5)}" r="5" fill="${COLS[k]}"/>`; });
      if (pasted && pasted[c.id] && isFinite(+pasted[c.id][lab])) s += `<circle cx="${X(100 * relErr(+pasted[c.id][lab], c.ref[lab]))}" cy="${y}" r="5" fill="none" stroke="#17181c" stroke-width="2"/>`; });
    s += `<text x="${X(0)}" y="${Ht - 2}" font-size="10" text-anchor="middle" fill="#5d6170">error against the bumped reference (green band: ±1%)</text></svg>`;
    return `<div class="label">Each output at the recording point</div>${s}<div class="row small" style="gap:14px">${NAMES.map((n, k) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${COLS[k]};vertical-align:middle"></span> ${esc(n.replace(" (synthetic)", ""))}</span>`).join("")}${pasted ? `<span><span style="display:inline-block;width:10px;height:10px;border-radius:5px;border:2px solid #17181c;vertical-align:middle"></span> pasted</span>` : ""}</div>`;
  }
  function sweepChart(c) {
    const R = RES[BASE][c.id]; if (!R) return "";
    const key = c.id === "M8" ? "q" : "S", b0 = c.base[key], b1 = c.moved[key], lo = c.id === "M8" ? b0 * 0.9 : Math.min(b0, b1) - 6, hi = c.id === "M8" ? b0 * 1.1 : Math.max(b0, b1) + 6, n = 41;
    const xs = [...Array(n)].map((_, i) => lo + ((hi - lo) * i) / (n - 1)), t = R.tape, ks = keysOf(c), fresh = [], saved = [], flips = [];
    for (const x of xs) { const inp = { ...c.base, [key]: x }; fresh.push(c.id === "M6" ? americanPut(PLAIN, inp, 200) : c.hp(inp)); saved.push(forward(t, ks.map((k) => inp[k]), false)); flips.push(t.flips); }
    const shade = []; let st0 = null; xs.forEach((x, i) => { if (flips[i] && st0 === null) st0 = i; if ((!flips[i] || i === n - 1) && st0 !== null) { shade.push([xs[Math.max(st0 - 1, 0)] * 0.5 + xs[st0] * 0.5, xs[flips[i] ? i : i - 1], "#fdf1d8", shade.length ? "" : "recorded decisions flipped"]); st0 = null; } });
    return `<div class="label">Price when the saved kernel is replayed at a new ${key === "q" ? "ATM quote" : "spot"}</div>` + lines({ xs, series: [{ name: c.id === "M6" ? "Fresh recording (same 200-step tree)" : "Fresh recording", color: "#17181c", ys: fresh, w: 2.5 }, { name: "Saved kernel replayed (" + BASE.replace(" (synthetic)", "") + ")", color: COLS[0], ys: saved, dash: "5 4" }],
      shade, vlines: [[b0, "recorded"], [b1, "moved"]], xlabel: key === "q" ? "ATM quote" : "Spot", aria: `Fresh against replayed price for ${c.id}` });
  }
  function driftChart() {
    const A = RES[NAMES[0]].M9, B = RES[NAMES[1]].M9; if (!A || !B) return "";
    const ns = A.curve.n, xs = ns.map((n) => Math.log2(n)), rel = (cv, kind, o) => cv[kind][o].map((v, i) => Math.log10(Math.max(Math.abs((v - cv.exact[o][i]) / cv.exact[o][i]), 1e-10)));
    return `<div class="label">32-bit total against 64-bit, as paths are added</div>` + lines({ xs, y0: -9, y1: -2, series: [{ name: "A price (running total)", color: COLS[0], ys: rel(A.curve, "naive", 0) }, { name: "A delta", color: COLS[0], dash: "4 3", ys: rel(A.curve, "naive", 1) }, { name: "B price (pairwise)", color: COLS[1], ys: rel(B.curve, "pair", 0) }, { name: "B delta", color: COLS[1], dash: "4 3", ys: rel(B.curve, "pair", 1) }],
      hlines: [[Math.log10(GPU_TOL), "agreement tolerance 1e-5"]], xticks: [10, 12, 14, 16, 18, 21], xtick: (x) => "2^" + x, ytick: (y) => "1e" + Math.round(y), xlabel: "Number of paths (log scale)", aria: "Relative difference between 32-bit and 64-bit sums against number of paths" });
  }

  // ---------------------------------------------------------------- page
  const $ = (id) => document.getElementById(id);
  const ui = { b: NAMES[NAMES.length - 1], sel: "M8" };
  let PASTED = null;
  const cur = () => (ui.b === "__own" ? PASTED || {} : outsOf(ui.b));
  const MOVETXT = { M1: "spot 100 to 106, vol 25% to 27%", M2: "every pillar up 25bp", M3: "spot 100 to 104", M4: "spot 100 to 104", M5: "spot 100 to 110, so K/S falls below 1", M6: "spot 100 to 94", M7: "both legs 100 to 103", M8: "ATM quote up 5%", M9: "spot 100 to 103", M10: "spot 100 to 97" };
  function render() {
    $("mlg-tabs").innerHTML = NAMES.map((n) => `<button class="${n === ui.b ? "on" : ""}" data-b="${esc(n)}">${esc(n)}</button>`).join("") + (PASTED ? `<button class="${ui.b === "__own" ? "on" : ""}" data-b="__own">Pasted output</button>` : "");
    $("mlg-bnote").textContent = ui.b === "__own" ? "Your pasted output, scored against the same references and notes (no Monte Carlo noise allowance, since no standard errors were pasted)." : BUILDS[ui.b].note;
    const s = score(cur(), ui.b === "__own" ? null : RES[ui.b], ui.b === "__own"), base = ui.b === BASE ? null : score(outsOf(BASE), RES[BASE]);
    const card = (lab, val, note, col) => `<div class="card"><div class="label">${lab}</div><div class="stat"${col ? ` style="color:${col}"` : ""}>${val}</div><div class="note">${note}</div></div>`;
    const pend = s.pending.length ? ` Still running: ${s.pending.join(", ")}.` : "";
    let cmp = "-", cmpNote = "Pick another build to compare.";
    if (base) { const was = new Set(base.rows.flatMap(issues)), now = new Set(s.rows.flatMap(issues)); const broke = [...now].filter((x) => !was.has(x)), fixed = [...was].filter((x) => !now.has(x) && !s.pending.includes(x.split(" ")[0]));
      cmp = `${fixed.length} fixed · ${broke.length} broken`; cmpNote = "Outputs, reuse decisions and CPU/GPU checks that changed."; $("mlg-reg").innerHTML = `${fixed.length ? `<span class="pill good">fixed</span> ${esc(fixed.join(", "))} ` : ""}${broke.length ? `<span class="pill bad">newly broken</span> ${esc(broke.join(", "))}` : ""}`; } else $("mlg-reg").innerHTML = "";
    $("mlg-stats").innerHTML =
      card("Outputs outside tolerance", `${s.badOut}<small> of ${s.nOut}</small>`, `Prices and sensitivities at the recording point more than 1% (or three Monte Carlo standard errors) from the bumped reference.${pend}`, s.badOut ? "var(--bad)" : "var(--good)") +
      card("Cases fully right", `${s.casesOk}/${s.done.length}`, "Every output in tolerance, the saved kernel handled as the note says, and CPU and GPU in agreement.") +
      card("Stale kernel replays", `${s.stale}<small> of ${s.nRe}</small>`, `Cases whose note says re-record, where the saved kernel was replayed anyway. ${s.staleWrong} of them give a moved price outside tolerance.`, s.stale ? "var(--bad)" : "var(--good)") +
      card("CPU and GPU agree", `${s.gpuOk}/${s.gpuN}`, "Outputs where 32-bit and 64-bit differ by at most 1e-5 relative.", s.gpuOk === s.gpuN ? "var(--good)" : "var(--warn)") +
      card("Unneeded re-records", s.unneeded, "Cases the note says may reuse the kernel, re-recorded anyway. A cost, not an error.") +
      card(base ? "Against " + esc(BASE.replace(" (synthetic)", "")) : "Baseline", cmp, cmpNote);
    $("mlg-table").innerHTML = `<thead><tr><th>Case</th><th>Code</th><th>Trap</th><th>At recording</th><th>Saved kernel after the move</th><th>CPU vs GPU</th><th>Verdict</th></tr></thead><tbody>` + s.rows.map((r) => {
      const c = r.c, sel = c.id === ui.sel ? ";background:var(--accent-soft)" : "";
      if (r.pending) return `<tr data-id="${c.id}" style="cursor:pointer${sel}"><td class="mono">${c.id}</td><td class="small">${c.lang}</td><td class="small">${esc(c.trap)}</td><td colspan="4" class="note small">running ${c.mc ? c.mc.N.toLocaleString("en-US") + " paths" : ""}…</td></tr>`;
      const o = cur()[c.id] || {};
      return `<tr data-id="${c.id}" style="cursor:pointer${sel}"><td class="mono">${c.id}</td><td class="small">${c.lang}</td><td class="small">${esc(c.trap)}</td><td>${r.bad ? `<span class="pill bad">${r.bad} of ${r.items.length} off</span>` : `<span class="pill good">${r.items.length} of ${r.items.length} ok</span>`}</td>
        <td class="small">${o.rerecorded ? "re-recorded" : "replayed"} ${r.stale ? '<span class="pill bad">stale</span>' : r.unneeded ? '<span class="pill warn">not needed</span>' : '<span class="pill good">as noted</span>'}${!r.movedOk ? ' <span class="pill bad">price off</span>' : ""}</td>
        <td class="small">${c.gpu ? (r.gpuBad ? `<span class="pill bad">${r.gpuBad} differ</span>` : '<span class="pill good">agree</span>') + ` <span class="mono">${Math.max(...r.gpu.map((x) => x.d)).toExponential(1)}</span>` : '<span class="note">not run</span>'}</td><td><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "right" : "wrong"}</span></td></tr>`; }).join("") + "</tbody>";
    $("mlg-case").innerHTML = CASES.map((c) => `<option value="${c.id}"${c.id === ui.sel ? " selected" : ""}>${c.id}: ${esc(c.title)}</option>`).join("");
    const c = CASES.find((x) => x.id === ui.sel), r = s.rows.find((x) => x.c.id === c.id), Rb = ui.b === "__own" ? null : RES[ui.b][c.id];
    $("mlg-chart").innerHTML = (c.id === "M9" ? driftChart() : c.reuse === "rerecord" ? sweepChart(c) : "") + (c.id === "M9" || c.reuse === "rerecord" ? '<div style="height:14px"></div>' : "") + errorDots(c, ui.b === "__own" ? PASTED : null);
    const dec = Rb ? (() => { const m = {}; for (let i = 0; i < Rb.tape.n; i++) if (Rb.tape.op[i] === OP.CHECK) m[Rb.tape.line[i]] = (m[Rb.tape.line[i]] || 0) + 1; return m; })() : {};
    const srcHtml = c.src.map((ln, i) => `<span style="${dec[i + 1] ? "background:#5c4810;color:#fff1c2;display:inline-block;width:100%" : ""}"><span class="note">${String(i + 1).padStart(2, " ")}</span>  ${esc(ln)}</span>`).join("\n");
    const decTxt = Rb ? (Object.keys(dec).length ? `This build's tape holds ${Object.entries(dec).map(([ln, k]) => `${k.toLocaleString("en-US")} recorded decision${k === 1 ? "" : "s"} from line ${ln}`).join(" and ")}. After the move, ${Rb.flips ? Object.entries(Rb.flipLines).map(([ln, k]) => `${k.toLocaleString("en-US")} from line ${ln}`).join(" and ") + " no longer match" : "none of them change"}.` : "This build's tape holds no recorded decisions (per-path if-then-else is re-evaluated on every replay).") + ` Tape length ${Rb.tape.n.toLocaleString("en-US")} operations.` : "";
    let info = `<div class="label">${esc(c.id)} · ${c.lang} · ${esc(c.trap)}</div><h3>${esc(c.title)}</h3><pre style="font-size:12px;max-height:260px">${srcHtml}</pre>
      <div class="small" style="margin:6px 0"><span class="pill ${c.reuse === "ok" ? "good" : "warn"}">${c.reuse === "ok" ? "saved kernel may be reused" : "re-record after this move"}</span> ${esc(c.note)}</div>`;
    if (r && !r.pending) {
      const o = cur()[c.id] || {};
      info += `<div class="tablewrap" style="margin:10px 0"><table><thead><tr><th>Output</th><th>Bumped reference</th><th>This build</th><th>Error</th></tr></thead><tbody>${r.items.map((x) => `<tr><td class="small">${esc(x.l)}${c.perBp && x.l !== "price" ? " (per bp)" : ""}</td><td class="mono">${fmt(x.ref)}</td><td class="mono">${fmt(x.v)}</td><td>${x.ok ? '<span class="pill good">ok</span>' : `<span class="pill bad">${x.ref === 0 ? "off" : (100 * relErr(x.v, x.ref)).toFixed(1) + "%"}</span>`}</td></tr>`).join("")}</tbody></table></div>
        <div class="small"><b>After the move</b> (${esc(MOVETXT[c.id])}): ${o.rerecorded ? "re-recorded" : "replayed the saved kernel"}; price <span class="mono">${fmt(r.mv)}</span> against a fresh <span class="mono">${fmt(c.refMoved)}</span> ${r.movedOk ? '<span class="pill good">ok</span>' : '<span class="pill bad">off by ' + (100 * relErr(r.mv, c.refMoved)).toFixed(1) + "%</span>"}.${c.mc ? ` Moved prices use the first ${Math.min(c.mc.N, MOVED_N).toLocaleString("en-US")} paths.` : ""}</div>
        ${decTxt ? `<div class="small note" style="margin-top:6px">${esc(decTxt)}</div>` : ""}
        ${c.gpu ? `<div class="small" style="margin-top:6px"><b>32-bit route</b>: ${r.gpu.map((x) => `${esc(x.l)} differs by <span class="mono">${isFinite(x.d) ? x.d.toExponential(1) : "n/a"}</span> ${x.ok ? '<span class="pill good">ok</span>' : '<span class="pill bad">over 1e-5</span>'}`).join(" · ")}</div>` : ""}`;
    }
    $("mlg-info").innerHTML = info;
    if (!s.pending.length && !$("mlg-json").value) $("mlg-json").value = JSON.stringify(Object.fromEntries(CASES.map((cc) => [cc.id, RES[NAMES[NAMES.length - 1]][cc.id].out])), (k, v) => (typeof v === "number" ? +v.toPrecision(10) : v), 1);
  }
  function init() {
    $("mlg-tabs").onclick = (e) => { const t = e.target.closest("button"); if (t) { ui.b = t.dataset.b; render(); } };
    $("mlg-table").onclick = (e) => { const t = e.target.closest("tr[data-id]"); if (t) { ui.sel = t.dataset.id; render(); } };
    $("mlg-case").onchange = (e) => { ui.sel = e.target.value; render(); };
    $("mlg-score").onclick = () => { try { const j = JSON.parse($("mlg-json").value); if (!j || typeof j !== "object") throw new Error("expected an object keyed by case id"); PASTED = j; ui.b = "__own"; $("mlg-err").textContent = ""; render(); } catch (err) { $("mlg-err").textContent = "That is not valid JSON: " + err.message; } };
    const pump = () => { const n = step(30, () => performance.now()); if (n) render(); if (jobAt < JOBS.length) setTimeout(pump, 0); };
    render(); setTimeout(pump, 0);
  }
  window.addEventListener("DOMContentLoaded", init);
})();
