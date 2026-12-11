import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

EP = "k3604p7013.execute-api.us-east-1.amazonaws.com/dev/collect-data"
S = dict(
    slug="a1base",
    company="A1Base",
    checked="11 Dec 2026",
    title="Every A1Base page loads a script from a dev endpoint that returns 404",
    description="A job sample for A1Base: a script tag pointing at a dev API stage, group-coordination scenarios for A1Framework and an answer check for StudyArena, running in the browser.",
    kicker="A1Framework scenarios and a StudyArena answer check · sample for A1Base",
    h1="Every page on a1base.com loads a script from a <em>dev</em> endpoint that answers 404.",
    lede="The <code>&lt;head&gt;</code> of the site includes <code>&lt;script async src=\"https://…/dev/collect-data?userId=…\"&gt;</code> on an AWS API Gateway <code>dev</code> stage. That URL returns 404, so whatever it was meant to collect isn't being collected. "
         "Below that are the two things my emails proposed: group-coordination scenarios with a checker that names the broken constraint, and an answer check for StudyArena.",
    finding=dict(
        h2="A script tag in the layout, pointing at a route that doesn't exist.",
        body=f"""<p>On 11 Dec 2026 the server HTML of <code>a1base.com/</code> and <code>a1base.com/about</code> both contained, in <code>&lt;head&gt;</code>:</p>
<pre>&lt;script async src="https://{EP}?userId=67b41da7bcc196feb13c1557"&gt;&lt;/script&gt;</pre>
<p>It is in the root layout (it also appears in the serialized React tree), so it is on every page. Requesting that URL twice returned <b>404</b> with <code>{{"message":"Not Found","path":"/collect-data?userId=…"}}</code> and API Gateway request ids, so the gateway is up but the route is gone.
The stage name <code>dev</code> suggests it was meant to be swapped for a production URL. I don't know what the script does, so I'm not guessing at its purpose, only that it never loads.</p>""",
        heads=["Checked 11 Dec 2026", "Result"],
        rows=[
            ["Script tag in <code>&lt;head&gt;</code> on / and /about", "yes, same URL on both"],
            [f"<code>{EP}</code>", '<span class="pill bad">404</span> <code>{"message":"Not Found"}</code>'],
            ["API stage in the URL", "<code>dev</code>"],
        ],
        after=f'<pre><span class="c"># reproduce</span>\ncurl -s https://a1base.com/ | grep -o \'execute-api[^"]*\'\ncurl -s -o /dev/null -w "%{{http_code}}\\n" "https://{EP}?userId=67b41da7bcc196feb13c1557"     <span class="c"># 404</span></pre>',
    ),
    fix=dict(
        h2="Point it at the live stage, or remove it.",
        body="""<p>In the root layout (likely <code>app/layout.tsx</code>, since the tag shows up in the serialized React tree), either change the <code>src</code> to the production stage of that API, or delete the tag if the collector was retired.
If it should stay, loading it with <code>next/script</code> and <code>strategy="afterInteractive"</code> keeps it out of the critical path, and an environment variable for the base URL stops a dev stage from shipping again:</p>
<pre>import Script from "next/script";
&lt;Script src={`${process.env.NEXT_PUBLIC_COLLECT_URL}/collect-data?userId=…`} strategy="afterInteractive" /&gt;</pre>""",
    ),
    tool=dict(
        button="Check the agent runs",
        h2="Did the plan work for everyone, including the person who changed their mind?",
        intro="""<p>Your site describes A1Framework as evaluation for agents across consumer flows. Group plans fail quietly: one person's constraint is dropped and the plan still looks done.
These five group chats (3 to 8 people) have conflicting days, budgets, a dietary need, a location limit and late changes. A small solver applies the later messages and finds the correct end state,
including “no plan, ask these two people” when nothing fits. The checker scores any run and names the person and constraint it broke.</p>""",
        html="""<div id="g-scen"></div>
<div class="tabs" id="g-tabs" style="margin-top:12px"></div>
<div class="label">Agent's chosen option per scenario (edit, or paste your own; "none" means no plan)</div>
<textarea id="g-ta" spellcheck="false" style="min-height:60px"></textarea>
<div class="row" style="margin-top:10px"><button class="btn" id="g-go">Check this run</button></div>
<div id="g-out"></div>
<h3 style="margin-top:30px">StudyArena: is the top-voted answer right?</h3>
<p class="small">Votes show which answer students liked. This check compares each top-voted answer with a reference solution: numbers within tolerance, and expressions by evaluating both at several points, so <code>1+x</code> and <code>x+1</code> both count. Edit any answer to try it. <b id="s-sum"></b></p>
<div id="s-qs"></div>""",
        js="",
        limits="""The chats, venues and answers are invented. The solver handles days, budgets, one dietary flag and a location zone; real group chats need parsing of free text, which is where agents also fail, and the scenario pack would include that.
The answer check evaluates simple expressions only (no symbolic algebra) and treats Python questions by their printed output; the real set would have worked solutions and a marking rubric written per question.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student at NMIMS in Mumbai and co-founder/CFO of Soul Yatri. I like checkers that are separate from the thing they check.",
    why=[
        ("A scheduler with its own validator", "I built the NMIMS Exam Timetable Generator on OR-Tools CP-SAT with an independent validator for cohort conflicts."),
        ("Agents with receipts", "I built Human Graph, an agent with action-bound approvals and artifact receipts."),
        ("Students", "I led counselling drives for about 500 NMIMS students, and I'm a student myself."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want either of these built properly?",
    cta="Happy to fix the script tag first, then build the scenario pack for A1Framework or the graded question set for StudyArena as a paid trial.",
    assets=[],
    local_js=["a1.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "a1base", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
