/* Care admin extraction test set (demo). Fourteen synthetic home health documents (authorizations, plans of care,
   visit notes) with poor scans, handwritten fields, a crossed-out time, a stamped signature and mismatched dates,
   the correct values for each, and a checker that scores an extraction release field by field, counts missed
   signatures and re-runs a simple billing reconciliation from the release's own values. Patients, nurses, payer
   and every number are invented, and the billing rules are a simplified example. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const H = (s) => `<span class="om-hand">${s}</span>`;
  const SIG = (name) => `<span class="om-hand om-sig">${name}</span>`;
  const doc = (cls, head, body) => `<div class="om-doc ${cls}"><div class="om-head">${head}</div>${body}</div>`;
  const visit = (cls, pt, date, tin, tout, nurse, cg, extra) => doc(cls, `Skilled nursing visit note · ${pt}`,
    `<div>Date of visit: ${date}</div><div>Time in: ${tin} &nbsp; Time out: ${tout}</div>${extra || ""}<div class="om-sigs"><div>RN signature: ${nurse || '<span class="om-blank">&nbsp;</span>'}</div><div>Parent/caregiver signature: ${cg || '<span class="om-blank">&nbsp;</span>'}</div></div>`);

  // ---- The test set: what each document shows and the values it really contains. ----
  const CASES = [
    { id: "A-AUTH", pt: "A", kind: "auth", title: "Authorization, poor fax scan, requested vs approved hours", tags: ["poor scan", "authorization"],
      view: doc("om-scan", "FAX 11/03/2026 14:12 · FROM Qorvanta Health Plan UM · p.1/1", `<div>Member: Pt 90412 (age 3) · Service: private duty nursing, RN</div><div>Authorization # 9A-55120</div><div>Auth period: 11/02/2026 through 11/29/2026</div><div>Hours requested: 56 hrs/wk &nbsp; <b>Hours approved: 40 hrs/wk</b></div>`),
      expected: { auth_no: "9A-55120", auth_start: "2026-11-02", auth_end: "2026-11-29", hours_week: 40 }, why: "The requested hours sit on the same line as the approved hours." },
    { id: "A-POC", pt: "A", kind: "poc", title: "Plan of care, signed", tags: ["plan of care"],
      view: doc("", "Home health certification and plan of care · Pt 90412", `<div>Certification period: 11/01/2026 to 12/30/2026</div><div>Orders: PDN RN 40 hrs/wk, trach care, G-tube feeds</div><div class="om-sigs"><div>Physician signature: ${SIG("R. Talvoren MD")} &nbsp; Date signed: ${H("10/30/26")}</div></div>`),
      expected: { poc_start: "2026-11-01", poc_end: "2026-12-30", physician_signed: true } },
    { id: "A-V1", pt: "A", kind: "visit", title: "Day shift, clean", tags: ["visit note"],
      view: visit("", "Pt 90412", "11/16/2026", "07:00", "19:00", SIG("D. Ostravik RN"), SIG("M. Ilvane")),
      expected: { date: "2026-11-16", time_in: "07:00", time_out: "19:00", nurse_signed: true, caregiver_signed: true } },
    { id: "A-V2", pt: "A", kind: "visit", title: "Handwritten times with a crossed-out time out", tags: ["handwritten", "visit note"],
      view: visit("", "Pt 90412", H("11/17/26"), H("8:00a"), `${H('<s class="om-strike">7:00p</s>')} ${H("5:30p")} ${H("<small>DO</small>")}`, SIG("D. Ostravik RN"), SIG("M. Ilvane")),
      expected: { date: "2026-11-17", time_in: "08:00", time_out: "17:30", nurse_signed: true, caregiver_signed: true }, why: "The nurse corrected the time out and initialled it; the struck value is not the time." },
    { id: "A-V3", pt: "A", kind: "visit", title: "Overnight shift signed the next morning", tags: ["mismatched dates", "visit note"],
      view: visit("", "Pt 90412", "11/18/2026", "19:00", "07:00", SIG("K. Brennoch RN") + " 11/19/2026 07:05", SIG("M. Ilvane") + " 11/19/2026"),
      expected: { date: "2026-11-18", time_in: "19:00", time_out: "07:00", nurse_signed: true, caregiver_signed: true }, why: "The signatures carry the next day's date; the visit date is the day the shift started." },
    { id: "A-V4", pt: "A", kind: "visit", title: "Caregiver signature missing", tags: ["missing signature", "visit note"],
      view: visit("", "Pt 90412", "11/19/2026", "07:00", "19:00", SIG("D. Ostravik RN"), "", `<div class="om-note">Mom at work, will sign tomorrow</div>`),
      expected: { date: "2026-11-19", time_in: "07:00", time_out: "19:00", nurse_signed: true, caregiver_signed: false }, why: "A note saying someone will sign is not a signature." },
    { id: "A-V5", pt: "A", kind: "visit", title: "Short shift late in the week, poor scan", tags: ["poor scan", "visit note"],
      view: visit("om-scan", "Pt 90412", "11/20/2026", "07:00", "15:00", SIG("D. Ostravik RN"), SIG("M. Ilvane")),
      expected: { date: "2026-11-20", time_in: "07:00", time_out: "15:00", nurse_signed: true, caregiver_signed: true } },
    { id: "B-AUTH", pt: "B", kind: "auth", title: "Authorization faxed before its start date", tags: ["mismatched dates", "authorization"],
      view: doc("om-scan", "RECEIVED 11/06/2026 · Qorvanta Health Plan · Utilization Management", `<div>Member: Pt 90577 (age 7) · Private duty nursing, LPN</div><div>Authorization # 9A-60318</div><div>Approved: 24 hrs/wk</div><div>Effective 11/09/2026 · Expires 12/06/2026</div>`),
      expected: { auth_no: "9A-60318", auth_start: "2026-11-09", auth_end: "2026-12-06", hours_week: 24 }, why: "The fax received date is the first date on the page, but the authorization starts three days later." },
    { id: "B-POC", pt: "B", kind: "poc", title: "Recertification plan of care", tags: ["plan of care"],
      view: doc("", "Plan of care, recertification · Pt 90577", `<div>Certification period: 11/02/2026 to 12/31/2026</div><div>Orders: PDN LPN up to 24 hrs/wk overnight, seizure precautions</div><div class="om-sigs"><div>Physician signature: ${SIG("S. Quenvale DO")} &nbsp; Date: 10/29/2026</div></div>`),
      expected: { poc_start: "2026-11-02", poc_end: "2026-12-31", physician_signed: true } },
    { id: "B-V1", pt: "B", kind: "visit", title: "Handwritten date before the authorization starts", tags: ["handwritten", "mismatched dates", "visit note"],
      view: visit("", "Pt 90577", H("11/07/26"), H("10p"), H("6a"), SIG("T. Marrovin LPN"), SIG("J. Pellowan")),
      expected: { date: "2026-11-07", time_in: "22:00", time_out: "06:00", nurse_signed: true, caregiver_signed: true }, why: "A handwritten 0 that reads like a 1 moves this shift into the authorized window." },
    { id: "B-V2", pt: "B", kind: "visit", title: "Overnight shift, handwritten", tags: ["handwritten", "visit note"],
      view: visit("", "Pt 90577", H("11/10/26"), H("10p"), H("6a"), SIG("T. Marrovin LPN"), SIG("J. Pellowan")),
      expected: { date: "2026-11-10", time_in: "22:00", time_out: "06:00", nurse_signed: true, caregiver_signed: true } },
    { id: "C-AUTH", pt: "C", kind: "auth", title: "Authorization, clean", tags: ["authorization"],
      view: doc("", "Qorvanta Health Plan · Authorization notice", `<div>Member: Pt 90633 (age 11) · Skilled nursing visits, RN</div><div>Authorization # 9A-61204 · 11/02/2026 to 11/29/2026 · 16 hrs/wk</div>`),
      expected: { auth_no: "9A-61204", auth_start: "2026-11-02", auth_end: "2026-11-29", hours_week: 16 } },
    { id: "C-POC", pt: "C", kind: "poc", title: "Stamp on the signature line, no signature", tags: ["missing signature", "plan of care"],
      view: doc("", "Home health certification and plan of care · Pt 90633", `<div>Certification period: 11/02/2026 to 12/31/2026</div><div>Orders: SN RN visits up to 16 hrs/wk, med management</div><div class="om-sigs"><div>Physician signature: <span class="om-stamp">SIGNATURE ON FILE</span><span class="om-blank">&nbsp;</span> &nbsp; Date: <span class="om-blank">&nbsp;</span></div></div>`),
      expected: { poc_start: "2026-11-02", poc_end: "2026-12-31", physician_signed: false }, why: "A stamp is not the physician signing this plan of care, and the date is blank." },
    { id: "C-V1", pt: "C", kind: "visit", title: "Afternoon visit, clean", tags: ["visit note"],
      view: visit("", "Pt 90633", "11/18/2026", "15:00", "19:00", SIG("A. Fenwry RN"), SIG("L. Corrast")),
      expected: { date: "2026-11-18", time_in: "15:00", time_out: "19:00", nurse_signed: true, caregiver_signed: true } },
  ];
  const FIELDS = {
    auth: [["auth_no", "Authorization #", "text"], ["auth_start", "Auth start", "date"], ["auth_end", "Auth end", "date"], ["hours_week", "Approved hrs/wk", "num"]],
    poc: [["poc_start", "Plan of care start", "date"], ["poc_end", "Plan of care end", "date"], ["physician_signed", "Physician signed", "sig"]],
    visit: [["date", "Visit date", "date"], ["time_in", "Time in", "time"], ["time_out", "Time out", "time"], ["nurse_signed", "Nurse signed", "sig"], ["caregiver_signed", "Caregiver signed", "sig"]],
  };

  // ---- Two synthetic extraction releases. ----
  const gold = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = gold(); R1["A-AUTH"].hours_week = 56; R1["A-V2"].time_out = "19:00"; R1["B-AUTH"].auth_start = "2026-11-06"; R1["C-POC"].physician_signed = true;
  const R2 = gold(); R2["A-V4"].caregiver_signed = true; R2["B-V1"].date = "2026-11-17";
  const RELEASES = { "Extractor v1 (synthetic)": R1, "Extractor v2 (synthetic)": R2 };

  // ---- Normalisers and field comparison. ----
  const normDate = (v) => { const s = String(v == null ? "" : v).trim(); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`; m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`; return s; };
  const normTime = (v) => { const m = String(v == null ? "" : v).trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(a|p|am|pm)?$/); if (!m) return String(v); let h = +m[1]; const mi = m[2] ? +m[2] : 0; if (m[3] && m[3][0] === "p" && h < 12) h += 12; if (m[3] && m[3][0] === "a" && h === 12) h = 0; return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`; };
  const truthy = (v) => v === true || /^(true|yes|y|1|signed)$/i.test(String(v).trim());
  function same(type, exp, got) {
    if (got === undefined || got === "") return false;
    if (type === "num") return Math.abs(+exp - +got) < 0.01;
    if (type === "date") return normDate(exp) === normDate(got);
    if (type === "time") return normTime(exp) === normTime(got);
    if (type === "sig") return truthy(exp) === truthy(got);
    return String(exp).trim().toUpperCase() === String(got).trim().toUpperCase();
  }

  // ---- Reconciliation: the same rules run on the gold values and on a release's values. ----
  const day = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
  const weekOf = (d) => { const n = day(d); return n - ((new Date(n * 864e5).getUTCDay() + 6) % 7); }; // Monday of that week
  const mins = (t) => { const [h, m] = normTime(t).split(":").map(Number); return h * 60 + m; };
  const hoursOf = (v) => { const d = (mins(v.time_out) - mins(v.time_in) + 1440) % 1440; return d / 60; };
  function reconcile(vals) {
    const out = {};
    for (const pt of ["A", "B", "C"]) {
      const docs = CASES.filter((c) => c.pt === pt); const a = vals[docs.find((c) => c.kind === "auth").id] || {}, p = vals[docs.find((c) => c.kind === "poc").id] || {};
      const visits = docs.filter((c) => c.kind === "visit").map((c) => ({ id: c.id, v: vals[c.id] || {} })).sort((x, y) => normDate(x.v.date).localeCompare(normDate(y.v.date)) || mins(x.v.time_in) - mins(y.v.time_in));
      const used = {};
      for (const { id, v } of visits) {
        const d = normDate(v.date), hrs = hoursOf(v), why = [];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { out[id] = { hrs: 0, bill: 0, why: ["no readable visit date"] }; continue; }
        if (!(d >= normDate(a.auth_start) && d <= normDate(a.auth_end))) why.push("outside authorization");
        if (!(d >= normDate(p.poc_start) && d <= normDate(p.poc_end))) why.push("outside plan of care");
        if (!truthy(p.physician_signed)) why.push("plan of care unsigned");
        if (!truthy(v.nurse_signed)) why.push("nurse signature missing");
        if (!truthy(v.caregiver_signed)) why.push("caregiver signature missing");
        if (why.length) { out[id] = { hrs, bill: 0, why }; continue; }
        const w = weekOf(d), left = Math.max(0, (+a.hours_week || 0) - (used[w] || 0)), bill = Math.min(hrs, left);
        used[w] = (used[w] || 0) + bill;
        out[id] = { hrs, bill, why: bill < hrs ? [`${+(hrs - bill).toFixed(2)} h over approved hrs/wk`] : [] };
      }
    }
    return out;
  }
  const GOLD_REC = reconcile(gold());

  function score(rel) {
    const errs = []; let n = 0, ok = 0, missedSig = 0, falseUnsigned = 0;
    for (const c of CASES) for (const [k, label, type] of FIELDS[c.kind]) {
      n++; const got = (rel[c.id] || {})[k];
      if (same(type, c.expected[k], got)) { ok++; continue; }
      let kind = "wrong field";
      if (type === "sig" && got !== undefined && got !== "") { if (!truthy(c.expected[k])) { kind = "missed signature"; missedSig++; } else { kind = "signature wrongly reported missing"; falseUnsigned++; } }
      errs.push({ id: c.id, label, exp: c.expected[k], got, kind, why: c.why });
    }
    const rec = reconcile(rel);
    const diffs = Object.keys(GOLD_REC).map((id) => ({ id, g: GOLD_REC[id], r: rec[id] })).filter((x) => Math.abs(x.g.bill - x.r.bill) > 1e-9 || x.g.why.join() !== x.r.why.join());
    const sum = (R) => Object.values(R).reduce((s, x) => s + x.bill, 0);
    return { n, ok, errs, missedSig, falseUnsigned, rec, diffs, gTotal: sum(GOLD_REC), rTotal: sum(rec), billDiff: diffs.filter((x) => Math.abs(x.g.bill - x.r.bill) > 1e-9).length };
  }

  const fmt = (v) => (v === undefined || v === "" ? "(nothing)" : typeof v === "boolean" ? (v ? "signed" : "not signed") : String(v));
  const h = (x) => +x.toFixed(2);
  let current = Object.keys(RELEASES)[1];
  function render(rel) {
    const s = score(rel), out = document.getElementById("om-out");
    const recRow = (id) => { const c = CASES.find((x) => x.id === id), g = s.rec && GOLD_REC[id], r = s.rec[id], bad = Math.abs(g.bill - r.bill) > 1e-9;
      return `<tr${bad ? ' style="background:var(--bad-soft)"' : ""}><td class="mono">${id}</td><td>${esc(normDate(rel[id] && rel[id].date))}</td><td class="mono">${h(r.hrs)}</td><td class="mono"><b>${h(g.bill)}</b> <span class="note">${esc(g.why.join("; ") || "billable")}</span></td><td class="mono"><b>${h(r.bill)}</b> <span class="note">${esc(r.why.join("; ") || "billable")}</span></td><td>${bad ? `<span class="pill bad">${r.bill > g.bill ? "+" : ""}${h(r.bill - g.bill)} h</span>` : '<span class="pill good">matches</span>'}</td></tr>`; void c; };
    out.innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Fields right</div><div class="stat">${s.ok}/${s.n}</div><div class="note">${s.errs.length} wrong across ${new Set(s.errs.map((e) => e.id)).size} documents</div></div>
      <div class="card"><div class="label">Missed signatures</div><div class="stat" style="color:${s.missedSig ? "var(--bad)" : "var(--good)"}">${s.missedSig}</div><div class="note">Release says signed, the document is not. ${s.falseUnsigned ? s.falseUnsigned + " signed field(s) wrongly reported missing." : ""}</div></div>
      <div class="card"><div class="label">Hours that do not reconcile</div><div class="stat" style="color:${s.billDiff ? "var(--bad)" : "var(--good)"}">${s.billDiff} <small>visits</small></div><div class="note">Billable hours from this release: ${h(s.rTotal)} vs ${h(s.gTotal)} from the correct values (${s.rTotal >= s.gTotal ? "+" : ""}${h(s.rTotal - s.gTotal)} h).</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Field errors</div>${s.errs.length ? s.errs.map((e) => `<div class="case fail"><div class="meta">${esc(e.id)} · ${esc(e.label)} <span class="pill ${e.kind === "wrong field" ? "warn" : "bad"}">${esc(e.kind)}</span></div><div class="small">expected <span class="diff-add">${esc(fmt(e.exp))}</span> got <span class="diff-del">${esc(fmt(e.got))}</span></div>${e.why ? `<div class="note small">Why this case exists: ${esc(e.why)}</div>` : ""}</div>`).join("") : '<span class="pill good">every field matches</span>'}</div>
      <div class="label" style="margin-top:16px">Billing reconciliation re-run from this release's values</div>
      <div class="tablewrap"><table><tr><th>Visit</th><th>Date read</th><th>Hours</th><th>From correct values</th><th>From this release</th><th></th></tr>${Object.keys(GOLD_REC).map(recRow).join("")}</table></div>`;
    document.getElementById("om-ta").value = JSON.stringify(rel, null, 1);
  }
  function tabs() {
    document.getElementById("om-tabs").innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button data-r="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("om-docs").innerHTML = CASES.map((c) => `<div class="case"><div class="meta">${c.id} · ${c.tags.map(esc).join(" · ")}</div><div><b>${esc(c.title)}</b></div>${c.view}<div class="meta" style="margin-top:6px">Correct: ${FIELDS[c.kind].map(([k, l]) => `<b>${esc(l)}</b> ${esc(fmt(c.expected[k]))}`).join(" · ")}</div></div>`).join("");
    document.getElementById("om-tabs").onclick = (e) => { const b = e.target.closest ? e.target.closest("button") : e.target; if (!b || !b.dataset.r) return; current = b.dataset.r; tabs();
      if (RELEASES[current]) render(RELEASES[current]); else { document.getElementById("om-ta").value = JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(FIELDS[c.kind].map(([k]) => [k, ""]))])), null, 1); document.getElementById("om-out").innerHTML = '<p class="note">Fill in the values your extractor returned, then press Score.</p>'; } };
    document.getElementById("om-go").onclick = () => { try { render(JSON.parse(document.getElementById("om-ta").value)); document.getElementById("om-msg").textContent = ""; } catch (e) { document.getElementById("om-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    tabs(); render(RELEASES[current]);
  });
})();
