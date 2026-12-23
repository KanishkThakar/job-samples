/* Rule trace (demo). Three made-up compliance rules written as plain decision logic, run on five made-up accounts
   as of a fixed date. Every outcome lists the rule and the exact facts that produced it. Not real regulation. */
(function () {
  const $ = (id) => document.getElementById(id);
  const ASOF = "2026-12-23";
  const ACCTS = [
    { id: "AC-101", risk: "high", last_kyc: "2025-10-02", cash_30d: 4200, last_activity: "2026-12-01" },
    { id: "AC-102", risk: "low", last_kyc: "2023-11-15", cash_30d: 12500, last_activity: "2026-12-20" },
    { id: "AC-103", risk: "medium", last_kyc: "2024-06-30", cash_30d: 0, last_activity: "2024-08-11" },
    { id: "AC-104", risk: "high", last_kyc: "2026-03-01", cash_30d: 10000, last_activity: "2026-11-30" },
    { id: "AC-105", risk: "low", last_kyc: "2021-12-01", cash_30d: 800, last_activity: "2025-06-01" }
  ];
  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
  const RULES = [
    { id: "R1 KYC refresh", text: "IF risk = high AND days since last KYC > 365, OR risk = medium AND > 730, OR risk = low AND > 1095 THEN KYC refresh is overdue",
      run: (a) => { const d = days(a.last_kyc, ASOF), lim = { high: 365, medium: 730, low: 1095 }[a.risk]; return { hit: d > lim, facts: "risk = " + a.risk + "; last KYC " + a.last_kyc + " = " + d + " days ago; limit " + lim + " days" }; } },
    { id: "R2 Cash threshold report", text: "IF cash deposits in the last 30 days > 10,000 THEN file a threshold report",
      run: (a) => ({ hit: a.cash_30d > 10000, facts: "cash in last 30 days = " + a.cash_30d.toLocaleString("en-US") + "; threshold > 10,000" }) },
    { id: "R3 Dormant account", text: "IF days since last customer activity > 365 THEN mark dormant and send notice",
      run: (a) => { const d = days(a.last_activity, ASOF); return { hit: d > 365, facts: "last activity " + a.last_activity + " = " + d + " days ago; limit 365" }; } }
  ];
  let accts = JSON.parse(JSON.stringify(ACCTS));
  function render() {
    $("rt-rules").innerHTML = RULES.map((r) => '<div class="card"><div class="label">' + r.id + '</div><code class="rt-code">' + r.text + "</code></div>").join("");
    let h = "";
    accts.forEach((a) => { const res = RULES.map((r) => Object.assign({ r }, r.run(a))); const hits = res.filter((x) => x.hit);
      h += '<div class="card rt-acct"><div class="rt-head"><b>' + a.id + "</b><span class=\"" + (hits.length ? "rt-act" : "rt-ok") + '">' + (hits.length ? hits.length + " action" + (hits.length > 1 ? "s" : "") : "no action") + "</span></div>" +
        res.map((x) => '<div class="rt-line ' + (x.hit ? "hit" : "") + '"><b>' + x.r.id + ": " + (x.hit ? "FIRES" : "does not fire") + "</b><br><span>because " + x.facts + "</span></div>").join("") + "</div>"; });
    $("rt-out").innerHTML = h;
    $("rt-edit").innerHTML = '<table class="rt-t"><thead><tr><th>Account</th><th>risk</th><th>last_kyc</th><th>cash_30d</th><th>last_activity</th></tr></thead><tbody>' + accts.map((a, i) => "<tr><td>" + a.id + "</td>" + ["risk", "last_kyc", "cash_30d", "last_activity"].map((f) => '<td><input data-i="' + i + '" data-f="' + f + '" value="' + a[f] + '" aria-label="' + a.id + " " + f + '"></td>').join("") + "</tr>").join("") + "</tbody></table>";
    $("rt-edit").querySelectorAll("input").forEach((el) => (el.onchange = () => { const f = el.dataset.f; accts[+el.dataset.i][f] = f === "cash_30d" ? +el.value || 0 : el.value.trim(); render(); }));
  }
  document.addEventListener("DOMContentLoaded", () => { $("rt-reset").onclick = () => { accts = JSON.parse(JSON.stringify(ACCTS)); render(); }; render(); });
})();
