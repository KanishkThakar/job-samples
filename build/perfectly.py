import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="perfectly",
    company="Perfectly",
    checked="11 Dec 2026",
    title="Perfectly's waitlist site is still live on vercel.app",
    description="A job sample for Perfectly: an old site still answering on vercel.app, and a candidate ranking test set with hard-requirement checks that runs in the browser.",
    kicker="Candidate ranking test set · sample for Perfectly",
    h1="Your old waitlist site is still live at <em>perfectly.vercel.app</em>.",
    lede="It pitches Perfectly as a recruiting agency with a waitlist, quotes different numbers from today's site, and has no canonical tag or noindex. "
         "The fix is a one-rule redirect or deleting the old project. Below it is the test set my email proposed: role briefs, candidates, a hand-ranked shortlist with reasons, and a scorer for top-5 precision and hard-requirement misses.",
    finding=dict(
        h2="Two versions of Perfectly answer, with different pitches.",
        body="""<p>On 11 Dec 2026, <code>https://perfectly.vercel.app/</code> answered 200 with a page titled just “Perfectly”. Its “Talk to the Founders” button links to <code>calendly.com/victorluo</code>, so it reads as your own earlier site:
it calls Perfectly “the first AI-powered recruiting agency”, asks visitors to <b>Join Waitlist</b>, and says you have delivered “100+ candidates, 2x more precise, 4x faster”.
Today's site at perfectly.so (on Framer) offers <b>Request Access</b> and <b>Schedule Demo</b> and describes “done-for-you, AI-native startup hiring”.</p>
<p>The old page has no canonical tag, no robots meta tag and no <code>X-Robots-Tag</code> header, and its <code>robots.txt</code> is 404, so nothing stops it being indexed or shared as if it were current.</p>""",
        heads=["Checked 11 Dec 2026", "www.perfectly.so", "perfectly.vercel.app"],
        rows=[
            ["Answers", "200 (Framer)", "200 (Vercel)"],
            ["Title", "Perfectly: Fill your role in days, not months", "Perfectly"],
            ["Main call to action", "Request Access / Schedule Demo", "Join Waitlist / Talk to the Founders"],
            ["Canonical tag", '<span class="pill good">www.perfectly.so</span>', '<span class="pill bad">none</span>'],
            ["Robots meta / X-Robots-Tag", "max-image-preview:large / none", "none / none"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -s https://perfectly.vercel.app/ | grep -o "Join Waitlist\\|calendly.com/[a-z]*" | sort -u</pre>',
    ),
    fix=dict(
        h2="Retire the old project, or send it to perfectly.so.",
        body="""<p>If nothing else lives in that Vercel project, deleting it (or removing the vercel.app domain from it) is the cleanest fix. If you want to keep it, one rule in its <code>vercel.json</code> forwards every path:</p>
<pre>{
  "redirects": [
    { "source": "/:path*", "destination": "https://www.perfectly.so/", "permanent": true }
  ]
}</pre>
<p>After the deploy, <code>curl -sI https://perfectly.vercel.app/</code> should answer 308 with <code>location: https://www.perfectly.so/</code>.</p>""",
    ),
    tool=dict(
        button="Score a ranking release",
        h2="Is the hiring model getting better per role, or per anecdote?",
        intro="""<p>Your launch says Perfectly builds “a living, adapting model of your hiring judgement”. A test set turns that into a number per role and per release.
This one has two role briefs with hard requirements, ten synthetic candidates each, and a hand-ranked gold shortlist with a reason for every pick. A release is just a ranking per role.
The scorer reports precision@5, NDCG@5 (order matters), the gold picks that were left out, and every top-5 candidate who misses a hard requirement, since that is the mistake a founder notices first.</p>""",
        html="""<div id="pf-roles"></div>
<div class="row" style="justify-content:space-between;margin-top:14px"><div class="tabs" id="pf-tabs"></div></div>
<div class="label">Rankings being scored (edit the order, or paste your own JSON)</div>
<textarea id="pf-ta" spellcheck="false" style="min-height:120px"></textarea>
<div class="row" style="margin-top:10px"><button class="btn" id="pf-go">Score this ranking</button></div>
<div id="pf-out"></div>""",
        js="",
        limits="""The candidates are invented and the gold shortlist is my judgment, not a client's. Two roles and ten candidates are enough to show the scoring, not to measure a model.
The real version would use anonymised briefs and shortlists from your past searches, with two people ranking each role so disagreements are visible, and it would track the same scores per release and per role type.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I care about evaluating models on the cases they will actually face.",
    why=[
        ("Benchmarks I have run", "I ran an 11-model benchmark with chronological evaluation in Thermal Comfort Forecasting."),
        ("Testing beyond the easy set", "I co-authored LeafScope, which compared three models and tested them on external data: 99.41% internal accuracy fell to 17.51% outside."),
        ("Operations and hiring-side work", "As Head of Operations at Go Shoonya I ran commercial execution and marketing strategy, and at Curry I onboarded clients and built communities."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the old site retired and this test set on real searches?",
    cta="Happy to help with the redirect first, then build this test set from anonymised past searches as a paid trial.",
    assets=[],
    local_js=["ranking.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "perfectly", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
