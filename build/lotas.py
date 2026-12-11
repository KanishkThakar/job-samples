import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="lotas",
    company="Lotas",
    checked="11 Dec 2026",
    title="lotas.ai is a contact card, and every path redirects to it",
    description="A job sample for Lotas: what visitors and search engines see on lotas.ai, and a data analysis benchmark that runs in the browser.",
    kicker="Data analysis benchmark · sample for Lotas",
    h1="Someone clicking through from your launch finds a <em>contact card</em>, not the IDE.",
    lede="Every path on www.lotas.ai, including <code>/download</code>, <code>/docs</code> and <code>/pricing</code>, answers with a temporary redirect to a page titled “Contact Us - Lotas AI”. "
         "That may be deliberate while the site is rebuilt, so I'll keep this short. Below it is the benchmark my email proposed: analysis tasks on small datasets, the correct answer and conclusion for each, and a script that scores assistant releases.",
    finding=dict(
        h2="One page, and nothing on it says what Lotas does.",
        body="""<p>On 11 Dec 2026 the home page's title was “Contact Us - Lotas AI”, its description “Get in touch with the Lotas team.”, and its content three email addresses.
Your YC launch and company page both link to www.lotas.ai, so that is what a reader who wants to try “Cursor for Data Science” lands on. Any other path, real or made up, answers <b>307</b> to the home page.</p>""",
        heads=["Checked 11 Dec 2026", "Result"],
        rows=[
            ["<code>https://www.lotas.ai/</code>", "200 · title “Contact Us - Lotas AI” · description “Get in touch with the Lotas team.”"],
            ["<code>/download</code>, <code>/docs</code>, <code>/pricing</code>, <code>/blog</code>", "307 → https://www.lotas.ai/"],
            ["A made-up path", "307 → https://www.lotas.ai/ (no 404)"],
            ["Linked from", "YC launch “Cursor for Data Science” and the YC company page"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -sI https://www.lotas.ai/download | grep -i -E "^(HTTP|location)"     <span class="c"># 307, location: https://www.lotas.ai/</span></pre>',
    ),
    fix=dict(
        h2="Even a holding page can say what the product is.",
        body="""<p>If the contact page is intentional for now, two lines would still tell visitors and search results what Lotas is:</p>
<pre>&lt;title&gt;Lotas: an AI IDE for data science in R and Python&lt;/title&gt;
&lt;meta name="description" content="Lotas reads and writes code, runs analyses and interprets
  output across R and Python. Contact the founders for access."&gt;</pre>
<p>and unknown paths could return 404 instead of a temporary redirect, so search engines don't keep old URLs alive as duplicates of the home page.</p>""",
    ),
    tool=dict(
        button="Score an assistant release",
        h2="Are the analyses right, and are the conclusions right?",
        intro="""<p>Your launch says the Lotas IDE can run analyses and interpret textual or visual output across R and Python. Data scientists will trust it when both the numbers and the reading of them are right.
This miniature has small seeded datasets (shown below) and six tasks: a join that must keep unmatched rows, a median, a regression slope, a time-split forecast error, reading a scatter plot,
and an A/B result where the overall number points the wrong way (Simpson's paradox). The gold answers are computed in your browser from the same data. Paste an assistant's answers to score them.</p>""",
        html="""<details style="margin-bottom:12px"><summary>Look at the datasets</summary><div id="lt-data" style="margin-top:10px"></div></details>
<div id="lt-scorer"></div>""",
        js="",
        limits="""The data is generated and small, and the assistant answers are synthetic. The real benchmark would give each task to the assistant inside Lotas in both R and Python, check the code it runs
as well as the final answer, include plots it has to read from images, and grade written conclusions with a rubric reviewed by a person.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. Evaluation mistakes are the ones I look for first.",
    why=[
        ("A benchmark with honest splits", "In Thermal Comfort Forecasting I ran an 11-model benchmark with chronological evaluation."),
        ("Testing on data the model hasn't seen", "I co-authored LeafScope, which tested image classifiers on external data (99.41% internal, 17.51% external)."),
        ("The stack", "Python, SQL, PyTorch, TensorFlow / Keras and Hugging Face; React and FastAPI for tools around them."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want this benchmark run against the IDE?",
    cta="Happy to build the R and Python version of this benchmark as a paid trial.",
    assets=["scorer.js"],
    local_js=["bench.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "lotas", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
