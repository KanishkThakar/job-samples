/* 340B eligibility test set (demo). Synthetic prescription, encounter, referral and provider records with the
   traps that cause wrong calls: missing visit links, old visits, unregistered sites, referrals with and without a
   returned consult note, Medicaid carve-in and carve-out pharmacies, and the same fill arriving in two feeds.
   A reference engine computes the correct call for each claim; two synthetic engine releases (the same engine with
   specific bugs switched on) are scored for wrong calls, missed patients and claims counted twice.
   The rules are a simplified demo policy, not legal guidance. Every patient, provider, site, pharmacy and dollar
   amount is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const LOOKBACK = 365; // days: a qualifying visit must fall within this window before the fill (demo policy)
  const SITES = { S1: { name: "Main clinic", registered: true }, S2: { name: "Eastside child site", registered: true }, S3: { name: "New satellite site", registered: false } };
  const PROVIDERS = {
    D9101: { role: "employed", note: "Covered entity physician" }, D9102: { role: "employed", note: "Covered entity nurse practitioner" },
    D9103: { role: "contracted", note: "Locum physician under contract" }, D9201: { role: "outside", note: "Outside cardiologist" },
    D9202: { role: "outside", note: "Outside dermatologist" }, D9203: { role: "outside", note: "Outside endocrinologist" },
  };
  const PHARMACIES = { IH: { name: "In-house pharmacy", contract: false }, CPZ: { name: "Zornell contract pharmacy", contract: true }, CPP: { name: "Plexwick contract pharmacy", contract: true } };
  const ENCOUNTERS = [
    ["PT9001", "2026-03-02", "S1", "D9101", "outpatient"], ["PT9002", "2026-05-10", "S2", "D9102", "outpatient"],
    ["PT9003", "2025-04-01", "S1", "D9101", "outpatient"], ["PT9004", "2026-04-15", "S3", "D9101", "outpatient"],
    ["PT9005", "2026-02-20", "S1", "D9101", "outpatient"], ["PT9007", "2026-01-12", "S1", "D9102", "outpatient"],
    ["PT9008", "2026-03-30", "S2", "D9103", "outpatient"], ["PT9009", "2026-05-03", "S1", "D9102", "inpatient"],
    ["PT9010", "2026-06-01", "S1", "D9101", "outpatient"], ["PT9011", "2026-02-02", "S2", "D9102", "outpatient"],
    ["PT9012", "2026-04-04", "S1", "D9101", "outpatient"], ["PT9013", "2026-05-05", "S1", "D9102", "outpatient"],
    ["PT9014", "2025-07-20", "S1", "D9101", "outpatient"], ["PT9015", "2025-06-20", "S1", "D9101", "outpatient"],
  ].map(([patient, date, site, prov, type]) => ({ patient, date, site, prov, type }));
  const REFERRALS = [
    { patient: "PT9005", from: "D9101", to: "D9201", date: "2026-02-20", consultReturned: true },
    { patient: "PT9007", from: "D9102", to: "D9203", date: "2026-01-12", consultReturned: false },
  ];
  // Claims: id, rx, fill, feed, patient, prescriber, dispensed, pharmacy, payer, drug, tags, why
  const r = rng(340);
  const K = (id, rx, fill, feed, patient, prescriber, date, pharmacy, payer, drug, tags, why) => ({ id, rx, fill, feed, patient, prescriber, date, pharmacy, payer, drug, tags, why, savings: Math.round(40 + 860 * r()) });
  const CLAIMS = [
    K("C01", "RX90011", 1, "pharmacy", "PT9001", "D9101", "2026-03-15", "IH", "Commercial", "apixaban 5 mg", ["clean"]),
    K("C02", "RX90021", 1, "pharmacy", "PT9002", "D9102", "2026-05-20", "CPZ", "Commercial", "insulin glargine pen", ["clean"]),
    K("C03", "RX90021", 1, "switch", "PT9002", "D9102", "2026-05-20", "CPZ", "Commercial", "insulin glargine pen", ["duplicate feed"], "The same fill reported by the pharmacy and by the claims switch."),
    K("C04", "RX90031", 1, "pharmacy", "PT9003", "D9101", "2026-06-10", "CPZ", "Commercial", "metformin ER 750 mg", ["visit window"], "The only visit is 435 days before the fill."),
    K("C05", "RX90041", 1, "pharmacy", "PT9004", "D9101", "2026-04-20", "IH", "Commercial", "albuterol inhaler", ["site"], "Seen at a site that is not registered yet."),
    K("C06", "RX90051", 1, "pharmacy", "PT9005", "D9201", "2026-03-05", "CPP", "Commercial", "ticagrelor 90 mg", ["referral"], "Outside prescriber, referral from a covered entity physician, consult note returned."),
    K("C07", "RX90061", 1, "pharmacy", "PT9006", "D9101", "2026-04-22", "CPZ", "Medicare Part D", "atorvastatin 40 mg", ["missing visit link"], "Prescriber is ours but the patient has no visit on record."),
    K("C08", "RX90071", 1, "pharmacy", "PT9007", "D9203", "2026-02-15", "CPZ", "Commercial", "semaglutide pen", ["referral"], "Referral sent, consult note never came back."),
    K("C09", "RX90081", 1, "pharmacy", "PT9008", "D9103", "2026-04-10", "IH", "Commercial", "levothyroxine 50 mcg", ["clean"]),
    K("C10", "RX90091", 1, "pharmacy", "PT9009", "D9102", "2026-05-06", "IH", "Commercial", "enoxaparin syringe", ["missing visit link"], "The only visit is an inpatient stay."),
    K("C11", "RX90101", 1, "pharmacy", "PT9010", "D9101", "2026-06-03", "IH", "Medicaid FFS", "sertraline 50 mg", ["Medicaid"], "Medicaid fee-for-service at the in-house pharmacy, which is carved in."),
    K("C12", "RX90102", 1, "pharmacy", "PT9010", "D9101", "2026-06-20", "CPP", "Medicaid FFS", "buspirone 10 mg", ["Medicaid"], "Medicaid fee-for-service at a contract pharmacy, which is carved out."),
    K("C13", "RX90111", 1, "pharmacy", "PT9011", "D9102", "2026-02-10", "CPZ", "Medicaid MCO", "lisinopril 10 mg", ["Medicaid"], "Medicaid managed care at a contract pharmacy: carved out under this policy too."),
    K("C14", "RX90112", 1, "pharmacy", "PT9011", "D9102", "2026-03-01", "IH", "Medicaid MCO", "amlodipine 5 mg", ["Medicaid"]),
    K("C15", "RX90121", 1, "pharmacy", "PT9012", "D9202", "2026-04-18", "CPP", "Commercial", "tretinoin cream", ["prescriber"], "Our patient, but the prescriber has no tie to the covered entity and there is no referral."),
    K("C16", "RX90131", 1, "pharmacy", "PT9013", "D9102", "2026-05-01", "IH", "Commercial", "prednisone 10 mg", ["visit window"], "The visit happened four days after the fill."),
    K("C17", "RX90141", 1, "pharmacy", "PT9014", "D9101", "2026-07-10", "CPZ", "Commercial", "losartan 50 mg", ["visit window"], "Visit 355 days before the fill: inside the window."),
    K("C18", "RX90151", 1, "pharmacy", "PT9015", "D9101", "2026-07-10", "CPZ", "Commercial", "losartan 50 mg", ["visit window"], "Visit 385 days before the fill: outside the window."),
    K("C19", "RX90051", 1, "switch", "PT9005", "D9201", "2026-03-05", "CPP", "Commercial", "ticagrelor 90 mg", ["duplicate feed", "referral"], "C06 again, from the switch feed."),
    K("C20", "RX90011", 2, "pharmacy", "PT9001", "D9101", "2026-04-15", "IH", "Commercial", "apixaban 5 mg", ["refill"], "A refill of C01: same prescription number, new fill number, so not a duplicate."),
    K("C21", "RX90082", 1, "pharmacy", "PT9008", "D9103", "2026-05-02", "CPP", "Medicaid MCO", "omeprazole 20 mg", ["Medicaid"]),
    K("C22", "RX90021", 2, "pharmacy", "PT9002", "D9102", "2026-06-18", "CPZ", "Commercial", "insulin glargine pen", ["refill"], "A refill of C02."),
  ];
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const REASONS = {
    "ok": "Eligible: covered prescriber and a qualifying visit", "ok-referral": "Eligible: referral with consult note returned, qualifying visit with the referring provider",
    "duplicate-feed": "Same prescription and fill already counted", "prescriber-not-covered": "Prescriber has no tie to the covered entity",
    "referral-loop-open": "Referral consult note not returned", "no-encounter": "No visit with the responsible provider on or before the fill",
    "inpatient-only": "Only an inpatient visit", "encounter-too-old": `Last visit more than ${LOOKBACK} days before the fill`,
    "site-not-registered": "Visit at a site that is not registered", "medicaid-carve-out": "Medicaid at a carved-out pharmacy (duplicate discount risk)",
  };
  // One engine; the flags switch on the bugs each synthetic release has. CORRECT is the reference policy.
  const CORRECT = { dedupe: "rx+fill", lookback: true, siteCheck: true, mcoCarve: true, referralVisitWith: "referrer" };
  function decide(cl, seen, o) {
    const key = o.dedupe === "rx" ? cl.rx : cl.rx + "/" + cl.fill;
    if (o.dedupe !== "none") { if (seen.has(key)) return ["duplicate", "duplicate-feed"]; seen.add(key); }
    const p = PROVIDERS[cl.prescriber]; let responsible = cl.prescriber, how = "ok";
    if (!p || p.role === "outside") {
      const ref = REFERRALS.find((x) => x.patient === cl.patient && x.to === cl.prescriber && x.date <= cl.date);
      if (!ref) return ["ineligible", "prescriber-not-covered"];
      if (!ref.consultReturned) return ["ineligible", "referral-loop-open"];
      how = "ok-referral"; if (o.referralVisitWith === "referrer") responsible = ref.from;
    }
    const visits = ENCOUNTERS.filter((e) => e.patient === cl.patient && e.prov === responsible && e.date <= cl.date);
    if (!visits.length) return ["ineligible", "no-encounter"];
    const out = visits.filter((e) => e.type === "outpatient"); if (!out.length) return ["ineligible", "inpatient-only"];
    const inWin = o.lookback ? out.filter((e) => days(e.date, cl.date) <= LOOKBACK) : out; if (!inWin.length) return ["ineligible", "encounter-too-old"];
    const onSite = o.siteCheck ? inWin.filter((e) => SITES[e.site].registered) : inWin; if (!onSite.length) return ["ineligible", "site-not-registered"];
    const medicaid = cl.payer === "Medicaid FFS" || (o.mcoCarve && cl.payer === "Medicaid MCO");
    if (medicaid && PHARMACIES[cl.pharmacy].contract) return ["carve-out", "medicaid-carve-out"];
    return ["eligible", how];
  }
  function runEngine(o) { const seen = new Set(); return Object.fromEntries(CLAIMS.map((c) => { const [decision, reason] = decide(c, seen, o); return [c.id, { decision, reason }]; })); }
  const GOLD = runEngine(CORRECT);
  const RELEASES = {
    "Engine v1 (synthetic)": runEngine({ dedupe: "none", lookback: false, siteCheck: false, mcoCarve: false, referralVisitWith: "referrer" }),
    "Engine v2 (synthetic)": runEngine({ dedupe: "rx", lookback: true, siteCheck: false, mcoCarve: true, referralVisitWith: "prescriber" }),
  };
  const BUGS = {
    "Engine v1 (synthetic)": "Counts any past visit (no lookback), never de-duplicates feeds, treats only fee-for-service Medicaid as carved out, and accepts the unregistered site.",
    "Engine v2 (synthetic)": "Adds the lookback and Medicaid managed care rule, but de-duplicates on prescription number alone, looks for the referral visit with the outside prescriber, and still accepts the unregistered site.",
  };
  function score(rel) {
    const rows = CLAIMS.map((c) => {
      const g = GOLD[c.id], o = rel[c.id] || {}; const d = String(o.decision || "").toLowerCase().trim(), rs = String(o.reason || "").toLowerCase().trim();
      let kind = "right";
      if (d !== g.decision) {
        if (g.decision === "eligible") kind = "missed patient";
        else if (d === "eligible") kind = g.decision === "duplicate" ? "counted twice" : g.decision === "carve-out" ? "duplicate discount" : "wrongly eligible";
        else kind = "other wrong call";
      } else if (rs !== g.reason) kind = "right call, wrong reason";
      return { c, g, o, kind };
    });
    const n = (k) => rows.filter((x) => x.kind === k);
    const usd = (xs) => xs.reduce((s, x) => s + x.c.savings, 0);
    return { rows, right: rows.filter((x) => x.kind === "right" || x.kind === "right call, wrong reason").length, n, usd };
  }
  const money = (v) => "$" + v.toLocaleString("en-US");
  const PILL = { "right": "good", "right call, wrong reason": "warn", "missed patient": "bad", "counted twice": "bad", "duplicate discount": "bad", "wrongly eligible": "bad", "other wrong call": "bad" };
  const decPill = (d) => `<span class="pill ${d === "eligible" ? "good" : d === "duplicate" ? "warn" : d === "carve-out" ? "info" : "bad"}">${esc(d || "none")}</span>`;
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ah-records").innerHTML = `<p class="small"><b>Demo policy.</b> A claim is 340B eligible when (1) the same prescription and fill has not been counted already, (2) the prescriber is employed by or contracted to the covered entity, or is an outside provider the patient was referred to with the consult note returned, (3) the patient had an outpatient visit with that provider (for a referral, with the referring provider) at a registered site within ${LOOKBACK} days before the fill, and (4) it is not a Medicaid claim at a contract pharmacy, where Medicaid is carved out. The in-house pharmacy is carved in.</p>
      <div class="grid2"><div class="tablewrap"><table><tr><th>Provider</th><th>Tie</th></tr>${Object.entries(PROVIDERS).map(([k, v]) => `<tr><td class="mono">${k}</td><td class="small">${v.role} · ${esc(v.note)}</td></tr>`).join("")}</table></div>
      <div class="tablewrap"><table><tr><th>Site / pharmacy</th><th>Status</th></tr>${Object.entries(SITES).map(([k, v]) => `<tr><td class="small">${k} ${esc(v.name)}</td><td>${v.registered ? '<span class="pill good">registered</span>' : '<span class="pill bad">not registered</span>'}</td></tr>`).join("")}${Object.entries(PHARMACIES).map(([k, v]) => `<tr><td class="small">${k} ${esc(v.name)}</td><td class="small">${v.contract ? "contract, Medicaid carved out" : "in-house, Medicaid carved in"}</td></tr>`).join("")}</table></div></div>
      <div class="label" style="margin-top:12px">Visits and referrals</div><div class="tablewrap"><table><tr><th>Patient</th><th>Date</th><th>Site</th><th>Provider</th><th>Type</th></tr>${ENCOUNTERS.map((e) => `<tr><td class="mono">${e.patient}</td><td class="mono">${e.date}</td><td>${e.site}</td><td class="mono">${e.prov}</td><td>${e.type}</td></tr>`).join("")}</table></div>
      <div class="small" style="margin-top:6px">${REFERRALS.map((x) => `Referral ${x.patient}: ${x.from} to ${x.to} on ${x.date}, consult note ${x.consultReturned ? "returned" : "<b>not returned</b>"}.`).join(" ")} PT9006 has no visits at all.</div>
      <div class="small" style="margin-top:6px">Decisions: <span class="mono">eligible, ineligible, carve-out, duplicate</span>. Reason codes: <span class="mono">${Object.keys(REASONS).join(", ")}</span>.</div>`;
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const tabs = $("ah-tabs"), ta = $("ah-ta");
    const fill = () => { ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(CLAIMS.map((c) => [c.id, { decision: "", reason: "" }])) : RELEASES[cur], null, 1); };
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`; };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; fill(); drawTabs(); run(); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); } catch (e) { $("ah-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(rel), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const missed = s.n("missed patient"), twice = s.n("counted twice"), dd = s.n("duplicate discount"), wrongE = s.n("wrongly eligible"), other = s.n("other wrong call"), rsn = s.n("right call, wrong reason");
      const over = twice.concat(dd, wrongE);
      const tags = [...new Set(CLAIMS.flatMap((c) => c.tags))].map((t) => { const xs = s.rows.filter((x) => x.c.tags.includes(t)); return [t, xs.filter((x) => x.kind === "right" || x.kind === "right call, wrong reason").length, xs.length]; });
      $("ah-out").innerHTML = `${BUGS[cur] ? `<p class="small note">What this synthetic release gets wrong by design: ${esc(BUGS[cur])}</p>` : ""}<div class="grid3" style="margin-top:10px">
        <div class="card"><div class="label">Correct eligibility calls</div><div class="stat">${s.right}/${CLAIMS.length}</div><div class="note">${rsn.length} right call with the wrong reason · ${other.length} other wrong call${other.length === 1 ? "" : "s"}${base ? ` · against ${esc(names[0])}: ${s.rows.filter((x, i) => x.kind !== "right" && base.rows[i].kind === "right").length} newly broken, ${s.rows.filter((x, i) => x.kind === "right" && base.rows[i].kind !== "right").length} fixed` : ""}</div></div>
        <div class="card"><div class="label">Missed patients</div><div class="stat" style="color:${missed.length ? "var(--bad)" : "var(--good)"}">${missed.length} <small>${money(s.usd(missed))} savings lost</small></div><div class="note">Eligible claims the release did not count.</div></div>
        <div class="card"><div class="label">Counted when it should not be</div><div class="stat" style="color:${over.length ? "var(--bad)" : "var(--good)"}">${over.length} <small>${money(s.usd(over))} at risk</small></div><div class="note">${twice.length} counted twice · ${dd.length} duplicate discount · ${wrongE.length} not eligible</div></div></div>
        <div class="card" style="margin-top:14px"><div class="label">Correct calls by case type</div>${tags.map(([t, a, b]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono small">${a}/${b}</span></div><div class="bar"><span style="width:${Math.round(100 * a / b)}%;background:${a === b ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Claim</th><th>Correct call</th><th>Release</th><th>Result</th></tr>${s.rows.map((x, i) => `<tr><td><b class="mono">${x.c.id}</b> <span class="small">${x.c.patient} · ${x.c.prescriber} · ${x.c.pharmacy} · ${esc(x.c.payer)} · ${x.c.date} · ${esc(x.c.rx)}/${x.c.fill} (${x.c.feed})</span>${x.c.why ? `<div class="note small">${esc(x.c.why)}</div>` : ""}</td>
          <td>${decPill(x.g.decision)}<div class="small">${esc(REASONS[x.g.reason])}</div></td><td>${decPill(String(x.o.decision || ""))}<div class="small mono">${esc(x.o.reason || "")}</div></td>
          <td><span class="pill ${PILL[x.kind]}">${esc(x.kind)}</span>${x.kind !== "right" && x.kind !== "right call, wrong reason" ? `<div class="note small">${money(x.c.savings)}</div>` : ""}${base && x.kind !== "right" && base.rows[i].kind === "right" ? ' <span class="pill bad">newly broken</span>' : ""}</td></tr>`).join("")}</table></div>`;
    };
    $("ah-go").onclick = run; drawTabs(); fill(); run();
  });
})();
