/* NPS comment theme tagging test set (demo). 24 invented one-tap survey responses with a 0 to 10 score and a comment,
   each tagged by hand with its themes, the issue it describes and whether the customer can still be won back.
   Two invented builds of a keyword tagger run over the set; the page reports wrong and missed themes, split
   duplicates, missed win-back cases, and the theme dashboard each build would show. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const THEMES = ["pricing", "billing bug", "reliability", "support", "onboarding", "missing feature", "praise"];

  // id, score, language, comment, gold themes, issue cluster (for duplicates), win-back by hand, planted difficulty
  const R = [
    [9101, 10, "en", "Love how fast the reports load.", ["praise"], "", false, "easy"],
    [9102, 9, "en", "Great tool but the price jumped a lot this year.", ["praise", "pricing"], "", false, "high score + complaint"],
    [9103, 3, "en", "Oh great, another crash right before my demo. Fantastic.", ["reliability"], "crash", true, "sarcasm"],
    [9104, 2, "pt", "Muito caro para uma equipe pequena.", ["pricing"], "", true, "non-English"],
    [9105, 1, "pt", "Fui cobrado duas vezes este m\u00eas.", ["billing bug"], "double-charge", true, "non-English"],
    [9106, 7, "en", "fine", [], "", false, "one word"],
    [9107, 4, "en", "Charged twice in March, still waiting on a refund.", ["billing bug"], "double-charge", true, "same issue"],
    [9108, 5, "en", "My card got billed two times for one plan.", ["billing bug"], "double-charge", true, "same issue"],
    [9109, 6, "en", "Saw a duplicate payment on the invoice.", ["billing bug"], "double-charge", true, "same issue"],
    [9110, 3, "en", "Why do I pay double every month??", ["billing bug"], "double-charge", true, "same issue"],
    [9111, 8, "en", "Good, though export to CSV would help.", ["praise", "missing feature"], "", false, "easy"],
    [9112, 10, "en", "Support answered in ten minutes. Brilliant.", ["support", "praise"], "", false, "easy"],
    [9113, 0, "en", "Cancelled. Nothing works.", ["reliability"], "", false, "easy"],
    [9114, 6, "en", "Onboarding emails were confusing, took me a week to find the settings.", ["onboarding"], "", true, "easy"],
    [9115, 9, "en", "Solid.", ["praise"], "", false, "one word"],
    [9116, 2, "en", "Support never replied to my ticket.", ["support"], "", true, "easy"],
    [9117, 4, "en", "Wonderful, the dashboard is down again.", ["reliability"], "outage", true, "sarcasm"],
    [9118, 10, "pt", "Excelente, muito f\u00e1cil de usar.", ["praise"], "", false, "non-English"],
    [9119, 5, "en", "ok", [], "", false, "one word"],
    [9120, 9, "en", "Would recommend, wish it had a dark mode.", ["praise", "missing feature"], "", false, "high score + complaint"],
    [9121, 1, "en", "Too expensive for what it does.", ["pricing"], "", true, "easy"],
    [9122, 6, "en", "Setup was slow and the guide skipped a step.", ["onboarding"], "", true, "easy"],
    [9123, 8, "en", "Works fine.", ["praise"], "", false, "one word"],
    [9124, 3, "pt", "O app trava toda hora.", ["reliability"], "freeze", true, "non-English"],
  ].map(([id, score, lang, text, themes, issue, winback, tag]) => ({ id, score, lang, text, themes, issue, winback, tag }));

  // NPS: % promoters (9 or 10) minus % detractors (0 to 6), on a -100 to 100 scale.
  function nps(rows) {
    if (!rows.length) return null;
    let p = 0, d = 0;
    for (const r of rows) { if (r.score >= 9) p++; else if (r.score <= 6) d++; }
    return { n: rows.length, promoters: p, passives: rows.length - p - d, detractors: d, nps: ((p - d) * 100) / rows.length };
  }
  const fmtN = (x) => (x === null ? "none" : (Math.round(x * 10) / 10).toFixed(1));

  // Two invented builds of a keyword tagger.
  const KW1 = {
    "pricing": ["price", "expensive", "cost"],
    "billing bug": ["charged twice", "refund", "invoice"],
    "reliability": ["crash", " down", "nothing works", "freez"],
    "support": ["support"],
    "onboarding": ["onboarding", "setup", "guide", "confusing"],
    "missing feature": ["wish", "would help", "export"],
    "praise": ["love", "great", "good", "brilliant", "solid", "recommend", "wonderful", "fine", "fantastic"],
  };
  const KW2 = JSON.parse(JSON.stringify(KW1));
  KW2["pricing"].push("caro");
  KW2["billing bug"].push("cobrado", "billed two times", "duplicate payment", "pay double");
  KW2["reliability"].push("trava");
  KW2["praise"].push("excelente", "f\u00e1cil");
  function tagWith(kw, opts) {
    return (r) => {
      const t = " " + r.text.toLowerCase();
      let th = THEMES.filter((k) => kw[k].some((w) => t.includes(w)));
      if (opts.sarcasm && r.score <= 4) th = th.filter((k) => k !== "praise");   // praise words on a low score read as sarcasm
      if (opts.shortIsEmpty && r.text.trim().split(/\s+/).length <= 2) th = [];     // short answers carry no theme
      return { themes: th, winback: r.score <= 6 && th.some((k) => k !== "praise") };
    };
  }
  const BUILDS = {
    "Build 1": tagWith(KW1, {}),
    "Build 2": tagWith(KW2, { sarcasm: true, shortIsEmpty: true }),
  };
  const ORACLE = (r) => ({ themes: r.themes.slice(), winback: r.winback });

  function score(tagger) {
    const rows = R.map((r) => {
      const p = tagger(r);
      const wrong = p.themes.filter((k) => !r.themes.includes(k));
      const missed = r.themes.filter((k) => !p.themes.includes(k));
      return { r, p, wrong, missed, ok: !wrong.length && !missed.length, missedWin: r.winback && !p.winback, falseWin: !r.winback && p.winback };
    });
    // Split duplicates: within an issue cluster, the theme most of the cluster got is the canonical one;
    // members without it are split off.
    const clusters = {};
    for (const x of rows) if (x.r.issue) (clusters[x.r.issue] = clusters[x.r.issue] || []).push(x);
    let split = 0; const splitIds = [];
    for (const k of Object.keys(clusters)) {
      const m = clusters[k]; if (m.length < 2) continue;
      const gold = m[0].r.themes[0];
      for (const x of m) if (!x.p.themes.includes(gold)) { split++; splitIds.push(x.r.id); }
    }
    const byTheme = THEMES.map((t) => ({
      theme: t,
      gold: nps(rows.filter((x) => x.r.themes.includes(t)).map((x) => x.r)),
      pred: nps(rows.filter((x) => x.p.themes.includes(t)).map((x) => x.r)),
    }));
    return {
      rows, byTheme, split, splitIds,
      exact: rows.filter((x) => x.ok).length,
      wrong: rows.reduce((a, x) => a + x.wrong.length, 0),
      missed: rows.reduce((a, x) => a + x.missed.length, 0),
      missedWin: rows.filter((x) => x.missedWin).length,
      falseWin: rows.filter((x) => x.falseWin).length,
      winGold: rows.filter((x) => x.r.winback).length,
    };
  }

  let current = "Build 1";
  function render() {
    const all = nps(R);
    const s = score(BUILDS[current]); const b1 = score(BUILDS["Build 1"]);
    const regress = s.rows.filter((x, i) => !x.ok && b1.rows[i].ok);
    document.getElementById("nzb-tabs").innerHTML = Object.keys(BUILDS).map((b) => `<button class="btn small ${b === current ? "" : "ghost"}" data-b="${esc(b)}">${esc(b)}</button>`).join(" ");
    document.querySelectorAll("#nzb-tabs button").forEach((el) => (el.onclick = () => { current = el.getAttribute("data-b"); render(); }));
    document.getElementById("nzb-nps").innerHTML =
      `<div class="nzb-card"><div class="nzb-num">${fmtN(all.nps)}</div><div class="nzb-lab">NPS of the ${all.n} responses</div></div>` +
      `<div class="nzb-card"><div class="nzb-num">${all.promoters} / ${all.passives} / ${all.detractors}</div><div class="nzb-lab">promoters / passives / detractors</div></div>` +
      `<div class="nzb-card"><div class="nzb-num">${s.exact} / ${R.length}</div><div class="nzb-lab">responses with exactly the right themes</div></div>` +
      `<div class="nzb-card"><div class="nzb-num">${s.wrong} / ${s.missed}</div><div class="nzb-lab">wrong / missed theme tags</div></div>` +
      `<div class="nzb-card"><div class="nzb-num">${s.split}</div><div class="nzb-lab">duplicates split from their issue</div></div>` +
      `<div class="nzb-card"><div class="nzb-num">${s.missedWin} of ${s.winGold}</div><div class="nzb-lab">win-back cases missed</div></div>`;
    let t = `<table><thead><tr><th>Theme</th><th>Responses (hand)</th><th>NPS (hand)</th><th>Responses (${esc(current)})</th><th>NPS (${esc(current)})</th></tr></thead><tbody>`;
    for (const x of s.byTheme) {
      const gN = x.gold ? x.gold.n : 0, pN = x.pred ? x.pred.n : 0;
      t += `<tr><td>${esc(x.theme)}</td><td>${gN}</td><td>${fmtN(x.gold && x.gold.nps)}</td><td>${pN} ${pN !== gN ? '<span class="pill warn">off</span>' : ""}</td><td>${fmtN(x.pred && x.pred.nps)}</td></tr>`;
    }
    document.getElementById("nzb-themes").innerHTML = t + "</tbody></table>";
    let f = `<table><thead><tr><th>Id</th><th>Score</th><th>Comment</th><th>Case</th><th>Hand themes</th><th>${esc(current)}</th><th>Problems</th></tr></thead><tbody>`;
    for (const x of s.rows) {
      const probs = [];
      if (x.wrong.length) probs.push("wrong: " + x.wrong.join(", "));
      if (x.missed.length) probs.push("missed: " + x.missed.join(", "));
      if (s.splitIds.includes(x.r.id)) probs.push("split from " + x.r.issue);
      if (x.missedWin) probs.push("win-back missed");
      if (x.falseWin) probs.push("flagged as win-back, hand says no");
      if (regress.includes(x)) probs.push("regression vs Build 1");
      f += `<tr><td class="mono">${x.r.id}</td><td>${x.r.score}</td><td>${esc(x.r.text)}${x.r.lang !== "en" ? ` <span class="pill info">${x.r.lang}</span>` : ""}</td><td class="small">${esc(x.r.tag)}</td><td class="small">${esc(x.r.themes.join(", ") || "none")}</td><td class="small">${esc(x.p.themes.join(", ") || "none")}</td><td>${probs.length ? probs.map((p) => `<span class="pill ${/regression|win-back missed/.test(p) ? "bad" : "warn"}">${esc(p)}</span>`).join(" ") : '<span class="pill good">ok</span>'}</td></tr>`;
    }
    document.getElementById("nzb-rows").innerHTML = f + "</tbody></table>";
  }
  document.addEventListener("DOMContentLoaded", () => { if (document.getElementById("nzb-rows")) render(); });
  if (typeof module !== "undefined") module.exports = { R, nps, score, BUILDS, ORACLE };
})();
