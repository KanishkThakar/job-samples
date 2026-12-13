/* Crew order parsing test set (demo). Crew change requests in the forms ship managers send (emails with manifests,
   WhatsApp messages, HR system exports), each labelled with the crew, ranks, nationalities, vessel, port, airport,
   dates and constraints that should be extracted; an invented crew register with passport spellings; a rule-based
   parser that runs live on the messages; and two synthetic parser versions scored field by field. Seafarers, vessels
   and the ship manager are invented. Ports use UN/LOCODEs and airports IATA codes. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Crew register: passport spelling, nationality, rank on file.
  const REGISTER = [
    ["Lars Ottesvik", "Norway", "Master"], ["Henrik Saltnes", "Norway", "Master"],
    ["Mykhailo Dorvenko", "Ukraine", "Chief Officer"], ["Oleksii Varvarchuk", "Ukraine", "Chief Officer"], ["Dmytro Hrabovyi", "Ukraine", "Chief Engineer"],
    ["Tomasz Wierzbach", "Poland", "Second Engineer"], ["Bartosz Gniewczyk", "Poland", "Second Engineer"],
    ["Rajveer Kandholi", "India", "Third Officer"], ["Siddharth Venkatraghavan", "India", "Electro-Technical Officer"],
    ["Putu Arsanegara", "Indonesia", "Cook"], ["Wayan Sudarpita", "Indonesia", "Cook"],
    ["Joenel Mapagdal", "Philippines", "Bosun"], ["Arvel Quintano", "Philippines", "Able Seaman"], ["Ricardo Tumandao", "Philippines", "Able Seaman"],
    ["Marlon Esguerra-Tibay", "Philippines", "Ordinary Seaman"],
  ];
  const PORTS = { rotterdam: ["NLRTM", "AMS"], singapore: ["SGSIN", "SIN"], santos: ["BRSSZ", "GRU"], houston: ["USHOU", "IAH"], antwerp: ["BEANR", "BRU"], hamburg: ["DEHAM", "HAM"], busan: ["KRPUS", "PUS"], "gdańsk": ["PLGDN", "GDN"], gdansk: ["PLGDN", "GDN"] };
  const IATA = ["AMS", "SIN", "GRU", "IAH", "BRU", "HAM", "PUS", "GDN", "OSL"];
  const CITY_AIRPORT = { oslo: "OSL" };
  const crew = (name, rank) => { const r = REGISTER.find((x) => x[0] === name); return `${name} / ${rank || r[2]} / ${r[1]}`; };
  const K = (id, channel, tags, title, text, expected, why) => ({ id, channel, tags, title, text, expected, why });
  const CASES = [
    K("O01", "email", ["email", "manifest", "clean"], "Email with a manifest table, day-first date",
      "Received: 2026-12-02\nSubject: Crew change MV Brimtide / Rotterdam\n\nDear team, please quote for the crew change below. Joining date 12/01/2027 at Rotterdam.\nHotel the night before joining please.\n\nJOINERS\nOttesvik, Lars | Master | NOR\nQuintano, Arvel | AB | PHL\nOFF-SIGNERS\nSaltnes, Henrik | Master | NOR\nTumandao, Ricardo | AB | PHL\n\nBest regards, Crewing, Halvenkrag Shipmanagement",
      { vessel: "MV Brimtide", joiners: [crew("Lars Ottesvik"), crew("Arvel Quintano")], leavers: [crew("Henrik Saltnes"), crew("Ricardo Tumandao")], port: "NLRTM", airport: "AMS", join_date: "2027-01-12", leave_date: "2027-01-12", constraints: ["hotel night before"] }),
    K("O02", "whatsapp", ["whatsapp", "abbreviations"], "Short WhatsApp with rank codes and no year",
      "Received: 2026-12-10\n[10/12 09:14] Halvenkrag Ops: Hi! MT Zelvora Star, Singapore 3 Feb\n[10/12 09:14] Halvenkrag Ops: ON: C/O Dorvenko M (UKR), 2/E Wierzbach (POL)\n[10/12 09:15] Halvenkrag Ops: OFF: C/O Varvarchuk, 2/E Gniewczyk\n[10/12 09:15] Halvenkrag Ops: pls no layover more than 6h 🙏",
      { vessel: "MT Zelvora Star", joiners: [crew("Mykhailo Dorvenko"), crew("Tomasz Wierzbach")], leavers: [crew("Oleksii Varvarchuk"), crew("Bartosz Gniewczyk")], port: "SGSIN", airport: "SIN", join_date: "2027-02-03", leave_date: "2027-02-03", constraints: ["max layover 6 h"] }, "The year is not written; the message date decides it."),
    K("O03", "email", ["email", "name spelling", "port vs airport"], "Names spelled differently from the passport",
      "Received: 2026-12-03\nSubject: MV Quillon Bay - Santos joiners\n\nHi, two joiners for MV Quillon Bay at Santos on 15.02.27, they fly into Sao Paulo.\n- Bosun Joenell Mapagdal (Filipino)\n- OS Marlon Esguerra Tibay (Filipino)\nNo off-signers this time. OKTB letter needed for both.",
      { vessel: "MV Quillon Bay", joiners: [crew("Joenel Mapagdal"), crew("Marlon Esguerra-Tibay")], leavers: [], port: "BRSSZ", airport: "GRU", join_date: "2027-02-15", constraints: ["OKTB letter"] }, "Tickets must match the passport: Joenel, and Esguerra-Tibay with the hyphen."),
    K("O04", "hr export", ["hr export", "date format", "promotion"], "HR export with month-first dates and a promotion",
      "Received: 2026-12-04\nHR SYSTEM EXPORT · date format MM/DD/YYYY\nvessel,port,event,date,name,rank,nationality,notes\nMV Brimtide,Houston,SIGN ON,03/04/2027,Rajveer Kandholi,2/O,IND,promoted from 3/O\nMV Brimtide,Houston,SIGN ON,03/04/2027,Siddarth Venkatraghvan,ETO,IND,\n# both need valid C1/D visa",
      { vessel: "MV Brimtide", joiners: [crew("Rajveer Kandholi", "Second Officer"), crew("Siddharth Venkatraghavan")], leavers: [], port: "USHOU", airport: "IAH", join_date: "2027-03-04", constraints: ["C1/D visa"] }, "03/04/2027 is 4 March in this export; the order's rank beats the register's."),
    K("O05", "email", ["email", "port vs airport"], "Port in one city, airport in another, connection named",
      "Received: 2026-12-05\nSubject: Cook change Antwerp\n\nGood morning, cook change on MT Zelvora Star joining at Antwerp on March 9th 2027. Flights to Brussels please, connecting via AMS is fine, but no overnight connection.\nOn: Putu Arsanegara, Cook, Indonesian\nOff: Wayan Sudarpita, Cook, Indonesian",
      { vessel: "MT Zelvora Star", joiners: [crew("Putu Arsanegara")], leavers: [crew("Wayan Sudarpita")], port: "BEANR", airport: "BRU", join_date: "2027-03-09", leave_date: "2027-03-09", constraints: ["no overnight connection"] }, "AMS is a connection, not the arrival airport."),
    K("O06", "whatsapp", ["whatsapp", "name spelling"], "Russian-style transliteration of a Ukrainian name",
      "Received: 2026-12-08\n[08/12 17:40] Halvenkrag Ops: Ch/Eng Dmitriy Grabovoy UKR joining Zelvora Star Hamburg 20/03\n[08/12 17:41] Halvenkrag Ops: no off-signer, he is extra for the drydock",
      { vessel: "MT Zelvora Star", joiners: [crew("Dmytro Hrabovyi")], leavers: [], port: "DEHAM", airport: "HAM", join_date: "2027-03-20", constraints: [] }, "The passport reads Dmytro Hrabovyi."),
    K("O07", "email", ["email", "two dates"], "Arrival date and sign-on date differ",
      "Received: 2026-12-06\nSubject: Busan joiner MV Quillon Bay\n\nBosun Joenel Mapagdal (PHL) to arrive Busan 2 April 2027. Vessel ETA 4 April 2027, he signs on when the vessel arrives. Hotel until vessel arrives.",
      { vessel: "MV Quillon Bay", joiners: [crew("Joenel Mapagdal")], leavers: [], port: "KRPUS", airport: "PUS", join_date: "2027-04-04", constraints: ["hotel until vessel arrives"] }, "The join date is the sign-on date, not the travel date."),
    K("O08", "email", ["email", "forwarded", "correction"], "Forwarded chain with a replaced joiner",
      "Received: 2026-12-09\nSubject: FW: FW: Rotterdam joiners MV Quillon Bay\n\n> Correction: Quintano is cancelled (visa delay), please replace with OS Marlon Esguerra-Tibay, same dates.\n>> Original: AB Arvel Quintano (PHL) joining MV Quillon Bay at Rotterdam 18 Apr 2027. Hotel night before.",
      { vessel: "MV Quillon Bay", joiners: [crew("Marlon Esguerra-Tibay")], leavers: [], port: "NLRTM", airport: "AMS", join_date: "2027-04-18", constraints: ["hotel night before"] }, "The newest message in the chain cancels a joiner from the oldest."),
    K("O09", "hr export", ["hr export", "clean"], "Clean HR export with ISO dates",
      "Received: 2026-12-07\nHR SYSTEM EXPORT · date format YYYY-MM-DD\nvessel,port,event,date,name,rank,nationality\nMT Zelvora Star,Gdańsk,SIGN ON,2027-05-02,Tomasz Wierzbach,2/E,POL\nMT Zelvora Star,Gdańsk,SIGN OFF,2027-05-02,Bartosz Gniewczyk,2/E,POL",
      { vessel: "MT Zelvora Star", joiners: [crew("Tomasz Wierzbach")], leavers: [crew("Bartosz Gniewczyk")], port: "PLGDN", airport: "GDN", join_date: "2027-05-02", leave_date: "2027-05-02", constraints: [] }),
    K("O10", "email", ["email", "sign-off only", "port vs airport"], "Repatriation only, home airport named",
      "Received: 2026-12-11\nSubject: Repatriation Master MV Brimtide\n\nPlease arrange repatriation for Capt. Henrik Saltnes (NOR) signing off MV Brimtide in Singapore on 10 May 2027, flying home to Oslo (OSL).",
      { vessel: "MV Brimtide", joiners: [], leavers: [crew("Henrik Saltnes")], port: "SGSIN", airport: "SIN", leave_date: "2027-05-10", constraints: ["home airport OSL"] }, "The airport in the order is where he leaves from; Oslo is where he goes home."),
  ];
  const FIELDS = [
    { key: "vessel", label: "Vessel", type: "text" },
    { key: "joiners", label: "Joiners (name / rank / nationality)", type: "set", critical: true },
    { key: "leavers", label: "Off-signers", type: "set" },
    { key: "port", label: "Port (UN/LOCODE)", type: "text" },
    { key: "airport", label: "Airport (IATA)", type: "text", critical: true },
    { key: "join_date", label: "Join date", type: "date", critical: true },
    { key: "leave_date", label: "Leave date", type: "date" },
    { key: "constraints", label: "Constraints", type: "set" },
  ];
  // ---------- rule-based parser that runs on the message text ----------
  const RANKS = [[/\b(master|capt\.?)\b/i, "Master"], [/\bc\/o\b|chief officer/i, "Chief Officer"], [/\bch\/eng\b|chief engineer/i, "Chief Engineer"], [/\b2\/e\b/i, "Second Engineer"], [/\b2\/o\b/i, "Second Officer"], [/\b3\/o\b/i, "Third Officer"], [/\beto\b/i, "Electro-Technical Officer"], [/\bcook\b/i, "Cook"], [/\bbosun\b/i, "Bosun"], [/\bab\b/i, "Able Seaman"], [/\bos\b/i, "Ordinary Seaman"]];
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const pad = (n) => String(n).padStart(2, "0");
  function dates(text, recv) {
    const out = []; const ry = +recv.slice(0, 4);
    const fix = (y, m, d) => { if (!y) { y = ry; if (`${y}-${pad(m)}-${pad(d)}` < recv) y++; } else if (y < 100) y += 2000; return `${y}-${pad(m)}-${pad(d)}`; };
    const re = /(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?|(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(\d{4}))?|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/gi;
    let m; while ((m = re.exec(text))) {
      if (m[1]) out.push(fix(+m[1], +m[2], +m[3]));
      else if (m[4]) { if (/^\[/.test(text.slice(m.index - 1, m.index))) continue; out.push(fix(m[6] ? +m[6] : 0, +m[5], +m[4])); } // day first
      else if (m[7] && MON[m[8].toLowerCase()]) out.push(fix(m[9] ? +m[9] : 0, MON[m[8].toLowerCase()], +m[7]));
      else if (m[10] && MON[m[10].toLowerCase()]) out.push(fix(m[12] ? +m[12] : 0, MON[m[10].toLowerCase()], +m[11]));
    }
    return out;
  }
  function parse(c) {
    const lines = c.text.split("\n"); const recv = lines[0].replace("Received: ", ""); const body = lines.slice(1).join("\n"); const low = body.toLowerCase();
    const out = { joiners: [], leavers: [], constraints: [] };
    const v = body.match(/\b(MV|MT) ([A-Z][a-z]+(?: [A-Z][a-z]+)?)/) || body.match(/\b(Zelvora Star|Brimtide|Quillon Bay)\b/);
    if (v) out.vessel = v[2] ? `${v[1]} ${v[2]}` : (v[1] === "Zelvora Star" ? "MT " : "MV ") + v[1];
    // Crew: each line mentioning a register surname (edit distance <= 2); role from the line or the last section heading.
    let section = "on";
    for (const line of body.split("\n")) {
      const L = line.toLowerCase();
      if (/off-sign|^off\b|: off:|sign off|signing off|repatriat|\boff:/.test(L)) section = "off"; else if (/joiner|^on\b|: on:|sign on|joining|\bon:/.test(L)) section = "on";
      const words = L.replace(/[^a-z\- ]/g, " ").split(/\s+/).filter(Boolean);
      for (const [name, nat, rank] of REGISTER) {
        const sur = name.split(" ").slice(1).join(" ").toLowerCase();
        const wi = words.findIndex((w, i) => lev(w, sur) <= 2 || lev(words.slice(i, i + 2).join("-"), sur) <= 1);
        if (wi < 0) continue;
        const list = section === "off" ? out.leavers : out.joiners;
        if (list.some((x) => x.startsWith(name + " /"))) continue;
        // the rank written closest to the name wins over the register (promotions); otherwise the register's rank
        const pos = L.indexOf(words[wi].split("-")[0]); let rk = rank, bestD = 30;
        for (const [re, label] of RANKS) { const g = new RegExp(re.source, "gi"); let mm; while ((mm = g.exec(line))) { const dd = Math.abs(mm.index - pos); if (dd < bestD) { bestD = dd; rk = label; } } }
        list.push(`${name} / ${rk} / ${nat}`);
      }
    }
    const portKey = Object.keys(PORTS).find((p) => low.includes(p));
    if (portKey) out.port = PORTS[portKey][0];
    const code = (body.match(new RegExp(`\\b(${IATA.join("|")})\\b`)) || [])[1];
    out.airport = code || (portKey ? PORTS[portKey][1] : undefined);
    const ds = dates(body, recv);
    if (ds.length) { if (out.joiners.length) out.join_date = ds[0]; if (out.leavers.length) out.leave_date = ds[0]; }
    if (/night before/.test(low)) out.constraints.push("hotel night before");
    const lay = low.match(/layover[^0-9]*(\d+)\s*h/); if (lay) out.constraints.push(`max layover ${lay[1]} h`);
    if (/oktb|ok to board/.test(low)) out.constraints.push("OKTB letter");
    if (/c1\/d/.test(low)) out.constraints.push("C1/D visa");
    if (/no overnight/.test(low)) out.constraints.push("no overnight connection");
    if (/hotel until/.test(low)) out.constraints.push("hotel until vessel arrives");
    const home = low.match(/home to (\w+)/); if (home && CITY_AIRPORT[home[1]]) out.constraints.push(`home airport ${CITY_AIRPORT[home[1]]}`);
    return out;
  }
  // ---------- two synthetic parser versions ----------
  const gold = Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const clone = () => JSON.parse(JSON.stringify(gold));
  const V1 = clone();
  V1.O03.joiners = ["Joenell Mapagdal / Bosun / Philippines", "Marlon Esguerra Tibay / Ordinary Seaman / Philippines"];
  V1.O06.joiners = ["Dmitriy Grabovoy / Chief Engineer / Ukraine"];
  V1.O04.join_date = "2027-04-03";
  V1.O04.joiners = [crew("Rajveer Kandholi"), crew("Siddharth Venkatraghavan")];
  V1.O05.airport = "AMS";
  V1.O07.join_date = "2027-04-02";
  V1.O02.constraints = [];
  V1.O10.airport = "OSL";
  const V2 = clone();
  V2.O07.join_date = "2027-04-02";
  V2.O01.join_date = "2027-12-01"; V2.O01.leave_date = "2027-12-01";
  const PARSED = Object.fromEntries(CASES.map((c) => [c.id, parse(c)]));
  const RELEASES = { "Order parser v1 (synthetic)": V1, "Order parser v2 (synthetic)": V2 };
  // ---------- check summary by error type ----------
  const nameOf = (s) => String(s).split(" / ")[0];
  function checks(out) {
    const cmp = (f, c) => c.expected[f] === undefined ? { ok: true } : window.ReleaseScorer.compare(FIELDS.find((x) => x.key === f), c.expected[f], (out[c.id] || {})[f]);
    const r = { name: [], rank: [], place: [], date: [], cons: [], any: [] };
    for (const c of CASES) {
      const o = out[c.id] || {};
      let nameBad = false, rankBad = false;
      for (const f of ["joiners", "leavers"]) {
        if (cmp(f, c).ok) continue;
        const want = (c.expected[f] || []).map(nameOf).sort().join("|"), got = (o[f] || []).map(nameOf).sort().join("|");
        if (want !== got) nameBad = true; else rankBad = true;
      }
      if (nameBad) r.name.push(c.id); if (rankBad) r.rank.push(c.id);
      if (!cmp("port", c).ok || !cmp("airport", c).ok) r.place.push(c.id);
      if (!cmp("join_date", c).ok || !cmp("leave_date", c).ok) r.date.push(c.id);
      if (!cmp("constraints", c).ok || !cmp("vessel", c).ok) r.cons.push(c.id);
      if (FIELDS.some((f) => !cmp(f.key, c).ok)) r.any.push(c.id);
    }
    return r;
  }
  function summary() {
    const all = { ...RELEASES, "Rule-based parser (runs live)": PARSED };
    const res = Object.entries(all).map(([n, o]) => [n, checks(o)]);
    const row = (label, key, note) => `<tr><td>${label}${note ? `<div class="note small">${note}</div>` : ""}</td>${res.map(([, r]) => `<td class="mono" style="${r[key].length ? (key === "any" ? "background:var(--bad-soft);color:var(--bad);font-weight:700" : "color:var(--bad)") : "color:var(--good)"}">${r[key].length}<div class="note small">${r[key].join(", ")}</div></td>`).join("")}</tr>`;
    document.getElementById("cp-sum").innerHTML = `<table><tr><th>Check (${CASES.length} orders)</th>${res.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>
      ${row("Orders that would go out wrong", "any", "any field wrong or missing")}
      ${row("Crew name not as in the passport", "name", "or a joiner missing, extra or cancelled")}
      ${row("Wrong rank or nationality", "rank", "")}
      ${row("Port or airport wrong", "place", "")}
      ${row("Join or leave date wrong", "date", "")}
      ${row("Vessel or constraints wrong", "cons", "")}</table>`;
    document.getElementById("cp-parsed").textContent = JSON.stringify(PARSED, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    summary();
    document.getElementById("cp-reg").innerHTML = `<table><tr><th>Passport name</th><th>Nationality</th><th>Rank on file</th></tr>${REGISTER.map((r) => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</table>`;
    window.ReleaseScorer.mount({
      mount: "cp-scorer", slug: "crewpoint-crew-orders", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b> <span class="pill info">${esc(c.channel)}</span><div class="mono small" style="margin-top:6px;white-space:pre-wrap">${esc(c.text)}</div>`,
      criticalLabel: "Wrong crew, airport or join date", criticalNote: "Any of these sends the offer back: tickets are booked in passport names, to an airport, for a date.",
    });
  });
})();
