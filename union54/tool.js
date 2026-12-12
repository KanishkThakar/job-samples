/* Card lifecycle test suite (demo). Scripted sandbox flows for issue, fund, freeze, authorization, partial reversal,
   settlement and refund, with planted edge cases (duplicate webhooks, a currency mismatch, FX rounding, settlement
   above the hold, a frozen card). A reference ledger computes the expected state after every event; each flow also
   carries a hand-written final state as a check on the reference. Two synthetic engine releases are run through the
   suite and compared step by step in integer cents. Card ids, amounts and rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const toMinor = (s) => { const m = String(s).trim().match(/^(-?)(\d+)(?:\.(\d{1,2}))?$/); if (!m) throw new Error(`bad amount "${s}"`); return (m[1] ? -1 : 1) * (+m[2] * 100 + +((m[3] || "0") + "0").slice(0, 2)); };
  const fmt = (c) => (c < 0 ? "-" : "") + Math.floor(Math.abs(c) / 100) + "." + String(Math.abs(c) % 100).padStart(2, "0");
  // USD minor units for a foreign amount: integer maths, rate to 6 decimals, round half up.
  const conv = (minor, rate) => Math.floor((minor * Math.round(rate * 1e6) + 500000) / 1e6);
  const E = (ev, type, more) => ({ ev, type, ...more });
  const FLOWS = [
    { id: "F1", name: "Issue, authorize, settle", events: [E("e1", "fund", { amount: "100.00" }), E("e2", "issue"), E("e3", "auth", { id: "A1", amount: "25.00", ccy: "USD" }), E("e4", "settle", { id: "A1", amount: "25.00", ccy: "USD" })],
      expect: { balance: "75.00", held: "0.00", status: "active" } },
    { id: "F2", name: "Freeze blocks new spend, not earlier settlements", events: [E("e1", "fund", { amount: "50.00" }), E("e2", "issue"), E("e3", "auth", { id: "A1", amount: "20.00", ccy: "USD" }), E("e4", "freeze"), E("e5", "auth", { id: "A2", amount: "5.00", ccy: "USD" }), E("e6", "settle", { id: "A1", amount: "20.00", ccy: "USD" })],
      expect: { balance: "30.00", held: "0.00", status: "frozen", declines: 1 } },
    { id: "F3", name: "Partial reversal of a EUR authorization", events: [E("e1", "fund", { amount: "200.00" }), E("e2", "issue"), E("e3", "auth", { id: "A1", amount: "74.99", ccy: "EUR", rate: 1.0837 }), E("e4", "reverse", { id: "A1", amount: "19.99", ccy: "EUR" }), E("e5", "settle", { id: "A1", amount: "55.00", ccy: "EUR", rate: 1.0851 })],
      expect: { balance: "140.32", held: "0.00", status: "active" } },
    { id: "F4", name: "Duplicate webhooks", events: [E("e1", "fund", { amount: "100.00" }), E("e2", "issue"), E("e3", "auth", { id: "A1", amount: "40.00", ccy: "USD" }), E("e3", "auth", { id: "A1", amount: "40.00", ccy: "USD" }), E("e4", "settle", { id: "A1", amount: "40.00", ccy: "USD" }), E("e4", "settle", { id: "A1", amount: "40.00", ccy: "USD" })],
      expect: { balance: "60.00", held: "0.00", status: "active" } },
    { id: "F5", name: "Settlement in a different currency from the authorization", events: [E("e1", "fund", { amount: "100.00" }), E("e2", "issue"), E("e3", "auth", { id: "A1", amount: "30.00", ccy: "EUR", rate: 1.08 }), E("e4", "settle", { id: "A1", amount: "25.80", ccy: "GBP", rate: 1.27 })],
      expect: { balance: "100.00", held: "32.40", status: "active", exceptions: 1 } },
    { id: "F6", name: "Declined for funds, then a refund", events: [E("e1", "fund", { amount: "30.00" }), E("e2", "issue"), E("e3", "auth", { id: "A1", amount: "25.00", ccy: "USD" }), E("e4", "auth", { id: "A2", amount: "10.00", ccy: "USD" }), E("e5", "settle", { id: "A1", amount: "25.00", ccy: "USD" }), E("e6", "refund", { amount: "12.50", ccy: "USD" })],
      expect: { balance: "17.50", held: "0.00", status: "active", declines: 1 } },
    { id: "F7", name: "Settlement above the authorized amount", events: [E("e1", "fund", { amount: "100.00" }), E("e2", "issue"), E("e3", "auth", { id: "A1", amount: "40.00", ccy: "USD" }), E("e4", "settle", { id: "A1", amount: "46.00", ccy: "USD" })],
      expect: { balance: "54.00", held: "0.00", status: "active" } },
  ];

  // One engine, with switches for the bugs each synthetic release ships with. The reference has none switched on.
  const BUGS = {
    dupWebhook: "processes a webhook again when its event id repeats",
    pieceRounding: "converts a partial reversal and the settled remainder separately at the auth rate, instead of releasing whatever is left of the hold",
    mismatchPosts: "posts a settlement whose currency differs from the authorization",
    domesticReleaseSettled: "on USD settlements, releases the settled amount from the hold instead of the hold itself",
    frozenBlocksSettle: "rejects settlements while the card is frozen",
  };
  const ENGINES = { "Reference ledger": {}, "Engine v1 (synthetic)": { dupWebhook: 1, pieceRounding: 1, mismatchPosts: 1 }, "Engine v2 (synthetic)": { domesticReleaseSettled: 1, frozenBlocksSettle: 1 } };
  function run(flow, bug) {
    const st = { status: "none", balance: 0, held: 0, declines: 0, exceptions: 0, holds: {} }, seen = new Set(), steps = [];
    for (const e of flow.events) {
      let note = "";
      if (seen.has(e.ev) && !bug.dupWebhook) note = "duplicate event id, ignored";
      else {
        seen.add(e.ev);
        const h = st.holds[e.id];
        switch (e.type) {
          case "fund": st.balance += toMinor(e.amount); break;
          case "issue": st.status = "active"; break;
          case "freeze": st.status = "frozen"; break;
          case "unfreeze": st.status = "active"; break;
          case "auth": {
            const amt = toMinor(e.amount), usd = e.ccy === "USD" ? amt : conv(amt, e.rate);
            if (st.status !== "active") { st.declines++; note = "declined: card " + st.status; break; }
            if (usd > st.balance - st.held) { st.declines++; note = "declined: insufficient funds"; break; }
            st.held += usd; st.holds[e.id] = { usd, amt, ccy: e.ccy, rate: e.rate || 1 }; note = `hold ${fmt(usd)}`; break;
          }
          case "reverse": {
            if (!h) { note = "no such authorization"; break; }
            const v = toMinor(e.amount), rest = h.amt - v;
            const release = h.ccy === "USD" ? v : bug.pieceRounding ? conv(v, h.rate) : h.usd - conv(rest, h.rate);
            h.usd -= release; h.amt = rest; st.held -= release; note = `released ${fmt(release)}`; break;
          }
          case "settle": {
            if (!h) { note = "no such authorization"; break; }
            if (bug.frozenBlocksSettle && st.status === "frozen") { st.exceptions++; note = "rejected: card frozen"; break; }
            if (e.ccy !== h.ccy && !bug.mismatchPosts) { st.exceptions++; note = `exception: settles in ${e.ccy}, authorized in ${h.ccy}; hold kept`; break; }
            const amt = toMinor(e.amount), usd = e.ccy === "USD" ? amt : conv(amt, e.rate);
            let release = h.usd;
            if (bug.pieceRounding && h.ccy !== "USD") release = conv(amt, h.rate);
            if (bug.domesticReleaseSettled && e.ccy === "USD") release = usd;
            st.balance -= usd; st.held -= release; h.usd -= release; if (h.usd === 0) delete st.holds[e.id];
            note = `posted ${fmt(usd)}, released ${fmt(release)}`; break;
          }
          case "refund": st.balance += e.ccy === "USD" ? toMinor(e.amount) : conv(toMinor(e.amount), e.rate); break;
          default: note = "unknown event type";
        }
      }
      steps.push({ e, note, s: { status: st.status, balance: st.balance, held: st.held, available: st.balance - st.held, declines: st.declines, exceptions: st.exceptions } });
    }
    return steps;
  }
  const KEYS = ["balance", "held", "available", "status", "declines", "exceptions"];
  const same = (a, b) => KEYS.every((k) => a[k] === b[k]);
  function checkExpect(flow, final) { // hand-written final state vs the reference engine
    const want = { declines: 0, exceptions: 0, ...flow.expect };
    return Object.entries(want).filter(([k, v]) => (typeof v === "string" && /^-?\d/.test(v) ? toMinor(v) : v) !== final[k]).map(([k, v]) => `${k}: written ${v}, reference ${typeof final[k] === "number" && k !== "declines" && k !== "exceptions" ? fmt(final[k]) : final[k]}`);
  }
  function suite(flows, eng) {
    return flows.map((f) => {
      const ref = run(f, {}), got = run(f, ENGINES[eng]);
      const div = got.findIndex((x, i) => !same(x.s, ref[i].s));
      const neg = got.some((x) => x.s.held < 0);
      return { f, ref, got, div, pass: div < 0, neg, expectErr: checkExpect(f, ref[ref.length - 1].s) };
    });
  }
  const show = (s, k) => (["balance", "held", "available"].includes(k) ? fmt(s[k]) : s[k]);
  let FL = FLOWS.map((f) => JSON.parse(JSON.stringify(f)));
  function render(eng) {
    const all = Object.keys(ENGINES).map((n) => [n, suite(FL, n)]);
    const res = all.find(([n]) => n === eng)[1];
    document.getElementById("u5-matrix").innerHTML = `<div class="tablewrap"><table><tr><th>Flow</th>${all.map(([n]) => `<th>${esc(n)}</th>`).join("")}<th>Hand-written final state</th></tr>${FL.map((f, i) => `<tr><td class="small"><b>${esc(f.id)}</b> ${esc(f.name)}</td>${all.map(([, r]) => `<td>${r[i].pass ? '<span class="pill good">pass</span>' : `<span class="pill bad">fails at step ${r[i].div + 1}</span>`}</td>`).join("")}<td class="small">${res[i].expectErr.length ? `<span class="pill bad">differs</span> ${esc(res[i].expectErr.join("; "))}` : '<span class="pill good">matches reference</span>'}</td></tr>`).join("")}<tr><td><b>Flows passed</b></td>${all.map(([, r]) => `<td class="mono"><b>${r.filter((x) => x.pass).length}/${r.length}</b></td>`).join("")}<td></td></tr></table></div>`;
    const bugs = ENGINES[eng];
    document.getElementById("u5-bugs").innerHTML = Object.keys(bugs).length ? `<div class="small">Bugs planted in this synthetic release: ${Object.keys(bugs).map((b) => `<span class="pill warn">${esc(BUGS[b])}</span>`).join(" ")}</div>` : '<div class="small">The reference ledger: holds are released whole at settlement, partial reversals release whatever the remaining authorization no longer needs, repeated event ids are ignored, and a settlement in another currency goes to an exception queue.</div>';
    document.getElementById("u5-flows").innerHTML = res.map((r) => `<div class="case ${r.pass ? "pass" : "fail"}"><div class="meta"><b>${esc(r.f.id)}</b> · ${esc(r.f.name)} ${r.pass ? '<span class="pill good">matches the reference at every step</span>' : `<span class="pill bad">first divergence at step ${r.div + 1}</span>`}${r.neg ? ' <span class="pill bad">held went negative</span>' : ""}</div>
      <div class="tablewrap" style="margin-top:6px"><table><tr><th>#</th><th>Event</th><th>Expected balance · held · available</th><th>This release</th><th>Note</th></tr>${r.got.map((x, i) => { const ok = same(x.s, r.ref[i].s); const d = r.ref[i].s; return `<tr style="${ok ? "" : "background:var(--bad-soft)"}"><td class="mono">${i + 1}</td><td class="small mono">${esc(x.e.ev)} ${esc(x.e.type)}${x.e.id ? " " + esc(x.e.id) : ""}${x.e.amount ? " " + esc(x.e.amount) + " " + esc(x.e.ccy || "USD") : ""}${x.e.rate ? " @" + x.e.rate : ""}</td><td class="mono small">${fmt(d.balance)} · ${fmt(d.held)} · ${fmt(d.available)}${d.status !== "active" ? " · " + d.status : ""}</td><td class="mono small">${ok ? "same" : KEYS.filter((k) => x.s[k] !== d[k]).map((k) => `${k} ${show(x.s, k)}${typeof x.s[k] === "number" && ["balance", "held", "available"].includes(k) ? ` (${x.s[k] - d[k] > 0 ? "+" : ""}${x.s[k] - d[k]} ¢)` : ""}`).join(", ")}</td><td class="small note">${esc(x.note || r.ref[i].note)}</td></tr>`; }).join("")}</table></div></div>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(ENGINES); let cur = names[names.length - 1];
    const tabs = document.getElementById("u5-tabs"), ta = document.getElementById("u5-json"), msg = document.getElementById("u5-msg");
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); };
    tabs.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; cur = t.dataset.n; drawTabs(); render(cur); };
    ta.value = JSON.stringify(FL, null, 1);
    document.getElementById("u5-go").onclick = () => {
      try { const v = JSON.parse(ta.value); if (!Array.isArray(v)) throw new Error("expected a list of flows"); v.forEach((f) => { if (!f.id || !Array.isArray(f.events)) throw new Error("each flow needs an id and events"); f.expect = f.expect || {}; f.events.forEach((e) => { if (e.amount != null) toMinor(e.amount); }); }); FL = v; msg.textContent = ""; render(cur); }
      catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    document.getElementById("u5-reset").onclick = () => { FL = FLOWS.map((f) => JSON.parse(JSON.stringify(f))); ta.value = JSON.stringify(FL, null, 1); msg.textContent = ""; render(cur); };
    drawTabs(); render(cur);
  });
})();
