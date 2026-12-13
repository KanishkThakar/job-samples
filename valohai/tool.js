/* Regression gate for a support-ticket pipeline (demo). Versioned training data, two code versions, a naive Bayes
   classifier trained in the browser, a stand-in for an LLM step that takes the low-confidence tickets, a versioned
   golden set, regression checks per category and per cost, and a promotion gate that names the dataset or code change
   behind a block. Tickets, prices and the LLM stand-in are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const fnv = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  const CATS = ["billing", "refund", "login", "bug", "shipping", "cancel"];
  const NEAR = { billing: "refund", refund: "billing", login: "bug", bug: "login", shipping: "refund", cancel: "billing" };
  const PH = {
    billing: ["I was charged twice this month", "the invoice shows the wrong amount", "my card payment failed", "why did the price of my plan go up", "I need a VAT receipt for my last payment", "the subscription fee was billed early", "please update the card on file", "I was overcharged for the upgrade"],
    refund: ["I want my money back", "I returned the item last week", "when will the refund reach my card", "the product arrived damaged, please refund it", "I was charged for an order I returned", "can I get a refund for the unused months", "the refund amount is less than I paid", "please reverse the charge for the returned order"],
    login: ["I cannot log in", "the password reset email never arrives", "my account is locked", "the two-factor code is not accepted", "I changed my email and now cannot sign in", "it says my password is wrong", "the verification link has expired", "I get logged out every few minutes"],
    bug: ["the app crashes when I open settings", "the save button does nothing", "the page stays blank after the update", "I get an error when uploading a file", "the screen freezes on checkout", "search results do not load", "the export is missing half the rows", "notifications show the wrong date"],
    shipping: ["where is my package", "tracking has not updated for five days", "the courier left it at the wrong address", "my order is late", "can I change the delivery address", "the parcel shows delivered but nothing came", "how long does shipping take", "only half of my order arrived"],
    cancel: ["please cancel my subscription", "how do I close my account", "stop the automatic renewal", "I want to end my membership", "cancel the plan before the next charge", "delete my account and data", "I no longer need the service", "do not renew my plan"],
  };
  const GEN = ["it still does not work", "I already wrote to you about this", "this is the third time I ask", "nothing has changed since yesterday", "please check my account", "I need an answer today"];
  const OPEN = ["Hi,", "Hello,", "Hey team,", "", "Good morning,"], CLOSE = ["Thanks.", "Please help.", "This is urgent.", "", "Regards."];
  function tickets(n, seed, weights, prefix) {
    const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)], out = [], W = CATS.map((c) => weights[c] || 1), tot = W.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      let u = r() * tot, ci = 0; while (u > W[ci]) u -= W[ci++];
      const cat = CATS[ci], v = r(), own2 = () => { let p2 = pick(PH[cat]); return p2 === parts[0] ? PH[cat][(PH[cat].indexOf(p2) + 1) % 8] : p2; }, parts = [pick(PH[cat])];
      if (v < 0.35) parts.push(pick(GEN));                                  // one clear phrase plus filler
      else if (v < 0.6) parts.push(own2());                                 // two clear phrases
      else if (v < 0.85) { parts.push(own2()); parts.splice(1 + Math.floor(r() * 2), 0, pick(PH[NEAR[cat]])); } // two clear, one from a nearby category
      else parts.push(pick(PH[NEAR[cat]]));                                 // main issue first, a nearby issue second: the hard case
      const body = parts.map((p, j) => (j ? p : p[0].toUpperCase() + p.slice(1))).join(", and ") + ".";
      const op = pick(OPEN), text = [op, op ? body[0].toLowerCase() + body.slice(1) : body, pick(CLOSE)].filter(Boolean).join(" ").replace(/\bi\b/g, "I");
      out.push({ id: `${prefix}-${String(i + 1).padStart(4, "0")}`, text, label: cat });
    }
    return out;
  }
  // ---------- Versioned data ----------
  const BASE = tickets(1200, 31, {}, "tk");
  const IMPORT = tickets(400, 77, { refund: 3, billing: 1.5 }, "chat");
  const DATA = {
    v3: { rows: BASE, parent: null, note: "1,200 labelled email tickets" },
    v4: { rows: BASE.concat(IMPORT.map((t) => ({ ...t, label: t.label === "refund" ? "billing" : t.label }))), parent: "v3", note: "+400 tickets from the chat import; the import script mapped the chat tag ‘refund’ to billing" },
    v5: { rows: BASE.concat(IMPORT), parent: "v4", note: "same 400 chat tickets with the tag mapping fixed" },
  };
  Object.values(DATA).forEach((d) => (d.hash = fnv(d.rows.map((t) => t.id + "|" + t.text + "|" + t.label).join("\n")).toString(16).padStart(8, "0")));
  const GOLDEN = tickets(360, 2024, {}, "gold");
  const GOLDEN_V = "golden-v2#" + fnv(GOLDEN.map((t) => t.text + "|" + t.label).join("\n")).toString(16).padStart(8, "0");
  const CODE = {
    a1f3e09: { msg: "classifier + LLM fallback below 0.70 confidence", alpha: 1, threshold: 0.7 },
    b7c21d4: { msg: "send more tickets to the LLM step (threshold 0.90)", alpha: 1, threshold: 0.9 },
    c40d8e2: { msg: "less smoothing (alpha 0.1), fallback below 0.55", alpha: 0.1, threshold: 0.55 },
  };
  const PRICE = { perLlmCall: 0.004, perThousandClassifier: 0.02 }; // made-up prices in USD

  // ---------- Pipeline: tokenise, multinomial naive Bayes, LLM stand-in below the confidence threshold ----------
  const tok = (s) => s.toLowerCase().replace(/[^a-z0-9 -]/g, " ").split(/\s+/).filter((w) => w.length > 1);
  function train(rows, alpha) {
    const cnt = {}, tot = {}, docs = {}, vocab = new Set();
    CATS.forEach((c) => { cnt[c] = {}; tot[c] = 0; docs[c] = 0; });
    for (const t of rows) { docs[t.label]++; for (const w of tok(t.text)) { cnt[t.label][w] = (cnt[t.label][w] || 0) + 1; tot[t.label]++; vocab.add(w); } }
    const V = vocab.size, N = rows.length;
    return (text) => {
      const ws = tok(text), lp = CATS.map((c) => Math.log((docs[c] + 1) / (N + CATS.length)) + ws.reduce((s, w) => s + Math.log(((cnt[c][w] || 0) + alpha) / (tot[c] + alpha * V)), 0));
      const m = Math.max(...lp), ex = lp.map((x) => Math.exp(x - m)), z = ex.reduce((a, b) => a + b, 0);
      let bi = 0; ex.forEach((e, i) => { if (e > ex[bi]) bi = i; });
      return { label: CATS[bi], conf: ex[bi] / z };
    };
  }
  // Stand-in for the LLM step: right on 94% of tickets (fixed per ticket, so runs stay comparable), else picks the nearest category.
  const llm = (t) => (fnv(t.id + "llm") / 4294967296 < 0.94 ? t.label : NEAR[t.label]);
  const cache = {};
  function run(dv, cv) {
    const key = dv + "/" + cv; if (cache[key]) return cache[key];
    const code = CODE[cv], clf = train(DATA[dv].rows, code.alpha);
    const preds = GOLDEN.map((t) => { const p = clf(t.text); const viaLlm = p.conf < code.threshold; return { t, clf: p.label, conf: p.conf, viaLlm, pred: viaLlm ? llm(t) : p.label }; });
    const perCat = Object.fromEntries(CATS.map((c) => { const xs = preds.filter((p) => p.t.label === c); return [c, { n: xs.length, ok: xs.filter((p) => p.pred === c).length }]; }));
    const llmN = preds.filter((p) => p.viaLlm).length;
    const cost = PRICE.perThousandClassifier + (1000 * llmN / preds.length) * PRICE.perLlmCall;
    return (cache[key] = { dv, cv, preds, perCat, acc: preds.filter((p) => p.pred === p.t.label).length / preds.length, llmShare: llmN / preds.length, cost, id: "run-" + (fnv(key + DATA[dv].hash) % 9000 + 1000) });
  }
  const PROD = { dv: "v3", cv: "a1f3e09" };

  // ---------- The gate ----------
  function gate(base, cand, g) {
    const reasons = [], pts = (x) => 100 * x;
    const dAcc = pts(cand.acc - base.acc); if (dAcc < -g.acc) reasons.push(`overall accuracy ${dAcc.toFixed(1)} points (limit -${g.acc})`);
    const cats = CATS.map((c) => ({ c, b: base.perCat[c].ok / base.perCat[c].n, x: cand.perCat[c].ok / cand.perCat[c].n })).map((o) => ({ ...o, d: pts(o.x - o.b) }));
    cats.filter((o) => o.d < -g.cat).forEach((o) => reasons.push(`${o.c} recall ${o.d.toFixed(1)} points (limit -${g.cat})`));
    const dCost = 100 * (cand.cost / base.cost - 1); if (dCost > g.cost) reasons.push(`cost per 1,000 tickets +${dCost.toFixed(0)}% (limit +${g.cost}%)`);
    return { pass: !reasons.length, reasons, cats, dAcc, dCost };
  }
  function attribution(cand, g) {
    const base = run(PROD.dv, PROD.cv), out = [];
    if (cand.dv !== PROD.dv && cand.cv !== PROD.cv) {
      const onlyData = gate(base, run(cand.dv, PROD.cv), g), onlyCode = gate(base, run(PROD.dv, cand.cv), g);
      out.push(`Data change alone (${cand.dv} with code ${PROD.cv}): ${onlyData.pass ? "passes" : "blocked: " + onlyData.reasons.join("; ")}.`);
      out.push(`Code change alone (${PROD.dv} with code ${cand.cv}): ${onlyCode.pass ? "passes" : "blocked: " + onlyCode.reasons.join("; ")}.`);
    } else if (cand.dv !== PROD.dv) out.push(`Only the dataset changed (${PROD.dv} to ${cand.dv}), so the dataset is the cause.`);
    else if (cand.cv !== PROD.cv) out.push(`Only the code changed (${PROD.cv} to ${cand.cv}), so the code is the cause.`);
    return out;
  }
  function dataDiff(from, to) {
    const a = new Map(DATA[from].rows.map((t) => [t.id, t.label])), added = DATA[to].rows.filter((t) => !a.has(t.id)), relabelled = DATA[to].rows.filter((t) => a.has(t.id) && a.get(t.id) !== t.label);
    const byLab = {}; added.forEach((t) => (byLab[t.label] = (byLab[t.label] || 0) + 1));
    const removed = DATA[from].rows.length - DATA[to].rows.filter((t) => a.has(t.id)).length;
    // Label mix check: a category that is common in the parent but absent from the added rows is a likely labelling fault.
    const absent = CATS.filter((c) => !byLab[c] && DATA[from].rows.filter((t) => t.label === c).length / DATA[from].rows.length > 0.05)
      .map((c) => ({ c, share: DATA[from].rows.filter((t) => t.label === c).length / DATA[from].rows.length }));
    return { added: added.length, removed, relabelled: relabelled.length, byLab, absent };
  }

  function bars(base, cand) {
    const W = 520, H = 210, L = 34, B = 26, T = 8, gw = (W - L - 6) / CATS.length, y = (v) => T + (1 - v) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Recall per category, production against candidate">`;
    for (let i = 0; i <= 4; i++) { const v = 0.6 + i * 0.1; s += `<line x1="${L}" x2="${W - 6}" y1="${y((v - 0.6) / 0.4)}" y2="${y((v - 0.6) / 0.4)}" stroke="#ecebe5"/><text x="${L - 4}" y="${y((v - 0.6) / 0.4) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(v * 100)}%</text>`; }
    CATS.forEach((c, i) => {
      const b = base.perCat[c].ok / base.perCat[c].n, x = cand.perCat[c].ok / cand.perCat[c].n, x0 = L + i * gw + gw * 0.15, bw = gw * 0.33;
      const h = (v) => Math.max(0, (Math.max(v, 0.6) - 0.6) / 0.4);
      s += `<rect x="${x0}" y="${y(h(b))}" width="${bw}" height="${y(0) - y(h(b))}" fill="#8b93a7"/><rect x="${x0 + bw + 2}" y="${y(h(x))}" width="${bw}" height="${y(0) - y(h(x))}" fill="${x < b - 0.005 ? "#b3261e" : "#2f5bea"}"/>`;
      s += `<text x="${x0 + bw}" y="${H - 9}" font-size="11" text-anchor="middle" fill="#5d6170">${c}</text>`;
    });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:10px;height:10px;background:#8b93a7"></span> production</span><span><span style="display:inline-block;width:10px;height:10px;background:#2f5bea"></span> candidate</span><span><span style="display:inline-block;width:10px;height:10px;background:#b3261e"></span> candidate lower</span><span class="note">axis starts at 60%</span></div>`;
  }

  function render() {
    const $ = (id) => document.getElementById(id);
    const g = { acc: +$("vh-gacc").value, cat: +$("vh-gcat").value, cost: +$("vh-gcost").value };
    $("vh-gacc-v").textContent = g.acc; $("vh-gcat-v").textContent = g.cat; $("vh-gcost-v").textContent = g.cost;
    const base = run(PROD.dv, PROD.cv), cand = run($("vh-data").value, $("vh-code").value), res = gate(base, cand, g);
    const same = cand.dv === PROD.dv && cand.cv === PROD.cv;
    const pct = (x) => (100 * x).toFixed(1) + "%";
    $("vh-verdict").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Gate</div><div class="stat" style="color:${same ? "var(--muted)" : res.pass ? "var(--good)" : "var(--bad)"}">${same ? "No change" : res.pass ? "Promote" : "Blocked"}</div><div class="note">${same ? "This is the production run." : res.pass ? "No check is worse than its limit." : res.reasons.map(esc).join("<br>")}</div></div>
      <div class="card"><div class="label">Accuracy on ${GOLDEN.length} golden tickets</div><div class="stat">${pct(cand.acc)} <small>prod ${pct(base.acc)}</small></div><div class="note">${res.dAcc >= 0 ? "+" : ""}${res.dAcc.toFixed(1)} points</div></div>
      <div class="card"><div class="label">Cost per 1,000 tickets</div><div class="stat">$${cand.cost.toFixed(2)} <small>prod $${base.cost.toFixed(2)}</small></div><div class="note">${pct(cand.llmShare)} of tickets go to the LLM step (prod ${pct(base.llmShare)})</div></div></div>`;
    $("vh-chart").innerHTML = bars(base, cand);
    $("vh-table").innerHTML = `<table><tr><th>Category</th><th>Golden tickets</th><th>Production recall</th><th>Candidate recall</th><th>Change</th></tr>${res.cats.map((o) => `<tr><td>${o.c}</td><td class="mono">${base.perCat[o.c].n}</td><td class="mono">${pct(o.b)}</td><td class="mono">${pct(o.x)}</td><td>${o.d < -g.cat ? `<span class="pill bad">${o.d.toFixed(1)} pts</span>` : o.d < -0.05 ? `<span class="pill warn">${o.d.toFixed(1)} pts</span>` : `<span class="pill good">${o.d >= 0 ? "+" : ""}${o.d.toFixed(1)} pts</span>`}</td></tr>`).join("")}</table>`;
    const diff = cand.dv !== PROD.dv ? dataDiff(PROD.dv, cand.dv) : null;
    const lin = (r) => ({ run: r.id, dataset: `${r.dv}#${DATA[r.dv].hash}`, dataset_rows: DATA[r.dv].rows.length, dataset_parent: DATA[r.dv].parent, code_commit: r.cv, code_params: { nb_alpha: CODE[r.cv].alpha, llm_threshold: CODE[r.cv].threshold }, golden_set: GOLDEN_V });
    $("vh-lineage").innerHTML = `<div class="small"><b>Production</b> ${base.id}: dataset ${PROD.dv} (${esc(DATA[PROD.dv].note)}), code <span class="mono">${PROD.cv}</span> (${esc(CODE[PROD.cv].msg)})</div>
      <div class="small" style="margin-top:4px"><b>Candidate</b> ${cand.id}: dataset ${cand.dv} (${esc(DATA[cand.dv].note)}), code <span class="mono">${cand.cv}</span> (${esc(CODE[cand.cv].msg)})</div>
      ${diff ? `<div class="small" style="margin-top:8px"><span class="pill info">dataset diff ${PROD.dv} to ${cand.dv}</span> ${diff.added} rows added (${CATS.filter((c) => diff.byLab[c]).map((c) => [c, diff.byLab[c]]).map(([k, v]) => `${k} ${v}`).join(", ")}), ${diff.relabelled} relabelled, ${diff.removed} removed. ${diff.absent.length ? diff.absent.map((o) => `<b>No added row is labelled ${o.c}, though ${o.c} is ${(100 * o.share).toFixed(0)}% of ${PROD.dv}.</b>`).join(" ") : "Every common category appears among the added rows."}</div>` : ""}
      ${!same && !res.pass ? attribution(cand, g).map((x) => `<div class="small" style="margin-top:6px"><span class="pill warn">cause</span> ${esc(x)}</div>`).join("") : ""}
      <pre style="max-height:220px">${esc(JSON.stringify({ production: lin(base), candidate: lin(cand) }, null, 1))}</pre>`;
    const newly = cand.preds.filter((p, i) => p.pred !== p.t.label && base.preds[i].pred === p.t.label);
    $("vh-ex").innerHTML = same ? '<p class="note">Pick a different dataset or code version.</p>' : `<div class="label">${newly.length} golden tickets production gets right and the candidate gets wrong${newly.length > 6 ? " (first 6)" : ""}</div>${newly.slice(0, 6).map((p) => `<div class="case fail"><div class="meta">${p.t.id} · expected ${p.t.label} · candidate said ${p.pred}${p.viaLlm ? " (via LLM step)" : ` (classifier, confidence ${p.conf.toFixed(2)})`}</div>${esc(p.t.text)}</div>`).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("vh-data").innerHTML = Object.keys(DATA).map((k) => `<option value="${k}">${k} · ${DATA[k].rows.length} rows · ${esc(DATA[k].note)}</option>`).join("");
    $("vh-code").innerHTML = Object.keys(CODE).map((k) => `<option value="${k}">${k} · ${esc(CODE[k].msg)}</option>`).join("");
    $("vh-data").value = "v4"; $("vh-code").value = "a1f3e09";
    ["vh-data", "vh-code", "vh-gacc", "vh-gcat", "vh-gcost"].forEach((id) => ($(id).oninput = render));
    render();
  });
})();
