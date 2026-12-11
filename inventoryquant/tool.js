/* Contents inventory test set (demo). Six synthetic rooms from one claim: schematic room photos and typed claim
   lists, the correct items, categories and quantities for each, and a scorer that matches any release's item list
   to them and reports missed, extra, miscounted and mis-categorised items and the change in claim value. Rooms,
   items and replacement values are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (v) => (v < 0 ? "-$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US");
  // Gold item: [id, name, aliases, category, qty, unit replacement value (synthetic)]
  const G = (id, name, aliases, category, qty, unit) => ({ id, name, aliases, category, qty, unit });
  // Schematic photo shapes: [x, y, w, h, label, kind]; kind "ghost" is a reflection, "hid" is partly hidden.
  const ROOMS = [
    { id: "living", name: "Living room", source: "photo", note: "Second lamp is partly behind the sofa.",
      shapes: [[30, 120, 170, 60, "sofa"], [10, 90, 16, 90, "lamp"], [205, 100, 14, 60, "lamp", "hid"], [220, 135, 60, 30, "coffee table"], [290, 120, 50, 55, "armchair"], [345, 120, 50, 55, "armchair"], [150, 20, 120, 60, "TV 55 in"], [20, 20, 60, 60, "bookshelf"]],
      gold: [G("L1", "sofa", ["sofa", "couch"], "Furniture", 1, 900), G("L2", "floor lamp", ["lamp"], "Decor", 2, 80), G("L3", "coffee table", ["coffee table"], "Furniture", 1, 250), G("L4", "armchair", ["armchair", "accent chair"], "Furniture", 2, 400), G("L5", "television 55 in", ["tv", "television"], "Electronics", 1, 600), G("L6", "bookshelf", ["bookshelf", "bookcase"], "Furniture", 1, 180)] },
    { id: "kitchen", name: "Kitchen", source: "list", note: "“Set of 6” is six items; one toaster is in the pantry.",
      lines: ["Microwave x1", "4 dining chrs", "Set of 6 wine glasses", "Stand mixer, Kesterel (invented brand)", "Toaster - 2 (one in pantry)"],
      gold: [G("K1", "microwave", ["microwave"], "Appliances", 1, 150), G("K2", "dining chair", ["dining chair", "chair"], "Furniture", 4, 90), G("K3", "wine glass", ["wine glass"], "Kitchenware", 6, 12), G("K4", "stand mixer", ["mixer"], "Appliances", 1, 320), G("K5", "toaster", ["toaster"], "Appliances", 2, 45)] },
    { id: "bedroom", name: "Bedroom", source: "photo + list", note: "The TV is in both the photo and the list: count it once. “Bed frame + mattress” is two items.",
      shapes: [[120, 90, 150, 90, "bed"], [80, 110, 34, 34, "nightstand"], [276, 110, 34, 34, "nightstand"], [20, 30, 70, 50, "dresser"], [300, 20, 70, 45, "TV 32 in"]],
      lines: ["Queen bed frame + mattress", "Nightstands (pair)", "Dresser", "32in TV (also in photo)", "Winter coats x3"],
      gold: [G("D1", "bed frame", ["bed frame", "bed"], "Furniture", 1, 700), G("D2", "mattress", ["mattress"], "Furniture", 1, 500), G("D3", "nightstand", ["nightstand", "bedside table"], "Furniture", 2, 120), G("D4", "dresser", ["dresser", "chest of drawers"], "Furniture", 1, 350), G("D5", "television 32 in", ["tv", "television"], "Electronics", 1, 220), G("D6", "winter coat", ["coat"], "Clothing", 3, 150)] },
    { id: "garage", name: "Garage", source: "photo", note: "Seven boxes in two stacks; the back stack is partly hidden.",
      shapes: [[20, 130, 40, 30, "box"], [20, 98, 40, 30, "box"], [20, 66, 40, 30, "box"], [20, 34, 40, 30, "box"], [64, 130, 40, 30, "box", "hid"], [64, 98, 40, 30, "box", "hid"], [64, 66, 40, 30, "box", "hid"], [130, 110, 90, 50, "bicycle"], [225, 110, 90, 50, "bicycle"], [320, 120, 60, 40, "lawn mower"], [330, 40, 50, 30, "toolbox"]],
      gold: [G("G1", "storage box", ["box", "storage box", "bin"], "Household", 7, 20), G("G2", "bicycle", ["bicycle", "bike"], "Sporting goods", 2, 500), G("G3", "lawn mower", ["mower"], "Tools", 1, 350), G("G4", "toolbox", ["toolbox", "tool box", "tool chest"], "Tools", 1, 120)] },
    { id: "office", name: "Home office", source: "photo", note: "The wall mirror shows one monitor again.",
      shapes: [[60, 110, 200, 30, "desk"], [130, 145, 50, 40, "office chair"], [80, 60, 70, 45, "monitor"], [170, 60, 70, 45, "monitor"], [120, 95, 40, 12, "laptop"], [270, 100, 60, 40, "printer"], [300, 10, 90, 70, "mirror"], [315, 25, 55, 38, "monitor", "ghost"]],
      gold: [G("O1", "desk", ["desk"], "Furniture", 1, 300), G("O2", "office chair", ["office chair", "chair"], "Furniture", 1, 250), G("O3", "monitor", ["monitor", "display", "screen"], "Electronics", 2, 230), G("O4", "laptop", ["laptop", "notebook computer"], "Electronics", 1, 1100), G("O5", "printer", ["printer"], "Electronics", 1, 160), G("O6", "wall mirror", ["mirror"], "Decor", 1, 90)] },
    { id: "kids", name: "Kids' room", source: "list", note: "“About 40” books is 40; a pair of curtain panels is 2.",
      lines: ["Bunk bed", "Building block sets x5", "Kids bike", "Books, about 40", "Curtain panels (pair)"],
      gold: [G("C1", "bunk bed", ["bunk bed", "bed"], "Furniture", 1, 450), G("C2", "building block set", ["block set", "building block"], "Toys", 5, 40), G("C3", "kids bicycle", ["bike", "bicycle"], "Sporting goods", 1, 150), G("C4", "book", ["book"], "Books", 40, 8), G("C5", "curtain panel", ["curtain"], "Decor", 2, 35)] },
  ];
  const CAT_DEFAULT = { Furniture: 300, Electronics: 300, Appliances: 150, Decor: 60, Kitchenware: 15, Clothing: 80, Household: 20, Tools: 100, "Sporting goods": 200, Toys: 30, Books: 10 }; // value for items not in the gold list
  const sing = (w) => (/(box|glass)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w);
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).map(sing).join(" ");
  const aliasLen = (g, name) => { const n = " " + norm(name) + " "; return Math.max(0, ...g.aliases.filter((a) => n.includes(" " + norm(a) + " ")).map((a) => a.length)); };

  function score(release) {
    const rows = [], extras = [];
    for (const room of ROOMS) {
      const used = new Map(), items = release.filter((x) => x.room === room.id);
      for (const it of items) {
        // Prefer an unused gold item; longest alias first so "office chair" beats "chair".
        const cands = room.gold.filter((g) => aliasLen(g, it.name) > 0).sort((a, b) => aliasLen(b, it.name) - aliasLen(a, it.name));
        const g = cands.find((c) => !used.has(c.id));
        if (!g) { const dup = cands[0]; extras.push({ room, it, why: dup ? `second entry for ${dup.name} (${dup.id})` : "not in the correct list for this room", value: (+it.qty || 1) * (dup ? dup.unit : CAT_DEFAULT[it.category] || 100) }); continue; }
        used.set(g.id, it);
      }
      for (const g of room.gold) {
        const it = used.get(g.id);
        if (!it) { rows.push({ room, g, status: "missed", value: 0 }); continue; }
        const q = +it.qty, qtyOk = q === g.qty, catOk = norm(it.category) === norm(g.category);
        rows.push({ room, g, it, qtyOk, catOk, status: qtyOk && catOk ? "ok" : "wrong", value: (isNaN(q) ? 0 : q) * g.unit });
      }
    }
    const goldValue = ROOMS.reduce((s, r) => s + r.gold.reduce((a, g) => a + g.qty * g.unit, 0), 0);
    const relValue = rows.reduce((s, r) => s + r.value, 0) + extras.reduce((s, x) => s + x.value, 0);
    const missedValue = rows.filter((r) => r.status === "missed").reduce((s, r) => s + r.g.qty * r.g.unit, 0);
    const under = rows.filter((r) => r.it && +r.it.qty < r.g.qty).reduce((s, r) => s + (r.g.qty - r.it.qty) * r.g.unit, 0);
    const over = rows.filter((r) => r.it && +r.it.qty > r.g.qty).reduce((s, r) => s + (r.it.qty - r.g.qty) * r.g.unit, 0) + extras.reduce((s, x) => s + x.value, 0);
    return { rows, extras, goldValue, relValue, missedValue, under, over,
      n: rows.length, ok: rows.filter((r) => r.status === "ok").length, missed: rows.filter((r) => r.status === "missed").length,
      miscount: rows.filter((r) => r.it && !r.qtyOk).length, wrongCat: rows.filter((r) => r.it && !r.catOk).length };
  }

  // Two synthetic releases built from the gold list with realistic mistakes.
  const I = (room, name, category, qty) => ({ room, name, category, qty });
  const base = () => ROOMS.flatMap((r) => r.gold.map((g) => I(r.id, g.name, g.category, g.qty)));
  const edit = (list, room, name, patch) => { const x = list.find((i) => i.room === room && i.name === name); if (patch === null) list.splice(list.indexOf(x), 1); else Object.assign(x, patch); return list; };
  const R1 = base();
  edit(R1, "living", "floor lamp", { qty: 1 }); edit(R1, "garage", "storage box", { qty: 4 }); edit(R1, "office", "monitor", { qty: 3 });
  R1.push(I("bedroom", "TV 32in", "Electronics", 1)); edit(R1, "kitchen", "wine glass", { name: "wine glass set", qty: 1 }); edit(R1, "bedroom", "mattress", null);
  edit(R1, "kids", "book", { qty: 1 }); edit(R1, "kids", "curtain panel", { qty: 1 });
  const R2 = base();
  edit(R2, "living", "floor lamp", { qty: 1 }); R2.push(I("bedroom", "TV 32in", "Electronics", 1)); edit(R2, "bedroom", "winter coat", { category: "Furniture" });
  edit(R2, "kitchen", "toaster", { qty: 1 }); R2.push(I("living", "area rug", "Decor", 1));
  const RELEASES = { "Inventory v1 (synthetic)": R1, "Inventory v2 (synthetic)": R2 };

  function photo(room) {
    const W = 400, H = 190;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Schematic photo of the ${esc(room.name)}" style="background:#efe9dd;border-radius:8px"><rect x="0" y="${H - 40}" width="${W}" height="40" fill="#e2d8c6"/>${room.shapes.map(([x, y, w, h, label, kind]) => `<g opacity="${kind === "ghost" ? 0.35 : 1}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${label === "mirror" ? "#dfe9ef" : kind === "hid" ? "#b9ad98" : "#8e7f69"}" stroke="#5c5142" ${kind === "ghost" ? 'stroke-dasharray="3 2"' : ""}/>${label === "mirror" ? "" : `<text x="${x + w / 2}" y="${y + h / 2 + 4}" font-size="${Math.min(11, w / 4.5)}" text-anchor="middle" fill="#fff">${esc(label)}</text>`}</g>`).join("")}${room.shapes.some((s) => s[5] === "hid") && room.id === "living" ? `<rect x="190" y="118" width="22" height="64" fill="#8e7f69" stroke="#5c5142"/>` : ""}</svg>`;
  }
  const roomCard = (r) => `<div class="card iq-room"><div class="row" style="justify-content:space-between"><b>${esc(r.name)}</b><span class="pill info">${esc(r.source)}</span></div>${r.shapes ? photo(r) : ""}${r.lines ? `<div class="iq-list mono">${r.lines.map(esc).join("<br>")}</div>` : ""}<div class="note small">${esc(r.note)}</div>
    <details><summary class="small">Correct items</summary><div class="small">${r.gold.map((g) => `${g.qty} × ${esc(g.name)} <span class="note">${esc(g.category)}, $${g.unit} each</span>`).join("<br>")}</div></details></div>`;

  function show(rel, out) {
    let s; try { s = score(rel); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const diff = s.relValue - s.goldValue;
    out.innerHTML = `<div class="grid3" style="margin-top:14px">
      <div class="card"><div class="label">Items exactly right</div><div class="stat">${s.ok}/${s.n}</div><div class="note">${s.missed} missed · ${s.extras.length} extra · ${s.miscount} miscounted · ${s.wrongCat} wrong category</div></div>
      <div class="card"><div class="label">Claim value</div><div class="stat">${money(s.relValue)}</div><div class="note">Correct: ${money(s.goldValue)}</div></div>
      <div class="card"><div class="label">Payout error</div><div class="stat" style="color:${Math.abs(diff) < 1 ? "var(--good)" : "var(--bad)"}">${diff > 0 ? "+" : ""}${money(diff)}</div><div class="note">${(100 * diff / s.goldValue).toFixed(1)}% · under-claimed ${money(s.missedValue + s.under)}, over-claimed ${money(s.over)}</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Room</th><th>Right</th><th>Missed</th><th>Extra</th><th>Miscounted</th><th>Wrong category</th><th>Value vs correct</th></tr>${ROOMS.map((r) => { const rr = s.rows.filter((x) => x.room === r);
        const ex = s.extras.filter((x) => x.room === r), v = rr.reduce((a, x) => a + x.value, 0) + ex.reduce((a, x) => a + x.value, 0) - r.gold.reduce((a, g) => a + g.qty * g.unit, 0);
        const c = (n) => `<td class="mono">${n ? `<span class="pill bad">${n}</span>` : "0"}</td>`;
        return `<tr><td>${esc(r.name)}</td><td class="mono">${rr.filter((x) => x.status === "ok").length}/${rr.length}</td>${c(rr.filter((x) => x.status === "missed").length)}${c(ex.length)}${c(rr.filter((x) => x.it && !x.qtyOk).length)}${c(rr.filter((x) => x.it && !x.catOk).length)}<td class="mono">${v > 0 ? "+" : ""}${money(v)}</td></tr>`; }).join("")}</table></div>
      <div style="margin-top:14px"><div class="label">Every difference</div>${s.rows.filter((r) => r.status !== "ok").map((r) => `<div class="case fail small"><b>${esc(r.room.name)}</b> · ${esc(r.g.name)} (${r.g.id}): ${r.status === "missed" ? `<span class="pill bad">missed</span> ${r.g.qty} × $${r.g.unit}` : [r.qtyOk ? "" : `<span class="pill bad">qty</span> expected <span class="diff-add">${r.g.qty}</span> got <span class="diff-del">${esc(r.it.qty)}</span>`, r.catOk ? "" : `<span class="pill warn">category</span> expected <span class="diff-add">${esc(r.g.category)}</span> got <span class="diff-del">${esc(r.it.category)}</span>`].filter(Boolean).join(" ")}</div>`).join("")}
      ${s.extras.map((x) => `<div class="case fail small"><b>${esc(x.room.name)}</b> · <span class="pill warn">extra</span> ${esc(x.it.qty)} × ${esc(x.it.name)}: ${esc(x.why)}, adds ${money(x.value)}</div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("iq-rooms").innerHTML = ROOMS.map(roomCard).join("");
    const tabs = document.getElementById("iq-tabs"), ta = document.getElementById("iq-ta"), out = document.getElementById("iq-out");
    let cur = Object.keys(RELEASES)[0];
    const run = () => { let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of {room, name, category, qty}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } show(rel, out); };
    const draw = () => { tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 0).replace(/\},\{/g, "},\n{"); draw(); run(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 0).replace(/\},\{/g, "},\n{"); draw(); run();
    document.getElementById("iq-go").onclick = run;
  });
})();
