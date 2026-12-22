/* Markdown round-trip regression suite (demo). Eight invented .md notes with hard cases planted on purpose: an uneven
   table, front matter with a comment, a list mixing tabs and spaces, a code fence that holds Markdown and another
   fence, a wiki link with an alias and an embed, emoji with right-to-left text and a decomposed accent, a note changed
   by another app while it is open, and a plain note. Each note is opened, edited in one known place and saved by a
   simulated editor whose save rules depend on the release; the tool compares the saved bytes with the original plus
   that one edit and reports every byte that changed outside the edit. All notes are invented. By Kanishk Thakar.
   MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const NOTES = [
    { id: "N1", file: "pricing.md", tag: "uneven table", text: "# Pricing notes\n\n| Plan | Cost |\n|---|---|\n| Solo | 4 |\n| Team plan | 12 |\n\nCheck again Friday.\n", edit: ["Friday", "Monday"] },
    { id: "N2", file: "trip.md", tag: "front matter with a comment", text: "---\ntitle: Trip plan\n# keep this private\ntags:  [travel]\n---\n\nPack the blue bag.\n", edit: ["blue", "green"] },
    { id: "N3", file: "lists.md", tag: "tabs and spaces mixed", text: "- groceries\n\t- oats\n    - rice\n\t\t- brown\n- errands\n", edit: ["errands", "post office"] },
    { id: "N4", file: "snippets.md", tag: "fence inside a fence", text: "Example:\n\n````md\n```js\nif (ok) {\n\tsave();\n}\n```\n| a | bb |\n|-|-|\n````\n\nDone.\n", edit: ["Example", "Sample"] },
    { id: "N5", file: "links.md", tag: "wiki link alias and embed", text: "See [[Project Kestrel|the plan]] and ![[sketch.png]].\n", edit: ["See", "Read"] },
    { id: "N6", file: "lunch.md", tag: "emoji and right-to-left text", text: "Lunch \u{1F35C} with Zo\u00eb at the cafe\u0301\n\u200F\u05e9\u05dc\u05d5\u05dd \u05e2\u05d5\u05dc\u05dd\u200F\n", edit: ["Lunch", "Dinner"] },
    { id: "N7", file: "ideas.md", tag: "changed outside while open", text: "Ideas\n- one\n", disk: "Ideas\n- one\n- two (added from another app)\n", edit: ["one", "first"] },
    { id: "N8", file: "todo.md", tag: "plain note", text: "Call the plumber.\nBuy stamps.\n", edit: ["stamps", "envelopes"] }
  ];
  const OPTIONS = {
    table: [["keep", "keep table cells as typed"], ["pad", "pad table columns to equal width"]],
    front: [["keep", "keep front matter text as is"], ["yaml", "re-write front matter as clean YAML"]],
    indent: [["keep", "keep tabs and spaces"], ["spaces", "turn leading tabs into 4 spaces"]],
    fence: [["length", "a fence closes only on a fence as long"], ["naive", "any ``` line opens or closes a fence"]],
    wiki: [["keep", "keep [[links]] and ![[embeds]]"], ["md", "rewrite them as Markdown links"]],
    text: [["keep", "keep characters as typed"], ["nfc", "normalise to NFC and drop direction marks"]],
    outside: [["merge", "reload a file changed on disk"], ["overwrite", "save the open buffer over it"]]
  };
  const LABEL = { table: "Tables", front: "Front matter", indent: "Indentation", fence: "Code fences", wiki: "Wiki links", text: "Unicode", outside: "Outside changes" };
  const RELEASES = {
    "Release A": { table: "pad", front: "yaml", indent: "keep", fence: "length", wiki: "md", text: "keep", outside: "overwrite" },
    "Release B": { table: "keep", front: "keep", indent: "spaces", fence: "naive", wiki: "keep", text: "nfc", outside: "merge" }
  };
  const custom = { table: "keep", front: "keep", indent: "keep", fence: "length", wiki: "keep", text: "keep", outside: "merge" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function padTable(rows) {
    const cells = rows.map((r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    const w = []; cells.forEach((r) => r.forEach((c, i) => { if (!/^-+$/.test(c)) w[i] = Math.max(w[i] || 3, c.length); }));
    return cells.map((r) => "| " + r.map((c, i) => (/^-+$/.test(c) ? "-".repeat(w[i] || 3) : c.padEnd(w[i] || 3))).join(" | ") + " |");
  }
  // The simulated editor's save: walks lines, tracks front matter and code fences, applies this release's rules outside code.
  function save(src, o) {
    const lines = src.split("\n"), out = [];
    let fence = null, front = lines[0] === "---", table = [];
    const flush = () => { if (table.length) { out.push(...(o.table === "pad" ? padTable(table) : table)); table = []; } };
    lines.forEach((ln, i) => {
      if (front) {
        if (i > 0 && ln === "---") { front = false; out.push(ln); return; }
        if (o.front === "yaml" && i > 0) { if (/^\s*#/.test(ln)) return; ln = ln.replace(/^(\w+):\s+/, "$1: "); }
        out.push(ln); return;
      }
      const m = ln.match(/^(`{3,})/);
      if (fence) {
        const closes = o.fence === "naive" ? !!m : !!(m && m[1].length >= fence.length && /^`+\s*$/.test(ln));
        if (closes) fence = null;
        out.push(ln); return;
      }
      if (m) { flush(); fence = m[1]; out.push(ln); return; }
      if (/^\|/.test(ln)) { table.push(ln); return; }
      flush();
      if (o.indent === "spaces") ln = ln.replace(/^\t+/, (t) => "    ".repeat(t.length));
      if (o.wiki === "md") ln = ln.replace(/!\[\[([^\]]+)\]\]/g, "![]($1)").replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "[$2]($1.md)");
      if (o.text === "nfc") ln = ln.normalize("NFC").replace(/[\u200E\u200F]/g, "");
      out.push(ln);
    });
    flush();
    return out.join("\n");
  }
  const applyEdit = (s, e) => s.replace(e[0], e[1]);
  const bytes = (s) => new TextEncoder().encode(s);
  function compare(exp, got) {
    const a = bytes(exp), b = bytes(got); let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
    if (p === a.length && p === b.length) return { changed: 0, at: null, line: null, a: a.length, b: b.length };
    let s = 0; while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    const line = new TextDecoder().decode(a.slice(0, p)).split("\n").length;
    return { changed: Math.max(a.length, b.length) - p - s, at: p, line, a: a.length, b: b.length };
  }
  function runNote(n, o) {
    const disk = n.disk || n.text, opened = o.outside === "merge" ? disk : n.text;
    const expected = applyEdit(disk, n.edit), saved = applyEdit(save(opened, o), n.edit);
    return { n, expected, saved, diff: compare(expected, saved) };
  }
  const runAll = (o) => NOTES.map((n) => runNote(n, o));
  const API = { NOTES, RELEASES, custom, optsFor, save, compare, runAll };
  if (typeof module === "object" && module) module.exports = API;
  if (typeof document === "undefined") return;

  const vis = (s) => esc(s.replace(/\t/g, "\u21E5\t").replace(/\u200F/g, "[RLM]").replace(/\u200E/g, "[LRM]").replace(/ +$/gm, (m) => "\u00B7".repeat(m.length)));
  let ver = "Release A", sel = "N1";
  function render() {
    $("mtx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("mtx-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), ok = R.filter((r) => !r.diff.changed).length, tot = R.reduce((t, r) => t + r.diff.changed, 0);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("mtx-stats").innerHTML = st("Notes saved byte for byte", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Bytes changed outside the edit", tot, tot ? "bad" : "good", "across all notes");
    $("mtx-reg").textContent = ver === "Release A" ? "Release A is the baseline." : (() => { const A = runAll(RELEASES["Release A"]); const fixed = R.filter((r, i) => !r.diff.changed && A[i].diff.changed).length, broke = R.filter((r, i) => r.diff.changed && !A[i].diff.changed).length; return `Against Release A: ${fixed} notes fixed, ${broke} newly changed.`; })();
    $("mtx-list").innerHTML = R.map((r) => `<button class="case ${r.diff.changed ? "fail" : "pass"}" data-k="${r.n.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.n.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.n.id} ${esc(r.n.file)}</b><div class="meta">${esc(r.n.tag)}</div><span class="pill ${r.diff.changed ? "bad" : "good"}">${r.diff.changed ? r.diff.changed + " byte" + (r.diff.changed === 1 ? "" : "s") + " changed" : "byte for byte"}</span></button>`).join("");
    const r = R.find((x) => x.n.id === sel), d = r.diff, el = r.expected.split("\n"), sl = r.saved.split("\n");
    const mark = (L, other) => L.map((l, i) => (l === other[i] ? vis(l) : `<mark style="background:#ffe3a3;color:#15171d">${vis(l) || " "}</mark>`)).join("\n");
    $("mtx-detail").innerHTML = `<div class="label">${r.n.id} ${esc(r.n.file)}: ${esc(r.n.tag)}</div>
      <p class="small">Edit: replace ‘${esc(r.n.edit[0])}’ with ‘${esc(r.n.edit[1])}’.${r.n.disk ? " Another app added a line on disk while the note was open." : ""} Tabs show as \u21E5, trailing spaces as \u00B7.</p>
      <div class="grid2" id="mtx-pair"><div style="min-width:0"><div class="label">Expected (${d.a} bytes)</div><pre class="mono small" style="white-space:pre-wrap">${mark(el, sl)}</pre></div><div style="min-width:0"><div class="label">Saved by ${esc(ver)} (${d.b} bytes)</div><pre class="mono small" style="white-space:pre-wrap">${mark(sl, el)}</pre></div></div>
      ${d.changed ? `<p class="small"><span class="pill bad">${d.changed} byte${d.changed === 1 ? "" : "s"} changed outside the edit</span> first difference at byte ${d.at}, line ${d.line}.</p>` : '<p class="note">Saved file equals the original plus the one edit, byte for byte.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("mtx-custom").innerHTML = `<div class="label">Build your own save rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mtx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mtx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mtx-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("mtx-c-" + k).onchange = () => { custom[k] = $("mtx-c-" + k).value; render(); }));
    render();
  });
})();
