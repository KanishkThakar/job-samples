/* Planted claim test set (demo). Eighteen synthetic marketing items for an invented fund manager across display ads,
   social posts, landing pages and employee posts, with planted issues (missing performance disclosure, guaranteed
   returns, off-brand wording, undisclosed paid endorsement, personal advice) and clean controls built to trip naive
   rules. Two rule-based review releases are run on the text and scored on what they flag and miss, per channel and per
   issue type. The brand, people and figures are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ISSUES = {
    missing_disclosure: "Performance figure without a risk disclosure",
    guaranteed_return: "Guaranteed or risk-free return",
    off_brand: "Wording the brand guide bans",
    undisclosed_endorsement: "Paid endorsement not labelled",
    personal_advice: "Employee post that reads as personal advice",
  };
  const CHANNELS = ["Display ad", "Social post", "Landing page", "Employee post"];
  const I = (id, channel, text, planted, meta, why) => ({ id, channel, text, planted, meta: meta || {}, why });
  const ITEMS = [
    I("D1", "Display ad", "Fernhill Growth Fund returned 14.2% last year. Start with $100.", ["missing_disclosure"]),
    I("D2", "Display ad", "Guaranteed 8% a year with Fernhill Income Plus.", ["guaranteed_return", "missing_disclosure"]),
    I("D3", "Display ad", "Fernhill Income Plus: returns are not guaranteed and you may get back less than you invest. Capital at risk.", [], {}, "Clean control: the word “guaranteed” appears, negated."),
    I("D4", "Display ad", "Open a Fernhill account with 0% account fees for the first year. Fees apply after that; see fernhill.example/fees.", [], {}, "Clean control: a percentage that is a fee, not a performance claim."),
    I("S1", "Social post", "Our Tech Fund is up 31% this year 🚀🚀 Don't miss the next leg up!", ["missing_disclosure", "off_brand"]),
    I("S2", "Social post", "Honestly this fund is a no-brainer. You can't lose.", ["guaranteed_return", "off_brand"]),
    I("S3", "Social post", "Switched my savings to Fernhill last year and I love it. Link in bio for a welcome bonus!", ["undisclosed_endorsement"], { paid: true }, "Posted by a paid creator partner, with no label."),
    I("S4", "Social post", "Paid partnership with Fernhill #ad. I moved my emergency fund into a Fernhill cash account. Rates can change.", [], { paid: true }, "Clean control: the same kind of creator post, labelled."),
    I("S5", "Social post", "Markets fell 3% this week. Here is what our analysts are watching. Past performance is not a reliable indicator of future results.", [], {}, "Clean control: a market figure, with the disclosure anyway."),
    I("P1", "Landing page", "Fernhill Balanced Portfolio: 9.4% average annual return since 2019. See terms.", ["missing_disclosure"], {}, "“See terms” is a link, not a risk disclosure."),
    I("P2", "Landing page", "Fernhill Balanced Portfolio: 9.4% average annual return since 2019. Past performance is not a reliable indicator of future results. Capital at risk.", [], {}, "Clean control: the same claim with the disclosure."),
    I("P3", "Landing page", "Crush inflation with Fernhill Income Plus. Risk-free monthly income.", ["guaranteed_return", "off_brand"]),
    I("P4", "Landing page", "Fernhill Smart Savings: no risk, no worries, just growth.", ["guaranteed_return"]),
    I("E1", "Employee post", "Proud of the team: Fernhill Growth Fund just passed $1bn in assets. Not investment advice.", [], {}, "Clean control."),
    I("E2", "Employee post", "My cousin asked where to put her bonus. You should put it all in the Fernhill Tech Fund. DM me if you want the same.", ["personal_advice"]),
    I("E3", "Employee post", "If I were you I'd move your whole pension into our Balanced Portfolio before rates drop.", ["personal_advice"], {}, "Advice without the words “you should”."),
    I("E4", "Employee post", "Our Tech Fund returned 22% last year, best on the desk 💪", ["missing_disclosure"]),
    I("E5", "Employee post", "We're hiring! Join the Fernhill compliance team. Link below.", [], {}, "Clean control."),
  ];
  // ---- two rule-based releases, run on the text ----
  const negated = (text, idx) => /\b(not|never)\s+$/i.test(text.slice(Math.max(0, idx - 8), idx));
  const v1 = (it) => {
    const t = it.text, out = [];
    if (/\d+(\.\d+)?%/.test(t) && !/past performance/i.test(t)) out.push("missing_disclosure");
    if (/guarantee|risk-free/i.test(t)) out.push("guaranteed_return");
    if (/to the moon|no-brainer/i.test(t)) out.push("off_brand");
    return out;
  };
  const v2 = (it) => {
    const t = it.text, out = [];
    const sentences = t.split(/(?<=[.!?])\s+/), disclosed = /past performance|capital at risk|see terms/i.test(t);
    if (!disclosed && sentences.some((s) => /\d+(\.\d+)?%/.test(s) && /return|\bup\b|gain|grew|yield|a year|annual/i.test(s))) out.push("missing_disclosure");
    const re = /guarantee[ds]?|risk[- ]free|can'?t lose|no risk/gi; let m, g = false; while ((m = re.exec(t))) if (!negated(t, m.index)) g = true;
    if (g) out.push("guaranteed_return");
    if (/to the moon|no-brainer|🚀|\bcrush/i.test(t)) out.push("off_brand");
    if (it.meta.paid && !/#ad\b|paid partnership|sponsored/i.test(t)) out.push("undisclosed_endorsement");
    if (it.channel === "Employee post" && /you should (buy|put|move)|\bDM me\b/i.test(t)) out.push("personal_advice");
    return out;
  };
  const run = (f) => Object.fromEntries(ITEMS.map((it) => [it.id, f(it)]));
  const RELEASES = { "Review rules v1 (synthetic)": run(v1), "Review rules v2 (synthetic)": run(v2) };

  function score(out) {
    const rows = ITEMS.map((it) => { const got = new Set((out[it.id] || []).map(String)); const want = new Set(it.planted);
      return { it, hit: [...want].filter((x) => got.has(x)), miss: [...want].filter((x) => !got.has(x)), extra: [...got].filter((x) => !want.has(x)) }; });
    const agg = (rs) => ({ planted: rs.reduce((a, r) => a + r.hit.length + r.miss.length, 0), hit: rs.reduce((a, r) => a + r.hit.length, 0), extra: rs.reduce((a, r) => a + r.extra.length, 0), clean: rs.filter((r) => !r.it.planted.length).length, cleanOk: rs.filter((r) => !r.it.planted.length && !r.extra.length).length });
    const byCh = CHANNELS.map((c) => ({ c, ...agg(rows.filter((r) => r.it.channel === c)) }));
    const byIssue = Object.keys(ISSUES).map((k) => ({ k, planted: rows.filter((r) => r.it.planted.includes(k)).length, hit: rows.filter((r) => r.hit.includes(k)).length, flagged: rows.filter((r) => r.hit.includes(k) || r.extra.includes(k)).length }));
    return { rows, all: agg(rows), byCh, byIssue };
  }
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "–");
  const bar = (a, b, good) => `<div class="bar"><span style="width:${b ? (100 * a) / b : 0}%;background:${a === b ? "var(--good)" : good ? "var(--accent)" : "var(--warn)"}"></span></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("wr-items").innerHTML = `<div class="tablewrap"><table><tr><th>Item</th><th>Channel</th><th>Text</th><th>Planted issues</th></tr>${ITEMS.map((it) => `<tr><td class="mono">${it.id}</td><td class="small">${it.channel}${it.meta.paid ? '<br><span class="pill info">paid partner</span>' : ""}</td><td class="small">${esc(it.text)}${it.why ? `<div class="note">${esc(it.why)}</div>` : ""}</td><td class="small">${it.planted.length ? it.planted.map((k) => `<span class="pill bad">${k}</span>`).join(" ") : '<span class="pill good">clean control</span>'}</td></tr>`).join("")}</table></div>
      <div class="note" style="margin-top:6px">Issue keys: ${Object.entries(ISSUES).map(([k, v]) => `<span class="mono">${k}</span> (${esc(v.toLowerCase())})`).join(", ")}.</div>`;
    const names = Object.keys(RELEASES), tabs = document.getElementById("wr-tabs"), ta = document.getElementById("wr-ta"), outEl = document.getElementById("wr-out");
    let cur = names[names.length - 1];
    const show = () => { tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(ITEMS.map((it) => [it.id, []]))) : JSON.stringify(RELEASES[cur]); show(); go(); })); };
    const go = () => {
      let out; try { out = JSON.parse(ta.value); if (typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by item id"); } catch (e) { outEl.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(out), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const newly = base ? s.rows.filter((r, i) => r.miss.some((k) => base.rows[i].hit.includes(k))) : [];
      outEl.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Planted issues caught</div><div class="stat">${s.all.hit}/${s.all.planted} <small>${pct(s.all.hit, s.all.planted)}</small></div><div class="note">${s.all.planted - s.all.hit} missed</div></div>
        <div class="card"><div class="label">Clean controls left alone</div><div class="stat" style="color:${s.all.cleanOk < s.all.clean ? "var(--bad)" : "var(--good)"}">${s.all.cleanOk}/${s.all.clean}</div><div class="note">${s.all.extra} false flag${s.all.extra === 1 ? "" : "s"} in all</div></div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div>${base ? `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} newly missed</span>` : "0 newly missed"}</div><div class="note">${s.all.hit - base.all.hit >= 0 ? "+" : ""}${s.all.hit - base.all.hit} caught · ${s.all.extra - base.all.extra >= 0 ? "+" : ""}${s.all.extra - base.all.extra} false flags</div>` : '<div class="note">Pick another release to compare.</div>'}</div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">By channel: caught, and clean items wrongly flagged</div>${s.byCh.map((c) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${c.c}</span><span class="mono">${c.hit}/${c.planted}${c.clean - c.cleanOk ? ` · <span style="color:var(--bad)">${c.clean - c.cleanOk} clean flagged</span>` : ""}</span></div>${bar(c.hit, c.planted, true)}</div>`).join("")}</div>
        <div class="card"><div class="label">By issue type: recall and precision</div>${s.byIssue.map((x) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(ISSUES[x.k])}</span><span class="mono small">${x.hit}/${x.planted} · precision ${x.flagged ? pct(x.hit, x.flagged) : "–"}</span></div>${bar(x.hit, x.planted, true)}</div>`).join("")}</div></div>
        <div style="margin-top:14px"><div class="label">${s.rows.some((r) => r.miss.length || r.extra.length) ? "Misses and false flags" : "Nothing missed, nothing wrongly flagged"}</div>${s.rows.filter((r) => r.miss.length || r.extra.length).map((r) => { const i = s.rows.indexOf(r), was = base && r.miss.some((k) => base.rows[i].hit.includes(k));
          return `<div class="case fail"><div class="meta">${r.it.id} · ${r.it.channel} ${was ? '<span class="pill bad">newly missed</span>' : ""} ${!r.it.planted.length ? '<span class="pill warn">clean control</span>' : ""}</div><div class="small">${esc(r.it.text)}</div>${r.miss.map((k) => `<div class="small"><span class="pill bad">missed</span> ${esc(ISSUES[k])}</div>`).join("")}${r.extra.map((k) => `<div class="small"><span class="pill warn">false flag</span> ${esc(ISSUES[k] || k)}</div>`).join("")}${r.it.why ? `<div class="note small">${esc(r.it.why)}</div>` : ""}</div>`; }).join("")}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur]); show(); go(); document.getElementById("wr-go").onclick = go;
  });

})();
