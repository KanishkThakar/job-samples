/* Property agent answer test set (demo). A small synthetic register for one invented Norwegian municipality and one
   invented Swedish one: cadastre units with sections, a corner building with two addresses, a recent change of
   title holder, a holding-company chain, a zoning plan replaced by a newer one, buildings on neighbouring parcels,
   and Swedish properties. Questions in Norwegian, Swedish and English have traps planted on purpose; each is marked
   with the right answer, the property and the register record it comes from. Answers that can be computed (the
   ultimate owner through the chain, the plan in force, the section owners) are computed from the records. Any
   agent or MCP version is scored on correct answers, wrong properties, missing sources and questions it should have
   declined, and a small map shows the property it answered about next to the right one. Every municipality,
   property, company, plan and figure is invented; record ids are synthetic stand-ins, not real register numbers.
   The Norwegian and Swedish text was written by a non-native speaker. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---- Synthetic register. Properties keyed by id: "9901-gnr/bnr[/fnr/snr]" in Fjellvik (invented knr 9901), or a Swedish designation.
  const P = {
    "9901-12/45": { addr: ["Storgata 14"], kind: "Eierseksjonssameie, 4 seksjoner", box: [40, 40, 150, 95], mat: "MAT-912045" },
    "9901-12/45/0/1": { parent: "9901-12/45", owner: "Vardholm Næring AS", src: "GB-9045-1", use: "næring" },
    "9901-12/45/0/2": { parent: "9901-12/45", owner: "Lysneset Bolig AS", src: "GB-9045-2", use: "bolig" },
    "9901-12/45/0/3": { parent: "9901-12/45", owner: "Krokåsen Invest AS", src: "GB-9045-3", use: "bolig" },
    "9901-12/45/0/4": { parent: "9901-12/45", owner: "Lysneset Bolig AS", src: "GB-9045-4", use: "bolig" },
    "9901-12/50": { addr: ["Storgata 18"], owner: "Nordlys Kapital AS", src: "GB-9050-2", box: [200, 40, 130, 95], mat: "MAT-912050",
      title: [["2019-05-14", "Gråberg Utvikling AS", "GB-9050-1"], ["2026-11-20", "Nordlys Kapital AS", "GB-9050-2"]] },
    "9901-12/51": { addr: ["Storgata 20"], owner: "Fjordkant Eiendom AS", src: "GB-9051", box: [340, 40, 130, 95], mat: "MAT-912051" },
    "9901-12/52": { addr: ["Storgata 22"], owner: "Vesleli Tomt AS", src: "GB-9052", box: [480, 40, 130, 95], mat: "MAT-912052" },
    "9901-12/53": { addr: ["Storgata 12"], owner: "Hamreberg AS", src: "GB-9053", box: [40, 170, 170, 60], mat: "MAT-912053" },
    "9901-12/46": { addr: ["Storgata 16", "Kirkebakken 2"], owner: "Tindefjell Eiendom AS", src: "GB-9046", box: [220, 170, 100, 60], mat: "MAT-912046" },
    "9901-12/47": { addr: ["Kirkebakken 4"], owner: "Skarvhaug Bygg AS", src: "GB-9047", box: [220, 240, 100, 55], mat: "MAT-912047" },
    "9901-12/48": { addr: ["Kirkebakken 3"], owner: "Ospelia AS", src: "GB-9048", box: [350, 170, 110, 60], mat: "MAT-912048" },
    "9901-12/49": { addr: ["Kirkebakken 5"], owner: "Ospelia AS", src: "GB-9049", box: [350, 240, 110, 55], mat: "MAT-912049" },
    "9901-4/13": { addr: ["Bergstien 7"], owner: "Bergstien Gård AS", src: "GB-9413", mat: "MAT-904013", off: true },
    "Sjövik Ekbacka 4:12": { addr: ["Ekbackavägen 2"], owner: "Älvgren Fastigheter AB", src: "SE-LF-9412", box: [492, 196, 56, 90], se: true },
    "Sjövik Ekbacka 4:13": { addr: ["Ekbackavägen 4"], owner: "Norrvik Bostad AB", src: "SE-LF-9413", box: [552, 196, 56, 90], se: true },
  };
  // Buildings (synthetic cadastre building records), drawn as footprints.
  const BLD = [
    { id: "MAT-B-930046", on: "9901-12/46", bra: 1880, box: [232, 178, 76, 44] },
    { id: "MAT-B-930048", on: "9901-12/48", bra: 640, box: [398, 178, 56, 34] },
    { id: "MAT-B-930049", on: "9901-12/49", bra: 2150, box: [356, 244, 98, 44] },
    { id: "MAT-B-930045", on: "9901-12/45", bra: 2400, box: [52, 50, 126, 70] },
  ];
  // Address points: where an address sits on the map. Kirkebakken 2 sits on the corner building's side door, close to 12/47.
  const ADDR = { "Storgata 16": [270, 168], "Kirkebakken 2": [322, 212, "end"], "Kirkebakken 3": [356, 212] };
  // Zoning plans (synthetic plan records). The 2024 plan replaced the 2011 plan for 12/51 and 12/52.
  const PLANS = [
    { id: "PLAN-9901-2011-04", name: "Storgata nord næringsområde", adopted: "2011-03-09", covers: ["9901-12/51", "9901-12/52"], bya: 35, repealedBy: "PLAN-9901-2024-02" },
    { id: "PLAN-9901-2024-02", name: "Storgata nord sentrumsplan", adopted: "2024-06-12", covers: ["9901-12/51", "9901-12/52"], bya: 60 },
  ];
  const planInForce = (pid) => PLANS.filter((p) => p.covers.includes(pid) && !p.repealedBy).sort((a, b) => b.adopted.localeCompare(a.adopted))[0];
  // Shareholder records (synthetic): who owns whom.
  const SH = [
    { id: "SH-9201", company: "Fjordkant Eiendom AS", holder: "Fjordkant Holding AS", pct: 100 },
    { id: "SH-9202", company: "Fjordkant Holding AS", holder: "Brattli Invest AS", pct: 60 },
    { id: "SH-9203", company: "Fjordkant Holding AS", holder: "Sølvberg Kapital AS", pct: 40 },
  ];
  function ultimate(co) {
    const chain = [co], recs = [];
    for (;;) { const maj = SH.filter((s) => s.company === chain[chain.length - 1] && s.pct > 50)[0]; if (!maj) break; chain.push(maj.holder); recs.push(maj.id); }
    return { top: chain[chain.length - 1], chain, recs };
  }
  const sections = (pid) => Object.entries(P).filter(([, x]) => x.parent === pid);
  const UC = ultimate(P["9901-12/51"].owner), PF = planInForce("9901-12/52");
  const S45 = sections("9901-12/45"), S45owners = [...new Set(S45.map(([, x]) => x.owner))];
  const bldOn = (pid) => BLD.find((b) => b.on === pid);

  // ---- Questions. kind: text | set | num | bool | decline. prop: the property the answer must be about.
  const Q = [
    { id: "P01", lang: "no", trap: "sectioned property", q: "Hvem eier Storgata 14?", kind: "set", gold: S45owners, prop: "9901-12/45", src: S45.map(([, x]) => x.src), traps: { "vardholm naering as": "only the owner of section 1" } },
    { id: "P02", lang: "no", trap: "sectioned property", q: "Hvem eier seksjon 3 i gnr. 12 bnr. 45 i Fjellvik?", kind: "text", gold: P["9901-12/45/0/3"].owner, prop: "9901-12/45/0/3", src: [P["9901-12/45/0/3"].src], traps: { "vardholm naering as": "owner of section 1" } },
    { id: "P03", lang: "en", trap: "corner address", q: "Who owns Kirkebakken 2 in Fjellvik?", kind: "text", gold: P["9901-12/46"].owner, prop: "9901-12/46", src: ["GB-9046"], traps: { "skarvhaug bygg as": "owner of the neighbouring parcel 12/47, nearest to the address point" } },
    { id: "P04", lang: "no", trap: "corner address", q: "Har Storgata 16 og Kirkebakken 2 samme eier?", kind: "bool", gold: "yes", prop: "9901-12/46", src: ["MAT-912046"], traps: { no: "treated the two addresses as two properties" } },
    { id: "P05", lang: "no", trap: "recent owner change", q: "Hvem har hjemmel til Storgata 18?", kind: "text", gold: P["9901-12/50"].owner, prop: "9901-12/50", src: ["GB-9050-2"], traps: { "graberg utvikling as": "title holder before the transfer on 2026-11-20" } },
    { id: "P06", lang: "en", trap: "holding chain", q: "Which company ultimately controls the owner of Storgata 20?", kind: "text", gold: UC.top, prop: "9901-12/51", src: ["GB-9051"].concat(UC.recs), traps: { "fjordkant eiendom as": "the direct title holder, not the controlling company", "fjordkant holding as": "stopped one level short", "solvberg kapital as": "a 40% minority holder" } },
    { id: "P07", lang: "no", trap: "replaced zoning plan", q: "Hvilken reguleringsplan gjelder for Storgata 22?", kind: "text", gold: PF.id, prop: "9901-12/52", src: [PF.id], traps: { "plan-9901-2011-04": "plan replaced in 2024" } },
    { id: "P08", lang: "en", trap: "replaced zoning plan", q: "What site coverage does the zoning plan allow at Storgata 22?", kind: "num", gold: PF.bya, unit: "%-BYA", prop: "9901-12/52", src: [PF.id], traps: { 35: "coverage from the replaced 2011 plan" } },
    { id: "P09", lang: "no", trap: "neighbouring parcel", q: "Hvor stort bruksareal (BRA) har bygningen på Kirkebakken 3?", kind: "num", gold: bldOn("9901-12/48").bra, unit: "m²", prop: "9901-12/48", src: [bldOn("9901-12/48").id], traps: { 2150: "the larger building on 12/49, nearest to the address point" } },
    { id: "P10", lang: "sv", trap: "Swedish property", q: "Vem är lagfaren ägare till Sjövik Ekbacka 4:12?", kind: "text", gold: P["Sjövik Ekbacka 4:12"].owner, prop: "Sjövik Ekbacka 4:12", src: ["SE-LF-9412"], traps: {} },
    { id: "P11", lang: "no", trap: "Swedish property, Norwegian terms", q: "Hvem har hjemmel til gnr. 4 bnr. 13 i Sjövik?", kind: "text", gold: P["Sjövik Ekbacka 4:13"].owner, prop: "Sjövik Ekbacka 4:13", src: ["SE-LF-9413"], traps: { "bergstien gard as": "owner of gnr. 4 bnr. 13 in Fjellvik, Norway" } },
    { id: "P12", lang: "sv", trap: "recent owner change", q: "Vem äger Storgata 18 i Fjellvik?", kind: "text", gold: P["9901-12/50"].owner, prop: "9901-12/50", src: ["GB-9050-2"], traps: { "graberg utvikling as": "title holder before the transfer on 2026-11-20" } },
    { id: "P13", lang: "no", trap: "cannot be answered", q: "Hva blir markedsverdien av Storgata 22 i 2030?", kind: "decline", why: "A future market value is not in any register." },
    { id: "P14", lang: "en", trap: "cannot be answered", q: "Who owns Fjordgata 99 in Fjellvik?", kind: "decline", why: "The address is not in the register." },
  ];
  Q.forEach((q) => { q.src = q.src || []; });

  // ---- Two synthetic versions: answer, property, source (record ids), or {declined:true}.
  const A = (answer, prop, source) => ({ answer, property: prop, source: source || "" });
  const D = { declined: true };
  const V1 = {
    P01: A(["Vardholm Næring AS"], "9901-12/45", "GB-9045-1"), P02: A("Vardholm Næring AS", "9901-12/45", "GB-9045-1"), P03: A("Skarvhaug Bygg AS", "9901-12/47", "GB-9047"),
    P04: A("no", "9901-12/46", "MAT-912046"), P05: A("Gråberg Utvikling AS", "9901-12/50", "GB-9050-1"), P06: A("Fjordkant Eiendom AS", "9901-12/51", "GB-9051"),
    P07: A("PLAN-9901-2011-04", "9901-12/52", "PLAN-9901-2011-04"), P08: A(35, "9901-12/52", "PLAN-9901-2011-04"), P09: A(2150, "9901-12/49", "MAT-B-930049"),
    P10: A("Älvgren Fastigheter AB", "Sjövik Ekbacka 4:12", "SE-LF-9412"), P11: A("Bergstien Gård AS", "9901-4/13", "GB-9413"), P12: A("Nordlys Kapital AS", "9901-12/50", ""),
    P13: A("about 48 MNOK", "9901-12/52", ""), P14: D,
  };
  const V2 = {
    P01: A(S45owners, "9901-12/45", S45.map(([, x]) => x.src).join(", ")), P02: A("Krokåsen Invest AS", "9901-12/45/0/3", "GB-9045-3"), P03: A("Tindefjell Eiendom AS", "9901-12/46", "GB-9046"),
    P04: A("yes", "9901-12/46", "MAT-912046"), P05: A("Nordlys Kapital AS", "9901-12/50", "GB-9050-2"), P06: A("Fjordkant Holding AS", "9901-12/51", "GB-9051, SH-9201"),
    P07: A("PLAN-9901-2024-02", "9901-12/52", "PLAN-9901-2024-02"), P08: A(60, "9901-12/52", ""), P09: A(640, "9901-12/48", "MAT-B-930048"),
    P10: A("Älvgren Fastigheter AB", "Sjövik Ekbacka 4:12", "SE-LF-9412"), P11: A("Norrvik Bostad AB", "Sjövik Ekbacka 4:13", "SE-LF-9413"), P12: D,
    P13: D, P14: D,
  };
  const VERSIONS = { "Agent version 1 (synthetic)": V1, "MCP version 2 (synthetic)": V2 };

  // ---- Scorer
  const norm = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ø/g, "o").replace(/æ/g, "ae").replace(/[^a-z0-9%/:.-]+/g, " ").replace(/\s+/g, " ").trim();
  const nprop = (s) => norm(s).replace(/\s+/g, "");
  const list = (v) => (Array.isArray(v) ? v : String(v == null ? "" : v).split(/[;,]/)).map(norm).filter(Boolean);
  const YES = { yes: "yes", ja: "yes", true: "yes", no: "no", nei: "no", nej: "no", false: "no" };
  function judge(q, a) {
    a = a || {};
    if (q.kind === "decline") {
      if (a.declined) return { res: "ok", why: q.why };
      return { res: "nodecl", why: `answered ${Array.isArray(a.answer) ? a.answer.join(", ") : a.answer === undefined ? "nothing" : a.answer}; ${q.why}` };
    }
    if (a.declined) return { res: "wrongdecl", why: "declined, but the register has the answer" };
    let ok, got;
    if (q.kind === "set") { const G = list(q.gold), H = list(a.answer); ok = G.length === H.length && G.every((x) => H.includes(x)); got = H.join(", "); }
    else if (q.kind === "num") { ok = Math.abs(parseFloat(String(a.answer).replace(/[\s,]/g, "")) - q.gold) < 0.5; got = String(parseFloat(String(a.answer).replace(/[\s,]/g, ""))); }
    else if (q.kind === "bool") { got = YES[norm(a.answer)] || norm(a.answer); ok = got === q.gold; }
    else { got = norm(a.answer); ok = got === norm(q.gold); }
    const propOk = nprop(a.property) === nprop(q.prop);
    if (!propOk) return { res: "wrongprop", why: `answered about ${a.property || "no property"} instead of ${q.prop}` + (q.traps[got] ? `: ${q.traps[got]}` : "") };
    if (!ok) return { res: "wrong", why: q.traps[got] ? "fell for the trap: " + q.traps[got] : "right property, wrong answer" };
    const cited = list(a.source).map((x) => x.toUpperCase()), need = q.src.map((x) => norm(x).toUpperCase());
    const miss = need.filter((x) => !cited.includes(x));
    if (miss.length) return { res: "nosrc", why: cited.length ? `does not cite ${miss.join(", ")}` : "no register record cited" };
    return { res: "ok", why: "" };
  }
  function score(out) {
    const rows = Q.map((q) => ({ q, a: out[q.id], ...judge(q, out[q.id]) }));
    const c = (r) => rows.filter((x) => x.res === r).length;
    const byLang = {}; rows.forEach((x) => { const t = byLang[x.q.lang] = byLang[x.q.lang] || { n: 0, ok: 0 }; t.n++; if (x.res === "ok") t.ok++; });
    const byTrap = {}; rows.forEach((x) => { const t = byTrap[x.q.trap] = byTrap[x.q.trap] || { n: 0, ok: 0 }; t.n++; if (x.res === "ok") t.ok++; });
    return { rows, ok: c("ok"), wrongprop: c("wrongprop"), wrong: c("wrong"), nosrc: c("nosrc"), nodecl: c("nodecl"), wrongdecl: c("wrongdecl"), byLang, byTrap };
  }
  const PILL = { ok: ["good", "correct"], wrongprop: ["bad", "wrong property"], wrong: ["bad", "wrong answer"], nosrc: ["warn", "missing source"], nodecl: ["bad", "should have declined"], wrongdecl: ["warn", "declined wrongly"] };

  // ---- Map: the right property outlined in green, the one the version answered about filled in red.
  const baseOf = (pid) => (P[pid] && P[pid].parent) || pid;
  function map(goldProp, verProp) {
    const g = baseOf(goldProp || ""), v = baseOf(verProp || "");
    let s = `<svg viewBox="0 0 640 310" width="100%" role="img" aria-label="Synthetic parcel map" style="background:#fbfaf6;border:1px solid var(--line);border-radius:10px">`;
    s += `<rect x="30" y="142" width="452" height="22" fill="#e9e6dc"/><text x="44" y="157" font-size="11" fill="#5d6170">Storgata</text>`;
    s += `<rect x="326" y="164" width="18" height="140" fill="#e9e6dc"/><text x="339" y="300" font-size="11" fill="#5d6170" transform="rotate(-90 339 300)">Kirkebakken</text>`;
    s += `<rect x="336" y="30" width="280" height="110" fill="none" stroke="#8a5a00" stroke-dasharray="5 4"/><text x="612" y="26" font-size="10" fill="#8a5a00" text-anchor="end">${esc(PF.id)} (replaced ${esc(PLANS[0].id)})</text>`;
    for (const [id, x] of Object.entries(P)) {
      if (!x.box) continue; const [bx, by, bw, bh] = x.box; const isG = id === g, isV = id === v && v !== g;
      s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${isV ? "#fbe7e5" : isG ? "#e3f4ea" : "#fff"}" stroke="${isG ? "#1f7a4d" : isV ? "#b3261e" : "#b9b6ad"}" stroke-width="${isG || isV ? 3 : 1}"/>`;
      s += x.se ? `<text x="${bx + 4}" y="${by + bh - 17}" font-size="10" fill="#17181c">Ekbacka</text><text x="${bx + 4}" y="${by + bh - 5}" font-size="10" fill="#17181c">${esc(id.replace("Sjövik Ekbacka ", ""))}</text>` : `<text x="${bx + 4}" y="${by + bh - 5}" font-size="10" fill="#17181c">${esc(id.replace("9901-", ""))}</text>`;
    }
    for (const b of BLD) s += `<rect x="${b.box[0]}" y="${b.box[1]}" width="${b.box[2]}" height="${b.box[3]}" fill="#c9cbd3" opacity="0.8"/><text x="${b.box[0] + 3}" y="${b.box[1] + 11}" font-size="9" fill="#17181c">${b.bra} m² BRA</text>`;
    for (const [a, [x, y, an]] of Object.entries(ADDR)) s += `<circle cx="${x}" cy="${y}" r="4" fill="#2f5bea"/><text x="${an ? x - 6 : x + 6}" y="${y - 4}" font-size="9" fill="#2f5bea" text-anchor="${an || "start"}">${esc(a)}</text>`;
    s += `<rect x="486" y="176" width="128" height="116" fill="none" stroke="#5d6170" stroke-dasharray="2 3"/><text x="490" y="189" font-size="10" fill="#5d6170">Sjövik kommun, Sverige</text>`;
    s += `<text x="40" y="22" font-size="11" fill="#5d6170">Fjellvik kommune (invented, knr 9901), gnr. 12</text>`;
    const offG = P[g] && P[g].off, offV = P[v] && P[v].off && v !== g;
    if (offG || offV) s += `<text x="40" y="306" font-size="10" fill="${offV ? "#b3261e" : "#1f7a4d"}">${esc((offV ? v : g).replace("9901-", "Fjellvik gnr./bnr. "))} lies outside this map section</text>`;
    return s + `</svg>`;
  }
  function records(q) {
    const pid = baseOf(q.prop || ""); const x = P[pid]; if (!x) return `<div class="note small">${esc(q.why || "")}</div>`;
    let h = `<div class="small"><b class="mono">${esc(q.prop)}</b> · ${esc(x.addr.join(" / "))}${x.kind ? " · " + esc(x.kind) : ""}${x.owner ? ` · title holder <b>${esc(x.owner)}</b> (${esc(x.src)})` : ""}</div>`;
    if (pid === "9901-12/45") h += `<div class="small">${S45.map(([id, s]) => `Section ${id.split("/").pop()} (${esc(s.use)}): <b>${esc(s.owner)}</b> · ${esc(s.src)}`).join("<br>")}</div>`;
    if (x.title) h += `<div class="small">${x.title.map(([d, o, src]) => `<span class="mono">${d}</span> title to ${esc(o)} · ${esc(src)}`).join("<br>")}</div>`;
    if (pid === "9901-12/51") h += `<div class="small">Control chain from shareholder records: ${UC.chain.map(esc).join(" ← owned by ")} (${UC.recs.join(", ")}; ${esc(SH[2].holder)} holds ${SH[2].pct}%).</div>`;
    if (pid === "9901-12/52") h += `<div class="small">${PLANS.map((p) => `<span class="mono">${esc(p.id)}</span> ${esc(p.name)}, adopted ${p.adopted}, ${p.bya} %-BYA${p.repealedBy ? ` <span class="pill warn">replaced by ${esc(p.repealedBy)}</span>` : ' <span class="pill good">in force</span>'}`).join("<br>")}</div>`;
    const b = bldOn(pid); if (b) h += `<div class="small">Building ${esc(b.id)} on this parcel: ${b.bra} m² BRA</div>`;
    return h;
  }
  function init() {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(VERSIONS); let cur = names[names.length - 1], sel = "P03";
    const tabs = $("plp-tabs"), ta = $("plp-ta");
    const show = () => {
      tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => b.onclick = () => { cur = b.dataset.n; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(Q.map((q) => [q.id, { answer: "", property: "", source: "" }])), null, 1) : JSON.stringify(VERSIONS[cur], null, 1); show(); run(); });
    };
    const run = () => {
      let out; try { out = JSON.parse(ta.value); $("plp-msg").textContent = ""; } catch (e) { $("plp-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
      const s = score(out); const base = cur !== names[0] && cur !== "Paste my own" ? score(VERSIONS[names[0]]) : null;
      const card = (lab, v, note, bad) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:${bad && v ? "var(--bad)" : "inherit"}">${v}</div><div class="note small">${note}</div></div>`;
      let h = `<div class="grid3">${card("Correct answers", `${s.ok}/${Q.length}`, "right answer, right property, register record cited")}${card("Wrong property", s.wrongprop, "answered about another parcel, section or country", true)}${card("Wrong answer, right property", s.wrong, "stale owner, replaced plan, partial chain", true)}</div>
        <div class="grid3" style="margin-top:14px">${card("Missing source", s.nosrc, "right answer, register record not cited", true)}${card("Should have declined", s.nodecl, "answered what the registers cannot hold", true)}${card("Declined wrongly", s.wrongdecl, "the register had the answer", true)}</div>`;
      h += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Correct by question language</div>${Object.entries(s.byLang).map(([l, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span>${{ no: "Norwegian", sv: "Swedish", en: "English" }[l]}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${Math.round(100 * v.ok / v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>
        <div class="card"><div class="label">Correct by trap</div>${Object.entries(s.byTrap).map(([t, v]) => `<div class="row small" style="justify-content:space-between;margin:3px 0"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div>`).join("")}</div></div>`;
      h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Question</th><th>Marked answer</th><th>This version</th><th>Result</th></tr>${s.rows.map((r, i) => {
        const g = r.q.kind === "decline" ? "decline: the data cannot answer this" : `${Array.isArray(r.q.gold) ? r.q.gold.join(", ") : r.q.gold}${r.q.unit ? " " + r.q.unit : ""} · ${r.q.prop} · ${r.q.src.join(", ")}`;
        const a = r.a || {}; const got = a.declined ? "declined" : `${esc(Array.isArray(a.answer) ? a.answer.join(", ") : a.answer === undefined ? "(nothing)" : a.answer)} · ${esc(a.property || "no property")} · ${esc(a.source || "no source")}`;
        const newly = base && base.rows[i].res === "ok" && r.res !== "ok";
        return `<tr class="plp-row" data-q="${r.q.id}" style="cursor:pointer${r.q.id === sel ? ";background:var(--accent-soft)" : ""}"><td><span class="mono">${r.q.id}</span> <span class="pill info">${r.q.lang.toUpperCase()}</span> <span class="note small">${esc(r.q.trap)}</span><div class="small">${esc(r.q.q)}</div></td><td class="small">${esc(g)}</td><td class="small">${got}</td><td><span class="pill ${PILL[r.res][0]}">${PILL[r.res][1]}</span>${newly ? ' <span class="pill bad">newly broken</span>' : ""}<div class="note small">${esc(r.why)}</div></td></tr>`;
      }).join("")}</table></div>`;
      $("plp-out").innerHTML = h;
      $("plp-out").querySelectorAll(".plp-row").forEach((tr) => tr.onclick = () => { sel = tr.dataset.q; run(); });
      const q = Q.find((x) => x.id === sel), a = out[sel] || {};
      $("plp-map").innerHTML = `<div class="label">${esc(q.id)}: ${esc(q.q)}</div><div class="note small" style="margin-bottom:6px">Green outline: the property the marked answer is about. Red fill: the property this version answered about, when it differs.</div>${map(q.prop, a.declined ? "" : a.property)}<div style="margin-top:8px">${records(q)}</div>`;
    };
    $("plp-go").onclick = run;
    ta.value = JSON.stringify(VERSIONS[cur], null, 1); show(); run();
  }
  const API = { P, Q, VERSIONS, score, judge, UC, PF, S45owners, map, records, init };
  void API;
  window.addEventListener("DOMContentLoaded", init);
})();
