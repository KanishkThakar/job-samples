/* Weekly maintenance schedule test set (demo). Six invented weekly backlogs for one plant, each with traps planted on
   purpose (a scarce craft needed twice on one shift, permits not yet approved or only valid later in the week, work
   that only fits inside a line shutdown, a long job split into operations that must stay in order, a contractor
   order that settles to a different cost centre, technicians on leave who still appear as capacity, and easy weeks
   that should plan cleanly). Each week lists the constraints a valid plan must meet. Two scheduling versions and a
   reference search build plans; an independent validator, which shares no code with them, re-checks every line and
   scores each plan on rule breaks, hours planned that cannot be worked and priority work left out. You can also move
   operations on the board yourself or paste a plan.
   Generic maintenance terms only (work order, operation, notification, functional location, equipment, work centre,
   cost centre, permit). Work centre codes, priority scale, number formats and the one-operation-per-shift rule are
   simplified placeholders, not any product's or SAP's own conventions. Plant, people, orders and figures are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"], SH = ["D", "L"], SHIFT_H = 8;
  const sName = (s) => `${DAYS[s >> 1]} ${SH[s & 1]}`;
  const sIndex = (n) => { const m = /^(Mon|Tue|Wed|Thu|Fri)\s*(D|L)$/.exec(String(n).trim()); return m ? DAYS.indexOf(m[1]) * 2 + SH.indexOf(m[2]) : -1; };
  const ALL = [0, 1, 2, 3, 4];

  // ---------------------------------------------------------------- master data (invented plant "Velmarra Dairy, plant 9")
  const WC = { MECH: "Mechanical fitters", ELEC: "Electricians", INST: "Instrument technician", EXT: "Contractor crew (Corvane Industrial)" };
  const CREW = [
    { id: "T01", name: "Tomas V.", wc: "MECH", pat: "D" }, { id: "T02", name: "Ines K.", wc: "MECH", pat: "D" }, { id: "T03", name: "Dario P.", wc: "MECH", pat: "D" }, { id: "T04", name: "Mehdi A.", wc: "MECH", pat: "L" },
    { id: "T05", name: "Sana R.", wc: "ELEC", pat: "D" }, { id: "T06", name: "Joel B.", wc: "ELEC", pat: "L" },
    { id: "T07", name: "Petra N.", wc: "INST", pat: "D" },
    { id: "X01", name: "Corvane fitter A", wc: "EXT", pat: "D", days: [1, 2, 3] }, { id: "X02", name: "Corvane fitter B", wc: "EXT", pat: "D", days: [1, 2, 3] },
  ];
  const TECH = Object.fromEntries(CREW.map((t) => [t.id, t]));
  const FL = {
    "9VLM-L1-FIL-02": { text: "Filler 2, line 1", cc: "9CC-4410" }, "9VLM-L1-CIP-01": { text: "CIP skid, line 1", cc: "9CC-4410" }, "9VLM-L1-CNV-04": { text: "Case conveyor 4, line 1", cc: "9CC-4410" },
    "9VLM-L2-PAS-01": { text: "Pasteuriser, line 2", cc: "9CC-4420" }, "9VLM-L2-HOM-01": { text: "Homogeniser, line 2", cc: "9CC-4420" }, "9VLM-L2-TNK-03": { text: "Buffer tank 3, line 2", cc: "9CC-4420" },
    "9VLM-UT-CMP-03": { text: "Air compressor 3", cc: "9CC-4490" }, "9VLM-UT-BLR-01": { text: "Steam boiler 1", cc: "9CC-4490" }, "9VLM-UT-CHL-02": { text: "Chiller 2", cc: "9CC-4490" },
  };
  const FLK = Object.keys(FL);
  // Order: [number, priority (1 very high to 4 low), functional location, short text, operations, settlement cost centre if not the location's]
  // Operation: [op, work centre, hours each, people, {permit, sd: shutdown only, after: preceding op}]
  const ROUTINE = [["Lubrication route", "MECH", 3], ["Vibration route", "MECH", 3], ["Belt and coupling check", "MECH", 2], ["Filter change", "MECH", 2], ["Guarding inspection", "MECH", 2],
    ["Thermal scan of the MCC", "ELEC", 3], ["Emergency stop function test", "ELEC", 2], ["Motor insulation test", "ELEC", 3], ["Pressure gauge calibration", "INST", 2], ["Level switch test", "INST", 2], ["Flow meter verification", "INST", 3]];
  const W = (id, title, tag, note, orders, extra) => ({ id, title, tag, note, orders, leave: {}, permits: {}, sd: null, routine: 6, seed: 1, ...extra });
  const WEEKS = [
    W("W1", "Easy week", "easy", "Nothing unusual: no leave, no shutdown, the one permit approved for the whole week. Every version should plan it cleanly.", [
      ["9400101", 2, "9VLM-L1-FIL-02", "Capper torque drifting on filler 2", [["0010", "MECH", 4, 1]]],
      ["9400102", 2, "9VLM-L1-CNV-04", "Conveyor 4 motor running hot", [["0010", "ELEC", 3, 1]]],
      ["9400103", 1, "9VLM-UT-CHL-02", "Chiller 2 low suction pressure alarm", [["0010", "INST", 5, 1]]],
      ["9400104", 3, "9VLM-L1-CIP-01", "CIP return pump seal weeping", [["0010", "MECH", 5, 1, { permit: "9PTW-104" }]]],
    ], { permits: { "9PTW-104": { kind: "line break", status: "approved", from: 0, to: 9 } }, routine: 5, seed: 11 }),
    W("W2", "Scarce craft, two jobs on one shift", "clash", "Three electrical jobs at priority 1 and 2 and only one electrician per shift: two of them fit on Monday only if one goes to the late shift. The flow switch job needs a process isolation that is approved from Tuesday.", [
      ["9400201", 1, "9VLM-L2-PAS-01", "Pasteuriser hot water pump trips on overload", [["0010", "ELEC", 6, 1]]],
      ["9400202", 1, "9VLM-L1-CNV-04", "Conveyor 4 drive fault, line stopping", [["0010", "ELEC", 5, 1]]],
      ["9400203", 2, "9VLM-UT-CMP-03", "Compressor 3 control panel fan failed", [["0010", "ELEC", 4, 1]]],
      ["9400204", 2, "9VLM-L2-PAS-01", "Outlet temperature transmitter reading high", [["0010", "INST", 6, 1]]],
      ["9400205", 2, "9VLM-UT-CHL-02", "Chiller 2 flow switch intermittent", [["0010", "INST", 4, 1, { permit: "9PTW-215" }]]],
      ["9400206", 3, "9VLM-L1-FIL-02", "Replace filler 2 photo-eye bracket", [["0010", "MECH", 2, 1]]],
    ], { permits: { "9PTW-215": { kind: "process isolation", status: "approved", from: 2, to: 9 } }, routine: 7, seed: 22 }),
    W("W3", "Permits not ready", "permit", "The hot-work permit for the steam header weld is still pending, so that order cannot be planned this week. The confined-space entry for buffer tank 3 is approved for Thursday and Friday only; the electrical isolation on compressor 3 for Tuesday and Wednesday only.", [
      ["9400301", 1, "9VLM-UT-BLR-01", "Weld repair on the steam header", [["0010", "MECH", 6, 2, { permit: "9PTW-307" }]]],
      ["9400302", 1, "9VLM-L2-TNK-03", "Buffer tank 3 internal inspection", [["0010", "MECH", 8, 2, { permit: "9PTW-311" }]]],
      ["9400303", 2, "9VLM-UT-CHL-02", "Replace chiller 2 isolation valve", [["0010", "MECH", 4, 1, { permit: "9PTW-312" }]]],
      ["9400304", 2, "9VLM-UT-CMP-03", "Re-terminate compressor 3 motor cables", [["0010", "ELEC", 4, 1, { permit: "9PTW-314" }]]],
      ["9400305", 3, "9VLM-L1-FIL-02", "Filler 2 infeed star wheel worn", [["0010", "MECH", 3, 1]]],
    ], { permits: { "9PTW-307": { kind: "hot work", status: "pending", from: 0, to: 9 }, "9PTW-311": { kind: "confined space", status: "approved", from: 6, to: 9 },
      "9PTW-312": { kind: "line break", status: "approved", from: 0, to: 9 }, "9PTW-314": { kind: "electrical isolation", status: "approved", from: 2, to: 5 } }, routine: 6, seed: 33 }),
    W("W4", "Shutdown work and a split job", "shutdown", "Line 2 is down from Wednesday day shift to Thursday day shift. The homogeniser overhaul is split into strip, machine and reassemble, each in its own shift and in that order, all inside the shutdown.", [
      ["9400401", 1, "9VLM-L2-HOM-01", "Homogeniser crankcase overhaul", [["0010", "MECH", 8, 2, { sd: 1 }], ["0020", "MECH", 6, 1, { sd: 1, after: "0010" }], ["0030", "MECH", 7, 2, { sd: 1, after: "0020" }]]],
      ["9400402", 2, "9VLM-L2-PAS-01", "Change pasteuriser plate pack gaskets", [["0010", "MECH", 6, 1, { sd: 1 }]]],
      ["9400403", 2, "9VLM-L2-PAS-01", "Calibrate holding tube temperature sensor", [["0010", "INST", 3, 1, { sd: 1 }]]],
      ["9400404", 2, "9VLM-L1-CIP-01", "CIP skid dosing pump diaphragm", [["0010", "MECH", 4, 1]]],
    ], { sd: { line: "Line 2", from: 4, to: 6 }, routine: 6, seed: 44 }),
    W("W5", "Contractor order and leave", "contractor", "Ines K. is on leave Monday to Wednesday and Sana R. on Thursday and Friday; both still appear in the work centre capacity. The contractor crew is on site Tuesday to Thursday, and its grating job settles to the projects cost centre, not the boiler's.", [
      ["9400501", 2, "9VLM-UT-BLR-01", "Replace corroded walkway grating at the boiler house", [["0010", "EXT", 8, 2]], "9CC-4600"],
      ["9400502", 1, "9VLM-L1-FIL-02", "Filler 2 drive coupling replacement", [["0010", "MECH", 5, 2]]],
      ["9400503", 1, "9VLM-L1-CNV-04", "Conveyor 4 drive tripping", [["0010", "ELEC", 6, 1]]],
      ["9400504", 2, "9VLM-UT-CMP-03", "Compressor 3 soft starter replacement", [["0010", "ELEC", 5, 1]]],
      ["9400505", 2, "9VLM-UT-CHL-02", "Chiller 2 condenser fan bearing", [["0010", "MECH", 4, 1]]],
      ["9400506", 2, "9VLM-L2-PAS-01", "Pasteuriser booster pump seal", [["0010", "MECH", 5, 1]]],
      ["9400507", 2, "9VLM-L1-CIP-01", "CIP supply valve actuator", [["0010", "ELEC", 4, 1]]],
    ], { leave: { T02: [0, 1, 2], T05: [3, 4] }, routine: 6, seed: 55 }),
    W("W6", "Easy week, fuller", "easy", "A busier week with nothing unusual: 40 person-hours against far more capacity. Any planner that respects shift hours should plan it cleanly.", [
      ["9400601", 1, "9VLM-UT-CMP-03", "Compressor 3 oil carry-over", [["0010", "MECH", 4, 1]]],
      ["9400602", 2, "9VLM-L2-PAS-01", "Pasteuriser timing pump noisy", [["0010", "MECH", 3, 1]]],
      ["9400603", 2, "9VLM-L1-FIL-02", "Filler 2 level probe drifting", [["0010", "INST", 4, 1]]],
      ["9400604", 2, "9VLM-UT-BLR-01", "Boiler 1 feed pump contactor chattering", [["0010", "ELEC", 3, 1]]],
      ["9400605", 3, "9VLM-L1-CNV-04", "Conveyor 4 side guide worn", [["0010", "MECH", 3, 1]]],
    ], { routine: 9, seed: 66 }),
  ];
  // Build operations, including routine preventive work drawn with a seeded generator.
  WEEKS.forEach((w) => {
    const r = rng(w.seed); w.ord = {}; w.ops = [];
    const add = (no, prio, fl, text, ops, cc, notif) => { w.ord[no] = { no, prio, fl, text, cc: cc || FL[fl].cc, notif }; ops.forEach(([op, wc, h, n, x]) => w.ops.push({ key: `${no}/${op}`, wo: no, op, wc, h, n, prio, fl, permit: (x && x.permit) || null, sd: !!(x && x.sd), after: x && x.after ? `${no}/${x.after}` : null })); };
    w.orders.forEach(([no, prio, fl, text, ops, cc], k) => add(no, prio, fl, text, ops, cc, `95${no.slice(2, 5)}${String(10 + k).padStart(2, "0")}`));
    for (let k = 0; k < w.routine; k++) { const [t, wc, h] = ROUTINE[Math.floor(r() * ROUTINE.length)], fl = FLK[Math.floor(r() * FLK.length)]; add(`9400${w.id[1]}${70 + k}`, r() < 0.5 ? 3 : 4, fl, `${t}, ${FL[fl].text.toLowerCase()}`, [["0010", wc, h, 1]], null, null); }
    w.opByKey = Object.fromEntries(w.ops.map((o) => [o.key, o]));
  });
  const onLeave = (w, t, s) => (w.leave[t.id] || []).includes(s >> 1);
  const works = (t, s) => SH[s & 1] === t.pat && (t.days || ALL).includes(s >> 1);           // shift pattern, as the capacity table shows it
  const avail = (w, t, s) => works(t, s) && !onLeave(w, t, s);                               // what can really be worked
  const byPrio = (a, b) => a.prio - b.prio || (a.wo < b.wo ? -1 : a.wo > b.wo ? 1 : a.op < b.op ? -1 : 1);

  // ---------------------------------------------------------------- scheduling versions
  // v1: plans by day against the work centre's capacity table (everyone on the craft, any shift, leave not shown),
  // puts everything on the day shift, picks fitters in turn, ignores permits, shutdown flags and operation order,
  // and books hours to the functional location's cost centre.
  function planV1(w) {
    const used = {}, turn = {}, lines = [];
    for (const o of w.ops.slice().sort(byPrio)) {
      for (let d = 0; d < 5; d++) {
        const cap = CREW.filter((t) => t.wc === o.wc && (t.days || ALL).includes(d)).length * SHIFT_H, k = o.wc + d;
        if ((used[k] || 0) + o.h * o.n > cap) continue;
        const day = CREW.filter((t) => t.wc === o.wc && t.pat === "D" && (t.days || ALL).includes(d)); if (!day.length) continue;
        const techs = []; for (let i = 0; i < o.n; i++) { turn[o.wc] = ((turn[o.wc] || 0) + 1) % day.length; techs.push(day[turn[o.wc]].id); }
        used[k] = (used[k] || 0) + o.h * o.n; lines.push({ op: o.key, s: d * 2, techs, cc: FL[o.fl].cc }); break;
      }
    }
    return lines;
  }
  // v2: hours per person per shift, both shifts, leave-aware; keeps shutdown work inside the window and split
  // operations in order; books to the order's cost centre. Treats a permit as usable only if it is approved and
  // valid on Monday's day shift, when the plan is made.
  function planV2(w) {
    const free = {}, lines = [], at = {};
    CREW.forEach((t) => { free[t.id] = Array.from({ length: 10 }, (_, s) => (avail(w, t, s) ? SHIFT_H : 0)); });
    for (const o of w.ops.slice().sort(byPrio)) {
      const P = o.permit && w.permits[o.permit];
      if (o.permit && (!P || P.status !== "approved" || P.from > 0)) continue;
      if (o.after && at[o.after] === undefined) continue;
      for (let s = 0; s < 10; s++) {
        if (o.sd && (!w.sd || s < w.sd.from || s > w.sd.to)) continue;
        if (o.after && s <= at[o.after]) continue;
        const c = CREW.filter((t) => t.wc === o.wc && free[t.id][s] >= o.h).sort((a, b) => free[b.id][s] - free[a.id][s]);
        if (c.length < o.n) continue;
        const techs = c.slice(0, o.n).map((t) => t.id); techs.forEach((id) => (free[id][s] -= o.h));
        at[o.key] = s; lines.push({ op: o.key, s, techs, cc: w.ord[o.wo].cc }); break;
      }
    }
    return lines;
  }
  // Reference: exhaustive search over every placement of the priority 1 and 2 operations (maximising their
  // person-hours), then the rest filled first-fit under every rule. Gives the most priority work a valid plan can hold.
  function planRef(w) {
    const free = {}; CREW.forEach((t) => { free[t.id] = Array.from({ length: 10 }, (_, s) => (avail(w, t, s) ? SHIFT_H : 0)); });
    const okShift = (o, s, at) => { const P = o.permit && w.permits[o.permit]; if (o.permit && (!P || P.status !== "approved" || s < P.from || s > P.to)) return false; if (o.sd && (!w.sd || s < w.sd.from || s > w.sd.to)) return false; if (o.after && !(at[o.after] !== undefined && at[o.after] < s)) return false; return true; };
    const combos = (arr, k) => { const out = []; const go = (i, cur) => { if (cur.length === k) { out.push(cur.slice()); return; } for (let j = i; j < arr.length; j++) { cur.push(arr[j]); go(j + 1, cur); cur.pop(); } }; go(0, []); return out; };
    const hi = w.ops.filter((o) => o.prio <= 2).sort((a, b) => (a.wo < b.wo ? -1 : a.wo > b.wo ? 1 : a.op < b.op ? -1 : 1));
    const rest = hi.map((_, i) => hi.slice(i).reduce((s, o) => s + o.h * o.n, 0)).concat(0);
    let best = { val: -1, lines: [] }, nodes = 0; const cur = [], at = {};
    (function dfs(i, val) {
      nodes++; if (val + rest[i] <= best.val) return;
      if (i === hi.length) { best = { val, lines: cur.map((l) => ({ ...l, techs: l.techs.slice() })) }; return; }
      const o = hi[i];
      for (let s = 0; s < 10; s++) {
        if (!okShift(o, s, at)) continue;
        const el = CREW.filter((t) => t.wc === o.wc && free[t.id][s] >= o.h).map((t) => t.id);
        for (const c of combos(el, o.n)) { c.forEach((id) => (free[id][s] -= o.h)); at[o.key] = s; cur.push({ op: o.key, s, techs: c, cc: w.ord[o.wo].cc });
          dfs(i + 1, val + o.h * o.n); cur.pop(); delete at[o.key]; c.forEach((id) => (free[id][s] += o.h)); }
      }
      dfs(i + 1, val);
    })(0, 0);
    const lines = best.lines, at2 = {}; lines.forEach((l) => { at2[l.op] = l.s; l.techs.forEach((id) => (free[id][l.s] -= w.opByKey[l.op].h)); });
    for (const o of w.ops.filter((o) => o.prio > 2).sort(byPrio)) {
      for (let s = 0; s < 10; s++) {
        if (!okShift(o, s, at2)) continue;
        const c = CREW.filter((t) => t.wc === o.wc && free[t.id][s] >= o.h).sort((a, b) => free[b.id][s] - free[a.id][s]); if (c.length < o.n) continue;
        const techs = c.slice(0, o.n).map((t) => t.id); techs.forEach((id) => (free[id][s] -= o.h)); at2[o.key] = s; lines.push({ op: o.key, s, techs, cc: w.ord[o.wo].cc }); break;
      }
    }
    return { lines, nodes, p12: best.val };
  }

  // ---------------------------------------------------------------- independent validator (shares no code with the planners above)
  function validate(wk, plan) {
    const breaks = [], bad = new Set(), seen = {}, load = {}, shiftOf = {};
    const opIx = {}; for (const o of wk.ops) opIx[o.key] = o;
    const crewIx = {}; for (const t of CREW) crewIx[t.id] = t;
    const lineOk = plan.map(() => true);
    const flag = (li, rule, msg) => { breaks.push({ li, rule, msg }); if (li >= 0) { lineOk[li] = false; bad.add(li); } };
    plan.forEach((l, li) => { const o = opIx[l.op]; const s = typeof l.s === "number" ? l.s : -1; if (o && s >= 0 && s < 10) { if (shiftOf[l.op] === undefined) shiftOf[l.op] = s; } });
    plan.forEach((l, li) => {
      const o = opIx[l.op], s = typeof l.s === "number" ? l.s : -1;
      if (!o) return flag(li, "data", `${l.op}: no such operation in this week's backlog`);
      if (!(s >= 0 && s < 10)) return flag(li, "data", `${l.op}: shift is not Mon D to Fri L`);
      if (seen[l.op]) flag(li, "data", `${l.op}: planned twice`); seen[l.op] = true;
      const techs = Array.isArray(l.techs) ? l.techs : [];
      if (techs.length !== o.n) flag(li, "people", `${l.op}: needs ${o.n} ${o.n > 1 ? "people" : "person"}, plan has ${techs.length}`);
      if (new Set(techs).size !== techs.length) flag(li, "people", `${l.op}: the same person is listed twice`);
      const day = Math.floor(s / 2), half = s % 2 ? "L" : "D";
      for (const id of techs) {
        const t = crewIx[id]; if (!t) { flag(li, "data", `${l.op}: unknown person ${id}`); continue; }
        if (t.wc !== o.wc) flag(li, "craft", `${l.op}: ${t.name} is ${t.wc}, the operation needs ${o.wc}`);
        if (t.pat !== half || !(t.days || [0, 1, 2, 3, 4]).includes(day)) flag(li, "shift", `${l.op}: ${t.name} does not work ${sName(s)}`);
        else if ((wk.leave[id] || []).indexOf(day) >= 0) flag(li, "leave", `${l.op}: ${t.name} is on leave on ${DAYS[day]} (still shown as capacity)`);
        const k = id + "@" + s; (load[k] = load[k] || []).push(li);
      }
      if (o.permit) { const P = wk.permits[o.permit];
        if (!P || P.status !== "approved") flag(li, "permit", `${l.op}: permit ${o.permit} (${P ? P.kind : "?"}) is ${P ? P.status : "missing"}`);
        else if (s < P.from || s > P.to) flag(li, "permit", `${l.op}: permit ${o.permit} is valid ${sName(P.from)} to ${sName(P.to)}, planned ${sName(s)}`); }
      if (o.sd) { if (!wk.sd || s < wk.sd.from || s > wk.sd.to) flag(li, "shutdown", `${l.op}: only possible in the ${wk.sd ? wk.sd.line + " shutdown (" + sName(wk.sd.from) + " to " + sName(wk.sd.to) + ")" : "shutdown"}, planned ${sName(s)}`); }
      if (o.after) { const ps = shiftOf[o.after]; if (ps === undefined) flag(li, "sequence", `${l.op}: planned without ${o.after}, which must come first`); else if (ps >= s) flag(li, "sequence", `${l.op}: planned ${sName(s)}, not after ${o.after} (${sName(ps)})`); }
      if (l.cc !== wk.ord[o.wo].cc) flag(li, "cost", `${l.op}: hours booked to ${l.cc}, order settles to ${wk.ord[o.wo].cc}`);
    });
    let overH = 0;
    for (const k in load) { const [id, s] = k.split("@"), lis = load[k]; let h = 0; const over = [];
      for (const li of lis) { h += opIx[plan[li].op].h; if (h > SHIFT_H) over.push([li, h]); }
      if (h > SHIFT_H) { overH += h - SHIFT_H; over.forEach(([li, hh]) => flag(li, "clash", `${plan[li].op}: takes ${crewIx[id].name} to ${hh} h on ${sName(+s)} (with ${lis.filter((x) => x !== li).map((x) => plan[x].op).join(", ")}); a shift is ${SHIFT_H} h`)); } }
    let unwork = 0, validP12 = 0, planned = 0;
    plan.forEach((l, li) => { const o = opIx[l.op]; if (!o) return; const ph = o.h * o.n; planned += ph; if (!lineOk[li]) unwork += ph; else if (o.prio <= 2) validP12 += ph; });
    return { breaks, lineOk, unwork, validP12, planned };
  }

  // ---------------------------------------------------------------- state and scoring
  const REF = WEEKS.map(planRef);
  const PLANS = { v1: WEEKS.map(planV1), v2: WEEKS.map(planV2), ref: REF.map((r) => r.lines) };
  const LABEL = { v1: "v1 · by day, capacity table", v2: "v2 · by shift, leave-aware", ref: "Reference search", mine: "Your plan" };
  const RULES = { craft: "wrong craft", shift: "not on shift", leave: "person on leave", clash: "over a shift's hours", permit: "permit", shutdown: "outside shutdown", sequence: "split job order", cost: "cost centre", people: "people count", data: "bad line" };
  const st = { v: "v2", w: 0, mine: null, pick: null };
  const versions = () => ["v1", "v2", "ref"].concat(st.mine ? ["mine"] : []);
  const planOf = (v, i) => (v === "mine" ? (i === st.mine.w ? st.mine.lines : []) : PLANS[v][i]);
  function scoreWeek(i, plan) { const r = validate(WEEKS[i], plan); return { ...r, left: Math.max(0, REF[i].p12 - r.validP12), n: r.breaks.length }; }
  function scoreAll(v) {
    const per = WEEKS.map((_, i) => (v === "mine" && i !== st.mine.w ? null : scoreWeek(i, planOf(v, i))));
    const ok = per.filter(Boolean), byRule = {}; ok.forEach((p) => p.breaks.forEach((b) => (byRule[b.rule] = (byRule[b.rule] || 0) + 1)));
    return { per, n: ok.reduce((s, p) => s + p.n, 0), unwork: ok.reduce((s, p) => s + p.unwork, 0), left: ok.reduce((s, p) => s + p.left, 0), planned: ok.reduce((s, p) => s + p.planned, 0), byRule, clean: ok.filter((p) => !p.n).length, weeks: ok.length };
  }
  const short = (k) => k.slice(4, 7) + "/" + k.slice(-2); // 9400401/0010 shown as 401/10
  const pill = (cls, t) => `<span class="pill ${cls}">${t}</span>`;
  function handMarks(w) {
    const m = [];
    for (const [id, days] of Object.entries(w.leave)) m.push(`${TECH[id].name} on leave ${days.map((d) => DAYS[d]).join(", ")}: no work for them those days, though the capacity table still counts them.`);
    for (const [id, P] of Object.entries(w.permits)) { const ops = w.ops.filter((o) => o.permit === id).map((o) => o.key).join(", "); m.push(P.status !== "approved" ? `Permit ${id} (${P.kind}) pending: ${ops} cannot be planned this week.` : `Permit ${id} (${P.kind}) valid ${sName(P.from)} to ${sName(P.to)}: ${ops} only inside that window.`); }
    if (w.sd) m.push(`${w.sd.line} shutdown ${sName(w.sd.from)} to ${sName(w.sd.to)}: ${w.ops.filter((o) => o.sd).map((o) => o.key).join(", ")} only inside it.`);
    w.ops.filter((o) => o.after).forEach((o) => m.push(`${o.key} in a later shift than ${o.after}.`));
    Object.values(w.ord).filter((o) => o.cc !== FL[o.fl].cc).forEach((o) => m.push(`Order ${o.no} settles to ${o.cc}, not ${FL[o.fl].cc} of ${o.fl}.`));
    if (w.ops.some((o) => o.wc === "EXT")) m.push("Contractor crew on site Tuesday to Thursday, day shift.");
    m.push(`Each person at most ${SHIFT_H} h a shift, on their own shift pattern, on work for their own craft.`);
    const p12 = w.ops.filter((o) => o.prio <= 2).reduce((s, o) => s + o.h * o.n, 0);
    m.push(`A valid plan can hold ${REF[WEEKS.indexOf(w)].p12} of the ${p12} person-hours of priority 1 and 2 work${REF[WEEKS.indexOf(w)].p12 < p12 ? " (the rest is blocked by the constraints above)" : ""}.`);
    return m;
  }

  function render() {
    $("ark-tabs").innerHTML = versions().map((v) => `<button data-v="${v}" class="${st.v === v ? "on" : ""}">${esc(LABEL[v])}</button>`).join("");
    const sc = {}; versions().forEach((v) => (sc[v] = scoreAll(v)));
    const S = sc[st.v];
    $("ark-vnote").innerHTML = { v1: "Plans by day against the work centre capacity table (everyone on the craft, leave not shown), puts every job on the day shift, takes fitters in turn, ignores permits, shutdown flags and operation order, and books hours to the functional location's cost centre.", v2: "Plans hours per person per shift on both shifts, reads the leave calendar, keeps shutdown work inside the window and split jobs in order, books to the order's cost centre. Only uses a permit if it is already valid on Monday's day shift.", ref: `Tries every placement of the priority 1 and 2 operations (${REF.reduce((s, r) => s + r.nodes, 0).toLocaleString()} search nodes over six weeks), keeps the one with the most priority hours, then fills routine work first-fit under every rule.`, mine: `Your edited or pasted plan for ${WEEKS[st.mine ? st.mine.w : 0].id}, checked by the same validator. Other weeks are not scored for it.` }[st.v];
    const stat = (lab, val, sub) => `<div class="card"><div class="label">${lab}</div><div class="stat">${val}</div><div class="note">${sub}</div></div>`;
    const rules = Object.entries(S.byRule).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${RULES[k]}`).join(", ");
    $("ark-stats").innerHTML = stat("Rule breaks", S.n, `${S.clean}/${S.weeks} week${S.weeks > 1 ? "s" : ""} clean${rules ? " · " + rules : ""}`) +
      stat("Hours that cannot be worked", `${S.unwork} <small>of ${S.planned} h planned</small>`, "person-hours on lines that break a rule") +
      stat("Priority work left out", `${S.left} h`, "priority 1 and 2 person-hours a valid plan could hold but this one does not");
    if (st.v === "v1") $("ark-reg").innerHTML = "v1 is the baseline the other versions are compared against.";
    else { const B = sc.v1, msg = [];
      S.per.forEach((p, i) => { if (!p) return; const a = B.per[i], id = WEEKS[i].id + " " + esc(WEEKS[i].title);
        if (a.n && !p.n) msg.push(`${pill("good", "fixed")} ${id}: ${a.n} rule break${a.n > 1 ? "s" : ""} gone`); else if (p.n > a.n) msg.push(`${pill("bad", "more breaks")} ${id}: ${p.n} vs ${a.n}`); else if (p.n) msg.push(`${pill("warn", "still breaks")} ${id}: ${p.n} (v1: ${a.n})`);
        const okOps = (v) => { const pl = planOf(v, i), r = validate(WEEKS[i], pl); return new Set(pl.filter((l, li) => r.lineOk[li] && WEEKS[i].opByKey[l.op] && WEEKS[i].opByKey[l.op].prio <= 2).map((l) => l.op)); };
        const was = okOps("v1"), now = okOps(st.v), lost = [...was].filter((k) => !now.has(k)), gained = [...now].filter((k) => !was.has(k));
        if (lost.length) msg.push(`${pill("bad", "regression")} ${id}: ${lost.map((k) => `${k} (P${WEEKS[i].opByKey[k].prio}, ${WEEKS[i].opByKey[k].h * WEEKS[i].opByKey[k].n} h)`).join(", ")} planned validly by v1, not by this version`);
        if (gained.length) msg.push(`${pill("good", "fixed")} ${id}: ${gained.reduce((h, k) => h + WEEKS[i].opByKey[k].h * WEEKS[i].opByKey[k].n, 0)} h more priority work planned validly`); });
      $("ark-reg").innerHTML = msg.length ? "Against v1: " + msg.join(" &nbsp; ") : "Same results as v1."; }
    $("ark-table").innerHTML = `<thead><tr><th>Week</th><th>Planted</th>${versions().map((v) => `<th${v === st.v ? ' style="color:var(--ink)"' : ""}>${esc(LABEL[v].split(" · ")[0])}</th>`).join("")}</tr></thead><tbody>` +
      WEEKS.map((w, i) => `<tr data-i="${i}" style="cursor:pointer${i === st.w ? ";background:var(--accent-soft)" : ""}"><td class="mono">${w.id}</td><td class="small">${esc(w.title)}<br><span class="note">${w.ops.length} operations, ${w.ops.reduce((s, o) => s + o.h * o.n, 0)} h</span></td>${versions().map((v) => { const p = sc[v].per[i]; if (!p) return '<td class="note small">not scored</td>'; return `<td class="small">${p.n ? pill("bad", `${p.n} break${p.n > 1 ? "s" : ""}`) + " " + pill("bad", `${p.unwork} h unworkable`) : pill("good", "valid")} ${p.left ? pill("warn", `${p.left} h priority left out`) : ""}</td>`; }).join("")}</tr>`).join("") + "</tbody>";
    $("ark-week").innerHTML = WEEKS.map((w, i) => `<option value="${i}"${i === st.w ? " selected" : ""}>${w.id} · ${esc(w.title)}</option>`).join("");
    drawWeek(sc);
  }

  function drawWeek(sc) {
    const i = st.w, w = WEEKS[i], plan = planOf(st.v, i), r = st.v === "mine" && st.mine.w !== i ? validate(w, []) : validate(w, plan);
    $("ark-marks").innerHTML = `<div class="label">${w.id} · ${esc(w.title)}</div><p class="small" style="margin:4px 0 8px">${esc(w.note)}</p><div class="label">Constraints a valid plan must meet</div><ul class="small" style="margin:0;padding-left:18px">${handMarks(w).map((m) => `<li>${esc(m)}</li>`).join("")}</ul>`;
    const cells = {}; plan.forEach((l, li) => (l.techs || []).forEach((id) => (cells[id + "@" + l.s] = cells[id + "@" + l.s] || []).push(li)));
    const edit = st.v === "mine";
    const head = `<tr><th>Person</th>${Array.from({ length: 10 }, (_, s) => `<th class="small" style="text-align:center${w.sd && s >= w.sd.from && s <= w.sd.to ? ";background:#fdf1d8" : ""}">${sName(s)}</th>`).join("")}</tr>`;
    let body = "";
    for (const wc of Object.keys(WC)) {
      body += `<tr><td colspan="11" class="label" style="padding-top:10px">${esc(WC[wc])}</td></tr>`;
      for (const t of CREW.filter((x) => x.wc === wc)) {
        body += `<tr><td class="small" style="white-space:nowrap"><b>${esc(t.name)}</b> <span class="note">${t.pat === "D" ? "06-14" : "14-22"}</span></td>`;
        for (let s = 0; s < 10; s++) {
          const lis = cells[t.id + "@" + s] || [], wk = works(t, s), lv = wk && onLeave(w, t, s), h = lis.reduce((a, li) => a + (w.opByKey[plan[li].op] ? w.opByKey[plan[li].op].h : 0), 0);
          const bg = !wk ? "background:#f1f0eb" : lv ? "background:repeating-linear-gradient(45deg,#fbe7e5,#fbe7e5 4px,#fff 4px,#fff 8px)" : "";
          body += `<td class="ark-cell" data-t="${t.id}" data-s="${s}" style="${bg}">${lv ? '<div class="note" style="font-size:11px">leave</div>' : ""}${lis.map((li) => { const l = plan[li], o = w.opByKey[l.op]; return `<span class="ark-chip pill ${r.lineOk[li] ? (o && o.prio <= 2 ? "info" : "good") : "bad"}${st.pick && st.pick.li === li && st.pick.t === t.id ? " ark-on" : ""}" draggable="${edit}" data-li="${li}" data-t="${t.id}" title="${esc(o ? `${l.op} ${w.ord[o.wo].text}, ${o.h} h × ${o.n}, P${o.prio}` : l.op)}">${esc(short(l.op))}${o ? " " + o.h + "h" : ""}</span>`; }).join("")}${h > SHIFT_H ? `<div class="err" style="font-size:11px">${h} h</div>` : ""}</td>`;
        }
        body += "</tr>";
      }
    }
    // capacity row per craft: really available vs planned person-hours per shift
    const capRow = Object.keys(WC).map((wc) => `<tr><td class="small note">${wc} planned / available h</td>${Array.from({ length: 10 }, (_, s) => { const av = CREW.filter((t) => t.wc === wc && avail(w, t, s)).length * SHIFT_H; let pl = 0; plan.forEach((l) => { const o = w.opByKey[l.op]; if (o && o.wc === wc && l.s === s) pl += o.h * (l.techs || []).length; }); return `<td class="mono" style="font-size:11px;text-align:center;${pl > av ? "color:var(--bad);font-weight:700" : av && pl / av > 0.85 ? "color:var(--warn)" : "color:var(--muted)"}">${pl || av ? pl + "/" + av : ""}</td>`; }).join("")}</tr>`).join("");
    $("ark-board").innerHTML = `<table>${head}${body}<tr><td colspan="11" class="label" style="padding-top:10px">Bottlenecks</td></tr>${capRow}</table>`;
    const planned = new Set(plan.map((l) => l.op)), back = w.ops.filter((o) => !planned.has(o.key)).sort(byPrio);
    $("ark-back").innerHTML = `<div class="label">Not planned (${back.length})</div>${back.length ? back.map((o) => `<span class="ark-chip pill ${o.prio <= 2 ? "warn" : ""}${st.pick && st.pick.op === o.key ? " ark-on" : ""}" draggable="${edit}" data-op="${o.key}" title="${esc(w.ord[o.wo].text)}">${esc(short(o.key))} P${o.prio} · ${o.wc} ${o.h}h×${o.n}</span>`).join(" ") : '<span class="note small">everything is on the board</span>'}`;
    const p = scoreWeek(i, st.v === "mine" && st.mine.w !== i ? [] : plan);
    $("ark-val").innerHTML = `<div class="label">Validator · ${w.id} · ${esc(LABEL[st.v])}</div>${r.breaks.length ? r.breaks.map((b) => `<div class="small" style="margin:3px 0">${pill("bad", esc(RULES[b.rule]))} ${esc(b.msg)}</div>`).join("") : pill("good", "every rule holds")}<p class="small" style="margin:8px 0 0">${p.planned} person-hours planned, ${p.unwork} cannot be worked; priority 1 and 2 work: ${p.validP12} of ${REF[i].p12} h a valid plan can hold.</p>`;
    $("ark-editbar").innerHTML = edit ? `<span class="small note">Click an operation, then a cell, to move it (or drag it). </span><button class="btn small ghost" id="ark-unplan"${st.pick && st.pick.li !== undefined ? "" : " disabled"}>Unplan selected</button> <button class="btn small ghost" id="ark-reset">Start again from v2</button>` : `<button class="btn small ghost" id="ark-edit">Edit a copy of this plan</button>`;
  }

  // ---------------------------------------------------------------- editing (works on "Your plan" only)
  function startEdit(from) { st.mine = { w: st.w, lines: (from || planOf(st.v === "mine" ? "v2" : st.v, st.w)).map((l) => ({ ...l, techs: (l.techs || []).slice() })) }; st.v = "mine"; st.pick = null; render(); }
  function helpers(w, lines, op, s, skip) { // fill the remaining people for a multi-person operation with free people of the craft
    const o = w.opByKey[op], used = {}; lines.forEach((l) => (l.techs || []).forEach((id) => { if (l.s === s) used[id] = (used[id] || 0) + (w.opByKey[l.op] ? w.opByKey[l.op].h : 0); }));
    return CREW.filter((t) => t.wc === o.wc && !skip.includes(t.id) && avail(w, t, s) && (used[t.id] || 0) + o.h <= SHIFT_H).map((t) => t.id);
  }
  function drop(t, s) {
    if (st.v !== "mine" || !st.pick) return; const w = WEEKS[st.w], L = st.mine.lines;
    if (st.pick.op) { const o = w.opByKey[st.pick.op]; const others = helpers(w, L, o.key, s, [t]).slice(0, o.n - 1); L.push({ op: o.key, s, techs: [t].concat(others), cc: w.ord[o.wo].cc }); }
    else { const l = L[st.pick.li], o = w.opByKey[l.op], keep = l.techs.filter((id) => id !== st.pick.t && id !== t); l.s = s; const rest = keep.filter((id) => avail(w, TECH[id], s)); const tmp = L.filter((x) => x !== l); l.techs = [t].concat(rest, helpers(w, tmp, l.op, s, [t].concat(rest))).slice(0, o.n); }
    st.pick = null; render();
  }
  function init() {
    $("ark-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.v = b.dataset.v; st.pick = null; if (st.v === "mine") st.w = st.mine.w; render(); } };
    $("ark-table").onclick = (e) => { const tr = e.target.closest("tr[data-i]"); if (tr) { st.w = +tr.dataset.i; if (st.v === "mine" && st.mine.w !== st.w) st.v = "v2"; st.pick = null; render(); } };
    $("ark-week").onchange = (e) => { st.w = +e.target.value; if (st.v === "mine" && st.mine.w !== st.w) st.v = "v2"; st.pick = null; render(); };
    const pickFrom = (el) => { if (!el) return false; st.pick = el.dataset.op ? { op: el.dataset.op } : { li: +el.dataset.li, t: el.dataset.t }; return true; };
    const onBoard = (e) => {
      if (st.v !== "mine") return;
      const chip = e.target.closest(".ark-chip"), cell = e.target.closest(".ark-cell");
      if (st.pick && cell) { if (chip && chip.dataset.li !== undefined && +chip.dataset.li === st.pick.li && chip.dataset.t === st.pick.t) { st.pick = null; render(); return; } drop(cell.dataset.t, +cell.dataset.s); return; }
      if (chip) { pickFrom(chip); render(); }
    };
    $("ark-board").onclick = onBoard; $("ark-back").onclick = onBoard;
    [$("ark-board"), $("ark-back")].forEach((el) => { el.ondragstart = (e) => { if (st.v === "mine") pickFrom(e.target.closest(".ark-chip")); }; });
    $("ark-board").ondragover = (e) => { if (st.v === "mine" && e.target.closest(".ark-cell")) e.preventDefault(); };
    $("ark-board").ondrop = (e) => { const cell = e.target.closest(".ark-cell"); if (cell) { e.preventDefault(); drop(cell.dataset.t, +cell.dataset.s); } };
    $("ark-editbar").onclick = (e) => { const b = e.target.closest("button"); if (!b) return;
      if (b.id === "ark-edit") startEdit(); if (b.id === "ark-reset") { st.w = st.mine.w; startEdit(PLANS.v2[st.w]); }
      if (b.id === "ark-unplan" && st.pick && st.pick.li !== undefined) { st.mine.lines.splice(st.pick.li, 1); st.pick = null; render(); } };
    const toJson = (i, lines) => JSON.stringify({ week: WEEKS[i].id, lines: lines.map((l) => ({ op: l.op, shift: sName(l.s), techs: l.techs, cc: l.cc })) }, null, 1);
    $("ark-json").value = toJson(1, PLANS.v1[1]);
    $("ark-score").onclick = () => {
      try {
        const j = JSON.parse($("ark-json").value), i = WEEKS.findIndex((w) => w.id === j.week);
        if (i < 0) throw new Error(`"week" must be one of ${WEEKS.map((w) => w.id).join(", ")}`); if (!Array.isArray(j.lines)) throw new Error('expected a "lines" array');
        st.mine = { w: i, lines: j.lines.map((l) => ({ op: String(l.op), s: sIndex(l.shift), techs: Array.isArray(l.techs) ? l.techs.map(String) : [], cc: String(l.cc || "") })) };
        st.w = i; st.v = "mine"; st.pick = null; $("ark-err").textContent = ""; render();
      } catch (err) { $("ark-err").textContent = "Could not read that plan: " + err.message; }
    };
    render();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
