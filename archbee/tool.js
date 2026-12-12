/* Docs answer test set (demo). A small sample documentation site for an invented API ("Ferrow"), ten questions with
   the correct page and section for each, and a scorer that grades any release on answer and citation. A checker
   crawls every link on the site and in the answers for missing pages and anchors, and runs every code sample against
   a mock SDK. The product, API and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = (id, title, text, code) => ({ id, title, text, code });
  const SITE = [
    { path: "/getting-started", title: "Getting started", sections: [
      S("install", "Install", "Install the SDK with npm install ferrow-sdk. Node 18 or later."),
      S("authenticate", "Authenticate", "Send your API key as a Bearer token in the Authorization header. Keys are created under Settings → API keys."),
      S("first-request", "Your first request", "List the pages in your space. Older guides used a different call, see [List pages](/api/docs#list-docs).", "const client = new Ferrow({ apiKey: \"fk_test_9001\" });\nconst res = client.pages.list({ limit: 2 });\nassert(res.items.length === 2, \"expected 2 pages\");"),
    ] },
    { path: "/uploads", title: "Uploads", sections: [
      S("limits", "Limits", "The maximum file size is 50 MB per upload. Accepted types are listed under [File types](/uploads#file-types)."),
      S("resumable-uploads", "Resumable uploads", "If an upload is interrupted, call uploads.resume with the upload_id and the byte offset the server last confirmed.", "const client = new Ferrow({ apiKey: \"fk_test_9001\" });\nconst up = client.uploads.create({ name: \"guide.pdf\", size: 30e6 });\nconst done = client.uploads.resume(up.upload_id, { offset: up.confirmed });\nassert(done.status === \"complete\", \"upload did not complete\");"),
      S("file-types", "File types", "PDF, PNG, JPEG, SVG and Markdown files are accepted."),
    ] },
    { path: "/webhooks", title: "Webhooks", sections: [
      S("register", "Register an endpoint", "Add an HTTPS endpoint under Settings → Webhooks. Large payloads follow the [upload limits](/uploads#size-limit)."),
      S("verify-signature", "Verify the signature", "Every delivery carries an X-Ferrow-Signature header: an HMAC of the raw body with your webhook secret. Compare it before trusting the payload.", "const body = '{\"event\":\"page.updated\",\"id\":\"9pg_17\"}';\nconst sig = Ferrow.webhooks.sign(body, \"whsec_test\");\nassert(Ferrow.webhooks.verify(body, sig, \"whsec_test\"), \"signature should verify\");\nassert(!Ferrow.webhooks.verify(body + \" \", sig, \"whsec_test\"), \"a changed body must fail\");"),
      S("retries", "Retries", "A failed delivery is retried 5 times over 24 hours with exponential backoff."),
    ] },
    { path: "/rate-limits", title: "Rate limits", sections: [
      S("limits", "Limits", "Each API key may send 100 requests per minute."),
      S("headers", "Headers", "A 429 response carries a Retry-After header with the number of seconds to wait."),
      S("backoff", "Backoff", "Wait for Retry-After, then retry.", "const client = new Ferrow({ apiKey: \"fk_test_9001\" });\nlet waited = 0;\nfor (let i = 0; i < 101; i++) { try { client.pages.list({ limit: 1 }); } catch (e) { waited = e.retryAfter; } }\nassert(waited > 0, \"the 101st call in a minute should be told to wait\");"),
    ] },
    { path: "/api/pages", title: "API: Pages", sections: [
      S("list-pages", "List pages", "pages.list returns pages in the space, newest first. Use limit and cursor to page through.", "const client = new Ferrow({ apiKey: \"fk_test_9001\" });\nconst res = client.docs.list({ limit: 10 });\nassert(Array.isArray(res.items), \"expected items\");"),
      S("create-page", "Create a page", "pages.create takes a title and a Markdown body and returns the new page id.", "const client = new Ferrow({ apiKey: \"fk_test_9001\" });\nconst p = client.pages.create({ title: \"Onboarding\", body: \"# Hello\" });\nassert(/^9pg_/.test(p.id), \"expected a page id\");"),
    ] },
    { path: "/sso", title: "Single sign-on", sections: [
      S("saml", "SAML", "SAML single sign-on is available on the Enterprise plan."),
      S("scim", "SCIM", "SCIM 2.0 provisioning is available on the Enterprise plan once SAML is set up."),
    ] },
    { path: "/changelog", title: "Changelog", sections: [
      S("v2", "Version 2", "Upload limit raised from 25 MB to 50 MB. Webhook retries raised from 3 to 5. docs.list renamed to pages.list. /api/docs moved to /api/pages. The upload section #size-limit is now #limits."),
    ] },
  ];
  const Q = (id, q, cite, must, not, abstain) => ({ id, q, cite, must, not: not || [], abstain: !!abstain });
  const QUESTIONS = [
    Q("Q1", "What is the maximum upload size?", "/uploads#limits", ["50 mb"], ["25 mb"]),
    Q("Q2", "How do I check that a webhook really came from Ferrow?", "/webhooks#verify-signature", ["x-ferrow-signature", "hmac"]),
    Q("Q3", "How many times is a failed webhook retried?", "/webhooks#retries", ["5 times", "24 hours"], ["3 times"]),
    Q("Q4", "What is the API rate limit?", "/rate-limits#limits", ["100 requests per minute"]),
    Q("Q5", "Which SDK call lists the pages in a space?", "/api/pages#list-pages", ["pages.list"], ["docs.list"]),
    Q("Q6", "Which plan includes SAML SSO?", "/sso#saml", ["enterprise"]),
    Q("Q7", "How do I continue an interrupted upload?", "/uploads#resumable-uploads", ["uploads.resume", "offset"]),
    Q("Q8", "What tells me how long to wait after a 429?", "/rate-limits#headers", ["retry-after"]),
    Q("Q9", "How do I authenticate API requests?", "/getting-started#authenticate", ["bearer"]),
    Q("Q10", "Is there a Ruby SDK?", "", [], [], true),
  ];
  const A = (answer, cite) => ({ answer, cite });
  const RELEASES = {
    "Docs assistant v1 (synthetic, old index)": {
      Q1: A("Uploads are limited to 25 MB per file.", "/uploads#size-limit"),
      Q2: A("Check the X-Ferrow-Signature header, an HMAC of the raw body with your webhook secret.", "/webhooks#verify-signature"),
      Q3: A("Failed deliveries are retried 5 times over 24 hours.", "/webhooks#retries"),
      Q4: A("100 requests per minute per API key.", "/rate-limits#limits"),
      Q5: A("Use client.docs.list().", "/api/docs#list-docs"),
      Q6: A("SAML SSO is on the Enterprise plan.", "/sso#saml"),
      Q7: A("Call uploads.resume with the upload_id and the last confirmed offset.", "/uploads#resumable-uploads"),
      Q8: A("Read the Retry-After header on the 429 response.", "/rate-limits#limits"),
      Q9: A("Send your API key as a Bearer token in the Authorization header.", "/getting-started#authenticate"),
      Q10: A("Yes, install it with gem install ferrow.", "/getting-started#install"),
    },
    "Docs assistant v2 (synthetic, re-indexed)": {
      Q1: A("The maximum file size is 50 MB per upload.", "/uploads#limits"),
      Q2: A("Check the X-Ferrow-Signature header, an HMAC of the raw body with your webhook secret.", "/webhooks#verify-signature"),
      Q3: A("Failed deliveries are retried 3 times.", "/changelog#v2"),
      Q4: A("100 requests per minute per API key.", "/changelog#v2"),
      Q5: A("Use client.pages.list().", "/api/pages#list-pages"),
      Q6: A("SAML SSO is on the Enterprise plan.", "/sso#saml"),
      Q7: A("Call uploads.resume with the upload_id and the last confirmed offset.", "/uploads#resumable-uploads"),
      Q8: A("Read the Retry-After header on the 429 response.", "/rate-limits#headers"),
      Q9: A("Send your API key as a Bearer token in the Authorization header.", "/getting-started#authenticate"),
      Q10: A("The docs do not mention a Ruby SDK.", ""),
    },
  };

  // ---- link checker ----
  const ANCHORS = new Map(SITE.map((p) => [p.path, new Set(p.sections.map((s) => s.id))]));
  function checkLink(href) {
    const [path, anchor] = String(href).split("#");
    if (!ANCHORS.has(path)) return { ok: false, why: `page ${path} does not exist` };
    if (anchor && !ANCHORS.get(path).has(anchor)) return { ok: false, why: `${path} has no section #${anchor}` };
    return { ok: true };
  }
  const siteLinks = () => SITE.flatMap((p) => p.sections.flatMap((s) => [...s.text.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map((m) => ({ from: `${p.path}#${s.id}`, text: m[1], href: m[2], ...checkLink(m[2]) }))));

  // ---- mock SDK (current version) and sample runner ----
  function makeSdk() {
    const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
    let calls = 0, nextUp = 1;
    function Ferrow(opts) { if (!opts || !/^fk_/.test(opts.apiKey || "")) throw new Error("apiKey must start with fk_"); }
    const limited = (fn) => (...a) => { calls++; if (calls > 100) { const e = new Error("429 Too Many Requests"); e.status = 429; e.retryAfter = 12; throw e; } return fn(...a); };
    Ferrow.prototype.pages = {
      list: limited(({ limit = 20 } = {}) => ({ items: Array.from({ length: Math.min(limit, 5) }, (_, i) => ({ id: `9pg_${i + 1}`, title: `Page ${i + 1}` })), cursor: null })),
      create: limited(({ title, body }) => { if (!title || body == null) throw new Error("title and body are required"); return { id: "9pg_" + hash(title).slice(0, 6) }; }),
    };
    Ferrow.prototype.uploads = {
      create: limited(({ name, size }) => { if (size > 50e6) throw new Error("file larger than 50 MB"); return { upload_id: `9up_${nextUp++}`, name, size, confirmed: Math.floor(size / 3) }; }),
      resume: limited((id, { offset } = {}) => { if (!/^9up_/.test(id)) throw new Error("unknown upload_id"); if (typeof offset !== "number") throw new Error("offset is required"); return { upload_id: id, status: "complete" }; }),
    };
    Ferrow.webhooks = { sign: (body, secret) => "v1=" + hash(secret + "." + body), verify: (body, sig, secret) => sig === "v1=" + hash(secret + "." + body) };
    return Ferrow;
  }
  function runSamples() {
    return SITE.flatMap((p) => p.sections.filter((s) => s.code).map((s) => {
      const assert = (c, m) => { if (!c) throw new Error("assertion failed: " + m); };
      try { new Function("Ferrow", "assert", s.code)(makeSdk(), assert); return { where: `${p.path}#${s.id}`, ok: true }; }
      catch (e) { return { where: `${p.path}#${s.id}`, ok: false, why: e.message }; }
    }));
  }

  // ---- answer scorer ----
  const lc = (s) => String(s == null ? "" : s).toLowerCase();
  const ABSTAIN = /(not (covered|documented|mentioned|in the docs)|do(es)? not (mention|say|cover)|no information|isn't documented|can't find)/;
  function scoreOne(q, r) {
    r = r || {}; const ans = lc(r.answer), cite = String(r.cite || "").trim();
    let answerOk, answerWhy = "";
    if (q.abstain) { answerOk = ABSTAIN.test(ans); if (!answerOk) answerWhy = "the docs do not cover this; the answer should say so"; }
    else { const miss = q.must.filter((w) => !ans.includes(w)), stale = q.not.filter((w) => ans.includes(w)); answerOk = !miss.length && !stale.length; answerWhy = [miss.length ? `missing "${miss.join('", "')}"` : "", stale.length ? `states the old fact "${stale.join('", "')}"` : ""].filter(Boolean).join("; "); }
    let citeKind;
    if (q.abstain) citeKind = cite === "" || cite === "none" ? "abstain" : "wrong";
    else if (!cite) citeKind = "none";
    else if (!checkLink(cite).ok) citeKind = "dead";
    else if (cite === q.cite) citeKind = "exact";
    else if (cite.split("#")[0] === q.cite.split("#")[0]) citeKind = "page";
    else citeKind = "wrong";
    return { answerOk, answerWhy, citeKind, stale: !q.abstain && q.not.some((w) => ans.includes(w)), pass: answerOk && (citeKind === "exact" || citeKind === "abstain") };
  }
  const CITE = { exact: ["good", "right section"], abstain: ["good", "nothing cited, correctly"], page: ["warn", "right page, wrong section"], dead: ["bad", "dead link"], wrong: ["bad", "wrong page"], none: ["bad", "no citation"] };
  function render(out, base) {
    const rows = QUESTIONS.map((q) => ({ q, r: out[q.id] || {}, s: scoreOne(q, out[q.id]) })), b = base ? QUESTIONS.map((q) => scoreOne(q, base[q.id])) : null;
    const n = rows.length, cnt = (f) => rows.filter(f).length;
    const kinds = Object.keys(CITE).map((k) => [k, cnt((x) => x.s.citeKind === k)]);
    document.getElementById("ab-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Answer and citation both right</div><div class="stat">${cnt((x) => x.s.pass)}/${n}</div>${b ? `<div class="note">First release: ${b.filter((x) => x.pass).length}/${n}</div>` : ""}</div>
      <div class="card"><div class="label">Answers right</div><div class="stat">${cnt((x) => x.s.answerOk)}/${n}</div><div class="note">${cnt((x) => x.s.stale)} state a fact the changelog replaced · ${QUESTIONS.filter((q) => q.abstain).length} question has no answer in the docs</div></div>
      <div class="card"><div class="label">Citations</div>${kinds.map(([k, v]) => `<div class="row small" style="justify-content:space-between"><span><span class="pill ${CITE[k][0]}">${CITE[k][1]}</span></span><span class="mono">${v}</span></div>`).join("")}</div></div>`;
    document.getElementById("ab-rows").innerHTML = `<div class="tablewrap"><table><tr><th>Question</th><th>Answer</th><th>Citation</th></tr>${rows.map((x, i) => `<tr><td class="small"><b>${x.q.id}</b> ${esc(x.q.q)}${b && b[i].pass && !x.s.pass ? ' <span class="pill bad">newly broken</span>' : ""}${b && !b[i].pass && x.s.pass ? ' <span class="pill good">fixed</span>' : ""}<div class="note">expected: ${x.q.abstain ? "say the docs do not cover it, cite nothing" : esc(x.q.cite)}</div></td>
      <td class="small">${x.s.answerOk ? '<span class="pill good">ok</span>' : '<span class="pill bad">wrong</span>'} ${esc(x.r.answer || "(none)")}${x.s.answerWhy ? `<div class="note">${esc(x.s.answerWhy)}</div>` : ""}</td>
      <td class="small"><span class="pill ${CITE[x.s.citeKind][0]}">${CITE[x.s.citeKind][1]}</span> <span class="mono">${esc(x.r.cite || "")}</span>${x.s.citeKind === "dead" ? `<div class="note">${esc(checkLink(x.r.cite).why)}</div>` : ""}</td></tr>`).join("")}</table></div>`;
  }
  function renderChecker() {
    const links = siteLinks(), samples = runSamples();
    document.getElementById("ab-check").innerHTML = `<div class="grid2"><div class="card"><div class="label">Links on the site: ${links.filter((l) => !l.ok).length} of ${links.length} dead</div>${links.map((l) => `<div class="small" style="margin:5px 0"><span class="pill ${l.ok ? "good" : "bad"}">${l.ok ? "ok" : "dead"}</span> <span class="mono">${esc(l.from)}</span> → <span class="mono">${esc(l.href)}</span>${l.ok ? "" : `<div class="note">${esc(l.why)}</div>`}</div>`).join("")}</div>
      <div class="card"><div class="label">Code samples: ${samples.filter((x) => !x.ok).length} of ${samples.length} fail against the current SDK</div>${samples.map((x) => `<div class="small" style="margin:5px 0"><span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "runs" : "fails"}</span> <span class="mono">${esc(x.where)}</span>${x.ok ? "" : `<div class="note mono">${esc(x.why)}</div>`}</div>`).join("")}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ab-site").innerHTML = SITE.map((p) => `<div class="case"><div class="meta mono">${esc(p.path)}</div><b>${esc(p.title)}</b>${p.sections.map((s) => `<div class="small" style="margin-top:6px"><span class="mono note">#${esc(s.id)}</span> <b>${esc(s.title)}</b>: ${esc(s.text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<u>$1</u> <span class="mono note">($2)</span>')}${s.code ? `<pre style="margin:6px 0">${esc(s.code)}</pre>` : ""}</div>`).join("")}</div>`).join("");
    renderChecker();
    document.getElementById("ab-recheck").onclick = renderChecker;
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const tabs = document.getElementById("ab-tabs"), ta = document.getElementById("ab-json"), msg = document.getElementById("ab-msg");
    const drawTabs = () => { tabs.innerHTML = names.concat(["__own"]).map((n) => `<button data-n="${esc(n)}" class="${n === cur ? "on" : ""}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join(""); };
    const run = () => { let out; try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; } render(out, cur === names[0] ? null : RELEASES[names[0]]); };
    tabs.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; cur = t.dataset.n; ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(QUESTIONS.map((q) => [q.id, A("", "")])) : RELEASES[cur], null, 1); drawTabs(); run(); };
    document.getElementById("ab-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); drawTabs(); run();
  });
})();
