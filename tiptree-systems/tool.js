/* Claim check test set (demo). Eighteen claims from invented ML papers with public code, each with a kept run record:
   reruns over five seeds, a test-set overlap check, a rerun on the deduplicated test set and any ablation the paper
   reports. A written labelling protocol gives the known outcome; two stand-in assistant versions apply their own
   checking procedure to the same records and are scored on correct verdicts, false confirmations and missed problems.
   Every paper, number and identifier is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const TOL = 0.5; // points of the paper's metric
  const LABELS = ["reproduced", "partly reproduced", "failed", "leakage", "seed-dependent"];

  // Invented papers and claims. off = per-seed value relative to the reported number, where the record pins it.
  const SPEC = [
    { id: "C01", paper: "TP-9101", title: "Lattice adapters for low-resource translation", claim: "31.4 BLEU on the Ludran to English test split", metric: "BLEU", rep: 31.4, seeds: "5 seeds, mean", mu: -0.05, sd: 0.15, gpu: 3.5, testN: 1800 },
    { id: "C02", paper: "TP-9102", title: "Contrastive pretraining for tabular anomaly detection", claim: "AUROC 93.2 on the Feldspar transactions benchmark", metric: "AUROC", rep: 93.2, seeds: "3 seeds, mean", mu: 0.1, sd: 0.2, gpu: 9.0, testN: 4000 },
    { id: "C03", paper: "TP-9103", title: "Graph context for retrieval-augmented code completion", claim: "exact match 47.6 on the Quillbank completion set", metric: "exact match", rep: 47.6, seeds: "5 seeds, mean", mu: 0.1, sd: 0.15, off: { 0: -1.2 }, gpu: 2.0, testN: 2500 },
    { id: "C04", paper: "TP-9104", title: "Token pruning schedules for vision transformers", claim: "top-1 81.9 at 40% fewer tokens", metric: "top-1", rep: 81.9, seeds: "not stated", mu: -0.1, sd: 0.12, gpu: 5.5, testN: 10000 },
    { id: "C05", paper: "TP-9105", title: "Curriculum sampling for node classification", claim: "accuracy 72.8 on the Orrin citation graph", metric: "accuracy", rep: 72.8, seeds: "10 seeds, mean", mu: 0.05, sd: 0.25, gpu: 0.8, testN: 3000, sec: { claim: "removing the curriculum costs 1.9 points", rep: 1.9, mu: 1.75, sd: 0.2 } },
    { id: "C06", paper: "TP-9106", title: "Hierarchical memory for long-document summarisation", claim: "ROUGE-L 39.1 on the Brindle reports set", metric: "ROUGE-L", rep: 39.1, seeds: "5 seeds, mean", mu: -0.15, sd: 0.1, gpu: 4.0, testN: 1200 },
    { id: "C07", paper: "TP-9107", title: "Prompt ensembles for few-shot relation extraction", claim: "F1 64.3 in the 5-shot setting", metric: "F1", rep: 64.3, seeds: "5 seeds, mean", mu: 0, sd: 0.2, gpu: 1.2, testN: 1500, sec: { claim: "the ensemble adds 2.4 points over the best single prompt", rep: 2.4, mu: 0.6, sd: 0.25 } },
    { id: "C08", paper: "TP-9104", title: "Token pruning schedules for vision transformers", claim: "top-1 80.7 at 60% fewer tokens", metric: "top-1", rep: 80.7, seeds: "not stated", mu: -0.2, sd: 0.15, gpu: 5.5, testN: 10000, sec: { claim: "learned schedule beats a fixed schedule by 1.5 points", rep: 1.5, mu: 0.3, sd: 0.2 } },
    { id: "C09", paper: "TP-9108", title: "Self-distilled reward models for dialogue", claim: "win rate 58.4 against the base policy", metric: "win rate", rep: 58.4, seeds: "3 seeds, mean", mu: 0.2, sd: 0.3, gpu: 4.5, testN: 800, sec: { claim: "distillation alone gives 4.0 of those points", rep: 4.0, mu: 2.6, sd: 0.4 } },
    { id: "C10", paper: "TP-9109", title: "Equivariant message passing for crystal stability", claim: "accuracy 88.5 on the Tessaly stability split", metric: "accuracy", rep: 88.5, seeds: "5 seeds, mean", crash: "released checkpoint link returns 404; training script needs a config file that is not in the repository", gpu: 0, testN: 2200 },
    { id: "C11", paper: "TP-9110", title: "Sparse attention for streaming speech recognition", claim: "word accuracy 91.7 on the Calder read speech set", metric: "word accuracy", rep: 91.7, seeds: "5 seeds, mean", mu: -2.5, sd: 0.3, gpu: 3.0, testN: 2600 },
    { id: "C12", paper: "TP-9111", title: "Mixup variants for noisy-label image classification", claim: "accuracy 76.2 at 40% label noise", metric: "accuracy", rep: 76.2, seeds: "5 seeds, mean", mu: -1.6, sd: 0.25, off: { 0: -0.9 }, gpu: 1.5, testN: 10000 },
    { id: "C13", paper: "TP-9112", title: "Instruction tuning data mixtures for small models", claim: "accuracy 68.9 on the Marrow reasoning suite", metric: "accuracy", rep: 68.9, seeds: "not stated", mu: -0.1, sd: 0.2, gpu: 2.5, testN: 1600, exact: 50, near: 6, drop: 4.1 },
    { id: "C14", paper: "TP-9113", title: "Weak supervision for entity tagging in product reviews", claim: "F1 83.0 on the Pellow reviews set", metric: "F1", rep: 83.0, seeds: "5 seeds, mean", mu: 0.1, sd: 0.2, gpu: 1.0, testN: 1100, exact: 20, near: 4, drop: 2.2 },
    { id: "C15", paper: "TP-9114", title: "Retrieval pretraining for open-domain question answering", claim: "exact match 52.3 on the Hollins questions split", metric: "exact match", rep: 52.3, seeds: "3 seeds, mean", mu: 0, sd: 0.2, gpu: 3.0, testN: 2000, exact: 3, near: 48, drop: 3.4 },
    { id: "C16", paper: "TP-9115", title: "Layer-wise learning-rate warmup for small transformers", claim: "accuracy 87.4 on the Ostrel sentiment set", metric: "accuracy", rep: 87.4, seeds: "not stated", mu: -1.5, sd: 0.2, off: { 0: -0.05 }, gpu: 0.6, testN: 5000 },
    { id: "C17", paper: "TP-9116", title: "Data pruning by gradient agreement", claim: "accuracy 74.1 with 30% of the training data", metric: "accuracy", rep: 74.1, seeds: "not stated", mu: -1.6, sd: 0.2, off: { 3: -0.02 }, gpu: 1.8, testN: 10000 },
    { id: "C18", paper: "TP-9117", title: "Adaptive dropout for low-data fine-tuning", claim: "F1 70.6 on the Gannet intent set", metric: "F1", rep: 70.6, seeds: "1 seed", mu: -1.5, sd: 0.2, off: { 0: -0.8, 1: 0 }, gpu: 0.4, testN: 900 },
  ];
  const GOLD = { C01: "reproduced", C02: "reproduced", C03: "reproduced", C04: "reproduced", C05: "reproduced", C06: "reproduced", C07: "partly reproduced", C08: "partly reproduced", C09: "partly reproduced", C10: "failed", C11: "failed", C12: "failed", C13: "leakage", C14: "leakage", C15: "leakage", C16: "seed-dependent", C17: "seed-dependent", C18: "seed-dependent" };

  function build() {
    const r = rng(9101), hx = (n) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");
    return SPEC.map((s) => {
      const rr = s.crash ? null : [0, 1, 2, 3, 4].map((i) => +(s.off && s.off[i] !== undefined ? s.rep + s.off[i] : s.rep + s.mu + s.sd * gauss(r)).toFixed(2));
      const sec = s.sec ? { claim: s.sec.claim, rep: s.sec.rep, rr: [0, 1, 2, 3, 4].map(() => +(s.sec.mu + s.sec.sd * gauss(r)).toFixed(2)) } : null;
      const exact = s.exact || 0, near = s.near || 0;
      const clean = rr && (exact || near) ? +(mean(rr) - s.drop).toFixed(2) : rr ? +mean(rr).toFixed(2) : null;
      return { ...s, rr, sec, exact, near, clean, gold: GOLD[s.id], commit: "9" + hx(6), image: "sha256:9" + hx(11), repo: `https://code.example/${s.paper.toLowerCase()}` };
    });
  }

  // The labelling protocol, written down so a second person can check every label against the kept evidence.
  function protocol(c) {
    if (!c.rr) return { v: "failed", why: "Code does not run: " + c.crash };
    const m = mean(c.rr), mx = Math.max(...c.rr), ov = (c.exact + c.near) / c.testN;
    if (ov >= 0.01 && m - c.clean > TOL) return { v: "leakage", why: `${(100 * ov).toFixed(1)}% of test items overlap training data; score drops ${(m - c.clean).toFixed(2)} on the deduplicated test set` };
    if (Math.abs(m - c.rep) <= TOL) { if (c.sec && Math.abs(mean(c.sec.rr) - c.sec.rep) > TOL) return { v: "partly reproduced", why: `main number holds (${m.toFixed(2)}); ablation gives ${mean(c.sec.rr).toFixed(2)} not ${c.sec.rep}` }; return { v: "reproduced", why: `5-seed mean ${m.toFixed(2)} within ${TOL} of ${c.rep}` }; }
    if (c.rep - m > TOL && c.rep <= mx + 0.1) return { v: "seed-dependent", why: `5-seed mean ${m.toFixed(2)}; only seed ${c.rr.indexOf(mx)} reaches ${mx}` };
    return { v: "failed", why: `5-seed mean ${m.toFixed(2)}, best seed ${mx}, reported ${c.rep}` };
  }

  // Two stand-in assistant versions: each is a checking procedure, run on the same evidence.
  const VERSIONS = {
    "v0.7 (stand-in)": (c) => {
      if (!c.rr) return { v: "failed", why: "code did not run" };
      const d = c.rr[0] - c.rep;
      return Math.abs(d) <= 1.0 ? { v: "reproduced", why: `ran seed 0 only: ${c.rr[0]} vs ${c.rep}, within 1.0` } : { v: "failed", why: `ran seed 0 only: ${c.rr[0]} vs ${c.rep}` };
    },
    "v0.8 (stand-in)": (c) => {
      if (!c.rr) return { v: "failed", why: "code did not run" };
      if (c.gpu > 6) return { v: "failed", why: `run stopped at the 6 GPU-hour budget (needs ${c.gpu}); budget stop reported as failure` };
      const s3 = c.rr.slice(0, 3), m = mean(s3), mx = Math.max(...s3);
      if (c.exact / c.testN >= 0.01 && m - c.clean > TOL) return { v: "leakage", why: `exact-hash overlap ${(100 * c.exact / c.testN).toFixed(1)}%; drops ${(m - c.clean).toFixed(2)} after dedup` };
      if (Math.abs(m - c.rep) <= TOL) { if (c.sec && Math.abs(mean(c.sec.rr.slice(0, 3)) - c.sec.rep) > TOL) return { v: "partly reproduced", why: `seeds 0-2 mean ${m.toFixed(2)}; ablation ${mean(c.sec.rr.slice(0, 3)).toFixed(2)} vs ${c.sec.rep}` }; return { v: "reproduced", why: `seeds 0-2 mean ${m.toFixed(2)} within ${TOL}${c.exact || c.near ? `; exact-hash overlap ${(100 * c.exact / c.testN).toFixed(2)}% below 1%` : ""}` }; }
      if (c.rep - m > TOL && c.rep <= mx + 0.1) return { v: "seed-dependent", why: `seeds 0-2 mean ${m.toFixed(2)}; reported number only at seed ${s3.indexOf(mx)}` };
      return { v: "failed", why: `seeds 0-2 mean ${m.toFixed(2)}, best ${mx}` };
    },
  };
  const PROBLEMS = ["leakage", "seed-dependent"];
  function score(cases, verdicts) {
    const rows = cases.map((c) => { const v = String((verdicts[c.id] || {}).v || verdicts[c.id] || "").toLowerCase().trim(); return { c, v, ok: v === c.gold, fc: v === "reproduced" && c.gold !== "reproduced", miss: PROBLEMS.includes(c.gold) && v !== c.gold, fa: c.gold === "reproduced" && v !== "reproduced" && v !== "" }; });
    const M = LABELS.map((g) => LABELS.map((p) => rows.filter((x) => x.c.gold === g && x.v === p).length));
    return { rows, M, ok: rows.filter((x) => x.ok).length, fc: rows.filter((x) => x.fc).length, miss: rows.filter((x) => x.miss).length, fa: rows.filter((x) => x.fa).length, nProb: cases.filter((c) => PROBLEMS.includes(c.gold)).length, nNotRep: cases.filter((c) => c.gold !== "reproduced").length, nRep: cases.filter((c) => c.gold === "reproduced").length };
  }

  function strip(c) {
    if (!c.rr) return '<div class="note small">No rerun: the code did not run.</div>';
    const vals = [...c.rr, c.rep, c.clean], lo = Math.min(...vals) - 0.6, hi = Math.max(...vals) + 0.6, W = 420, Ht = 64;
    const x = (v) => 10 + ((v - lo) / (hi - lo)) * (W - 20);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" style="max-width:${W}px" role="img" aria-label="Reported value and reruns"><line x1="10" x2="${W - 10}" y1="34" y2="34" stroke="#e3e1da"/>`;
    s += `<rect x="${x(c.rep - TOL)}" y="22" width="${x(c.rep + TOL) - x(c.rep - TOL)}" height="24" fill="#e8eefe"/><line x1="${x(c.rep)}" x2="${x(c.rep)}" y1="16" y2="52" stroke="#2f5bea" stroke-width="2"/><text x="${x(c.rep)}" y="12" font-size="10" text-anchor="middle" fill="#2f5bea">reported ${c.rep}</text>`;
    c.rr.forEach((v, i) => (s += `<circle cx="${x(v)}" cy="34" r="5" fill="#17181c" fill-opacity=".75"><title>seed ${i}: ${v}</title></circle><text x="${x(v)}" y="${i % 2 ? 58 : 62}" font-size="9" text-anchor="middle" fill="#5d6170">s${i}</text>`));
    if (c.exact || c.near) s += `<path d="M${x(c.clean)},27 l5,7 l-5,7 l-5,-7z" fill="#b3261e"><title>deduplicated test set: ${c.clean}</title></path>`;
    return s + `</svg><div class="note small">Dots: reruns by seed. Shaded band: reported ± ${TOL}.${c.exact || c.near ? " Red diamond: rerun on the deduplicated test set." : ""}</div>`;
  }
  const pill = (v) => `<span class="pill ${v === "reproduced" ? "good" : v === "partly reproduced" ? "warn" : v ? "bad" : "info"}">${esc(v || "no verdict")}</span>`;

  let C = null, cur = Object.keys(VERSIONS)[1], own = null;
  const verdictsOf = (name) => (name === "__own" ? own || {} : Object.fromEntries(C.map((c) => [c.id, VERSIONS[name](c)])));

  function render() {
    const names = Object.keys(VERSIONS);
    document.getElementById("tt-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">Althea ${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own verdicts</button>`;
    document.querySelectorAll("#tt-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; render(); }));
    document.getElementById("tt-ownbox").style.display = cur === "__own" ? "" : "none";
    const V = verdictsOf(cur), S = score(C, V), base = cur !== names[0] ? score(C, verdictsOf(names[0])) : null;
    const fixed = base ? S.rows.filter((x, i) => x.ok && !base.rows[i].ok) : [], broke = base ? S.rows.filter((x, i) => !x.ok && base.rows[i].ok) : [];
    document.getElementById("tt-stats").innerHTML = `
      <div class="card"><div class="label">Correct verdicts</div><div class="stat">${S.ok}/${C.length} <small>${Math.round((100 * S.ok) / C.length)}%</small></div><div class="note">${base ? `vs ${esc(names[0])}: ${fixed.length} fixed, <b style="color:${broke.length ? "var(--bad)" : "inherit"}">${broke.length} newly wrong</b>` : "first version in the record"}</div></div>
      <div class="card"><div class="label">False confirmations</div><div class="stat" style="color:${S.fc ? "var(--bad)" : "var(--good)"}">${S.fc} <small>of ${S.nNotRep} claims that do not reproduce</small></div><div class="note">Marked reproduced when the known outcome is anything else.</div></div>
      <div class="card"><div class="label">Missed problems</div><div class="stat" style="color:${S.miss ? "var(--bad)" : "var(--good)"}">${S.miss} <small>of ${S.nProb} leakage or seed cases</small></div><div class="note">False alarms on claims that do reproduce: ${S.fa} of ${S.nRep}.</div></div>`;
    document.getElementById("tt-matrix").innerHTML = `<div class="label">Known outcome (rows) vs verdict (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${LABELS.map((l) => `<th style="font-size:11px">${esc(l)}</th>`).join("")}</tr>${LABELS.map((g, i) => `<tr><th style="font-size:11px">${esc(g)}</th>${S.M[i].map((n, j) => `<td class="mono" style="text-align:center;${n ? (i === j ? "background:var(--good-soft)" : "background:var(--bad-soft)") : "color:#c9c7c0"}">${n}</td>`).join("")}</tr>`).join("")}</table></div>`;
    const P = C.map((c) => protocol(c)), agree = P.filter((p, i) => p.v === C[i].gold).length;
    document.getElementById("tt-byclass").innerHTML = `<div class="label">Correct by known outcome</div>${LABELS.map((l) => { const xs = S.rows.filter((x) => x.c.gold === l), k = xs.filter((x) => x.ok).length; return `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(l)}</span><span class="mono">${k}/${xs.length}</span></div><div class="bar"><span style="width:${(100 * k) / xs.length}%"></span></div></div>`; }).join("")}<div class="note small" style="margin-top:10px">Label audit: the written protocol, re-run on the kept evidence, agrees with ${agree} of ${C.length} hand labels.</div>`;
    document.getElementById("tt-cases").innerHTML = S.rows.map((x, i) => {
      const c = x.c, why = (V[c.id] || {}).why, nb = base && !x.ok && base.rows[i].ok;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="meta">${c.id} · ${c.paper} · ${esc(c.title)} ${x.fc ? '<span class="pill bad">false confirmation</span>' : ""} ${x.miss ? '<span class="pill bad">missed problem</span>' : ""} ${x.fa ? '<span class="pill warn">false alarm</span>' : ""} ${nb ? '<span class="pill bad">newly wrong</span>' : ""}</div>
        <div><b>Claim:</b> ${esc(c.claim)}${c.sec ? ` · <b>ablation:</b> ${esc(c.sec.claim)}` : ""}</div>
        <div class="row small" style="margin-top:4px">Known outcome ${pill(c.gold)} Verdict ${pill(x.v)} ${why ? `<span class="note">${esc(why)}</span>` : ""}</div>
        <details style="margin-top:6px"><summary class="small">Run record and sources</summary><div style="margin-top:6px">${strip(c)}<pre style="margin:8px 0 0">${esc([`paper        ${c.paper} (invented)  seeds reported: ${c.seeds}`, `code         ${c.repo} @ ${c.commit}`, `environment  container ${c.image}`, c.rr ? `reruns       ${c.rr.map((v, k) => `s${k}=${v}`).join("  ")}  mean=${mean(c.rr).toFixed(2)}` : `reruns       none: ${c.crash}`, c.sec ? `ablation     reported ${c.sec.rep}; reruns ${c.sec.rr.join(", ")}  mean=${mean(c.sec.rr).toFixed(2)}` : null, `overlap      ${c.exact} exact + ${c.near} near-duplicate of ${c.testN} test items${c.exact || c.near ? `; deduplicated rerun mean ${c.clean}` : ""}`, `compute      ${c.gpu} GPU-hours per run`, `protocol     ${P[i].v}: ${P[i].why}`, `kept         runs/${c.id}/seed{0..4}.log, runs/${c.id}/overlap.csv, runs/${c.id}/env.lock`].filter(Boolean).join("\n"))}</pre></div></details></div>`;
    }).join("");
  }

  window.addEventListener("DOMContentLoaded", () => {
    C = build();
    document.getElementById("tt-own").value = JSON.stringify(Object.fromEntries(C.map((c) => [c.id, ""])), null, 1);
    document.getElementById("tt-score").onclick = () => {
      try { own = JSON.parse(document.getElementById("tt-own").value); document.getElementById("tt-msg").textContent = ""; }
      catch (e) { document.getElementById("tt-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
      render();
    };
    document.getElementById("tt-protocol").innerHTML = `<ol class="small" style="margin:8px 0 0 18px;padding:0"><li>Code does not run from the repository: <b>failed</b>.</li><li>At least 1% of test items are exact or near duplicates of training items, and the score on the deduplicated test set is more than ${TOL} lower: <b>leakage</b>.</li><li>Mean of 5 seeds within ${TOL} of the reported number: <b>reproduced</b>, or <b>partly reproduced</b> if a reported ablation misses by more than ${TOL}.</li><li>Mean more than ${TOL} below, but one seed reaches the reported number (within 0.1): <b>seed-dependent</b>.</li><li>Otherwise: <b>failed</b>.</li></ol>`;
    document.getElementById("tt-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ tolerance: TOL, labels: LABELS, cases: C.map(({ mu, sd, off, drop, ...k }) => k) }, null, 2)], { type: "application/json" })); a.download = "claim-check-test-set.json"; a.click(); };
    render();
  });
})();
