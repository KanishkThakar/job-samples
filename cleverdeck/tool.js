/* Deck content checks (demo). Walks two small sample decks (Russian and Spanish, 20 cards each, sharing concept ids) and
   flags transliterations that do not match the native script, example sentences that do not use the card's word or
   translation, missing, duplicate, wrong or truncated audio, missing or reused images, and sibling cards that drifted
   apart. Defects were seeded on purpose and labelled, so the checker itself is scored. Card content is written for this
   demo; file names, hashes and audio tags are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(303); const hex = () => Array.from({ length: 12 }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");
  // This deck's transliteration scheme (a simple one chosen for the demo).
  const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };
  const translit = (w) => [...w.toLowerCase()].map((ch) => (ch in TR ? TR[ch] : ch)).join("");
  const RU = [
    ["c01", "кошка", "koshka", "cat", "Кошка спит на диване.", "The cat is sleeping on the sofa."],
    ["c02", "собака", "sobaka", "dog", "Собака любит гулять.", "The dog loves going for walks."],
    ["c03", "дом", "dom", "house", "Это мой дом.", "This is my house."],
    ["c04", "вода", "voda", "water", "Я пью воду.", "I drink water."],
    ["c05", "хлеб", "khleb", "bread", "Хлеб очень свежий.", "The bread is very fresh."],
    ["c06", "книга", "kniga", "book", "Я читаю книгу.", "I am reading a book."],
    ["c07", "окно", "okno", "window", "Открой дверь, пожалуйста.", "Open the door, please."],
    ["c08", "молоко", "malako", "milk", "Молоко в холодильнике.", "The milk is in the fridge."],
    ["c09", "яблоко", "jabloko", "apple", "Он ест яблоко.", "He is eating an apple."],
    ["c10", "улица", "ulica", "street", "Улица очень длинная.", "The street is very long."],
    ["c11", "школа", "shkola", "school", "Дети идут в школу.", "The children are going to school."],
    ["c12", "друг", "drug", "friend", "Мой друг живёт рядом.", "My brother lives nearby."],
    ["c13", "машина", "mashina", "car", "Машина стоит у дома.", "The car is parked by the house."],
    ["c14", "город", "gorod", "city", "Это большой город.", "This is a big city."],
    ["c15", "сестра", "sestra", "sister", "Моя сестра врач.", "My sister is a doctor."],
    ["c16", "лес", "les", "forest", "Мы гуляем в лесу.", "We walk in the forest."],
    ["c17", "солнце", "solntse", "sun", "Солнце светит ярко.", "The sun is shining brightly."],
    ["c18", "стол", "stol", "table", "Книга лежит на столе.", "The book is lying on the table."],
    ["c19", "рыба", "ryba", "fish", "Рыба плавает в реке.", "The fish swims in the river."],
    ["c20", "ребёнок", "rebyonok", "child", "Дети играют во дворе.", "The children are playing in the yard."],
  ];
  const ES = [
    ["c01", "gato", "cat", "El gato duerme en el sofá.", "The cat is sleeping on the sofa."],
    ["c02", "perro", "dog", "El perro quiere salir a pasear.", "The dog wants to go for a walk."],
    ["c03", "casa", "house", "Esta es mi casa.", "This is my house."],
    ["c04", "agua", "water", "Bebo agua.", "I drink water."],
    ["c05", "pan", "bread", "El pan está muy fresco.", "The bread is very fresh."],
    ["c06", "libro", "book", "Estoy leyendo un libro.", "I am reading a book."],
    ["c07", "ventana", "window", "Abre la ventana, por favor.", "Open the window, please."],
    ["c08", "leche", "milk", "La leche está en la nevera.", "The juice is in the fridge."],
    ["c09", "manzana", "apple", "Él come una manzana.", "He is eating an apple."],
    ["c10", "calle", "street", "La calle es muy larga.", "The street is very long."],
    ["c11", "escuela", "school", "Los niños van a la escuela.", "The children are going to school."],
    ["c12", "amigo", "friend", "Mi amigo vive cerca.", "My friend lives nearby."],
    ["c13", "coche", "automobile", "El coche está aparcado junto a la casa.", "The car is parked by the house."],
    ["c14", "ciudad", "city", "Es una ciudad grande.", "It is a big city."],
    ["c15", "hermana", "sister", "Mi hermana es médica.", "My sister is a doctor."],
    ["c16", "bosque", "forest", "Paseamos por el bosque.", "We walk in the forest."],
    ["c17", "sol", "sun", "Hoy el sol brilla mucho.", "The sun is very bright today."],
    ["c18", "mesa", "table", "El libro está en la mesa.", "The book is on the table."],
    ["c19", "pez", "fish", "El pez nada en el río.", "The fish swims in the river."],
    ["c20", "niño", "child", "El niño juega en el patio.", "The child is playing in the yard."],
  ];
  const card = (deck, cid, word, tr, gloss, exN, exE) => ({ deck, cid, word, tr, gloss, exN, exE, image: `img/${cid}.png`, audio: { file: `${deck}/${cid}.mp3`, sha: hex(), spoken: word, dur: +(0.6 + 0.6 * r()).toFixed(2) } });
  const DECKS = { Russian: RU.map((x) => card("ru", ...x)), Spanish: ES.map(([cid, w, g, n, e]) => card("es", cid, w, null, g, n, e)) };
  const ru = (cid) => DECKS.Russian.find((c) => c.cid === cid), es = (cid) => DECKS.Spanish.find((c) => c.cid === cid);
  // Seeded media defects (the text defects are in the tables above).
  ru("c14").audio.sha = ru("c03").audio.sha;            // the same recording on two cards
  ru("c19").audio = null;                                // missing audio
  ru("c16").audio.spoken = "лис";                        // recording of a different word (fox)
  ru("c05").image = null;                                // missing image
  ru("c02").image = "img/c01.png";                       // dog card shows the cat picture
  es("c09").audio = null;
  es("c19").audio.spoken = "paz";
  es("c17").audio.dur = 0.08;                            // truncated clip
  es("c18").image = "img/c18_v2.png";                    // sibling image drifted
  // Labels: every problem seeded above, as card + check. The checker never reads these.
  const SEEDED = new Set(["ru c08 translit", "ru c09 translit", "ru c10 translit", "ru c07 ex_native", "ru c07 ex_english", "ru c12 ex_english",
    "ru c03 audio_dup", "ru c14 audio_dup", "ru c19 audio_missing", "ru c16 audio_wrong", "ru c05 image_missing", "ru c01 image_dup", "ru c02 image_dup",
    "ru c02 sibling", "es c02 sibling", "es c08 ex_english", "es c09 audio_missing", "es c19 audio_wrong", "es c17 audio_len",
    "es c13 ex_english", "es c13 sibling", "ru c13 sibling", "es c18 sibling", "ru c18 sibling"]);

  const CHECKS = {
    translit: "Transliteration does not match the script", ex_native: "Target-language example does not use the word", ex_english: "English example does not use the translation",
    audio_missing: "Audio missing", audio_dup: "Same audio on another card", audio_wrong: "Audio tag is a different word", audio_len: "Audio shorter than 0.3 s or longer than 4 s",
    image_missing: "Image missing", image_dup: "Same image on another card", sibling: "Sibling card drifted (translation or image)",
  };
  const norm = (s) => s.toLowerCase().replace(/ё/g, "е");
  const words = (s) => norm(s).match(/[\p{L}]+/gu) || [];
  const stem = (w) => { w = norm(w); return w.length > 3 && /[аеиоуыэюяьйaeiouáéíóú]$/.test(w) ? w.slice(0, -1) : w; };
  function check(deckNames, on) {
    const out = []; const add = (c, type, detail) => on[type] && out.push({ deck: c.deck, cid: c.cid, word: c.word, type, detail, key: `${c.deck} ${c.cid} ${type}` });
    for (const dn of deckNames) {
      const cards = DECKS[dn]; const sha = {}, img = {};
      cards.forEach((c) => { if (c.audio) (sha[c.audio.sha] = sha[c.audio.sha] || []).push(c); if (c.image) (img[c.image] = img[c.image] || []).push(c); });
      for (const c of cards) {
        if (c.tr !== null && translit(c.word) !== c.tr.toLowerCase()) add(c, "translit", `card says “${c.tr}”, scheme gives “${translit(c.word)}”`);
        const st = stem(c.word); if (!words(c.exN).some((w) => w.startsWith(st))) add(c, "ex_native", `no word starting “${st}” in “${c.exN}”`);
        const g = c.gloss.toLowerCase(); if (!words(c.exE).some((w) => w === g || w === g + "s" || w === g + "es")) add(c, "ex_english", `“${c.gloss}” not in “${c.exE}”`);
        if (!c.audio) add(c, "audio_missing", "no audio file");
        else {
          if (sha[c.audio.sha].length > 1) add(c, "audio_dup", `same hash as ${sha[c.audio.sha].filter((x) => x !== c).map((x) => x.cid + " " + x.word).join(", ")}`);
          if (norm(c.audio.spoken) !== norm(c.word)) add(c, "audio_wrong", `tag says “${c.audio.spoken}”`);
          if (c.audio.dur < 0.3 || c.audio.dur > 4) add(c, "audio_len", `${c.audio.dur} s`);
        }
        if (!c.image) add(c, "image_missing", "no image");
        else if (img[c.image].length > 1) add(c, "image_dup", `${c.image} also on ${img[c.image].filter((x) => x !== c).map((x) => x.cid + " " + x.word).join(", ")}`);
        // Siblings: the same concept id in every other deck, compared whether or not that deck is selected.
        for (const [on2, cards2] of Object.entries(DECKS)) if (on2 !== dn) {
          const s = cards2.find((x) => x.cid === c.cid); if (!s) continue;
          const diff = []; if (s.gloss !== c.gloss) diff.push(`translation “${c.gloss}” vs “${s.gloss}” in ${on2}`);
          if (c.image && s.image && s.image !== c.image) diff.push(`image ${c.image} vs ${s.image} in ${on2}`); // a missing image is reported by its own check
          if (diff.length) add(c, "sibling", diff.join("; "));
        }
      }
    }
    return out;
  }
  function render() {
    const sel = document.getElementById("cd-deck").value, names = sel === "both" ? Object.keys(DECKS) : [sel];
    const on = Object.fromEntries(Object.keys(CHECKS).map((k) => [k, document.getElementById("cd-k-" + k).checked]));
    const F = check(names, on), keys = new Set(F.map((f) => f.key));
    const prefix = names.map((n) => (n === "Russian" ? "ru" : "es"));
    const seeded = [...SEEDED].filter((k) => prefix.includes(k.split(" ")[0]) && on[k.split(" ")[2]]);
    const found = seeded.filter((k) => keys.has(k)).length, falseF = F.filter((f) => !SEEDED.has(f.key));
    const nCards = names.reduce((a, n) => a + DECKS[n].length, 0), flagged = new Set(F.map((f) => f.deck + f.cid)).size;
    document.getElementById("cd-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Cards with a flag</div><div class="stat">${flagged}/${nCards}</div><div class="note">${F.length} flags in all</div></div>
      <div class="card"><div class="label">Seeded problems found</div><div class="stat" style="color:${found === seeded.length ? "var(--good)" : "var(--bad)"}">${found}/${seeded.length}</div><div class="note">for the checks switched on</div></div>
      <div class="card"><div class="label">False flags</div><div class="stat" style="color:${falseF.length ? "var(--warn)" : "var(--good)"}">${falseF.length}</div><div class="note">${falseF.length ? "flags on cards that are fine; see below" : "none"}</div></div></div>`;
    const byType = Object.keys(CHECKS).map((k) => [k, F.filter((f) => f.type === k).length]);
    const mx = Math.max(1, ...byType.map((x) => x[1]));
    document.getElementById("cd-types").innerHTML = byType.map(([k, n]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(CHECKS[k])}</span><span class="mono">${on[k] ? n : "off"}</span></div><div class="bar"><span style="width:${(100 * n) / mx}%"></span></div></div>`).join("");
    document.getElementById("cd-flags").innerHTML = F.length ? `<table><tr><th>Deck</th><th>Card</th><th>Check</th><th>Detail</th><th>Seeded?</th></tr>${F.map((f) => `<tr><td>${f.deck}</td><td><span class="mono">${f.cid}</span> ${esc(f.word)}</td><td class="small">${esc(CHECKS[f.type])}</td><td class="small">${esc(f.detail)}</td><td>${SEEDED.has(f.key) ? '<span class="pill good">yes</span>' : '<span class="pill warn">false flag</span>'}</td></tr>`).join("")}</table>` : '<div class="note" style="padding:12px">No flags.</div>';
    const missed = seeded.filter((k) => !keys.has(k));
    document.getElementById("cd-miss").innerHTML = (missed.length ? `<p class="small"><span class="pill bad">missed</span> ${missed.map(esc).join(", ")}</p>` : `<p class="small"><span class="pill good">nothing missed</span> all ${seeded.length} seeded problems for these checks were flagged.</p>`) +
      (falseF.length ? `<p class="small note">The false flags come from ${[...new Set(falseF.map((f) => f.deck + " " + f.cid + " " + f.word))].map(esc).join(", ")}: the examples use an irregular plural that a stem match cannot connect to the headword. A real run needs a short allowlist or a lemmatiser for these.</p>` : "");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cd-checks").innerHTML = Object.entries(CHECKS).map(([k, l]) => `<label class="small" style="display:inline-flex;gap:6px;align-items:center;margin:3px 12px 3px 0"><input type="checkbox" id="cd-k-${k}" checked> ${esc(l)}</label>`).join("");
    document.getElementById("cd-deck").value = "both";
    document.getElementById("cd-deck").onchange = render;
    Object.keys(CHECKS).forEach((k) => (document.getElementById("cd-k-" + k).onchange = render));
    render();
  });
})();
