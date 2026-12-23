import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="docura",
    company="Docura Health",
    checked="11 Dec 2026",
    title="Three of Docura's blog links lead to a 404",
    description="A job sample for Docura Health: three broken in-article blog links, and a record review chronology test set that runs in the browser.",
    kicker="Record review test set · sample for Docura Health",
    h1="Three links inside your blog posts lead to <em>404 pages</em>.",
    lede="Each one points at <code>blog-&lt;slug&gt;.html</code>, an older file-style address, while the articles now live at <code>/blog/&lt;slug&gt;</code>. "
         "Every page in your sitemap was checked and these are the only three. Below that is the test set my email proposed: a records bundle, the correct chronology with page cites, and a script that scores every release.",
    finding=dict(
        h2="Relative .html links that resolve under /blog/blog-…",
        body="""<p>On 11 Dec 2026 I fetched all 22 URLs in <code>docurahealth.com/sitemap.xml</code> and followed every internal link on them (25 distinct). Three return 404.
Each is written as <code>href="blog-claim-handoff-tax.html"</code>, which a browser resolves relative to the current post, giving <code>/blog/blog-claim-handoff-tax.html</code>.
The articles exist, one segment up and without the extension.</p>""",
        heads=["On the post", "Link text", "Goes to (404)", "The article is at (200)"],
        rows=[
            ["/blog/claim-file-context-problem", "claim handoff problem", "/blog/blog-claim-handoff-tax.html", "/blog/claim-handoff-tax"],
            ["/blog/sibtf-reform-sb171", "Why QME Reports Get Delayed", "/blog/blog-why-qme-reports-get-delayed.html", "/blog/why-qme-reports-get-delayed"],
            ["/blog/sensitive-claims-data-ai", "HIPAA Compliance in the Age of AI", "/blog/blog-hipaa-compliance-ai.html", "/blog/hipaa-compliance-ai"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -s https://docurahealth.com/blog/claim-file-context-problem | grep -o \'href="blog-[^"]*"\'\ncurl -sI https://docurahealth.com/blog/blog-claim-handoff-tax.html | head -1     <span class="c"># HTTP/2 404</span></pre>',
    ),
    fix=dict(
        h2="Fix the three hrefs, and catch any old links with one redirect.",
        body="""<p>In the three posts, change the links to root-relative paths:</p>
<pre>href="blog-claim-handoff-tax.html"           →  href="/blog/claim-handoff-tax"
href="blog-why-qme-reports-get-delayed.html" →  href="/blog/why-qme-reports-get-delayed"
href="blog-hipaa-compliance-ai.html"         →  href="/blog/hipaa-compliance-ai"</pre>
<p>The site is Next.js on Vercel, so a redirect in <code>next.config.js</code> also catches the old style if it was ever shared (test it locally before deploying):</p>
<pre>async redirects() {
  return [
    { source: "/blog/blog-:slug([a-z0-9-]+).html", destination: "/blog/:slug", permanent: true },
  ];
}</pre>""",
    ),
    tool=dict(
        button="Score a chronology release",
        h2="Is every entry there once, with the right date and page?",
        intro="""<p>Your launch says some QME cases run to tens of thousands of pages. A chronology entry with the wrong date or page cite can undo a report, so the test set grades exactly that.
This miniature has a 12-page bundle with the usual traps: a fax cover, a handwritten PT note, an MRI report re-faxed as a duplicate, a billing page that is not a clinical event,
and a final report that repeats the injury date. The gold chronology has eight entries. The scorer matches any release's entries to it and reports misses, duplicates, wrong dates and wrong page cites.</p>""",
        html="""<details style="margin-bottom:12px"><summary>Look at the 12-page bundle and the gold chronology</summary><div id="dc-pages" class="pages" style="margin-top:10px"></div><div id="dc-gold" style="margin-top:12px"></div></details>
<div class="tabs" id="dc-tabs"></div>
<div class="label">Chronology being scored (a JSON array of entries: date, provider, finding, pages)</div>
<textarea id="dc-ta" spellcheck="false"></textarea>
<div class="row" style="margin-top:10px"><button class="btn" id="dc-go">Score this chronology</button></div>
<div id="dc-out"></div>""",
        js="",
        limits="""The bundle is invented and text-only, so it tests the logic of a chronology, not OCR on real scans. The matching rules (same date and provider, key finding present, exact page set) are simple on purpose.
The real version would use de-identified bundles with real scans and handwriting, Bates-numbered pages, and expected entries checked by two reviewers, and would run on every release.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. My document work keeps the page a claim came from.",
    why=[
        ("OCR that keeps its evidence", "I built NyayaLens OCR pipelines on PaddleOCR, Tesseract and OpenCV that keep visual evidence for human review."),
        ("Source-linked records at scale", "My research on earnings adjustments keeps 1,100 source-linked evidence entries across five issuers."),
        ("Shipping for clients", "At Taiuo Tech I delivered projects for multiple US clients on FastAPI and Next.js, with response validation."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the links fixed and a real bundle under test?",
    cta="Happy to send the three link changes first, then build this test set from de-identified record bundles as a paid trial.",
    css=".pages{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}.pg{border:1px solid #d9d6cc;background:#fffdf7;padding:10px;font:12.5px/1.45 ui-monospace,Menlo,monospace;min-height:110px;position:relative}.pg .pn{font:600 11px var(--sans);color:#8a7f66;margin-bottom:4px}.pg.hand{font:16px/1.35 'Bradley Hand','Segoe Print','Comic Sans MS',cursive;color:#23408e}.pg.fax{background:#f2f1ec;color:#555}",
    assets=[],
    local_js=["chrono.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "docura", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
