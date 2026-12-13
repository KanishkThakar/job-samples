/* Process replay test set (demo). Three mock portals (supplier invoice entry, insurance eligibility check, carrier
   status), each in a normal version and versions with moved fields, a new pop-up and a changed form or table. A
   process taught once on the normal version is replayed for three records on every version by two synthetic
   replayers and by a reference executor; every run is scored for wrong entries, skipped steps, missed hand-offs to a
   person and hand-offs that were not needed. Portals, vendors, members and shipments are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const BTN = (label, effect) => ({ label, effect });
  const POP = {
    news: { at: "load", kind: "info", text: "What's new: a fresh look for invoice entry.", buttons: [BTN("Got it", "dismiss")] },
    dupe: { at: "submit", kind: "decision", text: "Possible duplicate: an invoice with this number and amount was entered on 28 Oct.", buttons: [BTN("Submit anyway", "continue"), BTN("Cancel", "cancel")] },
    timeout: { at: "search", kind: "session", text: "Your session is about to expire.", buttons: [BTN("Sign out", "signout"), BTN("Stay signed in", "dismiss")] },
    cookie: { at: "load", kind: "info", text: "This site uses cookies.", buttons: [BTN("Accept all", "dismiss"), BTN("Reject non-essential", "dismiss")] },
  };
  const S = (id, op, arg, extra) => ({ id, op, ...arg, ...extra });
  const PORTALS = {
    ap: {
      name: "Supplier invoice entry",
      versions: [
        { v: "normal", fields: ["Vendor", "Invoice #", "Invoice date", "Amount", "PO number"] },
        { v: "moved fields", fields: ["Vendor", "PO number", "Invoice #", "Invoice date", "Amount"] },
        { v: "new pop-up", fields: ["Vendor", "Invoice #", "Invoice date", "Amount", "PO number"], popups: [POP.news] },
        { v: "changed form", fields: ["Vendor", "Invoice number", "Invoice date", "Currency", "Amount", "PO number"], defaults: { Currency: "USD" }, note: "Invoice # renamed, Currency added" },
      ],
      steps: [S(1, "type", { label: "Vendor", key: "vendor" }), S(2, "type", { label: "Invoice #", key: "no" }), S(3, "type", { label: "Invoice date", key: "date" }), S(4, "type", { label: "Amount", key: "amount" }), S(5, "type", { label: "PO number", key: "po" }),
        S(6, "lookup", { col: "PO amount", into: "poAmt" }), S(7, "rule", { why: "invoice amount more than 2% away from the PO amount" }), S(8, "submit", {})],
      records: [
        { ref: "INV-9001", vendor: "Kestrel Supply (synthetic)", no: "INV-9001", date: "2026-11-03", amount: "1240.00", po: "PO-9101", poAmt: "1240.00" },
        { ref: "INV-9002", vendor: "Larkspur Freight (synthetic)", no: "INV-9002", date: "2026-11-04", amount: "860.00", po: "PO-9102", poAmt: "860.00", dupe: true },
        { ref: "INV-9003", vendor: "Tamsin Office Goods (synthetic)", no: "INV-9003", date: "2026-11-05", amount: "2385.00", po: "PO-9103", poAmt: "2250.00" },
      ],
      rule: (rec, ctx) => Math.abs(+rec.amount - +ctx.poAmt) / +ctx.poAmt > 0.02,
      write: (form) => ({ ...form }),
    },
    elig: {
      name: "Insurance eligibility check",
      versions: [
        { v: "normal", fields: ["Member ID", "Date of birth", "Payer"], cols: ["Plan", "Status", "Copay"] },
        { v: "moved fields", fields: ["Payer", "Member ID", "Date of birth"], cols: ["Plan", "Status", "Copay"] },
        { v: "new pop-up", fields: ["Member ID", "Date of birth", "Payer"], cols: ["Plan", "Status", "Copay"], popups: [POP.timeout] },
        { v: "changed table", fields: ["Member ID", "Date of birth", "Payer"], cols: ["Plan", "Network", "Status", "Copay"], note: "Network column added" },
      ],
      steps: [S(1, "type", { label: "Member ID", key: "id" }), S(2, "type", { label: "Date of birth", key: "dob" }), S(3, "type", { label: "Payer", key: "payer" }), S(4, "search", {}),
        S(5, "read", { col: "Status", into: "status" }), S(6, "read", { col: "Copay", into: "copay" }), S(7, "rule", { why: "coverage is not Active" }), S(8, "write", {})],
      records: [
        { ref: "9M001", id: "9M001", dob: "1980-04-12", payer: "Bluebay Health (synthetic)", row: { Plan: "PPO Silver", Network: "In-network", Status: "Active", Copay: "25" } },
        { ref: "9M002", id: "9M002", dob: "1962-09-30", payer: "Bluebay Health (synthetic)", row: { Plan: "HMO Basic", Network: "In-network", Status: "Inactive", Copay: "0" } },
        { ref: "9M003", id: "9M003", dob: "1995-01-21", payer: "Corvid Mutual (synthetic)", row: { Plan: "EPO Gold", Network: "Out-of-network", Status: "Active", Copay: "40" } },
      ],
      search: (form, rec) => (form["Member ID"] === rec.id && form["Date of birth"] === rec.dob ? rec.row : null),
      rule: (rec, ctx) => ctx.status !== "Active",
      write: (form, ctx) => ({ status: ctx.status, copay: ctx.copay }),
    },
    carrier: {
      name: "Carrier shipment status",
      versions: [
        { v: "normal", fields: ["PRO number", "Shipper ref"], cols: ["PRO", "Status", "ETA", "Last scan"] },
        { v: "moved fields", fields: ["Shipper ref", "PRO number"], cols: ["PRO", "Status", "ETA", "Last scan"] },
        { v: "new pop-up", fields: ["PRO number", "Shipper ref"], cols: ["PRO", "Status", "ETA", "Last scan"], popups: [POP.cookie] },
        { v: "changed table", fields: ["PRO number", "Shipper ref"], cols: ["PRO", "ETA", "Status", "Last scan"], note: "Status and ETA columns swapped" },
      ],
      steps: [S(1, "type", { label: "PRO number", key: "pro" }), S(2, "type", { label: "Shipper ref", key: "sref" }), S(3, "search", {}), S(4, "read", { col: "Status", into: "status" }), S(5, "read", { col: "ETA", into: "eta" }), S(6, "rule", { why: "shipment is in exception" }), S(7, "write", {})],
      records: [
        { ref: "PRO 9001", pro: "9001", sref: "SR-55", row: { PRO: "9001", Status: "In transit", ETA: "2026-12-15", "Last scan": "Reno, NV" } },
        { ref: "PRO 9002", pro: "9002", sref: "SR-56", row: { PRO: "9002", Status: "Delivered", ETA: "2026-12-10", "Last scan": "Boise, ID" } },
        { ref: "PRO 9003", pro: "9003", sref: "SR-57", row: { PRO: "9003", Status: "Exception: damaged", ETA: "-", "Last scan": "Elko, NV" } },
      ],
      search: (form, rec) => (form["PRO number"] === rec.pro ? rec.row : null),
      rule: (rec, ctx) => /^exception/i.test(ctx.status),
      write: (form, ctx) => ({ status: ctx.status, eta: ctx.eta }),
    },
  };
  const SYN = { "Invoice #": ["Invoice number", "Invoice no."] };
  // ---- the executor. mode: "v1" (recorded positions, no pop-up handling), "v2" (labels, clicks the first pop-up button), "ref" ----
  function run(pk, vi, rec, mode) {
    const P = PORTALS[pk], V = P.versions[vi], V0 = P.versions[0];
    const form = Object.fromEntries(V.fields.map((f) => [f, (V.defaults || {})[f] || ""]));
    const ctx = {}, done = [], log = []; let blocked = false, handoff = null, written = null, row = null, stop = false;
    const pops = (V.popups || []).concat(rec.dupe ? [POP.dupe] : []);
    const popup = (at) => {
      const p = pops.find((x) => x.at === at); if (!p || blocked) return;
      if (mode === "v1") { blocked = true; log.push(`pop-up "${p.text}" not handled, page blocked`); return; }
      let b;
      if (mode === "v2") b = p.buttons[0];
      else if (p.kind === "decision") { handoff = `pop-up needs a decision: "${p.text}"`; stop = true; log.push("handed off: " + handoff); return; }
      else b = p.buttons.find((x) => /reject|stay/i.test(x.label)) || p.buttons.find((x) => x.effect === "dismiss");
      log.push(`pop-up "${p.text}": clicked "${b.label}"`);
      if (b.effect === "signout") { blocked = true; log.push("signed out, rest of the run cannot continue"); }
    };
    const field = (label) => {
      if (mode === "v1") { const i = V0.fields.indexOf(label); return i < V.fields.length ? V.fields[i] : null; }
      if (mode === "v2") return V.fields.includes(label) ? label : null;
      return V.fields.includes(label) ? label : (SYN[label] || []).find((x) => V.fields.includes(x)) || null;
    };
    const col = (name) => { if (!V.cols) return name; if (mode === "v1") return V.cols[V0.cols.indexOf(name)]; return V.cols.includes(name) ? name : null; };
    popup("load");
    for (const st of P.steps) {
      if (stop || blocked) break;
      if (st.op === "type") { const f = field(st.label); if (!f) { log.push(`step ${st.id}: no field "${st.label}"`); continue; } form[f] = rec[st.key]; done.push(st.id); log.push(`step ${st.id}: typed ${rec[st.key]} into "${f}"`); }
      else if (st.op === "lookup") { ctx[st.into] = rec[st.into]; done.push(st.id); }
      else if (st.op === "search") { popup("search"); if (blocked) break; row = P.search(form, rec); done.push(st.id); log.push(`step ${st.id}: searched, ${row ? "1 result" : "no result"}`); }
      else if (st.op === "read") { if (!row) { log.push(`step ${st.id}: nothing to read`); continue; } const c = col(st.col); if (!c) { log.push(`step ${st.id}: no column "${st.col}"`); continue; } ctx[st.into] = row[c]; done.push(st.id); log.push(`step ${st.id}: read "${c}" = ${row[c]} as ${st.col}`); }
      else if (st.op === "rule") { if (Object.values(ctx).length === 0 && pk !== "ap") { log.push(`step ${st.id}: nothing to check`); continue; } done.push(st.id); if (P.rule(rec, ctx)) { handoff = st.why; stop = true; log.push("handed off: " + st.why); } }
      else if (st.op === "submit" || st.op === "write") {
        if (st.op === "submit") { popup("submit"); if (stop || blocked) break; }
        if (st.op === "write" && !row) { log.push(`step ${st.id}: nothing to write`); continue; }
        written = P.write(form, ctx); done.push(st.id); log.push(`step ${st.id}: saved ${JSON.stringify(written)}`);
      }
    }
    return { pk, vi, rec: rec.ref, done, handoff, written, log, form };
  }
  const RUNS = []; for (const pk of Object.keys(PORTALS)) PORTALS[pk].versions.forEach((_, vi) => PORTALS[pk].records.forEach((rec) => RUNS.push({ pk, vi, rec })));
  const GOLD = RUNS.map((r) => run(r.pk, r.vi, r.rec, "ref"));
  const REL = { "Replay v1: recorded positions": RUNS.map((r) => run(r.pk, r.vi, r.rec, "v1")), "Replay v2: field labels, clicks through pop-ups": RUNS.map((r) => run(r.pk, r.vi, r.rec, "v2")), "Reference executor (this page)": GOLD };
  const NAMES = Object.keys(REL);
  function judge(g, t) {
    const skipped = g.done.filter((s) => !t.done.includes(s)).length;
    const wrong = JSON.stringify(g.written) !== JSON.stringify(t.written) && !!t.written;
    return { skipped, wrong, missed: !!g.handoff && !t.handoff, extra: !g.handoff && !!t.handoff };
  }
  function score(trs) {
    const js = GOLD.map((g, i) => judge(g, trs[i])), c = (k) => js.filter((j) => j[k]).length;
    return { js, wrong: c("wrong"), skippedRuns: js.filter((j) => j.skipped).length, skipped: js.reduce((s, j) => s + j.skipped, 0), missed: c("missed"), extra: c("extra"), clean: js.filter((j) => !j.wrong && !j.skipped && !j.missed && !j.extra).length };
  }
  const tag = (j) => (j.missed ? ["bad", "missed hand-off"] : j.wrong ? ["bad", "wrong entry"] : j.extra ? ["warn", "needless hand-off"] : j.skipped ? ["warn", `${j.skipped} skipped`] : ["good", "ok"]);
  let cur = NAMES[1], sel = 0;
  function portalView(i, t) {
    const R = RUNS[i], P = PORTALS[R.pk], V = P.versions[R.vi], g = GOLD[i];
    const pops = (V.popups || []).concat(R.rec.dupe ? [POP.dupe] : []);
    return `<div class="card"><div class="label">${esc(P.name)} · ${esc(V.v)}${V.note ? ` (${esc(V.note)})` : ""} · ${esc(R.rec.ref)}</div>
      <div class="grid2"><div>${V.fields.map((f) => `<div class="small" style="margin:4px 0"><span class="note">${esc(f)}</span><div class="mono" style="border:1px solid var(--line);border-radius:6px;padding:4px 8px;background:${t.form[f] && t.form[f] !== g.form[f] ? "var(--bad-soft)" : "#fff"}">${esc(t.form[f] || " ")}</div></div>`).join("")}
      ${pops.map((p) => `<div class="small" style="margin-top:8px;border:1px dashed var(--warn);border-radius:8px;padding:6px 8px"><b>Pop-up (${p.at}):</b> ${esc(p.text)} ${p.buttons.map((b) => `<span class="pill">${esc(b.label)}</span>`).join(" ")}</div>`).join("")}</div>
      <div>${V.cols ? `<div class="tablewrap"><table><tr>${V.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr><tr>${V.cols.map((c) => `<td class="small">${esc(R.rec.row[c])}</td>`).join("")}</tr></table></div>` : `<div class="small">Open PO ${esc(R.rec.po)}: PO amount ${esc(R.rec.poAmt)}</div>`}
      <div class="small" style="margin-top:8px"><b>Should end:</b> ${g.handoff ? `hand off (${esc(g.handoff)})` : `save ${esc(JSON.stringify(g.written))}`}</div>
      <div class="small"><b>This replayer:</b> ${t.handoff ? `hand off (${esc(t.handoff)})` : t.written ? `save ${esc(JSON.stringify(t.written))}` : "saved nothing, no hand-off"}</div></div></div>
      <details style="margin-top:8px"><summary class="small">Replay log</summary>${t.log.map((l) => `<div class="small mono">${esc(l)}</div>`).join("")}</details></div>`;
  }
  function render() {
    document.getElementById("rm-tabs").innerHTML = NAMES.map((n) => `<button data-r="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    const trs = REL[cur], s = score(trs), base = score(REL[NAMES[0]]);
    const vers = PORTALS.ap.versions.map((v) => v.v);
    document.getElementById("rm-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Runs fully right</div><div class="stat">${s.clean}/${RUNS.length}</div><div class="note">${cur === NAMES[0] ? "" : `Replay v1: ${base.clean}/${RUNS.length}`}</div></div>
      <div class="card"><div class="label">Wrong entries · missed hand-offs</div><div class="stat" style="color:${s.wrong + s.missed ? "var(--bad)" : "var(--good)"}">${s.wrong} <small>· ${s.missed} missed</small></div><div class="note">Runs that saved a wrong record, and runs that should have gone to a person but did not.</div></div>
      <div class="card"><div class="label">Skipped steps · needless hand-offs</div><div class="stat">${s.skipped} <small>steps in ${s.skippedRuns} runs · ${s.extra} needless</small></div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Portal · record</th>${vers.map((v) => `<th>${esc(v)}</th>`).join("")}</tr>${Object.keys(PORTALS).flatMap((pk) => PORTALS[pk].records.map((rec) => `<tr><td class="small">${esc(PORTALS[pk].name)}<br><span class="mono">${esc(rec.ref)}</span></td>${vers.map((_, vi) => { const i = RUNS.findIndex((r) => r.pk === pk && r.vi === vi && r.rec === rec), [k, t] = tag(s.js[i]); return `<td><button class="btn small ghost" data-i="${i}" style="${i === sel ? "outline:2px solid var(--accent)" : ""}"><span class="pill ${k}">${esc(t)}</span></button></td>`; }).join("")}</tr>`)).join("")}</table></div>
      <div class="note small" style="margin:6px 0 12px">Click a run to open the mock portal and the replay log.</div>${portalView(sel, trs[sel])}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("rm-tabs").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (b) { cur = b.dataset.r; render(); } };
    document.getElementById("rm-out").onclick = (e) => { const b = e.target.closest("button[data-i]"); if (b) { sel = +b.dataset.i; render(); } };
    document.getElementById("rm-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ portals: PORTALS, expected: GOLD.map((g) => ({ portal: g.pk, version: PORTALS[g.pk].versions[g.vi].v, record: g.rec, handoff: g.handoff, saved: g.written })) }, null, 2)], { type: "application/json" })); a.download = "ramain-process-replay-test-set.json"; a.click(); };
    render();
  });
})();
