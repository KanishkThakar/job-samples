import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="orikata",
    company="Orikata Bio",
    checked="11 Dec 2026",
    title="None of Orikata's three domains opens with www",
    description="A job sample for Orikata Bio / Megure Labs: www hosts that don't resolve, and a workflow test set for Noto that runs in the browser.",
    kicker="Workflow test set for Noto · sample for Orikata Bio",
    h1="<em>www.</em> doesn't work on any of your three domains.",
    lede="orikata.ai, megure.ai and orikata.bio all work. Their www names don't: two have no DNS record at all, and the third still points at the registrar's forwarding service, which fails on HTTPS. "
         "Below that is the test set my email proposed for Noto: research questions with a known-good tool chain, gold answers computed from the data, and a check of an agent's chain and result.",
    finding=dict(
        h2="Two NXDOMAINs and a parked forwarder.",
        body="""<p>All three apex domains are on Cloudflare and answer 200. On 11 Dec 2026, asking 1.1.1.1 and 8.8.8.8 for the www names gave:</p>""",
        heads=["Checked 11 Dec 2026", "DNS", "Opening https://www.…"],
        rows=[
            ["www.orikata.ai", '<span class="pill bad">NXDOMAIN</span>', "site can't be reached"],
            ["www.megure.ai", '<span class="pill bad">NXDOMAIN</span>', "site can't be reached"],
            ["www.orikata.bio", "CNAME → pixie.porkbun.com (registrar forwarding)", '<span class="pill bad">TLS handshake failure</span>; plain http gets a 301 to http://orikata.bio'],
            ["orikata.ai, megure.ai, orikata.bio", "Cloudflare", '<span class="pill good">200</span>'],
        ],
        after="""<p>A link or bookmark to <code>https://www.orikata.bio</code>, and any browser in HTTPS-only mode, gets a TLS error instead of your site; the other two www names don't exist at all.
People add “www.” out of habit, and so do some email signatures and directories. The orikata.bio record looks like the forwarding Porkbun sets up at registration, left in place after the domain moved to Cloudflare.</p>
<pre><span class="c"># reproduce</span>
dig +short www.orikata.ai www.megure.ai          <span class="c"># nothing</span>
dig +short CNAME www.orikata.bio                 <span class="c"># pixie.porkbun.com.</span>
curl -sI https://www.orikata.bio/                <span class="c"># fails: sslv3 alert handshake failure</span></pre>""",
    ),
    fix=dict(
        h2="One proxied record and one redirect rule per zone.",
        body="""<p>In each Cloudflare zone (orikata.ai, megure.ai, orikata.bio):</p>
<pre><span class="c"># DNS: delete the old www CNAME to pixie.porkbun.com (orikata.bio only), then add</span>
Type CNAME   Name www   Target @   Proxy status: Proxied     <span class="c"># Cloudflare issues the certificate</span>

<span class="c"># Rules → Redirect Rules → "www to apex"</span>
When hostname equals "www.megure.ai"     <span class="c"># per zone</span>
Then dynamic redirect, 301:  concat("https://megure.ai", http.request.uri.path)   <span class="c"># keep query string</span></pre>
<p>After that, <code>curl -sI https://www.megure.ai/noto</code> should answer 301 with <code>location: https://megure.ai/noto</code>.</p>""",
    ),
    tool=dict(
        button="Score an agent run",
        h2="Did the agent pick a chain that works, and get the right answer?",
        intro="""<p>Your YC page says someone still has to assemble the data, choose methods and get the tools working together. That makes the chain itself testable.
This test set has five research questions on one small synthetic RNA-seq-style dataset (<span id="ok-data"></span>). Each question has a known-good chain, and the gold answer is <b>computed in your browser</b>
by running that chain: log-CPM normalisation, Welch t-tests with an exact t distribution, Benjamini-Hochberg correction, Spearman correlation, PCA by power iteration.
Two synthetic agent runs were computed the same way with their own chains, one skipping the correction and one testing raw counts. Paste your agent's chain and result to score it.</p>""",
        html='<div id="ok-scorer"></div>',
        js="",
        limits="""The dataset is generated and small, and the tool names are labels rather than calls into Noto. What carries over is the shape: a question, a chain that is known to work, a gold answer computed by that chain,
and three checks (required steps in order, known-bad steps avoided, result reproduced). The real version would use public datasets and the tools Noto actually exposes, run the agent's chain in a sandbox,
and add questions where the right move is to stop and say the data can't answer it.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I like checking a result by rebuilding the pipeline that made it.",
    why=[
        ("A large dataset study", "I co-authored LeafScope, a 54,305-image, 38-class study that tested models on external data as well as internal."),
        ("The stack", "Python with PyTorch, Hugging Face and OpenCV; FastAPI and React when a tool needs an interface."),
        ("Benchmarks with controls", "In Thermal Comfort Forecasting I compared 11 models with chronological evaluation and naive controls."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the www names fixed and Noto under test?",
    cta="Happy to walk through the DNS change first, then build this test set on public datasets and Noto's real tools as a paid trial.",
    assets=["scorer.js"],
    local_js=["workflow.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "orikata", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
