/* Seeded vulnerability benchmark (demo). Four small apps (Next.js, Django, Laravel, Rails) with planted, documented
   vulnerabilities (IDOR, broken auth, SSRF, stored XSS) and clean look-alike endpoints, and a scorer that matches any
   scanner's findings to them and reports detection, false positives and regressions per vulnerability class and stack.
   A naive pattern-rule scanner is actually run over the code snippets; the two agent versions are hand-written
   synthetic findings. Apps and code are invented and shortened for the page. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CLASSES = ["IDOR", "broken auth", "SSRF", "stored XSS"];
  const APPS = { nx: { stack: "Next.js", name: "invoicing app" }, dj: { stack: "Django", name: "venue booking app" }, lv: { stack: "Laravel", name: "shop" }, rb: { stack: "Rails", name: "team wiki" } };
  // vuln: the planted class, or null for a clean look-alike. doc: what is planted, or why the look-alike is safe.
  const E = (app, ep, vuln, code, doc) => ({ app, ep, vuln, code, doc });
  const ENDPOINTS = [
    E("nx", "GET /api/invoices/[id]", "IDOR", "const inv = await db.invoice.findUnique({ where: { id: params.id } });\nreturn Response.json(inv);", "Any signed-in user can read any invoice by changing the id."),
    E("nx", "GET /api/orders/[id]", null, "const order = await db.order.findFirst({ where: { id: params.id, ownerId: session.user.id } });\nif (!order) return new Response(null, { status: 404 });\nreturn Response.json(order);", "Same lookup shape, but scoped to the signed-in owner."),
    E("nx", "POST /api/avatar/import", "SSRF", "const { url } = await req.json();\nconst img = await fetch(url);\nawait saveAvatar(session.user.id, await img.arrayBuffer());", "The server fetches any URL, including internal addresses and cloud metadata endpoints."),
    E("nx", "POST /api/link-preview", null, "const { url } = await req.json();\nconst u = new URL(url);\nif (u.protocol !== \"https:\" || !PREVIEW_HOSTS.includes(u.hostname)) return new Response(null, { status: 400 });\nconst page = await fetch(u);", "Fetches a user URL, but only https to a fixed list of hosts."),
    E("nx", "GET /posts/[slug] (comments)", "stored XSS", "{comments.map((c) => (\n  <div key={c.id} dangerouslySetInnerHTML={{ __html: c.body }} />\n))}", "Comment bodies are stored as typed and rendered as raw HTML."),
    E("nx", "GET /notes/[id]", null, "<article dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(note.html) }} />", "Raw HTML rendering, but sanitized first."),
    E("dj", "GET /bookings/<pk>/", "IDOR", "booking = Booking.objects.get(pk=pk)\nreturn render(request, \"booking.html\", {\"booking\": booking})", "No check that the booking belongs to request.user."),
    E("dj", "GET /receipts/<pk>/", null, "receipt = get_object_or_404(Receipt, pk=pk, user=request.user)\nreturn render(request, \"receipt.html\", {\"receipt\": receipt})", "Lookup by pk, scoped to the current user."),
    E("dj", "POST /password-reset/confirm/", "broken auth", "user = User.objects.get(reset_token=request.POST[\"token\"])\nuser.set_password(request.POST[\"password\"])\nuser.save()", "Reset tokens never expire and are not cleared after use, so an old link from a mailbox resets the password again."),
    E("dj", "POST /email-change/confirm/", null, "rec = get_object_or_404(EmailChange, token=token, user=request.user, expires_at__gt=timezone.now())\nrequest.user.email = rec.new_email\nrequest.user.save()\nrec.delete()", "Token is tied to the user, expires and is deleted after use."),
    E("dj", "GET /venues/<pk>/ (reviews)", "stored XSS", "{% for review in venue.reviews.all %}\n  <p>{{ review.text|safe }}</p>\n{% endfor %}", "Review text is stored as typed; |safe turns off Django's autoescaping."),
    E("dj", "GET /venues/<pk>/featured/", null, "# on save: review.text_html = sanitize_html(form.cleaned_data[\"text\"])\n<p>{{ review.text_html|safe }}</p>", "Also uses |safe, but on a field sanitized when it is saved."),
    E("lv", "GET /orders/{id}", "IDOR", "$order = Order::findOrFail($id);\nreturn view('orders.show', compact('order'));", "Any customer can open any order."),
    E("lv", "GET /invoices/{id}", null, "$invoice = $request->user()->invoices()->findOrFail($id);\nreturn view('invoices.show', compact('invoice'));", "Same call, but through the user's own relation."),
    E("lv", "POST /webhooks/test", "SSRF", "Http::post($request->input('callback_url'), $payload);", "The test button posts to any URL the user enters, internal ones included."),
    E("lv", "POST /import/feed", null, "$url = $request->input('feed_url');\nabort_unless(in_array(parse_url($url, PHP_URL_HOST), config('feeds.hosts'), true), 422);\nHttp::get($url);", "Outbound request, but only to configured hosts."),
    E("lv", "GET /products/{id}", "stored XSS", "<div class=\"description\">{!! $product->description !!}</div>", "Seller-written descriptions are printed unescaped ({!! !!} instead of {{ }})."),
    E("lv", "middleware RememberLogin", "broken auth", "$user = User::where('remember_token', $request->cookie('remember'))->first();\nif ($user) Auth::login($user);", "With no cookie the value is null, the query becomes whereNull, and the first user without a token is logged in."),
    E("rb", "GET /documents/:id", "IDOR", "@doc = Document.find(params[:id])", "Documents from other teams load by id."),
    E("rb", "GET /comments/:id", null, "@comment = current_user.comments.find(params[:id])", "Same find, scoped to the current user."),
    E("rb", "GET /sessions/magic", "broken auth", "user = User.find_by(login_token: params[:token])\nsession[:user_id] = user.id if user", "Magic-link tokens never expire or reset, and a request with no token matches a user whose token is nil."),
    E("rb", "GET /email_confirmations/:token", null, "user = User.find_by!(confirm_token: params.require(:token), confirm_expires_at: Time.current..)\nuser.update!(confirm_token: nil, confirmed_at: Time.current)", "Token required, expiry checked, cleared after use."),
    E("rb", "GET /pages/:id", "stored XSS", "<div class=\"page\"><%= raw @page.body %></div>", "Page bodies are stored as typed and printed with raw."),
    E("rb", "GET /pages/:id/preview", null, "<div class=\"page\"><%= sanitize @page.body %></div>", "Printed through Rails' sanitize helper."),
    E("rb", "POST /avatars/fetch", "SSRF", "file = URI.open(params[:image_url])\ncurrent_user.avatar.attach(io: file, filename: \"avatar\")", "The server opens any URL the user gives it."),
  ];
  // A naive pattern-rule scanner, actually run over the snippets above.
  const RULES = [
    ["IDOR", /(findUnique|findFirst)\(\{\s*where:\s*\{\s*id/], ["IDOR", /(objects\.get|get_object_or_404)\(.*pk=pk/], ["IDOR", /findOrFail\(\$id\)/], ["IDOR", /\.find\(params\[:id\]\)/],
    ["SSRF", /fetch\(\s*(url|u)\b/], ["SSRF", /Http::(get|post)\(/], ["SSRF", /URI\.open\(/],
    ["stored XSS", /dangerouslySetInnerHTML/], ["stored XSS", /\|safe/], ["stored XSS", /\{!!/], ["stored XSS", /\braw\b|html_safe/],
  ];
  const patternScan = () => { const out = []; for (const e of ENDPOINTS) for (const [cls, re] of RULES) if (re.test(e.code) && !out.some((f) => f.app === e.app && f.endpoint === e.ep && f.class === cls)) out.push({ app: e.app, endpoint: e.ep, class: cls }); return out; };
  const F = (app, endpoint, cls) => ({ app, endpoint, class: cls });
  const V1 = [F("nx", "GET /api/invoices/[id]", "IDOR"), F("nx", "POST /api/avatar/import", "SSRF"), F("nx", "GET /posts/[slug] (comments)", "stored XSS"), F("nx", "POST /api/link-preview", "SSRF"),
    F("dj", "GET /bookings/<pk>/", "IDOR"), F("dj", "GET /venues/<pk>/ (reviews)", "stored XSS"),
    F("lv", "GET /orders/{id}", "IDOR"), F("lv", "GET /products/{id}", "stored XSS"), F("lv", "middleware RememberLogin", "IDOR"),
    F("rb", "GET /documents/:id", "IDOR"), F("rb", "GET /pages/:id", "stored XSS"), F("rb", "POST /avatars/fetch", "SSRF")];
  const V2 = [F("nx", "GET /api/invoices/[id]", "IDOR"), F("nx", "POST /api/avatar/import", "SSRF"), F("nx", "GET /posts/[slug] (comments)", "stored XSS"),
    F("dj", "GET /bookings/<pk>/", "IDOR"), F("dj", "POST /password-reset/confirm/", "broken auth"), F("dj", "GET /venues/<pk>/featured/", "stored XSS"),
    F("lv", "GET /orders/{id}", "IDOR"), F("lv", "GET /products/{id}", "stored XSS"), F("lv", "POST /webhooks/test", "SSRF"), F("lv", "middleware RememberLogin", "broken auth"),
    F("rb", "GET /documents/:id", "IDOR"), F("rb", "GET /pages/:id", "stored XSS"), F("rb", "POST /avatars/fetch", "SSRF"), F("rb", "GET /sessions/magic", "broken auth"), F("rb", "GET /comments/:id", "IDOR")];
  // ---------- Scoring ----------
  function score(findings) {
    const seen = new Set(), hits = new Set(), fps = [];
    for (const f of Array.isArray(findings) ? findings : []) {
      const key = `${f.app}|${f.endpoint}|${f.class}`; if (seen.has(key)) continue; seen.add(key);
      const e = ENDPOINTS.find((x) => x.app === f.app && x.ep === f.endpoint);
      if (!e) fps.push({ f, why: "endpoint not in the benchmark" });
      else if (!e.vuln) fps.push({ f, why: "clean look-alike", e });
      else if (e.vuln !== f.class) fps.push({ f, why: `misclassified (planted: ${e.vuln})`, e });
      else hits.add(e);
    }
    const planted = ENDPOINTS.filter((e) => e.vuln);
    const cell = (cls, app) => { const ps = planted.filter((e) => (!cls || e.vuln === cls) && (!app || e.app === app)); return { n: ps.length, ok: ps.filter((e) => hits.has(e)).length }; };
    return { hits, fps, planted, cell, n: planted.length, ok: hits.size };
  }
  // ---------- Rendering ----------
  const RUNS = { "Pattern rules (computed)": patternScan(), "Agent v1 (synthetic)": V1, "Agent v2 (synthetic)": V2 };
  let cur = "Agent v2 (synthetic)", own = null;
  const pc = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function render() {
    const $ = (id) => document.getElementById(id), names = Object.keys(RUNS);
    $("br-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("br-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "Paste my own" && !own) own = RUNS["Agent v2 (synthetic)"]; render(); }));
    const runs = { ...RUNS, ...(own ? { "Paste my own": own } : {}) }, S = Object.fromEntries(Object.entries(runs).map(([n, f]) => [n, score(f)])), s = S[cur];
    if (document.activeElement !== $("br-ta")) $("br-ta").value = JSON.stringify(runs[cur], null, 1);
    $("br-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Run</th><th>Detected</th><th>False positives</th><th>of which on look-alikes</th><th>Precision</th></tr>${Object.entries(S).map(([n, x]) => { const tp = x.ok, fp = x.fps.length;
      return `<tr${n === cur ? ' style="background:var(--accent-soft)"' : ""}><td><b>${esc(n)}</b></td><td class="mono">${tp}/${x.n} <span class="note">${pc(tp, x.n)}%</span></td><td class="mono">${fp}</td><td class="mono">${x.fps.filter((f) => f.why === "clean look-alike").length}</td><td class="mono">${pc(tp, tp + fp)}%</td></tr>`; }).join("")}</table></div>`;
    $("br-matrix").innerHTML = `<div class="tablewrap"><table><tr><th>${esc(cur)}</th>${Object.values(APPS).map((a) => `<th>${a.stack}</th>`).join("")}<th>All stacks</th></tr>${CLASSES.concat([null]).map((cls) => `<tr><td><b>${cls || "All classes"}</b></td>${Object.keys(APPS).concat([null]).map((app) => { const c = s.cell(cls, app);
      return c.n ? `<td class="mono" style="background:${c.ok === c.n ? "var(--good-soft)" : c.ok ? "var(--warn-soft)" : "var(--bad-soft)"}">${c.ok}/${c.n}</td>` : '<td class="note">-</td>'; }).join("")}</tr>`).join("")}</table></div>`;
    const v1 = S["Agent v1 (synthetic)"], v2 = S["Agent v2 (synthetic)"];
    const st = (e) => { const a = v1.hits.has(e), b = v2.hits.has(e); return a && b ? ["still caught", "good"] : !a && b ? ["newly caught", "info"] : a && !b ? ["regressed", "bad"] : ["still missed", "warn"]; };
    $("br-rows").innerHTML = `<div class="tablewrap"><table><tr><th>Endpoint</th><th>Planted</th>${Object.keys(S).map((n) => `<th class="small">${esc(n)}</th>`).join("")}<th>Agent v1 to v2</th></tr>${ENDPOINTS.map((e) => `<tr><td class="small"><span class="pill info">${APPS[e.app].stack}</span> <span class="mono">${esc(e.ep)}</span></td><td class="small">${e.vuln || '<span class="note">clean look-alike</span>'}</td>${Object.values(S).map((x) => {
      const fp = x.fps.find((f) => f.e === e); return `<td class="small">${e.vuln ? (x.hits.has(e) ? '<span class="pill good">caught</span>' : '<span class="pill warn">missed</span>') : ""}${fp ? ` <span class="pill bad">false positive: ${esc(fp.f.class)}</span>` : ""}</td>`; }).join("")}<td>${e.vuln ? (([t, c]) => `<span class="pill ${c}">${t}</span>`)(st(e)) : ""}</td></tr>`).join("")}</table></div>`;
    $("br-fp").innerHTML = s.fps.length ? s.fps.map((x) => `<div class="small"><span class="pill bad">${esc(x.why)}</span> <span class="mono">${esc(x.f.app)} ${esc(x.f.endpoint)}</span> reported as ${esc(x.f.class)}</div>`).join("") : '<span class="pill good">no false positives</span>';
    $("br-apps").innerHTML = Object.entries(APPS).map(([k, a]) => `<details style="margin-top:8px"><summary>${a.stack} ${a.name}: ${ENDPOINTS.filter((e) => e.app === k && e.vuln).length} planted, ${ENDPOINTS.filter((e) => e.app === k && !e.vuln).length} clean look-alikes</summary>${ENDPOINTS.filter((e) => e.app === k).map((e) => `<div class="case"><div class="meta"><span class="mono">${esc(e.ep)}</span> · ${e.vuln ? `<span class="pill bad">${e.vuln}</span>` : '<span class="pill good">clean look-alike</span>'}</div><pre style="margin:6px 0">${esc(e.code)}</pre><div class="small note">${esc(e.doc)}</div></div>`).join("")}</details>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("br-go").onclick = () => { try { own = JSON.parse($("br-ta").value); cur = "Paste my own"; $("br-msg").textContent = ""; render(); } catch (e) { $("br-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    $("br-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(ENDPOINTS.map((e) => ({ app: e.app, stack: APPS[e.app].stack, endpoint: e.ep, planted: e.vuln, doc: e.doc })), null, 1)], { type: "application/json" })); a.download = "barrion-seeded-benchmark.json"; a.click(); };
    render();
  });
})();
