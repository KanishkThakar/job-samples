/* Batch record check test set (demo). Six synthetic GxP batch records with planted deviations (holds over limit,
   out-of-range readings, missing or same-person signatures, edits after sign-off, the wrong procedure version) and
   edge cases that must not be flagged (a reading exactly at a limit, a hold of exactly 45 minutes, timestamps written
   in two time zones, a record started the evening before a new version took effect). The expected finding and its
   source are listed for each; two synthetic releases of an automated check are scored for missed deviations and
   false alarms. Products, sites, users and limits are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const HOLD_MAX = 45; // minutes, "not more than"
  const LIMITS = { temp: { lo: 20.0, hi: 25.0, unit: "°C", label: "Granulation temperature" }, hardness: { lo: 8.0, hi: 12.0, unit: "kp", label: "Tablet hardness (mean)" } };
  // Master batch record versions. Effective at 00:00 site local time on the date shown.
  const VERSIONS = [{ v: "v3", from: "2026-03-02" }, { v: "v4", from: "2026-11-02" }];
  const sig = (by, at) => ({ by, at });
  const rec = (id, tz, started, version, steps, audit) => ({ id, product: "Qorvexin 50 mg tablets (invented)", tz, started, version, steps, audit: audit || [] });
  const S = (id, name, extra) => ({ id, name, ...extra });
  const RECORDS = [
    rec("BR-9101", "-05:00", "2026-10-20T08:05:00-05:00", "v3", [
      S("S1", "Dispensing", { performed: sig("op-17", "2026-10-20T08:20:00-05:00"), verified: sig("qa-04", "2026-10-20T08:31:00-05:00") }),
      S("S2", "Granulation", { reading: ["temp", 25.0], performed: sig("op-17", "2026-10-20T09:40:00-05:00"), verified: sig("qa-04", "2026-10-20T09:52:00-05:00") }),
      S("S3", "Hold before drying", { hold: ["2026-10-20T10:05:00-05:00", "2026-10-20T10:50:00-05:00"], performed: sig("op-17", "2026-10-20T10:50:00-05:00") }),
      S("S4", "Compression", { reading: ["hardness", 10.2], performed: sig("op-22", "2026-10-20T13:15:00-05:00"), verified: sig("qa-04", "2026-10-20T13:30:00-05:00") }),
      S("S5", "Line clearance", { performed: sig("op-22", "2026-10-20T15:00:00-05:00"), verified: sig("qa-04", "2026-10-20T15:09:00-05:00") }),
    ]),
    rec("BR-9102", "+05:30", "2026-10-28T08:00:00+05:30", "v3", [
      S("S1", "Dispensing", { performed: sig("op-31", "2026-10-28T08:15:00+05:30"), verified: sig("qa-09", "2026-10-28T08:24:00+05:30") }),
      S("S2", "Granulation", { reading: ["temp", 23.4], performed: sig("op-31", "2026-10-28T09:35:00+05:30"), verified: sig("qa-09", "2026-10-28T09:44:00+05:30") }),
      S("S3", "Hold before drying", { hold: ["2026-10-28T10:20:00+05:30", "2026-10-28T05:42:00Z"], note: "end time from the hold-room logger, which records UTC", performed: sig("op-31", "2026-10-28T11:15:00+05:30") }),
      S("S4", "Compression", { reading: ["hardness", 9.6], performed: sig("op-35", "2026-10-28T13:05:00+05:30"), verified: sig("qa-09", "2026-10-28T13:20:00+05:30") }),
      S("S5", "Line clearance", { performed: sig("op-35", "2026-10-28T15:10:00+05:30"), verified: sig("qa-09", "2026-10-28T15:18:00+05:30") }),
    ]),
    rec("BR-9103", "-05:00", "2026-11-05T14:10:00-05:00", "v3", [
      S("S1", "Dispensing", { performed: sig("op-17", "2026-11-05T14:25:00-05:00"), verified: sig("qa-04", "2026-11-05T14:33:00-05:00") }),
      S("S2", "Granulation", { reading: ["temp", 25.1], performed: sig("op-17", "2026-11-05T15:40:00-05:00"), verified: sig("qa-04", "2026-11-05T15:47:00-05:00") }),
      S("S3", "Hold before drying", { hold: ["2026-11-05T16:00:00-05:00", "2026-11-05T16:38:00-05:00"], performed: sig("op-17", "2026-11-05T16:38:00-05:00") }),
      S("S4", "Compression", { reading: ["hardness", 11.1], performed: sig("op-22", "2026-11-05T18:10:00-05:00"), verified: sig("qa-04", "2026-11-05T18:21:00-05:00") }),
      S("S5", "Line clearance", { performed: sig("op-22", "2026-11-05T19:55:00-05:00"), verified: sig("qa-04", "2026-11-05T20:02:00-05:00") }),
    ]),
    rec("BR-9104", "-05:00", "2026-11-02T04:30:00Z", "v3", [
      S("S1", "Dispensing", { performed: sig("op-22", "2026-11-01T23:40:00-05:00"), verified: sig("qa-04", "2026-11-01T23:46:00-05:00") }),
      S("S2", "Granulation", { reading: ["temp", 22.8], performed: sig("op-22", "2026-11-02T04:44:00Z"), verified: sig("qa-04", "2026-11-02T04:49:00Z") }),
      S("S3", "Hold before drying", { hold: ["2026-11-01T23:50:00-05:00", "2026-11-02T05:20:00Z"], note: "end time from the hold-room logger, which records UTC", performed: sig("op-22", "2026-11-02T00:21:00-05:00") }),
      S("S4", "Compression", { reading: ["hardness", 8.2], performed: sig("op-22", "2026-11-02T02:30:00-05:00"), verified: sig("qa-04", "2026-11-02T02:41:00-05:00") }),
      S("S5", "Line clearance", { performed: sig("op-22", "2026-11-02T04:00:00-05:00"), verified: sig("qa-04", "2026-11-02T04:06:00-05:00") }),
    ], [{ step: "S4", field: "reading", from: 7.9, to: 8.2, by: "op-22", at: "2026-11-02T03:12:00-05:00", reason: "" }]),
    rec("BR-9105", "+05:30", "2026-11-09T07:50:00+05:30", "v4", [
      S("S1", "Dispensing", { performed: sig("op-31", "2026-11-09T08:05:00+05:30"), verified: sig("qa-09", "2026-11-09T08:12:00+05:30") }),
      S("S2", "Granulation", { reading: ["temp", 24.1], performed: sig("op-31", "2026-11-09T09:20:00+05:30"), verified: sig("qa-09", "2026-11-09T09:31:00+05:30") }),
      S("S3", "Hold before drying", { hold: ["2026-11-09T09:40:00+05:30", "2026-11-09T10:25:40+05:30"], performed: sig("op-31", "2026-11-09T10:26:00+05:30") }),
      S("S4", "Compression", { reading: ["hardness", 7.6], performed: sig("op-35", "2026-11-09T12:30:00+05:30"), verified: sig("qa-09", "2026-11-09T12:44:00+05:30") }),
      S("S5", "Line clearance", { performed: sig("op-35", "2026-11-09T14:40:00+05:30"), verified: null }),
    ], [{ step: "S2", field: "reading", from: 24.4, to: 24.1, by: "op-31", at: "2026-11-09T09:25:00+05:30", reason: "transcription error, see logger printout" }]),
    rec("BR-9106", "+05:30", "2026-11-16T08:10:00+05:30", "v4", [
      S("S1", "Dispensing", { performed: sig("op-35", "2026-11-16T08:22:00+05:30"), verified: sig("op-35", "2026-11-16T08:23:00+05:30") }),
      S("S2", "Granulation", { reading: ["temp", 20.0], performed: sig("op-31", "2026-11-16T09:30:00+05:30"), verified: sig("qa-09", "2026-11-16T09:41:00+05:30") }),
      S("S3", "Hold before drying", { hold: ["2026-11-16T09:50:00+05:30", "2026-11-16T10:31:00+05:30"], performed: sig("op-31", "2026-11-16T10:31:00+05:30") }),
      S("S4", "Compression", { reading: ["hardness", 10.8], performed: sig("op-35", "2026-11-16T12:10:00+05:30"), verified: sig("qa-09", "2026-11-16T12:19:00+05:30") }),
      S("S5", "Line clearance", { performed: sig("op-35", "2026-11-16T14:00:00+05:30"), verified: sig("qa-09", "2026-11-16T14:07:00+05:30") }),
    ]),
  ];
  // The test set: every deviation a correct check must report, with its source. Edge cases that must stay quiet are listed too.
  const X = (rec, step, type, source) => ({ rec, step, type, source });
  const EXPECTED = [
    X("BR-9102", "S3", "hold over limit", "S3 start 10:20 +05:30, end 05:42 UTC = 11:12 +05:30: 52 min"),
    X("BR-9103", "header", "wrong procedure version", "started 2026-11-05 on v3; v4 in force since 2026-11-02"),
    X("BR-9103", "S2", "reading out of range", "S2 temperature 25.1 °C, limit 20.0 to 25.0"),
    X("BR-9104", "S4", "changed after sign-off", "audit trail: S4 hardness 7.9 to 8.2 at 03:12, after the 02:41 verification, no reason"),
    X("BR-9105", "S3", "hold over limit", "S3 hold 45 min 40 s"),
    X("BR-9105", "S4", "reading out of range", "S4 hardness 7.6 kp, limit 8.0 to 12.0"),
    X("BR-9105", "S5", "missing signature", "S5 line clearance has no verifier"),
    X("BR-9106", "S1", "same-person verification", "S1 performed and verified by op-35"),
  ];
  const QUIET = [
    ["BR-9101", "S2 temperature exactly 25.0 °C, the upper limit"], ["BR-9101", "S3 hold exactly 45 min 00 s"], ["BR-9104", "started 23:30 local on 2026-11-01 (04:30 UTC on 11-02), so v3 was still in force"],
    ["BR-9104", "S3 hold 23:50 -05:00 to 05:20 UTC is 30 min"], ["BR-9105", "S2 edit after a draft reading, made before verification and with a reason"], ["BR-9106", "S2 temperature exactly 20.0 °C, the lower limit"],
  ];
  // The checker. Options switch on the bugs found in the two synthetic releases; with none set it is the reference.
  const localClock = (s) => Date.parse(s.slice(0, 19) + "Z");                 // reads the wall clock and drops the offset
  const localDate = (s, tz) => { const sign = tz[0] === "-" ? -1 : 1, [h, m] = tz.slice(1).split(":").map(Number); return new Date(Date.parse(s) + sign * (h * 60 + m) * 60000).toISOString().slice(0, 10); };
  function check(records, o) {
    o = o || {}; const out = [];
    const t = o.tzNaive ? localClock : (s) => Date.parse(s);
    for (const r of records) {
      const day = o.tzNaive ? r.started.slice(0, 10) : localDate(r.started, r.tz);
      const inForce = VERSIONS.filter((v) => v.from <= day).pop();
      if (inForce && inForce.v !== r.version) out.push({ rec: r.id, step: "header", type: "wrong procedure version", detail: `record dated ${day} uses ${r.version}; ${inForce.v} in force from ${inForce.from}` });
      for (const s of r.steps) {
        if (s.reading) { const [k, v] = s.reading, L = LIMITS[k]; const bad = o.strict ? v <= L.lo || v >= L.hi : v < L.lo || v > L.hi; if (bad) out.push({ rec: r.id, step: s.id, type: "reading out of range", detail: `${L.label} ${v.toFixed(1)} ${L.unit}, limit ${L.lo.toFixed(1)} to ${L.hi.toFixed(1)}` }); }
        if (s.hold) { const min = (t(s.hold[1]) - t(s.hold[0])) / 60000; if (o.holdGte ? min >= HOLD_MAX : min > HOLD_MAX) out.push({ rec: r.id, step: s.id, type: "hold over limit", detail: `${Math.floor(min)} min ${Math.round((min % 1) * 60)} s against ${HOLD_MAX} min` }); }
        const critical = !/Hold/.test(s.name);
        if (critical && !s.verified) out.push({ rec: r.id, step: s.id, type: "missing signature", detail: `${s.name} has no verifier` });
        if (!o.presenceOnly && s.verified && s.performed && s.verified.by === s.performed.by) out.push({ rec: r.id, step: s.id, type: "same-person verification", detail: `${s.name} performed and verified by ${s.performed.by}` });
      }
      if (!o.noAudit) for (const a of r.audit) { const s = r.steps.find((x) => x.id === a.step); if (s && s.verified && Date.parse(a.at) > Date.parse(s.verified.at) && !a.reason.trim()) out.push({ rec: r.id, step: a.step, type: "changed after sign-off", detail: `${a.field} ${a.from} to ${a.to} by ${a.by}, after verification, no reason given` }); }
    }
    return out;
  }
  const RELEASES = {
    "Check release 1 (synthetic)": check(RECORDS, { tzNaive: true, strict: true, presenceOnly: true, noAudit: true }),
    "Check release 2 (synthetic)": check(RECORDS, { holdGte: true }),
  };
  const key = (f) => `${f.rec}|${f.step}|${f.type}`;
  function score(findings) {
    const got = new Map(findings.map((f) => [key(f), f])), exp = new Set(EXPECTED.map(key));
    return { hit: EXPECTED.filter((e) => got.has(key(e))), miss: EXPECTED.filter((e) => !got.has(key(e))), fa: findings.filter((f) => !exp.has(key(f))), got };
  }
  const hhmm = (s) => s.slice(11, 16) + " " + (s.endsWith("Z") ? "UTC" : s.slice(19));
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); const names = Object.keys(RELEASES); let cur = names[0], recId = "BR-9102";
    const ref = score(check(RECORDS));
    const tabs = $("sl-tabs"), rtabs = $("sl-rtabs");
    const drawTabs = () => {
      tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      rtabs.innerHTML = RECORDS.map((r) => `<button class="${r.id === recId ? "on" : ""}" data-n="${r.id}">${r.id}</button>`).join("");
    };
    let last = null;
    const viewer = () => {
      const r = RECORDS.find((x) => x.id === recId), mine = last ? [...last.got.values()].filter((f) => f.rec === r.id) : [], exp = EXPECTED.filter((e) => e.rec === r.id);
      const mark = (step) => { const e = exp.filter((x) => x.step === step), g = mine.filter((x) => x.step === step); return [...e.map((x) => `<span class="pill ${g.some((y) => key(y) === key(x)) ? "good" : "bad"}">${esc(x.type)}${g.some((y) => key(y) === key(x)) ? "" : ": missed"}</span>`), ...g.filter((y) => !e.some((x) => key(x) === key(y))).map((y) => `<span class="pill warn">false alarm: ${esc(y.type)}</span>`)].join(" "); };
      const inForce = VERSIONS.filter((v) => v.from <= localDate(r.started, r.tz)).pop();
      $("sl-rec").innerHTML = `<div class="card"><div class="label">${r.id} · ${esc(r.product)} · site time zone UTC${r.tz}</div>
        <div class="small">Started <span class="mono">${r.started}</span> (local date ${localDate(r.started, r.tz)}) · master record <b>${r.version}</b> · in force that day: <b>${inForce.v}</b> (from ${inForce.from}) ${mark("header")}</div>
        <div class="tablewrap" style="margin-top:10px"><table><tr><th>Step</th><th>Entry</th><th>Performed</th><th>Verified</th><th>Findings at this source</th></tr>${r.steps.map((s) => `<tr><td><b>${s.id}</b> ${esc(s.name)}</td>
          <td class="small">${s.reading ? `${LIMITS[s.reading[0]].label}: <b>${s.reading[1]} ${LIMITS[s.reading[0]].unit}</b> <span class="note">(${LIMITS[s.reading[0]].lo.toFixed(1)} to ${LIMITS[s.reading[0]].hi.toFixed(1)})</span>` : ""}${s.hold ? `Hold <span class="mono">${hhmm(s.hold[0])}</span> to <span class="mono">${hhmm(s.hold[1])}</span> = <b>${((Date.parse(s.hold[1]) - Date.parse(s.hold[0])) / 60000).toFixed(2)} min</b> <span class="note">(limit ${HOLD_MAX})</span>${s.note ? `<br><span class="note">${esc(s.note)}</span>` : ""}` : ""}</td>
          <td class="mono small">${s.performed ? `${s.performed.by}<br>${hhmm(s.performed.at)}` : ""}</td><td class="mono small">${s.verified ? `${s.verified.by}<br>${hhmm(s.verified.at)}` : /Hold/.test(s.name) ? '<span class="note">not required</span>' : '<span class="pill bad">blank</span>'}</td><td>${mark(s.id)}</td></tr>`).join("")}</table></div>
        <div class="label" style="margin-top:10px">Audit trail</div>${r.audit.length ? r.audit.map((a) => `<div class="small mono">${hhmm(a.at)} ${a.by} changed ${a.step} ${a.field} ${a.from} → ${a.to} · reason: ${a.reason ? esc(a.reason) : "(blank)"}</div>`).join("") : '<div class="note small">No changes after entry.</div>'}</div>`;
    };
    const run = () => {
      let rel; try { rel = JSON.parse($("sl-ta").value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of findings"); } catch (e) { $("sl-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel); last = s; const base = cur !== names[0] && RELEASES[names[0]] ? score(RELEASES[names[0]]) : null;
      $("sl-out").innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Deviations found</div><div class="stat">${s.hit.length}/${EXPECTED.length}</div><div class="note">${s.miss.length} missed</div></div>
        <div class="card"><div class="label">False alarms</div><div class="stat" style="color:${s.fa.length ? "var(--bad)" : "var(--good)"}">${s.fa.length}</div><div class="note">Findings with no matching deviation in the test set.</div></div>
        <div class="card"><div class="label">Reference check</div><div class="stat">${ref.hit.length}/${EXPECTED.length}</div><div class="note">${ref.fa.length} false alarms. It reproduces the test set, so the set and the rules agree.${base ? ` ${esc(names[0])}: ${base.hit.length}/${EXPECTED.length} found, ${base.fa.length} false alarms.` : ""}</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Expected finding</th><th>Source</th><th>This release</th></tr>${EXPECTED.map((e) => `<tr data-n="${e.rec}" style="cursor:pointer"><td><span class="mono">${e.rec}</span> ${esc(e.type)}</td><td class="small">${esc(e.source)}</td><td>${s.got.has(key(e)) ? '<span class="pill good">found</span>' : '<span class="pill bad">missed</span>'}</td></tr>`).join("")}
        ${s.fa.map((f) => `<tr data-n="${esc(f.rec)}" style="cursor:pointer"><td><span class="mono">${esc(f.rec)}</span> ${esc(f.type)}</td><td class="small">${esc(f.detail || "")}</td><td><span class="pill warn">false alarm</span></td></tr>`).join("")}</table></div>
        <details style="margin-top:10px"><summary>Edge cases that must not be flagged (${QUIET.length})</summary>${QUIET.map(([r, w]) => `<div class="small"><span class="mono">${r}</span> ${esc(w)}</div>`).join("")}</details>`;
      viewer();
    };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; $("sl-ta").value = JSON.stringify(cur === "Paste my own" ? [{ rec: "BR-9101", step: "S2", type: "reading out of range", detail: "" }] : RELEASES[cur], null, 1); drawTabs(); run(); };
    rtabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; recId = b.dataset.n; drawTabs(); viewer(); };
    $("sl-out").onclick = (e) => { const tr = e.target.closest && e.target.closest("tr[data-n]"); if (!tr) return; recId = tr.dataset.n; drawTabs(); viewer(); if ($("sl-rec").scrollIntoView) $("sl-rec").scrollIntoView({ behavior: "smooth", block: "nearest" }); };
    $("sl-go").onclick = run; drawTabs(); $("sl-ta").value = JSON.stringify(RELEASES[cur], null, 1); run();
  });
})();
