/* Signing flow regression test set (demo). Twelve invented documents with recipients, signing order and fields,
   each replayed step by step (place fields, replace file, reorder, send, sign, remove recipient, change email,
   re-send link) through two synthetic signing engines. A separate checker compares every run with hand-marked
   expected values: field rectangles in PDF points, which signing attempts must be accepted or refused, the final
   status and the audit trail. It also re-hashes the audit chain and the sealed document with SHA-256 and checks
   timestamp order and the (clearly fake) seal certificate's validity window. Compliance rule names are simplified
   placeholders, not legal advice. All people, files and certificates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ---------- SHA-256 (FIPS 180-4), synchronous, UTF-8 input, hex output ----------
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(str) {
    const b = new TextEncoder().encode(str), n = b.length, total = ((n + 9 + 63) >> 6) << 6, m = new Uint8Array(total);
    m.set(b); m[n] = 0x80; const bits = n * 8; for (let i = 0; i < 8; i++) m[total - 1 - i] = Math.floor(bits / Math.pow(2, 8 * i)) & 255;
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Array(64);
    const ror = (x, r) => (x >>> r) | (x << (32 - r));
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = (m[o + 4 * i] << 24) | (m[o + 4 * i + 1] << 16) | (m[o + 4 * i + 2] << 8) | m[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) { const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, bb, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }
  const ZERO = "0".repeat(64);

  // ---------- page geometry: field box in % of the page as displayed -> PDF user space (points, origin bottom-left) ----------
  const LETTER = [612, 792], A4 = [595.28, 841.89], LEGAL = [612, 1008];
  const P = (size, rot) => ({ w: size[0], h: size[1], rot: rot || 0 });
  const sizeName = (p) => (p.w === 612 && p.h === 792 ? "Letter" : p.w === 612 && p.h === 1008 ? "Legal" : p.w === 595.28 ? "A4" : `${p.w}×${p.h}`);
  const r2 = (x) => Math.round(x * 100) / 100;
  function displayToPdf(dx, dy, W, H, rot) {
    if (rot === 90) return [dy, dx];
    if (rot === 180) return [W - dx, dy];
    if (rot === 270) return [W - dy, H - dx];
    return [dx, H - dy];
  }
  function pdfToDisplay(x, y, W, H, rot) {           // inverse of displayToPdf, used only for drawing
    if (rot === 90) return [y, x];
    if (rot === 180) return [W - x, y];
    if (rot === 270) return [H - y, W - x];
    return [x, H - y];
  }
  const dispSize = (p) => (p.rot === 90 || p.rot === 270 ? [p.h, p.w] : [p.w, p.h]);

  // ---------- twelve invented documents (Mon 2 Mar 2026 onwards, UTC) ----------
  const T = (d, hm) => `2026-03-${String(d).padStart(2, "0")}T${hm}:00Z`;
  const R = (id, name, role, order) => ({ id, name, email: name.toLowerCase().replace(" ", ".") + "@example.com", role, order });
  const F = (id, rid, type, page, px, py, pw, ph) => ({ id, rid, type, page, px, py, pw, ph });
  const CERT_OK = { subject: "CN=TEST ONLY Seal 9001, O=Example Test CA (fake)", serial: "9F:00:01", notBefore: "2026-01-01T00:00:00Z", notAfter: "2026-12-31T23:59:59Z" };
  const CERT_OLD = { subject: "CN=TEST ONLY Seal 9002, O=Example Test CA (fake)", serial: "9F:00:02", notBefore: "2025-03-01T00:00:00Z", notAfter: "2026-03-01T00:00:00Z" };
  const DOCS = [
    { id: "C01", title: "Plumvale mutual NDA.pdf", what: "Clean: one signer, signature and date", tags: ["clean"], created: T(2, "09:00"), pages: [P(LETTER)],
      recipients: [R("r1", "Ama Testrow", "SIGNER", 1)], fields: [F("f1", "r1", "SIGNATURE", 1, 10, 80, 30, 5), F("f2", "r1", "DATE", 1, 60, 80, 20, 5)],
      steps: [{ t: T(2, "09:05"), a: "send" }, { t: T(2, "10:00"), a: "sign", rid: "r1" }],
      gold: { status: "sealed", outcomes: ["accept"], fields: { f1: [1, [61.2, 118.8, 244.8, 158.4]], f2: [1, [367.2, 118.8, 489.6, 158.4]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "completed", "sealed"] } },
    { id: "C02", title: "Quorvant supply agreement.pdf", what: "Clean: two signers in order, plus a CC recipient", tags: ["clean", "signing order"], created: T(2, "11:00"), pages: [P(A4), P(A4)],
      recipients: [R("r1", "Ivo Placken", "SIGNER", 1), R("r2", "Rhea Dunmoor", "SIGNER", 2), R("r3", "Teo Varnish", "CC", 3)],
      fields: [F("f1", "r1", "SIGNATURE", 2, 10, 70, 35, 5), F("f2", "r1", "NAME", 2, 10, 76, 35, 3), F("f3", "r2", "SIGNATURE", 2, 55, 70, 35, 5), F("f4", "r2", "NAME", 2, 55, 76, 35, 3)],
      steps: [{ t: T(2, "11:10"), a: "send" }, { t: T(2, "13:00"), a: "sign", rid: "r1" }, { t: T(3, "09:30"), a: "sign", rid: "r2" }],
      gold: { status: "sealed", outcomes: ["accept", "accept"], fields: { f1: [2, [59.53, 210.47, 267.88, 252.57]], f2: [2, [59.53, 176.8, 267.88, 202.05]], f3: [2, [327.4, 210.47, 535.75, 252.57]], f4: [2, [327.4, 176.8, 535.75, 202.05]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "invited:r2", "signed:r2", "completed", "sealed"] } },
    { id: "C03", title: "Brindlewick floor plan schedule.pdf", what: "Page 2 is landscape, stored as a portrait page with /Rotate 90", tags: ["rotated page"], created: T(3, "10:00"), pages: [P(LETTER), P(LETTER, 90)],
      recipients: [R("r1", "Lise Okonbray", "SIGNER", 1)], fields: [F("f1", "r1", "SIGNATURE", 2, 55, 78, 30, 6), F("f2", "r1", "DATE", 2, 10, 78, 20, 6)],
      steps: [{ t: T(3, "10:05"), a: "send" }, { t: T(3, "12:00"), a: "sign", rid: "r1" }],
      gold: { status: "sealed", outcomes: ["accept"], fields: { f1: [2, [477.36, 435.6, 514.08, 673.2]], f2: [2, [477.36, 79.2, 514.08, 237.6]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "completed", "sealed"] } },
    { id: "C04", title: "Tavrin site lease annex.pdf", what: "A single page stored with /Rotate 270", tags: ["rotated page"], created: T(3, "14:00"), pages: [P(LETTER, 270)],
      recipients: [R("r1", "Cato Winterhill", "SIGNER", 1)], fields: [F("f1", "r1", "SIGNATURE", 1, 8, 70, 35, 6), F("f2", "r1", "INITIALS", 1, 85, 90, 8, 5)],
      steps: [{ t: T(3, "14:05"), a: "send" }, { t: T(3, "16:00"), a: "sign", rid: "r1" }],
      gold: { status: "sealed", outcomes: ["accept"], fields: { f1: [1, [146.88, 451.44, 183.6, 728.64]], f2: [1, [30.6, 55.44, 61.2, 118.8]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "completed", "sealed"] } },
    { id: "C05", title: "Orrelby loan pack.pdf", what: "Letter, A4 and Legal pages in one file; fields on pages 2 and 3", tags: ["mixed page sizes"], created: T(4, "09:00"), pages: [P(LETTER), P(A4), P(LEGAL)],
      recipients: [R("r1", "Mira Quintell", "SIGNER", 1)], fields: [F("f1", "r1", "INITIALS", 2, 80, 92, 10, 4), F("f2", "r1", "SIGNATURE", 3, 12, 88, 32, 4), F("f3", "r1", "DATE", 3, 60, 88, 20, 4)],
      steps: [{ t: T(4, "09:10"), a: "send" }, { t: T(4, "11:00"), a: "sign", rid: "r1" }],
      gold: { status: "sealed", outcomes: ["accept"], fields: { f1: [2, [476.22, 33.68, 535.75, 67.35]], f2: [3, [73.44, 80.64, 269.28, 120.96]], f3: [3, [367.2, 80.64, 489.6, 120.96]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "completed", "sealed"] } },
    { id: "C06", title: "Velmora board consent.pdf", what: "Two first-round signers share order 1; r2 is removed after r1 signs, so r3 (order 2) must be invited next", tags: ["removed recipient", "signing order", "audit"], created: T(4, "13:00"), pages: [P(LETTER)],
      recipients: [R("r1", "Odile Brask", "SIGNER", 1), R("r2", "Fenn Albury", "SIGNER", 1), R("r3", "Ula Prentiss", "SIGNER", 2)],
      fields: [F("f1", "r1", "SIGNATURE", 1, 8, 75, 25, 5), F("f2", "r2", "SIGNATURE", 1, 37, 75, 25, 5), F("f3", "r3", "SIGNATURE", 1, 66, 75, 25, 5)],
      steps: [{ t: T(4, "13:05"), a: "send" }, { t: T(4, "14:00"), a: "sign", rid: "r1" }, { t: T(4, "15:00"), a: "remove", rid: "r2" }, { t: T(5, "09:00"), a: "sign", rid: "r3" }],
      gold: { status: "sealed", outcomes: ["accept", "accept"], fields: { f1: [1, [48.96, 158.4, 201.96, 198.0]], f3: [1, [403.92, 158.4, 556.92, 198.0]] },
        audit: ["created", "sent", "invited:r1", "invited:r2", "signed:r1", "removed:r2", "invited:r3", "signed:r3", "completed", "sealed"] } },
    { id: "C07", title: "Halbrook referral agreement.pdf", what: "Signing order swapped before sending", tags: ["reordered recipients", "signing order"], created: T(5, "10:00"), pages: [P(LETTER)],
      recipients: [R("r1", "Hal Ferrow", "SIGNER", 1), R("r2", "Nell Kasprin", "SIGNER", 2)],
      fields: [F("f1", "r1", "SIGNATURE", 1, 10, 82, 30, 5), F("f2", "r2", "SIGNATURE", 1, 58, 82, 30, 5)],
      steps: [{ t: T(5, "10:20"), a: "reorder", order: { r1: 2, r2: 1 } }, { t: T(5, "10:30"), a: "send" }, { t: T(5, "12:00"), a: "sign", rid: "r2" }, { t: T(5, "15:00"), a: "sign", rid: "r1" }],
      gold: { status: "sealed", outcomes: ["accept", "accept"], fields: { f1: [1, [61.2, 102.96, 244.8, 142.56]], f2: [1, [354.96, 102.96, 538.56, 142.56]] },
        audit: ["created", "reordered", "sent", "invited:r2", "signed:r2", "invited:r1", "signed:r1", "completed", "sealed"] } },
    { id: "C08", title: "Pennock services order.pdf", what: "File replaced (2 Letter pages to 1 A4 page) after fields were placed on page 2", tags: ["replaced file", "seal"], created: T(6, "09:00"), pages: [P(LETTER), P(LETTER)],
      recipients: [R("r1", "Pia Gorrand", "SIGNER", 1)], fields: [F("f1", "r1", "SIGNATURE", 2, 10, 60, 30, 5), F("f2", "r1", "DATE", 2, 60, 60, 20, 5)],
      steps: [{ t: T(6, "09:20"), a: "replace", pages: [P(A4)] }, { t: T(6, "09:25"), a: "place", fields: [F("f3", "r1", "SIGNATURE", 1, 10, 84, 30, 5), F("f4", "r1", "DATE", 1, 60, 84, 20, 5)] },
        { t: T(6, "09:30"), a: "send" }, { t: T(6, "11:00"), a: "sign", rid: "r1" }],
      gold: { status: "sealed", outcomes: ["accept"], fields: { f3: [1, [59.53, 92.61, 238.11, 134.7]], f4: [1, [357.17, 92.61, 476.22, 134.7]] },
        audit: ["created", "file_replaced", "sent", "invited:r1", "signed:r1", "completed", "sealed"] } },
    { id: "C09", title: "Corvessa contractor agreement.pdf", what: "Signer 2's email changed after the invite; the old link is then used", tags: ["changed email", "links", "audit"], created: T(9, "09:00"), pages: [P(LETTER)],
      recipients: [R("r1", "Joss Elverly", "SIGNER", 1), R("r2", "Kit Marrowby", "SIGNER", 2)],
      fields: [F("f1", "r1", "SIGNATURE", 1, 10, 80, 30, 5), F("f2", "r2", "SIGNATURE", 1, 58, 80, 30, 5)],
      steps: [{ t: T(9, "09:05"), a: "send" }, { t: T(9, "10:00"), a: "sign", rid: "r1" }, { t: T(9, "12:00"), a: "email", rid: "r2", to: "k.marrowby@example.com" },
        { t: T(9, "13:00"), a: "sign", rid: "r2", link: "old" }, { t: T(9, "14:00"), a: "sign", rid: "r2" }],
      gold: { status: "sealed", outcomes: ["accept", "reject", "accept"], fields: { f1: [1, [61.2, 118.8, 244.8, 158.4]], f2: [1, [354.96, 118.8, 538.56, 158.4]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "invited:r2", "email_changed:r2", "invited:r2", "rejected:r2", "signed:r2", "completed", "sealed"] } },
    { id: "C10", title: "Dunmere storage licence.pdf", what: "Signer opens the link after it expired (7 days), sender re-sends it", tags: ["expired link", "links"], created: T(2, "08:30"), linkDays: 7, pages: [P(LETTER)],
      recipients: [R("r1", "Sef Tolliver", "SIGNER", 1)], fields: [F("f1", "r1", "SIGNATURE", 1, 10, 80, 30, 5)],
      steps: [{ t: T(2, "09:00"), a: "send" }, { t: T(11, "09:00"), a: "sign", rid: "r1" }, { t: T(11, "09:30"), a: "resend", rid: "r1" }, { t: T(11, "10:00"), a: "sign", rid: "r1" }],
      gold: { status: "sealed", outcomes: ["reject", "accept"], fields: { f1: [1, [61.2, 118.8, 244.8, 158.4]] },
        audit: ["created", "sent", "invited:r1", "rejected:r1", "link_reissued:r1", "signed:r1", "completed", "sealed"] } },
    { id: "C11", title: "Ashmoor partnership deed.pdf", what: "Signers 2 and 3 share signing order 2; signer 3 signs first", tags: ["parallel signers", "signing order"], created: T(10, "09:00"), pages: [P(LETTER)],
      recipients: [R("r1", "Wren Castellane", "SIGNER", 1), R("r2", "Dov Ashgrove", "SIGNER", 2), R("r3", "Ines Pellory", "SIGNER", 2)],
      fields: [F("f1", "r1", "SIGNATURE", 1, 8, 75, 25, 5), F("f2", "r2", "SIGNATURE", 1, 37, 75, 25, 5), F("f3", "r3", "SIGNATURE", 1, 66, 75, 25, 5)],
      steps: [{ t: T(10, "09:05"), a: "send" }, { t: T(10, "10:00"), a: "sign", rid: "r1" }, { t: T(10, "11:00"), a: "sign", rid: "r3" }, { t: T(10, "15:00"), a: "sign", rid: "r2" }],
      gold: { status: "sealed", outcomes: ["accept", "accept", "accept"], fields: { f1: [1, [48.96, 158.4, 201.96, 198.0]], f2: [1, [226.44, 158.4, 379.44, 198.0]], f3: [1, [403.92, 158.4, 556.92, 198.0]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "invited:r2", "invited:r3", "signed:r3", "signed:r2", "completed", "sealed"] } },
    { id: "C12", title: "Kelloway equipment lease.pdf", what: "The seal certificate expired on 1 Mar; the document completes on 3 Mar", tags: ["certificate", "seal"], created: T(3, "08:00"), cert: CERT_OLD, pages: [P(LETTER)],
      recipients: [R("r1", "Basil Orrimond", "SIGNER", 1)], fields: [F("f1", "r1", "SIGNATURE", 1, 10, 80, 30, 5)],
      steps: [{ t: T(3, "08:10"), a: "send" }, { t: T(3, "09:00"), a: "sign", rid: "r1" }],
      gold: { status: "seal_blocked", outcomes: ["accept"], fields: { f1: [1, [61.2, 118.8, 244.8, 158.4]] },
        audit: ["created", "sent", "invited:r1", "signed:r1", "completed", "seal_blocked"] } },
  ];

  // ---------- two synthetic signing engines (the "releases" under test) ----------
  const RELEASES = {
    "Release A": { rot: "ignore", size: "first", removal: "rewrite", replace: "keep", oldLink: "accept", backdate: true, certCheck: false, parallel: "group", hashOf: "final", order: "atCreate" },
    "Release B": { rot: "270as90", size: "own", removal: "skip", replace: "drop", oldLink: "revoke", backdate: false, certCheck: true, parallel: "listIndex", hashOf: "uploaded", order: "live" },
  };
  const REQUIRED = (r) => r.role === "SIGNER" || r.role === "APPROVER";
  function serialize(pages, fields) {                     // stands in for the sealed PDF bytes
    return ["%SYNTHETIC-PDF-1.7"].concat(pages.map((p, i) => `page ${i + 1} ${p.w}x${p.h} rotate ${p.rot}`),
      fields.slice().sort((a, b) => (a.id < b.id ? -1 : 1)).map((f) => `stamp ${f.id} page ${f.page} [${f.rect ? f.rect.join(" ") : "none"}] ${f.type} ${f.value || ""}`), ["%%EOF"]).join("\n");
  }
  function runEngine(doc, fl) {
    let pages = doc.pages.map((p) => ({ ...p }));
    const uploaded = pages.map((p) => ({ ...p }));
    const linkMs = (doc.linkDays || 30) * 864e5, cert = doc.cert || CERT_OK;
    const rec = doc.recipients.map((r) => ({ ...r, order0: r.order, removed: false, signed: false, token: null, issued: null, old: [] }));
    const byId = (id) => rec.find((r) => r.id === id);
    const place = (f) => {
      const pg = pages[f.page - 1];
      if (!pg) return { ...f, rect: null };
      let W = pg.w, H = pg.h, rot = pg.rot;
      if (fl.size === "first") { W = pages[0].w; H = pages[0].h; }
      if (fl.rot === "ignore") rot = 0;
      if (fl.rot === "270as90" && rot === 270) rot = 90;
      const [DW, DH] = rot === 90 || rot === 270 ? [H, W] : [W, H];
      const a = displayToPdf(f.px / 100 * DW, f.py / 100 * DH, W, H, rot), b = displayToPdf((f.px + f.pw) / 100 * DW, (f.py + f.ph) / 100 * DH, W, H, rot);
      return { ...f, rect: [r2(Math.min(a[0], b[0])), r2(Math.min(a[1], b[1])), r2(Math.max(a[0], b[0])), r2(Math.max(a[1], b[1]))] };
    };
    let fields = doc.fields.map(place), status = "draft", sentAt = null, certOut = null, finalDoc = null;
    const audit = [], attempts = [];
    const log = (t, ev, actor, detail) => {
      const seq = audit.length + 1, prev = audit.length ? audit[audit.length - 1].hash : ZERO;
      const e = { seq, ts: t, ev, actor: actor || "system", detail: detail || "", prev };
      e.hash = sha256([e.prev, e.seq, e.ts, e.ev, e.actor, e.detail].join("|")); audit.push(e);
    };
    const ord = (r) => (fl.order === "live" ? r.order : r.order0);
    const active = () => rec.filter((r) => REQUIRED(r) && (fl.removal === "rewrite" || !r.removed));
    const issue = (r, t) => { if (r.token) r.old.push({ token: r.token, issued: r.issued }); r.issued = t; r.token = sha256(`${doc.id}|${r.id}|${r.email}|${t}`).slice(0, 12); };
    function inviteNext(t) {
      const wait = active().filter((r) => !r.signed); if (!wait.length) return;
      const lo = Math.min(...wait.map(ord));
      wait.filter((r) => ord(r) === lo && !r.token && !r.removed).forEach((r) => { issue(r, t); log(t, "invited:" + r.id, "system", "to " + r.email); });
    }
    function complete(t) {
      status = "completed"; log(t, "completed");
      const ms = Date.parse(t);
      if (fl.certCheck && (ms < Date.parse(cert.notBefore) || ms > Date.parse(cert.notAfter))) { status = "seal_blocked"; log(t, "seal_blocked", "system", "certificate " + cert.serial + " not valid at " + t); return; }
      finalDoc = serialize(pages, fields);
      const hashed = fl.hashOf === "uploaded" ? serialize(uploaded, fields) : finalDoc;
      certOut = { ...cert, documentHash: sha256(hashed), sealedAt: t };
      status = "sealed"; log(t, "sealed", "system", "sha256 " + certOut.documentHash.slice(0, 16) + "…");
    }
    log(doc.created, "created", "sender@example.com", doc.title);
    for (const s of doc.steps) {
      const r = s.rid ? byId(s.rid) : null;
      if (s.a === "place") fields = fields.concat(s.fields.map(place));
      else if (s.a === "replace") {
        pages = s.pages.map((p) => ({ ...p }));
        if (fl.replace === "drop") fields = fields.filter((f) => f.page <= pages.length).map(place);
        log(s.t, "file_replaced", "sender@example.com", `${pages.length} page(s)`);
      } else if (s.a === "reorder") { rec.forEach((x) => { if (s.order[x.id]) x.order = s.order[x.id]; }); log(s.t, "reordered", "sender@example.com", JSON.stringify(s.order)); }
      else if (s.a === "send") { status = "pending"; sentAt = s.t; log(s.t, "sent", "sender@example.com"); inviteNext(s.t); }
      else if (s.a === "remove") {
        r.removed = true;
        if (fl.removal === "rewrite") {                     // Release A deletes the removed recipient's history instead of appending to it
          for (let i = audit.length - 1; i >= 0; i--) if (audit[i].ev.endsWith(":" + r.id)) audit.splice(i, 1);
        } else { fields = fields.filter((f) => f.rid !== r.id); log(s.t, "removed:" + r.id, "sender@example.com"); inviteNext(s.t); }
      } else if (s.a === "email") {
        const was = r.email; r.email = s.to;
        if (fl.oldLink === "accept") { r.old.push({ token: r.token, issued: r.issued, keep: true }); r.token = null; }
        log(fl.backdate ? sentAt : s.t, "email_changed:" + r.id, "sender@example.com", was + " to " + s.to);
        issue(r, s.t); log(s.t, "invited:" + r.id, "system", "to " + r.email);
      } else if (s.a === "resend") { issue(r, s.t); log(s.t, "link_reissued:" + r.id, "sender@example.com"); }
      else if (s.a === "sign") {
        const ms = Date.parse(s.t);
        const tok = s.link === "old" ? r.old[r.old.length - 1] : { token: r.token, issued: r.issued };
        let why = "";
        if (status !== "pending") why = "document is not open for signing (" + status + ")";
        else if (r.removed) why = "recipient was removed";
        else if (r.signed) why = "already signed";
        else if (!tok || !tok.token) why = "no signing link issued yet";
        else if (s.link === "old" && !tok.keep) why = "link was revoked";
        else if (ms > Date.parse(tok.issued) + linkMs) why = "link expired";
        else {
          const before = active().filter((x) => !x.signed && ord(x) < ord(r));
          const sameAhead = fl.parallel === "listIndex" ? active().filter((x) => !x.signed && ord(x) === ord(r) && rec.indexOf(x) < rec.indexOf(r)) : [];
          if (before.length || sameAhead.length) why = "not this recipient's turn";
        }
        attempts.push({ rid: r.id, t: s.t, link: s.link || "current", ok: !why, why });
        if (why) { log(s.t, "rejected:" + r.id, r.email, why); continue; }
        r.signed = true;
        fields.filter((f) => f.rid === r.id).forEach((f) => { f.value = f.type === "DATE" ? s.t.slice(0, 10) : f.type === "INITIALS" ? r.name.split(" ").map((w) => w[0]).join("") : f.type === "SIGNATURE" ? "signed by " + r.name + " <" + r.email + ">" : r.name; });
        log(s.t, "signed:" + r.id, r.email);
        if (active().every((x) => x.signed)) complete(s.t); else inviteNext(s.t);
      }
    }
    return { status, pages: pages.length, fields: fields.map((f) => ({ id: f.id, rid: f.rid, type: f.type, page: f.page, rect: f.rect, filled: !!f.value })), attempts, audit, certificate: certOut, finalDoc };
  }

  // ---------- independent checker: run output vs hand-marked expected values ----------
  const TOL = 2;                                          // points
  function check(doc, out) {
    const probs = [], add = (kind, msg) => probs.push({ kind, msg });
    if (!out || typeof out !== "object") { add("order", "no output for this document"); return probs; }
    const g = doc.gold, fs = Array.isArray(out.fields) ? out.fields : [], finalPages = (doc.steps.filter((s) => s.a === "replace").pop() || doc).pages.length;
    for (const [fid, [pg, rect]] of Object.entries(g.fields)) {
      const f = fs.find((x) => x.id === fid);
      if (!f) { add("field", `${fid} is missing`); continue; }
      if (f.page !== pg || !Array.isArray(f.rect)) { add("field", `${fid} is on page ${f.page}${Array.isArray(f.rect) ? "" : " with no position"}, expected page ${pg}`); continue; }
      const off = Math.max(...rect.map((v, i) => Math.abs(v - f.rect[i])));
      if (off > TOL) add("field", `${fid} (${f.type}) misplaced by up to ${off.toFixed(1)} pt`);
      if (g.status !== "pending" && !f.filled) add("field", `${fid} was never completed`);
    }
    fs.filter((f) => !g.fields[f.id]).forEach((f) => add("field", f.page > finalPages ? `stale field ${f.id} kept on page ${f.page}, which the current file does not have` : `unexpected field ${f.id} (${f.type}) still on the document`));
    const want = doc.gold.outcomes, got = Array.isArray(out.attempts) ? out.attempts : [];
    want.forEach((w, i) => {
      const a = got[i];
      if (!a) { add("order", `signing attempt ${i + 1} has no result`); return; }
      if (w === "reject" && a.ok) add("security", `attempt ${i + 1} by ${a.rid} (${a.link} link) was accepted but must be refused`);
      if (w === "accept" && !a.ok) add("order", `attempt ${i + 1} by ${a.rid} was refused: ${a.why}`);
    });
    if (out.status !== g.status) add("order", `document ended as ${out.status}, expected ${g.status}`);
    const au = Array.isArray(out.audit) ? out.audit : [];
    for (let i = 0; i < au.length; i++) {
      const e = au[i], prev = i ? au[i - 1].hash : ZERO;
      if (e.prev !== prev) { add("audit", `hash chain broken at entry ${i + 1} (${e.ev}): prev does not match entry ${i}'s hash`); break; }
      if (sha256([e.prev, e.seq, e.ts, e.ev, e.actor, e.detail].join("|")) !== e.hash) { add("audit", `entry ${i + 1} (${e.ev}) does not match its own hash`); break; }
    }
    for (let i = 1; i < au.length; i++) if (Date.parse(au[i].ts) < Date.parse(au[i - 1].ts)) add("audit", `entry ${i + 1} (${au[i].ev}) is timestamped ${au[i].ts.slice(5, 16).replace("T", " ")}, before entry ${i} (${au[i - 1].ts.slice(5, 16).replace("T", " ")})`);
    const evs = au.map((e) => e.ev), left = evs.slice();
    const missing = g.audit.filter((x) => { const k = left.indexOf(x); if (k < 0) return true; left.splice(k, 1); return false; });
    if (missing.length) add("audit", "audit trail is missing " + missing.join(", "));
    if (left.length) add("audit", "unexpected audit events " + left.join(", "));
    if (!missing.length && !left.length && evs.join() !== g.audit.join()) add("audit", "audit events are out of order");
    if (out.status === "sealed") {
      const c = out.certificate || {};
      if (typeof out.finalDoc !== "string" || sha256(out.finalDoc) !== c.documentHash) add("seal", "certificate document hash does not match SHA-256 of the sealed file");
      const ms = Date.parse(c.sealedAt);
      if (!(ms >= Date.parse(c.notBefore) && ms <= Date.parse(c.notAfter))) add("seal", `sealed at ${String(c.sealedAt).slice(0, 10)} with certificate ${c.serial} valid only ${String(c.notBefore).slice(0, 10)} to ${String(c.notAfter).slice(0, 10)}`);
    }
    return probs;
  }

  // ---------- rendering ----------
  const KINDS = [["field", "Field problems"], ["order", "Order or status problems"], ["audit", "Audit trail problems"], ["seal", "Seal problems"], ["security", "Accepted but should be refused"]];
  const RUNS = {}; Object.keys(RELEASES).forEach((k) => { RUNS[k] = {}; DOCS.forEach((d) => (RUNS[k][d.id] = runEngine(d, RELEASES[k]))); });
  let cur = "Release A", open = "C03";
  const score = (outs) => DOCS.map((d) => ({ d, probs: check(d, outs[d.id]) }));
  function pageSvg(doc, p, i, out) {
    const pg = (doc.steps.filter((s) => s.a === "replace").pop() || doc).pages[i];
    const [DW, DH] = dispSize(pg), sc = 150 / Math.max(DW, DH), w = DW * sc, h = DH * sc;
    const box = (rect, cls) => {
      const a = pdfToDisplay(rect[0], rect[1], pg.w, pg.h, pg.rot), b = pdfToDisplay(rect[2], rect[3], pg.w, pg.h, pg.rot);
      const x = Math.min(a[0], b[0]) * sc, y = Math.min(a[1], b[1]) * sc, ww = Math.abs(a[0] - b[0]) * sc, hh = Math.abs(a[1] - b[1]) * sc;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${ww.toFixed(1)}" height="${hh.toFixed(1)}" class="${cls}"/>`;
    };
    const gold = Object.values(doc.gold.fields).filter(([pp]) => pp === i + 1).map(([, r]) => box(r, "dcs-exp")).join("");
    const got = (out && Array.isArray(out.fields) ? out.fields : []).filter((f) => f.page === i + 1 && Array.isArray(f.rect)).map((f) => {
      const g = doc.gold.fields[f.id], ok = g && g[0] === f.page && Math.max(...g[1].map((v, k) => Math.abs(v - f.rect[k]))) <= TOL;
      return box(f.rect, ok ? "dcs-ok" : "dcs-bad");
    }).join("");
    return `<div style="display:inline-block;margin:0 10px 8px 0;vertical-align:top"><svg width="${w.toFixed(0)}" height="${h.toFixed(0)}" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" role="img" aria-label="page ${i + 1}"><rect x="0.5" y="0.5" width="${(w - 1).toFixed(1)}" height="${(h - 1).toFixed(1)}" class="dcs-pg"/>${gold}${got}</svg><div class="small note">p${i + 1} · ${sizeName(pg)}${pg.rot ? " · /Rotate " + pg.rot : ""}</div></div>`;
  }
  function detail(doc, out, probs) {
    const pages = (doc.steps.filter((s) => s.a === "replace").pop() || doc).pages;
    const stale = (out && Array.isArray(out.fields) ? out.fields : []).filter((f) => f.page > pages.length);
    const want = doc.gold.outcomes, got = out && Array.isArray(out.attempts) ? out.attempts : [];
    const att = want.map((w, i) => { const a = got[i] || {}; const ok = (w === "accept") === !!a.ok; return `<tr><td>${i + 1}</td><td class="mono">${esc(a.rid || "")}</td><td>${esc(a.link || "")}</td><td>${w}</td><td>${a.ok ? "accepted" : "refused" + (a.why ? ": " + esc(a.why) : "")}</td><td>${ok ? '<span class="pill good">ok</span>' : '<span class="pill bad">wrong</span>'}</td></tr>`; }).join("");
    const au = out && Array.isArray(out.audit) ? out.audit : [];
    const rows = au.map((e, i) => { const chain = e.prev === (i ? au[i - 1].hash : ZERO), self = sha256([e.prev, e.seq, e.ts, e.ev, e.actor, e.detail].join("|")) === e.hash, back = i && Date.parse(e.ts) < Date.parse(au[i - 1].ts);
      return `<tr><td>${e.seq}</td><td class="mono">${esc(String(e.ts).slice(5, 16).replace("T", " "))}${back ? ' <span class="pill bad">earlier</span>' : ""}</td><td class="mono">${esc(e.ev)}</td><td class="small">${esc(e.detail)}</td><td class="mono small">${esc(String(e.hash).slice(0, 10))}…</td><td>${chain && self ? '<span class="pill good">links</span>' : '<span class="pill bad">' + (chain ? "hash" : "chain") + "</span>"}</td></tr>`; }).join("");
    const c = out && out.certificate;
    return `<div class="card" style="margin-top:12px"><div class="label">${esc(doc.id)} · ${esc(doc.title)} · ${esc(cur)}</div><p class="small" style="margin:0 0 10px">${esc(doc.what)}. Recipients: ${doc.recipients.map((r) => `${esc(r.id)} ${esc(r.name)} (${r.role}, order ${r.order})`).join("; ")}.</p>
      <div>${pages.map((p, i) => pageSvg(doc, p, i, out)).join("")}</div>
      <p class="small note" style="margin:2px 0 10px"><span class="dcs-key dcs-kexp"></span> expected field box (hand-marked) <span class="dcs-key dcs-kok"></span> release box within ${TOL} pt <span class="dcs-key dcs-kbad"></span> release box off target${stale.length ? ` · ${stale.length} field(s) sit on page ${[...new Set(stale.map((f) => f.page))].join(", ")}, which the current file does not have` : ""}</p>
      ${probs.length ? `<div style="margin-bottom:10px">${probs.map((p) => `<div class="small"><span class="pill ${p.kind === "security" ? "bad" : "warn"}">${p.kind}</span> ${esc(p.msg)}</div>`).join("")}</div>` : '<div style="margin-bottom:10px"><span class="pill good">matches every expected value</span></div>'}
      <div class="label">Signing attempts</div><div class="tablewrap"><table><tr><th>#</th><th>Recipient</th><th>Link</th><th>Expected</th><th>Release did</th><th></th></tr>${att}</table></div>
      <div class="label" style="margin-top:12px">Audit trail (SHA-256 chain, re-hashed here)</div><div class="tablewrap"><table><tr><th>#</th><th>Time (UTC)</th><th>Event</th><th>Detail</th><th>Hash</th><th>Check</th></tr>${rows}</table></div>
      <p class="small note" style="margin-top:8px">Expected events: <span class="mono">${doc.gold.audit.map(esc).join(" → ")}</span></p>
      ${c ? `<p class="small" style="margin:6px 0 0">Seal: ${esc(c.subject)}, valid ${esc(c.notBefore.slice(0, 10))} to ${esc(c.notAfter.slice(0, 10))}, sealed ${esc(String(c.sealedAt).slice(0, 16).replace("T", " "))}. Document hash in certificate <span class="mono">${esc(String(c.documentHash).slice(0, 16))}…</span>, SHA-256 of sealed file <span class="mono">${esc(typeof out.finalDoc === "string" ? sha256(out.finalDoc).slice(0, 16) : "none")}…</span></p>` : `<p class="small note" style="margin:6px 0 0">No seal written (status ${esc(out ? out.status : "none")}).</p>`}</div>`;
  }
  function render() {
    const outs = cur === "Pasted" ? RUNS.Pasted : RUNS[cur], res = score(outs), base = score(RUNS["Release A"]);
    $("dcs-tabs").innerHTML = Object.keys(RUNS).map((k) => `<button class="${k === cur ? "on" : ""}" data-r="${esc(k)}">${esc(k)}</button>`).join("");
    $("dcs-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.r; render(); }));
    const pass = res.filter((x) => !x.probs.length).length, cnt = (k) => res.reduce((s, x) => s + x.probs.filter((p) => p.kind === k).length, 0), docs = (k) => res.filter((x) => x.probs.some((p) => p.kind === k)).length;
    const regress = res.filter((x, i) => x.probs.length && !base[i].probs.length).map((x) => x.d.id);
    $("dcs-stats").innerHTML = `<div class="card"><div class="label">Documents passing</div><div class="stat">${pass}<small> / ${DOCS.length}</small></div></div>` +
      KINDS.map(([k, l]) => `<div class="card"><div class="label">${l}</div><div class="stat">${cnt(k)}<small> in ${docs(k)} doc${docs(k) === 1 ? "" : "s"}</small></div></div>`).join("");
    $("dcs-reg").innerHTML = cur === "Release A" ? "Release A is the baseline for regressions." : regress.length ? `<span class="pill bad">regression</span> passed in Release A, fails here: ${regress.join(", ")}` : '<span class="pill good">no regressions</span> against Release A';
    $("dcs-table").innerHTML = `<table><tr><th>Doc</th><th>Hard case</th><th>Tags</th><th>Result</th></tr>${res.map(({ d, probs }) => `<tr data-id="${d.id}" style="cursor:pointer${d.id === open ? ";background:#f3f5fd" : ""}"><td class="mono">${d.id}</td><td>${esc(d.what)}</td><td class="small">${d.tags.map(esc).join(", ")}</td><td>${probs.length ? [...new Set(probs.map((p) => p.kind))].map((k) => `<span class="pill ${k === "security" ? "bad" : "warn"}">${k}</span>`).join(" ") : '<span class="pill good">pass</span>'}</td></tr>`).join("")}</table>`;
    $("dcs-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { open = tr.dataset.id; render(); }));
    const d = DOCS.find((x) => x.id === open), r = res.find((x) => x.d.id === open);
    $("dcs-detail").innerHTML = detail(d, outs[d.id], r.probs);
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("dcs-tabs")) return;
    $("dcs-paste").value = JSON.stringify(RUNS["Release B"], null, 1);
    $("dcs-score").onclick = () => {
      try { const o = JSON.parse($("dcs-paste").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by document id (C01 to C12)"); RUNS.Pasted = o; cur = "Pasted"; $("dcs-msg").textContent = ""; render(); }
      catch (e) { $("dcs-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    render();
  });
})();
