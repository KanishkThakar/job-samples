import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="anto",
    company="Anto",
    checked="11 Dec 2026",
    title="Anto: one dead link, and a benchmark across cohorts",
    description="A job sample for Anto Biosciences: a small broken link on anto.bio, an external cohort benchmark and a drug-microbe evidence checker that run in the browser.",
    kicker="External cohort benchmark · sample for Anto",
    h1="A model that is strong inside one study can be <em>weak on the next</em>.",
    lede="Your page says microbiome data is about 99% noise. This page shows how much a single-study score can overstate, on synthetic cohorts with batch effects, and checks predictions against a small source-linked evidence table. "
         "First, a small thing I noticed on anto.bio: the website icon on Arvid's team card points to a domain that does not exist.",
    finding=dict(
        h2="Arvid's website icon links to arvidgollwitzr.com.",
        body="""<p>On the team section of anto.bio, Arvid's card has three icons. LinkedIn and X go to <code>arvid-gollwitzer</code> and <code>arvidgollwitzer</code>.
The third, the website icon, links to <code>https://arvidgollwitzr.com/</code>, missing the “e”. On 11 Dec 2026 that name returned NXDOMAIN, and so did the correctly spelled <code>arvidgollwitzer.com</code>,
so the icon opens an error page whichever spelling was meant. It is small, but it sits on the founder card that researchers and candidates click first.</p>""",
        heads=["Checked 11 Dec 2026", "Link on Arvid's card", "Result"],
        rows=[
            ["LinkedIn icon", "linkedin.com/in/arvid-gollwitzer", "spelled with the e"],
            ["X icon", "x.com/arvidgollwitzer", "spelled with the e"],
            ["Website icon", "arvidgollwitzr.com", '<span class="pill bad">NXDOMAIN</span>'],
            ["(correct spelling)", "arvidgollwitzer.com", "NXDOMAIN too"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -s https://anto.bio/ | grep -o \'https://arvidgollwitz[a-z]*.com/\'\ndig +short arvidgollwitzr.com; dig +short arvidgollwitzer.com     <span class="c"># both empty</span></pre>',
    ),
    fix=dict(
        h2="Point the icon at a page that exists, or remove it.",
        body="""<p>In Webflow, open the team section, select Arvid's website icon and change its link, for example to a Google Scholar or Broad Institute profile, or hide the icon until a personal site is live.
A quick link check before each publish catches this class of typo: the <a href="https://github.com/KanishkThakar/job-samples/tree/main/incidentfox/fix">host checker I wrote for another sample</a> resolves every linked domain and flags the ones that do not exist.</p>""",
    ),
    tool=dict(
        button="Run the cohort benchmark",
        h2="How much does a single-study score overstate?",
        intro="""<p>Five synthetic studies from five countries, 40 taxa each, CLR-transformed. Three taxa carry a weak case/control signal shared by every study. Each study also has three taxa that differ
between cases and controls only there, standing in for diet, medication or sequencing confounders, and in Study 1 the cases were sequenced on a different run. A regularised logistic regression is scored two ways:
by cross-validation inside each study, and by training on the other four and testing on the held-out one. Move the shared signal, or turn on per-study standardisation: it removes batch shifts,
but it can't remove a signal that only exists in one study, which is why the external split has to be in the benchmark.</p>""",
        html="""<div class="row"><label class="small" style="flex:1;min-width:240px">Shared signal strength = <b id="an-sv">1.00</b><input id="an-s" type="range" min="0.4" max="1.6" step="0.05" value="1.0" style="width:100%"></label>
<label class="small"><input id="an-c" type="checkbox"> Standardise each taxon within each study first</label></div>
<div id="an-out"></div>
<h3 style="margin-top:28px">Predictions against a source-linked evidence table</h3>
<p class="small">For the second idea (a drug and microbe evidence table): each row names the paper it comes from, and model predictions are checked against it. Disagreements and predictions with no source row are listed for review rather than counted as wrong.
The three rows are well-known published results, cited by first author, journal and year; the real table would also carry the page or figure for each row.</p>
<textarea id="an-pred" spellcheck="false" style="min-height:110px"></textarea>
<div class="row" style="margin:10px 0"><button class="btn small" id="an-chk">Check predictions</button></div>
<div id="an-ev"></div>""",
        js="",
        limits="""The cohorts are generated, not real, and the model is a plain logistic regression, so the numbers show the shape of the problem, not Anto's models. The real benchmark would use public
microbiome studies with their own metadata (country, sequencing platform, extraction kit), split by study, and report the gap for every model version. The evidence table here has three rows to show the checker; the real one would be built
row by row from papers, with the page cited.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I learned the internal-versus-external gap the hard way, in my own research.",
    why=[
        ("A study about exactly this gap", "I co-authored LeafScope: 54,305 images, 38 classes, image classifiers at 99.41% on internal data and 17.51% on external images, with a study of domain shift and calibration."),
        ("Source-linked evidence", "My research draft, When Earnings Adjustments Expire, holds 1,100 source-linked evidence entries across five issuers, with reproducible analysis."),
        ("Benchmarks with controls", "In Thermal Comfort Forecasting I compared 11 models with chronological evaluation and naive controls."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want this on real cohorts?",
    cta="Happy to build the leave-one-study-out benchmark on public microbiome studies, or start the source-linked evidence table, as a paid trial.",
    assets=[],
    local_js=["cohorts.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "anto", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
