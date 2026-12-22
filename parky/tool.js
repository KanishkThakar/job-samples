/* Ride wait forecast and replan back-test (demo). Six simulated park days in an invented park with four lands and six
   rides, with hard cases planted on purpose: a plain quiet day, a short closure, posted waits padded near closing, a storm
   that empties one land and fills another, a holiday week with no close match in last week's history, and a day where the
   cheapest line is a long walk away. Forecasts are tested in time order against naive controls (last week, right now),
   and each planner release walks the day minute by minute. The tool scores rides completed, minutes waited, distance
   walked and how often the plan changed for nothing, against a simple fixed-order plan. All parks, rides and waits are
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const OPEN = 540, CLOSE = 1260, SPEED = 70, RIDE = 6, STEP = 5; // minutes from midnight, metres per minute
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const LANDS = { Harbor: [0, 0], Canyon: [700, 0], Grove: [700, 600], Spire: [0, 600] };
  const RIDES = [
    { id: "Comet Drop", land: "Harbor", base: 50 }, { id: "Tidewheel", land: "Harbor", base: 25 },
    { id: "Dust Runner", land: "Canyon", base: 45 }, { id: "Fern Glide", land: "Grove", base: 35 },
    { id: "Owl Flight", land: "Grove", base: 30 }, { id: "Sky Lantern", land: "Spire", base: 40 }
  ];
  const ENTRY = [350, -150];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const crowd = (t) => 0.45 + 0.75 * Math.exp(-Math.pow((t - 840) / 170, 2)); // peaks near 14:00

  // Six simulated days. Each changes the true waits; last week is a plain day with its own noise.
  const DAYS = [
    { id: "P1", tag: "plain quiet day", factor: 0.8, seed: 11 },
    { id: "P2", tag: "short closure", factor: 1.0, seed: 12, closures: [{ ride: "Dust Runner", from: 600, to: 615 }] },
    { id: "P3", tag: "padded waits near closing", factor: 1.0, seed: 13, pad: { from: 1110, x: 1.6 } },
    { id: "P4", tag: "storm moves the crowd", factor: 1.0, seed: 14, storm: { from: 720, to: 870, empty: "Grove", fill: "Harbor" } },
    { id: "P5", tag: "holiday week, no close match", factor: 1.8, seed: 15 },
    { id: "P6", tag: "long walk for a short line", factor: 1.1, seed: 16, closures: [{ ride: "Comet Drop", from: 545, to: 660 }] }
  ];
  function build(day) {
    const r = rng(day.seed), lw = rng(day.seed + 100), T = {}, L = {};
    for (const ride of RIDES) {
      T[ride.id] = []; L[ride.id] = [];
      for (let t = OPEN; t <= CLOSE; t += STEP) {
        let f = day.factor;
        if (day.storm && t >= day.storm.from && t < day.storm.to) f *= ride.land === day.storm.empty ? 0.25 : ride.land === day.storm.fill ? 1.6 : 1;
        T[ride.id].push(Math.max(5, Math.round(ride.base * crowd(t) * f * (0.9 + 0.2 * r()))));
        L[ride.id].push(Math.max(5, Math.round(ride.base * crowd(t) * (0.9 + 0.2 * lw()))));
      }
    }
    const idx = (t) => Math.min(Math.max(0, Math.round((t - OPEN) / STEP)), T[RIDES[0].id].length - 1);
    const closed = (id, t) => (day.closures || []).some((c) => c.ride === id && t >= c.from && t < c.to);
    const truth = (id, t) => T[id][idx(t)];
    const posted = (id, t) => (closed(id, t) ? null : Math.round(truth(id, t) * (day.pad && t >= day.pad.from ? day.pad.x : 1)));
    const last = (id, t) => L[id][idx(t)];
    return { day, truth, posted, last, closed };
  }
  // Forecast of the wait at arrival time ta, made at time t.
  function forecast(W, id, t, ta, o) {
    let now = W.posted(id, t);
    if (now === null) now = W.last(id, t);
    if (o.pad === "deflate" && W.day.pad && t >= W.day.pad.from) now = now / W.day.pad.x; // pad learnt from posted vs measured history
    if (o.fc === "now") return now;
    if (o.fc === "last") return W.last(id, ta);
    return W.last(id, ta) * (now / W.last(id, t));
  }
  const MUST = ["Comet Drop", "Fern Glide", "Tidewheel", "Sky Lantern", "Dust Runner", "Owl Flight"]; // the guest's list, in the order picked
  const START = 600;
  // Walk the day: choose the next ride, walk in 5-minute steps, replan on closures or a better option, ride on arrival.
  function simulate(W, o) {
    let t = START, pos = ENTRY.slice(), left = MUST.slice(), done = [], waited = 0, walked = 0, replans = 0, needless = 0, log = [];
    const costOf = (id, at, now) => { const p = LANDS[RIDES.find((r) => r.id === id).land], wm = dist(at, p) / SPEED; return forecast(W, id, now, now + wm, o) - forecast(W, id, now, now + wm + 120, o) + (o.walk === "count" ? wm : 0); }; // wait on arrival minus the wait two hours later
    const choose = (now, at, avoid) => {
      const opts = left.filter((id) => !(avoid && W.closed(id, now) && o.closure === "jump") && id !== avoid);
      const pool = opts.length ? opts : left;
      return pool.slice().sort((a, b) => costOf(a, at, now) - costOf(b, at, now) || MUST.indexOf(a) - MUST.indexOf(b))[0];
    };
    // Actual cost (walk + true wait, waiting out a closure) of going for id from position at time now.
    const actual = (id, at, now) => { const p = LANDS[RIDES.find((r) => r.id === id).land]; let ta = now + dist(at, p) / SPEED; while (W.closed(id, ta)) ta += 1; return ta - now + W.truth(id, ta); };
    while (left.length && t < CLOSE) {
      let target = o.fixed ? left[0] : choose(t, pos);
      if (o.fixed && W.closed(target, t) && left.length > 1) { left.push(left.shift()); target = left[0]; }
      for (;;) {
        const dest = LANDS[RIDES.find((r) => r.id === target).land], d = dist(pos, dest);
        if (d < 1) break;
        const stepM = Math.min(d, SPEED * STEP);
        pos = [pos[0] + ((dest[0] - pos[0]) * stepM) / d, pos[1] + ((dest[1] - pos[1]) * stepM) / d];
        walked += stepM; t += stepM / SPEED;
        if (o.fixed || t >= CLOSE) continue;
        let next = null;
        if (W.closed(target, t) && o.closure === "jump") next = choose(t, pos, target);
        else { const alt = choose(t, pos); if (alt !== target && costOf(target, pos, t) - costOf(alt, pos, t) >= Number(o.gain)) next = alt; }
        if (next && next !== target) {
          replans++;
          const wasted = actual(target, pos, t) <= actual(next, pos, t);
          if (wasted) needless++;
          log.push(hhmm(Math.round(t)) + " switch " + target + " to " + next + (wasted ? " (for nothing)" : ""));
          target = next;
        }
      }
      while (W.closed(target, t) && t < CLOSE) t += 1;
      const w = W.truth(target, t);
      if (t + w + RIDE > CLOSE) break;
      t += w + RIDE; waited += w; done.push(target); left = left.filter((x) => x !== target);
      log.push(hhmm(Math.round(t)) + " rode " + target + " after " + w + " min");
    }
    return { rides: done.length, waited: Math.round(waited), walked: Math.round(walked), replans, needless, log };
  }
  // Forecast accuracy in time order: every hour, each ride, 20 minutes ahead; mean absolute error in minutes.
  function backtest(o) {
    return DAYS.map((day) => {
      const W = build(day), err = { now: 0, last: 0, model: 0 }; let n = 0;
      for (let t = OPEN; t + 20 <= CLOSE; t += 60) for (const r of RIDES) {
        if (W.closed(r.id, t + 20)) continue;
        const y = W.truth(r.id, t + 20); n++;
        err.now += Math.abs(forecast(W, r.id, t, t + 20, { fc: "now", pad: "trust" }) - y);
        err.last += Math.abs(forecast(W, r.id, t, t + 20, { fc: "last" }) - y);
        err.model += Math.abs(forecast(W, r.id, t, t + 20, o) - y);
      }
      return { day, now: err.now / n, last: err.last / n, model: err.model / n, n };
    });
  }
  const SIMPLE = { fixed: true, fc: "now", pad: "trust", walk: "count", closure: "hold", gain: "0" };
  const minutes = (s) => s.waited + s.walked / SPEED;
  const beats = (s, b) => s.rides > b.rides || (s.rides === b.rides && minutes(s) <= minutes(b) && s.needless === 0);
  const runAll = (o) => DAYS.map((day) => { const W = build(day), s = simulate(W, o), b = simulate(W, SIMPLE); return { day, s, b, ok: beats(s, b) }; });

  const OPTIONS = {
    fc: [["blend", "Last week, scaled by how busy it is right now"], ["now", "Posted wait right now"], ["last", "Last week at that time"]],
    pad: [["deflate", "Remove the padding seen near closing"], ["trust", "Take posted waits as given"]],
    closure: [["hold", "Keep going when a ride closes; wait it out on arrival"], ["jump", "Send the guest elsewhere when a ride closes"]],
    walk: [["count", "Count walking minutes in each choice"], ["ignore", "Choose by wait only"]],
    gain: [["10", "Change plan only to save 10 minutes or more"], ["0", "Change plan for any saving"]]
  };
  const LABEL = { fc: "Forecast", pad: "Posted waits", closure: "Closures", walk: "Walking", gain: "Replan bar" };
  const RELEASES = {
    "Release A": { fc: "last", pad: "trust", closure: "jump", walk: "ignore", gain: "0" },
    "Release B": { fc: "blend", pad: "trust", closure: "jump", walk: "count", gain: "0" }
  };
  const custom = { fc: "blend", pad: "deflate", closure: "hold", walk: "count", gain: "10" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const API = { DAYS, RIDES, RELEASES, OPTIONS, custom, SIMPLE, build, forecast, simulate, backtest, runAll, beats, minutes, rng };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "P2";
  function render() {
    $("pkg-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("pkg-custom").style.display = ver === "Custom" ? "" : "none";
    const o = optsFor(ver), R = runAll(o), B = backtest(o);
    const sum = (k, w) => R.reduce((s, r) => s + r[w][k], 0), ok = R.filter((r) => r.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("pkg-stats").innerHTML = st("Days that beat the simple plan", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Rides completed", sum("rides", "s"), sum("rides", "s") >= sum("rides", "b") ? "good" : "bad", "simple plan " + sum("rides", "b")) + st("Minutes waited", sum("waited", "s"), sum("waited", "s") <= sum("waited", "b") ? "good" : "warn", "simple plan " + sum("waited", "b") + "; walked " + (sum("walked", "s") / 1000).toFixed(1) + " km vs " + (sum("walked", "b") / 1000).toFixed(1) + " km") + st("Changed for nothing", sum("needless", "s"), sum("needless", "s") ? "bad" : "good", "of " + sum("replans", "s") + " plan changes");
    $("pkg-list").innerHTML = R.map((r) => `<button class="case ${r.ok ? "pass" : "fail"}" data-k="${r.day.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.day.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.day.id}</b><div class="meta">${esc(r.day.tag)}</div><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "beats simple plan" : "worse than simple plan"}</span></button>`).join("");
    const x = R.find((q) => q.day.id === sel), row = (k, a, b) => `<tr><td>${k}</td><td>${a}</td><td>${b}</td></tr>`;
    $("pkg-detail").innerHTML = `<div class="label">${x.day.id}: ${esc(x.day.tag)}</div><div class="pkg-wrap"><table style="min-width:380px"><thead><tr><th></th><th>${esc(ver)}</th><th>Simple plan</th></tr></thead><tbody>${row("Rides completed", x.s.rides + " of 6", x.b.rides + " of 6")}${row("Minutes waited", x.s.waited, x.b.waited)}${row("Metres walked", x.s.walked, x.b.walked)}${row("Plan changes", x.s.replans, x.b.replans)}${row("Changed for nothing", x.s.needless, x.b.needless)}</tbody></table></div><div class="pkg-logs"><div class="pkg-log"><div class="small"><b>${esc(ver)}</b></div>${x.s.log.map(esc).join("<br>") || "none"}</div><div class="pkg-log"><div class="small"><b>Simple plan</b></div>${x.b.log.map(esc).join("<br>") || "none"}</div></div>`;
    const fmt = (v, best) => `<span class="pill ${v <= best + 1e-9 ? "good" : "info"}">${v.toFixed(1)}</span>`;
    $("pkg-bt").innerHTML = `<div class="label">Forecast back-test in time order, 20 minutes ahead (mean absolute error, minutes)</div><div class="pkg-wrap"><table style="min-width:460px"><thead><tr><th>Day</th><th>Right now</th><th>Last week</th><th>This release</th><th>Points</th></tr></thead><tbody>${B.map((b) => { const best = Math.min(b.now, b.last, b.model); return `<tr><td>${b.day.id} ${esc(b.day.tag)}</td><td>${fmt(b.now, best)}</td><td>${fmt(b.last, best)}</td><td>${fmt(b.model, best)}</td><td>${b.n}</td></tr>`; }).join("")}</tbody></table></div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("pkg-custom").innerHTML = `<div class="label">Build your own planner</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="pkg-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("pkg-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("pkg-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("pkg-c-" + k).onchange = () => { custom[k] = $("pkg-c-" + k).value; render(); }));
    render();
  });
})();
