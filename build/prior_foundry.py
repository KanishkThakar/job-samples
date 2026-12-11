import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="prior-foundry",
    company="Prior Foundry",
    checked="11 Dec 2026",
    title="One of Prior Foundry's three sitemap URLs is the 404 page",
    description="A job sample for Prior Foundry: a sitemap that lists the 404 page, and a program evidence test set with citation checks that runs in the browser.",
    kicker="Program evidence test set · sample for Prior Foundry",
    h1="Your sitemap has three URLs, and one of them is <em>the 404 page</em>.",
    lede="priorfoundry.com/sitemap.xml lists the home page, the privacy page and <code>/404</code>, which answers 404. It's a small thing, and a two-minute fix in Framer. "
         "Below it is the test set my email proposed: questions about program reports, the correct answer and source passage for each, and a script that scores answers and checks that every citation really supports its answer.",
    finding=dict(
        h2="A sitemap entry that tells crawlers about a page that doesn't exist.",
        body="""<p>On 11 Dec 2026, <code>robots.txt</code> pointed to <code>https://priorfoundry.com/sitemap.xml</code>, which lists three URLs. The site is built with Framer.
Requesting <code>/404</code> returns status 404 with the title “Prior Foundry”, the same title as the home page. Search consoles report sitemap URLs that return 404 as errors, and the entry adds nothing.</p>""",
        heads=["URL in sitemap.xml", "Status", "Title"],
        rows=[
            ["https://priorfoundry.com/", '<span class="pill good">200</span>', "Prior Foundry"],
            ["https://priorfoundry.com/404", '<span class="pill bad">404</span>', "Prior Foundry"],
            ["https://priorfoundry.com/privacy", '<span class="pill good">200</span>', "Prior Foundry"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -s https://priorfoundry.com/sitemap.xml | grep -o "<loc>[^<]*"\ncurl -s -o /dev/null -w "%{http_code}\\n" https://priorfoundry.com/404     <span class="c"># 404</span></pre>',
    ),
    fix=dict(
        h2="Exclude the 404 page from search in Framer.",
        body="""<p>In Framer, open the 404 page's settings and turn on the option that excludes it from search engines, then publish and check that <code>/404</code> is gone from <code>/sitemap.xml</code>.
While there, all three pages share the title “Prior Foundry”; giving the home and privacy pages their own titles (for example “Prior Foundry: measuring government programs” and “Privacy · Prior Foundry”) would make them distinct in search results and browser tabs.</p>""",
    ),
    tool=dict(
        button="Score an assistant release",
        h2="Is every answer right, and does its citation actually say so?",
        intro="""<p>Your page says Prior Foundry helps governments measure performance and evaluate outcomes. For a policy team, an answer without a source it can open is not an answer.
This miniature uses two fictional program reports split into nine passages and six questions, including the hard kinds: a figure contradicted by an earlier draft, an answer that has to be computed from two numbers,
and a question the report can't answer yet. Each answer is scored, the citation is checked against the gold passage, and a support check reads the cited passage to confirm it contains the answer (or the numbers it was computed from).</p>""",
        html="""<details style="margin-bottom:12px"><summary>Look at the nine passages</summary><div id="pf-corpus" style="margin-top:10px"></div></details>
<div id="pf-scorer"></div>""",
        js="",
        limits="""The reports are invented and short, and the support check is a simple rule (numbers present, or computable from two numbers in the passage), not a reader. The real version would use public grant and program reports,
questions written with your policy users, two reviewers per gold answer, and the same three scores on every release, with unsupported citations treated as failures even when the answer is right.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. My research is built on answers that point back to their source.",
    why=[
        ("Source-linked evidence", "My research draft, When Earnings Adjustments Expire, holds 1,100 source-linked evidence entries across five issuers, with reproducible analysis."),
        ("Extraction with review", "My research on open-source LLMs for takeover documents (in progress) uses source-linked extraction and evidence review."),
        ("Finance and operations", "As co-founder/CFO of Soul Yatri I handle finance, operations and business planning."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want this on real program reports?",
    cta="Happy to build the evidence test set from public grant and program reports as a paid trial.",
    assets=["scorer.js"],
    local_js=["evidence.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "prior-foundry", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
