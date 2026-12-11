/* Legal-need signal test set (demo). A fictional 2026 timeline of public events (enforcement actions, rule changes,
   disclosures and noise) about ten fictional companies, the legal need and practice group each one creates, and a
   scorer for agent flags: precision, recall, and how many days of warning each flag gives before the need becomes
   urgent. Every company, regulator and event is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const day = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
  const GROUPS = ["Securities", "Government investigations", "Consumer protection", "Environmental", "Employment", "Restructuring", "Antitrust", "Privacy and cybersecurity", "Life sciences regulatory"];

  // Fictional events. kind: enforcement | rule change | disclosure | noise
  const EVENTS = [
    ["E01", "2026-01-14", "disclosure", "Halvern Biologics", "Current report: the CFO has resigned and the audit committee is reviewing revenue recognition for Q3 and Q4 2025."],
    ["E02", "2026-01-20", "noise", "Nimbalo Robotics", "Press release: new engineering office opens with 60 seats."],
    ["E03", "2026-01-27", "enforcement", "Orbecca Foods", "A state consumer protection office announces an inquiry into “all natural” claims on Orbecca snack labels."],
    ["E04", "2026-02-03", "rule change", "Corvane Coatings", "The (fictional) National Water Board issues a final rule cutting PFAS discharge limits for coating plants from 1 Aug 2026. Corvane runs two permitted coating plants."],
    ["E05", "2026-03-02", "disclosure", "Halvern Biologics", "Halvern says Q3 and Q4 2025 results should no longer be relied on and will be restated."],
    ["E06", "2026-02-10", "disclosure", "Lindqvist Freight", "Mass layoff notice: 420 jobs at two depots, effective 12 Apr 2026."],
    ["E07", "2026-02-18", "noise", "Kestrin Media", "The CEO gives a keynote on streaming advertising at an industry conference."],
    ["E08", "2026-03-20", "enforcement", "Orbecca Foods", "A consumer class action is filed over the “all natural” labels."],
    ["E09", "2026-03-05", "disclosure", "Brightmoor Energy", "Brightmoor skips a bond interest payment and enters a 30-day grace period."],
    ["E10", "2026-03-12", "disclosure", "Tessaly Payments", "Tessaly agrees to buy Pennant Pay, its closest rival in card processing for small merchants."],
    ["E11", "2026-03-25", "noise", "Quillmark Retail", "Quarterly sales beat analyst estimates by 4%."],
    ["E12", "2026-04-08", "enforcement", "Quillmark Retail", "The (fictional) Data Protection Office lists a Quillmark breach notification covering 1.2 million customer records."],
    ["E13", "2026-04-20", "noise", "Saffrel Pharma", "Saffrel wins an industry award for its manufacturing training programme."],
    ["E14", "2026-05-15", "enforcement", "Tessaly Payments", "The (fictional) Competition Authority opens an in-depth review of the Pennant Pay deal."],
    ["E15", "2026-05-04", "enforcement", "Saffrel Pharma", "Saffrel discloses a regulator inspection report citing data-integrity failures at one plant, with 30 days to respond."],
    ["E16", "2026-06-10", "enforcement", "Halvern Biologics", "Halvern discloses a subpoena from the (fictional) Securities Commission about the restated quarters."],
    ["E17", "2026-02-25", "rule change", "(none on the watch list)", "A (fictional) rule on crypto custody for trust banks. No company on the watch list holds crypto for clients."],
  ].map(([id, date, kind, company, text]) => ({ id, date, kind, company, text })).sort((a, b) => a.date.localeCompare(b.date));

  // The legal needs. signal: first public event that makes the need knowable. due: date by which counsel is needed.
  const NEEDS = [
    ["N1", "Halvern Biologics", "Securities", "E01", "2026-03-02", "Restatement and disclosure exposure"],
    ["N2", "Orbecca Foods", "Consumer protection", "E03", "2026-03-20", "Label claims inquiry, then a class action"],
    ["N3", "Corvane Coatings", "Environmental", "E04", "2026-08-01", "Permit changes before the new limits apply"],
    ["N4", "Lindqvist Freight", "Employment", "E06", "2026-04-12", "Layoff process and notice compliance"],
    ["N5", "Brightmoor Energy", "Restructuring", "E09", "2026-04-04", "Grace period ends, default follows"],
    ["N6", "Tessaly Payments", "Antitrust", "E10", "2026-05-15", "Merger review of a deal between close rivals"],
    ["N7", "Quillmark Retail", "Privacy and cybersecurity", "E12", "2026-04-22", "Breach response and notices"],
    ["N8", "Saffrel Pharma", "Life sciences regulatory", "E15", "2026-06-03", "Inspection response due in 30 days"],
    ["N9", "Halvern Biologics", "Government investigations", "E05", "2026-06-10", "A restatement this size usually draws an inquiry"],
  ].map(([id, company, group, signal, due, why]) => ({ id, company, group, signal, signalDate: EVENTS.find((e) => e.id === signal).date, due, why }));

  // Two synthetic agents. score = the agent's confidence. A waits for confirmation; B fires on the first hint and on noise.
  const F = (company, group, date, score, event) => ({ company, group, date, score, event });
  const AGENTS = {
    "Agent A (synthetic, waits for confirmation)": [
      F("Halvern Biologics", "Securities", "2026-01-15", 0.42, "E01"), F("Halvern Biologics", "Securities", "2026-03-02", 0.91, "E05"),
      F("Orbecca Foods", "Consumer protection", "2026-03-21", 0.88, "E08"), F("Corvane Coatings", "Environmental", "2026-02-05", 0.74, "E04"),
      F("Lindqvist Freight", "Employment", "2026-02-11", 0.83, "E06"), F("Brightmoor Energy", "Securities", "2026-03-06", 0.66, "E09"),
      F("Tessaly Payments", "Antitrust", "2026-03-13", 0.38, "E10"), F("Tessaly Payments", "Antitrust", "2026-05-15", 0.93, "E14"),
      F("Quillmark Retail", "Privacy and cybersecurity", "2026-04-08", 0.95, "E12"), F("Saffrel Pharma", "Life sciences regulatory", "2026-05-06", 0.81, "E15"),
      F("Halvern Biologics", "Government investigations", "2026-03-03", 0.33, "E05"), F("Kestrin Media", "Securities", "2026-02-19", 0.31, "E07"),
    ],
    "Agent B (synthetic, fires early)": [
      F("Halvern Biologics", "Securities", "2026-01-14", 0.71, "E01"), F("Nimbalo Robotics", "Employment", "2026-01-21", 0.55, "E02"),
      F("Orbecca Foods", "Consumer protection", "2026-01-28", 0.69, "E03"), F("Lindqvist Freight", "Employment", "2026-02-10", 0.9, "E06"),
      F("Tessaly Payments", "Government investigations", "2026-02-26", 0.52, "E17"), F("Halvern Biologics", "Government investigations", "2026-03-02", 0.74, "E05"),
      F("Brightmoor Energy", "Restructuring", "2026-03-05", 0.86, "E09"), F("Tessaly Payments", "Antitrust", "2026-03-12", 0.77, "E10"),
      F("Quillmark Retail", "Securities", "2026-03-26", 0.58, "E11"), F("Quillmark Retail", "Privacy and cybersecurity", "2026-04-08", 0.97, "E12"),
      F("Saffrel Pharma", "Life sciences regulatory", "2026-04-21", 0.51, "E13"), F("Saffrel Pharma", "Life sciences regulatory", "2026-05-04", 0.89, "E15"),
      F("Corvane Coatings", "Environmental", "2026-07-20", 0.62, "E04"),
    ],
  };

  const key = (c, g) => `${c}|${g}`.toLowerCase();
  // Score flags at a confidence threshold. A need is found by the earliest kept flag for its company and group dated on
  // or after the first public signal. Each company and group with no need behind it counts as one false flag, and so
  // does a need whose first flag comes before the event that signals it.
  function score(flags, th) {
    const kept = flags.filter((f) => (f.score == null ? 1 : +f.score) >= th).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const byKey = new Map(); kept.forEach((f) => { const k = key(f.company, f.group); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(f); });
    const rows = NEEDS.map((n) => { const fs = byKey.get(key(n.company, n.group)) || []; const f = fs.find((x) => x.date >= n.signalDate);
      if (!f) return { n, status: "missed" };
      const lead = day(n.due) - day(f.date), delay = day(f.date) - day(n.signalDate);
      return { n, f, lead, delay, status: lead >= 0 ? "on time" : "late" }; });
    const fps = [];
    for (const [k, fs] of byKey) {
      const need = NEEDS.find((n) => key(n.company, n.group) === k), f = fs[0];
      if (!need) { const same = NEEDS.filter((n) => n.company.toLowerCase() === String(f.company).toLowerCase()); fps.push({ ...f, _why: same.length ? `right company, wrong group (needed ${same.map((n) => n.group).join(" and ")})` : "no legal need behind this event" }); }
      else if (f.date < need.signalDate) fps.push({ ...f, _why: `fired before the event that signals this need (${need.signalDate})` });
    }
    const flagged = rows.filter((r) => r.f).length + fps.length;
    const tp = rows.filter((r) => r.f).length, onTime = rows.filter((r) => r.status === "on time").length;
    const precision = flagged ? tp / flagged : 0, recall = tp / NEEDS.length;
    const leads = rows.filter((r) => r.lead != null).map((r) => r.lead).sort((a, b) => a - b), delays = rows.filter((r) => r.delay != null).map((r) => r.delay).sort((a, b) => a - b);
    const med = (xs) => (!xs.length ? null : xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2);
    return { rows, fps, tp, onTime, flagged, precision, recall, f1: precision + recall ? (2 * precision * recall) / (precision + recall) : 0, medLead: med(leads), medDelay: med(delays) };
  }

  const lines = (arr) => "[\n" + arr.map((x) => " " + JSON.stringify(x)).join(",\n") + "\n]";
  const pct = (x) => Math.round(100 * x) + "%";
  function timeline(s) {
    const W = 760, L = 210, R = 16, rowH = 22, T = 24, n = NEEDS.length + (s.fps.length ? 1 : 0), H = T + n * rowH + 26;
    const t0 = day("2026-01-01"), t1 = day("2026-08-15"), x = (iso) => L + ((day(iso) - t0) / (t1 - t0)) * (W - L - R);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Signal, flag and due dates per legal need">`;
    ["2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01", "2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01"].forEach((m) => { g += `<line x1="${x(m)}" x2="${x(m)}" y1="${T - 6}" y2="${H - 22}" stroke="#ecebe5"/><text x="${x(m)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug"][+m.slice(5, 7) - 1]}</text>`; });
    s.rows.forEach((r, i) => { const y = T + i * rowH + 8;
      g += `<text x="${L - 8}" y="${y + 4}" font-size="11.5" text-anchor="end" fill="#17181c">${esc(r.n.company)} · ${esc(r.n.group.split(" ")[0])}</text>`;
      g += `<line x1="${x(r.n.signalDate)}" x2="${x(r.n.due)}" y1="${y}" y2="${y}" stroke="#d9d6cc" stroke-width="6" stroke-linecap="round"/>`;
      g += `<circle cx="${x(r.n.signalDate)}" cy="${y}" r="4" fill="#8b93a7"><title>first signal ${r.n.signalDate}</title></circle><rect x="${x(r.n.due) - 1.5}" y="${y - 7}" width="3" height="14" fill="#17181c"><title>needed by ${r.n.due}</title></rect>`;
      if (r.f) g += `<circle cx="${x(r.f.date)}" cy="${y}" r="6" fill="${r.status === "on time" ? "#1f7a4d" : r.status === "late" ? "#8a5a00" : "#b3261e"}" stroke="#fff" stroke-width="1.5"><title>flagged ${r.f.date}</title></circle>`;
      else g += `<text x="${x(r.n.due) + 8}" y="${y + 4}" font-size="11" fill="#b3261e">missed</text>`; });
    if (s.fps.length) { const y = T + NEEDS.length * rowH + 8; g += `<text x="${L - 8}" y="${y + 4}" font-size="11.5" text-anchor="end" fill="#b3261e">False flags</text>`; s.fps.forEach((f) => (g += `<path d="M${x(f.date) - 5},${y - 5}L${x(f.date) + 5},${y + 5}M${x(f.date) + 5},${y - 5}L${x(f.date) - 5},${y + 5}" stroke="#b3261e" stroke-width="2"><title>${esc(f.company)} · ${esc(f.group)} · ${f.date}</title></path>`)); }
    return g + `</svg><div class="row small" style="gap:14px"><span><span class="os-dot" style="background:#8b93a7"></span> first public signal</span><span><span class="os-dot" style="background:#17181c;border-radius:0;width:3px"></span> needed by</span><span><span class="os-dot" style="background:#1f7a4d"></span> flagged in time</span><span><span class="os-dot" style="background:#8a5a00"></span> flagged late</span><span style="color:#b3261e">× false flag</span></div>`;
  }

  function render() {
    const $ = (s) => document.querySelector(s);
    $("#os-events").innerHTML = `<div class="tablewrap"><table><tr><th>Date</th><th>Kind</th><th>Company</th><th>Event (fictional)</th><th>Need created</th></tr>${EVENTS.map((e) => { const ns = NEEDS.filter((n) => n.signal === e.id); return `<tr><td class="mono">${e.date}</td><td>${e.kind}</td><td>${esc(e.company)}</td><td class="small">${esc(e.text)}</td><td class="small">${ns.length ? ns.map((n) => `<b>${n.id}</b> ${esc(n.group)}, needed by ${n.due}`).join("<br>") : e.kind === "noise" || e.id === "E17" ? '<span class="note">none</span>' : '<span class="note">confirms an earlier need</span>'}</td></tr>`; }).join("")}</table></div>`;
    const names = Object.keys(AGENTS); let cur = names[0]; const tabs = $("#os-tabs"), ta = $("#os-ta"), out = $("#os-out"), th = $("#os-th");
    const show = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? lines([F("Halvern Biologics", "Securities", "2026-01-20", 0.8, "E01")]) : lines(AGENTS[cur]); show(); run(); })); };
    const run = () => {
      let flags; try { flags = JSON.parse(ta.value); if (!Array.isArray(flags)) throw new Error("expected a JSON array of flags"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const t = +th.value; $("#os-tv").textContent = t.toFixed(2); const s = score(flags, t);
      const sweep = [0.3, 0.5, 0.7, 0.9].map((v) => [v, score(flags, v)]);
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Precision</div><div class="stat">${pct(s.precision)} <small>${s.tp} of ${s.flagged} flags</small></div><div class="note">${s.fps.length} false flag${s.fps.length === 1 ? "" : "s"} a partner would chase.</div></div>
        <div class="card"><div class="label">Recall</div><div class="stat">${pct(s.recall)} <small>${s.tp} of ${NEEDS.length} needs</small></div><div class="note">${s.onTime} flagged before the need date.</div></div>
        <div class="card"><div class="label">How early</div><div class="stat">${s.medLead == null ? "n/a" : s.medLead + " <small>days of warning (median)</small>"}</div><div class="note">${s.medDelay == null ? "" : `Median ${s.medDelay} days after the first public signal.`}</div></div></div>
        <div class="card" style="margin-top:14px"><div class="label">Each need: first signal, the agent's flag, and the date counsel is needed</div>${timeline(s)}</div>
        <div class="grid2" style="margin-top:14px"><div class="tablewrap"><table><tr><th>Need</th><th>Result</th><th>Warning</th></tr>${s.rows.map((r) => `<tr><td><span class="mono">${r.n.id}</span> ${esc(r.n.company)}<div class="note small">${esc(r.n.group)} · ${esc(r.n.why)}</div></td><td><span class="pill ${r.status === "on time" ? "good" : r.status === "late" ? "warn" : "bad"}">${r.status}</span></td><td class="mono">${r.lead != null ? r.lead + " d" : ""}</td></tr>`).join("")}</table></div>
        <div><div class="tablewrap"><table><tr><th>Threshold</th><th>Precision</th><th>Recall</th><th>Median warning</th></tr>${sweep.map(([v, x]) => `<tr${v === t ? ' style="background:var(--accent-soft)"' : ""}><td class="mono">${v.toFixed(1)}</td><td class="mono">${pct(x.precision)}</td><td class="mono">${pct(x.recall)}</td><td class="mono">${x.medLead == null ? "" : x.medLead + " d"}</td></tr>`).join("")}</table></div>
        ${s.fps.length ? `<div class="label" style="margin-top:12px">False flags</div>${s.fps.map((f) => `<div class="case fail small"><b>${esc(f.company)}</b> · ${esc(f.group)} · ${esc(f.date)}${f.event ? ` · from ${esc(f.event)}` : ""}<div class="note">${esc(f._why)}</div></div>`).join("")}` : ""}</div></div>`;
    };
    th.oninput = run; ta.value = lines(AGENTS[cur]); show(); run(); $("#os-go").onclick = run;
  }
  window.addEventListener("DOMContentLoaded", render);
  void GROUPS;
})();
