/* Training filter regression tests (demo). Sample feeds and stories, one user's saved training on titles, authors,
   tags, regex patterns and feeds, the expected focus / unread / hidden result for each story from a reference scorer,
   and two synthetic scoring builds run against them. Feeds, authors and stories are invented. The precedence rules are
   an assumption stated in `reference()`. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Saved training. kind: title (phrase), regex (title pattern), author, tag, feed. like: +1 / -1.
  const TRAIN = [
    { id: "T+rust", kind: "title", pat: "rust", like: 1 }, { id: "T+open source", kind: "title", pat: "open source", like: 1 },
    { id: "T-sponsored", kind: "title", pat: "sponsored", like: -1 },
    { id: "R-giveaway", kind: "regex", pat: "\\bgiveaways?\\b", like: -1 }, { id: "R-deal", kind: "regex", pat: "\\bdeals?\\b", like: -1 },
    { id: "R+version", kind: "regex", pat: "\\bversion \\d+(\\.\\d+)+\\b", like: 1 },
    { id: "A+Mira Zentolo", kind: "author", pat: "Mira Zentolo", like: 1 }, { id: "A-Pax Hollowmere", kind: "author", pat: "Pax Hollowmere", like: -1 },
    { id: "G+databases", kind: "tag", pat: "databases", like: 1 }, { id: "G-crypto", kind: "tag", pat: "crypto", like: -1 }, { id: "G-rumor", kind: "tag", pat: "rumor", like: -1 },
    { id: "F+Ambrix Science Wire", kind: "feed", pat: "Ambrix Science Wire", like: 1 }, { id: "F-Lumetra Gaming", kind: "feed", pat: "Lumetra Gaming", like: -1 },
  ];
  const FEEDS = ["Qorvel Tech Daily", "Ambrix Science Wire", "Lumetra Gaming"];
  const S = (id, feed, title, author, tags, tg, why) => ({ id, feed, title, author, tags, tags_: tg, why });
  const STORIES = [
    S("S01", "Qorvel Tech Daily", "Rust compiler gets faster incremental builds", "Orvin Talque", ["programming"], ["title like"]),
    S("S02", "Qorvel Tech Daily", "Sponsored: the laptops our readers bought most", "Orvin Talque", ["hardware"], ["title dislike"]),
    S("S03", "Qorvel Tech Daily", "A deep dive into index-only scans", "Pax Hollowmere", ["databases"], ["conflict"], "A liked tag from a disliked author."),
    S("S04", "Qorvel Tech Daily", "Why I stopped writing about token prices", "Mira Zentolo", ["crypto", "opinion"], ["conflict"], "A liked author writing under a disliked tag."),
    S("S05", "Lumetra Gaming", "Patch notes for the winter season", "Juno Zarvekko", ["patch"], ["feed"]),
    S("S06", "Lumetra Gaming", "An open source engine for retro platformers", "Juno Zarvekko", ["engines"], ["feed", "conflict"], "A liked title phrase inside a disliked feed."),
    S("S07", "Ambrix Science Wire", "Lab says new battery chemistry is close", "Sefa Lindqvar", ["batteries", "rumor"], ["feed", "conflict"], "A disliked tag inside a liked feed."),
    S("S08", "Ambrix Science Wire", "Measuring sea ice from orbit", "Sefa Lindqvar", ["climate"], ["feed"]),
    S("S09", "Qorvel Tech Daily", "Five keyboard shortcuts for your terminal", "Orvin Talque", ["tips"], ["neutral"]),
    S("S10", "Qorvel Tech Daily", "Scaling a queue to a million jobs", "pax hollowmere", ["infrastructure"], ["author"], "The feed sends the author name in lower case."),
    S("S11", "Lumetra Gaming", "Weekend GIVEAWAY: win a mechanical keyboard", "Juno Zarvekko", ["promo"], ["regex"], "Upper case text under a regex dislike."),
    S("S12", "Qorvel Tech Daily", "Deal of the day: 40% off cloud storage", "Orvin Talque", ["promo"], ["regex"]),
    S("S13", "Qorvel Tech Daily", "Trusting your compiler too much", "Orvin Talque", ["programming"], ["title like", "trap"], "‘rust’ appears inside ‘Trusting’; a phrase should match whole words only."),
    S("S14", "Qorvel Tech Daily", "Vacuum tuning for busy tables", "Orvin Talque", ["Databases"], ["tag"], "Tag case differs from the training."),
    S("S15", "Qorvel Tech Daily", "Sponsored: a Rust training course for teams", "Orvin Talque", ["training"], ["conflict"], "A liked and a disliked title phrase in one title."),
    S("S16", "Qorvel Tech Daily", "Qorvex Version 4.2 changelog", "Orvin Talque", ["releases"], ["regex"], "Capital V under a case-insensitive regex like."),
    S("S17", "Ambrix Science Wire", "Exchange outage freezes crypto withdrawals", "Sefa Lindqvar", ["crypto"], ["feed", "conflict"]),
    S("S18", "Lumetra Gaming", "Speedrunner breaks the deals-only challenge record", "Mira Zentolo", ["speedrun"], ["regex", "conflict"], "A liked author, a disliked regex and a disliked feed."),
  ];

  // ---- Matchers ----
  const wordRe = (phrase, flags) => new RegExp("(^|[^\\p{L}\\p{N}])" + phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=$|[^\\p{L}\\p{N}])", flags);
  function matches(story, opts) {
    const o = { phraseWhole: true, authorCase: false, regexFlags: "iu", ...opts };
    return TRAIN.filter((c) => {
      if (c.kind === "title") return o.phraseWhole ? wordRe(c.pat, "iu").test(story.title) : story.title.toLowerCase().includes(c.pat);
      if (c.kind === "regex") return new RegExp(c.pat, o.regexFlags).test(story.title);
      if (c.kind === "author") return o.authorCase ? story.author.trim() === c.pat : story.author.trim().toLowerCase() === c.pat.toLowerCase();
      if (c.kind === "tag") return story.tags.some((t) => t.toLowerCase() === c.pat.toLowerCase());
      if (c.kind === "feed") return story.feed === c.pat;
      return false;
    });
  }
  // Reference precedence (the assumption these tests encode): any like on title, regex, author or tag puts the story in
  // focus; otherwise any dislike hides it; only if none of those match does the feed's own like or dislike decide.
  function decide(m, dislikeFirst) {
    const sub = m.filter((c) => c.kind !== "feed"), pos = sub.some((c) => c.like > 0), neg = sub.some((c) => c.like < 0);
    if (dislikeFirst) { if (neg) return "hidden"; if (pos) return "focus"; }
    else { if (pos) return "focus"; if (neg) return "hidden"; }
    const f = m.find((c) => c.kind === "feed"); return f ? (f.like > 0 ? "focus" : "hidden") : "unread";
  }
  const reference = (s) => { const m = matches(s, {}); return { result: decide(m, false), matched: m.map((c) => c.id) }; };
  // Build 1: dislikes checked before likes, phrases matched as substrings, author compared case-sensitively.
  const build1 = (s) => { const m = matches(s, { phraseWhole: false, authorCase: true }); return { result: decide(m, true), matched: m.map((c) => c.id) }; };
  // Build 2: fixes all three, but the new regex filter compiles patterns without the case-insensitive flag.
  const build2 = (s) => { const m = matches(s, { regexFlags: "u" }); return { result: decide(m, false), matched: m.map((c) => c.id) }; };
  const BUILDS = { "Scoring build 1 (synthetic)": build1, "Scoring build 2 (synthetic)": build2 };

  const CASES = STORIES.map((s) => ({ id: s.id, title: s.title, tags: s.tags_, why: s.why, story: s, expected: reference(s) }));
  const releases = Object.fromEntries(Object.entries(BUILDS).map(([n, f]) => [n, Object.fromEntries(STORIES.map((s) => [s.id, f(s)]))]));
  const FIELDS = [{ key: "result", label: "Focus / unread / hidden", type: "label", critical: true }, { key: "matched", label: "Training that matched", type: "set" }];
  const pill = (r) => `<span class="pill ${r === "focus" ? "good" : r === "hidden" ? "bad" : "info"}">${r}</span>`;
  const storyHtml = (s) => `<b>${esc(s.title)}</b><div class="small note">${esc(s.feed)} · by ${esc(s.author)} · tags ${s.tags.map(esc).join(", ")}</div>`;

  function tryOwn() {
    const s = { title: document.getElementById("nb-t").value, author: document.getElementById("nb-a").value, tags: document.getElementById("nb-g").value.split(",").map((x) => x.trim()).filter(Boolean), feed: document.getElementById("nb-f").value };
    const rows = [["Expected (reference)", reference(s)], ...Object.entries(BUILDS).map(([n, f]) => [n.replace(" (synthetic)", ""), f(s)])];
    document.getElementById("nb-try").innerHTML = `<table><tr><th>Scorer</th><th>Result</th><th>Training that matched</th></tr>${rows.map(([n, o]) => `<tr><td>${esc(n)}</td><td>${pill(o.result)}</td><td class="small mono">${o.matched.map(esc).join(", ") || "none"}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("nb-train").innerHTML = TRAIN.map((c) => `<span class="pill ${c.like > 0 ? "good" : "bad"}" style="margin:2px">${c.like > 0 ? "like" : "dislike"} ${c.kind} <span class="mono">${esc(c.kind === "regex" ? "/" + c.pat + "/" : c.pat)}</span></span>`).join(" ");
    document.getElementById("nb-f").innerHTML = FEEDS.map((f) => `<option>${esc(f)}</option>`).join("");
    document.getElementById("nb-f").value = FEEDS[0];
    document.getElementById("nb-t").value = "Sponsored giveaway: Rust stickers"; document.getElementById("nb-a").value = "Pax Hollowmere"; document.getElementById("nb-g").value = "promo";
    ["nb-t", "nb-a", "nb-g", "nb-f"].forEach((id) => (document.getElementById(id).oninput = tryOwn));
    tryOwn();
    ReleaseScorer.mount({
      mount: "nb-scorer", slug: "newsblur-training-tests", cases: CASES, fields: FIELDS, releases,
      renderInput: (c) => storyHtml(c.story),
      criticalLabel: "Stories in the wrong pile", criticalNote: "A liked story hidden, or a disliked one still showing.",
      confusion: { field: "result", labels: ["focus", "unread", "hidden"], note: "Rows: expected result. Columns: what the build returned." },
    });
  });
})();
