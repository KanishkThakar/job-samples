/* Listing coverage checks (demo). Synthetic firm career pages and campus program details are the source of truth;
   two weekly snapshots of a job board's summer associate listings are compared with them. The checker normalises firm
   names, office names and date formats, then flags missing firms and offices, extra offices, wrong open and close
   dates, listings live after a program closed and open programs not shown as live, and writes a weekly report.
   Planted labels score the checker against a naive exact-match comparison. Firms and dates are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const D0 = Date.UTC(2026, 0, 1), DAY = 86400000;
  const iso = (d) => new Date(D0 + d * DAY).toISOString().slice(0, 10), dn = (s) => Math.round((Date.parse(s + "T00:00:00Z") - D0) / DAY);
  const A = ["Qorlenn", "Zavrit", "Ostrevan", "Brennix", "Tuvardi", "Malquor", "Ydrell", "Vosquin", "Krelmont", "Durravek", "Pexalon", "Ulvane", "Xorbeck", "Quillon", "Travensk", "Morquell", "Ezzarine", "Galvorne", "Hyskar", "Wendrix"];
  const OFFICES = ["New York", "Chicago", "Washington DC", "Los Angeles", "Boston", "Houston", "San Francisco", "Dallas", "Atlanta", "Miami"];
  // Source of truth: what each firm's careers page and campus program details say.
  function makeSource() {
    const r = rng(41); const firms = [];
    for (let i = 0; i < 20; i++) {
      const id = "F" + String(i + 1).padStart(2, "0"), name = `${A[i]} ${A[(i * 7 + 3) % 20]} ${r() < 0.5 ? "LLP" : "& Partners LLP"}`;
      const n = 1 + Math.floor(r() * 3), offs = [];
      while (offs.length < n) { const o = OFFICES[Math.floor(r() * OFFICES.length)]; if (!offs.includes(o)) offs.push(o); }
      const progs = offs.map((o) => { const open = dn("2026-10-05") + Math.floor(r() * 100); return { office: o, open, close: open + 28 + Math.floor(r() * 9) * 7, closedEarly: null }; });
      firms.push({ id, name, attorneys: i === 19 ? 92 : 110 + Math.floor(r() * 120) * 10, progs });
    }
    return firms;
  }
  const BASE = makeSource();
  const WEEKS = [
    { label: "Week of 2026-12-07", check: dn("2026-12-07") },
    { label: "Week of 2026-12-14", check: dn("2026-12-14") },
  ];
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const prog = (src, f, o) => src.find((x) => x.id === f).progs.find((p) => p.office === o);
  // Week 2 source changes: one firm opens applications early, one program closes early.
  function sourceFor(w) {
    const s = clone(BASE);
    if (w === 1) { prog(s, "F11", "Washington DC").open = dn("2026-12-10"); prog(s, "F13", "New York").closedEarly = dn("2026-12-11"); }
    return s;
  }
  const status = (p, check) => (p.closedEarly !== null && p.closedEarly <= check) || check > p.close ? "closed" : check >= p.open ? "open" : "not open yet";
  // Listings: the correct listing for every in-scope program, written with harmless format noise, then planted errors.
  const NAMEV = [(n) => n, (n) => n.replace(" & ", " and "), (n) => n.replace(/,? LLP$/, ""), (n) => n.toUpperCase(), (n) => n.replace(" LLP", ", L.L.P.")];
  const OFFV = { "New York": ["New York", "NYC", "New York City"], "Washington DC": ["Washington DC", "Washington, D.C.", "DC"], "Los Angeles": ["Los Angeles", "LA"], "San Francisco": ["San Francisco", "SF"] };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DATEV = [(d) => iso(d), (d) => { const t = new Date(D0 + d * DAY); return `${MON[t.getUTCMonth()]} ${t.getUTCDate()}, ${t.getUTCFullYear()}`; }, (d) => { const t = new Date(D0 + d * DAY); return `${String(t.getUTCMonth() + 1).padStart(2, "0")}/${String(t.getUTCDate()).padStart(2, "0")}/${t.getUTCFullYear()}`; }];
  // Planted errors per week. Each has the issue(s) a correct checker must report.
  const PLANT = [
    [
      { do: "dropFirm", f: "F05", expect: [["missing firm", "F05", "*"]] },
      { do: "dropOffice", f: "F09", i: 0, expect: [["missing office", "F09", 0]] },
      { do: "extraOffice", f: "F12", office: "Miami", expect: [["extra office", "F12", "Miami"]] },
      { do: "shiftOpen", f: "F03", i: 0, by: 7, expect: [["wrong open date", "F03", 0]] },
      { do: "shiftClose", f: "F14", i: 0, by: -14, expect: [["wrong close date", "F14", 0]] },
      { do: "forceLive", f: "F17", i: 0, expect: [["live after close", "F17", 0]] },
      { do: "addFirm", f: "F20", expect: [["below 100 attorneys", "F20", "*"]] },
    ],
    [
      { do: "dropFirm", f: "F05", expect: [["missing firm", "F05", "*"]] },
      { do: "shiftOpen", f: "F03", i: 0, by: 7, expect: [["wrong open date", "F03", 0]] },
      { do: "stale", f: "F11", i: 0, expect: [["wrong open date", "F11", 0], ["open but not live", "F11", 0]] },
      { do: "forceLive", f: "F13", i: 1, expect: [["live after close", "F13", 1]] },
      { do: "dropOffice", f: "F08", i: 1, expect: [["missing office", "F08", 1]] },
    ],
  ];
  function listingsFor(w) {
    const r = rng(500 + w), src = sourceFor(w), check = WEEKS[w].check, plants = PLANT[w], base = sourceFor(0);
    const has = (d, f) => plants.find((p) => p.do === d && p.f === f);
    const rows = [];
    for (const f of src) {
      if (f.attorneys < 100 && !has("addFirm", f.id)) continue;
      if (has("dropFirm", f.id)) continue;
      f.progs.forEach((p, i) => {
        if (plants.some((x) => x.do === "dropOffice" && x.f === f.id && x.i === i)) return;
        const st = plants.find((x) => x.do === "stale" && x.f === f.id && x.i === i);
        let open = st ? base.find((x) => x.id === f.id).progs[i].open : p.open, close = p.close;   // stale: still shows last week's page
        const so = plants.find((x) => x.do === "shiftOpen" && x.f === f.id && x.i === i), sc = plants.find((x) => x.do === "shiftClose" && x.f === f.id && x.i === i);
        if (so) open += so.by; if (sc) close += sc.by;
        let live = st ? status({ ...p, open, closedEarly: null }, check) === "open" : status(p, check) === "open";
        if (plants.some((x) => x.do === "forceLive" && x.f === f.id && x.i === i)) live = true;
        const fmt = DATEV[Math.floor(r() * 3)], ov = OFFV[p.office];
        rows.push({ firm: NAMEV[Math.floor(r() * NAMEV.length)](f.name), office: ov ? ov[Math.floor(r() * ov.length)] : p.office, opens: fmt(open), closes: fmt(close), live });
      });
      const ex = has("extraOffice", f.id); if (ex) rows.push({ firm: f.name, office: ex.office, opens: iso(f.progs[0].open), closes: iso(f.progs[0].close), live: status(f.progs[0], check) === "open" });
    }
    return rows;
  }
  // Normalisers used by the checker.
  const normFirm = (s) => String(s).toLowerCase().replace(/l\.l\.p\./g, "llp").replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").replace(/\b(llp|and partners|partners|and|the)\b/g, " ").replace(/\s+/g, " ").trim();
  const OFFALIAS = {}; OFFICES.forEach((o) => (OFFALIAS[o.toLowerCase().replace(/[^a-z]/g, "")] = o)); Object.entries(OFFV).forEach(([o, vs]) => vs.forEach((v) => (OFFALIAS[v.toLowerCase().replace(/[^a-z]/g, "")] = o)));
  const normOffice = (s) => OFFALIAS[String(s).toLowerCase().replace(/[^a-z]/g, "")] || String(s);
  function parseDay(s) {
    s = String(s).trim(); let m;
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return dn(s);
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return dn(`${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`);
    if ((m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})$/))) { const k = MON.indexOf(m[1][0].toUpperCase() + m[1].slice(1, 3).toLowerCase()); if (k >= 0) return dn(`${m[3]}-${String(k + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`); }
    return NaN;
  }
  function checkWeek(src, rows, check, smart) {
    const issues = [], key = smart ? (f) => normFirm(f) : (f) => f, okey = smart ? normOffice : (o) => o, day = smart ? parseDay : (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? dn(s) : NaN);
    const byFirm = {}; rows.forEach((r) => (byFirm[key(r.firm)] = byFirm[key(r.firm)] || []).push(r));
    const known = new Set();
    for (const f of src) {
      const k = key(f.name); known.add(k); const ls = byFirm[k] || [];
      if (f.attorneys < 100) { if (ls.length) issues.push({ type: "below 100 attorneys", f: f.id, office: "*", why: `${f.attorneys} attorneys, listed anyway` }); continue; }
      if (!ls.length) { issues.push({ type: "missing firm", f: f.id, office: "*", why: `${f.progs.length} program${f.progs.length > 1 ? "s" : ""} on the firm's page, no listing` }); continue; }
      for (const p of f.progs) {
        const l = ls.find((x) => okey(x.office) === p.office);
        if (!l) { issues.push({ type: "missing office", f: f.id, office: p.office, why: `${p.office} program ${p.open <= check ? "opened" : "opens"} ${iso(p.open)}, ${status(p, check)} now` }); continue; }
        const o = day(l.opens), c = day(l.closes), st = status(p, check);
        if (o !== p.open) issues.push({ type: "wrong open date", f: f.id, office: p.office, why: `listing says ${l.opens}, firm says ${iso(p.open)}` });
        if (c !== p.close) issues.push({ type: "wrong close date", f: f.id, office: p.office, why: `listing says ${l.closes}, firm says ${iso(p.close)}` });
        if (l.live && st === "closed") issues.push({ type: "live after close", f: f.id, office: p.office, why: p.closedEarly !== null && p.closedEarly <= check ? `firm closed it early on ${iso(p.closedEarly)}` : `deadline was ${iso(p.close)}` });
        if (!l.live && st === "open") issues.push({ type: "open but not live", f: f.id, office: p.office, why: `open since ${iso(p.open)}` });
      }
      ls.filter((l) => !f.progs.some((p) => p.office === okey(l.office))).forEach((l) => issues.push({ type: "extra office", f: f.id, office: okey(l.office), why: `listing for ${l.office}, the firm's page has no program there` }));
    }
    Object.entries(byFirm).filter(([k]) => !known.has(k)).forEach(([k, ls]) => issues.push({ type: "unknown firm", f: "? " + ls[0].firm, office: "*", why: `“${ls[0].firm}” matches no firm on the source list` }));
    return issues;
  }
  const ikey = (x) => `${x.type}|${x.f}|${x.office}`;
  function expected(w) { const src = sourceFor(w); return PLANT[w].flatMap((p) => p.expect.map(([t, f, o]) => `${t}|${f}|${typeof o === "number" ? src.find((x) => x.id === f).progs[o].office : o}`)); }
  function evalChecker(w, smart) {
    const src = sourceFor(w), rows = listingsFor(w), issues = checkWeek(src, rows, WEEKS[w].check, smart), exp = new Set(expected(w)), got = new Set(issues.map(ikey));
    return { issues, rows, src, tp: [...got].filter((k) => exp.has(k)).length, fp: [...got].filter((k) => !exp.has(k)).length, fn: [...exp].filter((k) => !got.has(k)).length, exp };
  }
  const nameOf = (src, id) => (src.find((x) => x.id === id) || { name: id }).name;
  function report(w) {
    const e = evalChecker(w, true), prev = w ? new Set(evalChecker(w - 1, true).issues.map(ikey)) : null, now = new Set(e.issues.map(ikey));
    const counts = {}; e.issues.forEach((x) => (counts[x.type] = (counts[x.type] || 0) + 1));
    const lines = [`Listing coverage report, ${WEEKS[w].label}`, `Firms on the source list: ${e.src.filter((f) => f.attorneys >= 100).length} with 100+ attorneys · programs: ${e.src.filter((f) => f.attorneys >= 100).reduce((s, f) => s + f.progs.length, 0)} · listings checked: ${e.rows.length}`, "",
      ...Object.entries(counts).map(([t, n]) => `${t}: ${n}`), ""];
    if (prev) { lines.push(`New this week: ${[...now].filter((k) => !prev.has(k)).length} · still open from last week: ${[...now].filter((k) => prev.has(k)).length} · fixed since last week: ${[...prev].filter((k) => !now.has(k)).length}`, ""); }
    e.issues.forEach((x) => lines.push(`- [${x.type}] ${nameOf(e.src, x.f)}${x.office !== "*" ? ", " + x.office : ""}: ${x.why}${prev ? (prev.has(ikey(x)) ? " (since last week)" : " (new)") : ""}`));
    if (prev) [...prev].filter((k) => !now.has(k)).forEach((k) => { const [t, f, o] = k.split("|"); lines.push(`- fixed: [${t}] ${nameOf(e.src, f)}${o !== "*" ? ", " + o : ""}`); });
    return { e, counts, text: lines.join("\n"), prev, now };
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); let w = 0;
    const tabs = $("fl-wk");
    const draw = () => {
      tabs.innerHTML = WEEKS.map((x, i) => `<button class="${i === w ? "on" : ""}" data-n="${i}">${x.label}</button>`).join("");
      const R = report(w), naive = evalChecker(w, false), e = R.e, chk = WEEKS[w].check;
      $("fl-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Issues found</div><div class="stat">${e.issues.length}</div><div class="note">${Object.entries(R.counts).map(([t, n]) => `${esc(t)} ${n}`).join(" · ")}</div></div>
        <div class="card"><div class="label">Checker against planted labels</div><div class="stat">${e.tp}/${e.exp.size}</div><div class="note">found · ${e.fp} false alarm${e.fp === 1 ? "" : "s"} · ${e.fn} missed</div></div>
        <div class="card"><div class="label">Naive exact-match comparison</div><div class="stat" style="color:var(--bad)">${naive.fp} <small>false alarms</small></div><div class="note">${naive.tp}/${naive.exp.size} planted issues found. The false alarms come from firm name, office and date formats that differ from the source page.</div></div></div>`;
      $("fl-issues").innerHTML = `<div class="tablewrap"><table><tr><th>Issue</th><th>Firm</th><th>Office</th><th>Detail</th>${R.prev ? "<th>Since</th>" : ""}</tr>${e.issues.map((x) => `<tr><td><span class="pill ${/missing|live after/.test(x.type) ? "bad" : "warn"}">${esc(x.type)}</span></td><td>${esc(nameOf(e.src, x.f))}</td><td>${x.office === "*" ? "all" : esc(x.office)}</td><td class="small">${esc(x.why)}</td>${R.prev ? `<td class="small">${R.prev.has(ikey(x)) ? "last week" : '<span class="pill info">new</span>'}</td>` : ""}</tr>`).join("")}</table></div>`;
      $("fl-report").value = R.text;
      $("fl-src").innerHTML = `<div class="tablewrap" style="max-height:320px"><table><tr><th>Firm (source page)</th><th>Attorneys</th><th>Office</th><th>Opens</th><th>Closes</th><th>Status on ${iso(chk)}</th></tr>${e.src.flatMap((f) => f.progs.map((p) => `<tr><td class="small"><span class="mono">${f.id}</span> ${esc(f.name)}</td><td>${f.attorneys}</td><td>${esc(p.office)}</td><td class="mono small">${iso(p.open)}</td><td class="mono small">${iso(p.close)}${p.closedEarly !== null ? `<br><span class="pill warn">closed early ${iso(p.closedEarly)}</span>` : ""}</td><td class="small">${status(p, chk)}</td></tr>`)).join("")}</table></div>`;
      $("fl-list").innerHTML = `<div class="tablewrap" style="max-height:320px"><table><tr><th>Listing firm</th><th>Office</th><th>Opens</th><th>Closes</th><th>Live</th></tr>${e.rows.map((l) => `<tr><td class="small">${esc(l.firm)}</td><td>${esc(l.office)}</td><td class="mono small">${esc(l.opens)}</td><td class="mono small">${esc(l.closes)}</td><td>${l.live ? "yes" : "no"}</td></tr>`).join("")}</table></div>`;
    };
    tabs.onclick = (ev) => { const b = ev.target.closest && ev.target.closest("button"); if (!b) return; w = +b.dataset.n; draw(); };
    $("fl-copy").onclick = () => { const t = $("fl-report"); t.select && t.select(); if (navigator.clipboard) navigator.clipboard.writeText(t.value); };
    draw();
  });
})();
