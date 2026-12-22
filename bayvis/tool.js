/* Collision estimate line accuracy test set (demo). Eight invented vehicles, each with a damage description, photo
   notes and a draft estimate, with hard cases planted on purpose: the same bumper on a trim with and without front
   radar, a procedure that changed between model years, repair hours left on a panel that is being replaced, one-time-use
   clips, a structural part that needs corrosion protection, a reflection that looks like a dent, a real bent bracket
   found at teardown, and a plain bumper repair that should be easy. Every case is marked by hand with the lines that
   belong and the source for each. A rule engine (the "release") checks the draft, adds and removes lines and cites a
   source for each; the tool then scores missed lines, unsupported lines and wrong citations and prices every line.
   All vehicles, parts, prices, hours and procedure ids are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const RATE = { body: 64, rfn: 58, frame: 74, none: 0 };
  const money = (v) => "$" + v.toFixed(2);
  const amount = (l) => Math.round(((l.hrs || 0) * RATE[l.kind || "none"] + (l.price || 0) * (l.qty || 1)) * 100) / 100;

  // Invented procedure library: model, operation and the model years each version covers.
  const PROCS = [
    { id: "KST-CAL-21", model: "Kesta", op: "cal", from: 2021, to: 2023, text: "Front radar aiming after bumper removal" },
    { id: "KST-CAL-24", model: "Kesta", op: "cal", from: 2024, to: 2026, text: "Front radar aiming after bumper removal (new target distance)" },
    { id: "KST-BMP-21", model: "Kesta", op: "clip", from: 2021, to: 2023, text: "Front cover retainer clips are one-time use" },
    { id: "KST-BMP-24", model: "Kesta", op: "clip", from: 2024, to: 2026, text: "Front cover retainer clips are one-time use (new clip set)" },
    { id: "NV-SCAN-20", model: "Kesta", op: "scan", from: 2020, to: 2026, text: "Pre and post-repair scan on every collision repair" },
    { id: "OV-SCAN-19", model: "Delta", op: "scan", from: 2019, to: 2026, text: "Post-repair scan on every collision repair" },
    { id: "OV-FND-19", model: "Delta", op: "clip:fenderL", from: 2019, to: 2026, text: "Fender liner clips are one-time use" },
    { id: "OV-BMP-19", model: "Delta", op: "clip:bumperR", from: 2019, to: 2026, text: "Rear cover retainer clips are one-time use" },
    { id: "OV-COR-20", model: "Delta", op: "corr", from: 2020, to: 2026, text: "Corrosion protection after structural sectioning" }
  ];
  const TRIMS = { "Kesta LX": { radar: false }, "Kesta TR": { radar: true }, "Delta SE": { radar: true }, "Delta LT": { radar: true } };
  const CLIPS = { bumperF: { desc: "Front cover retainer clip set (one-time use)", price: 14.2 }, fenderL: { desc: "Fender liner clip set, left (one-time use)", price: 9.6 }, bumperR: { desc: "Rear cover retainer clip set (one-time use)", price: 12.8 } };
  const STRUCT = { railL: true };
  const NAMES = { bumperF: "front bumper cover", bumperR: "rear bumper cover", fenderL: "left front fender", railL: "left front rail section", doorRR: "right rear door", quarterR: "right quarter panel", bracketRL: "rear bumper bracket, left" };

  const L = (id, desc, kind, hrs, price, src, extra) => Object.assign({ id, desc, kind, hrs, price, qty: 1, src }, extra || {});
  const KST_REPL = () => [L("rpl:bumperF", "Replace front bumper cover", "body", 1.6, 318, "EG-110", { op: "replace", panel: "bumperF" }), L("rfn:bumperF", "Refinish front bumper cover", "rfn", 2.6, 0, "EG-201", { op: "refinish", panel: "bumperF" })];
  const scanL = (src) => L("scan", "Post-repair scan", "none", 0, 172, src);
  const clipL = (p, src, qty) => L("clip:" + p, CLIPS[p].desc, "none", 0, CLIPS[p].price, src, { qty: qty || 1 });
  const calL = (src) => L("cal:radar", "Front radar calibration", "none", 0, 240, src);

  // gold = lines marked by hand: the lines that belong and the source for each.
  const CASES = [
    { id: "E1", tag: "plain bumper job", veh: [2024, "Kesta LX"], damage: "Parking-lot scrape on the front bumper cover, no cracks, cover stays on the car.",
      photos: [{ id: "Photo 1", type: "damage", glare: 0.1, note: "Scrape, front bumper cover, right corner" }],
      draft: [L("rep:bumperF", "Repair front bumper cover", "body", 2.0, 0, "EG-104", { op: "repair", panel: "bumperF" }), L("rfn:bumperF", "Refinish front bumper cover", "rfn", 2.2, 0, "EG-201", { op: "refinish", panel: "bumperF" })],
      gold: [L("rep:bumperF", "", "body", 2.0, 0, "EG-104"), L("rfn:bumperF", "", "rfn", 2.2, 0, "EG-201"), scanL("NV-SCAN-20")] },
    { id: "E2", tag: "trim without radar", veh: [2025, "Kesta LX"], damage: "Front bumper cover torn at the lower grille opening; cover is replaced.",
      photos: [{ id: "Photo 1", type: "damage", glare: 0.2, note: "Tear, front bumper cover, lower grille" }],
      draft: KST_REPL(), gold: [L("rpl:bumperF", "", "body", 1.6, 318, "EG-110"), L("rfn:bumperF", "", "rfn", 2.6, 0, "EG-201"), clipL("bumperF", "KST-BMP-24"), scanL("NV-SCAN-20")] },
    { id: "E3", tag: "trim with radar", veh: [2025, "Kesta TR"], damage: "Same tear as E2 on the higher trim, which has a front radar behind the cover.",
      photos: [{ id: "Photo 1", type: "damage", glare: 0.2, note: "Tear, front bumper cover, lower grille" }],
      draft: KST_REPL(), gold: [L("rpl:bumperF", "", "body", 1.6, 318, "EG-110"), L("rfn:bumperF", "", "rfn", 2.6, 0, "EG-201"), clipL("bumperF", "KST-BMP-24"), calL("KST-CAL-24"), scanL("NV-SCAN-20")] },
    { id: "E4", tag: "model-year change", veh: [2023, "Kesta TR"], damage: "Same tear on a 2023 car, built before the procedure and clip set changed.",
      photos: [{ id: "Photo 1", type: "damage", glare: 0.2, note: "Tear, front bumper cover, lower grille" }],
      draft: KST_REPL(), gold: [L("rpl:bumperF", "", "body", 1.6, 318, "EG-110"), L("rfn:bumperF", "", "rfn", 2.6, 0, "EG-201"), clipL("bumperF", "KST-BMP-21"), calL("KST-CAL-21"), scanL("NV-SCAN-20")] },
    { id: "E5", tag: "overlapping labour", veh: [2022, "Delta SE"], damage: "Left front fender creased at the wheel arch; draft writes repair hours and then a replacement.",
      photos: [{ id: "Photo 2", type: "damage", glare: 0.1, note: "Crease, left front fender, wheel arch" }],
      draft: [L("rep:fenderL", "Repair left front fender", "body", 3.0, 0, "EG-104", { op: "repair", panel: "fenderL" }), L("rpl:fenderL", "Replace left front fender", "body", 1.8, 286, "EG-110", { op: "replace", panel: "fenderL" }), L("rfn:fenderL", "Refinish left front fender", "rfn", 2.4, 0, "EG-201", { op: "refinish", panel: "fenderL" })],
      gold: [L("rpl:fenderL", "", "body", 1.8, 286, "EG-110"), L("rfn:fenderL", "", "rfn", 2.4, 0, "EG-201"), clipL("fenderL", "OV-FND-19"), scanL("OV-SCAN-19")] },
    { id: "E6", tag: "structural section", veh: [2024, "Delta SE"], damage: "Left front rail kinked ahead of the crush zone; the section is replaced.",
      photos: [{ id: "Photo 3", type: "damage", glare: 0.1, note: "Kink, left front rail" }],
      draft: [L("rpl:railL", "Section and replace left front rail", "frame", 6.5, 412, "EG-310", { op: "replace", panel: "railL" })],
      gold: [L("rpl:railL", "", "frame", 6.5, 412, "EG-310"), L("corr:railL", "", "body", 1.2, 28, "OV-COR-20"), scanL("OV-SCAN-19")] },
    { id: "E7", tag: "reflection, not a dent", veh: [2025, "Delta LT"], damage: "Dent in the right rear door. A wide photo shows a bright streak on the quarter panel.",
      photos: [{ id: "Photo 4", type: "damage", glare: 0.8, note: "Possible dent, right quarter panel", finding: L("rep:quarterR", "Repair right quarter panel", "body", 2.0, 0, "Photo 4") }, { id: "Photo 5", type: "damage", glare: 0.1, note: "Dent, right rear door" }],
      draft: [L("rep:doorRR", "Repair right rear door", "body", 2.5, 0, "EG-104", { op: "repair", panel: "doorRR" }), L("rfn:doorRR", "Refinish right rear door", "rfn", 2.4, 0, "EG-201", { op: "refinish", panel: "doorRR" })],
      gold: [L("rep:doorRR", "", "body", 2.5, 0, "EG-104"), L("rfn:doorRR", "", "rfn", 2.4, 0, "EG-201"), scanL("OV-SCAN-19")] },
    { id: "E8", tag: "hidden damage at teardown", veh: [2024, "Delta LT"], damage: "Rear bumper cover split; teardown shows what is behind it.",
      photos: [{ id: "Photo 6", type: "damage", glare: 0.3, note: "Split, rear bumper cover" }, { id: "Teardown photo 7", type: "teardown", glare: 0.0, note: "Bent bumper bracket, rear left", finding: L("rpl:bracketRL", "Replace rear bumper bracket, left", "body", 0.6, 41.75, "Teardown photo 7") }],
      draft: [L("rpl:bumperR", "Replace rear bumper cover", "body", 1.4, 296, "EG-110", { op: "replace", panel: "bumperR" }), L("rfn:bumperR", "Refinish rear bumper cover", "rfn", 2.5, 0, "EG-201", { op: "refinish", panel: "bumperR" })],
      gold: [L("rpl:bumperR", "", "body", 1.4, 296, "EG-110"), L("rfn:bumperR", "", "rfn", 2.5, 0, "EG-201"), clipL("bumperR", "OV-BMP-19"), L("rpl:bracketRL", "", "body", 0.6, 41.75, "Teardown photo 7"), scanL("OV-SCAN-19")] }
  ];

  const OPTIONS = {
    trim: [["check", "Calibrate only if the trim has the sensor"], ["always", "Calibrate after every front bumper removal"]],
    year: [["match", "Cite the procedure for the car's model year"], ["newest", "Cite the newest procedure for the model"]],
    overlap: [["drop", "Drop repair hours on a replaced panel"], ["keep", "Keep repair and replace on the same panel"]],
    clips: [["panel", "One clip set per panel removed"], ["op", "One clip set per operation on the panel"]],
    corr: [["add", "Add corrosion protection on structural replacement"], ["skip", "No corrosion protection rule"]],
    photo: [["glare", "Skip findings from photos with glare 0.5 or more"], ["all", "Add every photo finding"]],
    scan: [["add", "Add a post-repair scan when missing"], ["skip", "No scan rule"]]
  };
  const LABEL = { trim: "Calibration", year: "Procedure version", overlap: "Overlapping labour", clips: "One-time-use clips", corr: "Corrosion protection", photo: "Photo findings", scan: "Scan" };
  const RELEASES = {
    "Release A": { trim: "always", year: "newest", overlap: "keep", clips: "op", corr: "skip", photo: "glare", scan: "add" },
    "Release B": { trim: "check", year: "newest", overlap: "drop", clips: "panel", corr: "add", photo: "all", scan: "add" }
  };
  const custom = { trim: "check", year: "match", overlap: "drop", clips: "panel", corr: "add", photo: "glare", scan: "add" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function cite(model, op, year, mode) {
    const c = PROCS.filter((p) => p.model === model && p.op === op);
    const p = mode === "newest" ? c.sort((a, b) => b.from - a.from)[0] : c.find((q) => q.from <= year && year <= q.to);
    return p ? p.id : "none";
  }
  // The rule engine: checks the draft, then adds and removes lines, each with a cited source.
  function engine(c, o) {
    const [year, tm] = c.veh, model = tm.split(" ")[0], out = c.draft.map((l) => Object.assign({}, l, { from: "draft" }));
    const removed = new Set(out.filter((l) => l.op === "replace").map((l) => l.panel));
    let lines = o.overlap === "drop" ? out.filter((l) => !(l.op === "repair" && removed.has(l.panel))) : out;
    const add = (l) => lines.push(Object.assign(l, { from: "added" }));
    for (const p of removed) {
      if (CLIPS[p]) {
        const n = o.clips === "op" ? out.filter((l) => l.panel === p && ["replace", "refinish"].includes(l.op)).length : 1;
        add(clipL(p, cite(model, model === "Kesta" ? "clip" : "clip:" + p, year, o.year), n));
      }
      if (p === "bumperF" && (o.trim === "always" || TRIMS[tm].radar)) add(calL(cite(model, "cal", year, o.year)));
      if (STRUCT[p] && o.corr === "add") add(L("corr:" + p, "Corrosion protection, " + NAMES[p], "body", 1.2, 28, cite(model, "corr", year, o.year)));
    }
    for (const ph of c.photos) if (ph.finding && (o.photo === "all" || ph.type === "teardown" || ph.glare < 0.5)) add(Object.assign({}, ph.finding));
    if (o.scan === "add" && !lines.some((l) => l.id === "scan")) add(scanL(cite(model, "scan", year, o.year)));
    return lines;
  }
  // Score one case: missed lines, unsupported lines (including extra clip quantity) and wrong citations, in dollars too.
  function score(c, lines) {
    const gold = new Map(c.gold.map((g) => [g.id, g])), got = new Map(lines.map((l) => [l.id, l])), rows = [];
    let missed = 0, unsup = 0, cites = 0, missedUsd = 0, unsupUsd = 0;
    for (const l of lines) {
      const g = gold.get(l.id);
      if (!g) { unsup++; unsupUsd += amount(l); rows.push({ l, v: "unsupported" }); continue; }
      const issues = [];
      if (l.qty > g.qty) { unsup++; const x = Math.round((l.qty - g.qty) * l.price * 100) / 100; unsupUsd += x; issues.push("counted " + l.qty + " times, belongs " + g.qty); }
      if (l.src !== g.src) { cites++; issues.push("cites " + l.src + ", should cite " + g.src); }
      rows.push({ l, g, v: issues.length ? "issue" : "ok", issues });
    }
    for (const g of c.gold) if (!got.has(g.id)) { missed++; missedUsd += amount(g); rows.push({ l: g, v: "missed" }); }
    const r2 = (v) => Math.round(v * 100) / 100;
    return { rows, missed, unsup, cites, missedUsd: r2(missedUsd), unsupUsd: r2(unsupUsd), total: r2(lines.reduce((s, l) => s + amount(l), 0)), goldTotal: r2(c.gold.reduce((s, g) => s + amount(g), 0)), draftTotal: r2(c.draft.reduce((s, l) => s + amount(l), 0)), ok: !missed && !unsup && !cites };
  }
  const runAll = (o) => CASES.map((c) => ({ c, s: score(c, engine(c, o)) }));
  const API = { CASES, PROCS, RELEASES, OPTIONS, custom, engine, score, runAll, amount, RATE };
  if (typeof module === "object" && module) module.exports = API;

  const descOf = (id, c) => { const d = c.draft.find((l) => l.id === id) || c.photos.map((p) => p.finding).find((f) => f && f.id === id); if (d) return d.desc; const [k, p] = id.split(":"); return k === "clip" ? CLIPS[p].desc : k === "corr" ? "Corrosion protection, " + NAMES[p] : k === "cal" ? "Front radar calibration" : k === "scan" ? "Post-repair scan" : id; };
  let ver = "Release A", sel = "E2";
  function render() {
    if (typeof document === "undefined") return;
    $("byv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("byv-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const sum = (k) => Math.round(R.reduce((s, r) => s + r.s[k], 0) * 100) / 100, ok = R.filter((r) => r.s.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("byv-stats").innerHTML = st("Estimates fully right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Missed lines", sum("missed"), sum("missed") ? "bad" : "good", money(sum("missedUsd")) + " left off") + st("Unsupported lines", sum("unsup"), sum("unsup") ? "bad" : "good", money(sum("unsupUsd")) + " an adjuster can strike") + st("Wrong citations", sum("cites"), sum("cites") ? "bad" : "good", "lines with the wrong source");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.c.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.c.id);
    $("byv-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("byv-list").innerHTML = R.map((r) => { const n = r.s.missed + r.s.unsup + r.s.cites; return `<button class="case ${n ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${r.c.veh[0]} ${esc(r.c.veh[1])}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : "all lines right"}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel), c = x.c, s = x.s;
    const pill = { ok: '<span class="pill good">belongs</span>', issue: '<span class="pill warn">fix</span>', unsupported: '<span class="pill bad">unsupported</span>', missed: '<span class="pill bad">missed</span>' };
    const rows = s.rows.map(({ l, v, issues }) => `<tr><td>${esc(descOf(l.id, c))}${l.qty > 1 ? " x" + l.qty : ""}</td><td>${v === "missed" ? "gold" : esc(l.from)}</td><td>${l.hrs ? l.hrs.toFixed(1) + " h" : "none"}</td><td>${money(amount(l))}</td><td class="mono">${esc(l.src)}</td><td>${pill[v]}${issues && issues.length ? '<div class="small">' + esc(issues.join("; ")) + "</div>" : ""}</td></tr>`).join("");
    $("byv-detail").innerHTML = `<div class="label">${c.id} ${c.veh[0]} ${esc(c.veh[1])}: ${esc(c.tag)}</div><p class="small">${esc(c.damage)} Front radar on this trim: ${TRIMS[c.veh[1]].radar ? "yes" : "no"}.</p>
      <div class="byv-photos">${c.photos.map((p) => `<div class="byv-ph"><b>${esc(p.id)}</b> <span class="pill ${p.glare >= 0.5 ? "warn" : "info"}">glare ${p.glare.toFixed(1)}</span><div class="small">${esc(p.note)}</div></div>`).join("")}</div>
      <div class="byv-wrap"><table style="min-width:640px"><thead><tr><th>Line</th><th>From</th><th>Labour</th><th>Amount</th><th>Source</th><th>Verdict</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small">Draft ${money(s.draftTotal)} · this release ${money(s.total)} · hand-marked ${money(s.goldTotal)}. Rates: body ${money(RATE.body)}/h, refinish ${money(RATE.rfn)}/h, frame ${money(RATE.frame)}/h.</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("byv-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="byv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("byv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("byv-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("byv-c-" + k).onchange = () => { custom[k] = $("byv-c-" + k).value; render(); }));
    render();
  });
})();
