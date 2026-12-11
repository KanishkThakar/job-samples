import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="newpage",
    company="Newpage Solutions",
    checked="11 Dec 2026",
    title="A page in Newpage's sitemap redirects to the home page",
    description="A job sample for Newpage Solutions (Junior FDE, Support): a sitemap URL that redirects home, and a UI-to-API-to-database request tracer that runs in the browser.",
    kicker="Junior Forward Deployed Engineer (Support) · sample for Newpage",
    h1="Your sitemap lists <em>/paper-file/</em>, and it redirects to the home page.",
    lede="Search engines treat a sitemap URL that redirects as a mistake, and visitors who land on it get the home page instead of a paper. It's a small fix. "
         "Below it is the thing your job post describes: following a request from the UI, through the API, to the database and back, as a tracer you can run here.",
    finding=dict(
        h2="One sitemap URL answers 302 to the home page.",
        body="""<p>On 11 Dec 2026 <code>robots.txt</code> pointed to <code>sitemap_index.xml</code>, which lists seven sitemaps and 89 URLs. In <code>page-sitemap.xml</code>, <code>https://newpage.io/paper-file/</code>
(lastmod 2024-11-06) answers <b>302</b> with <code>location: https://newpage.io/</code>, checked twice. A redirect that is temporary and points at the home page is how a removed page usually looks.</p>
<p>A smaller one: on <code>/marketing-technologies/</code>, 4 of the 32 images in the rendered page have no <code>alt</code> attribute at all (the hero image, a menu image, the arrow icon in the “Services” link and the advantages image).
Nine more have <code>alt=""</code>, which is right for decoration.</p>""",
        heads=["Checked 11 Dec 2026", "Result"],
        rows=[
            ["<code>https://newpage.io/paper-file/</code> (in page-sitemap.xml)", '<span class="pill bad">302</span> → https://newpage.io/'],
            ["Images on /marketing-technologies/ without an alt attribute", "4 of 32 (rendered page)"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -s https://newpage.io/page-sitemap.xml | grep -c paper-file      <span class="c"># 1</span>\ncurl -sI https://newpage.io/paper-file/ | grep -iE "^(HTTP|location)"   <span class="c"># 302, location: https://newpage.io/</span></pre>',
    ),
    fix=dict(
        h2="Drop it from the sitemap, or make the redirect point somewhere real.",
        body="""<p>The sitemaps look like Yoast's (<code>page-sitemap.xml</code>, <code>sitemap_index.xml</code>). If the paper page is retired, setting that page to noindex (or trashing it) removes it from <code>page-sitemap.xml</code>.
If it moved, a 301 to its new address under <code>/papers/</code> keeps any links it earned. The four images need a short <code>alt</code> (or <code>alt=""</code> if purely decorative), set in the media library or the menu template.</p>""",
    ),
    tool=dict(
        button="Trace a ticket",
        h2="Where did the request break, and what kind of fix does it need?",
        intro="""<p>Your post asks for someone who can follow a request “from the UI, through the API, to the database and back”. This tracer does that on synthetic logs from a field app:
400 healthy requests and four tickets. It joins the UI, API and database logs on a correlation id, finds the first hop that went wrong, and suggests the kind of fix:
user guidance, a configuration change, a hotfix, or escalation. Click a ticket to see its trace, or inject a new fault.</p>""",
        html="""<div id="np-tickets"></div>
<div class="row" style="margin:14px 0"><select id="np-fault" style="max-width:520px"></select><button class="btn small" id="np-add">Inject this fault and trace it</button><button class="btn small ghost" id="np-reset">Reset</button></div>
<div id="np-trace"></div>
<details style="margin-top:16px"><summary>Hotfix checklist I'd follow for the code-bug ticket</summary><ol class="small">
<li>Reproduce with the exact payload from the trace, in a test, before touching code.</li>
<li>Fix the narrowest thing (guard the missing field), keep the test, and run the suite.</li>
<li>Check the same pattern elsewhere in the handler.</li>
<li>Release through the normal pipeline with a short note to the client: what broke, who was affected, what changed.</li>
<li>Close the ticket only after the user confirms, and add the case to the knowledge base.</li></ol></details>""",
        js="",
        limits="""The logs, users and tenant are invented and the rules are a handful of if-statements. Real support work adds log search across services, timestamps and retries, and judgment about when a pattern of tickets is one bug.
The point is the habit: trace by correlation id, find the first bad hop, and match the fix to where it broke.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I applied for the Junior FDE (Support) role on 11 Dec 2026.",
    why=[
        ("The stack in the post", "Python, FastAPI, React, SQL / PostgreSQL and Docker, and I have deployed and run services on cloud."),
        ("Client delivery", "At Taiuo Tech I delivered projects for multiple US clients, with FastAPI back ends, Next.js and Expo / React Native front ends, and response validation."),
        ("Operations", "As Head of Operations at Go Shoonya I ran operations control and commercial execution."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to full-time, part-time, an internship or a paid trial."),
    ],
    cta_h2="Happy to talk through any of this.",
    cta="I'd be glad to walk through the tracer or start on a trial task with real (de-identified) tickets.",
    assets=[],
    local_js=["trace.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "newpage", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
