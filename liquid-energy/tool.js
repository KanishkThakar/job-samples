/* Inference benchmark harness (demo). A fixed prompt set with answers computed in code, three model sizes at three
   quantizations, a simulated run log per configuration and power state, and a harness that turns any run log into
   tokens per second, time to first token, p95 latency and accuracy. A 48-hour solar and battery simulation (one sunny
   day, one cloudy day) shows which power state the node is in, and what that does to throughput and quality.
   Hardware, power model, models and accuracy rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ---- invented accelerator and power model ----
  const HW = { memGB: 80, bwGBs: 3000, bwEff: 0.7, tflops: 800, flopEff: 0.45, pMax: 700, pIdle: 100, host: 150 };
  const STATES = { full: { label: "Full power (700 W)", cap: 700 }, capped: { label: "Capped (450 W)", cap: 450 }, low: { label: "Low battery (300 W, INT4 fallback)", cap: 300, int4: true } };
  // Demo assumption: dynamic power grows with clock^2.5, so clock = (dynamic share)^(1/2.5); memory-bound decode only
  // partly follows the clock (0.4 + 0.6 × clock); compute-bound prefill follows it fully.
  const clock = (cap) => Math.pow((cap - HW.pIdle) / (HW.pMax - HW.pIdle), 1 / 2.5);
  const MODELS = { "Model S (8B)": 8, "Model M (32B)": 32, "Model L (70B)": 70 };
  const QUANT = { FP16: 2, INT8: 1, INT4: 0.53 }; // bytes per parameter, INT4 including group scales
  const ACC = { "Model S (8B)": { FP16: 0.8, INT8: 0.79, INT4: 0.7 }, "Model M (32B)": { FP16: 0.9, INT8: 0.9, INT4: 0.83 }, "Model L (70B)": { FP16: 0.95, INT8: 0.94, INT4: 0.9 } };
  const weightsGB = (m, q) => MODELS[m] * QUANT[q];
  const fits = (m, q) => weightsGB(m, q) <= HW.memGB * 0.9; // leave 10% for KV cache and activations
  function speed(m, q, cap) { const c = clock(cap); return { decode: ((HW.bwGBs * HW.bwEff) / weightsGB(m, q)) * (0.4 + 0.6 * c), prefillTokS: (HW.tflops * 1e12 * HW.flopEff * c) / (2 * MODELS[m] * 1e9) }; }

  // ---- fixed prompt set; gold answers are computed, not typed ----
  const DAYN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function prompts() {
    const r = rng(77), P = [], SYS = 380; // shared system prompt, in tokens
    const add = (text, gold, kind, corrupt) => P.push({ id: `P${String(P.length + 1).padStart(2, "0")}`, kind, text, gold: String(gold), corrupt, inTok: SYS + Math.ceil(text.length / 4), outTok: 40 + Math.floor(r() * 160) });
    for (let i = 0; i < 10; i++) { const a = 100 + Math.floor(r() * 900), b = 11 + Math.floor(r() * 89); add(`What is ${a} × ${b}? Reply with the number only.`, a * b, "arithmetic", (g, k) => String(+g + (k % 2 ? 1 : -1) * 10 ** (1 + (k % 3)))); }
    for (let i = 0; i < 10; i++) { const km = 5 + Math.floor(r() * 400); add(`Convert ${km} km to miles, rounded to 2 decimals.`, (km / 1.609344).toFixed(2), "units", (g, k) => (+g + 0.01 * (1 + (k % 5))).toFixed(2)); }
    for (let i = 0; i < 10; i++) { const ms = Date.UTC(1990 + Math.floor(r() * 40), Math.floor(r() * 12), 1 + Math.floor(r() * 28)); const d = new Date(ms); add(`What day of the week was ${d.toISOString().slice(0, 10)}?`, DAYN[d.getUTCDay()], "calendar", (g, k) => DAYN[(DAYN.indexOf(g) + 1 + (k % 6)) % 7]); }
    for (let i = 0; i < 10; i++) { const xs = Array.from({ length: 6 }, () => Math.floor(r() * 90) + 10); add(`Sort ascending: ${xs.join(", ")}`, xs.slice().sort((a, b) => a - b).join(", "), "sorting", (g, k) => { const s = g.split(", "); let j = k % 5; if (s[j] === s[j + 1]) j = (j + 1) % 5; [s[j], s[j + 1]] = [s[j + 1], s[j]]; return s.join(", "); }); }
    return P;
  }

  // Simulated answers: each model gets a seeded ordering of prompt difficulty, spread evenly over [0, 1), and answers a
  // prompt correctly when its difficulty is below the configuration's accuracy rate (so rates are met exactly).
  let DIFF = null;
  function difficulty(n) { return Object.fromEntries(Object.keys(MODELS).map((m, mi) => { const r = rng(500 + mi), idx = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } const d = Array(n); idx.forEach((k, rank) => (d[k] = (rank + 0.5) / n)); return [m, d]; })); }
  // ---- simulated run log: one record per prompt, for a configuration in a power state ----
  function runLog(PR, m, q, state) {
    const st = STATES[state], qq = st.int4 ? "INT4" : q; if (!fits(m, qq)) return [];
    const sp = speed(m, qq, st.cap), rTime = rng(9 + Object.keys(MODELS).indexOf(m) * 31 + Object.keys(QUANT).indexOf(qq) * 7 + st.cap);
    return PR.map((p, k) => {
      const u = DIFF[m][k]; // per-model difficulty of each prompt: a prompt a quantization gets right is also right at every more precise one, and in every power state
      const ttft = 15 + (p.inTok / sp.prefillTokS) * 1000 * (1 + 0.1 * rTime()), tps = sp.decode * (0.95 + 0.1 * rTime());
      return { prompt: p.id, power: state, quant: qq, ttft_ms: Math.round(ttft), total_ms: Math.round(ttft + (p.outTok / tps) * 1000), out_tokens: p.outTok, answer: u < ACC[m][qq] ? p.gold : p.corrupt(p.gold, k) };
    });
  }
  // ---- the harness: any run log -> metrics per power state ----
  const pct = (a, q) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };
  const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
  function harness(PR, log) {
    const gold = Object.fromEntries(PR.map((p) => [p.id, p.gold])), by = {};
    for (const r of log) (by[r.power] = by[r.power] || []).push(r);
    return Object.fromEntries(Object.entries(by).map(([k, rs]) => [k, { n: rs.length, quant: [...new Set(rs.map((r) => r.quant))].join("/"),
      tps: pct(rs.map((r) => r.out_tokens / ((r.total_ms - r.ttft_ms) / 1000)), 0.5), ttft: pct(rs.map((r) => r.ttft_ms), 0.5), p95: pct(rs.map((r) => r.total_ms), 0.95),
      acc: rs.filter((r) => gold[r.prompt] !== undefined && norm(r.answer) === norm(gold[r.prompt])).length / rs.length, wrong: rs.filter((r) => norm(r.answer) !== norm(gold[r.prompt])).map((r) => r.prompt) }]));
  }

  const SIM = { peak: 3.0, cloudy: 0.3, soc0: 0.7 }; // solar peak kW per accelerator share, cloudy-day factor, starting charge
  // ---- 48 h solar and battery simulation, 15-minute steps; day 1 sunny, day 2 cloudy ----
  function simulate(kWh) {
    const out = []; let soc = SIM.soc0, off = false;
    for (let i = 0; i < 192; i++) {
      const h = (i % 96) / 4 + 0.125, day = i < 96 ? 0 : 1;
      const solar = h > 6 && h < 18 ? SIM.peak * Math.sin((Math.PI * (h - 6)) / 12) * (day ? SIM.cloudy : 1) : 0; // kW for this accelerator's share
      let state;
      if (off) { if (soc >= 0.15) off = false; }
      if (!off) state = soc >= 0.5 || solar >= (STATES.full.cap + HW.host) / 1000 ? "full" : soc >= 0.25 ? "capped" : soc >= 0.08 ? "low" : null;
      if (!state) off = true;
      const load = off ? 0 : (STATES[state].cap + HW.host) / 1000;
      soc = Math.min(1, Math.max(0, soc + ((solar - load) * 0.25) / kWh));
      out.push({ i, h, day, solar, state: off ? "off" : state, soc });
    }
    return out;
  }
  const SCOL = { full: "#1f7a4d", capped: "#c08a2c", low: "#b3261e", off: "#17181c" };
  function dayChart(sim, m, q) {
    const W = 680, H = 200, L = 36, B = 26, T = 8, R = 8, x = (i) => L + (i / 192) * (W - L - R), y = (v) => T + (1 - v) * (H - T - B - 12);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Battery and power state over 48 hours">`;
    sim.forEach((p) => { s += `<rect x="${x(p.i)}" y="${H - B - 8}" width="${x(1) - x(0) + 0.3}" height="8" fill="${SCOL[p.state]}"/>`; });
    s += `<path d="${sim.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.soc).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="2"/>`;
    s += `<path d="${sim.map((p, k) => `${k ? "L" : "M"}${x(p.i).toFixed(1)},${y(p.solar / SIM.peak).toFixed(1)}`).join("")}" fill="none" stroke="#e0a400" stroke-width="1.2" stroke-dasharray="3 2"/>`;
    [0, 0.5, 1].forEach((v) => (s += `<text x="${L - 4}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v * 100}%</text>`));
    s += `<line x1="${x(96)}" x2="${x(96)}" y1="${T}" y2="${H - B}" stroke="#8b93a7" stroke-dasharray="3 3"/><text x="${x(48)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#5d6170">Day 1, sunny</text><text x="${x(144)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#5d6170">Day 2, cloudy</text>`;
    return s + `</svg><div class="row small" style="gap:12px"><span style="color:#2f5bea">battery charge</span><span style="color:#a07800">solar (dashed)</span>${Object.entries(SCOL).map(([k, c]) => `<span><span style="display:inline-block;width:10px;height:10px;background:${c}"></span> ${k === "off" ? "node off" : STATES[k].label}</span>`).join("")}</div>`;
  }

  let PR = null;
  const fmt = (v, d) => (v === null || v === undefined ? "n/a" : v.toFixed(d));
  function render() {
    const kWh = +document.getElementById("le-bat").value; document.getElementById("le-batv").textContent = kWh;
    const [m, q] = document.getElementById("le-cfg").value.split("|");
    let log; const msg = document.getElementById("le-msg");
    try { log = JSON.parse(document.getElementById("le-ta").value); if (!Array.isArray(log)) throw new Error("expected a list of records"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
    const H = harness(PR, log), sim = simulate(kWh);
    const hours = (day, st) => sim.filter((p) => p.day === day && p.state === st).length / 4;
    const tokDay = (day) => sim.filter((p) => p.day === day && p.state !== "off").reduce((s, p) => s + (H[p.state] ? H[p.state].tps * 900 : 0), 0);
    const accDay = (day) => { const on = sim.filter((p) => p.day === day && p.state !== "off" && H[p.state]); return on.length ? on.reduce((s, p) => s + H[p.state].acc, 0) / on.length : null; };
    document.getElementById("le-sel").innerHTML = `<div class="tablewrap"><table><tr><th>Power state</th><th>Weights</th><th>Tokens/s (median)</th><th>Time to first token (median)</th><th>End-to-end p95</th><th>Accuracy on ${PR.length} prompts</th></tr>${Object.keys(STATES).map((k) => { const h = H[k]; return `<tr><td>${STATES[k].label}</td>${h ? `<td class="mono">${esc(h.quant)}</td><td class="mono">${fmt(h.tps, 1)}</td><td class="mono">${fmt(h.ttft, 0)} ms</td><td class="mono">${fmt(h.p95 / 1000, 2)} s</td><td class="mono">${Math.round(100 * h.acc)}%${h.wrong.length ? ` <span class="note">wrong: ${h.wrong.join(", ")}</span>` : ""}</td>` : '<td colspan="5" class="note">no records (does not fit in memory)</td>'}</tr>`; }).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">48 hours with a ${kWh} kWh battery share</div>${dayChart(sim, m, q)}
      <div class="tablewrap" style="margin-top:10px"><table><tr><th></th><th>Full</th><th>Capped</th><th>Low + INT4</th><th>Off</th><th>Tokens served (one stream)</th><th>Time-weighted accuracy</th></tr>${[0, 1].map((d) => `<tr><td>${d ? "Cloudy day" : "Sunny day"}</td>${["full", "capped", "low", "off"].map((s) => `<td class="mono">${hours(d, s)} h</td>`).join("")}<td class="mono">${(tokDay(d) / 1e6).toFixed(2)} M</td><td class="mono">${accDay(d) === null ? "n/a" : Math.round(100 * accDay(d)) + "%"}</td></tr>`).join("")}</table></div></div>`;
    void q;
  }
  function overview() {
    const rows = [];
    for (const m of Object.keys(MODELS)) for (const q of Object.keys(QUANT)) {
      if (!fits(m, q)) { rows.push(`<tr><td>${m}</td><td>${q}</td><td class="mono">${weightsGB(m, q).toFixed(0)} GB</td><td colspan="4" class="note">does not fit in ${HW.memGB} GB</td></tr>`); continue; }
      const H = harness(PR, ["full", "capped"].flatMap((s) => runLog(PR, m, q, s)));
      rows.push(`<tr><td>${m}</td><td>${q}</td><td class="mono">${weightsGB(m, q).toFixed(1)} GB</td><td class="mono">${fmt(H.full.tps, 1)}</td><td class="mono">${fmt(H.capped.tps, 1)}</td><td class="mono">${fmt(H.full.ttft, 0)} ms</td><td class="mono">${Math.round(100 * H.full.acc)}%</td></tr>`);
    }
    document.getElementById("le-all").innerHTML = `<div class="tablewrap"><table><tr><th>Model</th><th>Quantization</th><th>Weights</th><th>Tokens/s at 700 W</th><th>Tokens/s at 450 W</th><th>First token at 700 W</th><th>Accuracy</th></tr>${rows.join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    PR = prompts(); DIFF = difficulty(PR.length);
    document.getElementById("le-prompts").innerHTML = `<div class="tablewrap" style="max-height:300px;overflow:auto"><table><tr><th>Id</th><th>Prompt</th><th>Gold answer (computed)</th><th>Tokens in / out</th></tr>${PR.map((p) => `<tr><td class="mono">${p.id}</td><td class="small">${esc(p.text)}</td><td class="mono small">${esc(p.gold)}</td><td class="mono">${p.inTok} / ${p.outTok}</td></tr>`).join("")}</table></div>`;
    const cfg = document.getElementById("le-cfg");
    cfg.innerHTML = Object.keys(MODELS).flatMap((m) => Object.keys(QUANT).filter((q) => fits(m, q)).map((q) => `<option value="${m}|${q}">${m}, ${q}</option>`)).join(""); cfg.value = "Model M (32B)|INT8";
    const load = () => { const [m, q] = cfg.value.split("|"); document.getElementById("le-ta").value = JSON.stringify(Object.keys(STATES).flatMap((s) => runLog(PR, m, q, s)), null, 1); render(); };
    cfg.onchange = load; document.getElementById("le-bat").oninput = render; document.getElementById("le-go").onclick = render;
    overview(); load();
  });
})();
