"""Render a tool-first page: <slug>/tool.json (tool text) + build/checks/<slug>.json ('what was checked') +
build/auto_meta.json (company name, domain, which facts to show). Usage: python3 build/auto.py <slug> [...]"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from page import render

ROOT = os.path.join(os.path.dirname(__file__), "..")
FACTS = {  # wording kept to what profile/source-of-truth.md says
    "leafscope": ("Tested on data it hadn't seen", "I co-authored LeafScope (54,305 images, 38 classes): 99.41% accuracy on internal data, 17.51% on external images."),
    "bench": ("Benchmarks with controls", "In Thermal Comfort Forecasting I ran an 11-model benchmark (recurrent, attention and Transformer hybrids, statistical models and naive controls) with chronological evaluation."),
    "ocr": ("Document pipelines with evidence", "I built NyayaLens OCR pipelines (PaddleOCR, Tesseract, OpenCV, FastAPI) that keep evidence for human review."),
    "evidence": ("Source-linked records", "My research draft, When Earnings Adjustments Expire, holds 1,100 source-linked evidence entries across five issuers."),
    "humangraph": ("Agents that act", "I built Human Graph, a local agent on Ollama and Playwright that runs browser and file actions with approvals."),
    "cpsat": ("A solver with a validator", "I built the NMIMS Exam Timetable Generator on OR-Tools CP-SAT with an independent validator."),
    "voice": ("Voice prototypes", "At Soul Yatri I built local voice prototypes: streaming Whisper, Qwen and Kokoro, multilingual speech-to-speech, interruption handling, turn detection and memory."),
    "taiuo": ("Client delivery", "At Taiuo Tech I delivered projects for multiple US clients on FastAPI, Next.js and Expo / React Native, including skin-analysis workflows with local vision models and photo-quality gates."),
    "ops": ("Operations", "As Head of Operations at Go Shoonya I ran commercial execution, operations control and marketing strategy."),
    "rag": ("Retrieval", "I completed a RAG Systems and Agentic Workflows course (Board Infinity, 2026)."),
    "students": ("Students", "I led counselling drives for about 500 NMIMS students."),
    "video": ("Video editing", "I have 2-3 years of video editing in Premiere Pro, DaVinci Resolve, After Effects and CapCut."),
    "yatri": ("AI UGC and video", "I work at Yatri Media, a UGC, AI UGC and video editing agency."),
    "videolinks": ("Edited work you can watch", 'Soul Yatri short film <a href="https://www.youtube.com/watch?v=7b4ZFWC1UiY">“The Weight of Silence”</a> (9:45); my most-viewed reel, <a href="https://www.instagram.com/lucknowiinjapan/reel/DfFcSYVTnlg/">about 293k views</a>; and agency work at <a href="https://www.yatrimedia.com/">yatrimedia.com</a>.'),
    "finance": ("Finance", "As co-founder/CFO of Soul Yatri I handle finance, operations, partnerships and business planning."),
    "diploma": ("Engineering background", "I hold a Diploma in Electrical, Electronics and Communications Engineering (SVKM's Shri Bhagubhai Mafatlal Polytechnic, Grade A)."),
    "aitools": ("AI coding tools", "I use Claude Code, Cursor, GitHub Copilot and ChatGPT / Codex every day."),
    "stack": ("Backend stack", "I work in Python, FastAPI and PostgreSQL, alongside TypeScript, React and Next.js."),
    "bloomberg": ("Markets", "I completed Bloomberg Market Concepts (Aug 2025)."),
    "sheets": ("Messy spreadsheets in", "For the NMIMS Exam Timetable Generator I built flexible spreadsheet ingestion with an LLM-assisted reading plan, turning inconsistent source layouts into structured inputs."),
    "soulyatri": ("Mental-health product", "Soul Yatri, where I am co-founder/CFO, is an AI mental-health and wellness platform for Bharat."),
}
REMOTE = ("Remote, from Mumbai", "I can join immediately, and I'm open to a paid trial, part-time, full-time or internship role.")
KEYS = [("video editing", "video"), ("Yatri Media", "yatri"), ("LeafScope", "leafscope"), ("11-model", "bench"), ("NyayaLens", "ocr"), ("1,100", "evidence"), ("Human Graph", "humangraph"), ("Timetable", "cpsat"),
        ("Whisper", "voice"), ("voice", "voice"), ("Taiuo", "taiuo"), ("Go Shoonya", "ops"), ("RAG", "rag"), ("counselling", "students"), ("finance", "finance"),
        ("speech-to-speech", "voice"), ("Electrical", "diploma"), ("Copilot", "aitools"), ("PostgreSQL", "stack"), ("Bloomberg", "bloomberg"), ("mental-health", "soulyatri"), ("spreadsheet", "sheets"), ("Next.js", "stack")]

def facts_for(me, force=None):
    if force: return [FACTS[f] for f in force] + [REMOTE]
    out = []
    for k, f in KEYS:
        if k.lower() in me.lower() and f not in out: out.append(f)
    for f in ["taiuo", "bench", "finance"]:
        if len(out) >= 3: break
        if f not in out: out.append(f)
    return [FACTS[f] for f in out[:3]] + [REMOTE]

def build(slug, meta):
    tp = os.path.join(ROOT, slug, "tool.json")
    t = json.load(open(tp)) if os.path.exists(tp) else meta["notool"]
    fpath = os.path.join(ROOT, "build", "findings", f"{slug}.json")
    F = json.load(open(fpath)) if os.path.exists(fpath) else None
    apath = os.path.join(ROOT, "build", "audit", f"{slug}.json")
    AU = json.load(open(apath)) if os.path.exists(apath) else None
    cp = os.path.join(ROOT, "build", "checks", f"{slug}.json")
    c = json.load(open(cp)) if (not F and os.path.exists(cp)) else {"domain": "", "rows": [], "suggestions": []}
    host = c["domain"]
    intro = (f"Before the tool was built, {host} was checked the way a crawler and a first-time visitor would see it. Everything in this table passed; "
             "I list it so you know what was covered." + ({0: "", 1: " One thing I'd consider changing is below, as a suggestion."}.get(len(c["suggestions"]), " Two things I'd consider changing are below, as suggestions.")))
    S = dict(
        slug=slug, company=meta["company"], checked=meta.get("checked", "11 Dec 2026"), title=(F or {}).get("title", t["title"]), description=t["description"], kicker=t["kicker"],
        h1=(F or {}).get("h1", t["h1"]), lede=(F or {}).get("lede", t["lede"]),
        checks=None if F else dict(h2=f"Nothing broken in the checks run on {host}.", intro=intro, rows=c["rows"], suggestions=c["suggestions"]),
        finding=F["finding"] if F else None, fix=F["fix"] if F else None,
        tool=None if t.get("none") else dict(button=t["button"], h2=t["h2"], intro=t["intro"], html=t["html"], js="", limits=t["limits"]),
        why_lede="I'm Kanishk Thakar, a Data Science student in Mumbai and co-founder/CFO of Soul Yatri.",
        why=facts_for(meta["me"], meta.get("facts")),
        cta_h2=meta.get("cta_h2", "Want this built on your real data?"),
        cta=meta.get("cta", "Happy to build the full version of this as a paid trial, or talk through how it would plug into your release process."),
        audit=AU, css=t.get("css", ""), assets=t.get("assets", []), local_js=[] if t.get("none") else ["tool.js"],
    )
    noun = t["kicker"].split(" · ")[0].strip(); noun = noun if (len(noun) > 1 and noun[1].isupper()) else noun[0].lower() + noun[1:]
    S["lede"] = S["lede"].replace("{TOOL}", noun)
    open(os.path.join(ROOT, slug, "index.html"), "w").write(render(S))
    return t

if __name__ == "__main__":
    metas = json.load(open(os.path.join(os.path.dirname(__file__), "auto_meta.json")))
    for slug in sys.argv[1:]:
        build(slug, metas[slug]); print("built", slug)
