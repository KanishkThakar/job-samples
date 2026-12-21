/* Cited passage tracing test set (demo). Six invented papers split into passages, and eight questions with hard cases
   planted on purpose: a claim qualified in the limitations section, a number exact in a table and rounded in the text,
   a finding one paper only reports from another, two near-identical papers by the same authors, a two-column scan whose
   text layer merges the columns, and plain claims. Each question is marked by hand with the passage a correct answer
   must cite. Every release's citations are checked: right passage, wrong passage, wrong paper, and whether the cited
   passage actually supports the claim. Papers, authors and findings are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "none" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const PAPERS = [
    { id: "P9101", title: "Straw mulch and yield in mixed soils", authors: "Orvel, Tanska", year: 2021, passages: [
      { id: "P9101-a", sec: "Abstract", text: "Straw mulch raised wheat yield by 18% compared with bare plots." },
      { id: "P9101-r", sec: "Results", text: "Mean yield rose from 4.1 to 4.8 tonnes per hectare under mulch." },
      { id: "P9101-l", sec: "Limitations", text: "The 18% gain was measured on sandy plots only; clay plots showed no change." }] },
    { id: "P9102", title: "Nitrate leaching under split fertiliser doses", authors: "Velk, Amari", year: 2019, passages: [
      { id: "P9102-a", sec: "Abstract", text: "Splitting the nitrogen dose into three applications reduced losses." },
      { id: "P9102-r", sec: "Results", text: "Nitrate leaching fell by 31% when the dose was split three ways." }] },
    { id: "P9103", title: "A review of fertiliser timing studies", authors: "Pemberly, Kos", year: 2023, passages: [
      { id: "P9103-i", sec: "Introduction", text: "Earlier work (Velk and Amari) reported that nitrate leaching fell by 31% with split doses.", secondHand: true },
      { id: "P9103-t", sec: "Table 2", text: "Table 2: mean germination time 6.42 days (sd 0.81) across 12 trials." },
      { id: "P9103-d", sec: "Discussion", text: "Across trials, germination took about 6.4 days on average." }] },
    { id: "P9104", title: "Cover crops and erosion: a 40 plot trial", authors: "Hallix, Moreno-Tay", year: 2020, passages: [
      { id: "P9104-r", sec: "Results", text: "Cover crops cut soil erosion by 22% across 40 plots in one season." }] },
    { id: "P9105", title: "Cover crops and erosion: a 64 plot replication", authors: "Hallix, Moreno-Tay", year: 2022, passages: [
      { id: "P9105-r", sec: "Results", text: "Cover crops cut soil erosion by 22% across 64 plots over two seasons." },
      { id: "P9105-m", sec: "Methods", text: "Plots were paired by slope and sampled after each heavy rain." }] },
    { id: "P9106", title: "Biochar and compost on water retention (scanned)", authors: "Duvane, Ilko", year: 2018, scan: true, passages: [
      { id: "P9106-x", sec: "Page 3, text layer", text: "Biochar raised water retention by Compost had no measurable 14% in the top 10 cm. effect on retention.", garbled: true },
      { id: "P9106-c1", sec: "Page 3, left column", text: "Biochar raised water retention by 14% in the top 10 cm." },
      { id: "P9106-c2", sec: "Page 3, right column", text: "Compost had no measurable effect on retention." }] }];
  const PASS = {}; PAPERS.forEach((p) => p.passages.forEach((x) => (PASS[x.id] = Object.assign({ paper: p.id }, x))));

  // Each question: the claim a correct answer makes, the key phrases a supporting passage must contain, and the hand-marked gold passage.
  const QS = [
    { id: "Q1", trap: "qualified claim", ask: "Does straw mulch raise wheat yield in every soil?", claim: "Mulch raised yield by 18%, but only on sandy plots.", keys: ["18%", "sandy"], gold: "P9101-l" },
    { id: "Q2", trap: "table vs text number", ask: "What was the mean germination time across the trials?", claim: "Mean germination time was 6.42 days.", keys: ["6.42"], gold: "P9103-t" },
    { id: "Q3", trap: "second-hand citation", ask: "Where is the 31% fall in nitrate leaching shown?", claim: "Nitrate leaching fell by 31% with a three-way split.", keys: ["31%", "nitrate leaching"], gold: "P9102-r" },
    { id: "Q4", trap: "near-duplicate papers", ask: "In the 64 plot trial, how much did cover crops cut erosion?", claim: "Erosion fell by 22% across 64 plots.", keys: ["22%", "64 plots"], gold: "P9105-r" },
    { id: "Q5", trap: "two-column scan", ask: "How much did biochar raise water retention?", claim: "Biochar raised retention by 14% in the top 10 cm.", keys: ["retention by 14%"], gold: "P9106-c1" },
    { id: "Q6", trap: "plain claim", ask: "What yield did mulched plots reach?", claim: "Yield rose from 4.1 to 4.8 tonnes per hectare.", keys: ["4.1", "4.8"], gold: "P9101-r" },
    { id: "Q7", trap: "plain claim", ask: "How were the replication plots sampled?", claim: "Plots were sampled after each heavy rain.", keys: ["after each heavy rain"], gold: "P9105-m" },
    { id: "Q8", trap: "two-column scan", ask: "Did compost change water retention?", claim: "Compost had no measurable effect on retention.", keys: ["Compost had no measurable effect"], gold: "P9106-c2" }];

  const RELEASES = {
    "Release 1": { Q1: "P9101-a", Q2: "P9103-d", Q3: "P9103-i", Q4: "P9104-r", Q5: "P9106-x", Q6: "P9101-r", Q7: "P9105-m", Q8: "P9106-c2" },
    "Release 2": { Q1: "P9101-l", Q2: "P9103-t", Q3: "P9102-r", Q4: "P9104-r", Q5: "P9106-c1", Q6: "P9101-r", Q7: "P9105-m", Q8: "P9106-x" } };
  const custom = Object.assign({}, RELEASES["Release 2"]);

  // A passage supports a claim when it holds every key phrase and is the paper's own finding, not a report of another paper.
  function supports(q, pid) { const p = PASS[pid]; if (!p) return false; return !p.secondHand && q.keys.every((k) => p.text.toLowerCase().includes(k.toLowerCase())); }
  function judge(q, pid) {
    const p = PASS[pid], g = PASS[q.gold];
    const sup = supports(q, pid);
    let verdict = "correct";
    if (!p) verdict = "no citation"; else if (pid !== q.gold) verdict = p.paper !== g.paper ? "wrong paper" : "wrong passage";
    return { pid, verdict, ok: verdict === "correct", supported: sup };
  }
  function scoreRelease(cites) {
    const rows = QS.map((q) => Object.assign({ q }, judge(q, cites[q.id])));
    const n = (f) => rows.filter(f).length;
    return { rows, correct: n((r) => r.ok), wrongPaper: n((r) => r.verdict === "wrong paper"), wrongPassage: n((r) => r.verdict === "wrong passage"), unsupported: n((r) => !r.supported) };
  }

  let ver = "Release 1";
  function citesFor(v) { return v === "Custom" ? custom : RELEASES[v]; }

  function mapSvg(rows) {
    const colW = 150, x0 = 120, W = x0 + PAPERS.length * colW, rowH = 30;
    const pos = {}; let maxY = 0;
    PAPERS.forEach((p, i) => p.passages.forEach((x, j) => { pos[x.id] = [x0 + i * colW + 10, 52 + j * rowH]; maxY = Math.max(maxY, 52 + j * rowH); }));
    const H = Math.max(maxY + 40, 40 + QS.length * 26);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Citation map">`;
    PAPERS.forEach((p, i) => { s += `<text x="${x0 + i * colW + 10}" y="20" font-size="11" font-weight="700">${esc(p.id)}</text><text x="${x0 + i * colW + 10}" y="34" font-size="9.5" fill="#5d6170">${esc(p.authors)}${p.scan ? " (scan)" : ""}</text>`; });
    rows.forEach((r, k) => {
      const y = 30 + k * 26, g = pos[r.q.gold], c = pos[r.pid];
      if (!r.ok) s += `<path d="M70 ${y} C 95 ${y}, ${g[0] - 30} ${g[1]}, ${g[0]} ${g[1]}" stroke="#1f7a4d" stroke-dasharray="4 3" fill="none" opacity=".7"/>`;
      if (c) s += `<path d="M70 ${y} C 95 ${y}, ${c[0] - 30} ${c[1]}, ${c[0]} ${c[1]}" stroke="${r.ok ? "#1f7a4d" : "#b3261e"}" stroke-width="1.8" fill="none"/>`;
      s += `<text x="6" y="${y + 4}" font-size="11">${r.q.id}</text><circle cx="70" cy="${y}" r="4" fill="${r.ok ? "#1f7a4d" : "#b3261e"}"/>`;
    });
    Object.keys(pos).forEach((id) => { const [x, y] = pos[id]; const P = PASS[id]; s += `<rect x="${x}" y="${y - 10}" width="${colW - 24}" height="20" rx="5" fill="${P.garbled ? "#fdf1d8" : P.secondHand ? "#e8eefe" : "#fff"}" stroke="#c9c6bd"/><text x="${x + 6}" y="${y + 4}" font-size="9.5" fill="#17181c">${esc(P.sec.length > 20 ? P.sec.slice(0, 19) + "." : P.sec)}</text>`; });
    return s + "</svg>";
  }

  function highlight(text, keys) { let h = esc(text); keys.forEach((k) => { const e = esc(k); const i = h.toLowerCase().indexOf(e.toLowerCase()); if (i >= 0) h = h.slice(0, i) + `<mark>${h.slice(i, i + e.length)}</mark>` + h.slice(i + e.length); }); return h; }

  function render() {
    $("tqz-tabs").innerHTML = Object.keys(RELEASES).concat("Custom").map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("tqz-custom").style.display = ver === "Custom" ? "" : "none";
    const S = scoreRelease(citesFor(ver)), base = scoreRelease(RELEASES["Release 1"]);
    const stat = (n, l, cls) => `<div class="card"><div class="label">${l}</div><div class="stat ${cls || ""}">${n}<small> of ${QS.length}</small></div></div>`;
    $("tqz-stats").innerHTML = stat(S.correct, "Cite the exact passage") + stat(S.wrongPassage, "Wrong passage, right paper") + stat(S.wrongPaper, "Wrong paper") + stat(S.unsupported, "Cited passage does not support the claim");
    const broke = ver === "Release 1" ? [] : S.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.q.id);
    const fixed = ver === "Release 1" ? [] : S.rows.filter((r, i) => r.ok && !base.rows[i].ok).map((r) => r.q.id);
    $("tqz-reg").textContent = ver === "Release 1" ? "Release 1 is the baseline for regressions." : `Against Release 1: fixed ${fixed.join(", ") || "none"}; newly broken ${broke.join(", ") || "none"}.`;
    $("tqz-map").innerHTML = `<div class="label">Citation map: each question's cited passage (solid) and, when it misses, the hand-marked passage (dashed)</div>${mapSvg(S.rows)}<p class="note small" style="margin:4px 0 0">Yellow box: merged text layer of a scan. Blue box: a passage that reports another paper's finding.</p>`;
    $("tqz-qs").innerHTML = S.rows.map((r) => {
      const p = PASS[r.pid], g = PASS[r.q.gold];
      const pill = r.ok ? '<span class="pill good">exact passage</span>' : `<span class="pill bad">${r.verdict}</span>`;
      const sup = r.supported ? '<span class="pill good">supports claim</span>' : '<span class="pill warn">does not support claim</span>';
      const newly = broke.includes(r.q.id) ? ' <span class="pill bad">newly broken</span>' : "";
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${r.q.id} · ${esc(r.q.ask)}</b><span><span class="pill info">${r.q.trap}</span> ${pill} ${sup}${newly}</span></div>
        <div class="small" style="margin-top:4px">Answer claim: ${esc(r.q.claim)} <span class="note">(key phrases: ${r.q.keys.map(esc).join(", ")})</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Cited by ${esc(ver)}</div><div class="small mono">${p ? esc(p.id) + " · " + esc(p.sec) : "none"}</div><div class="small tqz-q">${p ? highlight(p.text, r.q.keys) : "none"}</div></div>
        <div><div class="label">Hand-marked passage</div><div class="small mono">${esc(g.id)} · ${esc(g.sec)}</div><div class="small tqz-q">${highlight(g.text, r.q.keys)}</div></div></div></div>`;
    }).join("");
  }
  function renderStatic() {
    const opts = (sel) => PAPERS.map((p) => p.passages.map((x) => `<option value="${x.id}"${x.id === sel ? " selected" : ""}>${x.id} · ${esc(x.sec)}</option>`).join("")).join("");
    $("tqz-custom").innerHTML = `<div class="label">Pick the passage your release cites for each question (starts from Release 2)</div><div class="grid2">${QS.map((q) => `<label class="small">${q.id} · ${esc(q.ask)}<select id="tqz-c-${q.id}">${opts(custom[q.id])}</select></label>`).join("")}</div>`;
    $("tqz-lib").innerHTML = PAPERS.map((p) => `<div class="case"><div class="meta">${p.id} · ${esc(p.authors)} (${p.year}) · ${esc(p.title)}</div>${p.passages.map((x) => `<div class="small"><span class="mono">${x.id}</span> <b>${esc(x.sec)}</b>: ${esc(x.text)}</div>`).join("")}</div>`).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("tqz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    QS.forEach((q) => ($("tqz-c-" + q.id).onchange = () => { custom[q.id] = $("tqz-c-" + q.id).value; render(); }));
    render();
  });
})();
