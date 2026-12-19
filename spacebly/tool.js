/* Office listing data checks (demo). Five synthetic operator feeds for London, Manchester and Leeds, each in its own
   format and price basis. A small pipeline reads every feed, puts each price on one basis (GBP per desk per month,
   service charge included, VAT excluded), merges listings of the same building, flags listings an operator should
   confirm, and scores itself against a hand check of every listing. Operators, buildings, streets, postcodes and
   prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FEED_DATE = "2026-12-01";
  const days = (d) => Math.round((Date.parse(FEED_DATE) - Date.parse(d)) / 864e5);
  const gbp = (v) => (v == null ? "none" : "£" + (Math.round(v * 100) / 100).toLocaleString("en-GB", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }));

  // Raw feeds, each in the operator's own format.
  const FEEDS = {
    "Hollin Works": { basis: "£ per desk per month, service charge included", rows: [
      { ref: "HW-9101", name: "Halden House", address: "12 Corvel Street", postcode: "EC2A 9QX", city: "London", area: "Shoreditch", type: "Private office", desks: 10, sqft: 780, price_desk_month: 645, amenities: ["Wi-Fi", "Showers", "Bike storage", "Meeting rooms"], status: "available", updated: "2026-11-24" },
      { ref: "HW-9102", name: "Lusk Quay Studios", address: "7 Lusk Quay", postcode: "SE1 9AW", city: "London", area: "Southwark", type: "Private office", desks: 6, sqft: 470, price_desk_month: 590, amenities: ["Wi-Fi", "Kitchen", "Terrace"], status: "available", updated: "2026-09-10" },
      { ref: "HW-9103", name: "Pellan Court", address: "5 Amwell Row", postcode: "EC1M 9RT", city: "London", area: "Farringdon", type: "Private office", desks: 8, sqft: 610, price_desk_month: "POA", amenities: ["Wi-Fi", "Meeting rooms", "Phone booths"], status: "available", updated: "2026-11-27" },
      { ref: "HW-9104", name: "Sefton Mill", address: "22 Dray Street", postcode: "M4 9BX", city: "Manchester", area: "Ancoats", type: "Private office", desks: 12, sqft: 900, price_desk_month: 395, amenities: ["Wi-Fi", "Showers", "Bike storage"], status: "available", updated: "2026-11-26" },
      { ref: "HW-9105", name: "Tallis Works", address: "41 Corvel Street", postcode: "EC1M 9QF", city: "London", area: "Shoreditch", type: "Private office", desks: 5, sqft: 400, price_desk_month: 610, amenities: ["Wi-Fi", "Kitchen"], status: "available", updated: "2026-11-25" },
    ] },
    Quayfold: { basis: "licence fee per desk per month, plus service charge per desk per month", rows: [
      { id: "QF-9201", building: "The Corvel Building", street: "12-14 Corvel St", postcode: "EC2A9QX", town: "London", area: "Shoreditch", type: "Private office", desks: 10, size_sqft: 780, licence_fee_desk_pm: 520, service_charge_desk_pm: 125, facilities: "wifi; showers; bike store", availability: "Available now", last_checked: "2026-11-29" },
      { id: "QF-9202", building: "Aire Loom House", street: "10 Sallow Street", postcode: "LS1 9PQ", town: "Leeds", area: "City Centre", type: "Private office", desks: 16, size_sqft: 1250, licence_fee_desk_pm: 255, service_charge_desk_pm: 70, facilities: "wifi; kitchen; meeting rooms", availability: "Available now", last_checked: "2026-11-21" },
      { id: "QF-9203", building: "Fenner Yard", street: "33 Cordwell Street", postcode: "LS2 9QR", town: "Leeds", area: "City Centre", type: "Private office", desks: 8, size_sqft: 640, licence_fee_desk_pm: 240, service_charge_desk_pm: 65, facilities: "wifi; showers", availability: "Available now", last_checked: "2026-09-18" },
      { id: "QF-9204", building: "Marrable House", street: "19 Tenby Row", postcode: "EC1M 9PL", town: "London", area: "Farringdon", type: "Managed office", desks: 20, size_sqft: 1500, licence_fee_desk_pm: 560, service_charge_desk_pm: 140, facilities: "wifi; showers; roof terrace; meeting rooms", availability: "Available now", last_checked: "2026-11-30" },
      { id: "QF-9205", building: "Tallis Works", street: "41 Corvel St", postcode: "EC2A 9QF", town: "London", area: "Shoreditch", type: "Private office", desks: 5, size_sqft: 400, licence_fee_desk_pm: 480, service_charge_desk_pm: 130, facilities: "wifi; kitchen", availability: "Available now", last_checked: "2026-11-28" },
    ] },
    "Brackwell Spaces": { basis: "£ per office per month, VAT included on some rows, one row priced per person in a note", rows: [
      { code: "BW-9301", title: "Corvel Yard", addr: "30 Corvel Street", pc: "EC2A 9QB", city: "London", area: "Shoreditch", product: "Private office", workstations: 14, nia_sqft: 1050, monthly_price: 8190, vat_included: false, price_note: "", amenities: ["WiFi", "Showers", "Event space"], status: "available", let_from: null, updated: "2026-11-20" },
      { code: "BW-9302", title: "Arden Wharf", addr: "7 Lusk Quay", pc: "SE1 9AW", city: "London", area: "Southwark", product: "Private office", workstations: 6, nia_sqft: 470, monthly_price: 3540, vat_included: false, price_note: "", amenities: ["WiFi", "Kitchen", "Terrace"], status: "let", let_from: "2026-10-15", updated: "2026-11-20" },
      { code: "BW-9303", title: "Wendle House", addr: "3 Saffery Lane", pc: "SE1 9LP", city: "London", area: "Southwark", product: "Private office", workstations: 6, nia_sqft: 1450, monthly_price: 4680, vat_included: true, price_note: "", amenities: ["WiFi", "Meeting rooms"], status: "available", let_from: null, updated: "2026-11-23" },
      { code: "BW-9304", title: "Calder Exchange", addr: "9 Pellow Square", pc: "M1 9EJ", city: "Manchester", area: "City Centre", product: "Private office", workstations: 40, nia_sqft: 1100, monthly_price: 14400, vat_included: false, price_note: "", amenities: ["WiFi", "Showers", "Gym"], status: "available", let_from: null, updated: "2026-11-18" },
      { code: "BW-9305", title: "Loom House", addr: "10 Sallow St.", pc: "LS1 9PQ", city: "Leeds", area: "City Centre", product: "Private office", workstations: 16, nia_sqft: 1250, monthly_price: 6240, vat_included: true, price_note: "", amenities: [], status: "available", let_from: null, updated: "2026-11-22" },
      { code: "BW-9306", title: "Corvel Yard East", addr: "32 Corvel Street", pc: "EC2A 9QB", city: "London", area: "Shoreditch", product: "Private office", workstations: 8, nia_sqft: 600, monthly_price: 570, vat_included: false, price_note: "£570 pp/m incl. service charge", amenities: ["WiFi", "Showers"], status: "available", let_from: null, updated: "2026-11-26" },
    ] },
    Tenterly: { basis: "rent and service charge in £ per sq ft per year", rows: [
      { listing: "TT-9401", property: "Dray Street Mill", address: "22 Dray St", postcode: "M4 9BX", city: "Manchester", area: "Ancoats", kind: "Managed office", desks: 12, sqft: 900, rent_psf_pa: 42, service_psf_pa: 21.2, amenities: ["wifi", "showers", "cycle storage"], available: true, updated: "2026-11-19" },
      { listing: "TT-9402", property: "Glebe House", address: "4 Ferrant Street", postcode: "M1 9DS", city: "Manchester", area: "City Centre", kind: "Managed office", desks: 25, sqft: 1800, rent_psf_pa: 38, service_psf_pa: 18, amenities: ["wifi", "meeting rooms", "kitchen"], available: true, updated: "2026-11-28" },
      { listing: "TT-9403", property: "Tannery Point", address: "2 Wicken Road", postcode: "M11 9JD", city: "Leeds", area: "Holbeck", kind: "Managed office", desks: 18, sqft: 1350, rent_psf_pa: 30, service_psf_pa: 14, amenities: ["wifi", "parking"], available: true, updated: "2026-11-24" },
    ] },
    "Oxcombe Desk Co.": { basis: "£ per desk per week", rows: [
      { id: "OX-9501", space: "Hatch Works", address: "16 Ormond Lane", postcode: "M3 9NP", city: "Manchester", area: "City Centre", type: "Coworking desks", desks: 30, price_desk_week: 55, updated: "2026-11-25" },
      { id: "OX-9502", space: "Orrin Place", address: "88 Kestle Road", postcode: "W1W 9HD", city: "London", area: "Fitzrovia", type: "Coworking desks", desks: 40, price_desk_week: 95, amenities: ["wifi", "phone booths", "kitchen"], updated: "2026-10-22" },
      { id: "OX-9503", space: "Bramble Hall", address: "6 Sallow Street", postcode: "LS1 9PB", city: "Leeds", area: "City Centre", type: "Coworking desks", desks: 25, price_desk_week: 48, amenities: ["wifi", "kitchen"], updated: "2026-11-27" },
    ] },
  };

  // Hand check of every listing: which building it is, its price on the common basis, and what an operator must confirm.
  const GOLD = {
    "HW-9101": { b: "Halden House", price: 645, flags: [], why: "Same building as Quayfold's ‘The Corvel Building’: same street number range and postcode." },
    "HW-9102": { b: "Arden Wharf", price: 590, flags: ["stale"], why: "Says available, last updated 82 days before the feed date, and the same suite is let from 15 Oct in the Brackwell feed." },
    "HW-9103": { b: "Pellan Court", price: null, flags: ["price"], why: "Price on request: no price to compare." },
    "HW-9104": { b: "Sefton Mill", price: 395, flags: [], why: "Same building as Tenterly's ‘Dray Street Mill’." },
    "HW-9105": { b: "Tallis Works", price: 610, flags: ["postcode"], why: "Corvel Street is EC2A; EC1M puts this Shoreditch building in the Farringdon search. Same building as QF-9205." },
    "QF-9201": { b: "Halden House", price: 645, flags: [], why: "£520 licence + £125 service charge = £645, the same as Hollin's listing." },
    "QF-9202": { b: "Aire Loom House", price: 325, flags: [], why: "£255 + £70." },
    "QF-9203": { b: "Fenner Yard", price: 305, flags: ["stale"], why: "Last checked 74 days before the feed date." },
    "QF-9204": { b: "Marrable House", price: 700, flags: [], why: "Clean listing." },
    "QF-9205": { b: "Tallis Works", price: 610, flags: [], why: "Correct postcode for the building that Hollin lists under EC1M." },
    "BW-9301": { b: "Corvel Yard", price: 585, flags: [], why: "£8,190 for 14 desks. Same street as Halden House, different building." },
    "BW-9302": { b: "Arden Wharf", price: 590, flags: [], why: "£3,540 for 6 desks; let from 15 Oct, which is correct." },
    "BW-9303": { b: "Wendle House", price: 650, flags: ["desks"], why: "£4,680 includes VAT: £3,900 ex VAT for 6 desks. 1,450 sq ft for 6 desks is 242 sq ft a desk: desk count or area is wrong." },
    "BW-9304": { b: "Calder Exchange", price: 360, flags: ["desks"], why: "40 desks in 1,100 sq ft is 27.5 sq ft a desk: too many desks for the floor." },
    "BW-9305": { b: "Aire Loom House", price: 325, flags: ["amenities"], why: "£6,240 incl. VAT = £5,200 for 16 desks. No amenities listed." },
    "BW-9306": { b: "Corvel Yard East", price: 570, flags: [], why: "The note says £570 per person per month: the price is per desk, not per office. Shares a postcode with Corvel Yard but is a different building." },
    "TT-9401": { b: "Sefton Mill", price: 395, flags: [], why: "(£42 + £21.20) × 900 sq ft ÷ 12 months ÷ 12 desks = £395." },
    "TT-9402": { b: "Glebe House", price: 336, flags: [], why: "(£38 + £18) × 1,800 ÷ 12 ÷ 25 = £336." },
    "TT-9403": { b: "Tannery Point", price: 275, flags: ["postcode"], why: "City is Leeds but the postcode is a Manchester district, so the listing lands in the wrong city search." },
    "OX-9501": { b: "Hatch Works", price: 238.33, flags: ["amenities"], why: "£55 a week × 52 ÷ 12. No amenities field at all." },
    "OX-9502": { b: "Orrin Place", price: 411.67, flags: [], why: "Updated 40 days ago, but it is a coworking desk pool, not one suite that can be let in one go: not stale." },
    "OX-9503": { b: "Bramble Hall", price: 208, flags: [], why: "Same street as Aire Loom House, different number and postcode: a different building." },
  };
  const FLAG_NAMES = { postcode: "postcode does not match area or city", stale: "availability may be stale", desks: "desk count does not fit the floor area", amenities: "amenities missing", price: "no price" };

  // Simplified postcode district table for the demo (district -> city, search area).
  const DISTRICTS = { EC2A: ["London", "Shoreditch"], EC1M: ["London", "Farringdon"], SE1: ["London", "Southwark"], W1W: ["London", "Fitzrovia"],
    M1: ["Manchester", "City Centre"], M3: ["Manchester", "City Centre"], M4: ["Manchester", "Ancoats"], M11: ["Manchester", "East Manchester"],
    LS1: ["Leeds", "City Centre"], LS2: ["Leeds", "City Centre"], LS11: ["Leeds", "Holbeck"] };

  // Step 1: one adapter per feed into a common record. Price basis: GBP per desk per month, service charge in, VAT out.
  const r2 = (v) => Math.round(v * 100) / 100;
  const ADAPT = {
    "Hollin Works": (x) => ({ id: x.ref, name: x.name, street: x.address, postcode: x.postcode, city: x.city, area: x.area, type: x.type, desks: x.desks, sqft: x.sqft,
      quote: typeof x.price_desk_month === "number" ? `£${x.price_desk_month} /desk/mo` : String(x.price_desk_month), price: typeof x.price_desk_month === "number" ? x.price_desk_month : null,
      amenities: x.amenities, status: x.status, updated: x.updated, raw: x.price_desk_month }),
    Quayfold: (x) => ({ id: x.id, name: x.building, street: x.street, postcode: x.postcode, city: x.town, area: x.area, type: x.type, desks: x.desks, sqft: x.size_sqft,
      quote: `£${x.licence_fee_desk_pm} + £${x.service_charge_desk_pm} service /desk/mo`, price: x.licence_fee_desk_pm + x.service_charge_desk_pm,
      amenities: (x.facilities || "").split(";").map((s) => s.trim()).filter(Boolean), status: /available/i.test(x.availability) ? "available" : "let", updated: x.last_checked, raw: x.licence_fee_desk_pm }),
    "Brackwell Spaces": (x) => { let p = x.monthly_price; if (x.vat_included) p = p / 1.2; const perHead = /\b(pp|per person|per desk)\b|pp\/m/i.test(x.price_note || "");
      return { id: x.code, name: x.title, street: x.addr, postcode: x.pc, city: x.city, area: x.area, type: x.product, desks: x.workstations, sqft: x.nia_sqft,
        quote: `£${x.monthly_price.toLocaleString("en-GB")} /${perHead ? "person" : "office"}/mo${x.vat_included ? " incl. VAT" : ""}`, price: r2(perHead ? p : p / x.workstations),
        amenities: x.amenities || [], status: x.status, updated: x.updated, raw: x.monthly_price }; },
    Tenterly: (x) => ({ id: x.listing, name: x.property, street: x.address, postcode: x.postcode, city: x.city, area: x.area, type: x.kind, desks: x.desks, sqft: x.sqft,
      quote: `£${x.rent_psf_pa} + £${x.service_psf_pa} service /sq ft/yr`, price: r2(((x.rent_psf_pa + x.service_psf_pa) * x.sqft) / 12 / x.desks),
      amenities: x.amenities || [], status: x.available ? "available" : "let", updated: x.updated, raw: x.rent_psf_pa }),
    "Oxcombe Desk Co.": (x) => ({ id: x.id, name: x.space, street: x.address, postcode: x.postcode, city: x.city, area: x.area, type: x.type, desks: x.desks, sqft: null,
      quote: `£${x.price_desk_week} /desk/week`, price: r2((x.price_desk_week * 52) / 12), amenities: x.amenities || [], status: "available", updated: x.updated, raw: x.price_desk_week }),
  };
  const LISTINGS = Object.entries(FEEDS).flatMap(([op, f]) => f.rows.map((x) => ({ op, ...ADAPT[op](x) })));

  // Step 2: matching helpers.
  const normPc = (p) => { const s = String(p || "").toUpperCase().replace(/\s+/g, ""); return s.length > 3 ? s.slice(0, -3) + " " + s.slice(-3) : s; };
  const district = (p) => normPc(p).split(" ")[0];
  const sector = (p) => { const n = normPc(p); return n.slice(0, n.length - 2); };
  function parseStreet(s) {
    const t = String(s).toLowerCase().replace(/[.,]/g, " ").replace(/\bst\b/g, "street").replace(/\brd\b/g, "road").replace(/\s+/g, " ").trim();
    const m = t.match(/^(\d+)(?:\s*-\s*(\d+))?\s+(.*)$/); if (!m) return { nums: [], name: t };
    const a = +m[1], b = m[2] ? +m[2] : a; const nums = []; for (let i = a; i <= b; i++) nums.push(i); return { nums, name: m[3] };
  }
  const STOP = new Set(["the", "building", "ltd", "spaces"]);
  const toks = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w)));
  const jacc = (a, b) => { const A = toks(a), B = toks(b); const i = [...A].filter((x) => B.has(x)).length; return A.size + B.size - i ? i / (A.size + B.size - i) : 0; };
  function pairScore(a, b) {
    const pc = normPc(a.postcode) === normPc(b.postcode) ? 0.5 : sector(a.postcode) === sector(b.postcode) ? 0.2 : 0;
    const sa = parseStreet(a.street), sb = parseStreet(b.street);
    const st = sa.name === sb.name && sa.nums.some((n) => sb.nums.includes(n)) ? 0.3 : 0;
    const nm = 0.2 * jacc(a.name, b.name);
    return { pc, st, nm: r2(nm), total: r2(pc + st + nm) };
  }

  // Step 3: the pipeline, with its three tunable thresholds.
  function pipeline(cfg) {
    const L = LISTINGS, parent = L.map((_, i) => i), find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const pairs = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      if (L[i].city.toLowerCase() !== L[j].city.toLowerCase()) continue;
      const s = pairScore(L[i], L[j]); if (s.total < 0.2) continue;
      const merge = s.total >= cfg.merge; pairs.push({ a: L[i], b: L[j], s, merge }); if (merge) parent[find(i)] = find(j);
    }
    const cluster = {}; L.forEach((x, i) => (cluster[x.id] = L[find(i)].id));
    const out = {};
    L.forEach((x) => {
      const f = [];
      const d = DISTRICTS[district(x.postcode)];
      if (!d || d[0] !== x.city || d[1] !== x.area) f.push("postcode");
      const peers = L.filter((y) => y !== x && cluster[y.id] === cluster[x.id]);
      const contradicted = x.status === "available" && peers.some((y) => y.status === "let" && y.updated > x.updated);
      if (x.status === "available" && (days(x.updated) > cfg.stale || contradicted)) f.push("stale");
      if (x.sqft && x.desks) { const per = x.sqft / x.desks; if (per < cfg.minSq || per > cfg.maxSq) f.push("desks"); }
      if (!x.amenities || !x.amenities.length) f.push("amenities");
      if (x.price == null) f.push("price");
      out[x.id] = { building: cluster[x.id], price: x.price, flags: f };
    });
    return { out, pairs };
  }
  // Baseline: the feeds as received. Exact name and postcode match, prices taken at face value.
  function asReceived() {
    const out = {}, seen = {};
    LISTINGS.forEach((x) => { const k = x.name.toLowerCase() + "|" + x.postcode; seen[k] = seen[k] || x.id;
      const f = []; if (!x.amenities || !x.amenities.length) f.push("amenities"); if (x.price == null) f.push("price");
      out[x.id] = { building: seen[k], price: typeof x.raw === "number" ? x.raw : null, flags: f }; });
    return { out, pairs: [] };
  }

  // Step 4: score any output against the hand check.
  function score(out) {
    const ids = Object.keys(GOLD); const res = { dup: { tp: 0, fp: 0, fn: 0, n: 0 }, price: { ok: 0, n: ids.length, wrong: [] }, flags: {}, listing: { tp: 0, fp: 0, fn: 0, n: 0 } };
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const g = GOLD[ids[i]].b === GOLD[ids[j]].b, o = out[ids[i]] && out[ids[j]] && out[ids[i]].building === out[ids[j]].building;
      if (g) res.dup.n++; if (g && o) res.dup.tp++; else if (o) res.dup.fp++; else if (g) res.dup.fn++;
    }
    Object.keys(FLAG_NAMES).forEach((k) => (res.flags[k] = { tp: 0, fp: 0, fn: 0 }));
    ids.forEach((id) => {
      const g = GOLD[id], o = out[id] || { flags: [] };
      const ok = g.price == null ? o.price == null : o.price != null && Math.abs(o.price - g.price) <= 1; if (ok) res.price.ok++; else res.price.wrong.push(id);
      Object.keys(FLAG_NAMES).forEach((k) => { const a = g.flags.includes(k), b = (o.flags || []).includes(k); if (a && b) res.flags[k].tp++; else if (b) res.flags[k].fp++; else if (a) res.flags[k].fn++; });
      const a = g.flags.length > 0, b = (o.flags || []).length > 0; if (a) res.listing.n++; if (a && b) res.listing.tp++; else if (b) res.listing.fp++; else if (a) res.listing.fn++;
    });
    return res;
  }

  const median = (xs) => { const s = xs.filter((v) => v != null).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  // One price per building: the mean of its listings' prices (available or let).
  function cityMedians(out, priceOf) {
    const res = {};
    for (const city of ["London", "Manchester", "Leeds"]) {
      const groups = {}; LISTINGS.filter((x) => x.city === city).forEach((x) => { const k = out[x.id].building; const p = priceOf(x); if (p == null) return; (groups[k] = groups[k] || []).push(p); });
      res[city] = median(Object.values(groups).map((ps) => ps.reduce((a, b) => a + b, 0) / ps.length));
    }
    return res;
  }
  function chart(series) {
    const cities = ["London", "Manchester", "Leeds"], names = Object.keys(series), cols = ["#c08a2c", "#2f5bea", "#1f7a4d"];
    const W = 640, H = 230, L = 52, B = 28, T = 10, max = Math.max(...names.flatMap((n) => cities.map((c) => series[n][c] || 0))) * 1.1;
    const gw = (W - L - 10) / cities.length, bw = (gw - 30) / names.length, y = (v) => T + (1 - v / max) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Median price per desk per month by city">`;
    for (let i = 0; i <= 4; i++) { const v = (max * i) / 4; s += `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">£${Math.round(v)}</text>`; }
    cities.forEach((c, ci) => { names.forEach((n, ni) => { const v = series[n][c] || 0, x = L + ci * gw + 15 + ni * bw;
      s += `<rect x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${(H - B - y(v)).toFixed(1)}" fill="${cols[ni]}"><title>${n}, ${c}: £${v.toFixed(0)}</title></rect><text x="${(x + (bw - 4) / 2).toFixed(1)}" y="${(y(v) - 4).toFixed(1)}" font-size="10.5" text-anchor="middle" fill="#17181c">${Math.round(v)}</text>`; });
      s += `<text x="${L + ci * gw + gw / 2}" y="${H - 8}" font-size="12" text-anchor="middle" fill="#5d6170">${c}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n, i) => `<span><span style="display:inline-block;width:11px;height:11px;background:${cols[i]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }

  let feedTab = Object.keys(FEEDS)[0];
  const cfgNow = () => ({ merge: +document.getElementById("spy-merge").value, stale: +document.getElementById("spy-stale").value, minSq: +document.getElementById("spy-min").value, maxSq: +document.getElementById("spy-max").value });
  const pr = (a, b) => `<span class="mono">${a}/${b}</span>`;

  function render() {
    const cfg = cfgNow();
    document.getElementById("spy-merge-v").textContent = cfg.merge.toFixed(2); document.getElementById("spy-stale-v").textContent = cfg.stale;
    document.getElementById("spy-min-v").textContent = cfg.minSq; document.getElementById("spy-max-v").textContent = cfg.maxSq;
    const run = pipeline(cfg), base = asReceived(), s = score(run.out), sb = score(base.out);
    const fl = Object.values(s.flags).reduce((a, f) => ({ tp: a.tp + f.tp, fp: a.fp + f.fp, fn: a.fn + f.fn }), { tp: 0, fp: 0, fn: 0 });
    document.getElementById("spy-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Same-building pairs merged</div><div class="stat">${s.dup.tp}/${s.dup.n}</div><div class="note">${s.dup.fp} pair${s.dup.fp === 1 ? "" : "s"} merged that are different buildings. ${LISTINGS.length} listings become ${new Set(Object.values(run.out).map((o) => o.building)).size} buildings (hand check: ${new Set(Object.values(GOLD).map((g) => g.b)).size}).</div></div>
      <div class="card"><div class="label">Prices on one basis</div><div class="stat">${s.price.ok}/${s.price.n}</div><div class="note">Within £1 of the hand-worked £ per desk per month, service charge in, VAT out.</div></div>
      <div class="card"><div class="label">Listings for an operator to confirm</div><div class="stat">${s.listing.tp}/${s.listing.n}</div><div class="note">${s.listing.fn} missed, ${s.listing.fp} flagged that the hand check passes. Flag by flag: ${fl.tp} right, ${fl.fp} false alarm${fl.fp === 1 ? "" : "s"}, ${fl.fn} missed.</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Check</th><th>This pipeline: caught</th><th>false alarms</th><th>missed</th><th>Feeds as received: caught</th></tr>
      <tr><td>Same building listed twice (pairs)</td><td>${pr(s.dup.tp, s.dup.n)}</td><td class="mono">${s.dup.fp}</td><td class="mono">${s.dup.fn}</td><td>${pr(sb.dup.tp, sb.dup.n)}</td></tr>
      <tr><td>Price on one basis (listings)</td><td>${pr(s.price.ok, s.price.n)}</td><td></td><td class="mono">${s.price.wrong.length}</td><td>${pr(sb.price.ok, sb.price.n)}</td></tr>
      ${Object.entries(FLAG_NAMES).map(([k, n]) => { const f = s.flags[k], g = sb.flags[k]; return `<tr><td>${esc(n)}</td><td>${pr(f.tp, f.tp + f.fn)}</td><td class="mono">${f.fp}</td><td class="mono">${f.fn}</td><td>${pr(g.tp, g.tp + g.fn)}</td></tr>`; }).join("")}</table></div>`;

    const gold = {}; Object.entries(GOLD).forEach(([id, g]) => (gold[id] = { building: g.b }));
    document.getElementById("spy-chart").innerHTML = chart({ "Prices as quoted, no merging": cityMedians(base.out, (x) => (typeof x.raw === "number" ? x.raw : null)), "This pipeline": cityMedians(run.out, (x) => run.out[x.id].price), "Hand check": cityMedians(gold, (x) => GOLD[x.id].price) });

    // Merged table, one block per building as the pipeline sees it.
    const byB = {}; LISTINGS.forEach((x) => (byB[run.out[x.id].building] = byB[run.out[x.id].building] || []).push(x));
    const rows = Object.values(byB).map((xs) => xs.map((x, i) => {
      const o = run.out[x.id], g = GOLD[x.id];
      const sameOk = xs.every((y) => GOLD[y.id].b === g.b) && LISTINGS.filter((y) => GOLD[y.id].b === g.b).every((y) => xs.includes(y));
      const priceOk = g.price == null ? o.price == null : o.price != null && Math.abs(o.price - g.price) <= 1;
      const flags = [...new Set(o.flags.concat(g.flags))].map((k) => { const a = g.flags.includes(k), b = o.flags.includes(k); return `<span class="pill ${a && b ? "warn" : "bad"}" title="${a && b ? "caught" : a ? "missed" : "false alarm"}">${esc(FLAG_NAMES[k])}${a && b ? "" : a ? " (missed)" : " (false alarm)"}</span>`; }).join(" ");
      return `<tr${i === 0 ? ' style="border-top:2px solid #d6d3c9"' : ""}><td>${i === 0 ? `<b>${esc(x.city)}</b><br>${xs.length > 1 ? `<span class="pill info">${xs.length} listings merged</span>` : ""}${sameOk ? "" : ' <span class="pill bad">merge wrong</span>'}` : ""}</td>
        <td><b>${esc(x.name)}</b><br><span class="small">${esc(x.street)}, ${esc(normPc(x.postcode))} · ${esc(x.area)}</span><br><span class="note small">${esc(x.op)} · <span class="mono">${esc(x.id)}</span></span></td>
        <td class="small">${esc(x.type)}<br>${x.desks} desks${x.sqft ? ` · ${x.sqft.toLocaleString("en-GB")} sq ft` : ""}<br>${x.status === "let" ? '<span class="pill bad">let</span>' : '<span class="pill good">available</span>'} <span class="note">updated ${days(x.updated)} d ago</span></td>
        <td class="small"><span class="note">${esc(x.quote)}</span><br><b class="mono">${gbp(o.price)}</b> ${priceOk ? "" : `<span class="pill bad">should be ${gbp(g.price)}</span>`}</td>
        <td class="small">${flags || '<span class="note">none</span>'}<div class="note" style="margin-top:4px">${esc(g.why)}</div></td></tr>`;
    }).join("")).join("");
    document.getElementById("spy-table").innerHTML = `<div class="tablewrap"><table><tr><th>Building</th><th>Listing</th><th>Space</th><th>Quoted, then £/desk/month</th><th>Flags and hand check</th></tr>${rows}</table></div>`;

    document.getElementById("spy-pairs").innerHTML = `<div class="tablewrap"><table><tr><th>Listing pair (same city)</th><th>Postcode</th><th>Street and number</th><th>Name</th><th>Score</th><th>Pipeline</th><th>Hand check</th></tr>${run.pairs.filter((p) => p.s.total >= 0.25 || GOLD[p.a.id].b === GOLD[p.b.id].b).sort((a, b) => b.s.total - a.s.total).map((p) => { const g = GOLD[p.a.id].b === GOLD[p.b.id].b; return `<tr${g === p.merge ? "" : ' style="background:var(--bad-soft)"'}><td class="small">${esc(p.a.name)} <span class="note">(${esc(p.a.op)})</span><br>${esc(p.b.name)} <span class="note">(${esc(p.b.op)})</span></td><td class="mono">${p.s.pc}</td><td class="mono">${p.s.st}</td><td class="mono">${p.s.nm}</td><td class="mono"><b>${p.s.total}</b></td><td>${p.merge ? '<span class="pill info">merged</span>' : '<span class="note">kept apart</span>'}</td><td>${g ? "same building" : "different"}</td></tr>`; }).join("")}</table></div>`;
  }

  function renderFeed() {
    document.getElementById("spy-ftabs").innerHTML = Object.keys(FEEDS).map((k) => `<button class="${k === feedTab ? "on" : ""}" data-f="${esc(k)}">${esc(k)}</button>`).join("");
    document.querySelectorAll("#spy-ftabs button").forEach((b) => (b.onclick = () => { feedTab = b.dataset.f; renderFeed(); }));
    const f = FEEDS[feedTab];
    document.getElementById("spy-feed").innerHTML = `<p class="small">Price basis in this feed: <b>${esc(f.basis)}</b>. ${f.rows.length} rows, exported ${FEED_DATE}.</p><pre style="max-height:320px">${esc(JSON.stringify(f.rows, null, 1))}</pre>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    ["spy-merge", "spy-stale", "spy-min", "spy-max"].forEach((id) => (document.getElementById(id).oninput = render));
    renderFeed(); render();
  });
})();
