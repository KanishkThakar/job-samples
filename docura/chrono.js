/* Record review chronology test set (demo). A synthetic 12-page records bundle, the correct chronology with
   page cites, and a scorer that matches any release's chronology to it and reports misses, duplicates, date
   errors and wrong page cites. Patient, providers and findings are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PAGES = [
    { n: 1, kind: "fax", text: "FAX COVER · To: QME office · From: Lakeside Claims · 12 pages · Re: R. Alvarez, DOI 02/14/2025" },
    { n: 2, kind: "typed", text: "ST. CLARE EMERGENCY DEPT · 02/14/2025 · Dr. M. Chen · Low back pain after lifting a 60 lb box at work. Lumbar strain." },
    { n: 3, kind: "typed", text: "ST. CLARE ED (cont.) · Lumbar X-ray: no fracture. Discharged with NSAIDs, return if numbness." },
    { n: 4, kind: "typed", text: "PRIMARY TREATING PHYSICIAN · Initial evaluation 02/20/2025 · Dr. A. Rivera · Suspected L4-5 radiculopathy. Off work 2 weeks." },
    { n: 5, kind: "typed", text: "BAYVIEW IMAGING · MRI lumbar spine · 03/03/2025 · Read by Dr. S. Okafor · L4-5 disc protrusion, 4 mm, contacting the left L5 root." },
    { n: 6, kind: "hand", text: "Northgate PT — 3/10/25 — A. Patel DPT — ROM ↓ flexion, pain 7/10, HEP given" },
    { n: 7, kind: "fax", text: "[RE-SENT] BAYVIEW IMAGING · MRI lumbar spine · 03/03/2025 · Read by Dr. S. Okafor · L4-5 disc protrusion, 4 mm, contacting the left L5 root." },
    { n: 8, kind: "typed", text: "PTP FOLLOW-UP · 04/02/2025 · Dr. A. Rivera · Radicular pain persists. Recommend epidural steroid injection. Modified duty." },
    { n: 9, kind: "typed", text: "PAIN MANAGEMENT · 04/18/2025 · Dr. K. Iyer · Left L4-5 transforaminal epidural steroid injection performed. No complications." },
    { n: 10, kind: "typed", text: "BILLING STATEMENT · Account 88213 · Charges $4,120.00 · Payments $0.00" },
    { n: 11, kind: "typed", text: "NORTHGATE PT · Discharge summary · 05/15/2025 · A. Patel, DPT · Pain 3/10, goals met, independent with home program." },
    { n: 12, kind: "typed", text: "PERMANENT AND STATIONARY REPORT · June 30, 2025 · Dr. A. Rivera · Date of injury 02/14/2025. MMI reached. Lumbar WPI 8%." },
  ];
  const GOLD = [
    { id: "C1", date: "2025-02-14", provider: "St. Clare ED, Dr. M. Chen", key: "lumbar strain", pages: [2, 3] },
    { id: "C2", date: "2025-02-20", provider: "Dr. A. Rivera (PTP)", key: "radiculopathy", pages: [4] },
    { id: "C3", date: "2025-03-03", provider: "Bayview Imaging, Dr. S. Okafor", key: "protrusion", pages: [5], dupOf: 7 },
    { id: "C4", date: "2025-03-10", provider: "Northgate PT, A. Patel", key: "pain 7/10", pages: [6], hand: true },
    { id: "C5", date: "2025-04-02", provider: "Dr. A. Rivera (PTP)", key: "epidural", pages: [8] },
    { id: "C6", date: "2025-04-18", provider: "Dr. K. Iyer", key: "injection performed", pages: [9] },
    { id: "C7", date: "2025-05-15", provider: "Northgate PT, A. Patel", key: "discharge", pages: [11] },
    { id: "C8", date: "2025-06-30", provider: "Dr. A. Rivera (PTP)", key: "mmi", pages: [12], trap: "The report repeats the injury date; the entry date is the report date." },
  ];
  const E = (date, provider, finding, pages) => ({ date, provider, finding, pages });
  const RELEASES = {
    "Pipeline v1 (synthetic)": [
      E("2025-02-14", "St. Clare ED - Dr. Chen", "Lumbar strain after lifting; X-ray negative", [2, 3]),
      E("2025-02-20", "Dr. Rivera", "Suspected L4-5 radiculopathy, off work 2 weeks", [4]),
      E("2025-03-03", "Bayview Imaging", "MRI: L4-5 disc protrusion 4 mm", [5]),
      E("2025-03-03", "Bayview Imaging", "MRI: L4-5 disc protrusion 4 mm", [7]),
      E("2025-04-02", "Dr. Rivera", "Recommends epidural steroid injection", [8]),
      E("2025-04-18", "Dr. Iyer", "Transforaminal ESI injection performed", [8]),
      E("2025-05-15", "Northgate PT", "Discharge, pain 3/10", [11]),
      E("2025-02-14", "Dr. Rivera", "P&S: MMI reached, WPI 8%", [12]),
    ],
    "Pipeline v2 (synthetic, skips the fax cover when numbering)": [
      E("2025-02-14", "St. Clare ED - Dr. Chen", "Lumbar strain after lifting; X-ray negative", [1, 2]),
      E("2025-02-20", "Dr. Rivera", "Suspected L4-5 radiculopathy, off work 2 weeks", [3]),
      E("2025-03-03", "Bayview Imaging - Dr. Okafor", "MRI: L4-5 disc protrusion 4 mm (duplicate on later page)", [4]),
      E("2025-03-10", "Northgate PT - Patel", "Handwritten: flexion limited, pain 7/10", [5]),
      E("2025-04-02", "Dr. Rivera", "Recommends epidural steroid injection", [7]),
      E("2025-04-18", "Dr. Iyer", "Transforaminal ESI injection performed", [8]),
      E("2025-05-15", "Northgate PT", "Discharge, pain 3/10", [10]),
      E("2025-06-30", "Dr. Rivera", "P&S: MMI reached, WPI 8%", [11]),
    ],
  };
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9/ ]+/g, " ");
  const toks = (s) => new Set(norm(s).split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "imaging", "dr"].includes(w)));
  function score(entries) {
    const used = new Map(); const extras = [];
    entries.forEach((e, i) => {
      const cand = GOLD.filter((g) => g.date === e.date && [...toks(e.provider)].some((t) => toks(g.provider).has(t)));
      const byProv = GOLD.filter((g) => [...toks(e.provider)].some((t) => toks(g.provider).has(t)) && norm(e.finding).includes(g.key));
      const g = cand.find((c) => norm(e.finding).includes(c.key)) || cand[0] || byProv[0];
      if (!g) { extras.push({ e, why: "no matching record" }); return; }
      if (used.has(g.id)) { extras.push({ e, why: `second entry for ${g.id}` + (g.dupOf && e.pages.includes(g.dupOf) ? " (built from the re-sent duplicate page)" : "") }); return; }
      used.set(g.id, e);
    });
    const rows = GOLD.map((g) => { const e = used.get(g.id); if (!e) return { g, status: "missing" };
      const dateOk = e.date === g.date, pagesOk = JSON.stringify([...e.pages].sort((a, b) => a - b)) === JSON.stringify(g.pages), keyOk = norm(e.finding).includes(g.key);
      return { g, e, dateOk, pagesOk, keyOk, status: dateOk && pagesOk && keyOk ? "ok" : "wrong" }; });
    return { rows, extras };
  }
  const pageHtml = (p) => `<div class="pg ${p.kind}"><div class="pn">p. ${p.n}</div>${esc(p.text)}</div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dc-pages").innerHTML = PAGES.map(pageHtml).join("");
    document.getElementById("dc-gold").innerHTML = `<div class="tablewrap"><table><tr><th>Id</th><th>Date</th><th>Provider</th><th>Must mention</th><th>Pages</th></tr>${GOLD.map((g) => `<tr><td class="mono">${g.id}</td><td class="mono">${g.date}</td><td>${esc(g.provider)}</td><td>${esc(g.key)}</td><td class="mono">${g.pages.join(", ")}</td></tr>`).join("")}</table></div>`;
    const tabs = document.getElementById("dc-tabs"), ta = document.getElementById("dc-ta"), out = document.getElementById("dc-out");
    let cur = Object.keys(RELEASES)[0];
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of entries"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel); const ok = s.rows.filter((r) => r.status === "ok").length, miss = s.rows.filter((r) => r.status === "missing").length;
      const dateErr = s.rows.filter((r) => r.e && !r.dateOk).length, citeErr = s.rows.filter((r) => r.e && !r.pagesOk).length;
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Entries fully right</div><div class="stat">${ok}/${GOLD.length}</div><div class="note">${miss} missing · ${s.extras.length} extra</div></div>
        <div class="card"><div class="label">Wrong dates</div><div class="stat" style="color:${dateErr ? "var(--bad)" : "var(--good)"}">${dateErr}</div></div>
        <div class="card"><div class="label">Wrong page cites</div><div class="stat" style="color:${citeErr ? "var(--bad)" : "var(--good)"}">${citeErr}</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Gold entry</th><th>Result</th><th>Detail</th></tr>${s.rows.map((r) => `<tr><td><span class="mono">${r.g.id}</span> ${r.g.date} · ${esc(r.g.provider)}</td>
        <td>${r.status === "ok" ? '<span class="pill good">right</span>' : r.status === "missing" ? '<span class="pill bad">missing</span>' : '<span class="pill bad">wrong</span>'}</td>
        <td class="small">${r.status === "missing" ? (r.g.hand ? "Handwritten page: often lost in OCR." : "") : [r.dateOk ? "" : `date ${esc(r.e.date)} (should be ${r.g.date})${r.g.trap ? ". " + esc(r.g.trap) : ""}`, r.pagesOk ? "" : `cites p. ${esc(r.e.pages.join(", "))} (should be ${r.g.pages.join(", ")})`, r.keyOk ? "" : `finding doesn't mention “${esc(r.g.key)}”`].filter(Boolean).join("; ")}</td></tr>`).join("")}</table></div>
        ${s.extras.length ? `<div style="margin-top:10px">${s.extras.map((x) => `<div class="small"><span class="pill warn">extra</span> ${esc(x.e.date)} · ${esc(x.e.provider)} · p. ${esc(x.e.pages.join(", "))}: ${esc(x.why)}</div>`).join("")}</div>` : ""}`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); document.getElementById("dc-go").onclick = run;
  });
})();
