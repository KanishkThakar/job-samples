/* Regulated firm matching test set (demo). Three invented sample registers (a firms register with permissions, a
   companies register with directors, and an overseas register) and seven prospect records to match against them, with
   hard cases planted on purpose: a trading name used by two firms, an appointed representative listed beside its
   principal, a permission granted last month with a restriction still in force, a permission cancelled while the
   status field still says authorised, a director who holds roles at five companies, a group whose UK and US arms sit
   in different registers under different names, and a plain single firm. Each record is marked by hand with the right
   entity, its links and its status for the permission. A matcher (the "release", a set of rules) builds the target
   list entry; the tool reports false merges, missed links and firms listed under a permission they do not hold.
   All firms, people, references and dates are invented; today is 22 December 2026. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const TODAY = "2026-12-22", PERM = "ADV", PERM_NAME = "Advising on investments";
  const P = (code, granted, extra) => Object.assign({ code, granted }, extra || {});
  const FIRMS = [
    { ref: "900101", reg: "Firms register (sample)", name: "Marrowfield Wealth Ltd", trading: [], postcode: "ZZ1 4AB", status: "Authorised", perms: [P("ADV", "2019-05-02")], company: "09100101" },
    { ref: "900201", reg: "Firms register (sample)", name: "Kestrel Planning Partners LLP", trading: ["Kestrel Planning"], postcode: "ZZ3 8QT", status: "Authorised", perms: [P("ADV", "2017-02-14")], company: "09100201" },
    { ref: "900202", reg: "Firms register (sample)", name: "Kestrel Financial Planning Ltd", trading: ["Kestrel Planning"], postcode: "ZZ9 2LM", status: "Authorised", perms: [P("MTG", "2021-08-01")], company: "09100202" },
    { ref: "900300", reg: "Firms register (sample)", name: "Larchmont Advisory Network Ltd", trading: [], postcode: "ZZ5 1CD", status: "Authorised", perms: [P("ADV", "2015-03-11")], company: "09100300" },
    { ref: "900301", reg: "Firms register (sample)", name: "Tamsin Brook Advisers Ltd", trading: [], postcode: "ZZ5 7EF", status: "Appointed representative", principal: "900300", perms: [], company: "09100301" },
    { ref: "900401", reg: "Firms register (sample)", name: "Quarrow Lane Capital Ltd", trading: [], postcode: "ZZ2 6GH", status: "Authorised", perms: [P("ADV", "2026-11-20", { restriction: "No retail clients", restrictedUntil: "2027-03-01" })], company: "09100401" },
    { ref: "900501", reg: "Firms register (sample)", name: "Pellbury Investment Services Ltd", trading: [], postcode: "ZZ4 3JK", status: "Authorised", perms: [P("ADV", "2014-06-30", { cancelled: "2026-09-30" })], company: "09100501" },
    { ref: "900601", reg: "Firms register (sample)", name: "Orrin Vale Capital Ltd", trading: [], postcode: "ZZ7 5MN", status: "Authorised", perms: [P("ADV", "2020-01-15")], company: "09100601" },
    { ref: "900701", reg: "Firms register (sample)", name: "Halberd Ridge Partners Ltd", trading: [], postcode: "ZZ8 9PQ", status: "Authorised", perms: [P("ADV", "2018-10-01")], company: "09100701", group: "GRP-77" },
    { ref: "US-55017", reg: "Overseas register (sample)", name: "Halberd Ridge Advisory LLC", trading: [], postcode: "", status: "Registered adviser", perms: [], group: "GRP-77" }
  ];
  // Companies register (sample): each company and its directors (invented people).
  const COMPANIES = [
    ["09100101", ["Ines Calloway"]], ["09100201", ["Bram Teller"]], ["09100202", ["Odile Fenwick"]], ["09100300", ["Lucan Shore"]], ["09100301", ["Pia Rendall"]],
    ["09100401", ["Corin Ashby"]], ["09100501", ["Hester Moyle"]], ["09100601", ["Dace Morrow", "Ilsa Brandt"]], ["09100701", ["Tobin Searle"]],
    ["09100801", ["Dace Morrow"]], ["09100802", ["Dace Morrow"]], ["09100803", ["Dace Morrow"]], ["09100804", ["Dace Morrow"]]
  ].map(([no, dirs]) => ({ no, dirs }));
  const CO_NAMES = { "09100801": "Morrow Family Holdings Ltd", "09100802": "Greyfen Property Ltd", "09100803": "Ashcombe Lettings Ltd", "09100804": "Vane Street Cafe Ltd" };

  const R = (name, postcode) => ({ name, postcode });
  const CASES = [
    { id: "H1", title: "Marrowfield Wealth", tag: "plain single firm that should be easy", rec: R("Marrowfield Wealth Ltd", "ZZ1 4AB"), gold: { entity: "900101", links: [], perm: "full" } },
    { id: "H2", title: "Kestrel Planning", tag: "trading name used by two firms", rec: R("Kestrel Planning", "ZZ9 2LM"), gold: { entity: "900202", links: [], perm: "none" } },
    { id: "H3", title: "Tamsin Brook Advisers", tag: "appointed representative beside its principal", rec: R("Tamsin Brook Advisers Ltd", "ZZ5 7EF"), gold: { entity: "900301", links: ["900300"], perm: "none" } },
    { id: "H4", title: "Quarrow Lane Capital", tag: "new permission still restricted", rec: R("Quarrow Lane Capital Ltd", "ZZ2 6GH"), gold: { entity: "900401", links: [], perm: "restricted" } },
    { id: "H5", title: "Pellbury Investment Services", tag: "permission cancelled, status not updated", rec: R("Pellbury Investment Services Ltd", "ZZ4 3JK"), gold: { entity: "900501", links: [], perm: "none" } },
    { id: "H6", title: "Orrin Vale Capital", tag: "director with roles at five companies", rec: R("Orrin Vale Capital Ltd", "ZZ7 5MN"), gold: { entity: "900601", links: [], perm: "full" } },
    { id: "H7", title: "Halberd Ridge Partners", tag: "group split across countries", rec: R("Halberd Ridge Partners Ltd", "ZZ8 9PQ"), gold: { entity: "900701", links: ["US-55017"], perm: "full" } }
  ];

  const OPTIONS = {
    trading: [["postcode", "Break trading-name ties by postcode"], ["first", "Take the first firm with the name"]],
    ar: [["own", "Representatives hold no permission of their own"], ["inherit", "Give representatives the principal's permissions"]],
    restrict: [["check", "Mark permissions with a restriction in force"], ["ignore", "Ignore restrictions"]],
    lapse: [["dates", "Check grant and cancellation dates"], ["status", "Trust the status field"]],
    director: [["none", "Do not link firms through shared directors"], ["merge", "Merge companies that share a director"]],
    group: [["link", "Link entities with the same group reference"], ["none", "No cross-register links"]]
  };
  const LABEL = { trading: "Trading names", ar: "Appointed representatives", restrict: "Restrictions", lapse: "Lapsed permissions", director: "Shared directors", group: "Groups across registers" };
  const RELEASES = {
    "Release A": { trading: "first", ar: "inherit", restrict: "check", lapse: "status", director: "none", group: "none" },
    "Release B": { trading: "postcode", ar: "own", restrict: "check", lapse: "dates", director: "merge", group: "link" }
  };
  const custom = { trading: "postcode", ar: "own", restrict: "check", lapse: "dates", director: "none", group: "link" };

  const firm = (ref) => FIRMS.find((f) => f.ref === ref);
  const norm = (s) => s.toLowerCase().replace(/\b(ltd|llp|llc)\b/g, "").replace(/\s+/g, " ").trim();
  // The matcher: record in, entity plus links plus status for the permission out.
  function match(c, o) {
    const n = norm(c.rec.name);
    let cand = FIRMS.filter((f) => f.reg.startsWith("Firms") && (norm(f.name) === n || f.trading.some((t) => norm(t) === n)));
    if (cand.length > 1 && o.trading === "postcode") cand = cand.filter((f) => f.postcode === c.rec.postcode);
    const f = cand[0];
    if (!f) return { entity: null, links: [], perm: "none", why: "no match" };
    const links = [], why = [];
    if (f.principal) { links.push(f.principal); why.push("principal " + f.principal); }
    if (o.group === "link" && f.group) FIRMS.filter((g) => g.group === f.group && g !== f).forEach((g) => { links.push(g.ref); why.push("group " + f.group + ": " + g.ref); });
    if (o.director === "merge" && f.company) {
      const dirs = COMPANIES.find((x) => x.no === f.company).dirs;
      COMPANIES.filter((x) => x.no !== f.company && x.dirs.some((d) => dirs.includes(d))).forEach((x) => { links.push("co:" + x.no); why.push("shared director with company " + x.no); });
    }
    const src = f.principal && o.ar === "inherit" ? firm(f.principal) : f;
    const p = src.perms.find((q) => q.code === PERM);
    let perm = "none";
    if (p && p.granted <= TODAY) {
      perm = "full";
      if (o.lapse === "dates" ? p.cancelled && p.cancelled <= TODAY : !/^Authorised/.test(src.status)) perm = "none";
      if (perm === "full" && o.restrict === "check" && p.restrictedUntil && p.restrictedUntil > TODAY) perm = "restricted";
    }
    return { entity: f.ref, links, perm, why, src: src.ref, cand: cand.length };
  }
  const PL = { full: "listed as holding it", restricted: "listed with a restriction in force", none: "not listed" };
  function run(c, o) {
    const m = match(c, o), g = c.gold, problems = [];
    if (m.entity !== g.entity) problems.push({ k: "merge", text: `Matched ${m.entity ? firm(m.entity).name + " (" + m.entity + ")" : "nothing"}; the record is ${firm(g.entity).name} (${g.entity}).` });
    const extra = m.links.filter((l) => !g.links.includes(l)), miss = g.links.filter((l) => !m.links.includes(l));
    if (extra.length) problems.push({ k: "merge", text: `False merge with ${extra.length} unrelated ${extra.length > 1 ? "entities" : "entity"}: ${extra.map((l) => (l.startsWith("co:") ? CO_NAMES[l.slice(3)] || l.slice(3) : l)).join(", ")}.` });
    if (miss.length) problems.push({ k: "link", text: `Missed link to ${miss.map((l) => firm(l).name + " (" + l + ", " + firm(l).reg + ")").join(", ")}.` });
    if (m.perm !== g.perm) problems.push({ k: "perm", text: `${PERM_NAME}: ${PL[m.perm]}, should be ${PL[g.perm]}.` });
    return { ok: !problems.length, problems, m };
  }
  const STATS = [
    { k: "merge", label: "False merges", sub: "wrong firm or unrelated entities joined" },
    { k: "link", label: "Missed links", sub: "related entities not joined" },
    { k: "perm", label: "Wrong permission status", sub: "listed under a permission not held as shown" }
  ];
  const OK_LABEL = "Records fully right", PASS_LABEL = "entity, links and status right", FIRST_SEL = "H2";
  const NOTE = () => "";
  function detail(c, r) {
    const m = r.m, f = m.entity ? firm(m.entity) : null, g = c.gold;
    const rows = FIRMS.filter((x) => x.name.split(" ")[0] === c.title.split(" ")[0] || x.trading.some((t) => t.split(" ")[0] === c.title.split(" ")[0]) || (f && (x.ref === f.principal || (f.group && x.group === f.group))));
    const pr = (x) => x.perms.map((p) => `${p.code} from ${p.granted}${p.cancelled ? ", cancelled " + p.cancelled : ""}${p.restriction ? ", " + p.restriction.toLowerCase() + " until " + p.restrictedUntil : ""}`).join("; ") || "none";
    const tbl = `<div class="hkh-wrap"><table style="min-width:620px"><thead><tr><th>Ref</th><th>Register</th><th>Name and trading names</th><th>Postcode</th><th>Status</th><th>Permissions</th></tr></thead><tbody>${rows.map((x) => `<tr><td class="mono">${x.ref}</td><td>${esc(x.reg)}</td><td>${esc([x.name].concat(x.trading).join(" / "))}</td><td>${esc(x.postcode || "none")}</td><td>${esc(x.status)}${x.principal ? " of " + x.principal : ""}</td><td class="small">${esc(pr(x))}</td></tr>`).join("")}</tbody></table></div>`;
    const dirs = f && f.company ? COMPANIES.find((x) => x.no === f.company).dirs : [];
    const roles = dirs.map((d) => `${d}: ${COMPANIES.filter((x) => x.dirs.includes(d)).length} companies`).join("; ");
    return `<div class="label">${c.id} · ${esc(c.tag)}</div><p class="hkh-q">Lead record: ‘${esc(c.rec.name)}’, postcode ${esc(c.rec.postcode)}. Target list: firms holding ${PERM_NAME} on ${TODAY}.</p>${tbl}${roles ? `<p class="small">Directors (companies register, sample): ${esc(roles)}.</p>` : ""}
      <p class="small"><b>Matcher:</b> ${m.entity ? esc(f.name) + " (" + m.entity + ")" : "no match"}${m.links.length ? ", linked to " + esc(m.links.map((l) => l.replace("co:", "company ")).join(", ")) : ""}; ${esc(PL[m.perm])}.</p><p class="small"><b>Hand-marked:</b> ${esc(firm(g.entity).name)} (${g.entity})${g.links.length ? ", linked to " + g.links.join(", ") : ""}; ${esc(PL[g.perm])}.</p>`;
  }
  const runAll = (o) => CASES.map((c) => ({ c, r: run(c, o) }));
  const count = (R, k) => R.reduce((s, x) => s + x.r.problems.filter((p) => p.k === k).length, 0);
  const API = { CASES, RELEASES, OPTIONS, custom, run, runAll, count, STATS };
  if (typeof module === "object" && module) module.exports = API;

  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  let ver = "Release A", sel = FIRST_SEL;
  function render() {
    $("hkh-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("hkh-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), ok = R.filter((x) => x.r.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("hkh-stats").innerHTML = st(OK_LABEL, ok, ok === R.length ? "good" : "warn", "of " + R.length) + STATS.map((s) => { const n = count(R, s.k); return st(s.label, n, n ? "bad" : "good", s.sub); }).join("");
    const worse = R.filter((x, i) => !x.r.ok && A[i].r.ok).map((x) => x.c.id), better = R.filter((x, i) => x.r.ok && !A[i].r.ok).map((x) => x.c.id);
    $("hkh-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("hkh-reg").textContent += NOTE(R);
    $("hkh-list").innerHTML = R.map((x) => { const n = x.r.problems.length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${x.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.c.id} ${esc(x.c.title)}</b><div class="meta">${esc(x.c.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : PASS_LABEL}</span></button>`; }).join("");
    const x = R.find((q) => q.c.id === sel);
    $("hkh-detail").innerHTML = detail(x.c, x.r, optsFor(ver)) + (x.r.problems.length ? `<div class="label" style="margin-top:10px">Problems</div><ul class="small">${x.r.problems.map((p) => `<li>${esc(p.text)}</li>`).join("")}</ul>` : `<p class="small"><span class="pill good">${PASS_LABEL}</span></p>`);
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    if (!$("hkh-tabs")) return;
    $("hkh-custom").innerHTML = `<div class="label">Build your own release (starts from the settings that get every case right)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${esc(LABEL[k])}<select id="hkh-c-${k}" style="display:block;width:100%;max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("hkh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("hkh-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("hkh-c-" + k).onchange = () => { custom[k] = $("hkh-c-" + k).value; render(); }));
    render();
  });
})();
