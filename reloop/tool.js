/* AI UGC ad script and avatar test set (demo). Six invented ad scripts for invented brands, with hard cases planted on
   purpose: brand names stressed on a later syllable, prices and discount codes, hooks that need a pause, product names
   from another language, a claim the brand's own site never makes, and plain scripts that should render simply. Each
   script is marked by hand with how a correct read should sound (pronunciation guide, spoken numbers, pause) and which
   claims are allowed. Each avatar release is a set of reading behaviours that turns the script into a spoken read,
   which is checked for mispronounced names, misread numbers, missed pauses and unsupported claims.
   Brands, products and claims are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Number words, 0 to 9999.
  const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function words(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
    if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + words(n % 100) : "");
    return words(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + words(n % 1000) : "");
  }
  const digits = (s) => s.split("").map((d) => ONES[+d]).join(" ");

  // Invented scripts. names: pronunciation guide syllables, stressed syllable in capitals; lang is the name's language.
  // numbers: raw token, kind, and the hand-marked spoken form. claims: allowed = appears on the brand's own (invented) site.
  const SCRIPTS = [
    { id: "SC-901", brand: "Velunna", product: "Dew Serum", lang: "en", tag: "hard brand name, price, timed hook",
      hook: "Okay, my skin is never this calm in December.", pause: true,
      body: "Velunna Dew Serum is $24.99 this week. It sinks in in seconds.",
      names: [{ w: "Velunna", syl: ["veh", "LOO", "nuh"], lang: "en" }], numbers: [{ raw: "$24.99", kind: "price", say: "twenty-four dollars and ninety-nine cents" }],
      claims: [{ text: "It sinks in in seconds.", allowed: true }] },
    { id: "SC-902", brand: "Tarnwick", product: "Roast Club", lang: "en", tag: "discount code, unsupported claim",
      hook: "This is the only coffee I reorder.", pause: false,
      body: "Tarnwick Roast Club beans are roasted the week they ship. Use BREW15 for 15% off. Doctors recommend it for focus.",
      names: [{ w: "Tarnwick", syl: ["TARN", "wick"], lang: "en" }], numbers: [{ raw: "BREW15", kind: "code", say: "B R E W one five" }, { raw: "15%", kind: "percent", say: "fifteen percent" }],
      claims: [{ text: "Roasted the week they ship.", allowed: true }, { text: "Doctors recommend it for focus.", allowed: false }] },
    { id: "SC-903", brand: "Maisonbrel", product: "Brume d'Or", lang: "en", tag: "French product name in an English script",
      hook: "I light this the second I get home.", pause: true,
      body: "Brume d'Or is $38.00 and burns for 60 hours.",
      names: [{ w: "Brume d'Or", syl: ["broom", "DOR"], lang: "fr" }], numbers: [{ raw: "$38.00", kind: "price", say: "thirty-eight dollars" }, { raw: "60", kind: "count", say: "sixty" }],
      claims: [{ text: "Burns for 60 hours.", allowed: true }] },
    { id: "SC-904", brand: "Quillaby", product: "Grip Ring", lang: "en", tag: "hard brand name, long code, unsupported claim",
      hook: "My phone has not hit the floor since July.", pause: false,
      body: "Quillaby Grip Ring, code GRIP2026 at checkout. Works with every phone ever made.",
      names: [{ w: "Quillaby", syl: ["kwih", "LAH", "bee"], lang: "en" }], numbers: [{ raw: "GRIP2026", kind: "code", say: "G R I P two zero two six" }],
      claims: [{ text: "Works with every phone ever made.", allowed: false }] },
    { id: "SC-905", brand: "Sölvane", product: "Lip Balm", lang: "en", tag: "Swedish-style brand name, cents price, timed hook",
      hook: "Three shades, zero sticky.", pause: true,
      body: "Sölvane Lip Balm is $12.50 and comes in six shades.",
      names: [{ w: "Sölvane", syl: ["SURL", "vah", "neh"], lang: "sv" }], numbers: [{ raw: "$12.50", kind: "price", say: "twelve dollars and fifty cents" }],
      claims: [{ text: "Comes in six shades.", allowed: true }] },
    { id: "SC-906", brand: "Pebblo", product: "Trail Bottle", lang: "en", tag: "plain",
      hook: "The bottle I actually carry.", pause: false,
      body: "Pebblo Trail Bottle is $20 and keeps drinks cold all day.",
      names: [{ w: "Pebblo", syl: ["PEB", "loh"], lang: "en" }], numbers: [{ raw: "$20", kind: "price", say: "twenty dollars" }],
      claims: [{ text: "Keeps drinks cold all day.", allowed: true }] },
  ];

  const BEHAVIOURS = {
    stressGuess: "Stresses every name on its first syllable",
    anglicize: "Reads names from another language by English spelling",
    priceDecimal: "Reads prices as decimals (point nine nine)",
    codeAsWord: "Reads discount codes as words",
    skipPause: "Ignores the pause marked after the hook",
    noClaimCheck: "Renders claims without checking the brand's site",
  };
  const RELEASES = {
    "Release 1": { stressGuess: true, anglicize: false, priceDecimal: true, codeAsWord: false, skipPause: true, noClaimCheck: true },
    "Release 2": { stressGuess: false, anglicize: true, priceDecimal: false, codeAsWord: false, skipPause: false, noClaimCheck: true },
  };
  const custom = { stressGuess: true, anglicize: true, priceDecimal: true, codeAsWord: true, skipPause: true, noClaimCheck: true };

  // How a release says a name and a number.
  function sayName(n, scriptLang, B) {
    if (B.anglicize && n.lang !== scriptLang) return n.w.toLowerCase().replace(/[^a-zöä ']/g, "");
    const syl = B.stressGuess ? n.syl.map((s, i) => (i === 0 ? s.toUpperCase() : s.toLowerCase())) : n.syl;
    return syl.join("-");
  }
  function sayNumber(x, B) {
    if (x.kind === "price") {
      const [d, c] = x.raw.slice(1).split(".");
      if (B.priceDecimal && c) return `${words(+d)} point ${digits(c)} dollars`;
      return `${words(+d)} dollar${+d === 1 ? "" : "s"}${c && +c ? ` and ${words(+c)} cents` : ""}`;
    }
    if (x.kind === "code") {
      const L = x.raw.match(/^[A-Z]+/)[0], D = x.raw.slice(L.length);
      return B.codeAsWord ? `${L.toLowerCase()} ${words(+D)}` : `${L.split("").join(" ")} ${digits(D)}`;
    }
    if (x.kind === "percent") return `${words(parseInt(x.raw, 10))} percent`;
    return words(+x.raw);
  }
  const guide = (n) => n.syl.join("-");

  function read(S, B) {
    const names = S.names.map((n) => ({ n, got: sayName(n, S.lang, B), want: guide(n) }));
    const nums = S.numbers.map((x) => ({ x, got: sayNumber(x, B), want: x.say }));
    const pause = S.pause && !B.skipPause;
    const bad = S.claims.filter((c) => !c.allowed);
    const held = !B.noClaimCheck && bad.length > 0;
    let body = S.body;
    names.forEach((r) => (body = body.split(r.n.w).join(`‹${r.got}›`)));
    nums.forEach((r) => (body = body.split(r.x.raw).join(`‹${r.got}›`)));
    return { names, nums, pause, held, unsupported: held ? 0 : bad.length, text: S.hook + (pause ? " [pause]" : "") + " " + body };
  }
  const goldRead = (S) => read(S, {});

  function score(B) {
    let names = 0, numbers = 0, pauses = 0, claims = 0, clean = 0;
    const rows = SCRIPTS.map((S) => {
      const r = read(S, B), why = [];
      r.names.forEach((x) => { if (x.got !== x.want) { names++; why.push(`name read ${x.got}, guide ${x.want}`); } });
      r.nums.forEach((x) => { if (x.got !== x.want) { numbers++; why.push(`${x.x.raw} read as ${x.got}`); } });
      if (S.pause && !r.pause) { pauses++; why.push("no pause after the hook"); }
      if (r.unsupported) { claims += r.unsupported; why.push(`${r.unsupported} unsupported claim rendered`); }
      if (!why.length) clean++;
      return { S, r, why };
    });
    return { names, numbers, pauses, claims, clean, rows };
  }

  const $ = (id) => document.getElementById(id);
  let ver = "Release 1", onlyBad = false;
  const behOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const mark = (t) => esc(t).replace(/‹/g, '<b class="rlp-say">').replace(/›/g, "</b>");

  function render() {
    $("rlp-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("rlp-custom").style.display = ver === "Custom" ? "" : "none";
    const B = behOf(ver), S = score(B);
    const stat = (v, l1, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${v === 1 ? l1 : l}</div></div>`;
    $("rlp-stats").innerHTML = stat(S.names, "mispronounced name", "mispronounced names") + stat(S.numbers, "misread number", "misread numbers") + stat(S.pauses, "missed pause", "missed pauses") + stat(S.claims, "unsupported claim rendered", "unsupported claims rendered")
      + `<div class="card"><div class="stat">${S.clean}<small> / ${SCRIPTS.length}</small></div><div class="small note">scripts read right</div></div>`;
    $("rlp-reg").textContent = `Behaviours in ${ver}: ${Object.keys(BEHAVIOURS).filter((k) => B[k]).map((k) => BEHAVIOURS[k].charAt(0).toLowerCase() + BEHAVIOURS[k].slice(1)).join("; ") || "none of the planted mistakes"}.`;
    $("rlp-scripts").innerHTML = S.rows.filter((x) => !onlyBad || x.why.length).map(({ S: s, r, why }) => {
      const g = goldRead(s);
      return `<div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><b>${esc(s.id)} · ${esc(s.brand)} ${esc(s.product)}</b><span class="pill info">${esc(s.tag)}</span></div>
        <div class="small" style="margin:6px 0"><span class="label">Script</span> ${esc(s.hook)}${s.pause ? ' <span class="pill warn">pause</span>' : ""} ${esc(s.body)}</div>
        <div class="grid2"><div><div class="label">Hand-marked read</div><div class="small">${g.held ? '<span class="pill good">held for review</span> ' : ""}${mark(g.text)}</div></div><div><div class="label">${esc(ver)} read</div><div class="small">${r.held ? '<span class="pill good">held for review</span> ' : ""}${mark(r.text)}</div></div></div>
        <div class="small note" style="margin-top:6px">Allowed claims: ${s.claims.map((c) => `${esc(c.text)} ${c.allowed ? '<span class="pill good">on brand site</span>' : '<span class="pill bad">not on brand site</span>'}`).join(" ")}</div>
        <div class="small" style="margin-top:6px">${why.length ? why.map((w) => `<span class="pill bad">${esc(w)}</span>`).join(" ") : '<span class="pill good">read right</span>'}</div></div>`;
    }).join("") || '<p class="note">Every script is read right by this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("rlp-custom").innerHTML = `<div class="label">Turn planted mistakes on or off</div>${Object.keys(BEHAVIOURS).map((k) => `<label class="small" style="display:block"><input type="checkbox" id="rlp-c-${k}"${custom[k] ? " checked" : ""}> ${esc(BEHAVIOURS[k])}</label>`).join("")}`;
    $("rlp-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("rlp-filter").onchange = () => { onlyBad = $("rlp-filter").value === "bad"; render(); };
    Object.keys(BEHAVIOURS).forEach((k) => ($("rlp-c-" + k).onchange = () => { custom[k] = $("rlp-c-" + k).checked; render(); }));
    render();
  });
})();
