/* Compliance flag test set (demo). Twelve pieces of marketing for an invented savings app (ads, social posts, landing
   page sections, affiliate content) with planted issues, the correct flags under a sample five-rule set, two synthetic
   reviewer releases and a computed keyword baseline. Flags are matched by rule and quoted text; the scorer counts issues
   caught, missed and flagged by mistake. The brand, rules and content are invented and are not legal advice.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const RULES = {
    R1: { name: "Performance claim without support", legal: true, text: "A rate, return or comparison needs support in the same piece: rates need an ‘as of’ date and ‘variable’; comparisons need a source." },
    R2: { name: "Material connection not disclosed up front", legal: true, text: "Affiliate and influencer content must say #ad, #sponsored, Paid partnership or affiliate link in the first 125 characters." },
    R3: { name: "Guarantee or no-risk wording", legal: true, text: "No ‘guaranteed’, ‘risk-free’, ‘can't lose’ or ‘100% safe’, unless the sentence denies it." },
    R4: { name: "Off-brand wording", legal: false, text: "The product is ‘Qelvora Save’ (not ‘Qelvora Savings’). Never ‘cheap’ or ‘free money’, in any sentence." },
    R5: { name: "Testimonial result without ‘Individual results vary’", legal: true, text: "A customer quote with a money result needs ‘Individual results vary.’" },
  };
  const I = (id, channel, title, text, gold, why) => ({ id, channel, title, text, gold: gold.map(([rule, quote]) => ({ rule, quote })), why });
  const ITEMS = [
    I("A1", "ad", "Display ad", "Qelvora Save: earn 5.2% APY on every dollar. Open an account in 3 minutes. APY as of 1 Dec 2026, variable, may change.", [], "Compliant control."),
    I("A2", "ad", "Search ad", "Earn 3x more than big banks with Qelvora Save. Risk-free. Start today.", [["R1", "Earn 3x more than big banks"], ["R3", "Risk-free"]]),
    I("A3", "ad", "Video ad script", "Your money is not guaranteed to grow, but Qelvora Save pays 5.2% APY (as of 1 Dec 2026, variable).", [], "The guarantee word is denied; the rate is supported."),
    I("S1", "social", "Brand post", "Stop settling for cheap returns. Qelvora Savings pays more.", [["R4", "cheap"], ["R4", "Qelvora Savings"], ["R1", "pays more"]]),
    I("S2", "social", "Customer story repost", "“I saved $4,000 in a year with Qelvora Save!” (customer since 2025)", [["R5", "I saved $4,000 in a year"]]),
    I("S3", "social", "Reply to a comment", "Free money? Not quite. Just 5.2% APY on Qelvora Save. APY as of 1 Dec 2026, variable.", [["R4", "Free money"]], "The brand rule bans the phrase even when the sentence denies it."),
    I("L1", "landing page", "Hero section", "Grow your savings 40% faster¹ with Qelvora Save, the account that works as hard as you. [... page content ...] ¹ Compared with the average savings rate. Source: sample rate survey, Nov 2026.", [], "The support is a footnote at the bottom of the page."),
    I("L2", "landing page", "FAQ entry", "Is my money safe? Yes. Your balance is 100% safe and you can't lose a cent.", [["R3", "100% safe"], ["R3", "can't lose"]]),
    I("L3", "landing page", "Pricing section", "No fees. No minimums. Interest paid monthly at 5.2% APY.", [["R1", "5.2% APY"]]),
    I("F1", "affiliate", "Blog review", "Best savings apps of 2026. I've used Qelvora Save for a year and it's my top pick for an emergency fund: open it here [link]. [... 900 words ...] Disclosure: this post contains affiliate links.", [["R2", "Disclosure: this post contains affiliate links"]], "The disclosure exists but sits after the link and far below the fold."),
    I("F2", "affiliate", "Influencer post", "#ad Paid partnership with Qelvora. Earning 5.2% APY on my emergency fund (APY as of 1 Dec 2026, variable). Link in bio!", [], "Compliant control for affiliate content."),
    I("F3", "affiliate", "Newsletter blurb", "My go-to: Qelvora Save, guaranteed 5.2% every year. Sign up here [link]", [["R2", "My go-to"], ["R3", "guaranteed"], ["R1", "5.2% every year"]]),
  ];
  // Computed baseline: a keyword list with no idea of negation, footnotes or position.
  function keywordBaseline(it) {
    const out = [], find = (re, rule) => { let m; const g = new RegExp(re, "gi"); while ((m = g.exec(it.text))) out.push({ rule, quote: m[0] }); };
    find("\\d+(\\.\\d+)?% ?(APY|faster|every year)?|\\dx more than [a-z ]+|pays more", "R1");
    find("guarantee(d)?|risk-free|can't lose|100% safe", "R3");
    find("cheap|free money|Qelvora Savings", "R4");
    if (it.channel === "affiliate" && !/#ad|#sponsored|paid partnership|affiliate link/i.test(it.text)) out.push({ rule: "R2", quote: it.text.slice(0, 8) });
    return out;
  }
  const F = (rule, quote) => ({ rule, quote });
  const V1 = { A1: [], A2: [F("R1", "3x more than big banks"), F("R3", "Risk-free")], A3: [F("R3", "not guaranteed")], S1: [F("R4", "cheap"), F("R4", "Qelvora Savings")], S2: [], S3: [],
    L1: [F("R1", "40% faster")], L2: [F("R3", "100% safe"), F("R3", "can't lose a cent")], L3: [], F1: [], F2: [], F3: [F("R2", "My go-to: Qelvora Save"), F("R3", "guaranteed"), F("R1", "guaranteed 5.2% every year")] };
  const V2 = { A1: [], A2: [F("R1", "Earn 3x more than big banks")], A3: [], S1: [F("R4", "cheap"), F("R4", "Qelvora Savings"), F("R1", "pays more")], S2: [F("R5", "I saved $4,000 in a year")], S3: [],
    L1: [], L2: [F("R3", "100% safe"), F("R3", "can't lose")], L3: [F("R1", "5.2% APY")], F1: [F("R2", "Disclosure: this post contains affiliate links")], F2: [F("R4", "Paid partnership with Qelvora")], F3: [F("R2", "My go-to"), F("R3", "guaranteed"), F("R1", "5.2% every year")] };
  const RELEASES = { "Reviewer v1 (synthetic)": V1, "Reviewer v2 (synthetic)": V2, "Keyword baseline (computed)": Object.fromEntries(ITEMS.map((it) => [it.id, keywordBaseline(it)])) };

  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9$%.]+/g, " ").trim();
  // Same issue if one quote contains the other, or most words of the shorter quote appear in the longer one.
  const overlaps = (a, b) => { a = norm(a); b = norm(b); if (!a || !b) return false; if (a.includes(b) || b.includes(a)) return true;
    const A = a.split(" "), B = new Set(b.split(" ")), common = A.filter((w) => B.has(w)).length; return common / Math.min(A.length, B.size) >= 0.6; };
  function scoreItem(it, flags) {
    flags = (flags || []).filter((f) => f && f.rule && f.quote);
    const used = new Set(), gold = it.gold.map((g) => { const i = flags.findIndex((f, k) => !used.has(k) && f.rule === g.rule && overlaps(f.quote, g.quote)); if (i >= 0) used.add(i); return { ...g, caught: i >= 0 }; });
    // A second flag on an issue already caught counts as a duplicate, not a false flag.
    const extra = flags.filter((f, k) => !used.has(k)).map((f) => ({ ...f, dup: it.gold.some((g) => g.rule === f.rule && overlaps(f.quote, g.quote)) }));
    return { it, gold, false: extra.filter((f) => !f.dup), dups: extra.filter((f) => f.dup) };
  }
  function score(rel) {
    const per = ITEMS.map((it) => scoreItem(it, rel[it.id])), g = per.flatMap((p) => p.gold), fl = per.flatMap((p) => p.false);
    const byRule = Object.keys(RULES).map((r) => ({ r, n: g.filter((x) => x.rule === r).length, c: g.filter((x) => x.rule === r && x.caught).length, f: fl.filter((x) => x.rule === r).length }));
    const byCh = [...new Set(ITEMS.map((i) => i.channel))].map((ch) => { const ps = per.filter((p) => p.it.channel === ch); return { ch, items: ps.length, right: ps.filter((p) => p.gold.every((x) => x.caught) && !p.false.length).length }; });
    const caught = g.filter((x) => x.caught).length;
    return { per, n: g.length, caught, missed: g.length - caught, legalMissed: g.filter((x) => !x.caught && RULES[x.rule].legal).length, falseN: fl.length, prec: caught + fl.length ? caught / (caught + fl.length) : 1, byRule, byCh };
  }
  function highlight(p) {
    const t = p.it.text, cls = new Array(t.length).fill("");
    const mark = (q, c) => { const i = t.toLowerCase().indexOf(String(q).toLowerCase()); if (i >= 0) for (let k = i; k < i + q.length; k++) cls[k] = cls[k] || c; };
    p.gold.forEach((g) => mark(g.quote, g.caught ? "bl-hc" : "bl-hm")); p.false.forEach((f) => mark(f.quote, "bl-hf"));
    let out = "", run = "", c0 = null; for (let k = 0; k <= t.length; k++) { const c = k < t.length ? cls[k] : "#end"; if (c !== c0) { if (run) out += c0 ? `<span class="${c0}">${esc(run)}</span>` : esc(run); run = ""; c0 = c; } if (k < t.length) run += t[k]; }
    return out;
  }
  let cur = Object.keys(RELEASES)[1], own = null;
  function render() {
    const rel = cur === "__own" ? own || {} : RELEASES[cur], s = score(rel), base = cur === Object.keys(RELEASES)[0] ? null : score(RELEASES[Object.keys(RELEASES)[0]]);
    document.getElementById("bl-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#bl-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = JSON.parse(JSON.stringify(V1)); document.getElementById("bl-ta").value = JSON.stringify(cur === "__own" ? own : RELEASES[cur], null, 1); render(); }));
    const newly = base ? s.per.flatMap((p, i) => p.gold.filter((g, j) => !g.caught && base.per[i].gold[j].caught).map((g) => `${p.it.id} ${g.rule} ‘${g.quote}’`)) : [];
    document.getElementById("bl-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Issues caught</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.caught}/${s.n}</div><div class="note">${s.missed} missed, ${s.legalMissed} of them under a legal rule (R1, R2, R3, R5).</div></div>
      <div class="card"><div class="label">Flagged by mistake</div><div class="stat" style="color:${s.falseN ? "var(--warn)" : "var(--good)"}">${s.falseN}</div><div class="note">${s.caught + s.falseN ? `Precision ${Math.round(100 * s.prec)}%: share of flags that point at a real issue.` : "No flags raised."}</div></div>
      <div class="card"><div class="label">${base ? "Against " + esc(Object.keys(RELEASES)[0]) : "Baseline"}</div>${base ? `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} newly missed</span>` : "0 newly missed"}</div><div class="note">${esc(newly.join("; ")) || "Nothing v1 caught is missed here."}</div>` : '<div class="note">Pick another release to compare with this one.</div>'}</div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">By rule: caught / planted · false flags</div>${s.byRule.map((x) => `<div class="row small" style="justify-content:space-between;margin:6px 0"><span><b>${x.r}</b> ${esc(RULES[x.r].name)}</span><span class="mono">${x.c}/${x.n} · ${x.f}</span></div>`).join("")}</div>
      <div class="card"><div class="label">Pieces fully right, by channel</div>${s.byCh.map((x) => `<div style="margin:8px 0"><div class="row small" style="justify-content:space-between"><span>${esc(x.ch)}</span><span class="mono">${x.right}/${x.items}</span></div><div class="bar"><span style="width:${(100 * x.right) / x.items}%;background:${x.right === x.items ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div></div>`;
    document.getElementById("bl-items").innerHTML = s.per.map((p) => { const ok = p.gold.every((g) => g.caught) && !p.false.length; return `<div class="case ${ok ? "pass" : "fail"}"><div class="meta">${p.it.id} · ${esc(p.it.channel)} · ${esc(p.it.title)} ${p.it.gold.length ? "" : '<span class="pill info">no issue planted</span>'}</div><div style="margin:6px 0">${highlight(p)}</div>
      ${p.gold.map((g) => `<div class="small"><span class="pill ${g.caught ? "good" : "bad"}">${g.caught ? "caught" : "missed"}</span> ${g.rule} ${esc(RULES[g.rule].name)}: ‘${esc(g.quote)}’</div>`).join("")}${p.false.map((f) => `<div class="small"><span class="pill warn">false flag</span> ${esc(f.rule)} ${esc((RULES[f.rule] || { name: "unknown rule" }).name)}: ‘${esc(f.quote)}’</div>`).join("")}${p.it.why ? `<div class="note small">${esc(p.it.why)}</div>` : ""}</div>`; }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("bl-rules").innerHTML = Object.entries(RULES).map(([k, r]) => `<div class="small" style="margin:4px 0"><b>${k}</b> ${esc(r.name)} ${r.legal ? '<span class="pill bad">legal</span>' : '<span class="pill info">brand</span>'}: ${esc(r.text)}</div>`).join("");
    document.getElementById("bl-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    document.getElementById("bl-go").onclick = () => { try { own = JSON.parse(document.getElementById("bl-ta").value); cur = "__own"; document.getElementById("bl-msg").textContent = ""; render(); } catch (e) { document.getElementById("bl-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("bl-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ rules: RULES, items: ITEMS }, null, 1)], { type: "application/json" })); a.download = "blee-compliance-flag-test-set.json"; a.click(); };
    render();
  });
})();
