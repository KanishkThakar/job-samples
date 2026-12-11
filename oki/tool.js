/* Personal archive retrieval test set (demo). A generated personal archive (photos with dates, places and face tags,
   messages, PDFs and calendar events), about 200 plain-language questions by who, where and when, including ones
   that name a role instead of a person, the correct items for each computed from the archive, and recall@10 per
   question type for two retriever releases that really run. Every person, place visit and document is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const SEASONS = { spring: [2, 3, 4], summer: [5, 6, 7], autumn: [8, 9, 10] }; // month indexes, northern-hemisphere seasons
  const ALIAS = { "at work": "office", "my place": "home", "the park": "Riverside Park" };

  const PEOPLE = [
    { name: "Maya", full: "Maya Kulkarni", role: "sister" }, { name: "Ishaan", full: "Ishaan Varma", role: "best friend" }, { name: "Priya", full: "Priya Nair", role: "colleague" },
    { name: "Tomas", full: "Tomas Lind", role: "neighbour" }, { name: "Lena", full: "Lena Kapoor", role: "cousin" }, { name: "Arjun", full: "Dr. Arjun Bhat", role: "dentist" },
    { name: "Sofia", full: "Sofia Brandt", role: "plumber" }, { name: "Kenji", full: "Kenji Mori", role: "landlord" }, { name: "Nadia", full: "Nadia Fernandes", role: "yoga teacher" },
    { name: "Omar", full: "Omar Haddad", role: "accountant" },
  ];
  const CLOSE = PEOPLE.slice(0, 5), SERVICE = PEOPLE.slice(5);
  const TRIPS = [{ place: "Goa", from: "2024-12-26", days: 6 }, { place: "Lisbon", from: "2025-05-10", days: 6 }, { place: "Kyoto", from: "2026-04-03", days: 7 }];
  const LOCAL = ["home", "home", "home", "Riverside Park", "Riverside Park", "Lakeview Café", "office"];
  const D0 = Date.UTC(2024, 0, 1), D1 = Date.UTC(2026, 9, 31);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDays = (s, n) => iso(Date.parse(s) + n * 864e5);

  function makeArchive() {
    const r = rng(7), pick = (a) => a[Math.floor(r() * a.length)], date = () => iso(D0 + Math.floor(r() * ((D1 - D0) / 864e5)) * 864e5);
    const items = []; let n = 0; const id = () => "I9" + String(++n).padStart(3, "0");
    for (let i = 0; i < 84; i++) { // photos
      const trip = r() < 0.4 ? pick(TRIPS) : null;
      const d = trip ? addDays(trip.from, Math.floor(r() * trip.days)) : date(), place = trip ? trip.place : pick(LOCAL);
      const k = r(), people = k < 0.3 ? [] : k < 0.75 ? [pick(CLOSE)] : [pick(CLOSE), pick(CLOSE)];
      items.push({ id: id(), kind: "photo", date: d, place, people: [...new Set(people.map((p) => p.name))], text: "" });
    }
    const MSG = { sister: ["Are you coming to mum's on Sunday?", "Sent you the photos from the weekend"], "best friend": ["Football on Saturday?", "That place was amazing, let's go back"], colleague: ["Can you review the slides before Monday?", "Lunch tomorrow?"],
      neighbour: ["Your parcel is with me", "The building water is off on Thursday"], cousin: ["Wedding dates are fixed!", "Call me when you are free"], dentist: ["Reminder: check-up next week", "Your x-ray results are ready"],
      plumber: ["I can come on Tuesday to look at the boiler", "Parts arrived, see you at 10"], landlord: ["Rent reminder for this month", "Lease renewal is attached"], "yoga teacher": ["Class moved to 7 pm", "New term starts next week"], accountant: ["Please send your Form 16", "Your return is filed"] };
    for (let i = 0; i < 60; i++) { const p = pick(PEOPLE); items.push({ id: id(), kind: "message", date: date(), from: p.name, people: [p.name], text: pick(MSG[p.role]) }); }
    const DOC = { dentist: "Dental check-up report", plumber: "Invoice: boiler repair", landlord: "Lease renewal agreement", "yoga teacher": "Class pass receipt", accountant: "Tax filing summary" };
    for (let i = 0; i < 24; i++) { const p = pick(SERVICE); items.push({ id: id(), kind: "pdf", date: date(), from: p.name, people: [p.name], text: DOC[p.role], scanned: r() < 0.4 }); }
    TRIPS.forEach((t) => items.push({ id: id(), kind: "pdf", date: addDays(t.from, -20), place: t.place, people: [], text: `Flight booking to ${t.place}`, scanned: false }));
    const EV = { dentist: ["Dentist appointment", "Lakeview Dental"], plumber: ["Boiler repair visit", "home"], landlord: ["Flat inspection", "home"], "yoga teacher": ["Yoga class", "Riverside Park"], accountant: ["Tax meeting", "office"],
      colleague: ["Lunch with Priya", "Lakeview Café"], sister: ["Maya's birthday dinner", "home"], "best friend": ["Football", "Riverside Park"], neighbour: ["Building meeting", "home"], cousin: ["Lena's wedding planning", "Lakeview Café"] };
    for (let i = 0; i < 36; i++) { const p = pick(PEOPLE), [title, place] = EV[p.role]; items.push({ id: id(), kind: "event", date: date(), place, people: [p.name], text: title }); }
    return items;
  }
  const ARCHIVE = makeArchive();
  const PERSON = Object.fromEntries(PEOPLE.map((p) => [p.name, p]));

  // Questions: every template filled with every value, kept when 1 to 10 items answer it, then up to 40 per type.
  function makeQuestions() {
    const out = [], ym = (d) => d.slice(0, 7), mname = (k) => `${cap(MONTHS[+k.slice(5, 7) - 1])} ${k.slice(0, 4)}`;
    const add = (type, q, f) => { const gold = ARCHIVE.filter(f).map((x) => x.id); if (gold.length >= 1 && gold.length <= 10) out.push({ type, q, gold }); };
    const places = [...new Set(ARCHIVE.map((x) => x.place).filter(Boolean))], months = [...new Set(ARCHIVE.map((x) => ym(x.date)))].sort(), years = ["2024", "2025", "2026"];
    for (const p of PEOPLE) {
      add("who", `Photos with ${p.name}`, (x) => x.kind === "photo" && x.people.includes(p.name));
      add("who", `Messages from ${p.name}`, (x) => x.kind === "message" && x.from === p.name);
      add("who", `Documents from ${p.full}`, (x) => x.kind === "pdf" && x.from === p.name);
      add("who", `When did I meet ${p.name}?`, (x) => x.kind === "event" && x.people.includes(p.name));
      add("forgot name", `Photos with my ${p.role}`, (x) => x.kind === "photo" && x.people.includes(p.name));
      add("forgot name", `Messages from my ${p.role}`, (x) => x.kind === "message" && x.from === p.name);
      add("forgot name", `The documents my ${p.role} sent`, (x) => x.kind === "pdf" && x.from === p.name);
      add("forgot name", `When did I see my ${p.role}?`, (x) => x.kind === "event" && x.people.includes(p.name));
      for (const y of years) add("forgot name", `Messages from my ${p.role} in ${y}`, (x) => x.kind === "message" && x.from === p.name && x.date.startsWith(y));
      for (const pl of places) add("mixed", `Photos with ${p.name} in ${pl}`, (x) => x.kind === "photo" && x.people.includes(p.name) && x.place === pl);
      for (const y of years) add("mixed", `Photos with ${p.name} from ${y}`, (x) => x.kind === "photo" && x.people.includes(p.name) && x.date.startsWith(y));
    }
    for (let i = 0; i < CLOSE.length; i++) { add("who", `Pictures of ${CLOSE[i].name}`, (x) => x.kind === "photo" && x.people.includes(CLOSE[i].name));
      for (let j = i + 1; j < CLOSE.length; j++) add("who", `Photos of ${CLOSE[i].name} and ${CLOSE[j].name} together`, (x) => x.kind === "photo" && x.people.includes(CLOSE[i].name) && x.people.includes(CLOSE[j].name)); }
    for (const y of years) { add("where", `Photos at work in ${y}`, (x) => x.kind === "photo" && x.place === "office" && x.date.startsWith(y)); add("where", `Photos at my place in ${y}`, (x) => x.kind === "photo" && x.place === "home" && x.date.startsWith(y));
      for (const [sn, ms] of Object.entries(SEASONS)) add("when", `Photos from ${sn} ${y}`, (x) => x.kind === "photo" && x.date.startsWith(y) && ms.includes(+x.date.slice(5, 7) - 1)); }
    for (const pl of places) {
      add("where", `Photos taken in ${pl}`, (x) => x.kind === "photo" && x.place === pl);
      add("where", `Everything about ${pl}`, (x) => x.place === pl || x.text.includes(pl));
      for (const y of years) add("where", `Photos taken in ${pl} in ${y}`, (x) => x.kind === "photo" && x.place === pl && x.date.startsWith(y));
      for (const y of years) add("where", `Events at ${pl} in ${y}`, (x) => x.kind === "event" && x.place === pl && x.date.startsWith(y));
    }
    for (const m of months) {
      add("when", `What was on my calendar in ${mname(m)}?`, (x) => x.kind === "event" && ym(x.date) === m);
      add("when", `Photos from ${mname(m)}`, (x) => x.kind === "photo" && ym(x.date) === m);
      add("when", `Documents from ${mname(m)}`, (x) => x.kind === "pdf" && ym(x.date) === m);
      add("when", `Messages from ${mname(m)}`, (x) => x.kind === "message" && ym(x.date) === m);
    }
    const r = rng(99), byType = {};
    out.forEach((q) => (byType[q.type] = byType[q.type] || []).push(q));
    const kept = [];
    for (const t of ["who", "where", "when", "forgot name", "mixed"]) { const a = (byType[t] || []).map((q) => [r(), q]).sort((x, y) => x[0] - y[0]).map((x) => x[1]).slice(0, 42); kept.push(...a); }
    return kept.map((q, i) => ({ id: "Q9" + String(i + 1).padStart(3, "0"), ...q }));
  }
  const QUESTIONS = makeQuestions();

  // Two retriever releases that actually run over the archive.
  const STOP = new Set("show me my the a an of from with in at on did i what was when all about everything taken sent to".split(" "));
  const KIND = { photo: "photo", photos: "photo", pictures: "photo", message: "message", messages: "message", texts: "message", document: "pdf", documents: "pdf", invoice: "pdf", calendar: "event", meet: "event", see: "event", events: "event" };
  const words = (s) => s.toLowerCase().replace(/[^a-z0-9é ]+/g, " ").split(/\s+/).filter(Boolean);
  const itemWords = (x) => new Set(words([x.kind, x.text, x.place || "", ...x.people.map((n) => PERSON[n].full), MONTHS[+x.date.slice(5, 7) - 1], x.date.slice(0, 4)].join(" ")));
  const IDX = Object.fromEntries(ARCHIVE.map((x) => [x.id, itemWords(x)]));
  const newestFirst = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  function keyword(q, items) {
    const ws = words(q), kind = ws.map((w) => KIND[w]).find(Boolean), terms = ws.filter((w) => !STOP.has(w) && !KIND[w]);
    return items.map((x) => ({ x, s: terms.filter((t) => IDX[x.id].has(t)).length + (kind && x.kind === kind ? 0.5 : 0) })).filter((o) => o.s >= 1).sort((a, b) => b.s - a.s || newestFirst(a.x, b.x)).slice(0, 10).map((o) => o.x.id);
  }
  // v2 parses who, where, when (months, seasons) and kind into filters and knows a few place aliases. It keeps only the
  // first person named, its contact book has no role for two people, and its new on-device indexer skips scanned PDFs.
  const CONTACT_ROLES = Object.fromEntries(PEOPLE.filter((p) => !["plumber", "yoga teacher"].includes(p.role)).map((p) => [p.role, p.name]));
  function parsed(q, items) {
    const lq = q.toLowerCase(), ws = words(q), kind = ws.map((w) => KIND[w]).find(Boolean);
    let person = PEOPLE.find((p) => ws.includes(p.name.toLowerCase()));
    const role = Object.keys(CONTACT_ROLES).find((r) => lq.includes("my " + r)); if (!person && role) person = PERSON[CONTACT_ROLES[role]];
    const place = [...new Set(items.map((x) => x.place).filter(Boolean))].find((p) => lq.includes(p.toLowerCase())) || ALIAS[Object.keys(ALIAS).find((a) => lq.includes(a))];
    const year = (lq.match(/\b(20\d\d)\b/) || [])[1], m = MONTHS.findIndex((x) => ws.includes(x)), season = Object.keys(SEASONS).find((x) => ws.includes(x));
    const months = m >= 0 ? [m] : season ? SEASONS[season] : null;
    const usable = items.filter((x) => !(x.kind === "pdf" && x.scanned));
    if (!person && !place && !year && !months) return keyword(q, usable);
    const everything = /everything/.test(lq);
    return usable.filter((x) => (!kind || x.kind === kind) && (!person || x.people.includes(person.name)) && (!place || x.place === place || (everything && x.text.includes(place)))
      && (!year || x.date.startsWith(year)) && (!months || months.includes(+x.date.slice(5, 7) - 1))).sort(newestFirst).slice(0, 10).map((x) => x.id);
  }
  const RELEASES = { "Retriever v1: keyword (synthetic)": (q) => keyword(q, ARCHIVE), "Retriever v2: parsed filters (synthetic)": (q) => parsed(q, ARCHIVE) };
  const OUTPUTS = Object.fromEntries(Object.entries(RELEASES).map(([n, f]) => [n, Object.fromEntries(QUESTIONS.map((q) => [q.id, f(q.q)]))]));
  const TYPES = ["who", "where", "when", "forgot name", "mixed"];

  function score(out) {
    const rows = QUESTIONS.map((q) => { const got = (out[q.id] || []).slice(0, 10), hit = q.gold.filter((g) => got.includes(g)); return { q, got, hit, recall: hit.length / q.gold.length, missed: q.gold.filter((g) => !got.includes(g)) }; });
    const byType = Object.fromEntries(TYPES.map((t) => { const rs = rows.filter((r) => r.q.type === t); return [t, { n: rs.length, recall: rs.reduce((a, r) => a + r.recall, 0) / Math.max(1, rs.length), full: rs.filter((r) => r.recall === 1).length }]; }));
    return { rows, byType, recall: rows.reduce((a, r) => a + r.recall, 0) / rows.length, full: rows.filter((r) => r.recall === 1).length };
  }

  const describe = (x) => `${x.id} · ${x.kind} · ${x.date}${x.place ? " · " + esc(x.place) : ""}${x.people.length ? " · " + x.people.map(esc).join(", ") : ""}${x.text ? " · “" + esc(x.text) + "”" : ""}${x.scanned ? " · scanned" : ""}`;
  const BYID = Object.fromEntries(ARCHIVE.map((x) => [x.id, x]));
  function chart(scores) {
    const names = Object.keys(scores), W = 640, H = 210, L = 40, B = 28, bw = 22, gw = (W - L) / TYPES.length, cols = ["#8b93a7", "#2f5bea", "#c08a2c"];
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Recall at 10 by question type">`;
    for (let i = 0; i <= 4; i++) { const y = 10 + (H - B - 10) * (1 - i / 4); s += `<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="#ecebe5"/><text x="${L - 6}" y="${y + 4}" font-size="11" text-anchor="end" fill="#5d6170">${i * 25}%</text>`; }
    TYPES.forEach((t, i) => { names.forEach((n, j) => { const v = scores[n].byType[t].recall, h = (H - B - 10) * v, x = L + i * gw + gw / 2 - (names.length * bw) / 2 + j * bw; s += `<rect x="${x}" y="${H - B - h}" width="${bw - 3}" height="${h}" fill="${cols[j % 3]}"/><text x="${x + bw / 2 - 1.5}" y="${H - B - h - 3}" font-size="10" text-anchor="middle" fill="#17181c">${Math.round(v * 100)}</text>`; }); s += `<text x="${L + i * gw + gw / 2}" y="${H - 8}" font-size="11.5" text-anchor="middle" fill="#5d6170">${t}</text>`; });
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n, j) => `<span><span style="display:inline-block;width:12px;height:10px;background:${cols[j % 3]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const counts = ["photo", "message", "pdf", "event"].map((k) => `${ARCHIVE.filter((x) => x.kind === k).length} ${k === "pdf" ? "PDFs" : k + "s"}`).join(", ");
    document.getElementById("ok-archive").innerHTML = `<div class="small">${ARCHIVE.length} items: ${counts} (${ARCHIVE.filter((x) => x.scanned).length} PDFs are scanned, with no text layer), January 2024 to October 2026. ${QUESTIONS.length} questions: ${TYPES.map((t) => `${QUESTIONS.filter((q) => q.type === t).length} ${t}`).join(", ")}.</div>
      <details style="margin-top:8px"><summary>Browse the archive</summary><div class="ok-list mono">${ARCHIVE.slice().sort(newestFirst).map((x) => `<div>${describe(x)}</div>`).join("")}</div></details>
      <details style="margin-top:6px"><summary>Browse the questions and their correct items</summary><div class="ok-list">${QUESTIONS.map((q) => `<div><b>${q.id}</b> <span class="pill info">${q.type}</span> ${esc(q.q)} <span class="note mono">→ ${q.gold.join(", ")}</span></div>`).join("")}</div></details>`;
    const all = Object.fromEntries(Object.entries(OUTPUTS).map(([n, o]) => [n, score(o)]));
    document.getElementById("ok-chart").innerHTML = chart(all);
    const names = Object.keys(OUTPUTS); let cur = names[names.length - 1], filt = "all";
    const tabs = document.getElementById("ok-tabs"), ta = document.getElementById("ok-ta");
    const drawTabs = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify({ [QUESTIONS[0].id]: [] }) : JSON.stringify(OUTPUTS[cur]); drawTabs(); run(); })); };
    const run = () => {
      let out; try { out = JSON.parse(ta.value); } catch (e) { document.getElementById("ok-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(out), base = cur !== names[0] ? all[names[0]] : null;
      const worse = base ? s.rows.filter((r, i) => r.recall < base.rows[i].recall) : [];
      const misses = s.rows.filter((r) => r.recall < 1 && (filt === "all" || r.q.type === filt)).sort((a, b) => a.recall - b.recall);
      document.getElementById("ok-out").innerHTML = `<div class="grid3" style="margin:14px 0">
        <div class="card"><div class="label">Mean recall@10</div><div class="stat">${(s.recall * 100).toFixed(1)}%</div><div class="note">${s.full}/${s.rows.length} questions get every correct item</div></div>
        <div class="card"><div class="label">Weakest question type</div>${(() => { const w = TYPES.reduce((a, t) => (s.byType[t].recall < s.byType[a].recall ? t : a)); return `<div class="stat">${w} <small>${(s.byType[w].recall * 100).toFixed(1)}%</small></div>`; })()}</div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div>${base ? `<div class="stat" style="color:${worse.length ? "var(--bad)" : "var(--good)"}">${worse.length} worse</div><div class="note">questions with lower recall than ${esc(names[0])}</div>` : '<div class="note">Pick another release to compare.</div>'}</div></div>
        <div class="tablewrap"><table><tr><th>Question type</th><th>Questions</th><th>Mean recall@10</th><th>All items found</th>${base ? "<th>Change</th>" : ""}</tr>${TYPES.map((t) => { const v = s.byType[t], d = base ? v.recall - base.byType[t].recall : 0; return `<tr><td>${t}</td><td class="mono">${v.n}</td><td class="mono">${(v.recall * 100).toFixed(1)}%</td><td class="mono">${v.full}/${v.n}</td>${base ? `<td><span class="pill ${d < -0.005 ? "bad" : d > 0.005 ? "good" : "info"}">${d >= 0 ? "+" : ""}${(d * 100).toFixed(1)} pts</span></td>` : ""}</tr>`; }).join("")}</table></div>
        <div class="row" style="margin-top:14px"><span class="label" style="margin:0">Misses</span><div class="tabs" id="ok-f" style="margin:0">${["all"].concat(TYPES).map((t) => `<button class="${t === filt ? "on" : ""}" data-t="${t}">${t}</button>`).join("")}</div></div>
        ${misses.slice(0, 25).map((r) => `<div class="case fail"><div class="meta">${r.q.id} · ${r.q.type} · recall ${r.hit.length}/${r.q.gold.length}${base && worse.includes(r) ? ' <span class="pill bad">worse than ' + esc(names[0]) + "</span>" : ""}</div><b>${esc(r.q.q)}</b>${r.missed.map((m) => `<div class="small mono"><span class="diff-del">missed</span> ${describe(BYID[m])}</div>`).join("")}</div>`).join("") || '<p class="small"><span class="pill good">no misses of this type</span></p>'}
        ${misses.length > 25 ? `<p class="note">Showing the 25 worst of ${misses.length}.</p>` : ""}`;
      document.querySelectorAll("#ok-f button").forEach((b) => (b.onclick = () => { filt = b.dataset.t; run(); }));
    };
    document.getElementById("ok-go").onclick = run;
    ta.value = JSON.stringify(OUTPUTS[cur]); drawTabs(); run();
  });
})();
