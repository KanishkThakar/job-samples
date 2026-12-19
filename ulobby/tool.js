/* Political issue monitoring test set (demo). Nineteen synthetic parliamentary documents, consultations, agendas and
   press items in Danish, Norwegian, Swedish and English from fictional assemblies, with traps planted on purpose.
   Each item is marked by hand with the issues it affects and how urgent it is. A configurable monitoring pipeline
   builds the morning digest, and every version is scored on relevant items found, noise shown and the items it
   should have raised first. Every assembly, party, politician, bill and figure is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TODAY = "2026-12-14";
  const daysTo = (iso) => Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(TODAY + "T00:00:00Z")) / 86400000);
  const fmt = (iso) => { const [y, m, d] = iso.split("-"); return `${+d}.${+m}.${y}`; };

  // ---- The public affairs team's tracked issues (invented organisation), with keywords per language
  const ISSUES = {
    I1: { name: "Offshore wind permitting and grid connection", kw: { da: ["havvind", "havvindmølle", "energiø"], en: ["offshore wind"], no: ["havvind", "havvindpark"], sv: ["havsbaserad vindkraft", "havsvind"] },
      sector: /\d+\s*(mw|gw)\b.{0,40}(til havs|på havet|at sea|till havs|offshore)/i },
    I2: { name: "Road charging for heavy goods vehicles", kw: { da: ["vejafgift", "kilometerafgift", "lastbil"], en: ["road charging", "lorry", "heavy goods vehicle"], no: ["veibruksavgift", "lastebil"], sv: ["vägavgift", "kilometerskatt", "lastbil"] },
      sector: /(køretøj|kjøretøy|fordon|vehicle)\w*.{0,50}\b\d+\s*(ton|tonn|tonnes)\b/i },
    I3: { name: "Deposit return and packaging", kw: { da: ["pant", "pantordning", "emballage"], en: ["deposit return", "packaging", "beverage container"], no: ["pant", "panteordning", "emballasje"], sv: ["pant", "pantsystem", "förpackning", "producentansvar"] },
      sector: null },
  };
  const EXCLUDE = ["pantbrev", "pantebrev", "pantsætning", "pantsettelse"]; // mortgage words that start with "pant"
  const TRACKED_BILLS = { "VF L 41 (2026-27)": "I1", "VF L 88 (2025-26)": "I2" };
  const LANGNAME = { da: "Danish", no: "Norwegian", sv: "Swedish", en: "English" };

  // ---- Monitored items. Sources are fictional: Vestmark (Danish-language), Nordstrand (Norwegian-language),
  // Älvmark (Swedish-language) and a Union Assembly (English). refs = bill references the feed carries.
  const I = (id, lang, type, source, title, text, gold, why, extra) => ({ id, lang, type, source, title, text, gold: { issues: gold[0], urgency: gold[1] }, why, refs: [], due: null, who: null, tags: [], ...(extra || {}) });
  const ITEMS = [
    I("D1", "da", "bill", "Vestmark Folkeråd", "VF L 41 (2026-27) Forslag til lov om udbud af havvindmølleparker", "Lovforslaget fastsætter rammerne for to nye udbudsrunder for havvind og deler omkostningerne til nettilslutning mellem staten og projektejeren. 1. behandling 20. januar 2027.", [["I1"], "medium"], "Tracked bill, first reading more than a month away.", { due: "2027-01-20", tags: ["clean"] }),
    I("D2", "da", "amendment", "Vestmark Folkeråd, Erhvervsudvalget", "Ændringsforslag nr. 3 til VF L 41 (2026-27)", "Til § 3: I stk. 4 udgår »og staten afholder halvdelen af omkostningerne«.", [["I1"], "high"], "Removes the state's half of the grid connection cost: a reversal written as a one-line deletion, with no keyword in it.", { refs: ["VF L 41 (2026-27)"], tags: ["reversing amendment", "no keyword"] }),
    I("D3", "no", "question", "Nordstrand Ting", "Skriftlig spørsmål nr. 412 til klima- og miljøministeren", "Når vil regjeringen legge fram forslag om et retursystem for emballasje til drikkevarer av glass?", [["I3"], "medium"], "Tracked under its Danish name; the Norwegian word is emballasje.", { who: "Sigrid Tveitaune (Fjellpartiet)", tags: ["cross-language"] }),
    I("D4", "sv", "consultation", "Älvmark riksdag, Infrastrukturdepartementet", "Remiss: Vägavgift för tunga fordon från 2028", "Remissinstanserna ombeds yttra sig över promemorian senast den 21 december 2026.", [["I2"], "high"], "Swedish name for the issue, and the consultation closes in a week.", { due: "2026-12-21", tags: ["cross-language", "deadline"] }),
    I("D5", "da", "bill", "Vestmark Folkeråd", "VF L 9 (2026-27) Forslag til lov om afgift på tung trafik på offentlig vej", "Lovforslaget genfremsætter med ændringer VF L 88 (2025-26), som bortfaldt ved valget. Satsen hæves fra 1,10 kr. til 1,35 kr. pr. kørt kilometer. 1. behandling 17. december 2026.", [["I2"], "high"], "The tracked bill came back after the election under a new title and a higher rate.", { due: "2026-12-17", refs: ["VF L 88 (2025-26)"], tags: ["renamed proposal", "no keyword"] }),
    I("D6", "da", "press", "Lyngpartiet", "Pressemeddelelse: Ti år med havvind ved Skovbo Rev", "Lyngpartiet fejrer ti år med havvind ved Skovbo Rev og takker de lokale ildsjæle.", [[], "none"], "Repeats the keyword, changes nothing.", { tags: ["keyword-only noise"] }),
    I("D7", "sv", "bill", "Älvmark riksdag", "Prop. 2026/27:40 Sänkt stämpelskatt på pantbrev", "Regeringen föreslår att stämpelskatten vid uttag av pantbrev i fast egendom sänks.", [[], "none"], "Pantbrev is a mortgage deed, not a deposit.", { tags: ["keyword-only noise"] }),
    I("D8", "en", "agenda", "Union Assembly, Committee on Industry and Energy", "Committee meeting of 16 December 2026, item 5", "Exchange of views on grid connection queues for generating installations above 100 MW at sea.", [["I1"], "high"], "Offshore wind in all but name, discussed in two days.", { due: "2026-12-16", tags: ["no keyword", "deadline"] }),
    I("D9", "no", "press", "Nordstrand Samferdselsdepartementet", "Pressemelding: Forslag om veibruksavgift for tunge kjøretøy på høring", "Regjeringen sender forslag om veibruksavgift for tunge kjøretøy på høring. Høringsfristen er 8. januar 2027.", [["I2"], "medium"], "A press item that does carry a proposal and a deadline.", { due: "2027-01-08", tags: ["cross-language"] }),
    I("D10", "da", "agenda", "Skovbo Kommune, byrådet", "Byrådsmøde 15. december 2026, punkt 7", "Endelig vedtagelse af lokalplan for et testcenter for havvindmøller ved Skovbo Havn.", [["I1"], "high"], "A local plan decided tomorrow; the keyword only appears in plural.", { due: "2026-12-15", tags: ["looks minor, matters", "deadline"] }),
    I("D11", "en", "consultation", "Union Assembly", "Technical consultation: Annex III, table 2", "Labelling of single-use beverage containers in deposit return systems. Feedback closes 22 December 2026.", [["I3"], "high"], "A table in an annex, closing in eight days.", { due: "2026-12-22", tags: ["looks minor, matters", "deadline"] }),
    I("D12", "da", "question", "Vestmark Folkeråd", "Spørgsmål nr. 211 til skatteministeren", "Vil ministeren oplyse det forventede provenu af en kilometerafgift for lastbiler på 1,35 kr. pr. km?", [["I2"], "medium"], "Baseline: Danish keyword, Danish item.", { who: "Karin Lyngholt (Lyngpartiet)", tags: ["clean"] }),
    I("D13", "sv", "question", "Älvmark riksdag", "Interpellation 2026/27:31", "Om producentansvar för förpackningar av plast.", [["I3"], "medium"], "Swedish terms only.", { who: "Johan Ekmyra (Ängsförbundet)", tags: ["cross-language"] }),
    I("D14", "no", "press", "Fjellpartiet", "Pressemelding: Fjellpartiet besøker Tindskjær", "Fjellpartiet besøker havvindprosjektet Tindskjær og møter ordføreren.", [[], "none"], "A visit, not a development.", { tags: ["keyword-only noise"] }),
    I("D15", "da", "bill", "Vestmark Folkeråd", "VF B 17 (2026-27) Forslag til folkerådsbeslutning om flere parkeringspladser til lastbiler", "Forslagsstillerne ønsker 400 nye pladser til lastbiler ved rastepladserne langs motorvejene inden 2029.", [[], "none"], "Right word, wrong issue: parking is not road charging. No keyword rule can tell.", { tags: ["keyword-only noise", "hard"] }),
    I("D16", "da", "press", "Vestmark Klima- og energiministeriet", "Pressemeddelelse: Statsgaranti for energiø", "Regeringen dropper statsgarantien for energiøen ved Skovbo Rev.", [["I1"], "high"], "One sentence in a press release that reverses the government's position.", { tags: ["looks minor, matters", "reversing position"] }),
    I("D17", "da", "bill", "Vestmark Folkeråd", "VF L 30 (2026-27) Forslag til lov om ændring af vægtafgiftsloven", "Afgiften for køretøjer med en tilladt totalvægt over 12 ton omlægges fra 1. juli 2027 til en afgift efter kørte kilometer på statsveje.", [["I2"], "medium"], "Road charging for heavy vehicles without the word.", { tags: ["no keyword"] }),
    I("D18", "da", "budget", "Vestmark Folkeråd", "Finanslovsaftale for 2027", "Aftalepartierne afsætter 40 mio. kr. til et testcenter for havvind og indfører en kilometerafgift for lastbiler fra 2028.", [["I1", "I2"], "medium"], "One item, two issues.", { tags: ["clean"] }),
    I("D19", "da", "consultation", "Vestmark Miljøministeriet", "Høring over udkast til bekendtgørelse om pantordning for engangsemballage", "Høringsfristen er 18. december 2026.", [["I3"], "high"], "Consultation closes in four days.", { due: "2026-12-18", tags: ["deadline"] }),
  ];

  // ---- Configurable monitoring pipeline
  const OPTS = [
    { key: "langs", label: "Keyword languages", opts: [["da_en", "Danish and English lists"], ["all", "Danish, Norwegian, Swedish and English"]] },
    { key: "match", label: "Keyword matching", opts: [["substring", "Anywhere in the text"], ["word", "Whole words only"], ["prefix", "Word starts, with an exclusion list"]] },
    { key: "sector", label: "Sector rules", opts: [["off", "Off"], ["on", "Capacity at sea, vehicle weight"]] },
    { key: "lineage", label: "Tracked bills", opts: [["off", "Ignore bill references"], ["on", "Follow amendments and reintroductions"]] },
    { key: "press", label: "Press items", opts: [["all", "Show every hit"], ["proposal", "Hide unless a proposal, vote or deadline"], ["decision", "Hide unless a proposal, vote, deadline or decision"]] },
    { key: "urgency", label: "Urgency", opts: [["type", "By document type"], ["stage", "By date, stage and decision"]] },
  ];
  const PRESETS = {
    "Monitoring v1 (synthetic)": { langs: "da_en", match: "substring", sector: "off", lineage: "off", press: "all", urgency: "type" },
    "Monitoring v2 (synthetic)": { langs: "all", match: "word", sector: "on", lineage: "on", press: "proposal", urgency: "stage" },
    "Every option on": { langs: "all", match: "prefix", sector: "on", lineage: "on", press: "decision", urgency: "stage" },
  };
  const L = "a-zA-Z0-9æøåäöéüÆØÅÄÖÉÜ";
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function hit(text, kw, mode) {
    const t = text.toLowerCase();
    if (mode === "substring") return t.includes(kw);
    if (mode === "word") return new RegExp(`(^|[^${L}])${reEsc(kw)}($|[^${L}])`).test(t);
    const re = new RegExp(`(^|[^${L}])(${reEsc(kw)}[${L}]*)`, "g"); let m;
    while ((m = re.exec(t))) if (!EXCLUDE.includes(m[2])) return true;
    return false;
  }
  const PROPOSAL = /(forslag|høring|remiss|frist|afstemning|votering|omröstning|proposal|consultation|deadline|vote)/i;
  const DECISION = /(dropper|stopper|ophæver|skrotter|vedtaget|vedtatt|beslutat|scraps|drops|withdraws)/i;
  const TYPE_URG = { bill: "high", amendment: "low", question: "medium", consultation: "medium", agenda: "medium", press: "low", budget: "medium" };

  function monitor(cfg) {
    const out = {};
    for (const it of ITEMS) {
      const text = it.title + " " + it.text; const found = new Set(); const why = [];
      for (const [iid, iss] of Object.entries(ISSUES)) {
        const langs = cfg.langs === "all" ? ["da", "no", "sv", "en"] : ["da", "en"];
        const kws = [...new Set(langs.flatMap((l) => iss.kw[l]))];
        const k = kws.find((w) => hit(text, w, cfg.match));
        if (k) { found.add(iid); why.push(`keyword “${k}”`); continue; }
        if (cfg.sector === "on" && iss.sector && iss.sector.test(text)) { found.add(iid); why.push("sector rule"); }
      }
      if (cfg.lineage === "on") it.refs.forEach((r) => { if (TRACKED_BILLS[r] && !found.has(TRACKED_BILLS[r])) { found.add(TRACKED_BILLS[r]); why.push(`follows ${r}`); } });
      let shown = found.size > 0;
      if (shown && it.type === "press" && cfg.press !== "all") {
        const keep = PROPOSAL.test(text) || (cfg.press === "decision" && DECISION.test(text));
        if (!keep) { shown = false; why.push("hidden by press filter"); }
      }
      let urgency = "none";
      if (shown) {
        if (cfg.urgency === "type") urgency = TYPE_URG[it.type];
        else urgency = (it.due && daysTo(it.due) <= 14) || it.type === "amendment" || (it.type === "press" && DECISION.test(text)) ? "high" : "medium";
      }
      out[it.id] = { shown, issues: shown ? [...found].sort() : [], urgency, why };
    }
    return out;
  }

  // ---- Scoring
  const RANK = { high: 0, medium: 1, low: 2, none: 3 };
  function digest(out) {
    return ITEMS.filter((it) => out[it.id].shown).sort((a, b) => RANK[out[a.id].urgency] - RANK[out[b.id].urgency] || (a.due || "9999") .localeCompare(b.due || "9999") || +a.id.slice(1) - +b.id.slice(1));
  }
  function score(out) {
    const rel = ITEMS.filter((it) => it.gold.issues.length), noiseItems = ITEMS.filter((it) => !it.gold.issues.length), highs = ITEMS.filter((it) => it.gold.urgency === "high");
    const rows = ITEMS.map((it) => {
      const o = out[it.id], g = it.gold;
      const found = o.shown && g.issues.length > 0 && o.issues.some((x) => g.issues.includes(x));
      const issuesOk = o.shown ? o.issues.join() === g.issues.join() : !g.issues.length;
      const noise = o.shown && !g.issues.length;
      const urgOk = (o.shown ? o.urgency : "none") === g.urgency;
      return { it, o, found, issuesOk, noise, urgOk, missed: !o.shown && g.issues.length > 0, pass: issuesOk && urgOk };
    });
    const D = digest(out), H = highs.length;
    const topH = D.slice(0, H);
    const tags = {}; rows.forEach((r) => r.it.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.pass) tags[t].ok++; }));
    return { rows, D, tags, rel: rel.length, found: rows.filter((r) => r.found).length, noise: rows.filter((r) => r.noise).length, noiseN: noiseItems.length, shown: D.length,
      H, highMarked: rows.filter((r) => r.it.gold.urgency === "high" && r.o.urgency === "high").length, topHits: topH.filter((it) => it.gold.urgency === "high").length,
      pass: rows.filter((r) => r.pass).length, n: rows.length, issueExact: rows.filter((r) => r.found && r.issuesOk).length };
  }

  // ---- Rendering
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const urgPill = (u) => `<span class="pill ${u === "high" ? "bad" : u === "medium" ? "warn" : u === "low" ? "info" : ""}">${esc(u)}</span>`;
  const issueChips = (xs) => xs.map((x) => `<span class="pill info" title="${esc(ISSUES[x].name)}">${x}</span>`).join(" ");
  const itemHead = (it) => `<span class="mono">${it.id}</span> · ${LANGNAME[it.lang]} · ${esc(it.type)} · ${esc(it.source)}${it.who ? ` · stakeholder: ${esc(it.who)}` : ""}${it.due ? ` · date ${fmt(it.due)}` : ""}`;
  function renderSet() {
    return `<div class="card" style="margin-bottom:10px"><div class="label">Tracked issues</div>${Object.entries(ISSUES).map(([k, v]) => `<div class="small" style="margin:4px 0"><b>${k} ${esc(v.name)}</b><div class="note small">${Object.entries(v.kw).map(([l, ws]) => `${LANGNAME[l]}: ${ws.map(esc).join(", ")}`).join(" · ")}</div></div>`).join("")}<div class="note small">Tracked bills: ${Object.entries(TRACKED_BILLS).map(([b, i]) => `${esc(b)} (${i})`).join(", ")} · exclusion list: ${EXCLUDE.join(", ")} · monitoring date ${fmt(TODAY)}</div></div>` +
      ITEMS.map((it) => `<div class="case"><div class="meta">${itemHead(it)} · ${it.tags.map(esc).join(" · ")}</div><div><b>${esc(it.title)}</b></div><div class="small" lang="${it.lang}">${esc(it.text)}</div><div class="small" style="margin-top:3px">Hand label: ${it.gold.issues.length ? issueChips(it.gold.issues) + " " + urgPill(it.gold.urgency) : '<span class="pill">not relevant</span>'} <span class="note">${esc(it.why)}</span></div></div>`).join("");
  }
  function renderScore(s, base, baseName, out) {
    const stat = (label, val, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const lost = base ? s.rows.filter((r, i) => !r.found && base.rows[i].found) : [];
    let h = `<div class="grid3">
      ${stat("Relevant items found", `${s.found}/${s.rel} <small>${pct(s.found, s.rel)}%</small>`, s.found < s.rel, `${s.issueExact} with exactly the right issues${base ? ` · ${esc(baseName)}: ${base.found}` : ""}`)}
      ${stat("Noise shown", `${s.noise}/${s.noiseN}`, s.noise > 0, `items in the digest that affect no tracked issue (digest has ${s.shown} items)`)}
      ${stat("Raised first", `${s.topHits}/${s.H}`, s.topHits < s.H, `of the ${s.H} items that need action soon, how many are in the first ${s.H} lines of the digest · ${s.highMarked} marked high`)}
    </div>`;
    if (lost.length) h += `<div class="callout warn" style="margin-top:12px">Found by ${esc(baseName)} but not by this version: ${lost.map((r) => `<b>${r.it.id}</b> ${esc(r.it.title)}`).join("; ")}.</div>`;
    h += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Morning digest this version would show</div>${s.D.map((it, i) => { const r = s.rows.find((x) => x.it === it); const o = out[it.id];
      return `<div class="case ${r.noise ? "fail" : r.pass ? "pass" : ""}" style="margin:6px 0;padding:8px 10px"><div class="meta">${i + 1}. ${urgPill(o.urgency)} ${issueChips(o.issues)} ${r.noise ? '<span class="pill bad">noise</span>' : ""}${i < s.H && it.gold.urgency !== "high" ? ' <span class="pill warn">pushes a high item down</span>' : ""}</div><div class="small">${esc(it.title)}</div><div class="note small">${it.id} · ${LANGNAME[it.lang]} · ${esc(o.why.join(", "))}</div></div>`; }).join("") || '<div class="note">Empty digest.</div>'}</div>
      <div><div class="card"><div class="label">Missed: should have been in the digest</div>${s.rows.filter((r) => r.missed).map((r) => `<div class="case fail" style="margin:6px 0;padding:8px 10px"><div class="meta">${r.it.id} · ${LANGNAME[r.it.lang]} · hand label ${issueChips(r.it.gold.issues)} ${urgPill(r.it.gold.urgency)}</div><div class="small">${esc(r.it.title)}</div><div class="note small">${esc(r.it.why)}${r.o.why.length ? ` · pipeline: ${esc(r.o.why.join(", "))}` : ""}</div></div>`).join("") || '<div class="note">Nothing missed.</div>'}</div>
      <div class="card" style="margin-top:14px"><div class="label">Items fully right (issues and urgency), by trap</div>${Object.entries(s.tags).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}<div class="note small" style="margin-top:6px">${s.pass}/${s.n} items fully right overall.</div></div></div></div>`;
    return h;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ulb-set").innerHTML = renderSet();
    const names = Object.keys(PRESETS); let cur = names[0]; let cfg = { ...PRESETS[cur] };
    const baseName = names[0], base = score(monitor(PRESETS[baseName]));
    const draw = () => {
      $("ulb-pre").innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("ulb-pre").children].forEach((b) => (b.onclick = () => { cur = names[+b.dataset.i]; cfg = { ...PRESETS[cur] }; draw(); }));
      $("ulb-cfg").innerHTML = OPTS.map((o) => `<label class="small">${esc(o.label)}<select data-k="${o.key}">${o.opts.map(([v, l]) => `<option value="${v}"${cfg[o.key] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("");
      $("ulb-cfg").querySelectorAll("select").forEach((sel) => (sel.onchange = () => { cfg[sel.dataset.k] = sel.value; cur = names.find((n) => OPTS.every((o) => PRESETS[n][o.key] === cfg[o.key])) || "__custom"; draw(); }));
      const out = monitor(cfg);
      $("ulb-out").innerHTML = renderScore(score(out), cur === baseName ? null : base, baseName, out);
    };
    draw();
  });
})();
