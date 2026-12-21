/* Domain and email authentication check test set (demo). Eight invented test domains with raw public records (SPF with
   nested includes, DMARC at parent and subdomain level, certificates per host, registration data, answers from two
   resolvers) and hard cases planted on purpose: an SPF record one lookup under the limit with a pending vendor change,
   a subdomain DMARC record that overrides the parent, a parent sp= policy, a certificate valid on the apex and expired on
   www, a registrar that hides the expiry date, resolvers that disagree during a change, and clean domains. A reference
   checker computes every result from the records; each domain's expected result is also marked by hand. Two release
   checkers run on the same records and are scored for false passes, false fails and evidence that does not match the
   check date. Domains, vendors and change records are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "none" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const CHECK_DATE = "2026-12-14", NOTICE_DAYS = 30, SPF_LIMIT = 10;
  const R1 = "192.0.2.53", R2 = "198.51.100.53";
  const day = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 86400000);
  const addDays = (s, n) => new Date(day(s) + n * 86400000).toISOString().slice(0, 10);

  // SPF records reachable through include: (invented vendors on .example domains).
  const INCLUDES = {
    "_spf.quillmark.example": "v=spf1 include:a.quillmark.example include:b.quillmark.example -all",
    "a.quillmark.example": "v=spf1 ip4:192.0.2.10 -all", "b.quillmark.example": "v=spf1 ip4:192.0.2.11 -all",
    "_spf.harbourmail.example": "v=spf1 include:x.harbourmail.example a mx -all", "x.harbourmail.example": "v=spf1 ip4:198.51.100.20 -all",
    "_spf.tallyfin.example": "v=spf1 include:t1.tallyfin.example -all", "t1.tallyfin.example": "v=spf1 ip4:203.0.113.30 -all",
    "_spf.brisklet.example": "v=spf1 ip4:203.0.113.40 -all" };

  const DOMAINS = [
    { id: "D1", name: "nineup.example", trap: "SPF one lookup under the limit", host: "nineup.example",
      spf: "v=spf1 include:_spf.quillmark.example include:_spf.harbourmail.example mx a -all",
      dmarc: { "nineup.example": "v=DMARC1; p=reject" }, certs: { "nineup.example": "2027-05-20", "www.nineup.example": "2027-05-20" }, expiry: "2027-09-01" },
    { id: "D2", name: "subpolicy.example", trap: "subdomain DMARC overrides parent", host: "news.subpolicy.example",
      spf: "v=spf1 include:_spf.brisklet.example -all",
      dmarc: { "subpolicy.example": "v=DMARC1; p=reject", "news.subpolicy.example": "v=DMARC1; p=none" }, certs: { "subpolicy.example": "2027-04-02", "www.subpolicy.example": "2027-04-02" }, expiry: "2027-11-15" },
    { id: "D3", name: "sppolicy.example", trap: "parent sp= policy for a subdomain", host: "mail.sppolicy.example",
      spf: "v=spf1 include:_spf.brisklet.example -all",
      dmarc: { "sppolicy.example": "v=DMARC1; p=reject; sp=quarantine" }, certs: { "sppolicy.example": "2027-02-28", "www.sppolicy.example": "2027-02-28" }, expiry: "2027-06-30" },
    { id: "D4", name: "halfcert.example", trap: "apex valid, www expired", host: "halfcert.example",
      spf: "v=spf1 include:_spf.brisklet.example -all",
      dmarc: { "halfcert.example": "v=DMARC1; p=quarantine" }, certs: { "halfcert.example": "2027-03-09", "www.halfcert.example": "2026-12-02" }, expiry: "2027-10-10" },
    { id: "D5", name: "hiddenreg.example", trap: "registrar hides expiry", host: "hiddenreg.example",
      spf: "v=spf1 include:_spf.brisklet.example -all",
      dmarc: { "hiddenreg.example": "v=DMARC1; p=reject" }, certs: { "hiddenreg.example": "2027-01-31", "www.hiddenreg.example": "2027-01-31" }, expiry: null },
    { id: "D6", name: "splitview.example", trap: "resolvers disagree during a change", host: "splitview.example",
      spf: "v=spf1 include:_spf.brisklet.example -all", resolvers: { [R1]: ["v=spf1 include:_spf.brisklet.example -all"], [R2]: ["v=spf1 include:_spf.brisklet.example ~all"] },
      dmarc: { "splitview.example": "v=DMARC1; p=reject" }, certs: { "splitview.example": "2027-08-08", "www.splitview.example": "2027-08-08" }, expiry: "2027-12-01" },
    { id: "D7", name: "plainone.example", trap: "clean domain", host: "plainone.example",
      spf: "v=spf1 include:_spf.brisklet.example mx -all",
      dmarc: { "plainone.example": "v=DMARC1; p=reject" }, certs: { "plainone.example": "2027-07-01", "www.plainone.example": "2027-07-01" }, expiry: "2027-08-30" },
    { id: "D8", name: "plaintwo.example", trap: "clean domain, records in a different order", host: "plaintwo.example",
      spf: "v=spf1 include:_spf.brisklet.example -all", resolvers: { [R1]: ["v=spf1 include:_spf.brisklet.example -all", "site-check=9f21"], [R2]: ["site-check=9f21", "v=spf1 include:_spf.brisklet.example -all"] },
      dmarc: { "plaintwo.example": "v=DMARC1; p=reject" }, certs: { "plaintwo.example": "2027-06-15", "www.plaintwo.example": "2027-06-15" }, expiry: "2027-05-04" }];

  // Invented vendor change records from the register; a change can add an SPF include to a domain.
  const CHANGES = [
    { id: "CHG-9021", vendor: "Tallyfin Notify", domain: "nineup.example", date: "2026-12-18", what: "adds sending service", addInclude: "_spf.tallyfin.example" },
    { id: "CHG-9022", vendor: "Brisklet Mail", domain: "plainone.example", date: "2027-01-05", what: "moves to new sending IPs (no new include)", addInclude: null }];

  // Hand-marked expected results (checked against the reference checker in the test harness).
  const EXPECTED = {
    D1: { spf: "pass", lookups: 9, afterChange: "fail", dmarc: "reject", cert: "pass", certDays: 157, expiry: "ok", dns: "consistent" },
    D2: { spf: "pass", lookups: 1, afterChange: "none", dmarc: "none", cert: "pass", certDays: 109, expiry: "ok", dns: "consistent" },
    D3: { spf: "pass", lookups: 1, afterChange: "none", dmarc: "quarantine", cert: "pass", certDays: 76, expiry: "ok", dns: "consistent" },
    D4: { spf: "pass", lookups: 1, afterChange: "none", dmarc: "quarantine", cert: "fail", certDays: -12, expiry: "ok", dns: "consistent" },
    D5: { spf: "pass", lookups: 1, afterChange: "none", dmarc: "reject", cert: "pass", certDays: 48, expiry: "unknown", dns: "consistent" },
    D6: { spf: "pass", lookups: 1, afterChange: "none", dmarc: "reject", cert: "pass", certDays: 237, expiry: "ok", dns: "inconsistent" },
    D7: { spf: "pass", lookups: 2, afterChange: "pass", dmarc: "reject", cert: "pass", certDays: 199, expiry: "ok", dns: "consistent" },
    D8: { spf: "pass", lookups: 1, afterChange: "none", dmarc: "reject", cert: "pass", certDays: 183, expiry: "ok", dns: "consistent" } };

  const LOOKUP = /^(include:|a$|a:|a\/|mx$|mx:|mx\/|ptr|exists:|redirect=)/;
  function countLookups(rec, nested) {
    let n = 0;
    rec.split(/\s+/).slice(1).forEach((t) => {
      const term = t.replace(/^[+\-~?]/, "");
      if (!LOOKUP.test(term)) return;
      n++;
      if (nested && term.startsWith("include:")) n += countLookups(INCLUDES[term.slice(8)] || "v=spf1", true);
    });
    return n;
  }
  function dmarcPolicy(D, opt) {
    const own = D.dmarc[D.host], parent = D.dmarc[D.name];
    const tag = (rec, k) => { const m = rec && rec.match(new RegExp("(?:^|;)\\s*" + k + "=([a-z]+)")); return m ? m[1] : null; };
    if (D.host === D.name) return tag(parent, "p") || "none";
    if (opt.subRecord && own) return tag(own, "p") || "none";
    return (opt.spTag && tag(parent, "sp")) || tag(parent, "p") || "none";
  }
  // A checker: opt flags describe what a release does. REFERENCE has every behaviour right.
  function runChecker(opt) {
    const out = {};
    DOMAINS.forEach((D) => {
      const lookups = countLookups(D.spf, opt.nested);
      const ch = CHANGES.find((c) => c.domain === D.name);
      let afterChange = "none";
      if (ch) { const extra = ch.addInclude ? countLookups("v=spf1 include:" + ch.addInclude, opt.nested) : 0; afterChange = lookups + extra <= SPF_LIMIT ? "pass" : "fail"; }
      const hosts = opt.allHosts ? Object.keys(D.certs) : [D.name];
      const certDays = Math.min.apply(null, hosts.map((h) => daysBetween(CHECK_DATE, D.certs[h])));
      let expiry;
      if (!D.expiry) expiry = opt.missingExpiry; else { const d = daysBetween(CHECK_DATE, D.expiry); expiry = d < 0 ? "expired" : d <= NOTICE_DAYS ? "due" : "ok"; }
      let dns = "consistent";
      if (D.resolvers && opt.resolvers === 2) { const a = D.resolvers[R1], b = D.resolvers[R2]; const same = opt.orderSensitive ? a.join("|") === b.join("|") : a.slice().sort().join("|") === b.slice().sort().join("|"); dns = same ? "consistent" : "inconsistent"; }
      out[D.id] = { spf: lookups <= SPF_LIMIT ? "pass" : "fail", lookups, afterChange, dmarc: dmarcPolicy(D, opt), cert: certDays < 0 ? "fail" : "pass", certDays, expiry, dns };
    });
    return out;
  }
  const REFERENCE = { nested: true, subRecord: true, spTag: true, allHosts: true, missingExpiry: "unknown", resolvers: 2, orderSensitive: false };
  const RELEASES = {
    "Release 1": { nested: false, subRecord: false, spTag: false, allHosts: false, missingExpiry: "ok", resolvers: 1, orderSensitive: false },
    "Release 2": { nested: true, subRecord: true, spTag: true, allHosts: true, missingExpiry: "ok", resolvers: 2, orderSensitive: true } };
  const OPTS = {
    nested: ["SPF lookups", [[true, "count nested includes"], [false, "count top-level terms only"]]],
    subRecord: ["Subdomain DMARC", [[true, "use the subdomain's own record"], [false, "always use the parent"]]],
    spTag: ["Parent sp= tag", [[true, "apply sp= to subdomains"], [false, "ignore sp="]]],
    allHosts: ["Certificates", [[true, "apex and www"], [false, "apex only"]]],
    missingExpiry: ["Hidden expiry date", [["unknown", "record as unknown"], ["ok", "treat as ok"]]],
    resolvers: ["Resolvers", [[2, "compare two resolvers"], [1, "ask one resolver"]]],
    orderSensitive: ["Answer comparison", [[false, "as a set"], [true, "in answer order"]]] };
  const custom = Object.assign({}, RELEASES["Release 2"]);

  const FIELDS = [["spf", "SPF"], ["lookups", "SPF lookups"], ["afterChange", "SPF after vendor change"], ["dmarc", "DMARC policy on host"], ["cert", "Certificates"], ["certDays", "Days to first cert expiry"], ["expiry", "Domain expiry"], ["dns", "Resolver agreement"]];
  const PASSING = { spf: "pass", afterChange: "pass", cert: "pass", expiry: "ok", dns: "consistent" };
  const DSTR = { none: 0, quarantine: 1, reject: 2 };
  // Classify one field difference: false pass, false fail or evidence mismatch.
  function classify(k, exp, got) {
    if (exp === got) return null;
    if (k === "dmarc") return DSTR[got] > DSTR[exp] ? "false pass" : "false fail";
    if (PASSING[k]) { if (got === PASSING[k]) return "false pass"; if (exp === PASSING[k]) return "false fail"; }
    return "evidence mismatch";
  }
  function score(out) {
    const rows = DOMAINS.map((D) => { const e = EXPECTED[D.id], g = out[D.id]; const diffs = FIELDS.map(([k, l]) => ({ k, l, exp: e[k], got: g[k], cls: classify(k, e[k], g[k]) })).filter((x) => x.cls); return { D, g, diffs, ok: !diffs.length }; });
    const all = rows.reduce((a, r) => a.concat(r.diffs), []);
    const c = (t) => all.filter((x) => x.cls === t).length;
    return { rows, okDomains: rows.filter((r) => r.ok).length, falsePass: c("false pass"), falseFail: c("false fail"), mismatch: c("evidence mismatch") };
  }

  let ver = "Release 1";
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function evidenceLine(D, g) {
    return `${CHECK_DATE} · ${D.host} · SPF ${g.spf} (${g.lookups} of ${SPF_LIMIT} lookups) · DMARC p=${g.dmarc} · certificates ${g.cert} (${g.certDays} days) · domain expiry ${g.expiry} · resolvers ${g.dns}`;
  }
  function render() {
    $("cpq-tabs").innerHTML = Object.keys(RELEASES).concat("Custom").map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("cpq-custom").style.display = ver === "Custom" ? "" : "none";
    const S = score(runChecker(optsFor(ver))), base = score(runChecker(RELEASES["Release 1"]));
    const stat = (n, l, of) => `<div class="card"><div class="label">${l}</div><div class="stat">${n}${of ? `<small> of ${of}</small>` : ""}</div></div>`;
    $("cpq-stats").innerHTML = stat(S.okDomains, "Domains recorded correctly", DOMAINS.length) + stat(S.falsePass, "False passes") + stat(S.falseFail, "False fails") + stat(S.mismatch, "Evidence that does not match the day");
    const broke = ver === "Release 1" ? [] : S.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.D.id);
    const fixed = ver === "Release 1" ? [] : S.rows.filter((r, i) => r.ok && !base.rows[i].ok).map((r) => r.D.id);
    $("cpq-reg").textContent = ver === "Release 1" ? "Release 1 is the baseline for regressions." : `Against Release 1: fixed ${fixed.join(", ") || "none"}; newly broken ${broke.join(", ") || "none"}.`;
    $("cpq-ds").innerHTML = S.rows.map((r) => {
      const D = r.D;
      const newly = broke.includes(D.id) ? ' <span class="pill bad">newly broken</span>' : "";
      const diffs = r.diffs.map((x) => `<div class="small"><span class="pill ${x.cls === "false pass" ? "bad" : x.cls === "false fail" ? "warn" : "info"}">${x.cls}</span> <b>${x.l}</b>: expected <span class="diff-add">${esc(x.exp)}</span> got <span class="diff-del">${esc(x.got)}</span></div>`).join("");
      const recs = [`SPF at ${D.name}: ${D.spf}`].concat(Object.keys(D.dmarc).map((h) => `_dmarc.${h}: ${D.dmarc[h]}`), Object.keys(D.certs).map((h) => `certificate ${h}: not after ${D.certs[h]}`), [`registration expiry: ${D.expiry || "none (not published by registrar)"}`]).concat(D.resolvers ? Object.keys(D.resolvers).map((ip) => `TXT via ${ip}: ${D.resolvers[ip].join(" | ")}`) : []);
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${D.id} · ${esc(D.host)}</b><span><span class="pill info">${esc(D.trap)}</span> ${r.ok ? '<span class="pill good">matches hand-marked result</span>' : `<span class="pill bad">${r.diffs.length} field${r.diffs.length > 1 ? "s" : ""} wrong</span>`}${newly}</span></div>
        ${diffs}<div class="label" style="margin-top:8px">Dated evidence line this release would put in the PDF</div><div class="mono small cpq-ev">${esc(evidenceLine(D, r.g))}</div>
        <details style="margin-top:6px"><summary class="small">Public records for this test domain</summary><pre class="mono small" style="white-space:pre-wrap;margin:6px 0">${esc(recs.join("\n"))}</pre></details></div>`;
    }).join("");
  }
  function renderStatic() {
    $("cpq-custom").innerHTML = `<div class="label">Build your own checker (starts from Release 2)</div><div class="grid3">${Object.keys(OPTS).map((k) => `<label class="small">${OPTS[k][0]}<select id="cpq-c-${k}">${OPTS[k][1].map(([v, l], i) => `<option value="${i}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const ref = runChecker(REFERENCE);
    $("cpq-reg2").innerHTML = `<div class="label">Renewals register and vendor change records (check date ${CHECK_DATE}, notice ${NOTICE_DAYS} days)</div><div class="tablewrap"><table class="small"><tr><th>Domain</th><th>Expiry</th><th>Days left</th><th>Notice date</th></tr>${DOMAINS.map((D) => `<tr><td class="mono">${D.name}</td><td>${D.expiry || "none"}</td><td>${D.expiry ? daysBetween(CHECK_DATE, D.expiry) : "none"}</td><td>${D.expiry ? addDays(D.expiry, -NOTICE_DAYS) : "none"}</td></tr>`).join("")}</table></div>
      <div style="margin-top:10px">${CHANGES.map((c) => { const D = DOMAINS.find((d) => d.name === c.domain); const g = ref[D.id]; const extra = c.addInclude ? countLookups("v=spf1 include:" + c.addInclude, true) : 0; return `<div class="small"><span class="mono">${c.id}</span> · ${esc(c.vendor)} ${esc(c.what)} on ${c.domain} from ${c.date} (in ${daysBetween(CHECK_DATE, c.date)} days): SPF lookups ${g.lookups} + ${extra} = ${g.lookups + extra} of ${SPF_LIMIT}, ${g.afterChange}</div>`; }).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cpq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    Object.keys(OPTS).forEach((k) => ($("cpq-c-" + k).onchange = () => { custom[k] = OPTS[k][1][+$("cpq-c-" + k).value][0]; render(); }));
    render();
  });
})();
