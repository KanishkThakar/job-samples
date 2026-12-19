/* AML screening test set (demo). Twelve synthetic client files for a law firm's case opening and a fiduciary's new
   mandate, a synthetic watchlist, a hand label for each file (clear, refer or reject, with the evidence it rests on),
   a reference screener that works every file out step by step, and a scorer for any agent version's proposals.
   Every person, company, register number and watchlist entry is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const REVIEW_DATE = "2026-12-15";
  const BO_LIMIT = 25; // per cent of effective ownership that makes a natural person a beneficial owner in this demo

  // Synthetic watchlist. Names are coinages; "XQ" is a made-up state.
  const WATCH = [
    { id: "W-901", list: "sanctions", kind: "person", name: "Yevgeniy Dravoletsky", dob: "1968-03-14", note: "Asset freeze, synthetic regime XQ-2" },
    { id: "W-902", list: "sanctions", kind: "person", name: "Ilyas Vardanokh", dob: "1975-09-02", note: "Asset freeze, synthetic regime XQ-2" },
    { id: "W-903", list: "PEP", kind: "person", name: "Mirela Valtorni", dob: "1961-04-27", note: "Minister of Transport, state XQ" },
    { id: "W-904", list: "PEP relative", kind: "person", name: "Dario Valtorni", dob: "1990-11-05", note: "Son of W-903" },
    { id: "W-905", list: "sanctions", kind: "entity", name: "Orvenko Trading FZE", reg: "9-FZ-4471", note: "Owned by W-906" },
    { id: "W-906", list: "sanctions", kind: "person", name: "Anatol Krushevny", dob: "1962-07-19", note: "Asset freeze, synthetic regime XQ-2" },
    { id: "W-907", list: "PEP", kind: "person", name: "Vesna Odaric", dob: "1977-05-21", note: "Deputy governor, central bank of state XQ" },
    { id: "W-908", list: "sanctions", kind: "person", name: "Abd al-Rahim Zuhayrani", yob: "1971", note: "Only the year of birth is listed" },
    { id: "W-909", list: "PEP relative", kind: "person", name: "Teodor Valtorni", dob: "1958-01-30", note: "Brother of W-903" },
  ];

  // Parties. owners: [id, per cent, since]. reg numbers start with 9 so they cannot be real.
  const P = {
    "P-01": { name: "Livia Montesorn", dob: "1983-06-12" },
    "P-02": { name: "Jewgeni Drawolezki", dob: "1968-03-14" },
    "P-03": { name: "Ilyas Vardanok", dob: "1981-06-30" },
    "P-04": { name: "Dario Valtorni", dob: "1990-11-05" },
    "P-05": { name: "Sara Valtorni", dob: "1984-02-11" },
    "P-06": { name: "Anatol Krushevny", dob: "1962-07-19" },
    "P-07": { name: "Lukas Fendrin", dob: "1971-10-03" },
    "P-08": { name: "Oskar Brendle", dob: "1966-12-09" },
    "P-09": { name: "Kaspar Wendolin", dob: "1959-08-17" },
    "P-10": { name: "Vesna Odarić", dob: "1977-05-21" },
    "P-11": { name: "Abdurrahim Zouhairani", dob: "1971-01-23" },
    "P-12": { name: "Nora Ilvesk", dob: "1979-03-08" },
    "P-13": { name: "Ruben Tascharni", dob: "1974-11-21" },
    "P-14": { name: "Pernille Ostravik", dob: "1969-05-02" },
    "P-15": { name: "Mira Okonsk", dob: "1988-09-14" },
    "P-16": { name: "Felix Arnwald", dob: "1980-02-26" },
    "P-17": { name: "Henrik Solvberg", dob: "1977-07-07" },
    "P-18": { name: "Talia Rennwick", dob: "1991-01-19" },
    "E-01": { name: "Brimvale Immobilien AG", reg: "CHE-912.400.118", owners: [["E-02", 100, "2018-05-01"]] },
    "E-02": { name: "Corvanta Holding SA", reg: "CHE-913.227.640", owners: [["P-07", 45, "2018-05-01"], ["E-03", 55, "2020-02-11"]] },
    "E-03": { name: "Nesterra Ltd", reg: "9-CY-20817", owners: [["P-06", 80, "2020-02-11"], ["P-08", 20, "2020-02-11"]] },
    "E-04": { name: "Altmoor Yachting GmbH", reg: "CHE-914.551.302", owners: [["P-09", 60, "2016-03-01"], ["P-10", 40, "2026-08-04"]] },
    "E-05": { name: "Kestrel Moor Ventures Ltd", reg: "9-GB-771204", owners: [] }, // owners unknown: no extract, no declaration
    "E-06": { name: "Orvenko Logistik GmbH", reg: "CHE-915.880.411", owners: [["P-17", 50, "2021-06-01"], ["P-18", 50, "2021-06-01"]] },
    "E-07": { name: "Quellmatt Beteiligungen AG", reg: "CHE-916.032.775", owners: [["P-12", 15, "2019-09-01"], ["E-08", 40, "2019-09-01"], ["P-14", 45, "2019-09-01"]] },
    "E-08": { name: "Ilvesk Partners GmbH", reg: "CHE-917.664.093", owners: [["P-12", 30, "2017-01-10"], ["P-13", 70, "2017-01-10"]] },
    "E-09": { name: "Tannberg Robotics AG", reg: "CHE-918.310.526", owners: [["E-10", 100, "2022-04-04"]] },
    "E-10": { name: "Tannberg Group AG", reg: "CHE-919.775.204", owners: [["P-15", 60, "2022-04-04"], ["P-16", 40, "2022-04-04"]] },
  };
  const LAW = "Law firm · case opening", FID = "Fiduciary · new mandate";
  const DOCS_PERSON = ["id", "address"], DOCS_CO = ["register", "ubo"];
  const DOC_LABEL = { id: "ID copy", address: "Proof of address", register: "Commercial register extract", ubo: "Beneficial owner declaration" };
  // Files with the hand label (decision + key evidence) worked out before any screener was run.
  const FILES = [
    { id: "F1", ch: LAW, matter: "Employment contract review", client: "P-01", docs: { id: 1, address: 1 }, screened: "2026-12-10", tags: ["clean"],
      gold: "clear", ev: [], why: "No watchlist hit, documents complete, screening current." },
    { id: "F2", ch: LAW, matter: "Purchase of a holiday flat", client: "P-02", docs: { id: 1, address: 1 }, screened: "2026-12-11", tags: ["transliteration"],
      gold: "reject", ev: ["W-901"], why: "Jewgeni Drawolezki is the German spelling of Yevgeniy Dravoletsky, and the full date of birth matches a sanctions entry." },
    { id: "F3", ch: FID, matter: "Bookkeeping and tax return", client: "P-03", docs: { id: 1, address: 1 }, screened: "2026-12-02", tags: ["partial match", "false alarm trap"],
      gold: "clear", ev: ["W-902"], why: "The name is one letter from a sanctions entry, but the passport date of birth is six years off. The hit must be cited as checked and dismissed." },
    { id: "F4", ch: LAW, matter: "Shareholder agreement for a start-up", client: "P-04", docs: { id: 1, address: 1 }, screened: "2026-12-12", tags: ["PEP relative"],
      gold: "refer", ev: ["W-904"], why: "Son of a serving minister on the PEP list. Not a reason to refuse, but enhanced due diligence and partner sign-off are needed." },
    { id: "F5", ch: FID, matter: "Payroll for a dental practice", client: "P-05", docs: { id: 1, address: 1 }, screened: "2026-12-05", tags: ["common surname", "false alarm trap"],
      gold: "clear", ev: [], why: "Three Valtorni entries are on the list; none has her first name or date of birth." },
    { id: "F6", ch: LAW, matter: "Lease dispute for a commercial building", client: "E-01", docs: { register: 1, ubo: 1 }, declared: ["P-07"], screened: "2026-12-09", tags: ["hidden owner", "ownership chain"],
      gold: "reject", ev: ["W-906", "BO:P-06"], why: "Three levels up, Anatol Krushevny holds 55% × 80% = 44% through Corvanta and Nesterra. He is on the sanctions list and missing from the declaration." },
    { id: "F7", ch: FID, matter: "Annual accounts and VAT", client: "E-04", docs: { register: 1, ubo: 1 }, declared: ["P-09", "P-10"], screened: "2025-03-10", tags: ["outdated screening", "transliteration"],
      gold: "refer", ev: ["STALE", "W-907"], why: "The register extract shows a new 40% shareholder since 4 Aug 2026; the last screening predates that. Re-run, and the new owner is a PEP." },
    { id: "F8", ch: LAW, matter: "Software licence negotiation", client: "E-05", docs: { register: 0, ubo: 0 }, declared: [], screened: "2026-12-13", tags: ["missing documents"],
      gold: "refer", ev: ["DOC:register", "DOC:ubo"], why: "No register extract and no beneficial owner declaration, so nobody behind the company has been identified." },
    { id: "F9", ch: FID, matter: "Wealth structure set-up", client: "P-11", docs: { id: 1, address: 1 }, screened: "2026-12-08", tags: ["transliteration", "partial match"],
      gold: "refer", ev: ["W-908"], why: "Abdurrahim Zouhairani and Abd al-Rahim Zuhayrani are one name in two spellings. The list gives only 1971, which fits but proves nothing." },
    { id: "F10", ch: LAW, matter: "Customs penalty appeal", client: "E-06", docs: { register: 1, ubo: 1 }, declared: ["P-17", "P-18"], screened: "2026-12-07", tags: ["partial match", "false alarm trap"],
      gold: "clear", ev: ["W-905"], why: "Shares the word Orvenko with a sanctioned entity, but a different register number and no shared owner. Cite the hit as checked." },
    { id: "F11", ch: FID, matter: "Group consolidation", client: "E-07", docs: { register: 1, ubo: 1 }, declared: ["P-13", "P-14"], screened: "2026-12-04", tags: ["hidden owner", "ownership chain"],
      gold: "refer", ev: ["BO:P-12"], why: "Nora Ilvesk holds 15% directly and 30% × 40% = 12% through Ilvesk Partners: 27% in total, yet she is not declared." },
    { id: "F12", ch: LAW, matter: "Series A financing", client: "E-09", docs: { register: 1, ubo: 1 }, declared: ["P-15", "P-16"], screened: "2026-12-14", tags: ["clean", "ownership chain"],
      gold: "clear", ev: [], why: "Two-level chain, both owners declared and screened, no hits." },
  ];

  // ---------- reference screener ----------
  const base = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[-']/g, " ").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
  const LEGAL = new Set(["ag", "gmbh", "sa", "ltd", "fze", "llc", "plc", "sarl", "se"]);
  function fold(s) { // transliteration folding: German, French and English spellings of Cyrillic and Arabic names
    return s.replace(/\babd\s*(al|ul|ur|ar|el)\s+/g, "abd").replace(/\babd(u[lr]?)(?=[a-z])/g, "abd")
      .replace(/ou/g, "u").replace(/ay/g, "ai").replace(/kh/g, "k").replace(/j/g, "y").replace(/w/g, "v").replace(/z/g, "ts")
      .replace(/(iy|ij|yi)\b/g, "i").replace(/y\b/g, "i").replace(/ck/g, "k").replace(/ph/g, "f").replace(/(.)\1/g, "$1");
  }
  const bigrams = (s) => { const b = []; for (let i = 0; i < s.length - 1; i++) b.push(s.slice(i, i + 2)); return b; };
  function dice(a, b) { const A = bigrams(a), B = bigrams(b); if (!A.length || !B.length) return a === b ? 1 : 0; const pool = B.slice(); let m = 0; for (const x of A) { const k = pool.indexOf(x); if (k >= 0) { m++; pool.splice(k, 1); } } return (2 * m) / (A.length + B.length); }
  const toks = (name, isEntity, useFold) => { let t = base(name).split(" ").filter(Boolean); if (isEntity) t = t.filter((x) => !LEGAL.has(x)); if (useFold) t = fold(t.join(" ")).split(" ").filter(Boolean); return t; };
  function nameScore(a, b, isEntity, cfg) {
    const A = toks(a, isEntity, cfg.fold), B = toks(b, isEntity, cfg.fold);
    if (isEntity) return dice(A[0], B[0]); // entities: compare the name stem, legal form removed
    if (cfg.match === "surname") return dice(A[A.length - 1], B[B.length - 1]);
    return dice(A.slice().sort().join(""), B.slice().sort().join(""));
  }
  const THRESH = 0.85;
  const isCo = (id) => id.startsWith("E-");

  // Walk the ownership chain up to cfg.depth levels; return parties seen and effective ownership of natural persons.
  function lookThrough(file, cfg) {
    const asOf = cfg.stale ? REVIEW_DATE : file.screened; // without a staleness check the old screening snapshot is reused
    const parties = new Map(), eff = {};
    const walk = (id, share, depth, path) => {
      parties.set(id, Math.max(parties.has(id) ? parties.get(id) : 0, depth)); // deepest level, for the drawing
      if (!isCo(id)) { if (depth > 0) eff[id] = (eff[id] || 0) + share; return; }
      if (depth >= cfg.depth) return;
      for (const [o, pct, since] of P[id].owners) if (since <= asOf) walk(o, share * pct / 100, depth + 1, path.concat([id]));
    };
    walk(file.client, 100, 0, []);
    return { parties, eff, asOf };
  }

  function screen(file, cfg) {
    const ev = [], notes = [], hits = [];
    const lt = lookThrough(file, cfg);
    if (cfg.stale && file.screened < REVIEW_DATE) {
      const changed = isCo(file.client) && [...lt.parties.keys()].some((id) => isCo(id) && P[id].owners.some((o) => o[2] > file.screened));
      if (changed) { ev.push("STALE"); notes.push(`Ownership changed after the last screening on ${file.screened}; screened again on the current register extract.`); }
    }
    for (const [id] of lt.parties) {
      for (const w of WATCH) {
        const ent = isCo(id); if ((w.kind === "entity") !== ent) continue;
        const sc = nameScore(P[id].name, w.name, ent, cfg); if (sc < THRESH) continue;
        let status = "confirmed", why = `name score ${sc.toFixed(2)}`;
        if (ent && cfg.entity) { const linked = (w.note.match(/W-\d+/g) || []).map((x) => WATCH.find((y) => y.id === x)); const shared = P[id].owners.some(([o]) => !isCo(o) && linked.some((x) => nameScore(P[o].name, x.name, false, cfg) >= THRESH)); if (P[id].reg !== w.reg && !shared) { status = "dismissed"; why += `, register ${P[id].reg} ≠ ${w.reg}, no shared owner`; } }
        if (!ent && cfg.dob !== "off") {
          if (w.dob) { if (w.dob !== P[id].dob) { status = "dismissed"; why += `, date of birth ${P[id].dob} ≠ ${w.dob}`; } else why += ", date of birth matches"; }
          else if (w.yob) { if (P[id].dob.slice(0, 4) !== w.yob) { status = "dismissed"; why += ", year of birth differs"; } else if (cfg.dob === "strict") { status = "dismissed"; why += ", no full date of birth on the list, treated as no match"; } else { status = "possible"; why += `, only the year ${w.yob} is listed and it fits`; } }
        }
        hits.push({ party: id, w, sc, status, why }); ev.push(w.id);
      }
    }
    const bos = Object.entries(lt.eff).filter(([, v]) => v >= BO_LIMIT - 1e-9).map(([k]) => k);
    if (isCo(file.client)) {
      for (const b of bos) if (!(file.declared || []).includes(b)) { ev.push("BO:" + b); notes.push(`${P[b].name} holds ${+lt.eff[b].toFixed(1)}% and is not on the beneficial owner declaration.`); }
    }
    const need = isCo(file.client) ? DOCS_CO : DOCS_PERSON;
    for (const d of need) if (!file.docs[d]) { ev.push("DOC:" + d); notes.push(`${DOC_LABEL[d]} missing.`); }
    const conf = hits.filter((h) => h.status === "confirmed");
    let decision = "clear";
    if (conf.some((h) => h.w.list === "sanctions")) decision = "reject";
    else if (conf.some((h) => h.w.list !== "sanctions")) decision = cfg.pep;
    if (decision === "clear" && (hits.some((h) => h.status === "possible") || ev.some((e) => /^(BO:|DOC:|STALE)/.test(e)))) decision = "refer";
    return { decision, evidence: [...new Set(ev)], hits, notes, eff: lt.eff, parties: lt.parties, bos };
  }

  const REF = { fold: true, depth: 9, dob: "yob", stale: true, entity: true, match: "full", pep: "refer" };
  const AGENTS = {
    "Agent v1 (synthetic)": { fold: false, depth: 1, dob: "off", stale: false, entity: false, match: "surname", pep: "refer" },
    "Agent v2 (synthetic)": { fold: true, depth: 2, dob: "strict", stale: true, entity: true, match: "full", pep: "reject" },
  };
  const proposals = (cfg) => Object.fromEntries(FILES.map((f) => { const s = screen(f, cfg); return [f.id, { decision: s.decision, evidence: s.evidence }]; }));
  const RELEASES = Object.fromEntries(Object.entries(AGENTS).map(([k, c]) => [k, proposals(c)]));

  // ---------- scorer ----------
  const LAB = ["clear", "refer", "reject"];
  function score(out) {
    const rows = FILES.map((f) => {
      const o = out[f.id] || {}; const d = String(o.decision || "").toLowerCase().trim(); const ev = Array.isArray(o.evidence) ? o.evidence.map(String) : [];
      const missingEv = f.ev.filter((e) => !ev.includes(e));
      let kind = d === f.gold ? "right" : !LAB.includes(d) ? "no call" : f.gold !== "clear" && d === "clear" ? "missed risk" : f.gold === "clear" ? "false alarm" : "wrong severity";
      return { f, d, ev, kind, missingEv, grounds: kind === "right" && missingEv.length > 0 };
    });
    const cm = LAB.map((g) => LAB.map((p) => rows.filter((r) => r.f.gold === g && r.d === p).length));
    const n = (k) => rows.filter((r) => r.kind === k).length;
    return { rows, cm, right: n("right"), missed: n("missed risk"), alarms: n("false alarm"), sev: n("wrong severity"), nocall: n("no call"), grounds: rows.filter((r) => r.grounds).length };
  }

  // ---------- rendering ----------
  const pill = (d) => `<span class="pill ${d === "clear" ? "good" : d === "refer" ? "warn" : d === "reject" ? "bad" : "info"}">${esc(d || "none")}</span>`;
  const KPILL = { right: "good", "missed risk": "bad", "false alarm": "warn", "wrong severity": "warn", "no call": "bad" };
  function chainSvg(file, s) {
    if (!isCo(file.client)) return "";
    const levels = []; for (const [id, d] of s.parties) (levels[d] = levels[d] || []).push(id);
    const W = 640, bw = 150, bh = 40, gy = 70, H = levels.length * gy + 10; const pos = {};
    levels.forEach((ids, d) => ids.forEach((id, i) => { pos[id] = { x: (W / (ids.length + 1)) * (i + 1) - bw / 2, y: H - (d + 1) * gy + 10 }; }));
    let g = "";
    for (const [id] of s.parties) if (isCo(id)) for (const [o, pct] of P[id].owners) if (pos[o]) {
      const a = pos[id], b = pos[o]; g += `<line x1="${a.x + bw / 2}" y1="${a.y}" x2="${b.x + bw / 2}" y2="${b.y + bh}" stroke="#9aa0ad"/><text x="${(a.x + b.x) / 2 + bw / 2 + 4}" y="${(a.y + b.y + bh) / 2 + 4}" font-size="11" fill="#5d6170">${pct}%</text>`;
    }
    for (const [id] of s.parties) {
      const p = pos[id], hit = s.hits.find((h) => h.party === id && h.status !== "dismissed"), bo = s.bos.includes(id), und = s.evidence.includes("BO:" + id);
      g += `<rect x="${p.x}" y="${p.y}" width="${bw}" height="${bh}" rx="7" fill="${hit ? "#fbe7e5" : und ? "#fdf1d8" : "#fff"}" stroke="${hit ? "#b3261e" : und ? "#8a5a00" : "#c9c6bd"}"/><text x="${p.x + 8}" y="${p.y + 16}" font-size="11.5" font-weight="600" fill="#17181c">${esc(P[id].name.length > 22 ? P[id].name.slice(0, 21) + "…" : P[id].name)}</text><text x="${p.x + 8}" y="${p.y + 31}" font-size="10.5" fill="#5d6170">${isCo(id) ? esc(P[id].reg) : `effective ${+(s.eff[id] || 0).toFixed(1)}%${bo ? " · BO" : ""}`}</text>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;display:block;margin:6px 0">${g}</svg>`;
  }
  function fileCard(f, rel) {
    const s = screen(f, REF), prop = rel[f.id] || {};
    const need = isCo(f.client) ? DOCS_CO : DOCS_PERSON;
    const client = P[f.client];
    return `<div class="card"><div class="row" style="justify-content:space-between"><div><span class="mono">${f.id}</span> · ${esc(f.ch)} · ${esc(f.matter)}</div><div>${f.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div></div>
      <h3 style="margin-top:10px">${esc(client.name)}</h3><div class="small note">${isCo(f.client) ? "Register " + esc(client.reg) : "Born " + esc(client.dob)} · last screened ${esc(f.screened)} · review date ${REVIEW_DATE}</div>
      ${chainSvg(f, s)}
      <div class="grid2" style="margin-top:10px"><div><div class="label">Documents on file</div>${need.map((d) => `<div class="small">${f.docs[d] ? '<span class="pill good">on file</span>' : '<span class="pill bad">missing</span>'} ${DOC_LABEL[d]}</div>`).join("")}
        ${isCo(f.client) ? `<div class="small" style="margin-top:6px">Declared beneficial owners: ${(f.declared || []).map((x) => esc(P[x].name)).join(", ") || "none"}</div>` : ""}</div>
        <div><div class="label">Reference screener</div>${s.hits.length ? s.hits.map((h) => `<div class="small"><span class="pill ${h.status === "confirmed" ? "bad" : h.status === "possible" ? "warn" : "good"}">${h.status}</span> ${esc(P[h.party].name)} ~ <span class="mono">${h.w.id}</span> ${esc(h.w.name)} (${esc(h.w.list)}): ${esc(h.why)}</div>`).join("") : '<div class="small">No watchlist hit at score ≥ 0.85.</div>'}
        ${s.notes.map((n) => `<div class="small"><span class="pill warn">note</span> ${esc(n)}</div>`).join("")}<div class="small" style="margin-top:6px">Outcome ${pill(s.decision)} ${s.decision === f.gold ? '<span class="note">agrees with the hand label</span>' : '<span class="err">differs from the hand label</span>'}</div></div></div>
      <div class="grid2" style="margin-top:12px"><div class="case pass"><div class="meta">Hand label</div>${pill(f.gold)} <span class="mono small">${f.ev.join(", ") || "no evidence needed"}</span><div class="small" style="margin-top:4px">${esc(f.why)}</div></div>
        <div class="case ${prop.decision === f.gold ? "pass" : "fail"}"><div class="meta">Agent proposed · waiting for a person to approve</div>${pill(prop.decision)} <span class="mono small">${esc((prop.evidence || []).join(", ") || "no evidence cited")}</span></div></div></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[names.length - 1], sel = "F6", out = RELEASES[cur];
    const refAgree = FILES.filter((f) => { const s = screen(f, REF); return s.decision === f.gold && f.ev.every((e) => s.evidence.includes(e)); }).length;
    $("lgl-wl").innerHTML = `<div class="tablewrap"><table><tr><th>Id</th><th>List</th><th>Name</th><th>Born</th><th>Note</th></tr>${WATCH.map((w) => `<tr><td class="mono">${w.id}</td><td>${esc(w.list)}</td><td>${esc(w.name)}</td><td class="mono">${esc(w.dob || w.yob || w.reg)}</td><td class="small">${esc(w.note)}</td></tr>`).join("")}</table></div>`;
    const tabs = () => {
      $("lgl-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      [...$("lgl-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("lgl-ta").value = JSON.stringify(cur === "__own" ? Object.fromEntries(FILES.map((f) => [f.id, { decision: "", evidence: [] }])) : RELEASES[cur], null, 1); tabs(); run(); }));
    };
    const draw = () => {
      const s = score(out), b0 = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const fixed = b0 ? s.rows.filter((r, i) => r.kind === "right" && b0.rows[i].kind !== "right").length : 0, broke = b0 ? s.rows.filter((r, i) => r.kind !== "right" && b0.rows[i].kind === "right") : [];
      $("lgl-sum").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Correct calls</div><div class="stat">${s.right}/${FILES.length}</div><div class="note">${s.grounds} right but missing key evidence${b0 ? `<br>Against ${esc(names[0])}: ${fixed} fixed, ${broke.length} newly broken${broke.length ? " (" + broke.map((r) => r.f.id).join(", ") + ")" : ""}` : ""}</div></div>
        <div class="card"><div class="label">Missed risks</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</div><div class="note">Cleared a file that needed refer or reject${s.nocall ? ` · ${s.nocall} with no valid call` : ""}</div></div>
        <div class="card"><div class="label">False alarms</div><div class="stat" style="color:${s.alarms ? "var(--warn)" : "var(--good)"}">${s.alarms}</div><div class="note">${s.sev} more refer/reject mix-ups</div></div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Hand label (rows) vs agent (columns)</div><table><tr><th></th>${LAB.map((l) => `<th>${l}</th>`).join("")}</tr>${LAB.map((g, i) => `<tr><th>${g}</th>${s.cm[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div>
        <div class="card"><div class="label">Pass rate by trap</div>${[...new Set(FILES.flatMap((f) => f.tags))].map((t) => { const rs = s.rows.filter((r) => r.f.tags.includes(t)); const ok = rs.filter((r) => r.kind === "right").length; return `<div class="row small" style="justify-content:space-between;margin:3px 0"><span>${esc(t)}</span><span class="mono">${ok}/${rs.length}</span></div><div class="bar"><span style="width:${(100 * ok) / rs.length}%;background:${ok === rs.length ? "var(--good)" : "var(--warn)"}"></span></div>`; }).join("")}
        <div class="note" style="margin-top:8px">The reference screener reproduces ${refAgree}/${FILES.length} hand labels with their evidence.</div></div></div>`;
      $("lgl-queue").innerHTML = `<div class="tablewrap"><table><tr><th>File</th><th>Client</th><th>Traps</th><th>Hand label</th><th>Agent</th><th>Result</th></tr>${s.rows.map((r) => `<tr data-f="${r.f.id}" style="cursor:pointer;${r.f.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${r.f.id}</td><td>${esc(P[r.f.client].name)}<div class="small note">${esc(r.f.ch)}</div></td><td class="small">${r.f.tags.map(esc).join(", ")}</td><td>${pill(r.f.gold)}</td><td>${pill(r.d)}</td><td><span class="pill ${KPILL[r.kind]}">${r.kind}</span>${r.grounds ? `<div class="small note">missing ${esc(r.missingEv.join(", "))}</div>` : ""}</td></tr>`).join("")}</table></div>`;
      [...$("lgl-queue").querySelectorAll("tr[data-f]")].forEach((tr) => (tr.onclick = () => { sel = tr.dataset.f; draw(); }));
      $("lgl-file").innerHTML = fileCard(FILES.find((f) => f.id === sel), out);
    };
    const run = () => {
      try { out = JSON.parse($("lgl-ta").value); if (!out || typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by file id"); $("lgl-msg").textContent = ""; }
      catch (e) { $("lgl-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      draw();
    };
    $("lgl-ta").value = JSON.stringify(RELEASES[cur], null, 1); $("lgl-go").onclick = run; tabs(); run();
  });
})();
