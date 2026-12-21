/* Offline TTS text normalization test set (demo). Eight short passages from invented books, written for this test,
   with hard cases planted on purpose: a Roman numeral chapter next to the pronoun I, a date, a price and a phone number
   in one sentence, dialogue with no speaker tag, French and German words inside English, PDF line breaks that split a
   word with a hyphen (one to join, one real hyphen to keep), plain prose, and a Spanish passage. Every source word is
   marked by hand with how a correct reading says it, in which language and in whose voice. Each release is a set of
   normalizer behaviours; the tool reads every passage and reports misread words, wrong languages, wrong voices and
   how far the word highlight drifts. All books and text are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  // CORE START
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const BASE_MS = 110, PER_LETTER = 18, GAP_MS = 60; // invented voice rule at 1.0x
  const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

  const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function en(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
    if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + en(n % 100) : "");
    return en(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + en(n % 1000) : "");
  }
  const ES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte"];
  const say = (n, lang) => (lang === "es" ? ES[n] : en(n));
  const ORD = { 1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth", 21: "twenty first", 22: "twenty second", 23: "twenty third" };
  const ordinal = (n) => ORD[n] || (n < 20 ? ONES[n] + "th" : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] + "th" : "").replace(/ty$/, "tieth"));
  const year = (y) => (y % 100 === 0 ? en(y) : en(Math.floor(y / 100)) + " " + (y % 100 < 10 ? "oh " + ONES[y % 100] : en(y % 100)));
  const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  const roman = (s) => [...s].reduce((t, ch, i) => (ROMAN[ch] < (ROMAN[s[i + 1]] || 0) ? t - ROMAN[ch] : t + ROMAN[ch]), 0);
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const HEAD = ["chapter", "part", "book", "capítulo"];
  const FOREIGN = { "à": "fr", "bientôt": "fr", "weltschmerz": "de" };

  // gold: per source chunk (whitespace piece, line-break halves are separate chunks), the hand-marked reading;
  // "=" means the chunk is the second half of the word before it and shares its highlight.
  const CASES = [
    { id: "P1", trap: "Roman numeral and pronoun I", book: "The Ferryman's Ledger", lang: "en", text: "CHAPTER IV\nI did not open the letter until morning.",
      gold: "chapter|four|i|did|not|open|the|letter|until|morning" },
    { id: "P2", trap: "date, price and phone", book: "Tickets to Varrow", lang: "en", text: "On 3 March 2027 the ticket cost $12.50, so call 555-0142 before noon.",
      gold: "on|the third of|march|twenty twenty seven|the|ticket|cost|twelve dollars fifty cents|so|call|five five five zero one four two|before|noon" },
    { id: "P3", trap: "untagged dialogue", book: "The Gatehouse", lang: "en", text: "Hester and Bram stood at the gate.\n“Did you lock it?” asked Hester.\n“I thought you did.”\n“Then who has the key?”",
      gold: "hester|and|bram|stood|at|the|gate|did|you|lock|it|asked|hester|i|thought|you|did|then|who|has|the|key",
      voices: "N N N N N N N Hester Hester Hester Hester N N Bram Bram Bram Bram Hester Hester Hester Hester Hester" },
    { id: "P4", trap: "French and German words", book: "Letters from Calloway Pier", lang: "en", text: "She waved, said à bientôt, and left him to his Weltschmerz.",
      gold: "she|waved|said|à|bientôt|and|left|him|to|his|weltschmerz", langs: "en en en fr fr en en en en en de" },
    { id: "P5", trap: "PDF line break inside a word", book: "The Keeper's Year", lang: "en", text: "The lighthouse keeper was un-\nderstandably tired that night.",
      gold: "the|lighthouse|keeper|was|understandably|=|tired|that|night" },
    { id: "P6", trap: "PDF line break at a real hyphen", book: "Harbour Accounts", lang: "en", text: "He was a self-\nmade man with a borrowed boat.",
      gold: "he|was|a|self made|=|man|with|a|borrowed|boat" },
    { id: "P7", trap: "plain prose", book: "Quiet Hours", lang: "en", text: "The rain kept on until the river rose over the lower steps.",
      gold: "the|rain|kept|on|until|the|river|rose|over|the|lower|steps" },
    { id: "P8", trap: "Spanish chapter and numbers", book: "La Casa del Faro", lang: "es", text: "Capítulo XII\nLlegaron el 3 de mayo con 20 cajas.",
      gold: "capítulo|doce|llegaron|el|tres|de|mayo|con|veinte|cajas" }
  ];
  const KEEP_HYPHEN = ["self", "well", "half", "long", "short"];

  const OPTIONS = {
    roman: [["all", "read every Roman-numeral word as a number"], ["context", "only after chapter, part or book words"]],
    numbers: [["digits", "read every number as a plain number"], ["typed", "detect dates, prices and phone numbers"]],
    dialogue: [["narrator", "untagged dialogue in the narrator voice"], ["alternate", "untagged dialogue alternates speakers"]],
    lang: [["book", "whole passage in the book language"], ["lexicon", "switch language for words in a foreign lexicon"]],
    hyphen: [["keep", "keep line-end pieces as two words"], ["joinall", "join line-end pieces, drop the hyphen"], ["smart", "join, keep the hyphen after self, well, half"]]
  };
  const LABEL = { roman: "Roman numerals", numbers: "Numbers", dialogue: "Dialogue", lang: "Languages", hyphen: "PDF line breaks" };
  const VERSIONS = {
    "Release A": { roman: "all", numbers: "digits", dialogue: "narrator", lang: "book", hyphen: "smart" },
    "Release B": { roman: "context", numbers: "typed", dialogue: "alternate", lang: "lexicon", hyphen: "joinall" }
  };

  function chunksOf(text) {
    const out = [];
    text.split("\n").forEach((line, li) => line.split(/\s+/).filter(Boolean).forEach((raw) => out.push({ raw, line: li })));
    out.forEach((c, i) => { const n = out[i + 1]; c.breakHyphen = !!(n && n.line !== c.line && /[a-z]-$/.test(c.raw)); });
    return out;
  }
  function read(c, b) {
    const ch = chunksOf(c.text), lang = c.lang, out = ch.map(() => ({ say: "", lang, voice: "N" }));
    for (let i = 0; i < ch.length; i++) {
      const raw = ch[i].raw, w = bare(raw), prev = i ? bare(ch[i - 1].raw) : "", next = ch[i + 1] ? bare(ch[i + 1].raw) : "";
      if (ch[i].breakHyphen && b.hyphen !== "keep") {
        const left = raw.replace(/-$/, "").replace(/[^\p{L}]/gu, "").toLowerCase();
        out[i].say = b.hyphen === "smart" && KEEP_HYPHEN.includes(left) ? left + " " + next : left + next;
        out[i + 1].say = "="; i++; continue;
      }
      const core = raw.replace(/^[“”"(]+|[“”",.;:!?)]+$/g, "");
      if (/^[IVXLCDM]+$/.test(core) && (b.roman === "all" ? true : HEAD.includes(prev))) { out[i].say = say(roman(core), lang); continue; }
      if (/^\$\d+\.\d\d$/.test(core)) {
        const [d, cents] = core.slice(1).split(".");
        out[i].say = b.numbers === "typed" ? `${en(+d)} dollars${+cents ? " " + en(+cents) + " cents" : ""}` : `dollar ${en(+d)} point ${[...cents].map((x) => ONES[+x]).join(" ")}`;
        continue;
      }
      if (/^\d{3}-\d{4}$/.test(core)) { out[i].say = b.numbers === "typed" ? [...core.replace("-", "")].map((x) => ONES[+x]).join(" ") : core.split("-").map((p) => en(+p)).join(" minus "); continue; }
      if (/^\d+$/.test(core)) {
        const n = +core;
        if (b.numbers === "typed" && lang === "en" && MONTHS.includes(next) && n <= 31) out[i].say = "the " + ordinal(n) + " of";
        else if (b.numbers === "typed" && lang === "en" && MONTHS.includes(prev) && n >= 1100 && n <= 2099) out[i].say = year(n);
        else out[i].say = say(n, lang);
        continue;
      }
      out[i].say = w;
      if (b.lang === "lexicon" && FOREIGN[w]) out[i].lang = FOREIGN[w];
    }
    // voices: words inside quotes belong to the speaker of that line
    const names = []; const m = c.text.match(/([A-Z][a-z]+) and ([A-Z][a-z]+)/); if (m) names.push(m[1], m[2]);
    let last = null, inQ = false;
    c.text.split("\n").forEach((line, li) => {
      const tag = (line.match(/(?:said|asked) ([A-Z][a-z]+)/) || [])[1];
      let sp = "N";
      if (/^[“"]/.test(line)) { sp = tag ? tag : b.dialogue === "alternate" && last && names.length === 2 ? names.find((n) => n !== last) : "N"; if (sp !== "N") last = sp; }
      ch.forEach((x, i) => {
        if (x.line !== li) return;
        if (/^[“"]/.test(x.raw)) inQ = true;
        out[i].voice = inQ ? sp : "N";
        if (/[”"][,.!?]?$/.test(x.raw)) inQ = false;
      });
    });
    return { ch, out };
  }
  // Highlight start of each chunk under a reading: tokens back to back, a "=" chunk shares the previous start.
  function starts(says) {
    let t = 0; const s = [];
    says.forEach((x, i) => { if (x === "=") { s.push(s[i - 1]); return; } s.push(t); x.split(" ").forEach((tok) => { t += BASE_MS + PER_LETTER * tok.length + GAP_MS; }); });
    return { s, total: t };
  }
  function runCase(c, b) {
    const { ch, out } = read(c, b);
    const gold = c.gold.split("|"), gLang = c.langs ? c.langs.split(" ") : gold.map(() => c.lang), gVoice = c.voices ? c.voices.split(" ") : gold.map(() => "N");
    const G = starts(gold), R = starts(out.map((o) => o.say));
    const rows = ch.map((x, i) => ({ raw: x.raw, want: gold[i], got: out[i].say, lang: out[i].lang, wantLang: gLang[i], voice: out[i].voice, wantVoice: gVoice[i], gs: G.s[i], rs: R.s[i] }));
    rows.forEach((r) => { r.misread = r.got !== r.want; r.badLang = r.lang !== r.wantLang; r.badVoice = r.voice !== r.wantVoice; r.drift = Math.abs(r.rs - r.gs); });
    const x = { rows, misread: rows.filter((r) => r.misread).length, badLang: rows.filter((r) => r.badLang).length, badVoice: rows.filter((r) => r.badVoice).length,
      drift: Math.max(...rows.map((r) => r.drift)), goldMs: G.total, relMs: R.total };
    x.ok = !x.misread && !x.badLang && !x.badVoice;
    return x;
  }
  function runAll(b) {
    const rows = CASES.map((c) => ({ c, x: runCase(c, b) }));
    const sum = (k) => rows.reduce((s, r) => s + r.x[k], 0);
    return { rows, pass: rows.filter((r) => r.x.ok).length, misread: sum("misread"), badLang: sum("badLang"), badVoice: sum("badVoice"), drift: Math.max(...rows.map((r) => r.x.drift)) };
  }
  // CORE END

  const $ = (id) => document.getElementById(id);
  let ver = "Release A", onlyBad = false;
  const custom = Object.assign({}, VERSIONS["Release A"]);
  const yes = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${esc(t)}</span>`;
  const sec = (ms) => (ms / 1000).toFixed(2) + " s";

  function render() {
    const b = ver === "Custom" ? custom : VERSIONS[ver];
    $("lcn-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("lcn-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(b), base = runAll(VERSIONS["Release A"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("lcn-stats").innerHTML = stat(`${A.pass}<small> / ${CASES.length}</small>`, "passages read correctly", A.pass < CASES.length) + stat(A.misread, "misread words", A.misread) +
      stat(A.badLang, "words in the wrong language", A.badLang) + stat(A.badVoice, "words in the wrong voice", A.badVoice) + stat(`${A.drift}<small> ms</small>`, "worst highlight drift", A.drift);
    if (ver === "Release A") $("lcn-reg").textContent = "Release A is the baseline for regressions.";
    else {
      const fixed = A.rows.filter((r, i) => r.x.ok && !base.rows[i].x.ok).map((r) => r.c.id), broke = A.rows.filter((r, i) => !r.x.ok && base.rows[i].x.ok).map((r) => r.c.id);
      $("lcn-reg").textContent = `Against Release A: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly broken ${broke.length ? broke.join(", ") : "none"}.`;
    }
    $("lcn-cases").innerHTML = A.rows.filter((r) => !onlyBad || !r.x.ok).map(({ c, x }) => {
      const pills = [yes(!x.misread, `${x.misread} misread`), c.langs ? yes(!x.badLang, `${x.badLang} wrong language`) : "", c.voices ? yes(!x.badVoice, `${x.badVoice} wrong voice`) : "", yes(!x.drift, `highlight drift ${x.drift} ms`)].join(" ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${c.id} · ${esc(c.book)} (${c.lang})</b><span><span class="pill info">${c.trap}</span> ${pills}</span></div>
        <pre class="mono small lcn-src">${esc(c.text)}</pre>
        <div class="tablewrap"><table><thead><tr><th>Source</th><th>Marked by hand</th><th>Read as</th>${c.langs ? "<th>Language</th>" : ""}${c.voices ? "<th>Voice</th>" : ""}<th>Highlight starts</th></tr></thead><tbody>${x.rows.map((r) => {
          const bad = r.misread || r.badLang || r.badVoice;
          return `<tr${bad ? ' class="lcn-bad"' : ""}><td class="mono">${esc(r.raw)}</td><td>${esc(r.want === "=" ? "(joined to the word before)" : r.want)}</td><td>${esc(r.got === "=" ? "(joined to the word before)" : r.got || "none")}</td>${c.langs ? `<td>${r.lang}${r.badLang ? " (want " + r.wantLang + ")" : ""}</td>` : ""}${c.voices ? `<td>${r.voice === "N" ? "narrator" : r.voice}${r.badVoice ? " (want " + (r.wantVoice === "N" ? "narrator" : r.wantVoice) + ")" : ""}</td>` : ""}<td>${sec(r.rs)}${r.drift ? ` <span class="pill warn">${r.rs > r.gs ? "+" : "-"}${r.drift} ms</span>` : ""}</td></tr>`;
        }).join("")}</tbody></table></div>
        <div class="small note" style="margin-top:4px">Reading length ${sec(x.relMs)} against ${sec(x.goldMs)} for the hand-marked reading.</div></div>`;
    }).join("") || '<p class="note">Every passage passes for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("lcn-custom").innerHTML = `<div class="label">Build your own normalizer behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="lcn-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lcn-rules").innerHTML = `<div class="label">Timing rule in this demo</div><p class="small" style="margin:4px 0 0">At 1.0x each spoken word takes ${BASE_MS} ms plus ${PER_LETTER} ms per letter, then a ${GAP_MS} ms gap. The highlight moves to a source word when its first spoken word starts, so an extra or missing spoken word pushes every later highlight.</p>`;
    $("lcn-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("lcn-filter").onchange = () => { onlyBad = $("lcn-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("lcn-c-" + k).onchange = () => { custom[k] = $("lcn-c-" + k).value; render(); }));
    render();
  });
})();
