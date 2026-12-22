/* Spoken name pronunciation test set (demo). Nine invented first-name list entries, grouped by name form, with hard
   cases planted on purpose: a silent letter, a diacritic, a hyphenated name, initials, a stress shift written as a
   note, a nickname, an all-capitals entry, a very long name in a short gap, and a plain name. Each entry is marked by
   hand with the accepted respelling and whether it should be held for review. Each release cleans the entry, picks a
   pronunciation, fits it into the gap left in the recording and sets its loudness; the tool reports wrong sounds,
   timing gaps, volume jumps and review holds, by name form. All names, takes and levels are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  // Invented name lexicon: respellings with the stressed syllable in capitals.
  const LEX = { toma: "TOH-muh", knessa: "NESS-uh", "maëlin": "mah-eh-LIN", ann: "AN", corisse: "kuh-REES", delorin: "DEL-or-in", bex: "BEKS", bartholo: "bar-THOL-oh", ronett: "roh-NET", maximiliandra: "mak-sih-mih-lee-AN-druh" };
  const LETTER = { j: "JAY", t: "tee", r: "AR", o: "oh", n: "en", e: "ee" };
  // slot: seconds left in the recording for the name; level: loudness of the take around the name, dBFS.
  const ENTRIES = [
    { id: "N1", form: "plain", raw: "Toma", slot: 0.45, level: -14, gold: { say: ["TOH-muh"], hold: false } },
    { id: "N2", form: "silent letter", raw: "Knessa", slot: 0.45, level: -13, gold: { say: ["NESS-uh"], hold: false } },
    { id: "N3", form: "diacritic", raw: "Maëlin", slot: 0.6, level: -13, gold: { say: ["mah-eh-LIN"], hold: false } },
    { id: "N4", form: "hyphenated", raw: "Ann-Corisse", slot: 0.65, level: -12, gold: { say: ["AN kuh-REES"], hold: false } },
    { id: "N5", form: "initials", raw: "J.T.", slot: 0.45, level: -12, gold: { say: ["JAY tee"], hold: false } },
    { id: "N6", form: "stress shift", raw: "Delorin (say deh-LOR-in)", slot: 0.6, level: -13, gold: { say: ["deh-LOR-in"], hold: false } },
    { id: "N7", form: "nickname", raw: "Bartholo 'Bex'", slot: 0.35, level: -21, gold: { say: ["BEKS"], hold: false } },
    { id: "N8", form: "all capitals", raw: "RONETT", slot: 0.45, level: -12, gold: { say: ["roh-NET"], hold: false } },
    { id: "N9", form: "very long", raw: "Maximiliandra", slot: 0.5, level: -13, gold: { say: ["mak-sih-mih-lee-AN-druh"], hold: true } }
  ];
  const OPTIONS = {
    lexicon: [["on", "look names up in the lexicon first"], ["off", "letter-to-sound rules only"]],
    marks: [["keep", "keep diacritics"], ["strip", "strip diacritics before lookup"]],
    hyphen: [["both", "say both parts of a hyphenated name"], ["first", "say the first part only"]],
    initials: [["letters", "say initials as letter names"], ["word", "read initials as a word"]],
    notes: [["follow", "follow say-as notes in the list"], ["ignore", "ignore notes"]],
    nick: [["nick", "use the nickname in quotes"], ["legal", "use the first word"]],
    caps: [["normalise", "normalise all-capitals entries"], ["typed", "read all capitals as letters"]],
    long: [["hold", "hold names that will not fit for review"], ["stretch", "speed up long names to fit"]],
    loud: [["match", "match the take's loudness"], ["fixed", "insert at a fixed -12 dBFS"]]
  };
  const LABEL = { lexicon: "Lexicon", marks: "Diacritics", hyphen: "Hyphenated", initials: "Initials", notes: "Say-as notes", nick: "Nicknames", caps: "All capitals", long: "Long names", loud: "Loudness" };
  const RELEASES = {
    "Release A": { lexicon: "on", marks: "strip", hyphen: "first", initials: "letters", notes: "follow", nick: "nick", caps: "typed", long: "hold", loud: "fixed" },
    "Release B": { lexicon: "on", marks: "keep", hyphen: "both", initials: "letters", notes: "follow", nick: "nick", caps: "normalise", long: "stretch", loud: "match" }
  };
  const custom = { lexicon: "on", marks: "keep", hyphen: "both", initials: "letters", notes: "follow", nick: "nick", caps: "normalise", long: "hold", loud: "match" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const SYL_SEC = 0.19, ONSET = 0.04, MAX_SQUEEZE = 1.35, MAX_GAP = 0.25, FIXED_DB = -12, MAX_JUMP = 3;

  function letterToSound(w) {
    const parts = w.toLowerCase().match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]+$)?/g) || [w.toLowerCase()];
    return parts.map((p, i) => (i ? p : p.toUpperCase())).join("-");
  }
  function sayWord(w, o) {
    let k = w.toLowerCase();
    if (o.marks === "strip") k = k.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return o.lexicon === "on" && LEX[k] ? LEX[k] : letterToSound(k);
  }
  const spell = (s) => s.toLowerCase().replace(/[^a-z]/g, "").split("").map((c) => LETTER[c] || c.toUpperCase()).join(" ");
  function pronounce(e, o) {
    let raw = e.raw.trim();
    const note = raw.match(/\(say ([^)]+)\)/);
    raw = raw.replace(/\s*\(.*\)\s*/, "");
    if (note && o.notes === "follow") return note[1];
    const nick = raw.match(/'([^']+)'/);
    if (nick && o.nick === "nick") raw = nick[1]; else raw = raw.split(" ")[0];
    if (/^([A-Za-z]\.)+$/.test(raw)) return o.initials === "letters" ? spell(raw) : letterToSound(raw.replace(/\./g, ""));
    if (raw.length > 2 && raw === raw.toUpperCase() && /[A-Z]/.test(raw)) { if (o.caps === "typed") return spell(raw); raw = raw[0] + raw.slice(1).toLowerCase(); }
    const parts = raw.split("-");
    return (o.hyphen === "first" ? parts.slice(0, 1) : parts).map((p) => sayWord(p, o)).join(" ");
  }
  const syllables = (s) => s.split(/[- ]/).filter(Boolean).length;
  function render1(e, o) {
    const say = pronounce(e, o), dur = Math.round((syllables(say) * SYL_SEC + ONSET) * 100) / 100, ratio = dur / e.slot;
    const held = o.long === "hold" && ratio > MAX_SQUEEZE;
    const level = o.loud === "match" ? e.level : FIXED_DB;
    return { say, dur, ratio, held, level, gap: Math.round(Math.max(0, e.slot - dur) * 100) / 100 };
  }
  function grade(e, out) {
    const issues = [];
    if (out.held !== e.gold.hold) issues.push({ cat: "review", detail: out.held ? "held for review, but the hand mark says send it" : `should be held: ${out.dur} s of name for a ${e.slot} s gap` });
    if (!e.gold.say.includes(out.say)) issues.push({ cat: "sound", detail: `reads ‘${out.say}’, accepted ‘${e.gold.say.join("’ or ‘")}’` });
    if (out.held) return issues;
    if (out.ratio > MAX_SQUEEZE) issues.push({ cat: "timing", detail: `sped up to ${Math.round(out.ratio * 100)} percent to fit the gap` });
    else if (out.gap > MAX_GAP) issues.push({ cat: "timing", detail: `${out.gap} s of silence left in the gap` });
    const jump = Math.abs(out.level - e.level);
    if (jump > MAX_JUMP) issues.push({ cat: "volume", detail: `name at ${out.level} dBFS in a ${e.level} dBFS take, a ${jump} dB jump` });
    return issues;
  }
  const runAll = (o) => ENTRIES.map((c) => { const out = render1(c, o); return { c, out, issues: grade(c, out) }; });
  const API = { ENTRIES, RELEASES, custom, pronounce, render1, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["sound", "Wrong sounds"], ["timing", "Timing gaps"], ["volume", "Volume jumps"], ["review", "Review holds wrong"]];
  let ver = "Release A", sel = "N1";
  function render() {
    $("bxv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("bxv-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("bxv-stats").innerHTML = st("Entries right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", "entries")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.detail)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("bxv-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("bxv-table").innerHTML = `<table style="min-width:560px"><thead><tr><th>Name form</th><th>List entry</th><th>Says</th><th>Fit</th><th>Result</th></tr></thead><tbody>${R.map((r) => `<tr data-k="${r.c.id}" style="cursor:pointer${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><td>${esc(r.c.form)}</td><td class="mono small">${esc(r.c.raw)}</td><td class="mono small">${r.out.held ? "held" : esc(r.out.say)}</td><td class="small">${r.out.dur} s in ${r.c.slot} s</td><td>${r.issues.length ? r.issues.map((i) => `<span class="pill bad">${esc(i.cat)}</span>`).join(" ") : '<span class="pill good">right</span>'}</td></tr>`).join("")}</tbody></table>`;
    const r = R.find((x) => x.c.id === sel);
    $("bxv-detail").innerHTML = `<div class="label">${r.c.id}, ${esc(r.c.form)}: list entry ‘${esc(r.c.raw)}’</div>
      <div class="grid2 bxv-pair"><div class="card"><div class="label">Marked by hand</div><div class="small">${r.c.gold.hold ? "Hold for review: the name will not fit the gap" : "Accepted: " + esc(r.c.gold.say.join(" or "))}<br>Gap ${r.c.slot} s, take at ${r.c.level} dBFS</div></div>
      <div class="card"><div class="label">This release</div><div class="small">${r.out.held ? "Held for review" : "Says " + esc(r.out.say)}<br>${syllables(r.out.say)} syllables, about ${r.out.dur} s (${Math.round(r.out.ratio * 100)} percent of the gap)<br>Inserted at ${r.out.level} dBFS</div></div></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.detail)}</span>`).join(" ")}</p>` : '<p class="note">Sound, timing and loudness match the hand mark.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("bxv-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="bxv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("bxv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("bxv-table").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("bxv-c-" + k).onchange = () => { custom[k] = $("bxv-c-" + k).value; render(); }));
    render();
  });
})();
