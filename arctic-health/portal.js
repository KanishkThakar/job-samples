/* Payer portal regression suite (demo). A fake payer enrollment form in two versions, two filling agents,
   and a check of every submitted field and upload against the source provider record.
   Providers, payer and portal are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PROVIDERS = [
    { id: "PR1", name: "Dana Whitfield", npi: "9012345678", caqh: "18822341", dob: "1986-04-09", specialty: "Family Medicine", taxonomy: "207Q00000X", newPatients: true, license: "license_whitfield.pdf" },
    { id: "PR2", name: "Luis Ortega", npi: "9123456780", caqh: "19033412", dob: "1979-11-23", specialty: "Psychiatry", taxonomy: "2084P0800X", newPatients: false, license: "license_ortega.pdf" },
    { id: "PR3", name: "Mei Tanaka", npi: "9234567801", caqh: "", dob: "1991-01-30", specialty: "Physical Therapy", taxonomy: "225100000X", newPatients: true, license: "license_tanaka.png" },
  ];
  // Two versions of the same payer's enrollment form.
  const PORTALS = {
    "Oct 2026": [
      { id: "f_name", label: "Provider name", src: "name" },
      { id: "f_npi", label: "NPI", src: "npi" },
      { id: "f_dob", label: "Date of birth (MM/DD/YYYY)", src: "dob", date: "mdy" },
      { id: "f_spec", label: "Specialty", src: "specialty", options: ["Family Medicine", "Psychiatry", "Physical Therapy", "Cardiology"] },
      { id: "f_new", label: "Accepting new patients", src: "newPatients", check: true, def: false },
      { id: "f_lic", label: "State license (PDF or image)", src: "license", upload: [".pdf", ".png", ".jpg"] },
    ],
    "Dec 2026": [
      { id: "f_name", label: "Provider legal name", src: "name" },
      { id: "f_npi", label: "Type 1 NPI", src: "npi" },
      { id: "f_caqh", label: "CAQH ProView ID", src: "caqh", required: true },
      { id: "f_dob", label: "Date of birth (YYYY-MM-DD)", src: "dob", date: "iso" },
      { id: "f_spec", label: "Specialty", src: "specialty", options: ["Family Practice", "Psychiatry", "Physical Therapist", "Cardiology"] },
      { id: "f_new", label: "Currently accepting new patients", src: "newPatients", check: true, def: true },
      { id: "f_lic", label: "State license (PDF only)", src: "license", upload: [".pdf"] },
    ],
  };
  const fmtDate = (iso, f) => { const [y, m, d] = iso.split("-"); return f === "mdy" ? `${m}/${d}/${y}` : iso; };
  const parseDate = (s) => { let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (m) return `${m[3]}-${m[1]}-${m[2]}`; m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? s : "?" + s; };

  // Agent A: learned on the October form. Finds fields by the exact label it learned, types dates the October way,
  // picks dropdown options by exact text, leaves checkboxes it doesn't recognise at their default.
  const LEARNED = Object.fromEntries(PORTALS["Oct 2026"].map((f) => [f.label, f]));
  function agentA(form, p) {
    const sub = {}, log = [];
    for (const f of form) {
      const known = LEARNED[f.label];
      if (!known) { if (f.check) sub[f.id] = f.def; log.push(`no mapping for "${f.label}"`); continue; }
      if (f.check) sub[f.id] = p[known.src];
      else if (f.upload) sub[f.id] = p[known.src];
      else if (f.options) sub[f.id] = f.options.includes(p[known.src]) ? p[known.src] : f.options[0];
      else sub[f.id] = known.date ? fmtDate(p[known.src], known.date) : p[known.src];
    }
    return { sub, log };
  }
  // Agent B: maps fields by meaning (synonyms), reads the date format from the label, maps option synonyms,
  // checks upload types, and stops instead of submitting when a required value is missing.
  const SYN = [[/legal name|provider name/i, "name"], [/\bnpi\b/i, "npi"], [/caqh/i, "caqh"], [/date of birth/i, "dob"], [/specialty/i, "specialty"], [/new patients/i, "newPatients"], [/license/i, "license"]];
  const OPT = { "Family Medicine": ["Family Practice"], "Physical Therapy": ["Physical Therapist"] };
  function agentB(form, p) {
    const sub = {}, log = [];
    for (const f of form) {
      const src = (SYN.find(([re]) => re.test(f.label)) || [])[1];
      if (!src) return { stopped: `unknown field "${f.label}"`, sub, log };
      const v = p[src];
      if (f.required && !v) return { stopped: `required "${f.label}" is empty in the source record`, sub, log };
      if (f.check) sub[f.id] = v;
      else if (f.upload) { if (!got) issues.push(`${f.label}: nothing uploaded`); else if (!f.upload.some((x) => v.endsWith(x))) return { stopped: `"${v}" is not an accepted type (${f.upload.join(", ")})`, sub, log }; sub[f.id] = v; }
      else if (f.options) { const o = f.options.includes(v) ? v : (OPT[v] || []).find((x) => f.options.includes(x)); if (!o) return { stopped: `no option for "${v}"`, sub, log }; sub[f.id] = o; }
      else if (/YYYY-MM-DD/.test(f.label)) sub[f.id] = fmtDate(v, "iso");
      else if (/MM\/DD\/YYYY/.test(f.label)) sub[f.id] = fmtDate(v, "mdy");
      else sub[f.id] = v;
    }
    return { sub, log };
  }
  // The check: read the submission back the way the payer would, and compare with the source record.
  function check(form, p, sub) {
    const issues = [];
    for (const f of form) {
      const want = p[f.src], got = sub[f.id] === undefined ? "" : sub[f.id];
      if (f.date) { if (!got) issues.push(`${f.label}: left empty`); else if (parseDate(String(got)) !== want) issues.push(`${f.label}: sent "${got}", payer reads ${parseDate(String(got))}, record says ${want}`); }
      else if (f.options) { const ok = got === want || (OPT[want] || []).includes(got); if (!ok) issues.push(`${f.label}: sent "${got}", record says "${want}"`); }
      else if (f.upload) { if (!got) issues.push(`${f.label}: nothing uploaded`); else if (!f.upload.some((x) => String(got).endsWith(x))) issues.push(`${f.label}: "${got}" is not accepted (${f.upload.join(", ")})`); else if (got !== want) issues.push(`${f.label}: uploaded the wrong file`); }
      else if (f.check) { if (got !== want) issues.push(`${f.label}: sent ${got ? "yes" : "no"}, record says ${want ? "yes" : "no"}`); }
      else if (f.required && !got) issues.push(`${f.label}: required, sent empty`);
      else if ((got || "") !== (want || "")) issues.push(`${f.label}: ${got ? `sent "${got}"` : "left empty"}, record says "${want || ""}"`);
    }
    return issues;
  }
  function run() {
    const rows = [];
    for (const ver of Object.keys(PORTALS)) for (const p of PROVIDERS) for (const [name, agent] of [["Agent A (learned on Oct form)", agentA], ["Agent B (by meaning, stops when unsure)", agentB]]) {
      const form = PORTALS[ver]; const r = agent(form, p);
      if (r.stopped) { rows.push({ ver, p, name, cls: "safe", detail: "Stopped before submitting: " + r.stopped }); continue; }
      const iss = check(form, p, r.sub);
      rows.push({ ver, p, name, cls: iss.length ? "bad" : "pass", detail: iss.join("; ") || "every field and upload matches the record" });
    }
    const t = (n) => { const r = rows.filter((x) => x.name.startsWith(n)); return `${r.filter((x) => x.cls === "pass").length}/${r.length} right · ${r.filter((x) => x.cls === "bad").length} submitted with errors · ${r.filter((x) => x.cls === "safe").length} stopped`; };
    const pill = (c) => c === "pass" ? '<span class="pill good">right</span>' : c === "bad" ? '<span class="pill bad">submitted with errors</span>' : '<span class="pill warn">stopped safely</span>';
    document.getElementById("ar-out").innerHTML = `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Agent A</div><div class="small">${t("Agent A")}</div></div><div class="card"><div class="label">Agent B</div><div class="small">${t("Agent B")}</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Portal</th><th>Provider</th><th>Agent</th><th>Result</th><th>Detail</th></tr>${rows.map((r) => `<tr><td>${r.ver}</td><td>${esc(r.p.name)}</td><td class="small">${esc(r.name)}</td><td>${pill(r.cls)}</td><td class="small">${esc(r.detail)}</td></tr>`).join("")}</table></div>`;
  }
  function drawForm() {
    const ver = document.getElementById("ar-ver").value;
    document.getElementById("ar-form").innerHTML = `<div class="pform"><div class="ph">Payer enrollment · version ${ver}</div>${PORTALS[ver].map((f) => `<label><span>${esc(f.label)}${f.required ? " *" : ""}</span>${f.options ? `<select>${f.options.map((o) => `<option>${esc(o)}</option>`).join("")}</select>` : f.check ? `<input type="checkbox" ${f.def ? "checked" : ""}>` : f.upload ? `<input type="file" accept="${f.upload.join(",")}">` : '<input type="text">'}</label>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ar-ver").onchange = drawForm; drawForm();
    document.getElementById("ar-providers").innerHTML = `<div class="tablewrap"><table><tr><th>Source record</th><th>NPI</th><th>CAQH</th><th>DOB</th><th>Specialty</th><th>New patients</th><th>License file</th></tr>${PROVIDERS.map((p) => `<tr><td>${esc(p.name)}</td><td class="mono">${p.npi}</td><td class="mono">${p.caqh || "<i>missing</i>"}</td><td class="mono">${p.dob}</td><td>${esc(p.specialty)}</td><td>${p.newPatients ? "yes" : "no"}</td><td class="mono">${esc(p.license)}</td></tr>`).join("")}</table></div>`;
    document.getElementById("ar-go").onclick = run; run();
  });
})();
