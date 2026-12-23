/* Robot episode evaluation dashboard (demo). 40 invented episodes (sample data). Per task and policy: success
   rate with a Wilson 95% score interval, mean duration and mean interventions. A task is "too few episodes to call"
   when either policy has n < 10 or the two intervals overlap. Overlap is a conservative screen, not a formal test. */
(function () {
  const $ = (id) => document.getElementById(id);
  const SAMPLE = "task,policy,success,duration_s,interventions\npick-and-place cube,A,0,22.9,1\npick-and-place cube,A,0,15.9,3\npick-and-place cube,A,1,13.3,0\npick-and-place cube,A,0,16.3,3\npick-and-place cube,A,0,16.1,1\npick-and-place cube,A,0,23.2,1\npick-and-place cube,A,0,20.2,3\npick-and-place cube,A,1,10.4,0\npick-and-place cube,A,1,10.4,0\npick-and-place cube,A,0,17.9,1\npick-and-place cube,A,1,14.3,0\npick-and-place cube,A,0,20.1,1\npick-and-place cube,B,1,14.0,1\npick-and-place cube,B,1,16.2,1\npick-and-place cube,B,1,14.7,1\npick-and-place cube,B,1,12.9,0\npick-and-place cube,B,1,16.4,0\npick-and-place cube,B,1,10.7,0\npick-and-place cube,B,1,14.2,0\npick-and-place cube,B,1,15.8,0\npick-and-place cube,B,1,14.9,0\npick-and-place cube,B,1,10.9,1\npick-and-place cube,B,1,11.3,0\npick-and-place cube,B,1,11.2,1\nopen drawer,A,1,24.1,0\nopen drawer,A,1,20.7,0\nopen drawer,A,1,22.8,1\nopen drawer,A,0,27.4,1\nopen drawer,B,0,27.3,2\nopen drawer,B,1,23.2,1\nopen drawer,B,1,20.3,1\nopen drawer,B,0,33.9,2\nfold towel,A,0,66.0,1\nfold towel,A,0,67.1,1\nfold towel,A,1,50.1,0\nfold towel,B,0,66.4,3\nfold towel,B,1,44.6,1\nfold towel,B,0,66.4,2\npour into cup,A,1,33.1,1\npour into cup,B,0,44.9,2";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function wilson(k, n, z) { z = z || 1.96; if (!n) return [0, 1]; const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return [Math.max(0, c - h), Math.min(1, c + h)]; }
  function parse(text) {
    const lines = text.trim().split(/\r?\n/), head = lines.shift().split(",").map((s) => s.trim().toLowerCase()), out = [], bad = [];
    const ix = (k) => head.indexOf(k);
    ["task", "policy", "success", "duration_s", "interventions"].forEach((k) => { if (ix(k) < 0) throw new Error("missing column " + k); });
    lines.forEach((l, i) => { const c = l.split(",").map((s) => s.trim()); const r = { task: c[ix("task")], policy: c[ix("policy")], success: +c[ix("success")], duration_s: +c[ix("duration_s")], interventions: +c[ix("interventions")] };
      if (!r.task || !r.policy || !(r.success === 0 || r.success === 1) || isNaN(r.duration_s) || isNaN(r.interventions)) bad.push(i + 2); else out.push(r); });
    return { rows: out, bad };
  }
  const pct = (x) => (x * 100).toFixed(0) + "%";
  function render() {
    let res; try { res = parse($("rc-csv").value); } catch (e) { $("rc-msg").textContent = "Not used: " + e.message; return; }
    $("rc-msg").textContent = res.rows.length + " episodes read" + (res.bad.length ? "; skipped lines " + res.bad.join(", ") + " (bad values)" : "") + ".";
    const by = {}; res.rows.forEach((r) => { const t = (by[r.task] = by[r.task] || {}), p = (t[r.policy] = t[r.policy] || { n: 0, k: 0, d: 0, iv: 0 }); p.n++; p.k += r.success; p.d += r.duration_s; p.iv += r.interventions; });
    let h = '<table class="rc-t"><thead><tr><th>Task</th><th>Policy</th><th>n</th><th>Success</th><th>Wilson 95%</th><th>Interval</th><th>Mean s</th><th>Mean interv.</th><th>Verdict</th></tr></thead><tbody>';
    Object.keys(by).forEach((task) => {
      const pols = Object.keys(by[task]).sort(), st = pols.map((p) => { const s = by[task][p]; return Object.assign({ p, ci: wilson(s.k, s.n) }, s); });
      let verdict;
      if (st.length < 2) verdict = '<span class="rc-flag">only one policy</span>';
      else { const [a, b] = st, few = st.some((s) => s.n < 10), ov = a.ci[0] <= b.ci[1] && b.ci[0] <= a.ci[1];
        verdict = few || ov ? '<span class="rc-flag">too few episodes to call' + (few ? " (n &lt; 10)" : " (intervals overlap)") + "</span>" : '<span class="rc-win">' + esc((a.k / a.n > b.k / b.n ? a : b).p) + " ahead</span>"; }
      st.forEach((s, i) => { h += "<tr>" + (i === 0 ? '<td rowspan="' + st.length + '"><b>' + esc(task) + "</b></td>" : "") + "<td>" + esc(s.p) + "</td><td>" + s.n + "</td><td>" + pct(s.k / s.n) + " (" + s.k + "/" + s.n + ")</td><td>" + pct(s.ci[0]) + " to " + pct(s.ci[1]) + '</td><td><div class="rc-ci"><span style="left:' + s.ci[0] * 100 + "%;width:" + (s.ci[1] - s.ci[0]) * 100 + '%"></span><i style="left:' + (s.k / s.n) * 100 + '%"></i></div></td><td>' + (s.d / s.n).toFixed(1) + "</td><td>" + (s.iv / s.n).toFixed(2) + "</td>" + (i === 0 ? '<td rowspan="' + st.length + '">' + verdict + "</td>" : "") + "</tr>"; });
    });
    $("rc-out").innerHTML = h + "</tbody></table>";
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("rc-csv").value = SAMPLE; $("rc-run").onclick = render; $("rc-reset").onclick = () => { $("rc-csv").value = SAMPLE; render(); }; render();
  });
})();
