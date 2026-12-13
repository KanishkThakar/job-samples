/* Instrument data checks (demo). One synthetic lab day: six instruments (two balances, two pH meters, a UV-Vis and a
   Karl Fischer titrator) send readings to a LIMS, an ELN or an SDMS. The script matches every raw reading to the
   record that arrived, and flags unit changes, decimal shifts, missing and repeated readings and timestamp drift
   (a constant time zone offset or a clock that runs fast), then writes a report per instrument. Instrument models,
   sites, samples and values are invented; the raw line format is generic, not any vendor's protocol.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const TO_BASE = { g: 1, mg: 1e-3, pH: 1, AU: 1, "%": 1, ppm: 1e-4 }; // factor to the family's base unit
  const FAMILY = { g: "mass", mg: "mass", pH: "pH", AU: "abs", "%": "water", ppm: "water" };
  const INST = [
    { id: "INS-9101", model: "Plinko AX-220 balance", dest: "LIMS", tz: 330, unit: "g", dp: 4, lo: 0.2, hi: 4.5, fault: "unit" },
    { id: "INS-9102", model: "Plinko AX-220 balance", dest: "LIMS", tz: 60, unit: "g", dp: 4, lo: 0.2, hi: 4.5, fault: "timezone" },
    { id: "INS-9103", model: "Zubra P7 pH meter", dest: "ELN", tz: 330, unit: "pH", dp: 2, lo: 4, hi: 9, fault: "decimal" },
    { id: "INS-9104", model: "Quorlex 9 UV-Vis", dest: "SDMS", tz: 330, unit: "AU", dp: 3, lo: 0.1, hi: 1.5, fault: "gaps" },
    { id: "INS-9105", model: "Titrex K2 Karl Fischer", dest: "LIMS", tz: 0, unit: "%", dp: 3, lo: 0.05, hi: 2, fault: "drift" },
    { id: "INS-9106", model: "Zubra P7 pH meter", dest: "ELN", tz: 330, unit: "pH", dp: 2, lo: 4, hi: 9, fault: null },
  ];
  const PLANTED = { "INS-9101": ["unit"], "INS-9102": ["time zone"], "INS-9103": ["decimal"], "INS-9104": ["missing", "repeated"], "INS-9105": ["clock drift"] };
  const DAY = Date.UTC(2026, 11, 10), N = 16;
  const isoLocal = (utcMs, tz) => { const d = new Date(utcMs + tz * 6e4).toISOString().slice(0, 19), s = tz < 0 ? "-" : "+", a = Math.abs(tz); return `${d}${s}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`; };
  const isoUtc = (ms) => new Date(ms).toISOString().slice(0, 19) + "Z";
  // Raw lines as the connector captured them, and the records that reached each system.
  const RAW = [], DEST = [];
  INST.forEach((I, k) => {
    const r = rng(300 + k); let t = DAY + (8 * 60 - I.tz) * 6e4 + Math.floor(600 * r()) * 1e3; // 08:00 local, plus a few minutes
    for (let i = 1; i <= N; i++) {
      t += (22 + Math.floor(20 * r())) * 6e4 + Math.floor(60 * r()) * 1e3;
      const v = +(I.lo + (I.hi - I.lo) * r()).toFixed(I.dp), sample = `SMP-${9000 + k * 100 + i}`;
      let unit = I.unit, shown = v.toFixed(I.dp);
      if (I.fault === "unit" && i >= 10) { unit = "mg"; shown = (v * 1000).toFixed(1); }        // new firmware prints mg from reading 10
      RAW.push({ instrument: I.id, seq: i, sample, ts: isoLocal(t, I.tz), value: shown, unit });
      let dv = +shown, dt = t + Math.round(4 * (r() - 0.5)) * 1e3;                               // a few seconds of normal transfer jitter
      if (I.fault === "unit" && i >= 10) dv = +shown;                                           // driver keeps writing g
      if (I.fault === "timezone") dt += I.tz * 6e4;                                             // local time written as if it were UTC
      if (I.fault === "decimal" && (i === 5 || i === 13)) dv = Math.round(v * 100);              // decimal point dropped
      if (I.fault === "drift") dt += Math.round((t - DAY) / 36e5 * 5) * 1e3 - 40e3;              // PC clock gains 5 s an hour
      if (I.fault === "gaps" && (i === 7 || i === 8)) continue;                                  // buffer overflow, two readings lost
      const rec = { system: I.dest, instrument: I.id, sample, ts: isoUtc(dt), value: dv, unit: I.unit };
      DEST.push(rec); if (I.fault === "gaps" && i === 12) DEST.push({ ...rec });                 // resent after a timeout
    }
  });
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const hm = (min) => `${min < 0 ? "-" : "+"}${Math.floor(Math.abs(min) / 60)} h ${String(Math.round(Math.abs(min) % 60)).padStart(2, "0")} min`;
  function check(raw, dest, P) {
    const out = {};
    for (const I of INST) {
      const R = raw.filter((x) => x.instrument === I.id).sort((a, b) => a.seq - b.seq), D = dest.filter((x) => x.instrument === I.id), issues = [], pairs = [];
      const res = Math.pow(10, -I.dp);
      // unit seen in the raw stream over time
      for (let i = 1; i < R.length; i++) if (R[i].unit !== R[i - 1].unit) issues.push({ type: "unit", text: `raw output switched from ${R[i - 1].unit} to ${R[i].unit} at reading ${R[i].seq} (${R[i].ts}); check for a firmware or settings change` });
      const used = new Set();
      for (const x of R) {
        const ms = D.map((d, j) => [d, j]).filter(([d, j]) => d.sample === x.sample && !used.has(j));
        if (!ms.length) { issues.push({ type: "missing", seq: x.seq, text: `reading ${x.seq} (${x.sample}, ${x.value} ${x.unit}) never reached the ${I.dest}` }); continue; }
        const [d, j] = ms[0]; used.add(j); pairs.push({ x, d });
        if (ms.length > 1) ms.slice(1).forEach(([, jj]) => { used.add(jj); issues.push({ type: "repeated", seq: x.seq, text: `reading ${x.seq} (${x.sample}) is stored ${ms.length} times in the ${I.dest}` }); });
        const rv = parseFloat(x.value), ok = FAMILY[x.unit] === FAMILY[d.unit], conv = ok ? rv * TO_BASE[x.unit] / TO_BASE[d.unit] : NaN;
        if (!ok) { issues.push({ type: "unit", seq: x.seq, text: `reading ${x.seq}: raw unit ${x.unit} cannot become ${d.unit}` }); continue; }
        if (Math.abs(d.value - conv) <= res / 2 + 1e-9) continue;
        if (x.unit !== d.unit && Math.abs(d.value - rv) <= res / 2 + 1e-9) { issues.push({ type: "unit", seq: x.seq, text: `reading ${x.seq}: raw ${x.value} ${x.unit} stored as ${d.value} ${d.unit}, number copied without converting (${(d.value / conv).toFixed(0)}× too large)` }); continue; }
        const k = Math.round(Math.log10(Math.abs(d.value / conv)));
        if (k && Math.abs(d.value - conv * Math.pow(10, k)) <= Math.pow(10, k) * res / 2 + 1e-9) issues.push({ type: "decimal", seq: x.seq, text: `reading ${x.seq}: raw ${x.value} ${x.unit} stored as ${d.value}, decimal point moved ${Math.abs(k)} place${Math.abs(k) > 1 ? "s" : ""}` });
        else issues.push({ type: "value", seq: x.seq, text: `reading ${x.seq}: raw ${x.value} ${x.unit} stored as ${d.value} ${d.unit}` });
      }
      D.forEach((d, j) => { if (!used.has(j)) issues.push({ type: "orphan", text: `${d.sample} in the ${I.dest} has no raw reading` }); });
      // timestamps: destination minus raw, in seconds, against hours since the first reading
      const pts = pairs.map(({ x, d }) => ({ h: (Date.parse(x.ts) - Date.parse(R[0].ts)) / 36e5, s: (Date.parse(d.ts) - Date.parse(x.ts)) / 1e3 }));
      let slope = 0, med = 0;
      if (pts.length > 2) {
        med = median(pts.map((p) => p.s));
        const mh = pts.reduce((a, p) => a + p.h, 0) / pts.length, ms = pts.reduce((a, p) => a + p.s, 0) / pts.length;
        slope = pts.reduce((a, p) => a + (p.h - mh) * (p.s - ms), 0) / (pts.reduce((a, p) => a + (p.h - mh) ** 2, 0) || 1);
        const span = Math.max(...pts.map((p) => p.h)), resid = pts.map((p) => Math.abs(p.s - med));
        if (Math.abs(med) >= 900 && Math.abs(med / 900 - Math.round(med / 900)) < 0.05 && median(resid) < P.tol) issues.push({ type: "time zone", text: `every record is ${hm(med / 60)} off the instrument time, a whole time zone step: local time stored as UTC (site offset ${hm(I.tz)})` });
        else if (Math.abs(slope * span) > P.tol) issues.push({ type: "clock drift", text: `timestamps drift ${slope > 0 ? "+" : ""}${slope.toFixed(1)} s per hour, from ${pts[0].s.toFixed(0)} s to ${pts[pts.length - 1].s.toFixed(0)} s over ${span.toFixed(1)} h` });
        else { const far = pts.filter((p) => Math.abs(p.s) > P.tol).length; if (far) issues.push({ type: "clock drift", text: `${far} record${far > 1 ? "s" : ""} more than ${P.tol} s from the instrument time` }); }
      }
      out[I.id] = { I, R, D, pairs, pts, issues, slope, med };
    }
    return out;
  }
  const ADVICE = { unit: "Read the unit from each raw line instead of assuming one, and alert when an instrument's unit changes.", decimal: "Check the parser for decimal separators and fixed-width fields on this model.", missing: "Compare sequence numbers on each transfer and re-request gaps from the instrument buffer.", repeated: "Deduplicate on instrument, sample and reading time before writing.", orphan: "Find where these records came from before trusting them.", value: "Compare the raw line and the stored value by hand.", "time zone": "Apply the site time zone before writing UTC.", "clock drift": "Sync the instrument or its PC clock, or stamp readings on receipt." };
  const TYPES = ["unit", "decimal", "missing", "repeated", "time zone", "clock drift"];
  function spark(v) { // timestamp difference over the day
    const W = 300, H = 90, L = 44, B = 16, pts = v.pts; if (!pts.length) return "";
    const lo = Math.min(0, ...pts.map((p) => p.s)), hi = Math.max(0, ...pts.map((p) => p.s)), span = hi - lo || 1, xm = Math.max(...pts.map((p) => p.h)) || 1;
    const x = (h) => L + (h / xm) * (W - L - 6), y = (s) => 6 + (1 - (s - lo) / span) * (H - B - 6);
    const unit = Math.abs(hi) >= 600 || Math.abs(lo) >= 600 ? 60 : 1, lab = (s) => `${(s / unit).toFixed(0)} ${unit === 60 ? "min" : "s"}`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:420px" role="img" aria-label="Timestamp difference over the day"><line x1="${L}" x2="${W - 6}" y1="${y(0)}" y2="${y(0)}" stroke="#ecebe5"/><text x="${L - 4}" y="${y(hi) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${lab(hi)}</text><text x="${L - 4}" y="${y(lo) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${lab(lo)}</text><text x="${(L + W) / 2}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">hours since first reading (0 to ${xm.toFixed(1)})</text><path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p.h).toFixed(1)},${y(p.s).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="2"/>${pts.map((p) => `<circle cx="${x(p.h).toFixed(1)}" cy="${y(p.s).toFixed(1)}" r="2.5" fill="#2f5bea"/>`).join("")}</svg>`;
  }
  let LAST = null;
  function run() {
    const $ = (id) => document.getElementById(id);
    let dest; try { dest = JSON.parse($("in-ta").value); if (!Array.isArray(dest)) throw new Error("expected a JSON array of records"); } catch (e) { $("in-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const P = { tol: +$("in-tol").value }, res = check(RAW, dest, P), vals = Object.values(res); LAST = res;
    const kinds = (v) => [...new Set(v.issues.map((i) => i.type))];
    const caught = Object.entries(PLANTED).filter(([id, ts]) => ts.every((t) => kinds(res[id]).includes(t))).length, falseF = vals.filter((v) => !PLANTED[v.I.id] && v.issues.length).length;
    const bad = vals.reduce((a, v) => a + new Set(v.issues.filter((i) => i.seq).map((i) => i.seq)).size, 0);
    $("in-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Instruments needing support</div><div class="stat" style="color:var(--bad)">${vals.filter((v) => v.issues.length).length} <small>of ${vals.length}</small></div><div class="note">${RAW.length} raw readings, ${dest.length} records received.</div></div>
      <div class="card"><div class="label">Readings a QA reviewer would trace</div><div class="stat">${bad}</div><div class="note">Wrong value or unit, missing or repeated. Time issues are counted per instrument.</div></div>
      <div class="card"><div class="label">Planted faults caught</div><div class="stat">${caught}/${Object.keys(PLANTED).length}</div><div class="note">${falseF} flag${falseF === 1 ? "" : "s"} on the clean instrument (synthetic data only).</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Instrument</th><th>To</th><th>Raw · received</th>${TYPES.map((t) => `<th>${t}</th>`).join("")}</tr>${vals.map((v) => `<tr><td><b class="mono">${v.I.id}</b> ${esc(v.I.model)}</td><td>${v.I.dest}</td><td class="mono">${v.R.length} · ${v.D.length}</td>${TYPES.map((t) => { const n = v.issues.filter((i) => i.type === t).length; return `<td>${n ? `<span class="pill bad">${n}</span>` : '<span class="note">0</span>'}</td>`; }).join("")}</tr>`).join("")}</table></div>`;
    const sel = $("in-inst"); if (!sel.value) sel.value = "INS-9101"; report();
  }
  function report() {
    const $ = (id) => document.getElementById(id); if (!LAST) return; const v = LAST[$("in-inst").value] || LAST["INS-9101"], I = v.I;
    const ks = [...new Set(v.issues.map((i) => i.type))];
    const lines = [`${I.id} ${I.model} → ${I.dest} · site time zone ${hm(I.tz)} · ${v.R.length} raw readings, ${v.D.length} records received`,
      `Timestamp difference (received minus instrument): median ${v.med.toFixed(0)} s, trend ${v.slope.toFixed(1)} s per hour`, ""].concat(v.issues.length ? v.issues.map((i) => `[${i.type}] ${i.text}`) : ["No issues. Raw output and received records match."]).concat(ks.length ? ["", "Suggested next step:"].concat(ks.map((k) => `  ${k}: ${ADVICE[k]}`)) : []);
    $("in-report").innerHTML = `<div class="label" style="margin-top:4px">Received minus instrument time</div>${spark(v)}<pre style="white-space:pre-wrap;margin:10px 0 0">${esc(lines.join("\n"))}</pre>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("in-raw").textContent = RAW.map((x) => `${x.ts} ${x.instrument} #${String(x.seq).padStart(2, "0")} ${x.sample} ${x.value} ${x.unit}`).join("\n");
    $("in-ta").value = JSON.stringify(DEST, null, 1);
    $("in-inst").innerHTML = INST.map((I) => `<option value="${I.id}">${I.id} ${esc(I.model)} → ${I.dest}</option>`).join("");
    $("in-tol").oninput = run; $("in-go").onclick = run; $("in-inst").onchange = report;
    $("in-dl").onclick = () => { if (!LAST) return; const q = (s) => `"${String(s).replace(/"/g, '""')}"`, rows = [["instrument", "model", "system", "check", "detail"].join(",")]; Object.values(LAST).forEach((v) => v.issues.forEach((i) => rows.push([v.I.id, v.I.model, v.I.dest, i.type, i.text].map(q).join(",")))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); a.download = "instrument-data-checks.csv"; a.click(); };
    run();
  });
})();
