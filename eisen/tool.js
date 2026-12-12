/* Dormancy rule test set (demo). Twelve synthetic accounts with owner address history, account types, activity of
   different kinds and outreach history, a synthetic rule table for four made-up states, and the correct dormancy,
   report and due-diligence dates computed from them. Two releases (the same engine with different rule bugs) are
   scored on early, late and missed escheatment. The rules are invented and are not any state's law.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Synthetic rule table. period in years by account type; login: does an online login count as owner activity;
  // related: does owner activity on another account at the same institution count; reports cover property dormant on or
  // before the cutoff and are due on the due date (in the next calendar year when the cutoff is 31 December).
  const RULES = {
    "State A": { period: { checking: 3, savings: 3, cd: 3, securities: 3, payroll: 1 }, login: true, related: false, cutoff: "06-30", due: "11-01" },
    "State B": { period: { checking: 5, savings: 5, cd: 5, securities: 3, payroll: 1 }, login: false, related: false, cutoff: "12-31", due: "04-01" },
    "State C": { period: { checking: 3, savings: 3, cd: 3, securities: 3, payroll: 1 }, login: false, related: false, cutoff: "06-30", due: "11-01" },
    "State D": { period: { checking: 3, savings: 3, cd: 3, securities: 3, payroll: 1 }, login: true, related: true, cutoff: "12-31", due: "03-01" },
  };
  const OWNER = ["deposit", "withdrawal", "purchase", "trade", "contact", "outreach_reply"];
  const KIND = { deposit: "Owner deposit", withdrawal: "Owner withdrawal", purchase: "Card purchase by owner", trade: "Owner trade", contact: "Owner phone call (verified)", outreach_reply: "Owner signed and returned the outreach form", login: "Online login", interest: "Interest credited", dividend: "Dividend reinvested", renewal: "CD auto-renewed", letter: "Due-diligence letter sent", related: "Owner deposit on another account here" };
  const E = (date, kind, note) => ({ date, kind, note });
  const AC = (id, type, opened, addr, events, extra, why) => ({ id, type, opened, addr, events, ...(extra || {}), why });
  const ACCOUNTS = [
    AC("9-1001", "savings", "2018-02-01", [["State C", "2018-02-01"]], [E("2022-03-10", "deposit"), E("2026-11-30", "interest", "monthly, latest shown")], null, "Interest the bank credits is not owner activity."),
    AC("9-1002", "checking", "2019-05-12", [["State A", "2019-05-12"]], [E("2023-01-15", "withdrawal"), E("2024-08-02", "login")], null, "In State A a login counts, so the clock restarts on 2 August 2024."),
    AC("9-1003", "checking", "2020-01-20", [["State C", "2020-01-20"]], [E("2022-05-20", "deposit"), E("2024-02-11", "login")], null, "In State C a login does not count."),
    AC("9-1004", "checking", "2019-03-03", [["State B", "2019-03-03"], ["State A", "2021-06-01"]], [E("2022-09-01", "deposit")], null, "The owner moved; the current address decides the state."),
    AC("9-1005", "savings", "2018-08-08", [["State A", "2018-08-08"], ["State B", "2020-10-01"]], [E("2022-02-14", "withdrawal")], null, "Moved to a state with a longer period: using the opening state reports more than two years early."),
    AC("9-1006", "cd", "2020-04-01", [["State C", "2020-04-01"]], [E("2021-04-01", "renewal"), E("2022-04-01", "renewal"), E("2023-04-01", "renewal"), E("2024-04-01", "renewal"), E("2025-04-01", "renewal"), E("2026-04-01", "renewal")], { firstMaturity: "2021-04-01" }, "For an auto-renewing CD the clock runs from the first maturity; renewals are not owner activity."),
    AC("9-1007", "savings", "2017-06-30", [["State A", "2017-06-30"]], [E("2021-11-03", "deposit"), E("2024-07-10", "letter"), E("2024-08-01", "outreach_reply")], null, "The owner answered the outreach letter, which restarts the clock."),
    AC("9-1008", "payroll", "2023-09-01", [["State B", "2023-09-01"]], [E("2025-03-20", "purchase")], null, "Payroll cards go dormant after one year here."),
    AC("9-1009", "securities", "2016-10-10", [["State D", "2016-10-10"]], [E("2022-01-05", "trade"), E("2024-10-10", "related", "on linked checking 9-1013")], null, "State D counts owner activity on another account at the same firm."),
    AC("9-1010", "checking", "2019-07-01", [["State C", "2019-07-01"]], [E("2023-07-01", "deposit")], null, "Dormant on 1 July 2026, one day after the cutoff, so it goes in the 2027 report."),
    AC("9-1011", "securities", "2015-01-12", [["State D", "2015-01-12"]], [E("2023-03-15", "contact"), E("2026-09-30", "dividend", "quarterly, latest shown")], null, "Reinvested dividends are not owner activity."),
    AC("9-1012", "savings", "2016-04-18", [["State B", "2016-04-18"]], [E("2021-05-05", "withdrawal")]),
  ];
  const P = (s) => s.split("-").map(Number), iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const addYears = (s, n) => { const [y, m, d] = P(s); const dm = new Date(Date.UTC(y + n, m, 0)).getUTCDate(); return iso(y + n, m, Math.min(d, dm)); };
  const addDays = (s, n) => { const [y, m, d] = P(s); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  const days = (a, b) => Math.round((Date.UTC(...P(b).map((v, i) => (i === 1 ? v - 1 : v))) - Date.UTC(...P(a).map((v, i) => (i === 1 ? v - 1 : v)))) / 864e5);
  const maxd = (xs) => xs.reduce((a, b) => (b > a ? b : a));

  // The dormancy engine. bugs make it stand in for a faulty release.
  function evaluate(a, bugs) {
    bugs = bugs || {};
    if (bugs.skipPayroll && a.type === "payroll") return { state: "-", dormant_on: "none", report_by: "none", letter_by: "none" };
    const state = bugs.openingState ? a.addr[0][0] : a.addr[a.addr.length - 1][0], R = RULES[state];
    const counts = (e) => OWNER.includes(e.kind) && !(bugs.ignoreReply && e.kind === "outreach_reply") || (e.kind === "login" && (R.login || bugs.loginEverywhere)) || (e.kind === "related" && R.related) || (bugs.countNonOwner && ["interest", "dividend", "renewal"].includes(e.kind));
    let trigger = maxd([a.opened, ...a.events.filter(counts).map((e) => e.date)]);
    if (a.type === "cd" && a.firstMaturity) trigger = maxd([trigger, bugs.cdLastRenewal ? maxd(a.events.filter((e) => e.kind === "renewal").map((e) => e.date)) : a.firstMaturity]);
    const dormant = addYears(trigger, R.period[a.type]);
    let y = P(dormant)[0]; if (dormant > `${y}-${R.cutoff}`) y++;
    const report = `${R.cutoff === "12-31" ? y + 1 : y}-${R.due}`;
    return { state, dormant_on: dormant, report_by: report, letter_by: addDays(report, -60) };
  }
  const GOLD = Object.fromEntries(ACCOUNTS.map((a) => [a.id, evaluate(a)]));
  const rel = (bugs) => Object.fromEntries(ACCOUNTS.map((a) => { const r = evaluate(a, bugs); return [a.id, { dormant_on: r.dormant_on, report_by: r.report_by, letter_by: r.letter_by }]; }));
  const RELEASES = {
    "Dormancy engine v1 (synthetic)": rel({ countNonOwner: true, loginEverywhere: true, openingState: true, skipPayroll: true }),
    "Dormancy engine v2 (synthetic)": rel({ ignoreReply: true, cdLastRenewal: true }),
  };
  const classify = (gold, got) => { if (!got || !/^\d{4}-\d{2}-\d{2}$/.test(String(got))) return "missed"; if (got === gold) return "right"; return got < gold ? "early" : "late"; };
  function score(out) {
    const rows = ACCOUNTS.map((a) => { const g = GOLD[a.id], o = out[a.id] || {}; return { a, g, o, cls: classify(g.report_by, o.report_by), dormOk: o.dormant_on === g.dormant_on, letterOk: o.letter_by === g.letter_by, off: /^\d{4}-\d{2}-\d{2}$/.test(String(o.report_by)) ? days(g.report_by, o.report_by) : null }; });
    const n = (c) => rows.filter((r) => r.cls === c).length;
    return { rows, right: n("right"), early: n("early"), late: n("late"), missed: n("missed"), dorm: rows.filter((r) => r.dormOk).length, letter: rows.filter((r) => r.letterOk).length };
  }
  const PILL = { right: "good", early: "bad", late: "warn", missed: "bad" };
  const MEAN = { early: "reported before it was due: the owner's money goes to the state too soon", late: "reported after it was due: a late-report finding, with interest or penalties", missed: "not reported at all", right: "" };
  window.addEventListener("DOMContentLoaded", () => {
    const types = ["checking", "savings", "cd", "securities", "payroll"];
    document.getElementById("es-rules").innerHTML = `<div class="tablewrap"><table><tr><th>State (synthetic)</th>${types.map((t) => `<th>${t}</th>`).join("")}<th>Login counts</th><th>Other accounts count</th><th>Report covers dormant by</th><th>Report due</th></tr>${Object.entries(RULES).map(([s, r]) => `<tr><td><b>${s}</b></td>${types.map((t) => `<td class="mono">${r.period[t]} y</td>`).join("")}<td>${r.login ? "yes" : "no"}</td><td>${r.related ? "yes" : "no"}</td><td class="mono">${r.cutoff}</td><td class="mono">${r.due}${r.cutoff === "12-31" ? " next year" : ""}</td></tr>`).join("")}</table></div>
      <ul class="small" style="margin:8px 0 0;padding-left:18px"><li>The state is the owner's last known address, not where the account was opened.</li><li>Owner activity: deposits, withdrawals, card purchases, trades, verified contact and a returned outreach form. Interest, reinvested dividends and CD renewals are not owner activity.</li><li>An auto-renewing CD's clock starts no earlier than its first maturity date.</li><li>The due-diligence letter must go out at least 60 days before the report is due.</li></ul>`;
    document.getElementById("es-accts").innerHTML = `<div class="tablewrap"><table><tr><th>Account</th><th>Type</th><th>Address history</th><th>Activity and outreach</th><th>Expected</th></tr>${ACCOUNTS.map((a) => { const g = GOLD[a.id]; return `<tr><td class="mono">${a.id}</td><td>${a.type}${a.firstMaturity ? `<div class="note">1-year CD, auto-renews; first maturity ${a.firstMaturity}</div>` : ""}</td><td class="small">${a.addr.map(([s, d]) => `${s} from ${d}`).join("<br>")}</td><td class="small">opened ${a.opened}<br>${a.events.map((e) => `${e.date} · ${esc(KIND[e.kind])}${e.note ? ` (${esc(e.note)})` : ""}`).join("<br>")}${a.why ? `<div class="note">${esc(a.why)}</div>` : ""}</td><td class="mono small">${g.state}<br>dormant ${g.dormant_on}<br>report by ${g.report_by}<br>letter by ${g.letter_by}</td></tr>`; }).join("")}</table></div>`;
    const names = Object.keys(RELEASES), tabs = document.getElementById("es-tabs"), ta = document.getElementById("es-ta"), outEl = document.getElementById("es-out");
    let cur = names[names.length - 1];
    const show = () => { tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(ACCOUNTS.map((a) => [a.id, { dormant_on: "", report_by: "", letter_by: "" }])), null, 1) : JSON.stringify(RELEASES[cur], null, 1); show(); go(); })); };
    const go = () => {
      let out; try { out = JSON.parse(ta.value); if (typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by account id"); } catch (e) { outEl.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(out), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const card = (label, v, color, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${color}">${v}</div><div class="note">${note}</div></div>`;
      outEl.innerHTML = `<div class="row" style="margin-top:14px;align-items:stretch">${[["Reported on time", s.right + "/" + ACCOUNTS.length, "var(--good)", `dormancy date right on ${s.dorm}/${ACCOUNTS.length}, letter date on ${s.letter}/${ACCOUNTS.length}`], ["Early", s.early, s.early ? "var(--bad)" : "var(--good)", "reported before it was due"], ["Late", s.late, s.late ? "var(--warn)" : "var(--good)", "reported after it was due"], ["Missed", s.missed, s.missed ? "var(--bad)" : "var(--good)", "never reported"]].map(([l, v, c, n]) => `<div style="flex:1;min-width:150px">${card(l, v, c, n)}</div>`).join("")}</div>
        ${base ? `<p class="small">Against ${esc(names[0])}: ${s.rows.filter((r, i) => r.cls !== "right" && base.rows[i].cls === "right").length} newly wrong, ${s.rows.filter((r, i) => r.cls === "right" && base.rows[i].cls !== "right").length} fixed.</p>` : ""}
        <div class="tablewrap" style="margin-top:10px"><table><tr><th>Account</th><th>Expected report</th><th>Release</th><th>Result</th><th>Why it matters</th></tr>${s.rows.map((r, i) => `<tr><td class="mono">${r.a.id} <span class="note">${r.g.state} · ${r.a.type}</span></td><td class="mono">${r.g.report_by}<div class="note">dormant ${r.g.dormant_on}</div></td><td class="mono">${esc(r.o.report_by || "(none)")}<div class="note">dormant ${esc(r.o.dormant_on || "(none)")}</div></td><td><span class="pill ${PILL[r.cls]}">${r.cls}${r.off ? ` ${r.off > 0 ? "+" : ""}${r.off} d` : ""}</span>${base && r.cls !== "right" && base.rows[i].cls === "right" ? ' <span class="pill bad">newly wrong</span>' : ""}</td><td class="small">${r.cls === "right" ? "" : esc(MEAN[r.cls]) + (r.a.why ? `<div class="note">${esc(r.a.why)}</div>` : "")}</td></tr>`).join("")}</table></div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); go(); document.getElementById("es-go").onclick = go;
  });

})();
