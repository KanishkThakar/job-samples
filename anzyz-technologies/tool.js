/* Text classification benchmark (demo). Two synthetic text sets (patient portal messages, contract clauses), each
   with an in-source test split and a shifted test split written in a different style. A Tsetlin machine, a TF-IDF
   logistic regression and a small dense neural model are trained in the browser and scored on accuracy, macro F1,
   calibration (ECE after temperature scaling), CPU time, model size, operations per prediction and stability under
   the source shift. Clause rules from the Tsetlin machine are printed as readable conditions.
   All text is generated from word lists. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  // Word lists: core words per class, words seen mostly in the shifted source, shared filler.
  const SETS = {
    health: { name: "Patient portal messages", classes: {
      refill: { core: ["refill", "prescription", "pharmacy", "repeat", "tablets", "medication", "dose", "run out"], shift: ["renewal", "script", "chemist", "meds", "pills"] },
      appointment: { core: ["appointment", "reschedule", "booking", "slot", "cancel", "available", "visit", "clinic"], shift: ["consult", "rebook", "timeslot", "appt"] },
      symptom: { core: ["pain", "fever", "cough", "dizzy", "rash", "worse", "swelling", "nausea"], shift: ["ache", "temperature", "lightheaded", "itchy", "queasy"] },
      billing: { core: ["invoice", "bill", "payment", "charge", "insurance", "refund", "cost", "receipt"], shift: ["statement", "copay", "fee", "reimbursement", "charged"] } },
      filler: ["doctor", "please", "need", "help", "tomorrow", "week", "again", "my", "the", "about", "can", "you", "urgent", "thanks", "today"],
      shiftFiller: ["hi", "pls", "asap", "gp", "u", "im", "ok", "cheers", "lol", "need", "doc"] },
    legal: { name: "Contract clauses", classes: {
      termination: { core: ["terminate", "termination", "notice", "breach", "expiry", "cure period", "convenience", "end"], shift: ["rescind", "cancellation", "expire", "discontinue"] },
      confidentiality: { core: ["confidential", "disclose", "disclosure", "information", "secrecy", "recipient", "proprietary", "non-disclosure"], shift: ["secret", "divulge", "sensitive", "nda"] },
      indemnity: { core: ["indemnify", "indemnity", "losses", "claims", "liability", "damages", "defend", "hold harmless"], shift: ["compensate", "reimburse", "liabilities", "harmless"] },
      payment: { core: ["invoice", "payment", "fees", "days", "late", "interest", "due", "amount"], shift: ["remit", "remittance", "charges", "overdue", "sum"] },
      law: { core: ["governed", "laws", "jurisdiction", "courts", "venue", "dispute", "arbitration", "exclusive"], shift: ["law", "tribunal", "forum", "seat"] } },
      filler: ["party", "parties", "agreement", "shall", "hereunder", "provided", "written", "any", "such", "this", "of", "the", "in", "to"],
      shiftFiller: ["contract", "will", "each", "side", "under", "we", "you", "must", "our", "terms"] },
  };
  function makeDocs(set, n, r, shifted) {
    const C = Object.keys(set.classes), out = [];
    for (let i = 0; i < n; i++) {
      const y = i % C.length, cl = set.classes[C[y]], other = set.classes[C[(y + 1 + Math.floor(r() * (C.length - 1))) % C.length]];
      const w = [];
      const k = 2 + Math.floor(r() * 2);
      for (let j = 0; j < k; j++) w.push(shifted ? (r() < 0.55 ? pick(r, cl.shift) : pick(r, cl.core)) : (r() < 0.04 ? pick(r, cl.shift) : pick(r, cl.core)));
      if (r() < 0.45) w.push(shifted ? pick(r, other.shift.concat(other.core)) : pick(r, other.core)); // a misleading word from another class
      const f = 4 + Math.floor(r() * 5); for (let j = 0; j < f; j++) w.push(shifted && r() < 0.6 ? pick(r, set.shiftFiller) : pick(r, set.filler));
      for (let j = w.length - 1; j > 0; j--) { const t = Math.floor(r() * (j + 1)); [w[j], w[t]] = [w[t], w[j]]; }
      let text = w.join(" ");
      if (shifted) text = text.split(" ").map((x) => (x.length > 4 && r() < 0.15 ? x.slice(0, -1 - Math.floor(r() * 2)) : x)).join(" "); // typos and clipped words
      const label = r() < 0.04 ? Math.floor(r() * C.length) : y; // 4% label noise
      out.push({ text, y: label });
    }
    return out;
  }
  const tok = (t) => t.toLowerCase().split(/[^a-z-]+/).filter(Boolean);

  // ---------- features ----------
  function vocab(docs, F) {
    const df = {}; docs.forEach((d) => new Set(tok(d.text)).forEach((w) => (df[w] = (df[w] || 0) + 1)));
    const words = Object.keys(df).filter((w) => df[w] >= 2).sort((a, b) => df[b] - df[a] || (a < b ? -1 : 1)).slice(0, F);
    const idx = Object.fromEntries(words.map((w, i) => [w, i])); const idf = words.map((w) => Math.log((1 + docs.length) / (1 + df[w])) + 1);
    return { words, idx, idf };
  }
  const binary = (V, d) => { const x = new Uint8Array(V.words.length); for (const w of tok(d.text)) if (V.idx[w] !== undefined) x[V.idx[w]] = 1; return x; };
  const tfidf = (V, d) => { const x = new Float64Array(V.words.length); for (const w of tok(d.text)) if (V.idx[w] !== undefined) x[V.idx[w]] += 1; let n = 0; for (let i = 0; i < x.length; i++) { x[i] = x[i] ? (1 + Math.log(x[i])) * V.idf[i] : 0; n += x[i] * x[i]; } n = Math.sqrt(n) || 1; for (let i = 0; i < x.length; i++) x[i] /= n; return x; };
  const softmax = (z, tau = 1) => { const m = Math.max(...z); const e = z.map((v) => Math.exp((v - m) / tau)); const s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); };

  // ---------- Tsetlin machine (multiclass, standard Type I / Type II feedback) ----------
  function trainTM(X, Y, K, r, opt) {
    const F = X[0].length, L = 2 * F, C = opt.clauses, N = opt.states, T = opt.T, s = opt.s;
    const st = Array.from({ length: K }, () => Array.from({ length: C }, () => { const a = new Int16Array(L); for (let i = 0; i < L; i++) a[i] = r() < 0.5 ? N : N + 1; return a; }));
    const lit = (x, l) => (l < F ? x[l] : 1 - x[l - F]);
    const out = (a, x, train) => { let any = false; for (let l = 0; l < L; l++) if (a[l] > N) { any = true; if (!lit(x, l)) return 0; } return any || train ? 1 : 0; };
    const vote = (k, x, train) => { let v = 0; for (let j = 0; j < C; j++) { const o = out(st[k][j], x, train); v += j % 2 === 0 ? o : -o; } return Math.max(-T, Math.min(T, v)); };
    const typeI = (a, x, o) => { for (let l = 0; l < L; l++) { if (o && lit(x, l)) { if (a[l] < 2 * N && r() < (s - 1) / s) a[l]++; } else if (a[l] > 1 && r() < 1 / s) a[l]--; } };
    const typeII = (a, x) => { for (let l = 0; l < L; l++) if (!lit(x, l) && a[l] <= N) a[l]++; };
    const update = (k, x, target) => { const v = vote(k, x, true), p = target ? (T - v) / (2 * T) : (T + v) / (2 * T);
      for (let j = 0; j < C; j++) { if (r() >= p) continue; const a = st[k][j], o = out(a, x, true), pos = j % 2 === 0;
        if (pos === target) typeI(a, x, o); else if (o) typeII(a, x); } };
    const order = X.map((_, i) => i);
    for (let e = 0; e < opt.epochs; e++) { for (let i = order.length - 1; i > 0; i--) { const t = Math.floor(r() * (i + 1)); [order[i], order[t]] = [order[t], order[i]]; }
      for (const i of order) { update(Y[i], X[i], true); let q = Math.floor(r() * (K - 1)); if (q >= Y[i]) q++; update(q, X[i], false); } }
    return { st, F, C, N, K, logits: (x) => Array.from({ length: K }, (_, k) => vote(k, x, false)), out };
  }
  // ---------- softmax regression on TF-IDF ----------
  function trainLR(X, Y, K, r, epochs = 40, lr = 0.8, l2 = 1e-4) {
    const F = X[0].length, W = Array.from({ length: K }, () => new Float64Array(F)), b = new Float64Array(K); const order = X.map((_, i) => i);
    const logits = (x) => Array.from({ length: K }, (_, k) => { let z = b[k]; for (let i = 0; i < F; i++) if (x[i]) z += W[k][i] * x[i]; return z; });
    for (let e = 0; e < epochs; e++) { for (let i = order.length - 1; i > 0; i--) { const t = Math.floor(r() * (i + 1)); [order[i], order[t]] = [order[t], order[i]]; }
      for (const n of order) { const x = X[n], p = softmax(logits(x)); for (let k = 0; k < K; k++) { const g = p[k] - (k === Y[n] ? 1 : 0); b[k] -= lr * g; for (let i = 0; i < F; i++) { if (x[i]) W[k][i] -= lr * (g * x[i]); W[k][i] *= 1 - lr * l2; } } } }
    return { logits, W };
  }
  // ---------- small dense neural model: averaged word embeddings + linear layer, trained end to end ----------
  function trainDense(D, Y, V, K, r, dim = 16, epochs = 30, lr = 0.3) {
    const nV = V.words.length, E = Array.from({ length: nV }, () => Float64Array.from({ length: dim }, () => (r() - 0.5) * 0.2)), W = Array.from({ length: K }, () => Float64Array.from({ length: dim }, () => (r() - 0.5) * 0.2)), b = new Float64Array(K);
    const ids = (d) => tok(d.text).map((w) => V.idx[w]).filter((i) => i !== undefined);
    const fwd = (id) => { const h = new Float64Array(dim); for (const i of id) for (let j = 0; j < dim; j++) h[j] += E[i][j] / (id.length || 1); return { h, z: Array.from({ length: K }, (_, k) => { let z = b[k]; for (let j = 0; j < dim; j++) z += W[k][j] * h[j]; return z; }) }; };
    const I = D.map(ids), order = D.map((_, i) => i);
    for (let e = 0; e < epochs; e++) { for (let i = order.length - 1; i > 0; i--) { const t = Math.floor(r() * (i + 1)); [order[i], order[t]] = [order[t], order[i]]; }
      for (const n of order) { const id = I[n]; if (!id.length) continue; const { h, z } = fwd(id), p = softmax(z); const gh = new Float64Array(dim);
        for (let k = 0; k < K; k++) { const g = p[k] - (k === Y[n] ? 1 : 0); b[k] -= lr * g; for (let j = 0; j < dim; j++) { gh[j] += g * W[k][j]; W[k][j] -= lr * g * h[j]; } }
        for (const i of id) for (let j = 0; j < dim; j++) E[i][j] -= (lr * gh[j]) / id.length; } }
    return { logits: (d) => fwd(ids(d)).z, dim, nV };
  }

  // ---------- metrics ----------
  function fitTau(L, Y) { let best = 1, bn = Infinity; for (let i = 0; i < 60; i++) { const tau = Math.exp(Math.log(0.05) + (i / 59) * Math.log(400)); let nll = 0; L.forEach((z, n) => (nll -= Math.log(softmax(z, tau)[Y[n]] + 1e-12))); if (nll < bn) { bn = nll; best = tau; } } return best; }
  function metrics(L, Y, K, tau) {
    const P = L.map((z) => softmax(z, tau)); let ok = 0; const tp = Array(K).fill(0), fp = Array(K).fill(0), fn = Array(K).fill(0); const bins = Array.from({ length: 10 }, () => ({ n: 0, c: 0, a: 0 }));
    P.forEach((p, n) => { const yh = p.indexOf(Math.max(...p)); if (yh === Y[n]) { ok++; tp[yh]++; } else { fp[yh]++; fn[Y[n]]++; } const b = bins[Math.min(9, Math.floor(p[yh] * 10))]; b.n++; b.c += p[yh]; b.a += yh === Y[n] ? 1 : 0; });
    const f1 = tp.map((t, k) => (t ? (2 * t) / (2 * t + fp[k] + fn[k]) : 0)); const ece = bins.reduce((s, b) => s + (b.n ? (b.n / P.length) * Math.abs(b.a / b.n - b.c / b.n) : 0), 0);
    return { acc: ok / Y.length, f1: f1.reduce((a, b) => a + b, 0) / K, ece };
  }

  function bench(setKey, seed) {
    const set = SETS[setKey], r = rng(seed * 7919 + (setKey === "health" ? 1 : 2)), K = Object.keys(set.classes).length;
    const train = makeDocs(set, 360, r, false), val = makeDocs(set, 120, r, false), test = makeDocs(set, 200, r, false), shift = makeDocs(set, 200, r, true);
    const V = vocab(train, 150), Y = (ds) => ds.map((d) => d.y);
    const models = [];
    const run = (name, kind, trainFn, featurize, sizeOps) => {
      const t0 = performance.now(); const m = trainFn(); const trainMs = performance.now() - t0;
      const lg = (ds) => ds.map((d) => m.logits(featurize(d)));
      const tau = fitTau(lg(val), Y(val));
      const t1 = performance.now(); const Lt = lg(test), Ls = lg(shift); const inferUs = ((performance.now() - t1) * 1000) / (test.length + shift.length);
      models.push({ name, kind, trainMs, inferUs, tau, test: metrics(Lt, Y(test), K, tau), shift: metrics(Ls, Y(shift), K, tau), ...sizeOps(m), m });
    };
    const Xb = train.map((d) => binary(V, d));
    run("Tsetlin machine (clause voting)", "tm", () => trainTM(Xb, Y(train), K, rng(seed), { clauses: 40, states: 100, T: 10, s: 3, epochs: 30 }), (d) => binary(V, d),
      (m) => { let inc = 0; m.st.forEach((cl) => cl.forEach((a) => a.forEach((v) => (inc += v > m.N ? 1 : 0)))); return { bytes: Math.ceil((K * m.C * 2 * m.F) / 8), ops: `${inc} literal checks (bit operations), no multiplications` }; });
    const Xt = train.map((d) => tfidf(V, d));
    run("TF-IDF + logistic regression", "lr", () => trainLR(Xt, Y(train), K, rng(seed + 1)), (d) => tfidf(V, d), () => ({ bytes: (K * V.words.length + V.words.length + K) * 4, ops: `about ${K * 9} float multiply-adds (${K} classes x words present)` }));
    run("Small dense neural model (stand-in)", "nn", () => trainDense(train, Y(train), V, K, rng(seed + 2)), (d) => d, (m) => ({ bytes: (m.nV * m.dim + m.dim * K + K) * 4, ops: `about ${9 * m.dim + m.dim * K} float multiply-adds` }));
    // readable clauses: positive clauses that fire most often on their own class in training
    const tm = models[0].m, clauses = Object.keys(set.classes).map((cname, k) => {
      const scored = []; for (let j = 0; j < tm.C; j += 2) { const a = tm.st[k][j]; let hits = 0, other = 0; Xb.forEach((x, n) => { if (tm.out(a, x, false)) { if (train[n].y === k) hits++; else other++; } }); scored.push({ a, hits, other }); }
      const seen = new Set(); return { cname, top: scored.sort((p, q) => q.hits - 2 * q.other - (p.hits - 2 * p.other)).map(({ a, hits, other }) => { const pos = [], neg = []; for (let l = 0; l < 2 * tm.F; l++) if (a[l] > tm.N) (l < tm.F ? pos : neg).push(V.words[l % tm.F]); return { pos, neg, hits, other, sig: pos.join() + "|" + neg.join() }; }).filter((c) => c.hits > 0 && !seen.has(c.sig) && seen.add(c.sig)).slice(0, 3) };
    });
    return { set, models, clauses, sample: { test: test.slice(0, 3), shift: shift.slice(0, 3), names: Object.keys(set.classes) }, V, n: { train: train.length, val: val.length, test: test.length, shift: shift.length } };
  }

  function chart(models) {
    const W = 560, H = 190, L = 210, bw = 13; let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Accuracy in-source and shifted">`;
    const x = (v) => L + v * (W - L - 50);
    for (let g = 0; g <= 4; g++) { const v = g / 4; s += `<line x1="${x(v)}" x2="${x(v)}" y1="8" y2="${H - 22}" stroke="#ecebe5"/><text x="${x(v)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#5d6170">${v * 100}%</text>`; }
    models.forEach((m, i) => { const y = 18 + i * 52; s += `<text x="${L - 8}" y="${y + 14}" font-size="12" text-anchor="end" fill="#17181c">${esc(m.name.replace(" (stand-in)", "*"))}</text>`;
      s += `<rect x="${L}" y="${y}" width="${x(m.test.acc) - L}" height="${bw}" fill="#2f5bea"/><text x="${x(m.test.acc) + 4}" y="${y + 11}" font-size="11" fill="#17181c">${(100 * m.test.acc).toFixed(1)}%</text>`;
      s += `<rect x="${L}" y="${y + bw + 3}" width="${x(m.shift.acc) - L}" height="${bw}" fill="#c08a2c"/><text x="${x(m.shift.acc) + 4}" y="${y + 2 * bw + 1}" font-size="11" fill="#17181c">${(100 * m.shift.acc).toFixed(1)}%</text>`; });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:8px;background:#2f5bea"></span> same source as training</span><span><span style="display:inline-block;width:12px;height:8px;background:#c08a2c"></span> different source (shifted)</span></div>`;
  }
  const cache = {};
  function render() {
    const setKey = document.getElementById("az-set").value, seed = +document.getElementById("az-seed").value, k = setKey + seed;
    const B = cache[k] || (cache[k] = bench(setKey, seed));
    document.getElementById("az-info").innerHTML = `${esc(B.set.name)}: ${B.sample.names.length} classes (${B.sample.names.join(", ")}). ${B.n.train} training, ${B.n.val} validation (used only to fit each model's calibration temperature), ${B.n.test} test from the same source, ${B.n.shift} test from a shifted source. Vocabulary: the ${B.V.words.length} most common training words. Seed ${seed}.`;
    document.getElementById("az-chart").innerHTML = chart(B.models);
    const pct = (v) => (100 * v).toFixed(1) + "%";
    document.getElementById("az-table").innerHTML = `<div class="tablewrap"><table><tr><th>Model</th><th>Accuracy</th><th>Macro F1</th><th>ECE</th><th>Shifted accuracy</th><th>Drop</th><th>Shifted ECE</th><th>Train (ms, this CPU)</th><th>Inference (µs/doc)</th><th>Model size</th><th>Work per prediction</th></tr>${B.models.map((m) => `<tr><td>${esc(m.name)}</td><td class="mono">${pct(m.test.acc)}</td><td class="mono">${m.test.f1.toFixed(3)}</td><td class="mono">${m.test.ece.toFixed(3)}</td><td class="mono">${pct(m.shift.acc)}</td><td class="mono"><span class="pill ${m.test.acc - m.shift.acc > 0.15 ? "bad" : "warn"}">-${(100 * (m.test.acc - m.shift.acc)).toFixed(1)} pts</span></td><td class="mono">${m.shift.ece.toFixed(3)}</td><td class="mono">${m.trainMs.toFixed(0)}</td><td class="mono">${m.inferUs.toFixed(1)}</td><td class="mono">${(m.bytes / 1024).toFixed(1)} KB</td><td class="small">${esc(m.ops)}</td></tr>`).join("")}
      <tr class="note"><td>Fine-tuned small transformer</td><td colspan="10" class="small">Not run on this page: it needs a PyTorch or ONNX runtime and a pretrained checkpoint. The full benchmark adds it with the same splits, seeds and metrics.</td></tr></table></div>
      <div class="note small" style="margin-top:6px">ECE: expected calibration error over 10 confidence bins, after temperature scaling fitted on the validation split (lower is better). Timings are measured live and change from run to run. * The dense model is a stand-in for a learned representation, not a transformer.</div>`;
    document.getElementById("az-clauses").innerHTML = `<div class="grid2">${B.clauses.map((c) => `<div class="card" style="padding:12px"><div class="label">${esc(c.cname)}</div>${c.top.map((t) => `<div class="small mono" style="margin:4px 0">IF ${t.pos.length ? t.pos.map((w) => `‘${esc(w)}’`).join(" AND ") : "(no word required)"}${t.neg.length ? ` AND NOT ${t.neg.slice(0, 4).map((w) => `‘${esc(w)}’`).join(" AND NOT ")}${t.neg.length > 4 ? ` (+${t.neg.length - 4} more NOT)` : ""}` : ""}</div><div class="note small">fires on ${t.hits} ${esc(c.cname)} training texts and ${t.other} other${t.other === 1 ? "" : "s"}</div>`).join("")}</div>`).join("")}</div>`;
    const ex = (d) => `<div class="small mono" style="margin:3px 0">[${esc(B.sample.names[d.y])}] ${esc(d.text)}</div>`;
    document.getElementById("az-samples").innerHTML = `<div class="grid2"><div><div class="label">Same source as training</div>${B.sample.test.map(ex).join("")}</div><div><div class="label">Shifted source</div>${B.sample.shift.map(ex).join("")}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["az-set", "az-seed"].forEach((id) => (document.getElementById(id).oninput = render)); render(); });
})();
