/* Per-language caption accuracy benchmark (demo). A fixed set of event-style reference transcripts in five
   languages with names, jargon, numbers, accented speech and crosstalk; synthetic outputs from three models and one
   model update; scoring by word error rate (Levenshtein alignment), name accuracy, number accuracy and latency; a
   routing table and an update check. All transcripts, names and model outputs are invented, and the model outputs
   are generated from seeded error profiles, not from real speech recognisers. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const LANGS = { en: "English", es: "Spanish", fr: "French", de: "German", pt: "Portuguese" };
  // Names are wrapped in {braces}. Tags: names, jargon (with numbers), accent, crosstalk.
  const CLIPS = {
    en: [["names", "Please welcome {Tavio Quenzel} from {Brightwick} and {Orla Vennix} who will open the session on regional growth"],
      ["jargon", "Our median end to end latency dropped to 840 milliseconds across 12 venues and 3 caption languages last quarter"],
      ["accent", "We moved the panel to hall 3 because the projector in the main room failed twice before lunch"],
      ["crosstalk", "So the budget for next year sorry go ahead no you first the budget is 2.4 million for {Halvorine}"]],
    es: [["names", "Damos la bienvenida a {Orsabel Frinn} directora de operaciones en {Velqueta} que presentará los resultados con {Ruperto Calvande}"],
      ["jargon", "La tasa de error bajó al 4 por ciento en 18 idiomas durante la prueba de marzo con 2 servidores"],
      ["accent", "El salón de la segunda planta ya está lleno así que abrimos la sala 5 para el público de la tarde"],
      ["crosstalk", "Antes de las preguntas perdón sí claro adelante quería decir que el plazo de {Velqueta} termina el 30 de junio"]],
    fr: [["names", "Nous accueillons maintenant {Dromi Katsuwel} fondatrice de {Mervanthe} et {Achille Brostrand} pour la table ronde sur la traduction"],
      ["jargon", "Le flux est encodé à 6 mégabits avec un délai de 2 secondes entre la scène et les 4 écrans de sous-titres"],
      ["accent", "La conférence de demain commence à 9 heures dans le grand amphithéâtre près de l'entrée nord du bâtiment"],
      ["crosstalk", "Je pense que pardon vas-y non toi d'abord je pense que {Mervanthe} a besoin de 3 interprètes de plus"]],
    de: [["names", "Begrüßen Sie mit mir {Elvane Moritch} und {Gustrav Pellinger} von {Quorvatek} zur Eröffnung des zweiten Tages"],
      ["jargon", "Die Untertitel laufen mit einer Verzögerung von 1,5 Sekunden über 4 Kanäle für {Quorvatek} gleichzeitig"],
      ["accent", "Wegen des Zugausfalls beginnt die Podiumsdiskussion mit {Ilske Narbuth} erst um 14 Uhr im Saal 7 im Erdgeschoss"],
      ["crosstalk", "Also das Budget Entschuldigung bitte sprich weiter nein du zuerst das Budget liegt bei 3 Millionen Euro"]],
    pt: [["names", "Recebemos agora {Ilvo Brandesco} da {Senquaria} e {Tainá Merovelle} que vão falar sobre legendagem ao vivo"],
      ["jargon", "A latência média ficou em 920 milissegundos nos 7 eventos do último trimestre com 2 idiomas por sala"],
      ["accent", "O auditório do segundo andar está cheio por isso abrimos a sala 4 para os participantes da tarde"],
      ["crosstalk", "Sobre o orçamento desculpa pode falar não você primeiro o orçamento da {Senquaria} é de 1,8 milhão"]],
  };
  const norm = (w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  // Reference tokens with flags: {w, name, num}.
  function refTokens(text) {
    const out = []; let inName = false;
    for (let raw of text.replace(/'/g, "' ").split(/\s+/)) {
      if (raw.startsWith("{")) { inName = true; raw = raw.slice(1); }
      const end = raw.endsWith("}"); if (end) raw = raw.slice(0, -1);
      const w = norm(raw); if (w) out.push({ w, name: inName, num: /\d/.test(w) });
      if (end) inName = false;
    }
    return out;
  }
  // Synthetic models: per-language substitution rate, name and number error rates, crosstalk span drop rate, latency (ms).
  const P = (base, name, num, xt, lat) => ({ base, name, num, xt, lat });
  const MODELS = {
    "Model A": { seed: 11, acc: 2.2, en: P(0.05, 0.25, 0.10, 0.5, 620), es: P(0.07, 0.30, 0.10, 0.6, 650), fr: P(0.08, 0.35, 0.12, 0.6, 640), de: P(0.09, 0.30, 0.15, 0.7, 660), pt: P(0.08, 0.30, 0.12, 0.6, 700) },
    "Model B": { seed: 23, acc: 1.6, en: P(0.04, 0.15, 0.05, 0.3, 1150), es: P(0.04, 0.15, 0.05, 0.4, 1180), fr: P(0.05, 0.20, 0.06, 0.4, 1200), de: P(0.07, 0.10, 0.05, 0.3, 1220), pt: P(0.06, 0.20, 0.08, 0.4, 1250) },
    "Model C": { seed: 37, acc: 1.3, en: P(0.02, 0.10, 0.03, 0.2, 1900), es: P(0.03, 0.12, 0.04, 0.3, 1950), fr: P(0.06, 0.15, 0.05, 0.4, 2000), de: P(0.07, 0.15, 0.08, 0.5, 2050), pt: P(0.07, 0.25, 0.08, 0.5, 2100) },
    "Model B v2": { seed: 23, acc: 1.5, en: P(0.03, 0.15, 0.05, 0.3, 1100), es: P(0.03, 0.15, 0.05, 0.3, 1120), fr: P(0.035, 0.20, 0.06, 0.3, 1150), de: P(0.015, 0.25, 0.15, 0.3, 1160), pt: P(0.05, 0.20, 0.08, 0.4, 1200) },
  };
  const FILL = { en: ["uh", "the", "and"], es: ["eh", "de", "y"], fr: ["euh", "de", "et"], de: ["äh", "und", "die"], pt: ["é", "de", "e"] };
  const VOW = "aeiou";
  function misspell(w, r) {
    const map = { q: "k", k: "c", c: "k", v: "w", w: "v", b: "p", t: "d", g: "k", z: "s", s: "z" };
    const k = Math.floor(r() * 3);
    if (k === 0 && map[w[0]]) return map[w[0]] + w.slice(1);
    if (k === 1 && w.length > 4) { const i = 1 + Math.floor(r() * (w.length - 2)); return w.slice(0, i) + w.slice(i + 1); }
    const idx = [...w].map((c, i) => (VOW.includes(c) ? i : -1)).filter((i) => i >= 0); if (!idx.length) return w + "e";
    const i = idx[Math.floor(r() * idx.length)]; const nv = VOW[(VOW.indexOf(w[i]) + 1 + Math.floor(r() * 4)) % 5]; return w.slice(0, i) + nv + w.slice(i + 1);
  }
  function wrongNumber(w, r) { const ds = [...w].map((c, i) => (/\d/.test(c) ? i : -1)).filter((i) => i >= 0); const i = ds[Math.floor(r() * ds.length)]; return w.slice(0, i) + ((+w[i] + 1 + Math.floor(r() * 8)) % 10) + w.slice(i + 1); }
  // Generate one model's hypothesis for one clip. Every token draws from its own seeded stream, so two versions of a
  // model with the same seed hear the "same audio": a lower error rate removes errors and a higher one adds them.
  function hypothesis(model, lang, ci) {
    const M = MODELS[model], p = M[lang], [tag, text] = CLIPS[lang][ci], li = Object.keys(LANGS).indexOf(lang);
    const cr = rng(M.seed * 1000 + li * 50 + ci), ref = refTokens(text), out = [], base = p.base * (tag === "accent" ? M.acc : 1);
    const spanStart = 3 + Math.floor(cr() * 4), spanLen = 2 + Math.floor(cr() * 3), spanU = cr(); // overlap span lost in crosstalk
    ref.forEach((t, i) => {
      const r = rng(M.seed * 100000 + li * 5000 + ci * 200 + i), u = r(), u2 = r();
      if (tag === "crosstalk" && spanU < p.xt && i >= spanStart && i < spanStart + spanLen) return;
      if (t.name) { out.push(u < p.name ? misspell(t.w, r) : t.w); return; }
      if (t.num) { out.push(u < p.num ? wrongNumber(t.w, r) : t.w); return; }
      if (u < base) out.push(misspell(t.w, r)); else if (u < base * 1.5) { /* deletion */ } else out.push(t.w);
      if (u2 < base * 0.3) out.push(FILL[lang][Math.floor(r() * 3)]);
    });
    return out;
  }
  // Levenshtein alignment with backtrace: ops of {op: "=", "s", "d", "i", ref, hyp}.
  function align(ref, hyp) {
    const n = ref.length, m = hyp.length, D = Array.from({ length: n + 1 }, (_, i) => [i].concat(Array(m).fill(0)));
    for (let j = 1; j <= m; j++) D[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (ref[i - 1].w === hyp[j - 1] ? 0 : 1));
    const ops = []; let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (ref[i - 1].w === hyp[j - 1] ? 0 : 1)) { ops.push({ op: ref[i - 1].w === hyp[j - 1] ? "=" : "s", ref: ref[i - 1], hyp: hyp[j - 1] }); i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push({ op: "d", ref: ref[i - 1] }); i--; }
      else { ops.push({ op: "i", hyp: hyp[j - 1] }); j--; }
    }
    return { ops: ops.reverse(), dist: D[n][m] };
  }
  function latencies(model, lang) { const M = MODELS[model], r = rng(M.seed * 7 + Object.keys(LANGS).indexOf(lang) + 999); return Array.from({ length: 80 }, () => M[lang].lat * Math.exp(0.22 * gauss(r))).sort((a, b) => a - b); }
  const pct = (a, q) => a[Math.min(a.length - 1, Math.floor(q * a.length))];
  // Score a model on one language: corpus WER, name and number accuracy, latency p50/p95, per-tag WER.
  function evaluate(model, lang) {
    let errs = 0, words = 0, nameOk = 0, names = 0, numOk = 0, nums = 0; const tags = {}, clips = [];
    CLIPS[lang].forEach((c, ci) => {
      const ref = refTokens(c[1]), hyp = hypothesis(model, lang, ci), a = align(ref, hyp);
      errs += a.dist; words += ref.length; tags[c[0]] = a.dist / ref.length; clips.push({ ref, hyp, a });
      for (const o of a.ops) if (o.ref) { if (o.ref.name) { names++; if (o.op === "=") nameOk++; } if (o.ref.num) { nums++; if (o.op === "=") numOk++; } }
    });
    const L = latencies(model, lang);
    return { wer: errs / words, errs, words, name: nameOk / names, nameOk, names, num: numOk / nums, numOk, nums, p50: pct(L, 0.5), p95: pct(L, 0.95), tags, clips };
  }
  const RES = {}; for (const m of Object.keys(MODELS)) { RES[m] = {}; for (const l of Object.keys(LANGS)) RES[m][l] = evaluate(m, l); }
  const f1 = (x) => (100 * x).toFixed(1) + "%", f0 = (x) => Math.round(100 * x) + "%";
  const COLORS = { "Model A": "#8b93a7", "Model B": "#c08a2c", "Model C": "#5a9b78", "Model B v2": "#2f5bea" };

  function chart(models) {
    const langs = Object.keys(LANGS), W = 640, H = 230, L = 40, B = 28, T = 10, gw = (W - L - 10) / langs.length, bw = (gw - 16) / models.length;
    const hi = Math.max(...models.flatMap((m) => langs.map((l) => RES[m][l].wer))) * 1.15, y = (v) => T + (1 - v / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Word error rate by language and model">`;
    for (let i = 0; i <= 4; i++) { const v = (hi * i) / 4; s += `<line x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${(100 * v).toFixed(0)}%</text>`; }
    langs.forEach((l, li) => {
      models.forEach((m, mi) => { const x = L + li * gw + 8 + mi * bw, v = RES[m][l].wer; s += `<rect x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${(H - B - y(v)).toFixed(1)}" fill="${COLORS[m]}"><title>${m} · ${LANGS[l]} · WER ${f1(v)}</title></rect>`; });
      s += `<text x="${L + li * gw + gw / 2}" y="${H - 9}" font-size="12" text-anchor="middle" fill="#5d6170">${LANGS[l]}</text>`;
    });
    return s + `</svg><div class="row small" style="gap:14px">${models.map((m) => `<span><span style="display:inline-block;width:11px;height:11px;background:${COLORS[m]};vertical-align:middle;border-radius:2px"></span> ${m}</span>`).join("")}</div>`;
  }
  function diffHtml(a) {
    return a.ops.map((o) => o.op === "=" ? esc(o.hyp) : o.op === "s" ? `<span class="diff-del">${esc(o.ref.w)}</span><span class="diff-add">${esc(o.hyp)}</span>` : o.op === "d" ? `<span class="diff-del">${esc(o.ref.w)}</span>` : `<span class="diff-add">+${esc(o.hyp)}</span>`).join(" ");
  }
  function render() {
    const $ = (id) => document.getElementById(id);
    const budget = +$("l21-budget").value, set = $("l21-set").value; $("l21-budget-v").textContent = budget;
    const models = set === "v2" ? ["Model A", "Model B v2", "Model C"] : ["Model A", "Model B", "Model C"];
    $("l21-chart").innerHTML = `<div class="label">Word error rate by language (all ${CLIPS.en.length} clips per language)</div>` + chart(models);
    const rows = Object.keys(LANGS).map((l) => {
      const ok = models.filter((m) => RES[m][l].p95 <= budget), win = ok.slice().sort((a, b) => RES[a][l].wer - RES[b][l].wer || RES[a][l].p95 - RES[b][l].p95)[0];
      return `<tr><td><b>${LANGS[l]}</b></td>${models.map((m) => { const r = RES[m][l]; return `<td class="small mono"${m === win ? ' style="background:var(--accent-soft)"' : ""}>WER ${f1(r.wer)}<br>names ${r.nameOk}/${r.names} · nums ${r.numOk}/${r.nums}<br><span${r.p95 > budget ? ' style="color:var(--bad)"' : ""}>p95 ${Math.round(r.p95)} ms</span></td>`; }).join("")}<td>${win ? `<span class="pill good">${win}</span>` : '<span class="pill bad">none within budget</span>'}</td></tr>`;
    }).join("");
    $("l21-route").innerHTML = `<div class="tablewrap"><table><tr><th>Language</th>${models.map((m) => `<th>${m}</th>`).join("")}<th>Route to</th></tr>${rows}</table></div><p class="small note">Route to: lowest WER among models whose p95 latency is within ${budget} ms; ties go to the faster model.</p>`;
    // Update check: Model B -> Model B v2.
    const agg = (m) => { let e = 0, w = 0; for (const l of Object.keys(LANGS)) { e += RES[m][l].errs; w += RES[m][l].words; } return e / w; };
    const up = Object.keys(LANGS).map((l) => { const a = RES["Model B"][l], b = RES["Model B v2"][l], dW = b.wer - a.wer, dN = b.name - a.name, dU = b.num - a.num, bad = dW < 0 && (dN < 0 || dU < 0);
      return `<tr><td>${LANGS[l]}</td><td class="mono">${f1(a.wer)} → ${f1(b.wer)}</td><td class="mono">${a.nameOk}/${a.names} → ${b.nameOk}/${b.names}</td><td class="mono">${a.numOk}/${a.nums} → ${b.numOk}/${b.nums}</td><td>${bad ? '<span class="pill bad">WER better, names or numbers worse</span>' : dW > 0 ? '<span class="pill warn">WER worse</span>' : dN < 0 || dU < 0 ? '<span class="pill warn">names or numbers worse</span>' : '<span class="pill good">no regression</span>'}</td></tr>`; }).join("");
    $("l21-update").innerHTML = `<div class="row" style="gap:20px;margin-bottom:10px"><div><div class="label">All languages, Model B</div><div class="stat">${f1(agg("Model B"))}</div></div><div><div class="label">All languages, Model B v2</div><div class="stat">${f1(agg("Model B v2"))}</div></div></div><div class="tablewrap"><table><tr><th>Language</th><th>WER</th><th>Names right</th><th>Numbers right</th><th>Verdict</th></tr>${up}</table></div>`;
    const lang = $("l21-lang").value, ci = +$("l21-clip").value, clip = CLIPS[lang][ci];
    $("l21-clipview").innerHTML = `<div class="small"><span class="pill info">${clip[0]}</span> <b>Reference:</b> ${esc(clip[1].replace(/[{}]/g, ""))}</div>` + models.map((m) => { const c = RES[m][lang].clips[ci]; return `<div class="case"><div class="meta">${m} · ${c.a.dist} errors in ${c.ref.length} words (WER ${f1(c.a.dist / c.ref.length)})</div><div class="small">${diffHtml(c.a)}</div></div>`; }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("l21-lang").innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    $("l21-clip").innerHTML = CLIPS.en.map((c, i) => `<option value="${i}">Clip ${i + 1}: ${c[0]}</option>`).join("");
    ["l21-budget", "l21-set", "l21-lang", "l21-clip"].forEach((id) => ($(id).oninput = render));
    render();
  });
})();
