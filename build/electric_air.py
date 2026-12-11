import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="electric-air",
    company="Electric Air",
    checked="11 Dec 2026",
    title="Electric Air's Schedule Service buttons on /repairs go nowhere",
    description="A job sample for Electric Air: dead booking buttons on two service pages, and an install crew scheduler with an independent validator that runs in the browser.",
    kicker="Install crew scheduler · sample for Electric Air",
    h1="On your repairs page, <em>Schedule Service</em> doesn't do anything.",
    lede="Every “Schedule Service” button on electricair.io/repairs links to <code>#booking</code>, and that page has no element with that id, so a click changes the URL and nothing else. "
         "Two buttons on /ac-install have the same problem. The fix is one attribute per page. Below it is the scheduler my email proposed: crews, skills, permits and equipment dates in, a weekly plan out, and a validator that rejects any plan that breaks a rule.",
    finding=dict(
        h2="Anchor links with nothing to land on.",
        body="""<p>On 11 Dec 2026 I clicked each button in a browser and recorded what moved. On <code>/repairs</code> the booking form is on the page twice, inside sections with ids <code>hero</code> and <code>cta</code>,
but the buttons point at <code>#booking</code>. On <code>/ac-install</code>, “Get Started” works because that page does have an element with id <code>booking</code>, which is why this looks like a copy-paste between templates.</p>""",
        heads=["Page", "Button", "Links to", "Target exists?", "On click"],
        rows=[
            ["/repairs", "Schedule Service (4 visible, 16 links in all)", "#booking", '<span class="pill bad">no</span>', "URL changes, page doesn't move"],
            ["/ac-install", "Start My Assessment", "#calculator", '<span class="pill bad">no</span>', "nothing"],
            ["/ac-install", "Why Use This", "#why-assessment", '<span class="pill bad">no</span>', "nothing"],
            ["/ac-install", "Get Started", "#booking", '<span class="pill good">yes</span>', "works"],
        ],
        after="""<pre><span class="c"># reproduce (server HTML)</span>
curl -s https://www.electricair.io/repairs    | grep -c 'href="#booking"'     <span class="c"># 16</span>
curl -s https://www.electricair.io/repairs    | grep -c 'id="booking"'        <span class="c"># 0</span>
curl -s https://www.electricair.io/ac-install | grep -c 'id="calculator"'     <span class="c"># 0</span></pre>""",
    ),
    fix=dict(
        h2="Give the target an id, or point the button at one that exists.",
        body="""<p>The site is Next.js on Vercel. On the repairs page, put the id on the section that holds the booking form, for example the closing call-to-action:</p>
<pre>&lt;section id="cta"&gt;   →   &lt;section id="booking"&gt;      <span class="c">// or change the 16 links to href="#cta"</span></pre>
<p>On /ac-install, either add <code>id="calculator"</code> and <code>id="why-assessment"</code> to the sections those buttons describe, or remove the buttons if the calculator was taken out. A small test that fails when any <code>href="#x"</code> has no matching <code>id="x"</code> on the same page would catch this on the next template change.</p>""",
    ),
    tool=dict(
        button="Build this week's schedule",
        h2="Who installs what, and when, without breaking a rule?",
        intro="""<p>Your launch is about getting heat pumps into homes faster and cheaper, and much of that cost sits in scheduling: the right crew, after the permit, once the equipment is on site.
This is a working miniature: ten jobs, three crews with different skills and days off, permit and delivery dates, multi-day jobs and home zones. A branch-and-bound search schedules as much priority as fits in the week,
then keeps crews in their own zone where it can. A separate validator, sharing no code with the search, re-checks every rule. Edit the plan by hand to see it reject one.</p>""",
        html="""<details style="margin-bottom:12px"><summary>Look at the jobs and crews</summary><div id="ea-jobs" style="margin-top:10px"></div>
<p class="small">Crew A: heat pump, electrical, ductwork (North). Crew B: heat pump, mini-split (South), off Wednesday. Crew C: heat pump, ductwork, mini-split (East), off Friday.</p></details>
<div class="row" style="margin-bottom:10px"><button class="btn" id="ea-solve">Build the schedule</button></div>
<div id="ea-out"></div>
<div class="label" style="margin-top:16px">The plan as data: edit a crew or a day, then validate</div>
<textarea id="ea-ta" spellcheck="false" style="min-height:140px"></textarea>
<div class="row" style="margin-top:10px"><button class="btn ghost" id="ea-check">Validate my edited plan</button></div>""",
        js="",
        limits="""The jobs, crews and dates are invented, and the search is a small branch-and-bound in JavaScript, which is fine for ten jobs and one week. The version in my email uses OR-Tools CP-SAT
for real volumes, adds drive times between addresses, inspection slots, two-crew jobs and customer time windows, and keeps the validator separate so a solver change can never ship a schedule that breaks a rule.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I've built this shape of tool before, for exams.",
    why=[
        ("A CP-SAT scheduler with a validator", "I built the NMIMS Exam Timetable Generator on OR-Tools CP-SAT with a React front end and an independent validator that checks every timetable."),
        ("Operations", "As Head of Operations at Go Shoonya I ran operations control and commercial execution."),
        ("Benchmarks", "I ran an 11-model benchmark in Thermal Comfort Forecasting, which is close to your world: temperature and comfort over time."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the buttons fixed and the scheduler on real jobs?",
    cta="Happy to send the anchor fix first, then build the CP-SAT version against a real week of installs as a paid trial.",
    assets=[],
    local_js=["sched.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "electric-air", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
