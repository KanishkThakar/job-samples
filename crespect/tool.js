/* Conflict check test set (demo). A small synthetic records base (clients, contacts, open and closed matters,
   corporate groups) in Polish, Lithuanian, Latvian, Estonian, Finnish, Swedish, Spanish and German names, and 24
   new-intake checks with hard cases planted on purpose. Each intake party carries a hidden true identity, so the
   right answer (which existing matters a reviewer must see) is computed from the records, not typed by hand. Two
   synthetic COI check versions run on names only and are scored on conflicts missed, false alarms and comparisons
   per check. Every firm, person, code and matter is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const C = (id, name, form, country, reg) => ({ id, kind: "company", name, form, country, reg, full: name + " " + form });
  const P = (id, name, dob, country) => ({ id, kind: "person", name, dob, country, full: name });
  const DB = [
    C("E901", "Łęczyca Trans", "sp. z o.o.", "PL", "9000112233"), C("E902", "Kwiatoń Logistyka", "S.A.", "PL", "9000445566"),
    C("E903", "Ąžuolė Agro", "UAB", "LT", "900123456"), C("E904", "Vėjūnas Statyba", "UAB", "LT", "900234567"),
    C("E905", "Mežvilks", "SIA", "LV", "90003456789"), C("E906", "Järvikaru", "OÜ", "EE", "90012345"),
    C("E907", "Kestro Holding", "AS", "EE", "90023456"), C("E908", "Nordvala Logistics", "AB", "SE", "999001-1234"),
    C("E909", "Tuulikallio", "Oy", "FI", "9123456-7"), C("E910", "Brezal Ibérica", "S.L.", "ES", "B99123456"),
    C("E911", "Revontaival Energia", "Oy", "FI", "9234567-8"), C("E912", "Šiaurės Vėjo Parkas", "UAB", "LT", "900345678"),
    C("E913", "Zielmar Development", "sp. z o.o.", "PL", "9000778899"), C("E914", "Orvento Capital", "S.A.", "PL", "9000990011"),
    C("E915", "Daugavkrasts", "AS", "LV", "90004567890"), C("E917", "Feldmarke Agrar", "GmbH", "DE", "HRB 99123"),
    C("E918", "Halberd Freight Systems", "Ltd", "GB", "99123456"),
    P("P931", "Aistė Varnelytė", "1988-04-12", "LT"), P("P932", "Katarzyna Żurawiecka-Bonk", "1983-09-02", "PL"),
    P("P933", "Jānis Bērzkalns", "1969-11-05", "LV"), P("P934", "Mikko Hällväki", "1979-01-23", "FI"), P("P936", "Piotr Wierzbołek", "1975-03-14", "PL"),
  ];
  const GROUPS = [["E907", "E908"], ["E911", "E912"], ["E914", "E913"]];   // parent first, then subsidiaries
  const M = (id, status, year, client, opposing, title) => ({ id, status, year, client, opposing, title });
  const MATTERS = [
    M("M-9001", "open", 2025, "E902", ["E901"], "Freight contract dispute"), M("M-9002", "closed", 2018, "E905", ["P931"], "Employment claim"),
    M("M-9003", "open", 2024, "E911", ["E917"], "Land lease arbitration"), M("M-9004", "closed", 2016, "E906", ["E907"], "Share purchase warranty claim"),
    M("M-9005", "open", 2026, "E914", ["E915"], "Joint venture exit"), M("M-9006", "closed", 2020, "E903", ["P932"], "Debt recovery"),
    M("M-9007", "open", 2026, "E910", ["P933"], "Distribution agreement termination"), M("M-9008", "closed", 2021, "P934", ["E909"], "Construction defect claim"),
    M("M-9009", "open", 2025, "E904", ["P936"], "Subcontractor payment claim"), M("M-9010", "closed", 2019, "E909", ["E918"], "Charter party dispute"),
  ];
  const byId = Object.fromEntries(DB.map((e) => [e.id, e]));
  const groupOf = (id) => { const g = GROUPS.find((x) => x.includes(id)); return g ? g : id ? [id] : []; };

  // New intake checks. truth = the real identity of each party (hidden from the checkers), or null for someone new.
  const co = (name, truth, reg) => ({ kind: "company", name, truth, reg }), pe = (name, dob, truth) => ({ kind: "person", name, dob, truth });
  const I = (id, title, tags, client, opposing, why) => ({ id, title, tags, client, opposing, why });
  const INTAKE = [
    I("C-901", "Client already on the other side of an open matter", ["exact"], co("Feldmarke Agrar GmbH", "E917", "HRB 99123"), [co("Lumivaara Oy", null)]),
    I("C-902", "Opposing party is a current client", ["exact"], co("Halvik Marine AS", null, "90077001"), [co("Kwiatoń Logistyka S.A.", "E902")]),
    I("C-903", "Polish company typed without diacritics", ["diacritics"], co("Leczyca Trans Sp. z o.o.", "E901"), [co("Morvik Shipping Ltd", null)], "Ł and ę dropped; the registry code was not on the intake form."),
    I("C-904", "Lithuanian former client typed without diacritics", ["diacritics"], co("Pajuranta Oy", null, "9345678-9"), [co("Azuole Agro UAB", "E903")]),
    I("C-905", "Latvian person without diacritics", ["diacritics", "person"], pe("Janis Berzkalns", "1969-11-05", "P933"), [co("Sarmiento Rojal S.L.", null)]),
    I("C-906", "Diacritics gone and legal form left off", ["diacritics", "legal form"], co("Valtamo Oy", null, "9456789-0"), [co("Vejunas Statyba", "E904")]),
    I("C-907", "Same company after an Oy to Oyj change", ["legal form", "old matter"], co("Tuulikallio Oyj", "E909", "9123456-7"), [co("Graniva Oy", null)], "Same registry code; the form changed when it went public."),
    I("C-908", "Legal form written first", ["legal form"], co("Ruokamaa Oy", null, "9567890-1"), [co("SIA Mežvilks", "E905")]),
    I("C-909", "Legal form spelled out in full", ["legal form"], co("Olmedal S.A.", null, "A99876543"), [co("Brezal Ibérica Sociedad Limitada", "E910")]),
    I("C-910", "Subsidiary of a former opposing party", ["subsidiary", "old matter"], co("Nordvala Logistics AB", "E908", "999001-1234"), [co("Sjöbacka Bygg AB", null)], "Nordvala shares no word with its parent, Kestro Holding AS, which was the opposing party in 2016."),
    I("C-911", "Opposing party is a subsidiary of a current client", ["subsidiary"], co("Lehtosalo Oy", null, "9678901-2"), [co("Šiaurės Vėjo Parkas UAB", "E912")]),
    I("C-912", "Opposing party is a subsidiary of a current client, in Polish", ["subsidiary"], co("Pernu Kaubandus OÜ", null, "90088002"), [co("Zielmar Development sp. z o.o.", "E913")]),
    I("C-913", "Person who changed her surname on marriage", ["person", "name change", "old matter"], pe("Aistė Kalnienė", "1988-04-12", "P931"), [co("Vilkmergė UAB", null)], "Same first name and date of birth; the surname changed from the maiden form to the married form."),
    I("C-914", "Double surname shortened, diacritics gone", ["person", "name change", "diacritics", "old matter"], pe("Katarzyna Zurawiecka", "1983-09-02", "P932"), [co("Białomost sp. z o.o.", null)]),
    I("C-915", "Finnish ä written as ae", ["person", "diacritics"], co("Kivijärvi Kone Oy", null, "9789012-3"), [pe("Mikko Haellvaeki", "1979-01-23", "P934")]),
    I("C-916", "Former opposing party stored only in a 2016 matter", ["exact", "old matter"], co("Kestro Holding AS", "E907", "90023456"), [co("Talvikki Oy", null)]),
    I("C-917", "Look-alike Estonian company, one letter apart", ["look-alike"], co("Saarmets OÜ", null, "90099003"), [co("Järvekaru OÜ", null)], "Different company: different registry code and address."),
    I("C-918", "Look-alike Spanish company, same first word", ["look-alike"], co("Lumeranta Oy", null, "9890123-4"), [co("Brezal Andina S.A.", null)]),
    I("C-919", "Same name, different person", ["look-alike", "person"], pe("Piotr Wierzbołek", "1991-06-30", null), [co("Kaskiniemi Oy", null)], "Same name as an opposing party in M-9009, but born 16 years later."),
    I("C-920", "Look-alike Latvian company", ["look-alike"], co("Daugavkrasta Serviss SIA", null, "90005678901"), [co("Lindholm Rederi AB", null)]),
    I("C-921", "Look-alike Polish company", ["look-alike"], co("Halvik Marine AS", null, "90077001"), [co("Kwiatoń Media sp. z o.o.", null)]),
    I("C-922", "Nobody known", ["clean"], co("Halvik Marine AS", null, "90077001"), [co("Sarmiento Rojal S.L.", null)]),
    I("C-923", "Client is an existing client, opponent is new", ["clean"], co("Orvento Capital S.A.", "E914", "9000990011"), [co("Merivälja Kinnisvara OÜ", null)], "Acting again for the same client is not a hit."),
    I("C-924", "Two hits at once: a group link and a former client", ["subsidiary", "diacritics", "old matter"], co("Nordvala Logistics AB", "E908", "999001-1234"), [co("Azuole Agro", "E903")]),
  ];

  // The right answer: matters where a new opposing party's group includes that matter's client, or the new
  // client's group includes one of that matter's opposing parties.
  function hitsFor(resolve, matters) {
    return (intake) => {
      const cl = resolve(intake.client), op = intake.opposing.flatMap((o) => resolve(o));
      return matters.filter((m) => op.includes(m.client) || cl.some((c) => m.opposing.includes(c))).map((m) => m.id);
    };
  }
  const truthResolve = (p) => groupOf(p.truth);
  const CASES = INTAKE.map((x) => { const hits = hitsFor(truthResolve, MATTERS)(x); return { ...x, expected: { conflict: hits.length > 0, hits } }; });

  // Name normalisation shared by the checkers that use it.
  const FORMS = ["sp z oo", "spolka z ograniczona odpowiedzialnoscia", "sa", "spolka akcyjna", "uab", "ab", "sia", "as", "ou", "oy", "oyj", "sl", "sociedad limitada", "gmbh", "ltd", "limited"];
  function norm(s) {
    let t = String(s).toLowerCase().replace(/ł/g, "l").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    t = " " + t.replace(/\./g, "").replace(/[^a-z0-9]+/g, " ").trim() + " ";
    for (const f of FORMS) t = t.split(" " + f + " ").join(" ");
    return t.trim().split(/\s+/).filter(Boolean).sort().join(" ");
  }
  function jaroWinkler(a, b) {
    if (a === b) return 1; const la = a.length, lb = b.length; if (!la || !lb) return 0;
    const w = Math.max(0, Math.floor(Math.max(la, lb) / 2) - 1), ma = new Array(la).fill(false), mb = new Array(lb).fill(false); let m = 0;
    for (let i = 0; i < la; i++) for (let j = Math.max(0, i - w); j < Math.min(lb, i + w + 1); j++) if (!mb[j] && a[i] === b[j]) { ma[i] = mb[j] = true; m++; break; }
    if (!m) return 0; let t = 0, k = 0; for (let i = 0; i < la; i++) if (ma[i]) { while (!mb[k]) k++; if (a[i] !== b[k]) t++; k++; }
    const j = (m / la + m / lb + (m - t / 2) / m) / 3; let p = 0; while (p < 4 && a[p] === b[p]) p++;
    return j + p * 0.1 * (1 - j);
  }

  // Checker versions see only what is on the intake form (names, registry codes, dates of birth), never truth.
  function checkerV1(intake, stats) {   // exact name with legal form, case-insensitive, or same registry code; all matters
    const key = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
    const resolve = (p) => DB.filter((e) => { stats.cmp++; return key(e.full) === key(p.name) || (p.reg && e.reg === p.reg); }).map((e) => e.id);
    return hitsFor(resolve, MATTERS)(intake);
  }
  function checkerV2(intake, stats) {   // normalised names, Jaro-Winkler >= 0.9; open matters and matters closed since 2021
    const recent = MATTERS.filter((m) => m.status === "open" || m.year >= 2021), ids = new Set(recent.flatMap((m) => [m.client, ...m.opposing]));
    const pool = DB.filter((e) => ids.has(e.id));
    const resolve = (p) => { const n = norm(p.name); return pool.filter((e) => { stats.cmp++; return (p.reg && e.reg === p.reg) || jaroWinkler(n, norm(e.full)) >= 0.9; }).map((e) => e.id); };
    return hitsFor(resolve, recent)(intake);
  }
  const VERSIONS = { "COI check v1 (synthetic)": checkerV1, "COI check v2 (synthetic)": checkerV2 };
  function runAll() {
    const out = {};
    for (const [name, fn] of Object.entries(VERSIONS)) {
      const rel = {}, stats = { cmp: 0 }; const t0 = performance.now();
      for (const c of CASES) { const hits = fn(c, stats); rel[c.id] = { conflict: hits.length > 0, hits }; }
      const ms = performance.now() - t0;
      const missed = CASES.filter((c) => c.expected.conflict && !rel[c.id].conflict), fa = CASES.filter((c) => !c.expected.conflict && rel[c.id].conflict);
      const exact = CASES.filter((c) => c.expected.hits.slice().sort().join() === rel[c.id].hits.slice().sort().join()).length;
      out[name] = { rel, missed, fa, exact, cmp: stats.cmp, ms };
    }
    return out;
  }

  const partyHtml = (p) => `${esc(p.name)}${p.reg ? ` <span class="note mono">reg ${esc(p.reg)}</span>` : ""}${p.dob ? ` <span class="note mono">born ${esc(p.dob)}</span>` : ""}`;
  function render(R) {
    document.getElementById("crs-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Version</th><th>Conflicts missed</th><th>False alarms</th><th>Hit list exactly right</th><th>Name comparisons per check</th><th>Time per check (this browser)</th></tr>${Object.entries(R).map(([n, r]) => `<tr><td><b>${esc(n)}</b></td><td><span class="pill ${r.missed.length ? "bad" : "good"}">${r.missed.length} of ${CASES.filter((c) => c.expected.conflict).length}</span><div class="note small">${r.missed.map((c) => c.id).join(", ")}</div></td><td><span class="pill ${r.fa.length ? "warn" : "good"}">${r.fa.length} of ${CASES.filter((c) => !c.expected.conflict).length}</span><div class="note small">${r.fa.map((c) => c.id).join(", ")}</div></td><td class="mono">${r.exact}/${CASES.length}</td><td class="mono">${(r.cmp / CASES.length).toFixed(1)}</td><td class="mono">${(r.ms / CASES.length).toFixed(3)} ms</td></tr>`).join("")}</table></div>
      <div class="note" style="margin-top:6px">v1 compares the full name with its legal form, ignoring case, or a matching registry code, against every party in every matter. v2 strips diacritics and legal forms, sorts the words and accepts a Jaro-Winkler similarity of 0.9 or more, and to stay fast it searches only open matters and matters closed since 2021.</div>`;
    document.getElementById("crs-db").innerHTML = `<div class="tablewrap"><table><tr><th>Matter</th><th>Status</th><th>Client</th><th>Opposing party</th></tr>${MATTERS.map((m) => { const show = (id) => { const e = byId[id]; const g = GROUPS.find((x) => x.includes(id)); return `${esc(e.full)} <span class="note mono">${e.reg ? "reg " + esc(e.reg) : "born " + esc(e.dob)}</span>${g ? `<div class="note small">group: ${g.map((x) => esc(byId[x].full)).join(", ")}</div>` : ""}`; }; return `<tr><td class="mono">${m.id}<div class="note">${esc(m.title)}</div></td><td>${m.status} ${m.year}</td><td class="small">${show(m.client)}</td><td class="small">${m.opposing.map(show).join("<br>")}</td></tr>`; }).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "crs-scorer", slug: "crespect-coi", cases: CASES,
      fields: [{ key: "conflict", label: "Potential conflict flagged", type: "bool", critical: true }, { key: "hits", label: "Matters returned for review", type: "set" }],
      releases: Object.fromEntries(Object.entries(R).map(([n, r]) => [n, r.rel])),
      renderInput: (c) => `<b>${esc(c.title)}</b><div class="small">New client: ${partyHtml(c.client)}<br>Opposing: ${c.opposing.map(partyHtml).join("; ")}</div>`,
      criticalLabel: "Wrong conflict call", criticalNote: "A conflict missed, or a false alarm that sends a clean intake to manual review.",
    });
  }
  function tryIt() {
    const name = document.getElementById("crs-name").value.trim(), role = document.getElementById("crs-role").value;
    if (!name) { document.getElementById("crs-try-out").innerHTML = ""; return; }
    const intake = role === "client" ? { client: { name }, opposing: [] } : { client: { name: "(new client)" }, opposing: [{ name }] };
    document.getElementById("crs-try-out").innerHTML = Object.entries(VERSIONS).map(([n, fn]) => { const hits = fn(intake, { cmp: 0 }); return `<div class="small" style="margin:4px 0"><b>${esc(n)}</b>: ${hits.length ? hits.map((h) => `<span class="pill bad">${h}</span>`).join(" ") : '<span class="pill good">no hit</span>'}</div>`; }).join("") + `<div class="note">Normalised form used by v2: <span class="mono">${esc(norm(name))}</span></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    render(runAll());
    document.getElementById("crs-name").oninput = tryIt; document.getElementById("crs-role").onchange = tryIt; tryIt();
  });
})();
