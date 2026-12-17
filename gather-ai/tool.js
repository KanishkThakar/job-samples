/* Cycle-count reconciler (demo). A synthetic scan of 360 rack slots (6 aisles x 20 bays x 3 levels) is compared with
   a synthetic WMS record. Each slot is classified as match, misplaced (pallet found elsewhere by its LPN), missing,
   wrong count, unreadable or unknown pallet, and exceptions are ranked by inventory value at risk. Errors are seeded
   with a fixed RNG (8 misplaced, 6 missing, 7 wrong count, 5 unreadable) so the page is reproducible.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pad = (n, w) => String(n).padStart(w, "0");
  const AISLES = 6, BAYS = 20, LEVELS = ["A", "B", "C"];
  const LOCS = [];
  for (let a = 1; a <= AISLES; a++) for (let b = 1; b <= BAYS; b++) for (const l of LEVELS) LOCS.push(`A${pad(a, 2)}-${pad(b, 2)}-${l}`);
  const KINDS = ["misplaced", "missing", "wrong_count", "unreadable", "unknown_pallet"];
  const ACTION_LABEL = { misplaced: "misplaced", missing: "missing", wrong_count: "wrong count", unreadable: "unreadable", unknown_pallet: "unknown pallet" };
  const STATUS_LABEL = { match: "match", empty: "empty in both", moved_here: "misplaced pallet seen here", misplaced: "misplaced", missing: "missing", wrong_count: "wrong count", unreadable: "unreadable", unknown_pallet: "unknown pallet" };
  const COLORS = { match: "#cfe9d9", empty: "#f1f0ec", moved_here: "#f6d2a8", misplaced: "#e07b1f", missing: "#c8372d", wrong_count: "#d9a400", unreadable: "#8a63c9", unknown_pallet: "#2f5bea" };

  // Build the synthetic WMS and scan, then seed the errors. Same steps and order as the Python script.
  function build(seed, stray) {
    const r = rng(seed);
    const uniform = (a, b) => a + (b - a) * r();
    const choice = (arr) => arr[Math.floor(r() * arr.length)];
    const randint = (a, b) => a + Math.floor(r() * (b - a + 1));
    const sample = (arr, k) => { const a = arr.slice(), out = []; for (let i = 0; i < k; i++) { const j = i + Math.floor(r() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; out.push(a[i]); } return out; };
    const round2 = (x) => Math.round(x * 100) / 100;
    const SKUS = new Map();
    for (let i = 0; i < 300; i++) SKUS.set(`SKU${pad(i, 4)}`, round2(uniform(40, 2400)));
    const skuList = [...SKUS.keys()];
    const wms = new Map();
    for (const loc of sample(LOCS, 300)) { const sku = choice(skuList); wms.set(loc, { lpn: `LPN${randint(1e6, 1e7)}`, sku, qty: choice([12, 24, 36, 48]) }); }
    const scan = new Map();
    for (const [loc, v] of wms) scan.set(loc, { lpn: v.lpn, sku: v.sku, qty: v.qty, conf: round2(uniform(0.85, 0.99)) });
    const truth = { misplaced: 0, missing: 0, wrong_count: 0, unreadable: 0, unknown_pallet: 0 };
    const moved = sample([...wms.keys()], 8);                                     // put away into the wrong slot
    const empties = LOCS.filter((l) => !wms.has(l));
    const dsts = sample(empties, 8), moves = [];
    moved.forEach((src, i) => { const v = scan.get(src); scan.delete(src); scan.set(dsts[i], v); moves.push([src, dsts[i]]); truth.misplaced++; });
    for (const loc of sample([...scan.keys()].filter((l) => wms.has(l) && !moved.includes(l)), 6)) { scan.delete(loc); truth.missing++; }
    for (const loc of sample([...scan.keys()].filter((l) => wms.has(l)), 7)) { scan.get(loc).qty -= choice([6, 12]); truth.wrong_count++; }
    for (const loc of sample([...scan.keys()].filter((l) => wms.has(l)), 5)) { scan.get(loc).conf = round2(uniform(0.3, 0.55)); truth.unreadable++; }
    // Optional extra (not in the Python script, default 0): pallets on the rack that the WMS has never heard of.
    if (stray > 0) {
      const free = LOCS.filter((l) => !wms.has(l) && !scan.has(l));
      for (const loc of sample(free, Math.min(stray, free.length))) { scan.set(loc, { lpn: `LPN0${pad(randint(0, 999999), 6)}`, sku: choice(skuList), qty: choice([12, 24, 36, 48]), conf: round2(uniform(0.85, 0.99)) }); truth.unknown_pallet++; }
    }
    return { SKUS, wms, scan, truth, moves };
  }

  function reconcile(D, th) {
    const { SKUS, wms, scan } = D;
    const byLpn = new Map(); for (const [loc, v] of scan) byLpn.set(v.lpn, loc);
    const wmsLpns = new Set([...wms.values()].map((v) => v.lpn));
    const ex = [];
    for (const loc of LOCS) {
      const w = wms.get(loc), s = scan.get(loc);
      if (s && s.conf < th) { ex.push({ kind: "unreadable", loc, sku: w ? w.sku : null, val: 0, act: "re-scan or manual check" }); continue; }
      if (w && !s) {
        const found = byLpn.get(w.lpn);
        if (found) ex.push({ kind: "misplaced", loc, sku: w.sku, val: SKUS.get(w.sku) * w.qty, act: `pallet seen at ${found}: move or update WMS`, found });
        else ex.push({ kind: "missing", loc, sku: w.sku, val: SKUS.get(w.sku) * w.qty, act: "not seen anywhere: search / adjust" });
      } else if (s && !w) {
        if (!wmsLpns.has(s.lpn)) ex.push({ kind: "unknown_pallet", loc, sku: s.sku, val: 0, act: "receive or investigate" });
      } else if (w && s && s.qty !== w.qty) {
        ex.push({ kind: "wrong_count", loc, sku: w.sku, val: SKUS.get(w.sku) * Math.abs(w.qty - s.qty), act: `WMS ${w.qty} vs scan ${s.qty}` });
      }
    }
    const found = { misplaced: 0, missing: 0, wrong_count: 0, unreadable: 0, unknown_pallet: 0 };
    const valBy = { misplaced: 0, missing: 0, wrong_count: 0, unreadable: 0, unknown_pallet: 0 };
    for (const e of ex) { found[e.kind]++; valBy[e.kind] += e.val; }
    let match = 0;
    for (const [l, w] of wms) { const s = scan.get(l); if (s && s.qty === w.qty && s.conf >= th) match++; }
    const ranked = ex.slice().sort((a, b) => b.val - a.val);
    return { ex, ranked, found, valBy, match, ira: match / wms.size, total: ex.reduce((t, e) => t + e.val, 0) };
  }

  const money = (v) => "$" + Math.round(v).toLocaleString("en-US");
  let D = null, R = null, cur = { seed: 8, stray: 0, th: 0.6 };

  function status(loc) {
    const e = R.ex.find((x) => x.loc === loc);
    if (e) return e.kind;
    const w = D.wms.get(loc), s = D.scan.get(loc);
    if (w && s) return "match";
    if (s && !w) return "moved_here";
    return "empty";
  }
  function renderMap() {
    const cw = 26, ch = 14, gx = 2, gy = 2, left = 44, top = 18, aisleH = LEVELS.length * (ch + gy) + 16;
    const W = left + BAYS * (cw + gx) + 4, H = top + AISLES * aisleH;
    const pos = {};
    let cells = "";
    for (let b = 1; b <= BAYS; b++) cells += `<text x="${left + (b - 1) * (cw + gx) + cw / 2}" y="12" font-size="9" text-anchor="middle" fill="#5d6170">${b}</text>`;
    for (let a = 1; a <= AISLES; a++) {
      const y0 = top + (a - 1) * aisleH;
      cells += `<text x="0" y="${y0 + 1.5 * (ch + gy) + 4}" font-size="11" font-weight="600" fill="#17181c">A${pad(a, 2)}</text>`;
      LEVELS.slice().reverse().forEach((lvl, li) => {
        cells += `<text x="${left - 10}" y="${y0 + li * (ch + gy) + ch - 3}" font-size="8" text-anchor="middle" fill="#8b93a7">${lvl}</text>`;
        for (let b = 1; b <= BAYS; b++) {
          const loc = `A${pad(a, 2)}-${pad(b, 2)}-${lvl}`, st = status(loc);
          const x = left + (b - 1) * (cw + gx), y = y0 + li * (ch + gy);
          pos[loc] = [x + cw / 2, y + ch / 2];
          const stroke = loc === sel ? ' stroke="#17181c" stroke-width="2"' : st === "empty" ? ' stroke="#e3e1da"' : "";
          cells += `<rect data-loc="${loc}" x="${x}" y="${y}" width="${cw}" height="${ch}" rx="2" fill="${COLORS[st]}"${stroke} style="cursor:pointer"><title>${loc}: ${STATUS_LABEL[st]}</title></rect>`;
        }
      });
    }
    const arrows = R.ex.filter((e) => e.kind === "misplaced").map((e) => { const [x1, y1] = pos[e.loc], [x2, y2] = pos[e.found]; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e07b1f" stroke-width="1.3" stroke-dasharray="3 2" opacity=".85" pointer-events="none"/>`; }).join("");
    $("ga-map").innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;max-width:${W * 1.4}px">${cells}${arrows}</svg>`;
    const counts = {}; LOCS.forEach((l) => { const s = status(l); counts[s] = (counts[s] || 0) + 1; });
    const lg = [["match", "match"], ["misplaced", "misplaced (WMS slot)"], ["moved_here", "where the misplaced pallet was seen"], ["missing", "missing"], ["wrong_count", "wrong count"], ["unreadable", "unreadable"], ["unknown_pallet", "unknown pallet"], ["empty", "empty in both"]];
    $("ga-legend").innerHTML = lg.map(([k, t]) => `<span style="display:inline-flex;align-items:center;gap:5px;margin:4px 12px 0 0"><span style="width:12px;height:12px;border-radius:2px;background:${COLORS[k]};border:1px solid #e3e1da"></span>${t} (${counts[k] || 0})</span>`).join("") + '<span class="note"> Dashed lines join a misplaced pallet\'s WMS slot to where the scan saw it. Levels: A bottom, C top.</span>';
  }
  let sel = null;
  function renderCell() {
    if (!sel) { $("ga-cell").textContent = "Click a slot to compare its WMS record with the scan."; return; }
    const w = D.wms.get(sel), s = D.scan.get(sel), e = R.ex.find((x) => x.loc === sel);
    const rec = (o, withConf) => o ? `${o.lpn} · ${o.sku} · qty ${o.qty}${withConf ? ` · read confidence ${o.conf.toFixed(2)}` : ""}` : "nothing";
    $("ga-cell").innerHTML = `<b class="mono">${esc(sel)}</b>: WMS <span class="mono">${esc(rec(w))}</span>; scan <span class="mono">${esc(rec(s, true))}</span>. ` +
      (e ? `<span class="pill bad">${ACTION_LABEL[e.kind]}</span> ${esc(e.act)}${e.val ? ` (${money(e.val)} at risk)` : ""}` : `<span class="pill ${status(sel) === "match" ? "good" : "info"}">${STATUS_LABEL[status(sel)]}</span>`);
  }
  function renderStats() {
    $("ga-stats").innerHTML =
      `<div class="card"><div class="label">Exceptions</div><div class="stat">${R.ex.length} <small>of ${LOCS.length} slots</small></div></div>` +
      `<div class="card"><div class="label">Inventory record accuracy</div><div class="stat">${(R.ira * 100).toFixed(1)}% <small>${R.match} of ${D.wms.size} WMS pallets</small></div></div>` +
      `<div class="card"><div class="label">Value at risk</div><div class="stat">${money(R.total)}</div></div>`;
    $("ga-acc-note").textContent = `Inventory record accuracy counts a WMS pallet as correct when the scan read it at the same slot, with the same quantity and a read confidence of at least ${cur.th.toFixed(2)}.`;
    $("ga-table").innerHTML = `<table><thead><tr><th>Exception</th><th>Seeded</th><th>Found</th><th>Value at risk</th></tr></thead><tbody>${KINDS.map((k) => {
      const ok = R.found[k] === D.truth[k];
      return `<tr><td>${ACTION_LABEL[k]}</td><td>${D.truth[k]}</td><td>${R.found[k]} <span class="pill ${ok ? "good" : "warn"}">${ok ? "all" : R.found[k] > D.truth[k] ? "extra" : "fewer"}</span></td><td>${money(R.valBy[k])}</td></tr>`;
    }).join("")}</tbody></table>`;
    const diff = KINDS.filter((k) => R.found[k] !== D.truth[k]).map((k) => `${ACTION_LABEL[k]} ${R.found[k]} found vs ${D.truth[k]} seeded`);
    $("ga-table-note").textContent = diff.length ? `Differences: ${diff.join("; ")}. Two seeded errors can land on the same slot, and a threshold above 0.85 also flags normal reads as unreadable.` : "Every seeded error was found, and nothing else was flagged.";
  }
  function renderEx() {
    $("ga-ex").innerHTML = `<table><thead><tr><th>#</th><th>Exception</th><th>Slot</th><th>SKU</th><th>Value at risk</th><th>Action</th></tr></thead><tbody>${R.ranked.map((e, i) =>
      `<tr data-loc="${e.loc}" style="cursor:pointer${i < 6 && e.val > 0 ? ";background:#fbf7ee" : ""}"><td>${i + 1}</td><td>${ACTION_LABEL[e.kind]}</td><td class="mono">${e.loc}</td><td class="mono">${e.sku || "-"}</td><td style="text-align:right">${money(e.val)}</td><td class="small">${esc(e.act)}</td></tr>`).join("")}</tbody></table>`;
  }
  function csv() {
    const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    return ["rank,exception,location,sku,value_at_risk,action"].concat(R.ranked.map((e, i) => [i + 1, e.kind, e.loc, e.sku || "", e.val.toFixed(2), e.act].map(q).join(","))).join("\n") + "\n";
  }
  function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

  function rerun(rebuild) {
    const seed = Math.floor(+$("ga-seed").value), stray = Math.floor(+$("ga-stray").value), th = +$("ga-th").value;
    cur = { seed: Number.isFinite(seed) ? seed : 8, stray: Number.isFinite(stray) ? Math.max(0, Math.min(40, stray)) : 0, th: Number.isFinite(th) ? th : 0.6 };
    $("ga-th-v").textContent = cur.th.toFixed(2);
    if (rebuild || !D) { D = build(cur.seed, cur.stray); sel = null; }
    R = reconcile(D, cur.th);
    renderStats(); renderMap(); renderCell(); renderEx();
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("ga-seed").oninput = () => rerun(true);
    $("ga-stray").oninput = () => rerun(true);
    $("ga-th").oninput = () => rerun(false);
    $("ga-reseed").onclick = () => { $("ga-seed").value = (Math.floor(+$("ga-seed").value) || 0) + 1; rerun(true); };
    $("ga-reset").onclick = () => { $("ga-seed").value = 8; $("ga-stray").value = 0; $("ga-th").value = 0.6; rerun(true); };
    $("ga-csv").onclick = () => download(`cycle_count_exceptions_seed${cur.seed}.csv`, csv(), "text/csv");
    const pick = (e) => { const t = e.target.closest("[data-loc]"); if (!t) return; sel = t.dataset ? t.dataset.loc : t.getAttribute("data-loc"); renderMap(); renderCell(); };
    $("ga-map").onclick = pick; $("ga-ex").onclick = pick;
    rerun(true);
  });
})();
