/* Project data accuracy checks (demo). A hand-checked sample of 24 construction projects in Finland and Sweden, each
   with its source documents (permit, tender notice, news). Enrichment runs are scored field by field against it, and
   a duplicate detector groups permit, tender and news records that describe the same project. Every project,
   developer, contractor, municipality and document is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const ym = (s) => { const [y, m] = s.split("-").map(Number); return y * 12 + m - 1; };
  const iso = (n) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
  const human = (n) => `${MON[n % 12]} ${Math.floor(n / 12)}`;
  const sp = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");          // 6200 -> "6 200", as written in Nordic documents
  const NOW = ym("2026-12");
  const STAGES = ["Planning", "Permit applied", "Permit granted", "Tendering", "Contract awarded", "Under construction"];

  const DEV = { // invented developers: home municipality, and a sister company with a similar name
    "Kivilinna Asunnot Oy": { hq: "Kallioranta", sister: "Kivilinna Rakennus Oy" }, "Kivilinna Rakennus Oy": { hq: "Kallioranta" },
    "Routakari Kodit Oy": { hq: "Harjuvesi" }, "Pohjanveto Oy": { hq: "Lehtoniemi" }, "Haapalehto Kiinteistöt Oy": { hq: "Routasalmi" },
    "Norrhage Fastigheter AB": { hq: "Tallnäsby", sister: "Norrhage Bygg AB" }, "Norrhage Bygg AB": { hq: "Tallnäsby" },
    "Ekmora Bostad AB": { hq: "Björkmora" }, "Lövhamra Fastigheter AB": { hq: "Lindhamra" }, "Vintermo Exploatering AB": { hq: "Ormvalla" },
  };
  const CON = { FI: ["Saarniteko Oy", "Kuusijalka Urakointi Oy"], SE: ["Brattvik Entreprenad AB", "Stenlöga Bygg AB"] };
  const P = (id, c, muni, street, no, type, dev, gfa, stage, start, extra) => ({ id, c, muni, street, no, type, dev, gfa, stage, start: ym(start), ...(extra || {}) });
  const PROJECTS = [
    P("P01", "FI", "Harjuvesi", "Rantakatu", 12, "apartment block", "Kivilinna Asunnot Oy", 6200, 4, "2027-03", { phase: 1 }),
    P("P02", "FI", "Harjuvesi", "Rantakatu", 14, "apartment block", "Kivilinna Asunnot Oy", 5800, 2, "2027-09", { phase: 2 }),
    P("P03", "FI", "Harjuvesi", "Myllypolku", 3, "apartment block", "Kivilinna Asunnot Oy", 4100, 0, "2028-04", { mkt: "Myllyranta homes" }),
    P("P04", "FI", "Kallioranta", "Koulutie", 5, "school", "Pohjanveto Oy", 9800, 3, "2027-06"),
    P("P05", "FI", "Lehtoniemi", "Teollisuustie", 21, "logistics hall", "Haapalehto Kiinteistöt Oy", 18400, 5, "2026-09"),
    P("P06", "FI", "Routasalmi", "Kirkkotie", 8, "care home", "Routakari Kodit Oy", 5200, 1, "2027-08"),
    P("P07", "FI", "Kallioranta", "Satamakatu", 2, "office renovation", "Kivilinna Rakennus Oy", 7300, 3, "2027-04"),
    P("P08", "FI", "Lehtoniemi", "Puistokatu", 17, "apartment block", "Routakari Kodit Oy", 3900, 5, "2026-10", { mkt: "Puistohovi" }),
    P("P09", "FI", "Routasalmi", "Asematie", 4, "sports hall", "Pohjanveto Oy", 6600, 2, "2027-05"),
    P("P10", "FI", "Harjuvesi", "Satamakatu", 9, "day care centre", "Haapalehto Kiinteistöt Oy", 1900, 4, "2027-02"),
    P("P11", "FI", "Kallioranta", "Myllypolku", 11, "apartment block", "Kivilinna Asunnot Oy", 5100, 5, "2026-11"),
    P("P12", "FI", "Lehtoniemi", "Koulutie", 2, "school", "Pohjanveto Oy", 8700, 0, "2028-08"),
    P("P13", "SE", "Björkmora", "Kvarngatan", 3, "apartment block", "Norrhage Fastigheter AB", 7400, 4, "2027-04", { phase: 1 }),
    P("P14", "SE", "Björkmora", "Kvarngatan", 5, "apartment block", "Norrhage Fastigheter AB", 6900, 2, "2027-10", { phase: 2 }),
    P("P15", "SE", "Tallnäsby", "Skolvägen", 6, "school", "Vintermo Exploatering AB", 11200, 3, "2027-07"),
    P("P16", "SE", "Ormvalla", "Industrivägen", 30, "logistics hall", "Lövhamra Fastigheter AB", 24600, 5, "2026-08"),
    P("P17", "SE", "Lindhamra", "Ängsvägen", 12, "care home", "Ekmora Bostad AB", 4800, 1, "2027-09"),
    P("P18", "SE", "Björkmora", "Hamngatan", 1, "office renovation", "Norrhage Bygg AB", 9100, 3, "2027-05"),
    P("P19", "SE", "Tallnäsby", "Parkgatan", 22, "apartment block", "Ekmora Bostad AB", 5600, 5, "2026-12", { mkt: "Parkbrinken" }),
    P("P20", "SE", "Ormvalla", "Stationsvägen", 7, "sports hall", "Vintermo Exploatering AB", 5900, 2, "2027-06"),
    P("P21", "SE", "Lindhamra", "Kyrkvägen", 15, "day care centre", "Lövhamra Fastigheter AB", 2100, 4, "2027-01"),
    P("P22", "SE", "Björkmora", "Ängsvägen", 40, "apartment block", "Norrhage Fastigheter AB", 6100, 0, "2028-05", { mkt: "Ängsbacken" }),
    P("P23", "SE", "Tallnäsby", "Industrivägen", 9, "logistics hall", "Lövhamra Fastigheter AB", 15800, 4, "2027-02"),
    P("P24", "SE", "Ormvalla", "Skolvägen", 1, "school", "Ekmora Bostad AB", 7800, 1, "2027-11"),
  ];

  // Source documents, written from the hand-checked truth. Each becomes one incoming record for the duplicate check.
  function makeDocs(p, i) {
    const docs = [], con = CON[p.c][i % 2], ph = p.phase ? `, phase ${p.phase}` : "", homes = p.type === "apartment block" ? Math.round(p.gfa * 0.79 / 100) * 100 : 0;
    const addr = `${p.street} ${p.no}`, place = p.mkt && p.stage >= 4 ? p.mkt : p.street;
    const tenderStart = p.stage >= 4 && i % 2 === 0 ? p.start - 2 : p.start;     // some contracts start later than the tender said
    const kinds = p.stage === 0 ? ["plan"] : ["permit"].concat(p.stage >= 3 ? ["tender"] : [], p.stage >= 4 ? ["contract"] : [], p.stage >= 5 ? ["started"] : []);
    const last = p.stage === 5 ? p.start : NOW - (i % 4);
    kinds.forEach((k, j) => {
      const date = last - 3 * (kinds.length - 1 - j);
      let text = "", rec = { source: k === "plan" || k === "contract" || k === "started" ? "news" : k, dev: p.dev, type: p.type, phase: p.phase || null };
      if (k === "plan") { text = `Draft zoning plan for a ${p.type} of about ${sp(p.gfa)} m² ${p.mkt ? `called ${p.mkt}` : `on ${p.street}`}, ${p.muni}, presented by ${p.dev}. Earliest start ${human(p.start)}.`; Object.assign(rec, { street: p.mkt ? null : p.street, no: null, size: p.gfa }); }
      if (k === "permit") { const granted = p.stage >= 2; text = `Building permit ${granted ? "granted" : "applied for"} ${human(date)}: ${p.type}${ph}, ${sp(p.gfa)} m² gross floor area${homes ? `, ${sp(homes)} m² floor area for homes` : ""}, ${addr}, ${p.muni}. Applicant ${p.dev}.${p.stage <= 2 ? ` Planned start ${human(p.start)}.` : ""}`; Object.assign(rec, { street: p.street, no: p.no, size: p.gfa }); }
      if (k === "tender") { text = `Tender notice ${human(date)}: main contract, ${p.type}${ph} at ${addr}, ${p.muni}. Client ${p.dev}, ${DEV[p.dev].hq}. Planned start ${human(tenderStart)}.`; Object.assign(rec, { street: p.street, no: p.no, size: null }); }
      if (k === "contract") { text = `${human(date)}: ${p.dev} signed the main contract with ${con} for ${p.phase ? `phase ${p.phase} of ` : ""}the ${p.type} ${p.mkt ? p.mkt : `on ${p.street}`} in ${p.muni}. Work starts ${human(p.start)}.`; Object.assign(rec, { street: p.mkt ? null : p.street, no: null, size: null }); }
      if (k === "started") { text = `${human(date)}: Construction of the ${p.type} at ${addr}, ${p.muni}, has started. Main contractor ${con}, client ${p.dev}.`; Object.assign(rec, { street: p.street, no: p.no, size: null }); }
      docs.push({ kind: k, date, text, rec: { ...rec, muni: p.muni, project: p.id, id: `${p.id}-${k}`, title: text } });
    });
    return { docs, con, tenderStart, homes, permitDate: docs.find((d) => d.kind === "permit") ? docs.find((d) => d.kind === "permit").date : null };
  }
  PROJECTS.forEach((p, i) => Object.assign(p, makeDocs(p, i)));
  const GOLD = Object.fromEntries(PROJECTS.map((p) => [p.id, { developer: p.dev, stage: STAGES[p.stage], size_m2: p.gfa, municipality: p.muni, start: iso(p.start) }]));

  // Two synthetic enrichment runs, each a different set of extraction habits applied to the same documents.
  function run1(p) {
    const latest = p.docs[p.docs.length - 1], formal = p.docs.filter((d) => d.kind !== "contract" && d.kind !== "started").pop();
    let developer = latest.kind === "started" ? p.con : p.dev;                                   // first company named in the sentence
    if (DEV[p.dev].sister && (p.id === "P02" || p.id === "P14")) developer = DEV[p.dev].sister;    // registry match picked the sister company
    const stage = formal.kind === "plan" ? "Planning" : formal.kind === "tender" ? "Tendering" : p.stage >= 2 ? "Permit granted" : "Permit applied";
    const size = p.permitDate != null && p.homes ? p.homes : p.gfa;                                  // last area in the permit text
    const start = p.stage === 2 ? iso(p.permitDate) : p.stage >= 3 ? iso(p.tenderStart) : iso(p.start);
    return { developer, stage, size_m2: size, municipality: p.muni, start };
  }
  function run2(p) {
    let developer = p.dev; if (p.id === "P14") developer = DEV[p.dev].sister;                    // the Swedish sister match is still wrong
    const tender = p.docs.find((d) => d.kind === "tender");                                     // new Swedish tender parser reads the client line as the site
    return { developer, stage: STAGES[p.stage], size_m2: p.gfa, municipality: tender && p.c === "SE" ? DEV[p.dev].hq : p.muni, start: p.stage === 2 ? iso(p.permitDate) : iso(p.start) };
  }
  const RUNS = { "Run 2026-11 (synthetic)": Object.fromEntries(PROJECTS.map((p) => [p.id, run1(p)])), "Run 2026-12 (synthetic)": Object.fromEntries(PROJECTS.map((p) => [p.id, run2(p)])) };

  // ---- Field-by-field scorer ----
  const normCo = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\b(oy|ab|oyj|abp)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const FIELDS = [
    { key: "developer", label: "Developer", critical: true, cmp: (e, g) => normCo(e) === normCo(g) ? "" : normCo(g).split(" ")[0] === normCo(e).split(" ")[0] ? "sister company with a similar name" : "different company" },
    { key: "stage", label: "Stage", critical: true, cmp: (e, g) => { const a = STAGES.indexOf(e), b = STAGES.indexOf(g); return a === b ? "" : b < 0 ? "not a stage label" : b < a ? `${a - b} stage${a - b > 1 ? "s" : ""} behind` : `${b - a} stage${b - a > 1 ? "s" : ""} ahead`; } },
    { key: "size_m2", label: "Size (m²)", cmp: (e, g) => { const n = +String(g).replace(/\s/g, ""); return isFinite(n) && Math.abs(n - e) <= 0.05 * e ? "" : `off by ${isFinite(n) ? Math.round((n / e - 1) * 100) + "%" : "not a number"}`; } },
    { key: "municipality", label: "Location", cmp: (e, g) => normCo(e) === normCo(g) ? "" : "different municipality" },
    { key: "start", label: "Timeline (start)", cmp: (e, g) => { if (!/^\d{4}-\d{2}/.test(String(g))) return "no date"; const d = ym(String(g).slice(0, 7)) - ym(e); return Math.abs(d) <= 1 ? "" : `${Math.abs(d)} months ${d < 0 ? "early" : "late"}`; } },
  ];
  function scoreRun(out) {
    const rows = [];
    for (const p of PROJECTS) for (const f of FIELDS) {
      const got = out[p.id] ? out[p.id][f.key] : undefined, why = got === undefined || got === null || got === "" ? "missing" : f.cmp(GOLD[p.id][f.key], got);
      rows.push({ id: p.id, c: p.c, field: f.key, exp: GOLD[p.id][f.key], got, ok: !why, why });
    }
    const acc = (c, k) => { const r = rows.filter((x) => (!c || x.c === c) && x.field === k); return r.filter((x) => x.ok).length / r.length; };
    const ready = PROJECTS.filter((p) => rows.filter((r) => r.id === p.id).every((r) => r.ok)).length;
    const critical = rows.filter((r) => !r.ok && FIELDS.find((f) => f.key === r.field).critical).length;
    return { rows, acc, ready, critical, fails: rows.filter((r) => !r.ok) };
  }

  // ---- Duplicate detector ----
  const RECORDS = PROJECTS.flatMap((p) => p.docs.map((d) => d.rec));
  function pairScore(a, b, opt) {
    if (a.muni !== b.muni) return { s: -1, parts: ["different municipality"] };
    let s = 0; const parts = [];
    const add = (v, why) => { s += v; parts.push(`${v > 0 ? "+" : ""}${v.toFixed(2)} ${why}`); };
    if (a.street && b.street) a.street === b.street ? add(0.35, "same street") : add(-0.3, "different street");
    if (a.no != null && b.no != null) a.no === b.no ? add(0.15, "same number") : add(-0.5, "different number");
    const da = normCo(a.dev), db = normCo(b.dev);
    if (da && db) da === db ? add(0.25, "same developer") : da.split(" ")[0] === db.split(" ")[0] ? add(0.1, "related developer") : add(-0.2, "different developer");
    a.type === b.type ? add(0.15, "same project type") : add(-0.3, "different project type");
    if (a.size && b.size) { const r = Math.abs(a.size - b.size) / Math.max(a.size, b.size); r <= 0.1 ? add(0.15, "size within 10%") : r > 0.25 ? add(-0.2, "size differs") : 0; }
    if (opt.phase && a.phase && b.phase && a.phase !== b.phase) add(-0.6, "different phase");
    return { s, parts };
  }
  function dedupe(opt) {
    const n = RECORDS.length, parent = [...Array(n).keys()], find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const links = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const r = pairScore(RECORDS[i], RECORDS[j], opt); if (r.s >= opt.thr) { links.push({ i, j, ...r }); parent[find(i)] = find(j); } }
    let tp = 0, fp = 0, fn = 0; const falseMerges = [], missed = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const same = RECORDS[i].project === RECORDS[j].project, pred = find(i) === find(j);
      if (same && pred) tp++; else if (pred) { fp++; falseMerges.push({ i, j, ...pairScore(RECORDS[i], RECORDS[j], opt) }); } else if (same) { fn++; missed.push({ i, j, ...pairScore(RECORDS[i], RECORDS[j], opt) }); }
    }
    const clusters = new Set(RECORDS.map((_, i) => find(i))).size;
    const prec = tp / Math.max(1, tp + fp), rec = tp / Math.max(1, tp + fn);
    return { tp, fp, fn, prec, rec, f1: prec + rec ? 2 * prec * rec / (prec + rec) : 0, clusters, falseMerges, missed, links };
  }

  // ---- Rendering ----
  const pct = (x) => (x * 100).toFixed(0) + "%";
  const bar = (x) => `<div class="bar" style="width:90px;display:inline-block;vertical-align:middle;margin-right:6px"><span style="width:${(x * 100).toFixed(0)}%;background:${x >= 0.9 ? "var(--good)" : x >= 0.75 ? "var(--warn)" : "var(--bad)"}"></span></div>${pct(x)}`;
  function renderScore(name, out) {
    const s = scoreRun(out), base = scoreRun(RUNS["Run 2026-11 (synthetic)"]), isBase = name === "Run 2026-11 (synthetic)";
    const regress = isBase ? [] : s.rows.filter((r, i) => !r.ok && base.rows[i].ok), fixed = isBase ? [] : s.rows.filter((r, i) => r.ok && !base.rows[i].ok);
    const ev = (id) => { const p = PROJECTS.find((x) => x.id === id); return p.docs.map((d) => `<div class="small" style="margin:2px 0"><span class="pill info">${d.kind}</span> ${esc(d.text)}</div>`).join(""); };
    const failRows = s.fails.map((r) => `<tr><td class="mono">${r.id} <span class="small note">${r.c}</span></td><td>${FIELDS.find((f) => f.key === r.field).label}${FIELDS.find((f) => f.key === r.field).critical ? ' <span class="pill bad">critical</span>' : ""}</td><td>${esc(r.exp)}</td><td>${esc(r.got)}</td><td class="small">${esc(r.why)}${regress.includes(r) ? ' <span class="pill bad">regression</span>' : ""}</td><td><details><summary class="small">source documents</summary>${ev(r.id)}</details></td></tr>`).join("");
    document.getElementById("mt-score").innerHTML = `
      <div class="grid3" style="grid-template-columns:repeat(4,1fr)">
        <div class="card"><div class="stat">${s.ready}<small>/${PROJECTS.length}</small></div><div class="small note">projects with every field right</div></div>
        <div class="card"><div class="stat">${s.critical}</div><div class="small note">critical errors (developer or stage)</div></div>
        <div class="card"><div class="stat">${pct(s.rows.filter((r) => r.ok).length / s.rows.length)}</div><div class="small note">of ${s.rows.length} field values right</div></div>
        <div class="card"><div class="stat">${isBase ? "-" : `${fixed.length}<small> fixed · </small>${regress.length}<small> broken</small>`}</div><div class="small note">${isBase ? "baseline run" : "field values vs Run 2026-11"}</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><thead><tr><th>Field</th><th>Finland (12)</th><th>Sweden (12)</th><th>All (24)</th></tr></thead><tbody>
        ${FIELDS.map((f) => `<tr><td>${f.label}${f.critical ? ' <span class="pill bad">critical</span>' : ""}</td><td>${bar(s.acc("FI", f.key))}</td><td>${bar(s.acc("SE", f.key))}</td><td>${bar(s.acc(null, f.key))}</td></tr>`).join("")}</tbody></table></div>
      <h3 style="margin:18px 0 6px">Wrong fields (${s.fails.length})</h3>
      ${s.fails.length ? `<div class="tablewrap"><table><thead><tr><th>Project</th><th>Field</th><th>Hand-checked</th><th>Run says</th><th>Why it fails</th><th>Evidence</th></tr></thead><tbody>${failRows}</tbody></table></div>` : '<span class="pill good">none</span>'}`;
  }
  function renderDupes() {
    const thr = +document.getElementById("mt-thr").value, phase = document.getElementById("mt-phase").checked;
    document.getElementById("mt-thr-v").textContent = thr.toFixed(2);
    const d = dedupe({ thr, phase }), R = (i) => RECORDS[i];
    const pairRow = (x) => `<tr><td class="small"><b>${R(x.i).project}</b> ${R(x.i).source}: ${esc(R(x.i).title.slice(0, 90))}…</td><td class="small"><b>${R(x.j).project}</b> ${R(x.j).source}: ${esc(R(x.j).title.slice(0, 90))}…</td><td class="mono small">${x.s.toFixed(2)}<div class="note">${x.parts.map(esc).join("<br>")}</div></td></tr>`;
    const head = "<thead><tr><th>Record A</th><th>Record B</th><th>Pair score</th></tr></thead>";
    const fmDirect = d.falseMerges.filter((x) => x.s >= thr), fmChain = d.falseMerges.length - fmDirect.length;
    document.getElementById("mt-dupes").innerHTML = `
      <div class="grid3" style="grid-template-columns:repeat(4,1fr)">
        <div class="card"><div class="stat">${d.clusters}<small>/${PROJECTS.length}</small></div><div class="small note">projects found in ${RECORDS.length} records (true: ${PROJECTS.length})</div></div>
        <div class="card"><div class="stat">${pct(d.prec)}</div><div class="small note">pair precision (${d.fp} wrong pairs)</div></div>
        <div class="card"><div class="stat">${pct(d.rec)}</div><div class="small note">pair recall (${d.fn} missed pairs)</div></div>
        <div class="card"><div class="stat">${d.f1.toFixed(2)}</div><div class="small note">F1 over record pairs</div></div></div>
      <h3 style="margin:18px 0 6px">Merged but different projects (${d.fp} pairs${fmChain ? `, ${fmChain} of them only through a chain of other merges` : ""})</h3>
      ${fmDirect.length ? `<div class="tablewrap"><table>${head}<tbody>${fmDirect.map(pairRow).join("")}</tbody></table></div>` : d.fp ? "" : '<span class="pill good">none</span>'}
      <h3 style="margin:18px 0 6px">Same project, not merged (${d.fn} pairs)</h3>
      ${d.missed.length ? `<div class="tablewrap"><table>${head}<tbody>${d.missed.slice(0, 12).map(pairRow).join("")}</tbody></table></div>${d.missed.length > 12 ? `<div class="small note">and ${d.missed.length - 12} more</div>` : ""}` : '<span class="pill good">none</span>'}`;
  }
  function mount() {
    const root = document.getElementById("mt-root"); if (!root) return;
    const names = Object.keys(RUNS).concat(["Paste a run"]); let cur = names[1];
    root.innerHTML = `<h3 style="margin:0 0 8px">1. Score an enrichment run against the hand-checked sample</h3>
      <div class="tabs" id="mt-tabs">${names.map((n) => `<button data-r="${n}">${n}</button>`).join("")}</div>
      <div id="mt-paste" style="display:none;margin-bottom:12px"><div class="small note">JSON keyed by project id, fields developer, stage, size_m2, municipality, start (YYYY-MM). Pre-filled with Run 2026-12; edit and score.</div>
        <textarea id="mt-json" class="mono" rows="8" style="width:100%"></textarea><button class="btn small" id="mt-go">Score pasted run</button> <span id="mt-err" class="small"></span></div>
      <div id="mt-score"></div>
      <h3 style="margin:26px 0 8px">2. Duplicate detector: permits, tenders and news</h3>
      <div class="note" style="margin-bottom:8px">Every source document above is one incoming record. Records in the same municipality are compared pair by pair; pairs that score at or above the threshold are merged, and merges chain.</div>
      <div class="row" style="gap:18px;flex-wrap:wrap;margin-bottom:10px"><label class="small">Merge threshold <b id="mt-thr-v"></b><br><input id="mt-thr" type="range" min="0.3" max="0.9" step="0.05" value="0.5"></label>
        <label class="small"><input type="checkbox" id="mt-phase"> Treat different phase numbers as different projects</label></div>
      <div id="mt-dupes"></div>
      <details style="margin-top:16px"><summary class="small">Hand-checked sample: 24 projects and their source documents</summary><div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Project</th><th>Developer</th><th>Stage</th><th>Size</th><th>Location</th><th>Start</th><th>Documents</th></tr></thead><tbody>
        ${PROJECTS.map((p) => `<tr><td class="mono">${p.id} ${p.c}</td><td>${esc(p.dev)}</td><td>${STAGES[p.stage]}</td><td>${sp(p.gfa)} m²</td><td>${esc(p.muni)}</td><td>${iso(p.start)}</td><td>${p.docs.map((d) => `<div class="small"><span class="pill info">${d.kind}</span> ${esc(d.text)}</div>`).join("")}</td></tr>`).join("")}</tbody></table></div></details>`;
    const $ = (id) => document.getElementById(id);
    $("mt-json").value = JSON.stringify(RUNS["Run 2026-12 (synthetic)"], null, 1);
    function go() {
      for (const b of root.querySelectorAll("#mt-tabs button")) b.className = b.getAttribute("data-r") === cur ? "on" : "";
      $("mt-paste").style.display = cur === "Paste a run" ? "block" : "none";
      if (cur === "Paste a run") { try { renderScore(cur, JSON.parse($("mt-json").value)); $("mt-err").textContent = ""; } catch (e) { $("mt-err").textContent = "Could not read JSON: " + e.message; } }
      else renderScore(cur, RUNS[cur]);
    }
    for (const b of root.querySelectorAll("#mt-tabs button")) b.onclick = () => { cur = b.getAttribute("data-r"); go(); };
    $("mt-go").onclick = go;
    $("mt-thr").oninput = renderDupes; $("mt-phase").onchange = renderDupes;
    go(); renderDupes();
  }
  window.addEventListener("DOMContentLoaded", mount);
})();
