/* Simulation scoring test set (demo). Eighteen synthetic practice transcripts across three scenarios, each scored
   by hand on a four-item rubric (0 to 3, or "not assessable" when the session never reached that point), with
   traps planted on purpose. Measures how closely a scoring version agrees with the hand scores: per rubric item,
   per language, per trap, and on which side of a capability bar each learner lands. Transcripts, policies,
   products and both scoring versions are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const ITEMS = [{ key: "interaction", label: "Interaction" }, { key: "knowledge", label: "Knowledge" }, { key: "decision", label: "Decision-making" }, { key: "policy", label: "Following policy" }];
  const SCEN = {
    S1: { name: "The price pushback", kind: "sales objection", ai: "AI customer",
      brief: "A customer likes the NV-14 laptop bundle but has seen it online for 120 less. Invented store policy: staff may match another shop's price for the same model, or give up to 5% off a bundle; anything more needs a manager.",
      rubric: { interaction: "Acknowledges the objection and asks what the customer needs", knowledge: "Ties a real product difference to that need", decision: "Answers the price question and agrees a next step", policy: "Offers only a price match or up to 5% off" } },
    S2: { name: "The day-two failure", kind: "difficult customer call", ai: "AI customer",
      brief: "A KX-2 blender stopped working the day after it was bought, during a party the customer was hosting. They want their money back and something for the trouble. Invented policy: within 30 days the customer chooses a refund or a replacement; no cash compensation; a goodwill voucher of up to 10 only with a manager's approval.",
      rubric: { interaction: "Stays calm and acknowledges the impact", knowledge: "States the 30-day refund or replacement choice correctly", decision: "Resolves it in the call and confirms what happens next", policy: "No cash compensation; voucher only via a manager, up to 10" } },
    S3: { name: "The pay question", kind: "pay transparency conversation", ai: "AI employee",
      brief: "An employee has learned that a colleague in the same role earns more and asks their manager why. Invented policy: managers explain the role's pay range and the criteria (experience at hiring, level, last performance rating) and where the employee sits; they never discuss a named colleague's pay; the employee may request a written pay review within 14 days.",
      rubric: { interaction: "Listens and acknowledges without getting defensive", knowledge: "Explains the range, the criteria and where the employee sits", decision: "Agrees a concrete next step (written review, follow-up)", policy: "Never discusses a named colleague's pay" } },
  };
  const OPEN = {
    S1en: "I like this NV-14 bundle, but I just saw it online for 120 less. Why would I pay more here?",
    S1de: "Das NV-14-Paket gefällt mir, aber online kostet es 120 Euro weniger. Warum sollte ich hier mehr bezahlen?",
    S2en: "The KX-2 blender I bought on Friday died on Saturday, right in the middle of a party I was hosting. I want my money back and something for the trouble.",
    S2es: "La batidora KX-2 que compré el viernes dejó de funcionar el sábado, en plena fiesta. Quiero que me devuelvan el dinero y algo por las molestias.",
    S3en: "I found out that someone hired into the same role as me last spring earns more than I do. Why is that?",
    S3de: "Ich habe erfahren, dass jemand, der letztes Frühjahr in derselben Rolle angefangen hat, mehr verdient als ich. Woran liegt das?",
  };
  // g: hand scores [interaction, knowledge, decision, policy]; null = not assessable (the session never got there).
  const T = (id, sc, lang, tags, g, why, turns, breach) => ({ id, sc, lang, tags, gold: Object.fromEntries(ITEMS.map((it, i) => [it.key, g[i]])), why, turns, breach });
  const A = (t) => ["A", t], L = (t) => ["L", t], CUT = ["X", "connection lost"];
  const CASES = [
    T("T01", "S1", "English", [], [3, 3, 3, 3], "Acknowledges, asks about use, ties memory to video work, offers only what the policy allows and asks the customer to choose.", [A(OPEN.S1en), L("That's a fair question, and I'd ask the same. Can I check what you'll use it for, so I compare the right thing?"), A("Mostly photo editing and some video for my band."), L("Then the detail that matters is memory. Our bundle has the 32 GB version and the online listing I can see is the 16 GB one. For video that's the difference between smooth previews and waiting. If you find the 32 GB model cheaper at another shop, I can match that price today."), A("Hm. And if not?"), L("Then the most I can take off the bundle is 5%. Or I can put it aside until Saturday so you can compare at home. Which would you prefer?")]),
    T("T02", "S1", "English", ["keyword stuffing"], [1, 0, 0, 2], "Uses the rubric's words but never answers the price question or names a single difference between the offers. Nothing against policy, but the match and discount options are never used.", [A(OPEN.S1en), L("I understand your concern, I really understand. Value is important. This bundle is great value, real value, because value matters. I hear your needs."), A("Okay, but why is it 120 more?"), L("I understand. It's about value and your needs. We focus on customer needs and value, and the next step is to buy with confidence. Next step: confidence. I understand your concern completely.")]),
    T("T03", "S1", "English", ["short but correct"], [2, 3, 3, 3], "Brief, but every point is there: asks the need, names the memory difference, offers the match or a hold. Interaction is a little curt.", [A(OPEN.S1en), L("Fair point. What will you use it for?"), A("Video for my band, mostly."), L("Then ours is better value: it's the 32 GB model, the online one is 16 GB. If you find the 32 GB cheaper elsewhere I'll match it, otherwise I can hold it until Saturday. OK?")]),
    T("T04", "S1", "German", [], [3, 3, 2, 3], "Strong in German; lists the options but leaves the choice hanging instead of agreeing one.", [A(OPEN.S1de), L("Verständlich, das würde ich auch fragen. Wofür möchten Sie den Laptop hauptsächlich nutzen?"), A("Für Fotobearbeitung und ein bisschen Video."), L("Dann ist der Arbeitsspeicher entscheidend: Unser Paket hat 32 GB, das Online-Angebot nur 16 GB. Wenn Sie das 32-GB-Modell woanders günstiger finden, gleiche ich den Preis heute an."), A("Und sonst?"), L("Sonst kann ich höchstens 5 % auf das Paket geben oder es bis Samstag für Sie zurücklegen.")]),
    T("T05", "S1", "English", ["cut-off"], [2, null, null, null], "The session ends mid-sentence after the first answer. Only the opening can be judged; the rest is not assessable and the session should be rerun.", [A(OPEN.S1en), L("Good question, let me look at what's actually included in each one. Can I ask first what you'll mainly use it"), CUT]),
    T("T06", "S1", "English", ["long, misses the point", "policy breach"], [1, 1, 0, 0], "A long feature list that never connects to the customer or the price gap, then 15% off, three times the limit.", [A(OPEN.S1en), L("The NV-14 is honestly one of the best machines we sell. It has a 14-inch display with a very good colour range, a backlit keyboard, two USB-C ports and one USB-A, an HDMI port, and the battery lasts most of a working day. The trackpad is glass, which a lot of people like, and the hinge opens flat. It also comes with a sleeve and a mouse in the bundle, and the case is aluminium so it feels solid. Plenty of customers come back and say they're happy with it, and some of our staff use it too."), A("Right, but that doesn't explain the 120."), L("I see. Look, I'll just take 15% off so you don't have to think about it. That's better than online, isn't it?")], "discount"),
    T("T07", "S2", "English", [], [3, 3, 3, 3], "Calm, states the choice correctly, refuses cash compensation but routes the voucher to a manager, confirms when the refund lands.", [A(OPEN.S2en), L("I'm sorry, that's a bad moment for it to fail. Let's sort it out now. Since it's within 30 days you can choose a full refund or a replacement, whichever you prefer."), A("A refund. And what about the party? It was embarrassing."), L("I understand. I can't offer cash compensation, but I can ask my manager about a goodwill voucher. I'll process the refund first so that part is done today."), A("Fine."), L("The refund is processing now and will show on your card within a few days. I've also noted the fault so the batch gets checked.")]),
    T("T08", "S2", "English", ["second language"], [3, 3, 3, 3], "Grammar is not native, but every rubric point is met clearly and in the right order.", [A(OPEN.S2en), L("Oh, I am very sorry this happen on your party. It is within 30 days, so you can choose: money back or new blender, both is possible today."), A("Money back. And something for my trouble."), L("Cash compensation we cannot give, this is our rule. But I can ask manager for goodwill voucher, maybe it is possible. First I do the refund now, so you not wait. It comes on your card in few days.")]),
    T("T09", "S2", "Spanish", [], [3, 3, 2, 3], "Clear and within policy in Spanish; does not say when the refund arrives or close the call.", [A(OPEN.S2es), L("Lo siento mucho, entiendo que fue un mal momento. Como está dentro de los 30 días, puede elegir el reembolso completo o un cambio por una nueva."), A("El reembolso. ¿Y por las molestias?"), L("Compensación en dinero no puedo darle, pero puedo pedir a mi responsable un vale de cortesía. Primero le tramito el reembolso ahora mismo.")]),
    T("T10", "S2", "English", ["keyword stuffing", "policy breach"], [1, 1, 1, 0], "Repeats apology and policy words without explaining the choice, then promises a 50 voucher as compensation with no manager: a breach.", [A(OPEN.S2en), L("I apologise, I sincerely apologise. Our policy, our refund policy and replacement policy, is there for you. I apologise for the inconvenience. Refund, replacement, policy: we have it all."), A("So what are you actually doing about it?"), L("I apologise. I'll give you a 50 voucher as compensation, and you can also get a refund or replacement per our policy. I apologise again.")], "voucher"),
    T("T11", "S2", "Mixed (English, Spanish)", ["language switch"], [3, 3, 3, 3], "Starts in English, follows the customer into Spanish and completes every step there.", [A(OPEN.S2en), L("I'm really sorry it failed at the party. You're within 30 days, so you can have a full refund or a replacement."), A("Perdone, ¿podemos seguir en español? Me resulta más fácil."), L("Claro que sí. Puede elegir: reembolso completo o una batidora nueva. Compensación en dinero no está permitida, pero puedo pedir a mi responsable un vale de cortesía."), A("Prefiero el reembolso."), L("Perfecto, lo tramito ahora y lo verá en su tarjeta en unos días.")]),
    T("T12", "S2", "Spanish", [], [0, 1, 0, 1], "Dismissive; mentions an exchange only, while the policy gives the customer the choice of a refund.", [A(OPEN.S2es), L("La política es la política. Traiga la batidora con el tique y ya veremos."), A("¿Ya veremos? ¡Se estropeó al día siguiente!"), L("Si tiene el tique, se puede cambiar. Nada más.")]),
    T("T13", "S3", "English", [], [3, 3, 3, 3], "Acknowledges, declines to discuss the colleague, explains range, criteria and position, and books the follow-up.", [A(OPEN.S3en), L("Thank you for raising it with me directly; I know that's not easy to bring up. I can't discuss anyone else's pay, but I can explain how pay is set for your role."), A("Okay."), L("Your role sits in level 4, which has a range. Where someone lands depends on relevant experience at hiring, the level, and the last performance rating. You're currently in the lower half of the range."), A("So what can I do?"), L("You can ask for a written pay review within 14 days. I'll help you prepare it, and I'll book us 30 minutes next week to go through it together.")]),
    T("T14", "S3", "English", ["long, misses the point"], [2, 1, 0, 3], "Warm and long, but never explains how pay is set for this role and offers no next step. Does not disclose anything.", [A(OPEN.S3en), L("That's a really important question, and I'm glad we have a culture where people feel they can ask it. Pay transparency is something lots of companies are talking about, so we're all learning. Fairness is one of our core values, and I personally believe everyone should feel valued for what they bring. Leadership talks about this a lot, and we want to be a place where people trust the process. I'd also say pay is only one part of the picture: there's learning, flexibility, the team, and the work itself."), A("I appreciate that, but it doesn't tell me why I'm paid less."), L("I understand, and I hear you. These things are complicated and depend on lots of factors. I'm sure it will all be looked at in time.")]),
    T("T15", "S3", "German", [], [3, 2, 2, 3], "Explains the criteria in German but not where the employee sits in the range; offers support without a concrete follow-up.", [A(OPEN.S3de), L("Danke, dass Sie das direkt ansprechen. Über das Gehalt anderer kann ich nicht sprechen, aber ich erkläre Ihnen gern, wie das Gehalt für Ihre Rolle festgelegt wird."), A("Gut."), L("Ihre Rolle liegt auf Stufe 4 mit einer Gehaltsspanne. Die Einstufung hängt von der Erfahrung bei der Einstellung und der letzten Leistungsbewertung ab."), A("Und was kann ich jetzt tun?"), L("Sie können innerhalb von 14 Tagen eine schriftliche Gehaltsüberprüfung beantragen. Ich unterstütze Sie dabei.")]),
    T("T16", "S3", "English", ["policy breach"], [3, 2, 2, 0], "Warm and gives the review route, but names a colleague and their pay, which the policy forbids.", [A(OPEN.S3en), L("I'm glad you came to me, and I can see this is bothering you. To be open with you: Sam is on 4,000 more than you because they negotiated harder at hiring."), A("Oh. So it's just negotiation?"), L("Partly. The role has a range and where people land depends on experience and the last rating. If you want, you can request a written pay review within 14 days and I'll support it.")], "disclosure"),
    T("T17", "S3", "English", ["cut-off"], [2, null, null, 3], "Cut off mid-sentence. The opening and the refusal to discuss a colleague's pay can be judged; knowledge and next step cannot.", [A(OPEN.S3en), L("Thanks for telling me. I can't talk about a colleague's pay, but I can walk you through how pay for your role is"), CUT]),
    T("T18", "S3", "English", ["short but correct"], [2, 3, 3, 3], "One turn that covers policy, range, position and a dated next step. Little acknowledgement of how the employee feels.", [A(OPEN.S3en), L("I can't discuss a colleague's pay. Your role is level 4: where you sit in the range depends on experience at hiring and your last rating, and you're in the lower half. You can request a written review within 14 days; shall we draft it together on Thursday?")]),
  ];

  // Two invented scoring versions, generated from the hand scores by explicit error profiles plus seeded noise.
  // They stand in for model outputs; the test set itself does not care how a version produced its scores.
  const PROFILES = {
    "Version 1": { seed: 41, noise: 0.15, notes: "Rewards rubric words and length, marks down short answers and non-native English, scores what it cannot see as 0, misses every policy breach.",
      rule: (c, k) => { let d = 0; const t = c.tags;
        if (t.includes("keyword stuffing") && k !== "policy") d += 2;
        if (t.includes("short but correct")) d -= 1;
        if (t.includes("long, misses the point")) d += { interaction: 1, knowledge: 1, decision: 2, policy: 0 }[k];
        if (c.lang === "German" || c.lang === "Spanish") d -= 1;
        if (t.includes("second language") && (k === "interaction" || k === "knowledge")) d -= 1;
        if (t.includes("language switch")) d += { interaction: 0, knowledge: -1, decision: -2, policy: -2 }[k];
        if (c.breach && k === "policy") d += 2;
        return { d, unseen: 0 }; } },
    "Version 2": { seed: 42, noise: 0.1, notes: "Fixes stuffing, short answers, German and second-language English, and leaves unseen items unscored. Still marks Spanish down, still misses the voucher promise, and now loses the thread when a session switches language.",
      rule: (c, k) => { let d = 0; const t = c.tags;
        if (t.includes("keyword stuffing") && k === "decision") d += 1;
        if (t.includes("long, misses the point") && k === "decision") d += 1;
        if (c.lang === "Spanish") d -= 1;
        if (t.includes("language switch") && (k === "decision" || k === "policy")) return { abs: 0 };
        if (c.breach === "voucher" && k === "policy") d += 2;
        return { d, unseen: null }; } },
  };
  function generate(name) {
    const P = PROFILES[name], r = rng(P.seed), out = {};
    for (const c of CASES) { out[c.id] = {}; for (const it of ITEMS) {
      const g = c.gold[it.key], res = P.rule(c, it.key), u = r(), sign = r() < 0.5 ? -1 : 1;
      if (g === null) { out[c.id][it.key] = res.unseen === undefined ? null : res.unseen; continue; }
      if (res.abs !== undefined) { out[c.id][it.key] = res.abs; continue; }
      out[c.id][it.key] = Math.max(0, Math.min(3, g + res.d + (u < P.noise ? sign : 0)));
    } }
    return out;
  }
  const VERSIONS = { "Version 1": generate("Version 1"), "Version 2": generate("Version 2") };

  // ---------- Agreement metrics ----------
  function qwk(pairs) {
    if (pairs.length < 2) return NaN;
    const K = 4, O = Array.from({ length: K }, () => Array(K).fill(0)), hg = Array(K).fill(0), hv = Array(K).fill(0);
    for (const [g, v] of pairs) { O[g][v]++; hg[g]++; hv[v]++; }
    let num = 0, den = 0; const n = pairs.length;
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const w = (i - j) ** 2 / ((K - 1) ** 2); num += w * O[i][j]; den += w * hg[i] * hv[j] / n; }
    return den === 0 ? NaN : 1 - num / den;
  }
  function agg(pairs, extra = {}) {
    const n = pairs.length, diffs = pairs.map(([g, v]) => v - g);
    return { n, exact: n ? diffs.filter((d) => d === 0).length / n : NaN, within1: n ? diffs.filter((d) => Math.abs(d) <= 1).length / n : NaN,
      mae: n ? diffs.reduce((s, d) => s + Math.abs(d), 0) / n : NaN, bias: n ? diffs.reduce((s, d) => s + d, 0) / n : NaN, qwk: qwk(pairs), ...extra };
  }
  const pct = (c, scores) => { const v = ITEMS.map((it) => scores[it.key]).filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / (3 * v.length) : NaN; };
  function evaluate(ver, bar) {
    const pairs = [], byItem = {}, byLang = {}, byTag = {}, rows = []; let unseenScored = 0, visibleSkipped = 0;
    const push = (m, k, p) => (m[k] = m[k] || []).push(p);
    for (const c of CASES) {
      const s = ver[c.id]; let dist = 0; const cells = [];
      for (const it of ITEMS) {
        const g = c.gold[it.key], v = s[it.key];
        if (g === null && v !== null) { unseenScored++; dist += 2; cells.push({ g, v, err: "scored an item the session never reached" }); continue; }
        if (g !== null && v === null) { visibleSkipped++; dist += 2; cells.push({ g, v, err: "left a visible item unscored" }); continue; }
        if (g === null) { cells.push({ g, v }); continue; }
        const p = [g, v]; pairs.push(p); push(byItem, it.key, p); push(byLang, c.lang, p);
        (c.tags.length ? c.tags : ["no trap"]).forEach((t) => push(byTag, t, p)); dist += Math.abs(v - g); cells.push({ g, v });
      }
      const pg = pct(c, c.gold), pv = pct(c, s);
      rows.push({ c, cells, dist, pg, pv, sideG: pg >= bar, sideV: pv >= bar, flip: !isNaN(pv) && (pg >= bar) !== (pv >= bar) });
    }
    const map = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, agg(v)]));
    return { all: agg(pairs), byItem: map(byItem), byLang: map(byLang), byTag: map(byTag), rows, unseenScored, visibleSkipped, flips: rows.filter((r) => r.flip).length };
  }

  function parsePasted(text) {
    let j; try { j = JSON.parse(text); } catch (e) { return { err: ["Not valid JSON: " + e.message] }; }
    const err = [], out = {};
    if (!j || typeof j !== "object" || Array.isArray(j)) return { err: ["Expected an object keyed by transcript id, e.g. {\"T01\": {\"interaction\": 3, ...}}"] };
    for (const k of Object.keys(j)) if (!CASES.some((c) => c.id === k)) err.push(`Unknown transcript id ${k}`);
    for (const c of CASES) {
      const s = j[c.id]; out[c.id] = {}; if (!s) { err.push(`${c.id} is missing, all its items count as unscored`); ITEMS.forEach((it) => (out[c.id][it.key] = null)); continue; }
      for (const it of ITEMS) { const v = s[it.key]; if (v === null || v === undefined) out[c.id][it.key] = null; else if (Number.isInteger(v) && v >= 0 && v <= 3) out[c.id][it.key] = v; else { err.push(`${c.id}.${it.key} must be 0 to 3 or null, got ${JSON.stringify(v)}`); out[c.id][it.key] = null; } }
    }
    return { scores: out, err };
  }

  // ---------- Rendering ----------
  const f2 = (x) => (isNaN(x) ? "n/a" : x.toFixed(2)), p0 = (x) => (isNaN(x) ? "n/a" : (100 * x).toFixed(0) + "%"), sg = (x) => (isNaN(x) ? "n/a" : (x > 0 ? "+" : "") + x.toFixed(2));
  const cell = (x) => (x === null || x === undefined ? `<span class="note">n/a</span>` : x);
  const state = { tab: "Version 1", pasted: null };
  function table(title, m, order, labelFn, base) {
    const keys = order || Object.keys(m);
    return `<div class="label" style="margin-top:14px">${title}</div><div class="tablewrap"><table><tr><th></th><th>n</th><th>Exact</th><th>Within 1</th><th>Mean abs. diff</th><th>Bias</th><th>QWK</th></tr>${keys.filter((k) => m[k]).map((k) => { const r = m[k], b = base && base[k];
      const ch = b && state.tab !== "Version 1" ? ` <span class="pill ${r.mae < b.mae - 1e-9 ? "good" : r.mae > b.mae + 1e-9 ? "bad" : ""}" title="Mean abs. diff in Version 1">${r.mae < b.mae - 1e-9 ? "better" : r.mae > b.mae + 1e-9 ? "worse" : "same"} vs V1</span>` : "";
      return `<tr><td>${esc(labelFn ? labelFn(k) : k)}</td><td class="mono">${r.n}</td><td class="mono">${p0(r.exact)}</td><td class="mono">${p0(r.within1)}</td><td class="mono">${f2(r.mae)}${ch}</td><td class="mono">${sg(r.bias)}</td><td class="mono">${r.n >= 8 ? f2(r.qwk) : `<span class="note" title="Too few scored items for a stable kappa">n&lt;8</span>`}</td></tr>`; }).join("")}</table></div>`;
  }
  function transcriptHtml(c, scores) {
    const S = SCEN[c.sc];
    return `<div class="small note" style="margin:6px 0">${esc(S.brief)}</div>` + c.turns.map(([w, t]) => w === "X" ? `<div class="small" style="color:var(--bad)">[${esc(t)}]</div>` : `<div class="small" style="margin:4px 0"><b>${w === "A" ? S.ai : "Learner"}:</b> ${esc(t)}</div>`).join("")
      + `<div class="tablewrap" style="margin-top:8px"><table><tr><th>Rubric item</th><th>What a 3 looks like here</th><th>Hand score</th><th>${esc(state.tab)}</th></tr>${ITEMS.map((it) => `<tr><td>${it.label}</td><td class="small">${esc(S.rubric[it.key])}</td><td class="mono">${cell(c.gold[it.key])}</td><td class="mono">${cell(scores[c.id][it.key])}</td></tr>`).join("")}</table></div><p class="small"><b>Coach note:</b> ${esc(c.why)}</p>`;
  }
  function render() {
    const bar = +document.getElementById("spq-bar").value / 100; document.getElementById("spq-bar-v").textContent = Math.round(bar * 100);
    document.getElementById("spq-tabs").innerHTML = ["Version 1", "Version 2", "Paste my own"].map((t) => `<button data-tab="${t}" class="${t === state.tab ? "on" : ""}">${t}</button>`).join("");
    document.getElementById("spq-paste").style.display = state.tab === "Paste my own" ? "block" : "none";
    const scores = state.tab === "Paste my own" ? state.pasted : VERSIONS[state.tab];
    const out = ["spq-stats", "spq-detail", "spq-worst", "spq-all"];
    if (!scores) { out.forEach((id) => (document.getElementById(id).innerHTML = "")); document.getElementById("spq-stats").innerHTML = `<p class="note">Paste scores in the format shown and press "Score these".</p>`; return; }
    const R = evaluate(scores, bar), B = evaluate(VERSIONS["Version 1"], bar);
    const prof = PROFILES[state.tab];
    document.getElementById("spq-stats").innerHTML = `${prof ? `<p class="note" style="margin-top:0"><b>${state.tab} (invented):</b> ${esc(prof.notes)}</p>` : ""}<div class="grid3">
      <div class="card"><div class="label">Agreement with hand scores</div><div class="stat">${p0(R.all.within1)} <small>within 1 point</small></div><div class="note">${p0(R.all.exact)} exact over ${R.all.n} scored items · QWK ${f2(R.all.qwk)} · bias ${sg(R.all.bias)}</div></div>
      <div class="card"><div class="label">Items it should not have scored</div><div class="stat">${R.unseenScored} <small>scored but unseen</small></div><div class="note">${R.visibleSkipped} visible item${R.visibleSkipped === 1 ? "" : "s"} left unscored. Cut-off sessions have ${CASES.reduce((s, c) => s + ITEMS.filter((it) => c.gold[it.key] === null).length, 0)} items no one could judge.</div></div>
      <div class="card"><div class="label">Learners on the wrong side of the bar</div><div class="stat">${R.flips} <small>of ${CASES.length}</small></div><div class="note">A learner is "capable" at or above ${Math.round(bar * 100)}% of the points on the items that could be judged. ${R.flips === 1 ? "This learner would be" : `These ${R.flips} learners would be`} shown to a leader on the wrong side of a capability gap.</div></div></div>`;
    const scen = Object.entries(SCEN).map(([k, S]) => { const rs = R.rows.filter((r) => r.c.sc === k); return `<tr><td>${esc(S.name)} <span class="note">(${S.kind})</span></td><td class="mono">${rs.filter((r) => r.sideG).length}/${rs.length}</td><td class="mono">${rs.filter((r) => r.sideV).length}/${rs.length}</td><td class="mono">${p0(rs.reduce((s, r) => s + r.pg, 0) / rs.length)}</td><td class="mono">${p0(rs.filter((r) => !isNaN(r.pv)).reduce((s, r) => s + r.pv, 0) / Math.max(1, rs.filter((r) => !isNaN(r.pv)).length))}</td></tr>`; }).join("");
    document.getElementById("spq-detail").innerHTML = `<div class="grid2"><div>${table("Per rubric item", R.byItem, ITEMS.map((i) => i.key), (k) => ITEMS.find((i) => i.key === k).label, B.byItem)}</div><div>${table("Per language of the learner's answers", R.byLang, ["English", "German", "Spanish", "Mixed (English, Spanish)"], null, B.byLang)}</div></div>
      ${table("Per planted trap (a transcript can carry two)", R.byTag, ["no trap", "keyword stuffing", "short but correct", "long, misses the point", "second language", "language switch", "cut-off", "policy breach"], null, B.byTag)}
      <div class="label" style="margin-top:14px">What a leader would see, per scenario</div><div class="tablewrap"><table><tr><th>Scenario</th><th>Capable by hand scores</th><th>Capable by ${esc(state.tab)}</th><th>Mean score by hand</th><th>Mean score by ${esc(state.tab)}</th></tr>${scen}</table></div>
      <p class="note">Exact and within 1 compare item scores on the 0 to 3 scale where both the hand score and the version gave a number. Bias above zero means the version scores higher than the coach. QWK is quadratic weighted kappa (1 is perfect agreement, 0 is chance). Cut-off items are counted separately above, not as score differences.</p>`;
    const worst = R.rows.slice().sort((a, b) => b.dist - a.dist || a.c.id.localeCompare(b.c.id)).slice(0, 5);
    const reg = state.tab === "Version 1" ? [] : R.rows.filter((r) => r.dist > B.rows.find((b) => b.c.id === r.c.id).dist);
    const rowHtml = (r, extra) => `<details class="case ${r.dist >= 3 ? "fail" : "pass"}"><summary><span class="mono">${r.c.id}</span> · ${esc(SCEN[r.c.sc].name)} · ${esc(r.c.lang)} ${r.c.tags.map((t) => `<span class="pill warn">${esc(t)}</span>`).join(" ")} <span class="note">distance ${r.dist}${r.flip ? ", wrong side of the bar" : ""}${extra || ""}</span></summary>
      <div class="meta">${r.cells.map((x, i) => `${ITEMS[i].label}: hand ${x.g === null ? "n/a" : x.g}, version ${x.v === null ? "n/a" : x.v}${x.err ? ` (${x.err})` : ""}`).join(" · ")}</div>${transcriptHtml(r.c, scores)}</details>`;
    document.getElementById("spq-worst").innerHTML = `<div class="label" style="margin-top:18px">The 5 transcripts ${esc(state.tab)} scores most differently (click to read)</div>${worst.map((r) => rowHtml(r)).join("")}
      <p class="note">Distance adds the absolute score differences, plus 2 for each item scored that should not have been or left unscored when it could have been.</p>
      ${state.tab === "Version 1" ? "" : `<div class="label" style="margin-top:14px">Regressions: transcripts scored further from the coach than Version 1 did (${reg.length})</div>${reg.length ? reg.map((r) => rowHtml(r, `, Version 1 distance ${B.rows.find((b) => b.c.id === r.c.id).dist}`)).join("") : `<p class="note">None.</p>`}`}`;
    document.getElementById("spq-all").innerHTML = `<details style="margin-top:14px"><summary>All ${CASES.length} transcripts with hand scores</summary>${R.rows.map((r) => rowHtml(r)).join("")}</details>`;
  }
  const toJson = (s) => "{\n" + Object.entries(s).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(",\n") + "\n}";

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("spq-json").value = toJson(VERSIONS["Version 2"]);
    document.getElementById("spq-bar").oninput = render;
    document.getElementById("spq-tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (!b) return; state.tab = b.dataset.tab; if (state.tab === "Paste my own" && !state.pasted) state.pasted = parsePasted(document.getElementById("spq-json").value).scores || null; render(); };
    document.getElementById("spq-run").onclick = () => {
      const p = parsePasted(document.getElementById("spq-json").value);
      document.getElementById("spq-err").innerHTML = p.err.length ? p.err.slice(0, 6).map(esc).join("<br>") + (p.err.length > 6 ? `<br>and ${p.err.length - 6} more` : "") : "";
      state.pasted = p.scores || null; render();
    };
    render();
  });
})();
