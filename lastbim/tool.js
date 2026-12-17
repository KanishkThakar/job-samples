/* IFC validation test set (demo). Four small IFC4 models written as STEP text with errors seeded on purpose, an
   information requirements catalogue with phases, a reference validator that parses the STEP text, and a scorer that
   counts missed errors and false alarms for each validator release. Models, catalogue and classification codes are
   invented; standard IFC4 entity and property set names are used as they are. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const R = rng(7719), B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  const gid = () => Array.from({ length: 22 }, (_, i) => B64[Math.floor(R() * (i ? 64 : 4))]).join("");

  // ---------- Information requirements catalogue (synthetic project catalogue) ----------
  const NUM = ["IFCREAL", "IFCTHERMALTRANSMITTANCEMEASURE"], FIRE = ["EI30", "EI60", "EI90", "none"];
  const CAT = "BKX-2025";
  const REQS = [
    { id: "R1", cls: "IFCDOOR", pset: "Pset_DoorCommon", prop: "FireRating", type: ["IFCLABEL"], allowed: FIRE, phases: ["Construction"] },
    { id: "R2", cls: "IFCDOOR", pset: "Pset_DoorCommon", prop: "IsExternal", type: ["IFCBOOLEAN"], phases: ["Design", "Construction"] },
    { id: "R3", cls: "IFCWALL", pset: "Pset_WallCommon", prop: "LoadBearing", type: ["IFCBOOLEAN"], phases: ["Design", "Construction"] },
    { id: "R4", cls: "IFCWALL", pset: "Pset_WallCommon", prop: "IsExternal", type: ["IFCBOOLEAN"], phases: ["Design", "Construction"] },
    { id: "R5", cls: "IFCWALL", pset: "Pset_WallCommon", prop: "ThermalTransmittance", type: NUM, range: [0.1, 0.35], when: "IsExternal = true", phases: ["Construction"] },
    { id: "R6", cls: "IFCWALL", pset: "Pset_WallCommon", prop: "FireRating", type: ["IFCLABEL"], allowed: FIRE, phases: ["Construction"] },
    { id: "R7", cls: "IFCWINDOW", pset: "Pset_WindowCommon", prop: "ThermalTransmittance", type: NUM, range: [0.5, 1.3], phases: ["Construction"] },
    { id: "R8", cls: "IFCSLAB", pset: "PX_Structure", prop: "ConcreteGrade", type: ["IFCLABEL"], allowed: ["C25/30", "C30/37", "C35/45"], phases: ["Construction"] },
    { id: "R9", cls: "*", classification: true, phases: ["Design", "Construction"] },
    { id: "R10", cls: "*", pset: "PX_Location", prop: "Level", type: ["IFCLABEL"], sameAsStorey: true, phases: ["Design", "Construction"] },
  ];
  const CODES = { IFCWALL: (ext) => (ext ? ["BKX-21.1"] : ["BKX-21.2"]), IFCDOOR: (ext) => (ext ? ["BKX-23.1"] : ["BKX-23.2"]), IFCWINDOW: () => ["BKX-23.1"], IFCSLAB: () => ["BKX-25"] };
  const CODE_NAMES = { "BKX-21.1": "External wall", "BKX-21.2": "Internal wall", "BKX-23.1": "External opening", "BKX-23.2": "Internal door", "BKX-25": "Slab", "OKL-4410": "Door leaf" };

  // ---------- Models: correct elements, then seeded errors ----------
  const L = (v) => ["IFCLABEL", `'${v}'`], Bo = (v) => ["IFCBOOLEAN", v ? ".T." : ".F."], U = (v) => ["IFCTHERMALTRANSMITTANCEMEASURE", String(v)];
  const wall = (tag, storey, ext, extra) => ({ tag, cls: "IFCWALL", name: (ext ? "Basic Wall: EXT-300" : "Basic Wall: INT-125") + " " + tag, storey, ext,
    psets: { Pset_WallCommon: { LoadBearing: Bo(ext), IsExternal: Bo(ext), FireRating: L(ext ? "EI90" : "EI30"), ...(ext ? { ThermalTransmittance: U(0.22) } : {}) }, PX_Location: { Level: L(storey) } }, code: [CAT, CODES.IFCWALL(ext)[0]], ...extra });
  const door = (tag, storey, ext, fire) => ({ tag, cls: "IFCDOOR", name: "Single Flush 0900x2100 " + tag, storey, ext, psets: { Pset_DoorCommon: { FireRating: L(fire), IsExternal: Bo(ext) }, PX_Location: { Level: L(storey) } }, code: [CAT, CODES.IFCDOOR(ext)[0]] });
  const win = (tag, storey, u) => ({ tag, cls: "IFCWINDOW", name: "Casement 1200x1400 " + tag, storey, psets: { Pset_WindowCommon: { ThermalTransmittance: U(u) }, PX_Location: { Level: L(storey) } }, code: [CAT, "BKX-23.1"] });
  const slab = (tag, storey, grade) => ({ tag, cls: "IFCSLAB", name: "Floor: RC-250 " + tag, storey, psets: { PX_Structure: { ConcreteGrade: L(grade) }, PX_Location: { Level: L(storey) } }, code: [CAT, "BKX-25"] });
  const MODELS = [
    { id: "M1", title: "Office block A, levels 00 and 01", storeys: ["00 Ground floor", "01 First floor"], els: [wall("W-101", "00 Ground floor", true), wall("W-102", "00 Ground floor", false), door("D-101", "00 Ground floor", false, "EI30"), door("D-102", "00 Ground floor", true, "none"), win("WI-101", "01 First floor", 1.1), slab("S-101", "01 First floor", "C30/37"), wall("W-111", "01 First floor", true)] },
    { id: "M2", title: "Office block A, levels 02 and 03", storeys: ["02 Second floor", "03 Third floor"], els: [wall("W-201", "02 Second floor", true), wall("W-202", "02 Second floor", false), door("D-201", "02 Second floor", false, "EI30"), win("WI-201", "03 Third floor", 0.9), door("D-202", "02 Second floor", false, "EI60"), slab("S-201", "03 Third floor", "C35/45")] },
    { id: "M3", title: "Plant room annex", storeys: ["-1 Basement", "00 Ground floor"], els: [wall("W-301", "-1 Basement", true), wall("W-302", "-1 Basement", false), door("D-301", "00 Ground floor", true, "EI60"), slab("S-301", "00 Ground floor", "C30/37"), win("WI-301", "00 Ground floor", 1.0), wall("W-303", "00 Ground floor", false)] },
    { id: "M4", title: "Residential block B", storeys: ["00 Ground floor", "01 First floor", "02 Second floor"], els: [wall("W-401", "00 Ground floor", true), wall("W-402", "01 First floor", false), door("D-401", "01 First floor", false, "EI60"), win("WI-401", "02 Second floor", 1.2), slab("S-401", "01 First floor", "C25/30"), door("D-402", "02 Second floor", false, "EI30"), wall("W-403", "02 Second floor", true)] },
  ];
  const el = (m, t) => MODELS.find((x) => x.id === m).els.find((e) => e.tag === t);
  const SEEDS = [];   // the answer key, written by hand next to each change
  const seed = (m, t, req, kind, fn, note) => { fn(el(m, t)); SEEDS.push({ model: m, element: t, req, kind, note }); };
  seed("M1", "D-101", "R1", "missing property", (e) => delete e.psets.Pset_DoorCommon.FireRating, "No FireRating on a door");
  seed("M1", "W-111", "R5", "wrong data type", (e) => (e.psets.Pset_WallCommon.ThermalTransmittance = ["IFCLABEL", "'0.24'"]), "U-value written as text '0.24'");
  seed("M1", "S-101", "R8", "value not allowed", (e) => (e.psets.PX_Structure.ConcreteGrade = L("C20/25")), "C20/25 is not on the list");
  seed("M2", "W-201", "R5", "value out of range", (e) => (e.psets.Pset_WallCommon.ThermalTransmittance = U(0.62)), "U-value 0.62 above 0.35");
  seed("M2", "W-202", "R6", "value not allowed", (e) => (e.psets.Pset_WallCommon.FireRating = L("F90")), "F90 is from another rating system");
  seed("M2", "D-201", "R9", "wrong classification", (e) => (e.code = ["OKL", "OKL-4410"]), "Code from the wrong catalogue");
  seed("M2", "D-202", "R10", "wrong storey", (e) => (e.psets.PX_Location.Level = L("03 Third floor")), "Contained in 02, says 03");
  seed("M3", "W-301", "R4", "missing property", (e) => delete e.psets.Pset_WallCommon.IsExternal, "No IsExternal on a wall");
  seed("M3", "W-302", "R3", "wrong data type", (e) => (e.psets.Pset_WallCommon.LoadBearing = ["IFCLABEL", "'yes'"]), "Boolean written as the text 'yes'");
  seed("M3", "D-301", "R9", "wrong classification", (e) => (e.code = [CAT, "BKX-23.2"]), "Internal door code on an external door");
  seed("M3", "S-301", "R8", "missing property", (e) => delete e.psets.PX_Structure, "Property set PX_Structure missing");
  seed("M3", "WI-301", "R7", "value out of range", (e) => (e.psets.Pset_WindowCommon.ThermalTransmittance = U(1.6)), "U-value 1.6 above 1.3");
  seed("M4", "D-401", "R1", "value not allowed", (e) => (e.psets.Pset_DoorCommon.FireRating = L("EI 60")), "'EI 60' with a space is not 'EI60'");
  seed("M4", "WI-401", "R10", "wrong storey", (e) => (e.psets.PX_Location.Level = L("01 First floor")), "Contained in 02, says 01");
  seed("M4", "D-402", "R1", "missing property", (e) => delete e.psets.Pset_DoorCommon, "Whole Pset_DoorCommon missing");
  SEEDS.push({ model: "M4", element: "D-402", req: "R2", kind: "missing property", note: "Whole Pset_DoorCommon missing" });
  seed("M4", "W-403", "R9", "wrong classification", (e) => (e.code = [CAT, "BKX-21.2"]), "Internal wall code on an external wall");
  // Traps that are not errors: internal walls without a U-value, door FireRating 'none', window U-value as IFCREAL.
  el("M2", "WI-201").psets.Pset_WindowCommon.ThermalTransmittance = ["IFCREAL", "0.9"];

  // ---------- Write each model as IFC4 STEP text ----------
  function toIfc(m) {
    let n = 0; const lines = [], id = () => ++n, put = (s) => { const k = id(); lines.push(`#${k}=${s};`); return k; };
    put(`IFCPROJECT('${gid()}',$,'${m.title}',$,$,$,$,$,$)`);
    const st = Object.fromEntries(m.storeys.map((s, i) => [s, put(`IFCBUILDINGSTOREY('${gid()}',$,'${s}',$,$,$,$,$,.ELEMENT.,${(i * 3.5).toFixed(1)})`)]));
    const cls = {}; const catOf = (c) => (cls[c] = cls[c] || put(`IFCCLASSIFICATION('Synthetic',$,$,'${c}',$,$,$)`));
    const byStorey = {};
    for (const e of m.els) {
      const args = e.cls === "IFCDOOR" ? `2.1,0.9,.DOOR.,$,$` : e.cls === "IFCWINDOW" ? `1.4,1.2,.WINDOW.,$,$` : e.cls === "IFCSLAB" ? `.FLOOR.` : `.STANDARD.`;
      const k = put(`${e.cls}('${gid()}',$,'${e.name}',$,$,$,$,'${e.tag}',${args})`);
      (byStorey[e.storey] = byStorey[e.storey] || []).push(k);
      for (const [ps, props] of Object.entries(e.psets)) {
        const pk = Object.entries(props).map(([p, [t, v]]) => put(`IFCPROPERTYSINGLEVALUE('${p}',$,${t}(${v}),$)`));
        const s = put(`IFCPROPERTYSET('${gid()}',$,'${ps}',$,(${pk.map((x) => "#" + x).join(",")}))`);
        put(`IFCRELDEFINESBYPROPERTIES('${gid()}',$,$,$,(#${k}),#${s})`);
      }
      const ref = put(`IFCCLASSIFICATIONREFERENCE($,'${e.code[1]}','${CODE_NAMES[e.code[1]] || ""}',#${catOf(e.code[0])},$,$)`);
      put(`IFCRELASSOCIATESCLASSIFICATION('${gid()}',$,$,$,(#${k}),#${ref})`);
    }
    for (const [s, ks] of Object.entries(byStorey)) put(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${gid()}',$,$,$,(${ks.map((x) => "#" + x).join(",")}),#${st[s]})`);
    return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');\nFILE_NAME('${m.id.toLowerCase()}.ifc','2026-01-01T00:00:00',(''),(''),'','','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${lines.join("\n")}\nENDSEC;\nEND-ISO-10303-21;`;
  }
  const IFC = Object.fromEntries(MODELS.map((m) => [m.id, toIfc(m)]));

  // ---------- STEP reader (only what this test set needs) ----------
  function parseArgs(s) {
    let i = 0;
    function val() {
      while (s[i] === " ") i++;
      if (s[i] === "'") { let j = i + 1, out = ""; while (j < s.length) { if (s[j] === "'" && s[j + 1] === "'") { out += "'"; j += 2; continue; } if (s[j] === "'") break; out += s[j++]; } i = j + 1; return { str: out }; }
      if (s[i] === "(") { i++; const xs = []; while (s[i] !== ")") { xs.push(val()); if (s[i] === ",") i++; } i++; return xs; }
      if (s[i] === "#") { const m = s.slice(i).match(/^#(\d+)/); i += m[0].length; return { ref: +m[1] }; }
      if (s[i] === "$") { i++; return null; }
      if (s[i] === ".") { const m = s.slice(i).match(/^\.([A-Z_]+)\./); i += m[0].length; return { enum: m[1] }; }
      const m = s.slice(i).match(/^[A-Z0-9_]+(?=\()/);
      if (m) { i += m[0].length + 1; const inner = val(); i++; return { typed: m[0], v: inner }; }
      const n = s.slice(i).match(/^-?[\d.]+(E-?\d+)?/); i += n[0].length; return { num: +n[0] };
    }
    const out = []; while (i < s.length) { out.push(val()); while (s[i] === " ") i++; if (s[i] === ",") i++; else break; } return out;
  }
  function readStep(text) {
    const E = {}; const re = /#(\d+)\s*=\s*([A-Z0-9_]+)\((.*)\);/g; let m;
    while ((m = re.exec(text))) E[+m[1]] = { type: m[2], args: parseArgs(m[3]) };
    return E;
  }

  // ---------- Validator (the reference uses the strict settings; releases change flags) ----------
  const REF_FLAGS = { phaseAware: true, strictTypes: true, conditional: true, otherCatalogues: "flag" };
  function validate(text, phase, F) {
    const E = readStep(text), out = [], add = (tag, req, why) => out.push({ element: tag, req, why });
    const elems = Object.entries(E).filter(([, e]) => ["IFCWALL", "IFCDOOR", "IFCWINDOW", "IFCSLAB"].includes(e.type));
    const rels = Object.values(E);
    for (const [k, e] of elems) {
      const tag = e.args[7].str, ps = {};
      rels.filter((r) => r.type === "IFCRELDEFINESBYPROPERTIES" && r.args[4].some((x) => x.ref === +k)).forEach((r) => { const set = E[r.args[5].ref]; ps[set.args[2].str] = Object.fromEntries(set.args[4].map((x) => { const p = E[x.ref]; return [p.args[0].str, p.args[2]]; })); });
      const cont = rels.find((r) => r.type === "IFCRELCONTAINEDINSPATIALSTRUCTURE" && r.args[4].some((x) => x.ref === +k));
      const storey = cont ? E[cont.args[5].ref].args[2].str : null;
      const assoc = rels.find((r) => r.type === "IFCRELASSOCIATESCLASSIFICATION" && r.args[4].some((x) => x.ref === +k));
      const ref = assoc ? E[assoc.args[5].ref] : null, code = ref ? ref.args[1].str : null, source = ref ? E[ref.args[3].ref].args[3].str : null;
      const getv = (p, n) => (ps[p] || {})[n];
      const isTrue = (v) => v && v.typed === "IFCBOOLEAN" && v.v.enum === "T";
      for (const q of REQS) {
        if (q.cls !== "*" && q.cls !== e.type) continue;
        if (F.phaseAware && !q.phases.includes(phase)) continue;
        if (q.classification) {
          if (!code) { add(tag, q.id, "no classification"); continue; }
          if (source !== CAT) { if (F.otherCatalogues === "flag") add(tag, q.id, `code ${code} is from ${source}, not ${CAT}`); continue; }
          const ie = getv(e.type === "IFCWALL" ? "Pset_WallCommon" : "Pset_DoorCommon", "IsExternal"), ext = isTrue(ie);
          const ok = ie || !["IFCWALL", "IFCDOOR"].includes(e.type) ? CODES[e.type](ext) : CODES[e.type](true).concat(CODES[e.type](false));   // IsExternal unknown: either code fits
          if (!ok.includes(code)) add(tag, q.id, `code ${code} does not fit ${e.type}${["IFCWALL", "IFCDOOR"].includes(e.type) ? (ext ? " (external)" : " (internal)") : ""}; expected ${ok.join(" or ")}`);
          continue;
        }
        if (q.when && F.conditional) { const ie = getv("Pset_WallCommon", "IsExternal"); if (!ie || !isTrue(ie)) continue; }   // not applicable, or IsExternal itself is missing (reported under R4)
        const v = getv(q.pset, q.prop);
        if (!v) { add(tag, q.id, `${q.pset}.${q.prop} missing`); continue; }
        const raw = v.v && (v.v.str !== undefined ? v.v.str : v.v.num !== undefined ? v.v.num : v.v.enum);
        let typeOk = q.type.includes(v.typed);
        if (!typeOk && !F.strictTypes) typeOk = (q.type.includes("IFCBOOLEAN") && /^(yes|no|true|false)$/i.test(raw)) || (q.type.some((t) => NUM.includes(t)) && !isNaN(parseFloat(raw)));
        if (!typeOk) { add(tag, q.id, `${q.prop} is ${v.typed}, expected ${q.type.join(" or ")}`); continue; }
        if (q.allowed && !q.allowed.includes(String(raw))) add(tag, q.id, `${q.prop} '${raw}' is not one of ${q.allowed.join(", ")}`);
        if (q.range) { const x = parseFloat(raw); if (!(x >= q.range[0] && x <= q.range[1])) add(tag, q.id, `${q.prop} ${x} outside ${q.range[0]} to ${q.range[1]}`); }
        if (q.sameAsStorey && raw !== storey) add(tag, q.id, `Level '${raw}' but contained in storey '${storey}'`);
      }
    }
    return out;
  }
  const RELEASES = {
    "Validator 1.0 (synthetic)": { phaseAware: false, strictTypes: false, conditional: false, otherCatalogues: "flag" },
    "Validator 1.1 (synthetic)": { phaseAware: true, strictTypes: true, conditional: true, otherCatalogues: "skip" },
  };
  const runRelease = (flags, phase) => MODELS.flatMap((m) => validate(IFC[m.id], phase, flags).map((f) => ({ model: m.id, ...f })));
  const gold = (phase) => SEEDS.filter((s) => REQS.find((q) => q.id === s.req).phases.includes(phase));
  const key = (f) => `${f.model}|${f.element}|${f.req}`;
  function score(findings, phase) {
    const G = gold(phase), gk = new Map(G.map((g) => [key(g), g])), fk = new Map(); findings.forEach((f) => fk.set(key(f), f));
    const caught = G.filter((g) => fk.has(key(g))), missed = G.filter((g) => !fk.has(key(g))), fa = [...fk.values()].filter((f) => !gk.has(key(f)));
    const kinds = {}; G.forEach((g) => { const k = (kinds[g.kind] = kinds[g.kind] || { n: 0, caught: 0 }); k.n++; if (fk.has(key(g))) k.caught++; });
    return { G, caught, missed, fa, kinds };
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let rel = Object.keys(RELEASES)[1];
  function render() {
    const phase = $("lb-phase").value, names = Object.keys(RELEASES);
    let findings;
    if (rel === "__own") { try { findings = JSON.parse($("lb-ta").value); $("lb-msg").textContent = ""; } catch (e) { $("lb-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; } }
    else { findings = runRelease(RELEASES[rel], phase); $("lb-ta").value = JSON.stringify(findings.map(({ model, element, req }) => ({ model, element, req })), null, 1); }
    const s = score(findings, phase), base = rel !== names[0] ? score(runRelease(RELEASES[names[0]], phase), phase) : null;
    const refCheck = score(runRelease(REF_FLAGS, phase), phase);
    const newlyMissed = base ? s.missed.filter((g) => !base.missed.includes(g)) : [];
    $("lb-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Seeded errors caught</div><div class="stat">${s.caught.length}/${s.G.length}</div><div class="note">${phase} phase</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat" style="color:${s.fa.length ? "var(--bad)" : "var(--good)"}">${s.fa.length}</div><div class="note">Findings on requirements that are met or do not apply.</div></div>
      <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Reference validator"}</div>${base ? `<div class="stat">${newlyMissed.length ? `<span style="color:var(--bad)">${newlyMissed.length} newly missed</span>` : "0 newly missed"}</div><div class="note">${base.fa.length - s.fa.length} fewer false alarms</div>` : `<div class="note">The strict reference reads the same STEP text and finds ${refCheck.caught.length} of ${refCheck.G.length} seeded errors with ${refCheck.fa.length} false alarms, so the answer key and the files agree.</div>`}</div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Caught by error type</div>${Object.entries(s.kinds).map(([k, v]) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(k)}</span><span class="mono">${v.caught}/${v.n}</span></div><div class="bar"><span style="width:${Math.round((100 * v.caught) / v.n)}%;background:${v.caught === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>
      <div class="card"><div class="label">Missed errors</div>${s.missed.map((g) => `<div class="small"><span class="pill bad">missed</span> ${g.model} · ${g.element} · ${g.req} · ${esc(g.note)}${newlyMissed.includes(g) ? ' <span class="pill bad">newly missed</span>' : ""}</div>`).join("") || '<span class="pill good">none</span>'}
      <div class="label" style="margin-top:12px">False alarms</div>${s.fa.map((f) => `<div class="small"><span class="pill warn">false alarm</span> ${esc(f.model)} · ${esc(f.element)} · ${esc(f.req)}${f.why ? " · " + esc(f.why) : ""}</div>`).join("") || '<span class="pill good">none</span>'}</div></div>`;
    drawModel(findings, phase);
  }
  function drawModel(findings, phase) {
    const m = MODELS.find((x) => x.id === $("lb-model").value), G = gold(phase).filter((g) => g.model === m.id), F = findings.filter((f) => f.model === m.id);
    $("lb-els").innerHTML = `<div class="tablewrap"><table><tr><th>Element</th><th>Storey</th><th>Seeded errors (${phase})</th><th>This release reports</th></tr>${m.els.map((e) => { const g = G.filter((x) => x.element === e.tag), f = F.filter((x) => x.element === e.tag);
      return `<tr><td><b>${e.tag}</b> <span class="note small">${e.cls}</span></td><td class="small">${esc(e.storey)}</td><td class="small">${g.map((x) => `${x.req} ${esc(x.kind)}`).join("<br>") || '<span class="note">none</span>'}</td><td class="small">${f.map((x) => `<span class="pill ${g.some((y) => y.req === x.req) ? "good" : "warn"}">${esc(x.req)}</span> ${esc(x.why || "")}`).join("<br>")}${g.filter((y) => !f.some((x) => x.req === y.req)).map((y) => `<span class="pill bad">${y.req} missed</span>`).join(" ")}</td></tr>`; }).join("")}</table></div>`;
    $("lb-ifc").textContent = IFC[m.id];
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("lb-cat").innerHTML = `<div class="tablewrap"><table><tr><th>Id</th><th>Applies to</th><th>Requirement</th><th>Phases</th></tr>${REQS.map((q) => `<tr><td>${q.id}</td><td class="small">${q.cls === "*" ? "all elements" : q.cls}</td><td class="small">${q.classification ? `Classified in ${CAT} with the code for its type (walls 21.1 external / 21.2 internal, doors 23.1 / 23.2, windows 23.1, slabs 25)` : `<code>${q.pset}.${q.prop}</code> as ${q.type.join(" or ")}${q.allowed ? `, one of ${q.allowed.join(", ")}` : ""}${q.range ? `, ${q.range[0]} to ${q.range[1]} W/(m²K)` : ""}${q.when ? `, only when ${q.when}` : ""}${q.sameAsStorey ? ", equal to the name of the containing storey" : ""}`}</td><td class="small">${q.phases.join(", ")}</td></tr>`).join("")}</table></div>`;
    $("lb-model").innerHTML = MODELS.map((m) => `<option value="${m.id}">${m.id} · ${esc(m.title)} (${m.els.length} elements)</option>`).join("");
    const tabs = $("lb-rel"), names = Object.keys(RELEASES);
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === rel ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${rel === "__own" ? "on" : ""}" data-n="__own">Paste my own findings</button>`;
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { rel = b.dataset.n; drawTabs(); render(); })); };
    $("lb-phase").onchange = render; $("lb-model").onchange = render; $("lb-go").onclick = () => { rel = "__own"; drawTabs(); render(); };
    drawTabs(); render();
  });
})();
