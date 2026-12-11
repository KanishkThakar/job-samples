import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="wayco",
    company="Wayco",
    checked="11 Dec 2026",
    title="Wayco's previous site still tells search engines it is the real one",
    description="A job sample for Wayco: an earlier site that still claims to be canonical, and a medical bill extraction test set that runs in the browser.",
    kicker="Medical bill extraction test set · sample for Wayco",
    h1="Your earlier site still tells search engines <em>it</em> is the real Wayco.",
    lede="“Wayco AI | The future of med-legal case management” is live on wayco-ai.vercel.app and wayco-ai.kite.space, with a canonical tag, an allow-all robots.txt and a sitemap. "
         "wayco.ai has none of the three. Below that is the test set my email proposed: sample bills with the usual traps, the correct fields for each, and a script that scores every extractor release.",
    finding=dict(
        h2="The old site sends every “index me” signal. The new one sends none.",
        body="""<p>On 11 Dec 2026 both old hosts answered 200 with the same page. It links to <code>cal.com/iqbol/law-firm-meeting</code> and to your YC company page, so it is your earlier site, not someone else's.
Its canonical tag and <code>og:url</code> both say <code>https://wayco-ai.kite.space/</code>, its robots.txt allows everything, and its sitemap lists that address.
wayco.ai, the site you link from YC today, has no canonical tag, and its <code>/robots.txt</code> and <code>/sitemap.xml</code> both return Vercel's 404 page.</p>""",
        heads=["Checked 11 Dec 2026", "wayco.ai", "wayco-ai.kite.space", "wayco-ai.vercel.app"],
        rows=[
            ["Title", "Wayco — Accident help made effortless", "Wayco AI | The future of med-legal case management", "same as kite.space"],
            ["Canonical tag", '<span class="pill bad">none</span>', "itself", "points to kite.space"],
            ["robots.txt", "404", "200, Allow: /", "200, same file"],
            ["sitemap.xml", "404", "200, lists kite.space", "200, same file"],
            ["Noindex anywhere", "no", "no", "no"],
        ],
        after='<pre><span class="c"># reproduce</span>\nfor h in wayco.ai wayco-ai.kite.space wayco-ai.vercel.app; do\n  echo "$h  $(curl -s https://$h/ | grep -o \'rel="canonical" href="[^"]*"\')"; done</pre>',
    ),
    fix=dict(
        h2="Retire the old copies and give wayco.ai its own signals.",
        body="""<p>For the old site: unpublish it on Kite if you can, and in the Vercel project behind wayco-ai.vercel.app add one redirect (or delete the project):</p>
<pre>{ "redirects": [ { "source": "/:path*", "destination": "https://wayco.ai/", "permanent": true } ] }</pre>
<p>For wayco.ai, three small files or tags:</p>
<pre><span class="c"># public/robots.txt</span>
User-agent: *
Allow: /
Sitemap: https://wayco.ai/sitemap.xml

<span class="c">&lt;!-- in the &lt;head&gt; of the home page --&gt;</span>
&lt;link rel="canonical" href="https://wayco.ai/"&gt;</pre>
<p>plus a <code>sitemap.xml</code> listing the public pages. If the old site can't be taken down quickly, changing its canonical to <code>https://wayco.ai/</code> is the next best step.</p>""",
    ),
    tool=dict(
        button="Score an extractor release",
        h2="Are the charges and codes read right on every kind of bill?",
        intro="""<p>Your YC page describes “a unified data intelligence layer for medical treatment of legal cases”. That layer depends on what is read from each bill.
These eight synthetic bills each carry one trap that causes real misreads: a page subtotal, a date range, a billing company on the letterhead, a CPT modifier, adjustments in parentheses,
a day-first date, and a duplicate print. Each has the correct fields. Pick a release, or paste your extractor's output as JSON keyed by bill id.</p>""",
        html='<div id="wy-scorer"></div>',
        js="",
        limits="""All bills, providers, codes and amounts are invented for this page, and the two releases are synthetic. Text bills are easier than scans: the real version would use scanned and faxed pages,
handwriting and multi-page PDFs, with each expected answer checked by two people, and would score your extractor per field per release.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I build document pipelines that keep their evidence.",
    why=[
        ("OCR with evidence", "I built NyayaLens OCR pipelines on PaddleOCR, Tesseract and OpenCV with FastAPI, keeping evidence for human review."),
        ("Source-linked records", "My research draft on earnings adjustments keeps 1,100 source-linked evidence entries across five issuers."),
        ("Finance in practice", "I run finance at Soul Yatri as co-founder/CFO, so totals, balances and adjustments are daily work."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the old site retired and real bills under test?",
    cta="Happy to send the redirect and robots changes first, then build this test set from de-identified bills as a paid trial.",
    css=".bill{border:1px solid #d9d6cc;background:#fffdf7;padding:10px 12px;margin-top:8px;font:12.5px/1.45 ui-monospace,Menlo,monospace}.bill table{font-size:12.5px;margin:6px 0}.bill td{padding:3px 8px;border-bottom:1px dashed #e6e2d6}.bf{color:#444}",
    assets=["scorer.js"],
    local_js=["bills.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "wayco", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
