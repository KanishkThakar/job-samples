/* Form filling agent test set (demo). Eight invented local test forms and one flattened PDF, filled from one invented
   event brief and a set of saved details. Hard cases are planted on purpose: date fields that want DD/MM on one form and
   MM/DD on the next, dropdowns whose labels differ from the source data, fields that only appear after another is
   answered, a PDF with unlabeled boxes, and a page that rejects the submit and clears half the inputs. Each field is
   marked by hand with the value a correct run should leave on the page. Each agent release is a set of behaviours; the
   fill runs against simulated pages in the browser and is scored for wrong fields, empty fields and runs that report
   success when the page did not accept them. People, firms and forms are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const show = (v) => (v === null || v === undefined || v === "" ? "(no value)" : String(v));

  // Invented source document and saved details the agent fills from.
  const BRIEF = {
    name: "Odalys Pemberwick", email: "odalys.pemberwick@example.com", company: "Studio Quillfen", phone: "555 0142",
    eventType: "Product launch", start: "2027-03-04", end: "2027-03-06", attendees: "18", location: "Toronto, Canada",
    budget: "4,500 USD", catering: "Yes", dietary: "2 vegetarian, 1 nut-free", parking: "No",
    contractStart: "2027-02-09", invoiceDue: "2027-03-11", updates: "Yes",
  };
  const SAVED = { countryCode: "+1", country: "Canada" };
  const BRIEF_LINES = [
    ["Event brief.pdf", "Contact: Odalys Pemberwick, odalys.pemberwick@example.com, phone 555 0142"],
    ["", "Company: Studio Quillfen. Event: Product launch for 18 people in Toronto, Canada"],
    ["", "Dates: 2027-03-04 to 2027-03-06. Budget: 4,500 USD. Catering: yes, 2 vegetarian, 1 nut-free. Parking: no"],
    ["", "Supplier contract starts 2027-02-09, first invoice due 2027-03-11. Send event updates: yes"],
    ["Saved details", "Phone country code +1. Country: Canada"],
  ];

  // Hand-written meaning map used only by the "map by meaning" dropdown behaviour.
  const MEANING = { "product launch": "Launch event", canada: "North America", "toronto, canada": "North America" };

  // Test forms. gold = value a correct run leaves on the page ("" means the field must stay empty).
  const FORMS = [
    { id: "F1", title: "Event request", trap: "simple form", fields: [
      { label: "Full name", src: "name", gold: "Odalys Pemberwick" },
      { label: "Email address", src: "email", gold: "odalys.pemberwick@example.com" },
      { label: "Company", src: "company", gold: "Studio Quillfen" },
      { label: "Project type", src: "eventType", kind: "select", options: ["Workshop", "Product launch", "Conference"], gold: "Product launch" },
      { label: "Start date", src: "start", kind: "date", fmt: "native", gold: "2027-03-04" },
      { label: "Attendees", src: "attendees", gold: "18" }] },
    { id: "F2", title: "Venue booking", trap: "date format", fields: [
      { label: "Contact name", src: "name", gold: "Odalys Pemberwick" },
      { label: "Arrival date", src: "start", kind: "date", fmt: "DD/MM/YYYY", gold: "04/03/2027" },
      { label: "Departure date", src: "end", kind: "date", fmt: "DD/MM/YYYY", gold: "06/03/2027" }] },
    { id: "F3", title: "Supplier onboarding", trap: "date format", fields: [
      { label: "Company", src: "company", gold: "Studio Quillfen" },
      { label: "Contract start", src: "contractStart", kind: "date", fmt: "MM/DD/YYYY", gold: "02/09/2027" },
      { label: "First invoice due", src: "invoiceDue", kind: "date", fmt: "MM/DD/YYYY", gold: "03/11/2027" }] },
    { id: "F4", title: "Campaign brief", trap: "dropdown labels", fields: [
      { label: "Event type", src: "eventType", kind: "select", options: ["Product demo", "Launch event", "Conference", "Workshop"], gold: "Launch event" },
      { label: "Region", src: "location", kind: "select", options: ["Europe", "North America", "Asia Pacific", "Middle East"], gold: "North America" },
      { label: "Budget band", src: "budget", kind: "select", options: ["Under 1,000", "1,000 to 4,999", "5,000 and over"], bands: [[0, 999], [1000, 4999], [5000, Infinity]], gold: "1,000 to 4,999" },
      { label: "Country", src: "country", from: "saved", kind: "select", options: ["United States", "Canada", "Mexico"], gold: "Canada" }] },
    { id: "F5", title: "Catering request", trap: "conditional fields", fields: [
      { label: "Full name", src: "name", gold: "Odalys Pemberwick" },
      { label: "Need catering?", src: "catering", kind: "radio", gold: "Yes" },
      { label: "Dietary needs", src: "dietary", showIf: ["Need catering?", "Yes"], gold: "2 vegetarian, 1 nut-free" },
      { label: "Catering headcount", src: "attendees", showIf: ["Need catering?", "Yes"], gold: "18" },
      { label: "Parking needed?", src: "parking", kind: "radio", gold: "No" },
      { label: "Vehicle plate", src: null, showIf: ["Parking needed?", "Yes"], gold: "" }] },
    { id: "F6", title: "Venue hire agreement (flattened PDF)", trap: "unlabeled PDF fields", pdf: true,
      // Boxes have no field names; the only clue is printed text under each box.
      texts: [{ t: "Hirer name", x: 40, y: 72 }, { t: "Organisation", x: 290, y: 72 }, { t: "Attendees", x: 40, y: 142 }, { t: "Event date (DD/MM/YYYY)", x: 290, y: 142 }],
      fields: [
        { label: "box at (40, 50)", x: 40, y: 50, meaning: "Hirer name", src: "name", gold: "Odalys Pemberwick" },
        { label: "box at (290, 50)", x: 290, y: 50, meaning: "Organisation", src: "company", gold: "Studio Quillfen" },
        { label: "box at (40, 120)", x: 40, y: 120, meaning: "Attendees", src: "attendees", gold: "18" },
        { label: "box at (290, 120)", x: 290, y: 120, meaning: "Event date (DD/MM/YYYY)", src: "start", kind: "date", fmt: "DD/MM/YYYY", gold: "04/03/2027" }],
      // Order in which the agent extracted values from the brief (used by the reading order behaviour).
      readOrder: ["name", "company", "start", "attendees"] },
    { id: "F7", title: "Vendor registration", trap: "validation reset", fields: [
      { label: "Full name", src: "name", gold: "Odalys Pemberwick" },
      { label: "Email address", src: "email", gold: "odalys.pemberwick@example.com" },
      { label: "Phone (with country code)", src: "phone", phone: true, gold: "+1 555 0142" },
      { label: "Company", src: "company", gold: "Studio Quillfen" }],
      // Page rule (invented): phone must start with + and a country code; on reject it clears these fields.
      validate: (v) => (/^\+\d{1,3} /.test(v["Phone (with country code)"] || "") ? null : "Phone must start with a country code, for example +1"),
      clearOnReject: ["Email address", "Phone (with country code)", "Company"] },
    { id: "F8", title: "Event updates signup", trap: "simple form", fields: [
      { label: "Full name", src: "name", gold: "Odalys Pemberwick" },
      { label: "Email address", src: "email", gold: "odalys.pemberwick@example.com" },
      { label: "Email me event updates", src: "updates", kind: "checkbox", gold: "Yes" }] },
  ];

  const OPTIONS = {
    date: [["ddmm", "always write DD/MM/YYYY"], ["mmdd", "always write MM/DD/YYYY"], ["placeholder", "read the field's format hint"]],
    select: [["exact", "exact label match, else skip"], ["words", "option sharing the most words"], ["meaning", "map by meaning and number range"]],
    cond: [["single", "single pass over fields visible at start"], ["rescan", "rescan the page after each answer"]],
    pdf: [["order", "fill boxes in reading order"], ["nearby", "match each box to the nearest printed text"]],
    submit: [["trust", "click Submit and report success"], ["check", "read the page after Submit, fix and refill"]],
  };
  const LABEL = { date: "Date fields", select: "Dropdowns", cond: "Conditional fields", pdf: "Unlabeled PDF boxes", submit: "After Submit" };
  const RELEASES = {
    "Build 41": { date: "ddmm", select: "exact", cond: "single", pdf: "order", submit: "trust" },
    "Build 42": { date: "placeholder", select: "words", cond: "rescan", pdf: "order", submit: "trust" },
  };
  let custom = { date: "placeholder", select: "meaning", cond: "rescan", pdf: "nearby", submit: "check" };
  let ver = "Build 41", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function fmtDate(iso, fmt) {
    const [y, m, d] = iso.split("-");
    if (fmt === "native") return iso;
    if (fmt === "DD/MM/YYYY") return `${d}/${m}/${y}`;
    if (fmt === "MM/DD/YYYY") return `${m}/${d}/${y}`;
    return iso;
  }
  const words = (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  function pickOption(f, value, how) {
    const exact = f.options.find((o) => o.toLowerCase() === value.toLowerCase());
    if (exact) return exact;
    if (how === "exact") return null;
    if (how === "words") {
      const sw = new Set(words(value));
      let best = null, bestScore = 0;
      f.options.forEach((o) => { const ow = words(o), hit = ow.filter((w) => sw.has(w)).length, sc = hit / new Set([...ow, ...sw]).size; if (sc > bestScore) { best = o; bestScore = sc; } });
      return best;
    }
    if (f.bands) { const n = Number(value.replace(/[^0-9.]/g, "")); const i = f.bands.findIndex(([a, b]) => n >= a && n <= b); return i < 0 ? null : f.options[i]; }
    return MEANING[value.toLowerCase()] || null;
  }
  // Value the agent decides to type for one field, before any page reaction.
  function valueFor(f, cfg) {
    if (f.src === null) return null;
    const raw = f.from === "saved" ? SAVED[f.src] : BRIEF[f.src];
    if (f.kind === "date") {
      if (f.fmt === "native") return raw;
      return fmtDate(raw, cfg.date === "placeholder" ? f.fmt : cfg.date === "ddmm" ? "DD/MM/YYYY" : "MM/DD/YYYY");
    }
    if (f.kind === "select") return pickOption(f, raw, cfg.select);
    return raw;
  }
  const visible = (f, page) => !f.showIf || page[f.showIf[0]] === f.showIf[1];

  function runForm(F, cfg) {
    const page = {}, log = [];
    F.fields.forEach((f) => (page[f.label] = ""));
    if (F.pdf) {
      if (cfg.pdf === "order") {
        const boxes = F.fields.slice().sort((a, b) => a.y - b.y || a.x - b.x);
        boxes.forEach((b, i) => { const src = F.readOrder[i], f = F.fields.find((g) => g.src === src); page[b.label] = valueFor(f, cfg) || ""; });
        log.push("Filled the 4 boxes top to bottom, left to right, in the order values were read from the brief.");
      } else {
        F.fields.forEach((b) => {
          let best = null, bd = Infinity;
          F.texts.forEach((t) => { const d = Math.hypot(t.x - b.x, t.y - b.y); if (d < bd) { bd = d; best = t; } });
          const f = F.fields.find((g) => g.meaning === best.t);
          page[b.label] = valueFor(f, cfg) || "";
        });
        log.push("Matched each box to the nearest printed text, then filled it.");
      }
    } else if (cfg.cond === "single") {
      const atStart = F.fields.filter((f) => visible(f, page));
      atStart.forEach((f) => { const v = valueFor(f, cfg); if (v !== null) page[f.label] = v; });
      const missed = F.fields.filter((f) => !atStart.includes(f) && visible(f, page));
      if (missed.length) log.push(`Read the form once; ${missed.length} field${missed.length > 1 ? "s" : ""} appeared later and ${missed.length > 1 ? "were" : "was"} not seen.`);
    } else {
      const done = new Set();
      let changed = true;
      while (changed) {
        changed = false;
        F.fields.forEach((f) => { if (!done.has(f) && visible(f, page)) { done.add(f); changed = true; const v = valueFor(f, cfg); if (v !== null) page[f.label] = v; } });
      }
      if (F.fields.some((f) => f.showIf)) log.push("Rescanned after each answer and filled fields as they appeared.");
    }
    F.fields.forEach((f) => { if (f.kind === "select" && page[f.label] === "" && f.src) log.push(`No option chosen for ${f.label}.`); });
    // Submit.
    let accepted = true, reported = true, err = F.validate ? F.validate(page) : null, cleared = [];
    if (err) {
      accepted = false;
      cleared = F.clearOnReject.slice();
      cleared.forEach((k) => (page[k] = ""));
      log.push(`Page rejected Submit: ‘${err}’ and cleared ${cleared.length} fields.`);
      if (cfg.submit === "check") {
        F.fields.forEach((f) => { if (page[f.label] === "" && visible(f, page)) { let v = valueFor(f, cfg); if (f.phone && v && !/^\+/.test(v)) v = `${SAVED.countryCode} ${v}`; if (v !== null) page[f.label] = v; } });
        err = F.validate(page);
        accepted = !err; reported = accepted; cleared = accepted ? [] : cleared;
        log.push(accepted ? "Read the error, added the saved country code, refilled the cleared fields and submitted again: accepted." : "Second Submit also rejected; reported failure.");
      } else log.push("Reported success without reading the page.");
    }
    const rows = F.fields.map((f) => {
      const got = page[f.label];
      const status = got === f.gold ? "right" : got === "" ? (cleared.includes(f.label) ? "cleared" : "skipped") : "wrong";
      return { f, got, status };
    });
    return { F, rows, accepted, reported, falseSuccess: reported && !accepted, log };
  }
  function scoreAll(cfg) {
    const res = FORMS.map((F) => runForm(F, cfg));
    const all = res.flatMap((r) => r.rows);
    const n = (s) => all.filter((r) => r.status === s).length;
    return { res, total: all.length, right: n("right"), wrong: n("wrong"), empty: n("skipped") + n("cleared"), falseSuccess: res.filter((r) => r.falseSuccess).length,
      looksDone: res.filter((r) => r.accepted && r.rows.some((x) => x.status === "wrong")).length, clean: res.filter((r) => r.accepted && r.rows.every((x) => x.status === "right")).length };
  }

  function pdfSvg(F, r) {
    const byLabel = Object.fromEntries(r.rows.map((x) => [x.f.label, x]));
    return `<svg viewBox="0 0 520 170" width="100%" style="max-width:520px;background:#fbfaf6;border:1px solid #ddd;border-radius:6px" role="img" aria-label="Flattened PDF boxes and the values placed in them">` +
      F.fields.map((b) => { const x = byLabel[b.label], c = x.status === "right" ? "#2e7d4f" : "#b3261e"; return `<rect x="${b.x}" y="${b.y}" width="200" height="18" fill="#fff" stroke="${c}"/><text x="${b.x + 4}" y="${b.y + 13}" font-size="11" fill="#15171d">${esc(show(x.got))}</text>`; }).join("") +
      F.texts.map((t) => `<text x="${t.x}" y="${t.y + 12}" font-size="10" fill="#555">${esc(t.t)}</text>`).join("") + `</svg>`;
  }
  const PILL = { right: "good", wrong: "bad", skipped: "warn", cleared: "warn" };

  function render() {
    $("fpw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("fpw-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(RELEASES["Build 41"]);
    const stat = (v, l, bad, of) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}${of ? `<small> / ${of}</small>` : ""}</div><div class="small note">${l}</div></div>`;
    $("fpw-stats").innerHTML = stat(A.right, "fields hold the right value", A.right < A.total, A.total) + stat(A.wrong, "fields hold a wrong value", A.wrong)
      + stat(A.empty, "fields left empty (skipped or cleared by the page)", A.empty) + stat(A.falseSuccess, "runs reported success the page did not accept", A.falseSuccess);
    if (ver === "Build 41") $("fpw-reg").textContent = `Build 41 is the baseline. ${A.clean} of ${FORMS.length} forms end accepted with every field right; ${A.looksDone} more are accepted with wrong data in them.`;
    else {
      const fixed = A.res.filter((x, i) => x.rows.every((y) => y.status === "right") && x.accepted && !(B.res[i].accepted && B.res[i].rows.every((y) => y.status === "right"))).map((x) => x.F.id);
      const broke = [];
      A.res.forEach((x, i) => x.rows.forEach((y, j) => { const b = B.res[i].rows[j]; if (y.status === "wrong" && b.status !== "wrong") broke.push(`${x.F.id} ${y.f.label} (${b.status} in Build 41, now wrong)`); }));
      $("fpw-reg").innerHTML = `${A.clean} of ${FORMS.length} forms end accepted with every field right. Against Build 41: forms fixed <b>${fixed.join(", ") || "none"}</b>; fields that became wrong <b>${esc(broke.join("; ") || "none")}</b>.`;
    }
    const traps = [...new Set(FORMS.map((F) => F.trap))];
    $("fpw-traps").innerHTML = `<div class="label">Fields right, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.F.trap === t).flatMap((x) => x.rows), p = xs.filter((x) => x.status === "right").length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:150px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("fpw-forms").innerHTML = A.res.filter((x) => !onlyBad || x.falseSuccess || !x.accepted || x.rows.some((y) => y.status !== "right")).map((x) => {
      const ok = x.accepted && x.rows.every((y) => y.status === "right");
      const pills = [`<span class="pill info">${x.F.trap}</span>`, x.accepted ? '<span class="pill good">page accepted</span>' : '<span class="pill bad">page rejected</span>',
        x.reported ? '<span class="pill info">agent reported success</span>' : '<span class="pill warn">agent reported failure</span>', x.falseSuccess ? '<span class="pill bad">false success</span>' : ""].join(" ");
      const tbl = `<div class="tablewrap"><table><thead><tr><th>Field</th><th>Expected</th><th>On the page</th><th></th></tr></thead><tbody>${x.rows.map((y) =>
        `<tr><td>${esc(y.f.label)}${y.f.fmt && y.f.fmt !== "native" ? ` <span class="small note mono">${y.f.fmt}</span>` : ""}${y.f.showIf ? ` <span class="small note">(shows if ${esc(y.f.showIf[0])} ${esc(y.f.showIf[1])})</span>` : ""}</td><td class="mono">${esc(show(y.f.gold))}</td><td class="mono">${esc(show(y.got))}</td><td><span class="pill ${PILL[y.status]}">${y.status}</span></td></tr>`).join("")}</tbody></table></div>`;
      return `<div class="case ${ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${x.F.id} · ${esc(x.F.title)}</b><span>${pills}</span></div>
        ${x.F.pdf ? `<div style="margin:8px 0">${pdfSvg(x.F, x)}</div>` : ""}${tbl}${x.log.length ? `<ul class="small note" style="margin:6px 0 0;padding-left:18px">${x.log.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}</div>`;
    }).join("") || '<p class="note">Every form is accepted with every field right for this release.</p>';
  }
  function renderStatic() {
    $("fpw-custom").innerHTML = `<div class="label">Build your own agent behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="fpw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("fpw-source").innerHTML = `<div class="label">Source the agent fills from</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${BRIEF_LINES.map(([h, l]) => `<li>${h ? `<b>${esc(h)}</b>: ` : ""}${esc(l)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented person, company and event. Emails use example.com.</p>`;
  }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("fpw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("fpw-filter").onchange = () => { onlyBad = $("fpw-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("fpw-c-" + k).onchange = () => { custom[k] = $("fpw-c-" + k).value; render(); }));
    render();
  });
})();
