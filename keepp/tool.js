/* Link-in-bio page regression test set (demo). Seven invented one-link pages across five designs, with hard cases planted
   on purpose: a booking slot shown to a visitor in another time zone, long Hindi and Japanese product names on a small
   phone card, a lead form answer with emoji, a QR code that still points at the page's old link, a page built by an AI
   assistant with its blocks in the wrong order, and plain pages. Each build renders every block at three phone widths
   (320, 360 and 390 px) in a simplified layout model, and the run lists which block broke, on which page and at which
   width. Pages, names and links are invented; nothing is fetched or rendered in a real browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const WIDTHS = [320, 360, 390], FONT = 17, PAGE_PAD = 16, ELL = "\u2026";
  const DESIGNS = { Pebble: 16, Ledger: 12, Bloom: 24, Mono: 8, Tide: 20 }; // card padding in px per invented design
  const PAGES = [
    { id: "P1", slug: "saltmere-surf", title: "Saltmere Surf Coach", design: "Pebble", tag: "time zone", why: "The coach books in UTC+05:30. This visitor is in UTC-03:00, so every slot must show in the visitor's clock.",
      owner: 330, visitor: -180, blocks: [["header", "Saltmere Surf Coach"], ["booking", [[2026, 12, 27, 7, 0], [2026, 12, 27, 18, 0]]], ["links", ["Lesson prices", "Board hire"]], ["chat", "Ask a question"]] },
    { id: "P2", slug: "kumhar-clay", title: "Kumhar Clay Studio", design: "Bloom", tag: "long Hindi name", why: "A long Hindi product name on a 2-line card. It must wrap or shorten without splitting a letter from its vowel sign.",
      blocks: [["header", "Kumhar Clay Studio"], ["product", "हाथ से बनी मिट्टी की सुगंधित मोमबत्ती, बड़ा आकार, उपहार डिब्बे और प्रमाणपत्र के साथ"], ["product", "Small clay diya"], ["form", "Custom order"]] },
    { id: "P3", slug: "aizome-totes", title: "Aizome Tote Works", design: "Mono", tag: "long Japanese name", why: "A long Japanese product name. Each character is about twice as wide as a Latin letter.",
      blocks: [["header", "Aizome Tote Works"], ["product", "手織りの藍染めコットントートバッグ・大きめサイズ・限定色・内ポケット付き"], ["product", "Indigo pouch"], ["links", ["Care guide"]]] },
    { id: "P4", slug: "crumbwell-bakes", title: "Crumbwell Bakes", design: "Ledger", tag: "emoji in form", why: "The lead form allows 40 characters. This answer is within 40 characters but has emoji.",
      blocks: [["header", "Crumbwell Bakes"], ["form", "Order enquiry", "Need 24 cupcakes 🧁🧁🧁 for Saturday 🎉🎉"], ["product", "Brownie box"]] },
    { id: "P5", slug: "rosemere-kitchen", title: "Rosemere Kitchen", design: "Tide", tag: "QR to old link", why: "The page was renamed from rosemere-cafe. The printed QR on the table cards still encodes the old link.",
      oldSlug: "rosemere-cafe", blocks: [["header", "Rosemere Kitchen"], ["card", "Winter menu", "winter-menu"], ["booking-lite", "Table bookings"], ["chat", "Ask about allergens"]] },
    { id: "P6", slug: "trellis-yoga", title: "Trellis Yoga Room", design: "Pebble", tag: "AI-built page", why: "An AI assistant built this page and put the links above the header and chat in the middle.",
      blocks: [["links", ["Class timetable", "Intro offer"]], ["header", "Trellis Yoga Room"], ["chat", "Message the studio"], ["product", "10-class pass"], ["form", "Waiting list"]] },
    { id: "P7", slug: "harrowby-prints", title: "Harrowby Print Studio", design: "Ledger", tag: "plain", why: "Nothing planted. Every build should pass.",
      blocks: [["header", "Harrowby Print Studio"], ["product", "A3 risograph print"], ["links", ["Commissions", "Shop"]], ["chat", "Say hello"]] },
  ];

  // Text model, product names at 17 px. Marks take no width; Devanagari 0.72em, CJK 1em, emoji 1.25em, space 0.3em, other 0.55em.
  const isMark = (ch) => /\p{M}/u.test(ch), isEmoji = (ch) => /\p{Extended_Pictographic}/u.test(ch);
  function cw(ch) { if (isMark(ch)) return 0; const c = ch.codePointAt(0); if (c >= 0x900 && c <= 0x97f) return 0.72; if ((c >= 0x3000 && c <= 0x9fff) || (c >= 0xff00 && c <= 0xffef)) return 1; if (isEmoji(ch)) return 1.25; if (ch === " ") return 0.3; return 0.55; }
  const trueWidth = (s) => Array.from(s).reduce((t, ch) => t + cw(ch) * FONT, 0);
  const latinWidth = (s) => s.length * 0.55 * FONT; // counts UTF-16 units at one Latin width each
  function clusters(s) { // base character plus its marks; a virama joins the next consonant
    const cps = Array.from(s), out = [];
    for (let i = 0; i < cps.length; i++) {
      let c = cps[i];
      while (i + 1 < cps.length && (isMark(cps[i + 1]) || c.endsWith("\u094D"))) { i++; c += cps[i]; }
      out.push(c);
    }
    return out;
  }
  function fitLines(text, avail) { return Math.max(1, Math.ceil(trueWidth(text) / avail - 1e-9)); }

  const OPTIONS = {
    tz: [["convert", "convert slots to the visitor's time zone"], ["owner", "show slots in the owner's clock"]],
    measure: [["script", "measure text per script"], ["latin", "measure every character as a Latin letter"]],
    cut: [["cluster", "shorten at a whole letter cluster"], ["codepoint", "shorten at any code point"]],
    limit: [["codepoints", "count form limits in characters"], ["units", "count form limits in UTF-16 units"]],
    qr: [["redirect", "keep old links as redirects after a rename"], ["drop", "drop old links on rename"]],
    order: [["normalise", "put the header first and chat last"], ["asgiven", "render blocks as given"]],
  };
  const LABEL = { tz: "Booking times", measure: "Card text width", cut: "Shortening long names", limit: "Form length limit", qr: "Renamed pages", order: "Block order" };
  const BUILDS = {
    "Build 1": { tz: "owner", measure: "latin", cut: "cluster", limit: "codepoints", qr: "drop", order: "asgiven" },
    "Build 2": { tz: "convert", measure: "script", cut: "codepoint", limit: "units", qr: "redirect", order: "normalise" },
  };
  const custom = Object.assign({}, BUILDS["Build 2"]);

  const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function slotText(slot, ownerOff, showOff) { // slot is in the owner's clock; returns it in a clock at showOff minutes from UTC
    const [y, mo, d, h, mi] = slot, utc = Date.UTC(y, mo - 1, d, h, mi) - ownerOff * 60000, t = new Date(utc + showOff * 60000);
    return `${DAY[t.getUTCDay()]} ${t.getUTCDate()} ${MON[t.getUTCMonth()]}, ${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
  }
  const off = (m) => `UTC${m < 0 ? "-" : "+"}${String(Math.floor(Math.abs(m) / 60)).padStart(2, "0")}:${String(Math.abs(m) % 60).padStart(2, "0")}`;

  function renderPage(P, b) {
    const issues = [], shown = [];
    const order = b.order === "normalise" ? [...P.blocks].sort((x, y) => (x[0] === "header" ? -1 : x[0] === "chat" ? 1 : 0) - (y[0] === "header" ? -1 : y[0] === "chat" ? 1 : 0)) : P.blocks;
    const hi = order.findIndex((x) => x[0] === "header"), ci = order.findIndex((x) => x[0] === "chat");
    if (hi !== 0) issues.push({ block: "header", where: "all widths", msg: `header is block ${hi + 1} of ${order.length}, not first` });
    if (ci >= 0 && ci !== order.length - 1) issues.push({ block: "chat", where: "all widths", msg: `chat is block ${ci + 1} of ${order.length}, not last` });
    order.forEach((B) => {
      const [kind, a, c] = B;
      if (kind === "booking") {
        a.forEach((s) => { const want = slotText(s, P.owner, P.visitor), got = b.tz === "convert" ? want : slotText(s, P.owner, P.owner);
          shown.push(["booking", `${got} (${off(P.visitor)})`]); if (got !== want) issues.push({ block: "booking", where: "all widths", msg: `slot shown as ${got}, visitor's time is ${want}` }); });
      } else if (kind === "product") {
        const pad = DESIGNS[P.design], row = [];
        WIDTHS.forEach((W) => {
          const avail = W - 2 * PAGE_PAD - 2 * pad, est = b.measure === "script" ? trueWidth : latinWidth;
          let text = a;
          if (est(a) > 2 * avail) {
            const room = 2 * avail - est(ELL), parts = b.cut === "cluster" ? clusters(a) : Array.from(a);
            let k = 0, w = 0; while (k < parts.length && w + est(parts[k]) <= room) { w += est(parts[k]); k++; }
            text = parts.slice(0, k).join("").replace(/[\s,]+$/u, "") + ELL;
          }
          const lines = fitLines(text, avail), body = text.endsWith(ELL) ? text.slice(0, -1) : text;
          const whole = clusters(a), joined = []; whole.reduce((s, x) => (joined.push(s + x), s + x), "");
          const brokenCluster = body !== a && !joined.some((p) => p.replace(/[\s,]+$/u, "") === body);
          row.push({ W, text, lines });
          if (lines > 2) issues.push({ block: "product card", where: `${W} px`, msg: `name runs to ${lines} lines on a 2-line card` });
          if (body !== a && fitLines(a, avail) <= 2) issues.push({ block: "product card", where: `${W} px`, msg: `name shortened although the full name fits in ${fitLines(a, avail)} lines` });
          if (brokenCluster) issues.push({ block: "product card", where: `${W} px`, msg: `shortened name ends inside a letter cluster ‘${body.slice(-2)}’` });
        });
        shown.push(["product", row]);
      } else if (kind === "form" && c) {
        const max = 40, n = b.limit === "codepoints" ? Array.from(c).length : c.length;
        const stored = n <= max ? c : b.limit === "codepoints" ? Array.from(c).slice(0, max).join("") : c.slice(0, max);
        const lost = stored !== c, lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(stored);
        shown.push(["form", { typed: c, stored: lone ? stored.replace(/[\uD800-\uDFFF]/g, "\uFFFD") : stored, cp: Array.from(c).length, units: c.length }]);
        if (lost) issues.push({ block: "lead form", where: "all widths", msg: `answer of ${Array.from(c).length} characters (${c.length} UTF-16 units) cut to ${stored.length} units${lone ? ", leaving half an emoji" : ""}` });
      } else if (kind === "card" && c) {
        const qr = `https://page.example/${P.oldSlug}/${c}`, live = `https://page.example/${P.slug}/${c}`, lands = b.qr === "redirect" ? live : null;
        shown.push(["qr", { qr, lands }]);
        if (lands !== live) issues.push({ block: "QR code", where: "printed card", msg: `QR opens ${qr}, which no longer exists` });
      }
    });
    return { P, order, issues, shown, ok: issues.length === 0 };
  }
  const run = (b) => PAGES.map((P) => renderPage(P, b));

  const $ = (id) => document.getElementById(id);
  let ver = "Build 1";
  function preview(R) {
    return `<div class="kpq-phone">${R.order.map((B) => {
      const k = B[0];
      if (k === "header") return `<div class="kpq-h">${esc(B[1])}</div>`;
      if (k === "links") return B[1].map((l) => `<div class="kpq-pill">${esc(l)}</div>`).join("");
      if (k === "chat") return `<div class="kpq-chat">${esc(B[1])}</div>`;
      if (k === "booking") return `<div class="kpq-card">Book a lesson</div>`;
      return `<div class="kpq-card">${esc(B[1])}</div>`;
    }).join("")}</div>`;
  }
  function detail(R) {
    return R.shown.map(([k, v]) => {
      if (k === "booking") return `<div class="small">Booking slot: <span class="mono">${esc(v)}</span></div>`;
      if (k === "product") return `<div class="kpq-wrap"><table class="small"><thead><tr><th>width</th><th>name as shown</th><th>lines</th></tr></thead><tbody>${v.map((r) => `<tr><td class="mono">${r.W} px</td><td>${esc(r.text)}</td><td class="mono">${r.lines}</td></tr>`).join("")}</tbody></table></div>`;
      if (k === "form") return `<div class="small">Typed: ${esc(v.typed)} <span class="note">(${v.cp} characters, ${v.units} UTF-16 units)</span><br>Stored: ${esc(v.stored)}</div>`;
      if (k === "qr") return `<div class="small">QR encodes <span class="mono">${esc(v.qr)}</span><br>Opens: <span class="mono">${v.lands ? esc(v.lands) : "none (page not found)"}</span></div>`;
      return "";
    }).join("<div style=\"height:6px\"></div>") || '<div class="small note">Links, chat and header only.</div>';
  }
  function render() {
    const names = [...Object.keys(BUILDS), "Custom"];
    $("kpq-tabs").innerHTML = names.map((n) => `<button class="${n === ver ? "on" : ""}" data-v="${n}">${n}</button>`).join("");
    $("kpq-custom").style.display = ver === "Custom" ? "" : "none";
    const b = ver === "Custom" ? custom : BUILDS[ver], A = run(b), base = run(BUILDS["Build 1"]);
    const issues = A.reduce((t, r) => t + r.issues.length, 0), blocks = new Set(); A.forEach((r) => r.issues.forEach((i) => blocks.add(i.block)));
    $("kpq-stats").innerHTML = [[`${A.filter((r) => r.ok).length}<small> / ${A.length}</small>`, "pages with no broken block"], [issues, "broken block checks"], [blocks.size, "kinds of block that broke"]]
      .map(([v, l]) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`).join("");
    if (ver === "Build 1") $("kpq-reg").innerHTML = "This is the first build; regressions are counted against it.";
    else { const fixed = A.filter((r, i) => r.ok && !base[i].ok).map((r) => r.P.id), broke = A.filter((r, i) => !r.ok && base[i].ok).map((r) => r.P.id);
      $("kpq-reg").innerHTML = `Against Build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`; }
    const all = []; A.forEach((r) => r.issues.forEach((i) => all.push([r.P, i])));
    $("kpq-list").innerHTML = `<div class="label">What broke and where</div>` + (all.length ? `<div class="kpq-wrap"><table class="small"><thead><tr><th>page</th><th>block</th><th>where</th><th>what</th></tr></thead><tbody>${all.map(([P, i]) => `<tr><td>${P.id} ${esc(P.title)}</td><td>${esc(i.block)}</td><td class="mono">${esc(i.where)}</td><td>${esc(i.msg)}</td></tr>`).join("")}</tbody></table></div>` : '<p class="note">Nothing broke on any page at any width.</p>');
    const onlyBad = $("kpq-filter").value === "bad";
    $("kpq-pages").innerHTML = A.filter((r) => !onlyBad || !r.ok).map((r) => `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${r.P.id} · ${esc(r.P.title)} <span class="mono small">page.example/${r.P.slug}</span></b><span><span class="pill info">${r.P.tag}</span> <span class="pill">${r.P.design} design</span> <span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "no broken block" : r.issues.length + " broken"}</span></span></div>
      <div class="small note" style="margin:4px 0">${esc(r.P.why)}</div>
      <div class="kpq-split"><div><div class="label">Block order as rendered</div>${preview(r)}</div><div><div class="label">Checks</div>${r.issues.length ? `<ul class="small" style="margin:4px 0;padding-left:18px">${r.issues.map((i) => `<li><b>${esc(i.block)}</b> at ${esc(i.where)}: ${esc(i.msg)}</li>`).join("")}</ul>` : '<p class="small" style="margin:4px 0"><span class="pill good">all checks pass</span></p>'}${detail(r)}</div></div></div>`).join("") || '<p class="note">Every page passes for this build.</p>';
  }
  function renderStatic() {
    $("kpq-custom").innerHTML = `<div class="label">Make your own build</div><div class="kpq-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="kpq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("kpq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("kpq-filter").onchange = render;
    Object.keys(OPTIONS).forEach((k) => ($("kpq-c-" + k).onchange = () => { custom[k] = $("kpq-c-" + k).value; render(); }));
    render();
  });
})();
