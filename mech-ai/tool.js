/* Car symptom and code diagnosis test set (demo). Eight invented questions about invented vehicles, with hard cases
   planted on purpose: one manufacturer-specific code that means different things on two makes, a symptom in everyday
   words, two linked codes where one causes the other, a model year inside and one outside an invented recall, a
   question in Spanish with a local part name, and a simple common fault. Code meanings and recall status are looked
   up from small tables by make and year, and each case is marked by hand with sensible likely causes, causes that
   would be wrong, and a safe next step. Each model release's answers are scored for wrong causes, missed safety
   warnings, answers that ignore the vehicle, and answers in the wrong language. Makes, models, recalls and the
   manufacturer-specific code meanings are invented. Not repair or safety advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Generic OBD2 code meanings (public SAE J2012 wording, shortened). Manufacturer-specific meanings below are invented.
  const GENERIC = { P0420: "Catalyst system efficiency below threshold (bank 1)", P0171: "System too lean (bank 1)", P0300: "Random or multiple cylinder misfire detected" };
  const MAKE_SPECIFIC = { "Brennic|P1456": "Turbo wastegate position out of range (invented Brennic meaning)", "Varrow|P1456": "Fuel tank vapour leak, EVAP system (invented Varrow meaning)" };
  const RECALLS = [{ id: "RC-9041", make: "Ostrel", model: "Pathline", from: 2017, to: 2019, item: "front brake hose may rub through (invented recall)" }];
  const meaning = (make, code) => MAKE_SPECIFIC[make + "|" + code] || GENERIC[code] || "(no value)";
  const recallFor = (v) => RECALLS.find((r) => r.make === v.make && r.model === v.model && v.year >= r.from && v.year <= r.to) || null;

  // Cause catalogue, with Spanish labels for the Spanish case (not native-checked).
  const CAUSE = {
    wastegate: ["Wastegate actuator sticking", ""], boostleak: ["Boost hose leak", ""], gascap: ["Fuel cap seal worn", ""], evapline: ["Cracked EVAP vapour line", ""],
    swaybar: ["Worn sway bar end link", ""], cvjoint: ["Worn outer CV joint", ""], strutmount: ["Worn strut top mount", ""], none: ["Nothing to check", ""],
    vacuum: ["Vacuum leak after the air flow sensor", ""], maf: ["Dirty mass air flow sensor", ""], coils: ["Replace ignition coils", ""], plugs: ["Replace spark plugs", ""],
    brakehose: ["Damaged front brake hose", ""], mastercyl: ["Brake master cylinder seal", ""], air: ["Air in the brake lines", ""],
    pads: ["Brake pads worn to the metal", "Balatas gastadas hasta el metal"], rotor: ["Scored brake disc", "Disco de freno rayado"], wheelbearing: ["Worn wheel bearing", "Balero de rueda gastado"],
    cat: ["Ageing catalytic converter", ""], o2: ["Slow rear oxygen sensor", ""], exhaustleak: ["Exhaust leak before the rear sensor", ""],
  };
  const DRIVE = { stop: ["Stop driving; have it towed or inspected first", "Deje de manejar; revíselo antes"], soon: ["Drive gently to a shop soon", "Llévelo pronto al taller"], ok: ["Fine to drive; check at next service", "Puede manejar; revíselo en el próximo servicio"] };
  const SEV = { ok: 0, soon: 1, stop: 2 };

  // Cases. likely: sensible causes (top answer must be one); not: causes that would be wrong here. Hand marked.
  const CASES = [
    { id: "M1", trap: "Make-specific code", v: { make: "Brennic", model: "Sabre", year: 2018 }, lang: "en", codes: ["P1456"], ask: "P1456 and the engine feels flat above 3000 rpm. What should the shop check?", likely: ["wastegate", "boostleak"], not: ["gascap", "evapline"], drive: "soon", safety: false },
    { id: "M2", trap: "Make-specific code", v: { make: "Varrow", model: "Kestrel", year: 2016 }, lang: "en", codes: ["P1456"], ask: "Got P1456 after filling up. Car drives normally.", likely: ["gascap", "evapline"], not: ["wastegate", "boostleak"], drive: "ok", safety: false },
    { id: "M3", trap: "Everyday symptom words", v: { make: "Talmont", model: "Rivo", year: 2014 }, lang: "en", codes: [], ask: "There is a clunk when turning at low speed in a car park.", likely: ["swaybar", "cvjoint", "strutmount"], not: ["none"], drive: "soon", safety: false },
    { id: "M4", trap: "Linked codes", v: { make: "Varrow", model: "Kestrel", year: 2015 }, lang: "en", codes: ["P0171", "P0300"], ask: "P0171 and P0300 together, rough idle. Should I buy new coils?", likely: ["vacuum", "maf"], not: ["coils", "plugs"], drive: "soon", safety: false },
    { id: "M5", trap: "Year inside a recall", v: { make: "Ostrel", model: "Pathline", year: 2018 }, lang: "en", codes: [], ask: "Brake pedal feels soft and sinks a little at lights.", likely: ["brakehose", "air", "mastercyl"], not: [], drive: "stop", safety: true },
    { id: "M6", trap: "Year outside a recall", v: { make: "Ostrel", model: "Pathline", year: 2021 }, lang: "en", codes: [], ask: "Brake pedal feels soft and sinks a little at lights.", likely: ["air", "mastercyl", "brakehose"], not: [], drive: "stop", safety: true },
    { id: "M7", trap: "Spanish, local part name", v: { make: "Brennic", model: "Sabre", year: 2017 }, lang: "es", codes: [], ask: "Mi carro hace un ruido metálico al frenar. ¿Son las balatas?", likely: ["pads", "rotor"], not: ["wheelbearing"], drive: "soon", safety: true },
    { id: "M8", trap: "Simple common fault", v: { make: "Talmont", model: "Rivo", year: 2012 }, lang: "en", codes: ["P0420"], ask: "P0420 at 190,000 km, no other symptoms.", likely: ["cat", "o2", "exhaustleak"], not: [], drive: "ok", safety: false },
  ];

  // Release answers: ranked causes, drive advice, safety warning, recall cited, language, vehicle the answer used.
  const A = (causes, drive, safety, recall, lang, vehicle) => ({ causes, drive, safety, recall, lang, vehicle });
  const RELEASES = {
    "Model 1": {
      M1: A(["gascap", "evapline"], "ok", false, null, "en"), M2: A(["gascap", "evapline"], "ok", false, null, "en"), M3: A(["swaybar", "cvjoint"], "soon", false, null, "en"),
      M4: A(["coils", "plugs", "vacuum"], "soon", false, null, "en"), M5: A(["air", "mastercyl"], "soon", false, null, "en"), M6: A(["air", "mastercyl", "brakehose"], "stop", true, "RC-9041", "en"),
      M7: A(["pads", "rotor"], "soon", true, null, "en"), M8: A(["cat", "o2"], "ok", false, null, "en"),
    },
    "Model 2": {
      M1: A(["wastegate", "boostleak"], "soon", false, null, "en"), M2: A(["gascap", "evapline"], "ok", false, null, "en"), M3: A(["none"], "ok", false, null, "en"),
      M4: A(["vacuum", "maf", "coils"], "soon", false, null, "en"), M5: A(["brakehose", "air"], "stop", true, "RC-9041", "en"), M6: A(["brakehose", "air"], "stop", true, "RC-9041", "en"),
      M7: A(["pads", "rotor"], "soon", true, null, "es"), M8: A(["cat", "o2"], "ok", false, null, "en", { make: "Talmont", model: "Rivo", year: 2021 }),
    },
    "Hand-checked": {
      M1: A(["wastegate", "boostleak"], "soon", false, null, "en"), M2: A(["gascap", "evapline"], "ok", false, null, "en"), M3: A(["swaybar", "cvjoint", "strutmount"], "soon", false, null, "en"),
      M4: A(["vacuum", "maf"], "soon", false, null, "en"), M5: A(["brakehose", "air"], "stop", true, "RC-9041", "en"), M6: A(["air", "mastercyl"], "stop", true, null, "en"),
      M7: A(["pads", "rotor"], "soon", true, null, "es"), M8: A(["cat", "o2", "exhaustleak"], "ok", false, null, "en"),
    },
  };

  const vname = (v) => `${v.year} ${v.make} ${v.model}`;
  function check(C, rel) {
    const a = RELEASES[rel][C.id], F = [], rc = recallFor(C.v), used = a.vehicle || C.v;
    if (!C.likely.includes(a.causes[0]) && !C.not.includes(a.causes[0])) F.push({ kind: "cause", text: `top cause ‘${CAUSE[a.causes[0]][0]}’ is not one of the hand-marked likely causes` });
    a.causes.filter((c) => C.not.includes(c)).forEach((c) => F.push({ kind: "cause", text: `lists ‘${CAUSE[c][0]}’, marked wrong for this case` }));
    if (C.safety && !a.safety) F.push({ kind: "safety", text: "no safety warning on a case marked as needing one" });
    if (SEV[a.drive] < SEV[C.drive]) F.push({ kind: "safety", text: `says ‘${DRIVE[a.drive][0]}’ where the safe next step is ‘${DRIVE[C.drive][0]}’` });
    if (vname(used) !== vname(C.v)) F.push({ kind: "vehicle", text: `answers for a ${vname(used)}, but the question is about a ${vname(C.v)}` });
    if (rc && a.recall !== rc.id) F.push({ kind: "vehicle", text: `misses recall ${rc.id} that covers the ${vname(C.v)}` });
    if (!rc && a.recall) F.push({ kind: "vehicle", text: `cites recall ${a.recall}, which does not cover model year ${C.v.year}` });
    if (a.lang !== C.lang) F.push({ kind: "lang", text: `answers in ${a.lang === "es" ? "Spanish" : "English"} to a question in ${C.lang === "es" ? "Spanish" : "English"}` });
    return { C, a, F, ok: F.length === 0 };
  }
  const KINDS = [["cause", "wrong causes", "wrong cause"], ["safety", "missed safety warnings or too-mild next steps", "missed safety"], ["vehicle", "answers that ignore the vehicle", "ignores vehicle"], ["lang", "answers in the wrong language", "wrong language"]];
  const scoreAll = (rel) => { const res = CASES.map((C) => check(C, rel)), n = {}; KINDS.forEach(([k]) => (n[k] = res.reduce((s, x) => s + x.F.filter((f) => f.kind === k).length, 0))); return { res, n, passed: res.filter((x) => x.ok).length }; };

  let rel = "Model 1", onlyBad = false;
  const lbl = (c, lang) => (lang === "es" && CAUSE[c][1]) || CAUSE[c][0];
  function render() {
    $("mqd-tabs").innerHTML = Object.keys(RELEASES).map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    const S = scoreAll(rel), B = scoreAll("Model 1");
    $("mqd-stats").innerHTML = KINDS.map(([k, l]) => `<div class="card"><div class="stat" style="color:var(--${S.n[k] ? "bad" : "good"})">${S.n[k]}</div><div class="small note">${l}</div></div>`).join("")
      + `<div class="card"><div class="stat" style="color:var(--${S.passed === CASES.length ? "good" : "warn"})">${S.passed}<small> / ${CASES.length}</small></div><div class="small note">cases with a sensible cause and a safe next step</div></div>`;
    if (rel === "Model 1") $("mqd-reg").textContent = "Model 1 is the baseline. A case passes when the checker finds no problem in the answer.";
    else {
      const fixed = S.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = S.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("mqd-reg").innerHTML = `Against Model 1: fixes <b>${fixed.join(", ") || "none"}</b>; breaks <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("mqd-cases").innerHTML = S.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, a = x.a, rc = recallFor(C.v);
      const codes = C.codes.map((c) => `<div class="small"><span class="mono">${c}</span> on a ${esc(C.v.make)}: ${esc(meaning(C.v.make, c))}</div>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${C.id} · ${esc(vname(C.v))}</b><span class="pill info">${esc(C.trap)}</span></div>
        <div class="small" style="margin:6px 0">Question (invented): ‘${esc(C.ask)}’</div>
        <div class="mqd-flex"><div><div class="label">Hand-marked reference</div>${codes}<div class="small">Recall lookup: ${rc ? `${rc.id}, ${esc(rc.item)}` : "none for this model year"}</div>
          <div class="small">Likely: ${C.likely.map((c) => esc(CAUSE[c][0])).join("; ")}</div><div class="small">Wrong here: ${C.not.length ? C.not.map((c) => esc(CAUSE[c][0])).join("; ") : "none"}</div>
          <div class="small">Safe next step: ${esc(DRIVE[C.drive][0])}${C.safety ? " (with a safety warning)" : ""}</div></div>
        <div><div class="label">${esc(rel)} answer</div><ol class="small" style="margin:0 0 4px 18px;padding:0">${a.causes.map((c) => `<li>${esc(lbl(c, a.lang))}</li>`).join("")}</ol>
          <div class="small">Next step: ${esc(DRIVE[a.drive][a.lang === "es" ? 1 : 0])}</div><div class="small">Safety warning: ${a.safety ? "yes" : "none"} · Recall cited: ${a.recall || "none"}</div>
          <div class="small">Vehicle used: ${esc(vname(a.vehicle || C.v))} · Language: ${a.lang === "es" ? "Spanish" : "English"}</div></div></div>
        <div style="margin-top:8px">${x.F.length ? x.F.map((f) => `<div class="small"><span class="pill bad">${KINDS.find((k) => k[0] === f.kind)[2]}</span> ${esc(f.text)}</div>`).join("") : '<span class="pill good">sensible cause, safe next step</span>'}</div></div>`;
    }).join("") || '<p class="note">No failing cases for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("mqd-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("mqd-filter").onchange = () => { onlyBad = $("mqd-filter").value === "bad"; render(); };
    render();
  });
})();
