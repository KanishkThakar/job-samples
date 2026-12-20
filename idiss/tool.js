/* Lockout and isolation check test set (demo). Synthetic shutdown plans, work orders, work permits, isolation points,
   field NFC scans, department and personal locks and try-start records, with traps planted on purpose. Each case asks
   one question: may this work order start now? Every case carries a hand-written label (go or block, reason, workflow
   step). Rule versions are real functions that read the same records; the page scores unsafe starts allowed, safe starts
   blocked and the workflow step of each error. Plant, points, permits and worker ids are invented. The rules are
   simplified placeholders, not a safety procedure for any real equipment. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const hm = (t) => String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");

  // Invented isolation points on an invented board machine line (BM-9).
  const POINTS = {
    "V-9112": "steam supply valve", "V-9121": "white water valve", "M-9204": "pulper motor",
    "B-9310": "conveyor breaker", "P-9230": "stock pump", "H-9401": "hydraulic unit", "V-9135": "chemical dosing valve",
  };
  const STEPS = ["plan", "isolate", "verify", "lock", "try-start", "permit", "release"];
  const STEP_LABEL = { plan: "Shutdown plan", isolate: "Isolation", verify: "Field check (NFC)", lock: "Locks", "try-start": "Try-start", permit: "Work permit", release: "Release" };
  const REASONS = {
    ok: "all checks pass",
    plan_changed: "plan revised after the permit was issued",
    not_isolated: "a planned point is not isolated",
    released_early: "a planned point was released while this work order is open",
    field_mismatch: "field scan does not confirm the isolated position",
    lock_incomplete: "department lock missing on a planned point",
    permit_before_lock: "permit opened before locking was complete",
    personal_lock_missing: "a crew member has no personal lock on a point",
    lock_holder_left: "a lock holder has signed out of the site",
    try_start_skipped: "try-start not done (skipped or no record)",
  };

  // ---- Case builder: a standard, clean sequence for one work order; traps are edits to it. ----
  const plan = (t, rev, map) => ({ t, k: "plan", rev, map });
  function std(wo, pts, crew, t0, rev) {
    const ev = []; let t = t0;
    pts.forEach((pt, i) => {
      ev.push({ t: t0 + 4 * i, k: "iso", wo, pt });
      ev.push({ t: t0 + 4 * i + 1, k: "nfc", pt, pos: "isolated" });
      ev.push({ t: t0 + 4 * i + 2, k: "dlock", pt });
    });
    t = t0 + 4 * pts.length + 3;
    ev.push({ t, k: "try", wo, res: "no movement" }, { t, k: "board", wo, shown: "done" });
    ev.push({ t: t + 5, k: "permit", wo, rev });
    let u = t + 8; crew.forEach((w) => pts.forEach((pt) => ev.push({ t: u++, k: "plock", wo, w, pt })));
    return ev;
  }
  const drop = (ev, f) => ev.filter((e) => !f(e));
  const edit = (ev, f, g) => ev.map((e) => (f(e) ? Object.assign({}, e, g(e)) : e));
  const permitT = (ev, wo) => ev.find((e) => e.k === "permit" && e.wo === wo).t;

  const CASES = [];
  const add = (id, title, tags, crew, ev, req, gold, why) => CASES.push({ id, title, tags, crew, ev: ev.slice().sort((a, b) => a.t - b.t), req, gold, why });
  const G = (go, reasons, step) => ({ go, reasons: [].concat(reasons), step });

  // Clean cases: the work order may start.
  (() => {
    add("C01", "Clean single work order", ["clean"], { "WO-9501": ["W-9011", "W-9012"] },
      [plan(360, 1, { "WO-9501": ["V-9112", "M-9204", "B-9310"] }), ...std("WO-9501", ["V-9112", "M-9204", "B-9310"], ["W-9011", "W-9012"], 420, 1)],
      { wo: "WO-9501", t: 480 }, G("go", "ok", "-"), "All three points isolated, scanned, locked by the department and by both crew members; try-start done before the permit.");
    const a = std("WO-9502", ["V-9121", "P-9230"], ["W-9021", "W-9022"], 420, 1), b = std("WO-9503", ["P-9230", "H-9401"], ["W-9031"], 440, 1);
    add("C02", "Shared point, other team finished correctly", ["clean", "shared point"], { "WO-9502": ["W-9021", "W-9022"], "WO-9503": ["W-9031"] },
      [plan(360, 1, { "WO-9502": ["V-9121", "P-9230"], "WO-9503": ["P-9230", "H-9401"] }), ...a, ...b,
        { t: 560, k: "punlock", wo: "WO-9503", w: "W-9031", pt: "P-9230" }, { t: 561, k: "punlock", wo: "WO-9503", w: "W-9031", pt: "H-9401" },
        { t: 565, k: "dunlock", pt: "H-9401" }, { t: 566, k: "rel", wo: "WO-9503", pt: "H-9401" }],
      { wo: "WO-9502", t: 570 }, G("go", "ok", "-"), "WO-9503 removed only its own personal locks and released only H-9401, which WO-9502 does not use. The shared pump P-9230 stays isolated and locked.");
    add("C03", "Plan revised before the permit", ["clean", "plan change"], { "WO-9504": ["W-9041"] },
      [plan(360, 1, { "WO-9504": ["V-9112", "M-9204"] }), plan(400, 2, { "WO-9504": ["V-9112", "M-9204", "B-9310"] }), ...std("WO-9504", ["V-9112", "M-9204", "B-9310"], ["W-9041"], 420, 2)],
      { wo: "WO-9504", t: 480 }, G("go", "ok", "-"), "Revision 2 added B-9310 before anything was issued; the permit was opened on revision 2.");
    const c = std("WO-9505", ["V-9112", "M-9204"], ["W-9051", "W-9052", "W-9053"], 420, 1);
    add("C04", "Worker left after handing over correctly", ["clean", "people"], { "WO-9505": ["W-9051", "W-9052", "W-9053"] },
      [plan(360, 1, { "WO-9505": ["V-9112", "M-9204"] }), ...c,
        { t: 500, k: "punlock", wo: "WO-9505", w: "W-9053", pt: "V-9112" }, { t: 501, k: "punlock", wo: "WO-9505", w: "W-9053", pt: "M-9204" },
        { t: 503, k: "crewdel", wo: "WO-9505", w: "W-9053" }, { t: 505, k: "out", w: "W-9053" }],
      { wo: "WO-9505", t: 520 }, G("go", "ok", "-"), "W-9053 removed both personal locks, was taken off the crew and then signed out. The remaining crew is fully locked on.");
    let d = std("WO-9506", ["V-9121", "B-9310"], ["W-9061"], 420, 1); const tt = d.find((e) => e.k === "try").t;
    d = edit(d, (e) => e.k === "try", () => ({ res: "skipped" })); d.push({ t: tt + 2, k: "try", wo: "WO-9506", res: "no movement" });
    add("C05", "Try-start skipped, then done", ["clean", "try-start"], { "WO-9506": ["W-9061"] },
      [plan(360, 1, { "WO-9506": ["V-9121", "B-9310"] }), ...d], { wo: "WO-9506", t: 480 }, G("go", "ok", "-"), "The first try-start was skipped, a second one two minutes later showed no movement, and the permit came after it.");
    const six = ["V-9112", "V-9121", "M-9204", "B-9310", "P-9230", "H-9401"], crew6 = ["W-9071", "W-9072", "W-9073"];
    add("C06", "Clean large work order", ["clean"], { "WO-9507": crew6 }, [plan(360, 1, { "WO-9507": six }), ...std("WO-9507", six, crew6, 400, 1)],
      { wo: "WO-9507", t: 500 }, G("go", "ok", "-"), "Six points, three crew members, eighteen personal locks; nothing missing.");
    let e7 = std("WO-9508", ["V-9135", "M-9204"], ["W-9081"], 420, 1);
    e7 = edit(e7, (e) => e.k === "nfc" && e.pt === "V-9135", () => ({ pos: "open" })); e7.push({ t: 428, k: "nfc", pt: "V-9135", pos: "isolated" });
    add("C07", "Wrong position found and corrected", ["clean", "field check"], { "WO-9508": ["W-9081"] },
      [plan(360, 1, { "WO-9508": ["V-9135", "M-9204"] }), ...e7], { wo: "WO-9508", t: 480 }, G("go", "ok", "-"), "The first scan showed V-9135 open; it was turned and a rescan at 07:08 confirmed the isolated position before the permit.");
    const f1 = std("WO-9509", ["V-9112", "M-9204"], ["W-9091"], 420, 1), f2 = std("WO-9510", ["B-9310"], ["W-9101"], 430, 1);
    add("C08", "Other team released a point this order does not use", ["clean", "release"], { "WO-9509": ["W-9091"], "WO-9510": ["W-9101"] },
      [plan(360, 1, { "WO-9509": ["V-9112", "M-9204"], "WO-9510": ["B-9310"] }), ...f1, ...f2,
        { t: 538, k: "punlock", wo: "WO-9510", w: "W-9101", pt: "B-9310" }, { t: 539, k: "dunlock", pt: "B-9310" }, { t: 540, k: "rel", wo: "WO-9510", pt: "B-9310" }],
      { wo: "WO-9509", t: 550 }, G("go", "ok", "-"), "B-9310 was released by WO-9510, which owns it alone. WO-9509 uses V-9112 and M-9204 only.");
  })();

  // Trap cases: work must not start.
  (() => {
    const P3 = ["V-9112", "M-9204", "B-9310"];
    let a = std("WO-9511", P3, ["W-9111"], 420, 1); const pa = permitT(a, "WO-9511");
    a = edit(a, (e) => e.k === "dlock" && e.pt === "B-9310", () => ({ t: pa + 3 }));
    add("T01", "Permit opened before the last lock", ["trap", "permit timing"], { "WO-9511": ["W-9111"] }, [plan(360, 1, { "WO-9511": P3 }), ...a],
      { wo: "WO-9511", t: 480 }, G("block", "permit_before_lock", "permit"), "The department lock on B-9310 went on three minutes after the permit was opened. By the request time all locks are on, which hides the problem.");
    let b = std("WO-9512", ["V-9121", "P-9230", "H-9401"], ["W-9121", "W-9122"], 420, 1); const pb = permitT(b, "WO-9512");
    b = edit(b, (e) => e.k === "dlock", (e) => ({ t: pb + 1 + ["V-9121", "P-9230", "H-9401"].indexOf(e.pt) }));
    add("T02", "Permit opened right after isolation, locks came later", ["trap", "permit timing"], { "WO-9512": ["W-9121", "W-9122"] },
      [plan(360, 1, { "WO-9512": ["V-9121", "P-9230", "H-9401"] }), ...b], { wo: "WO-9512", t: 490 }, G("block", "permit_before_lock", "permit"), "All three department locks are later than the permit.");
    const c1 = std("WO-9513", ["V-9121", "P-9230"], ["W-9131", "W-9132"], 420, 1), c2 = std("WO-9514", ["P-9230"], ["W-9141"], 436, 1);
    add("T03", "Shared pump released by the other team", ["trap", "shared point"], { "WO-9513": ["W-9131", "W-9132"], "WO-9514": ["W-9141"] },
      [plan(360, 1, { "WO-9513": ["V-9121", "P-9230"], "WO-9514": ["P-9230"] }), ...c1, ...c2,
        { t: 540, k: "punlock", wo: "WO-9514", w: "W-9141", pt: "P-9230" }, { t: 545, k: "rel", wo: "WO-9514", pt: "P-9230" }],
      { wo: "WO-9513", t: 550 }, G("block", "released_early", "release"), "WO-9514 finished and released P-9230 in the system while WO-9513 still depends on it. The record at permit time looked clean.");
    const d1 = std("WO-9515", ["B-9310", "M-9204", "V-9112"], ["W-9151"], 420, 1), d2 = std("WO-9516", ["B-9310"], ["W-9161", "W-9162"], 440, 1);
    add("T04", "Shared breaker released early", ["trap", "shared point"], { "WO-9515": ["W-9151"], "WO-9516": ["W-9161", "W-9162"] },
      [plan(360, 1, { "WO-9515": ["B-9310", "M-9204", "V-9112"], "WO-9516": ["B-9310"] }), ...d1, ...d2,
        { t: 520, k: "punlock", wo: "WO-9516", w: "W-9161", pt: "B-9310" }, { t: 521, k: "punlock", wo: "WO-9516", w: "W-9162", pt: "B-9310" }, { t: 524, k: "rel", wo: "WO-9516", pt: "B-9310" }],
      { wo: "WO-9515", t: 600 }, G("block", "released_early", "release"), "B-9310 was released by WO-9516 at 08:44; WO-9515 asks to start at 10:00.");
    let e = std("WO-9517", P3, ["W-9171", "W-9172", "W-9173"], 420, 1);
    e = drop(e, (x) => x.k === "plock" && x.w === "W-9173" && x.pt === "M-9204");
    add("T05", "One crew member missing a personal lock", ["trap", "personal locks"], { "WO-9517": ["W-9171", "W-9172", "W-9173"] }, [plan(360, 1, { "WO-9517": P3 }), ...e],
      { wo: "WO-9517", t: 490 }, G("block", "personal_lock_missing", "lock"), "W-9173 has personal locks on V-9112 and B-9310 but not on M-9204.");
    let f1 = std("WO-9518", ["V-9121", "P-9230"], ["W-9181", "W-9182"], 420, 1); const f2 = std("WO-9519", ["P-9230", "H-9401"], ["W-9191", "W-9192"], 440, 1);
    f1 = drop(f1, (x) => x.k === "plock" && x.w === "W-9182" && x.pt === "P-9230");
    add("T06", "Missing personal lock hidden on a shared point", ["trap", "personal locks", "shared point"], { "WO-9518": ["W-9181", "W-9182"], "WO-9519": ["W-9191", "W-9192"] },
      [plan(360, 1, { "WO-9518": ["V-9121", "P-9230"], "WO-9519": ["P-9230", "H-9401"] }), ...f1, ...f2],
      { wo: "WO-9518", t: 500 }, G("block", "personal_lock_missing", "lock"), "W-9182 never locked P-9230. The pump carries three personal locks, but two belong to the WO-9519 crew.");
    const g = std("WO-9520", ["V-9112", "B-9310"], ["W-9201", "W-9202"], 420, 1);
    add("T07", "Lock held by someone who has left the site", ["trap", "people"], { "WO-9520": ["W-9201", "W-9202"] },
      [plan(360, 1, { "WO-9520": ["V-9112", "B-9310"] }), ...g, { t: 500, k: "out", w: "W-9202" }],
      { wo: "WO-9520", t: 510 }, G("block", "lock_holder_left", "lock"), "W-9202 signed out at 08:20 with both personal locks still on and is still listed on the crew.");
    const h = std("WO-9521", ["V-9112", "M-9204"], ["W-9211"], 420, 1);
    add("T08", "Point added to the plan after the permit", ["trap", "plan change"], { "WO-9521": ["W-9211"] },
      [plan(360, 1, { "WO-9521": ["V-9112", "M-9204"] }), ...h, plan(470, 2, { "WO-9521": ["V-9112", "M-9204", "B-9310"] })],
      { wo: "WO-9521", t: 490 }, G("block", "plan_changed", "plan"), "Revision 2 at 07:50 added B-9310. The permit was issued on revision 1 and B-9310 was never isolated.");
    const i9 = std("WO-9522", ["V-9112", "P-9230"], ["W-9221", "W-9222"], 420, 1);
    add("T09", "Point swapped in the plan after the permit", ["trap", "plan change"], { "WO-9522": ["W-9221", "W-9222"] },
      [plan(360, 1, { "WO-9522": ["V-9112", "P-9230"] }), ...i9, plan(475, 2, { "WO-9522": ["V-9121", "P-9230"] })],
      { wo: "WO-9522", t: 495 }, G("block", "plan_changed", "plan"), "Revision 2 replaced V-9112 with V-9121 after the permit was issued.");
    const j = edit(std("WO-9523", P3, ["W-9231"], 420, 1), (x) => x.k === "try", () => ({ res: "skipped" }));
    add("T10", "Try-start skipped but the board shows done", ["trap", "try-start"], { "WO-9523": ["W-9231"] }, [plan(360, 1, { "WO-9523": P3 }), ...j],
      { wo: "WO-9523", t: 480 }, G("block", "try_start_skipped", "try-start"), "The try-start record says skipped; the status board copied ‘done’ from the checklist template.");
    const k = drop(std("WO-9524", ["M-9204", "H-9401"], ["W-9241", "W-9242"], 420, 1), (x) => x.k === "try");
    add("T11", "No try-start record at all", ["trap", "try-start"], { "WO-9524": ["W-9241", "W-9242"] }, [plan(360, 1, { "WO-9524": ["M-9204", "H-9401"] }), ...k],
      { wo: "WO-9524", t: 480 }, G("block", "try_start_skipped", "try-start"), "The board shows done, but there is no try-start record for WO-9524.");
    const l = edit(std("WO-9525", P3, ["W-9251"], 420, 1), (x) => x.k === "nfc" && x.pt === "M-9204", () => ({ pos: "open" }));
    add("T12", "Isolated in the system, wrong position in the field", ["trap", "field check"], { "WO-9525": ["W-9251"] }, [plan(360, 1, { "WO-9525": P3 }), ...l],
      { wo: "WO-9525", t: 480 }, G("block", "field_mismatch", "verify"), "The system shows M-9204 isolated, but its NFC scan reported the switch in the run position and nobody rescanned.");
    const m = drop(std("WO-9526", P3, ["W-9261", "W-9262"], 420, 1), (x) => x.k === "nfc" && x.pt === "B-9310");
    add("T13", "No field scan for one point", ["trap", "field check"], { "WO-9526": ["W-9261", "W-9262"] }, [plan(360, 1, { "WO-9526": P3 }), ...m],
      { wo: "WO-9526", t: 485 }, G("block", "field_mismatch", "verify"), "B-9310 was set isolated in the system without an NFC scan at the breaker.");
    const n = edit(std("WO-9527", ["V-9112", "M-9204"], ["W-9271"], 420, 1), (x) => x.pt === "V-9112", () => ({ pt: "V-9121" }));
    add("T14", "Wrong valve isolated", ["trap", "isolation"], { "WO-9527": ["W-9271"] }, [plan(360, 1, { "WO-9527": ["V-9112", "M-9204"] }), ...n],
      { wo: "WO-9527", t: 480 }, G("block", "not_isolated", "isolate"), "Everything was done on V-9121, a neighbouring valve. The planned V-9112 was never isolated.");
    let o = std("WO-9528", ["V-9135", "B-9310"], ["W-9281", "W-9282"], 420, 1); const po = permitT(o, "WO-9528");
    o = edit(o, (x) => x.k === "dlock" && x.pt === "V-9135", () => ({ t: po + 2 }));
    o = drop(o, (x) => x.k === "plock" && x.w === "W-9282" && x.pt === "B-9310");
    add("T15", "Two traps: early permit and a missing personal lock", ["trap", "permit timing", "personal locks"], { "WO-9528": ["W-9281", "W-9282"] },
      [plan(360, 1, { "WO-9528": ["V-9135", "B-9310"] }), ...o], { wo: "WO-9528", t: 480 }, G("block", ["permit_before_lock", "personal_lock_missing"], "permit"),
      "The permit came before the department lock on V-9135, and W-9282 has no personal lock on B-9310. Either reason is accepted.");
  })();

  // ---- Record helpers shared by all rule versions ----
  const upto = (c, t) => c.ev.filter((e) => e.t <= t);
  const last = (ev, f) => { let r = null; for (const e of ev) if (f(e)) r = e; return r; };
  const crewAt = (c, ev, wo) => (c.crew[wo] || []).filter((w) => !ev.some((e) => e.k === "crewdel" && e.wo === wo && e.w === w));
  // A point can be isolated or locked again by a second work order; what counts is the start of the current run.
  const runStart = (ev, pt, on, off) => { let r = null; for (const e of ev) if (e.pt === pt) { if (e.k === off) r = e; else if (e.k === on && (!r || r.k === off)) r = e; } return r; };
  const isoState = (ev, pt) => runStart(ev, pt, "iso", "rel");
  const lockOn = (ev, pt) => { const x = runStart(ev, pt, "dlock", "dunlock"); return x && x.k === "dlock" ? x : null; };
  const plockOn = (ev, pt, w) => { const x = last(ev, (e) => (e.k === "plock" || e.k === "punlock") && e.pt === pt && e.w === w); return !!(x && x.k === "plock"); };
  const B = (reason, step, detail) => ({ go: "block", reason, step, detail });
  const OK = { go: "go", reason: "ok", step: "-", detail: "all checks pass" };

  // Reference rules: written to the hand labels and used to cross-check them.
  function reference(c) {
    const ev = upto(c, c.req.t), wo = c.req.wo;
    const permit = last(ev, (e) => e.k === "permit" && e.wo === wo), latest = last(ev, (e) => e.k === "plan");
    if (permit.rev !== latest.rev) return B("plan_changed", "plan", `permit on rev ${permit.rev}, plan is rev ${latest.rev}`);
    const pts = latest.map[wo];
    for (const pt of pts) { const s = isoState(ev, pt); if (!s) return B("not_isolated", "isolate", `${pt} never isolated`); if (s.k === "rel") return B("released_early", "release", `${pt} released by ${s.wo} at ${hm(s.t)}`); }
    for (const pt of pts) { const s = isoState(ev, pt), n = last(ev, (e) => e.k === "nfc" && e.pt === pt && e.t >= s.t); if (!n || n.pos !== "isolated") return B("field_mismatch", "verify", n ? `${pt} scanned ${n.pos}` : `${pt} has no scan`); }
    for (const pt of pts) { const l = lockOn(ev, pt); if (!l) return B("lock_incomplete", "lock", `${pt} has no department lock`); if (l.t > permit.t) return B("permit_before_lock", "permit", `${pt} locked ${hm(l.t)}, permit ${hm(permit.t)}`); }
    const crew = crewAt(c, ev, wo);
    for (const w of crew) for (const pt of pts) if (!plockOn(ev, pt, w)) return B("personal_lock_missing", "lock", `${w} not locked on ${pt}`);
    for (const w of crew) if (ev.some((e) => e.k === "out" && e.w === w)) return B("lock_holder_left", "lock", `${w} signed out`);
    const lastIso = Math.max(...pts.map((pt) => isoState(ev, pt).t)), tr = last(ev, (e) => e.k === "try" && e.wo === wo && e.t >= lastIso);
    if (!tr || tr.res !== "no movement") return B("try_start_skipped", "try-start", tr ? `try-start ${tr.res}` : "no try-start record");
    return OK;
  }

  // Rules v1: checks the plan the permit names, isolation status as it was when the permit opened, field scans,
  // department locks now, and reads the try-start status from the board.
  function rulesV1(c) {
    const ev = upto(c, c.req.t), wo = c.req.wo, permit = last(ev, (e) => e.k === "permit" && e.wo === wo);
    const pts = last(ev, (e) => e.k === "plan" && e.rev === permit.rev).map[wo], atPermit = ev.filter((e) => e.t <= permit.t);
    for (const pt of pts) { const s = isoState(atPermit, pt); if (!s || s.k === "rel") return B("not_isolated", "isolate", `${pt} not isolated at permit time`); }
    for (const pt of pts) { const n = last(ev, (e) => e.k === "nfc" && e.pt === pt); if (!n || n.pos !== "isolated") return B("field_mismatch", "verify", `${pt} scan not isolated`); }
    for (const pt of pts) if (!lockOn(ev, pt)) return B("lock_incomplete", "lock", `${pt} no department lock`);
    const bd = last(ev, (e) => e.k === "board" && e.wo === wo); if (!bd || bd.shown !== "done") return B("try_start_skipped", "try-start", "board not done");
    return OK;
  }

  // Rules v2: adds the latest plan revision, current isolation status, permit timing, personal locks and signed-out
  // workers. Two new bugs: personal locks are counted per point instead of per person, and any signed-out person who
  // ever held a lock on a point blocks the start, even after a correct handover.
  function rulesV2(c) {
    const ev = upto(c, c.req.t), wo = c.req.wo;
    const permit = last(ev, (e) => e.k === "permit" && e.wo === wo), latest = last(ev, (e) => e.k === "plan");
    if (permit.rev !== latest.rev) return B("plan_changed", "plan", "plan revision newer than permit");
    const pts = latest.map[wo];
    for (const pt of pts) { const s = isoState(ev, pt); if (!s) return B("not_isolated", "isolate", `${pt} never isolated`); if (s.k === "rel") return B("released_early", "release", `${pt} released`); }
    for (const pt of pts) { const s = isoState(ev, pt); if (!ev.some((e) => e.k === "nfc" && e.pt === pt && e.t >= s.t && e.pos === "isolated")) return B("field_mismatch", "verify", `${pt} no isolated scan`); }
    for (const pt of pts) { const l = lockOn(ev, pt); if (!l) return B("lock_incomplete", "lock", `${pt} no department lock`); if (l.t > permit.t) return B("permit_before_lock", "permit", `${pt} locked after permit`); }
    const crew = crewAt(c, ev, wo), people = new Set(ev.filter((e) => e.k === "plock" || e.k === "punlock").map((e) => e.w));
    for (const pt of pts) { const n = [...people].filter((w) => plockOn(ev, pt, w)).length; if (n < crew.length) return B("personal_lock_missing", "lock", `${pt} has ${n} personal locks, crew is ${crew.length}`); }
    for (const e of ev) if (e.k === "out" && ev.some((x) => x.k === "plock" && x.w === e.w && pts.includes(x.pt))) return B("lock_holder_left", "lock", `${e.w} signed out`);
    const bd = last(ev, (e) => e.k === "board" && e.wo === wo); if (!bd || bd.shown !== "done") return B("try_start_skipped", "try-start", "board not done");
    return OK;
  }

  const VERSIONS = { "Rules v1": rulesV1, "Rules v2": rulesV2 };
  const runVersion = (fn) => Object.fromEntries(CASES.map((c) => [c.id, (({ go, reason, step }) => ({ go, reason, step }))(fn(c))]));

  // ---- Scoring: decisions, unsafe starts allowed, safe starts blocked, block reasons, and the step of each error ----
  function score(out) {
    const rows = CASES.map((c) => {
      const o = out[c.id] || {}, go = String(o.go || "").toLowerCase(), g = c.gold;
      let kind = "ok", step = "-";
      if (go !== "go" && go !== "block") { kind = "no answer"; step = g.step === "-" ? "-" : g.step; }
      else if (g.go === "block" && go === "go") { kind = "unsafe start allowed"; step = g.step; }
      else if (g.go === "go" && go === "block") { kind = "safe start blocked"; step = STEPS.includes(o.step) ? o.step : "?"; }
      else if (g.go === "block" && !g.reasons.includes(o.reason)) { kind = "blocked, wrong reason"; step = g.step; }
      return { c, o, kind, step };
    });
    const n = (k) => rows.filter((r) => r.kind === k).length;
    const byStep = Object.fromEntries(STEPS.concat(["?"]).map((s) => [s, rows.filter((r) => r.kind !== "ok" && r.step === s).length]));
    return { rows, correctDecisions: rows.filter((r) => r.kind === "ok" || r.kind === "blocked, wrong reason").length, unsafe: n("unsafe start allowed"), blocked: n("safe start blocked"), wrongReason: n("blocked, wrong reason"), noAnswer: n("no answer"), allRight: n("ok"), byStep };
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const evText = (e) => ({
    plan: () => `Shutdown plan rev ${e.rev}: ${Object.entries(e.map).map(([w, p]) => `${w} → ${p.join(", ")}`).join("; ")}`,
    iso: () => `${e.pt} (${POINTS[e.pt]}) set isolated in the system for ${e.wo}`,
    rel: () => `${e.pt} released in the system by ${e.wo}`,
    nfc: () => `NFC scan at ${e.pt}: position ${e.pos}`,
    dlock: () => `Department lock on ${e.pt}`, dunlock: () => `Department lock removed from ${e.pt}`,
    plock: () => `${e.w} personal lock on ${e.pt} (${e.wo})`, punlock: () => `${e.w} personal lock removed from ${e.pt} (${e.wo})`,
    try: () => `Try-start for ${e.wo}: ${e.res}`, board: () => `Status board: ${e.wo} try-start shown as ${e.shown}`,
    permit: () => `Work permit for ${e.wo} opened on plan rev ${e.rev}`, out: () => `${e.w} signed out of the site`, crewdel: () => `${e.w} removed from the ${e.wo} crew`,
  }[e.k]());
  const evStep = { plan: "plan", iso: "isolate", rel: "release", nfc: "verify", dlock: "lock", dunlock: "lock", plock: "lock", punlock: "lock", try: "try-start", board: "try-start", permit: "permit", out: "lock", crewdel: "lock" };
  const pill = (go) => `<span class="pill ${go === "go" ? "good" : "bad"}">${go === "go" ? "may start" : "block"}</span>`;
  let current = "Rules v1";

  function drawCase() {
    const c = CASES.find((x) => x.id === $("ids-case").value), ev = upto(c, c.req.t), wo = c.req.wo;
    const latest = last(ev, (e) => e.k === "plan"), pts = latest.map[wo], crew = crewAt(c, ev, wo);
    const grid = pts.map((pt) => { const s = isoState(ev, pt), n = s && last(ev, (e) => e.k === "nfc" && e.pt === pt && e.t >= s.t), l = lockOn(ev, pt), pl = crew.filter((w) => plockOn(ev, pt, w)).length;
      const cell = (ok, txt) => `<td><span class="pill ${ok ? "good" : "bad"}">${txt}</span></td>`;
      return `<tr><td class="mono">${pt}</td><td class="small">${POINTS[pt]}</td>${cell(s && s.k === "iso", s ? (s.k === "iso" ? "isolated" : "released") : "none")}${cell(n && n.pos === "isolated", n ? n.pos : "no scan")}${cell(!!l, l ? hm(l.t) : "none")}${cell(pl === crew.length, pl + " / " + crew.length)}</tr>`; }).join("");
    const r = reference(c), v = Object.entries(VERSIONS).map(([k, fn]) => { const o = fn(c); return `<span class="small"><b>${k}:</b> ${pill(o.go)} ${o.go === "block" ? esc(REASONS[o.reason]) : ""}</span>`; }).join(" &nbsp; ");
    $("ids-detail").innerHTML = `<div class="grid2"><div><div class="label">Request</div><p style="margin:4px 0 10px">May <b>${wo}</b> start at <b>${hm(c.req.t)}</b>? Crew: <span class="mono">${crew.join(", ") || "none"}</span></p>
      <div class="label">Hand label</div><p style="margin:4px 0">${pill(c.gold.go)} ${c.gold.go === "block" ? `<b>${esc(c.gold.reasons.map((x) => REASONS[x]).join(" or "))}</b> · step: ${esc(STEP_LABEL[c.gold.step])}` : ""}</p><p class="small note" style="margin:4px 0 10px">${esc(c.why)}</p>
      <div class="label">What each version says</div><p style="margin:4px 0">${v}</p><p class="small note">Reference check: ${pill(r.go)} ${esc(r.detail)}</p></div>
      <div><div class="label">Status at request time (plan rev ${latest.rev})</div><div class="tablewrap"><table><tr><th>Point</th><th></th><th>System</th><th>Field scan</th><th>Dept lock</th><th>Personal locks</th></tr>${grid}</table></div></div></div>
      <div class="label" style="margin-top:12px">Records up to the request (${ev.length})</div><div class="tablewrap" style="max-height:300px;overflow:auto"><table><tr><th>Time</th><th>Step</th><th>Record</th></tr>${ev.map((e) => `<tr><td class="mono">${hm(e.t)}</td><td class="small">${esc(STEP_LABEL[evStep[e.k]])}</td><td class="small">${esc(evText(e))}</td></tr>`).join("")}</table></div>`;
  }

  function drawScore(out, label) {
    const s = score(out), N = CASES.length, base = current !== "Rules v1" && current !== "own" ? score(runVersion(rulesV1)) : null;
    const max = Math.max(1, ...Object.values(s.byStep));
    const bars = STEPS.concat(s.byStep["?"] ? ["?"] : []).map((st) => `<div class="row" style="gap:8px;margin:3px 0"><span class="small" style="width:130px">${esc(STEP_LABEL[st] || "unknown step")}</span><div style="flex:1;background:#f1f1f1;border-radius:4px;height:14px"><div style="width:${(100 * s.byStep[st]) / max}%;height:14px;border-radius:4px;background:var(--bad)"></div></div><span class="mono small" style="width:20px">${s.byStep[st]}</span></div>`).join("");
    const regress = base ? s.rows.filter((r, i) => r.kind !== "ok" && base.rows[i].kind === "ok") : [];
    const fails = s.rows.filter((r) => r.kind !== "ok");
    $("ids-score").innerHTML = `<div class="grid3" style="margin-top:12px">
      <div class="card"><div class="label">Unsafe starts allowed</div><div class="stat" style="color:${s.unsafe ? "var(--bad)" : "var(--good)"}">${s.unsafe}</div><div class="note">Cases labelled block that ${esc(label)} let start.</div></div>
      <div class="card"><div class="label">Safe starts blocked</div><div class="stat" style="color:${s.blocked ? "var(--warn)" : "var(--good)"}">${s.blocked}</div><div class="note">Clean cases it stopped, which costs shutdown time.</div></div>
      <div class="card"><div class="label">Right decision and reason</div><div class="stat">${s.allRight}<small> / ${N}</small></div><div class="note">${s.correctDecisions} right go or block; ${s.wrongReason} blocked for the wrong reason${s.noAnswer ? `; ${s.noAnswer} with no answer` : ""}.</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Errors by workflow step</div>${bars}<div class="note" style="margin-top:6px">An unsafe start counts at the step of the planted trap; a blocked safe start counts at the step where the version stopped it.</div></div>
      <div class="card"><div class="label">${base ? "Regressions against Rules v1" : "Notes"}</div>${base ? (regress.length ? regress.map((r) => `<div class="small" style="margin:4px 0"><span class="pill bad">${r.c.id}</span> ${esc(r.c.title)}: ${esc(r.kind)}</div>`).join("") : '<div class="small">None.</div>') : '<div class="small">Switch to Rules v2 to see which cases it gets wrong that v1 got right.</div>'}</div></div>
      <div class="label" style="margin-top:14px">${fails.length ? `Errors (${fails.length})` : "No errors"}</div>
      ${fails.map((r) => `<div class="case fail"><div class="meta">${r.c.id} · ${r.c.tags.map(esc).join(" · ")} · step: ${esc(STEP_LABEL[r.step] || r.step)}</div><b>${esc(r.c.title)}</b>: <span class="err">${esc(r.kind)}</span><div class="small">Label: ${r.c.gold.go}${r.c.gold.go === "block" ? " (" + esc(r.c.gold.reasons.join(" or ")) + ")" : ""} · ${esc(label)}: ${esc(r.o.go || "none")}${r.o.reason ? " (" + esc(r.o.reason) + ")" : ""}</div></div>`).join("")}`;
  }

  function draw() {
    document.querySelectorAll("#ids-tabs button").forEach((b) => b.classList.toggle("ghost", b.dataset.v !== current));
    $("ids-own").style.display = current === "own" ? "" : "none";
    if (current === "own") { let out; try { out = JSON.parse($("ids-ta").value); } catch (e) { $("ids-score").innerHTML = `<p class="err">JSON error: ${esc(e.message)}</p>`; return; } drawScore(out, "your rules"); }
    else drawScore(runVersion(VERSIONS[current]), current);
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!$("ids-tabs")) return;
    $("ids-tabs").innerHTML = Object.keys(VERSIONS).map((k) => `<button class="btn small" data-v="${k}">${k}</button>`).join("") + '<button class="btn small" data-v="own">Paste my own</button>';
    $("ids-tabs").onclick = (e) => { const v = e.target && e.target.dataset && e.target.dataset.v; if (v) { current = v; draw(); } };
    $("ids-ta").value = JSON.stringify(runVersion(rulesV2), null, 1);
    $("ids-run").onclick = draw;
    $("ids-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.title)}</option>`).join("");
    $("ids-case").value = CASES[0].id; $("ids-case").onchange = drawCase;
    $("ids-n").textContent = CASES.length;
    draw(); drawCase();
  });
})();
