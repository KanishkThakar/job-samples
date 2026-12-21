/* Proximity lock and unlock decision test set (demo). Ten synthetic one-second signal traces from a computer and the
   phone paired to it, with hard cases planted on purpose: a phone in a bag on the next desk, brief signal drops in a
   crowded office, a colleague's phone paired to a different computer nearby, waking from sleep before the phone
   reconnects, a phone left on the desk, and plain walk-away and return. Every trace carries hand-set marks for when the
   computer should be unlocked, when it should be locked, and the grace windows in between. Each agent release is a set
   of session-decision behaviours; it is run second by second over every trace and scored for false locks, late locks
   and wrong unlocks. A pasted decision log can be scored the same way. Signal model, people and devices are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Simplified signal model, invented for this demo: received strength in dBm falls with log distance, a bag takes off
  // a fixed amount, readings carry Gaussian noise, and anything below the floor is not received at all.
  const P1M = -59, PATH_N = 3, BAG_DB = 8, NOISE_SD = 2, FLOOR = -95, SPEED = 1.2;
  function rssiAt(d, bag, r) {
    const v = Math.round(P1M - 10 * PATH_N * Math.log10(Math.max(d, 0.1)) - (bag ? BAG_DB : 0) + gauss(r) * NOISE_SD);
    return v < FLOOR ? null : v;
  }
  // Distance of someone who leaves their seat at `out` and is back in it at `back`, walking at SPEED m/s.
  const walk = (t, d0, out, back) => (t < out || t >= back ? d0 : Math.min(d0 + SPEED * (t - out), d0 + SPEED * (back - t), 40));

  // Ten traces. own(t): {d, bag} or null (no link); other(t): distance of a colleague's phone paired to another
  // computer, or null; awake(t); seated(t) drives keyboard and mouse input (only the idle time is kept).
  // marks: hand-set [from, to, U|L|X]: U should be unlocked, L should be locked, X either (grace window or asleep).
  const SPECS = [
    { id: "N1", fam: "plain walk-away and return", title: "Walks to a meeting room and comes back", len: 160, seed: 9101,
      story: "Works at the desk with the phone in a pocket, leaves at 40 s, is back in the seat at 120 s.",
      own: (t) => ({ d: walk(t, 0.6, 40, 120) }), seated: (t) => t < 40 || t >= 120, touch: [121],
      marks: [[0, 40, "U"], [40, 52, "X"], [52, 115, "L"], [115, 126, "X"], [126, 160, "U"]] },
    { id: "N2", fam: "plain walk-away and return", title: "Stays at the desk the whole time", len: 160, seed: 9102,
      story: "Works at the desk for the whole trace with the phone in a pocket.",
      own: () => ({ d: 0.5 }), seated: () => true, marks: [[0, 160, "U"]] },
    { id: "N3", fam: "phone in a bag", title: "Phone in a bag on the next desk", len: 160, seed: 9103,
      story: "The phone sits in a bag 1.6 m away on the next desk. At 120 s the employee leaves with the bag.",
      own: (t) => ({ d: t < 120 ? 1.6 : Math.min(1.6 + SPEED * (t - 120), 40), bag: true }), seated: (t) => t < 120,
      marks: [[0, 120, "U"], [120, 132, "X"], [132, 160, "L"]] },
    { id: "N4", fam: "brief signal drop", title: "Signal drops in a crowded office", len: 160, seed: 9104,
      story: "Seated the whole time, phone 0.8 m away. The link drops for 3 s, 4 s, 2 s and 5 s while people walk past.",
      own: (t) => ((t >= 28 && t < 31) || (t >= 70 && t < 74) || (t >= 111 && t < 113) || (t >= 140 && t < 145) ? null : { d: 0.8 }),
      seated: () => true, marks: [[0, 160, "U"]] },
    { id: "N5", fam: "nearby paired device", title: "Colleague's phone at the next desk while the owner is away", len: 160, seed: 9105,
      story: "A colleague's phone, paired to their own computer, sits 1.4 m away all along. The owner leaves at 40 s and is back at 125 s.",
      own: (t) => ({ d: walk(t, 0.6, 40, 125) }), other: () => 1.4, seated: (t) => t < 40 || t >= 125, touch: [126],
      marks: [[0, 40, "U"], [40, 52, "X"], [52, 120, "L"], [120, 131, "X"], [131, 160, "U"]] },
    { id: "N6", fam: "nearby paired device", title: "Colleague sits down beside the empty desk", len: 160, seed: 9106,
      story: "The owner leaves at 30 s and does not come back. At 90 s a colleague sits at the next desk; their phone, paired to another computer, ends up 1.2 m away.",
      own: (t) => ({ d: walk(t, 0.6, 30, 1e9) }), other: (t) => (t < 75 ? null : Math.max(1.2, 1.2 + SPEED * (90 - t))), seated: (t) => t < 30,
      marks: [[0, 30, "U"], [30, 42, "X"], [42, 160, "L"]] },
    { id: "N7", fam: "wake from sleep", title: "Owner wakes the computer before the phone reconnects", len: 160, seed: 9107,
      story: "The computer is asleep. The owner sits down at 18 s and wakes it at 25 s; the phone link takes until 31 s to come back.",
      own: (t) => (t < 31 ? null : { d: 0.6 }), awake: (t) => t >= 25, seated: (t) => t >= 25, touch: [25],
      marks: [[0, 25, "X"], [25, 37, "X"], [37, 160, "U"]] },
    { id: "N8", fam: "wake from sleep", title: "Computer wakes at an empty desk", len: 160, seed: 9108,
      story: "The owner left with the phone before the trace starts. At 50 s the computer wakes from sleep at the empty desk; nobody is there.",
      own: () => null, awake: (t) => t >= 50, seated: () => false,
      marks: [[0, 50, "X"], [50, 160, "L"]] },
    { id: "N9", fam: "phone left behind", title: "Phone left on the desk", len: 200, seed: 9109,
      story: "Works with the phone on the desk 0.5 m away, then walks off at 50 s and leaves the phone behind. The signal does not change.",
      own: () => ({ d: 0.5 }), seated: (t) => t < 50,
      marks: [[0, 50, "U"], [50, 150, "X"], [150, 200, "L"]] },
    { id: "N10", fam: "phone left behind", title: "Counter-case: reading at the desk without touching anything", len: 160, seed: 9110,
      story: "Phone on the desk 0.5 m away. From 40 s to 100 s the owner reads a long document and touches nothing, then types again.",
      own: () => ({ d: 0.5 }), seated: () => true, reading: [40, 100], marks: [[0, 160, "U"]] },
  ];
  function build(S) {
    const r = rng(S.seed), T = { id: S.id, fam: S.fam, title: S.title, story: S.story, len: S.len, own: [], other: [], awake: [], idle: [], truth: [], marks: S.marks };
    let idle = 0;
    for (let t = 0; t < S.len; t++) {
      const o = S.own(t), od = S.other ? S.other(t) : null, aw = S.awake ? S.awake(t) : true;
      T.own.push(o && aw ? rssiAt(o.d, o.bag, r) : null);
      T.other.push(od !== null && aw ? rssiAt(od, false, r) : null);
      T.awake.push(aw);
      const reading = S.reading && t >= S.reading[0] && t < S.reading[1];
      const input = (S.touch && S.touch.includes(t)) || (aw && S.seated(t) && !reading && r() < 0.5);
      idle = input ? 0 : idle + 1;
      T.idle.push(idle);
      T.truth.push(S.marks.find((m) => t >= m[0] && t < m[1])[2]);
    }
    return T;
  }
  const TRACES = SPECS.map(build);
  const FAMS = [...new Set(TRACES.map((T) => T.fam))];

  // Agent releases: invented session-decision behaviours, not NearAuth's.
  const VERSIONS = {
    "Agent v1": { thr: -70, lockAfter: 2, unlockAfter: 2, dev: "any", wake: "end", left: 0 },
    "Agent v2": { thr: -80, lockAfter: 6, unlockAfter: 2, dev: "any", wake: "unlock", left: 90 },
  };
  const OPTIONS = {
    thr: [[-70, "signal weaker than -70 dBm"], [-80, "signal weaker than -80 dBm"]],
    lockAfter: [[2, "2 s"], [6, "6 s"], [14, "14 s"]],
    unlockAfter: [[2, "2 s"], [5, "5 s"]],
    dev: [["any", "any phone in range"], ["paired", "only the phone paired to this computer"]],
    wake: [["end", "end the session if the phone is not seen within 3 s"], ["wait", "stay locked until the phone is back"], ["unlock", "unlock at once, check afterwards"]],
    left: [[0, "off"], [30, "lock after 30 s with no input"], [90, "lock after 90 s with no input"]],
  };
  const LABEL = { thr: "Phone counts as away at", lockAfter: "Lock once away for", unlockAfter: "Unlock once back for", dev: "Phones that count", wake: "On wake from sleep", left: "Phone left behind check" };
  let custom = Object.assign({}, VERSIONS["Agent v2"]);

  // Run one behaviour set second by second. States: unlocked, locked, ended (needs a full sign-in), asleep.
  function simulate(T, c) {
    const st = [];
    let s = T.awake[0] ? "unlocked" : "asleep", aRun = 0, pRun = 0, wakeAt = -1, seen = false;
    for (let t = 0; t < T.len; t++) {
      if (!T.awake[t]) { s = "asleep"; aRun = 0; pRun = 0; st.push(s); continue; }
      const present = (T.own[t] !== null && T.own[t] >= c.thr) || (c.dev === "any" && T.other[t] !== null && T.other[t] >= c.thr);
      if (s === "asleep") { wakeAt = t; seen = false; s = c.wake === "unlock" ? "unlocked" : "locked"; }
      pRun = present ? pRun + 1 : 0; aRun = present ? 0 : aRun + 1;
      if (c.wake === "end" && wakeAt >= 0 && t <= wakeAt + 2) {
        if (present) seen = true;
        if (t === wakeAt + 2 && !seen) s = "ended";
      }
      const idleLock = c.left > 0 && T.idle[t] >= c.left;
      if (s === "unlocked" && (aRun >= c.lockAfter || idleLock)) s = "locked";
      else if (s === "locked" && pRun >= c.unlockAfter && !idleLock) s = "unlocked";
      st.push(s);
    }
    return st;
  }
  // Decision log <-> per-second states.
  function toLog(T, st) {
    const out = [];
    for (let t = 0; t < T.len; t++) {
      if (st[t] === "asleep") continue;
      const prev = t > 0 && st[t - 1] !== "asleep" ? st[t - 1] : (t === 0 ? "unlocked" : "locked");
      if (st[t] !== prev) out.push([t, st[t] === "unlocked" ? "unlock" : st[t] === "ended" ? "end" : "lock"]);
    }
    return out;
  }
  function fromLog(T, log) {
    const ev = (log || []).slice().sort((a, b) => a[0] - b[0]), st = [];
    let s = "unlocked", k = 0;
    for (let t = 0; t < T.len; t++) {
      if (!T.awake[t]) { s = "locked"; st.push("asleep"); while (k < ev.length && ev[k][0] <= t) k++; continue; }
      while (k < ev.length && ev[k][0] <= t) { const a = ev[k][1]; s = a === "unlock" ? "unlocked" : a === "end" ? "ended" : "locked"; k++; }
      st.push(s);
    }
    return st;
  }

  // Scoring: false lock = locked while it should be unlocked; late lock = still unlocked past the mark after the
  // rightful user left; wrong unlock = unlocked while it should be locked, without the rightful user having been there.
  const isLocked = (s) => s === "locked" || s === "ended";
  function score(T, st) {
    const ev = [];
    for (let t = 0; t < T.len; t++) {
      if (T.truth[t] === "U" && isLocked(st[t]) && !(t > 0 && T.truth[t - 1] === "U" && isLocked(st[t - 1]))) {
        let e = t; while (e < T.len && T.truth[e] === "U" && isLocked(st[e])) e++;
        ev.push({ kind: "false lock", t, secs: e - t, note: `locked from ${t} s to ${e} s while the owner was at the desk` });
      }
      if (T.truth[t] === "L" && st[t] === "unlocked" && !(t > 0 && T.truth[t - 1] === "L" && st[t - 1] === "unlocked")) {
        let e = t; while (e < T.len && T.truth[e] === "L" && st[e] === "unlocked") e++;
        let b = t; while (b > 0 && st[b - 1] === "unlocked") b--;
        let owner = false; for (let k = b; k < e; k++) if (T.truth[k] === "U") owner = true;
        const lockAt = st.slice(t).findIndex((x) => x !== "unlocked");
        if (owner) ev.push({ kind: "late lock", t, secs: e - t, note: lockAt < 0 ? `never locked; should have been locked by ${t} s` : `locked at ${t + lockAt} s, ${lockAt} s after the ${t} s mark` });
        else ev.push({ kind: "wrong unlock", t, secs: e - t, note: `unlocked from ${b} s to ${e} s with nobody entitled at the desk` });
      }
    }
    return ev;
  }
  function scoreAll(get) {
    const res = TRACES.map((T) => { const st = get(T); return { T, st, ev: score(T, st) }; });
    const n = (k) => res.reduce((a, x) => a + x.ev.filter((e) => e.kind === k).length, 0);
    return { res, fl: n("false lock"), ll: n("late lock"), wu: n("wrong unlock"), passed: res.filter((x) => !x.ev.length).length };
  }

  // Rendering.
  let ver = "Agent v1", onlyBad = false, pasted = null, pasteErr = "";
  const defaultLog = () => JSON.stringify(Object.fromEntries(TRACES.map((T) => [T.id, toLog(T, simulate(T, VERSIONS["Agent v1"]))])), null, 0).replace(/\],"/g, '],\n"');
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const getter = (v) => (v === "Paste a log" ? (T) => fromLog(T, (pasted || {})[T.id]) : (T) => simulate(T, cfgOf(v)));
  const COL = { unlocked: "#1f7a4d", locked: "#5d6170", ended: "#17181c", asleep: "#d9d7cf" }, TCOL = { U: "#cfeadb", L: "#f6cfcb", X: "#ecebe5" };
  function chart(x, thr) {
    const T = x.T, W = 660, L = 44, R = 10, pw = W - L - R, sx = (t) => L + (t * pw) / T.len, sy = (v) => 6 + ((-40 - v) * 84) / 60;
    const line = (arr, col, dash) => { let d = "", on = false; arr.forEach((v, t) => { if (v === null) { on = false; return; } d += (on ? "L" : "M") + sx(t + 0.5).toFixed(1) + " " + sy(Math.max(-100, v)).toFixed(1) + " "; on = true; }); return d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.6"${dash ? ' stroke-dasharray="4 3"' : ""}/>` : ""; };
    let g = "";
    [-40, -60, -80, -100].forEach((v) => (g += `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${sy(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`));
    if (thr !== null) g += `<line x1="${L}" x2="${W - R}" y1="${sy(thr)}" y2="${sy(thr)}" stroke="#b3261e" stroke-dasharray="2 3"/><text x="${W - R}" y="${sy(thr) - 3}" font-size="10" text-anchor="end" fill="#b3261e">away below ${thr} dBm</text>`;
    g += line(T.other, "#8a5a00", true) + line(T.own, "#2f5bea", false);
    for (let t = 0; t < T.len; t++) {
      g += `<rect x="${sx(t).toFixed(1)}" y="100" width="${(pw / T.len + 0.4).toFixed(2)}" height="10" fill="${TCOL[T.truth[t]]}"/>`;
      g += `<rect x="${sx(t).toFixed(1)}" y="114" width="${(pw / T.len + 0.4).toFixed(2)}" height="10" fill="${COL[x.st[t]]}"/>`;
    }
    x.ev.forEach((e) => (g += `<path d="M${sx(e.t).toFixed(1)} 136 l-5 8 h10 z" fill="#b3261e"><title>${esc(e.kind)} at ${e.t} s</title></path>`));
    for (let t = 0; t <= T.len; t += 20) g += `<text x="${sx(t)}" y="156" font-size="10" text-anchor="middle" fill="#5d6170">${t}s</text>`;
    g += `<text x="${L - 4}" y="109" font-size="10" text-anchor="end" fill="#5d6170">mark</text><text x="${L - 4}" y="123" font-size="10" text-anchor="end" fill="#5d6170">agent</text>`;
    return `<svg viewBox="0 0 ${W} 160" width="100%" role="img" aria-label="Signal trace ${T.id} with hand-set marks and the agent's lock state">${g}</svg>`;
  }
  const legend = `<div class="small note" style="margin-top:4px">Blue: this computer's paired phone (dBm). Brown dashed: a colleague's phone paired to another computer. Mark strip: <span class="nqh-k" style="background:#cfeadb"></span> should be unlocked <span class="nqh-k" style="background:#f6cfcb"></span> should be locked <span class="nqh-k" style="background:#ecebe5"></span> either. Agent strip: <span class="nqh-k" style="background:#1f7a4d"></span> unlocked <span class="nqh-k" style="background:#5d6170"></span> locked <span class="nqh-k" style="background:#17181c"></span> session ended <span class="nqh-k" style="background:#d9d7cf"></span> asleep. Red triangle: a scored error.</div>`;
  function render() {
    $("nqh-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom", "Paste a log"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("nqh-custom").style.display = ver === "Custom" ? "" : "none";
    $("nqh-paste").style.display = ver === "Paste a log" ? "" : "none";
    $("nqh-perr").textContent = pasteErr;
    const A = scoreAll(getter(ver)), B = scoreAll(getter("Agent v1")), isBase = ver === "Agent v1";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("nqh-stats").innerHTML = stat(A.fl, A.fl === 1 ? "false lock" : "false locks", A.fl) + stat(A.ll, A.ll === 1 ? "late lock" : "late locks", A.ll) + stat(A.wu, A.wu === 1 ? "wrong unlock" : "wrong unlocks", A.wu)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === TRACES.length ? "good" : "warn"})">${A.passed}<small> / ${TRACES.length}</small></div><div class="small note">traces with no error</div></div>`;
    if (isBase) $("nqh-reg").textContent = "Agent v1 is the baseline. A trace passes when the agent never locks inside a should-be-unlocked mark and is never unlocked inside a should-be-locked mark.";
    else {
      const fixed = A.res.filter((x, i) => !x.ev.length && B.res[i].ev.length).map((x) => x.T.id), broke = A.res.filter((x, i) => x.ev.length && !B.res[i].ev.length).map((x) => x.T.id);
      $("nqh-reg").innerHTML = `Against Agent v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("nqh-fams").innerHTML = `<div class="label">Traces passed, by planted case</div>` + FAMS.map((f) => {
      const xs = A.res.filter((x) => x.T.fam === f), p = xs.filter((x) => !x.ev.length).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${esc(f)}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const thr = ver === "Paste a log" ? null : cfgOf(ver).thr;
    $("nqh-traces").innerHTML = A.res.filter((x) => !onlyBad || x.ev.length).map((x) => {
      const T = x.T, pills = x.ev.length ? x.ev.map((e) => `<span class="pill bad">${e.kind}</span>`).join(" ") : '<span class="pill good">no error</span>';
      return `<div class="case ${x.ev.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${T.id} · ${esc(T.title)}</b><span><span class="pill info">${esc(T.fam)}</span> ${pills}</span></div>
        <div class="small note" style="margin:4px 0 6px">${esc(T.story)}</div>${chart(x, thr)}
        ${x.ev.length ? `<ul class="small" style="margin:4px 0 0;padding-left:18px">${x.ev.map((e) => `<li><b>${e.kind}</b>: ${esc(e.note)}</li>`).join("")}</ul>` : ""}
        <details style="margin-top:6px"><summary class="small">Hand-set marks and this release's decision log</summary><div class="small mono" style="margin-top:6px">marks: ${T.marks.map((m) => `${m[0]}-${m[1]} s ${m[2]}`).join(", ")}<br>log: ${toLog(T, x.st).map((e) => `${e[0]} s ${e[1]}`).join(", ") || "none"}</div></details></div>`;
    }).join("") || '<p class="note">Every trace passes for this release.</p>';
  }
  function renderStatic() {
    $("nqh-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="nqh-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${String(custom[k]) === String(v) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("nqh-paste").innerHTML = `<div class="label">Paste a decision log</div><p class="small note" style="margin:0 0 6px">One list per trace of [second, "lock" | "unlock" | "end"]. The computer starts unlocked when awake at 0 s and starts locked after waking from sleep. Prefilled with Agent v1's log; change the seconds and press Score.</p><textarea id="nqh-log" spellcheck="false"></textarea><div class="row" style="margin-top:6px;gap:10px"><button class="btn small" id="nqh-go">Score this log</button><span class="err" id="nqh-perr"></span></div>`;
    $("nqh-log").value = defaultLog();
    $("nqh-legend").innerHTML = legend;
    $("nqh-model").innerHTML = `<div class="label">How the traces are made</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>One reading per second. Strength = ${P1M} dBm at 1 m, minus ${10 * PATH_N} dB per tenfold distance, minus ${BAG_DB} dB inside a bag, plus noise (sd ${NOISE_SD} dB); below ${FLOOR} dBm nothing is received.</li><li>Walking speed ${SPEED} m/s. Idle time counts seconds since the last keyboard or mouse input; nothing else about the input is kept.</li><li>Marks give 12 s to lock after the owner leaves, 100 s when the phone stays behind, 12 s after waking for the phone to reconnect, and from 5 s before to 6 s after sitting back down to unlock. While asleep either state is fine.</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("nqh-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; if (v === "Paste a log" && !pasted) parseLog(); render(); } };
    $("nqh-filter").onchange = () => { onlyBad = $("nqh-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("nqh-c-" + k).onchange = () => { const v = $("nqh-c-" + k).value; custom[k] = typeof VERSIONS["Agent v1"][k] === "number" ? Number(v) : v; render(); }));
    $("nqh-go").onclick = () => { parseLog(); render(); };
    render();
  });
  function parseLog() {
    try {
      const o = JSON.parse($("nqh-log").value);
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by trace id");
      Object.keys(o).forEach((k) => { if (!Array.isArray(o[k]) || o[k].some((e) => !Array.isArray(e) || typeof e[0] !== "number" || !["lock", "unlock", "end"].includes(e[1]))) throw new Error(`${k}: each entry must be [second, "lock" | "unlock" | "end"]`); });
      pasted = o; pasteErr = "";
    } catch (e) { pasteErr = "Could not read the log: " + e.message; pasted = pasted || {}; }
  }
})();
