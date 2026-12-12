/* Zoning lookup test set (demo). Ten synthetic parcels with a base zone, overlay versions (amended, repealed, under
   appeal, not yet in force), a site-specific amendment and an older open-data snapshot. A reference lookup applies
   the layers in force on the report date; a second evaluation at the snapshot date shows where the two datasets
   disagree. Two synthetic report releases are scored field by field with the shared scorer.
   Addresses, zones, overlays and limits are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const AS_OF = "2026-12-01", SNAPSHOT = "2024-01-15";
  const ZONES = { // demo zone standards
    R2: { name: "Detached residential", height: 10, fsi: 0.6, setback: 6 },
    RM: { name: "Multi-unit residential", height: 14, fsi: 1.0, setback: 4.5 },
    CR: { name: "Commercial residential", height: 20, fsi: 3.0, setback: 0 },
    E: { name: "Employment", height: 18, fsi: 1.5, setback: 3 },
  };
  // Overlays: "permission" height overlays replace the base height; "cap" overlays can only lower it.
  const V = (eff, values, extra) => ({ eff, values, ...(extra || {}) });
  const OVERLAYS = {
    "HT-A": { name: "Avenue height overlay", kind: "permission", versions: [V("2019-03-01", { height: 20 }), V("2025-06-01", { height: 27 })] },
    "HT-B": { name: "Heritage district height cap", kind: "cap", versions: [V("2018-09-01", { height: 12 })] },
    "HT-C": { name: "Foundry Lane height amendment", kind: "permission", versions: [V("2026-02-01", { height: 25 }, { status: "under appeal" })] },
    "HT-D": { name: "Mill Road height amendment", kind: "permission", versions: [V("2027-01-01", { height: 18 })] },
    "HT-X": { name: "Mill Road interim height limit", kind: "cap", versions: [V("2016-04-01", { height: 9 }, { repealed: "2023-05-01" })] },
    "DN-1": { name: "Transit area density overlay", kind: "density", versions: [V("2024-11-01", { fsi: 4.5 })] },
    "SB-1": { name: "Ravine setback overlay", kind: "setback", versions: [V("2015-01-01", { setback: 10 })] },
  };
  const EXCEPTIONS = { "SSA-901": { name: "Site-specific amendment 901", eff: "2025-03-01", values: { zone: "CR", height: 36, fsi: 5.0 } } };
  const P = (id, address, zone, overlays, exceptions, tags, why) => ({ id, address, zone, overlays, exceptions: exceptions || [], tags, why });
  const PARCELS = [
    P("A01", "10 Demo Avenue", "CR", ["HT-A", "DN-1"], [], ["amended overlay", "new overlay"], "The avenue overlay was amended from 20 m to 27 m in 2025."),
    P("A02", "48 Demo Avenue", "CR", ["HT-B", "HT-A"], [], ["two overlays"], "A heritage cap and an avenue permission both apply; the cap governs."),
    P("A03", "7 Birch Crescent", "R2", [], [], ["clean"]),
    P("A04", "22 Birch Crescent", "R2", ["SB-1"], [], ["setback overlay"]),
    P("A05", "301 Mill Road", "RM", ["HT-X"], [], ["repealed overlay"], "The 9 m interim limit was repealed in 2023 but still sits in some layers."),
    P("A06", "5 Foundry Lane", "E", [], ["SSA-901"], ["site amendment"], "Rezoned by a site-specific amendment in 2025."),
    P("A07", "60 Foundry Lane", "E", ["HT-C"], [], ["under appeal"], "Adopted, but under appeal, so not in force."),
    P("A08", "14 Station Street", "RM", ["DN-1"], [], ["new overlay"]),
    P("A09", "2 Heritage Row", "R2", ["HT-B"], [], ["two overlays"], "The 12 m cap is above the 10 m zone limit, so it changes nothing."),
    P("A10", "90 Mill Road", "RM", ["HT-D"], [], ["not yet in force"], "Comes into force on 1 January 2027."),
  ];
  // The lookup. Options switch on mistakes a release can make.
  function versionOn(ov, date, o) {
    const vs = ov.versions.filter((v) => (o.ignoreDates || v.eff <= date) && (o.ignoreStatus || !v.status) && (o.ignoreRepeal || !v.repealed || v.repealed > date));
    return vs.length ? vs[vs.length - 1] : null;
  }
  function lookup(p, date, o = {}) {
    let zone = p.zone, inForce = [];
    for (const x of p.exceptions) if (EXCEPTIONS[x].eff <= date) { zone = EXCEPTIONS[x].values.zone || zone; }
    const z = ZONES[zone]; let height = z.height, fsi = z.fsi, setback = z.setback;
    const active = p.overlays.map((id) => ({ id, ov: OVERLAYS[id], v: versionOn(OVERLAYS[id], date, o) })).filter((a) => a.v);
    if (o.lastWins) active.forEach((a) => { if (a.v.values.height !== undefined) height = a.v.values.height; });
    else {
      active.filter((a) => a.ov.kind === "permission").forEach((a) => (height = a.v.values.height));
      active.filter((a) => a.ov.kind === "cap").forEach((a) => (height = Math.min(height, a.v.values.height)));
    }
    active.forEach((a) => { if (a.v.values.fsi !== undefined) fsi = a.v.values.fsi; if (a.v.values.setback !== undefined) setback = a.v.values.setback; });
    inForce = active.map((a) => a.id);
    for (const x of p.exceptions) if (EXCEPTIONS[x].eff <= date) { const e = EXCEPTIONS[x].values; if (e.height !== undefined) height = e.height; if (e.fsi !== undefined) fsi = e.fsi; inForce.push(x); }
    return { zone, height_m: height, fsi, front_setback_m: setback, in_force: inForce };
  }
  const differ = (a, b) => ["zone", "height_m", "fsi", "front_setback_m"].filter((k) => a[k] !== b[k]);
  function report(p, o = {}) {
    const now = lookup(p, o.useSnapshot ? SNAPSHOT : AS_OF, o), old = lookup(p, SNAPSHOT, o);
    return { ...now, datasets_disagree: o.noDisagreeCheck ? false : differ(now, old).length > 0 };
  }
  const CASES = PARCELS.map((p) => { const exp = report(p), old = lookup(p, SNAPSHOT); return { id: p.id, title: p.address, tags: p.tags, why: p.why, p, old, diff: differ(exp, old), expected: exp }; });
  const FIELDS = [
    { key: "zone", label: "Zone", type: "label" },
    { key: "height_m", label: "Max height (m)", type: "num", tol: 0.01, critical: true },
    { key: "fsi", label: "Max density (FSI)", type: "num", tol: 0.001, critical: true },
    { key: "front_setback_m", label: "Front setback (m)", type: "num", tol: 0.01 },
    { key: "in_force", label: "Overlays and amendments in force", type: "set" },
    { key: "datasets_disagree", label: "Flags open data vs by-law disagreement", type: "bool" },
  ];
  const run = (o) => Object.fromEntries(PARCELS.map((p) => [p.id, report(p, o)]));
  const R1 = run({ useSnapshot: true, ignoreRepeal: true, lastWins: true, noDisagreeCheck: true });
  const R2 = run({ ignoreStatus: true });
  const ovLine = (id) => { const ov = OVERLAYS[id]; return `<b>${id}</b> ${esc(ov.name)} (${ov.kind}): ${ov.versions.map((v) => `${Object.entries(v.values).map(([k, x]) => `${k} ${x}`).join(", ")} from ${v.eff}${v.repealed ? `, repealed ${v.repealed}` : ""}${v.status ? `, <span class="pill warn">${esc(v.status)}</span>` : ""}`).join("; ")}`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mp-rules").innerHTML = `<p class="small">Report date ${AS_OF}. Open-data snapshot dated ${SNAPSHOT}.</p><ol class="small">
      <li>Start from the zone's standards: ${Object.entries(ZONES).map(([k, z]) => `${k} ${esc(z.name)} ${z.height} m, FSI ${z.fsi}, setback ${z.setback} m`).join("; ")}.</li>
      <li>A site-specific amendment in force can change the zone and overrides every other limit it sets.</li>
      <li>Use the latest version of each overlay in force on the report date: effective, not repealed, not under appeal.</li>
      <li>A permission height overlay replaces the zone height. A cap overlay can only lower the height. Density and setback overlays replace the zone value.</li>
      <li>Flag a disagreement when the snapshot date gives a different zone, height, density or setback from the report date.</li></ol>`;
    ReleaseScorer.mount({
      mount: "mp-scorer", slug: "mapyourproperty-zoning", cases: CASES, fields: FIELDS,
      releases: { "Report v1 (synthetic)": R1, "Report v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b> · base zone ${c.p.zone}<div class="small" style="margin-top:4px">${[...c.p.overlays.map(ovLine), ...c.p.exceptions.map((x) => `<b>${x}</b> ${esc(EXCEPTIONS[x].name)}: ${Object.entries(EXCEPTIONS[x].values).map(([k, v]) => `${k} ${v}`).join(", ")} from ${EXCEPTIONS[x].eff}`)].join("<br>") || "No overlays."}</div>
        <div class="small note" style="margin-top:4px">Open-data snapshot says: ${c.old.zone}, ${c.old.height_m} m, FSI ${c.old.fsi}, setback ${c.old.front_setback_m} m${c.diff.length ? ` <span class="pill warn">differs on ${c.diff.join(", ")}</span>` : ""}</div>`,
      criticalLabel: "Wrong height or density", criticalNote: "Height and density drive what a developer thinks the site can hold.",
    });
  });
})();
