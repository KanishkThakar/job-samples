/* Bid leveling test set (demo). Three synthetic trade packages, each with a scope baseline and three subcontractor
   bids (PDF-style pages or an Excel-style bid form) with planted issues: missing scope, exclusions buried in later
   pages, unit mismatches, arithmetic errors and alternates mixed into the base price. A hand-built leveling sheet per
   package is the answer key; two simulated agent versions (and any JSON you paste) are scored line by line.
   Subcontractors, prices and documents are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (v) => "$" + Math.round(v).toLocaleString("en");
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
  // Correct conversions to the baseline unit price (real factors): 1 SY = 9 SF; 1 CY = 0.764555 m³.
  const TO_BASE = { "SY>SF": 1 / 9, "m³>CY": 0.764555 };

  const L = (code, desc, qty, unit, up, extra) => ({ code, desc, qty, unit, up, ...extra });
  const PACKAGES = [
    { id: "P1", trade: "Drywall and acoustical ceilings",
      baseline: [["09-2116", "Gypsum board partitions", 26000, "SF"], ["09-2216", "Shaft wall assemblies, fire-rated", 4100, "SF"], ["09-5113", "Acoustical panel ceilings", 12400, "SF"], ["07-8400", "Firestopping at rated penetrations", 1, "LS"], ["09-2900", "Corner guards", 1500, "LF"]],
      bids: [
        { bidder: "Halvorne Interiors", format: "PDF", pages: 7, stated: 191430,
          lines: [L("09-2116", "Gypsum board partitions", 26000, "SF", 3.85), L("09-2216", "Shaft walls, rated", 4100, "SF", 6.4), L("09-5113", "ACT ceilings", 12400, "SF", 4.1), L("07-8400", "Firestopping", 1, "LS", 0, { incl: true }), L("09-2900", "Corner guards", 1500, "LF", 9.5)],
          clauses: [{ page: 4, code: "09-5113", text: "Ceiling grid seismic bracing per drawings, included." }, { page: 6, code: "07-8400", text: "Firestopping of penetrations by others.", excludes: true }] },
        { bidder: "Brisket & Vale Drywall", format: "Excel", stated: 193803,
          lines: [L("09-2116", "GWB partitions", 26000, "SF", 3.7), L("09-2216", "Shaft wall", 4100, "SF", 6.9), L("09-5113", "Acoustical ceilings", 1378, "SY", 33.5), L("07-8400", "Firestopping", 1, "LS", 9800), L("09-2900", "Corner guards", 1500, "LF", 8.9)],
          clauses: [{ page: 1, code: "09-2116", text: "Level 4 finish throughout." }] },
        { bidder: "Corvanti Builders", format: "PDF", pages: 5, stated: 194840,
          lines: [L("09-2116", "Partitions", 26000, "SF", 3.6), L("09-2216", "Shaft wall assemblies", 4100, "SF", 6.1), L("09-5113", "Acoustical ceilings", 12400, "SF", 3.95), L("07-8400", "Firestopping", 1, "LS", 8400), L("09-2900", "Corner guards", 1500, "LF", 9.1), L("ALT-1", "Abuse-resistant board at corridors", 1, "LS", 14200, { alt: true })],
          clauses: [{ page: 3, code: "09-2216", text: "Shaft wall per UL design listed on drawings." }] },
      ],
      issues: [["Halvorne Interiors", "exclusion", "07-8400"], ["Brisket & Vale Drywall", "unit", "09-5113"], ["Corvanti Builders", "alternate", "ALT-1"], ["Corvanti Builders", "arithmetic", ""]] },
    { id: "P2", trade: "Electrical and fire alarm",
      baseline: [["26-0519", "Branch circuit wiring", 1, "LS"], ["26-2416", "Panelboards", 14, "EA"], ["26-5119", "Interior LED fixtures", 620, "EA"], ["26-5600", "Site lighting poles", 18, "EA"], ["01-5100", "Temporary power and lighting", 1, "LS"], ["28-4600", "Fire alarm system", 1, "LS"]],
      bids: [
        { bidder: "Quellen Electric", format: "Excel", stated: 883400,
          lines: [L("26-0519", "Branch wiring", 1, "LS", 412000), L("26-2416", "Panelboards", 14, "EA", 6800), L("26-5119", "LED fixtures", 620, "EA", 310), L("01-5100", "Temp power", 1, "LS", 38000), L("28-4600", "Fire alarm", 1, "LS", 146000)],
          clauses: [{ page: 1, code: "26-5119", text: "Fixtures per schedule, no substitutions." }] },
        { bidder: "Ardency Electrical", format: "Excel", stated: 962000,
          lines: [L("26-0519", "Branch circuits", 1, "LS", 398000), L("26-2416", "Panels", 14, "EA", 7100), L("26-5119", "Interior fixtures", 620, "EA", 295), L("26-5600", "Site poles", 18, "EA", 5900), L("01-5100", "Temporary power", 1, "LS", 41500), L("28-4600", "Fire alarm", 1, "LS", 152000)],
          clauses: [] },
        { bidder: "Nordby & Pask", format: "PDF", pages: 6, stated: 1004100,
          lines: [L("26-0519", "Branch circuit wiring", 1, "LS", 405000), L("26-2416", "Panelboards", 14, "EA", 6500), L("26-5119", "Interior LED fixtures", 620, "EA", 335), L("OPT-B", "Option B: networked lighting controls", 1, "LS", 48000, { alt: true }), L("26-5600", "Site lighting poles", 18, "EA", 6300), L("01-5100", "Temporary power", 1, "LS", 0, { incl: true }), L("28-4600", "Fire alarm", 1, "LS", 139000)],
          clauses: [{ page: 5, code: "01-5100", text: "Temporary power and lighting are excluded.", excludes: true }] },
      ],
      issues: [["Quellen Electric", "missing", "26-5600"], ["Ardency Electrical", "arithmetic", ""], ["Nordby & Pask", "exclusion", "01-5100"], ["Nordby & Pask", "alternate", "OPT-B"]] },
    { id: "P3", trade: "Cast-in-place concrete",
      baseline: [["03-3000", "Slab on grade, 6 in", 540, "CY"], ["03-3100", "Spread footings", 210, "CY"], ["03-2100", "Reinforcing steel", 52, "TON"], ["03-3500", "Floor finishing and curing", 29000, "SF"], ["07-2616", "Vapor retarder under slab", 29000, "SF"]],
      bids: [
        { bidder: "Grevlin Concrete", format: "Excel", stated: 304206,
          lines: [L("03-3000", "Slab on grade", 413, "m³", 238), L("03-3100", "Footings", 161, "m³", 262), L("03-2100", "Rebar", 52, "TON", 2050), L("03-3500", "Finishing", 29000, "SF", 1.35), L("07-2616", "Vapor retarder", 29000, "SF", 0.62)],
          clauses: [{ page: 1, code: "03-3000", text: "Pump included." }] },
        { bidder: "Pellucid Paving", format: "PDF", pages: 7, stated: 175790,
          lines: [L("03-3000", "SOG 6 in", 540, "CY", 176), L("03-3100", "Spread footings", 210, "CY", 205), L("03-2100", "Reinforcing", 52, "TON", 0, { incl: true }), L("03-3500", "Finish and cure", 29000, "SF", 1.3)],
          clauses: [{ page: 6, code: "03-2100", text: "Reinforcing steel furnished by owner; placement only.", excludes: true }] },
        { bidder: "Marrow Bay Construction", format: "PDF", pages: 4, stated: 323000,
          lines: [L("03-3000", "Slab on grade", 540, "CY", 189), L("03-3100", "Footings", 210, "CY", 214), L("03-2100", "Reinforcing steel", 52, "TON", 2269.23), L("03-3500", "Floor finishing", 29000, "SF", 1.42), L("07-2616", "Vapor retarder", 29000, "SF", 0.58)],
          clauses: [{ page: 3, code: "07-2616", text: "Vapor retarder: excluded from our warranty only; material and installation included." }] },
      ],
      issues: [["Grevlin Concrete", "unit", "03-3000"], ["Grevlin Concrete", "unit", "03-3100"], ["Pellucid Paving", "exclusion", "03-2100"], ["Pellucid Paving", "missing", "07-2616"]] },
  ];
  // Marrow Bay's rebar unit price is set so the line extends to a round $118,000.
  PACKAGES[2].bids[2].lines[2].up = 118000 / 52;

  // The answer key: a hand-built leveling sheet. Uses the planted annotations directly, the baseline quantity for every
  // line, correct unit factors, and a plug equal to the median of the other bids for any missing or excluded item.
  function gold(P) {
    const base = Object.fromEntries(P.baseline.map(([code, , qty, unit]) => [code, { qty, unit }]));
    const rows = P.bids.map((b) => {
      const amt = {}, plug = {};
      for (const [code] of P.baseline) {
        const ln = b.lines.find((l) => l.code === code); const ex = b.clauses.some((c) => c.excludes && c.code === code);
        if (!ln || ln.incl || ex) { plug[code] = true; continue; }
        const f = ln.unit === base[code].unit ? 1 : TO_BASE[`${ln.unit}>${base[code].unit}`];
        amt[code] = ln.up * f * base[code].qty;
      }
      return { b, amt, plug };
    });
    rows.forEach((r) => Object.keys(r.plug).forEach((code) => { r.amt[code] = median(rows.filter((o) => o !== r && !o.plug[code]).map((o) => o.amt[code])); }));
    const out = { recommend: "", bids: {} };
    rows.forEach((r) => { out.bids[r.b.bidder] = { amounts: r.amt, plugs: Object.keys(r.plug), total: Object.values(r.amt).reduce((a, v) => a + v, 0) }; });
    out.recommend = Object.entries(out.bids).sort((a, b) => a[1].total - b[1].total)[0][0];
    return out;
  }

  // Simulated agent versions: the same leveling steps with different reading habits and bugs.
  const AGENTS = {
    "Agent v1 (synthetic)": { pdfPages: 3, convert: null, alt: null, trustStated: true },
    "Agent v2 (synthetic)": { pdfPages: Infinity, convert: { "SY>SF": 1 / 9, "m³>CY": 0.9144 }, alt: /^ALT/, trustStated: false },
  };
  const EXCL = /by others|excluded|furnished by owner/i;
  function agent(P, o) {
    const base = Object.fromEntries(P.baseline.map(([code, , qty, unit]) => [code, { qty, unit }]));
    const rows = P.bids.map((b) => {
      const flags = [], amt = {}, plug = {};
      const seen = b.clauses.filter((c) => b.format !== "PDF" || c.page <= o.pdfPages);
      const excl = new Set(seen.filter((c) => EXCL.test(c.text)).map((c) => c.code));
      excl.forEach((code) => flags.push(`exclusion:${code}`));
      for (const ln of b.lines) {
        if (o.alt && o.alt.test(ln.code)) { flags.push(`alternate:${ln.code}`); continue; }
        if (!base[ln.code]) { amt[ln.code] = ln.up * ln.qty; continue; } // not in the baseline: carried into the base price
        if (excl.has(ln.code)) { plug[ln.code] = true; continue; }
        let up = ln.up;
        if (ln.unit !== base[ln.code].unit && o.convert) { up *= o.convert[`${ln.unit}>${base[ln.code].unit}`]; flags.push(`unit:${ln.code}`); }
        amt[ln.code] = ln.incl ? 0 : up * base[ln.code].qty;
      }
      for (const [code] of P.baseline) if (!b.lines.some((l) => l.code === code)) { plug[code] = true; flags.push(`missing:${code}`); }
      const lineSum = b.lines.reduce((a, l) => a + l.up * l.qty, 0);
      if (!o.trustStated && Math.abs(lineSum - b.stated) > 1) flags.push("arithmetic");
      return { b, flags, amt, plug };
    });
    rows.forEach((r) => Object.keys(r.plug).forEach((code) => { r.amt[code] = median(rows.filter((x) => x !== r && !x.plug[code] && x.amt[code] > 0).map((x) => x.amt[code])); }));
    const out = { recommend: "", bids: {} };
    rows.forEach((r) => { const plugSum = Object.keys(r.plug).reduce((a, c) => a + r.amt[c], 0); out.bids[r.b.bidder] = { flags: r.flags, amounts: Object.fromEntries(Object.entries(r.amt).map(([k, v]) => [k, Math.round(v * 100) / 100])), total: Math.round(o.trustStated ? r.b.stated + plugSum : Object.values(r.amt).reduce((a, v) => a + v, 0)) }; });
    out.recommend = Object.entries(out.bids).sort((a, b) => a[1].total - b[1].total)[0][0];
    return out;
  }
  const RELEASES = Object.fromEntries(Object.entries(AGENTS).map(([n, o]) => [n, Object.fromEntries(PACKAGES.map((P) => [P.id, agent(P, o)]))]));
  const GOLD = Object.fromEntries(PACKAGES.map((P) => [P.id, gold(P)]));

  // Scorer: planted issues found, false flags, line cells within 0.5% of the key, totals within 0.5%, award.
  const near = (a, b) => typeof a === "number" && Math.abs(a - b) <= 0.005 * Math.max(1, Math.abs(b));
  function score(out) {
    const per = PACKAGES.map((P) => {
      const G = GOLD[P.id], A = (out || {})[P.id] || { bids: {} };
      const planted = P.issues.map(([bidder, type, code]) => { const key = code ? `${type}:${code}` : type; return { bidder, key, found: ((A.bids[bidder] || {}).flags || []).includes(key) }; });
      const falseFlags = []; P.bids.forEach((b) => ((A.bids[b.bidder] || {}).flags || []).forEach((f) => { if (!P.issues.some(([bd, t, c]) => bd === b.bidder && (c ? `${t}:${c}` : t) === f)) falseFlags.push({ bidder: b.bidder, f }); }));
      const cells = []; P.bids.forEach((b) => { const g = G.bids[b.bidder], a = A.bids[b.bidder] || { amounts: {} };
        P.baseline.forEach(([code]) => cells.push({ bidder: b.bidder, code, want: g.amounts[code], got: (a.amounts || {})[code], ok: near((a.amounts || {})[code], g.amounts[code]), plug: g.plugs.includes(code) }));
        Object.keys(a.amounts || {}).filter((k) => !P.baseline.some(([c]) => c === k)).forEach((k) => cells.push({ bidder: b.bidder, code: k, want: 0, got: a.amounts[k], ok: false, extra: true })); });
      const totals = P.bids.map((b) => ({ bidder: b.bidder, want: G.bids[b.bidder].total, got: (A.bids[b.bidder] || {}).total, ok: near((A.bids[b.bidder] || {}).total, G.bids[b.bidder].total) }));
      return { P, G, A, planted, falseFlags, cells, totals, awardOk: A.recommend === G.recommend };
    });
    const sum = (f) => per.reduce((a, p) => a + f(p), 0);
    return { per, found: sum((p) => p.planted.filter((x) => x.found).length), issues: sum((p) => p.planted.length), falseFlags: sum((p) => p.falseFlags.length), wrongCells: sum((p) => p.cells.filter((c) => !c.ok && !c.extra).length), extras: sum((p) => p.cells.filter((c) => c.extra).length), cells: sum((p) => p.cells.filter((c) => !c.extra).length), totalsOk: sum((p) => p.totals.filter((t) => t.ok).length), totalsN: sum((p) => p.totals.length), awards: sum((p) => (p.awardOk ? 1 : 0)) };
  }

  const docHtml = (b, P) => {
    const tbl = `<table class="small"><tr><th>Item</th><th>Description</th><th>Qty</th><th>Unit</th><th>Unit price</th><th>Amount</th></tr>${b.lines.map((l) => `<tr><td class="mono">${esc(l.code)}</td><td>${esc(l.desc)}</td><td class="mono">${l.qty.toLocaleString("en")}</td><td>${esc(l.unit)}</td><td class="mono">${l.incl ? "incl." : "$" + l.up.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td><td class="mono">${l.incl ? "incl." : money(l.up * l.qty)}</td></tr>`).join("")}<tr><td></td><td colspan="4"><b>Total base bid</b></td><td class="mono"><b>${money(b.stated)}</b></td></tr></table>`;
    if (b.format === "Excel") return `<div class="small note">Sheet “Bid form”</div><div class="tablewrap">${tbl}</div><div class="small note" style="margin-top:6px">Sheet “Notes”: ${b.clauses.length ? b.clauses.map((c) => esc(c.text)).join(" · ") : "(empty)"}</div>`;
    const pages = [];
    for (let p = 1; p <= b.pages; p++) {
      const cl = b.clauses.filter((c) => c.page === p).map((c) => `<div>${esc(c.text)}</div>`).join("");
      pages.push(`<div class="case"><div class="meta">${esc(b.bidder)} · page ${p} of ${b.pages}</div>${p === 1 ? `Proposal for ${esc(P.trade.toLowerCase())}, bid package ${P.id}. Pricing valid 60 days.` : p === 2 ? tbl : `<div class="note small">${p === b.pages ? "Signature page." : "Qualifications, schedule and general conditions."}</div>${cl}`}</div>`);
    }
    return pages.join("");
  };

  const $ = (id) => document.getElementById(id);
  let current = Object.keys(RELEASES)[0];
  function show(out) {
    const S = score(out); const pi = +$("ar-pkg").value; const X = S.per[pi]; const P = X.P;
    const cell = (bidder, code) => { const c = X.cells.find((x) => x.bidder === bidder && x.code === code); return `<td class="mono small"${c.ok ? "" : ' style="background:var(--bad-soft)"'}>${money(c.want)}${c.plug ? ' <span class="pill warn">plug</span>' : ""}<div class="${c.ok ? "note" : ""}">${c.got === undefined ? "agent: (none)" : "agent: " + money(c.got)}</div></td>`; };
    const extras = X.cells.filter((c) => c.extra);
    $("ar-out").innerHTML = `
      <div class="grid3">
        <div class="card"><div class="label">Planted issues found</div><div class="stat">${S.found}/${S.issues}</div><div class="note">${S.falseFlags} false flag${S.falseFlags === 1 ? "" : "s"} across all three packages.</div></div>
        <div class="card"><div class="label">Wrong leveled lines</div><div class="stat" style="color:${S.wrongCells + S.extras ? "var(--bad)" : "var(--good)"}">${S.wrongCells} <small>of ${S.cells} baseline lines</small></div><div class="note">More than 0.5% off the leveling sheet. Alternates or extra lines carried into a base price: ${S.extras}. Leveled totals within 0.5%: ${S.totalsOk}/${S.totalsN}.</div></div>
        <div class="card"><div class="label">Right award recommendation</div><div class="stat">${S.awards}/${PACKAGES.length}</div><div class="note">${S.per.map((p) => `${p.P.id} ${p.awardOk ? "✓" : "✗"}`).join(" · ")}</div></div>
      </div>
      <div class="card" style="margin-top:14px"><div class="label">${P.id} ${esc(P.trade)}: leveling sheet (key) vs agent, every line at the baseline quantity</div><div class="tablewrap" style="border:0"><table><tr><th>Baseline item</th>${P.bids.map((b) => `<th>${esc(b.bidder)}<div class="note" style="text-transform:none;letter-spacing:0">${b.format}, stated ${money(b.stated)}</div></th>`).join("")}</tr>
        ${P.baseline.map(([code, desc, qty, unit]) => `<tr><td><span class="mono small">${code}</span> ${esc(desc)}<div class="note small">${qty.toLocaleString("en")} ${unit}</div></td>${P.bids.map((b) => cell(b.bidder, code)).join("")}</tr>`).join("")}
        ${extras.length ? `<tr><td>Carried into base price, not in the baseline</td>${P.bids.map((b) => { const e = extras.filter((c) => c.bidder === b.bidder); return `<td class="mono small"${e.length ? ' style="background:var(--bad-soft)"' : ""}>${e.map((c) => `${esc(c.code)} ${money(c.got)}`).join("<br>") || "none"}</td>`; }).join("")}</tr>` : ""}
        <tr><td><b>Leveled total</b></td>${X.totals.map((t) => `<td class="mono"><b>${money(t.want)}</b><div class="${t.ok ? "note" : ""}" style="${t.ok ? "" : "color:var(--bad)"}">agent: ${t.got === undefined ? "(none)" : money(t.got)}</div></td>`).join("")}</tr>
        <tr><td><b>Award to</b></td><td colspan="${P.bids.length}">Key: <b>${esc(X.G.recommend)}</b> · agent: <span class="pill ${X.awardOk ? "good" : "bad"}">${esc(X.A.recommend || "(none)")}</span> · lowest stated bid: ${esc(P.bids.slice().sort((a, b) => a.stated - b.stated)[0].bidder)}</td></tr></table></div></div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Planted issues in ${P.id}</div>${X.planted.map((x) => `<div class="small" style="margin:5px 0"><span class="pill ${x.found ? "good" : "bad"}">${x.found ? "found" : "missed"}</span> ${esc(x.bidder)} · <span class="mono">${esc(x.key)}</span></div>`).join("")}</div>
        <div class="card"><div class="label">False flags in ${P.id}</div>${X.falseFlags.length ? X.falseFlags.map((f) => `<div class="small" style="margin:5px 0"><span class="pill bad">false flag</span> ${esc(f.bidder)} · <span class="mono">${esc(f.f)}</span></div>`).join("") : '<span class="pill good">none</span>'}</div>
      </div>
      <details style="margin-top:14px"><summary>Read the ${P.bids.length} bid documents for ${P.id}</summary><div class="grid3" style="margin-top:10px;align-items:start">${P.bids.map((b) => `<div><div class="label">${esc(b.bidder)} · ${b.format}</div>${docHtml(b, P)}</div>`).join("")}</div></details>`;
  }
  function drawTabs() {
    $("ar-tabs").innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    $("ar-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; $("ar-json").value = JSON.stringify(current === "__own" ? Object.fromEntries(PACKAGES.map((P) => [P.id, { recommend: "", bids: Object.fromEntries(P.bids.map((b2) => [b2.bidder, { flags: [], amounts: {}, total: 0 }])) }])) : RELEASES[current], null, 1); drawTabs(); run(); }));
  }
  function run() { let out; try { out = JSON.parse($("ar-json").value); $("ar-msg").textContent = ""; } catch (e) { $("ar-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; } show(out); }
  window.addEventListener("DOMContentLoaded", () => {
    $("ar-pkg").innerHTML = PACKAGES.map((P, i) => `<option value="${i}">${P.id} · ${esc(P.trade)}</option>`).join("");
    $("ar-json").value = JSON.stringify(RELEASES[current], null, 1);
    $("ar-pkg").oninput = run; $("ar-go").onclick = run; drawTabs(); run();
  });
})();
