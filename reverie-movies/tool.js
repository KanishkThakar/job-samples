/* Scene continuity test set (demo). Six short storyboarded scenes, each with a written list of what must stay fixed
   (a scene sheet) and synthetic per-shot metadata standing in for rendered shots, with hard cases planted on purpose:
   a scar that changes cheeks, a cup that is full again after the cut, an eyeline across the table, daylight in a
   night scene, a jacket that drifts from navy to near black, and a plain shot and reverse shot scene that should be
   easy. Every shot is marked by hand with its breaks. Each release is a set of continuity rules; the tool runs it on
   every shot, reports what changed, which breaks a viewer would notice, which shot to make again, and scores misses
   and false alarms. No footage: all metadata, names and colours are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const CAST = { Ada: { scar: "left cheek", jacket: { name: "navy", hex: "#1F2A44" } }, Ben: { scar: "none", jacket: { name: "brown", hex: "#6B4F2A" } } };
  const DELTA = 40; // RGB distance above which a colour change reads as a different garment
  const CUP_LEVEL = { empty: 0, half: 1, full: 2 };
  const KIND = { scar: "mark on face", prop: "prop state", eyeline: "eyeline", time: "time of day", costume: "costume colour" };

  const S = (n, who, pos, gaze, extra) => Object.assign({ n, who, pos, gaze, scar: CAST[who].scar, jacket: Object.assign({}, CAST[who].jacket), window: "day" }, extra || {});
  const SCENES = [
    { id: "S1", tag: "plain shot and reverse shot", time: "day", text: "Ada and Ben talk across a kitchen table.",
      shots: [S(1, "Ada", "left", "right"), S(2, "Ben", "right", "left"), S(3, "Ada", "left", "right", { jacket: { name: "navy", hex: "#22294A" } }), S(4, "Ben", "right", "left")], gold: [] },
    { id: "S2", tag: "scar changes cheeks", time: "day", text: "Ada reads a letter at the window.",
      shots: [S(1, "Ada", "left", "right"), S(2, "Ada", "left", "right", { scar: "right cheek" }), S(3, "Ada", "left", "right")], gold: [[2, "scar"]] },
    { id: "S3", tag: "cup full again after the cut", time: "day", text: "Ada drinks coffee while she waits.",
      shots: [S(1, "Ada", "left", "right", { cup: "full" }), S(2, "Ada", "left", "right", { cup: "half", action: "drinks" }), S(3, "Ada", "left", "right", { cup: "half" }), S(4, "Ada", "left", "right", { cup: "full" })], gold: [[4, "prop"]] },
    { id: "S4", tag: "eyeline across the table", time: "day", text: "Ada and Ben argue across the same table.",
      shots: [S(1, "Ada", "left", "right"), S(2, "Ben", "right", "left"), S(3, "Ada", "left", "left")], gold: [[3, "eyeline"]] },
    { id: "S5", tag: "daylight in a night scene", time: "night", text: "Ada locks up the shop after closing.",
      shots: [S(1, "Ada", "left", "right", { window: "dark" }), S(2, "Ada", "left", "right", { window: "day" }), S(3, "Ada", "left", "right", { window: "dark" })], gold: [[2, "time"]] },
    { id: "S6", tag: "navy jacket turns near black", time: "day", text: "Ada walks to the bus stop.",
      shots: [S(1, "Ada", "left", "right"), S(2, "Ada", "left", "right"), S(3, "Ada", "left", "right", { jacket: { name: "navy", hex: "#121418" } })], gold: [[3, "costume"]] }
  ];

  const OPTIONS = {
    scar: [["side", "Check which cheek the mark is on"], ["presence", "Check only that the mark is there"]],
    prop: [["action", "A prop may change only when an action shows it"], ["ignore", "Do not track prop state"]],
    eyeline: [["axis", "Screen-left looks right, screen-right looks left"], ["same", "Every shot looks the same way as shot 1"]],
    time: [["check", "Window light must match the scene's time"], ["skip", "Do not check time of day"]],
    costume: [["delta", "Flag colour more than 40 from the sheet"], ["name", "Compare colour names only"], ["exact", "Flag any change in colour value"]]
  };
  const LABEL = { scar: "Marks on faces", prop: "Props", eyeline: "Eyelines", time: "Time of day", costume: "Costume colour" };
  const GOLD_OPTS = { scar: "side", prop: "action", eyeline: "axis", time: "check", costume: "delta" };
  const RELEASES = {
    "Release A": { scar: "presence", prop: "action", eyeline: "same", time: "check", costume: "exact" },
    "Release B": { scar: "side", prop: "ignore", eyeline: "axis", time: "check", costume: "name" }
  };
  const custom = Object.assign({}, GOLD_OPTS);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.sqrt(x.reduce((s, v, i) => s + (v - y[i]) ** 2, 0)); };
  // The continuity check: every shot against the scene sheet and the shot before it.
  function checkScene(sc, o) {
    const flags = [];
    sc.shots.forEach((sh, i) => {
      const bible = CAST[sh.who], prev = sc.shots[i - 1];
      const flag = (kind, what) => flags.push({ n: sh.n, kind, what });
      if (o.scar === "side" ? sh.scar !== bible.scar : bible.scar !== "none" && sh.scar === "none") flag("scar", "mark on " + sh.scar + ", sheet says " + bible.scar);
      if (o.prop === "action" && prev && sh.cup && prev.cup) {
        const d = CUP_LEVEL[sh.cup] - CUP_LEVEL[prev.cup];
        if ((d < 0 && sh.action !== "drinks") || (d > 0 && sh.action !== "pours")) flag("prop", "cup " + prev.cup + " to " + sh.cup + " with no action shown");
      }
      const want = o.eyeline === "axis" ? (sh.pos === "left" ? "right" : "left") : sc.shots[0].gaze;
      if (sh.gaze !== want) flag("eyeline", "on screen " + sh.pos + ", looks " + sh.gaze + ", expected " + want);
      if (o.time === "check" && sh.window !== (sc.time === "night" ? "dark" : "day")) flag("time", "window shows " + sh.window + " in a " + sc.time + " scene");
      const d = dist(sh.jacket.hex, bible.jacket.hex);
      if (o.costume === "delta" ? d > DELTA : o.costume === "exact" ? d > 0 : sh.jacket.name !== bible.jacket.name) flag("costume", "jacket " + sh.jacket.hex + " is " + d.toFixed(1) + " from " + bible.jacket.hex);
    });
    const key = (n, k) => n + ":" + k, gold = new Set(sc.gold.map(([n, k]) => key(n, k))), got = new Set(flags.map((f) => key(f.n, f.kind)));
    const caught = [...gold].filter((g) => got.has(g)).length, missed = gold.size - caught, falseAlarms = flags.filter((f) => !gold.has(key(f.n, f.kind))).length;
    const remake = [...new Set(flags.map((f) => f.n))].sort((a, b) => a - b);
    return { flags, caught, missed, falseAlarms, remake, goldRemake: [...new Set(sc.gold.map(([n]) => n))], ok: !missed && !falseAlarms };
  }
  const runAll = (o) => SCENES.map((sc) => ({ sc, k: checkScene(sc, o) }));
  if (typeof module === "object" && module) module.exports = { SCENES, CAST, RELEASES, OPTIONS, GOLD_OPTS, checkScene, runAll, dist, DELTA };

  let ver = "Release A", sel = "S1";
  function render() {
    $("rvy-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("rvy-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const sum = (k) => R.reduce((s, x) => s + x.k[k], 0), ok = R.filter((x) => x.k.ok).length, total = SCENES.reduce((s, sc) => s + sc.gold.length, 0);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("rvy-stats").innerHTML = st("Scenes checked right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Breaks caught", sum("caught"), sum("caught") === total ? "good" : "warn", "of " + total + " marked by hand") + st("Breaks missed", sum("missed"), sum("missed") ? "bad" : "good", "a viewer would see these") + st("False alarms", sum("falseAlarms"), sum("falseAlarms") ? "bad" : "good", "shots remade for nothing");
    const worse = R.filter((x, i) => !x.k.ok && A[i].k.ok).map((x) => x.sc.id), better = R.filter((x, i) => x.k.ok && !A[i].k.ok).map((x) => x.sc.id);
    $("rvy-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("rvy-list").innerHTML = R.map((x) => `<button class="case ${x.k.ok ? "pass" : "fail"}" data-k="${x.sc.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.sc.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.sc.id}</b> ${esc(x.sc.tag)}<div class="meta">${x.sc.shots.length} shots, ${x.sc.time}</div><span class="pill ${x.k.ok ? "good" : "bad"}">${x.k.ok ? "checked right" : x.k.missed + " missed, " + x.k.falseAlarms + " false"}</span></button>`).join("");
    const x = R.find((q) => q.sc.id === sel), sc = x.sc, k = x.k;
    const goldOf = (n) => sc.gold.filter(([m]) => m === n).map(([, kd]) => KIND[kd]);
    const rows = sc.shots.map((sh) => { const f = k.flags.filter((q) => q.n === sh.n), g = goldOf(sh.n);
      const verdict = f.map((q) => `<span class="pill ${sc.gold.some(([m, kd]) => m === sh.n && kd === q.kind) ? "good" : "warn"}">${KIND[q.kind]}</span> <span class="small">${esc(q.what)}</span>`).concat(sc.gold.filter(([m, kd]) => m === sh.n && !f.some((q) => q.kind === kd)).map(([, kd]) => `<span class="pill bad">missed ${KIND[kd]}</span>`)).join("<br>") || '<span class="pill good">no change</span>';
      return `<tr><td>${sh.n}</td><td>${sh.who}, screen ${sh.pos}, looks ${sh.gaze}</td><td>${esc(sh.scar)}</td><td><span class="rvy-sw" style="background:${sh.jacket.hex}"></span> ${sh.jacket.name} <span class="mono">${sh.jacket.hex}</span></td><td>${sh.cup ? sh.cup + (sh.action ? " (" + sh.action + ")" : "") : "none"}</td><td>${sh.window}</td><td>${g.length ? esc(g.join(", ")) : "none"}</td><td>${verdict}</td></tr>`; }).join("");
    const sheet = [...new Set(sc.shots.map((s) => s.who))].map((w) => `${w}: mark ${CAST[w].scar}, jacket ${CAST[w].jacket.name} ${CAST[w].jacket.hex}`).join("; ");
    $("rvy-detail").innerHTML = `<div class="label">${sc.id}: ${esc(sc.tag)}</div><p class="small">${esc(sc.text)} Scene sheet: ${esc(sheet)}; time ${sc.time}.</p>
      <div class="rvy-wrap"><table style="min-width:760px"><thead><tr><th>Shot</th><th>Framing</th><th>Mark</th><th>Jacket</th><th>Cup</th><th>Window</th><th>Hand mark</th><th>This release</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small">Make again: ${k.remake.length ? "shot " + k.remake.join(", ") : "none"} (hand-marked: ${k.goldRemake.length ? "shot " + k.goldRemake.join(", ") : "none"}).</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("rvy-custom").innerHTML = `<div class="label">Build your own continuity rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="rvy-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("rvy-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("rvy-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("rvy-c-" + k).onchange = () => { custom[k] = $("rvy-c-" + k).value; render(); }));
    render();
  });
})();
