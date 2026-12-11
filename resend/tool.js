/* Email template test suite (demo). Seven synthetic transactional templates, each with an approved version and a
   changed version. Every version is rendered in sandboxed iframes at mobile and desktop widths in light and dark
   mode, checked for overflow, small text, low contrast, links, images and alt text, and its layout is compared with
   the approved version. Sender, domains and images are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ALLOWED_HOSTS = ["larkspur.test", "app.larkspur.test", "help.larkspur.test"];
  const RENDERS = [{ id: "m-light", w: 375, mode: "light", label: "Mobile 375 px · light" }, { id: "m-dark", w: 375, mode: "dark", label: "Mobile 375 px · dark" },
    { id: "d-light", w: 800, mode: "light", label: "Desktop 800 px · light" }, { id: "d-dark", w: 800, mode: "dark", label: "Desktop 800 px · dark" }];
  const MIN_FONT = (w) => (w < 600 ? 14 : 12); // house rule for this demo: body text under 14 px on phones, 12 px on desktop

  // Synthetic images as inline SVG data URIs, so nothing is fetched.
  const svg = (w, h, fill, text) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" rx="6" fill="${fill}"/><text x="50%" y="55%" font-family="Arial" font-size="${Math.round(h / 3)}" fill="#fff" text-anchor="middle">${text}</text></svg>`);
  const LOGO = svg(120, 32, "#4338ca", "Larkspur"), HERO = svg(1104, 480, "#7c3aed", "Welcome"), HERO_OK = svg(552, 240, "#7c3aed", "Welcome"), BOX = svg(64, 64, "#0f766e", "Box");
  const CSS = `body{margin:0;background:#f4f4f5;font-family:Helvetica,Arial,sans-serif;color:#18181b}
.wrap{width:100%;max-width:600px;margin:0 auto;background:#ffffff}.pad{padding:24px}h1{font-size:24px;line-height:1.25;margin:0 0 12px}
p,td{font-size:16px;line-height:1.5}p{margin:0 0 14px}a{color:#1d4ed8}.btn{display:inline-block;background:#1d4ed8;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-size:16px}
.foot{font-size:14px;color:#52525b;padding:16px 24px}img{border:0}
@media (prefers-color-scheme: dark){body{background:#18181b}.wrap{background:#27272a;color:#f4f4f5}h1{color:#fafafa}a{color:#93c5fd}.btn{color:#ffffff}.foot{color:#a1a1aa}}`;
  const doc = (body, extraCss = "") => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><style>${CSS}${extraCss}</style></head><body><div class="wrap">
<div class="pad" style="padding-bottom:0"><img src="${LOGO}" width="120" height="32" alt="Larkspur"></div>
<div class="pad">${body}</div>
<div class="foot">Larkspur Notes · 9 Example Lane, Testville · <a href="https://app.larkspur.test/settings/email">Email settings</a></div></div></body></html>`;
  const receiptRows = (tableAttr) => `<table ${tableAttr} cellpadding="0" cellspacing="0" role="presentation"><tr><td style="padding:8px 0">Team plan, 5 seats, December</td><td style="padding:8px 0;text-align:right">$60.00</td></tr>
<tr><td style="padding:8px 0">Extra storage, 50 GB</td><td style="padding:8px 0;text-align:right">$5.00</td></tr><tr><td style="padding:8px 0;border-top:1px solid #d4d4d8"><b>Total</b></td><td style="padding:8px 0;border-top:1px solid #d4d4d8;text-align:right"><b>$65.00</b></td></tr></table>`;

  const T = (id, name, approved, changed, change) => ({ id, name, approved, changed, change });
  const TEMPLATES = [
    T("welcome", "Welcome", doc(`<img src="${HERO_OK}" width="552" alt="Welcome to Larkspur" style="width:100%;max-width:552px;height:auto;display:block;margin-bottom:16px"><h1>Welcome to Larkspur, Sam</h1><p>Your workspace is ready. Start with a note or import from a file.</p><a class="btn" href="https://app.larkspur.test/start">Open your workspace</a>`),
      doc(`<img src="${HERO}" alt="Welcome to Larkspur" style="display:block;margin-bottom:16px"><h1>Welcome to Larkspur, Sam</h1><p>Your workspace is ready. Start with a note or import from a file.</p><a class="btn" href="https://app.larkspur.test/start">Open your workspace</a>`),
      "New, larger hero image swapped in"),
    T("reset", "Password reset", doc(`<h1>Reset your password</h1><p>Hi Sam, we got a request to reset your password. The link works for 30 minutes.</p><a class="btn" href="https://app.larkspur.test/reset?t=9f00test">Choose a new password</a><p style="margin-top:14px">If you did not ask for this, you can ignore this email.</p>`),
      doc(`<h1>Reset your password</h1><p>Hi {{ first_name }}, we got a request to reset your password. The link works for 30 minutes.</p><a class="btn" href="{{reset_url}}">Choose a new password</a><p style="margin-top:14px">If you did not ask for this, you can ignore this email.</p>`),
      "Moved to a new template variable syntax"),
    T("receipt", "Receipt", doc(`<h1>Receipt for December</h1><p>Paid with the card ending 4242 on 1 Dec 2026.</p>${receiptRows('width="100%" style="width:100%"')}<p style="margin-top:14px"><a href="https://app.larkspur.test/billing">View billing history</a></p>`),
      doc(`<h1>Receipt for December</h1><p>Paid with the card ending 4242 on 1 Dec 2026.</p>${receiptRows('width="640" style="width:640px"')}<p style="margin-top:14px"><a href="https://app.larkspur.test/billing">View billing history</a></p>`),
      "Line-item table given a fixed width"),
    T("digest", "Weekly digest", doc(`<h1>Your week in Larkspur</h1><p>12 notes edited, 3 shared with you, 1 comment waiting.</p><table width="100%" role="presentation"><tr><td style="padding:10px;background:#eef2ff;color:#1e1b4b">Most edited: <b>Q1 planning</b></td></tr></table><p style="margin-top:14px"><a href="https://app.larkspur.test/activity">See all activity</a></p>`),
      doc(`<h1>Your week in Larkspur</h1><p>12 notes edited, 3 shared with you, 1 comment waiting.</p><table width="100%" role="presentation"><tr><td style="padding:10px;color:#3f3f46">Most edited: <b>Q1 planning</b></td></tr></table><p style="margin-top:14px"><a href="https://app.larkspur.test/activity">See all activity</a></p>`,
        ".foot{font-size:11px}"),
      "Stats box restyled, smaller footer"),
    T("shipping", "Shipping update", doc(`<h1>Your stickers are on the way</h1><table role="presentation"><tr><td style="width:76px"><img src="${BOX}" width="64" height="64" alt="Parcel"></td><td>Order 9-1042 left our warehouse today and should arrive by Friday.</td></tr></table><p style="margin-top:14px"><a class="btn" href="https://app.larkspur.test/orders/9-1042">Track your order</a></p>`),
      doc(`<h1>Your stickers are on the way</h1><table role="presentation"><tr><td style="width:76px"><img src="${BOX}" width="64" height="64" alt="Parcel"></td><td>Order 9-1042 left our warehouse today. Estimated arrival: Thursday or Friday.</td></tr></table><p>You will get one more email when it is out for delivery.</p><p style="margin-top:14px"><a class="btn" href="https://app.larkspur.test/orders/9-1042">Track your order</a></p>`),
      "Copy change: arrival window and an extra line"),
    T("trial", "Trial ending", doc(`<h1>Your trial ends in 3 days</h1><p>Add a payment method to keep your notes and shared spaces.</p><a class="btn" href="https://app.larkspur.test/billing/upgrade">Add a payment method</a><p style="margin-top:14px">Questions? <a href="https://help.larkspur.test/billing">Read the billing guide</a>.</p>`),
      doc(`<h1>Your trial ends in 3 days</h1><p>Add a payment method to keep your notes and shared spaces.</p><a class="btn" href="http://app.larkspur.test/billing/upgrade">Add a payment method</a><p style="margin-top:14px">Questions? <a href="https://larkspur-billing.example/guide">Read the billing guide</a> or <a href="#">contact us</a>.</p><img src="${BOX}" width="64" height="64">`),
      "Links edited by hand, badge image added"),
    T("magic", "Sign-in link", doc(`<h1>Sign in to Larkspur</h1><p>Use this link to sign in. It expires in 10 minutes and works once.</p><a class="btn" href="https://app.larkspur.test/auth?code=9test">Sign in</a>`),
      doc(`<h1>Sign in to Larkspur</h1><p>Use this link to sign in. It expires in 10 minutes and works once.</p><a class="btn" href="https://app.larkspur.test/auth?code=9test">Sign in</a>`),
      "No change (dependency bump only)"),
  ];
  TEMPLATES.forEach((t) => (t.orig = { approved: t.approved, changed: t.changed }));

  // ---- Static checks on the HTML source: links, images, alt text, unrendered variables. Pure string code, testable in Node.
  const attrs = (tag) => { const o = {}; tag.replace(/^<\w+/, "").replace(/([a-zA-Z-:]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g, (_, k, v, a, b, c) => { o[k.toLowerCase()] = v === undefined ? "" : a ?? b ?? c; return ""; }); return o; };
  function staticChecks(html) {
    const out = [], add = (sev, kind, msg) => out.push({ sev, kind, msg });
    const body = html.replace(/<style[\s\S]*?<\/style>/gi, "");
    for (const m of body.matchAll(/<img\b[^>]*>/gi)) {
      const a = attrs(m[0]), src = (a.src || "").startsWith("data:") ? "inline image" : a.src || "(no src)";
      if (!("alt" in a)) add("error", "image", `Image without alt text (${src}${a.width ? ", " + a.width + " px" : ""})`);
      if (!("width" in a)) add("warn", "image", `Image without a width attribute (${a.alt ? "alt “" + a.alt + "”" : src}): some desktop clients ignore CSS sizing and show it at full size`);
    }
    for (const m of body.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
      const a = attrs(m[0].match(/<a\b[^>]*>/i)[0]), text = m[1].replace(/<[^>]+>/g, "").trim() || "(no text)", href = a.href;
      const say = (sev, msg) => add(sev, "link", `“${text}”: ${msg}`);
      if (href === undefined) { say("error", "link has no href"); continue; }
      if (/\{\{|\}\}|\*\|/.test(href)) { say("error", `href is an unrendered variable (${href})`); continue; }
      if (href === "" || href === "#") { say("error", `dead link (href="${href}")`); continue; }
      if (/^javascript:/i.test(href)) { say("error", "javascript: link"); continue; }
      if (/^mailto:/i.test(href)) continue;
      const u = href.match(/^(https?):\/\/([^/?#]+)/i);
      if (!u) { say("error", `not an absolute URL (${href})`); continue; }
      if (u[1].toLowerCase() === "http") say("warn", `uses http, not https (${href})`);
      if (!ALLOWED_HOSTS.includes(u[2].toLowerCase())) say("warn", `host ${u[2]} is not on the sender's list of known hosts`);
    }
    const text = body.replace(/<[^>]+>/g, " ");
    for (const m of new Set([...text.matchAll(/\{\{\s*[\w.]+\s*\}\}/g)].map((x) => x[0]))) add("error", "variable", `Unrendered variable in the text: ${m}`);
    return out;
  }

  // ---- Colour maths: WCAG 2 relative luminance and contrast ratio.
  const parseRGB = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
  const blend = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

  // Each render pins the colour scheme, so the viewer's own OS setting cannot leak in. Dark: switch on the template's
  // own dark rules and paint a dark canvas, as clients that keep your colours do. Light: switch the dark rules off.
  const BASE = { light: "<style>:root{color-scheme:light}html{background:#ffffff}</style>", dark: "<style>:root{color-scheme:dark}html{background:#121212;color:#e4e4e7}</style>" };
  const forMode = (html, mode) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + BASE[mode]) : BASE[mode] + html)
    .replace(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, mode === "dark" ? "@media all" : "@media not all");

  // ---- Layout snapshot and diff (stand-in for a screenshot diff).
  function snapshot(d) {
    const win = d.defaultView, out = [];
    const key = (el) => { const p = []; for (let n = el; n && n !== d.body; n = n.parentElement) { let i = 1; for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === n.tagName) i++; p.unshift(n.tagName.toLowerCase() + i); } return p.join(">"); };
    for (const el of d.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect(), cs = win.getComputedStyle(el);
      const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").replace(/\s+/g, " ").trim().slice(0, 80);
      out.push({ k: key(el), tag: el.tagName.toLowerCase(), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), t, c: cs.color, bg: cs.backgroundColor });
    }
    return out;
  }
  function diffSnap(A, B) {
    const ka = new Map(A.map((e) => [e.k, e])), kb = new Map(B.map((e) => [e.k, e]));
    const d = { added: [], removed: [], text: [], resized: [], color: [], moved: 0 };
    for (const b of B) {
      const a = ka.get(b.k); if (!a) { d.added.push(b); continue; }
      if (a.t !== b.t) d.text.push({ a, b });
      if (Math.abs(a.w - b.w) > 2 || Math.abs(a.h - b.h) > 2) d.resized.push({ a, b }); else if (Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2) d.moved++;
      if (a.c !== b.c || a.bg !== b.bg) d.color.push({ a, b });
    }
    for (const a of A) if (!kb.has(a.k)) d.removed.push(a);
    d.changed = d.added.length + d.removed.length + d.text.length + d.resized.length + d.color.length;
    return d;
  }

  // ---- Checks that need a real layout engine: run inside the iframe's document.
  function layoutChecks(d, width, mode) {
    const win = d.defaultView, out = [], root = d.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
      const offenders = [...d.body.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > root.clientWidth + 1 && !(el.parentElement && el.parentElement !== d.body && el.parentElement.getBoundingClientRect().right > root.clientWidth + 1));
      out.push({ sev: "error", kind: "overflow", msg: `Horizontal overflow: content is ${root.scrollWidth} px wide in a ${root.clientWidth} px viewport` + (offenders.length ? ` (starts at ${offenders.slice(0, 2).map((el) => `&lt;${el.tagName.toLowerCase()}&gt; ${Math.round(el.getBoundingClientRect().width)} px`).join(", ")})` : "") });
    }
    const small = [], low = [];
    for (const el of d.body.querySelectorAll("*")) {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").replace(/\s+/g, " ").trim();
      if (!own) continue;
      const cs = win.getComputedStyle(el), r = el.getBoundingClientRect(); if (!r.width || cs.visibility === "hidden") continue;
      const fs = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
      if (fs < MIN_FONT(width)) small.push({ fs, own });
      let bg = [255, 255, 255, 1]; const chain = []; for (let n = el; n; n = n.parentElement) chain.unshift(n);
      for (const n of chain) { const c = parseRGB(win.getComputedStyle(n).backgroundColor); if (c && c[3] > 0) bg = blend(c, bg); }
      const fg = blend(parseRGB(cs.color), bg), ratio = contrast(fg, bg), need = fs >= 24 || (fs >= 18.66 && bold) ? 3 : 4.5;
      if (ratio < need) low.push({ own, ratio, need, fg, bg });
    }
    if (small.length) out.push({ sev: "warn", kind: "small text", msg: `${small.length} text block${small.length > 1 ? "s" : ""} under ${MIN_FONT(width)} px, e.g. ${small[0].fs} px “${esc(small[0].own.slice(0, 40))}”` });
    for (const l of low) out.push({ sev: "error", kind: "contrast", msg: `Contrast ${l.ratio.toFixed(2)}:1 (needs ${l.need}:1): text ${hex(l.fg)} on ${hex(l.bg)}, “${esc(l.own.slice(0, 40))}”` });
    return out;
  }

  // Render one HTML string in a sandboxed iframe (no scripts allowed inside), measure, and clean up.
  function measure(html, R, lab) {
    return new Promise((resolve) => {
      const f = document.createElement("iframe");
      f.setAttribute("sandbox", "allow-same-origin"); f.style.cssText = `width:${R.w}px;height:3000px;border:0`;
      f.onload = () => { const d = f.contentDocument; const res = { issues: layoutChecks(d, R.w, R.mode), snap: snapshot(d), height: Math.ceil(d.body.getBoundingClientRect().height) }; f.remove(); resolve(res); };
      f.srcdoc = forMode(html, R.mode); lab.appendChild(f);
    });
  }
  async function testTemplate(t, lab) {
    const renders = {};
    for (const R of RENDERS) { const [a, b] = [await measure(t.approved, R, lab), await measure(t.changed, R, lab)]; renders[R.id] = { R, approved: a, changed: b, diff: diffSnap(a.snap, b.snap), dh: b.height - a.height }; }
    const stat = staticChecks(t.changed);
    const all = stat.concat(...RENDERS.map((R) => renders[R.id].changed.issues.map((i) => ({ ...i, where: R.label }))));
    const diffs = RENDERS.filter((R) => renders[R.id].diff.changed || Math.abs(renders[R.id].dh) > 2).length;
    const verdict = all.some((i) => i.sev === "error") ? "blocked" : diffs || all.length ? "review" : "same";
    return { t, renders, stat, all, diffs, verdict };
  }

  // ---- UI
  const PILL = { blocked: '<span class="pill bad">blocks the release</span>', review: '<span class="pill warn">needs approval</span>', same: '<span class="pill good">matches approved</span>' };
  const diffText = (r) => { const d = r.diff, bits = []; if (d.added.length) bits.push(`${d.added.length} added`); if (d.removed.length) bits.push(`${d.removed.length} removed`); if (d.text.length) bits.push(`${d.text.length} text`); if (d.resized.length) bits.push(`${d.resized.length} resized`); if (d.color.length) bits.push(`${d.color.length} recoloured`); if (d.moved) bits.push(`${d.moved} moved`); if (Math.abs(r.dh) > 2) bits.push(`height ${r.dh > 0 ? "+" : ""}${r.dh} px`); return bits.join(", ") || "no layout change"; };
  function overlay(r) {
    const VW = r.R.w, H = Math.max(r.changed.height, 1), changed = new Set([...r.diff.added, ...r.diff.text.map((x) => x.b), ...r.diff.resized.map((x) => x.b), ...r.diff.color.map((x) => x.b)].map((e) => e.k));
    const boxes = r.changed.snap.filter((e) => e.w > 0 && e.h > 0), W = Math.max(VW, ...boxes.map((e) => e.x + e.w));
    return `<svg viewBox="0 0 ${W} ${H}" width="${Math.round(W * 0.5)}" role="img" aria-label="Layout of the changed version, changed boxes in red" style="background:#fff;border:1px solid var(--line);border-radius:8px;max-width:100%">${boxes.map((e) => `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="${changed.has(e.k) ? "rgba(179,38,30,.18)" : "none"}" stroke="${changed.has(e.k) ? "#b3261e" : "#c9c7c0"}" stroke-width="${changed.has(e.k) ? 3 : 1}"/>`).join("")}<line x1="${VW}" x2="${VW}" y1="0" y2="${H}" stroke="#2f5bea" stroke-dasharray="6 4" stroke-width="2"/></svg>`;
  }
  let results = {}, current = TEMPLATES[0].id;
  const $ = (id) => document.getElementById(id);
  function drawSummary() {
    const rows = TEMPLATES.map((t) => { const r = results[t.id]; if (!r) return `<tr><td>${esc(t.name)}</td><td colspan="6" class="note">running…</td></tr>`;
      const cnt = (pred) => r.all.filter(pred).length;
      return `<tr style="cursor:pointer" data-t="${t.id}"><td><b>${esc(t.name)}</b><div class="note small">${esc(t.change)}</div></td>${RENDERS.map((R) => { const n = r.renders[R.id].changed.issues.length; return `<td class="mono">${n ? `<span class="pill bad">${n}</span>` : '<span class="pill good">0</span>'}</td>`; }).join("")}<td class="mono">${cnt((i) => !i.where)}</td><td>${PILL[r.verdict]}</td></tr>`; }).join("");
    $("rs-summary").innerHTML = `<div class="tablewrap"><table><tr><th>Template (changed version)</th>${RENDERS.map((R) => `<th>${R.label.replace(" px", "")}</th>`).join("")}<th>Links, images, variables</th><th>Verdict</th></tr>${rows}</table></div>`;
    $("rs-summary").querySelectorAll("tr[data-t]").forEach((tr) => (tr.onclick = () => { current = tr.dataset.t; drawDetail(); }));
    const done = Object.values(results); if (done.length === TEMPLATES.length) {
      const v = (k) => done.filter((r) => r.verdict === k).length;
      $("rs-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Block the release</div><div class="stat" style="color:var(--bad)">${v("blocked")}<small> of ${TEMPLATES.length} templates</small></div></div><div class="card"><div class="label">Need a human to approve</div><div class="stat" style="color:var(--warn)">${v("review")}</div><div class="note">Clean, but the layout differs from the approved version.</div></div><div class="card"><div class="label">Match approved</div><div class="stat" style="color:var(--good)">${v("same")}</div><div class="note">${done.reduce((s, r) => s + RENDERS.length * 2, 0)} renders measured.</div></div></div>`;
    }
  }
  function drawDetail() {
    const t = TEMPLATES.find((x) => x.id === current), r = results[current];
    $("rs-tabs").innerHTML = TEMPLATES.map((x) => `<button class="${x.id === current ? "on" : ""}" data-t="${x.id}">${esc(x.name)}</button>`).join("");
    $("rs-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.t; drawDetail(); }));
    if ($("rs-ta").dataset.t !== current) { $("rs-ta").value = t.changed; $("rs-ta").dataset.t = current; }
    if (!r) { $("rs-detail").innerHTML = '<p class="note">Rendering…</p>'; return; }
    const frames = RENDERS.map((R) => { const rr = r.renders[R.id], sc = R.w < 600 ? 0.55 : 0.34;
      return `<div class="card rs-fr"><div class="label">${R.label}</div><div class="rs-vp" style="width:${Math.round(R.w * sc)}px;height:${Math.min(Math.round(rr.changed.height * sc), 430)}px"><iframe sandbox="allow-same-origin" data-r="${R.id}" style="width:${R.w}px;height:${rr.changed.height}px;transform:scale(${sc})" title="${R.label}"></iframe></div>
        <div class="small" style="margin-top:8px">${rr.changed.issues.length ? rr.changed.issues.map((i) => `<div><span class="pill ${i.sev === "error" ? "bad" : "warn"}">${i.kind}</span> ${i.msg}</div>`).join("") : '<span class="pill good">no layout issues</span>'}</div>
        <div class="note small" style="margin-top:6px">Against approved: ${diffText(rr)}</div></div>`; }).join("");
    const md = r.renders["m-light"];
    $("rs-detail").innerHTML = `<div class="row" style="justify-content:space-between;margin:6px 0 10px"><div>${PILL[r.verdict]} <span class="note">${esc(t.change)}</span></div></div>
      <div class="rs-frames">${frames}</div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Links, images, alt text, variables</div>${r.stat.length ? r.stat.map((i) => `<div class="small" style="margin:4px 0"><span class="pill ${i.sev === "error" ? "bad" : "warn"}">${i.kind}</span> ${esc(i.msg)}</div>`).join("") : '<span class="pill good">all links and images pass</span>'}</div>
      <div class="card"><div class="label">Layout diff, mobile light (changed boxes in red, viewport edge dashed)</div>${overlay(md)}<div class="note small">${diffText(md)}${md.diff.text.length ? `<br>Text now reads: “${esc(md.diff.text[0].b.t.slice(0, 70))}”` : ""}</div></div></div>`;
    $("rs-detail").querySelectorAll("iframe[data-r]").forEach((f) => { f.srcdoc = forMode(t.changed, RENDERS.find((R) => R.id === f.dataset.r).mode); });
  }
  async function runAll(only) {
    const lab = $("rs-lab");
    for (const t of TEMPLATES) { if (only && t.id !== only) continue; delete results[t.id]; drawSummary(); results[t.id] = await testTemplate(t, lab); drawSummary(); if (t.id === current) drawDetail(); }
    $("rs-out").textContent = JSON.stringify(Object.fromEntries(Object.values(results).map((r) => [r.t.id, { verdict: r.verdict, errors: r.all.filter((i) => i.sev === "error").length, warnings: r.all.filter((i) => i.sev === "warn").length, renders_differing: r.diffs }])));
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("rs-summary")) return;
    $("rs-go").onclick = () => runAll();
    $("rs-retest").onclick = () => { TEMPLATES.find((x) => x.id === current).changed = $("rs-ta").value; runAll(current); };
    $("rs-approve").onclick = () => { const t = TEMPLATES.find((x) => x.id === current); t.changed = $("rs-ta").value; t.approved = t.changed; runAll(current); };
    $("rs-reset").onclick = () => { const t = TEMPLATES.find((x) => x.id === current); Object.assign(t, t.orig); $("rs-ta").dataset.t = ""; runAll(current); };
    drawDetail(); runAll();
  });
})();
