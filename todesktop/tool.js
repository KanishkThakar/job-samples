/* Auto-update decision test set (demo). One invented Electron app ("Quillmere Notes") with a release feed across
   stable, beta and alpha channels and four platform/arch targets, and eight installed clients with hard cases planted
   on purpose: a plain update, the 1.10.0 vs 1.9.0 ordering trap, a 2.0.0-beta.10 vs 2.0.0-beta.2 prerelease trap, a
   beta user who should take a newer stable, a staged rollout edge (bucket equal to the percentage), a release pulled
   after publish, a minimum OS version and a missing platform artifact. Each client is marked by hand with the right
   decision and reasons. A release (a fixed rule set) decides each client; the tool scores wrong updates, missed
   updates and wrong reasons, and explains each decision with the feed entry it came from. All data is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const ALL = ["mac-arm64", "mac-x64", "win-x64", "linux-x64"];

  // Invented release feed. rollout = percent of buckets (0 to 99) that may take it; minOs per OS family.
  const FEED = {
    app: "Quillmere Notes",
    releases: [
      { id: "rel-9101", version: "1.9.0", channel: "stable", date: "2026-08-04", rollout: 100, pulled: false, minOs: { mac: "11.0", win: "10.0.17763" }, artifacts: ALL },
      { id: "rel-9102", version: "1.10.0", channel: "stable", date: "2026-09-15", rollout: 100, pulled: false, minOs: { mac: "11.0", win: "10.0.17763" }, artifacts: ALL },
      { id: "rel-9103", version: "1.10.1", channel: "stable", date: "2026-10-02", rollout: 100, pulled: false, minOs: { mac: "11.0", win: "10.0.17763" }, artifacts: ALL },
      { id: "rel-9104", version: "1.10.2", channel: "stable", date: "2026-10-20", rollout: 100, pulled: true, minOs: { mac: "11.0", win: "10.0.17763" }, artifacts: ALL },
      { id: "rel-9105", version: "2.0.0-beta.2", channel: "beta", date: "2026-11-03", rollout: 100, pulled: false, minOs: { mac: "13.0", win: "10.0.19041" }, artifacts: ["mac-arm64", "mac-x64", "win-x64"] },
      { id: "rel-9106", version: "2.0.0-beta.10", channel: "beta", date: "2026-11-24", rollout: 100, pulled: false, minOs: { mac: "13.0", win: "10.0.19041" }, artifacts: ["mac-arm64", "mac-x64", "win-x64"] },
      { id: "rel-9107", version: "2.0.0", channel: "stable", date: "2026-12-09", rollout: 40, pulled: false, minOs: { mac: "13.0", win: "10.0.19041" }, artifacts: ["mac-arm64", "mac-x64", "win-x64"] },
      { id: "rel-9108", version: "2.1.0-alpha.1", channel: "alpha", date: "2026-12-18", rollout: 100, pulled: false, minOs: { mac: "13.0", win: "10.0.19041" }, artifacts: ["mac-arm64", "mac-x64", "win-x64"] }
    ]
  };
  const FEED_TEXT = JSON.stringify(FEED, null, 1);

  // Installed clients, each marked by hand: target version (or "none") and the set of reasons.
  const CLIENTS = [
    { id: "C1", tag: "plain update", version: "1.10.0", channel: "stable", platform: "win-x64", os: "10.0.22631", bucket: 12, gold: { target: "2.0.0", reasons: ["newest"] } },
    { id: "C2", tag: "1.10.0 vs 1.9.0", version: "1.10.0", channel: "stable", platform: "linux-x64", os: "6.8", bucket: 20, gold: { target: "1.10.1", reasons: ["no-artifact", "pulled"] } },
    { id: "C3", tag: "staged rollout edge", version: "1.10.1", channel: "stable", platform: "mac-arm64", os: "14.2", bucket: 40, gold: { target: "none", reasons: ["pulled", "rollout"] } },
    { id: "C4", tag: "minimum OS", version: "1.10.0", channel: "stable", platform: "mac-x64", os: "12.6", bucket: 8, gold: { target: "1.10.1", reasons: ["min-os", "pulled"] } },
    { id: "C5", tag: "beta user, newer stable", version: "2.0.0-beta.10", channel: "beta", platform: "win-x64", os: "10.0.22631", bucket: 33, gold: { target: "2.0.0", reasons: ["newest"] } },
    { id: "C6", tag: "beta.10 vs beta.2", version: "2.0.0-beta.2", channel: "beta", platform: "mac-arm64", os: "14.2", bucket: 90, gold: { target: "2.0.0-beta.10", reasons: ["rollout"] } },
    { id: "C7", tag: "alpha past stable", version: "2.0.0", channel: "alpha", platform: "mac-arm64", os: "13.1", bucket: 50, gold: { target: "2.1.0-alpha.1", reasons: ["newest"] } },
    { id: "C8", tag: "missing artifact", version: "1.10.1", channel: "stable", platform: "linux-x64", os: "6.8", bucket: 64, gold: { target: "none", reasons: ["no-artifact", "pulled"] } }
  ];

  // Semver 2.0.0 precedence: numeric core, then a release ranks above its prereleases, then identifiers one by one
  // (numeric ones compared as numbers and below alphanumeric ones; a longer list wins a tie).
  function parse(v) {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v).trim());
    return m ? { core: [+m[1], +m[2], +m[3]], pre: m[4] ? m[4].split(".") : [] } : null;
  }
  function cmpSemver(a, b, strPre) {
    const x = parse(a), y = parse(b);
    if (!x || !y) return 0;
    for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1;
    if (!x.pre.length || !y.pre.length) return x.pre.length === y.pre.length ? 0 : x.pre.length ? -1 : 1;
    for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
      const p = x.pre[i], q = y.pre[i];
      if (p === undefined) return -1;
      if (q === undefined) return 1;
      const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q);
      if (!strPre && pn && qn) { if (+p !== +q) return +p < +q ? -1 : 1; continue; }
      if (!strPre && pn !== qn) return pn ? -1 : 1;
      if (p !== q) return p < q ? -1 : 1;
    }
    return 0;
  }
  const cmpLexical = (a, b) => (a === b ? 0 : a < b ? -1 : 1);
  const cmpOs = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i] || 0, q = y[i] || 0; if (p !== q) return p < q ? -1 : 1; } return 0; };

  const OPTIONS = {
    cmp: [["semver", "Full semver order (numeric prerelease ids)"], ["strpre", "Semver core, prerelease ids as text"], ["lexical", "Compare version strings as text"]],
    channel: [["ladder", "Beta takes stable too, alpha takes all"], ["strict", "Each channel sees only its own releases"]],
    pulled: [["skip", "Skip pulled releases"], ["ignore", "Ignore the pulled flag"]],
    rollout: [["lt", "In rollout when bucket < percent"], ["lte", "In rollout when bucket <= percent"], ["top", "In rollout when bucket >= 100 minus percent"]],
    minos: [["check", "Check minimum OS version"], ["ignore", "No minimum OS check"]],
    artifact: [["check", "Need an artifact for the platform"], ["ignore", "No artifact check"]]
  };
  const LABEL = { cmp: "Version order", channel: "Channels", pulled: "Pulled releases", rollout: "Staged rollout", minos: "Minimum OS", artifact: "Platform artifact" };
  const RELEASES = {
    "Release A": { cmp: "lexical", channel: "ladder", pulled: "skip", rollout: "lte", minos: "check", artifact: "check" },
    "Release B": { cmp: "strpre", channel: "ladder", pulled: "skip", rollout: "top", minos: "ignore", artifact: "check" }
  };
  const custom = { cmp: "semver", channel: "ladder", pulled: "skip", rollout: "lt", minos: "check", artifact: "check" };
  const LADDER = { stable: ["stable"], beta: ["stable", "beta"], alpha: ["stable", "beta", "alpha"] };

  // Decide one client: walk feed entries newer than the installed version, newest first; take the first that passes
  // every check. Reasons = why each newer, visible entry above the chosen one was skipped ("newest" or "up-to-date" if none).
  function decide(cl, feed, o) {
    const cmp = o.cmp === "lexical" ? cmpLexical : (a, b) => cmpSemver(a, b, o.cmp === "strpre");
    const fam = cl.platform.split("-")[0], seen = o.channel === "ladder" ? LADDER[cl.channel] || [cl.channel] : [cl.channel];
    const cands = (feed.releases || []).filter((r) => seen.includes(r.channel) && cmp(r.version, cl.version) > 0).sort((a, b) => cmp(b.version, a.version));
    const reasons = new Set(), trail = [];
    for (const r of cands) {
      let why = null;
      if (o.pulled === "skip" && r.pulled) why = "pulled";
      else if (o.artifact === "check" && !(r.artifacts || []).includes(cl.platform)) why = "no-artifact";
      else if (o.minos === "check" && r.minOs && r.minOs[fam] && cmpOs(cl.os, r.minOs[fam]) < 0) why = "min-os";
      else if (!(o.rollout === "lte" ? cl.bucket <= r.rollout : o.rollout === "top" ? cl.bucket >= 100 - r.rollout : cl.bucket < r.rollout)) why = "rollout";
      trail.push({ r, why });
      if (!why) return { target: r.version, entry: r.id, reasons: reasons.size ? [...reasons].sort() : ["newest"], trail };
      reasons.add(why);
    }
    return { target: "none", entry: "none", reasons: reasons.size ? [...reasons].sort() : ["up-to-date"], trail };
  }
  // Score: wrong update (updates to the wrong version, or updates when it should stay), missed update, wrong reasons.
  function score(cl, d) {
    const g = cl.gold;
    const kind = d.target === g.target ? (d.reasons.join() === g.reasons.join() ? "ok" : "reason") : d.target === "none" ? "missed" : "wrong";
    return { kind, ok: kind === "ok" };
  }
  const runAll = (o, feed) => CLIENTS.map((c) => { const d = decide(c, feed || FEED, o); return { c, d, s: score(c, d) }; });
  const API = { FEED, CLIENTS, RELEASES, OPTIONS, custom, decide, score, runAll, cmpSemver, cmpOs };
  if (typeof module === "object" && module) module.exports = API;

  const WHY = { pulled: "pulled after publish", "no-artifact": "no artifact for this platform", "min-os": "OS below the minimum", rollout: "bucket outside the staged rollout", newest: "newest eligible release", "up-to-date": "already on the newest release" };
  const KIND = { ok: ["good", "right"], reason: ["warn", "wrong reason"], missed: ["bad", "missed update"], wrong: ["bad", "wrong update"] };
  let ver = "Release A", sel = "C2", feed = FEED, feedErr = "";
  function render() {
    $("tdu-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("tdu-custom").style.display = ver === "Custom" ? "" : "none";
    const o = ver === "Custom" ? custom : RELEASES[ver], R = runAll(o, feed), A = runAll(RELEASES["Release A"], feed);
    const n = (k) => R.filter((r) => r.s.kind === k).length, ok = n("ok");
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("tdu-stats").innerHTML = st("Decisions fully right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Wrong updates", n("wrong"), n("wrong") ? "bad" : "good", "wrong version or should stay") + st("Missed updates", n("missed"), n("missed") ? "bad" : "good", "stayed when it should update") + st("Wrong reasons", n("reason"), n("reason") ? "warn" : "good", "right version, wrong explanation");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.c.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.c.id);
    $("tdu-reg").textContent = (feed !== FEED ? "Edited feed in use; hand-marked answers assume the original feed. " : "") + (ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.join(", ") || "none"}; worse on ${worse.join(", ") || "none"}.`);
    const rows = R.map((r) => { const k = KIND[r.s.kind]; return `<tr data-k="${r.c.id}" style="cursor:pointer${r.c.id === sel ? ";font-weight:600" : ""}"><td>${r.c.id}</td><td>${esc(r.c.tag)}</td><td class="mono">${esc(r.c.version)}</td><td>${r.c.channel}</td><td class="mono">${r.c.platform}</td><td class="mono">${esc(r.c.os)}</td><td>${r.c.bucket}</td><td class="mono">${esc(r.d.target)}</td><td class="mono">${esc(r.c.gold.target)}</td><td><span class="pill ${k[0]}">${k[1]}</span></td></tr>`; }).join("");
    $("tdu-list").innerHTML = `<div class="tdu-wrap"><table style="min-width:760px"><thead><tr><th>Client</th><th>Case</th><th>Installed</th><th>Channel</th><th>Platform</th><th>OS</th><th>Bucket</th><th>Decision</th><th>Hand-marked</th><th>Verdict</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    const x = R.find((q) => q.c.id === sel), c = x.c, d = x.d;
    const trail = d.trail.length ? d.trail.map((t) => `<tr><td class="mono">${esc(t.r.id)}</td><td class="mono">${esc(t.r.version)}</td><td>${esc(t.r.channel)}</td><td>${t.r.rollout}%</td><td>${t.why ? '<span class="pill bad">skip</span> ' + esc(WHY[t.why]) : '<span class="pill good">take</span>'}</td></tr>`).join("") : `<tr><td colspan="5">No feed entry newer than ${esc(c.version)} on the channels this client sees.</td></tr>`;
    $("tdu-detail").innerHTML = `<div class="label">${c.id}: ${esc(c.tag)}</div><p class="small">Installed ${esc(c.version)} on ${c.channel}, ${c.platform}, OS ${esc(c.os)}, rollout bucket ${c.bucket}.</p>
      <p><b>${d.target === "none" ? "No update" : "Update to " + esc(d.target) + " from feed entry " + esc(d.entry)}</b>. Reasons: ${d.reasons.map((r) => esc(WHY[r] || r)).join("; ")}.</p>
      <p class="small">Hand-marked: ${c.gold.target === "none" ? "no update" : "update to " + esc(c.gold.target)}; reasons: ${c.gold.reasons.map((r) => esc(WHY[r])).join("; ")}.</p>
      <div class="tdu-wrap"><table style="min-width:480px"><thead><tr><th>Entry</th><th>Version</th><th>Channel</th><th>Rollout</th><th>Check</th></tr></thead><tbody>${trail}</tbody></table></div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("tdu-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tdu-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("tdu-feed").value = FEED_TEXT;
    $("tdu-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("tdu-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("tdu-c-" + k).onchange = () => { custom[k] = $("tdu-c-" + k).value; render(); }));
    $("tdu-run").onclick = () => {
      try { const f = JSON.parse($("tdu-feed").value); if (!f || !Array.isArray(f.releases)) throw new Error("the feed needs a releases array"); feed = f; $("tdu-ferr").textContent = "Feed re-run with " + f.releases.length + " entries."; }
      catch (err) { $("tdu-ferr").textContent = "Feed not used: " + err.message; }
      render();
    };
    $("tdu-reset").onclick = () => { $("tdu-feed").value = FEED_TEXT; feed = FEED; $("tdu-ferr").textContent = "Original feed restored."; render(); };
    render();
  });
})();
