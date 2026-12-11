import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="mantis",
    company="Mantis",
    checked="11 Dec 2026",
    title="Mantis's site is live on three addresses; one has the hiring link",
    description="A job sample for Mantis: three hosts serving the home page, and a wearable forecasting benchmark with baselines by horizon that runs in the browser.",
    kicker="Wearable forecasting benchmark · sample for Mantis",
    h1="Your home page is live on <em>three addresses</em>. Only one says you're hiring.",
    lede="mantisbiotech.com, mantisbio.tech and mantisbiotech.pages.dev all serve the Mantis home page with no canonical tag. The two older copies have no “We're hiring” link, and the pages.dev copy still shows an older contact address. "
         "Below that is the benchmark my email proposed: per-person chronological splits, naive and statistical baselines, error by forecast horizon, and a candidate model placed against them.",
    finding=dict(
        h2="Three copies, no canonical, and the careers link on one.",
        body="""<p>I fetched the home page on each host on 11 Dec 2026. All three have the same title, “Mantis — Digital twins of human beings”, and none of them has a <code>rel="canonical"</code> tag,
so a search engine has to pick one on its own. The older two also answer every path with the home page and status 200: <code>/careers.html</code>, <code>/manifesto.pdf</code> and made-up URLs alike.
A careers or manifesto link shared on the old domain lands on a home page with no way to the job posts.</p>""",
        heads=["Checked 11 Dec 2026", "mantisbiotech.com", "mantisbio.tech", "mantisbiotech.pages.dev"],
        rows=[
            ["Home page", "200 (Vercel)", "200 (Cloudflare)", "200 (Cloudflare Pages)"],
            ["“We're hiring” link to careers.html", '<span class="pill good">yes</span>', '<span class="pill bad">no</span>', '<span class="pill bad">no</span>'],
            ["Contact address in the page", "georgia@mantisbiotech.com", "(not in the HTML)", "georgia@mantisbio.tech"],
            ["<code>/careers.html</code>", "the careers page", "home page, 200", "home page, 200"],
            ["<code>/manifesto.pdf</code>", "the PDF (157 KB)", "home page, 200", "home page, 200"],
            ["A made-up URL", '<span class="pill good">404</span>', "home page, 200", "home page, 200"],
            ["Canonical tag", "none", "none", "none"],
            ["robots.txt / sitemap.xml", "404 / 404", "Cloudflare's AI-bot rules / home page", "home page / home page"],
        ],
        after='<pre><span class="c"># reproduce: same title on all three, careers link only on one</span>\nfor h in mantisbiotech.com mantisbio.tech mantisbiotech.pages.dev; do\n  echo "$h $(curl -s https://$h/ | grep -c careers.html)"; done</pre>',
    ),
    fix=dict(
        h2="Send the old hosts to mantisbiotech.com and mark it canonical.",
        body="""<p>Three small changes, about ten minutes in total:</p>
<pre><span class="c"># 1. Cloudflare dashboard, zone mantisbio.tech: Rules → Redirect Rules</span>
<span class="c">#    When hostname equals "mantisbio.tech" (and www): dynamic redirect, 301</span>
concat("https://mantisbiotech.com", http.request.uri.path)

<span class="c"># 2. The Cloudflare Pages project behind mantisbiotech.pages.dev: redeploy it with</span>
<span class="c">#    one file, _redirects, holding this single rule (or delete the old project)</span>
/*  https://mantisbiotech.com/:splat  301

<span class="c">&lt;!-- 3. In the &lt;head&gt; of each page on mantisbiotech.com --&gt;</span>
&lt;link rel="canonical" href="https://mantisbiotech.com/"&gt;   <span class="c">&lt;!-- careers.html: its own URL --&gt;</span></pre>
<p>A <code>robots.txt</code> with a <code>Sitemap:</code> line and a two-URL sitemap on mantisbiotech.com would finish it. After that, <code>curl -sI https://mantisbio.tech/careers.html</code> should answer 301 to the careers page.</p>""",
    ),
    tool=dict(
        button="Run the forecasting benchmark",
        h2="Does the new model beat the simple baselines at every horizon?",
        intro="""<p>Your page says Mantis forecasts people “to the horizon where a decision still has to be made”. A forecast only earns trust if it beats simple controls at that horizon.
This benchmark generates ten synthetic people (150 days of resting heart rate or sleep, with weekly rhythm, slow drift, noise and sometimes a short illness), trains on each person's first 110 days only,
and scores rolling forecasts 1 to 14 days ahead on the rest. Four baselines are fixed. The candidate is a seasonal exponential-smoothing model whose two settings you can move to see where it stops beating them.</p>""",
        html="""<div class="row"><label class="small" style="min-width:220px">Signal <select id="mt-target"><option value="rhr">Resting heart rate (bpm)</option><option value="sleep">Sleep duration (hours)</option></select></label>
<label class="small" style="flex:1;min-width:200px">Level smoothing α = <b id="mt-av"></b><input id="mt-alpha" type="range" min="0.02" max="0.95" step="0.01" value="0.25" style="width:100%"></label>
<label class="small" style="flex:1;min-width:200px">Weekday smoothing γ = <b id="mt-gv"></b><input id="mt-gamma" type="range" min="0" max="0.9" step="0.01" value="0.10" style="width:100%"></label></div>
<div id="mt-out"></div>""",
        js="",
        limits="""The data is generated, not real, and the candidate is a small statistical model, not a digital twin. What carries over is the harness: per-person time splits with no peeking,
fixed controls, error reported per horizon and per person, and a skill score against the best control rather than the weakest. The real version would run on a public wearable dataset
(PMData, a published Fitbit dataset, is one candidate), add calibration of prediction intervals, and take any model as a function from history to forecasts.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. My own forecasting work taught me to put naive controls next to every model.",
    why=[
        ("A forecasting benchmark I ran", "In Thermal Comfort Forecasting I compared 11 models (recurrent networks, attention and Transformer hybrids, statistical models and naive controls) with chronological evaluation."),
        ("Testing on data the model hasn't seen", "I co-authored LeafScope: 99.41% accuracy on internal data, 17.51% on external images. That gap is why this benchmark splits by time and reports per person."),
        ("The stack", "Python, PyTorch, TensorFlow / Keras, Hugging Face and SQL; FastAPI and React when results need a front end."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the redirects done and the benchmark on real data?",
    cta="Happy to send the redirect and canonical changes first, then build this benchmark on a public wearable dataset as a paid trial.",
    assets=[],
    local_js=["forecast.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "mantis", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
