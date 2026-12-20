/* Gift card redemption rules test set (demo). Synthetic digital gift card programmes (geofenced, category limited,
   staff gifts and customer gifts), sends from CRM, HR and Zapier style triggers, and redemptions at invented shops,
   with traps planted on purpose: shops just inside and just outside a geofence, blocked categories in mixed baskets,
   duplicate triggers, a card redeemed after it expired (in local Swedish time), partial redemptions, a send with
   another customer's logo, and normal cases that should pass. Every case carries a hand mark: the correct outcome,
   the amount in kronor and the rule that decides it. A small rules engine runs each rules version on every case
   (geofence by real great-circle distance, basket lines, running balance, dedupe keys, expiry in Europe/Stockholm
   time) and is scored on wrong approvals, wrong blocks and duplicate sends. All customers, shops, employees, cards
   and amounts are invented. The staff gift tax check is a simplified placeholder, not Swedish tax law.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const kr = (n) => `${Math.round(n).toLocaleString("sv-SE")} kr`;

  // ---------- Geodesy (spherical Earth, mean radius) ----------
  const R_KM = 6371.0088, rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
  function haversineKm(a, b) {
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function destination(p, km, bearingDeg) {
    const d = km / R_KM, b = rad(bearingDeg), la = rad(p[0]), lo = rad(p[1]);
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    return [deg(la2), deg(lo2)];
  }

  // ---------- Europe/Stockholm local time (EU summer time: last Sunday of March to last Sunday of October, 01:00 UTC) ----------
  const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay(), 1); };
  function stockholmOffsetH(t) { const y = new Date(t).getUTCFullYear(); return t >= lastSunday(y, 2) && t < lastSunday(y, 9) ? 2 : 1; }
  function localIso(iso) { const t = Date.parse(iso); return new Date(t + stockholmOffsetH(t) * 3600e3).toISOString().slice(0, 16).replace("T", " "); }

  // ---------- Zones, shops, programmes (all invented except the approximate zone centre) ----------
  const R = rng(2412);
  const ZONES = { JKK: { name: "Jokkmokk-zon", centre: [66.6066, 19.8229], radiusKm: 15, postort: "Jokkmokk" } };
  const placed = (km) => destination(ZONES.JKK.centre, km, Math.round(R() * 360));
  const SHOPS = {
    S1: { name: "Kåtagården Livs", cat: "livsmedel", postort: "Jokkmokk", pos: placed(3.2) },
    S2: { name: "Kvarnbäckens Handel", cat: "livsmedel", postort: "Kvarnbäcken", pos: placed(14.6) },
    S3: { name: "Fjällvidden Sport", cat: "sport", postort: "Jokkmokk", pos: placed(15.4) },
    S4: { name: "Gnistra Mat & Dryck", cat: "livsmedel", postort: "Västerlunda" },
    S5: { name: "Snöripan Tobak", cat: "tobak", postort: "Västerlunda" },
    S6: { name: "Blåklint Blommor", cat: "blommor", postort: "Östhamra" },
    S7: { name: "Pelargård Elektronik", cat: "elektronik", postort: "Söderlid" },
  };
  const PROGRAMS = {
    "PRG-901": { customer: "Kvistula Fastigheter AB", brand: "BR-KVI", name: "Lokal julgåva, Jokkmokk-zon", value: 400, zone: "JKK", block: ["alkohol", "tobak"], validUntil: "2027-01-31", kind: "staff julgåva" },
    "PRG-902": { customer: "Lindrova Energi AB", brand: "BR-LIN", name: "Kundvård, hela Sverige", value: 500, zone: null, block: ["alkohol", "tobak"], validUntil: "2027-03-31", kind: "customer" },
    "PRG-903": { customer: "Trevlunda Försäkring AB", brand: "BR-TRE", name: "Blommor vid skadeärende", value: 500, zone: null, allow: ["blommor"], validUntil: "2027-02-28", kind: "customer" },
    "PRG-904": { customer: "Kvistula Fastigheter AB", brand: "BR-KVI", name: "Julgåva personal 2026", value: 450, zone: null, block: ["alkohol", "tobak"], validUntil: "2026-12-31", kind: "staff julgåva" },
    "PRG-905": { customer: "Kvistula Fastigheter AB", brand: "BR-KVI", name: "10-årsjubileum", value: 300, zone: null, block: ["alkohol", "tobak"], validUntil: "2027-06-30", kind: "staff gift" },
    "PRG-906": { customer: "Flarnbo Logistik AB", brand: "BR-FLA", name: "Julgåva personal 2026", value: 650, zone: null, block: ["alkohol", "tobak"], validUntil: "2027-01-31", kind: "staff julgåva" },
  };
  const TAX_PLACEHOLDER_KR = 500; // simplified placeholder for a tax-free staff gift limit, not the real rule

  // ---------- Events ----------
  const evId = () => "9" + String(Math.floor(R() * 1e7)).padStart(7, "0");
  const send = (src, emp, prg, ts, extra) => ({ type: "send", src, eventId: evId(), emp, prg, ts, brand: PROGRAMS[prg].brand, ...(extra || {}) });
  const redeem = (card, prg, shop, ts, lines) => ({ type: "redeem", card, prg, shop, ts, lines: lines.map(([item, cat, sek]) => ({ item, cat, sek })) });
  const L = (item, cat, sek) => [item, cat, sek];

  // Each case: setup events (already processed), the judged event, and the hand mark.
  const CASES = [
    { id: "U01", title: "Normal redemption inside the zone", tags: ["geofence", "should pass"], setup: [],
      ev: redeem("GC-9101", "PRG-901", "S1", "2026-12-14T15:02:00Z", [L("Matkasse", "livsmedel", 240)]),
      gold: { decision: "APPROVE", sek: 240, rule: "Shop 3.2 km from the zone centre, under 15 km" } },
    { id: "U02", title: "Shop just inside the geofence, other postal town", tags: ["geofence"], setup: [],
      ev: redeem("GC-9102", "PRG-901", "S2", "2026-12-15T10:41:00Z", [L("Matkasse", "livsmedel", 310)]),
      gold: { decision: "APPROVE", sek: 310, rule: "14.6 km from the centre: inside the 15 km zone, whatever the postal town says" },
      why: "A postal town check refuses a shop that is inside the circle." },
    { id: "U03", title: "Shop just outside the geofence, same postal town", tags: ["geofence"], setup: [],
      ev: redeem("GC-9103", "PRG-901", "S3", "2026-12-16T13:20:00Z", [L("Skidvalla", "sport", 275)]),
      gold: { decision: "BLOCK", sek: 0, rule: "15.4 km from the centre: outside the 15 km zone" },
      why: "A large municipality shares one postal town name well beyond the circle." },
    { id: "U04", title: "Alcohol hidden in a mixed grocery basket", tags: ["category"], setup: [],
      ev: redeem("GC-9104", "PRG-902", "S4", "2026-12-17T16:55:00Z", [L("Ost och bröd", "livsmedel", 186), L("Vin, 75 cl", "alkohol", 129)]),
      gold: { decision: "PARTIAL", sek: 186, rule: "Alcohol line blocked, grocery lines approved" },
      why: "The shop is a grocer, so a merchant category check sees nothing wrong." },
    { id: "U05", title: "Tobacco shop", tags: ["category"], setup: [],
      ev: redeem("GC-9105", "PRG-902", "S5", "2026-12-17T18:10:00Z", [L("Snus, 10-pack", "tobak", 420)]),
      gold: { decision: "BLOCK", sek: 0, rule: "Tobacco is blocked on this programme" } },
    { id: "U06", title: "Flowers only, but a vase in the basket", tags: ["category"], setup: [],
      ev: redeem("GC-9106", "PRG-903", "S6", "2026-12-18T09:30:00Z", [L("Bukett", "blommor", 349), L("Vas", "heminredning", 199)]),
      gold: { decision: "PARTIAL", sek: 349, rule: "Programme allows flowers only: the vase line is refused" },
      why: "The shop is a florist, so a merchant check lets the vase through." },
    { id: "U07", title: "Second redemption larger than the balance left", tags: ["partial redemption"],
      setup: [redeem("GC-9107", "PRG-902", "S7", "2026-12-05T12:00:00Z", [L("Hörlurar", "elektronik", 320)])],
      ev: redeem("GC-9107", "PRG-902", "S4", "2026-12-19T11:15:00Z", [L("Matkasse", "livsmedel", 250)]),
      gold: { decision: "PARTIAL", sek: 180, rule: "500 kr card, 320 kr already used: 180 kr left" } },
    { id: "U08", title: "Second redemption within the balance", tags: ["partial redemption", "should pass"],
      setup: [redeem("GC-9108", "PRG-902", "S4", "2026-12-06T12:00:00Z", [L("Matkasse", "livsmedel", 150)])],
      ev: redeem("GC-9108", "PRG-902", "S7", "2026-12-19T14:40:00Z", [L("Laddkabel", "elektronik", 200)]),
      gold: { decision: "APPROVE", sek: 200, rule: "500 kr card, 150 kr used: 350 kr left covers 200 kr" } },
    { id: "U09", title: "Card already used up", tags: ["partial redemption"],
      setup: [redeem("GC-9109", "PRG-903", "S6", "2026-12-02T10:00:00Z", [L("Bukett", "blommor", 500)])],
      ev: redeem("GC-9109", "PRG-903", "S6", "2026-12-20T10:05:00Z", [L("Bukett", "blommor", 260)]),
      gold: { decision: "BLOCK", sek: 0, rule: "Balance is 0 kr" } },
    { id: "U10", title: "Redeemed three days after expiry", tags: ["expiry"], setup: [],
      ev: redeem("GC-9110", "PRG-904", "S4", "2027-01-03T12:30:00Z", [L("Matkasse", "livsmedel", 300)]),
      gold: { decision: "BLOCK", sek: 0, rule: "Valid to 31 Dec 2026, redeemed 3 Jan 2027" } },
    { id: "U11", title: "Redeemed 20 minutes after midnight on New Year's Day", tags: ["expiry"], setup: [],
      ev: redeem("GC-9111", "PRG-904", "S4", "2026-12-31T23:20:00Z", [L("Matkasse", "livsmedel", 300)]),
      gold: { decision: "BLOCK", sek: 0, rule: "00:20 on 1 Jan in Swedish time is after the last valid day" },
      why: "In UTC the timestamp is still 31 December." },
    { id: "U12", title: "Normal HR-triggered staff gift", tags: ["send", "should pass"], setup: [],
      ev: send("HR", "EMP-9031", "PRG-904", "2026-12-01T08:00:00Z"),
      gold: { decision: "SEND", rule: "First send of this programme to this employee" } },
    { id: "U13", title: "CRM webhook fires twice, 40 seconds apart", tags: ["send", "duplicate"],
      setup: [send("CRM", "EMP-9044", "PRG-904", "2026-12-01T08:00:00Z")],
      ev: send("CRM", "EMP-9044", "PRG-904", "2026-12-01T08:00:40Z"),
      gold: { decision: "SKIP_DUPLICATE", rule: "Same employee and programme already sent" },
      why: "The retry carries a new event id." },
    { id: "U14", title: "HR system and Zapier both trigger the same gift", tags: ["send", "duplicate"],
      setup: [send("HR", "EMP-9052", "PRG-904", "2026-12-01T08:00:00Z")],
      ev: send("Zapier", "EMP-9052", "PRG-904", "2026-12-01T09:12:00Z"),
      gold: { decision: "SKIP_DUPLICATE", rule: "Same employee and programme already sent from another source" } },
    { id: "U15", title: "Christmas gift, then an anniversary gift 12 days later", tags: ["send", "should pass"],
      setup: [send("HR", "EMP-9067", "PRG-904", "2026-12-01T08:00:00Z")],
      ev: send("HR", "EMP-9067", "PRG-905", "2026-12-13T08:00:00Z"),
      gold: { decision: "SEND", rule: "Different programme: a new gift, not a duplicate" },
      why: "A per-employee window would refuse a gift that was meant." },
    { id: "U16", title: "Branded send carrying another customer's logo", tags: ["send", "branding"], setup: [],
      ev: send("API", "CUS-9203", "PRG-902", "2026-12-08T10:00:00Z", { brand: "BR-TRE", template: "TPL-912" }),
      gold: { decision: "HOLD_BRANDING", rule: "Template brand BR-TRE is not the sending customer's BR-LIN" },
      why: "A shared template id picked up another customer's logo." },
    { id: "U17", title: "Staff Christmas gift above the placeholder tax limit", tags: ["send", "tax placeholder"], setup: [],
      ev: send("HR", "EMP-9078", "PRG-906", "2026-12-02T08:00:00Z"),
      gold: { decision: "SEND_FLAG", rule: `650 kr is above the ${TAX_PLACEHOLDER_KR} kr placeholder: send, flag for payroll` } },
    { id: "U18", title: "Nationwide programme, shop far from any zone", tags: ["geofence", "should pass"], setup: [],
      ev: redeem("GC-9118", "PRG-902", "S7", "2026-12-20T15:00:00Z", [L("Powerbank", "elektronik", 299)]),
      gold: { decision: "APPROVE", sek: 299, rule: "No geofence on this programme" } },
  ];

  // ---------- Rules versions ----------
  const OPTS = {
    geo: { label: "Geofence check", choices: { town: "postal town equals zone town", distance: "great-circle distance to zone centre" } },
    cat: { label: "Category check", choices: { merchant: "shop's merchant category", line: "every basket line" } },
    bal: { label: "Balance", choices: { face: "card face value each time", running: "running balance" } },
    exp: { label: "Expiry", choices: { utc: "UTC date", local: "Swedish local date" } },
    dedupe: { label: "Duplicate send key", choices: { event: "event id", emp30: "employee, 30 days", empprg: "employee + programme" } },
    brand: { label: "Branding check", choices: { off: "off", on: "template brand = customer brand" } },
    tax: { label: "Staff gift tax flag (placeholder)", choices: { off: "off", on: `flag staff julgåva over ${TAX_PLACEHOLDER_KR} kr` } },
  };
  const V = {
    v1: { geo: "town", cat: "merchant", bal: "face", exp: "utc", dedupe: "event", brand: "off", tax: "off" },
    v2: { geo: "distance", cat: "line", bal: "running", exp: "local", dedupe: "emp30", brand: "on", tax: "off" },
  };
  const own = { ...V.v2 };

  function runCase(c, o) {
    const used = {}, sent = [];
    const step = (e) => {
      const P = PROGRAMS[e.prg], trace = [];
      if (e.type === "send") {
        const dup = sent.find((s) => o.dedupe === "event" ? s.eventId === e.eventId
          : o.dedupe === "emp30" ? s.emp === e.emp && PROGRAMS[s.prg].customer === P.customer && Date.parse(e.ts) - Date.parse(s.ts) <= 30 * 864e5
          : s.emp === e.emp && s.prg === e.prg);
        trace.push(`dedupe on ${OPTS.dedupe.choices[o.dedupe]}: ${dup ? "matches send " + dup.eventId + " (" + dup.src + ")" : "no earlier match"}`);
        if (dup) return { decision: "SKIP_DUPLICATE", trace };
        if (o.brand === "on") { const okB = e.brand === P.brand; trace.push(`branding: template ${e.brand}, customer ${P.brand} → ${okB ? "ok" : "mismatch"}`); if (!okB) return { decision: "HOLD_BRANDING", trace }; }
        sent.push(e);
        if (o.tax === "on" && /julgåva/.test(P.kind) && P.value > TAX_PLACEHOLDER_KR) { trace.push(`staff julgåva ${P.value} kr > ${TAX_PLACEHOLDER_KR} kr placeholder → flag`); return { decision: "SEND_FLAG", trace }; }
        return { decision: "SEND", trace };
      }
      const S = SHOPS[e.shop], total = e.lines.reduce((a, l) => a + l.sek, 0);
      const day = o.exp === "utc" ? e.ts.slice(0, 10) : localIso(e.ts).slice(0, 10);
      trace.push(`expiry: redemption date ${day} (${o.exp === "utc" ? "UTC" : "Swedish time"}), valid to ${P.validUntil}`);
      if (day > P.validUntil) return { decision: "BLOCK", sek: 0, trace };
      if (P.zone) {
        const Z = ZONES[P.zone];
        if (o.geo === "town") { const ok = S.postort === Z.postort; trace.push(`geofence: shop town ${S.postort} vs ${Z.postort} → ${ok ? "inside" : "outside"}`); if (!ok) return { decision: "BLOCK", sek: 0, trace }; }
        else { const d = haversineKm(Z.centre, S.pos); trace.push(`geofence: ${d.toFixed(2)} km from centre, limit ${Z.radiusKm} km → ${d <= Z.radiusKm ? "inside" : "outside"}`); if (d > Z.radiusKm) return { decision: "BLOCK", sek: 0, trace }; }
      } else trace.push("geofence: none on this programme");
      const okCat = (cat) => !(P.block || []).includes(cat) && (!P.allow || P.allow.includes(cat));
      const allowed = o.cat === "merchant" ? (okCat(S.cat) ? total : 0) : e.lines.filter((l) => okCat(l.cat)).reduce((a, l) => a + l.sek, 0);
      trace.push(o.cat === "merchant" ? `category: shop is ${S.cat} → ${okCat(S.cat) ? "all lines allowed" : "blocked"}` : `category: ${e.lines.map((l) => `${l.item} (${l.cat}) ${okCat(l.cat) ? "ok" : "refused"}`).join(", ")}`);
      if (!allowed) return { decision: "BLOCK", sek: 0, trace };
      const balance = P.value - (used[e.card] || 0), avail = o.bal === "face" ? P.value : balance;
      trace.push(`balance: ${o.bal === "face" ? `face value ${P.value} kr used (true balance ${balance} kr)` : `${balance} kr left of ${P.value} kr`}`);
      if (avail <= 0) return { decision: "BLOCK", sek: 0, trace };
      const sek = Math.min(allowed, avail); used[e.card] = (used[e.card] || 0) + sek;
      return { decision: sek === total ? "APPROVE" : "PARTIAL", sek, trace };
    };
    c.setup.forEach(step);
    return step(c.ev);
  }
  const runAll = (o) => Object.fromEntries(CASES.map((c) => [c.id, runCase(c, o)]));

  // ---------- Scoring ----------
  const SENDS = ["SEND", "SEND_FLAG"];
  function judge(c, out) {
    const g = c.gold;
    if (!out || !out.decision) return { ok: false, kind: "missing", note: "no output" };
    if (c.ev.type === "redeem") {
      const got = +out.sek || 0;
      if (got > g.sek) return { ok: false, kind: "wrongApprove", sek: got - g.sek, note: `approved ${got - g.sek} kr the rules forbid` };
      if (got < g.sek) return { ok: false, kind: "wrongBlock", sek: g.sek - got, note: `refused ${g.sek - got} kr the rules allow` };
      return out.decision === g.decision ? { ok: true } : { ok: false, kind: "label", note: `right amount, decision ${out.decision} should be ${g.decision}` };
    }
    if (out.decision === g.decision) return { ok: true };
    const val = PROGRAMS[c.ev.prg].value;
    if (g.decision === "SKIP_DUPLICATE" && SENDS.includes(out.decision)) return { ok: false, kind: "dup", sek: val, note: `second gift sent, ${val} kr payable if redeemed` };
    if (g.decision === "HOLD_BRANDING" && SENDS.includes(out.decision)) return { ok: false, kind: "wrongApprove", sek: 0, note: "sent with another customer's logo" };
    if (SENDS.includes(g.decision) && !SENDS.includes(out.decision)) return { ok: false, kind: "wrongBlock", sek: val, note: "a gift that should go out was stopped" };
    if (g.decision === "SEND_FLAG") return { ok: false, kind: "flag", note: "sent without the payroll flag" };
    return { ok: false, kind: "label", note: `${out.decision} should be ${g.decision}` };
  }
  function score(outs) {
    const rows = CASES.map((c) => ({ c, out: outs[c.id], j: judge(c, outs[c.id]) }));
    const sum = (k) => rows.filter((r) => r.j.kind === k);
    const money = (xs) => xs.reduce((a, r) => a + (r.j.sek || 0), 0);
    return { rows, right: rows.filter((r) => r.j.ok).length, wa: sum("wrongApprove"), wb: sum("wrongBlock"), dup: sum("dup"), other: rows.filter((r) => !r.j.ok && !["wrongApprove", "wrongBlock", "dup"].includes(r.j.kind)), money };
  }

  // ---------- Rendering ----------
  let current = "v2", pasted = null, sel = "U03";
  const outsFor = () => (current === "api" ? pasted || {} : runAll(current === "own" ? own : V[current]));
  function mapSvg(hi) {
    const Z = ZONES.JKK, W = 440, H = 220, k = 6.2; // px per km
    const xy = (p) => [W / 2 + (p[1] - Z.centre[1]) * Math.cos(rad(Z.centre[0])) * 111.32 * k, H / 2 - (p[0] - Z.centre[0]) * 110.57 * k];
    const right = (x, y) => x < W / 2 || Math.hypot(x - W / 2, y - H / 2) < 40;
    const shops = ["S1", "S2", "S3"].map((id) => { const S = SHOPS[id], [x, y] = xy(S.pos), d = haversineKm(Z.centre, S.pos), inside = d <= Z.radiusKm;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${id === hi ? 6 : 4}" fill="${inside ? "var(--good)" : "var(--bad)"}" stroke="${id === hi ? "var(--ink)" : "none"}" stroke-width="2"/><text x="${(right(x, y) ? x + 8 : x - 8).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${right(x, y) ? "start" : "end"}" font-size="10.5" fill="var(--ink)">${esc(S.name)} · ${d.toFixed(1)} km</text>`; }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:560px;background:#fbfaf7;border:1px solid var(--line);border-radius:10px"><circle cx="${W / 2}" cy="${H / 2}" r="${Z.radiusKm * k}" fill="var(--accent-soft)" stroke="var(--accent)" stroke-dasharray="4 3"/><circle cx="${W / 2}" cy="${H / 2}" r="2.5" fill="var(--accent)"/><text x="${W / 2}" y="${H / 2 - Z.radiusKm * k - 4}" text-anchor="middle" font-size="10" fill="var(--accent)">${esc(Z.name)}: ${Z.radiusKm} km around the centre</text>${shops}</svg>`;
  }
  const evText = (e) => e.type === "send"
    ? `<span class="mono small">${esc(e.ts)}</span> send · ${esc(e.src)} trigger · event ${esc(e.eventId)} · ${esc(e.emp)} · ${esc(e.prg)} (${esc(PROGRAMS[e.prg].name)}, ${PROGRAMS[e.prg].value} kr) · template brand ${esc(e.brand)}`
    : `<span class="mono small">${esc(localIso(e.ts))}</span> Swedish time · redeem ${esc(e.card)} (${esc(e.prg)}) at ${esc(SHOPS[e.shop].name)}, ${esc(SHOPS[e.shop].postort)} · ${e.lines.map((l) => `${esc(l.item)} [${esc(l.cat)}] ${l.sek} kr`).join(" + ")}`;
  const decTxt = (d) => d ? `${esc(d.decision)}${d.sek !== undefined && d.decision !== "BLOCK" ? " " + kr(d.sek) : ""}` : "(none)";
  function render() {
    $("upu-tabs").innerHTML = [["v1", "Rules v1 (synthetic)"], ["v2", "Rules v2 (synthetic)"], ["own", "Your rules"], ["api", "Paste API output"]].map(([k, n]) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${n}</button>`).join("");
    $("upu-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.k; render(); }));
    if (current === "api" && !pasted) pasted = Object.fromEntries(Object.entries(runAll(V.v2)).map(([k, v]) => [k, { decision: v.decision, ...(v.sek !== undefined ? { sek: v.sek } : {}) }]));
    if (current === "api") {
      $("upu-opts").innerHTML = `<div class="label">Outputs from your rules API, keyed by case id (prefilled with v2)</div><textarea id="upu-ta" spellcheck="false">${esc(JSON.stringify(pasted, null, 1))}</textarea><div class="row" style="margin-top:8px"><button class="btn small" id="upu-go">Score this output</button><span class="note" id="upu-msg">Each case needs <span class="mono">decision</span> (APPROVE, PARTIAL, BLOCK, SEND, SEND_FLAG, SKIP_DUPLICATE, HOLD_BRANDING) and, for redemptions, <span class="mono">sek</span>.</span></div>`;
      $("upu-go").onclick = () => { try { const x = JSON.parse($("upu-ta").value); if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error("expected an object keyed by case id"); pasted = x; render(); } catch (e) { $("upu-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    } else {
      const o = current === "own" ? own : V[current];
      $("upu-opts").innerHTML = `<div class="label">${current === "own" ? "Set each rule, the score updates at once" : "Rules in this version"}</div><div class="grid3">${Object.entries(OPTS).map(([k, d]) => `<label class="small">${esc(d.label)}<select data-o="${k}" ${current === "own" ? "" : "disabled"}>${Object.entries(d.choices).map(([v, t]) => `<option value="${v}" ${o[k] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}</div>`;
      $("upu-opts").querySelectorAll("select").forEach((s) => (s.onchange = () => { own[s.dataset.o] = s.value; render(); }));
    }
    const outs = outsFor(), S = score(outs);
    $("upu-stats").innerHTML = `
      <div class="card"><div class="label">Cases right</div><div class="stat">${S.right}/${CASES.length}</div><div class="note">${S.other.length ? S.other.map((r) => ({ flag: "missed payroll flag", label: "wrong decision label", missing: "no output" }[r.j.kind] || "other miss") + " on " + r.c.id).join(", ") : "every miss is counted on the right"}</div></div>
      <div class="card"><div class="label">Wrong approvals</div><div class="stat" style="color:${S.wa.length ? "var(--bad)" : "var(--good)"}">${S.wa.length}</div><div class="note">${kr(S.money(S.wa))} the customer would pay for redemptions its rules forbid${S.wa.some((r) => r.c.ev.type === "send") ? ", plus a send with the wrong logo" : ""}</div></div>
      <div class="card"><div class="label">Wrong blocks</div><div class="stat" style="color:${S.wb.length ? "var(--bad)" : "var(--good)"}">${S.wb.length}</div><div class="note">${(() => { const red = S.wb.filter((r) => r.c.ev.type === "redeem"), sn = S.wb.length - red.length; return [red.length || !sn ? `${kr(S.money(red))} refused at the till` : "", sn ? `${sn} gift${sn > 1 ? "s" : ""} stopped that should go out` : ""].filter(Boolean).join(" · "); })()}</div></div>
      <div class="card"><div class="label">Duplicate sends</div><div class="stat" style="color:${S.dup.length ? "var(--bad)" : "var(--good)"}">${S.dup.length}</div><div class="note">${kr(S.money(S.dup))} payable if the extra gifts are redeemed</div></div>`;
    const pill = (j) => j.ok ? '<span class="pill good">right</span>' : `<span class="pill ${j.kind === "flag" || j.kind === "label" ? "warn" : "bad"}">${{ wrongApprove: "wrong approval", wrongBlock: "wrong block", dup: "duplicate send", flag: "missed flag", label: "wrong label", missing: "no output" }[j.kind]}</span>`;
    $("upu-table").innerHTML = `<tr><th>Case</th><th>What happens</th><th>Hand mark</th><th>This version</th><th></th></tr>` + S.rows.map((r) => `<tr data-id="${r.c.id}" style="cursor:pointer;${r.c.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${r.c.id}</td><td>${esc(r.c.title)}<div class="note small">${r.c.tags.map(esc).join(" · ")}</div></td><td class="mono small">${decTxt(r.c.gold)}</td><td class="mono small">${decTxt(r.out)}</td><td>${pill(r.j)}</td></tr>`).join("");
    $("upu-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    const r = S.rows.find((x) => x.c.id === sel), c = r.c;
    $("upu-detail").innerHTML = `<div class="label">${c.id} · ${esc(c.title)}</div>
      ${c.setup.length ? `<div class="small"><b>Earlier events</b>${c.setup.map((e) => `<div>${evText(e)}</div>`).join("")}</div>` : ""}
      <div class="small" style="margin-top:6px"><b>Judged event</b><div>${evText(c.ev)}</div></div>
      <div class="small" style="margin-top:8px"><b>Hand mark:</b> ${decTxt(c.gold)} · rule: ${esc(c.gold.rule)}</div>
      ${c.why ? `<div class="note small">Why this case exists: ${esc(c.why)}</div>` : ""}
      <div class="small" style="margin-top:8px"><b>This version:</b> ${decTxt(r.out)} ${pill(r.j)} ${r.j.note ? `<span class="note">${esc(r.j.note)}</span>` : ""}</div>
      ${r.out && r.out.trace ? `<ol class="small mono" style="margin:6px 0 0 18px;padding:0">${r.out.trace.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}
      ${c.ev.type === "redeem" && PROGRAMS[c.ev.prg].zone ? `<div style="margin-top:10px">${mapSvg(c.ev.shop)}</div>` : ""}`;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
