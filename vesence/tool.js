/* Sign-up funnel A/B calculator (demo). Made-up visitors and conversions per onboarding step for variants A and B.
   Step conversion, drop-off, relative lift and a two-sided two-proportion z-test (pooled) per step. */
(function () {
  const $ = (id) => document.getElementById(id);
  const STEPS = ["Landing visit", "Started sign-up", "Connected email", "First agent task", "Reviewed a change"];
  const SAMPLE = { A: [4000, 1120, 610, 380, 240], B: [4000, 1180, 720, 470, 270] };
  let data = JSON.parse(JSON.stringify(SAMPLE));
  function phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2); let p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
  function ztest(x1, n1, x2, n2) { const p = (x1 + x2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); if (!se) return { z: 0, p: 1 }; const z = (x2 / n2 - x1 / n1) / se; return { z, p: 2 * (1 - phi(Math.abs(z))) }; }
  const pc = (x) => (x * 100).toFixed(1) + "%";
  function render() {
    const alpha = +$("fz-a").value || 0.05; let h = '<table class="fz-t"><thead><tr><th>Step</th><th>A</th><th>B</th><th>A step conv.</th><th>B step conv.</th><th>Lift (B vs A)</th><th>p-value</th><th>Verdict</th></tr></thead><tbody>';
    STEPS.forEach((s, i) => {
      const inp = (v) => '<input type="number" min="0" data-v="' + v + '" data-i="' + i + '" value="' + data[v][i] + '" aria-label="' + v + " " + s + '">';
      if (i === 0) { h += "<tr><td>" + s + "</td><td>" + inp("A") + "</td><td>" + inp("B") + "</td><td colspan=5 class=note>starting visitors</td></tr>"; return; }
      const a = data.A[i] / data.A[i - 1], b = data.B[i] / data.B[i - 1], t = ztest(data.A[i], data.A[i - 1], data.B[i], data.B[i - 1]), lift = (b - a) / a;
      const sig = t.p < alpha, bad = data.A[i] > data.A[i - 1] || data.B[i] > data.B[i - 1];
      h += "<tr><td>" + s + "</td><td>" + inp("A") + "</td><td>" + inp("B") + "</td><td>" + pc(a) + " <small>(drop " + pc(1 - a) + ")</small></td><td>" + pc(b) + " <small>(drop " + pc(1 - b) + ")</small></td><td>" + (lift >= 0 ? "+" : "") + pc(lift) + "</td><td>" + t.p.toFixed(3) + "</td><td>" + (bad ? '<span class="fz-no">a step cannot exceed the one before</span>' : sig ? '<span class="fz-yes">' + (lift > 0 ? "B" : "A") + " better at p &lt; " + alpha + "</span>" : '<span class="fz-no">not significant yet</span>') + "</td></tr>";
    });
    const oa = data.A[4] / data.A[0], ob = data.B[4] / data.B[0], to = ztest(data.A[4], data.A[0], data.B[4], data.B[0]);
    h += "</tbody></table>"; $("fz-out").innerHTML = h;
    $("fz-sum").innerHTML = '<div class="card"><div class="label">End-to-end conversion</div><b class="fz-big">A ' + pc(oa) + " · B " + pc(ob) + '</b></div><div class="card"><div class="label">End-to-end test</div><b class="fz-big">p = ' + to.p.toFixed(3) + '</b><p class="note">' + (to.p < alpha ? "Significant at " + alpha + "." : "Not significant yet: keep the test running.") + "</p></div>";
    $("fz-out").querySelectorAll("input").forEach((el) => (el.onchange = () => { data[el.dataset.v][+el.dataset.i] = Math.max(0, +el.value || 0); render(); }));
  }
  document.addEventListener("DOMContentLoaded", () => { $("fz-a").onchange = render; $("fz-reset").onclick = () => { data = JSON.parse(JSON.stringify(SAMPLE)); render(); }; render(); });
})();
