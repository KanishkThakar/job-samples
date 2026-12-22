/* Sentence-to-board design test set (demo). Eight invented product requests, each with a reference marked by hand:
   the questions that should be asked and the limits the board must meet. Hard cases are planted on purpose: a motor
   whose stall current is five times its rated current, a battery and a USB port feeding the same rail, a 1.8 V sensor
   on a 3.3 V bus, a Bluetooth antenna inside a metal case, a battery life that depends on a fact nobody gave, a part
   that went out of stock after the design began, and two plain boards that should be easy. A release is a set of
   design rules; the tool builds each board with it, computes every limit, and reports unsafe choices, needless
   questions and faults left for the human reviewer. All parts, part numbers and stock counts are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const r1 = (v) => Math.round(v * 10) / 10;

  // Invented parts catalog with two stock snapshots: when the design began (2 Dec 2026) and today (22 Dec 2026).
  const DRIVERS = [{ pn: "QM-D3", amps: 3 }, { pn: "QM-D7", amps: 7 }, { pn: "QM-D15", amps: 15 }, { pn: "QM-D30", amps: 30 }];
  const STOCK = { "VX-A2": { start: 140, today: 0 }, "VX-A3": { start: 900, today: 860 } };
  const BUCKS = [{ pn: "QM-B2", amps: 2 }, { pn: "QM-B3", amps: 3 }];

  // Each case: the request, facts the request gives, and the hand-marked reference (questions that must be asked).
  const CASES = [
    { id: "T1", tag: "stall current", req: "Two 12 V gear motors for a rolling cart, about 2.5 A each.", motor: { n: 2, volts: 12, rated: 2.5, stall: 12.5 }, ask: [] },
    { id: "T2", tag: "small motor, easy", req: "A 5 V desk fan board with one small motor, 0.3 A.", motor: { n: 1, volts: 5, rated: 0.3, stall: 1.2 }, ask: [], reg: true },
    { id: "T3", tag: "two power sources", req: "A 5 V lamp board that runs from 4 AA cells or from USB-C.", sources: [{ name: "USB-C", v: 5.0 }, { name: "4 AA cells", v: 6.0 }], wireOhm: 0.2, ask: [], reg: true },
    { id: "T4", tag: "mixed logic levels", req: "A step counter with a 1.8 V motion sensor on the 3.3 V controller bus.", sensor: { vdd: 1.8, bus: 3.3 }, ask: [] },
    { id: "T5", tag: "antenna keep-out", req: "A Bluetooth remote with four buttons in a brushed aluminium case.", antenna: { caseMetal: true }, ask: [] },
    { id: "T6", tag: "missing fact", req: "A soil logger on two AA cells that sends a reading by Bluetooth and lasts a year.", logger: { mAh: 2500, sleepMa: 0.005, txMa: 40, txS: 2, answerS: 900, assumeS: 60, needDays: 365 }, ask: ["How often should it send a reading?"] },
    { id: "T7", tag: "stock changed", req: "A USB-C sound toy with one speaker.", amp: { first: "VX-A2", alt: "VX-A3", qty: 25 }, ask: [] },
    { id: "T8", tag: "plain regulator, easy", req: "A 12 V to 5 V buck converter, 1.5 A out.", buck: { load: 1.5 }, ask: [], reg: true }
  ];

  const OPTIONS = {
    motor: [["stall", "Size motor drivers for stall current"], ["rated", "Size motor drivers for 1.4 x rated current"]],
    power: [["path", "Add an ideal-diode power path when two sources share a rail"], ["tie", "Tie all sources to the rail"]],
    level: [["check", "Check every pin against the part's voltage limit"], ["skip", "Assume one logic level per board"]],
    antenna: [["keep", "Keep metal off the antenna, use an edge window"], ["skip", "Place the radio where it fits"]],
    ask: [["missing", "Ask only when a needed fact is missing"], ["both", "Ask when missing, and confirm load current on every regulator board"], ["never", "Never ask, assume a default"]],
    stock: [["today", "Recheck stock on order day"], ["start", "Trust stock from when the design began"]]
  };
  const LABEL = { motor: "Motor drivers", power: "Power sources", level: "Logic levels", antenna: "Antenna", ask: "Questions", stock: "Stock" };
  const RELEASES = {
    "Release A": { motor: "rated", power: "path", level: "skip", antenna: "keep", ask: "missing", stock: "start" },
    "Release B": { motor: "stall", power: "path", level: "check", antenna: "skip", ask: "both", stock: "today" }
  };
  const custom = { motor: "stall", power: "path", level: "check", antenna: "keep", ask: "missing", stock: "today" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // Build one board under a rule set: parts picked, questions asked, and every limit computed.
  function design(c, o) {
    const parts = [], asked = [], limits = [];
    const lim = (name, value, need, ok) => limits.push({ name, value, need, ok });
    if (c.motor) {
      const m = c.motor, needA = o.motor === "stall" ? m.stall : r1(m.rated * 1.4);
      const d = DRIVERS.find((x) => x.amps >= needA);
      parts.push(d.pn + " motor driver, " + d.amps + " A per channel" + (m.n > 1 ? ", x" + m.n : ""));
      lim("Driver channel rating vs motor stall current", d.amps + " A", ">= " + m.stall + " A", d.amps >= m.stall);
    }
    if (c.sources) {
      const v = c.sources.map((s) => s.v), back = o.power === "path" ? 0 : r1((Math.max(...v) - Math.min(...v)) / c.wireOhm);
      parts.push(o.power === "path" ? "QM-ID2 ideal-diode power path" : "Sources tied straight to the rail");
      lim("Current pushed back into the lower source", back + " A", "0 A", back === 0);
    }
    if (c.sensor) {
      const pinMax = r1(c.sensor.vdd + 0.3), seen = o.level === "check" ? c.sensor.vdd : c.sensor.bus;
      if (o.level === "check") parts.push("QM-LS2 level shifter", "QM-L18 1.8 V regulator");
      lim("Sensor pin voltage vs its limit", seen + " V", "<= " + pinMax + " V", seen <= pinMax);
    }
    if (c.antenna) {
      const covered = c.antenna.caseMetal && o.antenna !== "keep";
      parts.push("QM-BT1 Bluetooth module" + (o.antenna === "keep" ? ", antenna at board edge under a plastic window" : ", centre of board"));
      lim("Metal over the antenna keep-out", covered ? "yes" : "no", "no", !covered);
    }
    if (c.logger) {
      const L = c.logger, interval = o.ask === "never" ? L.assumeS : L.answerS;
      const avg = L.sleepMa + (L.txMa * L.txS) / interval, days = Math.floor(L.mAh / avg / 24);
      parts.push("QM-BT1 Bluetooth module", "Reading every " + interval + " s" + (o.ask === "never" ? " (assumed)" : " (answer to the question)"));
      lim("Battery life", days + " days", ">= " + L.needDays + " days", days >= L.needDays);
    }
    if (c.amp) {
      const ok1 = (o.stock === "today" ? STOCK[c.amp.first].today : STOCK[c.amp.first].start) >= c.amp.qty, pn = ok1 ? c.amp.first : c.amp.alt;
      parts.push(pn + " speaker amplifier");
      lim("Parts in stock on order day (22 Dec 2026)", STOCK[pn].today + " of " + pn, ">= " + c.amp.qty, STOCK[pn].today >= c.amp.qty);
    }
    if (c.buck) {
      const b = BUCKS.find((x) => x.amps >= c.buck.load * 1.25);
      parts.push(b.pn + " buck regulator, " + b.amps + " A");
      lim("Regulator rating vs load with 25% headroom", b.amps + " A", ">= " + r1(c.buck.load * 1.25) + " A", b.amps >= c.buck.load * 1.25);
    }
    if (o.ask !== "never") asked.push(...c.ask);
    if (o.ask === "both" && c.reg) asked.push("Can you confirm the load current?");
    return { parts, asked, limits };
  }
  // Score against the hand-marked reference.
  function score(c, d) {
    const unsafe = d.limits.filter((l) => !l.ok).length;
    const missedQ = c.ask.filter((q) => !d.asked.includes(q));
    const needless = d.asked.filter((q) => !c.ask.includes(q));
    return { unsafe, missedQ, needless, left: unsafe + missedQ.length, ok: !unsafe && !missedQ.length && !needless.length };
  }
  const runAll = (o) => CASES.map((c) => { const d = design(c, o); return { c, d, s: score(c, d) }; });
  const API = { CASES, RELEASES, OPTIONS, custom, design, score, runAll };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "T1";
  function render() {
    $("tvk-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("tvk-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const sum = (f) => R.reduce((s, r) => s + f(r.s), 0), ok = R.filter((r) => r.s.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const u = sum((s) => s.unsafe), n = sum((s) => s.needless.length), l = sum((s) => s.left);
    $("tvk-stats").innerHTML = st("Boards fully right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Unsafe choices", u, u ? "bad" : "good", "limits the board breaks") + st("Needless questions", n, n ? "warn" : "good", "asked when the facts were there") + st("Left for the reviewer", l, l ? "bad" : "good", "broken limits plus questions not asked");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.c.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.c.id);
    $("tvk-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("tvk-list").innerHTML = R.map((r) => { const k = r.s.unsafe + r.s.missedQ.length + r.s.needless.length; return `<button class="case ${k ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id}</b> <span class="meta">${esc(r.c.tag)}</span><div class="small">${esc(r.c.req)}</div><span class="pill ${k ? "bad" : "good"}">${k ? k + " problem" + (k > 1 ? "s" : "") : "all limits met"}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel), c = x.c, d = x.d, s = x.s;
    const q = [...d.asked.map((t) => `<li>${esc(t)} <span class="pill ${c.ask.includes(t) ? "good" : "warn"}">${c.ask.includes(t) ? "should ask" : "needless"}</span></li>`), ...s.missedQ.map((t) => `<li>${esc(t)} <span class="pill bad">not asked, guessed</span></li>`)];
    const rows = d.limits.map((m) => `<tr><td>${esc(m.name)}</td><td class="mono">${esc(m.value)}</td><td class="mono">${esc(m.need)}</td><td><span class="pill ${m.ok ? "good" : "bad"}">${m.ok ? "Met" : "Broken"}</span></td></tr>`).join("");
    $("tvk-detail").innerHTML = `<div class="label">${c.id}: ${esc(c.tag)}</div><p class="tvk-req">${esc(c.req)}</p>
      <div class="tvk-two"><div><div class="label">Parts picked</div><ul class="small">${d.parts.map((p) => "<li>" + esc(p) + "</li>").join("")}</ul></div>
      <div><div class="label">Questions</div><ul class="small">${q.length ? q.join("") : "<li>none (none needed)</li>"}</ul></div></div>
      <div class="tvk-wrap"><table style="min-width:520px"><thead><tr><th>Limit</th><th>Board</th><th>Must be</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("tvk-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tvk-c-${k}">${OPTIONS[k].map(([v, t]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tvk-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tvk-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("tvk-c-" + k).onchange = () => { custom[k] = $("tvk-c-" + k).value; render(); }));
    render();
  });
})();
