/* Joint torque data check suite (demo). Synthetic logs for four actuators on two firmware releases: a 5-minute
   zero-load hold while the motor warms, a known-weight sequence on a 0.10 m lever (1 g to 20 g), and 30 repeated
   contacts. The suite fits drift and temperature together, estimates gain and the 1 g step against noise, and
   checks dropouts and timestamp gaps, then reports per actuator and per firmware. Faults are planted and listed so
   the checks can be verified. Actuators, firmware and every number are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const FS = 20, G = 9.80665, LEVER = 0.10;                      // Hz, m/s^2, m
  const mNm = (grams) => grams / 1000 * G * LEVER * 1000;          // torque of a hanging mass, in mNm
  const MASSES = [0, 1, 0, 2, 0, 5, 0, 10, 0, 20, 0];
  const ACT = ["J1", "J2", "J3", "J4"], FW = ["fw 9.1", "fw 9.2"];
  // Planted properties per actuator and firmware (the "gold" the checks should recover).
  const PLANT = {
    "J1|fw 9.1": {}, "J2|fw 9.1": { drift: 0.40 }, "J3|fw 9.1": { tempco: 0.12 }, "J4|fw 9.1": { gaps: 3 },
    "J1|fw 9.2": { stuck: 6 }, "J2|fw 9.2": {}, "J3|fw 9.2": { gain: 1.06 }, "J4|fw 9.2": { gaps: 3 },
  };
  const NOISE = { "fw 9.1": 0.30, "fw 9.2": 0.18 };                  // mNm per sample
  const LIMITS = { drift: 0.10, tempco: 0.05, gain: 0.03, snr: 3, dropout: 0.001, cv: 5 };

  function makeLogs(a, fw, seed) {
    const r = rng(seed), p = PLANT[a + "|" + fw], sd = NOISE[fw], gain = p.gain || 1, off = 2 * (r() - 0.5);
    const sensor = (t, T, true_) => off + gain * true_ + (p.drift || 0) * t / 60 + (p.tempco || 0.01 * (r() - 0.5)) * (T - 25) + sd * gauss(r);
    const mk = (n, f) => { const L = { t: [], tau: [], temp: [] }; for (let i = 0; i < n; i++) { const t = i / FS, [T, tr] = f(t, i); L.t.push(+t.toFixed(3)); L.temp.push(+(T + 0.02 * gauss(r)).toFixed(3)); L.tau.push(+sensor(t, T, tr).toFixed(4)); } return L; };
    const hold = mk(300 * FS, (t) => [25 + 8 * (1 - Math.exp(-t / 90)), 0]);
    const seg = 4 * FS, weights = mk(MASSES.length * seg, (t, i) => [33, mNm(MASSES[Math.floor(i / seg)])]);
    const contacts = mk(30 * FS, (t, i) => { const k = Math.floor(i / FS), ph = (i % FS) / FS; return [33, ph < 0.3 ? 20 * (1 + 0.02 * gauss(rng(seed * 31 + k))) * Math.sin(Math.PI * ph / 0.3) : 0]; });
    const logs = { hold, weights, contacts };
    if (p.gaps) for (const L of Object.values(logs)) for (let g = 0; g < p.gaps; g++) { const at = Math.floor((0.2 + 0.25 * g) * L.t.length); for (const k of ["t", "tau", "temp"]) L[k].splice(at, 8); }
    if (p.stuck) for (const L of Object.values(logs)) for (let s = 0; s < p.stuck; s++) { const at = Math.floor((0.1 + 0.14 * s) * L.t.length); for (let j = 1; j < 8; j++) L.tau[at + j] = L.tau[at]; }
    return logs;
  }
  // ---- checks ----
  function solve3(A, b) { const M = A.map((row, i) => [...row, b[i]]); for (let c = 0; c < 3; c++) { let p = c; for (let i = c + 1; i < 3; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; [M[c], M[p]] = [M[p], M[c]]; for (let i = 0; i < 3; i++) if (i !== c) { const f = M[i][c] / M[c][c]; for (let j = c; j < 4; j++) M[i][j] -= f * M[c][j]; } } return M.map((row, i) => row[3] / row[i]); }
  function driftTemp(L) { // least squares: tau = a + b*(t/60) + c*(T-25), fitted jointly so warm-up is not read as drift
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], y = [0, 0, 0]; let n = 0;
    for (let i = 0; i < L.t.length; i++) { const x = [1, L.t[i] / 60, L.temp[i] - 25]; for (let j = 0; j < 3; j++) { y[j] += x[j] * L.tau[i]; for (let k = 0; k < 3; k++) A[j][k] += x[j] * x[k]; } n++; }
    const [a, b, c] = solve3(A, y); let ss = 0; for (let i = 0; i < n; i++) { const e = L.tau[i] - a - b * L.t[i] / 60 - c * (L.temp[i] - 25); ss += e * e; }
    const naive = (L.tau.slice(-FS * 30).reduce((s, v) => s + v, 0) / (FS * 30) - L.tau.slice(0, FS * 30).reduce((s, v) => s + v, 0) / (FS * 30)) / 4.5; // end-minus-start slope, mNm/min
    return { drift: b, tempco: c, sigma: Math.sqrt(ss / (n - 3)), naive };
  }
  function weightSteps(L) { // plateau means (skip the first second of each hold), baseline from the zero holds either side
    const seg = 4 * FS, mean = (i0) => { const xs = []; for (let i = 0; i < L.t.length; i++) { const k = Math.round(L.t[i] * FS); if (k >= i0 + FS && k < i0 + seg) xs.push(L.tau[i]); } return xs.reduce((s, v) => s + v, 0) / xs.length; };
    const means = MASSES.map((_, j) => mean(j * seg)), steps = [];
    for (let j = 1; j < MASSES.length; j += 2) steps.push({ g: MASSES[j], expected: mNm(MASSES[j]), measured: means[j] - (means[j - 1] + means[j + 1]) / 2 });
    const gain = steps.reduce((s, x) => s + x.measured * x.expected, 0) / steps.reduce((s, x) => s + x.expected * x.expected, 0);
    return { steps, gain };
  }
  function contactCV(L) { // peak per tap; taps whose 1 s window has a gap or a repeated sample are excluded, not scored
    const peaks = []; let skipped = 0;
    for (let k = 0; k < 30; k++) { const w = []; for (let i = 0; i < L.t.length; i++) if (L.t[i] >= k && L.t[i] < k + 1) w.push(L.tau[i]);
      if (w.length < FS || w.some((v, i) => i && v === w[i - 1])) { skipped++; continue; } peaks.push(Math.max(...w)); }
    const mu = peaks.reduce((s, v) => s + v, 0) / peaks.length; return { cv: 100 * Math.sqrt(peaks.reduce((s, v) => s + (v - mu) ** 2, 0) / (peaks.length - 1)) / mu, skipped }; }
  function integrity(logs) { let gaps = 0, stuck = 0, n = 0, worst = 0; for (const L of Object.values(logs)) { n += L.t.length; for (let i = 1; i < L.t.length; i++) { const dt = L.t[i] - L.t[i - 1]; if (dt > 1.5 / FS) { gaps++; worst = Math.max(worst, dt); } } let run = 1; for (let i = 1; i <= L.tau.length; i++) { if (i < L.tau.length && L.tau[i] === L.tau[i - 1]) run++; else { if (run >= 3) stuck += run - 1; run = 1; } } } return { gaps, worst, dropout: stuck / n, stuck }; }

  function analyse(a, fw) {
    const logs = makeLogs(a, fw, 1000 + ACT.indexOf(a) * 10 + FW.indexOf(fw)), dt = driftTemp(logs.hold), w = weightSteps(logs.weights), it = integrity(logs), cc = contactCV(logs.contacts), cv = cc.cv;
    const clip = w.steps.find((s) => s.g === 1);
    const checks = {
      drift: { v: dt.drift, fail: Math.abs(dt.drift) > LIMITS.drift, txt: `${dt.drift.toFixed(3)} mNm/min${Math.abs(dt.drift) > LIMITS.drift ? ` (a 1 g load's worth in ${(mNm(1) / Math.abs(dt.drift)).toFixed(1)} min)` : ""}` },
      tempco: { v: dt.tempco, fail: Math.abs(dt.tempco) > LIMITS.tempco, txt: `${dt.tempco.toFixed(3)} mNm/°C` },
      gain: { v: w.gain, fail: Math.abs(w.gain - 1) > LIMITS.gain, txt: `${((w.gain - 1) * 100).toFixed(1)}% gain error` },
      clip: { v: clip.measured / dt.sigma, fail: clip.measured / dt.sigma < LIMITS.snr, txt: `1 g step ${clip.measured.toFixed(2)} mNm (expected ${clip.expected.toFixed(2)}), noise ${dt.sigma.toFixed(2)}, SNR ${(clip.measured / dt.sigma).toFixed(1)}` },
      dropout: { v: it.dropout, fail: it.dropout > LIMITS.dropout, txt: `${it.stuck} repeated samples (${(100 * it.dropout).toFixed(2)}%)` },
      gaps: { v: it.gaps, fail: it.gaps > 0, txt: it.gaps ? `${it.gaps} gaps, longest ${it.worst.toFixed(2)} s` : "none" },
      cv: { v: cv, fail: cv > LIMITS.cv, txt: `peak CV ${cv.toFixed(1)}%${cc.skipped ? `, ${cc.skipped} of 30 taps excluded for bad data` : ""}` },
    };
    return { a, fw, logs, checks, naive: dt.naive, steps: w.steps };
  }
  const CHECKS = [["drift", "Drift at zero load"], ["tempco", "Temperature effect"], ["gain", "Gain vs known weights"], ["clip", "1 g (paperclip-scale) step vs noise"], ["dropout", "Dropouts (stuck samples)"], ["gaps", "Timestamp gaps"], ["cv", "Contact repeatability"]];
  const PLANT_OF = { drift: "drift", tempco: "tempco", gain: "gain", dropout: "stuck", gaps: "gaps" };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function plot(L, kind) {
    const W = 640, H = 220, Lm = 44, B = 26, T = 10, R = 40, n = L.t.length, step = Math.max(1, Math.floor(n / 900));
    const ys = L.tau, lo = Math.min(...ys), hi = Math.max(...ys), t1 = L.t[n - 1];
    const x = (t) => Lm + (t / t1) * (W - Lm - R), y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
    let d = ""; for (let i = 0; i < n; i += step) d += `${i ? "L" : "M"}${x(L.t[i]).toFixed(1)},${y(ys[i]).toFixed(1)}`;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Torque trace">`;
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; s += `<line x1="${Lm}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${Lm - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    s += `<path d="${d}" fill="none" stroke="#2f5bea" stroke-width="1.2"/>`;
    if (kind === "hold") { const tl = Math.min(...L.temp), th = Math.max(...L.temp), yt = (v) => T + (1 - (v - tl) / (th - tl || 1)) * (H - T - B); let dt = ""; for (let i = 0; i < n; i += step) dt += `${i ? "L" : "M"}${x(L.t[i]).toFixed(1)},${yt(L.temp[i]).toFixed(1)}`; s += `<path d="${dt}" fill="none" stroke="#c08a2c" stroke-width="1.5"/><text x="${W - R + 4}" y="${yt(th) + 4}" font-size="10" fill="#c08a2c">${th.toFixed(1)}°C</text><text x="${W - R + 4}" y="${yt(tl) + 4}" font-size="10" fill="#c08a2c">${tl.toFixed(1)}°C</text>`; }
    for (let i = 1; i < n; i++) if (L.t[i] - L.t[i - 1] > 1.5 / FS) s += `<rect x="${x(L.t[i - 1])}" y="${T}" width="${Math.max(2, x(L.t[i]) - x(L.t[i - 1]))}" height="${H - T - B}" fill="#b3261e" opacity=".25"/>`;
    return s + `<text x="${(Lm + W - R) / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#5d6170">seconds (0 to ${t1.toFixed(0)}) · torque in mNm${kind === "hold" ? " · amber: temperature" : ""}${""}</text></svg>`;
  }
  let RES = null;
  function report() {
    if (!RES) RES = Object.fromEntries(ACT.flatMap((a) => FW.map((fw) => [a + "|" + fw, analyse(a, fw)])));
    let agree = 0, total = 0;
    const rows = ACT.map((a) => CHECKS.map(([k, label], ci) => {
      const cells = FW.map((fw) => { const c = RES[a + "|" + fw].checks[k], planted = PLANT_OF[k] ? !!PLANT[a + "|" + fw][PLANT_OF[k]] : false; total++; if (planted === c.fail) agree++;
        return `<td class="small"><span class="pill ${c.fail ? "bad" : "good"}">${c.fail ? "fail" : "pass"}</span> ${esc(c.txt)}${planted !== c.fail ? ' <span class="pill warn">disagrees with planted fault</span>' : ""}</td>`; });
      const f0 = RES[a + "|fw 9.1"].checks[k].fail, f1 = RES[a + "|fw 9.2"].checks[k].fail;
      return `<tr>${ci === 0 ? `<td rowspan="${CHECKS.length}"><b>${a}</b></td>` : ""}<td class="small">${label}</td>${cells.join("")}<td>${f0 && !f1 ? '<span class="pill good">fixed</span>' : !f0 && f1 ? '<span class="pill bad">new in 9.2</span>' : f0 && f1 ? '<span class="pill warn">still failing</span>' : ""}</td></tr>`;
    }).join("")).join("");
    const fails = (fw) => ACT.reduce((s, a) => s + CHECKS.filter(([k]) => RES[a + "|" + fw].checks[k].fail).length, 0);
    document.getElementById("si-sum").innerHTML = `<div class="grid3"><div class="card"><div class="label">Failed checks, fw 9.1</div><div class="stat">${fails("fw 9.1")}<small> of ${ACT.length * CHECKS.length}</small></div></div><div class="card"><div class="label">Failed checks, fw 9.2</div><div class="stat">${fails("fw 9.2")}<small> of ${ACT.length * CHECKS.length}</small></div></div><div class="card"><div class="label">Checks agree with planted faults</div><div class="stat">${agree}/${total}</div><div class="note">Each planted fault is listed in the source.</div></div></div>`;
    document.getElementById("si-table").innerHTML = `<div class="tablewrap"><table><tr><th>Actuator</th><th>Check</th><th>fw 9.1</th><th>fw 9.2</th><th>Change</th></tr>${rows}</table></div>`;
    const j3 = RES["J3|fw 9.1"], tMax = Math.max(...j3.logs.hold.temp);
    document.getElementById("si-note").innerHTML = `Why drift and temperature are fitted together: on J3 with fw 9.1 the hold warms from 25 to ${tMax.toFixed(1)} °C and the torque rises with it. An end-minus-start slope reads that as ${j3.naive.toFixed(2)} mNm/min of drift; the joint fit gives ${j3.checks.drift.v.toFixed(3)} mNm/min of drift and ${j3.checks.tempco.v.toFixed(3)} mNm/°C of temperature effect, which is what was planted.`;
    draw();
  }
  function draw() {
    const a = document.getElementById("si-act").value || "J1", fw = document.getElementById("si-fw").value || "fw 9.1", kind = document.getElementById("si-log").value || "hold";
    const R = RES[a + "|" + fw];
    document.getElementById("si-plot").innerHTML = plot(R.logs[kind], kind) + (kind === "weights" ? `<div class="small">${R.steps.map((s) => `${s.g} g: <span class="mono">${s.measured.toFixed(2)}</span> / ${s.expected.toFixed(2)} mNm`).join(" · ")}</div>` : "");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("si-act").innerHTML = ACT.map((a) => `<option>${a}</option>`).join("");
    document.getElementById("si-fw").innerHTML = FW.map((f) => `<option>${f}</option>`).join("");
    document.getElementById("si-log").innerHTML = '<option value="hold">Zero-load hold, 5 min</option><option value="weights">Known weights, 1 to 20 g</option><option value="contacts">30 repeated contacts</option>';
    ["si-act", "si-fw", "si-log"].forEach((id) => (document.getElementById(id).onchange = draw));
    report();
  });
})();
