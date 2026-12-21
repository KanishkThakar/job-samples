/* Cross-platform post and webhook test set (demo). Twelve invented requests in the shape of a unified posting API
   (content, mediaItems, platforms with accountIds, publishNow or scheduledFor) with hard cases planted on purpose:
   borderline video aspect ratios and lengths, captions at and over per-platform limits, emoji that count differently
   in code points and UTF-16 units, a token that expires before a scheduled retry, a success response for a post that
   never appears, a timeout after the post was created, duplicate and out-of-order comment webhooks, and plain posts
   that should publish everywhere. Each case is marked by hand with the right result per platform. Each release is a
   set of pipeline behaviours run against a scripted sandbox of platform responses; the script reports wrong
   acceptances, wrong rejections, truncated captions, missed retries, false successes and duplicate or out-of-order
   events. Platform names are labels only: every account, post and limit here is invented, and the per-platform limits
   are placeholders, not real platform rules. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Placeholder rules per platform (invented numbers, not the real platforms' rules).
  // cap: caption limit in Unicode code points; dur: video seconds [min, max], both inclusive; ar: width / height [min, max].
  const RULES = {
    instagram: { name: "Instagram", cap: 150, dur: [3, 75], ar: [0.5625, 1], video: false },
    tiktok: { name: "TikTok", cap: 120, dur: [3, 45], ar: [0.5, 1], video: true },
    youtube: { name: "YouTube", cap: 90, dur: [2, 480], ar: [0.5, 2], video: true },
    linkedin: { name: "LinkedIn", cap: 200, dur: [3, 120], ar: [0.8, 2.4], video: false },
    x: { name: "X", cap: 130, dur: [1, 70], ar: [0.5, 2], video: false },
  };
  const PLATS = Object.keys(RULES);
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const cps = (s) => [...s].length; // Unicode code points

  // Invented captions for an invented shop, Wickhollow Candle Co.
  const CAP = {
    short: "Winter batch is live: cedar, smoked pear and fig.",
    c140: "Winter batch is live at Wickhollow: cedar, smoked pear and fig, poured by hand in small runs. Tins are recycled, wicks are cotton. Ships now",
    emoji: "Wickhollow new batch \u{1F525} cedar, smoked pear and fig \u{1F33F} poured by hand in small runs \u{1F381} recycled tins, cotton wicks \u{1F4E6} ships",
    sched: "Studio sale starts today at nine. Seconds and end-of-line tins, all half price.",
    vid: "How we pour a batch, start to finish.",
  };
  const IMG = { type: "image", url: "https://cdn.wickhollow.example/media/9001.jpg", w: 1080, h: 1080 };
  const vid = (id, w, h, sec) => ({ type: "video", url: `https://cdn.wickhollow.example/media/${id}.mp4`, w, h, sec });
  const ACC = { instagram: "acc_9ig41", tiktok: "acc_9tk17", youtube: "acc_9yt08", linkedin: "acc_9li33", x: "acc_9xx52" };
  // Token expiry in minutes after midnight; refresh: whether the refresh token still works.
  const TOKENS = { default: { exp: 24 * 60, refresh: true }, c09linkedin: { exp: 9 * 60 + 10, refresh: true } };

  // Cases. sandbox: scripted platform responses per attempt; mark: the right result per platform, set by hand.
  const CASES = [
    { id: "C01", trap: "plain post", title: "Image post to three networks", at: 600, now: true, caption: CAP.short, media: [IMG], to: ["instagram", "linkedin", "x"],
      mark: { instagram: "published", linkedin: "published", x: "published" } },
    { id: "C02", trap: "plain post", title: "Square 30 s video to all five", at: 600, now: true, caption: CAP.vid, media: [vid(9002, 1080, 1080, 30)], to: PLATS,
      mark: { instagram: "published", tiktok: "published", youtube: "published", linkedin: "published", x: "published" } },
    { id: "C03", trap: "borderline video format", title: "Vertical 9:16 video to four networks", at: 600, now: true, caption: CAP.vid, media: [vid(9003, 1080, 1920, 20)], to: ["instagram", "tiktok", "linkedin", "x"],
      mark: { instagram: "published", tiktok: "published", linkedin: "rejected:aspect_ratio", x: "published" } },
    { id: "C04", trap: "borderline video format", title: "1080 by 1352 video, just under 4:5", at: 600, now: true, caption: CAP.vid, media: [vid(9004, 1080, 1352, 15)], to: ["instagram", "linkedin"],
      mark: { instagram: "published", linkedin: "rejected:aspect_ratio" } },
    { id: "C05", trap: "borderline video format", title: "45.4 s video against a 45 s limit", at: 600, now: true, caption: CAP.vid, media: [vid(9005, 1080, 1920, 45.4)], to: ["tiktok", "youtube"],
      mark: { tiktok: "rejected:video_too_long", youtube: "published" } },
    { id: "C06", trap: "borderline video format", title: "Exactly 45.0 s video", at: 600, now: true, caption: CAP.vid, media: [vid(9006, 1080, 1920, 45)], to: ["tiktok", "instagram"],
      mark: { tiktok: "published", instagram: "published" } },
    { id: "C07", trap: "caption limit", title: "140-character caption to three networks", at: 600, now: true, caption: CAP.c140, media: [IMG], to: ["instagram", "linkedin", "x"],
      mark: { instagram: "published", linkedin: "published", x: "rejected:caption_too_long" } },
    { id: "C08", trap: "caption limit", title: "118 code points with 4 emoji, 122 UTF-16 units", at: 600, now: true, caption: CAP.emoji, media: [vid(9008, 1080, 1920, 20)], to: ["tiktok", "x"],
      mark: { tiktok: "published", x: "published" } },
    { id: "C09", trap: "expiring token", title: "Scheduled 09:00, rate limited, token expires 09:10", at: 540, caption: CAP.sched, media: [IMG], to: ["linkedin", "instagram"],
      tokens: { linkedin: TOKENS.c09linkedin }, sandbox: { linkedin: [{ code: 429, retryAfter: 15 }, { code: 201 }] },
      mark: { linkedin: "published", instagram: "published" } },
    { id: "C10", trap: "silent platform failure", title: "Success response, post never appears", at: 600, now: true, caption: CAP.vid, media: [vid(9010, 1080, 1080, 30)], to: ["youtube", "tiktok"],
      sandbox: { youtube: [{ code: 201, visible: false }] },
      mark: { youtube: "failed:not_visible", tiktok: "published" } },
    { id: "C11", trap: "timeout after create", title: "Timeout, but the post was created", at: 600, now: true, caption: CAP.short, media: [IMG], to: ["x"],
      sandbox: { x: [{ code: "timeout", created: true }, { code: 201 }] },
      mark: { x: "published" } },
    { id: "C12", trap: "duplicate and out-of-order webhooks", title: "Comment events on one Instagram post", hooks: true,
      // Inbound deliveries in arrival order. t = platform event time, arr = arrival time (seconds after 10:00:00).
      inbound: [
        { evt: "evt_9901", type: "comment.created", obj: "cmt_91", t: 1, arr: 2, text: "Is the fig one back?" },
        { evt: "evt_9903", type: "comment.updated", obj: "cmt_91", t: 6, arr: 7, text: "Is the fig one back in stock?" },
        { evt: "evt_9904", type: "comment.deleted", obj: "cmt_92", t: 9, arr: 10 },
        { evt: "evt_9902", type: "comment.created", obj: "cmt_92", t: 4, arr: 11, text: "first!!" },
        { evt: "evt_9901", type: "comment.created", obj: "cmt_91", t: 1, arr: 13, text: "Is the fig one back?" },
        { evt: "evt_9905", type: "comment.created", obj: "cmt_93", t: 12, arr: 13, text: "Ordered two cedar tins." },
        { evt: "evt_9905", type: "comment.created", obj: "cmt_93", t: 12, arr: 20, text: "Ordered two cedar tins." },
      ],
      markHooks: { order: ["evt_9901", "evt_9902", "evt_9903", "evt_9904", "evt_9905"], final: ["cmt_91: Is the fig one back in stock?", "cmt_93: Ordered two cedar tins."] } },
  ];

  // Pipeline behaviours. The first option of each row is the correct one.
  const OPTIONS = {
    aspect: [["exact", "exact ratio (cross-multiplied)"], ["round2", "ratio and limits rounded to 2 decimals"]],
    dur: [["exact", "exact seconds, limits inclusive"], ["round", "rounded to whole seconds"], ["excl", "upper limit exclusive"]],
    count: [["cp", "Unicode code points"], ["utf16", "UTF-16 code units"]],
    over: [["reject", "reject that platform: caption_too_long"], ["cut", "cut to the limit and publish"]],
    refresh: [["every", "before every attempt"], ["first", "before the first attempt only"]],
    verify: [["read", "read the post back before reporting published"], ["trust", "trust the success response"]],
    retry: [["lookup", "look the post up by idempotency key first"], ["blind", "retry blindly"]],
    dedupe: [["id", "drop repeated event ids"], ["none", "forward every delivery"]],
    order: [["window", "order by platform time within a 30 s window"], ["arrival", "forward in arrival order"]],
  };
  const LABEL = { aspect: "Aspect ratio check", dur: "Video length check", count: "Caption length counted in", over: "Caption over the limit", refresh: "Token refresh", verify: "After a success response", retry: "Retry after a timeout", dedupe: "Webhook duplicates", order: "Webhook order" };
  const REF = Object.fromEntries(Object.entries(OPTIONS).map(([k, v]) => [k, v[0][0]]));
  const VERSIONS = {
    "Release 9.4.0": Object.assign({}, REF, { aspect: "round2", over: "cut", refresh: "first", verify: "trust", dedupe: "none", order: "arrival" }),
    "Release 9.5.0": Object.assign({}, REF, { count: "utf16", verify: "trust" }),
  };
  const custom = Object.assign({}, VERSIONS["Release 9.4.0"]);

  // Pre-flight checks for one platform. Returns { reason } to reject, or { caption } to send.
  function preflight(C, p, o) {
    const R = RULES[p], v = C.media.find((m) => m.type === "video");
    if (R.video && !v) return { reason: "video_required" };
    if (v) {
      const r2 = (x) => Math.round(x * 100) / 100;
      const arOk = o.aspect === "round2" ? r2(v.w / v.h) >= r2(R.ar[0]) && r2(v.w / v.h) <= r2(R.ar[1])
        : v.w * 1e4 >= Math.round(R.ar[0] * 1e4) * v.h && v.w * 1e4 <= Math.round(R.ar[1] * 1e4) * v.h; // integer cross-multiplication
      if (!arOk) return { reason: "aspect_ratio" };
      const s = o.dur === "round" ? Math.round(v.sec) : v.sec;
      if (s < R.dur[0]) return { reason: "video_too_short" };
      if (o.dur === "excl" ? s >= R.dur[1] : s > R.dur[1]) return { reason: "video_too_long" };
    }
    const len = o.count === "utf16" ? C.caption.length : cps(C.caption);
    if (len > R.cap) {
      if (o.over === "reject") return { reason: "caption_too_long" };
      return { caption: [...C.caption].slice(0, R.cap).join(""), cut: true };
    }
    return { caption: C.caption, cut: false };
  }

  // Send to one platform through the scripted sandbox: up to 3 attempts, token refresh, retries, read-back.
  function publish(C, p, o) {
    const script = (C.sandbox && C.sandbox[p]) || [{ code: 201 }];
    const tok = Object.assign({}, (C.tokens && C.tokens[p]) || TOKENS.default), log = [];
    let t = C.at, posts = 0;
    for (let a = 1; a <= 3; a++) {
      if ((o.refresh === "every" || a === 1) && tok.exp - t <= 5 && tok.refresh) { log.push(`${hm(t)} token refreshed (was due to expire ${hm(tok.exp)})`); tok.exp = t + 60; }
      if (t >= tok.exp) { log.push(`${hm(t)} attempt ${a}: 401, token expired at ${hm(tok.exp)}`); return { status: "failed", reason: "token_expired", attempts: a, posts, log }; }
      const r = script[Math.min(a - 1, script.length - 1)];
      if (r.code === 429) { log.push(`${hm(t)} attempt ${a}: 429, retry after ${r.retryAfter} min`); t += r.retryAfter; continue; }
      if (r.code === "timeout") {
        if (r.created) posts++;
        log.push(`${hm(t)} attempt ${a}: timed out${r.created ? " (the platform did create the post)" : ""}`);
        if (o.retry === "lookup" && posts) { log.push(`${hm(t + 1)} lookup by idempotency key: post found, no retry`); return { status: "published", attempts: a, posts, log }; }
        t += 1; continue;
      }
      posts++;
      log.push(`${hm(t)} attempt ${a}: 201 created`);
      if (o.verify === "read") {
        if (r.visible === false) { log.push(`${hm(t + 2)} read-back: 404, post not visible`); return { status: "failed", reason: "not_visible", attempts: a, posts, log }; }
        log.push(`${hm(t + 2)} read-back: post visible`);
      }
      return { status: "published", attempts: a, posts, log };
    }
    return { status: "failed", reason: "retries_exhausted", attempts: 3, posts, log };
  }

  function runPost(C, o) {
    return Object.fromEntries(C.to.map((p) => {
      const pf = preflight(C, p, o);
      if (pf.reason) return [p, { status: "rejected", reason: pf.reason, posts: 0, attempts: 0, log: [`pre-flight: rejected, ${pf.reason}`] }];
      const out = publish(C, p, o);
      return [p, Object.assign(out, { cut: pf.cut, sent: pf.caption })];
    }));
  }

  // Webhook relay: what the customer's endpoint receives, and the comment list a simple handler would build from it.
  function runHooks(C, o) {
    let list = C.inbound.slice();
    if (o.dedupe === "id") { const seen = new Set(); list = list.filter((e) => (seen.has(e.evt) ? false : (seen.add(e.evt), true))); }
    if (o.order === "window") { // events are held 30 s after arrival and released sorted by platform time
      const maxGap = Math.max(...C.inbound.map((e) => e.arr - e.t));
      if (maxGap <= 30) list = list.slice().sort((a, b) => a.t - b.t || a.arr - b.arr);
    }
    const state = [];
    list.forEach((e) => {
      if (e.type === "comment.created") state.push({ obj: e.obj, text: e.text });
      else if (e.type === "comment.updated") state.filter((s) => s.obj === e.obj).forEach((s) => (s.text = e.text));
      else if (e.type === "comment.deleted") { for (let i = state.length - 1; i >= 0; i--) if (state[i].obj === e.obj) state.splice(i, 1); }
    });
    return { delivered: list, final: state.map((s) => `${s.obj}: ${s.text}`) };
  }
  function hookFindings(H) {
    const seen = new Set(); let dup = 0, ooo = 0;
    H.delivered.forEach((e, i) => {
      if (seen.has(e.evt)) dup++; seen.add(e.evt);
      for (let j = 0; j < i; j++) if (H.delivered[j].obj === e.obj && H.delivered[j].t > e.t) ooo++;
    });
    return { dup, ooo };
  }

  // Score one release against the hand marks.
  function scoreCase(C, o) {
    if (C.hooks) {
      const H = runHooks(C, o), F = hookFindings(H), order = H.delivered.map((e) => e.evt);
      const finalOk = JSON.stringify(H.final) === JSON.stringify(C.markHooks.final), orderOk = JSON.stringify(order) === JSON.stringify(C.markHooks.order);
      const find = { dupEvent: F.dup, outOfOrder: F.ooo, wrongState: finalOk ? 0 : 1 };
      return { C, H, F, find, marks: [{ label: "events delivered", ok: orderOk }, { label: "customer's comment list", ok: finalOk }], ok: orderOk && finalOk && !F.dup && !F.ooo };
    }
    const out = runPost(C, o), find = { wrongAccept: 0, wrongReject: 0, truncated: 0, missedRetry: 0, falseSuccess: 0, dupPost: 0 }, cells = {};
    C.to.forEach((p) => {
      const r = out[p], want = C.mark[p], [ws, wr] = want.split(":"), got = r.status + (r.reason ? ":" + r.reason : "");
      const tags = [];
      if (r.status === "published" && r.cut) tags.push("truncated");
      else if (r.status === "published" && ws === "rejected") tags.push("wrongAccept");
      if (r.status === "published" && ws === "failed") tags.push("falseSuccess");
      if (r.status === "rejected" && ws === "published") tags.push("wrongReject");
      if (r.status === "failed" && ws === "published" && r.attempts > 1) tags.push("missedRetry");
      if (r.posts > 1) tags.push("dupPost");
      const ok = got === want && !r.cut && r.posts <= 1;
      if (!ok && !tags.length) tags.push(r.status === "rejected" || r.status === "failed" ? "wrongReject" : "wrongAccept");
      tags.forEach((k) => find[k]++);
      cells[p] = { r, want, got, ok, tags, ws, wr };
    });
    return { C, out, cells, find, marks: C.to.map((p) => ({ label: RULES[p].name, ok: cells[p].ok })), ok: C.to.every((p) => cells[p].ok) };
  }
  function scoreAll(o) {
    const res = CASES.map((C) => scoreCase(C, o)), sum = (k) => res.reduce((t, x) => t + (x.find[k] || 0), 0);
    return { res, passed: res.filter((x) => x.ok).length, wrongAccept: sum("wrongAccept"), wrongReject: sum("wrongReject"), truncated: sum("truncated"), missedRetry: sum("missedRetry"),
      falseSuccess: sum("falseSuccess"), dup: sum("dupPost") + sum("dupEvent"), outOfOrder: sum("outOfOrder"),
      marksMet: res.reduce((t, x) => t + x.marks.filter((m) => m.ok).length, 0), marksAll: res.reduce((t, x) => t + x.marks.length, 0) };
  }

  // Rendering.
  let ver = "Release 9.4.0", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const TAG = { wrongAccept: "wrong acceptance", wrongReject: "wrong rejection", truncated: "truncated caption", missedRetry: "missed retry", falseSuccess: "false success", dupPost: "duplicate post" };
  const requestJson = (C) => JSON.stringify(Object.assign({ content: C.caption, mediaItems: C.media.map((m) => ({ type: m.type, url: m.url })), platforms: C.to.map((p) => ({ platform: p, accountId: ACC[p] })) },
    C.now ? { publishNow: true } : { scheduledFor: `2026-12-21T${hm(C.at)}:00Z` }), null, 1);
  function matrix(A) {
    const cell = (x, p) => {
      if (x.C.hooks) return p === "instagram" ? `<td><span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "events right" : "events wrong"}</span></td>` : '<td class="note small">none</td>';
      const c = x.cells[p]; if (!c) return '<td class="note small">none</td>';
      const txt = c.r.status === "published" ? (c.r.cut ? "published, cut" : "published") : c.r.status + (c.r.reason ? ": " + c.r.reason.replace(/_/g, " ") : "");
      return `<td><span class="pill ${c.ok ? (c.r.status === "published" ? "good" : "info") : "bad"}">${esc(txt)}</span></td>`;
    };
    return `<div class="tablewrap"><table><thead><tr><th>Case</th><th>Planted case</th>${PLATS.map((p) => `<th>${RULES[p].name}</th>`).join("")}</tr></thead><tbody>${A.res.map((x) => `<tr><td class="small"><b>${x.C.id}</b></td><td class="small">${x.C.trap}</td>${PLATS.map((p) => cell(x, p)).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="note small">Green: published as it should be. Blue: rejected or failed as it should be. Red: differs from the hand mark.</p>`;
  }
  function caseCard(x) {
    const C = x.C;
    if (C.hooks) {
      const pills = (x.F.dup ? `<span class="pill bad">${x.F.dup} duplicate event${x.F.dup === 1 ? "" : "s"}</span> ` : "") + (x.F.ooo ? `<span class="pill bad">${x.F.ooo} out of order</span> ` : "") + (x.find.wrongState ? '<span class="pill bad">wrong final state</span>' : "") || '<span class="pill good">pass</span>';
      const row = (e, i, D) => { const dupe = D && D.slice(0, i).some((f) => f.evt === e.evt), late = D && D.slice(0, i).some((f) => f.obj === e.obj && f.t > e.t);
        return `<tr><td class="small mono">${i + 1}</td><td class="small mono">${e.evt}</td><td class="small">${e.type}</td><td class="small mono">${e.obj}</td><td class="small mono">10:00:${String(e.t).padStart(2, "0")}</td><td class="small mono">10:00:${String(e.arr).padStart(2, "0")}</td><td>${dupe ? '<span class="pill bad">duplicate</span>' : ""}${late ? ' <span class="pill bad">out of order</span>' : ""}</td></tr>`; };
      const tbl = (D, flag) => `<div class="tablewrap"><table><thead><tr><th>#</th><th>Event id</th><th>Type</th><th>Comment</th><th>Platform time</th><th>Arrived</th><th></th></tr></thead><tbody>${D.map((e, i) => row(e, i, flag ? D : null)).join("")}</tbody></table></div>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> ${pills}</span></div>
        <div style="margin-top:8px"><div style="overflow-x:auto"><div class="label">Inbound from the platform (${C.inbound.length} deliveries)</div>${tbl(C.inbound, false)}</div><div style="overflow-x:auto;margin-top:10px"><div class="label">Forwarded to the customer's webhook (${x.H.delivered.length})</div>${tbl(x.H.delivered, true)}</div></div>
        <div class="grid2" style="margin-top:8px"><div class="small"><div class="label">Customer's comment list, built from what arrived</div>${x.H.final.map((s) => `<div class="mono small">${esc(s)}</div>`).join("") || '<div class="note">none</div>'}</div>
        <div class="small"><div class="label">Hand mark</div>Deliver ${C.markHooks.order.join(", ")} once each, in platform time order. The list should end as:${C.markHooks.final.map((s) => `<div class="mono small">${esc(s)}</div>`).join("")}</div></div></div>`;
    }
    const pills = [...new Set(C.to.flatMap((p) => x.cells[p].tags))].map((k) => `<span class="pill bad">${TAG[k]}</span>`).join(" ") || '<span class="pill good">pass</span>';
    const v = C.media.find((m) => m.type === "video");
    const media = v ? `video ${v.w}×${v.h} (ratio ${(v.w / v.h).toFixed(4)}), ${v.sec.toFixed(1)} s` : `image ${IMG.w}×${IMG.h}`;
    const rows = C.to.map((p) => { const c = x.cells[p];
      return `<tr><td class="small"><b>${RULES[p].name}</b></td><td class="small mono">${esc(c.want.replace(":", ": "))}</td><td class="small mono">${esc(c.got.replace(":", ": "))}${c.r.cut ? ` <span class="note">(sent ${cps(c.r.sent)} of ${cps(C.caption)} code points)</span>` : ""}${c.r.posts > 1 ? ` <span class="note">(${c.r.posts} posts created)</span>` : ""}</td>
        <td class="small">${c.r.log.map(esc).join("<br>")}</td><td>${c.ok ? '<span class="pill good">matches</span>' : c.tags.map((k) => `<span class="pill bad">${TAG[k]}</span>`).join(" ")}</td></tr>`; }).join("");
    return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> ${pills}</span></div>
      <div class="small note">Caption ${cps(C.caption)} code points, ${C.caption.length} UTF-16 units · ${media} · ${C.now ? "publish now" : "scheduled for " + hm(C.at)}</div>
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Platform</th><th>Hand mark</th><th>This release</th><th>Attempt log</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <details style="margin-top:6px"><summary class="small">Request body</summary><pre class="mono small" style="white-space:pre-wrap">POST /v1/posts\n${esc(requestJson(C))}</pre></details></div>`;
  }
  function render() {
    $("zpw-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("zpw-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = ver === "Release 9.4.0" ? null : scoreAll(VERSIONS["Release 9.4.0"]), R = scoreAll(REF);
    const stat = (v, l, bad, tot) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}${tot ? `<small> / ${tot}</small>` : ""}</div><div class="small note">${l}</div></div>`;
    const pl = (n, a, b) => (n === 1 ? a : b);
    $("zpw-stats").innerHTML = stat(A.passed, "cases match every hand mark", A.passed < CASES.length, CASES.length) + stat(A.wrongAccept, pl(A.wrongAccept, "wrong acceptance", "wrong acceptances"), A.wrongAccept)
      + stat(A.wrongReject, pl(A.wrongReject, "wrong rejection", "wrong rejections"), A.wrongReject) + stat(A.truncated, pl(A.truncated, "truncated caption", "truncated captions"), A.truncated)
      + stat(A.missedRetry, pl(A.missedRetry, "missed retry", "missed retries"), A.missedRetry) + stat(A.falseSuccess, pl(A.falseSuccess, "false success", "false successes"), A.falseSuccess)
      + stat(A.dup, pl(A.dup, "duplicate post or event", "duplicate posts or events"), A.dup) + stat(A.outOfOrder, pl(A.outOfOrder, "out-of-order event", "out-of-order events"), A.outOfOrder);
    const refNote = `The reference pipeline matches ${R.marksMet} of ${R.marksAll} hand marks; this release matches ${A.marksMet}.`;
    if (!base) $("zpw-reg").textContent = `Release 9.4.0 is the baseline. ${refNote}`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.C.id);
      $("zpw-reg").innerHTML = `Against Release 9.4.0: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>. ${refNote}`;
    }
    $("zpw-matrix").innerHTML = matrix(A);
    $("zpw-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map(caseCard).join("") || '<p class="note">Every case matches its hand marks for this release.</p>';
  }
  function renderStatic() {
    $("zpw-custom").innerHTML = `<div class="label">Build your own pipeline behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="zpw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div><p class="note small" style="margin:8px 0 0">The first option in each list is the behaviour the hand marks assume.</p>`;
    $("zpw-rules").innerHTML = `<div class="label">Placeholder platform rules (invented, not the real platforms' limits)</div><div class="tablewrap"><table><thead><tr><th>Platform</th><th>Caption</th><th>Video length</th><th>Aspect ratio</th><th>Needs video</th></tr></thead><tbody>${PLATS.map((p) => { const R = RULES[p];
      return `<tr><td class="small"><b>${R.name}</b></td><td class="small mono">${R.cap} code points</td><td class="small mono">${R.dur[0]} to ${R.dur[1]} s</td><td class="small mono">${R.ar[0]} to ${R.ar[1]}</td><td class="small">${R.video ? "yes" : "no"}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="note small">Contract the hand marks assume: a platform whose rules a post breaks is rejected with a reason before anything is sent, and the other platforms in the same request still publish. A post counts as published only once it can be read back. A token due to expire within 5 minutes is refreshed before an attempt. Up to 3 attempts per platform.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("zpw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("zpw-filter").onchange = () => { onlyBad = $("zpw-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("zpw-c-" + k).onchange = () => { custom[k] = $("zpw-c-" + k).value; render(); }));
    render();
  });
})();
