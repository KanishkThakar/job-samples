/* Search snippet checker (demo). Estimates rendered width with canvas measureText in Arial (20px titles, 14px
   descriptions), a common stand-in for Google's result font. Limits (~580px title, ~920px description) are rough
   public rules of thumb, not Google's exact rule. */
(function () {
  const $ = (id) => document.getElementById(id);
  const SETS = {
    current: { t: "Confident AI: Enterprise AI Evaluation & Observability Platform", d: "Confident AI is the AI quality platform for enterprise teams to standardize AI evals and observability across the org \u2014 one consistent bar for how every team measures and monitors their AI." },
    fixed: { t: "Confident AI: AI Evaluation and Observability Platform", d: "The AI quality platform for enterprise teams: one standard for AI evals and observability across every team." }
  };
  const LIM = { t: 580, d: 920 };
  const cv = document.createElement("canvas").getContext("2d");
  const w = (s, px) => { cv.font = px + "px Arial, Helvetica, sans-serif"; return cv.measureText(s).width; };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function cut(s, px, lim) {
    if (w(s, px) <= lim) return { shown: s, cutAt: -1 };
    let i = s.length; while (i > 0 && w(s.slice(0, i) + "\u2026", px) > lim) i--;
    const sp = s.lastIndexOf(" ", i); const j = sp > i * 0.6 ? sp : i;
    return { shown: s.slice(0, j) + " \u2026", cutAt: j };
  }
  function row(label, s, px, lim) {
    const width = Math.round(w(s, px)), c = cut(s, px, lim), ok = c.cutAt < 0;
    const mark = ok ? esc(s) : esc(s.slice(0, c.cutAt)) + '<span class="sc-cut">' + esc(s.slice(c.cutAt)) + "</span>";
    return '<div class="card sc-row"><div class="label">' + label + "</div><div class=\"sc-bar\"><span style=\"width:" + Math.min(100, (width / lim) * 100) + '%" class="' + (ok ? "ok" : "bad") + '"></span></div><p class="note">' + s.length + " characters \u00b7 about " + width + "px of ~" + lim + "px \u00b7 " + (ok ? "fits" : "can be cut off; the red part is past the limit") + '</p><p class="sc-txt">' + mark + "</p></div>";
  }
  function render() {
    const t = $("sc-t").value, d = $("sc-d").value;
    $("sc-out").innerHTML = row("Title", t, 20, LIM.t) + row("Meta description", d, 14, LIM.d) +
      '<div class="card sc-serp"><div class="label">Result preview (estimate)</div><span class="sc-u">www.confident-ai.com</span><span class="sc-st">' + esc(cut(t, 20, LIM.t).shown) + '</span><span class="sc-sd">' + esc(cut(d, 14, LIM.d * 1).shown) + "</span></div>";
  }
  document.addEventListener("DOMContentLoaded", () => {
    const load = (k) => { $("sc-t").value = SETS[k].t; $("sc-d").value = SETS[k].d; render(); };
    $("sc-cur").onclick = () => load("current"); $("sc-fix").onclick = () => load("fixed");
    $("sc-t").oninput = render; $("sc-d").oninput = render; load("current");
  });
})();
