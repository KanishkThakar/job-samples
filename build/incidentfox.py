import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

ELB = "k8s-incident-incident-28d18bbdf3-b4915bd9fff14e19.elb.us-west-2.amazonaws.com"
S = dict(
    slug="incidentfox",
    company="IncidentFox",
    checked="11 Dec 2026",
    title="IncidentFox's Install button points at a load balancer that is gone",
    description="A job sample for IncidentFox: a dead install link traced to a stale DNS record, and an incident replay benchmark that runs in the browser.",
    kicker="Incident replay benchmark · sample for IncidentFox",
    h1="Both <em>Install to Your Workspace</em> buttons lead to a host that doesn't exist.",
    lede="On incidentfox.ai, the two install buttons link to <code>slack.incidentfox.ai</code>. That name is a CNAME to an AWS load balancer that no longer resolves, so the browser shows “site can't be reached”. "
         "It looks like the incident type your product is built for: a load balancer was replaced and the DNS record kept the old name. Below that is the replay benchmark my email proposed, scoring two synthetic agent releases on six planted incidents.",
    finding=dict(
        h2="The CNAME chain ends in NXDOMAIN.",
        body=f"""<p>The page has two buttons labelled <b>Install to Your Workspace</b>, both linking to <code>https://slack.incidentfox.ai/slack/install</code>.
The three <b>Try Free (No Setup)</b> buttons go to a Slack invite on <code>join.slack.com</code> and are not affected.</p>
<p><code>slack.incidentfox.ai</code> is a CNAME to <code>{ELB}</code>. Asking 1.1.1.1 and 8.8.8.8 for that name returns <b>NXDOMAIN</b>. The <code>k8s-&lt;namespace&gt;-&lt;ingress&gt;-…</code> shape is the name the AWS Load Balancer Controller gives a load balancer it creates for a Kubernetes Ingress.
If that Ingress was deleted and created again, AWS issued a new name and this record still points at the old one. That is my reading of the evidence, not something I can see from outside.</p>""",
        heads=["Checked 11 Dec 2026", "Result"],
        rows=[
            ["Links on incidentfox.ai to <code>slack.incidentfox.ai/slack/install</code>", "2 (both “Install to Your Workspace”)"],
            ["<code>slack.incidentfox.ai</code>", f"CNAME → <code>{ELB}</code>"],
            ["That load balancer name (1.1.1.1 and 8.8.8.8)", '<span class="pill bad">NXDOMAIN</span>'],
            ["Opening the button in a browser", "“This site can't be reached”"],
            ["Other link hosts on the page (Slack invite, docs, GitHub, Discord, LinkedIn)", '<span class="pill good">resolve</span>'],
        ],
        after="""<pre><span class="c">$ node check-link-hosts.mjs https://www.incidentfox.ai/     # run 11 Dec 2026</span>
ok   incidentfox.mintlify.app  (3 links)
ok   github.com  (3 links)
ok   discord.gg  (1 link)
ok   join.slack.com  (3 links)
FAIL slack.incidentfox.ai  (2 links)
     slack.incidentfox.ai -> k8s-incident-incident-28d18bbdf3-b4915bd9fff14e19.elb.us-west-2.amazonaws.com : ENOTFOUND
     e.g. https://slack.incidentfox.ai/slack/install
ok   www.linkedin.com  (2 links)</pre>
<p class="note">The script (<code>fix/check-link-hosts.mjs</code>, Node 18+, no dependencies) resolves every linked host and follows CNAMEs to the end. It exits 1 on a dead host, so it can run on a schedule.</p>""",
    ),
    fix=dict(
        h2="Point the record at the current load balancer, and let the cluster keep it current.",
        body="""<p>The quick fix is to update the CNAME to the hostname on the Ingress today:</p>
<pre><span class="c"># the name AWS gave the current load balancer</span>
kubectl get ingress -A -o jsonpath='{range .items[*]}{.metadata.namespace}/{.metadata.name}  {.status.loadBalancer.ingress[0].hostname}{"\\n"}{end}'</pre>
<p>To stop it from going stale on the next re-create, let ExternalDNS own the record from the Ingress itself:</p>
<pre><span class="c"># on the Ingress that serves the Slack app</span>
metadata:
  annotations:
    external-dns.alpha.kubernetes.io/hostname: slack.incidentfox.ai</pre>
<p>Until then, the buttons could link to the Slack invite that already works. I'd also run the link check above on a schedule, since a button that sends a new user to an error page doesn't page anyone.</p>""",
    ),
    tool=dict(
        button="Score the replay benchmark",
        h2="Did the agent find the real root cause, or the loudest graph?",
        intro="""<p>Your launch says IncidentFox generates its integrations and ships with 300+ tools. A replay benchmark shows buyers that those tools lead to the true root cause.
This is a working miniature: six planted incidents (a bad deploy next to an unrelated CPU spike, a poison message, connection-pool exhaustion caused by another service, an expired certificate,
a full disk and a stale DNS record), each with a known root cause and the evidence that proves it. Pick a release to score, edit its answers, or paste your own JSON.</p>""",
        html="""<div id="if-scorer"></div>
<div class="card" style="margin-top:20px"><div class="label">Grade a written root cause</div>
<p class="small" style="margin-top:0">Agents answer in prose in Slack. This keyword rubric checks a write-up for the service, the cause, the key evidence and a red herring. Two samples are loaded (I1 good, I3 wrong).</p>
<div class="row"><select id="if-inc" style="max-width:520px"></select><button class="btn small" id="if-go">Grade</button></div>
<textarea id="if-text" style="min-height:110px;margin-top:10px;font-family:var(--sans);font-size:14.5px"></textarea>
<div id="if-grade" style="margin-top:10px"></div></div>""",
        js="",
        limits="""The incidents, logs and both 'releases' are invented to show the scoring; nothing here was run against IncidentFox. The prose grader is a keyword rubric, so it can be fooled
and would be replaced by structured answers or a reviewed LLM judge. The paid-trial version is the one in my email: a small Docker Compose stack where these failures are actually injected
(a bad image tag, a consumer that chokes on one message, a pool-size change, an expired cert, a log volume that fills, a re-created Ingress), with this scorer reading IncidentFox's findings and the tools it called.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I like failures that can be replayed and graded.",
    why=[
        ("Services I have run", "I work with FastAPI, Docker and PostgreSQL, and I have deployed and run services on cloud."),
        ("Client delivery", "At Taiuo Tech I delivered projects for multiple US clients, including FastAPI back ends with response validation."),
        ("Benchmarks with controls", "In Thermal Comfort Forecasting I ran an 11-model benchmark with naive controls and chronological evaluation, the same idea as grading agents on held-out incidents."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the install link fixed and the real stack built?",
    cta="Happy to start with the DNS fix and the scheduled link check, then build the Docker Compose replay stack as a paid trial.",
    assets=["scorer.js"],
    local_js=["replay.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "incidentfox", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
