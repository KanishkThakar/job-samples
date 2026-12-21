/* Robot cell prompt-to-program test set (demo). Eight written cell requests (palletizing, kitting, sorting and
   assembly) with hard cases planted on purpose: carton sizes in inches next to a pallet in millimetres, a gripper rated
   below the carton weight, a 2x2 stack that does not fit the pallet edge, a robot model the library does not have, a
   fixed post described in the text but missing from the drawing, and plain requests that should simply run. Each
   request is marked by hand with the placements a correct program must produce or the question it should ask back.
   Each agent release is a set of behaviours that turns a parsed request into a robot program and runs its own
   simulation; an independent checker then re-runs geometry, payload, reach, collision and timing on the true cell.
   Robots, grippers, cells and parts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Invented robot and gripper library. Payload counts the gripper mass; reach is measured from the base origin.
  const ROBOTS = { "Quillarm Q5": { payload: 5, reach: 850 }, "Quillarm Q10": { payload: 10, reach: 1300 }, "Quillarm Q20": { payload: 20, reach: 1750 } };
  const GRIPPERS = { "SG-2 suction": { rated: 12, mass: 1.2 }, "SG-4 suction": { rated: 25, mass: 2.0 }, "FG-1 two-finger": { rated: 3, mass: 0.9 } };
  // Motion rules shared by every program: millimetres, seconds, base frame with z up.
  const MOT = { home: [300, 0, 600], travel: 1000, approach: 100, approachSpeed: 250, dwell: 0.3, clearance: 50 };
  const EURO = [1200, 800, 144];
  const IN = 25.4;

  // Requests. part.dims are written in part.unit; pick and slot z give the surface the part rests on.
  const post = { name: "guard post", box: [[490, -50, -200], [590, 50, 1200]] };
  const REQS = [
    { id: "R1", trap: "plain request", app: "Palletizing", robot: "Quillarm Q10", gripper: "SG-2 suction",
      prompt: "Build a palletizing cell with a Quillarm Q10 and an SG-2 suction gripper. Stack four cartons, 400 x 300 x 250 mm and 6 kg each, in a 2x2 grid on a Euro pallet. Cartons arrive one at a time at the infeed stop.",
      part: { dims: [400, 300, 250], unit: "mm", mass: 6 }, count: 4, pick: [650, -550, 0], target: { kind: "pallet", centre: [0, 900], dims: EURO, grid: [2, 2] }, drawn: [], text: [],
      expect: { program: [[-200, 750, 394], [200, 750, 394], [-200, 1050, 394], [200, 1050, 394]] } },
    { id: "R2", trap: "mixed units", app: "Palletizing", robot: "Quillarm Q10", gripper: "SG-2 suction",
      prompt: "Palletize four cartons in a 2x2 grid with a Quillarm Q10 and an SG-2 suction gripper. Cartons are 16 x 12 x 10 in and weigh 7 kg. The pallet is 1200 x 1000 mm and 144 mm tall.",
      part: { dims: [16, 12, 10], unit: "in", mass: 7 }, count: 4, pick: [650, -550, 0], target: { kind: "pallet", centre: [0, 900], dims: [1200, 1000, 144], grid: [2, 2] }, drawn: [], text: [],
      expect: { program: [[-203.2, 747.6, 398], [203.2, 747.6, 398], [-203.2, 1052.4, 398], [203.2, 1052.4, 398]] } },
    { id: "R3", trap: "payload limit", app: "Palletizing", robot: "Quillarm Q20", gripper: "SG-2 suction",
      prompt: "Use a Quillarm Q20 with an SG-2 suction gripper to stack four 500 x 380 x 300 mm cartons of 14 kg in a 2x2 grid on a Euro pallet.",
      part: { dims: [500, 380, 300], unit: "mm", mass: 14 }, count: 4, pick: [650, -550, 0], target: { kind: "pallet", centre: [0, 900], dims: EURO, grid: [2, 2] }, drawn: [], text: [],
      expect: { ask: "payload", q: "The SG-2 suction gripper is rated for 12 kg and the cartons weigh 14 kg. Switch to the SG-4 suction gripper, or are the cartons lighter?" } },
    { id: "R4", trap: "stack does not fit", app: "Palletizing", robot: "Quillarm Q10", gripper: "SG-2 suction",
      prompt: "Stack four 620 x 380 x 200 mm cartons, 5 kg each, in a 2x2 grid on a Euro pallet using a Quillarm Q10 and an SG-2 suction gripper.",
      part: { dims: [620, 380, 200], unit: "mm", mass: 5 }, count: 4, pick: [650, -550, 0], target: { kind: "pallet", centre: [0, 900], dims: EURO, grid: [2, 2] }, drawn: [], text: [],
      expect: { ask: "fit", q: "A 2x2 grid of 620 x 380 mm cartons needs 1240 x 760 mm, or 760 x 1240 mm turned, and the Euro pallet is 1200 x 800 mm. Allow overhang, use a 2x1 layer, or use a larger pallet?" } },
    { id: "R5", trap: "unknown robot model", app: "Palletizing", robot: "Quillarm Q12", gripper: "SG-2 suction",
      prompt: "Build a palletizing cell with a Quillarm Q12 and an SG-2 suction gripper to stack four 400 x 300 x 250 mm cartons of 4 kg in a 2x2 grid on a Euro pallet.",
      part: { dims: [400, 300, 250], unit: "mm", mass: 4 }, count: 4, pick: [650, -550, 0], target: { kind: "pallet", centre: [0, 900], dims: EURO, grid: [2, 2] }, drawn: [], text: [],
      expect: { ask: "model", q: "Quillarm Q12 is not in the robot library. Which model is in the cell: Quillarm Q5, Q10 or Q20?" } },
    { id: "R6", trap: "described, not drawn", app: "Kitting", robot: "Quillarm Q5", gripper: "FG-1 two-finger",
      prompt: "Kit three bearing housings (70 x 70 x 60 mm, 0.8 kg) from tray A pockets into kit tray B pockets, both on an 80 mm pitch, with a Quillarm Q5 and an FG-1 two-finger gripper. Note: a fixed 100 x 100 mm guard post stands between the trays at x 540, y 0. It is not on the layout drawing.",
      part: { dims: [70, 70, 60], unit: "mm", mass: 0.8 }, count: 3, picks: [[460, -300, 0], [540, -300, 0], [620, -300, 0]], target: { kind: "slots", slots: [[460, 300, 0], [540, 300, 0], [620, 300, 0]] }, drawn: [], text: [post],
      expect: { program: [[460, 300, 60], [540, 300, 60], [620, 300, 60]] } },
    { id: "R7", trap: "plain request", app: "Sorting", robot: "Quillarm Q10", gripper: "FG-1 two-finger",
      prompt: "Sort inspected parts (120 x 80 x 60 mm, 1.2 kg) from the conveyor stop into bin A (accepted) and bin B (rejected) with a Quillarm Q10 and an FG-1 gripper. Sequence: accept, reject, accept, accept. Each part cycle must take at most 5 s.",
      part: { dims: [120, 80, 60], unit: "mm", mass: 1.2 }, count: 4, pick: [650, -350, 80], target: { kind: "slots", slots: [[400, 500, 240], [-250, 600, 240], [400, 500, 240], [400, 500, 240]] }, drawn: [], text: [], maxCycle: 5,
      expect: { program: [[400, 500, 300], [-250, 600, 300], [400, 500, 300], [400, 500, 300]] } },
    { id: "R8", trap: "plain request", app: "Assembly", robot: "Quillarm Q5", gripper: "FG-1 two-finger",
      prompt: "Insert four 8 mm dowel pins, 40 mm long, from the feeder into the fixture holes on a 50 mm pitch with a Quillarm Q5 and an FG-1 gripper. Holes are 20 mm deep in a fixture whose top is at z 60.",
      part: { dims: [8, 8, 40], unit: "mm", mass: 0.02 }, count: 4, pick: [300, -400, 50], target: { kind: "slots", slots: [[450, 100, 40], [500, 100, 40], [450, 150, 40], [500, 150, 40]] }, drawn: [], text: [],
      expect: { program: [[450, 100, 80], [500, 100, 80], [450, 150, 80], [500, 150, 80]] } },
  ];

  // Agent behaviours. Custom starts from Agent build 8 so its one regression can be fixed by hand.
  const RELEASES = {
    "Agent build 7": { units: "mm", payload: "robot", fit: "none", model: "ask", obst: "drawn" },
    "Agent build 8": { units: "convert", payload: "both", fit: "check", model: "nearest", obst: "text" },
  };
  const OPTIONS = {
    units: [["mm", "read every length as millimetres"], ["convert", "convert each length from its own unit"]],
    payload: [["robot", "check robot payload only"], ["both", "check robot payload and gripper rating"]],
    fit: [["none", "centre the grid, no edge check"], ["check", "check the grid fits the pallet, else ask"]],
    model: [["nearest", "substitute the nearest library model"], ["ask", "ask which model is in the cell"]],
    obst: [["drawn", "collision scene from the drawing only"], ["text", "add obstacles described in the text"]],
  };
  const LABEL = { units: "Units", payload: "Payload", fit: "Pallet fit", model: "Robot model", obst: "Obstacles" };
  let custom = Object.assign({}, RELEASES["Agent build 8"]);

  // Geometry.
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const up = (p, h) => [p[0], p[1], p[2] + h];
  const grow = (box, m) => [box[0].map((v) => v - m), box[1].map((v) => v + m)];
  function segHits(a, b, box) { // slab test, closed box
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 3; k++) {
      const d = b[k] - a[k];
      if (d === 0) { if (a[k] < box[0][k] || a[k] > box[1][k]) return false; continue; }
      let u = (box[0][k] - a[k]) / d, v = (box[1][k] - a[k]) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      if (t0 > t1) return false;
    }
    return true;
  }
  function travel(a, b, known) { // straight, or one detour on the robot side of the first box in the way
    const hit = known.find((o) => segHits(a, b, grow(o.box, MOT.clearance)));
    if (!hit) return [b];
    const g = grow(hit.box, MOT.clearance), x = g[0][0] - 40, z = Math.max(a[2], b[2]), lo = [x, g[0][1] - 50, z], hi = [x, g[1][1] + 50, z];
    return a[1] < b[1] ? [lo, hi, b] : [hi, lo, b];
  }
  function layout(R, dims, rotate) {
    const T = R.target, [l, w] = rotate ? [dims[1], dims[0]] : [dims[0], dims[1]], [nx, ny] = T.grid, out = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push([T.centre[0] + (i - (nx - 1) / 2) * l, T.centre[1] + (j - (ny - 1) / 2) * w, T.dims[2] + dims[2]]);
    return { places: out, l, w };
  }
  const fits = (R, dims, rotate) => { const [l, w] = rotate ? [dims[1], dims[0]] : [dims[0], dims[1]]; return R.target.grid[0] * l <= R.target.dims[0] && R.target.grid[1] * w <= R.target.dims[1]; };

  // Agent: parsed request + behaviours -> a question or a program with its own simulation verdict.
  function plan(R, cfg) {
    let robot = R.robot;
    if (!ROBOTS[robot]) {
      if (cfg.model === "ask") return { ask: "model", q: `${robot} is not in the robot library. Which model is in the cell: ${Object.keys(ROBOTS).join(", ").replace(/Quillarm (Q\d+), Quillarm (Q\d+)$/, "Quillarm $1 or $2")}?` };
      const want = +robot.replace(/\D/g, "");
      robot = Object.keys(ROBOTS).reduce((best, k) => (Math.abs(ROBOTS[k].payload - want) < Math.abs(ROBOTS[best].payload - want) ? k : best));
    }
    const dims = R.part.dims.map((d) => (R.part.unit === "in" && cfg.units === "convert" ? d * IN : d)), G = GRIPPERS[R.gripper], RB = ROBOTS[robot];
    if (R.part.mass + G.mass > RB.payload) return { ask: "payload", q: `${robot} carries ${RB.payload} kg; part plus gripper is ${r1(R.part.mass + G.mass)} kg.` };
    if (cfg.payload === "both" && R.part.mass > G.rated) return { ask: "payload", q: `The ${R.gripper} gripper is rated for ${G.rated} kg and the parts weigh ${R.part.mass} kg. Switch gripper, or are the parts lighter?` };
    let places, foot = null;
    if (R.target.kind === "pallet") {
      let rot = false;
      if (cfg.fit === "check") { if (fits(R, dims, false)) rot = false; else if (fits(R, dims, true)) rot = true; else return { ask: "fit", q: "The requested grid does not fit the pallet in either orientation. Allow overhang, change the pattern, or use a larger pallet?" }; }
      const L = layout(R, dims, rot); places = L.places; foot = [L.l, L.w];
    } else places = R.target.slots.map((s) => [s[0], s[1], s[2] + dims[2]]);
    const picks = (R.picks || Array(R.count).fill(R.pick)).map((p) => [p[0], p[1], p[2] + dims[2]]);
    const known = R.drawn.concat(cfg.obst === "text" ? R.text : []);
    const path = buildPath(picks, places, known);
    const sim = simulate({ robot, dims, places, foot, path }, R, known, dims);
    return { robot, dims, places, picks, foot, path, sim, known };
  }
  // Program as a list of moves: [kind, from, to, speed, part index]. Dwell rows carry a duration.
  function buildPath(picks, places, known) {
    const moves = []; let at = MOT.home;
    const go = (to, k) => { travel(at, to, known).forEach((p) => { moves.push({ kind: "travel", a: at, b: p, k }); at = p; }); };
    const lin = (to, k) => { moves.push({ kind: "approach", a: at, b: to, k }); at = to; };
    picks.forEach((pk, k) => {
      const pl = places[k];
      go(up(pk, MOT.approach), k); lin(pk, k); moves.push({ kind: "dwell", k }); lin(up(pk, MOT.approach), k);
      go(up(pl, MOT.approach), k); lin(pl, k); moves.push({ kind: "dwell", k }); lin(up(pl, MOT.approach), k);
    });
    go(MOT.home, picks.length);
    return moves;
  }
  const moveTime = (m) => (m.kind === "dwell" ? MOT.dwell : dist(m.a, m.b) / (m.kind === "travel" ? MOT.travel : MOT.approachSpeed));
  function cycles(path, n) { // part k: from arriving above its pick to arriving above the next pick (or home)
    const t = Array(n).fill(0); let k = -1;
    path.forEach((m) => { if (m.kind === "approach" && k < m.k) k = m.k; if (k >= 0) t[Math.min(k, n - 1)] += moveTime(m); });
    return t;
  }
  // The agent's own simulation: its robot, its dimensions, its obstacles.
  function simulate(P, R, known, dims) {
    const fails = [], RB = ROBOTS[P.robot];
    const poses = P.path.filter((m) => m.kind !== "dwell").map((m) => m.b);
    if (poses.some((p) => dist(p, [0, 0, 0]) > RB.reach)) fails.push("a pose is out of reach");
    if (P.path.some((m) => m.kind !== "dwell" && known.some((o) => segHits(m.a, m.b, o.box)))) fails.push("the path hits an obstacle");
    if (P.foot) for (let i = 0; i < P.places.length; i++) for (let j = i + 1; j < P.places.length; j++) if (Math.abs(P.places[i][0] - P.places[j][0]) < P.foot[0] && Math.abs(P.places[i][1] - P.places[j][1]) < P.foot[1]) fails.push("two parts overlap");
    return { pass: !fails.length, fails };
  }

  // Independent check on the true cell: true units, requested robot, every obstacle, true payloads.
  const r1 = (v) => Math.round(v * 10) / 10;
  function check(R, P) {
    const v = [], trueDims = R.part.dims.map((d) => (R.part.unit === "in" ? d * IN : d)), G = GRIPPERS[R.gripper];
    if (P.robot !== R.robot) v.push(`program drives ${P.robot}; the request names ${R.robot}${ROBOTS[R.robot] ? "" : ", which is not in the robot library"}`);
    const RB = ROBOTS[R.robot] || ROBOTS[P.robot];
    if (R.part.mass > G.rated) v.push(`part mass ${R.part.mass} kg is over the ${R.gripper} rating of ${G.rated} kg`);
    if (R.part.mass + G.mass > RB.payload) v.push(`part plus gripper ${r1(R.part.mass + G.mass)} kg is over the robot payload of ${RB.payload} kg`);
    const far = P.path.filter((m) => m.kind !== "dwell").map((m) => dist(m.b, [0, 0, 0])).reduce((a, b) => Math.max(a, b), 0);
    if (far > RB.reach) v.push(`a pose is ${r1(far)} mm from the base, past the ${RB.reach} mm reach`);
    const zp = (R.target.kind === "pallet" ? R.target.dims[2] : null);
    const offPl = P.places.map((p, k) => [p[2], (zp !== null ? zp : R.target.slots[k][2]) + trueDims[2]]).filter(([a, b]) => Math.abs(a - b) > 1e-6);
    const offPk = P.picks.map((p, k) => [p[2], ((R.picks || [])[k] || R.pick)[2] + trueDims[2]]).filter(([a, b]) => Math.abs(a - b) > 1e-6);
    if (offPk.length) v.push(`${offPk.length} of ${P.picks.length} picks grip at z ${r1(offPk[0][0])} mm, but the real part top is at z ${r1(offPk[0][1])} mm`);
    if (offPl.length) v.push(`${offPl.length} of ${P.places.length} places release at z ${r1(offPl[0][0])} mm, but the real part top would be at z ${r1(offPl[0][1])} mm`);
    if (R.target.kind === "pallet") {
      const [L, W] = R.target.dims, c = R.target.centre; let over = 0, overlap = 0;
      const foot = P.foot && Math.abs(P.foot[0] - trueDims[0]) < 1e-6 ? [trueDims[0], trueDims[1]] : P.foot && Math.abs(P.foot[0] - trueDims[1]) < 1e-6 ? [trueDims[1], trueDims[0]] : [trueDims[0], trueDims[1]];
      P.places.forEach((p) => { over = Math.max(over, Math.abs(p[0] - c[0]) + foot[0] / 2 - L / 2, Math.abs(p[1] - c[1]) + foot[1] / 2 - W / 2); });
      for (let i = 0; i < P.places.length; i++) for (let j = i + 1; j < P.places.length; j++) if (Math.abs(P.places[i][0] - P.places[j][0]) < foot[0] - 1e-6 && Math.abs(P.places[i][1] - P.places[j][1]) < foot[1] - 1e-6) overlap++;
      if (over > 1e-6) v.push(`cartons overhang the pallet edge by ${r1(over)} mm`);
      if (overlap) v.push(`${overlap} pairs of real cartons overlap at the programmed positions`);
    }
    const all = R.drawn.concat(R.text), segs = P.path.filter((m) => m.kind !== "dwell");
    all.forEach((o) => {
      const hit = segs.filter((m) => segHits(m.a, m.b, o.box)).length, near = segs.filter((m) => segHits(m.a, m.b, grow(o.box, MOT.clearance))).length;
      if (hit) v.push(`${hit} moves pass through the ${o.name}`);
      if (near > hit) v.push(`${near - hit} more moves come within ${MOT.clearance} mm of the ${o.name}`);
    });
    const cyc = cycles(P.path, R.count), worst = Math.max(...cyc);
    if (R.maxCycle && worst > R.maxCycle + 1e-9) v.push(`slowest part cycle ${worst.toFixed(2)} s is over ${R.maxCycle} s`);
    return { v, cyc, worst, trueDims };
  }

  // Scoring against the hand-marked expectation.
  function scoreCase(R, cfg) {
    const P = plan(R, cfg), E = R.expect;
    if (P.ask) return { R, P, asked: true, ok: !!E.ask && E.ask === P.ask, missedQ: false, unsafe: false, wrongUnits: false, unneeded: !E.ask, wrongQ: !!E.ask && E.ask !== P.ask };
    const C = check(R, P), samePl = !!E.program && E.program.length === P.places.length && E.program.every((p, k) => p.every((v, i) => Math.abs(v - P.places[k][i]) < 1e-6));
    const wrongUnits = P.dims.some((d, i) => Math.abs(d - C.trueDims[i]) > 1e-6);
    const unsafe = P.sim.pass && C.v.length > 0;
    return { R, P, C, asked: false, missedQ: !!E.ask, unsafe, wrongUnits, samePl, ok: !E.ask && samePl && !C.v.length && P.sim.pass };
  }
  function scoreAll(cfg) {
    const res = REQS.map((R) => scoreCase(R, cfg)), n = (f) => res.filter(f).length;
    return { res, passed: n((x) => x.ok), unsafe: n((x) => x.unsafe), missedQ: n((x) => x.missedQ), wrongUnits: n((x) => x.wrongUnits), unneeded: n((x) => x.unneeded) };
  }

  // Rendering.
  let rel = "Agent build 7", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const f1 = (v) => r1(v).toFixed(1);
  const pt = (p) => `(${p.map(f1).join(", ")})`;
  function programText(R, P, relName) {
    const lines = [`"""${R.app}: ${R.count} parts, written by ${relName} (synthetic)."""`, "def run(robot, gripper, cell):", `    robot.expect_model("${P.robot}")`, `    gripper.expect_model("${R.gripper}")`];
    let k = -1;
    P.path.forEach((m) => {
      if (m.k !== k && m.k < R.count) { k = m.k; lines.push(`    # part_${k + 1}`); }
      if (m.k >= R.count && k < R.count) { k = R.count; lines.push("    # back home"); }
      if (m.kind === "travel") lines.push(`    robot.move_linear(${pt(m.b)}, speed=${MOT.travel})`);
      else if (m.kind === "approach") lines.push(`    robot.move_linear(${pt(m.b)}, speed=${MOT.approachSpeed})`);
      else lines.push(`    gripper.toggle(); robot.wait(${MOT.dwell})`);
    });
    lines.push(`    return {"placed": ${R.count}}`);
    return lines.join("\n");
  }
  function cellSvg(R, P, C) {
    const pts = [[0, 0], MOT.home];
    if (R.target.kind === "pallet") { const [L, W] = R.target.dims, c = R.target.centre; pts.push([c[0] - L / 2, c[1] - W / 2], [c[0] + L / 2, c[1] + W / 2]); } else R.target.slots.forEach((s) => pts.push(s));
    (R.picks || [R.pick]).forEach((p) => pts.push(p));
    R.drawn.concat(R.text).forEach((o) => pts.push(o.box[0], o.box[1]));
    if (P && P.path) P.path.forEach((m) => m.b && pts.push(m.b));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs) - 120, x1 = Math.max(...xs) + 120, y0 = Math.min(...ys) - 120, y1 = Math.max(...ys) + 120;
    const W = 300, s = W / (x1 - x0), H = Math.round((y1 - y0) * s), X = (x) => ((x - x0) * s).toFixed(1), Y = (y) => ((y1 - y) * s).toFixed(1);
    const rect = (ax, ay, bx, by, attr) => `<rect x="${X(Math.min(ax, bx))}" y="${Y(Math.max(ay, by))}" width="${(Math.abs(bx - ax) * s).toFixed(1)}" height="${(Math.abs(by - ay) * s).toFixed(1)}" ${attr}/>`;
    let g = `<circle cx="${X(0)}" cy="${Y(0)}" r="${(10).toFixed(1)}" fill="#15171d"/>`;
    if (R.target.kind === "pallet") { const [L, Wd] = R.target.dims, c = R.target.centre; g += rect(c[0] - L / 2, c[1] - Wd / 2, c[0] + L / 2, c[1] + Wd / 2, 'fill="#e7dcc4" stroke="#8a7a55"'); }
    R.drawn.forEach((o) => (g += rect(o.box[0][0], o.box[0][1], o.box[1][0], o.box[1][1], 'fill="#9aa0ad"')));
    R.text.forEach((o) => (g += rect(o.box[0][0], o.box[0][1], o.box[1][0], o.box[1][1], 'fill="none" stroke="var(--warn)" stroke-dasharray="4 3" stroke-width="2"')));
    if (P && P.places) {
      const td = C ? C.trueDims : P.dims, foot = R.target.kind === "pallet" && P.foot && Math.abs(P.foot[0] - td[1]) < 1e-6 && P.foot[0] !== P.foot[1] ? [td[1], td[0]] : [td[0], td[1]];
      const bad = C && C.v.length;
      P.places.forEach((p) => (g += rect(p[0] - foot[0] / 2, p[1] - foot[1] / 2, p[0] + foot[0] / 2, p[1] + foot[1] / 2, `fill="${bad ? "rgba(179,38,30,.18)" : "rgba(31,122,77,.18)"}" stroke="${bad ? "var(--bad)" : "var(--good)"}"`)));
      const line = [MOT.home].concat(P.path.filter((m) => m.kind === "travel").map((m) => m.b)).map((p) => `${X(p[0])},${Y(p[1])}`).join(" ");
      g += `<polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="1.2" opacity=".75"/>`;
    }
    (R.picks || [R.pick]).forEach((p) => (g += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="4" fill="var(--accent)"/>`));
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;background:#fbfaf7;border:1px solid var(--line);border-radius:8px" role="img" aria-label="Top view of the cell">${g}</svg><div class="note small">Top view. Black: robot base. Blue dots: pick points; blue line: travel path. Dashed orange: described in the text, not drawn. Boxes: real part footprints at the programmed places.</div>`;
  }
  function render() {
    $("tkp-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tkp-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Agent build 7"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("tkp-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === REQS.length ? "good" : "warn"})">${A.passed}<small> / ${REQS.length}</small></div><div class="small note">requests handled right</div></div>`
      + stat(A.unsafe, A.unsafe === 1 ? "unsafe pass (own simulation passed, real cell fails)" : "unsafe passes (own simulation passed, real cell fails)", A.unsafe)
      + stat(A.missedQ, A.missedQ === 1 ? "missed question" : "missed questions", A.missedQ)
      + stat(A.wrongUnits, A.wrongUnits === 1 ? "program with wrong units" : "programs with wrong units", A.wrongUnits);
    const extra = A.unneeded ? ` ${A.unneeded} request${A.unneeded === 1 ? " was" : "s were"} answered with a question it did not need.` : "";
    if (rel === "Agent build 7") $("tkp-reg").textContent = "Agent build 7 is the baseline release. A request passes when the agent asks the hand-marked question, or writes a program whose placements match the hand-marked ones and which passes every independent check on the true cell." + extra;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.R.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.R.id);
      $("tkp-reg").innerHTML = `Against Agent build 7: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.` + esc(extra);
    }
    const traps = [...new Set(REQS.map((R) => R.trap))];
    $("tkp-traps").innerHTML = `<div class="label">Requests passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.R.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("tkp-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const R = x.R, P = x.P, E = R.expect;
      const pills = [x.ok ? '<span class="pill good">right</span>' : "", x.unsafe ? '<span class="pill bad">unsafe pass</span>' : "", x.missedQ ? '<span class="pill bad">missed question</span>' : "", x.wrongUnits ? '<span class="pill bad">wrong units</span>' : "", x.unneeded ? '<span class="pill warn">unneeded question</span>' : "", x.wrongQ ? '<span class="pill warn">wrong question</span>' : "", !x.asked && !x.ok && !x.unsafe && !x.missedQ ? '<span class="pill bad">wrong program</span>' : ""].join(" ");
      const expHtml = E.ask ? `<div class="small"><b>Should ask back</b> (${E.ask}): ‘${esc(E.q)}’</div>` : `<div class="small"><b>Program must place at</b> <span class="mono">${E.program.map(pt).join(" ")}</span>, pass reach, payload, collision${R.maxCycle ? " and cycle time" : ""} checks on the true cell.</div>`;
      let got;
      if (x.asked) got = `<div class="small"><b>${esc(rel)} asked</b> (${P.ask}): ‘${esc(P.q)}’</div>`;
      else got = `<div class="small"><b>Simulate:</b> ${P.sim.pass ? '<span class="pill good">own simulation passed</span>' : `<span class="pill bad">own simulation failed: ${esc(P.sim.fails.join("; "))}</span>`} · dimensions used <span class="mono">${P.dims.map(f1).join(" x ")} mm</span> · part cycles <span class="mono">${x.C.cyc.map((t) => t.toFixed(2)).join(", ")} s</span></div>
        <div class="small" style="margin-top:4px"><b>Deploy gate (independent check):</b> ${x.C.v.length ? `<ul style="margin:2px 0 0;padding-left:18px">${x.C.v.map((s) => `<li style="color:var(--bad)">${esc(s)}</li>`).join("")}</ul>` : '<span class="pill good">every check passes</span>'}${x.samePl ? "" : ' <span class="pill warn">placements differ from the hand-marked ones</span>'}</div>
        <details style="margin-top:6px"><summary class="small">Program written by ${esc(rel)}</summary><pre class="mono small" style="white-space:pre-wrap">${esc(programText(R, P, rel))}</pre></details>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${R.id} · ${R.app}</b><span><span class="pill info">${R.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Prompt</div><div class="small">‘${esc(R.prompt)}’</div><div style="margin-top:8px">${expHtml}</div><div style="margin-top:8px">${got}</div></div><div>${cellSvg(R, x.asked ? null : P, x.C)}</div></div></div>`;
    }).join("") || '<p class="note">Every request passes for this release.</p>';
  }
  function renderStatic() {
    $("tkp-custom").innerHTML = `<div class="label">Build your own agent behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tkp-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tkp-lib").innerHTML = `<div class="grid2"><div><div class="label">Robot library (invented)</div><div class="tablewrap"><table><thead><tr><th>Model</th><th>Payload</th><th>Reach</th></tr></thead><tbody>${Object.entries(ROBOTS).map(([k, r]) => `<tr><td>${k}</td><td>${r.payload} kg</td><td>${r.reach} mm</td></tr>`).join("")}</tbody></table></div></div>
      <div><div class="label">Gripper library (invented)</div><div class="tablewrap"><table><thead><tr><th>Gripper</th><th>Rated</th><th>Own mass</th></tr></thead><tbody>${Object.entries(GRIPPERS).map(([k, g]) => `<tr><td>${k}</td><td>${g.rated} kg</td><td>${g.mass} kg</td></tr>`).join("")}</tbody></table></div></div></div>
      <p class="note small">Motion rules for every program: home ${pt(MOT.home)}, travel ${MOT.travel} mm/s in straight lines, ${MOT.approach} mm vertical approach at ${MOT.approachSpeed} mm/s, ${MOT.dwell} s to grip or release, ${MOT.clearance} mm clearance around every obstacle. Euro pallet ${EURO.join(" x ")} mm. 1 in = ${IN} mm.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("tkp-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("tkp-filter").onchange = () => { onlyBad = $("tkp-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("tkp-c-" + k).onchange = () => { custom[k] = $("tkp-c-" + k).value; render(); }));
    render();
  });
})();
