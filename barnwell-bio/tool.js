/* Early warning backtest (demo). Broiler flocks are replayed in placement order. Environmental sample results per
   pathogen (log10 reads per million) arrive twice a week; each alert rule sees only the samples taken so far and only
   flocks finished before the current one was placed. Health events are found in the flock records (daily mortality,
   weekly gain against standard, condemnations at processing), and each rule is scored on lead time, missed events and
   false alarms per pathogen, house type and age. Flocks, houses, results and records are synthetic.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const U = (r, a, b) => a + (b - a) * r();
  const GROW = 42, SAMPLE_DAYS = [7, 10, 14, 17, 21, 24, 28, 31, 35, 38], MIN_PRIOR = 6, WINDOW = 21;

  // Synthetic pathogen panel. base(age) is the typical log10 reads per million in a healthy flock (invented shapes).
  const PATH = [
    { k: "eim", name: "Eimeria spp.", disease: "coccidiosis", p: 0.2, onset: [16, 30], thr: 3.6, base: (a) => 2.2 + 1.0 * Math.exp(-(((a - 20) / 6) ** 2)) },
    { k: "cp", name: "Clostridium perfringens", disease: "necrotic enteritis", p: 0.14, onset: [18, 34], thr: 2.9, base: (a) => 1.6 + 0.02 * a },
    { k: "ent", name: "Enterococcus spp.", disease: "enterococcal disease", p: 0.1, onset: [9, 18], thr: 3.7, base: (a) => 3.0 - 0.025 * a },
    { k: "ec", name: "E. coli (APEC markers)", disease: "colibacillosis", p: 0.14, onset: [22, 36], thr: 3.3, base: () => 2.4 }];
  const HOUSES = Array.from({ length: 16 }, (_, i) => ({ id: `H${String(i + 1).padStart(2, "0")}`, farm: `Farm ${Math.floor(i / 4) + 1}`, type: i % 4 < 2 ? "Tunnel-ventilated" : "Curtain-sided" }));

  function makeFlocks(seed) {
    const r = rng(seed), flocks = [];
    // Each house has its own persistent background level per pathogen (litter, ventilation, history).
    const hOff = HOUSES.map(() => Object.fromEntries(PATH.map((P) => [P.k, 0.35 * gauss(r)])));
    for (let c = 0; c < 4; c++) HOUSES.forEach((h, hi) => {
      const placed = c * 56 + Math.round(hi * 3.5), risk = h.type === "Curtain-sided" ? 1.5 : 0.8, off = Object.fromEntries(PATH.map((P) => [P.k, hOff[hi][P.k] + 0.1 * gauss(r)]));
      const outbreaks = [], bumps = [];
      for (const P of PATH) {
        if (r() < P.p * risk) { const o = Math.round(U(r, ...P.onset)), late = r() < 0.15; outbreaks.push({ k: P.k, o, lead: late ? Math.round(U(r, 0, 2)) : Math.round(U(r, 3, 12)), amp: late ? U(r, 0.3, 0.7) : U(r, 0.8, 1.8) }); }
        else if (r() < 0.18) bumps.push({ k: P.k, at: Math.round(U(r, 8, 36)), amp: U(r, 0.5, 1.3), w: Math.round(U(r, 4, 9)) });
      }
      const level = (P, a) => {
        let v = P.base(a) + off[P.k];
        for (const ob of outbreaks.filter((x) => x.k === P.k)) { const st = ob.o - ob.lead; if (a >= st) v += ob.amp * Math.min(1, (a - st) / (ob.lead + 2)) * (a > ob.o + 5 ? Math.exp(-(a - ob.o - 5) / 6) : 1); }
        for (const b of bumps.filter((x) => x.k === P.k)) v += b.amp * Math.max(0, 1 - Math.abs(a - b.at) / b.w);
        return v;
      };
      const samples = SAMPLE_DAYS.map((a) => ({ age: a, v: Object.fromEntries(PATH.map((P) => [P.k, +(level(P, a) + 0.22 * gauss(r)).toFixed(2)])) }));
      // Records: daily mortality %, weekly gain as a fraction of a standard, condemnation % at processing.
      const mort = [], has = (k) => outbreaks.find((x) => x.k === k);
      for (let a = 1; a <= GROW; a++) {
        let m = (a <= 7 ? 0.14 : 0.04) + 0.012 * gauss(r);
        const add = (k, per, days) => { const ob = has(k); if (ob && a >= ob.o && a < ob.o + days) m += per * (0.7 + 0.6 * r()); };
        add("cp", 0.22, 4); add("ent", 0.14, 5); add("ec", 0.11, 6); add("eim", 0.03, 5);
        mort.push(+Math.max(0, m).toFixed(3));
      }
      const gain = [1, 2, 3, 4, 5, 6].map((w) => { let g = 1 + 0.025 * gauss(r); const inW = (k) => { const ob = has(k); return ob && ob.o > 7 * (w - 1) && ob.o <= 7 * w + 2; }; if (inW("eim")) g -= U(r, 0.08, 0.15); if (inW("cp")) g -= U(r, 0.03, 0.07); return +g.toFixed(3); });
      const cond = +(0.4 + 0.12 * gauss(r) + (has("ec") ? U(r, 0.8, 1.6) : 0)).toFixed(2);
      flocks.push({ id: `F9${String(flocks.length + 1).padStart(2, "0")}`, house: h, placed, samples, mort, gain, cond, outbreaks });
    });
    flocks.sort((a, b) => a.placed - b.placed);
    flocks.forEach((f) => (f.events = findEvents(f)));
    return flocks;
  }
  // Health events as the records show them; the diagnosis is the outbreak a vet would link to it (if any).
  function findEvents(f) {
    const ev = [], diag = (lo, hi, ks) => f.outbreaks.filter((o) => (!ks || ks.includes(o.k)) && o.o >= lo && o.o <= hi).map((o) => o.k);
    let last = -99;
    for (let a = 10; a <= GROW; a++) { const m3 = (f.mort[a - 1] + f.mort[a - 2] + f.mort[a - 3]) / 3; if (m3 > 0.12 && a - last > 7) { ev.push({ type: "mortality", age: a, diag: diag(a - 6, a, null), detail: `3-day mortality ${m3.toFixed(2)}%/day` }); last = a; } }
    f.gain.forEach((g, i) => { if (i > 0 && g < 0.92) ev.push({ type: "performance", age: 7 * (i + 1), diag: diag(7 * i - 1, 7 * (i + 1) + 2, ["eim", "cp"]), detail: `week ${i + 1} gain ${(100 * g).toFixed(0)}% of standard` }); });
    if (f.cond > 1.0) ev.push({ type: "condemnation", age: GROW, diag: f.outbreaks.filter((o) => o.k === "ec").map((o) => o.k), detail: `condemnations ${f.cond.toFixed(2)}% at processing` });
    return ev.sort((a, b) => a.age - b.age);
  }

  // Alert rules. Both see one flock's samples in order. The trend rule's expected level for each age comes only from
  // flocks finished before this one was placed: the median across all of them, shifted by this house's typical
  // offset from that median in its own earlier flocks.
  const med = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function expectedCurves(flocks, f) {
    const prior = flocks.filter((g) => g.placed + GROW < f.placed);
    if (prior.length < MIN_PRIOR) return null;
    const same = prior.filter((g) => g.house === f.house);
    return Object.fromEntries(PATH.map((P) => {
      const pop = SAMPLE_DAYS.map((_, j) => med(prior.map((g) => g.samples[j].v[P.k])));
      const shift = same.length ? med(same.flatMap((g) => g.samples.map((s, j) => s.v[P.k] - pop[j]))) : 0;
      return [P.k, pop.map((v) => +(v + shift).toFixed(3))];
    }));
  }
  function thresholdAlerts(f, offset) {
    const out = [];
    for (const P of PATH) { let armed = true; f.samples.forEach((s) => { const over = s.v[P.k] >= P.thr + offset; if (over && armed) { out.push({ k: P.k, age: s.age }); armed = false; } else if (!over) armed = true; }); }
    return out;
  }
  function trendAlerts(f, exp, h, kRef) {
    const out = [];
    for (const P of PATH) { let S = 0, armed = true; f.samples.forEach((s, j) => { const res = s.v[P.k] - exp[P.k][j]; S = Math.max(0, S + res - kRef); if (S >= h && armed) { out.push({ k: P.k, age: s.age }); armed = false; } else if (S === 0) armed = true; }); }
    return out;
  }
  // Scoring: an event is caught if an alert on a matching pathogen came 0 to 21 days before it (any pathogen if the
  // event has no diagnosis). An alert with no matching event in the next 21 days is a false alarm.
  const ageBand = (a) => (a <= 21 ? "Days 1 to 21" : "Days 22 to 42");
  function score(flocks, rule) {
    const evs = [], alerts = [];
    for (const f of flocks) {
      const al = rule(f); if (!al) continue;
      al.forEach((a) => alerts.push({ ...a, f }));
      for (const e of f.events) {
        const match = al.filter((a) => (e.diag.length ? e.diag.includes(a.k) : true) && a.age <= e.age && a.age >= e.age - WINDOW).sort((x, y) => x.age - y.age)[0];
        evs.push({ ...e, f, caught: !!match, lead: match ? e.age - match.age : null, by: match ? match.k : null });
      }
    }
    alerts.forEach((a) => { a.fa = !a.f.events.some((e) => (e.diag.length ? e.diag.includes(a.k) : true) && e.age >= a.age && e.age <= a.age + WINDOW); });
    return { evs, alerts };
  }
  const median = (a) => (a.length ? med(a) : null);
  function summarise(sc, nFlocks, evFilter, alFilter) {
    const E = sc.evs.filter(evFilter), A = sc.alerts.filter(alFilter), c = E.filter((e) => e.caught);
    return { n: E.length, caught: c.length, missed: E.length - c.length, lead: median(c.map((e) => e.lead)), fa: A.filter((a) => a.fa).length, alerts: A.length, faPer10: nFlocks ? (10 * A.filter((a) => a.fa).length) / nFlocks : 0 };
  }

  function timeline(f, P, exp, thrOff, base, trend) {
    const W = 640, H = 270, L = 44, R = 12, T = 12, B = 30, mH = 50, top = H - B - mH - 10;
    const vals = f.samples.map((s) => s.v[P.k]).concat(exp ? exp[P.k] : [], [P.thr + thrOff]);
    const lo = Math.floor(Math.min(...vals) * 2) / 2 - 0.25, hi = Math.ceil(Math.max(...vals) * 2) / 2 + 0.25;
    const x = (a) => L + ((a - 1) / (GROW - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (top - T);
    const mMax = Math.max(0.3, ...f.mort), ym = (m) => H - B - (m / mMax) * mH;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Sample results, alerts and records for flock ${esc(f.id)}">`;
    for (let v = Math.ceil(lo); v <= hi; v += 0.5) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(P.thr + thrOff)}" y2="${y(P.thr + thrOff)}" stroke="#8b93a7" stroke-dasharray="6 4"/><text x="${W - R}" y="${y(P.thr + thrOff) - 4}" font-size="11" text-anchor="end" fill="#5d6170">fixed threshold</text>`;
    if (exp) s += `<path d="${exp[P.k].map((v, j) => `${j ? "L" : "M"}${x(SAMPLE_DAYS[j]).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#5a9b78" stroke-width="1.6" stroke-dasharray="3 3"/>`;
    s += `<path d="${f.samples.map((q, j) => `${j ? "L" : "M"}${x(q.age).toFixed(1)},${y(q.v[P.k]).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="2"/>`;
    f.samples.forEach((q) => (s += `<circle cx="${x(q.age)}" cy="${y(q.v[P.k])}" r="3" fill="#17181c"/>`));
    f.events.forEach((e) => (s += `<line x1="${x(e.age)}" x2="${x(e.age)}" y1="${T}" y2="${H - B}" stroke="#b3261e" stroke-width="1.5"/><text x="${x(e.age) - 3}" y="${T + 10}" font-size="10.5" text-anchor="end" fill="#b3261e">${esc(e.type)}</text>`));
    base.filter((a) => a.k === P.k).forEach((a) => (s += `<path d="M${x(a.age) - 6},${top + 2}L${x(a.age) + 6},${top + 2}L${x(a.age)},${top - 9}Z" fill="#8b93a7"/>`));
    trend.filter((a) => a.k === P.k).forEach((a) => (s += `<rect x="${x(a.age) - 5}" y="${top - 22}" width="10" height="10" transform="rotate(45 ${x(a.age)} ${top - 17})" fill="#2f5bea"/>`));
    f.mort.forEach((m, i) => (s += `<rect x="${x(i + 1) - 4}" y="${ym(m)}" width="8" height="${H - B - ym(m)}" fill="${m > 0.12 ? "#b3261e" : "#d9d6cc"}"/>`));
    s += `<text x="${L - 6}" y="${H - B - mH + 8}" font-size="10.5" text-anchor="end" fill="#5d6170">mort.</text>`;
    for (const a of [7, 14, 21, 28, 35, 42]) s += `<text x="${x(a)}" y="${H - 10}" font-size="11" text-anchor="middle" fill="#5d6170">day ${a}</text>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:3px;background:#17181c;vertical-align:middle"></span> log10 reads per million</span><span style="color:#5a9b78"><b>- -</b> expected for this house and age (earlier flocks)</span><span><span style="color:#8b93a7">▲</span> threshold alert</span><span><span style="color:#2f5bea">◆</span> trend alert</span><span style="color:#b3261e">| event in records</span><span>bars: daily mortality %</span></div>`;
  }

  // Operating curves: share of events caught against false alarms per 10 flocks, over each rule's whole setting range.
  function opChart(evalF, exps, thrOff, h) {
    const pt = (sc) => { const s = summarise(sc, evalF.length, () => true, () => true); return { x: s.faPer10, y: s.n ? (100 * s.caught) / s.n : 0, lead: s.lead }; };
    const thr = [], tr = [];
    for (let o = -0.6; o <= 0.81; o += 0.1) thr.push({ v: +o.toFixed(1), ...pt(score(evalF, (f) => thresholdAlerts(f, o))) });
    for (let q = 0.4; q <= 3.01; q += 0.2) tr.push({ v: +q.toFixed(1), ...pt(score(evalF, (f) => trendAlerts(f, exps.get(f), q, 0.25))) });
    const cur = [pt(score(evalF, (f) => thresholdAlerts(f, thrOff))), pt(score(evalF, (f) => trendAlerts(f, exps.get(f), h, 0.25)))];
    const W = 640, H = 250, L = 46, R = 12, T = 12, B = 34, xMax = Math.min(20, Math.max(...thr.concat(tr).map((p) => p.x)));
    const x = (v) => L + (Math.min(v, xMax) / xMax) * (W - L - R), y = (v) => T + (1 - v / 100) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Events caught against false alarms for both rules">`;
    for (let v = 0; v <= 100; v += 25) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text>`;
    for (let v = 0; v <= xMax; v += xMax > 10 ? 5 : 2) s += `<text x="${x(v)}" y="${H - 18}" font-size="11" text-anchor="middle" fill="#5d6170">${v}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">false alarms per 10 flocks${xMax === 20 ? " (axis cut at 20)" : ""}</text>`;
    const line = (pts, c) => `<path d="${pts.slice().sort((a, b) => a.x - b.x || a.y - b.y).map((p, i) => `${i ? "L" : "M"}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="2"/>` + pts.map((p) => `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="2.5" fill="${c}"/>`).join("");
    s += line(thr, "#8b93a7") + line(tr, "#2f5bea");
    s += `<circle cx="${x(cur[0].x)}" cy="${y(cur[0].y)}" r="7" fill="none" stroke="#8b93a7" stroke-width="2.5"/><circle cx="${x(cur[1].x)}" cy="${y(cur[1].y)}" r="7" fill="none" stroke="#2f5bea" stroke-width="2.5"/>`;
    return s + `</svg><div class="row small" style="gap:14px"><span style="color:#8b93a7"><span style="display:inline-block;width:14px;height:3px;background:#8b93a7;vertical-align:middle"></span> fixed threshold, shifts −0.6 to +0.8</span><span style="color:#2f5bea"><span style="display:inline-block;width:14px;height:3px;background:#2f5bea;vertical-align:middle"></span> trend rule, h 0.4 to 3.0</span><span>rings: current settings</span></div>`;
  }

  const FLOCKS = makeFlocks(2026);
  function run() {
    const thrOff = +document.getElementById("bb-thr").value, h = +document.getElementById("bb-h").value;
    document.getElementById("bb-thr-v").textContent = (thrOff >= 0 ? "+" : "") + thrOff.toFixed(1); document.getElementById("bb-h-v").textContent = h.toFixed(1);
    const exps = new Map(FLOCKS.map((f) => [f, expectedCurves(FLOCKS, f)])), evalF = FLOCKS.filter((f) => exps.get(f));
    const base = score(evalF, (f) => thresholdAlerts(f, thrOff)), trend = score(evalF, (f) => trendAlerts(f, exps.get(f), h, 0.25));
    const all = summarise(base, evalF.length, () => true, () => true), allT = summarise(trend, evalF.length, () => true, () => true);
    const groups = [["All events", () => true, () => true]]
      .concat(PATH.map((P) => [P.name, (e) => e.diag.includes(P.k), (a) => a.k === P.k]))
      .concat([["No diagnosis in records", (e) => !e.diag.length, () => false]])
      .concat(["Tunnel-ventilated", "Curtain-sided"].map((t) => [t + " houses", (e) => e.f.house.type === t, (a) => a.f.house.type === t]))
      .concat(["Days 1 to 21", "Days 22 to 42"].map((b) => [b, (e) => ageBand(e.age) === b, (a) => ageBand(a.age) === b]));
    const cell = (s) => `<td class="mono">${s.caught}/${s.n}</td><td class="mono">${s.lead === null ? "n/a" : s.lead + " d"}</td><td class="mono">${s.fa}</td>`;
    const rows = groups.map(([name, ef, af]) => { const a = summarise(base, evalF.length, ef, af), b = summarise(trend, evalF.length, ef, af); return a.n || a.alerts || b.alerts ? `<tr><td>${esc(name)}</td>${cell(a)}${cell(b)}</tr>` : ""; }).join("");
    const nEv = all.n, types = ["mortality", "performance", "condemnation"].map((t) => `${base.evs.filter((e) => e.type === t).length} ${t}`).join(", ");
    document.getElementById("bb-out").innerHTML = `
      <p class="note small">Replay: ${FLOCKS.length} synthetic broiler flocks in ${HOUSES.length} houses, placed in order. A flock is scored once at least ${MIN_PRIOR} earlier flocks have finished, so the first ${FLOCKS.length - evalF.length} only build the age baseline and ${evalF.length} are scored. Their records hold ${nEv} health events (${types}).</p>
      <div class="grid2">
        <div class="card"><div class="label">Fixed threshold rule (baseline)</div><div class="stat">${all.caught}/${all.n} <small>events caught</small></div><div class="note">Median lead ${all.lead === null ? "n/a" : all.lead + " days"} · ${all.fa} false alarms of ${all.alerts} alerts (${all.faPer10.toFixed(1)} per 10 flocks)</div></div>
        <div class="card"><div class="label">Trend rule (age-adjusted CUSUM)</div><div class="stat">${allT.caught}/${allT.n} <small>events caught</small></div><div class="note">Median lead ${allT.lead === null ? "n/a" : allT.lead + " days"} · ${allT.fa} false alarms of ${allT.alerts} alerts (${allT.faPer10.toFixed(1)} per 10 flocks)</div></div>
      </div>
      <div class="card" style="margin-top:14px"><div class="label">Events caught against false alarms, every setting of each rule</div>${opChart(evalF, exps, thrOff, h)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th rowspan="2">Group</th><th colspan="3">Fixed threshold</th><th colspan="3">Trend rule</th></tr><tr><th>Caught</th><th>Median lead</th><th>False alarms</th><th>Caught</th><th>Median lead</th><th>False alarms</th></tr>${rows}</table></div>
      <p class="note small">Events are caught when an alert on a matching pathogen came 0 to ${WINDOW} days earlier; an alert with no matching event within ${WINDOW} days is a false alarm. Pathogen rows count events by diagnosis and alerts by pathogen; age rows use the event's or alert's age.</p>`;
    const sel = document.getElementById("bb-flock"), defI = Math.max(0, evalF.findIndex((f) => f.id === "F932"));
    if (!sel.innerHTML) sel.innerHTML = evalF.map((f, i) => `<option value="${i}"${i === defI ? " selected" : ""}>${f.id} · ${f.house.farm} ${f.house.id} (${f.house.type.toLowerCase()}) · ${f.events.length ? f.events.map((e) => e.type).join(", ") : "no events"}</option>`).join("");
    const f = evalF[sel.value === "" ? defI : +sel.value], P = PATH.find((q) => q.k === document.getElementById("bb-path").value) || PATH[0];
    const fb = thresholdAlerts(f, thrOff), ft = trendAlerts(f, exps.get(f), h, 0.25);
    const evList = f.events.map((e) => { const eb = base.evs.find((x) => x.f === f && x.age === e.age && x.type === e.type), et = trend.evs.find((x) => x.f === f && x.age === e.age && x.type === e.type); return `<li>Day ${e.age}: ${esc(e.type)} (${esc(e.detail)}), diagnosis ${e.diag.length ? e.diag.map((k) => esc(PATH.find((q) => q.k === k).disease)).join(", ") : "none"}. Threshold: ${eb.caught ? `caught ${eb.lead} d ahead` : "missed"}; trend: ${et.caught ? `caught ${et.lead} d ahead` : "missed"}.</li>`; }).join("");
    document.getElementById("bb-flock-out").innerHTML = `<div class="card" style="margin-top:10px">${timeline(f, P, exps.get(f), thrOff, fb, ft)}<ul class="small" style="margin:8px 0 0">${evList || "<li>No health events in this flock's records.</li>"}</ul><p class="small note" style="margin:6px 0 0">Alerts in this flock: threshold ${fb.length ? fb.map((a) => `${PATH.find((q) => q.k === a.k).name} day ${a.age}`).join(", ") : "none"}; trend ${ft.length ? ft.map((a) => `${PATH.find((q) => q.k === a.k).name} day ${a.age}`).join(", ") : "none"}.</p></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["bb-thr", "bb-h", "bb-flock", "bb-path"].forEach((id) => (document.getElementById(id).oninput = run)); run(); });
})();
