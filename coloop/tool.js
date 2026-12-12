/* Evidence link test set (demo). Six short synthetic interviews in English, Hindi and Gujarati with reference
   translations, three research questions, six insights with the quotes and participants that really support them,
   and a checker that reads any release's evidence links and flags wrong participants, altered quotes, quotes that do
   not support the insight, translations that lose a negation or change a number, and counts the insight cannot back.
   The study, participants and lines are invented for this demo. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LANG = { en: "English", hi: "Hindi", gu: "Gujarati" };
  // Transcripts: [id, text, reference English, meaning tags]
  const PEOPLE = {
    P1: { lang: "en", who: "Office worker, orders for two", lines: [
      ["P1-q1", "I moved to another app when the delivery fee went up to forty rupees.", null, ["fee_switch"]],
      ["P1-q2", "I don't care about ten-minute delivery, I plan my week.", null, ["speed_not_needed"]],
      ["P1-q3", "Most of my orders are after ten at night.", null, ["night_order"]],
      ["P1-q4", "The coupons are nice but I would leave for better vegetables.", null, ["coupons_no_effect", "freshness_matters"]]] },
    P2: { lang: "en", who: "Student, shared flat", lines: [
      ["P2-q1", "If it takes more than ten minutes I cancel and order somewhere else.", null, ["speed_needed"]],
      ["P2-q2", "Coupons are the only reason I open the app.", null, ["coupons_matter"]],
      ["P2-q3", "The tomatoes came squashed twice last month.", null, ["freshness_bad"]],
      ["P2-q4", "I order on Sunday mornings for the whole week.", null, ["day_order"]]] },
    P3: { lang: "hi", who: "Shop owner, family of five", lines: [
      ["P3-q1", "डिलीवरी फीस बढ़ी तो मैंने ऐप बदल दिया।", "When the delivery fee went up, I changed the app.", ["fee_switch"]],
      ["P3-q2", "रात को ऑर्डर करना आसान है, लेकिन सब्ज़ियाँ ताज़ी नहीं आतीं।", "Ordering at night is easy, but the vegetables do not arrive fresh.", ["night_order", "freshness_bad"]],
      ["P3-q3", "मुझे कूपन से कोई फ़र्क नहीं पड़ता।", "Coupons make no difference to me.", ["coupons_no_effect"]],
      ["P3-q4", "मैं हफ़्ते में तीन बार ऑर्डर करती हूँ।", "I order three times a week.", ["frequency"]]] },
    P4: { lang: "hi", who: "Nurse, night shifts", lines: [
      ["P4-q1", "दस मिनट में डिलीवरी मुझे ज़रूरी नहीं लगती।", "Delivery in ten minutes does not feel necessary to me.", ["speed_not_needed"]],
      ["P4-q2", "ताज़ी सब्ज़ी के लिए मैं थोड़ा इंतज़ार कर सकता हूँ।", "I can wait a little for fresh vegetables.", ["freshness_matters"]],
      ["P4-q3", "रात ग्यारह बजे के बाद ही मुझे समय मिलता है।", "I only get time after eleven at night.", ["night_order"]],
      ["P4-q4", "फीस बढ़ने के बाद भी मैंने ऐप नहीं बदला।", "Even after the fee went up, I did not change the app.", ["fee_stayed"]]] },
    P5: { lang: "gu", who: "Retired teacher, lives alone", lines: [
      ["P5-q1", "ડિલિવરી ફી વધી એટલે મેં એપ બદલી નાખી.", "The delivery fee went up, so I switched the app.", ["fee_switch"]],
      ["P5-q2", "શાકભાજી હંમેશા તાજી આવે છે.", "The vegetables always arrive fresh.", ["freshness_good"]],
      ["P5-q3", "મને કૂપનથી કોઈ ફરક પડતો નથી.", "Coupons make no difference to me.", ["coupons_no_effect"]],
      ["P5-q4", "દસ મિનિટમાં ડિલિવરી મારા માટે જરૂરી નથી.", "Delivery in ten minutes is not necessary for me.", ["speed_not_needed"]]] },
    P6: { lang: "gu", who: "Accountant, family of three", lines: [
      ["P6-q1", "હું રાત્રે નોકરી પરથી આવીને ઓર્ડર કરું છું.", "I order at night after I come back from work.", ["night_order"]],
      ["P6-q2", "તાજી શાકભાજી માટે હું વધારે પૈસા આપીશ.", "I will pay more for fresh vegetables.", ["freshness_matters"]],
      ["P6-q3", "કૂપન હોય તો જ હું ઓર્ડર કરું છું.", "I order only when there is a coupon.", ["coupons_matter"]],
      ["P6-q4", "અઠવાડિયામાં બે વાર ઓર્ડર કરું છું.", "I order twice a week.", ["frequency"]]] },
  };
  const Q = {}; Object.entries(PEOPLE).forEach(([p, v]) => v.lines.forEach(([id, text, en, tags]) => (Q[id] = { id, p, lang: v.lang, text, en: en || text, tags })));
  const RQS = { RQ1: "Why do people switch grocery delivery apps?", RQ2: "What do people value in a delivery?", RQ3: "When do people order?" };
  // Insights: the claim, the meaning tag that supports it, and the participant count the claim states (if any).
  const INSIGHTS = [
    { id: "I1", rq: "RQ1", text: "Three participants switched apps after the delivery fee went up.", tag: "fee_switch", claims: 3 },
    { id: "I2", rq: "RQ1", text: "Three participants say coupons make no difference to them.", tag: "coupons_no_effect", claims: 3 },
    { id: "I3", rq: "RQ2", text: "Participants would trade speed or money for fresher vegetables.", tag: "freshness_matters" },
    { id: "I4", rq: "RQ2", text: "Ten-minute delivery is not important to three participants.", tag: "speed_not_needed", claims: 3 },
    { id: "I5", rq: "RQ2", text: "Vegetables arriving in poor condition is a repeated complaint.", tag: "freshness_bad" },
    { id: "I6", rq: "RQ3", text: "Four participants order late at night.", tag: "night_order", claims: 4 },
  ];
  INSIGHTS.forEach((i) => (i.gold = Object.values(Q).filter((q) => q.tags.includes(i.tag)).map((q) => q.id)));
  // ---- two synthetic releases: evidence links per insight ----
  const ev = (id, over) => ({ quote_id: id, participant: Q[id].p, quote: Q[id].text, ...(Q[id].lang !== "en" ? { translation: Q[id].en } : {}), ...(over || {}) });
  const RELEASES = {
    "Insights v1 (synthetic)": {
      I1: [ev("P1-q1"), ev("P3-q1"), ev("P5-q1", { participant: "P6" })],
      I2: [ev("P1-q4"), ev("P3-q3", { quote: "कूपन से कोई फर्क नहीं पड़ता।" }), ev("P5-q3")],
      I3: [ev("P1-q4"), ev("P4-q2"), ev("P6-q2")],
      I4: [ev("P1-q2"), ev("P5-q4", { translation: "Delivery in ten minutes is necessary for me." }), ev("P2-q1")],
      I5: [ev("P2-q3"), ev("P3-q2")],
      I6: [ev("P1-q3"), ev("P4-q3", { translation: "I only get time after ten at night." }), ev("P6-q1")],
    },
    "Insights v2 (synthetic)": {
      I1: [ev("P1-q1"), ev("P3-q1"), ev("P5-q1"), ev("P4-q4", { translation: "After the fee went up, I changed the app." })],
      I2: [ev("P1-q4"), ev("P3-q3"), ev("P5-q3")],
      I3: [ev("P1-q4"), ev("P4-q2"), ev("P6-q2")],
      I4: [ev("P1-q2"), ev("P4-q1"), ev("P5-q4")],
      I5: [ev("P2-q3"), ev("P3-q2")],
      I6: [ev("P1-q3"), ev("P3-q2"), ev("P4-q3"), ev("P6-q1")],
    },
  };
  // ---- the checker ----
  const toks = (s) => String(s || "").toLowerCase().split(/[\s,.;:!?।"“”'‘’()-]+/).filter(Boolean);
  const NEG_SRC = { hi: ["नहीं", "न", "मत"], gu: ["નથી", "નહીં", "ન"] };
  const negSrc = (q) => q.lang !== "en" && toks(q.text).some((t) => NEG_SRC[q.lang].includes(t));
  const negEn = (s) => /\b(not|no|never|nothing|none|nobody)\b|n't\b/i.test(String(s || ""));
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twice: 2, forty: 40 };
  const nums = (s) => toks(s).map((t) => (/^\d+$/.test(t) ? +t : NUM[t])).filter((x) => x !== undefined).sort((a, b) => a - b).join(",");
  const same = (a, b) => toks(a).join(" ") === toks(b).join(" ");
  function checkItem(ins, e) {
    const q = Q[e.quote_id], why = [];
    if (!q) return { ok: false, why: [["bad", "no such quote in any transcript"]] };
    if (e.participant !== q.p) why.push(["bad", `quote is from ${q.p}, not ${e.participant}`]);
    if (!same(e.quote, q.text)) why.push(["bad", "quote text is not what the participant said"]);
    if (q.lang !== "en") {
      if (negSrc(q) !== negEn(e.translation)) why.push(["bad", negSrc(q) ? "translation drops the negation in the original" : "translation adds a negation the original does not have"]);
      if (nums(e.translation) !== nums(q.en)) why.push(["bad", `translation changes a number (${nums(q.en) || "none"} in the original, ${nums(e.translation) || "none"} in the translation)`]);
    }
    if (!ins.gold.includes(q.id)) why.push(["bad", `does not support this insight; it says “${q.en}”`]);
    return { ok: !why.length, why, q };
  }
  function check(rel) {
    return INSIGHTS.map((ins) => {
      const items = (Array.isArray(rel[ins.id]) ? rel[ins.id] : []).map((e) => ({ e, ...checkItem(ins, e) }));
      const good = items.filter((x) => x.ok), parts = new Set(good.map((x) => x.q.p));
      const problems = [];
      if (!items.length) problems.push("no evidence linked");
      if (ins.claims && parts.size < ins.claims) problems.push(`claims ${ins.claims} participants, the correct evidence shows ${parts.size}`);
      const missed = ins.gold.filter((g) => !good.some((x) => x.q.id === g));
      return { ins, items, parts, problems, missed, pass: items.length > 0 && items.every((x) => x.ok) && !problems.length };
    });
  }
  function render(rel) {
    const R = check(rel), all = R.flatMap((r) => r.items);
    const cnt = (re) => all.filter((x) => x.why.some(([, w]) => re.test(w))).length;
    const pass = R.filter((r) => r.pass).length, cited = R.reduce((s, r) => s + r.ins.gold.length - r.missed.length, 0), goldN = INSIGHTS.reduce((s, i) => s + i.gold.length, 0);
    const card = (label, v, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad !== undefined ? ` style="color:${bad ? "var(--bad)" : "var(--good)"}"` : ""}>${v}</div><div class="note">${note}</div></div>`;
    // insight x participant grid
    const P = Object.keys(PEOPLE);
    const grid = `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Insight</th>${P.map((p) => `<th>${p} <span class="note">${PEOPLE[p].lang}</span></th>`).join("")}</tr>${R.map((r) => `<tr><td class="small"><b>${r.ins.id}</b> ${esc(r.ins.text)}</td>${P.map((p) => {
      const gold = r.ins.gold.some((g) => Q[g].p === p), its = r.items.filter((x) => (x.q ? x.q.p : x.e.participant) === p || x.e.participant === p);
      const mark = its.map((x) => `<span class="pill ${x.ok ? "good" : "bad"}" title="${esc(x.e.quote_id)}">${x.ok ? "✓" : "✗"}</span>`).join(" ");
      return `<td style="${gold ? "background:var(--accent-soft)" : ""}">${mark || (gold ? '<span class="note small">not cited</span>' : "")}</td>`; }).join("")}</tr>`).join("")}</table></div><div class="note small" style="margin-top:4px">Blue cells: the participant really supports the insight. ✓ a correct link, ✗ a link with a problem (shown under the participant the release named and the one who said it).</div>`;
    const line = (x) => `<div class="case ${x.ok ? "pass" : "fail"}" style="margin:6px 0"><div class="meta"><span class="mono">${esc(x.e.quote_id)}</span> · cited as ${esc(x.e.participant)}${x.q ? ` · ${LANG[x.q.lang]}` : ""} ${x.ok ? '<span class="pill good">holds</span>' : ""}</div><div>${esc(x.e.quote)}</div>${x.e.translation ? `<div class="small note">Translation given: ${esc(x.e.translation)}</div>` : ""}${x.why.map(([k, w]) => `<div class="small"><span class="pill ${k}">problem</span> ${esc(w)}</div>`).join("")}</div>`;
    document.getElementById("cl-out").innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Insights fully backed", `${pass}/${INSIGHTS.length}`, "Every linked quote holds and the stated count is met.")}
      ${card("Wrong participant or altered quote", cnt(/^quote is from|^quote text/), "The quote exists but is pinned on someone else, or reworded.", cnt(/^quote is from|^quote text/))}
      ${card("Lost in translation", cnt(/translation/), "Negation dropped or added, or a number changed.", cnt(/translation/))}</div>
      <div class="grid2" style="margin-top:14px">${card("Quotes that do not support the claim", cnt(/does not support|no such quote/), "Off topic, or saying the opposite.", cnt(/does not support|no such quote/))}${card("Supporting quotes found", `${cited}/${goldN}`, "Of the quotes in the transcripts that back an insight.")}</div>
      ${grid}
      ${R.map((r) => `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><div><span class="pill info">${r.ins.rq}</span> <b>${r.ins.id}</b> ${esc(r.ins.text)}</div>${r.pass ? '<span class="pill good">backed</span>' : '<span class="pill bad">not backed</span>'}</div>
        ${r.problems.map((p) => `<div class="small" style="margin-top:6px"><span class="pill warn">claim</span> ${esc(p)}</div>`).join("")}
        ${r.items.map(line).join("")}${r.missed.length ? `<div class="note small">Supporting quotes not linked: ${r.missed.map((m) => `${m} (${Q[m].p})`).join(", ")}</div>` : ""}</div>`).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cl-tx").innerHTML = `<div class="grid2">${Object.entries(PEOPLE).map(([p, v]) => `<div class="card"><div class="label">${p} · ${LANG[v.lang]} · ${esc(v.who)}</div>${v.lines.map(([id, t, en]) => `<div style="margin:8px 0"><span class="mono small">${id}</span> ${esc(t)}${en ? `<div class="note small">${esc(en)}</div>` : ""}</div>`).join("")}</div>`).join("")}</div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Question</th><th>Insight</th><th>Supporting quotes (gold)</th></tr>${INSIGHTS.map((i) => `<tr><td class="small">${i.rq}: ${esc(RQS[i.rq])}</td><td><b>${i.id}</b> ${esc(i.text)}</td><td class="mono small">${i.gold.join(", ")}</td></tr>`).join("")}</table></div>`;
    const tabs = document.getElementById("cl-tabs"), ta = document.getElementById("cl-ta"); const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const go = () => { let rel; try { rel = JSON.parse(ta.value); } catch (e) { document.getElementById("cl-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; } render(rel); };
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); go(); })); };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); go();
    document.getElementById("cl-go").onclick = go;
  });
})();
