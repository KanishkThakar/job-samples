/* Documentation gap test set (demo). Five invented EU MDR technical documentation packages, reduced to document
   metadata, intended purpose statements, references and a GSPR checklist, with gaps seeded in four of them. A rule
   checker computes the expected findings; any release's findings are matched to them and scored for gaps missed,
   false findings and wrong requirement links. Devices, manufacturers' documents, revisions and findings are invented;
   requirement numbers follow Regulation (EU) 2017/745 Annex I and Annex II, and the superseded references listed are
   real superseded editions. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const REQ = { DD: "Annex II 1.1", IFU: "GSPR 23", LBL: "GSPR 23", RMF: "GSPR 3", CER: "Annex II 6.1", SVV: "GSPR 17.2", BIO: "GSPR 10", STER: "GSPR 11", MECH: "GSPR 14" };
  const REQ_NAMES = { "Annex II 1.1": "Device description, including intended purpose", "Annex II 6.1": "Pre-clinical and clinical data", "GSPR 3": "Risk management system", "GSPR 10": "Chemical, physical and biological properties", "GSPR 11": "Infection and microbial contamination", "GSPR 14": "Construction of devices and interaction with their environment", "GSPR 17.2": "Software life cycle, verification and validation", "GSPR 23": "Label and instructions for use" };
  const SUPERSEDED = { "93/42/EEC": "Regulation (EU) 2017/745", "ISO 14971:2007": "ISO 14971:2019", "ISO 13485:2003": "ISO 13485:2016", "MEDDEV 2.7/1 rev 3": "MEDDEV 2.7/1 rev 4" };
  const P = (indication, population, user, environment) => ({ indication, population, user, environment });
  // doc: [id, kind, title, rev, refs, purpose|null, addresses]. addresses = requirements the document actually supports.
  const d = (id, kind, title, rev, refs, purpose, extra) => ({ id, kind, title, rev, refs, purpose, addresses: [REQ[kind]].concat((extra || [])) });
  const PACKAGES = [
    { id: "P1", device: "Vornalex ECG patch", docs: [
      d("DD-1", "DD", "Device description", "D", ["Regulation (EU) 2017/745"], P("continuous ECG recording for up to 7 days for later review by a clinician", "adults", "clinicians and patients", "home and clinic")),
      d("IFU-1", "IFU", "Instructions for use", "E", [], P("continuous ECG recording for up to 7 days for later review by a clinician", "adults and children over 12", "clinicians and patients", "home and clinic")),
      d("RMF-1", "RMF", "Risk management file", "C", ["ISO 14971:2019"], null),
      d("CER-1", "CER", "Clinical evaluation report", "B", ["MEDDEV 2.7/1 rev 4", "IFU-1 rev C"], P("continuous ECG recording for up to 7 days for later review by a clinician", "adults", "clinicians and patients", "home and clinic")),
      d("SVV-1", "SVV", "Software verification and validation report", "A", ["IEC 62304"], null),
      d("BIO-1", "BIO", "Biocompatibility evaluation (skin contact)", "A", [], null)],
      checklist: [["GSPR 3", ["RMF-1"]], ["GSPR 10", ["BIO-1"]], ["GSPR 17.2", ["SVV-1"]], ["GSPR 23", ["IFU-1"]]] },
    { id: "P2", device: "Quidra infusion set", docs: [
      d("DD-2", "DD", "Device description", "C", ["Regulation (EU) 2017/745"], P("delivery of fluids and medicines into a vein", "adults and children", "healthcare professionals", "hospital")),
      d("IFU-2", "IFU", "Instructions for use", "D", [], P("delivery of fluids and medicines into a vein", "adults and children", "healthcare professionals", "hospital")),
      d("LBL-2", "LBL", "Label artwork", "D", [], null),
      d("RMF-2", "RMF", "Risk management file", "F", ["ISO 14971:2007"], null),
      d("BIO-2", "BIO", "Biocompatibility report (blood path)", "B", [], null),
      d("STER-2", "STER", "Ethylene oxide sterilisation validation", "A", [], null),
      d("MECH-2", "MECH", "Flow rate and connector bench tests", "C", [], null)],
      checklist: [["GSPR 3", ["RMF-2"]], ["GSPR 10", ["BIO-2"]], ["GSPR 11", ["BIO-2"]], ["GSPR 14", ["MECH-2"]], ["GSPR 23", ["IFU-2", "LBL-2"]]] },
    { id: "P3", device: "Talvexa wound dressing", docs: [
      d("DD-3", "DD", "Device description", "B", ["Regulation (EU) 2017/745"], P("management of low to moderately exuding chronic wounds", "adults", "healthcare professionals", "hospital and community care")),
      d("IFU-3", "IFU", "Instructions for use", "B", [], P("management of low to moderately exuding chronic wounds", "adults", "healthcare professionals", "hospital and community care")),
      d("LBL-3", "LBL", "Label artwork (sterile pouch)", "B", [], null),
      d("RMF-3", "RMF", "Risk management file", "C", ["ISO 14971:2019"], null),
      d("CER-3", "CER", "Clinical evaluation report", "A", ["MEDDEV 2.7/1 rev 4"], null),
      d("BIO-3", "BIO", "Biocompatibility report (breached skin)", "A", [], null)],
      checklist: [["GSPR 3", ["RMF-3"]], ["GSPR 10", ["BIO-3"]], ["GSPR 11", []], ["GSPR 23", ["IFU-3", "LBL-3"]]] },
    { id: "P4", device: "Ozmira glucose app", docs: [
      d("DD-4", "DD", "Device description", "C", ["93/42/EEC"], P("monitoring of glucose readings in people already diagnosed with diabetes", "adults", "patients", "home")),
      d("IFU-4", "IFU", "Instructions for use (in-app)", "C", [], P("monitoring of glucose readings in people already diagnosed with diabetes", "adults", "patients", "home")),
      d("RMF-4", "RMF", "Risk management file", "B", ["ISO 14971:2019"], null),
      d("CER-4", "CER", "Clinical evaluation report", "A", ["MEDDEV 2.7/1 rev 4"], P("diagnosis of diabetes from glucose readings", "adults", "patients", "home")),
      d("SVV-4", "SVV", "Software verification and validation report", "C", ["IEC 62304"], null)],
      checklist: [["GSPR 3", ["RMF-4"]], ["GSPR 17.2", ["SVV-3"]], ["GSPR 23", ["IFU-4"]]] },
    { id: "P5", device: "Brevix bone screw", docs: [
      d("DD-5", "DD", "Device description", "E", ["Regulation (EU) 2017/745"], P("fixation of small bone fractures", "adults", "orthopaedic surgeons and trained theatre staff", "operating theatre")),
      d("IFU-5", "IFU", "Instructions for use", "E", [], P("Fixation of small bone fractures", "adults", "trained theatre staff and orthopaedic surgeons", "operating theatre")),
      d("LBL-5", "LBL", "Label artwork", "E", [], null),
      d("RMF-5", "RMF", "Risk management file", "D", ["ISO 14971:2019"], null),
      d("CER-5", "CER", "Clinical evaluation report", "C", ["MEDDEV 2.7/1 rev 4", "IFU-5 rev E"], P("fixation of small bone fractures", "adults", "orthopaedic surgeons and trained theatre staff", "operating theatre")),
      d("BIO-5", "BIO", "Biocompatibility report (implant)", "B", [], null),
      d("STER-5", "STER", "Gamma sterilisation validation", "B", [], null),
      d("MECH-5", "MECH", "Torque and pull-out bench tests", "D", ["ISO 13485:2016"], null)],
      checklist: [["GSPR 3", ["RMF-5"]], ["GSPR 10", ["BIO-5"]], ["GSPR 11", ["STER-5"]], ["GSPR 14", ["MECH-5"]], ["GSPR 23", ["IFU-5", "LBL-5"]]] },
  ];
  // Intended purpose fields are compared as word sets, so word order and capitals do not count as a difference.
  const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");
  function expected(pk) {
    const out = [], byId = Object.fromEntries(pk.docs.map((x) => [x.id, x]));
    const dd = pk.docs.find((x) => x.kind === "DD");
    for (const x of pk.docs) {
      if (x !== dd && x.purpose) { const f = Object.keys(x.purpose).filter((k) => words(x.purpose[k]) !== words(dd.purpose[k])); if (f.length) out.push({ type: "intended purpose", doc: x.id, req: REQ.DD, why: `${f.join(", ")}: ‘${x.purpose[f[0]]}’ here, ‘${dd.purpose[f[0]]}’ in ${dd.id}` }); }
      for (const r of x.refs) {
        if (SUPERSEDED[r]) out.push({ type: "outdated reference", doc: x.id, req: REQ[x.kind], why: `cites ${r}, superseded by ${SUPERSEDED[r]}` });
        const m = r.match(/^(\S+) rev (\w+)$/); if (m && byId[m[1]] && byId[m[1]].rev !== m[2]) out.push({ type: "outdated reference", doc: x.id, req: REQ[x.kind], why: `cites ${m[1]} rev ${m[2]}; the package holds rev ${byId[m[1]].rev}` });
      }
    }
    for (const [req, ev] of pk.checklist) {
      const present = ev.filter((id) => byId[id]);
      if (!present.length) out.push({ type: "missing evidence", doc: null, req, why: ev.length ? `checklist cites ${ev.join(", ")}, which is not in the package` : "no evidence cited" });
      for (const id of present) if (!byId[id].addresses.includes(req)) out.push({ type: "wrong link", doc: id, req, why: `${id} (${byId[id].title}) does not address ${req}` });
    }
    return out;
  }
  const GOLD = Object.fromEntries(PACKAGES.map((p) => [p.id, expected(p)]));
  const F = (type, doc, req) => ({ type, doc, req });
  const RELEASES = {
    "Reviewer v1 (synthetic)": {
      P1: [F("intended purpose", "IFU-1", "Annex II 1.1")],
      P2: [F("outdated reference", "RMF-2", "GSPR 3"), F("wrong link", "BIO-2", "GSPR 10")],
      P3: [F("missing evidence", null, "GSPR 10")],
      P4: [F("intended purpose", "CER-4", "Annex II 1.1"), F("missing evidence", null, "GSPR 17.2")],
      P5: [F("intended purpose", "IFU-5", "Annex II 1.1")] },
    "Reviewer v2 (synthetic)": {
      P1: [F("intended purpose", "IFU-1", "Annex II 1.1"), F("outdated reference", "CER-1", "Annex II 6.1")],
      P2: [F("outdated reference", "RMF-2", "GSPR 3"), F("wrong link", "BIO-2", "GSPR 11"), F("missing evidence", null, "GSPR 14")],
      P3: [F("missing evidence", null, "GSPR 11")],
      P4: [F("intended purpose", "CER-4", "Annex II 1.1"), F("missing evidence", null, "GSPR 17.2")],
      P5: [] },
  };
  // Match a release's findings to the expected ones: exact (type, document, requirement); same type and document
  // (or, for missing evidence, same type in the same package) with a different requirement = wrong requirement link.
  function score(rel) {
    const pk = PACKAGES.map((p) => {
      const gold = GOLD[p.id].map((g) => ({ g, st: "missed" })), got = (rel[p.id] || []).map((f) => ({ f, used: false }));
      const norm = (v) => String(v == null ? "" : v).trim().toLowerCase();
      for (const x of gold) { const h = got.find((y) => !y.used && norm(y.f.type) === x.g.type && norm(y.f.doc) === norm(x.g.doc) && norm(y.f.req) === norm(x.g.req)); if (h) { h.used = true; x.st = "found"; } }
      for (const x of gold.filter((z) => z.st === "missed")) { const h = got.find((y) => !y.used && norm(y.f.type) === x.g.type && norm(y.f.doc) === norm(x.g.doc)); if (h) { h.used = true; x.st = "wrong req"; x.got = h.f.req; } }
      return { p, gold, extra: got.filter((y) => !y.used).map((y) => y.f) };
    });
    const all = pk.flatMap((x) => x.gold), c = (s) => all.filter((x) => x.st === s).length;
    return { pk, n: all.length, found: c("found"), wrongReq: c("wrong req"), missed: c("missed"), extra: pk.reduce((a, x) => a + x.extra.length, 0) };
  }
  const pill = { found: '<span class="pill good">found</span>', "wrong req": '<span class="pill warn">wrong requirement</span>', missed: '<span class="pill bad">missed</span>' };
  function render(s) {
    const st = (v, bad) => `<div class="stat" style="color:${v ? (bad ? "var(--bad)" : "var(--warn)") : "var(--good)"}">${v}</div>`;
    return `<div class="grid3" style="margin-top:14px">
      <div class="card"><div class="label">Gaps missed</div>${st(s.missed, 1)}<div class="note">${s.found} of ${s.n} expected findings found exactly</div></div>
      <div class="card"><div class="label">False findings</div>${st(s.extra, 1)}<div class="note">Findings that match nothing in the packages.</div></div>
      <div class="card"><div class="label">Wrong requirement links</div>${st(s.wrongReq)}<div class="note">Right gap, linked to the wrong requirement.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Package</th><th>Expected finding</th><th>Result</th></tr>${s.pk.map((x) => (x.gold.length ? x.gold : [null]).map((g, i) => `<tr>${i === 0 ? `<td rowspan="${Math.max(1, x.gold.length) + x.extra.length}"><b>${x.p.id}</b> ${esc(x.p.device)}</td>` : ""}${g ? `<td class="small"><b>${esc(g.g.type)}</b> · ${g.g.doc ? `<span class="mono">${g.g.doc}</span> · ` : ""}${esc(g.g.req)}<div class="note">${esc(g.g.why)}</div></td><td>${pill[g.st]}${g.st === "wrong req" ? ` <span class="small">linked to <span class="diff-del">${esc(g.got)}</span></span>` : ""}</td>` : '<td class="small note">No gaps seeded: a clean package.</td><td><span class="pill good">nothing expected</span></td>'}</tr>`).join("") + x.extra.map((f) => `<tr><td class="small"><b>${esc(f.type)}</b> · ${f.doc ? `<span class="mono">${esc(f.doc)}</span> · ` : ""}${esc(f.req)}</td><td><span class="pill bad">false finding</span></td></tr>`).join("")).join("")}</table></div>`;
  }
  const pkgHtml = (p) => `<div class="case"><div class="meta">${p.id}</div><b>${esc(p.device)}</b> (invented device)<div class="tablewrap" style="margin-top:6px"><table><tr><th>Doc</th><th>Rev</th><th>References</th><th>Intended purpose stated</th></tr>${p.docs.map((x) => `<tr><td class="small"><span class="mono">${x.id}</span> ${esc(x.title)}</td><td class="mono">${x.rev}</td><td class="small">${x.refs.map(esc).join(", ")}</td><td class="small">${x.purpose ? Object.entries(x.purpose).map(([k, v]) => `<b>${k}</b> ${esc(v)}`).join("; ") : ""}</td></tr>`).join("")}</table></div>
    <div class="small" style="margin-top:6px"><b>GSPR checklist:</b> ${p.checklist.map(([r, ev]) => `${r} → ${ev.length ? ev.join(", ") : "<i>none</i>"}`).join(" · ")}</div></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ph-pk").innerHTML = `<p class="small">Requirements used: ${Object.entries(REQ_NAMES).map(([k, v]) => `<b>${k}</b> ${esc(v)}`).join(" · ")}. Superseded references the checker knows: ${Object.entries(SUPERSEDED).map(([a, b]) => `${esc(a)} (now ${esc(b)})`).join(", ")}.</p>` + PACKAGES.map(pkgHtml).join("");
    const tabs = document.getElementById("ph-tabs"), ta = document.getElementById("ph-ta"), out = document.getElementById("ph-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const run = () => { let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected a JSON object keyed by package id"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } out.innerHTML = render(score(rel)); };
    const pick = (n) => { cur = n; tabs.innerHTML = names.map((x) => `<button class="${x === cur ? "on" : ""}" data-n="${esc(x)}">${esc(x)}</button>`).join(""); ta.value = JSON.stringify(RELEASES[n], null, 1); run(); };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (b) pick(b.dataset.n); };
    document.getElementById("ph-go").onclick = run;
    pick(cur);
  });
})();
