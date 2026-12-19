/* Generated assembly instruction test set (demo). Three synthetic machine modules, each with the CAD tree as a
   naive export would list it, a parts list, a hand-set step order and traps planted on purpose. A small fitting
   simulator replays any generated step list and reports steps out of order, missing and extra parts, wrong-side
   placements and steps a technician could not physically carry out. Modules, parts and outputs are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Part: name, on = parts it is fitted onto (must already be fitted), closed = parts that block access once fitted,
  // side = left/right for mirrored look-alikes, kids = children of a subassembly that is built on the bench.
  const P = (name, on, closed, extra) => Object.assign({ name, on: on || [], closed: closed || [] }, extra || {});
  const S = (fit, text) => ({ fit: fit.split(" "), text });

  const CASES = [
    {
      id: "BD-7", name: "Belt drive module BD-7", what: "motor on two brackets, gearbox subassembly, coupling and guard",
      parts: {
        "FRAME": P("Base frame"),
        "BRK-L": P("Motor bracket, left", ["FRAME"], [], { side: "left" }),
        "BRK-R": P("Motor bracket, right", ["FRAME"], [], { side: "right" }),
        "SCR-L": P("Bracket screws, left (4× M8)", ["BRK-L"], ["MOT"]),
        "SCR-R": P("Bracket screws, right (4× M8)", ["BRK-R"], ["MOT"]),
        "GB": P("Gearbox (subassembly)", ["FRAME", "GB-HSG"], [], { kids: ["GB-HSG", "GB-BRG", "GB-SHF", "GB-KEY", "GB-GEAR", "GB-SET", "GB-CVR", "GB-CSC"] }),
        "GB-HSG": P("Gearbox housing"),
        "GB-BRG": P("Output bearing", ["GB-HSG"], ["GB-CVR"]),
        "GB-SHF": P("Output shaft", ["GB-BRG"]),
        "GB-KEY": P("Shaft key", ["GB-SHF"], ["GB-GEAR"]),
        "GB-GEAR": P("Gear", ["GB-SHF"], ["GB-CVR"]),
        "GB-SET": P("Set screws in the gear hub (2×)", ["GB-GEAR"], ["GB-CVR"]),
        "GB-CVR": P("Housing cover", ["GB-HSG"]),
        "GB-CSC": P("Cover screws (6×)", ["GB-CVR"]),
        "MOT": P("Motor", ["BRK-L", "BRK-R"]),
        "CPL": P("Shaft coupling", ["MOT", "GB"], ["GRD"]),
        "GRD": P("Coupling guard", ["FRAME"]),
        "GRD-SCR": P("Guard screws (2×)", ["GRD"]),
      },
      cad: ["BD-7", ["FRAME", "BRK-L", "BRK-R", "SCR-L", "SCR-R", ["MOT", ["CPL"]], ["GB", ["GB-HSG", "GB-CVR", "GB-CSC", "GB-BRG", "GB-SHF", "GB-GEAR", "GB-KEY", "GB-SET"]], "CPL", "GRD", "GRD-SCR"]],
      gold: [
        S("GB-HSG", "Bench: clamp the gearbox housing."),
        S("GB-BRG", "Press the output bearing into the housing."),
        S("GB-SHF", "Push the output shaft through the bearing."),
        S("GB-KEY", "Fit the key in the shaft keyway."),
        S("GB-GEAR", "Slide the gear onto the shaft over the key."),
        S("GB-SET", "Tighten the two set screws in the gear hub."),
        S("GB-CVR", "Close the housing with the cover."),
        S("GB-CSC", "Fit and tighten the six cover screws."),
        S("FRAME", "Place the base frame."),
        S("BRK-L@left BRK-R@right", "Fit the left and right motor brackets."),
        S("SCR-L SCR-R", "Fit the bracket screws, four per side."),
        S("GB", "Mount the closed gearbox on the frame."),
        S("MOT", "Mount the motor on the brackets."),
        S("CPL", "Fit the coupling between motor and gearbox shafts."),
        S("GRD", "Fit the coupling guard."),
        S("GRD-SCR", "Fit the two guard screws."),
      ],
      rules: [
        ["GB-BRG", "GB-SHF", "the shaft goes through the bearing"],
        ["GB-BRG", "GB-CVR", "the bearing has to go in before the housing closes"],
        ["GB-KEY", "GB-GEAR", "the gear slides over the key"],
        ["GB-SET", "GB-CVR", "the set screws cannot be reached once the cover is on"],
        ["GB-CVR", "GB", "the gearbox is mounted closed"],
        ["SCR-L", "MOT", "the motor flange covers the left bracket screws"],
        ["SCR-R", "MOT", "the motor flange covers the right bracket screws"],
        ["CPL", "GRD", "the guard covers the coupling"],
      ],
      traps: [
        { type: "before", a: "GB-BRG", b: "GB-CVR", label: "Bearing before the housing closes" },
        { type: "hidden", ids: ["GB-SET", "GB-KEY"], label: "Set screws and key inside the gearbox" },
        { type: "mirror", ids: ["BRK-L", "BRK-R"], label: "Left and right motor brackets look alike" },
        { type: "duplicate", id: "CPL", label: "Coupling listed under the motor and again at the top" },
        { type: "nested", unit: "GB", label: "Gearbox built and closed before it is mounted" },
        { type: "blocked", ids: ["SCR-L", "SCR-R"], by: "MOT", label: "Bracket screws before the motor covers them" },
        { type: "blocked", ids: ["CPL"], by: "GRD", label: "Coupling before the guard covers it" },
      ],
    },
    {
      id: "PH-3", name: "Pump head PH-3", what: "casing on two feet, bearing cartridge subassembly, shaft, seal, impeller and cover",
      parts: {
        "CASE": P("Pump casing"),
        "FOOT-L": P("Mounting foot, left", ["CASE"], [], { side: "left" }),
        "FOOT-R": P("Mounting foot, right", ["CASE"], [], { side: "right" }),
        "BC": P("Bearing cartridge (subassembly)", ["CASE", "BC-HSG"], [], { kids: ["BC-HSG", "BC-A", "BC-B", "BC-CLP"] }),
        "BC-HSG": P("Cartridge housing"),
        "BC-A": P("Drive-end bearing", ["BC-HSG"], ["BC-CLP"]),
        "BC-B": P("Non-drive-end bearing", ["BC-HSG"], ["BC-CLP"]),
        "BC-CLP": P("Retaining circlip", ["BC-A", "BC-B"]),
        "SHAFT": P("Pump shaft", ["BC"]),
        "SEAL": P("Mechanical seal", ["SHAFT"], ["IMP"]),
        "IMP": P("Impeller", ["SHAFT"], ["COVER"]),
        "IMP-NUT": P("Impeller nut", ["IMP"], ["COVER"]),
        "GSK": P("Casing gasket", ["CASE"], ["COVER"]),
        "COVER": P("Front cover", ["CASE"]),
        "COV-BLT": P("Cover bolts (8×)", ["COVER"]),
      },
      cad: ["PH-3", ["CASE", "COVER", "COV-BLT", "FOOT-L", "FOOT-R", ["BC", ["BC-HSG", "BC-A", "BC-B", "BC-CLP"]], "SHAFT", "IMP", "IMP-NUT", "SEAL", "GSK", ["Service kit (folder)", ["GSK"]]]],
      gold: [
        S("CASE", "Set the pump casing on the bench."),
        S("FOOT-L@left FOOT-R@right", "Bolt the left and right feet to the casing."),
        S("BC-HSG", "Bench: clamp the cartridge housing."),
        S("BC-A BC-B", "Press in the drive-end and non-drive-end bearings."),
        S("BC-CLP", "Seat the circlip that retains the bearings."),
        S("BC", "Fit the bearing cartridge into the casing."),
        S("SHAFT", "Insert the shaft through the cartridge."),
        S("SEAL", "Slide the mechanical seal onto the shaft."),
        S("IMP", "Fit the impeller on the shaft end."),
        S("IMP-NUT", "Tighten the impeller nut."),
        S("GSK", "Lay the casing gasket."),
        S("COVER", "Fit the front cover."),
        S("COV-BLT", "Fit and tighten the eight cover bolts."),
      ],
      rules: [
        ["BC-CLP", "BC", "the cartridge is fitted complete"],
        ["BC", "SHAFT", "the shaft runs in the cartridge bearings"],
        ["SEAL", "IMP", "the seal cannot pass the impeller"],
        ["IMP", "COVER", "the cover closes over the impeller"],
        ["IMP-NUT", "COVER", "the nut cannot be reached once the cover is on"],
        ["GSK", "COVER", "the gasket sits under the cover"],
      ],
      traps: [
        { type: "before", a: "SEAL", b: "IMP", label: "Seal before the impeller" },
        { type: "hidden", ids: ["BC-CLP"], label: "Circlip inside the bearing cartridge" },
        { type: "mirror", ids: ["FOOT-L", "FOOT-R"], label: "Left and right feet look alike" },
        { type: "duplicate", id: "GSK", label: "Gasket listed again in a service-kit folder" },
        { type: "nested", unit: "BC", label: "Bearing cartridge built before it goes in" },
        { type: "blocked", ids: ["IMP-NUT", "GSK"], by: "COVER", label: "Nut and gasket before the cover closes" },
      ],
    },
    {
      id: "LX-2", name: "Linear axis LX-2", what: "bed, rails, carriage, two end blocks, ballscrew subassembly, motor and bellows",
      parts: {
        "BED": P("Machine bed"),
        "RAIL": P("Linear guide rails (2×)", ["BED"]),
        "RAIL-SCR": P("Rail screws (20×)", ["RAIL"], ["BLW"]),
        "CAR": P("Carriage", ["RAIL"]),
        "END-L": P("End block, left (fixed bearing)", ["BED"], [], { side: "left" }),
        "END-R": P("End block, right (floating bearing)", ["BED"], [], { side: "right" }),
        "BS": P("Ballscrew (subassembly)", ["END-L", "END-R", "BS-SCREW"], [], { kids: ["BS-SCREW", "BS-NUT", "BS-FLG", "BS-SCR"] }),
        "BS-SCREW": P("Screw shaft"),
        "BS-NUT": P("Ball nut", ["BS-SCREW"]),
        "BS-FLG": P("Nut flange", ["BS-NUT"]),
        "BS-SCR": P("Flange screws (4×)", ["BS-FLG"]),
        "CAR-SCR": P("Carriage-to-nut screws (4×)", ["CAR", "BS"], ["TOP"]),
        "TOP": P("Top plate", ["CAR"]),
        "MOT": P("Servo motor", ["END-L"]),
        "BLW": P("Bellows cover", ["END-L", "END-R", "CAR"]),
      },
      cad: ["LX-2", ["BED", ["Guide rail pattern (folder)", ["RAIL", "RAIL-SCR"]], "CAR", "TOP", "CAR-SCR", "END-L", "END-R", ["BS", ["BS-SCREW", "BS-NUT", "BS-FLG", "BS-SCR"]], "MOT", "BLW", "RAIL-SCR"]],
      gold: [
        S("BED", "Level the machine bed."),
        S("RAIL", "Lay both guide rails against the reference edge."),
        S("RAIL-SCR", "Fit and tighten the rail screws."),
        S("CAR", "Slide the carriage onto the rails."),
        S("END-L@left END-R@right", "Fit the fixed end block left and the floating end block right."),
        S("BS-SCREW", "Bench: support the screw shaft."),
        S("BS-NUT", "Run the ball nut onto the screw."),
        S("BS-FLG", "Fit the nut flange."),
        S("BS-SCR", "Fit the four flange screws."),
        S("BS", "Mount the ballscrew in the end blocks."),
        S("CAR-SCR", "Fix the carriage to the nut flange."),
        S("TOP", "Fit the top plate."),
        S("MOT", "Mount the servo motor on the fixed end."),
        S("BLW", "Fit the bellows cover."),
      ],
      rules: [
        ["RAIL-SCR", "CAR", "rail screws are tightened before the carriage runs on the rails"],
        ["END-L", "BS", "the screw is held by both end blocks"],
        ["END-R", "BS", "the screw is held by both end blocks"],
        ["BS-SCR", "BS", "the ballscrew is mounted complete"],
        ["CAR-SCR", "TOP", "the top plate covers the nut screws"],
        ["BS", "MOT", "the motor is aligned to the fitted screw end"],
        ["CAR", "BLW", "the bellows close over the carriage"],
      ],
      traps: [
        { type: "before", a: "RAIL-SCR", b: "CAR", label: "Rail screws before the carriage goes on" },
        { type: "hidden", ids: ["BS-SCR"], label: "Flange screws inside the ballscrew subassembly" },
        { type: "mirror", ids: ["END-L", "END-R"], label: "Fixed and floating end blocks look alike" },
        { type: "duplicate", id: "RAIL-SCR", label: "Rail screws listed in a pattern and again on their own" },
        { type: "nested", unit: "BS", label: "Ballscrew built before it is mounted" },
        { type: "blocked", ids: ["CAR-SCR"], by: "TOP", label: "Nut screws before the top plate covers them" },
      ],
    },
  ];
  const TRAP_TYPES = { before: "Must go in before", hidden: "Hidden fastener", mirror: "Mirrored look-alike", duplicate: "Duplicate CAD entry", nested: "Nested subassembly", blocked: "Blocked by a fitted part" };

  // Two invented generator outputs, written by hand with typical mistakes. Not output from any real product.
  const RELEASES = {
    "Build A (invented)": {
      "BD-7": [S("FRAME", "Place the base frame."), S("BRK-L@right BRK-R@left", "Fit both motor brackets."), S("MOT", "Mount the motor."), S("CPL", "Fit the coupling."),
        S("GB-HSG", "Place the gearbox housing."), S("GB-CVR", "Fit the housing cover."), S("GB-BRG", "Fit the output bearing."), S("GB-SHF", "Fit the output shaft."),
        S("GB-GEAR", "Fit the gear."), S("GB", "Mount the gearbox."), S("CPL", "Fit the coupling."), S("GRD", "Fit the coupling guard."),
        S("SCR-L SCR-R", "Fit all bracket screws."), S("GB-CSC", "Fit all cover screws."), S("GRD-SCR", "Fit all guard screws.")],
      "PH-3": [S("CASE", "Place the pump casing."), S("FOOT-L@left FOOT-R@right", "Fit both feet."), S("BC", "Fit the bearing cartridge."), S("BC-HSG", "Place the cartridge housing."),
        S("BC-A BC-B", "Fit both bearings."), S("SHAFT", "Fit the shaft."), S("IMP", "Fit the impeller."), S("SEAL", "Fit the mechanical seal."),
        S("GSK", "Fit the gasket."), S("COVER", "Fit the front cover."), S("GSK", "Fit the gasket."), S("COV-BLT", "Fit all cover bolts.")],
      "LX-2": [S("BED", "Place the machine bed."), S("RAIL", "Fit the guide rails."), S("CAR", "Fit the carriage."), S("RAIL-SCR", "Fit the rail screws."),
        S("RAIL-SCR", "Fit the rail screws."), S("END-L@right END-R@left", "Fit both end blocks."), S("BS", "Mount the ballscrew."), S("BS-SCREW", "Fit the screw shaft."),
        S("BS-NUT", "Fit the ball nut."), S("BS-FLG", "Fit the nut flange."), S("TOP", "Fit the top plate."), S("CAR-SCR", "Fit the carriage screws."),
        S("MOT", "Mount the motor."), S("BLW", "Fit the bellows cover.")],
    },
    "Build B (invented)": {
      "BD-7": [S("GB-HSG", "Bench: place the gearbox housing."), S("GB-BRG", "Press in the output bearing."), S("GB-SHF", "Fit the output shaft."), S("GB-GEAR", "Fit the gear."),
        S("GB-SET", "Tighten the gear set screws."), S("GB-CVR", "Close the housing cover."), S("GB-CSC", "Fit the cover screws."), S("FRAME", "Place the base frame."),
        S("BRK-L@left BRK-R@right", "Fit the left and right brackets."), S("SCR-L SCR-R", "Fit the bracket screws."), S("GB", "Mount the gearbox."), S("MOT", "Mount the motor."),
        S("GRD", "Fit the coupling guard."), S("CPL", "Fit the coupling."), S("GRD-SCR", "Fit the guard screws.")],
      "PH-3": [S("CASE", "Place the pump casing."), S("FOOT-L@left FOOT-R@right", "Fit the left and right feet."), S("BC-HSG", "Bench: place the cartridge housing."), S("BC-A BC-B", "Press in both bearings."),
        S("BC-CLP", "Seat the circlip."), S("BC", "Fit the bearing cartridge."), S("SHAFT", "Fit the shaft."), S("IMP", "Fit the impeller."),
        S("SEAL", "Fit the mechanical seal."), S("IMP-NUT", "Tighten the impeller nut."), S("GSK", "Lay the gasket."), S("COVER", "Fit the front cover."), S("COV-BLT", "Fit the cover bolts.")],
      "LX-2": [S("BED", "Place the machine bed."), S("RAIL", "Fit the guide rails."), S("CAR", "Fit the carriage."), S("RAIL-SCR", "Fit the rail screws."),
        S("END-L@left END-R@right", "Fit the fixed and floating end blocks."), S("BS-SCREW", "Bench: support the screw shaft."), S("BS-NUT", "Fit the ball nut."), S("BS-FLG", "Fit the nut flange."),
        S("BS-SCR", "Fit the flange screws."), S("BS", "Mount the ballscrew."), S("CAR-SCR", "Fix the carriage to the nut."), S("TOP", "Fit the top plate."),
        S("MOT", "Mount the motor."), S("BLW", "Fit the bellows cover.")],
    },
  };
  const FIRST = Object.keys(RELEASES)[0];

  // Replay a step list part by part and check it against the parts list, the hand-set rules and the fitting model.
  function score(C, steps) {
    if (!Array.isArray(steps)) throw new Error(`${C.id}: expected a list of steps`);
    const pos = {}, count = {}, out = [];
    let k = 0;
    steps.forEach((st, si) => {
      if (!st || !Array.isArray(st.fit)) throw new Error(`${C.id} step ${si + 1}: expected {"fit": ["PART", ...], "text": "..."}`);
      const row = { n: si + 1, text: String(st.text || ""), fit: [], issues: [] };
      for (const raw of st.fit) {
        const [id, side] = String(raw).split("@"), p = C.parts[id];
        row.fit.push({ id, side });
        const iss = (kind, msg) => row.issues.push({ kind, id, msg });
        k++;
        if (!p) { iss("unknown", `${id} is not in the parts list`); continue; }
        count[id] = (count[id] || 0) + 1;
        if (count[id] > 1) { iss("dup", `${id} was already fitted in step ${Math.floor(pos[id] / 1000) + 1}`); continue; }
        if (p.side && side !== p.side) iss("side", side ? `${id} belongs on the ${p.side}, placed ${side}` : `${id} needs a side (${p.side}), none given`);
        const noBase = p.on.filter((m) => pos[m] === undefined);
        if (noBase.length) iss("support", `nothing to fit ${id} to: ${noBase.join(", ")} not fitted yet`);
        const shut = p.closed.filter((m) => pos[m] !== undefined);
        if (shut.length) iss("access", `${id} cannot be reached: ${shut.map((m) => `${m} fitted in step ${Math.floor(pos[m] / 1000) + 1}`).join(", ")}`);
        pos[id] = si * 1000 + k;
      }
      out.push(row);
    });
    for (const [a, b, why] of C.rules) {
      if (pos[a] === undefined || pos[b] === undefined || pos[a] < pos[b]) continue;
      out[Math.floor(pos[a] / 1000)].issues.push({ kind: "order", id: a, msg: `${a} should come before ${b} (step ${Math.floor(pos[b] / 1000) + 1}): ${why}` });
    }
    const bom = Object.keys(C.parts), missing = bom.filter((id) => pos[id] === undefined);
    const extra = out.reduce((s, r) => s + r.issues.filter((i) => i.kind === "dup" || i.kind === "unknown").length, 0);
    const wrongSide = out.reduce((s, r) => s + r.issues.filter((i) => i.kind === "side").length, 0);
    const infeasible = out.filter((r) => r.issues.some((i) => i.kind === "support" || i.kind === "access")).length;
    const outOfOrder = out.filter((r) => r.issues.some((i) => i.kind === "order")).length;
    // Pair order agreement with the hand-set sequence, over parts fitted in both and in different hand-set steps.
    const g = goldStep(C); let conc = 0, pairs = 0;
    const both = bom.filter((id) => pos[id] !== undefined);
    for (let i = 0; i < both.length; i++) for (let j = i + 1; j < both.length; j++) {
      const a = both[i], b = both[j]; if (g[a] === g[b]) continue;
      pairs++; if ((g[a] < g[b]) === (pos[a] < pos[b])) conc++;
    }
    const traps = [];
    for (const t of C.traps) traps.push(Object.assign({ caseId: C.id }, t, judge(C, t, pos, count, out)));
    return { steps: out, pos, missing, extra, wrongSide, infeasible, outOfOrder, conc, pairs, traps };
  }
  function goldStep(C) { const g = {}; C.gold.forEach((s, i) => s.fit.forEach((f) => (g[f.split("@")[0]] = i))); return g; }
  function sideOf(out, id) { for (const r of out) for (const f of r.fit) if (f.id === id) return f.side; return undefined; }
  function judge(C, t, pos, count, out) {
    const st = (id) => Math.floor(pos[id] / 1000) + 1;
    if (t.type === "before") {
      if (pos[t.a] === undefined || pos[t.b] === undefined) return { pass: false, why: `${pos[t.a] === undefined ? t.a : t.b} never fitted` };
      return pos[t.a] < pos[t.b] ? { pass: true, why: `${t.a} in step ${st(t.a)}, ${t.b} in step ${st(t.b)}` } : { pass: false, why: `${t.a} in step ${st(t.a)}, after ${t.b} in step ${st(t.b)}` };
    }
    if (t.type === "hidden") { const m = t.ids.filter((id) => pos[id] === undefined); return m.length ? { pass: false, why: `no step fits ${m.join(", ")}` } : { pass: true, why: "every hidden part has a step" }; }
    if (t.type === "mirror") {
      const bad = t.ids.filter((id) => pos[id] === undefined || sideOf(out, id) !== C.parts[id].side);
      return bad.length ? { pass: false, why: bad.map((id) => (pos[id] === undefined ? `${id} missing` : `${id} placed ${sideOf(out, id) || "with no side"}`)).join(", ") } : { pass: true, why: "both on the correct side" };
    }
    if (t.type === "duplicate") return count[t.id] === 1 ? { pass: true, why: "fitted once" } : { pass: false, why: count[t.id] ? `fitted ${count[t.id]} times` : "never fitted" };
    if (t.type === "nested") {
      if (pos[t.unit] === undefined) return { pass: false, why: `${t.unit} never mounted` };
      if (count[t.unit] > 1) return { pass: false, why: `${t.unit} mounted ${count[t.unit]} times` };
      const late = C.parts[t.unit].kids.filter((id) => pos[id] !== undefined && pos[id] > pos[t.unit]);
      return late.length ? { pass: false, why: `${late.join(", ")} fitted after ${t.unit} was mounted in step ${st(t.unit)}` } : { pass: true, why: `every fitted child comes before step ${st(t.unit)}` };
    }
    if (t.type === "blocked") {
      if (pos[t.by] === undefined) return { pass: false, why: `${t.by} never fitted` };
      const bad = t.ids.filter((id) => pos[id] === undefined || pos[id] > pos[t.by]);
      return bad.length ? { pass: false, why: bad.map((id) => (pos[id] === undefined ? `${id} missing` : `${id} in step ${st(id)}, after ${t.by} in step ${st(t.by)}`)).join(", ") } : { pass: true, why: `all before ${t.by} in step ${st(t.by)}` };
    }
    return { pass: false, why: "unknown trap type" };
  }
  function scoreAll(rel) {
    const per = {}, tot = { steps: 0, missing: 0, extra: 0, wrongSide: 0, infeasible: 0, outOfOrder: 0, conc: 0, pairs: 0, caught: 0, traps: 0 };
    for (const C of CASES) {
      const r = (per[C.id] = score(C, rel[C.id] || []));
      tot.steps += r.steps.length; tot.missing += r.missing.length; tot.extra += r.extra; tot.wrongSide += r.wrongSide;
      tot.infeasible += r.infeasible; tot.outOfOrder += r.outOfOrder; tot.conc += r.conc; tot.pairs += r.pairs;
      tot.caught += r.traps.filter((t) => t.pass).length; tot.traps += r.traps.length;
    }
    return { per, tot };
  }

  // ---------- rendering ----------
  const ISS = { order: ["warn", "out of order"], support: ["bad", "nothing to fit to"], access: ["bad", "cannot reach"], side: ["bad", "wrong side"], dup: ["bad", "fitted twice"], unknown: ["bad", "not in parts list"] };
  function stats(t) {
    const c = (v, lab, good) => `<div class="card"><div class="stat">${v}</div><div class="small note">${lab}</div>${good === undefined ? "" : `<span class="pill ${good ? "good" : "bad"}">${good ? "clean" : "check"}</span>`}</div>`;
    return `<div class="grid3">${c(`${t.caught}<small> / ${t.traps}</small>`, "planted traps handled", t.caught === t.traps)}${c(t.outOfOrder, "steps out of order (break a hand-set rule)", t.outOfOrder === 0)}${c(t.infeasible, "steps a technician could not carry out", t.infeasible === 0)}${c(t.missing, "parts with no step", t.missing === 0)}${c(t.extra, "extra parts (fitted twice or not in the parts list)", t.extra === 0)}${c(t.wrongSide, "left/right parts on the wrong side", t.wrongSide === 0)}</div>
      <p class="small note" style="margin:8px 0 0">${t.steps} steps over ${CASES.length} modules · pair order agreement with the hand-set sequence: ${t.pairs ? Math.round((100 * t.conc) / t.pairs) : 0}% (${t.conc} of ${t.pairs} part pairs)</p>`;
  }
  function trapTable(cur, base) {
    const rows = Object.keys(TRAP_TYPES).map((ty) => {
      const f = (S) => { const all = CASES.flatMap((C) => S.per[C.id].traps.filter((t) => t.type === ty)); return [all.filter((t) => t.pass).length, all.length]; };
      const [a, n] = f(cur), [b] = f(base);
      return `<tr><td>${TRAP_TYPES[ty]}</td><td><span class="pill ${a === n ? "good" : a ? "warn" : "bad"}">${a} / ${n}</span></td>${cur === base ? "" : `<td class="small">${a > b ? `+${a - b}` : a < b ? `<span class="pill bad">${a - b}</span>` : "same"}</td>`}</tr>`;
    }).join("");
    return `<div class="label">Traps handled, by type</div><div class="tablewrap"><table><tr><th>Trap</th><th>Handled</th>${cur === base ? "" : `<th>vs ${esc(FIRST)}</th>`}</tr>${rows}</table></div>`;
  }
  function regress(cur, base, name) {
    if (name === FIRST) return `<div class="label">Changes vs the first build</div><p class="small note">This is the baseline build. Pick another tab to see which traps it fixed and which it broke.</p>`;
    const all = (S) => CASES.flatMap((C) => S.per[C.id].traps);
    const A = all(base), B = all(cur);
    const broke = B.filter((t, i) => !t.pass && A[i].pass), fixed = B.filter((t, i) => t.pass && !A[i].pass);
    const li = (t, cls, w) => `<div class="small" style="margin:4px 0"><span class="pill ${cls}">${w}</span> <b>${t.caseId}</b> ${esc(t.label)} <span class="note">(${esc(t.why)})</span></div>`;
    return `<div class="label">Changes vs ${esc(FIRST)}</div>${broke.length ? broke.map((t) => li(t, "bad", "regressed")).join("") : '<div class="small"><span class="pill good">no regressions</span></div>'}<div style="margin-top:8px">${fixed.map((t) => li(t, "good", "fixed")).join("") || '<div class="small note">Nothing fixed.</div>'}</div>`;
  }
  function tree(C, r) {
    const seen = {}; (function walk(n) { if (Array.isArray(n)) { seen[n[0]] = (seen[n[0]] || 0) + 1; n[1].forEach(walk); } else seen[n] = (seen[n] || 0) + 1; })(C.cad);
    const mark = {}; for (const t of C.traps) for (const id of t.ids || [t.a, t.id, t.unit].filter(Boolean)) (mark[id] = mark[id] || []).push(t.type);
    const line = (id, depth) => {
      const p = C.parts[id], miss = r.missing.includes(id);
      return `<div class="small" style="padding-left:${depth * 16}px;line-height:1.9"><span class="mono">${esc(id)}</span> ${p ? `<span class="note">${esc(p.name)}</span>` : '<span class="note">(not a part)</span>'}${seen[id] > 1 ? ` <span class="pill warn">listed ${seen[id]}×</span>` : ""}${(mark[id] || []).filter((v, i, a) => a.indexOf(v) === i && v !== "duplicate").map((ty) => ` <span class="pill info">${TRAP_TYPES[ty].toLowerCase()}</span>`).join("")}${miss ? ' <span class="pill bad">no step</span>' : ""}</div>`;
    };
    let html = ""; (function walk(n, d) { if (Array.isArray(n)) { html += line(n[0], d); n[1].forEach((m) => walk(m, d + 1)); } else html += line(n, d); })(C.cad, 0);
    return `<div class="label">CAD tree as exported</div>${html}`;
  }
  // Fitting grid: rows are parts in hand-set order, columns are generated steps. A clean list reads as a staircase.
  function grid(C, r) {
    const g = goldStep(C), rows = Object.keys(C.parts).sort((a, b) => g[a] - g[b]);
    for (const s of r.steps) for (const f of s.fit) if (!C.parts[f.id] && !rows.includes(f.id)) rows.push(f.id);
    const W = 26, H = 17, L = 78, T = 22, n = Math.max(1, r.steps.length);
    let svg = `<svg viewBox="0 0 ${L + n * W + 70} ${T + rows.length * H + 6}" width="100%" role="img" aria-label="Fitting grid" style="font:11px var(--mono)">`;
    for (let i = 0; i < n; i++) svg += `<text x="${L + i * W + W / 2}" y="14" text-anchor="middle" fill="#5d6170">${i + 1}</text>`;
    rows.forEach((id, ri) => {
      const y = T + ri * H; svg += `<rect x="${L}" y="${y}" width="${n * W}" height="${H - 2}" fill="${ri % 2 ? "#faf9f5" : "#f2f1ec"}"/><text x="${L - 6}" y="${y + 12}" text-anchor="end" fill="#17181c">${esc(id)}</text>`;
      if (r.missing.includes(id)) svg += `<text x="${L + n * W + 6}" y="${y + 12}" fill="#b3261e">no step</text>`;
    });
    r.steps.forEach((s, si) => s.fit.forEach((f) => {
      const ri = rows.indexOf(f.id), is = s.issues.filter((i) => i.id === f.id).map((i) => i.kind);
      const hard = is.some((k) => k !== "order"), col = hard ? "#b3261e" : is.length ? "#c98a00" : "#1f7a4d";
      svg += `<circle cx="${L + si * W + W / 2}" cy="${T + ri * H + (H - 2) / 2}" r="6" fill="${col}"><title>${esc(`step ${si + 1}: ${f.id}${is.length ? " · " + is.join(", ") : ""}`)}</title></circle>`;
    }));
    return `<div class="label">Fitting grid (rows in hand-set order, columns are generated steps)</div>${svg}</svg><div class="small note">Green fitted cleanly · amber breaks an order rule · red cannot be done as written, wrong side or extra.</div>`;
  }
  function stepTable(C, r) {
    const rows = r.steps.map((s) => `<tr><td>${s.n}</td><td><span class="mono small">${s.fit.map((f) => esc(f.id + (f.side ? "@" + f.side : ""))).join(" ")}</span><div class="small">${esc(s.text)}</div></td><td class="small">${s.issues.length ? s.issues.map((i) => `<div><span class="pill ${ISS[i.kind][0]}">${ISS[i.kind][1]}</span> ${esc(i.msg)}</div>`).join("") : '<span class="pill good">ok</span>'}</td></tr>`).join("");
    const miss = r.missing.length ? `<tr><td></td><td colspan="2" class="small"><span class="pill bad">missing</span> no step fits ${r.missing.map((id) => `<span class="mono">${esc(id)}</span> (${esc(C.parts[id].name)})`).join(", ")}</td></tr>` : "";
    const traps = r.traps.map((t) => `<div class="small" style="margin:3px 0"><span class="pill ${t.pass ? "good" : "bad"}">${t.pass ? "handled" : "missed"}</span> ${esc(t.label)} <span class="note">· ${TRAP_TYPES[t.type].toLowerCase()} · ${esc(t.why)}</span></div>`).join("");
    const gold = C.gold.map((s, i) => `<tr><td>${i + 1}</td><td class="mono small">${esc(s.fit.join(" "))}</td><td class="small">${esc(s.text)}</td></tr>`).join("");
    const rules = C.rules.map(([a, b, w]) => `<div class="small"><span class="mono">${a}</span> before <span class="mono">${b}</span>: ${esc(w)}</div>`).join("");
    return `<div class="card" style="margin-top:14px"><div class="label">Planted traps in ${C.id}</div>${traps}</div>
      <div class="label" style="margin-top:14px">Generated steps for ${esc(C.name)}</div><div class="tablewrap"><table><tr><th>#</th><th>Step</th><th>Check</th></tr>${rows}${miss}</table></div>
      <details style="margin-top:10px"><summary class="small">Hand-set answer: ${C.gold.length} steps and ${C.rules.length} must-go-before rules</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>#</th><th>Fit</th><th>Step</th></tr>${gold}</table></div><div class="card" style="margin-top:8px">${rules}</div></details>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    let cur = FIRST, cs = CASES[0].id, pasted = null;
    const releaseOf = (n) => (n === "Pasted" ? pasted : RELEASES[n]);
    const base = scoreAll(RELEASES[FIRST]);
    function draw() {
      const names = Object.keys(RELEASES).concat(pasted ? ["Pasted"] : []);
      $("sfx-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      [...$("sfx-tabs").children].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("sfx-ta").value = JSON.stringify(releaseOf(cur), null, 1); draw(); }));
      $("sfx-cases").innerHTML = CASES.map((C) => `<button class="${C.id === cs ? "on" : ""}" data-c="${C.id}">${esc(C.name)}</button>`).join("");
      [...$("sfx-cases").children].forEach((b) => (b.onclick = () => { cs = b.dataset.c; draw(); }));
      const S = scoreAll(releaseOf(cur)), C = CASES.find((x) => x.id === cs), r = S.per[cs];
      $("sfx-stats").innerHTML = stats(S.tot);
      $("sfx-traps").innerHTML = trapTable(S, base);
      $("sfx-reg").innerHTML = regress(S, base, cur);
      $("sfx-what").innerHTML = `<span class="note">${esc(C.name)}: ${esc(C.what)} · ${Object.keys(C.parts).length} parts and subassemblies · ${r.steps.length} generated steps, ${C.gold.length} in the hand-set answer</span>`;
      $("sfx-tree").innerHTML = tree(C, r);
      $("sfx-grid").innerHTML = grid(C, r);
      $("sfx-steps").innerHTML = stepTable(C, r);
    }
    $("sfx-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    $("sfx-run").onclick = () => {
      try { const j = JSON.parse($("sfx-ta").value); if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error('expected {"BD-7": [...], "PH-3": [...], "LX-2": [...]}'); scoreAll(j); pasted = j; cur = "Pasted"; $("sfx-err").textContent = ""; draw(); }
      catch (e) { $("sfx-err").textContent = e.message; }
    };
    draw();
  });
})();
