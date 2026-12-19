/* Booking and billing scenario test set (demo). Synthetic trailer-rental and self-storage scenarios with traps planted
   on purpose, each marked by hand with the right availability, charge, deposit and access outcome. A small booking engine
   runs with switchable rules, and every release is scored on correct outcomes, wrong charges and access errors.
   Businesses, units, customers, policies and prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const eur = (n) => (n < 0 ? "−" : "") + "€" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // Invented policies for two invented businesses.
  const TRAILER = { biz: "Trelka Trailer Hire", rate: 12, deposit: 300, graceMin: 30, lateFeePct: 50 };
  const STORAGE = { biz: "Movaro Self Storage" };
  const POLICY = [
    `${TRAILER.biz}: €${TRAILER.rate} per started hour, card deposit €${TRAILER.deposit} held at booking and released at check-in, damage taken from the deposit. PIN works for the booking window and stops at check-in.`,
    `Cancelling: free more than 24 hours before pick-up; inside 24 hours ${TRAILER.lateFeePct}% of the price; any cancellation within ${TRAILER.graceMin} minutes of booking is free (grace period).`,
    `${STORAGE.biz}: monthly price billed on the 1st, first month prorated by calendar day, unit changes prorated from the change day. PIN works from move-in until the end date.`,
    "Times carry their UTC offset. In 2026 clocks in this zone go back from +02:00 to +01:00 at 03:00 on Sunday 25 October, so 02:00 to 03:00 happens twice that night.",
  ];
  const S = (id, title, tags, kind, input, expected, why) => ({ id, title, tags, kind, input, expected, why });
  const SCEN = [
    S("S01", "Weekday trailer booking, empty calendar", ["clean"], "book",
      { unit: "T2", start: "2026-11-03T09:00+01:00", end: "2026-11-03T13:00+01:00", existing: [] },
      { avail: "accept", charge: 48, deposit: "hold 300", access: "T2 2026-11-03 09:00 to 2026-11-03 13:00" }),
    S("S02", "Booking that starts in the first 02:40 of the night the clocks go back", ["clock change"], "book",
      { unit: "T3", start: "2026-10-25T02:40+02:00", end: "2026-10-25T09:00+01:00", existing: [{ id: "BK-9101", start: "2026-10-24T20:00+02:00", end: "2026-10-25T02:10+01:00" }] },
      { avail: "reject", charge: 0, deposit: "none", access: "none" },
      "BK-9101 ends at the second 02:10 (01:10 UTC); the request starts at the first 02:40 (00:40 UTC). Wall-clock times say they do not touch; real time says they overlap by 30 minutes."),
    S("S03", "Overnight hire across the clock change", ["clock change"], "book",
      { unit: "T1", start: "2026-10-24T22:00+02:00", end: "2026-10-25T06:00+01:00", existing: [] },
      { avail: "accept", charge: 108, deposit: "hold 300", access: "T1 2026-10-24 22:00 to 2026-10-25 06:00" },
      "22:00 to 06:00 on the wall is 9 real hours that night, not 8."),
    S("S04", "Back-to-back bookings (fine)", ["fine as is"], "book",
      { unit: "T2", start: "2026-11-04T12:00+01:00", end: "2026-11-04T16:00+01:00", existing: [{ id: "BK-9102", start: "2026-11-04T08:00+01:00", end: "2026-11-04T12:00+01:00" }] },
      { avail: "accept", charge: 48, deposit: "hold 300", access: "T2 2026-11-04 12:00 to 2026-11-04 16:00" },
      "One booking ending at 12:00 and the next starting at 12:00 do not overlap."),
    S("S05", "Storage subscription that starts on the 31st", ["month-end proration"], "storageStart",
      { unit: "B12", price: 1240, moveIn: "2026-10-31" },
      { avail: "accept", charge: 40, deposit: "none", access: "B12 2026-10-31 00:00 to open" },
      "One day of October out of 31: €1,240 × 1/31 = €40.00. The full month is billed from 1 November."),
    S("S06", "Storage subscription that starts on the 1st (fine)", ["fine as is"], "storageStart",
      { unit: "D02", price: 900, moveIn: "2026-12-01" },
      { avail: "accept", charge: 900, deposit: "none", access: "D02 2026-12-01 00:00 to open" }),
    S("S07", "Early return at the self-service kiosk", ["deposit", "access window"], "return",
      { unit: "T4", start: "2026-11-05T10:00+01:00", end: "2026-11-05T18:00+01:00", checkin: "2026-11-05T15:20+01:00", via: "self-service", damage: 0 },
      { avail: "returned", charge: 96, deposit: "release 300", access: "T4 2026-11-05 10:00 to 2026-11-05 15:20" },
      "No staff touch this return, so nothing else releases the deposit or stops the PIN."),
    S("S08", "Staff check-in with €120 of damage (fine)", ["fine as is", "deposit"], "return",
      { unit: "T1", start: "2026-11-06T08:00+01:00", end: "2026-11-06T12:00+01:00", checkin: "2026-11-06T12:00+01:00", via: "staff", damage: 120 },
      { avail: "returned", charge: 48, deposit: "capture 120, release 180", access: "T1 2026-11-06 08:00 to 2026-11-06 12:00" }),
    S("S09", "Cancelled 20 minutes after booking, 2 h 40 min before pick-up", ["grace period", "deposit"], "cancel",
      { unit: "T2", start: "2026-11-09T13:00+01:00", end: "2026-11-09T17:00+01:00", bookedAt: "2026-11-09T10:00+01:00", cancelAt: "2026-11-09T10:20+01:00" },
      { avail: "cancelled", charge: 0, deposit: "release 300", access: "none" },
      "Inside the 30-minute grace period the 24-hour rule does not apply."),
    S("S10", "Cancelled 31 minutes after booking (fee is right)", ["fine as is", "grace period"], "cancel",
      { unit: "T2", start: "2026-11-10T13:00+01:00", end: "2026-11-10T17:00+01:00", bookedAt: "2026-11-10T10:00+01:00", cancelAt: "2026-11-10T10:31+01:00" },
      { avail: "cancelled", charge: 24, deposit: "release 300", access: "none" },
      "One minute past the grace period and inside 24 hours: 50% of €48 is due."),
    S("S11", "Storage subscription ending 30 November", ["access window"], "storageEnd",
      { unit: "A07", since: "2026-08-01", endDate: "2026-11-30" },
      { avail: "ended", charge: 0, deposit: "none", access: "A07 2026-08-01 00:00 to 2026-11-30 23:59" },
      "The PIN must stop when the subscription ends, not stay open."),
    S("S12", "Trailer moved to another yard while it has a future booking", ["unit move"], "move",
      { unit: "T5", from: "North yard", to: "South yard", moveAt: "2026-11-10T08:00+01:00", future: [{ id: "BK-9105", loc: "North yard", start: "2026-11-14T09:00+01:00" }] },
      { avail: "reject", charge: 0, deposit: "none", access: "none" },
      "BK-9105 would be left at North yard with no trailer."),
    S("S13", "Storage customer changes from unit E09 to a smaller C04 on the 20th", ["unit move", "access window", "month-end proration"], "unitSwap",
      { from: "E09", to: "C04", fromPrice: 1240, toPrice: 900, since: "2026-09-01", at: "2026-11-20T14:00+01:00" },
      { avail: "accept", charge: -124.67, deposit: "none", access: "E09 2026-09-01 00:00 to 2026-11-20 14:00; C04 2026-11-20 14:00 to open" },
      "Credit for 11 of 30 November days at €340 less per month; the old unit's PIN must stop at the change."),
  ];
  const RULES = [
    ["tz", "Compare and bill times with their UTC offset"], ["touch", "Allow a booking to start the minute the last one ends"],
    ["prorate", "Prorate storage by calendar day"], ["grace", "Check the cancellation grace period first"],
    ["deposit", "Release deposits on self-service check-in and cancellation"], ["pin", "Stop PINs at check-in, cancellation, end date and unit change"],
    ["move", "Refuse a yard move while the unit has future bookings there"],
  ];
  const RELEASES = {
    "Release 4.1 (synthetic)": { tz: false, touch: true, prorate: false, grace: false, deposit: false, pin: false, move: false },
    "Release 4.2 (synthetic)": { tz: true, touch: false, prorate: true, grace: true, deposit: true, pin: true, move: false },
    "Reference rules": { tz: true, touch: true, prorate: true, grace: true, deposit: true, pin: true, move: true },
  };

  const wall = (iso) => iso.slice(0, 16).replace("T", " ");
  const t = (iso, rules) => (rules.tz ? Date.parse(iso) : Date.parse(iso.slice(0, 16) + "Z")); // wall clock if offsets are ignored
  const hours = (a, b, rules) => Math.ceil((t(b, rules) - t(a, rules)) / 36e5 - 1e-9);
  const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const r2 = (x) => Math.round(x * 100) / 100;

  // The booking engine under test. Each rule is a behaviour a release can get right or wrong.
  function engine(sc, rules) {
    const x = sc.input;
    if (sc.kind === "book") {
      const s = t(x.start, rules), e = t(x.end, rules);
      const clash = x.existing.find((b) => { const bs = t(b.start, rules), be = t(b.end, rules); return rules.touch ? s < be && bs < e : s <= be && bs <= e; });
      if (clash) return { avail: "reject", charge: 0, deposit: "none", access: "none", note: `clashes with ${clash.id}` };
      return { avail: "accept", charge: hours(x.start, x.end, rules) * TRAILER.rate, deposit: "hold " + TRAILER.deposit, access: `${x.unit} ${wall(x.start)} to ${wall(x.end)}` };
    }
    if (sc.kind === "return") {
      const charge = hours(x.start, x.end, rules) * TRAILER.rate;
      const deposit = x.damage ? `capture ${x.damage}, release ${TRAILER.deposit - x.damage}` : x.via === "staff" || rules.deposit ? "release " + TRAILER.deposit : "hold " + TRAILER.deposit;
      return { avail: "returned", charge, deposit, access: `${x.unit} ${wall(x.start)} to ${wall(rules.pin ? x.checkin : x.end)}` };
    }
    if (sc.kind === "cancel") {
      const price = hours(x.start, x.end, rules) * TRAILER.rate;
      const inGrace = (t(x.cancelAt, rules) - t(x.bookedAt, rules)) / 6e4 <= TRAILER.graceMin;
      const late = t(x.start, rules) - t(x.cancelAt, rules) < 24 * 36e5;
      const fee = rules.grace && inGrace ? 0 : late ? (price * TRAILER.lateFeePct) / 100 : 0;
      return { avail: "cancelled", charge: r2(fee), deposit: (rules.deposit ? "release " : "hold ") + TRAILER.deposit, access: rules.pin ? "none" : `${x.unit} ${wall(x.start)} to ${wall(x.end)}` };
    }
    if (sc.kind === "storageStart") {
      const [y, m, d] = x.moveIn.split("-").map(Number), n = dim(y, m);
      return { avail: "accept", charge: rules.prorate ? r2((x.price * (n - d + 1)) / n) : x.price, deposit: "none", access: `${x.unit} ${x.moveIn} 00:00 to open` };
    }
    if (sc.kind === "storageEnd") return { avail: "ended", charge: 0, deposit: "none", access: `${x.unit} ${x.since} 00:00 to ${rules.pin ? x.endDate + " 23:59" : "open"}` };
    if (sc.kind === "move") {
      const blocked = x.future.find((b) => b.loc === x.from && t(b.start, rules) > t(x.moveAt, rules));
      return rules.move && blocked ? { avail: "reject", charge: 0, deposit: "none", access: "none", note: `${blocked.id} still needs ${x.unit} at ${x.from}` } : { avail: "accept", charge: 0, deposit: "none", access: "none" };
    }
    if (sc.kind === "unitSwap") {
      const [y, m, d] = x.at.slice(0, 10).split("-").map(Number), n = dim(y, m);
      const charge = rules.prorate ? r2(((x.toPrice - x.fromPrice) * (n - d + 1)) / n) : 0;
      return { avail: "accept", charge, deposit: "none", access: `${x.from} ${x.since} 00:00 to ${rules.pin ? wall(x.at) : "open"}; ${x.to} ${wall(x.at)} to open` };
    }
    throw new Error("unknown kind " + sc.kind);
  }
  const runRelease = (rules) => Object.fromEntries(SCEN.map((sc) => [sc.id, engine(sc, rules)]));

  // Scorer: knows nothing about the engine, compares any output with the hand marks.
  const norm = (v) => String(v == null ? "" : v).trim().toLowerCase().replace(/\s+/g, " ");
  const endOf = (acc) => acc.split(";").map((p) => p.trim()).filter((p) => p && p !== "none").map((p) => { const m = p.match(/^(\S+) .* to (.+)$/); return m ? [m[1], m[2] === "open" ? "9999" : m[2]] : [p, "9999"]; });
  function accessKind(exp, got) {
    const E = Object.fromEntries(endOf(norm(exp))), G = Object.fromEntries(endOf(norm(got)));
    for (const u of Object.keys(G)) if (!E[u] || G[u] > E[u]) return "open too long";
    return "locked out early";
  }
  function score(out) {
    const rows = SCEN.map((sc) => {
      const e = sc.expected, o = out[sc.id] || {};
      const f = { avail: norm(o.avail) === norm(e.avail), charge: Math.abs(+o.charge - e.charge) < 0.005, deposit: norm(o.deposit) === norm(e.deposit), access: norm(o.access) === norm(e.access) };
      return { sc, o, f, ok: f.avail && f.charge && f.deposit && f.access, diff: isNaN(+o.charge) ? 0 : r2(+o.charge - e.charge), accessKind: f.access ? null : accessKind(e.access, o.access || "none") };
    });
    const sum = (fn) => rows.reduce((s, r) => s + fn(r), 0);
    return {
      rows, ok: sum((r) => (r.ok ? 1 : 0)), n: rows.length,
      wrongCharges: sum((r) => (r.f.charge ? 0 : 1)), over: r2(sum((r) => (r.diff > 0 ? r.diff : 0))), under: r2(sum((r) => (r.diff < 0 ? -r.diff : 0))),
      accessErrors: sum((r) => (r.f.access ? 0 : 1)), tooLong: sum((r) => (r.accessKind === "open too long" ? 1 : 0)),
      doubleBookings: sum((r) => (norm(r.sc.expected.avail) === "reject" && norm(r.o.avail) === "accept" ? 1 : 0)), falseRejects: sum((r) => (norm(r.sc.expected.avail) === "accept" && norm(r.o.avail) === "reject" ? 1 : 0)),
      deposits: sum((r) => (r.f.deposit ? 0 : 1)),
    };
  }

  // Booking calendar strip in real (UTC) time, so overlaps that wall-clock times hide are visible.
  function strip(sc) {
    const x = sc.input; if (sc.kind !== "book" || !x.existing.length) return "";
    const items = x.existing.map((b) => ({ ...b, c: "#9aa3b8" })).concat([{ id: "request", start: x.start, end: x.end, c: "#2f5bea" }]);
    const T = items.flatMap((b) => [Date.parse(b.start), Date.parse(b.end)]), lo = Math.min(...T), hi = Math.max(...T), W = 420, X = (v) => 10 + ((v - lo) / (hi - lo)) * (W - 20);
    return `<svg viewBox="0 0 ${W} ${items.length * 24 + 22}" width="100%" style="max-width:${W}px;margin-top:6px" role="img" aria-label="Bookings on ${esc(x.unit)} in real time">${items.map((b, i) => `<rect x="${X(Date.parse(b.start))}" y="${4 + i * 24}" width="${Math.max(2, X(Date.parse(b.end)) - X(Date.parse(b.start)))}" height="18" rx="4" fill="${b.c}" fill-opacity=".22" stroke="${b.c}"></rect><text x="${X(Date.parse(b.start)) + 4}" y="${17 + i * 24}" font-size="10.5" fill="#17181c">${esc(b.id)} ${wall(b.start).slice(11)}${b.start.slice(16)} to ${wall(b.end).slice(11)}${b.end.slice(16)}</text>`).join("")}<text x="10" y="${items.length * 24 + 16}" font-size="10" fill="#5d6170">real time, ${new Date(lo).toISOString().slice(11, 16)} to ${new Date(hi).toISOString().slice(11, 16)} UTC</text></svg>`;
  }

  let rules = { ...RELEASES["Release 4.1 (synthetic)"] }, current = "Release 4.1 (synthetic)";
  const $ = (id) => document.getElementById(id);
  const cell = (ok, v) => `<span class="${ok ? "" : "diff-del"}">${esc(v)}</span>`;
  function show(out) {
    const s = score(out), base = current !== "Release 4.1 (synthetic)" ? score(runRelease(RELEASES["Release 4.1 (synthetic)"])) : null;
    const broke = base ? s.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.sc.id) : [];
    $("shf-stats").innerHTML = `<div class="card"><div class="label">Correct outcomes</div><div class="stat">${s.ok}/${s.n}</div><div class="note">Availability, charge, deposit and access all match.${broke.length ? ` <span class="pill bad">newly broken vs 4.1: ${broke.join(", ")}</span>` : ""}</div></div>
      <div class="card"><div class="label">Wrong charges</div><div class="stat" style="color:${s.wrongCharges ? "var(--bad)" : "var(--good)"}">${s.wrongCharges}</div><div class="note">${eur(s.over)} charged too much · ${eur(s.under)} too little · ${s.deposits} deposit${s.deposits === 1 ? "" : "s"} handled wrong</div></div>
      <div class="card"><div class="label">Access errors</div><div class="stat" style="color:${s.accessErrors ? "var(--bad)" : "var(--good)"}">${s.accessErrors}</div><div class="note">${s.tooLong} PIN${s.tooLong === 1 ? "" : "s"} open too long or issued when none should be · ${s.doubleBookings} clash${s.doubleBookings === 1 ? "" : "es"} let through (double booking or unit move) · ${s.falseRejects} good booking${s.falseRejects === 1 ? "" : "s"} refused</div></div>`;
    const tags = {}; s.rows.forEach((r) => r.sc.tags.forEach((tg) => { tags[tg] = tags[tg] || { n: 0, ok: 0 }; tags[tg].n++; if (r.ok) tags[tg].ok++; }));
    $("shf-tags").innerHTML = `<div class="label">Pass rate by trap</div>${Object.entries(tags).map(([k, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(k)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}`;
    $("shf-cases").innerHTML = s.rows.map((r) => `<div class="case ${r.ok ? "pass" : "fail"}"><div class="meta">${r.sc.id} · ${r.sc.tags.map(esc).join(" · ")} ${r.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}${r.accessKind ? ` <span class="pill ${r.accessKind === "open too long" ? "bad" : "warn"}">${r.accessKind}</span>` : ""}</div><b>${esc(r.sc.title)}</b>
      <div class="small mono" style="margin-top:4px">${esc(JSON.stringify(r.sc.input))}</div>${strip(r.sc)}
      <div class="tablewrap" style="margin-top:6px"><table><tr><th></th><th>Availability</th><th>Charge</th><th>Deposit</th><th>Access (PIN window)</th></tr>
      <tr><td class="small">Marked</td><td>${esc(r.sc.expected.avail)}</td><td class="mono">${eur(r.sc.expected.charge)}</td><td>${esc(r.sc.expected.deposit)}</td><td class="small mono">${esc(r.sc.expected.access)}</td></tr>
      <tr><td class="small">This release</td><td>${cell(r.f.avail, r.o.avail)}</td><td class="mono">${cell(r.f.charge, isNaN(+r.o.charge) ? "(none)" : eur(+r.o.charge))}</td><td>${cell(r.f.deposit, r.o.deposit)}</td><td class="small mono">${cell(r.f.access, r.o.access)}</td></tr></table></div>
      ${r.sc.why ? `<div class="note small" style="margin-top:4px">Why this case exists: ${esc(r.sc.why)}</div>` : ""}</div>`).join("");
  }
  function runCurrent() {
    const out = runRelease(rules); show(out);
    $("shf-ta").value = JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { avail: v.avail, charge: v.charge, deposit: v.deposit, access: v.access }])), null, 1);
  }
  function drawControls() {
    $("shf-rel").innerHTML = Object.keys(RELEASES).concat(["Custom"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("shf-rel").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; if (RELEASES[current]) rules = { ...RELEASES[current] }; drawControls(); runCurrent(); }));
    $("shf-rules").innerHTML = RULES.map(([k, l]) => `<label class="small" style="display:flex;gap:6px;align-items:center;margin:3px 0"><input type="checkbox" data-k="${k}"${rules[k] ? " checked" : ""}> ${esc(l)}</label>`).join("");
    $("shf-rules").querySelectorAll("input").forEach((c) => (c.onchange = () => { rules[c.dataset.k] = c.checked; current = "Custom"; drawControls(); runCurrent(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("shf-policy").innerHTML = POLICY.map((p) => `<li>${esc(p)}</li>`).join("");
    drawControls(); runCurrent();
    $("shf-score").onclick = () => { try { const o = JSON.parse($("shf-ta").value); current = "Custom"; drawControls(); $("shf-msg").textContent = "Scored the pasted output."; show(o); } catch (e) { $("shf-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; } };
  });
})();
