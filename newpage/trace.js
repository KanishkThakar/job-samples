/* UI -> API -> DB request tracer (demo). Synthetic logs from a field app: 400 healthy requests and a few reported
   tickets. Joins the three logs on a correlation id, finds the first hop that went wrong, and suggests the kind of
   fix. You can inject a new fault and trace it. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const FAULTS = {
    validation: { label: "Rejected input", desc: "a visit dated in the future" },
    null_bug: { label: "Code bug", desc: "a missing optional field crashes the handler" },
    db_timeout: { label: "Database lock", desc: "the nightly export holds a lock" },
    feature_flag: { label: "Feature off for tenant", desc: "photo upload disabled for one client" },
    slow_ui: { label: "Client only", desc: "the app never sent the request (offline)" },
  };
  let UI, API, DB, n;
  function reset() {
    const r = rng(11); UI = new Map(); API = new Map(); DB = new Map(); n = 0;
    for (let i = 0; i < 400; i++) add(`c${String(i).padStart(4, "0")}`, `rep${1 + Math.floor(r() * 60)}`, "save_visit");
    add("c9001", "rep12", "save_visit", "validation"); add("c9002", "rep33", "save_visit", "null_bug");
    add("c9003", "rep07", "save_visit", "db_timeout"); add("c9004", "rep45", "upload_photo", "feature_flag");
  }
  function add(cid, user, action, fail) {
    n++;
    UI.set(cid, { cid, user, action, status: fail ? "error" : "ok" });
    if (fail === "slow_ui") { UI.get(cid).note = "request queued offline, never sent"; return; }
    if (fail === "validation") { API.set(cid, { cid, route: "/api/visits", code: 422, msg: "visit_date must not be in the future" }); return; }
    const a = { cid, route: action === "upload_photo" ? "/api/photos" : "/api/visits", code: 200, ms: 140, msg: "" };
    if (fail === "null_bug") { Object.assign(a, { code: 500, msg: "TypeError: 'NoneType' object is not subscriptable at visits.py:88" }); API.set(cid, a); return; }
    if (fail === "feature_flag") { Object.assign(a, { code: 403, msg: "flag site_photo_upload=false for tenant pharma-b" }); API.set(cid, a); return; }
    if (fail === "db_timeout") Object.assign(a, { code: 500, ms: 4200 });
    API.set(cid, a);
    DB.set(cid, { cid, query: "INSERT INTO visits", ms: fail === "db_timeout" ? 4000 : 12, err: fail === "db_timeout" ? "statement timeout (lock on visits held by nightly export)" : "" });
  }
  function trace(cid) {
    const u = UI.get(cid), a = API.get(cid), d = DB.get(cid);
    const hops = [["UI", u ? `${u.action} by ${u.user}: ${u.status}${u.note ? " (" + u.note + ")" : ""}` : "no record"], ["API", a ? `${a.route} → ${a.code}${a.ms ? ` in ${a.ms} ms` : ""}${a.msg ? ": " + a.msg : ""}` : "no request received"], ["DB", d ? `${d.query} in ${d.ms} ms${d.err ? ": " + d.err : ""}` : "no query"]];
    let where = "-", step = "No fault found: ask the user for the exact steps and time, then trace again.";
    if (u && !a) { where = "UI"; step = "User guidance: the request never left the device. Check connectivity and the offline queue; if it recurs, file an app bug."; }
    else if (a && a.code === 422) { where = "API"; step = "User guidance: explain the rule to the user and add it to the knowledge base. No code change."; }
    else if (a && a.code === 403) { where = "API"; step = "Configuration: enable the flag for this tenant once the client signs off. No release needed."; }
    else if (a && a.code === 500 && !d) { where = "API"; step = "Hotfix: guard the missing field, add a regression test with this payload, release through the checklist below."; }
    else if (d && d.err) { where = "DB"; step = "Escalate to a senior FDE: the export job and live writes collide. Move or batch the export; no user action helps."; }
    return { hops, where, step };
  }
  function drawTickets() {
    const tickets = [...UI.values()].filter((u) => u.status === "error");
    const healthy = [...UI.values()].filter((u) => u.status === "ok").length;
    document.getElementById("np-tickets").innerHTML = `<p class="small">${healthy} of ${UI.size} requests in the same window are healthy, so each ticket is a specific failure, not an outage.</p>
      <div class="tablewrap"><table><tr><th>Ticket</th><th>User</th><th>Broke at</th><th>Suggested fix</th></tr>${tickets.map((u) => { const t = trace(u.cid); return `<tr data-cid="${u.cid}" style="cursor:pointer"><td class="mono">${u.cid}</td><td>${u.user}</td><td><span class="pill ${t.where === "DB" ? "bad" : t.where === "API" ? "warn" : "info"}">${t.where}</span></td><td class="small">${esc(t.step)}</td></tr>`; }).join("")}</table></div>`;
    document.querySelectorAll("#np-tickets tr[data-cid]").forEach((tr) => (tr.onclick = () => show(tr.dataset.cid)));
  }
  function show(cid) {
    const t = trace(cid);
    document.getElementById("np-trace").innerHTML = `<div class="card"><div class="label">Trace for ${esc(cid)}</div>${t.hops.map(([h, s]) => `<div class="row" style="align-items:flex-start;margin:6px 0"><span class="pill ${h === t.where ? "bad" : "good"}" style="min-width:42px;text-align:center">${h}</span><span class="mono small">${esc(s)}</span></div>`).join("")}<div class="small" style="margin-top:8px"><b>Next step:</b> ${esc(t.step)}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    reset();
    const sel = document.getElementById("np-fault");
    sel.innerHTML = Object.entries(FAULTS).map(([k, f]) => `<option value="${k}">${esc(f.label)}: ${esc(f.desc)}</option>`).join("");
    document.getElementById("np-add").onclick = () => { const cid = `c${9100 + n}`; add(cid, `rep${10 + (n % 50)}`, sel.value === "feature_flag" ? "upload_photo" : "save_visit", sel.value); drawTickets(); show(cid); };
    document.getElementById("np-reset").onclick = () => { reset(); drawTickets(); show("c9001"); };
    drawTickets(); show("c9003");
  });
})();
