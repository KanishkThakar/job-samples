/* Cross-model answer and credit test set (demo). Eight fixed team threads with hard cases planted on purpose: a long
   thread switched to a smaller-context model, a file attachment moved to a model that cannot read files, structured
   output requested from a local model, a long answer whose credit estimate can be far off, and short or plain questions
   that should just work and stay cheap. Each case is marked by hand with what a correct answer must keep. Each release
   is a set of workspace behaviours; the run works out what each model is sent, builds the answer, parses it, and prices
   it in whole milli-credits so the credit maths is exact. Models, rates, threads and teams are invented placeholders.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const n0 = (v) => Math.round(v).toLocaleString("en-US");
  // Credits are kept as integer milli-credits: tokens x (credits per 1,000 tokens) is exact.
  const cr = (mc) => { const s = (mc / 1000).toFixed(3).replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

  // Placeholder models and rates (credits per 1,000 tokens). Invented, not any real model or price list.
  const MODELS = {
    "Model 1": { where: "frontier API", ctx: 1000000, files: true, rin: 3, rout: 15 },
    "Model 2": { where: "frontier API", ctx: 128000, files: true, rin: 1, rout: 5 },
    "Model 3": { where: "local, on your hardware", ctx: 32000, files: false, rin: 0, rout: 0 },
  };
  const RESERVE = 8000; // tokens kept free for the answer when a thread is cut to fit
  const TOL_PCT = 20, TOL_ABS = 3000; // an estimate misses when off by more than 20% of real cost AND more than 3 credits
  const TOK_PER_WORD = [4, 3]; // placeholder: 4 tokens per 3 words

  const OPTIONS = {
    ctx: [["truncate_oldest", "thread too long: drop the oldest messages"], ["summarise_pinned", "thread too long: cut it but carry pinned facts in a summary"]],
    attach: [["drop_silently", "target cannot read files: drop the attachment"], ["extract_text", "target cannot read files: send the extracted text"]],
    format: [["trust", "structured output: pass the answer through"], ["validate_retry", "structured output: parse it, retry once if it fails"]],
    est: [["flat_500", "credit estimate: thread + a flat 500-token answer"], ["by_request", "credit estimate: thread + answer length from the request"]],
  };
  const LABEL = { ctx: "Long threads", attach: "Attachments", format: "Structured output", est: "Credit estimate" };
  const RELEASES = {
    "Release 1": { ctx: "truncate_oldest", attach: "extract_text", format: "trust", est: "flat_500" },
    "Release 2": { ctx: "summarise_pinned", attach: "drop_silently", format: "validate_retry", est: "by_request" },
  };

  // Cases. facts: [text, token offset in the thread, pinned?]. keep: what a correct answer must contain (marked by hand).
  const CASES = [
    { id: "B1", trap: "long thread, smaller model", team: "Launch planning", from: "Model 1", to: "Model 2", thread: 300000,
      facts: [["budget cap 4,800 credits a month", 2000, true], ["launch on 14 March", 290000, false]], ask: "Draft the plan summary in about 600 words.", words: 600, out: 900,
      keep: ["budget cap 4,800 credits a month", "launch on 14 March"] },
    { id: "B2", trap: "attachment, local model", team: "Venue booking", from: "Model 1", to: "Model 3", thread: 8000, facts: [],
      attach: { name: "venue-quote.pdf", tokens: 3000, fact: "deposit due 9 January" }, ask: "When is the venue deposit due?", words: 15, out: 30, keep: ["deposit due 9 January"] },
    { id: "B3", trap: "structured output, local model", team: "Support rota", from: "Model 3", to: "Model 3", thread: 5000, facts: [],
      json: { owner: "Tamsin Quell", due: "2027-01-09", status: "blocked" }, ask: "Return the ticket as JSON with owner, due and status.", words: 30, out: 60,
      keep: ["owner=Tamsin Quell", "due=2027-01-09", "status=blocked"] },
    { id: "B4", trap: "long answer, credit estimate", team: "Onboarding docs", from: "Model 1", to: "Model 1", thread: 4000, facts: [["first login uses the team invite link", 1200, false]],
      ask: "Write a 3,000-word onboarding guide for new team members.", words: 3000, out: 4100, keep: ["first login uses the team invite link"] },
    { id: "B5", trap: "short question, should be cheap", team: "Vendor emails", from: "Model 2", to: "Model 2", thread: 6000, facts: [["reply by 18 December", 5200, false]],
      ask: "What is the reply-by date?", words: 15, out: 40, keep: ["reply by 18 December"], cap: 10000 },
    { id: "B6", trap: "switch to local, fits", team: "Field notes", from: "Model 2", to: "Model 3", thread: 20000, facts: [["sensor 9 reads 2 degrees high", 3000, false]],
      ask: "List the open calibration issues.", words: 80, out: 110, keep: ["sensor 9 reads 2 degrees high"] },
    { id: "B7", trap: "structured output, frontier model", team: "Hiring pipeline", from: "Model 1", to: "Model 1", thread: 3000, facts: [],
      json: { candidate: "Orrin Vale", stage: "panel", next: "2027-01-12" }, ask: "Return the candidate record as JSON with candidate, stage and next.", words: 300, out: 400,
      keep: ["candidate=Orrin Vale", "stage=panel", "next=2027-01-12"] },
    { id: "B8", trap: "attachment, file-reading model", team: "Accounts", from: "Model 1", to: "Model 2", thread: 10000, facts: [],
      attach: { name: "invoice-draft.pdf", tokens: 2000, fact: "net 30 payment terms" }, ask: "What payment terms does the draft invoice use?", words: 100, out: 150, keep: ["net 30 payment terms"] },
  ];

  function runCase(C, cfg) {
    const M = MODELS[C.to], notes = [];
    let attachIn = 0, attachKept = false;
    if (C.attach) {
      if (M.files) { attachIn = C.attach.tokens; attachKept = true; }
      else if (cfg.attach === "extract_text") { attachIn = C.attach.tokens; attachKept = true; notes.push(`${C.attach.name} sent as extracted text`); }
      else notes.push(`${C.attach.name} dropped: ${C.to} cannot read files`);
    }
    const win = M.ctx - RESERVE;
    let threadIn = C.thread, cutFrom = 0;
    if (C.thread + attachIn > win) { threadIn = win - attachIn; cutFrom = C.thread - threadIn; notes.push(`thread cut to the last ${n0(threadIn)} of ${n0(C.thread)} tokens`); }
    const kept = C.facts.filter(([, off, pin]) => off >= cutFrom || (cfg.ctx === "summarise_pinned" && pin)).map((f) => f[0]);
    if (cutFrom && cfg.ctx === "summarise_pinned" && C.facts.some((f) => f[2] && f[1] < cutFrom)) notes.push("pinned facts carried in a summary");
    if (attachKept) kept.push(C.attach.fact);
    const inTok = threadIn + attachIn;
    let calls = 1, answer;
    if (C.json) {
      const body = JSON.stringify(C.json);
      const raw = C.to === "Model 3" ? "Sure! Here is the ticket:\n```json\n" + body + "\n```" : body;
      answer = raw;
      if (cfg.format === "validate_retry" && !parses(raw)) { calls = 2; answer = body; notes.push("first answer did not parse; retried once with a strict JSON instruction"); }
    } else answer = kept.length ? kept.map((k) => k.charAt(0).toUpperCase() + k.slice(1) + ".").join(" ") : "I could not find that in this conversation.";
    // Real cost: every call pays for its input and output. Retry output is the same length.
    const real = calls * (inTok * M.rin + C.out * M.rout);
    const outEst = cfg.est === "flat_500" ? 500 : Math.ceil((C.words * TOK_PER_WORD[0]) / TOK_PER_WORD[1]);
    const est = inTok * M.rin + outEst * M.rout;
    // Checks
    const misses = [];
    let parsed = null;
    if (C.json) { parsed = parses(answer); if (!parsed) misses.push({ type: "format", text: "answer is not valid JSON" }); }
    for (const k of C.keep) {
      const ok = C.json ? !!parsed && String(parsed[k.split("=")[0]]) === k.slice(k.indexOf("=") + 1) : answer.toLowerCase().includes(k.toLowerCase());
      if (!ok && !(C.json && !parsed)) misses.push({ type: "context", text: `dropped: ${k}` });
    }
    const diff = est - real, off = real ? Math.abs(diff) * 100 / real : 0;
    const estMiss = real === 0 ? est !== 0 : Math.abs(diff) > TOL_ABS && Math.abs(diff) * 100 > TOL_PCT * real;
    if (estMiss) misses.push({ type: "credit", text: `estimate ${cr(est)} vs real ${cr(real)} credits (${diff > 0 ? "+" : "-"}${off.toFixed(1)}%)` });
    if (C.cap != null && real > C.cap) misses.push({ type: "credit", text: `short question cost ${cr(real)} credits, over the ${cr(C.cap)}-credit cap` });
    return { C, M, inTok, outEst, est, real, calls, answer, notes, misses, ok: !misses.length, offPct: off };
  }
  function parses(s) { try { const v = JSON.parse(s); return v && typeof v === "object" ? v : null; } catch (e) { return null; } }
  const runAll = (cfg) => CASES.map((C) => runCase(C, cfg));

  let ver = "Release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release 2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const TYPES = [["context", "dropped context"], ["format", "format breaks"], ["credit", "credit misses"]];

  function render() {
    $("bfm-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("bfm-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(cfgOf(ver)), B = runAll(RELEASES["Release 1"]), passed = R.filter((x) => x.ok).length;
    const count = (ty) => R.filter((x) => x.misses.some((m) => m.type === ty)).length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("bfm-stats").innerHTML = stat(`${passed}<small> / ${CASES.length}</small>`, "cases pass", passed < CASES.length) + TYPES.map(([k, l]) => stat(count(k), "cases with " + l, count(k))).join("");
    if (ver === "Release 1") $("bfm-reg").textContent = "Release 1 is the baseline. A case passes when the answer keeps everything marked by hand, parses if JSON was asked for, and its credit estimate is within the placeholder tolerance.";
    else {
      const fixed = R.filter((x, i) => x.ok && !B[i].ok).map((x) => x.C.id), broke = R.filter((x, i) => !x.ok && B[i].ok).map((x) => x.C.id);
      $("bfm-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const tr = R.map((x) => `<tr class="${x.ok ? "" : "bfm-bad"}"><td class="mono">${x.C.id}</td><td>${x.C.to}</td><td class="mono">${n0(x.inTok)}</td><td class="mono">${n0(x.C.out)}${x.calls > 1 ? " x" + x.calls : ""}</td><td class="mono">${cr(x.real)}</td><td class="mono">${n0(x.outEst)}</td><td class="mono">${cr(x.est)}</td><td class="mono">${x.real ? (x.est >= x.real ? "+" : "-") + x.offPct.toFixed(1) + "%" : x.est ? "over" : "0%"}</td></tr>`).join("");
    $("bfm-credits").innerHTML = `<div class="label">Credit estimate against real cost (placeholder rates)</div><div class="tablewrap bfm-wrap"><table><thead><tr><th>Case</th><th>Answered by</th><th>Input tokens</th><th>Output tokens</th><th>Real credits</th><th>Est. output tokens</th><th>Est. credits</th><th>Off by</th></tr></thead><tbody>${tr}</tbody></table></div><p class="note small">Real = calls x (input x input rate + output x output rate) / 1,000. Estimate = (input x input rate + estimated output x output rate) / 1,000. A miss is off by more than ${TOL_PCT}% and more than ${cr(TOL_ABS)} credits.</p>`;
    $("bfm-cases").innerHTML = R.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, kinds = [...new Set(x.misses.map((m) => m.type))];
      const pills = x.ok ? '<span class="pill good">pass</span>' : kinds.map((k) => `<span class="pill bad">${TYPES.find((t) => t[0] === k)[1]}</span>`).join(" ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.team)}: ‘${esc(C.ask)}’</b><span><span class="pill info">${esc(C.trap)}</span> ${pills}</span></div>
        <div class="small note">Thread of ${n0(C.thread)} tokens on ${C.from}${C.from !== C.to ? `, switched mid-thread to ${C.to}` : ""}${C.attach ? ` · attachment ${esc(C.attach.name)} (${n0(C.attach.tokens)} tokens)` : ""}</div>
        ${x.misses.length ? `<ul class="small" style="margin:6px 0;padding-left:18px">${x.misses.map((m) => `<li>${esc(m.text)}</li>`).join("")}</ul>` : ""}
        <div class="grid2 bfm-two" style="margin-top:8px"><div><div class="label">Must keep (marked by hand)</div><ul class="small" style="margin:0;padding-left:18px">${C.keep.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>${x.notes.length ? `<div class="small note" style="margin-top:6px">${x.notes.map(esc).join("<br>")}</div>` : ""}</div>
        <div><div class="label">Answer from ${C.to}</div><pre class="mono small bfm-pre">${esc(x.answer)}</pre><div class="small">Real ${cr(x.real)} credits · estimate ${cr(x.est)}</div></div></div></div>`;
    }).join("") || '<p class="note">Every case passes for this release.</p>';
  }
  function renderStatic() {
    $("bfm-models").innerHTML = `<div class="label">Models in this test set (placeholders)</div><div class="tablewrap bfm-wrap"><table><thead><tr><th>Model</th><th>Runs</th><th>Context</th><th>Reads files</th><th>Credits per 1K input</th><th>Credits per 1K output</th></tr></thead><tbody>${Object.entries(MODELS).map(([k, m]) => `<tr><td>${k}</td><td>${m.where}</td><td class="mono">${n0(m.ctx)}</td><td>${m.files ? "yes" : "no"}</td><td class="mono">${m.rin}</td><td class="mono">${m.rout}</td></tr>`).join("")}</tbody></table></div><p class="note small">Rates, context sizes and the ${n0(RESERVE)}-token answer reserve are invented placeholders, not any real price list.</p>`;
    $("bfm-custom").innerHTML = `<div class="label">Build your own release (starts from Release 2)</div><div class="grid2 bfm-two">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="bfm-c-${k}" style="max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("bfm-tabs")) return;
    renderStatic();
    $("bfm-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("bfm-filter").onchange = () => { onlyBad = $("bfm-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("bfm-c-" + k).onchange = () => { custom[k] = $("bfm-c-" + k).value; render(); }));
    render();
  });
})();
