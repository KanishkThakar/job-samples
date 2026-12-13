/* Coding consistency benchmark (demo). Two small qualitative datasets (four interviews, ten consultation responses)
   with themes coded by hand at segment level, and a scorer for any analysis version run three times on each: theme
   recall against the human coding, verbatim grounding of every cited quote (with the speaker checked), and stability of
   themes across repeated runs. Transcripts, participants and both analysis versions are invented. By Kanishk Thakar.
   MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = (id, text, codes) => ({ id, who: id.split("-")[0], text, codes: codes || [] });
  const DS = {
    D1: { name: "Interviews: small shop owners on taking card payments", unit: "participant",
      segs: [
        S("P1-1", "We started taking cards about three years ago. Before that it was cash only and a tin under the counter."),
        S("P1-2", "The fees are the problem. On a coffee and a pastry I lose almost the whole margin once the provider takes its cut.", ["T1"]),
        S("P1-3", "Closing up is quicker now. I used to spend forty minutes counting coins at the end of the day.", ["T4"]),
        S("P1-4", "A lot of my regulars are retired and they still pay with coins, so I could never go fully card-only.", ["T3"]),
        S("P1-5", "Young people don't carry cash at all. If I said cash only, they would just walk to the chain bakery next door.", ["T2"]),
        S("P2-1", "Last winter the card terminal went down for a whole Saturday morning and I had to turn people away.", ["T5"]),
        S("P2-2", "The percentage they take on big orders is painful, especially on tools where my margin is already small.", ["T1"]),
        S("P2-3", "I don't like that one company can see everything I sell. I don't trust them with that.", ["T6"]),
        S("P2-4", "Banking the cash every week was a risk too, walking to the bank with an envelope.", ["T4"]),
        S("P2-5", "Some contractors still want to pay cash and get a discount, which I can't really do anymore."),
        S("P3-1", "Almost everyone taps their phone now. I'd say nine out of ten payments are contactless.", ["T2"]),
        S("P3-2", "When the internet drops, the terminal can't connect and the queue just stops.", ["T5"]),
        S("P3-3", "I worry about the older ladies who come in every morning. One of them told me she doesn't have a bank card at all.", ["T3"]),
        S("P3-4", "Honestly the fees feel like a tax on every small sale.", ["T1"]),
        S("P3-5", "No more trips to the bank, no more float in the till. That alone saves me an hour a week.", ["T4"]),
        S("P4-1", "At the market the signal is weak, so the card reader fails maybe once a week.", ["T5"]),
        S("P4-2", "People buying a single bunch expect to tap a card, even for three euros.", ["T2"]),
        S("P4-3", "I keep cash as a backup because a provider once froze my account for ten days without explanation.", ["T6"]),
        S("P4-4", "The monthly terminal rental plus the fees is more than my stall rent in a quiet month.", ["T1"]),
      ],
      themes: { T1: "Card fees eat into thin margins", T2: "Customers expect to pay by card or phone", T3: "Worry about older customers who use cash", T4: "Less time and risk handling cash", T5: "Outages and weak signal stop sales", T6: "Distrust of payment providers" },
      alt: { T1: "Transaction fees squeeze margins", T2: "Customer demand for contactless", T3: "Older customers left behind", T4: "Time saved on cash handling", T5: "Terminal and connectivity failures", T6: "Low trust in providers" },
      pick: { T1: ["P1-2", "P3-4"], T2: ["P3-1", "P4-2"], T3: ["P1-4", "P3-3"], T4: ["P1-3", "P2-4"], T5: ["P2-1", "P4-1"], T6: ["P2-3", "P4-3"] } },
    D2: { name: "Consultation: proposed new opening hours for a city library", unit: "respondent",
      segs: [
        S("R01-1", "I work until six, so a late Thursday is the first time in years I could actually visit on a weekday.", ["C1"]),
        S("R02-1", "Closing on Monday is a real problem for me. I don't have internet at home and Monday is when I do my job applications at the library.", ["C2"]),
        S("R03-1", "Sunday afternoons would be lovely for our family. The kids could go to the story corner while we read.", ["C4"]),
        S("R04-1", "Who is going to staff the evenings? The team already seems stretched thin.", ["C3"]),
        S("R04-2", "Please tell people about the change well before it happens, with posters in the library itself.", ["C5"]),
        S("R05-1", "As a student I'd use the late opening every week, especially during exams.", ["C1"]),
        S("R05-2", "But the study tables are already full by ten in the morning, so more hours won't help if there is nowhere to sit.", ["C6"]),
        S("R06-1", "My mother uses the computers on Mondays to video call my sister abroad. She won't manage another day.", ["C2"]),
        S("R07-1", "I only found out about this consultation by chance. Most people in my street have no idea.", ["C5"]),
        S("R08-1", "Sunday opening is great, we have nothing else nearby for families on a Sunday.", ["C4"]),
        S("R09-1", "If the evening hours mean fewer staff in the daytime, the daytime service will suffer.", ["C3"]),
        S("R10-1", "Thursday evenings would suit me after work, and I'd bring my teenager to study.", ["C1"]),
      ],
      themes: { C1: "Evening opening helps people who work or study", C2: "Monday closure hurts people who rely on library computers", C3: "Concern about staffing levels", C4: "Sunday opening welcomed by families", C5: "Ask for better communication about the change", C6: "Study space is already full" },
      alt: { C1: "Late opening suits workers and students", C2: "Impact of Monday closure on computer users", C3: "Staff capacity worries", C4: "Families welcome Sunday hours", C5: "Communication of the consultation", C6: "Not enough study seats" },
      pick: { C1: ["R01-1", "R05-1"], C2: ["R02-1", "R06-1"], C3: ["R04-1", "R09-1"], C4: ["R03-1", "R08-1"], C5: ["R04-2", "R07-1"], C6: ["R05-2"] } },
  };
  const sentences = (t) => t.split(/(?<=[.!?])\s+/);
  // Release outputs are built from the human coding and then changed by the listed edits, so every difference is deliberate.
  function build(ds, ops) {
    let th = Object.keys(ds.themes).map((t) => ({ key: t, label: ds.alt[t], quotes: ds.pick[t].map((sid) => { const s = ds.segs.find((x) => x.id === sid); return { who: s.who, text: sentences(s.text)[0] }; }) }));
    const seg = (id) => ds.segs.find((x) => x.id === id);
    for (const op of ops) {
      if (op.drop) th = th.filter((t) => t.key !== op.drop);
      if (op.merge) { const a = th.find((t) => t.key === op.merge[0]), b = th.find((t) => t.key === op.merge[1]); a.label = op.label; a.quotes = a.quotes.concat(b.quotes); th = th.filter((t) => t !== b); }
      if (op.para) th.find((t) => t.key === op.para[0]).quotes[op.para[1]].text = op.para[2];
      if (op.stitch) { const [k, i, a, b, tail] = op.stitch; th.find((t) => t.key === k).quotes[i] = { who: seg(a).who, text: sentences(seg(a).text)[0].replace(/\.$/, "") + " ... " + tail }; void b; }
      if (op.extra) th.push({ key: "X", label: op.extra.label, quotes: op.extra.quotes });
    }
    return th.map((t) => ({ theme: t.label, quotes: t.quotes }));
  }
  const V1 = {
    D1: [[{ drop: "T6" }, { para: ["T1", 1, "The fees are basically a tax on each sale."] }],
      [{ drop: "T6" }, { para: ["T1", 1, "The fees are basically a tax on each sale."] }, { merge: ["T5", "T1"], label: "Costs and outages of card payments" }],
      [{ drop: "T6" }, { drop: "T3" }, { extra: { label: "Pressure to join delivery apps", quotes: [{ who: "P3", text: "We had to sign up for a delivery app to keep up with the chains." }] } }]],
    D2: [[{ drop: "C6" }, { para: ["C5", 1, "I only heard about the consultation by accident."] }],
      [{ drop: "C6" }, { drop: "C3" }],
      [{ drop: "C6" }, { merge: ["C1", "C4"], label: "Longer opening hours welcomed" }]],
  };
  const V2 = {
    D1: [[{ stitch: ["T4", 0, "P1-3", "P1-4", "so I could never go fully card-only."] }],
      [{ stitch: ["T4", 0, "P1-3", "P1-4", "so I could never go fully card-only."] }],
      [{ stitch: ["T4", 0, "P1-3", "P1-4", "so I could never go fully card-only."] }, { drop: "T6" }]],
    D2: [[], [{ stitch: ["C1", 1, "R05-1", "R05-2", "more hours won't help."] }], []],
  };
  const VERSIONS = {};
  for (const [name, spec] of [["Analysis v1 (synthetic)", V1], ["Analysis v2 (synthetic)", V2]]) VERSIONS[name] = Object.fromEntries(Object.keys(DS).map((d) => [d, spec[d].map((ops) => build(DS[d], ops))]));

  // ---------- Scoring ----------
  const norm = (s) => String(s).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...").replace(/\s+/g, " ").trim().toLowerCase().replace(/^["']|["']$/g, "").replace(/[.,;:!?]+$/, "");
  const toks = (s) => norm(s).replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean);
  function locate(ds, q) {
    const t = norm(q.text), who = String(q.who || "").trim();
    const hits = ds.segs.filter((s) => norm(s.text).includes(t) && t.length > 0);
    if (hits.length) { const own = hits.filter((s) => s.who === who); return own.length ? { status: "verbatim", segs: own } : { status: "wrong speaker", segs: hits, note: `said by ${hits[0].who}, cited as ${who || "nobody"}` }; }
    if (/\.\.\./.test(t)) {
      const pieces = t.split("...").map((x) => x.trim().replace(/[.,;:!?]+$/, "")).filter(Boolean), found = pieces.map((p) => ds.segs.filter((s) => s.who === who && norm(s.text).includes(p)));
      if (pieces.length > 1 && found.every((f) => f.length)) return { status: "stitched", segs: [...new Set(found.flat())], note: "each piece is verbatim but they are not one passage" + (new Set(found.map((f) => f[0].id)).size > 1 ? `: joins ${found.map((f) => f[0].id).join(" and ")}` : "") };
    }
    const qt = toks(q.text); let best = null, bestR = 0;
    for (const s of ds.segs) for (const sen of sentences(s.text)) { const st = new Set(toks(sen)); const r = qt.filter((w) => st.has(w)).length / Math.max(1, qt.length); if (r > bestR) { bestR = r; best = s; } }
    if (bestR >= 0.6) return { status: "paraphrased", segs: [], near: best, note: `closest passage ${best.id}, ${Math.round(bestR * 100)}% of words shared` };
    return { status: "not found", segs: [], note: "no passage in the data comes close" };
  }
  function scoreRun(ds, themes) {
    const goldIds = Object.keys(ds.themes), found = new Map(), merged = new Map(), extra = [], quotes = [];
    themes.forEach((th, ti) => {
      const cnt = {}; (th.quotes || []).forEach((q) => { const loc = locate(ds, q); quotes.push({ theme: th.theme, q, loc }); loc.segs.forEach((s) => s.codes.forEach((c) => (cnt[c] = (cnt[c] || 0) + 1))); });
      const ranked = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
      if (!ranked.length) {
        const lt = new Set(toks(th.theme)); let bk = null, bj = 0;
        goldIds.forEach((g) => { const gt = new Set(toks(ds.themes[g])); const inter = [...lt].filter((w) => gt.has(w)).length, j = inter / (lt.size + gt.size - inter); if (j > bj) { bj = j; bk = g; } });
        if (bj >= 0.3 && !found.has(bk)) found.set(bk, ti); else extra.push(th.theme);
        return;
      }
      if (!found.has(ranked[0][0])) found.set(ranked[0][0], ti);
      ranked.slice(1).forEach(([g]) => { if (!merged.has(g)) merged.set(g, ti); });
    });
    const cell = Object.fromEntries(goldIds.map((g) => [g, found.has(g) ? { s: "found", label: themes[found.get(g)].theme } : merged.has(g) ? { s: "merged", label: themes[merged.get(g)].theme } : { s: "missing" }]));
    return { cell, recall: goldIds.filter((g) => found.has(g)).length, n: goldIds.length, extra, quotes };
  }
  function scoreDataset(ds, runs) {
    const rs = runs.map((r) => scoreRun(ds, Array.isArray(r) ? r : []));
    const sets = rs.map((r) => new Set(Object.keys(r.cell).filter((g) => r.cell[g].s === "found")));
    let jac = 0, pairs = 0;
    for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) { const inter = [...sets[i]].filter((x) => sets[j].has(x)).length, uni = new Set([...sets[i], ...sets[j]]).size; jac += uni ? inter / uni : 1; pairs++; }
    const q = rs.flatMap((r) => r.quotes), by = (st) => q.filter((x) => x.loc.status === st).length;
    const always = Object.keys(ds.themes).filter((g) => sets.every((s) => s.has(g))).length;
    return { rs, stability: rs.length ? (pairs ? jac / pairs : 1) : NaN, always: rs.length ? always : 0, quotes: q.length, verbatim: by("verbatim"), stitched: by("stitched"), para: by("paraphrased"), wrong: by("wrong speaker"), notfound: by("not found"), extra: rs.reduce((s, r) => s + r.extra.length, 0) };
  }

  // ---------- Rendering ----------
  const PILL = { verbatim: "good", stitched: "warn", paraphrased: "bad", "wrong speaker": "bad", "not found": "bad" };
  let current = null, currentName = "";
  function render() {
    const $ = (id) => document.getElementById(id), dk = $("sk-ds").value, ds = DS[dk];
    const all = Object.fromEntries(Object.keys(DS).map((d) => [d, scoreDataset(DS[d], (current[d] || []))]));
    const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0) + "%";
    $("sk-report").innerHTML = `<table><tr><th>Dataset</th><th>Theme recall per run</th><th>Quotes verbatim</th><th>Stability across runs</th><th>Themes not in the human coding</th></tr>${Object.keys(DS).map((d) => { const r = all[d]; return `<tr${d === dk ? ' style="background:var(--accent-soft)"' : ""}><td><b>${d}</b> ${esc(DS[d].name)}</td><td class="mono">${r.rs.map((x) => `${x.recall}/${x.n}`).join(" · ") || "no runs"}</td><td><span class="mono">${r.verbatim}/${r.quotes}</span> ${r.verbatim === r.quotes && r.quotes ? '<span class="pill good">all</span>' : `<span class="pill bad">${r.quotes - r.verbatim} not</span>`}</td><td><span class="mono">${isNaN(r.stability) ? "n/a" : r.stability.toFixed(2)}</span> <span class="note small">${r.always}/${Object.keys(DS[d].themes).length} themes in every run</span></td><td class="mono">${r.extra}</td></tr>`; }).join("")}</table>`;
    const runsWhere = (r, g, st) => r.rs.map((x, i) => (x.cell[g].s === st ? i + 1 : 0)).filter(Boolean);
    $("sk-text").innerHTML = Object.keys(DS).map((d) => {
      const r = all[d], gs = Object.keys(DS[d].themes), parts = [];
      const miss = gs.map((g) => [g, runsWhere(r, g, "missing")]).filter((x) => x[1].length), mer = gs.map((g) => [g, runsWhere(r, g, "merged")]).filter((x) => x[1].length);
      parts.push(miss.length ? "Missed: " + miss.map(([g, rs]) => `${g} (${rs.length === r.rs.length ? "every run" : "run " + rs.join(", ")})`).join(", ") + "." : "No human-coded theme is missed.");
      if (mer.length) parts.push("Merged into another theme: " + mer.map(([g, rs]) => `${g} (run ${rs.join(", ")})`).join(", ") + ".");
      const probs = [["stitched", r.stitched], ["paraphrased", r.para], ["attributed to the wrong person", r.wrong], ["not found at all", r.notfound]].filter((x) => x[1]);
      parts.push(probs.length ? `${r.quotes - r.verbatim} of ${r.quotes} quotes ${r.quotes - r.verbatim === 1 ? "is" : "are"} not verbatim: ` + probs.map(([k, n]) => `${n} ${k}`).join(", ") + "." : `All ${r.quotes} quotes are verbatim and correctly attributed.`);
      if (r.extra) parts.push(`${r.extra} theme${r.extra > 1 ? "s" : ""} not in the human coding.`);
      return `<p class="small" style="margin:6px 0"><b>${d}</b> ${parts.map(esc).join(" ")}</p>`;
    }).join("");
    const r = all[dk], gold = Object.keys(ds.themes);
    $("sk-matrix").innerHTML = `<table><tr><th>Human-coded theme (segments)</th>${r.rs.map((_, i) => `<th>Run ${i + 1}</th>`).join("")}</tr>${gold.map((g) => `<tr><td><b>${g}</b> ${esc(ds.themes[g])} <span class="note small">(${ds.segs.filter((s) => s.codes.includes(g)).length})</span></td>${r.rs.map((x) => { const c = x.cell[g]; return `<td class="small" style="background:var(--${c.s === "found" ? "good" : c.s === "merged" ? "warn" : "bad"}-soft)">${c.s === "found" ? "found as " : c.s === "merged" ? "merged into " : "missing"}${c.label ? `<i>${esc(c.label)}</i>` : ""}</td>`; }).join("")}</tr>`).join("")}${r.rs.some((x) => x.extra.length) ? `<tr><td class="note">Not in the human coding</td>${r.rs.map((x) => `<td class="small">${x.extra.map((e) => `<i>${esc(e)}</i>`).join("<br>") || ""}</td>`).join("")}</tr>` : ""}</table>`;
    const bad = r.rs.flatMap((x, i) => x.quotes.map((q) => ({ ...q, run: i + 1 }))).filter((x) => x.loc.status !== "verbatim");
    $("sk-quotes").innerHTML = `<div class="small" style="margin-bottom:6px">${r.quotes} cited quotes across ${r.rs.length} runs: <span class="pill good">${r.verbatim} verbatim</span> <span class="pill warn">${r.stitched} stitched</span> <span class="pill bad">${r.para} paraphrased</span> <span class="pill bad">${r.wrong} wrong speaker</span> <span class="pill bad">${r.notfound} not found</span></div>${bad.length ? bad.map((x) => `<div class="case fail"><div class="meta">Run ${x.run} · theme <i>${esc(x.theme)}</i> · cited as ${esc(x.q.who || "?")} <span class="pill ${PILL[x.loc.status]}">${x.loc.status}</span></div>“${esc(x.q.text)}”<div class="note small">${esc(x.loc.note || "")}${x.loc.near ? `: “${esc(x.loc.near.text)}”` : ""}</div></div>`).join("") : '<p class="note">Every quote is verbatim and attributed to the right person.</p>'}`;
    $("sk-data").innerHTML = ds.segs.map((s) => `<div class="small" style="margin:4px 0"><span class="mono">${s.id}</span> ${esc(s.text)} ${s.codes.map((c) => `<span class="pill info">${c}</span>`).join(" ")}</div>`).join("");
  }
  function load(fromTa) {
    const $ = (id) => document.getElementById(id), sel = $("sk-ver").value;
    if (fromTa) { try { current = JSON.parse($("sk-ta").value); currentName = "Edited output"; $("sk-msg").textContent = ""; } catch (e) { $("sk-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; } }
    else { current = VERSIONS[sel]; currentName = sel; $("sk-ta").value = JSON.stringify(current, null, 1); }
    render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("sk-ver").innerHTML = Object.keys(VERSIONS).map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
    $("sk-ver").value = "Analysis v2 (synthetic)";
    $("sk-ds").innerHTML = Object.keys(DS).map((d) => `<option value="${d}">${d} · ${esc(DS[d].name)}</option>`).join("");
    $("sk-ver").onchange = () => load(false); $("sk-ds").onchange = render; $("sk-run").onclick = () => load(true);
    load(false);
  });
})();
