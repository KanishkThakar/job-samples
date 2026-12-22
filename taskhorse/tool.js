/* Bid leveling checker (demo). Three invented subcontractor bids for one invented drywall and framing package,
   written as plain text quotes, with hard cases planted on purpose: a scope item one bid leaves out without saying so,
   an allowance hidden inside a lump sum line, gypsum board priced in square yards against a takeoff in square feet,
   an alternate priced separately, a bid without its insurance certificate, a qualification that shifts hoisting back
   to the GC, and a clean bid whose wording trips a naive keyword rule. The checker parses each quote line by line,
   levels it against a scope checklist, computes leveled totals and lists every follow-up with the bid line it came
   from. Follow-ups and leveled totals are marked by hand and each release is scored against them.
   All firms, projects, quantities and prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const r2 = (v) => Math.round(v * 100) / 100;
  const money = (v) => "$" + r2(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const num = (s) => parseFloat(String(s).replace(/,/g, ""));

  // Scope checklist for the invented package, with the GC takeoff and a GC plug used to level gaps.
  const SCOPE = [
    { key: "framing", name: "Metal stud framing", qty: 4200, unit: "LF", plug: 25900, re: /stud|framing/i },
    { key: "board", name: "5/8 in Type X gypsum board", qty: 18600, unit: "SF", plug: 30700, re: /gypsum board|type x|drywall board/i },
    { key: "finish", name: "Taping and Level 4 finish", qty: 18600, unit: "SF", plug: 22300, re: /finish|taping/i },
    { key: "insul", name: "Sound attenuation batts", qty: 6400, unit: "SF", plug: 9200, re: /batt|insulation|sound attenuation/i },
    { key: "ceil", name: "Gypsum soffits and ceilings", qty: 1200, unit: "SF", plug: 11400, re: /soffit|ceiling/i },
    { key: "fire", name: "Firestopping at rated walls", qty: 1, unit: "LS", plug: 6200, re: /firestop/i },
    { key: "clean", name: "Daily cleanup and debris removal", qty: 1, unit: "LS", plug: 4500, re: /clean/i },
    { key: "hoist", name: "Hoisting and material handling", qty: 1, unit: "LS", plug: 5800, re: /hoist/i }
  ];
  const CONVERT = { "SY>SF": 9, "SF>SY": 1 / 9, "LF>LF": 1, "SF>SF": 1 };
  const DOCS = [{ key: "bond", name: "bid bond", re: /bid bond/i }, { key: "coi", name: "certificate of insurance", re: /certificate of insurance|insurance certificate|\bCOI\b/i }];
  const PACKAGE = "Lindenfold Commons, Building C: drywall and framing package (invented). Bids due 19 Dec 2026.";

  const BIDS = [
    { id: "A", text: [
      "Bidder: Pellard Interiors",
      "Quote Q-90412, Lindenfold Commons Building C, drywall and framing",
      "Valid 30 days from 18 Dec 2026",
      "1 Metal stud framing | 4,200 LF @ 6.05 = 25,410",
      "2 5/8 Type X gypsum board, hang | 18,600 SF @ 1.62 = 30,132",
      "3 Tape and finish, Level 4 | 18,600 SF @ 1.18 = 21,948",
      "4 Soffits and ceilings, allowance | LS = 8,000",
      "5 Daily cleanup | LS = 3,900",
      "6 Hoisting and material handling | LS = 5,200",
      "Excludes: firestopping at rated walls",
      "Enclosed: bid bond; certificate of insurance"].join("\n") },
    { id: "B", text: [
      "Bidder: Marrowby Wall and Ceiling",
      "Proposal 9-2231 for Lindenfold Commons Building C",
      "Dated 19 Dec 2026",
      "1 Metal stud framing | 4,200 LF @ 6.40 = 26,880",
      "2 5/8 Type X gypsum board | 2,000 SY @ 15.30 = 30,600",
      "3 Taping and finishing, Level 4 | 18,600 SF @ 1.10 = 20,460",
      "4 Sound attenuation batts | 6,400 SF @ 1.35 = 8,640",
      "5 Gypsum soffits and ceilings | 1,200 SF @ 9.20 = 11,040",
      "6 Firestopping at rated walls | LS = 5,900",
      "7 Cleanup and debris removal | LS = 4,200",
      "Alternate 1: Level 5 finish at lobby walls | add 4,800",
      "Qualifications: hoisting and material handling by GC",
      "Enclosed: bid bond"].join("\n") },
    { id: "C", text: [
      "Bidder: Quillfen Partitions",
      "Bid for Lindenfold Commons Building C, drywall and framing",
      "Dated 19 Dec 2026",
      "1 Metal stud framing, 3-5/8 in studs | 4,200 LF @ 6.20 = 26,040",
      "2 5/8 Type X gypsum board | 18,600 SF @ 1.58 = 29,388",
      "3 Level 4 finish | 18,600 SF @ 1.15 = 21,390",
      "4 Sound attenuation batts | 6,400 SF @ 1.40 = 8,960",
      "5 Gypsum soffits and ceilings | 1,200 SF @ 9.50 = 11,400",
      "6 Firestopping at rated walls | LS = 6,100",
      "7 Daily cleanup and debris removal | LS = 4,300",
      "8 Hoisting and material handling, by our crew, not by GC | LS = 5,600",
      "Enclosed: bid bond; certificate of insurance"].join("\n") }
  ];

  // Hand-marked answers: follow-ups (bid, type, scope item or document, cited line; 0 = no line) and leveled totals.
  const GOLD = {
    A: { total: 113390, fu: [["missing", "insul", 0], ["excluded", "fire", 10], ["allowance", "ceil", 7]] },
    B: { total: 114540, fu: [["unit", "board", 5], ["alternate", "alt1", 11], ["shifted", "hoist", 12], ["document", "coi", 13]] },
    C: { total: 113178, fu: [] }
  };

  // Parser: one record per meaningful line, keeping its line number for citations.
  const PRICED = /^(?:\d+[.)]?\s+)?(.+?)\s*\|\s*([\d,]+(?:\.\d+)?)\s*(LF|SF|SY|EA)\s*@\s*\$?([\d,]+(?:\.\d+)?)\s*=\s*\$?([\d,]+(?:\.\d+)?)\s*$/i;
  const LUMP = /^(?:\d+[.)]?\s+)?(?:(allowance)\s*:\s*)?(.+?)\s*\|\s*LS\s*=\s*\$?([\d,]+(?:\.\d+)?)\s*$/i;
  const ALT = /^alternate\s*(\d*)\s*:\s*(.+?)\s*\|\s*(add|deduct)?\s*\$?([\d,]+(?:\.\d+)?)\s*$/i;
  function parseBid(text) {
    const out = { name: "(no value)", items: [], alts: [], excl: [], quals: [], encl: null, other: [] };
    String(text).split(/\r?\n/).forEach((raw, i) => {
      const t = raw.trim(), n = i + 1;
      let m;
      if (!t) return;
      if ((m = t.match(/^bidder\s*:\s*(.+)$/i))) out.name = m[1];
      else if ((m = t.match(ALT))) out.alts.push({ n, t, no: m[1] || String(out.alts.length + 1), desc: m[2], amt: num(m[4]) * (/deduct/i.test(m[3] || "") ? -1 : 1) });
      else if ((m = t.match(/^excludes?\s*:\s*(.+)$/i))) m[1].split(/;/).forEach((p) => out.excl.push({ n, t, part: p.trim() }));
      else if ((m = t.match(/^qualifications?\s*:\s*(.+)$/i))) m[1].split(/;/).forEach((p) => out.quals.push({ n, t, part: p.trim() }));
      else if ((m = t.match(/^enclosed\s*:\s*(.+)$/i))) out.encl = { n, t, part: m[1] };
      else if ((m = t.match(PRICED))) out.items.push({ n, t, desc: m[1], qty: num(m[2]), unit: m[3].toUpperCase(), rate: num(m[4]), ext: num(m[5]), labeledAllowance: false });
      else if ((m = t.match(LUMP))) out.items.push({ n, t, desc: m[2], qty: 1, unit: "LS", rate: num(m[3]), ext: num(m[3]), labeledAllowance: !!m[1] });
      else out.other.push({ n, t });
    });
    return out;
  }
  const matchScope = (s) => SCOPE.find((sc) => sc.re.test(s)) || null;
  const SHIFT = /\bby (?:the )?(?:GC|general contractor|others|owner)\b/i;

  const OPTIONS = {
    silent: [["checklist", "Check every scope item against the bid"], ["excl", "Only flag items the bid lists as excluded"]],
    allowance: [["detect", "Treat any line saying allowance as an allowance"], ["label", "Only lines that start with Allowance:"]],
    units: [["convert", "Convert units to the takeoff unit and level the shortfall"], ["ignore", "Take quantities as written"]],
    alternates: [["separate", "Keep alternates out of the base and confirm them"], ["add", "Add alternates into the base bid"]],
    quals: [["shift", "Read the Qualifications line for work shifted to the GC"], ["keyword", "Flag any line that mentions by GC"]],
    docs: [["both", "Require bid bond and certificate of insurance"], ["bond", "Require bid bond only"]]
  };
  const LABEL = { silent: "Scope gaps", allowance: "Allowances", units: "Units of measure", alternates: "Alternates", quals: "Qualifications", docs: "Bond and insurance" };
  const RELEASES = {
    "Release A": { silent: "excl", allowance: "label", units: "convert", alternates: "add", quals: "keyword", docs: "both" },
    "Release B": { silent: "checklist", allowance: "detect", units: "ignore", alternates: "separate", quals: "shift", docs: "bond" }
  };
  const custom = { silent: "checklist", allowance: "detect", units: "convert", alternates: "separate", quals: "shift", docs: "both" };

  // Level one bid: per scope item a leveled amount and a basis, plus follow-ups citing the line they came from.
  function level(bid, text, o) {
    const p = parseBid(text), rows = {}, fu = [], extra = [];
    const add = (type, item, n, line, ask) => fu.push({ bid: bid.id, type, item, n, line, ask });
    SCOPE.forEach((s) => (rows[s.key] = { s, amt: 0, basis: "none", lines: [] }));
    for (const it of p.items) {
      const s = matchScope(it.desc);
      if (!s) { extra.push(it); continue; }
      const r = rows[s.key];
      r.lines.push(it.n);
      const isAllow = it.labeledAllowance || (o.allowance === "detect" && /allowance/i.test(it.desc));
      if (isAllow) { r.amt += Math.max(it.ext, s.plug); r.basis = "allowance"; add("allowance", s.key, it.n, it.t, `Confirm the ${money(it.ext)} on ${s.name.toLowerCase()} is an allowance; leveled at the GC plug of ${money(Math.max(it.ext, s.plug))} until a firm price arrives.`); continue; }
      let amt = it.ext;
      if (it.unit !== s.unit && it.unit !== "LS" && s.unit !== "LS" && o.units === "convert") {
        const f = CONVERT[it.unit + ">" + s.unit];
        if (f) {
          const q = r2(it.qty * f), short = r2(s.qty - q), perUnit = it.rate / f;
          if (short > 0) amt += r2(short * perUnit);
          add("unit", s.key, it.n, it.t, `Priced in ${it.unit}: ${it.qty.toLocaleString("en-US")} ${it.unit} is ${q.toLocaleString("en-US")} ${s.unit} against a takeoff of ${s.qty.toLocaleString("en-US")} ${s.unit}. Confirm quantity and unit${short > 0 ? `; ${short.toLocaleString("en-US")} ${s.unit} short, leveled at their rate (+${money(short * perUnit)})` : ""}.`);
        } else add("unit", s.key, it.n, it.t, `Priced in ${it.unit}, takeoff is in ${s.unit}. Ask for a price in ${s.unit}.`);
      }
      if (o.quals === "keyword" && /by GC/i.test(it.t)) { r.amt += s.plug; r.basis = "shifted"; add("shifted", s.key, it.n, it.t, `Line mentions the GC; carrying the GC plug ${money(s.plug)} for ${s.name.toLowerCase()}.`); }
      r.amt += amt;
      if (r.basis === "none") r.basis = "included";
    }
    for (const e of p.excl) {
      const s = matchScope(e.part);
      if (!s || rows[s.key].basis !== "none") continue;
      rows[s.key].amt = s.plug; rows[s.key].basis = "excluded"; rows[s.key].lines.push(e.n);
      add("excluded", s.key, e.n, e.t, `Excludes ${s.name.toLowerCase()}. Ask for a price that includes it; leveled at the GC plug of ${money(s.plug)}.`);
    }
    for (const q of p.quals) {
      const s = matchScope(q.part), shifts = o.quals === "shift" ? SHIFT.test(q.part) && !/\bnot by\b/i.test(q.part) : /by GC/i.test(q.part);
      if (!s || !shifts || rows[s.key].basis !== "none") continue;
      rows[s.key].amt = s.plug; rows[s.key].basis = "shifted"; rows[s.key].lines.push(q.n);
      add("shifted", s.key, q.n, q.t, `Qualification shifts ${s.name.toLowerCase()} to the GC. Ask them to include it or carry the GC plug of ${money(s.plug)}.`);
    }
    if (o.silent === "checklist") for (const s of SCOPE) if (rows[s.key].basis === "none") {
      rows[s.key].amt = s.plug; rows[s.key].basis = "missing";
      add("missing", s.key, 0, "(no line mentions it)", `No line covers ${s.name.toLowerCase()} and nothing excludes it. Ask whether it is included; leveled at the GC plug of ${money(s.plug)}.`);
    }
    let altSum = 0;
    for (const a of p.alts) {
      if (o.alternates === "add") altSum += a.amt;
      else add("alternate", "alt" + a.no, a.n, a.t, `Alternate ${a.no} (${a.desc}, ${money(a.amt)}) kept out of the base. Confirm the base price does not depend on it.`);
    }
    for (const d of DOCS) {
      if (o.docs === "bond" && d.key !== "bond") continue;
      if (!p.encl || !d.re.test(p.encl.part)) add("document", d.key, p.encl ? p.encl.n : 0, p.encl ? p.encl.t : "(no Enclosed line)", `No ${d.name} with the bid. Ask for it before award.`);
    }
    const base = r2(p.items.reduce((s, it) => s + it.ext, 0));
    const leveled = r2(SCOPE.reduce((s, sc) => s + rows[sc.key].amt, 0) + extra.reduce((s, it) => s + it.ext, 0) + altSum);
    return { bid, p, rows, fu, extra, base, leveled, altSum };
  }

  // Score every bid's follow-ups and leveled total against the hand marks.
  function scoreAll(results, edited) {
    let found = 0, gold = 0, missed = [], falses = [], wrongLine = 0, totalsOk = 0, scored = 0;
    for (const r of results) {
      if (edited && edited[r.bid.id]) { r.verdicts = r.fu.map(() => "unscored"); r.missed = []; continue; }
      scored++;
      const g = GOLD[r.bid.id], used = new Set();
      gold += g.fu.length;
      r.verdicts = r.fu.map((f) => {
        const k = g.fu.findIndex((x, i) => !used.has(i) && x[0] === f.type && x[1] === f.item);
        if (k < 0) { falses.push(f); return "false"; }
        used.add(k); found++;
        if (g.fu[k][2] !== f.n) { wrongLine++; return "wrong line"; }
        return "match";
      });
      r.missed = g.fu.filter((x, i) => !used.has(i));
      missed = missed.concat(r.missed.map((x) => ({ bid: r.bid.id, type: x[0], item: x[1], n: x[2] })));
      r.totalOk = Math.abs(r.leveled - g.total) < 0.5;
      if (r.totalOk) totalsOk++;
    }
    return { found, gold, missed, falses, wrongLine, totalsOk, scored };
  }
  const runAll = (o, texts) => BIDS.map((b, i) => level(b, texts ? texts[i] : b.text, o));
  const API = { SCOPE, BIDS, GOLD, RELEASES, OPTIONS, custom, parseBid, level, scoreAll, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const itemName = (k) => { const s = SCOPE.find((x) => x.key === k); if (s) return s.name; const d = DOCS.find((x) => x.key === k); if (d) return d.name; return k.replace(/^alt/, "Alternate "); };
  let ver = "Release A", sel = 0;
  const texts = BIDS.map((b) => b.text), edited = {};
  function render() {
    const o = ver === "Custom" ? custom : RELEASES[ver];
    $("tkh-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("tkh-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(o, texts), S = scoreAll(R, edited);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("tkh-stats").innerHTML = st("Follow-ups found", S.found, S.found === S.gold ? "good" : "warn", "of " + S.gold + " hand-marked") + st("Missed follow-ups", S.missed.length, S.missed.length ? "bad" : "good", "the GC never asks") + st("False follow-ups", S.falses.length, S.falses.length ? "bad" : "good", "emails that should not go out") + st("Leveled totals right", S.totalsOk, S.totalsOk === S.scored ? "good" : "bad", "of " + S.scored + " bids");
    $("tkh-note").textContent = Object.keys(edited).length ? "Edited bids (" + Object.keys(edited).join(", ") + ") are parsed and leveled but not scored, since the hand marks fit the original text." : "";
    const cell = (r, k) => { const x = r.rows[k], cls = { included: "good", allowance: "warn", excluded: "bad", shifted: "bad", missing: "bad", none: "info" }[x.basis]; return `<td>${x.amt ? money(x.amt) : "none"} <span class="pill ${cls}">${x.basis === "none" ? "not found" : x.basis}</span>${x.lines.length ? `<div class="small mono">line ${x.lines.join(", ")}</div>` : ""}</td>`; };
    const head = `<tr><th>Scope item (takeoff)</th><th>GC plug</th>${R.map((r) => `<th>${r.bid.id}: ${esc(r.p.name)}</th>`).join("")}</tr>`;
    const body = SCOPE.map((s) => `<tr><td>${esc(s.name)} <span class="small">(${s.qty.toLocaleString("en-US")} ${s.unit})</span></td><td>${money(s.plug)}</td>${R.map((r) => cell(r, s.key)).join("")}</tr>`).join("");
    const extraRow = R.some((r) => r.extra.length || r.altSum) ? `<tr><td>Other lines and added alternates</td><td>none</td>${R.map((r) => `<td>${money(r.extra.reduce((s, it) => s + it.ext, 0) + r.altSum)}</td>`).join("")}</tr>` : "";
    const tot = (label, f) => `<tr><td><b>${label}</b></td><td></td>${R.map((r) => `<td><b>${f(r)}</b></td>`).join("")}</tr>`;
    $("tkh-level").innerHTML = `<div class="label">Leveling sheet</div><div class="tkh-wrap"><table style="min-width:720px"><thead>${head}</thead><tbody>${body}${extraRow}${tot("Base bid as written", (r) => money(r.base))}${tot("Leveled total", (r) => money(r.leveled))}${tot("Hand-marked leveled total", (r) => edited[r.bid.id] ? "not scored (edited)" : money(GOLD[r.bid.id].total) + ` <span class="pill ${r.totalOk ? "good" : "bad"}">${r.totalOk ? "match" : "off by " + money(Math.abs(r.leveled - GOLD[r.bid.id].total))}</span>`)}</tbody></table></div>`;
    const vp = { match: '<span class="pill good">matches hand mark</span>', false: '<span class="pill bad">false follow-up</span>', "wrong line": '<span class="pill warn">wrong line</span>', unscored: '<span class="pill info">not scored</span>' };
    $("tkh-fu").innerHTML = `<div class="label">Follow-ups to send</div>` + R.map((r) => {
      const li = r.fu.map((f, i) => `<li><b>${esc(f.type)}</b>: ${esc(itemName(f.item))} ${vp[r.verdicts[i]]}<div class="small">${esc(f.ask)}</div><div class="small mono">Bid ${r.bid.id}, ${f.n ? "line " + f.n : "no line"}: ${esc(f.line)}</div></li>`).join("");
      const mi = (r.missed || []).map((x) => `<li><span class="pill bad">missed</span> <b>${esc(x[0])}</b>: ${esc(itemName(x[1]))} <span class="small mono">(hand mark cites ${x[2] ? "line " + x[2] : "no line"})</span></li>`).join("");
      return `<div style="margin:8px 0"><b>${r.bid.id}: ${esc(r.p.name)}</b>${li || mi ? `<ul>${li}${mi}</ul>` : '<p class="small">No follow-ups. Clean bid.</p>'}</div>`;
    }).join("");
    $("tkh-pick").innerHTML = BIDS.map((b, i) => `<button class="btn small ${i === sel ? "" : "ghost"}" data-b="${i}">Bid ${b.id}${edited[b.id] ? " (edited)" : ""}</button>`).join(" ");
    const r = R[sel];
    $("tkh-parsed").innerHTML = `<div class="label">Parsed lines, bid ${r.bid.id}</div><div class="tkh-wrap"><table style="min-width:420px"><thead><tr><th>Line</th><th>Read as</th><th>Detail</th></tr></thead><tbody>` +
      [...r.p.items.map((it) => [it.n, it.labeledAllowance ? "allowance" : "price", `${esc(it.desc)}: ${it.unit === "LS" ? "LS" : it.qty.toLocaleString("en-US") + " " + it.unit + " @ " + it.rate} = ${money(it.ext)}${Math.abs(it.qty * it.rate - it.ext) > 1 ? ' <span class="pill warn">extension does not multiply out</span>' : ""}`]),
        ...r.p.alts.map((a) => [a.n, "alternate", `${esc(a.desc)}: ${money(a.amt)}`]), ...r.p.excl.map((e) => [e.n, "exclusion", esc(e.part)]), ...r.p.quals.map((q) => [q.n, "qualification", esc(q.part)]),
        ...(r.p.encl ? [[r.p.encl.n, "enclosed", esc(r.p.encl.part)]] : []), ...r.p.other.map((x) => [x.n, "note", esc(x.t)])]
        .sort((a, b) => a[0] - b[0]).map((x) => `<tr><td class="mono">${x[0]}</td><td>${x[1]}</td><td>${x[2]}</td></tr>`).join("") + "</tbody></table></div>";
  }
  function loadEditor() { $("tkh-text").value = texts[sel]; }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    if (!$("tkh-tabs")) return;
    $("tkh-pkg").textContent = PACKAGE;
    $("tkh-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tkh-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tkh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tkh-pick").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-b]"); if (b) { sel = +b.getAttribute("data-b"); loadEditor(); render(); } };
    $("tkh-text").oninput = () => { texts[sel] = $("tkh-text").value; if (texts[sel] === BIDS[sel].text) delete edited[BIDS[sel].id]; else edited[BIDS[sel].id] = true; render(); };
    $("tkh-reset").onclick = () => { texts[sel] = BIDS[sel].text; delete edited[BIDS[sel].id]; loadEditor(); render(); };
    Object.keys(OPTIONS).forEach((k) => ($("tkh-c-" + k).onchange = () => { custom[k] = $("tkh-c-" + k).value; render(); }));
    loadEditor(); render();
  });
})();
