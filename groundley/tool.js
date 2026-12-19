/* Invoice line categorisation test set (demo). Eleven synthetic invoices from Nordic suppliers in Danish, Norwegian,
   Swedish and English, every line categorised by hand, two rule-based engine versions that read the same lines, and a
   scorer for categories, supplier merging and the spend per category a savings estimate rests on. Suppliers, invoice
   numbers, amounts, exchange rates and savings rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FX = { DKK: 1, NOK: 0.65, SEK: 0.66, EUR: 7.46 }; // synthetic fixed rates to DKK
  const VAT = 0.25; // standard VAT in Denmark, Norway and Sweden
  const CATS = ["Cleaning", "Electrical & cabling", "IT hardware", "Software", "Freight", "Office supplies", "Spare parts", "Maintenance service"];
  const UNC = "Uncategorised", EXCL = "Excluded (VAT)";
  const SAVE = { "Cleaning": 8, "Electrical & cabling": 5, "IT hardware": 6, "Software": 10, "Freight": 7, "Office supplies": 12, "Spare parts": 5, "Maintenance service": 6 }; // placeholder % addressable saving
  const SUP = {
    "S1": { name: "Lysvik Service ApS", cc: "DK", reg: "CVR 91 44 20 17", group: "Lysvik Service" },
    "S2": { name: "Lysvik Service AS", cc: "NO", reg: "Org. 991 220 417", group: "Lysvik Service" },
    "S3": { name: "Lysvik Service AB", cc: "SE", reg: "Org. 969 770-4417", group: "Lysvik Service" },
    "S4": { name: "Lysvik Kabel A/S", cc: "DK", reg: "CVR 93 08 81 52", group: "Lysvik Kabel" },
    "S5": { name: "Norvent Frakt AS", cc: "NO", reg: "Org. 994 701 233", group: "Norvent Frakt" },
    "S6": { name: "Datavik AB", cc: "SE", reg: "Org. 969 118-2290", group: "Datavik" },
    "S7": { name: "Kontorly A/S", cc: "DK", reg: "CVR 95 55 60 08", group: "Kontorly" },
    "S8": { name: "Maskindel Nord AB", cc: "SE", reg: "Org. 969 663-4011", group: "Maskindel Nord" },
    "S9": { name: "Skyvault Ltd", cc: "UK", reg: "Co. 90912345", group: "Skyvault" },
  };
  // Invoices as printed. Hand labels per line: cat (string, or {category: share of printed amount}), vatIncl, trap notes.
  const L = (text, amt, cat, x) => Object.assign({ text, amt, cat }, x || {});
  const INV = [
    { no: "9-4471", sup: "S1", doc: "Faktura", date: "2026-11-30", cur: "DKK", lines: [
      L("RK 12 t, kontor 1. sal", 4740, "Cleaning", { trap: "ambiguous abbreviation", why: "On this supplier's invoices RK means office cleaning (rengøring kontor)." }),
      L("Vinduespolering, ekstra", 1250, "Cleaning"),
      L("Måttevask, 6 måtter", 390, "Cleaning", { trap: "rare wording" }) ] },
    { no: "9-4478", sup: "S1", doc: "Kreditnota", date: "2026-12-03", cur: "DKK", lines: [
      L("RK 4 t ikke udført, oktober", 1580, "Cleaning", { trap: "credit note", why: "A credit note for October hours not delivered: it nets against cleaning spend." }) ] },
    { no: "9-2210", sup: "S2", doc: "Faktura", date: "2026-11-30", cur: "NOK", lines: [
      L("Renhold kontor Bergen, november, eks. mva", 18400, "Cleaning", { trap: "one supplier, three entities" }),
      L("Renhold trappeoppgang, ekstra", 2100, "Cleaning") ] },
    { no: "9-3307", sup: "S3", doc: "Faktura", date: "2026-11-30", cur: "SEK", lines: [
      L("Städning lager Malmö, november", 21600, "Cleaning", { trap: "one supplier, three entities", why: "Lager is a warehouse here; on a parts invoice it is a bearing." }) ] },
    { no: "9-881", sup: "S4", doc: "Faktura", date: "2026-11-27", cur: "DKK", lines: [
      L("RK 40 m, 3x2,5 mm² i rør, hal B", 2480, "Electrical & cabling", { trap: "ambiguous abbreviation", why: "From the electrician, RK means cable in conduit (rør og kabel)." }),
      L("Kabelbakke 2 m, galv., 12 stk", 1740, "Electrical & cabling"),
      L("Udskiftning af lysarmaturer, kantine, inkl. moms", 9375, "Electrical & cabling", { vatIncl: true, trap: "VAT included", why: "Printed including 25% VAT; spend is 7,500 DKK." }) ] },
    { no: "9-5560", sup: "S7", doc: "Faktura", date: "2026-11-28", cur: "DKK", lines: [
      L("Kopipapir A4 80 g, 20 pk", 3780, "Office supplies"),
      L("Toner sort, 6 stk", 3240, "Office supplies"),
      L("Rammeaftale bonus Q3 (2 %)", -1460, "Office supplies", { trap: "framework rebate", why: "The rebate lowers office supplies spend; it is not a category of its own." }),
      L("Moms 25 %", 1390, EXCL, { trap: "VAT as a line", why: "VAT is not spend." }) ] },
    { no: "9-7012", sup: "S5", doc: "Faktura", date: "2026-11-25", cur: "NOK", lines: [
      L("Frakt Oslo-Kolding, 2 paller", 6900, "Freight"),
      L("Drivstofftillegg 14 %", 966, "Freight", { trap: "surcharge", why: "A fuel surcharge on freight is freight spend, not energy." }),
      L("Bompenger", 380, "Freight") ] },
    { no: "9-1190", sup: "S6", doc: "Faktura", date: "2026-11-20", cur: "SEK", lines: [
      L("Bärbar dator 14 tum, 16 GB, 5 st", 59500, "IT hardware"),
      L("Dockningsstation USB-C, 5 st", 7250, "IT hardware") ] },
    { no: "9-1203", sup: "S6", doc: "Kreditfaktura", date: "2026-12-01", cur: "SEK", lines: [
      L("Dockningsstation USB-C, retur 1 st", 1450, "IT hardware", { trap: "credit note" }) ] },
    { no: "9-6634", sup: "S8", doc: "Faktura", date: "2026-11-26", cur: "SEK", lines: [
      L("Service kompressor inkl. reservdelar (filter 2 st, rem), varav reservdelar 3 200", 9800, { "Maintenance service": 6600 / 9800, "Spare parts": 3200 / 9800 }, { trap: "bundled line", why: "Service and parts in one line; inkl. here means including parts, not VAT." }),
      L("Lager 6205-2RS, 10 st", 850, "Spare parts"),
      L("Servicebesök, felsökning 3 h", 3450, "Maintenance service") ] },
    { no: "9-SV-0912", sup: "S9", doc: "Invoice", date: "2026-12-01", cur: "EUR", lines: [
      L("Workspace licences, 25 seats, December", 300, "Software"),
      L("Annual prepayment discount", -30, "Software", { trap: "rebate" }),
      L("Storage add-on 1 TB", 40, "Software") ] },
  ];
  const LINES = []; INV.forEach((inv) => inv.lines.forEach((l) => LINES.push(Object.assign(l, { id: "L" + String(LINES.length + 1).padStart(2, "0"), inv }))));
  const isCredit = (inv) => /^kredit/i.test(inv.doc);
  const r2 = (x) => Math.round(x * 100) / 100;
  // Hand-worked spend per line in DKK, from the hand labels (not from any engine's reading).
  const goldNet = (l) => l.cat === EXCL ? 0 : r2((isCredit(l.inv) ? -1 : 1) * l.amt / (l.vatIncl ? 1 + VAT : 1) * FX[l.inv.cur]);
  const asSplit = (cat, net) => (typeof cat === "string" ? { [cat]: net } : Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, r2(v * net)])));
  const GOLD = Object.fromEntries(LINES.map((l) => [l.id, { category: typeof l.cat === "string" ? l.cat : asSplit(l.cat, goldNet(l)), supplier: SUP[l.inv.sup].group, net_dkk: goldNet(l) }]));

  // ---------- two synthetic engine versions: keyword rules, with and without supplier context ----------
  const KW = [["Spare parts", ["reservdel", "reservedel", "lager", "filter"]], ["Maintenance service", ["service", "felsökning", "fejlsøgning"]],
    ["Cleaning", ["rengør", "renhold", "städ", "vinduespolering", "cleaning"]], ["Electrical & cabling", ["kabel", "lysarmatur", "cable"]],
    ["IT hardware", ["dator", "dockningsstation", "laptop"]], ["Software", ["licen", "seats", "subscription", "storage"]],
    ["Freight", ["frakt", "fragt", "paller", "bompenger"]], ["Office supplies", ["papir", "toner"]]];
  const hitsOf = (t) => KW.filter(([, ws]) => ws.some((w) => t.toLowerCase().includes(w))).map(([c]) => c);
  const LEGAL = /\s+(aps|a\/s|as|ab|ltd)$/i;
  function engine(cfg) {
    const supKey = (l) => cfg.merge === "stem" ? SUP[l.inv.sup].name.replace(LEGAL, "").split(" ")[0] : SUP[l.inv.sup].name;
    const main = {}; // most common keyword category per supplier, learned from the batch itself
    if (cfg.context) { const cnt = {}; LINES.forEach((l) => { const h = hitsOf(l.text); if (h.length) { const k = supKey(l); cnt[k] = cnt[k] || {}; cnt[k][h[0]] = (cnt[k][h[0]] || 0) + 1; } }); for (const k in cnt) main[k] = Object.entries(cnt[k]).sort((a, b) => b[1] - a[1])[0][0]; }
    const out = {};
    for (const l of LINES) {
      const t = l.text.toLowerCase(), k = supKey(l);
      let net = l.amt;
      if (cfg.credit && isCredit(l.inv)) net = -net;
      if (cfg.vat && /\binkl\./.test(t)) net = net / (1 + VAT);
      net = r2(net * FX[l.inv.cur]);
      let cat;
      if (cfg.vat && /^(moms|mva)\b/.test(t)) { out[l.id] = { category: EXCL, supplier: k, net_dkk: 0 }; continue; }
      const sp = cfg.split && t.match(/(varav|heraf|of which)\s+(reservdelar|reservedele|parts)\s+([\d ]+)/);
      const h = hitsOf(t);
      if (sp) { const parts = r2(+sp[3].replace(/\s/g, "") * (net / l.amt)); cat = { "Maintenance service": r2(net - parts), "Spare parts": parts }; }
      else if (cfg.context && /bonus|rabat|discount/.test(t)) cat = main[k] || UNC;
      else if (h.length > 1 && cfg.context && h.includes(main[k])) cat = main[k];
      else if (h.length) cat = h[0];
      else cat = cfg.context ? main[k] || UNC : UNC;
      out[l.id] = { category: cat, supplier: k, net_dkk: net };
    }
    return out;
  }
  const RELEASES = {
    "Engine v1 (synthetic)": engine({ merge: "exact", context: false, credit: false, vat: false, split: false }),
    "Engine v2 (synthetic)": engine({ merge: "stem", context: true, credit: true, vat: true, split: true }),
  };

  // ---------- scorer ----------
  const catMap = (o) => (o.category && typeof o.category === "object" ? o.category : { [o.category || UNC]: +o.net_dkk || 0 });
  function catOk(l, o) {
    const g = typeof l.cat === "string" ? { [l.cat]: 1 } : l.cat; const m = catMap(o); const tot = Object.values(m).reduce((a, b) => a + b, 0);
    const keys = Object.keys(m); if (keys.length !== Object.keys(g).length || !keys.every((k) => k in g)) return false;
    return keys.length === 1 || keys.every((k) => Math.abs(m[k] / (tot || 1) - g[k]) <= 0.02);
  }
  function score(out) {
    const rows = LINES.map((l) => { const o = out[l.id] || {}; const g = GOLD[l.id]; const net = +o.net_dkk;
      return { l, o, g, cat: catOk(l, o), amt: Number.isFinite(net) && Math.abs(net - g.net_dkk) <= Math.max(1, Math.abs(g.net_dkk) * 0.01) }; });
    let split = 0, merged = 0; const groups = new Set(rows.map((r) => String(r.o.supplier)));
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const gs = rows[i].g.supplier === rows[j].g.supplier, es = String(rows[i].o.supplier) === String(rows[j].o.supplier);
      if (gs && !es) split++; if (!gs && es) merged++;
    }
    rows.forEach((r) => { r.sup = rows.every((x) => (x.g.supplier === r.g.supplier) === (String(x.o.supplier) === String(r.o.supplier))); r.ok = r.cat && r.amt && r.sup; });
    const tot = (getMap) => { const t = Object.fromEntries(CATS.concat([UNC]).map((c) => [c, 0])); rows.forEach((r) => { for (const [c, v] of Object.entries(getMap(r))) if (c !== EXCL) t[c in t ? c : UNC] += v; }); return t; };
    const goldT = tot((r) => (r.l.cat === EXCL ? {} : catMap(r.g))), engT = tot((r) => catMap(r.o));
    const saving = (t) => CATS.reduce((a, c) => a + (t[c] * SAVE[c]) / 100, 0);
    const misplaced = Object.keys(goldT).reduce((a, c) => a + Math.abs(engT[c] - goldT[c]), 0) / 2;
    const dSave = CATS.map((c) => [c, ((engT[c] - goldT[c]) * SAVE[c]) / 100]);
    const phantom = dSave.filter((x) => x[1] > 0).reduce((a, x) => a + x[1], 0), missedSave = dSave.filter((x) => x[1] < 0).reduce((a, x) => a - x[1], 0);
    const top = dSave.slice().sort((a, b) => b[1] - a[1])[0];
    return { rows, split, merged, groups: groups.size, goldT, engT, goldSave: saving(goldT), engSave: saving(engT), misplaced, phantom, missedSave, top, ok: rows.filter((r) => r.ok).length, catN: rows.filter((r) => r.cat).length, amtN: rows.filter((r) => r.amt).length, supN: rows.filter((r) => r.sup).length };
  }

  // ---------- rendering ----------
  const dkk = (x) => (x < 0 ? "−" : "") + Math.abs(Math.round(x)).toLocaleString("en-US").replace(/,/g, " ");
  const catTxt = (c) => (c && typeof c === "object" ? Object.entries(c).map(([k, v]) => `${k} ${dkk(v)}`).join(" + ") : c || "(none)");
  function chart(s) {
    const cs = CATS.concat([UNC]).filter((c) => s.goldT[c] || s.engT[c]);
    const max = Math.max(...cs.map((c) => Math.max(Math.abs(s.goldT[c]), Math.abs(s.engT[c])))), W = 620, lx = 150, bw = W - lx - 70, rh = 30;
    let g = "";
    cs.forEach((c, i) => { const y = 8 + i * rh, a = (Math.max(0, s.goldT[c]) / max) * bw, b = (Math.max(0, s.engT[c]) / max) * bw, off = Math.abs(s.engT[c] - s.goldT[c]) > 1;
      g += `<text x="${lx - 8}" y="${y + 14}" font-size="11.5" text-anchor="end" fill="#17181c">${esc(c)}</text><rect x="${lx}" y="${y + 2}" width="${a}" height="10" rx="2" fill="#9aa0ad"/><rect x="${lx}" y="${y + 13}" width="${b}" height="10" rx="2" fill="${off ? "#b3261e" : "#1f7a4d"}"/><text x="${lx + Math.max(a, b) + 6}" y="${y + 17}" font-size="11" fill="#5d6170">${dkk(s.engT[c])}${off ? ` (hand ${dkk(s.goldT[c])})` : ""}</text>`; });
    return `<svg viewBox="0 0 ${W} ${cs.length * rh + 14}" style="width:100%;display:block">${g}</svg><div class="small note"><span style="color:#9aa0ad">■</span> hand-labelled spend · <span style="color:#1f7a4d">■</span> engine spend, red where it differs · DKK, ex VAT</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[names.length - 1], out = RELEASES[cur];
    const tabs = () => {
      $("gry-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      [...$("gry-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("gry-ta").value = JSON.stringify(cur === "__own" ? Object.fromEntries(LINES.map((l) => [l.id, { category: "", supplier: "", net_dkk: 0 }])) : RELEASES[cur], null, 1); tabs(); run(); }));
    };
    const draw = () => {
      const s = score(out), b0 = cur !== names[0] ? score(RELEASES[names[0]]) : null, only = $("gry-only").checked;
      const broke = b0 ? s.rows.filter((r, i) => !r.ok && b0.rows[i].ok).map((r) => r.l.id) : [];
      const fixed = b0 ? s.rows.filter((r, i) => r.ok && !b0.rows[i].ok).length : 0;
      $("gry-sum").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Lines fully right</div><div class="stat">${s.ok}/${LINES.length}</div><div class="note">category ${s.catN} · amount ${s.amtN} · supplier group ${s.supN}${b0 ? `<br>Against ${esc(names[0])}: ${fixed} fixed, ${broke.length} newly broken${broke.length ? " (" + broke.join(", ") + ")" : ""}` : ""}</div></div>
        <div class="card"><div class="label">Supplier merging</div><div class="stat">${s.groups} <small>groups, hand count 7</small></div><div class="note">${s.split} line pairs split that belong together · ${s.merged} pairs merged that do not</div></div>
        <div class="card"><div class="label">Saving not really there</div><div class="stat" style="color:${s.phantom >= 1 ? "var(--bad)" : "var(--good)"}">${dkk(s.phantom)} <small>DKK</small></div><div class="note">${s.phantom >= 1 ? `Mostly ${esc(s.top[0])}. ` : ""}${dkk(s.missedSave)} DKK of real saving missed. Sized in total: ${dkk(s.engSave)} DKK against ${dkk(s.goldSave)} DKK from the hand labels; ${dkk(s.misplaced)} DKK of spend sits in the wrong category.</div></div></div>
        <div class="card" style="margin-top:14px"><div class="label">Spend per category, DKK ex VAT</div>${chart(s)}</div>`;
      let html = "";
      for (const inv of INV) {
        const rs = s.rows.filter((r) => r.l.inv === inv && (!only || !r.ok)); if (!rs.length) continue; const sp = SUP[inv.sup];
        html += `<div class="case"><div class="meta"><b>${esc(sp.name)}</b> · ${sp.cc} · ${esc(sp.reg)} · ${esc(inv.doc)} ${esc(inv.no)} · ${inv.date} · ${inv.cur}</div><div class="tablewrap" style="border:0;margin-top:6px"><table><tr><th>Line</th><th>Text as printed</th><th>Printed</th><th>Hand label</th><th>Engine</th><th>Engine supplier</th></tr>
          ${rs.map((r) => `<tr><td class="mono">${r.l.id}${r.l.trap ? `<div><span class="pill info">${esc(r.l.trap)}</span></div>` : ""}</td><td>${esc(r.l.text)}${r.l.why ? `<div class="small note">${esc(r.l.why)}</div>` : ""}</td><td class="mono">${dkk(r.l.amt)}</td>
          <td class="small">${esc(catTxt(r.g.category))}<div class="mono">${dkk(r.g.net_dkk)} DKK</div></td><td class="small"><span class="${r.cat ? "" : "diff-del"}">${esc(catTxt(r.o.category))}</span><div class="mono ${r.amt ? "" : "diff-del"}">${esc(dkk(+r.o.net_dkk || 0))} DKK</div></td>
          <td class="small"><span class="${r.sup ? "" : "diff-del"}">${esc(r.o.supplier)}</span>${broke.includes(r.l.id) ? ' <span class="pill bad">newly broken</span>' : ""}</td></tr>`).join("")}</table></div></div>`;
      }
      $("gry-lines").innerHTML = html || '<p class="note">Every line is right.</p>';
    };
    const run = () => {
      try { out = JSON.parse($("gry-ta").value); if (!out || typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by line id"); $("gry-msg").textContent = ""; }
      catch (e) { $("gry-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      draw();
    };
    $("gry-ta").value = JSON.stringify(RELEASES[cur], null, 1); $("gry-go").onclick = run; $("gry-only").onchange = draw; tabs(); run();
  });
})();
