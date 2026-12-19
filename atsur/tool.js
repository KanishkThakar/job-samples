/* Artwork record matching test set (demo). A small synthetic registry of documented works, and a batch of new
   photos and provenance documents that each have to be tied to an existing record, marked as a new work, or sent
   to a researcher. Traps are planted on purpose: gallery light against phone photos, crops, new frames, a camera
   angle, near-identical works in one series, two works with the same title, spelling variants of artist and owner
   names, mixed date formats and documents that belong to no record. Three matcher versions run for real in the
   browser (image fingerprints and weighted text evidence) and are scored against the hand labels.
   Every artist, owner, title and artwork is invented; the artworks are drawn in code. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Artworks drawn in code ----------
  const PAL = [[178, 64, 38], [214, 160, 72], [38, 58, 92], [232, 220, 196], [96, 120, 70], [140, 40, 60], [30, 28, 34], [200, 108, 60], [70, 110, 150], [240, 200, 120], [120, 80, 50], [70, 48, 110], [24, 92, 96], [226, 140, 150]];
  function makeArt(seed, style) {
    const r = rng(seed), pick = () => PAL[Math.floor(r() * PAL.length)].slice();
    const art = { bg: pick(), shapes: [], tex: seed % 97 };
    if (style === "blocks") for (let i = 0; i < 7; i++) art.shapes.push({ t: "rect", x: r() * 0.72, y: r() * 0.72, w: 0.14 + r() * 0.34, h: 0.12 + r() * 0.34, c: pick() });
    if (style === "bands") {
      let y = 0; while (y < 1) { const h = 0.07 + r() * 0.2; art.shapes.push({ t: "rect", x: 0, y, w: 1, h, c: pick() }); y += h; }
      for (let i = 0; i < 2; i++) art.shapes.push({ t: "circ", x: 0.2 + r() * 0.6, y: 0.2 + r() * 0.6, rad: 0.08 + r() * 0.14, c: pick() });
    }
    if (style === "figures") {
      art.shapes.push({ t: "rect", x: 0, y: 0.7, w: 1, h: 0.3, c: pick() });
      for (let i = 0; i < 5; i++) { const x = 0.11 + i * 0.195 + (r() - 0.5) * 0.06; art.shapes.push({ t: "ell", x, y: 0.52 + (r() - 0.5) * 0.12, rx: 0.055 + r() * 0.03, ry: 0.18 + r() * 0.08, c: pick() }); art.shapes.push({ t: "circ", x, y: 0.27 + (r() - 0.5) * 0.06, rad: 0.05, c: pick() }); }
    }
    if (style === "margin") for (let i = 0; i < 6; i++) art.shapes.push({ t: "rect", x: 0.3 + r() * 0.25, y: 0.3 + r() * 0.25, w: 0.06 + r() * 0.14, h: 0.06 + r() * 0.14, c: pick() });
    return art;
  }
  function variant(art, fn) { const a = JSON.parse(JSON.stringify(art)); fn(a.shapes); return a; }
  function paint(art, u, v) {
    let c = art.bg;
    for (const s of art.shapes) {
      if (s.t === "rect" ? u >= s.x && u < s.x + s.w && v >= s.y && v < s.y + s.h : s.t === "circ" ? (u - s.x) ** 2 + (v - s.y) ** 2 < s.rad * s.rad : ((u - s.x) / s.rx) ** 2 + ((v - s.y) / s.ry) ** 2 < 1) c = s.c;
    }
    const t = 3 * Math.sin(41 * u + 13 * v + art.tex);
    return [c[0] + t, c[1] + t, c[2] + t];
  }

  // ---------- The registry (synthetic) ----------
  const A = { dan: "Ifeyinwa Danjaruwa", eku: "Tóbilọ́bà Ekunsanmi", zur: "Halima Zurumbe", kem: "Kemi Oyelodun", kun: "Kunle Oyelodun", aro: "Chidubem Arolagbe" };
  const LEDGER = makeArt(9101, "blocks");
  const ART = {
    "REC-9001": LEDGER,
    "REC-9002": variant(LEDGER, (s) => { s[3].c = [70, 110, 150]; }),
    "REC-9003": variant(LEDGER, (s) => { s[3].c = [70, 110, 150]; s[5].x += 0.09; s[5].c = [240, 200, 120]; }),
    "REC-9004": makeArt(9204, "bands"), "REC-9005": makeArt(9205, "bands"),
    "REC-9006": makeArt(9306, "figures"), "REC-9007": makeArt(9317, "figures"),
    "REC-9008": makeArt(9408, "blocks"), "REC-9009": makeArt(9409, "blocks"),
    "REC-9010": makeArt(9510, "margin"), "REC-9011": makeArt(9511, "bands"), "REC-9012": makeArt(9612, "figures"),
    "NEW-LEDGER-IV": variant(LEDGER, (s) => { s[3].c = [70, 110, 150]; s[1].c = [24, 92, 96]; s[6].y -= 0.07; }),
    "NEW-UNKNOWN": makeArt(9777, "blocks"),
  };
  const RECORDS = [
    { id: "REC-9001", artist: A.dan, title: "Dry Season Ledger I", done: "2016-02", medium: "Oil on canvas", size: [90, 120], prov: [["Ngozi Abaraeke-Fowler", "2017-05"]] },
    { id: "REC-9002", artist: A.dan, title: "Dry Season Ledger II", done: "2016-05", medium: "Oil on canvas", size: [90, 120], prov: [["Ifeyinwa Danjaruwa (studio)", "2016-05"]] },
    { id: "REC-9003", artist: A.dan, title: "Dry Season Ledger III", done: "2016-09", medium: "Oil on canvas", size: [90, 120], prov: [["Tamunoibi Okorite-Dare", "2018-01"]] },
    { id: "REC-9004", artist: A.eku, title: "Lagoon Stairs", done: "2012-07", medium: "Acrylic on canvas", size: [60, 60], prov: [["Yusuf Bandele-Ikra", "2012-08"]] },
    { id: "REC-9005", artist: A.eku, title: "Lagoon at Noon", done: "2013-01", medium: "Acrylic on canvas", size: [60, 80], prov: [["Kaltume Ewuroji", "2014-02"]] },
    { id: "REC-9006", artist: A.zur, title: "Market Women", done: "2011-02", medium: "Oil on board", size: [100, 75], prov: [["Ngozi Abaraeke-Fowler", "2011-06"]] },
    { id: "REC-9007", artist: A.zur, title: "Market Women", done: "2011-10", medium: "Oil on board", size: [100, 75], prov: [["Oruvane Trust Collection", "2013-03"]] },
    { id: "REC-9008", artist: A.kem, title: "Indigo Courtyard", done: "2018-04", medium: "Mixed media", size: [80, 80], prov: [["Tamunoibi Okorite-Dare", "2018-08"]] },
    { id: "REC-9009", artist: A.kun, title: "Indigo Gate", done: "2019-06", medium: "Mixed media", size: [80, 80], prov: [["Kunle Oyelodun (studio)", "2019-06"]] },
    { id: "REC-9010", artist: A.aro, title: "Red Earth Study", done: "2015-03", medium: "Oil on canvas", size: [50, 50], prov: [["Yusuf Bandele-Ikra", "2015-09"]] },
    { id: "REC-9011", artist: A.aro, title: "Night Bus", done: "2020-08", medium: "Oil on canvas", size: [120, 90], prov: [["Kaltume Ewuroji", "2021-12"]] },
    { id: "REC-9012", artist: A.zur, title: "Weaver's Hands", done: "2014-05", medium: "Oil on board", size: [70, 70], prov: [["Oruvane Trust Collection", "2014-09"]] },
  ];
  const REC = Object.fromEntries(RECORDS.map((r) => [r.id, r]));

  // ---------- The incoming batch, with hand labels ----------
  const WOOD = { w: 0.09, c: [92, 60, 34], m: 0.05, mc: [236, 232, 222] }, GILT = { w: 0.07, c: [176, 140, 64], m: 0.03, mc: [30, 28, 30] };
  const ITEMS = [
    { id: "P01", kind: "photo", src: "REC-9004", what: "Gallery photo for a new catalogue", x: { light: "gallery" }, gold: "REC-9004", traps: ["clean"] },
    { id: "P02", kind: "photo", src: "REC-9008", what: "Phone photo from a collector's living room", x: { light: "phone", seed: 2 }, gold: "REC-9008", traps: ["lighting"] },
    { id: "P03", kind: "photo", src: "REC-9010", what: "Photo after reframing in a wide wooden frame", x: { light: "gallery", frame: WOOD }, gold: "REC-9010", traps: ["new frame"] },
    { id: "P04", kind: "photo", src: "REC-9006", what: "Detail shot sent for a condition report", x: { light: "gallery", crop: [0.25, 0.3, 0.6] }, gold: "REC-9006", traps: ["crop"] },
    { id: "P05", kind: "photo", src: "REC-9011", what: "Photo taken at an angle at an art fair", x: { light: "gallery", rot: 9, key: 0.12 }, gold: "REC-9011", traps: ["angle"] },
    { id: "P06", kind: "photo", src: "REC-9002", what: "Phone photo of a series work offered for sale", x: { light: "phone", seed: 6 }, gold: "REC-9002", risk: true, traps: ["series", "lighting"], why: "Three works in the series differ in one or two blocks; a researcher should confirm which one before any history is attached." },
    { id: "P07", kind: "photo", src: "NEW-LEDGER-IV", what: "Gallery photo of a fourth work in the same series", x: { light: "gallery" }, gold: "NEW", risk: true, traps: ["series", "not in registry"], why: "A fourth work in the series is not on record yet; it looks like the other three." },
    { id: "P08", kind: "photo", src: "REC-9007", what: "Phone photo of a work titled Market Women", x: { light: "phone", seed: 8 }, gold: "REC-9007", traps: ["same title", "lighting"] },
    { id: "P09", kind: "photo", src: "NEW-UNKNOWN", what: "Gallery photo of a work brought in for documenting", x: { light: "gallery" }, gold: "NEW", traps: ["not in registry"] },
    { id: "P10", kind: "photo", src: "REC-9012", what: "Phone photo of a reframed work, edges hidden by the frame", x: { light: "phone", seed: 10, frame: GILT, crop: [0.08, 0.06, 0.84] }, gold: "REC-9012", traps: ["new frame", "crop", "lighting"] },
    { id: "P11", kind: "photo", src: "REC-9001", what: "Gallery photo of a series work for an insurer", x: { light: "gallery" }, gold: "REC-9001", traps: ["series"] },
    { id: "D01", kind: "doc", type: "Sale receipt", lines: ["Receipt no. 9-0412", "Artist: Tobiloba Ekunsanmi", "Title: Lagoon Stairs", "Medium: acrylic on canvas, 60 x 60 cm", "Seller: Mr Y. Bandele Ikra", "Date: 14/09/2019"], gold: "REC-9004", traps: ["name spelling", "owner spelling"] },
    { id: "D02", kind: "doc", type: "Certificate of authenticity", lines: ["Studio certificate", "Artist: IFEYINWA DANJARUWAH", "Title: Dry Season Ledger II", "Size: 90 x 120 cm", "Issued: 03/06/2016"], gold: "REC-9002", traps: ["name spelling", "date format", "series"], why: "The studio writes day first: 03/06/2016 is 3 June, after Ledger II was finished in May." },
    { id: "D03", kind: "doc", type: "Certificate of authenticity", lines: ["Artist: Halima Zurumbe", "Title: Market Women", "Size: 100 x 75 cm", "Inspected: 28/10/2011", "Issued: 03/11/2011"], gold: "REC-9007", traps: ["same title", "date format"], why: "Two works share the title. 28/10/2011 shows the certificate writes day first, so it dates from late October 2011, just after the second Market Women was finished." },
    { id: "D04", kind: "doc", type: "Gallery invoice", lines: ["Invoice 9-2231", "Artist: K. Oyelodun", "Title: Indigo Courtyard", "Size: 80 x 80 cm", "Date: 2 August 2018", "Buyer: T. Okorite-Dare"], gold: "REC-9008", traps: ["name spelling", "owner spelling"] },
    { id: "D05", kind: "doc", type: "Provenance letter", lines: ["To whom it may concern", "Artist: Tobi Ekunsanmi", "Size: 60 x 80 cm", "Owner: Mrs K. Ewuroji", "Acquired: Feb 2014"], gold: "REC-9005", traps: ["no title", "name spelling", "owner spelling"], why: "No title; the size and the owner's name are what tie it to one of the two Ekunsanmi works." },
    { id: "D06", kind: "doc", type: "Letter from a family", lines: ["Artist: K. Oyelodun", "Title: Indigo Courtyard (study)", "Date: 11/03/2019", "Note: small study kept by the family"], gold: "NEW", risk: true, traps: ["name spelling", "not in registry"], why: "A study is a separate work. Two artists in the registry are K. Oyelodun, so a researcher should look before anything is attached." },
    { id: "D07", kind: "doc", type: "Sale receipt", lines: ["Artist: Chidubem Arolagbe", "Title: Red Earth Study No. 2", "Date: 2016-07-19", "Seller: the artist"], gold: "NEW", risk: true, traps: ["series", "not in registry"], why: "Only Red Earth Study (no number) is on record. No. 2 may be a second work or a mislabel; a researcher decides." },
    { id: "D08", kind: "doc", type: "Sale receipt", lines: ["Artist: Chidubem Arolagbe", "Title: Night Bus", "Size: 120 x 90 cm", "Date: 5 Dec 2021", "Buyer: Kaltume Ewuroji"], gold: "REC-9011", traps: ["clean"] },
    { id: "D09", kind: "doc", type: "Certificate of authenticity", lines: ["Artist: Halima Zurumbeh", "Title: Weavers Hands", "Date: May 2014"], gold: "REC-9012", traps: ["name spelling"] },
  ];

  // ---------- Pixels: archive images and simulated photos ----------
  const noise = (u, v, s) => { const x = Math.sin(u * 127.1 + v * 311.7 + s * 74.7) * 43758.5453; return x - Math.floor(x) - 0.5; };
  function photoFn(it) {
    const art = ART[it.src], x = it.x;
    return (u, v) => {
      let a = u - 0.5, b = v - 0.5, c = null;
      if (x.rot || x.key) { a *= 1.1; b *= 1.1; const th = (x.rot || 0) * Math.PI / 180, ca = Math.cos(th), sa = Math.sin(th); const a2 = ca * a - sa * b, b2 = sa * a + ca * b; a = a2 * (1 + (x.key || 0) * b2 * 2); b = b2; }
      let U = a + 0.5, V = b + 0.5;
      if (U < 0 || U > 1 || V < 0 || V > 1) c = [226, 222, 214];
      else if (x.frame) {
        const f = x.frame, e = Math.min(U, V, 1 - U, 1 - V);
        if (e < f.w) c = f.c; else if (e < f.w + f.m) c = f.mc; else { const k = 1 - 2 * (f.w + f.m); U = (U - f.w - f.m) / k; V = (V - f.w - f.m) / k; }
      }
      if (!c) { if (x.crop) { U = x.crop[0] + U * x.crop[2]; V = x.crop[1] + V * x.crop[2]; } c = paint(art, U, V); }
      if (x.light === "phone") {
        const vig = 1 - 0.6 * ((u - 0.5) ** 2 + (v - 0.5) ** 2), tint = [1.1, 1.0, 0.8], n = 12 * noise(u, v, x.seed || 1);
        return c.map((ch, k) => clamp(255 * Math.pow(clamp(ch, 0, 255) / 255, 1.25) * tint[k] * 0.88 * vig + n, 0, 255));
      }
      return c.map((ch) => clamp(ch * 1.03 + 2, 0, 255));
    };
  }
  const recordFn = (id) => (u, v) => paint(ART[id], u, v).map((ch) => clamp(ch, 0, 255));
  const N = 64;
  function sample(fn) { const g = new Float64Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = fn((i + 0.5) / N, (j + 0.5) / N); g[j * N + i] = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; } return g; }
  const sd = (xs) => { const m = xs.reduce((s, x) => s + x, 0) / xs.length; return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length); };
  // Trim a frame, mat or wall: uniform strips on all four sides at once (at most 30% per side), two passes.
  function trim(g) {
    const row = (j, a, b) => { const xs = []; for (let i = a; i < b; i++) xs.push(g[j * N + i]); return xs; }, col = (i, a, b) => { const xs = []; for (let j = a; j < b; j++) xs.push(g[j * N + i]); return xs; };
    let x0 = 0, x1 = N, y0 = 0, y1 = N; const lim = Math.floor(N * 0.3), T = 9;
    for (let pass = 0; pass < 2; pass++) {
      let t = 0, b = 0, l = 0, r = 0;
      while (t < lim && sd(row(y0 + t, x0, x1)) < T) t++;
      while (b < lim && sd(row(y1 - 1 - b, x0, x1)) < T) b++;
      while (l < lim && sd(col(x0 + l, y0 + t, y1 - b)) < T) l++;
      while (r < lim && sd(col(x1 - 1 - r, y0 + t, y1 - b)) < T) r++;
      if (Math.min(t, b, l, r) < 2) break;
      y0 += t; y1 -= b; x0 += l; x1 -= r;
    }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  const H = 10; // 10 x 10 = 100-bit fingerprint, so a distance reads as a percentage of bits
  function blocks(g, box) {
    const [bx, by, bw, bh] = box, out = new Float64Array(H * H), cnt = new Float64Array(H * H);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const cx = Math.floor(((i + 0.5) - bx) / bw * H), cy = Math.floor(((j + 0.5) - by) / bh * H);
      if (cx < 0 || cy < 0 || cx >= H || cy >= H) continue; out[cy * H + cx] += g[j * N + i]; cnt[cy * H + cx]++;
    }
    return out.map((s, k) => s / Math.max(1, cnt[k]));
  }
  function bits(vals, how) { const s = Array.from(vals).sort((a, b) => a - b); const t = how === "mean" ? vals.reduce((a, b) => a + b, 0) / vals.length : (s[49] + s[50]) / 2; return Array.from(vals, (v) => (v > t ? 1 : 0)); }
  const ham = (a, b) => a.reduce((s, x, k) => s + (x !== b[k] ? 1 : 0), 0);

  // ---------- Text evidence ----------
  const HON = /^(mr|mrs|ms|miss|dr|chief|prof)$/;
  const norm = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\(.*?\)/g, (m) => m).replace(/[^a-z0-9()]+/g, " ").trim();
  const toks = (s) => norm(s).replace(/[()]/g, " ").split(/\s+/).filter((t) => t && !HON.test(t));
  function lev(a, b) { const d = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const q = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } } return d[b.length]; }
  const strSim = (a, b) => (!a.length && !b.length ? 1 : 1 - lev(a, b) / Math.max(a.length, b.length));
  const nameSim = (a, b) => strSim(toks(a).sort().join(" "), toks(b).sort().join(" "));
  function nameSimInitials(a, b) { // v3: "K. Oyelodun" counts as the same name as "Kemi Oyelodun"
    const x = toks(a), y = toks(b);
    const tryOne = (p, q) => p.length >= 2 && p[0].length === 1 && q.length >= 2 && q[0][0] === p[0] && strSim(p.slice(1).join(" "), q.slice(1).join(" ")) >= 0.85;
    return tryOne(x, y) || tryOne(y, x) ? 1 : nameSim(a, b);
  }
  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
  const seriesNo = (t) => { const w = toks(t); const last = w[w.length - 1]; if (ROMAN[last]) return ROMAN[last]; if (/^\d+$/.test(last || "")) return +last; return 0; };
  const stripParen = (t) => String(t).replace(/\(.*?\)/g, " ");
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  // Parses one date. order is "MDY" or "DMY" for slash dates. Returns months as a decimal (year*12 + month - 1 + day/31) or null.
  function parseDate(s, order) {
    s = String(s).trim().toLowerCase(); let m;
    const mk = (y, mo, d) => (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? y * 12 + mo - 1 + (d - 1) / 31 : null);
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return mk(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return order === "DMY" ? mk(+m[3], +m[2], +m[1]) : mk(+m[3], +m[1], +m[2]);
    if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?\s+(\d{4})$/)) && MON[m[2].slice(0, 3)]) return mk(+m[3], MON[m[2].slice(0, 3)], +m[1]);
    if ((m = s.match(/^([a-z]+)\.?\s+(\d{4})$/)) && MON[m[1].slice(0, 3)]) return mk(+m[2], MON[m[1].slice(0, 3)], 15);
    if ((m = s.match(/^(\d{4})$/))) return mk(+m[1], 7, 1);
    return null;
  }
  const monthsOf = (ym) => { const [y, mo] = ym.split("-").map(Number); return y * 12 + mo - 1 + 0.5; };
  const fmtMonths = (x) => { const y = Math.floor(x / 12), mo = Math.floor(x - y * 12), d = Math.round((x - y * 12 - mo) * 31) + 1; return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mo]} ${y}`; };
  function readDoc(it) {
    const f = { dates: [], owners: [] };
    for (const ln of it.lines) {
      const m = ln.match(/^([A-Za-z ]+):\s*(.+)$/); if (!m) continue; const k = m[1].toLowerCase().trim(), v = m[2].trim();
      if (k === "artist") f.artist = v; else if (k === "title") f.title = v;
      else if (k === "size" || k === "medium") { const s = v.match(/(\d+)\s*x\s*(\d+)\s*cm/); if (s) f.size = [+s[1], +s[2]]; }
      else if (/^(date|issued|inspected|acquired|signed)$/.test(k)) f.dates.push(v);
      else if (/^(seller|buyer|owner)$/.test(k) && !/artist/.test(v)) f.owners.push(v);
    }
    return f;
  }
  // v3 reads slash dates day first unless another date in the same document proves month first.
  function inferOrder(dates) { for (const d of dates) { const m = String(d).match(/^(\d{1,2})\/(\d{1,2})\/\d{4}$/); if (m && +m[2] > 12) return "MDY"; } return "DMY"; }
  const dateFit = (docM, rec) => { if (docM == null) return null; const gap = docM - monthsOf(rec.done); return gap < -0.5 ? 0 : Math.exp(-Math.max(0, gap) / 12); };

  // ---------- Three matcher versions (synthetic stand-ins) ----------
  const PHOTO_CACHE = {};
  function fingerprints() {
    if (PHOTO_CACHE.done) return PHOTO_CACHE;
    PHOTO_CACHE.rec = {}; PHOTO_CACHE.item = {};
    for (const r of RECORDS) {
      const g = sample(recordFn(r.id)), box = trim(g), win = [];
      for (const s of [1, 0.85, 0.7]) for (const ox of s === 1 ? [0] : [0, 0.5, 1]) for (const oy of s === 1 ? [0] : [0, 0.5, 1]) win.push(bits(blocks(g, [box[0] + ox * (1 - s) * box[2], box[1] + oy * (1 - s) * box[3], s * box[2], s * box[3]]), "median"));
      PHOTO_CACHE.rec[r.id] = { mean: bits(blocks(g, [0, 0, N, N]), "mean"), med: win[0], win, box };
    }
    for (const it of ITEMS) if (it.kind === "photo") { const g = sample(photoFn(it)), box = trim(g); PHOTO_CACHE.item[it.id] = { mean: bits(blocks(g, [0, 0, N, N]), "mean"), med: bits(blocks(g, box), "median"), box }; }
    PHOTO_CACHE.done = true; return PHOTO_CACHE;
  }
  function rankPhoto(it, ver) {
    const F = fingerprints(), p = F.item[it.id];
    return RECORDS.map((r) => { const q = F.rec[r.id]; const d = ver === 1 ? ham(p.mean, q.mean) : ver === 2 ? ham(p.med, q.med) : Math.min(...q.win.map((w) => ham(p.med, w))); return { id: r.id, score: 1 - d / 100, d }; }).sort((a, b) => b.score - a.score);
  }
  function rankDoc(it, ver) {
    const f = readDoc(it);
    if (ver === 1) return RECORDS.map((r) => ({ id: r.id, score: f.artist && f.title && f.artist.toLowerCase().trim() === r.artist.toLowerCase() && f.title.toLowerCase().trim() === r.title.toLowerCase() ? 1 : 0 }));
    const order = ver === 2 ? "MDY" : inferOrder(f.dates);
    const ds = f.dates.map((d) => parseDate(d, order)).filter((x) => x != null), docM = ds.length ? Math.min(...ds) : null;
    return RECORDS.map((r) => {
      const ev = {};
      if (ver === 2) {
        ev.artist = f.artist ? nameSim(f.artist, r.artist) : 0; ev.title = f.title ? strSim(norm(f.title).replace(/[()]/g, ""), norm(r.title)) : 0; ev.date = dateFit(docM, r) || 0;
        const score = 0.45 * ev.artist + 0.45 * ev.title + 0.1 * ev.date; return { id: r.id, score, ev, docM };
      }
      const W = { artist: 0.4, title: 0.4, size: 0.15, owner: 0.15, date: 0.1 };
      if (f.artist) ev.artist = nameSimInitials(f.artist, r.artist);
      if (f.title) { let t = strSim(norm(stripParen(f.title)).trim(), norm(r.title)); if (seriesNo(stripParen(f.title)) !== seriesNo(r.title)) t = Math.min(t, 0.5); ev.title = t; }
      if (f.size) ev.size = (f.size[0] === r.size[0] && f.size[1] === r.size[1]) || (f.size[0] === r.size[1] && f.size[1] === r.size[0]) ? 1 : 0;
      if (f.owners.length) ev.owner = Math.max(...f.owners.map((o) => Math.max(...r.prov.map((p) => nameSimInitials(o, p[0].replace(/\(.*?\)/, ""))))));
      const dfit = dateFit(docM, r); if (dfit != null) ev.date = dfit;
      let s = 0, w = 0; for (const k in ev) { s += W[k] * ev[k]; w += W[k]; }
      return { id: r.id, score: w ? s / w : 0, ev, docM };
    });
  }
  const DEFAULT = { attach: 0.8, margin: 0.03, review: 0.6 };
  function decide(it, ver, knobs) {
    const ranked = (it.kind === "photo" ? rankPhoto(it, ver) : rankDoc(it, ver)).slice().sort((a, b) => b.score - a.score);
    const best = ranked[0], second = ranked[1];
    let dec;
    if (ver === 1) dec = it.kind === "photo" ? (best.d <= 14 ? best.id : "NEW") : (best.score === 1 ? best.id : "NEW");
    else if (ver === 2) dec = best.score >= (it.kind === "photo" ? 0.82 : 0.75) ? best.id : "NEW";
    else { const k = knobs || DEFAULT; dec = best.score >= k.attach && best.score - second.score >= k.margin ? best.id : best.score >= k.review ? "REVIEW" : "NEW"; }
    return { dec, best, second, ranked };
  }
  const VERSIONS = [
    { v: 1, name: "Matcher v1", note: "Photos: 100-bit average hash of the whole image, attach if at most 14 bits differ. Documents: attach only on an exact artist and title match; otherwise a new record." },
    { v: 2, name: "Matcher v2", note: "Photos: trims frames and wall, hashes against the median so lighting matters less, attach at 0.82 or above. Documents: fuzzy artist and title (accents removed), dates read month first, attach at 0.75 or above. Never asks a researcher." },
    { v: 3, name: "Matcher v3", note: "Adds crop search over 19 windows per record, day-first dates unless a date in the same document proves otherwise, size and owner evidence, a series-number guard, and an initial-plus-surname rule. Attaches only above the threshold and with a clear margin over the runner-up; the grey zone goes to a researcher." },
  ];

  // ---------- Scoring against the hand labels ----------
  function outcome(it, dec) {
    if (dec === "REVIEW") return it.risk ? "review-needed" : "review-extra";
    if (dec === it.gold) return "correct";
    return dec === "NEW" ? "duplicate" : "wrong";
  }
  function scoreRun(decs) {
    const S = { correct: 0, wrong: 0, duplicate: 0, reviewNeeded: 0, reviewExtra: 0, missed: 0, right: 0, byTrap: {}, n: ITEMS.length, risk: 0 };
    for (const it of ITEMS) {
      const dec = decs[it.id] || "NEW", o = outcome(it, dec);
      if (o === "correct") S.correct++; else if (o === "wrong") S.wrong++; else if (o === "duplicate") S.duplicate++; else if (o === "review-needed") S.reviewNeeded++; else S.reviewExtra++;
      if (it.risk) { S.risk++; if (dec !== "REVIEW") S.missed++; }
      const right = it.risk ? dec === "REVIEW" : dec === it.gold; if (right) S.right++;
      for (const t of it.traps) { S.byTrap[t] = S.byTrap[t] || { n: 0, ok: 0 }; S.byTrap[t].n++; if (right) S.byTrap[t].ok++; }
    }
    return S;
  }
  // 2 = handled right, 1 = no damage but not right (extra review, or a risky item decided without a researcher), 0 = wrong match or duplicate
  const level = (it, dec) => { const o = outcome(it, dec || "NEW"); if (o === "wrong" || o === "duplicate") return 0; return (it.risk ? dec === "REVIEW" : dec === it.gold) ? 2 : 1; };
  function compareRuns(a, b) { let better = 0, worse = 0; for (const it of ITEMS) { const x = level(it, a[it.id]), y = level(it, b[it.id]); if (y > x) better++; if (y < x) worse++; } return { better, worse }; }
  const runVersion = (v, knobs) => Object.fromEntries(ITEMS.map((it) => [it.id, decide(it, v, knobs).dec]));
  const API = { ITEMS, RECORDS, VERSIONS, decide, scoreRun, runVersion, rankPhoto, rankDoc, readDoc, fingerprints, DEFAULT, outcome, fmtMonths, level, compareRuns };

  // ---------- Page ----------
  function drawCanvas(cv, fn) {
    const S = cv.width, ctx = cv.getContext && cv.getContext("2d"); if (!ctx) return; const img = ctx.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const c = fn((i + 0.5) / S, (j + 0.5) / S), k = 4 * (j * S + i); img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  const OUT = { correct: ["good", "Correct"], wrong: ["bad", "Wrong match"], duplicate: ["bad", "Duplicate record"], "review-needed": ["info", "Sent to researcher"], "review-extra": ["warn", "Researcher, not needed"] };
  const recLabel = (id) => (id === "NEW" ? "New record" : id === "REVIEW" ? "Researcher" : `${id} · ${esc(REC[id].title)}`);
  function mount() {
    const $ = (id) => document.getElementById(id);
    if (!$("ats-tabs")) return;
    let cur = 3, filter = "all", own = null; const knobs = { ...DEFAULT };
    const runs = () => ({ 1: runVersion(1), 2: runVersion(2), 3: runVersion(3, knobs) });
    function decsFor(v) { return v === "own" ? own || {} : runs()[v]; }
    function drawTabs() {
      $("ats-tabs").innerHTML = VERSIONS.map((V) => `<button class="${cur === V.v ? "on" : ""}" data-v="${V.v}">${V.name}</button>`).join("") + `<button class="${cur === "own" ? "on" : ""}" data-v="own">Paste my own</button>`;
      $("ats-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v === "own" ? "own" : +b.dataset.v; if (cur === "own" && !own) { own = runVersion(3, knobs); $("ats-own-ta").value = JSON.stringify(own, null, 1); } render(); }));
    }
    function render() {
      drawTabs();
      $("ats-knobs").style.display = cur === 3 ? "" : "none";
      $("ats-own").style.display = cur === "own" ? "" : "none";
      $("ats-th-v").textContent = knobs.attach.toFixed(2); $("ats-mg-v").textContent = knobs.margin.toFixed(2); $("ats-rv-v").textContent = knobs.review.toFixed(2);
      const V = VERSIONS.find((x) => x.v === cur);
      $("ats-note").textContent = V ? V.note : "Paste a JSON object keyed by item id, with a record id, \"NEW\" or \"REVIEW\" for each item, then press Score.";
      const R = runs(), decs = decsFor(cur), S = scoreRun(decs);
      const card = (lab, val, sub, col) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:${col || "inherit"}">${val}</div><div class="note">${sub}</div></div>`;
      $("ats-sum").innerHTML = `<div class="grid3">${card("Handled right", `${S.right}/${S.n}`, `${S.correct} correct automatic decisions`)}${card("History put at risk", `${S.wrong} <small>wrong</small> · ${S.duplicate} <small>dup</small>`, "Wrong match: an item attached to another work's record. Duplicate: a second record started for a work already on file.", S.wrong + S.duplicate ? "var(--bad)" : "var(--good)")}${card("Researcher queue", `${S.reviewNeeded}/${S.risk} <small>needed</small>`, `${S.missed} risky item${S.missed === 1 ? "" : "s"} decided without a researcher · ${S.reviewExtra} sent that did not need one`, S.missed ? "var(--warn)" : "var(--good)")}</div>`;
      const all = [1, 2, 3].map((v) => ({ name: VERSIONS[v - 1].name, S: scoreRun(R[v]) })); if (own) all.push({ name: "My own", S: scoreRun(own) });
      $("ats-cmp").innerHTML = `<table><tr><th>Version</th><th>Handled right</th><th>Correct</th><th>Wrong matches</th><th>Duplicates</th><th>Researcher (needed)</th><th>Researcher (not needed)</th><th>Risky items not referred</th></tr>${all.map((a) => `<tr><td><b>${a.name}</b></td><td class="mono">${a.S.right}/${a.S.n}</td><td class="mono">${a.S.correct}</td><td class="mono" style="${a.S.wrong ? "color:var(--bad)" : ""}">${a.S.wrong}</td><td class="mono" style="${a.S.duplicate ? "color:var(--bad)" : ""}">${a.S.duplicate}</td><td class="mono">${a.S.reviewNeeded}/${a.S.risk}</td><td class="mono">${a.S.reviewExtra}</td><td class="mono">${a.S.missed}</td></tr>`).join("")}</table>`;
      const base0 = cur === 1 || cur === "own" ? null : R[cur - 1];
      if (base0) { const c = compareRuns(base0, decs); $("ats-sum").innerHTML += `<div class="note" style="margin-top:8px">Against ${VERSIONS[cur - 2].name}: <b>${c.better}</b> item${c.better === 1 ? "" : "s"} better, <b style="color:${c.worse ? "var(--bad)" : "inherit"}">${c.worse}</b> worse. Better or worse means moving between three levels: handled right; no damage but not right; wrong match or duplicate.</div>`; }
      const traps = Object.keys(all[0].S.byTrap);
      $("ats-traps").innerHTML = `<table><tr><th>Trap</th>${all.map((a) => `<th>${a.name}</th>`).join("")}</tr>${traps.map((t) => `<tr><td>${esc(t)}</td>${all.map((a) => { const b = a.S.byTrap[t]; return `<td class="mono" style="${b.ok < b.n ? "background:var(--bad-soft)" : "background:var(--good-soft)"}">${b.ok}/${b.n}</td>`; }).join("")}</tr>`).join("")}</table>`;
      const base = cur === 1 || cur === "own" ? null : R[cur - 1];
      const list = ITEMS.filter((it) => filter === "all" || (filter === "photo" && it.kind === "photo") || (filter === "doc" && it.kind === "doc") || (filter === "bad" && !(it.risk ? decs[it.id] === "REVIEW" : decs[it.id] === it.gold)));
      $("ats-filter").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.f === filter));
      $("ats-items").innerHTML = list.length ? list.map((it) => {
        const dec = decs[it.id] || "NEW", o = outcome(it, dec), D = typeof cur === "number" ? decide(it, cur, knobs) : null;
        const lv = level(it, dec), lb = base ? level(it, base[it.id]) : lv;
        const delta = lv > lb ? `<span class="pill good">better than ${VERSIONS[cur - 2].name}</span>` : lv < lb ? `<span class="pill bad">worse than ${VERSIONS[cur - 2].name}</span>` : "";
        const left = it.kind === "photo" ? `<canvas width="112" height="112" data-photo="${it.id}" style="width:112px;height:112px;border-radius:6px;display:block"></canvas>` : `<div class="ats-doc"><div class="ats-doc-h">${esc(it.type)}</div>${it.lines.map((l) => `<div>${esc(l)}</div>`).join("")}</div>`;
        let ev = "";
        if (D) {
          const f = (x) => (it.kind === "photo" ? `${x.id} (${x.d} of 100 bits differ)` : `${x.id} (${x.score.toFixed(2)})`);
          ev = `<div class="small" style="margin-top:6px">Closest: ${f(D.best)} <canvas width="40" height="40" data-rec="${D.best.id}" class="ats-mini"></canvas> · runner-up: ${f(D.second)} <canvas width="40" height="40" data-rec="${D.second.id}" class="ats-mini"></canvas></div>`;
          if (it.kind === "doc" && D.best.docM != null) ev += `<div class="note small">Earliest date read as ${fmtMonths(D.best.docM)}.</div>`;
          if (it.kind === "doc" && cur === 3 && D.best.ev) ev += `<div class="note small">Evidence for ${D.best.id}: ${Object.entries(D.best.ev).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(" · ")}</div>`;
        }
        return `<div class="case ${o === "wrong" || o === "duplicate" ? "fail" : o === "correct" || o === "review-needed" ? "pass" : ""}"><div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap"><div>${left}</div><div style="flex:1;min-width:240px"><div class="meta">${it.id} · ${it.kind === "photo" ? esc(it.what) : "document"} · ${it.traps.map(esc).join(" · ")}</div>
          <div style="margin-top:4px">Hand label: <b>${recLabel(it.gold)}</b>${it.risk ? ' <span class="pill warn">a researcher should confirm</span>' : ""}</div>
          <div>This version: <b>${recLabel(dec)}</b> <span class="pill ${OUT[o][0]}">${OUT[o][1]}</span>${it.risk && dec !== "REVIEW" ? ' <span class="pill warn">not referred</span>' : ""} ${delta}</div>${ev}
          ${it.why ? `<div class="note small" style="margin-top:4px">Why this item is here: ${esc(it.why)}</div>` : ""}</div></div></div>`;
      }).join("") : `<div class="note">Nothing in this view.</div>`;
      document.querySelectorAll("#ats-items canvas[data-photo]").forEach((cv) => drawCanvas(cv, photoFn(ITEMS.find((x) => x.id === cv.dataset.photo))));
      document.querySelectorAll("#ats-items canvas[data-rec]").forEach((cv) => drawCanvas(cv, recordFn(cv.dataset.rec)));
    }
    $("ats-reg").innerHTML = RECORDS.map((r) => `<div class="ats-rec"><canvas width="84" height="84" data-rec="${r.id}" style="width:84px;height:84px;border-radius:6px"></canvas><div class="small"><b>${r.id}</b><br>${esc(r.title)}<br><span class="note">${esc(r.artist)} · ${r.done} · ${r.size[0]} x ${r.size[1]} cm<br>Owner: ${esc(r.prov[r.prov.length - 1][0])}</span></div></div>`).join("");
    document.querySelectorAll("#ats-reg canvas[data-rec]").forEach((cv) => drawCanvas(cv, recordFn(cv.dataset.rec)));
    $("ats-filter").innerHTML = [["all", "All 20"], ["photo", "Photos"], ["doc", "Documents"], ["bad", "Not handled right"]].map(([f, l]) => `<button data-f="${f}">${l}</button>`).join("");
    $("ats-filter").querySelectorAll("button").forEach((b) => (b.onclick = () => { filter = b.dataset.f; render(); }));
    const bind = (id, key) => ($(id).oninput = () => { knobs[key] = +$(id).value; render(); });
    bind("ats-th", "attach"); bind("ats-mg", "margin"); bind("ats-rv", "review");
    $("ats-own-go").onclick = () => { try { const o = JSON.parse($("ats-own-ta").value); own = Object.fromEntries(ITEMS.map((it) => [it.id, String(o[it.id] || "NEW")])); $("ats-own-msg").textContent = ""; render(); } catch (e) { $("ats-own-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; } };
    render();
  }
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("DOMContentLoaded", mount);
  void API;
})();
