/* Authorisation rule regression replay (demo). Three synthetic card programmes (fleet fuel and EV, a multi-pocket
   benefits card, an expense card), one stream of authorisations and reversals with hard cases planted on purpose,
   an expected approve or decline for every authorisation, and an engine that replays any rule version over the
   stream in time order and lists every decision that changed against the live version. Programmes, merchants,
   cards and FX rates are invented; merchant category codes are the public scheme codes. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const eur = (c) => "€" + (c / 100).toFixed(2);

  // ---- Synthetic programmes and cards. tz is the cardholder's UTC offset in December (winter time).
  const PROGRAMMES = { fleet: "Fleetquill Fuel & Charge (fleet)", benefits: "Pocketbrae Benefits (meal and mobility pockets)", expense: "Tallowmere Expense (business cards)" };
  const CARDS = {
    "F-01": { prog: "fleet", home: "FI", tz: 2, note: "van driver card, Finland" },
    "F-02": { prog: "fleet", home: "FI", tz: 2, note: "truck driver card, Finland" },
    "B-01": { prog: "benefits", home: "FI", tz: 2, note: "employee benefits card" },
    "E-01": { prog: "expense", home: "FI", tz: 2, note: "sales team business card" },
  };
  const EXP = { EUR: 2, SEK: 2, JPY: 0 };               // ISO 4217 minor-unit digits
  const RATE = { EUR: 1, SEK: 11.0, JPY: 160.0 };       // synthetic: units of currency per 1 EUR

  // ---- The stream, in time order. minor = amount in minor units of cur. exp = expected decision for the programme.
  const T = (id, t, card, merchant, mcc, cc, minor, cur, exp, tags, why, extra) => ({ id, t, card, merchant, mcc, cc, minor, cur, exp, tags, why, ...(extra || {}) });
  const STREAM = [
    T("T01", "2026-12-14T07:30Z", "F-01", "Quayle Street Parking", "7523", "FI", 600, "EUR", "approve", ["clean"], "Parking is part of the fleet programme."),
    T("T02", "2026-12-14T08:10Z", "F-01", "Kestrelbay Fuel 112", "5541", "FI", 6430, "EUR", "approve", ["clean"], "A plain fuel purchase."),
    T("T03", "2026-12-14T09:45Z", "F-01", "Ampwick Charge (old merchant record)", "5541", "FI", 1890, "EUR", "approve", ["EV charging", "edge MCC"], "This charge network used to send the service-station code."),
    T("T04", "2026-12-14T12:00Z", "F-02", "Tindrel Motors service desk", "5511", "FI", 28000, "EUR", "decline", ["edge MCC"], "A car dealer sits next to the fuel codes in the MCC list but is not in the programme."),
    T("T05", "2026-12-14T13:00Z", "F-02", "Ampwick Charge", "5552", "FI", 3150, "EUR", "approve", ["EV charging", "edge MCC"], "EV charging under its own code, 5552."),
    T("T06", "2026-12-14T15:20Z", "F-01", "Ampwick Charge (recoded)", "5552", "FI", 2480, "EUR", "approve", ["EV charging", "edge MCC"], "Same network as T03, now sending 5552. A rule list that only knows the old code starts declining it."),
    T("T07", "2026-12-14T16:05Z", "F-01", "Brinholt Heating Oil", "5983", "FI", 18000, "EUR", "decline", ["edge MCC"], "Fuel dealers (heating oil, coal) look like fuel but are not vehicle fuel."),
    T("T08", "2026-12-14T21:30Z", "F-01", "Kestrelbay Fuel 118", "5542", "FI", 22000, "EUR", "approve", ["midnight / time zone"], "23:30 local. The local day now totals €334.00 of €400."),
    T("T09", "2026-12-14T22:40Z", "F-01", "Kestrelbay Fuel 118", "5541", "FI", 15000, "EUR", "approve", ["midnight / time zone"], "00:40 local on 15 Dec, a new day for the driver. In UTC it is still 14 Dec, where the total would reach €484.00."),
    T("T10", "2026-12-15T08:05Z", "B-01", "Pippinroast Café", "5814", "FI", 420, "EUR", "approve", ["repeated"], "First of three identical taps."),
    T("T11", "2026-12-15T08:07Z", "B-01", "Pippinroast Café", "5814", "FI", 420, "EUR", "approve", ["repeated"], "Second tap, meal pocket at €8.40 of €12.50."),
    T("T12", "2026-12-15T08:09Z", "B-01", "Pippinroast Café", "5814", "FI", 420, "EUR", "decline", ["repeated"], "Third tap would take the meal pocket to €12.60, 10 cents over its daily €12.50."),
    T("T13", "2026-12-15T09:00Z", "E-01", "Sorabashi Inn", "7011", "JP", 42000, "JPY", "approve", ["currency", "cross-border"], "¥42,000 is €262.50 at the synthetic rate, under the €300 limit. A legitimate trip."),
    T("T14", "2026-12-15T09:30Z", "E-01", "Kumorido Grill", "5812", "JP", 64000, "JPY", "decline", ["currency"], "¥64,000 is €400.00. Yen have no minor unit; reading 64000 as 640.00 yen would make it €4.00."),
    T("T15", "2026-12-15T11:30Z", "B-01", "Trammo City Transit", "4111", "FI", 310, "EUR", "approve", ["benefit pocket"], "Goes to the mobility pocket, not the meal pocket."),
    T("T16", "2026-12-15T16:45Z", "B-01", "Glimmerbox Electronics", "5732", "FI", 3990, "EUR", "decline", ["benefit pocket", "edge MCC"], "No pocket covers electronics."),
    T("T17", "2026-12-15T22:30Z", "B-01", "Hallowfen Market 24h", "5411", "FI", 980, "EUR", "approve", ["midnight / time zone"], "00:30 local on 16 Dec: a fresh meal pocket day. In UTC it is 15 Dec, already at €8.40."),
    T("T18", "2026-12-15T23:00Z", "F-02", "Kestrelbay Fuel 112", "5541", "FI", 25000, "EUR", "approve", ["midnight / time zone"], "01:00 local on 16 Dec."),
    T("T19", "2026-12-16T08:00Z", "F-02", "Kestrelbay Fuel 112", "5542", "FI", 20000, "EUR", "decline", ["midnight / time zone"], "Same local day as T18: €450.00 against €400. In UTC the two fall on different days and both pass."),
    T("T20", "2026-12-16T10:02Z", "E-01", "Glimmerbox Electronics", "5732", "FI", 29000, "EUR", "approve", ["split"], "Under the €300 per-transaction limit on its own."),
    T("T21", "2026-12-16T10:05Z", "E-01", "Glimmerbox Electronics", "5732", "FI", 28000, "EUR", "decline", ["split"], "Three minutes later at the same till: €570.00 together, a split purchase."),
    T("T22", "2026-12-16T12:10Z", "F-01", "Nordvik Fuel 7", "5541", "SE", 195000, "SEK", "approve", ["cross-border", "currency"], "Fuel across the border: SEK 1,950.00 is €177.27. Fleets cross borders all the time."),
    T("T23", "2026-12-16T13:00Z", "E-01", "Saltmarrow Online Casino", "7995", "MT", 5000, "EUR", "decline", ["edge MCC", "cross-border"], "Gambling is blocked on expense cards."),
    T("T24", "2026-12-16T14:00Z", "F-01", "Kestrelbay Fuel 112", "5542", "FI", 15000, "EUR", "approve", ["partial reversal"], "Pump pre-authorisation for €150.00."),
    T("T25", "2026-12-16T14:06Z", "F-01", "Kestrelbay Fuel 112", "5542", "FI", 11240, "EUR", null, ["partial reversal"], "Partial reversal: the tank took €37.60, so €112.40 of the hold is released.", { type: "reversal", of: "T24" }),
    T("T26", "2026-12-16T17:30Z", "F-01", "Kestrelbay Fuel 118", "5541", "FI", 16000, "EUR", "approve", ["partial reversal"], "Local day total €374.87 once the reversal counts; €487.27 if the counter ignores it."),
  ];

  // ---- Rule versions. Each is plain data that the engine interprets.
  const base = () => ({
    dayBoundary: "cardholder",
    programmes: {
      fleet: { allowMcc: ["5541", "5542", "5552", "4784", "7523", "7542"], perTxnMax: 300, dailyMax: 400 },
      benefits: { pockets: { meal: { mcc: ["5812", "5814", "5411"], dailyMax: 12.5 }, mobility: { mcc: ["4111", "4121", "4131"], dailyMax: 40 } } },
      expense: { perTxnMax: 300, blockMcc: ["6011", "7995"] },
    },
    crossBorder: { on: false, overEur: 0, mcc: [] },
    split: { windowMin: 10 },
    partialReversals: "restore",
    minorUnits: "iso",
  });
  const V1 = Object.assign(base(), { name: "R-41 (live)", dayBoundary: "utc", split: null });
  const V2 = Object.assign(base(), { name: "R-42 (candidate)", crossBorder: { on: true, overEur: 100, mcc: [] }, split: null });
  V2.programmes.fleet.allowMcc = ["5541", "5542", "4784", "7523", "7542"];
  const V3 = Object.assign(base(), { name: "R-43 (candidate)", crossBorder: { on: true, overEur: 0, mcc: ["7995"] }, split: { windowMin: 10 }, partialReversals: "ignore" });
  V3.programmes.fleet.allowMcc = ["5500-5599", "4784", "7523", "7542"];
  const VERSIONS = { "R-41 (live)": V1, "R-42 (candidate)": V2, "R-43 (candidate)": V3 };

  // ---- Engine.
  const inList = (list, mcc) => (list || []).some((x) => { const m = String(x).split("-"); return m.length === 2 ? +mcc >= +m[0] && +mcc <= +m[1] : String(x) === mcc; });
  const toEurCents = (tx, R) => { const digits = R.minorUnits === "iso" ? EXP[tx.cur] : 2; return Math.round((tx.minor / Math.pow(10, digits) / RATE[tx.cur]) * 100); };
  const ms = (t) => Date.parse(t);
  const dayKey = (t, tz) => new Date(ms(t) + tz * 3600e3).toISOString().slice(0, 10);
  function replay(R) {
    const spend = {}, approved = [], out = {};
    const add = (k, c) => (spend[k] = (spend[k] || 0) + c);
    for (const tx of STREAM) {
      const card = CARDS[tx.card], P = R.programmes[card.prog] || {};
      const cents = toEurCents(tx, R);
      if (tx.type === "reversal") {
        const o = out[tx.of];
        if (o && o.decision === "approve" && R.partialReversals === "restore") { add(o.key, -cents); out[tx.id] = { decision: "accepted", reason: `releases ${eur(cents)} of the ${tx.of} hold`, cents }; }
        else out[tx.id] = { decision: "accepted", reason: o && o.decision === "approve" ? "limit counter ignores the release" : "nothing to release", cents };
        continue;
      }
      const day = dayKey(tx.t, R.dayBoundary === "utc" ? 0 : card.tz);
      const no = (reason) => (out[tx.id] = { decision: "decline", reason, cents, day });
      let key = null, cap = null;
      if (card.prog === "fleet") { if (!inList(P.allowMcc, tx.mcc)) { no(`MCC ${tx.mcc} not in fleet list`); continue; } key = `${tx.card}|${day}`; cap = P.dailyMax; }
      else if (card.prog === "benefits") {
        const pk = Object.keys(P.pockets || {}).find((k) => inList(P.pockets[k].mcc, tx.mcc));
        if (!pk) { no(`no pocket for MCC ${tx.mcc}`); continue; }
        key = `${tx.card}|${pk}|${day}`; cap = P.pockets[pk].dailyMax;
      } else if (card.prog === "expense") { if (inList(P.blockMcc, tx.mcc)) { no(`MCC ${tx.mcc} blocked`); continue; } }
      const cb = R.crossBorder || {};
      if (cb.on && tx.cc !== card.home && (!cb.mcc || !cb.mcc.length || inList(cb.mcc, tx.mcc)) && cents > Math.round((cb.overEur || 0) * 100)) { no(`cross-border rule (${tx.cc}, ${eur(cents)} over €${cb.overEur})`); continue; }
      if (P.perTxnMax != null && cents > Math.round(P.perTxnMax * 100)) { no(`${eur(cents)} over per-transaction €${P.perTxnMax}`); continue; }
      if (R.split && P.perTxnMax != null) {
        const recent = approved.filter((a) => a.card === tx.card && a.merchant === tx.merchant && ms(tx.t) - a.at <= R.split.windowMin * 60e3);
        const sum = recent.reduce((s, a) => s + a.cents, 0) + cents;
        if (recent.length && sum > Math.round(P.perTxnMax * 100)) { no(`split: ${eur(sum)} at this merchant within ${R.split.windowMin} min`); continue; }
      }
      if (key && cap != null) { const now = (spend[key] || 0) + cents; if (now > Math.round(cap * 100)) { no(`day ${day} would reach ${eur(now)}, over ${eur(Math.round(cap * 100))}`); continue; } }
      if (key) add(key, cents);
      approved.push({ card: tx.card, merchant: tx.merchant, at: ms(tx.t), cents });
      out[tx.id] = { decision: "approve", reason: key ? `day ${day} at ${eur(spend[key])} of ${eur(Math.round(cap * 100))}` : "within limits", cents, day, key };
    }
    return out;
  }
  function score(out) {
    const auths = STREAM.filter((x) => x.exp);
    const right = auths.filter((x) => out[x.id].decision === x.exp).length;
    const tags = {}; auths.forEach((x) => x.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (out[x.id].decision === x.exp) tags[t].ok++; }));
    return { right, n: auths.length, tags };
  }

  // ---- UI.
  const localTime = (tx) => { const tz = CARDS[tx.card].tz; const d = new Date(ms(tx.t) + tz * 3600e3); return `${d.getUTCDate()} Dec ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
  const amount = (tx) => (tx.cur === "EUR" ? "" : `${tx.cur} ${(tx.minor / Math.pow(10, EXP[tx.cur])).toLocaleString("en-GB", { minimumFractionDigits: EXP[tx.cur] })} = `) + eur(toEurCents(tx, base()));
  const pill = (d) => (d === "approve" ? '<span class="pill good">approve</span>' : d === "decline" ? '<span class="pill bad">decline</span>' : '<span class="pill info">reversal</span>');
  let edited = null;
  function getRules(name) { return name === "__edit" ? edited : VERSIONS[name]; }
  function render() {
    const bn = document.getElementById("enf-base").value, cn = document.getElementById("enf-cand").value;
    const B = getRules(bn), C = getRules(cn);
    if (!B || !C) { document.getElementById("enf-gate").innerHTML = '<p class="err">Replay the edited rules first.</p>'; return; }
    const ob = replay(B), oc = replay(C), sb = score(ob), sc = score(oc);
    const auths = STREAM.filter((x) => x.exp);
    const changed = auths.filter((x) => ob[x.id].decision !== oc[x.id].decision);
    const fixes = changed.filter((x) => oc[x.id].decision === x.exp), regs = changed.filter((x) => oc[x.id].decision !== x.exp);
    const wrongC = auths.filter((x) => oc[x.id].decision !== x.exp);
    const cname = cn === "__edit" ? "Edited rules" : cn, bname = bn === "__edit" ? "Edited rules" : bn;
    document.getElementById("enf-gate").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">${esc(cname)}: matches expected</div><div class="stat">${sc.right}/${sc.n}</div><div class="note">${esc(bname)}: ${sb.right}/${sb.n}</div></div>
      <div class="card"><div class="label">Decisions changed vs ${esc(bname)}</div><div class="stat">${changed.length}</div><div class="note">${fixes.length} now right · <b style="color:var(--bad)">${regs.length} now wrong</b></div></div>
      <div class="card"><div class="label">Release gate</div><div class="stat" style="color:${regs.length || wrongC.length ? "var(--bad)" : "var(--good)"}">${regs.length ? "Block" : wrongC.length ? "Review" : "Pass"}</div><div class="note">${regs.length ? `${regs.length} decision${regs.length > 1 ? "s" : ""} would change to the wrong answer: ${regs.map((x) => x.id).join(", ")}` : wrongC.length ? `No new errors, but ${wrongC.length} still wrong: ${wrongC.map((x) => x.id).join(", ")}` : "Every labelled decision matches."}</div></div></div>`;
    const vs = [["R-41 (live)", V1], ["R-42 (candidate)", V2], ["R-43 (candidate)", V3]].concat(edited ? [["Edited", edited]] : []).map(([n, R]) => [n, score(replay(R))]);
    const tagNames = Object.keys(sc.tags);
    document.getElementById("enf-mx").innerHTML = `<div class="label">Expected decisions met, by planted case type</div><div class="tablewrap"><table><tr><th>Case type</th>${vs.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>${tagNames.map((t) => `<tr><td>${esc(t)}</td>${vs.map(([, s]) => { const v = s.tags[t]; return `<td class="mono" style="background:${v.ok === v.n ? "var(--good-soft)" : "var(--bad-soft)"}">${v.ok}/${v.n}</td>`; }).join("")}</tr>`).join("")}<tr><th>All</th>${vs.map(([, s]) => `<th class="mono">${s.right}/${s.n}</th>`).join("")}</tr></table></div>`;
    const only = document.getElementById("enf-only").checked;
    const rows = STREAM.filter((x) => !only || (x.exp && (ob[x.id].decision !== oc[x.id].decision || oc[x.id].decision !== x.exp)));
    document.getElementById("enf-tab").innerHTML = `<table><tr><th>Id</th><th>Card · local time</th><th>Merchant · MCC</th><th>Amount</th><th>Expected</th><th>${esc(bname)}</th><th>${esc(cname)}</th></tr>${rows.map((x) => {
      const b = ob[x.id], c = oc[x.id]; const ch = x.exp && b.decision !== c.decision;
      const flag = !x.exp ? "" : ch ? (c.decision === x.exp ? ' <span class="pill good">fixed</span>' : ' <span class="pill bad">regression</span>') : c.decision !== x.exp ? ' <span class="pill warn">still wrong</span>' : "";
      return `<tr${ch ? ' style="background:#fffaf0"' : ""}><td class="mono">${x.id}${flag}</td><td class="small"><span class="mono">${x.card}</span> · ${localTime(x)} (UTC+${CARDS[x.card].tz})<div class="note">${esc(x.tags.join(", "))}</div></td><td class="small">${esc(x.merchant)} · <span class="mono">${x.mcc}</span> · ${x.cc}<div class="note">${esc(x.why)}</div></td><td class="mono small">${x.type === "reversal" ? "−" : ""}${esc(amount(x))}</td><td>${x.exp ? pill(x.exp) : pill("rev")}</td><td class="small">${x.exp ? pill(b.decision) : ""}<div class="note">${esc(b.reason)}</div></td><td class="small">${x.exp ? pill(c.decision) : ""}<div class="note">${esc(c.reason)}</div></td></tr>`;
    }).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const opts = (sel) => Object.keys(VERSIONS).map((n) => `<option${n === sel ? " selected" : ""}>${esc(n)}</option>`).join("") + `<option value="__edit">Edited rules (below)</option>`;
    document.getElementById("enf-base").innerHTML = opts("R-41 (live)");
    document.getElementById("enf-cand").innerHTML = opts("R-42 (candidate)");
    document.getElementById("enf-progs").innerHTML = `<div class="small">${Object.entries(CARDS).map(([id, c]) => `<div><span class="mono">${id}</span> · ${esc(PROGRAMMES[c.prog])} · ${esc(c.note)}, home ${c.home}, UTC+${c.tz} in December</div>`).join("")}<div class="note" style="margin-top:6px">Synthetic FX: €1 = SEK 11.00 = ¥160. Yen have 0 minor-unit digits (ISO 4217), euro and krona 2.</div></div>`;
    const ta = document.getElementById("enf-ta"); const R3 = JSON.parse(JSON.stringify(V3)); R3.name = "my edit"; ta.value = JSON.stringify(R3, null, 1);
    document.getElementById("enf-go").onclick = () => {
      const msg = document.getElementById("enf-msg");
      try { const R = JSON.parse(ta.value); if (!R.programmes || !R.programmes.fleet || !R.programmes.benefits || !R.programmes.expense) throw new Error("programmes.fleet, .benefits and .expense are required"); replay(R); edited = R; msg.textContent = ""; }
      catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      document.getElementById("enf-cand").value = "__edit"; render();
    };
    ["enf-base", "enf-cand", "enf-only"].forEach((id) => (document.getElementById(id).onchange = render));
    render();
  });
})();
