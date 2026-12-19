/* Spoken quantity matching test set (demo). A synthetic estimate with several hundred positions across five trades,
   46 spoken install reports in German, English, French and Spanish with traps planted on purpose, each matched by hand
   to position, quantity and unit, and a scorer for any matcher's output. Two rule-based matchers (v1 keyword baseline,
   v2 with slang, corrections and a unit check) run live on the reports so there is something real to score.
   Positions, article numbers and prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const eur = (v) => v.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const fmtQ = (q) => (q == null ? "–" : String(q).replace(".", ","));

  /* ---------- 1. Synthetic estimate (Angebot) ---------- */
  const TRADES = ["Elektro", "Sanitär", "Heizung", "Lüftung", "Trockenbau"];
  const range = (a, b, s) => { const o = []; for (let v = a; v <= b; v += s) o.push(String(v)); return o; };
  const F = (id, t, name, unit, sizes, kind, kw1, kw2, p) => ({ id, t, name, unit, sizes, kind, kw1, kw2, p });
  const MVOD = ["16", "20", "26", "32", "40", "50", "63"], CUS = ["15", "18", "22", "28", "35", "42", "54"], LDN = ["100", "125", "150", "160", "200", "250", "315", "400"], HTD = ["40", "50", "75", "110", "125"];
  const HK = [].concat(range(400, 2000, 200).map((l) => "22/600/" + l), range(600, 1800, 200).map((l) => "33/600/" + l), range(600, 1400, 200).map((l) => "11/300/" + l));
  const FAM = [
    F("nym", 1, (k) => `NYM-J ${k} mm²`, "m", ["3x1,5", "3x2,5", "3x4", "3x6", "5x1,5", "5x2,5", "5x4", "5x6", "5x10", "5x16", "7x1,5"], "x", ["nym"], ["mantelleitung"], [1.9, 0.35]),
    F("nyy", 1, (k) => `NYY-J ${k} mm²`, "m", ["3x1,5", "3x2,5", "5x1,5", "5x2,5", "5x4", "5x6", "5x10", "5x16", "5x25"], "x", ["nyy"], ["erdkabel"], [2.6, 0.5]),
    F("h07", 1, (k) => `H07V-K ${k} mm²`, "m", ["1x1,5", "1x2,5", "1x4", "1x6", "1x10", "1x16", "1x25"], "x", ["h07v-k"], ["einzelader", "aderleitung"], [0.6, 0.45]),
    F("jy", 1, (k) => `J-Y(St)Y ${k} mm`, "m", ["2x2x0,6", "2x2x0,8", "4x2x0,8", "6x2x0,8", "10x2x0,8"], "x", ["j-y(st)y"], ["fernmeldekabel"], [0.9, 0.4]),
    F("cat7", 1, () => "Datenkabel Cat.7 S/FTP 4x2xAWG23", "m", [null], "none", ["datenkabel", "cat.7"], ["cat 7", "cat7", "data cable", "câble réseau", "cable de datos"], [1.6, 0]),
    F("cat6", 1, () => "Datenkabel Cat.6A U/FTP 4x2xAWG23", "m", [null], "none", ["datenkabel", "cat.6a"], ["cat 6a", "cat6a", "data cable", "câble réseau", "cable de datos"], [1.3, 0]),
    F("irf", 1, (k) => `Isolierrohr flexibel M${k}`, "m", ["16", "20", "25", "32", "40"], "m", ["isolierrohr", "flexibel"], ["flexrohr", "wellrohr", "gaine icta", "flexible conduit", "tubo corrugado"], [0.7, 0.3]),
    F("irs", 1, (k) => `Isolierrohr starr M${k}`, "m", ["16", "20", "25", "32", "40"], "m", ["isolierrohr", "starr"], ["panzerrohr", "rigid conduit", "tube irl", "tubo rígido"], [1.4, 0.3]),
    F("kanal", 1, (k) => `Kabelkanal ${k} mm, L = 2 m`, "Stk", ["15x15", "20x20", "30x30", "40x40", "40x60", "60x60", "60x110"], "x", ["kabelkanal"], ["kanal", "trunking", "goulotte", "canaleta"], [4.2, 0.35]),
    F("dose", 1, () => "Gerätedose UP Ø 68 mm", "Stk", [null], "none", ["gerätedose"], ["up-dose", "schalterdose", "back box", "boîte d'encastrement", "boîtes d'encastrement", "caja de mecanismo", "cajas de mecanismo"], [0.55, 0]),
    F("dosetief", 1, () => "Gerätedose UP tief Ø 68 mm", "Stk", [null], "none", ["gerätedose", "tief"], ["tiefe dose", "deep box"], [0.8, 0]),
    F("dosehw", 1, () => "Gerätedose Hohlwand Ø 68 mm", "Stk", [null], "none", ["gerätedose", "hohlwand"], ["hohlwanddose", "cavity box"], [0.9, 0]),
    F("dosewd", 1, () => "Gerätedose Hohlwand winddicht", "Stk", [null], "none", ["gerätedose", "hohlwand", "winddicht"], [], [1.6, 0]),
    F("abzup", 1, () => "Abzweigdose UP", "Stk", [null], "none", ["abzweigdose"], ["verbindungsdose", "junction box", "boîte de dérivation", "caja de registro"], [1.4, 0]),
    F("abzap", 1, () => "Abzweigdose AP IP54", "Stk", [null], "none", ["abzweigdose", "ap"], ["feuchtraumdose"], [3.1, 0]),
    F("sdup", 1, () => "Steckdose Schutzkontakt UP", "Stk", [null], "none", ["steckdose"], ["schuko", "socket", "outlet", "prise", "enchufe"], [6.8, 0]),
    F("sdkd", 1, () => "Steckdose Schutzkontakt UP mit Klappdeckel", "Stk", [null], "none", ["steckdose", "klappdeckel"], [], [11.5, 0]),
    F("sdfr", 1, () => "Steckdose Schutzkontakt AP Feuchtraum IP44", "Stk", [null], "none", ["steckdose", "feuchtraum"], ["ip44"], [13.9, 0]),
    F("aus", 1, () => "Ausschalter UP", "Stk", [null], "none", ["ausschalter"], ["light switch", "interrupteur", "interruptor"], [7.2, 0]),
    F("wech", 1, () => "Wechselschalter UP", "Stk", [null], "none", ["wechselschalter"], ["two-way switch", "va-et-vient", "conmutador"], [7.9, 0]),
    F("kreuz", 1, () => "Kreuzschalter UP", "Stk", [null], "none", ["kreuzschalter"], ["intermediate switch"], [14.6, 0]),
    F("serie", 1, () => "Serienschalter UP", "Stk", [null], "none", ["serienschalter"], [], [10.4, 0]),
    F("taster", 1, () => "Taster UP", "Stk", [null], "none", ["taster"], [], [8.1, 0]),
    F("jal", 1, () => "Jalousietaster UP", "Stk", [null], "none", ["jalousietaster"], ["rollladentaster"], [24.0, 0]),
    F("dimmer", 1, () => "Dimmer UP LED", "Stk", [null], "none", ["dimmer"], ["variateur", "regulador"], [48.0, 0]),
    F("rahmen", 1, (k) => `Abdeckrahmen ${k}-fach`, "Stk", ["1", "2", "3", "4", "5"], "n", ["abdeckrahmen"], ["rahmen", "frame", "plaque", "marco"], [2.1, 0.8]),
    F("ls", 1, (k) => `LS-Schalter ${k} ${k === "C32" ? 3 : 1}-polig`, "Stk", ["B10", "B13", "B16", "B20", "B25", "C16", "C32"], "ls", ["ls-schalter"], ["ls", "sicherung", "sicherungsautomat", "automat", "breaker", "mcb", "disjoncteur", "magnetotérmico"], [7.5, 0.12]),
    F("fi", 1, (k) => `FI-Schalter ${k.split("/")[0]} A 30 mA ${k.split("/")[1]}-polig`, "Stk", ["40/2", "40/4", "63/4"], "fi", ["fi-schalter"], ["fi", "rcd", "interrupteur différentiel", "diferencial"], [38, 0.5]),
    F("fils", 1, () => "FI/LS-Schalter B16 30 mA", "Stk", [null], "none", ["fi/ls"], ["rcbo"], [52, 0]),
    F("ueb", 1, (k) => `Überspannungsschutz Typ ${k}`, "Stk", ["1+2", "3"], "typ", ["überspannungsschutz"], ["surge protection", "parafoudre", "sobretensiones"], [160, -0.6]),
    F("anleu", 1, () => "Anschluss Leuchte", "Stk", [null], "none", ["anschluss leuchte", "leuchte"], ["lampe", "light fitting", "luminaire", "luminaria"], [9.5, 0]),
    F("anherd", 1, () => "Anschluss Elektroherd", "Stk", [null], "none", ["elektroherd", "herd"], ["cooker", "cuisinière", "cocina eléctrica"], [42, 0]),
    F("andle", 1, () => "Anschluss Durchlauferhitzer", "Stk", [null], "none", ["durchlauferhitzer"], ["instantaneous water heater", "calentador instantáneo"], [55, 0]),
    F("anwb", 1, () => "Anschluss Wallbox 11 kW", "Stk", [null], "none", ["wallbox"], [], [140, 0]),
    F("rwm", 1, () => "Rauchwarnmelder", "Stk", [null], "none", ["rauchwarnmelder"], ["rauchmelder", "smoke alarm", "détecteur de fumée", "detector de humo"], [21, 0]),
    F("rinne", 1, (k) => `Kabelrinne ${k} mm`, "m", ["100x60", "200x60", "300x60", "400x60"], "x", ["kabelrinne"], ["kabeltrasse", "rinne", "cable tray", "chemin de câbles", "bandeja"], [9.0, 0.4]),
    F("pas", 1, () => "Potentialausgleichsschiene", "Stk", [null], "none", ["potentialausgleichsschiene"], ["pa-schiene", "earth bar", "barrette de terre"], [18, 0]),
    F("band", 1, () => "Bandstahl 30x3,5 mm Fundamenterder", "m", [null], "none", ["bandstahl"], ["fundamenterder", "banderder"], [3.4, 0]),
    F("mv", 2, (k) => `Mehrschichtverbundrohr ${k} mm`, "m", ["16x2", "20x2", "26x3", "32x3", "40x3,5", "50x4", "63x4,5"], "x", ["mehrschichtverbundrohr"], ["alu-verbund", "verbundrohr", "multilayer", "multicouche", "multicapa"], [3.1, 0.45]),
    F("cu", 2, (k) => `Kupferrohr ${k} mm`, "m", ["15x1", "18x1", "22x1", "28x1,5", "35x1,5", "42x1,5", "54x2"], "x", ["kupferrohr"], ["kupfer", "copper pipe", "tube cuivre", "tubo de cobre"], [6.5, 0.4]),
    F("es", 2, (k) => `Edelstahlrohr Press ${k} mm`, "m", CUS, "mm", ["edelstahlrohr"], ["edelstahl", "stainless", "inox"], [8.2, 0.4]),
    F("ht", 2, (k) => `HT-Rohr DN ${k}`, "m", HTD, "dn", ["ht-rohr"], ["ht", "abflussrohr", "waste pipe", "tubo de desagüe"], [3.0, 0.35]),
    F("ht87", 2, (k) => `HT-Bogen DN ${k} 87°`, "Stk", HTD, "dn", ["ht-bogen", "87°"], ["ht-bogen 87", "87 grad"], [1.6, 0.3]),
    F("ht45", 2, (k) => `HT-Bogen DN ${k} 45°`, "Stk", HTD, "dn", ["ht-bogen", "45°"], ["ht-bogen 45"], [1.5, 0.3]),
    F("kg", 2, (k) => `KG-Rohr DN ${k}`, "m", ["110", "125", "160", "200"], "dn", ["kg-rohr"], ["kg", "grundleitung", "sewer pipe"], [6.0, 0.4]),
    F("dmv", 2, (k) => `Rohrdämmung 9 mm für MV ${k}`, "m", MVOD, "mvod", ["rohrdämmung"], ["dämmung", "isolierung", "insulation", "isolant", "aislamiento"], [1.8, 0.25]),
    F("kh", 2, (k) => `Kugelhahn DN ${k}`, "Stk", ["15", "20", "25", "32", "40", "50"], "dn", ["kugelhahn"], ["absperrhahn", "ball valve", "vanne à boisseau", "llave de paso"], [14, 0.45]),
    F("pb", 2, (k) => `Pressbogen 90° MV ${k}`, "Stk", MVOD, "mvod", ["pressbogen"], ["press elbow"], [4.5, 0.4]),
    F("ts", 2, (k) => `T-Stück MV ${k}`, "Stk", MVOD, "mvod", ["t-stück"], ["tee"], [6.0, 0.4]),
    F("wc", 2, () => "WC wandhängend inkl. Montage", "Stk", [null], "none", ["wc"], ["toilette", "toilet", "inodoro"], [310, 0]),
    F("wt", 2, (k) => `Waschtisch ${k} cm`, "Stk", ["60", "80"], "cm", ["waschtisch"], ["waschbecken", "washbasin", "lavabo"], [180, 0.4]),
    F("dr", 2, () => "Duschrinne 80 cm", "Stk", [null], "none", ["duschrinne"], ["shower channel", "caniveau de douche"], [240, 0]),
    F("uri", 2, () => "Urinal", "Stk", [null], "none", ["urinal"], [], [290, 0]),
    F("vwc", 2, () => "Vorwandelement WC", "Stk", [null], "none", ["vorwandelement", "wc"], [], [220, 0]),
    F("vwt", 2, () => "Vorwandelement Waschtisch", "Stk", [null], "none", ["vorwandelement", "waschtisch"], [], [160, 0]),
    F("agb", 2, () => "Ausgussbecken", "Stk", [null], "none", ["ausgussbecken"], [], [150, 0]),
    F("hk", 3, (k) => { const [t, h, l] = k.split("/"); return `Heizkörper Typ ${t}, H ${h}, L ${l}`; }, "Stk", HK, "hk", ["heizkörper"], ["radiator", "radiateur", "radiador"], [95, 0.07]),
    F("tv", 3, (k) => `Thermostatventil DN ${k}`, "Stk", ["10", "15"], "dn", ["thermostatventil"], ["thermostatic valve", "robinet thermostatique", "válvula termostática"], [16, 0.2]),
    F("rlv", 3, () => "Rücklaufverschraubung DN 15", "Stk", [null], "none", ["rücklaufverschraubung"], [], [9, 0]),
    F("hag", 3, () => "Heizkörper-Anschlussgarnitur", "Stk", [null], "none", ["anschlussgarnitur"], [], [26, 0]),
    F("fbh", 3, (k) => `Fußbodenheizungsrohr PE-RT ${k} mm`, "m", ["16x2", "17x2", "20x2"], "x", ["fußbodenheizungsrohr"], ["fbh-rohr", "heizrohr", "underfloor pipe", "tube plancher chauffant", "tubo de suelo radiante"], [1.3, 0.15]),
    F("hkv", 3, (k) => `Heizkreisverteiler ${k} Heizkreise`, "Stk", range(2, 12, 1), "n", ["heizkreisverteiler"], ["fbh-verteiler", "manifold", "collecteur", "colector"], [120, 0.09]),
    F("sp", 3, () => "Systemplatte Fußbodenheizung", "m²", [null], "none", ["systemplatte"], ["noppenplatte"], [14, 0]),
    F("rds", 3, () => "Randdämmstreifen", "m", [null], "none", ["randdämmstreifen"], ["randstreifen"], [0.9, 0]),
    F("cs", 3, (k) => `C-Stahlrohr ${k} mm`, "m", CUS, "mm", ["c-stahlrohr"], ["c-stahl", "carbon steel pipe"], [5.2, 0.35]),
    F("dcs", 3, (k) => `Rohrdämmung 100 % für C-Stahl ${k} mm`, "m", CUS, "mm", ["rohrdämmung", "c-stahl"], [], [4.0, 0.3]),
    F("wf", 4, (k) => `Wickelfalzrohr DN ${k}`, "m", LDN, "dn", ["wickelfalzrohr"], ["wickelfalz", "spiralfalzrohr", "spiro", "spiral duct", "conduit spiralé", "conducto helicoidal"], [7.5, 0.22]),
    F("b90", 4, (k) => `Bogen 90° DN ${k}`, "Stk", LDN, "dn", ["bogen 90°"], ["bogen 90", "bögen 90", "bend 90", "bends 90", "coude 90", "coudes 90", "codo 90", "codos 90"], [9, 0.22]),
    F("b45", 4, (k) => `Bogen 45° DN ${k}`, "Stk", LDN, "dn", ["bogen 45°"], ["bogen 45", "bögen 45", "bend 45", "bends 45", "coude 45", "coudes 45", "codo 45", "codos 45"], [8, 0.22]),
    F("tsl", 4, (k) => `T-Stück DN ${k}`, "Stk", LDN, "dn", ["t-stück dn"], [], [14, 0.22]),
    F("bsk", 4, (k) => `Brandschutzklappe DN ${k}`, "Stk", ["100", "125", "160", "200", "250", "315"], "dn", ["brandschutzklappe"], ["bsk", "fire damper", "clapet coupe-feu", "compuerta cortafuegos"], [260, 0.12]),
    F("tvz", 4, (k) => `Tellerventil Zuluft DN ${k}`, "Stk", ["100", "125"], "dn", ["tellerventil", "zuluft"], ["supply valve"], [17, 0.15]),
    F("tva", 4, (k) => `Tellerventil Abluft DN ${k}`, "Stk", ["100", "125"], "dn", ["tellerventil", "abluft"], ["extract valve"], [16, 0.15]),
    F("lg", 4, (k) => `Lüftungsgitter ${k} mm`, "Stk", ["325x125", "425x125", "525x125", "625x225"], "x", ["lüftungsgitter"], ["gitter", "grille", "rejilla"], [28, 0.3]),
    F("flex", 4, (k) => `Alu-Flexschlauch DN ${k}`, "m", ["100", "125", "160"], "dn", ["flexschlauch"], ["flex duct", "gaine souple", "tubo flexible"], [4.6, 0.25]),
    F("w1", 5, (k) => `GK-Ständerwand CW ${k}, 1-lagig beplankt`, "m²", ["50", "75", "100"], "cw", ["gk-ständerwand", "1-lagig"], ["ständerwand", "einfach beplankt"], [42, 0.12]),
    F("w2", 5, (k) => `GK-Ständerwand CW ${k}, 2-lagig beplankt`, "m²", ["50", "75", "100"], "cw", ["gk-ständerwand", "2-lagig"], ["ständerwand", "doppelt beplankt", "doppelt"], [58, 0.12]),
    F("vs", 5, () => "Vorsatzschale CW 50", "m²", [null], "none", ["vorsatzschale"], [], [36, 0]),
    F("ad", 5, () => "Abhangdecke GK", "m²", [null], "none", ["abhangdecke"], ["abgehängte decke", "faux plafond", "falso techo"], [48, 0]),
    F("rk", 5, (k) => `Revisionsklappe ${k} mm`, "Stk", ["200x200", "300x300", "400x400", "600x600"], "x", ["revisionsklappe"], ["trappe de visite"], [45, 0.3]),
    F("bsak", 5, () => "Brandschutzabschottung Kabel", "Stk", [null], "none", ["brandschutzabschottung kabel"], ["abschottung"], [65, 0]),
    F("bsar", 5, () => "Brandschutzabschottung Rohr", "Stk", [null], "none", ["brandschutzabschottung rohr"], ["abschottung"], [58, 0]),
  ];
  const ITEMS = [], BYOZ = {}, BYTEXT = {};
  (function build() {
    const r = rng(20261219), groupNo = {}, usedArt = new Set();
    FAM.forEach((f) => {
      groupNo[f.t] = (groupNo[f.t] || 0) + 1; f.items = [];
      f.sizes.forEach((k, i) => {
        let art; do { art = "9" + String(Math.floor(r() * 1e6)).padStart(6, "0"); } while (usedArt.has(art)); usedArt.add(art);
        const price = Math.round(f.p[0] * Math.max(0.3, 1 + f.p[1] * i) * (0.92 + 0.16 * r()) * 100) / 100;
        const it = { oz: `${f.t}.${groupNo[f.t]}.${i + 1}`, art, text: f.name(k), unit: f.unit, price, key: k, fam: f.id, trade: TRADES[f.t - 1] };
        f.items.push(it); ITEMS.push(it); BYOZ[it.oz] = it; BYTEXT[it.text] = it;
      });
    });
  })();

  /* ---------- 2. Spoken install reports, matched by hand ---------- */
  const Rp = (id, lang, text, gold, confirm, tags, why) => ({ id, lang, text, gold: gold.map(([t, qty, unit]) => ({ oz: t ? BYTEXT[t].oz : null, text: t, qty, unit })), confirm, tags, why });
  const REPORTS = [
    Rp("R01", "DE", "Heute 120 Meter NYM-J 3x1,5 im Erdgeschoss verlegt.", [["NYM-J 3x1,5 mm²", 120, "m"]], false, ["clean"], "Estimate wording, digits and unit: the easy case."),
    Rp("R02", "DE", "Wir haben 85 Meter NYM 3 mal 2,5 für die Küche gezogen.", [["NYM-J 3x2,5 mm²", 85, "m"]], false, ["near-duplicate"], "Cross-section spoken as ‘3 mal 2,5’. Reading only ‘NYM’ lands on 3x1,5, one line up and cheaper."),
    Rp("R03", "DE", "Wir haben heute 300 Meter, nein, 30 Meter NYM 5x1,5 verlegt.", [["NYM-J 5x1,5 mm²", 30, "m"]], false, ["correction"], "Self-correction mid-sentence: 300 is withdrawn, 30 counts."),
    Rp("R04", "DE", "18 Schuko-Steckdosen im 1. OG gesetzt.", [["Steckdose Schutzkontakt UP", 18, "Stk"]], false, ["slang", "distractor number"], "The floor number after the item is not a quantity."),
    Rp("R05", "DE", "Im Bad 6 UP-Dosen gesetzt und 25 m Flexrohr M20 verlegt.", [["Gerätedose UP Ø 68 mm", 6, "Stk"], ["Isolierrohr flexibel M20", 25, "m"]], false, ["slang", "multi-item"], "‘UP-Dose’ and ‘Flexrohr’ are site words for Gerätedose and Isolierrohr flexibel."),
    Rp("R06", "DE", "14 Meter Kabelkanal 40x60 an der Werkbankwand montiert.", [["Kabelkanal 40x60 mm, L = 2 m", 7, "Stk"]], true, ["unit mismatch"], "Said in metres, priced per 2 m piece: 14 m is 7 pieces, and the conversion needs a person's OK."),
    Rp("R07", "DE", "Von den 200 Metern NYY-J 5x10 aus dem Angebot sind heute 140 verlegt.", [["NYY-J 5x10 mm²", 140, "m"]], false, ["partial quantity"], "200 is the estimate quantity; 140 is what was installed."),
    Rp("R08", "DE", "4 Bewegungsmelder im Flur montiert.", [[null, 4, null]], true, ["not in estimate"], "No motion detector in the estimate: a supplement, not a position."),
    Rp("R09", "DE", "Zusätzlich 3 Steckdosen mit USB-Ladebuchse gesetzt.", [[null, 3, null]], true, ["not in estimate", "near-duplicate"], "The estimate has plain sockets only. Matching to one bills an item that was not installed."),
    Rp("R10", "DE", "Zwei Heizkörper Typ 22, 600 hoch, 1200 lang, im Wohnzimmer montiert.", [["Heizkörper Typ 22, H 600, L 1200", 2, "Stk"]], false, ["near-duplicate", "number word"], "Nine type 22 radiators differ only by length; the quantity is a word."),
    Rp("R11", "DE", "PA-Schiene im HAR gesetzt, 1 Stück, und 12 m Bandstahl dazu.", [["Potentialausgleichsschiene", 1, "Stk"], ["Bandstahl 30x3,5 mm Fundamenterder", 12, "m"]], false, ["abbreviation", "multi-item"], "‘PA-Schiene’ is the short form of Potentialausgleichsschiene."),
    Rp("R12", "DE", "8 Sicherungen B16 und 2 FI 40 A 4-polig im Verteiler gesetzt.", [["LS-Schalter B16 1-polig", 8, "Stk"], ["FI-Schalter 40 A 30 mA 4-polig", 2, "Stk"]], false, ["slang", "multi-item"], "‘Sicherung’ for LS-Schalter, ‘FI’ for FI-Schalter; 2-pole and 4-pole FI sit next to each other."),
    Rp("R13", "DE", "24 Meter Wickelfalz 160er verlegt und 6 Bögen 90 Grad DN 160 gesetzt.", [["Wickelfalzrohr DN 160", 24, "m"], ["Bogen 90° DN 160", 6, "Stk"]], false, ["slang", "near-duplicate", "multi-item"], "‘160er’ means DN 160; DN 150 is one line above."),
    Rp("R14", "DE", "In Wohnung 3 die Hälfte der 60 m Fußbodenheizungsrohr 16x2 verlegt, also 30 m.", [["Fußbodenheizungsrohr PE-RT 16x2 mm", 30, "m"]], false, ["partial quantity", "distractor number"], "Flat number first, estimate quantity second, installed quantity last."),
    Rp("R15", "DE", "12 Wechselschalter, ich mein Kreuzschalter, 2 Stück, im Treppenhaus.", [["Kreuzschalter UP", 2, "Stk"]], false, ["correction"], "Item and quantity both corrected in one breath."),
    Rp("R16", "DE", "48 m Mehrschichtverbundrohr 20x2 im 2. OG verlegt.", [["Mehrschichtverbundrohr 20x2 mm", 48, "m"]], false, ["distractor number"], "The floor number after the item is not a quantity."),
    Rp("R17", "DE", "75 Meter Alu-Verbund 16er für den Strang Küche gezogen.", [["Mehrschichtverbundrohr 16x2 mm", 75, "m"]], false, ["slang"], "‘Alu-Verbund 16er’ is site talk for Mehrschichtverbundrohr 16x2."),
    Rp("R18", "DE", "6 Stangen Kupferrohr 18x1 verbaut.", [["Kupferrohr 18x1 mm", null, "m"]], true, ["unit mismatch"], "Counted in bars, priced per metre, and the bar length is not in the report: only a person can say how many metres."),
    Rp("R19", "DE", "20 lfm KG 160 verlegt.", [["KG-Rohr DN 160", 20, "m"]], false, ["abbreviation"], "‘lfm’ (laufende Meter) and ‘KG 160’ without ‘DN’."),
    Rp("R20", "DE", "35 Quadratmeter Ständerwand CW 75 doppelt beplankt gestellt.", [["GK-Ständerwand CW 75, 2-lagig beplankt", 35, "m²"]], false, ["slang", "near-duplicate"], "‘doppelt beplankt’ is the 2-lagig position; the 1-lagig one is cheaper."),
    Rp("R21", "DE", "In Raum 14 sechs LS B13 gesetzt.", [["LS-Schalter B13 1-polig", 6, "Stk"]], false, ["abbreviation", "number word", "distractor number"], "Room number first, quantity as a word."),
    Rp("R22", "DE", "22 m HT-Rohr DN 110 an Steigstrang 2 verlegt.", [["HT-Rohr DN 110", 22, "m"]], false, ["distractor number"], "The riser number after the item is not a quantity."),
    Rp("R23", "DE", "3 Brandschutzklappen DN 200 im Schacht eingebaut.", [["Brandschutzklappe DN 200", 3, "Stk"]], false, ["clean"], "Plural of the estimate wording."),
    Rp("R24", "DE", "Heute 2 Heizkreisverteiler mit 8 Heizkreisen gesetzt und 110 m² Systemplatte verlegt.", [["Heizkreisverteiler 8 Heizkreise", 2, "Stk"], ["Systemplatte Fußbodenheizung", 110, "m²"]], false, ["clean", "multi-item"], "Two items; ‘8 Heizkreise’ is the size, not the count."),
    Rp("R25", "DE", "15 Abdeckrahmen 3-fach montiert.", [["Abdeckrahmen 3-fach", 15, "Stk"]], false, ["clean"], "Plain report."),
    Rp("R26", "EN", "Ran 60 metres of NYM 5 by 2.5 in the basement.", [["NYM-J 5x2,5 mm²", 60, "m"]], false, ["near-duplicate"], "‘5 by 2.5’ with a decimal point, against an estimate that writes 5x2,5."),
    Rp("R27", "EN", "Fitted 22 sockets and 22 back boxes on the second floor.", [["Steckdose Schutzkontakt UP", 22, "Stk"], ["Gerätedose UP Ø 68 mm", 22, "Stk"]], false, ["slang", "multi-item"], "English site words for German positions."),
    Rp("R28", "EN", "Installed 40, sorry, 4 breakers C16 in the main board.", [["LS-Schalter C16 1-polig", 4, "Stk"]], false, ["correction", "slang"], "40 is withdrawn; C16 sits next to B16."),
    Rp("R29", "EN", "Of the 50 metres of copper pipe 28 by 1.5, we did 35 today.", [["Kupferrohr 28x1,5 mm", 35, "m"]], false, ["partial quantity"], "50 is the planned length, 35 is installed."),
    Rp("R30", "EN", "Put in 3 outdoor floodlights by the car park.", [[null, 3, null]], true, ["not in estimate"], "No floodlight in the estimate."),
    Rp("R31", "EN", "Hung 3 type 22 radiators, 600 by 1400.", [["Heizkörper Typ 22, H 600, L 1400", 3, "Stk"]], false, ["near-duplicate"], "Height by length in English word order."),
    Rp("R32", "EN", "Laid 18 metres of spiral duct DN 125 and fitted 2 fire dampers DN 125.", [["Wickelfalzrohr DN 125", 18, "m"], ["Brandschutzklappe DN 125", 2, "Stk"]], false, ["slang", "multi-item"], "Same DN on two different positions."),
    Rp("R33", "EN", "Pulled 150 metres of Cat 7 data cable through the risers.", [["Datenkabel Cat.7 S/FTP 4x2xAWG23", 150, "m"]], false, ["slang"], "The 7 in ‘Cat 7’ is not a quantity; Cat.6A is the neighbour."),
    Rp("R34", "FR", "Posé 90 mètres de câble NYM 3x2,5 au rez-de-chaussée.", [["NYM-J 3x2,5 mm²", 90, "m"]], false, ["clean"], "French sentence, German product code."),
    Rp("R35", "FR", "Installé 16 prises et 16 boîtes d'encastrement dans les chambres.", [["Steckdose Schutzkontakt UP", 16, "Stk"], ["Gerätedose UP Ø 68 mm", 16, "Stk"]], false, ["slang", "multi-item"], "French words for socket and back box."),
    Rp("R36", "FR", "Tiré 250 mètres, non, 25 mètres de gaine ICTA de 20.", [["Isolierrohr flexibel M20", 25, "m"]], false, ["correction", "slang"], "Correction plus ‘gaine ICTA de 20’ for flexible conduit M20; 25 is also a conduit size."),
    Rp("R37", "FR", "Posé 10 mètres de goulotte 60x60.", [["Kabelkanal 60x60 mm, L = 2 m", 5, "Stk"]], true, ["unit mismatch"], "Metres against a per-piece price: 10 m is 5 pieces, to be confirmed."),
    Rp("R38", "FR", "Monté 4 radiateurs type 33, 600 par 1000.", [["Heizkörper Typ 33, H 600, L 1000", 4, "Stk"]], false, ["near-duplicate"], "Seven type 33 lengths in the estimate."),
    Rp("R39", "FR", "Posé 2 chauffe-eau thermodynamiques au sous-sol.", [[null, 2, null]], true, ["not in estimate"], "Heat pump water heaters are not in the estimate."),
    Rp("R40", "ES", "Hoy tendimos 45 metros de NYM 5x1,5 en la cocina.", [["NYM-J 5x1,5 mm²", 45, "m"]], false, ["clean"], "Spanish sentence, German product code."),
    Rp("R41", "ES", "Pusimos 70 metros de cable NYY 5 por 16.", [["NYY-J 5x16 mm²", 70, "m"]], false, ["near-duplicate"], "‘5 por 16’; nine NYY-J cross-sections in the estimate."),
    Rp("R42", "ES", "Montamos 12 enchufes y 12 cajas de mecanismo en el pasillo.", [["Steckdose Schutzkontakt UP", 12, "Stk"], ["Gerätedose UP Ø 68 mm", 12, "Stk"]], false, ["slang", "multi-item"], "Spanish words for socket and back box."),
    Rp("R43", "ES", "Colocamos 8, no, 9 magnetotérmicos B10.", [["LS-Schalter B10 1-polig", 9, "Stk"]], false, ["correction", "slang"], "8 is withdrawn, 9 counts."),
    Rp("R44", "ES", "De los 300 metros de tubo multicapa 26x3, hemos instalado 120.", [["Mehrschichtverbundrohr 26x3 mm", 120, "m"]], false, ["partial quantity", "slang"], "300 is planned, 120 installed."),
    Rp("R45", "ES", "En el piso 4 pusimos 8 metros de canaleta 30x30.", [["Kabelkanal 30x30 mm, L = 2 m", 4, "Stk"]], true, ["unit mismatch", "distractor number"], "Floor number first; 8 m against a per-piece price is 4 pieces, to be confirmed."),
    Rp("R46", "ES", "Instalamos 6 detectores de movimiento.", [[null, 6, null]], true, ["not in estimate"], "No motion detector in the estimate."),
  ];

  /* ---------- 3. Two rule-based matchers (stand-ins for Match versions) ---------- */
  const L = "a-z0-9äöüßéèêàâçíóúñ";
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const kwRe = {}; const kwR = (k) => kwRe[k] || (kwRe[k] = new RegExp(`(^|[^${L}])(${reEsc(k)})` + (k.length <= 3 ? `(?=$|[^${L}])` : ""), "g"));
  const UNITS1 = [["m²", ["m²", "qm", "quadratmeter"]], ["m", ["m", "meter", "metern"]], ["Stk", ["stück", "stk"]], ["Stange", ["stangen", "stange"]]];
  const UNITS2 = [["m²", ["m²", "qm", "quadratmeter", "square metres", "mètres carrés", "metros cuadrados"]], ["m", ["m", "meter", "metern", "lfm", "metres", "meters", "metre", "mètres", "mètre", "metros", "metro"]], ["Stk", ["stück", "stk", "pieces", "pcs", "pièces", "unidades"]], ["Stange", ["stangen", "stange", "bars", "barres", "barras"]]];
  const unitAt = (s, i, v2) => { const rest = s.slice(i).replace(/^\s+/, ""); for (const [u, ws] of v2 ? UNITS2 : UNITS1) for (const w of [...ws].sort((a, b) => b.length - a.length)) if (rest.startsWith(w) && !new RegExp(`^[${L}²]`).test(rest.slice(w.length))) return u; return null; };
  const NUMW = { ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, "fünf": 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, "zwölf": 12, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, twelve: 12, deux: 2, trois: 3, quatre: 4, cinq: 5, douze: 12, cuatro: 4, cinco: 5, seis: 6, doce: 12 };
  const CORR = /(?:^|[\s,])(nein|no|non|sorry|perdón|pardon|ich mein|je veux dire|quiero decir)(?=[\s,])/g;

  // size parsers: return [{key, i, len}] spans; key may hold * as a wildcard
  function parseSize(f, s, v2) {
    const at = (m, key) => ({ key, i: m.index, len: m[0].length });
    let m;
    if (f.kind === "x") { if ((m = /\d+(?:,\d+)?x\d+(?:,\d+)?(?:x\d+(?:,\d+)?)?/.exec(s))) return [at(m, m[0])]; if (v2 && (m = /(\d+)er\b/.exec(s))) return [at(m, m[1] + "x*")]; return []; }
    if (["dn", "m", "mm", "mvod", "cw", "cm", "n"].includes(f.kind)) {
      const pats = { dn: [/dn ?(\d+)/], m: [/\bm ?(\d\d)\b/], mm: [/(\d\d) ?mm\b/], mvod: [/mv ?(\d\d)/], cw: [/cw ?(\d+)/], cm: [/(\d\d) ?cm\b/], n: [/(\d+)[- ]?fach/, /(\d+) heizkreise/] }[f.kind];
      for (const p of pats) if ((m = p.exec(s))) return [at(m, m[1])];
      if (v2 && f.kind !== "n") {
        if ((m = /\b(\d{2,3})er\b/.exec(s)) && f.sizes.includes(m[1])) return [at(m, m[1])];
        const re = /\d+(?:,\d+)?/g; while ((m = re.exec(s))) if (f.sizes.includes(m[0]) && !unitAt(s, m.index + m[0].length, true)) return [at(m, m[0])];
      }
      return [];
    }
    if (f.kind === "ls") { if ((m = /\b([bc]) ?(\d\d)\b/.exec(s))) return [at(m, m[1].toUpperCase() + m[2])]; return []; }
    if (f.kind === "typ") { if ((m = /typ ?(1\+2|3)/.exec(s))) return [at(m, m[1])]; return []; }
    if (f.kind === "fi") { const a = /(\d\d) ?a\b/.exec(s), p = /(\d)-polig|(\d)p\b|(\d) pôles|(\d) polos/.exec(s); if (!a && !p) return []; const out = [{ key: `${a ? a[1] : "*"}/${p ? p[1] || p[2] || p[3] || p[4] : "*"}`, i: a ? a.index : p.index, len: a ? a[0].length : p[0].length }]; if (a && p) out.push(at(p, "")); return out; }
    if (f.kind === "hk") {
      const t = /(?:typ|type|tipo) ?(\d\d)/.exec(s) || (v2 && /\b(11|22|33)er\b/.exec(s)), hl = /(\d{3})x(\d{3,4})/.exec(s), h = /(\d{3}) ?hoch|\bh ?(\d{3})\b/.exec(s), l = /(\d{3,4}) ?lang|\bl ?(\d{3,4})\b/.exec(s);
      if (!t && !hl && !h && !l) return [];
      const key = `${t ? t[1] : "*"}/${hl ? hl[1] : h ? h[1] || h[2] : "*"}/${hl ? hl[2] : l ? l[1] || l[2] : "*"}`;
      return [t, hl, h, l].filter(Boolean).map((mm, j) => ({ key: j ? "" : key, i: mm.index, len: mm[0].length }));
    }
    return [];
  }
  const keyMatch = (k, want) => new RegExp("^" + reEsc(want).replace(/\\\*/g, ".*") + "$").test(k);
  const blank = (s, i, len) => s.slice(0, i) + " ".repeat(len) + s.slice(i + len);

  function familyOf(s, v2) {
    let best = null, bs = 0, spans = [];
    FAM.forEach((f) => {
      let sc = 0; const sp = [];
      for (const k of v2 ? f.kw1.concat(f.kw2) : f.kw1) { const re = kwR(k); re.lastIndex = 0; let m; let hit = false; while ((m = re.exec(s))) { hit = true; sp.push({ i: m.index + m[1].length, len: m[2].length }); } if (hit) sc += k.length; }
      if (sc > bs) { bs = sc; best = f; spans = sp; }
    });
    return best ? { f: best, spans } : null;
  }

  function matchSegment(seg, v2) {
    let work = seg;
    if (v2) { let last = -1, m; CORR.lastIndex = 0; while ((m = CORR.exec(seg))) last = m.index + m[0].length; if (last > 0 && familyOf(seg.slice(last), true)) work = seg.slice(last); }
    const fam = familyOf(work, v2);
    let masked = work, item = null, confirm = false;
    if (fam) {
      const spans = parseSize(fam.f, work, v2);
      const key = spans.length ? spans[0].key : null;
      spans.concat(fam.spans).forEach((sp) => (masked = blank(masked, sp.i, sp.len)));
      const cands = fam.f.items.filter((it) => (key ? keyMatch(it.key, key) : true));
      if (fam.f.items.length === 1) item = fam.f.items[0];
      else if (!key) { item = fam.f.items[0]; if (v2) confirm = true; }
      else if (!cands.length) { if (v2) { item = null; confirm = true; } else item = fam.f.items[0]; }
      else { item = cands[0]; if (v2 && cands.length > 1) confirm = true; }
    }
    masked = masked.replace(/\d+ ?(grad|°)/g, (x) => " ".repeat(x.length)).replace(/\d+ ?ma\b/g, (x) => " ".repeat(x.length));
    const nums = []; const re = /\d+(?:,\d+)?/g; let m; while ((m = re.exec(masked))) nums.push({ v: parseFloat(m[0].replace(",", ".")), end: m.index + m[0].length });
    const n = nums.length ? (v2 ? nums[nums.length - 1] : nums[0]) : null;
    if (!fam) return v2 && n ? { line: { oz: null, qty: n.v, unit: unitAt(masked, n.end, true) }, confirm: true } : null;
    const spoken = n ? unitAt(masked, n.end, v2) : null;
    const line = { oz: item ? item.oz : null, qty: n ? n.v : null, unit: spoken || (item ? item.unit : null) };
    if (v2 && item && spoken && spoken !== item.unit) confirm = true;
    if (v2 && !n) confirm = true;
    return { line, confirm };
  }

  function runMatcher(text, v2) {
    let s = text.toLowerCase().replace(/×/g, "x").replace(/(\d)\.(\d)/g, "$1,$2").replace(/[.!?]\s*$/, "");
    s = s.replace(/(\d)\s*x\s*(?=\d)/g, "$1x");
    if (v2) {
      s = s.replace(new RegExp(`(^|[^${L}])(${Object.keys(NUMW).join("|")})(?=$|[^${L}])`, "g"), (x, p, w) => p + NUMW[w]);
      s = s.replace(/(\d+(?:,\d+)?)\s*(?:mal|by|par|fois|por)\s*(?=\d)/g, "$1x");
    }
    const segs = s.split(/\s+(?:und|and|et|y)\s+|;\s*/);
    const out = { confirm: false, lines: [] };
    segs.forEach((seg) => { const r = matchSegment(seg, v2); if (r) { out.lines.push(r.line); if (r.confirm) out.confirm = true; } });
    if (!out.lines.length) out.confirm = true;
    return out;
  }
  const RELEASES = {
    "Matcher v1 (keyword baseline)": Object.fromEntries(REPORTS.map((r) => [r.id, runMatcher(r.text, false)])),
    "Matcher v2 (slang, corrections, unit check)": Object.fromEntries(REPORTS.map((r) => [r.id, runMatcher(r.text, true)])),
  };

  /* ---------- 4. Scorer ---------- */
  const val = (l) => (l && l.oz && BYOZ[l.oz] && typeof l.qty === "number" ? l.qty * BYOZ[l.oz].price : 0);
  function scoreReport(rep, out) {
    out = out || { confirm: false, lines: [] };
    const pred = (out.lines || []).map((l) => ({ ...l })), used = new Set(), pairs = [];
    rep.gold.forEach((g, gi) => { const j = pred.findIndex((p, k) => !used.has(k) && g.oz && p.oz === g.oz); if (j >= 0) { used.add(j); pairs[gi] = pred[j]; } });
    rep.gold.forEach((g, gi) => { if (pairs[gi]) return; let j = pred.findIndex((p, k) => !used.has(k) && !g.oz && !p.oz); if (j < 0) j = pred.findIndex((p, k) => !used.has(k) && !rep.gold.some((gg) => gg.oz && gg.oz === p.oz)); if (j >= 0) { used.add(j); pairs[gi] = pred[j]; } });
    const lines = rep.gold.map((g, gi) => { const p = pairs[gi] || null;
      const posOk = g.oz ? !!p && p.oz === g.oz : !p || !p.oz;
      const qtyOk = g.qty == null ? null : !!p && typeof p.qty === "number" && Math.abs(p.qty - g.qty) < 1e-9;
      const unitOk = g.unit == null ? null : !!p && p.unit === g.unit;
      return { g, p, posOk, qtyOk, unitOk, ok: posOk && qtyOk !== false && unitOk !== false }; });
    const extras = pred.filter((_, k) => !used.has(k));
    const linesOk = lines.every((l) => l.ok) && !extras.length;
    const asked = !!out.confirm;
    let outcome, euro = 0;
    if (asked) outcome = rep.confirm ? "asked" : "unneeded ask";
    else if (linesOk) outcome = "right";
    else {
      outcome = "silent wrong";
      lines.forEach((l) => { if (l.g.qty == null && l.g.oz) return; euro += Math.abs(val(l.p) - (l.g.oz ? l.g.qty * BYOZ[l.g.oz].price : 0)); });
      extras.forEach((p) => (euro += val(p)));
    }
    return { rep, out, lines, extras, outcome, pass: outcome === "right" || outcome === "asked", euro };
  }
  function scoreAll(rel) {
    const reps = REPORTS.map((r) => scoreReport(r, rel[r.id]));
    const L2 = reps.flatMap((x) => x.lines);
    const c = (arr, f) => arr.filter(f).length;
    return { reps,
      pos: [c(L2, (l) => l.posOk), L2.length], qty: [c(L2, (l) => l.qtyOk === true), c(L2, (l) => l.qtyOk !== null)], unit: [c(L2, (l) => l.unitOk === true), c(L2, (l) => l.unitOk !== null)],
      asked: [c(reps, (x) => x.outcome === "asked"), c(REPORTS, (r) => r.confirm)], unneeded: c(reps, (x) => x.outcome === "unneeded ask"),
      silent: c(reps, (x) => x.outcome === "silent wrong"), euro: reps.reduce((a, x) => a + x.euro, 0), pass: c(reps, (x) => x.pass) };
  }

  /* ---------- 5. UI ---------- */
  const PILL = { right: "good", asked: "good", "unneeded ask": "warn", "silent wrong": "bad" };
  const lineTxt = (l) => (!l ? "nothing" : `${l.oz ? `<span class="mono">${esc(l.oz)}</span> ${esc(BYOZ[l.oz] ? BYOZ[l.oz].text : "unknown OZ")}` : "<i>no position</i>"} · ${fmtQ(l.qty)} ${esc(l.unit || "")}`);
  const TAGS = [...new Set(REPORTS.flatMap((r) => r.tags))];
  const COLORS = ["#8b93a7", "#2f5bea", "#1f7a4d"];

  if (typeof document === "undefined") { if (typeof window !== "undefined") window.__bnm = { ITEMS, REPORTS, RELEASES, scoreAll, scoreReport, runMatcher }; return; }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    // estimate
    $("bnm-est-sum").innerHTML = `${ITEMS.length} positions · ${TRADES.map((t) => `${t} ${ITEMS.filter((i) => i.trade === t).length}`).join(" · ")}`;
    const drawEst = () => { const q = $("bnm-filter").value.trim().toLowerCase(); const rows = ITEMS.filter((i) => !q || (i.oz + " " + i.art + " " + i.text).toLowerCase().includes(q));
      $("bnm-est").innerHTML = `<table><tr><th>OZ</th><th>Art.-Nr.</th><th>Kurztext</th><th>Einheit</th><th>EP</th></tr>${rows.map((i) => `<tr><td class="mono">${i.oz}</td><td class="mono">${i.art}</td><td>${esc(i.text)}</td><td>${esc(i.unit)}</td><td class="mono">${eur(i.price)}</td></tr>`).join("")}</table>${rows.length ? "" : '<p class="note" style="padding:0 10px">No position matches.</p>'}`; };
    $("bnm-filter").oninput = drawEst; drawEst();
    // releases + scoring
    const rels = { ...RELEASES }; let cur = Object.keys(RELEASES)[1]; const ta = $("bnm-ta");
    const custom = () => { try { const o = JSON.parse(ta.value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by report id, e.g. {\"R01\": {\"confirm\": false, \"lines\": [{\"oz\": \"1.1.1\", \"qty\": 120, \"unit\": \"m\"}]}}"); return o; } catch (e) { $("bnm-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return null; } };
    const drawTabs = () => { $("bnm-tabs").innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("bnm-tabs").children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(REPORTS.map((r) => [r.id, { confirm: false, lines: [] }])) : RELEASES[cur], null, 1); drawTabs(); run(); })); };
    const stat = (label, v, note, color) => `<div class="card"><div class="label">${label}</div><div class="stat" ${color ? `style="color:${color}"` : ""}>${v}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const run = () => {
      const rel = custom(); if (!rel) return; rels[cur] = rel;
      const S = scoreAll(rel), base = scoreAll(RELEASES[Object.keys(RELEASES)[0]]);
      const names = Object.keys(RELEASES).concat(cur === "Paste my own" ? [cur] : []); const all = names.map((n) => [n, n === cur ? S : scoreAll(rels[n])]);
      const pct = (a) => (a[1] ? Math.round((100 * a[0]) / a[1]) : 0);
      const groups = TAGS.map((t) => [t, REPORTS.filter((r) => r.tags.includes(t))]).concat(["DE", "EN", "FR", "ES"].map((l) => ["spoken in " + l, REPORTS.filter((r) => r.lang === l)]));
      const chart = `<div class="card" style="margin-top:14px"><div class="label">Reports handled right, by trap and language</div><div class="row small" style="margin-bottom:8px">${all.map(([n], i) => `<span><span class="bnm-sw" style="background:${COLORS[i]}"></span>${esc(n)}</span>`).join("")}</div>${groups.map(([t, rs]) => `<div class="bnm-cr"><div class="small">${esc(t)} <span class="note">(${rs.length})</span></div><div>${all.map(([, s], i) => { const p = rs.filter((r) => s.reps.find((x) => x.rep === r).pass).length; return `<div class="bnm-br"><div class="bar"><span style="width:${(100 * p) / rs.length}%;background:${COLORS[i]}"></span></div><span class="mono small">${p}/${rs.length}</span></div>`; }).join("")}</div></div>`).join("")}</div>`;
      const fails = S.reps.filter((x) => !x.pass);
      const regress = cur === Object.keys(RELEASES)[0] ? [] : S.reps.filter((x, i) => !x.pass && base.reps[i].pass);
      $("bnm-out").innerHTML = `<div class="grid3">
        ${stat("Positions right", `${S.pos[0]}<small>/${S.pos[1]} lines</small>`, `${pct(S.pos)}% · a line with no position in the estimate counts as right only if left unmatched`)}
        ${stat("Quantities right", `${S.qty[0]}<small>/${S.qty[1]}</small>`, `${pct(S.qty)}% · in the estimate's unit`)}
        ${stat("Units right", `${S.unit[0]}<small>/${S.unit[1]}</small>`, `${pct(S.unit)}%`)}
        ${stat("Asked when it should", `${S.asked[0]}<small>/${S.asked[1]} reports</small>`, `${S.unneeded} asked without need`)}
        ${stat("Passed silently, but wrong", `${S.silent}<small> reports</small>`, "went straight to the Aufmaß with a wrong line", S.silent ? "var(--bad)" : "var(--good)")}
        ${stat("€ off in those reports", eur(S.euro), "absolute gap to the hand-matched value", S.euro ? "var(--bad)" : "var(--good)")}</div>${chart}
        ${regress.length ? `<div class="callout warn" style="margin-top:14px"><b>Regressions vs ${esc(Object.keys(RELEASES)[0])}:</b> ${regress.map((x) => `<span class="mono">${x.rep.id}</span>`).join(", ")}</div>` : ""}
        <div class="label" style="margin-top:16px">Reports not handled right (${fails.length}/${REPORTS.length})</div>
        ${fails.map((x) => `<div class="case fail"><div class="row" style="justify-content:space-between"><b class="mono">${x.rep.id} · ${x.rep.lang}</b><span class="pill ${PILL[x.outcome]}">${x.outcome}${x.euro ? " · " + eur(x.euro) : ""}</span></div><div>“${esc(x.rep.text)}”</div><div class="meta">${x.lines.map((l) => `expected ${lineTxt(l.g.oz || l.g.qty != null ? l.g : null)} → got ${lineTxt(l.p)} ${[l.posOk ? "" : "position", l.qtyOk === false ? "quantity" : "", l.unitOk === false ? "unit" : ""].filter(Boolean).map((w) => `<span class="pill bad">${w}</span>`).join(" ")}`).join("<br>")}${x.extras.length ? `<br>extra line: ${x.extras.map(lineTxt).join("; ")}` : ""}<br>${esc(x.rep.why)}</div></div>`).join("")}`;
      drawReport();
    };
    // report viewer
    const sel = $("bnm-rep"); sel.innerHTML = REPORTS.map((r) => `<option value="${r.id}">${r.id} · ${r.lang} · ${esc(r.tags.join(", "))}</option>`).join("");
    const drawReport = () => { const r = REPORTS.find((x) => x.id === sel.value);
      $("bnm-view").innerHTML = `<div class="card"><div class="label">Spoken report (${r.lang}), synthetic</div><p style="font-size:18px;margin:4px 0 10px">“${esc(r.text)}”</p><div class="note">${esc(r.why)}</div>
        <div class="tablewrap" style="margin-top:12px"><table><tr><th>Matched by hand</th><th>Menge</th><th>Value</th></tr>${r.gold.map((g) => `<tr><td>${g.oz ? `<span class="mono">${g.oz}</span> ${esc(g.text)}` : "<i>not in the estimate</i>"}</td><td class="mono">${fmtQ(g.qty)} ${esc(g.unit || "")}</td><td class="mono">${g.oz && g.qty != null ? eur(g.qty * BYOZ[g.oz].price) : "–"}</td></tr>`).join("")}</table></div>
        <p class="small" style="margin:10px 0 0">Ask a person to confirm: <b>${r.confirm ? "yes" : "no"}</b></p></div>
        <div style="margin-top:10px">${Object.keys(rels).map((n) => { const x = scoreReport(r, rels[n][r.id]); return `<div class="case ${x.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><b class="small">${esc(n)}</b><span class="pill ${PILL[x.outcome]}">${x.outcome}</span></div><div class="meta">${(x.out.lines || []).map(lineTxt).join("<br>") || "no lines"} · asks: ${x.out.confirm ? "yes" : "no"}</div></div>`; }).join("")}</div>`; };
    sel.onchange = drawReport;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); drawTabs(); run();
    $("bnm-go").onclick = run;
  });
})();
