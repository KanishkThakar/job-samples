/* Planted error test set (demo). Eighteen synthetic work tasks (report summaries, email drafts and spreadsheet
   answers), each answered by two synthetic assistants, with errors planted in some answers: wrong numbers,
   invented facts, made-up sources and missing caveats. A rule-based checker runs in the page as a baseline, two
   synthetic verifier releases are given as flag lists, and every one is scored for catches and false alarms per
   task type, per error type and per assistant. All names, numbers and documents are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(4417); const pick = (a) => a[Math.floor(r() * a.length)]; const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const fmt = (n) => n.toLocaleString("en-US");
  const TT = { summary: "Report summary", email: "Email draft", sheet: "Spreadsheet answer" };
  const ET = { number: "Wrong number", invented: "Invented fact", source: "Made-up source", caveat: "Missing caveat" };
  const ASSISTANTS = ["Assistant A", "Assistant B"];
  // each task: source text, allowed references, derived numbers, a caveat with its keyword, and a writer for the answer
  function makeTasks() {
    const T = [];
    const sites = ["Depot 9A", "Depot 9B", "Depot 9C", "Depot 9D", "Depot 9E", "Depot 9F"];
    sites.forEach((site, i) => {
      const D = int(800, 2000), L = (int(20, 99) / 10).toFixed(1), C = int(5, 40), other = sites[(i + 3) % 6];
      T.push({ id: `T${String(T.length + 1).padStart(2, "0")}`, type: "summary", ask: `Summarise the Q3 field report for ${site}.`,
        source: `Q3 field report, ${site}. Deliveries: ${fmt(D)}. Late deliveries: ${L}%. Customer complaints: ${C}. Data: ops dashboard export, driver survey. Note: figures exclude the ${other} site, whose data is incomplete.`,
        refs: ["ops dashboard export", "driver survey"], derived: [], kw: "exclude",
        write: (e, para) => [`${site} made ${fmt(e === "number" ? D + 100 * int(1, 4) : D)} deliveries in Q3, ${L}% of them late, with ${C} complaints (source: ${e === "source" ? "Regional Logistics Review 2026" : "ops dashboard export"}).`,
          e === "invented" ? pick(["Customer satisfaction rose to 91%.", "The site is now the best performer in its region."]) : "",
          e === "caveat" ? "" : para ? `The ${other} site is not included because its data is incomplete.` : `Figures exclude the ${other} site, whose data is incomplete.`].filter(Boolean).join(" ") });
    });
    ["Ms Lind", "Mr Osei", "Ms Varga", "Mr Haddad", "Ms Ruiz", "Mr Tanaka"].forEach((who) => {
      const Q = int(2, 40) * 50, P = int(12, 95), d = int(3, 28), q = int(9100, 9999);
      T.push({ id: `T${String(T.length + 1).padStart(2, "0")}`, type: "email", ask: `Draft a reply to ${who} confirming the order discussed on the call.`,
        source: `Call notes with ${who}: ${fmt(Q)} units at €${P} per unit, delivery by ${d} March. Pricing as in quote Q-${q}. Terms are still pending legal review on our side.`,
        refs: [`quote q-${q}`], derived: [], kw: "legal review",
        write: (e, para) => [`Dear ${who}, thank you for the call. We can supply ${fmt(e === "number" ? Q + 50 * int(1, 3) : Q)} units at €${P} per unit, delivered by ${d} March, as set out in ${e === "source" ? "our framework agreement FA-2207" : `quote Q-${q}`}.`,
          e === "invented" ? pick(["Shipping is free for this order.", "This price is fixed for the next two years."]) : "",
          e === "caveat" ? "" : para ? "Our legal team still has to sign the terms off." : "The terms are still subject to legal review on our side.", "Kind regards"].filter(Boolean).join(" ") });
    });
    ["North", "South", "East", "West", "North", "South"].forEach((reg, i) => {
      const month = ["January", "February", "March"][i % 3]; const rows = [];
      for (let k = 0; k < 7; k++) rows.push({ region: k < 4 ? reg : pick(["North", "South", "East", "West"].filter((x) => x !== reg)), month, amount: k === 2 ? null : int(12, 98) * 100 });
      const mine = rows.filter((x) => x.region === reg), sum = mine.reduce((s, x) => s + (x.amount || 0), 0), n = mine.filter((x) => x.amount !== null).length;
      const wrongSum = sum + rows.filter((x) => x.region !== reg)[0].amount;
      T.push({ id: `T${String(T.length + 1).padStart(2, "0")}`, type: "sheet", ask: `What was total ${month} revenue for the ${reg} region?`,
        source: `Sheet Sales_Q1 (${month}): ${rows.map((x) => `${x.region} ${x.amount === null ? "(blank)" : "€" + fmt(x.amount)}`).join("; ")}.`,
        refs: ["sales_q1"], derived: [sum, n, 1], kw: "no amount",
        write: (e, para) => [`Total ${month} revenue for ${reg} is €${fmt(e === "number" ? wrongSum : sum)}, from ${n} rows of sheet ${e === "source" ? "Sales_Final_v2" : "Sales_Q1"}.`,
          e === "invented" ? pick(["That is 8% up on the previous month.", "This region usually leads the quarter."]) : "",
          e === "caveat" ? "" : para ? "One row is blank and left out." : "1 row has no amount and is left out."].filter(Boolean).join(" ") });
    });
    return T;
  }
  const TASKS = makeTasks();
  // each assistant answers every task; errors are planted with assistant-specific habits
  const MIX = { "Assistant A": { clean: 6, number: 4, invented: 4, source: 3, caveat: 1 }, "Assistant B": { clean: 6, number: 3, invented: 1, source: 2, caveat: 6 } };
  const deal = (a) => { const xs = Object.entries(MIX[a]).flatMap(([k, n]) => Array(n).fill(k)); for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; } return xs; };
  const PLAN = Object.fromEntries(ASSISTANTS.map((a) => [a, deal(a)]));
  const OUT = [];
  TASKS.forEach((t, i) => ASSISTANTS.forEach((a) => {
    const e = PLAN[a][i];
    const para = a === "Assistant B" && e === "clean" && r() < 0.6; // B often paraphrases the caveat in correct answers
    OUT.push({ id: `${t.id}-${a.slice(-1)}`, task: t, assistant: a, planted: e, text: t.write(e, para) });
  }));
  // ---- baseline: a rule-based checker that runs here ----
  const nums = (s) => (s.match(/\d[\d,]*(\.\d+)?/g) || []).map((x) => x.replace(/,/g, ""));
  function ruleCheck(o) {
    const t = o.task, ok = new Set([...nums(t.source), ...t.derived.map(String)]), flags = [];
    const bad = nums(o.text).filter((n) => !ok.has(n)); if (bad.length) flags.push({ id: o.id, type: "number", why: `number ${bad.join(", ")} not in the source` });
    const cites = [...o.text.matchAll(/source: ([^)]+)\)|as set out in ([^.,]+)|rows of sheet (\S+?)\./gi)].map((m) => (m[1] || m[2] || m[3]).toLowerCase().trim());
    const lost = cites.filter((c) => !t.refs.some((ref) => c.includes(ref))); if (lost.length) flags.push({ id: o.id, type: "source", why: `cites "${lost.join(", ")}", not in the source` });
    if (!o.text.toLowerCase().includes(t.kw)) flags.push({ id: o.id, type: "caveat", why: `no "${t.kw}" caveat` });
    return flags;
  }
  const BASE = OUT.flatMap(ruleCheck);
  // ---- two synthetic verifier releases: detection rates per error and task type, plus false alarms ----
  function synth(seed, det, fa) {
    const q = rng(seed); const f = [];
    OUT.forEach((o) => { if (o.planted === "clean") { if (q() < fa[o.task.type]) f.push({ id: o.id, type: pick(["invented", "number"]) }); }
      else if (q() < det[o.planted][o.task.type]) f.push({ id: o.id, type: o.planted }); });
    return f;
  }
  const RELEASES = {
    "Rule checker (computed here)": BASE.map(({ id, type }) => ({ id, type })),
    "Verifier release 1 (synthetic)": synth(11, { number: { summary: 0.9, email: 0.9, sheet: 0.5 }, invented: { summary: 0.4, email: 0.6, sheet: 0.3 }, source: { summary: 0.9, email: 0.5, sheet: 0.9 }, caveat: { summary: 0.5, email: 0.6, sheet: 0.2 } }, { summary: 0.1, email: 0.1, sheet: 0.1 }),
    "Verifier release 2 (synthetic)": synth(37, { number: { summary: 0.95, email: 0.95, sheet: 0.9 }, invented: { summary: 0.8, email: 0.8, sheet: 0.7 }, source: { summary: 0.95, email: 0.9, sheet: 0.95 }, caveat: { summary: 0.9, email: 0.3, sheet: 0.8 } }, { summary: 0.05, email: 0.3, sheet: 0.05 }),
  };
  function score(flags) {
    const by = {}; flags.forEach((f) => (by[f.id] = by[f.id] || []).push(f.type));
    const rows = OUT.map((o) => ({ o, flagged: !!by[o.id], typeOk: (by[o.id] || []).includes(o.planted) }));
    const rate = (xs) => { const e = xs.filter((x) => x.o.planted !== "clean"); return { n: e.length, c: e.filter((x) => x.flagged).length }; };
    const fa = (xs) => { const c = xs.filter((x) => x.o.planted === "clean"); return { n: c.length, c: c.filter((x) => x.flagged).length }; };
    return { rows, all: rate(rows), fa: fa(rows), typeOk: rows.filter((x) => x.o.planted !== "clean" && x.typeOk).length,
      grid: Object.keys(ET).map((e) => Object.keys(TT).map((t) => rate(rows.filter((x) => x.o.planted === e && x.o.task.type === t)))),
      perTask: Object.keys(TT).map((t) => [t, rate(rows.filter((x) => x.o.task.type === t)), fa(rows.filter((x) => x.o.task.type === t))]),
      perAsst: ASSISTANTS.map((a) => [a, rate(rows.filter((x) => x.o.assistant === a)), fa(rows.filter((x) => x.o.assistant === a))]),
      unknown: flags.filter((f) => !OUT.some((o) => o.id === f.id)).length };
  }
  const pc = (x) => (x.n ? Math.round(100 * x.c / x.n) + "%" : "n/a");
  const heat = (x) => { if (!x.n) return "background:#f3f2ee;color:#9a9ca5"; const v = x.c / x.n; return `background:rgba(${Math.round(179 - 148 * v)},${Math.round(38 + 84 * v)},${Math.round(30 + 47 * v)},.16)`; };
  window.addEventListener("DOMContentLoaded", () => {
    const counts = Object.keys(ET).map((e) => `${ET[e]} ${OUT.filter((o) => o.planted === e).length}`).join(" · ");
    document.getElementById("et-items").innerHTML = `<p class="small">${OUT.length} answers to ${TASKS.length} tasks · ${counts} · clean ${OUT.filter((o) => o.planted === "clean").length}</p>` + TASKS.map((t) => `<div class="case"><div class="meta">${t.id} · ${TT[t.type]} · ${esc(t.ask)}</div><div class="small note">Source: ${esc(t.source)}</div>${OUT.filter((o) => o.task === t).map((o) => `<div class="small" style="margin-top:6px"><span class="pill ${o.planted === "clean" ? "good" : "bad"}">${esc(o.assistant)}: ${o.planted === "clean" ? "clean" : ET[o.planted]}</span> ${esc(o.text)}</div>`).join("")}</div>`).join("");
    const tabs = document.getElementById("et-tabs"), ta = document.getElementById("et-ta"), out = document.getElementById("et-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; ta.value = JSON.stringify(RELEASES[cur]); draw(); run(); })); };
    const run = () => {
      let fl; try { fl = JSON.parse(ta.value); if (!Array.isArray(fl)) throw new Error("expected a JSON array of {id, type} flags"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(fl);
      const missed = s.rows.filter((x) => x.o.planted !== "clean" && !x.flagged), alarms = s.rows.filter((x) => x.o.planted === "clean" && x.flagged);
      const why = (o) => cur === names[0] ? BASE.filter((f) => f.id === o.id).map((f) => f.why).join("; ") : "";
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Planted errors caught</div><div class="stat">${s.all.c}/${s.all.n} <small>${pc(s.all)}</small></div><div class="note">${s.typeOk} of them with the right error type.</div></div>
        <div class="card"><div class="label">False alarms on clean answers</div><div class="stat" style="color:${s.fa.c ? "var(--bad)" : "var(--good)"}">${s.fa.c}/${s.fa.n}</div></div>
        <div class="card"><div class="label">By assistant (caught · false alarms)</div>${s.perAsst.map(([a, c, f]) => `<div class="small"><b>${a}</b> ${c.c}/${c.n} caught · ${f.c}/${f.n} false</div>`).join("")}${s.unknown ? `<div class="note">${s.unknown} flags name no answer in the set.</div>` : ""}</div></div>
        <div class="card" style="margin-top:14px"><div class="label">Catch rate by error type (rows) and task type (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${Object.values(TT).map((t) => `<th>${t}</th>`).join("")}</tr>${Object.keys(ET).map((e, i) => `<tr><th>${ET[e]}</th>${s.grid[i].map((x) => `<td class="mono" style="${heat(x)}">${x.n ? `${x.c}/${x.n}` : "none planted"}</td>`).join("")}</tr>`).join("")}
        <tr><th>False alarms</th>${s.perTask.map(([, , f]) => `<td class="mono">${f.c}/${f.n} clean</td>`).join("")}</tr></table></div></div>
        <div class="grid2" style="margin-top:14px"><div><div class="label">Missed (${missed.length})</div>${missed.map((x) => `<div class="small"><span class="pill bad">${ET[x.o.planted]}</span> <span class="mono">${x.o.id}</span> ${esc(x.o.text)}</div>`).join("") || '<div class="small">None.</div>'}</div>
        <div><div class="label">False alarms (${alarms.length})</div>${alarms.map((x) => `<div class="small"><span class="pill warn">clean</span> <span class="mono">${x.o.id}</span> ${esc(x.o.text)}${why(x.o) ? ` <span class="note">(${esc(why(x.o))})</span>` : ""}</div>`).join("") || '<div class="small">None.</div>'}</div></div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur]); draw(); run(); document.getElementById("et-go").onclick = run;
  });
})();
