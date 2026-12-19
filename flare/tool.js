/* Ticket and attendance check test set (demo). Four synthetic group events with rotating QR tickets (a new code every
   2 s), host phones, offline syncs, check-ins, check-outs and points. The scan logs are generated from a hand-written
   truth (who was really there, when they left); planted problems: a host phone 9 s slow, offline scans that sync late,
   a screenshot passed to a friend, a forwarded live code, a double scan, missing check-outs, members in two groups.
   Every validation and export version below runs on the same logs and is scored against that truth.
   Groups, members, tickets and codes are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  const STEP = 2; // seconds per code
  const codeAt = (secret, step) => (fnv(secret + "|" + step) % 2176782336).toString(36).toUpperCase().padStart(6, "0");
  const T = (h, m, s) => h * 3600 + m * 60 + (s || 0);
  const hms = (t) => { const x = Math.floor(t); return [Math.floor(x / 3600), Math.floor(x / 60) % 60, x % 60].map((v) => String(v).padStart(2, "0")).join(":"); };

  const GROUPS = { QRC: "Quillon Robotics Club", VRC: "Varnell Rowing Club", LH: "Lumen House" };
  const MEMBERS = {
    "M-901": ["Ada R.", ["QRC"]], "M-902": ["Bilal S.", ["QRC"]], "M-903": ["Cleo M.", ["QRC"]], "M-904": ["Dev P.", ["QRC"]],
    "M-905": ["Esme T.", ["QRC"]], "M-906": ["Farid K.", ["QRC"]], "M-907": ["Gia L.", ["QRC"]], "M-908": ["Hugo N.", ["QRC"]],
    "M-911": ["Ines V.", ["VRC"]], "M-912": ["Jun W.", ["VRC"]], "M-913": ["Kofi A.", ["VRC"]], "M-914": ["Lena B.", ["VRC"]],
    "M-915": ["Mateo C.", ["VRC", "LH"]], "M-916": ["Nia D.", ["VRC", "LH"]], "M-917": ["Omar E.", ["VRC"]], "M-918": ["Priya F.", ["VRC"]],
    "M-921": ["Quinn G.", ["LH"]], "M-922": ["Rosa H.", ["LH"]], "M-923": ["Sami J.", ["LH"]], "M-924": ["Tara O.", ["LH"]], "M-925": ["Uma Q.", ["LH"]],
    "M-926": ["Vik R.", ["LH"]], "M-927": ["Wren S.", ["LH"]], "M-928": ["Yara T.", ["LH"]], "M-929": ["Zeke U.", ["LH"]],
  };
  const who = (m) => `${MEMBERS[m][0]} <span class="note mono">${m}</span>`;

  // Hand-written truth. Rows: [member, check-in phone, check-in time, check-out phone, check-out time or null].
  const EVENTS = [
    { id: "E1", name: "Quillon build night", date: "Tue 3 Nov 2026", start: T(19, 0), end: T(21, 0), hosts: ["QRC"], pts: 10, outPts: 5,
      devices: { "Door A": { offset: 0 }, "Door B": { offset: -9 } },
      truth: [["M-901", "Door A", T(18, 56, 10), "Door A", T(21, 1, 30)], ["M-902", "Door B", T(18, 57, 40), "Door A", T(21, 2, 5)],
        ["M-903", "Door B", T(18, 58, 5), "Door A", T(21, 0, 50)], ["M-904", "Door A", T(18, 59, 30), "Door A", T(21, 0, 20)],
        ["M-905", "Door B", T(19, 1, 12), null, null], ["M-906", "Door A", T(19, 3, 45), "Door A", T(21, 3, 10)], ["M-907", "Door B", T(19, 6, 20), "Door A", T(21, 4, 0)]],
      plants: [{ type: "double", m: "M-904", dt: 6 }] },
    { id: "E2", name: "Varnell erg test", date: "Sat 7 Nov 2026", start: T(7, 0), end: T(9, 0), hosts: ["VRC"], pts: 15, outPts: 0,
      devices: { "Boathouse door": { offset: 0 }, "Erg room": { offset: 0, offline: [T(6, 57), T(8, 41)] } },
      truth: [["M-911", "Boathouse door", T(6, 52, 10)], ["M-912", "Erg room", T(6, 55, 30)], ["M-913", "Erg room", T(7, 1, 5)], ["M-914", "Erg room", T(7, 2, 40)],
        ["M-915", "Boathouse door", T(6, 58, 20)], ["M-916", "Erg room", T(7, 4, 15)], ["M-917", "Boathouse door", T(7, 0, 55)]],
      plants: [{ type: "offdup", m: "M-914", dev: "Boathouse door", t: T(7, 3, 50) }, { type: "screenshot", m: "M-918", dev: "Boathouse door", t: T(7, 5, 30), age: 21 }] },
    { id: "E3", name: "Lumen House and Varnell spring social", date: "Fri 13 Nov 2026", start: T(20, 0), end: T(23, 0), hosts: ["LH", "VRC"], pts: 5, outPts: 5,
      devices: { "Front door": { offset: 0 }, "Side door": { offset: 0 } },
      truth: [["M-921", "Front door", T(19, 58, 0), "Front door", T(22, 55, 10)], ["M-922", "Front door", T(20, 1, 30), "Front door", T(22, 57, 40)],
        ["M-923", "Side door", T(20, 3, 10), null, null], ["M-924", "Front door", T(20, 4, 45), "Front door", T(22, 59, 0)],
        ["M-915", "Side door", T(20, 6, 0), "Front door", T(23, 1, 0)], ["M-916", "Front door", T(20, 7, 20), "Front door", T(23, 2, 30)],
        ["M-912", "Side door", T(20, 9, 40), "Side door", T(22, 58, 15)], ["M-926", "Front door", T(20, 12, 5), null, null]],
      plants: [{ type: "forward", m: "M-924", dev: "Side door", dt: 3 }] },
    { id: "E4", name: "Lumen House chapter meeting", date: "Mon 16 Nov 2026", start: T(18, 30), end: T(19, 30), hosts: ["LH"], pts: 10, outPts: 0,
      devices: { "Chapter room": { offset: 0 } },
      truth: [["M-921", "Chapter room", T(18, 26, 40)], ["M-922", "Chapter room", T(18, 27, 15)], ["M-915", "Chapter room", T(18, 28, 2)], ["M-927", "Chapter room", T(18, 29, 30)],
        ["M-928", "Chapter room", T(18, 31, 5)], ["M-929", "Chapter room", T(18, 33, 50)], ["M-925", "Chapter room", T(18, 52, 20)]],
      plants: [] },
  ];

  // Tickets: every member of a hosting group gets one per event, issued by the first hosting group they belong to.
  const TICKETS = {};
  EVENTS.forEach((e, ei) => Object.entries(MEMBERS).forEach(([m, [, gs]]) => {
    const g = gs.find((x) => e.hosts.includes(x)); if (!g) return;
    const id = `T-9${ei + 1}${m.slice(-2)}`; TICKETS[id] = { id, ev: e.id, m, group: g, secret: "k" + fnv(id + "flr") };
  }));
  const ticketOf = (ev, m) => Object.values(TICKETS).find((t) => t.ev === ev && t.m === m);

  // Generate the scan logs the host phones would sync, plus the hand-worked decision for every scan.
  function buildLogs() {
    const r = rng(20261103); const scans = [];
    for (const e of EVENTS) {
      const raw = [];
      const add = (dev, mode, m, t, age, gold, why) => raw.push({ dev, mode, m, t, age, gold, why });
      for (const [m, dIn, tIn, dOut, tOut] of e.truth) {
        add(dIn, "in", m, tIn, 0.2 + r(), "accept", "valid check-in");
        if (tOut != null) add(dOut, "out", m, tOut, 0.2 + r(), "accept", "valid check-out");
      }
      for (const p of e.plants) {
        const row = e.truth.find((x) => x[0] === p.m);
        if (p.type === "double") add(row[1], "in", p.m, row[2] + p.dt, 0.2 + r(), "accept", `same phone scanned the same ticket again ${p.dt} s later: valid, merged into one check-in`);
        if (p.type === "offdup") add(p.dev, "in", p.m, p.t, 0.2 + r(), "accept", "member was already checked in offline on the Erg room phone: valid, merged");
        if (p.type === "screenshot") add(p.dev, "in", p.m, p.t, p.age, "reject", `screenshot of a code ${p.age} s old; the member was not there`);
        if (p.type === "forward") add(p.dev, "in", p.m, row[2] + p.dt, 1.5, "reject", `same live code shown at the ${row[1]} ${p.dt} s earlier: forwarded code`);
      }
      raw.sort((a, b) => a.t - b.t);
      for (const x of raw) {
        const d = e.devices[x.dev], tk = ticketOf(e.id, x.m);
        const off = d.offline && x.t >= d.offline[0] && x.t < d.offline[1];
        scans.push({ id: "S" + String(scans.length + 1).padStart(2, "0"), ev: e.id, device: x.dev, mode: x.mode, ticket: tk.id,
          code: codeAt(tk.secret, Math.floor((x.t - x.age) / STEP)), dev_t: +(x.t + d.offset).toFixed(1),
          srv_t: off ? d.offline[1] : +(x.t + 0.2 + 0.6 * r()).toFixed(1), offline: off,
          _gold: x.gold, _why: x.why, _t: x.t, _age: x.age });
      }
    }
    return scans;
  }
  const SCANS = buildLogs();

  // Gold attendance and points, straight from the truth rows (not from the scans).
  const GOLD = { decisions: {}, attendance: {}, points: {} };
  SCANS.forEach((s) => (GOLD.decisions[s.id] = s._gold));
  Object.entries(MEMBERS).forEach(([m, [, gs]]) => gs.forEach((g) => (GOLD.points[`${m}@${g}`] = 0)));
  for (const e of EVENTS) {
    GOLD.attendance[e.id] = e.truth.map((x) => x[0]);
    for (const [m, , , , tOut] of e.truth) MEMBERS[m][1].filter((g) => e.hosts.includes(g)).forEach((g) => (GOLD.points[`${m}@${g}`] += e.pts + (e.outPts && tOut != null ? e.outPts : 0)));
  }

  // One engine, configured per version. Uses only what the phones sync: device time, server time, offline flag, code.
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
  function runVersion(P) {
    const out = { decisions: {}, attendance: {}, points: {} }, notes = {};
    Object.entries(MEMBERS).forEach(([m, [, gs]]) => gs.forEach((g) => (out.points[`${m}@${g}`] = 0)));
    for (const e of EVENTS) {
      const logs = SCANS.filter((s) => s.ev === e.id), offset = {};
      for (const dv of Object.keys(e.devices)) offset[dv] = P.skewCorrect ? median(logs.filter((s) => s.device === dv && !s.offline).map((s) => s.dev_t - s.srv_t)) : 0;
      const timed = logs.map((s) => ({ s, t: s.offline && P.offlineTime === "sync" ? s.srv_t : s.dev_t - offset[s.device] })).sort((a, b) => a.t - b.t);
      const state = {}, list = [];
      for (const { s, t } of timed) {
        const tk = TICKETS[s.ticket], step = Math.floor(t / STEP);
        let ok = false; for (let k = P.window[0]; k <= P.window[1]; k++) if (codeAt(tk.secret, step + k) === s.code) ok = true;
        const dec = (d, n) => { out.decisions[s.id] = d; notes[s.id] = n; };
        if (!ok) { dec("reject", "code outside the accepted window"); continue; }
        const st = state[s.ticket];
        if (s.mode === "out") { if (!st) dec("reject", "check-out with no check-in"); else { st.out = t; dec("accept", "check-out"); } continue; }
        if (!st) { state[s.ticket] = { at: t, dev: s.device, out: null, n: 1 }; list.push(tk); dec("accept", "check-in"); continue; }
        if (P.reuseCheck && st.dev !== s.device && t - st.at < 30) { dec("reject", "same ticket on another phone within 30 s"); continue; }
        if (P.dedupe) { dec("accept", "duplicate, merged"); continue; }
        st.n++; list.push(tk); dec("accept", "counted as a second check-in");
      }
      out.attendance[e.id] = list.map((tk) => tk.m);
      for (const tk of list) {
        const st = state[tk.id];
        const outPts = e.outPts ? (st.out != null || P.openCheckout === "full" ? e.outPts : 0) : 0;
        const gs = P.jointPoints === "all" ? MEMBERS[tk.m][1].filter((g) => e.hosts.includes(g)) : [tk.group];
        gs.forEach((g) => (out.points[`${tk.m}@${g}`] += e.pts + outPts));
      }
    }
    return { out, notes };
  }
  const VERSIONS = {
    "Validator v1 + export v1": { window: [-1, 1], skewCorrect: false, offlineTime: "sync", dedupe: false, reuseCheck: false, openCheckout: "partial", jointPoints: "ticket" },
    "Validator v2 + export v2": { window: [-30, 30], skewCorrect: false, offlineTime: "scan", dedupe: true, reuseCheck: false, openCheckout: "full", jointPoints: "all" },
    "Reference rules": { window: [-2, 1], skewCorrect: true, offlineTime: "scan", dedupe: true, reuseCheck: true, openCheckout: "partial", jointPoints: "all" },
  };
  const RUNS = Object.fromEntries(Object.entries(VERSIONS).map(([k, P]) => [k, runVersion(P)]));

  // Scorer: compares any version's output (or pasted JSON) with the gold.
  function score(out) {
    const d = { right: 0, n: SCANS.length, fa: 0, fr: 0, miss: 0 };
    SCANS.forEach((s) => { const g = s._gold, o = (out.decisions || {})[s.id]; if (o === g) d.right++; else if (o !== "accept" && o !== "reject") d.miss++; else if (g === "reject") d.fa++; else d.fr++; });
    const a = { goldN: 0, hit: 0, missed: 0, extra: 0, dup: 0, heads: 0 };
    for (const e of EVENTS) {
      const G = new Set(GOLD.attendance[e.id]), L = (out.attendance || {})[e.id] || [], S = new Set(L);
      a.goldN += G.size; a.hit += [...G].filter((m) => S.has(m)).length; a.missed += [...G].filter((m) => !S.has(m)).length;
      a.extra += [...S].filter((m) => !G.has(m)).length; a.dup += L.length - S.size; if (L.length === G.size) a.heads++;
    }
    const keys = Object.keys(GOLD.points); let pr = 0, off = 0;
    keys.forEach((k) => { const v = +((out.points || {})[k] || 0); if (v === GOLD.points[k]) pr++; off += Math.abs(v - GOLD.points[k]); });
    Object.keys(out.points || {}).filter((k) => !(k in GOLD.points)).forEach((k) => (off += Math.abs(+out.points[k] || 0)));
    return { d, a, p: { right: pr, n: keys.length, off } };
  }

  let cur = Object.keys(VERSIONS)[0], curEv = "E1", own = null;
  const outOf = (v) => (v === "__own" ? own || { decisions: {}, attendance: {}, points: {} } : RUNS[v].out);
  const pill = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${t}</span>`;

  function timeline(e, out) {
    const logs = SCANS.filter((s) => s.ev === e.id), devs = Object.keys(e.devices);
    const ins = logs.filter((s) => s.mode === "in").map((s) => s._t), t0 = Math.min(...ins) - 60, t1 = Math.max(...ins) + 60;
    const W = 640, L = 150, R = 14, rowH = 30, H = devs.length * rowH + 34, x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Check-in scans by phone over time">`;
    devs.forEach((dv, i) => { const y = 16 + i * rowH; s += `<text x="0" y="${y + 4}" font-size="11.5" fill="#5d6170">${esc(dv)}${e.devices[dv].offset ? ` (clock ${Math.abs(e.devices[dv].offset)} s ${e.devices[dv].offset < 0 ? "slow" : "fast"})` : ""}</text><line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#ecebe5"/>`;
      const off = e.devices[dv].offline; if (off && off[0] < t1) s += `<rect x="${x(Math.max(off[0], t0))}" y="${y - 9}" width="${x(Math.min(off[1], t1)) - x(Math.max(off[0], t0))}" height="18" fill="#fdf1d8"/><text x="${x(Math.max(off[0], t0)) + 3}" y="${y + 20}" font-size="10" fill="#8a5a00">offline, synced ${hms(off[1])}</text>`; });
    logs.filter((s) => s.mode === "in").forEach((sc) => { const y = 16 + devs.indexOf(sc.device) * rowH, cx = x(sc._t); const ok = out.decisions[sc.id] === sc._gold;
      s += `<circle cx="${cx.toFixed(1)}" cy="${y}" r="5.5" fill="${sc._gold === "accept" ? "#1f7a4d" : "#b3261e"}" stroke="${ok ? "#fff" : "#17181c"}" stroke-width="${ok ? 1 : 2.5}"><title>${sc.id} ${MEMBERS[TICKETS[sc.ticket].m][0]} ${hms(sc._t)}</title></circle>`; });
    s += `<text x="${L}" y="${H - 4}" font-size="11" fill="#5d6170">${hms(t0)}</text><text x="${W - R}" y="${H - 4}" font-size="11" text-anchor="end" fill="#5d6170">${hms(t1)}</text></svg>`;
    return s + `<div class="note small">Check-in scans only. Green: should be accepted. Red: should be rejected. A black ring marks a scan this version decides wrongly.</div>`;
  }

  function renderEvent() {
    const e = EVENTS.find((x) => x.id === curEv), out = outOf(cur), notes = cur === "__own" ? {} : RUNS[cur].notes;
    document.getElementById("flr-etabs").innerHTML = EVENTS.map((x) => `<button class="${x.id === curEv ? "on" : ""}" data-e="${x.id}">${x.id} ${esc(x.name)}</button>`).join("");
    document.querySelectorAll("#flr-etabs button").forEach((b) => (b.onclick = () => { curEv = b.dataset.e; renderEvent(); }));
    const rows = SCANS.filter((s) => s.ev === e.id).map((s) => { const o = out.decisions[s.id]; const ok = o === s._gold;
      return `<tr${ok ? "" : ' style="background:var(--bad-soft)"'}><td class="mono">${s.id}</td><td class="mono small">${hms(s.dev_t)}${s.offline ? `<br><span class="pill warn">offline</span> synced ${hms(s.srv_t)}` : ""}</td><td class="small">${esc(s.device)}</td><td>${s.mode === "in" ? "check-in" : "check-out"}</td><td class="small">${who(TICKETS[s.ticket].m)}<br><span class="mono note">${s.ticket} · ${s.code}</span></td><td class="small">${pill(s._gold === "accept", s._gold)} ${esc(s._why)}</td><td class="small">${o ? pill(ok, o) : '<span class="pill warn">none</span>'}${notes[s.id] ? ` <span class="note">${esc(notes[s.id])}</span>` : ""}</td></tr>`; }).join("");
    const G = GOLD.attendance[e.id], L = out.attendance[e.id] || [];
    const people = [...new Set(G.concat(L))];
    const pts = (m) => MEMBERS[m][1].filter((g) => e.hosts.includes(g)).map((g) => esc(GROUPS[g])).join(", ");
    const att = people.map((m) => { const g = G.includes(m), n = L.filter((x) => x === m).length; const ok = g ? n === 1 : n === 0;
      return `<tr${ok ? "" : ' style="background:var(--bad-soft)"'}><td>${who(m)}</td><td class="small">${pts(m)}</td><td>${g ? "present" : "not there"}</td><td>${n ? `listed${n > 1 ? ` ${n} times` : ""}` : "not listed"}</td></tr>`; }).join("");
    document.getElementById("flr-event").innerHTML = `<p class="small"><b>${esc(e.name)}</b> · ${esc(e.date)} · ${hms(e.start).slice(0, 5)} to ${hms(e.end).slice(0, 5)} · hosted by ${e.hosts.map((g) => esc(GROUPS[g])).join(" and ")} · ${e.pts} points for attending${e.outPts ? `, ${e.outPts} more for a valid check-out` : ", no check-out"}</p>
      <div class="card">${timeline(e, out)}</div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Scan</th><th>Phone time</th><th>Phone</th><th>Mode</th><th>Ticket and code</th><th>Correct decision</th><th>This version</th></tr>${rows}</table></div>
      <div class="label" style="margin-top:14px">Attendance list for this event: ${G.length} really there, this version exports ${L.length} rows</div>
      <div class="tablewrap"><table><tr><th>Member</th><th>Hosting groups they belong to</th><th>Really</th><th>Exported</th></tr>${att}</table></div>`;
  }

  function renderLedger() {
    const out = outOf(cur);
    const rows = Object.keys(GOLD.points).map((k) => { const [m, g] = k.split("@"); const v = +(out.points[k] || 0), gv = GOLD.points[k]; return [m, g, gv, v]; });
    document.getElementById("flr-ledger").innerHTML = `<div class="tablewrap"><table><tr><th>Member</th><th>Group points ledger</th><th>Should be</th><th>This version</th></tr>${rows.map(([m, g, gv, v]) => `<tr${gv === v ? "" : ' style="background:var(--bad-soft)"'}><td>${who(m)}${MEMBERS[m][1].length > 1 ? ' <span class="pill info">two groups</span>' : ""}</td><td class="small">${esc(GROUPS[g])}</td><td class="mono">${gv}</td><td class="mono">${v}${gv === v ? "" : ` <span class="note">(${v > gv ? "+" : ""}${v - gv})</span>`}</td></tr>`).join("")}</table></div>`;
  }

  function renderSummary() {
    const names = Object.keys(VERSIONS).concat(own ? ["__own"] : []);
    const line = (v) => { const s = score(outOf(v)); return `<tr${v === cur ? ' style="background:var(--accent-soft)"' : ""}><td><b>${v === "__own" ? "Pasted output" : esc(v)}</b></td><td class="mono">${s.d.right}/${s.d.n}</td><td class="mono">${s.d.fa}</td><td class="mono">${s.d.fr}</td><td class="mono">${s.a.missed} / ${s.a.extra} / ${s.a.dup}</td><td class="mono">${s.a.heads}/${EVENTS.length}</td><td class="mono">${s.p.right}/${s.p.n}</td><td class="mono">${s.p.off}</td></tr>`; };
    const s = score(outOf(cur));
    document.getElementById("flr-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Ticket decisions right</div><div class="stat">${s.d.right}/${s.d.n}</div><div class="note">${s.d.fa} accepted that should be rejected, ${s.d.fr} rejected that should be accepted${s.d.miss ? `, ${s.d.miss} with no decision` : ""}.</div></div>
      <div class="card"><div class="label">Attendance rows right</div><div class="stat">${s.a.hit}/${s.a.goldN}</div><div class="note">${s.a.missed} real attendees missing, ${s.a.extra} listed who were not there, ${s.a.dup} duplicate rows. Headcount right for ${s.a.heads} of ${EVENTS.length} events.</div></div>
      <div class="card"><div class="label">Points ledgers right</div><div class="stat" style="color:${s.p.right === s.p.n ? "var(--good)" : "var(--bad)"}">${s.p.right}/${s.p.n}</div><div class="note">${s.p.off} points off in total, summed over every member's ledger in each group.</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Version</th><th>Decisions right</th><th>Wrongly accepted</th><th>Wrongly rejected</th><th>Attendance missing / extra / duplicate</th><th>Headcounts right</th><th>Ledgers right</th><th>Points off</th></tr>${names.map(line).join("")}</table></div>`;
  }

  function renderAll() {
    const names = Object.keys(VERSIONS);
    document.getElementById("flr-vtabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-v="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-v="__own">Paste my own</button>`;
    document.querySelectorAll("#flr-vtabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; if (cur !== "__own") document.getElementById("flr-ta").value = JSON.stringify(RUNS[cur].out, null, 1); else if (!own) document.getElementById("flr-ta").value = JSON.stringify(RUNS[names[0]].out, null, 1); document.getElementById("flr-msg").textContent = ""; renderAll(); }));
    const P = cur === "__own" ? null : VERSIONS[cur];
    document.getElementById("flr-cfg").innerHTML = P ? `<span class="pill info">code window ${P.window[0] * STEP} s to +${P.window[1] * STEP} s</span> <span class="pill info">${P.skewCorrect ? "corrects each phone's clock from its online scans" : "trusts the phone clock"}</span> <span class="pill info">offline scans checked at ${P.offlineTime === "sync" ? "sync time" : "scan time"}</span> <span class="pill info">${P.dedupe ? "merges repeat scans" : "counts every accepted scan"}</span> <span class="pill info">${P.reuseCheck ? "blocks one ticket on two phones within 30 s" : "no reuse check"}</span> <span class="pill info">missing check-out: ${P.openCheckout === "full" ? "closed at event end, full points" : "attendance points only"}</span> <span class="pill info">joint event points: ${P.jointPoints === "all" ? "every hosting group the member is in" : "ticket's group only"}</span>` : '<span class="note">Your pasted output, scored against the same truth.</span>';
    renderSummary(); renderEvent(); renderLedger();
  }

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("flr-ta").value = JSON.stringify(RUNS[cur].out, null, 1);
    document.getElementById("flr-go").onclick = () => {
      try { const o = JSON.parse(document.getElementById("flr-ta").value); own = { decisions: o.decisions || {}, attendance: o.attendance || {}, points: o.points || {} }; cur = "__own"; document.getElementById("flr-msg").textContent = ""; renderAll(); }
      catch (err) { document.getElementById("flr-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(err.message)}</span>`; }
    };
    renderAll();
  });
})();
