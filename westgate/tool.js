/* RFQ line item test set (demo). Four synthetic RFQs (an email, a spreadsheet, an OCR'd scan and a PDF table) with
   the correct pipe, valve and fitting lines, and a scorer that matches any release's extracted lines to them,
   accepts equivalent notation (DN80 = NPS 3, STD = Sch 40 up to NPS 10, 300# = Class 300) and scores each field.
   Buyers, jobs and quantities are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const L = (item, size, material, schedule, rating, qty, uom) => ({ item, size, material, schedule, rating, qty, uom });
  const DOCS = [
    { id: "D1", kind: "email", title: "Email from a fabricator", raw:
`From: purchasing@ridgeline-fab.example
Subject: RFQ - pump skid, job 9-4471

Hi, please quote the following:
- 240 ft 2" Sch 40 A106 Gr B seamless pipe, PE
- 18 ea 2" 90 LR elbow, Sch 40, A234 WPB, BW
- 6 ea 2" 150# RFWN flange, A105, Sch 40 bore
- 2 ea 2" 300# gate valve, A216 WCB, RF flanged
Need pricing by Friday. Thanks, Dana`,
      gold: [L("pipe", "2", "A106B", "40", null, 240, "ft"), L("elbow 90", "2", "A234WPB", "40", null, 18, "ea"), L("flange wn", "2", "A105", "40", "150", 6, "ea"), L("valve gate", "2", "A216WCB", null, "300", 2, "ea")] },
    { id: "D2", kind: "spreadsheet", title: "Spreadsheet from an EPC contractor", rows: [
        ["1", "4", "EA", "VALVE BALL 3/4\" 316SS 2000 WOG FNPT"],
        ["2", "10", "EA", "DN80 WN FLG CL300 RF A105 STD BORE"],
        ["3", "8", "JT", "PIPE 3\" XS A106B SMLS, 20' JOINTS"],
        ["4", "3", "EA", "CONC RED 6 X 4 STD BW A234 WPB"]],
      gold: [L("valve ball", "3/4", "316SS", null, "2000 WOG", 4, "ea"), L("flange wn", "3", "A105", "40", "300", 10, "ea"), L("pipe", "3", "A106B", "80", null, 160, "ft"), L("reducer", "6x4", "A234WPB", "40", null, 3, "ea")] },
    { id: "D3", kind: "scan", title: "Scanned, faxed RFQ (OCR text)", raw:
`ITEM  QTY  DESCRIPTION
1     l2   ELL 45 DEG 4" SCH 4O A234 WPB BW
2     5    TEE STR 4" SCH 8O A234 WPB BW
3     2    FLG BLIND 4" 6OO# RF A105`,
      gold: [L("elbow 45", "4", "A234WPB", "40", null, 12, "ea"), L("tee", "4", "A234WPB", "80", null, 5, "ea"), L("flange blind", "4", "A105", null, "600", 2, "ea")] },
    { id: "D4", kind: "pdf", title: "PDF table from a plant maintenance team", rows: [
        ["10", "1½\" SWING CHECK VALVE, CL 800, A105, SW", "6", "pcs"],
        ["20", "1½\" PIPE SCH 160 A106B, PE", "60", "ft"]],
      gold: [L("valve check", "1-1/2", "A105", null, "800", 6, "ea"), L("pipe", "1-1/2", "A106B", "160", null, 60, "ft")] },
  ];
  const FIELDS = [["item", "Item type"], ["size", "Size (NPS)", 1], ["material", "Material"], ["schedule", "Schedule", 1], ["rating", "Pressure class / rating", 1], ["qty", "Quantity", 1], ["uom", "Unit"]];

  // ---- Normalisers: equivalent notation counts as the same value ----
  const DN = { 15: "1/2", 20: "3/4", 25: "1", 32: "1-1/4", 40: "1-1/2", 50: "2", 65: "2-1/2", 80: "3", 100: "4", 125: "5", 150: "6", 200: "8", 250: "10", 300: "12" }; // DN to NPS (ASME B36.10 / ISO 6708)
  const frac = { "½": "1/2", "¼": "1/4", "¾": "3/4" };
  function canonSize(v) {
    if (v == null || v === "") return "";
    let s = String(v).toUpperCase().replace(/[½¼¾]/g, (c) => "-" + frac[c]).replace(/NPS|INCHES|INCH|IN\b|["”″]/g, "").trim();
    return s.split(/\s*X\s*/).map((p) => { p = p.trim().replace(/^-/, "").replace(/\s+(\d\/\d)/, "-$1"); const m = p.match(/^DN\s*(\d+)$/); return m ? DN[m[1]] || p : p; }).join("x");
  }
  const sizeNum = (c) => { const p = c.split("x")[0]; const m = p.match(/^(\d+)(?:-(\d+)\/(\d+))?$|^(\d+)\/(\d+)$/); if (!m) return NaN; return m[4] ? m[4] / m[5] : +m[1] + (m[2] ? m[2] / m[3] : 0); };
  function canonSched(v, size) {
    if (v == null || v === "") return "";
    const s = String(v).toUpperCase().replace(/SCHEDULE|SCH\.?|S\//g, "").replace(/\s+/g, ""); const n = sizeNum(canonSize(size));
    if (s === "STD") return n <= 10 ? "40" : "STD";   // standard wall equals Sch 40 up to NPS 10
    if (s === "XS" || s === "XH") return n <= 8 ? "80" : "XS"; // extra strong equals Sch 80 up to NPS 8
    return s.replace(/^S(?=\d)/, "");
  }
  const canonRating = (v) => { if (v == null || v === "") return ""; const s = String(v).toUpperCase(); const m = s.match(/(\d+)\s*(WOG|CWP)/); if (m) return `${m[1]} ${m[2]}`; const d = s.match(/\d+/); return d ? d[0] : s.trim(); };
  const canonMat = (v) => { if (v == null || v === "") return ""; let s = String(v).toUpperCase().replace(/GRADE|GR\.?/g, "").replace(/[\s\-.]/g, ""); const m = s.match(/^SS(\d{3}L?)$/); return m ? m[1] + "SS" : s; };
  function canonItem(v) {
    const s = String(v == null ? "" : v).toLowerCase();
    if (/valve|vlv/.test(s)) return "valve " + ((s.match(/gate|ball|check|globe/) || ["?"])[0]);
    if (/flange|flg/.test(s)) return /blind|blnd/.test(s) ? "flange blind" : /wn|weld ?neck/.test(s) ? "flange wn" : /so|slip/.test(s) ? "flange so" : "flange ?";
    if (/elbow|ell\b|\bell/.test(s)) return /45/.test(s) ? "elbow 45" : "elbow 90";
    if (/tee/.test(s)) return "tee"; if (/red/.test(s)) return "reducer"; if (/pipe/.test(s)) return "pipe";
    return s.trim();
  }
  const canonUom = (v) => { const s = String(v == null ? "" : v).toLowerCase().trim(); return /^(ft|feet|foot|lf|')$/.test(s) ? "ft" : /^(ea|each|pc|pcs|piece|pieces)$/.test(s) ? "ea" : /^(jt|jts|joint|joints)$/.test(s) ? "jt" : s; };
  const canon = (ln) => { const size = canonSize(ln.size); return { item: canonItem(ln.item), size, material: canonMat(ln.material), schedule: canonSched(ln.schedule, ln.size), rating: canonRating(ln.rating), qty: ln.qty == null || ln.qty === "" ? "" : +String(ln.qty).replace(/,/g, ""), uom: canonUom(ln.uom) }; };

  // ---- Match release lines to gold lines inside each document, then score field by field ----
  function scoreDoc(gold, got) {
    const G = gold.map(canon), R = (got || []).map((x) => canon(x || {}));
    const pairs = [];
    G.forEach((g, i) => R.forEach((r, j) => { const s = (g.item === r.item) * 2 + (g.size === r.size) * 2 + FIELDS.slice(2).filter(([k]) => g[k] === r[k]).length; if (g.item === r.item || g.size === r.size) pairs.push([s, i, j]); }));
    pairs.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
    const gi = {}, rj = {};
    for (const [, i, j] of pairs) if (gi[i] === undefined && rj[j] === undefined) { gi[i] = j; rj[j] = i; }
    const lines = G.map((g, i) => {
      const j = gi[i]; if (j === undefined) return { i, missing: true, fields: FIELDS.map(([k]) => ({ k, ok: false })) };
      const r = R[j], raw = got[j];
      return { i, j, fields: FIELDS.map(([k]) => ({ k, ok: g[k] === r[k] || (gold[i][k] == null && r[k] === ""), got: raw[k], gotC: r[k] })) };
    });
    lines.forEach((l) => { l.ok = l.fields.every((f) => f.ok); l.critical = l.fields.some((f) => !f.ok && FIELDS.find((x) => x[0] === f.k)[2]); });
    const extras = R.map((_, j) => j).filter((j) => rj[j] === undefined).map((j) => got[j]);
    return { lines, extras };
  }
  function scoreAll(rel) {
    const docs = DOCS.map((d) => ({ d, ...scoreDoc(d.gold, rel[d.id]) }));
    const all = docs.flatMap((x) => x.lines);
    const perField = FIELDS.map(([k, label, crit], fi) => ({ k, label, crit, ok: all.filter((l) => l.fields[fi].ok).length, n: all.length }));
    return { docs, n: all.length, ok: all.filter((l) => l.ok).length, critical: all.filter((l) => l.critical).length, missing: all.filter((l) => l.missing).length, extras: docs.reduce((s, x) => s + x.extras.length, 0), perField };
  }

  // ---- Two synthetic extraction releases ----
  const copy = () => Object.fromEntries(DOCS.map((d) => [d.id, d.gold.map((g) => ({ ...g }))]));
  const V1 = copy();
  V1.D1[3].rating = "3000";                                   // 300# read as 3000
  V1.D2[1].size = "80";                                       // DN80 taken as 80 inches
  V1.D2[2] = { ...V1.D2[2], qty: 8, uom: "jt" };              // joints not converted to feet
  V1.D2[3].schedule = "STD";                                  // correct: STD is Sch 40 at NPS 6
  V1.D3[0].qty = 2;                                           // OCR "l2" read as 2
  V1.D3[1].schedule = "8";                                    // OCR "8O" read as 8
  V1.D4[0].size = "1/2";                                      // "1½" lost its whole number
  V1.D4[1].size = "1/2";
  const V2 = copy();
  V2.D1[3].rating = "3000";                                   // still wrong
  V2.D1[2].material = "A234 WPB";                             // new: material carried down from the elbow line above
  V2.D2[1].size = "DN80";                                     // correct: the scorer maps DN80 to NPS 3
  V2.D4.forEach((l) => (l.size = "1 1/2"));                   // correct, different notation
  const RELEASES = { "Extractor v1 (synthetic)": V1, "Extractor v2 (synthetic)": V2 };

  const docHtml = (d) => {
    let body = d.raw ? `<pre class="wg-raw ${d.kind}">${esc(d.raw)}</pre>` : d.kind === "spreadsheet"
      ? `<div class="tablewrap"><table class="wg-sheet"><tr><th>Line</th><th>Qty</th><th>UOM</th><th>Description</th></tr>${d.rows.map((r) => `<tr>${r.map((c) => `<td class="mono">${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div>`
      : `<div class="tablewrap"><table><tr><th>Item</th><th>Description</th><th>Qty</th><th>Unit</th></tr>${d.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div>`;
    const gold = `<details style="margin-top:8px"><summary class="small">Correct lines</summary><div class="tablewrap" style="margin-top:6px"><table><tr>${FIELDS.map(([, l]) => `<th>${l}</th>`).join("")}</tr>${d.gold.map((g) => `<tr>${FIELDS.map(([k]) => `<td class="mono small">${g[k] == null ? "–" : esc(g[k])}</td>`).join("")}</tr>`).join("")}</table></div></details>`;
    return `<div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><b>${d.id} · ${esc(d.title)}</b><span class="pill info">${d.kind}</span></div>${body}${gold}</div>`;
  };
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const bar = (label, ok, n, crit) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(label)}${crit ? ' <span class="pill bad">quote-breaking</span>' : ""}</span><span class="mono">${ok}/${n}</span></div><div class="bar"><span style="width:${pct(ok, n)}%;background:${ok === n ? "var(--good)" : "var(--accent)"}"></span></div></div>`;

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("wg-docs").innerHTML = DOCS.map(docHtml).join("");
    const tabs = document.getElementById("wg-tabs"), ta = document.getElementById("wg-ta"), out = document.getElementById("wg-out");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const blank = Object.fromEntries(DOCS.map((d) => [d.id, [{ item: "", size: "", material: "", schedule: "", rating: "", qty: "", uom: "" }]]));
    const draw = () => {
      tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur] || blank, null, 1); draw(); run(); }));
    };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by document id (D1 to D4), each an array of lines"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = scoreAll(rel), base = cur !== names[0] && RELEASES[cur] ? scoreAll(RELEASES[names[0]]) : null;
      const newly = base ? s.docs.flatMap((x, di) => x.lines.filter((l, li) => !l.ok && base.docs[di].lines[li].ok).map((l) => `${x.d.id}-${l.i + 1}`)) : [];
      const fixed = base ? s.docs.reduce((n, x, di) => n + x.lines.filter((l, li) => l.ok && !base.docs[di].lines[li].ok).length, 0) : 0;
      const kinds = {}; s.docs.forEach((x) => { const k = (kinds[x.d.kind] = kinds[x.d.kind] || { ok: 0, n: 0 }); x.lines.forEach((l) => { k.n++; if (l.ok) k.ok++; }); });
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Lines fully right</div><div class="stat">${s.ok}/${s.n} <small>${pct(s.ok, s.n)}%</small></div><div class="note">${s.missing} missed · ${s.extras} extra</div></div>
        <div class="card"><div class="label">Lines that would misquote</div><div class="stat" style="color:${s.critical ? "var(--bad)" : "var(--good)"}">${s.critical}</div><div class="note">Wrong size, schedule, class or quantity, or a missed line.</div></div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div>${base ? `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} worse</span>` : "0 worse"}</div><div class="note">${fixed} fixed · newly broken: ${newly.join(", ") || "none"}</div>` : '<div class="note">Pick another release to compare.</div>'}</div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Accuracy by field</div>${s.perField.map((p) => bar(p.label, p.ok, p.n, p.crit)).join("")}</div>
        <div class="card"><div class="label">Lines fully right by source format</div>${Object.entries(kinds).map(([k, v]) => bar(k, v.ok, v.n)).join("")}</div></div>
        <div style="margin-top:16px"><div class="label">Lines this release gets wrong</div>${s.docs.flatMap((x) => x.lines.filter((l) => !l.ok).map((l) => { const g = x.d.gold[l.i];
          return `<div class="case fail"><div class="meta">${x.d.id}-${l.i + 1} · ${x.d.kind} ${l.critical ? '<span class="pill bad">would misquote</span>' : ""} ${newly.includes(`${x.d.id}-${l.i + 1}`) ? '<span class="pill bad">newly broken</span>' : ""}</div><div>${esc(g.item)} · ${esc(g.size)}</div>${l.missing ? '<div class="small">No extracted line matches this one.</div>' : l.fields.filter((f) => !f.ok).map((f) => `<div class="small"><b>${esc(FIELDS.find((z) => z[0] === f.k)[1])}</b>: expected <span class="diff-add">${esc(g[f.k] == null ? "(none)" : g[f.k])}</span> got <span class="diff-del">${esc(f.got === undefined || f.got === null || f.got === "" ? "(nothing)" : f.got)}</span> <span class="note">read as ${esc(f.gotC === "" ? "empty" : f.gotC)}</span></div>`).join("")}</div>`; })).join("") || '<span class="pill good">every line right</span>'}
        ${s.docs.flatMap((x) => x.extras.map((e) => `<div class="small" style="margin-top:6px"><span class="pill warn">extra</span> ${x.d.id}: ${esc(JSON.stringify(e))}</div>`)).join("")}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run();
    document.getElementById("wg-go").onclick = run;
  });
})();
