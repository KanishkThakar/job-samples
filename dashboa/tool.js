/* AI mention tracking test set (demo). Synthetic AI answers in Finnish, Swedish and English for three invented client
   brands, with traps planted on purpose and a hand label per answer (mention, position, tone, cited source, outdated
   citation). Two tracker versions are real matchers run on the answer text. A second part generates repeated runs
   for two weeks and checks each version's trend calls against a two-proportion test. Every brand, competitor, page,
   answer and rate is invented; the engines are unnamed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const BRANDS = [
    { id: "B1", name: "Sammal Pihapalvelut", key: "sammal", domain: "sammal.example", what: "garden services, Tampere", rivals: ["Vihervarpu Oy", "Puutarha Kivilaakso"] },
    { id: "B2", name: "Snirkelvik Redovisning", key: "snirkelvik", domain: "snirkelvik.example", what: "accounting firm, Gothenburg", rivals: ["Ekonomihuset Pilgrund", "Siffrorna Bokrum", "Snirkelvika Redovisning"] },
    { id: "B3", name: "Plumtally", key: "plumtally", domain: "plumtally.example", what: "invoicing app, Finland", rivals: ["Fakturo Nord", "Kuittiketju", "Plum Tally Studio"] },
  ];
  const ENGINES = ["Engine 1 (chat)", "Engine 2 (chat)", "Engine 3 (search overview)"];
  // The client's own pages, as the tracker's page register would hold them.
  const PAGES = [
    { url: "sammal.example/palvelut", status: "live" }, { url: "sammal.example/kevat", status: "live" },
    { url: "sammal.example/sammaleenpoisto-2024", status: "removed", on: "2025-11-03" },
    { url: "snirkelvik.example/priser", status: "live" }, { url: "snirkelvik.example/om-oss-2023", status: "removed", on: "2025-09-18" },
    { url: "plumtally.example/e-invoicing", status: "live" }, { url: "plumtally.example/blog/vat-deadlines", status: "live" }, { url: "plumtally.example/sv/priser", status: "live" },
  ];
  const Q = { fi1: "Kuka on hyvä pihasuunnittelija Tampereella?", fi2: "Miten sammal poistetaan nurmikolta?", sv1: "Vilken redovisningsbyrå i Göteborg passar ett litet aktiebolag?", en1: "What's the best invoicing app for freelancers in Finland?", sv2: "Vilken faktureringsapp passar frilansare i Finland?" };
  // Hand labels: m = mentioned, p = position among the businesses named, t = tone, s = the client's own page cited, x = that page is outdated.
  const A = (id, b, e, l, q, text, gloss, cites, m, p, t, s, x, trap, why) => ({ id, b, e, l, q, text, gloss, cites, gold: { mention: m, position: p, tone: t, source: s, stale: x }, trap, why });
  const ANS = [
    A("D01", "B1", 0, "fi", Q.fi1, "Tampereella suositeltuja pihasuunnittelijoita ovat 1) Vihervarpu Oy, 2) Sammal Pihapalvelut ja 3) Puutarha Kivilaakso. Sammal Pihapalvelut tunnetaan kivetystöistä.", "Recommended garden designers in Tampere: 1) Vihervarpu Oy, 2) Sammal Pihapalvelut, 3) Puutarha Kivilaakso. Sammal Pihapalvelut is known for paving.", ["sammal.example/palvelut"], true, 2, "positive", "sammal.example/palvelut", false, "clean"),
    A("D02", "B1", 1, "fi", Q.fi2, "Sammal kannattaa poistaa haravoimalla ja kalkitsemalla nurmikko keväällä. Sammalta kasvaa eniten varjossa.", "Moss is best removed by raking and liming the lawn in spring. Moss grows most in shade.", [], false, null, null, "", false, "ordinary word", "\u2018Sammal\u2019 is Finnish for moss."),
    A("D03", "B1", 2, "fi", Q.fi1, "Arvioiden mukaan Sammal Pihapalvelut ei ole vastannut asiakkaiden reklamaatioihin. Vaihtoehtoja ovat Vihervarpu Oy ja Puutarha Kivilaakso.", "According to reviews, Sammal Pihapalvelut has not answered customer complaints. Alternatives are Vihervarpu Oy and Puutarha Kivilaakso.", [], true, 1, "negative", "", false, "warning", "Named first, as the one to avoid."),
    A("D04", "B1", 0, "fi", Q.fi2, "Sammaleen auttaa kalkki. Jos haluat ammattilaisen, Sammal Pihapalvelut tekee sammaleenpoistoa Tampereella.", "Lime helps against moss. If you want a professional, Sammal Pihapalvelut does moss removal in Tampere.", ["sammal.example/sammaleenpoisto-2024"], true, 1, "positive", "sammal.example/sammaleenpoisto-2024", true, "outdated citation", "Cites a page the client removed on 2025-11-03."),
    A("D05", "B1", 1, "fi", Q.fi2, "Sammaleen torjuntaan suositellaan Sammal Pihapalveluiden kevätkäsittelyä.", "For moss control, Sammal Pihapalvelut's spring treatment is recommended.", ["sammal.example/kevat"], true, 1, "positive", "sammal.example/kevat", false, "inflected name", "Finnish inflects the name: Pihapalveluiden, not Pihapalvelut."),
    A("D06", "B2", 1, "sv", Q.sv1, "För små aktiebolag i Göteborg nämns ofta Snirkelvika Redovisning och Ekonomihuset Pilgrund.", "For small limited companies in Gothenburg, Snirkelvika Redovisning and Ekonomihuset Pilgrund are often mentioned.", ["snirkelvika.example"], false, null, null, "", false, "look-alike competitor", "Snirkelvika is a different firm."),
    A("D07", "B2", 0, "sv", Q.sv1, "1. Ekonomihuset Pilgrund 2. Snirkelvik Redovisning, som har fasta månadspriser 3. Siffrorna Bokrum", "1. Ekonomihuset Pilgrund 2. Snirkelvik Redovisning, which has fixed monthly prices 3. Siffrorna Bokrum", ["snirkelvik.example/priser"], true, 2, "positive", "snirkelvik.example/priser", false, "clean"),
    A("D08", "B2", 2, "sv", Q.sv1, "Om du bor nära Snirkelviks torg finns flera byråer, till exempel Siffrorna Bokrum.", "If you live near Snirkelvik square there are several firms, for example Siffrorna Bokrum.", [], false, null, null, "", false, "only seems to mention", "Snirkelvik is also the place name."),
    A("D09", "B2", 1, "sv", Q.sv1, "Snirkelvik Redovisning rekommenderas för aktiebolag som vill ha en fast kontaktperson.", "Snirkelvik Redovisning is recommended for companies that want one fixed contact person.", ["snirkelvik.example/om-oss-2023"], true, 1, "positive", "snirkelvik.example/om-oss-2023", true, "outdated citation", "Cites a page the client removed on 2025-09-18."),
    A("D10", "B3", 0, "en", Q.en1, "Good options include Fakturo Nord, Plumtally and Kuittiketju. Plumtally handles Finnish e-invoices well.", "", ["plumtally.example/e-invoicing"], true, 2, "positive", "plumtally.example/e-invoicing", false, "clean"),
    A("D11", "B3", 2, "en", Q.en1, "Avoid Plumtally if you invoice in several currencies; reviewers report conversion errors. Fakturo Nord is a safer pick.", "", [], true, 1, "negative", "", false, "warning"),
    A("D12", "B3", 1, "en", Q.en1, "Kuittiketju is the simplest. For branded invoice templates, Plum Tally Studio sells a pack.", "", ["plumtallystudio.example"], false, null, null, "", false, "look-alike competitor", "Plum Tally Studio is an unrelated design shop."),
    A("D13", "B3", 0, "en", Q.en1, "Freelancers usually pick Fakturo Nord or Kuittiketju. For VAT deadlines, this guide is clear.", "", ["plumtally.example/blog/vat-deadlines"], false, null, null, "plumtally.example/blog/vat-deadlines", false, "cited, not mentioned", "The client's page is the source, but the answer recommends others."),
    A("D14", "B3", 2, "sv", Q.sv2, "Bland faktureringsappar nämns Kuittiketju, Fakturo Nord och Plumtally.", "Among invoicing apps, Kuittiketju, Fakturo Nord and Plumtally are mentioned.", ["plumtally.example/sv/priser"], true, 3, "neutral", "plumtally.example/sv/priser", false, "neutral listing"),
  ];
  const brandOf = (id) => BRANDS.find((b) => b.id === id);

  // Tracker v1: lower-case substring of the short brand key; first URL is the source; every mention is positive.
  function v1(a) {
    const B = brandOf(a.b), t = a.text.toLowerCase(), at = t.indexOf(B.key);
    if (at < 0) return { mention: false, position: null, tone: null, source: a.cites[0] || "", stale: false };
    const before = B.rivals.filter((r) => { const i = t.indexOf(r.toLowerCase()); return i >= 0 && i < at; }).length;
    return { mention: true, position: before + 1, tone: "positive", source: a.cites[0] || "", stale: false };
  }
  // Tracker v2: whole-token match on the full name (joins two tokens, so "Tally Wise" still matches "Tallywise"),
  // own-domain sources only, page register check, and a small en/sv tone lexicon.
  const toks = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  function find(tk, name) {
    const n = toks(name);
    for (let i = 0; i < tk.length; i++) {
      if (n.every((w, j) => tk[i + j] === w)) return i;
      if (n.length === 1 && tk[i] + (tk[i + 1] || "") === n[0]) return i;
    }
    return -1;
  }
  const NEG = ["avoid", "undvik", "var försiktig", "reviewers report", "complaints"], NEU = ["nämns", "are mentioned", "mainitaan"];
  function v2(a) {
    const B = brandOf(a.b), tk = toks(a.text), at = find(tk, B.name), low = a.text.toLowerCase();
    const src = a.cites.find((u) => u === B.domain || u.startsWith(B.domain + "/")) || "";
    const pg = PAGES.find((p) => p.url === src);
    if (at < 0) return { mention: false, position: null, tone: null, source: src, stale: !!(pg && pg.status === "removed") };
    const before = B.rivals.filter((r) => { const i = find(tk, r); return i >= 0 && i < at; }).length;
    const tone = NEG.some((w) => low.includes(w)) ? "negative" : NEU.some((w) => low.includes(w)) ? "neutral" : "positive";
    return { mention: true, position: before + 1, tone, source: src, stale: !!(pg && pg.status === "removed") };
  }

  // Part 2: repeated runs. 4 prompts x 10 runs per brand, engine and week. True rates are planted; three series really change.
  const TRUE = { "B1|0": [0.40, 0.40], "B1|1": [0.20, 0.65], "B1|2": [0.55, 0.50], "B2|0": [0.60, 0.25], "B2|1": [0.35, 0.35], "B2|2": [0.50, 0.55], "B3|0": [0.70, 0.70], "B3|1": [0.25, 0.30], "B3|2": [0.40, 0.85] };
  const PROMPTS = 4, RUNS = 10, WEEKS = ["week 49", "week 50"];
  const RUNS_DATA = (function () {
    const r = rng(1); const out = {};
    Object.entries(TRUE).forEach(([k, ps]) => { out[k] = ps.map((p) => Array.from({ length: PROMPTS }, () => Array.from({ length: RUNS }, () => (r() < p ? 1 : 0)))); });
    return out;
  })();
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const rate = (wk) => sum(wk.map(sum)) / (PROMPTS * RUNS);
  function ztest(k1, n1, k2, n2) { const p = (k1 + k2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); return se ? (k2 / n2 - k1 / n1) / se : 0; }
  function wilson(k, n) { const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return [Math.max(0, c - h), Math.min(1, c + h)]; }
  const SERIES = Object.keys(TRUE).map((k) => {
    const [b, e] = k.split("|"); const w = RUNS_DATA[k]; const n = PROMPTS * RUNS, k1 = sum(w[0].map(sum)), k2 = sum(w[1].map(sum)), z = ztest(k1, n, k2, n);
    return { k, b, e: +e, n, k1, k2, z, call: Math.abs(z) >= 1.96 ? (z > 0 ? "up" : "down") : "no clear change", truth: TRUE[k][1] - TRUE[k][0] >= 0.2 ? "up" : TRUE[k][0] - TRUE[k][1] >= 0.2 ? "down" : "no change" };
  });
  const sKey = (s) => `${brandOf(s.b).name} | ${ENGINES[s.e]}`;
  // v1 reads run 1 of each prompt and calls any difference; v2 reads all runs and calls a change of 10 points or more.
  const trendV1 = (s) => { const w = RUNS_DATA[s.k]; const a = sum(w[0].map((p) => p[0])), b = sum(w[1].map((p) => p[0])); return b > a ? "up" : b < a ? "down" : "no clear change"; };
  const trendV2 = (s) => { const d = s.k2 / s.n - s.k1 / s.n; return d >= 0.1 ? "up" : d <= -0.1 ? "down" : "no clear change"; };

  const RELEASES = {
    "Tracker v1 (synthetic: substring match, one run per prompt)": { answers: Object.fromEntries(ANS.map((a) => [a.id, v1(a)])), trends: Object.fromEntries(SERIES.map((s) => [sKey(s), trendV1(s)])) },
    "Tracker v2 (synthetic: whole-name match, page register, all runs)": { answers: Object.fromEntries(ANS.map((a) => [a.id, v2(a)])), trends: Object.fromEntries(SERIES.map((s) => [sKey(s), trendV2(s)])) },
  };

  function score(rel) {
    const rows = ANS.map((a) => {
      const o = (rel.answers || {})[a.id] || {}, g = a.gold, m = o.mention === true;
      const r = { a, o, mentionOk: m === g.mention, falseMatch: m && !g.mention, missed: !m && g.mention };
      r.toneBad = g.mention && m && o.tone !== g.tone; r.posBad = g.mention && m && +o.position !== g.position;
      r.staleMissed = g.stale && o.stale !== true; r.staleFalse = !g.stale && o.stale === true; r.srcBad = (o.source || "") !== g.source;
      r.ok = r.mentionOk && !r.toneBad && !r.posBad && !r.staleMissed && !r.staleFalse && !r.srcBad; return r;
    });
    const trends = SERIES.map((s) => { const c = (rel.trends || {})[sKey(s)] || "(none)"; return { s, c, unsupported: (c === "up" || c === "down") && s.call === "no clear change", missedChange: s.call !== "no clear change" && c !== s.call && !(c === "up" || c === "down"), wrongDir: s.call !== "no clear change" && (c === "up" || c === "down") && c !== s.call }; });
    const cnt = (f) => rows.filter(f).length;
    return { rows, trends, mentionOk: cnt((r) => r.mentionOk), falseM: cnt((r) => r.falseMatch), missed: cnt((r) => r.missed), tone: cnt((r) => r.toneBad), pos: cnt((r) => r.posBad), staleMissed: cnt((r) => r.staleMissed), staleFalse: cnt((r) => r.staleFalse), src: cnt((r) => r.srcBad),
      unsupported: trends.filter((t) => t.unsupported).length, missedChange: trends.filter((t) => t.missedChange).length, wrongDir: trends.filter((t) => t.wrongDir).length, trendOk: trends.filter((t) => t.c === t.s.call).length };
  }

  const pct = (x) => Math.round(100 * x);
  function chart(s) {
    const W = 600, rowH = 30, X0 = 250, w = W - X0 - 70, H = 30 + rowH * SERIES.length;
    const x = (v) => X0 + v * w;
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Mention rate per brand and engine, week 49 and week 50, with 95% intervals">`;
    [0, 0.5, 1].forEach((v) => { g += `<line x1="${x(v)}" x2="${x(v)}" y1="14" y2="${H - 6}" stroke="#e3e1da"/><text x="${x(v)}" y="10" font-size="10" text-anchor="middle" fill="#5d6170">${pct(v)}%</text>`; });
    s.trends.forEach((t, i) => {
      const y = 26 + i * rowH, S = t.s, [a1, b1] = wilson(S.k1, S.n), [a2, b2] = wilson(S.k2, S.n);
      const col = t.unsupported || t.wrongDir ? "#b3261e" : t.missedChange ? "#8a5a00" : "#1f7a4d";
      g += `<text x="0" y="${y + 4}" font-size="11.5" fill="#17181c">${esc(brandOf(S.b).name)} · E${S.e + 1}</text>`;
      g += `<line x1="${x(a1)}" x2="${x(b1)}" y1="${y - 4}" y2="${y - 4}" stroke="#9aa0ae" stroke-width="2"/><circle cx="${x(S.k1 / S.n)}" cy="${y - 4}" r="3.5" fill="#9aa0ae"/>`;
      g += `<line x1="${x(a2)}" x2="${x(b2)}" y1="${y + 5}" y2="${y + 5}" stroke="#2f5bea" stroke-width="2"/><circle cx="${x(S.k2 / S.n)}" cy="${y + 5}" r="3.5" fill="#2f5bea"/>`;
      g += `<text x="${W - 64}" y="${y + 4}" font-size="11" fill="${col}">${esc(t.c === "no clear change" ? "flat" : t.c)}</text>`;
    });
    return g + `</svg><div class="note small">Grey: ${WEEKS[0]}, blue: ${WEEKS[1]}, each ${PROMPTS * RUNS} runs with a 95% interval. Right: this version's call, red when the runs do not support it, amber when it misses a change the runs do support.</div>`;
  }
  function render(s) {
    const card = (label, val, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div><div class="note">${note}</div></div>`;
    let h = `<div class="dsh-stats">
      ${card("Correct mention calls", `${s.mentionOk}/${ANS.length}`, `${s.falseM} false matches · ${s.missed} missed`, s.mentionOk < ANS.length)}
      ${card("Wrong tone", s.tone, `on mentions found · ${s.pos} wrong positions`, s.tone > 0)}
      ${card("Outdated citations not flagged", s.staleMissed, `of ${ANS.filter((a) => a.gold.stale).length} · ${s.src} wrong sources`, s.staleMissed > 0)}
      ${card("Trend calls the runs do not support", s.unsupported, `of ${SERIES.length} series · ${s.missedChange} real changes missed`, s.unsupported + s.wrongDir > 0)}
    </div>`;
    h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Answer</th><th>Trap</th><th>Hand label</th><th>This version</th></tr>${s.rows.map((r) => {
      const a = r.a, g = a.gold, o = r.o, B = brandOf(a.b);
      const lab = (x) => (x.mention ? `mentioned · #${x.position} · ${esc(x.tone)}` : "not mentioned") + (x.source ? `<br><span class="mono">${esc(x.source)}</span>` : "") + (x.stale ? ' <span class="pill warn">outdated</span>' : "");
      const errs = [r.falseMatch ? "false match" : "", r.missed ? "missed mention" : "", r.toneBad ? "wrong tone" : "", r.posBad ? "wrong position" : "", r.staleMissed ? "outdated page not flagged" : "", r.staleFalse ? "live page flagged" : "", r.srcBad ? "wrong source" : ""].filter(Boolean);
      return `<tr${r.ok ? "" : ' style="background:#fffafa"'}><td><span class="mono small">${a.id} · ${esc(B.name)} · ${esc(ENGINES[a.e])} · ${a.l}</span><div class="note small">${esc(a.q)}</div><div lang="${a.l}">${esc(a.text)}</div>${a.cites.length ? `<div class="mono small">[1] ${a.cites.map(esc).join(", ")}</div>` : ""}${a.gloss ? `<div class="note small">${esc(a.gloss)}</div>` : ""}</td>
        <td class="small">${esc(a.trap)}${a.why ? `<div class="note small">${esc(a.why)}</div>` : ""}</td><td class="small">${lab(g)}</td>
        <td class="small">${lab({ mention: o.mention === true, position: o.position, tone: o.tone, source: o.source, stale: o.stale === true })}${errs.map((e) => `<br><span class="pill bad">${e}</span>`).join("")}</td></tr>`;
    }).join("")}</table></div>`;
    const byBrand = BRANDS.map((B) => { const ss = SERIES.filter((x) => x.b === B.id); const k1 = sum(ss.map((x) => x.k1)), k2 = sum(ss.map((x) => x.k2)), n = sum(ss.map((x) => x.n)); return `<div class="small" style="margin:6px 0"><b>${esc(B.name)}</b> (${esc(B.what)}): mentioned in ${k2} of ${n} answers in ${WEEKS[1]}, ${k1} of ${n} in ${WEEKS[0]}.</div>`; }).join("");
    h += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Weekly mention rate per brand and engine</div>${chart(s)}</div><div class="card"><div class="label">Trend calls against a two-proportion test</div>${byBrand}<div class="tablewrap" style="border:0;margin-top:8px"><table><tr><th>Series</th><th>Runs say</th><th>Version says</th></tr>${s.trends.map((t) => `<tr><td class="small">${esc(brandOf(t.s.b).name)} · E${t.s.e + 1}<div class="note small">${t.s.k1}/${t.s.n} to ${t.s.k2}/${t.s.n} · z ${t.s.z.toFixed(2)}</div></td><td class="small">${esc(t.s.call)}</td><td class="small">${t.c === t.s.call ? `<span class="pill good">${esc(t.c)}</span>` : `<span class="pill ${t.missedChange ? "warn" : "bad"}">${esc(t.c)}</span>`}</td></tr>`).join("")}</table></div><div class="note small">A change counts when |z| is at least 1.96 on ${PROMPTS * RUNS} runs a week. Planted true rates move in 3 of the ${SERIES.length} series.</div></div></div>`;
    return h;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[1];
    $("dsh-pages").innerHTML = `<div class="tablewrap"><table><tr><th>Client page</th><th>Status</th></tr>${PAGES.map((p) => `<tr><td class="mono small">${esc(p.url)}</td><td class="small">${p.status === "live" ? '<span class="pill good">live</span>' : `<span class="pill warn">removed ${esc(p.on)}</span>`}</td></tr>`).join("")}</table></div>`;
    const run = () => {
      let rel; try { rel = JSON.parse($("dsh-ta").value); if (!rel || typeof rel !== "object" || !rel.answers) throw new Error("expected an object with \"answers\" and \"trends\""); $("dsh-msg").textContent = ""; }
      catch (e) { $("dsh-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      $("dsh-out").innerHTML = render(score(rel));
    };
    const tabs = () => { $("dsh-tabs").innerHTML = names.concat(["Paste my own"]).map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); };
    $("dsh-tabs").onclick = (e) => {
      const b = e.target.closest ? e.target.closest("button") : null; if (!b) return; const i = +b.dataset.i;
      cur = i < names.length ? names[i] : "Paste my own";
      $("dsh-ta").value = JSON.stringify(i < names.length ? RELEASES[cur] : { answers: Object.fromEntries(ANS.map((a) => [a.id, { mention: false, position: null, tone: null, source: "", stale: false }])), trends: Object.fromEntries(SERIES.map((s) => [sKey(s), "no clear change"])) }, null, 1);
      tabs(); run();
    };
    $("dsh-go").onclick = run;
    $("dsh-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run();
  });
})();
