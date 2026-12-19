/* Management accounts extraction test set (demo). Ten synthetic management-accounts files for small Kenyan businesses in
   many layouts, with traps planted on purpose (home-made line names, split cost-of-sales lines, figures in thousands on
   one sheet and in shillings on another, a duplicated and a missing period, M-Pesa receipts mixed with bank deposits,
   one-off items, unstated units). Each file is mapped by hand to a standard P&L. Two stand-in P&L Generator versions
   run for real on the rendered files and are scored on line mapping, period coverage, ratio accuracy and the files
   they should have sent to a credit officer. Every business and figure is invented. The A/B/C band is a made-up
   placeholder rule, not a credit or lending rule. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const CATS = { REV: "Revenue", COS: "Cost of sales", OPEX: "Operating expense", DEP: "Depreciation", FIN: "Finance cost", ONEOFF: "One-off (left out of ratios)", XFER: "Not income or expense", TOTAL: "Subtotal (ignore)" };

  // ---------- The ten files (synthetic) ----------
  // Line: [name, hand label, base KES per month, options]. Options: g growth per month, s seasonal amplitude, of/r ratio of another line, only months, sum of lines.
  const FILES = [
    { id: "F01", biz: "Kivulo Recyclers", sector: "Green manufacturing, recycled plastics", traps: ["clean"], start: [2025, 0], layout: "monthly", unit: "KES",
      lines: [["Revenue", "REV", 1850000, { g: 0.015 }], ["Cost of sales", "COS", 0, { of: 0, r: 0.58 }], ["Salaries", "OPEX", 260000], ["Rent", "OPEX", 90000], ["Utilities", "OPEX", 45000], ["Transport", "OPEX", 60000], ["Total operating expenses", "TOTAL", 0, { tot: "exp" }], ["Net profit", "TOTAL", 0, { tot: "net" }]] },
    { id: "F02", biz: "Ngamba Millers", sector: "Agri-business, maize milling", traps: ["non-standard line names", "split cost lines"], start: [2025, 0], layout: "monthly", unit: "Amounts in Ksh",
      why: "A home-made sheet: sales are 'sold' lines, the grain is 'bought', and four separate lines together make up cost of sales.",
      lines: [["Maize flour sold", "REV", 2400000, { s: 0.18, ph: 2 }], ["Bran sold", "REV", 180000, { s: 0.15, ph: 2 }], ["Maize grain bought", "COS", 0, { of: 0, r: 0.6 }], ["Milling labour (casuals)", "COS", 140000], ["Packaging bags", "COS", 0, { of: 0, r: 0.04 }], ["Diesel for posho mill", "COS", 95000], ["Office and phone", "OPEX", 30000], ["Watchman", "OPEX", 25000], ["Godown rent", "OPEX", 70000], ["Depreciation - mill", "DEP", 40000], ["Surplus for the month", "TOTAL", 0, { tot: "net" }]] },
    { id: "F03", biz: "Solwena Home Solar", sector: "Distributed renewable energy, solar home systems", traps: ["mixed units", "split cost lines"], start: [2025, 0], layout: "halves", unit: ["KES '000", "KES"],
      why: "January to June is in thousands of shillings, July to December in shillings, on two sheets of the same file.",
      lines: [["Sales of solar kits", "REV", 3100000, { g: 0.02 }], ["PAYG instalment income", "REV", 650000, { g: 0.03 }], ["Cost of kits sold", "COS", 0, { of: 0, r: 0.55 }], ["Installer commissions", "COS", 0, { of: 0, r: 0.06 }], ["Staff costs", "OPEX", 420000], ["Marketing", "OPEX", 160000], ["Rent and office", "OPEX", 110000], ["Interest on stock loan", "FIN", 85000]] },
    { id: "F04", biz: "Pikivolt Swap", sector: "Electric vehicles, battery swapping", traps: ["mobile money mixed with bank", "loan in receipts"], start: [2025, 0], layout: "monthly", unit: "KES",
      why: "The bank deposits line already includes the M-Pesa till sweeps and the card takings, so adding it to revenue counts the same money twice. A loan drawdown sits among the receipts.",
      lines: [["Swap fees - M-Pesa till", "REV", 1400000, { g: 0.03 }], ["Swap fees - card", "REV", 260000, { g: 0.02 }], ["Bank deposits incl. M-Pesa sweeps", "XFER", 0, { sum: [0, 1], r: 0.97 }], ["Loan received", "XFER", 1500000, { only: [3] }], ["Battery leasing", "COS", 0, { of: 0, r: 0.3 }], ["Electricity - charging", "COS", 0, { of: 0, r: 0.12 }], ["Station rent", "OPEX", 120000], ["Staff", "OPEX", 310000]] },
    { id: "F05", biz: "Tulivu Briquettes", sector: "Green manufacturing, charcoal briquettes", traps: ["duplicated period", "split cost lines"], start: [2025, 0], layout: "quarters", unit: "KES", revisedQ: 1,
      why: "Q2 appears twice: the first draft and a revised column. Only the revised one should count.",
      lines: [["Turnover", "REV", 980000, { g: 0.02 }], ["Raw materials (sawdust)", "COS", 0, { of: 0, r: 0.28 }], ["Production wages", "COS", 150000], ["Packaging", "COS", 0, { of: 0, r: 0.05 }], ["Admin salaries", "OPEX", 120000], ["Rent", "OPEX", 60000], ["Bank charges", "FIN", 9000]] },
    { id: "F06", biz: "Mbegu Kesho Inputs", sector: "Agri-business, seed and fertiliser supplier", traps: ["missing period"], start: [2025, 0], layout: "monthly", unit: "KES", drop: [7], refer: "August is missing; the owner has to send it before ratios are relied on.",
      why: "August 2025 is not in the file at all, so any 12-month figure needs the missing month first.",
      lines: [["Sales - seed", "REV", 1500000, { s: 0.45, ph: 0 }], ["Sales - fertiliser", "REV", 2100000, { s: 0.4, ph: 0.5 }], ["Purchases", "COS", 0, { sum: [0, 1], r: 0.74 }], ["Delivery to farmers", "OPEX", 140000], ["Staff", "OPEX", 260000], ["Shop rent", "OPEX", 85000], ["Interest - overdraft", "FIN", 45000]] },
    { id: "F07", biz: "Jualink Mini-Grid", sector: "Distributed renewable energy, mini-grid", traps: ["one-off items", "split cost lines"], start: [2025, 0], layout: "monthly", unit: "KES",
      why: "A results-based grant paid in two tranches, an insurance claim and a gain on selling a generator are real money in, but not trading income.",
      lines: [["Energy token sales", "REV", 820000, { g: 0.025 }], ["Connection fees", "REV", 90000], ["Results-based grant received", "ONEOFF", 2600000, { only: [2, 8] }], ["Insurance claim received", "ONEOFF", 480000, { only: [5] }], ["Gain on disposal of generator", "ONEOFF", 210000, { only: [9] }], ["Diesel for backup genset", "COS", 0, { of: 0, r: 0.18 }], ["Site operators", "OPEX", 150000], ["Maintenance", "OPEX", 70000], ["Depreciation", "DEP", 110000]] },
    { id: "F08", biz: "Chaguo Dairy Coolers", sector: "Agri-business, milk bulking", traps: ["financial year July to June", "contra revenue", "owner drawings"], start: [2024, 6], layout: "monthly", unit: "KES",
      why: "The year runs July 2024 to June 2025. Rejected milk is a negative revenue line, and the owner's drawings are not a business expense.",
      lines: [["Milk sales to processors", "REV", 2900000, { s: 0.2, ph: 3 }], ["Less: rejected milk returns", "REV", 0, { of: 0, r: -0.025 }], ["Milk bought from farmers", "COS", 0, { of: 0, r: 0.7 }], ["Direct cost - cooling power", "COS", 0, { of: 0, r: 0.035 }], ["Transport to processor", "OPEX", 140000], ["Staff", "OPEX", 210000], ["Owner drawings", "XFER", 150000]] },
    { id: "F09", biz: "Lumivu Lamp Assemblers", sector: "Green manufacturing, solar lamp assembly", traps: ["units not stated"], start: [2025, 0], layout: "monthly", unit: "", trueUnit: 1000, refer: "No unit anywhere and the figures look like thousands; confirm with the owner.",
      why: "No unit is written anywhere. Sales of around 2,000 a month cannot be shillings for a workshop with staff, but only the owner can confirm.",
      lines: [["Sales", "REV", 1900000, { g: 0.01 }], ["Components", "COS", 0, { of: 0, r: 0.52 }], ["Assembly wages", "COS", 210000], ["Rent", "OPEX", 65000], ["Admin", "OPEX", 90000], ["Total costs", "TOTAL", 0, { tot: "exp" }]] },
    { id: "F10", biz: "Nyota Fresh Packers", sector: "Agri-business, produce aggregation", traps: ["mobile money mixed with bank"], start: [2025, 0], layout: "monthly", unit: "KES",
      why: "Customers pay by M-Pesa or by bank transfer; both lines are separate sales. The transfer to savings is not an expense.",
      lines: [["M-Pesa sales (till)", "REV", 1250000, { g: 0.02 }], ["Sales received by bank transfer", "REV", 1700000, { g: 0.01 }], ["Produce bought", "COS", 0, { sum: [0, 1], r: 0.66 }], ["Crates and packaging", "COS", 0, { sum: [0, 1], r: 0.04 }], ["Cold room power", "OPEX", 75000], ["Staff", "OPEX", 240000], ["Transfer to savings account", "XFER", 200000]] },
  ];

  // ---------- Generate true monthly values and render each file as sheets ----------
  const mkey = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}`;
  const monthsFrom = (y, m, n) => Array.from({ length: n }, (_, k) => { const t = y * 12 + m + k; return mkey(Math.floor(t / 12), t % 12); });
  const label = (k) => { const [y, m] = k.split("-").map(Number); return `${MON[m - 1]}-${String(y).slice(2)}`; };
  const fmtCell = (v) => (Math.round(v) === 0 ? "-" : v < 0 ? `(${Math.round(-v).toLocaleString("en-US")})` : Math.round(v).toLocaleString("en-US"));
  function build(F, seed) {
    const r = rng(seed), months = monthsFrom(F.start[0], F.start[1], 12), V = [];
    F.lines.forEach(([, cat, base, o = {}], li) => {
      V[li] = months.map((_, m) => {
        if (o.tot) return 0;
        if (o.only) return o.only.includes(m) ? base : 0;
        if (o.of != null) return o.r * V[o.of][m] * (1 + 0.04 * gauss(r));
        if (o.sum) return o.r * o.sum.reduce((s, k) => s + V[k][m], 0) * (1 + 0.02 * gauss(r));
        return base * Math.pow(1 + (o.g || 0), m) * (1 + (o.s || 0) * Math.sin((2 * Math.PI * (m + (o.ph || 0))) / 12)) * (1 + 0.05 * gauss(r));
      }).map((v) => Math.round(v / 10) * 10);
    });
    F.lines.forEach(([, , , o = {}], li) => { if (!o.tot) return; V[li] = months.map((_, m) => { let exp = 0, inc = 0; F.lines.forEach(([, c], k) => { if (["COS", "OPEX", "DEP", "FIN"].includes(c)) exp += V[k][m]; if (c === "REV" || c === "ONEOFF") inc += V[k][m]; }); return o.tot === "exp" ? exp : inc - exp; }); });
    const sheet = (name, note, cols, div) => ({ name, note, cols: cols.map((c) => c.label), rows: F.lines.map(([n], li) => ({ name: n, cells: cols.map((c) => fmtCell(c.idx.reduce((s, m) => s + V[li][m], 0) * (c.mul ? c.mul[li] : 1) / div)) })) });
    const mcols = (ix) => ix.map((m) => ({ label: label(months[m]), idx: [m] }));
    let sheets;
    if (F.layout === "halves") sheets = [sheet("Jan-Jun", F.unit[0], mcols([0, 1, 2, 3, 4, 5]), 1000), sheet("Jul-Dec", F.unit[1], mcols([6, 7, 8, 9, 10, 11]), 1)];
    else if (F.layout === "quarters") {
      const q = (k, lab, mul) => ({ label: lab, idx: [3 * k, 3 * k + 1, 3 * k + 2], mul });
      const draft = F.lines.map(([, cat], li) => (cat === "REV" ? 1.07 : li % 2 ? 0.96 : 1.03)); // the first draft of Q2 differs from the revision
      sheets = [sheet("P&L by quarter", F.unit, [q(0, "Q1 2025"), q(1, "Q2 2025", draft), q(1, "Q2 2025 (revised)"), q(2, "Q3 2025"), q(3, "Q4 2025")], 1)];
    } else sheets = [sheet("P&L", F.unit, mcols(months.map((_, m) => m).filter((m) => !(F.drop || []).includes(m))), F.trueUnit || 1)];
    return { months, V, sheets };
  }
  FILES.forEach((F, k) => Object.assign(F, build(F, 9100 + k)));

  // ---------- Reading a file: periods, units, line mapping ----------
  const num = (s) => { s = String(s).trim(); if (s === "-" || s === "") return 0; const neg = /^\(.*\)$/.test(s); const v = parseFloat(s.replace(/[(),\s]/g, "")); return neg ? -v : v; };
  function periodOf(lab) {
    let m = lab.match(/^([A-Za-z]{3})[a-z]*[\s-]+(\d{2,4})/); if (m && MON.indexOf(m[1]) >= 0) { const y = m[2].length === 2 ? 2000 + +m[2] : +m[2]; return { months: [mkey(y, MON.indexOf(m[1]))], key: lab.replace(/\s*\(.*\)/, ""), revised: /revised/i.test(lab) }; }
    m = lab.match(/^Q([1-4])\s+(\d{4})/); if (m) return { months: monthsFrom(+m[2], 3 * (+m[1] - 1), 3), key: `Q${m[1]} ${m[2]}`, revised: /revised/i.test(lab) };
    return { months: [], key: lab, revised: false };
  }
  const MAPPERS = {
    v1: (n) => (/total|net profit|gross profit/i.test(n) ? "TOTAL" : /cost of sales|cogs|purchases|raw material/i.test(n) ? "COS" : /sales|revenue|turnover|income|receipts|fees|deposits|received/i.test(n) ? "REV" : "OPEX"),
    v2: (n) => /total|profit|surplus|balance/i.test(n) ? "TOTAL"
      : /transfer|sweep|deposit|drawings|loan received|capital introduced/i.test(n) ? "XFER"
      : /grant|insurance claim|disposal|write-?off|one-?off/i.test(n) ? "ONEOFF"
      : /depreciation|amortis/i.test(n) ? "DEP"
      : /interest|bank charges/i.test(n) ? "FIN"
      : /cost of|cogs|purchase|bought|raw material|direct|packaging|milling|production|diesel|leasing|charging|components|assembly/i.test(n) ? "COS"
      : /sales|revenue|turnover|income|receipts|fees|sold|returns/i.test(n) ? "REV" : "OPEX",
  };
  const VERSIONS = [
    { id: "v1", name: "P&L Generator v1", note: "Keyword mapping: any money-in word (sales, income, receipts, deposits, received) is revenue; cost of sales only when a line says cost of sales, purchases or raw materials; everything else is an operating expense. Every column is read as a period and every figure as shillings. Never refers a file." },
    { id: "v2", name: "P&L Generator v2", note: "Adds transfer, drawings and loan rules, one-off, depreciation and finance lines, direct-cost words for split cost of sales, units read per sheet, duplicated periods resolved to the revised column, and a credit-officer referral when a month is missing or no unit is stated and the figures look like thousands." },
  ];
  // run(F, map, mode): mode "gold" uses hand labels and the true unit; otherwise a version's rules.
  function run(F, mode, overrides) {
    const ver = mode === "gold" ? null : mode, catOf = {}, reasons = [];
    F.lines.forEach(([n, gold], li) => { catOf[n] = overrides && overrides[li] ? overrides[li] : ver ? MAPPERS[ver](n) : gold; });
    const monthly = {}, read = [];
    let allCells = [];
    F.sheets.forEach((S) => S.rows.forEach((row) => row.cells.forEach((c) => { const v = Math.abs(num(c)); if (v) allCells.push(v); })));
    allCells.sort((a, b) => a - b);
    const anyUnit = F.sheets.some((S) => /kes|ksh|shilling|'000|000s|thousand/i.test(S.note || ""));
    F.sheets.forEach((S) => {
      let unit = 1;
      if (mode === "gold") unit = /'000|000s|thousand/i.test(S.note || "") ? 1000 : F.trueUnit || 1;
      else if (ver === "v2") unit = /'000|000s|thousand/i.test(S.note || "") ? 1000 : 1;
      const P = S.cols.map(periodOf);
      let use = P.map(() => true);
      if (mode === "gold" || ver === "v2") P.forEach((p, c) => { const twins = P.map((q, k) => (q.key === p.key ? k : -1)).filter((k) => k >= 0); if (twins.length > 1) { const keep = twins.find((k) => P[k].revised) ?? twins[twins.length - 1]; if (c !== keep) use[c] = false; } });
      if (ver === "v2" && use.some((u) => !u)) reasons.push("Duplicated period: kept the revised column.");
      P.forEach((p, c) => { if (!use[c]) return; read.push(...p.months); S.rows.forEach((row) => { const cat = catOf[row.name], v = num(row.cells[c]) * unit / p.months.length; p.months.forEach((mk) => { monthly[cat] = monthly[cat] || {}; monthly[cat][mk] = (monthly[cat][mk] || 0) + v; }); }); });
    });
    const distinct = [...new Set(read)].sort(), win = monthsFrom(+distinct[0].slice(0, 4), +distinct[0].slice(5) - 1, 12);
    const missing = win.filter((k) => !distinct.includes(k));
    if (ver === "v2" && missing.length) reasons.push(`Missing ${missing.map(label).join(", ")}.`);
    if (ver === "v2" && !anyUnit && allCells[Math.floor(allCells.length / 2)] < 10000) reasons.push("No unit stated and the figures look like thousands.");
    const tot = (c) => Object.values(monthly[c] || {}).reduce((s, v) => s + v, 0);
    const rev = tot("REV"), cos = tot("COS"), opex = tot("OPEX");
    const half = (h) => { const ks = win.slice(6 * h, 6 * h + 6).filter((k) => distinct.includes(k)); return ks.length ? ks.reduce((s, k) => s + ((monthly.REV || {})[k] || 0), 0) / ks.length : NaN; };
    const ok = rev > 0;
    return { catOf, months: read.slice().sort(), revenue: rev, gm: ok ? (rev - cos) / rev : NaN, ebitda: ok ? (rev - cos - opex) / rev : NaN, trend: ok ? half(1) / half(0) - 1 : NaN,
      refer: mode === "gold" ? !!F.refer : ver === "v2" && reasons.some((x) => /Missing|No unit/.test(x)), reasons: mode === "gold" ? (F.refer ? [F.refer] : []) : reasons };
  }
  // Placeholder band: a made-up rule only to show when an extraction error changes a downstream score. Not a credit rule.
  const band = (o) => { const p = (o.gm >= 0.25) + (o.ebitda >= 0.08) + (o.trend >= -0.1) + (new Set(o.months).size === 12 && o.months.length === 12); return isNaN(o.gm) ? "C" : p === 4 ? "A" : p >= 2 ? "B" : "C"; };
  const RATIOS = [
    { k: "revenue", label: "Revenue", ok: (g, x) => Math.abs(x - g) <= 0.01 * Math.abs(g), f: (v) => (isNaN(v) ? "n/a" : "KES " + (v / 1e6).toFixed(2) + "M") },
    { k: "gm", label: "Gross margin", ok: (g, x) => Math.abs(x - g) <= 0.005, f: (v) => (isNaN(v) ? "n/a" : (100 * v).toFixed(1) + "%") },
    { k: "ebitda", label: "EBITDA margin", ok: (g, x) => Math.abs(x - g) <= 0.005, f: (v) => (isNaN(v) ? "n/a" : (100 * v).toFixed(1) + "%") },
    { k: "trend", label: "H2 vs H1 revenue", ok: (g, x) => Math.abs(x - g) <= 0.01, f: (v) => (isNaN(v) ? "n/a" : (v >= 0 ? "+" : "") + (100 * v).toFixed(1) + "%") },
  ];
  const GOLD = Object.fromEntries(FILES.map((F) => [F.id, run(F, "gold")]));
  function scoreFile(F, o) {
    const g = GOLD[F.id];
    const lines = F.lines.filter(([n, gold]) => o.catOf[n] === gold).length;
    const periods = JSON.stringify(o.months) === JSON.stringify(g.months);
    const ratios = RATIOS.map((R) => !isNaN(o[R.k]) && R.ok(g[R.k], o[R.k]));
    return { lines, nLines: F.lines.length, periods, ratios, nRatios: ratios.filter(Boolean).length, refer: o.refer, needRefer: g.refer, bandFlip: band(o) !== band(g), band: band(o), goldBand: band(g) };
  }
  function scoreVersion(ver) {
    const per = FILES.map((F) => ({ F, o: run(F, ver), s: null })); per.forEach((p) => (p.s = scoreFile(p.F, p.o)));
    const T = { lines: 0, nLines: 0, periods: 0, ratios: 0, nRatios: 0, caught: 0, need: 0, extra: 0, flips: 0, byTrap: {} };
    per.forEach(({ F, s }) => {
      T.lines += s.lines; T.nLines += s.nLines; T.periods += s.periods ? 1 : 0; T.ratios += s.nRatios; T.nRatios += s.ratios.length;
      if (s.needRefer) { T.need++; if (s.refer) T.caught++; } else if (s.refer) T.extra++;
      if (s.bandFlip) T.flips++;
      const right = s.lines === s.nLines && s.periods && s.nRatios === s.ratios.length && s.refer === s.needRefer;
      for (const t of F.traps) { T.byTrap[t] = T.byTrap[t] || { n: 0, ok: 0 }; T.byTrap[t].n++; if (right) T.byTrap[t].ok++; }
      T.right = (T.right || 0) + (right ? 1 : 0);
    });
    return { per, T };
  }
  const API = { FILES, GOLD, run, scoreFile, scoreVersion, band, RATIOS, VERSIONS, MAPPERS };

  // ---------- Page ----------
  function mount() {
    const $ = (id) => document.getElementById(id);
    if (!$("flt-tabs")) return;
    let cur = "v2", fileId = "F10"; const overrides = {};
    $("flt-file").innerHTML = FILES.map((F) => `<option value="${F.id}">${F.id} · ${esc(F.biz)} (${esc(F.traps.join(", "))})</option>`).join("");
    $("flt-file").value = fileId;
    $("flt-file").onchange = () => { fileId = $("flt-file").value; detail(); };
    const pill = (ok, y, n) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? y : n}</span>`;
    function render() {
      $("flt-tabs").innerHTML = VERSIONS.map((V) => `<button class="${cur === V.id ? "on" : ""}" data-v="${V.id}">${V.name}</button>`).join("");
      $("flt-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; render(); }));
      $("flt-note").textContent = VERSIONS.find((V) => V.id === cur).note;
      const { per, T } = scoreVersion(cur), other = scoreVersion(cur === "v1" ? "v2" : "v1").T;
      const card = (lab, val, sub, bad) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:${bad ? "var(--bad)" : "inherit"}">${val}</div><div class="note">${sub}</div></div>`;
      $("flt-sum").innerHTML = `<div class="grid3">${card("Line mapping", `${T.lines}/${T.nLines}`, `lines mapped to the right standard P&L line (other version: ${other.lines}/${other.nLines})`)}${card("Ratio accuracy", `${T.ratios}/${T.nRatios}`, `revenue, gross margin, EBITDA margin and H2 vs H1 trend within tolerance (other version: ${other.ratios}/${other.nRatios})`)}${card("Credit officer referrals", `${T.caught}/${T.need}`, `files that needed a person caught · ${T.extra} sent without need · period coverage right in ${T.periods}/10 files`, T.caught < T.need)}</div>
        <div class="note" style="margin-top:8px">${T.right}/10 files fully right. The placeholder A/B/C band (a made-up rule, not a credit rule) comes out different from the hand-labelled file in <b>${T.flips}</b> of 10 files.</div>`;
      $("flt-files").innerHTML = `<table><tr><th>File</th><th>Lines</th><th>Periods</th>${RATIOS.map((R) => `<th>${R.label}</th>`).join("")}<th>Credit officer</th><th>Band</th></tr>${per.map(({ F, o, s }) => {
        const g = GOLD[F.id];
        return `<tr data-f="${F.id}" style="cursor:pointer${F.id === fileId ? ";background:var(--accent-soft)" : ""}"><td><b>${F.id}</b> ${esc(F.biz)}<div class="note small">${esc(F.traps.join(" · "))}</div></td><td class="mono" style="${s.lines < s.nLines ? "color:var(--bad)" : ""}">${s.lines}/${s.nLines}</td><td>${pill(s.periods, "right", o.months.length + " read")}</td>${RATIOS.map((R, i) => `<td class="mono small" style="background:${s.ratios[i] ? "var(--good-soft)" : "var(--bad-soft)"}">${R.f(o[R.k])}${s.ratios[i] ? "" : `<div class="note">want ${R.f(g[R.k])}</div>`}</td>`).join("")}<td>${s.needRefer ? (s.refer ? '<span class="pill good">referred</span>' : '<span class="pill bad">missed</span>') : s.refer ? '<span class="pill warn">not needed</span>' : '<span class="note">no</span>'}</td><td class="mono">${s.band}${s.bandFlip ? ` <span class="pill bad">want ${s.goldBand}</span>` : ""}</td></tr>`;
      }).join("")}</table>`;
      $("flt-files").querySelectorAll("tr[data-f]").forEach((tr) => (tr.onclick = () => { fileId = tr.dataset.f; $("flt-file").value = fileId; render(); }));
      const A = scoreVersion("v1").T, B = scoreVersion("v2").T;
      $("flt-traps").innerHTML = `<table><tr><th>Trap</th><th>Files</th><th>v1 fully right</th><th>v2 fully right</th></tr>${Object.keys(A.byTrap).map((t) => `<tr><td>${esc(t)}</td><td class="mono">${A.byTrap[t].n}</td>${[A, B].map((X) => `<td class="mono" style="background:${X.byTrap[t].ok === X.byTrap[t].n ? "var(--good-soft)" : "var(--bad-soft)"}">${X.byTrap[t].ok}/${X.byTrap[t].n}</td>`).join("")}</tr>`).join("")}</table>`;
      detail();
    }
    function detail() {
      const F = FILES.find((x) => x.id === fileId), o = run(F, cur), ov = overrides[F.id] || {}, mine = run(F, cur, Object.fromEntries(F.lines.map(([n], li) => [li, ov[li] || o.catOf[n]]))), g = GOLD[F.id];
      const sheets = F.sheets.map((S) => `<div class="label" style="margin-top:8px">Sheet “${esc(S.name)}”${S.note ? " · " + esc(S.note) : " · no unit stated"}</div><div class="tablewrap"><table class="flt-sheet"><tr><th></th>${S.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr>${S.rows.map((r) => `<tr><td>${esc(r.name)}</td>${r.cells.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div>`).join("");
      const opts = (sel) => Object.entries(CATS).map(([k, v]) => `<option value="${k}"${k === sel ? " selected" : ""}>${esc(v)}</option>`).join("");
      const map = `<table><tr><th>Line in the file</th><th>Hand label</th><th>${esc(VERSIONS.find((V) => V.id === cur).name)}</th><th>Your correction</th></tr>${F.lines.map(([n, gold], li) => `<tr><td>${esc(n)}</td><td class="small">${esc(CATS[gold])}</td><td class="small" style="background:${o.catOf[n] === gold ? "var(--good-soft)" : "var(--bad-soft)"}">${esc(CATS[o.catOf[n]])}</td><td><select data-li="${li}" style="padding:4px 6px;font-size:13px">${opts(ov[li] || o.catOf[n])}</select></td></tr>`).join("")}</table>`;
      const pl = `<table><tr><th></th><th>Hand-labelled</th><th>This version</th><th>With your corrections</th></tr>${RATIOS.map((R, i) => `<tr><td>${R.label}</td>${[g, o, mine].map((x, j) => `<td class="mono" style="${j && !(R.ok(g[R.k], x[R.k]) && !isNaN(x[R.k])) ? "background:var(--bad-soft)" : ""}">${R.f(x[R.k])}</td>`).join("")}</tr>`).join("")}<tr><td>Months read</td>${[g, o, mine].map((x) => `<td class="mono">${x.months.length}</td>`).join("")}</tr><tr><td>Credit officer</td>${[g, o, mine].map((x) => `<td class="small">${x.refer ? "refer" : "no"}</td>`).join("")}</tr><tr><td>Placeholder band</td>${[g, o, mine].map((x) => `<td class="mono">${band(x)}</td>`).join("")}</tr></table>`;
      $("flt-detail").innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><div><b>${esc(F.biz)}</b> <span class="note">· ${esc(F.sector)} · invented business</span></div><div>${F.traps.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div></div>${F.why ? `<div class="note small" style="margin-top:6px">Why this file is here: ${esc(F.why)}</div>` : ""}${o.reasons.length ? `<div class="small" style="margin-top:6px"><b>${esc(VERSIONS.find((V) => V.id === cur).name)} notes:</b> ${esc(o.reasons.join(" "))}</div>` : ""}${sheets}
        <div class="grid2" style="margin-top:12px"><div><div class="label">Line mapping (correct any line)</div><div class="tablewrap">${map}</div><button class="btn small ghost" id="flt-reset" style="margin-top:8px">Undo my corrections</button></div><div><div class="label">Standard P&L ratios</div><div class="tablewrap">${pl}</div></div></div></div>`;
      $("flt-detail").querySelectorAll("select[data-li]").forEach((s) => (s.onchange = () => { overrides[F.id] = overrides[F.id] || {}; overrides[F.id][+s.dataset.li] = s.value; detail(); }));
      const rs = $("flt-reset"); if (rs) rs.onclick = () => { delete overrides[F.id]; detail(); };
    }
    render();
  }
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("DOMContentLoaded", mount);
  void API;
})();
