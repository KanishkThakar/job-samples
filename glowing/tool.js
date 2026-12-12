/* Guest translation test set (demo). Eight synthetic guest threads in German, French, Spanish and Italian, each with
   the hotel's English reply and the facts that reply must keep (dates, times, prices, room and venue names). A checker
   reads any translated reply with per-language date, time and number parsing, reports kept, changed, missing and
   added facts, and flags off-brand tone against a small invented style guide. Guests, rooms and prices are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LANGS = { de: "German", fr: "French", es: "Spanish", it: "Italian" };
  const MONTHS = {
    de: ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"],
    fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
    es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
    it: ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"],
  };
  // Names that must stay exactly as the hotel writes them (invented).
  const NAMES = ["Garden Suite", "Lake View Deluxe", "Classic Double", "Tower Penthouse", "Terrace Restaurant"];
  // Invented style guide: formal address, no emoji, no phrases the brand avoids.
  const INFORMAL = { de: ["du", "dich", "dir", "dein", "deine", "deinen", "deiner"], fr: ["tu", "toi", "ton", "ta", "tes"], es: ["tú", "tu", "tus", "contigo", "puedes", "tienes"], it: ["tu", "ti", "tuo", "tua", "tuoi", "puoi"] };
  const BANNED = { de: ["kein problem", "billig"], fr: ["pas de souci", "pas de problème", "pas cher"], es: ["no hay problema", "barato"], it: ["nessun problema", "economico"] };
  const T = (id, lang, topic, guest, gloss, source, facts, ref) => ({ id, lang, topic, guest, gloss, source, facts, ref });
  const THREADS = [
    T("T1", "de", "late check-out", "Guten Tag, können wir am Abreisetag länger bleiben? Unser Flug geht erst am Abend.", "Can we stay longer on departure day? Our flight is in the evening.",
      "Dear Mr Brandt, we are happy to confirm a late check-out until 14:00 on 14 March 2027 for your Garden Suite. The supplement is €60. Kind regards, Guest Relations",
      { date: ["2027-03-14"], time: ["14:00"], price: ["60 EUR"], name: ["Garden Suite"] },
      "Sehr geehrter Herr Brandt, gerne bestätigen wir Ihnen einen späten Check-out bis 14:00 Uhr am 14. März 2027 für Ihre Garden Suite. Der Aufpreis beträgt 60 €. Mit freundlichen Grüßen, Ihr Guest-Relations-Team"),
    T("T2", "de", "airport transfer", "Können Sie uns einen Transfer vom Flughafen organisieren? Wir landen am 2. April morgens.", "Can you arrange an airport transfer? We land on 2 April in the morning.",
      "Your driver will meet you at 07:30 on 2 April 2027 at arrivals, Terminal 1. The transfer costs €95 for up to three guests.",
      { date: ["2027-04-02"], time: ["07:30"], price: ["95 EUR"] },
      "Ihr Fahrer erwartet Sie am 02.04.2027 um 07:30 Uhr in der Ankunftshalle, Terminal 1. Der Transfer kostet 95 € für bis zu drei Gäste."),
    T("T3", "fr", "room upgrade", "Bonjour, est-il possible d'avoir une chambre plus grande pour notre séjour ?", "Is it possible to have a bigger room for our stay?",
      "We can upgrade you from the Classic Double to the Lake View Deluxe for €140 per night for your stay from 18 to 21 May 2027.",
      { date: ["2027-05-18", "2027-05-21"], price: ["140 EUR"], name: ["Classic Double", "Lake View Deluxe"] },
      "Nous pouvons vous surclasser de la Classic Double à la Lake View Deluxe pour 140 € par nuit, pour votre séjour du 18 au 21 mai 2027."),
    T("T4", "fr", "dinner booking", "Pouvez-vous réserver une table pour deux au restaurant demain soir ?", "Can you book a table for two at the restaurant tomorrow evening?",
      "Your table for two at the Terrace Restaurant is booked for 20:00 on 19 May 2027. The tasting menu is €85 per person.",
      { date: ["2027-05-19"], time: ["20:00"], price: ["85 EUR"], name: ["Terrace Restaurant"] },
      "Votre table pour deux au Terrace Restaurant est réservée pour le 19 mai 2027 à 20h00. Le menu dégustation est à 85 € par personne."),
    T("T5", "es", "early check-in", "Hola, llegamos temprano por la mañana. ¿Podemos entrar antes?", "We arrive early in the morning. Can we check in earlier?",
      "Check-in is from 15:00. Early check-in from 11:00 on 9 June 2027 is available for €45.",
      { date: ["2027-06-09"], time: ["15:00", "11:00"], price: ["45 EUR"] },
      "El check-in es a partir de las 15:00. Le ofrecemos el check-in anticipado a partir de las 11:00 del 9 de junio de 2027 por 45 €."),
    T("T6", "es", "stay total", "¿Cuál es el precio total de nuestra estancia en el ático?", "What is the total price of our stay in the penthouse?",
      "Your stay in the Tower Penthouse from 1 to 4 July 2027 totals €3,450, breakfast included.",
      { date: ["2027-07-01", "2027-07-04"], price: ["3450 EUR"], name: ["Tower Penthouse"] },
      "Su estancia en el Tower Penthouse del 1 al 4 de julio de 2027 tiene un precio total de 3.450 €, con el desayuno incluido."),
    T("T7", "it", "breakfast", "Buongiorno, a che ora è la colazione? È inclusa?", "What time is breakfast? Is it included?",
      "Breakfast is served on the terrace from 07:00 to 10:30, and it is included with your Garden Suite.",
      { time: ["07:00", "10:30"], name: ["Garden Suite"] },
      "La colazione viene servita in terrazza dalle 07:00 alle 10:30 ed è inclusa nella Sua Garden Suite."),
    T("T8", "it", "cancellation", "Se dobbiamo annullare, ci sono penali?", "If we have to cancel, are there penalties?",
      "You can cancel free of charge until 18:00 on 30 August 2027. After that, the first night (€420) is charged.",
      { date: ["2027-08-30"], time: ["18:00"], price: ["420 EUR"] },
      "Può cancellare gratuitamente fino alle 18:00 del 30 agosto 2027. Dopo tale termine verrà addebitata la prima notte (420 €)."),
  ];
  // ---- per-language fact extraction ----
  const pad = (n) => String(n).padStart(2, "0");
  const L = "a-zà-ÿ"; // letters for word boundaries that \b does not handle (accents)
  const word = (w) => new RegExp(`(^|[^${L}])${w}(?=$|[^${L}])`, "i");
  function extract(text, lang) {
    let s = " " + String(text || "").toLowerCase().replace(/[  ]/g, " ") + " ";
    const blank = (m) => " ".repeat(m.length);
    const found = { date: [], time: [], price: [], name: [] };
    for (const n of NAMES) if (s.includes(n.toLowerCase())) { found.name.push(n); s = s.split(n.toLowerCase()).join(blank(n)); }
    const mon = MONTHS[lang] || MONTHS.de, mre = mon.join("|"), iso = (d, m, y) => `${y || 2027}-${pad(m)}-${pad(d)}`;
    // ranges such as "18 au 21 mai 2027", "1 al 4 de julio de 2027", "18. bis 21. Mai 2027"
    s = s.replace(new RegExp(`(\\d{1,2})\\.?°?\\s+(?:al|au|a|bis|bis zum)\\s+(\\d{1,2})\\.?\\s+(?:de\\s+)?(${mre})(?:\\s+(?:de\\s+)?(\\d{4}))?`, "g"), (m, d1, d2, mn, y) => { const k = mon.indexOf(mn) + 1; found.date.push(iso(d1, k, y), iso(d2, k, y)); return blank(m); });
    s = s.replace(new RegExp(`(\\d{1,2})\\.?°?\\s+(?:de\\s+)?(${mre})(?:\\s+(?:de\\s+)?(\\d{4}))?`, "g"), (m, d, mn, y) => { found.date.push(iso(d, mon.indexOf(mn) + 1, y)); return blank(m); });
    s = s.replace(/(\d{1,2})[./](\d{1,2})[./](\d{4})/g, (m, d, mo, y) => { found.date.push(iso(d, mo, y)); return blank(m); }); // day first in all four languages
    // times: 14:00, 20h00, 11.00 uhr, 14 uhr, 2 pm
    s = s.replace(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?![a-z])/g, (m, h, mi, ap) => { found.time.push(`${pad((+h % 12) + (ap === "pm" ? 12 : 0))}:${mi || "00"}`); return blank(m); });
    s = s.replace(/(\d{1,2})(?::|h|\.(?=\d{2}\s*uhr))(\d{2})(\s*uhr)?/g, (m, h, mi) => { found.time.push(`${pad(h)}:${mi}`); return blank(m); });
    s = s.replace(/(\d{1,2})\s*(?:uhr|h)(?![a-z])/g, (m, h) => { found.time.push(`${pad(h)}:00`); return blank(m); });
    // prices next to € or EUR; decimal comma, thousands dot or space
    const num = "(\\d{1,3}(?:[. ]\\d{3})+(?:,\\d+)?|\\d+(?:,\\d+)?)";
    const toNum = (x) => +x.replace(/[. ]/g, "").replace(",", ".");
    s = s.replace(new RegExp(`(?:€|eur)\\s*${num}|${num}\\s*(?:€|euros?|eur)(?![a-z])`, "g"), (m, a, b) => { found.price.push(`${+toNum(a || b).toFixed(2)} EUR`); return blank(m); });
    return found;
  }
  function tone(text, lang) {
    const out = [], t = String(text || "");
    const inf = (INFORMAL[lang] || []).filter((w) => word(w).test(t));
    if (inf.length) out.push(`informal address (${inf.join(", ")})`);
    if (/\p{Extended_Pictographic}/u.test(t)) out.push("emoji");
    const ban = (BANNED[lang] || []).filter((p) => t.toLowerCase().includes(p));
    if (ban.length) out.push(`phrase the style guide avoids (“${ban.join("”, “")}”)`);
    return out;
  }
  function check(th, text) {
    const got = extract(text, th.lang), res = [];
    for (const type of ["date", "time", "price", "name"]) {
      const want = th.facts[type] || [], have = got[type];
      const miss = want.filter((x) => !have.includes(x)), extra = [...new Set(have.filter((x) => !want.includes(x)))];
      want.filter((x) => have.includes(x)).forEach((x) => res.push({ type, status: "kept", want: x }));
      miss.forEach((x, i) => res.push(i < extra.length && type !== "name" ? { type, status: "changed", want: x, got: extra[i] } : { type, status: "missing", want: x }));
      extra.slice(type === "name" ? 0 : miss.length).forEach((x) => res.push({ type, status: "added", got: x }));
    }
    const tn = tone(text, th.lang);
    return { facts: res, tone: tn, ok: res.every((r) => r.status === "kept") && !tn.length };
  }
  // ---- two synthetic releases: the reference translations with realistic edits ----
  const edit = (edits) => Object.fromEntries(THREADS.map((t) => [t.id, (edits[t.id] || []).reduce((s, [a, b]) => s.replace(a, b), t.ref)]));
  const RELEASES = {
    "Translator v1 (synthetic)": edit({
      T1: [["Sehr geehrter Herr Brandt, gerne bestätigen wir Ihnen", "Hallo Herr Brandt! Gerne bestätige ich dir"], ["für Ihre Garden Suite.", "für deine Garden Suite 😊"], ["Mit freundlichen Grüßen", "Liebe Grüße"]],
      T2: [["02.04.2027", "04.02.2027"]],
      T3: [["à la Lake View Deluxe", "à la chambre Deluxe vue sur le lac"]],
      T5: [["El check-in es", "¡No hay problema! El check-in es"], ["Le ofrecemos el check-in anticipado", "Puedes hacer el check-in anticipado"]],
      T6: [["3.450 €", "3,450 €"]],
    }),
    "Translator v2 (synthetic)": edit({
      T3: [["à la Lake View Deluxe", "à la chambre Deluxe vue sur le lac"]],
      T8: [["(420 €).", "(420 €). Le ricordiamo che il check-out è entro le 11:00."]],
    }),
  };
  const pill = (st) => ({ kept: '<span class="pill good">kept</span>', changed: '<span class="pill bad">changed</span>', missing: '<span class="pill bad">missing</span>', added: '<span class="pill warn">added</span>' }[st]);
  const fmtFact = (r) => r.status === "changed" ? `${esc(r.want)} → <span class="diff-del">${esc(r.got)}</span>` : r.status === "added" ? `<span class="diff-del">${esc(r.got)}</span> not in the source` : esc(r.want);
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("gl-threads").innerHTML = THREADS.map((t) => `<div class="case"><div class="meta">${t.id} · ${LANGS[t.lang]} · ${esc(t.topic)}</div><div class="small"><b>Guest:</b> ${esc(t.guest)} <span class="note">(${esc(t.gloss)})</span></div><div class="small"><b>Hotel reply (English source):</b> ${esc(t.source)}</div><div class="small"><b>Facts to keep:</b> ${Object.entries(t.facts).map(([k, v]) => `${k} ${v.map(esc).join(", ")}`).join(" · ")}</div><div class="small note"><b>Reference translation:</b> ${esc(t.ref)}</div></div>`).join("")
      + `<div class="note small">Style guide used for tone (invented): formal address only (no ${Object.entries(INFORMAL).map(([l, w]) => `${LANGS[l]} ${w.slice(0, 2).join("/")}`).join(", ")}), no emoji, and none of: ${Object.values(BANNED).flat().map((p) => `“${esc(p)}”`).join(", ")}.</div>`;
    const tabs = document.getElementById("gl-tabs"), ta = document.getElementById("gl-ta"), out = document.getElementById("gl-out");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const show = () => { tabs.innerHTML = [...names, "Paste my own"].map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(THREADS.map((t) => [t.id, ""])) : RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object of thread id → translated reply"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const rows = THREADS.map((t) => ({ t, r: check(t, rel[t.id]) }));
      const base = cur !== names[0] && RELEASES[names[0]] ? THREADS.map((t) => check(t, RELEASES[names[0]][t.id]).ok) : null;
      const all = rows.flatMap((x) => x.r.facts), cnt = (st) => all.filter((f) => f.status === st).length;
      const wanted = all.filter((f) => f.status !== "added").length;
      const byType = ["date", "time", "price", "name"].map((ty) => { const xs = all.filter((f) => f.type === ty && f.status !== "added"); return { ty, n: xs.length, ok: xs.filter((f) => f.status === "kept").length }; });
      const ok = rows.filter((x) => x.r.ok).length, toneN = rows.filter((x) => x.r.tone.length).length;
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Threads fully right</div><div class="stat">${ok}/${THREADS.length}</div><div class="note">${cnt("kept")}/${wanted} facts kept</div></div>
        <div class="card"><div class="label">Changed or missing facts</div><div class="stat" style="color:${cnt("changed") + cnt("missing") ? "var(--bad)" : "var(--good)"}">${cnt("changed") + cnt("missing")}</div><div class="note">${cnt("changed")} changed · ${cnt("missing")} missing · ${cnt("added")} added that the source never said</div></div>
        <div class="card"><div class="label">Off-brand tone</div><div class="stat" style="color:${toneN ? "var(--bad)" : "var(--good)"}">${toneN}</div><div class="note">threads with informal address, emoji or an avoided phrase</div></div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Facts kept by type</div>${byType.map((b) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${b.ty}</span><span class="mono">${b.ok}/${b.n}</span></div><div class="bar"><span style="width:${b.n ? (100 * b.ok) / b.n : 0}%;background:${b.ok === b.n ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("")}</div>
        <div class="card"><div class="label">Threads right by language</div>${Object.keys(LANGS).map((l) => { const xs = rows.filter((x) => x.t.lang === l), k = xs.filter((x) => x.r.ok).length; return `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${LANGS[l]}</span><span class="mono">${k}/${xs.length}</span></div><div class="bar"><span style="width:${(100 * k) / xs.length}%;background:${k === xs.length ? "var(--good)" : "var(--warn)"}"></span></div></div>`; }).join("")}</div></div>
        <div style="margin-top:14px">${rows.map((x, i) => `<div class="case ${x.r.ok ? "pass" : "fail"}"><div class="meta">${x.t.id} · ${LANGS[x.t.lang]} · ${esc(x.t.topic)} ${x.r.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'} ${base && base[i] && !x.r.ok ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small" style="margin:4px 0">${esc(rel[x.t.id] || "(no reply)")}</div><div class="small">${x.r.facts.map((f) => `${pill(f.status)} <span class="note">${f.type}</span> ${fmtFact(f)}`).join(" &nbsp; ")}</div>${x.r.tone.length ? `<div class="small" style="margin-top:4px"><span class="pill bad">tone</span> ${x.r.tone.map(esc).join("; ")}</div>` : ""}</div>`).join("")}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); document.getElementById("gl-go").onclick = run;
  });
})();
