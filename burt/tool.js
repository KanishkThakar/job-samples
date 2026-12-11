/* Freight document test set (demo). Synthetic rate confirmations, bills of lading and proofs of delivery in
   varied layouts and scan quality, the correct load number, rate, dates, signature status and billable detention
   for each, and two synthetic model releases scored per field. Rates and detention are computed from the
   document's own numbers. Carriers, shippers and load numbers are invented; load numbers start with 9. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const money = (x) => "$" + x.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const mins = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
  // Detention rule printed on the documents: the clock starts at the later of arrival and appointment,
  // the first 2 hours are free, and time after that is billed per started quarter hour.
  const DET = { free: 120, perHour: 60 };
  function detention(p) {
    const start = Math.max(mins(p.arrive), mins(p.appt)), over = mins(p.depart) - start - DET.free;
    const quarters = over > 0 ? Math.ceil(over / 15) : 0;
    return { start, over, hours: quarters / 4, amount: r2((quarters / 4) * DET.perHour) };
  }
  const doc = (cls, title, body) => `<div class="bt-doc ${cls}"><div class="bt-t">${title}</div>${body}</div>`;
  const kv = (pairs) => `<table>${pairs.map(([k, v]) => `<tr><td class="bt-k">${k}</td><td>${v}</td></tr>`).join("")}</table>`;

  const RC = (o) => { o.rate = r2(o.linehaul + r2(o.fscPerMile * o.miles) + (o.extras || []).reduce((s, e) => s + e[1], 0)); return o; };
  const CASES_RAW = [
    RC({ id: "F1", type: "rate con", title: "Rate confirmation, clean, fuel surcharge per mile", tags: ["rate con", "clean"], cls: "bt-typed",
      load: "9418827", linehaul: 2150, fscPerMile: 0.52, miles: 812, pick: "2026-11-03", drop: "2026-11-05", lane: "Fresno, CA to Phoenix, AZ" }),
    RC({ id: "F2", type: "rate con", title: "Revised rate confirmation that supersedes Rev 1", tags: ["rate con", "revision"], cls: "bt-typed",
      load: "9419354", linehaul: 2050, fscPerMile: 0, miles: 644, pick: "2026-11-06", drop: "2026-11-07", lane: "Dallas, TX to Memphis, TN", rev: { n: 2, old: 1900 },
      lumper: 150, why: "Only the latest revision counts, and a reimbursable lumper is paid against a receipt, not part of the agreed rate." }),
    { id: "F3", type: "bol", title: "Faxed bill of lading, noisy scan", tags: ["bol", "poor scan"], cls: "bt-fax",
      load: "9408812", pick: "2026-11-10", sig: "unsigned", bolNo: "B-90-55120", po: "PO 77314, PO 77320",
      why: "The load number is clear in the barcode line and smudged in the box." },
    { id: "F4", type: "pod", title: "Proof of delivery with a handwritten exception", tags: ["pod", "handwritten", "exception"], cls: "bt-typed",
      load: "9420113", drop: "2026-11-07", sig: "signed with exceptions", note: "2 cartons crushed, 1 pallet short. J.M.",
      why: "A signature next to an exception note is not a clean delivery." },
    { id: "F5", type: "pod", title: "Delivery receipt signed by the shipper only", tags: ["pod", "signature trap"], cls: "bt-fax",
      load: "9421460", drop: "2026-11-12", sig: "unsigned", shipperOnly: true,
      why: "The only signature is the shipper's from pickup. Nobody signed for receipt." },
    RC({ id: "F6", type: "rate con", title: "Multi-stop rate confirmation with a stop-off charge", tags: ["rate con", "multi-stop"], cls: "bt-typed",
      load: "9422075", linehaul: 3400, fscPerMile: 0.48, miles: 1130, pick: "2026-11-11", pick2: "2026-11-12", drop: "2026-11-14", lane: "Stockton, CA and Sacramento, CA to Salt Lake City, UT",
      extras: [["Stop-off, 2nd pickup", 75]], why: "The first pickup date is the pickup date, and the stop-off charge is part of the rate." }),
    { id: "F7", type: "pod", title: "POD with times: driver arrived early", tags: ["pod", "detention"], cls: "bt-typed",
      load: "9418827", drop: "2026-11-05", sig: "signed clean", times: { appt: "08:00", arrive: "07:10", depart: "11:55" },
      why: "Free time starts at the appointment, not at an early arrival." },
    { id: "F8", type: "pod", title: "POD with times: driver arrived late", tags: ["pod", "detention"], cls: "bt-hand",
      load: "9422075", drop: "2026-11-14", sig: "signed clean", times: { appt: "13:00", arrive: "13:40", depart: "16:10" } },
    { id: "F9", type: "bol", title: "BOL dated at pickup, signed at delivery two days later", tags: ["bol", "date trap"], cls: "bt-hand",
      load: "9423301", pick: "2026-11-16", drop: "2026-11-18", sig: "signed clean", bolNo: "B-90-56007", po: "PO 77402",
      why: "The BOL date is the pickup date. The delivery date is the one next to the consignee signature." },
  ];
  const us = (iso) => { const [y, m, d] = iso.split("-"); return `${m}/${d}/${y}`; };
  const short = (iso) => { const [, m, d] = iso.split("-"); return `${+m}/${+d}`; };

  function render(c) {
    if (c.type === "rate con") {
      const rows = [["Load #", c.load], ["Lane", esc(c.lane)], ["Pickup", us(c.pick) + (c.pick2 ? ` (stop 1) · ${us(c.pick2)} (stop 2)` : "")], ["Delivery", us(c.drop)], ["Miles", c.miles],
        ["Linehaul", money(c.linehaul)], ["Fuel surcharge", c.fscPerMile ? `$${c.fscPerMile.toFixed(2)}/mi × ${c.miles} mi` : "included in linehaul"],
        ...(c.extras || []).map((e) => [esc(e[0]), money(e[1])])];
      if (c.lumper) rows.push(["Lumper", `${money(c.lumper)} reimbursable with receipt`]);
      if (c.rev) rows.unshift([`<b>Rev ${c.rev.n}</b>`, `Supersedes Rev ${c.rev.n - 1} (was ${money(c.rev.old)} all-in)`]);
      return doc(c.cls, c.rev ? "REVISED RATE CONFIRMATION" : "RATE CONFIRMATION", kv(rows) + `<div class="small">Detention $${DET.perHour}/hr after ${DET.free / 60} hrs free from the later of arrival and appointment, per started 15 min. Carrier invoice must match this rate.</div>`);
    }
    if (c.type === "bol") {
      const load = c.cls === "bt-fax" ? `<span class="bt-smudge">94O88l2</span>` : c.load;
      return doc(c.cls, "STRAIGHT BILL OF LADING", kv([["BOL #", c.bolNo], ["Date", us(c.pick)], ["Shipper ref", c.po], ["Carrier load #", load], ["Pieces", "22 pallets"], ["Shipper signature", "<i>signed</i>"],
        ["Consignee signature", c.sig === "unsigned" ? "" : `<span class="bt-sig">R. Ortega</span> ${short(c.drop)}`]]) + (c.cls === "bt-fax" ? `<div class="mono small">*${c.load}*  ||| |||| | ||| ||</div>` : ""));
    }
    const t = c.times;
    const body = kv([["Load #", c.cls === "bt-hand" ? `<span class="bt-sig">${c.load}</span>` : c.load], ["Delivered", c.cls === "bt-hand" ? `<span class="bt-sig">${short(c.drop)}/26</span>` : us(c.drop)],
      ...(t ? [["Appointment", t.appt], ["In", t.arrive], ["Out", t.depart]] : []),
      ["Shipper signature", c.shipperOnly ? "<span class='bt-sig'>D. Lowe</span> (at pickup)" : "<i>signed at pickup</i>"],
      ["Received by", c.sig === "unsigned" ? "" : `<span class="bt-sig">K. Brandt</span>`]]) + (c.note ? `<div class="bt-sig">Exceptions: ${esc(c.note)}</div>` : "")
      + (t ? `<div class="small">Detention terms from rate con: $${DET.perHour}/hr after ${DET.free / 60} hrs free from the later of arrival and appointment, per started 15 min.</div>` : "");
    return doc(c.cls, "DELIVERY RECEIPT / POD", body);
  }

  const CASES = CASES_RAW.map((c) => {
    const e = { doc_type: c.type, load_no: c.load };
    if (c.type === "rate con") Object.assign(e, { rate: c.rate, pickup_date: c.pick, delivery_date: c.drop });
    if (c.type === "bol") Object.assign(e, { pickup_date: c.pick, signature: c.sig, ...(c.sig !== "unsigned" ? { delivery_date: c.drop } : {}) });
    if (c.type === "pod") Object.assign(e, { delivery_date: c.drop, signature: c.sig, ...(c.times ? { detention: detention(c.times).amount } : {}) });
    return { id: c.id, title: c.title, tags: c.tags, why: c.why, raw: c, expected: e };
  });
  const FIELDS = [
    { key: "doc_type", label: "Document type", type: "label" },
    { key: "load_no", label: "Load number", type: "text", critical: true },
    { key: "rate", label: "Agreed rate (all-in)", type: "num", tol: 0.01, critical: true },
    { key: "pickup_date", label: "Pickup date", type: "date" },
    { key: "delivery_date", label: "Delivery date", type: "date" },
    { key: "signature", label: "Receipt signature", type: "label" },
    { key: "detention", label: "Billable detention ($)", type: "num", tol: 0.01 },
  ];
  const ex = (id) => CASES.find((c) => c.id === id);
  const copy = () => Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const R1 = copy(), R2 = copy();
  const early = ex("F7").raw.times;
  // Release 1: drops fuel, keeps Rev 1, reads the smudge, misses exceptions and shipper-only signatures,
  // starts detention at an early arrival and dates delivery from the BOL date.
  Object.assign(R1.F1, { rate: ex("F1").raw.linehaul });
  Object.assign(R1.F2, { rate: ex("F2").raw.rev.old });
  Object.assign(R1.F3, { load_no: "94O88l2" });
  Object.assign(R1.F4, { signature: "signed clean" });
  Object.assign(R1.F5, { signature: "signed clean" });
  Object.assign(R1.F7, { detention: detention({ ...early, appt: early.arrive }).amount });
  Object.assign(R1.F9, { delivery_date: ex("F9").raw.pick });
  // Release 2: fixes those, still reads the smudged load number, newly drops the stop-off and takes the 2nd pickup date.
  Object.assign(R2.F3, { load_no: "9408B12" });
  Object.assign(R2.F6, { pickup_date: ex("F6").raw.pick2, rate: r2(ex("F6").raw.rate - 75) });

  window.addEventListener("DOMContentLoaded", () => {
    ReleaseScorer.mount({
      mount: "bt-scorer", slug: "burt-freight-docs", cases: CASES, fields: FIELDS,
      releases: { "Doc model v1 (synthetic)": R1, "Doc model v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b>${render(c.raw)}${c.raw.times ? `<div class="note small">Computed: clock starts ${Math.floor(detention(c.raw.times).start / 60)}:${String(detention(c.raw.times).start % 60).padStart(2, "0")}, ${Math.max(0, detention(c.raw.times).over)} min past free time, ${detention(c.raw.times).hours} h billable.</div>` : ""}`,
      criticalLabel: "Wrong load or wrong rate", criticalNote: "A wrong load number attaches the document to another shipment; a wrong rate flows into billing.",
      confusion: { field: "signature", labels: ["signed clean", "signed with exceptions", "unsigned"], note: "Only documents with a receipt signature box are counted." },
    });
  });
})();
