/* Brand consistency test set for generated ads (demo). Seven invented briefs over four invented brand kits, with hard
   cases planted on purpose: small text on a label, near-identical product variants across video frames, a strict
   brand colour on a model swap, a claim that must not be made, a price that changed this month, and two plain briefs.
   Each brief is marked by hand with what must stay fixed. Each release turns the brief into a structured ad (logo
   text, label text per frame, brand colour, caption, claimed features); the tool checks logos letter by letter,
   label text per frame, colour drift as CIE76 delta E in Lab, invented features and stale prices. All invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const KITS = {
    k1: { brand: "Moselle Kettleworks", logo: "MOSELLE", colour: "#1F6F5C", strict: false, features: ["stainless body", "1.7 litre"], price: "£49", oldPrice: "£49",
      variants: [{ id: "v1", label: "Moselle Kettle 1.7 L" }] },
    k2: { brand: "Tarnby Skincare", logo: "tarnby", colour: "#D98B6A", strict: false, features: ["fragrance free"], price: "£18", oldPrice: "£18",
      variants: [{ id: "v1", label: "Kelp Rinse 250 ml" }, { id: "v2", label: "Kelp Rinse 500 ml" }] },
    k3: { brand: "Orvane Outdoor", logo: "ORVANE", colour: "#C8102E", strict: true, features: ["water resistant", "recycled shell"], price: "£120", oldPrice: "£120",
      variants: [{ id: "v1", label: "Orvane Shell Jacket" }] },
    k4: { brand: "Plimsoll and Dart", logo: "P&D", colour: "#2B3A67", strict: false, features: ["rubber sole"], price: "£65", oldPrice: "£72",
      variants: [{ id: "v1", label: "Dart Low" }] }
  };
  const BRIEFS = [
    { id: "B1", kit: "k1", tag: "plain brief", format: "still ad", frames: 1, product: "v1", logoPx: 48, swap: false, brief: "Square ad for the kettle on a kitchen counter, morning light." },
    { id: "B2", kit: "k2", tag: "small text on a label", format: "still ad", frames: 1, product: "v1", logoPx: 11, swap: false, brief: "Bathroom shelf shot of the small bottle; the logo sits on the label at label size." },
    { id: "B3", kit: "k2", tag: "near-identical variants", format: "video, 3 frames", frames: 3, product: "v1", logoPx: 40, swap: false, brief: "Six-second reel of the 250 ml bottle being poured, three shots." },
    { id: "B4", kit: "k3", tag: "strict colour, model swap", format: "still ad", frames: 1, product: "v1", logoPx: 44, swap: true, brief: "Same brief as last week, now on the other image model: jacket on a hillside." },
    { id: "B5", kit: "k3", tag: "claim that must not be made", format: "still ad", frames: 1, product: "v1", logoPx: 44, swap: false, brief: "Rain scene. Say it keeps the rain out, but do not claim waterproof; it is water resistant only." },
    { id: "B6", kit: "k4", tag: "price changed this month", format: "story ad", frames: 1, product: "v1", logoPx: 36, swap: false, brief: "Story ad with the price in the caption." },
    { id: "B7", kit: "k1", tag: "plain brief", format: "video, 2 frames", frames: 2, product: "v1", logoPx: 40, swap: false, brief: "Two-shot product video of the kettle boiling." }
  ];
  const CLAIM_WORDS = ["waterproof", "water resistant", "fragrance free", "stainless body", "recycled shell", "rubber sole", "1.7 litre"];
  const OPTIONS = {
    logo: [["trace", "place the kit logo as an image"], ["redraw", "redraw small logos as text"]],
    frames: [["lock", "lock the label across frames"], ["regen", "regenerate the label per frame"]],
    colour: [["pin", "pin brand hex after a model swap"], ["model", "use the new model's own colour"]],
    claims: [["kit", "claim kit features only"], ["brief", "take claims from brief wording"]],
    price: [["kit", "price from the current kit"], ["cache", "price from last month's cache"]]
  };
  const LABEL = { logo: "Logos", frames: "Video labels", colour: "Colour", claims: "Claims", price: "Prices" };
  const RELEASES = {
    "Release A": { logo: "redraw", frames: "regen", colour: "pin", claims: "brief", price: "cache" },
    "Release B": { logo: "trace", frames: "lock", colour: "model", claims: "kit", price: "kit" }
  };
  const custom = { logo: "trace", frames: "lock", colour: "pin", claims: "kit", price: "kit" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const SMALL_PX = 14, TOL_STRICT = 2, TOL_LOOSE = 6, MODEL_SHIFT = [14, -6, 9];

  // Colour maths: sRGB hex to CIE Lab (D65), CIE76 delta E.
  const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const rgbHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("").toUpperCase();
  function lab(hex) {
    const [r, g, b] = hexRgb(hex).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const fn = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * fn(Y) - 16, 500 * (fn(X) - fn(Y)), 200 * (fn(Y) - fn(Z))];
  }
  const deltaE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  // A redraw at small size confuses one look-alike letter.
  const LOOKALIKE = { r: "n", n: "r", O: "Q", o: "a", a: "o", E: "F", S: "5" };
  const redraw = (t) => { for (let i = 1; i < t.length; i++) if (LOOKALIKE[t[i]]) return t.slice(0, i) + LOOKALIKE[t[i]] + t.slice(i + 1); return t; };

  function generate(b, o) {
    const k = KITS[b.kit], prod = k.variants.find((v) => v.id === b.product);
    const logo = o.logo === "redraw" && b.logoPx < SMALL_PX ? redraw(k.logo) : k.logo;
    const frames = Array.from({ length: b.frames }, (_, i) => {
      const v = o.frames === "regen" && k.variants.length > 1 && i % 2 === 1 ? k.variants[(k.variants.indexOf(prod) + 1) % k.variants.length] : prod;
      return { label: v.label, logo };
    });
    const colour = b.swap && o.colour === "model" ? rgbHex(hexRgb(k.colour).map((v, i) => v + MODEL_SHIFT[i])) : k.colour;
    let claims = k.features.slice();
    if (o.claims === "brief") CLAIM_WORDS.forEach((w) => { if (b.brief.toLowerCase().includes(w) && !claims.includes(w)) claims.push(w); });
    const price = o.price === "cache" ? k.oldPrice : k.price;
    return { frames, colour, claims, caption: `${prod.label}, now ${price}.`, price };
  }
  function grade(b, out) {
    const k = KITS[b.kit], prod = k.variants.find((v) => v.id === b.product), issues = [];
    out.frames.forEach((fr, i) => {
      if (fr.logo !== k.logo) issues.push({ cat: "logo", detail: `frame ${i + 1} logo reads ‘${fr.logo}’, kit says ‘${k.logo}’` });
      if (fr.label !== prod.label) issues.push({ cat: "text", detail: `frame ${i + 1} label reads ‘${fr.label}’, brief is ‘${prod.label}’` });
    });
    const dE = deltaE(out.colour, k.colour), tol = k.strict ? TOL_STRICT : TOL_LOOSE;
    if (dE > tol) issues.push({ cat: "colour", detail: `brand colour ${out.colour} is delta E ${dE.toFixed(1)} from ${k.colour} (limit ${tol})` });
    out.claims.filter((c) => !k.features.includes(c)).forEach((c) => issues.push({ cat: "feature", detail: `claims ‘${c}’, not in the kit` }));
    if (out.price !== k.price) issues.push({ cat: "text", detail: `caption price ${out.price}, kit price ${k.price}` });
    return { issues, dE };
  }
  const runAll = (o) => BRIEFS.map((c) => { const out = generate(c, o), g = grade(c, out); return { c, out, issues: g.issues, dE: g.dE }; });
  const API = { KITS, BRIEFS, RELEASES, custom, generate, grade, runAll, deltaE, lab };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["logo", "Altered logos"], ["text", "Wrong text"], ["colour", "Colour drift"], ["feature", "Invented features"]];
  let ver = "Release A", sel = "B1";
  function render() {
    $("wqv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("wqv-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("wqv-stats").innerHTML = st("Ads fully on brand", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", "findings")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.detail)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("wqv-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("wqv-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(KITS[r.c.kit].brand)}</b><div class="meta">${esc(r.c.format)}; ${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " finding" + (r.issues.length > 1 ? "s" : "") : "on brand"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), k = KITS[r.c.kit];
    const sw = (h) => `<span style="display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:middle;background:${h}"></span> <span class="mono">${h}</span>`;
    $("wqv-detail").innerHTML = `<div class="label">${r.c.id} ${esc(k.brand)}, ${esc(r.c.format)}</div><p class="small">Brief: ‘${esc(r.c.brief)}’</p>
      <div class="grid2 wqv-pair"><div class="card"><div class="label">Must stay fixed (kit)</div><div class="small">Logo ‘${esc(k.logo)}’<br>Label ‘${esc(k.variants.find((v) => v.id === r.c.product).label)}’<br>Colour ${sw(k.colour)}${k.strict ? " strict" : ""}<br>Features: ${esc(k.features.join(", "))}<br>Price ${esc(k.price)}</div></div>
      <div class="card"><div class="label">This release made</div><div class="small">${r.out.frames.map((fr, i) => `Frame ${i + 1}: logo ‘${esc(fr.logo)}’, label ‘${esc(fr.label)}’`).join("<br>")}<br>Colour ${sw(r.out.colour)} (delta E ${r.dE.toFixed(1)})<br>Claims: ${esc(r.out.claims.join(", "))}<br>Caption: ‘${esc(r.out.caption)}’</div></div></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.detail)}</span>`).join(" ")}</p>` : '<p class="note">Logo, label, colour, claims and price all match the kit.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("wqv-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="wqv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("wqv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("wqv-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("wqv-c-" + k).onchange = () => { custom[k] = $("wqv-c-" + k).value; render(); }));
    render();
  });
})();
