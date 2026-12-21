/* CRM deduplication and merge decision test set (demo). A small invented CRM export (contacts and company records)
   with hard cases planted on purpose: two people at one company with the same initials, a contact who changed email
   after a job move, a company name with and without its legal suffix, a shared household phone, one phone number
   written for two countries, and plain duplicates that should merge simply. Every pair is marked by hand with merge
   or keep apart and the field that decides it, plus the merged record a reviewer should end up with. Each matcher
   release is a set of behaviours that compares every pair in the export, clusters the matches and builds a merged
   record; the scorer reports wrong merges, missed duplicates and lost field values. Every person, company, email and
   phone number here is invented: emails use example.com, sites use .example, phones use fictional ranges.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const show = (v) => (v === "" || v === null || v === undefined ? "(no value)" : String(v));

  const CF = ["first", "last", "email", "phone", "company", "title", "street", "city", "country", "updated"];
  const AF = ["name", "website", "city", "industry", "employees", "updated"];
  const con = (id, cs, a) => { const r = { id, cs, type: "contact" }; CF.forEach((f, i) => (r[f] = a[i])); return r; };
  const acc = (id, cs, a) => { const r = { id, cs, type: "company" }; AF.forEach((f, i) => (r[f] = a[i])); return r; };
  // The invented export. Phones are in the US 555-01xx and UK 020 7946 0xxx fictional ranges.
  const RECORDS = [
    con("C-9101", "K01", ["sefa", "ombury", "SEFA.OMBURY@EXAMPLE.COM", "+1 202 555 0110", "Tollgrave Media", "", "18 Wren Court", "Kellford", "US", "2026-03-11"]),
    con("C-9102", "K01", ["Sefa", "Ombury", "sefa.ombury@example.com", "", "Tollgrave Media", "Finance Manager", "18 Wren Court", "Kellford", "US", "2026-10-02"]),
    con("C-9103", "K02", ["Will", "Arden", "will.arden@example.com", "", "Fenstock Supply", "Ops Lead", "4 Pike Lane", "Marrowby", "US", "2026-02-14"]),
    con("C-9104", "K02", ["William", "Arden", "will.arden@example.com", "+1 202 555 0127", "Fenstock Supply", "", "4 Pike Lane", "Marrowby", "US", "2026-09-30"]),
    con("C-9105", "K03", ["J.", "Korrow", "", "(202) 555-0138", "Vantry Labs", "", "", "Kellford", "US", "2026-05-20"]),
    con("C-9106", "K03", ["Jessa", "Korrow", "jessa.korrow@example.com", "202-555-0138", "Vantry Labs", "Data Analyst", "61 Mill Street", "Kellford", "US", "2026-08-08"]),
    con("C-9107", "K04", ["Mara", "Velk", "mara.velk@example.com", "+44 20 7946 0142", "Brindlecove Ltd", "Head of Sales", "77 Quarry Road", "Lenbury", "GB", "2026-06-01"]),
    con("C-9108", "K04", ["Milo", "Velk", "milo.velk@example.com", "+44 20 7946 0156", "Brindlecove Ltd", "Sales Engineer", "77 Quarry Road", "Lenbury", "GB", "2026-09-12"]),
    con("C-9109", "K05", ["Tavi", "Rennick", "trennick@example.com", "+1 202 555 0161", "Corbel Analytics", "Analyst", "9 Fen Street", "Kellford", "US", "2025-11-04"]),
    con("C-9110", "K05", ["Tavi", "Rennick", "tavi.rennick@example.com", "+1 202 555 0161", "Lisswood Freight", "Senior Analyst", "120 Dock Row", "Marrowby", "US", "2026-10-19"]),
    con("C-9111", "K06", ["Orla", "Penhallow", "orla.p@example.com", "020 7946 0412", "Saltmere Studio", "Designer", "3 Larch Mews", "Lenbury", "GB", "2026-04-22"]),
    con("C-9112", "K06", ["Bram", "Penhallow", "bram.penhallow@example.com", "020 7946 0412", "Corran Bikes", "Owner", "3 Larch Mews", "Lenbury", "GB", "2026-07-30"]),
    con("C-9113", "K07", ["Ines", "Drummore", "ines.drummore@example.com", "+44 20 7946 0321", "Hollin Yard", "Buyer", "12 Kiln Walk", "Lenbury", "GB", "2026-01-12"]),
    con("C-9114", "K07", ["Ines", "Drummore", "", "020 7946 0321", "", "", "", "Lenbury", "GB", "2026-06-03"]),
    con("C-9115", "K07", ["Ines", "Drummore", "idrummore@example.com", "0044 20 7946 0321", "", "Procurement Lead", "", "Lenbury", "GB", "2026-11-21"]),
    con("C-9116", "K08", ["Rafe", "Calloway", "rafe.calloway@example.com", "(202) 555-0175", "Duneline Outdoor", "Store Manager", "30 Birch Avenue", "Marrowby", "US", "2026-04-09"]),
    con("C-9117", "K08", ["Rafe", "Calloway", "r.calloway@example.com", "001 202 555 0175", "", "", "", "Marrowby", "US", "2026-07-15"]),
    con("C-9118", "K11", ["Dara", "Whitcombe", "dara.whitcombe@example.com", "+1 202 555 0183", "Pinecall Tools", "Engineer", "5 Ash Row", "Kellford", "US", "2026-05-05"]),
    con("C-9119", "K11", ["Dara", "Whitcombe", "dwhitcombe@example.com", "+44 20 7946 0583", "Ostrey & Vale", "Partner", "40 Tern Street", "Lenbury", "GB", "2026-08-17"]),
    acc("A-9201", "K09", ["Harrowgate Tooling Ltd", "harrowgate-tooling.example", "Kellford", "Manufacturing", 140, "2026-02-02"]),
    acc("A-9202", "K09", ["Harrowgate Tooling Limited", "harrowgate-tooling.example", "Kellford", "", 152, "2026-09-14"]),
    acc("A-9203", "K10", ["Quenby Holdings", "quenby.example", "Lenbury", "Investment", 60, "2026-03-19"]),
    acc("A-9204", "K10", ["Quenby Holdings Partners", "quenbypartners.example", "Lenbury", "Investment", 12, "2026-06-28"]),
    acc("A-9205", "K12", ["Pellow & Finch", "pellowfinch.example", "Marrowby", "Retail", 35, "2026-03-03"]),
    acc("A-9206", "K12", ["Pellow & Finch Inc.", "pellowfinch.example", "Marrowby", "Retail", 38, "2026-08-21"]),
  ];
  const byId = Object.fromEntries(RECORDS.map((r) => [r.id, r]));
  // Hand-set marks: the right clusters and the field that decides each case.
  const CASES = [
    { id: "K01", trap: "plain duplicate", gold: [["C-9101", "C-9102"]], decide: "email (same address, different case)", note: "The older record has the phone; the newer one has the title. The merged record should keep both." },
    { id: "K02", trap: "nickname", gold: [["C-9103", "C-9104"]], decide: "email", note: "Will and William, same email." },
    { id: "K03", trap: "initial only", gold: [["C-9105", "C-9106"]], decide: "phone", note: "An event badge scan with only an initial, and the same phone written another way." },
    { id: "K04", trap: "same initials, one company", gold: [["C-9107"], ["C-9108"]], decide: "first name", note: "Two people at the same company and street with the same initials, M. Velk." },
    { id: "K05", trap: "job move", gold: [["C-9109", "C-9110"]], decide: "phone", note: "Same person after a job move: new company and new email, same mobile. The merged record should carry the new job." },
    { id: "K06", trap: "shared household phone", gold: [["C-9111"], ["C-9112"]], decide: "first name", note: "Two people at one address sharing a landline." },
    { id: "K07", trap: "phone in two country formats", gold: [["C-9113", "C-9114", "C-9115"]], decide: "phone", note: "One UK number written as +44, with the trunk 0, and with the 00 prefix." },
    { id: "K08", trap: "phone in two country formats", gold: [["C-9116", "C-9117"]], decide: "phone", note: "One US number, the second copy typed by a UK office with the 001 prefix." },
    { id: "K09", trap: "legal suffix", gold: [["A-9201", "A-9202"]], decide: "website", note: "Ltd and Limited are the same legal suffix." },
    { id: "K10", trap: "close company names", gold: [["A-9203"], ["A-9204"]], decide: "website", note: "A firm and a separate partnership with a longer name in the same town." },
    { id: "K11", trap: "same name, different people", gold: [["C-9118"], ["C-9119"]], decide: "second fields (none agree)", note: "A matching name on its own is not enough." },
    { id: "K12", trap: "legal suffix", gold: [["A-9205", "A-9206"]], decide: "website", note: "With and without Inc." },
  ];

  // ---- the matcher ----
  const NICK = { will: "william", bill: "william", rob: "robert", bob: "robert", kate: "katherine", tom: "thomas" };
  const nm = (s) => String(s || "").toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
  const canon = (f) => NICK[f] || f;
  const em = (s) => String(s || "").trim().toLowerCase();
  function nameMatch(a, b, mode) {
    const fa = nm(a.first), fb = nm(b.first), la = nm(a.last), lb = nm(b.last);
    if (!la || la !== lb) return false;
    if (mode === "exact") return fa === fb;
    if (mode === "initials") return fa[0] === fb[0];
    if (canon(fa) === canon(fb)) return true;
    return (fa.length === 1 && fb[0] === fa) || (fb.length === 1 && fa[0] === fb);
  }
  function phoneKey(p, country, mode) {
    const s = String(p || "").trim(), d = s.replace(/\D/g, "");
    if (!d) return "";
    if (mode === "digits") return d;
    if (s[0] === "+") return "+" + d;
    if (d.startsWith("00")) return "+" + d.slice(2);
    if (country === "GB" && d[0] === "0") return "+44" + d.slice(1);
    if (country === "US" && d.length === 10) return "+1" + d;
    if (country === "US" && d.length === 11 && d[0] === "1") return "+" + d;
    return d;
  }
  const LEGAL = ["ltd", "limited", "inc", "llc", "gmbh", "plc"], LOOSE = ["partners", "holdings", "group"];
  function coKey(s, mode) {
    let t = nm(String(s || "").replace(/,/g, " ")).split(" ").filter(Boolean);
    if (mode === "exact") return t.join(" ");
    const drop = mode === "loose" ? LEGAL.concat(LOOSE) : LEGAL;
    while (t.length > 1 && drop.includes(t[t.length - 1])) t = t.slice(0, -1);
    return t.join(" ");
  }
  // Decide one pair. Returns null (keep apart) or the list of fields that made the merge.
  function decide(a, b, cfg) {
    if (a.type !== b.type) return null;
    if (a.type === "company") {
      if (coKey(a.name, cfg.company) !== coKey(b.name, cfg.company)) return null;
      const why = ["name"]; if (a.website && a.website === b.website) why.push("website"); if (a.city && a.city === b.city) why.push("city");
      return why.length > 1 ? why : null;
    }
    const pa = phoneKey(a.phone, a.country, cfg.phone), pb = phoneKey(b.phone, b.country, cfg.phone);
    const second = [];
    if (a.email && em(a.email) === em(b.email)) second.push("email");
    if (pa && pa === pb) second.push("phone");
    if (a.company && coKey(a.company, cfg.company) === coKey(b.company, cfg.company)) second.push("company");
    if (a.street && nm(a.street) === nm(b.street)) second.push("street");
    if (nameMatch(a, b, cfg.name)) return second.length ? ["name"].concat(second) : null;
    if (cfg.household === "loose" && nm(a.last) === nm(b.last) && pa && pa === pb) return ["last name", "phone"];
    return null;
  }
  function fieldsOf(r) { return r.type === "contact" ? CF : AF; }
  function survivor(ids, mode) {
    const rs = ids.map((i) => byId[i]).sort((x, y) => (x.updated < y.updated ? -1 : x.updated > y.updated ? 1 : 0));
    const out = {}, fs = fieldsOf(rs[0]);
    if (mode === "newest" || mode === "oldest") { const w = mode === "newest" ? rs[rs.length - 1] : rs[0]; fs.forEach((f) => (out[f] = w[f])); return out; }
    fs.forEach((f) => { out[f] = ""; for (let i = rs.length - 1; i >= 0; i--) if (rs[i][f] !== "" && rs[i][f] !== undefined) { out[f] = rs[i][f]; break; } });
    return out;
  }
  function runMatcher(cfg) {
    const parent = {}; RECORDS.forEach((r) => (parent[r.id] = r.id));
    const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    const pairs = {};
    for (let i = 0; i < RECORDS.length; i++) for (let j = i + 1; j < RECORDS.length; j++) {
      const a = RECORDS[i], b = RECORDS[j], why = decide(a, b, cfg);
      pairs[a.id + "|" + b.id] = why;
      if (why) parent[find(a.id)] = find(b.id);
    }
    const cl = {}; RECORDS.forEach((r) => { const k = find(r.id); (cl[k] = cl[k] || []).push(r.id); });
    const clusterOf = {}; Object.values(cl).forEach((c) => c.forEach((id) => (clusterOf[id] = c)));
    return { pairs, clusterOf, clusters: Object.values(cl) };
  }
  const pk = (a, b) => (RECORDS.findIndex((r) => r.id === a) < RECORDS.findIndex((r) => r.id === b) ? a + "|" + b : b + "|" + a);
  function scoreAll(cfg) {
    const run = runMatcher(cfg);
    const res = CASES.map((C) => {
      const ids = C.gold.flat(), goldOf = {}; C.gold.forEach((g) => g.forEach((id) => (goldOf[id] = g)));
      const pairs = [];
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i], b = ids[j], gm = goldOf[a] === goldOf[b], rm = run.clusterOf[a].includes(b);
        pairs.push({ a, b, gold: gm, got: rm, why: run.pairs[pk(a, b)] });
      }
      const wrong = pairs.filter((p) => !p.gold && p.got).length, missed = pairs.filter((p) => p.gold && !p.got).length;
      const outside = ids.filter((id) => run.clusterOf[id].some((o) => !ids.includes(o))).length;
      let lost = 0; const merged = [];
      C.gold.filter((g) => g.length > 1).forEach((g) => {
        const c = run.clusterOf[g[0]], exact = c.length === g.length && g.every((id) => c.includes(id));
        if (!exact) return;
        const want = survivor(g, "fill"), got = survivor(g, cfg.survivor), bad = fieldsOf(byId[g[0]]).filter((f) => f !== "updated" && String(want[f]) !== String(got[f]));
        lost += bad.length; merged.push({ g, want, got, bad });
      });
      return { C, pairs, wrong, missed, outside, lost, merged, ok: !wrong && !missed && !outside && !lost };
    });
    const sum = (k) => res.reduce((s, x) => s + x[k], 0);
    return { res, wrong: sum("wrong"), missed: sum("missed"), lost: sum("lost"), outside: sum("outside"), passed: res.filter((x) => x.ok).length };
  }

  const OPTIONS = {
    name: [["exact", "names must match exactly"], ["nick", "nicknames and a lone initial match"], ["initials", "first initial and last name"]],
    phone: [["digits", "compare digits only"], ["e164", "read each number with its record's country"]],
    company: [["exact", "company names must match exactly"], ["legal", "ignore legal suffixes (Ltd, Limited, Inc, LLC)"], ["loose", "also ignore Partners, Holdings, Group"]],
    household: [["loose", "same phone and last name is enough"], ["strict", "same phone still needs a matching name"]],
    survivor: [["newest", "keep the newest record whole"], ["oldest", "keep the oldest record whole"], ["fill", "newest non-empty value per field"]],
  };
  const LABEL = { name: "Names", phone: "Phone numbers", company: "Company names", household: "Shared phones", survivor: "Merged record" };
  const VERSIONS = {
    "Matcher v1": { name: "exact", phone: "digits", company: "exact", household: "loose", survivor: "newest" },
    "Matcher v2": { name: "initials", phone: "e164", company: "loose", household: "strict", survivor: "fill" },
  };
  let ver = "Matcher v1", onlyBad = false; const custom = Object.assign({}, VERSIONS["Matcher v2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);

  function recTable(ids, wantRow, gotRow, bad) {
    const fs = fieldsOf(byId[ids[0]]);
    const head = `<tr><th>id</th>${fs.map((f) => `<th>${f}</th>`).join("")}</tr>`;
    const rows = ids.map((id) => `<tr><td class="mono">${id}</td>${fs.map((f) => `<td>${esc(show(byId[id][f]))}</td>`).join("")}</tr>`).join("");
    const extra = wantRow ? `<tr><td><b>merged</b></td>${fs.map((f) => `<td>${bad.includes(f) ? `<span class="diff-del">${esc(show(gotRow[f]))}</span> <span class="diff-add">${esc(show(wantRow[f]))}</span>` : `<b>${esc(show(gotRow[f]))}</b>`}</td>`).join("")}</tr>` : "";
    return `<div class="tablewrap"><table>${head}${rows}${extra}</table></div>`;
  }
  function render() {
    $("csq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("csq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Matcher v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("csq-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong merge" : "wrong merges", A.wrong) + stat(A.missed, A.missed === 1 ? "missed duplicate" : "missed duplicates", A.missed)
      + stat(A.lost, A.lost === 1 ? "lost field value" : "lost field values", A.lost)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">cases decided and merged right</div></div>`;
    if (ver === "Matcher v1") $("csq-reg").textContent = "Matcher v1 is the baseline. Every pair in the export is compared, so a wrong match across two cases would show up too" + (A.outside ? "." : " (there are none).");
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("csq-reg").innerHTML = `Against Matcher v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.${A.outside ? ` ${A.outside} records were merged with a record from another case.` : ""}`;
    }
    const traps = [...new Set(CASES.map((C) => C.trap))];
    $("csq-traps").innerHTML = `<div class="label">Cases right, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const cfg = cfgOf(ver);
    $("csq-rules").innerHTML = `<div class="label">What ${esc(ver)} does</div><ul class="small" style="margin:0;padding-left:18px">${Object.keys(OPTIONS).map((k) => `<li>${LABEL[k]}: ${esc(OPTIONS[k].find((o) => o[0] === cfg[k])[1])}</li>`).join("")}<li>A contact pair merges only when the names match and at least one of email, phone, company or street agrees; a company pair needs the name plus website or town.</li></ul>`;
    $("csq-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, goldTxt = C.gold.length === 1 ? "merge" : "keep apart";
      const pills = [x.ok ? '<span class="pill good">right</span>' : "", x.wrong ? `<span class="pill bad">${x.wrong} wrong merge${x.wrong > 1 ? "s" : ""}</span>` : "", x.missed ? `<span class="pill bad">${x.missed} missed</span>` : "", x.lost ? `<span class="pill warn">${x.lost} lost value${x.lost > 1 ? "s" : ""}</span>` : "", x.outside ? '<span class="pill bad">merged across cases</span>' : ""].join(" ");
      const prs = x.pairs.map((p) => `<div class="small"><span class="mono">${p.a} + ${p.b}</span>: marked <b>${p.gold ? "merge" : "keep apart"}</b>, ${esc(ver)} ${p.got ? "merged" : "kept apart"}${p.why ? ` (agreed on ${p.why.join(", ")})` : ""} ${p.gold === p.got ? '<span class="pill good">ok</span>' : `<span class="pill bad">${p.got ? "wrong merge" : "missed duplicate"}</span>`}</div>`).join("");
      const m = x.merged[0];
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · marked ${goldTxt} · deciding field: ${esc(C.decide)}</b><span><span class="pill info">${C.trap}</span> ${pills}</span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(C.note)}</div>${prs}<div style="margin-top:8px">${recTable(C.gold.flat(), m && m.want, m && m.got, m ? m.bad : [])}</div></div>`;
    }).join("") || '<p class="note">Every case is decided and merged right by this release.</p>';
  }
  function renderStatic() {
    $("csq-custom").innerHTML = `<div class="label">Build your own matcher release (starts from Matcher v2)</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="csq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("csq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("csq-filter").onchange = () => { onlyBad = $("csq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("csq-c-" + k).onchange = () => { custom[k] = $("csq-c-" + k).value; render(); }));
    render();
  });
})();
