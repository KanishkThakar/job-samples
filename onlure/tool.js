/* Verified walk-in attribution test set (demo). Ten simulated visits to an invented cafe during two creator campaigns,
   with hard cases planted on purpose: a regular who was coming anyway, a group of five who check in as one, a visitor
   sent by two creators, a phone that places someone in the shop next door, a friend checking in from the pavement, a
   repeat check-in from the same phone, a real visitor whose location drifted, and plain first visits that should be easy.
   Every visit is marked by hand with who should be paid, for how many walk-ins, and why. A rule set (the "release")
   decides each visit; the tool scores paid visits that were not earned, earned visits that were missed, and what each
   costs the shop and the creator. All shops, creators, devices and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const PAY = 8; // invented payout per verified walk-in, C$
  const money = (v) => "C$" + v.toFixed(2);
  const SHOP = "Brindle Cup (invented cafe)", NEIGHBOUR = "Pell & Fold (invented shop next door)";
  const CREATORS = { tavi: "@tavi.eats.example", oren: "@oren.walks.example", lumi: "@lumi.finds.example" };

  // Each visit: what the phone and the till saw. gold = hand-marked payee and walk-ins, with the reason.
  const CASES = [
    { id: "V1", tag: "plain first visit", device: "dev-9a01", time: "2026-12-12 10:14", dist: 4, acc: 8, dwell: 22, code: "tavi", views: [["tavi", "12-11 19:02"]], receipt: { party: 1, total: 11.5 }, priorVisits: 0, gold: { to: "tavi", n: 1 }, why: "First visit, code redeemed at the till, receipt on file." },
    { id: "V2", tag: "regular coming anyway", device: "dev-9a02", time: "2026-12-12 08:05", dist: 3, acc: 6, dwell: 15, code: null, views: [["oren", "12-11 21:40"]], receipt: { party: 1, total: 4.2 }, priorVisits: 7, gold: { to: null, n: 0 }, why: "7 visits in the 60 days before the post: the post did not send them." },
    { id: "V3", tag: "group of five, one check-in", device: "dev-9a03", time: "2026-12-13 13:30", dist: 6, acc: 9, dwell: 55, code: "lumi", views: [["lumi", "12-13 09:12"]], receipt: { party: 5, total: 61.0 }, priorVisits: 0, gold: { to: "lumi", n: 5 }, why: "One phone checked in, but the receipt covers a party of 5 first-time guests." },
    { id: "V4", tag: "sent by two creators", device: "dev-9a04", time: "2026-12-13 16:02", dist: 5, acc: 7, dwell: 18, code: "tavi", views: [["tavi", "12-12 18:30"], ["oren", "12-13 15:40"]], receipt: { party: 1, total: 9.8 }, priorVisits: 0, gold: { to: "tavi", n: 1 }, why: "Saw both posts, but redeemed the code from the first one." },
    { id: "V5", tag: "phone in the shop next door", device: "dev-9a05", time: "2026-12-14 11:20", dist: 24, acc: 10, dwell: 30, code: null, views: [["oren", "12-14 08:00"]], receipt: null, priorVisits: 0, gold: { to: null, n: 0 }, why: "Location is inside the neighbouring shop and there is no receipt here." },
    { id: "V6", tag: "friend on the pavement", device: "dev-9a06", time: "2026-12-14 12:41", dist: 12, acc: 18, dwell: 1, code: "lumi", views: [["lumi", "12-14 12:30"]], receipt: null, priorVisits: 0, gold: { to: null, n: 0 }, why: "Checked in from outside for one minute; no purchase." },
    { id: "V7", tag: "repeat check-in, same phone", device: "dev-9a01", time: "2026-12-12 10:52", dist: 4, acc: 8, dwell: 6, code: "tavi", views: [["tavi", "12-11 19:02"]], receipt: { party: 1, total: 3.0 }, priorVisits: 0, sameDay: "V1", gold: { to: null, n: 0 }, why: "Same phone as V1, 38 minutes later, same day: already paid." },
    { id: "V8", tag: "real visit, location drifted", device: "dev-9a08", time: "2026-12-15 09:44", dist: 31, acc: 35, dwell: 25, code: "oren", views: [["oren", "12-14 20:15"]], receipt: { party: 1, total: 7.6 }, priorVisits: 0, gold: { to: "oren", n: 1 }, why: "The phone reads 31 m away, but the till holds the receipt with the code." },
    { id: "V9", tag: "plain visit from a link", device: "dev-9a09", time: "2026-12-15 15:10", dist: 7, acc: 9, dwell: 35, code: null, link: "oren", views: [["oren", "12-15 14:20"]], receipt: { party: 2, total: 18.4 }, priorVisits: 0, gold: { to: "oren", n: 2 }, why: "Clicked the creator link, receipt for 2 first-time guests." },
    { id: "V10", tag: "plain first visit", device: "dev-9a10", time: "2026-12-16 18:25", dist: 2, acc: 5, dwell: 40, code: "lumi", views: [["lumi", "12-16 10:05"]], receipt: { party: 1, total: 14.0 }, priorVisits: 0, gold: { to: "lumi", n: 1 }, why: "First visit, code redeemed, receipt on file." }
  ];

  const OPTIONS = {
    regular: [["history", "No pay for guests with 3 or more visits in the prior 60 days"], ["pay", "Pay for every visit after a post view"]],
    group: [["receipt", "Count walk-ins from the receipt party size"], ["checkin", "Count one walk-in per check-in"]],
    credit: [["code", "Credit the creator whose code or link was used"], ["last", "Credit the last post viewed"]],
    place: [["strict", "Verified by a receipt here, or within 10 m and 15 m accuracy for 5 minutes"], ["radius", "Verified anywhere within 40 m"], ["geo", "Verified by location alone, within 10 m and 15 m accuracy"]],
    dedupe: [["day", "One paid walk-in per phone per day"], ["none", "Pay every check-in"]]
  };
  const LABEL = { regular: "Regulars", group: "Groups", credit: "Two creators", place: "Location check", dedupe: "Repeat check-ins" };
  const RELEASES = {
    "Release A": { regular: "pay", group: "checkin", credit: "code", place: "radius", dedupe: "none" },
    "Release B": { regular: "history", group: "receipt", credit: "last", place: "geo", dedupe: "day" }
  };
  const custom = { regular: "history", group: "receipt", credit: "code", place: "strict", dedupe: "day" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function decide(v, o) {
    const tight = v.dist <= 10 && v.acc <= 15;
    const here = o.place === "radius" ? v.dist <= 40 : o.place === "geo" ? tight : !!v.receipt || (tight && v.dwell >= 5);
    if (!here) return { to: null, n: 0, why: "not verified at the shop (" + v.dist + " m, accuracy " + v.acc + " m, " + (v.receipt ? "receipt" : "no receipt") + ")" };
    if (o.dedupe === "day" && v.sameDay) return { to: null, n: 0, why: "same phone already counted today (" + v.sameDay + ")" };
    if (o.regular === "history" && v.priorVisits >= 3) return { to: null, n: 0, why: v.priorVisits + " visits in the prior 60 days" };
    const to = o.credit === "code" ? v.code || v.link || v.views[v.views.length - 1][0] : v.views[v.views.length - 1][0];
    const n = o.group === "receipt" && v.receipt ? v.receipt.party : 1;
    return { to, n, why: "credited to " + CREATORS[to] + " by " + (o.credit === "code" && (v.code || v.link) ? (v.code ? "code" : "link") : "last view") + ", " + n + " walk-in" + (n > 1 ? "s" : "") };
  }
  // Score: unearned walk-ins paid (a cost to the shop) and earned walk-ins missed (a cost to the right creator).
  function score(v, d) {
    const g = v.gold;
    let unearned = 0, missed = 0;
    if (d.to === g.to) { unearned = Math.max(0, d.n - g.n); missed = Math.max(0, g.n - d.n); }
    else { unearned = d.n; missed = g.n; }
    return { d, unearned, missed, shop: unearned * PAY, creator: missed * PAY, ok: !unearned && !missed };
  }
  const runAll = (o) => CASES.map((c) => ({ c, s: score(c, decide(c, o)) }));
  const API = { CASES, RELEASES, OPTIONS, custom, decide, score, runAll, PAY };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "V3";
  function render() {
    $("olg-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("olg-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const sum = (k) => R.reduce((s, r) => s + r.s[k], 0), ok = R.filter((r) => r.s.ok).length, goldN = CASES.reduce((s, c) => s + c.gold.n, 0), paidN = R.reduce((s, r) => s + r.s.d.n, 0);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("olg-stats").innerHTML = st("Visits decided right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Walk-ins paid", paidN, paidN === goldN ? "good" : "warn", "hand-marked " + goldN) + st("Paid, not earned", sum("unearned"), sum("unearned") ? "bad" : "good", money(sum("shop")) + " the shop paid for nothing") + st("Earned, not paid", sum("missed"), sum("missed") ? "bad" : "good", money(sum("creator")) + " a creator did not get");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.c.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.c.id);
    $("olg-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("olg-list").innerHTML = R.map((r) => `<button class="case ${r.s.ok ? "pass" : "fail"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.time)}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${r.s.ok ? "good" : "bad"}">${r.s.d.to ? "pay " + r.s.d.n : "no pay"}</span> <span class="small">hand-marked ${r.c.gold.to ? "pay " + r.c.gold.n : "no pay"}</span></button>`).join("");
    const x = R.find((q) => q.c.id === sel), c = x.c, s = x.s, row = (k, val) => `<tr><td>${k}</td><td>${val}</td></tr>`;
    const who = (to, n) => (to ? esc(CREATORS[to]) + ", " + n + " walk-in" + (n > 1 ? "s" : "") + " (" + money(n * PAY) + ")" : "nobody");
    const v = s.ok ? '<span class="pill good">right payee and count</span>' : `<span class="pill bad">${s.unearned ? s.unearned + " paid, not earned" : ""}${s.unearned && s.missed ? "; " : ""}${s.missed ? s.missed + " earned, not paid" : ""}</span>`;
    $("olg-detail").innerHTML = `<div class="label">${c.id}: ${esc(c.tag)}</div><p class="small">${esc(SHOP)}; ${esc(NEIGHBOUR)} is 20 m along the street.</p><div class="olg-wrap"><table style="min-width:440px"><tbody>${row("Phone", '<span class="mono">' + c.device + "</span> at " + esc(c.time))}${row("Location", c.dist + " m from the door, accuracy " + c.acc + " m, stayed " + c.dwell + " min")}${row("Posts viewed", c.views.map((w) => esc(CREATORS[w[0]]) + " at " + w[1]).join("; "))}${row("Code or link", c.code ? "code " + esc(CREATORS[c.code]) : c.link ? "link " + esc(CREATORS[c.link]) : "none")}${row("Receipt", c.receipt ? "party of " + c.receipt.party + ", " + money(c.receipt.total) : "none")}${row("Visits in prior 60 days", c.priorVisits)}${row("This release", who(s.d.to, s.d.n) + "<div class='small'>" + esc(s.d.why) + "</div>")}${row("Hand-marked", who(c.gold.to, c.gold.n) + "<div class='small'>" + esc(c.why) + "</div>")}</tbody></table></div><p>${v}</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("olg-custom").innerHTML = `<div class="label">Build your own attribution rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="olg-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("olg-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("olg-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("olg-c-" + k).onchange = () => { custom[k] = $("olg-c-" + k).value; render(); }));
    render();
  });
})();
