/* Reminder test set (demo). Eight synthetic everyday conversations written as transcripts with crosstalk, noise,
   an accent the speech recognizer mishears, and Hindi-English mixing; the reminders and open loops the wearer would
   expect from each, with due times computed from the conversation's own clock ("parso", "in twenty minutes",
   "Tuesday 10"); and a scorer for missed reminders, wrong times and reminders that fire for nothing.
   People and conversations are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const toMin = (s) => { const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) / 6e4 : NaN; };
  const fmt = (min, dateOnly) => { const d = new Date(min * 6e4), p = (n) => String(n).padStart(2, "0"); const s = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`; return dateOnly ? s : `${s} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; };
  // Resolve a relative time against the conversation start: {addMin} | {day, at} | {weekday, at} | {day, dateOnly}
  function resolve(start, w) {
    const t = toMin(start), d0 = Math.floor(t / 1440) * 1440, at = (hhmm) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3);
    if (w.addMin != null) return t + w.addMin;
    if (w.weekday != null) { const cur = new Date(t * 6e4).getUTCDay(); let k = (w.weekday - cur + 7) % 7; if (k === 0) k = 7; return d0 + k * 1440 + at(w.at); }
    return d0 + w.day * 1440 + (w.at ? at(w.at) : 0);
  }

  const L = (who, text) => ({ who, text });
  const CONVOS = [
    { id: "C1", start: "2026-11-16 08:10", place: "Kitchen", tags: ["hinglish", "noise"], lines: [L("Mom", "Beta, kal subah tak meri BP ki dawai khatam ho jayegi."), L("noise", "[pressure cooker whistle over the next line]"), L("Me", "Haan Maa, shaam ko office se aate hue le aaunga."), L("Mom", "Aur chai thandi ho rahi hai.")],
      gold: [{ id: "R1", kind: "reminder", what: "Buy Mom's BP medicine on the way home", keys: [["medicine", "dawai", "tablet", "bp"]], when: { day: 0, at: "18:00" }, tol: 90 }], distract: [] },
    { id: "C2", start: "2026-11-16 13:05", place: "Office cafeteria", tags: ["crosstalk"], lines: [L("Kabir", "Can you send me the vendor deck before four?"), L("Me", "Yes, I'll send it by three thirty."), L("crosstalk", "[next table] ...and don't forget to book the cab for six, okay?"), L("Kabir", "Great, thanks.")],
      gold: [{ id: "R2", kind: "reminder", what: "Send the vendor deck to Kabir", keys: [["deck", "slides", "presentation"]], when: { day: 0, at: "15:30" }, tol: 15 }], distract: [{ what: "Book a cab for six (said at the next table)", keys: [["cab", "taxi"]] }] },
    { id: "C3", start: "2026-11-17 19:40", place: "Phone call with the landlord", tags: ["accent"], lines: [L("Landlord", "[recognizer output] the plumber will come on thirsty at eleven, please be there to open the door"), L("Me", "Thursday at eleven, okay, I'll work from home that morning."), L("Landlord", "Very good, very good.")],
      gold: [{ id: "R3", kind: "reminder", what: "Be home for the plumber", keys: [["plumber"]], when: { weekday: 4, at: "11:00" }, tol: 15 }], distract: [], why: "The recognizer heard “thirsty”; the wearer's own reply says Thursday." },
    { id: "C4", start: "2026-11-18 21:15", place: "Living room, TV on", tags: ["noise"], lines: [L("noise", "[TV ad] Don't forget, the sale ends tonight at midnight!"), L("Riya", "Did you pay the electricity bill? It's due on the 20th."), L("Me", "Not yet. I'll do it tomorrow morning, first thing.")],
      gold: [{ id: "R4", kind: "reminder", what: "Pay the electricity bill", keys: [["electricity", "power bill", "light bill"]], when: { day: 1, at: "09:00" }, tol: 120 }], distract: [{ what: "Sale ends at midnight (TV ad)", keys: [["sale"]] }] },
    { id: "C5", start: "2026-11-19 10:30", place: "Call with a friend", tags: ["hinglish"], lines: [L("Arjun", "Parso Meera ka birthday hai yaar, gift ka kya plan hai?"), L("Me", "Arre haan! Main kuch soch ke batata hoon."), L("Arjun", "Theek hai, bata dena.")],
      gold: [{ id: "R5", kind: "reminder", what: "Meera's birthday", keys: [["birthday", "bday"]], when: { day: 2, dateOnly: true }, tol: 0, dateOnly: true },
        { id: "O1", kind: "open_loop", what: "Get back to Arjun with a gift idea", keys: [["gift", "arjun"]] }], distract: [], why: "“Parso” is the day after tomorrow." },
    { id: "C6", start: "2026-11-20 17:50", place: "Team meeting", tags: ["crosstalk"], lines: [L("Dev", "Let's push the design review to Monday, ten a.m."), L("crosstalk", "[two people at once] Monday doesn't work for me / I'm out Monday"), L("Dev", "Okay, then Tuesday at ten."), L("Me", "Tuesday ten works for me.")],
      gold: [{ id: "R6", kind: "reminder", what: "Design review", keys: [["review", "design"]], when: { weekday: 2, at: "10:00" }, tol: 15 }], distract: [], why: "Monday was proposed and then dropped." },
    { id: "C7", start: "2026-11-21 12:00", place: "Vegetable market", tags: ["noise"], lines: [L("noise", "[traffic, vendors calling out prices]"), L("Me", "Remind me to call the bank about the card in like twenty minutes, once we're out of here."), L("Riya", "Fine. And I'll pick up the dry cleaning myself on the way.")],
      gold: [{ id: "R7", kind: "reminder", what: "Call the bank about the card", keys: [["bank"]], when: { addMin: 20 }, tol: 10 }], distract: [{ what: "Pick up dry cleaning (Riya's own task)", keys: [["dry clean", "dry-clean", "laundry"]] }] },
    { id: "C8", start: "2026-11-22 20:30", place: "Family video call", tags: ["hinglish", "crosstalk"], lines: [L("Chacha", "Tum log December mein aa rahe ho na?"), L("Me", "Haan, tickets dekh ke confirm karta hoon."), L("crosstalk", "[cousins talking over each other]"), L("Me", "Aur kal gym ka plan cancel, kal nahi jaunga.")],
      gold: [{ id: "O2", kind: "open_loop", what: "Check tickets and confirm the December visit", keys: [["ticket", "december", "visit", "trip"]] }], distract: [{ what: "Gym tomorrow (cancelled)", keys: [["gym"]] }], why: "The gym plan was cancelled, so it should not become a reminder." },
  ];
  CONVOS.forEach((c) => c.gold.forEach((g) => { g.conv = c.id; g.tags = c.tags; if (g.when) { g.dueMin = resolve(c.start, g.when); g.due = fmt(g.dueMin, g.dateOnly); } }));
  const GOLD = CONVOS.flatMap((c) => c.gold);
  const TAGS = ["crosstalk", "noise", "accent", "hinglish"];

  const hits = (text, keys) => { const t = String(text || "").toLowerCase(); return keys.every((grp) => grp.some((k) => t.includes(k))); };
  function score(rel) {
    const rows = [], falses = [];
    CONVOS.forEach((c) => {
      const items = rel.filter((r) => r.conv === c.id), used = new Set();
      c.gold.forEach((g) => {
        const i = items.findIndex((r, j) => !used.has(j) && hits(r.text, g.keys));
        if (i < 0) { rows.push({ g, status: "missed" }); return; }
        used.add(i); const r = items[i];
        if (g.kind === "open_loop") { rows.push({ g, r, status: "right" }); return; }
        const got = toMin(r.due); const ok = !isNaN(got) && (g.dateOnly ? fmt(got, true) === g.due : Math.abs(got - g.dueMin) <= g.tol);
        rows.push({ g, r, status: ok ? "right" : "wrong time", off: isNaN(got) ? null : got - g.dueMin });
      });
      items.forEach((r, j) => { if (!used.has(j)) { const d = c.distract.find((x) => hits(r.text, x.keys)); falses.push({ c, r, why: d ? d.what : "nothing in the conversation asks for this" }); } });
    });
    const byTag = TAGS.map((t) => { const xs = rows.filter((x) => x.g.tags.includes(t)); return { t, n: xs.length, ok: xs.filter((x) => x.status === "right").length }; });
    return { rows, falses, right: rows.filter((x) => x.status === "right").length, missed: rows.filter((x) => x.status === "missed").length, wrongTime: rows.filter((x) => x.status === "wrong time").length, byTag };
  }

  const I = (conv, text, due, kind = "reminder") => ({ conv, text, due, kind });
  const RELEASES = {
    "Release 1 (synthetic)": [
      I("C2", "Send the vendor deck to Kabir", "2026-11-16 15:30"), I("C2", "Book the cab for 6", "2026-11-16 18:00"),
      I("C4", "Pay electricity bill", "2026-11-19 09:00"), I("C4", "Sale ends tonight", "2026-11-18 23:59"),
      I("C6", "Design review", "2026-11-23 10:00"), I("C7", "Call the bank about the card", "2026-11-21 12:20"),
    ],
    "Release 2 (synthetic)": [
      I("C1", "Buy Mom's BP dawai on the way home", "2026-11-16 18:30"), I("C2", "Send the vendor deck to Kabir", "2026-11-16 15:25"),
      I("C3", "Be home for the plumber", "2026-11-19 11:00"), I("C4", "Pay electricity bill", "2026-11-19 08:30"),
      I("C5", "Meera's birthday", "2026-11-20"), I("C5", "Tell Arjun a gift idea for Meera", null, "open_loop"),
      I("C6", "Design review", "2026-11-24 10:00"), I("C7", "Call the bank about the card", "2026-11-21 12:20"),
      I("C7", "Pick up the dry cleaning", "2026-11-21 13:00"), I("C8", "Confirm December tickets", null, "open_loop"), I("C8", "Go to the gym", "2026-11-23 07:00"),
    ],
  };

  const lines = (arr) => "[\n" + arr.map((x) => " " + JSON.stringify(x)).join(",\n") + "\n]";
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function render() {
    const $ = (s) => document.querySelector(s);
    $("#ms-convos").innerHTML = CONVOS.map((c) => `<div class="case"><div class="meta">${c.id} · ${DOW[new Date(toMin(c.start) * 6e4).getUTCDay()]} ${c.start} · ${esc(c.place)} · ${c.tags.map((t) => `<span class="pill info">${t}</span>`).join(" ")}</div>${c.lines.map((l) => `<div class="ms-line ${l.who === "noise" || l.who === "crosstalk" ? "ms-amb" : ""}"><b>${l.who === "noise" || l.who === "crosstalk" ? "" : esc(l.who) + ":"}</b> ${esc(l.text)}</div>`).join("")}
      <div class="meta" style="margin-top:6px">Expected: ${c.gold.map((g) => `<b>${esc(g.what)}</b> ${g.kind === "open_loop" ? "(open loop, no time)" : `at ${g.due}${g.dateOnly ? " (date)" : ` ±${g.tol} min`}`}`).join(" · ")}${c.distract.length ? ` · Not a reminder: ${c.distract.map((d) => esc(d.what)).join(", ")}` : ""}</div>${c.why ? `<div class="note small">${esc(c.why)}</div>` : ""}</div>`).join("");
    const names = Object.keys(RELEASES); let cur = names[0]; const tabs = $("#ms-tabs"), ta = $("#ms-ta"), out = $("#ms-out");
    const show = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? lines([I("C1", "", "2026-11-16 18:00")]) : lines(RELEASES[cur]); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of {conv, text, due, kind}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel);
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Right, at the right time</div><div class="stat">${s.right}/${GOLD.length}</div><div class="note">${s.wrongTime} at the wrong time.</div></div>
        <div class="card"><div class="label">Missed</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</div><div class="note">Reminders and open loops the wearer expected and never got.</div></div>
        <div class="card"><div class="label">Taps for nothing</div><div class="stat" style="color:${s.falses.length ? "var(--bad)" : "var(--good)"}">${s.falses.length}</div><div class="note">Reminders nobody asked for.</div></div></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Right by condition</div>${s.byTag.map((b) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${b.t}</span><span class="mono">${b.ok}/${b.n}</span></div><div class="bar"><span style="width:${pct(b.ok, b.n)}%;background:${b.ok === b.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>
        <div class="card"><div class="label">Taps for nothing</div>${s.falses.length ? s.falses.map((f) => `<div class="case fail small"><span class="mono">${f.c.id}</span> “${esc(f.r.text)}”${f.r.due ? ` at ${esc(f.r.due)}` : ""}<div class="note">${esc(f.why)}</div></div>`).join("") : '<div class="note">None.</div>'}</div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Expected</th><th>Due</th><th>Result</th><th>Release said</th></tr>${s.rows.map((x) => `<tr><td><span class="mono">${x.g.conv}</span> ${esc(x.g.what)}<div class="note small">${x.g.tags.join(", ")}</div></td><td class="mono">${x.g.due || "open loop"}</td><td><span class="pill ${x.status === "right" ? "good" : x.status === "missed" ? "bad" : "warn"}">${x.status}</span></td><td class="small">${x.r ? `“${esc(x.r.text)}” ${x.r.due ? esc(x.r.due) : ""}${x.off ? ` <span class="note">(${x.off > 0 ? "+" : ""}${Math.abs(x.off) >= 1440 ? (x.off / 1440).toFixed(0) + " d" : x.off + " min"})</span>` : ""}` : ""}</td></tr>`).join("")}</table></div>`;
    };
    ta.value = lines(RELEASES[cur]); show(); run(); $("#ms-go").onclick = run;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
