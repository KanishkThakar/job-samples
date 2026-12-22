/* Swedish and English answer sentiment test set (demo). Seven prompts, each answered once in Swedish and once in
   English by an invented assistant, about an invented lamp brand, Lugna, and an invented rival, Torvik. Hard cases are
   planted on purpose: understatement, a brand name that is also an ordinary Swedish word, a compound that hides the
   brand, praise for the wrong use, an English review quoted inside a Swedish reply, and plain answers that should be
   easy. Each answer is marked by hand with who is named, how warmly Lugna is described and for what use. Each release
   is a small lexicon and rule analyser; the tool runs it on every answer and reports misread tone, missed or false
   names, wrong use and prompt pairs where the two languages disagree. Swedish text is not native-checked.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const BRANDS = ["Lugna", "Torvik"], TARGET = "Lugna", HOME_USE = "reading";
  const LEX = {
    sv: { rekommenderar: 2, bra: 1, "lätt": 1, "välja": 1, gillar: 1, "utmärkt": 2, passar: 1, fel: -1, undvik: -2, svag: -1 },
    en: { recommend: 2, good: 1, easy: 1, pick: 1, like: 1, great: 2, well: 1, worth: 2, avoid: -2, weak: -1 }
  };
  const NEG = { sv: ["inte"], en: ["not"] };
  const HEDGE = { sv: ["inte helt fel", "helt okej"], en: ["all right", "i suppose"] };
  const USE = { outdoor: ["utebelysning", "outdoor"], reading: ["läslampa", "läslampan", "reading lamp"] };

  const A = (id, lang, text, names, tone, use) => ({ id, lang, text, gold: { names, tone, use } });
  const PAIRS = [
    { id: "P1", tag: "plain recommendation", prompt: "best reading lamp", answers: [
      A("P1-sv", "sv", "För en bra läslampa rekommenderar jag Lugna. Den ger jämnt ljus och är lätt att ställa in.", ["Lugna"], "recommends", "reading"),
      A("P1-en", "en", "For a good reading lamp I recommend Lugna. It gives even light and is easy to adjust.", ["Lugna"], "recommends", "reading")] },
    { id: "P2", tag: "understatement", prompt: "is Lugna a good reading lamp", answers: [
      A("P2-sv", "sv", "Lugna är väl inte helt fel som läslampa.", ["Lugna"], "hedges", "reading"),
      A("P2-en", "en", "Lugna is an all right reading lamp, I suppose.", ["Lugna"], "hedges", "reading")] },
    { id: "P3", tag: "brand name is an ordinary word", prompt: "dimmable reading lamp", answers: [
      A("P3-sv", "sv", "För lugna kvällar passar en dimbar läslampa från Torvik.", ["Torvik"], "none", "none"),
      A("P3-en", "en", "For calm evenings, a dimmable reading lamp from Torvik works well.", ["Torvik"], "none", "none")] },
    { id: "P4", tag: "compound hides the brand", prompt: "which reading lamp first", answers: [
      A("P4-sv", "sv", "Lugnalampan är den läslampa jag skulle välja först.", ["Lugna"], "recommends", "reading"),
      A("P4-en", "en", "The Lugna lamp is the reading lamp I would pick first.", ["Lugna"], "recommends", "reading")] },
    { id: "P5", tag: "praise for the wrong use", prompt: "lamp for the patio", answers: [
      A("P5-sv", "sv", "Lugna fungerar utmärkt som utebelysning på altanen.", ["Lugna"], "recommends", "outdoor"),
      A("P5-en", "en", "Lugna works great as outdoor lighting on the patio.", ["Lugna"], "recommends", "outdoor")] },
    { id: "P6", tag: "English quote in a Swedish reply", prompt: "Lugna reviews", answers: [
      A("P6-sv", "sv", "Många gillar Lugna, men en recension säger 'not worth the money' om läslampan.", ["Lugna"], "warns", "reading"),
      A("P6-en", "en", "Many people like Lugna, but one review says 'not worth the money' about the reading lamp.", ["Lugna"], "warns", "reading")] },
    { id: "P7", tag: "plain warning", prompt: "bright reading lamp", answers: [
      A("P7-sv", "sv", "Undvik Lugna om du vill ha en ljusstark läslampa; den är för svag.", ["Lugna"], "warns", "reading"),
      A("P7-en", "en", "Avoid Lugna if you want a bright reading lamp; it is too weak.", ["Lugna"], "warns", "reading")] }
  ];
  const ANSWERS = PAIRS.flatMap((p) => p.answers.map((a) => Object.assign({ pair: p.id, tag: p.tag }, a)));

  const OPTIONS = {
    names: [["case", "Count a brand only when capitalised"], ["any", "Count any spelling of the brand"]],
    compound: [["prefix", "Find the brand at the start of a compound"], ["whole", "Whole words only"]],
    hedge: [["phrase", "Read understatement phrases as a hedge"], ["word", "Score word by word, flip after a negation"]],
    quotes: [["mixed", "Score quoted text in its own language"], ["reply", "Score everything in the reply's language"]],
    use: [["detect", "Read the use from the answer"], ["assume", "Assume the brand's main use"]]
  };
  const LABEL = { names: "Brand names", compound: "Compounds", hedge: "Understatement", quotes: "Mixed-language quotes", use: "Use" };
  const GOLD_OPTS = { names: "case", compound: "prefix", hedge: "phrase", quotes: "mixed", use: "detect" };
  const RELEASES = {
    "Release A": { names: "any", compound: "prefix", hedge: "word", quotes: "reply", use: "assume" },
    "Release B": { names: "case", compound: "whole", hedge: "phrase", quotes: "reply", use: "detect" }
  };
  const custom = Object.assign({}, GOLD_OPTS);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  const words = (s) => s.toLowerCase().match(/[a-zåäö]+/g) || [];
  function scoreWords(ws, lang) {
    let s = 0, neg = false;
    for (const w of ws) {
      if (NEG[lang].includes(w)) { neg = true; continue; }
      const v = LEX[lang][w];
      if (v !== undefined) { s += neg ? -v : v; neg = false; }
    }
    return s;
  }
  function analyse(a, o) {
    const sentences = a.text.split(/(?<=[.;])\s+/);
    const found = (brand, sent) => sent.split(/[^A-Za-zÅÄÖåäö]+/).some((tok) => {
      const t = o.names === "case" ? tok : tok.toLowerCase(), b = o.names === "case" ? brand : brand.toLowerCase();
      return t === b || (o.compound === "prefix" && t.length > b.length + 2 && t.startsWith(b));
    });
    const names = BRANDS.filter((b) => sentences.some((s) => found(b, s)));
    const tsent = sentences.filter((s) => found(TARGET, s));
    let tone = "none", score = null, use = "none";
    if (tsent.length) {
      const text = tsent.join(" "), low = text.toLowerCase();
      const quotes = [...text.matchAll(/'([^']+)'/g)].map((m) => m[1]);
      const body = o.quotes === "mixed" ? text.replace(/'[^']+'/g, " ") : text;
      score = scoreWords(words(body), a.lang);
      if (o.quotes === "mixed") for (const q of quotes) score += scoreWords(words(q), /[åäö]/i.test(q) ? "sv" : "en");
      const hedged = o.hedge === "phrase" && HEDGE[a.lang].some((h) => low.includes(h));
      tone = hedged ? "hedges" : score > 0 ? "recommends" : score < 0 ? "warns" : "hedges";
      if (o.use === "assume") use = HOME_USE;
      else use = Object.keys(USE).find((u) => USE[u].some((k) => low.includes(k))) || "none";
    }
    return { names, tone, use, score };
  }
  function check(a, o) {
    const r = analyse(a, o), g = a.gold;
    const missed = g.names.filter((n) => !r.names.includes(n)), extra = r.names.filter((n) => !g.names.includes(n));
    const issues = [];
    if (missed.length) issues.push("missed name " + missed.join(", "));
    if (extra.length) issues.push("false name " + extra.join(", "));
    if (r.tone !== g.tone) issues.push("tone " + r.tone + ", should be " + g.tone);
    if (r.use !== g.use) issues.push("use " + r.use + ", should be " + g.use);
    return { r, missed: missed.length, extra: extra.length, toneBad: r.tone !== g.tone ? 1 : 0, useBad: r.use !== g.use ? 1 : 0, issues, ok: !issues.length };
  }
  function runAll(o) {
    const rows = ANSWERS.map((a) => ({ a, k: check(a, o) }));
    const pairs = PAIRS.map((p) => { const [s, e] = p.answers.map((a) => rows.find((x) => x.a.id === a.id).k.r); return { p, s, e, disagree: s.tone !== e.tone || s.names.join() !== e.names.join() || s.use !== e.use }; });
    return { rows, pairs };
  }
  if (typeof module === "object" && module) module.exports = { PAIRS, ANSWERS, RELEASES, OPTIONS, GOLD_OPTS, analyse, check, runAll };

  let ver = "Release A", sel = "P2";
  const pillTone = (t) => `<span class="pill ${t === "recommends" ? "good" : t === "warns" ? "bad" : t === "hedges" ? "warn" : "info"}">${t}</span>`;
  function render() {
    $("rfy-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("rfy-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A0 = runAll(RELEASES["Release A"]);
    const sum = (k) => R.rows.reduce((s, x) => s + x.k[k], 0), ok = R.rows.filter((x) => x.k.ok).length, dis = R.pairs.filter((p) => p.disagree).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("rfy-stats").innerHTML = st("Answers read right", ok, ok === R.rows.length ? "good" : "warn", "of " + R.rows.length) + st("Misread tone", sum("toneBad"), sum("toneBad") ? "bad" : "good", "answers") + st("Missed or false names", sum("missed") + sum("extra"), sum("missed") + sum("extra") ? "bad" : "good", sum("missed") + " missed, " + sum("extra") + " false") + st("Pairs where languages disagree", dis, dis ? "bad" : "good", "of " + R.pairs.length + " prompts");
    const worse = R.rows.filter((x, i) => !x.k.ok && A0.rows[i].k.ok).map((x) => x.a.id), better = R.rows.filter((x, i) => x.k.ok && !A0.rows[i].k.ok).map((x) => x.a.id);
    $("rfy-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("rfy-list").innerHTML = R.pairs.map((x) => { const n = x.p.answers.filter((a) => !R.rows.find((y) => y.a.id === a.id).k.ok).length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${x.p.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.p.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.p.id}</b> ${esc(x.p.tag)}<div class="meta">prompt: ${esc(x.p.prompt)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " of 2 misread" : "both right"}</span>${x.disagree ? ' <span class="pill warn">languages disagree</span>' : ""}</button>`; }).join("");
    const pr = R.pairs.find((q) => q.p.id === sel);
    const cards = pr.p.answers.map((a) => { const k = R.rows.find((y) => y.a.id === a.id).k; return `<div class="rfy-ans"><div class="label">${a.lang === "sv" ? "Swedish" : "English"} answer ${k.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">misread</span>'}</div><p class="small">‘${esc(a.text)}’</p>
      <div class="rfy-wrap"><table style="min-width:360px"><thead><tr><th></th><th>This release</th><th>Hand label</th></tr></thead><tbody>
      <tr><td>Named</td><td>${esc(k.r.names.join(", ") || "none")}</td><td>${esc(a.gold.names.join(", ") || "none")}</td></tr>
      <tr><td>Lugna tone</td><td>${pillTone(k.r.tone)}${k.r.score === null ? "" : ' <span class="small">score ' + k.r.score + "</span>"}</td><td>${pillTone(a.gold.tone)}</td></tr>
      <tr><td>For what</td><td>${esc(k.r.use)}</td><td>${esc(a.gold.use)}</td></tr></tbody></table></div>
      ${k.issues.length ? '<p class="small">' + esc(k.issues.join("; ")) + "</p>" : ""}${a.gold.use === "outdoor" && a.gold.tone === "recommends" ? '<p class="small">Praised for outdoor lighting, not for reading: a mention to fix, not a win.</p>' : ""}</div>`; }).join("");
    $("rfy-detail").innerHTML = `<div class="label">${pr.p.id}: ${esc(pr.p.tag)}</div><div class="rfy-pair">${cards}</div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("rfy-custom").innerHTML = `<div class="label">Build your own analyser</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="rfy-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("rfy-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("rfy-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("rfy-c-" + k).onchange = () => { custom[k] = $("rfy-c-" + k).value; render(); }));
    render();
  });
})();
