/* Proposal engagement signal test set (demo). Five synthetic hotel proposals (MICE, corporate, leisure) and 14 view
   sessions on their share links, each scripted by hand with who really opened it, how long they really read each
   section and whether a follow-up alert should fire. The raw event log each script produces is fed to analytics
   rule sets (v1.0, v2.0 and your own), which are scored on real opens counted, bot and internal opens filtered,
   reader attribution, attention per section and follow-up alerts. All hotels, clients and sessions are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const M = 60, H = 3600, D = 86400;
  const ENGAGED_S = 60, REOPEN_D = 7; // simplified placeholders for "read it properly" and "came back after a while"

  // Proposals. Hotels and clients are invented coinages; lostAt is a synthetic CRM status (seconds after sending).
  const PROPOSALS = {
    P1: { kind: "MICE", hotel: "Quarnveld Lakeside Hotel", client: "Quillfernix Bio", what: "3-day sales kickoff, 120 delegates", lostAt: null,
      sections: [["cover", "Cover"], ["meet", "Meeting rooms"], ["tour", "360° tour"], ["floor", "Floor plans"], ["cater", "Catering"], ["offer", "Offer & rates"], ["sign", "eSignature"]] },
    P2: { kind: "Corporate", hotel: "Brimtollow Central Hotel", client: "Tollundrax Freight", what: "2027 corporate rate offer, about 900 room nights", lostAt: null,
      sections: [["cover", "Cover"], ["loc", "Location"], ["rooms", "Rooms"], ["rate", "Corporate rate offer"], ["meet", "Meeting rooms"], ["sign", "eSignature"]] },
    P3: { kind: "Leisure", hotel: "Solvennic Bay Resort", client: "Wedding party W-93", what: "wedding weekend, 300 guests", lostAt: null,
      sections: [["cover", "Cover"], ["suites", "Rooms & suites"], ["tour", "360° tour"], ["dining", "Dining"], ["pkg", "Package & price"], ["sign", "eSignature"]] },
    P4: { kind: "Corporate", hotel: "Kestrovane Airport Hotel", client: "Penderwixt Audit", what: "training days, 40 rooms a night", lostAt: 9 * D,
      sections: [["cover", "Cover"], ["rooms", "Rooms"], ["meet", "Meeting rooms"], ["rate", "Offer & rates"], ["sign", "eSignature"]] },
    P5: { kind: "MICE", hotel: "Orlavikk Fjord Hotel", client: "Marrowlyn Games", what: "board offsite, 25 guests", lostAt: null,
      sections: [["cover", "Cover"], ["meet", "Meeting rooms"], ["tour", "360° tour"], ["cater", "Catering"], ["offer", "Offer & rates"], ["sign", "eSignature"]] },
  };

  // Sessions on the share links. at = seconds after the proposal email was delivered. nt = network type.
  // Script steps: read (a person reads, input every 3-12 s), glance (reads without touching), probe (scanner fetch, no input),
  // skim (scanner click-through, one synthetic click per section), tour [load s, read s], stall [s, max load] (360° tour never
  // finishes loading), away (tab visible, nobody there), hidden (tab in background).
  // truth = the hand marks: who really viewed it, which real person (reader), and which alert should fire.
  const SESSIONS = [
    { id: "S01", p: "P1", at: 7, ua: "LinkSievr-Scan/9.0 (fictional mail scanner)", net: "Mail-security cloud", nt: "cloud", dev: "D-901", team: false,
      script: [["probe", "cover", 1.5]], truth: { viewer: "link scanner", reader: null, alert: "none" },
      trap: "The client's mail security fetches every link 7 seconds after delivery. Nobody has read anything yet." },
    { id: "S02", p: "P1", at: 12 * M, ua: "Mobile Safari (phone)", net: "Mobile carrier", nt: "mobile", dev: "D-930", team: true,
      script: [["read", "cover", 10], ["read", "meet", 20], ["tour", 3, 15], ["read", "floor", 10], ["read", "cater", 10], ["read", "offer", 25]],
      truth: { viewer: "internal preview", reader: null, alert: "none" },
      trap: "The hotel's sales manager checks the link on a phone over mobile data. It is a real read, but not by the client." },
    { id: "S03", p: "P1", at: 2 * H + 40 * M, ua: "Chrome (Windows laptop)", net: "Quillfernix office A", nt: "office", dev: "D-911", team: false,
      script: [["read", "cover", 18], ["read", "meet", 140], ["tour", 4, 85], ["read", "floor", 55], ["read", "cater", 40], ["read", "offer", 175], ["read", "sign", 12]],
      truth: { viewer: "client contact", reader: "planner", alert: "engaged" },
      trap: "A genuine engaged read by the event planner. The alert should fire and point at the offer." },
    { id: "S04", p: "P1", at: D + 2 * H, ua: "Edge (Windows laptop)", net: "Quillfernix office B", nt: "office", dev: "D-914", team: false,
      script: [["read", "cover", 8], ["read", "offer", 230], ["read", "cater", 35], ["read", "sign", 10]],
      truth: { viewer: "forwarded colleague", reader: "procurement", alert: "engaged" },
      trap: "The planner forwarded the email to a procurement colleague. Same link, different person." },
    { id: "S05", p: "P1", at: 12 * D + 3 * H, ua: "Mobile Safari (phone)", net: "Mobile carrier", nt: "mobile", dev: "D-912", team: false,
      script: [["read", "offer", 95], ["read", "meet", 30]],
      truth: { viewer: "client contact", reader: "planner", alert: "reopen" },
      trap: "The planner comes back 12 days later on a phone. Same person on a new device, and the deal is still open." },
    { id: "S06", p: "P2", at: 41, ua: "Chrome (Windows, normal-looking)", net: "Cloud data centre", nt: "cloud", dev: "D-902", team: false,
      script: [["skim", "cover", 1.2], ["skim", "loc", 1.2], ["skim", "rooms", 1.2], ["skim", "rate", 1.2], ["skim", "meet", 1.2], ["skim", "sign", 1.2]],
      truth: { viewer: "link scanner", reader: null, alert: "none" },
      trap: "A sandbox scanner with an ordinary browser name clicks through every section from a data centre." },
    { id: "S07", p: "P2", at: 75, ua: "Chrome (Android phone)", net: "Mobile carrier", nt: "mobile", dev: "D-921", team: false,
      script: [["glance", "cover", 25]],
      truth: { viewer: "client contact", reader: "travel", alert: "none" },
      trap: "The travel manager opens it on a phone 75 seconds after delivery and reads the cover without touching the screen. A real open, too short for an engaged-read alert." },
    { id: "S08", p: "P2", at: 20 * H, ua: "Chrome (Mac laptop)", net: "Tollundrax HQ", nt: "office", dev: "D-922", team: false,
      script: [["read", "cover", 10], ["read", "rooms", 60], ["read", "rate", 120], ["read", "meet", 40], ["away", 9 * H], ["read", "meet", 30], ["read", "sign", 8]],
      truth: { viewer: "client contact", reader: "travel", alert: "engaged" },
      trap: "The same travel manager reads properly on a laptop, then leaves the tab open on the meeting-room page overnight." },
    { id: "S09", p: "P3", at: 5 * H, ua: "Safari (tablet)", net: "Guest Wi-Fi at another hotel", nt: "guestwifi", dev: "D-941", team: false,
      script: [["read", "cover", 15], ["read", "suites", 70], ["stall", 110, 0.45], ["read", "dining", 40], ["read", "pkg", 90]],
      truth: { viewer: "client contact", reader: "couple", alert: "engaged" },
      trap: "The client reads on slow hotel Wi-Fi. The 360° tour stalls at 45% loaded; they wait, tap, and move on." },
    { id: "S10", p: "P3", at: 2 * D + 4 * H, ua: "Safari (tablet)", net: "Home broadband", nt: "home", dev: "D-941", team: false,
      script: [["read", "pkg", 60], ["hidden", 25 * M], ["read", "pkg", 30], ["read", "sign", 20]],
      truth: { viewer: "client contact", reader: "couple", alert: "none" },
      trap: "Same tablet at home two days later; the tab sits in the background for 25 minutes mid-read. No new alert is due." },
    { id: "S11", p: "P4", at: D + H, ua: "Firefox (Windows laptop)", net: "Penderwixt office", nt: "office", dev: "D-951", team: false,
      script: [["read", "cover", 12], ["read", "meet", 80], ["read", "rooms", 45], ["read", "rate", 110]],
      truth: { viewer: "client contact", reader: "booker", alert: "engaged" },
      trap: "A genuine engaged read on day 1." },
    { id: "S12", p: "P4", at: 16 * D, ua: "Firefox (Windows laptop)", net: "Penderwixt office", nt: "office", dev: "D-951", team: false,
      script: [["read", "rate", 90], ["read", "meet", 20]],
      truth: { viewer: "client contact", reader: "booker", alert: "none" },
      trap: "The client reopens on day 16. The deal was marked lost on day 9, so a 'they came back' alert sends the salesperson after a closed deal." },
    { id: "S13", p: "P5", at: 3 * M, ua: "Chrome (Windows desktop)", net: "Hotel sales office", nt: "hotel", dev: "D-960", team: true,
      script: [["read", "cover", 15], ["read", "meet", 25], ["tour", 3, 20], ["read", "offer", 30]],
      truth: { viewer: "internal preview", reader: null, alert: "none" },
      trap: "The salesperson checks the link from the hotel office right after sending." },
    { id: "S14", p: "P5", at: 6 * H, ua: "Chrome (Mac laptop)", net: "Marrowlyn studio", nt: "office", dev: "D-961", team: false,
      script: [["read", "cover", 20], ["read", "meet", 95], ["tour", 4, 60], ["read", "cater", 30], ["read", "offer", 140], ["read", "sign", 15]],
      truth: { viewer: "client contact", reader: "assistant", alert: "engaged" },
      trap: "A genuine engaged read, 360° tour included." },
  ];
  const EXTERNAL = (v) => v === "client contact" || v === "forwarded colleague";

  // Turn a hand-written script into the raw event log an analytics backend would receive, plus the gold attention.
  function build(S, r) {
    const ev = [[0, "open", S.ua]]; const gold = {}; let t = 0, cur = null;
    const r1 = (x) => Math.round(x * 10) / 10;
    const view = (sec) => { if (cur !== sec) { ev.push([r1(t), "view", sec]); cur = sec; } };
    const inputs = (dur) => { const end = t + dur; let u = t + 3 + 9 * r(); while (u < end - 1) { ev.push([r1(u), "input", null]); u += 3 + 9 * r(); } t = end; ev.push([r1(t), "input", null]); };
    for (const st of S.script) {
      const k = st[0];
      if (k === "read") { view(st[1]); inputs(st[2]); gold[st[1]] = (gold[st[1]] || 0) + st[2]; }
      else if (k === "glance") { view(st[1]); t += st[2]; gold[st[1]] = (gold[st[1]] || 0) + st[2]; }
      else if (k === "probe") { view(st[1]); t += st[2]; }
      else if (k === "skim") { view(st[1]); t += st[2]; ev.push([r1(t), "input", "click"]); }
      else if (k === "tour") { view("tour"); const L = st[1]; ev.push([r1(t + 0.3 * L), "load", 0.3], [r1(t + 0.6 * L), "load", 0.6], [r1(t + L), "load", 1]); t += L; inputs(st[2]); gold.tour = (gold.tour || 0) + st[2]; }
      else if (k === "stall") { view("tour"); const dur = st[1], max = st[2], n = Math.round(max / 0.05); const t0 = t; for (let i = 1; i <= n; i++) ev.push([r1(t0 + (0.7 * dur * i) / n), "load", +(0.05 * i).toFixed(2)]); inputs(dur); }
      else if (k === "away") t += st[1];
      else if (k === "hidden") { ev.push([r1(t), "hide", null]); t += st[1]; ev.push([r1(t), "show", null]); }
    }
    ev.push([r1(t), "end", null]);
    ev.sort((a, b) => a[0] - b[0] || (a[1] === "end") - (b[1] === "end"));
    return { events: ev, gold: EXTERNAL(S.truth.viewer) ? gold : {} };
  }
  const DATA = {}; SESSIONS.forEach((S, i) => (DATA[S.id] = build(S, rng(9301 + 17 * i))));

  // Analytics rule sets. v1.0 and v2.0 are synthetic releases with different mistakes; "Your rules" starts as a copy of v2.0.
  const VERSIONS = {
    "v1.0 (counts every open)": { ua: false, cloud: false, fast: false, fastS: 120, office: false, team: false, reader: "token", att: "wall", cap: 15, tourLoaded: false, thr: 0, suppress: false },
    "v2.0 (scanner + office filters)": { ua: true, cloud: false, fast: true, fastS: 120, office: true, team: false, reader: "device", att: "visible", cap: 15, tourLoaded: false, thr: 60, suppress: false },
  };
  const OWN = "Your rules";
  let own = Object.assign({}, VERSIONS["v2.0 (scanner + office filters)"]);

  // Attention per section from the event log under a rule set; also when cumulative attention crosses the alert threshold.
  function attention(ev, V) {
    const att = {}; let sec = null, vis = true, loaded = 0, cum = 0, cross = null;
    for (let i = 0; i < ev.length - 1; i++) {
      const [t, k, a] = ev[i];
      if (k === "view") { sec = a; loaded = 0; }
      if (k === "hide") vis = false;
      if (k === "show") vis = true;
      if (k === "load") loaded = a;
      const dt = ev[i + 1][0] - t;
      if (!sec || dt <= 0) continue;
      let c = dt;
      if (V.att !== "wall" && !vis) c = 0;
      if (V.att === "active") c = Math.min(c, V.cap);
      if (V.tourLoaded && sec === "tour" && loaded < 0.9) c = 0;
      if (c > 0) { att[sec] = (att[sec] || 0) + c; if (cross === null && cum + c >= V.thr) cross = t + Math.max(0, V.thr - cum); cum += c; }
    }
    return { att, total: cum, cross };
  }
  const topOf = (att, P) => { let best = "", bv = 0; for (const [k] of P.sections) if ((att[k] || 0) > bv) { bv = att[k]; best = k; } return best; };
  const labelOf = (P, k) => (P.sections.find((s) => s[0] === k) || [k, k || "nothing"])[1];

  // Run one rule set over every session, proposal by proposal in time order.
  function analyse(V) {
    const out = {};
    for (const pid of Object.keys(PROPOSALS)) {
      const P = PROPOSALS[pid]; const st = { devs: {}, nets: {}, r1net: null, n: 0, seen: {}, alerted: {} };
      const r1 = () => { if (!st.n) st.n = 1; return "R1"; }, fresh = () => "R" + ++st.n;
      for (const S of SESSIONS.filter((s) => s.p === pid).sort((a, b) => a.at - b.at)) {
        const ev = DATA[S.id].events; const hasInput = ev.some((e) => e[1] === "input");
        let drop = null, why = "";
        if (V.ua && /scan|bot|headless|crawler/i.test(S.ua)) { drop = "link scanner"; why = "known scanner user agent"; }
        else if (V.cloud && S.nt === "cloud") { drop = "link scanner"; why = "data-centre network"; }
        else if (V.fast && S.at <= V.fastS && !hasInput) { drop = "link scanner"; why = `opened within ${V.fastS} s with no input`; }
        else if (V.office && S.nt === "hotel") { drop = "internal preview"; why = "hotel office network"; }
        else if (V.team && S.team) { drop = "internal preview"; why = "team login on the device"; }
        if (drop) { out[S.id] = { counted: false, viewer: drop, why, att: {}, total: 0, alert: "none", top: "", reader: null, alertAt: null }; continue; }
        let rd;
        if (V.reader === "token") rd = r1();
        else if (st.devs[S.dev]) rd = st.devs[S.dev];
        else if (V.reader === "device") rd = st.n ? fresh() : r1();
        else if (S.nt === "mobile") rd = r1();
        else if (st.nets[S.net]) rd = st.nets[S.net];
        else if (!st.r1net) rd = r1();
        else rd = fresh();
        st.devs[S.dev] = st.devs[S.dev] || rd;
        if (S.nt !== "mobile") { st.nets[S.net] = st.nets[S.net] || rd; if (rd === "R1" && !st.r1net) st.r1net = S.net; }
        const a = attention(ev, V); const open = !V.suppress || P.lostAt == null || S.at < P.lostAt;
        let alert = "none", alertAt = null; const last = st.seen[rd];
        if (open) {
          if (last != null && S.at - last >= REOPEN_D * D) { alert = "reopen"; alertAt = S.at; }
          else if (!st.alerted[rd] && a.total >= V.thr && a.cross !== null) { alert = "engaged"; alertAt = S.at + a.cross; st.alerted[rd] = true; }
        }
        st.seen[rd] = S.at;
        out[S.id] = { counted: true, viewer: rd === "R1" ? "client contact" : "forwarded colleague", reader: rd, why: "", att: a.att, total: a.total, alert, alertAt, top: alert === "none" ? "" : topOf(a.att, PROPOSALS[S.p]) };
      }
    }
    return out;
  }

  const gold = (S) => { const g = DATA[S.id].gold; const tot = Object.values(g).reduce((x, y) => x + y, 0); return { att: g, total: tot, top: S.truth.alert === "none" ? "" : topOf(g, PROPOSALS[S.p]) }; };
  const TOL = (g) => Math.max(15, 0.2 * g);

  // Score one rule set against the hand marks.
  function score(V) {
    const res = analyse(V); const rows = [];
    const sum = { ext: 0, tp: 0, fn: 0, nonExt: 0, fp: 0, readerOk: 0, alertsOk: 0, absErr: 0, nSec: 0, fakeS: 0, wrongMoment: 0, wrongPerson: 0, wrongMsg: 0, missed: 0, goldAlerts: 0 };
    for (const S of SESSIONS) {
      const P = PROPOSALS[S.p], g = gold(S), v = res[S.id], ext = EXTERNAL(S.truth.viewer), issues = [];
      if (ext) { sum.ext++; if (v.counted) sum.tp++; else { sum.fn++; issues.push(`real open dropped (${v.why})`); } }
      else { sum.nonExt++; if (v.counted) { sum.fp++; sum.fakeS += v.total; issues.push(`${S.truth.viewer} counted as a real open`); } }
      if (ext) { if (v.viewer === S.truth.viewer) sum.readerOk++; else if (v.counted) issues.push(`reader: ${v.viewer}, really ${S.truth.viewer}`); }
      if (ext) for (const [k] of P.sections) {
        const e = Math.abs((v.att[k] || 0) - (g.att[k] || 0)); sum.absErr += e; sum.nSec++;
        if (e > TOL(g.att[k] || 0)) issues.push(`${labelOf(P, k)}: ${fmt(v.att[k] || 0)} counted, ${fmt(g.att[k] || 0)} real`);
      }
      const ga = S.truth.alert; if (ga !== "none") sum.goldAlerts++;
      let alertOk = false, alertNote = "";
      if (ga === "none" && v.alert === "none") alertOk = true;
      else if (ga === "none") { sum.wrongMoment++; alertNote = !ext ? `alert fired on the ${S.truth.viewer} open` : P.lostAt != null && S.at >= P.lostAt ? "alert fired after the deal was marked lost" : "alert fired when none was due"; }
      else if (v.alert === "none") { sum.missed++; alertNote = "alert missed"; }
      else if (v.alert !== ga) { sum.wrongMoment++; alertNote = `${v.alert} alert, should be ${ga}`; }
      else if (v.viewer !== S.truth.viewer) { sum.wrongPerson++; alertNote = `alert names the ${v.viewer}, really the ${S.truth.viewer}`; }
      else if (v.top !== g.top) { sum.wrongMsg++; alertNote = `alert says they focused on ${labelOf(P, v.top)}, really ${labelOf(P, g.top)}`; }
      else alertOk = true;
      if (alertOk) sum.alertsOk++; else issues.push(alertNote);
      rows.push({ S, P, g, v, ext, issues, pass: !issues.length, alertOk });
    }
    return { rows, sum, res };
  }

  function fmt(s) {
    s = Math.round(s);
    if (s < 60) return s + " s";
    if (s < H) return Math.floor(s / 60) + " m" + (s % 60 ? " " + (s % 60) + " s" : "");
    if (s < D) return Math.floor(s / H) + " h " + Math.round((s % H) / 60) + " m";
    return Math.floor(s / D) + " d " + Math.round((s % D) / H) + " h";
  }
  const at = (s) => "+" + fmt(s);
  const alertText = (S, a, viewer, top) => a === "none" ? "none" : `${a === "engaged" ? "engaged read" : `came back after ${REOPEN_D}+ days`} · ${viewer} · ${labelOf(PROPOSALS[S.p], top)}`;

  // ---------- UI ----------
  let current = "v2.0 (scanner + office filters)", selected = "S08";
  const $ = (id) => document.getElementById(id);
  const V = () => (current === OWN ? own : VERSIONS[current]);

  function rulesHtml(v, ro) {
    const dis = ro ? " disabled" : "";
    const cb = (k, txt) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-k="${k}"${v[k] ? " checked" : ""}${dis}> ${txt}</label>`;
    const sel = (k, opts) => `<select data-k="${k}"${dis}>${opts.map(([val, txt]) => `<option value="${val}"${v[k] === val ? " selected" : ""}>${esc(txt)}</option>`).join("")}</select>`;
    return `<div class="grid3">
      <div><div class="label">Bot and internal filters</div>${cb("ua", "Drop known scanner user agents")}${cb("cloud", "Drop data-centre networks")}${cb("fast", `Drop opens within <b data-v="fastS">${v.fastS}</b> s of delivery with no input`)}<input type="range" data-k="fastS" min="10" max="600" step="10" value="${v.fastS}" style="width:100%"${dis}>${cb("office", "Drop the hotel office network")}${cb("team", "Drop devices with a team login")}</div>
      <div><div class="label">Who is reading</div>${sel("reader", [["token", "One reader per share link"], ["device", "Each new device is a new reader"], ["devnet", "New device on a new non-mobile network is a new reader"]])}
        <div class="label" style="margin-top:12px">Attention time</div>${sel("att", [["wall", "Time between section changes"], ["visible", "Only while the tab is visible"], ["active", "Visible, and at most N s after the last input"]])}
        <label class="small" style="display:block;margin-top:6px">N = <b data-v="cap">${v.cap}</b> s<input type="range" data-k="cap" min="5" max="120" step="5" value="${v.cap}" style="width:100%"${dis}></label>${cb("tourLoaded", "360° tour counts only once it is 90% loaded")}</div>
      <div><div class="label">Follow-up alerts</div><label class="small" style="display:block">Engaged-read alert after <b data-v="thr">${v.thr}</b> s of attention<input type="range" data-k="thr" min="0" max="300" step="10" value="${v.thr}" style="width:100%"${dis}></label>
        <div class="small note" style="margin:4px 0 8px">A known reader who comes back after ${REOPEN_D} or more days triggers a 'came back' alert.</div>${cb("suppress", "No alerts on proposals marked lost")}
        ${ro ? `<div class="note small" style="margin-top:8px">This release is fixed. Open <b>${OWN}</b> to change the rules.</div>` : `<button class="btn small ghost" id="sdt-copy" style="margin-top:8px">Reset to v2.0</button>`}</div></div>`;
  }

  function stat(label, big, note, bad) { return `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--ink)"}">${big}</div><div class="note small">${note}</div></div>`; }

  function chart(S, g, v) {
    const P = PROPOSALS[S.p]; const rows = P.sections; const maxG = Math.max(30, ...rows.map(([k]) => g.att[k] || 0)); const xmax = maxG * 1.6;
    const W = 460, L = 120, bw = W - L - 70, rh = 30; const h = rows.length * rh + 26;
    let s = `<svg viewBox="0 0 ${W} ${h}" width="100%" role="img" aria-label="Real versus counted attention per section"><text x="${L}" y="12" font-size="11" fill="currentColor" opacity=".7">grey: real attention (hand marked) · colour: counted by this release</text>`;
    rows.forEach(([k, lab], i) => {
      const y = 22 + i * rh, gv = g.att[k] || 0, vv = v.att[k] || 0; const over = vv > xmax; const bad = Math.abs(vv - gv) > TOL(gv);
      s += `<text x="${L - 6}" y="${y + 15}" font-size="12" text-anchor="end" fill="currentColor">${esc(lab)}</text>`;
      s += `<rect x="${L}" y="${y + 2}" width="${(bw * gv) / xmax}" height="9" fill="#9aa0aa" rx="2"/>`;
      s += `<rect x="${L}" y="${y + 13}" width="${(bw * Math.min(vv, xmax)) / xmax}" height="9" fill="${bad ? "var(--bad)" : "var(--good)"}" rx="2"/>`;
      s += `<text x="${L + (bw * Math.min(vv, xmax)) / xmax + 4}" y="${y + 21}" font-size="11" fill="currentColor">${over ? "▸ " : ""}${fmt(vv)}</text>`;
      if (gv) s += `<text x="${L + (bw * gv) / xmax + 4}" y="${y + 10}" font-size="10" fill="currentColor" opacity=".7">${fmt(gv)}</text>`;
    });
    return s + "</svg>";
  }

  function render() {
    $("sdt-tabs").innerHTML = Object.keys(VERSIONS).concat([OWN]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("sdt-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; render(); }));
    $("sdt-rules").innerHTML = rulesHtml(V(), current !== OWN);
    if (current === OWN) {
      $("sdt-rules").querySelectorAll("[data-k]").forEach((el) => (el.oninput = el.onchange = () => {
        const k = el.dataset.k; own[k] = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
        $("sdt-rules").querySelectorAll(`[data-v="${k}"]`).forEach((b) => (b.textContent = own[k]));
        results();
      }));
      $("sdt-copy").onclick = () => { own = Object.assign({}, VERSIONS["v2.0 (scanner + office filters)"]); render(); };
    }
    results();
  }

  function results() {
    const v = V(); const sc = score(v); const s = sc.sum;
    $("sdt-stats").innerHTML =
      stat("Real opens counted", `${s.tp}/${s.ext}`, `${s.fn} real open${s.fn === 1 ? "" : "s"} dropped as bots`, s.fn > 0) +
      stat("Bot and internal opens filtered", `${s.nonExt - s.fp}/${s.nonExt}`, `${s.fp} counted as client opens, adding ${fmt(s.fakeS)} of fake attention`, s.fp > 0) +
      stat("Right reader named", `${s.readerOk}/${s.ext}`, "client contact vs forwarded colleague, over the real opens", s.readerOk < s.ext) +
      stat("Attention error per section", fmt(s.absErr / s.nSec), `mean absolute error over ${s.nSec} section readings in real sessions`, s.absErr / s.nSec > 15) +
      stat("Follow-up alerts right", `${s.alertsOk}/${SESSIONS.length}`, `${s.goldAlerts} alerts are due across ${SESSIONS.length} sessions`, s.alertsOk < SESSIONS.length) +
      stat("Alert mistakes", `${s.wrongMoment + s.wrongPerson + s.wrongMsg + s.missed}`, `${s.wrongMoment} wrong moment · ${s.wrongPerson} wrong person · ${s.wrongMsg} wrong message · ${s.missed} missed`, s.wrongMoment + s.wrongPerson + s.wrongMsg + s.missed > 0);

    $("sdt-table").innerHTML = `<tr><th>Session</th><th>Proposal</th><th>Opened</th><th>Really</th><th>Release says</th><th>Attention real / counted</th><th>Alert due</th><th>Release alert</th><th></th></tr>` +
      sc.rows.map((r) => `<tr data-s="${r.S.id}" style="cursor:pointer${r.S.id === selected ? ";background:var(--accent-soft)" : ""}"><td class="mono">${r.S.id}</td><td class="small">${esc(r.P.hotel)}<br><span class="note">${r.P.kind} · ${esc(r.P.client)}</span></td><td class="mono small">${at(r.S.at)}</td>
        <td class="small">${esc(r.S.truth.viewer)}</td><td class="small">${esc(r.v.viewer)}${r.v.counted ? "" : ` <span class="pill info">filtered</span>`}</td>
        <td class="mono small">${fmt(r.g.total)} / ${fmt(r.v.total)}</td><td class="small">${esc(alertText(r.S, r.S.truth.alert, r.S.truth.viewer, r.g.top))}</td>
        <td class="small">${esc(alertText(r.S, r.v.alert, r.v.viewer, r.v.top))}${r.v.alertAt != null ? `<br><span class="note">fires at ${at(r.v.alertAt)}</span>` : ""}</td>
        <td>${r.pass ? '<span class="pill good">right</span>' : `<span class="pill bad">${r.issues.length} issue${r.issues.length > 1 ? "s" : ""}</span>`}</td></tr>`).join("");
    $("sdt-table").querySelectorAll("tr[data-s]").forEach((tr) => (tr.onclick = () => { selected = tr.dataset.s; $("sdt-sel").value = selected; results(); }));

    const r = sc.rows.find((x) => x.S.id === selected);
    $("sdt-why").innerHTML = `<div class="small"><b>${r.S.id}</b> · ${esc(r.P.hotel)} → ${esc(r.P.client)} (${esc(r.P.what)}) · ${esc(r.S.ua)} · ${esc(r.S.net)} · device ${r.S.dev}${r.S.team ? " · team login" : ""}</div>
      <div class="note small" style="margin:6px 0">${esc(r.S.trap)}</div>
      ${r.issues.length ? r.issues.map((i) => `<div class="small"><span class="pill bad">check</span> ${esc(i)}</div>`).join("") : '<div class="small"><span class="pill good">this release gets it right</span></div>'}
      <div style="margin-top:10px">${chart(r.S, r.g, r.v)}</div>`;
    const ev = DATA[r.S.id].events;
    $("sdt-log").textContent = ev.map(([t, k, a]) => `${("+" + fmt(t)).padEnd(10)} ${k.padEnd(6)} ${a == null ? "" : k === "view" ? labelOf(r.P, a) : a}`).join("\n");

    const agg = {}; sc.rows.forEach((x) => x.P.sections.forEach(([k, lab]) => { agg[lab] = agg[lab] || { g: 0, v: 0 }; agg[lab].g += x.g.att[k] || 0; agg[lab].v += x.v.att[k] || 0; }));
    $("sdt-sections").innerHTML = `<div class="label">Attention per section, all 14 sessions, as a dashboard would total it</div><div class="tablewrap" style="border:0"><table><tr><th>Section</th><th>Real</th><th>Counted</th><th>Counted / real</th></tr>${Object.entries(agg).map(([lab, a]) => { const ratio = a.g ? a.v / a.g : a.v ? Infinity : 1; const off = Math.abs(a.v - a.g) > TOL(a.g); return `<tr><td>${esc(lab)}</td><td class="mono">${fmt(a.g)}</td><td class="mono">${fmt(a.v)}</td><td>${!a.g ? `<span class="pill ${off ? "bad" : "good"}">${off ? "no real attention" : "about right"}</span>` : off ? `<span class="pill bad">×${ratio.toFixed(ratio < 10 ? 2 : 0)}</span>` : `<span class="pill good">×${ratio.toFixed(2)}</span>`}</td></tr>`; }).join("")}</table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("sdt-sel").innerHTML = SESSIONS.map((S) => `<option value="${S.id}">${S.id} · ${esc(PROPOSALS[S.p].hotel)} · ${esc(S.truth.viewer)}</option>`).join("");
    $("sdt-sel").value = selected;
    $("sdt-sel").onchange = () => { selected = $("sdt-sel").value; results(); };
    render();
  });
})();
