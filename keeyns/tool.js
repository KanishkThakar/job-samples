/* Multi-entity tax deadline test set (demo). An invented group of six entities across three invented European
   jurisdictions, with traps planted on purpose (a June fiscal year, holiday shifts that differ by country, an
   extension granted to one entity and not its sister company, a VAT period change mid-year, a new and a dissolved
   entity, dates that look wrong but are right). The gold filing calendar for 2026 is computed from the entity facts
   and placeholder rules, with the rule and every shift behind each date. The scorer grades any calendar version on
   missed deadlines, wrong dates (and whether they are late) and deadlines that should not exist.
   Jurisdictions, rules, holidays, entities and letters are all invented. The rules are simplified placeholders,
   not any real country's law, and nothing here is tax advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, "0");

  // ---------- date helpers (UTC, ISO strings) ----------
  const T = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(T(s) + n * 864e5);
  const dow = (s) => new Date(T(s)).getUTCDay();
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const eom = (y, m1) => `${y}-${pad(m1)}-${pad(new Date(Date.UTC(y, m1, 0)).getUTCDate())}`; // m1 is 1..12
  const shiftMonth = (y, m1, k) => { const z = y * 12 + (m1 - 1) + k; return [Math.floor(z / 12), (z % 12) + 1]; };
  const ym = (s) => s.split("-").slice(0, 2).map(Number);
  const addMonthsSameDay = (s, k) => { const [y, m] = ym(s); const [Y, M] = shiftMonth(y, m, k); const d = Math.min(+s.slice(8), +eom(Y, M).slice(8)); return `${Y}-${pad(M)}-${pad(d)}`; };
  const nice = (s) => `${DOW[dow(s)]} ${+s.slice(8)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
  const daysBetween = (a, b) => Math.round((T(b) - T(a)) / 864e5);
  const isoOk = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(T(s)) === s;
  const WIN = ["2026-01-01", "2026-12-31"];

  // ---------- invented jurisdictions and placeholder rules ----------
  // Each due-date rule below is a simplified placeholder written for this test set, not real law.
  const J = {
    AL: { name: "Aldmark", dir: +1, holidays: { "2026-01-01": "New Year", "2026-04-30": "Charter Day", "2026-05-01": "Spring Holiday", "2026-12-25": "Midwinter Day", "2026-12-26": "Second Midwinter Day" },
      vat: (pe) => { const [y, m] = ym(pe); const [Y, M] = shiftMonth(y, m, 1); return eom(Y, M); }, vatRule: "VAT return: last day of the month after the period",
      citMonths: 6, citRule: "CIT return: last day of the 6th month after the fiscal year end" },
    VE: { name: "Veloria", dir: -1, holidays: { "2026-01-01": "New Year", "2026-09-25": "Harvest Day", "2026-12-24": "Midwinter Eve", "2026-12-25": "Midwinter Day" },
      vat: (pe) => { const [y, m] = ym(pe); const [Y, M] = shiftMonth(y, m, 1); return `${Y}-${pad(M)}-25`; }, vatRule: "VAT return: 25th of the month after the period",
      citMonths: 5, citRule: "CIT return: last day of the 5th month after the fiscal year end; an extension letter for the entity replaces the date" },
    CO: { name: "Corsenne", dir: +1, holidays: { "2026-01-01": "New Year", "2026-06-15": "Founders' Day", "2026-12-25": "Midwinter Day" },
      vat: (pe) => { const [y, m] = ym(pe); const [Y, M] = shiftMonth(y, m, 1); return `${Y}-${pad(M)}-15`; }, vatRule: "VAT return: 15th of the month after the period; periods start at VAT registration and stop with the period that holds the dissolution date",
      citMonths: 4, citRule: "CIT return: last day of the 4th month after the fiscal year end",
      finalRule: "Final CIT return of a dissolved entity: 3 months after the dissolution date", regRule: "Opening registration statement of a new entity: 30 days after incorporation" },
  };
  const dirText = (d) => (d > 0 ? "next business day" : "previous business day");

  // ---------- the invented group: entity facts, as a dossier would hold them ----------
  const ENTITIES = [
    { id: "E1", name: "Tavirel Holding", c: "AL", fyEnd: "12-31", vat: [{ from: "2000-01", f: "Q" }], owner: "Group tax (in-house)" },
    { id: "E2", name: "Tavirel Trading Aldmark", c: "AL", fyEnd: "06-30", vat: [{ from: "2000-01", f: "Q" }], owner: "Group tax (in-house)" },
    { id: "E3", name: "Tavirel Veloria", c: "VE", fyEnd: "12-31", vat: [{ from: "2000-01", f: "Q" }, { from: "2026-07", f: "M" }], ext: { fy: "2025-12-31", to: "2026-08-31", ref: "EXT-9041" }, owner: "Kestrelholm Advisory (invented advisor)" },
    { id: "E4", name: "Tavirel Services Veloria", c: "VE", fyEnd: "12-31", vat: [{ from: "2000-01", f: "Q" }], owner: "Kestrelholm Advisory (invented advisor)" },
    { id: "E5", name: "Tavirel Corsenne", c: "CO", fyEnd: "12-31", vat: [{ from: "2000-01", f: "M" }], inc: "2026-03-10", owner: "Orvane Tax Partners (invented advisor)" },
    { id: "E6", name: "Tavirel Logistics Corsenne", c: "CO", fyEnd: "12-31", vat: [{ from: "2000-01", f: "M" }], dis: "2026-08-31", owner: "Orvane Tax Partners (invented advisor)" },
  ];
  const ENT = Object.fromEntries(ENTITIES.map((e) => [e.id, e]));
  const FILING = { VAT: "VAT return", CIT: "CIT return", "CIT-final": "Final CIT return", REG: "Opening registration" };

  // ---------- calendar engine; versions are the same engine with planted bugs switched on ----------
  const GOLD_CFG = { fyFromFacts: true, holidays: true, localDirection: true, vatChanges: true, lifecycle: true, firstYearReg: true, extensions: "entity" };
  function shift(date, c, cfg, steps) {
    const dir = cfg.localDirection ? J[c].dir : +1; let d = date;
    for (let i = 0; i < 10; i++) {
      const hol = cfg.holidays && J[c].holidays[d], wk = dow(d) === 0 || dow(d) === 6;
      if (!hol && !wk) break;
      const nd = addDays(d, dir); steps.push(`${nice(d)} is ${hol ? `a public holiday in ${J[c].name} (${hol})` : "a weekend"}: ${dirText(dir)}, ${nice(nd)}`); d = nd;
    }
    return d;
  }
  function freqAt(e, ymStr, cfg) { const list = cfg.vatChanges ? e.vat : [e.vat[0]]; let f = list[0].f; for (const x of list) if (ymStr >= x.from) f = x.f; return f; }
  function generate(cfg) {
    const out = [];
    const push = (e, f, p, nominal, rule, steps, extra) => { const due = shift(nominal, e.c, cfg, steps); if (due >= WIN[0] && due <= WIN[1]) out.push(Object.assign({ entity: e.id, filing: f, period: p, due, nominal, rule, steps }, extra || {})); };
    for (const e of ENTITIES) {
      const R = J[e.c];
      // VAT periods ending Oct 2025 to Dec 2026
      for (let k = 0; k < 15; k++) {
        const [y, m] = shiftMonth(2025, 10, k); const ymStr = `${y}-${pad(m)}`; const f = freqAt(e, ymStr, cfg);
        if (f === "Q" && m % 3 !== 0) continue;
        const pe = eom(y, m), ps = f === "Q" ? `${shiftMonth(y, m, -2).map((v, i) => (i ? pad(v) : v)).join("-")}-01` : `${ymStr}-01`;
        if (cfg.lifecycle && e.inc && pe < e.inc) continue;
        if (cfg.lifecycle && e.dis && ps > e.dis) continue;
        const period = f === "Q" ? `${y}-Q${m / 3}` : ymStr;
        const steps = [];
        if (cfg.lifecycle && e.inc && ps < e.inc) steps.push(`first period runs from registration on ${nice(e.inc)}`);
        if (cfg.lifecycle && e.dis && pe >= e.dis && ps <= e.dis) steps.push(`last period: the entity is dissolved on ${nice(e.dis)}`);
        steps.unshift(`period ends ${nice(pe)}, nominal due ${nice(R.vat(pe))}`);
        push(e, "VAT", period, R.vat(pe), `${R.vatRule} (${f === "Q" ? "quarterly" : "monthly"}); closed day: ${dirText(cfg.localDirection ? R.dir : 1)}`, steps);
      }
      // CIT for fiscal years ending 2024 to 2026
      const fyEnd = cfg.fyFromFacts ? e.fyEnd : "12-31";
      for (const y of [2024, 2025, 2026]) {
        const fy = `${y}-${fyEnd}`;
        if (cfg.lifecycle && e.inc && fy < e.inc) continue;
        if (cfg.lifecycle && e.dis && fy > e.dis) continue;
        const [Y, M] = shiftMonth(y, +fyEnd.slice(0, 2), R.citMonths); let nominal = eom(Y, M);
        const steps = [`fiscal year ends ${nice(fy)}, nominal due ${nice(nominal)}`];
        const ext = cfg.extensions === "entity" ? (e.ext && e.ext.fy === fy ? e.ext : null)
          : cfg.extensions === "country" ? (ENTITIES.find((x) => x.c === e.c && x.ext && x.ext.fy === fy) || {}).ext || null : null;
        if (ext) { steps.push(`extension letter ${ext.ref}${ext === e.ext ? "" : ` (granted to ${ENTITIES.find((x) => x.ext === ext).id}, not this entity)`} moves it to ${nice(ext.to)}`); nominal = ext.to; }
        push(e, "CIT", `FY to ${fy}`, nominal, `${R.citRule}; closed day: ${dirText(cfg.localDirection ? R.dir : 1)}`, steps);
      }
      if (cfg.lifecycle && e.dis && R.finalRule) {
        const nominal = addMonthsSameDay(e.dis, 3);
        push(e, "CIT-final", `Final to ${e.dis}`, nominal, `${R.finalRule}; closed day: ${dirText(cfg.localDirection ? R.dir : 1)}`, [`dissolved ${nice(e.dis)}, nominal due ${nice(nominal)}`]);
      }
      if (cfg.lifecycle && cfg.firstYearReg && e.inc && R.regRule) {
        const nominal = addDays(e.inc, 30);
        push(e, "REG", `Opening ${e.inc}`, nominal, `${R.regRule}; closed day: ${dirText(cfg.localDirection ? R.dir : 1)}`, [`incorporated ${nice(e.inc)}, nominal due ${nice(nominal)}`]);
      }
    }
    return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.entity < b.entity ? -1 : 1));
  }

  // ---------- gold calendar and the trap behind each date ----------
  const keyOf = (r) => `${r.entity}|${r.filing}|${r.period}`;
  function trapOf(r) {
    const e = ENT[r.entity];
    if (r.filing === "REG" || (e.inc && r.filing === "VAT" && r.period === e.inc.slice(0, 7))) return "New entity";
    if (r.filing === "CIT-final" || (e.dis && r.filing === "VAT" && r.period === e.dis.slice(0, 7))) return "Dissolved entity";
    if (r.filing === "CIT" && e.fyEnd !== "12-31") return "Non-calendar fiscal year";
    if (r.filing === "CIT" && e.ext) return "Entity-specific extension";
    if (r.filing === "CIT" && ENTITIES.some((x) => x !== e && x.c === e.c && x.ext)) return "Sister company, no extension";
    if (r.filing === "VAT" && e.vat.length > 1 && /^\d{4}-\d{2}$/.test(r.period)) return "VAT period change";
    if (r.steps.some((s) => /holiday/.test(s))) return "Holiday shift";
    if (r.due !== r.nominal) return "Weekend shift (looks wrong, is right)";
    const other = ENTITIES.map((x) => x.c).filter((c) => c !== e.c && J[c].holidays[r.due]);
    if (other.length) return "Holiday in another country only";
    return "Plain rule";
  }
  const GOLD = generate(GOLD_CFG).map((r) => Object.assign(r, { trap: trapOf(r) }));
  const GOLD_BY = new Map(GOLD.map((r) => [keyOf(r), r]));
  const TRAPS = [...new Set(GOLD.map((r) => r.trap))];

  // ---------- two synthetic calendar versions ----------
  const VERSIONS = {
    "Calendar v1: country templates only": {
      note: "Synthetic generator. One template per country: calendar fiscal years, weekends moved forward, no holidays, no entity facts (extensions, VAT changes, incorporation, dissolution).",
      cfg: { fyFromFacts: false, holidays: false, localDirection: false, vatChanges: false, lifecycle: false, firstYearReg: false, extensions: "none" },
    },
    "Calendar v2: entity facts loaded": {
      note: "Synthetic generator. Adds fiscal year ends, local holidays and shift direction, the VAT change, dissolution and first periods. Applies extension letters per country instead of per entity, and has no opening registration rule.",
      cfg: { fyFromFacts: true, holidays: true, localDirection: true, vatChanges: true, lifecycle: true, firstYearReg: false, extensions: "country" },
    },
  };
  const strip = (rows) => rows.map((r) => ({ entity: r.entity, filing: r.filing, period: r.period, due: r.due }));
  Object.values(VERSIONS).forEach((v) => (v.rows = strip(generate(v.cfg))));

  // Why a deadline should not exist, from the entity facts.
  function whyExtra(r) {
    const e = ENT[r.entity]; if (!e) return "unknown entity";
    if (!FILING[r.filing]) return "unknown filing type";
    if (r.filing === "VAT") {
      if (e.inc && r.period < e.inc.slice(0, 7)) return `period before the entity existed (incorporated ${e.inc})`;
      if (e.dis && r.period > e.dis.slice(0, 7)) return `period after dissolution (${e.dis})`;
      if (/Q/.test(r.period) && e.vat.length > 1) return "quarterly period after the switch to monthly VAT";
      return "no such VAT period for this entity";
    }
    if (r.filing === "CIT") {
      const fy = String(r.period).replace("FY to ", "");
      if (e.inc && fy < e.inc) return `fiscal year ended before incorporation (${e.inc})`;
      if (fy.slice(5) !== e.fyEnd) return `this entity's fiscal year ends ${e.fyEnd}, not ${fy.slice(5)}`;
      return "no such fiscal year in 2026";
    }
    return "not an obligation of this entity in 2026";
  }

  function score(rows) {
    const seen = new Set(), res = [], extras = [];
    for (const r of rows) {
      const k = keyOf(r), g = GOLD_BY.get(k);
      if (seen.has(k)) { extras.push({ r, why: "duplicate row" }); continue; }
      seen.add(k);
      if (!g) { extras.push({ r, why: whyExtra(r) }); continue; }
      res.push({ g, r, ok: r.due === g.due, off: isoOk(r.due) ? daysBetween(g.due, r.due) : null });
    }
    const got = new Map(res.map((x) => [keyOf(x.g), x]));
    const rowsAll = GOLD.map((g) => got.get(keyOf(g)) || { g, missing: true });
    const right = rowsAll.filter((x) => x.ok).length, missed = rowsAll.filter((x) => x.missing).length;
    const wrong = rowsAll.filter((x) => !x.missing && !x.ok);
    const late = wrong.filter((x) => x.off === null || x.off > 0).length;
    const byTrap = TRAPS.map((t) => { const xs = rowsAll.filter((x) => x.g.trap === t); return { t, n: xs.length, ok: xs.filter((x) => x.ok).length }; });
    return { rowsAll, extras, right, missed, wrong: wrong.length, late, early: wrong.length - late, byTrap };
  }

  // ---------- rendering ----------
  let current = Object.keys(VERSIONS)[0], openEnt = "E3", lastScore = null;
  const fmtJSON = (rows) => "[\n" + rows.map((r) => " " + JSON.stringify(r)).join(",\n") + "\n]";
  const card = (label, val, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div><div class="note">${note}</div></div>`;
  const entName = (id) => (ENT[id] ? `<span class="mono">${id}</span> ${esc(ENT[id].name)}` : `<span class="mono">${esc(id)}</span>`);

  function drawTabs() {
    const names = Object.keys(VERSIONS);
    $("kyn-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    $("kyn-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n;
      $("kyn-ta").value = current === "__own" ? fmtJSON([{ entity: "E1", filing: "VAT", period: "2026-Q1", due: "2026-04-30" }]) : fmtJSON(VERSIONS[current].rows);
      if (current === "__own") $("kyn-raw").open = true;
      drawTabs(); run();
    }));
    $("kyn-note").textContent = current === "__own" ? "Your calendar: one row per deadline with entity id, filing type (VAT, CIT, CIT-final, REG), period and due date (YYYY-MM-DD)." : VERSIONS[current].note;
  }

  function timeline(s) {
    const W = 900, L = 150, R = 16, rowH = 34, top = 26, H = top + ENTITIES.length * rowH + 8;
    const x = (d) => L + ((W - L - R) * Math.max(0, Math.min(364, daysBetween(WIN[0], d)))) / 364;
    const y = (id) => top + ENTITIES.findIndex((e) => e.id === id) * rowH + rowH / 2;
    let g = "";
    for (let m = 1; m <= 12; m++) { const d = `2026-${pad(m)}-01`; g += `<line x1="${x(d)}" x2="${x(d)}" y1="${top - 6}" y2="${H - 6}" style="stroke:#ecebe5"/><text x="${x(d) + 3}" y="${top - 10}" style="font-size:11px;fill:#5d6170">${MON[m - 1]}</text>`; }
    ENTITIES.forEach((e) => { g += `<text x="0" y="${y(e.id) + 4}" style="font-size:12px;fill:#17181c">${e.id} ${esc(e.name.replace("Tavirel ", ""))}</text><line x1="${L}" x2="${W - R}" y1="${y(e.id)}" y2="${y(e.id)}" style="stroke:#e3e1da"/>`; });
    for (const r of s.rowsAll) {
      const gx = x(r.g.due), gy = y(r.g.entity), tip = `${r.g.entity} ${r.g.filing} ${r.g.period}: due ${r.g.due}`;
      if (r.missing) g += `<circle cx="${gx}" cy="${gy}" r="6" style="fill:#fff;stroke:var(--bad);stroke-width:2"><title>missed: ${esc(tip)}</title></circle>`;
      else if (r.ok) g += `<circle cx="${gx}" cy="${gy}" r="5" style="fill:var(--good)"><title>right: ${esc(tip)}</title></circle>`;
      else if (isoOk(r.r.due)) { const vx = x(r.r.due); g += `<line x1="${gx}" x2="${vx}" y1="${gy}" y2="${gy}" style="stroke:var(--bad);stroke-width:2"/><circle cx="${gx}" cy="${gy}" r="4" style="fill:#fff;stroke:var(--good);stroke-width:2"><title>${esc(tip)}</title></circle><circle cx="${vx}" cy="${gy}" r="5" style="fill:var(--bad)"><title>wrong: this version says ${esc(r.r.due)} (${r.off > 0 ? "+" : ""}${r.off} days); ${esc(tip)}</title></circle>`; }
    }
    for (const xr of s.extras) if (ENT[xr.r.entity] && isoOk(xr.r.due)) { const vx = x(xr.r.due), vy = y(xr.r.entity); g += `<rect x="${vx - 5}" y="${vy - 5}" width="10" height="10" transform="rotate(45 ${vx} ${vy})" style="fill:var(--warn)"><title>should not exist: ${esc(xr.r.entity + " " + xr.r.filing + " " + xr.r.period + " " + xr.r.due)}</title></rect>`; }
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="2026 filing calendar by entity">${g}</svg>
      <p class="note small" style="margin:6px 0 0"><span style="color:var(--good)">●</span> right · <span style="color:var(--bad)">●</span> wrong date, joined to the right date <span style="color:var(--good)">○</span> · <span style="color:var(--bad)">○</span> missed · <span style="color:var(--warn)">◆</span> should not exist. Hover a mark for the filing.</p>`;
  }

  function run() {
    let rows;
    try { rows = JSON.parse($("kyn-ta").value); if (!Array.isArray(rows)) throw new Error("expected a JSON array of deadlines"); rows = rows.filter((r) => r && typeof r === "object"); $("kyn-msg").textContent = ""; }
    catch (e) { $("kyn-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    const s = score(rows); lastScore = s;
    $("kyn-stats").innerHTML =
      card("Deadlines right", `${s.right}<small> / ${GOLD.length}</small>`, "entity, filing, period and date all match", s.right < GOLD.length) +
      card("Missed deadlines", s.missed, "real filings with no date in this calendar", s.missed) +
      card("Wrong dates", s.wrong, `${s.late} later than the real date · ${s.early} earlier`, s.wrong) +
      card("Should not exist", s.extras.length, "deadlines for periods, years or entities that have none", s.extras.length) +
      card("Would be filed late", s.missed + s.late, "missed plus dated after the real deadline, if this calendar were trusted", s.missed + s.late) +
      card("Entities fully right", `${ENTITIES.filter((e) => s.rowsAll.filter((x) => x.g.entity === e.id).every((x) => x.ok) && !s.extras.some((xr) => xr.r.entity === e.id)).length}<small> / ${ENTITIES.length}</small>`, "every filing of the entity right, nothing extra", ENTITIES.some((e) => !s.rowsAll.filter((x) => x.g.entity === e.id).every((x) => x.ok) || s.extras.some((xr) => xr.r.entity === e.id)));
    $("kyn-time").innerHTML = timeline(s);
    $("kyn-traps").innerHTML = s.byTrap.map((b) => `<div style="margin:7px 0"><div class="row small" style="justify-content:space-between"><span>${esc(b.t)}</span><span class="mono">${b.ok}/${b.n}</span></div><div class="bar"><span style="width:${(100 * b.ok) / b.n}%;background:${b.ok === b.n ? "var(--good)" : "var(--bad)"}"></span></div></div>`).join("");
    const probs = s.rowsAll.filter((x) => !x.ok);
    $("kyn-fails").innerHTML = (probs.length || s.extras.length) ? `<table><tr><th>Entity</th><th>Filing</th><th>Result</th><th>Rule behind the right date</th></tr>${probs.map((x) => `<tr><td class="small">${entName(x.g.entity)}</td><td class="small">${FILING[x.g.filing]} <span class="mono">${esc(x.g.period)}</span></td>
      <td class="small">${x.missing ? '<span class="pill bad">missed</span>' : `<span class="pill bad">wrong date</span> <span class="mono">${esc(x.r.due)}</span>${x.off === null ? "" : ` (${x.off > 0 ? x.off + " days late" : -x.off + " days early"})`}`}<div class="mono">right: ${x.g.due}</div></td>
      <td class="small"><span class="pill info">${esc(x.g.trap)}</span> ${esc(x.g.rule)}.<div class="note">${x.g.steps.map(esc).join("; ")}</div></td></tr>`).join("")}
      ${s.extras.map((xr) => `<tr><td class="small">${entName(xr.r.entity)}</td><td class="small">${esc(FILING[xr.r.filing] || xr.r.filing)} <span class="mono">${esc(xr.r.period)}</span></td><td class="small"><span class="pill warn">should not exist</span> <span class="mono">${esc(xr.r.due)}</span></td><td class="small">${esc(xr.why)}</td></tr>`).join("")}</table>`
      : '<p class="small"><span class="pill good">every deadline right, nothing extra</span></p>';
    drawEntity();
  }

  function drawEntity() {
    const e = ENT[openEnt], R = J[e.c], s = lastScore;
    const facts = [["Jurisdiction", `${R.name} (invented)`], ["Fiscal year ends", `${e.fyEnd.slice(3)} ${MON[+e.fyEnd.slice(0, 2) - 1]}`],
      ["VAT periods", e.vat.map((v, i) => (i ? `${v.f === "M" ? "monthly" : "quarterly"} from ${v.from}` : v.f === "M" ? "monthly" : "quarterly")).join(", then ")],
      ["Incorporated", e.inc || "before 2025"], ["Dissolved", e.dis || "no"], ["Extension letters", e.ext ? `${e.ext.ref}: CIT for FY to ${e.ext.fy} moved to ${e.ext.to}` : "none"],
      ["Filing owner", e.owner], ["Closed-day rule", `${dirText(R.dir)}; holidays ${Object.entries(R.holidays).map(([d, n]) => `${d} ${n}`).join(", ")}`]];
    $("kyn-facts").innerHTML = `<table>${facts.map(([k, v]) => `<tr><th style="width:38%">${k}</th><td class="small">${esc(v)}</td></tr>`).join("")}</table>`;
    const rows = s.rowsAll.filter((x) => x.g.entity === e.id), ex = s.extras.filter((xr) => xr.r.entity === e.id);
    $("kyn-cal").innerHTML = `<table><tr><th>Filing</th><th>Right date and how it is worked out</th><th>This version</th></tr>${rows.map((x) => `<tr><td class="small">${FILING[x.g.filing]}<div class="mono">${esc(x.g.period)}</div></td>
      <td class="small"><b class="mono">${x.g.due}</b> <span class="pill info">${esc(x.g.trap)}</span><div class="note">${x.g.steps.map(esc).join("; ")}</div></td>
      <td class="small">${x.missing ? '<span class="pill bad">missed</span>' : x.ok ? '<span class="pill good">right</span>' : `<span class="pill bad">${esc(x.r.due)}</span>`}</td></tr>`).join("")}
      ${ex.map((xr) => `<tr><td class="small">${esc(FILING[xr.r.filing] || xr.r.filing)}<div class="mono">${esc(xr.r.period)}</div></td><td class="small note">${esc(xr.why)}</td><td class="small"><span class="pill warn">should not exist</span> <span class="mono">${esc(xr.r.due)}</span></td></tr>`).join("")}</table>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("kyn-ent").innerHTML = ENTITIES.map((e) => `<option value="${e.id}"${e.id === openEnt ? " selected" : ""}>${e.id} · ${esc(e.name)} · ${J[e.c].name}</option>`).join("");
    $("kyn-ent").value = openEnt;
    $("kyn-ent").onchange = () => { openEnt = $("kyn-ent").value; drawEntity(); };
    $("kyn-fmt").innerHTML = `Format: <code>[{"entity": "E1", "filing": "VAT", "period": "2026-Q1", "due": "2026-05-04"}, ...]</code>. Filing is VAT, CIT, CIT-final or REG. Period is <code>YYYY-Qn</code> or <code>YYYY-MM</code> for VAT, <code>FY to YYYY-MM-DD</code> for CIT, <code>Final to YYYY-MM-DD</code> and <code>Opening YYYY-MM-DD</code> for the others. Rows are matched on entity, filing and period, then the date is compared.`;
    $("kyn-ta").value = fmtJSON(VERSIONS[current].rows);
    $("kyn-go").onclick = run;
    drawTabs(); run();
  });

  // exposed for the Node test harness only
  if (typeof window !== "undefined") window.__kyn = { GOLD, VERSIONS, ENTITIES, TRAPS, score, generate, GOLD_CFG };
})();
