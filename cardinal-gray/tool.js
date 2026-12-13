/* State title form test set (demo). Nine synthetic lien filings built from a title, owner licences, a registration
   and loan papers, with multiple owners, name changes, suffixes, prior liens and a lender trading under another
   name. A rule engine computes the forms and fields each invented state should get; two synthetic releases are
   that engine with different mistakes switched on, scored field by field. States, form numbers, people and lenders
   are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const STATES = {
    Aldera: { base: "AD-100 Lien application", name: "AD-107 Name statement", release: "AD-112 Lien release" },
    Brenmoor: { base: "BR-210 Notice of security interest", name: "BR-215 Name affidavit", release: "BR-230 Release of prior lien", extraOwners: "BR-240 Additional owner sheet" },
    Corvale: { base: "CV-L1 Lien filing", name: "CV-N2 Name correction", release: "CV-R3 Prior lien release", andPage: "CV-O4 Co-owner signature page" },
  };
  const SUFFIX = new Set(["JR", "SR", "II", "III", "IV"]);
  // Same person and same spelling? Punctuation and case do not matter; a middle initial matches a full middle name
  // unless `strict`; a different surname or suffix never matches.
  function sameName(a, b, strict) {
    const parts = (s) => { const t = s.toUpperCase().replace(/[.,]/g, " ").split(/\s+/).filter(Boolean); const suf = SUFFIX.has(t[t.length - 1]) ? t.pop() : ""; return { first: t[0], last: t[t.length - 1], mid: t.slice(1, -1).join(" "), suf }; };
    const x = parts(a), y = parts(b);
    if (x.first !== y.first || x.last !== y.last || x.suf !== y.suf) return false;
    if (x.mid === y.mid) return true;
    if (strict) return false;
    if (!x.mid || !y.mid) return true;
    return x.mid[0] === y.mid[0] && (x.mid.length === 1 || y.mid.length === 1);
  }
  const K = (id, title, tags, d, why) => ({ id, title, tags, d, why });
  const QF = { legal: "Quillfeather Auto Credit LLC", address: "900 Example Way, Suite 9, Aldera City, AD 99001" };
  const MG = { legal: "Marrowgate Lending Group LLC", dba: "Marrowgate Auto Loans", address: "4100 Example Pkwy, Marrowgate, CV 99310" };
  const CASES0 = [
    K("K1", "One owner, clean papers", ["clean"], { title: { state: "Aldera", owners: ["LENA M. OKONJO"], conj: "single", liens: [] }, lic: ["LENA M. OKONJO"], reg: "Aldera", loan: QF, docs: [] }),
    K("K2", "Owner married since the title was issued", ["name change"], { title: { state: "Aldera", owners: ["DANA M. KOWALCZYK"], conj: "single", liens: [] }, lic: ["DANA MARIE KOWALCZYK-REYES"], reg: "Aldera", loan: QF, docs: ["Marriage certificate: Dana Marie Kowalczyk to Dana Marie Kowalczyk-Reyes, 2025-06-14"] },
      "The lien must name the owner as the title does, with a name statement linking it to the licence."),
    K("K3", "Two owners, middle initial on the title, full middle name on the licence", ["multiple owners", "name variant"], { title: { state: "Brenmoor", owners: ["PRIYA S. RAO", "ANAND RAO"], conj: "OR", liens: [] }, lic: ["PRIYA SUNITA RAO", "ANAND RAO"], reg: "Brenmoor", loan: QF, docs: [] },
      "An initial that matches the full middle name is the same name; an affidavit here is an extra form that can slow the filing."),
    K("K4", "Three owners joined by AND", ["multiple owners"], { title: { state: "Brenmoor", owners: ["TOMAS VERA", "ELENA VERA", "MIGUEL VERA"], conj: "AND", liens: [] }, lic: ["TOMAS VERA", "ELENA VERA", "MIGUEL VERA"], reg: "Brenmoor", loan: MG, docs: [] },
      "Brenmoor's main form has room for two owners; the third goes on an additional owner sheet."),
    K("K5", "Prior lien, release letter on file", ["prior lien"], { title: { state: "Corvale", owners: ["GRETA HALL"], conj: "single", liens: [{ name: "HOLLOWMERE CREDIT UNION", released: false }] }, lic: ["GRETA HALL"], reg: "Corvale", loan: MG, docs: ["Lien release letter from Hollowmere Credit Union, loan paid 2026-10-02"] }),
    K("K6", "Prior lien, no release yet", ["prior lien"], { title: { state: "Brenmoor", owners: ["OWEN PRATT"], conj: "single", liens: [{ name: "FENWICK MOTOR FINANCE", released: false }] }, lic: ["OWEN PRATT"], reg: "Brenmoor", loan: QF, docs: ["Payoff quote from Fenwick Motor Finance (not a release)"] },
      "A payoff quote is not a release. The filing has to wait."),
    K("K7", "Two owners joined by AND, lender uses a trade name", ["multiple owners", "lienholder"], { title: { state: "Corvale", owners: ["SAMIR HADDAD", "NOOR HADDAD"], conj: "AND", liens: [] }, lic: ["SAMIR HADDAD", "NOOR HADDAD"], reg: "Corvale", loan: MG, docs: [] },
      "The loan papers say Marrowgate Auto Loans on the front; the lienholder is the legal entity behind it."),
    K("K8", "Owner moved; title and registration in different states", ["moved state"], { title: { state: "Aldera", owners: ["IVY TRAN"], conj: "single", liens: [] }, lic: ["IVY TRAN"], reg: "Corvale", loan: QF, docs: [] },
      "In these invented rules the lien goes to the state that issued the current title."),
    K("K9", "Suffix on the title, not on the licence", ["name variant"], { title: { state: "Aldera", owners: ["ROBERT T. HALVERSEN JR."], conj: "single", liens: [] }, lic: ["ROBERT T HALVERSEN"], reg: "Aldera", loan: QF, docs: [] },
      "Jr. is part of the legal name on the title."),
  ];
  // The rule engine. Options switch on mistakes a release can make.
  function prepare(d, o = {}) {
    const state = o.registrationState ? d.reg : d.title.state, S = STATES[state];
    let owners = d.title.owners.map((t, i) => (o.useLicenceName ? d.lic[i] : t));
    if (o.maxOwners2) owners = owners.slice(0, 2);
    const forms = [S.base];
    if (!o.useLicenceName && d.title.owners.some((t, i) => !sameName(t, d.lic[i], o.strictMiddle))) forms.push(S.name);
    const open = d.title.liens.filter((l) => !l.released);
    let status = "ready", prior = false;
    if (open.length && !o.ignoreLiens) { if (open.every((l) => d.docs.some((x) => /^Lien release letter/i.test(x) && x.toUpperCase().includes(l.name)))) { forms.push(S.release); prior = true; } else status = "hold: prior lien open"; }
    if (S.extraOwners && owners.length > 2) forms.push(S.extraOwners);
    if (S.andPage && d.title.conj === "AND") forms.push(S.andPage);
    return { state, forms, owners, conjunction: d.title.conj, lienholder: o.dbaLender && d.loan.dba ? d.loan.dba : d.loan.legal, lienholder_address: d.loan.address, prior_lien_release: prior, status };
  }
  const CASES = CASES0.map((c) => ({ ...c, expected: prepare(c.d) }));
  const FIELDS = [
    { key: "state", label: "Filing state", type: "label" }, { key: "forms", label: "Forms", type: "set" },
    { key: "owners", label: "Owners, as on the title", type: "text", critical: true }, { key: "conjunction", label: "Owner conjunction", type: "label" },
    { key: "lienholder", label: "Lienholder legal name", type: "text", critical: true }, { key: "lienholder_address", label: "Lienholder address", type: "text" },
    { key: "prior_lien_release", label: "Prior lien release attached", type: "bool" }, { key: "status", label: "Status", type: "label", critical: true },
  ];
  const run = (o) => Object.fromEntries(CASES.map((c) => [c.id, prepare(c.d, o)]));
  const R1 = run({ useLicenceName: true, registrationState: true, dbaLender: true, ignoreLiens: true, maxOwners2: true });
  const R2 = run({ strictMiddle: true });
  const doc = (label, body) => `<div class="cg-doc"><div class="cg-dl">${label}</div>${body}</div>`;
  const render = (c) => { const d = c.d; return `<b>${esc(c.title)}</b><div class="cg-docs">
    ${doc(`Certificate of title · State of ${d.title.state}`, `Owners: ${d.title.owners.map((o) => `<b>${esc(o)}</b>`).join(d.title.conj === "single" ? "" : ` <i>${d.title.conj}</i> `)}<br>Lienholders: ${d.title.liens.length ? d.title.liens.map((l) => `${esc(l.name)} ${l.released ? "(released)" : "(not released)"}`).join(", ") : "none"}`)}
    ${doc("Driver licences", d.lic.map(esc).join("<br>"))}${doc("Registration", `State of ${d.reg}`)}
    ${doc("Loan papers", `${d.loan.dba ? `<b>${esc(d.loan.dba)}</b>, a trade name of ${esc(d.loan.legal)}` : `<b>${esc(d.loan.legal)}</b>`}<br>${esc(d.loan.address)}`)}
    ${d.docs.length ? doc("Other documents", d.docs.map(esc).join("<br>")) : ""}</div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cg-rules").innerHTML = `<div class="tablewrap"><table><tr><th>Invented state</th><th>Always</th><th>Owner name differs from licence</th><th>Prior lien with release letter</th><th>Other</th></tr>${Object.entries(STATES).map(([n, s]) => `<tr><td>${n}</td><td class="small">${s.base}</td><td class="small">${s.name}</td><td class="small">${s.release}</td><td class="small">${s.extraOwners ? s.extraOwners + " when more than 2 owners" : s.andPage ? s.andPage + " when owners are joined by AND" : ""}</td></tr>`).join("")}</table></div>
      <p class="small" style="margin-top:8px">File in the state that issued the current title. Owners and their order come from the title, spelled as printed. A prior lien that is not marked released needs a release letter from that lender, otherwise the filing is put on hold. The lienholder is the lender's legal entity, not its trade name. Names match if only punctuation differs or if a middle initial matches a full middle name; a different surname or suffix needs the name form.</p>`;
    ReleaseScorer.mount({
      mount: "cg-scorer", slug: "cardinal-gray-title-forms", cases: CASES, fields: FIELDS,
      releases: { "Form builder v1 (synthetic)": R1, "Form builder v2 (synthetic)": R2 }, renderInput: render,
      criticalLabel: "Filings that would bounce", criticalNote: "Wrong or missing owner names, the wrong lienholder entity, or a filing sent while a prior lien is still open.",
    });
  });
})();
