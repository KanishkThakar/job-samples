/* Listing completeness checks for a reuse inventory (demo). Synthetic registered objects and surveyed building
   components from three invented organisations: flags listings missing category, dimensions, quantity, condition or
   photos, suggests category and key attributes from the listing text, groups listings of the same model across
   storages, scores the suggestions and groups against the hidden truth, and builds a weekly fix list per organisation.
   Suggestions use text only. Everything is generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Synthetic catalogue: invented model names, a category, a type and dimensions W x D x H in cm.
  const CAT = [
    { key: "sitra-s40", name: "Sitra S-40", type: "office chair", cat: "Seating", dims: [66, 62, 105], color: "black", alias: ["sitra s-40", "sitra s40", "s-40", "sitra 40"], bare: ["chair, black", "s-40 chair", "desk chair"], q: [1, 30], comp: false },
    { key: "ergolo-flex", name: "Ergolo Flex", type: "office chair", cat: "Seating", dims: [68, 65, 110], color: "grey", alias: ["ergolo flex", "ergolo"], bare: ["chair, grey", "ergolo chair"], q: [1, 20], comp: false },
    { key: "plinta-v2", name: "Plinta V2", type: "visitor chair", cat: "Seating", dims: [55, 52, 82], color: "oak", alias: ["plinta v2", "plinta"], bare: ["chair, oak", "seat"], q: [2, 40], comp: false },
    { key: "benko-160", name: "Benko 160", type: "desk", cat: "Tables and desks", dims: [160, 80, 72], color: "white", alias: ["benko 160", "benko"], bare: ["desk", "table white", "worktable"], q: [1, 15], comp: false },
    { key: "talvo-240", name: "Talvo 240", type: "meeting table", cat: "Tables and desks", dims: [240, 120, 74], color: "birch", alias: ["talvo 240", "talvo"], bare: ["table", "conference table"], q: [1, 4], comp: false },
    { key: "arkivo-80", name: "Arkivo 80", type: "storage cabinet", cat: "Storage furniture", dims: [80, 42, 120], color: "grey", alias: ["arkivo 80", "arkivo"], bare: ["cabinet, grey", "cupboard", "storage unit for desk"], q: [1, 12], comp: false },
    { key: "door-90", name: "", type: "interior door", cat: "Doors", dims: [90, 4, 210], color: "white", alias: [], bare: ["door", "door leaf"], q: [2, 24], comp: true },
    { key: "tile-60", name: "", type: "ceiling tile", cat: "Ceiling", dims: [60, 60, 2], color: "white", alias: [], bare: ["tile", "ceiling panels"], q: [40, 400], comp: true },
    { key: "basin-55", name: "", type: "washbasin", cat: "Sanitary", dims: [55, 45, 18], color: "white", alias: [], bare: ["washbasin", "sink with cabinet"], q: [1, 16], comp: true },
    { key: "rad-100", name: "", type: "radiator", cat: "Heating", dims: [100, 10, 60], color: "white", alias: [], bare: ["radiator", "heater"], q: [2, 20], comp: true },
    { key: "glass-120", name: "", type: "glass partition", cat: "Partition walls", dims: [120, 1, 270], color: "clear", alias: [], bare: ["partition", "glass wall", "glass door section"], q: [2, 18], comp: true },
  ];
  const CATS = [...new Set(CAT.map((c) => c.cat))];
  const ORGS = [
    { id: "Municipality A", storages: ["Reuse storage North", "Reuse storage South"], survey: "School 7 survey" },
    { id: "University B", storages: ["Campus storage", "Building K relocation"], survey: "Lab wing survey" },
    { id: "Property firm C", storages: ["Harbour storage"], survey: "Office 3 renovation survey" },
  ];
  const COND = { "Good": ["good condition", "as new", "hardly used"], "Some wear": ["some wear", "scratches on top", "used, works fine"], "Needs repair": ["needs repair", "broken part", "damaged edge"] };
  // Category, condition and quantity words the text check understands (the lexicon order matters: doors before glass).
  const LEX = [[/door/, "Doors"], [/chair|stool|seat/, "Seating"], [/desk|table/, "Tables and desks"], [/cabinet|shelf|bookcase|drawer/, "Storage furniture"], [/ceiling|tile/, "Ceiling"], [/basin|sink/, "Sanitary"], [/radiator/, "Heating"], [/partition|glass wall/, "Partition walls"]];
  const CONDLEX = [[/as new|good condition|like new/, "Good"], [/needs repair|broken|damaged/, "Needs repair"], [/some wear|scratch|used/, "Some wear"]];

  function makeListings() {
    const r = rng(315); const out = []; let n = 0; const pick = (a) => a[Math.floor(r() * a.length)];
    for (const O of ORGS) {
      const places = O.storages.map((s) => [s, false]).concat([[O.survey, true]]);
      for (const [place, survey] of places) {
        const pool = CAT.filter((c) => c.comp === survey); const count = survey ? 14 : 18;
        for (let i = 0; i < count; i++) {
          const m = pick(pool); const qty = m.q[0] + Math.floor(r() * (m.q[1] - m.q[0] + 1)); const cond = pick(Object.keys(COND)); const dimS = m.dims.join("x");
          const style = r(); const L = { id: `LF-9${String(++n).padStart(3, "0")}`, org: O.id, storage: place, source: survey ? "surveyed component" : "registered object", truth: { key: m.key, cat: m.cat, dims: dimS, qty, cond } };
          const label = m.name ? `${m.type}, ${m.name}` : m.type;
          if (style < 0.4) Object.assign(L, { title: label[0].toUpperCase() + label.slice(1), desc: `${m.color}, ${dimS} cm, ${pick(COND[cond])}`, category: m.cat, model: m.name || null, dims: dimS, qty, cond, photos: 1 + Math.floor(3 * r()) });
          else if (style < 0.75) {
            const has = () => r() > 0.4, inText = () => r() < 0.6; const bits = [m.color];
            const L2 = { title: label[0].toUpperCase() + label.slice(1), category: has() ? m.cat : null, model: m.name && has() ? m.name : null, dims: has() ? dimS : null, qty: has() ? qty : null, cond: has() ? cond : null, photos: r() < 0.7 ? 1 + Math.floor(2 * r()) : 0 };
            if (!L2.dims && inText()) bits.push(r() < 0.25 ? `${m.dims.map((x) => x * 10).join("x")} mm` : `${dimS} cm`); if (L2.qty == null && inText()) bits.push(`${qty} pcs`); if (!L2.cond && inText()) bits.push(pick(COND[cond]));
            Object.assign(L, L2, { desc: bits.join(", ") });
          } else {
            const bare = pick(m.bare) + (r() < 0.4 ? ` x${qty}` : "");
            Object.assign(L, { title: bare, desc: "", category: null, model: null, dims: null, qty: null, cond: null, photos: r() < 0.5 ? 1 : 0 });
          }
          out.push(L);
        }
      }
    }
    return out;
  }
  const LIST = makeListings();

  // Required fields: category, quantity, condition, at least one photo, and dimensions (for seating a known model can stand in for dimensions).
  const missing = (L, v) => { const m = []; if (!v.category) m.push("category"); if (!v.dims && !(v.category === "Seating" && v.model)) m.push(v.category === "Seating" ? "model or dimensions" : "dimensions"); if (v.qty == null) m.push("quantity"); if (!v.cond) m.push("condition"); if (!L.photos) m.push("photos"); return m; };
  function suggest(L) {
    const t = `${L.title} ${L.desc}`.toLowerCase(); const s = {};
    const model = CAT.find((c) => c.alias.some((a) => t.includes(a)));
    if (!L.model && model) s.model = { v: model.name, from: "model name in text" };
    const mk = L.model ? CAT.find((c) => c.name === L.model) : model;
    if (!L.category) { const hit = LEX.find(([re]) => re.test(t)); if (mk) s.category = { v: mk.cat, from: "model" }; else if (hit) s.category = { v: hit[1], from: "word in text" }; }
    // Sizes are read as cm; a size written in mm comes out ten times too large (one of the errors the scoring catches).
    if (!L.dims) { const d = t.match(/\b(\d{1,4})\s*[x×]\s*(\d{1,4})\s*[x×]\s*(\d{1,4})/); if (d) s.dims = { v: `${d[1]}x${d[2]}x${d[3]}`, from: "text" }; else if (mk) s.dims = { v: mk.dims.join("x"), from: "model" }; }
    if (L.qty == null) { const q = t.match(/(\d+)\s*(pcs|pieces|units)\b/) || t.match(/\bx\s?(\d+)\b/); if (q) s.qty = { v: +q[1], from: "text" }; }
    if (!L.cond) { const c = CONDLEX.find(([re]) => re.test(t)); if (c) s.cond = { v: c[1], from: "text" }; }
    return s;
  }
  const after = (L, s) => ({ category: L.category || (s.category && s.category.v), model: L.model || (s.model && s.model.v), dims: L.dims || (s.dims && s.dims.v), qty: L.qty != null ? L.qty : s.qty && s.qty.v, cond: L.cond || (s.cond && s.cond.v) });
  // Same-model key: the given or suggested model; for components without a model, category plus dimensions within 2 cm of a catalogue entry.
  function groupKey(v) {
    if (v.model) { const c = CAT.find((x) => x.name === v.model); if (c) return c.key; }
    if (v.category && v.dims) { const d = v.dims.split("x").map(Number); const c = CAT.find((x) => x.cat === v.category && x.dims.every((y, i) => Math.abs(y - d[i]) <= 2)); if (c && !c.name) return c.key; }
    return null;
  }
  const ROWS = LIST.map((L) => { const s = suggest(L); const v = after(L, s); return { L, s, before: missing(L, L), after: missing(L, v), v, gk: groupKey(v) }; });

  function evaluate(rows) {
    const acc = { category: [0, 0], dims: [0, 0], qty: [0, 0], cond: [0, 0], model: [0, 0] };
    for (const r of rows) for (const k of Object.keys(acc)) if (r.s[k]) { acc[k][1]++; const t = r.L.truth; const ok = k === "category" ? r.s[k].v === t.cat : k === "dims" ? r.s[k].v === t.dims : k === "qty" ? r.s[k].v === t.qty : k === "cond" ? r.s[k].v === t.cond : CAT.find((c) => c.name === r.s[k].v).key === t.key; if (ok) acc[k][0]++; }
    let tp = 0, fp = 0, fn = 0;
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j]; if (a.L.org !== b.L.org) continue; const same = a.L.truth.key === b.L.truth.key, pred = a.gk && a.gk === b.gk;
      if (pred && same) tp++; else if (pred) fp++; else if (same) fn++;
    }
    const objs = (f) => rows.filter(f).reduce((a, r) => a + r.L.truth.qty, 0);
    return { acc, tp, fp, fn, findB: rows.filter((r) => !r.before.length).length, findA: rows.filter((r) => !r.after.length).length, objB: objs((r) => !r.before.length), objA: objs((r) => !r.after.length), objAll: objs(() => true) };
  }
  const NEEDS = [
    { label: "20 office chairs", n: 20, test: (v, L) => { const c = v.model && CAT.find((x) => x.name === v.model); return c ? c.type === "office chair" : /office chair|task chair/.test(L.title.toLowerCase()) && v.category === "Seating"; } },
    { label: "10 desks, 160 x 80 cm", n: 10, test: (v) => v.category === "Tables and desks" && /^16\dx8\d/.test(v.dims || "") },
    { label: "12 interior doors, 90 x 210 cm", n: 12, test: (v) => v.category === "Doors" && /^9\dx\d+x21\d/.test(v.dims || "") },
  ];
  let org = "all", need = 0;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function render() {
    const g = (id) => document.getElementById(id);
    const rows = ROWS.filter((r) => org === "all" || r.L.org === org); const E = evaluate(rows);
    const acc = Object.entries(E.acc).filter(([, v]) => v[1]); const ok = acc.reduce((a, [, v]) => a + v[0], 0), made = acc.reduce((a, [, v]) => a + v[1], 0);
    g("lf-sum").innerHTML = `<div class="card"><div class="label">Findable listings</div><div class="stat">${E.findB} → ${E.findA} <small>of ${rows.length}</small></div><div class="note">Objects: ${pct(E.objB, E.objAll)}% → ${pct(E.objA, E.objAll)}% of ${E.objAll.toLocaleString("en")} once text suggestions are accepted. The rest need a person at the storage.</div></div>
      <div class="card"><div class="label">Suggestions right</div><div class="stat">${ok}/${made} <small>${pct(ok, made)}%</small></div><div class="note">${acc.map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(" · ")}</div></div>
      <div class="card"><div class="label">Same-model grouping</div><div class="stat">${pct(E.tp, E.tp + E.fn)}% <small>of same-model pairs found</small></div><div class="note">${E.tp} pairs right, ${E.fp} wrong, ${E.fn} missed (listings with no model, dimensions or category cannot be grouped).</div></div>`;
    // Project need: what a search finds before and after the fixes.
    const N = NEEDS[need]; const mb = rows.filter((r) => !r.before.length && N.test(r.L, r.L) && r.L.cond !== "Needs repair"), ma = rows.filter((r) => !r.after.length && N.test(r.v, r.L) && r.v.cond !== "Needs repair");
    const hidden = rows.filter((r) => (N.label.includes("office chair") ? CAT.find((c) => c.key === r.L.truth.key).type === "office chair" : N.test({ category: r.L.truth.cat, dims: r.L.truth.dims }, r.L)) && r.L.truth.cond !== "Needs repair");
    const q = (rs, f) => rs.reduce((a, r) => a + f(r), 0); const qB = (r) => r.L.qty, qA = (r) => r.v.qty, qT = (r) => r.L.truth.qty;
    g("lf-need").innerHTML = `<div class="grid3"><div><div class="label">Found today</div><div class="stat">${q(mb, qB)}</div><div class="note">${mb.length} listing${mb.length === 1 ? "" : "s"}</div></div><div><div class="label">Found after fixes</div><div class="stat">${q(ma, qA)}</div><div class="note">${ma.length} listings</div></div><div><div class="label">Actually in the inventory</div><div class="stat">${q(hidden, qT)}</div><div class="note">in usable condition (hidden truth)</div></div></div><div class="note" style="margin-top:6px">${q(ma, qA) >= N.n ? `After the fixes a project asking for ${esc(N.label)} is covered` : `Still short of ${esc(N.label)}`}${q(mb, qB) >= N.n ? "; it was already covered today." : q(ma, qA) >= N.n ? "; today's search is not enough." : "."}${(() => { const miss = hidden.filter((r) => !ma.includes(r)); return miss.length ? ` ${q(miss, qT)} usable ones sit in ${miss.length} listing${miss.length === 1 ? "" : "s"} the search still cannot match, such as ${miss.slice(0, 3).map((r) => `‘${esc(r.L.title)}’`).join(", ")}.` : ""; })()}</div>`;
    // Weekly fix list: listings still not findable after suggestions, largest quantity first, then suggestions to confirm.
    const fix = rows.filter((r) => r.before.length).map((r) => ({ r, todo: r.after, sug: Object.entries(r.s) })).sort((a, b) => (b.todo.length ? 1 : 0) - (a.todo.length ? 1 : 0) || (b.r.v.qty || 0) - (a.r.v.qty || 0));
    g("lf-fix").innerHTML = `<table><tr><th>Listing</th><th>Where</th><th>As registered</th><th>Missing</th><th>Suggested from text</th><th>Still needs a person</th></tr>${fix.slice(0, 15).map(({ r, todo, sug }) => `<tr><td class="mono small">${r.L.id}</td><td class="small">${esc(r.L.org)}<br>${esc(r.L.storage)}</td><td class="small"><b>${esc(r.L.title)}</b>${r.L.desc ? `<br>${esc(r.L.desc)}` : ""}<br><span class="note">qty ${r.L.qty == null ? "?" : r.L.qty} · ${r.L.photos} photo${r.L.photos === 1 ? "" : "s"}</span></td><td class="small">${r.before.map((m) => `<span class="pill bad">${m}</span>`).join(" ")}</td><td class="small">${sug.map(([k, x]) => `${k}: <b>${esc(x.v)}</b> <span class="note">(${x.from})</span>`).join("<br>") || "none"}</td><td class="small">${todo.map((m) => `<span class="pill warn">${m === "photos" ? "take photos" : "add " + m}</span>`).join(" ") || '<span class="pill good">confirm suggestions</span>'}</td></tr>`).join("")}</table>`;
    g("lf-fixhead").textContent = `Weekly fix list${org === "all" ? ", all organisations" : ", " + org}: ${fix.length} listings to fix, ${fix.filter((f) => f.todo.length).length} need someone at the storage (first 15 shown)`;
    const groups = {}; rows.forEach((r) => { if (r.gk) (groups[r.L.org + "|" + r.gk] = groups[r.L.org + "|" + r.gk] || []).push(r); });
    const multi = Object.entries(groups).filter(([, rs]) => new Set(rs.map((r) => r.L.storage)).size > 1).sort((a, b) => b[1].length - a[1].length);
    g("lf-groups").innerHTML = `<table><tr><th>Organisation</th><th>Model</th><th>Listings</th><th>Storages</th><th>Total quantity</th></tr>${multi.slice(0, 12).map(([k, rs]) => { const c = CAT.find((x) => x.key === k.split("|")[1]); return `<tr><td class="small">${esc(rs[0].L.org)}</td><td>${esc(c.name || c.type)} <span class="note">${c.dims.join("x")} cm</span></td><td class="mono small">${rs.map((r) => r.L.id).join(", ")}</td><td class="small">${esc([...new Set(rs.map((r) => r.L.storage))].join(", "))}</td><td class="mono">${rs.reduce((a, r) => a + (r.v.qty || 0), 0)}${rs.some((r) => r.v.qty == null) ? "+" : ""}</td></tr>`; }).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const g = (id) => document.getElementById(id);
    const drawTabs = () => { g("lf-org").innerHTML = ["all"].concat(ORGS.map((o) => o.id)).map((o) => `<button class="${o === org ? "on" : ""}" data-o="${esc(o)}">${o === "all" ? "All organisations" : esc(o)}</button>`).join(""); g("lf-org").querySelectorAll("button").forEach((b) => (b.onclick = () => { org = b.dataset.o; drawTabs(); render(); })); };
    g("lf-needsel").innerHTML = NEEDS.map((x, i) => `<option value="${i}">${esc(x.label)}</option>`).join(""); g("lf-needsel").oninput = () => { need = +g("lf-needsel").value; render(); };
    g("lf-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(ROWS.map((r) => ({ ...r.L, missing: r.before, suggestions: r.s, still_missing: r.after, model_group: r.gk })), null, 1)], { type: "application/json" })); a.download = "loopfront-listing-checks.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    drawTabs(); render();
  });
})();
