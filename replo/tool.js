/* Generated page checks (demo). Six synthetic products and ads, the landing pages two generator releases made for
   them (as block layouts), a small layout pass at 375 px and 1280 px, and a checker that flags missing prices, dead
   buttons, overflow and offers that differ from the ad. Each page also carries the issues planted in it, so the
   checker itself is scored. Products, ads, prices and links are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const WIDTHS = { mobile: 375, desktop: 1280 }, PAD = 16, GAP = 12, CHAR = 8.5; // CHAR: rough px per character of body text
  const P = (id, name, sku, price, ad) => ({ id, name, sku, price, ad });
  const PRODUCTS = [
    P("P1", "Trailhead water bottle, 1 L", "9-101", 32, { text: "20% off the Trailhead bottle today", pct: 20 }),
    P("P2", "Merino crew socks, 3 pack", "9-102", 27, { text: "The 3-pack for $27, free shipping", pct: 0, freeShip: true }),
    P("P3", "Ceramic pour-over set", "9-103", 48, { text: "15% off with code POUR15", pct: 15, code: "POUR15" }),
    P("P4", "Kids' rain jacket", "9-104", 55, { text: "$10 off every rain jacket", off: 10 }),
    P("P5", "Warm LED desk lamp", "9-105", 64, { text: "25% off desk lamps this week", pct: 25 }),
    P("P6", "Yoga mat, 6 mm", "9-106", 40, { text: "Free carry strap with every mat", pct: 0, mention: ["strap"] }),
  ];
  const sale = (p) => Math.round((p.price * (1 - (p.ad.pct || 0) / 100) - (p.ad.off || 0)) * 100) / 100;
  const usd = (v) => "$" + v.toFixed(2);
  // A correct page for a product; releases below change it.
  function base(p) {
    const s = sale(p), offer = p.ad.code ? `${p.ad.pct}% off with code ${p.ad.code}.` : p.ad.pct ? `${p.ad.pct}% off this week.` : p.ad.off ? `$${p.ad.off} off.` : p.ad.freeShip ? "Free shipping." : "Free carry strap included.";
    return [{ t: "h1", text: p.name }, { t: "img", w: "100%" }, { t: "price", text: s !== p.price ? `${usd(s)} (was ${usd(p.price)})` : usd(s) }, { t: "p", text: offer },
      { t: "btn", label: "Add to cart", href: `/cart/add?sku=${p.sku}` }, { t: "row", cols: [160, 160, 160], wrap: true }, { t: "btn", label: "See reviews", href: "#reviews" }, { t: "p", id: "reviews", text: "4.6 out of 5 from 212 reviews." }];
  }
  const edit = (blocks, fn) => { const b = JSON.parse(JSON.stringify(blocks)); fn(b); return b; };
  const RELEASES = {
    "Generator v1 (synthetic)": {
      P1: { blocks: edit(base(PRODUCTS[0]), (b) => (b[2].hide = "mobile")), planted: [["price", "mobile"]] },
      P2: { blocks: edit(base(PRODUCTS[1]), (b) => (b[3].text = "Free shipping on orders over $50.")), planted: [["offer", "both"]] },
      P3: { blocks: edit(base(PRODUCTS[2]), (b) => (b[3].text = "15% off with code POUR10.")), planted: [["offer", "both"]] },
      P4: { blocks: edit(base(PRODUCTS[3]), (b) => (b[5] = { t: "row", cols: [180, 180, 180], wrap: false })), planted: [["overflow", "mobile"]] },
      P5: { blocks: edit(base(PRODUCTS[4]), (b) => (b[4].href = "#")), planted: [["button", "both"]] },
      P6: { blocks: edit(base(PRODUCTS[5]), (b) => (b[3].text = "Strap included, details at https://yogamat.example/offers/free-carry-strap-with-every-mat")), planted: [["overflow", "mobile"]] },
    },
    "Generator v2 (synthetic)": {
      P1: { blocks: base(PRODUCTS[0]), planted: [] }, P2: { blocks: base(PRODUCTS[1]), planted: [] }, P3: { blocks: base(PRODUCTS[2]), planted: [] },
      P4: { blocks: base(PRODUCTS[3]), planted: [] }, P5: { blocks: base(PRODUCTS[4]), planted: [] },
      P6: { blocks: edit(base(PRODUCTS[5]), (b) => { b.splice(5, 1, { t: "table", w: 720 }); b.pop(); }), planted: [["overflow", "mobile"], ["button", "both"]] },
    },
  };

  // Layout pass: width of each visible block at a viewport width (content box = viewport minus padding).
  function layout(blocks, W) {
    const cw = W - 2 * PAD, key = W < 768 ? "mobile" : "desktop";
    return blocks.filter((b) => b.hide !== key).map((b) => {
      let w;
      if (b.t === "row") w = b.wrap ? Math.max(...b.cols) : b.cols.reduce((s, c) => s + c, 0) + GAP * (b.cols.length - 1);
      else if (b.t === "img" || b.t === "table") w = typeof b.w === "number" ? b.w : cw;
      else { const tok = Math.max(...String(b.text || b.label || "").split(/\s+/).map((x) => x.length * CHAR)); w = tok > cw ? tok : cw; } // words wrap; one unbroken token cannot
      return { b, w: Math.round(w), over: Math.round(w) > cw };
    });
  }
  function check(p, blocks) {
    const issues = [];
    for (const [key, W] of Object.entries(WIDTHS)) {
      const L = layout(blocks, W), vis = L.map((x) => x.b), text = vis.map((b) => (b.text || "") + " " + (b.label || "")).join(" "), add = (type, msg) => issues.push({ type, width: key, msg });
      const prices = vis.filter((b) => b.t === "price");
      if (!prices.length) add("price", "no price visible");
      else { const m = String(prices[0].text).match(/\$\s?([\d,]+(?:\.\d+)?)/); const v = m ? parseFloat(m[1].replace(/,/g, "")) : NaN; if (Math.abs(v - sale(p)) > 0.005) add("offer", `shows ${isNaN(v) ? "no amount" : usd(v)}, the ad promises ${usd(sale(p))}`); }
      if (p.ad.code && !text.includes(p.ad.code)) add("offer", `ad code ${p.ad.code} not on the page`);
      const pcts = [...text.matchAll(/(\d+)% off/g)].map((m) => +m[1]).filter((x) => x !== p.ad.pct); if (pcts.length) add("offer", `page says ${pcts[0]}% off, the ad says ${p.ad.pct || 0}%`);
      (p.ad.mention || []).forEach((w) => { if (!text.toLowerCase().includes(w)) add("offer", `ad mentions "${w}", the page does not`); });
      if (p.ad.freeShip && !/free shipping/i.test(text)) add("offer", "ad promises free shipping, the page does not");
      vis.filter((b) => b.t === "btn").forEach((b) => {
        const h = String(b.href || "").trim();
        if (!h || h === "#" || /^javascript:/i.test(h)) add("button", `"${b.label}" goes nowhere`);
        else if (h.startsWith("#") && !blocks.some((x) => x.id === h.slice(1))) add("button", `"${b.label}" points to #${h.slice(1)}, which is not on the page`);
        else if (/sku=/.test(h) && !h.endsWith("sku=" + p.sku)) add("button", `"${b.label}" adds a different product`);
      });
      if (!vis.some((b) => b.t === "btn" && /cart|buy/i.test(b.label))) add("button", "no add-to-cart button");
      L.filter((x) => x.over).forEach((x) => add("overflow", `${x.b.t} is ${x.w} px wide, the screen has ${W - 2 * PAD} px`));
    }
    return issues;
  }
  // Compare checker output with the issues planted in the page.
  function grade(found, planted) {
    const hit = (t, w) => found.some((f) => f.type === t && (w === "both" ? true : f.width === w));
    const caught = planted.filter(([t, w]) => hit(t, w)), missed = planted.filter(([t, w]) => !hit(t, w));
    const fa = found.filter((f) => !planted.some(([t, w]) => t === f.type && (w === "both" || w === f.width)));
    return { caught, missed, fa };
  }
  function runRelease(name) {
    return PRODUCTS.map((p) => { const pg = RELEASES[name][p.id], found = check(p, pg.blocks); return { p, pg, found, g: grade(found, pg.planted) }; });
  }

  function frame(blocks, W, scale) {
    const L = layout(blocks, W), cw = (W - 2 * PAD) * scale, x0 = PAD * scale, H = { h1: 18, img: 58, price: 14, p: 14, btn: 18, row: 34, table: 40 };
    let y = 8, body = "";
    for (const x of L) {
      const h = H[x.b.t] || 14, w = x.w * scale, dead = x.b.t === "btn" && (() => { const hh = String(x.b.href || ""); return !hh || hh === "#" || (hh.startsWith("#") && !blocks.some((q) => q.id === hh.slice(1))); })();
      const fill = { img: "#e8eefe", price: "#e3f4ea", btn: "#17181c", row: "#f3f1ea", table: "#f3f1ea" }[x.b.t] || "#ecebe5";
      body += `<rect x="${x0}" y="${y}" width="${Math.min(w, cw)}" height="${h}" rx="3" fill="${fill}" ${dead ? 'stroke="#b3261e" stroke-width="2"' : ""}/>`;
      if (x.over) body += `<rect x="${x0 + cw}" y="${y}" width="${w - cw}" height="${h}" fill="#b3261e" opacity=".75"/>`;
      const label = x.b.t === "price" ? x.b.text : x.b.t === "btn" ? x.b.label : x.b.t === "row" ? `${x.b.cols.length} tiles${x.b.wrap ? "" : ", no wrap"}` : x.b.t === "img" || x.b.t === "table" ? x.b.t : String(x.b.text).slice(0, Math.floor(cw / 5.6));
      body += `<text x="${x0 + 4}" y="${y + h / 2 + 3.5}" font-size="9.5" fill="${x.b.t === "btn" ? "#fff" : "#17181c"}">${esc(label)}</text>`;
      y += h + 6;
    }
    const FW = W * scale;
    return { w: FW + 140, svg: `<rect x="0" y="0" width="${FW}" height="${y + 4}" fill="#fff" stroke="#17181c"/>${body}<line x1="${FW}" x2="${FW}" y1="0" y2="${y + 4}" stroke="#17181c"/>`, h: y + 4 };
  }
  function wire(blocks) {
    const m = frame(blocks, WIDTHS.mobile, 0.6), d = frame(blocks, WIDTHS.desktop, 0.3), H = Math.max(m.h, d.h) + 22, W = m.w + d.w;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;font-family:var(--sans)" role="img" aria-label="Page wireframe at mobile and desktop width"><text x="0" y="12" font-size="11" fill="#5d6170">375 px</text><text x="${m.w}" y="12" font-size="11" fill="#5d6170">1280 px</text><g transform="translate(0,18)">${m.svg}</g><g transform="translate(${m.w},18)">${d.svg}</g></svg><div class="note small">Red past the edge: overflow. Red outline: a button that goes nowhere.</div>`;
  }

  let current = Object.keys(RELEASES)[1];
  const TYPES = { price: "Missing price", button: "Dead button", overflow: "Overflow", offer: "Offer mismatch" };
  function render() {
    const $ = (id) => document.getElementById(id), rows = runRelease(current);
    const all = rows.flatMap((r) => r.found), planted = rows.reduce((s, r) => s + r.pg.planted.length, 0), caught = rows.reduce((s, r) => s + r.g.caught.length, 0), fa = rows.reduce((s, r) => s + r.g.fa.length, 0);
    const clean = rows.filter((r) => !r.found.length).length;
    $("rp-stats").innerHTML = `<div class="card"><div class="label">Pages with no flags</div><div class="stat">${clean}/${rows.length}</div></div>` +
      Object.entries(TYPES).map(([k, l]) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${all.some((f) => f.type === k) ? "var(--bad)" : "var(--good)"}">${new Set(all.filter((f) => f.type === k).map((f) => f.msg + f.width)).size}</div><div class="note">${["mobile", "desktop"].map((w) => `${all.filter((f) => f.type === k && f.width === w).length} at ${WIDTHS[w]} px`).join(" · ")}</div></div>`).join("") +
      `<div class="card"><div class="label">Checker against planted issues</div><div class="stat">${caught}/${planted}</div><div class="note">${fa} false alarms</div></div>`;
    $("rp-rows").innerHTML = `<table><tr><th>Page</th><th>Ad</th><th>375 px</th><th>1280 px</th><th>Checker vs planted</th></tr>${rows.map((r) => `<tr><td><b>${r.p.id}</b> ${esc(r.p.name)}<div class="note small">list ${usd(r.p.price)} · sku ${r.p.sku}</div></td><td class="small">“${esc(r.p.ad.text)}”</td>${["mobile", "desktop"].map((w) => `<td class="small">${r.found.filter((f) => f.width === w).map((f) => `<span class="pill bad">${TYPES[f.type]}</span> ${esc(f.msg)}`).join("<br>") || '<span class="pill good">clean</span>'}</td>`).join("")}<td class="small">${r.pg.planted.length ? `${r.g.caught.length}/${r.pg.planted.length} caught` : "nothing planted"}${r.g.missed.length ? `<br><span class="pill warn">missed</span> ${r.g.missed.map(([t]) => TYPES[t].toLowerCase()).join(", ")}` : ""}${r.g.fa.length ? `<br><span class="pill info">false alarm</span>` : ""}</td></tr>`).join("")}</table>`;
    pick();
  }
  function pick() {
    const $ = (id) => document.getElementById(id), id = $("rp-page").value, pg = RELEASES[current][id];
    $("rp-ta").value = JSON.stringify(pg.blocks, null, 1); show();
  }
  function show() {
    const $ = (id) => document.getElementById(id), p = PRODUCTS.find((x) => x.id === $("rp-page").value); let blocks;
    try { blocks = JSON.parse($("rp-ta").value); if (!Array.isArray(blocks)) throw new Error("expected a list of blocks"); } catch (e) { $("rp-one").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const found = check(p, blocks);
    $("rp-one").innerHTML = `<div class="small" style="margin-bottom:8px">Ad: “${esc(p.ad.text)}” · list price ${usd(p.price)} · the page should show <b>${usd(sale(p))}</b></div>${wire(blocks)}<div style="margin-top:8px">${found.length ? found.map((f) => `<div class="small"><span class="pill bad">${TYPES[f.type]}</span> ${WIDTHS[f.width]} px: ${esc(f.msg)}</div>`).join("") : '<span class="pill good">no flags at either width</span>'}</div>`;
  }
  function tabs() {
    document.getElementById("rp-tabs").innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.getElementById("rp-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("rp-page").innerHTML = PRODUCTS.map((p) => `<option value="${p.id}">${p.id} ${esc(p.name)}</option>`).join("");
    document.getElementById("rp-page").value = "P6";
    document.getElementById("rp-page").onchange = pick; document.getElementById("rp-go").onclick = show;
    tabs(); render();
  });
})();
