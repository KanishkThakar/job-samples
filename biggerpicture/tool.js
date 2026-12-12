/* Appointment record test set (demo). Fifteen synthetic booking emails, portal export rows, confirmations, PO
   changes, reschedules and a cancellation for ten dock appointments at five invented facilities. A reference resolver
   computes the single correct record for each (facility, dock, PO, local and UTC start, status, dock conflict); the two
   synthetic releases are the same resolver with one or two realistic mistakes switched on, scored per field.
   Facilities, carriers and POs are invented; UTC offsets are the standard-time offsets in force in December.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Facility master. Offsets are hours from UTC in December (no daylight saving then; Arizona never observes it).
  const FAC = {
    "F-9001": { name: "Ridgeway DC", city: "Columbus OH", off: -5, alias: ["ridgeway distribution center", "ridgeway dc 1200 ridgeway pkwy"] },
    "F-9002": { name: "Ridgeway DC Annex", city: "Columbus OH", off: -5, alias: ["ridgeway distribution center annex", "ridgeway annex 1350 ridgeway pkwy"] },
    "F-9003": { name: "Sablewood Cold Storage", city: "Dallas TX", off: -6, alias: ["sablewood cold stg", "sablewood dallas", "sablewood 4410 kettering rd"] },
    "F-9004": { name: "Pinecrest Grocery DC", city: "Phoenix AZ", off: -7, alias: ["pinecrest grocery distribution center", "pinecrest phoenix"] },
    "F-9005": { name: "Harlow Paper Mill", city: "Reno NV", off: -8, alias: ["harlow paper reno", "harlow mill"] },
  };
  const TZ = { ET: -5, CT: -6, MT: -7, PT: -8, Z: 0 };
  const M = (id, appt, kind, src, fac, dock, date, time, tz, po, raw, extra) => ({ id, appt, kind, src, fac, dock, date, time, tz, po, raw, ...(extra || {}) });
  const MSGS = [
    M("m01", "AP1", "book", "carrier email", "Sablewood Cold Stg", "7", "2026-12-14", "09:00", "ET", "9-55120", "Booked Sablewood Cold Stg door 7, Mon Dec 14 9:00 AM ET, PO 9-55120. (Dispatcher is in Atlanta.)"),
    M("m02", "AP1", "confirm", "facility confirmation", "Sablewood Cold Storage", "7", "2026-12-14", "08:00", "local", "9-55120", "CONFIRMED conf #9C-1001 · Dock 7 · 12/14 08:00 local · PO 9-55120"),
    M("m03", "AP2", "book", "portal export", "SABLEWOOD - DALLAS", "12", "2026-12-14", "13:00", "Z", "9-55188", "portal_row: facility=SABLEWOOD - DALLAS, door=D12, start=2026-12-14T13:00:00Z, po=9-55188"),
    M("m04", "AP2", "po_change", "carrier email", "Sablewood Dallas", null, null, null, null, "9-55190", "Re: 12/14 Sablewood door 12. PO 9-55188 is replaced by 9-55190 (order split). Same appointment."),
    M("m05", "AP3", "book", "carrier email", "Ridgeway Distribution Center Annex", "3", "2026-12-15", "10:00", "ET", "9-60411", "Appt at Ridgeway Distribution Center Annex, dock 3, Tue 10:00 EST, PO 9-60411."),
    M("m06", "AP4", "book", "portal export", "Ridgeway DC 1200 Ridgeway Pkwy", "3", "2026-12-15", "10:00", "local", "9-60420", "portal_row: facility=Ridgeway DC, 1200 Ridgeway Pkwy, door=3, start=2026-12-15 10:00 (site time), po=9-60420"),
    M("m07", "AP5", "book", "carrier email", "Pinecrest Phoenix", "22", "2026-12-16", "06:00", "PT", "9-71002", "Pinecrest Phoenix door 22 Wed 12/16 6:00 AM PT, PO 9-71002. (Carrier office is in Los Angeles.)"),
    M("m08", "AP6", "book", "portal export", "Pinecrest Grocery Distribution Center", "22", "2026-12-16", "08:00", "local", "9-71010", "portal_row: facility=Pinecrest Grocery Distribution Center, door=22, start=2026-12-16 08:00 (site time), po=9-71010"),
    M("m09", "AP6", "reschedule", "facility confirmation", "Pinecrest Grocery DC", "22", "2026-12-16", "09:00", "local", null, "RESCHEDULED: PO 9-71010 moved to 12/16 09:00 local, door 22."),
    M("m10", "AP7", "book", "carrier email", "Harlow Mill", "2", "2026-12-17", "13:00", "PT", "9-80001", "Harlow Mill dock 2, Thu 12/17 1:00 PM PT, PO 9-80001."),
    M("m11", "AP8", "book", "portal export", "Harlow Paper Reno", "2", "2026-12-17", "13:30", "local", "9-80007", "portal_row: facility=Harlow Paper Reno, door=2, start=2026-12-17 13:30 (site time), po=9-80007"),
    M("m12", "AP9", "book", "carrier email", "Sablewood Cold Storage", "7", "2026-12-14", "08:30", "CT", "9-55133", "Sablewood Cold Storage door 7, Mon 12/14 8:30 AM CT, PO 9-55133, conf #9C-1003."),
    M("m13", "AP9", "cancel", "facility confirmation", "Sablewood Cold Storage", null, null, null, null, null, "CANCELLED conf #9C-1003 (PO 9-55133). Door 7 released."),
    M("m14", "AP10", "book", "carrier email", "Sablewood Cold Storage", "4", "2026-12-18", "15:00", "CT", "9-55301", "Sablewood Cold Storage door 4, Fri 12/18 3:00 PM CT, PO 9-55301."),
    M("m15", "AP10", "book", "portal export", "Sablewood 4410 Kettering Rd", "4", "2026-12-18", "21:00", "Z", "9-55301", "portal_row: facility=Sablewood, 4410 Kettering Rd, door=4, start=2026-12-18T21:00:00Z, po=9-55301"),
  ];
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\bstg\b/g, "storage").replace(/\s+/g, " ").trim();
  const pad = (n) => String(n).padStart(2, "0");
  const fmtT = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  // Reference resolver. opts switch on the mistakes the synthetic releases make.
  function resolve(opts = {}) {
    const off = (fid) => (opts.arizonaPacific && fid === "F-9004" ? -8 : FAC[fid].off);
    const match = (t) => { const n = norm(t);
      if (opts.firstWordFacility) { const w = n.split(" ")[0]; return Object.keys(FAC).find((k) => norm(FAC[k].name).split(" ")[0] === w); }
      return Object.keys(FAC).find((k) => norm(FAC[k].name) === n || FAC[k].alias.includes(n)) || Object.keys(FAC).find((k) => FAC[k].alias.some((a) => a.startsWith(n) || n.startsWith(a))); };
    const groups = {};
    MSGS.forEach((m) => { const key = opts.splitPortalDupes && m.id === "m15" ? "AP10-portal" : m.appt; (groups[key] = groups[key] || []).push(m); });
    const recs = {};
    for (const [key, ms] of Object.entries(groups)) {
      const fid = match(ms[0].fac); let dock = null, po = null, utc = null, status = "confirmed";
      for (const m of ms) {
        if (m.dock) dock = m.dock;
        if (m.po) po = m.po;                                     // a later PO change replaces the PO
        if (m.time) { const tz = m.tz === "local" || (opts.labelAsLocal && m.tz !== "Z") ? off(fid) : TZ[m.tz]; utc = Date.parse(m.date + "T" + m.time + ":00Z") - tz * 3600e3; }
        if (m.kind === "reschedule") status = "rescheduled";
        if (m.kind === "cancel" && !opts.ignoreCancel) status = "cancelled";
      }
      if (opts.keepFirstPO) po = ms.find((m) => m.po).po;
      recs[key] = { facility: fid, dock, po, start_local: fmtT(utc + off(fid) * 3600e3), start_utc: fmtT(utc) + "Z", status, messages: ms.map((m) => m.id), _utc: utc };
    }
    const live = Object.values(recs).filter((r) => r.status !== "cancelled");
    Object.values(recs).forEach((r) => { r.conflict = r.status !== "cancelled" && live.some((o) => o !== r && o.facility === r.facility && o.dock === r.dock && Math.abs(o._utc - r._utc) < 3600e3); });
    const out = {}; Object.entries(recs).forEach(([k, r]) => { if (k.indexOf("-portal") < 0) { const { _utc, ...rest } = r; void _utc; out[k] = rest; } });
    return out;
  }
  const GOLD = resolve();
  const CASES = Object.keys(GOLD).map((k) => ({ id: k, tags: [...new Set(MSGS.filter((m) => m.appt === k).map((m) => m.kind))], title: `${FAC[GOLD[k].facility].name}, door ${GOLD[k].dock}`, expected: GOLD[k] }));
  const TRAPS = { AP1: ["time zone"], AP2: ["changed PO"], AP3: ["similar facility"], AP4: ["same door, other building"], AP5: ["Arizona time"], AP6: ["rescheduled"], AP7: ["dock conflict"], AP8: ["dock conflict"], AP9: ["cancelled"], AP10: ["duplicate booking"] };
  CASES.forEach((c) => (c.tags = TRAPS[c.id]));
  const FIELDS = [
    { key: "facility", label: "Facility", type: "label", critical: true },
    { key: "dock", label: "Dock", type: "text" },
    { key: "po", label: "PO", type: "text", critical: true },
    { key: "start_local", label: "Start, facility local time", type: "text", critical: true },
    { key: "start_utc", label: "Start, UTC", type: "text" },
    { key: "status", label: "Status", type: "label" },
    { key: "conflict", label: "Dock conflict", type: "bool" },
    { key: "messages", label: "Messages merged", type: "set" },
  ];
  const R1 = resolve({ labelAsLocal: true, keepFirstPO: true, firstWordFacility: true, ignoreCancel: true });
  const R2 = resolve({ arizonaPacific: true, splitPortalDupes: true });
  function timeline() {
    const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"], rows = [];
    Object.entries(GOLD).forEach(([k, r]) => { const key = r.facility + " door " + r.dock; let row = rows.find((x) => x.key === key); if (!row) rows.push((row = { key, items: [] })); row.items.push([k, r]); });
    rows.sort((a, b) => (a.key < b.key ? -1 : 1));
    const W = 860, L = 200, rh = 26, H = 30 + rows.length * rh, dayW = (W - L) / 5, x = (local) => { const d = days.indexOf(local.slice(0, 10)), h = +local.slice(11, 13) + +local.slice(14) / 60; return L + d * dayW + (dayW * (h - 5)) / 14; };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Dock timeline"><g font-size="11" fill="#5d6170">${days.map((d, i) => `<text x="${L + i * dayW + 4}" y="14">${["Mon", "Tue", "Wed", "Thu", "Fri"][i]} ${d.slice(8)} Dec, 05:00 to 19:00 local</text><line x1="${L + i * dayW}" x2="${L + i * dayW}" y1="18" y2="${H}" stroke="#e3e1da"/>`).join("")}</g>`;
    rows.forEach((row, i) => { const y = 24 + i * rh; s += `<text x="4" y="${y + 15}" font-size="12" fill="#17181c">${esc(FAC[row.key.split(" ")[0]].name)} · door ${esc(row.key.split(" door ")[1])}</text>`;
      row.items.forEach(([k, r], j) => { const col = r.status === "cancelled" ? "#c9c6bc" : r.conflict ? "#b3261e" : "#2f5bea"; s += `<rect x="${x(r.start_local).toFixed(1)}" y="${y + 3 + (j % 2) * 4}" width="${(dayW / 14).toFixed(1)}" height="16" rx="3" fill="${col}" fill-opacity=".8"/><text x="${(x(r.start_local) + dayW / 14 + 3).toFixed(1)}" y="${y + 15}" font-size="11" fill="${col}">${k} ${r.start_local.slice(11)}${r.status === "cancelled" ? " cancelled" : ""}</text>`; }); });
    return s + `</svg><div class="small note">Correct records on each door, one hour each. Red: overlapping appointments on the same door. Grey: cancelled, so it frees the door.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bp-fac").innerHTML = `<div class="tablewrap"><table><tr><th>Id</th><th>Facility</th><th>City</th><th>UTC offset in Dec</th><th>Names seen in messages</th></tr>${Object.entries(FAC).map(([k, f]) => `<tr><td class="mono">${k}</td><td>${esc(f.name)}</td><td>${f.city}</td><td class="mono">${f.off}</td><td class="small">${f.alias.map(esc).join("; ")}</td></tr>`).join("")}</table></div>`;
    document.getElementById("bp-time").innerHTML = timeline();
    ReleaseScorer.mount({
      mount: "bp-scorer", slug: "biggerpicture-appointments", cases: CASES, fields: FIELDS,
      releases: { "Matcher v1 (synthetic)": R1, "Matcher v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b>${MSGS.filter((m) => m.appt === c.id).map((m) => `<div class="small" style="margin-top:4px"><span class="mono">${m.id}</span> <span class="pill info">${m.src}</span> <span class="mono">${esc(m.raw)}</span></div>`).join("")}`,
      criticalLabel: "Wrong facility, PO or time", criticalNote: "Any of these sends a truck to the wrong gate or the wrong hour.",
    });
  });
})();
