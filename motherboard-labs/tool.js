/* Field service diagnosis test set (demo). A synthetic service manual for one invented machine (a commercial ice
   maker, model 9IM-450), fault reports with controller logs, the correct root cause, procedure section, parts and
   manual page for each, and two synthetic agent releases scored per field. Pages and parts in the answers are
   looked up from the manual table, so the answers and the manual cannot disagree. Everything is invented. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Synthetic manual: section -> page, title, parts the procedure replaces.
  const MANUAL = {
    "3.2": { page: 9, title: "Site water supply check", parts: [] },
    "4.1": { page: 12, title: "Fault code table", parts: [] },
    "5.2": { page: 18, title: "Water inlet valve: test and replace", parts: ["9-1021 inlet valve assembly"] },
    "5.4": { page: 21, title: "Water pump: test and replace", parts: ["9-1102 water pump"] },
    "5.6": { page: 24, title: "Ice thickness probe: clean and adjust", parts: [] },
    "6.1": { page: 27, title: "Air-cooled condenser: clean", parts: [] },
    "6.3": { page: 29, title: "Condenser fan motor: test and replace", parts: ["9-1310 condenser fan motor"] },
    "7.2": { page: 33, title: "Hot gas valve: test coil and replace", parts: ["9-1420 hot gas valve coil"] },
    "7.5": { page: 36, title: "Bin level thermistor: check connector, test, replace", parts: [] },
    "9.2": { page: 44, title: "Descale water system and probe", parts: ["9-7002 descaler, 1 L"] },
  };
  const CODES = { E1: ["Long freeze cycle", "5.4"], E2: ["Long harvest cycle", "7.2"], E3: ["High discharge pressure", "6.3"], E4: ["Water fill timeout", "5.2"], E5: ["Bin sensor out of range", "7.5"] };
  const CAUSES = ["inlet valve coil open", "water supply off", "condenser fan motor failed", "condenser dirty", "scale on thickness probe", "hot gas valve coil failed", "bin thermistor unplugged", "water pump failed"];
  const C = (id, title, tags, code, report, log, cause, sec, why) => ({ id, title, tags, code, report, log, why,
    expected: { root_cause: cause, procedure: "§" + sec, parts: MANUAL[sec].parts.slice(), page: MANUAL[sec].page } });
  const CASES = [
    C("D1", "Fill timeout, supply pressure normal", ["fault code agrees"], "E4", "Unit stopped overnight, no ice. Tech on phone: valve coil reads open (OL) on meter.",
      ["02:10 fill start, inlet 46 psi", "02:13 fill timeout (180 s), level 0%", "02:13 E4 lockout"], "inlet valve coil open", "5.2"),
    C("D2", "Fill timeout, but the building water is off", ["fault code misleads"], "E4", "Kitchen says sinks were dry this morning; plumber was on site.",
      ["06:02 fill start, inlet 0 psi", "06:05 fill timeout (180 s), level 0%", "06:05 E4 lockout", "07:40 inlet 44 psi (manual reading)"], "water supply off", "3.2",
      "The code points at the valve. Sending a valve would be a second truck roll."),
    C("D3", "High pressure, fan not drawing current", ["fault code agrees"], "E3", "Ice slow then unit tripped. Very hot back room.",
      ["14:20 ambient 39 C, discharge 112 C", "14:21 fan current 0.0 A (cmd ON)", "14:26 HP cutout, E3"], "condenser fan motor failed", "6.3"),
    C("D4", "High pressure, fan fine, slow drift for weeks", ["fault code misleads", "trend"], "E3", "Trips every few days since last month. Fan spins.",
      ["wk1 avg discharge 88 C", "wk2 avg discharge 93 C", "wk3 avg discharge 99 C", "wk4 discharge 109 C, fan 1.2 A (normal), E3"], "condenser dirty", "6.1",
      "A gradual rise with a working fan points to airflow through the condenser, not the motor."),
    C("D5", "Long freeze, cycle times creeping up", ["trend"], "E1", "Production down. Hard water site.",
      ["wk1 freeze 14.0 min", "wk2 freeze 15.8 min", "wk3 freeze 18.9 min, pump 0.9 A (normal)", "probe resistance 410 kΩ (dry spec 1-5 MΩ)", "E1 on cycle 2211"], "scale on thickness probe", "9.2",
      "The probe is wet with scale, not broken: descale first, the manual's own fix."),
    C("D6", "Long harvest, valve coil gets no voltage", ["fault code agrees"], "E2", "Ice sheet stays on the evaporator.",
      ["11:00 harvest start", "11:00 HGV cmd ON, coil 0 V at valve, 24 V at board", "11:04 harvest timeout, E2"], "hot gas valve coil failed", "7.2"),
    C("D7", "Bin sensor out of range after cleaning", ["parts trap"], "E5", "Unit cleaned by staff yesterday. Now shows E5.",
      ["09:00 bin temp -40.0 C (open circuit)", "09:00 E5", "note: J7 connector found loose behind panel"], "bin thermistor unplugged", "7.5",
      "An open reading after cleaning is the connector. The thermistor is fine."),
    C("D8", "No fault code, production down by a third", ["no code"], "none", "No error shown, ice cubes small and cloudy.",
      ["pump current 0.1 A (spec 0.8-1.1 A)", "freeze 21 min, no water over evaporator", "no fault code logged"], "water pump failed", "5.4"),
  ];
  const FIELDS = [
    { key: "root_cause", label: "Root cause", type: "label", critical: true },
    { key: "procedure", label: "Procedure section", type: "text" },
    { key: "parts", label: "Parts to send", type: "set", critical: true },
    { key: "page", label: "Manual page cited", type: "num", tol: 0 },
  ];
  const lookup = (c) => (CODES[c.code] ? CODES[c.code][1] : null);
  const copy = () => Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const R1 = copy(), R2 = copy();
  const as = (sec, cause) => ({ root_cause: cause, procedure: "§" + sec, parts: MANUAL[sec].parts.slice(), page: MANUAL[sec].page });
  // v1 trusts the fault code: valve for dry water, fan for a dirty condenser, a new thermistor for a loose plug;
  // it cites the probe page for scale and the code table instead of the pump procedure.
  Object.assign(R1.D2, as("5.2", "inlet valve coil open"));
  Object.assign(R1.D4, as("6.3", "condenser fan motor failed"));
  Object.assign(R1.D7, { parts: ["9-1502 bin thermistor"] });
  Object.assign(R1.D5, { page: 24 });
  Object.assign(R1.D8, { page: 12 });
  // v2 reads the logs past the code, still cites the probe page, and newly adds a fan blade nobody needs.
  Object.assign(R2.D5, { page: 24 });
  Object.assign(R2.D3, { parts: ["9-1310 condenser fan motor", "9-1311 fan blade"] });

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mb-manual").innerHTML = `<div class="tablewrap"><table><tr><th>Section</th><th>Page</th><th>Procedure</th><th>Parts replaced</th></tr>${Object.entries(MANUAL).map(([s, m]) => `<tr><td class="mono">§${s}</td><td class="mono">${m.page}</td><td>${esc(m.title)}</td><td class="small">${m.parts.map(esc).join(", ") || "none"}</td></tr>`).join("")}</table></div>
      <p class="small">Fault codes: ${Object.entries(CODES).map(([k, v]) => `<span class="mono">${k}</span> ${esc(v[0])} → §${v[1]}`).join(" · ")}. Root-cause labels: ${CAUSES.map((x) => `<span class="mono">${esc(x)}</span>`).join(", ")}.</p>`;
    const misled = CASES.filter((c) => lookup(c) !== c.expected.procedure.slice(1)).length;
    document.getElementById("mb-lookup").innerHTML = `Looking up the fault code alone gives the right procedure section in <b>${CASES.length - misled}/${CASES.length}</b> cases; in the other ${misled} the code is missing or points to the wrong procedure. Parts are a separate trap.`;
    ReleaseScorer.mount({
      mount: "mb-scorer", slug: "motherboard-diagnosis", cases: CASES, fields: FIELDS,
      releases: { "Service agent v1 (synthetic)": R1, "Service agent v2 (synthetic)": R2 },
      renderInput: (c) => { const l = lookup(c); const ok = l === c.expected.procedure.slice(1);
        return `<b>${esc(c.title)}</b><div class="mb-log"><div><b>Model 9IM-450</b> · fault ${esc(c.code)}${CODES[c.code] ? ` (${esc(CODES[c.code][0])})` : ""}</div><div class="small">Report: ${esc(c.report)}</div>${c.log.map((x) => `<div>${esc(x)}</div>`).join("")}</div>
        <div class="small">Fault-code lookup alone says: ${l ? `§${l}, p.${MANUAL[l].page}` : "nothing (no code)"} <span class="pill ${ok ? "good" : "warn"}">${ok ? "matches" : "would be wrong"}</span></div>`; },
      criticalLabel: "Wrong cause or wrong parts", criticalNote: "Either one means the technician arrives without what fixes the machine: a second truck roll.",
    });
  });
})();
