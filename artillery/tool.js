/* Agent-written test check set (demo). A tiny synthetic shop app runs in the browser with six planted regressions
   (a broken checkout step, discount and tax bugs, an ignored quantity, a declined card shown as success, a slow
   search endpoint). Two synthetic "coding agent" test suites, written in a Playwright-like style plus a small load
   test, are run against the clean app and every faulty copy. A test catches a fault only if it passes on the clean
   app and fails on the faulty one. Seeded, so every run gives the same numbers. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const FAULTS = [
    { id: "F1", name: "Checkout step broken", what: "“Continue to payment” no longer leaves the shipping step." },
    { id: "F2", name: "Discount applied twice", what: "SAVE10 takes 10% off, then 10% off again (19% in total)." },
    { id: "F3", name: "Tax on the pre-discount subtotal", what: "8% tax is charged on the subtotal before the discount." },
    { id: "F4", name: "Slow search endpoint", what: "12% of /api/search requests miss a cache and take about 700 ms longer." },
    { id: "F5", name: "Quantity change ignored", what: "Typing a new quantity leaves the old one in the cart." },
    { id: "F6", name: "Declined card shown as success", what: "An invalid card still shows “Order placed”, with no order id." },
  ];
  const fmt = (n) => "$" + n.toFixed(2);
  // The sample app. `F` is the set of planted faults switched on.
  function makePage(F) {
    const CAT = { mug: 12, tee: 25, cap: 18 }, TAX = 0.08, CODES = { SAVE10: 0.1 };
    const st = { step: "cart", cart: {}, code: null, zip: "", card: "", status: "", orderId: "" };
    let nextId = 900101;
    const money = () => {
      const sub = Object.entries(st.cart).reduce((a, [k, q]) => a + CAT[k] * q, 0);
      const r = st.code ? CODES[st.code] : 0;
      const disc = F.has("F2") ? sub * (1 - (1 - r) * (1 - r)) : sub * r;
      const tax = Math.round((F.has("F3") ? sub : sub - disc) * TAX * 100) / 100;
      return { sub, disc, tax, total: sub - disc + tax };
    };
    const page = {
      goto(p) { st.step = p === "/cart" ? "cart" : st.step; },
      click(sel) {
        const m = sel.match(/^#add-(\w+)$/); if (m) { st.cart[m[1]] = (st.cart[m[1]] || 0) + 1; return; }
        if (sel === "#apply-code") st.code = CODES[st.codeInput] ? st.codeInput : null;
        if (sel === "#to-shipping" && Object.keys(st.cart).length) st.step = "shipping";
        if (sel === "#to-payment" && st.step === "shipping" && /^\d{5}$/.test(st.zip) && !F.has("F1")) st.step = "payment";
        if (sel === "#pay" && st.step === "payment") {
          const ok = /^9\d{15}$/.test(st.card.replace(/\s/g, ""));
          if (ok) { st.step = "done"; st.status = "Order placed"; st.orderId = String(nextId++); }
          else if (F.has("F6")) { st.step = "done"; st.status = "Order placed"; st.orderId = ""; }
          else st.status = "Card declined";
        }
      },
      fill(sel, v) {
        const m = sel.match(/^#qty-(\w+)$/); if (m) { if (!F.has("F5")) st.cart[m[1]] = +v; return; }
        if (sel === "#code") st.codeInput = v; if (sel === "#zip") st.zip = v; if (sel === "#card") st.card = v;
      },
      text(sel) {
        const M = money();
        return { h1: st.step === "cart" ? "Your cart" : "Checkout", "#subtotal": fmt(M.sub), "#total": fmt(M.total), "#status": st.status, "#order-id": st.orderId, "#step": st.step }[sel] ?? "";
      },
      isVisible(sel) { return sel === "#total" || sel === "h1" || (sel === "#order-id" && st.step === "done"); },
    };
    return page;
  }
  // Load test: n requests to an endpoint, latency in ms from a seeded log-normal model.
  function makeLoad(F) {
    return (endpoint, n) => {
      const r = rng(endpoint === "/api/search" ? 41 : 42), lat = [], status = [];
      for (let i = 0; i < n; i++) { let ms = 120 * Math.exp(0.35 * gauss(r)); if (F.has("F4") && endpoint === "/api/search" && r() < 0.12) ms += 700; lat.push(Math.round(ms)); status.push(200); }
      const sorted = lat.slice().sort((a, b) => a - b);
      return { status, lat, p95: sorted[Math.ceil(0.95 * n) - 1] };
    };
  }
  function expect(v) {
    const fail = (m) => { throw new Error(m); };
    return {
      toBe: (x) => v === x || fail(`expected ${JSON.stringify(x)}, got ${JSON.stringify(v)}`),
      toContain: (x) => String(v).includes(x) || fail(`expected “${v}” to contain “${x}”`),
      toBeTruthy: () => !!v || fail(`expected a truthy value, got ${JSON.stringify(v)}`),
      toMatch: (re) => re.test(String(v)) || fail(`expected “${v}” to match ${re}`),
      toBeLessThan: (x) => v < x || fail(`expected ${v} < ${x}`),
    };
  }
  // Tests as two synthetic coding-agent runs wrote them. The code shown on the page is the code that runs.
  const TESTS = [
    { id: "T1", runs: [1, 2], name: "checkout page loads", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-mug"); page.click("#to-shipping");
      expect(page.text("h1")).toContain("Checkout"); } },
    { id: "T2", runs: [1], name: "discount can be applied", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-tee"); page.fill("#code", "SAVE10"); page.click("#apply-code");
      expect(page.isVisible("#total")).toBeTruthy(); } },
    { id: "T3", runs: [1, 2], name: "customer can place an order", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-mug"); page.click("#to-shipping"); page.fill("#zip", "90210");
      page.click("#to-payment"); page.fill("#card", "9111 1111 1111 1111"); page.click("#pay");
      expect(page.text("#status")).toContain("Order placed"); } },
    { id: "T4", runs: [1, 2], name: "search endpoint responds", fn: ({ load, expect }) => {
      const res = load("/api/search", 200);
      expect(res.status.every((s) => s === 200)).toBe(true); } },
    { id: "T5", runs: [1], name: "cart total includes tax", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-mug"); page.click("#add-tee");
      expect(page.text("#total")).toBe("$39.96"); } },
    { id: "T6", runs: [1], name: "discount total is right", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-tee"); page.click("#add-tee"); page.fill("#code", "SAVE10"); page.click("#apply-code");
      expect(page.text("#total")).toBe("$45.00"); } },
    { id: "T7", runs: [2], name: "discount and tax are computed in order", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-tee"); page.click("#add-tee"); page.fill("#code", "SAVE10"); page.click("#apply-code");
      expect(page.text("#total")).toBe("$48.60"); } },
    { id: "T8", runs: [2], name: "invalid card is refused", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-cap"); page.click("#to-shipping"); page.fill("#zip", "10001");
      page.click("#to-payment"); page.fill("#card", "9000"); page.click("#pay");
      expect(page.text("#status")).toContain("declined"); } },
    { id: "T9", runs: [2], name: "quantity change updates subtotal", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-mug"); page.fill("#qty-mug", "3");
      expect(page.text("#subtotal")).toBe("$36.00"); } },
    { id: "T10", runs: [2], name: "search p95 stays under budget", fn: ({ load, expect, budget }) => {
      const res = load("/api/search", 200);
      expect(res.p95).toBeLessThan(budget); // the agent chose 2000 ms
    } },
    { id: "T11", runs: [2], name: "confirmation shows an order id", fn: ({ page, expect }) => {
      page.goto("/cart"); page.click("#add-tee"); page.click("#to-shipping"); page.fill("#zip", "60601");
      page.click("#to-payment"); page.fill("#card", "9222 2222 2222 2222"); page.click("#pay");
      expect(page.text("#order-id")).toMatch(/^9\d{5}$/); } },
  ];
  let budget = 2000;
  function runOne(t, F) {
    try { t.fn({ page: makePage(F), load: makeLoad(F), expect, budget }); return { pass: true }; } catch (e) { return { pass: false, msg: e.message }; }
  }
  // Run every test on the clean app and on each single-fault copy.
  let RESULTS = [];
  const runAll = () => (RESULTS = TESTS.map((t) => ({ t, clean: runOne(t, new Set()), per: Object.fromEntries(FAULTS.map((f) => [f.id, runOne(t, new Set([f.id]))])) })));
  const catches = (r, fid) => r.clean.pass && !r.per[fid].pass;
  function suite(run) {
    const rs = RESULTS.filter((r) => run === 0 || r.t.runs.includes(run));
    const caught = FAULTS.filter((f) => rs.some((r) => catches(r, f.id)));
    const vacuous = rs.filter((r) => r.clean.pass && !FAULTS.some((f) => catches(r, f.id)));
    const broken = rs.filter((r) => !r.clean.pass);
    return { rs, caught, vacuous, broken };
  }
  function latencySvg() {
    const a = makeLoad(new Set())("/api/search", 200), b = makeLoad(new Set(["F4"]))("/api/search", 200);
    const W = 560, H = 150, L = 30, B = 26, bins = 24, max = 1200, bw = max / bins;
    const hist = (lat) => { const h = Array(bins).fill(0); lat.forEach((v) => h[Math.min(bins - 1, Math.floor(v / bw))]++); return h; };
    const ha = hist(a.lat), hb = hist(b.lat), top = Math.max(...ha, ...hb);
    const x = (v) => L + (v / max) * (W - L - 10), y = (c) => H - B - (c / top) * (H - B - 10);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Search latency histograms">`;
    [0, 300, 600, 900, 1200].forEach((v) => (s += `<text x="${x(v)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${v} ms</text>`));
    ha.forEach((c, i) => (s += `<rect x="${x(i * bw) + 1}" y="${y(c)}" width="${(W - L - 10) / bins / 2 - 1}" height="${H - B - y(c)}" fill="#2f5bea"/>`));
    hb.forEach((c, i) => (s += `<rect x="${x(i * bw) + (W - L - 10) / bins / 2}" y="${y(c)}" width="${(W - L - 10) / bins / 2 - 1}" height="${H - B - y(c)}" fill="#c08a2c"/>`));
    [[a.p95, "#2f5bea"], [b.p95, "#c08a2c"]].forEach(([p, c]) => (s += `<line x1="${x(p)}" x2="${x(p)}" y1="8" y2="${H - B}" stroke="${c}" stroke-dasharray="4 3"/>`));
    s += `<line x1="${x(400)}" x2="${x(400)}" y1="8" y2="${H - B}" stroke="#b3261e"/><text x="${x(400) + 4}" y="18" font-size="11" fill="#b3261e">400 ms budget</text>`;
    return { svg: s + "</svg>", p95a: a.p95, p95b: b.p95 };
  }

  let run = 1;
  const $ = (id) => document.getElementById(id);
  function render() {
    runAll(); $("at-budget-v").textContent = budget;
    const S = suite(run);
    $("at-tabs").innerHTML = [[1, "Agent run 1 (synthetic)"], [2, "Agent run 2 (synthetic)"], [0, "Both runs together"]].map(([k, n]) => `<button class="${k === run ? "on" : ""}" data-k="${k}">${n}</button>`).join("");
    $("at-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { run = +b.dataset.k; render(); }));
    $("at-stats").innerHTML = `<div class="card"><div class="label">Planted faults caught</div><div class="stat">${S.caught.length}/${FAULTS.length}</div><div class="note">${S.rs.length} tests in this suite</div></div>
      <div class="card"><div class="label">Tests that pass but catch nothing</div><div class="stat" style="color:${S.vacuous.length ? "var(--warn)" : "var(--good)"}">${S.vacuous.length}</div><div class="note">${S.vacuous.map((r) => r.t.id).join(", ") || "none"}</div></div>
      <div class="card"><div class="label">Tests that fail on the clean app</div><div class="stat" style="color:${S.broken.length ? "var(--bad)" : "var(--good)"}">${S.broken.length}</div><div class="note">${S.broken.length ? S.broken.map((r) => `${r.t.id}: ${esc(r.clean.msg)}`).join("; ") + ". A red run here means nothing." : "none"}</div></div>`;
    const cell = (r, res, fid) => {
      if (!fid) return res.pass ? '<span class="pill good">pass</span>' : `<span class="pill bad" title="${esc(res.msg)}">fails</span>`;
      if (!r.clean.pass) return '<span class="note">n/a</span>';
      return res.pass ? '<span class="note">missed</span>' : `<span class="pill good" title="${esc(res.msg)}">caught</span>`;
    };
    $("at-matrix").innerHTML = `<div class="tablewrap"><table><tr><th>Test</th><th>Clean app</th>${FAULTS.map((f) => `<th title="${esc(f.what)}">${f.id}</th>`).join("")}</tr>
      ${S.rs.map((r) => `<tr><td><details><summary><span class="mono">${r.t.id}</span> ${esc(r.t.name)}</summary><pre style="margin:6px 0 0;font-size:12px;white-space:pre-wrap">${esc(r.t.fn.toString())}</pre>${!r.clean.pass ? `<div class="small err">On the clean app: ${esc(r.clean.msg)}</div>` : ""}</details></td><td>${cell(r, r.clean)}</td>${FAULTS.map((f) => `<td>${cell(r, r.per[f.id], f.id)}</td>`).join("")}</tr>`).join("")}</table></div>`;
    $("at-faults").innerHTML = FAULTS.map((f) => { const by = S.rs.filter((r) => catches(r, f.id)).map((r) => r.t.id); return `<div class="case ${by.length ? "pass" : "fail"}"><div class="meta"><b>${f.id}</b> · ${esc(f.name)} ${by.length ? `<span class="pill good">caught by ${by.join(", ")}</span>` : '<span class="pill bad">no test catches it</span>'}</div><div class="small">${esc(f.what)}</div></div>`; }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const L = latencySvg();
    $("at-lat").innerHTML = `<div class="label">/api/search latency, 200 requests: clean app (blue) vs F4 (amber)</div>${L.svg}<div class="small note">p95 is ${L.p95a} ms on the clean app and ${L.p95b} ms with F4. Every request still returns 200, so a status-only check (T4) cannot see it, and the 2,000 ms budget the agent gave T10 is too loose. Move the T10 budget slider to see where it starts to catch F4, and where it starts failing on the clean app.</div>`;
    $("at-faultlist").innerHTML = FAULTS.map((f) => `<div class="small" style="margin:3px 0"><b>${f.id}</b> ${esc(f.name)}: ${esc(f.what)}</div>`).join("");
    $("at-budget").oninput = () => { budget = +$("at-budget").value; render(); };
    render();
  });
})();
