/* Article-to-Notes voice and format test set (demo). Seven short passages from four invented writers, with hard
   cases planted on purpose: a claim with a caveat, a quoted critic, a running joke, a footnote marker, bold text
   bound for a network that shows it as asterisks, a writer who writes in lowercase, and a plain passage. Each one is
   marked by hand with what a stand-alone Note may and may not say. Each release turns the passage into a Note with
   its own rules; the tool checks for lost caveats, wrong credits, lost context, voice drift and broken formatting
   per network. All writers, critics and passages are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const WRITERS = {
    "Tamsin Quell": { lowercase: false }, "Rhun Galloway": { lowercase: false },
    "Imra Vossel": { lowercase: false }, "Pell Arrowood": { lowercase: true }
  };
  // Simplified placeholder format rules: which networks render **bold** and which show the asterisks.
  const NETWORKS = { "Notes": { bold: true }, "LinkedIn post": { bold: false } };

  // s: article sentences in order. lead: sentences the Note is built from. marks: hand marks for a stand-alone Note.
  const CASES = [
    { id: "N1", tag: "claim with a caveat", writer: "Tamsin Quell", net: "Notes", lead: [1],
      s: ["I moved my send time from evening to 7am for six weeks.", "Replies went up from 31 to 44 a week, though with 40 readers in the test that gap may be noise.", "I am keeping 7am for now."],
      marks: { caveat: { claim: "Replies went up", keep: "may be noise" } } },
    { id: "N2", tag: "quoted critic", writer: "Rhun Galloway", net: "Notes", lead: [1, 2],
      s: ["Every year someone tells me the newsletter is over.", "As the critic Ferrow Lisk put it: \"Paid newsletters are a tax on attention.\"", "I think that misses why people pay."],
      marks: { credit: { quote: "Paid newsletters are a tax on attention", name: "Ferrow Lisk" } } },
    { id: "N3", tag: "running joke", writer: "Imra Vossel", net: "LinkedIn post", lead: [1],
      s: ["The office stapler has jammed on every deadline this quarter, so we now ask it for permission first.", "Our launch checklist went from 30 items to 12.", "The stapler said yes."],
      marks: { needsContext: ["The stapler said yes"] } },
    { id: "N4", tag: "footnote marker", writer: "Tamsin Quell", net: "Notes", lead: [0, 1],
      s: ["Open rates are a weak signal since mail apps started preloading images.[2]", "I now track replies and forwards instead."],
      marks: {} },
    { id: "N5", tag: "bold on a network without bold", writer: "Rhun Galloway", net: "LinkedIn post", lead: [0, 1],
      s: ["The one rule I kept from ten years of editing: **cut the first paragraph**.", "Most drafts start in the second one."],
      marks: {} },
    { id: "N6", tag: "writer who writes in lowercase", writer: "Pell Arrowood", net: "Notes", lead: [0, 1],
      s: ["i write every draft on my phone, on the bus.", "the edits happen at a desk, never the words."],
      marks: {} },
    { id: "N7", tag: "plain passage", writer: "Imra Vossel", net: "LinkedIn post", lead: [0, 1],
      s: ["We publish on Tuesdays because our readers asked for it.", "Ask yours before you copy anyone's schedule."],
      marks: {} }
  ];

  const OPTIONS = {
    caveat: [["keep", "keep clauses after though, but, although"], ["trim", "trim trailing clauses for punch"]],
    credit: [["keep", "keep who said a quotation"], ["quote", "keep the quoted words only"]],
    close: [["none", "use the marked sentences only"], ["punch", "end on the article's shortest line"]],
    footnote: [["strip", "remove footnote markers"], ["keep", "copy text as is"]],
    format: [["network", "convert bold per network"], ["markdown", "keep markdown everywhere"]],
    voice: [["writer", "keep the writer's capitalisation"], ["sentence", "capitalise every sentence"]]
  };
  const LABEL = { caveat: "Caveats", credit: "Quotations", close: "Closing line", footnote: "Footnotes", format: "Formatting", voice: "Voice" };
  const RELEASES = {
    "Release A": { caveat: "trim", credit: "quote", close: "none", footnote: "keep", format: "network", voice: "sentence" },
    "Release B": { caveat: "keep", credit: "keep", close: "punch", footnote: "strip", format: "markdown", voice: "writer" }
  };
  const custom = { caveat: "keep", credit: "keep", close: "none", footnote: "strip", format: "network", voice: "writer" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function makeNote(c, o) {
    const idx = c.lead.slice();
    if (o.close === "punch") {
      const shortest = c.s.reduce((b, x, i) => (x.length < c.s[b].length ? i : b), 0);
      if (!idx.includes(shortest)) idx.push(shortest);
    }
    const out = idx.map((i) => {
      let x = c.s[i];
      if (o.caveat === "trim") x = x.replace(/, (?:though|but|although) [^.]*\./, ".");
      if (o.credit === "quote") x = x.replace(/^As (?:the critic )?[^:]+ put it: "(.+)"$/, "$1");
      if (o.footnote === "strip") x = x.replace(/\[\d+\]/g, "");
      if (o.format === "network" && !NETWORKS[c.net].bold) x = x.replace(/\*\*(.+?)\*\*/g, "$1");
      if (o.voice === "sentence") x = x.charAt(0).toUpperCase() + x.slice(1);
      return x;
    });
    return out.join(" ");
  }
  function check(c, note) {
    const p = [], m = c.marks;
    if (m.caveat && note.includes(m.caveat.claim) && !note.includes(m.caveat.keep)) p.push({ cat: "caveat", why: `claim kept without ‘${m.caveat.keep}’` });
    if (m.credit && note.includes(m.credit.quote) && !note.includes(m.credit.name)) p.push({ cat: "credit", why: `${m.credit.name}'s words now read as the writer's` });
    (m.needsContext || []).forEach((s) => { if (note.includes(s)) p.push({ cat: "context", why: `‘${s}’ only works after the paragraph before it` }); });
    if (/\[\d+\]/.test(note)) p.push({ cat: "format", why: "footnote marker " + note.match(/\[\d+\]/)[0] + " stranded in the Note" });
    if (!NETWORKS[c.net].bold && /\*\*/.test(note)) p.push({ cat: "format", why: c.net + " shows ** as literal asterisks" });
    if (WRITERS[c.writer].lowercase && /[A-Z]/.test(note)) p.push({ cat: "voice", why: c.writer + " writes in lowercase; the Note does not" });
    return p;
  }
  const runAll = (o) => CASES.map((c) => { const note = makeNote(c, o); return { c, note, p: check(c, note) }; });
  const API = { CASES, WRITERS, NETWORKS, RELEASES, custom, makeNote, check, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["caveat", "Lost caveats"], ["credit", "Wrong credits"], ["context", "Lost context"], ["voice", "Voice drift"], ["format", "Broken formatting"]];
  let ver = "Release A", sel = "N1";
  function render() {
    $("nrq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("nrq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const ok = R.filter((r) => !r.p.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("nrq-stats").innerHTML = st("Notes safe to post", ok, ok === R.length ? "good" : "warn", "of " + R.length) +
      st("Problems found", R.reduce((s, r) => s + r.p.length, 0), R.some((r) => r.p.length) ? "bad" : "good", "across all Notes");
    $("nrq-net").innerHTML = `<div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:520px"><thead><tr><th>Network</th>${CAT.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead><tbody>${Object.keys(NETWORKS).map((n) => `<tr><td>${n}</td>${CAT.map(([k]) => { const x = R.filter((r) => r.c.net === n).reduce((s, r) => s + r.p.filter((q) => q.cat === k).length, 0); return `<td>${x ? `<span class="pill bad">${x}</span>` : "0"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
    const keys = (X) => new Set(X.flatMap((r) => r.p.map((q) => r.c.id + "|" + q.why)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("nrq-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("nrq-list").innerHTML = R.map((r) => `<button class="case ${r.p.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.tag)}</b><div class="meta">${esc(r.c.writer)}, to ${esc(r.c.net)}</div><span class="pill ${r.p.length ? "bad" : "good"}">${r.p.length ? r.p.length + " problem" + (r.p.length > 1 ? "s" : "") : "safe to post"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel);
    $("nrq-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.tag)}: invented writer ${esc(r.c.writer)}, Note for ${esc(r.c.net)}</div>
      <div class="nrq-pair"><div style="min-width:0"><div class="label">Article passage</div><pre class="mono small" style="white-space:pre-wrap">${esc(r.c.s.join(" "))}</pre></div>
      <div style="min-width:0"><div class="label">Note from this release</div><pre class="mono small" style="white-space:pre-wrap">${esc(r.note)}</pre></div></div>
      ${r.p.length ? `<p class="small">${r.p.map((q) => `<span class="pill bad">${esc(q.why)}</span>`).join(" ")}</p>` : '<p class="note">Nothing the hand marks rule out, and the format suits the network.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("nrq-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="nrq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("nrq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("nrq-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("nrq-c-" + k).onchange = () => { custom[k] = $("nrq-c-" + k).value; render(); }));
    render();
  });
})();
