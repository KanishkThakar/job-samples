/* Muster and positioning data checks (demo). Six synthetic drills on an invented five-deck vessel with 18 crew: tag
   readings (deck, roughly every 10 s) and muster station scans. A checker flags tag gaps, people counted twice,
   people missing at the deadline, readings that jump between decks and alarms raised late, and writes a per-drill
   report. Problems were seeded on purpose, so the checker is scored against them. Crew ids, roles, the vessel and the
   log format are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DECKS = { 1: "Deck 1 engine room", 2: "Deck 2 cabins aft", 3: "Deck 3 main deck", 4: "Deck 4 cabins fwd", 5: "Deck 5 bridge" };
  const ROLES = ["Master", "Chief officer", "Second officer", "Chief engineer", "Second engineer", "Electrician", "Oiler", "Oiler", "Bosun", "AB", "AB", "AB", "Cook", "Steward", "Deck cadet", "Engine cadet", "Crane operator", "Medic"];
  const HOME = [5, 5, 4, 1, 1, 1, 1, 1, 3, 3, 3, 2, 2, 4, 3, 1, 3, 4];
  const CREW = ROLES.map((role, i) => ({ id: `C-${901 + i}`, role, home: HOME[i], station: i % 2 ? "MS-B stbd" : "MS-A port" }));
  const mmss = (t) => `${t < 0 ? "-" : ""}${Math.floor(Math.abs(t) / 60)}:${String(Math.round(Math.abs(t) % 60)).padStart(2, "0")}`;

  // A drill: trigger at t=0, alarm, then everyone walks deck by deck to deck 3 and scans at their station.
  function makeDrill(id, title, seed, o) {
    const r = rng(seed), alarm = o.alarm || Math.round(8 + 12 * r()), reads = [], scans = [];
    for (const c of CREW) {
      const go = alarm + 15 + 45 * r(); let t = go, deck = c.home; const path = [[0, deck]];
      while (deck !== 3) { t += 25 + 20 * r(); deck += deck > 3 ? -1 : 1; path.push([t, deck]); }
      let arrive = t + 20 + 20 * r(); if (o.slow && o.slow[0] === c.id) arrive = alarm + o.slow[1];
      const missing = o.missing && o.missing[0] === c.id;
      const end = missing ? alarm + 600 : arrive + 30;
      const deckAt = (x) => (missing ? Math.min(c.home, path[0][1]) : path.filter((p) => p[0] <= x).pop()[1]);
      for (let x = 10 * r(); x < end; x += 10) {
        const tt = Math.round(x + 2 * r());
        if (r() < 0.06) continue;                                                     // ordinary missed reading
        if (o.gap && o.gap[0] === c.id && tt >= alarm + o.gap[1] && tt < alarm + o.gap[1] + o.gap[2]) continue;
        let d = deckAt(tt); if (o.jump && o.jump[0] === c.id && Math.abs(tt - (alarm + o.jump[1])) < 5) d = o.jump[2];
        reads.push({ t: tt, tag: c.id, deck: d });
      }
      if (!missing) scans.push({ t: Math.round(arrive + 3), tag: c.id, station: c.station });
      if (o.twice && o.twice[0] === c.id) scans.push({ t: Math.round(arrive + 3 + o.twice[1]), tag: c.id, station: c.station.startsWith("MS-A") ? "MS-B stbd" : "MS-A port" });
    }
    reads.sort((a, b) => a.t - b.t || (a.tag < b.tag ? -1 : 1)); scans.sort((a, b) => a.t - b.t);
    return { id, title, trigger: o.trigger || "Drill ordered from the bridge", alarm, reads, scans, seeded: o.seeded };
  }
  const DRILLS = [
    makeDrill("DR-01", "Fire drill, no problems seeded", 21, { seeded: [] }),
    makeDrill("DR-02", "Engine room tag silent behind a bulkhead", 22, { seeded: ["gap"], gap: ["C-907", 40, 120] }),
    makeDrill("DR-03", "One crew member scanned at both stations, one never scans", 23, { seeded: ["twice", "missing"], twice: ["C-912", 40], missing: ["C-913"] }),
    makeDrill("DR-04", "Man-overboard drill with a slow alarm and a reflected reading", 24, { seeded: ["jump", "late"], trigger: "Man-overboard button on the bridge", alarm: 95, jump: ["C-916", 50, 5] }),
    makeDrill("DR-05", "Abandon-ship drill with several problems", 25, { seeded: ["gap", "missing", "twice"], gap: ["C-904", 30, 90], missing: ["C-906"], twice: ["C-910", 25] }),
    makeDrill("DR-06", "Close to every limit, should pass", 26, { seeded: [], alarm: 27, gap: ["C-905", 30, 40], slow: ["C-916", 285] }),
  ];

  // ---- Checker (reads only the logs, never the seeding options) ----
  function check(d, th) {
    const res = {}, counted = {}, firstScan = {};
    for (const s of d.scans) { (counted[s.tag] = counted[s.tag] || new Set()).add(s.station); if (firstScan[s.tag] === undefined) firstScan[s.tag] = s.t; }
    const gaps = [], jumps = [];
    for (const c of CREW) {
      const rr = d.reads.filter((x) => x.tag === c.id), stop = firstScan[c.id] !== undefined ? firstScan[c.id] : d.alarm + th.deadline;
      // Gaps: a station scan also proves where the person was, so it closes a gap.
      const seq = rr.filter((x) => x.t < stop).concat([{ t: stop, deck: 3, end: true }]);
      for (let i = 1; i < seq.length; i++) { const a = seq[i - 1], b = seq[i]; if (b.t > d.alarm && b.t - a.t > th.gap) gaps.push({ tag: c.id, a: a.t, b: b.t, deck: a.deck, scan: b.end && firstScan[c.id] !== undefined }); }
      for (let i = 1; i < rr.length; i++) {
        const a = rr[i - 1], b = rr[i], n = rr[i + 1];
        if (Math.abs(b.deck - a.deck) >= 2 && b.t - a.t < th.jump) {
          if (n && Math.abs(n.deck - b.deck) >= 2 && n.t - a.t < 2 * th.jump) { jumps.push({ tag: c.id, t: b.t, path: [a.deck, b.deck, n.deck], dt: n.t - a.t }); i++; }
          else jumps.push({ tag: c.id, t: b.t, path: [a.deck, b.deck], dt: b.t - a.t });
        }
      }
    }
    const who = (id) => `${id} (${CREW.find((c) => c.id === id).role})`;
    res.gap = { flag: gaps.length > 0, items: gaps.map((g) => `${who(g.tag)}: tag silent ${g.b - g.a} s after a reading on ${DECKS[g.deck]}, ${mmss(g.a - d.alarm)} to ${mmss(g.b - d.alarm)} after the alarm${g.scan ? " (next sign: the station scan)" : ""}`) };
    const twice = Object.entries(counted).filter(([, s]) => s.size > 1);
    res.twice = { flag: twice.length > 0, items: twice.map(([tag]) => `${who(tag)}: scanned at ${d.scans.filter((s) => s.tag === tag).map((s) => `${s.station} at ${mmss(s.t - d.alarm)}`).join(" and ")}`) };
    const late = CREW.filter((c) => firstScan[c.id] === undefined || firstScan[c.id] > d.alarm + th.deadline);
    res.missing = { flag: late.length > 0, items: late.map((c) => { const last = d.reads.filter((x) => x.tag === c.id).pop(); return `${who(c.id)}: ${firstScan[c.id] === undefined ? "never scanned" : `scanned only at ${mmss(firstScan[c.id] - d.alarm)}`}; last tag reading ${last ? `${DECKS[last.deck]} at ${mmss(last.t - d.alarm)}` : "none"}`; }) };
    res.jump = { flag: jumps.length > 0, items: jumps.map((j) => `${who(j.tag)}: read on ${j.path.map((x) => "Deck " + x).join(", then ")} within ${j.dt} s, ${mmss(j.t - d.alarm)} after the alarm${j.path.length === 3 ? " (a single stray reading: likely a reflection or the wrong reader)" : ""}`) };
    res.late = { flag: d.alarm > th.alarm, items: [`alarm ${d.alarm} s after the trigger (${d.trigger.toLowerCase()})`] };
    const inTime = CREW.filter((c) => firstScan[c.id] !== undefined && firstScan[c.id] <= d.alarm + th.deadline);
    const lastIn = inTime.length ? Math.max(...inTime.map((c) => firstScan[c.id])) - d.alarm : null;
    return { res, inTime: inTime.length, lastIn, tally: d.scans.length };
  }
  const CHECKS = { late: "Alarm late", gap: "Tag gaps", jump: "Deck jumps", twice: "Counted twice", missing: "Missing at deadline" };
  const $ = (id) => document.getElementById(id);
  const th = () => ({ gap: +$("dq-gap").value, jump: +$("dq-jump").value, deadline: 60 * +$("dq-dead").value, alarm: +$("dq-alarm").value });
  let sel = 2;

  function chart(d, t) {
    const W = 640, H = 200, L = 34, R = 12, T = 10, B = 26, tmax = Math.max(t.deadline + 60, ...d.scans.map((s) => s.t - d.alarm)) + 20;
    const x = (v) => L + ((v + 30) / (tmax + 30)) * (W - L - R), y = (v) => T + (1 - v / (CREW.length + 2)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Muster count over time for ${d.id}">`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(CREW.length)}" y2="${y(CREW.length)}" stroke="#1f7a4d" stroke-dasharray="4 3"/><text x="${W - R - 2}" y="${y(CREW.length) - 4}" font-size="10" text-anchor="end" fill="#1f7a4d">${CREW.length} on board</text>`;
    s += `<line x1="${x(t.deadline)}" x2="${x(t.deadline)}" y1="${T}" y2="${H - B}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${x(t.deadline) + 4}" y="${T + 10}" font-size="10" fill="#b3261e">deadline</text>`;
    s += `<line x1="${x(0)}" x2="${x(0)}" y1="${T}" y2="${H - B}" stroke="#8a5a00"/><text x="${x(0) + 4}" y="${H - B - 4}" font-size="10" fill="#8a5a00">alarm</text>`;
    s += `<line x1="${x(-d.alarm)}" x2="${x(-d.alarm)}" y1="${T}" y2="${H - B}" stroke="#8b93a7" stroke-dasharray="2 2"/>`;
    const step = (pts, col, w) => { let p = `M${x(-30)},${y(0)}`, n = 0; pts.forEach((v) => { p += `H${x(v)}V${y(++n)}`; }); return `<path d="${p}H${x(tmax)}" fill="none" stroke="${col}" stroke-width="${w}"/>`; };
    const uniq = []; const seen = new Set(); d.scans.forEach((sc) => { if (!seen.has(sc.tag)) { seen.add(sc.tag); uniq.push(sc.t - d.alarm); } });
    s += step(d.scans.map((sc) => sc.t - d.alarm), "#c08a2c", 1.5) + step(uniq, "#2f5bea", 2.2);
    for (let v = 0; v <= tmax; v += 60) s += `<text x="${x(v)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${v / 60} min</text>`;
    for (const v of [0, 6, 12, 18]) s += `<text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> people counted</span><span><span style="display:inline-block;width:12px;height:3px;background:#c08a2c;vertical-align:middle"></span> station tally (all scans)</span><span class="note">grey dotted line: trigger</span></div>`;
  }
  function report(d, c, t) {
    const lines = [`${d.id} ${d.title}`, `Trigger: ${d.trigger}. Alarm ${d.alarm} s later.`, `Counted by the ${t.deadline / 60} min deadline: ${c.inTime} of ${CREW.length}${c.lastIn !== null ? `, last at ${mmss(c.lastIn)}` : ""}. Station tally: ${c.tally} scans.`];
    for (const [k, label] of Object.entries(CHECKS)) lines.push(`${c.res[k].flag ? "FLAG" : "ok  "} ${label}${c.res[k].flag || k === "late" ? ": " + c.res[k].items.join("; ") : ""}`);
    return lines.join("\n");
  }
  function render() {
    const t = th(); $("dq-gap-v").textContent = t.gap; $("dq-jump-v").textContent = t.jump; $("dq-dead-v").textContent = t.deadline / 60; $("dq-alarm-v").textContent = t.alarm;
    let agree = 0, total = 0;
    const rows = DRILLS.map((d, i) => { const c = check(d, t); return `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${d.id}</b> <span class="small">${esc(d.title)}</span></td>${Object.keys(CHECKS).map((k) => { const seeded = d.seeded.includes(k), f = c.res[k].flag; total++; if (seeded === f) agree++; return `<td>${f ? `<span class="pill ${seeded ? "bad" : "warn"}">${seeded ? "flagged" : "false flag"}</span>` : seeded ? '<span class="pill warn">missed</span>' : '<span class="note">ok</span>'}</td>`; }).join("")}<td class="mono small">${c.inTime}/${CREW.length}</td></tr>`; });
    $("dq-grid").innerHTML = `<table><tr><th>Drill (click for the report)</th>${Object.values(CHECKS).map((h) => `<th>${h}</th>`).join("")}<th>Counted</th></tr>${rows.join("")}</table>`;
    $("dq-score").innerHTML = `<span class="pill ${agree === total ? "good" : "warn"}">${agree} of ${total}</span> drill and check results match what was seeded.`;
    const d = DRILLS[sel], c = check(d, t);
    $("dq-report").innerHTML = `<div class="label">Report for ${d.id}</div><div class="grid2"><div>${chart(d, t)}</div><div><pre style="white-space:pre-wrap;margin:0;font-size:12.5px">${esc(report(d, c, t))}</pre><div class="row" style="margin-top:8px"><button class="btn small ghost" id="dq-dl">Download this report (text)</button><button class="btn small ghost" id="dq-dl-log">Download the drill logs (JSON)</button></div></div></div>
      <details style="margin-top:10px"><summary>Raw logs for ${d.id}: ${d.reads.length} tag readings, ${d.scans.length} station scans</summary><div class="grid2" style="margin-top:8px"><pre style="max-height:260px;margin:0">${esc(["t_s  tag    deck"].concat(d.reads.map((x) => `${String(x.t).padStart(4)} ${x.tag} ${x.deck}`)).join("\n"))}</pre><pre style="max-height:260px;margin:0">${esc(["t_s  tag    station"].concat(d.scans.map((x) => `${String(x.t).padStart(4)} ${x.tag} ${x.station}`)).join("\n"))}</pre></div></details>`;
    const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); };
    $("dq-dl").onclick = () => dl(`${d.id}-report.txt`, report(d, c, t), "text/plain");
    $("dq-dl-log").onclick = () => dl(`${d.id}-logs.json`, JSON.stringify({ drill: d.id, trigger: d.trigger, trigger_t_s: 0, alarm_t_s: d.alarm, crew: CREW, tag_readings: d.reads, station_scans: d.scans }, null, 1), "application/json");
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["dq-gap", "dq-jump", "dq-dead", "dq-alarm"].forEach((id) => ($(id).oninput = render));
    $("dq-grid").onclick = (e) => { const tr = e.target.closest("[data-i]"); if (tr) { sel = +tr.dataset.i; render(); } };
    render();
  });
})();
