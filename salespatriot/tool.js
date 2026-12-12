/* Quote request extraction set (demo). Seven synthetic quote requests (email chains, a spreadsheet, portal exports, a
   forwarded paste), the correct line items for each, and a scorer that matches any release's line items by part number
   and grades part, quantity, unit and due date. Buyers, parts and dates are invented; part numbers start with 9 and
   addresses use .example. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mail = (msgs) => msgs.map(([from, date, body]) => `<div class="case" style="margin:6px 0"><div class="meta">${esc(from)} · ${date}</div><div class="small" style="white-space:pre-wrap">${esc(body)}</div></div>`).join("");
  const sheet = (rows) => `<div class="tablewrap"><table>${rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td class="small">${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join("")}</tr>`).join("")}</table></div>`;
  const L = (part, qty, uom, due) => ({ part, qty, uom, due });
  const DOCS = [
    { id: "D1", kind: "email chain", title: "RFQ: hydraulic fittings for line 3, three messages",
      body: mail([["buyer@harlow-mfg.example", "2026-12-01", "Please quote the following, delivered to our Dayton plant by 2027-01-15:\n- 9H-2201 elbow fitting, 40 ea\n- 9H-2207 tee fitting, 25 ea\n- 9H-3310 hose assembly 1 m, 12 ea"], ["buyer@harlow-mfg.example", "2026-12-02", "Correction: make the 40 elbows 60. Also add 9H-0450 O-ring kit x 10 kits."], ["planner@harlow-mfg.example", "2026-12-03", "Drop the hose assemblies, we found stock. Everything else same date."]]),
      gold: [L("9H-2201", 60, "EA", "2027-01-15"), L("9H-2207", 25, "EA", "2027-01-15"), L("9H-0450", 10, "KT", "2027-01-15")], why: "The last word on quantity and scope is two messages after the request." },
    { id: "D2", kind: "spreadsheet", title: "RFQ_line4.xlsx, sheet 1 (quote per each)",
      body: sheet([["Line", "Part No", "Description", "Qty", "UOM", "Need by"], ["1", "9B-1004", "Ball bearing 20 mm", "5", "BX (10/BX)", "2027-02-01"], ["2", "9B-1010", "Ball bearing 25 mm", "120", "EA", "2027-02-01"], ["", "", "Subtotal bearings", "125", "", ""], ["", "", "", "", "", ""], ["3", "9S-7720", "Shaft seal 40 mm", "80", "EA", "2027-02-15"], ["4", "9S-7725", "Shaft seal 45 mm", "80", "EA", "2027-02-15"]]),
      gold: [L("9B-1004", 50, "EA", "2027-02-01"), L("9B-1010", 120, "EA", "2027-02-01"), L("9S-7720", 80, "EA", "2027-02-15"), L("9S-7725", 80, "EA", "2027-02-15")], why: "Boxes of 10 quoted per each, a subtotal row and a blank row before the last two lines." },
    { id: "D3", kind: "portal export", title: "Supplier portal export, RFQ 9-55120",
      body: `<pre style="margin:6px 0"># Supplier portal export · RFQ 9-55120 · dates are DD/MM/YYYY\nline;part_number;qty;uom;required_date;status\n10;9E-5501;300;EA;05/02/2027;OPEN\n20;9E-5502;150;EA;05/02/2027;CANCELLED\n30;9E-5590;1200;FT;12/03/2027;OPEN</pre>`,
      gold: [L("9E-5501", 300, "EA", "2027-02-05"), L("9E-5590", 1200, "FT", "2027-03-12")], why: "Day-first dates and a cancelled line." },
    { id: "D4", kind: "email", title: "Price request with a superseded part",
      body: mail([["purchasing@corrin-aero.example", "2026-12-05", "Need a price on P/N 9A-1180 bracket, qty 200, by 20 Jan 2027. Note: 9A-1180 is superseded by 9A-1180-02, please quote the new revision.\nAlso 9A-1192 spacer, qty 400, same date."]]),
      gold: [L("9A-1180-02", 200, "EA", "2027-01-20"), L("9A-1192", 400, "EA", "2027-01-20")], why: "The part to quote is the new revision, not the one named first." },
    { id: "D5", kind: "email", title: "Delivery relative to the purchase order date",
      body: mail([["ops@vantor-pumps.example", "2026-12-08", "We expect to place the PO on 5 Jan 2027 and need delivery 3 weeks after PO.\nParts: 9F-3001 filter element x 36, 9F-3005 filter housing x 6."]]),
      gold: [L("9F-3001", 36, "EA", "2027-01-26"), L("9F-3005", 6, "EA", "2027-01-26")], why: "The due date has to be computed from the PO date, not the email date." },
    { id: "D6", kind: "forwarded paste", title: "Fwd: needs from site B",
      body: mail([["buyer@harlow-mfg.example", "2026-12-09", "Fwd from site B, pasted from their sheet:\n9C 2210-01    qty 1,000    need by Feb 10 2027\n9C-2210-02    qty 250      need by Feb 10 2027"]]),
      gold: [L("9C-2210-01", 1000, "EA", "2027-02-10"), L("9C-2210-02", 250, "EA", "2027-02-10")], why: "A space inside a part number and a thousands separator." },
    { id: "D7", kind: "portal export", title: "Portal form, tooling request",
      body: `<pre style="margin:6px 0">Item: 9K-0088 torque tool kit · Quantity: 2 · Unit: KT (4 tools per kit) · Need date: 2027-03-01\nItem: 9K-0090 calibration certificate · Quantity: 2 · Unit: EA · Need date: 2027-03-01</pre>`,
      gold: [L("9K-0088", 2, "KT", "2027-03-01"), L("9K-0090", 2, "EA", "2027-03-01")], why: "Kits are quoted as kits, not as the tools inside them." },
  ];
  // Two synthetic extractor releases.
  const clone = () => Object.fromEntries(DOCS.map((d) => [d.id, d.gold.map((l) => ({ ...l }))]));
  const V1 = clone();
  V1.D1 = [L("9H-2201", 40, "EA", "2027-01-15"), L("9H-2207", 25, "EA", "2027-01-15"), L("9H-3310", 12, "EA", "2027-01-15")];
  V1.D2 = [L("9B-1004", 5, "BX", "2027-02-01"), L("9B-1010", 120, "EA", "2027-02-01"), L("", 125, "", ""), L("9S-7720", 80, "EA", "2027-02-15"), L("9S-7725", 80, "EA", "2027-02-15")];
  V1.D3 = [L("9E-5501", 300, "EA", "2027-05-02"), L("9E-5502", 150, "EA", "2027-05-02"), L("9E-5590", 1200, "FT", "2027-12-03")];
  V1.D4 = [L("9A-1180", 200, "EA", "2027-01-20"), L("9A-1192", 400, "EA", "2027-01-20")];
  V1.D5 = [L("9F-3001", 36, "EA", ""), L("9F-3005", 6, "EA", "")];
  V1.D6[0].qty = 1;
  const V2 = clone();
  V2.D2 = V2.D2.slice(0, 2);                                   // stops reading at the blank row
  V2.D5.forEach((l) => (l.due = "2026-12-29"));                 // 3 weeks from the email, not the PO
  V2.D7[0] = L("9K-0088", 8, "EA", "2027-03-01");               // counts tools instead of kits
  const RELEASES = { "Extractor v1 (synthetic)": V1, "Extractor v2 (synthetic)": V2 };

  const norm = (p) => String(p || "").toUpperCase().trim().replace(/\s+/g, "-").replace(/-+/g, "-");
  const FIELDS = [["part", "Line found (part number)"], ["qty", "Quantity"], ["uom", "Unit"], ["due", "Due date"]];
  function score(rel) {
    const docs = DOCS.map((d) => {
      const got = (Array.isArray(rel[d.id]) ? rel[d.id] : []).map((l) => ({ ...l, used: false }));
      const lines = d.gold.map((g) => {
        const m = got.find((l) => !l.used && norm(l.part) === norm(g.part)); if (m) m.used = true;
        const f = { part: !!m, qty: !!m && +String(m.qty).replace(/,/g, "") === g.qty, uom: !!m && String(m.uom).toUpperCase() === g.uom, due: !!m && String(m.due) === g.due };
        return { g, m, f, ok: f.part && f.qty && f.uom && f.due };
      });
      const extra = got.filter((l) => !l.used);
      return { d, lines, extra, ok: lines.every((x) => x.ok) && !extra.length };
    });
    const all = docs.flatMap((x) => x.lines);
    return { docs, all, n: all.length, right: all.filter((x) => x.ok).length, missed: all.filter((x) => !x.f.part).length, extra: docs.reduce((s, x) => s + x.extra.length, 0), docsOk: docs.filter((x) => x.ok).length, field: FIELDS.map(([k, lab]) => ({ k, lab, ok: all.filter((x) => x.f[k]).length })) };
  }
  let current = Object.keys(RELEASES)[1];
  function run() {
    const msg = document.getElementById("spt-msg"); let rel;
    try { rel = JSON.parse(document.getElementById("spt-json").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const S = score(rel), B = current === Object.keys(RELEASES)[0] ? null : score(V1);
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    document.getElementById("spt-stats").innerHTML = `<div class="grid2" style="grid-template-columns:repeat(4,1fr)">${card("Line items fully right", `${S.right}/${S.n}`, "Part, quantity, unit and due date all correct.", S.right < S.n)}${card("Missed lines", S.missed, "Lines in the request with no matching part number.", S.missed)}${card("Extra lines", S.extra, "Lines that would be quoted but were never asked for.", S.extra)}${card("Requests fully right", `${S.docsOk}/${DOCS.length}`, B ? `${S.docs.filter((x, i) => !x.ok && B.docs[i].ok).length} newly broken vs v1` : "No missing, wrong or extra line.", S.docsOk < DOCS.length)}</div>`;
    document.getElementById("spt-fields").innerHTML = S.field.map((f) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${f.lab}</span><span class="mono">${f.ok}/${S.n}</span></div><div class="bar"><span style="width:${(100 * f.ok) / S.n}%;background:${f.ok === S.n ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("");
    const cell = (ok, exp, got) => (ok ? `<span class="mono small">${esc(exp)}</span>` : `<span class="diff-add mono small">${esc(exp)}</span> <span class="diff-del mono small">${esc(got === undefined || got === "" ? "(none)" : got)}</span>`);
    document.getElementById("spt-docs").innerHTML = S.docs.map((x, i) => `<div class="case ${x.ok ? "pass" : "fail"}"><div class="meta">${x.d.id} · ${x.d.kind} · ${esc(x.d.title)} ${x.ok ? '<span class="pill good">all right</span>' : '<span class="pill bad">wrong quote</span>'} ${B && !x.ok && B.docs[i].ok ? '<span class="pill warn">newly broken</span>' : ""}</div>
      <table style="margin-top:6px"><tr><th>Part</th><th>Qty</th><th>Unit</th><th>Due</th></tr>${x.lines.map((l) => `<tr><td>${l.m ? `<span class="mono small">${esc(l.g.part)}</span>` : `<span class="diff-add mono small">${esc(l.g.part)}</span> <span class="pill bad">missed</span>`}</td>${l.m ? `<td>${cell(l.f.qty, l.g.qty, l.m.qty)}</td><td>${cell(l.f.uom, l.g.uom, l.m.uom)}</td><td>${cell(l.f.due, l.g.due, l.m.due)}</td>` : `<td class="mono small note">${esc(l.g.qty)}</td><td class="mono small note">${esc(l.g.uom)}</td><td class="mono small note">${esc(l.g.due)}</td>`}</tr>`).join("")}${x.extra.map((l) => `<tr style="background:var(--bad-soft)"><td><span class="diff-del mono small">${esc(l.part || "(blank)")}</span> <span class="pill bad">extra</span></td><td class="mono small">${esc(l.qty)}</td><td class="mono small">${esc(l.uom)}</td><td class="mono small">${esc(l.due)}</td></tr>`).join("")}</table>${x.ok ? "" : `<div class="note small" style="margin-top:4px">Why this case exists: ${esc(x.d.why)}</div>`}</div>`).join("");
  }
  function tabs() {
    const el = document.getElementById("spt-tabs");
    el.innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("spt-json").value = JSON.stringify(current === "__own" ? Object.fromEntries(DOCS.map((d) => [d.id, [{ part: "", qty: 0, uom: "EA", due: "YYYY-MM-DD" }]])) : RELEASES[current], null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("spt-src").innerHTML = DOCS.map((d) => `<div class="card" style="margin:8px 0"><div class="label">${d.id} · ${d.kind}</div><div><b>${esc(d.title)}</b></div>${d.body}</div>`).join("");
    document.getElementById("spt-json").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("spt-go").onclick = run; tabs(); run();
  });
})();
