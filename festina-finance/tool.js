/* Advice engine regression tests (demo). A miniature pension advice engine (household budget, disposable amount,
   pension gap, an optimiser that splits extra contributions across adults within budget and scheme caps, and a risk
   profile), three configuration releases, synthetic household profiles with the outcome a specialist would expect,
   a diff that names the config change and the profile input behind every changed recommendation, and an independent
   rule checker. Households, schemes, caps and tax rate are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const kr = (v) => `${Math.round(v).toLocaleString("en").replace(/,/g, " ")} kr`;
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const TAX = 0.37, PAYOUT_YEARS = 20; // synthetic flat tax on gross income; pension paid as a 20-year annuity
  // Synthetic schemes with invented caps on extra (voluntary) contributions per year.
  const SCHEMES = { Brekka: { name: "Brekka labour-market scheme", cap: 60000 }, Tovra: { name: "Tovra bank pension plan", cap: 30000 }, Olvik: { name: "Olvik savings plan", cap: 45000 } };
  const flat = (v) => Array(12).fill(v);

  // Synthetic household profiles. incomes = last 12 months of gross income, oldest first. null = missing input.
  // expect = the outcome a pension specialist would sign off, per adult: action, risk, what limits the amount.
  const A = (name, age, retAge, incomes, savings, contribPct, scheme) => ({ name, age, retAge, incomes, savings, contribPct, scheme });
  const PROFILES = [
    { id: "H01", title: "Single, salaried, 38", tags: ["common"], children: 0, expenses: 17000,
      adults: [A("Member", 38, 67, flat(42000), 310000, 0.15, "Brekka")], expect: [["increase", "high", "gap"]] },
    { id: "H02", title: "Couple, different pension schemes", tags: ["couple", "edge"], children: 2, expenses: 31000,
      adults: [A("Member", 44, 67, flat(52000), 1450000, 0.18, "Brekka"), A("Partner", 41, 67, flat(38000), 120000, 0.05, "Tovra")], expect: [["increase", "high", "gap"], ["increase", "high", "cap"]],
      why: "Each partner's extra contribution has to respect the cap of their own scheme." },
    { id: "H03", title: "Freelancer, busy autumn", tags: ["irregular income", "edge"], children: 0, expenses: 12500,
      adults: [A("Member", 35, 67, [21000, 19000, 22000, 24000, 18000, 15000, 17000, 26000, 31000, 52000, 58000, 61000], 90000, 0.08, "Olvik")], expect: [["increase", "high", "budget"]],
      why: "Three strong months should not set the budget; affordability is judged on the 12-month average." },
    { id: "H04", title: "Member four years from retirement", tags: ["near retirement"], children: 0, expenses: 19000,
      adults: [A("Member", 63, 67, flat(47000), 2350000, 0.15, "Brekka")], expect: [["increase", "low", "cap"]] },
    { id: "H05", title: "Expenses not filled in", tags: ["missing input", "edge"], children: 1, expenses: null,
      adults: [A("Member", 47, 67, flat(45000), 520000, 0.15, "Brekka")], expect: [["needs input", "", ""]],
      why: "With no expenses the disposable amount is unknown, so the engine must ask, not advise." },
    { id: "H06", title: "Tight budget, two children", tags: ["common", "budget"], children: 2, expenses: 25000,
      adults: [A("Member", 36, 67, flat(39000), 140000, 0.12, "Brekka"), A("Partner", 34, 67, flat(29000), 60000, 0.10, "Brekka")], expect: [["increase", "high", "budget"], ["increase", "high", "gap"]],
      why: "The optimiser should fund the partner with the longer horizon first, then give the member what the budget still allows." },
    { id: "H07", title: "Well funded, no gap", tags: ["common"], children: 0, expenses: 22000,
      adults: [A("Member", 52, 67, flat(55000), 4200000, 0.17, "Brekka")], expect: [["hold", "medium", "none"]] },
    { id: "H08", title: "High earner, cap binds", tags: ["cap"], children: 0, expenses: 26000,
      adults: [A("Member", 46, 67, flat(95000), 900000, 0.12, "Olvik")], expect: [["increase", "high", "cap"]] },
    { id: "H09", title: "Spending above income", tags: ["budget", "edge"], children: 1, expenses: 34000,
      adults: [A("Member", 40, 67, flat(48000), 260000, 0.15, "Brekka")], expect: [["budget first", "high", "budget"]],
      why: "A negative disposable amount means no pension top-up should be advised." },
    { id: "H10", title: "Early retirement at 62, now 58", tags: ["near retirement", "edge"], children: 0, expenses: 20000,
      adults: [A("Member", 58, 62, flat(51000), 2900000, 0.16, "Brekka")], expect: [["increase", "low", "cap"]],
      why: "Four years from retirement, even though the member is under 60." },
    { id: "H11", title: "61, plans to work until 70", tags: ["near retirement"], children: 0, expenses: 21000,
      adults: [A("Member", 61, 70, flat(49000), 1700000, 0.15, "Brekka")], expect: [["increase", "medium", "cap"]] },
    { id: "H12", title: "Seasonal worker, quiet winter", tags: ["irregular income", "edge"], children: 0, expenses: 15500,
      adults: [A("Member", 33, 67, [41000, 44000, 46000, 47000, 45000, 43000, 42000, 39000, 36000, 18000, 16000, 15000], 70000, 0.10, "Tovra")], expect: [["increase", "high", "cap"]],
      why: "A quiet quarter should not switch off advice the yearly budget can carry." },
    { id: "H13", title: "Couple, partner's pension data missing", tags: ["couple", "missing input"], children: 0, expenses: 24000,
      adults: [A("Member", 50, 67, flat(46000), 980000, 0.15, "Brekka"), A("Partner", 49, 67, flat(41000), null, 0.12, "Olvik")], expect: [["needs input", "", ""], ["needs input", "", ""]],
      why: "One partner's savings are unknown, so the household plan cannot be optimised yet." },
  ];

  // Releases: engine configuration plus a change log. Only changes marked approved are expected to move advice.
  const BASE = { realReturn: 0.02, replacement: 0.7, incomeWindow: 12, bufferAdult: 5000, bufferChild: 2500, riskRule: "years<=5", capSource: "own", missingExpenses: "treat as 0" };
  const RELEASES = {
    "Release R1 (live)": { cfg: { ...BASE }, notes: {} },
    "Release R2 (candidate)": { cfg: { ...BASE, realReturn: 0.025, incomeWindow: 3, riskRule: "age>=60", capSource: "household", missingExpenses: "ask" },
      notes: { realReturn: ["approved", "New return assumption from the annual assumptions review"], missingExpenses: ["approved", "Fix: ask for expenses instead of assuming 0"], riskRule: ["approved", "Ticket: low risk for members within 5 years of retirement"], incomeWindow: ["not in notes", "Side effect of a budget-module refactor"], capSource: ["not in notes", "Side effect of the couples data-model change"] } },
    "Release R2.1 (patch)": { cfg: { ...BASE, realReturn: 0.025, riskRule: "age>=60", missingExpenses: "ask" },
      notes: { realReturn: ["approved", "New return assumption from the annual assumptions review"], missingExpenses: ["approved", "Fix: ask for expenses instead of assuming 0"], riskRule: ["approved", "Ticket: low risk for members within 5 years of retirement"] } },
  };

  // The engine. Returns household budget figures and, per adult, action, extra monthly contribution, risk and what limited it.
  function advise(P, cfg) {
    const r = cfg.realReturn, ann = r / (1 - Math.pow(1 + r, -PAYOUT_YEARS));
    const missing = P.adults.some((a) => a.savings == null || a.incomes == null) || (P.expenses == null && cfg.missingExpenses === "ask");
    const risk = (a) => { const yrs = a.retAge - a.age; if (cfg.riskRule === "age>=60" ? a.age >= 60 : yrs <= 5) return "low"; return yrs <= 15 ? "medium" : "high"; };
    if (missing) return { budget: null, adults: P.adults.map((a) => ({ name: a.name, action: "needs input", extra: 0, risk: "", limit: "" })) };
    const gross = P.adults.map((a) => mean(a.incomes.slice(-cfg.incomeWindow)));
    const net = gross.map((g) => g * (1 - TAX)); const exp = P.expenses == null ? 0 : P.expenses;
    const disposable = net.reduce((a, b) => a + b, 0) - exp; const buffer = cfg.bufferAdult * P.adults.length + cfg.bufferChild * P.children;
    let room = disposable - buffer;
    const rows = P.adults.map((a, i) => {
      const n = a.retAge - a.age, g = Math.pow(1 + r, n), fv = (g - 1) / r;
      const proj = (a.savings * g + 12 * a.contribPct * gross[i] * fv) * ann, target = cfg.replacement * 12 * gross[i];
      const gap = Math.max(0, target - proj), need = gap / (12 * fv * ann);
      const capScheme = cfg.capSource === "household" ? P.adults[0].scheme : a.scheme;
      return { i, a, fv, proj, target, gap, need, capM: SCHEMES[capScheme].cap / 12 };
    });
    // Optimiser: extra contributions close the most pension per krone where the horizon is longest, so fill those first.
    const out = P.adults.map((a) => ({ name: a.name, action: "hold", extra: 0, risk: risk(a), limit: "none" }));
    const order = rows.slice().sort((x, y) => y.fv - x.fv);
    for (const R of order) {
      const o = out[R.i];
      if (R.need < 50) { o.limit = room <= 0 ? "budget" : "none"; continue; }
      const byBudget = Math.max(0, room) / (1 - TAX); const x = Math.min(R.need, R.capM, byBudget);
      o.extra = Math.floor(x / 100) * 100; room -= o.extra * (1 - TAX);
      o.limit = x === R.need ? "gap" : x === R.capM ? "cap" : "budget";
      o.action = o.extra > 0 ? "increase" : disposable - buffer <= 0 ? "budget first" : "hold";
    }
    return { budget: { gross, net, expenses: exp, disposable, buffer }, adults: out, detail: rows.map((R) => ({ proj: R.proj, target: R.target, gap: R.gap, need: R.need })) };
  }

  // Independent rule checks. They use the specialist's definitions, not the release's configuration.
  function checkRules(P, res) {
    const v = [];
    const hasMissing = P.expenses == null || P.adults.some((a) => a.savings == null || a.incomes == null);
    if (hasMissing) { if (res.adults.some((o) => o.action !== "needs input")) v.push({ rule: "R4 Missing input", msg: "Advice given although a required input is missing" }); return v; }
    const net12 = P.adults.reduce((s, a) => s + mean(a.incomes) * (1 - TAX), 0);
    const room12 = net12 - P.expenses - (5000 * P.adults.length + 2500 * P.children);
    const cost = res.adults.reduce((s, o) => s + o.extra * (1 - TAX), 0);
    if (cost > Math.max(0, room12) + 1) v.push({ rule: "R1 Affordability", msg: `Extra contributions cost ${kr(cost)} a month after tax; the 12-month budget leaves ${kr(Math.max(0, room12))} above the buffer` });
    res.adults.forEach((o, i) => {
      const a = P.adults[i];
      if (o.extra * 12 > SCHEMES[a.scheme].cap) v.push({ who: a.name, rule: "R2 Scheme cap", msg: `${a.name}: ${kr(o.extra * 12)} a year exceeds the ${SCHEMES[a.scheme].name} cap of ${kr(SCHEMES[a.scheme].cap)}` });
      if (a.retAge - a.age <= 5 && o.risk !== "low") v.push({ who: a.name, rule: "R3 Near retirement", msg: `${a.name}: ${a.retAge - a.age} years to retirement but risk profile is ${o.risk}` });
    });
    return v;
  }

  const KEYS = ["action", "extra", "risk", "limit"];
  const sameField = (k, x, y) => (k === "extra" ? Math.abs(x - y) < 1 : x === y);
  // Inputs that may trigger a change: each is replaced by a plain value; if the two releases then agree, that input drove it.
  const TRIGGERS = [
    ["income pattern", (P) => ({ ...P, adults: P.adults.map((a) => ({ ...a, incomes: a.incomes && flat(mean(a.incomes)) })) }), (P) => P.adults.some((a) => a.incomes && Math.max(...a.incomes) - Math.min(...a.incomes) > 1)],
    ["years to retirement vs age", (P) => ({ ...P, adults: P.adults.map((a) => ({ ...a, age: 45, retAge: 67 })) }), (P) => P.adults.some((a) => (a.age >= 60) !== (a.retAge - a.age <= 5))],
    ["partner's scheme", (P) => ({ ...P, adults: P.adults.map((a) => ({ ...a, scheme: P.adults[0].scheme })) }), (P) => new Set(P.adults.map((a) => a.scheme)).size > 1],
    ["missing expenses", (P) => ({ ...P, expenses: 20000 }), (P) => P.expenses == null],
  ];

  // Regression diff between two releases, with the config change and the profile input behind each changed field.
  function diffRun(nameA, nameB) {
    const A1 = RELEASES[nameA], B1 = RELEASES[nameB];
    const changedKeys = Object.keys(BASE).filter((k) => A1.cfg[k] !== B1.cfg[k]);
    const changes = [];
    for (const P of PROFILES) {
      const ra = advise(P, A1.cfg), rb = advise(P, B1.cfg); const va = checkRules(P, ra);
      const fresh = checkRules(P, rb).filter((v) => !va.some((w) => w.rule === v.rule && w.msg === v.msg));
      ra.adults.forEach((oa, i) => KEYS.forEach((k) => {
        const ob = rb.adults[i]; if (sameField(k, oa[k], ob[k])) return;
        let drivers = changedKeys.filter((ck) => sameField(k, advise(P, { ...B1.cfg, [ck]: A1.cfg[ck] }).adults[i][k], oa[k]));
        if (!drivers.length) drivers = [changedKeys.join(" + ")];
        const trig = TRIGGERS.filter(([, fix, applies]) => applies(P) && (() => { const Q = fix(P); const x = advise(Q, A1.cfg).adults[i], y = advise(Q, B1.cfg).adults[i]; return sameField(k, x[k], y[k]); })()).map(([t]) => t);
        const approved = drivers.every((d) => (B1.notes[d] || A1.notes[d] || [])[0] === "approved");
        const breaks = fresh.some((v) => !v.who || v.who === oa.name);
        const ek = { action: 0, risk: 1, limit: 2 }[k]; const offExp = ek !== undefined && P.expect[i][ek] !== ob[k];
        const status = breaks ? "breaks a rule" : !approved ? "unexplained" : offExp ? "approved, off expected" : "approved";
        changes.push({ P, who: oa.name, k, from: oa[k], to: ob[k], drivers, trig, status });
      }));
    }
    const per = (rel) => PROFILES.map((P) => { const res = advise(P, rel.cfg); const viol = checkRules(P, res); const miss = res.adults.map((o, i) => { const e = P.expect[i]; return [["action", e[0]], ["risk", e[1]], ["limit", e[2]]].filter(([k, v]) => o[k] !== v).map(([k, v]) => ({ who: o.name, k, want: v, got: o[k] })); }).flat(); return { P, res, viol, miss }; });
    return { changedKeys, changes, a: per(A1), b: per(B1) };
  }

  const $ = (id) => document.getElementById(id);
  const fmt = (k, v) => (k === "extra" ? `${kr(v)}/mo` : v === "" ? "(none)" : v);
  function render() {
    const nA = $("ff-a").value, nB = $("ff-b").value; const D = diffRun(nA, nB);
    const changedProfiles = new Set(D.changes.map((c) => c.P.id)).size;
    const unexpl = D.changes.filter((c) => c.status === "unexplained" || c.status === "breaks a rule");
    const vB = D.b.flatMap((x) => x.viol.map((v) => ({ P: x.P, ...v }))), vA = D.a.reduce((s, x) => s + x.viol.length, 0);
    const mB = D.b.reduce((s, x) => s + (x.miss.length ? 1 : 0), 0), mA = D.a.reduce((s, x) => s + (x.miss.length ? 1 : 0), 0);
    const cfgRow = (k) => { const n = RELEASES[nB].notes[k] || RELEASES[nA].notes[k]; return `<tr><td class="mono">${k}</td><td class="mono">${esc(RELEASES[nA].cfg[k])}</td><td class="mono">${esc(RELEASES[nB].cfg[k])}</td><td>${n ? `<span class="pill ${n[0] === "approved" ? "good" : "bad"}">${n[0]}</span> <span class="small">${esc(n[1])}</span>` : '<span class="note">no note</span>'}</td></tr>`; };
    $("ff-out").innerHTML = `
      <div class="grid3" style="margin-top:6px">
        <div class="card"><div class="label">Recommendations changed</div><div class="stat">${D.changes.length} <small>in ${changedProfiles}/${PROFILES.length} households</small></div><div class="note">${D.changes.filter((c) => c.status === "approved").length} approved and as expected · ${D.changes.filter((c) => c.status === "approved, off expected").length} approved but off the expected outcome · <b style="color:${unexpl.length ? "var(--bad)" : "var(--good)"}">${unexpl.length} unexplained or breaking a rule</b></div></div>
        <div class="card"><div class="label">Rule breaks in ${esc(nB)}</div><div class="stat" style="color:${vB.length ? "var(--bad)" : "var(--good)"}">${vB.length}</div><div class="note">${vA} in ${esc(nA)}.</div></div>
        <div class="card"><div class="label">Households off the specialist's expected outcome</div><div class="stat">${mB}/${PROFILES.length}</div><div class="note">${mA}/${PROFILES.length} in ${esc(nA)}.</div></div>
      </div>
      <div class="card" style="margin-top:14px"><div class="label">Configuration changes</div>${D.changedKeys.length ? `<div class="tablewrap" style="border:0"><table><tr><th>Setting</th><th>${esc(nA)}</th><th>${esc(nB)}</th><th>Change note</th></tr>${D.changedKeys.map(cfgRow).join("")}</table></div>` : '<div class="note">Same configuration.</div>'}</div>
      <div class="card" style="margin-top:14px"><div class="label">Every changed recommendation, with what drove it</div><div class="tablewrap" style="border:0"><table><tr><th>Household</th><th>Adult</th><th>Field</th><th>Before</th><th>After</th><th>Config change</th><th>Triggering input</th><th></th></tr>
      ${D.changes.map((c) => `<tr><td><b>${c.P.id}</b> <span class="small">${esc(c.P.title)}</span></td><td class="small">${esc(c.who)}</td><td class="mono small">${c.k}</td><td class="mono small">${esc(fmt(c.k, c.from))}</td><td class="mono small">${esc(fmt(c.k, c.to))}</td><td class="mono small">${c.drivers.map(esc).join(", ")}</td><td class="small">${c.trig.length ? c.trig.map(esc).join(", ") : '<span class="note">applies to all</span>'}</td><td><span class="pill ${c.status === "approved" ? "good" : c.status === "approved, off expected" ? "warn" : "bad"}">${c.status}</span></td></tr>`).join("") || '<tr><td colspan="8" class="note">No recommendation changed.</td></tr>'}</table></div></div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Product and regulatory rule breaks: ${esc(nB)}</div>${vB.length ? vB.map((v) => `<div class="small" style="margin:6px 0"><span class="pill bad">${esc(v.rule)}</span> <b>${v.P.id}</b> ${esc(v.msg)}</div>`).join("") : '<span class="pill good">none</span>'}
          <div class="note small" style="margin-top:8px">R1 affordability on the 12-month average income after a ${kr(5000)} per adult and ${kr(2500)} per child buffer · R2 each adult's own scheme cap · R3 low risk within 5 years of retirement · R4 no advice with missing inputs.</div></div>
        <div class="card"><div class="label">Against the specialist's expected outcome: ${esc(nB)}</div>${D.b.filter((x) => x.miss.length).map((x) => `<div class="small" style="margin:6px 0"><b>${x.P.id}</b> ${x.miss.map((m) => `${esc(m.who)} ${m.k}: expected <span class="diff-add">${esc(m.want || "(none)")}</span> got <span class="diff-del">${esc(m.got || "(none)")}</span>`).join("; ")}</div>`).join("") || '<span class="pill good">all match</span>'}</div>
      </div>`;
    renderProfile(D);
  }
  function renderProfile(D) {
    const P = PROFILES[+$("ff-p").value]; const nA = $("ff-a").value, nB = $("ff-b").value;
    const side = (name) => { const r = advise(P, RELEASES[name].cfg); const b = r.budget; return `<div class="card"><div class="label">${esc(name)}</div>${b ? `<div class="small">Gross used ${b.gross.map(kr).join(" + ")} · net ${kr(b.net.reduce((x, y) => x + y, 0))} · expenses ${kr(b.expenses)}<br>Disposable amount <b>${kr(b.disposable)}</b> · buffer ${kr(b.buffer)}</div>` : '<div class="small note">No budget: inputs missing.</div>'}
      ${r.adults.map((o, i) => `<div class="small" style="margin-top:8px"><b>${esc(o.name)}</b> · <span class="pill ${o.action === "increase" ? "info" : o.action === "hold" ? "good" : "warn"}">${esc(o.action)}</span> ${o.extra ? `${kr(o.extra)}/mo extra` : ""} ${o.risk ? `· risk ${esc(o.risk)}` : ""} ${o.limit ? `· limited by ${esc(o.limit)}` : ""}${r.detail ? `<div class="note">projected ${kr(r.detail[i].proj)}/yr vs target ${kr(r.detail[i].target)}/yr</div>` : ""}</div>`).join("")}</div>`; };
    $("ff-prof").innerHTML = `<div class="case"><div class="meta">${P.id} · ${P.tags.map(esc).join(" · ")}</div><b>${esc(P.title)}</b> · ${P.children} child${P.children === 1 ? "" : "ren"} · expenses ${P.expenses == null ? '<span class="pill warn">missing</span>' : kr(P.expenses) + "/mo"}
      ${P.adults.map((a, i) => `<div class="small">${esc(a.name)}: age ${a.age}, retires at ${a.retAge}, ${esc(SCHEMES[a.scheme].name)} (cap ${kr(SCHEMES[a.scheme].cap)}/yr), contributions ${Math.round(a.contribPct * 100)}% of gross, savings ${a.savings == null ? '<span class="pill warn">missing</span>' : kr(a.savings)}, gross income last 12 months <span class="mono">${a.incomes.map((v) => Math.round(v / 1000) + "k").join(" ")}</span> · expected: <b>${P.expect[i].filter(Boolean).join(", ")}</b></div>`).join("")}
      ${P.why ? `<div class="note small" style="margin-top:4px">Why this profile exists: ${esc(P.why)}</div>` : ""}</div><div class="grid2">${side(nA)}${side(nB)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(RELEASES);
    $("ff-a").innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join(""); $("ff-b").innerHTML = $("ff-a").innerHTML;
    $("ff-a").value = names[0]; $("ff-b").value = names[1];
    $("ff-p").innerHTML = PROFILES.map((P, i) => `<option value="${i}">${P.id} · ${esc(P.title)}</option>`).join("");
    ["ff-a", "ff-b"].forEach((id) => ($(id).oninput = render)); $("ff-p").oninput = () => render();
    render();
  });
})();
