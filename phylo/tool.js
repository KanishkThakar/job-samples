/* Agent run comparer (demo). Made-up traces for agent versions A and B on the same 12 analysis tasks (sample data).
   Success rate with Wilson 95% intervals, a paired comparison on shared tasks (B wins / ties / losses) with an
   exact McNemar test (two-sided binomial on discordant pairs), mean steps and tool errors, and a verdict. */
(function () {
  const $ = (id) => document.getElementById(id);
  const SAMPLE = "task,version,success,tool_errors,steps\n" + [
    ["scRNA cluster markers", 1, 0, 14, 1, 0, 11], ["DE genes across 2 conditions", 1, 1, 18, 1, 0, 15], ["CRISPR screen hit list", 0, 3, 31, 1, 1, 22],
    ["pathway enrichment", 1, 0, 12, 1, 0, 12], ["variant annotation", 0, 2, 27, 0, 2, 25], ["protein domain lookup", 1, 0, 9, 1, 0, 8],
    ["survival curve for 2 arms", 0, 1, 22, 1, 0, 17], ["batch effect check", 1, 0, 16, 0, 1, 20], ["primer design", 0, 2, 19, 1, 0, 13],
    ["literature summary", 1, 0, 10, 1, 0, 9], ["dose-response fit", 0, 1, 24, 1, 1, 18], ["cell type deconvolution", 1, 1, 21, 1, 0, 16]
  ].map((r) => r[0] + ",A," + r[1] + "," + r[2] + "," + r[3] + "\n" + r[0] + ",B," + r[4] + "," + r[5] + "," + r[6]).join("\n");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function wilson(k, n) { const z = 1.96; if (!n) return [0, 1]; const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return [Math.max(0, c - h), Math.min(1, c + h)]; }
  function binom2(k, n) { if (!n) return 1; let c = 1, s = 0; const m = Math.min(k, n - k); for (let i = 0; i <= n; i++) { if (i > 0) c = (c * (n - i + 1)) / i; if (i <= m || i >= n - m) s += c; } return Math.min(1, s / Math.pow(2, n)); }
  const pc = (x) => (x * 100).toFixed(0) + "%";
  function render() {
    const L = $("ph-csv").value.trim().split(/\r?\n/); L.shift(); const by = {}, bad = [];
    L.forEach((l, i) => { const [t, v, s, e, st] = l.split(",").map((x) => x.trim()); if (!t || !(v === "A" || v === "B") || !(s === "0" || s === "1") || isNaN(+e) || isNaN(+st)) { bad.push(i + 2); return; } (by[t] = by[t] || {})[v] = { s: +s, e: +e, st: +st }; });
    const V = { A: [], B: [] }; Object.values(by).forEach((o) => { ["A", "B"].forEach((v) => o[v] && V[v].push(o[v])); });
    const sum = (v) => { const a = V[v], k = a.filter((x) => x.s).length, ci = wilson(k, a.length); return { n: a.length, k, ci, st: a.reduce((s, x) => s + x.st, 0) / (a.length || 1), e: a.reduce((s, x) => s + x.e, 0) / (a.length || 1) }; };
    const A = sum("A"), B = sum("B"); let w = 0, t = 0, l = 0, rows = "";
    Object.keys(by).forEach((task) => { const a = by[task].A, b = by[task].B; if (!a || !b) return; const r = b.s > a.s ? "B wins" : b.s < a.s ? "B loses" : "tie"; if (r === "B wins") w++; else if (r === "B loses") l++; else t++;
      rows += "<tr><td>" + esc(task) + "</td><td>" + (a.s ? "✓" : "✗") + " · " + a.st + " steps · " + a.e + " err</td><td>" + (b.s ? "✓" : "✗") + " · " + b.st + " steps · " + b.e + " err</td><td class=\"" + (r === "B wins" ? "ph-w" : r === "B loses" ? "ph-l" : "") + "\">" + r + "</td></tr>"; });
    const p = binom2(Math.min(w, l), w + l), alpha = 0.05;
    const verdict = p < alpha ? (w > l ? "B better" : "B worse") : "No clear difference";
    $("ph-msg").textContent = Object.keys(by).length + " tasks read" + (bad.length ? "; skipped lines " + bad.join(", ") : "") + ".";
    const card = (v, s) => '<div class="card"><div class="label">Version ' + v + '</div><b class="ph-big">' + pc(s.k / (s.n || 1)) + "</b> <span class=\"note\">(" + s.k + "/" + s.n + ")</span><p class=\"note\">Wilson 95%: " + pc(s.ci[0]) + " to " + pc(s.ci[1]) + "<br>mean steps " + s.st.toFixed(1) + " · mean tool errors " + s.e.toFixed(2) + "</p></div>";
    $("ph-stats").innerHTML = card("A", A) + card("B", B);
    $("ph-verdict").innerHTML = '<div class="card ph-v ' + (verdict === "B better" ? "good" : verdict === "B worse" ? "badv" : "") + '"><div class="label">Paired verdict (same tasks)</div><b class="ph-big">' + verdict + "</b><p class=\"note\">B wins " + w + " · ties " + t + " · B loses " + l + " · exact McNemar p = " + p.toFixed(3) + (p >= alpha ? " — with " + (w + l) + " tasks that differ, this could be chance. Add tasks before shipping B." : "") + "</p></div>";
    $("ph-out").innerHTML = '<table class="ph-t"><thead><tr><th>Task</th><th>A</th><th>B</th><th>Result</th></tr></thead><tbody>' + rows + "</tbody></table>";
  }
  document.addEventListener("DOMContentLoaded", () => { $("ph-csv").value = SAMPLE; $("ph-run").onclick = render; $("ph-reset").onclick = () => { $("ph-csv").value = SAMPLE; render(); }; render(); });
})();
