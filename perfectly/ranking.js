/* Candidate ranking test set (demo). Role briefs with hard requirements, synthetic candidates, a hand-made gold
   shortlist with reasons, and a scorer for any release's ranking: precision@5, NDCG@5, and hard-requirement misses.
   All people are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ROLES = {
    R1: {
      title: "Founding backend engineer, payments startup",
      brief: "Go and Postgres in production; has shipped payments or ledger code; at least 4 hours overlap with US Eastern.",
      hard: [["go", "Go in production"], ["payments", "Shipped payments / ledger code"], ["overlap", "4h+ US Eastern overlap"]],
      cands: [
        ["C01", "6 yrs · Go, Postgres · built a double-entry ledger at a neobank · New York", { go: 1, payments: 1, overlap: 1 }],
        ["C02", "9 yrs · Go, Kafka, Rust · 'payments' in title, but work was fraud dashboards · Lisbon", { go: 1, payments: 0, overlap: 1 }],
        ["C03", "4 yrs · Go, Postgres · Stripe integration and payout reconciliation · Toronto", { go: 1, payments: 1, overlap: 1 }],
        ["C04", "7 yrs · Java, Spring · card-issuing processor · Chicago", { go: 0, payments: 1, overlap: 1 }],
        ["C05", "3 yrs · Go · billing service with idempotent retries · Bogotá", { go: 1, payments: 1, overlap: 1 }],
        ["C06", "12 yrs · Go, Postgres, staff engineer · payments platform · Singapore, no overlap", { go: 1, payments: 1, overlap: 0 }],
        ["C07", "5 yrs · Python, Go side projects · crypto exchange matching engine · Austin", { go: 0, payments: 1, overlap: 1 }],
        ["C08", "8 yrs · Go, gRPC, Postgres · invoicing and dunning at a SaaS · Remote, US Eastern", { go: 1, payments: 1, overlap: 1 }],
        ["C09", "2 yrs · Go, Postgres · internal tools only · Boston", { go: 1, payments: 0, overlap: 1 }],
        ["C10", "6 yrs · Node.js, Go migrations · checkout flow at a marketplace · São Paulo", { go: 1, payments: 1, overlap: 1 }],
      ],
      gold: [["C01", "Ledger in Go and Postgres, same time zone: closest match."], ["C08", "Invoicing and dunning in Go, remote on US Eastern."], ["C03", "Payouts and reconciliation; fewer years but exactly the domain."], ["C05", "Idempotent billing retries in Go; junior but on target."], ["C10", "Checkout flow, Go migration work; strong on product."]],
    },
    R2: {
      title: "ML engineer, LLM evaluation",
      brief: "Python; has built or published LLM evaluation work; open to remote in UTC-5 to UTC+2.",
      hard: [["python", "Python"], ["evals", "Built or published LLM evals"], ["tz", "UTC-5 to UTC+2"]],
      cands: [
        ["D01", "5 yrs · Python, PyTorch · led eval harness for a code assistant · Berlin", { python: 1, evals: 1, tz: 1 }],
        ["D02", "8 yrs · Python · research scientist, many LLM papers, none on evaluation · Paris", { python: 1, evals: 0, tz: 1 }],
        ["D03", "3 yrs · Python · open-source benchmark for tool-calling, 2k stars · London", { python: 1, evals: 1, tz: 1 }],
        ["D04", "6 yrs · Scala, Spark · data quality checks for ML features · Toronto", { python: 0, evals: 0, tz: 1 }],
        ["D05", "4 yrs · Python · red-teaming and eval datasets at an AI lab · San Francisco", { python: 1, evals: 1, tz: 0 }],
        ["D06", "2 yrs · Python · LLM-as-judge study at university · Madrid", { python: 1, evals: 1, tz: 1 }],
        ["D07", "7 yrs · Python, MLOps · deployment, monitoring, no evals · New York", { python: 1, evals: 0, tz: 1 }],
        ["D08", "4 yrs · Python, TypeScript · built regression evals for a support bot · Lagos", { python: 1, evals: 1, tz: 1 }],
        ["D09", "10 yrs · Python · search relevance metrics (NDCG, A/B) · Amsterdam", { python: 1, evals: 0, tz: 1 }],
        ["D10", "3 yrs · Python · eval suite for a RAG product · Bangalore", { python: 1, evals: 1, tz: 0 }],
      ],
      gold: [["D01", "Led an eval harness in production, right time zone."], ["D03", "Public tool-calling benchmark: evidence anyone can check."], ["D08", "Regression evals for a shipped bot."], ["D06", "LLM-as-judge research; early career."], ["D09", "No LLM evals, but deep ranking-metric work; useful fifth pick, flagged."]],
    },
  };
  // D09 misses the evals requirement: the gold list keeps it at #5 on purpose, flagged, to show that gold lists can carry judgment calls.
  const RELEASES = {
    "Ranker v1 (synthetic)": { R1: ["C06", "C02", "C01", "C08", "C04", "C03", "C10", "C05", "C07", "C09"], R2: ["D02", "D01", "D05", "D09", "D03", "D07", "D08", "D06", "D10", "D04"] },
    "Ranker v2 (synthetic)": { R1: ["C01", "C08", "C03", "C06", "C10", "C05", "C02", "C04", "C07", "C09"], R2: ["D01", "D03", "D08", "D10", "D06", "D02", "D09", "D05", "D07", "D04"] },
  };
  const K = 5;
  function scoreRole(role, ranking) {
    const r = ROLES[role]; const gold = r.gold.map((g) => g[0]);
    const top = ranking.slice(0, K);
    const prec = top.filter((c) => gold.includes(c)).length / K;
    const rel = (c) => { const i = gold.indexOf(c); return i < 0 ? 0 : i < 2 ? 3 : i < 4 ? 2 : 1; };
    const dcg = top.reduce((s, c, i) => s + (Math.pow(2, rel(c)) - 1) / Math.log2(i + 2), 0);
    const idcg = gold.slice(0, K).reduce((s, c, i) => s + (Math.pow(2, rel(c)) - 1) / Math.log2(i + 2), 0);
    const byId = Object.fromEntries(r.cands.map((c) => [c[0], c]));
    const misses = top.map((c, i) => ({ c, i, miss: byId[c] ? r.hard.filter(([k]) => !byId[c][2][k]).map(([, l]) => l) : ["unknown id"] })).filter((x) => x.miss.length);
    const missedGold = gold.filter((g) => !top.includes(g));
    return { prec, ndcg: idcg ? dcg / idcg : 0, misses, missedGold, top };
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("pf-tabs"), ta = document.getElementById("pf-ta"), out = document.getElementById("pf-out");
    document.getElementById("pf-roles").innerHTML = Object.entries(ROLES).map(([id, r]) => `<details class="card" style="margin:8px 0"><summary>${id} · ${esc(r.title)}</summary>
      <p class="small"><b>Brief:</b> ${esc(r.brief)}<br><b>Hard requirements:</b> ${r.hard.map((h) => esc(h[1])).join(" · ")}</p>
      <div class="tablewrap"><table><tr><th>Id</th><th>Profile (synthetic)</th>${r.hard.map((h) => `<th>${esc(h[1])}</th>`).join("")}</tr>${r.cands.map(([cid, txt, f]) => `<tr><td class="mono">${cid}</td><td class="small">${esc(txt)}</td>${r.hard.map(([k]) => `<td>${f[k] ? "✓" : '<span class="pill bad">no</span>'}</td>`).join("")}</tr>`).join("")}</table></div>
      <p class="small" style="margin-top:10px"><b>Gold shortlist, in order:</b></p><ol class="small">${r.gold.map(([cid, why]) => `<li><span class="mono">${cid}</span> ${esc(why)}</li>`).join("")}</ol></details>`).join("");
    let cur = Object.keys(RELEASES)[0];
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); } catch (e) { out.innerHTML = `<p class="err">Not valid JSON: ${esc(e.message)}</p>`; return; }
      out.innerHTML = Object.keys(ROLES).map((role) => {
        if (!Array.isArray(rel[role])) return `<p class="err">Missing a ranking for ${role}.</p>`;
        const s = scoreRole(role, rel[role]);
        return `<div class="card" style="margin-top:12px"><div class="label">${role} · ${esc(ROLES[role].title)}</div>
          <div class="grid3"><div><div class="note">Precision@5</div><div class="stat">${s.prec.toFixed(1)}</div></div><div><div class="note">NDCG@5</div><div class="stat">${s.ndcg.toFixed(2)}</div></div>
          <div><div class="note">Top-5 picks missing a hard requirement</div><div class="stat" style="color:${s.misses.length ? "var(--bad)" : "var(--good)"}">${s.misses.length}</div></div></div>
          <div class="small" style="margin-top:8px">Top 5: ${s.top.map((c) => `<code>${esc(c)}</code>`).join(" ")}${s.missedGold.length ? ` · gold picks left out: ${s.missedGold.map((c) => `<code>${c}</code>`).join(" ")}` : ""}</div>
          ${s.misses.map((m) => `<div class="small"><span class="pill bad">#${m.i + 1} ${esc(m.c)}</span> misses: ${m.miss.map(esc).join(", ")}</div>`).join("")}</div>`;
      }).join("");
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run();
    document.getElementById("pf-go").onclick = run;
  });
})();
