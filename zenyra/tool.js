/* Fragrance quiz shortlist test set (demo). An invented ten-question quiz, two questions for each of five dimensions
   (warmth, projection, risk, texture, sweetness), an invented catalogue of 18 perfumes from 6 invented houses, and 8
   answer sets with hard cases planted on purpose: answers in the middle of every dimension, a gift quiz with "not
   sure" answers, two answers that pull warmth in opposite directions, a profile next to two near-identical scents from
   one house, a profile that the two catalogue entries whose notes contradict their scores would win, and clear profiles
   that should match simply. Each answer set has a hand mark of what a good shortlist must contain and avoid. Each
   matching release is a set of settings that really computes the Taste Map, scores every perfume and builds the
   shortlist, which is checked for duplicate-heavy lists, ignored answers, catalogue mismatches and hand-mark misses.
   Perfumes, houses and answers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const DIMS = ["warmth", "projection", "risk", "texture", "sweetness"];
  const ENDS = [["cool, open-air", "warm, resinous"], ["skin-close", "room-filling"], ["familiar", "polarising"], ["sheer", "dense"], ["dry", "gourmand"]];
  // Ten invented questions, two per dimension. Option values run from -2 to +2; "?" is "not sure" (gift quiz only).
  const QS = [
    { d: 0, q: "Where should the scent take you?", o: ["a cold sea wind", "a garden after rain", "somewhere in between", "a sunlit wooden room", "a fire and old books"] },
    { d: 0, q: "Which air should it carry?", o: ["crisp mountain air", "fresh laundry", "in between", "warm skin", "smoky resin"] },
    { d: 1, q: "Who should notice it?", o: ["only you, up close", "someone hugging you", "in between", "people across a table", "the whole room"] },
    { d: 1, q: "How should it leave a room with you?", o: ["no trace", "a faint trace", "in between", "a clear trail", "a trail people ask about"] },
    { d: 2, q: "How familiar should it feel?", o: ["like something you already own", "close to a favourite", "in between", "a little unusual", "unlike anything you know"] },
    { d: 2, q: "If a friend disliked it, you would", o: ["stop wearing it", "wear it less", "not mind either way", "keep wearing it", "take it as part of the point"] },
    { d: 3, q: "How should it feel on skin?", o: ["like water", "like silk", "in between", "like velvet", "like a wool blanket"] },
    { d: 3, q: "One clear note or many layers?", o: ["one clear note", "a few notes", "in between", "several layers", "many layers"] },
    { d: 4, q: "Which dessert, if any?", o: ["none, black coffee", "dark chocolate", "in between", "a fruit tart", "caramel"] },
    { d: 4, q: "How should it finish?", o: ["bone dry", "mostly dry", "in between", "softly sweet", "sweet"] },
  ];
  // Invented catalogue. v: [warmth, projection, risk, texture, sweetness]. ref: on the short reference list used to settle ties.
  const CAT = [
    { id: "ZF01", name: "Ember Ledger", house: "Sabrevault", v: [2, 0, -1, 2, 1.5], notes: ["labdanum", "benzoin", "tobacco leaf", "vanilla"], ev: "reviewed", ref: true },
    { id: "ZF02", name: "Hearth Psalter", house: "Sabrevault", v: [1.5, 1, 0, 1.5, 0.5], notes: ["amber", "cedar", "clove"], ev: "modelled" },
    { id: "ZF03", name: "Salt Lantern", house: "Nimbrook", v: [-2, 1, 0, -2, -2], notes: ["sea salt", "grapefruit", "vetiver"], ev: "reviewed", ref: true },
    { id: "ZF04", name: "Rain Index", house: "Nimbrook", v: [-1.5, -1, -1, -1.5, -1], notes: ["green tea", "bergamot", "white musk"], ev: "reviewed" },
    { id: "ZF05", name: "Skin Study I", house: "Hollinvane", v: [0, -0.5, 0, 0, 0], notes: ["white musk", "iris", "cashmere wood"], ev: "reviewed", ref: true },
    { id: "ZF06", name: "Skin Study II", house: "Hollinvane", v: [0.5, -0.5, 0, 0, 0.5], notes: ["white musk", "pear", "ambrette"], ev: "modelled" },
    { id: "ZF07", name: "Skin Study III", house: "Hollinvane", v: [0, 0, 0, 0.5, 0], notes: ["white musk", "rice", "cedar"], ev: "limited evidence" },
    { id: "ZF08", name: "Paper Orchard", house: "Quillmere", v: [-1, -1, 0, -1, 0], notes: ["fig leaf", "paper accord", "white musk"], ev: "reviewed", ref: true },
    { id: "ZF09", name: "Paper Orchard Nuit", house: "Quillmere", v: [-0.5, -1, 0, -1, 0.5], notes: ["fig", "paper accord", "tonka bean"], ev: "modelled" },
    { id: "ZF10", name: "Ink Garden", house: "Quillmere", v: [0, 1, 2, 0, -1], notes: ["ink accord", "black pepper", "galbanum"], ev: "limited evidence" },
    { id: "ZF11", name: "Velvet Almanac", house: "Teskarion", v: [1.5, 0, 0, 2, -2], notes: ["vanilla", "tonka bean", "praline", "sandalwood"], ev: "modelled" },
    { id: "ZF12", name: "Copper Rose", house: "Teskarion", v: [1, 1, 1, 1, 0], notes: ["rose", "saffron", "oud"], ev: "reviewed", ref: true },
    { id: "ZF13", name: "Copper Rose Smoke", house: "Teskarion", v: [1.5, 2, 2, 1.5, -0.5], notes: ["rose", "incense", "birch tar"], ev: "reviewed" },
    { id: "ZF14", name: "Glacier Psalm", house: "Orvelline", v: [2, 0, 1, 0, -1], notes: ["bergamot", "mint", "sea salt"], ev: "modelled" },
    { id: "ZF15", name: "Honey Atlas", house: "Orvelline", v: [1, 0, -1, 1, 2], notes: ["honey", "orange blossom", "vanilla"], ev: "reviewed", ref: true },
    { id: "ZF16", name: "Linen Hour", house: "Orvelline", v: [-1, -2, -2, -1, -1], notes: ["aldehydes", "cotton accord", "lily of the valley"], ev: "reviewed", ref: true },
    { id: "ZF17", name: "Fennel Static", house: "Orvelline", v: [-1, 1, 2, -1, -2], notes: ["fennel", "metallic accord", "juniper"], ev: "limited evidence" },
    { id: "ZF18", name: "Cedar Hush", house: "Sabrevault", v: [1, -1, -1, 0.5, -1], notes: ["cedar", "cashmere wood", "iris"], ev: "reviewed" },
  ];
  const BY = Object.fromEntries(CAT.map((f) => [f.id, f]));
  // Catalogue check (simplified placeholder rule): notes that imply a side of a dimension, and the scores they contradict.
  const GOURMAND = ["vanilla", "tonka bean", "praline", "honey", "caramel"], FRESH = ["bergamot", "mint", "sea salt", "grapefruit", "lemon", "juniper"], RESIN = ["labdanum", "benzoin", "amber", "oud", "incense", "birch tar", "tobacco leaf"];
  const count = (f, list) => f.notes.filter((n) => list.includes(n)).length;
  function mismatch(f) {
    const out = [];
    if (count(f, GOURMAND) >= 2 && f.v[4] <= -1) out.push(`${count(f, GOURMAND)} gourmand notes but sweetness ${f.v[4]}`);
    if (count(f, FRESH) >= 2 && f.v[0] >= 1) out.push(`${count(f, FRESH)} fresh notes but warmth +${f.v[0]}`);
    if (count(f, RESIN) >= 2 && f.v[0] <= -1) out.push(`${count(f, RESIN)} resinous notes but warmth ${f.v[0]}`);
    return out;
  }
  const dist5 = (a, b) => Math.sqrt(a.reduce((s, v, k) => s + (v - b[k]) ** 2, 0));
  const NEAR = 1; // near-duplicate: same house and 5-dimension distance of 1 or less
  const nearDup = (a, b) => a.house === b.house && dist5(a.v, b.v) <= NEAR;

  // Answer sets. a: ten answers, -2..2 or "?". Hand mark: contain, avoid, span (a split dimension the list must cover on both sides).
  const SETS = [
    { id: "Z01", tag: "clear profile", who: "for myself", a: [2, 2, -1, -1, -1, -1, 2, 2, 2, 2], mark: { contain: ["ZF01", "ZF15"], avoid: [] } },
    { id: "Z02", tag: "clear profile", who: "for myself", a: [-2, -2, 1, 1, 0, 0, -2, -2, -2, -2], mark: { contain: ["ZF03"], avoid: [] } },
    { id: "Z03", tag: "middle of every dimension", who: "for myself", a: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], mark: { contain: ["ZF05"], avoid: [] } },
    { id: "Z04", tag: "uncertain gift answers", who: "gift for someone else", a: [2, 2, "?", "?", -1, "?", 1, 1, "?", -2], mark: { contain: ["ZF18"], avoid: [] } },
    { id: "Z05", tag: "contradictory answers", who: "for myself", a: [2, -2, -1, -1, 0, 0, -1, -1, -1, -1], mark: { contain: [], avoid: [], span: 0 } },
    { id: "Z06", tag: "catalogue mismatch", who: "for myself", a: [1, 1, 0, 0, 0, 0, 2, 2, -2, -2], mark: { contain: ["ZF18"], avoid: ["ZF11", "ZF14"] } },
    { id: "Z07", tag: "near-duplicate results", who: "for myself", a: [-1, -1, -1, -1, 0, 0, -1, -1, 0, 0], mark: { contain: ["ZF08"], avoid: [] } },
    { id: "Z08", tag: "clear profile", who: "for myself", a: [1, 1, 2, 2, 2, 2, 1, 1, 0, 0], mark: { contain: ["ZF13", "ZF12"], avoid: [] } },
  ];
  const TAGS = [...new Set(SETS.map((s) => s.tag))];

  // Matching releases.
  const RELEASES = {
    "Matcher v1": { agg: "last", unsure: "middle", split: "average", div: "none", cat: "trust" },
    "Matcher v2": { agg: "mean", unsure: "skip", split: "average", div: "house", cat: "check" },
  };
  const REF = { agg: "mean", unsure: "skip", split: "cover", div: "near", cat: "check" };
  const OPTIONS = {
    agg: [["mean", "average both answers per dimension"], ["last", "use the later answer per dimension"]],
    unsure: [["skip", "skip \"not sure\" and lower that dimension's weight"], ["middle", "count \"not sure\" as the middle"]],
    split: [["cover", "split answers: weight 0, list covers both sides"], ["average", "split answers: average them"]],
    div: [["near", "skip near-duplicates (same house, distance 1 or less)"], ["house", "one perfume per house"], ["none", "no diversity rule"]],
    cat: [["check", "drop entries whose notes contradict their scores"], ["trust", "trust catalogue scores"]],
  };
  const OPT_LABEL = { agg: "Answers", unsure: "Not sure", split: "Opposite answers", div: "Diversity", cat: "Catalogue" };
  const custom = Object.assign({}, RELEASES["Matcher v2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // 1. Taste Map: value and weight per dimension.
  function tasteMap(a, cfg) {
    return DIMS.map((_, d) => {
      const raw = [a[2 * d], a[2 * d + 1]], vals = raw.map((x) => (x === "?" ? (cfg.unsure === "middle" ? 0 : null) : x)), got = vals.filter((x) => x !== null);
      const split = got.length === 2 && Math.abs(got[0] - got[1]) >= 3;
      let u = null, w = 0;
      if (got.length) {
        u = cfg.agg === "last" ? (vals[1] !== null ? vals[1] : vals[0]) : got.reduce((s, x) => s + x, 0) / got.length;
        w = got.length / 2;
        if (split && cfg.split === "cover") w = 0;
      }
      return { u, w, split: split && cfg.split === "cover" };
    });
  }
  // 2. Match score: weighted distance over the dimensions with weight, scaled so 0 distance is 100 and 4 is 0.
  function matchScore(map, f) {
    let num = 0, den = 0; map.forEach((m, d) => { if (m.w > 0) { num += m.w * (m.u - f.v[d]) ** 2; den += m.w; } });
    return 100 * (1 - Math.sqrt(num / den) / 4);
  }
  const r1 = (x) => Math.round(x * 10) / 10;
  // 3. Ranking: by match rounded to one decimal; exact ties go to the reference list, then by name.
  function shortlist(a, cfg) {
    const map = tasteMap(a, cfg);
    const scored = CAT.filter((f) => cfg.cat === "trust" || !mismatch(f).length).map((f) => ({ f, s: matchScore(map, f) }));
    scored.sort((x, y) => r1(y.s) - r1(x.s) || (y.f.ref ? 1 : 0) - (x.f.ref ? 1 : 0) || x.f.name.localeCompare(y.f.name));
    const ok = (pick, c) => pick.every((p) => (cfg.div === "near" ? !nearDup(p.f, c.f) : cfg.div === "house" ? p.f.house !== c.f.house : true) && p.f.id !== c.f.id);
    const pick = [];
    map.forEach((m, d) => {
      if (!m.split) return;
      [1, -1].forEach((side) => { if (pick.length < 3 && !pick.some((p) => side * p.f.v[d] >= 1)) { const c = scored.find((c) => side * c.f.v[d] >= 1 && ok(pick, c)); if (c) pick.push(c); } });
    });
    for (const c of scored) { if (pick.length >= 3) break; if (ok(pick, c)) pick.push(c); }
    pick.sort((x, y) => r1(y.s) - r1(x.s) || (y.f.ref ? 1 : 0) - (x.f.ref ? 1 : 0) || x.f.name.localeCompare(y.f.name));
    return { map, list: pick };
  }
  // 4. Checks against the hand mark and the reference Taste Map.
  function check(set, out) {
    const refMap = tasteMap(set.a, REF), ids = out.list.map((p) => p.f.id), r = { ids };
    r.dups = []; out.list.forEach((p, i) => out.list.slice(i + 1).forEach((q) => { if (nearDup(p.f, q.f)) r.dups.push([p.f.name, q.f.name]); }));
    r.ignored = DIMS.filter((_, d) => refMap[d].u !== null && (out.map[d].u === null || Math.abs(out.map[d].u - refMap[d].u) > 0.25));
    r.mism = out.list.filter((p) => mismatch(p.f).length).map((p) => p.f.name);
    r.missing = set.mark.contain.filter((id) => !ids.includes(id)).map((id) => BY[id].name);
    r.avoided = set.mark.avoid.filter((id) => ids.includes(id)).map((id) => BY[id].name);
    r.span = set.mark.span === undefined ? true : out.list.some((p) => p.f.v[set.mark.span] >= 1) && out.list.some((p) => p.f.v[set.mark.span] <= -1);
    r.markMiss = r.missing.length > 0 || r.avoided.length > 0 || !r.span;
    r.ok = !r.dups.length && !r.ignored.length && !r.mism.length && !r.markMiss;
    return r;
  }
  function scoreAll(cfg) {
    const rows = SETS.map((set) => { const out = shortlist(set.a, cfg); return { set, out, c: check(set, out) }; }), n = (f) => rows.filter(f).length;
    return { rows, passed: n((r) => r.c.ok), dup: n((r) => r.c.dups.length), ign: n((r) => r.c.ignored.length), mism: n((r) => r.c.mism.length), miss: n((r) => r.c.markMiss) };
  }

  // Rendering.
  let ver = "Matcher v1", onlyBad = false;
  const sg = (v) => (v === null ? "none" : (v > 0 ? "+" : "") + r1(v));
  function mapSvg(map, refMap) {
    const X = (v) => 130 + (v + 2) * 40, rows = DIMS.map((d, i) => {
      const y = 16 + i * 24, m = map[i], R = refMap[i];
      return `<text x="0" y="${y + 4}" font-size="11" fill="#5d6170">${d}</text><line x1="${X(-2)}" x2="${X(2)}" y1="${y}" y2="${y}" stroke="#e3e1da" stroke-width="6" stroke-linecap="round"/><line x1="${X(0)}" x2="${X(0)}" y1="${y - 6}" y2="${y + 6}" stroke="#c9c6bd"/>`
        + (R.u !== null ? `<circle cx="${X(R.u)}" cy="${y}" r="7" fill="none" stroke="#5d6170" stroke-width="2"/>` : "")
        + (m.u !== null ? `<circle cx="${X(m.u)}" cy="${y}" r="4.5" fill="${R.u !== null && Math.abs(m.u - R.u) > 0.25 ? "#b3261e" : "#2f5bea"}"/>` : "")
        + `<text x="${X(2) + 14}" y="${y + 4}" font-size="11" fill="#5d6170">${sg(m.u)}${m.w < 1 ? ` (w ${m.w})` : ""}</text>`;
    }).join("");
    return `<svg viewBox="0 0 360 128" width="360" height="128" role="img" aria-label="Taste Map, this release and the reference">${rows}</svg><div class="note small">Ring: reference Taste Map. Dot: this release (red when it moved). Scale -2 to +2; w is the weight.</div>`;
  }
  function render() {
    $("zqm-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("zqm-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(RELEASES["Matcher v1"]), isBase = ver === "Matcher v1";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("zqm-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === SETS.length ? "good" : "warn"})">${A.passed}<small> / ${SETS.length}</small></div><div class="small note">answer sets with a good shortlist</div></div>`
      + stat(A.dup, "duplicate-heavy lists", A.dup) + stat(A.ign, "sets with ignored answers", A.ign) + stat(A.mism, "lists with a catalogue mismatch", A.mism) + stat(A.miss, "hand-mark misses", A.miss);
    if (isBase) $("zqm-reg").textContent = "Matcher v1 is the baseline. A set passes when its shortlist has no near-duplicates, no catalogue mismatches, a Taste Map that uses every answer, and meets its hand mark.";
    else {
      const fixed = A.rows.filter((r, i) => r.c.ok && !B.rows[i].c.ok).map((r) => r.set.id), broke = A.rows.filter((r, i) => !r.c.ok && B.rows[i].c.ok).map((r) => r.set.id);
      $("zqm-reg").innerHTML = `Against Matcher v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("zqm-tags").innerHTML = `<div class="label">Sets passing, by planted case</div>` + TAGS.map((t) => {
      const xs = A.rows.filter((r) => r.set.tag === t), p = xs.filter((r) => r.c.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("zqm-sets").innerHTML = A.rows.filter((r) => !onlyBad || !r.c.ok).map(({ set, out, c }) => {
      const refMap = tasteMap(set.a, REF), pill = (ok, good, bad) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? good : bad}</span>`;
      const lines = [pill(!c.dups.length, "no near-duplicates", "duplicate-heavy") + (c.dups.length ? ` <span class="small">${c.dups.map((d) => esc(d.join(" and "))).join("; ")}</span>` : ""),
        pill(!c.ignored.length, "every answer used", "answers ignored") + (c.ignored.length ? ` <span class="small">Taste Map moved on ${c.ignored.join(", ")}</span>` : ""),
        pill(!c.mism.length, "catalogue entries consistent", "catalogue mismatch") + (c.mism.length ? ` <span class="small">${esc(c.mism.join(", "))}</span>` : ""),
        pill(!c.markMiss, "meets the hand mark", "misses the hand mark") + (c.markMiss ? ` <span class="small">${[c.missing.length ? "missing " + c.missing.join(", ") : "", c.avoided.length ? "contains " + c.avoided.join(", ") : "", c.span ? "" : `no ${ENDS[set.mark.span][1]} and ${ENDS[set.mark.span][0]} option together`].filter(Boolean).map(esc).join("; ")}</span>` : "")];
      const markTxt = [set.mark.contain.length ? "contain " + set.mark.contain.map((id) => BY[id].name).join(" and ") : "", set.mark.avoid.length ? "avoid " + set.mark.avoid.map((id) => BY[id].name).join(" and ") : "", set.mark.span !== undefined ? `cover both sides of ${DIMS[set.mark.span]}` : "", "no near-duplicates"].filter(Boolean).join("; ");
      const rows = out.list.map((p, i) => `<tr><td class="mono">${i + 1}</td><td>${esc(p.f.name)}<div class="note small">${esc(p.f.notes.join(", "))}</div></td><td>${esc(p.f.house)}</td><td class="mono">${r1(p.s).toFixed(1)}</td><td class="small">${p.f.ev}${p.f.ref ? ", reference list" : ""}</td><td>${mismatch(p.f).length ? '<span class="pill bad">notes contradict scores</span>' : ""}</td></tr>`).join("");
      const answers = set.a.map((x, i) => `<tr><td class="mono">${i + 1}</td><td>${esc(QS[i].q)}</td><td>${x === "?" ? "not sure" : esc(QS[i].o[x + 2])} <span class="mono note">${x === "?" ? "" : sg(x)}</span></td><td class="small">${DIMS[QS[i].d]}</td></tr>`).join("");
      return `<div class="case ${c.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${set.id} · quiz taken ${set.who}</b><span><span class="pill info">${set.tag}</span> ${c.ok ? '<span class="pill good">good shortlist</span>' : '<span class="pill bad">shortlist would feel random</span>'}</span></div>
        <div class="grid2" style="margin-top:8px"><div>${mapSvg(out.map, refMap)}</div><div><div class="label">Shortlist from ${esc(ver)}</div><div class="tablewrap"><table><tr><th>#</th><th>Perfume</th><th>House</th><th>Match</th><th>Evidence</th><th></th></tr>${rows}</table></div></div></div>
        <div class="small" style="margin-top:8px"><span class="label">Hand mark</span> ${esc(markTxt)}</div>
        <div style="margin-top:6px;line-height:2">${lines.join("<br>")}</div>
        <details style="margin-top:6px"><summary class="small">The ten answers</summary><div class="tablewrap" style="margin-top:6px"><table>${answers}</table></div></details></div>`;
    }).join("") || '<p class="note">Every answer set passes for this release.</p>';
  }
  function renderStatic() {
    $("zqm-custom").innerHTML = `<div class="label">Build your own matching settings</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${OPT_LABEL[k]}<select id="zqm-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("zqm-rel").innerHTML = `<div class="label">Settings in each release</div><div class="tablewrap"><table><tr><th>Step</th>${Object.keys(RELEASES).map((b) => `<th>${b}</th>`).join("")}</tr>${Object.keys(OPTIONS).map((k) => `<tr><td>${OPT_LABEL[k]}</td>${Object.values(RELEASES).map((b) => `<td class="small">${esc(OPTIONS[k].find(([v]) => v === b[k])[1])}</td>`).join("")}</tr>`).join("")}</table></div>
      <p class="note small" style="margin:8px 0 0">Match = 100 × (1 − d ÷ 4), where d is the square root of the weighted mean of squared gaps between the Taste Map and the perfume on each weighted dimension.</p>`;
    $("zqm-cat").innerHTML = `<div class="tablewrap" style="margin-top:8px"><table><tr><th>Perfume</th><th>House</th>${DIMS.map((d) => `<th>${d}</th>`).join("")}<th>Notes</th><th>Evidence</th><th>Catalogue check</th></tr>${CAT.map((f) => `<tr><td>${esc(f.name)}</td><td>${esc(f.house)}</td>${f.v.map((v) => `<td class="mono">${sg(v)}</td>`).join("")}<td class="small">${esc(f.notes.join(", "))}</td><td class="small">${f.ev}${f.ref ? ", reference list" : ""}</td><td class="small">${mismatch(f).length ? `<span class="pill bad">${esc(mismatch(f).join("; "))}</span>` : "consistent"}</td></tr>`).join("")}</table></div>
      <p class="note small">Near-duplicates: ${CAT.flatMap((f, i) => CAT.slice(i + 1).filter((g) => nearDup(f, g)).map((g) => `${f.name} and ${g.name} (${dist5(f.v, g.v).toFixed(2)})`)).map(esc).join("; ")}.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("zqm-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("zqm-filter").onchange = () => { onlyBad = $("zqm-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("zqm-c-" + k).onchange = () => { custom[k] = $("zqm-c-" + k).value; render(); }));
    render();
  });
})();
