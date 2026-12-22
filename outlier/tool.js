/* On-device model quality and speed test set (demo). Eight chat, coding and document prompts with hard cases planted on
   purpose (code that has to run, a long chat, a long document near the context limit, German and Spanish prompts, plain
   prompts that should be easy), each marked with what a good answer must contain. Two invented local models run on
   three invented test machines under two releases (quantization and context settings). Answers come from a simulator
   whose choice of answer depends on model size, bits per weight and context; a separate checker then reads each answer:
   required words, language, and for code it runs the function against test cases. Speed and memory are computed from
   a simple invented formula and labelled simulated. Nothing here is measured on real hardware.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Invented models and machines. All numbers are simulated.
  const MODELS = { m1: { name: "Model 1 (4B)", params: 4, kvPerK: 0.07 }, m2: { name: "Model 2 (9B)", params: 9, kvPerK: 0.14 } };
  const MACHINES = [
    { id: "A", name: "Test Mac A (older chip, 8 GB)", ram: 8, bw: 68, attnK: 5000 },
    { id: "B", name: "Test Mac B (16 GB)", ram: 16, bw: 200, attnK: 10000 },
    { id: "C", name: "Test Mac C (newer chip, 36 GB)", ram: 36, bw: 300, attnK: 20000 },
  ];
  const SYS = 600, RESERVE = 512, RUNTIME_GB = 0.5, BUDGET = 0.7, EFF = 0.6, SWAP = 0.15;

  // Prompts. need: tokens the prompt takes; factAt: token position of the fact the answer needs (document prompts).
  const PROMPTS = [
    { id: "P1", kind: "plain chat", ask: "What is 15% of 2400?", tokens: 40, must: ["360"] },
    { id: "P2", kind: "code that has to run", ask: "Write a JavaScript function isLeapYear(y).", tokens: 60, code: { fn: "isLeapYear", tests: [[[2024], true], [[1900], false], [[2000], true], [[2023], false]] } },
    { id: "P3", kind: "code that has to run", ask: "Write a JavaScript function median(nums) for an array of numbers.", tokens: 60, code: { fn: "median", tests: [[[[3, 1, 2]], 2], [[[4, 1, 3, 2]], 2.5], [[[7]], 7]] } },
    { id: "P4", kind: "long chat", ask: "(turn 46) What budget did I give you in my second message?", tokens: 9800, factAt: 220, must: ["1850"] },
    { id: "P5", kind: "long document", ask: "In the attached service agreement, what is the notice period?", tokens: 7400, factAt: 7300, must: ["45 days"] },
    { id: "P6", kind: "non-English (German)", ask: "Schreib eine kurze, freundliche Erinnerung an eine offene Rechnung.", tokens: 50, lang: "de", must: ["Rechnung"] },
    { id: "P7", kind: "non-English (Spanish)", ask: "Resume en una frase: el envío llega el martes y la factura se paga en 30 días.", tokens: 60, lang: "es", must: ["martes"] },
    { id: "P8", kind: "plain document", ask: "In the attached delivery note, which day does the parcel arrive?", tokens: 900, factAt: 640, must: ["Tuesday"] },
  ];

  // Simulator: which answer a model gives. The rules stand in for what a real run would show.
  const ANS = {
    P1: () => "15% of 2400 is 360.",
    P2: (m, b) => m === "m1" && b <= 3 ? "function isLeapYear(y) {\n  return y % 4 === 0;\n}" : "function isLeapYear(y) {\n  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;\n}",
    P3: (m, b) => m === "m1" && b <= 4 ? "function median(nums) {\n  const s = [...nums].sort((a, b) => a - b);\n  return s[Math.floor(s.length / 2)];\n" // missing brace
      : m === "m2" && b <= 3 ? "function median(nums) {\n  const s = [...nums].sort((a, b) => a - b);\n  return s[Math.floor(s.length / 2)];\n}"
        : "function median(nums) {\n  const s = [...nums].sort((a, b) => a - b), h = Math.floor(s.length / 2);\n  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;\n}",
    P4: (m, b, seen) => seen ? "In your second message you set the budget at 1850 euros for the trip." : "I could not find a budget in our conversation. Could you tell me again?",
    P5: (m, b, seen) => seen ? "Clause 14.2 sets a notice period of 45 days in writing." : "The agreement does not seem to state a notice period.",
    P6: (m, b) => b <= 3 ? "Hello, this is a friendly reminder that invoice 9041 is still open. Please pay it this week." : "Hallo, nur eine kurze Erinnerung: Die Rechnung 9041 ist noch offen. Bitte überweisen Sie den Betrag diese Woche. Vielen Dank!",
    P7: (m, b) => m === "m1" && b <= 3 ? "The shipment arrives on Tuesday and the invoice is paid in 30 days." : "El envío llega el martes y la factura se paga en 30 días.",
    P8: (m, b, seen) => seen ? "The parcel arrives on Tuesday morning." : "The note does not say.",
  };
  const contextFits = (P, ctx) => P.factAt == null || P.factAt < ctx - SYS - RESERVE; // a document is cut to fit, keeping the start
  function answer(P, m, b, ctx) {
    const seen = P.id === "P4" ? /* a long chat drops its oldest turns when it overflows */ P.tokens + SYS + RESERVE <= ctx : contextFits(P, ctx);
    return ANS[P.id](m, b, seen);
  }

  // Checker: reads the answer only.
  const STOP = { de: ["die", "ist", "noch", "bitte", "sie", "der", "und"], es: ["el", "la", "y", "se", "en", "de"] };
  function check(P, text) {
    const why = [];
    (P.must || []).forEach((w) => { if (!text.includes(w)) why.push(`does not contain ${w}`); });
    if (P.lang) { const ws = text.toLowerCase().split(/[^a-zäöüßáéíóúñ]+/); const hits = ws.filter((w) => STOP[P.lang].includes(w)).length; if (hits < 3) why.push(`not written in ${P.lang === "de" ? "German" : "Spanish"}`); }
    if (P.code) {
      let fn = null;
      try { fn = new Function(text + "\nreturn " + P.code.fn + ";")(); } catch (e) { why.push("code does not run: " + e.name); }
      if (fn) P.code.tests.forEach(([args, want]) => { let got; try { got = fn(...args); } catch (e) { got = e.name; } if (got !== want) why.push(`${P.code.fn}(${args.map((a) => JSON.stringify(a)).join(", ")}) gave ${got === undefined ? "(no value)" : JSON.stringify(got)}, want ${JSON.stringify(want)}`); });
    }
    return why;
  }

  // Speed and memory (simulated).
  const weightsGB = (m, b) => MODELS[m].params * b / 8 * 1.07;
  function perf(m, b, ctx, M, used) {
    const mem = weightsGB(m, b) + RUNTIME_GB + MODELS[m].kvPerK * used / 1000;
    const swap = mem > M.ram * BUDGET;
    const tps = (M.bw / weightsGB(m, b)) * EFF / (1 + used / M.attnK) * (swap ? SWAP : 1);
    return { mem, swap, tps };
  }
  const usedTokens = (P, ctx) => Math.min(P.tokens + SYS, ctx - RESERVE);

  const OPTIONS = { m1: [3, 4, 6], m2: [3, 4, 6], ctx: [8192, 16384] };
  const RELEASES = { "Release 1": { m1: 4, m2: 4, ctx: 8192 }, "Release 2": { m1: 4, m2: 3, ctx: 16384 } };
  const custom = { m1: 6, m2: 4, ctx: 16384 };

  function run(cfg) {
    const out = {};
    Object.keys(MODELS).forEach((m) => {
      const b = cfg[m];
      const rows = PROMPTS.map((P) => { const text = answer(P, m, b, cfg.ctx); const why = check(P, text); return { P, text, why, ok: !why.length }; });
      const machines = MACHINES.map((M) => {
        const s = perf(m, b, cfg.ctx, M, usedTokens(PROMPTS[0], cfg.ctx)), l = perf(m, b, cfg.ctx, M, usedTokens(PROMPTS[3], cfg.ctx));
        return { M, shortTps: s.tps, longTps: l.tps, mem: l.mem, swap: l.swap };
      });
      out[m] = { b, rows, passed: rows.filter((r) => r.ok).length, machines };
    });
    return out;
  }

  const f1 = (x) => x.toFixed(1);
  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const cfgText = (c) => `Model 1 at ${c.m1}-bit, Model 2 at ${c.m2}-bit, ${c.ctx / 1024}K context`;
  function render() {
    $("olq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("olq-custom").style.display = ver === "Custom" ? "" : "none";
    const cfg = cfgOf(ver), R = run(cfg), base = run(RELEASES["Release 1"]);
    $("olq-cfg").textContent = `${ver}: ${cfgText(cfg)}. Speed and memory are simulated.`;
    $("olq-stats").innerHTML = Object.keys(MODELS).map((m) => `<div class="card"><div class="stat" style="color:var(--${R[m].passed === PROMPTS.length ? "good" : "warn"})">${R[m].passed}<small> / ${PROMPTS.length}</small></div><div class="small note">${MODELS[m].name} prompts passed</div></div>`).join("")
      + (() => { const all = Object.keys(MODELS).flatMap((m) => R[m].machines.map((x) => ({ m, x }))), w = all.reduce((a, y) => (y.x.longTps < a.x.longTps ? y : a)); const sw = all.filter((y) => y.x.swap).length;
        return `<div class="card"><div class="stat" style="color:var(--${w.x.longTps < 5 ? "bad" : "good"})">${f1(w.x.longTps)}</div><div class="small note">slowest long-chat tokens/s (${MODELS[w.m].name}, ${w.x.M.name.split(" (")[0]})</div></div><div class="card"><div class="stat" style="color:var(--${sw ? "bad" : "good"})">${sw}</div><div class="small note">model and machine pairs over the memory budget</div></div>`; })();
    // Side by side: this release vs Release 1, per model and machine.
    $("olq-side").innerHTML = `<div class="olq-tw"><table><thead><tr><th>Model</th><th>Machine</th><th>Pass rate</th><th>Tokens/s, short</th><th>Tokens/s, long chat</th><th>Memory, long chat</th></tr></thead><tbody>${Object.keys(MODELS).flatMap((m) => R[m].machines.map((x, i) => {
      const y = base[m].machines[i], cmp = ver !== "Release 1";
      const pr = `${R[m].passed}/${PROMPTS.length}` + (cmp ? ` <span class="note">(was ${base[m].passed}/${PROMPTS.length})</span>` : "");
      return `<tr><td>${MODELS[m].name}</td><td class="small">${esc(x.M.name)}</td><td>${pr}</td><td class="mono">${f1(x.shortTps)}${cmp ? ` <span class="note">(was ${f1(y.shortTps)})</span>` : ""}</td><td class="mono">${f1(x.longTps)}${cmp ? ` <span class="note">(was ${f1(y.longTps)})</span>` : ""}</td><td class="mono">${f1(x.mem)} GB ${x.swap ? '<span class="pill bad">over budget</span>' : ""}${cmp ? ` <span class="note">(was ${f1(y.mem)})</span>` : ""}</td></tr>`;
    })).join("")}</tbody></table></div>`;
    $("olq-prompts").innerHTML = PROMPTS.map((P, i) => {
      const cells = Object.keys(MODELS).map((m) => { const r = R[m].rows[i], was = base[m].rows[i].ok;
        return `<div><div class="label">${MODELS[m].name} ${r.ok ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}${ver !== "Release 1" && r.ok !== was ? ` <span class="pill ${r.ok ? "info" : "warn"}">${r.ok ? "fixed" : "broke"}</span>` : ""}</div><pre class="olq-pre">${esc(r.text)}</pre>${r.why.length ? `<div class="err">${r.why.map(esc).join("<br>")}</div>` : ""}</div>`; }).join("");
      const anyBad = Object.keys(MODELS).some((m) => !R[m].rows[i].ok);
      if (onlyBad && !anyBad) return "";
      const must = [P.must ? "contains " + P.must.join(", ") : "", P.lang ? "written in " + (P.lang === "de" ? "German" : "Spanish") : "", P.code ? `runs and passes ${P.code.tests.length} tests` : ""].filter(Boolean).join("; ");
      return `<div class="case ${anyBad ? "fail" : "pass"}"><div class="row" style="justify-content:space-between"><b>${P.id} · ${esc(P.ask)}</b><span class="pill info">${P.kind}</span></div><div class="small note">${P.tokens} prompt tokens${P.factAt != null ? `, needed fact at token ${P.factAt}` : ""}. A good answer ${must}.</div><div class="olq-split" style="margin-top:8px">${cells}</div></div>`;
    }).join("") || '<p class="note">Every prompt passes for both models.</p>';
  }
  function renderStatic() {
    const lab = { m1: "Model 1 bits per weight", m2: "Model 2 bits per weight", ctx: "Context window" };
    $("olq-custom").innerHTML = `<div class="label">Build your own release</div><div class="olq-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${lab[k]}<select id="olq-c-${k}">${OPTIONS[k].map((v) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${k === "ctx" ? v / 1024 + "K" : v + "-bit"}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("olq-machines").innerHTML = `<div class="label">Simulated speed and memory</div><p class="small" style="margin:0">Memory = weights (parameters × bits ÷ 8 × 1.07) + ${RUNTIME_GB} GB runtime + KV cache per 1K tokens (Model 1 ${MODELS.m1.kvPerK} GB, Model 2 ${MODELS.m2.kvPerK} GB). Over ${BUDGET * 100}% of RAM counts as over budget and runs at ${SWAP * 100}% speed. Tokens/s = bandwidth ÷ weights × ${EFF}, divided by (1 + tokens in context ÷ machine factor). A long chat fills the context up to the window less ${RESERVE} tokens kept for the reply.</p><div class="olq-tw" style="margin-top:8px"><table><thead><tr><th>Machine</th><th>RAM</th><th>Bandwidth</th><th>Factor</th></tr></thead><tbody>${MACHINES.map((M) => `<tr><td>${esc(M.name)}</td><td>${M.ram} GB</td><td>${M.bw} GB/s</td><td>${M.attnK}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("olq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("olq-filter").onchange = () => { onlyBad = $("olq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("olq-c-" + k).onchange = () => { custom[k] = Number($("olq-c-" + k).value); render(); }));
    render();
  });
})();
