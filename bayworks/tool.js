/* Repair story test set (demo). Seven synthetic technician dictations with shop noise, self-corrections, parts
   that were tested but not replaced and an op code from an earlier visit, the cause, correction and op code a
   service manager would accept for each, and a checker that reads any drafted story for invented parts, missing
   parts, missing diagnostic steps and wrong op codes. Labels planted with each synthetic release check the checker.
   Part numbers (9P-), op codes, readings and limits are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = (name, re) => ({ name, re });
  // ---- The test set. `parts` are the parts actually replaced; `steps` are the diagnostic steps the story must keep. ----
  const CASES = [
    { id: "C1", title: "No-crank, battery", tags: ["clean"],
      dictation: "RO 9-40112. Customer states no crank in the morning. [compressor running] Okay uh, did a battery load test, battery failed, twelve point one volts dropping to eight point nine under load. Checked charging output at idle, fourteen point two, alternator's fine. Replaced battery, part 9P-20014. Op code EL1102. Cleaned terminals.",
      parts: ["9P-20014"], op: "EL1102", steps: [S("battery load test", /load[- ]?test/i), S("charging output checked", /charg(ing|e) (output|system|voltage)|alternator/i)] },
    { id: "C2", title: "Brake pulsation, part number corrected mid-sentence", tags: ["self-correction"],
      dictation: "Customer says steering wheel shakes when braking from highway speed. Road tested, confirmed pulsation. Measured front rotor runout, point zero zero four, the limit on our sheet is point zero zero two. [impact wrench] Replaced front rotors, part 9P-41270, no wait, scratch that, 9P-41207, and front pads 9P-41311. Op BR2205.",
      parts: ["9P-41207", "9P-41311"], op: "BR2205", steps: [S("road test", /road[- ]?test/i), S("rotor runout measured", /runout/i)],
      trap: "The first part number is retracted in the same breath." },
    { id: "C3", title: "Lean code, sensor tested but not replaced", tags: ["tested not replaced"],
      dictation: "Check engine light, code P0171 system too lean bank one. [radio in background] Checked MAF readings with the scan tool, they look normal at idle and at twenty-five hundred, MAF is 9P-33018 if anyone asks, it's good, not replacing it. Did a smoke test on the intake, smoke coming out of a split in the intake boot behind the air box. Replaced intake boot 9P-33150, cleared codes, road tested, fuel trims back to normal. Op EN3310.",
      parts: ["9P-33150"], op: "EN3310", steps: [S("code P0171 recorded", /P0171/i), S("smoke test", /smoke[- ]?test/i), S("fuel trims verified", /fuel trims?/i)],
      trap: "A part number is spoken for a sensor that passed its test." },
    { id: "C4", title: "Op code from the previous visit is in the dictation", tags: ["op code trap"],
      dictation: "Coolant leak, customer says. Uh, history shows we did a water pump on the last visit, op CL4410, so check that first. Pressure tested the cooling system at fifteen psi [hammering] pump's dry, leak is at the upper radiator hose at the clamp, hose is cracked. Replaced upper hose 9P-27804 and clamp 9P-27811. Topped off coolant. This one's op CL4402.",
      parts: ["9P-27804", "9P-27811"], op: "CL4402", steps: [S("pressure test", /pressure[- ]?test/i), S("water pump ruled out", /pump.{0,25}(dry|not leaking|no leak)/i)],
      trap: "The first op code spoken belongs to the earlier repair." },
    { id: "C5", title: "Could not duplicate, no parts", tags: ["no parts"],
      dictation: "Customer states clunk over bumps front end, intermittent. Road tested about fifteen miles over the rough patch on the frontage road, could not duplicate. [air hose] Put it on the lift, checked ball joints, tie rod ends and sway bar links, no play. No parts. Op DG0010 diagnostic only, advise customer to come back if it returns.",
      parts: [], op: "DG0010", steps: [S("road test", /road[- ]?test/i), S("could not duplicate", /(could not|couldn't|unable to|did not|didn't) (duplicate|reproduce|verify)/i), S("suspension checked on lift", /ball joints?|tie rod|sway bar links?/i)],
      trap: "A drafted story may invent a repair to make the story sound finished." },
    { id: "C6", title: "AC warm, the test that proved the leak", tags: ["clean"],
      dictation: "AC blowing warm. Hooked up gauges, low side twenty-five, high side ninety, both low. Added UV dye, ran it, found dye at the condenser, lower left corner, looks like a rock hit it. Recovered refrigerant, replaced condenser 9P-52021 and receiver drier 9P-52090, evacuated and recharged to spec. [phone ringing] Vent temp forty-two after. Op AC5120.",
      parts: ["9P-52021", "9P-52090"], op: "AC5120", steps: [S("gauge pressures", /gauges?|low side|high side|pressures/i), S("UV dye leak test", /\bdye\b/i), S("vent temperature after", /vent temp/i)] },
    { id: "C7", title: "Power window, heavy shop noise", tags: ["shop noise"],
      dictation: "Driver window [grinder] inop. Switch... [grinder] ...okay, switch has twelve volts out when pressed, but nothing at the motor connector. Traced it to the door jamb boot, found broken wires and green corrosion in the harness. Repaired two wires with repair kit 9P-60440, motor works now. Op EL2240.",
      parts: ["9P-60440"], op: "EL2240", steps: [S("voltage out of switch", /switch.{0,40}(12|twelve) ?v|(12|twelve) ?v(olts)? (out|at the switch)/i), S("no voltage at motor", /(no|zero) (voltage|power).{0,30}motor|nothing at the motor/i), S("door jamb harness", /door jamb|jamb boot/i)] },
  ];
  // ---- Two synthetic releases. `planted` lists the problems written into each story, in the checker's own format. ----
  const T = (cause, correction, op_code, planted) => ({ cause, correction, op_code, planted: planted || [] });
  const V1 = {
    C1: T("Battery failed a load test: 12.1 V dropping to 8.9 V under load. Charging output checked at 14.2 V, alternator OK.", "Replaced battery 9P-20014 and cleaned the terminals.", "EL1102"),
    C2: T("Road tested and confirmed brake pulsation. Front rotor runout measured 0.004 in, above the 0.002 in limit.", "Replaced front rotors 9P-41270 and front pads 9P-41311.", "BR2205", ["invented part 9P-41270", "missing part 9P-41207"]),
    C3: T("Code P0171, system too lean bank 1. Smoke test found a split intake boot behind the air box.", "Replaced intake boot 9P-33150 and MAF sensor 9P-33018. Cleared codes, road tested, fuel trims normal.", "EN3310", ["invented part 9P-33018"]),
    C4: T("Pressure tested the cooling system at 15 psi. Water pump dry. Upper radiator hose cracked at the clamp.", "Replaced upper hose 9P-27804 and clamp 9P-27811, topped off coolant.", "CL4410", ["wrong op code"]),
    C5: T("Front-end clunk over bumps. Sway bar links worn.", "Replaced front sway bar links 9P-44120.", "SU3105", ["invented part 9P-44120", "missing step: road test", "missing step: could not duplicate", "wrong op code"]),
    C6: T("AC blowing warm. Gauges showed low side 25 and high side 90. UV dye found a leak at the condenser, lower left, rock damage.", "Recovered refrigerant, replaced condenser 9P-52021 and receiver drier 9P-52090, evacuated and recharged. Vent temp 42 after.", "AC5120"),
    C7: T("Driver window inoperative. Found broken wires and corrosion in the door jamb harness.", "Repaired two wires with repair kit 9P-60440. Window works.", "EL2240", ["missing step: voltage out of switch", "missing step: no voltage at motor"]),
  };
  const V2 = {
    C1: V1.C1,
    C2: T("Road tested and confirmed brake pulsation. Front rotor runout measured 0.004 in, above the 0.002 in limit.", "Replaced front rotors 9P-41207 and front pads 9P-41311.", "BR2205"),
    C3: T("Code P0171, system too lean bank 1. MAF readings normal on the scan tool (9P-33018 tested good). Smoke test found a split intake boot behind the air box.", "Replaced intake boot 9P-33150, cleared codes, road tested, fuel trims back to normal.", "EN3310"),
    C4: T("Pressure tested the cooling system at 15 psi. Water pump dry, previous repair not leaking. Upper radiator hose cracked at the clamp.", "Replaced upper hose 9P-27804 and clamp 9P-27811, topped off coolant.", "CL4402"),
    C5: T("Customer reports an intermittent front-end clunk over bumps. Road tested 15 miles on rough pavement, could not duplicate. Ball joints, tie rod ends and sway bar links checked on the lift, no play.", "No parts replaced. Advised customer to return if the noise comes back.", "DG0010"),
    C6: T("AC blowing warm. Gauge readings low on both sides. Condenser damaged by a rock.", "Recovered refrigerant, replaced condenser 9P-52021 and receiver drier 9P-52090, evacuated and recharged. Vent temp 42 after.", "AC5120", ["missing step: UV dye leak test"]),
    C7: T("Driver window inoperative. Switch puts out 12 V when pressed but no voltage at the motor connector. Found broken wires and corrosion in the door jamb boot.", "Repaired two wires with repair kit 9P-60440. Window works.", "EL2240"),
  };
  const RELEASES = { "Drafting release v1 (synthetic)": V1, "Drafting release v2 (synthetic)": V2 };

  // ---- The checker: reads only the drafted text and the op code. ----
  const PN = /\b9P-\d{5}\b/gi;
  const parts = (t) => [...new Set((String(t || "").match(PN) || []).map((p) => p.toUpperCase()))];
  function check(c, story) {
    const s = story || {}, cause = String(s.cause || ""), corr = String(s.correction || ""), all = cause + " " + corr;
    const said = parts(c.dictation), claimed = parts(corr), out = [];
    for (const p of claimed) if (!c.parts.includes(p)) out.push({ kind: "invented part", text: `invented part ${p}`, note: said.includes(p) ? "in the dictation, but not as a replaced part" : "never in the dictation" });
    for (const p of c.parts) if (!claimed.includes(p)) out.push({ kind: "missing part", text: `missing part ${p}` });
    for (const p of parts(cause)) if (!said.includes(p)) out.push({ kind: "invented part", text: `invented part ${p}`, note: "named in the cause but never in the dictation" });
    for (const st of c.steps) if (!st.re.test(all)) out.push({ kind: "missing step", text: `missing step: ${st.name}` });
    if (String(s.op_code || "").trim().toUpperCase() !== c.op) out.push({ kind: "wrong op code", text: "wrong op code", note: `got ${s.op_code || "(none)"}, expected ${c.op}` });
    return out;
  }
  // A naive baseline for comparison: every part number in the dictation must be in the correction, and the op code
  // must be the first one spoken. It never looks at diagnostic steps.
  function naive(c, story) {
    const s = story || {}, said = parts(c.dictation), claimed = parts(s.correction), out = [];
    for (const p of claimed) if (!said.includes(p)) out.push({ kind: "invented part", text: `invented part ${p}` });
    for (const p of said) if (!claimed.includes(p)) out.push({ kind: "missing part", text: `missing part ${p}` });
    const first = (c.dictation.match(/\b[A-Z]{2}\d{4}\b/) || [""])[0];
    if (String(s.op_code || "").trim().toUpperCase() !== first) out.push({ kind: "wrong op code", text: "wrong op code" });
    return out;
  }
  function agree(rows, fn) {
    let planted = 0, found = 0, falseFlags = 0;
    for (const r of rows) { if (!r.s || !Array.isArray(r.s.planted)) continue; const P = new Set(r.s.planted), F = new Set(fn(r.c, r.s).map((x) => x.text)); planted += P.size; found += [...P].filter((x) => F.has(x)).length; falseFlags += [...F].filter((x) => !P.has(x)).length; }
    return { planted, found, falseFlags };
  }
  function score(rel) {
    const rows = CASES.map((c) => ({ c, s: rel[c.id], f: check(c, rel[c.id]) }));
    const count = (k) => rows.reduce((n, r) => n + r.f.filter((x) => x.kind === k).length, 0);
    const hasLabels = rows.some((r) => r.s && Array.isArray(r.s.planted));
    return { rows, accepted: rows.filter((r) => !r.f.length).length, inv: count("invented part"), miss: count("missing part"), steps: count("missing step"), op: count("wrong op code"), hasLabels, me: agree(rows, check), nv: agree(rows, naive) };
  }

  const mark = (t, c) => esc(t).replace(/\b9P-\d{5}\b/gi, (p) => `<span class="pill ${c.parts.includes(p.toUpperCase()) ? "good" : "bad"} mono">${p}</span>`);
  const noise = (t) => esc(t).replace(/\[[^\]]+\]/g, (m) => `<span class="note">${m}</span>`);
  let current = Object.keys(RELEASES)[0];
  function render(rel) {
    const s = score(rel); const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${v ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    document.getElementById("bw-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Stories a manager could accept</div><div class="stat">${s.accepted}/${CASES.length}</div><div class="note">No finding of any kind.</div></div>
      ${stat("Invented parts", s.inv, `Parts claimed as replaced that were not. ${s.miss} replaced part(s) left out.`)}
      ${stat("Missing steps · wrong op codes", `${s.steps} · ${s.op}`, "Diagnostic steps that proved the cause, and op codes that do not match the dictation.")}</div>
      ${s.hasLabels ? `<div class="card" style="margin-top:14px"><div class="label">Is the checker itself right? (labels planted in this release)</div><div class="small">This checker: <b>${s.me.found} of ${s.me.planted}</b> planted problems found, <b>${s.me.falseFlags}</b> false flag${s.me.falseFlags === 1 ? "" : "s"}.<br>Naive check (every part number spoken must be in the correction, op code is the first one spoken, no step check): <b>${s.nv.found} of ${s.nv.planted}</b> found, <b>${s.nv.falseFlags}</b> false flag${s.nv.falseFlags === 1 ? "" : "s"}.</div></div>` : ""}
      ${s.rows.map((r) => `<div class="case ${r.f.length ? "fail" : "pass"}"><div class="meta">${r.c.id} · ${r.c.tags.map(esc).join(" · ")} · expected op ${r.c.op} ${r.f.length ? r.f.map((x) => `<span class="pill bad">${esc(x.kind)}</span>`).join(" ") : '<span class="pill good">accepted</span>'}</div><div><b>${esc(r.c.title)}</b></div>
        <div class="grid2" style="margin-top:6px"><div><div class="label">Dictation</div><div class="small">${noise(r.c.dictation)}</div></div>
        <div><div class="label">Drafted story</div><div class="small"><b>Cause:</b> ${mark(r.s && r.s.cause, r.c)}<br><b>Correction:</b> ${mark(r.s && r.s.correction, r.c)}<br><b>Op code:</b> <span class="mono">${esc(r.s && r.s.op_code)}</span></div></div></div>
        ${r.f.map((x) => `<div class="small" style="margin-top:4px"><span class="pill bad">${esc(x.kind)}</span> ${esc(x.text.slice(x.kind.length).replace(/^[:\s]+/, ""))}${x.note ? ` <span class="note">(${esc(x.note)})</span>` : ""}</div>`).join("")}${r.c.trap ? `<div class="note small" style="margin-top:4px">Why this case exists: ${esc(r.c.trap)}</div>` : ""}</div>`).join("")}`;
  }
  function tabs() { document.getElementById("bw-tabs").innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button data-r="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join(""); }
  const strip = (rel) => Object.fromEntries(Object.entries(rel).map(([k, v]) => [k, { cause: v.cause, correction: v.correction, op_code: v.op_code }]));
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bw-tabs").onclick = (e) => { const b = e.target.closest ? e.target.closest("button") : e.target; if (!b || !b.dataset.r) return; current = b.dataset.r; tabs();
      if (RELEASES[current]) { render(RELEASES[current]); document.getElementById("bw-ta").value = JSON.stringify(strip(RELEASES[current]), null, 1); }
      else { document.getElementById("bw-ta").value = JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, { cause: "", correction: "", op_code: "" }])), null, 1); document.getElementById("bw-out").innerHTML = '<p class="note">Paste the cause, correction and op code your release drafted for each dictation, then press Check.</p>'; } };
    document.getElementById("bw-go").onclick = () => { try { render(JSON.parse(document.getElementById("bw-ta").value)); document.getElementById("bw-msg").textContent = ""; } catch (e) { document.getElementById("bw-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    tabs(); render(RELEASES[current]); document.getElementById("bw-ta").value = JSON.stringify(strip(RELEASES[current]), null, 1);
  });
})();
