/* Inspection plan extraction test set (demo). Six synthetic document packs (drawing, purchase order, 3.1 material
   certificate) with traps planted on purpose, the inspection plan for each worked out by hand, and a scorer that
   checks any planner's output for characteristics found, tolerance limits read correctly and items it should have
   flagged for a person. Part numbers, heats, orders and values are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r4 = (x) => Math.round(x * 1e4) / 1e4;
  const IN = 25.4; // mm per inch (exact by definition)

  const GEN_A = { kind: "range", rows: [[0.5, 30, 0.2], [30, 120, 0.3], [120, 400, 0.5]] };
  const GEN_B = { kind: "range", rows: [[0.5, 6, 0.1], [6, 30, 0.2], [30, 120, 0.3]] };
  const GEN_D = { kind: "dec", rows: [[1, 0.2], [2, 0.05]] };

  const FLAGS = {
    heat_mismatch: "Certificate heat number differs from the delivery",
    grade_mismatch: "Certificate material grade differs from the order",
    rev_mismatch: "Order revision differs from the drawing supplied",
    cert_missing: "Order asks for a 3.1 certificate and none is in the pack",
    tol_illegible: "A tolerance on the drawing cannot be read",
  };
  const FLAG_TAG = { heat_mismatch: "certificate", grade_mismatch: "certificate", cert_missing: "certificate", rev_mismatch: "revision", tol_illegible: "illegible tolerance" };

  // tol: {pm} symmetric, {lo, up} deviations, {gen:1} general block, {inch:[nominalIn, pmIn]}, {illegible:1}; ref:1 = reference dimension (not inspected)
  const PACKS = [
    { id: "Q1", name: "Mounting bracket", part: "9100-0412", rev: "A", material: "Aluminium 6082-T6", gen: GEN_A,
      items: [
        { id: "1", text: "140", desc: "Overall length", n: 140, tol: { gen: 1 }, tag: "general block", how: "No tolerance on the callout. 140 falls in the general block row over 120 to 400, so ±0.5." },
        { id: "2", text: "60 ±0.1", desc: "Width", n: 60, tol: { pm: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "3", text: "2X Ø8.0 +0.05/0", desc: "Mounting holes", n: 8, tol: { lo: 0, up: 0.05 }, tag: "plain callout", how: "Read from the callout; one characteristic covering both holes." },
        { id: "4", text: "100 ±0.05", desc: "Hole spacing", n: 100, tol: { pm: 0.05 }, tag: "plain callout", how: "Read from the callout." },
        { id: "5", text: "6", desc: "Thickness", n: 6, tol: { gen: 1 }, tag: "general block", how: "No tolerance on the callout. 6 falls in the row 0.5 to 30, so ±0.2." },
        { id: "6", text: "(52)", desc: "Bend line to edge", n: 52, ref: 1, tag: "reference dimension", how: "In brackets: a reference dimension. It is not inspected." },
      ],
      notes: ["1. Break all sharp edges.", "2. Anodise clear after machining."], revs: [["A", "First issue"]],
      po: { no: "PO-9-55012", rev: "A", qty: 40, material: "6082-T6", heat: "9H-41107", cert: "3.1 certificate required" },
      cert: { no: "MC-9-7781", heat: "9H-41107", grade: "6082-T6" }, flags: [] },
    { id: "Q2", name: "Shaft sleeve", part: "9100-0518", rev: "B", material: "Stainless 316L", gen: GEN_B,
      items: [
        { id: "1", text: "Ø20.00 -0.02/-0.05", desc: "Outside diameter", n: 20, tol: { lo: -0.05, up: -0.02 }, tag: "plain callout", how: "Read from the callout: both deviations are below nominal." },
        { id: "2", text: "Ø12.0 (SEE NOTE 2)", desc: "Bore", n: 12, tol: { lo: 0, up: 0.018 }, tag: "note overrides callout", how: "The callout has no tolerance, but note 2 gives +0.018/0. The general block does not apply." },
        { id: "3", text: "45", desc: "Length", n: 45, tol: { gen: 1 }, tag: "general block", how: "No tolerance. Row over 30 to 120 gives ±0.3." },
        { id: "4", text: "3.2 ±0.1", desc: "Groove width", n: 3.2, tol: { lo: 0, up: 0.1 }, tag: "note overrides callout", how: "Note 3 replaces the callout tolerance with +0.10/0." },
        { id: "5", text: "1 x 45°", desc: "Chamfer length", n: 1, tol: { gen: 1 }, tag: "general block", how: "No tolerance. Row 0.5 to 6 gives ±0.1." },
      ],
      notes: ["1. Remove all burrs.", "2. Bore Ø12.0 +0.018/0, honed.", "3. Groove width 3.2 +0.10/0. This replaces the tolerance shown on the callout."], revs: [["A", "First issue"], ["B", "Note 3 added"]],
      po: { no: "PO-9-55031", rev: "B", qty: 120, material: "316L", heat: "9K-20871", cert: "3.1 certificate required" },
      cert: { no: "MC-9-7802", heat: "9K-20871", grade: "1.4404" }, flags: [],
      gradeNote: "1.4404 is the EN number for 316L, so the grade matches." },
    { id: "Q3", name: "Cover plate", part: "9100-0733", rev: "C", material: "Aluminium 5083-H111", gen: GEN_A,
      items: [
        { id: "1", text: "90 ±0.1", desc: "Length", n: 90, tol: { pm: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "2", text: "50", desc: "Width", n: 50, tol: { gen: 1 }, tag: "general block", how: "No tolerance. Row over 30 to 120 gives ±0.3." },
        { id: "3", text: "18.0 ±0.05", desc: "Hole position from datum edge", n: 18, tol: { pm: 0.05 }, tag: "revision", how: "Rev C moved this hole to 18.0. The superseded rev B sheet in the same pack still says 15.0." },
        { id: "4", text: "4X Ø6.6 ±0.1", desc: "Through holes", n: 6.6, tol: { pm: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "5", text: "3 ±0.05", desc: "Thickness", n: 3, tol: { pm: 0.05 }, tag: "plain callout", how: "Read from the callout." },
      ],
      notes: ["1. Break all sharp edges."], revs: [["B", "Thickness tolerance tightened"], ["C", "Item 3 hole position 18.0 (was 15.0), ECN 9-0412"]],
      old: "Also in the pack: the rev B sheet, where item 3 reads 15.0 ±0.05.",
      po: { no: "PO-9-55047", rev: "C", qty: 25, material: "5083-H111", heat: "9H-63318", cert: "3.1 certificate required" },
      cert: { no: "MC-9-7815", heat: "9H-63318", grade: "5083-H111" }, flags: [] },
    { id: "Q4", name: "Adapter flange", part: "9100-0857", rev: "A", material: "Steel S355J2", gen: GEN_D,
      items: [
        { id: "1", text: "Ø80.0 ±0.1", desc: "Outside diameter", n: 80, tol: { pm: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "2", text: "PCD 63.5 ±0.1", desc: "Bolt circle diameter", n: 63.5, tol: { pm: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "3", text: "6X Ø9.0", desc: "Bolt holes", n: 9, dec: 1, tol: { gen: 1 }, tag: "general block", how: "No tolerance. One decimal place, so the block gives ±0.2." },
        { id: "4", text: ".250 ±.005 IN", desc: "Thread depth (customer inch callout)", n: 0.25 * IN, tol: { inch: [0.25, 0.005] }, tag: "mixed units", how: "Inches on a metric drawing: 0.250 in = 6.35 mm and ±0.005 in = ±0.127 mm." },
        { id: "5", text: "12.00", desc: "Thickness", n: 12, dec: 2, tol: { gen: 1 }, tag: "general block", how: "No tolerance. Two decimal places, so the block gives ±0.05." },
      ],
      notes: ["1. Thread depth per customer spec, inch units."], revs: [["A", "First issue"]],
      po: { no: "PO-9-55063", rev: "A", qty: 60, material: "S355J2", heat: "9H-55201", cert: "3.1 certificate required" },
      cert: { no: "MC-9-7829", heat: "9H-55210", grade: "S355J2" }, flags: ["heat_mismatch"] },
    { id: "Q5", name: "Spacer", part: "9100-0921", rev: "E", material: "Stainless 316L", gen: GEN_B,
      items: [
        { id: "1", text: "Ø25.0 ±0.1", desc: "Outside diameter", n: 25, tol: { pm: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "2", text: "18 ±0.05", desc: "Length", n: 18, tol: { pm: 0.05 }, tag: "revision", how: "Planned from the rev E sheet supplied (rev E tightened it from ±0.1). The order says rev D, so a person must confirm which revision applies." },
        { id: "3", text: "Ø10.5 +0.1/0", desc: "Bore", n: 10.5, tol: { lo: 0, up: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "4", text: "0.5 x 45°", desc: "Chamfer length", n: 0.5, tol: { gen: 1 }, tag: "general block", how: "No tolerance. Row 0.5 to 6 gives ±0.1." },
      ],
      notes: ["1. Remove all burrs."], revs: [["D", "Bore tolerance changed"], ["E", "Item 2 length tolerance ±0.05 (was ±0.1)"]],
      po: { no: "PO-9-55078", rev: "D", qty: 200, material: "316L", heat: "9K-21904", cert: "3.1 certificate required" },
      cert: { no: "MC-9-7840", heat: "9K-21904", grade: "1.4301" }, flags: ["rev_mismatch", "grade_mismatch"],
      gradeNote: "1.4301 is the EN number for 304, not 316L." },
    { id: "Q6", name: "Valve body", part: "9100-1044", rev: "A", material: "Brass CW614N", gen: GEN_A,
      items: [
        { id: "1", text: "36 ±0.1", desc: "Body length", n: 36, tol: { pm: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "2", text: "Ø14.0 ±0.0▒", desc: "Port bore", n: 14, tol: { illegible: 1 }, tag: "illegible tolerance", how: "The last digit of the tolerance is lost in the scan. The plan keeps the characteristic, leaves the limits empty and flags it. Guessing is wrong." },
        { id: "3", text: "22", desc: "Hex across flats", n: 22, tol: { gen: 1 }, tag: "general block", how: "No tolerance. Row 0.5 to 30 gives ±0.2." },
        { id: "4", text: "Ø4.5 +0.1/0", desc: "Pilot hole", n: 4.5, tol: { lo: 0, up: 0.1 }, tag: "plain callout", how: "Read from the callout." },
        { id: "5", text: "(12)", desc: "Port centre height", n: 12, ref: 1, tag: "reference dimension", how: "In brackets: a reference dimension. It is not inspected." },
      ],
      notes: ["1. Scanned copy, customer original not available."], revs: [["A", "First issue"]],
      po: { no: "PO-9-55090", rev: "A", qty: 80, material: "CW614N", heat: "9B-30552", cert: "3.1 certificate required" },
      cert: null, flags: ["cert_missing", "tol_illegible"] },
  ];

  function genTol(p, it) {
    if (p.gen.kind === "dec") return p.gen.rows.find((r) => r[0] === it.dec)[1];
    const row = p.gen.rows.find((r, i) => (i === 0 ? it.n >= r[0] : it.n > r[0]) && it.n <= r[1]);
    return row ? row[2] : null;
  }
  function limits(p, it) {
    const t = it.tol;
    if (t.illegible) return [null, null];
    if (t.inch) return [r4((t.inch[0] - t.inch[1]) * IN), r4((t.inch[0] + t.inch[1]) * IN)];
    if (t.pm !== undefined) return [r4(it.n - t.pm), r4(it.n + t.pm)];
    if (t.lo !== undefined) return [r4(it.n + t.lo), r4(it.n + t.up)];
    const g = genTol(p, it); return [r4(it.n - g), r4(it.n + g)];
  }
  const GOLD = Object.fromEntries(PACKS.map((p) => [p.id, { chars: p.items.filter((it) => !it.ref).map((it) => { const [lo, hi] = limits(p, it); return { id: it.id, lo, hi }; }), flags: p.flags.slice() }]));

  // Two synthetic planner builds with realistic, different mistakes.
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const set = (rel, pid, id, lo, hi) => { const c = rel[pid].chars.find((x) => x.id === id); c.lo = lo; c.hi = hi; };
  const A = clone(GOLD);
  A.Q1.chars.push({ id: "6", lo: 51.7, hi: 52.3 });                 // planned the reference dimension
  set(A, "Q2", "2", 11.8, 12.2);                                      // general block instead of note 2
  set(A, "Q2", "4", 3.1, 3.3);                                        // callout tolerance instead of note 3
  set(A, "Q3", "3", 14.95, 15.05);                                    // read the superseded rev B sheet
  A.Q4.chars = A.Q4.chars.filter((c) => c.id !== "3");                // skipped an untoleranced feature
  set(A, "Q4", "4", 0.245, 0.255); A.Q4.flags = [];                   // inch values read as mm; missed the heat
  A.Q5.flags = ["grade_mismatch"];                                    // missed the revision mismatch
  set(A, "Q6", "2", 13.95, 14.05); A.Q6.flags = ["cert_missing"];     // guessed the unreadable tolerance
  A.Q6.chars.push({ id: "5", lo: 11.8, hi: 12.2 });
  const B = clone(GOLD);
  set(B, "Q1", "1", 139.7, 140.3);                                    // applied the 30 to 120 row to 140
  B.Q2.flags = ["grade_mismatch"];                                    // treats 1.4404 and 316L as different grades
  const RELEASES = { "Planner build A (synthetic)": A, "Planner build B (synthetic)": B };

  const TAGS = ["plain callout", "general block", "note overrides callout", "revision", "mixed units", "reference dimension", "certificate", "illegible tolerance"];
  const close = (a, b) => a != null && b != null && Math.abs(+a - +b) <= 0.0005;
  function score(out) {
    const per = {}; const tags = Object.fromEntries(TAGS.map((t) => [t, { n: 0, ok: 0 }]));
    let nChar = 0, found = 0, tolOk = 0, nFlag = 0, caught = 0, falseFlags = 0, extras = 0, packsOk = 0;
    for (const p of PACKS) {
      const o = out[p.id] || {}; const chars = Array.isArray(o.chars) ? o.chars : []; const flags = Array.isArray(o.flags) ? o.flags.map(String) : [];
      const byId = {}; chars.forEach((c) => { if (c && c.id != null) byId[String(c.id)] = c; });
      const rows = [];
      for (const it of p.items) {
        const c = byId[it.id]; const [glo, ghi] = it.ref ? [null, null] : limits(p, it);
        let ok, why = "", got = null;
        if (c) { const k = String(c.unit || "mm").toLowerCase() === "in" ? IN : 1; got = [c.lo == null || c.lo === "" ? null : r4(+c.lo * k), c.hi == null || c.hi === "" ? null : r4(+c.hi * k)]; }
        if (it.ref) { ok = !c; why = ok ? "" : "reference dimension planned as a characteristic"; if (c) extras++; }
        else {
          nChar++; if (c) found++;
          if (!c) { ok = false; why = "not in the plan"; }
          else if (glo === null) { ok = got[0] === null && got[1] === null; why = ok ? "" : "guessed a tolerance the drawing does not show"; }
          else { ok = close(got[0], glo) && close(got[1], ghi); why = ok ? "" : "wrong limits"; }
          if (ok) tolOk++;
        }
        tags[it.tag].n++; if (ok) tags[it.tag].ok++;
        rows.push({ kind: it.ref ? "ref" : "char", it, gold: [glo, ghi], got, ok, why });
      }
      const known = new Set(p.items.map((it) => it.id));
      const unknown = Object.keys(byId).filter((id) => !known.has(id)); extras += unknown.length;
      for (const f of p.flags) { nFlag++; const ok = flags.includes(f); if (ok) caught++; tags[FLAG_TAG[f]].n++; if (ok) tags[FLAG_TAG[f]].ok++; rows.push({ kind: "flag", f, ok, why: ok ? "" : "not flagged" }); }
      const wrongFlags = [...new Set(flags)].filter((f) => !p.flags.includes(f)); falseFlags += wrongFlags.length;
      const allOk = rows.every((r) => r.ok) && !wrongFlags.length && !unknown.length; if (allOk) packsOk++;
      per[p.id] = { rows, wrongFlags, unknown, allOk };
    }
    return { per, tags, nChar, found, tolOk, nFlag, caught, falseFlags, extras, packsOk, nPacks: PACKS.length };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  let current = Object.keys(RELEASES)[1], pack = "Q2", lastOut = RELEASES[current];
  const fmt = (v) => (v === null || v === undefined ? "blank" : (+v).toFixed(3).replace(/0+$/, "").replace(/\.$/, ""));
  const lim = (a) => (a[0] === null && a[1] === null ? "blank (flag it)" : `${fmt(a[0])} to ${fmt(a[1])}`);
  const genText = (g) => (g.kind === "dec" ? g.rows.map((r) => `${r[0] === 1 ? "X.X" : "X.XX"} ±${r[1]}`).join(" · ") + " · angles ±0.5°" : g.rows.map((r, i) => `${i ? "over " : ""}${r[0]} to ${r[1]}: ±${r[2]}`).join(" · "));
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

  function docs(p) {
    const items = p.items.map((it) => `<tr><td><span class="qlw-b">${esc(it.id)}</span></td><td class="mono">${esc(it.text)}</td><td>${esc(it.desc)}</td></tr>`).join("");
    const cert = p.cert ? `<table><tr><td>Certificate</td><td class="mono">${esc(p.cert.no)} · EN 10204 type 3.1</td></tr><tr><td>Heat</td><td class="mono">${esc(p.cert.heat)}</td></tr><tr><td>Grade</td><td class="mono">${esc(p.cert.grade)}</td></tr></table>` : `<div class="note">No certificate in this pack.</div>`;
    return `<div class="grid2" style="gap:10px"><div class="qlw-sheet"><div class="label">Drawing ${esc(p.part)} · rev ${esc(p.rev)} · ${esc(p.name)}</div>
      <div class="small">Material ${esc(p.material)} · units mm unless stated</div>
      <div class="small qlw-gen">General tolerances unless stated: ${esc(genText(p.gen))}</div>
      <table>${items}</table>
      <div class="small" style="margin-top:6px"><b>Notes</b><br>${p.notes.map(esc).join("<br>")}</div>
      <div class="small" style="margin-top:6px"><b>Revisions</b> ${p.revs.map((r) => `<span class="mono">${esc(r[0])}</span> ${esc(r[1])}`).join(" · ")}</div>
      ${p.old ? `<div class="small note" style="margin-top:6px">${esc(p.old)}</div>` : ""}</div>
      <div><div class="qlw-sheet"><div class="label">Purchase order</div><table><tr><td>Order</td><td class="mono">${esc(p.po.no)}</td></tr><tr><td>Part / rev</td><td class="mono">${esc(p.part)} rev ${esc(p.po.rev)}</td></tr><tr><td>Qty</td><td class="mono">${p.po.qty}</td></tr><tr><td>Material</td><td class="mono">${esc(p.po.material)}</td></tr><tr><td>Heat on delivery</td><td class="mono">${esc(p.po.heat)}</td></tr><tr><td colspan="2" class="small">${esc(p.po.cert)}</td></tr></table></div>
        <div class="qlw-sheet" style="margin-top:10px"><div class="label">Material certificate</div>${cert}</div></div>
      </div>`;
  }

  function planTable(p, s) {
    const R = s.per[p.id];
    const rows = R.rows.map((r) => {
      if (r.kind === "flag") return `<tr><td>flag</td><td colspan="2">${esc(FLAGS[r.f])}</td><td>${r.ok ? "raised" : "not raised"}</td><td><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "ok" : "missed"}</span></td></tr>`;
      const it = r.it;
      const gold = r.kind === "ref" ? "not inspected" : lim(r.gold);
      const got = !r.got ? "not planned" : r.got[0] === null && r.got[1] === null ? "left blank" : lim(r.got);
      return `<tr><td><span class="qlw-b">${esc(it.id)}</span></td><td>${esc(it.desc)}<div class="note small">${esc(it.how)}</div></td><td class="mono">${gold}</td><td class="mono">${got}</td><td><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "ok" : esc(r.why)}</span></td></tr>`;
    }).join("");
    const extra = R.wrongFlags.map((f) => `<tr><td>flag</td><td colspan="2">${esc(FLAGS[f] || f)}${p.gradeNote ? `<div class="note small">${esc(p.gradeNote)}</div>` : ""}</td><td>raised</td><td><span class="pill warn">should not be raised</span></td></tr>`).join("")
      + R.unknown.map((id) => `<tr><td class="mono">${esc(id)}</td><td colspan="2">Not an item on this drawing</td><td></td><td><span class="pill warn">extra</span></td></tr>`).join("");
    return `<div class="tablewrap"><table><tr><th>Item</th><th>Characteristic and how it was worked out</th><th>Limits (mm)</th><th>This build</th><th></th></tr>${rows}${extra}</table></div>
      <div class="small" style="margin-top:8px">${R.allOk ? '<span class="pill good">complete and correct plan</span>' : '<span class="pill bad">plan has gaps</span>'} ${p.gradeNote && !R.wrongFlags.length ? `<span class="note">${esc(p.gradeNote)}</span>` : ""}</div>`;
  }

  function render() {
    const s = score(lastOut);
    const stat = (label, big, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad ? ' style="color:var(--bad)"' : ""}>${big}</div><div class="note">${note}</div></div>`;
    $("qlw-stats").innerHTML = stat("Characteristics found", `${s.found}/${s.nChar}`, "Each inspectable item on the six drawings.")
      + stat("Tolerances read correctly", `${s.tolOk}/${s.nChar} <small>${pct(s.tolOk, s.nChar)}%</small>`, "Both limits within 0.0005 mm, after unit conversion.")
      + stat("Flags raised that should be", `${s.caught}/${s.nFlag}`, `${s.falseFlags} raised that should not be.`, s.caught < s.nFlag)
      + stat("Extra items planned", `${s.extras}`, "Reference dimensions or items not on the drawing.", s.extras > 0)
      + stat("Packs with a complete, correct plan", `${s.packsOk}/${s.nPacks}`, "Every item and flag right, nothing extra.", s.packsOk < s.nPacks)
      + `<div class="card"><div class="label">Against the other build</div>${compare(s)}</div>`;
    $("qlw-tags").innerHTML = `<div class="label">Items right by planted trap</div>` + TAGS.map((t) => { const v = s.tags[t]; return `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`; }).join("");
    $("qlw-packs").innerHTML = PACKS.map((p) => `<button class="${p.id === pack ? "on" : ""}" data-p="${p.id}">${p.id} ${esc(p.name)} ${s.per[p.id].allOk ? "✓" : "✗"}</button>`).join("");
    const P = PACKS.find((p) => p.id === pack);
    $("qlw-doc").innerHTML = docs(P);
    $("qlw-plan").innerHTML = planTable(P, s);
  }
  function compare(s) {
    const names = Object.keys(RELEASES); if (!RELEASES[current]) return `<div class="note">Your pasted output is scored against the same hand-worked plans.</div>`;
    const other = names.find((n) => n !== current); const o = score(RELEASES[other]);
    const fixed = PACKS.filter((p) => s.per[p.id].allOk && !o.per[p.id].allOk).map((p) => p.id), broke = PACKS.filter((p) => !s.per[p.id].allOk && o.per[p.id].allOk).map((p) => p.id);
    return `<div class="stat">${broke.length ? `<span style="color:var(--bad)">${broke.length} worse</span>` : "0 worse"}</div><div class="note">vs ${esc(other.replace(" (synthetic)", ""))}: right here and wrong there ${fixed.join(", ") || "none"}; wrong here and right there ${broke.join(", ") || "none"}.</div>`;
  }
  function tabs() {
    $("qlw-tabs").innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === current ? "on" : ""}" data-r="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-r="__own">Paste my own</button>`;
  }
  function pick(n) {
    current = n; tabs();
    if (n === "__own") { $("qlw-own").open = true; $("qlw-ta").value = JSON.stringify(Object.fromEntries(PACKS.map((p) => [p.id, { chars: [], flags: [] }])), null, 1); return; }
    lastOut = RELEASES[n]; $("qlw-ta").value = JSON.stringify(lastOut, null, 1); $("qlw-msg").textContent = ""; render();
  }
  function scoreText() {
    let out; try { out = JSON.parse($("qlw-ta").value); } catch (e) { $("qlw-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    if (!out || typeof out !== "object" || Array.isArray(out)) { $("qlw-msg").innerHTML = `<span class="err">Expected an object keyed by pack id (Q1 to Q6).</span>`; return; }
    const known = Object.keys(out).filter((k) => PACKS.some((p) => p.id === k)).length;
    $("qlw-msg").textContent = `Scored ${known} of ${PACKS.length} packs${known < PACKS.length ? " (missing packs count as empty plans)" : ""}.`;
    lastOut = out; render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    tabs(); $("qlw-ta").value = JSON.stringify(lastOut, null, 1); render();
    $("qlw-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) pick(b.getAttribute("data-r")); };
    $("qlw-packs").onclick = (e) => { const b = e.target.closest("button"); if (b) { pack = b.getAttribute("data-p"); render(); } };
    $("qlw-go").onclick = scoreText;
    $("qlw-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ units: "mm", flags: FLAGS, packs: PACKS, plans: GOLD }, null, 2)], { type: "application/json" })); a.download = "qualiwise-inspection-plan-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  });
})();
