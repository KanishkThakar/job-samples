/* Charging session log classifier (demo). Thirty-six synthetic DC fast-charging session logs from three vehicle
   platforms. A rule-based classifier labels each failed session as initialization, charging process, error recovery
   or user information, cites the log lines behind the label, and is compared with a hand-checked sample: agreement,
   Cohen's kappa, a confusion matrix, agreement per category and per vehicle platform. Two rule versions show what a
   rule change fixes and breaks. Message names follow DIN 70121 / ISO 15118-2 in simplified form; platforms,
   chargers, timings and the category rules are invented for the demo. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const CATS = ["initialization", "charging process", "error recovery", "user information", "no failure"];
  const PLAT = { P1: { name: "Zorvik-400", v: 380 }, P2: { name: "Quell-800", v: 760 }, P3: { name: "Mibbo-E", v: 400 } };
  const CHARGERS = ["Brumm-150", "Tazzle-350"];
  // Log builder: every line is [seconds, source, message].
  function build(sc, pl, r) {
    const L = [], V = PLAT[pl].v + Math.round(30 * r()), I = 100 + Math.round(150 * r()); let t = 0, soc = 15 + Math.round(30 * r());
    const add = (src, msg, dt = 0.2 + r()) => { t += dt; L.push([+t.toFixed(1), src, msg]); };
    const init = (o = {}) => {
      add("SYS", "CP state B, plug detected", 0); add("HMI", "Connecting..."); add("EVSE", "SLAC CM_SLAC_PARM.REQ received");
      if (o.slacFail) { add("SYS", "SLAC matching timeout, no CM_SLAC_MATCH.REQ", 3); return false; }
      add("EVSE", "SLAC matched, link up", 1.5); add("EV", "SupportedAppProtocolReq DIN70121"); add("EVSE", "SupportedAppProtocolRes ResponseCode=OK");
      add("EV", "SessionSetupReq"); add("EVSE", "SessionSetupRes ResponseCode=OK"); add("EV", "ServiceDiscoveryReq"); add("EVSE", "ServiceDiscoveryRes ResponseCode=OK");
      add("EV", "ServicePaymentSelectionReq ExternalPayment"); add("EVSE", "ServicePaymentSelectionRes ResponseCode=OK"); add("EV", "ContractAuthenticationReq"); add("EVSE", "ContractAuthenticationRes ResponseCode=OK EVSEProcessing=Finished");
      add("EV", `ChargeParameterDiscoveryReq EVMaxVoltage=${o.paramFail ? 920 : V + 40} EVMaxCurrent=${I + 50}`);
      if (o.paramFail) { add("EVSE", "ChargeParameterDiscoveryRes ResponseCode=FAILED EVSEMaxVoltage=500"); return false; }
      add("EVSE", "ChargeParameterDiscoveryRes ResponseCode=OK");
      for (let k = 0; k < 2; k++) { add("EV", "CableCheckReq"); add("EVSE", "CableCheckRes ResponseCode=OK EVSEStatusCode=EVSE_IsolationMonitoringActive EVSEProcessing=Ongoing", 1); }
      if (o.cableFail) { add("EV", "CableCheckReq"); add("EVSE", "CableCheckRes ResponseCode=FAILED EVSEStatusCode=EVSE_Malfunction", 1); return false; }
      add("EV", "CableCheckReq"); add("EVSE", "CableCheckRes ResponseCode=OK EVSEStatusCode=EVSE_Ready EVSEProcessing=Finished");
      add("EV", `PreChargeReq EVTargetVoltage=${V}`); add("EVSE", `PreChargeRes ResponseCode=OK EVSEPresentVoltage=${Math.round(V * 0.6)}`, 1);
      if (o.preFail) { add("EVSE", `PreChargeRes ResponseCode=OK EVSEPresentVoltage=${Math.round(V * 0.78)}`, 2); add("SYS", "PreCharge timeout, target voltage not reached", 5); return false; }
      add("EVSE", `PreChargeRes ResponseCode=OK EVSEPresentVoltage=${V - 4}`, 1.2); add("EV", "PowerDeliveryReq ReadyToChargeState=true"); add("EVSE", "PowerDeliveryRes ResponseCode=OK");
      return true;
    };
    const charge = (n) => { for (let k = 0; k < n; k++) { soc += 2 + Math.round(3 * r()); add("EV", `CurrentDemandReq EVErrorCode=NO_ERROR EVTargetCurrent=${I} SOC=${Math.min(soc, 99)}`, 20 + 10 * r()); add("EVSE", `CurrentDemandRes ResponseCode=OK EVSEStatusCode=EVSE_Ready EVSEPresentVoltage=${V + k} EVSEPresentCurrent=${I - 2}`); if (k === 1) add("HMI", `Charging ${Math.min(soc, 99)}%`); } };
    const stop = (hmi) => { add("EV", "PowerDeliveryReq ReadyToChargeState=false"); add("EVSE", "PowerDeliveryRes ResponseCode=OK"); add("EV", "WeldingDetectionReq"); add("EVSE", "WeldingDetectionRes ResponseCode=OK"); add("EV", "SessionStopReq"); add("EVSE", "SessionStopRes ResponseCode=OK"); if (hmi) add("HMI", hmi); };
    const closeFault = (hmi) => { add("SYS", "Session closed with error", 1); add("HMI", hmi); };
    switch (sc) {
      case "ok": init(); charge(4 + Math.floor(3 * r())); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR ChargingComplete=true", 25); add("EVSE", "CurrentDemandRes ResponseCode=OK EVSEStatusCode=EVSE_Ready"); stop("Charging complete"); break;
      case "slac": init({ slacFail: true }); closeFault("Could not start: communication error"); break;
      case "cable": init({ cableFail: true }); closeFault("Could not start: charger fault"); break;
      case "pre": init({ preFail: true }); closeFault("Could not start: charger fault"); break;
      case "param": init({ paramFail: true }); closeFault("Could not start: vehicle not supported"); break;
      case "firstcd": init(); add("EV", `CurrentDemandReq EVErrorCode=NO_ERROR EVTargetCurrent=${I} SOC=${soc}`, 1); add("SYS", "CurrentDemandRes timeout, no response from EVSE", 2); closeFault("Charging stopped: charger fault"); break;
      case "evse": init(); charge(2 + Math.floor(3 * r())); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR", 20); add("EVSE", "CurrentDemandRes ResponseCode=FAILED EVSEStatusCode=EVSE_Malfunction"); closeFault("Charging stopped: charger fault"); break;
      case "ev": init(); charge(2 + Math.floor(3 * r())); add("EV", "CurrentDemandReq EVErrorCode=FAILED_RESSTemperatureInhibit", 20); add("EVSE", "CurrentDemandRes ResponseCode=OK EVSEStatusCode=EVSE_Ready"); closeFault("Charging stopped: vehicle fault"); break;
      case "cdto": init(); charge(3 + Math.floor(2 * r())); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR", 20); add("SYS", "CurrentDemandRes timeout, no response from EVSE", 2); closeFault("Charging stopped: charger fault"); break;
      case "hmiwrongfault": init(); charge(2 + Math.floor(3 * r())); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR", 20); add("EVSE", "CurrentDemandRes ResponseCode=FAILED EVSEStatusCode=EVSE_Malfunction"); closeFault("Charging complete"); break;
      case "recfail": init(); charge(2); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR", 20); add("EVSE", "CurrentDemandRes ResponseCode=FAILED EVSEStatusCode=EVSE_Malfunction"); add("SYS", "restart attempt 1", 2); init({ cableFail: true }); add("SYS", "restart attempt 2", 2); init({ slacFail: true }); closeFault("Charging stopped: charger fault"); break;
      case "recnone": init(); charge(3); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR", 20); add("EVSE", "CurrentDemandRes ResponseCode=FAILED EVSEStatusCode=EVSE_Malfunction"); add("SYS", "waiting for EV restart", 1); add("SYS", "no restart within 60 s, session closed", 60); add("HMI", "Charging stopped: charger fault"); break;
      case "recovered": init(); charge(2); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR", 20); add("SYS", "CurrentDemandRes timeout, no response from EVSE", 2); add("SYS", "restart attempt 1", 2); init(); charge(3); add("EV", "CurrentDemandReq EVErrorCode=FAILED_RESSTemperatureInhibit", 20); add("EVSE", "CurrentDemandRes ResponseCode=OK EVSEStatusCode=EVSE_Ready"); closeFault("Charging stopped: vehicle fault"); break;
      case "hmiwrong": init(); charge(4); add("EV", "CurrentDemandReq EVErrorCode=NO_ERROR ChargingComplete=true", 25); add("EVSE", "CurrentDemandRes ResponseCode=OK EVSEStatusCode=EVSE_Ready"); stop("Error: contact operator"); break;
      case "hmimissing": init(); charge(3); add("SYS", "stop requested from app", 10); stop(""); break;
    }
    return L;
  }
  // Scenario, true (hand-checked) label, platforms. Boundary cases are where a simple rule and a careful reader can differ.
  const PLAN = [["ok", "no failure", "P1 P2 P3 P1"], ["slac", "initialization", "P1 P3"], ["cable", "initialization", "P2 P1 P3"], ["pre", "initialization", "P3 P2"], ["param", "initialization", "P2 P2"],
    ["firstcd", "charging process", "P2 P2 P2"], ["evse", "charging process", "P1 P3 P2"], ["ev", "charging process", "P3 P1 P3"], ["cdto", "charging process", "P1 P3"], ["hmiwrongfault", "charging process", "P1 P3"],
    ["recfail", "error recovery", "P1 P2"], ["recnone", "error recovery", "P3 P1"], ["recovered", "charging process", "P3 P1"], ["hmiwrong", "user information", "P2 P3"], ["hmimissing", "user information", "P1 P2"]];
  const NOT_SAMPLED = new Set(["ok:0", "cable:0", "evse:0", "ev:0", "slac:0", "recnone:0"]);
  const SESSIONS = (() => {
    const r = rng(2024), raw = [];
    PLAN.forEach(([sc, hand, pls]) => pls.split(" ").forEach((pl, k) => raw.push({ sc, hand, pl, k })));
    for (let i = raw.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [raw[i], raw[j]] = [raw[j], raw[i]]; }
    return raw.map((x, i) => ({ id: `S-${9101 + i}`, platform: PLAT[x.pl].name, charger: CHARGERS[Math.floor(r() * 2)], scenario: x.sc, hand: NOT_SAMPLED.has(`${x.sc}:${x.k}`) ? null : x.hand, lines: build(x.sc, x.pl, rng(77 + i)) }));
  })();
  // The classifier reads only the log lines. v1 and v2 differ in three rules, marked below.
  const FAULT = /(ResponseCode=FAILED|timeout|EVSE_Malfunction|EVSE_EmergencyShutdown|EVErrorCode=FAILED|no restart)/;
  function classify(lines, v) {
    const L = lines.map((l, n) => ({ n, src: l[1], msg: l[2] })), find = (re) => L.filter((l) => re.test(l.msg));
    const faults = L.filter((l) => l.src !== "HMI" && FAULT.test(l.msg)), retry = find(/(restart attempt|waiting for EV restart)/), cdOk = find(/CurrentDemandRes ResponseCode=OK/), cdReq = find(/CurrentDemandReq/);
    const hmi = L.filter((l) => l.src === "HMI"), lastHmi = hmi[hmi.length - 1];
    const out = (label, ls, why) => ({ label, lines: [...new Set(ls.filter(Boolean).map((l) => l.n))].sort((a, b) => a - b), why });
    if (!faults.length) {
      const appStop = find(/stop requested/)[0], endOk = find(/SessionStopRes ResponseCode=OK/)[0];
      if (endOk && hmi.some((h) => h.n > endOk.n - 8 && /(error|fault|contact operator)/i.test(h.msg))) return out("user information", [endOk, hmi.find((h) => /(error|fault|contact operator)/i.test(h.msg))], "session ended normally but the display showed an error");
      if (appStop && (!lastHmi || lastHmi.n < appStop.n || /^Charging \d/.test(lastHmi.msg))) return out("user information", [appStop, lastHmi], "stopped from the app but the display never said so");
      return out("no failure", [], "no fault lines");
    }
    let last = faults[faults.length - 1];
    if (retry.length) {
      const lr = retry[retry.length - 1];
      if (v === 1 || !cdOk.some((l) => l.n > lr.n)) return out("error recovery", [faults[0], ...retry, last], v === 1 ? "a fault was followed by a restart attempt" : "a restart was attempted and charging never resumed"); // v2: only if charging never resumed
      last = faults.filter((f) => f.n > lr.n).pop() || last;
    }
    if (v === 2 && lastHmi && lastHmi.n > last.n && /complete/i.test(lastHmi.msg)) return out("user information", [last, lastHmi], "display said complete after a fault"); // v2: new rule, takes priority
    const reached = v === 1 ? cdOk.some((l) => l.n < last.n) : cdReq.some((l) => l.n <= last.n); // v2: a CurrentDemandReq sent counts as charging
    const ctx = reached ? (v === 1 ? cdOk : cdReq).filter((l) => l.n < last.n).pop() : null;
    return out(reached ? "charging process" : "initialization", [ctx, last, L[last.n - 1] && L[last.n - 1].src !== "SYS" ? L[last.n - 1] : null], reached ? "fault after current demand began" : "fault before the first successful current demand");
  }
  function kappa(pairs) { const n = pairs.length, po = pairs.filter(([a, b]) => a === b).length / n; let pe = 0; for (const c of CATS) pe += (pairs.filter(([a]) => a === c).length / n) * (pairs.filter(([, b]) => b === c).length / n); return pe === 1 ? 1 : (po - pe) / (1 - pe); }
  function evaluate(v) {
    const rows = SESSIONS.map((s) => ({ s, c: classify(s.lines, v) })), smp = rows.filter((r) => r.s.hand);
    const agree = smp.filter((r) => r.c.label === r.s.hand).length, pairs = smp.map((r) => [r.s.hand, r.c.label]);
    const perCat = CATS.map((c) => { const h = smp.filter((r) => r.s.hand === c), m = smp.filter((r) => r.c.label === c); return { c, nh: h.length, recall: h.filter((r) => r.c.label === c).length, nm: m.length, prec: m.filter((r) => r.s.hand === c).length }; });
    const perPlat = Object.values(PLAT).map((p) => { const x = smp.filter((r) => r.s.platform === p.name); return { p: p.name, n: x.length, ok: x.filter((r) => r.c.label === r.s.hand).length }; });
    const M = CATS.map((a) => CATS.map((b) => smp.filter((r) => r.s.hand === a && r.c.label === b).length));
    return { rows, smp, agree, k: kappa(pairs), perCat, perPlat, M };
  }
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const fmt = (l) => `[${String(l[0].toFixed(1)).padStart(6, "0")}] ${l[1].padEnd(4)} ${l[2]}`;
  let V = 2;
  function render() {
    const $ = (id) => document.getElementById(id), e = evaluate(V), e1 = evaluate(1);
    $("eg-tabs").innerHTML = [1, 2].map((v) => `<button class="${v === V ? "on" : ""}" data-v="${v}">Rules v${v}</button>`).join("");
    const bar = (l, a, b) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${l}</span><span class="mono">${a}/${b}</span></div><div class="bar"><span style="width:${pct(a, b)}%;background:${a === b ? "var(--good)" : "var(--warn)"}"></span></div></div>`;
    const dis = e.smp.filter((r) => r.c.label !== r.s.hand), all = {}; e.rows.forEach((r) => (all[r.c.label] = (all[r.c.label] || 0) + 1));
    const changed = V === 2 ? e.rows.filter((r, i) => r.c.label !== e1.rows[i].c.label) : [];
    $("eg-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Agreement with the hand-checked sample</div><div class="stat">${e.agree}/${e.smp.length} <small>${pct(e.agree, e.smp.length)}%</small></div><div class="note">Cohen's kappa ${e.k.toFixed(2)}</div></div>
      <div class="card"><div class="label">All ${SESSIONS.length} sessions labelled</div><div class="small">${CATS.map((c) => `${c}: <b>${all[c] || 0}</b>`).join("<br>")}</div></div>
      <div class="card"><div class="label">${V === 2 ? "Changed from v1" : "Disagreements"}</div><div class="stat">${V === 2 ? changed.length : dis.length}</div><div class="note">${V === 2 ? `${changed.filter((r) => r.s.hand && r.c.label === r.s.hand).length} now agree with the hand label, ${changed.filter((r) => r.s.hand && r.c.label !== r.s.hand).length} newly disagree.` : "Sessions where the rules and the hand label differ."}</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Per category (hand label found · rule label confirmed)</div>${e.perCat.filter((p) => p.nh || p.nm).map((p) => `<div style="margin:8px 0"><b class="small">${p.c}</b>${bar("found by the rules", p.recall, p.nh)}${bar("rule labels the hand check agrees with", p.prec, p.nm)}</div>`).join("")}</div>
      <div><div class="card"><div class="label">Per vehicle platform</div>${e.perPlat.map((p) => bar(p.p, p.ok, p.n)).join("")}</div>
      <div class="card" style="margin-top:14px"><div class="label">Hand label (rows) vs rules (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${CATS.map((c) => `<th style="font-size:10.5px">${c}</th>`).join("")}</tr>${CATS.map((c, i) => `<tr><th style="font-size:10.5px">${c}</th>${e.M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div></div></div></div>
      <div style="margin-top:14px"><div class="label">${dis.length ? "Where the rules and the hand check disagree" : "No disagreements"}</div>${dis.map((r) => `<div class="case fail"><div class="meta">${r.s.id} · ${esc(r.s.platform)} · ${esc(r.s.charger)}</div><div class="small">Hand: <b>${r.s.hand}</b> · rules: <b>${r.c.label}</b> (${esc(r.c.why)}) · cites lines ${r.c.lines.map((n) => n + 1).join(", ")}</div></div>`).join("")}</div>`;
    session();
  }
  function session() {
    const $ = (id) => document.getElementById(id), s = SESSIONS[+$("eg-sess").value || 0], c = classify(s.lines, V);
    $("eg-log").innerHTML = `<div class="small" style="margin-bottom:6px">${s.id} · ${esc(s.platform)} · charger ${esc(s.charger)} · rules v${V}: <span class="pill ${c.label === "no failure" ? "good" : "info"}">${c.label}</span> ${s.hand ? `hand check: <span class="pill ${s.hand === c.label ? "good" : "bad"}">${s.hand}</span>` : '<span class="note">not in the hand-checked sample</span>'} <span class="note">${esc(c.why)}</span></div><pre style="max-height:340px;margin:0;font-size:12px">${s.lines.map((l, n) => `<span style="${c.lines.includes(n) ? "background:#5b4a12;color:#fff" : ""}">${String(n + 1).padStart(3)} ${esc(fmt(l))}</span>`).join("\n")}</pre>`;
  }
  function own() {
    const $ = (id) => document.getElementById(id), lines = $("eg-own").value.split(/\r?\n/).map((x) => x.match(/^\s*\[?\s*([\d.]+)\]?\s+(EV|EVSE|HMI|SYS)\s+(.+)$/)).filter(Boolean).map((m) => [+m[1], m[2], m[3].trim()]);
    if (!lines.length) { $("eg-own-out").innerHTML = '<p class="err">No log lines found. Use the format: [0012.4] EVSE CableCheckRes ResponseCode=FAILED</p>'; return; }
    const c = classify(lines, V); $("eg-own-out").innerHTML = `<div class="small" style="margin-top:8px">${lines.length} lines read · rules v${V}: <span class="pill info">${c.label}</span> ${esc(c.why)}${c.lines.length ? ` · supporting lines: ${c.lines.map((n) => `<span class="mono">${n + 1}: ${esc(lines[n][2])}</span>`).join("; ")}` : ""}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("eg-sess").innerHTML = SESSIONS.map((s, i) => `<option value="${i}">${s.id} · ${esc(s.platform)}${s.hand ? " · hand: " + s.hand : ""}</option>`).join("");
    $("eg-tabs").onclick = (ev) => { const b = ev.target.closest && ev.target.closest("button"); if (!b) return; V = +b.getAttribute("data-v"); render(); };
    $("eg-sess").onchange = session; $("eg-own-go").onclick = own;
    $("eg-own").value = SESSIONS.find((s) => s.scenario === "pre").lines.map(fmt).join("\n");
    render();
  });
})();
