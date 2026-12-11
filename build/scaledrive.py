import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

S = dict(
    slug="scaledrive",
    company="scaledrive",
    checked="11 Dec 2026",
    title="The main button on scaledrive's careers page doesn't scroll",
    description="A job sample for scaledrive: a careers-page button that goes nowhere, and a held-out motion prediction eval by scene type that runs in the browser.",
    kicker="Held-out motion prediction eval · sample for scaledrive",
    h1="“Explore Areas of Interest” on your careers page <em>doesn't go anywhere</em>.",
    lede="The hero button links to <code>#areas-of-interest</code>, but the section it means has the id <code>roles</code>, so a click adds a hash to the URL and the page stays put. A one-field fix in Webflow. "
         "Below it is the eval my email proposed: tracks split by scene type, error per scene, and the near misses where a person enters the robot's path and the prediction said they wouldn't.",
    finding=dict(
        h2="A link to an id that isn't on the page.",
        body="""<p>On 11 Dec 2026, scaledrive.ai/careers had one link to <code>#areas-of-interest</code> (the hero button, “Explore Areas of Interest →”). No element on the page has that id.
The section titled “Areas of Interest · Where we're building” is a <code>&lt;section id="roles"&gt;</code>. Clicking the button in a browser left the page where it was, with <code>#areas-of-interest</code> added to the URL.
It is the first thing a candidate is invited to click.</p>""",
        heads=["Checked 11 Dec 2026", "Result"],
        rows=[
            ["Button “Explore Areas of Interest”", "href=<code>#areas-of-interest</code>"],
            ["Element with id <code>areas-of-interest</code>", '<span class="pill bad">none</span>'],
            ["Section titled “Areas of Interest”", "id=<code>roles</code>"],
            ["Programmatic click in a browser", "no scroll, hash added"],
        ],
        after="""<pre><span class="c"># reproduce</span>
curl -s https://www.scaledrive.ai/careers | grep -c 'href="#areas-of-interest"'   <span class="c"># 1</span>
curl -s https://www.scaledrive.ai/careers | grep -c 'id="areas-of-interest"'     <span class="c"># 0</span>
curl -s https://www.scaledrive.ai/careers | grep -o 'id="roles"'</pre>""",
    ),
    fix=dict(
        h2="Point the button at the section, or rename the section.",
        body="""<p>The site is on Webflow. Either select the Areas of Interest section and set its ID to <code>areas-of-interest</code> in Element settings, or select the button and change its link to the section (Webflow's “Page section” link type),
which keeps working if the ID changes again. Publish and click the button once to confirm it scrolls.</p>""",
    ),
    tool=dict(
        button="Run the motion eval",
        h2="Where does prediction break, by scene type?",
        intro="""<p>Your page says robots predict how people and objects move, then route around them. An average error over familiar scenes hides the scenes that matter.
This eval generates 200 synthetic pedestrian tracks in five scene types (open walk, crowded avoidance turns, sudden stops, people carrying loads, and a detector that lost the person for 0.8 s), observes 2 s and predicts 3 s.
It reports ADE and FDE per scene for three predictors, and counts <b>near misses</b>: tracks that enter the robot's lane while the prediction stays out of it. Move the damping to see the trade-off between stops and everything else.</p>""",
        html="""<label class="small" style="display:block;max-width:420px">Damping per step for the third predictor = <b id="sd-dv"></b><input id="sd-d" type="range" min="0.7" max="1" step="0.01" value="0.9" style="width:100%"></label>
<div id="sd-out"></div>""",
        js="",
        limits="""The tracks are generated, not recorded, and the predictors are simple baselines, not a learned model. The real version would use public pedestrian datasets (for example ETH/UCY-style scenes), split so that whole scenes are held out,
tag clips by scene type, and run your model through the same per-scene and near-miss report on every release.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I've seen a model look great on familiar data and fail on the next site.",
    why=[
        ("The held-out gap, measured", "I co-authored LeafScope: image classifiers at 99.41% on internal data and 17.51% on external images, with a study of domain shift and calibration."),
        ("Time-split benchmarks", "In Thermal Comfort Forecasting I ran an 11-model benchmark with chronological evaluation and naive controls."),
        ("Vision and models", "PyTorch, OpenCV, ONNX Runtime and Hugging Face, plus FastAPI and React for tools around them."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the button fixed and the eval on real tracks?",
    cta="Happy to point out the Webflow change first, then build this eval on public pedestrian data as a paid trial.",
    assets=[],
    local_js=["motion.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "scaledrive", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
