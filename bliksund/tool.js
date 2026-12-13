/* Patient record completeness checks (demo). Reads anonymised ambulance patient records (synthetic JSON), flags
   missing required fields, out-of-range or inconsistent vital signs, medications without dose or time, timestamps
   out of order and handovers sent incomplete, and builds a monthly quality report per service. A self-test checks
   the checker against the defects that were deliberately planted in the synthetic records. Services, stations and
   records are invented; the plausibility limits are illustrative settings, not clinical guidance.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Rules (the part a customer would configure) ----------
  const RANGES = { hr: [20, 250, "/min"], rr: [4, 60, "/min"], spo2: [50, 100, "%"], sbp: [50, 260, "mmHg"], dbp: [20, 160, "mmHg"], gcs: [3, 15, ""], temp: [30, 43, "°C"] };
  const VITAL_REQUIRED = ["hr", "rr", "spo2", "sbp", "dbp", "gcs"];
  const BASE_REQUIRED = ["call_received", "dispatched", "on_scene", "patient_contact", "depart_scene", "priority", "age_band", "sex", "chief_complaint", "avpu", "crew"];
  const SEQUENCE = ["call_received", "dispatched", "on_scene", "patient_contact", "depart_scene", "at_hospital", "handover_time"];
  const CODES = { missing: "Missing required field", range: "Vital sign out of range", inconsistent: "Inconsistent vital signs", med_dose: "Medication without dose", med_time: "Medication without time", time_order: "Timestamp out of order", handover: "Handover sent incomplete" };
  const empty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
  const ts = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(String(s || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN; };

  function check(rec) {
    const out = [], add = (code, field, msg) => out.push({ code, field, msg });
    const req = BASE_REQUIRED.concat(rec.conveyed === true ? ["destination", "at_hospital", "handover_time"] : rec.conveyed === false ? ["non_conveyance_reason"] : ["conveyed"]);
    req.forEach((f) => { if (empty(rec[f])) add("missing", f, `${f} is empty`); });
    const V = Array.isArray(rec.vitals) ? rec.vitals : [];
    if (!V.length) add("missing", "vitals", "no set of vital signs recorded");
    else VITAL_REQUIRED.forEach((k) => { if (empty(V[0][k])) add("missing", `vitals[0].${k}`, `first vital set has no ${k}`); });
    V.forEach((v, j) => {
      Object.entries(RANGES).forEach(([k, [lo, hi, u]]) => { if (!empty(v[k]) && (typeof v[k] !== "number" || v[k] < lo || v[k] > hi || (k === "gcs" && v[k] % 1))) add("range", `vitals[${j}].${k}`, `${k} ${v[k]}${u} outside ${lo}-${hi}`); });
      if (typeof v.sbp === "number" && typeof v.dbp === "number" && v.sbp <= v.dbp) add("inconsistent", `vitals[${j}].sbp`, `systolic ${v.sbp} not above diastolic ${v.dbp}`);
    });
    const gcs = V.map((v) => v.gcs).filter((g) => typeof g === "number");
    if (rec.avpu === "A" && gcs.some((g) => g <= 8)) add("inconsistent", "avpu", `AVPU "A" but GCS ${Math.min(...gcs)}`);
    if (rec.avpu === "U" && gcs.some((g) => g >= 13)) add("inconsistent", "avpu", `AVPU "U" but GCS ${Math.max(...gcs)}`);
    const M = Array.isArray(rec.meds) ? rec.meds : [];
    M.forEach((m, i) => { if (empty(m.dose)) add("med_dose", `meds[${i}]`, `${m.name || "medication"} has no dose`); if (empty(m.time)) add("med_time", `meds[${i}]`, `${m.name || "medication"} has no time`); });
    let prev = null;
    SEQUENCE.forEach((f) => { const t = ts(rec[f]); if (isNaN(t)) return; if (prev && t < prev.t) add("time_order", f, `${f} ${rec[f].slice(11)} is before ${prev.f} ${rec[prev.f].slice(11)}`); else prev = { f, t }; });
    const start = ts(rec.patient_contact) || ts(rec.on_scene), end = ts(rec.handover_time) || ts(rec.depart_scene);
    const inWindow = (s) => isNaN(ts(s)) || ((isNaN(start) || ts(s) >= start) && (isNaN(end) || ts(s) <= end));
    V.forEach((v, j) => { if (!empty(v.time) && !inWindow(v.time)) add("time_order", `vitals[${j}].time`, `vital set ${j + 1} at ${String(v.time).slice(11)} is outside patient contact`); });
    M.forEach((m, i) => { if (!empty(m.time) && !inWindow(m.time)) add("time_order", `meds[${i}].time`, `${m.name} at ${String(m.time).slice(11)} is outside patient contact`); });
    if (rec.handover_sent === true && out.some((x) => x.code === "missing" || x.code === "med_dose" || x.code === "med_time")) add("handover", "handover", "handover was sent while required fields were missing");
    return out;
  }

  // ---------- Synthetic records with planted defects ----------
  const SERVICES = [
    { id: "QAS", name: "Quessly Ambulance Service", rate: [0.3, 0.26, 0.21], stations: ["Quessly North", "Quessly Harbour", "Quessly Ridge"] },
    { id: "AEM", name: "Ardvennick EMS", rate: [0.17, 0.19, 0.32], medBoost: 2, stations: ["Ardvennick Central", "Ardvennick West"] },
    { id: "TRS", name: "Toravelle Rescue", rate: [0.25, 0.24, 0.25], stations: ["Toravelle Mill", "Toravelle Bay", "Toravelle Fen"] },
  ];
  const MONTHS = ["2026-09", "2026-10", "2026-11"], MONTH_NAME = { "2026-09": "September 2026", "2026-10": "October 2026", "2026-11": "November 2026" };
  const COMPLAINTS = ["chest pain", "breathing difficulty", "fall", "abdominal pain", "dizziness", "allergic reaction", "low blood sugar", "headache"];
  const MEDS = [["paracetamol", "1 g", "oral"], ["salbutamol", "5 mg", "nebulised"], ["aspirin", "300 mg", "oral"], ["ondansetron", "4 mg", "IV"], ["oxygen", "2 L/min", "nasal"], ["glucose gel", "10 g", "oral"]];
  const r = rng(9137);
  const ri = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (a) => a[Math.floor(r() * a.length)];
  const fmt = (t) => new Date(t).toISOString().slice(0, 16);
  const RECORDS = [];
  let seq = 1;
  function makeRecord(S, month, mi) {
    const d0 = Date.UTC(2026, 8 + mi, ri(1, 28), ri(0, 23), ri(0, 59));
    let t = d0; const T = {}; T.call_received = t; t += ri(1, 4) * 6e4; T.dispatched = t; t += ri(6, 25) * 6e4; T.on_scene = t; t += ri(1, 4) * 6e4; T.patient_contact = t; t += ri(15, 40) * 6e4; T.depart_scene = t;
    const conveyed = r() < 0.7; if (conveyed) { t += ri(10, 30) * 6e4; T.at_hospital = t; t += ri(5, 20) * 6e4; T.handover_time = t; }
    const avpu = r() < 0.72 ? "A" : r() < 0.55 ? "V" : r() < 0.7 ? "P" : "U";
    const gcsR = { A: [14, 15], V: [12, 14], P: [8, 11], U: [3, 7] }[avpu];
    const end = conveyed ? T.handover_time : T.depart_scene, span = (end - T.patient_contact) / 6e4;
    const nv = ri(1, 3), vitals = [];
    for (let j = 0; j < nv; j++) { const sbp = ri(95, 158); vitals.push({ time: fmt(T.patient_contact + Math.round(((j + 0.3) / nv) * span * 0.9) * 6e4), hr: ri(52, 135), rr: ri(10, 30), spo2: ri(88, 100), sbp, dbp: ri(52, Math.min(105, sbp - 25)), gcs: ri(gcsR[0], gcsR[1]), temp: +(35.6 + r() * 3.4).toFixed(1) }); }
    const meds = []; const nm = r() < 0.45 ? ri(1, 2) : 0;
    for (let i = 0; i < nm; i++) { const [name, dose, route] = pick(MEDS); meds.push({ name, dose, route, time: fmt(T.patient_contact + ri(2, Math.max(3, Math.floor(span * 0.8))) * 6e4) }); }
    const rec = { record_id: `9-${S.id}-${String(seq++).padStart(4, "0")}`, service: S.id, station: pick(S.stations), month,
      call_received: fmt(T.call_received), dispatched: fmt(T.dispatched), on_scene: fmt(T.on_scene), patient_contact: fmt(T.patient_contact), depart_scene: fmt(T.depart_scene),
      ...(conveyed ? { at_hospital: fmt(T.at_hospital), handover_time: fmt(T.handover_time), destination: pick(["Receiving hospital H1", "Receiving hospital H2", "Receiving hospital H3"]) } : { non_conveyance_reason: pick(["treated on scene, advice given", "referred to own doctor", "declined transport after assessment"]) }),
      priority: pick(["1", "2", "2", "3"]), age_band: pick(["0-17", "18-39", "40-59", "60-79", "80+"]), sex: pick(["F", "M"]), chief_complaint: pick(COMPLAINTS), avpu, conveyed,
      vitals, meds, crew: [`9-C-${ri(10, 99)}`, `9-C-${ri(10, 99)}`], handover_sent: conveyed ? r() < 0.95 : false };
    return rec;
  }
  // Each planted defect: area (so two defects never touch the same thing), weight, and a function that applies it and
  // returns the issue the checker should raise.
  const DEFECTS = [
    { type: "missing", area: "admin", w: 3, ok: () => true, apply: (x) => { const f = pick(["chief_complaint", "priority", "age_band", "crew", x.conveyed ? "destination" : "non_conveyance_reason"]); delete x[f]; return ["missing", f]; } },
    { type: "missing", area: "vitals", w: 1.5, ok: () => true, apply: (x) => { const k = pick(["spo2", "rr", "sbp"]); delete x.vitals[0][k]; return ["missing", `vitals[0].${k}`]; } },
    { type: "missing", area: "times", w: 1, ok: () => true, apply: (x) => { delete x.patient_contact; return ["missing", "patient_contact"]; } },
    { type: "range", area: "vitals", w: 2, ok: () => true, apply: (x) => { const j = ri(0, x.vitals.length - 1), v = x.vitals[j]; const k = pick(x.avpu === "A" ? ["spo2", "sbp", "temp", "rr", "gcs"] : ["spo2", "sbp", "temp", "rr"]);
        if (k === "spo2") v.spo2 = ri(101, 104); else if (k === "sbp") v.sbp = v.sbp * 10; else if (k === "temp") v.temp = +(v.temp / 10).toFixed(2); else if (k === "rr") v.rr = 0; else v.gcs = 16; return ["range", `vitals[${j}].${k}`]; } },
    { type: "inconsistent", area: "vitals", w: 1.5, ok: () => true, apply: (x) => { if (x.avpu === "A" && r() < 0.5) { x.avpu = "U"; return ["inconsistent", "avpu"]; } const j = ri(0, x.vitals.length - 1), v = x.vitals[j]; [v.sbp, v.dbp] = [v.dbp, v.sbp]; return ["inconsistent", `vitals[${j}].sbp`]; } },
    { type: "med_dose", area: "meds", w: 1, ok: (x) => x.meds.length > 0, apply: (x) => { const i = ri(0, x.meds.length - 1); delete x.meds[i].dose; return ["med_dose", `meds[${i}]`]; } },
    { type: "med_time", area: "meds", w: 1.5, ok: (x) => x.meds.length > 0, apply: (x) => { const i = ri(0, x.meds.length - 1); delete x.meds[i].time; return ["med_time", `meds[${i}]`]; } },
    { type: "time_order", area: "times", w: 2, ok: () => true, apply: (x) => { const u = r();
        if (u < 0.4) { [x.dispatched, x.on_scene] = [x.on_scene, x.dispatched]; return ["time_order", "on_scene"]; }
        if (u < 0.7 && x.conveyed) { x.at_hospital = fmt(ts(x.depart_scene) - 5 * 6e4); return ["time_order", "at_hospital"]; }
        x.vitals[0].time = fmt(ts(x.patient_contact) - 10 * 6e4); return ["time_order", "vitals[0].time"]; } },
  ];
  SERVICES.forEach((S, si) => MONTHS.forEach((month, mi) => {
    const n = ri(55, 70);
    for (let k = 0; k < n; k++) {
      const x = makeRecord(S, month, mi); const planted = [];
      if (r() < S.rate[mi]) {
        const howMany = r() < 0.25 ? 2 : 1, used = new Set();
        for (let q = 0; q < howMany; q++) {
          const opts = DEFECTS.filter((d) => !used.has(d.area) && d.ok(x)); if (!opts.length) break;
          const wt = (d) => d.w * (S.medBoost && mi === 2 && d.area === "meds" ? S.medBoost * 3 : 1);
          let u = r() * opts.reduce((s, d) => s + wt(d), 0), d = opts[0]; for (const o of opts) { u -= wt(o); if (u <= 0) { d = o; break; } }
          used.add(d.area); planted.push(d.apply(x));
        }
      }
      if (x.handover_sent && planted.some(([c]) => c === "missing" || c === "med_dose" || c === "med_time")) planted.push(["handover", "handover"]);
      RECORDS.push({ rec: x, planted });
    }
  }));
  RECORDS.forEach((R) => (R.issues = check(R.rec)));

  // Self-test: every planted defect found, nothing flagged that was not planted.
  function selfTest() {
    let planted = 0, found = 0, extra = 0; const misses = [], extras = [];
    RECORDS.forEach((R) => {
      const want = new Set(R.planted.map(([c, f]) => c + "|" + f)), got = new Set(R.issues.map((i) => i.code + "|" + i.field));
      planted += want.size; want.forEach((k) => (got.has(k) ? found++ : misses.push(R.rec.record_id + " " + k)));
      got.forEach((k) => { if (!want.has(k)) { extra++; extras.push(R.rec.record_id + " " + k); } });
    });
    return { planted, found, extra, misses, extras };
  }

  // ---------- Report ----------
  const pct = (a, b) => (b ? (100 * a) / b : 0);
  function monthStats(sid, month) {
    const Rs = RECORDS.filter((R) => R.rec.service === sid && R.rec.month === month);
    const byCode = {}; Object.keys(CODES).forEach((c) => (byCode[c] = 0)); const missing = {}, stations = {};
    Rs.forEach((R) => { R.issues.forEach((i) => { byCode[i.code]++; if (i.code === "missing") missing[i.field] = (missing[i.field] || 0) + 1; });
      const st = (stations[R.rec.station] = stations[R.rec.station] || { n: 0, clean: 0, issues: 0, codes: {} }); st.n++; if (!R.issues.length) st.clean++; st.issues += R.issues.length; R.issues.forEach((i) => (st.codes[i.code] = (st.codes[i.code] || 0) + 1)); });
    const clean = Rs.filter((R) => !R.issues.length).length, issues = Rs.reduce((s, R) => s + R.issues.length, 0);
    return { Rs, n: Rs.length, clean, issues, byCode, missing, stations };
  }
  function render() {
    const sid = document.getElementById("bk-svc").value, month = document.getElementById("bk-month").value, mi = MONTHS.indexOf(month);
    const S = SERVICES.find((s) => s.id === sid), cur = monthStats(sid, month), prev = mi > 0 ? monthStats(sid, MONTHS[mi - 1]) : null;
    const delta = (a, b, unit, lowerIsBetter) => { if (b === null) return ""; const d = a - b; if (Math.abs(d) < 0.05) return `<span class="note">no change</span>`; const good = lowerIsBetter ? d < 0 : d > 0; return `<span class="pill ${good ? "good" : "bad"}">${d > 0 ? "+" : ""}${d.toFixed(unit === "%" ? 1 : 0)}${unit === "%" ? " pts" : ""} vs ${MONTH_NAME[MONTHS[mi - 1]].split(" ")[0]}</span>`; };
    const cleanPct = pct(cur.clean, cur.n), prevClean = prev ? pct(prev.clean, prev.n) : null;
    const trend = MONTHS.map((m) => { const s = monthStats(sid, m); return { m, p: pct(s.clean, s.n) }; });
    document.getElementById("bk-out").innerHTML = `
      <div class="grid3">
        <div class="card"><div class="label">Records complete and consistent</div><div class="stat">${cleanPct.toFixed(1)}% <small>${cur.clean} of ${cur.n}</small></div>${delta(cleanPct, prevClean, "%", false)}</div>
        <div class="card"><div class="label">Issues per 100 records</div><div class="stat">${pct(cur.issues, cur.n).toFixed(1)}</div>${delta(pct(cur.issues, cur.n), prev ? pct(prev.issues, prev.n) : null, "", true)}</div>
        <div class="card"><div class="label">Handovers sent incomplete</div><div class="stat" style="color:${cur.byCode.handover ? "var(--bad)" : "var(--good)"}">${cur.byCode.handover}</div>${delta(cur.byCode.handover, prev ? prev.byCode.handover : null, "", true)}</div>
      </div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Issues by check, ${esc(MONTH_NAME[month])}</div><table><tr><th>Check</th><th>This month</th><th>Previous</th></tr>${Object.entries(CODES).map(([c, l]) => `<tr><td>${l}</td><td class="mono" style="${cur.byCode[c] ? "background:var(--bad-soft)" : ""}">${cur.byCode[c]}</td><td class="mono">${prev ? prev.byCode[c] : "n/a"}</td></tr>`).join("")}</table></div>
        <div class="card"><div class="label">Most often missing</div>${Object.entries(cur.missing).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([f, n]) => `<div class="row" style="justify-content:space-between"><span class="mono">${esc(f)}</span><span class="mono">${n}</span></div>`).join("") || '<span class="note">nothing missing</span>'}
          <div class="label" style="margin-top:14px">Complete and consistent, by month</div>${trend.map((x) => `<div style="margin:6px 0"><div class="row small" style="justify-content:space-between"><span>${MONTH_NAME[x.m]}</span><span class="mono">${x.p.toFixed(1)}%</span></div><div class="bar"><span style="width:${x.p}%;background:${x.m === month ? "var(--accent)" : "#b9bfcc"}"></span></div></div>`).join("")}</div>
      </div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Station</th><th>Records</th><th>Complete and consistent</th><th>Issues</th><th>Most common issue</th></tr>${Object.entries(cur.stations).sort().map(([st, v]) => { const top = Object.entries(v.codes).sort((a, b) => b[1] - a[1])[0]; return `<tr><td>${esc(st)}</td><td class="mono">${v.n}</td><td class="mono">${pct(v.clean, v.n).toFixed(0)}%</td><td class="mono">${v.issues}</td><td class="small">${top ? `${CODES[top[0]]} (${top[1]})` : "none"}</td></tr>`; }).join("")}</table></div>
      <div class="label" style="margin-top:16px">Flagged records, ${esc(S.name)}, ${esc(MONTH_NAME[month])} (${cur.Rs.filter((R) => R.issues.length).length})</div>
      <div style="max-height:420px;overflow:auto">${cur.Rs.filter((R) => R.issues.length).map((R) => `<div class="case fail"><div class="meta">${R.rec.record_id} · ${esc(R.rec.station)} · ${esc(R.rec.chief_complaint || "complaint missing")} · ${R.rec.conveyed ? "conveyed" : "not conveyed"}</div>${R.issues.map((i) => `<div class="small"><span class="pill ${i.code === "handover" ? "bad" : "warn"}">${CODES[i.code]}</span> <span class="mono">${esc(i.field)}</span> <span class="note">${esc(i.msg)}</span></div>`).join("")}<details><summary class="small">Record</summary><pre style="max-height:240px">${esc(JSON.stringify(R.rec, null, 1))}</pre></details></div>`).join("")}</div>`;
  }
  function checkOwn() {
    const box = document.getElementById("bk-own-out"); let rec;
    try { rec = JSON.parse(document.getElementById("bk-own").value); } catch (e) { box.innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
    const iss = check(rec);
    box.innerHTML = iss.length ? iss.map((i) => `<div class="small"><span class="pill ${i.code === "handover" ? "bad" : "warn"}">${CODES[i.code]}</span> <span class="mono">${esc(i.field)}</span> <span class="note">${esc(i.msg)}</span></div>`).join("") : '<span class="pill good">no issues found</span>';
  }
  const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bk-svc").innerHTML = SERVICES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("");
    document.getElementById("bk-month").innerHTML = MONTHS.map((m) => `<option value="${m}"${m === "2026-11" ? " selected" : ""}>${MONTH_NAME[m]}</option>`).join("");
    ["bk-svc", "bk-month"].forEach((id) => (document.getElementById(id).oninput = render));
    const st = selfTest();
    document.getElementById("bk-self").innerHTML = `<span class="pill ${st.found === st.planted && !st.extra ? "good" : "bad"}">self-test</span> ${RECORDS.length} synthetic records, ${RECORDS.filter((R) => R.planted.length).length} with planted defects. The checker found <b>${st.found} of ${st.planted}</b> planted issues and flagged <b>${st.extra}</b> issues that were not planted.${st.misses.length ? " Missed: " + esc(st.misses.slice(0, 5).join("; ")) : ""}${st.extras.length ? " Extra: " + esc(st.extras.slice(0, 5).join("; ")) : ""}`;
    const sample = RECORDS.find((R) => R.issues.length >= 2) || RECORDS[0];
    document.getElementById("bk-own").value = JSON.stringify(sample.rec, null, 1);
    document.getElementById("bk-own-go").onclick = checkOwn;
    document.getElementById("bk-dl-csv").onclick = () => { const q = (v) => `"${String(v).replace(/"/g, '""')}"`; const sid = document.getElementById("bk-svc").value, month = document.getElementById("bk-month").value; const lines = [["record_id", "service", "station", "month", "check", "field", "detail"].join(",")]; RECORDS.filter((R) => R.rec.service === sid && R.rec.month === month).forEach((R) => R.issues.forEach((i) => lines.push([R.rec.record_id, sid, R.rec.station, month, i.code, i.field, i.msg].map(q).join(",")))); dl(`quality-${sid}-${month}.csv`, lines.join("\n"), "text/csv"); };
    document.getElementById("bk-dl-json").onclick = () => dl("synthetic-patient-records.json", JSON.stringify(RECORDS.map((R) => R.rec), null, 1), "application/json");
    render(); checkOwn();
  });
})();
