/* Box score data checks (demo). Six synthetic college games are generated in the browser, a few known problems are
   planted, and a set of checks reads each box score the way an ingest step would: points against made shots, shooting
   lines that cannot happen, team rows against player sums, the final score against the team row, minutes against the
   game length, and player profiles that are probably the same person. Each event gets a report before anything reaches
   player records. Teams, players and IDs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const REG = 40, OT_MIN = 5; // college games: two 20-minute halves, 5-minute overtimes
  const gameLen = (ot) => REG + OT_MIN * ot;
  const COLS = ["min", "fgm", "fga", "tpm", "tpa", "ftm", "fta", "pts"];
  const HEAD = { min: "MIN", fgm: "FGM", fga: "FGA", tpm: "3PM", tpa: "3PA", ftm: "FTM", fta: "FTA", pts: "PTS" };

  // ---------- Synthetic rosters and games ----------
  const TEAMS = ["Brannick College", "Vellmor Tech", "Quarrowby State", "Tessmark University", "Orvane College", "Dunstell University"];
  const FIRST = ["Tovan", "Dremo", "Kallis", "Jorvi", "Anzo", "Merrit", "Calix", "Pell", "Odrin", "Sevo", "Maddox", "Ruel", "Tamsk", "Ivo", "Brask", "Lorne", "Fennic", "Abel", "Quin", "Harl"];
  const LAST1 = ["Brev", "Kast", "Morv", "Quell", "Darn", "Fitz", "Holm", "Pax", "Tresk", "Wend", "Yarr", "Sollo"];
  const LAST2 = ["ick", "ane", "orth", "aby", "ower", "isk", "enby", "umble", "esk", "avin"];
  function makeRegistry() {
    const r = rng(41), reg = {}; let n = 1000;
    TEAMS.forEach((team, ti) => {
      const used = new Set();
      for (let k = 0; k < 11; k++) {
        let no; do { no = Math.floor(r() * 35); } while (used.has(no)); used.add(no);
        const name = `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST1[Math.floor(r() * LAST1.length)]}${LAST2[Math.floor(r() * LAST2.length)]}`;
        const pid = "9P" + (n += 7 + ti); reg[pid] = { pid, name, team, no };
      }
    });
    // Fixed profiles for the cases the checks must get right.
    const set = (team, idx, name, no, pid) => { const old = Object.values(reg).filter((p) => p.team === team)[idx]; delete reg[old.pid]; reg[pid] = { pid, name, team, no }; };
    set("Brannick College", 0, "Tovan Reddick", 12, "9P2204");
    set("Orvane College", 1, "Brin Ostrava", 3, "9P3310");
    set("Orvane College", 2, "Bela Ostrava", 15, "9P3318");
    return reg;
  }
  const binom = (r, n, p) => { let k = 0; for (let i = 0; i < n; i++) if (r() < p) k++; return k; };
  function teamLines(r, roster, ot, forceMin) {
    const L = gameLen(ot), total = 5 * L;
    const w = roster.map((_, i) => (i < 5 ? 3.2 + r() : 0.4 + 1.2 * r()));
    let mins = w.map((x) => Math.floor((x / w.reduce((a, b) => a + b, 0)) * total));
    mins = mins.map((m) => Math.min(m, L - 2));
    if (forceMin) mins[0] = forceMin;
    let left = total - mins.reduce((a, b) => a + b, 0), i = 1;
    while (left !== 0) { const j = i % roster.length; if (left > 0 && mins[j] < L - 4) { mins[j]++; left--; } else if (left < 0 && mins[j] > 2) { mins[j]--; left++; } i++; }
    return roster.map((p, k) => {
      const min = mins[k], fga = Math.round(min * (0.22 + 0.18 * r())), tpa = Math.round(fga * (0.15 + 0.4 * r())), fta = Math.round(min * 0.09 * r() * 2);
      const tpm = binom(r, tpa, 0.34), twm = binom(r, fga - tpa, 0.47), ftm = binom(r, fta, 0.72), fgm = twm + tpm;
      return { pid: p.pid, name: p.name, no: p.no, min, fgm, fga, tpm, tpa, ftm, fta, pts: 2 * fgm + tpm + ftm };
    });
  }
  const sumRow = (lines) => Object.fromEntries(COLS.map((c) => [c, lines.reduce((a, l) => a + l[c], 0)]));
  const PLANTED = []; // the answer key: what was broken on purpose
  function makeEvents(reg) {
    const r = rng(2029), roster = (t) => Object.values(reg).filter((p) => p.team === t).sort((a, b) => a.pid.localeCompare(b.pid));
    const ev = (id, date, home, away, ot, force) => {
      const h = teamLines(r, roster(home), ot, force && force.home), a = teamLines(r, roster(away), ot, force && force.away);
      const e = { id, date, ot, home: { team: home, lines: h, total: sumRow(h) }, away: { team: away, lines: a, total: sumRow(a) } };
      e.final = { home: e.home.total.pts, away: e.away.total.pts }; return e;
    };
    const E = [
      ev("9E-1001", "2026-11-14", "Brannick College", "Vellmor Tech", 0),
      ev("9E-1002", "2026-11-15", "Quarrowby State", "Tessmark University", 0),
      ev("9E-1003", "2026-11-18", "Orvane College", "Dunstell University", 0),
      ev("9E-1004", "2026-11-21", "Vellmor Tech", "Quarrowby State", 1, { away: 43 }),
      ev("9E-1005", "2026-11-22", "Dunstell University", "Tessmark University", 0),
      ev("9E-1006", "2026-11-25", "Brannick College", "Orvane College", 0),
    ];
    const plant = (e, side, check, who, what) => PLANTED.push({ ev: e.id, side, check, who, what });
    // 9E-1002: a player's points do not follow from his shots; another line has more threes made than attempted.
    { const e = E[1], l = e.home.lines[2]; l.pts += 1; e.home.total.pts += 1; e.final.home += 1; plant(e, "home", "points", l.pid, "points one higher than the made shots give"); }
    { const e = E[1], l = e.away.lines.find((x) => x.tpa >= 2 && x.tpm < x.tpa - 1); const m = l.tpm, a = l.tpa; l.tpm = a; l.tpa = m; e.away.total.tpm += a - m; e.away.total.tpa += m - a; l.pts = 2 * l.fgm + l.tpm + l.ftm; l.fgm = Math.max(l.fgm, l.tpm); l.pts = 2 * l.fgm + l.tpm + l.ftm;
      e.away.total = sumRow(e.away.lines); e.final.away = e.away.total.pts; plant(e, "away", "shooting", l.pid, "3PM and 3PA entered in each other's column"); }
    // 9E-1003: a line was corrected after the team row was produced.
    { const e = E[2], l = e.home.lines[4]; l.fgm += 1; l.fga += 1; l.pts += 2; plant(e, "home", "team totals", "team", "team row not updated after a player line was corrected"); }
    // 9E-1005: one player over the game length; the other team's bench minutes double-entered.
    { const e = E[4], a = e.home.lines[0], b = e.home.lines[7]; const d = 46 - a.min; a.min = 46; b.min -= d; plant(e, "home", "minutes", a.pid, "46 minutes in a 40-minute game"); }
    { const e = E[4], b = e.away.lines[9]; b.min += 12; e.away.total.min += 12; plant(e, "away", "team minutes", "team", "bench minutes entered twice"); }
    // 9E-1006: a second profile for an existing player, and a final score typed by hand.
    { const e = E[5], l = e.home.lines.find((x) => x.pid === "9P2204"); l.pid = "9P7731"; l.name = "Tovan Redick"; plant(e, "home", "duplicate profile", "9P7731", "new profile for a player who already has one"); }
    { const e = E[5]; e.final.away += 2; plant(e, "away", "final score", "team", "final score in the event header differs from the box score"); }
    return E;
  }

  // ---------- Checks (they read only the box scores, never the answer key) ----------
  function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  const sim = (a, b) => { const x = a.toLowerCase().replace(/[^a-z ]/g, ""), y = b.toLowerCase().replace(/[^a-z ]/g, ""); return 1 - lev(x, y) / Math.max(x.length, y.length); };
  function checkEvent(e, all) {
    const out = [], L = gameLen(e.ot || 0);
    for (const side of ["home", "away"]) {
      const t = e[side];
      for (const l of t.lines) {
        const want = 2 * l.fgm + l.tpm + l.ftm;
        if (l.pts !== want) out.push({ side, check: "points", who: l.pid, sev: "block", txt: `${l.name} #${l.no}: ${l.pts} PTS, but 2×${l.fgm} FGM + ${l.tpm} 3PM + ${l.ftm} FTM = ${want}` });
        const bad = [];
        if (l.fgm > l.fga) bad.push(`FGM ${l.fgm} > FGA ${l.fga}`); if (l.tpm > l.tpa) bad.push(`3PM ${l.tpm} > 3PA ${l.tpa}`); if (l.ftm > l.fta) bad.push(`FTM ${l.ftm} > FTA ${l.fta}`);
        if (l.tpm > l.fgm) bad.push(`3PM ${l.tpm} > FGM ${l.fgm}`); if (l.tpa > l.fga) bad.push(`3PA ${l.tpa} > FGA ${l.fga}`);
        if (bad.length) out.push({ side, check: "shooting", who: l.pid, sev: "block", txt: `${l.name} #${l.no}: ${bad.join(", ")}` });
        if (l.min > L) out.push({ side, check: "minutes", who: l.pid, sev: "block", txt: `${l.name} #${l.no}: ${l.min} minutes in a ${L}-minute game${e.ot ? ` (${e.ot} OT)` : ""}` });
      }
      const s = sumRow(t.lines), diff = COLS.filter((c) => c !== "min" && s[c] !== t.total[c]);
      if (diff.length) out.push({ side, check: "team totals", who: "team", sev: "block", txt: `${t.team} team row differs from the player sum: ${diff.map((c) => `${HEAD[c]} ${t.total[c]} vs ${s[c]}`).join(", ")}` });
      if (Math.abs(s.min - 5 * L) > 1) out.push({ side, check: "team minutes", who: "team", sev: "block", txt: `${t.team} players add up to ${s.min} minutes; five on the floor for ${L} minutes is ${5 * L}` });
      if (e.final[side] !== t.total.pts) out.push({ side, check: "final score", who: "team", sev: "block", txt: `${t.team} final score in the header is ${e.final[side]}, team row says ${t.total.pts}` });
      // Likely duplicate: another profile on the same team, same jersey, a near-identical name, never in the same game.
      for (const l of t.lines) {
        for (const p of all) {
          const me = all.find((q) => q.pid === l.pid);
          if (p.pid === l.pid || p.team !== t.team || p.no !== l.no || me.firstEv !== e.id || p.firstEv >= e.id) continue; // report once, where the newer profile first appears
          const sc = sim(p.name, l.name), together = p.games.some((g) => me.games.includes(g));
          if (sc >= 0.8 && !together) out.push({ side, check: "duplicate profile", who: l.pid, sev: "review", txt: `${l.name} (${l.pid}) and ${p.name} (${p.pid}): same team, both #${l.no}, names ${Math.round(sc * 100)}% alike, never in the same game` });
        }
      }
    }
    return out;
  }
  function profiles(events) {
    const P = {};
    for (const e of events) for (const side of ["home", "away"]) for (const l of e[side].lines) { const p = P[l.pid] || (P[l.pid] = { pid: l.pid, name: l.name, no: l.no, team: e[side].team, games: [], firstEv: e.id }); p.games.push(e.id); }
    return Object.values(P);
  }

  // ---------- UI ----------
  const REGISTRY = makeRegistry(); let EVENTS = makeEvents(REGISTRY); let sel = 0;
  const runAll = () => { const all = profiles(EVENTS); return EVENTS.map((e) => ({ e, issues: checkEvent(e, all) })); };
  function score(results) {
    const found = results.flatMap((r) => r.issues.map((i) => ({ ev: r.e.id, ...i })));
    const hit = PLANTED.filter((p) => found.some((f) => f.ev === p.ev && f.side === p.side && f.check === p.check && f.who === p.who));
    const extra = found.filter((f) => !PLANTED.some((p) => f.ev === p.ev && f.side === p.side && f.check === p.check && f.who === p.who));
    return { hit, extra, found };
  }
  function boxTable(e, side, issues) {
    const t = e[side], badWho = new Set(issues.filter((i) => i.side === side).map((i) => i.who)), teamBad = issues.some((i) => i.side === side && i.who === "team");
    const s = sumRow(t.lines);
    return `<div class="label" style="margin-top:10px">${esc(t.team)} <span class="note">(${side})</span></div><div class="tablewrap"><table><tr><th>Player</th>${COLS.map((c) => `<th>${HEAD[c]}</th>`).join("")}</tr>${t.lines.map((l) => `<tr${badWho.has(l.pid) ? ' style="background:var(--bad-soft)"' : ""}><td class="small">#${l.no} ${esc(l.name)} <span class="mono note">${l.pid}</span></td>${COLS.map((c) => `<td class="mono">${l[c]}</td>`).join("")}</tr>`).join("")}
      <tr${teamBad ? ' style="background:var(--warn-soft)"' : ""}><td><b>Team row</b></td>${COLS.map((c) => `<td class="mono"><b>${t.total[c]}</b>${t.total[c] !== s[c] ? `<div class="note">sum ${s[c]}</div>` : ""}</td>`).join("")}</tr></table></div>`;
  }
  function render() {
    const res = runAll(), sc = score(res), cur = res[sel];
    const ready = res.filter((r) => !r.issues.length).length, lines = EVENTS.reduce((a, e) => a + e.home.lines.length + e.away.lines.length, 0);
    const blocks = sc.found.filter((f) => f.sev === "block").length, reviews = sc.found.length - blocks;
    document.getElementById("cs-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Events ready for records</div><div class="stat">${ready}/${EVENTS.length}</div><div class="note">${lines} player lines checked.</div></div>
      <div class="card"><div class="label">Blocking problems · to review</div><div class="stat"><span style="color:${blocks ? "var(--bad)" : "var(--good)"}">${blocks}</span> · <span style="color:${reviews ? "var(--warn)" : "var(--good)"}">${reviews}</span></div><div class="note">Review means a likely duplicate profile, for a person to confirm.</div></div>
      <div class="card"><div class="label">Planted problems caught</div><div class="stat">${sc.hit.length}/${PLANTED.length}</div><div class="note">${sc.extra.length} flag${sc.extra.length === 1 ? "" : "s"} outside the answer key.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Event</th><th>Date</th><th>Game</th><th>Final</th><th>Report</th></tr>${res.map((r, i) => `<tr style="cursor:pointer${i === sel ? ";background:var(--accent-soft)" : ""}" data-i="${i}"><td class="mono">${r.e.id}</td><td class="small">${r.e.date}</td><td class="small">${esc(r.e.home.team)} vs ${esc(r.e.away.team)}${r.e.ot ? ` <span class="pill info">${r.e.ot} OT</span>` : ""}</td><td class="mono">${r.e.final.home}-${r.e.final.away}</td><td>${r.issues.length ? r.issues.map((x) => `<span class="pill ${x.sev === "block" ? "bad" : "warn"}">${esc(x.check)}</span>`).join(" ") : '<span class="pill good">ready</span>'}</td></tr>`).join("")}</table></div>`;
    document.getElementById("cs-rep").innerHTML = `<div class="card"><div class="label">Report for ${cur.e.id} · ${esc(cur.e.home.team)} ${cur.e.final.home}, ${esc(cur.e.away.team)} ${cur.e.final.away} · game length ${gameLen(cur.e.ot)} min</div>${cur.issues.length ? cur.issues.map((x) => `<div class="small" style="margin:5px 0"><span class="pill ${x.sev === "block" ? "bad" : "warn"}">${x.sev === "block" ? "hold" : "review"}</span> <b>${esc(x.check)}</b>: ${esc(x.txt)}</div>`).join("") : '<span class="pill good">every check passes; ready for player records</span>'}
      ${PLANTED.filter((p) => p.ev === cur.e.id).length ? `<div class="note small" style="margin-top:8px">Planted here on purpose: ${PLANTED.filter((p) => p.ev === cur.e.id).map((p) => esc(p.what)).join("; ")}.</div>` : `<div class="note small" style="margin-top:8px">Nothing was planted in this event.${cur.e.ot ? " A 43-minute line is legal here because of the overtime." : ""}</div>`}</div>${boxTable(cur.e, "home", cur.issues)}${boxTable(cur.e, "away", cur.issues)}`;
    document.getElementById("cs-ta").value = JSON.stringify(cur.e, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cs-sum").onclick = (e) => { const tr = e.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    document.getElementById("cs-go").onclick = () => { try { const x = JSON.parse(document.getElementById("cs-ta").value); if (!x.home || !x.away || !x.final) throw new Error("needs home, away and final"); EVENTS[sel] = x; document.getElementById("cs-msg").textContent = ""; render(); } catch (err) { document.getElementById("cs-msg").innerHTML = `<span class="err">${esc(err.message)}</span>`; } };
    document.getElementById("cs-reset").onclick = () => { PLANTED.length = 0; EVENTS = makeEvents(REGISTRY); render(); };
    render();
  });
})();
