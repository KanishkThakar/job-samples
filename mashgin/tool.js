/* Item recognition test set (demo). Synthetic checkout trays grouped by look-alike items, stacking and occlusion,
   new menu items and venue lighting, the correct items for each tray, and a scorer that runs any model release
   through a checkout rule (send the tray to staff if any item is below a confidence limit) and counts wrong items
   charged, items missed and trays sent to staff, by venue type. Brands, items and prices are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const money = (v) => (v < 0 ? "-$" : "$") + Math.abs(v).toFixed(2);

  // Synthetic catalog. Brand names are made up. Prices in USD, invented.
  const CAT = {};
  [["CH-SS", "Qorventa chips, sea salt", 2.49], ["CH-SV", "Qorventa chips, salt and vinegar", 2.49], ["CH-BBQ", "Qorventa chips, smoky BBQ", 2.79],
   ["CO-REG", "Zulbrix cola 500 ml", 3.29], ["CO-ZERO", "Zulbrix cola zero 500 ml", 3.29], ["WA-500", "Still water 500 ml", 2.19],
   ["BAR-HON", "Krenvali oat bar, honey", 1.99], ["BAR-COC", "Krenvali oat bar, cocoa", 1.99], ["SW-TUR", "Turkey club sandwich", 8.99],
   ["SW-VEG", "Veggie wrap", 7.99], ["FR-CUP", "Fruit cup", 4.49], ["COOK", "Cookie", 2.29], ["FR-APL", "Apple", 1.29],
   ["GD-NACHO", "Game-day nacho cup", 6.49], ["GD-PRETZEL", "Soft pretzel", 5.49]].forEach(([sku, name, price]) => (CAT[sku] = { name, price }));
  const LOOK = { "CH-SS": "CH-SV", "CH-SV": "CH-SS", "CH-BBQ": "CH-SS", "CO-REG": "CO-ZERO", "CO-ZERO": "CO-REG", "BAR-HON": "BAR-COC", "BAR-COC": "BAR-HON" };
  const NEAREST = { "GD-NACHO": "FR-CUP", "GD-PRETZEL": "COOK" }; // what a model that has never seen the new item tends to call it
  const BOTTLES = ["CO-REG", "CO-ZERO", "WA-500"], MAINS = ["SW-TUR", "SW-VEG"], PLAIN = ["SW-TUR", "SW-VEG", "WA-500", "FR-CUP", "COOK", "FR-APL", "CH-BBQ"];
  const GROUPS = ["Plain trays", "Look-alike items", "Stacking and occlusion", "New menu item", "Venue lighting"];
  const VENUES = ["Cafeteria", "Market", "Arena"];

  // Trays: each gold item carries the condition that makes it hard ("" = none).
  function makeTrays() {
    const r = rng(42), pick = (a) => a[Math.floor(r() * a.length)], T = [];
    const add = (group, venue, items, note) => T.push({ id: "T9" + String(T.length + 1).padStart(2, "0"), group, venue, items, note });
    for (let i = 0; i < 10; i++) add(GROUPS[0], VENUES[i % 3], [...Array(2 + Math.floor(r() * 3))].map(() => ({ sku: pick(PLAIN), cond: "" })), "Items laid apart, house lighting.");
    for (let i = 0; i < 10; i++) {
      const a = pick(Object.keys(LOOK)), both = i % 3 === 0;
      const items = [{ sku: a, cond: "look" }].concat(both ? [{ sku: LOOK[a], cond: "look" }] : [], [{ sku: pick(MAINS), cond: "" }]);
      add(GROUPS[1], VENUES[i % 3], items, both ? "Two flavors of the same pack side by side." : "One flavor of a pack that has a near-identical sibling.");
    }
    for (let i = 0; i < 10; i++) {
      const lying = i % 2 === 0;
      const items = lying ? [{ sku: pick(MAINS), cond: "" }, { sku: pick(BOTTLES), cond: "under" }, { sku: pick(["COOK", "FR-APL"]), cond: "" }]
        : [{ sku: "CH-BBQ", cond: "stack" }, { sku: "CH-BBQ", cond: "stack" }, { sku: pick(BOTTLES), cond: "" }];
      add(GROUPS[2], VENUES[i % 3], items, lying ? "A bottle lying on its side, half under a sandwich." : "Two identical chip bags stacked on top of each other.");
    }
    for (let i = 0; i < 8; i++) add(GROUPS[3], "Arena", [{ sku: i % 2 ? "GD-PRETZEL" : "GD-NACHO", cond: "new" }, { sku: pick(BOTTLES), cond: "" }].concat(i % 3 === 0 ? [{ sku: "COOK", cond: "" }] : []), "Item added to the menu on game day.");
    for (let i = 0; i < 10; i++) add(GROUPS[4], "Arena", [{ sku: pick(["CO-REG", "CO-ZERO", "CH-SS", "CH-SV"]), cond: "light" }, { sku: pick(PLAIN), cond: "light" }], "Warm arena concourse lighting, not the cafeteria light the model saw first.");
    return T;
  }
  const TRAYS = makeTrays();

  // Two synthetic releases. Both see the same "images": the random draws per item are shared, only the behaviour differs.
  const PROFILES = {
    "Model v1 (synthetic)": { swapLook: 0.35, lookConf: [0.7, 0.22], missUnder: 0.4, underConf: [0.55, 0.3], knowsNew: false, dupStack: 0.2, lightDrop: 0.2, lightSwap: 0.08, lightSwapConf: [0.6, 0.2] },
    "Model v2 (synthetic)": { swapLook: 0.12, lookConf: [0.7, 0.22], missUnder: 0.15, underConf: [0.6, 0.3], knowsNew: true, dupStack: 0.2, lightDrop: 0.02, lightSwap: 0.3, lightSwapConf: [0.84, 0.12] },
  };
  function simulate(P) {
    const out = {};
    for (const t of TRAYS) {
      const r = rng(7000 + +t.id.slice(1)), dets = [];
      t.items.forEach((it) => {
        const u = [r(), r(), r(), r()], base = 0.86 + 0.13 * u[0], conf = (lo, w) => +(lo + w * u[2]).toFixed(2);
        if (it.cond === "look" && u[1] < P.swapLook) dets.push({ sku: LOOK[it.sku], conf: conf(...P.lookConf) });
        else if (it.cond === "under" && u[1] < P.missUnder) { /* not seen at all */ }
        else if (it.cond === "under") dets.push({ sku: it.sku, conf: conf(...P.underConf) });
        else if (it.cond === "new" && !P.knowsNew) dets.push({ sku: NEAREST[it.sku], conf: conf(0.45, 0.4) });
        else if (it.cond === "new") dets.push({ sku: it.sku, conf: conf(0.72, 0.25) });
        else if (it.cond === "light" && LOOK[it.sku] && u[1] < P.lightSwap) dets.push({ sku: LOOK[it.sku], conf: conf(...P.lightSwapConf) });
        else if (it.cond === "light") dets.push({ sku: it.sku, conf: +(base - P.lightDrop * (0.5 + u[3])).toFixed(2) });
        else dets.push({ sku: it.sku, conf: +base.toFixed(2) });
        if (it.cond === "stack" && u[3] < P.dupStack) dets.push({ sku: it.sku, conf: +(0.8 + 0.15 * u[2]).toFixed(2) }); // the top bag counted twice
      });
      out[t.id] = dets;
    }
    return out;
  }
  const RELEASES = Object.fromEntries(Object.entries(PROFILES).map(([k, P]) => [k, simulate(P)]));

  // Scoring. A tray goes to staff if any detection is below the limit or names an unknown SKU; staff fix it, so it is
  // not charged wrong. Otherwise the customer is charged for exactly what the model saw.
  const count = (a) => a.reduce((m, s) => ((m[s] = (m[s] || 0) + 1), m), {});
  function scoreTray(t, dets, thr) {
    dets = Array.isArray(dets) ? dets : [];
    const assist = !dets.length || dets.some((d) => !CAT[d.sku] || !(+d.conf >= thr));
    const g = count(t.items.map((i) => i.sku)), p = count(dets.map((d) => d.sku));
    const wrong = [], missed = [];
    for (const s in p) for (let k = 0; k < p[s] - (g[s] || 0); k++) wrong.push(s);
    for (const s in g) for (let k = 0; k < g[s] - (p[s] || 0); k++) missed.push(s);
    const gold$ = t.items.reduce((a, i) => a + CAT[i.sku].price, 0), charged$ = dets.reduce((a, d) => a + (CAT[d.sku] ? CAT[d.sku].price : 0), 0);
    const charged = !assist;
    return { id: t.id, assist, wrong: charged ? wrong : [], missed: charged ? missed : [], diff: charged ? +(charged$ - gold$).toFixed(2) : 0, rawWrong: wrong, rawMissed: missed, dets };
  }
  function scoreRelease(rel, thr) {
    const rows = TRAYS.map((t) => ({ t, s: scoreTray(t, rel[t.id], thr) }));
    const agg = (rs) => ({ n: rs.length, assist: rs.filter((x) => x.s.assist).length, bad: rs.filter((x) => x.s.wrong.length || x.s.missed.length).length,
      wrong: rs.reduce((a, x) => a + x.s.wrong.length, 0), missed: rs.reduce((a, x) => a + x.s.missed.length, 0), diff: +rs.reduce((a, x) => a + x.s.diff, 0).toFixed(2),
      over: +rs.reduce((a, x) => a + Math.max(0, x.s.diff), 0).toFixed(2), under: +rs.reduce((a, x) => a + Math.min(0, x.s.diff), 0).toFixed(2) });
    return { rows, all: agg(rows), byVenue: VENUES.map((v) => [v, agg(rows.filter((x) => x.t.venue === v))]), byGroup: GROUPS.map((g) => [g, agg(rows.filter((x) => x.t.group === g))]) };
  }

  // Operating curve: trays sent to staff (x) against trays charged wrong (y) as the limit moves from 0.50 to 0.95.
  const THRS = Array.from({ length: 10 }, (_, i) => +(0.5 + 0.05 * i).toFixed(2));
  const COLORS = ["#8b93a7", "#2f5bea", "#c08a2c"];
  function curve(rels, thr) {
    const W = 560, H = 250, L = 44, B = 34, T = 10, R = 14, N = TRAYS.length;
    const pts = Object.entries(rels).map(([n, rel]) => [n, THRS.map((th) => { const a = scoreRelease(rel, th).all; return [a.assist, a.bad, th]; })]);
    const maxY = Math.max(4, ...pts.flatMap(([, p]) => p.map((q) => q[1]))) + 1;
    const x = (v) => L + (v / N) * (W - L - R), y = (v) => T + (1 - v / maxY) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Trays sent to staff against trays charged wrong">`;
    for (let v = 0; v <= maxY; v += Math.ceil(maxY / 5)) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    for (let v = 0; v <= N; v += 10) s += `<text x="${x(v)}" y="${H - 18}" font-size="11" text-anchor="middle" fill="#5d6170">${v}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">trays sent to staff (of ${N})</text><text x="12" y="${T + (H - T - B) / 2}" font-size="11" fill="#5d6170" transform="rotate(-90 12 ${T + (H - T - B) / 2})" text-anchor="middle">trays charged wrong</text>`;
    pts.forEach(([n, p], i) => {
      const c = COLORS[i % COLORS.length];
      s += `<path d="${p.map((q, k) => `${k ? "L" : "M"}${x(q[0]).toFixed(1)},${y(q[1]).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="2"/>`;
      p.forEach((q) => (s += `<circle cx="${x(q[0]).toFixed(1)}" cy="${y(q[1]).toFixed(1)}" r="${Math.abs(q[2] - thr) < 0.001 ? 6 : 3}" fill="${Math.abs(q[2] - thr) < 0.001 ? c : "#fff"}" stroke="${c}" stroke-width="1.6"><title>${esc(n)} at ${q[2].toFixed(2)}: ${q[0]} to staff, ${q[1]} charged wrong</title></circle>`));
    });
    return s + `</svg><div class="row small" style="gap:14px">${pts.map(([n], i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i % COLORS.length]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}<span class="note">Filled dot: the current limit. Lower left is better.</span></div>`;
  }

  const state = { rels: { ...RELEASES }, cur: Object.keys(RELEASES)[0] };
  const name = (s) => (CAT[s] ? CAT[s].name : `unknown SKU ${s}`);
  const table = (head, rows) => `<div class="tablewrap"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
  const aggRow = (label, a) => `<tr><td>${esc(label)}</td><td>${a.n}</td><td>${a.assist} <span class="note">(${a.n ? Math.round((100 * a.assist) / a.n) : 0}%)</span></td><td>${a.bad ? `<span class="pill bad">${a.bad}</span>` : '<span class="pill good">0</span>'}</td><td>${a.wrong}</td><td>${a.missed}</td><td class="mono">${money(a.over)} / ${money(a.under)}</td></tr>`;
  const HEAD = ["", "Trays", "Sent to staff", "Charged wrong", "Wrong items charged", "Items missed", "Overcharged / undercharged"];

  function render() {
    const thr = +document.getElementById("mg-thr").value; document.getElementById("mg-thr-v").textContent = thr.toFixed(2);
    document.getElementById("mg-tabs").innerHTML = Object.keys(state.rels).map((n) => `<button class="${n === state.cur ? "on" : ""}" data-r="${esc(n)}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#mg-tabs button").forEach((b) => (b.onclick = () => { state.cur = b.dataset.r; render(); }));
    const res = scoreRelease(state.rels[state.cur], thr), a = res.all;
    const firstName = Object.keys(state.rels)[0], first = state.cur === firstName ? null : scoreRelease(state.rels[firstName], thr);
    const regress = first ? res.rows.filter((x, i) => (x.s.wrong.length || x.s.missed.length) && !(first.rows[i].s.wrong.length || first.rows[i].s.missed.length)) : [];
    const fixed = first ? res.rows.filter((x, i) => !(x.s.wrong.length || x.s.missed.length) && (first.rows[i].s.wrong.length || first.rows[i].s.missed.length)) : [];
    document.getElementById("mg-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Wrong items charged</div><div class="stat">${a.wrong} <small>${a.bad} tray${a.bad === 1 ? "" : "s"} charged wrong in all</small></div><div class="note">Overcharged ${money(a.over)} in total.</div></div>
      <div class="card"><div class="label">Items missed</div><div class="stat">${a.missed} <small>not charged</small></div><div class="note">Undercharged ${money(-a.under)} in total, including look-alike swaps priced lower.</div></div>
      <div class="card"><div class="label">Trays sent to staff</div><div class="stat">${a.assist} <small>of ${a.n} (${Math.round((100 * a.assist) / a.n)}%)</small></div><div class="note">Any item below ${thr.toFixed(2)} confidence, or an unknown SKU.</div></div></div>
      ${first ? `<p class="small" style="margin-top:10px">Against ${esc(firstName)} at the same limit: <span class="pill good">${fixed.length} tray${fixed.length === 1 ? "" : "s"} fixed</span> <span class="pill bad">${regress.length} new tray${regress.length === 1 ? "" : "s"} charged wrong</span>${regress.length ? ` (${regress.map((x) => `${x.t.id}, ${esc(x.t.group.toLowerCase())}`).join("; ")})` : ""}</p>` : ""}`;
    document.getElementById("mg-venue").innerHTML = `<div class="label" style="margin-top:16px">By venue type</div>${table(HEAD, res.byVenue.map(([v, x]) => aggRow(v, x)).concat(aggRow("All trays", a)))}
      <div class="label" style="margin-top:16px">By tray group</div>${table(HEAD, res.byGroup.map(([g, x]) => aggRow(g, x)))}`;
    document.getElementById("mg-chart").innerHTML = `<div class="card" style="margin-top:16px"><div class="label">Moving the staff-help limit from 0.50 to 0.95</div>${curve(state.rels, thr)}</div>`;
    const bad = res.rows.filter((x) => x.s.wrong.length || x.s.missed.length);
    document.getElementById("mg-fail").innerHTML = `<div class="label" style="margin-top:16px">Trays charged wrong without staff help (${bad.length})</div>${bad.length ? bad.map(({ t, s }) => `<div class="case fail"><b>${t.id}</b> <span class="pill info">${esc(t.venue)}</span> <span class="pill warn">${esc(t.group)}</span> <span class="meta">${esc(t.note)}</span>
      <div class="small" style="margin-top:4px">On the tray: ${t.items.map((i) => esc(name(i.sku))).join(", ")}</div>
      <div class="small">Charged: ${s.dets.map((d) => `${esc(name(d.sku))} <span class="note">${(+d.conf).toFixed(2)}</span>`).join(", ") || "nothing"}</div>
      <div class="small">${s.wrong.map((w) => `<span class="pill bad">wrong: ${esc(name(w))}</span>`).join(" ")} ${s.missed.map((m) => `<span class="pill warn">missed: ${esc(name(m))}</span>`).join(" ")} <span class="note">tray total off by ${money(s.diff)}</span></div></div>`).join("") : '<p class="small"><span class="pill good">none</span> At this limit every tray is either charged correctly or sent to staff.</p>'}`;
    state.lastRows = res.rows; state.lastThr = thr;
  }

  function csv() {
    const rows = [["tray", "venue", "group", "sent_to_staff", "wrong_items", "missed_items", "total_diff_usd", "limit"]].concat(state.lastRows.map(({ t, s }) => [t.id, t.venue, t.group, s.assist, s.wrong.join("|"), s.missed.join("|"), s.diff, state.lastThr]));
    const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `mashgin-tray-scores-${state.cur.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`; a.click();
  }

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mg-catalog").innerHTML = `<details><summary>Catalog (${Object.keys(CAT).length} invented items) and the ${TRAYS.length} trays with their correct items</summary>
      ${table(["SKU", "Item", "Price", "Look-alike"], Object.entries(CAT).map(([k, c]) => `<tr><td class="mono">${k}</td><td>${esc(c.name)}${k.startsWith("GD-") ? ' <span class="pill info">new on game day</span>' : ""}</td><td class="mono">${money(c.price)}</td><td class="small">${LOOK[k] ? esc(CAT[LOOK[k]].name) : ""}</td></tr>`))}
      <div style="margin-top:10px">${table(["Tray", "Venue", "Group", "Correct items"], TRAYS.map((t) => `<tr><td class="mono">${t.id}</td><td>${t.venue}</td><td class="small">${esc(t.group)}</td><td class="small">${t.items.map((i) => esc(name(i.sku)) + (i.cond === "under" ? " (under the sandwich)" : i.cond === "stack" ? " (stacked)" : "")).join(", ")}</td></tr>`))}</div></details>`;
    document.getElementById("mg-ta").value = JSON.stringify(Object.fromEntries(Object.entries(RELEASES[Object.keys(RELEASES)[1]]).slice(0, 3)), null, 1);
    document.getElementById("mg-thr").oninput = render;
    document.getElementById("mg-csv").onclick = csv;
    document.getElementById("mg-score").onclick = () => {
      const msg = document.getElementById("mg-err"); msg.textContent = "";
      try {
        const j = JSON.parse(document.getElementById("mg-ta").value);
        if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("Expected an object: {\"T901\": [{\"sku\": \"SW-TUR\", \"conf\": 0.93}], ...}");
        const missing = TRAYS.filter((t) => !Array.isArray(j[t.id])).length;
        state.rels["My release"] = j; state.cur = "My release"; render();
        if (missing) msg.textContent = `${missing} tray${missing === 1 ? "" : "s"} had no detections in your JSON and count as sent to staff.`;
      } catch (e) { msg.textContent = e.message; }
    };
    render();
  });
})();
