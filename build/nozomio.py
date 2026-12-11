import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="nozomio",
    company="Nozomio",
    checked="11 Dec 2026",
    title="Nozomio's link previews point at an image that 404s",
    description="A job sample for Nozomio Labs (Nia): a broken share image and canonical, and an external docs retrieval eval that runs in the browser.",
    kicker="External docs retrieval eval · sample for Nozomio (Nia)",
    h1="Every share of nozomio.com asks for a <em>large image that isn't there</em>.",
    lede="The page declares a 1200×630 <code>og:image</code> and <code>twitter:image</code> at <code>nozomio.com/og-image.png</code>. That URL redirects to www and returns 404, so X, Slack and LinkedIn previews render without it. "
         "Below that is the eval my email proposed: questions about library APIs that changed, the current doc passage for each, a retrieval baseline that runs here, and a check on the code an agent writes.",
    finding=dict(
        h2="The image, and the canonical, point at a URL that redirects.",
        body="""<p>On 11 Dec 2026 the home page's <code>&lt;head&gt;</code> had <code>twitter:card</code> set to <code>summary_large_image</code> and both image tags set to <code>https://nozomio.com/og-image.png</code>.
Requesting it gives a 308 to <code>https://www.nozomio.com/og-image.png</code>, which is a 404 HTML page. Some preview crawlers follow the redirect and get the 404; either way there is no image to show.</p>
<p>The canonical tag has the same shape: it says <code>https://nozomio.com</code>, but that address answers 308 to <code>https://www.nozomio.com/</code>. A canonical should name the URL that answers 200, or search engines treat it as a weak hint.</p>""",
        heads=["Checked 11 Dec 2026", "Value in the page", "What it returns"],
        rows=[
            ["<code>og:image</code> / <code>twitter:image</code>", "https://nozomio.com/og-image.png", "308 → www, then <span class=\"pill bad\">404</span>"],
            ["<code>twitter:card</code>", "summary_large_image", "needs that image"],
            ["Canonical", "https://nozomio.com", "308 → https://www.nozomio.com/"],
            ["Home page", "https://www.nozomio.com/", "200"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -sI https://nozomio.com/og-image.png | head -1        <span class="c"># HTTP/2 308</span>\ncurl -sI https://www.nozomio.com/og-image.png | head -1    <span class="c"># HTTP/2 404</span></pre>',
    ),
    fix=dict(
        h2="Ship the image, and use one host everywhere.",
        body="""<p>The site is Next.js on Vercel. Two small changes in the root layout fix both:</p>
<pre><span class="c">// app/layout.tsx</span>
export const metadata = {
  metadataBase: new URL("https://www.nozomio.com"),   <span class="c">// the host that answers 200</span>
  openGraph: { images: ["/og-image.png"] },            <span class="c">// becomes https://www.nozomio.com/og-image.png</span>
  twitter: { card: "summary_large_image", images: ["/og-image.png"] },
};

<span class="c">// app/page.tsx: the canonical belongs to the page, not the layout</span>
export const metadata = { alternates: { canonical: "/" } };</pre>
<p>and put a 1200×630 <code>og-image.png</code> in <code>public/</code> (or add <code>app/opengraph-image.png</code>, which Next.js serves and wires up for you).
If the canonical should stay on the apex, flip the Vercel domain redirect instead so <code>nozomio.com</code> serves and <code>www</code> redirects. Then
<code>curl -sI https://www.nozomio.com/og-image.png</code> should say 200 and <code>content-type: image/png</code>.</p>""",
    ),
    tool=dict(
        button="Score a retrieval release",
        h2="Does the agent read the docs for the version it is writing?",
        intro="""<p>Your launch says coding agents fail at external context. The sharpest case is an API that changed after the model's training data: the old docs are everywhere, the new page is one passage.
This eval has nine such questions (pandas 2, Pydantic 2, NumPy 2, openai-python 1.x, SQLAlchemy 2, React 19, Next.js 15, Python 3.12), a corpus with the current passage and an old-version distractor for each,
and two checks per answer: did the right passage come first, and does the code use the current API. Two BM25 baselines run here in your browser; the third release is a synthetic agent. Paste your own as JSON.</p>""",
        html="""<details style="margin-bottom:12px"><summary>Look at the passage corpus (18 passages)</summary><div id="nz-corpus" style="margin-top:10px"></div></details>
<div class="tabs" id="nz-tabs"></div>
<div class="label">Release being scored: retrieved passage ids in order, and the code written</div>
<textarea id="nz-ta" spellcheck="false"></textarea>
<div class="row" style="margin-top:10px"><button class="btn" id="nz-go">Score this release</button></div>
<div id="nz-out"></div>""",
        js="",
        limits="""The passages are my short paraphrases of public changelogs, not the libraries' own docs, and the code check is a pattern match, not execution. Nine questions show the method, not a result.
The real version would pin each library version in a sandbox, run every snippet with a small test, pull passages from the live docs Nia indexes, and add questions as libraries ship breaking changes.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I build agents and I check what they retrieve.",
    why=[
        ("Retrieval and agents", "I completed a RAG Systems and Agentic Workflows course (Board Infinity, 2026) and built Human Graph, a local agent on Ollama and Playwright."),
        ("Both languages in this eval", "I work in Python and TypeScript, with FastAPI, React, Next.js and Node.js."),
        ("Benchmarks with baselines", "In Thermal Comfort Forecasting I compared 11 models against naive controls, the same idea as putting BM25 next to an agent."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the preview image fixed and the eval run for real?",
    cta="Happy to send the metadata change first, then build the sandboxed version of this eval as a paid trial.",
    assets=[],
    local_js=["docs_eval.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "nozomio", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
