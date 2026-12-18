/* Choices and extras consistency checks (demo). A synthetic housing project: two stairwells, 24 apartments, an option
   catalogue with price history and building rules, choice deadlines per trade, buyer selections and an options BOQ
   export, with errors planted on purpose. The checks read the two exports as CSV text and report every problem by
   apartment, trade and deadline. Project, apartments, options, prices and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const eur = (x) => "€" + x.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const EXPORT_DATE = "2027-04-01";
  const TRADES = { KIT: "Kitchen", BTH: "Bathroom", ELE: "Electrical", FLR: "Flooring", WAL: "Walls and paint" };
  const DEADLINES = {
    A: { BTH: "2027-01-15", ELE: "2027-01-15", KIT: "2027-01-31", FLR: "2027-02-28", WAL: "2027-03-15" },
    B: { BTH: "2027-02-15", ELE: "2027-02-15", KIT: "2027-02-28", FLR: "2027-03-31", WAL: "2027-04-15" },
  };
  const FLOORS = ["kitchen", "living room", "bedroom", "bedroom 2", "hall"];
  const O = (code, trade, slot, name, unit, rooms, prices, multi) => ({ code, trade, slot, name, unit, rooms, prices, multi: !!multi });
  const CAT = [
    O("FL-OAK", "FLR", "floor", "Oak parquet, 3-strip", "m²", FLOORS, [["2026-09-01", 36], ["2027-01-15", 41]]),
    O("FL-VIN", "FLR", "floor", "Vinyl plank, stone grey", "m²", FLOORS, [["2026-09-01", 14]]),
    O("BT-LRG", "BTH", "floor tile", "Large-format floor tile 30×60", "m²", ["bathroom"], [["2026-09-01", 48]]),
    O("BT-UFH", "BTH", "heating", "Electric underfloor heating", "m²", ["bathroom"], [["2026-09-01", 65]]),
    O("BT-TUB", "BTH", "bathing", "Bathtub 160 cm with screen", "pcs", ["bathroom"], [["2026-09-01", 690]]),
    O("BT-WMC", "BTH", "storage", "Washing machine niche with tall cabinet", "pcs", ["bathroom"], [["2026-09-01", 540]]),
    O("KI-QTZ", "KIT", "worktop", "Quartz worktop", "pcs", ["kitchen"], [["2026-09-01", 780], ["2027-01-01", 840]]),
    O("KI-IND", "KIT", "hob", "Induction hob, 4 zones", "pcs", ["kitchen"], [["2026-09-01", 420]]),
    O("KI-UPC", "KIT", "upper cabinets", "Upper wall cabinets to ceiling", "pcs", ["kitchen"], [["2026-09-01", 610]]),
    O("EL-16A", "ELE", "hob supply", "16 A supply for the hob", "pcs", ["kitchen"], [["2026-09-01", 180]]),
    O("EL-UCL", "ELE", "cabinet light", "LED strip under upper cabinets", "pcs", ["kitchen"], [["2026-09-01", 260]]),
    O("EL-SOCK", "ELE", "extra sockets", "Extra double socket", "pcs", ["kitchen", "living room", "bedroom", "bedroom 2"], [["2026-09-01", 95]], true),
    O("EL-DIM", "ELE", "dimmer", "Dimmer for ceiling light", "pcs", ["living room", "bedroom"], [["2026-09-01", 120]]),
    O("WL-ACC", "WAL", "feature wall", "Accent colour on one wall", "wall", ["living room", "bedroom", "bedroom 2"], [["2026-09-01", 180]]),
    O("WL-WPA", "WAL", "feature wall", "Feature wallpaper on one wall", "wall", ["living room", "bedroom", "bedroom 2"], [["2026-09-01", 240]]),
  ];
  const BY = Object.fromEntries(CAT.map((o) => [o.code, o]));
  const EXCLUDES = [["BT-TUB", "BT-WMC", "both need the bathroom end wall"]];
  const REQUIRES = [["KI-IND", "EL-16A", "the induction hob needs its own 16 A supply"], ["EL-UCL", "KI-UPC", "the LED strip mounts under the upper cabinets"]];
  const TYPES = {
    T1: { label: "1 room + kitchen", rooms: { kitchen: 7.2, "living room": 19.8, bathroom: 4.2, hall: 4.9 } },
    T2: { label: "2 rooms + kitchen", rooms: { kitchen: 9.6, "living room": 18.4, bedroom: 11.2, bathroom: 4.8, hall: 6.0 } },
    T3: { label: "3 rooms + kitchen", rooms: { kitchen: 11.0, "living room": 22.5, bedroom: 12.4, "bedroom 2": 9.8, bathroom: 5.6, hall: 7.3 } },
  };
  const priceOn = (code, date) => { let p = null; for (const [from, v] of BY[code].prices) if (from <= date) p = v; return p; };
  const addDays = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const r2 = (x) => Math.round(x * 100) / 100;

  // ---------- synthetic project, selections and BOQ ----------
  const APTS = (() => { const r = rng(77), out = []; for (const s of ["A", "B"]) for (let n = 1; n <= 12; n++) { const type = ["T1", "T2", "T3"][(n - 1) % 3], rooms = {}; for (const [k, a] of Object.entries(TYPES[type].rooms)) rooms[k] = +(a * (1 + 0.06 * (r() - 0.5))).toFixed(1); out.push({ id: s + n, stair: s, type, floor: Math.ceil(n / 3), rooms }); } return out; })();
  const APT = Object.fromEntries(APTS.map((a) => [a.id, a]));
  const PLANTS = [
    { apt: "A4", types: ["late"], why: "oak parquet confirmed 3 days after the flooring deadline, no site approval" },
    { apt: "B7", types: ["late_approved"], why: "quartz worktop confirmed after the kitchen deadline with a site approval reference (should be a warning, not an error)" },
    { apt: "A9", types: ["exclude"], why: "bathtub and washing machine niche in the same bathroom" },
    { apt: "B3", types: ["slot"], why: "oak parquet and vinyl plank both confirmed for the living room floor" },
    { apt: "B10", types: ["requires"], why: "induction hob without the 16 A supply" },
    { apt: "A2", types: ["late"], why: "16 A supply confirmed with the induction hob, ten days after the electrical deadline" },
    { apt: "A6", types: ["price"], why: "oak parquet confirmed after the price change but charged at the old price" },
    { apt: "B5", types: ["total"], why: "three extra sockets with a line total for two" },
    { apt: "A11", types: ["qty"], why: "parquet quantity 0.7 m² below the living room area" },
    { apt: "B8", types: ["boq_missing"], why: "large-format bathroom tile confirmed but never written to the BOQ" },
    { apt: "A7", types: ["boq_stale", "boq_missing"], why: "buyer changed vinyl to oak; the BOQ still lists vinyl" },
    { apt: "B2", types: ["boq_qty"], why: "BOQ quantity for bedroom parquet 1.2 m² above the confirmed quantity" },
    { apt: "B12", types: ["not_offered"], why: "parquet selected for the bathroom" },
    { apt: "A3", types: ["draft_late"], why: "quartz worktop left as a draft after the kitchen deadline" },
  ];
  function generate() {
    const r = rng(2027), sels = [];
    const confirmDate = (a, trade) => addDays(DEADLINES[a.stair][trade], -(2 + Math.floor(38 * r())));
    const stamp = (d) => `${d}T${String(8 + Math.floor(14 * r())).padStart(2, "0")}:${String(Math.floor(60 * r())).padStart(2, "0")}`;
    const add = (a, room, code, date, o = {}) => { const qty = o.qty !== undefined ? o.qty : BY[code].unit === "m²" ? a.rooms[room] : 1; const unit = o.unit !== undefined ? o.unit : priceOn(code, date || EXPORT_DATE);
      sels.push({ apt: a.id, room, code, qty, unit, total: o.total !== undefined ? o.total : r2(unit * qty), status: date ? "confirmed" : "draft", at: date ? stamp(date) : "", ref: o.ref || "" }); };
    const drop = (a, room, slot) => { for (let i = sels.length - 1; i >= 0; i--) if (sels[i].apt === a.id && sels[i].room === room && BY[sels[i].code].slot === slot) sels.splice(i, 1); };
    for (const a of APTS) {
      const has = (k) => a.rooms[k] !== undefined, d = {}; for (const t of Object.keys(TRADES)) d[t] = confirmDate(a, t);
      const fl = r(); if (fl < 0.65) { const code = fl < 0.45 ? "FL-OAK" : "FL-VIN"; for (const k of ["living room", "bedroom", "bedroom 2", "hall"]) if (has(k)) add(a, k, code, d.FLR); }
      if (r() < 0.4) add(a, "bathroom", "BT-LRG", d.BTH);
      if (r() < 0.35) add(a, "bathroom", "BT-UFH", d.BTH);
      const tub = a.type !== "T1" && r() < 0.3; if (tub) add(a, "bathroom", "BT-TUB", d.BTH); else if (r() < 0.35) add(a, "bathroom", "BT-WMC", d.BTH);
      if (r() < 0.4) add(a, "kitchen", "KI-QTZ", d.KIT);
      if (r() < 0.5) { const e = d.ELE < d.KIT ? d.ELE : d.KIT; add(a, "kitchen", "KI-IND", e); add(a, "kitchen", "EL-16A", e); }
      if (r() < 0.5) { add(a, "kitchen", "KI-UPC", d.KIT < d.ELE ? d.KIT : d.ELE); if (r() < 0.5) add(a, "kitchen", "EL-UCL", d.KIT < d.ELE ? d.KIT : d.ELE); }
      if (r() < 0.6) add(a, "living room", "EL-SOCK", d.ELE, { qty: 1 + Math.floor(3 * r()) });
      if (r() < 0.3) add(a, "living room", "EL-DIM", d.ELE);
      const wl = r(); if (wl < 0.55) add(a, wl < 0.35 ? "living room" : has("bedroom") ? "bedroom" : "living room", wl < 0.35 ? "WL-ACC" : "WL-WPA", d.WAL < EXPORT_DATE ? d.WAL : ""); // not yet confirmed on the export date: still a draft
    }
    // Planted problems.
    const A = APT;
    drop(A.A4, "living room", "floor"); add(A.A4, "living room", "FL-OAK", "2027-03-03");
    drop(A.B7, "kitchen", "worktop"); add(A.B7, "kitchen", "KI-QTZ", "2027-03-10", { ref: "SA-9021" });
    drop(A.A9, "bathroom", "bathing"); drop(A.A9, "bathroom", "storage"); add(A.A9, "bathroom", "BT-TUB", "2027-01-08"); add(A.A9, "bathroom", "BT-WMC", "2027-01-08");
    drop(A.B3, "living room", "floor"); add(A.B3, "living room", "FL-OAK", "2027-03-12"); add(A.B3, "living room", "FL-VIN", "2027-03-20");
    drop(A.B10, "kitchen", "hob"); drop(A.B10, "kitchen", "hob supply"); add(A.B10, "kitchen", "KI-IND", "2027-02-20");
    drop(A.A2, "kitchen", "hob"); drop(A.A2, "kitchen", "hob supply"); add(A.A2, "kitchen", "KI-IND", "2027-01-25"); add(A.A2, "kitchen", "EL-16A", "2027-01-25");
    drop(A.A6, "living room", "floor"); add(A.A6, "living room", "FL-OAK", "2027-01-20", { unit: 36 });
    drop(A.B5, "living room", "extra sockets"); add(A.B5, "living room", "EL-SOCK", "2027-02-02", { qty: 3, total: 190 });
    drop(A.A11, "living room", "floor"); add(A.A11, "living room", "FL-OAK", "2027-02-10", { qty: r2(A.A11.rooms["living room"] - 0.7) });
    drop(A.B8, "bathroom", "floor tile"); add(A.B8, "bathroom", "BT-LRG", "2027-02-01");
    drop(A.A7, "living room", "floor"); add(A.A7, "living room", "FL-OAK", "2027-02-19");
    drop(A.B2, "bedroom", "floor"); add(A.B2, "bedroom", "FL-OAK", "2027-03-02");
    add(A.B12, "bathroom", "FL-OAK", "2027-03-05");
    drop(A.A3, "kitchen", "worktop"); add(A.A3, "kitchen", "KI-QTZ", "");
    sels.sort((p, q) => p.apt.localeCompare(q.apt, "en", { numeric: true }) || p.room.localeCompare(q.room) || p.code.localeCompare(q.code));
    sels.forEach((s, i) => (s.id = "S-" + (9001 + i)));
    // Options BOQ: one line per confirmed selection, written by trade.
    let boq = sels.filter((s) => s.status === "confirmed").map((s) => ({ trade: BY[s.code].trade, apt: s.apt, room: s.room, code: s.code, qty: s.qty, unit: BY[s.code].unit }));
    boq = boq.filter((b) => !(b.apt === "B8" && b.code === "BT-LRG"));
    boq.forEach((b) => { if (b.apt === "A7" && b.room === "living room" && b.code === "FL-OAK") b.code = "FL-VIN"; if (b.apt === "B2" && b.room === "bedroom" && b.code === "FL-OAK") b.qty = r2(b.qty + 1.2); });
    boq.sort((p, q) => p.trade.localeCompare(q.trade) || p.apt.localeCompare(q.apt, "en", { numeric: true }));
    const selCsv = ["selection_id,apartment,room,option_code,qty,unit_price,line_total,status,confirmed_at,approval_ref"].concat(sels.map((s) => [s.id, s.apt, s.room, s.code, s.qty, s.unit.toFixed(2), s.total.toFixed(2), s.status, s.at, s.ref].join(","))).join("\n");
    const boqCsv = ["trade,apartment,room,material_code,qty,unit"].concat(boq.map((b) => [b.trade, b.apt, b.room, b.code, b.qty, b.unit].join(","))).join("\n");
    return { selCsv, boqCsv };
  }

  // ---------- the checks: read only the two CSV exports plus the project data (catalogue, rules, deadlines, rooms) ----------
  function csv(text, need) {
    const lines = text.trim().split(/\r?\n/).filter((l) => l.trim()), head = lines[0].split(",").map((h) => h.trim());
    for (const k of need) if (!head.includes(k)) throw new Error(`column "${k}" is missing`);
    return lines.slice(1).map((l, i) => { const v = l.split(","), o = { _line: i + 2 }; head.forEach((h, j) => (o[h] = (v[j] || "").trim())); return o; });
  }
  function check(selText, boqText) {
    const issues = [], sev = { late: "error", late_approved: "warn", draft_late: "warn", exclude: "error", slot: "error", requires: "error", price: "error", total: "error", qty: "error", boq_missing: "error", boq_stale: "error", boq_qty: "error", not_offered: "error", unknown: "error" };
    const push = (apt, trade, type, detail, ids, euro) => { const a = APT[apt]; issues.push({ apt, trade, type, sev: sev[type], deadline: a && trade ? DEADLINES[a.stair][trade] : "", detail, ids, euro: euro || 0 }); };
    const S = csv(selText, ["selection_id", "apartment", "room", "option_code", "qty", "unit_price", "line_total", "status", "confirmed_at", "approval_ref"]);
    const B = csv(boqText, ["trade", "apartment", "room", "material_code", "qty"]);
    const ok = [], valid = [];
    for (const s of S) {
      const a = APT[s.apartment], o = BY[s.option_code];
      if (a && o) valid.push(s);
      if (!a || !o) { push(s.apartment, o ? o.trade : "", "unknown", `${s.selection_id}: ${!a ? "apartment " + s.apartment : "option " + s.option_code} is not in the project data.`, [s.selection_id]); continue; }
      if (a.rooms[s.room] === undefined || !o.rooms.includes(s.room)) { push(a.id, o.trade, "not_offered", `${s.selection_id}: ${o.code} (${o.name}) is not offered for the ${s.room}${a.rooms[s.room] === undefined ? ", which this apartment type does not have" : ""}.`, [s.selection_id]); continue; }
      const dl = DEADLINES[a.stair][o.trade], date = s.confirmed_at.slice(0, 10);
      if (s.status === "confirmed") {
        if (date > dl) push(a.id, o.trade, s.approval_ref ? "late_approved" : "late", `${s.selection_id}: ${o.code} confirmed ${date}, after the ${TRADES[o.trade].toLowerCase()} deadline ${dl}${s.approval_ref ? `; site approval ${s.approval_ref} on file, check the change reached the trade` : "; no site approval"}.`, [s.selection_id]);
        const p = priceOn(o.code, date), qty = +s.qty, unit = +s.unit_price, total = +s.line_total;
        if (Math.abs(unit - p) > 0.005) push(a.id, o.trade, "price", `${s.selection_id}: ${o.code} at ${eur(unit)}/${o.unit}, catalogue price on ${date} is ${eur(p)}.`, [s.selection_id], r2((p - unit) * qty));
        if (Math.abs(total - r2(unit * qty)) > 0.01) push(a.id, o.trade, "total", `${s.selection_id}: line total ${eur(total)} but ${qty} × ${eur(unit)} = ${eur(r2(unit * qty))}.`, [s.selection_id], r2(unit * qty - total));
        if (o.unit === "m²" && Math.abs(qty - a.rooms[s.room]) > 0.05) push(a.id, o.trade, "qty", `${s.selection_id}: ${o.code} quantity ${qty} m², the ${s.room} is ${a.rooms[s.room]} m² in the room schedule.`, [s.selection_id], r2(p * (a.rooms[s.room] - qty)));
        if (o.unit !== "m²" && (!Number.isInteger(qty) || qty < 1 || (!o.multi && qty !== 1))) push(a.id, o.trade, "qty", `${s.selection_id}: ${o.code} quantity ${qty} ${o.unit} is not allowed.`, [s.selection_id]);
      } else if (EXPORT_DATE > dl) push(a.id, o.trade, "draft_late", `${s.selection_id}: ${o.code} still a draft after the ${dl} deadline; the standard will be built unless it is approved.`, [s.selection_id]);
      ok.push(s);
    }
    // Room rules: one option per choice slot, excluded pairs; apartment rules: required companions.
    const byRoom = {}; ok.forEach((s) => (byRoom[s.apartment + "|" + s.room] = byRoom[s.apartment + "|" + s.room] || []).push(s));
    for (const [key, list] of Object.entries(byRoom)) {
      const [apt, room] = key.split("|"), slots = {};
      list.forEach((s) => (slots[BY[s.option_code].slot] = slots[BY[s.option_code].slot] || []).push(s));
      for (const [slot, l] of Object.entries(slots)) if (l.length > 1) push(apt, BY[l[0].option_code].trade, "slot", `${l.map((s) => s.option_code).join(" and ")} are both chosen for the ${room} ${slot}; only one can be built.`, l.map((s) => s.selection_id));
      for (const [x, y, why] of EXCLUDES) { const p = list.find((s) => s.option_code === x), q = list.find((s) => s.option_code === y); if (p && q) push(apt, BY[x].trade, "exclude", `${x} and ${y} in the same ${room}: ${why}.`, [p.selection_id, q.selection_id]); }
    }
    for (const a of APTS) {
      const mine = ok.filter((s) => s.apartment === a.id);
      for (const [x, y, why] of REQUIRES) { const p = mine.find((s) => s.option_code === x); if (p && !mine.some((s) => s.option_code === y)) push(a.id, BY[y].trade, "requires", `${p.selection_id}: ${x} chosen without ${y}; ${why}.`, [p.selection_id]); }
    }
    // BOQ: every confirmed selection must be there with the same quantity, and nothing else.
    const conf = {}; valid.filter((s) => s.status === "confirmed").forEach((s) => (conf[s.apartment + "|" + s.room + "|" + s.option_code] = s));
    const boq = {}; B.forEach((b) => (boq[b.apartment + "|" + b.room + "|" + b.material_code] = b));
    for (const [k, s] of Object.entries(conf)) { const b = boq[k], o = BY[s.option_code];
      if (!b) push(s.apartment, o.trade, "boq_missing", `${s.selection_id}: confirmed ${s.option_code} for the ${s.room} has no BOQ line.`, [s.selection_id]);
      else if (Math.abs(+b.qty - +s.qty) > 0.005) push(s.apartment, o.trade, "boq_qty", `${s.option_code} in the ${s.room}: BOQ says ${b.qty} ${o.unit}, confirmed selection ${s.selection_id} says ${s.qty}.`, [s.selection_id]); }
    for (const [k, b] of Object.entries(boq)) if (!conf[k]) push(b.apartment, b.trade, "boq_stale", `BOQ line ${b.material_code} for the ${b.room} (${b.qty} ${b.unit || ""}, export row ${b._line}) has no confirmed selection behind it.`, []);
    return { issues, nSel: S.length, nBoq: B.length, nConf: S.filter((s) => s.status === "confirmed").length, value: r2(S.filter((s) => s.status === "confirmed").reduce((t, s) => t + (+s.line_total || 0), 0)) };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const NAME = { late: "late confirmation", late_approved: "late, approved on site", draft_late: "unconfirmed after deadline", exclude: "options that cannot be built together", slot: "two choices for one slot", requires: "missing required option", price: "price differs from catalogue", total: "line total wrong", qty: "quantity differs from room schedule", boq_missing: "missing from BOQ", boq_stale: "BOQ line with no selection", boq_qty: "BOQ quantity differs", not_offered: "option not offered for this room", unknown: "unknown apartment or option" };
  let BASE, SEL_T, BOQ_T, RES, VIEW = "apartment", PICK = null;
  function render() {
    const iss = RES.issues, err = iss.filter((i) => i.sev === "error"), apts = new Set(iss.map((i) => i.apt)), euro = r2(iss.reduce((t, i) => t + i.euro, 0));
    let found = 0; const missed = [], extra = [];
    for (const p of PLANTS) { if (p.types.every((t) => iss.some((i) => i.apt === p.apt && i.type === t))) found++; else missed.push(p.apt); }
    iss.forEach((i) => { const p = PLANTS.find((x) => x.apt === i.apt); if (!p || !p.types.includes(i.type)) extra.push(`${i.apt} ${NAME[i.type]}`); });
    const edited = SEL_T !== BASE.selCsv || BOQ_T !== BASE.boqCsv;
    $("gbc-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Exports checked</div><div class="stat">${RES.nSel} <small>selection lines</small></div><div class="note">${RES.nConf} confirmed, ${RES.nSel - RES.nConf} drafts · ${RES.nBoq} BOQ lines · confirmed extras ${eur(RES.value)}</div></div>
      <div class="card"><div class="label">Problems</div><div class="stat">${err.length} <small>errors</small> ${iss.length - err.length} <small>warnings</small></div><div class="note">in ${apts.size} of ${APTS.length} apartments · pricing and quantity gaps worth ${eur(euro)}</div></div>
      <div class="card"><div class="label">Planted problems found</div><div class="stat">${found}/${PLANTS.length}</div><div class="note">${missed.length ? "Missed: " + missed.join(", ") : "None missed"} · ${extra.length ? "Not planted: " + esc(extra.join("; ")) : "no false alarms"}${edited ? " · exports edited by you" : ""}</div></div></div>`;
    // Apartment by trade grid.
    const cell = (apt, t) => iss.filter((i) => i.apt === apt && i.trade === t);
    $("gbc-grid").innerHTML = `<div class="tablewrap"><table class="gbc-grid"><tr><th>Apartment</th>${Object.entries(TRADES).map(([k, v]) => `<th>${v}<div class="note" style="text-transform:none;letter-spacing:0">A ${DEADLINES.A[k].slice(5)} · B ${DEADLINES.B[k].slice(5)}</div></th>`).join("")}</tr>${APTS.map((a) => `<tr><td><b>${a.id}</b> <span class="note">${TYPES[a.type].label}</span></td>${Object.keys(TRADES).map((t) => { const c = cell(a.id, t), e = c.some((i) => i.sev === "error"); return `<td><button class="gbc-c ${c.length ? (e ? "bad" : "warn") : ""}${PICK && PICK.apt === a.id && PICK.trade === t ? " on" : ""}" data-a="${a.id}" data-t="${t}">${c.length ? c.length : "·"}</button></td>`; }).join("")}</tr>`).join("")}</table></div>`;
    $("gbc-grid").querySelectorAll("button").forEach((b) => (b.onclick = () => { PICK = PICK && PICK.apt === b.dataset.a && PICK.trade === b.dataset.t ? null : { apt: b.dataset.a, trade: b.dataset.t }; render(); }));
    // Problem list, grouped.
    $("gbc-views").innerHTML = [["apartment", "By apartment"], ["trade", "By trade"], ["deadline", "By deadline"]].map(([k, v]) => `<button data-v="${k}" class="${VIEW === k ? "on" : ""}">${v}</button>`).join("") + (PICK ? `<button data-v="clear">Show all (filtered to ${PICK.apt}, ${TRADES[PICK.trade]})</button>` : "");
    $("gbc-views").querySelectorAll("button").forEach((b) => (b.onclick = () => { if (b.dataset.v === "clear") PICK = null; else VIEW = b.dataset.v; render(); }));
    const list = PICK ? iss.filter((i) => i.apt === PICK.apt && i.trade === PICK.trade) : iss;
    const key = (i) => (VIEW === "apartment" ? i.apt : VIEW === "trade" ? TRADES[i.trade] || "Unknown" : `${i.deadline || "no deadline"} · ${TRADES[i.trade] || ""}, stairwell ${i.apt[0]}`);
    const groups = {}; list.forEach((i) => (groups[key(i)] = groups[key(i)] || []).push(i));
    const order = Object.keys(groups).sort((p, q) => (VIEW === "apartment" ? p.localeCompare(q, "en", { numeric: true }) : p.localeCompare(q)));
    $("gbc-list").innerHTML = order.length ? order.map((g) => `<div class="case"><div class="row" style="justify-content:space-between"><b>${esc(g)}</b><span class="meta">${groups[g].length} problem${groups[g].length > 1 ? "s" : ""}</span></div>${groups[g].map((i) => `<div class="small" style="margin:6px 0"><span class="pill ${i.sev === "error" ? "bad" : "warn"}">${NAME[i.type]}</span> ${VIEW !== "apartment" ? `<b>${i.apt}</b> · ` : ""}${VIEW !== "trade" ? `${TRADES[i.trade] || ""} · ` : ""}deadline ${i.deadline || "n/a"}${i.euro ? ` · <span class="mono">${eur(i.euro)}</span>` : ""}<div class="note">${esc(i.detail)}</div></div>`).join("")}</div>`).join("") : '<p class="note">No problems.</p>';
    // Selections of the picked apartment.
    const apt = PICK ? PICK.apt : null;
    if (apt) {
      let S = []; try { S = csv(SEL_T, []); } catch (e) { S = []; }
      const flagged = new Set(iss.filter((i) => i.apt === apt).flatMap((i) => i.ids)), a = APT[apt];
      $("gbc-apt").innerHTML = `<div class="label">Apartment ${apt} · ${a ? TYPES[a.type].label + ", stairwell " + a.stair + ", rooms " + Object.entries(a.rooms).map(([k, v]) => `${k} ${v} m²`).join(", ") : ""}</div><div class="tablewrap"><table><tr><th>Line</th><th>Room</th><th>Option</th><th>Qty</th><th>Unit price</th><th>Total</th><th>Status</th><th>Confirmed</th></tr>${S.filter((s) => s.apartment === apt).map((s) => `<tr${flagged.has(s.selection_id) ? ' style="background:var(--bad-soft)"' : ""}><td class="mono">${esc(s.selection_id)}</td><td>${esc(s.room)}</td><td><span class="mono">${esc(s.option_code)}</span> <span class="note">${BY[s.option_code] ? esc(BY[s.option_code].name) : ""}</span></td><td>${esc(s.qty)}</td><td>${esc(s.unit_price)}</td><td>${esc(s.line_total)}</td><td>${esc(s.status)}</td><td class="small">${esc(s.confirmed_at.replace("T", " "))}${s.approval_ref ? " · " + esc(s.approval_ref) : ""}</td></tr>`).join("")}</table></div>`;
    } else $("gbc-apt").innerHTML = '<p class="note">Click a cell in the grid to see that apartment\'s selection lines, with the flagged ones highlighted.</p>';
    $("gbc-key").innerHTML = PLANTS.map((p) => `<div class="small" style="margin:4px 0"><b>${p.apt}</b> · ${p.types.map((t) => NAME[t]).join(" + ")}: ${esc(p.why)}</div>`).join("");
  }
  function run() {
    try { RES = check(SEL_T, BOQ_T); $("gbc-err").textContent = ""; render(); }
    catch (e) { $("gbc-err").textContent = "Could not read the export: " + e.message; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    BASE = generate(); SEL_T = BASE.selCsv; BOQ_T = BASE.boqCsv;
    $("gbc-cat").innerHTML = `<div class="tablewrap" style="max-height:300px;overflow:auto"><table><tr><th>Code</th><th>Trade</th><th>Option</th><th>Rooms</th><th>Price</th></tr>${CAT.map((o) => `<tr><td class="mono">${o.code}</td><td>${TRADES[o.trade]}</td><td>${esc(o.name)} <span class="note">(${o.slot})</span></td><td class="small">${o.rooms.join(", ")}</td><td class="small">${o.prices.map(([d, p]) => `${eur(p)}/${o.unit} from ${d}`).join("<br>")}</td></tr>`).join("")}</table></div>
      <p class="small note">Rules: one option per choice slot in a room; ${EXCLUDES.map(([x, y, w]) => `${x} excludes ${y} (${w})`).join("; ")}; ${REQUIRES.map(([x, y, w]) => `${x} requires ${y} (${w})`).join("; ")}. Export date ${EXPORT_DATE}.</p>`;
    $("gbc-sel").value = SEL_T; $("gbc-boq").value = BOQ_T;
    $("gbc-run").onclick = () => { SEL_T = $("gbc-sel").value; BOQ_T = $("gbc-boq").value; run(); };
    $("gbc-reset").onclick = () => { SEL_T = BASE.selCsv; BOQ_T = BASE.boqCsv; $("gbc-sel").value = SEL_T; $("gbc-boq").value = BOQ_T; run(); };
    run();
  });
})();
