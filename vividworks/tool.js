/* Configuration rule test suite (demo). A synthetic modular shelving system with its product rules and price table,
   a generator that walks the option space (every combination, a pairwise suite, or a handful of setup clicks), and
   a checker that compares each configurator and pricing release with the rules and the price table: buildable but
   blocked, unbuildable but allowed, and quotes that disagree. Product, rules and prices are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- The product: Kelvarra modular shelving (synthetic) ----
  const OPT = { bays: [1, 2, 3, 4], width: [60, 80, 100], height: [180, 220, 260], depth: [30, 40], finish: ["oak", "white", "steel"], insert: ["none", "drawers", "glass", "desk"], wall: [false, true] };
  const KEYS = Object.keys(OPT);
  const LABEL = { bays: "Bays", width: "Bay width (cm)", height: "Height (cm)", depth: "Depth (cm)", finish: "Finish", insert: "Insert module", wall: "Wall fixing" };
  const FIN = { oak: "oak veneer", white: "white lacquer", steel: "black steel" }, INS = { none: "no insert", drawers: "drawer unit", glass: "glass doors", desk: "desk shelf" };
  const RULES = [
    ["T1", "A drawer unit in a 100 cm bay is made in oak veneer only", (c) => c.insert === "drawers" && c.width === 100 && c.finish !== "oak"],
    ["T2", "Glass doors need 40 cm depth", (c) => c.insert === "glass" && c.depth !== 40],
    ["T3", "A desk shelf needs 40 cm depth", (c) => c.insert === "desk" && c.depth !== 40],
    ["T4", "A 260 cm run must be fixed to the wall", (c) => c.height === 260 && !c.wall],
    ["T5", "The wall rail takes at most 320 cm of bays", (c) => c.bays * c.width > 320],
    ["T6", "Black steel frames are made up to 220 cm high", (c) => c.finish === "steel" && c.height > 220],
  ];
  const BASE = { 60: { 180: 149, 220: 179, 260: 209 }, 80: { 180: 169, 220: 199, 260: 235 }, 100: { 180: 189, 220: 225, 260: 265 } };
  const DEPTH40 = 0.12, FINISH = { oak: 0, white: 0.15, steel: 0.22 }, WHITE100 = 35, WALLKIT = 25;
  const INSERT = { none: { 60: 0, 80: 0, 100: 0 }, drawers: { 60: 139, 80: 159, 100: 189 }, glass: { 60: 189, 80: 210, 100: 240 }, desk: { 60: 79, 80: 95, 100: 115 } };
  const r2 = (x) => Math.round(x * 100) / 100;
  // Price table, written out as order lines (a small bill of materials). The checker uses this as the truth.
  function bom(c, P = {}) {
    const bay = r2(BASE[c.width][c.height] * (1 + (c.depth === 40 ? DEPTH40 : 0)) * (1 + FINISH[c.finish]) + (c.finish === "white" && c.width === 100 && !P.noWhite100 ? WHITE100 : 0));
    const lines = [[`ZQ-KV-${c.width}-${c.height}-D${c.depth}-${c.finish.slice(0, 2).toUpperCase()}`, `Bay frame and shelves, ${c.width}×${c.height}×${c.depth} cm, ${FIN[c.finish]}`, c.bays, bay]];
    if (c.insert !== "none") lines.push([`ZQ-KV-${c.insert.slice(0, 3).toUpperCase()}-${c.width}`, `${INS[c.insert]}, ${c.width} cm`, 1, P.glass100As80 && c.insert === "glass" && c.width === 100 ? INSERT.glass[80] : INSERT[c.insert][c.width]]);
    if (c.wall) lines.push(["ZQ-KV-WALL", "Wall fixing kit", c.bays, WALLKIT]);
    return { lines, total: r2(lines.reduce((a, l) => a + l[2] * l[3], 0)) };
  }
  const truthValid = (c) => RULES.filter(([, , bad]) => bad(c)).map(([id]) => id);

  // ---- Two configurator and pricing releases with their own (buggy) rule code ----
  const RELEASES = {
    "Release 1": {
      note: "rule T5 written as a strict limit, drawers at 100 cm blocked for every finish, the 260 cm wall-fixing rule missing, white-at-100 surcharge missing from the price list",
      valid: (c) => !(c.insert === "drawers" && c.width === 100) && !(c.insert === "glass" && c.depth !== 40) && !(c.insert === "desk" && c.depth !== 40) && c.bays * c.width < 320 && !(c.finish === "steel" && c.height > 220),
      price: (c) => bom(c, { noWhite100: true }),
    },
    "Release 2": {
      note: "oak drawers at 100 cm opened up by deleting the drawer rule, other rules fixed, glass doors at 100 cm priced from the 80 cm row",
      valid: (c) => !(c.insert === "glass" && c.depth !== 40) && !(c.insert === "desk" && c.depth !== 40) && !(c.height === 260 && !c.wall) && c.bays * c.width <= 320 && !(c.finish === "steel" && c.height > 220),
      price: (c) => bom(c, { glass100As80: true }),
    },
  };

  // ---- Generators: every combination, a greedy pairwise suite, and the configurations clicked during setup ----
  function allCombos() { let out = [{}]; for (const k of KEYS) out = out.flatMap((c) => OPT[k].map((v) => ({ ...c, [k]: v }))); return out; }
  const ALL = allCombos();
  function pairwise(seed) {
    const r = rng(seed), pool = ALL.slice(); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const key = (c, i, j) => `${KEYS[i]}=${c[KEYS[i]]}|${KEYS[j]}=${c[KEYS[j]]}`;
    const need = new Set(); for (let i = 0; i < KEYS.length; i++) for (let j = i + 1; j < KEYS.length; j++) for (const a of OPT[KEYS[i]]) for (const b of OPT[KEYS[j]]) need.add(`${KEYS[i]}=${a}|${KEYS[j]}=${b}`);
    const suite = [];
    while (need.size) {
      let best = null, bestN = 0;
      for (const c of pool) { let n = 0; for (let i = 0; i < KEYS.length; i++) for (let j = i + 1; j < KEYS.length; j++) if (need.has(key(c, i, j))) n++; if (n > bestN) { best = c; bestN = n; } }
      suite.push(best); for (let i = 0; i < KEYS.length; i++) for (let j = i + 1; j < KEYS.length; j++) need.delete(key(best, i, j));
    }
    return suite;
  }
  const C = (bays, width, height, depth, finish, insert, wall) => ({ bays, width, height, depth, finish, insert, wall });
  const SETUP = [C(2, 80, 220, 30, "oak", "none", false), C(3, 80, 180, 40, "white", "glass", false), C(1, 60, 180, 30, "oak", "drawers", false), C(2, 100, 220, 40, "oak", "desk", true),
    C(3, 60, 220, 30, "steel", "none", true), C(4, 60, 180, 30, "oak", "none", false), C(2, 80, 260, 40, "oak", "glass", true), C(2, 60, 220, 40, "white", "desk", false),
    C(3, 100, 180, 30, "oak", "none", false), C(1, 80, 220, 30, "steel", "drawers", true)];
  const SUITES = { "Every combination": ALL, "Pairwise suite": pairwise(7), "Setup clicks": SETUP };

  // ---- Checker ----
  const sig = (c) => `${c.bays}×${c.width} · h${c.height} · d${c.depth} · ${FIN[c.finish]} · ${INS[c.insert]} · ${c.wall ? "wall-fixed" : "free-standing"}`;
  function check(rel, suite) {
    const R = RELEASES[rel]; const out = { n: suite.length, valid: 0, blocked: [], allowed: [], quote: [] };
    for (const c of suite) {
      const broken = truthValid(c), ok = !broken.length, says = R.valid(c);
      if (ok) out.valid++;
      if (ok && !says) out.blocked.push({ c, cause: blockedCause(c) });
      else if (!ok && says) out.allowed.push({ c, cause: broken.map((id) => `${id}: ${RULES.find((x) => x[0] === id)[1]}`).join("; ") });
      else if (ok && says) { const tb = bom(c), qb = R.price(c), want = tb.total, got = qb.total; if (Math.abs(want - got) > 0.005) out.quote.push({ c, want, got, cause: quoteCause(tb, qb) }); }
    }
    return out;
  }
  // Group failures by the smallest set of options that explains them, so one bug shows up as one line.
  function blockedCause(c) { if (c.bays * c.width === 320) return "run of exactly 320 cm"; if (c.insert === "drawers" && c.width === 100) return "oak drawer unit at 100 cm"; return "other"; }
  // Quote failures are grouped by the order line whose unit price differs (bay lines by width and finish only).
  function quoteCause(tb, qb) {
    const out = [];
    tb.lines.forEach((l, i) => { const q = qb.lines[i]; if (!q || q[0] !== l[0] || Math.abs(q[3] - l[3]) > 0.005 || q[2] !== l[2]) { const m = l[0].match(/^ZQ-KV-(\d+)-\d+-D\d+-(\w+)$/); out.push(m ? `bay frame line, ${m[1]} cm, ${FIN[Object.keys(FIN).find((f) => f.slice(0, 2).toUpperCase() === m[2])]}` : `${l[1]} line: price table ${l[3]}, quoted ${q ? q[3] : "nothing"}`); } });
    if (qb.lines.length > tb.lines.length) out.push("extra order line");
    return out.join("; ") || "total differs";
  }
  const group = (xs) => { const g = {}; xs.forEach((x) => { (g[x.cause] = g[x.cause] || []).push(x); }); return g; };

  const $ = (id) => document.getElementById(id);
  function renderSuite() {
    const sname = $("vvw-suite").value, suite = SUITES[sname];
    const res = Object.keys(RELEASES).map((n) => [n, check(n, suite)]);
    const cell = (xs) => xs.length ? `<span class="pill bad">${xs.length}</span>` : '<span class="pill good">0</span>';
    $("vvw-sum").innerHTML = `<div class="note small" style="margin-bottom:8px">${suite.length} configurations in this suite, ${res[0][1].valid} of them buildable under the product rules.</div><div class="tablewrap"><table><tr><th>Release</th><th>Buildable but blocked</th><th>Unbuildable but allowed</th><th>Quote disagrees with the price table</th><th>What changed in it (planted)</th></tr>${res.map(([n, r]) => `<tr><td><b>${n}</b></td><td>${cell(r.blocked)}</td><td>${cell(r.allowed)}</td><td>${cell(r.quote)}</td><td class="small note">${esc(RELEASES[n].note)}</td></tr>`).join("")}</table></div>`;
    $("vvw-detail").innerHTML = res.map(([n, r]) => {
      const sect = (title, xs) => { const g = group(xs); return Object.keys(g).length ? `<div class="small" style="margin-top:6px"><b>${title}</b>${Object.entries(g).map(([k, v]) => `<div class="case fail" style="margin:6px 0"><div><b>${esc(k)}</b> <span class="note">· ${v.length} configuration${v.length === 1 ? "" : "s"}</span></div><div class="meta">e.g. ${esc(sig(v[0].c))}${v[0].want !== undefined ? ` · price table ${v[0].want.toFixed(2)}, quoted ${v[0].got.toFixed(2)}` : ""}</div></div>`).join("")}</div>` : ""; };
      const body = sect("Buildable but blocked", r.blocked) + sect("Unbuildable but allowed (rule broken)", r.allowed) + sect("Quote disagrees", r.quote);
      return `<div class="card"><div class="label">${n}</div>${body || '<div class="small"><span class="pill good">nothing found</span> by this suite</div>'}</div>`;
    }).join("");
  }
  function renderOne() {
    const c = {}; KEYS.forEach((k) => { const v = $("vvw-o-" + k).value; c[k] = k === "finish" || k === "insert" ? v : k === "wall" ? v === "true" : +v; });
    const broken = truthValid(c), b = bom(c);
    const rows = Object.entries(RELEASES).map(([n, R]) => { const v = R.valid(c), p = v ? R.price(c).total : null; const okV = v === !broken.length, okP = !v || !!broken.length || Math.abs(p - b.total) < 0.005;
      return `<tr><td>${n}</td><td>${v ? "allows it" : "blocks it"} ${okV ? '<span class="pill good">right</span>' : `<span class="pill bad">${broken.length ? "unbuildable but allowed" : "buildable but blocked"}</span>`}</td><td class="mono">${p === null ? "" : p.toFixed(2)} ${p === null || broken.length ? "" : okP ? '<span class="pill good">matches</span>' : `<span class="pill bad">${r2(p - b.total) > 0 ? "+" : ""}${r2(p - b.total)}</span>`}</td></tr>`; }).join("");
    $("vvw-one").innerHTML = `<div class="grid2"><div><div class="label">Product rules</div>${broken.length ? broken.map((id) => `<div class="small"><span class="pill bad">${id}</span> ${esc(RULES.find((x) => x[0] === id)[1])}</div>`).join("") : '<div class="small"><span class="pill good">buildable</span> passes all six rules</div>'}
      <div class="label" style="margin-top:12px">Order lines from the price table</div><div class="tablewrap"><table><tr><th>SKU</th><th>Item</th><th>Qty</th><th>Unit</th></tr>${b.lines.map((l) => `<tr><td class="mono small">${l[0]}</td><td class="small">${esc(l[1])}</td><td class="mono">${l[2]}</td><td class="mono">${l[3].toFixed(2)}</td></tr>`).join("")}<tr><td></td><td><b>Total (EUR, synthetic)</b></td><td></td><td class="mono"><b>${b.total.toFixed(2)}</b></td></tr></table></div></div>
      <div><div class="label">What each release does with it</div><div class="tablewrap"><table><tr><th>Release</th><th>Configurator</th><th>Quote</th></tr>${rows}</table></div></div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("vvw-suite").innerHTML = Object.entries(SUITES).map(([n, s]) => `<option value="${esc(n)}">${esc(n)} (${s.length})</option>`).join("");
    $("vvw-suite").onchange = renderSuite;
    $("vvw-rules").innerHTML = `<div class="grid2"><div><div class="label">Product rules (synthetic)</div>${RULES.map(([id, t]) => `<div class="small"><span class="mono">${id}</span> ${esc(t)}</div>`).join("")}</div><div><div class="label">Price table (EUR, synthetic)</div><div class="small">Bay frame by width and height: ${Object.entries(BASE).map(([w, hs]) => `${w} cm: ${Object.entries(hs).map(([h, p]) => `${h} → ${p}`).join(", ")}`).join("; ")}. Depth 40: +${DEPTH40 * 100} %. Finish: white lacquer +${FINISH.white * 100} %, black steel +${FINISH.steel * 100} %; white lacquer at 100 cm adds ${WHITE100} per bay. Inserts (one per order): drawers ${Object.values(INSERT.drawers).join("/")}, glass doors ${Object.values(INSERT.glass).join("/")}, desk shelf ${Object.values(INSERT.desk).join("/")} for 60/80/100 cm. Wall kit ${WALLKIT} per bay.</div></div></div>`;
    $("vvw-pick").innerHTML = KEYS.map((k) => `<label class="small" style="flex:1;min-width:120px">${LABEL[k]}<select id="vvw-o-${k}">${OPT[k].map((v) => `<option value="${v}">${k === "finish" ? FIN[v] : k === "insert" ? INS[v] : k === "wall" ? (v ? "yes" : "no") : v}</option>`).join("")}</select></label>`).join("");
    const start = C(4, 80, 220, 40, "white", "glass", false); KEYS.forEach((k) => { $("vvw-o-" + k).value = String(start[k]); $("vvw-o-" + k).onchange = renderOne; });
    renderSuite(); renderOne();
  });
})();
