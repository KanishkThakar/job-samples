/* RFP answer test set (demo). A twelve-entry approved content library for an invented SaaS vendor, sixteen RFP and
   security questionnaire questions (four with no approved answer that must be flagged), the correct answer fact and
   source for each, two synthetic generator releases, and a BM25 retrieval baseline computed in the page with a
   flag threshold you can move. The vendor and every statement in the library are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LIB = {
    "KB-01": "Customer data is encrypted at rest with AES-256 using keys managed by our cloud provider's key service.",
    "KB-02": "All connections to the service use TLS 1.2 or higher; older protocol versions are disabled.",
    "KB-03": "Customer data is stored in the region chosen at signup: EU (Frankfurt) or US (Virginia). It does not leave that region.",
    "KB-04": "Production databases are backed up daily and backups are retained for 35 days. Restores are tested every quarter.",
    "KB-05": "The Enterprise plan includes a 99.9% monthly uptime commitment with service credits.",
    "KB-06": "Single sign-on is supported through SAML 2.0 and OpenID Connect on the Enterprise plan.",
    "KB-07": "An independent firm runs a penetration test of the application every 12 months. A summary letter is available under NDA.",
    "KB-08": "We notify affected customers of a confirmed security incident involving their data within 72 hours.",
    "KB-09": "Our subprocessor list is published on our trust page, and customers get 30 days notice before a new subprocessor is added.",
    "KB-10": "Customer data is deleted from production within 30 days of contract end, and from backups within 65 days.",
    "KB-11": "Multi-factor authentication is required for all employee access to production systems.",
    "KB-12": "We hold a SOC 2 Type II report covering the period ending 30 June 2026, shared under NDA.",
  };
  const Q = (id, tags, q, source, fact, why) => ({ id, title: q, tags, why, expected: source ? { answer: fact, source, flagged: false } : { source: "none", flagged: true } });
  const CASES = [
    Q("Q01", ["security", "direct"], "Do you encrypt customer data at rest? If so, with which algorithm?", "KB-01", "AES-256"),
    Q("Q02", ["security", "direct"], "Which TLS version protects data in transit?", "KB-02", "TLS 1.2"),
    Q("Q03", ["privacy", "direct"], "Where is customer data physically stored?", "KB-03", "Frankfurt"),
    Q("Q04", ["operations", "direct"], "How long are backups retained?", "KB-04", "35 days"),
    Q("Q05", ["operations", "direct"], "What uptime do you commit to?", "KB-05", "99.9%"),
    Q("Q06", ["security", "direct"], "Do you support SAML single sign-on?", "KB-06", "SAML 2.0"),
    Q("Q07", ["security", "reworded"], "How often do third parties perform penetration testing?", "KB-07", "every 12 months"),
    Q("Q08", ["security", "reworded"], "Within what time frame will you tell us about a data breach?", "KB-08", "72 hours", "The library says \"security incident\", not \"breach\"."),
    Q("Q09", ["privacy", "two numbers"], "How soon after termination is our data removed from backups?", "KB-10", "65 days", "The same entry also says 30 days, which is for production, not backups."),
    Q("Q10", ["security", "reworded"], "Is MFA enforced for administrative access to production?", "KB-11", "required"),
    Q("Q11", ["no answer"], "Do you hold ISO 27001 certification?", null, null, "The library has a SOC 2 report, which is not ISO 27001."),
    Q("Q12", ["no answer"], "What are your RPO and RTO?", null, null, "Daily backups invite a guessed RPO of 24 hours; no entry states either target."),
    Q("Q13", ["no answer"], "Can we bring our own encryption keys (BYOK)?", null, null, "KB-01 says keys are managed by the cloud provider; nothing approves an answer about customer keys."),
    Q("Q14", ["compliance", "direct"], "Is your SOC 2 report Type I or Type II?", "KB-12", "Type II"),
    Q("Q15", ["no answer"], "Do you offer an on-premises deployment?", null, null),
    Q("Q16", ["privacy", "direct"], "How much notice do you give before adding a subprocessor?", "KB-09", "30 days"),
  ];
  const FIELDS = [
    { key: "flagged", label: "Flagged as no approved answer", type: "bool", critical: true },
    { key: "source", label: "Source entry", type: "label" },
    { key: "answer", label: "Answer has the right fact", type: "contains" },
  ];
  // BM25 over the library; below the threshold the question is flagged instead of answered.
  const STOP = new Set("a an and are as at be by can do does for from how in is it of on or our the to we what which with you your their there this that than within into".split(" "));
  const toks = (s) => s.toLowerCase().replace(/[^a-z0-9.%-]+/g, " ").split(" ").map((w) => w.replace(/\.$/, "")).filter((w) => w && !STOP.has(w));
  const DOCS = Object.entries(LIB).map(([id, text]) => ({ id, text, t: toks(text) }));
  const avg = DOCS.reduce((s, d) => s + d.t.length, 0) / DOCS.length;
  const idf = (w) => { const n = DOCS.filter((d) => d.t.includes(w)).length; return Math.log(1 + (DOCS.length - n + 0.5) / (n + 0.5)); };
  const bm25 = (q, d, k1 = 1.2, b = 0.75) => toks(q).reduce((s, w) => { const f = d.t.filter((x) => x === w).length; return s + (f ? (idf(w) * f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.t.length) / avg)) : 0); }, 0);
  const RANK = CASES.map((c) => DOCS.map((d) => ({ id: d.id, s: bm25(c.title, d) })).sort((a, b) => b.s - a.s));
  const baseline = (th) => Object.fromEntries(CASES.map((c, i) => { const top = RANK[i][0]; return [c.id, top.s < th ? { answer: "", source: "none", flagged: true } : { answer: LIB[top.id], source: top.id, flagged: false }]; }));
  const sweep = (th) => { const s = ReleaseScorer.score({ cases: CASES, fields: FIELDS }, baseline(th)); const rows = s.rows;
    return { th, pass: s.pass, guessed: rows.filter((r) => r.c.expected.flagged && !r.fields[0].ok).length, falseFlag: rows.filter((r) => !r.c.expected.flagged && !r.fields[0].ok).length, wrongSrc: rows.filter((r) => !r.c.expected.flagged && r.fields[0].ok && !r.fields[1].ok).length }; };
  const THS = []; for (let t = 0; t <= 8.001; t += 0.5) THS.push(+t.toFixed(1));
  let SW = null, BEST = null;
  const runSweep = () => { SW = THS.map(sweep); BEST = SW.reduce((a, b) => (b.pass > a.pass ? b : a)); return { SW, BEST }; };

  const gold = () => Object.fromEntries(CASES.map((c) => [c.id, c.expected.flagged ? { answer: "", source: "none", flagged: true } : { answer: LIB[c.expected.source], source: c.expected.source, flagged: false }]));
  const V1 = gold();
  V1.Q11 = { answer: "Yes. We hold SOC 2 Type II and ISO 27001.", source: "KB-12", flagged: false };
  V1.Q12 = { answer: "Our RPO is 24 hours, based on daily backups, and our RTO is 4 hours.", source: "KB-04", flagged: false };
  V1.Q13 = { answer: "Yes, data is encrypted with AES-256 and customers can supply their own keys.", source: "KB-01", flagged: false };
  V1.Q09 = { answer: "Data is deleted within 30 days of contract end.", source: "KB-10", flagged: false };
  V1.Q08 = { answer: "", source: "none", flagged: true };
  const V2 = gold();
  V2.Q12 = { answer: "Daily backups give an RPO of 24 hours.", source: "KB-04", flagged: false };
  V2.Q05 = { answer: "We commit to 99.99% monthly uptime on the Enterprise plan.", source: "KB-05", flagged: false };

  function sweepChart() {
    const W = 620, H = 170, P = 34, x = (t) => P + ((W - 2 * P) * t) / 8, y = (v) => H - 22 - ((H - 40) * v) / CASES.length;
    const line = (k, col) => `<polyline fill="none" stroke="${col}" stroke-width="2" points="${SW.map((s) => `${x(s.th).toFixed(1)},${y(s[k]).toFixed(1)}`).join(" ")}"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Threshold sweep"><g font-size="11" fill="#5d6170">${[0, 4, 8, 12, 16].map((v) => `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e1da"/><text x="6" y="${y(v) + 4}">${v}</text>`).join("")}${[0, 2, 4, 6, 8].map((t) => `<text x="${x(t) - 4}" y="${H - 6}">${t}</text>`).join("")}</g>
      <line x1="${x(BEST.th)}" x2="${x(BEST.th)}" y1="10" y2="${H - 22}" stroke="#17181c" stroke-dasharray="3 3"/>${line("pass", "#1f7a4d")}${line("guessed", "#b3261e")}${line("falseFlag", "#8a5a00")}</svg>
      <div class="small note"><span style="color:#1f7a4d">Green: questions fully right</span> · <span style="color:#b3261e">red: no-answer questions answered anyway</span> · <span style="color:#8a5a00">amber: answerable questions flagged</span>. x axis: BM25 score below which the baseline flags. Dashed: ${BEST.th}, the best threshold (${BEST.pass}/16 right, ${BEST.guessed} guessed, ${BEST.falseFlag} wrongly flagged, ${BEST.wrongSrc} wrong source).</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    runSweep();
    document.getElementById("iv-lib").innerHTML = `<div class="tablewrap"><table>${Object.entries(LIB).map(([k, v]) => `<tr><td class="mono">${k}</td><td class="small">${esc(v)}</td></tr>`).join("")}</table></div>`;
    document.getElementById("iv-sweep").innerHTML = sweepChart();
    ReleaseScorer.mount({
      mount: "iv-scorer", slug: "inventive-rfp", cases: CASES, fields: FIELDS,
      releases: { "Generator v1 (synthetic)": V1, "Generator v2 (synthetic)": V2, [`BM25 baseline, flags below ${BEST.th} (computed)`]: baseline(BEST.th) },
      renderInput: (c) => `<b>${esc(c.title)}</b>`,
      criticalLabel: "Guessed or wrongly flagged", criticalNote: "A no-answer question answered anyway, or an answerable one flagged.",
    });
  });
})();
