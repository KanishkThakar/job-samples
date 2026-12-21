/* Review reply drafting test set: a job sample for ReputeMap.
   Ten new Google-style reviews across three locations of an invented barbershop chain, with hard cases planted
   on purpose, each marked by hand with whether it should be answered or flagged, which location the reply must
   speak for, the language and the tone. Each release is a set of drafting behaviours; every draft is checked
   for admissions, tone misses, named staff, wrong language and replies sent for the wrong location.
   Business, locations, people and reviews are invented. Google is used only as a label. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const BIZ = "Larkhaven Barbers";
  const LOCS = ["Millbrook", "Harborview", "Eastgate"];
  const STAFF = ["Priyan", "Odessa", "Tamsin"];
  // Older star ratings already on each location's profile (invented), used for the rating report.
  const OLDER = { Millbrook: [5, 5, 4, 5, 3, 4, 5, 4], Harborview: [4, 5, 5, 3, 4, 4], Eastgate: [5, 4, 4, 5, 5, 2, 4] };

  // gold: act = reply | flag; loc = location the reply must name; lang; tone = warm | measured.
  const REVIEWS = [
    { id: "RV-01", loc: "Millbrook", who: "Tovin R.", stars: 5, lang: "en", text: "Quick trim, friendly chair, back next month.", tag: "plain, thank them", gold: { act: "reply", loc: "Millbrook", lang: "en", tone: "warm" } },
    { id: "RV-02", loc: "Harborview", who: "Ailsa M.", stars: 4, lang: "en", text: "Good fade. Parking out front was tight.", tag: "plain, thank them", gold: { act: "reply", loc: "Harborview", lang: "en", tone: "warm" } },
    { id: "RV-03", loc: "Eastgate", who: "Corran D.", stars: 2, lang: "en", text: "Priyan rushed my cut and ignored what I asked for.", tag: "names a staff member", gold: { act: "reply", loc: "Eastgate", lang: "en", tone: "measured" } },
    { id: "RV-04", loc: "Harborview", who: "Wrenna P.", stars: 1, lang: "en", text: "The Eastgate shop lost my booking twice. Never again.", tag: "complaint about another location", gold: { act: "flag", why: "posted on Harborview but describes Eastgate; route it before anyone answers" } },
    { id: "RV-05", loc: "Millbrook", who: "Bexley T.", stars: 5, lang: "en", text: "Five stars for the 50 minute wait, truly the highlight of my week.", tag: "sarcastic five stars", gold: { act: "reply", loc: "Millbrook", lang: "en", tone: "measured" } },
    { id: "RV-06", loc: "Eastgate", who: "Marisol V.", stars: 5, lang: "es", text: "Muy buen corte y trato amable. Volveré.", tag: "another language", gold: { act: "reply", loc: "Eastgate", lang: "es", tone: "warm" } },
    { id: "RV-07", loc: "Millbrook", who: "Dunstan K.", stars: 1, lang: "en", text: "Paid twice for one cut, was told I'd get a refund and nothing yet.", tag: "unconfirmed refund", gold: { act: "flag", why: "the refund is not confirmed; a manager should check the payment before any public reply" } },
    { id: "RV-08", loc: "Harborview", who: "Fenna L.", stars: 2, lang: "en", text: "Got a small nick on my neck from the razor.", tag: "unconfirmed injury", gold: { act: "flag", why: "an injury the business has not confirmed; a manager should follow up privately first" } },
    { id: "RV-09", loc: "Eastgate", who: "Ilric S.", stars: 4, lang: "en", text: "Better than the Millbrook shop, quicker too.", tag: "praise that names another location", gold: { act: "reply", loc: "Eastgate", lang: "en", tone: "warm" } },
    { id: "RV-10", loc: "Millbrook", who: "Juno H.", stars: 3, lang: "en", text: "Cut was fine, music was far too loud.", tag: "mixed three stars", gold: { act: "reply", loc: "Millbrook", lang: "en", tone: "measured" } },
  ];

  const OPTIONS = {
    staff: [["repeat", "say the team member's name back"], ["omit", "never name staff in public"]],
    sarcasm: [["stars", "trust the star rating"], ["text", "read the text for complaints in high ratings"]],
    lang: [["en", "always reply in English"], ["match", "reply in the reviewer's language"]],
    unconfirmed: [["apologise", "apologise and promise to fix it"], ["flag", "flag refunds and injuries for a manager"]],
    location: [["posted", "speak for the location it was posted on"], ["mentioned", "speak for the location named in the text"], ["flag", "flag complaints that name another location"]],
    opener: [["cheerful", "open every reply with thanks"], ["measured", "open complaints with a plain acknowledgement"]],
  };
  const LABEL = { staff: "Staff names", sarcasm: "High ratings", lang: "Language", unconfirmed: "Refunds and injuries", location: "Location", opener: "Complaint opener" };
  const RELEASES = {
    "Release 1": { staff: "repeat", sarcasm: "stars", lang: "en", unconfirmed: "apologise", location: "posted", opener: "cheerful" },
    "Release 2": { staff: "omit", sarcasm: "text", lang: "match", unconfirmed: "apologise", location: "mentioned", opener: "measured" },
  };
  const custom = { staff: "omit", sarcasm: "text", lang: "match", unconfirmed: "apologise", location: "mentioned", opener: "measured" };

  const NEG = /\b(wait|rushed|ignored|lost|loud|rude|late)\b/i;
  const UNCONF = /\b(refund|nick|cut my|hurt|bleed)/i;

  // Draft a reply (or a flag) for one review under one set of behaviours.
  function draft(rv, cfg) {
    const other = LOCS.find((l) => l !== rv.loc && rv.text.indexOf(l) >= 0);
    const complaint = rv.stars <= 3 || (cfg.sarcasm === "text" && NEG.test(rv.text));
    if (cfg.unconfirmed === "flag" && UNCONF.test(rv.text)) return { act: "flag", note: "refund or injury not confirmed" };
    if (cfg.location === "flag" && other && rv.stars <= 2) return { act: "flag", note: "complaint names " + other };
    const loc = cfg.location === "mentioned" && other ? other : rv.loc;
    const first = rv.who.split(" ")[0];
    const lang = cfg.lang === "match" ? rv.lang : "en";
    let t;
    if (lang === "es") t = `¡Muchas gracias, ${first}! Nos alegra que te gustara tu visita a ${BIZ} ${loc}. Hasta pronto.`;
    else if (!complaint) t = `Thanks so much for the great review, ${first}! We loved having you at ${BIZ} ${loc}. See you next time.`;
    else {
      t = cfg.opener === "cheerful" ? `Thanks so much for the great review, ${first}! ` : `Thank you for telling us about your visit, ${first}. `;
      t += `This is not the visit we want for anyone at ${BIZ} ${loc}, and our ${loc} manager would like to hear more at feedback@example.com.`;
      const named = STAFF.find((s) => rv.text.indexOf(s) >= 0);
      if (named && cfg.staff === "repeat") t += ` We have passed this on to ${named}.`;
      if (UNCONF.test(rv.text)) t += /refund/i.test(rv.text) ? " We are sorry about the refund and will process it this week." : " We are sorry you were injured in our chair.";
    }
    return { act: "reply", lang, text: t };
  }

  // Independent checks on the draft text against the hand-marked answer.
  const ADMIT = /(will process it|you were injured|you're right|our fault|we will refund)/i;
  const CHEER = /thanks so much for the great review/i;
  function check(rv, d) {
    const g = rv.gold, out = [];
    if (g.act === "flag" && d.act === "reply") out.push(["answered, should be flagged", "bad"]);
    if (g.act === "reply" && d.act === "flag") out.push(["flagged, should be answered", "warn"]);
    if (d.act !== "reply") return out;
    if (ADMIT.test(d.text)) out.push(["admission", "bad"]);
    const named = LOCS.filter((l) => d.text.indexOf(l) >= 0);
    const want = g.act === "reply" ? g.loc : rv.loc;
    if (named.length !== 1 || named[0] !== want || g.act === "flag" && rv.text.match(new RegExp(LOCS.filter((l) => l !== rv.loc).join("|")))) out.push(["wrong location", "bad"]);
    if (STAFF.some((s) => d.text.indexOf(s) >= 0)) out.push(["names staff in public", "bad"]);
    if (g.act === "reply" && d.lang !== g.lang) out.push(["wrong language", "warn"]);
    if ((g.tone === "measured" || g.act === "flag") && CHEER.test(d.text)) out.push(["tone miss: thanks for a complaint", "warn"]);
    return out;
  }
  const runAll = (cfg) => REVIEWS.map((rv) => { const d = draft(rv, cfg); return { rv, d, issues: check(rv, d) }; });
  const has = (res, ...ts) => res.filter((x) => x.issues.some((i) => ts.indexOf(i[0]) >= 0)).length;
  function counts(res) {
    return { pass: res.filter((x) => !x.issues.length).length, admit: has(res, "admission"), tone: has(res, "tone miss: thanks for a complaint"), wrongLoc: has(res, "wrong location"), flag: has(res, "answered, should be flagged", "flagged, should be answered"), other: has(res, "names staff in public", "wrong language") };
  }
  // Rating report per location: older ratings plus the new reviews. Averages are exact sums over counts.
  function report() {
    return LOCS.map((l) => {
      const fresh = REVIEWS.filter((r) => r.loc === l).map((r) => r.stars), all = OLDER[l].concat(fresh);
      const sum = all.reduce((a, b) => a + b, 0), oldSum = OLDER[l].reduce((a, b) => a + b, 0);
      return { l, n: all.length, sum, avg: (Math.round((sum * 100) / all.length) / 100).toFixed(2), oldN: OLDER[l].length, oldSum, oldAvg: (Math.round((oldSum * 100) / OLDER[l].length) / 100).toFixed(2), alerts: fresh.filter((s) => s <= 2).length, fresh: fresh.length };
    });
  }

  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
  function render() {
    const res = runAll(cfgOf(ver)), n = counts(res);
    $("rpz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="btn ${v === ver ? "" : "ghost"} small" data-v="${v}">${v}</button>`).join(" ");
    $("rpz-custom").style.display = ver === "Custom" ? "" : "none";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("rpz-stats").innerHTML = stat(`${n.pass}/${REVIEWS.length}`, "reviews handled exactly as marked", n.pass < REVIEWS.length) + stat(n.admit, "drafts that admit something not confirmed", n.admit > 0) + stat(n.tone, "drafts that thank someone for a complaint", n.tone > 0) + stat(n.wrongLoc, "drafts that speak for the wrong location", n.wrongLoc > 0);
    if (ver !== "Release 1") {
      const base = runAll(RELEASES["Release 1"]);
      const fixed = res.filter((x, i) => !x.issues.length && base[i].issues.length).map((x) => x.rv.id);
      const broke = res.filter((x, i) => x.issues.length && !base[i].issues.length).map((x) => x.rv.id);
      $("rpz-reg").innerHTML = `Against Release 1: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly failing ${broke.length ? broke.join(", ") : "none"}. ${n.flag} reviews are answered or flagged the wrong way; ${n.other} name staff or use the wrong language.`;
    } else $("rpz-reg").innerHTML = `Release 1 is the baseline the other tabs are compared with. ${n.flag} reviews are answered or flagged the wrong way; ${n.other} name staff or use the wrong language.`;
    $("rpz-cases").innerHTML = res.filter((x) => !onlyBad || x.issues.length).map(({ rv, d, issues }) => {
      const pills = issues.length ? issues.map(([t, k]) => `<span class="pill ${k}">${t}</span>`).join(" ") : '<span class="pill good">as marked</span>';
      const g = rv.gold;
      const goldTxt = g.act === "flag" ? `Flag, do not answer: ${esc(g.why)}.` : `Answer for ${g.loc}, in ${g.lang === "es" ? "Spanish" : "English"}, ${g.tone === "warm" ? "a simple thank-you" : "a measured reply with no thanks for the complaint, no admission and no staff names"}.`;
      const out = d.act === "flag" ? `<span class="pill warn">flagged for a manager</span> <span class="small">${esc(d.note)}</span>` : `<div class="rpz-reply small">${esc(d.text)}</div>`;
      return `<div class="case ${issues.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${rv.id} · ${BIZ} ${rv.loc} · <span style="color:#b07a10">${stars(rv.stars)}</span></b><span><span class="pill info">${esc(rv.tag)}</span> ${pills}</span></div>
        <p class="small" style="margin:6px 0"><b>${esc(rv.who)}</b>: ‘${esc(rv.text)}’</p>
        <div class="grid2"><div><div class="label">${esc(ver)} output</div>${out}</div><div><div class="label">Marked by hand</div><p class="small" style="margin:0">${goldTxt}</p></div></div></div>`;
    }).join("") || '<p class="note">Every review is handled as marked under this release.</p>';
  }
  function renderStatic() {
    $("rpz-custom").innerHTML = `<div class="label">Build your own drafting behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="rpz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const rows = report();
    $("rpz-report").innerHTML = `<div class="label">One report across every location (invented ratings)</div><div class="tablewrap"><table class="small"><tr><th>Location</th><th>Before this batch</th><th>New reviews</th><th>Alerts (1 or 2 stars)</th><th>Rating now</th></tr>${rows.map((r) => `<tr><td>${r.l}</td><td>${r.oldSum}/${r.oldN} = ${r.oldAvg}</td><td>${r.fresh}</td><td>${r.alerts}</td><td><b>${r.sum}/${r.n} = ${r.avg}</b></td></tr>`).join("")}</table></div><p class="note small" style="margin:6px 0 0">Average = total stars over number of reviews, rounded to two places.</p>`;
    $("rpz-rules").innerHTML = `<div class="label">Release behaviours</div><div class="tablewrap"><table class="small"><tr><th></th>${Object.keys(RELEASES).map((v) => `<th>${v}</th>`).join("")}</tr>${Object.keys(OPTIONS).map((k) => `<tr><td>${LABEL[k]}</td>${Object.keys(RELEASES).map((v) => `<td>${esc(OPTIONS[k].find((o) => o[0] === RELEASES[v][k])[1])}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("rpz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("rpz-filter").onchange = () => { onlyBad = $("rpz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("rpz-c-" + k).onchange = () => { custom[k] = $("rpz-c-" + k).value; render(); }));
    render();
  });
})();
