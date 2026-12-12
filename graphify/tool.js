/* Change impact breakage benchmark (demo). A small synthetic codebase with typed dependencies (calls, event-registry
   dispatch, config keys, a database column) and one guard function, eight synthetic commits, the functions and tests
   each commit actually breaks (computed by propagating the change through the true graph), and a scorer for any
   impact predictor's output on recall and precision. Repo, functions, tests and commits are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FILES = {
    calc_tax: "pricing/tax.py", apply_discount: "pricing/discount.py", order_total: "pricing/total.py", cart_summary: "cart/cart.py",
    place_order: "checkout/checkout.py", charge_card: "payments/charge.py", normalize_amount: "payments/amount.py", to_cents: "util/money.py",
    format_money: "util/money.py", get_cart_handler: "api/handlers.py", post_order_handler: "api/handlers.py", serialize_order: "api/serializers.py",
    emit_event: "events/bus.py", send_receipt: "notify/receipt.py", render_receipt: "notify/templates.py", update_stock: "inventory/stock.py",
    report_tax: "reports/tax.py", report_revenue: "reports/revenue.py", export_orders_csv: "export/csv.py",
    "cfg:TAX_RATE": "config/settings.toml", "col:orders.total_cents": "db/schema.sql",
  };
  const GUARDS = new Set(["normalize_amount"]); // re-validates and re-rounds its input, so behaviour changes below it stop there
  // [dependent, dependency, kind]
  const EDGES = [
    ["order_total", "calc_tax", "call"], ["order_total", "apply_discount", "call"], ["order_total", "to_cents", "call"], ["cart_summary", "order_total", "call"],
    ["place_order", "cart_summary", "call"], ["place_order", "charge_card", "call"], ["place_order", "emit_event", "call"], ["charge_card", "normalize_amount", "call"],
    ["normalize_amount", "to_cents", "call"], ["get_cart_handler", "cart_summary", "call"], ["get_cart_handler", "format_money", "call"], ["post_order_handler", "place_order", "call"],
    ["send_receipt", "format_money", "call"], ["send_receipt", "render_receipt", "call"], ["export_orders_csv", "format_money", "call"], ["report_revenue", "format_money", "call"],
    ["emit_event", "send_receipt", "registry"], ["emit_event", "update_stock", "registry"],
    ["calc_tax", "cfg:TAX_RATE", "config"], ["report_tax", "cfg:TAX_RATE", "config"],
    ["place_order", "col:orders.total_cents", "schema"], ["report_revenue", "col:orders.total_cents", "schema"], ["export_orders_csv", "col:orders.total_cents", "schema"], ["serialize_order", "col:orders.total_cents", "schema"],
  ];
  const NODES = Object.keys(FILES);
  const TESTS = NODES.filter((n) => !n.includes(":")).map((n) => ({ name: "test_" + n, entry: n, file: "tests/" + FILES[n].replace(/^.*\//, "test_") }));
  // kind: behavior (propagates up, stopped by guards), signature (callers fail, and everything above them), rename (same as signature, for keys and columns), compatible (nothing breaks)
  const COMMITS = [
    { id: "9a1c03e", msg: "Round tax per line instead of per order", node: "calc_tax", kind: "behavior" },
    { id: "9b27f10", msg: "Rename TAX_RATE to TAX_RATE_DEFAULT in settings", node: "cfg:TAX_RATE", kind: "rename" },
    { id: "9c5e2d4", msg: "Use banker's rounding in to_cents", node: "to_cents", kind: "behavior" },
    { id: "9d08b6a", msg: "Receipt template takes a context object", node: "render_receipt", kind: "signature" },
    { id: "9e4f7c1", msg: "Rename column orders.total_cents to amount_cents", node: "col:orders.total_cents", kind: "rename" },
    { id: "9f63a58", msg: "format_money prints the currency code", node: "format_money", kind: "behavior" },
    { id: "90a9d2b", msg: "apply_discount gets an optional coupon argument", node: "apply_discount", kind: "compatible" },
    { id: "91c4e77", msg: "update_stock raises on negative stock", node: "update_stock", kind: "behavior" },
  ];
  const dependents = (n, kinds) => EDGES.filter((e) => e[1] === n && (!kinds || kinds.includes(e[2]))).map((e) => e[0]);

  // Ground truth: walk up the true graph from the changed node.
  function truth(c) {
    const broken = new Set();
    if (c.kind === "compatible") return broken;
    const stack = dependents(c.node).map((d) => [d, 1]);
    while (stack.length) {
      const [n] = stack.pop(); if (broken.has(n)) continue;
      if (c.kind === "behavior" && GUARDS.has(n)) continue;
      broken.add(n); dependents(n).forEach((d) => stack.push([d]));
    }
    return broken;
  }
  const testsFor = (fns, c) => TESTS.filter((t) => fns.has(t.entry) && t.entry !== c.node).map((t) => t.name).sort(); // the changed function's own tests are updated in the commit
  const GOLD = Object.fromEntries(COMMITS.map((c) => { const b = truth(c); return [c.id, { fns: [...b].sort(), tests: testsFor(b, c) }]; }));

  // Synthetic predictors, each with a different blind spot.
  function reach(start, kinds, maxDepth, guards) {
    const seen = new Set(); let frontier = [start];
    for (let d = 1; d <= maxDepth && frontier.length; d++) {
      const next = []; for (const n of frontier) for (const m of dependents(n, kinds)) { if (seen.has(m)) continue; seen.add(m); if (!(guards && GUARDS.has(m))) next.push(m); }
      frontier = next;
    }
    if (guards) GUARDS.forEach((g) => seen.delete(g));
    return seen;
  }
  const PREDICTORS = {
    "Static call graph": (c) => reach(c.node, ["call"], 99, false),
    "Same folder": (c) => new Set(NODES.filter((n) => n !== c.node && !n.includes(":") && FILES[n].split("/")[0] === FILES[c.node].split("/")[0])),
    "Typed graph, depth 2": (c) => reach(c.node, ["call", "registry", "config", "schema"], 2, c.kind === "behavior"),
  };
  const PRED = Object.fromEntries(Object.entries(PREDICTORS).map(([name, f]) => [name, Object.fromEntries(COMMITS.map((c) => [c.id, testsFor(f(c), c)]))]));

  function score(pred) {
    let TP = 0, FP = 0, FN = 0; const per = COMMITS.map((c) => {
      const g = new Set(GOLD[c.id].tests), p = new Set((pred[c.id] || []).map(String));
      const tp = [...p].filter((x) => g.has(x)), fp = [...p].filter((x) => !g.has(x)), fn = [...g].filter((x) => !p.has(x));
      TP += tp.length; FP += fp.length; FN += fn.length; return { c, tp, fp, fn };
    });
    return { per, TP, FP, FN, recall: TP + FN ? TP / (TP + FN) : 1, precision: TP + FP ? TP / (TP + FP) : 1 };
  }
  const pc = (x) => Math.round(100 * x) + "%";

  function graph(c, predTests) {
    const level = {}; const lv = (n) => level[n] ?? (level[n] = Math.max(-1, ...EDGES.filter((e) => e[0] === n).map((e) => lv(e[1]))) + 1);
    NODES.forEach(lv); const maxL = Math.max(...Object.values(level));
    const rows = []; for (let l = maxL; l >= 0; l--) rows.push(NODES.filter((n) => level[n] === l));
    const W = 760, rowH = 66, H = rows.length * rowH + 20, pos = {};
    rows.forEach((r, i) => {
      if (i) { const bx = (n) => { const xs = EDGES.filter((e) => e[1] === n && pos[e[0]]).map((e) => pos[e[0]].x); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : W; }; r.sort((a, b) => bx(a) - bx(b)); } // keep nodes under their users
      r.forEach((n, j) => (pos[n] = { x: (W / (r.length + 1)) * (j + 1), y: 22 + i * rowH + (r.length > 4 && j % 2 ? 26 : 0) })); // stagger crowded rows
    });
    const gold = new Set(GOLD[c.id].fns), predFns = new Set(TESTS.filter((t) => predTests.includes(t.name)).map((t) => t.entry));
    const col = { call: "#c9c7bf", registry: "#a15fb0", config: "#c08a2c", schema: "#2f8f8f" };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Dependency graph with the commit's true and predicted impact">`;
    EDGES.forEach(([a, b, k]) => { s += `<line x1="${pos[a].x}" y1="${pos[a].y}" x2="${pos[b].x}" y2="${pos[b].y}" stroke="${col[k]}" stroke-width="${k === "call" ? 1.2 : 2}" ${k === "call" ? "" : 'stroke-dasharray="5 3"'}/>`; });
    NODES.forEach((n) => {
      const p = pos[n], isC = n === c.node, isG = gold.has(n), isP = predFns.has(n);
      const fill = isC ? "#2f5bea" : isG && isP ? "#b3261e" : isG ? "#fbe7e5" : isP ? "#fdf1d8" : "#fff";
      const stroke = isC ? "#2f5bea" : isG ? "#b3261e" : isP ? "#8a5a00" : "#c9c7bf";
      const label = n.replace(/^(cfg|col):/, ""), w = Math.max(60, label.length * 6.4 + 12);
      s += `<g><rect x="${p.x - w / 2}" y="${p.y - 11}" width="${w}" height="22" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${isG && !isP ? 2 : 1.2}" ${GUARDS.has(n) ? 'stroke-dasharray="3 2"' : ""}/><text x="${p.x}" y="${p.y + 4}" font-size="10.5" text-anchor="middle" font-family="monospace" fill="${isC || (isG && isP) ? "#fff" : "#17181c"}">${esc(label)}</text><title>${esc(n)} · ${esc(FILES[n])}</title></g>`;
    });
    return s + `</svg><div class="row small note" style="gap:12px"><span><b style="color:#2f5bea">■</b> changed</span><span><b style="color:#b3261e">■</b> broken and predicted</span><span><span style="border:2px solid #b3261e;padding:0 5px;background:#fbe7e5">&nbsp;</span> broken, missed</span><span><span style="border:1px solid #8a5a00;padding:0 5px;background:#fdf1d8">&nbsp;</span> predicted, not broken</span><span>dashed: <span style="color:#a15fb0">registry</span> · <span style="color:#c08a2c">config</span> · <span style="color:#2f8f8f">schema</span> · dashed box = guard</span></div>`;
  }

  let curPred = Object.keys(PRED)[0], curCommit = 0, own = null;
  const getPred = () => (curPred === "__own" ? own || {} : PRED[curPred]);
  function render() {
    const all = Object.keys(PRED).map((n) => ({ n, s: score(PRED[n]) })); if (own) all.push({ n: "Your predictions", s: score(own) });
    document.getElementById("gf-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Predictor</th><th>Broken tests found (recall)</th><th>Predicted tests that broke (precision)</th><th>Missed</th><th>False alarms</th></tr>${all.map(({ n, s }) => `<tr><td>${esc(n)}</td><td><div class="row"><span class="mono" style="width:44px">${pc(s.recall)}</span><div class="bar" style="flex:1;min-width:80px"><span style="width:${pc(s.recall)}"></span></div></div></td><td><div class="row"><span class="mono" style="width:44px">${pc(s.precision)}</span><div class="bar" style="flex:1;min-width:80px"><span style="width:${pc(s.precision)};background:var(--good)"></span></div></div></td><td class="mono">${s.FN}</td><td class="mono">${s.FP}</td></tr>`).join("")}</table></div>`;
    const tabs = document.getElementById("gf-tabs");
    tabs.innerHTML = Object.keys(PRED).map((n) => `<button class="${n === curPred ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${curPred === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { curPred = b.dataset.n; document.getElementById("gf-ta").value = JSON.stringify(curPred === "__own" ? own || Object.fromEntries(COMMITS.map((c) => [c.id, []])) : PRED[curPred], null, 1); render(); }));
    const c = COMMITS[curCommit], s = score(getPred()), row = s.per[curCommit];
    document.getElementById("gf-commit").innerHTML = COMMITS.map((x, i) => `<option value="${i}"${i === curCommit ? " selected" : ""}>${x.id} · ${esc(x.msg)}</option>`).join("");
    document.getElementById("gf-graph").innerHTML = graph(c, getPred()[c.id] || []);
    const list = (xs, cls) => (xs.length ? xs.map((x) => `<span class="pill ${cls}" style="margin:2px">${esc(x)}</span>`).join("") : '<span class="note small">none</span>');
    document.getElementById("gf-detail").innerHTML = `<div class="small" style="margin-bottom:6px"><b>${c.id}</b> changes <span class="mono">${esc(c.node)}</span> in <span class="mono">${esc(FILES[c.node])}</span> · change type <b>${c.kind}</b> · ${GOLD[c.id].tests.length} test${GOLD[c.id].tests.length === 1 ? "" : "s"} elsewhere break</div>
      <div class="grid3"><div><div class="label">Broken, predicted</div>${list(row.tp, "good")}</div><div><div class="label">Broken, missed</div>${list(row.fn, "bad")}</div><div><div class="label">Predicted, did not break</div>${list(row.fp, "warn")}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("gf-commit").onchange = (e) => { curCommit = +e.target.value; render(); };
    document.getElementById("gf-ta").value = JSON.stringify(PRED[curPred], null, 1);
    document.getElementById("gf-go").onclick = () => { const msg = document.getElementById("gf-msg"); try { const o = JSON.parse(document.getElementById("gf-ta").value); if (typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object of commit id → list of test names"); own = o; curPred = "__own"; msg.textContent = ""; render(); } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    document.getElementById("gf-tests").innerHTML = `<details><summary>The ${TESTS.length} tests and what each commit really breaks</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>Commit</th><th>Change</th><th>Functions that break</th><th>Tests that break</th></tr>${COMMITS.map((c) => `<tr><td class="mono">${c.id}</td><td class="small">${esc(c.msg)} <span class="note">(${c.kind})</span></td><td class="small mono">${GOLD[c.id].fns.join(", ") || "none"}</td><td class="small mono">${GOLD[c.id].tests.join(", ") || "none"}</td></tr>`).join("")}</table></div><p class="small note">Tests: ${TESTS.map((t) => t.name).join(", ")}.</p></details>`;
    render();
  });
})();
