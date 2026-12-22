/* Trade receipt reading test set (demo). Eight invented Australian receipts given as the text a reader would get
   from the photo, plus two photo measurements (print contrast and receipts found in the frame), with hard cases
   planted on purpose: faded print, mixed GST lines, a fuel discount, a pen mark over the total, two receipts in one
   frame, a day-month date that also reads as month-day, and clean receipts. Each is marked by hand with supplier,
   date, total and GST, or with "ask for a retake". Each release reads the text with its own rules; the tool reports
   wrong fields, missed retakes and unneeded retakes. All suppliers and amounts are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const FIELDS = [["supplier", "Supplier"], ["date", "Date"], ["total", "Total"], ["gst", "GST"]];
  const RECEIPTS = [
    { id: "R1", tag: "clean hardware receipt", contrast: 0.82, regions: [["Brickwell Hardware", "Tax invoice", "Date 15/10/2026", "Timber screws 8g x 500 $24.00", "Builders filler 1kg $18.95", "TOTAL $42.95", "GST included $3.90"]],
      gold: { supplier: "Brickwell Hardware", date: "2026-10-15", total: 42.95, gst: 3.9 } },
    { id: "R2", tag: "mixed GST lines", contrast: 0.77, regions: [["Corlow Trade Centre", "Tax invoice", "Date 21/10/2026", "Drop saw blade $66.00", "Masonry bits set $24.00", "Apples 1kg* $5.00", "* GST-free item", "TOTAL $95.00", "GST included $8.18"]],
      gold: { supplier: "Corlow Trade Centre", date: "2026-10-21", total: 95, gst: 8.18 } },
    { id: "R3", tag: "fuel discount line", contrast: 0.71, regions: [["Pellow Fuel Co", "Tax invoice", "Date 23/10/2026", "Unleaded 91 42.10L $82.10", "Docket discount 4c/L -$1.68", "TOTAL $80.42", "GST included $7.31"]],
      gold: { supplier: "Pellow Fuel Co", date: "2026-10-23", total: 80.42, gst: 7.31 } },
    { id: "R4", tag: "pen mark over the total", contrast: 0.69, regions: [["Tallin Electrical Supplies", "Tax invoice", "Date 19/11/2026", "Cable 2.5mm 100m $48.40", "Junction boxes x4 $15.00", "TOTAL $63.40", "GST included $5.76", "[pen, circled] $150.00 float for Harlow St job"]],
      gold: { supplier: "Tallin Electrical Supplies", date: "2026-11-19", total: 63.4, gst: 5.76 } },
    { id: "R5", tag: "faded docket", contrast: 0.27, regions: [["Mardle Auto Parts", "Tax invoice", "Date 1?/11/2026", "Oil filter $2?.95", "Wiper blades $1?.85", "TOT?L $4?.80", "GST incl $4.?3"]],
      gold: { retake: true } },
    { id: "R6", tag: "two receipts in one photo", contrast: 0.74, regions: [["Brickwell Hardware", "Tax invoice", "Date 03/12/2026", "Silicone sealant $18.50", "TOTAL $18.50", "GST included $1.68"], ["Quenby Bakehouse", "Date 03/12/2026", "Pie and drink $9.20", "TOTAL $9.20", "GST included $0.84"]],
      gold: { retake: true } },
    { id: "R7", tag: "day 4, month 11", contrast: 0.8, regions: [["Westerly Parking", "Tax invoice", "Date 04/11/2026", "Parking 3h $21.00", "TOTAL $21.00", "GST included $1.91"]],
      gold: { supplier: "Westerly Parking", date: "2026-11-04", total: 21, gst: 1.91 } },
    { id: "R8", tag: "clean fuel receipt", contrast: 0.85, regions: [["Pellow Fuel Co", "Tax invoice", "Date 12/12/2026", "Diesel 55.00L $110.55", "TOTAL $110.55", "GST included $10.05"]],
      gold: { supplier: "Pellow Fuel Co", date: "2026-12-12", total: 110.55, gst: 10.05 } }
  ];
  const OPTIONS = {
    total: [["label", "printed TOTAL line, ignore pen marks"], ["largest", "largest dollar amount on the receipt"]],
    gst: [["line", "read the printed GST line"], ["eleventh", "work out GST as total / 11"]],
    date: [["dm", "day/month/year"], ["md", "month/day when both are 12 or less"]],
    faded: [["ask", "ask for a retake below 0.35 contrast"], ["never", "read faded print anyway"]],
    multi: [["ask", "ask for a retake if 2+ receipts in frame"], ["merge", "merge receipts in one frame"]]
  };
  const LABEL = { total: "Total", gst: "GST", date: "Dates", faded: "Faded print", multi: "Several receipts" };
  const REF = { total: "label", gst: "line", date: "dm", faded: "ask", multi: "ask" };
  const RELEASES = {
    "Release A": { total: "largest", gst: "line", date: "dm", faded: "never", multi: "ask" },
    "Release B": { total: "label", gst: "eleventh", date: "md", faded: "ask", multi: "ask" }
  };
  const custom = Object.assign({}, REF);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const MIN_CONTRAST = 0.35;

  const money = (line) => { const m = [...line.matchAll(/(-?)\$(\d[\d?]*\.[\d?]{2})/g)].pop(); return m ? Number((m[1] + m[2]).replace(/\?/g, "")) : null; };
  const r2 = (x) => Math.round(x * 100) / 100;
  function readOne(lines, o) {
    const out = { supplier: lines[0] || null, date: null, total: null, gst: null };
    const dm = lines.join("\n").match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
    if (dm) {
      let d = +dm[1], m = +dm[2];
      if (o.date === "md" && d <= 12 && m <= 12) [d, m] = [m, d];
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.date = `${dm[3]}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    const printed = lines.filter((l) => !/^\[pen/.test(l));
    if (o.total === "largest") { const all = lines.map(money).filter((x) => x != null); out.total = all.length ? Math.max(...all) : null; }
    else { const t = printed.filter((l) => /^TOT.?L\b/.test(l)).pop(); out.total = t ? money(t) : null; }
    if (o.gst === "eleventh") out.gst = out.total == null ? null : r2(out.total / 11);
    else { const g = printed.find((l) => /GST incl/i.test(l)); out.gst = g ? money(g) : null; }
    return out;
  }
  function read(rc, o) {
    if ((rc.contrast < MIN_CONTRAST && o.faded === "ask") || (rc.regions.length > 1 && o.multi === "ask")) return { retake: true, why: rc.contrast < MIN_CONTRAST ? "print contrast " + rc.contrast + " is below " + MIN_CONTRAST : rc.regions.length + " receipts in one frame" };
    const parts = rc.regions.map((l) => readOne(l, o)), out = parts[0];
    for (const p of parts.slice(1)) { out.total = r2((out.total || 0) + (p.total || 0)); out.gst = r2((out.gst || 0) + (p.gst || 0)); }
    return out;
  }
  function grade(rc, out) {
    const issues = [];
    if (rc.gold.retake && !out.retake) issues.push({ cat: "missedRetake", label: "Retake", f: "retake" });
    else if (!rc.gold.retake && out.retake) issues.push({ cat: "extraRetake", label: "Retake", f: "retake" });
    else if (!rc.gold.retake) FIELDS.forEach(([f, label]) => { if (out[f] !== rc.gold[f]) issues.push({ cat: "wrong", f, label }); });
    return issues;
  }
  const runAll = (o) => RECEIPTS.map((c) => { const out = read(c, o); return { c, out, issues: grade(c, out) }; });
  const API = { RECEIPTS, REF, RELEASES, read, grade, runAll, money };
  if (typeof module === "object" && module) module.exports = API;

  const show = (f, v) => (v == null ? "(no value)" : f === "total" || f === "gst" ? "$" + v.toFixed(2) : String(v));
  const CAT = [["wrong", "Wrong fields", "fields"], ["missedRetake", "Photos that needed a retake", "read anyway"], ["extraRetake", "Unneeded retakes", "photos"]];
  let ver = "Release A", sel = "R1";
  function draw() {
    $("cmx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("cmx-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), I = R.flatMap((r) => r.issues), n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("cmx-stats").innerHTML = st("Receipts exactly right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l, s]) => st(l, n(k), n(k) ? "bad" : "good", s)).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.f)));
    const was = keys(runAll(RELEASES["Release A"])), cur = keys(R), fx = [...was].filter((k) => !cur.has(k)).length, nw = [...cur].filter((k) => !was.has(k)).length;
    $("cmx-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fx} problem${fx === 1 ? "" : "s"} fixed, ${nw} new problem${nw === 1 ? "" : "s"}.`;
    $("cmx-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.regions[0][0])}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.map((i) => i.label).join(", ") : r.out.retake ? "retake asked" : "fields right"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), bad = new Set(r.issues.map((i) => i.f));
    const goldCell = (f) => (r.c.gold.retake ? "ask for a retake" : show(f, r.c.gold[f]));
    const gotCell = (f) => (r.out.retake ? "retake asked" : show(f, r.out[f]));
    $("cmx-detail").innerHTML = `<div class="label">${r.c.id}, print contrast ${r.c.contrast}, ${r.c.regions.length} receipt${r.c.regions.length > 1 ? "s" : ""} in frame</div>
      <div class="cmx-photos">${r.c.regions.map((l) => `<pre class="mono small" style="white-space:pre-wrap;opacity:${Math.max(0.35, r.c.contrast)}">${esc(l.join("\n"))}</pre>`).join("")}</div>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:440px"><thead><tr><th>Field</th><th>Marked by hand</th><th>This release</th></tr></thead><tbody>${FIELDS.map(([f, l]) => `<tr><td>${l}</td><td class="small">${esc(goldCell(f))}</td><td class="small">${bad.has(f) || bad.has("retake") ? `<span class="pill bad">${esc(gotCell(f))}</span>` : esc(gotCell(f))}</td></tr>`).join("")}</tbody></table></div>
      ${r.out.retake ? `<p class="small">Retake asked: ${esc(r.out.why)}.</p>` : ""}
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.label)}: ${i.cat === "wrong" ? "wrong value" : i.cat === "missedRetake" ? "should have asked for a retake" : "retake was not needed"}</span>`).join(" ")}</p>` : '<p class="note">Matches the receipt marked by hand.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("cmx-custom").innerHTML = `<div class="label">Build your own reader</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cmx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cmx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; draw(); } };
    $("cmx-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); draw(); } };
    Object.keys(OPTIONS).forEach((k) => ($("cmx-c-" + k).onchange = () => { custom[k] = $("cmx-c-" + k).value; draw(); }));
    draw();
  });
})();
