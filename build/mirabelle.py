import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="mirabelle",
    company="Mirabelle",
    checked="11 Dec 2026",
    title="Mirabelle's site has an identical twin on vercel.app",
    description="A job sample for Mirabelle: a duplicate-host fix and a grocery list test set for the meal planner that runs in the browser.",
    kicker="Grocery list test set · sample for Mirabelle",
    h1="meetmirabelle.com has a byte-for-byte twin at <em>meetmirabelle.vercel.app</em>.",
    lede="Both hosts serve the same home page and privacy page, with no canonical tag, no robots.txt and no sitemap on either, so search engines are left to choose. "
         "It is a short fix. Below it is the test set my email proposed: a reference grocery combiner for meal plans, and a script that checks planner releases against it.",
    finding=dict(
        h2="Same bytes, two addresses, nothing saying which one is real.",
        body="""<p>I fetched both hosts on 11 Dec 2026 and compared the responses. The home page (27,458 bytes) and the privacy page (17,888 bytes) are identical on both, down to the MD5.
Neither sends an <code>X-Robots-Tag</code>, neither page has a <code>rel="canonical"</code> link, and <code>/robots.txt</code> and <code>/sitemap.xml</code> are 404 on both.
The only hint is <code>og:url</code>, which says meetmirabelle.com, and that is for link previews, not for search.</p>""",
        heads=["Checked 11 Dec 2026", "meetmirabelle.com", "meetmirabelle.vercel.app"],
        rows=[
            ["Home page", "200, 27,458 bytes", "200, same MD5"],
            ["/privacy", "200, 17,888 bytes", "200, same MD5"],
            ["Canonical tag", "none", "none"],
            ["X-Robots-Tag header", "none", "none"],
            ["/robots.txt, /sitemap.xml", "404, 404", "404, 404"],
        ],
        after='<pre><span class="c"># reproduce</span>\nfor h in meetmirabelle.com meetmirabelle.vercel.app; do curl -s https://$h/privacy | md5; done</pre>',
    ),
    fix=dict(
        h2="Redirect the vercel.app host and say which page is canonical.",
        body="""<p>One rule in <code>vercel.json</code> sends every path on the vercel.app name to the same path on your domain. It matches that host only, so the real domain and preview deployments are left alone:</p>
<pre>{
  "redirects": [
    {
      "source": "/:path*",
      "has": [{ "type": "host", "value": "meetmirabelle.vercel.app" }],
      "destination": "https://meetmirabelle.com/:path*",
      "permanent": true
    }
  ]
}</pre>
<p>Then add <code>&lt;link rel="canonical" href="https://meetmirabelle.com/"&gt;</code> to the home page (and <code>/privacy</code> on the privacy page), plus a two-line robots.txt and a small sitemap.
After the deploy, <code>curl -sI https://meetmirabelle.vercel.app/privacy</code> should answer 308 to <code>https://meetmirabelle.com/privacy</code>.</p>""",
    ),
    tool=dict(
        button="Check a planner release",
        h2="Does the grocery list add up for every household?",
        intro="""<p>Your privacy page says the planner uses preferences to “combine ingredients into a grocery list”. The bugs that hurt there are quiet ones: tablespoons summed with teaspoons,
half onions rounded up in every recipe instead of once, salt scaled by spice level. First, a working reference combiner: pick meals, household size and spice level.</p>""",
        html="""<div class="grid2"><div><div class="label">Meals this week</div><div id="mb-meals"></div>
<div class="row" style="margin-top:10px"><label class="small">People <input id="mb-n" type="number" min="1" max="12" value="4" style="width:80px"></label>
<label class="small">Spice level <select id="mb-spice" style="width:auto"><option>mild</option><option selected>medium</option><option>hot</option></select></label></div>
<p class="note small" style="margin-top:10px">Rules: recipes are for 2; everything scales with people; spice level changes chili only; units are converted before adding (1 tbsp = 15 ml, 1 tsp = 5 ml, 1 cup = 240 ml, kg → g, l → ml);
spices are listed in tsp; pieces are rounded up once, after combining; water is left off.</p></div>
<div><div class="label">Grocery list</div><div id="mb-list"></div></div></div>
<h3 style="margin-top:26px">The test set: 8 plans, two planner releases</h3>
<p class="small">Each plan's expected list comes from the reference rules above. The two releases are the same combiner with one realistic bug each. Every quantity must be within 2%.</p>
<div id="mb-scorer"></div>""",
        js="",
        limits="""The recipes and quantities are invented, and the expected lists come from my reference rules, not from Mirabelle's recipes or the robot's real dispensing amounts.
The real version would use your recipe format and store sizes (packs of 500 g, dozens of eggs), add pantry staples the household already has, and run on every planner release in CI.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I like small rule engines with an independent check next to them.",
    why=[
        ("A solver with its own validator", "I built the NMIMS Exam Timetable Generator on OR-Tools CP-SAT, with an independent validator that checks every timetable it produces."),
        ("Shipping apps for clients", "At Taiuo Tech I built skin-analysis workflows on Next.js and Expo / React Native and delivered projects for multiple US clients."),
        ("The stack", "Python, TypeScript, React, Next.js, Node.js, FastAPI and PostgreSQL."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the redirect in and the planner under test?",
    cta="Happy to send the vercel.json change first, then build this test set around your real recipe data as a paid trial.",
    assets=["scorer.js"],
    local_js=["grocery.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "mirabelle", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
