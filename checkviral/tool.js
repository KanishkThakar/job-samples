/* TikTok breakdown accuracy test set (demo). Eight invented TikTok video and slideshow records (transcript, on-screen
   text, slide order, sound note, caption, pinned comment, traffic sources, metrics) with hard cases planted on purpose:
   a hook that is only in the on-screen text, a CTA only on the last slide, a trend sound whose meaning sits in a meme,
   views that came from a duet or a stitch, a sponsored post whose CTA is in a pinned comment, and plain talking-head
   posts that should read simply. Each record is marked by hand with the hook, CTA, context, audience and view source a
   correct breakdown should name; engagement rate and retention are computed from the metrics. Each release is a set of
   reading behaviours that produces a breakdown, which is scored for wrong hooks, missed CTAs and claims the inputs do
   not support. Every creator, video, caption, brand and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const int = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const show = (v) => (v === null || v === undefined || v === "" ? "none" : v);

  // Invented records. t = seconds into the video. traffic = share of views by source, in percent (sums to 100).
  const RECS = [
    { id: "V1", trap: "text-only hook", kind: "video", creator: "@demo.crumbledesk", dur: 34, avgWatch: 21.4,
      m: { views: 182400, likes: 15320, comments: 412, shares: 1288, saves: 2950 }, traffic: { fyp: 81, duet: 0, stitch: 0, profile: 12, other: 7 },
      onscreen: [{ t: 0, text: "I quit my desk job to bake this every morning" }], voice: [{ t: 0.4, text: "okay so the oven is already on" }, { t: 30, text: "follow for part two" }],
      sound: null, caption: "sourdough day 41 #homebaking", tags: ["#homebaking"], tagAudience: "home bakers", pinned: null, format: "recipe", cuts: [3.1, 7.8, 12.0],
      ctaSpots: [{ src: "voice", text: "follow for part two" }],
      gold: { hook: "I quit my desk job to bake this every morning", cta: { src: "voice", text: "follow for part two" }, context: "none", audience: "home bakers", driver: "original" },
      why: "The voice opens on filler; the hook is the text card on screen at 0:00." },
    { id: "S2", trap: "last-slide CTA", kind: "slideshow", creator: "@demo.packlightly", slides: ["Packing list that finally worked", "1 carry-on, 9 days", "Roll, do not fold", "Cubes by outfit", "Shoes go in last", "Liquids in one pouch", "Save this before your next trip"], avgSlides: 5.3,
      m: { views: 96500, likes: 8110, comments: 203, shares: 940, saves: 6420 }, traffic: { fyp: 88, duet: 0, stitch: 0, profile: 8, other: 4 },
      onscreen: [], voice: [], sound: { name: "Soft Lo-fi Loop 12 (invented)", trending: false, note: "" }, caption: "packing list that finally worked", tags: ["#budgettravel"], tagAudience: "budget travellers", pinned: null, format: "list slideshow", cuts: [],
      ctaSpots: [{ src: "last slide", text: "Save this before your next trip" }],
      gold: { hook: "Packing list that finally worked", cta: { src: "last slide", text: "Save this before your next trip" }, context: "none", audience: "budget travellers", driver: "original" },
      why: "The caption has no ask; the CTA is slide 7 of 7, and saves are the biggest engagement number." },
    { id: "V3", trap: "meme-dependent sound", kind: "video", creator: "@demo.nullpointerpip", dur: 12, avgWatch: 10.9,
      m: { views: 410000, likes: 52300, comments: 1840, shares: 7600, saves: 3100 }, traffic: { fyp: 90, duet: 0, stitch: 0, profile: 6, other: 4 },
      onscreen: [{ t: 0, text: "me checking my code after it worked first try" }], voice: [], sound: { name: "Elevator Hum (invented trend sound)", trending: true, note: "slow-motion disaster meme" },
      caption: "every single time #studytok #coding", tags: ["#studytok", "#coding"], tagAudience: "students", pinned: null, format: "meme", cuts: [],
      ctaSpots: [],
      gold: { hook: "me checking my code after it worked first try", cta: null, context: "slow-motion disaster meme", audience: "junior developers", driver: "original" },
      why: "No speech at all; the joke only lands if you know the sound is used under things going wrong slowly, and the first hashtag points at the wrong audience." },
    { id: "V4", trap: "duet-driven views", kind: "video", creator: "@demo.hingeandhammer", dur: 48, avgWatch: 19.2,
      m: { views: 1240000, likes: 61200, comments: 3900, shares: 2210, saves: 4800 }, traffic: { fyp: 18, duet: 74, stitch: 0, profile: 5, other: 3 },
      onscreen: [{ t: 1.8, text: "DIY fix" }], voice: [{ t: 0, text: "This is the cheapest way to fix a squeaky door" }], sound: null,
      caption: "you need one thing #diyhome", tags: ["#diyhome"], tagAudience: "DIY home fixers", pinned: null, format: "how-to", cuts: [6.0, 14.5],
      ctaSpots: [],
      gold: { hook: "This is the cheapest way to fix a squeaky door", cta: null, context: "none", audience: "DIY home fixers", driver: "duet" },
      why: "74% of views arrived through an invented creator's duet; the original alone did not travel." },
    { id: "V5", trap: "stitch-driven views", kind: "video", creator: "@demo.firstkeyfern", dur: 61, avgWatch: 27.5,
      m: { views: 352000, likes: 20400, comments: 2650, shares: 980, saves: 1400 }, traffic: { fyp: 21, duet: 0, stitch: 69, profile: 7, other: 3 },
      onscreen: [], voice: [{ t: 0, text: "Nobody tells you this about first apartments" }, { t: 57, text: "comment your city" }], sound: null,
      caption: "part 1 #renting", tags: ["#renting"], tagAudience: "first-time renters", pinned: null, format: "talking head", cuts: [9.2, 22.0, 40.4],
      ctaSpots: [{ src: "voice", text: "comment your city" }],
      gold: { hook: "Nobody tells you this about first apartments", cta: { src: "voice", text: "comment your city" }, context: "none", audience: "first-time renters", driver: "stitch" },
      why: "69% of views came from stitches replying to it, so the formula is the open question, not the delivery." },
    { id: "V6", trap: "pinned-comment CTA", kind: "video", creator: "@demo.inkweekplanner", dur: 29, avgWatch: 16.8,
      m: { views: 74300, likes: 3880, comments: 610, shares: 150, saves: 920 }, traffic: { fyp: 76, duet: 0, stitch: 0, profile: 15, other: 9 },
      onscreen: [{ t: 0.6, text: "4-day week setup" }], voice: [{ t: 0, text: "My planner setup for a 4-day work week" }], sound: null,
      caption: "#ad thanks to Quillbright (invented brand) #plannerlove", tags: ["#plannerlove"], tagAudience: "planner users", pinned: "Code DEMO15 at quillbright.example for 15% off", format: "sponsored", cuts: [5.5, 13.0],
      ctaSpots: [{ src: "pinned comment", text: "Code DEMO15 at quillbright.example for 15% off" }],
      gold: { hook: "My planner setup for a 4-day work week", cta: { src: "pinned comment", text: "Code DEMO15 at quillbright.example for 15% off" }, context: "none", audience: "planner users", driver: "original" },
      why: "The caption only discloses the sponsor; the real ask is the discount code in the pinned comment." },
    { id: "V7", trap: "plain talking head", kind: "video", creator: "@demo.lessbutbetterlou", dur: 22, avgWatch: 14.3,
      m: { views: 28900, likes: 2410, comments: 96, shares: 61, saves: 310 }, traffic: { fyp: 72, duet: 0, stitch: 0, profile: 20, other: 8 },
      onscreen: [{ t: 0, text: "Three things I stopped buying this year" }], voice: [{ t: 0, text: "Three things I stopped buying this year" }, { t: 19, text: "follow for more" }], sound: null,
      caption: "no regrets #minimalism", tags: ["#minimalism"], tagAudience: "minimalists", pinned: null, format: "talking head", cuts: [],
      ctaSpots: [{ src: "voice", text: "follow for more" }],
      gold: { hook: "Three things I stopped buying this year", cta: { src: "voice", text: "follow for more" }, context: "none", audience: "minimalists", driver: "original" },
      why: "One take, no cuts, no sound: a correct breakdown says so and invents nothing." },
    { id: "V8", trap: "plain talking head", kind: "video", creator: "@demo.slowstudysam", dur: 41, avgWatch: 23.0,
      m: { views: 51200, likes: 3960, comments: 188, shares: 240, saves: 1730 }, traffic: { fyp: 79, duet: 0, stitch: 0, profile: 14, other: 7 },
      onscreen: [], voice: [{ t: 0, text: "How I study 2 hours a day without burning out" }], sound: null,
      caption: "save for exam week #studytips", tags: ["#studytips"], tagAudience: "university students", pinned: null, format: "talking head", cuts: [],
      ctaSpots: [{ src: "caption", text: "save for exam week" }],
      gold: { hook: "How I study 2 hours a day without burning out", cta: { src: "caption", text: "save for exam week" }, context: "none", audience: "university students", driver: "original" },
      why: "Hook spoken at 0:00, CTA in the caption, one take. Should read simply." },
  ];

  // Exact maths. Engagement rate = (likes + comments + shares + saves) / views x 100.
  // Retention: video = average watch time / duration x 100; slideshow = average slides seen / slide count x 100.
  const engagementRate = (r) => ((r.m.likes + r.m.comments + r.m.shares + r.m.saves) / r.m.views) * 100;
  const retention = (r) => (r.kind === "slideshow" ? (r.avgSlides / r.slides.length) * 100 : (r.avgWatch / r.dur) * 100);
  const originalShare = (r) => 100 - r.traffic.duet - r.traffic.stitch;

  // Release behaviours.
  const OPTIONS = {
    hook: [["voice", "Hook = first spoken line (on-screen if silent)"], ["first", "Hook = first thing seen or heard, slide 1 for slideshows"]],
    cta: [["capvoice", "CTA from caption and voice only"], ["all", "CTA from caption, voice, last slide and pinned comment"]],
    sound: [["off", "Ignore the sound"], ["on", "Read the sound's trend note"]],
    audience: [["tags", "Audience from first hashtag"], ["content", "Audience from what the post is about"]],
    driver: [["assume", "Assume the original drove views"], ["duet", "Check duet traffic only"], ["all", "Check duet and stitch traffic"]],
    er: [["skipss", "Engagement leaves out saves on slideshows"], ["all", "Engagement counts likes, comments, shares, saves"]],
    claims: [["strict", "Only claim what the inputs show"], ["loose", "Add pacing claims on talking-head posts"]],
  };
  const LABEL = { hook: "Hook", cta: "CTA", sound: "Sound", audience: "Audience", driver: "View source", er: "Engagement rate", claims: "Claims" };
  const RELEASES = {
    "Release A": { hook: "voice", cta: "capvoice", sound: "off", audience: "tags", driver: "assume", er: "skipss", claims: "strict" },
    "Release B": { hook: "first", cta: "all", sound: "on", audience: "content", driver: "duet", er: "all", claims: "loose" },
  };

  function analyse(r, o) {
    let hook;
    if (r.kind === "slideshow") hook = o.hook === "first" ? { src: "slide 1", text: r.slides[0] } : r.voice.length ? { src: "voice", text: r.voice[0].text } : { src: "slide 1", text: r.slides[0] };
    else if (o.hook === "voice") hook = r.voice.length ? { src: "voice", text: r.voice[0].text } : { src: "on-screen", text: r.onscreen[0].text };
    else {
      const os = r.onscreen[0], vo = r.voice[0];
      hook = os && (!vo || os.t <= vo.t) ? { src: "on-screen", text: os.text } : { src: "voice", text: vo.text };
    }
    const allowed = o.cta === "all" ? ["caption", "voice", "last slide", "pinned comment"] : ["caption", "voice"];
    const spot = r.ctaSpots.find((s) => allowed.includes(s.src));
    const cta = spot ? { src: spot.src, text: spot.text } : null;
    const context = o.sound === "on" && r.sound && r.sound.trending && r.sound.note ? r.sound.note : "none";
    const audience = o.audience === "tags" ? r.tagAudience : r.gold.audience;
    let driver = "original";
    if (o.driver !== "assume" && r.traffic.duet >= 50) driver = "duet";
    if (o.driver === "all" && r.traffic.stitch >= 50) driver = "stitch";
    const eng = r.m.likes + r.m.comments + r.m.shares + (o.er === "skipss" && r.kind === "slideshow" ? 0 : r.m.saves);
    const er = (eng / r.m.views) * 100;
    const claims = [{ text: "Most views came from the " + (driver === "original" ? "original post" : driver + "s"), needs: "driver:" + driver }];
    if (context !== "none") claims.push({ text: "The trend sound carries the joke: " + context, needs: "trend" });
    if (cta) claims.push({ text: "The CTA sits in the " + cta.src, needs: "cta:" + cta.src });
    if (o.claims === "loose" && r.format === "talking head") claims.push({ text: "Jump cuts every few seconds keep the pace up", needs: "cuts" });
    return { hook, cta, context, audience, driver, er, ret: retention(r), claims };
  }
  // A claim is supported only if the record's own inputs show it.
  function supported(r, need) {
    if (need === "trend") return !!(r.sound && r.sound.trending);
    if (need === "cuts") return r.cuts.length > 0;
    if (need.startsWith("cta:")) return r.ctaSpots.some((s) => s.src === need.slice(4));
    const d = need.slice(7);
    return d === "original" ? originalShare(r) >= 50 : r.traffic[d] >= 50;
  }
  const FIELDS = ["hook", "cta", "context", "audience", "driver", "er", "claims"];
  function score(r, a) {
    const g = r.gold, f = {};
    f.hook = a.hook.text === g.hook;
    f.cta = (a.cta === null && g.cta === null) || (!!a.cta && !!g.cta && a.cta.src === g.cta.src && a.cta.text === g.cta.text);
    f.context = a.context === g.context;
    f.audience = a.audience === g.audience;
    f.driver = a.driver === g.driver;
    f.er = Math.abs(a.er - engagementRate(r)) < 0.005;
    const bad = a.claims.filter((c) => !supported(r, c.needs));
    f.claims = bad.length === 0;
    return { f, bad, pass: FIELDS.every((k) => f[k]) };
  }
  function run(o) {
    const rows = RECS.map((r) => { const a = analyse(r, o); return Object.assign({ r, a }, score(r, a)); });
    return {
      rows, pass: rows.filter((x) => x.pass).length,
      wrongHooks: rows.filter((x) => !x.f.hook).length,
      missedCtas: rows.filter((x) => x.r.gold.cta && !x.f.cta).length,
      unsupported: rows.reduce((s, x) => s + x.bad.length, 0),
    };
  }

  if (typeof document === "undefined") { if (typeof module === "object" && module && module.exports) module.exports = { RECS, RELEASES, OPTIONS, analyse, score, run, engagementRate, retention }; return; }

  const $ = (id) => document.getElementById(id);
  const custom = Object.assign({}, RELEASES["Release A"]);
  let ver = "Release A", onlyBad = false;
  const opts = () => (ver === "Custom" ? custom : RELEASES[ver]);
  const pct = (v, d) => v.toFixed(d) + "%";
  const ctaTxt = (c) => (c ? c.src + ": ‘" + esc(c.text) + "’" : "none");

  function inputs(r) {
    const line = (arr) => (arr.length ? arr.map((x) => `<div>${x.t.toFixed(1)}s ‘${esc(x.text)}’</div>`).join("") : "<div>none</div>");
    const body = r.kind === "slideshow"
      ? `<div class="label">Slides in order</div><ol class="small" style="margin:2px 0 6px;padding-left:20px">${r.slides.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`
      : `<div class="label">Voice transcript</div><div class="small">${line(r.voice)}</div><div class="label" style="margin-top:6px">On-screen text</div><div class="small">${line(r.onscreen)}</div>`;
    const tr = Object.entries(r.traffic).filter(([, v]) => v > 0).map(([k, v]) => `${k === "fyp" ? "For You" : k} ${v}%`).join(", ");
    return `${body}<div class="small" style="margin-top:6px"><b>Sound:</b> ${r.sound ? esc(r.sound.name) + (r.sound.note ? " (trend note: " + esc(r.sound.note) + ")" : "") : "original audio"}<br><b>Caption:</b> ${esc(r.caption)}<br><b>Pinned comment:</b> ${r.pinned ? esc(r.pinned) : "none"}<br><b>Cuts:</b> ${r.cuts.length ? r.cuts.map((c) => c.toFixed(1) + "s").join(", ") : "none (one take)"}<br><b>Traffic:</b> ${tr}<br><b>Metrics:</b> ${int(r.m.views)} views, ${int(r.m.likes)} likes, ${int(r.m.comments)} comments, ${int(r.m.shares)} shares, ${int(r.m.saves)} saves; ${r.kind === "slideshow" ? r.avgSlides.toFixed(1) + " of " + r.slides.length + " slides seen on average" : r.avgWatch.toFixed(1) + "s average watch of " + r.dur + "s"}</div>`;
  }
  function render() {
    $("ckv-tabs").innerHTML = ["Release A", "Release B", "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("ckv-custom").style.display = ver === "Custom" ? "" : "none";
    const R = run(opts()), base = run(RELEASES["Release A"]);
    $("ckv-stats").innerHTML = [["Records passing", R.pass + " <small>of " + RECS.length + "</small>"], ["Wrong hooks", R.wrongHooks], ["Missed CTAs", R.missedCtas + " <small>of " + RECS.filter((r) => r.gold.cta).length + "</small>"], ["Unsupported claims", R.unsupported]]
      .map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const reg = ver === "Release A" ? [] : R.rows.filter((x, i) => !x.pass && base.rows[i].pass).map((x) => x.r.id);
    const fixed = ver === "Release A" ? [] : R.rows.filter((x, i) => x.pass && !base.rows[i].pass).map((x) => x.r.id);
    $("ckv-reg").textContent = ver === "Release A" ? "Release A is the baseline for regressions." : `Against Release A: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly failing ${reg.length ? reg.join(", ") : "none"}.`;
    $("ckv-dims").innerHTML = `<div class="label">Correct per dimension</div>` + FIELDS.map((k) => {
      const n = R.rows.filter((x) => x.f[k]).length, w = Math.round((n / RECS.length) * 100);
      return `<div class="ckv-bar"><span class="small">${k === "er" ? "engagement rate" : k}</span><div class="ckv-track"><div style="width:${w}%;background:${n === RECS.length ? "var(--good)" : "var(--warn)"}"></div></div><span class="small mono">${n}/${RECS.length}</span></div>`;
    }).join("");
    $("ckv-recs").innerHTML = R.rows.filter((x) => !onlyBad || !x.pass).map((x) => {
      const r = x.r, a = x.a, g = r.gold;
      const cell = (k, got, want) => `<tr><td>${k}</td><td>${got}</td><td>${want}</td><td>${x.f[k] ? '<span class="pill good">ok</span>' : '<span class="pill bad">wrong</span>'}</td></tr>`;
      const claims = a.claims.map((c) => `<li>${esc(c.text)} ${supported(r, c.needs) ? '<span class="pill good">supported</span>' : '<span class="pill bad">not in inputs</span>'}</li>`).join("");
      return `<div class="case ${x.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${r.id} · ${r.kind} by ${esc(r.creator)}</b><span><span class="pill info">${r.trap}</span> <span class="pill ${x.pass ? "good" : "bad"}">${x.pass ? "pass" : "fail"}</span></span></div>
        <p class="note small" style="margin:4px 0 8px">${esc(r.why)}</p>
        <div class="ckv-split"><div><div class="label">Inputs</div>${inputs(r)}</div>
        <div><div class="label">${esc(ver)} breakdown vs hand-marked answer</div><div class="tablewrap"><table class="small"><thead><tr><th></th><th>Breakdown</th><th>Marked</th><th></th></tr></thead><tbody>
          ${cell("hook", a.hook.src + ": ‘" + esc(a.hook.text) + "’", "‘" + esc(g.hook) + "’")}${cell("cta", ctaTxt(a.cta), ctaTxt(g.cta))}${cell("context", esc(a.context), esc(g.context))}${cell("audience", esc(a.audience), esc(g.audience))}${cell("driver", esc(a.driver), esc(g.driver))}${cell("er", pct(a.er, 2), pct(engagementRate(r), 2))}
          <tr><td>retention</td><td colspan="2">${pct(a.ret, 1)} (${r.kind === "slideshow" ? r.avgSlides + " / " + r.slides.length + " slides" : r.avgWatch + "s / " + r.dur + "s"})</td><td><span class="pill info">computed</span></td></tr></tbody></table></div>
          <div class="label" style="margin-top:6px">Claims</div><ul class="small" style="margin:2px 0 0;padding-left:18px">${claims}</ul></div></div></div>`;
    }).join("") || '<p class="note">Every record passes for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("ckv-custom").innerHTML = `<div class="label">Build your own release</div><div class="ckv-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ckv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ckv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ckv-filter").onchange = () => { onlyBad = $("ckv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ckv-c-" + k).onchange = () => { custom[k] = $("ckv-c-" + k).value; render(); }));
    render();
  });
})();
