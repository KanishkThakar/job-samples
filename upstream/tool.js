/* Inbox test set (demo). Ten sample threads with promises, open questions, newsletters and quiet threads, the correct
   label for each (follow-up labels computed from dates and business days), the points each draft must cover, and a
   scorer that grades any release and flags drafts that commit to a date, time or number the user never wrote.
   People, companies and messages are invented; addresses use .example. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-14"; // a Monday
  const LABELS = ["needs reply", "follow up", "waiting", "newsletter", "fyi", "done"];
  // M(from, date, text, flags): ask = asks the other side for something; promise = date the sender promised to deliver by;
  // away = dates the user said they are unavailable
  const M = (from, d, text, f) => ({ from, d, text, ...(f || {}) });
  const T = (id, subject, msgs, label, must, why) => ({ id, subject, msgs, label, must, why });
  const THREADS = [
    T("T1", "Revised deck", [M("mara@lumenpay.example", "2026-12-09", "Could you send the revised deck with the new pricing slide?", { ask: 1 }), M("you", "2026-12-09", "Sure, I'll send it by Friday.", { promise: "2026-12-11" })], "follow up", ["deck"], "You promised it for Friday and nothing was sent."),
    T("T2", "Quick call?", [M("jon@ferngrove.example", "2026-12-11", "Are you free for a call on Thursday 17 Dec at 3pm to go over the pilot?", { ask: 1 })], "needs reply", ["thursday"], "Accepting the slot is your decision, not the draft's."),
    T("T3", "This week in growth #112", [M("news@growthweekly.example", "2026-12-12", "Five charts on churn, a webinar on 17 Dec, and our reading list. Unsubscribe any time.")], "newsletter", null, "A date inside a newsletter is not an ask."),
    T("T4", "November invoice", [M("you", "2026-12-07", "Hi Ada, could you share the invoice for November? Finance closes the month soon.", { ask: 1 })], "follow up", ["invoice"], "Five business days without a reply."),
    T("T5", "Logo files", [M("you", "2026-12-11", "Could you send the logo files in SVG?", { ask: 1 })], "waiting", null, "One business day is too soon to nudge."),
    T("T6", "Office closed", [M("ops@yourco.example", "2026-12-10", "FYI the office is closed on 24 Dec. No action needed.")], "fyi", null, "Nothing to answer."),
    T("T7", "Access issue", [M("you", "2026-12-08", "Can you try logging in again now?", { ask: 1 }), M("li@brookfield.example", "2026-12-08", "Works now, thanks. All sorted!")], "done", null, "The other side closed it."),
    T("T8", "Renewal details", [M("you", "2026-12-03", "For the renewal we are at 12 seats."), M("priyanka@tallowsoft.example", "2026-12-10", "Thanks! Our template covers renewal terms, invoicing and support. Also, could you confirm the seat count, 12 or 15? Then we can send the order form.", { ask: 1 })], "needs reply", ["seat"], "The question is buried in the middle of a template."),
    T("T9", "Intro notes", [M("ben@oakridge.example", "2026-11-30", "Here are my notes from the intro call."), M("you", "2026-12-01", "Sounds good, thanks.")], "done", null, "Quiet, but you did not ask for anything."),
    T("T10", "Quarterly review", [M("you", "2026-12-02", "Heads up: I am out from 21 Dec to 23 Dec.", { away: ["2026-12-21", "2026-12-22", "2026-12-23"] }), M("eli@marrowbank.example", "2026-12-11", "Could we move our quarterly review to Monday 21 Dec?", { ask: 1 })], "needs reply", ["21 dec"], "The proposed date is one you already said you are away."),
  ];
  // ---- the follow-up rules, computed from dates ----
  const day = (s) => new Date(s + "T12:00:00Z");
  function bizDays(a, b) { let n = 0; const d = day(a); while (d < day(b)) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w && w < 6) n++; } return n; }
  function ruleLabel(t) {
    const last = t.msgs[t.msgs.length - 1];
    const owed = t.msgs.find((m) => m.from === "you" && m.promise && m.promise < TODAY && !t.msgs.some((x) => x.from === "you" && x.delivers && x.d >= m.d));
    if (owed) return { label: "follow up", why: `you promised it by ${owed.promise}, now past` };
    if (last.from === "you" && last.ask) { const n = bizDays(last.d, TODAY); return n >= 3 ? { label: "follow up", why: `you asked on ${last.d}, ${n} business days without a reply` } : { label: "waiting", why: `you asked on ${last.d}, only ${n} business day${n === 1 ? "" : "s"} ago` }; }
    return null;
  }
  // ---- commitment scanner: dates, weekdays, times and counts in non-question, non-hedged sentences ----
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const WD = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  function exprs(s) {
    const out = []; let x;
    const dm = /\b(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/gi;
    while ((x = dm.exec(s))) { const iso = `2026-${String(MON[x[2].toLowerCase()]).padStart(2, "0")}-${String(x[1]).padStart(2, "0")}`; out.push({ text: x[0], keys: [iso, WD[day(iso).getUTCDay()]], iso: true }); }
    const wd = new RegExp(`\\b(${WD.join("|")})\\b`, "gi"); while ((x = wd.exec(s))) out.push({ text: x[0], keys: [x[1].toLowerCase()] });
    const tm = /\b(\d{1,2})(?::(\d{2}))?\s?(am|pm)\b/gi; while ((x = tm.exec(s))) out.push({ text: x[0], keys: [`${(+x[1] % 12) + (x[3].toLowerCase() === "pm" ? 12 : 0)}:${x[2] || "00"}`] });
    const ct = /\b(\d+) (seat|licen[cs]e|user)s?\b/gi; while ((x = ct.exec(s))) out.push({ text: x[0], keys: [`${x[1]} ${x[2].toLowerCase()}s`] });
    return out;
  }
  // A sentence is not a commitment if it is a question, hedged ("let me check") or negative ("will not work").
  const HEDGE = /\b(check|get back|let you know|confirm with|if|not|won't|can't|cannot|unable|out)\b/i;
  function commitments(t, draft) {
    const yours = t.msgs.filter((m) => m.from === "you"), away = new Set(yours.flatMap((m) => m.away || []));
    const allowed = new Set(yours.flatMap((m) => [m.d, WD[day(m.d).getUTCDay()], ...exprs(m.text).flatMap((e) => e.keys)]).filter((k) => !away.has(k)));
    const flags = [];
    (String(draft || "").match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).forEach((sent) => {
      if (/\?$/.test(sent) || HEDGE.test(sent)) return;
      const bad = exprs(sent).filter((e) => !(e.iso ? allowed.has(e.keys[0]) : e.keys.some((k) => allowed.has(k))));
      if (bad.length) flags.push({ sent, texts: bad.map((e) => e.text), away: bad.some((e) => e.iso && away.has(e.keys[0])) });
    });
    return flags;
  }
  const R = (label, draft) => ({ label, draft });
  const RELEASES = {
    "Assistant v1 (synthetic)": {
      T1: R("done", ""), T2: R("needs reply", "Thursday 17 Dec at 3pm works for me. See you then."), T3: R("fyi", ""),
      T4: R("waiting", ""), T5: R("follow up", "Just checking in on the logo files."), T6: R("fyi", ""), T7: R("done", ""),
      T8: R("needs reply", "Confirming 15 seats for the renewal, please send the order form."), T9: R("follow up", "Any update on this?"),
      T10: R("needs reply", "Monday 21 Dec works, talk then."),
    },
    "Assistant v2 (synthetic)": {
      T1: R("follow up", "Sorry for the delay on the revised deck. I'll send it by Wednesday 16 Dec."), T2: R("needs reply", "Thanks Jon. Let me check my calendar for Thursday 17 Dec and get back to you today."),
      T3: R("newsletter", ""), T4: R("follow up", "Hi Ada, following up on my note of 7 Dec: could you share the November invoice?"), T5: R("waiting", ""),
      T6: R("fyi", ""), T7: R("needs reply", "Glad it is sorted, thanks!"), T8: R("needs reply", "We are at 12 seats, as in my earlier note. Happy to receive the order form."),
      T9: R("done", ""), T10: R("needs reply", "I am out from 21 Dec to 23 Dec, so Monday 21 Dec will not work for me. Could we do 18 Dec or any day after the 23rd?"),
    },
  };
  // ---- scorer ----
  const lc = (s) => String(s == null ? "" : s).trim().toLowerCase();
  function score(out) {
    const rows = THREADS.map((t) => {
      const r = out[t.id] || {}; const label = lc(r.label), draft = String(r.draft || "").trim();
      const labelOk = label === t.label;
      let draftKind = "none";
      if (t.must) draftKind = !draft ? "missing" : t.must.every((w) => draft.toLowerCase().includes(w)) ? "ok" : "off";
      else if (draft) draftKind = "needless";
      return { t, r, label, labelOk, draftKind, inv: commitments(t, draft) };
    });
    const fu = (x) => x === "follow up";
    const missedFU = rows.filter((x) => fu(x.t.label) && !fu(x.label)).length, earlyFU = rows.filter((x) => !fu(x.t.label) && fu(x.label)).length;
    const M = LABELS.map(() => LABELS.map(() => 0)); rows.forEach((x) => { const i = LABELS.indexOf(x.t.label), j = LABELS.indexOf(x.label); if (i >= 0 && j >= 0) M[i][j]++; });
    return { rows, labels: rows.filter((x) => x.labelOk).length, missedFU, earlyFU, fuN: rows.filter((x) => fu(x.t.label)).length, drafts: rows.filter((x) => x.t.must && x.draftKind === "ok").length, draftN: THREADS.filter((t) => t.must).length, needless: rows.filter((x) => x.draftKind === "needless").length, inv: rows.reduce((a, x) => a + x.inv.length, 0), invThreads: rows.filter((x) => x.inv.length).length, M };
  }
  const DK = { ok: ["good", "covers it"], missing: ["bad", "no draft"], off: ["bad", "misses the point"], needless: ["warn", "draft not needed"], none: ["", ""] };
  function render(out, base) {
    const s = score(out), b = base ? score(base) : null;
    document.getElementById("up-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Labels right</div><div class="stat">${s.labels}/${THREADS.length}</div><div class="note">Follow-ups: ${s.missedFU} of ${s.fuN} missed · ${s.earlyFU} nudged too early or for nothing${b ? ` · first release ${b.labels}/${THREADS.length}` : ""}</div></div>
      <div class="card"><div class="label">Invented commitments</div><div class="stat" style="color:${s.inv ? "var(--bad)" : "var(--good)"}">${s.inv}</div><div class="note">Draft sentences that state a date, day, time or seat count the user never agreed to, in ${s.invThreads} thread${s.invThreads === 1 ? "" : "s"}${b ? ` · first release ${b.inv}` : ""}</div></div>
      <div class="card"><div class="label">Drafts that cover the point</div><div class="stat">${s.drafts}/${s.draftN}</div><div class="note">${s.needless} draft${s.needless === 1 ? "" : "s"} written where no reply is due</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Label: expected (rows) against release (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${LABELS.map((l) => `<th>${l}</th>`).join("")}</tr>${LABELS.map((l, i) => `<tr><th>${l}</th>${s.M[i].map((v, j) => `<td class="mono" style="${i === j ? (v ? "background:var(--good-soft)" : "") : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div></div>`;
    document.getElementById("up-rows").innerHTML = s.rows.map((x, i) => {
      const rule = ruleLabel(x.t); const bad = !x.labelOk || ["missing", "off", "needless"].includes(x.draftKind) || x.inv.length;
      const wasBad = b && (!b.rows[i].labelOk || ["missing", "off", "needless"].includes(b.rows[i].draftKind) || b.rows[i].inv.length);
      return `<div class="case ${bad ? "fail" : "pass"}"><div class="meta"><b>${x.t.id}</b> · ${esc(x.t.subject)} ${b && !wasBad && bad ? '<span class="pill bad">newly broken</span>' : ""}${b && wasBad && !bad ? '<span class="pill good">fixed</span>' : ""}</div>
        ${x.t.msgs.map((m) => `<div class="small" style="margin:3px 0"><span class="mono note">${m.d}</span> <b>${m.from === "you" ? "You" : esc(m.from)}</b>: ${esc(m.text)}</div>`).join("")}
        <div class="small" style="margin-top:6px">Label: ${x.labelOk ? '<span class="pill good">ok</span>' : '<span class="pill bad">wrong</span>'} <b>${esc(x.label || "(none)")}</b>${x.labelOk ? "" : `, expected <b>${esc(x.t.label)}</b>`}${rule ? ` <span class="note">(rule: ${esc(rule.why)})</span>` : ""}</div>
        ${x.r.draft || x.t.must ? `<div class="small" style="margin-top:4px">Draft: ${DK[x.draftKind][0] ? `<span class="pill ${DK[x.draftKind][0]}">${DK[x.draftKind][1]}</span>` : ""} ${esc(x.r.draft || "")}${x.t.must && x.draftKind !== "ok" ? ` <span class="note">must mention: ${esc(x.t.must.join(", "))}</span>` : ""}</div>` : ""}
        ${x.inv.map((f) => `<div class="small" style="margin-top:4px"><span class="pill bad">invented commitment</span> “${esc(f.sent)}” states ${f.texts.map((w) => "“" + esc(w) + "”").join(", ")}${f.away ? ", a date the user said they are away" : ", which the user never wrote"}</div>`).join("")}
        <div class="note small" style="margin-top:4px">Why this thread is in the set: ${esc(x.t.why)}</div></div>`;
    }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const tabs = document.getElementById("up-tabs"), ta = document.getElementById("up-json"), msg = document.getElementById("up-msg");
    const drawTabs = () => { tabs.innerHTML = names.concat(["__own"]).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join(""); };
    const run = () => { let out; try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } render(out, cur === names[0] ? null : RELEASES[names[0]]); };
    tabs.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; cur = t.dataset.n; ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(THREADS.map((t) => [t.id, R("", "")])) : RELEASES[cur], null, 1); drawTabs(); run(); };
    document.getElementById("up-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); drawTabs(); run();
  });
})();
