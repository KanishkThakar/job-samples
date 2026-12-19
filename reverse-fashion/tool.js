/* Garment defect grading test set (demo). Fourteen synthetic garments drawn as line images (front and back), with
   traps planted on purpose: a print that looks like stains, distressed knees, a hole hidden by a fold, bouclé texture
   next to real pilling, a crumpled shirt whose back was not captured, a style the model has not seen, and clean
   garments. Each garment has hand-marked defects (type, size, side, position) and a fraction computed from simple
   sorting rules. The scorer matches any model build's defects to the gold marks and reports recall and precision per
   type, size and location error, and garments sent to the wrong fraction. All garments, rules and builds are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Defect types used in this demo (an invented subset) and their base points.
  const TYPES = { stain: { base: 2, label: "stain" }, hole: { base: 3, label: "hole" }, tear: { base: 4, label: "tear" }, pilling: { base: 1, label: "pilling" }, fading: { base: 1, label: "fading" }, seam: { base: 2, label: "open seam" } };
  // Flat-lay templates in cm. Zones: [name, x0, y0, x1, y1, sensitivity on the front]; first match wins. The back counts at most 1.
  const TPL = {
    top: { w: 56, h: 70, zones: [["collar", 18, 0, 38, 7, 2], ["sleeve", 0, 0, 10, 42, 1], ["sleeve", 46, 0, 56, 42, 1], ["hem", 0, 60, 56, 70, 0.5], ["chest", 10, 7, 46, 30, 2], ["body", 10, 30, 46, 60, 1]] },
    bottom: { w: 50, h: 100, zones: [["waistband", 0, 0, 50, 6, 1], ["thigh", 0, 6, 50, 45, 1.5], ["knee", 0, 45, 50, 70, 1], ["lower leg", 0, 70, 50, 90, 1], ["hem", 0, 90, 50, 100, 0.5]] },
  };
  const SHAPES = {
    tee: { tpl: "top", d: "M18,0 Q28,7 38,0 L46,2 L56,14 L49,21 L46,17 L46,70 L10,70 L10,17 L7,21 L0,14 L10,2 Z" },
    long: { tpl: "top", d: "M18,0 Q28,7 38,0 L46,2 L56,40 L49,42 L46,20 L46,70 L10,70 L10,20 L7,42 L0,40 L10,2 Z" },
    vest: { tpl: "top", d: "M15,0 Q28,9 41,0 L45,0 L45,70 L11,70 L11,0 Z" },
    jeans: { tpl: "bottom", d: "M2,0 L48,0 L50,100 L29,100 L25,32 L21,100 L0,100 Z" },
  };
  const FRACTIONS = ["Recommerce A", "Recommerce B", "Reuse wholesale", "Recycling"]; // best to worst
  const MANUAL = "Manual check";
  const TOL = 8; // cm: a predicted defect matches a gold one of the same type and side within this distance
  const MAXCOUNT = 3; // more defects than this cannot go to recommerce

  const D = (type, side, x, y, size) => ({ type, side, x, y, size });
  const GARMENTS = [
    { id: "LS-9001", name: "Crew-neck tee", fabric: "cotton jersey", col: "#f1efe8", shape: "tee", look: "plain", cover: 0.97, trap: "clean garment", defects: [] },
    { id: "LS-9002", name: "Blouse with ink-blot print", fabric: "viscose", col: "#efe6d2", shape: "long", look: "blots", cover: 0.95, trap: "print that looks like stains", defects: [] },
    { id: "LS-9003", name: "Straight jeans, distressed knees", fabric: "denim", col: "#5b7fa8", shape: "jeans", look: "distressed", cover: 0.96, trap: "intentional distressing", defects: [] },
    { id: "LS-9004", name: "Straight jeans", fabric: "denim", col: "#4a6b96", shape: "jeans", look: "plain", cover: 0.96, trap: "real tear where distressing usually sits", defects: [D("tear", "front", 13, 56, 35)] },
    { id: "LS-9005", name: "Hoodie", fabric: "cotton fleece", col: "#9a9ea4", shape: "long", look: "fold", cover: 0.9, trap: "hole hidden by a fold", defects: [D("hole", "front", 44, 47, 8)] },
    { id: "LS-9006", name: "Bouclé jumper", fabric: "bouclé knit", col: "#d9cbb0", shape: "long", look: "boucle", cover: 0.95, trap: "nubby texture that is not pilling", defects: [] },
    { id: "LS-9007", name: "Crew jumper", fabric: "acrylic knit", col: "#2f3d5c", shape: "long", look: "plain", cover: 0.95, trap: "real pilling", defects: [D("pilling", "front", 26, 44, 80), D("pilling", "front", 50, 30, 60)] },
    { id: "LS-9008", name: "Striped shirt, landed crumpled", fabric: "cotton poplin", col: "#dfe8f3", shape: "long", look: "crumpled", cover: 0.55, trap: "crumpled, back mostly not captured", defects: [D("stain", "back", 30, 40, 20)] },
    { id: "LS-9009", name: "Tabard vest", fabric: "wool felt", col: "#6b7444", shape: "vest", look: "plain", cover: 0.94, trap: "style absent from training", defects: [D("tear", "front", 20, 66, 50), D("stain", "front", 34, 18, 8)] },
    { id: "LS-9010", name: "Crew-neck tee", fabric: "cotton jersey", col: "#24252a", shape: "tee", look: "plain", cover: 0.97, trap: "small stain on the chest (boundary)", defects: [D("stain", "front", 22, 16, 8)] },
    { id: "LS-9011", name: "Cardigan", fabric: "merino knit", col: "#7a2236", shape: "long", look: "buttons", cover: 0.95, trap: "two small defects that add up", defects: [D("hole", "front", 52, 39, 4), D("fading", "front", 28, 65, 50)] },
    { id: "LS-9012", name: "Chinos", fabric: "cotton twill", col: "#c2ae84", shape: "jeans", look: "plain", cover: 0.96, trap: "heavy wear", defects: [D("stain", "front", 36, 20, 30), D("hole", "front", 14, 58, 15), D("seam", "back", 12, 96, 60), D("fading", "front", 15, 25, 100)] },
    { id: "LS-9013", name: "Polo shirt", fabric: "cotton piqué", col: "#3f7a5a", shape: "tee", look: "plain", cover: 0.97, trap: "clean garment", defects: [] },
    { id: "LS-9014", name: "Sweatshirt", fabric: "cotton fleece", col: "#b3302e", shape: "long", look: "plain", cover: 0.95, trap: "two large defects", defects: [D("stain", "front", 30, 20, 45), D("hole", "back", 24, 45, 20)] },
  ];
  const G = Object.fromEntries(GARMENTS.map((g) => [g.id, g]));

  // Two synthetic model builds. Build 2 learns to ignore print and distressing (and so misses a real knee tear),
  // finds the folded hole, reads the bouclé right, and flags the crumpled shirt for a manual check.
  const R = (cover, defects) => ({ coverage: cover, defects });
  const RELEASES = {
    "Build 1 (synthetic)": {
      "LS-9001": R(0.96, []), "LS-9002": R(0.95, [D("stain", "front", 20, 14, 18), D("stain", "front", 36, 24, 14)]),
      "LS-9003": R(0.95, [D("tear", "front", 12, 55, 40), D("tear", "front", 38, 55, 40)]), "LS-9004": R(0.96, [D("tear", "front", 14, 57, 30)]),
      "LS-9005": R(0.9, []), "LS-9006": R(0.95, [D("pilling", "front", 28, 40, 90)]), "LS-9007": R(0.94, [D("pilling", "front", 25, 45, 70)]),
      "LS-9008": R(0.85, []), "LS-9009": R(0.93, [D("stain", "front", 30, 12, 10)]), "LS-9010": R(0.97, [D("stain", "front", 23, 17, 10)]),
      "LS-9011": R(0.95, [D("hole", "front", 51, 40, 5)]), "LS-9012": R(0.95, [D("stain", "front", 35, 21, 28), D("hole", "front", 15, 57, 12), D("seam", "back", 11, 95, 55)]),
      "LS-9013": R(0.97, []), "LS-9014": R(0.95, [D("stain", "front", 31, 19, 50), D("hole", "back", 25, 46, 18)]),
    },
    "Build 2 (synthetic)": {
      "LS-9001": R(0.96, []), "LS-9002": R(0.95, []), "LS-9003": R(0.95, []), "LS-9004": R(0.96, []),
      "LS-9005": R(0.9, [D("hole", "front", 44, 48, 9)]), "LS-9006": R(0.95, []), "LS-9007": R(0.95, [D("pilling", "front", 26, 44, 75), D("pilling", "front", 50, 31, 55)]),
      "LS-9008": R(0.6, []), "LS-9009": R(0.94, [D("tear", "front", 22, 60, 45), D("stain", "front", 33, 17, 8)]), "LS-9010": R(0.97, [D("stain", "front", 22, 16, 9)]),
      "LS-9011": R(0.95, [D("hole", "front", 52, 39, 4)]), "LS-9012": R(0.96, [D("stain", "front", 35, 21, 28), D("hole", "front", 15, 57, 14), D("seam", "back", 11, 95, 58), D("fading", "front", 16, 26, 90)]),
      "LS-9013": R(0.97, []), "LS-9014": R(0.95, [D("stain", "front", 31, 19, 48), D("hole", "back", 25, 46, 19)]),
    },
  };

  const zoneOf = (tplKey, x, y) => { for (const z of TPL[tplKey].zones) if (x >= z[1] && x < z[3] && y >= z[2] && y < z[4]) return z; return ["outside", 0, 0, 0, 0, 1]; };
  const sizeF = (mm) => (mm <= 10 ? 1 : mm <= 40 ? 2 : 3);
  function points(g, d) { const z = zoneOf(SHAPES[g.shape].tpl, d.x, d.y); const sens = d.side === "back" ? Math.min(z[5], 1) : z[5]; return TYPES[d.type].base * sizeF(d.size) * sens; }
  function fraction(g, cover, defects, rules) {
    if (!(cover >= rules.cover)) return { f: MANUAL, pts: null };
    const pts = defects.reduce((a, d) => a + points(g, d), 0);
    let i = pts === 0 ? 0 : pts <= rules.b ? 1 : pts <= rules.r ? 2 : 3;
    if (defects.length > MAXCOUNT && i < 2) i = 2;
    return { f: FRACTIONS[i], pts };
  }
  const rank = (f) => (f === MANUAL ? -1 : FRACTIONS.indexOf(f));

  function validate(rel) {
    if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected a JSON object keyed by garment id");
    for (const [id, o] of Object.entries(rel)) {
      if (!G[id]) throw new Error(`unknown garment id ${id}`);
      if (!o || typeof o.coverage !== "number" || !Array.isArray(o.defects)) throw new Error(`${id}: needs a numeric "coverage" and a "defects" array`);
      for (const d of o.defects) if (!d || !TYPES[d.type] || !["front", "back"].includes(d.side) || [d.x, d.y, d.size].some((v) => typeof v !== "number" || !isFinite(v))) throw new Error(`${id}: each defect needs type (${Object.keys(TYPES).join(", ")}), side (front or back) and numeric x, y, size`);
    }
  }

  // Greedy one-to-one matching of predicted to gold defects: same type, same side, closest first, within TOL cm.
  function match(gold, pred) {
    const pairs = [];
    gold.forEach((g, i) => pred.forEach((p, j) => { if (g.type === p.type && g.side === p.side) { const dist = Math.hypot(g.x - p.x, g.y - p.y); if (dist <= TOL) pairs.push([dist, i, j]); } }));
    pairs.sort((a, b) => a[0] - b[0]);
    const gi = new Set(), pj = new Set(), m = [];
    for (const [dist, i, j] of pairs) { if (gi.has(i) || pj.has(j)) continue; gi.add(i); pj.add(j); m.push({ g: gold[i], p: pred[j], dist, sizeErr: Math.abs(gold[i].size - pred[j].size) }); }
    return { m, miss: gold.filter((_, i) => !gi.has(i)), extra: pred.filter((_, j) => !pj.has(j)) };
  }

  function score(rel, rules) {
    const per = {}; Object.keys(TYPES).forEach((t) => (per[t] = { gold: 0, tp: 0, fn: 0, fp: 0 }));
    const rows = []; let sizeSum = 0, locSum = 0, nMatch = 0;
    for (const g of GARMENTS) {
      const out = rel[g.id] || { coverage: 0, defects: [], absent: true };
      const gf = fraction(g, g.cover, g.defects, rules), pf = fraction(g, out.coverage, out.defects, rules);
      const scoredDefects = gf.f !== MANUAL; // a garment whose gold route is a manual check is scored on routing only
      const mt = match(g.defects, out.defects);
      if (scoredDefects) {
        g.defects.forEach((d) => per[d.type].gold++);
        mt.m.forEach((x) => { per[x.g.type].tp++; sizeSum += x.sizeErr; locSum += x.dist; nMatch++; });
        mt.miss.forEach((d) => per[d.type].fn++); mt.extra.forEach((d) => per[d.type].fp++);
      }
      const gr = rank(gf.f), pr = rank(pf.f);
      const dir = gf.f === pf.f ? "ok" : gf.f === MANUAL ? "missed manual check" : pf.f === MANUAL ? "needless manual check" : pr < gr ? "damaged sent up" : "reusable sent down";
      rows.push({ g, out, gf, pf, mt, dir, scoredDefects });
    }
    const tot = Object.values(per).reduce((a, p) => ({ gold: a.gold + p.gold, tp: a.tp + p.tp, fn: a.fn + p.fn, fp: a.fp + p.fp }), { gold: 0, tp: 0, fn: 0, fp: 0 });
    return { rows, per, tot, sizeErr: nMatch ? sizeSum / nMatch : null, locErr: nMatch ? locSum / nMatch : null, nMatch,
      right: rows.filter((r) => r.dir === "ok").length, up: rows.filter((r) => r.dir === "damaged sent up").length, down: rows.filter((r) => r.dir === "reusable sent down").length,
      manual: rows.filter((r) => r.dir === "missed manual check" || r.dir === "needless manual check").length };
  }

  // ---------- drawing ----------
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  function drawDefect(g, d) {
    const dark = lum(g.col) < 0.45, r = Math.max(d.size / 20, 0.35);
    if (d.type === "stain") return `<ellipse cx="${d.x}" cy="${d.y}" rx="${r * 1.15}" ry="${r * 0.8}" fill="${dark ? "#c9b98f" : "#7a5a2e"}" opacity=".6"/>`;
    if (d.type === "hole") return `<circle cx="${d.x}" cy="${d.y}" r="${r}" fill="#fbfaf7" stroke="#222" stroke-width=".25"/>`;
    if (d.type === "tear") { const L = d.size / 10, n = 6; let p = ""; for (let i = 0; i <= n; i++) p += `${(d.x - L / 2 + (L * i) / n).toFixed(2)},${(d.y + (i % 2 ? 0.6 : -0.6)).toFixed(2)} `; return `<polyline points="${p}" fill="none" stroke="#111" stroke-width=".45"/>`; }
    if (d.type === "pilling") { const q = rng(d.x * 100 + d.y); let s = ""; for (let i = 0; i < 40; i++) { const a = q() * 6.283, rr = Math.sqrt(q()) * r; s += `<circle cx="${(d.x + rr * Math.cos(a)).toFixed(2)}" cy="${(d.y + rr * Math.sin(a)).toFixed(2)}" r=".3" fill="${dark ? "#8b95ad" : "#6d6a63"}"/>`; } return s; }
    if (d.type === "fading") return `<ellipse cx="${d.x}" cy="${d.y}" rx="${r * 1.3}" ry="${r * 0.7}" fill="#fff" opacity=".35"/>`;
    if (d.type === "seam") { const L = d.size / 10; return `<line x1="${d.x - L / 2}" y1="${d.y}" x2="${d.x + L / 2}" y2="${d.y}" stroke="#111" stroke-width=".4" stroke-dasharray=".8 .6"/>`; }
    return "";
  }
  function drawLook(g, side) {
    const q = rng(parseInt(g.id.slice(3), 10) + (side === "back" ? 7 : 0)); let s = "";
    if (g.look === "blots") (side === "front" ? [[20, 14], [36, 24], [16, 40], [32, 50], [40, 36]] : [[22, 20], [34, 44]]).forEach(([x, y]) => (s += `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="1.1" fill="#6b4a3a" opacity=".75"/>`));
    if (g.look === "distressed" && side === "front") [[12, 55], [38, 55]].forEach(([x, y]) => { for (let i = 0; i < 5; i++) s += `<line x1="${x - 3 + q()}" y1="${y - 2 + i}" x2="${x + 3 - q()}" y2="${y - 2 + i}" stroke="#f4f1ea" stroke-width=".35"/>`; });
    if (g.look === "boucle") for (let x = 1; x < 56; x += 2.6) for (let y = 1; y < 70; y += 2.6) s += `<circle cx="${(x + q()).toFixed(2)}" cy="${(y + q()).toFixed(2)}" r=".45" fill="none" stroke="#b7a684" stroke-width=".25"/>`;
    if (g.look === "crumpled") { for (let x = 2; x < 56; x += 3) s += `<line x1="${x}" y1="0" x2="${x}" y2="70" stroke="#7d9cc4" stroke-width=".35"/>`; for (let i = 0; i < 5; i++) s += `<path d="M${4 + q() * 40},${8 + i * 12} q8,${-3 + q() * 6} 16,${q() * 4}" stroke="#8892a0" stroke-width=".3" fill="none"/>`; }
    if (g.look === "buttons" && side === "front") for (let y = 10; y < 66; y += 9) s += `<circle cx="28" cy="${y}" r=".7" fill="#e6d7b5"/>`;
    return s;
  }
  function svg(g, side, marks, wpx) {
    const sh = SHAPES[g.shape], T = TPL[sh.tpl], cid = `rvf-c-${g.id}-${side}-${marks ? "m" : "t"}`;
    let body = `<path d="${sh.d}" fill="${g.col}"/>` + drawLook(g, side) + g.defects.filter((d) => d.side === side).map((d) => drawDefect(g, d)).join("");
    if (g.look === "fold" && side === "front") body += `<path d="M37,33 L46,31 L46,62 L36,60 Z" fill="#7c8086"/><line x1="37" y1="33" x2="36" y2="60" stroke="#555" stroke-width=".35" stroke-dasharray="1 .7"/>`;
    if (g.look === "crumpled") body += side === "back" ? `<rect x="0" y="0" width="56" height="70" fill="#cfd2d6" opacity=".93"/>` : `<path d="M0,48 L56,40 L56,70 L0,70 Z" fill="#cfd2d6" opacity=".93"/>`;
    let ov = "";
    if (marks) {
      const mt = marks.mt;
      mt.m.filter((x) => x.g.side === side).forEach((x) => (ov += `<circle cx="${x.g.x}" cy="${x.g.y}" r="${Math.max(x.g.size / 20 + 1.2, 2)}" fill="none" stroke="#1f8a4c" stroke-width=".5"/><circle cx="${x.p.x}" cy="${x.p.y}" r=".6" fill="#2f5fd0"/>`));
      mt.miss.filter((d) => d.side === side).forEach((d) => (ov += `<circle cx="${d.x}" cy="${d.y}" r="${Math.max(d.size / 20 + 1.2, 2)}" fill="none" stroke="#c0392b" stroke-width=".55" stroke-dasharray="1 .6"/>`));
      mt.extra.filter((d) => d.side === side).forEach((d) => (ov += `<path d="M${d.x - 1.6},${d.y - 1.6} L${d.x + 1.6},${d.y + 1.6} M${d.x - 1.6},${d.y + 1.6} L${d.x + 1.6},${d.y - 1.6}" stroke="#d97a00" stroke-width=".6"/>`));
    }
    const pad = 3, h = Math.round((wpx * (T.h + 2 * pad)) / (T.w + 2 * pad));
    return `<svg viewBox="${-pad} ${-pad} ${T.w + 2 * pad} ${T.h + 2 * pad}" width="${wpx}" height="${h}" role="img" aria-label="${esc(g.name)}, ${side}"><defs><clipPath id="${cid}"><path d="${sh.d}"/></clipPath></defs><g clip-path="url(#${cid})">${body}</g><path d="${sh.d}" fill="none" stroke="#333" stroke-width=".35"/>${ov}${g.look === "crumpled" && side === "back" ? `<text x="${T.w / 2}" y="${T.h / 2}" font-size="4" text-anchor="middle" fill="#555">not captured</text>` : ""}</svg>`;
  }

  // ---------- UI ----------
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "n/a");
  const fpill = (f) => `<span class="pill ${f === FRACTIONS[0] ? "good" : f === MANUAL ? "info" : f === FRACTIONS[3] ? "bad" : "warn"}">${esc(f)}</span>`;
  const dirPill = (d) => (d === "ok" ? '<span class="pill good">right</span>' : `<span class="pill bad">${esc(d)}</span>`);
  const dtxt = (d) => `${TYPES[d.type].label} ${d.size} mm, ${d.side} (${d.x}, ${d.y})`;
  let cur, sel = "LS-9005", last = null, first = null;

  function rulesNow() { return { b: +document.getElementById("rvf-b").value, r: +document.getElementById("rvf-r").value, cover: +document.getElementById("rvf-c").value / 100 }; }
  function renderRules(rules) {
    document.getElementById("rvf-b-v").textContent = rules.b; document.getElementById("rvf-r-v").textContent = rules.r; document.getElementById("rvf-c-v").textContent = Math.round(rules.cover * 100);
    document.getElementById("rvf-rules").innerHTML = `<div class="small note">Points per defect = type base (${Object.values(TYPES).map((t) => `${t.label} ${t.base}`).join(", ")}) × size factor (≤10 mm: 1, ≤40 mm: 2, larger: 3) × zone sensitivity (chest and collar 2, thigh 1.5, hem 0.5, elsewhere 1; back side at most 1). Garment total 0: ${FRACTIONS[0]}; up to ${rules.b}: ${FRACTIONS[1]}; up to ${rules.r}: ${FRACTIONS[2]}; above: ${FRACTIONS[3]}. More than ${MAXCOUNT} defects cannot go to recommerce. Coverage under ${Math.round(rules.cover * 100)}%: ${MANUAL}. A predicted defect counts as found if type and side match and it lies within ${TOL} cm of the hand mark.</div>`;
  }
  function run() {
    const ta = document.getElementById("rvf-ta"), out = document.getElementById("rvf-out"), rules = rulesNow(); renderRules(rules);
    let rel; try { rel = JSON.parse(ta.value); validate(rel); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const s = score(rel, rules); last = s; first = score(RELEASES[Object.keys(RELEASES)[0]], rules);
    const regress = s.rows.filter((r, i) => r.dir !== "ok" && first.rows[i].dir === "ok");
    const card = (label, val, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad === undefined ? "" : ` style="color:${bad ? "var(--bad)" : "var(--good)"}"`}>${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    out.innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Right fraction", `${s.right}/${GARMENTS.length}`, `${s.manual} routing error${s.manual === 1 ? "" : "s"} around manual check`)}
      ${card("Damaged sent up", s.up, "to a better fraction than its defects allow", s.up > 0)}
      ${card("Reusable sent down", s.down, "to a worse fraction than it deserves", s.down > 0)}
      ${card("Defect recall", pct(s.tot.tp, s.tot.gold), `${s.tot.tp} of ${s.tot.gold} hand-marked defects found`)}
      ${card("Defect precision", pct(s.tot.tp, s.tot.tp + s.tot.fp), `${s.tot.fp} false alarm${s.tot.fp === 1 ? "" : "s"}`)}
      ${card("Size / location error", s.nMatch ? `${s.sizeErr.toFixed(1)} <small>mm</small> · ${s.locErr.toFixed(1)} <small>cm</small>` : "n/a", `mean over ${s.nMatch} matched defects`)}</div>
      ${regress.length ? `<div class="callout warn" style="margin-top:12px">Regression vs ${esc(Object.keys(RELEASES)[0])}: ${regress.map((r) => `<b>${r.g.id}</b> (${esc(r.g.trap)}) now goes to ${esc(r.pf.f)} instead of ${esc(r.gf.f)}`).join("; ")}.</div>` : ""}
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Defect type</th><th>Hand-marked</th><th>Found</th><th>Missed</th><th>False alarms</th><th>Recall</th><th>Precision</th></tr>
      ${Object.entries(s.per).map(([t, p]) => `<tr><td>${TYPES[t].label}</td><td>${p.gold}</td><td>${p.tp}</td><td>${p.fn}</td><td>${p.fp}</td><td>${pct(p.tp, p.gold)}</td><td>${pct(p.tp, p.tp + p.fp)}</td></tr>`).join("")}</table></div>
      <div class="small note" style="margin-top:6px">LS-9008 is scored on routing only: its back was not captured, so the right outcome is a manual check, not a defect list.</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Garment</th><th>Trap</th><th>Gold fraction</th><th>This build</th><th>Result</th><th>Defects</th></tr>
      ${s.rows.map((r) => `<tr data-id="${r.g.id}" style="cursor:pointer${r.g.id === sel ? ";background:var(--accent-soft)" : ""}"><td><span class="mono">${r.g.id}</span><div class="small note">${esc(r.g.name)}</div></td><td class="small">${esc(r.g.trap)}</td>
      <td>${fpill(r.gf.f)}<div class="small note">${r.gf.pts === null ? `coverage ${Math.round(r.g.cover * 100)}%` : r.gf.pts + " pts"}</div></td>
      <td>${fpill(r.pf.f)}<div class="small note">${r.out.absent ? "no output" : r.pf.pts === null ? `coverage ${Math.round(r.out.coverage * 100)}%` : r.pf.pts + " pts"}</div></td>
      <td>${dirPill(r.dir)}</td><td class="small">${r.scoredDefects ? `${r.mt.m.length} found${r.mt.miss.length ? `, <b>${r.mt.miss.length} missed</b>` : ""}${r.mt.extra.length ? `, <b>${r.mt.extra.length} false</b>` : ""}` : "routing only"}</td></tr>`).join("")}</table></div>`;
    [...out.querySelectorAll("tr[data-id]")].forEach((tr) => (tr.onclick = () => { sel = tr.getAttribute("data-id"); run(); }));
    renderLine(s); renderView(s);
  }
  function renderLine(s) {
    document.getElementById("rvf-line").innerHTML = s.rows.map((r) => `<button data-id="${r.g.id}" title="${esc(r.g.name)}" style="border:1px solid ${r.g.id === sel ? "var(--ink)" : "var(--line)"};background:#fff;border-radius:10px;padding:4px;cursor:pointer;flex:0 0 auto;text-align:center">${svg(r.g, "front", null, 54)}<div class="mono" style="font-size:10.5px">${r.g.id.slice(3)}</div><div style="height:4px;border-radius:2px;background:${r.dir === "ok" ? "var(--good)" : "var(--bad)"}"></div></button>`).join("");
    [...document.getElementById("rvf-line").querySelectorAll("button[data-id]")].forEach((b) => (b.onclick = () => { sel = b.getAttribute("data-id"); run(); }));
  }
  function renderView(s) {
    const r = s.rows.find((x) => x.g.id === sel); if (!r) return; const g = r.g;
    const list = (arr, f) => (arr.length ? arr.map(f).join("") : '<div class="small note">none</div>');
    document.getElementById("rvf-view").innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><div><b class="mono">${g.id}</b> · ${esc(g.name)} · <span class="small">${esc(g.fabric)}</span></div><div class="small">trap: <b>${esc(g.trap)}</b></div></div>
      <div class="grid2" style="margin-top:10px"><div style="text-align:center"><div class="label">Front</div>${svg(g, "front", r, 220)}</div><div style="text-align:center"><div class="label">Back</div>${svg(g, "back", r, 220)}</div></div>
      <div class="small note" style="margin:6px 0 10px"><span style="color:#1f8a4c">green ring</span>: hand mark found (blue dot is the prediction) · <span style="color:#c0392b">red dashed ring</span>: hand mark missed · <span style="color:#d97a00">orange cross</span>: false alarm. Coordinates are cm on the flat lay.</div>
      <div class="grid2"><div><div class="label">Hand-marked (gold) · ${fpill(r.gf.f)}</div>${list(g.defects, (d) => `<div class="small">${esc(dtxt(d))} · zone ${zoneOf(SHAPES[g.shape].tpl, d.x, d.y)[0]} · ${points(g, d)} pts</div>`)}</div>
      <div><div class="label">This build · ${fpill(r.pf.f)}</div>${r.out.absent ? '<div class="small note">no output for this garment</div>' : list(r.out.defects, (d) => { const m = r.mt.m.find((x) => x.p === d); return `<div class="small">${esc(dtxt(d))} · ${m ? `<span class="pill good">found</span> off by ${m.dist.toFixed(1)} cm, size ${m.sizeErr} mm` : '<span class="pill warn">false alarm</span>'}</div>`; })}
      <div class="small note">reported coverage ${Math.round(r.out.coverage * 100)}%</div></div></div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("rvf-tabs"), ta = document.getElementById("rvf-ta");
    cur = Object.keys(RELEASES)[0];
    const show = () => { tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show();
    ["rvf-b", "rvf-r", "rvf-c"].forEach((id) => (document.getElementById(id).oninput = run));
    document.getElementById("rvf-go").onclick = run;
    run();
  });
})();
