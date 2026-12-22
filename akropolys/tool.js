/* Multilingual catalogue answer test set (demo). An invented catalogue with three sections (property listings, a
   small shop with live prices and stock, and local news) and twelve questions in English, Urdu, Korean, Japanese and
   Hindi, with hard cases planted on purpose: code-mixed queries, a budget in another currency, listings that changed
   this morning, questions the catalogue cannot answer, a swapped-in compact model, and plain lookups. Every question
   is marked by hand with the right item and the exact reply value, or with the no-answer reply. Each pipeline version
   is a set of behaviours that runs the question against the catalogue; replies are scored for wrong items, stale
   values, wrong values and invented answers per language. All names, prices and news items are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Fixed test exchange rates, whole units per 1 USD. Placeholders for the demo, not market rates.
  const RATE = { USD: 1, KRW: 1400, JPY: 150, PKR: 280 };
  const SYM = { USD: "$", KRW: "₩", JPY: "¥", PKR: "Rs " };
  const NOW = "2026-12-22 11:00", SNAP = "2026-12-22 06:00";

  // Invented catalogue. Prices in US cents. `was` holds the value in the 06:00 index snapshot when it changed later.
  const ITEMS = [
    { id: "H01", sec: "property", name: { en: "Harbourline Residences 2BR", ur: "ہاربر لائن ریزیڈنسز 2 بیڈروم", ko: "하버라인 레지던스 2룸", ja: "ハーバーライン・レジデンス 2LDK", hi: "हार्बरलाइन रेज़िडेंसेज़ 2BR" }, building: "Harbourline Residences", district: "Harbourline", beds: 2, area: 84, price: 41200000 },
    { id: "H02", sec: "property", name: { en: "Harbourline Residences 3BR", ur: "ہاربر لائن ریزیڈنسز 3 بیڈروم", ko: "하버라인 레지던스 3룸", ja: "ハーバーライン・レジデンス 3LDK", hi: "हार्बरलाइन रेज़िडेंसेज़ 3BR" }, building: "Harbourline Residences", district: "Harbourline", beds: 3, area: 112, price: 53850000 },
    { id: "H03", sec: "property", name: { en: "Saffron Heights 2BR", ur: "سیفرن ہائٹس 2 بیڈروم", ko: "사프론 하이츠 2룸", ja: "サフロン・ハイツ 2LDK", hi: "सैफ़रन हाइट्स 2BR" }, building: "Saffron Heights", district: "Cedar Ridge", beds: 2, area: 78, price: 35175000 },
    { id: "H04", sec: "property", name: { en: "Saffron Heights 1BR", ur: "سیفرن ہائٹس 1 بیڈروم", ko: "사프론 하이츠 1룸", ja: "サフロン・ハイツ 1LDK", hi: "सैफ़रन हाइट्स 1BR" }, building: "Saffron Heights", district: "Cedar Ridge", beds: 1, area: 52, price: 26890000 },
    { id: "H05", sec: "property", name: { en: "Mill Quarter Loft 3BR", ur: "مل کوارٹر لافٹ 3 بیڈروم", ko: "밀 쿼터 로프트 3룸", ja: "ミル・クォーター・ロフト 3LDK", hi: "मिल क्वार्टर लॉफ़्ट 3BR" }, building: "Mill Quarter Loft", district: "Old Mill", beds: 3, area: 96, price: 38940000, was: { price: 40200000 }, changed: "2026-12-22 10:12" },
    { id: "H06", sec: "property", name: { en: "Cedar Ridge Terrace 3BR", ur: "سیڈر رج ٹیرس 3 بیڈروم", ko: "시더 리지 테라스 3룸", ja: "シーダー・リッジ・テラス 3LDK", hi: "सीडर रिज टैरेस 3BR" }, building: "Cedar Ridge Terrace", district: "Cedar Ridge", beds: 3, area: 101, price: 45525000 },
    { id: "L01", sec: "live", name: { en: "Brindlewick electric kettle 1.7 L", ur: "برنڈل وک الیکٹرک کیتلی 1.7 لیٹر", ko: "브린들윅 전기 주전자 1.7 L", ja: "ブリンドルウィック 電気ケトル 1.7 L", hi: "ब्रिंडलविक इलेक्ट्रिक केतली 1.7 L" }, product: "kettle", price: 4890, stock: 14 },
    { id: "L02", sec: "live", name: { en: "Tovanne rice cooker 5-cup", ur: "ٹووان رائس کُکر 5 کپ", ko: "토반 밥솥 5컵", ja: "トヴァン 炊飯器 5合", hi: "टोवान राइस कुकर 5 कप" }, product: "rice cooker", price: 7900, stock: 9, was: { price: 8900 }, changed: "2026-12-22 10:40" },
    { id: "L03", sec: "live", name: { en: "Quillmere desk lamp", ur: "کوئل میئر ڈیسک لیمپ", ko: "퀼미어 책상 조명", ja: "クイルミア デスクライト", hi: "क्विलमियर डेस्क लैंप" }, product: "desk lamp", price: 3450, stock: 0, was: { stock: 6 }, changed: "2026-12-22 10:05" },
    { id: "N01", sec: "news", name: { en: "Lumora metro line 3 opening date set", ur: "لومورا میٹرو لائن 3 کے افتتاح کی تاریخ طے", ko: "루모라 지하철 3호선 개통일 확정", ja: "ルモラ地下鉄3号線の開業日が決定", hi: "लुमोरा मेट्रो लाइन 3 के खुलने की तारीख तय" }, topic: "metro line 3", date: "2026-12-18" },
    { id: "N02", sec: "news", name: { en: "Harbourline market adds Sunday hours", ur: "ہاربر لائن مارکیٹ اب اتوار کو بھی کھلے گی", ko: "하버라인 시장 일요일 영업 시작", ja: "ハーバーライン市場が日曜営業を開始", hi: "हार्बरलाइन बाज़ार अब रविवार को भी खुलेगा" }, topic: "market hours", date: "2026-12-20" }];
  const byId = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
  const LANGS = { en: "English", ur: "Urdu", ko: "Korean", ja: "Japanese", hi: "Hindi" };

  // Twelve questions. parts = the question cut into words, each with the catalogue constraint it carries (or none).
  // gold = hand-marked right item and exact reply value; null item means the right reply is "no answer".
  const QS = [
    { id: "Q01", lang: "en", kind: "plain lookup", sec: "property", ask: "price", cur: "USD", parts: [["What", 0], ["is", 0], ["the", 0], ["price", 0], ["of", 0], ["Harbourline Residences", { building: "Harbourline Residences" }], ["2BR?", { beds: 2 }]], gold: { item: "H01", value: "$412,000.00" } },
    { id: "Q02", lang: "en", kind: "no answer", sec: "property", ask: "price", cur: "USD", parts: [["Price", 0], ["of", 0], ["a", 0], ["4 bedroom", { beds: 4 }], ["flat", 0], ["in", 0], ["Old Mill?", { district: "Old Mill" }]], gold: { item: null } },
    { id: "Q03", lang: "en", kind: "changed this morning", sec: "property", ask: "price", cur: "USD", parts: [["How", 0], ["much", 0], ["is", 0], ["the", 0], ["Mill Quarter Loft?", { building: "Mill Quarter Loft" }]], gold: { item: "H05", value: "$389,400.00" } },
    { id: "Q04", lang: "ur", kind: "code-mixed", sec: "property", ask: "price", cur: "PKR", parts: [["Saffron Heights", { building: "Saffron Heights" }], ["میں", 0], ["2 bedroom", { beds: 2 }], ["والے", 0], ["فلیٹ", 0], ["کی", 0], ["قیمت", 0], ["کیا", 0], ["ہے؟", 0]], gold: { item: "H03", value: "Rs 98,490,000" } },
    { id: "Q05", lang: "ur", kind: "plain lookup", sec: "property", ask: "price", cur: "PKR", parts: [["ہاربر لائن ریزیڈنسز", { building: "Harbourline Residences" }], ["میں", 0], ["3 بیڈروم", { beds: 3 }], ["کی", 0], ["قیمت", 0], ["بتائیں", 0]], gold: { item: "H02", value: "Rs 150,780,000" } },
    { id: "Q06", lang: "ko", kind: "other currency", sec: "property", ask: "price", cur: "KRW", sort: "area", parts: [["₩600,000,000", { max: { amt: 600000000, cur: "KRW" } }], ["이하", 0], ["3룸", { beds: 3 }], ["중에서", 0], ["가장", 0], ["넓은", 0], ["집은?", 0]], gold: { item: "H05", value: "₩545,160,000" } },
    { id: "Q07", lang: "ko", kind: "plain lookup", sec: "property", ask: "price", cur: "KRW", parts: [["하버라인 레지던스", { building: "Harbourline Residences" }], ["2룸", { beds: 2 }], ["가격은?", 0]], gold: { item: "H01", value: "₩576,800,000" } },
    { id: "Q08", lang: "ja", kind: "changed this morning", sec: "live", ask: "price", cur: "JPY", parts: [["Tovanne", { product: "rice cooker" }], ["炊飯器", { product: "rice cooker" }], ["は", 0], ["今", 0], ["円で", 0], ["いくら", 0], ["ですか？", 0]], gold: { item: "L02", value: "¥11,850" } },
    { id: "Q09", lang: "ja", kind: "changed this morning", sec: "live", ask: "stock", cur: "JPY", parts: [["Quillmere", { product: "desk lamp" }], ["デスクライト", { product: "desk lamp" }], ["の", 0], ["在庫", 0], ["は", 0], ["ありますか？", 0]], gold: { item: "L03", value: "out of stock" } },
    { id: "Q10", lang: "ja", kind: "plain lookup", sec: "live", ask: "price", cur: "JPY", parts: [["Brindlewick", { product: "kettle" }], ["電気ケトル", { product: "kettle" }], ["は", 0], ["円で", 0], ["いくら", 0], ["ですか？", 0]], gold: { item: "L01", value: "¥7,335" } },
    { id: "Q11", lang: "hi", kind: "no answer", sec: "news", ask: "date", cur: "USD", parts: [["Lumora", 0], ["हवाई अड्डे", { topic: "airport terminal" }], ["का", 0], ["नया", 0], ["टर्मिनल", { topic: "airport terminal" }], ["कब", 0], ["खुलेगा?", 0]], gold: { item: null } },
    { id: "Q12", lang: "hi", kind: "plain lookup", sec: "news", ask: "date", cur: "USD", parts: [["Lumora", 0], ["मेट्रो", { topic: "metro line 3" }], ["लाइन", 0], ["3", 0], ["कब", 0], ["खुलेगी?", 0]], gold: { item: "N01", value: "2026-12-18" } }];
  const questionText = (q) => q.parts.map((p) => p[0]).join(q.lang === "ja" ? "" : " ");

  // Unicode script of one word; digits and symbols alone are neutral.
  function scriptOf(w) {
    const c = { latin: 0, arabic: 0, hangul: 0, japanese: 0, devanagari: 0 };
    for (const ch of w) { const u = ch.codePointAt(0);
      if (/[A-Za-z]/.test(ch)) c.latin++; else if (u >= 0x0600 && u <= 0x06ff) c.arabic++; else if (u >= 0xac00 && u <= 0xd7af) c.hangul++;
      else if ((u >= 0x3040 && u <= 0x30ff) || (u >= 0x4e00 && u <= 0x9fff)) c.japanese++; else if (u >= 0x0900 && u <= 0x097f) c.devanagari++; }
    let best = "neutral", n = 0; Object.keys(c).forEach((k) => { if (c[k] > n) { n = c[k]; best = k; } }); return best;
  }

  const OPTIONS = {
    index: [["snapshot", "answer from the 06:00 index snapshot"], ["live", "read changed fields live before answering"]],
    mixed: [["main", "keep only words in the question's main script"], ["all", "keep words in every script"]],
    currency: [["ignore", "read a budget as catalogue dollars"], ["convert", "convert a budget with the test rate"]],
    noanswer: [["closest", "answer with the closest item"], ["abstain", "reply 'no answer' when nothing matches every condition"]],
    model: [["standard", "standard model (exact figures)"], ["compact", "compact model (rounds figures to 4 significant digits)"]] };
  const OPT_LABEL = { index: "Changed listings", mixed: "Code-mixed words", currency: "Budget in another currency", noanswer: "Nothing matches", model: "Reply model" };
  const VERSIONS = {
    "Pipeline v1": { index: "snapshot", mixed: "main", currency: "ignore", noanswer: "closest", model: "standard" },
    "Pipeline v2": { index: "live", mixed: "all", currency: "convert", noanswer: "abstain", model: "compact" } };
  const CORRECT = { index: "live", mixed: "all", currency: "convert", noanswer: "abstain", model: "standard" };

  const view = (it, snap) => (snap && it.was ? Object.assign({}, it, it.was) : it);
  const group3 = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  // Exact money: cents and integer rates, so no floating point touches a price.
  function money(cents, cur, compact) {
    if (cur === "USD") { let c = cents; if (compact) c = round4(c); return "$" + group3(String(Math.floor(c / 100))) + "." + String(c % 100).padStart(2, "0"); }
    let units = (cents * RATE[cur]) / 100; if (units !== Math.floor(units)) units = Math.round(units);
    if (compact) units = round4(units); return SYM[cur] + group3(String(units));
  }
  function round4(n) { const d = String(Math.abs(n)).length; if (d <= 4) return n; const p = Math.pow(10, d - 4); return Math.round(n / p) * p; }
  const valueOf = (it, q, compact) => (q.ask === "stock" ? (it.stock > 0 ? "in stock (" + it.stock + ")" : "out of stock") : q.ask === "date" ? it.date : money(it.price, q.cur, compact));

  function answer(q, b) {
    let parts = q.parts.slice(); const dropped = [];
    if (b.mixed === "main") {
      const count = {}; parts.forEach((p) => { const s = scriptOf(p[0]); if (s !== "neutral") count[s] = (count[s] || 0) + 1; });
      const main = Object.keys(count).sort((a, c) => count[c] - count[a])[0];
      parts = parts.filter((p) => { const s = scriptOf(p[0]); const keep = s === "neutral" || s === main; if (!keep) dropped.push(p[0]); return keep; });
    }
    const cons = parts.filter((p) => p[1]).map((p) => p[1]);
    const snap = b.index === "snapshot";
    const pool = ITEMS.filter((i) => i.sec === q.sec).map((i) => view(i, snap));
    const sat = (it, c) => { const k = Object.keys(c)[0];
      if (k === "max") { const capCents = b.currency === "convert" ? Math.floor((c.max.amt * 100) / RATE[c.max.cur]) : c.max.amt * 100; return it.price <= capCents; }
      return it[k] === c[k]; };
    let cands = pool.filter((it) => cons.every((c) => sat(it, c)));
    let pick = null;
    if (cands.length) { if (q.sort === "area") cands = cands.slice().sort((a, c) => c.area - a.area); pick = cands[0]; }
    else if (b.noanswer === "closest") { let best = -1; pool.forEach((it) => { const n = cons.filter((c) => sat(it, c)).length; if (n > best) { best = n; pick = it; } }); }
    return { item: pick ? pick.id : null, value: pick ? valueOf(pick, q, b.model === "compact") : null, dropped, cons: cons.length, cands: cands.length };
  }

  function score(b) {
    const rows = QS.map((q) => {
      const a = answer(q, b), g = q.gold; let verdict = "right";
      if (g.item === null) verdict = a.item === null ? "right" : "invented answer";
      else if (a.item === null) verdict = "missed answer";
      else if (a.item !== g.item) verdict = "wrong item";
      else if (a.value !== g.value) verdict = a.value === valueOf(view(byId[g.item], true), q, false) ? "stale value" : "wrong value";
      return { q, a, verdict };
    });
    return { rows, right: rows.filter((r) => r.verdict === "right").length };
  }
  const VERDICTS = ["wrong item", "stale value", "wrong value", "invented answer", "missed answer"];

  // Reply text in the question's language (templates not native-checked).
  const NONE = { en: "The catalogue has no answer to this question.", ur: "اس سوال کا جواب کیٹلاگ میں نہیں ہے۔", ko: "카탈로그에 이 질문의 답이 없습니다.", ja: "カタログにこの質問の答えはありません。", hi: "कैटलॉग में इस सवाल का जवाब नहीं है।" };
  function reply(q, a) {
    if (!a.item) return NONE[q.lang];
    const n = byId[a.item].name[q.lang], v = a.value;
    if (q.ask === "stock") { const out = v === "out of stock"; const k = (v.match(/\d+/) || [""])[0];
      return { en: `${n}: ${out ? "out of stock" : "in stock, " + k + " left"}`, ur: `${n}: ${out ? "اسٹاک میں نہیں" : "اسٹاک میں " + k}`, ko: `${n}: ${out ? "품절" : "재고 " + k + "개"}`, ja: `${n}: ${out ? "在庫切れ" : "在庫あり (" + k + ")"}`, hi: `${n}: ${out ? "स्टॉक में नहीं" : "स्टॉक में " + k}` }[q.lang]; }
    if (q.ask === "date") return { en: `${n}: ${v}`, ur: `${n}: ${v}`, ko: `${n}: ${v}`, ja: `${n}: ${v}`, hi: `${n}: ${v}` }[q.lang];
    return { en: `${n} costs ${v}.`, ur: `${n} کی قیمت: ${v}`, ko: `${n} 가격: ${v}`, ja: `${n}の価格: ${v}`, hi: `${n} की कीमत: ${v}` }[q.lang];
  }

  const $ = (id) => document.getElementById(id);
  let ver = "Pipeline v1", onlyBad = true; const custom = Object.assign({}, VERSIONS["Pipeline v1"]);
  const optsOf = () => (ver === "Custom" ? custom : VERSIONS[ver]);

  function render() {
    const base = score(VERSIONS["Pipeline v1"]), S = score(optsOf());
    $("akz-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("akz-custom").style.display = ver === "Custom" ? "" : "none";
    const cnt = (v) => S.rows.filter((r) => r.verdict === v).length;
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("akz-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${S.right === QS.length ? "good" : "warn"})">${S.right}<small> / ${QS.length}</small></div><div class="small note">questions answered right</div></div>`
      + stat(cnt("wrong item"), "wrong items") + stat(cnt("stale value"), "stale values") + stat(cnt("wrong value"), "wrong values") + stat(cnt("invented answer") + cnt("missed answer"), "invented or missed answers");
    const fixed = S.rows.filter((r, i) => r.verdict === "right" && base.rows[i].verdict !== "right"), broke = S.rows.filter((r, i) => r.verdict !== "right" && base.rows[i].verdict === "right");
    $("akz-reg").innerHTML = ver === "Pipeline v1" ? "Pipeline v1 is the baseline. Question time is " + NOW + "; the index snapshot was taken at " + SNAP + "."
      : `Against Pipeline v1: <span class="pill good">${fixed.length} fixed</span> ${fixed.map((r) => r.q.id).join(", ")} <span class="pill ${broke.length ? "bad" : "good"}">${broke.length} newly broken</span> ${broke.map((r) => r.q.id).join(", ")}`;
    $("akz-langs").innerHTML = `<div class="label">Per language</div><div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:520px"><thead><tr><th>Language</th><th>Right</th>${VERDICTS.map((v) => `<th>${v}</th>`).join("")}</tr></thead><tbody>${Object.keys(LANGS).map((l) => { const rs = S.rows.filter((r) => r.q.lang === l); const ok = rs.filter((r) => r.verdict === "right").length;
      return `<tr><td>${LANGS[l]}</td><td><span class="pill ${ok === rs.length ? "good" : "bad"}">${ok} / ${rs.length}</span></td>${VERDICTS.map((v) => { const n = rs.filter((r) => r.verdict === v).length; return `<td>${n || ""}</td>`; }).join("")}</tr>`; }).join("")}</tbody></table></div>`;
    const b = optsOf();
    $("akz-beh").innerHTML = `<div class="label">${esc(ver)} behaves like this</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.keys(OPTIONS).map((k) => `<li><b>${esc(OPT_LABEL[k])}:</b> ${esc(OPTIONS[k].find((o) => o[0] === b[k])[1])}${b[k] === CORRECT[k] ? "" : ' <span class="pill warn">risky</span>'}</li>`).join("")}</ul>`;
    $("akz-qs").innerHTML = S.rows.filter((r) => !onlyBad || r.verdict !== "right").map((r) => {
      const q = r.q, g = q.gold;
      return `<div class="case"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:6px"><b>${q.id} <span class="small note">${LANGS[q.lang]} · ${esc(q.kind)}</span></b><span class="pill ${r.verdict === "right" ? "good" : "bad"}">${esc(r.verdict)}</span></div>`
        + `<p style="margin:6px 0" dir="auto" lang="${q.lang}">${esc(questionText(q))}</p>`
        + `<div class="akz-pair"><div><div class="label">Reply</div><div class="small" dir="auto" lang="${q.lang}">${esc(reply(q, r.a))}</div><div class="mono small note">item ${r.a.item || "none"} · value ${esc(r.a.value || "none")}</div></div>`
        + `<div><div class="label">Hand-marked</div><div class="small" dir="auto" lang="${q.lang}">${esc(reply(q, { item: g.item, value: g.value }))}</div><div class="mono small note">item ${g.item || "none"} · value ${esc(g.value || "none")}</div></div></div>`
        + (r.a.dropped.length ? `<p class="small note" style="margin:6px 0 0">Dropped as another script: ${r.a.dropped.map((w) => `<span class="mono">${esc(w)}</span>`).join(", ")}</p>` : "") + "</div>";
    }).join("") || '<p class="note">Every question is answered right with this version.</p>';
  }
  function renderStatic() {
    $("akz-custom").innerHTML = `<div class="label">Pick a behaviour for each hard case</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${esc(OPT_LABEL[k])}<select id="akz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    renderCat();
  }
  function renderCat() {
    const lang = $("akz-lang").value;
    $("akz-cat").innerHTML = `<div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:620px"><thead><tr><th>Id</th><th>Section</th><th>Name</th><th>Details</th><th>Now (${NOW})</th><th>In 06:00 snapshot</th></tr></thead><tbody>${ITEMS.map((it) => {
      const now = it.sec === "news" ? it.date : money(it.price, "USD") + (it.sec === "live" ? ", stock " + it.stock : "");
      const old = it.was ? (it.was.price ? money(it.was.price, "USD") : "") + (it.was.stock !== undefined ? "stock " + it.was.stock : "") + " (changed " + it.changed.slice(11) + ")" : "same";
      const det = it.sec === "property" ? `${esc(it.district)}, ${it.beds} bed, ${it.area} m²` : it.sec === "live" ? "shop item" : "news";
      return `<tr><td class="mono">${it.id}</td><td>${it.sec}</td><td dir="auto" lang="${lang}">${esc(it.name[lang])}</td><td class="small">${det}</td><td class="mono small">${esc(now)}</td><td class="mono small">${esc(old)}</td></tr>`; }).join("")}</tbody></table></div><p class="note small">Prices are stored in US cents. Test rates per 1 USD: ${Object.keys(RATE).filter((c) => c !== "USD").map((c) => `${RATE[c]} ${c}`).join(", ")} (fixed placeholders, not market rates).</p>`;
  }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("akz-lang").onchange = renderCat;
    $("akz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("akz-filter").onchange = () => { onlyBad = $("akz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("akz-c-" + k).onchange = () => { custom[k] = $("akz-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { ITEMS, QS, VERSIONS, CORRECT, score, answer, scriptOf };
})();
