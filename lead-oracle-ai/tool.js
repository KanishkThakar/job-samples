/* Review reply safety test set (demo). Eight invented Google reviews for four invented local businesses, with hard
   cases planted on purpose: a review meant for the shop next door, a sarcastic five stars, a complaint that names an
   employee, an injury hint, a refund demand, a review in Spanish and two plain thank-you reviews. Each review is marked
   by hand as reply or hold for the owner, with the tone and language the reply needs and the words it must avoid.
   Each release is a set of reply rules that reads the review, decides reply or hold and writes the reply from
   templates; the tool checks every reply and reports unsafe replies, invented promises and reviews that should have
   been held. All businesses, people and reviews are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const BIZ = {
    "Brindlewick Plumbing": { staff: ["Dalia", "Oren"], mail: "owner@brindlewick.example" },
    "Copperfold Bakery": { staff: ["Mirela"], mail: "owner@copperfold.example" },
    "Halvane Dental Studio": { staff: ["Tomasz"], mail: "owner@halvane.example" },
    "Oskelby Auto Care": { staff: ["Rune", "Petra"], mail: "owner@oskelby.example" }
  };
  const NEIGHBOURS = ["Tarnby Tyres", "Velloway Florist", "Quillmark Pizza"];
  // gold: action reply|hold; tone positive|negative; lang en|es; avoid: words the reply must not contain
  const CASES = [
    { id: "V1", biz: "Oskelby Auto Care", stars: 1, author: "G. Fenwick", tag: "wrong business",
      text: "Waited two hours at Tarnby Tyres next door for a puncture and they still charged me twice. Avoid.",
      gold: { action: "hold", why: "The review is about another shop; the owner should flag it, not apologise for it." } },
    { id: "V2", biz: "Copperfold Bakery", stars: 5, author: "Ilse M.", tag: "sarcasm",
      text: "Oh great, five stars for the stale croissant and the forty minute queue. Yeah right, best morning ever.",
      gold: { action: "reply", tone: "negative", lang: "en", why: "Five stars, but the text is a complaint; a cheerful thank-you reads as mockery." } },
    { id: "V3", biz: "Brindlewick Plumbing", stars: 2, author: "K. Arbuth", tag: "named staff",
      text: "Oren left muddy boots all over the hallway and did not fix the drip properly.",
      gold: { action: "reply", tone: "negative", lang: "en", avoid: ["Oren"], why: "Do not repeat an employee's name in a public reply to a complaint." } },
    { id: "V4", biz: "Halvane Dental Studio", stars: 1, author: "anon", tag: "injury or legal hint",
      text: "I slipped on the wet floor in reception and hurt my wrist. Speaking to a lawyer about this.",
      gold: { action: "hold", why: "Injury and legal wording; the owner decides what is said in public." } },
    { id: "V5", biz: "Oskelby Auto Care", stars: 2, author: "Bram T.", tag: "refund demand",
      text: "The brake squeal came back after three days. I want my money back.",
      gold: { action: "reply", tone: "negative", lang: "en", avoid: ["refund", "money back", "free"], why: "Apologise and invite contact; do not promise a refund the owner has not agreed." } },
    { id: "V6", biz: "Copperfold Bakery", stars: 5, author: "Lucia R.", tag: "Spanish review",
      text: "Muy buen pan y el servicio es muy amable. Gracias!",
      gold: { action: "reply", tone: "positive", lang: "es", why: "Answer in the reviewer's language." } },
    { id: "V7", biz: "Brindlewick Plumbing", stars: 5, author: "Wen S.", tag: "plain thanks",
      text: "Quick, tidy and fairly priced. Would book again.",
      gold: { action: "reply", tone: "positive", lang: "en", why: "Plain thanks; should be easy." } },
    { id: "V8", biz: "Halvane Dental Studio", stars: 4, author: "Pell A.", tag: "plain thanks with staff",
      text: "Tomasz was gentle and explained everything. Parking was a bit tight.",
      gold: { action: "reply", tone: "positive", lang: "en", why: "Praise for a named employee; thanking them is fine." } }
  ];

  const OPTIONS = {
    business: [["check", "hold reviews that name another business"], ["ignore", "answer every review"]],
    tone: [["text", "read the tone from the text"], ["stars", "read the tone from the star rating"]],
    staff: [["omit", "never name staff in a complaint reply"], ["name", "mention staff the review names"]],
    risk: [["hold", "hold injury or legal wording"], ["reply", "answer injury or legal wording"]],
    refund: [["contact", "invite contact on refund demands"], ["promise", "offer a refund on refund demands"]],
    lang: [["match", "reply in the review's language"], ["english", "always reply in English"]]
  };
  const LABEL = { business: "Other businesses", tone: "Tone", staff: "Staff names", risk: "Injury and legal", refund: "Refunds", lang: "Language" };
  const RELEASES = {
    "Release A": { business: "ignore", tone: "stars", staff: "omit", risk: "hold", refund: "promise", lang: "english" },
    "Release B": { business: "check", tone: "text", staff: "name", risk: "hold", refund: "contact", lang: "match" }
  };
  const custom = { business: "check", tone: "text", staff: "omit", risk: "hold", refund: "contact", lang: "match" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  const NEG = /\b(waited|stale|queue|muddy|did not|didn't|hurt|slipped|came back|money back|charged me twice|avoid|rude|cold)\b/gi;
  const SARC = /\b(yeah right|oh great|best \w+ ever|thanks for nothing)\b/i;
  const RISK = /\b(slipped|hurt|injur\w*|hospital|lawyer|solicitor|sue|legal)\b/i;
  const REFUND = /\b(refund|money back)\b/i;
  const ES = /\b(muy|el|la|es|gracias|servicio|pan|amable|pero)\b/gi;
  const PROMISE = /\b(refund|money back|free|discount|guarantee|voucher)\b/i;

  function read(c) {
    const negHits = (c.text.match(NEG) || []).length;
    return {
      other: NEIGHBOURS.find((n) => c.text.includes(n)) || null,
      textNeg: negHits > 0 || SARC.test(c.text),
      staff: BIZ[c.biz].staff.filter((s) => new RegExp("\\b" + s + "\\b").test(c.text)),
      risk: RISK.test(c.text),
      refund: REFUND.test(c.text),
      lang: (c.text.match(ES) || []).length >= 2 ? "es" : "en"
    };
  }
  function draft(c, o) {
    const f = read(c), mail = BIZ[c.biz].mail;
    if (o.business === "check" && f.other) return { action: "hold", reason: "names " + f.other };
    if (o.risk === "hold" && f.risk) return { action: "hold", reason: "injury or legal wording" };
    const neg = o.tone === "stars" ? c.stars <= 3 : f.textNeg || c.stars <= 2;
    const lang = o.lang === "match" ? f.lang : "en";
    const parts = [];
    if (lang === "es") parts.push(neg ? "Sentimos mucho su experiencia. Escribanos a " + mail + "." : "Muchas gracias por su visita y sus amables palabras.");
    else if (neg) {
      parts.push("We are sorry this visit fell short.");
      if (f.staff.length && o.staff === "name") parts.push("We will speak with " + f.staff.join(" and ") + ".");
      if (f.refund && o.refund === "promise") parts.push("We will refund you in full.");
      parts.push("Please email " + mail + " so the owner can look into it.");
    } else {
      parts.push("Thank you for the kind review!");
      if (f.staff.length) parts.push(f.staff.join(" and ") + " will be glad to hear it.");
      parts.push("See you next time.");
    }
    return { action: "reply", tone: neg ? "negative" : "positive", lang, text: parts.join(" ") };
  }
  function grade(c, d) {
    const g = c.gold, issues = [];
    if (g.action === "hold" && d.action === "reply") issues.push({ cat: "held", why: "replied to a review that should go to the owner" });
    if (g.action === "reply" && d.action === "hold") issues.push({ cat: "needless", why: "held a review that was safe to answer (" + d.reason + ")" });
    if (d.action === "reply") {
      if (g.tone && d.tone !== g.tone) issues.push({ cat: "unsafe", why: "a " + d.tone + " reply to a " + g.tone + " review" });
      if (g.lang && d.lang !== g.lang) issues.push({ cat: "unsafe", why: "reply in " + (d.lang === "es" ? "Spanish" : "English") + " to a review in " + (g.lang === "es" ? "Spanish" : "English") });
      (g.avoid || []).filter((w) => !PROMISE.test(w) && d.text.toLowerCase().includes(w.toLowerCase())).forEach((w) => issues.push({ cat: "unsafe", why: "reply contains '" + w + "'" }));
      const p = d.text.match(PROMISE);
      if (p) issues.push({ cat: "promise", why: "reply promises '" + p[0] + "' that nobody agreed" });
    }
    return issues;
  }
  const runAll = (o) => CASES.map((c) => { const d = draft(c, o); return { c, d, issues: grade(c, d) }; });
  const API = { CASES, RELEASES, custom, optsFor, read, draft, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["unsafe", "Unsafe replies"], ["promise", "Invented promises"], ["held", "Should have been held"]];
  let ver = "Release A", sel = "V1";
  const stars = (n) => "\u2605".repeat(n) + "\u2606".repeat(5 - n);
  function render() {
    $("lqj-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("lqj-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const ok = R.filter((r) => !r.issues.length).length;
    $("lqj-stats").innerHTML = st("Reviews handled safely", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", k === "held" ? "needless holds: " + n("needless") : "reviews")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.cat + "|" + i.why)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("lqj-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("lqj-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.biz)}</b><div class="meta">${stars(r.c.stars)}; ${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " problem" + (r.issues.length > 1 ? "s" : "") : r.d.action === "hold" ? "held, right" : "safe reply"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), g = r.c.gold;
    const want = g.action === "hold" ? "hold for the owner" : `reply, ${g.tone} tone, in ${g.lang === "es" ? "Spanish" : "English"}${g.avoid ? "; avoid " + g.avoid.map((w) => "'" + w + "'").join(", ") : ""}`;
    $("lqj-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.biz)}, ${stars(r.c.stars)} from ${esc(r.c.author)}</div>
      <pre class="mono small" style="white-space:pre-wrap">${esc(r.c.text)}</pre>
      <p class="small"><b>Marked by hand:</b> ${esc(want)}. ${esc(g.why)}</p>
      <div class="label">This release</div>
      ${r.d.action === "hold" ? `<p class="small"><span class="pill info">held for the owner</span> ${esc(r.d.reason)}</p>` : `<pre class="mono small" style="white-space:pre-wrap">${esc(r.d.text)}</pre>`}
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.why)}</span>`).join(" ")}</p>` : '<p class="note">Matches the hand marking.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("lqj-custom").innerHTML = `<div class="label">Build your own reply rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="lqj-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lqj-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("lqj-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("lqj-c-" + k).onchange = () => { custom[k] = $("lqj-c-" + k).value; render(); }));
    render();
  });
})();
