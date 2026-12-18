/* BOM upload check test set (demo). Thirteen synthetic design uploads, each a BOM, a placement (pick-and-place) file
   and assembly notes, with 15 errors planted on purpose: MPN and footprint package mismatches, quantities that disagree
   with the designators or the placement file, DNP instructions in the notes that the BOM ignores, ambiguous MPNs and
   obsolete parts. Each error is labelled with the fix an engineer would ask for. The upload checks are real rule code;
   pick a version (or build your own) and it is scored on errors caught, errors missed and false alarms.
   Every part number, manufacturer, board and note is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Synthetic part library: [MPN, package, description, lifecycle, mount, alternate]
  const LIB = [
    ["VLC-R0402-1K", "0402", "Resistor 1 kΩ", "active", "SMT"], ["VLC-R0603-10K", "0603", "Resistor 10 kΩ", "active", "SMT"],
    ["VLC-R0603-4K7", "0603", "Resistor 4.7 kΩ", "active", "SMT"], ["VLC-R0603-100R", "0603", "Resistor 100 Ω", "active", "SMT"],
    ["VLC-R0805-10K", "0805", "Resistor 10 kΩ", "active", "SMT"],
    ["PLM-C0402-100N", "0402", "Capacitor 100 nF", "active", "SMT"], ["PLM-C0603-100N", "0603", "Capacitor 100 nF", "active", "SMT"],
    ["PLM-C0603-1U", "0603", "Capacitor 1 µF", "active", "SMT"], ["PLM-C0603-10U", "0603", "Capacitor 10 µF", "active", "SMT"],
    ["PLM-C0805-10U", "0805", "Capacitor 10 µF", "active", "SMT"], ["PLM-C1206-22U", "1206", "Capacitor 22 µF", "active", "SMT"],
    ["PLM-L0805-4U7", "0805", "Inductor 4.7 µH", "active", "SMT"],
    ["BTK-LED-G0603", "0603", "LED green", "active", "SMT"], ["BTK-LED-R0603", "0603", "LED red", "active", "SMT"],
    ["QV3321-SOT23", "SOT-23", "LDO regulator 3.3 V", "active", "SMT"], ["QV3321-SC70", "SC-70-5", "LDO regulator 3.3 V", "active", "SMT"],
    ["QV7104-SOIC8", "SOIC-8", "Dual op amp", "active", "SMT"], ["QV7104-TSSOP8", "TSSOP-8", "Dual op amp", "active", "SMT"],
    ["QV7105-SOIC8", "SOIC-8", "Precision op amp", "obsolete", "SMT", "QV7105B-SOIC8"], ["QV7105B-SOIC8", "SOIC-8", "Precision op amp", "active", "SMT"],
    ["QV2209-SOT23", "SOT-23", "N-channel MOSFET", "obsolete", "SMT", "QV2209A-SOT23"], ["QV2209A-SOT23", "SOT-23", "N-channel MOSFET", "active", "SMT"],
    ["ZRK-M32-QFN32", "QFN-32", "Microcontroller", "active", "SMT"], ["ZRK-U2B-QFN24", "QFN-24", "USB bridge", "active", "SMT"],
    ["BTK-USBC-16P", "USB-C-16P", "USB-C receptacle", "active", "SMT"],
    ["BTK-HDR-1X04", "HDR-1x04", "Pin header 1×4", "active", "THT"], ["BTK-HDR-2X05", "HDR-2x05", "Pin header 2×5", "active", "THT"],
    ["BTK-TB-2P", "TB-2P", "Terminal block 2-pin", "active", "THT"], ["ZRK-RLY-5V", "RELAY-THT", "Relay 5 V", "active", "THT"],
  ].map(([mpn, pkg, desc, life, mount, alt]) => ({ mpn, pkg, desc, life, mount, alt }));
  const BY_MPN = Object.fromEntries(LIB.map((p) => [p.mpn, p]));

  const expand = (s) => s.split(/\s*,\s*/).flatMap((tok) => { const m = tok.match(/^([A-Z]+)(\d+)-\1?(\d+)$/); if (!m) return [tok]; const out = []; for (let i = +m[2]; i <= +m[3]; i++) out.push(m[1] + i); return out; });
  // Line: [designators, MPN, footprint, options {qty, dnp}]
  const L = (refs, mpn, fp, o = {}) => ({ refs: expand(refs), mpn, fp, qty: o.qty, dnp: !!o.dnp });
  const R0603 = "R_0603_1608Metric", C0603 = "C_0603_1608Metric", QFN32 = "QFN-32-1EP_5x5mm_P0.5mm";

  // Thirteen uploads. tool decides the placement file format; smdOnly means the export left through-hole parts out.
  // mut changes the placement file after it is generated from the BOM (that is how the placement errors are planted).
  // ok explains places a check might flag that are not errors (used to explain false alarms).
  const UPLOADS = [
    { id: "U01", name: "Tidewell sensor node, rev B", tool: "KiCad", smdOnly: true, notes: "Assemble top side only. Fit all parts.",
      bom: [L("C1-C4", "PLM-C0603-100N", C0603), L("C5,C6", "PLM-C0805-10U", C0603), L("R1,R2", "VLC-R0603-10K", R0603), L("R3", "VLC-R0603-4K7", R0603), L("U1", "ZRK-M32-QFN32", QFN32), L("U2", "QV3321-SOT23", "SOT-23-3"), L("J1", "BTK-HDR-1X04", "HDR-1x04_P2.54mm_Vertical")],
      ok: { L7: "J1 is a through-hole header and this KiCad export is SMD only, so it has no XY on purpose.", L6: "SOT-23-3 is the 3-pin SOT-23." } },
    { id: "U02", name: "Brackenfold motor driver, rev A", tool: "Altium", notes: "Two-layer board. No DNP parts.",
      bom: [L("R1-R5", "VLC-R0603-10K", R0603, { qty: 4 }), L("C1,C2", "PLM-C0603-100N", "CAPC1608X90N"), L("C3", "PLM-C1206-22U", "CAPC3216X180N"), L("Q1-Q4", "QV2209A-SOT23", "SOT-23"), L("U1", "ZRK-M32-QFN32", QFN32), L("J1", "BTK-TB-2P", "TB-2P_P5.08mm")],
      ok: { L2: "CAPC1608X90N is the IPC-7351 name for an 0603 (1608 metric) capacitor.", L3: "CAPC3216X180N is the IPC-7351 name for a 1206 (3216 metric) capacitor." } },
    { id: "U03", name: "Orrin LED panel, rev C", tool: "KiCad", smdOnly: true, notes: "LEDs face up. All parts fitted.", mut: { add: ["D12"] },
      bom: [L("D1-D11", "BTK-LED-G0603", "LED_0603_1608Metric"), L("R1-R11", "VLC-R0603-100R", R0603), L("U1", "QV3321-SOT23", "SOT-23"), L("C1,C2", "PLM-C0603-1U", C0603)] },
    { id: "U04", name: "Kestrune USB bridge, rev A", tool: "KiCad", smdOnly: true, notes: "R7, R8: DNP (debug pull-ups, only for bring-up).",
      bom: [L("U1", "ZRK-U2B-QFN24", "QFN-24-1EP_4x4mm_P0.5mm"), L("J1", "BTK-USBC-16P", "USB-C-16P_Receptacle"), L("R1,R2", "VLC-R0402-1K", "R_0402_1005Metric"), L("R5-R8", "VLC-R0603-10K", R0603), L("C1-C3", "PLM-C0402-100N", "C_0402_1005Metric"), L("J2", "BTK-HDR-2X05", "HDR-2x05_P1.27mm_Vertical")],
      ok: { L6: "J2 is a through-hole header and this KiCad export is SMD only." } },
    { id: "U05", name: "Halvery power board, rev D", tool: "Altium", notes: "Input 12 V on J1.",
      bom: [L("U1", "QV3321", "SOT-23-3"), L("C1,C2", "PLM-C0805-10U", "C_0805_2012Metric"), L("L1", "PLM-L0805-4U7", "L_0805_2012Metric"), L("R1,R2", "VLC-R0603-10K", "RESC1608X55N"), L("J1,J2", "BTK-TB-2P", "TB-2P_P5.08mm")],
      ok: { L4: "RESC1608X55N is the IPC-7351 name for an 0603 resistor." } },
    { id: "U06", name: "Pemberly audio front end, rev B", tool: "KiCad", notes: "Wash after reflow.",
      bom: [L("U1,U2", "QV7105-SOIC8", "SOIC-8_3.9x4.9mm_P1.27mm"), L("U3", "QV3321-SOT23", "SOT-23-5"), L("C1-C6", "PLM-C0603-1U", C0603), L("R1-R8", "VLC-R0603-4K7", R0603), L("J1", "BTK-HDR-1X04", "HDR-1x04_P2.54mm_Vertical")] },
    { id: "U07", name: "Corvane IO expander, rev A", tool: "Altium", notes: "R10 is marked DNP in the BOM.", mut: { drop: ["C9"] },
      bom: [L("U1", "ZRK-M32-QFN32", QFN32), L("C1-C9", "PLM-C0603-100N", C0603), L("R10", "VLC-R0603-10K", R0603, { dnp: true }), L("R1-R4", "VLC-R0603-4K7", R0603), L("D1,D2", "BTK-LED-R0603", "LED_0603_1608Metric"), L("J1", "BTK-HDR-2X05", "HDR-2x05_P1.27mm_Vertical")],
      ok: { L3: "R10 is flagged DNP in the BOM and correctly has no XY." } },
    { id: "U08", name: "Dunmere battery monitor, rev C", tool: "Altium", notes: "DNP parts are already flagged in the BOM, but J3 and C30 must be fitted for this build.",
      bom: [L("U1", "ZRK-M32-QFN32", QFN32), L("Q1,Q2", "QV2209-SOT23", "SOT-23"), L("R1-R6", "VLC-R0603-10K", R0603), L("R7", "VLC-R0603-100R", R0603, { dnp: true }), L("C1-C4", "PLM-C0603-100N", C0603), L("C30", "PLM-C1206-22U", "C_1206_3216Metric"), L("J3", "BTK-TB-2P", "TB-2P_P5.08mm")],
      ok: { L6: "The notes say C30 must be fitted.", L7: "The notes say J3 must be fitted.", L4: "R7 is flagged DNP in the BOM and correctly has no XY." } },
    { id: "U09", name: "Ashgrove sensor hub, rev E", tool: "KiCad", smdOnly: true, notes: "Do not populate R12 and R13 on this build.",
      bom: [L("U1", "ZRK-M32-QFN32", QFN32), L("R10-R13", "VLC-R0603-10K", R0603), L("R14,R15", "VLC-R0805-10K", R0603), L("C1-C5", "PLM-C0603-100N", C0603), L("U2", "QV3321-SC70", "SC-70-5")] },
    { id: "U10", name: "Fennick gateway, rev A", tool: "Altium", notes: "Fit all parts. Conformal coat not required.",
      bom: [L("U1", "ZRK-M32-QFN32", QFN32), L("U2", "QV3321-SOT23", "SOT-23-3"), L("R1-R3", "VLC-R0603-10K", "RESC1608X55N"), L("C1-C4", "PLM-C0603-100N", "CAPC1608X90N"), L("C5", "PLM-C0805-10U", "C_0805_2012Metric"), L("J1", "BTK-USBC-16P", "USB-C-16P_Receptacle")],
      ok: { L3: "RESC1608X55N is the IPC-7351 name for an 0603 resistor.", L4: "CAPC1608X90N is the IPC-7351 name for an 0603 capacitor.", L2: "SOT-23-3 is the 3-pin SOT-23." } },
    { id: "U11", name: "Larchmont display carrier, rev B", tool: "KiCad", smdOnly: true, notes: "Top side only.",
      bom: [L("U1", "QV7104", "TSSOP-8_4.4x3mm_P0.65mm"), L("C1-C4", "PLM-C0603-100N", C0603, { qty: 6 }), L("R1,R2", "VLC-R0603-4K7", R0603), L("D1", "BTK-LED-G0603", "LED_0603_1608Metric")] },
    { id: "U12", name: "Wexley motor encoder, rev A", tool: "Altium", notes: "None.", mut: { rename: [["U2", "U3"]] },
      bom: [L("U2", "ZRK-M32-QFN32", QFN32), L("C1-C6", "PLM-C0603-100N", C0603), L("R1-R4", "VLC-R0603-10K", R0603), L("U1", "QV3321-SOT23", "SOT-23"), L("J1", "BTK-HDR-1X04", "HDR-1x04_P2.54mm_Vertical")] },
    { id: "U13", name: "Marrowby relay board, rev B", tool: "Altium", notes: "R20 and R21 are DNP. Relays are soldered directly, no sockets.",
      bom: [L("K1,K2", "ZRK-RLY-5V", "RELAY-THT_SPDT"), L("Q1,Q2", "QV2209A-SOT23", "SOT-23"), L("D1,D2", "BTK-LED-R0603", "LEDC1608X75N"), L("R20,R21", "VLC-R0603-10K", R0603), L("R1-R4", "VLC-R0603-4K7", R0603), L("J1-J3", "BTK-TB-2P", "TB-2P_P5.08mm")],
      ok: { L3: "LEDC1608X75N is the IPC-7351 name for an 0603 LED." } },
  ];

  // The planted errors, each with the fix an engineer would ask the customer for. targets: where a flag counts as catching it.
  const TYPES = { pkg: "MPN and footprint package mismatch", qty: "Quantity disagrees with designators", xy: "BOM and placement file disagree", dnp: "DNP instruction not in the BOM", ambig: "Ambiguous MPN", obsolete: "Obsolete part" };
  const E = (u, type, targets, fix) => ({ u, type, targets, fix });
  const ERRORS = [
    E("U01", "pkg", ["L2"], "C5 and C6 sit on 0603 pads but PLM-C0805-10U is the 0805 part. Ask which is intended: the 0603 10 µF (PLM-C0603-10U) or an 0805 footprint."),
    E("U02", "qty", ["L1"], "The resistor line lists R1 to R5 but says quantity 4. Ask the customer to confirm five resistors and correct the quantity."),
    E("U03", "xy", ["ref:D12"], "The placement file has D12 but the BOM stops at D11. Ask whether the panel has 12 LEDs (add D12, quantity 12) or D12 is a leftover position."),
    E("U04", "dnp", ["L4"], "The notes say R7 and R8 are DNP but the BOM fits all four. Ask to split the line: R5, R6 fitted (quantity 2), R7, R8 marked DNP."),
    E("U05", "ambig", ["L1"], "QV3321 matches two library parts (QV3321-SOT23 and QV3321-SC70). Ask for the full MPN; the SOT-23-3 footprint points to QV3321-SOT23."),
    E("U06", "obsolete", ["L1"], "QV7105-SOIC8 is obsolete in the library. Ask the customer to approve the alternate QV7105B-SOIC8 or to consign parts."),
    E("U06", "pkg", ["L2"], "U3 has a 5-pin SOT-23-5 footprint but QV3321-SOT23 is the 3-pin SOT-23. Ask whether the regulator or the footprint is wrong."),
    E("U07", "xy", ["L2"], "C9 is in the BOM but has no position in the placement file. Ask for a fresh placement export; C9 was probably added after the last one."),
    E("U08", "obsolete", ["L2"], "QV2209-SOT23 is obsolete in the library. Ask the customer to approve QV2209A-SOT23 as the alternate."),
    E("U09", "dnp", ["L2"], "The notes say do not populate R12 and R13 but the BOM fits them. Ask to mark R12, R13 DNP; R10, R11 stay fitted."),
    E("U09", "pkg", ["L3"], "R14 and R15 sit on 0603 pads but VLC-R0805-10K is the 0805 resistor. Ask for the 0603 10 kΩ part (VLC-R0603-10K) or confirm the footprint."),
    E("U11", "ambig", ["L1"], "QV7104 matches the SOIC-8 and the TSSOP-8 version. Ask for the full MPN; the TSSOP-8 footprint points to QV7104-TSSOP8."),
    E("U11", "qty", ["L2"], "The capacitor line says quantity 6 but lists C1 to C4, and the placement file has four. Ask whether two designators are missing or the quantity is wrong."),
    E("U12", "xy", ["L1", "ref:U3"], "The BOM calls the microcontroller U2 but the placement file only has U3 (annotation changed after export). Ask for matching files; do not guess the position."),
    E("U13", "dnp", ["L4"], "The notes say R20 and R21 are DNP but the BOM fits them. Ask to mark both DNP."),
  ];

  // Placement files, generated from the BOM, then changed by mut.
  function placement(u) {
    const r = rng(7919 * (+u.id.slice(1) + 3)); const rows = [];
    u.bom.forEach((ln) => { const part = BY_MPN[ln.mpn] || LIB.find((p) => p.mpn.startsWith(ln.mpn)); if (ln.dnp) return; if (u.smdOnly && part && part.mount === "THT") return;
      ln.refs.forEach((ref) => rows.push({ ref, val: part ? part.desc : ln.mpn, fp: ln.fp, x: +(8 + r() * 84).toFixed(2), y: +(6 + r() * 58).toFixed(2), rot: [0, 90, 180, 270][Math.floor(r() * 4)], side: "top" })); });
    const m = u.mut || {};
    (m.drop || []).forEach((ref) => { const i = rows.findIndex((x) => x.ref === ref); if (i >= 0) rows.splice(i, 1); });
    (m.rename || []).forEach(([a, b]) => rows.forEach((x) => { if (x.ref === a) x.ref = b; }));
    (m.add || []).forEach((ref) => { const like = rows.find((x) => x.ref[0] === ref[0]) || rows[0]; rows.push({ ...like, ref, x: +(8 + r() * 84).toFixed(2), y: +(6 + r() * 58).toFixed(2) }); });
    return rows;
  }
  UPLOADS.forEach((u) => { u.bom.forEach((ln, i) => { ln.line = "L" + (i + 1); if (ln.qty === undefined) ln.qty = ln.refs.length; }); u.xy = placement(u); });
  function placementCsv(u) {
    if (u.tool === "KiCad") return ["Ref,Val,Package,PosX,PosY,Rot,Side"].concat(u.xy.map((p) => [p.ref, `"${p.val}"`, p.fp, p.x.toFixed(4), (-p.y).toFixed(4), p.rot.toFixed(4), p.side].join(","))).join("\n");
    return ["Designator,Footprint,Mid X,Mid Y,Layer,Rotation"].concat(u.xy.map((p) => [p.ref, p.fp, p.x.toFixed(2) + "mm", p.y.toFixed(2) + "mm", "TopLayer", p.rot].join(","))).join("\n");
  }

  // ---------- The upload checks (rule code; settings decide the version) ----------
  const METRIC = { "1005": "0402", "1608": "0603", "2012": "0805", "3216": "1206" }; // metric to imperial chip size codes
  function pkgNormalised(fp) {
    const s = fp.toUpperCase(); let m;
    if ((m = s.match(/^(RESC|CAPC|LEDC|INDC)(\d{4})X/))) return METRIC[m[2]] || s;
    if ((m = s.match(/^(R|C|L|LED|D)_(\d{4})(_|$)/))) return m[2];
    if ((m = s.match(/^SOT-23(-(\d))?(_|$)/))) return !m[2] || m[2] === "3" ? "SOT-23" : "SOT-23-" + m[2];
    if ((m = s.match(/^(SC-70-\d|SOIC-\d+|TSSOP-\d+|QFN-\d+|HDR-\dX\d+|TB-\dP|USB-C-16P|RELAY-THT)/))) return m[1];
    return s;
  }
  const DNP_WORD = /\bDNP\b|do not (fit|populate|place|install)|not fitted/i;
  const REF = /\b([A-Z]{1,2}\d{1,3})(?:-([A-Z]{0,2})(\d{1,3}))?\b/g;
  const refsIn = (txt) => { const out = []; let m; REF.lastIndex = 0; while ((m = REF.exec(txt))) { if (m[3]) { const p = m[1].match(/^([A-Z]+)(\d+)$/); for (let i = +p[2]; i <= +m[3]; i++) out.push(p[1] + i); } else if (m[1] !== "DNP") out.push(m[1]); } return out; };
  function dnpFromNotes(notes, mode) {
    const set = new Set();
    notes.split(/(?<=\.)\s+|\n/).forEach((sent) => {
      if (mode === "loose") { if (DNP_WORD.test(sent)) refsIn(sent).forEach((r) => set.add(r)); return; }
      if (mode === "strict") { const m = sent.match(DNP_WORD); if (!m) return; const after = sent.slice(m.index + m[0].length).split(/\bbut\b|;|\bexcept\b/i)[0]; refsIn(after).forEach((r) => set.add(r)); return; }
      if (mode === "clause") sent.split(/\bbut\b|;|\bexcept\b/i).forEach((cl) => { if (DNP_WORD.test(cl)) refsIn(cl).forEach((r) => set.add(r)); });
    });
    return set;
  }
  function resolve(mpn, ambigCheck) {
    if (BY_MPN[mpn]) return { part: BY_MPN[mpn] };
    const cands = LIB.filter((p) => p.mpn.startsWith(mpn));
    if (!cands.length) return { unknown: true };
    if (ambigCheck && cands.length > 1) return { ambiguous: cands };
    return { part: cands[0] }; // without the ambiguity check, the first prefix match is taken silently
  }
  function runChecks(u, cfg) {
    const flags = []; const F = (type, target, msg) => flags.push({ u: u.id, type, target, msg });
    const xyRefs = new Set(u.xy.map((p) => p.ref)), bomRefs = new Set(u.bom.flatMap((l) => l.refs));
    const dnpNotes = cfg.dnp === "off" ? new Set() : dnpFromNotes(u.notes, cfg.dnp);
    u.bom.forEach((ln) => {
      const res = resolve(ln.mpn, cfg.ambig);
      if (res.unknown) F("unknown", ln.line, `${ln.mpn} is not in the part library`);
      if (res.ambiguous) F("ambig", ln.line, `${ln.mpn} matches ${res.ambiguous.map((p) => p.mpn).join(" and ")}`);
      const part = res.part;
      if (cfg.qty && ln.qty !== ln.refs.length) F("qty", ln.line, `quantity ${ln.qty} but ${ln.refs.length} designators`);
      if (part && cfg.pkg !== "off") {
        const ok = cfg.pkg === "naive" ? ln.fp.toUpperCase().includes(part.pkg.toUpperCase()) : pkgNormalised(ln.fp) === part.pkg.toUpperCase();
        if (!ok) F("pkg", ln.line, `${part.mpn} is ${part.pkg} but the footprint is ${ln.fp}` + (cfg.pkg === "norm" ? ` (${pkgNormalised(ln.fp)})` : ""));
      }
      if (part && cfg.obs && part.life === "obsolete") F("obsolete", ln.line, `${part.mpn} is obsolete; alternate ${part.alt}`);
      if (cfg.xy && !ln.dnp) { const skip = cfg.tht && part && part.mount === "THT"; const miss = skip ? [] : ln.refs.filter((r) => !xyRefs.has(r)); if (miss.length) F("xy", ln.line, `no placement for ${miss.join(", ")}`); }
      if (!ln.dnp) { const hit = ln.refs.filter((r) => dnpNotes.has(r)); if (hit.length) F("dnp", ln.line, `notes say ${hit.join(", ")} DNP but the BOM fits ${hit.length > 1 ? "them" : "it"}`); }
    });
    if (cfg.xy) u.xy.forEach((p) => { if (!bomRefs.has(p.ref)) F("xy", "ref:" + p.ref, `${p.ref} is in the placement file but not in the BOM`); });
    return flags;
  }
  // Score: an error is caught when a flag of its type lands on one of its targets. A flag on an error's target with another
  // type counts as "right place, wrong reason" when the error is otherwise missed. Every other flag is a false alarm.
  function score(cfg) {
    const flags = UPLOADS.flatMap((u) => runChecks(u, cfg));
    const errs = ERRORS.map((e) => {
      const hits = flags.filter((f) => f.u === e.u && f.type === e.type && e.targets.includes(f.target));
      const near = hits.length ? [] : flags.filter((f) => f.u === e.u && e.targets.includes(f.target));
      return { ...e, hits, near, status: hits.length ? "caught" : near.length ? "wrong" : "missed" };
    });
    flags.forEach((f) => {
      if (errs.some((e) => e.hits.includes(f))) f.kind = "hit";
      else if (errs.some((e) => e.near.includes(f))) f.kind = "wrong";
      else { f.kind = "fa"; const u = UPLOADS.find((x) => x.id === f.u); f.why = (u.ok || {})[f.target] || "No planted error here."; }
    });
    const byType = Object.keys(TYPES).map((t) => { const xs = errs.filter((e) => e.type === t); return { t, n: xs.length, caught: xs.filter((e) => e.status === "caught").length }; });
    return { flags, errs, byType, caught: errs.filter((e) => e.status === "caught").length, missed: errs.filter((e) => e.status !== "caught").length, wrong: errs.filter((e) => e.status === "wrong").length, fa: flags.filter((f) => f.kind === "fa").length, n: errs.length };
  }

  const VERSIONS = {
    "Upload checks v1": { qty: true, xy: true, tht: false, pkg: "naive", ambig: false, obs: false, dnp: "off" },
    "Upload checks v2": { qty: true, xy: true, tht: true, pkg: "norm", ambig: true, obs: true, dnp: "loose" },
  };
  let cur = "Upload checks v2", cfg = { ...VERSIONS[cur] }, showPlanted = false;
  const $ = (id) => document.getElementById(id);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

  function drawControls() {
    $("ch-tabs").innerHTML = Object.keys(VERSIONS).concat(["Custom"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-v="${esc(n)}">${esc(n)}</button>`).join("");
    $("ch-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; if (VERSIONS[cur]) cfg = { ...VERSIONS[cur] }; drawControls(); render(); }));
    const ck = (k, label) => `<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="${k}" ${cfg[k] ? "checked" : ""}> ${label}</label>`;
    const sel = (k, label, opts) => `<label class="small">${label} <select data-k="${k}">${opts.map(([v, t]) => `<option value="${v}" ${cfg[k] === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
    $("ch-rules").innerHTML = `<div class="grid3">${ck("qty", "Quantity matches designator count")}${ck("xy", "BOM and placement file agree")}${ck("tht", "Through-hole parts may be missing from the placement file")}${ck("ambig", "Flag MPNs that match more than one part")}${ck("obs", "Flag obsolete parts")}<span></span>
      ${sel("pkg", "Package check", [["off", "off"], ["naive", "footprint name contains the package"], ["norm", "normalise footprint names first"]])}
      ${sel("dnp", "DNP from assembly notes", [["off", "off"], ["loose", "loose: every designator in a DNP sentence"], ["strict", "strict: designators after the DNP words"], ["clause", "clause: designators in the DNP clause"]])}</div>`;
    $("ch-rules").querySelectorAll("[data-k]").forEach((el) => (el.oninput = () => { cfg[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; cur = Object.keys(VERSIONS).find((n) => JSON.stringify(VERSIONS[n]) === JSON.stringify(cfg)) || "Custom"; drawControls(); render(); }));
  }
  const pill = (st) => st === "caught" ? '<span class="pill good">caught</span>' : st === "wrong" ? '<span class="pill warn">right place, wrong reason</span>' : '<span class="pill bad">missed</span>';
  function render() {
    const s = score(cfg), base = cur === "Upload checks v1" ? null : score(VERSIONS["Upload checks v1"]);
    const delta = base ? `<div class="note">v1: ${base.caught} caught, ${base.fa} false alarms</div>` : "";
    $("ch-stats").innerHTML = `<div class="card"><div class="label">Errors caught</div><div class="stat">${s.caught}/${s.n} <small>${pct(s.caught, s.n)}%</small></div>${delta}</div>
      <div class="card"><div class="label">Errors missed</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</div><div class="note">${s.wrong ? `${s.wrong} of them flagged on the right line for the wrong reason.` : (s.missed ? "Each one reaches kitting unflagged." : "Nothing planted gets past the checks.")}</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat" style="color:${s.fa ? "var(--warn)" : "var(--good)"}">${s.fa}</div><div class="note">Flags on correct files: each one is an engineer asked a needless question.</div></div>`;
    $("ch-types").innerHTML = s.byType.map((b) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(TYPES[b.t])}</span><span class="mono">${b.caught}/${b.n}</span></div><div class="bar"><span style="width:${pct(b.caught, b.n)}%;background:${b.caught === b.n ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("");
    const fas = s.flags.filter((f) => f.kind === "fa");
    $("ch-fa").innerHTML = fas.length ? fas.map((f) => `<div class="small" style="margin:6px 0"><span class="pill warn">${esc(f.u)} ${esc(f.target)}</span> ${esc(f.msg)}<div class="note">${esc(f.why)}</div></div>`).join("") : '<div class="small"><span class="pill good">none</span> No flags on correct files.</div>';
    $("ch-errs").innerHTML = `<table><tr><th>Upload</th><th>Where</th><th>Planted error</th><th>Fix an engineer would ask for</th><th>This version</th></tr>${s.errs.map((e) => {
      const u = UPLOADS.find((x) => x.id === e.u); const where = e.targets.map((t) => t.startsWith("ref:") ? "placement " + t.slice(4) : "BOM " + t + " (" + u.bom.find((l) => l.line === t).refs.join(", ") + ")").join(" / ");
      const said = (e.hits[0] || e.near[0]); return `<tr><td class="small"><b>${esc(e.u)}</b><br>${esc(u.name)}</td><td class="small mono">${esc(where)}</td><td class="small">${esc(TYPES[e.type])}</td><td class="small">${esc(e.fix)}</td><td class="small">${pill(e.status)}${said ? `<div class="note">${esc(said.msg)}</div>` : ""}</td></tr>`; }).join("")}</table>`;
    renderUpload(s);
  }
  function renderUpload(s) {
    s = s || score(cfg);
    const u = UPLOADS.find((x) => x.id === $("ch-up").value) || UPLOADS[0];
    const flags = s.flags.filter((f) => f.u === u.id), errs = ERRORS.filter((e) => e.u === u.id);
    const cell = (t) => flags.filter((f) => f.target === t).map((f) => `<div><span class="pill ${f.kind === "fa" ? "warn" : "info"}">${esc(f.type)}</span> <span class="small">${esc(f.msg)}</span></div>`).join("") + (showPlanted ? errs.filter((e) => e.targets.includes(t)).map((e) => `<div><span class="pill bad">planted</span> <span class="small">${esc(e.fix)}</span></div>`).join("") : "");
    const orphans = [...new Set(flags.filter((f) => f.target.startsWith("ref:")).map((f) => f.target).concat(showPlanted ? errs.flatMap((e) => e.targets.filter((t) => t.startsWith("ref:"))) : []))];
    $("ch-bom").innerHTML = `<table><tr><th>Line</th><th>Designators</th><th>Qty</th><th>MPN</th><th>Footprint</th><th>DNP</th><th>Flags</th></tr>${u.bom.map((l) => `<tr><td class="mono small">${l.line}</td><td class="small">${esc(l.refs.join(", "))}</td><td class="mono">${l.qty}</td><td class="mono small">${esc(l.mpn)}</td><td class="mono small">${esc(l.fp)}</td><td class="small">${l.dnp ? "DNP" : ""}</td><td>${cell(l.line)}</td></tr>`).join("")}${orphans.map((t) => `<tr><td class="mono small">placement</td><td class="small">${esc(t.slice(4))}</td><td></td><td></td><td></td><td></td><td>${cell(t)}</td></tr>`).join("")}</table>`;
    $("ch-meta").innerHTML = `<b>${esc(u.name)}</b> · ${esc(u.tool)} export${u.smdOnly ? " (placement file: SMD parts only)" : " (placement file: all fitted parts)"} · ${u.xy.length} placements · ${flags.length} flag${flags.length === 1 ? "" : "s"} from ${esc(cur)}<div class="small" style="margin-top:6px"><span class="label">Assembly notes</span> ${esc(u.notes)}</div>`;
    $("ch-xy").textContent = placementCsv(u);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("ch-up").innerHTML = UPLOADS.map((u) => `<option value="${u.id}">${u.id} · ${esc(u.name)}${ERRORS.some((e) => e.u === u.id) ? "" : " (no planted errors)"}</option>`).join("");
    $("ch-up").oninput = () => renderUpload();
    $("ch-planted").oninput = (e) => { showPlanted = e.target.checked; renderUpload(); };
    $("ch-dl").onclick = () => { const data = { library: LIB, uploads: UPLOADS.map((u) => ({ id: u.id, name: u.name, tool: u.tool, notes: u.notes, bom: u.bom.map(({ line, refs, qty, mpn, fp, dnp }) => ({ line, designators: refs, qty, mpn, footprint: fp, dnp })), placement: placementCsv(u) })), errors: ERRORS };
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); a.download = "bom-upload-check-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    drawControls(); render();
  });
})();
