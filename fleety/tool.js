/* Booking validation test set (demo). Fourteen synthetic home-service bookings, each with the call transcript,
   equipment records and past notes behind it. Eight carry planted errors (wrong job type, wrong urgency, wrong
   address, missing or wrong equipment age, a needed part not on the job, a duplicate of an open job) and six are
   clean. A reference validator in the page re-derives every expected field from the call and the records; any
   release's flags are scored for errors caught, missed and wrongly flagged. Customers, equipment, model codes and the
   parts rules are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const YEAR = 2026;
  const TYPES = ["wrong job type", "wrong urgency", "wrong address", "equipment age", "part not on the job", "duplicate of open job"];
  const EQ = {
    E901: { type: "water heater (gas)", model: "WH-40G", year: 2019, at: "18 Alder Ln" },
    E902: { type: "water heater (gas)", model: "WH-50G", year: 2012, at: "4 Birch Ct" },
    E903: { type: "furnace", model: "F80", year: 2015, at: "12 Pine St" },
    E904: { type: "furnace", model: "F60", year: 2020, at: "77 Cedar St" },
    E905: { type: "AC condenser", model: "AC-36", year: 2016, at: "9 Dogwood Dr" },
    E906: { type: "water heater (electric)", model: "WH-50E", year: 2021, at: "60 Linden Pl" },
    E907: { type: "furnace", model: "F80", year: 2009, at: "3 Maple Row" },
    E908: { type: "heat pump", model: "HP-24", year: 2018, at: "15 Oak Hill" },
    E909: { type: "water heater (gas)", model: "WH-40G", year: 2014, at: "30 Elm Rd" },
    E910: { type: "furnace", model: "F60", year: 2011, at: "8 Aspen Ct" },
    E911: { type: "AC condenser", model: "AC-48", year: 2023, at: "21 Poplar Ave" },
    E912: { type: "water heater (gas)", model: "WH-40G", year: 2017, at: "5 Fir Way" },
    E913: { type: "water heater (electric)", model: "WH-30E", year: 2022, at: "220 Harbor Blvd Unit 4" },
    E914: { type: "water heater (gas)", model: "WH-50G", year: 2010, at: "8 Spruce Ave" },
    E915: { type: "furnace", model: "F80", year: 2013, at: "44 Willow Bend" },
    E916: { type: "boiler", model: "B120", year: 2008, at: "2 Rowan St" },
  };
  // Synthetic parts rules: equipment type + what the caller describes -> part the tech must carry.
  const PARTS = [
    [/gas/, /pilot/, "thermocouple"],
    [/electric/, /no hot water/, "heating element"],
    [/furnace/, /lights, then shuts off|shuts off after/, "flame sensor"],
    [/furnace/, /never lights/, "igniter"],
    [/AC/, /hums.*fan|fan.*hums/, "run capacitor"],
  ];
  const B = (id, who, homes, transcript, notes, booking, planted) => ({ id, who, homes, transcript, notes, booking, planted });
  const bk = (job, urgency, address, equipment, age, parts) => ({ job, urgency, address, equipment, age, parts });
  const CALLS = [
    B("K01", "Dana K.", ["18 Alder Ln"], "Our water heater pilot keeps going out, no hot water since last night. It's the gas one.", "", bk("Repair", "Standard", "18 Alder Ln", "E901", 7, ["thermocouple"]), []),
    B("K02", "Priya S.", ["4 Birch Ct"], "There's water on the floor around the water heater. It's leaking from the bottom of the tank and still dripping right now.", "", bk("Maintenance", "Standard", "4 Birch Ct", "E902", 14, []), ["wrong job type", "wrong urgency"]),
    B("K03", "Marco L.", ["77 Cedar St", "12 Pine St"], "My tenant at the Pine Street rental says the furnace clicks, lights, then shuts off after a few seconds.", "", bk("Repair", "Standard", "77 Cedar St", "E903", 11, ["flame sensor"]), ["wrong address"]),
    B("K04", "Ruth A.", ["9 Dogwood Dr"], "The AC isn't cooling. The outside unit hums but the fan isn't spinning. It's a heat wave and my mother, who is 91, lives with us.", "", bk("Repair", "Standard", "9 Dogwood Dr", "E905", 10, []), ["wrong urgency", "part not on the job"]),
    B("K05", "Owen T.", ["60 Linden Pl"], "No hot water at all. It's the electric heater in the garage, and the breaker is fine.", "", bk("Repair", "Standard", "60 Linden Pl", "E906", null, ["heating element"]), ["equipment age"]),
    B("K06", "Fatima B.", ["3 Maple Row"], "Just the annual tune-up before winter, please. Everything works fine.", "Tune-up done Oct 2025, filter 16x25.", bk("Maintenance", "Standard", "3 Maple Row", "E907", 17, []), []),
    B("K07", "Glen W.", ["15 Oak Hill"], "The heat pump is icing up again. Wasn't someone coming on Thursday?", "Open job J-9431 booked Thu 10 Dec: heat pump defrost fault.", bk("Repair", "Standard", "15 Oak Hill", "E908", 8, []), ["duplicate of open job"]),
    B("K08", "Hollis P.", ["30 Elm Rd"], "Pilot on the water heater won't stay lit. I've relit it three times today.", "", bk("Repair", "Standard", "30 Elm Rd", "E909", 21, ["thermocouple"]), ["equipment age"]),
    B("K09", "Ines M.", ["8 Aspen Ct"], "No heat. The furnace clicks but never lights. We have a newborn and it's going below freezing tonight.", "", bk("Repair", "Urgent", "8 Aspen Ct", "E910", 15, ["igniter"]), []),
    B("K10", "Joel C.", ["21 Poplar Ave"], "Looking for a quote to replace the whole system. We're adding a second floor.", "", bk("Replacement estimate", "Standard", "21 Poplar Ave", "E911", 3, []), []),
    B("K11", "Keiko N.", ["5 Fir Way", "220 Harbor Blvd Unit 4"], "The water heater at our office on Harbor Blvd has no hot water. It's electric.", "", bk("Repair", "Standard", "220 Harbor Blvd Unit 4", "E913", 4, ["heating element"]), []),
    B("K12", "Luis R.", ["8 Spruce Ave"], "The tank is leaking from the bottom. I put a bucket under it, it's slow.", "", bk("Repair", "Standard", "8 Spruce Ave", "E914", 16, ["thermocouple"]), ["wrong job type"]),
    B("K13", "Mara V.", ["44 Willow Bend"], "Furnace clicks, lights, then shuts off after a few seconds, over and over.", "", bk("Repair", "Standard", "44 Willow Bend", "E915", 13, ["igniter"]), ["part not on the job"]),
    B("K14", "Nils D.", ["2 Rowan St"], "Radiators upstairs are cold again since the pump was replaced.", "Job J-9388 completed 3 Nov: replaced circulator pump.", bk("Repair", "Standard", "2 Rowan St", "E916", 18, []), []),
  ];
  // ---- reference validator: re-derive what the booking should say ----
  function expected(c) {
    const t = c.transcript.toLowerCase();
    const street = (a) => a.replace(/^\d+\s+/, "").split(" ")[0].toLowerCase();
    const address = c.homes.find((h, i) => i > 0 && t.includes(street(h))) || c.homes[0];
    const eqId = Object.keys(EQ).find((k) => EQ[k].at === address), eq = EQ[eqId];
    const job = /\bquote\b|replace the|new system/.test(t) ? "Replacement estimate" : /water heater/.test(eq.type) && /leak/.test(t) && /bottom|tank/.test(t) ? "Replacement estimate" : /tune-up|annual|check-up/.test(t) ? "Maintenance" : "Repair";
    const noComfort = /no heat|not heating|isn't cooling|not cooling/.test(t), vulnerable = /newborn|baby|\b9\d\b|elderly|oxygen|below freezing|heat wave/.test(t);
    const urgency = (noComfort && vulnerable) || (/leak|water on the floor/.test(t) && /still|right now|spreading/.test(t)) ? "Urgent" : "Standard";
    const part = (PARTS.find(([ty, say]) => ty.test(eq.type) && say.test(t)) || [])[2] || null;
    const open = /open job/i.test(c.notes);
    return { address, equipment: eqId, age: YEAR - eq.year, job, urgency, part, open };
  }
  function validate(c) {
    const e = expected(c), b = c.booking, out = [];
    if (b.job !== e.job) out.push("wrong job type");
    if (b.urgency !== e.urgency) out.push("wrong urgency");
    if (b.address !== e.address) out.push("wrong address");
    if (b.age == null || Math.abs(b.age - e.age) > 1) out.push("equipment age");
    if (e.part && !(b.parts || []).includes(e.part)) out.push("part not on the job");
    if (e.open) out.push("duplicate of open job");
    return out;
  }
  const REFERENCE = Object.fromEntries(CALLS.map((c) => [c.id, validate(c)]));
  const V1 = { K02: ["wrong job type"], K12: ["wrong job type"], K05: ["equipment age"], K07: ["duplicate of open job"], K11: ["wrong address"], K14: ["duplicate of open job"] };
  const V2 = { K02: ["wrong job type", "wrong urgency"], K03: ["wrong address"], K04: ["wrong urgency", "part not on the job"], K05: ["equipment age", "part not on the job"], K07: ["duplicate of open job"], K08: ["equipment age"], K11: ["part not on the job"], K13: ["part not on the job"] };
  const RELS = { "Validator v1 (synthetic)": V1, "Validator v2 (synthetic)": V2, "Reference validator (this page)": REFERENCE };
  const NAMES = Object.keys(RELS);
  function score(rel) {
    const per = Object.fromEntries(TYPES.map((t) => [t, { tp: 0, fn: 0, fp: 0 }])), rows = [];
    for (const c of CALLS) {
      const got = new Set((rel[c.id] || []).filter((x) => TYPES.includes(x))), want = new Set(c.planted);
      const tp = [...want].filter((x) => got.has(x)), fn = [...want].filter((x) => !got.has(x)), fp = [...got].filter((x) => !want.has(x));
      tp.forEach((x) => per[x].tp++); fn.forEach((x) => per[x].fn++); fp.forEach((x) => per[x].fp++);
      rows.push({ c, tp, fn, fp });
    }
    const sum = (k) => rows.reduce((s, r) => s + r[k].length, 0);
    return { rows, per, tp: sum("tp"), fn: sum("fn"), fp: sum("fp"), planted: CALLS.reduce((s, c) => s + c.planted.length, 0) };
  }
  let cur = NAMES[1];
  function render(fromBox) {
    document.getElementById("fl-tabs").innerHTML = NAMES.map((n) => `<button data-r="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-r="__own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
    const ta = document.getElementById("fl-ta"); if (!fromBox) ta.value = cur === "__own" ? JSON.stringify({ K02: ["wrong job type"] }, null, 1) : JSON.stringify(RELS[cur], null, 1);
    let rel; try { rel = JSON.parse(ta.value); document.getElementById("fl-msg").textContent = ""; } catch (e) { document.getElementById("fl-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(rel), base = cur !== NAMES[0] && cur !== "__own" ? score(RELS[NAMES[0]]) : null;
    const broke = base ? s.rows.filter((r, i) => r.fn.some((x) => base.rows[i].tp.includes(x))).map((r) => r.c.id) : [];
    document.getElementById("fl-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Errors caught</div><div class="stat">${s.tp}/${s.planted}</div><div class="note">${s.fn} missed${broke.length ? ` · newly missed vs v1: ${broke.join(", ")}` : ""}</div></div>
      <div class="card"><div class="label">Wrongly flagged</div><div class="stat" style="color:${s.fp ? "var(--bad)" : "var(--good)"}">${s.fp}</div><div class="note">Flags on a booking field that was right. Each one is a dispatcher re-checking a good booking.</div></div>
      <div class="card"><div class="label">Clean bookings passed</div><div class="stat">${s.rows.filter((r) => !r.c.planted.length && !r.fp.length).length}/${CALLS.filter((c) => !c.planted.length).length}</div><div class="note">Bookings with no planted error and no flag.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Error type</th><th>Caught</th><th>Missed</th><th>Wrongly flagged</th></tr>${TYPES.map((t) => { const p = s.per[t]; return `<tr><td>${esc(t)}</td><td class="mono">${p.tp}/${p.tp + p.fn}</td><td class="mono" style="${p.fn ? "color:var(--bad)" : ""}">${p.fn}</td><td class="mono" style="${p.fp ? "color:var(--bad)" : ""}">${p.fp}</td></tr>`; }).join("")}</table></div>
      <div style="margin-top:14px">${s.rows.filter((r) => r.fn.length || r.fp.length).map((r) => `<div class="case fail"><div class="meta">${r.c.id} · ${esc(r.c.who)}</div><div class="small">“${esc(r.c.transcript)}”</div>${r.fn.map((x) => `<div class="small"><span class="pill bad">missed</span> ${esc(x)}</div>`).join("")}${r.fp.map((x) => `<div class="small"><span class="pill warn">wrongly flagged</span> ${esc(x)}</div>`).join("")}</div>`).join("") || '<span class="pill good">every planted error caught, nothing wrongly flagged</span>'}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("fl-calls").innerHTML = CALLS.map((c) => { const e = expected(c), b = c.booking, eq = EQ[b.equipment]; const cell = (k, v, w) => `<td class="small"${String(v) !== String(w) ? ' style="background:var(--bad-soft)"' : ""}>${esc(v == null ? "(blank)" : v)}</td>`;
      return `<div class="case"><div class="meta">${c.id} · ${esc(c.who)} · properties: ${c.homes.map(esc).join("; ")}</div><div class="small">Call: “${esc(c.transcript)}”</div><div class="small note">Equipment on record: ${b.equipment} ${esc(eq.type)}, model ${esc(eq.model)}, installed ${eq.year}, at ${esc(eq.at)}${c.notes ? ` · Past notes: ${esc(c.notes)}` : ""}</div>
      <div class="tablewrap" style="margin-top:6px"><table><tr><th></th><th>Job type</th><th>Urgency</th><th>Address</th><th>Equipment age</th><th>Parts</th></tr><tr><td class="small">Booked</td>${cell("job", b.job, e.job)}${cell("u", b.urgency, e.urgency)}${cell("a", b.address, e.address)}${cell("age", b.age, e.age)}<td class="small"${e.part && !b.parts.includes(e.part) ? ' style="background:var(--bad-soft)"' : ""}>${esc(b.parts.join(", ") || "none")}</td></tr><tr><td class="small">Should be</td><td class="small">${esc(e.job)}</td><td class="small">${esc(e.urgency)}</td><td class="small">${esc(e.address)}</td><td class="small">${e.age}</td><td class="small">${esc(e.part || "none required")}</td></tr></table></div>
      <div class="small" style="margin-top:4px">${c.planted.length ? c.planted.map((x) => `<span class="pill bad">${esc(x)}</span>`).join(" ") : '<span class="pill good">clean</span>'}</div></div>`; }).join("");
    document.getElementById("fl-tabs").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (b) { cur = b.dataset.r; render(false); } };
    document.getElementById("fl-go").onclick = () => render(true);
    render(false);
  });
})();
