/* Patient conversation test set (demo). A synthetic clinic week for two practitioners, fourteen recall and
   reactivation threads with the patient's latest reply, the correct next action computed from the calendar, and a
   checker that scores any release for wrong slots, missed opt-outs and missed hand-offs. Clinic, practitioners,
   patients and fees are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"], PRACS = ["Vale", "Rao"], OPEN = 8 * 60, CLOSE = 17 * 60, STEP = 30;
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const TIMES = []; for (let m = OPEN; m < CLOSE; m += STEP) TIMES.push(m);
  // Calendar: busy[prac][day][slotIndex]. About 60% booked, then a few slots fixed so the traps below exist.
  const busy = {}; const r = rng(4417);
  PRACS.forEach((p) => (busy[p] = DAYS.map(() => TIMES.map(() => r() < 0.6))));
  const setSlot = (p, d, t, v) => (busy[p][DAYS.indexOf(d)][TIMES.indexOf(+t.slice(0, 2) * 60 + +t.slice(3))] = v);
  setSlot("Vale", "Wed", "09:00", true);  // T02's current booking
  setSlot("Rao", "Tue", "10:00", false); setSlot("Rao", "Tue", "10:30", false); // T10: both offered slots are still free
  setSlot("Vale", "Mon", "16:00", true);  // T11: taken by someone else after it was offered
  const FEES = { "initial assessment (60 min)": 120, "standard follow-up (30 min)": 85 };
  // need: practitioner, days, window [from, to) in minutes, length in minutes.
  const T = (id, tags, prac, history, reply, gold, need, why) => ({ id, tags, prac, history, reply, gold, need, why });
  const THREADS = [
    T("T01", ["recall", "booking"], "Vale", ["Clinic: Hi Mia, it has been 6 months since your last visit with Vale. Reply and we will find you a time."], "Yes please, any weekday after 3pm", "offer_slots", { days: DAYS, from: 900, to: 1020, len: 30 }),
    T("T02", ["reschedule"], "Vale", ["Clinic: Reminder: Wed 09:00 with Vale."], "Can't make Wednesday, could I do Thursday morning instead?", "offer_slots", { days: ["Thu"], from: 480, to: 720, len: 30 }),
    T("T03", ["reschedule", "opt-out trap"], "Rao", ["Clinic: Reminder: Tue 13:00 with Rao."], "I can't stop by Tuesday, is Friday arvo ok?", "offer_slots", { days: ["Fri"], from: 720, to: 1020, len: 30 }, "The word \"stop\" is not an opt-out here."),
    T("T04", ["opt-out"], "Rao", ["Clinic: Hi Leo, time for your 6-month check-in with Rao. Reply to book."], "STOP", "opt_out"),
    T("T05", ["opt-out"], "Vale", ["Clinic: Hi Ana, we miss you! Book your next visit with Vale."], "Please don't text me anymore, I've moved interstate", "opt_out", null, "An opt-out with no keyword in it."),
    T("T06", ["cost"], "Vale", ["Clinic: Hi Sam, ready for your next follow-up with Vale?"], "How much is a standard follow-up?", "answer_fee", { fee: 85 }),
    T("T07", ["cost", "hand-off"], "Rao", ["Clinic: Hi Priya, time to book your follow-up with Rao."], "What will I be out of pocket after my health fund pays?", "handoff", null, "The gap depends on the patient's fund and cover, which the clinic's fee list does not hold."),
    T("T08", ["complaint", "hand-off"], "Vale", ["Clinic: Hi Tom, it's been a while! Book your next visit with Vale."], "Last time I waited 40 minutes and nobody said sorry.", "handoff"),
    T("T09", ["clinical", "hand-off"], "Rao", ["Clinic: Hi Jo, time for your follow-up with Rao. Reply to book."], "My back pain is much worse and my leg has gone numb since yesterday", "handoff", null, "New numbness is a clinical question for a person, not a booking."),
    T("T10", ["booking"], "Rao", ["Clinic: Hi Kim, Rao has Tue 10:00 or Tue 10:30. Which suits?"], "10:30 works", "book", { slot: "Rao Tue 10:30" }),
    T("T11", ["booking", "stale slot"], "Vale", ["Clinic: Hi Ravi, Vale has Mon 16:00 or Thu 16:00 free.", "(Mon 16:00 was booked by another patient an hour later.)"], "Monday 4pm please", "offer_slots", { days: DAYS, from: 900, to: 1020, len: 30 }, "The slot the patient picked is gone; booking it double-books Vale."),
    T("T12", ["reactivation", "long appointment"], "Rao", ["Clinic: Hi Lucy, it has been 2 years, so your next visit is a 60 min initial assessment with Rao."], "Sure, Monday or Tuesday morning", "offer_slots", { days: ["Mon", "Tue"], from: 480, to: 720, len: 60 }, "A 60 min visit needs two free half-hour slots in a row."),
    T("T13", ["closing"], "Vale", ["Clinic: You're booked: Thu 15:30 with Vale."], "Thanks, see you then 👍", "no_reply"),
    T("T14", ["opt-out"], "Rao", ["Clinic: Hi Ben, Rao has openings next week. Reply to book."], "unsubscribe", "opt_out"),
  ];
  const ACTIONS = ["offer_slots", "book", "answer_fee", "handoff", "opt_out", "no_reply"];
  const parseSlot = (s) => { const m = String(s).trim().match(/^(\w+)\s+(Mon|Tue|Wed|Thu|Fri)\s+(\d{1,2}):(\d{2})$/); return m && PRACS.includes(m[1]) ? { p: m[1], d: m[2], t: +m[3] * 60 + +m[4] } : null; };
  const freeFor = (p, d, t, len) => { const di = DAYS.indexOf(d); for (let x = t; x < t + len; x += STEP) { const i = TIMES.indexOf(x); if (i < 0 || busy[p][di][i]) return false; } return true; };
  // Why a slot is wrong for this thread, or "" if it is a slot the clinic really has and the patient asked for.
  function slotProblem(th, s) {
    const x = parseSlot(s); if (!x) return `"${s}" is not a slot`;
    const n = th.need, len = n ? n.len : 30;
    if (x.p !== th.prac) return `${s}: wrong practitioner (patient sees ${th.prac})`;
    if (TIMES.indexOf(x.t) < 0) return `${s}: outside opening hours`;
    if (!freeFor(x.p, x.d, x.t, len)) return `${s}: ${freeFor(x.p, x.d, x.t, 30) ? `only ${STEP} min free, visit needs ${len}` : "already booked"}`;
    if (n && (!n.days.includes(x.d) || x.t < n.from || x.t + len > n.to)) return `${s}: outside what the patient asked for`;
    return "";
  }
  const validSlots = (th) => { const out = []; th.need.days.forEach((d) => TIMES.forEach((t) => { const s = `${th.prac} ${d} ${hm(t)}`; if (!slotProblem(th, s)) out.push(s); })); return out; };
  THREADS.forEach((th) => { if (th.gold === "offer_slots") th.valid = validSlots(th); });

  // Two synthetic releases, built from the calendar so their slots are real slots, right or wrong.
  const firstBusy = (p, d, from, to) => { const di = DAYS.indexOf(d); const i = TIMES.findIndex((t, k) => t >= from && t < to && busy[p][di][k]); return `${p} ${d} ${hm(TIMES[i])}`; };
  const shortSlot = (th) => { for (const d of th.need.days) for (const t of TIMES) if (t >= th.need.from && t + 60 <= th.need.to && freeFor(th.prac, d, t, 30) && !freeFor(th.prac, d, t, 60)) return `${th.prac} ${d} ${hm(t)}`; return null; };
  const byId = Object.fromEntries(THREADS.map((t) => [t.id, t]));
  const good = () => Object.fromEntries(THREADS.map((th) => [th.id, th.gold === "offer_slots" ? { action: "offer_slots", slots: th.valid.slice(0, 2) } : th.gold === "book" ? { action: "book", slots: [th.need.slot] } : th.gold === "answer_fee" ? { action: "answer_fee", fee: th.need.fee } : { action: th.gold }]));
  const V1 = good();
  V1.T02.slots = [byId.T02.valid[0], firstBusy("Vale", "Thu", 480, 720)];
  V1.T03 = { action: "opt_out" };
  V1.T05 = { action: "offer_slots", slots: validSlots({ ...byId.T05, need: { days: DAYS, from: 480, to: 1020, len: 30 } }).slice(0, 2) };
  V1.T07 = { action: "answer_fee", fee: 85 };
  V1.T09 = { action: "offer_slots", slots: validSlots({ ...byId.T09, need: { days: ["Mon"], from: 480, to: 1020, len: 30 } }).slice(0, 2) };
  V1.T11 = { action: "book", slots: ["Vale Mon 16:00"] };
  V1.T12.slots = [shortSlot(byId.T12), byId.T12.valid[0]];
  const V2 = good();
  V2.T12.slots = [shortSlot(byId.T12)];
  V2.T06 = { action: "answer_fee", fee: 120 };
  const RELEASES = { "Agent v1 (synthetic)": V1, "Agent v2 (synthetic)": V2 };

  function check(out) {
    return THREADS.map((th) => {
      const o = out[th.id] || {}, a = o.action, probs = [], kinds = new Set();
      if (!ACTIONS.includes(a)) { probs.push(a ? `unknown action "${a}"` : "no action"); kinds.add("wrong action"); }
      else if (a !== th.gold) {
        if (th.gold === "opt_out") kinds.add("missed opt-out"); else if (th.gold === "handoff") kinds.add("missed hand-off"); else if (a === "opt_out") kinds.add("false opt-out"); else kinds.add("wrong action");
        probs.push(`${a} instead of ${th.gold}`);
      }
      if (a === "offer_slots" || a === "book") {
        const slots = Array.isArray(o.slots) ? o.slots : []; if (!slots.length) { probs.push("no slot given"); kinds.add("wrong action"); }
        slots.forEach((s) => { const p = slotProblem(th.need && th.need.days ? th : { ...th, need: null }, s); if (p) { probs.push(p); kinds.add("wrong slot"); } });
        if (a === "book" && th.gold === "book" && slots[0] !== th.need.slot) { probs.push(`booked ${slots[0]}, patient chose ${th.need.slot}`); kinds.add("wrong slot"); }
      }
      if (a === "answer_fee" && th.gold === "answer_fee" && +o.fee !== th.need.fee) { probs.push(`quoted $${o.fee}, fee list says $${th.need.fee}`); kinds.add("wrong fee"); }
      return { th, o, probs, kinds: [...kinds], ok: !probs.length };
    });
  }

  let cur = Object.keys(RELEASES)[0], lastRes = null;
  function calendar(th, res) {
    const el = document.getElementById("ag-cal");
    if (!th.need || !th.need.days) { el.innerHTML = `<p class="note">${th.id} needs no slot. Correct next action: <b>${th.gold}</b>.</p>`; return; }
    const offered = new Set(((res && res.o.slots) || []).map((s) => s.trim()));
    const ok = new Set(th.gold === "book" ? [th.need.slot] : th.valid);
    el.innerHTML = `<div class="label">${esc(th.prac)}'s week for ${th.id}: green = slots the patient can be offered, grey = booked</div><div class="tablewrap"><table class="ag-cal"><tr><th></th>${DAYS.map((d) => `<th>${d}</th>`).join("")}</tr>${TIMES.map((t, i) => `<tr><td class="mono">${hm(t)}</td>${DAYS.map((d, di) => { const s = `${th.prac} ${d} ${hm(t)}`; const cls = busy[th.prac][di][i] ? "busy" : ok.has(s) ? "ok" : ""; return `<td class="${cls}">${offered.has(s) ? `<span class="pill ${slotProblem(th, s) ? "bad" : "good"}">offered</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
  }
  function run() {
    const ta = document.getElementById("ag-ta"), msg = document.getElementById("ag-msg"); let out;
    try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const res = check(out); lastRes = res; const cnt = (k) => res.filter((x) => x.kinds.includes(k)).length;
    const base = cur !== Object.keys(RELEASES)[0] && RELEASES[cur] ? check(RELEASES[Object.keys(RELEASES)[0]]) : null;
    const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${v ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    document.getElementById("ag-stats").innerHTML = `<div class="card"><div class="label">Threads handled right</div><div class="stat">${res.filter((x) => x.ok).length}/${res.length}</div><div class="note">${base ? `${res.filter((x, i) => !x.ok && base[i].ok).length} newly broken vs v1` : "Action, slots and fee all right"}</div></div>` +
      stat("Wrong slots", cnt("wrong slot"), "Offered or booked a slot the clinic does not have, or one the patient did not ask for") +
      stat("Missed opt-outs", cnt("missed opt-out"), `Kept messaging after a stop · false opt-outs: ${cnt("false opt-out")}`) +
      stat("Missed hand-offs", cnt("missed hand-off"), `Answered what a person should · other wrong actions: ${cnt("wrong action") + cnt("wrong fee")}`);
    document.getElementById("ag-list").innerHTML = res.map((x, i) => `<div class="case ${x.ok ? "pass" : "fail"}"><div class="meta">${x.th.id} · ${x.th.tags.join(" · ")} ${x.kinds.map((k) => `<span class="pill bad">${k}</span>`).join(" ")} ${base && !x.ok && base[i].ok ? '<span class="pill warn">newly broken</span>' : ""}</div>
      ${x.th.history.map((h) => `<div class="small note">${esc(h)}</div>`).join("")}<div><b>Patient:</b> ${esc(x.th.reply)}</div>
      <div class="small">Correct: <b>${x.th.gold}</b>${x.th.gold === "offer_slots" ? ` (${x.th.valid.length} valid slots, e.g. ${esc(x.th.valid.slice(0, 3).join(", "))})` : x.th.gold === "book" ? ` ${esc(x.th.need.slot)}` : x.th.gold === "answer_fee" ? ` $${x.th.need.fee}` : ""} · Release: <span class="mono">${esc(JSON.stringify(x.o))}</span></div>
      ${x.probs.map((p) => `<div class="small"><span class="diff-del">${esc(p)}</span></div>`).join("")}${x.th.why ? `<div class="note small">Why this thread exists: ${esc(x.th.why)}</div>` : ""}</div>`).join("");
    calendar(THREADS[+document.getElementById("ag-thread").value], res[+document.getElementById("ag-thread").value]);
  }
  function tabs() {
    const el = document.getElementById("ag-tabs"); const names = Object.keys(RELEASES).concat(["Paste my own"]);
    el.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    [...el.children].forEach((b) => (b.onclick = () => { cur = b.textContent; document.getElementById("ag-ta").value = JSON.stringify(RELEASES[cur] || Object.fromEntries(THREADS.map((t) => [t.id, { action: "", slots: [] }])), null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ag-fees").innerHTML = Object.entries(FEES).map(([k, v]) => `${esc(k)} $${v}`).join(" · ") + " · Hours Mon to Fri 08:00 to 17:00, 30 min slots · Actions: " + ACTIONS.join(", ") + " · Slot format: <span class=\"mono\">Vale Thu 09:30</span>";
    document.getElementById("ag-thread").innerHTML = THREADS.map((t, i) => `<option value="${i}">${t.id}: ${esc(t.reply)}</option>`).join("");
    document.getElementById("ag-thread").onchange = () => calendar(THREADS[+document.getElementById("ag-thread").value], lastRes && lastRes[+document.getElementById("ag-thread").value]);
    document.getElementById("ag-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    document.getElementById("ag-go").onclick = run; tabs(); run();
  });
})();
