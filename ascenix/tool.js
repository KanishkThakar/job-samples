/* Incident follow-up test set (demo). Twelve incident notes (falls and medication events) written in staff shorthand,
   the true facts behind each, a sample follow-up policy, and the steps and deadlines that policy requires. A note
   reader plus policy engine turns each note into a follow-up plan; two synthetic releases are the same code with
   different mistakes, scored for missed steps, wrong deadlines, missed escalations and extra steps.
   Residents, staff, times and the policy are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---- the sample policy (invented for this demo) ----
  const H = 60, D = 24 * H;
  const STEPS = {
    F1: { name: "Post-fall nursing assessment", esc: false },
    F2: { name: "Neuro checks started", esc: false },
    F3: { name: "Physician notified", esc: false },
    F4: { name: "Family or representative notified", esc: false },
    F5: { name: "Fall risk reassessed, care plan updated", esc: false },
    F6: { name: "Interdisciplinary falls review (repeat fall)", esc: true },
    F7: { name: "Director of nursing notified (injury)", esc: true },
    M1: { name: "Physician notified", esc: false },
    M2: { name: "Vitals every 4 h for 24 h started", esc: false },
    M3: { name: "Pharmacist review", esc: false },
    M4: { name: "Director of nursing notified (high-alert drug)", esc: true },
    M5: { name: "Family or representative notified", esc: false },
  };
  const RULES = [
    "Every fall: nursing assessment within 1 h, family within 24 h, fall risk reassessment within 72 h.",
    "Fall that is unwitnessed, with a head strike, or on an anticoagulant: neuro checks within 30 min.",
    "Physician within 1 h after a head strike, an injury or a fall on an anticoagulant; otherwise within 24 h.",
    "Injury (cannot bear weight, deformity, bleeding): director of nursing within 2 h.",
    "Second fall by the same resident within 30 days: interdisciplinary review within 7 days.",
    "Medication reached the resident in error: physician within 1 h, family within 24 h. Missed dose: physician within 24 h.",
    "High-alert drug (insulin, opioid, anticoagulant) reached the resident: vitals within 1 h, director of nursing within 2 h.",
    "Every medication event: pharmacist review within 24 h.",
  ];
  function policy(f) {
    const s = [], add = (code, mins) => s.push({ step: code, due: f.t + mins });
    if (f.kind === "fall") {
      add("F1", H);
      if (!f.witnessed || f.head || f.anticoag) add("F2", 30);
      add("F3", f.head || f.injury || f.anticoag ? H : D);
      add("F4", D); add("F5", 3 * D);
      if (f.injury) add("F7", 2 * H);
      if (f.repeat) add("F6", 7 * D);
    } else {
      if (f.reached) { add("M1", H); add("M5", D); } else add("M1", D);
      if (f.reached && f.highAlert) { add("M2", H); add("M4", 2 * H); }
      add("M3", D);
    }
    return s.sort((a, b) => a.due - b.due || a.step.localeCompare(b.step));
  }
  // ---- time: minutes since 2026-11-01 00:00, shown as "Nov 3 14:10" ----
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const at = (day, hhmm) => (day - 1) * D + Math.floor(hhmm / 100) * H + (hhmm % 100);
  const show = (m) => { const d = new Date(Date.UTC(2026, 10, 1) + m * 60000); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
  const iso = (m) => { const d = new Date(Date.UTC(2026, 10, 1) + m * 60000); return d.toISOString().slice(0, 16).replace("T", " "); };
  const fromIso = (s) => { const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - Date.UTC(2026, 10, 1)) / 60000) : NaN; };
  // ---- the notes, with the true facts behind each ----
  const N = (id, res, day, hhmm, wday, whhmm, text, facts, why) => ({ id, res, t: at(day, hhmm), written: at(wday, whhmm), text, facts: { ...facts, t: at(day, hhmm) }, why });
  const NOTES = [
    N("IN-901", "Res. A.K., rm 9-104", 3, 1410, 3, 1440, "11/3 @ 1410 res lost balance walking to BR, lowered to floor by CNA. No head strike. No c/o pain, ROM WNL x4. Bed alarm on.", { kind: "fall", witnessed: true, head: false, anticoag: false, injury: false, repeat: false }),
    N("IN-902", "Res. B.M., rm 9-211", 4, 320, 4, 650, "Found on floor beside bed 11/4 @ 0320 on rounds. Res unable to say what happened. No visible injury, VSS. Assisted back to bed x2.", { kind: "fall", witnessed: false, head: false, anticoag: false, injury: false, repeat: false }, "Unwitnessed, and written up 3.5 h after the fall."),
    N("IN-903", "Res. C.D., rm 9-118", 5, 1945, 5, 2010, "11/5 @ 1945 res slid from w/c in dining rm, witnessed by staff, hit head on table edge. Small bump L forehead, alert and oriented.", { kind: "fall", witnessed: true, head: true, anticoag: false, injury: false, repeat: false }),
    N("IN-904", "Res. E.F., rm 9-130", 6, 1105, 6, 1130, "11/6 @ 1105 witnessed fall in hallway, pt on apixaban. Denies hitting head. No c/o pain.", { kind: "fall", witnessed: true, head: false, anticoag: true, injury: false, repeat: false }, "On an anticoagulant, so the head-strike answer does not change the plan."),
    N("IN-905", "Res. G.H., rm 9-142", 7, 1630, 7, 1650, "11/7 @ 1630 res sat down hard on floor during PT, therapist present. Denies hitting head, no c/o pain, ambulating at baseline.", { kind: "fall", witnessed: true, head: false, anticoag: false, injury: false, repeat: false }, "\"Denies hitting head\" contains the words \"hitting head\"."),
    N("IN-906", "Res. J.K., rm 9-207", 8, 615, 8, 640, "11/8 @ 0615 witnessed fall getting OOB. c/o R hip pain, unable to bear weight, R leg shortened and rotated. No head strike.", { kind: "fall", witnessed: true, head: false, anticoag: false, injury: true, repeat: false }),
    N("IN-907", "Res. A.K., rm 9-104", 15, 1020, 15, 1045, "11/15 @ 1020 res lost footing in room, CNA at side, lowered to floor. No head strike, no c/o pain.", { kind: "fall", witnessed: true, head: false, anticoag: false, injury: false, repeat: true }, "Same resident as IN-901, twelve days later."),
    N("IN-908", "Res. L.M., rm 9-115", 9, 805, 9, 830, "11/9 @ 0805 insulin lispro 6 units given by AM nurse, then given again by second nurse at 0805. BG 182 at 0830.", { kind: "med", reached: true, highAlert: true }),
    N("IN-909", "Res. N.P., rm 9-121", 9, 2100, 10, 715, "Atorvastatin 20 mg missed 11/9 @ 2100, not given, res asleep and dose not passed to night shift.", { kind: "med", reached: false, highAlert: false }, "A missed dose, written up the next morning."),
    N("IN-910", "Res. Q.R., rm 9-126", 10, 1300, 10, 1320, "11/10 @ 1300 metoprolol 25 mg administered to wrong res (meant for rm 9-127). HR 64, BP 118/72.", { kind: "med", reached: true, highAlert: false }),
    N("IN-911", "Res. S.T., rm 9-133", 11, 2340, 12, 10, "11/11 @ 2340 oxycodone 5 mg given 2 h early in error (due 0140). Res drowsy but rousable, RR 14.", { kind: "med", reached: true, highAlert: true }, "Late in the evening, so 1 h and 2 h deadlines fall on the next day."),
    N("IN-912", "Res. U.V., rm 9-148", 12, 2315, 12, 2345, "Found sitting on floor of BR 11/12 @ 2315 by night nurse. No head strike noted, VSS, no c/o pain.", { kind: "fall", witnessed: false, head: false, anticoag: false, injury: false, repeat: false }, "Unwitnessed and late in the evening."),
  ];
  // ---- the note reader; opts reproduce each release's mistakes ----
  const RIGHT = { unwitnessed: true, negation: true, history: true, noteDate: false, midnightBug: false };
  const HIGH = /insulin|oxycodone|morphine|hydromorphone|fentanyl|heparin|warfarin|apixaban|enoxaparin/i, ANTICOAG = /apixaban|warfarin|rivaroxaban|enoxaparin|heparin/i;
  function read(n, o) {
    const x = n.text, low = x.toLowerCase(), f = { kind: /missed|given|administered|dose/.test(low) && !/fall|floor/.test(low) ? "med" : "fall" };
    const m = x.match(/(\d{1,2})\/(\d{1,2}) @ (\d{3,4})/); f.t = m ? at(o.noteDate ? Math.floor(n.written / D) + 1 : +m[2], +m[3]) : n.written;
    if (f.kind === "fall") {
      f.witnessed = o.unwitnessed ? !/found (on|sitting on) (the )?floor|unwitnessed/.test(low) : true;
      f.head = o.negation ? /hit (his |her )?head|head strike/.test(low.replace(/no head strike( noted)?|denies hitting head/g, "")) : /hit(ting)? (his |her )?head|head strike/.test(low.replace(/no head strike( noted)?/g, ""));
      f.anticoag = ANTICOAG.test(low);
      f.injury = /unable to bear weight|deformity|shortened|bleeding/.test(low);
      f.repeat = o.history && NOTES.some((p) => p.id !== n.id && p.res === n.res && p.facts.kind === "fall" && p.t < n.t && n.t - p.t <= 30 * D);
    } else {
      f.reached = /given|administered/.test(low) && !/missed|not given/.test(low);
      f.highAlert = HIGH.test(low);
    }
    return f;
  }
  function plan(n, o) {
    const f = read(n, o), steps = policy(f);
    if (o.midnightBug) steps.forEach((s) => { const day0 = Math.floor(f.t / D) * D, off = s.due - f.t; if (off < D) s.due = day0 + ((f.t - day0 + off) % D); }); // wraps short deadlines onto the same date
    return steps.map((s) => ({ step: s.step, due: iso(s.due) }));
  }
  const GOLD = Object.fromEntries(NOTES.map((n) => [n.id, policy(n.facts).map((s) => ({ step: s.step, due: iso(s.due) }))]));
  const build = (o) => Object.fromEntries(NOTES.map((n) => [n.id, plan(n, o)]));
  const RELEASES = {
    // treats every fall as witnessed, does not look back at the resident's earlier notes, and takes the incident date from the note header
    "Follow-up engine v1 (synthetic)": build({ ...RIGHT, unwitnessed: false, history: false, noteDate: true }),
    // fixes those, but reads "denies hitting head" as a head strike and wraps short deadlines past midnight onto the same date
    "Follow-up engine v2 (synthetic)": build({ ...RIGHT, negation: false, midnightBug: true }),
  };
  // ---- scoring ----
  function score(out) {
    const rows = NOTES.map((n) => {
      const g = GOLD[n.id], r = Array.isArray(out[n.id]) ? out[n.id] : [];
      const items = g.map((s) => { const hit = r.find((x) => x.step === s.step); const gm = fromIso(s.due), rm = hit ? fromIso(hit.due) : NaN;
        return { s, hit, state: !hit ? "missed" : rm === gm ? "ok" : "late-or-early", diff: hit ? rm - gm : 0 }; });
      const extra = r.filter((x) => !g.some((s) => s.step === x.step));
      return { n, items, extra };
    });
    const all = rows.flatMap((r) => r.items);
    return { rows, total: all.length, ok: all.filter((i) => i.state === "ok").length, missed: all.filter((i) => i.state === "missed").length, wrong: all.filter((i) => i.state === "late-or-early").length,
      escTotal: all.filter((i) => STEPS[i.s.step].esc).length, escMissed: all.filter((i) => STEPS[i.s.step].esc && i.state === "missed").length, extra: rows.reduce((a, r) => a + r.extra.length, 0) };
  }
  const dur = (m) => { const a = Math.abs(m), s = m > 0 ? "later" : "earlier"; return (a >= D ? `${Math.floor(a / D)} d ` : "") + (a % D >= H ? `${Math.floor((a % D) / H)} h ` : "") + (a % H ? `${a % H} min ` : "") + s; };
  const tbl = (head, rows) => `<div class="tablewrap"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("as-policy").innerHTML = `<div class="label">Sample follow-up policy (invented)</div><ul class="small" style="margin:0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`;
    document.getElementById("as-notes").innerHTML = NOTES.map((n) => `<div class="case"><div class="meta">${n.id} · ${esc(n.res)} · note written ${show(n.written)}</div><div class="mono small">${esc(n.text)}</div>${n.why ? `<div class="note small" style="margin-top:4px">Why this case exists: ${esc(n.why)}</div>` : ""}<div class="meta" style="margin-top:6px">Required: ${GOLD[n.id].map((s) => `<span class="pill ${STEPS[s.step].esc ? "warn" : "info"}">${s.step}</span> ${esc(STEPS[s.step].name)} by ${show(fromIso(s.due))}`).join(" · ")}</div></div>`).join("");
    const tabs = document.getElementById("as-tabs"), ta = document.getElementById("as-ta"), out = document.getElementById("as-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-k="${esc(n)}">${esc(n)}</button>`).join(""); };
    tabs.onclick = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; cur = b.dataset.k; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); };
    const run = () => {
      let o; try { o = JSON.parse(ta.value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected a JSON object keyed by incident id"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(o);
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Required steps right</div><div class="stat">${s.ok}/${s.total}</div><div class="note">Step present with the right deadline.</div></div>
        <div class="card"><div class="label">Missed or wrong deadline</div><div class="stat" style="color:${s.missed + s.wrong ? "var(--bad)" : "var(--good)"}">${s.missed} <small>missed</small> ${s.wrong} <small>wrong time</small></div><div class="note">${s.extra} extra step${s.extra === 1 ? "" : "s"} not required by the policy.</div></div>
        <div class="card"><div class="label">Escalations missed</div><div class="stat" style="color:${s.escMissed ? "var(--bad)" : "var(--good)"}">${s.escMissed}/${s.escTotal}</div><div class="note">Director of nursing and repeat-fall reviews.</div></div></div>
        <div style="margin-top:14px">${tbl(["Incident", "Step", "Due (policy)", "This release"], s.rows.flatMap((r) => [...r.items.map((i, k) => `<tr><td class="mono">${k ? "" : r.n.id}</td><td><span class="pill ${STEPS[i.s.step].esc ? "warn" : "info"}">${i.s.step}</span> ${esc(STEPS[i.s.step].name)}</td><td class="mono">${show(fromIso(i.s.due))}</td><td>${i.state === "ok" ? '<span class="pill good">right</span>' : i.state === "missed" ? `<span class="pill bad">${STEPS[i.s.step].esc ? "escalation missed" : "missed"}</span>` : `<span class="pill bad">due ${esc(show(fromIso(i.hit.due)))}</span> <span class="note">${esc(dur(i.diff))}</span>`}</td></tr>`),
          ...r.extra.map((x) => `<tr><td></td><td><span class="pill warn">${esc(x.step)}</span> ${esc((STEPS[x.step] || { name: "unknown step" }).name)}</td><td class="note">not required</td><td><span class="pill warn">extra</span></td></tr>`)]))}</div>`;
    };
    document.getElementById("as-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run();
  });
})();
