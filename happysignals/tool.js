/* Repeat ticket detection test set (demo). Synthetic ITSM ticket histories for three invented customers, with repeats
   planted on purpose (the fix did not hold and the employee opens a new ticket: other channel, other words, other
   assignee, hours to weeks later) and look-alikes that are not repeats (same person and service but another symptom,
   or the same fault coming back after a real fix). Every ticket carries the gold link to the ticket it repeats. Three
   matcher versions run on the tickets and are scored on repeats caught, false matches and the lost time they attribute,
   split by customer, by channel and by gap. Customers, people, tickets and feedback are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const pickW = (r, w) => { let x = r() * Object.values(w).reduce((a, b) => a + b, 0); for (const [k, v] of Object.entries(w)) { x -= v; if (x <= 0) return k; } return Object.keys(w)[0]; };
  const DAY = 24, T0 = Date.UTC(2026, 8, 1); // hours from Tue 1 Sep 2026 00:00 (synthetic quarter)
  const when = (h) => { const d = new Date(T0 + h * 3600e3); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
  const dur = (h) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`);
  const hm = (h) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}m`;
  const CHANNELS = ["Portal", "Email", "Phone", "Chat", "Walk-in"];

  // ---------- Problems: service, how people describe them, and the short notes an agent types on a call ----------
  const P = (id, svc, alt, kind, phr, note, title) => ({ id, svc, alt, kind, phr, note, title });
  const PROBLEMS = [
    P("vpn_drop", "VPN and remote access", "Network", "Incident", ["VPN keeps disconnecting every few minutes", "Remote access drops when I work from home", "Lost connection to the VPN again in the middle of a call", "Cannot stay connected to the company network from home", "My video call cut out again while working from home"], ["vpn drops again", "remote conn keeps dropping", "vpn dc again"], "VPN disconnects"),
    P("vpn_login", "VPN and remote access", "Accounts and access", "Incident", ["VPN login fails after my password change", "Remote access says my credentials are wrong", "Cannot sign in to the VPN, password rejected"], ["vpn pw rejected", "cant sign in to vpn"], "VPN sign-in problem"),
    P("mail_sync", "Email and calendar", "Mobile phone", "Incident", ["Mailbox stopped syncing on my phone", "New emails do not show up on my mobile", "Email not updating on my phone since yesterday", "Calendar invites missing on my mobile"], ["mail not syncing on mobile", "no new mail on phone"], "Email not syncing on mobile"),
    P("mail_quota", "Email and calendar", "Email and calendar", "Incident", ["Mailbox full warning and I cannot send", "Getting a quota exceeded message on my email", "Email bounces back saying my mailbox is over its limit"], ["mailbox full again", "quota exceeded"], "Mailbox full"),
    P("laptop_slow", "Laptop", "Laptop", "Incident", ["Laptop very slow after the update", "Machine takes ten minutes to start in the morning", "Notebook freezing whenever I open large spreadsheets", "Everything on my computer is sluggish since the patch"], ["laptop slow", "pc v slow after update"], "Laptop slow"),
    P("laptop_dock", "Laptop", "Hardware", "Incident", ["Second monitor not detected through the docking station", "Docking station screens stay black", "External displays flicker and go dark at my desk"], ["dock screens black", "monitor not detected"], "Docking station or monitor"),
    P("print_queue", "Printing", "Printing", "Incident", ["Print jobs stuck in the queue on the third floor printer", "Nothing comes out of the printer, documents just wait", "Printer shows my job as pending forever"], ["print queue stuck", "jobs pending on printer"], "Print jobs not printing"),
    P("print_jam", "Printing", "Hardware", "Incident", ["Paper jam on the printer by the kitchen", "Printer keeps jamming on double-sided prints", "Jammed tray on the copier again"], ["paper jam", "printer jammed"], "Printer paper jam"),
    P("access_share", "Accounts and access", "Accounts and access", "Request", ["No access to the finance shared folder", "Permission denied on the team drive", "Cannot open the shared drive for my team since the move"], ["no access team drive", "share access denied"], "Shared folder access"),
    P("access_mfa", "Accounts and access", "Mobile phone", "Incident", ["Authenticator codes not accepted when I sign in", "The sign-in approval prompt never arrives on my phone", "Two-factor code rejected every time"], ["mfa codes rejected", "no mfa prompt"], "Sign-in approval codes"),
    P("pos_freeze", "Store tills", "Hardware", "Incident", ["Till freezes when scanning gift cards", "Checkout screen locks up during card payments", "Register hangs at the payment step on till 2"], ["till frozen again", "pos hangs on card"], "Till freezing"),
    P("pos_receipt", "Store tills", "Printing", "Incident", ["Receipt printer on till 3 not printing", "Till prints blank receipts", "Receipts come out cut off at the checkout"], ["receipt printer dead", "blank receipts"], "Receipt printer"),
  ];
  const PB = Object.fromEntries(PROBLEMS.map((p) => [p.id, p]));
  const SIBLING = { vpn_drop: "vpn_login", vpn_login: "vpn_drop", mail_sync: "mail_quota", mail_quota: "mail_sync", laptop_slow: "laptop_dock", laptop_dock: "laptop_slow", print_queue: "print_jam", print_jam: "print_queue", access_share: "access_mfa", access_mfa: "access_share", pos_freeze: "pos_receipt", pos_receipt: "pos_freeze" };

  // ---------- Customers: each one writes and logs tickets differently ----------
  const CUSTOMERS = [
    { id: "QV", name: "Quorvia Freight", emps: 22, base: 9101, seed: 11, pRepeat: 0.34, gap: { hours: 0.35, days: 0.45, weeks: 0.2 }, ch: { Portal: 5, Email: 3, Phone: 2, Chat: 2, "Walk-in": 1 }, pool: ["vpn_drop", "vpn_login", "mail_sync", "mail_quota", "laptop_slow", "laptop_dock", "print_queue", "print_jam", "access_share", "access_mfa"], power: 0,
      who: (n) => `e${n}@quorvia.example`, desc: (p, i, ch) => (ch === "Phone" ? p.phr[i % p.phr.length] : `${p.title}: ${p.phr[i % p.phr.length]}`), note: "requester is always the same e-mail address; most tickets start with the self-service catalogue title" },
    { id: "BC", name: "Brindlecoast Retail", emps: 22, base: 9201, seed: 23, pRepeat: 0.32, gap: { hours: 0.15, days: 0.4, weeks: 0.45 }, ch: { Portal: 2, Email: 2, Phone: 5, Chat: 1, "Walk-in": 0.5 }, pool: ["pos_freeze", "pos_receipt", "print_queue", "print_jam", "mail_sync", "laptop_slow", "access_share", "access_mfa"], power: 4,
      who: (n) => `e${n}@brindlecoast.example`, desc: (p, i, ch) => p.phr[i % p.phr.length], note: "store managers log many till and printer tickets; repeats often come back the next week" },
    { id: "HX", name: "Halvexa Insurance", emps: 22, base: 9301, seed: 37, pRepeat: 0.34, gap: { hours: 0.3, days: 0.45, weeks: 0.25 }, ch: { Portal: 3, Email: 1, Phone: 4, Chat: 2, "Walk-in": 2 }, pool: ["vpn_drop", "vpn_login", "mail_sync", "mail_quota", "laptop_slow", "laptop_dock", "access_share", "access_mfa", "print_queue"], power: 0,
      who: (n, ch) => (ch === "Phone" || ch === "Walk-in" ? String(n) : `u${n}@halvexa.example`),
      desc: (p, i, ch) => (ch === "Phone" || ch === "Walk-in" ? `${ch === "Phone" ? "user rang" : "walk-in"}: ${p.note[i % p.note.length]}` : p.phr[i % p.phr.length]),
      note: "phone and walk-in tickets carry the employee number, not the e-mail, and terse agent notes" },
  ];

  // ---------- Generate the ticket histories with gold links ----------
  function generate() {
    const tickets = []; let inst = 0, seq = 0;
    for (const C of CUSTOMERS) {
      const r = rng(C.seed), agents = Array.from({ length: 7 }, (_, i) => `${C.id} desk agent ${String(i + 1).padStart(2, "0")}`);
      const chOther = (ch) => pickW(r, Object.fromEntries(Object.entries(C.ch).filter(([k]) => k !== ch)));
      const add = (emp, p, ch, open, phrIdx, assignee, svc, instance, gold, kind) => {
        const t = { id: `${p.kind === "Request" ? "REQ" : "INC"}9${String(++seq).padStart(5, "0")}`, cust: C.id, emp, requester: C.who(emp, ch), channel: ch, service: svc, problem: p.id,
          text: C.desc(p, phrIdx, ch), opened: +open.toFixed(2), closed: +(open + 1 + r() * 30).toFixed(2), assignee, instance, gold: gold || null, plant: kind,
          lost: +(kind === "repeat" ? 1.5 + 6 * r() : 0.4 + 3.2 * r()).toFixed(1) };
        tickets.push(t); return t;
      };
      for (let k = 0; k < C.emps; k++) {
        const emp = C.base + k, power = k < C.power;
        const pool = power ? ["pos_freeze", "pos_receipt", "print_queue", "print_jam"] : C.pool;
        const nEp = power ? 7 : 2 + Math.floor(r() * 3);
        for (let e = 0; e < nEp; e++) {
          const p = PB[pick(r, pool)], ch = pickW(r, C.ch), i0 = Math.floor(r() * 5), id = ++inst;
          const A = add(emp, p, ch, r() * 78 * DAY + 8, i0, pick(r, agents), p.svc, id, null, "first");
          let prev = A, chainIdx = i0;
          // Planted repeat (and sometimes a second one): the fix did not hold.
          if (r() < C.pRepeat) for (let rep = 0; rep < (r() < 0.25 ? 2 : 1); rep++) {
            const band = pickW(r, C.gap), gapH = band === "hours" ? 0.5 + 11 * r() : band === "days" ? DAY * (1 + 5 * r()) : DAY * (7 + 14 * r());
            const ch2 = r() < 0.6 ? chOther(prev.channel) : prev.channel; chainIdx += 1 + Math.floor(r() * 2);
            const svc = ch2 === "Phone" && r() < 0.35 ? p.alt : p.svc, asg = r() < 0.7 ? pick(r, agents.filter((a) => a !== prev.assignee)) : prev.assignee;
            prev = add(emp, p, ch2, prev.closed + gapH, chainIdx, asg, svc, id, prev.id, "repeat");
          }
          // Look-alike: the same person, the same service, another symptom a few days later. Not a repeat.
          if (r() < (power ? 0.5 : 0.3)) { const s = PB[SIBLING[p.id]]; add(emp, s, pickW(r, C.ch), prev.closed + DAY * (0.3 + 7 * r()), Math.floor(r() * 5), pick(r, agents), s.svc, ++inst, null, "lookalike"); }
          // Recurrence: the same fault returns weeks after a real fix. A new problem, not a repeat.
          if (r() < 0.14) add(emp, p, pickW(r, C.ch), prev.closed + DAY * (24 + 16 * r()), Math.floor(r() * 5), pick(r, agents), p.svc, ++inst, null, "recurrence");
        }
      }
    }
    tickets.sort((a, b) => a.opened - b.opened);
    return tickets;
  }

  // ---------- Text: raw tokens and service-desk concepts ----------
  const STOP = new Set("a an the my i is on in to of and for at by since when after again every me it its this that from with not no cannot cant just keeps keep get getting does do during forever whenever there".split(" "));
  const toks = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
  const PHRASES = [["remote access", "vpn"], ["company network", "vpn"], ["remote conn", "vpn"], ["sign in", "login"], ["sign-in", "login"], ["two-factor", "mfa"], ["video call", "call"], ["cut out", "drop"], ["show up", "sync"], ["go dark", "black"], ["over its limit", "quota"], ["locks up", "freeze"], ["comes out", "print"], ["come out", "print"]];
  const CONCEPT = { vpn: "vpn", disconnecting: "drop", drops: "drop", dropping: "drop", dc: "drop", lost: "drop", connection: "drop", connected: "drop", stay: "drop", conn: "drop",
    login: "login", credentials: "login", password: "login", pw: "login", rejected: "login", wrong: "login",
    syncing: "sync", sync: "sync", updating: "sync", missing: "sync", new: "sync", mobile: "phone", phone: "phone",
    full: "quota", quota: "quota", exceeded: "quota", bounces: "quota", limit: "quota",
    slow: "slow", sluggish: "slow", freezing: "slow", minutes: "", v: "", start: "slow", laptop: "laptop", machine: "laptop", notebook: "laptop", computer: "laptop", pc: "laptop",
    monitor: "display", screens: "display", displays: "display", black: "display", flicker: "display", detected: "display", dock: "dock", docking: "dock",
    printer: "printer", print: "printer", copier: "printer", stuck: "queue", queue: "queue", pending: "queue", wait: "queue", jobs: "queue", job: "queue",
    jam: "jam", jammed: "jam", jamming: "jam", tray: "jam", paper: "jam",
    access: "denied", permission: "denied", denied: "denied", open: "denied", folder: "share", drive: "share", shared: "share", share: "share",
    authenticator: "mfa", mfa: "mfa", codes: "mfa", code: "mfa", prompt: "mfa", approval: "mfa",
    till: "till", checkout: "till", register: "till", pos: "till", freezes: "freeze", frozen: "freeze", freeze: "freeze", hangs: "freeze",
    receipt: "receipt", receipts: "receipt", blank: "receipt" };
  const SYMPTOM = new Set(["drop", "login", "sync", "quota", "slow", "display", "queue", "jam", "denied", "mfa", "freeze", "receipt"]);
  function concepts(s) { let x = " " + s.toLowerCase() + " "; for (const [a, b] of PHRASES) x = x.split(a).join(b); return new Set(toks(x).map((w) => (w in CONCEPT ? CONCEPT[w] : w)).filter(Boolean)); }
  const jac = (A, B) => { if (!A.size && !B.size) return 0; let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); };
  const personKey = (req) => (req.match(/\d{4,}/) || [req])[0];

  // ---------- Matcher versions: for each new ticket, the earlier closed ticket it repeats, or none ----------
  // Each returns { link, why } where why explains the rejection of a given candidate (used for the failure list).
  const VERSIONS = [
    { key: "v1", name: "v1 rule", desc: "same requester field, same service, opened within 3 days of the earlier ticket's closure",
      test(A, B) { const g = (B.opened - A.closed) / DAY;
        if (A.requester !== B.requester) return { ok: false, why: `requester field differs (${A.requester} vs ${B.requester})` };
        if (A.service !== B.service) return { ok: false, why: `service differs (${A.service} vs ${B.service})` };
        if (g > 3) return { ok: false, why: `gap ${g.toFixed(1)} days > 3` };
        return { ok: true, score: 1 - g / 100 }; } },
    { key: "v2", name: "v2 text", desc: "same requester field, word overlap (Jaccard) ≥ 0.25, within 14 days; tuned on Quorvia's tickets",
      test(A, B) { const g = (B.opened - A.closed) / DAY, s = jac(new Set(toks(A.text)), new Set(toks(B.text)));
        if (A.requester !== B.requester) return { ok: false, why: `requester field differs (${A.requester} vs ${B.requester})` };
        if (g > 14) return { ok: false, why: `gap ${g.toFixed(1)} days > 14` };
        if (s < 0.25) return { ok: false, why: `word overlap ${s.toFixed(2)} < 0.25` };
        return { ok: true, score: s }; } },
    { key: "v3", name: "v3 concepts", desc: "", test: null },
  ];
  function makeV3(cfg) {
    return { key: "v3", name: "v3 concepts", desc: `same person (employee number taken from any requester format)${cfg.sameSvc ? ", same service" : ""}, service-desk concept overlap ≥ ${cfg.thr.toFixed(2)}, no conflicting symptom, within ${cfg.win} days`,
      test(A, B) { const g = (B.opened - A.closed) / DAY, ca = concepts(A.text), cb = concepts(B.text), s = jac(ca, cb);
        const sa = [...ca].filter((x) => SYMPTOM.has(x)), sb = [...cb].filter((x) => SYMPTOM.has(x));
        if (personKey(A.requester) !== personKey(B.requester)) return { ok: false, why: "different person" };
        if (cfg.sameSvc && A.service !== B.service) return { ok: false, why: `service differs (${A.service} vs ${B.service})` };
        if (g > cfg.win) return { ok: false, why: `gap ${g.toFixed(1)} days > ${cfg.win}` };
        if (sa.length && sb.length && !sa.some((x) => sb.includes(x))) return { ok: false, why: `symptoms conflict (${sa.join("/")} vs ${sb.join("/")})` };
        if (s < cfg.thr) return { ok: false, why: `concept overlap ${s.toFixed(2)} < ${cfg.thr.toFixed(2)}` };
        return { ok: true, score: s + (sa.length && sb.length ? 0.2 : 0) - g / 1000 }; } };
  }
  function run(tickets, V) {
    const byCust = {}, pred = {};
    for (const B of tickets) {
      const cands = (byCust[B.cust] || []).filter((A) => A.closed <= B.opened);
      let best = null; for (const A of cands) { const t = V.test(A, B); if (t.ok && (!best || t.score > best.score)) best = { id: A.id, score: t.score }; }
      pred[B.id] = best ? best.id : null; (byCust[B.cust] = byCust[B.cust] || []).push(B);
    }
    return pred;
  }

  // ---------- Scoring ----------
  const gapBand = (h) => (h < DAY ? "under 1 day" : h < 7 * DAY ? "1 to 7 days" : "7 days or more");
  function score(tickets, pred) {
    const T = Object.fromEntries(tickets.map((t) => [t.id, t]));
    const z = () => ({ gold: 0, caught: 0, fm: 0, lostGold: 0, lostOk: 0, lostBad: 0 });
    const all = z(), cust = {}, chan = {}, gap = {}, sw = {}, misses = [], falses = [];
    for (const B of tickets) {
      const p = pred[B.id], ok = p && T[p].instance === B.instance, keys = [all, cust[B.cust] = cust[B.cust] || z(), chan[B.channel] = chan[B.channel] || z()];
      if (B.gold) { const A = T[B.gold], g = gapBand(B.opened - A.closed), s = A.channel === B.channel ? "same channel" : "channel changed";
        keys.push(gap[g] = gap[g] || z(), sw[s] = sw[s] || z());
        for (const k of keys) { k.gold++; k.lostGold += B.lost; if (ok) k.caught++; } if (!ok) misses.push(B); }
      if (p && ok) for (const k of keys.slice(0, 3)) k.lostOk += B.lost;
      if (p && !ok) { for (const k of keys.slice(0, 3)) { k.fm++; k.lostBad += B.lost; } falses.push(B); }
    }
    return { all, cust, chan, gap, sw, misses, falses };
  }

  // ---------- Rendering ----------
  const COL = { v1: "#8b93a7", v2: "#c08a2c", v3: "#2f5bea" };
  let TICKETS, TAB = "v3";
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
  function bars(res, versions) {
    const W = 640, H = 210, L = 40, B = 34, T = 14, groups = CUSTOMERS.map((c) => c.id), gw = (W - L - 10) / groups.length, bw = gw / (versions.length + 1.5);
    const y = (v) => T + (1 - v) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Share of planted repeats caught, by customer and matcher version">`;
    for (let i = 0; i <= 4; i++) s += `<line x1="${L}" x2="${W - 10}" y1="${y(i / 4)}" y2="${y(i / 4)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(i / 4) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${i * 25}%</text>`;
    groups.forEach((g, gi) => {
      versions.forEach((V, vi) => { const c = res[V.key].cust[g], v = c.gold ? c.caught / c.gold : 0, x = L + gi * gw + bw * (0.75 + vi);
        s += `<rect x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw * 0.86).toFixed(1)}" height="${(y(0) - y(v)).toFixed(1)}" fill="${COL[V.key]}" rx="2"/><text x="${(x + bw * 0.43).toFixed(1)}" y="${(y(v) - 4).toFixed(1)}" font-size="10.5" text-anchor="middle" fill="#17181c">${Math.round(100 * v)}%</text>`; });
      s += `<text x="${(L + gi * gw + gw / 2).toFixed(1)}" y="${H - 12}" font-size="12" text-anchor="middle" fill="#5d6170">${esc(CUSTOMERS[gi].name)}</text>`;
    });
    return s + `</svg><div class="row small" style="gap:14px">${versions.map((V) => `<span><span style="display:inline-block;width:12px;height:10px;border-radius:2px;background:${COL[V.key]};vertical-align:middle"></span> ${esc(V.name)}</span>`).join("")}</div>`;
  }
  function split(res, versions, field, keys) {
    return `<table><tr><th></th>${versions.map((V) => `<th>${esc(V.name)}: caught</th><th>false</th>`).join("")}</tr>${keys.map((k) => `<tr><td>${esc(k)}</td>${versions.map((V) => { const c = res[V.key][field][k] || { gold: 0, caught: 0, fm: 0 }; return `<td class="mono">${c.caught}/${c.gold} <span class="note">${pct(c.caught, c.gold)}</span></td><td class="mono">${field === "gap" || field === "sw" ? "" : c.fm}</td>`; }).join("")}</tr>`).join("")}</table>`;
  }
  function tcard(t, label) {
    return `<div style="flex:1;min-width:250px"><div class="meta">${label} · <span class="mono">${t.id}</span> · ${esc(t.channel)} · ${esc(t.service)}</div><div>‘${esc(t.text)}’</div><div class="meta">requester <span class="mono">${esc(t.requester)}</span> · ${esc(t.assignee)} · opened ${when(t.opened)}${label === "earlier" ? ` · closed ${when(t.closed)}` : ` · lost time ${hm(t.lost)}`}</div></div>`;
  }
  function render() {
    const cfg = { win: +document.getElementById("hsg-win").value, thr: +document.getElementById("hsg-thr").value, sameSvc: document.getElementById("hsg-svc").checked };
    document.getElementById("hsg-win-v").textContent = cfg.win; document.getElementById("hsg-thr-v").textContent = cfg.thr.toFixed(2);
    const versions = [VERSIONS[0], VERSIONS[1], makeV3(cfg)], res = {}, preds = {};
    for (const V of versions) { preds[V.key] = run(TICKETS, V); res[V.key] = score(TICKETS, preds[V.key]); }
    const g = res.v1.all;
    const plants = TICKETS.reduce((m, t) => ((m[t.plant] = (m[t.plant] || 0) + 1), m), {});
    document.getElementById("hsg-set").innerHTML = `<b>${TICKETS.length}</b> tickets from ${CUSTOMERS.reduce((a, c) => a + c.emps, 0)} employees at three invented customers over ${Math.ceil(Math.max(...TICKETS.map((t) => t.closed)) / DAY / 7)} weeks · <b>${g.gold}</b> planted repeats (gold links) · <b>${plants.lookalike || 0}</b> look-alikes (same person and service, another symptom) · <b>${plants.recurrence || 0}</b> recurrences after a real fix · ${hm(g.lostGold)} of lost time reported on the repeats`;
    document.getElementById("hsg-sum").innerHTML = `<table><tr><th>Version</th><th>What it does</th><th>Repeats caught</th><th>False matches</th><th>Precision</th><th>Lost time attributed</th><th>of which wrong</th><th>Lost time missed</th></tr>${versions.map((V) => { const a = res[V.key].all; return `<tr><td><b>${esc(V.name)}</b></td><td class="small">${esc(V.desc)}</td><td class="mono">${a.caught}/${a.gold} <span class="pill ${a.caught / a.gold >= 0.8 ? "good" : a.caught / a.gold >= 0.5 ? "warn" : "bad"}">${pct(a.caught, a.gold)}</span></td><td class="mono">${a.fm}</td><td class="mono">${pct(a.caught, a.caught + a.fm)}</td><td class="mono">${hm(a.lostOk + a.lostBad)}</td><td class="mono">${hm(a.lostBad)}</td><td class="mono">${hm(a.lostGold - a.lostOk)}</td></tr>`; }).join("")}</table>`;
    document.getElementById("hsg-chart").innerHTML = bars(res, versions);
    document.getElementById("hsg-cust").innerHTML = split(res, versions, "cust", CUSTOMERS.map((c) => c.id)).replace(/<td>(QV|BC|HX)<\/td>/g, (m, id) => `<td>${esc(CUSTOMERS.find((c) => c.id === id).name)}</td>`);
    document.getElementById("hsg-chan").innerHTML = split(res, versions, "chan", CHANNELS);
    document.getElementById("hsg-gap").innerHTML = split(res, versions, "gap", ["under 1 day", "1 to 7 days", "7 days or more"]) + split(res, versions, "sw", ["same channel", "channel changed"]).replace("<table>", '<table style="margin-top:8px">');
    document.getElementById("hsg-tabs").innerHTML = versions.map((V) => `<button data-k="${V.key}" class="${V.key === TAB ? "on" : ""}">${esc(V.name)}</button>`).join("");
    document.querySelectorAll("#hsg-tabs button").forEach((b) => (b.onclick = () => { TAB = b.dataset.k; render(); }));
    const V = versions.find((v) => v.key === TAB), R = res[TAB], T = Object.fromEntries(TICKETS.map((t) => [t.id, t]));
    const missH = R.misses.map((B) => { const A = T[B.gold], why = V.test(A, B); const other = preds[TAB][B.id] ? ` · linked to ${preds[TAB][B.id]} instead` : "";
      return `<div class="case fail"><div class="row" style="justify-content:space-between"><span><span class="pill bad">missed repeat</span> <span class="small">${esc(CUSTOMERS.find((c) => c.id === B.cust).name)} · gap ${dur(B.opened - A.closed)}</span></span><span class="small note">${esc(why.ok ? "passes the test but another candidate scored higher" : why.why)}${other}</span></div><div class="row" style="align-items:flex-start;margin-top:6px">${tcard(A, "earlier")}${tcard(B, "new")}</div></div>`; });
    const falseH = R.falses.map((B) => { const A = T[preds[TAB][B.id]], kind = B.gold ? "linked to the wrong earlier ticket" : B.plant === "lookalike" ? "look-alike: same service, another symptom" : B.plant === "recurrence" ? "recurrence after a real fix" : B.problem === A.problem ? "same fault, separate incident" : "a different problem from the same person";
      return `<div class="case fail"><div class="row" style="justify-content:space-between"><span><span class="pill warn">false match</span> <span class="small">${esc(kind)} · ${esc(CUSTOMERS.find((c) => c.id === B.cust).name)} · gap ${dur(B.opened - A.closed)}</span></span><span class="small note">${hm(B.lost)} of lost time wrongly blamed on an early closure</span></div><div class="row" style="align-items:flex-start;margin-top:6px">${tcard(A, "earlier")}${tcard(B, "new")}</div></div>`; });
    document.getElementById("hsg-fails").innerHTML = `<p class="small note" style="margin:0 0 6px">${esc(V.name)}: ${R.misses.length} missed repeats and ${R.falses.length} false matches.</p>` + (falseH.concat(missH).join("") || '<p class="note">No failures.</p>');
  }
  window.addEventListener("DOMContentLoaded", () => {
    TICKETS = generate();
    ["hsg-win", "hsg-thr", "hsg-svc"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("hsg-svc").onchange = render;
    document.getElementById("hsg-dl").onclick = () => {
      const data = TICKETS.map(({ id, cust, requester, channel, service, text, opened, closed, assignee, lost, gold, plant }) => ({ id, customer: CUSTOMERS.find((c) => c.id === cust).name, requester, channel, service, description: text, opened: new Date(T0 + opened * 3600e3).toISOString().slice(0, 16), closed: new Date(T0 + closed * 3600e3).toISOString().slice(0, 16), assignee, reported_lost_time_h: lost, repeat_of: gold, planted_as: plant }));
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ note: "Synthetic test set. All customers, people and tickets are invented.", tickets: data }, null, 1)], { type: "application/json" })); a.download = "repeat-ticket-test-set.json"; a.click();
    };
    render();
  });
})();
