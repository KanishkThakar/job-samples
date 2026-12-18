/* Coverage gap test set (demo). One synthetic multi-site portfolio: an asset register (CSV) and a property and BI
   policy (schedule, wording clauses and an endorsement, as text). Gold findings come from a reference rule set run on
   hand-checked values. Two extraction + gap-detection versions parse the same documents with their own parsers and
   rules, and are scored on findings caught, false alarms and the clause each finding rests on. Company, sites, values
   and wording are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const REGISTER = `site_id,name,address,occupancy,reinstatement_usd_m,modelled_flood_loss_usd_m,flood_return_period_yr,main_hazard,recovery_months
S1,Corvane components plant,"Kestrel Park Unit 4, Riverton",Components manufacturing,85,18.4,50,flood,20
S2,Brask data centre,"12 Ferro Way, Lowmoor",Data centre,140,2.0,1000,none,14
S3,Tamsin store,"Dock 7, Salt Quay",Lithium-ion battery storage,30,6.5,100,flood,9
S4,Orrin R&D centre,"Plant 1, Ravel Road, Hesk",Research and development,60,1.1,500,none,10
S5,Orrin pilot line,"Plant 2, Ravel Road, Hesk",Components manufacturing,38,0.9,500,none,8
S6,Velde House,"Velde House, 3 Arden Street, Calder",Head office,24,0.4,1000,subsidence,6
S7,Pellam yard,"Pellam Yard, Northgate",General warehousing,25,7.8,1000,none,4
S8,Grisby works,"Grisby Works, Tolland",Components manufacturing,70,0.5,1000,earthquake,22`;

  const POLICY = `POLICY 9-PDBI-2026 · Property damage and business interruption · Insured: Halvorn Components (synthetic)

SCHEDULE 1. LOCATIONS (declared value in USD m, occupancy)
L1 Unit 4, Kestrel Park, Riverton | Components manufacturing | 85.0
L2 12 Ferro Way, Lowmoor | Data centre | 140.0
L3 Dock 7, Salt Quay | General warehousing | 30.0
L4 Plant 1, Ravel Road, Hesk | Research and development | 41.0 (2021 valuation)
L5 Velde House, 3 Arden Street, Calder | Head office | 24.0
L6 Pellam Yard, Northgate | General warehousing | 25.0
L7 Grisby Works, Tolland | Components manufacturing | 70.0

3.2 Average. If at the time of loss the declared value of a location is less than its reinstatement value, the Insurer pays only the proportion that the declared value bears to the reinstatement value.
4.3 Flood. Flood is covered subject to a sublimit of USD 10m any one occurrence at L1 and USD 5m any one occurrence at every other location.
5.1 Excluded perils: earthquake, war, nuclear contamination.
5.4 This policy does not cover loss caused by subsidence, heave or landslip.
6.1 Business interruption. Maximum indemnity period: 12 months, except L2 where it is 18 months.

ENDORSEMENT E2 (effective 1 March 2026). The flood sublimit at L3 is increased to USD 10m any one occurrence.`;

  const TYPES = {
    UNSCHEDULED: "Location missing from the schedule",
    OUTDATED: "Declared value below reinstatement value",
    SUBLIMIT: "Flood sublimit below modelled flood loss",
    EXCLUSION: "Excluded peril is the site's main hazard",
    INDEMNITY: "BI indemnity period shorter than recovery",
    OCCUPANCY: "Scheduled occupancy differs from the site",
  };

  // ---------- parsing ----------
  function parseCSV(text) {
    const rows = text.trim().split("\n").map((line) => { const out = []; let cur = "", q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; });
    const head = rows.shift(); return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, isNaN(+r[i]) || r[i] === "" ? r[i] : +r[i]])));
  }
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const tokens = (s) => new Set(norm(s).split(" ").filter(Boolean));
  function parsePolicy(text, v) {
    const locs = [];
    for (const m of text.matchAll(/^(L\d+) (.+?) \| (.+?) \| ([\d.]+)/gm)) locs.push({ id: m[1], address: m[2], occupancy: m[3], declared: +m[4] });
    const flood = {}; const fl = text.match(/^4\.3 .*$/m)[0];
    const spec = fl.match(/USD (\d+(?:\.\d+)?)m any one occurrence at (L\d+)/), dflt = fl.match(/USD (\d+(?:\.\d+)?)m any one occurrence at every other/);
    locs.forEach((l) => (flood[l.id] = { usd: +dflt[1], clause: "4.3" })); if (spec) flood[spec[2]] = { usd: +spec[1], clause: "4.3" };
    if (v.endorsements) for (const m of text.matchAll(/ENDORSEMENT (E\d+)[^.]*\. The flood sublimit at (L\d+) is increased to USD (\d+(?:\.\d+)?)m/g)) flood[m[2]] = { usd: +m[3], clause: m[1] };
    const excl = [];
    const e1 = text.match(/^(5\.\d) Excluded perils: (.+)\.$/m); if (e1) e1[2].split(/,\s*/).forEach((p) => excl.push({ peril: norm(p), clause: e1[1] }));
    if (v.exclusionPhrases) for (const m of text.matchAll(/^(5\.\d) This policy does not cover loss caused by (.+)\.$/gm)) m[2].split(/,\s*|\s+or\s+/).forEach((p) => excl.push({ peril: norm(p), clause: m[1] }));
    const ind = text.match(/^6\.1 .*Maximum indemnity period: (\d+) months(?:, except (L\d+) where it is (\d+) months)?/m);
    const indemnity = {}; locs.forEach((l) => (indemnity[l.id] = +ind[1])); if (ind[2]) indemnity[ind[2]] = +ind[3];
    return { locs, flood, excl, indemnity };
  }
  function matchLoc(site, locs, v) {
    if (v.match === "exact") return locs.find((l) => norm(l.address) === norm(site.address)) || null;
    const a = tokens(site.address); let best = null, bs = 0;
    for (const l of locs) { const b = tokens(l.address); const inter = [...a].filter((x) => b.has(x)).length; const j = inter / (a.size + b.size - inter); if (j > bs) { bs = j; best = l; } }
    return bs >= v.matchMin ? best : null;
  }

  // ---------- gap rules ----------
  function detect(sites, pol, v, links) {
    const out = [];
    for (const s of sites) {
      const L = links ? pol.locs.find((l) => l.id === links[s.site_id]) || null : matchLoc(s, pol.locs, v);
      const add = (type, clause, schedule, reality) => out.push({ site: s.site_id, type, clause, schedule, reality });
      if (!L) { add("UNSCHEDULED", "Schedule 1", "No matching location in Schedule 1", `${s.name}, ${s.address}, reinstatement USD ${s.reinstatement_usd_m}m`); continue; }
      if (L.declared < 0.85 * s.reinstatement_usd_m) add("OUTDATED", v.averageClause ? "3.2" : "Schedule 1", `${L.id} declared value USD ${L.declared}m`, `Reinstatement estimate USD ${s.reinstatement_usd_m}m (${Math.round(100 * (1 - L.declared / s.reinstatement_usd_m))} % short; average applies)`);
      const f = pol.flood[L.id];
      if (f && f.usd < s.modelled_flood_loss_usd_m && (!v.rpFilter || s.flood_return_period_yr <= 200)) add("SUBLIMIT", f.clause, `Flood sublimit USD ${f.usd}m any one occurrence`, `Modelled flood loss USD ${s.modelled_flood_loss_usd_m}m at 1-in-${s.flood_return_period_yr}`);
      const ex = pol.excl.find((e) => e.peril === norm(s.main_hazard));
      if (ex) add("EXCLUSION", ex.clause, `${ex.peril} excluded (clause ${ex.clause})`, `Main hazard at site: ${s.main_hazard}`);
      const mi = pol.indemnity[L.id];
      if (mi < s.recovery_months) add("INDEMNITY", "6.1", `Maximum indemnity period ${mi} months`, `Recovery estimated at ${s.recovery_months} months`);
      if (norm(L.occupancy) !== norm(s.occupancy)) add("OCCUPANCY", "Schedule 1", `${L.id} occupancy: ${L.occupancy}`, `Site occupancy: ${s.occupancy}`);
    }
    return out;
  }
  // Gold: hand-checked location links and values, reference rules. This is what a risk engineer would raise here.
  const GOLD_LINKS = { S1: "L1", S2: "L2", S3: "L3", S4: "L4", S5: null, S6: "L5", S7: "L6", S8: "L7" };
  const REF = { endorsements: true, exclusionPhrases: true, rpFilter: true, averageClause: true };
  const VERSIONS = {
    "Version 1": { match: "exact", endorsements: false, exclusionPhrases: false, rpFilter: false, averageClause: false },
    "Version 2": { match: "tokens", matchMin: 0.6, endorsements: true, exclusionPhrases: true, rpFilter: true, averageClause: true },
  };

  function score(gold, got) {
    const key = (f) => `${f.site}|${f.type}`;
    const G = new Map(gold.map((f) => [key(f), f])), O = new Map();
    for (const f of got) if (!O.has(key(f))) O.set(key(f), f);
    const caught = [], missed = [], falses = [];
    for (const [k, g] of G) { const o = O.get(k); if (o) caught.push({ g, o, clauseOk: String(o.clause).toLowerCase() === String(g.clause).toLowerCase() }); else missed.push(g); }
    for (const [k, o] of O) if (!G.has(k)) falses.push(o);
    return { caught, missed, falses, clauseOk: caught.filter((c) => c.clauseOk).length, n: G.size };
  }

  // ---------- view ----------
  let SITES, POL_TRUE, GOLD, OUT = {}, cur = "Version 1", own = null;
  function stats(S) {
    const st = (v, l) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`;
    const sitesAll = SITES.filter((s) => GOLD.some((g) => g.site === s.site_id)).filter((s) => !S.missed.some((m) => m.site === s.site_id)).length, sitesWith = new Set(GOLD.map((g) => g.site)).size;
    return `<div class="grid3">${st(`${S.caught.length}<small>/${S.n}</small>`, "findings caught")}${st(S.falses.length, "false alarms")}${st(`${S.clauseOk}<small>/${S.caught.length}</small>`, "caught findings citing the right clause")}</div>
      <div class="small note" style="margin-top:6px">${sitesAll} of ${sitesWith} sites with a gap have every gap found.</div>`;
  }
  function grid(S) {
    const cell = (site, type) => {
      const g = GOLD.find((x) => x.site === site && x.type === type), c = S.caught.find((x) => x.g.site === site && x.g.type === type), f = S.falses.find((x) => x.site === site && x.type === type);
      if (c) return `<span class="pill ${c.clauseOk ? "good" : "warn"}" title="cited ${esc(c.o.clause)}, gold ${esc(g.clause)}">${c.clauseOk ? "caught" : "wrong clause"}</span>`;
      if (g) return '<span class="pill bad">missed</span>';
      if (f) return '<span class="pill bad" style="opacity:.75">false alarm</span>';
      return '<span class="note">·</span>';
    };
    return `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Site</th>${Object.keys(TYPES).map((t) => `<th style="font-size:11px">${t.toLowerCase()}</th>`).join("")}</tr>${SITES.map((s) => `<tr><td><b>${s.site_id}</b> <span class="small">${esc(s.name)}</span></td>${Object.keys(TYPES).map((t) => `<td>${cell(s.site_id, t)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  function list(S) {
    const card = (cls, tag, f, extra) => `<div class="case ${cls}"><div class="meta"><span class="pill ${cls === "pass" ? "good" : "bad"}">${tag}</span> <b>${f.site}</b> · ${esc(TYPES[f.type])} · clause ${esc(f.clause)}${extra || ""}</div><div class="small"><span class="note">Policy schedule:</span> ${esc(f.schedule)}<br><span class="note">Reality:</span> ${esc(f.reality)}</div></div>`;
    return S.missed.map((g) => card("fail", "missed", g)).join("") + S.falses.map((f) => card("fail", "false alarm", f)).join("") +
      S.caught.filter((c) => !c.clauseOk).map((c) => card("fail", "wrong clause", c.o, ` (should be ${esc(c.g.clause)})`)).join("") +
      S.caught.filter((c) => c.clauseOk).map((c) => card("pass", "caught", c.o)).join("");
  }
  function extracted(name) {
    if (name === "__own") return "";
    const v = VERSIONS[name], pol = parsePolicy(POLICY, v);
    const rows = SITES.map((s) => { const L = matchLoc(s, pol.locs, v); return `<tr><td>${s.site_id}</td><td>${L ? L.id : '<span class="pill warn">none</span>'}</td><td>${L ? pol.flood[L.id].usd + " (" + pol.flood[L.id].clause + ")" : ""}</td><td>${L ? pol.indemnity[L.id] : ""}</td></tr>`; }).join("");
    return `<div class="label" style="margin-top:18px">What ${esc(name)} read from the documents</div><div class="grid2"><div class="tablewrap"><table><tr><th>Site</th><th>Matched location</th><th>Flood sublimit USD m</th><th>Indemnity months</th></tr>${rows}</table></div><div class="card small">Exclusions read: ${pol.excl.map((e) => `${esc(e.peril)} (${e.clause})`).join(", ")}<br>Location matching: ${v.match === "exact" ? "exact address text" : `shared address words, at least ${v.matchMin}`}<br>Endorsements applied: ${v.endorsements ? "yes" : "no"}<br>Flood gap only where return period ≤ 200 yr: ${v.rpFilter ? "yes" : "no"}</div></div>`;
  }
  function render() {
    const got = cur === "__own" ? own : OUT[cur], box = document.getElementById("sc-out");
    if (!got) { box.innerHTML = '<p class="note">Paste findings above and press Score.</p>'; return; }
    const S = score(GOLD, got);
    let cmp = "";
    if (cur !== "Version 1") {
      const B = score(GOLD, OUT["Version 1"]); const k = (f) => f.site + " " + f.type.toLowerCase();
      const lost = B.caught.filter((c) => !S.caught.some((x) => x.g === c.g)).map((c) => k(c.g)), won = S.caught.filter((c) => !B.caught.some((x) => x.g === c.g)).map((c) => k(c.g));
      cmp = `<div class="label" style="margin-top:18px">Against Version 1</div><div class="card small"><div><span class="pill good">now caught</span> ${won.join(", ") || "none"}</div><div style="margin-top:6px"><span class="pill bad">now missed</span> ${lost.join(", ") || "none"}</div><div style="margin-top:6px">False alarms ${B.falses.length} → ${S.falses.length} · right clause ${B.clauseOk} → ${S.clauseOk}</div></div>`;
    }
    box.innerHTML = stats(S) + grid(S) + cmp + extracted(cur) + `<div class="label" style="margin-top:18px">Findings</div>` + list(S);
  }
  function tabs() {
    const t = document.getElementById("sc-tabs");
    t.innerHTML = Object.keys(VERSIONS).concat(["Paste my own"]).map((n) => { const k = n === "Paste my own" ? "__own" : n; return `<button data-k="${k}" class="${k === cur ? "on" : ""}">${n}</button>`; }).join("");
    t.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.k; document.getElementById("sc-own").style.display = cur === "__own" ? "" : "none"; tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    SITES = parseCSV(REGISTER); POL_TRUE = parsePolicy(POLICY, REF);
    GOLD = detect(SITES, POL_TRUE, REF, GOLD_LINKS);
    for (const [n, v] of Object.entries(VERSIONS)) OUT[n] = detect(SITES, parsePolicy(POLICY, v), v);
    document.getElementById("sc-reg").textContent = REGISTER;
    document.getElementById("sc-pol").textContent = POLICY;
    document.getElementById("sc-json").value = JSON.stringify(OUT["Version 1"].map((f) => ({ site: f.site, type: f.type, clause: f.clause })), null, 1);
    document.getElementById("sc-score").onclick = () => {
      const err = document.getElementById("sc-err"); err.textContent = "";
      try { const a = JSON.parse(document.getElementById("sc-json").value); if (!Array.isArray(a)) throw new Error("expected an array of findings"); own = a.map((f) => ({ site: f.site, type: String(f.type || "").toUpperCase(), clause: f.clause || "", schedule: f.schedule || "(from your output)", reality: f.reality || "" })); cur = "__own"; render(); }
      catch (e) { err.textContent = "Could not read that output: " + e.message; }
    };
    tabs(); render();
  });
})();
