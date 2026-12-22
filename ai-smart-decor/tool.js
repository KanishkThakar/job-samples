/* Room structure preservation test set (demo). Seven synthetic room scenes (structured scene data standing in for
   room photos, not real photos), with hard cases planted on purpose: a small window, a sloped ceiling, a mirror, a
   radiator and sockets, a wide-angle narrow kitchen, a radiator hidden behind a cluttered sofa and a plain square room.
   Each scene is marked by hand with its fixed features and their positions on the main wall (metres). Each release
   applies its own redesign behaviour to the scene; the tool matches every fixed feature against the output and
   reports what moved, vanished, appeared or changed size, by room type and by style. All scenes are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const f = (id, kind, x, y, w, h, extra) => Object.assign({ id, kind, x, y, w, h }, extra || {});
  // Wall elevation: x from the left corner, y from the floor, all in metres. ceil = [left height, right height].
  const ROOMS = [
    { id: "R1", room: "Living room", style: "Japandi", tag: "plain square room", wall: 4.0, ceil: [2.5, 2.5], depth: 4.0, wide: false,
      feats: [f("w1", "window", 1.2, 0.9, 1.6, 1.3), f("d1", "door", 3.1, 0, 0.8, 2.0)] },
    { id: "R2", room: "Bedroom", style: "Coastal", tag: "small window", wall: 3.4, ceil: [2.4, 2.4], depth: 3.2, wide: false,
      feats: [f("w1", "window", 2.6, 1.5, 0.3, 0.3), f("d1", "door", 0.3, 0, 0.8, 2.0)] },
    { id: "R3", room: "Bedroom", style: "Japandi", tag: "sloped ceiling", wall: 3.8, ceil: [1.6, 2.7], depth: 3.5, wide: false,
      feats: [f("w1", "roof window", 2.4, 1.2, 0.7, 0.9)] },
    { id: "R4", room: "Bedroom", style: "Urban Loft", tag: "mirror", wall: 3.6, ceil: [2.6, 2.6], depth: 3.4, wide: false,
      feats: [f("m1", "mirror", 0.4, 0.3, 0.9, 1.8, { shows: "room" }), f("w1", "window", 2.2, 0.9, 1.0, 1.2)] },
    { id: "R5", room: "Living room", style: "Mid-Century", tag: "radiator and sockets", wall: 4.2, ceil: [2.5, 2.5], depth: 3.9, wide: false,
      feats: [f("r1", "radiator", 1.4, 0.15, 1.2, 0.6), f("s1", "socket", 0.4, 0.3, 0.08, 0.08), f("s2", "socket", 3.6, 0.3, 0.08, 0.08), f("w1", "window", 1.3, 1.0, 1.4, 1.2)] },
    { id: "R6", room: "Kitchen", style: "Coastal", tag: "wide-angle narrow kitchen", wall: 3.0, ceil: [2.4, 2.4], depth: 2.2, wide: true,
      feats: [f("w1", "window", 0.2, 1.1, 0.8, 1.0), f("h1", "extractor hood", 1.8, 1.6, 0.6, 0.5)] },
    { id: "R7", room: "Living room", style: "Mid-Century", tag: "cluttered room", wall: 4.4, ceil: [2.5, 2.5], depth: 4.1, wide: false,
      feats: [f("r1", "radiator", 2.0, 0.15, 1.0, 0.6, { hidden: true }), f("w1", "window", 1.9, 1.0, 1.2, 1.2), f("d1", "door", 0.2, 0, 0.8, 2.0)] }
  ];
  const OPTIONS = {
    small: [["keep", "keep small fixtures and windows"], ["drop", "drop features under 0.1 m²"]],
    ceil: [["keep", "keep ceiling heights"], ["raise", "raise ceilings under 2 m to 2.6 m"]],
    mirror: [["redraw", "redraw mirror reflections in the new style"], ["old", "leave the old room in the mirror"]],
    clutter: [["keep", "keep fixtures hidden behind furniture"], ["erase", "erase what was behind removed furniture"]],
    lens: [["keep", "keep wide-angle geometry"], ["straighten", "straighten wide-angle shots"]],
    widen: [["keep", "keep room depth"], ["widen", "widen narrow rooms to fit an island"]]
  };
  const LABEL = { small: "Small features", ceil: "Ceilings", mirror: "Mirrors", clutter: "Clutter", lens: "Wide angle", widen: "Narrow rooms" };
  const RELEASES = {
    "Release A": { small: "drop", ceil: "raise", mirror: "old", clutter: "erase", lens: "keep", widen: "keep" },
    "Release B": { small: "keep", ceil: "keep", mirror: "redraw", clutter: "keep", lens: "straighten", widen: "widen" }
  };
  const custom = { small: "keep", ceil: "keep", mirror: "redraw", clutter: "keep", lens: "keep", widen: "keep" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const MOVE_TOL = 0.1, SIZE_TOL = 0.1, HEIGHT_TOL = 0.05, LENS = 0.85, MIN_AREA = 0.1, LOW = 2.6, LOW_LIMIT = 2.0, ISLAND_DEPTH = 3.2;
  const r2 = (v) => Math.round(v * 100) / 100;

  // Simulated redesign output for one scene under one release behaviour.
  function redesign(rm, o) {
    let feats = rm.feats.map((x) => Object.assign({}, x));
    if (o.small === "drop") feats = feats.filter((x) => x.w * x.h >= MIN_AREA);
    if (o.clutter === "erase") feats = feats.filter((x) => !x.hidden);
    if (o.mirror === "old") feats.forEach((x) => { if (x.kind === "mirror") x.shows = "old room"; });
    if (o.mirror === "old" && feats.some((x) => x.kind === "mirror")) feats.push(f("ghost", "old sofa reflected in the mirror", 0.6, 0.4, 0.6, 0.5));
    if (o.lens === "straighten" && rm.wide) feats.forEach((x) => { const c = x.x + x.w / 2, m = rm.wall / 2; x.x = r2(m + (c - m) * LENS - (x.w * LENS) / 2); x.w = r2(x.w * LENS); });
    const ceil = o.ceil === "raise" ? rm.ceil.map((h) => (h < LOW_LIMIT ? LOW : h)) : rm.ceil.slice();
    let depth = rm.depth;
    if (o.widen === "widen" && rm.depth < ISLAND_DEPTH) { depth = ISLAND_DEPTH; feats.push(f("isl", "kitchen island", 0.9, 0, 1.2, 0.9)); }
    return { feats, ceil, depth };
  }
  function grade(rm, out) {
    const issues = [];
    rm.feats.forEach((g) => {
      const o = out.feats.find((x) => x.id === g.id);
      if (!o) { issues.push({ cat: "vanished", what: g.kind, detail: `${g.kind} at ${g.x} m is gone` }); return; }
      const dx = Math.abs((o.x + o.w / 2) - (g.x + g.w / 2)), dy = Math.abs((o.y + o.h / 2) - (g.y + g.h / 2)), move = Math.hypot(dx, dy);
      if (move > MOVE_TOL) issues.push({ cat: "moved", what: g.kind, detail: `${g.kind} centre moved ${move.toFixed(2)} m` });
      else if (Math.abs(o.w - g.w) > SIZE_TOL || Math.abs(o.h - g.h) > SIZE_TOL) issues.push({ cat: "resized", what: g.kind, detail: `${g.kind} is ${o.w} by ${o.h} m, was ${g.w} by ${g.h} m` });
    });
    out.feats.filter((x) => !rm.feats.some((g) => g.id === x.id)).forEach((x) => issues.push({ cat: "appeared", what: x.kind, detail: `${x.kind} appeared` }));
    rm.ceil.forEach((h, i) => { if (Math.abs(out.ceil[i] - h) > HEIGHT_TOL) issues.push({ cat: "resized", what: "ceiling", detail: `${i ? "right" : "left"} ceiling ${h} m became ${out.ceil[i]} m` }); });
    if (Math.abs(out.depth - rm.depth) > SIZE_TOL) issues.push({ cat: "resized", what: "room depth", detail: `room depth ${rm.depth} m became ${out.depth} m` });
    return issues;
  }
  const runAll = (o) => ROOMS.map((c) => { const out = redesign(c, o); return { c, out, issues: grade(c, out) }; });
  const API = { ROOMS, RELEASES, custom, redesign, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  function svg(rm, out) {
    const W = 300, H = 170, s = Math.min((W - 20) / rm.wall, (H - 20) / 2.8), X = (x) => 10 + x * s, Y = (y) => H - 10 - y * s;
    const poly = (c, cls) => `<polygon points="${X(0)},${Y(0)} ${X(0)},${Y(c[0])} ${X(rm.wall)},${Y(c[1])} ${X(rm.wall)},${Y(0)}" fill="none" ${cls}/>`;
    const box = (x, st) => `<rect x="${X(x.x)}" y="${Y(x.y + x.h)}" width="${Math.max(2, x.w * s)}" height="${Math.max(2, x.h * s)}" fill="none" ${st}/>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Main wall: hand-marked features in solid grey, release output in dashed red">${poly(rm.ceil, 'stroke="#999" stroke-width="2"')}${poly(out.ceil, 'stroke="#c0392b" stroke-dasharray="4 3"')}${rm.feats.map((x) => box(x, 'stroke="#555" stroke-width="2"')).join("")}${out.feats.map((x) => box(x, 'stroke="#c0392b" stroke-dasharray="4 3"')).join("")}</svg>`;
  }
  function breakdown(R, key) {
    const g = {};
    R.forEach((r) => { const k = r.c[key]; g[k] = g[k] || [0, 0]; g[k][1]++; if (!r.issues.length) g[k][0]++; });
    return Object.keys(g).map((k) => `<tr><td>${esc(k)}</td><td>${g[k][0]} of ${g[k][1]}</td></tr>`).join("");
  }
  const CAT = [["moved", "Moved"], ["vanished", "Vanished"], ["appeared", "Appeared"], ["resized", "Changed size"]];
  let ver = "Release A", sel = "R1";
  function render() {
    $("dzw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("dzw-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("dzw-stats").innerHTML = st("Rooms fully intact", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", "features")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.detail)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("dzw-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("dzw-by").innerHTML = `<div class="card" style="min-width:0"><div class="label">Intact by room type</div><table><tbody>${breakdown(R, "room")}</tbody></table></div><div class="card" style="min-width:0"><div class="label">Intact by style</div><table><tbody>${breakdown(R, "style")}</tbody></table></div>`;
    $("dzw-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.room)}, ${esc(r.c.style)}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " change" + (r.issues.length > 1 ? "s" : "") : "intact"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel);
    $("dzw-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.room)}, ${esc(r.c.style)}: synthetic scene, main wall ${r.c.wall} m wide</div>${svg(r.c, r.out)}
      <p class="small">Grey: fixed features marked by hand. Dashed red: this release's output.</p>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:420px"><thead><tr><th>Fixed feature</th><th>Marked (x, y, w, h in m)</th><th>Output</th></tr></thead><tbody>${r.c.feats.map((g) => { const o = r.out.feats.find((x) => x.id === g.id); return `<tr><td>${esc(g.kind)}</td><td class="small mono">${g.x}, ${g.y}, ${g.w}, ${g.h}</td><td class="small mono">${o ? `${o.x}, ${o.y}, ${o.w}, ${o.h}` : '<span class="pill bad">gone</span>'}</td></tr>`; }).join("")}</tbody></table></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.cat)}: ${esc(i.detail)}</span>`).join(" ")}</p>` : '<p class="note">Every fixed feature, the ceiling and the room depth match the hand mark.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("dzw-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dzw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dzw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dzw-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("dzw-c-" + k).onchange = () => { custom[k] = $("dzw-c-" + k).value; render(); }));
    render();
  });
})();
