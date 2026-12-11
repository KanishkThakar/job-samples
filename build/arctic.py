import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

BROKEN = [
    ("connecticut", "Connecticut Medical Examining Board", "portal.ct.gov/DPH/Practitioner-Licensing--Investigations/DPH-Practitioner-Licensing/Medical-Examining-Board", "404"),
    ("district-of-columbia", "DC Medicaid", "dhcf.dc.gov/service/provider-information", "404"),
    ("georgia", "Georgia Composite Medical Board", "gcmb.georgia.gov", "NXDOMAIN"),
    ("idaho", "Idaho Medicaid", "healthandwelfare.idaho.gov/providers/medicaid", "404"),
    ("illinois", "Illinois IDFPR, Medical", "idfpr.illinois.gov/profs/med.asp", "404"),
    ("iowa", "Iowa Medicaid", "medicaid.iowa.gov/providers/provider-information", "no address record"),
    ("maine", "Maine Medicaid (MaineCare)", "www.maine.gov/dhhs/ofi/programs-services/medicaid", "404"),
    ("north-carolina", "NC Medicaid", "www.ncdhhs.gov/divisions/health-benefits/nc-medicaid-direct/providers", "404"),
    ("oregon", "Oregon Health Plan", "www.oregon.gov/oha/HSD/OHP/Pages/Provider-Enrollment.aspx", "404"),
    ("south-dakota", "South Dakota Board of Medical and Osteopathic Examiners", "doh.sd.gov/boards/medicine", "404"),
    ("tennessee", "Tennessee Board of Medical Examiners", "www.tn.gov/health/health-program-areas/health-professional-boards/bme-board.html", "404"),
    ("texas", "Texas Medicaid", "www.tmhp.com/programs/medicaid", "404"),
    ("utah", "Utah Medicaid", "medicaid.utah.gov/provider-information/", "404"),
    ("washington", "Washington Apple Health", "www.hca.wa.gov/billers-providers-partners/apple-health-medicaid-providers", "404"),
    ("west-virginia", "West Virginia Medicaid", "dhhr.wv.gov/bms/provider/Pages/default.aspx", "404"),
    ("wyoming", "Wyoming Board of Medicine", "wyomingboard.state.wy.us", "NXDOMAIN"),
]
rows = [[f"<a href=\"https://arctic.health/credentialing/{s}\">/credentialing/{s}</a>", t, f"<code style=\"word-break:break-all\">{u}</code>", f'<span class="pill bad">{r}</span>'] for s, t, u, r in BROKEN]

S = dict(
    slug="arctic-health",
    company="Arctic Health",
    checked="11 Dec 2026",
    title="16 of Arctic Health's state credentialing guides link to dead government pages",
    description="A job sample for Arctic Health: dead state board and Medicaid links in the credentialing guides, and a payer portal regression suite that runs in the browser.",
    kicker="Payer portal test suite · sample for Arctic Health",
    h1="Sixteen of your state guides send providers to a <em>dead government page</em>.",
    lede="Your 51 state credentialing guides have 103 outbound links to medical boards and Medicaid programs. At least 16 are dead: 13 return 404 and 3 point at hosts that don't resolve. "
         "State sites move pages often, so this needs a scheduled check, which I wrote. Below that is the suite my email proposed: a payer form that changes between versions, two filling agents, and a field-by-field check against the source record.",
    finding=dict(
        h2="One dead link in each of these 16 guides.",
        body="""<p>On 11 Dec 2026 I collected every outbound link on <code>arctic.health/credentialing/&lt;state&gt;</code> for all 51 guides and checked each one three ways (Python, curl and Node, all with a normal browser user agent),
plus DNS on two public resolvers. I list a link only if every check agreed it is gone. 39 more links could not be checked automatically (timeouts, TLS errors or bot protection answering 403), so the true number may be higher.</p>""",
        heads=["Guide", "Link text", "Target", "Result"],
        rows=rows,
        after='<pre><span class="c"># reproduce two of them</span>\ncurl -sL -o /dev/null -w "%{http_code}\\n" https://www.tmhp.com/programs/medicaid      <span class="c"># 404</span>\ndig +short gcmb.georgia.gov                                                        <span class="c"># nothing (NXDOMAIN)</span></pre>',
    ),
    fix=dict(
        h2="Replace the sixteen links, then check them every week.",
        body="""<p>The boards and Medicaid programs behind these links still exist; their pages most likely moved when the agencies reorganised their sites. So each fix is finding the current page and changing one line in the guide.
I'd rather not guess sixteen replacement URLs here; that is a short task to do carefully with the state sites open.</p>
<p>To keep it from drifting again, <code>fix/check-guide-links.mjs</code> (Node 18+, no dependencies) crawls the guide index, checks DNS and status for every outbound link, and lists anything that is gone, separating real failures from links it couldn't check.
Run weekly in CI, it opens an issue before a provider finds the dead link.</p>
<pre>node check-guide-links.mjs https://arctic.health/credentialing/
<span class="c"># 51 guide pages, 103 outbound links</span>
<span class="c"># BROKEN 404  https://www.tmhp.com/programs/medicaid  (on: texas)</span>
<span class="c"># ...</span></pre>""",
    ),
    tool=dict(
        button="Run the portal suite",
        h2="What changes when the payer updates its form?",
        intro="""<p>Your launch says your browser agents learn to navigate payer portals. Portals change on their own schedule, and the dangerous change is the one that still lets the form submit.
This miniature has one fake payer's enrollment form in two versions. December renames two fields, adds a required CAQH ID, switches the date format, renames two specialty options, accepts PDF only, and now defaults “accepting new patients” to yes.
Two agents fill it for three synthetic providers, and every submission is read back and compared with the source record, field by field and upload by upload.</p>""",
        html="""<div class="grid2"><div><div class="row" style="margin-bottom:8px"><label class="small">Form version <select id="ar-ver" style="width:auto"><option>Oct 2026</option><option>Dec 2026</option></select></label></div><div id="ar-form"></div></div>
<div><div class="label">Source records</div><div id="ar-providers"></div></div></div>
<div class="row" style="margin-top:16px"><button class="btn" id="ar-go">Run all 12 submissions</button></div>
<div id="ar-out"></div>""",
        js="",
        limits="""The payer, form and providers are invented, and the agents are short scripts, not Arctic's. The real version would be Playwright replicas of the payer flows you file most often,
kept up to date from recorded sessions, with these same read-back checks run on every agent release, and an alert when a live portal's form no longer matches its replica.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I build browser agents and I check what they actually submit.",
    why=[
        ("Browser agents with approvals", "I built Human Graph, an agent that runs browser workflows in Playwright with action-bound approvals."),
        ("Evidence for review", "My NyayaLens pipelines keep evidence for human review, so a person can see why a value was filled."),
        ("Client delivery", "At Taiuo Tech I delivered projects for multiple US clients, on FastAPI and Next.js with response validation."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the links fixed and the portals under test?",
    cta="Happy to research and fix the sixteen links first, then build Playwright replicas of your busiest payer flows as a paid trial.",
    css=".pform{border:1px solid #cfd8e3;border-radius:10px;background:#fbfdff;padding:12px}.pform .ph{font-weight:700;color:#24507a;margin-bottom:8px}.pform label{display:grid;grid-template-columns:200px 1fr;gap:8px;align-items:center;margin:6px 0;font-size:14px}.pform input[type=checkbox]{width:auto}",
    assets=[],
    local_js=["portal.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "arctic-health", "index.html")
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
