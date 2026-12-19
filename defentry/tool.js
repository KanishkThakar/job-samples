/* Exposure alert matching test set (demo). 36 synthetic monitored customers of three invented partner brands and one
   synthetic month of leak, credit and registry events. Traps are planted on purpose: re-sold old breaches, namesakes,
   closed email addresses, recycled phone numbers, password hashes in a format that cannot be used against anyone,
   self-made registry and credit events, mirrored copies of one leak, a reused password in a genuinely new breach, and
   real fresh exposures that must alert. Every event carries a hand mark (right customer, new or not, severity, alert
   or not). Matching and alert versions (v1.0, v2.0 and your own) see only the raw event and the customer profiles,
   and are scored on correct alerts, false alarms, missed real exposures and duplicate alerts for the same leak.
   All people, contact details, services, dumps, lenders and partners are invented; ID numbers and card numbers are
   fake placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const R = rng(20261121);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const fakeHash = () => Array.from({ length: 12 }, () => "0123456789abcdef"[Math.floor(R() * 16)]).join("") + "…";
  const day = (d) => "2026-11-" + String(d).padStart(2, "0");

  // ---------- Synthetic customers ----------
  const PARTNERS = ["Brandtorp Insurance", "Kvistel Bank", "Nordvala Telecom"]; // invented partner brands
  const FIRST = ["Anna", "Erik", "Lars", "Maja", "Sofia", "Johan", "Karin", "Oskar", "Elin", "Nils", "Ingrid", "Viktor", "Linnea", "Hugo", "Astrid", "Felix", "Sara", "Axel", "Petra", "Jonas"];
  const LAST = ["Vellqvist", "Olmbrand", "Krokvelt", "Lindvarre", "Tornelve", "Hjortvaln", "Sävmark", "Brannelid", "Ekvalde", "Ormqvist", "Fjällbrant", "Quarnelius", "Tibblom", "Ruskvall", "Gråbeck", "Stenvilde"];
  const CITIES = ["Stockholm", "Göteborg", "Malmö", "Uppsala", "Västerås", "Örebro", "Linköping", "Umeå"];
  const slug = (s) => s.toLowerCase().replace(/å|ä/g, "a").replace(/ö/g, "o").replace(/[^a-z]/g, "");
  const CUST = [];
  // Customers that the planted traps are written about get fixed names; the rest are drawn at random.
  const NAMED = { 1: "Sofia Vellqvist", 2: "Karin Ekvalde", 3: "Elin Hjortvaln", 4: "Linnea Tibblom", 5: "Erik Lindvarre", 6: "Erik Lindvarre", 7: "Astrid Sävmark", 8: "Anna Tornelve", 9: "Ingrid Ruskvall", 12: "Maja Krokvelt", 15: "Johan Gråbeck", 18: "Nils Stenvilde" };
  for (let i = 1; i <= 36; i++) {
    let f = pick(FIRST), l = pick(LAST); const y = 1960 + Math.floor(R() * 42);
    if (NAMED[i]) [f, l] = NAMED[i].split(" ");
    CUST.push({ id: "C-9" + String(i).padStart(2, "0"), name: f + " " + l, year: y, city: pick(CITIES), partner: PARTNERS[i % 3],
      emails: [{ addr: slug(f) + "." + slug(l) + (i % 4 ? "" : y % 100) + "@mail.example", status: "active" }],
      phones: [{ nr: "+46 70-174 06 " + String(i + 10).padStart(2, "0"), status: "current" }], idph: "ID-P9" + String(i).padStart(3, "0") + " (placeholder)",
      card: i % 5 === 0 ? { last4: "00" + String(10 + i), exp: "0" + (1 + (i % 9)) + "/29" } : null, note: "" });
  }
  const C = (id) => CUST.find((c) => c.id === id);
  // Hand-set profile details that the traps need.
  Object.assign(C("C-905"), { year: 1984, city: "Stockholm" });
  Object.assign(C("C-906"), { year: 1984, city: "Stockholm", emails: [{ addr: "lindvarre.e@post.example", status: "active" }] });
  Object.assign(C("C-912"), { year: 1991, city: "Stockholm" });
  C("C-908").emails.push({ addr: "anna.t@oldmail.example", status: "closed", since: "2021-03" });
  C("C-910").phones = [{ nr: "+46 70-174 06 99", status: "current" }, { nr: "+46 70-174 06 98", status: "former", since: "2023-06" }];
  C("C-907").note = "Told " + C("C-907").partner + " on 30 Oct that she is moving to Uppsala.";
  C("C-909").note = "Applied for a mortgage at Kvistel Bank on 18 Nov.";
  C("C-914").card = { last4: "0002", exp: "08/28" };
  for (const c of CUST) if (CUST.filter((o) => o.name === c.name && o.year === c.year).length > 1 && !["C-905", "C-906"].includes(c.id)) c.year += 1; // keep only the planted namesake pair
  const PW = { "C-901": "pw:9e1c…", "C-903": "pw:9a07…", "C-911": "pw:9b52…", "C-916": "pw:9d3f…", "C-930": "pw:9f88…" };
  // Alerts sent before this month (pre-window history the matcher remembers).
  const HISTORY = [
    { cust: "C-903", email: C("C-903").emails[0].addr, pw: PW["C-903"], service: "Pixelstrand", dumpRec: "Pixelstrand-2019#40112", recHash: "rh-9001" },
    { cust: "C-911", email: C("C-911").emails[0].addr, pw: PW["C-911"], service: "Pixelstrand", dumpRec: "Pixelstrand-2019#77031", recHash: "rh-9002" },
    { cust: "C-901", email: C("C-901").emails[0].addr, pw: "pw:9000…", service: "Lunchkupong", dumpRec: "Lunchkupong-2022#118", recHash: "rh-9003" },
  ];

  // ---------- Synthetic event feed (one month) ----------
  // kind: breach | credit | registry. truth: { cust, isNew, sev: high|low|none, alert, leak (group id), trap, why }
  const EV = [];
  const ev = (d, kind, raw, truth) => EV.push({ id: "EV-9" + String(EV.length + 101), d, kind, raw, truth });
  const e = (id, k = 0) => C(id).emails[k].addr;
  // Real fresh exposures (must alert), with mirrored copies of the first one.
  ev(2, "breach", { dump: "Biljettkvarn leak", service: "Biljettkvarn", rec: "BK#20931", recHash: "rh-9101", name: C("C-901").name, email: e("C-901"), pw: { format: "plaintext", v: PW["C-901"] } },
    { cust: "C-901", isNew: true, sev: "high", leak: "L-H1", trap: "Real fresh exposure", why: "A new breach of a ticket site leaks her current email with a readable password. This is the alert the service exists for." });
  ev(3, "breach", { dump: "ComboVault Nov-26", service: "Biljettkvarn", rec: "CV26#5512090", recHash: "rh-9101", name: C("C-901").name, email: e("C-901"), pw: { format: "plaintext", v: PW["C-901"] } },
    { cust: "C-901", isNew: false, sev: "high", leak: "L-H1", trap: "Mirrored copy of one leak", why: "The same Biljettkvarn record, copied into a combo dump a day later. She already has the alert." });
  ev(5, "breach", { dump: "Forum mirror 55", service: "Biljettkvarn", rec: "FM55#311", recHash: "rh-9101", name: C("C-901").name, email: e("C-901"), pw: { format: "plaintext", v: PW["C-901"] } },
    { cust: "C-901", isNew: false, sev: "high", leak: "L-H1", trap: "Mirrored copy of one leak", why: "A third copy of the same record on a forum mirror. One leak, one alert." });
  ev(15, "breach", { dump: "Cardshop paste 12", service: "unknown (card list)", rec: "CP12#88", recHash: "rh-9104", card: { masked: "4000 00•• •••• 0002 (fake)", last4: "0002", exp: "08/28" }, name: C("C-914").name },
    { cust: "C-914", isNew: true, sev: "high", leak: "L-H2", trap: "Real fresh exposure", why: "Card number ending 0002 with the matching expiry and the cardholder's name. Fake number here; in real life the customer should block the card now." });
  ev(18, "breach", { dump: "Lekplats Spel leak", service: "Lekplats Spel", rec: "LS#7781", recHash: "rh-9105", email: e("C-916"), pw: { format: "sha1, unsalted", v: PW["C-916"] } },
    { cust: "C-916", isNew: true, sev: "high", leak: "L-H3", trap: "Real fresh exposure", why: "Current email and an unsalted fast hash. Fast unsalted hashes of common passwords are routinely cracked, so this counts as usable (simplified placeholder rule)." });
  ev(24, "breach", { dump: "Pedalvrå leak", service: "Pedalvrå", rec: "PV#1209", recHash: "rh-9106", name: C("C-901").name, email: e("C-901"), pw: { format: "plaintext", v: PW["C-901"] } },
    { cust: "C-901", isNew: true, sev: "high", leak: "L-H4", trap: "Reused password in a new breach", why: "A different service was breached and shows the same email and password as Biljettkvarn. She reused the password, so a second account is at risk. New, and it must alert." });
  ev(27, "breach", { dump: "Parkvik app leak", service: "Parkvik", rec: "PK#4410", recHash: "rh-9107", name: C("C-921").name, phone: C("C-921").phones[0].nr, idph: C("C-921").idph },
    { cust: "C-921", isNew: true, sev: "high", leak: "L-H5", trap: "Real fresh exposure", why: "Name, current phone and personal ID number together: enough to attempt a SIM swap or open credit. Must alert." });
  ev(29, "breach", { dump: "Smakbox leak", service: "Smakbox", rec: "SB#2207", recHash: "rh-9108", email: e("C-930"), pw: { format: "plaintext", v: PW["C-930"] } },
    { cust: "C-930", isNew: true, sev: "high", leak: "L-H6", trap: "Real fresh exposure", why: "Current email and readable password in a new breach." });
  ev(30, "breach", { dump: "ComboVault Dec-26 preview", service: "Smakbox", rec: "CV26b#99", recHash: "rh-9108", email: e("C-930"), pw: { format: "plaintext", v: PW["C-930"] } },
    { cust: "C-930", isNew: false, sev: "high", leak: "L-H6", trap: "Mirrored copy of one leak", why: "The Smakbox record again, one day later in a combo dump." });
  ev(20, "breach", { dump: "Hämtvik leak", service: "Hämtvik", rec: "HV#5150", recHash: "rh-9109", name: C("C-915").name, phone: C("C-915").phones[0].nr, city: C("C-915").city, pw: { format: "plaintext", v: "pw:9c61…" } },
    { cust: "C-915", isNew: true, sev: "high", leak: "L-H7", trap: "Real fresh exposure", why: "His own name and current phone with a readable password." });
  // Re-sold old breaches: rewrapped records (new dump, new record hash, service unknown), same email and password as an old alert.
  ev(3, "breach", { dump: "ComboVault Nov-26", service: "unknown (combo list)", rec: "CV26#1880413", recHash: "rh-9201", email: e("C-903"), pw: { format: "sha1, unsalted", v: PW["C-903"] } },
    { cust: "C-903", isNew: false, sev: "high", leak: "L-A1", trap: "Re-sold old breach", why: "The 2019 Pixelstrand record she was alerted about in 2024, rewrapped into a fresh combo dump. Nothing new has happened." });
  ev(12, "breach", { dump: "MegaList v7", service: "unknown (combo list)", rec: "ML7#90551", recHash: "rh-9202", email: e("C-911"), pw: { format: "sha1, unsalted", v: PW["C-911"] } },
    { cust: "C-911", isNew: false, sev: "high", leak: "L-A2", trap: "Re-sold old breach", why: "The same old Pixelstrand record, re-sold in another list. Old news presented as a new leak." });
  // Namesakes.
  ev(6, "breach", { dump: "Trimfors Gym leak", service: "Trimfors Gym", rec: "TG#3021", recHash: "rh-9301", name: "Erik Lindvarre", year: 1984, city: "Stockholm", email: "erik.l84@other.example", pw: { format: "plaintext", v: "pw:9e44…" } },
    { cust: null, isNew: true, sev: "none", leak: "L-B1", trap: "Namesake", why: "Two customers share this name and birth year in Stockholm, but the leaked email belongs to neither. It is a third person. Alerting either customer frightens them and shows them someone else's data." });
  ev(21, "breach", { dump: "Löparfart leak", service: "Löparfart", rec: "LF#2290", recHash: "rh-9303", name: "Erik Lindvarre", year: 1984, city: "Stockholm", email: "erik.l84@other.example", pw: { format: "md5, unsalted", v: "pw:9e45…" } },
    { cust: null, isNew: true, sev: "none", leak: "L-B3", trap: "Namesake", why: "The same third Erik Lindvarre again, this time in a running club breach. A version that matched on name alone now gives both customers a second wrong alert." });
  ev(14, "breach", { dump: "Yogaflöde leak", service: "Yogaflöde", rec: "YF#618", recHash: "rh-9302", name: "Maja Krokvelt", year: 1991, city: "Stockholm", email: "majak91@other.example", pw: { format: "plaintext", v: "pw:9a90…" } },
    { cust: null, isNew: true, sev: "none", leak: "L-B2", trap: "Namesake", why: "Only one customer has this name, birth year and city, but the email is not hers and nothing else matches. A unique name is still not proof." });
  // Closed email and recycled phone.
  ev(9, "breach", { dump: "Spårvidd forum leak", service: "Spårvidd forum", rec: "SF#402", recHash: "rh-9401", email: "anna.t@oldmail.example", pw: { format: "md5, unsalted", v: "pw:9b11…" } },
    { cust: "C-908", isNew: true, sev: "low", leak: "L-C1", trap: "Closed email address", why: "The address is hers, but she closed it in March 2021. Worth a quiet note in her dashboard, not an alarm." });
  ev(11, "breach", { dump: "Hämtvik leak", service: "Hämtvik", rec: "HV#7733", recHash: "rh-9402", name: "Petra Olmbrand", city: "Malmö", phone: "+46 70-174 06 98", pw: { format: "plaintext", v: "pw:9c02…" } },
    { cust: null, isNew: true, sev: "none", leak: "L-D1", trap: "Recycled phone number", why: "C-910 gave this number up in June 2023 and the operator reissued it. The leaked account belongs to the new holder, a different person." });
  // Unusable hashes.
  ev(8, "breach", { dump: "Bokhyllo leak", service: "Bokhyllo", rec: "BH#11", recHash: "rh-9501", email: e("C-902"), pw: { format: "bcrypt, salted", v: "$2b$12$9…" } },
    { cust: "C-902", isNew: true, sev: "low", leak: "L-E1", trap: "Unusable hash", why: "Her email with a salted slow hash. A dashboard note and a password-change tip are enough; it is not a reason to frighten her (simplified placeholder rule)." });
  ev(17, "breach", { dump: "Stickverk leak", service: "Stickverk", rec: "SV#930", recHash: "rh-9502", email: e("C-920"), pw: { format: "argon2id, salted", v: "$argon2id$9…" } },
    { cust: "C-920", isNew: true, sev: "low", leak: "L-E2", trap: "Unusable hash", why: "Email with an argon2id salted hash, another slow format. Same treatment as bcrypt." });
  // Registry and credit events.
  ev(4, "registry", { feed: "Population registry feed (synthetic)", change: "Address change", newCity: "Uppsala", filedVia: "own e-ID", idph: C("C-907").idph },
    { cust: "C-907", isNew: true, sev: "none", leak: "L-F1", trap: "Self-made registry change", why: "She filed her own move with her own e-ID and told her insurer about it in October. An alert would be about her own house move." });
  ev(22, "registry", { feed: "Population registry feed (synthetic)", change: "Address change", newCity: "Södertälje", filedVia: "paper form", idph: C("C-918").idph },
    { cust: "C-918", isNew: true, sev: "high", leak: "L-F2", trap: "Real fresh exposure", why: "His registered address was moved by paper form to a town he has no link to. Redirected post is a classic first step of identity fraud. Must alert." });
  ev(13, "credit", { feed: "Credit bureau feed (synthetic)", lender: "Snabbkredit Vixa", kind: "Credit check for a loan application", signedVia: "online form, no e-ID", idph: C("C-904").idph },
    { cust: "C-904", isNew: true, sev: "high", leak: "L-G1", trap: "Real fresh exposure", why: "A credit check from a lender she has never used, on an application not signed with her e-ID. Must alert." });
  ev(19, "credit", { feed: "Credit bureau feed (synthetic)", lender: "Kvistel Bank", kind: "Credit check for a mortgage application", signedVia: "own e-ID", idph: C("C-909").idph },
    { cust: "C-909", isNew: true, sev: "none", leak: "L-G2", trap: "Self-made credit check", why: "Her own mortgage application, signed with her own e-ID the day before. No alert needed." });
  // Background: records in the same dumps about people who are not customers (some share a first or last name).
  const dumps = ["ComboVault Nov-26", "MegaList v7", "Trimfors Gym leak", "Hämtvik leak", "Biljettkvarn leak", "Forum mirror 55"];
  for (let i = 0; i < 48; i++) {
    const n = pick(FIRST) + " " + pick(LAST), y = 1955 + Math.floor(R() * 50), city = pick(CITIES);
    const clash = CUST.some((c) => c.name === n && c.year === y && c.city === city);
    if (clash) { i--; continue; }
    ev(1 + Math.floor(R() * 30), "breach", { dump: pick(dumps), service: "various", rec: "BG#" + (9000 + i), recHash: "rh-98" + String(i).padStart(2, "0"), name: n, year: y, city,
      email: slug(n.split(" ")[0]).slice(0, 3) + Math.floor(R() * 900 + 100) + "@other.example", pw: { format: pick(["plaintext", "md5, unsalted", "bcrypt, salted"]), v: "pw:9" + fakeHash().slice(0, 3) + "…" } },
      { cust: null, isNew: true, sev: "none", leak: "L-BG" + i, trap: "Not a customer", why: "A record about someone who is not a monitored customer." });
  }
  EV.sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  for (const x of EV) x.truth.alert = !!(x.truth.cust && x.truth.isNew && x.truth.sev === "high");
  const TRAPS = ["Real fresh exposure", "Reused password in a new breach", "Mirrored copy of one leak", "Re-sold old breach", "Namesake", "Closed email address", "Recycled phone number", "Unusable hash", "Self-made registry change", "Self-made credit check", "Not a customer"];

  // ---------- Matching and alert versions ----------
  const V1 = { name: "v1.0", phone: "any", nameMatch: "all", closedLow: false, slowLow: false, regOwn: false, creditOwn: false, novelty: "record" };
  const V2 = { name: "v2.0", phone: "current", nameMatch: "unique", closedLow: true, slowLow: true, regOwn: true, creditOwn: true, novelty: "emailpw" };
  const TEXT = {
    "v1.0": "Matches on any identifier ever stored on a profile (current or closed emails, current or former phones), on ID number and card, and on name plus birth year plus city for every customer who fits. An event is new if its dump and record number have not been seen. Any password, any registry change and any credit check is high severity and alerts.",
    "v2.0": "Uses only current phone numbers, and uses name plus birth year plus city only when exactly one customer fits. A closed email address and a salted slow hash (bcrypt, scrypt, argon2id) are low severity: a dashboard note, no alert. Registry changes and credit checks signed with the customer's own e-ID do not alert. To catch re-sold dumps that rewrap old records, an email and password pair already seen counts as old, whatever the dump.",
  };
  const SLOW = /bcrypt|scrypt|argon2/;

  function match(raw, cfg) {
    const hits = new Set(), how = {};
    const add = (c, why) => { hits.add(c.id); how[c.id] = how[c.id] || why; };
    for (const c of CUST) {
      if (raw.idph && raw.idph === c.idph) add(c, "ID number");
      if (raw.card && c.card && raw.card.last4 === c.card.last4 && raw.card.exp === c.card.exp) add(c, "card number and expiry");
      if (raw.email) for (const m of c.emails) if (m.addr === raw.email) add(c, m.status === "closed" ? "closed email" : "email");
      if (raw.phone) for (const p of c.phones) if (p.nr === raw.phone && (cfg.phone === "any" || p.status === "current")) add(c, p.status === "current" ? "phone" : "former phone");
    }
    if (!hits.size && cfg.nameMatch !== "off" && raw.name && raw.year && raw.city) {
      const cands = CUST.filter((c) => c.name === raw.name && c.year === raw.year && c.city === raw.city);
      if (cfg.nameMatch === "all" || cands.length === 1) cands.forEach((c) => add(c, "name, birth year and city"));
    }
    return { ids: [...hits], how };
  }
  function severity(x, cfg, how) {
    const raw = x.raw;
    if (x.kind === "registry") return cfg.regOwn && raw.filedVia === "own e-ID" ? "none" : "high";
    if (x.kind === "credit") return cfg.creditOwn && raw.signedVia === "own e-ID" ? "none" : "high";
    if (cfg.closedLow && how === "closed email") return "low";
    if (raw.card || raw.idph) return "high";
    if (raw.pw) return cfg.slowLow && SLOW.test(raw.pw.format) ? "low" : "high";
    return "low";
  }
  function noveltyKeys(x, cfg, cust) {
    const raw = x.raw;
    if (x.kind !== "breach") return ["ev:" + x.id];
    if (cfg.novelty === "record" || !raw.pw || !raw.email) return ["rec:" + raw.dump + "#" + raw.rec + ":" + cust];
    if (cfg.novelty === "recHash") return ["rh:" + raw.recHash + ":" + cust];
    if (cfg.novelty === "emailpw") return ["ep:" + raw.email + "|" + raw.pw.v];
    // smart: a named service is new unless that service+pair was seen; an unknown service is old if the pair was seen anywhere
    return /^unknown/.test(raw.service) ? ["ep:" + raw.email + "|" + raw.pw.v] : ["eps:" + raw.email + "|" + raw.pw.v + "|" + raw.service];
  }
  function run(cfg) {
    const seen = new Set();
    const remember = (h) => { seen.add("rec:" + h.dumpRec + ":" + h.cust); seen.add("rh:" + h.recHash + ":" + h.cust); seen.add("ep:" + h.email + "|" + h.pw); seen.add("eps:" + h.email + "|" + h.pw + "|" + h.service); };
    HISTORY.forEach(remember);
    const out = [];
    for (const x of EV) {
      const m = match(x.raw, cfg);
      const res = { ids: m.ids, how: m.how, perCust: {} };
      for (const cid of m.ids) {
        const sev = severity(x, cfg, m.how[cid]);
        const keys = noveltyKeys(x, cfg, cid);
        const isNew = !keys.some((k) => seen.has(k));
        // remember every form of this record so later copies can be recognised by whichever key a version uses
        if (x.kind === "breach") { seen.add("rec:" + x.raw.dump + "#" + x.raw.rec + ":" + cid); seen.add("rh:" + x.raw.recHash + ":" + cid);
          if (x.raw.pw && x.raw.email) { seen.add("ep:" + x.raw.email + "|" + x.raw.pw.v); seen.add("eps:" + x.raw.email + "|" + x.raw.pw.v + "|" + x.raw.service); } }
        else keys.forEach((k) => seen.add(k));
        res.perCust[cid] = { sev, isNew, alert: isNew && sev === "high" };
      }
      out.push(res);
    }
    return score(cfg, out);
  }
  function score(cfg, out) {
    let correct = 0, falseAlarm = 0, wrongPerson = 0, dup = 0, missed = 0, alerts = 0, matchOk = 0;
    const caught = {}, perTrap = {}, perCustFalse = {}, verdict = [];
    for (const t of TRAPS) perTrap[t] = { n: 0, correct: 0, fa: 0, missed: 0, dup: 0 };
    EV.forEach((x, i) => {
      const r = out[i], T = x.truth, pt = perTrap[T.trap]; pt.n++;
      const idsOk = T.cust ? r.ids.length === 1 && r.ids[0] === T.cust : r.ids.length === 0;
      if (idsOk) matchOk++;
      const v = { correct: 0, fa: 0, dup: 0, missed: 0, wrong: 0 };
      for (const cid of r.ids) {
        if (!r.perCust[cid].alert) continue;
        alerts++;
        if (cid === T.cust && (T.alert || T.trap === "Mirrored copy of one leak")) {
          if (caught[T.leak]) { dup++; v.dup++; pt.dup++; } else { caught[T.leak] = true; correct++; v.correct++; pt.correct++; }
        } else if (cid === T.cust && caught[T.leak]) { dup++; v.dup++; pt.dup++; }
        else { falseAlarm++; v.fa++; pt.fa++; perCustFalse[cid] = (perCustFalse[cid] || 0) + 1; if (cid !== T.cust) { wrongPerson++; v.wrong++; } }
      }
      verdict.push(v);
    });
    // a leak that needed an alert and got none on any copy is missed (counted once, on its first event)
    const needed = new Set(EV.filter((x) => x.truth.alert).map((x) => x.truth.leak));
    for (const L of needed) if (!caught[L]) { missed++; const i = EV.findIndex((x) => x.truth.leak === L && x.truth.alert); verdict[i].missed++; perTrap[EV[i].truth.trap].missed++; }
    const tired = Object.values(perCustFalse).filter((n) => n >= 2).length;
    return { cfg, out, verdict, correct, falseAlarm, wrongPerson, dup, missed, alerts, matchOk, perTrap, perCustFalse, tired, needed: needed.size };
  }

  // ---------- Rendering ----------
  const S = { tab: "v1.0", custom: { ...V2, name: "Your rules" }, filter: "problems", sel: null, cust: "C-901" };
  const $ = (id) => document.getElementById(id);
  const cfgNow = () => (S.tab === "v1.0" ? V1 : S.tab === "v2.0" ? V2 : S.custom);
  function rulesHtml() {
    if (S.tab !== "Your rules") return `<div class="label">What ${S.tab} does</div><p class="small" style="margin:0">${esc(TEXT[S.tab])}</p>`;
    const c = S.custom;
    const cb = (k, t) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-k="${k}" ${c[k] ? "checked" : ""}> ${t}</label>`;
    const sel = (k, t, opts) => `<label class="small" style="display:block;margin:4px 0">${t} <select data-k="${k}" style="width:auto;padding:4px 8px">${opts.map(([v, l]) => `<option value="${v}" ${c[k] === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
    return `<div class="label">Your rules (start from v2.0, change anything, the scores update)</div><div class="grid3">
      <div>${sel("phone", "Phone numbers to match", [["current", "current only"], ["any", "current and former"]])}${sel("nameMatch", "Name + birth year + city", [["off", "never"], ["unique", "only if one customer fits"], ["all", "every customer who fits"]])}</div>
      <div>${cb("closedLow", "Closed email address: dashboard note only")}${cb("slowLow", "Salted slow hash: dashboard note only")}${cb("regOwn", "Registry change filed with own e-ID: no alert")}${cb("creditOwn", "Credit check signed with own e-ID: no alert")}</div>
      <div>${sel("novelty", "An event is old if seen before as", [["record", "the same dump and record number"], ["recHash", "the same record content"], ["emailpw", "the same email and password"], ["smart", "same email and password, unless a new named service"]])}</div></div>`;
  }
  const stat = (label, v, sub, tone) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="small note">${sub}</div>${tone ? `<span class="pill ${tone[0]}">${tone[1]}</span>` : ""}</div>`;
  const sevPill = (s) => `<span class="pill ${s === "high" ? "bad" : s === "low" ? "warn" : "info"}">${s}</span>`;
  function rawLine(x) {
    const r = x.raw;
    if (x.kind === "registry") return `${esc(r.change)} to ${esc(r.newCity)}, filed via ${esc(r.filedVia)}`;
    if (x.kind === "credit") return `${esc(r.kind)} from ${esc(r.lender)}, ${esc(r.signedVia)}`;
    return [r.name && `${esc(r.name)}${r.year ? " " + r.year : ""}${r.city ? ", " + esc(r.city) : ""}`, r.email, r.phone, r.card && r.card.masked, r.idph, r.pw && "password: " + r.pw.format].filter(Boolean).map(esc).join(" · ");
  }

  function render() {
    const cfg = cfgNow(), res = run(cfg);
    $("dfy-tabs").innerHTML = ["v1.0", "v2.0", "Your rules"].map((t) => `<button data-tab="${t}" class="${t === S.tab ? "on" : ""}">${t}</button>`).join("");
    $("dfy-rules").innerHTML = rulesHtml();
    $("dfy-stats").innerHTML =
      stat("Correct alerts", `${res.correct}<small> / ${res.needed}</small>`, "real, new, serious exposures alerted to the right customer") +
      stat("False alarms", `${res.falseAlarm}`, res.wrongPerson ? `${res.wrongPerson} of them sent to the wrong person, showing them someone else's data` : "none sent to the wrong person", res.wrongPerson ? ["bad", "privacy risk"] : null) +
      stat("Missed real exposures", `${res.missed}`, res.missed ? "exposures that needed an alert and got none" : "every real exposure alerted") +
      stat("Duplicate alerts", `${res.dup}`, "extra alerts for a leak the customer was already told about") +
      stat("Customers with 2+ false alarms", `${res.tired}`, "customers who got two or more wrong alerts this month") +
      stat("Events matched right", `${res.matchOk}<small> / ${EV.length}</small>`, "right customer, or correctly no customer");
    $("dfy-traps").innerHTML = `<tr><th>Trap (hand mark)</th><th>Events</th><th>Correct alerts</th><th>False alarms</th><th>Missed</th><th>Duplicates</th></tr>` +
      TRAPS.map((t) => { const p = res.perTrap[t]; const z = (n, bad) => (n ? `<span class="pill ${bad ? "bad" : "good"}">${n}</span>` : `<span class="note">0</span>`);
        return `<tr><td>${esc(t)}</td><td>${p.n}</td><td>${z(p.correct, false)}</td><td>${z(p.fa, true)}</td><td>${z(p.missed, true)}</td><td>${z(p.dup, true)}</td></tr>`; }).join("");
    // events table
    const rows = EV.map((x, i) => ({ x, i, v: res.verdict[i], r: res.out[i] })).filter((o) => S.filter === "all" ? true : S.filter === "problems" ? (o.v.fa || o.v.dup || o.v.missed) : S.filter === "customers" ? (o.x.truth.cust || o.r.ids.length) : o.x.truth.trap === S.filter);
    $("dfy-filter").innerHTML = [["problems", "Wrong calls only"], ["customers", "Events about customers"], ["all", "All events"]].concat(TRAPS.map((t) => [t, t])).map(([v, l]) => `<option value="${esc(v)}" ${S.filter === v ? "selected" : ""}>${esc(l)}</option>`).join("");
    $("dfy-count").textContent = `${rows.length} event${rows.length === 1 ? "" : "s"}`;
    $("dfy-table").innerHTML = `<tr><th>Day</th><th>Event</th><th>Source</th><th>Trap</th><th>Hand mark</th><th>${esc(cfg.name)} did</th></tr>` +
      rows.map(({ x, v, r }) => {
        const T = x.truth;
        const mark = T.cust ? `${T.cust} · ${T.isNew ? "new" : "seen before"} · ${sevPill(T.sev)}${T.alert ? ' <span class="pill bad">alert</span>' : ""}` : '<span class="note">no customer</span>';
        const did = r.ids.length ? r.ids.map((cid) => `${cid}${r.perCust[cid].alert ? ' <span class="pill bad">alert</span>' : ` ${sevPill(r.perCust[cid].sev)}${r.perCust[cid].isNew ? "" : " old"}`}`).join("; ") : '<span class="note">no match</span>';
        const verdict = v.missed ? '<span class="pill bad">missed</span>' : v.fa ? `<span class="pill bad">false alarm${v.wrong ? ", wrong person" : ""}</span>` : v.dup ? '<span class="pill warn">duplicate</span>' : v.correct ? '<span class="pill good">correct alert</span>' : "";
        return `<tr data-id="${x.id}" style="cursor:pointer${S.sel === x.id ? ";background:#e8eefe" : ""}"><td class="mono small">${x.d} Nov</td><td class="mono small">${x.id}</td><td class="small">${esc(x.raw.dump || x.raw.feed)}</td><td class="small">${esc(T.trap)}</td><td class="small">${mark}</td><td class="small">${did} ${verdict}</td></tr>`; }).join("");
    renderSel(res);
    renderInbox(res);
  }
  function renderSel(res) {
    const i = EV.findIndex((x) => x.id === S.sel);
    if (i < 0) { $("dfy-why").innerHTML = '<div class="small note">Click a row to see the raw event, the hand mark and how this version matched it.</div>'; $("dfy-raw").textContent = "(no row selected)"; return; }
    const x = EV[i], r = res.out[i];
    $("dfy-why").innerHTML = `<div class="label">${x.id} · ${x.d} Nov · ${esc(x.truth.trap)}</div><div class="small">${rawLine(x)}</div>
      <div class="small" style="margin:8px 0"><b>Hand mark:</b> ${x.truth.cust ? `${x.truth.cust}, ${x.truth.isNew ? "new" : "seen before"}, ${x.truth.sev} severity, ${x.truth.alert ? "alert" : "no alert"}` : "no customer, no alert"}. ${esc(x.truth.why)}</div>
      <div class="small"><b>${esc(res.cfg.name)}:</b> ${r.ids.length ? r.ids.map((cid) => `matched ${cid} on ${esc(r.how[cid])}, ${r.perCust[cid].isNew ? "new" : "old"}, ${r.perCust[cid].sev} severity, ${r.perCust[cid].alert ? "<b>alert sent</b>" : "no alert"}`).join("; ") : "no customer matched"}</div>`;
    $("dfy-raw").textContent = JSON.stringify({ id: x.id, day: day(x.d), kind: x.kind, ...x.raw }, null, 1);
  }
  function renderInbox(res) {
    const c = C(S.cust);
    $("dfy-cust").innerHTML = CUST.map((k) => `<option value="${k.id}" ${k.id === S.cust ? "selected" : ""}>${k.id} ${esc(k.name)}${res.perCustFalse[k.id] ? ` (${res.perCustFalse[k.id]} false)` : ""}</option>`).join("");
    const items = [];
    EV.forEach((x, i) => { const p = res.out[i].perCust[c.id]; if (p && p.alert) items.push({ x, ok: x.truth.cust === c.id && x.truth.alert, dup: res.verdict[i].dup && x.truth.cust === c.id }); });
    const due = EV.filter((x) => x.truth.cust === c.id && x.truth.alert);
    $("dfy-inbox").innerHTML = `<div class="small note" style="margin-bottom:8px">Profile: ${esc(c.name)}, born ${c.year}, ${esc(c.city)} · ${c.emails.map((m) => esc(m.addr) + (m.status === "closed" ? " (closed " + m.since + ")" : "")).join(", ")} · ${c.phones.map((p) => esc(p.nr) + (p.status === "former" ? " (gave up " + p.since + ")" : "")).join(", ")}${c.card ? " · card ending " + c.card.last4 + " (fake)" : ""}${c.note ? " · " + esc(c.note) : ""}</div>` +
      (items.length ? items.map(({ x, ok, dup }) => `<div class="case ${ok && !dup ? "pass" : "fail"}"><div class="meta">${x.d} Nov · delivered under ${esc(c.partner)}</div><b>${x.kind === "breach" ? "Your details were found in a new leak" : x.kind === "credit" ? "A credit check was made in your name" : "Your registered address was changed"}</b><div class="small">${rawLine(x)}</div><div class="small" style="margin-top:4px">${ok && !dup ? '<span class="pill good">right alert</span>' : dup ? '<span class="pill warn">repeat of an alert already sent</span>' : `<span class="pill bad">false alarm</span> ${esc(x.truth.why)}`}</div></div>`).join("") : '<div class="small note">No alerts this month.</div>') +
      `<div class="small note" style="margin-top:6px">Hand marks say this customer should get ${due.length} alert${due.length === 1 ? "" : "s"} this month.</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("dfy-tabs").onclick = (e) => { const b = e.target.closest("button[data-tab]"); if (b) { S.tab = b.dataset.tab; render(); } };
    $("dfy-rules").onchange = (e) => { const el = e.target, k = el.dataset && el.dataset.k; if (!k) return; S.custom[k] = el.type === "checkbox" ? el.checked : el.value; render(); };
    $("dfy-filter").onchange = (e) => { S.filter = e.target.value; render(); };
    $("dfy-cust").onchange = (e) => { S.cust = e.target.value; render(); };
    $("dfy-table").onclick = (e) => { const tr = e.target.closest("tr[data-id]"); if (tr) { S.sel = tr.dataset.id; render(); } };
    render();
  });
})();
