/* External cohort benchmark (demo). Synthetic microbiome studies with batch effects and one study-specific
   artefact; a model scored inside each study (cross-validation) and on studies it never saw (leave-one-study-out).
   Plus a small checker for model predictions against a source-linked drug-microbe table.
   Everything runs in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const TAXA = 40, SIGNAL = [0, 1, 2];
  const STUDIES = [
    { id: "S1", place: "Study 1 · Germany", n: 140, artefact: true },
    { id: "S2", place: "Study 2 · China", n: 120 },
    { id: "S3", place: "Study 3 · USA", n: 110 },
    { id: "S4", place: "Study 4 · Japan", n: 100 },
    { id: "S5", place: "Study 5 · Italy", n: 90 },
  ];
  // Log abundances from a normal model, then CLR. Taxon 0-2 carry a weak signal shared by every study. Each study also has
  // three taxa of its own that differ between cases and controls only there (diet, medication, sequencing: confounders
  // that look like biology inside one study). In S1 the cases were sequenced on a different run, which shifts taxa 10-14.
  function makeData(strength, seed) {
    const r = rng(seed); const rows = [];
    const base = Array.from({ length: TAXA }, () => gauss(r));
    STUDIES.forEach((st, si) => {
      const batch = Array.from({ length: TAXA }, () => gauss(r) * 0.9);
      const own = [20 + 3 * si, 21 + 3 * si, 22 + 3 * si], ownSign = [1, -1, si % 2 ? 1 : -1]; // mixed directions, so they don't move the CLR centre much
      for (let i = 0; i < st.n; i++) {
        const y = r() < 0.5 ? 1 : 0, sgn = y ? 1 : -1;
        const logA = base.map((b, j) => b + batch[j] + gauss(r) +
          (SIGNAL.includes(j) ? sgn * strength * (j === 0 ? 0.7 : 0.4) : 0) +
          (own.includes(j) ? sgn * 0.9 * ownSign[own.indexOf(j)] : 0) +
          (st.artefact && y && j >= 10 && j < 15 ? 1.6 : 0));
        const m = logA.reduce((a, b) => a + b, 0) / TAXA;
        rows.push({ s: st.id, y, x: logA.map((v) => v - m) });
      }
    });
    return rows;
  }
  function standardize(train, test) {
    const mu = Array(TAXA).fill(0), sd = Array(TAXA).fill(0);
    train.forEach((r) => r.x.forEach((v, j) => (mu[j] += v / train.length)));
    train.forEach((r) => r.x.forEach((v, j) => (sd[j] += (v - mu[j]) ** 2 / train.length)));
    const f = (r) => r.x.map((v, j) => (v - mu[j]) / (Math.sqrt(sd[j]) + 1e-9));
    return [train.map(f), test.map(f)];
  }
  function perStudy(rows) { // z-score each taxon within each study (a common batch correction)
    const out = [];
    for (const st of STUDIES) { const g = rows.filter((r) => r.s === st.id); const [z] = standardize(g, []); g.forEach((r, i) => out.push({ ...r, x: z[i] })); }
    return out;
  }
  function fit(X, y, l2 = 0.05, it = 250, lr = 0.3) {
    const d = X[0].length; const w = Array(d).fill(0); let b = 0;
    for (let k = 0; k < it; k++) {
      const g = Array(d).fill(0); let gb = 0;
      for (let i = 0; i < X.length; i++) { let z = b; for (let j = 0; j < d; j++) z += w[j] * X[i][j]; const p = 1 / (1 + Math.exp(-z)); const e = p - y[i]; gb += e; for (let j = 0; j < d; j++) g[j] += e * X[i][j]; }
      for (let j = 0; j < d; j++) w[j] -= lr * (g[j] / X.length + l2 * w[j]); b -= lr * gb / X.length;
    }
    return (x) => x.reduce((s, v, j) => s + v * w[j], b);
  }
  function auc(scores, y) {
    const pos = scores.filter((_, i) => y[i]), neg = scores.filter((_, i) => !y[i]); let c = 0;
    for (const p of pos) for (const n of neg) c += p > n ? 1 : p === n ? 0.5 : 0;
    return c / (pos.length * neg.length);
  }
  function run(strength, correct) {
    let rows = makeData(strength, 2026); if (correct) rows = perStudy(rows);
    const res = [];
    for (const st of STUDIES) {
      const g = rows.filter((r) => r.s === st.id);
      // internal: 5-fold CV inside the study
      const sc = Array(g.length);
      for (let f = 0; f < 5; f++) {
        const tr = g.filter((_, i) => i % 5 !== f), te = g.filter((_, i) => i % 5 === f);
        const [Xtr, Xte] = standardize(tr, te); const m = fit(Xtr, tr.map((r) => r.y));
        let k = 0; g.forEach((_, i) => { if (i % 5 === f) sc[i] = m(Xte[k++]); });
      }
      const internal = auc(sc, g.map((r) => r.y));
      // external: train on all other studies, test on this one
      const tr = rows.filter((r) => r.s !== st.id); const [Xtr, Xte] = standardize(tr, g);
      const m = fit(Xtr, tr.map((r) => r.y)); const external = auc(Xte.map(m), g.map((r) => r.y));
      res.push({ st, internal, external });
    }
    return res;
  }
  function draw() {
    const strength = +document.getElementById("an-s").value, correct = document.getElementById("an-c").checked;
    document.getElementById("an-sv").textContent = strength.toFixed(2);
    const res = run(strength, correct);
    const mi = res.reduce((a, r) => a + r.internal, 0) / res.length, me = res.reduce((a, r) => a + r.external, 0) / res.length;
    document.getElementById("an-out").innerHTML = `<div class="grid3" style="margin-top:14px">
      <div class="card"><div class="label">Mean AUC inside each study</div><div class="stat">${mi.toFixed(3)}</div><div class="note">5-fold cross-validation, one study at a time.</div></div>
      <div class="card"><div class="label">Mean AUC on unseen studies</div><div class="stat">${me.toFixed(3)}</div><div class="note">Trained on the other four studies.</div></div>
      <div class="card"><div class="label">Gap</div><div class="stat" style="color:${mi - me > 0.05 ? "var(--bad)" : "var(--good)"}">${(mi - me).toFixed(3)}</div><div class="note">What a single-study result would overstate.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Held-out cohort</th><th>AUC inside the study</th><th>AUC trained elsewhere</th><th>Gap</th></tr>
      ${res.map((r) => `<tr><td>${esc(r.st.place)}${r.st.artefact ? ' <span class="pill warn">cases on a different sequencing run</span>' : ""}</td><td class="mono">${r.internal.toFixed(3)}</td><td class="mono">${r.external.toFixed(3)}</td><td><span class="pill ${r.internal - r.external > 0.05 ? "bad" : "good"}">${(r.internal - r.external).toFixed(3)}</span></td></tr>`).join("")}</table></div>`;
  }

  // Evidence table checker. Rows are landmark, well-known findings, cited by first author, journal and year.
  const TABLE = [
    { drug: "digoxin", microbe: "Eggerthella lenta", effect: "inactivates", source: "Haiser et al., Science, 2013" },
    { drug: "levodopa", microbe: "Enterococcus faecalis", effect: "metabolizes, lowers availability", source: "Maini Rekdal et al., Science, 2019" },
    { drug: "irinotecan (SN-38G)", microbe: "bacterial β-glucuronidases", effect: "reactivates, raises gut toxicity", source: "Wallace et al., Science, 2010" },
  ];
  const PRED = "drug,microbe,predicted_effect\ndigoxin,Eggerthella lenta,inactivates\nlevodopa,Enterococcus faecalis,no effect\nirinotecan (SN-38G),bacterial β-glucuronidases,reactivates\nmetformin,Akkermansia muciniphila,increases";
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9β]+/g, " ").trim();
  const agree = (a, b) => { const A = norm(a), B = norm(b); if (/no effect|none/.test(B)) return false; return A.split(" ").some((w) => w.length > 5 && B.includes(w.slice(0, 6))); };
  function check() {
    const lines = document.getElementById("an-pred").value.trim().split(/\n/).slice(1).map((l) => l.split(","));
    const out = lines.map(([d, m, e]) => {
      const row = TABLE.find((t) => norm(t.drug) === norm(d || "") && norm(t.microbe) === norm(m || ""));
      if (!row) return `<tr><td>${esc(d)}</td><td>${esc(m)}</td><td>${esc(e)}</td><td><span class="pill warn">not in table</span></td><td class="note">needs a source before it counts</td></tr>`;
      const ok = agree(row.effect, e || "");
      return `<tr><td>${esc(d)}</td><td><i>${esc(m)}</i></td><td>${esc(e)}</td><td><span class="pill ${ok ? "good" : "bad"}">${ok ? "agrees" : "disagrees"}</span></td><td class="small">${esc(row.effect)} · ${esc(row.source)}</td></tr>`;
    });
    document.getElementById("an-ev").innerHTML = `<div class="tablewrap"><table><tr><th>Drug</th><th>Microbe</th><th>Model says</th><th>Check</th><th>Table says</th></tr>${out.join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["an-s", "an-c"].forEach((id) => (document.getElementById(id).onchange = draw)); document.getElementById("an-s").oninput = () => (document.getElementById("an-sv").textContent = (+document.getElementById("an-s").value).toFixed(2));
    draw(); document.getElementById("an-pred").value = PRED; document.getElementById("an-chk").onclick = check; check();
  });
})();
