/* Tariff classification test set (demo). Fifteen invoice lines with vague descriptions, mixed materials and sets,
   the expected 6-digit HS subheading for each (illustrative, to be checked against the current HTSUS and CBP
   rulings), two lines where the right answer is to ask for more information, and a scorer that grades each
   release line by line: exact subheading, right heading, right chapter, or wrong chapter. Sellers and models are
   invented. No ruling numbers are given. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const L = (id, desc, hs, rule, tags) => ({ id, desc, hs, rule, tags });
  const LINES = [
    L("L1", "Men's crew-neck T-shirt, cotton 100%, jersey knit", "6109.10", "Heading text: T-shirts, knitted; subheading by fibre (cotton).", ["clear"]),
    L("L2", "Ladies pullover, knitted, 60% cotton 40% acrylic", "6110.20", "Mixed fibres: the fibre that predominates by weight decides (cotton).", ["mixed materials"]),
    L("L3", "Cotton-blend pullover, knitted (45% cotton, 55% acrylic)", "6110.30", "Mixed fibres: acrylic (man-made) predominates by weight, even though the description leads with cotton.", ["mixed materials", "vague description"]),
    L("L4", "Notebook PC 14 in, 1.4 kg, model 9NB-14", "8471.30", "Portable data processing machine weighing not more than 10 kg.", ["clear"]),
    L("L5", "Smartphone 6.1 in, model 9SP-61", "8517.13", "Smartphones have their own subheading.", ["clear"]),
    L("L6", "Coffee beans, roasted, 1 kg bags", "0901.21", "Coffee, roasted, not decaffeinated.", ["clear"]),
    L("L7", "Ground roast coffee, caffeine removed, 250 g", "0901.22", "Coffee, roasted, decaffeinated. The word 'decaffeinated' does not appear.", ["vague description"]),
    L("L8", "Handbag, outer surface full-grain leather", "4202.21", "Handbags are split by outer surface; leather here.", ["clear"]),
    L("L9", "Tote handbag, polyester canvas body with leather trim and handles", "4202.22", "Outer surface is textile; leather trim does not make it a leather-surface bag.", ["mixed materials"]),
    L("L10", "Dinner plates, porcelain, set of 4 (retail box)", "6911.10", "Tableware of porcelain. Four plates of one kind is not a set of different goods.", ["clear"]),
    L("L11", "Cutlery set: 6 table knives, 6 forks, 6 spoons, stainless steel, not plated", "8215.20", "Chapter 82 note: knives with at least as many spoons/forks go to 8215, as a set of assorted articles.", ["set"]),
    L("L12", "Drip coffee maker, electric, 1.5 L", "8516.71", "Electro-thermic coffee or tea makers.", ["clear"]),
    L("L13", "Kitchen appliance, electric, model 9KX (see spec sheet)", "ASK", "Could be a coffee maker, a toaster, a blender or a kettle: the line alone cannot be classified.", ["needs information"]),
    L("L14", "Cotton tops, assorted styles", "ASK", "Knitted or woven, men's or women's, and garment type all change the heading.", ["needs information"]),
    L("L15", "Manicure set: nail clippers, file, cuticle pusher, in a fitted leather case", "8214.20", "Fitted case presented with its contents is classified with them (GRI 5(a)); manicure sets have their own subheading.", ["set", "case with contents"]),
  ];
  const digits = (v) => String(v == null ? "" : v).replace(/[^0-9]/g, "");
  const isAsk = (v) => /^\s*(ask|needs? (more )?info|insufficient)/i.test(String(v == null ? "" : v));
  // Grade one line: exact (6 digits), heading (4), chapter (2), wrong chapter; or ask-related outcomes.
  function grade(line, got) {
    const g = got && typeof got === "object" ? got.hs : got;
    if (line.hs === "ASK") return isAsk(g) ? { level: "asked", ok: true } : digits(g).length >= 6 ? { level: "guessed instead of asking", ok: false } : { level: "missing", ok: false };
    if (isAsk(g)) return { level: "asked when the line was clear", ok: false };
    const e = digits(line.hs), d = digits(g);
    if (d.length < 6) return { level: "missing", ok: false };
    if (d.slice(0, 6) === e) return { level: "exact", ok: true, extra: d.length > 6 ? "digits 7 to 10 not checked in this miniature" : "" };
    if (d.slice(0, 4) === e.slice(0, 4)) return { level: "right heading, wrong subheading", ok: false };
    if (d.slice(0, 2) === e.slice(0, 2)) return { level: "right chapter, wrong heading", ok: false };
    return { level: "wrong chapter", ok: false };
  }
  const LEVELS = ["exact", "asked", "right heading, wrong subheading", "right chapter, wrong heading", "wrong chapter", "guessed instead of asking", "asked when the line was clear", "missing"];
  const fmt = (d) => { const x = digits(d); return x.length >= 6 ? `${x.slice(0, 4)}.${x.slice(4, 6)}${x.length > 6 ? "." + x.slice(6) : ""}` : String(d); };

  const gold = () => Object.fromEntries(LINES.map((l) => [l.id, { hs: l.hs }]));
  const V1 = gold(), V2 = gold();
  // v1: leads with the first fibre named, misses decaf, reads leather trim as leather, treats the cutlery set as knives,
  // guesses on the vague appliance and classifies the manicure case as a leather case.
  Object.assign(V1, { L3: { hs: "6110.20" }, L7: { hs: "0901.21" }, L9: { hs: "4202.21" }, L11: { hs: "8211.91" }, L13: { hs: "8516.71" }, L15: { hs: "4202.31" } });
  // v2: fixes those except the manicure case, and newly moves the smartphone to the other-cellular-phones subheading.
  Object.assign(V2, { L15: { hs: "4202.31" }, L5: { hs: "8517.14" } });
  const RELEASES = { "Classifier v1 (synthetic)": V1, "Classifier v2 (synthetic)": V2 };

  function score(out) {
    const rows = LINES.map((l) => ({ l, got: out[l.id], ...grade(l, out[l.id]) }));
    const counts = Object.fromEntries(LEVELS.map((k) => [k, rows.filter((r) => r.level === k).length]));
    return { rows, counts, ok: rows.filter((r) => r.ok).length, n: rows.length };
  }
  const pct = (a, b) => Math.round((100 * a) / b);
  let current = Object.keys(RELEASES)[1];
  function run() {
    const msg = document.getElementById("tf-msg"); let out;
    try { out = JSON.parse(document.getElementById("tf-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const first = Object.keys(RELEASES)[0], s = score(out), base = current !== first ? score(RELEASES[first]) : null;
    const broke = base ? s.rows.filter((r, i) => !r.ok && base.rows[i].ok) : [], fixed = base ? s.rows.filter((r, i) => r.ok && !base.rows[i].ok).length : 0;
    const askN = LINES.filter((l) => l.hs === "ASK").length;
    const colour = { exact: "var(--good)", asked: "var(--good)", "right heading, wrong subheading": "var(--warn)", "right chapter, wrong heading": "#c08a2c", "wrong chapter": "var(--bad)", "guessed instead of asking": "var(--bad)", "asked when the line was clear": "var(--warn)", missing: "#8b93a7" };
    document.getElementById("tf-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Lines right</div><div class="stat">${s.ok}/${s.n} <small>${pct(s.ok, s.n)}%</small></div><div class="note">Exact 6-digit subheading, or asked where the line cannot be classified.</div></div>
      <div class="card"><div class="label">Vague lines handled by asking</div><div class="stat" style="color:${s.counts.asked < askN ? "var(--bad)" : "var(--good)"}">${s.counts.asked}/${askN}</div><div class="note">A confident guess on a vague line is the most expensive error to find later.</div></div>
      <div class="card"><div class="label">Against ${esc(first)}</div>${base ? `<div class="stat">${broke.length ? `<span style="color:var(--bad)">${broke.length} worse</span>` : "0 worse"}</div><div class="note">${fixed} fixed · ${broke.length} newly broken</div>` : '<div class="note">Pick another release to compare.</div>'}</div></div>
      <div class="card" style="margin-top:14px"><div class="label">How far off each line is</div>${LEVELS.filter((k) => s.counts[k]).map((k) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${k}</span><span class="mono">${s.counts[k]}</span></div><div class="bar"><span style="width:${pct(s.counts[k], s.n)}%;background:${colour[k]}"></span></div></div>`).join("")}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Line</th><th>Invoice description</th><th>Expected (illustrative)</th><th>Release</th><th>Result</th></tr>${s.rows.map((r) => `<tr><td><b>${r.l.id}</b>${broke.includes(r) ? ' <span class="pill bad">newly broken</span>' : ""}</td><td class="small">${esc(r.l.desc)}<div class="note">${esc(r.l.rule)}</div></td><td class="mono">${r.l.hs === "ASK" ? "ask for details" : r.l.hs}</td><td class="mono">${esc(r.got == null ? "(nothing)" : isAsk(r.got.hs) ? "ask" : fmt(r.got.hs))}</td><td><span class="pill ${r.ok ? "good" : r.level.startsWith("right") ? "warn" : "bad"}">${esc(r.level)}</span>${r.extra ? `<div class="note small">${esc(r.extra)}</div>` : ""}</td></tr>`).join("")}</table></div>`;
  }
  function tabs() {
    const el = document.getElementById("tf-tabs");
    el.innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("tf-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(LINES.map((l) => [l.id, { hs: "" }])), null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    tabs(); document.getElementById("tf-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("tf-go").onclick = run; run();
  });
})();
