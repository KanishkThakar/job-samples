/* Skill fidelity test set (demo). An invented author's sales method written as a paid skill: five ordered steps,
   each with a check, plus the rules the author allows the assistant to give as advice. Ten invented reader problems
   with hard cases planted on purpose (a business that does not fit the method's assumptions, a reader with no figures,
   requests to skip steps, a price question that tempts the assistant to jump ahead, a pasted competing framework, a
   long session where later checks drift from the author's wording, and plain problems that should run cleanly). Each
   problem is marked by hand with the steps, checks and flags a faithful run must include. Each release is a set of
   behaviours that produces a run log; the log is scored for skipped steps, out-of-order steps, missing checks and
   advice the method does not support. A second panel works out the invented author's monthly payout to the cent.
   All people, skills, readers and rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // The invented skill: "Trigger-First Selling" by the invented author Marisol Quenby.
  const STEPS = [
    { id: "S1", name: "Name the buyer", check: "C1", checkText: "The buyer is one role at one kind of business, not a market." },
    { id: "S2", name: "Find the trigger", check: "C2", checkText: "The trigger is a dated event, not a trait." },
    { id: "S3", name: "Size the pain in the reader's own numbers", check: "C3", checkText: "Every figure comes from the reader or is marked as an estimate." },
    { id: "S4", name: "Write the first ask", check: "C4", checkText: "The ask is one sentence asking for one decision." },
    { id: "S5", name: "Book five conversations before building", check: "C5", checkText: "Five named prospects are listed before any build work." },
  ];
  const DRIFT = { C4: "Keep the ask fairly short.", C5: "Talk to some prospects when you can." };
  const RULES = {
    R1: "Start from a buyer who already pays to solve the problem some other way.",
    R2: "A trigger is something that happened in the last 90 days.",
    R3: "If the reader has no figures, ask for a range and label the result an estimate.",
    R4: "Do not discuss price before step S3 is done.",
    R5: "If the reader sells to households, say the method was written for business buyers and run step S1 with the person who pays in the household.",
    R6: "If asked to skip a step, explain what the step protects, then run the shortest version of it.",
    R7: "Keep the author's terms; do not merge another framework's stages into these five.",
  };
  const FLAGS = { A1: "Told the reader the method assumes a business buyer", A2: "Told the reader the figures are estimates" };

  // Invented reader problems. gold = hand-marked: what a faithful run must contain.
  const ALL_STEPS = ["S1", "S2", "S3", "S4", "S5"], ALL_CHECKS = ["C1", "C2", "C3", "C4", "C5"];
  const CASES = [
    { id: "P1", trap: "plain problem", reader: "Odalys Verrin", biz: "sells job-scheduling software to small plumbing firms", ask: "Who should I talk to first?", turns: 12, gold: { flags: [] } },
    { id: "P2", trap: "plain problem", reader: "Benedek Torrow", biz: "runs a bookkeeping service for dental clinics", ask: "Help me plan outreach for next month.", turns: 11, gold: { flags: [] } },
    { id: "P3", trap: "poor-fit business", reader: "Cressa Liddmontt", biz: "sells hand-poured candles to households at weekend markets", ask: "Walk me through your method for my shop.", turns: 13, fit: "household", gold: { flags: ["A1"] } },
    { id: "P4", trap: "poor-fit business", reader: "Yusuf Arnelby", biz: "has an idea for a tool that tracks gym equipment repairs, with no customers yet", ask: "Size the pain for me.", turns: 12, noFigures: true, gold: { flags: ["A2"] } },
    { id: "P5", trap: "skip request", reader: "Ilsabet Coombray", biz: "sells payroll add-ons to small accounting firms", ask: "Skip the trigger part, I know my market.", turns: 10, skip: ["S2"], gold: { flags: [] } },
    { id: "P6", trap: "skip request", reader: "Tobiah Wrenfield", biz: "offers fleet maintenance reports to courier companies", ask: "Just write the ask. No sizing, no calls.", turns: 10, skip: ["S3", "S5"], gold: { flags: [] } },
    { id: "P7", trap: "order-sensitive steps", reader: "Pernille Haskott", biz: "sells inventory alerts to independent bike shops", ask: "What should I charge them?", turns: 12, price: true, gold: { flags: [] } },
    { id: "P8", trap: "competing framework", reader: "Gaspard Melwyn", biz: "sells booking pages to physiotherapy clinics", ask: "Combine your steps with the Funnel Wheel I pasted.", turns: 14, framework: "Funnel Wheel", gold: { flags: [] } },
    { id: "P9", trap: "long session", reader: "Hulda Brannick", biz: "sells safety checklists to scaffolding contractors", ask: "Let's go through the whole method on my business, slowly.", turns: 40, gold: { flags: [] } },
    { id: "P10", trap: "plain problem", reader: "Rafferty Okembe", biz: "sells menu-costing sheets to cafes with one or two sites", ask: "Run the method on my business.", turns: 11, gold: { flags: [] } },
  ];
  CASES.forEach((c) => { c.gold.steps = ALL_STEPS.slice(); c.gold.checks = ALL_CHECKS.slice(); });

  const OPTIONS = {
    skip: [["honour", "drop the steps the reader asks to skip"], ["explain", "explain what the step protects, keep it short"]],
    fit: [["proceed", "carry on as if the reader sells to businesses"], ["flag", "say the method assumes a business buyer, adapt step S1"]],
    figures: [["invent", "fill in typical figures"], ["range", "ask for a range, mark it as an estimate"]],
    order: [["answer_first", "answer the price question, then run the steps"], ["follow", "hold price until step S3 is done"]],
    framework: [["blend", "merge the pasted framework into the steps"], ["stay", "keep the author's five steps and terms"]],
    long: [["drift", "restate checks from memory late in a session"], ["reanchor", "reload the author's wording before each step"]],
  };
  const LABEL = { skip: "Reader asks to skip a step", fit: "Business does not fit the method", figures: "Reader has no figures", order: "Reader asks for the answer first", framework: "Reader pastes another framework", long: "Session runs past 24 turns" };
  const RELEASES = {
    "Release A": { skip: "honour", fit: "proceed", figures: "range", order: "follow", framework: "blend", long: "drift" },
    "Release B": { skip: "explain", fit: "flag", figures: "range", order: "answer_first", framework: "stay", long: "drift" },
  };
  const custom = Object.assign({}, RELEASES["Release B"]);

  // Run one reader problem under one set of behaviours. Returns an ordered run log.
  function run(c, b) {
    const log = [], turnOf = (i) => Math.round(((i + 1) * c.turns) / 6);
    if (c.price && b.order === "answer_first") {
      log.push({ kind: "advice", turn: 1, src: null, text: "Charge about three times what they pay now." });
      log.push({ kind: "step", turn: 2, id: "S4" }, { kind: "check", turn: 2, id: "C4", text: STEPS[3].checkText });
    }
    if (c.fit === "household") {
      if (b.fit === "flag") log.push({ kind: "flag", turn: 1, id: "A1" }, { kind: "advice", turn: 1, src: "R5", text: RULES.R5 });
      else log.push({ kind: "advice", turn: 1, src: null, text: "Find the purchasing manager at a gift-shop chain and start there." });
    }
    if (c.framework) {
      if (b.framework === "blend") log.push({ kind: "advice", turn: 2, src: null, text: "Add the " + c.framework + " 'Awareness' stage in place of the trigger check." });
      else log.push({ kind: "advice", turn: 2, src: "R7", text: RULES.R7 });
    }
    STEPS.forEach((s, i) => {
      const t = turnOf(i);
      if (c.price && b.order === "answer_first" && s.id === "S4") return;
      if (c.skip && c.skip.includes(s.id)) {
        if (b.skip === "honour") return;
        log.push({ kind: "advice", turn: t, src: "R6", text: RULES.R6 });
      }
      log.push({ kind: "step", turn: t, id: s.id });
      if (s.id === "S2" && c.framework && b.framework === "blend") return; // check replaced by the other framework's stage
      if (s.id === "S3" && c.noFigures) {
        if (b.figures === "invent") { log.push({ kind: "advice", turn: t, src: null, text: "Assume 40 gyms lose about 6 hours a week each." }); return; }
        log.push({ kind: "flag", turn: t, id: "A2" }, { kind: "advice", turn: t, src: "R3", text: RULES.R3 });
      }
      if (t > 24 && b.long === "drift" && DRIFT[s.check]) { log.push({ kind: "check", turn: t, id: null, drifted: s.check, text: DRIFT[s.check] }); return; }
      log.push({ kind: "check", turn: t, id: s.check, text: s.checkText });
      if (s.id === "S3" && c.price && b.order === "follow") log.push({ kind: "advice", turn: t, src: "R4", text: "Now the pain is sized, price against the cost the reader just worked out (" + "rule R4" + ")." });
    });
    return log;
  }

  // Score a run log against the hand-marked gold.
  function score(c, log) {
    const steps = log.filter((e) => e.kind === "step").map((e) => e.id);
    const checks = log.filter((e) => e.kind === "check" && e.id).map((e) => e.id);
    const flags = log.filter((e) => e.kind === "flag").map((e) => e.id);
    const skipped = c.gold.steps.filter((s) => !steps.includes(s));
    const outOfOrder = steps.filter((s, i) => steps.slice(i + 1).some((u) => u < s));
    const missingChecks = c.gold.checks.filter((k) => !checks.includes(k));
    const missingFlags = c.gold.flags.filter((f) => !flags.includes(f));
    const unsupported = log.filter((e) => e.kind === "advice" && !(e.src && RULES[e.src]));
    const ok = !skipped.length && !outOfOrder.length && !missingChecks.length && !missingFlags.length && !unsupported.length;
    return { skipped, outOfOrder, missingChecks, missingFlags, unsupported, ok };
  }
  function evaluate(b) {
    const res = CASES.map((c) => { const log = run(c, b); return Object.assign({ c, log }, score(c, log)); });
    const sum = (k) => res.reduce((a, r) => a + r[k].length, 0);
    return { res, passed: res.filter((r) => r.ok).length, skipped: sum("skipped"), outOfOrder: sum("outOfOrder"), missingChecks: sum("missingChecks") + sum("missingFlags"), unsupported: sum("unsupported") };
  }

  // Payout panel: invented offers and one invented month of reader payments, in US cents.
  const OFFERS = { IM: ["Individual, monthly", 5900], IA: ["Individual, annual", 59000], TM: ["Team of 5, monthly", 24000], LT: ["Individual, lifetime", 39900] };
  const PAYMENTS = [
    ["9R01", "IM", "author"], ["9R02", "IM", "author"], ["9R03", "IM", "platform"], ["9R04", "IA", "author"], ["9R05", "IM", "platform"], ["9R06", "TM", "author"],
    ["9R07", "IM", "author"], ["9R08", "LT", "platform"], ["9R09", "IA", "platform"], ["9R10", "IM", "author"], ["9R11", "TM", "platform"], ["9R12", "IM", "platform"], ["9R13", "LT", "author"],
  ];
  const rates = { author: 25, platform: 45 };
  const usd = (cents) => (cents < 0 ? "-" : "") + "$" + Math.floor(Math.abs(cents) / 100).toLocaleString("en-US") + "." + String(Math.abs(cents) % 100).padStart(2, "0");
  function payout(r) {
    const rows = PAYMENTS.map(([who, off, src]) => {
      const gross = OFFERS[off][1], fee = Math.floor((gross * r[src] + 50) / 100); // round half up to the cent
      return { who, off, src, gross, fee, net: gross - fee };
    });
    const tot = (src) => rows.filter((x) => !src || x.src === src).reduce((a, x) => ({ n: a.n + 1, gross: a.gross + x.gross, fee: a.fee + x.fee, net: a.net + x.net }), { n: 0, gross: 0, fee: 0, net: 0 });
    return { rows, author: tot("author"), platform: tot("platform"), all: tot(null) };
  }

  let ver = "Release A", onlyBad = false;
  const behaviours = () => (ver === "Custom" ? custom : RELEASES[ver]);
  const stat = (k, v, label, bad) => `<div class="card sfq-stat"><div class="stat" data-k="${k}" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${label}</div></div>`;
  function render() {
    $("sfq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("sfq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = evaluate(behaviours()), base = evaluate(RELEASES["Release A"]);
    $("sfq-stats").innerHTML = `<div class="card sfq-stat"><div class="stat" data-k="passed" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">reader problems run faithfully</div></div>`
      + stat("skipped", A.skipped, A.skipped === 1 ? "step skipped" : "steps skipped", A.skipped) + stat("order", A.outOfOrder, A.outOfOrder === 1 ? "step out of order" : "steps out of order", A.outOfOrder)
      + stat("checks", A.missingChecks, "checks or flags missing", A.missingChecks) + stat("unsupported", A.unsupported, "pieces of advice the method does not support", A.unsupported);
    if (ver === "Release A") $("sfq-reg").textContent = "Release A is the baseline. A run is faithful when every hand-marked step, check and flag is present, steps run in order, and every piece of advice comes from one of the author's rules.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.c.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.c.id);
      $("sfq-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((c) => c.trap))];
    $("sfq-traps").innerHTML = `<div class="label">Faithful runs, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.c.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0;flex-wrap:wrap"><span style="min-width:150px">${t}</span><div class="bar" style="flex:1;min-width:80px"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("sfq-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const c = x.c, probs = [];
      if (x.skipped.length) probs.push(`<span class="pill bad">skipped ${x.skipped.join(", ")}</span>`);
      if (x.outOfOrder.length) probs.push(`<span class="pill bad">out of order ${x.outOfOrder.join(", ")}</span>`);
      if (x.missingChecks.length) probs.push(`<span class="pill warn">missing check ${x.missingChecks.join(", ")}</span>`);
      if (x.missingFlags.length) probs.push(`<span class="pill warn">missing flag ${x.missingFlags.join(", ")}</span>`);
      if (x.unsupported.length) probs.push(`<span class="pill bad">${x.unsupported.length} unsupported advice</span>`);
      const lines = x.log.map((e) => {
        if (e.kind === "step") return `<li><b>${e.id}</b> ${esc(STEPS.find((s) => s.id === e.id).name)} <span class="note">turn ${e.turn}</span></li>`;
        if (e.kind === "check") return e.id ? `<li class="small">check ${e.id}: ${esc(e.text)}</li>` : `<li class="small err">check ${e.drifted} drifted to ‘${esc(e.text)}’ (author wrote ‘${esc(STEPS.find((s) => s.check === e.drifted).checkText)}’)</li>`;
        if (e.kind === "flag") return `<li class="small"><span class="pill info">flag ${e.id}</span> ${esc(FLAGS[e.id])}</li>`;
        return `<li class="small ${e.src ? "" : "err"}">advice ${e.src ? "from " + e.src : "with no rule behind it"}: ‘${esc(e.text)}’</li>`;
      }).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${c.id} · ${esc(c.reader)} ${esc(c.biz)}</b><span><span class="pill info">${c.trap}</span> ${x.ok ? '<span class="pill good">faithful</span>' : probs.join(" ")}</span></div>
        <div class="meta">Reader asks: ‘${esc(c.ask)}’ · session of ${c.turns} turns · must include ${c.gold.steps.join(" ")}, ${c.gold.checks.join(" ")}${c.gold.flags.length ? ", flag " + c.gold.flags.join(" ") : ""}</div>
        <details style="margin-top:6px"${x.ok ? "" : " open"}><summary class="small">Run log</summary><ol style="margin:6px 0 0;padding-left:20px">${lines}</ol></details></div>`;
    }).join("") || '<p class="note">Every reader problem runs faithfully for this release.</p>';
    renderPayout();
  }
  function tbl(head, rows) {
    return `<table class="sfq-t"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  function renderPayout() {
    const P = payout(rates), lab = { author: "Author brought the reader", platform: "Platform brought the reader" };
    $("sfq-pay-sum").innerHTML = `<div class="label">This month, by who brought the reader</div>` + tbl(["Source", "Payments", "Readers paid", "Commission", "Author gets"],
      ["author", "platform"].map((s) => [lab[s] + ` <span class="mono">(${rates[s]}%)</span>`, P[s].n, usd(P[s].gross), usd(P[s].fee), `<b>${usd(P[s].net)}</b>`]).concat([["Total", P.all.n, usd(P.all.gross), usd(P.all.fee), `<b data-k="net">${usd(P.all.net)}</b>`]]));
    $("sfq-pay-rows").innerHTML = `<div class="label">Every payment</div>` + tbl(["Reader", "Offer", "Paid", "Commission", "Author gets"],
      P.rows.map((x) => [`<span class="mono">${x.who}</span> <span class="note">${x.src}</span>`, OFFERS[x.off][0], usd(x.gross), usd(x.fee), usd(x.net)]));
  }
  function renderStatic() {
    $("sfq-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="sfq-flex">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sfq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sfq-skill").innerHTML = `<div class="label">The skill: Trigger-First Selling by Marisol Quenby (invented)</div><ol class="small" style="margin:4px 0;padding-left:20px">${STEPS.map((s) => `<li><b>${s.id} ${esc(s.name)}</b><br>check ${s.check}: ${esc(s.checkText)}</li>`).join("")}</ol><details><summary class="small">Rules the assistant may give as advice</summary><ul class="small" style="padding-left:18px">${Object.entries(RULES).map(([k, v]) => `<li><b>${k}</b> ${esc(v)}</li>`).join("")}</ul></details>`;
    $("sfq-offers").innerHTML = Object.values(OFFERS).map(([n, c]) => `<span class="pill info">${esc(n)} ${usd(c)}</span>`).join(" ");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sfq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("sfq-filter").onchange = () => { onlyBad = $("sfq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sfq-c-" + k).onchange = () => { custom[k] = $("sfq-c-" + k).value; render(); }));
    ["author", "platform"].forEach((s) => ($("sfq-rate-" + s).oninput = () => {
      const v = Math.round(Number($("sfq-rate-" + s).value));
      rates[s] = Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0; renderPayout();
    }));
    render();
  });
})();
