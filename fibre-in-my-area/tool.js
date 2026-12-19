/* Broadband availability data checks (demo). Synthetic coverage lists from four invented networks and one reseller
   for four made-up postcodes, with problems planted on purpose: a split postcode, flats served by different networks,
   a stale list, address variants, new-builds missing from every list and conflicting speed claims. A careful matcher
   joins rows to an address register, shows only what the rows support and flags the rest; a naive matcher is scored
   next to it against availability set by hand. All networks, streets and postcodes are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-15";
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const range = (a, b, s = 1) => { const o = []; for (let i = a; i <= b; i += s) o.push(i); return o; };

  // Address register (synthetic). "added" is when the address first appeared in the register.
  const OLD = "2001-01-01", REG = [];
  const R = (pc, addr, added, truth) => REG.push({ pc, addr, added, truth });
  const ASH = ["Ashgrove Access", "FTTP", 900], KES = (s) => ["Kestrel Cable", "Cable", s], TOL = ["Tollan Fibre", "FTTP", 900], BRK = ["Brackwater Full Fibre", "FTTP", 1000];
  range(1, 12).forEach((n) => R("XQ1 3AD", `${n} Fennick Road`, OLD, n % 2 ? [ASH] : [KES(1000)]));
  range(1, 6).forEach((k) => R("XQ1 7HT", `Flat ${k}, Marlow Court, 9 Quill Street`, OLD, k <= 3 ? (k <= 2 ? [ASH, KES(500)] : [ASH]) : [BRK]));
  [7, 11].forEach((n) => R("XQ1 7HT", `${n} Quill Street`, OLD, [ASH]));
  range(2, 20, 2).forEach((n) => R("XQ2 4BN", `${n} Hollin Lane`, OLD, [TOL]));
  range(1, 8).forEach((n) => R("XQ2 9EW", `${n} Wrenfield Close`, n <= 4 ? "2025-05-20" : "2026-10-02", [BRK]));
  R("XQ2 9EW", "10 Wrenfield Close", OLD, []);

  // Coverage lists as each source exports them (synthetic). Row: [postcode, address as written, status, tech, Mbps].
  const FEEDS = [
    { source: "Ashgrove Access coverage export", network: "Ashgrove Access", exported: "2026-11-20", rows: [
      ["XQ1 3AD", "ALL PREMISES", "live", "FTTP", 900],
      ...[1, 2, 3].map((k) => ["XQ1 7HT", `FLAT ${k} MARLOW COURT 9 QUILL ST`, "live", "FTTP", 900]),
      ["XQ1 7HT", "7 Quill Street", "live", "FTTP", 900], ["XQ1 7HT", "11 QUILL ST.", "live", "FTTP", 900]] },
    { source: "Kestrel Cable serviceable list", network: "Kestrel Cable", exported: "2026-12-01", rows: [
      ...[2, 4, 6].map((n) => ["XQ1 3AD", `${n} Fennick Road`, "live", "Cable", 1000]),
      ["XQ1 3AD", "8 FENNICK RD", "live", "Cable", 1000], ["XQ1 3AD", "10 Fennick Rd", "live", "Cable", 1000], ["XQ1 3AD", "12 fennick road", "live", "Cable", 1000],
      ["XQ1 7HT", "Marlow Court, 9 Quill Street", "live", "Cable", 500]] },
    { source: "Tollan Fibre build list", network: "Tollan Fibre", exported: "2026-03-12", rows: [
      ...range(2, 12, 2).map((n) => ["XQ2 4BN", `${n} Hollin Lane`, "live", "FTTP", 900]),
      ...range(14, 20, 2).map((n) => ["XQ2 4BN", `${n} Hollin Lane`, "planned", "FTTP", 900])] },
    { source: "Linkmere reseller price list", network: "Tollan Fibre", exported: "2026-11-30", rows: [
      ["XQ2 4BN", "2 Hollin Ln", "live", "FTTP", 2000], ["XQ2 4BN", "4 Hollin Ln", "live", "FTTP", 2000], ["XQ2 4BN", "6 Hollin Lane", "live", "FTTP", 2000]] },
    { source: "Brackwater Full Fibre address file", network: "Brackwater Full Fibre", exported: "2026-08-15", rows: [
      ["XQ1 7HT", "4/9 Quill Street", "live", "FTTP", 1000], ["XQ1 7HT", "Apartment 5, 9 Quill St", "live", "FTTP", 1000], ["XQ1 7HT", "Flat 6, Marlow Court, 9 Quill Street", "live", "FTTP", 1000],
      ...range(1, 4).map((n) => ["XQ2 9EW", `${n} Wrenfield Close`, "live", "FTTP", 1000])] },
  ];
  const PLANTED = { "XQ1 3AD": "Split postcode: one network lists the whole postcode, but only odd numbers have its full fibre",
    "XQ1 7HT": "Flats in one building on different networks, a building-level cable row, and address variants",
    "XQ2 4BN": "A list exported months ago with streets still marked planned, and a reseller quoting a different speed",
    "XQ2 9EW": "New-builds added after every list was exported" };

  // Address parsing: flat number, house number, street (abbreviations expanded); building names before the number are dropped.
  const ABBR = { rd: "road", st: "street", ln: "lane", cl: "close", ave: "avenue" };
  function parse(raw) {
    let s = raw.toLowerCase().replace(/[.,]/g, " ").replace(/\s+/g, " ").trim(), flat = null, m;
    if (s === "all premises") return { level: "postcode" };
    if ((m = s.match(/^(\d+)\s*\/\s*(\d+)\s+(.*)$/))) { flat = m[1]; s = m[2] + " " + m[3]; }
    if ((m = s.match(/\b(?:flat|apartment|apt)\s+(\d+)\b/))) { flat = m[1]; s = s.replace(m[0], " "); }
    const w = s.split(" ").filter(Boolean).map((x) => ABBR[x] || x), i = w.findIndex((x) => /^\d+$/.test(x));
    return { num: i >= 0 ? w[i] : null, street: w.slice(i + 1).join(" "), flat };
  }
  const key = (pc, p) => `${pc.replace(/\s/g, "").toUpperCase()}|${p.num}|${p.street}|${p.flat || ""}`;
  REG.forEach((a) => { a.p = parse(a.addr); a.key = key(a.pc, a.p); a.truthMap = Object.fromEntries(a.truth.map(([n, t, s]) => [n, { tech: t, speed: s }])); });
  const ROWS = FEEDS.flatMap((f, fi) => f.rows.map(([pc, addr, status, tech, speed]) => ({ fi, network: f.network, pc, addr, status, tech, speed, p: parse(addr) })));

  function careful(a, staleDays) {
    const net = {}, cautions = [];
    for (const r of ROWS) {
      if (r.pc !== a.pc) continue;
      let level = null;
      if (r.p.level === "postcode") level = "postcode";
      else if (key(r.pc, r.p) === a.key) level = "address";
      else if (!r.p.flat && a.p.flat && r.p.num === a.p.num && r.p.street === a.p.street) level = "building";
      if (level) (net[r.network] = net[r.network] || []).push({ ...r, level, age: days(FEEDS[r.fi].exported, TODAY) });
    }
    const shown = {}, face = {};
    for (const [n, rs] of Object.entries(net)) {
      rs.filter((r) => r.status === "live").forEach((r) => (face[n] = { tech: r.tech, speed: Math.max(r.speed, face[n] ? face[n].speed : 0) }));
      const ad = rs.filter((r) => r.level === "address");
      if (!ad.length) { cautions.push(`${n}: listed for the ${rs[0].level === "building" ? "building, not this flat" : "whole postcode, not this address"} (${FEEDS[rs[0].fi].source})`); continue; }
      const live = ad.filter((r) => r.status === "live"), stale = ad.filter((r) => r.age > staleDays);
      if (stale.length) cautions.push(`${n}: ${FEEDS[stale[0].fi].source} is ${stale[0].age} days old${stale.some((r) => r.status === "planned") ? " and says planned; it may be live now" : ""}`);
      if (!live.length) { if (!stale.length) shown[n] = { status: "planned", tech: ad[0].tech, speed: ad[0].speed }; continue; }
      const speeds = [...new Set(live.map((r) => r.speed))];
      if (speeds.length > 1) cautions.push(`${n}: speed claims differ (${live.map((r) => `${r.speed} Mbps in ${FEEDS[r.fi].source}`).join(" vs ")})`);
      shown[n] = { status: "live", tech: live[0].tech, speed: Math.min(...speeds) };
    }
    const pcFeeds = FEEDS.filter((f) => f.rows.some((r) => r[0] === a.pc)), newest = pcFeeds.map((f) => f.exported).sort().pop();
    if (newest && a.added > newest) cautions.push(`address added to the register on ${a.added}, after the newest list for ${a.pc} (${newest}); availability unknown`);
    return { shown, face, cautions };
  }
  const canon = (s) => s.toLowerCase().replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
  function naive(a) {
    const shown = {};
    for (const r of ROWS) if (r.pc === a.pc && r.status === "live" && (r.p.level === "postcode" || canon(r.addr) === canon(a.addr))) shown[r.network] = { status: "live", tech: r.tech, speed: Math.max(r.speed, shown[r.network] ? shown[r.network].speed : 0) };
    return { shown, face: shown, cautions: [] };
  }
  const liveSet = (m) => Object.entries(m).filter(([, v]) => !v.status || v.status === "live").map(([n, v]) => `${n}|${v.speed}`).sort().join(";");
  function verdict(a, res) {
    const truth = liveSet(a.truthMap), fp = Object.keys(res.shown).filter((n) => res.shown[n].status === "live" && !a.truthMap[n]);
    if (res.cautions.length) return { v: "flag", warranted: liveSet(res.face) !== truth, fp: [] };
    return { v: liveSet(res.shown) === truth ? "right" : "wrong", fp };
  }
  function evalAll(fn) {
    const out = { right: 0, wrong: 0, flagW: 0, flagU: 0, fp: 0, per: [] };
    for (const a of REG) { const res = fn(a), v = verdict(a, res); out.per.push({ a, res, v });
      if (v.v === "right") out.right++; else if (v.v === "wrong") out.wrong++; else v.warranted ? out.flagW++ : out.flagU++; out.fp += v.fp.length; }
    return out;
  }

  const pill = (k, t) => `<span class="pill ${k}">${esc(t)}</span>`;
  const short = (n) => n.split(" ")[0];
  const netList = (m) => Object.keys(m).length ? Object.entries(m).map(([n, v]) => `${pill(v.status === "planned" ? "info" : "good", short(n))} <span class="small">${v.tech} ${v.speed}${v.status === "planned" ? " planned" : ""}</span>`).join("<br>") : '<span class="note">no full fibre or cable</span>';
  const vPill = (v) => v.v === "right" ? pill("good", "right") : v.v === "wrong" ? pill("bad", "wrong") : pill("warn", v.warranted ? "flagged, needed" : "flagged, not needed");
  const COL = { right: "#1f7a4d", wrong: "#b3261e", flagW: "#c98a1a", flagU: "#e7c77c" };
  const col = (v) => (v.v === "flag" ? (v.warranted ? COL.flagW : COL.flagU) : COL[v.v]);
  function strip(C, N, pcs) {
    const list = REG.filter((a) => pcs.includes(a.pc)), W = Math.max(list.length * 22 + 90, 300);
    let s = `<svg viewBox="0 0 ${W} 74" width="100%" role="img" aria-label="Verdict per address">`;
    [["Careful", C], ["Naive", N]].forEach(([lab, E], row) => { s += `<text x="0" y="${row * 34 + 20}" font-size="12" fill="#5d6170">${lab}</text>`;
      list.forEach((a, i) => { const p = E.per.find((x) => x.a === a); s += `<rect x="${80 + i * 22}" y="${row * 34 + 6}" width="18" height="22" rx="3" fill="${col(p.v)}"><title>${esc(a.addr)}: ${p.v.v}</title></rect>`; }); });
    return s + `</svg><div class="row small note" style="gap:12px">${[["right", COL.right], ["wrong (shown with confidence)", COL.wrong], ["flagged, needed", COL.flagW], ["flagged, not needed", COL.flagU]].map(([l, c]) => `<span><span style="display:inline-block;width:11px;height:11px;border-radius:2px;background:${c};vertical-align:middle"></span> ${l}</span>`).join("")}</div>`;
  }
  function render() {
    const staleDays = +document.getElementById("fima-stale").value, pcSel = document.getElementById("fima-pc").value;
    document.getElementById("fima-stale-v").textContent = staleDays;
    const C = evalAll((a) => careful(a, staleDays)), N = evalAll(naive), pcs = pcSel === "all" ? Object.keys(PLANTED) : [pcSel];
    const card = (lab, E) => `<div class="card"><div class="label">${lab}</div><div class="stat">${E.right}<small> of ${REG.length} right</small></div><div class="small">${pill("bad", E.wrong + " wrong")} ${pill("warn", E.flagW + E.flagU + " flagged")} <span class="note">(${E.flagW} needed, ${E.flagU} not)</span></div><div class="small note" style="margin-top:4px">${E.fp} network${E.fp === 1 ? "" : "s"} shown as available where they are not</div></div>`;
    document.getElementById("fima-stats").innerHTML = `<div class="grid2">${card("Careful matcher", C)}${card("Naive matcher (exact text, takes every row at face value)", N)}</div><p class="small note" style="margin-top:8px">A flag is needed when reading every matching row at face value (postcode and building rows included, the highest speed claim, planned treated as not live) would give the wrong answer for that address.</p>`;
    document.getElementById("fima-strip").innerHTML = strip(C, N, pcs);
    document.getElementById("fima-table").innerHTML = pcs.map((pc) => `<div class="label" style="margin-top:14px">${pc} · ${esc(PLANTED[pc])}</div><div class="tablewrap"><table><tr><th>Address (register)</th><th>True availability (set by hand)</th><th>Careful matcher</th><th>Naive matcher</th></tr>${REG.filter((a) => a.pc === pc).map((a) => {
      const c = C.per.find((x) => x.a === a), n = N.per.find((x) => x.a === a);
      return `<tr><td class="small"><b>${esc(a.addr)}</b>${a.added !== OLD ? `<br><span class="note">added ${a.added}</span>` : ""}</td><td>${netList(a.truthMap)}</td><td>${vPill(c.v)}<br>${netList(c.res.shown)}${c.res.cautions.map((x) => `<div class="small note">⚠ ${esc(x)}</div>`).join("")}</td><td>${vPill(n.v)}<br>${netList(n.res.shown)}</td></tr>`; }).join("")}</table></div>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("fima-pc").innerHTML = '<option value="all">All four postcodes</option>' + Object.keys(PLANTED).map((pc) => `<option value="${pc}">${pc}</option>`).join("");
    document.getElementById("fima-feeds").innerHTML = FEEDS.map((f) => `<div class="card" style="margin-top:10px"><div class="row"><b>${esc(f.source)}</b> ${pill("info", f.network)} <span class="small note">exported ${f.exported} (${days(f.exported, TODAY)} days before the check on ${TODAY})</span></div><div class="tablewrap" style="margin-top:6px"><table><tr><th>Postcode</th><th>Address as written</th><th>Status</th><th>Tech</th><th>Mbps</th></tr>${f.rows.map((r) => `<tr>${r.map((c) => `<td class="small">${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div></div>`).join("");
    ["fima-stale", "fima-pc"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("fima-pc").onchange = render;
    render();
  });
})();
