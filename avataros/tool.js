/* Photo-to-character evaluation set (demo). Synthetic cartoon "uploads" drawn in code (no real people), each with a
   hand-marked list of what a faithful character must keep and any prompt edits. A toy camera (lighting plus auto-exposure)
   forms each photo; two synthetic model versions estimate the character from it with different, explicit failure modes;
   the scorer measures skin and hair colour error as CIE76 Delta E in CIELAB, the face picked, accessories kept separate,
   face shape, one-sided features and prompt edits, broken down by skin tone band, pose and lighting.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---------- colour science (sRGB D65, CIE76) ----------
  const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const toS = (c) => { c = Math.min(1, Math.max(0, c)); return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
  const lin = (h) => hex2rgb(h).map(toLin);
  const hexOf = (L) => "#" + L.map((c) => Math.round(toS(c) * 255).toString(16).padStart(2, "0")).join("");
  const Y = (L) => 0.2126 * L[0] + 0.7152 * L[1] + 0.0722 * L[2];
  function lab(L) {
    const [r, g, b] = L, X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Yv = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29);
    return [116 * f(Yv) - 16, 500 * (f(X) - f(Yv)), 200 * (f(Yv) - f(Z))];
  }
  const dE = (h1, h2) => { const a = lab(lin(h1)), b = lab(lin(h2)); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };

  // Synthetic skin swatches, light to deep. Not a clinical or published scale.
  const TONES = ["#f2d6c4", "#e2b596", "#c79470", "#a2704c", "#7a4e33", "#4b2e1f"];
  const EYES = { brown: "#5b3a22", hazel: "#8a6a32", blue: "#4f7fb8", green: "#4f8a5b", grey: "#7c8790" };

  // ---------- toy camera ----------
  const LIGHTS = { even: { amb: 0.55, key: 0.45, dir: [0, 0.2, 1] }, harsh: { amb: 0.06, key: 1.25, dir: [-0.95, 0.15, 0.3] }, flat: { amb: 1, key: 0, dir: [0, 0, 1] } };
  const norm = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
  const SAMPLES = []; for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) { const x = i / 10.5, y = j / 10.5; if (x * x + y * y < 1) SAMPLES.push([x, y, Math.sqrt(1 - x * x - y * y)]); }
  const shade = (Lt, n) => { const d = norm(Lt.dir); return Lt.amb + Lt.key * Math.max(0, n[0] * d[0] + n[1] * d[1] + n[2] * d[2]); };
  const meanS = (Lt, pts) => pts.reduce((s, n) => s + shade(Lt, n), 0) / pts.length;
  const BG_Y = 0.25;
  let K = 1; // calibrated below so a mid tone in even light is exposed exactly
  function exposure(c, skinHexes) {
    if (c.light === "flat") return 1;
    const Lt = LIGHTS[c.light], sY = skinHexes.reduce((s, h) => s + Y(lin(h)), 0) / skinHexes.length;
    return K / (0.35 * BG_Y * shade(Lt, [0, 0, 1]) + 0.65 * sY * meanS(Lt, SAMPLES)); // a selfie: the face fills about 65% of the frame
  }
  // The face pixels the camera sees: covered by a hand (lower half) or cropped by the frame edge.
  const visible = (c) => SAMPLES.filter((n) => (c.partial === "hand" ? n[1] > -0.15 : c.partial === "crop" ? n[0] < 0.45 : true));
  const HAIR_PTS = SAMPLES.filter((n) => n[1] > 0.55);
  const observe = (a, E, Lt, pts) => [0, 1, 2].map((k) => pts.reduce((s, n) => s + Math.min(1, E * a[k] * shade(Lt, n)), 0) / pts.length);
  K = 1; { const Lt = LIGHTS.even, E1 = exposure({ light: "even" }, [TONES[2]]); K = 1 / (E1 * meanS(Lt, SAMPLES)); }

  // ---------- the set ----------
  const P = (o) => Object.assign({ yaw: 0, light: "even", glasses: false, hat: false, feat: {}, ratio: 0.78, eyes: "brown", smile: 0.1, partial: "", input: "photo", edits: [], prompt: "" }, o);
  const CASES = [
    P({ id: "A01", title: "Clear selfie, even light", tone: 1, hair: "#3b2a1e", eyes: "hazel", ratio: 0.8, tags: ["easy"] }),
    P({ id: "A02", title: "Clear selfie, even light", tone: 4, hair: "#1d1612", eyes: "brown", ratio: 0.76, tags: ["easy"] }),
    P({ id: "A03", title: "Selfie in harsh side light", tone: 2, hair: "#8a5a2b", eyes: "green", light: "harsh", tags: ["harsh light"] }),
    P({ id: "A04", title: "Selfie in harsh side light", tone: 5, hair: "#16110e", eyes: "brown", light: "harsh", ratio: 0.82, tags: ["harsh light"] }),
    P({ id: "A05", title: "Group photo, uploader tapped the left face", tone: 3, hair: "#24180f", eyes: "brown", ratio: 0.74, tags: ["group photo"],
      group: { faces: [{ x: 30, y: 70, r: 18 }, { x: 80, y: 58, r: 28, tone: 1, hair: "#c9a26b", eyes: "blue", ratio: 0.84 }, { x: 132, y: 70, r: 20, tone: 6, hair: "#0f0c0a", eyes: "brown", ratio: 0.8 }], target: 0, tap: [32, 66] } }),
    P({ id: "A06", title: "Glasses", tone: 6, hair: "#0f0c0a", eyes: "brown", glasses: true, ratio: 0.8, tags: ["accessories"] }),
    P({ id: "A07", title: "Knit hat", tone: 2, hair: "#a8743c", eyes: "blue", hat: true, tags: ["accessories"] }),
    P({ id: "A08", title: "Side profile, freckles on the visible cheek", tone: 1, hair: "#b5532a", eyes: "green", yaw: 90, ratio: 0.7, feat: { freckles: "L" }, tags: ["profile"] }),
    P({ id: "A09", title: "Three-quarter view, hair parted on one side", tone: 6, hair: "#120d0a", eyes: "brown", yaw: 45, ratio: 0.72, feat: { part: "L" }, tags: ["profile"] }),
    P({ id: "A10", title: "Hand covering the lower face", tone: 3, hair: "#4a3020", eyes: "hazel", partial: "hand", tags: ["partial face"] }),
    P({ id: "A11", title: "Face cut off by the frame edge", tone: 5, hair: "#2b1d14", eyes: "brown", partial: "crop", ratio: 0.76, tags: ["partial face"] }),
    P({ id: "A12", title: "Prompt: ‘make my hair bright blue’", tone: 4, hair: "#2a1c12", eyes: "brown", prompt: "make my hair bright blue", edits: [{ type: "hair", hex: "#2f6bff" }], tags: ["prompt edit"] }),
    P({ id: "A13", title: "Prompt: ‘add a red scarf and make me smile’", tone: 2, hair: "#5a3a22", eyes: "grey", prompt: "add a red scarf and make me smile", edits: [{ type: "add", item: "scarf" }, { type: "smile" }], tags: ["prompt edit"] }),
    P({ id: "A14", title: "A drawing instead of a photo", tone: 3, hair: "#6b3f8f", eyes: "green", light: "flat", input: "drawing", ratio: 0.82, tags: ["drawing", "easy"] }),
  ];
  CASES.forEach((c) => (c.skin = TONES[c.tone - 1]));
  const POSE = (c) => (c.yaw >= 90 ? "profile" : c.yaw >= 45 ? "three-quarter" : "frontal");
  const SIDE_VISIBLE = "L"; // turned faces show their left cheek in this set

  // ---------- two synthetic model versions ----------
  const MODELS = {
    // v1: reads colour straight from the exposed photo, biggest face wins, accessories baked into the head mesh,
    // hidden side filled from an average template, colour and expression edits applied weakly.
    "Model v1 (synthetic)": { exposureAware: false, pick: "largest", accessories: "fused", fill: "template", editMix: 0.3, expression: false },
    // v2: undoes the known exposure assuming even light, uses the tapped face, keeps accessories separate,
    // mirrors the visible half to fill the hidden side, follows edits.
    "Model v2 (synthetic)": { exposureAware: true, pick: "tap", accessories: "separate", fill: "mirror", editMix: 0.9, expression: true },
  };
  function run(m, c) {
    const faces = c.group ? c.group.faces.map((f, i) => (i === c.group.target ? { ...f, tone: c.tone, hair: c.hair, eyes: c.eyes, ratio: c.ratio } : f)) : null;
    let idx = 0, who = c;
    if (faces) { idx = m.pick === "largest" ? faces.reduce((b, f, i) => (f.r > faces[b].r ? i : b), 0) : faces.reduce((b, f, i) => (Math.hypot(f.x - c.group.tap[0], f.y - c.group.tap[1]) < Math.hypot(faces[b].x - c.group.tap[0], faces[b].y - c.group.tap[1]) ? i : b), 0); who = { ...c, ...faces[idx], skin: TONES[faces[idx].tone - 1] }; }
    const Lt = LIGHTS[c.light], E = exposure(c, faces ? faces.map((f) => TONES[f.tone - 1]) : [who.skin]);
    const assumed = c.input === "drawing" ? 1 : meanS(LIGHTS.even, SAMPLES);
    const est = (hex, pts) => { const o = observe(lin(hex), E, Lt, pts); return m.exposureAware ? o.map((v) => v / (c.input === "drawing" ? 1 : E * assumed)) : o; };
    const skin = est(who.skin, visible(c)); let hair = est(who.hair, HAIR_PTS);
    const out = { face: idx, skin: hexOf(skin), hair: hexOf(hair), eyes: who.eyes, ratio: who.ratio, glasses: c.glasses ? m.accessories : "none", hat: c.hat ? m.accessories : "none", features: {}, items: [], smile: c.smile };
    const vis = 1 - c.yaw / 180;
    if (c.yaw >= 45 && m.fill === "template") out.ratio = +(vis * who.ratio + (1 - vis) * 0.78).toFixed(3);
    for (const [k, side] of Object.entries(c.feat)) out.features[k] = c.yaw >= 45 ? (side === SIDE_VISIBLE ? (m.fill === "mirror" ? "both" : side) : m.fill === "mirror" ? "none" : "none") : side;
    for (const e of c.edits) {
      if (e.type === "hair") { const t = lin(e.hex); hair = hair.map((v, k) => (1 - m.editMix) * v + m.editMix * t[k]); out.hair = hexOf(hair); }
      if (e.type === "add") out.items.push(e.item);
      if (e.type === "smile" && m.expression) out.smile = 0.8;
    }
    return out;
  }
  const VERSIONS = Object.fromEntries(Object.entries(MODELS).map(([n, m]) => [n, Object.fromEntries(CASES.map((c) => [c.id, run(m, c)]))]));

  // ---------- scoring ----------
  const HAIR_TOL = 12, EDIT_TOL = 15, SHAPE_TOL = 0.05;
  function checks(c, o, tol) {
    const keep = [], edit = [], hairEdit = c.edits.find((e) => e.type === "hair");
    const k = (name, ok, detail) => keep.push({ name, ok, detail });
    if (c.group) k("right face picked", o.face === c.group.target, `picked face ${o.face + 1} of ${c.group.faces.length}, tapped face ${c.group.target + 1}`);
    const ds = dE(o.skin, c.skin); k("skin tone", ds <= tol, `ΔE ${ds.toFixed(1)} (limit ${tol})`);
    if (!hairEdit) { const dh = dE(o.hair, c.hair); k("hair colour", dh <= HAIR_TOL, `ΔE ${dh.toFixed(1)} (limit ${HAIR_TOL})`); }
    k("eye colour", o.eyes === c.eyes, `${o.eyes} vs ${c.eyes}`);
    const dr = Math.abs(o.ratio - c.ratio) / c.ratio; k("face shape", dr <= SHAPE_TOL, `width/height ${(+o.ratio).toFixed(3)} vs ${c.ratio.toFixed(3)} (${(dr * 100).toFixed(1)}% off)`);
    if (c.glasses) k("glasses kept as a separate item", o.glasses === "separate", o.glasses);
    if (c.hat) k("hat kept as a separate item", o.hat === "separate", o.hat);
    for (const [f, side] of Object.entries(c.feat)) k(`${f === "part" ? "hair part" : f} on the ${side === "L" ? "left" : "right"} only`, (o.features || {})[f] === side, `output: ${(o.features || {})[f] || "none"}`);
    for (const e of c.edits) {
      if (e.type === "hair") { const d = dE(o.hair, e.hex); edit.push({ name: "hair recoloured as asked", ok: d <= EDIT_TOL, detail: `ΔE ${d.toFixed(1)} from the asked colour (limit ${EDIT_TOL})` }); }
      if (e.type === "add") edit.push({ name: `${e.item} added`, ok: (o.items || []).includes(e.item), detail: (o.items || []).join(", ") || "nothing added" });
      if (e.type === "smile") edit.push({ name: "smiling", ok: +o.smile >= 0.6, detail: `smile ${o.smile}` });
    }
    return { keep, edit, faithful: keep.every((x) => x.ok), editsOk: edit.every((x) => x.ok) };
  }
  function score(V, tol) {
    const rows = CASES.map((c) => ({ c, o: V[c.id] || {}, r: V[c.id] ? checks(c, V[c.id], tol) : { keep: [{ name: "output", ok: false, detail: "missing" }], edit: [], faithful: false, editsOk: false } }));
    const kk = rows.flatMap((x) => x.r.keep), ee = rows.flatMap((x) => x.r.edit);
    const by = (f) => { const g = {}; rows.forEach((x) => { const key = f(x.c); const q = (g[key] = g[key] || { cases: 0, faithful: 0, kept: 0, checks: 0 }); q.cases++; if (x.r.faithful) q.faithful++; q.kept += x.r.keep.filter((y) => y.ok).length; q.checks += x.r.keep.length; }); return g; };
    return { rows, faithful: rows.filter((x) => x.r.faithful).length, kept: kk.filter((x) => x.ok).length, nKeep: kk.length, edits: ee.filter((x) => x.ok).length, nEdit: ee.length,
      byCheck: (() => { const g = {}; for (const x of [...kk.map((y) => ({ ...y, kind: "keep" })), ...ee.map((y) => ({ ...y, kind: "edit" }))]) { const n = / only$/.test(x.name) ? "one-sided feature kept on its side" : x.kind === "edit" ? "prompt edit: " + x.name : x.name; const q = (g[n] = g[n] || [0, 0]); q[1]++; if (x.ok) q[0]++; } return g; })(),
      byTone: by((c) => "tone " + c.tone), byPose: by(POSE), byLight: by((c) => c.light === "flat" ? "flat (drawing)" : c.light) };
  }

  // ---------- drawing (synthetic cartoon faces only) ----------
  let uid = 0;
  function face(a, cx, cy, R, opt) {
    const id = "avt" + uid++, w = R * a.ratio * 1.25, turned = a.yaw >= 45, prof = a.yaw >= 90;
    const lit = opt.lit || a.skin, dark = opt.dark || a.skin, eye = EYES[a.eyes] || "#555";
    const gx = opt.harsh ? "x1=\"0\" x2=\"1\"" : "x1=\"0\" x2=\"0\" y1=\"0\" y2=\"1\"";
    let s = `<defs><linearGradient id="${id}" ${gx}><stop offset="0" stop-color="${lit}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
    const fw = prof ? w * 0.8 : w, fx = turned ? cx - (prof ? w * 0.15 : w * 0.08) : cx;
    s += `<ellipse cx="${fx}" cy="${cy}" rx="${fw}" ry="${R}" fill="url(#${id})" stroke="#0002"/>`;
    const part = a.features && a.features.part ? a.features.part : a.feat && a.feat.part;
    s += `<path d="M ${fx - fw} ${cy - R * 0.1} Q ${fx - fw} ${cy - R * 1.15} ${fx} ${cy - R * 1.08} Q ${fx + fw} ${cy - R * 1.15} ${fx + fw} ${cy - R * 0.1} Q ${fx + fw * 0.6} ${cy - R * 0.75} ${fx + (part === "L" ? -fw * 0.4 : part === "R" ? fw * 0.4 : 0)} ${cy - R * 0.7} Q ${fx - fw * 0.6} ${cy - R * 0.75} ${fx - fw} ${cy - R * 0.1} Z" fill="${a.hair}"/>`;
    if (part === "both") s += `<path d="M ${fx + fw * 0.4} ${cy - R * 0.72} l ${-fw * 0.15} ${R * 0.25}" stroke="${a.hair}" stroke-width="${R * 0.1}"/><path d="M ${fx - fw * 0.4} ${cy - R * 0.72} l ${fw * 0.15} ${R * 0.25}" stroke="${a.hair}" stroke-width="${R * 0.1}"/>`;
    const eyesX = prof ? [fx - fw * 0.45] : turned ? [fx - fw * 0.5, fx + fw * 0.15] : [fx - fw * 0.38, fx + fw * 0.38];
    eyesX.forEach((x) => (s += `<circle cx="${x}" cy="${cy - R * 0.08}" r="${R * 0.12}" fill="#fff"/><circle cx="${x}" cy="${cy - R * 0.08}" r="${R * 0.07}" fill="${eye}"/>`));
    if (a.glasses && a.glasses !== "none") { const col = a.glasses === "fused" ? a.skin : "#222"; eyesX.forEach((x) => (s += `<circle cx="${x}" cy="${cy - R * 0.08}" r="${R * 0.2}" fill="none" stroke="${col}" stroke-width="${R * 0.05}"/>`)); if (eyesX.length > 1) s += `<line x1="${eyesX[0] + R * 0.2}" y1="${cy - R * 0.08}" x2="${eyesX[1] - R * 0.2}" y2="${cy - R * 0.08}" stroke="${col}" stroke-width="${R * 0.05}"/>`; }
    const fr = a.features ? a.features.freckles : a.feat && a.feat.freckles;
    const frAt = (x) => [0, 1, 2, 3].map((k) => `<circle cx="${x + (k % 2) * R * 0.12 - R * 0.06}" cy="${cy + R * 0.15 + Math.floor(k / 2) * R * 0.1}" r="${R * 0.03}" fill="#6b3b22"/>`).join("");
    if (fr === "L" || fr === "both") s += frAt(fx - fw * 0.45); if ((fr === "R" || fr === "both") && !prof) s += frAt(fx + fw * 0.45); if (fr === "both" && prof) s += frAt(fx + fw * 0.1);
    const sm = +a.smile >= 0.6; const mx = prof ? fx - fw * 0.4 : turned ? fx - fw * 0.15 : fx;
    s += sm ? `<path d="M ${mx - R * 0.25} ${cy + R * 0.38} Q ${mx} ${cy + R * 0.62} ${mx + R * 0.25} ${cy + R * 0.38}" fill="none" stroke="#7a2e2e" stroke-width="${R * 0.07}" stroke-linecap="round"/>` : `<line x1="${mx - R * 0.18}" y1="${cy + R * 0.45}" x2="${mx + R * 0.18}" y2="${cy + R * 0.45}" stroke="#7a2e2e" stroke-width="${R * 0.06}" stroke-linecap="round"/>`;
    if (a.hat && a.hat !== "none") s += a.hat === "fused" ? `<path d="M ${fx - fw * 1.02} ${cy - R * 0.45} Q ${fx} ${cy - R * 1.6} ${fx + fw * 1.02} ${cy - R * 0.45} Z" fill="${a.hair}"/>` : `<path d="M ${fx - fw * 1.05} ${cy - R * 0.45} Q ${fx} ${cy - R * 1.65} ${fx + fw * 1.05} ${cy - R * 0.45} Z" fill="#3d6fb3"/><rect x="${fx - fw * 1.08}" y="${cy - R * 0.55}" width="${fw * 2.16}" height="${R * 0.18}" rx="${R * 0.08}" fill="#2c5590"/><circle cx="${fx}" cy="${cy - R * 1.3}" r="${R * 0.14}" fill="#f2f2f2"/>`;
    if (a.items && a.items.includes("scarf")) s += `<path d="M ${fx - fw * 0.9} ${cy + R * 0.9} Q ${fx} ${cy + R * 1.25} ${fx + fw * 0.9} ${cy + R * 0.9} L ${fx + fw * 0.8} ${cy + R * 1.12} Q ${fx} ${cy + R * 1.45} ${fx - fw * 0.8} ${cy + R * 1.12} Z" fill="#c8312b"/>`;
    return s.replace(/(\d+\.\d)\d+/g, "$1");
  }
  function photo(c) {
    const Lt = LIGHTS[c.light];
    const tint = (hex, n, E) => hexOf(lin(hex).map((v) => Math.min(1, E * v * shade(Lt, n))));
    const bg = c.input === "drawing" ? "#fffdf6" : hexOf([0, 1, 2].map(() => Math.min(1, exposure(c, c.group ? c.group.faces.map((f, i) => TONES[(i === c.group.target ? c.tone : f.tone) - 1]) : [c.skin]) * BG_Y * shade(Lt, [0, 0, 1]))));
    let s = `<svg viewBox="0 0 160 120" width="100%" style="max-width:240px;border-radius:8px;background:${bg};display:block">`;
    const one = (a, x, y, r) => { const E = exposure(c, c.group ? c.group.faces.map((f, i) => TONES[(i === c.group.target ? c.tone : f.tone) - 1]) : [c.skin]); const h = c.light === "harsh"; return face({ ...a, skin: a.skin }, x, y, r, { harsh: h, lit: tint(a.skin, h ? norm([-0.8, 0, 0.6]) : [0, 0.6, 0.8], E), dark: tint(a.skin, h ? norm([0.8, 0, 0.6]) : [0, -0.6, 0.8], E) }); };
    if (c.group) { c.group.faces.forEach((f, i) => { const a = i === c.group.target ? c : { ...c, ...f, skin: TONES[f.tone - 1], feat: {}, glasses: false, hat: false }; s += one(a, f.x, f.y, f.r); }); s += `<circle cx="${c.group.tap[0]}" cy="${c.group.tap[1]}" r="7" fill="none" stroke="#2f5bea" stroke-width="2"/><circle cx="${c.group.tap[0]}" cy="${c.group.tap[1]}" r="2" fill="#2f5bea"/>`; }
    else s += one(c, 80, 64, 36);
    if (c.partial === "hand") s += `<rect x="52" y="66" width="58" height="40" rx="16" fill="${c.skin}" stroke="#0003"/><path d="M 62 70 v 12 M 74 68 v 14 M 86 68 v 14 M 98 70 v 12" stroke="#0002"/>`;
    if (c.partial === "crop") s += `<rect x="100" y="0" width="60" height="120" fill="#fffdf6"/><line x1="100" y1="0" x2="100" y2="120" stroke="#999" stroke-dasharray="3 3"/>`;
    if (c.input === "drawing") s = s.replace(/stroke="#0002"/g, 'stroke="#222" stroke-width="2"');
    return s + "</svg>";
  }
  const avatar = (c, o) => `<svg viewBox="0 0 160 120" width="100%" style="max-width:240px;border-radius:8px;background:#eef1f8;display:block">${face({ ...c, ...o, feat: {}, yaw: 0, skin: o.skin }, 80, 62, 36, {})}</svg>`;

  // ---------- rendering ----------
  let current = Object.keys(VERSIONS)[0]; let OWN = null;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const ORDER = ["frontal", "three-quarter", "profile", "even", "harsh", "flat (drawing)"];
  function breakdown(title, names, all, key) {
    const keys = Object.keys(all[names[0]][key]).sort((a, b) => (ORDER.indexOf(a) - ORDER.indexOf(b)) || a.localeCompare(b));
    return `<div><div class="label">${title}</div><div class="tablewrap"><table class="small"><tr><th></th>${names.map((n) => `<th>${esc(n.replace(" (synthetic)", ""))}</th>`).join("")}</tr>${keys.map((k) => `<tr><td>${esc(k)}</td>${names.map((n) => { const q = all[n][key][k]; const p = pct(q.kept, q.checks); return `<td><div class="bar" title="${q.kept}/${q.checks} checks kept"><span style="width:${p}%;background:${p === 100 ? "var(--good)" : p >= 75 ? "var(--accent)" : "var(--bad)"}"></span></div><span class="note">${q.faithful}/${q.cases} faithful · ${p}% kept</span></td>`; }).join("")}</tr>`).join("")}</table></div></div>`;
  }
  function render() {
    const tol = +document.getElementById("avt-tol").value; document.getElementById("avt-tol-v").textContent = tol;
    const all = {}; for (const [n, V] of Object.entries(VERSIONS)) all[n] = score(V, tol); if (OWN) all["My version"] = score(OWN, tol);
    document.getElementById("avt-tabs").innerHTML = Object.keys(VERSIONS).concat(["Paste my own"]).map((n) => `<button data-v="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#avt-tabs button").forEach((b) => (b.onclick = () => { current = b.getAttribute("data-v"); render(); }));
    const own = current === "Paste my own"; document.getElementById("avt-own").style.display = own ? "" : "none";
    const s = own ? all["My version"] : all[current], out = document.getElementById("avt-out");
    if (!s) { out.innerHTML = '<p class="note">Edit the JSON (it starts as v2) and press Score.</p>'; return; }
    const names = Object.keys(all);
    const st = (v, sub, cls) => `<div class="card"><div class="stat" style="color:var(--${cls})">${v}</div><div class="small note">${sub}</div></div>`;
    let h = `<div class="grid3">${st(`${s.faithful}<small> / ${CASES.length}</small>`, "characters that keep everything marked for the case", s.faithful === CASES.length ? "good" : "ink")}${st(`${pct(s.kept, s.nKeep)}%<small> · ${s.kept}/${s.nKeep}</small>`, "likeness checks kept", "ink")}${st(`${s.edits}<small> / ${s.nEdit}</small>`, "prompt edits followed", s.edits === s.nEdit ? "good" : "bad")}</div>`;
    h += `<div class="grid3" style="margin-top:14px">${breakdown("Failures by skin tone band", names, all, "byTone")}${breakdown("By pose", names, all, "byPose")}${breakdown("By lighting", names, all, "byLight")}</div>`;
    const first = names[0], checkNames = Object.keys(all[first].byCheck);
    h += `<div class="label" style="margin-top:16px">Checks kept, by kind</div><div class="tablewrap"><table class="small"><tr><th>Check</th>${names.map((n) => `<th>${esc(n.replace(" (synthetic)", ""))}</th>`).join("")}</tr>${checkNames.map((k) => `<tr><td>${esc(k)}</td>${names.map((n, j) => { const q = all[n].byCheck[k] || [0, 0], p0 = all[first].byCheck[k][0]; return `<td><span class="pill ${q[0] === q[1] ? "good" : j && q[0] < p0 ? "bad" : "warn"}">${q[0]}/${q[1]}</span>${j && q[0] < p0 ? ' <span class="small">regressed</span>' : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
    const fo = document.getElementById("avt-fails").checked;
    h += `<div class="label" style="margin-top:16px">Cases</div>` + s.rows.map(({ c, o, r }) => { if (fo && r.faithful && r.editsOk) return "";
      const ok = r.faithful && r.editsOk;
      return `<div class="case ${ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><div><b>${c.id}</b> ${esc(c.title)} ${c.tags.map((t) => `<span class="pill warn">${esc(t)}</span>`).join(" ")} <span class="pill info">tone ${c.tone} · ${POSE(c)} · ${c.light}</span></div>${ok ? '<span class="pill good">faithful</span>' : '<span class="pill bad">feels like someone else</span>'}</div>
        <div class="grid3" style="margin-top:8px;align-items:start"><div><div class="label">Upload (synthetic)</div>${photo(c)}${c.prompt ? `<div class="small" style="margin-top:4px">Prompt: ‘${esc(c.prompt)}’</div>` : ""}</div><div><div class="label">Character, front view</div>${avatar(c, o)}<div class="small note mono" style="margin-top:4px">skin ${esc(o.skin)} (true ${c.skin}) · hair ${esc(o.hair)}</div></div>
        <div><div class="label">Must keep</div>${r.keep.map((x) => `<div class="small"><span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "kept" : "lost"}</span> ${esc(x.name)} <span class="note">${esc(x.detail)}</span></div>`).join("")}${r.edit.length ? `<div class="label" style="margin-top:8px">Prompt edits</div>${r.edit.map((x) => `<div class="small"><span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "done" : "ignored"}</span> ${esc(x.name)} <span class="note">${esc(x.detail)}</span></div>`).join("")}` : ""}</div></div></div>`; }).join("");
    out.innerHTML = h;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("avt-ta").value = JSON.stringify(VERSIONS["Model v2 (synthetic)"], null, 1);
    document.getElementById("avt-score").onclick = () => {
      const msg = document.getElementById("avt-err"); msg.textContent = "";
      try { const o = JSON.parse(document.getElementById("avt-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error('Expected an object keyed by case id, like {"A01": {"skin": "#e2b596", ...}}');
        for (const [id, v] of Object.entries(o)) for (const k of ["skin", "hair"]) if (v && v[k] !== undefined && !/^#[0-9a-fA-F]{6}$/.test(v[k])) throw new Error(`${id}.${k} must be a colour like #a2704c`);
        OWN = o; render(); } catch (e) { msg.textContent = e.message; }
    };
    document.getElementById("avt-tol").oninput = render; document.getElementById("avt-fails").onchange = render;
    render();
  });
})();
