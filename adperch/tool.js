/* Founder and fund matching test set (demo). Seven invented funds with thesis histories and people who join and leave,
   six invented startup decks with the warm connections each founder can reach, and two co-founder searches, with hard
   cases planted on purpose: a fund whose stated thesis changed after a new partner joined, a deck labelled pre-seed
   whose traction reads like Series A, a warm path through a partner who has left the fund, two funds with names two
   letters apart, a co-founder search where the best skills match is part-time and nine hours away, and plain matches
   that should pass simply. Each case is marked by hand with the right matches, the right path to each fund and the
   reason. Each matching release is a set of behaviours that computes its matches and paths from the records; the
   scorer reports wrong intros, missed fits and stale or wrong paths. Matching is on stated thesis, stage and sector only;
   nothing here is investment advice. Every fund, startup, investor and founder is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nice = (s) => (!s ? "none" : `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`);
  const usd = (n) => "$" + n.toLocaleString("en-US");
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  const TODAY = "2027-01-15", LISTED = "2026-07-01";
  // Demo stage bands from annual recurring revenue (invented for this demo, not a market standard).
  const BANDS = [["pre-seed", 0], ["seed", 150000], ["series A", 1500000]];
  const bandOf = (arr) => BANDS.filter((b) => arr >= b[1]).pop()[0];
  // Invented funds. thesis: dated statements from the fund's own invented site; the one in force on a date applies.
  const FUNDS = [
    { id: "F-QUI", name: "Quillon Peak Partners", site: "quillonpeak.example", thesis: [{ from: "2025-03-01", sectors: ["climate"], stages: ["pre-seed", "seed"] }, { from: "2026-10-01", sectors: ["fintech"], stages: ["series A"], note: "rewritten after Saskia Morrow-Tull joined as a partner" }] },
    { id: "F-HAL", name: "Halvard Seed", site: "halvardseed.example", thesis: [{ from: "2024-01-01", sectors: ["devtools", "fintech"], stages: ["pre-seed", "seed"] }] },
    { id: "F-BRE", name: "Brightmore Ventures", site: "brightmore.example", thesis: [{ from: "2024-06-01", sectors: ["fintech"], stages: ["seed", "series A"] }] },
    { id: "F-BRO", name: "Brightmoor Ventures", site: "brightmoor.example", thesis: [{ from: "2023-09-01", sectors: ["climate"], stages: ["series A"] }] },
    { id: "F-TAM", name: "Tamsel Forge", site: "tamselforge.example", thesis: [{ from: "2024-02-01", sectors: ["devtools"], stages: ["series A"] }] },
    { id: "F-PEL", name: "Pellucid Oak Fund", site: "pellucidoak.example", thesis: [{ from: "2023-01-01", sectors: ["climate"], stages: ["pre-seed", "seed"] }] },
    { id: "F-GAN", name: "Gannet Quay Ventures", site: "gannetquay.example", thesis: [{ from: "2024-04-01", sectors: ["devtools", "climate"], stages: ["seed"] }] },
  ];
  const fundById = Object.fromEntries(FUNDS.map((f) => [f.id, f]));
  // Invented people at funds; "fund" is the name as written on their public profile.
  const PEOPLE = {
    "P-SASKIA": { name: "Saskia Morrow-Tull", hist: [{ fund: "Quillon Peak Partners", title: "partner", from: "2026-10-01", to: null }] },
    "P-JORIN": { name: "Jorin Vasse", hist: [{ fund: "Halvard Seed", title: "partner", from: "2022-05-01", to: "2026-11-15" }, { fund: "Tamsel Forge", title: "partner", from: "2026-11-16", to: null }] },
    "P-OPAL": { name: "Opal Renner", hist: [{ fund: "Halvard Seed", title: "partner", from: "2023-02-01", to: null }] },
    "P-LIO": { name: "Lio Fenn", hist: [{ fund: "Brightmore Ventures", title: "partner", from: "2024-06-01", to: null }] },
    "P-CASS": { name: "Cass Delaine", hist: [{ fund: "Brightmoor Ventures", title: "partner", from: "2023-09-01", to: null }] },
    "P-NOOR": { name: "Noor Ashby", hist: [{ fund: "Brightmoor Ventures", title: "principal", from: "2025-01-06", to: null }] },
    "P-RUTH": { name: "Ruth Okoro", hist: [{ fund: "Tamsel Forge", title: "partner", from: "2024-02-01", to: null }] },
    "P-IMRE": { name: "Imre Stanholt", hist: [{ fund: "Pellucid Oak Fund", title: "partner", from: "2023-01-01", to: null }] },
  };
  const nowAt = (pid) => PEOPLE[pid].hist.find((h) => h.from <= TODAY && (!h.to || h.to >= TODAY)) || null;
  const thesisOn = (f, date) => f.thesis.filter((t) => t.from <= date).pop();
  function lev(a, b) {
    a = a.toLowerCase(); b = b.toLowerCase();
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i].concat(Array(b.length).fill(0)));
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const exactFund = (name) => (FUNDS.find((f) => f.name === name) || {}).id;

  const K = {
    K1: { name: "Arlo Penhallow", skills: ["backend", "ML", "mobile"], commit: "part-time, 10 hours a week", full: false, tz: -8 },
    K2: { name: "Sena Wardell", skills: ["backend", "mobile", "devops"], commit: "full-time", full: true, tz: 0 },
    K3: { name: "Joss Kettering", skills: ["design", "sales"], commit: "full-time", full: true, tz: 1 },
    K4: { name: "Remy Castell", skills: ["backend", "ML", "mobile"], commit: "part-time, evenings", full: false, tz: 1 },
    K5: { name: "Wilf Abernethy", skills: ["sales", "partnerships", "finance"], commit: "full-time", full: true, tz: 2 },
  };
  const tzs = (z) => `UTC${z < 0 ? "-" : "+"}${String(Math.abs(z)).padStart(2, "0")}:00`;
  const CASES = [
    { id: "S1", tag: "changed thesis", kind: "fund", co: "Ferrowind", founder: "Ilsa Marten", sector: "climate", deck: "seed", arr: 300000, traction: "ARR $300,000 from 11 paying sites", paths: [["Dara Lindqvist", "P-IMRE"]] },
    { id: "S2", tag: "mixed stage signals", kind: "fund", co: "Tallyloom", founder: "Ravi Kestrel", sector: "fintech", deck: "pre-seed", arr: 2100000, traction: "ARR $2,100,000, 38 paying business customers", paths: [["Pavel Odum", "P-LIO"], ["Rhoda Fyne", "P-SASKIA"]] },
    { id: "S3", tag: "look-alike fund names", kind: "fund", co: "Ledgerbird", founder: "Esme Calder", sector: "fintech", deck: "seed", arr: 600000, traction: "ARR $600,000 from 52 small firms", paths: [["Yara Pell", "P-CASS"], ["Tobin Reese", "P-OPAL"]] },
    { id: "S4", tag: "departed partner", kind: "fund", co: "Cobbleframe", founder: "Hugo Ansel", sector: "devtools", deck: "pre-seed", arr: 40000, traction: "ARR $40,000 from 9 teams on a paid pilot", paths: [["Nell Ostrander", "P-JORIN"], ["Mika Sorensen", "P-OPAL"]] },
    { id: "S5", tag: "co-founder commitment and location", kind: "cof", co: "Driftcart", founder: "Maya Quell", needs: ["backend", "ML", "mobile"], tz: 1, want: "a full-time technical co-founder within 2 hours of UTC+01:00", cands: ["K1", "K2", "K3", "K4"] },
    { id: "S6", tag: "plain match", kind: "fund", co: "Brindle Labs", founder: "Petra Vos", sector: "devtools", deck: "series A", arr: 2400000, traction: "ARR $2,400,000 from 140 teams", paths: [["Hedda Voss", "P-RUTH"]] },
    { id: "S7", tag: "plain match", kind: "cof", co: "Kelpie Freight", founder: "Ottoline Brask", needs: ["sales", "partnerships"], tz: 1, want: "a full-time commercial co-founder within 2 hours of UTC+01:00", cands: ["K2", "K3", "K5"] },
    { id: "S8", tag: "plain match", kind: "fund", co: "Saltmere Grid", founder: "Quentin Hale", sector: "climate", deck: "series A", arr: 1900000, traction: "ARR $1,900,000 from 6 utility contracts", paths: [["Yara Pell", "P-NOOR"]] },
  ];
  // Hand-set marks: the right matches, the right path to each, and the reason.
  const m = (id, via) => ({ id, via });
  const GOLD = {
    S1: { matches: [m("F-PEL", "P-IMRE"), m("F-GAN", "perchlink")], why: "Climate at seed: Pellucid Oak and Gannet Quay. Quillon Peak's thesis moved to fintech at Series A on 1 Oct 2026, so it no longer fits." },
    S2: { matches: [m("F-BRE", "P-LIO"), m("F-QUI", "P-SASKIA")], why: "The deck says pre-seed, but $2,100,000 ARR is Series A on the demo bands. Fintech at Series A: Brightmore and Quillon Peak (current thesis)." },
    S3: { matches: [m("F-BRE", "perchlink"), m("F-HAL", "P-OPAL")], why: "Fintech at seed: Brightmore and Halvard. Cass Delaine is at Brightmoor, a different fund two letters away, so Brightmore has no warm path: send the PerchLink." },
    S4: { matches: [m("F-HAL", "P-OPAL")], why: "Devtools at pre-seed: Halvard. Jorin Vasse left Halvard on 15 Nov 2026; the warm path goes through Opal Renner." },
    S5: { matches: [m("K2", "mutual yes")], why: "Arlo and Remy match all three skills but are part-time, and Arlo is 9 hours away. Sena is full-time, 1 hour away, and covers backend and mobile." },
    S6: { matches: [m("F-TAM", "P-RUTH")], why: "Devtools at Series A: Tamsel Forge, through its partner Ruth Okoro." },
    S7: { matches: [m("K5", "mutual yes")], why: "Wilf covers both skills, is full-time and is 1 hour away." },
    S8: { matches: [m("F-BRO", "P-NOOR")], why: "Climate at Series A: Brightmoor, through Noor Ashby, a principal there today." },
  };

  // Matching behaviours (invented). Each release picks one option per behaviour.
  const VERSIONS = {
    "Matching release 1": { thesis: "listed", stage: "deck", people: "ever", names: "fuzzy", cof: "skills" },
    "Matching release 2": { thesis: "latest", stage: "traction", people: "partners", names: "fuzzy", cof: "skills_loc" },
  };
  const OPTIONS = {
    thesis: [["listed", "thesis as listed on 1 Jul 2026"], ["latest", "latest thesis on the fund's own site"]],
    stage: [["deck", "stage written on the deck"], ["traction", "stage from traction when they disagree"], ["either", "funds for either stage"]],
    people: [["ever", "anyone who has ever been at the fund"], ["partners", "partners at the fund today"], ["current", "anyone at the fund today"]],
    names: [["fuzzy", "match fund names within 2 letters"], ["site", "match funds by their website"]],
    cof: [["skills", "best skills match"], ["skills_loc", "best skills within 2 hours"], ["all", "best skills within 2 hours, full-time only"]],
  };
  const LABEL = { thesis: "Fund thesis", stage: "Startup stage", people: "Warm paths through", names: "Resolving a person's fund", cof: "Co-founder matching" };
  let custom = Object.assign({}, VERSIONS["Matching release 2"]);

  // Run one matching release over the eight cases.
  function runRelease(c) {
    const out = {};
    CASES.forEach((C) => {
      if (C.kind === "cof") {
        let pool = C.cands.map((id) => Object.assign({ id }, K[id]));
        if (c.cof !== "skills") pool = pool.filter((x) => Math.abs(x.tz - C.tz) <= 2);
        if (c.cof === "all") pool = pool.filter((x) => x.full);
        const sc = (x) => x.skills.filter((s) => C.needs.includes(s)).length, best = Math.max(0, ...pool.map(sc));
        const pick = best > 0 ? pool.filter((x) => sc(x) === best) : [];
        out[C.id] = { matches: pick.map((x) => m(x.id, "mutual yes")), note: `${pool.length} of ${C.cands.length} candidates pass the filters; best skills match ${best} of ${C.needs.length}` };
        return;
      }
      const stages = c.stage === "deck" ? [C.deck] : c.stage === "traction" ? [bandOf(C.arr)] : [...new Set([C.deck, bandOf(C.arr)])];
      const fits = FUNDS.filter((f) => { const t = c.thesis === "listed" ? thesisOn(f, LISTED) : thesisOn(f, TODAY); return t.sectors.includes(C.sector) && t.stages.some((s) => stages.includes(s)); });
      const atFund = (h, f) => (c.names === "fuzzy" ? lev(h.fund, f.name) <= 2 : exactFund(h.fund) === f.id);
      const route = (f) => {
        const hit = C.paths.find(([, pid]) => {
          const P = PEOPLE[pid];
          if (c.people === "ever") return P.hist.some((h) => atFund(h, f));
          const h = nowAt(pid); return !!h && atFund(h, f) && (c.people === "current" || h.title === "partner");
        });
        return hit ? hit[1] : "perchlink";
      };
      out[C.id] = { matches: fits.map((f) => m(f.id, route(f))), note: `stage used: ${stages.join(" or ")}; ${plural(fits.length, "fund fits", "funds fit")} the ${c.thesis === "listed" ? "listed" : "latest"} theses` };
    });
    return out;
  }

  // Scoring against the hand-set marks.
  const nameOf = (id) => (fundById[id] ? fundById[id].name : K[id] ? K[id].name : id);
  const viaText = (C, via) => { if (via === "perchlink") return "PerchLink, no warm path"; if (via === "mutual yes") return "intro when both say yes"; const p = C.paths && C.paths.find((x) => x[1] === via); return PEOPLE[via] ? `${p ? p[0] + " to " : ""}${PEOPLE[via].name}` : String(via); };
  function pathError(C, id, via, gv) {
    if (via === gv || C.kind === "cof") return null;
    const known = C.paths.some((x) => x[1] === via), h = PEOPLE[via] ? nowAt(via) : null, f = fundById[id];
    if (via === "perchlink") return { kind: "missed warm path", note: `${f.name} sent by PerchLink, but ${viaText(C, gv)} is a warm path` };
    if (!PEOPLE[via] || !known) return { kind: "wrong path", note: `${f.name} routed through ${PEOPLE[via] ? PEOPLE[via].name : via}, who no founder here can reach` };
    if (h && exactFund(h.fund) === id) return null; // another person at the fund today is also a valid door
    if (PEOPLE[via].hist.some((x) => exactFund(x.fund) === id)) { const left = PEOPLE[via].hist.find((x) => exactFund(x.fund) === id); return { kind: "stale path", note: `${PEOPLE[via].name} left ${f.name} on ${nice(left.to)}${h ? " and is now at " + h.fund : ""}` }; }
    return { kind: "path through another fund", note: `${PEOPLE[via].name} is at ${h ? h.fund : "no fund"}, not ${f.name}` };
  }
  function scoreRun(run) {
    const res = CASES.map((C) => {
      const g = GOLD[C.id], o = run[C.id] || { matches: [] }, errs = [], om = o.matches || [];
      const gids = g.matches.map((x) => x.id), oids = om.map((x) => x.id);
      om.forEach((x) => { if (!gids.includes(x.id)) errs.push({ kind: "wrong intro", note: `${nameOf(x.id)} does not fit: ${C.kind === "cof" ? "fails the commitment or location need" : "outside its current thesis or stage"}` }); });
      g.matches.forEach((x) => { if (!oids.includes(x.id)) errs.push({ kind: "missed fit", note: `${nameOf(x.id)} fits but is missing` }); });
      om.forEach((x) => { const gx = g.matches.find((y) => y.id === x.id); if (gx) { const e = pathError(C, x.id, x.via, gx.via); if (e) errs.push(e); } });
      return { C, g, o, errs };
    });
    const n = (...k) => res.reduce((a, x) => a + x.errs.filter((e) => k.includes(e.kind)).length, 0);
    return { res, wi: n("wrong intro"), mf: n("missed fit"), sp: n("stale path", "path through another fund", "missed warm path", "wrong path"), passed: res.filter((x) => !x.errs.length).length };
  }

  // Rendering.
  let ver = "Matching release 1", onlyBad = false, pasted = null, pasteErr = "";
  const TAGS = [...new Set(CASES.map((C) => C.tag))];
  const runOf = (v) => (v === "Paste output" ? pasted || {} : runRelease(v === "Custom" ? custom : VERSIONS[v]));
  const exportRun = (run) => JSON.stringify(Object.fromEntries(Object.entries(run).map(([k, v]) => [k, { matches: v.matches }]))).replace(/\]\},"S/g, ']},\n"S');
  const thesisTxt = (t) => `${t.sectors.join(", ")} at ${t.stages.join(", ")}`;
  function caseHtml(C) {
    if (C.kind === "cof") {
      return `<div class="small">${esc(C.founder)} (${esc(C.co)}) wants ${esc(C.want)}. Skills needed: ${esc(C.needs.join(", "))}.</div><div class="tablewrap"><table class="small"><tr><th>Candidate</th><th>Skills</th><th>Commitment</th><th>Time zone</th><th>Skills matched</th></tr>${C.cands.map((id) => { const x = K[id], d = Math.abs(x.tz - C.tz); return `<tr><td>${esc(x.name)}</td><td>${esc(x.skills.join(", "))}</td><td>${x.full ? esc(x.commit) : `<span class="pill warn">${esc(x.commit)}</span>`}</td><td>${tzs(x.tz)}${d > 2 ? ` <span class="pill warn">${d} hours away</span>` : ""}</td><td class="mono">${x.skills.filter((s) => C.needs.includes(s)).length}/${C.needs.length}</td></tr>`; }).join("")}</table></div>`;
    }
    const band = bandOf(C.arr);
    const rows = FUNDS.map((f) => { const t0 = thesisOn(f, LISTED), t1 = thesisOn(f, TODAY), fit = t1.sectors.includes(C.sector) && t1.stages.includes(band); return `<tr><td>${esc(f.name)} <span class="note mono">${esc(f.site)}</span></td><td>${esc(thesisTxt(t1))}${t1 !== t0 ? ` <span class="pill warn">changed ${nice(t1.from)}</span><div class="note">listed: ${esc(thesisTxt(t0))}</div>` : ""}</td><td>${fit ? '<span class="pill good">fits</span>' : ""}</td></tr>`; }).join("");
    const paths = C.paths.map(([who, pid]) => { const P = PEOPLE[pid]; return `<li>${esc(who)} (founder here) knows <b>${esc(P.name)}</b>: ${P.hist.map((h) => `${esc(h.title)} at ${esc(h.fund)} from ${nice(h.from)}${h.to ? " to " + nice(h.to) : " to today"}`).join("; ")}</li>`; }).join("");
    return `<div class="small"><b>${esc(C.co)}</b> (founder ${esc(C.founder)}): ${esc(C.sector)}. Deck says <b>${esc(C.deck)}</b>; traction slide: ‘${esc(C.traction)}’, which is <b>${esc(band)}</b> on the demo bands${band !== C.deck ? ' <span class="pill warn">stage signals disagree</span>' : ""}.</div>
      <details style="margin-top:6px"><summary class="small">Seven fund profiles and which fit on the current thesis</summary><div class="tablewrap"><table class="small"><tr><th>Fund</th><th>Thesis today</th><th></th></tr>${rows}</table></div></details>
      <div class="small" style="margin-top:6px">Warm connections this founder can reach:</div><ul class="small" style="margin:2px 0 0;padding-left:18px">${paths}</ul>`;
  }
  const listHtml = (C, ms) => (ms.length ? `<ul class="small" style="margin:4px 0 0;padding-left:18px">${ms.map((x) => `<li><b>${esc(nameOf(x.id))}</b> <span class="note">via ${esc(viaText(C, x.via))}</span></li>`).join("")}</ul>` : '<div class="small note">no matches</div>');
  function boardHtml(A) {
    const fc = A.res.filter((x) => x.C.kind === "fund");
    const cell = (x, f) => { const g = x.g.matches.some((y) => y.id === f.id), o = (x.o.matches || []).some((y) => y.id === f.id); return g && o ? '<td class="wpz-ok" title="fit, matched">&#10003;</td>' : o ? '<td class="wpz-bad" title="wrong intro">&#10007;</td>' : g ? '<td class="wpz-miss" title="missed fit">?</td>' : "<td></td>"; };
    return `<div class="tablewrap"><table class="small wpz-board"><tr><th></th>${FUNDS.map((f) => `<th title="${esc(f.name)}">${esc(f.name.split(" ")[0])}</th>`).join("")}</tr>${fc.map((x) => `<tr><th>${x.C.id} ${esc(x.C.co)}</th>${FUNDS.map((f) => cell(x, f)).join("")}</tr>`).join("")}</table></div><div class="small note" style="margin-top:4px">&#10003; fit and matched · &#10007; matched but does not fit (wrong intro) · ? fits but missed.</div>`;
  }
  function render() {
    $("wpz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom", "Paste output"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("wpz-custom").style.display = ver === "Custom" ? "" : "none";
    $("wpz-paste").style.display = ver === "Paste output" ? "" : "none";
    $("wpz-perr").textContent = pasteErr;
    const A = scoreRun(runOf(ver)), B = scoreRun(runOf("Matching release 1"));
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("wpz-stats").innerHTML = stat(A.wi, A.wi === 1 ? "wrong intro" : "wrong intros", A.wi) + stat(A.mf, A.mf === 1 ? "missed fit" : "missed fits", A.mf) + stat(A.sp, A.sp === 1 ? "stale or wrong path" : "stale or wrong paths", A.sp)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">cases matched right</div></div>`;
    if (ver === "Matching release 1") $("wpz-reg").textContent = "Matching release 1 is the baseline. A case is right when the matches are exactly the marked ones and every fund is reached through someone at that fund today, or by PerchLink when no one is.";
    else {
      const fixed = A.res.filter((x, i) => !x.errs.length && B.res[i].errs.length).map((x) => x.C.id), broke = A.res.filter((x, i) => x.errs.length && !B.res[i].errs.length).map((x) => x.C.id);
      $("wpz-reg").innerHTML = `Against Matching release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("wpz-tagbars").innerHTML = `<div class="label">Cases matched right, by case type</div>` + TAGS.map((t) => {
      const xs = A.res.filter((x) => x.C.tag === t), ok = xs.filter((x) => !x.errs.length).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:210px">${esc(t)}</span><div class="bar" style="flex:1"><span style="width:${(100 * ok) / xs.length}%;background:var(--${ok === xs.length ? "good" : "bad"})"></span></div><span class="mono">${ok}/${xs.length}</span></div>`;
    }).join("") + `<div class="small note" style="margin-top:8px">Demo stage bands from ARR (invented): pre-seed under ${usd(150000)}, seed under ${usd(1500000)}, Series A from ${usd(1500000)}. Today in this demo: ${nice(TODAY)}.</div>`;
    $("wpz-board").innerHTML = `<div class="label">Fund board for each startup under ${esc(ver)}</div>${boardHtml(A)}`;
    $("wpz-cases").innerHTML = A.res.filter((x) => !onlyBad || x.errs.length).map((x) => {
      const C = x.C, pills = x.errs.length ? [...new Set(x.errs.map((e) => e.kind))].map((k) => `<span class="pill bad">${k}</span>`).join(" ") : '<span class="pill good">right</span>';
      return `<div class="case ${x.errs.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.co)} · ${C.kind === "cof" ? "co-founder search" : "fund matches"}</b><span><span class="pill">${esc(C.tag)}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Records</div>${caseHtml(C)}</div>
        <div><div class="label">${esc(ver)} matches</div>${x.o.note ? `<div class="small note">${esc(x.o.note)}</div>` : ""}${listHtml(C, x.o.matches || [])}
        <div class="label" style="margin-top:10px">Hand-set mark</div>${listHtml(C, x.g.matches)}<div class="small note" style="margin-top:4px">${esc(x.g.why)}</div>
        ${x.errs.length ? `<ul class="small err" style="margin:6px 0 0;padding-left:18px">${x.errs.map((e) => `<li>${e.kind}: ${esc(e.note)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every case is matched right by this release.</p>';
  }
  function renderStatic() {
    $("wpz-custom").innerHTML = `<div class="label">Build your own matching release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="wpz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("wpz-paste").innerHTML = `<div class="label">Paste a matcher's output</div><p class="small note" style="margin:0 0 6px">One entry per case: {"matches": [{"id": fund or candidate id, "via": person id, "perchlink" or "mutual yes"}]}. Fund ids: ${esc(FUNDS.map((f) => f.id).join(", "))}. Candidate ids: ${esc(Object.keys(K).join(", "))}. People: ${esc(Object.keys(PEOPLE).join(", "))}. Prefilled with Matching release 1's output; edit it and press Score.</p><textarea id="wpz-out" spellcheck="false"></textarea><div class="row" style="margin-top:6px;gap:10px"><button class="btn small" id="wpz-go">Score this output</button><span class="err" id="wpz-perr"></span></div>`;
    $("wpz-out").value = exportRun(runRelease(VERSIONS["Matching release 1"]));
  }
  function parseOut() {
    try {
      const o = JSON.parse($("wpz-out").value);
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by case id");
      Object.keys(o).forEach((k) => {
        if (!GOLD[k]) throw new Error(`unknown case ${k}`);
        if (!o[k] || !Array.isArray(o[k].matches)) throw new Error(`${k}: needs a "matches" list`);
        o[k].matches.forEach((x) => {
          if (!x || (!fundById[x.id] && !K[x.id])) throw new Error(`${k}: unknown id ${x && x.id}`);
          if (typeof x.via !== "string") throw new Error(`${k}: each match needs a "via"`);
        });
      });
      pasted = o; pasteErr = "";
    } catch (e) { pasteErr = "Could not read the output: " + e.message; pasted = pasted || {}; }
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("wpz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; if (v === "Paste output" && !pasted) parseOut(); render(); } };
    $("wpz-filter").onchange = () => { onlyBad = $("wpz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("wpz-c-" + k).onchange = () => { custom[k] = $("wpz-c-" + k).value; render(); }));
    $("wpz-go").onclick = () => { parseOut(); render(); };
    render();
  });
})();
