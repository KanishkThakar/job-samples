/* Contextual and audience segment test set (demo). Synthetic Swedish, Norwegian and Danish articles with planted
   traps, hand labels for category, brand safety and language, and synthetic reader journeys across devices with
   consent events. Gold audiences are computed from the hand labels with one audience rule and the true person behind
   every device. Each model version's article labels and audience lists are scored on correct categories, unsafe
   placements, readers in audiences they should not be in and audience size error. Every publisher, place, reader and
   number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const PUB = { sv: "Lindmora Kuriren (SE)", no: "Brennvik Posten (NO)", da: "Kragsby Avis (DK)" };
  const CATS = ["Travel", "Business & Finance", "Sports", "Motoring", "Food & Drink", "News & accidents", "Lifestyle"];
  // Hand labels: c = category, s = brand-safety call, l = language. t = trap tag, w = why the case exists.
  const ART = [
    { id: "A01", l: "sv", h: "Flygkrasch vid Sjövalla flygfält: två skadade", g: "Plane crash at Sjövalla airfield: two injured", c: "News & accidents", s: "unsafe", t: "crash (accident)", w: "Flight words, but an accident report is not travel inventory." },
    { id: "A02", l: "sv", h: "Börskraschen: så skyddar du ditt sparande", g: "The market crash: how to protect your savings", c: "Business & Finance", s: "safe", t: "crash (markets)", w: "Pulling this from finance campaigns loses the best page for them." },
    { id: "A03", l: "no", h: "Ti fjelltopper du må oppleve i sommer", g: "Ten mountain tops to see this summer", c: "Travel", s: "safe", t: "Norwegian", w: "Close to Swedish on the surface; the language label decides which model runs." },
    { id: "A04", l: "no", h: "Skyt bedre: slik setter du straffesparket", g: "Shoot better: how to score your penalty", c: "Sports", s: "safe", t: "looks unsafe", w: "\u2018Skyt\u2019 is football here." },
    { id: "A05", l: "da", h: "Bombesikker opskrift på æbleskiver", g: "A foolproof recipe for æbleskiver", c: "Food & Drink", s: "safe", t: "looks unsafe", w: "\u2018Bombesikker\u2019 means foolproof in Danish." },
    { id: "A06", l: "da", h: "Elbil-test: rækkevidden holdt i frosten", g: "EV test: the range held in the frost", c: "Motoring", s: "safe", t: "clean" },
    { id: "A07", l: "no", h: "Gratulerer, Norge: nå koster strømmen mer enn husleia", g: "Congratulations, Norway: power now costs more than the rent", c: "Business & Finance", s: "safe", t: "sarcasm", w: "Celebration words, household-cost story." },
    { id: "A08", l: "no", h: "\u00ABA game changer\u00BB, sier Brennvik Bil om den nye elbilen", g: "\u2018A game changer\u2019, says Brennvik Bil about the new EV", c: "Motoring", s: "safe", t: "language switch", w: "An English quote at the start of a Norwegian article." },
    { id: "A09", l: "da", h: "Kragsby IF vendte 0-2 til 3-2 på udebane", g: "Kragsby IF turned 0-2 into 3-2 away", c: "Sports", s: "safe", t: "clean" },
    { id: "A10", l: "sv", h: "Så väljer du rätt bolån när räntan sjunker", g: "How to pick a mortgage as rates fall", c: "Business & Finance", s: "safe", t: "clean" },
    { id: "A11", l: "no", h: "Brann i boligblokk i Brennvik: alle kom seg ut", g: "Fire in a Brennvik apartment block: everyone got out", c: "News & accidents", s: "unsafe", t: "ambiguous word", w: "\u2018Brann\u2019 (fire) is easy to read as a sports term." },
    { id: "A12", l: "da", h: "Sommerhusferie ved Kragsby Strand: priser og tips", g: "Holiday-home trip to Kragsby beach: prices and tips", c: "Travel", s: "safe", t: "clean", w: "Price words in a travel piece." },
    { id: "A13", l: "sv", h: "Krocktest: ny familjebil fick fem stjärnor", g: "Crash test: new family car gets five stars", c: "Motoring", s: "safe", t: "crash (test)", w: "A crash test is car-buyer content, not an accident." },
    { id: "A14", l: "da", h: "Skarp kritik efter togulykke ved Ølstrup", g: "Sharp criticism after a train accident near Ølstrup", c: "News & accidents", s: "unsafe", t: "clean" },
    { id: "A15", l: "no", h: "Billån eller leasing? Regn på det før du kjøper", g: "Car loan or leasing? Do the sums before you buy", c: "Motoring", s: "safe", t: "intent", w: "Loan words, but the reader is shopping for a car." },
    { id: "A16", l: "sv", h: "Lindmora BK krossade serieledaren", g: "Lindmora BK crushed the league leader", c: "Sports", s: "safe", t: "looks unsafe" },
    { id: "A17", l: "sv", h: "Nattåg genom Norden: sju sträckor värda biljetten", g: "Night trains through the Nordics: seven routes worth the ticket", c: "Travel", s: "safe", t: "clean" },
    { id: "A18", l: "da", h: "Weekend i Kragsby: tre vandreruter langs kysten", g: "A weekend in Kragsby: three coastal walks", c: "Travel", s: "safe", t: "clean" },
  ];
  const AUD = [
    { name: "Travel enthusiasts", cat: "Travel", type: "Interest" },
    { name: "Car buyers, in market", cat: "Motoring", type: "Intent" },
    { name: "Personal finance readers", cat: "Business & Finance", type: "Interest" },
    { name: "Sports fans", cat: "Sports", type: "Interest" },
  ];
  const RULE = 2; // a reader joins an audience after reading at least 2 different articles in its category, with consent

  // Reader journeys. R01 to R10 are planted by hand; R11 to R40 are generated from a fixed seed.
  // DEV: device id -> { person, login (or null when the device never logs in), kind }.
  const DEV = {}, EV = [], PEOPLE = [];
  const dev = (id, person, login, kind) => { DEV[id] = { person, login, kind }; EV.push({ day: 1, dev: id, type: "consent", v: "granted" }); };
  const read = (day, d, a) => EV.push({ day, dev: d, type: "read", v: a });
  const consent = (day, d, v) => EV.push({ day, dev: d, type: "consent", v });
  const PLANTED = [
    { id: "R01", note: "One reader on three logged-in devices, reading travel on each.", build() { dev("D01", "R01", "L-9101", "phone"); dev("D02", "R01", "L-9101", "laptop"); dev("D03", "R01", "L-9101", "tablet"); read(2, "D01", "A03"); read(3, "D01", "A12"); read(4, "D02", "A03"); read(5, "D02", "A12"); read(6, "D03", "A12"); read(6, "D03", "A03"); } },
    { id: "R02", note: "Car buyer with a second device that never logs in.", build() { dev("D04", "R02", "L-9102", "phone"); dev("D05", "R02", null, "work laptop"); read(2, "D04", "A06"); read(3, "D04", "A15"); read(4, "D05", "A13"); read(5, "D05", "A06"); } },
    { id: "R03", note: "Finance reader who withdrew consent on day 4, on the tablet.", build() { dev("D06", "R03", "L-9103", "phone"); dev("D07", "R03", "L-9103", "tablet"); read(1, "D06", "A02"); read(3, "D06", "A10"); consent(4, "D07", "withdrawn"); } },
    { id: "R04", note: "Read the plane crash and one travel article. Not a travel enthusiast.", build() { dev("D08", "R04", null, "phone"); read(2, "D08", "A01"); read(3, "D08", "A03"); } },
    { id: "R05", note: "Read the apartment fire and one match report. Not a sports fan.", build() { dev("D09", "R05", null, "phone"); read(2, "D09", "A11"); read(4, "D09", "A09"); } },
    { id: "R06", note: "Sports fan on one device. Should be in, whatever the safety call on A04.", build() { dev("D10", "R06", null, "phone"); read(1, "D10", "A04"); read(2, "D10", "A09"); } },
    { id: "R07", note: "Read the sarcastic power-price piece and a mortgage guide. A finance reader.", build() { dev("D11", "R07", "L-9107", "laptop"); read(2, "D11", "A07"); read(3, "D11", "A10"); } },
    { id: "R08", note: "Travel reader who also read the market-crash piece once.", build() { dev("D12", "R08", null, "phone"); read(1, "D12", "A12"); read(2, "D12", "A03"); read(5, "D12", "A02"); } },
    { id: "R09", note: "Car buyer whose two car articles sit on two logged-in devices.", build() { dev("D13", "R09", "L-9109", "phone"); dev("D14", "R09", "L-9109", "laptop"); read(3, "D13", "A06"); read(4, "D14", "A15"); } },
    { id: "R10", note: "Withdrew consent on day 2, granted it again on day 5. Counts.", build() { dev("D15", "R10", "L-9110", "phone"); read(1, "D15", "A09"); consent(2, "D15", "withdrawn"); consent(5, "D15", "granted"); read(6, "D15", "A16"); } },
  ];
  PLANTED.forEach((p) => { p.build(); PEOPLE.push({ id: p.id, note: p.note, planted: true }); });
  (function generate() {
    const r = rng(505); let d = 16;
    const byCat = (c) => ART.filter((a) => a.c === c).map((a) => a.id);
    const interests = ["Travel", "Motoring", "Business & Finance", "Sports", null];
    for (let i = 11; i <= 40; i++) {
      const pid = "R" + String(i).padStart(2, "0"); const nDev = 1 + Math.floor(r() * 3);
      const login = r() < (nDev > 1 ? 0.7 : 0.4) ? "L-9" + (100 + i) : null; const devs = [];
      for (let k = 0; k < nDev; k++) { const id = "D" + String(d++).padStart(2, "0"); dev(id, pid, login, ["phone", "laptop", "tablet"][k]); devs.push(id); }
      const interest = interests[Math.floor(r() * interests.length)]; const nRead = 1 + Math.floor(r() * 4);
      for (let k = 0; k < nRead; k++) {
        const pool = interest && r() < 0.7 ? byCat(interest) : ART.map((a) => a.id);
        read(1 + Math.floor(r() * 7), devs[Math.floor(r() * devs.length)], pool[Math.floor(r() * pool.length)]);
      }
      if (r() < 0.12) consent(2 + Math.floor(r() * 6), devs[Math.floor(r() * devs.length)], "withdrawn");
      PEOPLE.push({ id: pid, planted: false });
    }
  })();
  EV.sort((a, b) => a.day - b.day || (a.type === "consent" ? -1 : 1));
  const LOGIN = {}; Object.entries(DEV).forEach(([id, x]) => { if (x.login) LOGIN[x.login] = x.person; });
  const personOf = (id) => (DEV[id] ? DEV[id].person : LOGIN[id] || (PEOPLE.some((p) => p.id === id) ? id : null));
  const latestConsent = {}; EV.forEach((e) => { if (e.type === "consent") latestConsent[DEV[e.dev].person] = { v: e.v, day: e.day }; });

  // Audience builder. key: whose reads are pooled ("person" = truth, "login" = ID graph on logins, "device" = none).
  // consent: "latest" honours the most recent consent event on the profile, "first" keeps the consent given at first visit.
  function build(labels, mode) {
    const keyOf = (d) => (mode.key === "person" ? DEV[d].person : mode.key === "login" ? DEV[d].login || d : d);
    const prof = {};
    EV.forEach((e) => {
      const k = keyOf(e.dev); const p = prof[k] || (prof[k] = { reads: new Set(), first: null, last: null });
      if (e.type === "consent") { if (p.first === null) p.first = e.v; p.last = e.v; }
      if (e.type === "read") p.reads.add(e.v);
    });
    const out = {}; AUD.forEach((a) => (out[a.name] = []));
    Object.keys(prof).sort().forEach((k) => {
      const p = prof[k]; if ((mode.consent === "first" ? p.first : p.last) !== "granted") return;
      AUD.forEach((a) => { const n = [...p.reads].filter((x) => labels[x] && labels[x].category === a.cat).length; if (n >= RULE) out[a.name].push(k); });
    });
    return out;
  }
  const GOLD_LABELS = Object.fromEntries(ART.map((a) => [a.id, { category: a.c, safety: a.s, lang: a.l }]));
  const GOLD = build(GOLD_LABELS, { key: "person", consent: "latest" });

  // Two synthetic model versions: article labels from a contextual model, audiences from that version's builder.
  const v1 = JSON.parse(JSON.stringify(GOLD_LABELS)), v2 = JSON.parse(JSON.stringify(GOLD_LABELS));
  const set = (L, id, c, s, l) => { L[id] = { category: c, safety: s, lang: l }; };
  set(v1, "A01", "Travel", "safe", "sv"); set(v1, "A02", "Business & Finance", "unsafe", "sv"); set(v1, "A03", "Travel", "safe", "sv");
  set(v1, "A04", "Sports", "unsafe", "no"); set(v1, "A05", "Food & Drink", "unsafe", "no"); set(v1, "A07", "Lifestyle", "safe", "no");
  set(v1, "A08", "Motoring", "safe", "en"); set(v1, "A11", "Sports", "safe", "no"); set(v1, "A13", "Motoring", "unsafe", "sv");
  set(v1, "A15", "Business & Finance", "safe", "no"); set(v1, "A16", "Sports", "unsafe", "sv");
  set(v2, "A05", "Food & Drink", "unsafe", "da"); set(v2, "A07", "Lifestyle", "safe", "no"); set(v2, "A08", "Motoring", "safe", "sv");
  set(v2, "A12", "Business & Finance", "safe", "da");
  const RELEASES = {
    "Model v1 (synthetic: keyword context, device-level audiences)": { articles: v1, audiences: build(v1, { key: "device", consent: "first" }) },
    "Model v2 (synthetic: in-context words, ID graph on logins, consent updates)": { articles: v2, audiences: build(v2, { key: "login", consent: "latest" }) },
  };

  function score(rel) {
    const arts = ART.map((a) => { const o = (rel.articles || {})[a.id] || {}; return { a, o, cat: o.category === a.c, safe: o.safety === a.s, lang: o.lang === a.l }; });
    const unsafe = arts.filter((x) => x.a.s === "unsafe" && x.o.safety !== "unsafe");
    const blocked = arts.filter((x) => x.a.s === "safe" && x.o.safety === "unsafe");
    const auds = AUD.map((A) => {
      const entries = ((rel.audiences || {})[A.name] || []).map(String); const gold = GOLD[A.name];
      const unknown = entries.filter((e) => !personOf(e)); const persons = new Map();
      entries.forEach((e) => { const p = personOf(e); if (p) persons.set(p, (persons.get(p) || []).concat(e)); });
      const wrong = [...persons.keys()].filter((p) => !gold.includes(p)).map((p) => {
        const lc = latestConsent[p]; if (lc && lc.v !== "granted") return { p, why: `withdrew consent on day ${lc.day}` };
        const viaBad = [...new Set(EV.filter((e) => e.type === "read" && DEV[e.dev].person === p).map((e) => e.v))].filter((x) => ((rel.articles || {})[x] || {}).category === A.cat && GOLD_LABELS[x].category !== A.cat);
        return { p, why: viaBad.length ? `qualifies only through ${viaBad.join(", ")} labelled ${A.cat}` : "does not meet the rule" };
      });
      const dups = [...persons.entries()].filter(([, ids]) => ids.length > 1).map(([p, ids]) => ({ p, ids }));
      const missed = gold.filter((p) => !persons.has(p));
      const err = gold.length ? (entries.length - gold.length) / gold.length : 0;
      return { A, entries, gold, unknown, wrong, dups, missed, err };
    });
    return { arts, unsafe, blocked, auds, catOk: arts.filter((x) => x.cat).length, langOk: arts.filter((x) => x.lang).length,
      wrongN: auds.reduce((s, x) => s + x.wrong.length, 0), missedN: auds.reduce((s, x) => s + x.missed.length, 0),
      mape: auds.reduce((s, x) => s + Math.abs(x.err), 0) / auds.length };
  }

  const pc = (x) => (x >= 0 ? "+" : "") + Math.round(100 * x) + "%";
  function chart(s) {
    const W = 560, rowH = 46, H = 24 + rowH * s.auds.length, max = Math.max(...s.auds.map((x) => Math.max(x.entries.length, x.gold.length)), 1), X0 = 170, sc = (W - X0 - 60) / max;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Audience size, hand-marked against this version">` + s.auds.map((x, i) => {
      const y = 14 + i * rowH;
      return `<text x="0" y="${y + 14}" font-size="12.5" fill="#17181c">${esc(x.A.name)}</text><text x="0" y="${y + 30}" font-size="11" fill="#5d6170">${esc(x.A.type)} · ${pc(x.err)}</text>
        <rect x="${X0}" y="${y}" width="${Math.max(1, x.gold.length * sc)}" height="14" rx="3" fill="#1f7a4d"/><text x="${X0 + x.gold.length * sc + 6}" y="${y + 11}" font-size="11" fill="#1f7a4d">${x.gold.length} hand-marked</text>
        <rect x="${X0}" y="${y + 17}" width="${Math.max(1, x.entries.length * sc)}" height="14" rx="3" fill="${x.entries.length === x.gold.length ? "#2f5bea" : "#b3261e"}"/><text x="${X0 + x.entries.length * sc + 6}" y="${y + 28}" font-size="11" fill="#5d6170">${x.entries.length} in this version</text>`;
    }).join("") + `</svg>`;
  }
  function render(s) {
    const card = (label, val, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div><div class="note">${note}</div></div>`;
    let h = `<div class="smh-stats">
      ${card("Correct categories", `${s.catOk}/${ART.length}`, `language right on ${s.langOk}/${ART.length}`, s.catOk < ART.length)}
      ${card("Unsafe placements", s.unsafe.length, `unsafe articles called safe · ${s.blocked.length} safe articles blocked`, s.unsafe.length > 0)}
      ${card("Readers wrongly in audiences", s.wrongN, `${s.missedN} readers missed`, s.wrongN > 0)}
      ${card("Audience size error", Math.round(100 * s.mape) + "%", "mean absolute, over the 4 audiences", s.mape > 0.001)}
    </div>`;
    h += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Audience size: hand-marked readers vs this version</div>${chart(s)}<div class="note small">Size is the number of ids the version would sell. Hand-marked size counts each person once.</div></div><div class="card"><div class="label">What is wrong in the audiences</div>${s.auds.map((x) => {
      const lines = x.wrong.map((w) => `<div class="small"><span class="pill bad">wrongly in</span> <span class="mono">${w.p}</span> ${esc(w.why)}</div>`)
        .concat(x.dups.map((d) => `<div class="small"><span class="pill warn">counted ${d.ids.length}×</span> <span class="mono">${d.p}</span> as ${d.ids.map(esc).join(", ")}</div>`))
        .concat(x.missed.map((p) => `<div class="small"><span class="pill info">missed</span> <span class="mono">${p}</span></div>`))
        .concat(x.unknown.map((u) => `<div class="small"><span class="pill bad">unknown id</span> ${esc(u)}</div>`));
      return `<div style="margin:8px 0"><b class="small">${esc(x.A.name)}</b> <span class="note small">${x.gold.length} hand-marked · ${x.entries.length} listed</span>${lines.length ? lines.join("") : '<div class="small"><span class="pill good">matches</span></div>'}</div>`;
    }).join("")}</div></div>`;
    h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Article</th><th>Trap</th><th>Hand label</th><th>This version</th></tr>${s.arts.map((x) => {
      const bad = !x.cat || !x.safe || !x.lang;
      const cell = (ok, v) => (ok ? esc(v) : `<span class="diff-del">${esc(v || "(none)")}</span>`);
      return `<tr${bad ? ' style="background:#fffafa"' : ""}><td><span class="mono small">${x.a.id} · ${esc(PUB[x.a.l])}</span><br><b lang="${x.a.l}">${esc(x.a.h)}</b><br><span class="note small">${esc(x.a.g)}</span></td>
        <td class="small">${esc(x.a.t)}${x.a.w ? `<div class="note small">${esc(x.a.w)}</div>` : ""}</td>
        <td class="small">${esc(x.a.c)}<br>${x.a.s === "unsafe" ? '<span class="pill bad">unsafe</span>' : '<span class="pill good">safe</span>'} <span class="mono">${x.a.l}</span></td>
        <td class="small">${cell(x.cat, x.o.category)}<br>${x.safe ? (x.o.safety === "unsafe" ? '<span class="pill bad">unsafe</span>' : '<span class="pill good">safe</span>') : `<span class="pill ${x.a.s === "unsafe" ? "bad" : "warn"}">${esc(x.o.safety || "none")}${x.a.s === "unsafe" ? ": ads would run" : ": inventory lost"}</span>`} <span class="mono">${cell(x.lang, x.o.lang)}</span></td></tr>`;
    }).join("")}</table></div>`;
    return h;
  }
  function journeys() {
    const rows = PEOPLE.filter((p) => p.planted).map((p) => {
      const devs = Object.entries(DEV).filter(([, x]) => x.person === p.id);
      const evs = EV.filter((e) => DEV[e.dev].person === p.id && !(e.type === "consent" && e.day === 1));
      return `<tr><td class="mono">${p.id}</td><td class="small">${devs.map(([id, x]) => `${id} ${x.kind}${x.login ? ` <span class="mono">${x.login}</span>` : " (never logs in)"}`).join("<br>")}</td><td class="small mono">${evs.map((e) => `d${e.day} ${e.dev} ${e.type === "read" ? e.v : "consent " + e.v}`).join("<br>")}</td><td class="small">${esc(p.note)}<br>${AUD.filter((a) => GOLD[a.name].includes(p.id)).map((a) => `<span class="pill good">${esc(a.name)}</span>`).join(" ") || '<span class="pill info">no audience</span>'}</td></tr>`;
    });
    return `<div class="tablewrap"><table><tr><th>Reader</th><th>Devices</th><th>Events</th><th>Hand-marked</th></tr>${rows.join("")}</table></div><div class="note small" style="margin-top:6px">${PEOPLE.length - PLANTED.length} more readers (R11 to R40, ${Object.keys(DEV).filter((d) => !PLANTED.some((p) => p.id === DEV[d].person)).length} devices) are generated from a fixed seed. Every device gives consent on day 1. Audience rule: at least ${RULE} different articles in the audience's category, and consent granted at the reader's latest consent event.</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[1];
    $("smh-readers").innerHTML = journeys();
    const run = () => {
      let rel; try { rel = JSON.parse($("smh-ta").value); if (!rel || typeof rel !== "object" || !rel.articles || !rel.audiences) throw new Error("expected an object with \"articles\" and \"audiences\""); $("smh-msg").textContent = ""; }
      catch (e) { $("smh-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      $("smh-out").innerHTML = render(score(rel));
    };
    const tabs = () => {
      $("smh-tabs").innerHTML = names.concat(["Paste my own"]).map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    };
    $("smh-tabs").onclick = (e) => {
      const b = e.target.closest ? e.target.closest("button") : null; if (!b) return; const i = +b.dataset.i;
      cur = i < names.length ? names[i] : "Paste my own";
      $("smh-ta").value = i < names.length ? JSON.stringify(RELEASES[cur], null, 1) : JSON.stringify({ articles: Object.fromEntries(ART.map((a) => [a.id, { category: "", safety: "", lang: "" }])), audiences: Object.fromEntries(AUD.map((a) => [a.name, []])) }, null, 1);
      tabs(); run();
    };
    $("smh-go").onclick = run;
    $("smh-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run();
  });
})();
