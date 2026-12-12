/* Offline sync test set (demo). Two days of simulated card taps on four offline validators, uploaded in batches
   that arrive late, out of order and twice, from devices whose clocks drift. A reference sync works out the fare for
   every tap and every rider's balance after each upload; a checker reads any release's ledger and flags double
   charges, missing fares, fares put on the wrong service day and balances that differ.
   Riders, devices, fares and the daily cap are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(2027);
  const CAP = 1500, DAY0 = "2027-03-01", DAYS = ["2027-03-01", "2027-03-02", "2027-03-03"];
  const naira = (n) => (n < 0 ? "-₦" : "₦") + Math.abs(n).toLocaleString("en-US");
  const hm = (t) => { const d = Math.floor(t / 86400), s = ((t % 86400) + 86400) % 86400; return `${DAYS[d] ? DAYS[d].slice(5) : "d" + d} ${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  // Devices: fare per tap and clock error (device clock minus real time, seconds).
  const DEV = { "BUS-11": { fare: 300, drift: 0 }, "BUS-12": { fare: 500, drift: 0 }, "BUS-14": { fare: 500, drift: 26 * 60 }, "GATE-03": { fare: 700, drift: -9 * 60 } };
  const RIDERS = Array.from({ length: 10 }, (_, i) => ({ card: `C-9${String(i + 1).padStart(3, "0")}`, start: 2000 + 100 * Math.floor(41 * r()) }));
  // ---- taps in real time (seconds from 1 March 00:00) ----
  const real = [];
  const T = (card, dev, day, h, m, s, why) => real.push({ card, dev, t: day * 86400 + h * 3600 + m * 60 + (s || 0), why });
  const PLANTED = ["C-9003", "C-9005", "C-9006"];
  RIDERS.filter((R) => !PLANTED.includes(R.card)).forEach((R) => [0, 1].forEach((day) => { const k = 1 + Math.floor(2.4 * r()); for (let i = 0; i < k; i++) { const devs = Object.keys(DEV); T(R.card, devs[Math.floor(r() * 4)], day, 6 + Math.floor(15 * r()), Math.floor(60 * r()), Math.floor(60 * r())); } }));
  T("C-9003", "BUS-14", 0, 7, 10, 0, "reaches the daily cap"); T("C-9003", "BUS-14", 0, 12, 30, 0, "reaches the daily cap"); T("C-9003", "BUS-14", 0, 18, 5, 0, "reaches the daily cap");
  T("C-9003", "BUS-14", 0, 23, 50, 0, "rode at 23:50 on 1 March, already capped; the fast clock stamps it 00:16 on 2 March");
  T("C-9006", "GATE-03", 0, 7, 0, 0, "reaches the daily cap"); T("C-9006", "GATE-03", 0, 9, 30, 0, "reaches the daily cap"); T("C-9006", "GATE-03", 0, 12, 15, 0, "reaches the daily cap");
  T("C-9006", "GATE-03", 1, 0, 4, 0, "rode at 00:04 on 2 March; the slow clock stamps it 23:55 on 1 March, when the card was already capped");
  T("C-9005", "BUS-11", 1, 8, 12, 10, "one card paying for two riders"); T("C-9005", "BUS-11", 1, 8, 12, 40, "one card paying for two riders, second tap 30 s later");
  // per device: sequence numbers in real-time order, device clock stamps
  const TAPS = [];
  Object.keys(DEV).forEach((d) => real.filter((x) => x.dev === d).sort((a, b) => a.t - b.t).forEach((x, i) => TAPS.push({ dev: d, seq: i + 1, card: x.card, dev_time: x.t + DEV[d].drift, fare: DEV[d].fare, real: x.t, why: x.why })));
  // ---- uploads: a morning batch (taps before 14:00) and an evening batch per device per day ----
  const UP = [];
  Object.keys(DEV).forEach((d) => [0, 1].forEach((day) => [0, 1].forEach((half) => {
    const taps = TAPS.filter((x) => x.dev === d && Math.floor(x.real / 86400) === day && (x.real % 86400 < 14 * 3600) === !half);
    if (!taps.length) return;
    const at = half ? (day + 1) * 86400 + 5 * 3600 + Math.floor(40 * 60 * r()) : day * 86400 + 14 * 3600 + Math.floor(40 * 60 * r());
    UP.push({ dev: d, day, half, arrived: at, clock_offset_s: -DEV[d].drift, taps: taps.map(({ dev, seq, card, dev_time, fare }) => ({ dev, seq, card, dev_time, fare })) });
  })));
  const find = (d, day, half) => UP.find((u) => u.dev === d && u.day === day && u.half === half);
  const late1 = find("BUS-12", 0, 0); late1.arrived = 86400 + 17 * 3600 + 30 * 60; late1.note = "morning batch held on the bus overnight; arrives after the evening batch";
  const late2 = find("GATE-03", 0, 1); late2.arrived = 86400 + 18 * 3600 + 40 * 60; late2.note = "gate offline for a day; arrives after the next morning's batch";
  const orig = find("BUS-14", 0, 1); orig.note = "evening batch";
  UP.push({ ...JSON.parse(JSON.stringify(orig)), arrived: orig.arrived + 240, note: "the same batch sent again after a timeout" });
  UP.sort((a, b) => a.arrived - b.arrived).forEach((u, i) => (u.id = `U${String(i + 1).padStart(2, "0")}`));
  // ---- sync service; bugs make the same code stand in for a faulty release ----
  function sync(bugs) {
    bugs = bugs || {};
    const ledger = [], seen = new Set(), seenMin = new Set(), spent = {};
    for (const u of UP) {
      const taps = u.taps.map((t) => ({ ...t, time: bugs.noDrift ? t.dev_time : t.dev_time + u.clock_offset_s })).sort((a, b) => a.time - b.time);
      for (const t of taps) {
        const k = t.dev + "#" + t.seq, day = Math.floor(t.time / 86400), mk = t.card + "@" + Math.floor(t.time / 60);
        if (!bugs.noKeyDedupe && seen.has(k)) continue;
        if (bugs.minuteDedupe && seenMin.has(mk)) continue;
        if (bugs.dayClose && u.arrived > (day + 1) * 86400 + 16 * 3600) continue;
        seen.add(k); seenMin.add(mk);
        const sk = t.card + "|" + day, amount = Math.min(t.fare, Math.max(0, CAP - (spent[sk] || 0)));
        spent[sk] = (spent[sk] || 0) + amount;
        ledger.push({ upload: u.id, dev: t.dev, seq: t.seq, card: t.card, day: DAYS[day], amount });
      }
    }
    return ledger;
  }
  const GOLD = sync({});
  const RELEASES = {
    "Sync v1 (synthetic)": sync({ noKeyDedupe: true, noDrift: true, dayClose: true }),
    "Sync v2 (synthetic)": sync({ minuteDedupe: true }),
  };
  // ---- checker: compares ledgers, then balances after every upload ----
  const balances = (ledger) => UP.map((u, i) => { const ids = new Set(UP.slice(0, i + 1).map((x) => x.id)); return Object.fromEntries(RIDERS.map((R) => [R.card, R.start - ledger.filter((e) => e.card === R.card && ids.has(e.upload)).reduce((s, e) => s + (+e.amount || 0), 0)])); });
  const GB = balances(GOLD);
  function check(led) {
    const by = {}; led.forEach((e) => (by[e.dev + "#" + e.seq] = by[e.dev + "#" + e.seq] || []).push(e));
    const issues = [];
    for (const g of GOLD) {
      const k = g.dev + "#" + g.seq, got = by[k] || [], tap = TAPS.find((t) => t.dev === g.dev && t.seq === g.seq);
      const ctx = `${g.card} on ${g.dev} #${g.seq}, rode ${hm(tap.real)}`;
      if (!got.length) issues.push(g.amount ? { kind: "missing", card: g.card, msg: `${ctx}: tap never charged (should be ${naira(g.amount)})`, why: tap.why } : { kind: "lost", card: g.card, msg: `${ctx}: tap missing from the ledger (no fare due, the card was capped)`, why: tap.why });
      else {
        if (got.length > 1) issues.push({ kind: got.slice(1).some((e) => e.amount > 0) ? "double" : "dup0", card: g.card, msg: `${ctx}: charged ${got.length} times (${got.map((e) => naira(e.amount) + " in " + e.upload).join(", ")})`, why: tap.why });
        if (got[0].day !== g.day) issues.push({ kind: "day", card: g.card, msg: `${ctx}: put on ${got[0].day} and charged ${naira(got[0].amount)}; it belongs to ${g.day} and should cost ${naira(g.amount)}`, why: tap.why });
      }
    }
    Object.keys(by).filter((k) => !GOLD.some((g) => g.dev + "#" + g.seq === k)).forEach((k) => issues.push({ kind: "double", card: by[k][0].card, msg: `${k}: no such tap, charged ${by[k].length} time(s)` }));
    const B = balances(led);
    const badSyncs = UP.map((u, i) => RIDERS.filter((R) => B[i][R.card] !== GB[i][R.card]).length);
    return { issues, B, badSyncs };
  }
  // ---- picture: one rider's balance after each upload, expected vs release ----
  function chart(card, B) {
    const W = 760, H = 220, L = 64, R = 12, Tp = 12, Bt = 34, n = UP.length;
    const vals = [RIDERS.find((x) => x.card === card).start, ...GB.map((b) => b[card]), ...B.map((b) => b[card])];
    const lo = Math.min(...vals) - 200, hi = Math.max(...vals) + 200;
    const x = (i) => L + (i / n) * (W - L - R), y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - Bt);
    const start = RIDERS.find((q) => q.card === card).start;
    const path = (S) => { let d = `M${x(0)},${y(start)}`, prev = start; S.forEach((b, i) => { d += `L${x(i + 1)},${y(prev)}L${x(i + 1)},${y(b[card])}`; prev = b[card]; }); return d; };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Balance of ${card} after each upload">`;
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${naira(Math.round(v / 10) * 10)}</text>`; }
    UP.forEach((u, i) => { if (i % 2 === 0 || i === n - 1) s += `<text x="${x(i + 1)}" y="${H - 18}" font-size="10" text-anchor="middle" fill="#5d6170">${u.id}</text>`; });
    s += `<text x="${(L + W) / 2}" y="${H - 3}" font-size="11" text-anchor="middle" fill="#5d6170">uploads in arrival order</text>`;
    s += `<path d="${path(GB)}" fill="none" stroke="#1f7a4d" stroke-width="3" opacity="0.55"/><path d="${path(B)}" fill="none" stroke="#b3261e" stroke-width="1.6" stroke-dasharray="5 3"/>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:3px;background:#1f7a4d;vertical-align:middle"></span> expected</span><span><span style="display:inline-block;width:14px;height:2px;background:#b3261e;vertical-align:middle"></span> this release</span></div>`;
  }
  let lastB = null;
  function render(led) {
    const c = check(led); lastB = c.B;
    const sum = (k) => c.issues.filter((i) => i.kind === k);
    const card = (label, list, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${list.length ? "var(--bad)" : "var(--good)"}">${list.length}</div><div class="note">${note}</div></div>`;
    const fin = RIDERS.filter((R) => c.B[UP.length - 1][R.card] !== GB[UP.length - 1][R.card]);
    const dif = fin.map((R) => GB[UP.length - 1][R.card] - c.B[UP.length - 1][R.card]), over = dif.filter((d) => d > 0).reduce((a, b) => a + b, 0), under = -dif.filter((d) => d < 0).reduce((a, b) => a + b, 0);
    const label = { double: ["bad", "double charge"], missing: ["bad", "missing fare"], day: ["warn", "wrong day"], dup0: ["info", "duplicate, ₦0"], lost: ["info", "lost tap, ₦0"] };
    document.getElementById("tp-out").innerHTML = `<div class="grid3" style="margin-top:14px">
      ${card("Double charges", sum("double"), "The same tap charged again for money.")}
      ${card("Missing fares", sum("missing"), "Taps that owed a fare and were never charged.")}
      ${card("Taps on the wrong day", sum("day"), "Clock drift not corrected, so the daily cap lands on the wrong day.")}</div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Riders with a wrong final balance</div><div class="stat" style="color:${fin.length ? "var(--bad)" : "var(--good)"}">${fin.length}/${RIDERS.length}</div><div class="note">${fin.length ? [over ? `Overcharged ${naira(over)} in total.` : "", under ? `Undercharged ${naira(under)} in total.` : ""].filter(Boolean).join(" ") + "<br>" : ""}${fin.map((R) => `${R.card}: ${naira(c.B[UP.length - 1][R.card])}, should be ${naira(GB[UP.length - 1][R.card])}`).join("<br>") || "Every balance matches."}</div></div>
      <div class="card"><div class="label">Uploads after which some balance is wrong</div><div class="stat">${c.badSyncs.filter(Boolean).length}/${UP.length}</div><div class="bar" style="margin-top:10px;display:flex;gap:2px;background:none;height:14px">${c.badSyncs.map((n, i) => `<span title="${UP[i].id}: ${n} wrong" style="flex:1;height:14px;border-radius:3px;background:${n ? "var(--bad)" : "var(--good)"};opacity:${n ? 0.4 + Math.min(0.6, n / 4) : 0.35}"></span>`).join("")}</div><div class="note">One square per upload, in arrival order.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">Balance after each upload</div><select id="tp-rider" style="width:auto">${RIDERS.map((R) => `<option${fin.length && R.card === fin[0].card ? " selected" : ""}>${R.card}</option>`).join("")}</select></div><div id="tp-chart"></div></div>
      <div class="label" style="margin-top:16px">${c.issues.length ? "What the checker found" : "No problems: this ledger matches the reference sync"}</div>
      ${c.issues.map((i) => `<div class="case fail"><span class="pill ${label[i.kind][0]}">${label[i.kind][1]}</span> ${esc(i.msg)}${i.why ? `<div class="note small">Planted case: ${esc(i.why)}</div>` : ""}</div>`).join("")}`;
    const sel = document.getElementById("tp-rider"); const drawChart = () => (document.getElementById("tp-chart").innerHTML = chart(sel.value || (fin[0] || RIDERS[0]).card, lastB)); sel.onchange = drawChart; drawChart();
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("tp-uploads").innerHTML = `<p class="small">Fares: BUS-11 ₦300, BUS-12 and BUS-14 ₦500, GATE-03 ₦700, with a daily cap of ${naira(CAP)} per card. BUS-14's clock runs 26 minutes fast and GATE-03's 9 minutes slow; each upload reports the offset the server measured. ${TAPS.length} taps by ${RIDERS.length} cards on 1 and 2 March, in ${UP.length} uploads.</p>
      <div class="tablewrap" style="max-height:360px"><table><tr><th>Upload</th><th>Arrived</th><th>Device</th><th>Taps (seq)</th><th>Clock offset</th><th>Note</th></tr>${UP.map((u) => `<tr><td class="mono">${u.id}</td><td class="mono">${hm(u.arrived)}</td><td>${u.dev}</td><td class="mono">${u.taps.length} (#${u.taps[0].seq}-${u.taps[u.taps.length - 1].seq})</td><td class="mono">${u.clock_offset_s ? (u.clock_offset_s > 0 ? "+" : "") + u.clock_offset_s / 60 + " min" : "0"}</td><td class="small">${u.note ? `<span class="pill warn">${esc(u.note)}</span>` : ""}</td></tr>`).join("")}</table></div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Card</th><th>Start balance</th><th>Expected after all uploads</th></tr>${RIDERS.map((R) => `<tr><td class="mono">${R.card}</td><td class="mono">${naira(R.start)}</td><td class="mono">${naira(GB[UP.length - 1][R.card])}</td></tr>`).join("")}</table></div>`;
    const tabs = document.getElementById("tp-tabs"), ta = document.getElementById("tp-ta"); const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const go = () => { let led; try { led = JSON.parse(ta.value); if (!Array.isArray(led)) throw new Error("expected a JSON array of ledger entries"); } catch (e) { document.getElementById("tp-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; } render(led); };
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur]).replace(/},{/g, "},\n{"); draw(); go(); })); };
    ta.value = JSON.stringify(RELEASES[cur]).replace(/},{/g, "},\n{"); draw(); go();
    document.getElementById("tp-go").onclick = go;
  });
})();
