/* Reserve and supply reconciliation test set (demo). Two weeks of synthetic bank statements from three invented
   banks in three layouts, plus a synthetic on-chain mint and burn history. Problems are planted on purpose and every
   day carries a hand label (matched, timing gap, real gap). Each attestation version is a set of reconciliation
   rules run on the raw statement text; the scorer counts the days it got right and the real gaps it raised.
   Banks, clients, wallets, signatures and amounts are invented. Rules marked as placeholders are simplified.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- calendar: Mon 2 Nov to Sun 15 Nov 2026 (synthetic period) ----
  const N = 14, T0 = Date.UTC(2026, 10, 2), DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dt = (d) => new Date(T0 + d * 864e5);
  const iso = (d) => dt(d).toISOString().slice(0, 10);
  const nice = (d) => `${DN[dt(d).getUTCDay()]} ${dt(d).getUTCDate()} ${MN[dt(d).getUTCMonth()]}`;
  const wk = (d) => { const w = dt(d).getUTCDay(); return w > 0 && w < 6; };
  const bd = (a, b) => { let n = 0; for (let x = a + 1; x <= b; x++) if (wk(x)) n++; return n; }; // business days after a, up to b
  const idxOf = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - T0) / 864e5);
  const chf = (c) => { const s = (Math.abs(c) / 100).toFixed(2).split("."); return (c < 0 ? "-" : "") + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + s[1]; };
  const swiss = (c) => { const s = (Math.abs(c) / 100).toFixed(2).split("."); return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, "'") + "." + s[1]; };
  const cents = (s) => Math.round(parseFloat(String(s).replace(/['\s,+]/g, "")) * 100) || 0;

  // ---- invented banks and opening position (all amounts in cents) ----
  const BANKS = [
    { id: "OST", name: "Ostralp Bank", layout: "CSV, ISO dates, one signed amount column", open: 240000000 },
    { id: "KAN", name: "Kantelberg Privatbank", layout: "semicolon file, dd.mm.yyyy dates, separate debit and credit columns; a new export format from Wed 11 Nov", open: 135000000 },
    { id: "VEL", name: "Vellmora Bank", layout: "key=value lines with a currency field: a CHF reserve account and a EUR sub-account", open: 60000000 },
  ];
  const OPEN_SUPPLY = 435000000, NEW_LAYOUT = 9;
  const CLIENTS = ["KX-9021", "KX-9034", "KX-9047", "KX-9058", "KX-9063", "KX-9071", "KX-9088", "KX-9095"];
  const wallet = (c) => `9simW${c.slice(3)}xx`;

  const LINES = [], CHAIN = [];
  let refN = 90100, sigN = 0;
  const newRef = (p) => `${p}-${refN++}`;
  const L = (bank, booked, value, amt, ref, text, ccy = "CHF", dup = false) => LINES.push({ bank, booked, value, amt, ref, text, ccy, dup });
  const C = (day, kind, amt, memo, client) => CHAIN.push({ day, kind, amt, memo, client, wallet: wallet(client), sig: `9simSig${String(++sigN).padStart(3, "0")}` });
  const dep = (bank, day, amt, client, credit = day, value = credit, ccy = "CHF") => { const k = newRef("DEP"); C(day, "mint", amt, k, client); L(bank, credit, value, amt, k, `Incoming transfer ${client}`, ccy); return k; };
  const red = (bank, day, amt, client, payout = day) => { const k = newRef("RED"); C(day, "burn", amt, k, client); L(bank, payout, payout, -amt, k, `Redemption payout ${client}`); return k; };

  // Routine weekday flows: deposit then same-day mint, burn then same-day payout.
  (function routine() {
    const r = rng(20261102);
    for (let d = 0; d < N; d++) {
      if (!wk(d)) continue;
      const nd = 1 + Math.floor(r() * 3), nr = Math.floor(r() * 3);
      for (let i = 0; i < nd; i++) dep(BANKS[Math.floor(r() * 3)].id, d, (100 + Math.floor(r() * 4900)) * 5000, CLIENTS[Math.floor(r() * 8)]);
      for (let i = 0; i < nr; i++) red(BANKS[Math.floor(r() * 3)].id, d, (40 + Math.floor(r() * 1960)) * 5000, CLIENTS[Math.floor(r() * 8)]);
    }
  })();
  // Planted problems.
  const P = {};
  P.late = dep("OST", 1, 30000000, "KX-9034", 2);                                     // mint Tue, credit lands Wed
  P.dupMint = dep("KAN", 2, 7500000, "KX-9058"); C(2, "mint", 7500000, P.dupMint, "KX-9058"); C(3, "burn", 7500000, "REV-" + P.dupMint, "KX-9058");
  P.unburned = red("VEL", 4, 12000000, "KX-9071", 3);                                  // paid Thu, burned Fri
  P.weekend = dep("OST", 4, 50000000, "KX-9021", 4, 7);                                // booked Fri, value date Mon
  P.eur = dep("VEL", 7, 6000000, "KX-9088", 7, 7, "EUR");                              // credit landed in the EUR sub-account
  C(8, "burn", 6000000, "REV-" + P.eur, "KX-9088"); L("VEL", 8, 8, -6000000, P.eur, "Return to sender KX-9088", "EUR");
  P.fee = "FEE-61109"; L("OST", 9, 9, -184000, P.fee, "Account maintenance fee");      // the small real shortfall
  P.late2 = dep("KAN", 9, 25000000, "KX-9047", 10);                                    // mint Wed, credit Thu (new layout)
  L("OST", 11, 11, 184000, "TOP-61113", "Transfer from operating account");          // shortfall topped up Fri
  P.dupLine = dep("OST", 11, 4325000, "KX-9063"); { const l = LINES[LINES.length - 1]; L(l.bank, l.booked, l.value, l.amt, l.ref, l.text, "CHF", true); }
  P.satBurn = red("OST", 12, 9000000, "KX-9095", 14);                                  // burned Sat, paid out Mon 16 Nov

  // Hand labels, written per day from what was planted.
  const M = "matched", T = "timing gap", R = "real gap";
  const GOLD = [
    [M, "Routine flows only; every credit and payout has its mint or burn the same day."],
    [T, `Mint for ${P.late} signed on-chain before the Ostralp credit, which lands Wed.`],
    [R, `${P.dupMint} was minted twice for one credit: supply exceeds the reserve.`],
    [T, `The extra mint is burned (reversal), but redemption ${P.unburned} was paid out of Vellmora today and is only burned Fri.`],
    [T, `${P.unburned} is burned. ${P.weekend} is booked at Ostralp Fri with value date Mon; its mint went out Fri.`],
    [T, `Weekend: ${P.weekend} still waits for its Monday value date.`],
    [T, `Weekend: ${P.weekend} still waits for its Monday value date.`],
    [R, `${P.weekend} reaches its value date. ${P.eur} landed in Vellmora's EUR sub-account but CHF-S was minted for it: a EUR credit does not back CHF tokens (placeholder rule).`],
    [M, `The tokens for ${P.eur} are burned and the EUR is returned.`],
    [R, `Ostralp debits a CHF 1,840.00 fee (${P.fee}) from the reserve account. Hidden behind it: ${P.late2} minted before its credit (timing), and Kantelberg switches to a new export layout (no real effect).`],
    [R, `${P.late2} credit lands; the CHF 1,840.00 fee is still unreplaced.`],
    [M, `The fee is topped up from the operating account. Ostralp's export repeats the ${P.dupLine} line once (a duplicate, not money).`],
    [T, `${P.satBurn} burned on Saturday; Ostralp pays it out Monday.`],
    [T, `${P.satBurn} still waits for Monday's payout.`],
  ];

  // ---- render statements in each bank's own layout (only days with a statement) ----
  const dmy = (d) => { const x = dt(d); return `${String(x.getUTCDate()).padStart(2, "0")}.${String(x.getUTCMonth() + 1).padStart(2, "0")}.${x.getUTCFullYear()}`; };
  const ymd = (d) => iso(d).replace(/-/g, "");
  function statement(bank, d) {
    const ls = LINES.filter((l) => l.bank === bank && l.booked === d);
    if (!wk(d)) return "";
    if (bank === "OST") return ["booking_date,value_date,reference,description,amount_chf"].concat(ls.map((l) => `${iso(l.booked)},${iso(l.value)},${l.ref},${l.text},${(l.amt / 100).toFixed(2)}`)).join("\n");
    if (bank === "KAN") {
      if (d < NEW_LAYOUT) return ["Date;Value;Ref;Details;Debit;Credit"].concat(ls.map((l) => `${dmy(l.booked)};${dmy(l.value)};${l.ref};${l.text};${l.amt < 0 ? swiss(-l.amt) : ""};${l.amt > 0 ? swiss(l.amt) : ""}`)).join("\n");
      return ["# Kantelberg statement export, format 2", "Value date;Booking date;Ref;Details;Credit;Debit"].concat(ls.map((l) => `${dmy(l.value)};${dmy(l.booked)};${l.ref};${l.text};${l.amt > 0 ? swiss(l.amt) : ""};${l.amt < 0 ? swiss(-l.amt) : ""}`)).join("\n");
    }
    return ls.length ? ls.map((l) => `acct=VEL-${l.ccy}-9001 | ccy=${l.ccy} | booked=${ymd(l.booked)} | value=${ymd(l.value)} | amt=${l.amt > 0 ? "+" : "-"}${(Math.abs(l.amt) / 100).toFixed(2)} | ref=${l.ref} | text=${l.text}`).join("\n") : "# no movements";
  }
  const STMT = Array.from({ length: N }, (_, d) => Object.fromEntries(BANKS.map((b) => [b.id, statement(b.id, d)])));

  // ---- parsers: these read the text above, the way an attestation job would ----
  const fromDmy = (s) => { const [d, m, y] = s.split("."); return idxOf(+y, +m, +d); };
  const fromIso = (s) => { const [y, m, d] = s.split("-"); return idxOf(+y, +m, +d); };
  const fromYmd = (s) => idxOf(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8));
  function parse(bank, text, byHeader) {
    const rows = text.split("\n").filter((x) => x.trim() && !x.startsWith("#"));
    if (bank === "OST") return rows.slice(1).map((x) => { const c = x.split(","); return { bank, booked: fromIso(c[0]), value: fromIso(c[1]), ref: c[2], text: c[3], amt: cents(c[4]), ccy: "CHF" }; });
    if (bank === "KAN") {
      const h = rows[0].split(";").map((x) => x.trim().toLowerCase());
      const col = byHeader ? { b: h.findIndex((x) => x === "date" || x === "booking date"), v: h.findIndex((x) => x.startsWith("value")), r: h.indexOf("ref"), t: h.indexOf("details"), dr: h.indexOf("debit"), cr: h.indexOf("credit") }
        : { b: 0, v: 1, r: 2, t: 3, dr: 4, cr: 5 };                                   // fixed positions from the old layout
      return rows.slice(1).map((x) => { const c = x.split(";"); return { bank, booked: fromDmy(c[col.b]), value: fromDmy(c[col.v]), ref: c[col.r], text: c[col.t], amt: cents(c[col.cr]) - cents(c[col.dr]), ccy: "CHF" }; });
    }
    return rows.map((x) => { const kv = Object.fromEntries(x.split(" | ").map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)])); return { bank, booked: fromYmd(kv.booked), value: fromYmd(kv.value), ref: kv.ref, text: kv.text, amt: cents(kv.amt), ccy: kv.ccy }; });
  }

  // ---- one attestation version = one set of rules ----
  const RULES = [
    ["value", "Count reserve funds from their value date, not their booking date (placeholder rule)"],
    ["dedupe", "Drop repeated bank lines (same bank, reference and amount)"],
    ["ccyOnly", "Count only CHF lines toward the reserve (placeholder rule)"],
    ["header", "Read statement columns by header name, not by position"],
    ["match", "Explain differences with open references (deposit, redemption) still in flight"],
    ["strict", "An open reference with both sides present but unequal, or a credit in another currency, is a real gap"],
  ];
  const VERSIONS = {
    "Attestation v1": { value: false, dedupe: false, ccyOnly: false, header: false, match: false, strict: false, maxAge: 2, tol: 0 },
    "Attestation v2": { value: true, dedupe: true, ccyOnly: true, header: false, match: true, strict: false, maxAge: 2, tol: 0 },
    "Attestation v3": { value: true, dedupe: true, ccyOnly: true, header: true, match: true, strict: true, maxAge: 2, tol: 2500 },
  };
  const baseRef = (m) => m.replace(/^REV-/, "");
  function run(cfg) {
    const parsed = STMT.map((s) => BANKS.flatMap((b) => (s[b.id] ? parse(b.id, s[b.id], cfg.header) : [])));
    const out = [];
    for (let d = 0; d < N; d++) {
      let known = parsed.slice(0, d + 1).flat();
      if (cfg.dedupe) { const seen = new Set(); known = known.filter((l) => { const k = l.bank + "|" + l.ref + "|" + l.amt; if (seen.has(k)) return false; seen.add(k); return true; }); }
      const inCcy = known.filter((l) => !cfg.ccyOnly || l.ccy === "CHF");
      const counted = inCcy.filter((l) => (cfg.value ? l.value : l.booked) <= d);
      const reserve = BANKS.reduce((s, b) => s + b.open, 0) + counted.reduce((s, l) => s + l.amt, 0);
      const ev = CHAIN.filter((e) => e.day <= d);
      const supply = OPEN_SUPPLY + ev.reduce((s, e) => s + (e.kind === "mint" ? e.amt : -e.amt), 0);
      const diff = reserve - supply, items = [];
      let explained = 0;
      if (cfg.match) {
        const keys = new Set(counted.concat(known).map((l) => l.ref).concat(ev.map((e) => baseRef(e.memo))).filter((k) => /^(DEP|RED)-/.test(k)));
        for (const k of keys) {
          const bl = counted.filter((l) => l.ref === k), el = ev.filter((e) => baseRef(e.memo) === k);
          const gap = bl.reduce((s, l) => s + l.amt, 0) - el.reduce((s, e) => s + (e.kind === "mint" ? e.amt : -e.amt), 0);
          if (gap === 0) continue;
          const first = Math.min(...known.filter((l) => l.ref === k).map((l) => l.booked).concat(el.map((e) => e.day)));
          const age = bd(first, d), pend = inCcy.filter((l) => l.ref === k && !counted.includes(l)), foreign = known.some((l) => l.ref === k && l.ccy !== "CHF");
          let ok, why;
          if (!bl.length || !el.length) {
            if (cfg.strict && cfg.ccyOnly && foreign) { ok = false; why = "the only bank credit is in a non-CHF account"; }
            else { ok = age <= cfg.maxAge; why = !bl.length ? (pend.length ? `booked, value date ${nice(pend[0].value)}` : "no bank line yet") : "no on-chain mint or burn yet"; if (!ok) why += `, open ${age} business days`; }
          } else if (cfg.strict) { ok = false; why = "bank and chain amounts differ"; }
          else { ok = age <= cfg.maxAge; why = "bank and chain amounts differ, treated as in flight"; }
          items.push({ ref: k, gap, age, ok, why });
          if (ok) explained += gap;
        }
      }
      const residual = diff - explained, tolC = Math.round(cfg.tol * 100);
      const label = diff === 0 ? M : Math.abs(residual) <= tolC ? (Math.abs(diff) <= tolC ? M : T) : R;
      const other = counted.filter((l) => l.booked === d && !/^(DEP|RED)-/.test(l.ref));
      out.push({ d, reserve, supply, diff, explained, residual, label, items, other });
    }
    return out;
  }
  function score(labels) {
    const res = { correct: 0, raised: [], hit: [], falseAlarm: [], missed: [] };
    GOLD.forEach(([g], d) => { const l = labels[d]; if (l === g) res.correct++; if (l === R) { res.raised.push(d); (g === R ? res.hit : res.falseAlarm).push(d); } else if (g === R) res.missed.push(d); });
    return res;
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const COL = { [M]: "#1f7a4d", [T]: "#c98a00", [R]: "#b3261e" };
  const PILL = { [M]: "good", [T]: "warn", [R]: "bad" };
  const pill = (l) => `<span class="pill ${PILL[l] || "info"}">${esc(l || "none")}</span>`;
  let tab = "Attestation v1", custom = { ...VERSIONS["Attestation v3"] }, day = 9, rows = [];
  const cfgNow = () => (tab === "Your rules" ? custom : VERSIONS[tab]);
  function rulesCard() {
    const c = cfgNow(), dis = tab === "Your rules" ? "" : " disabled";
    $("sfr-rules").innerHTML = `<div class="label">Rules in ${esc(tab)}${tab === "Your rules" ? " (edit them)" : ""}</div>`
      + RULES.map(([k, t]) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-k="${k}"${c[k] ? " checked" : ""}${dis}> ${esc(t)}</label>`).join("")
      + `<div class="row small" style="margin-top:6px"><label>Open references count as timing for up to <input type="number" min="0" max="10" step="1" data-k="maxAge" value="${c.maxAge}" style="width:70px"${dis}> business days (placeholder)</label>`
      + `<label>Ignore unexplained differences up to CHF <input type="number" min="0" step="100" data-k="tol" value="${c.tol}" style="width:100px"${dis}></label></div>`;
    $("sfr-rules").querySelectorAll("input").forEach((el) => (el.oninput = () => { const k = el.dataset.k; custom[k] = el.type === "checkbox" ? el.checked : Math.max(0, +el.value || 0); draw(); }));
  }
  function chart(labels, data) {
    const W = 900, H = 230, x0 = 70, cw = (W - x0 - 10) / N, mid = 160, sl = (v) => Math.sign(v) * Math.log10(1 + Math.abs(v) / 100);
    const maxL = Math.max(6, ...data.map((r) => Math.abs(sl(r.diff)))), k = 66 / maxL;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Hand label, version label and reserve minus supply per day" style="background:#fff;border:1px solid var(--line);border-radius:12px">`;
    s += `<text x="8" y="26" font-size="11" fill="#5d6170">hand label</text><text x="8" y="52" font-size="11" fill="#5d6170">version</text><text x="8" y="${mid + 4}" font-size="11" fill="#5d6170">reserve</text><text x="8" y="${mid + 17}" font-size="11" fill="#5d6170">− supply</text>`;
    s += `<line x1="${x0}" x2="${W - 10}" y1="${mid}" y2="${mid}" stroke="#ccc"/>`;
    data.forEach((r, d) => {
      const x = x0 + d * cw, g = GOLD[d][0], h = sl(r.diff) * k;
      s += `<rect x="${x + 2}" y="14" width="${cw - 4}" height="18" rx="4" fill="${COL[g]}"><title>${nice(d)}: ${g}</title></rect>`;
      s += `<rect x="${x + 2}" y="40" width="${cw - 4}" height="18" rx="4" fill="${COL[labels[d]] || "#999"}" opacity="${labels[d] === g ? 1 : 0.95}" stroke="${labels[d] === g ? "none" : "#17181c"}" stroke-width="2"><title>${nice(d)}: version says ${labels[d]}</title></rect>`;
      if (labels[d] !== g) s += `<text x="${x + cw / 2}" y="54" font-size="12" text-anchor="middle" fill="#fff" font-weight="700">✗</text>`;
      if (r.diff) s += `<rect x="${x + cw * 0.25}" y="${h > 0 ? mid - h : mid}" width="${cw * 0.5}" height="${Math.max(1, Math.abs(h))}" fill="${r.diff > 0 ? "#2f5bea" : "#b3261e"}" opacity=".75"><title>${nice(d)}: reserve − supply CHF ${chf(r.diff)}</title></rect>`;
      s += `<text x="${x + cw / 2}" y="${H - 6}" font-size="10.5" text-anchor="middle" fill="${wk(d) ? "#17181c" : "#8a5a00"}">${nice(d).slice(0, 6)}</text>`;
    });
    return s + `</svg><div class="note small">Bars: reserve minus supply as this version computes it, log scale (blue above the line = more reserve than supply, red below = less). A dark outline and ✗ mark a day the version labels differently from the hand label.</div>`;
  }
  function stats(sc) {
    const list = (a) => a.map((d) => nice(d)).join(", ") || "none";
    return `<div class="card"><div class="label">Days labelled correctly</div><div class="stat">${sc.correct}<small> / ${N}</small></div></div>
      <div class="card"><div class="label">Real gaps raised for review</div><div class="stat">${sc.hit.length}<small> / ${GOLD.filter((g) => g[0] === R).length}</small></div><div class="small note">Missed: ${list(sc.missed)}</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${sc.falseAlarm.length}<small> days</small></div><div class="small note">${list(sc.falseAlarm)}</div></div>`;
  }
  function detail() {
    const r = rows[day], g = GOLD[day];
    const ev = CHAIN.filter((e) => e.day === day);
    $("sfr-day").innerHTML = `<div class="row" style="justify-content:space-between"><h3>${nice(day)} ${iso(day).slice(0, 4)}</h3><div>hand label ${pill(g[0])} · ${esc(tab)} says ${pill(r.label)}</div></div>
      <p class="small">${esc(g[1])}</p>
      <div class="small">Reserve counted CHF ${chf(r.reserve)} · supply CHF-S ${chf(r.supply)} · difference ${chf(r.diff)} · explained by open references ${chf(r.explained)} · unexplained ${chf(r.residual)}</div>
      ${r.items.length ? `<div class="tablewrap" style="margin:8px 0"><table><tr><th>Open reference</th><th>Reserve − supply</th><th>Age (business days)</th><th>Treated as</th></tr>${r.items.map((i) => `<tr><td class="mono">${esc(i.ref)}</td><td>${chf(i.gap)}</td><td>${i.age}</td><td>${i.ok ? '<span class="pill warn">timing</span>' : '<span class="pill bad">unexplained</span>'} <span class="small note">${esc(i.why)}</span></td></tr>`).join("")}</table></div>` : ""}
      ${r.other.length ? `<div class="small">Lines without a deposit or redemption reference today: ${r.other.map((l) => `<span class="mono">${esc(l.ref)}</span> ${esc(l.text)} (${chf(l.amt)})`).join("; ")}</div>` : ""}
      <div class="grid3" style="margin-top:10px">${BANKS.map((b) => `<div><div class="label">${esc(b.name)} (invented)</div><pre style="font-size:11px;white-space:pre;max-height:220px;margin:0">${esc(STMT[day][b.id] || "# no statement (weekend)")}</pre></div>`).join("")}</div>
      <div class="label" style="margin-top:10px">On-chain events (synthetic, not real Solana addresses)</div>
      ${ev.length ? `<div class="tablewrap"><table><tr><th>Signature</th><th>Type</th><th>Amount CHF-S</th><th>Memo</th><th>Client (KYC id)</th><th>Whitelisted wallet</th></tr>${ev.map((e) => `<tr><td class="mono small">${e.sig}</td><td>${e.kind}</td><td>${chf(e.amt)}</td><td class="mono small">${esc(e.memo)}</td><td class="mono small">${e.client}</td><td class="mono small">${e.wallet}</td></tr>`).join("")}</table></div>` : '<div class="small note">No mints or burns.</div>'}`;
  }
  function draw() {
    $("sfr-tabs").innerHTML = Object.keys(VERSIONS).concat(["Your rules"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("sfr-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.dataset.t; rulesCard(); draw(); }));
    rows = run(cfgNow());
    const labels = rows.map((r) => r.label);
    $("sfr-stats").innerHTML = stats(score(labels));
    $("sfr-chart").innerHTML = chart(labels, rows);
    $("sfr-table").innerHTML = `<tr><th>Day</th><th>Reserve (CHF)</th><th>Supply (CHF-S)</th><th>Difference</th><th>Unexplained</th><th>Version says</th><th>Hand label</th></tr>` + rows.map((r) =>
      `<tr data-d="${r.d}" style="cursor:pointer${r.d === day ? ";background:#e8eefe" : ""}"><td>${nice(r.d)}</td><td class="mono small">${chf(r.reserve)}</td><td class="mono small">${chf(r.supply)}</td><td class="mono small">${chf(r.diff)}</td><td class="mono small">${chf(r.residual)}</td><td>${pill(r.label)}${r.label === GOLD[r.d][0] ? "" : " ✗"}</td><td>${pill(GOLD[r.d][0])}</td></tr>`).join("");
    $("sfr-table").querySelectorAll("tr[data-d]").forEach((tr) => (tr.onclick = () => { day = +tr.dataset.d; draw(); }));
    detail();
  }
  function scoreOwn() {
    try {
      const obj = JSON.parse($("sfr-ta").value), labels = Array.from({ length: N }, (_, d) => String(obj[iso(d)] || "").toLowerCase().trim());
      const bad = labels.map((l, d) => (l && ![M, T, R].includes(l) ? iso(d) : null)).filter(Boolean);
      const sc = score(labels);
      $("sfr-own").innerHTML = `<div class="grid3" style="margin-top:10px">${stats(sc)}</div>${bad.length ? `<p class="err">Unknown label on ${bad.join(", ")}: use matched, timing gap or real gap.</p>` : ""}${labels.filter((l) => !l).length ? `<p class="small note">${labels.filter((l) => !l).length} day(s) had no label and count as wrong.</p>` : ""}`;
    } catch (e) { $("sfr-own").innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    rulesCard(); draw();
    $("sfr-ta").value = JSON.stringify(Object.fromEntries(run(VERSIONS["Attestation v2"]).map((r) => [iso(r.d), r.label])), null, 1);
    $("sfr-score").onclick = scoreOwn;
  });
})();
