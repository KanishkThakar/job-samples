/* Configurator to build-sheet test set (demo). An invented door, cabinet and millwork shop with its product rules,
   two price lists and two dealer pricing tiers, and thirteen sample orders with hard cases planted on purpose: a door
   at the width where the stile and rail formula changes, a door over the size limit, a finish not offered on the
   chosen species, decimal, fractional and metric inputs, a reorder after the price list changed, a dealer discount
   stacked on a promotion, and plain orders. Every order carries a hand-marked build sheet (price, parts list, cut
   dimensions, board feet, sheets). Each configurator build is a set of behaviours run through the same product rules,
   and its build sheets are compared with the marked ones. All lengths are kept as whole sixteenths of an inch and all
   money as whole cents, so no rounding drifts. Shop, accounts, prices and orders are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const rhu = (p, q) => Math.floor((2 * p + q) / (2 * q)); // p / q rounded half up, p >= 0, q > 0 (integers)
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const fin = (n) => { const w = Math.floor(n / 16), r = n % 16, g = gcd(r, 16); return r ? (w ? `${w} ${r / g}/${16 / g}` : `${r / g}/${16 / g}`) : String(w); };
  const mmOf = (n) => { const t = rhu(n * 15875, 1000); return `${Math.floor(t / 10)}.${t % 10}`; }; // 1/16 in = 1.5875 mm, shown to 0.1 mm
  const money = (c) => "$" + (Math.floor(c / 100)).toLocaleString("en-US") + "." + String(c % 100).padStart(2, "0");

  // ---------- Invented product rules for Quillhaven Woodworks ----------
  const SPECIES = ["Hard maple", "Red oak", "Cherry", "Walnut", "Poplar"];
  const OFFERED = { // finishes offered on each species
    "Hard maple": ["Unfinished", "Clear coat", "Honey stain", "White paint"],
    "Red oak": ["Unfinished", "Clear coat", "Honey stain", "Espresso stain"],
    "Cherry": ["Unfinished", "Clear coat"],
    "Walnut": ["Unfinished", "Clear coat"],
    "Poplar": ["Unfinished", "White paint"],
  };
  const PROFILES = { "Ogee base 5 1/4": { blankW: 88 }, "Cove crown 3 5/8": { blankW: 68 } }; // blank widths in 1/16 in
  const BOX = ["Maple plywood", "Birch plywood"];
  const LISTS = {
    A: { name: "Price list A", from: "1 Mar 2026",
      doorSqft: { "Hard maple": 1450, "Red oak": 1300, "Cherry": 1750, "Walnut": 2100, "Poplar": 1100 },
      finSqft: { "Unfinished": 0, "Clear coat": 300, "Honey stain": 450, "Espresso stain": 450, "White paint": 550 },
      boxInch: { "Maple plywood": 900, "Birch plywood": 800 }, shelf: 1800,
      lf: { "Ogee base 5 1/4": { "Hard maple": 820, "Red oak": 760, "Cherry": 980, "Walnut": 1150, "Poplar": 520 }, "Cove crown 3 5/8": { "Hard maple": 700, "Red oak": 650, "Cherry": 850, "Walnut": 1000, "Poplar": 450 } },
      finLf: { "Unfinished": 0, "Clear coat": 60, "Honey stain": 90, "Espresso stain": 90, "White paint": 110 } },
    B: { name: "Price list B", from: "1 Sep 2026",
      doorSqft: { "Hard maple": 1550, "Red oak": 1400, "Cherry": 1900, "Walnut": 2300, "Poplar": 1150 },
      finSqft: { "Unfinished": 0, "Clear coat": 325, "Honey stain": 475, "Espresso stain": 475, "White paint": 600 },
      boxInch: { "Maple plywood": 975, "Birch plywood": 850 }, shelf: 1950,
      lf: { "Ogee base 5 1/4": { "Hard maple": 870, "Red oak": 800, "Cherry": 1050, "Walnut": 1250, "Poplar": 550 }, "Cove crown 3 5/8": { "Hard maple": 740, "Red oak": 690, "Cherry": 900, "Walnut": 1080, "Poplar": 475 } },
      finLf: { "Unfinished": 0, "Clear coat": 65, "Honey stain": 95, "Espresso stain": 95, "White paint": 120 } },
  };
  const CURRENT = "B";
  const RULES = [
    "Sizes are entered in inches (15 1/2, 15-1/2 or 15.5) or millimetres (394 mm) and snap to the nearest 1/16 in, half up. 1 in = 25.4 mm.",
    "Shaker door: stiles and rails 2 1/4 in wide, or 3 in when the door is wider than 24 in. Width 6 to 30 in, height 8 to 48 in; anything outside is rejected, never resized.",
    "Door parts: 2 stiles at door height; 2 rails at width minus 2 stiles plus 3/4 in of tenon; 1 panel at the opening plus 3/4 in of groove, less 1/8 in clearance, from 1/4 in plywood.",
    "Door price per door: area in sq ft (at least 1.5) times species rate plus finish rate, rounded to the cent.",
    "Base cabinet: width 9 to 36 in in 3 in steps, 34 1/2 in high, 24 in deep, 3/4 in plywood box. Doors are 30 in high, 1 door up to 24 in wide (width less 1/8 in), 2 doors above (each half of width less 1/4 in).",
    "Moulding: priced by linear foot of finished length; each piece is cut from a 4/4 blank 1 in longer. Pieces 12 to 144 in.",
    "Board feet use 1 in nominal thickness for 4/4 stock: thickness x width x length in inches / 144.",
    "Sheets are 48 x 96 in with the grain along the 96 in side, 1/8 in kerf between parts, one part size per sheet group.",
    "Reorders are priced at today's price list. Dealer tier and promotion compound, never add, and the combined discount stops at 25%. The door promotion covers door lines only.",
  ];

  // ---------- Sample orders (the configuration exactly as the buyer entered it) ----------
  const RETAIL = { name: "Retail web order", tier: 0 };
  const ORDERS = [
    { id: "9101", trap: "plain order", account: RETAIL, lines: [{ product: "door", species: "Hard maple", finish: "Clear coat", w: "15 1/2", h: "30", qty: 4 }] },
    { id: "9102", trap: "formula edge", account: RETAIL, lines: [{ product: "door", species: "Red oak", finish: "Honey stain", w: "24", h: "36", qty: 2 }] },
    { id: "9103", trap: "formula edge", account: RETAIL, lines: [{ product: "door", species: "Cherry", finish: "Clear coat", w: "28 1/2", h: "40", qty: 2 }] },
    { id: "9104", trap: "size limit", account: RETAIL, lines: [{ product: "door", species: "Hard maple", finish: "White paint", w: "30 3/8", h: "42", qty: 1 }] },
    { id: "9105", trap: "species and finish", account: RETAIL, lines: [{ product: "door", species: "Walnut", finish: "White paint", w: "18", h: "24", qty: 3 }] },
    { id: "9106", trap: "decimal input", account: RETAIL, lines: [{ product: "door", species: "Cherry", finish: "Clear coat", w: "17.3", h: "22.25", qty: 6 }] },
    { id: "9107", trap: "fraction input", account: RETAIL, lines: [{ product: "door", species: "Poplar", finish: "White paint", w: "11-7/8", h: "23-7/8", qty: 8 }] },
    { id: "9108", trap: "metric input", account: RETAIL, lines: [{ product: "moulding", profile: "Ogee base 5 1/4", species: "Red oak", finish: "Honey stain", len: "2400 mm", qty: 6 }] },
    { id: "9109", trap: "reorder after price change", account: RETAIL, lines: [{ product: "cabinet", box: "Maple plywood", w: "30", shelves: 1, species: "Hard maple", finish: "Clear coat", qty: 2, reorder: { of: "9031", date: "14 Apr 2026", list: "A" } }] },
    { id: "9110", trap: "dealer discount + promo", account: { name: "Brindlecombe Kitchens", tier: 15 }, promo: { name: "Door promo", pct: 10 }, lines: [
      { product: "door", species: "Red oak", finish: "Espresso stain", w: "21 3/4", h: "30", qty: 6 },
      { product: "moulding", profile: "Cove crown 3 5/8", species: "Red oak", finish: "Espresso stain", len: "96", qty: 4 }] },
    { id: "9111", trap: "dealer discount + promo", account: { name: "Harrowmere Cabinet Co", tier: 20 }, promo: { name: "Door promo", pct: 10 }, lines: [{ product: "door", species: "Hard maple", finish: "Honey stain", w: "14", h: "36", qty: 9 }] },
    { id: "9112", trap: "plain order", account: RETAIL, lines: [{ product: "cabinet", box: "Birch plywood", w: "18", shelves: 2, species: "Poplar", finish: "White paint", qty: 1 }] },
    { id: "9113", trap: "plain order", account: RETAIL, lines: [{ product: "moulding", profile: "Cove crown 3 5/8", species: "Poplar", finish: "Unfinished", len: "96", qty: 5 }] },
  ];

  // ---------- Hand-marked build sheets (cents; lengths as written on the sheet, inches) ----------
  // cut rows: [line, part, material, qty, length, width]; sheets: material -> count; bf: board feet to 2 decimals.
  const GOLD = {
    "9101": {"status":"accepted","total":24220,"lines":[24220],"cut":[["L1","Stile","Hard maple 4/4 solid",8,"30","2 1/4"],["L1","Rail","Hard maple 4/4 solid",8,"11 3/4","2 1/4"],["L1","Panel","1/4 in Hard maple plywood",4,"26 1/8","11 5/8"]],"bf":"5.22","sheets":{"1/4 in Hard maple plywood":1}},
    "9102": {"status":"accepted","total":22500,"lines":[22500],"cut":[["L1","Stile","Red oak 4/4 solid",4,"36","2 1/4"],["L1","Rail","Red oak 4/4 solid",4,"20 1/4","2 1/4"],["L1","Panel","1/4 in Red oak plywood",2,"32 1/8","20 1/8"]],"bf":"3.52","sheets":{"1/4 in Red oak plywood":1}},
    "9103": {"status":"accepted","total":35230,"lines":[35230],"cut":[["L1","Stile","Cherry 4/4 solid",4,"40","3"],["L1","Rail","Cherry 4/4 solid",4,"23 1/4","3"],["L1","Panel","1/4 in Cherry plywood",2,"34 5/8","23 1/8"]],"bf":"5.27","sheets":{"1/4 in Cherry plywood":1}},
    "9104": {"status":"rejected","reason":"Width 30 3/8 in is outside 6 to 30 in"},
    "9105": {"status":"rejected","reason":"White paint is not offered on Walnut"},
    "9106": {"status":"accepted","total":35712,"lines":[35712],"cut":[["L1","Stile","Cherry 4/4 solid",12,"22 1/4","2 1/4"],["L1","Rail","Cherry 4/4 solid",12,"13 9/16","2 1/4"],["L1","Panel","1/4 in Cherry plywood",6,"18 3/8","13 7/16"]],"bf":"6.71","sheets":{"1/4 in Cherry plywood":1}},
    "9107": {"status":"accepted","total":27568,"lines":[27568],"cut":[["L1","Stile","Poplar 4/4 solid",16,"23 7/8","2 1/4"],["L1","Rail","Poplar 4/4 solid",16,"8 1/8","2 1/4"],["L1","Panel","1/4 in Poplar plywood",8,"20","8"]],"bf":"8.00","sheets":{"1/4 in Poplar plywood":1}},
    "9108": {"status":"accepted","total":42288,"lines":[42288],"cut":[["L1","Moulding blank","Red oak 4/4 solid",6,"95 1/2","5 1/2"]],"bf":"21.89","sheets":{}},
    "9109": {"status":"accepted","total":85644,"lines":[85644],"cut":[["L1","Side","3/4 in Maple plywood",4,"34 1/2","24"],["L1","Bottom","3/4 in Maple plywood",2,"28 1/2","23 1/4"],["L1","Back","3/4 in Maple plywood",2,"33 3/4","28 1/2"],["L1","Stretcher","3/4 in Maple plywood",4,"28 1/2","4"],["L1","Shelf","3/4 in Maple plywood",2,"28 7/16","22 1/2"],["L1","Stile","Hard maple 4/4 solid",8,"30","2 1/4"],["L1","Rail","Hard maple 4/4 solid",8,"11 1/8","2 1/4"],["L1","Panel","1/4 in Hard maple plywood",4,"26 1/8","11"]],"bf":"5.14","sheets":{"3/4 in Maple plywood":6,"1/4 in Hard maple plywood":1}},
    "9110": {"status":"accepted","total":60349,"lines":[38997,21352],"cut":[["L1","Stile","Red oak 4/4 solid",12,"30","2 1/4"],["L1","Rail","Red oak 4/4 solid",12,"18","2 1/4"],["L1","Panel","1/4 in Red oak plywood",6,"26 1/8","17 7/8"],["L2","Moulding blank","Red oak 4/4 solid",4,"97","4 1/4"]],"bf":"20.45","sheets":{"1/4 in Red oak plywood":1}},
    "9111": {"status":"accepted","total":47844,"lines":[47844],"cut":[["L1","Stile","Hard maple 4/4 solid",18,"36","2 1/4"],["L1","Rail","Hard maple 4/4 solid",18,"10 1/4","2 1/4"],["L1","Panel","1/4 in Hard maple plywood",9,"32 1/8","10 1/8"]],"bf":"13.01","sheets":{"1/4 in Hard maple plywood":2}},
    "9112": {"status":"accepted","total":25717,"lines":[25717],"cut":[["L1","Side","3/4 in Birch plywood",2,"34 1/2","24"],["L1","Bottom","3/4 in Birch plywood",1,"16 1/2","23 1/4"],["L1","Back","3/4 in Birch plywood",1,"33 3/4","16 1/2"],["L1","Stretcher","3/4 in Birch plywood",2,"16 1/2","4"],["L1","Shelf","3/4 in Birch plywood",2,"16 7/16","22 1/2"],["L1","Stile","Poplar 4/4 solid",2,"30","2 1/4"],["L1","Rail","Poplar 4/4 solid",2,"14 1/8","2 1/4"],["L1","Panel","1/4 in Poplar plywood",1,"26 1/8","14"]],"bf":"1.38","sheets":{"3/4 in Birch plywood":5,"1/4 in Poplar plywood":1}},
    "9113": {"status":"accepted","total":19000,"lines":[19000],"cut":[["L1","Moulding blank","Poplar 4/4 solid",5,"97","4 1/4"]],"bf":"14.31","sheets":{}},
  };

  // ---------- Configurator builds as behaviours ----------
  const CORRECT = { dec: "snap", hyphen: "fraction", metric: "snap", wide: "gt24", limits: "reject", pairs: "check", reorder: "current", disc: "cap", promo: "door", grain: "keep", kerf: "with" };
  const BUILDS = {
    "Build 41": { dec: "truncate", hyphen: "fraction", metric: "whole", wide: "ge24", limits: "reject", pairs: "check", reorder: "stored", disc: "add", promo: "door", grain: "keep", kerf: "with" },
    "Build 42": { dec: "snap", hyphen: "fraction", metric: "snap", wide: "gt24", limits: "reject", pairs: "skip", reorder: "current", disc: "compound", promo: "all", grain: "keep", kerf: "with" },
  };
  const OPTIONS = {
    dec: [["snap", "round to the nearest 1/16 in"], ["truncate", "cut down to the 1/16 in below"]],
    hyphen: [["fraction", "read 23-7/8 as 23 7/8"], ["minus", "read 23-7/8 as 23 minus 7/8"]],
    metric: [["snap", "convert, nearest 1/16 in"], ["whole", "convert, round down to whole inches"]],
    wide: [["gt24", "3 in stiles when wider than 24 in"], ["ge24", "3 in stiles from 24 in"]],
    limits: [["reject", "reject sizes over the limit"], ["clamp", "clamp to the limit and build"]],
    pairs: [["check", "check species and finish pairs"], ["skip", "no pair check"]],
    reorder: [["current", "reprice at today's list"], ["stored", "reuse the stored price"]],
    disc: [["cap", "compound, stop at 25%"], ["compound", "compound, no cap"], ["add", "add the two percentages"]],
    promo: [["door", "door lines only"], ["all", "every line"]],
    grain: [["keep", "grain along the 96 in side"], ["rotate", "rotate parts for better yield"]],
    kerf: [["with", "1/8 in kerf between parts"], ["none", "no kerf allowance"]],
  };
  const LABEL = { dec: "Decimal inches", hyphen: "Hyphen fractions", metric: "Millimetre input", wide: "Wide door formula", limits: "Size limits", pairs: "Species and finish", reorder: "Reorders", disc: "Tier + promotion", promo: "Promotion applies to", grain: "Sheet grain", kerf: "Saw kerf" };
  let custom = Object.assign({}, BUILDS["Build 42"]);

  // Parse a length as typed into whole sixteenths of an inch.
  function parseLen(raw, b) {
    const s = String(raw).trim().toLowerCase();
    let m = s.match(/^(\d+)(?:\.(\d+))?\s*mm$/);
    if (m) {
      const den = Math.pow(10, (m[2] || "").length), num = +(m[1] + (m[2] || "")); // mm = num / den
      return b.metric === "whole" ? Math.floor((num * 10) / (den * 254)) * 16 : rhu(num * 160, den * 254);
    }
    m = s.match(/^(\d+)(\s+|-)(\d+)\/(\d+)$/);
    if (m) {
      const whole = +m[1], a = +m[3], d = +m[4], sign = m[2] === "-" && b.hyphen === "minus" ? -1 : 1;
      const num = whole * d + sign * a; // inches = num / d
      return b.dec === "truncate" ? Math.floor((num * 16) / d) : rhu(num * 16, d);
    }
    m = s.match(/^(\d+)\/(\d+)$/);
    if (m) return b.dec === "truncate" ? Math.floor((+m[1] * 16) / +m[2]) : rhu(+m[1] * 16, +m[2]);
    m = s.match(/^(\d+)(?:\.(\d+))?$/);
    if (m) {
      const den = Math.pow(10, (m[2] || "").length), num = +(m[1] + (m[2] || ""));
      return b.dec === "truncate" ? Math.floor((num * 16) / den) : rhu(num * 16, den);
    }
    return null;
  }

  const SQFT16 = 36864; // (16 x 16) x 144: sixteenth-inch squared per square foot
  function doorUnit(W, H, sp, fi, L) { return rhu(Math.max(W * H, 1.5 * SQFT16) * (L.doorSqft[sp] + L.finSqft[fi]), SQFT16); }
  function doorParts(W, H, sp, b, n, tag) {
    const S = (b.wide === "ge24" ? W >= 384 : W > 384) ? 48 : 36;
    return [
      { tag, part: "Stile", material: sp + " 4/4 solid", qty: 2 * n, L: H, W: S },
      { tag, part: "Rail", material: sp + " 4/4 solid", qty: 2 * n, L: W - 2 * S + 12, W: S },
      { tag, part: "Panel", material: "1/4 in " + sp + " plywood", qty: n, L: H - 2 * S + 10, W: W - 2 * S + 10 },
    ];
  }

  // Run one order through a build: validation, price, parts list, board feet, sheets.
  function build(order, b) {
    const notes = [], parts = [], lines = [];
    for (let i = 0; i < order.lines.length; i++) {
      const ln = order.lines[i], tag = "L" + (i + 1), Lst = LISTS[ln.reorder && b.reorder === "stored" ? ln.reorder.list : CURRENT];
      if (b.pairs === "check" && OFFERED[ln.species].indexOf(ln.finish) < 0) return { status: "rejected", reason: `${ln.finish} is not offered on ${ln.species}` };
      let unit, desc;
      if (ln.product === "door") {
        let W = parseLen(ln.w, b), H = parseLen(ln.h, b);
        if (W === null || H === null) return { status: "rejected", reason: "size could not be read" };
        const fix = (v, lo, hi, what) => { if (v >= lo && v <= hi) return v; if (b.limits === "reject") throw new Error(`${what} ${fin(v)} in is outside ${fin(lo)} to ${fin(hi)} in`); notes.push(`${what} ${fin(v)} in clamped`); return Math.min(hi, Math.max(lo, v)); };
        try { W = fix(W, 96, 480, "Width"); H = fix(H, 128, 768, "Height"); } catch (e) { return { status: "rejected", reason: e.message }; }
        unit = doorUnit(W, H, ln.species, ln.finish, Lst);
        desc = `Shaker door ${fin(W)} x ${fin(H)} in, ${ln.species}, ${ln.finish}`;
        parts.push(...doorParts(W, H, ln.species, b, ln.qty, tag));
        lines.push({ desc, unit, qty: ln.qty, product: "door", door: { W, H } });
      } else if (ln.product === "cabinet") {
        let W = parseLen(ln.w, b);
        if (W === null || W % 48 || W < 144 || W > 576) {
          if (b.limits === "reject" || W === null) return { status: "rejected", reason: `Cabinet width ${W === null ? ln.w : fin(W)} in is not a catalogue width` };
          W = Math.min(576, Math.max(144, Math.round(W / 48) * 48)); notes.push("cabinet width clamped");
        }
        const nd = W <= 384 ? 1 : 2, dW = nd === 1 ? W - 2 : (W - 4) / 2, dH = 480;
        unit = rhu(W * Lst.boxInch[ln.box], 16) + ln.shelves * Lst.shelf + nd * doorUnit(dW, dH, ln.species, ln.finish, Lst);
        desc = `Base cabinet ${fin(W)} in, ${ln.box} box, ${ln.shelves} shelf${ln.shelves === 1 ? "" : "s"}, ${nd} door${nd === 1 ? "" : "s"} ${ln.species} ${ln.finish}`;
        const m = "3/4 in " + ln.box, q = ln.qty;
        parts.push({ tag, part: "Side", material: m, qty: 2 * q, L: 552, W: 384 }, { tag, part: "Bottom", material: m, qty: q, L: W - 24, W: 372 },
          { tag, part: "Back", material: m, qty: q, L: 540, W: W - 24 }, { tag, part: "Stretcher", material: m, qty: 2 * q, L: W - 24, W: 64 });
        if (ln.shelves) parts.push({ tag, part: "Shelf", material: m, qty: ln.shelves * q, L: W - 25, W: 360 });
        parts.push(...doorParts(dW, dH, ln.species, b, nd * q, tag));
        lines.push({ desc, unit, qty: q, product: "cabinet", door: { W: dW, H: dH } });
      } else {
        let Ln = parseLen(ln.len, b);
        if (Ln === null) return { status: "rejected", reason: "length could not be read" };
        if (Ln < 192 || Ln > 2304) { if (b.limits === "reject") return { status: "rejected", reason: `Piece length ${fin(Ln)} in is outside 12 to 144 in` }; Ln = Math.min(2304, Math.max(192, Ln)); notes.push("length clamped"); }
        unit = rhu(Ln * (Lst.lf[ln.profile][ln.species] + Lst.finLf[ln.finish]), 192); // per piece: inches / 12 x rate per foot
        desc = `${ln.profile} moulding, ${fin(Ln)} in pieces, ${ln.species}, ${ln.finish}`;
        parts.push({ tag, part: "Moulding blank", material: ln.species + " 4/4 solid", qty: ln.qty, L: Ln + 16, W: PROFILES[ln.profile].blankW });
        lines.push({ desc, unit, qty: ln.qty, product: "moulding", lenTotal: Ln * ln.qty });
      }
      if (ln.reorder) lines[lines.length - 1].note = b.reorder === "stored" ? `price stored on order ${ln.reorder.of} (${LISTS[ln.reorder.list].name})` : `repriced at ${LISTS[CURRENT].name}`;
    }
    // Price with tier and promotion.
    let total = 0;
    for (const l of lines) {
      const d1 = order.account.tier, d2 = order.promo && (b.promo === "all" || l.product === "door") ? order.promo.pct : 0;
      let f = b.disc === "add" ? (100 - d1 - d2) * 100 : (100 - d1) * (100 - d2);
      if (b.disc === "cap") f = Math.max(f, 7500);
      l.gross = l.unit * l.qty; l.discPct = (10000 - f) / 100; l.total = rhu(l.gross * f, 10000); total += l.total;
    }
    // Board feet of 4/4 solid stock, in units of 1/36864 board foot.
    let bfN = 0; parts.forEach((p) => { if (/4\/4 solid/.test(p.material)) bfN += p.qty * p.L * p.W; });
    // Sheets: group equal part sizes per material, grid yield per sheet.
    const k = b.kerf === "with" ? 2 : 0, groups = {};
    parts.forEach((p) => { if (!/plywood/.test(p.material)) return; const key = p.material + "|" + p.L + "|" + p.W; groups[key] = groups[key] || { material: p.material, L: p.L, W: p.W, qty: 0 }; groups[key].qty += p.qty; });
    const grid = (l, w) => Math.floor((1536 + k) / (l + k)) * Math.floor((768 + k) / (w + k));
    const sheets = {}, yields = [];
    Object.values(groups).forEach((g) => {
      const per = b.grain === "rotate" ? Math.max(grid(g.L, g.W), grid(g.W, g.L)) : grid(g.L, g.W);
      const n = Math.ceil(g.qty / per); sheets[g.material] = (sheets[g.material] || 0) + n; yields.push({ material: g.material, size: `${fin(g.L)} x ${fin(g.W)}`, qty: g.qty, per, sheets: n });
    });
    const cut = parts.map((p) => [p.tag, p.part, p.material, p.qty, fin(p.L), fin(p.W)]);
    return { status: "accepted", lines, total, cut, parts, bf: (rhu(bfN * 100, SQFT16) / 100).toFixed(2), sheets, yields, notes };
  }

  // ---------- Scoring against the hand-marked sheet ----------
  const rowKey = (r) => r.join("|");
  function sameCut(a, b) { if (a.length !== b.length) return false; const A = a.map(rowKey).sort(), B = b.map(rowKey).sort(); return A.every((x, i) => x === B[i]); }
  const sameSheets = (a, b) => { const ka = Object.keys(a).sort(), kb = Object.keys(b).sort(); return ka.join("|") === kb.join("|") && ka.every((x) => a[x] === b[x]); };
  function score(cfg) {
    const res = ORDERS.map((o) => {
      const out = build(o, cfg), g = GOLD[o.id], r = { o, out, g, flags: [] };
      if (g.status === "rejected") { if (out.status === "accepted") r.flags.push("invalid order got through"); }
      else if (out.status === "rejected") r.flags.push("valid order rejected");
      else {
        if (out.total !== g.total) r.flags.push("wrong price");
        if (!sameCut(out.cut, g.cut)) r.flags.push("cut list error");
        if (out.bf !== g.bf || !sameSheets(out.sheets, g.sheets)) r.flags.push("material error");
      }
      r.ok = !r.flags.length; return r;
    });
    const n = (f) => res.filter((r) => r.flags.indexOf(f) >= 0).length;
    return { res, price: n("wrong price"), through: n("invalid order got through"), rejected: n("valid order rejected"), cut: n("cut list error"), mat: n("material error"), passed: res.filter((r) => r.ok).length };
  }

  // ---------- Rendering ----------
  let ver = "Build 41", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  function doorSvg(d, S, label, bad) {
    const sc = 110 / Math.max(d.H, d.W), w = d.W * sc, h = d.H * sc, s = S * sc, col = bad ? "var(--bad)" : "#8a6a3f";
    return `<figure style="margin:0;text-align:center"><svg viewBox="0 0 ${w + 2} ${h + 2}" width="${w + 2}" height="${h + 2}" role="img" aria-label="${esc(label)} door elevation">
      <rect x="1" y="1" width="${w}" height="${h}" fill="#e9dcc6" stroke="${col}" stroke-width="1.2"/><rect x="1" y="1" width="${s}" height="${h}" fill="#d8c09a"/><rect x="${1 + w - s}" y="1" width="${s}" height="${h}" fill="#d8c09a"/>
      <rect x="${1 + s}" y="1" width="${w - 2 * s}" height="${s}" fill="#cdb084"/><rect x="${1 + s}" y="${1 + h - s}" width="${w - 2 * s}" height="${s}" fill="#cdb084"/></svg>
      <figcaption class="small note">${esc(label)}: ${fin(d.W)} x ${fin(d.H)}, stiles ${fin(S)}</figcaption></figure>`;
  }
  const inputsOf = (ln) => (ln.product === "door" ? `Shaker door · ${esc(ln.species)} · ${esc(ln.finish)} · width <span class="mono">${esc(ln.w)}</span> · height <span class="mono">${esc(ln.h)}</span> · qty ${ln.qty}`
    : ln.product === "cabinet" ? `Base cabinet · width <span class="mono">${esc(ln.w)}</span> · ${esc(ln.box)} box · ${ln.shelves} shelf${ln.shelves === 1 ? "" : "s"} · doors ${esc(ln.species)} ${esc(ln.finish)} · qty ${ln.qty}${ln.reorder ? ` · reorder of ${ln.reorder.of} (${ln.reorder.date})` : ""}`
      : `${esc(ln.profile)} moulding · ${esc(ln.species)} · ${esc(ln.finish)} · piece length <span class="mono">${esc(ln.len)}</span> · ${ln.qty} pieces`);
  function cutTable(out, g) {
    const gk = {}; (g.cut || []).forEach((r) => (gk[rowKey(r)] = 1));
    const ok = {}; out.cut.forEach((r) => (ok[rowKey(r)] = 1));
    const missing = (g.cut || []).filter((r) => !ok[rowKey(r)]);
    const tr = (r, cls, note) => `<tr${cls ? ` style="background:var(--${cls}-soft);color:#17181c"` : ""}><td class="small">${r[0]}</td><td class="small">${esc(r[1])}</td><td class="small">${esc(r[2])}</td><td class="small mono">${r[3]}</td><td class="small mono">${r[4]} <span class="note">(${mmOf(parseLen(r[4], CORRECT))} mm)</span></td><td class="small mono">${r[5]} <span class="note">(${mmOf(parseLen(r[5], CORRECT))} mm)</span></td><td class="small">${note}</td></tr>`;
    return `<div class="tablewrap"><table><thead><tr><th>Line</th><th>Part</th><th>Material</th><th>Qty</th><th>Length (in)</th><th>Width (in)</th><th></th></tr></thead><tbody>${out.cut.map((r) => tr(r, gk[rowKey(r)] ? "" : "bad", gk[rowKey(r)] ? "" : "not on the marked sheet")).join("")}${missing.map((r) => tr(r, "good", "marked sheet has this")).join("")}</tbody></table></div>`;
  }
  function render() {
    $("tkv-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tkv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = score(cfgOf(ver)), B = score(BUILDS["Build 41"]), N = ORDERS.length;
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("tkv-stats").innerHTML = stat(A.price, A.price === 1 ? "order with a wrong price" : "orders with a wrong price") + stat(A.through, A.through === 1 ? "invalid order that got through" : "invalid orders that got through")
      + stat(A.cut, A.cut === 1 ? "order with cut list errors" : "orders with cut list errors") + stat(A.mat, "board feet or sheet errors")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === N ? "good" : "warn"})">${A.passed}<small> / ${N}</small></div><div class="small note">orders matching the marked build sheet</div></div>`;
    if (ver === "Build 41") $("tkv-reg").textContent = `Build 41 is the baseline.${A.rejected ? ` ${A.rejected} valid order${A.rejected === 1 ? " was" : "s were"} rejected.` : ""} An order passes when its status, total, every cut list row, board feet and sheet counts match the marked sheet.`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.o.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.o.id);
      $("tkv-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.${A.rejected ? ` ${A.rejected} valid order${A.rejected === 1 ? " was" : "s were"} rejected.` : ""}`;
    }
    const traps = [...new Set(ORDERS.map((o) => o.trap))];
    $("tkv-traps").innerHTML = `<div class="label">Orders passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.o.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const ref = (o) => build(o, CORRECT);
    $("tkv-orders").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const o = x.o, out = x.out, g = x.g, acct = `${esc(o.account.name)}${o.account.tier ? ` · dealer tier ${o.account.tier}%` : ""}${o.promo ? ` · ${esc(o.promo.name)} ${o.promo.pct}%` : ""}`;
      const pills = x.ok ? '<span class="pill good">matches marked sheet</span>' : x.flags.map((f) => `<span class="pill bad">${f}</span>`).join(" ");
      const ins = o.lines.map((ln, i) => `<div class="small">L${i + 1}: ${inputsOf(ln)}</div>`).join("");
      let body;
      if (out.status === "rejected" || g.status === "rejected") {
        body = `<div class="grid2" style="margin-top:8px"><div><div class="label">${esc(ver)} says</div>${out.status === "rejected" ? `<span class="pill warn">rejected</span> <span class="small">${esc(out.reason)}</span>` : `<span class="pill bad">accepted</span> <span class="small">total ${money(out.total)}, ${out.cut.length} cut rows sent to the floor</span>${out.notes.length ? `<div class="small note">${esc(out.notes.join("; "))}</div>` : ""}`}</div>
          <div><div class="label">Marked sheet</div>${g.status === "rejected" ? `<span class="pill warn">rejected</span> <span class="small">${esc(g.reason)}</span>` : `<span class="pill good">accepted</span> <span class="small">total ${money(g.total)}</span>`}</div></div>`;
      } else {
        const r = ref(o), dl = out.lines.findIndex((l) => l.door), rd = r.lines[dl];
        const sOut = dl >= 0 ? out.parts.find((p) => p.tag === "L" + (dl + 1) && p.part === "Stile").W : 0, sRef = dl >= 0 ? r.parts.find((p) => p.tag === "L" + (dl + 1) && p.part === "Stile").W : 0;
        const doors = dl >= 0 ? `<div class="row" style="gap:18px;align-items:flex-end;margin-top:8px">${doorSvg(rd.door, sRef, "Marked", false)}${doorSvg(out.lines[dl].door, sOut, esc(ver), sOut !== sRef || out.lines[dl].door.W !== rd.door.W || out.lines[dl].door.H !== rd.door.H)}</div>` : "";
        const priceRows = out.lines.map((l, i) => `<tr><td class="small">L${i + 1}</td><td class="small">${esc(l.desc)}${l.note ? `<div class="note">${esc(l.note)}</div>` : ""}</td><td class="small mono">${money(l.unit)} x ${l.qty}</td><td class="small mono">${l.discPct ? l.discPct + "%" : "none"}</td><td class="small mono"${g.lines[i] !== l.total ? ' style="color:var(--bad)"' : ""}>${money(l.total)}</td><td class="small mono">${money(g.lines[i])}</td></tr>`).join("");
        const sh = (s) => Object.keys(s).map((m) => `${esc(m)}: ${s[m]}`).join("; ") || "none";
        body = `<div class="grid2" style="margin-top:8px"><div><div class="label">Price from ${esc(ver)}</div><div class="tablewrap"><table><thead><tr><th>Line</th><th>Item</th><th>Unit x qty</th><th>Discount</th><th>Total</th><th>Marked</th></tr></thead><tbody>${priceRows}
          <tr><td></td><td class="small"><b>Order total</b></td><td></td><td></td><td class="small mono"${out.total !== g.total ? ' style="color:var(--bad)"' : ""}><b>${money(out.total)}</b></td><td class="small mono"><b>${money(g.total)}</b></td></tr></tbody></table></div>${doors}</div>
          <div><div class="label">Material requirements</div><div class="small">Board feet (4/4 solid): <b class="mono"${out.bf !== g.bf ? ' style="color:var(--bad)"' : ""}>${out.bf}</b> <span class="note">marked ${g.bf}</span></div>
          <div class="small">Sheets: <b${!sameSheets(out.sheets, g.sheets) ? ' style="color:var(--bad)"' : ""}>${sh(out.sheets)}</b> <span class="note">marked ${sh(g.sheets)}</span></div>
          <div class="small note" style="margin-top:4px">Yield: ${out.yields.map((y) => `${y.size} in, ${y.qty} parts, ${y.per} per sheet`).join("; ") || "no sheet parts"}</div></div></div>
          <div class="label" style="margin-top:10px">Cut list from ${esc(ver)}</div>${cutTable(out, g)}`;
      }
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>Order ${o.id} · ${acct}</b><span><span class="pill info">${o.trap}</span> ${pills}</span></div>${ins}${body}</div>`;
    }).join("") || '<p class="note">Every order matches its marked build sheet for this build.</p>';
  }
  function renderStatic() {
    $("tkv-custom").innerHTML = `<div class="label">Set your own configurator behaviours (starts from Build 42)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tkv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tkv-rules").innerHTML = `<div class="label">Product rules every build should follow</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented rules for an invented shop, Quillhaven Woodworks.</p>`;
    const offered = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Species</th><th>Finishes offered</th></tr></thead><tbody>${SPECIES.map((s) => `<tr><td class="small">${s}</td><td class="small">${OFFERED[s].join(", ")}</td></tr>`).join("")}</tbody></table></div>`;
    const pl = (key) => { const L = LISTS[key]; return `<div><div class="label">${L.name} (from ${L.from})</div><div class="tablewrap"><table><thead><tr><th>Item</th><th>Rate</th></tr></thead><tbody>
      ${SPECIES.map((s) => `<tr><td class="small">Door, ${s}, per sq ft</td><td class="small mono">${money(L.doorSqft[s])}</td></tr>`).join("")}
      ${Object.keys(L.finSqft).filter((f) => L.finSqft[f]).map((f) => `<tr><td class="small">Door finish, ${f}, per sq ft</td><td class="small mono">${money(L.finSqft[f])}</td></tr>`).join("")}
      ${BOX.map((x) => `<tr><td class="small">Cabinet box, ${x}, per inch of width</td><td class="small mono">${money(L.boxInch[x])}</td></tr>`).join("")}<tr><td class="small">Adjustable shelf</td><td class="small mono">${money(L.shelf)}</td></tr>
      ${Object.keys(L.lf).map((p) => SPECIES.map((s) => `<tr><td class="small">${p}, ${s}, per linear ft</td><td class="small mono">${money(L.lf[p][s])}</td></tr>`).join("")).join("")}
      ${Object.keys(L.finLf).filter((f) => L.finLf[f]).map((f) => `<tr><td class="small">Moulding finish, ${f}, per linear ft</td><td class="small mono">${money(L.finLf[f])}</td></tr>`).join("")}</tbody></table></div></div>`; };
    $("tkv-lists").innerHTML = offered + `<div class="grid2" style="margin-top:12px">${pl("A")}${pl("B")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("tkv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tkv-filter").onchange = () => { onlyBad = $("tkv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("tkv-c-" + k).onchange = () => { custom[k] = $("tkv-c-" + k).value; render(); }));
    render();
  });
})();
