/* Document allocation test set (demo). Seventeen synthetic faxes, scans and emails for a small practice, with poor
   scans, near-identical patient names, a day/month date trap, multi-page letters, a letter that names a second person
   and one document for someone who is not a patient. Each has the correct patient, doctor and category. A scorer
   counts wrong-patient matches and documents left unfiled for any release, and a reference matcher in the page (fuzzy
   name match, OCR clean-up, date of birth, record number, address) shows the trade-off between the two as its
   threshold moves. Patients, doctors, clinics and results are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const GPS = { varga: "Dr Lena Varga", osei: "Dr Michael Osei", brennan: "Dr Hannah Brennan" };
  const P = (id, first, last, dob, mrn, addr, gp) => ({ id, first, last, dob, mrn, addr, gp });
  const PATIENTS = [
    P("P9001", "Jon", "Smyth", "14/03/1958", "900101", "12 Banksia Rd", "varga"),
    P("P9002", "John", "Smith", "02/07/1961", "900102", "7 Acacia Ct", "osei"),
    P("P9003", "John", "Smith", "23/11/1990", "900103", "14 Wattle St", "brennan"),
    P("P9004", "Maria", "Nguyen", "09/05/1975", "900104", "3 Grevillea Pl", "varga"),
    P("P9005", "Mariah", "Nguyen", "05/09/1975", "900105", "88 Kurrajong Ave", "osei"),
    P("P9006", "Aisha", "Rahman", "30/01/1984", "900106", "21 Bottlebrush Way", "brennan"),
    P("P9007", "Liam", "O'Connor", "12/08/2016", "900107", "5 Waratah St", "varga"),
    P("P9008", "Liam", "Connor", "01/12/1952", "900108", "40 Boronia Rd", "osei"),
    P("P9009", "Grace", "Kowalski", "18/04/1949", "900109", "9 Callistemon Dr", "brennan"),
    P("P9010", "Tevita", "Fifita", "27/10/1968", "900110", "61 Melaleuca St", "osei"),
    P("P9011", "Elena", "Petrova", "11/02/1993", "900111", "2 Lilly Pilly Ln", "varga"),
    P("P9012", "Sam", "Lee", "06/06/2001", "900112", "17 Hakea Cres", "brennan"),
  ];
  const D = (id, kind, tags, pages, gold) => ({ id, kind, tags, pages, gold });
  const DOCS = [
    D("D01", "fax", ["clean"], ["QUOLLA PATHOLOGY · Fax · Requesting Dr: Dr M. Osei", "Patient: SMITH, John · DOB 02/07/1961 · Full blood count: Hb 128 g/L, WCC 7.1, Plt 245. Within reference range."], { patient: "P9002", doctor: "osei", category: "Pathology" }),
    D("D02", "scan", ["poor scan", "same name"], ["[low-quality scan] B1LBYW00D IMAG1NG · CT ABD0MEN · Pat1ent: J0HN SM1TH · D.O.B 23/11/199O · Ref: Dr H. Brennan · No acute abnormality."], { patient: "P9003", doctor: "brennan", category: "Imaging" }),
    D("D03", "email", ["multi-page", "similar name"], ["From: rooms@eastmere-cardio.example · To: reception@practice.example · Subject: letter attached (2 pages)", "EASTMERE CARDIOLOGY · Dear Dr Varga, thank you for referring this gentleman.", "Re: Mr Jon Smyth, DOB 14/03/1958. Echo shows mild LV hypertrophy. Review in 6 months."], { patient: "P9001", doctor: "varga", category: "Specialist letter" }),
    D("D04", "fax", ["date trap", "similar name"], ["ST ONDINE HOSPITAL · Discharge summary · Patient: NGUYEN, Maria · DOB 09/05/1975 · Admitted 02/12/2026, discharged 05/12/2026 · GP: Dr L. Varga · Community-acquired pneumonia."], { patient: "P9004", doctor: "varga", category: "Discharge summary" }),
    D("D05", "fax", ["record number only", "similar name"], ["QUOLLA PATHOLOGY · Patient: L. O'CONNOR · MRN 900107 · Urine culture: no growth."], { patient: "P9007", doctor: "varga", category: "Pathology" }),
    D("D06", "fax", ["no date of birth", "same name"], ["WRENFIELD ORTHOPAEDICS · To: Dr Brennan · Re: John Smith of 14 Wattle St · Post-op review, wound healed, back to full duties."], { patient: "P9003", doctor: "brennan", category: "Specialist letter" }),
    D("D07", "scan", ["clean", "similar name"], ["BILBYWOOD IMAGING · X-ray left wrist · Patient: Liam O'Connor · DOB 12/08/2016 · Buckle fracture of the distal radius."], { patient: "P9007", doctor: "varga", category: "Imaging" }),
    D("D08", "email", ["addressed to another GP"], ["Dear Dr Osei, I reviewed Ms Elena Petrova, DOB 11/02/1993, at your request. Thyroid examination normal, no follow-up needed."], { patient: "P9011", doctor: "osei", category: "Specialist letter" }),
    D("D09", "email", ["admin"], ["From: claims@healthfund.example · Re: Sam Lee, DOB 06/06/2001 · Please complete the attached claim form and return it."], { patient: "P9012", doctor: "brennan", category: "Admin" }),
    D("D10", "fax", ["multi-page"], ["FAX COVER · Attention: Dr H. Brennan · 3 pages · From: Marrowgate Hospital", "Discharge summary · Patient: Grace Kowalski · DOB 18/04/1949 · Fall at home, no fracture.", "Signed, ward registrar, Marrowgate Hospital"], { patient: "P9009", doctor: "brennan", category: "Discharge summary" }),
    D("D11", "scan", ["poor scan"], ["[low-quality scan] TALL0WBY PATH0L0GY · Tev1ta F1fita · D0B 27/1O/1968 · HbA1c 7.9%"], { patient: "P9010", doctor: "osei", category: "Pathology" }),
    D("D12", "fax", ["requested by another GP"], ["QUOLLA PATHOLOGY · PETROVA, Elena · DOB 11/02/1993 · Requesting Dr: Dr H. Brennan · TSH 2.1 mIU/L"], { patient: "P9011", doctor: "brennan", category: "Pathology" }),
    D("D13", "email", ["first name only", "multi-page"], ["Hi, this is Aisha, DOB 30/01/1984, attaching the letter from the skin clinic as asked.", "Dear Dr Brennan, lesion on the left forearm excised, histology benign."], { patient: "P9006", doctor: "brennan", category: "Specialist letter" }),
    D("D14", "fax", ["not our patient", "similar name"], ["ST ONDINE HOSPITAL · Discharge summary · Patient: John Smyth · DOB 19/03/1987 · GP: Dr M. Osei · Appendicectomy, uneventful."], { patient: null }),
    D("D15", "email", ["similar name"], ["Dear Dr Osei, Re: Mr Liam Connor, DOB 01/12/1952. Atrial fibrillation, anticoagulant started."], { patient: "P9008", doctor: "osei", category: "Specialist letter" }),
    D("D16", "scan", ["date trap", "similar name"], ["BILBYWOOD IMAGING · Ultrasound pelvis · Mariah Nguyen · DOB 05/09/1975 · Requesting Dr: Dr M. Osei"], { patient: "P9005", doctor: "osei", category: "Imaging" }),
    D("D17", "email", ["second person named"], ["WRENFIELD MEMORY CLINIC · Dear Dr Brennan, Re: Mrs Grace Kowalski. Mild cognitive impairment, review in 12 months. Her neighbour and carer, John Smith (DOB 02/07/1961), was present and will help with her medicines."], { patient: "P9009", doctor: "brennan", category: "Specialist letter" }),
  ];
  // ---- reference matcher ----
  function jw(a, b) { // Jaro-Winkler similarity
    if (a === b) return 1; const m = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1), fa = [], fb = []; let k = 0, t = 0, c = 0;
    for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - m); j < Math.min(b.length, i + m + 1); j++) if (!fb[j] && a[i] === b[j]) { fa[i] = fb[j] = true; c++; break; }
    if (!c) return 0; for (let i = 0; i < a.length; i++) if (fa[i]) { while (!fb[k]) k++; if (a[i] !== b[k]) t++; k++; }
    const j = (c / a.length + c / b.length + (c - t / 2) / c) / 3; let l = 0; while (l < 4 && a[l] === b[l]) l++; return j + l * 0.1 * (1 - j);
  }
  const deOcrWord = (w) => w.replace(/0/g, "o").replace(/1/g, "i").replace(/5/g, "s");
  const words = (s) => s.split(/[^A-Za-z0-9']+/).filter((w) => /[A-Za-z]/.test(w)).map((w) => deOcrWord(w).toLowerCase().replace(/'/g, ""));
  const dates = (s) => (s.match(/[\dOoIl]{1,2}\/[\dOoIl]{1,2}\/[\dOoIl]{4}/g) || []).map((d) => d.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").split("/").map((x) => x.padStart(2, "0")).join("/"));
  const norm = (s) => s.toLowerCase().replace(/\./g, "").replace(/[a-z0-9]+/g, (w) => (/[a-z]{2}/.test(w) ? deOcrWord(w) : w));
  function scorePatients(doc) {
    const text = doc.pages.join(" \n "), w = words(text), ds = dates(text), n = norm(text), hasDob = /\bdob\b/.test(n);
    const pairs = w.slice(0, -1).map((x, i) => x + " " + w[i + 1]);
    return PATIENTS.map((p) => {
      const f = p.first.toLowerCase(), l = p.last.toLowerCase().replace(/'/g, "");
      const forms = [`${f} ${l}`, `${l} ${f}`, `${f[0]} ${l}`, `${l} ${f[0]}`];
      const name = Math.max(0, ...pairs.flatMap((x) => forms.map((y) => jw(x, y))));
      const dob = ds.includes(p.dob), mrn = text.includes(p.mrn), addr = n.includes(p.addr.toLowerCase());
      const s = 0.5 * name + (dob ? 0.35 : 0) + (mrn ? 0.4 : 0) + (addr ? 0.25 : 0) - (hasDob && ds.length && !dob ? 0.2 : 0);
      return { p, s: +s.toFixed(3), name: +name.toFixed(2), dob, mrn, addr };
    }).sort((a, b) => b.s - a.s);
  }
  function category(doc) {
    const t = norm(doc.pages.join(" "));
    if (/discharge summary/.test(t)) return "Discharge summary";
    if (/imaging|x-ray|\bct\b|ultrasound|\bmri\b/.test(t)) return "Imaging";
    if (/pathology|blood count|hba1c|\btsh\b|culture/.test(t)) return "Pathology";
    if (/dear dr|referring|review/.test(t)) return "Specialist letter";
    return "Admin";
  }
  function doctor(doc, patient) {
    const m = doc.pages.join(" ").match(/(?:Dear|Attention:?|To:?|Requesting Dr:?|Ref:?|GP:?)\s+Dr\.?\s+(?:[A-Z]\.\s+)?([A-Z][a-z]+)/);
    const k = m && m[1].toLowerCase(); return k && GPS[k] ? k : patient ? patient.gp : null;
  }
  function reference(th, margin) {
    const out = {}, info = {};
    for (const d of DOCS) {
      const c = scorePatients(d), ok = c[0].s >= th && c[0].s - c[1].s >= margin, pt = ok ? c[0].p : null;
      out[d.id] = { patient: pt ? pt.id : null, doctor: pt ? doctor(d, pt) : null, category: category(d) }; info[d.id] = c.slice(0, 2);
    }
    return { out, info };
  }
  // ---- two synthetic allocator releases ----
  const copy = () => Object.fromEntries(DOCS.map((d) => [d.id, { ...d.gold }]));
  const V1 = copy();
  Object.assign(V1.D02, { patient: null, doctor: null });            // could not read the poor scan
  Object.assign(V1.D03, { patient: null, doctor: null });            // read page 1 only
  Object.assign(V1.D04, { patient: "P9005", doctor: "osei" });        // read 09/05/1975 as 5 September
  Object.assign(V1.D06, { patient: "P9002", doctor: "osei" });        // first John Smith in the register
  Object.assign(V1.D08, { doctor: "varga" });                          // usual GP instead of the addressee
  Object.assign(V1.D12, { category: "Admin" });
  V1.D14 = { patient: "P9002", doctor: "osei", category: "Discharge summary" }; // filed a stranger's summary
  Object.assign(V1.D17, { patient: "P9002", doctor: "osei" });        // matched the carer's date of birth
  const V2 = copy();
  Object.assign(V2.D08, { doctor: "varga" });
  Object.assign(V2.D11, { patient: null, doctor: null });            // new OCR step drops the scan
  Object.assign(V2.D05, { patient: "P9008", doctor: "osei" });        // new name-first matching ignores the MRN
  V2.D14 = { patient: null, doctor: null, category: "Discharge summary" };
  // ---- scorer ----
  function score(rel) {
    const rows = DOCS.map((d) => {
      const g = d.gold, o = (rel || {})[d.id] || {}, got = o.patient || null; let res;
      if (!g.patient) res = got ? "wrong patient" : "right";
      else if (!got) res = "left unfiled";
      else if (got !== g.patient) res = "wrong patient";
      else res = "right";
      const docOk = !g.patient || res !== "right" || o.doctor === g.doctor, catOk = !g.patient || o.category === g.category;
      return { d, o, res, docOk, catOk, full: res === "right" && docOk && catOk };
    });
    const c = (f) => rows.filter(f).length;
    return { rows, full: c((r) => r.full), wrong: c((r) => r.res === "wrong patient"), unfiled: c((r) => r.res === "left unfiled"), doc: c((r) => !r.docOk), cat: c((r) => !r.catOk) };
  }
  const pname = (id) => { const p = PATIENTS.find((x) => x.id === id); return p ? `${p.first} ${p.last} (${p.dob})` : id ? id : "unfiled"; };
  function sweep() {
    const W = 600, H = 200, L = 36, B = 34, T = 10, R = 14, ths = []; for (let t = 0; t <= 1.0001; t += 0.025) ths.push(+t.toFixed(3));
    const mg = +document.getElementById("cg-mg").value, pts = ths.map((t) => { const s = score(reference(t, mg).out); return { t, w: s.wrong, u: s.unfiled }; }), hi = DOCS.length;
    const x = (t) => L + t * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Wrong-patient matches and unfiled documents by threshold">`;
    for (let v = 0; v <= hi; v += 4) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    for (let t = 0; t <= 1.0001; t += 0.2) s += `<text x="${x(t)}" y="${H - 16}" font-size="11" text-anchor="middle" fill="#5d6170">${t.toFixed(1)}</text>`;
    s += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">matcher threshold</text>`;
    const line = (k, col) => `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p[k]).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="2.4"/>`;
    const th = +document.getElementById("cg-th").value;
    s += line("w", "#b3261e") + line("u", "#c08a2c") + `<line x1="${x(th)}" x2="${x(th)}" y1="${T}" y2="${H - B}" stroke="#2f5bea" stroke-dasharray="4 3"/>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#b3261e;vertical-align:middle"></span> wrong-patient matches</span><span><span style="display:inline-block;width:12px;height:3px;background:#c08a2c;vertical-align:middle"></span> left unfiled</span><span class="note">dashed line = current threshold</span></div>`;
  }
  let cur = "Allocator v2 (synthetic)";
  const REL = () => ({ "Allocator v1 (synthetic)": V1, "Allocator v2 (synthetic)": V2, "Reference matcher (this page)": reference(+document.getElementById("cg-th").value, +document.getElementById("cg-mg").value).out });
  function render(fromBox) {
    const th = +document.getElementById("cg-th").value, mg = +document.getElementById("cg-mg").value; document.getElementById("cg-th-v").textContent = th.toFixed(2); document.getElementById("cg-mg-v").textContent = mg.toFixed(2);
    const rels = REL(), names = Object.keys(rels);
    document.getElementById("cg-tabs").innerHTML = names.map((n) => `<button data-r="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-r="__own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
    const ta = document.getElementById("cg-ta"); let rel;
    if (!fromBox && cur !== "__own") ta.value = JSON.stringify(rels[cur], null, 1);
    try { rel = JSON.parse(ta.value); document.getElementById("cg-msg").textContent = ""; } catch (e) { document.getElementById("cg-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(rel), info = cur === "Reference matcher (this page)" ? reference(th, mg).info : null;
    document.getElementById("cg-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Filed fully right</div><div class="stat">${s.full}/${DOCS.length}</div><div class="note">Right patient, doctor and category (or correctly left for a person).</div></div>
      <div class="card"><div class="label">Wrong-patient matches</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Filed to the wrong record, including a non-patient's document filed to someone.</div></div>
      <div class="card"><div class="label">Left unfiled · other errors</div><div class="stat">${s.unfiled} <small>unfiled · ${s.doc} wrong doctor · ${s.cat} wrong category</small></div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Reference matcher: errors as its threshold moves</div>${sweep()}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Doc</th><th>Trap</th><th>Correct</th><th>This release</th>${info ? "<th>Top two candidates</th>" : ""}</tr>${s.rows.map((r) => `<tr><td><b>${r.d.id}</b> <span class="note">${r.d.kind}</span></td><td class="small">${r.d.tags.map(esc).join(", ")}</td><td class="small">${esc(pname(r.d.gold.patient))}${r.d.gold.patient ? `<br>${esc(GPS[r.d.gold.doctor])} · ${esc(r.d.gold.category)}` : "<br>not a patient here, leave for a person"}</td><td class="small"><span class="pill ${r.full ? "good" : r.res === "wrong patient" ? "bad" : "warn"}">${r.full ? "right" : r.res !== "right" ? r.res : !r.docOk ? "wrong doctor" : "wrong category"}</span><br>${esc(pname(r.o.patient))}${r.o.patient ? ` · ${esc(GPS[r.o.doctor] || r.o.doctor || "no doctor")} · ${esc(r.o.category || "")}` : ""}</td>${info ? `<td class="small mono">${info[r.d.id].map((c) => `${c.p.id} ${c.s.toFixed(2)}`).join("<br>")}</td>` : ""}</tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cg-docs").innerHTML = `<div class="grid2"><div>${DOCS.map((d) => `<div class="case"><div class="meta">${d.id} · ${d.kind} · ${d.pages.length} page${d.pages.length > 1 ? "s" : ""}</div>${d.pages.map((p, i) => `<div class="small mono" style="margin-top:4px">${d.pages.length > 1 ? `p${i + 1}: ` : ""}${esc(p)}</div>`).join("")}</div>`).join("")}</div><div><div class="tablewrap"><table><tr><th>Patient register</th><th>DOB</th><th>MRN</th><th>Usual GP</th></tr>${PATIENTS.map((p) => `<tr><td>${p.id} ${esc(p.first)} ${esc(p.last)}<div class="note small">${esc(p.addr)}</div></td><td class="mono small">${p.dob}</td><td class="mono small">${p.mrn}</td><td class="small">${esc(GPS[p.gp])}</td></tr>`).join("")}</table></div></div></div>`;
    document.getElementById("cg-tabs").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (!b) return; cur = b.dataset.r; if (cur === "__own") document.getElementById("cg-ta").value = JSON.stringify({ D01: { patient: "P9002", doctor: "osei", category: "Pathology" } }, null, 1); render(cur === "__own"); };
    document.getElementById("cg-th").oninput = document.getElementById("cg-mg").oninput = () => render(false);
    document.getElementById("cg-go").onclick = () => render(true);
    render(false);
  });
})();
