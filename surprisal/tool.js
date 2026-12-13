/* Planted pattern benchmark (demo). Synthetic daily datasets (24 slices × 120 days each) with known planted patterns:
   fraud rings (a small lift on a few slices at once), customer segment shifts (a step on one slice), a drifting baseline
   (every slice creeps up), plus clean controls, one of them with a holiday dip that is on the calendar. Two releases
   of a discovery loop run on them in the browser, and the script scores patterns found, days to detection and false
   discoveries. Everything is generated from fixed seeds. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 120, SL = 24;

  // Each spec: what is planted, where and when. lift(d) is the multiplier on the planted slices on day d.
  const SPECS = [
    { name: "Card payments A", kind: "fraud ring", seed: 11, slices: [3, 11, 17], start: 78, lift: (d) => 1.14 },
    { name: "Card payments B", kind: "fraud ring", seed: 12, slices: [5, 6, 20], start: 60, lift: (d) => 1.12 },
    { name: "Customer behaviour A", kind: "segment shift", seed: 13, slices: [8], start: 70, lift: (d) => 0.75 },
    { name: "Customer behaviour B", kind: "segment shift", seed: 14, slices: [14], start: 85, lift: (d) => 1.18 },
    { name: "Usage baseline", kind: "drifting baseline", seed: 15, slices: "all", start: 50, lift: (d) => 1 + 0.004 * (d - 50) },
    { name: "Control 1", kind: "none", seed: 16 },
    { name: "Control 2 (noisier)", kind: "none", seed: 17, over: 0.09 },
    { name: "Control 3 (holiday)", kind: "none", seed: 18, holiday: 90 },
  ];
  function makeData(spec) {
    const r = rng(spec.seed); const over = spec.over || 0.04;
    const sl = spec.slices === "all" ? [...Array(SL).keys()] : spec.slices || [];
    const series = [];
    for (let s = 0; s < SL; s++) {
      const lam = 50 + 150 * r(); const ys = [];
      for (let d = 0; d < DAYS; d++) {
        let m = lam * (sl.includes(s) && d >= spec.start ? spec.lift(d) : 1) * (d === spec.holiday ? 0.7 : 1);
        ys.push(Math.max(0, Math.round(m + gauss(r) * Math.sqrt(m + (over * m) ** 2))));
      }
      series.push(ys);
    }
    return { ...spec, sl, series, calendar: spec.holiday ? [spec.holiday] : [] };
  }
  const DATA = SPECS.map(makeData);

  const meanSd = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return [m, Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)) || 1]; };
  // Release v1: a one-day spike test per slice against the trailing 28 days. Every alarm is its own discovery.
  function spike(D, th) {
    const out = [];
    D.series.forEach((ys, s) => { let quiet = -1; for (let d = 28; d < DAYS; d++) { if (d <= quiet) continue; const [m, sd] = meanSd(ys.slice(d - 28, d)); const z = (ys[d] - m) / sd; if (Math.abs(z) > th) { out.push({ day: d, slices: [s], dir: Math.sign(z), what: `slice ${s} ${z > 0 ? "up" : "down"} (z ${z.toFixed(1)})` }); quiet = d + 7; } } });
    return out.sort((a, b) => a.day - b.day);
  }
  // Release v2: two-sided CUSUM per slice against a lagged baseline (days t-56 to t-29), skipping calendar days, then
  // grouping: alarms on 3+ slices within 7 days in the same direction become one discovery; 8+ slices become one
  // "global shift" discovery.
  function cusum(D, th) {
    const raw = [];
    D.series.forEach((ys, s) => {
      let up = 0, dn = 0;
      for (let d = 56; d < DAYS; d++) {
        if (D.calendar.includes(d)) continue;
        const [m, sd] = meanSd(ys.slice(d - 56, d - 28).filter((_, i) => !D.calendar.includes(d - 56 + i))); const z = (ys[d] - m) / sd;
        up = Math.max(0, up + z - 0.5); dn = Math.max(0, dn - z - 0.5);
        if (up > th || dn > th) { raw.push({ day: d, s, dir: up > th ? 1 : -1 }); up = dn = 0; d += 13; }
      }
    });
    raw.sort((a, b) => a.day - b.day); const out = []; const used = new Set();
    raw.forEach((a, i) => {
      if (used.has(i)) return;
      const grp = raw.map((b, j) => [b, j]).filter(([b, j]) => !used.has(j) && b.dir === a.dir && b.day - a.day <= 7 && b.day >= a.day);
      if (grp.length >= 3) {
        grp.forEach(([, j]) => used.add(j)); const sl = grp.map(([b]) => b.s); const last = grp[grp.length - 1][0].day;
        out.push(sl.length >= 8 ? { day: last, slices: [...Array(SL).keys()], dir: a.dir, what: `global shift ${a.dir > 0 ? "up" : "down"} (${sl.length} slices)` } : { day: last, slices: sl, dir: a.dir, what: `slices ${sl.join(", ")} move ${a.dir > 0 ? "up" : "down"} together` });
      } else { used.add(i); out.push({ day: a.day, slices: [a.s], dir: a.dir, what: `slice ${a.s} shifted ${a.dir > 0 ? "up" : "down"}` }); }
    });
    return out.sort((a, b) => a.day - b.day);
  }
  const RELEASES = {
    "Search loop v1 (synthetic)": { run: spike, th: 3.5, min: 2.5, max: 6, step: 0.1, note: "One-day spike test per slice (|z| above the threshold against the trailing 28 days). Every alarm is reported." },
    "Search loop v2 (synthetic)": { run: cusum, th: 9, min: 4, max: 20, step: 0.5, note: "CUSUM per slice against a lagged baseline, calendar days skipped, alarms grouped across slices." },
  };

  // Scoring: a discovery is true if it is on a planted dataset, on or after the start, touches a planted slice and
  // points the same way as the planted change.
  function score(rel, th) {
    const per = DATA.map((D) => {
      const pdir = D.kind === "none" ? 0 : D.lift(D.start + 30) > 1 ? 1 : -1;
      const disc = rel.run(D, th).map((x) => ({ ...x, ok: D.kind !== "none" && x.day >= D.start && x.dir === pdir && x.slices.some((s) => D.sl.includes(s)) }));
      const first = disc.find((x) => x.ok);
      return { D, disc, found: !!first, ttd: first ? first.day - D.start : null, fd: disc.filter((x) => !x.ok).length };
    });
    const planted = per.filter((p) => p.D.kind !== "none"); const found = planted.filter((p) => p.found);
    const ttd = found.map((p) => p.ttd).sort((a, b) => a - b);
    return { per, planted: planted.length, found: found.length, medTTD: ttd.length ? ttd[Math.floor((ttd.length - 1) / 2)] : null,
      fd: per.reduce((a, p) => a + p.fd, 0), fdControls: per.filter((p) => p.D.kind === "none").reduce((a, p) => a + p.fd, 0), trueAlarms: per.reduce((a, p) => a + p.disc.filter((x) => x.ok).length, 0) };
  }

  function chart(p) {
    const D = p.D; const W = 620, H = 200, L = 50, B = 28, T = 10, R = 10;
    const sl = D.sl.length ? D.sl : [...Array(SL).keys()];
    const tot = [...Array(DAYS).keys()].map((d) => sl.reduce((a, s) => a + D.series[s][d], 0));
    const lo = Math.min(...tot) * 0.95, hi = Math.max(...tot) * 1.05;
    const x = (d) => L + (d / (DAYS - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Daily total with discoveries">`;
    for (let i = 0; i <= 3; i++) { const v = lo + ((hi - lo) * i) / 3; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    for (let d = 0; d < DAYS; d += 20) s += `<text x="${x(d)}" y="${H - 10}" font-size="11" text-anchor="middle" fill="#5d6170">day ${d}</text>`;
    if (D.kind !== "none") s += `<line x1="${x(D.start)}" x2="${x(D.start)}" y1="${T}" y2="${H - B}" stroke="#2f5bea" stroke-dasharray="4 3"/><text x="${x(D.start) + 4}" y="${T + 11}" font-size="11" fill="#2f5bea">planted: ${esc(D.kind)}</text>`;
    D.calendar.forEach((d) => (s += `<text x="${x(d)}" y="${T + 24}" font-size="11" text-anchor="middle" fill="#8a5a00">holiday</text>`));
    s += `<path d="${tot.map((v, d) => `${d ? "L" : "M"}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1.4"/>`;
    p.disc.forEach((q) => (s += `<line x1="${x(q.day)}" x2="${x(q.day)}" y1="${H - B}" y2="${H - B - 12}" stroke="${q.ok ? "#1f7a4d" : "#b3261e"}" stroke-width="2.5"><title>day ${q.day}: ${esc(q.what)}</title></line>`));
    return s + `</svg><div class="row small" style="gap:14px"><span>Line: daily total of ${D.sl.length && D.sl.length < SL ? "the planted slices " + D.sl.join(", ") : "all " + SL + " slices"}</span><span style="color:#1f7a4d">▮ true discovery</span><span style="color:#b3261e">▮ false discovery</span></div>`;
  }

  let cur = Object.keys(RELEASES)[1], th = RELEASES[cur].th, ds = 0;
  function render() {
    const rel = RELEASES[cur];
    document.getElementById("sp-tabs").innerHTML = Object.keys(RELEASES).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    document.getElementById("sp-thv").textContent = th;
    const S = score(rel, th); const p = S.per[ds];
    document.getElementById("sp-out").innerHTML = `<div class="note" style="margin-bottom:10px">${esc(rel.note)}</div>
      <div class="grid3">
        <div class="card"><div class="label">Planted patterns found</div><div class="stat">${S.found}/${S.planted}</div><div class="note">${S.trueAlarms} true alarm${S.trueAlarms === 1 ? "" : "s"} raised for them in total.</div></div>
        <div class="card"><div class="label">Median days to detection</div><div class="stat">${S.medTTD == null ? "n/a" : S.medTTD}</div><div class="note">From the day the pattern was planted, over patterns found.</div></div>
        <div class="card"><div class="label">False discoveries</div><div class="stat" style="color:${S.fd ? "var(--bad)" : "var(--good)"}">${S.fd}</div><div class="note">${S.fdControls} on the 3 clean controls, ${S.fd - S.fdControls} on planted datasets: before the start, on the wrong slices or in the wrong direction.</div></div>
      </div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Dataset</th><th>Planted</th><th>Found</th><th>Days to detection</th><th>False discoveries</th></tr>
      ${S.per.map((q, i) => `<tr${i === ds ? ' style="background:var(--accent-soft)"' : ""}><td><a href="#" data-ds="${i}">${esc(q.D.name)}</a></td><td class="small">${q.D.kind === "none" ? "nothing" : `${esc(q.D.kind)} on ${q.D.sl.length === SL ? "all slices" : "slice" + (q.D.sl.length > 1 ? "s " : " ") + q.D.sl.join(", ")}, day ${q.D.start}`}</td><td>${q.D.kind === "none" ? "" : q.found ? '<span class="pill good">yes</span>' : '<span class="pill bad">missed</span>'}</td><td class="mono">${q.ttd == null ? "" : q.ttd}</td><td class="mono"${q.fd ? ' style="color:var(--bad)"' : ""}>${q.fd}</td></tr>`).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">${esc(p.D.name)}</div>${chart(p)}
      <div class="small" style="margin-top:8px">${p.disc.length ? p.disc.slice(0, 12).map((q) => `<div><span class="pill ${q.ok ? "good" : "bad"}">day ${q.day}</span> ${esc(q.what)}</div>`).join("") + (p.disc.length > 12 ? `<div class="note">and ${p.disc.length - 12} more</div>` : "") : '<span class="note">No discoveries on this dataset.</span>'}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const thEl = document.getElementById("sp-th");
    const setRange = () => { const r = RELEASES[cur]; thEl.min = r.min; thEl.max = r.max; thEl.step = r.step; thEl.value = th = r.th; };
    document.getElementById("sp-tabs").onclick = (e) => { const b = e.target.closest("button[data-n]"); if (!b) return; cur = b.dataset.n; setRange(); render(); };
    thEl.oninput = () => { th = +thEl.value; render(); };
    document.getElementById("sp-out").onclick = (e) => { const a = e.target.closest("a[data-ds]"); if (!a) return; e.preventDefault(); ds = +a.dataset.ds; render(); };
    setRange(); render();
  });
})();
