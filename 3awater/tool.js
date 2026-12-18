/* Analyser and lab agreement checks (demo). Synthetic weekly samples from four invented industrial and environmental
   water sites, each split into an on-site analyser result and a lab result for dissolved metals. Problems are planted
   on purpose: a slow drift at two series, a matrix effect that reads low in one site's wastewater, a constant offset,
   and metals that sit close to the analyser's reporting limit. The script reports bias and limits of agreement per
   metal and per site (Bland-Altman on log ratios), flags drift with a CUSUM that only uses earlier weeks, and ranks the
   newest on-site results that are worth sending to the lab. Sites, limits and all values are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); };
  const pc = (x) => `${x >= 0 ? "+" : ""}${(100 * x).toFixed(1)}%`;
  const fmt = (v) => (v === null ? "n/a" : v < 10 ? v.toFixed(1) : String(Math.round(v)));
  const RL = 4, QZ = 3 * RL, BURN = 10, PAIRED = 26, WEEKS = 28; // synthetic analyser reporting limit (µg/l), % range starts at 3x RL

  // ---------- Sites: typical level (µg/l), week-to-week spread, synthetic action limit ----------
  const SITES = [
    { id: "VRK", name: "Varrok pit drainage", kind: "mine water", m: { Mn: [800, 0.22], Fe: [2500, 0.25, null], Ni: [118, 0.15, 150], Cu: [60, 0.2, 80], Zn: [400, 0.2, 500], U: [24, 0.2, 30] } },
    { id: "LMS", name: "Lumes plating rinse", kind: "process water", m: { Fe: [150, 0.25], Ni: [300, 0.25, 400], Cu: [190, 0.18, 250], Zn: [900, 0.25] } },
    { id: "HDR", name: "Hedra plant outlet", kind: "treated wastewater", m: { Mn: [90, 0.25], Fe: [400, 0.2, 500], Ni: [24, 0.2, 30], Cu: [20, 0.25], Zn: [120, 0.2, 150], As: [11, 0.25, 15] } },
    { id: "SRN", name: "Sorrin monitoring well", kind: "groundwater", m: { Mn: [40, 0.2], Fe: [120, 0.2], Ni: [9, 0.2, 20], As: [6, 0.25, 10], U: [7, 0.2, 15] } },
  ];
  const METALS = ["Mn", "Fe", "Ni", "Cu", "Zn", "As", "U"];
  // What is planted (the analysis never reads this list; it is only used to score the analysis).
  const PLANTS = [
    { s: "VRK", m: "Ni", type: "drift", start: 13, f: (w) => 1 + 0.022 * Math.max(0, w - 12), text: "drifts upward about 2 % a week from week 13" },
    { s: "LMS", m: "Cu", type: "drift", start: 17, f: (w) => 1 - 0.025 * Math.max(0, w - 16), text: "drifts downward about 2.5 % a week from week 17" },
    { s: "HDR", m: "Fe", type: "matrix", f: () => 0.8, text: "reads 20 % low in this wastewater (matrix effect)" },
    { s: "HDR", m: "Mn", type: "matrix", f: () => 0.82, text: "reads 18 % low in this wastewater (matrix effect)" },
    { s: "HDR", m: "Ni", type: "offset", add: 6, text: "reads 6 µg/l high at every level (constant offset)" },
  ];
  const plantOf = (s, m) => PLANTS.find((p) => p.s === s && p.m === m);

  // ---------- Generate the paired results ----------
  function generate() {
    const r = rng(2026), rows = [];
    for (const S of SITES) for (const [m, [lvl, spread, limit]] of Object.entries(S.m)) {
      const P = plantOf(S.id, m); let e = gauss(r) * spread;
      for (let w = 1; w <= WEEKS; w++) {
        e = 0.6 * e + Math.sqrt(1 - 0.36) * spread * gauss(r);
        const spike = r() < 0.05 ? 1.6 + 1.4 * r() : 1, truth = lvl * Math.exp(e) * spike;
        const labV = truth * Math.exp(0.035 * gauss(r));
        let an = truth * (P && P.f ? P.f(w) : 1) * Math.exp(0.06 * gauss(r)) + 0.7 * gauss(r) + (P && P.add ? P.add : 0);
        an = an < RL ? null : +an.toFixed(an < 100 ? 1 : 0);
        rows.push({ id: `${S.id}-${String(w).padStart(2, "0")}-${m}`, site: S.id, metal: m, week: w, an, lab: w <= PAIRED ? +labV.toFixed(labV < 100 ? 2 : 0) : null, limit: limit || null });
      }
    }
    return rows;
  }

  // ---------- Agreement statistics: Bland-Altman on log ratios in the % range, absolute below it ----------
  function stats(pairs) {
    const q = pairs.filter((p) => p.an !== null && p.lab >= QZ), lo = pairs.filter((p) => p.lab < QZ);
    const d = q.map((p) => Math.log(p.an / p.lab)), out = { n: pairs.length, nq: q.length, nlo: lo.length, cens: pairs.filter((p) => p.an === null).length };
    if (q.length >= 3) { const b = mean(d), s = sd(d); Object.assign(out, { bias: Math.exp(b) - 1, lo: Math.exp(b - 1.96 * s) - 1, hi: Math.exp(b + 1.96 * s) - 1, ci: 1.96 * s / Math.sqrt(q.length), b, s }); }
    const la = lo.filter((p) => p.an !== null).map((p) => p.an - p.lab); if (la.length >= 3) { const b = mean(la), s = sd(la); Object.assign(out, { absBias: b, absLo: b - 1.96 * s, absHi: b + 1.96 * s }); }
    return out;
  }
  // CUSUM on standardised log ratios: the baseline comes from the first BURN pairs only, so each later week is judged
  // on earlier data. The spread is the larger of the series' own baseline spread and the pooled baseline spread.
  function cusum(pairs, h, pool) {
    const q = pairs.filter((p) => p.an !== null && p.lab >= QZ).sort((a, b) => a.week - b.week);
    if (q.length < BURN + 3) return { alarm: null, trace: [] };
    const base = q.slice(0, BURN).map((p) => Math.log(p.an / p.lab)), mu = mean(base), s0 = Math.max(sd(base), pool);
    let up = 0, dn = 0, alarm = null; const trace = [];
    for (const p of q.slice(BURN)) {
      const z = (Math.log(p.an / p.lab) - mu) / s0; up = Math.max(0, up + z - 0.75); dn = Math.max(0, dn - z - 0.75);
      trace.push({ week: p.week, up, dn }); if (alarm === null && (up > h || dn > h)) alarm = { week: p.week, dir: up > h ? "up" : "down" };
    }
    return { alarm, trace, mu, s0 };
  }
  function analyse(rows, cfg) {
    const series = [], g = {}, res = [];
    for (const p of rows) if (p.week <= BURN && p.an !== null && p.lab !== null && p.lab >= QZ) (g[p.site + p.metal] = g[p.site + p.metal] || []).push(Math.log(p.an / p.lab));
    for (const d of Object.values(g)) { const m = mean(d); d.forEach((x) => res.push(x - m)); }
    const pool = Math.sqrt(res.reduce((a, x) => a + x * x, 0) / (res.length - Object.keys(g).length));
    for (const S of SITES) for (const m of Object.keys(S.m)) {
      const all = rows.filter((p) => p.site === S.id && p.metal === m), pairs = all.filter((p) => p.lab !== null);
      const st = stats(pairs), cu = cusum(pairs, cfg.h, pool), recent = stats(pairs.filter((p) => p.week > PAIRED - 6));
      let status = "agrees", why = "";
      if (st.nq < BURN) { status = "near limit"; why = `${st.nq} of ${st.n} pairs above ${QZ} µg/l; agreement in µg/l only`; }
      else if (cu.alarm) { status = "drift"; why = `CUSUM alarm in week ${cu.alarm.week} (${cu.alarm.dir === "up" ? "analyser rising against the lab" : "analyser falling against the lab"})`; }
      else if (Math.abs(st.bias) > cfg.bias / 100) { status = "bias"; why = `bias ${pc(st.bias)} beyond ±${cfg.bias}%`; }
      else if (Math.max(-st.lo, st.hi) > cfg.loa / 100) { status = "wide"; why = `limits of agreement ${pc(st.lo)} to ${pc(st.hi)} beyond ±${cfg.loa}%`; }
      series.push({ site: S.id, metal: m, all, pairs, st, cu, recent, status, why });
    }
    return Object.assign(series, { pool });
  }
  // Rank the newest on-site results (no lab result yet) by what a lab check would settle.
  function nextToLab(series, slots) {
    const cands = [];
    for (const z of series) for (const p of z.all.filter((x) => x.lab === null)) {
      const reasons = []; let score = 0, gap = 9;
      const ref = z.status === "drift" && z.recent.b !== undefined ? z.recent : z.st;
      if (p.an !== null && ref.b !== undefined && p.limit) {
        const lo = p.an / Math.exp(ref.b + 1.96 * ref.s), hi = p.an / Math.exp(ref.b - 1.96 * ref.s);
        gap = Math.abs(Math.log(p.an / Math.exp(ref.b) / p.limit));
        if (lo <= p.limit && p.limit <= hi) { score += 3; reasons.push(`action limit ${p.limit} µg/l lies inside the likely lab range ${fmt(lo)} to ${fmt(hi)}`); }
      } else if (p.limit && (p.an === null || p.an < QZ) && p.limit < 3 * QZ) { score += 3; reasons.push(`near-limit result and an action limit of ${p.limit} µg/l`); }
      if (z.status === "drift") { score += 2; reasons.push("confirms or clears the drift alarm"); }
      if (z.status === "bias") { score += 1; reasons.push(`known bias ${pc(z.st.bias)}`); }
      if (p.an === null || p.an < QZ) { score += 1; reasons.push(p.an === null ? `analyser read below ${RL} µg/l` : `below ${QZ} µg/l, where % agreement is not established`); }
      if (score) cands.push({ p, z, score, gap, reasons });
    }
    cands.sort((a, b) => b.score - a.score || a.gap - b.gap || a.p.week - b.p.week);
    return { pick: cands.slice(0, slots), rest: cands.length - Math.min(slots, cands.length), total: cands.length };
  }

  // ---------- Plots ----------
  function baPlot(z) {
    const W = 330, H = 230, L = 44, B = 30, T = 10, R = 8, q = z.pairs.filter((p) => p.an !== null && p.lab >= QZ);
    if (q.length < 3) return `<p class="note small">Too few pairs above ${QZ} µg/l for a Bland-Altman plot. ${z.st.absBias !== undefined ? `Below ${QZ} µg/l the analyser differs from the lab by ${z.st.absBias >= 0 ? "+" : ""}${z.st.absBias.toFixed(1)} µg/l on average (limits ${z.st.absLo.toFixed(1)} to ${z.st.absHi.toFixed(1)} µg/l).` : ""} ${z.st.cens} of ${z.st.n} analyser results were below ${RL} µg/l.</p>`;
    const xs = q.map((p) => Math.log10((p.an + p.lab) / 2)), ys = q.map((p) => 100 * (p.an / p.lab - 1));
    const x0 = Math.min(...xs) - 0.05, x1 = Math.max(...xs) + 0.05, ym = Math.max(40, ...ys.map(Math.abs)) * 1.1;
    const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R), Y = (v) => T + (1 - (v + ym) / (2 * ym)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Bland-Altman plot">`;
    for (const v of [-ym * 0.75, -ym * 0.375, 0, ym * 0.375, ym * 0.75]) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v > 0 ? "+" : ""}${Math.round(v)}%</text>`;
    for (let k = Math.ceil(x0 * 2) / 2; k <= x1; k += 0.5) s += `<text x="${X(k)}" y="${H - 14}" font-size="10" text-anchor="middle" fill="#5d6170">${fmt(10 ** k)}</text>`;
    s += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">mean of analyser and lab (µg/l, log scale)</text>`;
    for (const [v, c, dash] of [[100 * z.st.bias, "#2f5bea", ""], [100 * z.st.lo, "#8a5a00", "4 3"], [100 * z.st.hi, "#8a5a00", "4 3"]]) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${c}" stroke-width="1.4" stroke-dasharray="${dash}"/>`;
    q.forEach((p, i) => (s += `<circle cx="${X(xs[i]).toFixed(1)}" cy="${Y(ys[i]).toFixed(1)}" r="3.2" fill="${z.cu.alarm && p.week >= z.cu.alarm.week ? "#b3261e" : "#17181c"}" opacity="0.75"><title>week ${p.week}: analyser ${p.an}, lab ${p.lab}</title></circle>`));
    return s + `</svg><div class="small note">Blue: bias. Dashed: 95% limits of agreement. Red points: weeks from the drift alarm on.</div>`;
  }
  function timePlot(z) {
    const W = 330, H = 230, L = 44, B = 30, T = 10, R = 8, q = z.pairs.filter((p) => p.an !== null && p.lab >= QZ);
    if (q.length < 3) return "";
    const ys = q.map((p) => 100 * (p.an / p.lab - 1)), ym = Math.max(40, ...ys.map(Math.abs)) * 1.1;
    const X = (w) => L + ((w - 1) / (WEEKS - 1)) * (W - L - R), Y = (v) => T + (1 - (v + ym) / (2 * ym)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Analyser minus lab by week">`;
    s += `<rect x="${X(0.5)}" y="${T}" width="${X(BURN + 0.5) - X(0.5)}" height="${H - T - B}" fill="#e8eefe"/><text x="${X(1)}" y="${T + 12}" font-size="10" fill="#2f5bea">baseline</text>`;
    s += `<rect x="${X(PAIRED + 0.5)}" y="${T}" width="${X(WEEKS + 0.5) - X(PAIRED + 0.5)}" height="${H - T - B}" fill="#fdf1d8"/><text x="${X(PAIRED + 0.6)}" y="${T + 12}" font-size="10" fill="#8a5a00">no lab yet</text>`;
    for (const v of [-ym * 0.75, 0, ym * 0.75]) s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v > 0 ? "+" : ""}${Math.round(v)}%</text>`;
    for (let w = 4; w <= WEEKS; w += 4) s += `<text x="${X(w)}" y="${H - 14}" font-size="10" text-anchor="middle" fill="#5d6170">${w}</text>`;
    s += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">week</text>`;
    s += `<path d="${q.map((p, i) => `${i ? "L" : "M"}${X(p.week).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join("")}" fill="none" stroke="#8b93a7" stroke-width="1.2"/>`;
    q.forEach((p, i) => (s += `<circle cx="${X(p.week).toFixed(1)}" cy="${Y(ys[i]).toFixed(1)}" r="2.8" fill="#17181c"/>`));
    if (z.cu.alarm) s += `<line x1="${X(z.cu.alarm.week)}" x2="${X(z.cu.alarm.week)}" y1="${T}" y2="${H - B}" stroke="#b3261e" stroke-width="1.6"/><text x="${X(z.cu.alarm.week) + 3}" y="${H - B - 4}" font-size="10" fill="#b3261e">alarm</text>`;
    return s + `</svg><div class="small note">Analyser against lab, % difference by week, with the drift alarm if one fired.</div>`;
  }

  // ---------- Rendering ----------
  let ROWS, VIEW = "series";
  const SN = Object.fromEntries(SITES.map((s) => [s.id, s.name]));
  const PILL = { agrees: "good", drift: "bad", bias: "bad", wide: "warn", "near limit": "info" };
  function render() {
    const cfg = { bias: +document.getElementById("aw3-bias").value, loa: +document.getElementById("aw3-loa").value, h: +document.getElementById("aw3-h").value, slots: +document.getElementById("aw3-slots").value };
    ["bias", "loa", "h", "slots"].forEach((k) => (document.getElementById(`aw3-${k}-v`).textContent = cfg[k]));
    const SER = analyse(ROWS, cfg);
    const row = (label, sub, st, status, why) => `<tr><td><b>${label}</b>${sub ? `<div class="note small">${sub}</div>` : ""}</td><td class="mono">${st.n}</td><td class="mono">${st.nq}</td><td class="mono">${st.bias !== undefined ? `${pc(st.bias)} <span class="note">±${(100 * st.ci).toFixed(1)}</span>` : "n/a"}</td><td class="mono">${st.bias !== undefined ? `${pc(st.lo)} to ${pc(st.hi)}` : "n/a"}</td><td class="mono">${st.absBias !== undefined ? `${st.absBias >= 0 ? "+" : ""}${st.absBias.toFixed(1)} (${st.absLo.toFixed(1)} to ${st.absHi.toFixed(1)})` : "n/a"}</td>${status ? `<td><span class="pill ${PILL[status]}">${status}</span><div class="note small">${esc(why)}</div></td>` : "<td></td>"}</tr>`;
    const head = `<table><tr><th></th><th>Pairs</th><th>Pairs ≥ ${QZ} µg/l</th><th>Bias (95% CI)</th><th>95% limits of agreement</th><th>Below ${QZ} µg/l: mean difference (limits), µg/l</th><th>Status</th></tr>`;
    let body;
    if (VIEW === "series") body = SER.map((z) => row(`${z.metal} · ${esc(SN[z.site])}`, "", z.st, z.status, z.why)).join("");
    else if (VIEW === "metal") body = METALS.map((m) => { const p = SER.filter((z) => z.metal === m); return p.length ? row(m, `${p.length} site${p.length > 1 ? "s" : ""}; ${p.filter((z) => z.status !== "agrees").map((z) => `${z.site} ${z.status}`).join(", ") || "all agree"}`, stats(p.flatMap((z) => z.pairs)), "", "") : ""; }).join("");
    else body = SITES.map((S) => { const p = SER.filter((z) => z.site === S.id); return row(esc(S.name), `${S.kind}; ${p.filter((z) => z.status !== "agrees").map((z) => `${z.metal} ${z.status}`).join(", ") || "all agree"}`, stats(p.flatMap((z) => z.pairs)), "", ""); }).join("");
    document.getElementById("aw3-table").innerHTML = head + body + "</table>" + (VIEW === "series" ? "" : `<p class="small note" style="margin:8px 10px">Pooled rows mix series with different problems; read them with the per-series status.</p>`);
    document.getElementById("aw3-tabs").innerHTML = [["series", "Per site and metal"], ["metal", "Pooled by metal"], ["site", "Pooled by site"]].map(([k, l]) => `<button data-k="${k}" class="${VIEW === k ? "on" : ""}">${l}</button>`).join("");
    document.querySelectorAll("#aw3-tabs button").forEach((b) => (b.onclick = () => { VIEW = b.dataset.k; render(); }));
    // Planted problems against what the analysis reported.
    const expect = { drift: "drift", matrix: "bias", offset: "bias" };
    const pl = PLANTS.map((P) => { const z = SER.find((s) => s.site === P.s && s.metal === P.m), ok = z.status === expect[P.type];
      return `<tr><td>${P.m} · ${esc(SN[P.s])}</td><td class="small">${esc(P.text)}</td><td><span class="pill ${ok ? "good" : "bad"}">${z.status}</span></td><td class="small">${P.type === "drift" && z.cu.alarm ? `alarm in week ${z.cu.alarm.week}, ${z.cu.alarm.week - P.start} week${z.cu.alarm.week - P.start === 1 ? "" : "s"} after the drift began` : esc(z.why)}</td></tr>`; }).join("");
    const nl = SER.filter((z) => !plantOf(z.site, z.metal) && z.status === "near limit"), fa = SER.filter((z) => !plantOf(z.site, z.metal) && z.status !== "agrees" && z.status !== "near limit");
    document.getElementById("aw3-plant").innerHTML = `<table><tr><th>Series</th><th>Planted</th><th>Reported</th><th>Detail</th></tr>${pl}<tr><td>Near the reporting limit</td><td class="small">no fault; values close to ${RL} µg/l</td><td><span class="pill info">${nl.length} series</span></td><td class="small">${nl.map((z) => `${z.metal} · ${esc(SN[z.site])}`).join(", ") || "none"}</td></tr><tr><td><b>Flags on series with nothing planted</b></td><td></td><td><span class="pill ${fa.length ? "warn" : "good"}">${fa.length}</span></td><td class="small">${fa.map((z) => `${z.metal} · ${esc(SN[z.site])}: ${esc(z.why)}`).join("; ") || "none at these settings"}</td></tr></table>`;
    // One series in detail.
    const sel = document.getElementById("aw3-ser"), cur = sel.value || "VRK|Ni";
    sel.innerHTML = SER.map((z) => `<option value="${z.site}|${z.metal}"${`${z.site}|${z.metal}` === cur ? " selected" : ""}>${z.metal} · ${esc(SN[z.site])} (${z.status})</option>`).join("");
    const z = SER.find((s) => `${s.site}|${s.metal}` === cur);
    document.getElementById("aw3-plots").innerHTML = `<div>${baPlot(z)}</div><div>${timePlot(z)}</div>`;
    // What to send to the lab next.
    const N = nextToLab(SER, cfg.slots);
    document.getElementById("aw3-next").innerHTML = `<p class="small note" style="margin:0 0 8px">${N.total} of ${SER.length * (WEEKS - PAIRED)} on-site results from weeks ${PAIRED + 1} to ${WEEKS} have a reason for a lab check; the ${N.pick.length} most useful are listed${N.rest ? `, ${N.rest} more wait for the next slot` : ""}.</p><table><tr><th>#</th><th>Sample</th><th>On-site result</th><th>Why send it</th></tr>${N.pick.map((c, i) => `<tr><td class="mono">${i + 1}</td><td class="mono">${c.p.id}<div class="note small">${esc(SN[c.p.site])}, week ${c.p.week}</div></td><td class="mono">${c.p.an === null ? `&lt;${RL}` : c.p.an} µg/l</td><td class="small">${c.reasons.map(esc).join("; ")}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    ROWS = generate();
    ["aw3-bias", "aw3-loa", "aw3-h", "aw3-slots", "aw3-ser"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("aw3-ser").onchange = render;
    document.getElementById("aw3-dl").onclick = () => {
      const csv = ["sample_id,site,metal,week,analyser_ugl,lab_ugl,action_limit_ugl"].concat(ROWS.map((p) => [p.id, SN[p.site], p.metal, p.week, p.an === null ? `<${RL}` : p.an, p.lab === null ? "" : p.lab, p.limit || ""].join(","))).join("\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["# Synthetic data, invented sites\n" + csv], { type: "text/csv" })); a.download = "analyser-lab-pairs.csv"; a.click();
    };
    render();
  });
})();
