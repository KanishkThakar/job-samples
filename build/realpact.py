import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="realpact",
    company="RealPact",
    checked="11 Dec 2026",
    title="https://www.realpact.ai never answers",
    description="A job sample for RealPact: a www address that hangs on HTTPS, and a contract fill test set with deadline rules that runs in the browser.",
    kicker="Contract fill test set · sample for RealPact",
    h1="<em>https://www.realpact.ai</em> hangs until the browser gives up.",
    lede="The www name points at Namecheap's URL-forwarding server, which only listens on plain HTTP. Over HTTPS the connection is never answered, so a link or bookmark with www times out. "
         "Below that is the test set my email proposed: deals with property records, the correctly filled contract fields and deadlines, and a script that scores every release per field and flags date errors.",
    finding=dict(
        h2="Port 80 forwards. Port 443 is closed.",
        body="""<p>On 11 Dec 2026, <code>realpact.ai</code> answered 200 from Google's hosting. <code>www.realpact.ai</code> resolves to <code>192.64.119.249</code>, an address in Namecheap's network used for its URL-redirect records.
Plain HTTP there returns a 301 to <code>https://realpact.ai/</code>, so <code>http://www.realpact.ai</code> works. HTTPS does not: port 443 does not accept connections, and my request got no answer in 40 seconds.</p>""",
        heads=["Checked 11 Dec 2026", "Result"],
        rows=[
            ["<code>https://realpact.ai/</code>", '<span class="pill good">200</span> (Google hosting)'],
            ["<code>www.realpact.ai</code> DNS", "A 192.64.119.249 (Namecheap)"],
            ["<code>http://www.realpact.ai/</code>", "301 → https://realpact.ai/"],
            ["<code>https://www.realpact.ai/</code>", '<span class="pill bad">no answer</span>: port 443 closed, nothing after 40 s'],
            ["DNS for realpact.ai", "Namecheap BasicDNS (registrar-servers.com)"],
        ],
        after='<pre><span class="c"># reproduce</span>\ncurl -sI http://www.realpact.ai/ | head -2          <span class="c"># 301, location: https://realpact.ai/</span>\ncurl -sI -m 20 https://www.realpact.ai/             <span class="c"># times out</span>\nnc -z -w 10 192.64.119.249 443 || echo closed</pre>',
    ),
    fix=dict(
        h2="Let the host that has a certificate answer for www.",
        body="""<p>Namecheap's redirect record can't serve HTTPS for your name. The apex looks like Firebase Hosting (199.36.158.100 is the address Firebase gives custom domains), which can issue a certificate for www and redirect it:</p>
<pre><span class="c"># 1. Firebase console → Hosting → Add custom domain</span>
www.realpact.ai      → "Redirect to an existing website": realpact.ai

<span class="c"># 2. Namecheap → Advanced DNS for realpact.ai</span>
delete:  URL Redirect Record   www
add:     the record Firebase shows for www (an A or CNAME record)</pre>
<p>After the certificate is issued, <code>curl -sI https://www.realpact.ai/</code> should answer 301 with <code>location: https://realpact.ai/</code>.</p>""",
    ),
    tool=dict(
        button="Score a filler release",
        h2="Is every field from the right record, and every deadline on the right day?",
        intro="""<p>Your YC page says RealPact agents find deeds, tax records, permits, parcel data and MLS information, then fill contracts. Two mistakes are expensive: a field taken from the wrong record, and a deadline counted wrong.
This test set writes its counting rules down: the day after acceptance is day 1, a deadline on a weekend or US federal holiday moves to the next business day, and earnest money is due in 3 business days.
Those are this test set's rules, not any state's law; a real one would follow each contract form. First, the rules as a calculator:</p>""",
        html="""<div class="row"><label class="small">Accepted on <input id="rp-acc" type="date" value="2026-11-16" style="width:auto"></label><label class="small">Days <input id="rp-n" type="number" value="10" min="1" max="120" style="width:90px"></label></div>
<div id="rp-calc" class="card" style="margin:10px 0 22px"></div>
<h3>The test set: 6 deals, two filler releases</h3>
<p class="small">The expected fields come from the tax record and deed (not the MLS copy) and from the rules above. One release reads the MLS and counts the acceptance day; the other forgets holidays and drops a second owner.</p>
<div id="rp-scorer"></div>""",
        js="",
        limits="""The deals, parcels and owners are invented, and the counting rules are simplified and stated rather than taken from a real state form. The real version would encode the rules of the contract forms you fill
(for example, whether a form counts calendar or business days, and which holidays apply), use public records for sample properties, and score every release field by field.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I like rules that are written down and checked by a second program.",
    why=[
        ("A solver with its own validator", "I built the NMIMS Exam Timetable Generator on OR-Tools CP-SAT with an independent validator that checks every timetable."),
        ("Deterministic checks on documents", "My NyayaLens pipelines (PaddleOCR, Tesseract, OpenCV, FastAPI) use deterministic checks and keep evidence for review."),
        ("Finance and contracts", "As co-founder/CFO of Soul Yatri I handle finance, operations and partnerships."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want www fixed and the filler under test?",
    cta="Happy to walk through the DNS change first, then build this test set around the contract forms you fill most as a paid trial.",
    assets=["scorer.js"],
    local_js=["contract.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "realpact", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
