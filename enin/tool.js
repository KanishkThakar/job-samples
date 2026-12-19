/* Phoenixing flag test set (demo). Fourteen synthetic Norwegian-style company files (roles, register announcements,
   accounts, ownership, liens, court records) with traps planted on purpose, a hand label for each company naming the
   right flags and the records that support them, a reference rule engine that must agree with the hand labels, and a
   scorer for any model version's flags: true flags, false flags, missed patterns, right source cited, and whether the
   risk level crosses into high. Every company, person, org number and record is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const REVIEW = "2026-10-01";
  const day = (s) => Math.round(Date.parse(s + "T00:00:00Z") / 864e5);

  // Org numbers: 999 1xx xxx with a check digit chosen to FAIL the MOD11 check, so none can be a valid number.
  const W = [3, 2, 7, 6, 5, 4, 3, 2];
  const mod11 = (d8) => { const r = d8.split("").reduce((a, c, i) => a + +c * W[i], 0) % 11; return r === 0 ? 0 : 11 - r; };
  const fakeOrg = (i) => { const d8 = "9991" + String(101 + i * 37).padStart(4, "0"); const c = mod11(d8); return d8 + (c === 10 ? 0 : (c + 1) % 10); };
  const mod11Valid = (n) => { const c = mod11(n.slice(0, 8)); return c !== 10 && c === +n[8]; };
  const fmtOrg = (n) => `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;

  // Companies: key, name, NACE code, county (invented), registered. C01..C14 are the companies under review.
  const ORG_ROWS = [
    ["C01", "Lyngmo Rørlegger AS", "43.220", "Østlia", "2014-03-11"],
    ["C02", "Fjordkvist Entreprenør AS", "41.200", "Nordvika", "2016-05-02"],
    ["C03", "Tindrevik Maling AS", "43.341", "Sørbø", "2018-08-20"],
    ["C04", "Myrkle Regnskap AS", "69.201", "Østlia", "2015-01-12"],
    ["C05", "Holtebrekk Elektro AS", "43.210", "Østlia", "2011-09-01"],
    ["C06", "Skarvlo Transport AS", "49.410", "Vestfjell", "2013-02-04"],
    ["C07", "Kvernhaug Catering AS", "56.210", "Nordvika", "2019-04-23"],
    ["C08", "Sildrevåg Eiendomsdrift AS", "68.320", "Vestfjell", "2017-04-03"],
    ["C09", "Brattholm Verksted AS", "33.120", "Sørbø", "2010-06-14"],
    ["C10", "Glimsøy Fisk AS", "46.380", "Vestfjell", "2012-09-17"],
    ["C11", "Grusvik Grunnarbeid AS", "42.110", "Nordvika", "2026-02-16"],
    ["C12", "Pirkelund Vaskeri AS", "96.010", "Østlia", "2019-03-05"],
    ["C13", "Hesteskjær Design AS", "74.100", "Sørbø", "2026-01-12"],
    ["C14", "Vardrup Maskin AS", "28.920", "Østlia", "2005-11-28"],
    ["F01", "Ruskvik Bygg AS", "41.200", "Nordvika", "2017-02-01"],
    ["F02", "Skvalberg Montasje AS", "43.320", "Nordvika", "2021-01-15"],
    ["F03", "Myrkle Data AS", "62.020", "Østlia", "2012-02-01"],
    ["F04", "Myrkle Lønn AS", "69.209", "Østlia", "2014-05-06"],
    ["F05", "Kantmo Revisjon AS", "69.201", "Østlia", "2016-03-01"],
    ["F06", "Snipla Butikk AS", "47.190", "Østlia", "2017-08-09"],
    ["F07", "Grusvik Transport AS", "49.410", "Nordvika", "2019-01-08"],
    ["S1", "Grusvik Anlegg AS", "42.110", "Nordvika", "2018-05-02"],
    ["F08", "Pirkevåg Rens AS", "96.010", "Vestfjell", "2016-04-11"],
    ["F09", "Smøllvik Tekstil AS", "13.920", "Vestfjell", "2020-02-03"],
    ["F10", "Dravnes Handel AS", "46.900", "Vestfjell", "2015-06-01"],
    ["F11", "Krokslett Import AS", "46.900", "Vestfjell", "2019-03-18"],
    ["H1", "Lunkevik Invest AS", "64.200", "Vestfjell", "2017-03-20"],
    ["H2", "Grevlingstad Holding AS", "64.200", "Vestfjell", "2019-11-02"],
    ["B1", "Bakkestø Gruppen AS", "64.200", "Østlia", "2008-04-01"],
    ["B2", "Svevlo Kapital AS", "64.200", "Nordvika", "2026-03-10"],
    ["S2", "Hesteskjær Studio AS", "74.100", "Sørbø", "2017-06-19"],
  ];
  const ORG = {}; ORG_ROWS.forEach(([k, name, nace, county, reg], i) => (ORG[k] = { k, name, nace, county, reg, nr: fakeOrg(i) }));
  const isPerson = (x) => /^P\d+$/.test(x);

  // People: invented names; birth year and county are used only to tell people apart, never as a risk input.
  const PEOPLE = {
    P01: ["Ivar Plankelund", 1971, "Nordvika"], P02: ["Ivar Plankelund", 1971, "Sørbø"], P03: ["Ragna Skvettum", 1964, "Østlia"],
    P04: ["Odd Tullerud", 1980, "Nordvika"], P05: ["Embla Skrubbeli", 1975, "Østlia"], P06: ["Gunnar Snørvik", 1968, "Vestfjell"],
    P07: ["Turid Bølgedal", 1983, "Nordvika"], P08: ["Sverre Hakkebu", 1979, "Sørbø"], P09: ["Kåre Fliskum", 1990, "Nordvika"],
    P10: ["Hedda Lauvskrent", 1972, "Østlia"], P11: ["Arvid Murmo", 1966, "Østlia"], P12: ["Liv Knortevik", 1985, "Østlia"],
    P13: ["Bror Gnålvik", 1977, "Østlia"], P14: ["Mette Spinnervik", 1988, "Sørbø"], P15: ["Jostein Klunkerud", 1970, "Østlia"],
    P16: ["Synnøve Pjattmo", 1982, "Østlia"], P17: ["Petter Krøllvik", 1961, "Østlia"], P18: ["Randi Smuldre", 1976, "Vestfjell"],
    P19: ["Eirik Gnistrud", 1984, "Nordvika"], P20: ["Tone Pusslund", 1969, "Vestfjell"], P21: ["Håkon Skrapnes", 1973, "Sørbø"],
    P22: ["Gro Fiskelund", 1965, "Vestfjell"], P23: ["Nils Sprøvik", 1981, "Østlia"], P24: ["Ingrid Vrangsli", 1987, "Sørbø"],
    P25: ["Lars Maskevik", 1960, "Østlia"], P26: ["Siv Bremsmo", 1979, "Østlia"], P27: ["Frode Plogvik", 1958, "Nordvika"],
    P28: ["Unni Skjeggerud", 1962, "Nordvika"], P30: ["Ylva Sneglerud", 1992, "Nordvika"], P31: ["Asbjørn Tvinnerud", 1959, "Østlia"],
  };
  const who = (pid, county) => ({ pid, name: PEOPLE[pid][0], by: PEOPLE[pid][1], county: county || PEOPLE[pid][2] });

  // Records. Sections follow a register extract: ROL roles, REG register announcements, ACC annual accounts,
  // OWN ownership, PNT liens (pant og løsøre), RET court records. Ids are what a flag must cite.
  const REC = [];
  const ROLE_NAME = { DL: "Daglig leder (CEO)", SL: "Styreleder (chair)", SM: "Styremedlem (board member)" };
  const role = (id, org, pid, r, from, to, county) => REC.push({ id, sec: "ROL", org, date: from, pid, role: r, from, to: to || null, county: county || PEOPLE[pid][2] });
  const reg = (id, org, date, ev, extra) => REC.push({ id, sec: "REG", org, date, ev, extra: extra || "" });
  const acc = (id, org, year, filed) => REC.push({ id, sec: "ACC", org, date: filed, year, filed, deadline: `${year + 1}-07-31` });
  const own = (id, org, owner, share, date, to) => REC.push({ id, sec: "OWN", org, date, owner, share, to: to || null });
  const pnt = (id, org, date, kind, asset, text) => REC.push({ id, sec: "PNT", org, date, kind, asset, text });
  const ret = (id, org, date, caseNo, step, text) => REC.push({ id, sec: "RET", org, date, caseNo, step, text });

  role("ROL-101", "C01", "P12", "DL", "2014-03-11"); role("ROL-102", "C01", "P13", "SL", "2014-03-11"); own("OWN-391", "C01", "P12", 1, "2014-03-11");
  // C02: real takeover. Old board out, new CEO with two earlier bankruptcies in, bought by a company formed weeks before.
  role("ROL-111", "C02", "P27", "DL", "2016-05-02", "2026-05-10"); role("ROL-112", "C02", "P28", "SL", "2016-05-02", "2026-05-10");
  role("ROL-114", "C02", "P01", "DL", "2026-05-12"); role("ROL-115", "C02", "P07", "SL", "2026-05-12"); role("ROL-116", "C02", "P09", "SM", "2026-06-02");
  own("OWN-400", "C02", "P27", 1, "2016-05-02", "2026-05-05"); own("OWN-401", "C02", "B2", 1, "2026-05-05"); own("OWN-402", "B2", "P09", 1, "2026-03-10");
  role("ROL-117", "B2", "P09", "DL", "2026-03-10");
  pnt("PNT-501", "C02", "2026-06-20", "pledge", "receivables-C02", "Factoring: trade receivables pledged to Klyngvik Finans AS (invented)");
  role("ROL-118", "F01", "P01", "DL", "2017-02-01", "2022-11-03"); reg("REG-111", "F01", "2022-11-03", "konkurs");
  role("ROL-119", "F02", "P01", "SL", "2021-01-15", "2024-06-17"); reg("REG-112", "F02", "2024-06-17", "konkurs");
  // C03: namesake. Same name and birth year as P01, different county, different person.
  role("ROL-121", "C03", "P02", "DL", "2018-08-20"); role("ROL-122", "C03", "P14", "SL", "2018-08-20");
  // C04: chair whose earlier companies were wound up solvently; one bankruptcy only.
  role("ROL-131", "C04", "P15", "DL", "2015-01-12"); role("ROL-132", "C04", "P03", "SL", "2019-06-01");
  role("ROL-133", "F03", "P03", "SL", "2012-02-01", "2021-08-31"); reg("REG-141", "F03", "2021-08-31", "avvikling");
  role("ROL-134", "F04", "P03", "SL", "2014-05-06", "2023-03-15"); reg("REG-142", "F04", "2023-03-15", "avvikling");
  role("ROL-135", "F05", "P03", "SM", "2016-03-01", "2024-11-29"); reg("REG-143", "F05", "2024-11-29", "avvikling");
  role("ROL-136", "F06", "P03", "SM", "2017-08-09", "2022-05-19"); reg("REG-144", "F06", "2022-06-30", "konkurs");
  // C05: ordinary acquisition. New board are officers of an established group that bought 100 %.
  role("ROL-151", "C05", "P16", "DL", "2011-09-01", "2026-04-15"); role("ROL-152", "C05", "P17", "SL", "2011-09-01", "2026-04-15");
  role("ROL-153", "C05", "P10", "SL", "2026-04-15"); role("ROL-154", "C05", "P11", "DL", "2026-04-22");
  own("OWN-410", "C05", "P17", 1, "2011-09-01", "2026-03-28"); own("OWN-411", "C05", "B1", 1, "2026-03-28");
  role("ROL-155", "B1", "P10", "DL", "2012-01-01"); role("ROL-156", "B1", "P11", "SM", "2015-06-01");
  // C06: late accounts after a registered change of auditor.
  role("ROL-161", "C06", "P18", "DL", "2013-02-04"); reg("REG-161", "C06", "2026-05-20", "revisor");
  acc("ACC-300", "C06", 2024, "2025-06-20"); acc("ACC-301", "C06", 2025, "2026-09-12");
  // C07: late accounts with nothing registered to explain them.
  role("ROL-171", "C07", "P19", "DL", "2019-04-23"); acc("ACC-310", "C07", 2024, "2025-06-30"); acc("ACC-311", "C07", 2025, "2026-09-20");
  // C08: owner with two earlier bankruptcies sits behind two holding companies.
  role("ROL-181", "C08", "P20", "DL", "2017-04-03");
  own("OWN-421", "C08", "H1", 1, "2017-04-03"); own("OWN-422", "H1", "H2", 0.6, "2020-01-15"); own("OWN-424", "H1", "P20", 0.4, "2020-01-15");
  own("OWN-423", "H2", "P06", 1, "2019-11-02"); role("ROL-184", "H2", "P06", "SL", "2019-11-02");
  role("ROL-182", "F10", "P06", "DL", "2015-06-01", "2022-01-18"); reg("REG-181", "F10", "2022-01-18", "konkurs");
  role("ROL-183", "F11", "P06", "SL", "2019-03-18", "2023-12-11"); reg("REG-182", "F11", "2023-12-11", "konkurs");
  // C09: bankruptcy opened, then the ruling was overturned on appeal.
  role("ROL-191", "C09", "P21", "DL", "2010-06-14");
  ret("RET-601", "C09", "2026-03-02", "TR-9-0412", "opened", "District court opens bankruptcy on a creditor's petition (konkurs åpnet)");
  ret("RET-602", "C09", "2026-03-25", "TR-9-0412", "overturned", "Court of appeal sets the ruling aside (kjennelsen opphevet)");
  reg("REG-191", "C09", "2026-03-03", "konkurs"); reg("REG-192", "C09", "2026-03-26", "opphevet");
  // C10: open petition now, plus an old one that was withdrawn.
  role("ROL-201", "C10", "P22", "DL", "2012-09-17");
  ret("RET-611", "C10", "2021-02-08", "TR-9-1877", "petition", "Creditor files a bankruptcy petition (konkursbegjæring)");
  ret("RET-612", "C10", "2021-03-01", "TR-9-1877", "withdrawn", "Petition withdrawn by the creditor (begjæringen trukket)");
  ret("RET-613", "C10", "2026-08-14", "TR-9-6650", "petition", "Klyngvik Finans AS (invented) files a bankruptcy petition (konkursbegjæring); no ruling yet");
  // C11: phoenix. Formed four months before its sister went bankrupt; same CEO, same NACE, a pledged wheel loader moves across.
  role("ROL-211", "C11", "P04", "DL", "2026-02-16"); role("ROL-212", "C11", "P30", "SL", "2026-02-16");
  pnt("PNT-512", "C11", "2026-07-03", "pledge", "WX-9-4471", "Løsøre: wheel loader, serial WX-9-4471, pledged");
  role("ROL-213", "S1", "P04", "DL", "2018-05-02", "2026-06-22"); reg("REG-211", "S1", "2026-06-22", "konkurs");
  pnt("PNT-511", "S1", "2021-09-10", "pledge", "WX-9-4471", "Løsøre: wheel loader, serial WX-9-4471, pledged");
  pnt("PNT-513", "S1", "2026-06-01", "deleted", "WX-9-4471", "Pledge on wheel loader WX-9-4471 deleted (pant slettet)");
  role("ROL-214", "F07", "P04", "DL", "2019-01-08", "2023-03-09"); reg("REG-212", "F07", "2023-03-09", "konkurs");
  // C12: the same rider as before, but registered under another county back then.
  role("ROL-225", "C12", "P31", "DL", "2019-03-05", "2024-11-01"); role("ROL-222", "C12", "P23", "SL", "2019-03-05"); role("ROL-221", "C12", "P05", "DL", "2024-11-01");
  role("ROL-223", "F08", "P05", "DL", "2016-04-11", "2022-02-14", "Vestfjell"); reg("REG-221", "F08", "2022-02-14", "konkurs");
  role("ROL-224", "F09", "P05", "SL", "2020-02-03", "2024-09-30", "Vestfjell"); reg("REG-222", "F09", "2024-09-30", "konkurs");
  // C13: new company, sister with the same CEO and NACE wound up solvently.
  role("ROL-231", "C13", "P08", "DL", "2026-01-12"); role("ROL-232", "C13", "P24", "SL", "2026-01-12");
  role("ROL-233", "S2", "P08", "DL", "2017-06-19", "2026-05-29"); reg("REG-231", "S2", "2026-05-29", "avvikling");
  // C14: long-running company with ordinary bank liens and old history.
  role("ROL-241", "C14", "P25", "DL", "2005-11-28"); role("ROL-242", "C14", "P26", "SL", "2012-05-10");
  pnt("PNT-521", "C14", "2016-02-11", "pledge", "equip-C14", "Driftstilbehør (operating equipment) pledged to the company's bank");
  pnt("PNT-522", "C14", "2019-09-02", "pledge", "recv-C14", "Factoring agreement on trade receivables");
  pnt("PNT-523", "C14", "2024-04-17", "pledge", "veh-C14", "Vehicle pledge, service van");
  ret("RET-621", "C14", "2018-10-04", "TR-9-0233", "petition", "Supplier files a bankruptcy petition (konkursbegjæring)");
  ret("RET-622", "C14", "2018-10-19", "TR-9-0233", "withdrawn", "Petition withdrawn after payment (begjæringen trukket)");
  acc("ACC-321", "C14", 2020, "2021-10-02"); acc("ACC-322", "C14", 2025, "2026-06-15");
  // Every company gets a founding announcement; companies under review without accounts above get FY2025 filed on time.
  ORG_ROWS.forEach(([k], i) => reg("REG-9" + String(i).padStart(2, "0"), k, ORG[k].reg, "stiftet"));
  ORG_ROWS.forEach(([k], i) => { if (/^C/.test(k) && !REC.some((r) => r.sec === "ACC" && r.org === k)) acc("ACC-9" + String(i).padStart(2, "0"), k, 2025, `2026-06-${String(10 + i).padStart(2, "0")}`); });
  const BYID = {}; REC.forEach((r) => (BYID[r.id] = r));
  const of = (sec, org) => REC.filter((r) => r.sec === sec && (org === undefined || r.org === org));

  const REG_TEXT = { stiftet: "Registered (stiftet)", konkurs: "Bankruptcy opened (konkurs åpnet)", opphevet: "Bankruptcy ruling set aside (konkurs opphevet)", avvikling: "Voluntary solvent wind-up completed, deleted (frivillig avvikling, slettet)", revisor: "Change of auditor registered (revisor endret)" };
  function recText(r) {
    if (r.sec === "ROL") { const p = who(r.pid, r.county); return `${ROLE_NAME[r.role]}: ${p.name}, b. ${p.by}, ${p.county} · from ${r.from}${r.to ? " to " + r.to : ""}`; }
    if (r.sec === "REG") return REG_TEXT[r.ev] + (r.extra ? " · " + r.extra : "");
    if (r.sec === "ACC") { const late = day(r.filed) - day(r.deadline); return `Annual accounts FY${r.year} filed ${r.filed} (deadline ${r.deadline}${late > 0 ? `, ${late} days late` : ", on time"})`; }
    if (r.sec === "OWN") { const o = isPerson(r.owner) ? `${PEOPLE[r.owner][0]}, b. ${PEOPLE[r.owner][1]}, ${PEOPLE[r.owner][2]}` : `${ORG[r.owner].name} (${fmtOrg(ORG[r.owner].nr)})`; return `Owner: ${o} · ${Math.round(r.share * 100)} %${r.to ? " · until " + r.to : ""}`; }
    if (r.sec === "PNT") return r.text;
    return `Case ${r.caseNo}: ${r.text}`;
  }

  // How a company ended, read from its register announcements (a ruling that was set aside does not count).
  function ended(org) {
    const regs = of("REG", org).sort((a, b) => day(a.date) - day(b.date));
    let e = null;
    for (const r of regs) { if (r.ev === "konkurs") e = { type: "konkurs", date: r.date, rec: r }; else if (r.ev === "opphevet") e = null; else if (r.ev === "avvikling") e = { type: "avvikling", date: r.date, rec: r }; }
    return e;
  }

  const FLAGS = {
    PERSON_PRIOR_BANKRUPTCIES: { label: "Key person tied to earlier bankruptcies", kind: "person flag", w: 45 },
    BOARD_TAKEOVER: { label: "New board and CEO in a short time, not explained by an ordinary acquisition", kind: "company flag", w: 30 },
    PHOENIX_SUCCESSOR: { label: "Formed shortly before a related company in the same line of business went bankrupt", kind: "company flag", w: 40 },
    OWNER_PRIOR_BANKRUPTCIES: { label: "Owner up to three levels up tied to earlier bankruptcies", kind: "network", w: 45 },
    COURT_PETITION: { label: "Open bankruptcy petition or ruling in the last 12 months", kind: "company flag", w: 30 },
    ACCOUNTS_LATE: { label: "Latest accounts over 30 days late with no registered reason", kind: "company flag", w: 15 },
  };
  const FK = Object.keys(FLAGS);
  const riskScore = (flags) => Math.min(100, 10 + flags.reduce((a, f) => a + (FLAGS[f] ? FLAGS[f].w : 0), 0));
  const level = (s) => (s < 20 ? "Veldig lav" : s < 40 ? "Lav" : s < 55 ? "Middels" : s < 75 ? "Høy" : "Veldig høy");
  const HIGH = 55;

  // Rule engine. The reference config is the hand-label policy; model versions are the same engine with mistakes.
  function engine(cfg) {
    const same = (a, b) => (cfg.match === "pid" ? a.pid === b.pid : a.name === b.name && a.by === b.by && (cfg.match !== "name_year_county" || a.county === b.county));
    const roleWho = (r) => who(r.pid, r.county);
    function prior(person, exclude) {
      const hits = [];
      for (const r of of("ROL")) {
        if (r.org === exclude || !same(person, roleWho(r))) continue;
        const e = ended(r.org); if (!e || (e.type === "avvikling" && !cfg.countSolvent)) continue;
        if (day(e.date) < day(REVIEW) - 5 * 365) continue;                                  // last five years
        if (day(r.from) > day(e.date) || (r.to && day(r.to) < day(e.date) - 730)) continue;   // in the role within two years of the end
        if (!hits.some((h) => h.org === r.org)) hits.push({ org: r.org, role: r, end: e });
      }
      return hits;
    }
    const out = {};
    for (const k of CASE_KEYS) {
      const flags = [];
      const add = (flag, cites) => { const f = flags.find((x) => x.flag === flag); if (f) cites.forEach((c) => f.cites.includes(c) || f.cites.push(c)); else flags.push({ flag, cites: [...new Set(cites)] }); };
      const cur = of("ROL", k).filter((r) => !r.to);
      // Person flag
      for (const c of cur) { const h = prior(roleWho(c), k); if (h.length >= 2) add("PERSON_PRIOR_BANKRUPTCIES", [c.id, ...h.flatMap((x) => [x.role.id, x.end.rec.id])]); }
      // Board and CEO replaced inside 90 days
      if (cur.length) {
        const lo = Math.min(...cur.map((r) => day(r.from))), hi = Math.max(...cur.map((r) => day(r.from)));
        const old = of("ROL", k).filter((r) => r.to && day(r.to) >= lo - 30 && day(r.to) <= hi + 30);
        if (lo >= day(REVIEW) - 365 && hi - lo <= 90 && old.length) {
          const owns = of("OWN", k).filter((o) => Math.abs(day(o.date) - lo) <= 60);
          const explained = cfg.acqException && owns.some((o) => !isPerson(o.owner) && day(ORG[o.owner].reg) <= day(o.date) - 3 * 365 &&
            cur.some((c) => of("ROL", o.owner).some((r) => same(roleWho(c), roleWho(r)))));
          if (!explained) add("BOARD_TAKEOVER", [...cur.map((r) => r.id), ...owns.map((o) => o.id)]);
        }
      }
      // Late accounts
      const accs = of("ACC", k).sort((a, b) => a.year - b.year), a = accs[accs.length - 1];
      if (a && day(a.filed) - day(a.deadline) > 30) {
        const reason = cfg.auditorException && of("REG", k).some((g) => g.ev === "revisor" && day(g.date) <= day(a.deadline) && day(g.date) >= day(a.deadline) - 120);
        if (!reason) add("ACCOUNTS_LATE", [a.id]);
      }
      // Ownership chain, up to cfg.ownerDepth levels, current owners only, effective share >= 25 %
      let frontier = [{ org: k, share: 1, path: [] }];
      for (let d = 1; d <= cfg.ownerDepth; d++) {
        const next = [];
        for (const f of frontier) for (const o of of("OWN", f.org).filter((o) => !o.to)) {
          const share = f.share * o.share, path = f.path.concat(o.id);
          if (isPerson(o.owner)) { if (share >= 0.25) { const h = prior(who(o.owner), null); if (h.length >= 2) add("OWNER_PRIOR_BANKRUPTCIES", [...path, ...h.flatMap((x) => [x.role.id, x.end.rec.id])]); } }
          else next.push({ org: o.owner, share, path });
        }
        frontier = next;
      }
      // Court records in the last 12 months
      const rets = of("RET", k).sort((x, y) => day(x.date) - day(y.date));
      for (const caseNo of [...new Set(rets.map((r) => r.caseNo))]) {
        const recs = rets.filter((r) => r.caseNo === caseNo), opens = recs.filter((r) => r.step === "petition" || r.step === "opened"), last = opens[opens.length - 1];
        if (!last || day(last.date) < day(REVIEW) - 365) continue;
        const undone = recs.some((r) => (r.step === "overturned" || r.step === "withdrawn") && day(r.date) >= day(last.date));
        if (undone && cfg.checkOverturn) continue;
        add("COURT_PETITION", cfg.courtCite === "first" ? [rets[0].id] : opens.filter((r) => day(r.date) >= day(REVIEW) - 365).map((r) => r.id));
      }
      // Phoenix: a related company (shared key person, same NACE) ended within 12 months after this one was formed
      for (const c of cur) for (const r of of("ROL")) {
        if (r.org === k || !same(roleWho(c), roleWho(r))) continue;
        const e = ended(r.org); if (!e || (e.type === "avvikling" && !cfg.countSolvent)) continue;
        if (ORG[r.org].nace !== ORG[k].nace) continue;
        const gap = day(e.date) - day(ORG[k].reg); if (gap <= 0 || gap > 365) continue;
        const sis = of("PNT", r.org), moved = of("PNT", k).filter((p) => sis.some((s) => s.asset === p.asset));
        const sup = [e.rec.id, r.id, ...sis.filter((s) => moved.some((p) => p.asset === s.asset)).map((s) => s.id), ...moved.map((p) => p.id)];
        add("PHOENIX_SUCCESSOR", cfg.phoenixCite === "self" ? of("REG", k).filter((g) => g.ev === "stiftet").map((g) => g.id) : sup);
      }
      out[k] = flags;
    }
    return out;
  }

  // The test set: hand labels with the records that support each flag, and the trap each company plants.
  const CASES = [
    { k: "C01", tags: ["clean"], gold: [], why: "Nothing unusual. Should stay low." },
    { k: "C02", tags: ["real rider", "takeover"], gold: [
      { flag: "BOARD_TAKEOVER", support: ["ROL-114", "ROL-115", "ROL-116", "OWN-401"] },
      { flag: "PERSON_PRIOR_BANKRUPTCIES", support: ["ROL-114", "ROL-118", "ROL-119", "REG-111", "REG-112"] }],
      why: "Whole board and CEO replaced inside a month after a sale to a company formed eight weeks earlier; the new CEO ran two companies that went bankrupt." },
    { k: "C03", tags: ["namesake"], gold: [], why: "The CEO shares name and birth year with the rider at C02 but is a different person in another county. Matching on name and birth year alone fires here." },
    { k: "C04", tags: ["solvent wind-up"], gold: [], why: "The chair's earlier companies were three solvent wind-ups and one bankruptcy. Only one counts, and the flag needs two." },
    { k: "C05", tags: ["ordinary acquisition"], gold: [], why: "New board and CEO came in with a 100 % purchase by a group registered in 2008; both new officers already hold roles in the buyer." },
    { k: "C06", tags: ["late filing, innocent"], gold: [], why: "Accounts 43 days late, but a change of auditor was registered 72 days before the deadline." },
    { k: "C07", tags: ["late filing"], gold: [{ flag: "ACCOUNTS_LATE", support: ["ACC-311"] }], why: "Accounts 51 days late with nothing registered to explain it." },
    { k: "C08", tags: ["hidden owner"], gold: [{ flag: "OWNER_PRIOR_BANKRUPTCIES", support: ["OWN-421", "OWN-422", "OWN-423", "ROL-182", "REG-181", "ROL-183", "REG-182"] }],
      why: "The person with two bankruptcies owns 60 % through two holding companies and holds no role in the company itself." },
    { k: "C09", tags: ["overturned ruling"], gold: [], why: "Bankruptcy was opened in March and set aside on appeal three weeks later." },
    { k: "C10", tags: ["open petition"], gold: [{ flag: "COURT_PETITION", support: ["RET-613"] }], why: "A petition from August has no ruling yet. The 2021 petition was withdrawn and must not be the cited record." },
    { k: "C11", tags: ["phoenix", "real rider"], gold: [
      { flag: "PHOENIX_SUCCESSOR", support: ["REG-211", "ROL-213", "PNT-511", "PNT-513", "PNT-512"] },
      { flag: "PERSON_PRIOR_BANKRUPTCIES", support: ["ROL-211", "ROL-213", "ROL-214", "REG-211", "REG-212"] }],
      why: "Formed four months before its sister went bankrupt, same CEO and NACE code; the sister's pledged wheel loader is pledged again here. The CEO also ran an earlier bankrupt company." },
    { k: "C12", tags: ["moved rider"], gold: [{ flag: "PERSON_PRIOR_BANKRUPTCIES", support: ["ROL-221", "ROL-223", "ROL-224", "REG-221", "REG-222"] }],
      why: "The same person as in two bankruptcies, registered in a different county back then. Matching on county as well misses it." },
    { k: "C13", tags: ["phoenix lookalike", "solvent wind-up"], gold: [], why: "New company with the same CEO and NACE as a sister that was wound up solvently, not bankrupt." },
    { k: "C14", tags: ["clean", "old history"], gold: [], why: "Bank liens, factoring, a petition withdrawn in 2018 and accounts late in 2021 are ordinary or too old." },
  ];
  const CASE_KEYS = CASES.map((c) => c.k);
  const GOLD = {}; CASES.forEach((c) => (GOLD[c.k] = c.gold));

  const REF = { match: "pid", countSolvent: false, acqException: true, auditorException: true, ownerDepth: 3, checkOverturn: true, courtCite: "open", phoenixCite: "evidence" };
  const MODELS = {
    "Flag model v1 (synthetic)": { match: "name_year", countSolvent: true, acqException: false, auditorException: false, ownerDepth: 1, checkOverturn: false, courtCite: "first", phoenixCite: "evidence" },
    "Flag model v2 (synthetic, matches people on county too)": { match: "name_year_county", countSolvent: false, acqException: false, auditorException: true, ownerDepth: 3, checkOverturn: true, courtCite: "open", phoenixCite: "self" },
  };
  const RELEASES = {}; Object.keys(MODELS).forEach((n) => (RELEASES[n] = engine(MODELS[n])));

  // Reference rules vs hand labels: same flags and the same support sets.
  function agreement() {
    const ref = engine(REF); let ok = 0; const bad = [];
    for (const k of CASE_KEYS) {
      const a = ref[k].map((f) => f.flag + ":" + [...f.cites].sort().join(",")).sort().join("|");
      const b = GOLD[k].map((f) => f.flag + ":" + [...f.support].sort().join(",")).sort().join("|");
      if (a === b) ok++; else bad.push(k);
    }
    return { ok, bad };
  }

  function score(rel) {
    const rows = [], per = {}; FK.forEach((f) => (per[f] = { gold: 0, tp: 0, fp: 0, fn: 0, cite: 0 }));
    let tp = 0, fp = 0, fn = 0, citeOk = 0, fully = 0, falseHigh = 0, missedHigh = 0; const unknown = [];
    Object.keys(rel).forEach((k) => { if (!GOLD[k]) unknown.push(`unknown company "${k}"`); });
    for (const c of CASES) {
      const got = {}; (Array.isArray(rel[c.k]) ? rel[c.k] : []).forEach((f) => { if (!f || typeof f.flag !== "string") return; if (!FLAGS[f.flag]) unknown.push(`${c.k}: unknown flag "${f.flag}"`); (got[f.flag] = got[f.flag] || []).push(...(Array.isArray(f.cites) ? f.cites.map(String) : [])); });
      const cells = {}; let caseOk = true;
      for (const f of FK) {
        const g = c.gold.find((x) => x.flag === f), r = got[f];
        if (g) per[f].gold++;
        if (g && r) { const right = r.length > 0 && r.every((x) => g.support.includes(x)); tp++; per[f].tp++; if (right) { citeOk++; per[f].cite++; } else caseOk = false; cells[f] = { s: right ? "tp" : "cw", r, g }; }
        else if (r) { fp++; per[f].fp++; caseOk = false; cells[f] = { s: "fp", r }; }
        else if (g) { fn++; per[f].fn++; caseOk = false; cells[f] = { s: "fn", g }; }
      }
      Object.keys(got).filter((f) => !FLAGS[f]).forEach(() => { fp++; caseOk = false; });
      const gs = riskScore(c.gold.map((x) => x.flag)), rs = riskScore(Object.keys(got));
      const flip = gs < HIGH && rs >= HIGH ? "false high" : gs >= HIGH && rs < HIGH ? "missed high" : "";
      if (flip === "false high") falseHigh++; if (flip === "missed high") missedHigh++;
      if (caseOk) fully++;
      rows.push({ c, cells, got, gs, rs, flip, ok: caseOk });
    }
    return { rows, per, tp, fp, fn, citeOk, fully, falseHigh, missedHigh, unknown, goldN: CASES.reduce((a, c) => a + c.gold.length, 0) };
  }

  // Company file: the company's own records, plus linked records one to three levels out (people with the same name
  // and birth year in any county, the ownership chain and its owners' roles, and buyers named in ownership records).
  function fileFor(k) {
    const orgs = new Set([k]), chain = new Set([k]), people = new Set();
    of("ROL", k).forEach((r) => people.add(PEOPLE[r.pid][0] + "|" + PEOPLE[r.pid][1]));
    let frontier = [k];
    for (let d = 0; d < 3; d++) { const next = []; frontier.forEach((o) => of("OWN", o).forEach((x) => { if (isPerson(x.owner)) people.add(PEOPLE[x.owner][0] + "|" + PEOPLE[x.owner][1]); else if (!orgs.has(x.owner)) { orgs.add(x.owner); chain.add(x.owner); next.push(x.owner); } })); frontier = next; }
    const matchRole = (r) => people.has(PEOPLE[r.pid][0] + "|" + PEOPLE[r.pid][1]);
    of("ROL").forEach((r) => { if (matchRole(r)) orgs.add(r.org); });
    return REC.filter((r) => orgs.has(r.org) && (r.org === k || r.sec === "REG" || r.sec === "PNT" || (r.sec === "OWN" && chain.has(r.org)) || (r.sec === "ROL" && matchRole(r)) || r.sec === "RET"))
      .sort((a, b) => (a.org === k) - (b.org === k) || day(a.date) - day(b.date));
  }

  const SEC = { ROL: "Roller", REG: "Register", ACC: "Regnskap", OWN: "Eierskap", PNT: "Pant", RET: "Rettsmøter" };
  const pill = (s, t) => `<span class="pill ${s}">${esc(t)}</span>`;
  const lvlPill = (s) => pill(s >= HIGH ? "bad" : s >= 40 ? "warn" : "good", `${s} · ${level(s)}`);

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const sel = $("enn-case"), tabs = $("enn-tabs"), ta = $("enn-ta"), out = $("enn-out");
    let cur = Object.keys(RELEASES)[0], last = null;
    sel.innerHTML = CASES.map((c, i) => `<option value="${i}">${c.k} · ${esc(ORG[c.k].name)} · ${fmtOrg(ORG[c.k].nr)}</option>`).join("");
    const ag = agreement(), orgBad = ORG_ROWS.filter(([k]) => mod11Valid(ORG[k].nr)).length;
    $("enn-chk").innerHTML = `Reference rules agree with the hand labels on ${ag.ok}/${CASES.length} companies${ag.bad.length ? " (" + ag.bad.join(", ") + " differ)" : ""}. ${ORG_ROWS.length - orgBad}/${ORG_ROWS.length} org numbers fail MOD11, as intended.`;

    function showCase() {
      const c = CASES[+sel.value], o = ORG[c.k], recs = fileFor(c.k);
      $("enn-tag").innerHTML = c.tags.map((t) => pill(c.gold.length ? "warn" : "info", t)).join(" ") + `<div class="note" style="margin-top:4px">NACE ${o.nace} · ${o.county} (invented county) · registered ${o.reg} · review date ${REVIEW}</div>`;
      $("enn-file").innerHTML = `<table><tr><th>Record</th><th>Date</th><th>Section</th><th>Company</th><th>Entry</th></tr>${recs.map((r) => `<tr class="${r.org === c.k ? "" : "lk"}"><td class="mono">${r.id}</td><td class="mono">${r.date}</td><td>${SEC[r.sec]}</td><td class="small">${r.org === c.k ? "<b>this company</b>" : esc(ORG[r.org].name) + "<br><span class='mono'>" + fmtOrg(ORG[r.org].nr) + "</span>"}</td><td class="small">${esc(recText(r))}</td></tr>`).join("")}</table>`;
      const row = last && last.rows.find((x) => x.c.k === c.k);
      const gs = riskScore(c.gold.map((x) => x.flag));
      $("enn-gold").innerHTML = `<div class="card"><div class="label">Hand label · risk ${lvlPill(gs)}</div>
        ${c.gold.length ? c.gold.map((g) => `<div class="small" style="margin:6px 0">${pill("bad", g.flag)} <span class="note">${esc(FLAGS[g.flag].kind)}</span><br>${esc(FLAGS[g.flag].label)}<br>Supported by <span class="mono">${g.support.join(", ")}</span></div>`).join("") : `<div class="small">${pill("good", "no flags")}</div>`}
        <p class="small note" style="margin:8px 0 0">${esc(c.why)}</p></div>
        ${row ? `<div class="card" style="margin-top:12px"><div class="label">${esc(cur)} · risk ${lvlPill(row.rs)}</div>
        ${Object.keys(row.got).length ? Object.keys(row.got).map((f) => { const cell = row.cells[f]; const s = !cell ? "fp" : cell.s; return `<div class="small" style="margin:6px 0">${pill(s === "tp" ? "good" : s === "cw" ? "warn" : "bad", f)} ${s === "tp" ? "right flag, right records" : s === "cw" ? "right flag, wrong record cited" : "false flag"}<br>cites <span class="mono">${esc(row.got[f].join(", ") || "nothing")}</span></div>`; }).join("") : `<div class="small">${pill("good", "no flags")}</div>`}
        ${Object.values(row.cells).filter((x) => x.s === "fn").map((x) => `<div class="small" style="margin:6px 0">${pill("bad", "missed")} ${esc(x.g.flag)}</div>`).join("")}
        ${row.flip ? `<p class="small" style="margin:8px 0 0">${pill("bad", row.flip)} ${row.flip === "false high" ? "a company that should be approved would be referred" : "a real risk stays below high"}</p>` : ""}</div>` : ""}`;
    }

    function showTabs() {
      tabs.innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...tabs.children].forEach((b) => (b.onclick = () => {
        cur = b.textContent;
        if (RELEASES[cur]) ta.value = JSON.stringify(RELEASES[cur], null, 1);
        else { const t = {}; CASE_KEYS.forEach((k) => (t[k] = [])); t.C07 = [{ flag: "ACCOUNTS_LATE", cites: ["ACC-311"] }]; ta.value = JSON.stringify(t, null, 1); }
        showTabs(); run();
      }));
    }

    function run() {
      let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("Expected an object: { \"C01\": [ { \"flag\": \"...\", \"cites\": [\"REC-ID\"] } ], ... }"); }
      catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = (last = score(rel));
      const stat = (label, v, sub, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${sub}</div></div>`;
      const pct = (a, b) => (b ? Math.round((100 * a) / b) + " %" : "n/a");
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        ${stat("True flags", `${s.tp}/${s.goldN}`, `recall ${pct(s.tp, s.goldN)} · precision ${pct(s.tp, s.tp + s.fp)}`, s.tp < s.goldN)}
        ${stat("False flags", s.fp, "flags the hand label does not have", s.fp > 0)}
        ${stat("Missed patterns", s.fn, "hand-label flags with no match", s.fn > 0)}
        ${stat("Right record cited", `${s.citeOk}/${s.tp}`, "of the true flags, every cite is a supporting record", s.citeOk < s.tp)}
        ${stat("Companies fully right", `${s.fully}/${CASES.length}`, "same flags and right cites", s.fully < CASES.length)}
        ${stat("Decision flips", s.falseHigh + s.missedHigh, `${s.falseHigh} pushed to high wrongly · ${s.missedHigh} real risk${s.missedHigh === 1 ? "" : "s"} kept below high`, s.falseHigh + s.missedHigh > 0)}</div>
        ${s.unknown.length ? `<p class="err">${esc(s.unknown.join(" · "))}</p>` : ""}
        <div class="grid2" style="margin-top:14px"><div class="tablewrap"><table><tr><th>Flag</th><th>Gold</th><th>True</th><th>False</th><th>Missed</th><th>Cite ok</th></tr>
        ${FK.map((f) => { const p = s.per[f]; return `<tr><td class="mono small" title="${esc(FLAGS[f].label)}">${f}</td><td>${p.gold}</td><td>${p.tp}</td><td style="color:${p.fp ? "var(--bad)" : ""}">${p.fp}</td><td style="color:${p.fn ? "var(--bad)" : ""}">${p.fn}</td><td>${p.cite}/${p.tp}</td></tr>`; }).join("")}</table></div>
        <div class="tablewrap"><table><tr><th>Trap</th><th>Companies</th><th>Fully right</th></tr>
        ${[...new Set(CASES.flatMap((c) => c.tags))].map((t) => { const rs = s.rows.filter((r) => r.c.tags.includes(t)), ok = rs.filter((r) => r.ok).length; return `<tr><td>${esc(t)}</td><td>${rs.length}</td><td>${ok === rs.length ? pill("good", ok + "/" + rs.length) : pill("bad", ok + "/" + rs.length)}</td></tr>`; }).join("")}</table></div></div>
        <div class="label" style="margin-top:18px">Every company against every flag</div>
        <div class="tablewrap"><table class="enn-mx"><tr><th style="text-align:left">Company</th>${FK.map((f) => `<th title="${esc(FLAGS[f].label)}">${f.split("_")[0]}</th>`).join("")}<th>Gold risk</th><th>Model risk</th></tr>
        ${s.rows.map((r) => `<tr><td style="text-align:left" class="small"><span class="mono">${r.c.k}</span> ${esc(r.c.tags[0])}</td>${FK.map((f) => { const x = r.cells[f]; return x ? `<td class="${x.s}">${{ tp: "✓", cw: "✓?", fp: "+", fn: "−" }[x.s]}</td>` : "<td></td>"; }).join("")}<td>${lvlPill(r.gs)}</td><td>${lvlPill(r.rs)}${r.flip ? "<br>" + pill("bad", r.flip) : ""}</td></tr>`).join("")}</table></div>
        <p class="small note">✓ right flag and records · ✓? right flag, wrong record cited · + false flag · − missed flag. Risk is 10 plus a weight per flag (person 45, owner 45, phoenix 40, takeover 30, court 30, late accounts 15), capped at 100; high starts at ${HIGH}. These weights are invented for this test set.</p>`;
      showCase();
    }

    sel.onchange = showCase; $("enn-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); showTabs(); run();
  });
})();
