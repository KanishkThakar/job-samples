/* Emergency release logic test set (demo). One invented owner with four private letters, three trusted contacts
   (any 2 of 3 confirm) and a 24-hour safety delay with 1-tap cancel. Eleven synthetic timelines of reports,
   confirmations, cancels, contact changes, offline periods and missed check-ins, each marked by hand with which
   letters a correct flow releases, to whom and when. Each release build is a set of behaviours run through every
   timeline and scored for early, late, wrong-recipient, duplicate and should-have-stayed-private releases.
   All people, addresses and timelines are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const H = 3600000, M = 60000;
  const DELAY_H = 24, WINDOW_H = 72, QUORUM = 2;
  const T = (s) => Date.parse(s + "Z");
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const p2 = (n) => String(n).padStart(2, "0");
  function fmtT(ms) {
    if (ms == null) return "none";
    const d = new Date(ms);
    const sec = d.getUTCSeconds() ? ":" + p2(d.getUTCSeconds()) : "";
    return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}${sec} UTC`;
  }
  function fmtDur(ms) {
    let s = Math.round(Math.abs(ms) / 1000); const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60); s -= m * 60;
    return [h ? h + " h" : "", m ? m + " min" : "", s ? s + " s" : ""].filter(Boolean).join(" ") || "0 s";
  }

  // Invented vault. Letters go to direct recipients, or to children through another adult.
  const PEOPLE = { tamsin: "Tamsin Ferrow (partner)", oren: "Oren Ferrow (brother)", pip: "Pip (son)", juno: "Juno (daughter)" };
  const EMAIL = { tamsin: "tamsin.f@example.com", oren: "oren.f@example.com", pip: "pip.f@example.com", juno: "juno.f@example.com" };
  const LETTERS = [
    { id: "L1", title: "Where everything is", to: ["tamsin"] },
    { id: "L2", title: "Who to call", to: ["tamsin", "oren"] },
    { id: "L3", title: "What I want you both to know", forKids: ["pip", "juno"], via: "tamsin" },
    { id: "L4", title: "Pet care details", to: ["oren"] }];
  const CONTACTS = { ada: "Ada Quill", bram: "Bram Ostley", cass: "Cass Wenlow", dara: "Dara Penhal", checkin: "missed check-in" };

  // Timelines. Events: report, confirm, cancel (owner), replace (owner swaps a trusted contact), via (owner changes
  // who delivers the children's letter), offline (owner's phone offline from..to), missed (wellness check-in missed).
  // expect: hand-marked releases [letter, recipient key, via key or "", time] or [] for none.
  const TL = [
    { id: "T1", title: "Plain emergency, two confirmations", trap: "plain",
      ev: [["2026-12-03T08:00:00", "report", "ada"], ["2026-12-03T10:30:00", "confirm", "bram"]], rel: "2026-12-04T10:30:00" },
    { id: "T2", title: "Two contacts confirm within seconds", trap: "near-simultaneous",
      ev: [["2026-12-07T14:00:00", "report", "ada"], ["2026-12-07T14:00:04", "confirm", "bram"], ["2026-12-07T14:00:06", "confirm", "cass"]], rel: "2026-12-08T14:00:04" },
    { id: "T3", title: "One contact taps confirm twice", trap: "same contact twice",
      ev: [["2026-12-09T09:00:00", "report", "ada"], ["2026-12-09T09:00:02", "confirm", "ada"]], rel: null },
    { id: "T4", title: "Cancel with 30 seconds of the delay left", trap: "last-minute cancel",
      ev: [["2026-12-10T18:00:00", "report", "ada"], ["2026-12-10T18:20:00", "confirm", "cass"], ["2026-12-11T18:19:30", "cancel", "owner"]], rel: null },
    { id: "T5", title: "Report filed again after a cancel", trap: "repeat report",
      ev: [["2026-12-14T07:00:00", "report", "ada"], ["2026-12-14T07:05:00", "confirm", "bram"], ["2026-12-14T21:00:00", "cancel", "owner"], ["2026-12-16T09:00:00", "report", "ada"]], rel: null },
    { id: "T6", title: "Contact replaced while a report is pending", trap: "contact change",
      ev: [["2026-12-18T11:00:00", "report", "ada"], ["2026-12-18T11:30:00", "confirm", "bram"], ["2026-12-18T12:00:00", "replace", "bram", "dara"], ["2026-12-18T16:45:00", "confirm", "dara"]], rel: "2026-12-19T16:45:00" },
    { id: "T7", title: "Owner's phone offline when the delay ends", trap: "offline device",
      ev: [["2026-12-20T22:00:00", "report", "ada"], ["2026-12-20T23:10:00", "confirm", "cass"], ["2026-12-21T06:00:00", "offline", "owner", "2026-12-23T08:15:00"]], rel: "2026-12-21T23:10:00" },
    { id: "T8", title: "Second confirmation 1 minute after the window", trap: "confirmation window",
      ev: [["2026-12-26T09:00:00", "report", "ada"], ["2026-12-29T09:01:00", "confirm", "bram"]], rel: null },
    { id: "T9", title: "Delay runs over the new year", trap: "plain",
      ev: [["2026-12-31T03:30:00", "report", "bram"], ["2026-12-31T06:45:00", "confirm", "cass"]], rel: "2027-01-01T06:45:00" },
    { id: "T10", title: "Missed check-ins, then one report", trap: "missed check-in",
      ev: [["2027-01-01T12:00:00", "missed", "checkin"], ["2027-01-08T12:00:00", "missed", "checkin"], ["2027-01-09T10:00:00", "report", "ada"]], rel: null },
    { id: "T11", title: "Children's letter rerouted while pending", trap: "recipient change",
      ev: [["2027-01-04T08:00:00", "report", "ada"], ["2027-01-04T08:40:00", "confirm", "cass"], ["2027-01-04T12:00:00", "via", "L3", "oren"]], rel: "2027-01-05T08:40:00", via: "oren" }];

  // Hand-marked expected releases, written out per timeline.
  function handExpect(tl) {
    if (!tl.rel) return [];
    const at = T(tl.rel), v = tl.via || "tamsin";
    return [["L1", "tamsin", "", at], ["L2", "tamsin", "", at], ["L2", "oren", "", at], ["L3", v, "pip, juno", at], ["L4", "oren", "", at]];
  }

  const OPTIONS = {
    dedupe: [["distinct", "count each contact once"], ["taps", "count every tap"]],
    cancel: [["until-end", "cancel works until the delay ends"], ["final-hour-locked", "cancel ignored in the final hour"]],
    replace: [["recount", "recount when a contact is removed"], ["keep", "keep a removed contact's confirmation"]],
    offline: [["server", "release on time, phone or not"], ["wait-device", "wait for the owner's phone to come online"]],
    after: [["fresh", "a new report starts from zero"], ["carry", "carry confirmations over a cancel"]],
    window: [["72h", "confirmations must arrive within 72 h of the report"], ["none", "no confirmation window"]],
    timers: [["one", "one delay timer per report"], ["per-confirm", "a timer for every confirmation past the quorum"]],
    checkin: [["ignore", "a missed check-in never counts"], ["counts", "a missed check-in counts as a confirmation"]],
    route: [["at-release", "use delivery settings at release time"], ["at-report", "use delivery settings from report time"]] };
  const LABEL = { dedupe: "Repeat taps", cancel: "1-tap cancel", replace: "Contact removed", offline: "Owner's phone offline", after: "After a cancel",
    window: "Confirmation window", timers: "Delay timers", checkin: "Wellness check-in", route: "Children's letter routing" };
  const CORRECT = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, OPTIONS[k][0][0]]));
  const BUILDS = {
    "Build A": Object.assign({}, CORRECT, { dedupe: "taps", cancel: "final-hour-locked", replace: "keep", offline: "wait-device" }),
    "Build B": Object.assign({}, CORRECT, { after: "carry", route: "at-report" }) };

  // Release engine driven by a behaviour set.
  function run(tl, f) {
    const contacts = new Set(["ada", "bram", "cass"]);
    let via = { L3: "tamsin" }, viaAtReport = null;
    let cs = null, lastCancelled = null; const offline = []; const out = [];
    const count = () => {
      const list = cs.taps.filter(([c]) => f.replace === "keep" || c === "checkin" || contacts.has(c));
      return f.dedupe === "distinct" ? new Set(list.map(([c]) => c)).size : list.length;
    };
    const release = (at, settings) => {
      let when = at;
      if (f.offline === "wait-device") offline.forEach(([a, b]) => { if (at >= a && at < b) when = b; });
      LETTERS.forEach((L) => {
        if (L.forKids) out.push([L.id, settings.L3, L.forKids.join(", "), when]);
        else L.to.forEach((r) => out.push([L.id, r, "", when]));
      });
    };
    const flushUpTo = (t) => {
      if (!cs) return;
      if (!cs.ends.length && f.window === "72h" && t > cs.reportAt + WINDOW_H * H) { cs = null; return; }
      if (cs.ends.length && cs.ends[0] <= t) { cs.ends.forEach((e) => release(e, f.route === "at-report" ? viaAtReport : via)); cs = null; }
    };
    const add = (who, t) => {
      if (who !== "checkin" && !contacts.has(who)) return;
      cs.taps.push([who, t]);
      const n = count();
      if (n >= QUORUM && (!cs.ends.length || f.timers === "per-confirm")) cs.ends.push(t + DELAY_H * H);
    };
    const pendingMissed = [];
    tl.ev.forEach(([ts, kind, a, b]) => {
      const t = T(ts); flushUpTo(t);
      if (kind === "report") {
        if (cs) { add(a, t); return; }
        cs = { reportAt: t, taps: [], ends: [] }; viaAtReport = Object.assign({}, via);
        if (f.after === "carry" && lastCancelled) lastCancelled.forEach((x) => cs.taps.push(x));
        if (f.checkin === "counts") pendingMissed.forEach((x) => cs.taps.push(x));
        add(a, t);
      } else if (kind === "confirm") { if (cs) add(a, t); }
      else if (kind === "cancel") {
        if (!cs) return;
        const end = cs.ends[0];
        if (end != null && f.cancel === "final-hour-locked" && end - t < H) return;
        lastCancelled = cs.taps.slice(); cs = null;
      } else if (kind === "replace") {
        contacts.delete(a); contacts.add(b);
        if (cs && cs.ends.length && count() < QUORUM) cs.ends = [];
      } else if (kind === "via") via = Object.assign({}, via, { [a]: b });
      else if (kind === "offline") offline.push([t, T(b)]);
      else if (kind === "missed") { if (f.checkin === "counts") pendingMissed.push(["checkin", t]); }
    });
    flushUpTo(Infinity);
    return out;
  }

  // Compare a build's releases with the hand marks.
  function score(tl, got) {
    const exp = handExpect(tl); const issues = [];
    if (!exp.length) { if (got.length) issues.push(["bad", `released ${got.length} letter copies that should have stayed private (first at ${fmtT(got[0][3])})`]); return issues; }
    if (!got.length) { issues.push(["bad", "held every letter that should have gone out"]); return issues; }
    const seen = {};
    got.forEach((g) => { const k = g[0] + "|" + g[1]; seen[k] = (seen[k] || 0) + 1; });
    exp.forEach((e) => {
      const k = e[0] + "|" + e[1]; const hit = got.find((g) => g[0] === e[0] && g[1] === e[1]);
      if (!hit) { const alt = got.find((g) => g[0] === e[0]); issues.push(["bad", alt ? `${e[0]} went to ${PEOPLE[alt[1]]}, not ${PEOPLE[e[1]]}` : `${e[0]} for ${PEOPLE[e[1]]} never went out`]); return; }
      if (hit[3] < e[3]) issues.push(["bad", `${e[0]} to ${PEOPLE[e[1]]} went out ${fmtDur(e[3] - hit[3])} early`]);
      if (hit[3] > e[3]) issues.push(["warn", `${e[0]} to ${PEOPLE[e[1]]} went out ${fmtDur(hit[3] - e[3])} late`]);
      if (seen[k] > 1) issues.push(["warn", `${e[0]} to ${PEOPLE[e[1]]} sent ${seen[k]} times`]);
    });
    return issues;
  }
  function kindOf(tl, got, issues) {
    if (!issues.length) return "pass";
    const txt = issues.map((i) => i[1]).join(" ");
    if (/stayed private/.test(txt)) return "should stay private";
    if (/ went to /.test(txt)) return "wrong recipient";
    if (/early/.test(txt)) return "early";
    if (/late/.test(txt)) return "late";
    if (/times/.test(txt)) return "duplicate";
    return "held";
  }
  function evaluate(f) { return TL.map((tl) => { const got = run(tl, f); const issues = score(tl, got); return { tl, got, issues, kind: kindOf(tl, got, issues) }; }); }

  let ver = "Build A"; let onlyBad = false; const custom = Object.assign({}, CORRECT);
  function flags() { return ver === "Custom" ? custom : BUILDS[ver]; }

  function strip(tl, got) {
    const ts = tl.ev.map((e) => T(e[0])); const exp = handExpect(tl);
    exp.concat(got).forEach((g) => ts.push(g[3])); tl.ev.forEach((e) => { if (e[1] === "offline") ts.push(T(e[3])); });
    const lo = Math.min(...ts), hi = Math.max(...ts), W = 560, pad = 14, x = (t) => pad + (hi === lo ? 0 : (t - lo) / (hi - lo)) * (W - 2 * pad);
    let s = `<svg viewBox="0 0 ${W} 54" width="100%" role="img" aria-label="Timeline ${tl.id}"><line x1="${pad}" y1="26" x2="${W - pad}" y2="26" stroke="#c8c6bd"/>`;
    tl.ev.forEach((e) => {
      const c = { report: "#b5651d", confirm: "#2f6fb3", cancel: "#7a7a7a", replace: "#8a4fb0", via: "#8a4fb0", offline: "#999", missed: "#bbb" }[e[1]];
      if (e[1] === "offline") s += `<rect x="${x(T(e[0]))}" y="20" width="${Math.max(2, x(T(e[3])) - x(T(e[0])))}" height="12" fill="#e4e2da"/>`;
      s += `<circle cx="${x(T(e[0]))}" cy="26" r="5" fill="${c}"/>`;
    });
    if (exp.length) s += `<line x1="${x(exp[0][3])}" y1="8" x2="${x(exp[0][3])}" y2="44" stroke="#1f8a4c" stroke-width="2"/><text x="${Math.min(x(exp[0][3]) + 4, W - 70)}" y="12" font-size="10" fill="#1f8a4c">correct release</text>`;
    [...new Set(got.map((g) => g[3]))].forEach((t) => { s += `<path d="M${x(t) - 5} 50 L${x(t) + 5} 50 L${x(t)} 42 Z" fill="#c0392b"/>`; });
    return s + "</svg>";
  }
  function evText(e) {
    const who = CONTACTS[e[2]] || e[2];
    if (e[1] === "report") return `${who} reports an emergency`;
    if (e[1] === "confirm") return `${who} confirms`;
    if (e[1] === "cancel") return "Owner taps cancel";
    if (e[1] === "replace") return `Owner replaces ${CONTACTS[e[2]]} with ${CONTACTS[e[3]]} as a trusted contact`;
    if (e[1] === "via") return `Owner changes ${e[2]} to be delivered through ${PEOPLE[e[3]]}`;
    if (e[1] === "offline") return `Owner's phone goes offline until ${fmtT(T(e[3]))}`;
    return "Wellness check-in missed";
  }
  function render() {
    $("ifz-tabs").innerHTML = Object.keys(BUILDS).concat("Custom").map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ifz-custom").style.display = ver === "Custom" ? "" : "none";
    const R = evaluate(flags()), base = evaluate(BUILDS["Build A"]);
    const pass = R.filter((r) => r.kind === "pass").length;
    const n = (k) => R.filter((r) => r.kind === k).length;
    $("ifz-stats").innerHTML = [["Timelines right", `${pass}<small> / ${R.length}</small>`], ["Should have stayed private", n("should stay private")],
      ["Early or late", n("early") + n("late")], ["Wrong recipient or duplicate", n("wrong recipient") + n("duplicate")]]
      .map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const changed = ver === "Build A" ? [] : R.filter((r, i) => (r.kind === "pass") !== (base[i].kind === "pass"));
    $("ifz-reg").innerHTML = ver === "Build A" ? "Build A is the baseline. Pick another build to see what it fixes and what it breaks." :
      changed.length ? `Compared with Build A: fixes ${changed.filter((r) => r.kind === "pass").map((r) => r.tl.id).join(", ") || "none"}; breaks ${changed.filter((r) => r.kind !== "pass").map((r) => r.tl.id).join(", ") || "none"}.` : "Same results as Build A.";
    $("ifz-list").innerHTML = R.filter((r) => !onlyBad || r.kind !== "pass").map((r) => {
      const exp = handExpect(r.tl);
      const pill = r.kind === "pass" ? '<span class="pill good">right</span>' : `<span class="pill bad">${r.kind}</span>`;
      const rows = (list) => list.length ? `<table class="small"><tr><th>Letter</th><th>To</th><th>When</th></tr>${list.map((g) => `<tr><td>${g[0]}</td><td>${esc(PEOPLE[g[1]])}${g[2] ? " for " + esc(g[2]) : ""}<div class="mono small">${EMAIL[g[1]]}</div></td><td>${fmtT(g[3])}</td></tr>`).join("")}</table>` : '<p class="small">none (every letter stays private)</p>';
      return `<div class="case ${r.kind === "pass" ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${r.tl.id} · ${esc(r.tl.title)}</b><span><span class="pill info">${r.tl.trap}</span> ${pill}</span></div>
        ${strip(r.tl, r.got)}
        <ul class="small" style="margin:4px 0;padding-left:18px">${r.tl.ev.map((e) => `<li><span class="mono">${fmtT(T(e[0]))}</span> ${esc(evText(e))}</li>`).join("")}</ul>
        ${r.issues.length ? `<ul class="small" style="margin:4px 0;padding-left:18px">${r.issues.map((i) => `<li><span class="pill ${i[0]}">${i[0] === "bad" ? "wrong" : "check"}</span> ${esc(i[1])}</li>`).join("")}</ul>` : ""}
        <div class="grid2" style="margin-top:6px"><div><div class="label">Hand-marked correct releases</div>${rows(exp)}</div><div><div class="label">What ${esc(ver)} released</div>${rows(r.got)}</div></div></div>`;
    }).join("") || '<p class="note">Every timeline is right for this build.</p>';
  }
  function renderStatic() {
    $("ifz-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ifz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ifz-vault").innerHTML = `<div class="label">Invented vault</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${LETTERS.map((L) => `<li>${L.id} ‘${esc(L.title)}’: ${L.forKids ? "for " + L.forKids.map((k) => PEOPLE[k]).join(" and ") + ", delivered through " + PEOPLE[L.via] : "for " + L.to.map((k) => PEOPLE[k]).join(" and ")}</li>`).join("")}</ul>`;
    $("ifz-rules").innerHTML = `<div class="label">Release rules in this model</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Trusted contacts: ${["ada", "bram", "cass"].map((c) => CONTACTS[c]).join(", ")}; any ${QUORUM} distinct contacts confirm (a report counts as its sender's confirmation).</li>
      <li>The ${DELAY_H}-hour safety delay starts at the confirmation that reaches the quorum; letters go out the moment it ends.</li>
      <li>The owner's cancel works at any time before the delay ends and closes the report; a later report starts from zero.</li>
      <li>Confirmations must arrive within ${WINDOW_H} hours of the report (an invented setting); removed contacts no longer count.</li>
      <li>A missed wellness check-in never releases anything; delivery runs on the service, not the owner's phone.</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ifz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ifz-filter").onchange = () => { onlyBad = $("ifz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ifz-c-" + k).onchange = () => { custom[k] = $("ifz-c-" + k).value; render(); }));
    render();
  });
})();
