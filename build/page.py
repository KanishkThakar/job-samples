"""Render one job-sample page from a spec dict. Usage: from page import render; render(spec) -> html string."""
import html

E = html.escape
EMAIL = "kanishkthakar15@gmail.com"
GITHUB = "https://github.com/KanishkThakar"
PORTFOLIO = "https://kanishk-thakar-portfolio.vercel.app"
REPO = "https://github.com/KanishkThakar/job-samples"


def render(s):
    checked = s["checked"]  # e.g. "11 Dec 2026"
    rows = "".join(
        "<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in (s.get("finding") or {}).get("rows", [])
    )
    heads = "".join(f"<th>{E(h)}</th>" for h in (s.get("finding") or {}).get("heads", []))
    table = f'<div class="tablewrap" style="margin-top:16px"><table><tr>{heads}</tr>{rows}</table></div>' if rows else ""
    why = "".join(f'<div class="card"><h3>{E(t)}</h3><div class="small">{b}</div></div>' for t, b in s["why"])
    scripts = "".join(f'<script src="../assets/{x}"></script>' for x in s.get("assets", ["scorer.js"]))
    scripts += "".join(f'<script src="{x}"></script>' for x in s.get("local_js", []))
    if s.get("finding"):
        finding_html = f"""<section id="finding">
  <div class="label">What the check found · checked {E(checked)}</div>
  <h2>{s['finding']['h2']}</h2>
  <div>{s['finding']['body']}</div>
  {table}
  {s['finding'].get('after', '')}
</section>

<section id="fix">
  <div class="label">The fix</div>
  <h2>{s['fix']['h2']}</h2>
  <div>{s['fix']['body']}</div>
</section>"""
    elif not (s.get("checks") or {}).get("rows"):
        finding_html = ""  # tool-first page: no site-check section
    else:
        c = s["checks"]
        crow = "".join(f"<tr><td>{a}</td><td>{b}</td></tr>" for a, b in c["rows"])
        sug = "".join(f'<div class="callout" style="margin-top:12px"><b>A suggestion, not a defect:</b> {x}</div>' for x in c.get("suggestions", []))
        finding_html = f"""<section id="finding">
  <div class="label">What was checked · {E(checked)}</div>
  <h2>{c['h2']}</h2>
  <p>{c['intro']}</p>
  <div class="tablewrap" style="margin-top:12px"><table><tr><th>Check</th><th>Result on {E(checked)}</th></tr>{crow}</table></div>
  {sug}
</section>"""
    A = s.get("audit")
    if A:
        frows = "".join(
            f'<div class="card afind"><div class="small"><b>{E(f["kind"])}</b> · <a href="{E(f["url"])}" rel="nofollow noopener">{E(f["url"])}</a> · seen {E(checked)}</div>'
            f'<p style="margin:8px 0">{f["seen"]}</p><div class="small"><b>Fix:</b></div><pre class="afix"><code>{E(f["fix"])}</code></pre></div>'
            for f in A["findings"])
        rb = A["rebuild"]
        notes = "".join(f"<li>{x}</li>" for x in rb.get("notes", []))
        finding_html = f"""<section id="finding">
  <div class="label">Site check · {E(checked)}</div>
  <h2>{A['h2']}</h2>
  <p>{A['intro']}</p>
  <div class="afinds">{frows}</div>
</section>

<section id="rebuild">
  <div class="label">Your page, with the fixes</div>
  <h2>{rb['h2']}</h2>
  <p>{rb['intro']}</p>
  <div class="callout" style="margin:12px 0"><b>Unofficial mock-up</b> from Kanishk Thakar, made with AI coding tools with original code. Not {E(s['company'])}'s site, not affiliated with {E(s['company'])}, and nothing here links to a login, signup or payment.</div>
  <div class="abefore-after"><div><div class="small"><b>Before</b> (as seen {E(checked)})</div><div class="aframe">{rb['before']}</div></div><div><div class="small"><b>After</b> (with the fixes)</div><div class="aframe">{rb['after']}</div></div></div>
  <ul class="small" style="margin-top:12px">{notes}</ul>
</section>"""
        s["css"] = (s.get("css") or "") + ".afinds{display:grid;gap:12px;margin-top:12px}.afind{min-width:0}.afix,.afix code{color:#1f2328!important;opacity:1!important}.afix{white-space:pre-wrap;overflow-x:auto;font-size:12.5px;background:#f6f6f4;padding:10px;border-radius:8px;margin:6px 0 0}.abefore-after{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.aframe{border:1px dashed #bbb;border-radius:10px;overflow:hidden;margin-top:6px;min-width:0}@media(max-width:760px){.abefore-after{grid-template-columns:minmax(0,1fr)}}" + (rb.get("css") or "")
    tool_html = "" if not s.get("tool") else f"""<section id="tool">
  <div class="label">For the work itself</div>
  <h2>{s['tool']['h2']}</h2>
  <div style="margin-bottom:16px">{s['tool']['intro']}</div>
  <div class="tool">{s['tool']['html']}</div>
  <div class="callout warn" style="margin-top:16px"><b>Limits, honestly:</b> {s['tool']['limits']}</div>
</section>"""
    btn2 = '<a class="btn ghost" href="#finding">See what the check found</a>' if (s.get("finding") or A) else '<a class="btn ghost" href="#finding">What was checked</a>'
    if not finding_html: btn2 = ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>{E(s['title'])} · a job sample by Kanishk Thakar</title>
<meta name="description" content="{E(s['description'])}">
<link rel="stylesheet" href="../assets/style.css">
{('<style>' + s['css'] + '</style>') if s.get('css') else ''}
</head>
<body>
<div class="topbar"><div class="wrap"><span><b>Job sample for {E(s['company'])}</b> · by Kanishk Thakar</span><span>{('Unofficial sample by Kanishk Thakar, not affiliated with ' + E(s['company'])) if A else ('Not made by or affiliated with ' + E(s['company']))}</span></div></div>
<div class="wrap">
<header class="hero">
  <div class="kicker">{E(s['kicker'])}</div>
  <h1>{s['h1']}</h1>
  <p class="lede">{s['lede']}</p>
  <div class="btns">{('<a class="btn" href="#tool">' + E(s['tool']['button']) + '</a>') if s.get('tool') else '<a class="btn" href="#rebuild">See the fixed version</a>'}{btn2}</div>
</header>

{finding_html}

{tool_html}

<section id="me">
  <div class="label">Who made this</div>
  <h2>{s.get('why_h2', 'Why I would be useful here')}</h2>
  <p class="lede" style="font-size:17px">{s['why_lede']}</p>
  <div class="grid2" style="margin-top:16px">{why}</div>
</section>

<section id="next">
  <h2>{s['cta_h2']}</h2>
  <p>{s['cta']}</p>
  <div class="btns"><a class="btn" href="mailto:{EMAIL}?subject={E(s['company'])}%20job%20sample">{EMAIL}</a><a class="btn ghost" href="{REPO}/tree/main/{E(s['slug'])}">This page's code</a><a class="btn ghost" href="{PORTFOLIO}">Portfolio</a></div>
</section>
</div>
<footer><div class="wrap">A job sample from Kanishk Thakar for {E(s['company'])}, made with AI coding tools. {('Site checks were run on ' + E(checked) + '; the sites may have changed since. ') if finding_html else ''}{s.get('footer', '')} All test data on this page is synthetic. Not affiliated with {E(s['company'])}.</div></footer>
{scripts}
<script>
{(s.get('tool') or {}).get('js','')}
</script>
</body>
</html>
"""
