/* Bar surface fingerprint matching test set (demo). Nine invented bars and coins from two invented refiners, plus two
   substitutes. Each face
   is modelled as surface keypoints with descriptors: a natural texture unique to the item, plus stamping keypoints that
   every item from the same mould or die shares. Twenty-four capture pairs (enrolment versus a later capture) have
   variation planted on purpose: vault and phone cameras, low light, glare, new scratches, fingerprint smudges, rotation
   and crop, consecutive bars from one mould, and deliberate substitutes stamped to copy a real serial. Each pair is
   labelled by hand as same item, different item or retake; a check re-derives every label from the ground truth.
   Two synthetic matcher versions (descriptor matching plus geometric verification) run as code and are scored on false
   matches, false rejections and retakes. Refiners, serials and images are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const D = 8;                                                     // descriptor length
  const desc = (r) => Array.from({ length: D }, () => r());
  const dist = (a, b) => { let s = 0; for (let i = 0; i < D; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };

  // ---------- items: faces in item coordinates (bar 100 x 160, coin 100 x 100) ----------
  const SHAPE = { bar: { w: 100, h: 160, stamp: (x, y) => x > 15 && x < 85 && y > 12 && y < 72 }, coin: { w: 100, h: 100, stamp: (x, y) => Math.hypot(x - 50, y - 50) < 26 } };
  const onFace = (kind, x, y) => (kind === "bar" ? x >= 0 && x <= 100 && y >= 0 && y <= 160 : Math.hypot(x - 50, y - 50) <= 48);
  const MOULDS = {};
  function mould(id, kind, seed) {
    const r = rng(seed), S = SHAPE[kind], pts = [];
    while (pts.length < 25) { const x = r() * S.w, y = r() * S.h; if (S.stamp(x, y)) pts.push({ x, y, d: desc(r) }); }
    return (MOULDS[id] = { id, kind, pts });
  }
  mould("QM-K1", "bar", 501); mould("AR-G1", "bar", 502); mould("QM-C1", "coin", 503); mould("AR-K2", "bar", 504);
  const ITEMS = {};
  function item(serial, refiner, label, mid, seed) {
    const M = MOULDS[mid], r = rng(seed), S = SHAPE[M.kind], tex = [];
    while (tex.length < 60) { const x = r() * S.w, y = r() * S.h; if (onFace(M.kind, x, y)) tex.push({ x, y, d: desc(r), t: 1 }); }
    const stamp = M.pts.map((p) => ({ x: p.x + gauss(r) * 0.2, y: p.y + gauss(r) * 0.2, d: p.d.map((v) => v + gauss(r) * 0.015), t: 0 }));
    return (ITEMS[serial] = { serial, refiner, label, mould: mid, kind: M.kind, pts: tex.concat(stamp) });
  }
  item("9100231", "Quellmark Refinery", "1 kg bar", "QM-K1", 11); item("9100232", "Quellmark Refinery", "1 kg bar", "QM-K1", 12); item("9100233", "Quellmark Refinery", "1 kg bar", "QM-K1", 13);
  item("9200417", "Arvinor Assay Works", "100 g bar", "AR-G1", 21); item("9200418", "Arvinor Assay Works", "100 g bar", "AR-G1", 22);
  item("9300051", "Quellmark Refinery", "1 oz coin", "QM-C1", 31); item("9300052", "Quellmark Refinery", "1 oz coin", "QM-C1", 32); item("9300077", "Quellmark Refinery", "1 oz coin", "QM-C1", 33);
  item("9400008", "Arvinor Assay Works", "1 kg bar", "AR-K2", 41);
  // Deliberate substitutes: a different piece of metal stamped to copy a genuine serial (same stamping, new surface).
  const subst = (serial, copyOf, seed) => { const it = item(serial, ITEMS[copyOf].refiner, ITEMS[copyOf].label, ITEMS[copyOf].mould, seed); it.copyOf = copyOf; return it; };
  subst("9100233-X", "9100233", 91); subst("9300051-X", "9300051", 92);

  // ---------- capture model: device noise, glare, smudge, scratch, rotation, crop ----------
  const DEV = { vault: { name: "vault camera", drop: 0.05, dn: 0.02, pn: 0.3 }, phone: { name: "dealer phone", drop: 0.22, dn: 0.05, pn: 0.7 }, dim: { name: "phone, low light", drop: 0.35, dn: 0.07, pn: 0.9 } };
  const inEll = (e, x, y) => e && ((x - e.cx) / e.rx) ** 2 + ((y - e.cy) / e.ry) ** 2 <= 1;
  const inCrop = (c, x, y) => !c || (x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3]);
  const segDist = (s, x, y) => { const [x1, y1, x2, y2] = s, dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - x1 - t * dx, y - y1 - t * dy); };
  function capture(serial, o, seed) {
    const it = ITEMS[serial], dv = DEV[o.dev], r = rng(seed), S = SHAPE[it.kind], cx = S.w / 2, cy = S.h / 2;
    const th = ((o.rot || 0) * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th);
    const src = it.pts.slice();
    if (o.scratch) for (let i = 0; i < 8; i++) { const t = r(), s = o.scratch; src.push({ x: s[0] + t * (s[2] - s[0]), y: s[1] + t * (s[3] - s[1]), d: desc(r), t: 2 }); }
    const out = [];
    for (const p of src) {
      if (!inCrop(o.crop, p.x, p.y) || inEll(o.glare, p.x, p.y)) continue;
      if (o.scratch && p.t !== 2 && segDist(o.scratch, p.x, p.y) < 2.5) continue;   // the new scratch wipes out what was under it
      const sm = inEll(o.smudge, p.x, p.y);
      if (r() < (sm ? 0.7 : dv.drop)) continue;
      const n = dv.dn + (sm ? 0.08 : 0), x = p.x + gauss(r) * dv.pn, y = p.y + gauss(r) * dv.pn;
      out.push({ x: cx + cs * (x - cx) - sn * (y - cy), y: cy + sn * (x - cx) + cs * (y - cy), d: p.d.map((v) => v + gauss(r) * n), t: p.t });
    }
    // measured glare: share of the visible face that is blown out (grid sample)
    let face = 0, blown = 0;
    for (let x = 1; x < S.w; x += 2) for (let y = 1; y < S.h; y += 2) if (onFace(it.kind, x, y) && inCrop(o.crop, x, y)) { face++; if (inEll(o.glare, x, y)) blown++; }
    return { serial, o, pts: out, glare: face ? blown / face : 0 };
  }
  // share of the item's own texture that a capture could still show (ground truth, before random camera loss)
  function visibleShare(serial, o) {
    const it = ITEMS[serial]; let v = 0, n = 0;
    for (const p of it.pts) if (p.t === 1) { n++; if (inCrop(o.crop, p.x, p.y) && !inEll(o.glare, p.x, p.y) && !(o.scratch && segDist(o.scratch, p.x, p.y) < 2.5)) v += inEll(o.smudge, p.x, p.y) ? 0.3 : 1; }
    return v / n;
  }

  // ---------- the 24 pairs: enrolment capture versus a later capture, labelled by hand ----------
  const PAIRS = [];
  const pair = (id, a, oa, b, ob, gold, why, tags) => PAIRS.push({ id, a, oa, b, ob, gold, why, tags });
  const V = { dev: "vault" };
  pair("P01", "9100231", V, "9100231", { dev: "vault" }, "same", "Re-capture in the vault, nothing changed", ["clean"]);
  pair("P02", "9100231", V, "9100231", { dev: "phone" }, "same", "Enrolled in the vault, checked with a dealer phone", ["camera"]);
  pair("P03", "9100232", V, "9100232", { dev: "phone", glare: { cx: 70, cy: 120, rx: 22, ry: 18 } }, "same", "Phone capture with a small glare patch", ["glare"]);
  pair("P04", "9100232", V, "9100232", { dev: "phone", glare: { cx: 50, cy: 95, rx: 45, ry: 48 } }, "retake", "Glare blows out most of the face", ["glare"]);
  pair("P05", "9100233", V, "9100233", { dev: "phone", scratch: [20, 90, 80, 140] }, "same", "New scratch from handling since enrolment", ["scratch"]);
  pair("P06", "9100233", V, "9100233", { dev: "vault", smudge: { cx: 35, cy: 110, rx: 20, ry: 16 } }, "same", "Fingerprint smudge on the lower face", ["smudge"]);
  pair("P07", "9400008", V, "9400008", { dev: "phone", rot: 8, crop: [0, 12, 100, 160] }, "same", "Slight angle and a crop at the top edge", ["rotation", "crop"]);
  pair("P08", "9300051", V, "9300051", { dev: "phone", rot: 90 }, "same", "Coin photographed a quarter turn round", ["rotation"]);
  pair("P09", "9300052", V, "9300052", { dev: "phone", rot: 205 }, "same", "Coin photographed at an arbitrary turn", ["rotation"]);
  pair("P10", "9100231", V, "9100232", { dev: "vault" }, "different", "Consecutive bars from the same mould", ["same mould"]);
  pair("P11", "9100232", V, "9100233", { dev: "phone" }, "different", "Consecutive bars from the same mould, phone capture", ["same mould", "camera"]);
  pair("P12", "9300051", V, "9300052", { dev: "phone", rot: 4 }, "different", "Consecutive coins from the same die", ["same mould"]);
  pair("P13", "9100233", V, "9100233-X", { dev: "phone" }, "different", "Substitute bar stamped to copy serial 9100233", ["substitute"]);
  pair("P14", "9100231", V, "9400008", { dev: "phone" }, "different", "Different refiner, different bar", ["clean"]);
  pair("P15", "9200417", V, "9200417", { dev: "dim", smudge: { cx: 50, cy: 90, rx: 48, ry: 62 } }, "retake", "Smudge over most of the face in low light", ["smudge", "camera"]);
  pair("P16", "9200417", V, "9200417", { dev: "phone", crop: [0, 0, 100, 62] }, "retake", "Cropped to the stamping, little natural surface left", ["crop"]);
  pair("P17", "9200418", V, "9200418", { dev: "phone", scratch: [10, 30, 70, 150], glare: { cx: 80, cy: 40, rx: 14, ry: 14 } }, "same", "New scratch plus a small glare patch", ["scratch", "glare"]);
  pair("P18", "9200417", V, "9200418", { dev: "phone", glare: { cx: 30, cy: 130, rx: 16, ry: 16 } }, "different", "Consecutive 100 g bars, small glare patch", ["same mould", "glare"]);
  pair("P19", "9300077", V, "9300077", { dev: "phone", smudge: { cx: 70, cy: 70, rx: 16, ry: 16 } }, "same", "Coin with a fingerprint smudge", ["smudge"]);
  pair("P20", "9300077", V, "9400008", { dev: "vault" }, "different", "A coin checked against a bar record", ["clean"]);
  pair("P21", "9200418", V, "9200418", { dev: "phone", rot: 180 }, "same", "Bar photographed upside down", ["rotation"]);
  pair("P22", "9300051", V, "9300051-X", { dev: "vault" }, "different", "Substitute coin stamped to copy serial 9300051", ["substitute"]);
  pair("P23", "9100231", V, "9400008", { dev: "phone", glare: { cx: 50, cy: 80, rx: 46, ry: 55 } }, "retake", "Different bar, and glare over most of the face", ["glare"]);
  pair("P24", "9400008", V, "9400008", { dev: "dim" }, "same", "Phone in low light at a dealer counter", ["camera"]);
  const CAPS = PAIRS.map((p, i) => ({ ref: capture(p.a, p.oa, 7000 + i * 2), probe: capture(p.b, p.ob, 7001 + i * 2) }));
  const truthSame = (p) => p.a === p.b;
  // check: same/different from the item ids, retake when under 60% of the texture can be seen or 25% of the face is blown out
  const checkLabel = (p, i) => (visibleShare(p.b, p.ob) < 0.6 || CAPS[i].probe.glare > 0.25 ? "retake" : truthSame(p) ? "same" : "different");
  const labelAgree = PAIRS.filter((p, i) => checkLabel(p, i) === p.gold).length;

  // ---------- matcher: ratio-test descriptor matching, then a rotation + shift fitted to pairs of matches ----------
  function matchPair(ref, probe, m, kind) {
    const S = SHAPE[kind], refPts = m.maskStamp ? ref.pts.filter((p) => !S.stamp(p.x, p.y)) : ref.pts;
    const M = [];
    for (const q of probe.pts) {
      let b1 = Infinity, b2 = Infinity, bi = -1;
      refPts.forEach((p, i) => { const d = dist(p.d, q.d); if (d < b1) { b2 = b1; b1 = d; bi = i; } else if (d < b2) b2 = d; });
      if (bi >= 0 && b1 < 0.45 && b1 < 0.8 * b2) M.push([refPts[bi], q]);
    }
    let best = { n: 0, th: 0, inl: [] };
    const L = Math.min(M.length, 40);
    for (let i = 0; i < L; i++) for (let j = i + 1; j < L; j++) {
      const [a1, b1] = M[i], [a2, b2] = M[j];
      const va = [a2.x - a1.x, a2.y - a1.y], vb = [b2.x - b1.x, b2.y - b1.y], la = Math.hypot(...va), lb = Math.hypot(...vb);
      if (la < 8 || Math.abs(lb / la - 1) > 0.08) continue;
      const th = Math.atan2(vb[1], vb[0]) - Math.atan2(va[1], va[0]);
      let deg = ((th * 180) / Math.PI + 540) % 360 - 180;
      if (m.maxRot !== undefined && Math.abs(deg) > m.maxRot) continue;
      const c = Math.cos(th), s = Math.sin(th), tx = b1.x - (c * a1.x - s * a1.y), ty = b1.y - (s * a1.x + c * a1.y);
      const inl = M.filter(([a, b]) => Math.hypot(c * a.x - s * a.y + tx - b.x, s * a.x + c * a.y + ty - b.y) < 3);
      if (inl.length > best.n) best = { n: inl.length, th: deg, inl };
    }
    return { matches: M.length, inliers: best.n, rot: best.th, inl: best.inl };
  }
  const MATCHERS = {
    "xBiometrics v1": { maskStamp: false, accept: 12, note: "matches the whole face, stamping included; no image quality check" },
    "xBiometrics v2": { maskStamp: true, accept: 10, maxRot: 15, minPts: 30, maxGlare: 0.25, note: "ignores the stamping area, sends back captures with under 30 keypoints or over 25% glare, and only searches rotations within 15 degrees" },
  };
  function decide(m, cap, kind) {
    if (m.minPts !== undefined && (cap.probe.pts.length < m.minPts || cap.probe.glare > m.maxGlare)) return { call: "retake", res: null, why: cap.probe.glare > m.maxGlare ? `glare ${(100 * cap.probe.glare).toFixed(0)}%` : `${cap.probe.pts.length} keypoints` };
    const res = matchPair(cap.ref, cap.probe, m, kind);
    return { call: res.inliers >= m.accept ? "same" : "different", res, why: `${res.inliers} consistent keypoints` };
  }
  const RUNS = Object.fromEntries(Object.entries(MATCHERS).map(([n, m]) => [n, PAIRS.map((p, i) => decide(m, CAPS[i], ITEMS[p.a].kind))]));
  const callsOf = (run) => Object.fromEntries(PAIRS.map((p, i) => [p.id, run[i].call]));

  // ---------- scorer ----------
  function score(calls) {
    const s = { n: PAIRS.length, right: 0, fm: 0, fr: 0, missedRetake: 0, needless: 0, different: 0, same: 0, retake: 0, per: [] };
    for (const p of PAIRS) {
      const c = String(calls[p.id] || "").toLowerCase(); let k = "ok";
      s[p.gold]++;
      if (c === p.gold) s.right++;
      else if (p.gold === "retake") { k = "missedRetake"; s.missedRetake++; }
      else if (c === "retake") { k = "needless"; s.needless++; }
      else if (p.gold === "different" && c === "same") { k = "fm"; s.fm++; }
      else if (p.gold === "same" && c === "different") { k = "fr"; s.fr++; }
      else k = "invalid";
      s.per.push({ call: c || "none", k });
    }
    return s;
  }
  const KTXT = { ok: ["good", "right"], fm: ["bad", "false match"], fr: ["bad", "false rejection"], missedRetake: ["warn", "should be a retake"], needless: ["warn", "needless retake"], invalid: ["bad", "no valid call"] };

  // ---------- drawing ----------
  function face(cap, x0, kind, label, hi) {
    const S = SHAPE[kind], it = ITEMS[cap.serial], o = cap.o, cx = S.w / 2, cy = S.h / 2, sc = kind === "bar" ? 1 : 1.2, oy = kind === "bar" ? 14 : 40;
    const rot = o.rot || 0;
    let g = `<g transform="translate(${x0 + 10},${oy}) scale(${sc})">`;
    g += `<g transform="rotate(${rot} ${cx} ${cy})">`;
    g += kind === "bar" ? `<rect x="0" y="0" width="100" height="160" rx="6" fill="#efe4c2" stroke="#b39a52"/><rect x="15" y="12" width="70" height="60" rx="4" fill="none" stroke="#b39a52" stroke-dasharray="2 2"/>`
      : `<circle cx="50" cy="50" r="48" fill="#efe4c2" stroke="#b39a52"/><circle cx="50" cy="50" r="26" fill="none" stroke="#b39a52" stroke-dasharray="2 2"/>`;
    const ty = kind === "bar" ? [30, 44, 58] : [44, 54, 63];
    g += `<text x="50" y="${ty[0]}" font-size="7.5" text-anchor="middle" fill="#6d5a22">${esc(it.refiner.split(" ")[0].toUpperCase())}</text><text x="50" y="${ty[1]}" font-size="7" text-anchor="middle" fill="#6d5a22">${esc(it.label.replace(" bar", "").replace(" coin", ""))} · 999.9</text><text x="50" y="${ty[2]}" font-size="6.5" text-anchor="middle" fill="#6d5a22" font-family="monospace">${esc(it.serial.replace("-X", ""))}</text>`;
    if (o.scratch) g += `<line x1="${o.scratch[0]}" y1="${o.scratch[1]}" x2="${o.scratch[2]}" y2="${o.scratch[3]}" stroke="#7a6a3a" stroke-width="0.9"/>`;
    if (o.smudge) g += `<ellipse cx="${o.smudge.cx}" cy="${o.smudge.cy}" rx="${o.smudge.rx}" ry="${o.smudge.ry}" fill="#a8a08a" opacity="0.35"/>`;
    if (o.glare) g += `<ellipse cx="${o.glare.cx}" cy="${o.glare.cy}" rx="${o.glare.rx}" ry="${o.glare.ry}" fill="#ffffff" opacity="0.9"/>`;
    if (o.crop) g += `<path d="M-4,-4 H${S.w + 4} V${S.h + 4} H-4 Z M${o.crop[0]},${o.crop[1]} V${o.crop[3]} H${o.crop[2]} V${o.crop[1]} Z" fill="#f7f6f2" fill-rule="evenodd" opacity="0.92"/>`;
    g += `</g>`;
    for (const p of cap.pts) { const on = hi && hi.has(p); g += `<circle cx="${p.x}" cy="${p.y}" r="${on ? 1.8 : 1}" fill="${on ? "#1f7a4d" : p.t === 0 ? "#8a5a00" : "#5d6170"}"/>`; }
    g += `</g><text x="${x0 + 10}" y="${kind === "bar" ? 190 : 175}" font-size="10" fill="#17181c">${esc(label)}</text><text x="${x0 + 10}" y="${kind === "bar" ? 202 : 187}" font-size="9" fill="#5d6170">${esc(DEV[o.dev].name)}</text>`;
    return g;
  }
  function pairSvg(i, model) {
    const p = PAIRS[i], cap = CAPS[i], kind = ITEMS[p.a].kind, d = RUNS[model] ? RUNS[model][i] : null;
    const res = d && d.res, hiA = new Set(res ? res.inl.map((x) => x[0]) : []), hiB = new Set(res ? res.inl.map((x) => x[1]) : []);
    let g = face(cap.ref, 0, kind, `Enrolled: ${ITEMS[p.a].serial.replace("-X", "")}`, hiA) + face(cap.probe, 170, kind, `Presented: ${ITEMS[p.b].serial.replace("-X", "")}${ITEMS[p.b].copyOf ? " (as stamped)" : ""}`, hiB);
    const sc = kind === "bar" ? 1 : 1.2, oy = kind === "bar" ? 14 : 40;
    if (res) for (const [a, b] of res.inl.slice(0, 30)) g += `<line x1="${10 + a.x * sc}" y1="${oy + a.y * sc}" x2="${180 + b.x * sc}" y2="${oy + b.y * sc}" stroke="#1f7a4d" stroke-width="0.5" opacity="0.5"/>`;
    return `<svg viewBox="0 0 300 210" width="100%" role="img" aria-label="Enrolled and presented capture for ${p.id}">${g}</svg>`;
  }
  function strip() {
    const names = Object.keys(RUNS), W = 420, row = 46, H = names.length * row + 26, X = (v) => 110 + Math.min(v, 60) * 5;
    const COL = { same: "#1f7a4d", different: "#b3261e", retake: "#d49a1f" };
    let g = "";
    names.forEach((n, r) => {
      const y = r * row + 18, m = MATCHERS[n];
      g += `<text x="0" y="${y + 4}" font-size="11.5" fill="#17181c">${esc(n)}</text><line x1="110" y1="${y}" x2="${W - 6}" y2="${y}" stroke="#e3e1da"/>`;
      g += `<line x1="${X(m.accept)}" y1="${y - 14}" x2="${X(m.accept)}" y2="${y + 14}" stroke="#17181c" stroke-dasharray="3 2"/><text x="${X(m.accept) + 3}" y="${y - 8}" font-size="9" fill="#5d6170">accept ≥ ${m.accept}</text>`;
      RUNS[n].forEach((d, i) => {
        const p = PAIRS[i];
        if (!d.res) { g += `<text x="${W - 4}" y="${y + 18}" font-size="9" fill="#8a5a00" text-anchor="end">${RUNS[n].filter((q) => !q.res).length} sent back for retake</text>`; return; }
        const jit = ((i * 7) % 11) - 5;
        g += `<circle cx="${X(d.res.inliers)}" cy="${y + jit}" r="3.4" fill="${COL[p.gold]}" opacity="0.8"><title>${p.id} (${p.gold}): ${d.res.inliers}</title></circle>`;
      });
    });
    g += `<text x="110" y="${H - 2}" font-size="10" fill="#5d6170">consistent keypoints per pair (capped at 60); colour = hand label: same, different, retake</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Match scores per pair">${g}</svg>`;
  }

  // ---------- UI ----------
  let tab = "xBiometrics v1", sel = 9, custom = callsOf(RUNS["xBiometrics v2"]);
  const callsNow = () => (tab === "Paste my own" ? custom : callsOf(RUNS[tab]));
  function render() {
    $("axd-tabs").innerHTML = Object.keys(RUNS).concat(["Paste my own"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("axd-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.getAttribute("data-t"); render(); }));
    $("axd-paste").style.display = tab === "Paste my own" ? "" : "none";
    const s = score(callsNow());
    $("axd-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">False matches</div><div class="stat">${s.fm} <small>of ${s.different} different-item pairs</small></div><div class="small note">a substitute or a mould sibling accepted</div></div>
      <div class="card"><div class="label">False rejections</div><div class="stat">${s.fr} <small>of ${s.same} same-item pairs</small></div><div class="small note">${s.needless} needless retake${s.needless === 1 ? "" : "s"} on top</div></div>
      <div class="card"><div class="label">Retakes handled</div><div class="stat">${s.retake - s.missedRetake} <small>of ${s.retake}</small></div><div class="small note">${s.missedRetake} decided on a capture it should have sent back; ${s.right} of ${s.n} calls right overall</div></div></div>
      ${tab !== "Paste my own" ? `<div class="small note" style="margin-top:8px">${esc(tab)}: ${esc(MATCHERS[tab].note)}.</div>` : ""}`;
    $("axd-strip").innerHTML = `<div class="label">Match score by pair</div>${strip()}<div class="small note" style="margin-top:6px">Hand labels agree with the ground-truth check on ${labelAgree} of ${PAIRS.length} pairs.</div>`;
    const names = Object.keys(RUNS), sc = names.map((n) => score(callsOf(RUNS[n]))).concat(tab === "Paste my own" ? [s] : []);
    $("axd-head").innerHTML = `<tr><th>Pair</th><th>Variation planted</th><th>Hand label</th>${names.concat(tab === "Paste my own" ? ["Yours"] : []).map((n) => `<th>${esc(n)}</th>`).join("")}</tr>`;
    $("axd-rows").innerHTML = PAIRS.map((p, i) => `<tr class="axd-row${i === sel ? " axd-sel" : ""}" data-i="${i}"><td class="mono">${p.id}</td><td>${esc(p.why)}<div class="small note">${p.tags.map(esc).join(", ")}</div></td><td><b>${p.gold}</b></td>
      ${sc.map((x, j) => { const pr = x.per[i]; const d = j < names.length ? RUNS[names[j]][i] : null; return `<td><span class="pill ${KTXT[pr.k][0]}">${esc(pr.call)}</span>${pr.k !== "ok" ? ` <span class="small">${KTXT[pr.k][1]}</span>` : ""}${d ? `<div class="small note">${esc(d.why)}</div>` : ""}</td>`; }).join("")}</tr>`).join("");
    document.querySelectorAll(".axd-row").forEach((tr) => (tr.onclick = () => { sel = +tr.getAttribute("data-i"); render(); }));
    renderPair();
  }
  function renderPair() {
    const p = PAIRS[sel], model = tab === "Paste my own" ? "xBiometrics v2" : tab, d = RUNS[model][sel];
    $("axd-pair").innerHTML = `<div class="label">${p.id} · ${esc(p.why)} · hand label: ${p.gold}</div>${pairSvg(sel, model)}
      <div class="small">${esc(model)}: <b>${d.call}</b> (${esc(d.why)}${d.res ? `, ${d.res.matches} descriptor matches, fitted turn ${d.res.rot.toFixed(0)}°` : ""}). Green dots and lines: keypoints that agree under one rotation and shift. Brown dots: stamping keypoints, grey: natural surface.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("axd-tabs")) return;
    $("axd-ta").value = JSON.stringify(custom, null, 1);
    $("axd-go").onclick = () => {
      try {
        const o = JSON.parse($("axd-ta").value);
        if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("bad");
        custom = o; $("axd-msg").textContent = ""; render();
      } catch (e) { $("axd-msg").innerHTML = '<span class="err">That is not valid JSON of the form {"P01": "same", "P04": "retake"}.</span>'; }
    };
    render();
  });
})();
