/* Shipboard hazard detection benchmark (demo). 160 labelled one-minute CCTV clips (as metadata, no video) with smoke,
   open doors and people in restricted areas across day, night, glare and rain, on four camera types. Alerts from each
   detector release are matched to the labels by hazard and time, and the report gives misses and false alarms per
   condition and per camera type. Clips, labels and both releases' alerts are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CONDS = ["day", "night", "glare", "rain"], CAMS = ["fixed dome", "PTZ", "fisheye", "thermal"];
  const HAZ = { smoke: { label: "Smoke", window: 10 }, door: { label: "Open door", window: 20 }, person: { label: "Person in restricted area", window: 10 } };
  const PLACES = { smoke: ["engine room", "galley", "cargo hold"], door: ["watertight door, deck 2", "engine room door", "steering gear room door"], person: ["engine control room", "bridge wing", "cargo hold access"] };
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  // Labelled clip set: 160 one-minute clips, about 60% with one hazard event, onset in seconds from clip start.
  const CLIPS = (() => {
    const r = rng(9041), out = [];
    for (let i = 0; i < 160; i++) {
      const cond = CONDS[i % 4], cam = CAMS[Math.floor(i / 4) % 4];
      const hz = r() < 0.6 ? pick(r, Object.keys(HAZ)) : null;
      out.push({ id: `CLP-${9001 + i}`, cond, cam, event: hz ? { hazard: hz, onset: 5 + Math.floor(40 * r()), where: pick(r, PLACES[hz]) } : null });
    }
    return out;
  })();
  // Synthetic detector releases: each produces alerts {clip, hazard, t, score}. Sensitivity and false-alarm rates differ
  // by condition and camera; v2 was "retrained on night footage" and picks up glare false alarms on smoke.
  const PROFILES = {
    "Detector v1": { hit: { day: 0.95, night: 0.7, glare: 0.85, rain: 0.8 }, cam: { "fixed dome": 1, PTZ: 0.97, fisheye: 0.9, thermal: 1.05 }, fa: { day: 0.05, night: 0.08, glare: 0.12, rain: 0.35 }, faHaz: { glare: "smoke", rain: "smoke" }, lag: 4 },
    "Detector v2": { hit: { day: 0.95, night: 0.88, glare: 0.7, rain: 0.82 }, cam: { "fixed dome": 1, PTZ: 0.97, fisheye: 0.82, thermal: 1.05 }, fa: { day: 0.05, night: 0.06, glare: 0.4, rain: 0.18 }, faHaz: { glare: "smoke", rain: "smoke" }, lag: 3 },
  };
  // The same random draws per clip are used for every release, so differences between releases come from their profiles.
  function alertsFor(p) {
    const out = [];
    CLIPS.forEach((c, i) => {
      const r = rng(7000 + i);
      if (c.event) {
        const ph = Math.min(0.99, p.hit[c.cond] * p.cam[c.cam]), u = r(), lag = p.lag * (0.3 + 1.7 * r()) * (c.cond === "night" ? 1.8 : 1), late = r(), weak = r();
        if (u < ph) out.push({ clip: c.id, hazard: c.event.hazard, t: c.event.onset + Math.round(lag), score: +(0.55 + 0.44 * weak).toFixed(2) });
        else if (late < 0.5) out.push({ clip: c.id, hazard: c.event.hazard, t: c.event.onset + Math.round(5 + 25 * late * 2), score: +(0.2 + 0.32 * weak).toFixed(2) });
      }
      const u = r(), hzu = r(), tu = r(), su = r();
      if (u < p.fa[c.cond]) out.push({ clip: c.id, hazard: hzu < 0.7 && p.faHaz[c.cond] ? p.faHaz[c.cond] : Object.keys(HAZ)[Math.floor(3 * ((hzu * 10) % 1))], t: Math.floor(58 * tu), score: +(0.35 + 0.6 * su).toFixed(2) });
    });
    return out;
  }
  const RELEASES = Object.fromEntries(Object.entries(PROFILES).map(([n, p]) => [n, alertsFor(p)]));
  // Matching: an alert hits a labelled event if the hazard is the same and it fires within the hazard's window after
  // onset. Later alerts on an already-hit event are ignored; every other alert at or above the threshold is a false alarm.
  function evaluate(alerts, thr) {
    const byClip = {}; alerts.filter((a) => a.score >= thr).forEach((a) => (byClip[a.clip] = byClip[a.clip] || []).push(a));
    const res = CLIPS.map((c) => {
      const as = (byClip[c.id] || []).slice().sort((a, b) => a.t - b.t); let hit = null, fa = 0;
      for (const a of as) {
        const e = c.event, inWin = e && a.hazard === e.hazard && a.t >= e.onset && a.t <= e.onset + HAZ[e.hazard].window;
        if (inWin) { if (!hit) hit = a; } else if (!(hit && e && a.hazard === e.hazard)) fa++;
      }
      return { c, hit, fa, miss: !!c.event && !hit };
    });
    return res;
  }
  const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
  function summary(res, keep) {
    const xs = res.filter(keep), ev = xs.filter((x) => x.c.event);
    return { clips: xs.length, events: ev.length, miss: sum(ev, (x) => (x.miss ? 1 : 0)), fa: sum(xs, (x) => x.fa), lat: ev.filter((x) => x.hit).map((x) => x.hit.t - x.c.event.onset) };
  }
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const faPerHour = (s) => (s.fa / (s.clips / 60)).toFixed(1);
  const $ = (id) => document.getElementById(id);
  let current = "Detector v2", own = null;
  function cell(s, mode) {
    if (mode === "miss") { const v = s.events ? s.miss / s.events : 0; return `<td class="mono" style="background:${v === 0 ? "var(--good-soft)" : v < 0.2 ? "var(--warn-soft)" : "var(--bad-soft)"}">${s.miss}/${s.events}</td>`; }
    return `<td class="mono" style="background:${s.fa === 0 ? "var(--good-soft)" : s.fa <= 2 ? "var(--warn-soft)" : "var(--bad-soft)"}">${s.fa}</td>`;
  }
  function run() {
    const thr = +$("ce-thr").value, hz = $("ce-haz").value; $("ce-thr-v").textContent = thr.toFixed(2);
    const names = Object.keys(RELEASES).concat(own ? ["Pasted alerts"] : []);
    $("ce-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("ce-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; $("ce-ta").value = fmt(alertsOf(current)); run(); }));
    const alertsOf = (n) => (n === "Pasted alerts" ? own : RELEASES[n]);
    const res = evaluate(alertsOf(current), thr), base = current === names[0] ? null : evaluate(RELEASES[names[0]], thr);
    const hzOk = (x) => hz === "all" || (x.c.event && x.c.event.hazard === hz);
    const faOk = () => true;
    const tot = summary(res, () => true), sm = summary(res, (x) => x.c.event && x.c.event.hazard === "smoke");
    const lat = tot.lat.slice().sort((a, b) => a - b), med = lat.length ? lat[Math.floor(lat.length / 2)] : 0;
    $("ce-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Events missed</div><div class="stat">${tot.miss}/${tot.events} <small>${pct(tot.miss, tot.events)}%</small></div><div class="note">Median time to alert on hits: ${med} s.</div></div>
      <div class="card"><div class="label">Smoke events missed</div><div class="stat" style="color:${sm.miss ? "var(--bad)" : "var(--good)"}">${sm.miss}/${sm.events}</div><div class="note">A smoke alert counts only if it fires within ${HAZ.smoke.window} s of onset.</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${tot.fa} <small>${faPerHour(tot)} per hour of footage</small></div><div class="note">Across ${CLIPS.length} one-minute clips.</div></div></div>`;
    const grid = (mode, keep) => `<div class="tablewrap"><table><tr><th>${mode === "miss" ? "Missed / events" : "False alarms"}</th>${CAMS.map((c) => `<th>${c}</th>`).join("")}<th>All cameras</th></tr>${CONDS.map((cd) => `<tr><th>${cd}</th>${CAMS.map((cm) => cell(summary(res, (x) => x.c.cond === cd && x.c.cam === cm && keep(x)), mode)).join("")}${cell(summary(res, (x) => x.c.cond === cd && keep(x)), mode)}</tr>`).join("")}<tr><th>All conditions</th>${CAMS.map((cm) => cell(summary(res, (x) => x.c.cam === cm && keep(x)), mode)).join("")}${cell(summary(res, keep), mode)}</tr></table></div>`;
    $("ce-grids").innerHTML = `<div class="grid2" style="margin-top:14px"><div><div class="label">Misses by condition and camera${hz === "all" ? "" : " · " + esc(HAZ[hz].label)}</div>${grid("miss", hzOk)}</div><div><div class="label">False alarms by condition and camera (all hazards)</div>${grid("fa", faOk)}</div></div>`;
    let cmp = "";
    if (base) {
      const worse = res.filter((x, i) => x.miss && !base[i].miss), fixed = res.filter((x, i) => !x.miss && base[i].miss && x.c.event);
      cmp = `<div class="card" style="margin-top:14px"><div class="label">Against ${esc(names[0])} at the same threshold</div><div class="small">${fixed.length} events newly caught · <b style="color:var(--bad)">${worse.length} events newly missed</b>${worse.length ? ": " + worse.map((x) => `${x.c.id} (${HAZ[x.c.event.hazard].label.toLowerCase()}, ${x.c.cond}, ${x.c.cam})`).join(", ") : ""}</div>
        <div class="tablewrap" style="margin-top:8px"><table><tr><th>Condition</th><th>Missed, ${esc(names[0])}</th><th>Missed, ${esc(current)}</th><th>False alarms, ${esc(names[0])}</th><th>False alarms, ${esc(current)}</th></tr>${CONDS.map((cd) => { const a = summary(base, (x) => x.c.cond === cd && hzOk(x)), b = summary(res, (x) => x.c.cond === cd && hzOk(x)), fa0 = summary(base, (x) => x.c.cond === cd), fa1 = summary(res, (x) => x.c.cond === cd); return `<tr><td>${cd}</td><td class="mono">${a.miss}/${a.events}</td><td class="mono"${b.miss > a.miss ? ' style="color:var(--bad);font-weight:700"' : ""}>${b.miss}/${b.events}</td><td class="mono">${fa0.fa}</td><td class="mono"${fa1.fa > fa0.fa ? ' style="color:var(--bad);font-weight:700"' : ""}>${fa1.fa}</td></tr>`; }).join("")}</table></div></div>`;
    }
    const missed = res.filter((x) => x.miss && hzOk(x)).sort((a, b) => (a.c.event.hazard === "smoke" ? -1 : 0) - (b.c.event.hazard === "smoke" ? -1 : 0));
    $("ce-list").innerHTML = cmp + `<details style="margin-top:12px"><summary>Missed events (${missed.length})</summary>${missed.map((x) => { const near = alertsOf(current).filter((a) => a.clip === x.c.id && a.hazard === x.c.event.hazard); return `<div class="case fail"><div class="meta">${x.c.id} · ${x.c.cond} · ${x.c.cam} ${x.c.event.hazard === "smoke" ? '<span class="pill bad">fire risk</span>' : ""}</div><div class="small">${esc(HAZ[x.c.event.hazard].label)} at ${esc(x.c.event.where)}, onset ${x.c.event.onset} s. ${near.length ? "Alerts on this hazard: " + near.map((a) => `${a.t} s, score ${a.score}${a.score < thr ? " (below threshold)" : a.t < x.c.event.onset ? " (before onset, so a false alarm)" : a.t > x.c.event.onset + HAZ[a.hazard].window ? " (too late)" : ""}`).join("; ") : "No alert for this hazard."}</div></div>`; }).join("")}</details>`;
    $("ce-msg").textContent = "";
  }
  const fmt = (as) => "[\n" + as.map((a) => " " + JSON.stringify(a)).join(",\n") + "\n]";
  window.addEventListener("DOMContentLoaded", () => {
    $("ce-haz").innerHTML = `<option value="all">All hazards</option>` + Object.entries(HAZ).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
    $("ce-haz").value = "all"; $("ce-ta").value = fmt(RELEASES[current]);
    $("ce-thr").oninput = run; $("ce-haz").onchange = run;
    $("ce-go").onclick = () => { try { const a = JSON.parse($("ce-ta").value); if (!Array.isArray(a)) throw new Error("expected a JSON array of alerts"); own = a; current = "Pasted alerts"; run(); } catch (e) { $("ce-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    $("ce-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(CLIPS, null, 1)], { type: "application/json" })); a.download = "captains-eye-clip-labels.json"; a.click(); };
    run();
  });
})();
