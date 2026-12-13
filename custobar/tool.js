/* Customer profile merge checks (demo). A synthetic retailer's loyalty, till (POS) and webshop records, merged into
   profiles by a simple CDP-style rule (same lowercased email or same phone digits). A separate checker scores every
   record pair, flags likely duplicates left unmerged, merged profiles that hold conflicting people, consent that differs
   inside a profile and segment counts that duplicates distort, and writes a report per data source. Because the data is
   generated, the true person behind every record is known, so the checker itself is scored too. Every person, address,
   email (.example) and phone (555-01xx) is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const FIRST = ["Aino", "Eero", "Liisa", "Mikko", "Sanna", "Juha", "Elina", "Timo", "Kaisa", "Ville", "Noora", "Pekka", "Hanna", "Antti", "Laura", "Jari", "Emma", "Oskari", "Iida", "Leevi"];
  const PRE = ["Kal", "Rin", "Tar", "Suv", "Haap", "Orv", "Lunt", "Pihk", "Kuoh", "Ilv", "Neul", "Raut", "Varp", "Okk", "Siv", "Mell", "Jorv"], SUF = ["isto", "elmo", "asko", "elin", "aro", "ola"];
  const STREETS = ["Ruskavei", "Halmelkatu", "Sorvikuja", "Ilvetie", "Kumpratie", "Vanttikatu"], DOMAINS = ["mail.example", "posti.example", "inbox.example"];
  const SRC = { loyalty: "Loyalty / CRM", pos: "Till (POS)", web: "Webshop" };
  const pad = (n, w) => String(n).padStart(w, "0");
  const slug = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // ---------- Synthetic retailer: households, people, and their records in three systems ----------
  function makeData(seed) {
    const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)];
    let phoneN = 0, rid = 0, pidN = 0; const phone = () => `555-01${pad(phoneN++ % 100, 2)}`;
    const people = [], recs = [];
    for (let h = 0; h < 34; h++) {
      const last = PRE[h % 17] + SUF[(h % 6 + Math.floor(h / 17) * 3) % 6];
      const size = r() < 0.45 ? 1 : r() < 0.7 ? 2 : 3;
      const street = `${pick(STREETS)} ${1 + Math.floor(r() * 40)}`, postcode = "99" + (100 + Math.floor(r() * 800));
      const famEmail = size > 1 && r() < 0.5 ? `${slug(last)}.home@${pick(DOMAINS)}` : null;
      const famPhone = size > 1 && r() < 0.6 ? phone() : null;
      const firsts = [];
      for (let k = 0; k < size; k++) {
        let f; do f = pick(FIRST); while (firsts.some((x) => jw(slug(x), slug(f)) > 0.8)); firsts.push(f);
        const y = k === 2 ? 2000 + Math.floor(r() * 7) : 1952 + Math.floor(r() * 48);
        people.push({ pid: "T" + (++pidN), first: f, last, dob: `${y}-${pad(1 + Math.floor(r() * 12), 2)}-${pad(1 + Math.floor(r() * 28), 2)}`,
          email: `${slug(f)}.${slug(last)}@${pick(DOMAINS)}`, phone: phone(), street, postcode, famEmail, famPhone, k, likes: r() < 0.55 });
      }
    }
    for (const p of people) {
      let srcs = ["loyalty", "pos", "web"].filter((s) => r() < { loyalty: 0.8, pos: 0.7, web: 0.6 }[s]);
      if (!srcs.length) srcs = ["loyalty"];
      if (srcs.includes("web") && r() < 0.15) srcs.push("web"); // guest checkout next to a registered account
      srcs.forEach((src, i) => {
        const guest = src === "web" && i > 0 && srcs[i - 1] === "web";
        const [local, dom] = p.email.split("@");
        let email = p.email, ph = null, dob = null, first = p.first, postcode = p.postcode;
        if (src === "loyalty") { if (p.famEmail && p.k > 0 && r() < 0.6) email = p.famEmail; else if (r() < 0.05) email = ""; ph = r() < 0.85 ? (p.famPhone && r() < 0.5 ? p.famPhone : p.phone) : null; dob = r() < 0.9 ? p.dob : null; }
        if (src === "pos") {
          const u = r();
          if (u < 0.3) email = ""; else if (p.famEmail && u < 0.65) email = p.famEmail; else if (u < 0.72) email = ` ${local.replace(/^./, (c) => c.toUpperCase())}@${dom.toUpperCase()} `; else if (u < 0.82) email = local.replace(/(.)(.)(.*)$/, "$2$1$3") + "@" + dom;
          if (r() < 0.55) { const d = (p.famPhone && r() < 0.5 ? p.famPhone : p.phone).replace(/\D/g, ""); ph = r() < 0.5 ? `${d.slice(0, 3)} ${d.slice(3)}` : d; }
          dob = r() < 0.15 ? p.dob : null;
          const v = r(); if (v < 0.15) first = p.first[0] + "."; else if (v < 0.23) first = p.first.slice(0, 1) + p.first[2] + p.first[1] + p.first.slice(3);
        }
        if (src === "web") {
          if (guest) email = local.slice(0, -1) + local.slice(-1).repeat(2) + "@" + dom; else if (r() < 0.2) email = `${local}+shop@${dom}`;
          ph = r() < 0.7 ? p.phone : null; dob = r() < 0.35 ? p.dob : null; if (r() < 0.1) postcode = "99" + (100 + Math.floor(r() * 800)); // still on an old address
        }
        recs.push({ rid: `${src.toUpperCase().slice(0, 3)}-9${pad(++rid, 4)}`, src, first, last: p.last, email, phone: ph, dob, postcode, optin: r() < 0.2 ? !p.likes : p.likes, // a different checkbox default per channel flips some records
          optinDays: Math.floor(r() * 700), lastBuy: src === "loyalty" ? null : 1 + Math.floor(r() * 400), pid: p.pid });
      });
    }
    return { people, recs };
  }

  // ---------- String helpers ----------
  function jw(a, b) {
    if (a === b) return 1; if (!a || !b) return 0;
    const m = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1), fa = Array(a.length).fill(false), fb = Array(b.length).fill(false); let match = 0;
    for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - m); j < Math.min(b.length, i + m + 1); j++) if (!fb[j] && a[i] === b[j]) { fa[i] = fb[j] = true; match++; break; }
    if (!match) return 0; let t = 0, k = 0;
    for (let i = 0; i < a.length; i++) if (fa[i]) { while (!fb[k]) k++; if (a[i] !== b[k]) t++; k++; }
    const j = (match / a.length + match / b.length + (match - t / 2) / match) / 3; let l = 0; while (l < 4 && a[l] === b[l]) l++;
    return j + l * 0.1 * (1 - j);
  }
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  const digits = (p) => String(p || "").replace(/\D/g, "");
  const normName = (s) => slug(s || "").replace(/[^a-z]/g, "");
  const normEmail = (e) => { const s = String(e || "").trim().toLowerCase(); if (!s.includes("@")) return ""; const [l, d] = s.split("@"); return l.replace(/\+.*$/, "") + "@" + d; };
  function uf(n) { const p = [...Array(n).keys()]; const f = (x) => (p[x] === x ? x : (p[x] = f(p[x]))); return { f, u: (a, b) => { p[f(a)] = f(b); } }; }
  const groups = (n, find) => { const g = {}; for (let i = 0; i < n; i++) (g[find(i)] = g[find(i)] || []).push(i); return Object.values(g); };

  // ---------- The CDP being checked: merge on the same lowercased email or the same phone digits ----------
  function cdpMerge(recs) {
    const U = uf(recs.length), seen = {};
    recs.forEach((x, i) => { for (const key of [x.email.trim() ? "e:" + x.email.trim().toLowerCase() : "", digits(x.phone) ? "p:" + digits(x.phone) : ""]) if (key) { if (seen[key] !== undefined) U.u(i, seen[key]); else seen[key] = i; } });
    const gs = groups(recs.length, U.f).sort((a, b) => a[0] - b[0]);
    gs.forEach((g, n) => g.forEach((i) => (recs[i].profile = "CP-9" + pad(n + 1, 3))));
    return gs;
  }

  // ---------- The checker ----------
  function pairScore(a, b) {
    const why = []; let s = 0;
    const fa = normName(a.first), fb = normName(b.first), sameLast = jw(normName(a.last), normName(b.last)) >= 0.92;
    const initial = (fa.length === 1 || fb.length === 1) && fa[0] === fb[0];
    if (sameLast && jw(fa, fb) >= 0.9) { s += 0.35; why.push("same name"); } else if (sameLast && initial) { s += 0.2; why.push("same surname and initial"); }
    if (a.dob && b.dob) { if (a.dob === b.dob) { s += 0.3; why.push("same birth date"); } else { s -= 0.4; why.push("different birth dates"); } }
    const ea = normEmail(a.email), eb = normEmail(b.email);
    if (ea && ea === eb) { s += 0.3; why.push(a.email === b.email ? "same email" : "same email once case, spaces and +tags are removed"); }
    else if (ea && eb && ea.split("@")[1] === eb.split("@")[1] && lev(ea, eb) <= 2) { s += 0.2; why.push("emails one typo apart"); }
    if (digits(a.phone) && digits(a.phone) === digits(b.phone)) { s += 0.15; why.push("same phone digits"); }
    if (a.postcode === b.postcode) { s += 0.1; why.push("same postcode"); }
    return { s: Math.round(s * 100) / 100, why };
  }
  function conflicts(a, b) {
    const out = [], fa = normName(a.first), fb = normName(b.first), initial = (fa.length === 1 || fb.length === 1) && fa[0] === fb[0];
    if (a.dob && b.dob && a.dob !== b.dob) out.push("birth date");
    if (!initial && jw(fa, fb) < 0.85) out.push("first name");
    if (a.postcode !== b.postcode) out.push("address");
    return out;
  }
  const latestOptin = (rs) => rs.slice().sort((a, b) => a.optinDays - b.optinDays)[0].optin;
  const segs = (clusters) => ({
    active: clusters.filter((c) => c.some((x) => x.lastBuy !== null && x.lastBuy <= 90)).length,
    omni: clusters.filter((c) => c.some((x) => x.src === "pos" && x.lastBuy <= 365) && c.some((x) => x.src === "web" && x.lastBuy <= 365)).length,
    mkt: clusters.filter((c) => latestOptin(c)).length,
    n: clusters.length,
  });

  function check(D, thr) {
    const R = D.recs, byProf = {};
    R.forEach((x) => (byProf[x.profile] = byProf[x.profile] || []).push(x));
    const profs = Object.keys(byProf);
    // 1. likely duplicates the CDP did not merge (best record pair between two profiles)
    const best = {}, U = uf(R.length);
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const sc = pairScore(R[i], R[j]); if (sc.s >= thr) U.u(i, j);
      if (R[i].profile === R[j].profile) continue;
      const key = [R[i].profile, R[j].profile].sort().join("|");
      if (!best[key] || sc.s > best[key].s) best[key] = { ...sc, a: R[i], b: R[j], key };
    }
    const dups = Object.values(best).filter((x) => x.s >= thr).sort((x, y) => y.s - x.s);
    // 2. merged profiles that hold records that disagree on birth date, first name or address
    const merges = [];
    for (const p of profs) {
      const rs = byProf[p]; if (rs.length < 2) continue; const found = new Set(), pairs = [];
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const c = conflicts(rs[i], rs[j]); if (c.length) { c.forEach((x) => found.add(x)); pairs.push([rs[i], rs[j], c]); } }
      if (found.size) merges.push({ profile: p, rs, what: [...found], likely: found.has("birth date") || found.has("first name"), pairs });
    }
    // 3. consent that differs between records merged into one profile
    const consent = profs.filter((p) => new Set(byProf[p].map((x) => x.optin)).size > 1).map((p) => { const rs = byProf[p], last = rs.slice().sort((a, b) => a.optinDays - b.optinDays)[0]; return { profile: p, rs, last }; });
    // 4. segments: CDP profiles vs the checker's own re-clustering vs the truth known from the generator
    const asRecs = (gs) => gs.map((g) => g.map((i) => R[i]));
    const truthG = {}; R.forEach((x) => (truthG[x.pid] = truthG[x.pid] || []).push(x));
    const seg = { cdp: segs(profs.map((p) => byProf[p])), checker: segs(asRecs(groups(R.length, U.f))), truth: segs(Object.values(truthG)) };
    // 5. score the checker against the truth
    const multi = (rs) => new Set(rs.map((x) => x.pid)).size > 1;
    const truePairs = new Set(); for (const p of Object.values(truthG)) { const ps = [...new Set(p.map((x) => x.profile))].sort(); for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) truePairs.add(ps[i] + "|" + ps[j]); }
    const dupHit = dups.filter((d) => truePairs.has(d.key)).length;
    const wrongTrue = profs.filter((p) => multi(byProf[p])).length, likely = merges.filter((m) => m.likely), mergeHit = likely.filter((m) => multi(m.rs)).length;
    return { byProf, profs, dups, merges, consent, seg, eval: { dupFlag: dups.length, dupHit, dupTrue: truePairs.size, mergeFlag: likely.length, mergeHit, mergeTrue: wrongTrue } };
  }

  // ---------- Rendering ----------
  const recLine = (x) => `<tr><td class="mono small">${esc(x.rid)}</td><td>${SRC[x.src]}</td><td>${esc(x.first)} ${esc(x.last)}</td><td class="mono small">${x.email.trim() ? esc(JSON.stringify(x.email)) : '<span class="note">none</span>'}</td><td class="mono small">${esc(x.phone || "")}</td><td class="mono small">${esc(x.dob || "")}</td><td class="mono small">${x.postcode}</td><td>${x.optin ? '<span class="pill good">opt-in</span>' : '<span class="pill warn">no</span>'} <span class="note">${x.optinDays} d ago</span></td></tr>`;
  const recTable = (rs) => `<div class="tablewrap" style="margin-top:6px"><table><tr><th>Record</th><th>Source</th><th>Name</th><th>Email</th><th>Phone</th><th>Born</th><th>Postcode</th><th>Email consent</th></tr>${rs.map(recLine).join("")}</table></div>`;
  function perSource(D, C) {
    const inDup = new Set(C.dups.flatMap((d) => [d.a.rid, d.b.rid])), inMerge = new Set(C.merges.filter((m) => m.likely).flatMap((m) => m.rs.map((x) => x.rid))), inCons = new Set(C.consent.flatMap((c) => c.rs.map((x) => x.rid)));
    return Object.keys(SRC).map((s) => {
      const rs = D.recs.filter((x) => x.src === s), n = (f) => rs.filter(f).length;
      return { s, n: rs.length, noEmail: n((x) => !x.email.trim()), dirty: n((x) => x.email.trim() && x.email !== x.email.trim().toLowerCase() || /\+/.test(x.email)), noDob: n((x) => !x.dob), noPhone: n((x) => !x.phone),
        dup: n((x) => inDup.has(x.rid)), merge: n((x) => inMerge.has(x.rid)), cons: n((x) => inCons.has(x.rid)) };
    });
  }
  let D, C, ROWS = [];
  function render() {
    const $ = (id) => document.getElementById(id), thr = +$("cb-thr").value; $("cb-thr-v").textContent = thr.toFixed(2);
    C = check(D, thr); const E = C.eval, S = C.seg, P = perSource(D, C), pc = (a, b) => (b ? Math.round((100 * a) / b) : 0);
    $("cb-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Input</div><div class="stat">${D.recs.length} <small>records</small></div><div class="note">${D.people.length} real people (known because the data is generated) merged by the CDP rule into ${C.profs.length} profiles</div></div>
      <div class="card"><div class="label">Flags at score ≥ ${thr.toFixed(2)}</div><div class="small"><b>${C.dups.length}</b> likely duplicates left unmerged<br><b>${C.merges.filter((m) => m.likely).length}</b> merges that look wrong (+${C.merges.filter((m) => !m.likely).length} with only an address difference)<br><b>${C.consent.length}</b> profiles whose records disagree on consent</div></div>
      <div class="card"><div class="label">Checker against the truth</div><div class="small">Duplicates: ${E.dupHit} of ${E.dupFlag} flags real (precision ${pc(E.dupHit, E.dupFlag)}%), ${E.dupHit} of ${E.dupTrue} found (recall ${pc(E.dupHit, E.dupTrue)}%)<br>Wrong merges: ${E.mergeHit} of ${E.mergeFlag} flags real (${pc(E.mergeHit, E.mergeFlag)}%), ${E.mergeHit} of ${E.mergeTrue} found (${pc(E.mergeHit, E.mergeTrue)}%)</div></div></div>`;
    const segRow = (label, k, note) => { const d = S.cdp[k] - S.truth[k]; return `<tr><td><b>${label}</b><div class="note">${note}</div></td><td class="mono">${S.cdp[k]}</td><td class="mono">${S.checker[k]}</td><td class="mono">${S.truth[k]}</td><td>${d ? `<span class="pill ${d > 0 ? "bad" : "warn"}">${d > 0 ? "+" : ""}${d} (${d > 0 ? "+" : ""}${pc(d, S.truth[k])}%)</span>` : '<span class="pill good">exact</span>'}</td></tr>`; };
    $("cb-seg").innerHTML = `<div class="tablewrap"><table><tr><th>Segment</th><th>CDP profiles</th><th>Checker's re-clustering</th><th>Real people</th><th>CDP error</th></tr>
      ${segRow("All customers", "n", "one profile should be one person")}${segRow("Bought in the last 90 days", "active", "duplicates count the same buyer twice")}${segRow("Bought in store and online (last 12 months)", "omni", "a split profile looks like two single-channel shoppers")}${segRow("Email-marketable (latest consent is yes)", "mkt", "the newest consent record decides")}</table></div>`;
    $("cb-src").innerHTML = `<div class="tablewrap"><table><tr><th>Source</th><th>Records</th><th>No email</th><th>Email needs cleaning</th><th>No birth date</th><th>In an unmerged duplicate</th><th>In a suspect merge</th><th>In a consent conflict</th></tr>${P.map((p) => `<tr><td><b>${SRC[p.s]}</b></td><td class="mono">${p.n}</td><td class="mono">${p.noEmail} (${pc(p.noEmail, p.n)}%)</td><td class="mono">${p.dirty}</td><td class="mono">${p.noDob}</td><td class="mono">${p.dup}</td><td class="mono">${p.merge}</td><td class="mono">${p.cons}</td></tr>`).join("")}</table></div>
      <ul class="small" style="margin:10px 0 0">${P.map((p) => `<li><b>${SRC[p.s]}:</b> ${p.noEmail ? `${pc(p.noEmail, p.n)}% of records have no email, so these join a profile only through phone or name. ` : ""}${p.dirty ? `${p.dirty} emails carry capitals, spaces or a +tag; clean them before matching. ` : ""}${p.dup ? `${p.dup} records sit in a duplicate the merge missed. ` : ""}${p.merge ? `${p.merge} records sit in a profile that mixes people; check shared family emails and phones. ` : ""}${p.cons ? `${p.cons} records disagree with another record in their profile on email consent.` : ""}</li>`).join("")}</ul>`;
    ROWS = [];
    const dupHtml = C.dups.map((d) => { ROWS.push(["unmerged duplicate", d.a.profile + " + " + d.b.profile, d.a.rid + " " + d.b.rid, d.a.src + "/" + d.b.src, `score ${d.s}: ${d.why.join(", ")}`]);
      return `<div class="case"><div class="meta">${d.a.profile} and ${d.b.profile} · score ${d.s} ${d.a.pid === d.b.pid ? '<span class="pill good">same person</span>' : '<span class="pill bad">different people</span>'}</div><div class="small">${esc(d.why.join(", "))}</div>${recTable([d.a, d.b])}</div>`; }).join("");
    const mergeHtml = C.merges.map((m) => { ROWS.push([m.likely ? "suspect merge" : "address differs", m.profile, m.rs.map((x) => x.rid).join(" "), [...new Set(m.rs.map((x) => x.src))].join("/"), "differs on " + m.what.join(", ")]);
      const people = new Set(m.rs.map((x) => x.pid)).size;
      return `<div class="case${m.likely ? " fail" : ""}"><div class="meta">${m.profile} · ${m.rs.length} records · differs on ${m.what.join(", ")} ${people > 1 ? `<span class="pill bad">really ${people} people</span>` : '<span class="pill good">really one person</span>'}</div>${recTable(m.rs)}</div>`; }).join("");
    const consHtml = C.consent.map((c) => { ROWS.push(["consent conflict", c.profile, c.rs.map((x) => x.rid).join(" "), [...new Set(c.rs.map((x) => x.src))].join("/"), `latest is ${c.last.optin ? "opt-in" : "no"} from ${c.last.src}, ${c.last.optinDays} days ago`]);
      return `<div class="case"><div class="meta">${c.profile} · newest record (${SRC[c.last.src]}, ${c.last.optinDays} days ago) says ${c.last.optin ? "opt-in" : "no"}</div>${recTable(c.rs)}</div>`; }).join("");
    $("cb-find").innerHTML = `<details open><summary>Likely duplicates left unmerged (${C.dups.length})</summary>${dupHtml || '<p class="note">None at this threshold.</p>'}</details>
      <details style="margin-top:10px"><summary>Merged profiles with conflicting records (${C.merges.length})</summary>${mergeHtml || '<p class="note">None.</p>'}</details>
      <details style="margin-top:10px"><summary>Consent that differs inside a profile (${C.consent.length})</summary>${consHtml || '<p class="note">None.</p>'}</details>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    D = makeData(19); cdpMerge(D.recs);
    const $ = (id) => document.getElementById(id);
    $("cb-thr").oninput = render;
    $("cb-csv").onclick = () => { const q = (v) => `"${String(v).replace(/"/g, '""')}"`; const t = [["finding", "profiles", "records", "sources", "detail"].join(",")].concat(ROWS.map((r) => r.map(q).join(","))).join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "text/csv" })); a.download = "custobar-merge-checks.csv"; a.click(); };
    render();
  });
})();
