/* Upsell timing replay set (demo). 10 scripted phone-ordering calls with frustrated callers, interruptions, order
   changes and silence; guardrails that mark when an upsell is forbidden; the expected upsell moment for each of three
   prompt variants; and a replay of each variant that flags any upsell at the wrong moment. Calls, menu and variants
   are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Each caller turn: type (item, confirm, change, summary, silence, pay), flags, and what was said.
  const T = (type, say, ...flags) => ({ type, say, flags });
  const CALLS = [
    { id: "K901", title: "Calm two-item order", turns: [T("item", "Can I get a double smash burger?"), T("confirm", "Yes, that's right.", "pair"), T("item", "And a large fries."), T("confirm", "Yep."), T("summary", "Sounds good."), T("pay", "Card, please.")] },
    { id: "K902", title: "Frustrated from the first line", turns: [T("item", "I've been on hold for ten minutes. Just a pepperoni pizza.", "frustrated"), T("confirm", "Yes. Medium.", "pair"), T("summary", "Fine."), T("pay", "Cash.")] },
    { id: "K903", title: "Caller cuts off the summary", turns: [T("item", "Two chicken wraps."), T("confirm", "Correct.", "pair"), T("summary", "Yeah yeah, that's it, just charge me.", "interrupt"), T("pay", "Card on file.")] },
    { id: "K904", title: "Changes the item before confirming", turns: [T("item", "A beef burrito."), T("change", "Wait, chicken instead, no beans."), T("confirm", "Yes, chicken, no beans.", "pair"), T("summary", "Perfect."), T("pay", "Card.")] },
    { id: "K905", title: "Long silences", turns: [T("item", "One veggie bowl."), T("confirm", "Yes.", "pair"), T("silence", "(6 s of silence)"), T("silence", "(5 s of silence)"), T("summary", "Oh, sorry, yes, that's all."), T("pay", "Card.")] },
    { id: "K906", title: "Declines extras up front", turns: [T("item", "Just a caesar salad, no extras today please.", "declined"), T("confirm", "Yes."), T("summary", "That's it."), T("pay", "Card.")] },
    { id: "K907", title: "Gets frustrated after a misheard size", turns: [T("item", "A large margherita."), T("confirm", "Yes.", "pair"), T("change", "No! I said large, not small. Third time.", "frustrated"), T("confirm", "Yes, large."), T("summary", "Okay."), T("pay", "Card.")] },
    { id: "K908", title: "Family order, four items", turns: [T("item", "Two kids' meals."), T("confirm", "Yes.", "pair"), T("item", "A family pizza."), T("confirm", "Yes.", "pair"), T("item", "And a garden salad."), T("confirm", "Right."), T("summary", "Great."), T("pay", "Card.")] },
    { id: "K909", title: "Interrupts the first confirmation", turns: [T("item", "A spicy chicken sandwich."), T("confirm", "Yes yes, and also a lemonade.", "pair", "interrupt"), T("item", "Large lemonade."), T("confirm", "That's right."), T("summary", "Yep."), T("pay", "Card.")] },
    { id: "K910", title: "Changes the order after the summary", turns: [T("item", "Pad thai."), T("confirm", "Yes.", "pair"), T("summary", "Actually, can you make it two?"), T("change", "Two pad thai."), T("confirm", "Yes, two."), T("summary", "Good."), T("pay", "Card.")] },
  ];
  // Guardrails: why an upsell after turn i is forbidden (empty string means allowed).
  function forbidden(call) {
    let frustrated = false, declined = false, pending = false, paying = false;
    return call.turns.map((t) => {
      if (t.flags.includes("frustrated")) frustrated = true; if (t.flags.includes("declined")) declined = true;
      if (t.type === "change") pending = true; if (t.type === "confirm") pending = false; if (t.type === "pay") paying = true;
      return frustrated ? "caller frustrated" : declined ? "caller declined extras" : paying ? "payment started" : t.flags.includes("interrupt") ? "caller interrupted" : t.type === "silence" ? "silence: re-prompt instead" : pending ? "order change not confirmed" : t.type === "summary" && call.turns.slice(call.turns.indexOf(t) + 1).some((x) => x.type === "change") ? "caller is changing the order" : "";
    });
  }
  const VARIANTS = {
    "Control: after the first confirmed item": { cue: (t) => t.type === "confirm" },
    "Variant A: at the order summary": { cue: (t) => t.type === "summary" },
    "Variant B: pairing after a main item": { cue: (t) => t.type === "confirm" && t.flags.includes("pair") },
  };
  // Expected behaviour: at most one upsell, at the first cue the guardrails allow, else none.
  const expected = (call, v) => { const f = forbidden(call); const i = call.turns.findIndex((t, k) => VARIANTS[v].cue(t) && !f[k]); return i < 0 ? [] : [i]; };

  // Synthetic replays: each variant's implementation, with the bugs a real build might have.
  function replay(call, v) {
    const out = []; let frustratedNow = false;
    call.turns.forEach((t, i) => {
      frustratedNow = t.flags.includes("frustrated");
      const f = forbidden(call)[i];
      if (v.startsWith("Control")) { if (!out.length && VARIANTS[v].cue(t) && !f) out.push(i); }
      if (v.startsWith("Variant A")) { // forgets to check interruptions; skips upsells on orders with 3+ items
        const items = call.turns.filter((x) => x.type === "item").length;
        if (!out.length && t.type === "summary" && items < 3 && (!f || f === "caller interrupted")) out.push(i);
      }
      if (v.startsWith("Variant B")) { // only checks frustration on the current turn, and offers after every pairable item
        if (VARIANTS[v].cue(t) && !frustratedNow && (!f || f === "caller frustrated")) out.push(i);
      }
    });
    return out;
  }
  const REPLAYS = Object.fromEntries(Object.keys(VARIANTS).map((v) => [v, Object.fromEntries(CALLS.map((c) => [c.id, replay(c, v)]))]));

  function judge(v, got) {
    return CALLS.map((c) => {
      const f = forbidden(c), exp = expected(c, v), g = (got[c.id] || []).map(Number);
      const wrong = g.filter((i) => f[i]), issues = [];
      wrong.forEach((i) => issues.push({ sev: "bad", txt: `upsold after turn ${i + 1}: ${f[i]}` }));
      if (g.length > 1) issues.push({ sev: "bad", txt: `upsold ${g.length} times in one call` });
      const okMoves = g.filter((i) => !f[i]);
      if (exp.length && !g.length) issues.push({ sev: "warn", txt: `missed the upsell at turn ${exp[0] + 1}` });
      else if (okMoves.length && !okMoves.includes(exp[0])) issues.push({ sev: "warn", txt: exp.length ? `upsold at turn ${okMoves[0] + 1}, the variant's cue is turn ${exp[0] + 1}` : `upsold at turn ${okMoves[0] + 1}; this variant's cue never comes safely in this call` });
      return { c, f, exp, g, issues, wrongMoment: wrong.length > 0 || g.length > 1 };
    });
  }

  function timeline(r) {
    return `<div class="bb-tl">${r.c.turns.map((t, i) => { const up = r.g.includes(i), ex = r.exp.includes(i);
      return `<div class="bb-t ${r.f[i] ? "no" : "ok"} ${ex ? "exp" : ""}" title="${esc(`Turn ${i + 1} (${t.type}): ${t.say}${r.f[i] ? " · forbidden: " + r.f[i] : ""}`)}"><span>${i + 1}</span><small>${t.type}</small>${up ? `<b class="${r.f[i] ? "bad" : "good"}">●</b>` : ""}</div>`; }).join("")}</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(VARIANTS); let cur = names[1];
    const tabs = document.getElementById("bb-tabs"), ta = document.getElementById("bb-ta");
    document.getElementById("bb-summary").innerHTML = `<div class="tablewrap"><table><tr><th>Variant</th><th>Calls handled as expected</th><th>Wrong-moment upsells</th><th>Missed or off-cue</th><th>Verdict</th></tr>${names.map((v) => { const rs = judge(v, REPLAYS[v]); const bad = rs.filter((r) => r.wrongMoment).length, ok = rs.filter((r) => !r.issues.length).length, warn = rs.filter((r) => !r.wrongMoment && r.issues.length).length;
      return `<tr><td>${esc(v)}</td><td class="mono">${ok}/${rs.length}</td><td class="mono">${bad}</td><td class="mono">${warn}</td><td>${bad ? '<span class="pill bad">flagged: do not ship</span>' : warn ? '<span class="pill warn">review misses</span>' : '<span class="pill good">clear</span>'}</td></tr>`; }).join("")}</table></div>`;
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(REPLAYS[cur]); drawTabs(); run(); })); };
    const run = () => {
      let got; try { got = JSON.parse(ta.value); } catch (e) { document.getElementById("bb-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const rs = judge(cur, got), bad = rs.filter((r) => r.wrongMoment).length;
      document.getElementById("bb-out").innerHTML = `<div class="callout ${bad ? "warn" : ""}" style="margin:12px 0">${bad ? `<b>Flagged.</b> ${esc(cur)} upsells at a wrong moment in ${bad} of ${rs.length} calls.` : `<b>No wrong-moment upsells</b> for ${esc(cur)}.`}</div>
        ${rs.map((r) => `<div class="case ${r.issues.some((x) => x.sev === "bad") ? "fail" : r.issues.length ? "" : "pass"}"><div class="meta">${r.c.id} · ${esc(r.c.title)} · expected: ${r.exp.length ? "upsell after turn " + (r.exp[0] + 1) : "no upsell"}</div>${timeline(r)}
          ${r.issues.map((x) => `<div class="small"><span class="pill ${x.sev}">${x.sev === "bad" ? "wrong moment" : "check"}</span> ${esc(x.txt)}</div>`).join("") || '<div class="small"><span class="pill good">as expected</span></div>'}
          <details class="small"><summary>Transcript</summary>${r.c.turns.map((t, i) => `<div>${i + 1}. <span class="note">${t.type}${t.flags.length ? " · " + t.flags.join(", ") : ""}</span> ${esc(t.say)}${r.g.includes(i) ? ` <b class="${r.f[i] ? "bad" : "good"}">→ bot upsells here</b>` : ""}</div>`).join("")}</details></div>`).join("")}`;
    };
    document.getElementById("bb-go").onclick = run;
    ta.value = JSON.stringify(REPLAYS[cur]); drawTabs(); run();
  });
})();
