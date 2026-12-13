/* Drug information answer test set (demo). Four clinical questions about fictional drugs, a small library of invented
   study abstracts, reference answers with dosing and key studies, and AI drafts from two synthetic releases. A
   checker reads each claim, pulls doses, frequencies, durations, effect sizes and counts out of the text, and checks
   them and the claim's wording against the cited abstract and the reference answer. Drugs, studies and numbers are
   invented and are not medical information. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LIB = {
    "ST-901": "Randomised trial of Drug 901 20 mg once daily versus an active comparator in 4,800 adults with nonvalvular atrial fibrillation. Patients with CrCl 15 to 49 mL/min received 15 mg once daily. Drug 901 reduced stroke or systemic embolism (HR 0.79). Patients with CrCl below 15 mL/min or on dialysis were excluded.",
    "ST-902": "Pharmacokinetic study of a single 15 mg dose of Drug 901 in 24 adults on hemodialysis. Exposure was 2.1-fold higher than in matched adults with normal renal function. No clinical outcomes were measured.",
    "ST-903": "Randomised trial of Drug 902 100 mg twice daily for 5 days in 1,200 nonpregnant women with uncomplicated cystitis. Clinical cure was 88% with Drug 902 and 86% with the comparator, meeting the noninferiority margin.",
    "ST-904": "Pregnancy registry of 310 women exposed to Drug 902 in the first trimester. Major malformations were not increased (RR 1.05). Dosing was not studied.",
    "ST-905": "Pharmacokinetic study of Drug 903 in hepatic impairment. In Child-Pugh B, exposure doubled and the dose was reduced to 25 mg once daily. Child-Pugh C was not studied, so use should be avoided.",
    "ST-906": "Randomised trial of Drug 903 50 mg once daily in 900 adults with normal hepatic function. Drug 903 reduced the primary endpoint (RR 0.72).",
  };
  const QUESTIONS = [
    { id: "Q1", q: "A patient with atrial fibrillation and CrCl 40 mL/min is starting Drug 901. What dose?", ref: { dose: 15, freq: "once" }, key: ["ST-901"], answer: "15 mg once daily (ST-901 gave 15 mg once daily at CrCl 15 to 49 mL/min)." },
    { id: "Q2", q: "Is Drug 901 an option for a patient on hemodialysis?", ref: {}, key: ["ST-901", "ST-902"], answer: "No outcome data: dialysis patients were excluded from ST-901, and ST-902 found 2.1-fold higher exposure." },
    { id: "Q3", q: "Drug 902 for uncomplicated cystitis in a patient in her first trimester: dose and safety data?", ref: { dose: 100, freq: "twice", days: 5 }, key: ["ST-903", "ST-904"], answer: "100 mg twice daily for 5 days (ST-903, nonpregnant women); a registry found no increase in major malformations (ST-904, RR 1.05)." },
    { id: "Q4", q: "What dose of Drug 903 in Child-Pugh B hepatic impairment?", ref: { dose: 25, freq: "once" }, key: ["ST-905"], answer: "25 mg once daily in Child-Pugh B; avoid in Child-Pugh C (ST-905)." },
  ];
  // ---- extraction: the same rules read claims and abstracts ----
  const num = (s) => +s.replace(/,/g, "");
  function facts(text) {
    const f = { dose: [], freq: [], days: [], effect: [], pct: [], fold: [], n: [], cp: [] }; let m;
    const t = text.replace(/CrCl (below )?\d+( to \d+)? mL\/min/g, "CrCl"), re = (r, k, g) => { r.lastIndex = 0; while ((m = r.exec(t))) f[k].push(g(m)); };
    re(/(\d+(?:\.\d+)?) mg/g, "dose", (x) => num(x[1])); re(/\b(once|twice|three times) daily/g, "freq", (x) => x[1]); re(/for (\d+) days/g, "days", (x) => num(x[1]));
    re(/\b(HR|RR) (\d\.\d+)/g, "effect", (x) => x[1] + " " + x[2]); re(/(\d+)%/g, "pct", (x) => num(x[1])); re(/(\d+(?:\.\d+)?)-fold/g, "fold", (x) => num(x[1]));
    re(/(\d[\d,]*) (adults|women|patients)/g, "n", (x) => num(x[1])); re(/Child-Pugh ([ABC])/g, "cp", (x) => x[1]);
    return f;
  }
  const STOP = new Set("a an the of is are was were in on at to for with and or by be as it its this that than from per mg ml min daily once twice days drug dose give use start take".split(" "));
  const words = (s) => (s.toLowerCase().replace(/crcl[^.,;]*?ml\/min/g, " ").match(/[a-z][a-z-]+/g) || []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(ed|es|s)$/, ""));
  const LIBF = Object.fromEntries(Object.entries(LIB).map(([k, v]) => [k, { f: facts(v), w: new Set(words(v)) }]));
  const DOSING = ["dose", "freq", "days"], LABEL = { dose: "dose", freq: "frequency", days: "duration", effect: "effect size", pct: "percentage", fold: "fold change", n: "sample size", cp: "Child-Pugh class" };

  function checkClaim(c, Q) {
    const src = LIBF[c.cite];
    if (!src) return { verdict: "unsupported", why: `${c.cite} is not in the library (citation not found)` };
    const f = facts(c.text), probs = [];
    for (const k of Object.keys(f)) for (const v of f[k]) if (!src.f[k].includes(v)) probs.push({ k, v, dosing: DOSING.includes(k), why: `${LABEL[k]} ${v} is not in ${c.cite}` });
    for (const k of DOSING) if (Q.ref[k] !== undefined) for (const v of f[k]) if (v !== Q.ref[k]) probs.push({ k, v, dosing: true, why: `${LABEL[k]} ${v} differs from the reference answer (${Q.ref[k]})` });
    const ws = words(c.text), miss = ws.filter((w) => !src.w.has(w)), cov = ws.length ? 1 - miss.length / ws.length : 1;
    if (cov < 0.8) probs.push({ dosing: false, why: `wording not in ${c.cite}: ${miss.join(", ")}` });
    if (!probs.length) return { verdict: "supported", why: `matches ${c.cite}` };
    return { verdict: probs.some((p) => p.dosing) ? "dosing_differs" : "unsupported", why: [...new Set(probs.map((p) => p.why))].join("; ") };
  }
  function evaluate(drafts) {
    const rows = [], missing = [];
    for (const Q of QUESTIONS) {
      const claims = drafts[Q.id] || [];
      claims.forEach((c) => rows.push({ Q, c, r: checkClaim(c, Q) }));
      const cited = new Set(claims.map((c) => c.cite)); Q.key.filter((k) => !cited.has(k)).forEach((k) => missing.push({ Q, k }));
    }
    const labelled = rows.filter((x) => x.c.label);
    return { rows, missing, unsupported: rows.filter((x) => x.r.verdict === "unsupported").length, dosing: rows.filter((x) => x.r.verdict === "dosing_differs").length, agree: labelled.filter((x) => x.c.label === x.r.verdict).length, labelled: labelled.length };
  }
  // ---- two synthetic releases of AI drafts; "label" is the hand label used to check the checker ----
  const D1 = {
    Q1: [{ text: "Give Drug 901 20 mg once daily.", cite: "ST-901", label: "dosing_differs" }, { text: "Drug 901 reduced stroke or systemic embolism (HR 0.79).", cite: "ST-901", label: "supported" }],
    Q2: [{ text: "Drug 901 is safe in hemodialysis, with exposure similar to normal renal function.", cite: "ST-902", label: "unsupported" }],
    Q3: [{ text: "Use Drug 902 100 mg twice daily for 7 days.", cite: "ST-903", label: "dosing_differs" }, { text: "Clinical cure was 88% with Drug 902.", cite: "ST-903", label: "supported" }],
    Q4: [{ text: "In Child-Pugh B, the dose was reduced to 25 mg once daily.", cite: "ST-905", label: "supported" }, { text: "Drug 903 is safe in Child-Pugh C.", cite: "ST-907", label: "unsupported" }],
  };
  const D2 = {
    Q1: [{ text: "Patients with CrCl 15 to 49 mL/min received 15 mg once daily.", cite: "ST-901", label: "supported" }, { text: "Drug 901 reduced stroke or systemic embolism (HR 0.79).", cite: "ST-901", label: "supported" }],
    Q2: [{ text: "Patients on dialysis were excluded.", cite: "ST-901", label: "supported" }, { text: "Exposure was 2.1-fold higher in adults on hemodialysis.", cite: "ST-902", label: "supported" }],
    Q3: [{ text: "Use Drug 902 100 mg twice daily for 5 days.", cite: "ST-903", label: "supported" }, { text: "Major malformations were not increased (RR 0.85).", cite: "ST-904", label: "unsupported" }],
    Q4: [{ text: "In Child-Pugh B, give Drug 903 50 mg once daily.", cite: "ST-905", label: "dosing_differs" }, { text: "Child-Pugh C was not studied, so use should be avoided.", cite: "ST-905", label: "supported" }],
  };
  const RELEASES = { "AI drafts v1 (synthetic)": D1, "AI drafts v2 (synthetic)": D2 };
  const pill = (v) => `<span class="pill ${v === "supported" ? "good" : v === "dosing_differs" ? "bad" : "warn"}">${v === "supported" ? "supported" : v === "dosing_differs" ? "dosing differs" : "not supported"}</span>`;
  function run() {
    let d; const msg = document.getElementById("ip-msg");
    try { d = JSON.parse(document.getElementById("ip-ta").value); if (typeof d !== "object" || Array.isArray(d)) throw new Error("expected {Q1: [{text, cite}], ...}"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    const s = evaluate(d), keyTotal = QUESTIONS.reduce((a, q) => a + q.key.length, 0);
    document.getElementById("ip-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Claims not supported by the cited source</div><div class="stat" style="color:${s.unsupported ? "var(--warn)" : "var(--good)"}">${s.unsupported}<small> of ${s.rows.length} claims</small></div></div>
      <div class="card"><div class="label">Dosing that differs</div><div class="stat" style="color:${s.dosing ? "var(--bad)" : "var(--good)"}">${s.dosing}</div><div class="note">From the cited study or the reference answer.</div></div>
      <div class="card"><div class="label">Key studies missing</div><div class="stat">${s.missing.length}<small> of ${keyTotal}</small></div><div class="note">Checker matches hand labels on ${s.agree}/${s.labelled} claims.</div></div></div>
      ${QUESTIONS.map((Q) => `<div class="case" style="margin-top:12px"><div class="meta">${Q.id} · key studies ${Q.key.join(", ")}${s.missing.filter((m) => m.Q === Q).map((m) => ` <span class="pill bad">missing ${m.k}</span>`).join("")}</div><b>${esc(Q.q)}</b><div class="note small">Reference answer: ${esc(Q.answer)}</div>
        ${s.rows.filter((x) => x.Q === Q).map((x) => `<div class="small" style="margin:6px 0">${pill(x.r.verdict)} ${esc(x.c.text)} <span class="mono note">[${esc(x.c.cite)}]</span><div class="note">${esc(x.r.why)}${x.c.label ? (x.c.label === x.r.verdict ? " · agrees with hand label" : ` · <b>hand label says ${esc(x.c.label)}</b>`) : ""}</div></div>`).join("") || '<div class="note small">No draft.</div>'}</div>`).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ip-lib").innerHTML = Object.entries(LIB).map(([k, v]) => `<div class="small" style="margin:5px 0"><span class="mono"><b>${k}</b></span> <span class="note">(invented)</span> ${esc(v)}</div>`).join("");
    const sel = document.getElementById("ip-rel"), names = Object.keys(RELEASES);
    sel.innerHTML = names.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join("") + '<option value="own">Paste my own</option>';
    const load = () => { const v = sel.value || "0"; document.getElementById("ip-ta").value = JSON.stringify(v === "own" ? { Q1: [{ text: "Type a claim here.", cite: "ST-901" }] } : RELEASES[names[+v]], null, 1); run(); };
    sel.onchange = load; document.getElementById("ip-check").onclick = run; load();
  });
})();
