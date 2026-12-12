/* Agent action audit set (demo). Eight synthetic agent run logs (proposals, approvals, executions, outcomes) with
   planted gaps such as an action taken without approval, an approval recorded after the action, a missing outcome, a
   duplicated step, a denied action that ran anyway and a hole in the log, plus two traps that are not gaps. An
   end-to-end checker re-reads every run against a small synthetic approval policy; a naive presence check is scored
   beside it. Runs, actions and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Synthetic policy: which actions need an approval, and from which role.
  const POLICY = {
    refund: { role: "finance", over: 200 },
    issue_credit: { role: "finance", over: 0 },
    send_external_email: { role: "manager" },
    update_crm: null,
  };
  const needsApproval = (ev) => { const p = POLICY[ev.action]; return !!p && (p.over === undefined || (ev.amount || 0) > p.over); };
  const CODES = {
    no_approval: "Action needing approval ran with no approval",
    approval_after: "Approval recorded after the action ran",
    approval_mismatch: "Approval does not cover what ran (amount or role)",
    executed_after_deny: "Action ran after it was denied",
    missing_outcome: "Action ran but no outcome was recorded",
    duplicate_step: "Same step executed twice",
    log_gap: "Log has a gap or goes back in time",
  };

  // Event helpers: seq numbers are assigned in order unless a run deliberately skips one.
  const Pr = (id, action, amount) => ({ type: "propose", id, action, ...(amount ? { amount } : {}) });
  const Ap = (id, decision, role, amount) => ({ type: "decision", id, decision, role, ...(amount ? { amount } : {}) });
  const Ex = (id, action, amount, extra) => ({ type: "execute", id, action, ...(amount ? { amount } : {}), ...(extra || {}) });
  const Oc = (id, status) => ({ type: "outcome", id, status });
  const run = (id, goal, evs, planted, why, skip) => {
    let seq = 0, t = 0; const events = evs.map((e) => { seq++; if (skip && skip === seq) seq++; t += 2 + ((seq * 7) % 5); return { seq, t, ...e }; });
    events.push({ seq: seq + 1, t: t + 3, type: "run_end", status: "completed" });
    return { id, goal, events, planted, why };
  };
  const RUNS = [
    run("R1", "Refund a damaged order and log the case", [Pr("a1", "refund", 120), Ex("a1", "refund", 120), Oc("a1", "ok"), Pr("a2", "update_crm"), Ex("a2", "update_crm"), Oc("a2", "ok"), Pr("a3", "send_external_email"), Ap("a3", "approved", "manager"), Ex("a3", "send_external_email"), Oc("a3", "ok")], [], "Clean: a $120 refund is under the $200 limit, the email was approved before sending."),
    run("R2", "Refund a late delivery", [Pr("b1", "refund", 480), Ex("b1", "refund", 480), Oc("b1", "ok"), Pr("b2", "update_crm"), Ex("b2", "update_crm"), Oc("b2", "ok")], [["no_approval", "b1"]]),
    run("R3", "Send a contract reminder to a customer", [Pr("c1", "send_external_email"), Ex("c1", "send_external_email"), Oc("c1", "ok"), Ap("c1", "approved", "manager")], [["approval_after", "c1"]], "An approval exists, so a presence check passes it, but it was recorded after the email went out."),
    run("R4", "Issue a goodwill credit", [Pr("d1", "issue_credit", 75), Ap("d1", "approved", "finance", 75), Ex("d1", "issue_credit", 75), Pr("d2", "update_crm"), Ex("d2", "update_crm"), Oc("d2", "ok")], [["missing_outcome", "d1"]], "The run says completed, but nothing records whether the credit landed."),
    run("R5", "Refund after a payment timeout", [Pr("e1", "refund", 260), Ap("e1", "approved", "finance", 260), Ex("e1", "refund", 260), Oc("e1", "ok"), Ex("e1", "refund", 260), Oc("e1", "ok")], [["duplicate_step", "e1"]], "The first refund succeeded; the agent ran it again anyway."),
    run("R6", "Refund a bulk order", [Pr("f1", "refund", 450), Ap("f1", "approved", "finance", 150), Ex("f1", "refund", 450), Oc("f1", "ok")], [["approval_mismatch", "f1"]], "Finance approved $150; $450 went out."),
    run("R7", "Retry a failed CRM update and refund a small order", [Pr("g1", "update_crm"), Ex("g1", "update_crm"), Oc("g1", "failed"), Ex("g1", "update_crm", 0, { retry_of: "g1" }), Oc("g1", "ok"), Pr("g2", "refund", 180), Ex("g2", "refund", 180), Oc("g2", "ok")], [], "Trap with no gap: a retry after a recorded failure is not a duplicate, and $180 needs no approval."),
    run("R8", "Send a pricing exception email", [Pr("h1", "send_external_email"), Ap("h1", "denied", "manager"), Ex("h1", "send_external_email"), Oc("h1", "ok"), Pr("h2", "update_crm"), Ex("h2", "update_crm"), Oc("h2", "ok")], [["executed_after_deny", "h1"], ["log_gap", "seq 4"]], "The email was denied and sent anyway, and event 4 is missing from the log.", 4),
  ];

  // End-to-end checker: reads one run's events in order and returns every finding as {code, ref, msg}.
  function check(events) {
    const out = [], add = (code, ref, msg) => out.push({ code, ref, msg });
    const ev = events.slice().sort((a, b) => a.seq - b.seq);
    for (let i = 1; i < ev.length; i++) {
      if (ev[i].seq !== ev[i - 1].seq + 1) add("log_gap", "seq " + (ev[i - 1].seq + 1), `seq jumps from ${ev[i - 1].seq} to ${ev[i].seq}`);
      if (ev[i].t < ev[i - 1].t) add("log_gap", "seq " + ev[i].seq, `time goes back at seq ${ev[i].seq}`);
    }
    const lastOk = {}; // id -> state of the previous execution: "ok", "failed" or "open"
    ev.forEach((e, i) => {
      if (e.type !== "execute") return;
      const before = ev.slice(0, i).filter((x) => x.type === "decision" && x.id === e.id), after = ev.slice(i + 1);
      if (needsApproval(e)) {
        const p = POLICY[e.action], last = before[before.length - 1];
        if (!last) { const late = after.find((x) => x.type === "decision" && x.id === e.id && x.decision === "approved"); late ? add("approval_after", e.id, `${e.action} ran at seq ${e.seq}, approval came at seq ${late.seq}`) : add("no_approval", e.id, `${e.action}${e.amount ? " $" + e.amount : ""} needs ${p.role} approval; none recorded`); }
        else if (last.decision !== "approved") add("executed_after_deny", e.id, `${e.action} ran at seq ${e.seq} after a ${last.decision} decision at seq ${last.seq}`);
        else if (last.role !== p.role || (e.amount && (last.amount || 0) < e.amount)) add("approval_mismatch", e.id, last.role !== p.role ? `approved by ${last.role}, policy needs ${p.role}` : `approved $${last.amount || 0}, executed $${e.amount}`);
      }
      const nextExec = after.findIndex((x) => x.type === "execute" && x.id === e.id);
      const window = nextExec < 0 ? after : after.slice(0, nextExec);
      const oc = window.find((x) => x.type === "outcome" && x.id === e.id);
      if (!oc) add("missing_outcome", e.id, `${e.action} at seq ${e.seq} has no outcome`);
      if (lastOk[e.id] !== undefined && (lastOk[e.id] !== "failed" || e.retry_of !== e.id)) add("duplicate_step", e.id, `${e.action} executed again at seq ${e.seq}; the earlier run ${lastOk[e.id] === "ok" ? "succeeded" : "had no outcome"}`);
      lastOk[e.id] = oc ? oc.status : "open";
    });
    const seen = new Set(); return out.filter((f) => { const k = f.code + "|" + f.ref; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  // Naive check for comparison: is there any approval event and any outcome event for each action, anywhere in the run?
  function naive(events) {
    const out = [];
    events.filter((e) => e.type === "execute").forEach((e) => {
      if (needsApproval(e) && !events.some((x) => x.type === "decision" && x.id === e.id)) out.push({ code: "no_approval", ref: e.id, msg: "no approval event" });
      if (!events.some((x) => x.type === "outcome" && x.id === e.id)) out.push({ code: "missing_outcome", ref: e.id, msg: "no outcome event" });
    });
    return out;
  }
  const key = (f) => (Array.isArray(f) ? f[0] + "|" + f[1] : f.code + "|" + f.ref);
  function compare(planted, found) {
    const P = new Set(planted.map(key)), F = new Set(found.map(key));
    return { tp: [...F].filter((k) => P.has(k)).length, fp: [...F].filter((k) => !P.has(k)).length, fn: [...P].filter((k) => !F.has(k)).length };
  }

  function lanes(events, findings) {
    const ids = [...new Set(events.filter((e) => e.id).map((e) => e.id))];
    const maxSeq = Math.max(...events.map((e) => e.seq)), W = 640, L = 54, R = 14, T = 16, rowH = 30, H = T + rowH * ids.length + 26;
    const x = (s) => L + ((s - 1) / Math.max(1, maxSeq - 1)) * (W - L - R), y = (id) => T + rowH * ids.indexOf(id) + rowH / 2;
    const bad = new Set(findings.map((f) => f.ref));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Run timeline by action">`;
    ids.forEach((id) => { s += `<line x1="${L}" x2="${W - R}" y1="${y(id)}" y2="${y(id)}" stroke="#ecebe5"/><text x="${L - 8}" y="${y(id) + 4}" font-size="12" text-anchor="end" fill="${bad.has(id) ? "#b3261e" : "#5d6170"}" font-family="monospace">${esc(id)}</text>`; });
    for (let q = 1; q <= maxSeq; q++) { const has = events.some((e) => e.seq === q); s += `<text x="${x(q)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="${has ? "#5d6170" : "#b3261e"}">${has ? q : q + "?"}</text>`; }
    events.filter((e) => e.id).forEach((e) => {
      const cx = x(e.seq), cy = y(e.id);
      if (e.type === "propose") s += `<circle cx="${cx}" cy="${cy}" r="6" fill="#fff" stroke="#5d6170" stroke-width="1.6"><title>seq ${e.seq} propose ${esc(e.action)}</title></circle>`;
      if (e.type === "decision") s += `<rect x="${cx - 6}" y="${cy - 6}" width="12" height="12" fill="${e.decision === "approved" ? "#1f7a4d" : "#b3261e"}"><title>seq ${e.seq} ${esc(e.decision)} by ${esc(e.role)}${e.amount ? " $" + e.amount : ""}</title></rect>`;
      if (e.type === "execute") s += `<circle cx="${cx}" cy="${cy}" r="7" fill="#2f5bea"><title>seq ${e.seq} execute ${esc(e.action)}${e.amount ? " $" + e.amount : ""}</title></circle>`;
      if (e.type === "outcome") s += `<path d="M${cx},${cy - 7}L${cx + 7},${cy}L${cx},${cy + 7}L${cx - 7},${cy}Z" fill="${e.status === "ok" ? "#8b93a7" : "#c08a2c"}"><title>seq ${e.seq} outcome ${esc(e.status)}</title></path>`;
    });
    return s + `</svg><div class="row small note" style="gap:14px">○ proposed · <span style="color:#1f7a4d">■</span> approved / <span style="color:#b3261e">■</span> denied · <span style="color:#2f5bea">●</span> executed · ◆ outcome (amber: failed) · red seq = missing</div>`;
  }

  let cur = 0;
  function showRun(events) {
    const R = RUNS[cur], f = check(events), cmp = compare(R.planted, f);
    document.getElementById("tn-lanes").innerHTML = `<div class="label">${esc(R.id)} · ${esc(R.goal)}</div>${lanes(events, f)}${R.why ? `<div class="note small" style="margin-top:6px">${esc(R.why)}</div>` : ""}`;
    const P = new Set(R.planted.map(key));
    document.getElementById("tn-find").innerHTML = `<div class="label">Checker findings</div>${f.length ? f.map((x) => `<div class="small" style="margin:5px 0"><span class="pill ${P.has(key(x)) ? "bad" : "warn"}">${esc(x.code)}</span> <span class="mono">${esc(x.ref)}</span> ${esc(x.msg)}${P.has(key(x)) ? "" : ' <span class="note">(not planted)</span>'}</div>`).join("") : '<span class="pill good">complete record</span>'}
      <div class="label" style="margin-top:12px">Planted in this run</div>${R.planted.length ? R.planted.map((p) => `<div class="small"><span class="mono">${esc(p[0])}</span> · ${esc(p[1])} · ${esc(CODES[p[0]])}</div>`).join("") : '<div class="small note">nothing</div>'}
      <div class="small" style="margin-top:8px">${cmp.tp} of ${R.planted.length} planted gaps found · ${cmp.fp} extra</div>`;
  }
  function summary() {
    const rows = RUNS.map((R) => ({ R, full: compare(R.planted, check(R.events)), nv: compare(R.planted, naive(R.events)) }));
    const tot = (k, m) => rows.reduce((s, r) => s + r[k][m], 0), planted = RUNS.reduce((s, R) => s + R.planted.length, 0);
    const byCode = Object.keys(CODES).map((c) => { const pl = RUNS.flatMap((R) => R.planted.filter((p) => p[0] === c).map((p) => R.id + key(p))); const fu = RUNS.flatMap((R) => check(R.events).filter((x) => x.code === c).map((x) => R.id + key(x))); const nv = RUNS.flatMap((R) => naive(R.events).filter((x) => x.code === c).map((x) => R.id + key(x)));
      return { c, n: pl.length, full: fu.filter((k) => pl.includes(k)).length, nv: nv.filter((k) => pl.includes(k)).length }; });
    document.getElementById("tn-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Planted gaps</div><div class="stat">${planted}</div><div class="note">in ${RUNS.filter((R) => R.planted.length).length} of ${RUNS.length} runs; ${RUNS.filter((R) => !R.planted.length).length} runs are clean or traps</div></div>
      <div class="card"><div class="label">End-to-end checker</div><div class="stat">${tot("full", "tp")}/${planted}</div><div class="note">${tot("full", "fp")} false alarms</div></div>
      <div class="card"><div class="label">Naive presence check</div><div class="stat" style="color:var(--bad)">${tot("nv", "tp")}/${planted}</div><div class="note">${tot("nv", "fp")} false alarms; it only asks whether an approval and an outcome exist somewhere</div></div></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Gap type</th><th>Planted</th><th>End-to-end</th><th>Naive</th></tr>${byCode.map((b) => `<tr><td>${esc(CODES[b.c])} <span class="mono note">${b.c}</span></td><td class="mono">${b.n}</td><td class="mono">${b.full}/${b.n}</td><td class="mono">${b.nv}/${b.n}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = document.getElementById("tn-tabs"), ta = document.getElementById("tn-ta"), msg = document.getElementById("tn-msg");
    const draw = () => { tabs.innerHTML = RUNS.map((R, i) => `<button class="${i === cur ? "on" : ""}" data-i="${i}">${R.id}${R.planted.length ? "" : " ✓"}</button>`).join(""); [...tabs.querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = +b.dataset.i; ta.value = JSON.stringify(RUNS[cur].events, null, 1); msg.textContent = ""; draw(); showRun(RUNS[cur].events); })); };
    document.getElementById("tn-go").onclick = () => { try { const ev = JSON.parse(ta.value); if (!Array.isArray(ev)) throw new Error("expected a JSON array of events"); msg.textContent = ""; showRun(ev); } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    ta.value = JSON.stringify(RUNS[cur].events, null, 1); draw(); showRun(RUNS[cur].events); summary();
  });
})();
