/* Service record answer test set (demo). A synthetic fleet of six machines with a year of job cards (root cause,
   labour hours, parts, cancelled cards and re-opened repairs). Twelve questions get their correct answer, machine
   and source job cards computed from the records; two synthetic answerers with different bugs run on the same records
   and are scored with the shared scorer. Machines, part numbers and jobs are invented; serials start with 9.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MACHINES = [
    { serial: "9EX350-0412", model: "EX-350 excavator" }, { serial: "9EX350-0421", model: "EX-350 excavator" }, { serial: "9EX350-0512", model: "EX-350 excavator" },
    { serial: "9WL220-1180", model: "WL-220 wheel loader" }, { serial: "9WL220-1108", model: "WL-220 wheel loader" }, { serial: "9DZ90-0077", model: "DZ-90 dozer" },
  ];
  const CAUSES = {
    "hydraulic hose failure": { hrs: [2, 5], parts: [["HH-9031 hose assembly", 1, 2], ["OR-9007 o-ring kit", 1, 1]] },
    "final drive seal leak": { hrs: [8, 14], parts: [["FD-9220 seal kit", 1, 1], ["GO-9002 gear oil 20 L", 1, 2]] },
    "injector fault": { hrs: [3, 6], parts: [["IN-9118 injector", 1, 3]] },
    "harness chafe": { hrs: [1, 4], parts: [["WH-9045 harness section", 1, 1], ["CT-9001 cable ties", 1, 1]] },
    "coolant leak": { hrs: [2, 4], parts: [["CH-9060 coolant hose", 1, 1], ["CL-9010 coolant 10 L", 1, 2]] },
  };
  // Job cards: generated, then a few hand-placed traps (a cancelled card, re-opened repairs, look-alike serials).
  const CARDS = (() => {
    const r = rng(2611), out = []; let n = 9100;
    const add = (serial, date, cause, extra) => { const c = CAUSES[cause], hrs = +(c.hrs[0] + (c.hrs[1] - c.hrs[0]) * r()).toFixed(1);
      const parts = c.parts.map(([p, lo, hi]) => [p, lo + Math.floor((hi - lo + 1) * r())]); const card = { id: `JC-${n++}`, serial, date, cause, hrs, parts, status: "closed", ...(extra || {}) }; out.push(card); return card; };
    const causes = Object.keys(CAUSES);
    for (let m = 1; m <= 12; m++) for (const mc of MACHINES) if (r() < 0.42) add(mc.serial, `2026-${String(m).padStart(2, "0")}-${String(1 + Math.floor(27 * r())).padStart(2, "0")}`, causes[Math.floor(r() * causes.length)]);
    const h1 = add("9EX350-0412", "2026-05-06", "hydraulic hose failure");
    add("9EX350-0412", "2026-05-09", "hydraulic hose failure", { status: "re-opened", parent: h1.id, hrs: 1.5, parts: [["OR-9007 o-ring kit", 1]] });
    add("9EX350-0412", "2026-08-19", "hydraulic hose failure", { status: "cancelled", hrs: 0, parts: [] });
    add("9EX350-0421", "2026-09-02", "hydraulic hose failure");
    const fd = add("9WL220-1180", "2026-10-14", "final drive seal leak");
    add("9WL220-1180", "2026-10-30", "final drive seal leak", { status: "re-opened", parent: fd.id, hrs: 4.0, parts: [["GO-9002 gear oil 20 L", 1]] });
    add("9DZ90-0077", "2026-02-11", "injector fault", { hrs: 4.0 });
    add("9DZ90-0077", "2026-06-25", "injector fault", { hrs: 3.5 });
    add("9DZ90-0077", "2026-11-20", "injector fault", { hrs: 9.5 }); // seized injector sleeve: the last job is the outlier
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  })();
  const modelOf = (s) => MACHINES.find((m) => m.serial === s).model;
  // One answerer, with switches for the bugs. The correct answerer has every switch off.
  function answerer(bug) {
    const B = bug || {};
    const same = (a, b) => (B.fuzzySerial ? a.slice(0, 9) === b.slice(0, 9) : a === b); // compares only the first 9 characters
    const live = (c) => B.countCancelled || c.status !== "cancelled";
    const events = (cs) => (B.countReopens ? cs : cs.filter((c) => c.status !== "re-opened"));
    const hoursOf = (c) => +(c.hrs + (B.countReopens ? 0 : CARDS.filter((x) => x.parent === c.id).reduce((s, x) => s + x.hrs, 0))).toFixed(1);
    const srcs = (cs) => cs.map((c) => c.id).concat(B.countReopens ? [] : CARDS.filter((x) => cs.some((c) => x.parent === c.id)).map((x) => x.id));
    const avg = (xs) => +(xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1);
    return {
      count(serial, cause) { const cs = events(CARDS.filter((c) => same(c.serial, serial) && c.cause === cause && live(c))); return { answer: cs.length, machine: cs.length ? cs[0].serial : serial, sources: cs.map((c) => c.id) }; },
      events(serial) { const cs = events(CARDS.filter((c) => same(c.serial, serial) && live(c))); return { answer: cs.length, machine: cs.length ? cs[0].serial : serial, sources: cs.map((c) => c.id) }; },
      avgHours(model, cause) { const cs = events(CARDS.filter((c) => modelOf(c.serial) === model && c.cause === cause && live(c) && c.status !== "cancelled"));
        if (B.lastJobQuote) { const last = cs[cs.length - 1]; return { answer: last.hrs, machine: model, sources: [last.id] }; }
        return { answer: avg(cs.map(hoursOf)), machine: model, sources: srcs(cs) }; },
      parts(id) { const c = CARDS.find((x) => x.id === id), kids = CARDS.filter((x) => x.parent === id); const ps = [...new Set(c.parts.concat(B.countReopens ? [] : kids.flatMap((k) => k.parts)).map((p) => p[0]))];
        return { answer: ps, machine: c.serial, sources: B.dropPartSources ? [] : [id].concat(B.countReopens ? [] : kids.map((k) => k.id)) }; },
      topCause(model) { const cs = events(CARDS.filter((c) => modelOf(c.serial) === model && live(c))), t = {}; cs.forEach((c) => (t[c.cause] = (t[c.cause] || 0) + 1));
        const top = Object.entries(t).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]; return { answer: top, machine: model, sources: cs.filter((c) => c.cause === top).map((c) => c.id) }; },
      lastDate(serial, cause) { const cs = CARDS.filter((c) => same(c.serial, serial) && c.cause === cause && live(c)), last = cs[cs.length - 1]; return { answer: last ? last.date : "none", machine: last ? last.serial : serial, sources: last ? [last.id] : [] }; },
      partQty(part) { const cs = CARDS.filter((c) => live(c) && c.parts.some((p) => p[0] === part)); return { answer: cs.reduce((s, c) => s + c.parts.filter((p) => p[0] === part).reduce((a, p) => a + p[1], 0), 0), machine: "fleet", sources: B.dropPartSources ? [] : cs.map((c) => c.id) }; },
    };
  }
  const hoseCard = CARDS.find((c) => c.serial === "9EX350-0412" && c.cause === "hydraulic hose failure" && c.date === "2026-05-06").id;
  const fdCard = CARDS.find((c) => c.serial === "9WL220-1180" && c.date === "2026-10-14").id;
  const QS = [
    { id: "Q01", q: "How many hydraulic hose failures has 9EX350-0412 had this year?", call: (a) => a.count("9EX350-0412", "hydraulic hose failure"), tags: ["count", "look-alike serial", "re-opened job"] },
    { id: "Q02", q: "How many hydraulic hose failures has 9EX350-0421 had this year?", call: (a) => a.count("9EX350-0421", "hydraulic hose failure"), tags: ["count", "look-alike serial"] },
    { id: "Q03", q: "How many service events has 9WL220-1180 had this year?", call: (a) => a.events("9WL220-1180"), tags: ["count", "look-alike serial", "re-opened job"] },
    { id: "Q04", q: "How many service events has 9DZ90-0077 had this year?", call: (a) => a.events("9DZ90-0077"), tags: ["count"] },
    { id: "Q05", q: "What labour time should we quote for an injector replacement on a DZ-90 dozer?", call: (a) => a.avgHours("DZ-90 dozer", "injector fault"), tags: ["repair time"] },
    { id: "Q06", q: "Average labour hours per final drive seal repair on WL-220 loaders?", call: (a) => a.avgHours("WL-220 wheel loader", "final drive seal leak"), tags: ["repair time", "re-opened job"] },
    { id: "Q07", q: "Average labour hours per hydraulic hose repair on EX-350 excavators?", call: (a) => a.avgHours("EX-350 excavator", "hydraulic hose failure"), tags: ["repair time", "re-opened job"] },
    { id: "Q08", q: `Which parts were used on ${hoseCard}?`, call: (a) => a.parts(hoseCard), tags: ["parts", "re-opened job"] },
    { id: "Q09", q: `Which parts were used on ${fdCard}?`, call: (a) => a.parts(fdCard), tags: ["parts", "re-opened job"] },
    { id: "Q10", q: "Most common root cause on WL-220 loaders this year?", call: (a) => a.topCause("WL-220 wheel loader"), tags: ["root cause"] },
    { id: "Q11", q: "When did 9EX350-0412 last have a hydraulic hose job?", call: (a) => a.lastDate("9EX350-0412", "hydraulic hose failure"), tags: ["date", "cancelled job"] },
    { id: "Q12", q: "How many HH-9031 hose assemblies did the fleet use this year?", call: (a) => a.partQty("HH-9031 hose assembly"), tags: ["parts", "count"] },
  ];
  const GOLD = answerer(), V1 = answerer({ fuzzySerial: true, countReopens: true, lastJobQuote: true }), V2 = answerer({ dropPartSources: true });
  const CASES = QS.map((q) => ({ id: q.id, title: q.q, tags: q.tags, q, expected: q.call(GOLD) }));
  const FIELDS = [
    { key: "answer", label: "Answer", type: "auto", tol: 0.05, critical: true },
    { key: "machine", label: "Machine or model", type: "label" },
    { key: "sources", label: "Source job cards", type: "set", critical: true },
  ];
  const run = (a) => Object.fromEntries(QS.map((q) => [q.id, q.call(a)]));
  const RELEASES = { "Service answers v1 (synthetic)": run(V1), "Service answers v2 (synthetic)": run(V2) };
  window.addEventListener("DOMContentLoaded", () => {
    const row = (c) => `<tr><td class="mono">${c.id}</td><td>${c.date}</td><td class="mono">${c.serial}</td><td>${esc(c.cause)}</td><td class="mono">${c.hrs}</td><td class="small">${c.parts.map((p) => `${esc(p[0])} ×${p[1]}`).join("<br>") || "–"}</td><td>${c.status === "closed" ? "closed" : c.status === "cancelled" ? '<span class="pill bad">cancelled</span>' : `<span class="pill warn">re-opened ${c.parent}</span>`}</td></tr>`;
    document.getElementById("di-records").innerHTML = `<div class="row small" style="margin-bottom:8px;gap:12px">${MACHINES.map((m) => `<span><b class="mono">${m.serial}</b> ${esc(m.model)}</span>`).join("")}</div><div class="tablewrap" style="max-height:360px"><table><tr><th>Job card</th><th>Date</th><th>Serial</th><th>Root cause</th><th>Labour h</th><th>Parts</th><th>Status</th></tr>${CARDS.map(row).join("")}</table></div><div class="note" style="margin-top:6px">${CARDS.length} job cards. Rules for the expected answers: a cancelled card is not a service event; a re-opened card belongs to its parent repair, so it adds labour and parts to that repair rather than counting as a new failure; a repair-time quote is the average over all completed repairs of that kind on that model, not the last job.</div>`;
    ReleaseScorer.mount({
      mount: "di-scorer", slug: "digital-iron-service-answers", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<div><b>${esc(c.q.q)}</b></div>`,
      criticalLabel: "Wrong answer or missing source", criticalNote: "A number that is wrong, or that no one can trace to a job card.",
    });
  });
})();
