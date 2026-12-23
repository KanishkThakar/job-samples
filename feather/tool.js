/* Turn-taking checker (demo). A made-up call timeline of user and agent speech segments (seconds). Per user turn (until the next user turn):
   agent response latency (agent start minus user end), barge-in (user starts while agent speaks), talk-over
   (overlap seconds) and dead air (longest silence in the turn), against editable thresholds. Simplified definitions. */
(function () {
  const $ = (id) => document.getElementById(id);
  const SAMPLE = "who,start,end\nuser,0.0,2.4\nagent,2.7,6.1\nuser,6.5,8.0\nagent,9.6,13.2\nuser,12.4,14.0\nagent,14.3,17.0\nuser,17.2,19.9\nagent,20.1,22.5\nuser,26.4,28.0\nagent,28.9,31.0\nuser,30.6,32.2\nagent,32.5,35.8";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function parse(t) { const L = t.trim().split(/\r?\n/); L.shift(); return L.map((l) => { const [w, s, e] = l.split(",").map((x) => x.trim()); return { who: w, s: +s, e: +e }; }).filter((r) => (r.who === "user" || r.who === "agent") && r.e > r.s).sort((a, b) => a.s - b.s); }
  function render() {
    const seg = parse($("tt-csv").value), th = { lat: +$("tt-lat").value, dead: +$("tt-dead").value, over: +$("tt-over").value };
    const users = seg.filter((x) => x.who === "user"), agents = seg.filter((x) => x.who === "agent");
    let rows = "", flags = 0; const lats = [];
    users.forEach((u, i) => {
      const a = agents.find((x) => x.s >= u.s); const issues = [];
      const lat = a ? +(a.s - u.e).toFixed(2) : null; if (lat !== null) lats.push(lat);
      if (lat !== null && lat > th.lat) issues.push("slow response (" + lat + "s)");
      if (lat !== null && lat < 0) issues.push("agent started before the user finished");
      const prev = agents.filter((x) => x.s < u.s && x.e > u.s).pop();
      let over = 0; if (prev) { over = +(Math.min(prev.e, u.e) - u.s).toFixed(2); issues.push("barge-in: user spoke over the agent"); if (over > th.over) issues.push("talk-over " + over + "s"); }
      const winEnd = users[i + 1] ? users[i + 1].s : Infinity; let gap = 0, reach = u.s;
      seg.filter((x) => x.s >= u.s && x.s < winEnd).forEach((x) => { if (x.s > reach) gap = Math.max(gap, +(x.s - reach).toFixed(2)); reach = Math.max(reach, x.e); });
      if (users[i + 1] && users[i + 1].s > reach) gap = Math.max(gap, +(users[i + 1].s - reach).toFixed(2));
      if (gap > th.dead) issues.push("dead air " + gap + "s");
      if (issues.length) flags++;
      rows += "<tr><td>" + (i + 1) + "</td><td>" + u.s + "–" + u.e + "s</td><td>" + (lat === null ? "no reply" : lat + "s") + "</td><td>" + (prev ? "yes" : "no") + "</td><td>" + (over || 0) + "s</td><td>"  + (issues.length ? '<span class="tt-bad">' + esc(issues.join("; ")) + "</span>" : '<span class="tt-ok">ok</span>') + "</td></tr>";
    });
    const span = seg.length ? seg[seg.length - 1].e : 1;
    $("tt-tl").innerHTML = seg.map((x) => '<span class="tt-' + x.who + '" style="left:' + (x.s / span) * 100 + "%;width:" + ((x.e - x.s) / span) * 100 + '%" title="' + x.who + " " + x.s + "–" + x.e + 's"></span>').join("");
    const med = lats.length ? lats.slice().sort((a, b) => a - b)[Math.floor(lats.length / 2)] : 0;
    $("tt-stats").innerHTML = '<div class="card"><div class="label">Turns flagged</div><b class="tt-big">' + flags + " / " + users.length + '</b></div><div class="card"><div class="label">Median response latency</div><b class="tt-big">' + med + "s</b></div>";
    $("tt-out").innerHTML = '<table class="tt-t"><thead><tr><th>Turn</th><th>User speech</th><th>Latency</th><th>Barge-in</th><th>Talk-over</th><th>Issues</th></tr></thead><tbody>' + rows + "</tbody></table>";
  }
  document.addEventListener("DOMContentLoaded", () => { $("tt-csv").value = SAMPLE; ["tt-lat", "tt-dead", "tt-over"].forEach((k) => ($(k).oninput = render)); $("tt-run").onclick = render; $("tt-reset").onclick = () => { $("tt-csv").value = SAMPLE; render(); }; render(); });
})();
