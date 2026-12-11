import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

PREVIEW = "cyberdesk-ima9kz3v2-cyberdesk.vercel.app"
S = dict(
    slug="cyberdesk",
    company="Cyberdesk",
    checked="11 Dec 2026",
    title="Cyberdesk's sitemap points at a vercel.app deployment",
    description="A job sample for Cyberdesk: a sitemap fix and a popup and UI drift regression suite that runs in the browser.",
    kicker="Popup and UI drift test suite · sample for Cyberdesk",
    h1="Your sitemap sends crawlers to a <em>one-off vercel.app build</em>, not cyberdesk.io.",
    lede=f"The robots.txt on cyberdesk.io names a sitemap on <code>{PREVIEW}</code>, and all 13 URLs inside it are on that host, which answers with <code>noindex</code>. "
         "The fix is likely one line. Below it is the test suite my email proposed: a small fake legacy app with injected popups, moved buttons, slow loads and swapped fields, "
         "two replay bots, and a report of which runs finished and which saved wrong data.",
    finding=dict(
        h2="Zero of the 13 sitemap URLs are on your domain.",
        body=f"""<p>I fetched <code>https://www.cyberdesk.io/robots.txt</code>. Its last line is
<code>Sitemap: https://{PREVIEW}/sitemap.xml</code>. That sitemap lists your home page, /security, /changelog, /blog and every blog post, all on the same <code>vercel.app</code> host.
That host answers 200 with the header <code>X-Robots-Tag: noindex</code>.</p>
<p>So the one file that tells search engines which pages exist lists none on cyberdesk.io, and the pages it does list say “do not index me”. New blog posts such as
the AP invoice and mortgage review guides have to be found through links instead. The <code>lastmod</code> on the main pages is 2026-12-08, so the sitemap is regenerated on each deploy, with the deployment's own address.</p>""",
        heads=["Checked 11 Dec 2026", "www.cyberdesk.io", PREVIEW],
        rows=[
            ["robots.txt <code>Sitemap:</code> line", "points to the vercel.app host", "-"],
            ["URLs listed in sitemap.xml", '<span class="pill bad">0 of 13</span>', "13 of 13"],
            ["Answers", "200", "200 with <code>X-Robots-Tag: noindex</code>"],
            ["Canonical tag on the home page", "none", "-"],
        ],
        after="""<pre><span class="c">$ node check-sitemap.mjs https://www.cyberdesk.io     # run 11 Dec 2026</span>
FAIL robots.txt sitemap: https://cyberdesk-ima9kz3v2-cyberdesk.vercel.app/sitemap.xml
FAIL 0 of 13 sitemap URLs are on www.cyberdesk.io
     e.g. https://cyberdesk-ima9kz3v2-cyberdesk.vercel.app -> 200, x-robots-tag: noindex</pre>
<p class="note">The script is in this page's folder on GitHub (<code>fix/check-sitemap.mjs</code>, Node 18+, no dependencies). It exits 1 on failure, so it can run in CI after each deploy.</p>""",
    ),
    fix=dict(
        h2="Build the sitemap from the production domain.",
        body="""<p>The host name <code>cyberdesk-&lt;hash&gt;-cyberdesk.vercel.app</code> has the shape of Vercel's <code>VERCEL_URL</code> variable, which is the unique address of each deployment.
The site is a Next.js app on Vercel, so my best guess is that <code>sitemap.ts</code> and <code>robots.ts</code> build their base URL from it. I can't see your code, so treat this as the likely cause, not a certainty.</p>
<pre><span class="c">// lib/site.ts</span>
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL            <span class="c">// set to https://www.cyberdesk.io in Vercel</span>
  ?? "https://www.cyberdesk.io";               <span class="c">// not VERCEL_URL: that changes on every deploy</span>

<span class="c">// app/robots.ts</span>
import { SITE_URL } from "@/lib/site";
export default function robots() {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}

<span class="c">// app/sitemap.ts: same import, then url: `${SITE_URL}/blog/${post.slug}` for every entry</span>

<span class="c">// app/layout.tsx: resolve relative metadata URLs against the real domain</span>
export const metadata = { metadataBase: new URL(SITE_URL) };
<span class="c">// then give each page its own canonical in that page's metadata, e.g. alternates: { canonical: "/security" }</span></pre>
<p>After the deploy, <code>node check-sitemap.mjs https://www.cyberdesk.io</code> should print <code>ok</code> on both lines, and it is worth resubmitting the sitemap in Search Console.</p>""",
    ),
    tool=dict(
        button="Run the drift suite",
        h2="What happens when the screen is not the one you memorized?",
        intro="""<p>Your launch post says the agent follows memorized steps and falls back to computer-use models during <i>expected</i> popups. The cases worth testing on purpose are the unexpected ones.
This is a working miniature of the suite I proposed. <b>ClaimDesk</b> is a fake legacy claims form. The suite opens it six ways (no drift, an unexpected popup, Save and Clear swapped,
two fields swapped, a slow load, a renamed label) and runs two bots on each:</p>
<ul><li><b>Memorized steps:</b> clicks and types at the screen positions recorded on the clean layout, like a replayed script.</li>
<li><b>Label-anchored:</b> finds each field by its label, waits for it, closes the one popup it knows, and reads back the saved record.</li></ul>
<p>Every run is graded on the record the app actually saved, not on whether the bot thinks it finished.</p>""",
        html="""<div class="row" style="margin-bottom:12px"><button class="btn" id="cd-run">Run the full suite (12 runs, ~15 s)</button>
<select id="cd-sc" style="width:auto"></select><button class="btn ghost" id="cd-run-one">Run this one slowly</button></div>
<div class="note" id="cd-status" style="margin-bottom:10px">The app below is live: you can type in it, and pick a drift to see what changes.</div>
<div id="cd-app"></div>
<div id="cd-report" style="margin-top:16px"></div>""",
        js="",
        limits="""This is a browser replica, not Windows, and the bots are simple scripts, not your agent. The point is the grading: each run is judged on the saved record,
so a run that 'finishes' with Date of birth in the Policy field counts as the worst outcome, not a pass. The paid-trial version would wrap a real legacy desktop app (or a WinForms replica)
and drive your API with the same drift list, plus the cases your customers hit most.""",
    ),
    why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri. I build agents that act on real screens, and I test them by what they change.",
    why=[
        ("Agents that click and type", "I built Human Graph, a local agent that runs browser and file actions with Playwright and asks for approval on each action it takes."),
        ("Shipping for clients", "At Taiuo Tech I delivered projects for multiple US clients, including FastAPI, Next.js and Expo / React Native apps with response validation."),
        ("Reading a site like a crawler", "The sitemap issue above came from fetching robots.txt and the sitemap directly and checking every host, the same way the script on this page does."),
        ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role."),
    ],
    cta_h2="Want the sitemap fixed and the suite pointed at a real app?",
    cta="I'd be glad to do the sitemap change as a first small task, then build the paid-trial version of this suite around one of your customers' workflows.",
    css="""
#cd-app .win{max-width:560px;border:2px solid #7a7f8c;background:#e9e7e1;border-radius:4px;font:13px Tahoma,Verdana,Segoe UI,sans-serif;position:relative;color:#111}
#cd-app .wtitle{display:flex;justify-content:space-between;background:linear-gradient(90deg,#1d3f8f,#5a7fd0);color:#fff;padding:4px 8px;font-weight:bold}
#cd-app .wbody{padding:14px;min-height:250px}
#cd-app .wform label{display:grid;grid-template-columns:130px 1fr;align-items:center;margin:6px 0}
#cd-app .wform input{font:13px Tahoma,Verdana,sans-serif;padding:4px 6px;border:1px solid #8a8f9a;border-radius:0;background:#fff;width:100%}
#cd-app .wbtns{display:flex;gap:8px;margin-top:12px}
#cd-app .wbtns button{font:13px Tahoma,sans-serif;padding:5px 16px;background:#f4f3ef;border:1px solid #6b6f78;box-shadow:inset -1px -1px #9a9ea8;cursor:pointer;width:120px}
#cd-app .loading{padding:40px 0;text-align:center;color:#555}
#cd-app .modal{position:absolute;inset:0;background:rgba(0,0,0,.08);display:flex;align-items:center;justify-content:center}
#cd-app .dlg{background:#e9e7e1;border:2px solid #7a7f8c;width:280px;box-shadow:4px 4px 0 rgba(0,0,0,.25)}
#cd-app .dbody{padding:14px;text-align:center}#cd-app .dbody button{margin-top:10px;padding:4px 22px}
""",
    assets=[],
    local_js=["drift.js"],
)

out = os.path.join(os.path.dirname(__file__), "..", "cyberdesk", "index.html")
open(out, "w").write(render(S))
print("wrote", os.path.abspath(out))
