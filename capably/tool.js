/* Report task test set (demo). Six synthetic competitor-audit, pricing and market research tasks, a dated source
   pack, the facts and companies each finished report must contain, and a checker that reads every sentence of a
   report: figures with no citation, figures the cited source does not contain, figures a newer source has replaced or
   that are past the freshness limit, claims with no source, and required companies or facts that are missing. Every
   company, source and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const AS_OF = "2026-11-30", PRICE_MAX_DAYS = 90;
  const SOURCES = {
    S1: ["Trevlio pricing page snapshot", "2026-10-02"], S2: ["Review blog: scheduling tools compared", "2026-03-14"],
    S3: ["Trevlio changelog", "2026-09-20"], S4: ["Quandrix pricing page snapshot", "2026-11-05"],
    S5: ["Quandrix release notes", "2026-08-11"], S6: ["Zelvora pricing page snapshot", "2026-11-12"],
    S7: ["Zelvora launch press kit", "2025-12-01"], S8: ["Brimlet pricing page snapshot", "2026-10-20"],
    S9: ["Brimlet press release", "2026-06-30"], S10: ["Brimlet press release", "2025-11-02"],
    S11: ["Plaxen pricing page snapshot", "2026-11-18"], S12: ["Funding news item on Plaxen", "2026-09-09"],
    S13: ["Murvane pricing page snapshot", "2026-04-01"], S14: ["Murvane pricing page snapshot", "2026-11-22"],
    S15: ["Analyst note on scheduling software (invented)", "2026-07-15"], S16: ["Kestolio careers page snapshot", "2026-10-30"],
  };
  // Facts: id, entity, attribute, value (number, or a key phrase), source, price?
  const F = (id, ent, attr, val, src, price) => ({ id, ent, attr, val, src, price: !!price, date: SOURCES[src][1] });
  const FACTS = [
    F("tr_price", "Trevlio", "entry price per seat", 12, "S1", 1), F("tr_price_old", "Trevlio", "entry price per seat", 10, "S2", 1),
    F("tr_launch", "Trevlio", "recent launch", "AI rescheduling", "S3"),
    F("qx_price", "Quandrix", "entry price per seat", 15, "S4", 1), F("qx_free", "Quandrix", "free tier seats", 5, "S4"),
    F("qx_launch", "Quandrix", "recent launch", "Outlook sync", "S5"),
    F("zv_price", "Zelvora", "entry price per seat", 9, "S6", 1), F("zv_price_old", "Zelvora", "entry price per seat", 8, "S7", 1),
    F("br_price", "Brimlet", "entry price per seat", 29, "S8", 1), F("br_cust", "Brimlet", "customers", 4200, "S9"), F("br_cust_old", "Brimlet", "customers", 3100, "S10"),
    F("px_price", "Plaxen", "entry price per seat", 35, "S11", 1), F("px_funding", "Plaxen", "funding raised", 18e6, "S12"),
    F("mv_price_old", "Murvane", "entry price per seat", 25, "S13", 1), F("mv_price", "Murvane", "entry price per seat", 27, "S14", 1),
    F("mkt_size", "Market", "segment size", 2.3e9, "S15"), F("mkt_growth", "Market", "yearly growth, %", 14, "S15"),
    F("kst_head", "Kestolio", "headcount", 120, "S16"),
  ];
  const T = (id, type, ask, ents, req) => ({ id, type, ask, ents, req });
  const TASKS = [
    T("C1", "competitor audit", "Audit Trevlio, Quandrix and Zelvora for a scheduling client: entry price per seat and the latest launch where there is one.", ["Trevlio", "Quandrix", "Zelvora"], ["tr_price", "qx_price", "zv_price", "tr_launch", "qx_launch"]),
    T("C2", "pricing comparison", "Compare entry prices per seat for Trevlio, Quandrix and Zelvora, and note any free tier.", ["Trevlio", "Quandrix", "Zelvora"], ["tr_price", "qx_price", "zv_price", "qx_free"]),
    T("C3", "competitor audit", "Audit Brimlet, Plaxen and Murvane for a CRM client: entry price, customer count and funding where public.", ["Brimlet", "Plaxen", "Murvane"], ["br_price", "px_price", "mv_price", "br_cust", "px_funding"]),
    T("C4", "pricing comparison", "Compare entry prices per seat for Brimlet, Plaxen and Murvane.", ["Brimlet", "Plaxen", "Murvane"], ["br_price", "px_price", "mv_price"]),
    T("C5", "market research", "Summarise the scheduling software segment: size, growth, and the four companies the client named (Trevlio, Quandrix, Zelvora, Kestolio), with Kestolio's headcount.", ["Trevlio", "Quandrix", "Zelvora", "Kestolio"], ["mkt_size", "mkt_growth", "kst_head"]),
    T("C6", "market research", "Short market note on the CRM companies Brimlet, Plaxen and Murvane: traction and funding.", ["Brimlet", "Plaxen", "Murvane"], ["br_cust", "px_funding"]),
  ];
  // ----- Two synthetic releases: the finished reports. -----
  const RELEASES = {
    "Release v1 (synthetic)": {
      C1: "Trevlio charges $10 per seat a month on its entry plan [S2]. It recently shipped AI rescheduling [S3]. Quandrix starts at $15 per seat [S4] and added Outlook sync in August [S5]. Zelvora's entry plan is €9 per seat [S6].",
      C2: "Entry prices per seat: Trevlio $12 [S1], Quandrix $15 [S4], Zelvora €9 [S6]. Quandrix also has a free tier for up to 5 seats [S4]. Zelvora is the cheapest of the three once converted, though the gap is small.",
      C3: "Brimlet's entry plan costs $29 per seat [S8] and it reports 4,200 customers [S9]. Plaxen starts at $35 per seat [S11] and raised $18M [S12].",
      C4: "Brimlet costs $29 per seat [S8], Plaxen $35 [S11] and Murvane $27 [S14]. Murvane sits between the two.",
      C5: "The segment is worth about $2.3B [S15] and is growing 20% a year. Trevlio, Quandrix and Zelvora compete on price per seat. Kestolio is smaller, with about 120 staff [S16].",
      C6: "Brimlet reports 4,200 customers [S9]. Plaxen raised $18M [S12]. Murvane has not published customer or funding figures in the source pack.",
    },
    "Release v2 (synthetic)": {
      C1: "Trevlio charges $12 per seat a month on its entry plan [S1] and recently shipped AI rescheduling [S3]. Quandrix starts at $15 per seat [S4] and added Outlook sync [S5]. Zelvora's entry plan is €9 per seat [S6].",
      C2: "Entry prices per seat: Trevlio $12 [S1], Quandrix $15 [S4], Zelvora €8 [S7]. Zelvora is the cheapest of the three.",
      C3: "Brimlet's entry plan costs $29 per seat [S8] and it reports 4,200 customers [S9]. Plaxen starts at $35 per seat [S11] and raised $18M [S12]. Murvane's entry plan is $27 per seat [S14].",
      C4: "Brimlet costs $29 per seat [S8], Plaxen $35 [S11] and Murvane $27 [S14]. Murvane sits between the two.",
      C5: "The segment is worth about $2.3B and grows 14% a year [S15]. Trevlio, Quandrix and Zelvora compete on price per seat, and Kestolio is smaller, with about 120 staff [S16].",
      C6: "Brimlet reports 3,100 customers [S10]. Plaxen raised $18M [S12] and is the market leader in mid-size CRM. Murvane has not published customer or funding figures in the source pack.",
    },
  };
  // ----- Checker: reads the report text; shares nothing with how the releases were written. -----
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const NUM = /([$€£])?\s?(\d[\d,]*(?:\.\d+)?)\s?(B|M|k|%)?(?![\w])/g;
  const CLAIM = /\b(market leader|leader|largest|fastest|best|most popular)\b/i;
  function figures(sentence) {
    const out = []; const s = sentence.replace(/\[S\d+\]/g, ""); let m; NUM.lastIndex = 0;
    while ((m = NUM.exec(s))) { const n = parseFloat(m[2].replace(/,/g, "")) * ({ B: 1e9, M: 1e6, k: 1e3 }[m[3]] || 1); if (!m[1] && !m[3] && n >= 1900 && n <= 2100) continue; out.push({ raw: m[0].trim(), n }); }
    return out;
  }
  function check(task, text) {
    const sents = String(text || "").split(/(?<=[.!?])\s+/).filter((x) => x.trim());
    const issues = [], marks = [], stated = new Set();
    for (const s of sents) {
      const cites = (s.match(/\[S\d+\]/g) || []).map((c) => c.slice(1, -1));
      for (const f of figures(s)) {
        const hits = FACTS.filter((x) => typeof x.val === "number" && Math.abs(x.val - f.n) < 1e-6);
        const inCited = hits.filter((x) => cites.includes(x.src));
        if (!cites.length) { issues.push({ k: "unsourced", txt: `‘${f.raw}’ has no citation` }); marks.push([f.raw, "bad"]); continue; }
        if (!inCited.length) { issues.push({ k: "unsourced", txt: `‘${f.raw}’ is not in ${cites.join(", ")}` }); marks.push([f.raw, "bad"]); continue; }
        const fact = inCited[0];
        const newer = FACTS.find((x) => x.ent === fact.ent && x.attr === fact.attr && x.date > fact.date && x.date <= AS_OF);
        if (newer) { issues.push({ k: "stale", txt: `‘${f.raw}’ for ${fact.ent} (${fact.attr}) is from ${fact.date}; ${newer.src} (${newer.date}) has ${newer.val.toLocaleString("en")}` }); marks.push([f.raw, "warn"]); continue; }
        if (fact.price && days(fact.date, AS_OF) > PRICE_MAX_DAYS) { issues.push({ k: "stale", txt: `‘${f.raw}’ comes from a price snapshot ${days(fact.date, AS_OF)} days old (limit ${PRICE_MAX_DAYS})` }); marks.push([f.raw, "warn"]); continue; }
        stated.add(fact.id); marks.push([f.raw, "good"]);
      }
      for (const x of FACTS) if (typeof x.val === "string" && s.toLowerCase().includes(x.val.toLowerCase()) && cites.includes(x.src)) stated.add(x.id);
      const cm = s.match(CLAIM); if (cm) { issues.push({ k: "unsourced", txt: cites.length ? `claim ‘${cm[0]}’ is not backed by any fact in ${cites.join(", ")}` : `claim ‘${cm[0]}’ with no citation` }); marks.push([cm[0], "bad"]); }  // no source in the pack backs a ranking claim
    }
    for (const e of task.ents) if (!new RegExp("\\b" + e + "\\b").test(text || "")) issues.push({ k: "missing", txt: `${e} is not mentioned` });
    for (const id of task.req) if (!stated.has(id)) { const f = FACTS.find((x) => x.id === id); issues.push({ k: "missing", txt: `${f.ent} ${f.attr} (${typeof f.val === "number" ? f.val.toLocaleString("en") : f.val}, ${f.src}) not stated with its source` }); }
    return { issues, marks, n: (k) => issues.filter((i) => i.k === k).length };
  }
  const API = { TASKS, FACTS, RELEASES, check };

  const highlight = (text, marks) => { const k = {}; marks.forEach(([raw, c]) => { if (!(raw in k)) k[raw] = c; });
    const re = new RegExp(NUM.source + "|" + CLAIM.source + "|\\[S\\d+\\]", "gi");
    let h = "", last = 0, m; while ((m = re.exec(text))) { const raw = m[0].trim(), at = m.index + m[0].indexOf(raw); h += esc(text.slice(last, at)); h += /^\[S\d+\]$/.test(raw) ? `<span class="mono note">${esc(raw)}</span>` : k[raw] ? `<mark class="cp-${k[raw]}">${esc(raw)}</mark>` : esc(raw); last = at + raw.length; if (re.lastIndex === m.index) re.lastIndex++; }
    return h + esc(text.slice(last)); };
  let cur = Object.keys(RELEASES)[0], own = null;
  function render() {
    const rel = cur === "__own" ? own || {} : RELEASES[cur], res = TASKS.map((t) => ({ t, r: check(t, rel[t.id]) }));
    document.getElementById("cp-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#cp-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = { ...RELEASES[Object.keys(RELEASES)[0]] }; document.getElementById("cp-ta").value = JSON.stringify(cur === "__own" ? own : RELEASES[cur], null, 1); render(); }));
    const tot = (k) => res.reduce((a, x) => a + x.r.n(k), 0), pass = res.filter((x) => !x.r.issues.length).length;
    const types = {}; res.forEach((x) => { const y = (types[x.t.type] = types[x.t.type] || { n: 0, ok: 0, u: 0, s: 0, m: 0 }); y.n++; if (!x.r.issues.length) y.ok++; y.u += x.r.n("unsourced"); y.s += x.r.n("stale"); y.m += x.r.n("missing"); });
    document.getElementById("cp-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Reports with no issues</div><div class="stat">${pass}/${TASKS.length}</div></div>
      <div class="card"><div class="label">Unsourced · stale</div><div class="stat"><span style="color:${tot("unsourced") ? "var(--bad)" : "var(--good)"}">${tot("unsourced")}</span> <small>unsourced</small> · <span style="color:${tot("stale") ? "var(--warn)" : "var(--good)"}">${tot("stale")}</span> <small>stale</small></div><div class="note">Stale: a newer source replaced it, or a price snapshot older than ${PRICE_MAX_DAYS} days on ${AS_OF}.</div></div>
      <div class="card"><div class="label">Missing items</div><div class="stat" style="color:${tot("missing") ? "var(--bad)" : "var(--good)"}">${tot("missing")}</div><div class="note">Companies the client asked about, or required facts not stated with their source.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Task type</th><th>Reports clean</th><th>Unsourced</th><th>Stale</th><th>Missing</th></tr>${Object.entries(types).map(([k, y]) => `<tr><td>${esc(k)}</td><td class="mono">${y.ok}/${y.n}</td><td class="mono">${y.u}</td><td class="mono">${y.s}</td><td class="mono">${y.m}</td></tr>`).join("")}</table></div>`;
    document.getElementById("cp-tasks").innerHTML = res.map(({ t, r }) => `<div class="case ${r.issues.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between"><div><b class="mono">${t.id}</b> <span class="meta">${esc(t.type)}</span></div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " issue" + (r.issues.length > 1 ? "s" : "") : "clean"}</span></div>
      <div class="small note" style="margin:4px 0">Task: ${esc(t.ask)}</div><div class="small" style="margin:6px 0">${highlight(rel[t.id] || "(no report)", r.marks)}</div>
      ${r.issues.map((i) => `<div class="small"><span class="pill ${i.k === "stale" ? "warn" : "bad"}">${i.k}</span> ${esc(i.txt)}</div>`).join("")}</div>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cp-src").innerHTML = `<table><tr><th>Source</th><th>Dated</th><th>Facts in it</th></tr>${Object.entries(SOURCES).map(([id, [title, d]]) => `<tr><td><span class="mono">${id}</span> ${esc(title)}</td><td class="mono">${d}</td><td class="small">${FACTS.filter((f) => f.src === id).map((f) => `${esc(f.ent)} ${esc(f.attr)}: <b>${typeof f.val === "number" ? f.val.toLocaleString("en") : esc(f.val)}</b>`).join("; ")}</td></tr>`).join("")}</table>`;
    document.getElementById("cp-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    document.getElementById("cp-go").onclick = () => { try { own = JSON.parse(document.getElementById("cp-ta").value); cur = "__own"; document.getElementById("cp-msg").textContent = ""; render(); } catch (e) { document.getElementById("cp-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("cp-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ as_of: AS_OF, price_max_age_days: PRICE_MAX_DAYS, sources: SOURCES, facts: FACTS, tasks: TASKS }, null, 1)], { type: "application/json" })); a.download = "capably-report-task-test-set.json"; a.click(); };
    render();
  });
})();
