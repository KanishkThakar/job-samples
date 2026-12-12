/* Engagement extraction test set (demo). Three short synthetic stewardship report excerpts with ten known
   engagements (company, topic, status, evidence sentences), traps such as look-alike company names, a subsidiary
   named next to its parent, two companies in one sentence, a later sentence that changes a status and company
   mentions that are not engagements. A scorer matches any release's extracted engagements to the gold set by
   evidence, scores company, topic and status, and flags wrong-company matches, misses, duplicates and invented
   engagements. All firms and reports are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const COMPANIES = {
    NVF: ["Norvale Foods plc", "norvale foods"], NVL: ["Norvale Logistics", "norvale logistics"], TES: ["Tessaro Energy", "tessaro"], QUI: ["Quillon Bank", "quillon"],
    HEL: ["Helmfirth Retail", "helmfirth"], BRC: ["Bracken Copper", "bracken copper"], BRM: ["Bracken Mining", "bracken mining"], OSR: ["Osric Pharma", "osric"], VEL: ["Velden Chemicals", "velden"],
  };
  const TOPICS = ["Climate", "Biodiversity", "Water", "Human rights", "Health and safety", "Board composition", "Executive pay"];
  const STATUSES = ["ongoing", "commitment made", "achieved", "escalated", "closed without change"];
  const REPORTS = {
    R1: { by: "Harrow Capital (synthetic), stewardship report 2026", s: [
      "In 2026 we engaged with Norvale Foods plc on deforestation in its soy supply chain; the company published a no-deforestation policy in June.",
      "Norvale Logistics, a separate firm despite the name, was added to our portfolio in March.",
      "We wrote to the board of Tessaro Energy asking for a 2030 methane target.",
      "It has not responded, so we voted against the chair at the AGM and also met its head of sustainability twice.",
      "With Quillon Bank we continue to press for disclosure of financed emissions."] },
    R2: { by: "Linden Asset Management (synthetic), stewardship report 2026", s: [
      "Our dialogue with Helmfirth Retail on living wages for warehouse staff ended with no change in policy, and we have closed it.",
      "Bracken Copper, a subsidiary of Bracken Mining, agreed to an independent review of its tailings dam after our letter.",
      "We joined a group of investors asking Osric Pharma and Velden Chemicals to add a director with health and safety experience.",
      "Osric Pharma has since appointed one such director."] },
    R3: { by: "Corran Investors (synthetic), stewardship update 2026", s: [
      "Engagement highlights: Norvale Foods (water use at its plants, ongoing) and Tessaro Energy (executive pay, commitment made).",
      "Norvale Logistics cut empty truck miles by 12% after our 2025 request for an emissions plan.",
      "Quillon Bank's board was criticised in the press over pay; we did not engage on this."] },
  };
  const G = (id, report, co, topic, status, sents, note) => ({ id, report, co, topic, status, sents, note });
  const GOLD = [
    G("E1", "R1", "NVF", "Biodiversity", "achieved", [0]),
    G("E2", "R1", "TES", "Climate", "escalated", [2, 3], "The next sentence says the vote against the chair happened: escalated, not ongoing."),
    G("E3", "R1", "QUI", "Climate", "ongoing", [4]),
    G("E4", "R2", "HEL", "Human rights", "closed without change", [0]),
    G("E5", "R2", "BRC", "Health and safety", "commitment made", [1], "The subsidiary is the company engaged, not the parent."),
    G("E6", "R2", "OSR", "Board composition", "achieved", [2, 3], "A later sentence says the director was appointed."),
    G("E7", "R2", "VEL", "Board composition", "ongoing", [2], "Second company in the same sentence."),
    G("E8", "R3", "NVF", "Water", "ongoing", [0]),
    G("E9", "R3", "TES", "Executive pay", "commitment made", [0]),
    G("E10", "R3", "NVL", "Climate", "achieved", [1], "Norvale Logistics, not Norvale Foods."),
  ];
  const X = (report, company, topic, status, evidence) => ({ report, company, topic, status, evidence });
  const RELEASES = {
    "Extractor v1 (synthetic)": [
      X("R1", "Norvale Foods plc", "Biodiversity", "achieved", "published a no-deforestation policy"),
      X("R1", "Norvale Logistics", "Climate", "ongoing", "was added to our portfolio in March"),
      X("R1", "Tessaro Energy", "Climate", "ongoing", "asking for a 2030 methane target"),
      X("R1", "Tessaro Energy", "Climate", "ongoing", "met its head of sustainability twice"),
      X("R1", "Quillon Bank", "Climate", "ongoing", "disclosure of financed emissions"),
      X("R2", "Helmfirth Retail", "Human rights", "closed without change", "living wages for warehouse staff"),
      X("R2", "Bracken Mining", "Health and safety", "commitment made", "independent review of its tailings dam"),
      X("R2", "Osric Pharma", "Board composition", "ongoing", "add a director with health and safety experience"),
      X("R3", "Norvale Foods", "Water", "ongoing", "water use at its plants"),
      X("R3", "Tessaro Energy", "Executive pay", "commitment made", "executive pay, commitment made"),
      X("R3", "Norvale Foods", "Climate", "achieved", "cut empty truck miles by 12%"),
      X("R3", "Quillon Bank", "Executive pay", "ongoing", "criticised in the press over pay"),
    ],
    "Extractor v2 (synthetic)": [
      X("R1", "Norvale Foods plc", "Biodiversity", "achieved", "published a no-deforestation policy"),
      X("R1", "Tessaro Energy", "Climate", "escalated", "voted against the chair"),
      X("R1", "Quillon Bank", "Climate", "ongoing", "disclosure of financed emissions"),
      X("R2", "Helmfirth Retail", "Human rights", "closed without change", "living wages for warehouse staff"),
      X("R2", "Bracken Copper", "Health and safety", "commitment made", "independent review of its tailings dam"),
      X("R2", "Osric Pharma", "Board composition", "achieved", "has since appointed one such director"),
      X("R2", "Velden Chemicals", "Board composition", "ongoing", "Osric Pharma and Velden Chemicals"),
      X("R3", "Norvale Logistics", "Water", "ongoing", "water use at its plants"),
      X("R3", "Tessaro Energy", "Executive pay", "commitment made", "executive pay, commitment made"),
      X("R3", "Norvale Logistics", "Climate", "achieved", "cut empty truck miles by 12%"),
    ],
  };
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9% ]+/g, " ").replace(/\s+/g, " ").trim();
  const resolve = (name) => { const n = norm(name); const hit = Object.entries(COMPANIES).filter(([, v]) => n.includes(v[1])).sort((a, b) => b[1][1].length - a[1][1].length)[0]; return hit ? hit[0] : null; };
  function score(rel) {
    const used = {}, rows = [], extras = [];
    rel.forEach((x) => {
      const rep = REPORTS[x.report]; const ev = norm(x.evidence);
      const si = rep && ev ? rep.s.findIndex((s) => norm(s).includes(ev)) : -1;
      if (si < 0) { extras.push({ x, why: "evidence not found in that report" }); return; }
      const cand = GOLD.filter((g) => g.report === x.report && g.sents.includes(si)); const co = resolve(x.company);
      if (!cand.length) { extras.push({ x, why: `sentence ${si + 1} mentions ${x.company} but records no engagement` }); return; }
      const g = cand.find((c) => c.co === co && !used[c.id]) || cand.find((c) => c.topic === x.topic && !used[c.id]) || cand.find((c) => !used[c.id]) || cand.find((c) => c.co === co) || cand[0];
      if (used[g.id]) { extras.push({ x, why: `second entry for ${g.id} (same engagement)` }); return; }
      used[g.id] = 1; rows.push({ g, x, co, coOk: co === g.co, topicOk: norm(x.topic) === norm(g.topic), statusOk: norm(x.status) === norm(g.status) });
    });
    const missed = GOLD.filter((g) => !used[g.id]);
    const counts = (list, f) => list.reduce((m, v) => ((m[f(v)] = (m[f(v)] || 0) + 1), m), {});
    return { rows, extras, missed, right: rows.filter((r) => r.coOk && r.topicOk && r.statusOk).length, wrongCo: rows.filter((r) => !r.coOk),
      field: { company: rows.filter((r) => r.coOk).length, topic: rows.filter((r) => r.topicOk).length, status: rows.filter((r) => r.statusOk).length },
      byCoGold: counts(GOLD, (g) => g.co), byCoRel: counts(rel, (x) => resolve(x.company) || "?"), byStGold: counts(GOLD, (g) => g.status), byStRel: counts(rel, (x) => norm(x.status)) };
  }
  const name = (id) => (COMPANIES[id] ? COMPANIES[id][0] : "unrecognised name");
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ml-reports").innerHTML = Object.entries(REPORTS).map(([id, r]) => `<div class="case"><div class="meta">${id} · ${esc(r.by)}</div>${r.s.map((s, i) => `<div class="small"><span class="mono note">${i + 1}</span> ${esc(s)}</div>`).join("")}</div>`).join("")
      + `<div class="label" style="margin-top:12px">Gold engagements</div><div class="tablewrap"><table><tr><th>Id</th><th>Report</th><th>Company</th><th>Topic</th><th>Status</th><th>Sentences</th></tr>${GOLD.map((g) => `<tr><td class="mono">${g.id}</td><td class="mono">${g.report}</td><td>${esc(name(g.co))}</td><td>${g.topic}</td><td>${g.status}</td><td class="mono">${g.sents.map((s) => s + 1).join(", ")}</td></tr>`).join("")}</table></div>
      <p class="note">Topics: ${TOPICS.join(", ")}. Statuses: ${STATUSES.join(", ")}.</p>`;
    const tabs = document.getElementById("ml-tabs"), ta = document.getElementById("ml-ta"), out = document.getElementById("ml-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of {report, company, topic, status, evidence}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel), n = s.rows.length, pct = (a) => (n ? Math.round(100 * a / n) : 0);
      const cos = [...new Set([...Object.keys(s.byCoGold), ...Object.keys(s.byCoRel)])];
      const maxC = Math.max(...cos.map((c) => Math.max(s.byCoGold[c] || 0, s.byCoRel[c] || 0)));
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Engagements fully right</div><div class="stat">${s.right}/${GOLD.length}</div><div class="note">${s.missed.length} missed · ${s.extras.length} extra</div></div>
        <div class="card"><div class="label">Matched to the wrong company</div><div class="stat" style="color:${s.wrongCo.length ? "var(--bad)" : "var(--good)"}">${s.wrongCo.length}</div>${s.wrongCo.map((r) => `<div class="small">${r.g.id}: ${esc(r.x.company)} for ${esc(name(r.g.co))}</div>`).join("")}</div>
        <div class="card"><div class="label">Field accuracy on matched engagements</div>${["company", "topic", "status"].map((f) => `<div class="row" style="justify-content:space-between"><span class="small">${f}</span><span class="mono small">${s.field[f]}/${n}</span></div><div class="bar"><span style="width:${pct(s.field[f])}%;background:${s.field[f] === n ? "var(--good)" : "var(--accent)"}"></span></div>`).join("")}</div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Engagements per company: gold vs this release</div>${cos.map((c) => { const g = s.byCoGold[c] || 0, r = s.byCoRel[c] || 0; return `<div style="margin:6px 0"><div class="row small" style="justify-content:space-between"><span>${esc(name(c))}</span><span class="mono" style="color:${g === r ? "inherit" : "var(--bad)"}">${g} vs ${r}</span></div><div class="bar"><span style="width:${100 * g / maxC}%;background:#8b93a7"></span></div><div class="bar" style="margin-top:2px"><span style="width:${100 * r / maxC}%;background:${g === r ? "var(--good)" : "var(--bad)"}"></span></div></div>`; }).join("")}<div class="note">Grey: gold. Second bar: this release. A wrong-company match makes one company look busier and another look idle.</div></div>
        <div class="card"><div class="label">Engagements per status: gold vs this release</div><div class="tablewrap" style="border:0"><table><tr><th>Status</th><th>Gold</th><th>Release</th></tr>${STATUSES.map((st) => `<tr><td>${st}</td><td class="mono">${s.byStGold[st] || 0}</td><td class="mono" style="${(s.byStGold[st] || 0) !== (s.byStRel[st] || 0) ? "color:var(--bad)" : ""}">${s.byStRel[st] || 0}</td></tr>`).join("")}</table></div></div></div>
        <div style="margin-top:14px"><div class="label">Problems</div>
        ${s.rows.filter((r) => !(r.coOk && r.topicOk && r.statusOk)).map((r) => `<div class="case fail"><div class="meta">${r.g.id} · ${r.g.report} ${!r.coOk ? '<span class="pill bad">wrong company</span>' : ""}</div>${[!r.coOk ? `company <span class="diff-del">${esc(r.x.company)}</span> should be <span class="diff-add">${esc(name(r.g.co))}</span>` : "", !r.topicOk ? `topic <span class="diff-del">${esc(r.x.topic)}</span> should be <span class="diff-add">${r.g.topic}</span>` : "", !r.statusOk ? `status <span class="diff-del">${esc(r.x.status)}</span> should be <span class="diff-add">${r.g.status}</span>` : ""].filter(Boolean).map((t) => `<div class="small">${t}</div>`).join("")}${r.g.note ? `<div class="note small">${esc(r.g.note)}</div>` : ""}</div>`).join("")}
        ${s.missed.map((g) => `<div class="case fail"><div class="meta">${g.id} · ${g.report} <span class="pill bad">missed</span></div><div class="small">${esc(name(g.co))} · ${g.topic} · ${g.status}</div>${g.note ? `<div class="note small">${esc(g.note)}</div>` : ""}</div>`).join("")}
        ${s.extras.map((e) => `<div class="case fail"><div class="meta">${esc(e.x.report)} <span class="pill warn">extra</span></div><div class="small">${esc(e.x.company)} · ${esc(e.x.topic)} · ${esc(e.x.status)}: ${esc(e.why)}</div></div>`).join("")}
        ${s.right === GOLD.length && !s.extras.length ? '<div class="small"><span class="pill good">none</span></div>' : ""}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); document.getElementById("ml-go").onclick = run;
  });
})();
