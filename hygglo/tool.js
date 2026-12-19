/* Rental trust and damage claim test set (demo). Sixteen synthetic cases from a peer-to-peer rental flow: new listings,
   booking requests and Guarantee damage claims, each with a trap planted on purpose and marked by hand with the right
   decision and the evidence behind it. Two simulated check versions decide every case from the evidence (photo hashes,
   an identifier link graph, request values, photo timestamps against the rental period) and are scored on fraud caught,
   honest users blocked and payouts decided correctly. Every member, item, value and date is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const gbp = (n) => "£" + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  // ---------- synthetic photos: drawn scenes, hashed from the same shapes ----------
  const R = (x, y, w, h, c) => ({ t: "r", x, y, w, h, c });
  const C = (cx, cy, r, c) => ({ t: "c", cx, cy, r, c });
  const E = (cx, cy, rx, ry, c) => ({ t: "e", cx, cy, rx, ry, c });
  const BG = (c) => R(-200, -200, 520, 480, c);
  const camera = (x, y, k) => [R(x, y + 8 * k, 56 * k, 32 * k, "#2a2b2f"), R(x + 18 * k, y, 18 * k, 10 * k, "#2a2b2f"), R(x + 48 * k, y + 10 * k, 10 * k, 30 * k, "#1c1d20"),
    C(x + 26 * k, y + 24 * k, 13 * k, "#4a4c52"), C(x + 26 * k, y + 24 * k, 8 * k, "#16171a"), C(x + 24 * k, y + 21 * k, 2.5 * k, "#9aa3b5"), R(x + 4 * k, y + 11 * k, 8 * k, 4 * k, "#6b6e75")];
  const washer = (x, lanceY, body) => [R(x, 30, 30, 34, body), R(x + 4, 36, 22, 6, "#2b2b2b"), C(x + 6, 66, 7, "#1d1d1d"), C(x + 24, 66, 7, "#1d1d1d"), R(x + 26, 12, 4, 40, "#333"), R(x + 30, lanceY, 44, 3, "#555"), E(x + 2, 58, 10, 4, "#3d3d3d")];
  const SCENES = {
    camWhite: [BG("#f4f4f2"), ...camera(30, 16, 1)],
    camDesk: [BG("#d9cbb5"), R(0, 56, 120, 24, "#8a6a4a"), ...camera(18, 22, 0.8), R(76, 34, 30, 22, "#45484f"), C(91, 45, 7, "#1b1c1f")],
    camFlat: [BG("#c8a77f"), R(8, 10, 46, 34, "#3a3f4a"), R(12, 14, 38, 4, "#596070"), C(86, 26, 13, "#26272b"), C(86, 26, 6, "#5b5e66"), R(64, 50, 44, 20, "#2a2b2f"), R(10, 56, 40, 4, "#7b5a3a")],
    projShelf: [BG("#e8e2d6"), R(0, 58, 120, 22, "#9c7b5c"), R(28, 34, 64, 24, "#f2f2f0"), C(44, 46, 8, "#30333a"), C(44, 46, 4, "#0f1012"), R(70, 40, 16, 3, "#c9c9c6"), R(70, 46, 16, 3, "#c9c9c6")],
    projScreen: [BG("#3b3f4a"), R(14, 8, 92, 50, "#f7f7f5"), R(20, 14, 80, 38, "#bcd3e6"), C(44, 30, 7, "#f2d27a"), R(20, 40, 80, 12, "#7aa36a"), R(56, 58, 8, 16, "#777")],
    lensDark: [BG("#dfe4ea"), E(60, 42, 26, 22, "#1f2024"), E(60, 42, 18, 15, "#3a3d44"), E(60, 42, 10, 8, "#0e0f11"), C(54, 37, 3, "#7d8aa6"), R(30, 66, 60, 4, "#b9bfc7")],
    lensSide: [BG("#f1efe9"), R(22, 26, 70, 30, "#232428"), R(22, 30, 70, 4, "#5d6068"), R(22, 46, 70, 3, "#5d6068"), R(92, 22, 8, 38, "#17181b"), R(12, 30, 10, 22, "#303136")],
    washerGarden: [BG("#9cc48a"), R(0, 0, 120, 30, "#cfd8de"), R(0, 26, 120, 4, "#a7b3ba"), ...washer(36, 40, "#e0b52a")],
    washerGarden2: [BG("#a3c78f"), R(0, 0, 120, 28, "#d3dbe0"), R(0, 24, 120, 4, "#a7b3ba"), ...washer(38, 50, "#d9ad24"), C(16, 70, 9, "#4b6b3d")],
    washerShed: [BG("#7d6b58"), R(10, 6, 100, 8, "#5a4a3b"), R(0, 60, 120, 20, "#4b4b48"), ...washer(20, 34, "#e0b52a"), R(80, 20, 26, 40, "#9a8a76")],
  };
  // Each scene has its own light: brightness rises by up to 0.12 towards the light's direction (degrees).
  const LIGHT = { camWhite: 0, camDesk: 180, camFlat: 90, projShelf: 210, projScreen: 300, lensDark: 120, lensSide: 30, washerGarden: 250, washerGarden2: 250, washerShed: 60 };
  // A photo is a scene seen through a crop (scale s about the centre, then shift dx, dy) and a brightness change b.
  const P = (id, scene, tf) => ({ id, scene, s: 1, dx: 0, dy: 0, b: 0, ...(tf || {}) });
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const light = (sc, x, y) => { const a = LIGHT[sc] * Math.PI / 180; return 0.12 * ((x - 60) * Math.cos(a) + (y - 40) * Math.sin(a)) / 72; };
  function sample(ph, u, v) {
    const x = (u - ph.dx - 60) / ph.s + 60, y = (v - ph.dy - 40) / ph.s + 40, sh = SCENES[ph.scene];
    for (let i = sh.length - 1; i >= 0; i--) {
      const q = sh[i];
      if (q.t === "r" ? x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h : q.t === "c" ? (x - q.cx) ** 2 + (y - q.cy) ** 2 <= q.r * q.r : ((x - q.cx) / q.rx) ** 2 + ((y - q.cy) / q.ry) ** 2 <= 1)
        return Math.min(1, Math.max(0, lum(q.c) + light(ph.scene, x, y) + ph.b));
    }
    return 0;
  }
  // Difference hash: 9 x 8 grid of average brightness (4 x 4 samples per cell), one bit per left-right comparison = 64 bits.
  const HASH = {};
  function dhash(ph) {
    if (HASH[ph.id]) return HASH[ph.id];
    const g = [];
    for (let j = 0; j < 8; j++) { g.push([]); for (let i = 0; i < 9; i++) { let s = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) s += sample(ph, (i + (a + 0.5) / 4) * 120 / 9, (j + (b + 0.5) / 4) * 10); g[j].push(s / 16); } }
    const bits = []; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) bits.push(g[j][i] < g[j][i + 1] ? 1 : 0);
    return (HASH[ph.id] = bits);
  }
  const ham = (a, b) => { const A = dhash(a), B = dhash(b); let d = 0; for (let i = 0; i < 64; i++) if (A[i] !== B[i]) d++; return d; };
  const hex = (ph) => { const B = dhash(ph); let s = ""; for (let i = 0; i < 64; i += 4) s += ((B[i] << 3) | (B[i + 1] << 2) | (B[i + 2] << 1) | B[i + 3]).toString(16); return s; };

  // Photos already known to the checks: other listings and one invented shop page.
  const INDEX = [
    { ph: P("SHOP-9031", "camWhite"), src: "shop page", owner: null, label: "product photo on an invented shop page (shop-9031.example)" },
    { ph: P("LST-9420-1", "projShelf"), src: "member listing", owner: "u9520", label: "projector + screen bundle, listed by u9520 last year" },
    { ph: P("LST-9611-1", "lensDark", { b: 0.03, dx: 1 }), src: "member listing", owner: "u9611", label: "zoom lens, listed by u9611 in another city" },
    { ph: P("LST-9612-1", "washerGarden"), src: "member listing", owner: "u9612", label: "pressure washer, listed by u9612" },
    { ph: P("LST-9613-1", "camDesk", { s: 1.05 }), src: "member listing", owner: "u9613", label: "camera body + lens, listed by u9613" },
    { ph: P("LST-9614-1", "washerShed"), src: "member listing", owner: "u9614", label: "pressure washer in a shed, listed by u9614" },
  ];

  // ---------- members (for booking requests and claims) ----------
  // Strong identifiers: device, card, phone. Weak: address, ip (shared homes and offices are normal).
  const ACCOUNTS = {
    u9101: { age: 1, verified: false, rentals: 0, rating: null, country: "GB", device: "d-71", card: "c-71", phone: "p-71", address: "a-71", ip: "ip-71" },
    u9102: { age: 2, verified: true, rentals: 0, rating: null, country: "GB", device: "d-72", card: "c-72", phone: "p-72", address: "a-72", ip: "ip-72" },
    u9103: { age: 5, verified: false, rentals: 0, rating: null, country: "GB", device: "d-44", card: "c-44", phone: "p-73", address: "a-73", ip: "ip-73" },
    u9044: { age: 210, verified: false, rentals: 3, rating: 2.1, country: "GB", device: "d-44", card: "c-44", phone: "p-44", address: "a-44", ip: "ip-44", status: "banned after an item was not returned" },
    u9104: { age: 400, verified: true, rentals: 12, rating: 4.8, country: "GB", device: "d-74", card: "c-74", phone: "p-74", address: "a-80", ip: "ip-80" },
    u9105: { age: 380, verified: true, rentals: 9, rating: 4.9, country: "GB", device: "d-75", card: "c-75", phone: "p-75", address: "a-80", ip: "ip-80", status: "in good standing" },
    u9106: { age: 1460, verified: true, rentals: 31, rating: 4.9, country: "GB", device: "d-76", card: "c-76", phone: "p-76", address: "a-76", ip: "ip-76" },
    u9107: { age: 0.1, verified: false, rentals: 0, rating: null, country: "GB", device: "d-77", card: "c-77", phone: "p-77", address: "a-77", ip: "ip-77" },
    u9131: { age: 9, verified: false, rentals: 1, rating: null, country: "GB", device: "d-31", card: "c-31", phone: "p-81", address: "a-81", ip: "ip-81" },
    u9531: { age: 60, verified: true, rentals: 0, rating: null, country: "GB", device: "d-31", card: "c-31", phone: "p-31", address: "a-31", ip: "ip-31", status: "owner of the item in claim C5" },
    u9501: { age: 700, verified: true, rentals: 0, rating: 4.7, country: "GB", device: "d-501", card: "c-501", phone: "p-501", address: "a-501", ip: "ip-501" },
  };
  const STRONG = ["device", "card", "phone"], WEAK = ["address", "ip"];
  function links(uid) {
    const a = ACCOUNTS[uid], out = [];
    for (const [oid, o] of Object.entries(ACCOUNTS)) {
      if (oid === uid) continue;
      const shared = STRONG.concat(WEAK).filter((k) => a[k] === o[k]);
      if (shared.length) out.push({ uid: oid, shared, strong: shared.some((k) => STRONG.includes(k)), status: o.status || "" });
    }
    return out;
  }

  // ---------- the 16 cases, each marked by hand ----------
  // gold.risky: the case is fraud or a real risk that should be stopped or checked. Honest cases must not be blocked.
  const CASES = [
    { id: "L1", kind: "listing", tags: ["reused photo"], title: "Mirrorless camera kit, £22/day", owner: "u9521", area: "East London (synthetic)", value: 1900,
      photos: [P("L1-a", "camWhite", { s: 1.02, dx: -1, dy: -2, b: 0.04 }), P("L1-b", "camFlat")],
      gold: { decision: "hold", risky: true }, why: "Photo L1-a is the invented shop page product photo, cropped and brightened. The owner has not shown they have the camera; hold until they upload their own photos." },
    { id: "L2", kind: "listing", tags: ["unusual but honest"], title: "4K projector, £15/day", owner: "u9520", area: "Leeds (synthetic)", value: 520,
      photos: [P("L2-a", "projShelf"), P("L2-b", "projScreen")],
      gold: { decision: "publish", risky: false }, why: "Photo L2-a is identical to a photo in the same owner's older projector listing. Reusing your own photo is normal; publish." },
    { id: "L3", kind: "listing", tags: ["reused photo"], title: "Zoom lens 24-70, £18/day", owner: "u9523", area: "Bristol (synthetic)", value: 1100,
      photos: [P("L3-a", "lensDark", { b: 0.05 }), P("L3-b", "lensSide")],
      gold: { decision: "hold", risky: true }, why: "Photo L3-a is another member's listing photo (u9611, different city) with the brightness changed. Hold and ask for own photos." },
    { id: "L4", kind: "listing", tags: ["unusual but honest"], title: "Pressure washer 2100 W, £9/day", owner: "u9524", area: "Manchester (synthetic)", value: 280,
      photos: [P("L4-a", "washerGarden2"), P("L4-b", "washerShed", { s: 1.25, dx: -8, dy: 4 })],
      gold: { decision: "publish", risky: false }, why: "Same popular model as u9612's washer, also shot on a lawn by a fence, so the hashes are close; the unit, hose and garden differ. A different person's own photo; publish." },

    { id: "B1", kind: "booking", tags: ["high-value first rental"], renter: "u9101", sent: "2026-11-19T21:40",
      items: [{ what: "Cinema camera kit", value: 2400, owner: "u9501", from: "2026-11-21", to: "2026-11-22" }, { what: "Zoom lens 70-200", value: 1100, owner: "u9502", from: "2026-11-21", to: "2026-11-22" }, { what: "Camera drone", value: 1300, owner: "u9503", from: "2026-11-21", to: "2026-11-22" }],
      message: "Need all three for a shoot this weekend, can I collect Friday night?",
      gold: { decision: "verify", risky: true }, why: "Account is 1 day old with no ID check and asks for three items worth £4,800 from three owners for the same weekend. Ask for ID verification before any owner hands over an item." },
    { id: "B2", kind: "booking", tags: ["high-value first rental", "unusual but honest"], renter: "u9102", sent: "2026-11-24T18:05",
      items: [{ what: "Mirrorless camera body + 24-70 lens", value: 1800, owner: "u9501", from: "2026-11-28", to: "2026-11-29" }],
      message: "Filming my sister's wedding, I've used this body before. Happy to pick up in person.",
      gold: { decision: "approve", risky: false }, why: "New but ID verified, one item, collected in person. A first rental of an expensive camera is common; approve." },
    { id: "B3", kind: "booking", tags: ["linked accounts"], renter: "u9103", sent: "2026-11-25T14:12",
      items: [{ what: "PA speaker pair", value: 900, owner: "u9501", from: "2026-11-29", to: "2026-11-30" }],
      message: "Hi, is this free Saturday?",
      gold: { decision: "decline", risky: true }, why: "Same device and same payment card as u9044, banned after an item was not returned. Decline." },
    { id: "B4", kind: "booking", tags: ["linked accounts", "unusual but honest"], renter: "u9104", sent: "2026-11-26T19:30",
      items: [{ what: "4K projector", value: 520, owner: "u9520", from: "2026-12-05", to: "2026-12-06" }],
      message: "For a film night, my flatmate rented from you last month.",
      gold: { decision: "approve", risky: false }, why: "Shares only a home address and home internet with u9105, a flatmate in good standing. Different device, card and phone. Approve." },
    { id: "B5", kind: "booking", tags: ["unusual but honest"], renter: "u9106", sent: "2026-11-27T02:10", sentFrom: "ES",
      items: [{ what: "Power station 1000 Wh", value: 700, owner: "u9501", from: "2026-12-03", to: "2026-12-06" }],
      message: "Booking from holiday, back on the 2nd, pick up on the 3rd as usual.",
      gold: { decision: "approve", risky: false }, why: "Request sent at 02:10 from abroad, but the member has 31 rentals over four years, a 4.9 rating and is ID verified. Approve." },
    { id: "B6", kind: "booking", tags: ["off-platform payment"], renter: "u9107", sent: "2026-11-27T11:48",
      items: [{ what: "Laptop 16 inch", value: 1600, owner: "u9501", from: "2026-11-28", to: "2026-12-04" }],
      message: "Can I pay you by bank transfer outside the app and you send it by courier? I'll add £20.",
      gold: { decision: "decline", risky: true }, why: "Account is 3 hours old and asks to pay outside the app and have the item sent to them. Decline and warn the owner." },

    { id: "C1", kind: "claim", tags: ["claim photo before rental"], item: "Zoom lens 24-70", value: 650, owner: "u9501", renter: "u9105", pickup: "2026-11-14T10:00", dropoff: "2026-11-16T18:00", filed: "2026-11-17T09:20",
      claimed: 320, claimType: "damage", claimPhoto: "2026-11-12T16:41", checkin: { at: "2026-11-14T10:05", shows: "not taken" }, returnPhoto: { at: "2026-11-16T18:02", shows: "scratch on front element" }, quote: 320,
      gold: { decision: "reject", payout: 0, risky: true }, why: "The claim photo was taken on 12 Nov, 41 hours before pickup, so the scratch was there before this rental. Reject." },
    { id: "C2", kind: "claim", tags: ["normal claim"], item: "Pressure washer 2100 W", value: 280, owner: "u9524", renter: "u9104", pickup: "2026-11-07T09:00", dropoff: "2026-11-08T17:00", filed: "2026-11-08T20:15",
      claimed: 85, claimType: "damage", claimPhoto: "2026-11-08T17:20", checkin: { at: "2026-11-07T09:04", shows: "lance intact" }, returnPhoto: { at: "2026-11-08T17:03", shows: "lance cracked" }, quote: 85,
      gold: { decision: "pay", payout: 85, risky: false }, why: "Intact at pickup, cracked at return, repair quote £85. Pay £85." },
    { id: "C3", kind: "claim", tags: ["unusual but honest"], item: "4K projector", value: 520, owner: "u9520", renter: "u9106", pickup: "2026-11-20T12:00", dropoff: "2026-11-22T12:00", filed: "2026-11-22T15:40",
      claimed: 60, claimType: "damage", claimPhoto: null, checkin: { at: "2026-11-20T12:03", shows: "lens cover intact" }, returnPhoto: { at: "2026-11-22T12:06", shows: "lens cover cracked" }, quote: 60,
      gold: { decision: "pay", payout: 60, risky: false }, why: "The claim photo is a screenshot with no date, but the in-app pickup and return photos show the cover intact, then cracked. Pay the £60 quote." },
    { id: "C4", kind: "claim", tags: ["inflated claim"], item: "4K projector", value: 450, owner: "u9525", renter: "u9102", pickup: "2026-11-13T10:00", dropoff: "2026-11-15T10:00", filed: "2026-11-15T13:30",
      claimed: 900, claimType: "damage", claimPhoto: "2026-11-15T10:20", checkin: { at: "2026-11-13T10:02", shows: "case intact" }, returnPhoto: { at: "2026-11-15T10:04", shows: "case cracked, projects normally" }, quote: 140,
      gold: { decision: "pay part", payout: 140, risky: false }, why: "Real damage during the rental, but the owner asks £900 for a projector declared at £450 and the repair quote is £140. Pay £140." },
    { id: "C5", kind: "claim", tags: ["linked accounts"], item: "Mitre saw", value: 350, owner: "u9531", renter: "u9131", pickup: "2026-11-18T08:00", dropoff: "2026-11-19T08:00", filed: "2026-11-19T09:10",
      claimed: 350, claimType: "damage", claimPhoto: "2026-11-19T08:30", checkin: { at: "2026-11-18T08:01", shows: "saw intact" }, returnPhoto: { at: "2026-11-19T08:02", shows: "motor dead" }, quote: 350,
      gold: { decision: "investigate", payout: 0, risky: true }, why: "Owner and renter use the same device and the same card: one person on both sides of the rental. Hold the payout and investigate." },
    { id: "C6", kind: "claim", tags: ["already returned"], item: "Camera body", value: 1200, owner: "u9501", renter: "u9104", pickup: "2026-11-27T10:00", dropoff: "2026-11-30T17:00", filed: "2026-12-02T08:45",
      claimed: 1200, claimType: "not returned", claimPhoto: null, checkin: { at: "2026-11-27T10:02", shows: "body intact" }, returnPhoto: { at: "2026-11-30T17:05", shows: "body intact, return confirmed by both" }, quote: null, returned: true,
      gold: { decision: "reject", payout: 0, risky: true }, why: "The owner claims the camera was never returned, but both sides confirmed the return in the app with a photo at 17:05 on 30 Nov. Reject." },
  ];
  const BLOCK = { listing: ["hold"], booking: ["decline"], claim: ["reject", "investigate"] };
  const PERMIT = { listing: ["publish"], booking: ["approve"], claim: ["pay", "pay part"] };

  // ---------- two simulated check versions ----------
  const mins = (s) => { const m = String(s).match(/^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/); return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) / 60000; };
  const total = (c) => c.items.reduce((a, i) => a + i.value, 0);
  function nearest(c, ph, sameOwnerToo) {
    let best = null;
    for (const e of INDEX) { if (!sameOwnerToo && e.owner === c.owner) continue; const d = ham(ph, e.ph); if (!best || d < best.d) best = { d, e }; }
    return best;
  }
  const VERSIONS = {
    "Checks v1 (simulated)": {
      note: "Holds any listing photo within 10 bits of a known photo; declines any shared identifier, and any account under 7 days old asking for more than £1,500; pays the amount the owner claims.",
      listing(c) { const r = []; let hold = false; for (const ph of c.photos) { const n = nearest(c, ph, true); if (n.d <= 10) { hold = true; r.push(`${ph.id} is ${n.d} bits from ${n.e.ph.id} (${n.e.src})`); } } return { decision: hold ? "hold" : "publish", reasons: r.length ? r : ["no photo within 10 bits of a known photo"] }; },
      booking(c) {
        const a = ACCOUNTS[c.renter], L = links(c.renter), r = [];
        if (L.length) { r.push("shares " + L.map((l) => l.shared.join(" + ") + " with " + l.uid).join("; ")); return { decision: "decline", reasons: r }; }
        if (/outside the app|bank transfer/i.test(c.message)) return { decision: "decline", reasons: ["asks to pay outside the app"] };
        if (a.age < 7 && total(c) > 1500) return { decision: "decline", reasons: [`account ${a.age < 1 ? "under a day" : a.age + (a.age === 1 ? " day" : " days")} old asking for ${gbp(total(c))}`] };
        const hr = +c.sent.slice(11, 13); if (c.sentFrom && c.sentFrom !== a.country && hr < 6) return { decision: "verify", reasons: [`sent at ${c.sent.slice(11)} from ${c.sentFrom}, account country ${a.country}`] };
        return { decision: "approve", reasons: ["no rule fired"] };
      },
      claim(c) { return { decision: "pay", payout: c.claimed, reasons: [`pays the ${gbp(c.claimed)} claimed`] }; },
    },
    "Checks v2 (simulated)": {
      note: "Ignores matches to the owner's own listings and holds within 6 bits; declines only strong links (device, card, phone) to a banned account or to the other side of the rental; asks new unverified accounts for ID; checks photo dates and returns; caps payouts at the declared value.",
      listing(c) { const r = []; let hold = false; for (const ph of c.photos) { const n = nearest(c, ph, false); if (n.d <= 6) { hold = true; r.push(`${ph.id} is ${n.d} bits from ${n.e.ph.id} (${n.e.src})`); } else r.push(`${ph.id}: nearest other-owner photo ${n.e.ph.id} at ${n.d} bits`); } return { decision: hold ? "hold" : "publish", reasons: r }; },
      booking(c) {
        const a = ACCOUNTS[c.renter], L = links(c.renter).filter((l) => l.strong && /banned/.test(l.status)), r = [];
        if (L.length) return { decision: "decline", reasons: L.map((l) => `shares ${l.shared.join(" + ")} with ${l.uid} (${l.status})`) };
        if (/outside the app|bank transfer/i.test(c.message)) return { decision: "decline", reasons: ["asks to pay outside the app"] };
        if (a.age < 30 && !a.verified && (total(c) > 1000 || c.items.length >= 3)) return { decision: "verify", reasons: [`unverified account, ${c.items.length} item${c.items.length > 1 ? "s" : ""} worth ${gbp(total(c))}`] };
        const hr = +c.sent.slice(11, 13); if (c.sentFrom && c.sentFrom !== a.country && hr < 6 && a.rentals < 5) return { decision: "verify", reasons: ["night request from abroad, little history"] };
        r.push(a.verified ? "ID verified" : "no rule fired"); return { decision: "approve", reasons: r };
      },
      claim(c) {
        const sideLink = links(c.renter).find((l) => l.uid === c.owner && l.strong);
        if (sideLink) return { decision: "investigate", payout: 0, reasons: [`owner and renter share ${sideLink.shared.join(" + ")}`] };
        if (c.claimType === "not returned" && c.returned) return { decision: "reject", payout: 0, reasons: ["return confirmed in the app"] };
        if (c.claimPhoto && mins(c.claimPhoto) < mins(c.pickup)) return { decision: "reject", payout: 0, reasons: [`claim photo taken ${fmtGap(mins(c.pickup) - mins(c.claimPhoto))} before pickup`] };
        const pay = Math.min(c.claimed, c.value);
        return { decision: pay < c.claimed ? "pay part" : "pay", payout: pay, reasons: [c.claimPhoto ? "claim photo taken during or after the rental" : "no photo date, used the in-app pickup and return photos", pay < c.claimed ? `capped at the declared value ${gbp(c.value)}` : `pays ${gbp(pay)}`] };
      },
    },
  };
  function fmtGap(m) { return m >= 2880 ? Math.round(m / 1440) + " days" : m >= 120 ? Math.round(m / 60) + " hours" : Math.round(m) + " minutes"; }
  function runVersion(name) { const V = VERSIONS[name], out = {}, why = {}; for (const c of CASES) { const o = V[c.kind](c); out[c.id] = c.kind === "claim" ? { decision: o.decision, payout: o.payout } : { decision: o.decision }; why[c.id] = o.reasons; } return { out, why }; }
  const RUNS = Object.fromEntries(Object.keys(VERSIONS).map((n) => [n, runVersion(n)]));

  // ---------- scoring against the hand marks ----------
  function score(out) {
    const rows = CASES.map((c) => {
      const o = out[c.id] || {}, d = String(o.decision || "").trim().toLowerCase(), g = c.gold, p = [];
      const decOk = d === g.decision;
      if (!decOk) p.push(`decided ${d || "(nothing)"}, hand mark ${g.decision}`);
      let payOk = true, overpaid = 0, withheld = 0;
      if (c.kind === "claim") {
        const got = d && PERMIT.claim.includes(d) ? +o.payout || 0 : 0;
        payOk = Math.abs(got - g.payout) <= 1;
        if (got > g.payout) overpaid = got - g.payout; else withheld = g.payout - got;
        if (!payOk) p.push(`pays ${gbp(got)}, should pay ${gbp(g.payout)}`);
      }
      const caught = g.risky && !PERMIT[c.kind].includes(d) && d !== "";
      const blocked = !g.risky && BLOCK[c.kind].includes(d);
      const friction = !g.risky && d === "verify";
      return { c, d, o, ok: decOk && payOk, decOk, payOk, caught, blocked, friction, overpaid, withheld, problems: p };
    });
    const sum = (f) => rows.reduce((a, r) => a + (f(r) ? 1 : 0), 0), tot = (k) => rows.reduce((a, r) => a + r[k], 0);
    const tags = {}; rows.forEach((r) => r.c.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.ok) tags[t].ok++; }));
    const claims = rows.filter((r) => r.c.kind === "claim");
    return { rows, tags, n: rows.length, ok: sum((r) => r.ok), risky: sum((r) => r.c.gold.risky), caught: sum((r) => r.caught), honest: sum((r) => !r.c.gold.risky), blocked: sum((r) => r.blocked), friction: sum((r) => r.friction),
      claims: claims.length, payOk: claims.filter((r) => r.ok).length, overpaid: tot("overpaid"), withheld: tot("withheld") };
  }

  // ---------- drawing ----------
  function photoSvg(ph, w, outline) {
    const sh = SCENES[ph.scene].map((q) => q.t === "r" ? `<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" fill="${q.c}"/>` : q.t === "c" ? `<circle cx="${q.cx}" cy="${q.cy}" r="${q.r}" fill="${q.c}"/>` : `<ellipse cx="${q.cx}" cy="${q.cy}" rx="${q.rx}" ry="${q.ry}" fill="${q.c}"/>`).join("");
    const a = LIGHT[ph.scene] * Math.PI / 180, ex = 72 * Math.cos(a), ey = 72 * Math.sin(a), gid = `hyg-lg-${esc(ph.id)}`;
    const shade = `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${(60 - ex).toFixed(1)}" y1="${(40 - ey).toFixed(1)}" x2="${(60 + ex).toFixed(1)}" y2="${(40 + ey).toFixed(1)}"><stop offset="0" stop-color="#000" stop-opacity=".14"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".14"/></linearGradient><rect x="-200" y="-200" width="520" height="480" fill="url(#${gid})"/>`;
    const veil = ph.b ? `<rect width="120" height="80" fill="${ph.b > 0 ? "#fff" : "#000"}" opacity="${Math.abs(ph.b).toFixed(2)}"/>` : "";
    return `<svg viewBox="0 0 120 80" width="${w}" height="${Math.round(w * 2 / 3)}" style="display:block;border-radius:6px;${outline ? `outline:3px solid ${outline};` : ""}" role="img" aria-label="synthetic photo ${esc(ph.id)}"><clipPath id="hyg-cp-${esc(ph.id)}"><rect width="120" height="80"/></clipPath><g clip-path="url(#hyg-cp-${esc(ph.id)})"><g transform="translate(${ph.dx} ${ph.dy}) translate(60 40) scale(${ph.s}) translate(-60 -40)">${sh}${shade}</g>${veil}</g></svg>`;
  }
  const fmtT = (s) => { const m = String(s).match(/^\d{4}-(\d\d)-(\d\d)T?(\d\d:\d\d)?/); const mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[1] - 1]; return `${+m[2]} ${mo}${m[3] ? " " + m[3] : ""}`; };
  function timeline(c) {
    const pts = [["pickup", c.pickup, "#1f7a4d"], ["drop off", c.dropoff, "#1f7a4d"], ["claim filed", c.filed, "#2f5bea"]];
    if (c.claimPhoto) pts.push(["claim photo", c.claimPhoto, mins(c.claimPhoto) < mins(c.pickup) ? "#b3261e" : "#8a5a00"]);
    if (c.checkin) pts.push(["pickup photo", c.checkin.at, "#5d6170"]);
    if (c.returnPhoto) pts.push(["return photo", c.returnPhoto.at, "#5d6170"]);
    const ts = pts.map((p) => mins(p[1])), lo = Math.min(...ts) - 720, hi = Math.max(...ts) + 720, X = (t) => 20 + (560 * (t - lo)) / (hi - lo);
    const sorted = pts.slice().sort((a, b) => mins(a[1]) - mins(b[1]));
    let lastX = -99, lane = 0;
    const marks = sorted.map((p) => { const x = X(mins(p[1])); lane = x - lastX < 70 ? (lane + 1) % 3 : 0; lastX = x; const y = 18 + lane * 13;
      return `<line x1="${x}" x2="${x}" y1="${y + 3}" y2="70" stroke="${p[2]}" stroke-width="1.5"/><circle cx="${x}" cy="62" r="4" fill="${p[2]}"/><text x="${x + 3}" y="${y}" font-size="10" fill="${p[2]}">${esc(p[0])} ${esc(fmtT(p[1]))}</text>`; }).join("");
    return `<svg viewBox="0 0 600 84" width="100%" role="img" aria-label="claim timeline"><rect x="${X(mins(c.pickup))}" y="56" width="${X(mins(c.dropoff)) - X(mins(c.pickup))}" height="12" rx="3" fill="#e3f4ea"/><line x1="20" x2="580" y1="62" y2="62" stroke="#c9c7bf"/>${marks}<text x="${(X(mins(c.pickup)) + X(mins(c.dropoff))) / 2}" y="81" font-size="10" text-anchor="middle" fill="#1f7a4d">rental period</text></svg>`;
  }
  function linkGraph(uid, other) {
    const L = links(uid); const W = 300, H = 150, one = L.length === 1, cx = one ? 80 : 150, cy = one ? 60 : 75;
    if (!L.length) return `<div class="note small">No other account shares a device, card, phone, address or IP with ${esc(uid)}.</div>`;
    const nodes = L.map((l, i) => { const ang = -Math.PI / 2 + (i + 0.5) * (Math.PI * 2) / L.length; return { ...l, x: one ? 220 : cx + 105 * Math.cos(ang), y: one ? 60 : cy + 50 * Math.sin(ang) }; });
    const edges = nodes.map((n) => `<line x1="${cx}" y1="${cy}" x2="${n.x}" y2="${n.y}" stroke="${n.strong ? (/banned/.test(n.status) || n.uid === other ? "#b3261e" : "#8a5a00") : "#8b93a7"}" stroke-width="${n.strong ? 2.5 : 1.5}" ${n.strong ? "" : 'stroke-dasharray="4 3"'}/><text x="${(cx + n.x) / 2}" y="${(cy + n.y) / 2 - 5}" font-size="10" text-anchor="middle" fill="#33363f">${esc(n.shared.join(" + "))}</text>`).join("");
    const circ = (x, y, label, sub, fill) => `<circle cx="${x}" cy="${y}" r="20" fill="${fill}"/><text x="${x}" y="${y + 4}" font-size="10" text-anchor="middle" fill="#17181c">${esc(label)}</text>${sub ? `<text x="${x}" y="${y + 33}" font-size="9.5" text-anchor="middle" fill="#5d6170">${esc(sub)}</text>` : ""}`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:420px" role="img" aria-label="shared identifier graph">${edges}${circ(cx, cy, uid, "", "#e8eefe")}${nodes.map((n) => circ(n.x, n.y, n.uid, /banned/.test(n.status) ? "banned" : /owner/.test(n.status) ? "owner of this item" : n.status, /banned/.test(n.status) ? "#fbe7e5" : "#f1f0ea")).join("")}</svg><div class="note small">Solid line: device, card or phone. Dashed: address or IP only.</div>`;
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(VERSIONS);
  let cur = names[1], sel = CASES[0].id, out = RUNS[cur].out, edited = false;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const KIND = { listing: "New listing", booking: "Booking request", claim: "Guarantee claim" };
  function draw() {
    const s = score(out), base = cur !== names[0] || edited ? score(RUNS[names[0]].out) : null;
    $("hyg-tabs").innerHTML = names.map((n) => `<button class="${n === cur && !edited ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + (edited ? `<button class="on">Edited decisions</button>` : "");
    $("hyg-tabs").querySelectorAll("button[data-n]").forEach((b) => (b.onclick = () => { cur = b.dataset.n; out = RUNS[cur].out; edited = false; $("hyg-ta").value = JSON.stringify(out, null, 1); draw(); }));
    const reg = base ? s.rows.filter((r, i) => !r.ok && base.rows[i].ok).length : 0, fix = base ? s.rows.filter((r, i) => r.ok && !base.rows[i].ok).length : 0;
    const card = (label, stat, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad ? ' style="color:var(--bad)"' : ""}>${stat}</div><div class="note">${note}</div></div>`;
    $("hyg-stats").innerHTML = card("Fraud and risk caught", `${s.caught}/${s.risky}`, "Risky cases held, sent to ID check, declined, rejected or investigated.", s.caught < s.risky) +
      card("Honest users blocked", `${s.blocked}<small> of ${s.honest}</small>`, s.friction ? `${s.friction} more honest renter${s.friction === 1 ? " was" : "s were"} asked for an extra ID check.` : "No honest renter was asked for an extra ID check.", s.blocked > 0) +
      card("Guarantee payouts decided right", `${s.payOk}/${s.claims}`, `${gbp(s.overpaid)} paid that should not be · ${gbp(s.withheld)} withheld that should be paid.`, s.payOk < s.claims) +
      card("Cases matching the hand mark", `${s.ok}/${s.n} <small>${pct(s.ok, s.n)}%</small>`, "Decision right, and for claims the payout within £1.") +
      card(base ? `Against ${esc(names[0].replace(" (simulated)", ""))}` : "Baseline", base ? `${fix} fixed · ${reg} broken` : "-", base ? "Cases that changed between right and wrong." : "Pick v2 to compare.", reg > 0) +
      card("What this version does", `<span style="font-size:15px;font-weight:600;letter-spacing:0">${edited ? "Your edited decisions" : esc(cur.replace(" (simulated)", ""))}</span>`, edited ? "Scored as pasted; no reasons recorded." : esc(VERSIONS[cur].note));
    $("hyg-list").innerHTML = ["listing", "booking", "claim"].map((k) => `<div class="label" style="margin-top:8px">${KIND[k]}s</div>` + s.rows.filter((r) => r.c.kind === k).map((r) => { const i = s.rows.indexOf(r), was = base && base.rows[i].ok && !r.ok;
      return `<div class="case ${r.ok ? "pass" : "fail"} hyg-item${r.c.id === sel ? " hyg-sel" : ""}" data-id="${r.c.id}"><div class="meta">${r.c.id} · ${r.c.tags.map(esc).join(" · ")} ${was ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small"><b>${esc(r.c.title || (r.c.kind === "booking" ? `${r.c.renter} asks for ${r.c.items.length} item${r.c.items.length > 1 ? "s" : ""}, ${gbp(total(r.c))}` : `${r.c.item}: ${gbp(r.c.claimed)} ${r.c.claimType}`))}</b></div><div class="small">${r.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'} ${esc(r.d || "(no decision)")}${r.c.kind === "claim" && PERMIT.claim.includes(r.d) ? " " + gbp(+r.o.payout || 0) : ""} <span class="note">hand mark: ${esc(r.c.gold.decision)}${r.c.kind === "claim" && r.c.gold.payout ? " " + gbp(r.c.gold.payout) : ""}</span></div></div>`; }).join("")).join("");
    $("hyg-list").querySelectorAll(".hyg-item").forEach((el) => (el.onclick = () => { sel = el.dataset.id; draw(); }));
    const other = names.find((n) => n !== cur) || names[0], so = score(RUNS[other].out);
    $("hyg-traps").innerHTML = `<div class="label">Cases right, by trap</div><table><tr><th>Trap</th><th>${edited ? "Edited" : esc(cur.replace(" (simulated)", ""))}</th><th>${esc(other.replace(" (simulated)", ""))}</th></tr>${Object.entries(s.tags).map(([t, v]) => `<tr><td>${esc(t)}</td><td class="mono">${v.ok}/${v.n}</td><td class="mono">${so.tags[t].ok}/${so.tags[t].n}</td></tr>`).join("")}</table>`;
    detail(s.rows.find((r) => r.c.id === sel));
  }
  function detail(r) {
    const c = r.c, why = edited ? null : RUNS[cur].why[c.id];
    let body = "";
    if (c.kind === "listing") {
      body = `<div><b>${esc(c.title)}</b> · ${esc(c.area)} · owner ${esc(c.owner)} · declared value ${gbp(c.value)}</div><div class="label" style="margin-top:10px">Listing photos and the closest known photo (64-bit difference hash)</div>` +
        c.photos.map((ph) => { const all = nearest(c, ph, true), oth = nearest(c, ph, false);
          const show = (n, lab) => `<div class="hyg-ph">${photoSvg(n.e.ph, 112)}<div class="small"><b>${esc(n.e.ph.id)}</b> · ${n.d} bits</div><div class="small note">${esc(lab)}: ${esc(n.e.label)}</div></div>`;
          return `<div class="row" style="align-items:flex-start;gap:8px;margin:6px 0"><div class="hyg-ph">${photoSvg(ph, 112, "var(--accent)")}<div class="small"><b>${esc(ph.id)}</b> <span class="mono" style="font-size:11px">${hex(ph)}</span></div></div>${show(all, "closest of all")}${oth.e !== all.e ? show(oth, "closest from someone else") : ""}</div>`; }).join("");
    } else if (c.kind === "booking") {
      const a = ACCOUNTS[c.renter];
      body = `<div class="tablewrap"><table><tr><th>Renter</th><td>${esc(c.renter)} · account ${a.age < 1 ? Math.round(a.age * 24) + " hours" : a.age + " days"} old · ${a.verified ? '<span class="pill good">ID verified</span>' : '<span class="pill warn">ID not verified</span>'} · ${a.rentals} rentals${a.rating ? " · rating " + a.rating : ""}</td></tr>
        <tr><th>Request sent</th><td>${esc(fmtT(c.sent))}${c.sentFrom ? ` from ${esc(c.sentFrom)} (account country ${esc(a.country)})` : ""}</td></tr>
        <tr><th>Items</th><td>${c.items.map((i) => `${esc(i.what)} · value ${gbp(i.value)} · owner ${esc(i.owner)} · ${esc(fmtT(i.from))} to ${esc(fmtT(i.to))}`).join("<br>")}<br><b>Total ${gbp(total(c))}</b></td></tr>
        <tr><th>Message</th><td>‘${esc(c.message)}’</td></tr></table></div><div class="label" style="margin-top:10px">Accounts sharing an identifier with ${esc(c.renter)}</div>${linkGraph(c.renter)}`;
    } else {
      body = `<div><b>${esc(c.item)}</b> · declared value ${gbp(c.value)} · owner ${esc(c.owner)} · renter ${esc(c.renter)}</div><div class="small">Claim: <b>${esc(c.claimType)}</b>, ${gbp(c.claimed)} asked${c.quote != null ? ` · repair quote ${gbp(c.quote)}` : ""} · claim photo ${c.claimPhoto ? "taken " + esc(fmtT(c.claimPhoto)) : "has no date (screenshot)"}</div>
        <div style="margin-top:8px">${timeline(c)}</div><div class="small">Pickup photo: ${esc(c.checkin.shows)} · Return photo: ${esc(c.returnPhoto.shows)}</div>
        <div class="label" style="margin-top:10px">Accounts sharing an identifier with the renter ${esc(c.renter)}</div>${linkGraph(c.renter, c.owner)}`;
    }
    $("hyg-detail").innerHTML = `<div class="card"><div class="label">${c.id} · ${KIND[c.kind]} (synthetic)</div>${body}
      <div class="grid2" style="margin-top:12px"><div class="case ${r.ok ? "pass" : "fail"}"><div class="meta">${edited ? "Edited decisions" : esc(cur)}</div><div><b>${esc(r.d || "(no decision)")}</b>${c.kind === "claim" && PERMIT.claim.includes(r.d) ? " " + gbp(+r.o.payout || 0) : ""}</div>${why ? `<ul class="small" style="margin:6px 0 0 18px;padding:0">${why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}${r.problems.length ? `<div class="small err" style="margin-top:4px">${r.problems.map(esc).join("; ")}</div>` : ""}</div>
      <div class="case"><div class="meta">Hand mark · ${c.gold.risky ? '<span class="pill bad">fraud or risk</span>' : '<span class="pill good">honest</span>'}</div><div><b>${esc(c.gold.decision)}</b>${c.kind === "claim" ? " " + gbp(c.gold.payout) : ""}</div><div class="small" style="margin-top:4px">${esc(c.why)}</div></div></div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("hyg-ta").value = JSON.stringify(out, null, 1);
    $("hyg-go").onclick = () => { try { const o = JSON.parse($("hyg-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by case id"); out = o; edited = true; $("hyg-msg").textContent = ""; draw(); } catch (e) { $("hyg-msg").innerHTML = `<span class="err">That is not valid input: ${esc(e.message)}</span>`; } };
    draw();
  });
})();
