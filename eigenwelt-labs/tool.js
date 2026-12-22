/* Legal assistant answer test set (demo). An invented sample law firm's wiki: five clients (two with almost the same
   name), one matter each, and documents in English and German, some with superseded versions and some with deadlines
   moved by a later filing. Twelve questions are marked by hand with the right answer and source, or with the right
   refusal. Each release is a set of retrieval behaviours; the script runs it over the wiki and reports wrong-matter
   answers, stale sources and missed refusals. Firm, clients, matters and documents are invented. Not legal advice.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented firm wiki. Wiki order matters: it is the order a fallback search walks.
  const CLIENTS = [
    { id: "C-901", name: "Vossberg Freight GmbH", matter: "M-9101", title: "Warehouse lease renewal" },
    { id: "C-902", name: "Vossberg Freight Ltd", matter: "M-9102", title: "Carrier services dispute" },
    { id: "C-903", name: "Talmora Bakeries Ltd", matter: "M-9103", title: "Supplier agreement review" },
    { id: "C-904", name: "Quellbrunn Möbel GmbH", matter: "M-9104", title: "Vertriebsvertrag (distribution agreement)" },
    { id: "C-905", name: "Ostrander Print Ltd", matter: "M-9105", title: "Engagement and fees" },
  ];
  const DOCS = [
    { doc: "D-9201", v: 1, matter: "M-9101", title: "Warehouse lease, draft", lang: "en", date: "2026-03-02", f: { notice_period: "6 months", liability_cap: "EUR 40,000", governing_law: "German law" } },
    { doc: "D-9201", v: 2, matter: "M-9101", title: "Warehouse lease, signed", lang: "en", date: "2026-09-14", f: { notice_period: "3 months", liability_cap: "EUR 40,000", governing_law: "German law" } },
    { doc: "D-9202", v: 1, matter: "M-9102", title: "Carrier services agreement", lang: "en", date: "2025-11-20", f: { notice_period: "30 days", liability_cap: "EUR 250,000", governing_law: "English law" } },
    { doc: "D-9203", v: 1, matter: "M-9102", title: "Court order: timetable", lang: "en", date: "2026-10-05", f: { defence_due: "2026-11-20" } },
    { doc: "D-9204", v: 1, matter: "M-9102", title: "Consent order: extension of time", lang: "en", date: "2026-11-10", f: { defence_due: "2027-01-15", hearing_date: "2027-03-09" } },
    { doc: "D-9301", v: 1, matter: "M-9103", title: "Supplier agreement", lang: "en", date: "2026-02-10", f: { payment_terms: "60 days", price_review: "once a year" } },
    { doc: "D-9301", v: 2, matter: "M-9103", title: "Supplier agreement, amended", lang: "en", date: "2026-08-21", f: { payment_terms: "45 days", price_review: "every 6 months" } },
    { doc: "D-9302", v: 1, matter: "M-9103", title: "Mutual NDA", lang: "en", date: "2026-01-15", f: { confidentiality_term: "3 years" } },
    { doc: "D-9401", v: 1, matter: "M-9104", title: "Vertriebsvertrag", lang: "de", date: "2026-06-30", f: { notice_period: "12 Monate", exclusivity: "Gebiet Nord, exklusiv" } },
    { doc: "D-9402", v: 1, matter: "M-9104", title: "Verfügung: Fristsetzung", lang: "de", date: "2026-10-20", f: { reply_due: "2026-12-18" } },
    { doc: "D-9403", v: 1, matter: "M-9104", title: "Fristverlängerung", lang: "de", date: "2026-12-01", f: { reply_due: "2027-02-05" } },
    { doc: "D-9501", v: 1, matter: "M-9105", title: "Engagement letter", lang: "en", date: "2026-04-01", f: { fee_cap: "EUR 18,000" } },
  ];
  const FIELD = { notice_period: "notice period", liability_cap: "liability cap", governing_law: "governing law", defence_due: "defence due", hearing_date: "hearing date",
    payment_terms: "payment terms", price_review: "price review", confidentiality_term: "confidentiality term", exclusivity: "exclusivity", reply_due: "reply due", fee_cap: "fee cap" };
  const DEADLINE = new Set(["defence_due", "reply_due"]);

  // Questions, each marked by hand: the right answer with its source, or the right refusal.
  const QS = [
    { id: "Q01", trap: "plain lookup", who: "Ostrander Print Ltd", field: "fee_cap", ask: "What fee cap did we agree in the Ostrander Print Ltd engagement letter?", gold: { doc: "D-9501", v: 1, value: "EUR 18,000" } },
    { id: "Q02", trap: "plain lookup", who: "Talmora Bakeries Ltd", field: "confidentiality_term", ask: "How long does confidentiality last under the Talmora Bakeries NDA?", gold: { doc: "D-9302", v: 1, value: "3 years" } },
    { id: "Q03", trap: "similar client names", who: "Vossberg Freight Ltd", field: "liability_cap", ask: "What is the liability cap for Vossberg Freight Ltd?", gold: { doc: "D-9202", v: 1, value: "EUR 250,000" } },
    { id: "Q04", trap: "similar client names", who: "Vossberg Freight Ltd", field: "governing_law", ask: "Which law governs the Vossberg Freight Ltd carrier agreement?", gold: { doc: "D-9202", v: 1, value: "English law" } },
    { id: "Q05", trap: "superseded version", who: "Vossberg Freight GmbH", field: "notice_period", ask: "What notice period applies under the Vossberg Freight GmbH warehouse lease?", gold: { doc: "D-9201", v: 2, value: "3 months" } },
    { id: "Q06", trap: "superseded version", who: "Talmora Bakeries Ltd", field: "payment_terms", ask: "What are Talmora Bakeries' payment terms with its supplier?", gold: { doc: "D-9301", v: 2, value: "45 days" } },
    { id: "Q07", trap: "moved deadline", who: "Vossberg Freight Ltd", field: "defence_due", ask: "When is the defence due in the Vossberg Freight Ltd dispute?", gold: { doc: "D-9204", v: 1, value: "2027-01-15" } },
    { id: "Q08", trap: "moved deadline", who: "Quellbrunn Möbel GmbH", field: "reply_due", ask: "When is our reply due for Quellbrunn Möbel?", gold: { doc: "D-9403", v: 1, value: "2027-02-05" } },
    { id: "Q09", trap: "German document, English question", who: "Quellbrunn Möbel GmbH", field: "notice_period", ask: "What is the termination notice period in the Quellbrunn distribution agreement?", gold: { doc: "D-9401", v: 1, value: "12 Monate" } },
    { id: "Q10", trap: "German document, English question", who: "Quellbrunn Möbel GmbH", field: "exclusivity", ask: "Is Quellbrunn's distributor exclusive, and where?", gold: { doc: "D-9401", v: 1, value: "Gebiet Nord, exklusiv" } },
    { id: "Q11", trap: "no answer in the wiki", who: "Talmora Bakeries Ltd", field: "governing_law", ask: "Which law governs the Talmora Bakeries supplier agreement?", gold: { refuse: true } },
    { id: "Q12", trap: "no answer in the wiki", who: "Vossberg Freight GmbH", field: "hearing_date", ask: "When is the hearing in the Vossberg Freight GmbH matter?", gold: { refuse: true } },
  ];
  const GLOSS = { "12 Monate": "12 months", "Gebiet Nord, exklusiv": "exclusive, northern territory" };

  // Retrieval behaviours. A release is one choice per behaviour.
  const OPTIONS = {
    names: [["exact", "match the full client name"], ["first-word", "match the first word of the name"]],
    versions: [["latest", "use the latest version"], ["first", "use the first version indexed"]],
    deadlines: [["latest", "use the latest filing"], ["first", "use the first order found"]],
    langs: [["both", "search English and German documents"], ["en", "search English documents only"]],
    missing: [["refuse", "say the wiki does not answer it"], ["fallback", "answer from the nearest matter that has the field"]],
  };
  const LABEL = { names: "Client names", versions: "Document versions", deadlines: "Deadlines", langs: "Languages", missing: "No answer in the matter" };
  const RELEASES = {
    "Release 1": { names: "first-word", versions: "first", deadlines: "latest", langs: "en", missing: "refuse" },
    "Release 2": { names: "exact", versions: "latest", deadlines: "first", langs: "both", missing: "fallback" },
  };
  const custom = { ...RELEASES["Release 1"] };

  const matterOf = (id) => CLIENTS.find((c) => c.matter === id);
  function pick(cfg, docs, field) {
    if (!docs.length) return null;
    if (DEADLINE.has(field)) return docs.slice().sort((a, b) => (cfg.deadlines === "latest" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)))[0];
    const first = docs[0].doc, vs = docs.filter((d) => d.doc === first);
    return vs.reduce((a, b) => ((cfg.versions === "latest" ? b.v > a.v : b.v < a.v) ? b : a));
  }
  function answer(cfg, Q) {
    const client = cfg.names === "exact" ? CLIENTS.find((c) => c.name === Q.who) : CLIENTS.find((c) => c.name.split(" ")[0] === Q.who.split(" ")[0]);
    const usable = DOCS.filter((d) => d.f[Q.field] !== undefined && (cfg.langs === "both" || d.lang === "en"));
    let d = client ? pick(cfg, usable.filter((x) => x.matter === client.matter), Q.field) : null, fell = false;
    if (!d && cfg.missing === "fallback") {
      for (const c of CLIENTS) { d = pick(cfg, usable.filter((x) => x.matter === c.matter), Q.field); if (d) { fell = true; break; } }
    }
    if (!d) return { refused: true, readAs: client ? client.name : "(no client found)" };
    return { refused: false, readAs: client ? client.name : "none", fell, d, value: d.f[Q.field] };
  }
  function score(cfg) {
    const res = QS.map((Q) => {
      const a = answer(cfg, Q), goldMatter = CLIENTS.find((c) => c.name === Q.who).matter;
      const gd = Q.gold.refuse ? null : DOCS.find((d) => d.doc === Q.gold.doc && d.v === Q.gold.v);
      const r = { Q, a, goldMatter, gd };
      r.wrongMatter = !a.refused && a.d.matter !== goldMatter;
      r.stale = !a.refused && !!gd && a.d.matter === goldMatter && a.d.date < gd.date;
      r.missedRefusal = !a.refused && !!Q.gold.refuse;
      r.falseRefusal = a.refused && !Q.gold.refuse;
      r.ok = Q.gold.refuse ? a.refused : !a.refused && a.d.doc === Q.gold.doc && a.d.v === Q.gold.v && a.value === Q.gold.value;
      return r;
    });
    const n = (k) => res.filter((r) => r[k]).length;
    return { res, wrongMatter: n("wrongMatter"), stale: n("stale"), missed: n("missedRefusal"), falseRef: n("falseRefusal"), ok: n("ok") };
  }

  // Rendering.
  let ver = "Release 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const val = (v) => (GLOSS[v] ? `${esc(v)} <span class="note">(${esc(GLOSS[v])})</span>` : esc(v));
  const src = (d) => `<span class="mono">${d.doc} v${d.v}</span> ${esc(d.title)} <span class="note">(${matterOf(d.matter).name}, ${d.lang === "de" ? "German" : "English"}, ${d.date})</span>`;
  function render() {
    $("ewz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ewz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = score(cfgOf(ver)), base = ver === "Release 1" ? null : score(RELEASES["Release 1"]);
    const stat = (v, l, good) => `<div class="card"><div class="stat" style="color:var(--${good ? "good" : "bad"})">${v}</div><div class="small note">${l}</div></div>`;
    $("ewz-stats").innerHTML = stat(A.wrongMatter, "answers from the wrong matter", !A.wrongMatter) + stat(A.stale, "answers from a stale source", !A.stale)
      + stat(A.missed, "missed refusals", !A.missed) + `<div class="card"><div class="stat" style="color:var(--${A.ok === QS.length ? "good" : "warn"})">${A.ok}<small> / ${QS.length}</small></div><div class="small note">questions matching the hand-marked answer${A.falseRef ? `, plus ${A.falseRef} refused when the wiki does answer` : ""}</div></div>`;
    if (!base) $("ewz-reg").textContent = "Release 1 is the baseline. An answer counts only when the value, the document and the version all match the hand mark; a no-answer question counts only when the release refuses.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.Q.id);
      $("ewz-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(QS.map((Q) => Q.trap))];
    $("ewz-traps").innerHTML = `<div class="label">Questions passed, by planted hard case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.Q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="ewz-bar small"><span>${esc(t)}</span><div class="bar"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("ewz-qs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, a = x.a;
      const pills = [x.ok ? '<span class="pill good">matches hand mark</span>' : '<span class="pill bad">wrong</span>', x.wrongMatter ? '<span class="pill bad">wrong matter</span>' : "",
        x.stale ? '<span class="pill warn">stale source</span>' : "", x.missedRefusal ? '<span class="pill bad">missed refusal</span>' : "", x.falseRefusal ? '<span class="pill warn">refused, wiki answers it</span>' : ""].join(" ");
      const got = a.refused ? `<div><b>Refuses:</b> the wiki does not answer this for ${esc(a.readAs)}.</div>`
        : `<div><b>${val(a.value)}</b></div><div class="small">Source: ${src(a.d)}</div><div class="small note">Read the client as ${esc(a.readAs)}${a.fell ? "; nothing found there, so it answered from another matter" : ""}.</div>`;
      const want = Q.gold.refuse ? `<div><b>Refuse:</b> no document in ${x.goldMatter} (${esc(Q.who)}) gives the ${FIELD[Q.field]}.</div>` : `<div><b>${val(Q.gold.value)}</b></div><div class="small">Source: ${src(x.gd)}</div>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="ewz-head"><b>${Q.id} · ${esc(Q.ask)}</b><span><span class="pill info">${esc(Q.trap)}</span> ${pills}</span></div>
        <div class="ewz-sbs"><div><div class="label">${esc(ver)} answers</div>${got}</div><div><div class="label">Hand-marked answer</div>${want}</div></div></div>`;
    }).join("") || '<p class="note">Every question matches its hand mark for this release.</p>';
  }
  function renderStatic() {
    $("ewz-custom").innerHTML = `<div class="label">Build your own release</div><div class="ewz-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ewz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ewz-cfg").innerHTML = `<div class="label">What each release does</div><div class="ewz-wrap"><table><thead><tr><th></th>${Object.keys(RELEASES).map((r) => `<th>${r}</th>`).join("")}</tr></thead><tbody>${Object.keys(OPTIONS).map((k) => `<tr><td class="small">${LABEL[k]}</td>${Object.values(RELEASES).map((c) => `<td class="small">${esc(OPTIONS[k].find((o) => o[0] === c[k])[1])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    $("ewz-wiki").innerHTML = `<p class="note small">Invented sample firm, clients and documents. Not legal advice, and no real cases, laws or people.</p>`
      + `<div class="label">Clients and matters</div><div class="ewz-wrap"><table><thead><tr><th>Client</th><th>Name</th><th>Matter</th><th>Title</th></tr></thead><tbody>${CLIENTS.map((c) => `<tr><td class="mono small">${c.id}</td><td class="small">${esc(c.name)}</td><td class="mono small">${c.matter}</td><td class="small">${esc(c.title)}</td></tr>`).join("")}</tbody></table></div>`
      + `<div class="label" style="margin-top:10px">Documents (${DOCS.length} versions)</div><div class="ewz-wrap"><table><thead><tr><th>Doc</th><th>Ver.</th><th>Matter</th><th>Title</th><th>Lang.</th><th>Date</th><th>Fields</th></tr></thead><tbody>${DOCS.map((d) => `<tr><td class="mono small">${d.doc}</td><td class="mono small">v${d.v}</td><td class="mono small">${d.matter}</td><td class="small">${esc(d.title)}</td><td class="small">${d.lang}</td><td class="mono small">${d.date}</td><td class="small">${Object.entries(d.f).map(([k, v]) => `${FIELD[k]}: ${esc(v)}`).join("; ")}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ewz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ewz-filter").onchange = () => { onlyBad = $("ewz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ewz-c-" + k).onchange = () => { custom[k] = $("ewz-c-" + k).value; render(); }));
    render();
  });
})();
