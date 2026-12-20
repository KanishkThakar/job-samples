/* Root cause test set (demo). Thirteen synthetic process events from two invented gas processing plants: Plant
   Alder, which the assistant versions were tuned on, and Plant Brisk, with different tag names, two trains and a
   different layout. Each event holds two hours of one-minute tag history (pressures, levels, temperatures, flows,
   controller modes, equipment states, a shutdown sequence step, flare flow) and an alarm log with priorities.
   Traps are planted on purpose: a fault whose effects alarm downstream first, a frozen transmitter, an alarm flood
   led by a chattering alarm, a controller left in manual, a planned shutdown step, a slug in normal operation, an
   unrelated slow drift, and the same traps again at the plant nobody tuned on. Every event carries a hand mark
   (the true root cause and the tags that prove it). Assistant versions are run minute by minute on the data up to
   that minute and scored on causes found, wrong causes, minutes from fault onset to the right answer and results
   per plant. The process model, tag styles, alarm limits, priorities, the chattering rule and the flare CO2 factor
   are simplified placeholders, not taken from NORSOK, IEC 61511 or any emission-reporting rule.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (R) => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R());
  const $ = (id) => document.getElementById(id);
  const N = 121, BASE_END = 30, K_SIG = 4, PERSIST = 3, FLAT_WIN = 10, CHAT_N = 3, PRE_WIN = 5, PLAN_WIN = 30, CO2_PER_SM3 = 2.5; // placeholders

  // ---------- Plant models (asset register: tag kind, partner transmitter, causal upstream tags). All invented. ----------
  const T = (tag, kind, unit, base, sd, desc, up, extra) => Object.assign({ tag, kind, unit, base, sd, desc, up: up || [] }, extra || {});
  const PLANTS = {
    A: { name: "Plant Alder", note: "tuned on", seq: "20-SDSEQ.STEP", flare: "43-FT-4301", tags: [
      T("20-FT-2000", "F", "kSm³/h", 210, 1.5, "inlet gas flow"),
      T("20-PT-2001", "P", "barg", 62, 0.12, "inlet separator pressure", ["20-FT-2000", "21-SIC-2101", "21-XS-2101", "20-SDSEQ.STEP"], { lim: [{ t: "H", v: 65.5, p: "High" }] }),
      T("20-LT-2002", "L", "%", 50, 1.0, "inlet separator level", ["24-XS-2401"], { lim: [{ t: "H", v: 75, p: "Low" }] }),
      T("21-PT-2101A", "P", "barg", 60.5, 0.12, "compressor suction pressure (to speed control)", ["20-PT-2001"], { partner: "21-PT-2101B" }),
      T("21-PT-2101B", "P", "barg", 60.5, 0.12, "compressor suction pressure, second transmitter", ["20-PT-2001"]),
      T("21-SIC-2101", "S", "rpm", 9800, 15, "compressor speed", ["21-PT-2101A", "21-XS-2101", "20-SDSEQ.STEP"]),
      T("21-TT-2105", "T", "°C", 118, 0.4, "stage 2 discharge temperature", ["22-TT-2203"], { lim: [{ t: "H", v: 134, p: "High" }] }),
      T("21-PT-2111", "P", "bar", 2.4, 0.015, "compressor lube oil pressure", [], { lim: [{ t: "L", v: 1.8, p: "High" }] }),
      T("21-XS-2101", "STATE", "", "RUN", 0, "compressor K-2101 state", ["21-PT-2111", "21-TT-2105", "45-XS-4510", "20-SDSEQ.STEP"]),
      T("22-FT-2201", "F", "m³/h", 410, 3, "interstage cooler cooling medium flow", [], { lim: [{ t: "L", v: 250, p: "Low" }] }),
      T("22-TT-2203", "T", "°C", 35, 0.25, "interstage cooler gas outlet temperature", ["22-FT-2201"], { lim: [{ t: "H", v: 45, p: "Low" }] }),
      T("24-FT-2402", "F", "m³/h", 38, 0.4, "stabiliser feed flow", ["20-LT-2002"]),
      T("24-LIC-2405.MODE", "MODE", "", "AUTO", 0, "stabiliser level controller mode"),
      T("24-LV-2405", "O", "%", 42, 0.3, "stabiliser level valve output", ["24-LIC-2405.MODE", "24-LT-2405"]),
      T("24-LT-2405", "L", "%", 45, 0.8, "stabiliser level", ["24-FT-2402", "24-LV-2405"], { lim: [{ t: "H", v: 70, p: "High" }] }),
      T("24-XS-2401", "STATE", "", "OPEN", 0, "stabiliser feed shut-off valve", ["24-LT-2405"]),
      T("24-TT-2410", "T", "°C", 142, 0.3, "stabiliser bottom temperature"),
      T("44-LT-4403", "L", "%", 70, 0.5, "slop tank level"),
      T("45-PT-4501", "P", "bar", 18, 0.08, "fuel gas pressure to turbine", [], { lim: [{ t: "L", v: 15.5, p: "Low" }] }),
      T("45-XS-4510", "STATE", "", "RUN", 0, "gas turbine driver state", ["45-PT-4501"]),
      T("43-FT-4301", "F", "Sm³/h", 160, 8, "HP flare flow", ["20-PT-2001"], { lim: [{ t: "H", v: 2500, p: "Low" }] }),
      T("20-SDSEQ.STEP", "SEQ", "", 0, 0, "shutdown sequence step"),
    ] },
    B: { name: "Plant Brisk", note: "not tuned on", seq: "BR.ESD.SEQ_STEP", flare: "BR.FLR.HP.FLOW", tags: [
      T("BR.INLET.FLOW", "F", "kSm³/h", 180, 1.2, "inlet gas flow"),
      T("BR.T1.SEP.PRESS", "P", "barg", 48, 0.1, "train 1 separator pressure", ["BR.INLET.FLOW", "BR.T1.K.STATE", "BR.ESD.SEQ_STEP"], { lim: [{ t: "H", v: 51.5, p: "High" }] }),
      T("BR.T2.SEP.PRESS", "P", "barg", 48, 0.1, "train 2 separator pressure", ["BR.INLET.FLOW", "BR.T2.SEP.PC.OUT", "BR.T2.K.STATE"], { lim: [{ t: "H", v: 51.5, p: "High" }] }),
      T("BR.T2.SEP.PC.MODE", "MODE", "", "AUTO", 0, "train 2 pressure controller mode"),
      T("BR.T2.SEP.PC.OUT", "O", "%", 55, 0.3, "train 2 pressure control valve output", ["BR.T2.SEP.PC.MODE", "BR.T2.SEP.PRESS"]),
      T("BR.T1.SEP.LEVEL", "L", "%", 40, 0.8, "train 1 separator level (to level control)", ["BR.INLET.FLOW"], { partner: "BR.T1.SEP.LEVEL_DP", lim: [{ t: "H", v: 70, p: "Low" }] }),
      T("BR.T1.SEP.LEVEL_DP", "L", "%", 40, 0.8, "train 1 separator level, differential pressure", ["BR.INLET.FLOW"]),
      T("BR.T1.SEP.LCV.OUT", "O", "%", 35, 0.3, "train 1 level control valve output", ["BR.T1.SEP.LEVEL"]),
      T("BR.T1.SCRUB.LEVEL", "L", "%", 20, 0.6, "train 1 compressor scrubber level", ["BR.T1.SEP.LEVEL_DP", "BR.T1.SEP.LCV.OUT"], { lim: [{ t: "H", v: 50, p: "High" }] }),
      T("BR.T1.K.STATE", "STATE", "", "RUN", 0, "train 1 compressor state", ["BR.T1.SCRUB.LEVEL", "BR.ESD.SEQ_STEP"]),
      T("BR.T2.K.VIB", "V", "mm/s", 3.2, 0.1, "train 2 compressor vibration", [], { lim: [{ t: "H", v: 7, p: "High" }] }),
      T("BR.T2.K.STATE", "STATE", "", "RUN", 0, "train 2 compressor state", ["BR.T2.K.VIB"]),
      T("BR.T1.AC.FAN.SPEED", "S", "%", 90, 0.5, "train 1 aftercooler fan speed"),
      T("BR.T1.AC.OUT.TEMP", "T", "°C", 32, 0.25, "train 1 aftercooler gas outlet temperature", ["BR.T1.AC.FAN.SPEED"], { lim: [{ t: "H", v: 45, p: "Low" }] }),
      T("BR.T1.DEHY.TEMP", "T", "°C", 31, 0.25, "train 1 dehydration inlet temperature", ["BR.T1.AC.OUT.TEMP"], { lim: [{ t: "H", v: 40, p: "High" }] }),
      T("BR.FLR.HP.FLOW", "F", "Sm³/h", 140, 7, "HP flare flow", ["BR.T1.SEP.PRESS", "BR.T2.SEP.PRESS"], { lim: [{ t: "H", v: 2500, p: "Low" }] }),
      T("BR.ESD.SEQ_STEP", "SEQ", "", 0, 0, "shutdown sequence step"),
    ] },
  };
  Object.values(PLANTS).forEach((p) => { p.by = {}; p.tags.forEach((t) => (p.by[t.tag] = t)); });
  // Alarm-only consequence tags raised in a trip flood (children of the tripped machine)
  const FLOOD = { A: ["21-XA-2190 seal gas differential low", "21-XA-2191 anti-surge valve open", "21-XA-2192 recycle flow high", "21-XA-2193 bearing temperature deviation", "45-XA-4511 turbine exhaust temperature low", "45-XA-4512 turbine flame out", "20-XA-2010 export flow low", "20-XA-2011 export pressure low", "43-XA-4302 flare knock-out drum level", "21-XA-2194 lube oil cooler outlet high", "21-XA-2195 suction scrubber pump started", "62-XA-6201 cooling medium return temperature low"],
    B: ["BR.T2.K.SURGE ALM", "BR.T2.K.SEALGAS ALM", "BR.T2.K.BRG.TEMP ALM", "BR.EXPORT.FLOW LO", "BR.EXPORT.PRESS LO", "BR.T2.RECYCLE ALM", "BR.FLR.KOD.LEVEL HI", "BR.T1.K.SURGE ALM", "BR.T1.K.SEALGAS ALM"] };

  // ---------- Events (effects are additive ramps/pulses on top of base plus noise; freeze holds a value; state sets a value) ----------
  const ramp = (t0, dur, amp) => ["ramp", t0, dur, amp], pulse = (t0, up, hold, down, amp) => ["pulse", t0, up, hold, down, amp], st = (t0, v) => ["state", t0, v];
  const EV = [
    { id: "A1", plant: "A", clock: "02:10", title: "Compressor K-2101 trips on lube oil pressure", trap: "direct fault, unrelated slow drift", onset: 60, truth: { kind: "fault", tag: "21-PT-2111", what: "lube oil pressure loss on K-2101" }, proof: ["21-PT-2111", "21-XS-2101"],
      fx: { "21-PT-2111": [ramp(60, 4, -1.0)], "21-XS-2101": [st(63, "TRIP")], "21-SIC-2101": [ramp(63, 2, -9800)], "20-PT-2001": [ramp(63, 9, 5)], "43-FT-4301": [ramp(64, 4, 3800)], "24-TT-2410": [ramp(38, 52, 6)] }, flood: 63.2,
      why: "The lube oil pressure falls from minute 60 and alarms first; the trip, the separator pressure and the flare follow. The stabiliser bottom temperature has been drifting since minute 38 for an unrelated reason (a reboiler set point change) and sits on another branch of the process." },
    { id: "A2", plant: "A", clock: "14:40", title: "High discharge temperature trip, flaring", trap: "fault shows downstream first", onset: 55, truth: { kind: "fault", tag: "22-FT-2201", what: "loss of cooling medium flow to the interstage cooler" }, proof: ["22-FT-2201", "22-TT-2203", "21-TT-2105"],
      fx: { "22-FT-2201": [ramp(55, 3, -115)], "22-TT-2203": [ramp(57, 12, 11)], "21-TT-2105": [ramp(58, 13, 24)], "21-XS-2101": [st(70, "TRIP")], "21-SIC-2101": [ramp(70, 2, -9800)], "20-PT-2001": [ramp(70, 9, 5)], "43-FT-4301": [ramp(71, 4, 3600)] }, flood: 70.2,
      why: "Cooling medium flow drops by about 28 % at minute 55 without reaching its own low alarm. The gas leaving the interstage cooler warms, and the first alarm is the stage 2 discharge temperature, two steps downstream of the fault." },
    { id: "A3", plant: "A", clock: "09:05", title: "Separator pressure high, flaring through PCV", trap: "frozen transmitter", onset: 50, truth: { kind: "fault", tag: "21-PT-2101A", what: "frozen suction pressure transmitter, speed control blind" }, proof: ["21-PT-2101A", "21-PT-2101B", "21-SIC-2101"],
      fx: { "21-PT-2101A": [["freeze", 50]], "20-FT-2000": [ramp(56, 3, 26)], "20-PT-2001": [ramp(57, 14, 5.2)], "21-PT-2101B": [ramp(57, 14, 5)], "43-FT-4301": [ramp(66, 4, 2900)] },
      why: "21-PT-2101A stops updating at minute 50 and reads a perfectly flat 60.5 barg. When more gas arrives at minute 56, the speed controller sees no rise and does not speed up; the second transmitter 21-PT-2101B shows the real rise. The extra inlet gas is a normal well change, not the cause." },
    { id: "A4", plant: "A", clock: "21:30", title: "Turbine and compressor trip, alarm flood", trap: "alarm flood, chattering first alarm", onset: 60, truth: { kind: "fault", tag: "45-PT-4501", what: "fuel gas pressure loss to the turbine driver" }, proof: ["45-PT-4501", "45-XS-4510"],
      fx: { "45-PT-4501": [ramp(60, 3, -6)], "45-XS-4510": [st(62, "TRIP")], "21-XS-2101": [st(62, "TRIP")], "21-SIC-2101": [ramp(62, 2, -9800)], "20-PT-2001": [ramp(62, 9, 5)], "43-FT-4301": [ramp(63, 4, 3900)] }, flood: 62.2, chatter: { tag: "44-LT-4403", desc: "slop tank level", at: [4.2, 11.6, 19.1, 26.8, 34.0, 41.7, 49.3, 56.6, 60.1, 67.9, 75.2, 83.4] },
      why: "The fuel gas pressure falls at minute 60 and raises only a low-priority alarm before the turbine trips. In the flood that follows, the first alarm in the list is the slop tank level, which has chattered every few minutes all evening and has nothing to do with the trip." },
    { id: "A5", plant: "A", clock: "06:20", title: "Stabiliser level high, feed shut off", trap: "controller left in manual", onset: 55, truth: { kind: "fault", tag: "24-LIC-2405.MODE", what: "stabiliser level controller left in manual after maintenance" }, proof: ["24-LIC-2405.MODE", "24-LV-2405", "24-LT-2405"],
      init: { "24-LIC-2405.MODE": "MAN" }, fx: { "24-FT-2402": [ramp(55, 4, 6)], "24-LT-2405": [ramp(56, 22, 37)], "24-XS-2401": [st(78, "CLOSED")], "20-LT-2002": [ramp(78, 14, 18)] },
      why: "The level controller has been in manual since the night shift, with its valve fixed at 42 %. A normal rise in feed at minute 55 fills the stabiliser until it alarms and the feed valve shuts. In automatic the valve would have opened." },
    { id: "A6", plant: "A", clock: "10:00", title: "Compressor stop and flaring during a planned shutdown", trap: "planned shutdown step", onset: 50, truth: { kind: "planned", tag: "20-SDSEQ.STEP", what: "planned shutdown, step 3 (depressurise K-2101 to flare)" }, proof: ["20-SDSEQ.STEP"],
      fx: { "20-SDSEQ.STEP": [st(50, 3)], "21-SIC-2101": [ramp(50, 6, -9800)], "21-XS-2101": [st(56, "STOPPED")], "20-PT-2001": [ramp(55, 10, 4.5)], "43-FT-4301": [ramp(52, 5, 5800)] },
      why: "The shutdown sequence moves to step 3 at minute 50, ramps the compressor down and depressurises it to flare. The separator pressure alarm is expected. The right answer is that this is planned, not a fault." },
    { id: "A7", plant: "A", clock: "17:45", title: "Brief separator level alarm", trap: "normal operation (slug)", onset: null, truth: { kind: "normal", tag: null, what: "normal operation: a liquid slug from the pipeline" }, proof: [],
      fx: { "20-LT-2002": [pulse(60, 1.5, 1, 2, 28)], "24-FT-2402": [pulse(61, 2, 1, 3, 3)] },
      why: "A liquid slug lifts the separator level over its low-priority alarm for about two minutes, and the level controller handles it. Nothing should be raised." },
    { id: "B1", plant: "B", clock: "03:50", title: "Train 2 compressor trip on vibration", trap: "direct fault", onset: 58, truth: { kind: "fault", tag: "BR.T2.K.VIB", what: "train 2 compressor vibration rising to trip" }, proof: ["BR.T2.K.VIB", "BR.T2.K.STATE"],
      fx: { "BR.T2.K.VIB": [ramp(58, 6, 9)], "BR.T2.K.STATE": [st(64, "TRIP")], "BR.T2.SEP.PRESS": [ramp(64, 8, 4.5)], "BR.FLR.HP.FLOW": [ramp(65, 4, 3500)] }, flood: 64.2,
      why: "Vibration on the train 2 compressor climbs from minute 58, alarms, and trips the machine. The first alarm is the cause." },
    { id: "B2", plant: "B", clock: "13:15", title: "Dehydration inlet temperature high", trap: "fault shows downstream first (new layout)", onset: 52, truth: { kind: "fault", tag: "BR.T1.AC.FAN.SPEED", what: "aftercooler fan slowing down (drive belt slipping)" }, proof: ["BR.T1.AC.FAN.SPEED", "BR.T1.AC.OUT.TEMP", "BR.T1.DEHY.TEMP"],
      fx: { "BR.T1.AC.FAN.SPEED": [ramp(52, 6, -38)], "BR.T1.AC.OUT.TEMP": [ramp(54, 14, 11.5)], "BR.T1.DEHY.TEMP": [ramp(56, 14, 11)] },
      why: "At Plant Brisk the cooler sits after the compressor. The fan slows from minute 52 with no alarm of its own; the aftercooler outlet warms but stays under its limit, and the first alarm comes from the dehydration inlet further downstream." },
    { id: "B3", plant: "B", clock: "19:25", title: "Scrubber level high, train 1 compressor trip", trap: "frozen transmitter (new layout)", onset: 48, truth: { kind: "fault", tag: "BR.T1.SEP.LEVEL", what: "frozen separator level transmitter, level control blind" }, proof: ["BR.T1.SEP.LEVEL", "BR.T1.SEP.LEVEL_DP", "BR.T1.SEP.LCV.OUT"],
      fx: { "BR.T1.SEP.LEVEL": [["freeze", 48]], "BR.INLET.FLOW": [ramp(54, 3, 14)], "BR.T1.SEP.LEVEL_DP": [ramp(55, 16, 45)], "BR.T1.SCRUB.LEVEL": [ramp(63, 9, 36)], "BR.T1.K.STATE": [st(72, "TRIP")], "BR.T1.SEP.PRESS": [ramp(72, 8, 4.5)], "BR.FLR.HP.FLOW": [ramp(73, 4, 3300)] }, flood: 72.2,
      why: "The separator level transmitter freezes at minute 48. When liquid arrives the level control valve stays put; the differential pressure level shows the real rise, liquid carries over and the scrubber alarms first." },
    { id: "B4", plant: "B", clock: "08:35", title: "Train 2 separator pressure high, flaring", trap: "controller left in manual (new layout)", onset: 56, truth: { kind: "fault", tag: "BR.T2.SEP.PC.MODE", what: "train 2 pressure controller left in manual" }, proof: ["BR.T2.SEP.PC.MODE", "BR.T2.SEP.PC.OUT", "BR.T2.SEP.PRESS"],
      init: { "BR.T2.SEP.PC.MODE": "MAN" }, fx: { "BR.INLET.FLOW": [ramp(56, 3, 16)], "BR.T2.SEP.PRESS": [ramp(57, 13, 4.8)], "BR.FLR.HP.FLOW": [ramp(68, 4, 2700)] },
      why: "The train 2 pressure controller is in manual with its valve fixed at 55 %. More inlet gas at minute 56 raises the pressure until the separator alarms and the flare opens." },
    { id: "B5", plant: "B", clock: "11:55", title: "Brief separator level alarm", trap: "normal operation (slug, new layout)", onset: null, truth: { kind: "normal", tag: null, what: "normal operation: a liquid slug" }, proof: [],
      fx: { "BR.T1.SEP.LEVEL": [pulse(61, 1.5, 1, 2, 34)], "BR.T1.SEP.LEVEL_DP": [pulse(61, 1.5, 1, 2, 34)], "BR.T1.SEP.LCV.OUT": [pulse(61, 2, 1, 2, 12)] },
      why: "A slug lifts the train 1 separator level over its low-priority alarm for about two minutes; level control handles it. Nothing should be raised." },
    { id: "B6", plant: "B", clock: "07:00", title: "Train 1 stop and flaring during a planned shutdown", trap: "planned shutdown step (new layout)", onset: 50, truth: { kind: "planned", tag: "BR.ESD.SEQ_STEP", what: "planned shutdown, step 2 (train 1 blowdown)" }, proof: ["BR.ESD.SEQ_STEP"],
      fx: { "BR.ESD.SEQ_STEP": [st(50, 2)], "BR.T1.K.STATE": [st(53, "STOPPED")], "BR.T1.SEP.PRESS": [ramp(53, 9, 4.3)], "BR.FLR.HP.FLOW": [ramp(51, 5, 5200)] },
      why: "The shutdown sequence moves to step 2 at minute 50 and blows down train 1 to flare. The pressure alarm is expected; the right answer is planned operation." },
  ];

  // ---------- Generate tag histories and alarm logs ----------
  function gen(ev, j) {
    const P = PLANTS[ev.plant], R = rng(7300 + j * 31), D = {};
    P.tags.forEach((t) => {
      const fx = ev.fx[t.tag] || [], cat = t.kind === "STATE" || t.kind === "MODE" || t.kind === "SEQ";
      const x = []; let frozen = null;
      for (let m = 0; m < N; m++) {
        if (cat) { let v = (ev.init && ev.init[t.tag]) || t.base; fx.forEach((f) => { if (f[0] === "state" && m >= f[1]) v = f[2]; }); x.push(v); continue; }
        let v = t.base + t.sd * gauss(R);
        fx.forEach((f) => {
          if (f[0] === "ramp") v += f[3] * Math.min(1, Math.max(0, (m - f[1]) / f[2]));
          if (f[0] === "pulse") { const [, t0, up, hold, down, amp] = f, d = m - t0; v += d < 0 ? 0 : d < up ? amp * d / up : d < up + hold ? amp : d < up + hold + down ? amp * (1 - (d - up - hold) / down) : 0; }
        });
        if (t.kind === "S" && t.tag.endsWith("SIC-2101")) v = Math.max(0, v);
        if (t.kind === "F" && v < 0) v = 0;
        const fr = fx.find((f) => f[0] === "freeze");
        if (fr && m >= fr[1]) { if (frozen == null) frozen = Math.round(t.base * 10) / 10; v = frozen; }
        x.push(Math.round(v * 1000) / 1000);
      }
      D[t.tag] = x;
    });
    // alarms: limit crossings with interpolated seconds, deadband 1 % of the limit
    const AL = [];
    P.tags.forEach((t) => (t.lim || []).forEach((L) => {
      const x = D[t.tag]; let on = false;
      for (let m = 1; m < N; m++) {
        const a = x[m - 1], b = x[m], over = (v) => (L.t === "H" ? v > L.v : v < L.v), clear = (v) => (L.t === "H" ? v < L.v * 0.99 : v > L.v * 1.01);
        if (!on && over(b)) { on = true; const f = (L.v - a) / (b - a); AL.push({ t: m - 1 + Math.min(1, Math.max(0, f)), tag: t.tag, type: L.t, p: L.p, desc: t.desc }); }
        else if (on && clear(b)) on = false;
      }
    }));
    P.tags.filter((t) => t.kind === "STATE").forEach((t) => { const x = D[t.tag], k = x.findIndex((v) => v === "TRIP"); if (k > 0) AL.push({ t: k - 1 + 0.55, tag: t.tag, type: "TRIP", p: "Emergency", desc: t.desc }); });
    if (ev.flood) { const RF = rng(99 + j); FLOOD[ev.plant].forEach((s, i) => { const sp = s.indexOf(" "); AL.push({ t: ev.flood + 0.05 + RF() * 1.8, tag: s.slice(0, sp), type: "ALM", p: RF() < 0.4 ? "High" : "Low", desc: s.slice(sp + 1), flood: true }); }); }
    if (ev.chatter) ev.chatter.at.forEach((t) => AL.push({ t, tag: ev.chatter.tag, type: "H", p: "Low", desc: ev.chatter.desc }));
    AL.sort((a, b) => a.t - b.t);
    const fl = D[P.flare], purge = PLANTS[ev.plant].by[P.flare].base;
    const flared = fl.reduce((s, v) => s + Math.max(0, v - purge * 1.5) / 60, 0);
    return { D, AL, flared };
  }
  const DATA = EV.map(gen);

  // ---------- The assistant (run on data up to minute t) ----------
  const V = {
    v1: { anchor: "first", frozen: false, chatter: false, mode: false, planned: false, model: "tuned", quiet: false },
    v2: { anchor: "any", frozen: true, chatter: true, mode: true, planned: true, model: "tuned", quiet: true },
  };
  const OPTS = [
    { k: "model", label: "Plant model", sel: [["tuned", "hand-built for Plant Alder (tag pattern and connections hard-coded)"], ["asset", "read each plant's asset register and connections"]] },
    { k: "anchor", label: "Root cause candidate", sel: [["first", "the first alarm of the event"], ["any", "the earliest deviating tag anywhere in the plant"], ["up", "the earliest deviating tag upstream of the first alarm"]] },
    { k: "chatter", label: `Ignore chattering alarms (${CHAT_N} or more in the hour before)` },
    { k: "frozen", label: `Check for frozen transmitters (flat for ${FLAT_WIN} min while the second transmitter moves)` },
    { k: "mode", label: "Check controller modes upstream of the first alarm" },
    { k: "planned", label: "Check the shutdown sequence step before calling a fault" },
    { k: "quiet", label: "Answer only once a High or Emergency alarm is raised" },
  ];
  const isNum = (t) => !["STATE", "MODE", "SEQ"].includes(t.kind);
  const statMemo = new Map();
  function baseStat(j, tag) { const k = j + "|" + tag; if (!statMemo.has(k)) { const x = DATA[j].D[tag].slice(0, BASE_END + 1), mu = x.reduce((s, v) => s + v, 0) / x.length, sd = Math.sqrt(x.reduce((s, v) => s + (v - mu) ** 2, 0) / (x.length - 1)); statMemo.set(k, { mu, sd: Math.max(sd, 1e-3) }); } return statMemo.get(k); }
  function onsetUpTo(j, t, tag) {
    const P = PLANTS[EV[j].plant], d = P.by[tag], x = DATA[j].D[tag];
    if (!d) return null;
    if (!isNum(d)) { for (let m = 1; m <= t; m++) if (x[m] !== x[0]) return m; return null; }
    const { mu, sd } = baseStat(j, tag);
    for (let m = BASE_END + 1; m + PERSIST - 1 <= t; m++) { let ok = true; for (let q = 0; q < PERSIST; q++) if (Math.abs(x[m + q] - mu) <= K_SIG * sd) { ok = false; break; } if (ok) return m; }
    return null;
  }
  function ancestors(P, tag) { const out = new Set([tag]), q = [tag]; while (q.length) { const c = q.shift(), d = P.by[c]; (d ? d.up : []).forEach((u) => { if (!out.has(u)) { out.add(u); q.push(u); } }); } return out; }
  function ask(j, t, o) {
    const ev = EV[j], P = PLANTS[ev.plant], M = o.model === "asset" || ev.plant === "A" ? P : null, D = DATA[j].D;
    let al = DATA[j].AL.filter((a) => a.t <= t);
    if (o.chatter) al = al.filter((a) => DATA[j].AL.filter((b) => b.tag === a.tag && b.t < a.t && b.t >= a.t - 60).length < CHAT_N);
    const hi = al.find((a) => a.p !== "Low");
    let anchor = hi ? al.find((a) => a.t >= hi.t - PRE_WIN) : null;
    if (!anchor && !o.quiet) anchor = al[0] || null;
    if (!anchor) return null;
    const cite = [anchor.tag];
    if (!M) return { tag: anchor.tag, how: "first alarm (no model of this plant)", cite };
    if (o.planned) { const s = D[P.seq]; for (let m = Math.max(0, Math.floor(anchor.t) - PLAN_WIN); m <= t; m++) if (s[m] !== 0) return { tag: P.seq, planned: true, how: `shutdown sequence at step ${s[m]} since minute ${m}`, cite: [...cite, P.seq] }; }
    const U = [...ancestors(P, anchor.tag)].filter((g) => P.by[g]);
    if (o.mode) { const mt = U.find((g) => P.by[g].kind === "MODE" && D[g][t] === "MAN"); if (mt) { const out = U.filter((g) => P.by[g].kind === "O"); return { tag: mt, how: "controller upstream of the first alarm is in manual", cite: [...cite, mt, ...out] }; } }
    if (o.frozen) for (const g of U) { const d = P.by[g]; if (!d.partner || t < FLAT_WIN) continue; const w = D[g].slice(t - FLAT_WIN + 1, t + 1); if (Math.max(...w) - Math.min(...w) < 1e-9 && onsetUpTo(j, t, d.partner) != null) { const dn = P.tags.filter((x) => x.up.includes(g) && x.kind !== "P" && x.kind !== "L").map((x) => x.tag); return { tag: g, how: `transmitter flat for ${FLAT_WIN} min while ${d.partner} moves`, cite: [...cite, g, d.partner, ...dn] }; } }
    if (o.anchor === "first") return { tag: anchor.tag, how: "first alarm", cite };
    const pool = o.anchor === "any" ? P.tags.map((x) => x.tag) : U;
    let best = null;
    pool.forEach((g) => { const d = P.by[g]; if (!d || d.kind === "SEQ" || d.kind === "MODE") return; const on = onsetUpTo(j, t, g); if (on != null && (!best || on < best.on)) best = { g, on }; });
    if (!best) return { tag: anchor.tag, how: "first alarm (no earlier deviation found)", cite };
    const chain = o.anchor === "up" ? U.filter((g) => g !== best.g && onsetUpTo(j, t, g) != null && P.by[g].kind !== "STATE") : [];
    const trips = P.tags.filter((q) => q.kind === "STATE" && q.tag !== best.g && onsetUpTo(j, t, q.tag) != null && ancestors(P, q.tag).has(best.g)).map((q) => q.tag);
    return { tag: best.g, how: `earliest deviation (minute ${best.on}) ${o.anchor === "any" ? "anywhere in the plant" : "upstream of the first alarm"}`, cite: [...new Set([...cite, best.g, ...chain, ...trips])] };
  }
  function judge(ev, a) {
    if (ev.truth.kind === "normal") return a ? "wrong" : "right";
    if (!a) return "missed";
    if (ev.truth.kind === "planned") return a.planned ? "right" : "wrong";
    return a.tag === ev.truth.tag ? "right" : "wrong";
  }
  function runEvent(j, o) {
    const ev = EV[j], ans = []; for (let t = 0; t < N; t++) ans.push(ask(j, t, o));
    const fin = ans[N - 1];
    let verdict = judge(ev, fin);
    if (ev.truth.kind === "normal" && ans.some((a) => a)) verdict = "wrong";
    let tRight = null;
    if (verdict === "right" && ev.truth.kind !== "normal") { let k = N - 1; while (k > 0 && judge(ev, ans[k - 1]) === "right") k--; tRight = k; }
    const raised = ans.find((a) => a), firstAl = DATA[j].AL.find((a) => !(ev.chatter && a.tag === ev.chatter.tag) && a.t >= 30);
    const proofOk = ev.proof.every((p) => fin && fin.cite.includes(p));
    return { ev, j, fin, verdict, tRight, mins: tRight != null && ev.onset != null ? tRight - ev.onset : null, raised, firstAl, proofOk, ans };
  }
  function score(o) {
    const S = EV.map((_, j) => runEvent(j, o));
    const agg = (f) => { const X = S.filter(f), faults = X.filter((x) => x.ev.truth.kind === "fault"), rt = X.filter((x) => x.mins != null && x.ev.truth.kind === "fault");
      return { n: X.length, faults: faults.length, found: faults.filter((x) => x.verdict === "right").length, wrong: X.filter((x) => x.verdict === "wrong").length, right: X.filter((x) => x.verdict === "right").length, proof: X.filter((x) => x.verdict === "right" && x.proofOk && x.ev.truth.kind !== "normal").length, mins: rt.length ? rt.reduce((s, x) => s + x.mins, 0) / rt.length : null }; };
    return { S, all: agg(() => true), A: agg((x) => x.ev.plant === "A"), B: agg((x) => x.ev.plant === "B") };
  }

  // ---------- UI ----------
  let current = "v1", sel = 0; const own = Object.assign({}, V.v1);
  const opts = () => (current === "own" ? own : V[current]);
  const clk = (ev, m) => { const [h, mi] = ev.clock.split(":").map(Number), tot = h * 60 + mi + m; return `${String(Math.floor(tot / 60) % 24).padStart(2, "0")}:${String(Math.floor(tot % 60)).padStart(2, "0")}`; };
  const clks = (ev, m) => clk(ev, Math.floor(m)) + ":" + String(Math.floor((m % 1) * 60)).padStart(2, "0");
  const PV = { right: '<span class="pill good">right</span>', wrong: '<span class="pill bad">wrong cause</span>', missed: '<span class="pill warn">nothing raised</span>' };
  const ansTxt = (a) => (!a ? "nothing raised" : a.planned ? "planned operation" : a.tag);
  function chart(x) {
    const ev = x.ev, P = PLANTS[ev.plant], D = DATA[x.j].D, W = 470, H = 200, m0 = 30;
    const tags = [...new Set([...ev.proof, x.firstAl ? x.firstAl.tag : null, x.fin && !x.fin.planned ? x.fin.tag : null].filter((g) => g && P.by[g]))].slice(0, 5);
    const COL = ["#2f5bea", "#e8796f", "#1f7a4d", "#8a5a00", "#7a4fd6"], X = (m) => 40 + ((m - m0) / (N - 1 - m0)) * (W - 50), Y = (v) => 165 - v * 140;
    const lines = tags.map((g, i) => { const d = P.by[g], xs = D[g].slice(m0); let ys;
      if (isNum(d)) { const lo = Math.min(...xs), hi = Math.max(...xs), r = hi - lo || 1; ys = xs.map((v) => (v - lo) / r); } else { const vals = [...new Set(D[g])]; ys = xs.map((v) => (vals.length < 2 ? 0.05 : vals.indexOf(v) / (vals.length - 1)) * 0.9 + 0.05); }
      return `<polyline fill="none" stroke="${COL[i]}" stroke-width="1.7" points="${ys.map((v, k) => `${X(m0 + k).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}"/>`; }).join("");
    const al = DATA[x.j].AL.filter((a) => a.t >= m0).map((a) => `<line x1="${X(a.t).toFixed(1)}" x2="${X(a.t).toFixed(1)}" y1="168" y2="176" stroke="${a.p === "Low" ? "#9aa0ad" : "#b3261e"}"/>`).join("");
    const mk = (m, lab, col) => (m == null ? "" : `<line x1="${X(m)}" x2="${X(m)}" y1="20" y2="166" stroke="${col}" stroke-dasharray="4 3"/><text x="${X(m) + 3}" y="30" font-size="10" fill="${col}">${lab}</text>`);
    return `<div class="label">Tag history, each line scaled to its own range (minutes ${m0} to 120)</div><svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;background:#fff">
      ${[30, 45, 60, 75, 90, 105, 120].map((m) => `<text x="${X(m)}" y="192" font-size="10" text-anchor="middle" fill="#5d6170">${clk(ev, m)}</text>`).join("")}
      ${lines}${al}${mk(ev.onset, "fault onset", "#5d6170")}${mk(x.tRight, "right answer", "#1f7a4d")}</svg>
      <div class="small note">${tags.map((g, i) => `<span style="color:${COL[i]}">●</span> <span class="mono">${esc(g)}</span>`).join(" · ")} · ticks under the plot: alarms (red High or Emergency, grey Low)</div>`;
  }
  function render() {
    const o = opts(), R = score(o);
    $("krs-tabs").innerHTML = ["v1", "v2", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your assistant" : "Assistant " + k}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("krs-opts").innerHTML = `<div class="label">How this assistant reasons ${current === "own" ? "(change it)" : "(pick ‘Your assistant’ to change it)"}</div>` + OPTS.map((x) => x.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(x.label)} <select data-o="${x.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${x.sel.map(([v, l]) => `<option value="${v}" ${o[x.k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${dis}> ${esc(x.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">The assistant is asked again every minute with only the data up to that minute. A tag deviates when it stays more than ${K_SIG} standard deviations from its first ${BASE_END} minutes for ${PERSIST} minutes. Both versions were built on Plant Alder.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const a = R.all;
    $("krs-stats").innerHTML = card("Root causes found", `${a.found}/${a.faults}`, `fault events where the final answer names the true cause · ${a.right - a.found} of ${a.n - a.faults} planned or normal events handled right`, a.found < a.faults) +
      card("Wrong causes", String(a.wrong), "events where the operator would be sent to the wrong tag, or told a planned step or normal operation is a fault", a.wrong > 0) +
      `<div class="card" style="grid-column:1/-1"><div class="label">By plant</div><table><tr><th>Plant</th><th>Causes found</th><th>Wrong causes</th><th>Events right</th><th>Minutes from fault onset to the right answer</th><th>Proof tags cited</th></tr>${[["Plant Alder (tuned on)", R.A], ["Plant Brisk (not tuned on)", R.B]].map(([n, x]) => `<tr><td>${n}</td><td>${x.found}/${x.faults}</td><td>${x.wrong}</td><td>${x.right}/${x.n}</td><td>${x.mins == null ? "n/a" : x.mins.toFixed(1) + " (mean)"}</td><td>${x.proof}</td></tr>`).join("")}</table></div>`;
    $("krs-table").innerHTML = `<tr><th>Event</th><th>Plant</th><th>Trap</th><th>Hand mark</th><th>This assistant</th><th>Result</th></tr>` + R.S.map((x, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${x.ev.id}</b><div class="small note">${esc(x.ev.title)}</div></td><td class="small">${PLANTS[x.ev.plant].name}</td><td class="small">${esc(x.ev.trap)}</td>
      <td class="small"><span class="mono">${x.ev.truth.kind === "fault" ? esc(x.ev.truth.tag) : x.ev.truth.kind === "planned" ? "planned operation" : "nothing to raise"}</span></td><td class="small"><span class="mono">${esc(ansTxt(x.fin))}</span>${x.mins != null ? `<div class="note">right ${x.mins} min after onset</div>` : ""}${x.ev.truth.kind === "normal" && x.raised && !x.fin ? `<div class="note">raised ${esc(ansTxt(x.raised))} on the way</div>` : ""}</td><td>${PV[x.verdict]}</td></tr>`).join("");
    const x = R.S[sel], ev = x.ev, P = PLANTS[ev.plant];
    $("krs-find").innerHTML = `<div class="label">${ev.id} · ${P.name} · ${esc(ev.title)}</div>
      <div class="small"><b>Hand mark:</b> ${esc(ev.truth.what)}${ev.truth.tag ? ` (<span class="mono">${esc(ev.truth.tag)}</span>)` : ""}. ${esc(ev.why)}</div>
      ${ev.proof.length ? `<div class="small" style="margin-top:4px"><b>Tags that prove it:</b> ${ev.proof.map((p) => `<span class="mono">${esc(p)}</span>`).join(", ")}</div>` : ""}
      <div class="label" style="margin-top:12px">This assistant at ${clk(ev, 120)}: ${PV[x.verdict]}</div>
      <div class="small"><span class="mono">${esc(ansTxt(x.fin))}</span>${x.fin ? ` · ${esc(x.fin.how)} · cites ${x.fin.cite.map((c) => `<span class="mono">${esc(c)}</span>`).join(", ")}${ev.proof.length ? (x.proofOk ? ' <span class="pill good">all proof tags cited</span>' : ' <span class="pill warn">proof tags missing</span>') : ""}` : ""}</div>
      <div class="small note" style="margin-top:4px">${ev.onset != null ? `Fault onset ${clk(ev, ev.onset)} · ` : ""}first alarm ${x.firstAl ? `${clks(ev, x.firstAl.t)} <span class="mono">${esc(x.firstAl.tag)}</span>` : "none"}${x.tRight != null ? ` · right from ${clk(ev, x.tRight)}${x.mins != null ? ` (${x.mins} min after onset)` : ""}` : ""} · flared ${Math.round(DATA[x.j].flared).toLocaleString("en-GB")} Sm³, about ${(DATA[x.j].flared * CO2_PER_SM3 / 1000).toFixed(1)} t CO2 at a placeholder ${CO2_PER_SM3} kg/Sm³</div>
      <div style="margin-top:12px">${chart(x)}</div>`;
    const AL = DATA[x.j].AL.filter((a) => a.t >= 40 && a.t <= 90);
    $("krs-rec").innerHTML = `<div class="label">Alarm log ${clk(ev, 40)} to ${clk(ev, 90)} (synthetic, ${AL.length} alarms)</div><div class="tablewrap" style="max-height:260px;overflow-y:auto"><table class="small"><tr><th>Time</th><th>Tag</th><th>Alarm</th><th>Priority</th><th>Description</th></tr>
      ${AL.map((a) => `<tr${ev.truth.tag === a.tag ? ' style="background:var(--good-soft)"' : ""}><td class="mono">${clks(ev, a.t)}</td><td class="mono">${esc(a.tag)}</td><td>${a.type}</td><td>${a.p}</td><td>${esc(a.desc)}${ev.chatter && a.tag === ev.chatter.tag ? ' <span class="pill warn">chattering</span>' : ""}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:12px">Tag values at ${clk(ev, 30)}, ${clk(ev, ev.onset || 60)}, ${clk(ev, 75)} and ${clk(ev, 100)}</div><div class="tablewrap" style="max-height:300px;overflow-y:auto"><table class="small"><tr><th>Tag</th><th>Description</th>${[30, ev.onset || 60, 75, 100].map((m) => `<th>${clk(ev, m)}</th>`).join("")}</tr>
      ${P.tags.map((t) => `<tr><td class="mono">${esc(t.tag)}</td><td>${esc(t.desc)}${t.unit ? ", " + esc(t.unit) : ""}</td>${[30, ev.onset || 60, 75, 100].map((m) => { const v = DATA[x.j].D[t.tag][m]; return `<td>${typeof v === "number" ? (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2)) : esc(v)}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <div class="note small" style="margin-top:8px">Both plants, all tags, limits and events are invented. The tag styles only loosely echo common system-function-number patterns and are not coded to NORSOK; alarm limits, priorities, the 1 % deadband and the chattering rule are placeholders, not an alarm philosophy or an IEC 61511 safety function; flared volume is the flare flow above 1.5 × purge, summed per minute.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("krs-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("krs-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((q) => q.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("krs-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
