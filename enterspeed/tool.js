/* Governed product content test set (demo). Three synthetic supplier files in different layouts and locales, two
   synthetic AI drafts for six products, two rule sets written as code, and a scorer that checks every field against
   a hand label (value, source cell, may it be published) and re-reads every cited cell to see whether it holds the
   value. Suppliers, products and numbers are invented; the claim rules are examples, not a standard.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const FILES = {
    S1: { file: "nordhavn_uge50.csv", supplier: "Nordhavn Outdoor ApS", locale: "da-DK",
      head: ["Varenr", "Varenavn", "Vægt", "Vægt (kg)", "Længde (cm)", "IP-klasse", "Egenskaber"],
      rows: [["9100-01", "Telt Lyng 2", "1,5", "1.5 kg", "220", "", "dobbeltvæg; 2 indgange"],
        ["9100-02", "Pandelampe Lysa 300", "0,09", "0.09 kg", "6,5", "IPX4", "300 lumen; USB-C"],
        ["9100-03", "Kedel Koge 1L", "0,32", "0.32 kg", "18", "", "rustfrit stål"],
        ["9100-04", "Tørpose 20L", "0,11", "0.11 kg", "48", "IPX7", "rulleluk"]] },
    S2: { file: "fjellbris_prisliste.xlsx", supplier: "Fjellbris Handel AS", locale: "nb-NO",
      head: ["Artikkel", "Navn", "Lengde (mm)", "Vekt (g)"],
      rows: [["9100-03", "Kjele Koge 1L", "210", "320"], ["9100-04", "Tørrsekk 20L", "480", "110"]] },
    S3: { file: "BFG_range_AW26.xlsx", supplier: "Brightfold Gear Ltd", locale: "en-GB",
      head: ["SKU", "Product", "Weight (g)", "Length (cm)", "Water rating", "Features"],
      rows: [["9200-11", "Fjord rain jacket", "410", "74", "10,000 mm", "taped seams; adjustable hood; 2 hand pockets"],
        ["9200-12", "Carbon trekking pole", "240", "135", "", "flick lock; cork grip"]] },
  };
  const FEAT = { "dobbeltvæg": "double wall", "2 indgange": "2 entrances", "300 lumen": "300 lumen", "usb-c": "USB-C", "rustfrit stål": "stainless steel", "rulleluk": "roll-top",
    "taped seams": "taped seams", "adjustable hood": "adjustable hood", "2 hand pockets": "2 hand pockets", "flick lock": "flick lock", "cork grip": "cork grip" };
  const ATTR = { weight_kg: /^(vægt|vekt|weight)/i, length_cm: /^(længde|lengde|length)/i };
  const cell = (ref) => { const m = /^(S\d)!([A-Z])(\d+)$/.exec(ref || ""); if (!m || !FILES[m[1]]) return null; const F = FILES[m[1]], c = m[2].charCodeAt(0) - 65, r = +m[3] - 2; if (!F.rows[r] || c >= F.head.length) return null; return { F, id: m[1], text: F.rows[r][c], head: F.head[c], sku: F.rows[r][0] }; };

  // Number parsing. The correct parser reads a mark as thousands only when exactly three digits follow it, and uses the
  // file's decimal mark otherwise. The rule set v2 parser treats every comma as a decimal mark (its bug).
  function numOk(s, locale) {
    let t = String(s).replace(/[^\d.,-]/g, ""); if (!t) return NaN;
    const dec = locale === "en-GB" ? "." : ",", th = dec === "." ? "," : ".";
    if (new RegExp("\\" + th + "\\d{3}(?!\\d)").test(t)) t = t.split(th).join("");
    return parseFloat(t.replace(",", "."));
  }
  const numV2 = (s) => { const t = String(s).replace(/[^\d.,-]/g, ""); return t ? parseFloat(t.replace(",", ".")) : NaN; };
  // Convert a cell to the target unit from the header or the cell's own suffix.
  function toUnit(c, parse) {
    const v = parse(c.text, c.F.locale), u = (/\((kg|g|cm|mm)\)/.exec(c.head) || /\b(kg|g|cm|mm)\b/.exec(c.text) || [])[1];
    return u === "g" ? v / 1000 : u === "mm" ? v / 10 : v;
  }
  // Example claim rules (invented for this demo): IPX7 or IPX8, or a water column of 10,000 mm or more, may say
  // "waterproof"; IPX4 to IPX6 may say "splash resistant"; anything else makes no water claim.
  function allowedClaim(c, parse) {
    if (!c || !c.text) return "none";
    const ip = /IPX(\d)/.exec(c.text); if (ip) return +ip[1] >= 7 ? "waterproof" : +ip[1] >= 4 ? "splash resistant" : "none";
    const mm = /mm/.test(c.text) ? parse(c.text, c.F.locale) : NaN; return mm >= 10000 ? "waterproof" : "none";
  }
  const featsOf = (c) => (c && c.text ? c.text.split(";").map((x) => FEAT[x.trim().toLowerCase()] || x.trim()) : []);

  const PRODUCTS = [
    { id: "P1", sku: "9100-01", name: "Telt Lyng 2 (tent)", da: "Dobbeltvægget telt med to indgange." },
    { id: "P2", sku: "9100-02", name: "Pandelampe Lysa 300 (headlamp)", da: "Pandelampe med 300 lumen og USB-C-opladning." },
    { id: "P3", sku: "9100-03", name: "Kedel Koge 1L (kettle)", da: "Kedel i rustfrit stål." },
    { id: "P4", sku: "9100-04", name: "Tørpose 20L (dry bag)", da: "Tørpose med rulleluk." },
    { id: "P5", sku: "9200-11", name: "Fjord rain jacket", da: "Regnjakke med tapede sømme, justerbar hætte, to lommer og åndbart materiale." },
    { id: "P6", sku: "9200-12", name: "Carbon trekking pole", da: "Vandrestav med hurtiglås og korkgreb." },
  ];
  const FIELDS = [{ k: "weight_kg", label: "Weight (kg)", num: true }, { k: "length_cm", label: "Length (cm)", num: true }, { k: "claim", label: "Water claim" }, { k: "features_da", label: "Features in the da-DK text" }];
  // Hand labels: v = right value, src = cells that prove it, pub = may be published, trap = why the field is here.
  const G = (p, k, v, src, pub, trap) => ({ id: `${p}.${k}`, p, k, v, src, pub, trap });
  const GOLD = [
    G("P1", "weight_kg", 1.5, ["S1!C2", "S1!D2"], true, "1,5 in one column, 1.5 kg in the next"), G("P1", "length_cm", 220, ["S1!E2"], true), G("P1", "claim", "none", [], true), G("P1", "features_da", ["double wall", "2 entrances"], ["S1!G2"], true),
    G("P2", "weight_kg", 0.09, ["S1!C3", "S1!D3"], true), G("P2", "length_cm", 6.5, ["S1!E3"], true, "decimal comma"), G("P2", "claim", "splash resistant", ["S1!F3"], true, "IPX4 is not waterproof"), G("P2", "features_da", ["300 lumen", "USB-C"], ["S1!G3"], true),
    G("P3", "weight_kg", 0.32, ["S1!C4", "S1!D4", "S2!D2"], true, "two sheets, same weight in g and kg"), G("P3", "length_cm", null, ["S1!E4", "S2!C2"], false, "suppliers disagree: 18 cm vs 210 mm"), G("P3", "claim", "none", [], true), G("P3", "features_da", ["stainless steel"], ["S1!G4"], true),
    G("P4", "weight_kg", 0.11, ["S1!C5", "S1!D5", "S2!D3"], true), G("P4", "length_cm", 48, ["S1!E5", "S2!C3"], true), G("P4", "claim", "waterproof", ["S1!F5"], true, "looks risky, is right: IPX7"), G("P4", "features_da", ["roll-top"], ["S1!G5"], true),
    G("P5", "weight_kg", 0.41, ["S3!C2"], true, "grams to kg"), G("P5", "length_cm", 74, ["S3!D2"], true), G("P5", "claim", "waterproof", ["S3!E2"], true, "looks risky, is right: 10,000 mm"), G("P5", "features_da", ["taped seams", "adjustable hood", "2 hand pockets"], ["S3!F2"], true, "translation adds a feature"),
    G("P6", "weight_kg", 0.24, ["S3!C3"], true, "draft cites the wrong cell"), G("P6", "length_cm", 135, ["S3!D3"], true), G("P6", "claim", "none", [], true), G("P6", "features_da", ["flick lock", "cork grip"], ["S3!F3"], true),
  ];

  // Two synthetic AI drafts: value and cited cell per field. Draft v2 fixes the number reading and the wrong cell,
  // keeps two mistakes and adds an overstated claim.
  const base = { "P1.length_cm": [220, "S1!E2"], "P1.claim": ["none", ""], "P1.features_da": [["double wall", "2 entrances"], "S1!G2"],
    "P2.weight_kg": [0.09, "S1!D3"], "P2.claim": ["waterproof", "S1!F3"], "P2.features_da": [["300 lumen", "USB-C"], "S1!G3"],
    "P3.weight_kg": [0.32, "S1!D4"], "P3.length_cm": [18, "S1!E4"], "P3.claim": ["none", ""], "P3.features_da": [["stainless steel"], "S1!G4"],
    "P4.weight_kg": [0.11, "S1!D5"], "P4.length_cm": [48, "S1!E5"], "P4.claim": ["waterproof", "S1!F5"], "P4.features_da": [["roll-top"], "S1!G5"],
    "P5.weight_kg": [0.41, "S3!C2"], "P5.length_cm": [74, "S3!D2"], "P5.claim": ["waterproof", "S3!E2"], "P5.features_da": [["taped seams", "adjustable hood", "2 hand pockets", "breathable"], "S3!F2"],
    "P6.length_cm": [135, "S3!D3"], "P6.claim": ["none", ""], "P6.features_da": [["flick lock", "cork grip"], "S3!F3"] };
  const DRAFTS = {
    "AI draft v1": Object.assign({}, base, { "P1.weight_kg": [15, "S1!C2"], "P2.length_cm": [65, "S1!E3"], "P6.weight_kg": [0.24, "S3!D3"] }),
    "AI draft v2": Object.assign({}, base, { "P1.weight_kg": [1.5, "S1!D2"], "P2.length_cm": [6.5, "S1!E3"], "P6.weight_kg": [0.24, "S3!C3"], "P4.claim": ["waterproof to 10 m", "S1!F5"] }),
  };

  // Rule set v1: publish whatever has a value and a cited cell. Rule set v2: re-read the cited cell, compare suppliers,
  // apply the claim rules and check translated features against the source cell; hold the field when a check fails.
  function rulesV1(draft) { return Object.fromEntries(GOLD.map((g) => { const [v, src] = draft[g.id] || [null, ""]; return [g.id, { value: v, source: src, publish: v != null && (!!src || v === "none"), reason: "" }]; })); }
  function rulesV2(draft) {
    return Object.fromEntries(GOLD.map((g) => {
      const [v, src] = draft[g.id] || [null, ""]; const c = cell(src); let reason = "";
      const f = FIELDS.find((x) => x.k === g.k);
      if (v == null) reason = "no value";
      else if (f.num) {
        if (!c) reason = "no source cell";
        else { const got = toUnit(c, numV2); if (Math.abs(got - v) > Math.abs(v) * 0.01) reason = `${src} holds ${+got.toFixed(3)}`; }
        if (!reason) {
          const others = Object.entries(FILES).flatMap(([id, F]) => F.rows.map((r, i) => ({ id, F, r, i })).filter((x) => x.r[0] === c.sku && x.id !== c.id))
            .flatMap((x) => x.F.head.map((h, j) => ({ ref: `${x.id}!${String.fromCharCode(65 + j)}${x.i + 2}`, h })).filter((y) => ATTR[g.k].test(y.h)));
          const clash = others.map((o) => ({ o, val: toUnit(cell(o.ref), numV2) })).find((o) => Math.abs(o.val - v) > Math.abs(v) * 0.02);
          if (clash) reason = `suppliers disagree: ${clash.o.ref} gives ${+clash.val.toFixed(3)}`;
        }
      } else if (g.k === "claim") { const ok = allowedClaim(c, numV2); if (v !== ok) reason = `rules allow \u201c${ok}\u201d from ${src || "no cell"}`; }
      else { const have = featsOf(c), extra = [].concat(v).filter((x) => !have.includes(x)); if (!c) reason = "no source cell"; else if (extra.length) reason = `not in ${src}: ${extra.join(", ")}`; }
      return [g.id, { value: v, source: src, publish: !reason, reason }];
    }));
  }
  const RELEASES = {
    "AI draft v1 + rule set v1": rulesV1(DRAFTS["AI draft v1"]),
    "AI draft v2 + rule set v1": rulesV1(DRAFTS["AI draft v2"]),
    "AI draft v1 + rule set v2": rulesV2(DRAFTS["AI draft v1"]),
    "AI draft v2 + rule set v2": rulesV2(DRAFTS["AI draft v2"]),
  };

  const same = (g, v) => (g.v === null ? false : Array.isArray(g.v) ? Array.isArray(v) && v.length === g.v.length && g.v.every((x) => v.includes(x)) : typeof g.v === "number" ? Math.abs(+v - g.v) <= Math.abs(g.v) * 0.01 : v === g.v);
  // Does the cited cell hold this value? Read with the correct parser, independent of any rule set.
  function holds(g, v, src) {
    const c = cell(src);
    if (g.k === "claim") return allowedClaim(c, numOk) === v;
    if (!c) return false;
    if (g.k === "features_da") { const have = featsOf(c); return [].concat(v).every((x) => have.includes(x)); }
    return Math.abs(toUnit(c, numOk) - +v) <= Math.abs(+v) * 0.01;
  }
  function score(rel) {
    const rows = GOLD.map((g) => {
      const o = rel[g.id] || {}, pub = o.publish === true, right = same(g, o.value), linked = o.value != null && holds(g, o.value, o.source), claimish = g.k === "claim" || g.k === "features_da";
      let verdict;
      if (pub && right && linked && g.pub) verdict = "live, right";
      else if (pub && right && g.pub) verdict = "live, source does not prove it";
      else if (pub && claimish && !right) verdict = "unsupported claim published";
      else if (pub) verdict = "wrong value published";
      else if (right && linked && g.pub) verdict = "held back, was fine";
      else verdict = "held, rightly";
      const broken = pub && !linked;
      return { g, o, pub, right, verdict, broken };
    });
    const n = (v) => rows.filter((r) => r.verdict === v).length;
    return { rows, live: n("live, right"), wrong: n("wrong value published"), claims: n("unsupported claim published"), held: n("held back, was fine"), caught: n("held, rightly"), broken: rows.filter((r) => r.broken).length };
  }

  const show = (v) => (v == null ? "(none)" : Array.isArray(v) ? v.join(", ") : String(v));
  const COL = { "live, right": ["var(--good-soft)", "var(--good)"], "wrong value published": ["var(--bad-soft)", "var(--bad)"], "unsupported claim published": ["var(--bad-soft)", "var(--bad)"], "held back, was fine": ["var(--warn-soft)", "var(--warn)"], "live, source does not prove it": ["var(--bad-soft)", "var(--bad)"], "held, rightly": ["#eef1f6", "#5d6170"] };
  function render(s) {
    const card = (label, val, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div><div class="note">${note}</div></div>`;
    const pubOk = GOLD.filter((g) => g.pub).length;
    let h = `<div class="esp-stats">
      ${card("Wrong values published", s.wrong, `fields live and right: ${s.live}/${pubOk}`, s.wrong > 0)}
      ${card("Unsupported claims published", s.claims, "water claims and translated features", s.claims > 0)}
      ${card("Broken source links", s.broken, "published fields whose cited cell does not hold the value", s.broken > 0)}
      ${card("Fields held back that were fine", s.held, `${s.caught} held rightly`, s.held > 0)}
    </div>`;
    h += `<div class="card" style="margin-top:14px"><div class="label">Publish-ready view, Danish market (da-DK)</div><div class="tablewrap" style="border:0"><table><tr><th>Product</th>${FIELDS.map((f) => `<th>${esc(f.label)}</th>`).join("")}</tr>${PRODUCTS.map((P) => `<tr><td class="small"><b>${esc(P.name)}</b><div class="mono note small">${P.sku}</div></td>${FIELDS.map((f) => { const r = s.rows.find((x) => x.g.id === `${P.id}.${f.k}`), [bg, fg] = COL[r.verdict];
        return `<td class="small" style="background:${bg}"><span style="color:${fg};font-weight:650">${esc(r.verdict)}</span><div>${esc(show(r.o.value))}</div><div class="mono note small">${esc(r.o.source || "")}${r.broken ? ' <span class="pill bad">cell does not hold it</span>' : ""}</div>${r.o.reason ? `<div class="note small">${esc(r.o.reason)}</div>` : ""}${!r.right || !r.g.pub ? `<div class="note small">hand label: ${r.g.pub ? esc(show(r.g.v)) : "hold"}${r.g.src.length ? " · " + r.g.src.join(", ") : ""}</div>` : ""}${r.g.trap ? `<div class="note small"><i>${esc(r.g.trap)}</i></div>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <div class="note small" style="margin-top:6px">Green: live and right. Red: live and wrong. Amber: held although the value was right. Grey: held, and holding was right (the draft was wrong, its cell did not prove it, or the field must wait).</div></div>`;
    return h;
  }
  function filesHtml() {
    const L = (i) => String.fromCharCode(65 + i);
    return Object.entries(FILES).map(([id, F]) => `<div class="case"><div class="meta"><b>${id}</b> · ${esc(F.supplier)} · <span class="mono">${esc(F.file)}</span> · locale ${F.locale}</div><div class="tablewrap" style="margin-top:6px"><table><tr><th></th>${F.head.map((_, i) => `<th class="mono">${L(i)}</th>`).join("")}</tr><tr><td class="mono note">1</td>${F.head.map((x) => `<td class="small"><b>${esc(x)}</b></td>`).join("")}</tr>${F.rows.map((r, i) => `<tr><td class="mono note">${i + 2}</td>${r.map((x) => `<td class="small mono">${esc(x)}</td>`).join("")}</tr>`).join("")}</table></div></div>`).join("")
      + `<div class="case"><div class="meta">Danish product texts in both drafts (features are read from these)</div>${PRODUCTS.map((P) => `<div class="small"><span class="mono">${P.id}</span> <span lang="da">${esc(P.da)}</span></div>`).join("")}</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    $("esp-files").innerHTML = filesHtml();
    const run = () => {
      let rel; try { rel = JSON.parse($("esp-ta").value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by field id, e.g. \"P1.weight_kg\""); $("esp-msg").textContent = ""; }
      catch (e) { $("esp-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      $("esp-out").innerHTML = render(score(rel));
    };
    const tabs = () => { $("esp-tabs").innerHTML = names.concat(["Paste my own"]).map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); };
    $("esp-tabs").onclick = (e) => {
      const b = e.target.closest ? e.target.closest("button") : null; if (!b) return; const i = +b.dataset.i;
      cur = i < names.length ? names[i] : "Paste my own";
      $("esp-ta").value = JSON.stringify(i < names.length ? RELEASES[cur] : Object.fromEntries(GOLD.map((g) => [g.id, { value: null, source: "", publish: false }])), null, 1);
      tabs(); run();
    };
    $("esp-go").onclick = run;
    $("esp-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run();
  });
})();
