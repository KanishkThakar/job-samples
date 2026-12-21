/* Drawing scale and room detection test set (demo). Eight invented plan pages from one invented plan set, with hard
   cases planted on purpose: a sheet with two details at different scales, a title block that says not to scale, a
   plan scanned at a slight angle, two rooms split only by a dashed line, a room with no closed wall on one side, a
   revised sheet whose page name matches an older one, and clean plans that should pass. Every page is marked by hand
   with the right page name, scale and room areas. Each release is a set of reading behaviours; the tool runs it over
   every page and reports wrong scales, missed or merged rooms, area errors and wrong page names.
   All sheets, rooms and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Geometry is in paper inches on the PDF page. ftPerIn: feet represented by one paper inch (1/4" = 1'-0" is 4).
  const Q = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const S14 = { text: '1/4" = 1\'-0"', ftPerIn: 4 }, S18 = { text: '1/8" = 1\'-0"', ftPerIn: 8 }, S12 = { text: '1/2" = 1\'-0"', ftPerIn: 2 };
  const SHEETS = [
    { page: 1, num: "A-101", title: "Floor Plan Level 1", rev: "A", tb: S14, trap: "revised sheet, same page name",
      vps: [{ name: "Plan", sc: S14, rooms: [{ name: "Office 101", pts: Q(0.5, 0.5, 3, 2.5) }, { name: "Conference 102", pts: Q(3.5, 0.5, 4, 3.5) },
        { name: "Reception 103", pts: [[8, 0.5], [13, 0.5], [13, 2.5], [10.5, 2.5], [10.5, 4.5], [8, 4.5]] }] }] },
    { page: 2, num: "A-102", title: "Floor Plan Level 2", rev: "A", tb: S18, trap: "clean plan",
      vps: [{ name: "Plan", sc: S18, rooms: [{ name: "Open Office 201", pts: Q(0.5, 0.5, 5, 3.75) }, { name: "Storage 202", pts: Q(5.5, 0.5, 1.25, 1) }, { name: "Break Room 203", pts: Q(5.5, 1.5, 2, 1.5) }] }] },
    { page: 3, num: "A-501", title: "Enlarged Plans", rev: "A", tb: S14, trap: "two details at different scales",
      vps: [{ name: "Detail 1, Enlarged Lobby", sc: S14, rooms: [{ name: "Lobby 104", pts: Q(0.5, 0.5, 4.5, 3) }] },
        { name: "Detail 2, Enlarged Toilet Rooms", sc: S12, rooms: [{ name: "Toilet 105", pts: Q(6, 0.5, 4, 3) }, { name: "Janitor 106", pts: Q(10, 0.5, 2.5, 2) }] }] },
    { page: 4, num: "A-103", title: "Existing Floor Plan", rev: "A", tb: { text: "NTS", ftPerIn: null }, dim: { text: "30'-0\"", ft: 30, paperIn: 3.75 }, trap: "not to scale title block",
      vps: [{ name: "Plan", sc: null, rooms: [{ name: "Warehouse 107", pts: Q(0.5, 0.5, 6, 4.5) }, { name: "Loading 108", pts: Q(6.5, 0.5, 2.5, 2) }] }] },
    { page: 5, num: "A-104", title: "Floor Plan Level 3", rev: "A", tb: S14, skew: 1.5, trap: "scan at a slight angle",
      vps: [{ name: "Plan", sc: S14, rooms: [{ name: "Suite 301", pts: Q(0.5, 0.5, 6, 4) }, { name: "Suite 302", pts: Q(6.5, 0.5, 4.5, 4) }] }] },
    { page: 6, num: "A-105", title: "Unit Plan Type B", rev: "A", tb: S14, dashed: [["Kitchen 401", "Dining 402"]], trap: "room split by a dashed line",
      vps: [{ name: "Plan", sc: S14, rooms: [{ name: "Kitchen 401", pts: Q(0.5, 0.5, 3, 3) }, { name: "Dining 402", pts: Q(3.5, 0.5, 3.5, 3) },
        { name: "Bedroom 403", pts: Q(7, 0.5, 3.5, 3) }, { name: "Bath 404", pts: Q(10.5, 0.5, 2, 2) }] }] },
    { page: 7, num: "A-106", title: "Corridor Plan", rev: "A", tb: S14, gaps: ["Alcove 501"], trap: "room with no closed wall",
      vps: [{ name: "Plan", sc: S14, rooms: [{ name: "Alcove 501", pts: Q(0.5, 0.5, 2, 1.5) }, { name: "Copy Room 502", pts: Q(2.5, 0.5, 2.5, 2) }] }] },
    { page: 8, num: "A-101", title: "Floor Plan Level 1", rev: "B", tb: S14, trap: "revised sheet, same page name",
      vps: [{ name: "Plan", sc: S14, rooms: [{ name: "Office 101", pts: Q(0.5, 0.5, 3.5, 2.5) }, { name: "Conference 102", pts: Q(4, 0.5, 4, 3.5) },
        { name: "Reception 103", pts: [[8.5, 0.5], [13.5, 0.5], [13.5, 2.5], [11, 2.5], [11, 4.5], [8.5, 4.5]] }] }] },
  ];

  const OPTIONS = {
    scale: [["title", "title block scale for the whole sheet"], ["viewport", "each detail's own scale label"]],
    nts: [["previous", "reuse the previous page's scale"], ["dimension", "calibrate from a dimension string"]],
    skew: [["snap", "snap walls to page axes"], ["deskew", "deskew the page, then trace"]],
    dashed: [["ignore", "dashed lines are not walls"], ["boundary", "dashed lines split rooms"]],
    gaps: [["leak", "open side lets the fill escape"], ["close", "close the opening across the gap"]],
    names: [["number_title", "sheet number and title"], ["with_rev", "sheet number, title and revision"]],
  };
  const LABEL = { scale: "Mixed scales", nts: "Not to scale", skew: "Skewed scans", dashed: "Dashed outlines", gaps: "Open walls", names: "Page names" };
  const RELEASES = {
    "Build 41": { scale: "title", nts: "previous", skew: "snap", dashed: "ignore", gaps: "close", names: "number_title" },
    "Build 42": { scale: "viewport", nts: "dimension", skew: "snap", dashed: "boundary", gaps: "leak", names: "with_rev" },
  };
  let custom = Object.assign({}, RELEASES["Build 42"]);

  // Geometry helpers.
  const rot = (pts, deg) => { if (!deg) return pts; const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [x * c - y * s, x * s + y * c]); };
  const shoelace = (pts) => Math.abs(pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const bboxArea = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); };
  const r2 = (v) => Math.round(v * 100) / 100;

  // Hand-marked answers for each page (the gold file a reviewer writes).
  const GOLD = {
    1: { name: "A-101 Floor Plan Level 1 (Rev A, superseded)", scales: [4], rooms: { "Office 101": 120, "Conference 102": 224, "Reception 103": 240 } },
    2: { name: "A-102 Floor Plan Level 2", scales: [8], rooms: { "Open Office 201": 1200, "Storage 202": 80, "Break Room 203": 192 } },
    3: { name: "A-501 Enlarged Plans", scales: [4, 2], rooms: { "Lobby 104": 216, "Toilet 105": 48, "Janitor 106": 20 } },
    4: { name: "A-103 Existing Floor Plan", scales: [8], rooms: { "Warehouse 107": 1728, "Loading 108": 320 } },
    5: { name: "A-104 Floor Plan Level 3", scales: [4], rooms: { "Suite 301": 384, "Suite 302": 288 } },
    6: { name: "A-105 Unit Plan Type B", scales: [4], rooms: { "Kitchen 401": 144, "Dining 402": 168, "Bedroom 403": 168, "Bath 404": 64 } },
    7: { name: "A-106 Corridor Plan", scales: [4], rooms: { "Alcove 501": 48, "Copy Room 502": 80 } },
    8: { name: "A-101 Floor Plan Level 1 (Rev B)", scales: [4], rooms: { "Office 101": 140, "Conference 102": 224, "Reception 103": 240 } },
  };

  // A release reads one page: page name, scale per viewport, detected rooms with areas in square feet.
  function read(sh, cfg) {
    const twins = SHEETS.filter((x) => x.num === sh.num);
    let name = `${sh.num} ${sh.title}`;
    if (cfg.names === "with_rev" && twins.length > 1) {
      const latest = twins.reduce((a, b) => (b.rev > a.rev ? b : a));
      name += ` (Rev ${sh.rev}${latest === sh ? "" : ", superseded"})`;
    }
    const prev = SHEETS.find((x) => x.page === sh.page - 1);
    const scales = [], rooms = [], gone = [];
    sh.vps.forEach((vp) => {
      let s, how;
      if (!sh.tb.ftPerIn) {
        if (cfg.nts === "dimension") { s = sh.dim.ft / sh.dim.paperIn; how = `calibrated: ${sh.dim.text} spans ${sh.dim.paperIn} in`; }
        else { s = prev.tb.ftPerIn; how = `previous page (${prev.num}): ${prev.tb.text}`; }
      } else if (cfg.scale === "viewport") { s = vp.sc.ftPerIn; how = vp.sc.text; }
      else { s = sh.tb.ftPerIn; how = `title block: ${sh.tb.text}`; }
      scales.push({ vp: vp.name, s, how });
      vp.rooms.forEach((rm) => {
        if ((sh.gaps || []).includes(rm.name) && cfg.gaps === "leak") { gone.push(rm.name); return; }
        const pts = rot(rm.pts, sh.skew), paper = sh.skew && cfg.skew === "snap" ? bboxArea(pts) : shoelace(pts);
        rooms.push({ name: rm.name, parts: [rm.name], area: paper * s * s, pts: [pts] });
      });
    });
    if (cfg.dashed === "ignore") (sh.dashed || []).forEach(([a, b]) => {
      const A = rooms.find((x) => x.name === a), B = rooms.find((x) => x.name === b);
      rooms.splice(rooms.indexOf(B), 1); A.name = `${a} + ${b}`; A.parts = [a, b]; A.area += B.area; A.pts = A.pts.concat(B.pts);
    });
    return { name, scales, rooms, gone };
  }

  function score(sh, cfg) {
    const g = GOLD[sh.page], r = read(sh, cfg), issues = [];
    const nameOk = r.name === g.name; if (!nameOk) issues.push(`page named ‘${r.name}’, should be ‘${g.name}’`);
    let wrongScales = 0;
    r.scales.forEach((x, i) => { if (x.s !== g.scales[i]) { wrongScales++; issues.push(`${x.vp}: read ${x.s} ft per paper inch, should be ${g.scales[i]}`); } });
    const per = Object.keys(g.rooms).map((nm) => {
      const d = r.rooms.find((x) => x.parts.includes(nm));
      if (!d) { issues.push(`${nm}: missed`); return { nm, st: "missed", gold: g.rooms[nm], got: null }; }
      if (d.parts.length > 1) { issues.push(`${nm}: merged into ‘${d.name}’`); return { nm, st: "merged", gold: g.rooms[nm], got: d.area }; }
      if (r2(d.area) !== r2(g.rooms[nm])) { issues.push(`${nm}: ${fmt(d.area)} sq ft, should be ${fmt(g.rooms[nm])}`); return { nm, st: "area", gold: g.rooms[nm], got: d.area }; }
      return { nm, st: "ok", gold: g.rooms[nm], got: d.area };
    });
    const n = (st) => per.filter((x) => x.st === st).length;
    return { sh, r, per, nameOk, wrongScales, missed: n("missed"), merged: n("merged"), area: n("area"), issues, ok: issues.length === 0 };
  }
  function scoreAll(cfg) {
    const res = SHEETS.map((sh) => score(sh, cfg)), sum = (k) => res.reduce((t, x) => t + x[k], 0);
    return { res, wrongScales: sum("wrongScales"), missed: sum("missed"), merged: sum("merged"), area: sum("area"), names: res.filter((x) => !x.nameOk).length, passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  const fmt = (v) => (v === null || v === undefined ? "none" : r2(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const $ = (id) => document.getElementById(id);
  let rel = "Build 41", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const COL = { ok: "var(--good)", area: "var(--bad)", merged: "var(--warn)", missed: "var(--bad)" };
  function sheetSvg(x) {
    const px = 26, all = [];
    x.sh.vps.forEach((vp) => vp.rooms.forEach((rm) => all.push(rm)));
    const W = 14.5 * px, H = 5.4 * px;
    const poly = (pts, attrs) => `<polygon points="${pts.map(([a, b]) => `${(a * px).toFixed(1)},${(b * px).toFixed(1)}`).join(" ")}" ${attrs}/>`;
    const shapes = all.map((rm) => {
      const p = x.per.find((y) => y.nm === rm.name), pts = rot(rm.pts, x.sh.skew), cx = pts.reduce((t, q) => t + q[0], 0) / pts.length, cy = pts.reduce((t, q) => t + q[1], 0) / pts.length;
      const dash = p.st === "missed" ? ' stroke-dasharray="4 3"' : "";
      return poly(pts, `fill="${COL[p.st]}" fill-opacity="${p.st === "missed" ? 0.06 : 0.16}" stroke="${COL[p.st]}" stroke-width="1.4"${dash}`)
        + `<text x="${(cx * px).toFixed(1)}" y="${(cy * px).toFixed(1)}" font-size="9" text-anchor="middle" fill="#15171d">${esc(rm.name)}</text>`;
    }).join("");
    const dl = (x.sh.dashed || []).map(([a]) => { const rm = all.find((y) => y.name === a), p = rot(rm.pts, x.sh.skew); return `<line x1="${p[1][0] * px}" y1="${p[1][1] * px}" x2="${p[2][0] * px}" y2="${p[2][1] * px}" stroke="#15171d" stroke-width="1.6" stroke-dasharray="5 4"/>`; }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;background:#fbfaf6;border:1px solid var(--line);border-radius:6px" role="img" aria-label="Page ${x.sh.page} room outlines">${shapes}${dl}</svg>`;
  }
  function render() {
    $("ctk-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ctk-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Build 41"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("ctk-stats").innerHTML = stat(A.wrongScales, "wrong scales") + stat(A.missed, "missed rooms") + stat(A.merged, "rooms merged with a neighbour") + stat(A.area, "area errors")
      + stat(A.names, "wrong page names") + `<div class="card"><div class="stat" style="color:var(--${A.passed === SHEETS.length ? "good" : "warn"})">${A.passed}<small> / ${SHEETS.length}</small></div><div class="small note">pages fully right</div></div>`;
    if (rel === "Build 41") $("ctk-reg").textContent = "Build 41 is the baseline. A page passes when its name, every scale and every room area match the hand-marked answer to the cent of a square foot.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => "p" + x.sh.page), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => "p" + x.sh.page);
      $("ctk-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(SHEETS.map((s) => s.trap))];
    $("ctk-traps").innerHTML = `<div class="label">Pages passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.sh.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("ctk-pages").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const sh = x.sh, tbl = `<div class="tablewrap"><table><thead><tr><th>Room</th><th>Marked sq ft</th><th>Read sq ft</th><th>Result</th></tr></thead><tbody>${x.per.map((p) =>
        `<tr><td class="small">${esc(p.nm)}</td><td class="small mono">${fmt(p.gold)}</td><td class="small mono">${fmt(p.got)}</td><td class="small"><span class="pill ${p.st === "ok" ? "good" : p.st === "merged" ? "warn" : "bad"}">${{ ok: "right", area: "area error", merged: "merged", missed: "missed" }[p.st]}</span></td></tr>`).join("")}</tbody></table></div>`;
      const sc = x.r.scales.map((s) => `<div class="small"><b>${esc(s.vp)}</b>: ${s.s} ft per paper inch <span class="note">(${esc(s.how)})</span></div>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>Page ${sh.page} · ${esc(x.r.name)}</b><span><span class="pill info">${sh.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : x.issues.length + (x.issues.length === 1 ? " issue" : " issues")}</span></span></div>
        <div class="small note" style="margin-top:4px">Title block: ${esc(sh.num)}, ${esc(sh.title)}, Rev ${sh.rev}, scale ${esc(sh.tb.text)}${sh.dim ? `; dimension string ${esc(sh.dim.text)} drawn ${sh.dim.paperIn} in long` : ""}${sh.skew ? `; scanned ${sh.skew} degrees off square` : ""}</div>
        <div class="grid2" style="margin-top:8px"><div>${sheetSvg(x)}<div style="margin-top:6px">${sc}</div></div><div>${tbl}${x.issues.length ? `<ul class="small err" style="margin:8px 0 0;padding-left:18px">${x.issues.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every page passes for this release.</p>';
  }
  function renderStatic() {
    $("ctk-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ctk-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ctk-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("ctk-filter").onchange = () => { onlyBad = $("ctk-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ctk-c-" + k).onchange = () => { custom[k] = $("ctk-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { SHEETS, GOLD, RELEASES, read, scoreAll };
})();
