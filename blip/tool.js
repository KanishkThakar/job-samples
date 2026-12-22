/* Bulk ad launch regression test suite (demo). Invented creative folders, a copy sheet and launch templates for an
   invented brand, modelled as plain ad specs, not real ad accounts. Fourteen cases carry hard cases planted on
   purpose: a 16:9 video sent to a 9:16 placement, file names with an emoji and with a non-English letter, a deleted
   Post ID, a partnership ad without permission, a Drive folder shared with the wrong account, a copy sheet in a
   different order from the folder, two ad set budget splits that do not divide evenly into cents, and plain launches.
   Each case is marked with the expected result. Each release is a set of launcher behaviours; one run shows which ads
   would launch, be blocked with a reason, fail quietly or launch wrong. Brand, files, creators and IDs are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s === null || s === undefined ? "(no value)" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const money = (cents) => "$" + (cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  // Invented sandbox setup for the invented brand Corvelle Outdoor.
  const LAUNCHER = "launcher@corvelle-ads.example";
  const FOLDERS = {
    "Winter drop": { source: "Drive", sharedWith: LAUNCHER },
    "Spring UGC": { source: "Dropbox", sharedWith: LAUNCHER },
    "Retailer cuts": { source: "Drive", sharedWith: "media@colbrae-retail.example" },
  };
  const DELETED_POSTS = ["9170000000000004"];
  const PERMISSIONS = ["creator_pellabrook"];
  const DEFAULT_COPY = "Winter drop: built for the cold";
  // Copy sheet for Spring UGC, keyed by file name, in the order the sheet was typed.
  const SHEET = [["tote_ugc_b_4x5", "Tote B: the bag that holds a week"], ["tote_ugc_a_4x5", "Tote A: one bag, every commute"], ["über_bundle_4x5", "Bundle: three packs, one price"]];
  // Placement rules: a simplified placeholder, not any platform's published spec.
  const PLACE = { Feed: ["1:1", "4:5"], "Stories and Reels": ["9:16"] };

  // Ads. assets = [file, ratio]. expect = the hand-marked expected result.
  const ADS = [
    { id: "A01", folder: "Winter drop", assets: [["hoodie_red_1x1.mp4", "1:1"], ["hoodie_red_9x16.mp4", "9:16"]], place: ["Feed", "Stories and Reels"], tag: "plain launch, auto-matched pair", expect: "launch" },
    { id: "A02", folder: "Winter drop", assets: [["hoodie_blue_16x9.mp4", "16:9"]], place: ["Stories and Reels"], tag: "wrong aspect ratio", expect: "block: no 9:16 asset for Stories and Reels" },
    { id: "A03", folder: "Winter drop", assets: [["\u{1F525}sale_final_9x16.mp4", "9:16"]], place: ["Stories and Reels"], tag: "emoji in file name", expect: "launch" },
    { id: "A04", folder: "Spring UGC", assets: [["über_bundle_4x5.mp4", "4:5"]], place: ["Feed"], tag: "non-English letter in file name", expect: "launch" },
    { id: "A05", folder: "Spring UGC", assets: [["tote_ugc_a_4x5.mp4", "4:5"]], place: ["Feed"], tag: "copy sheet order", expect: "launch" },
    { id: "A06", folder: "Spring UGC", assets: [["tote_ugc_b_4x5.mp4", "4:5"]], place: ["Feed"], tag: "copy sheet order", expect: "launch" },
    { id: "A07", folder: "Winter drop", post: "9170000000000004", place: ["Feed"], tag: "deleted Post ID", expect: "block: Post ID 9170000000000004 no longer exists" },
    { id: "A08", folder: "Winter drop", post: "9170000000000011", place: ["Feed"], tag: "plain Post ID", expect: "launch" },
    { id: "A09", folder: "Winter drop", assets: [["pellabrook_trail_4x5.mp4", "4:5"]], partner: "creator_pellabrook", place: ["Feed"], tag: "partnership ad", expect: "launch" },
    { id: "A10", folder: "Winter drop", assets: [["tovenhal_camp_9x16.mp4", "9:16"]], partner: "creator_tovenhal", place: ["Stories and Reels"], tag: "partnership without permission", expect: "block: no partnership permission from creator_tovenhal" },
    { id: "A11", folder: "Retailer cuts", assets: [["retailer_cut_1x1.jpg", "1:1"]], place: ["Feed"], tag: "Drive folder shared wrong", expect: "block: folder Retailer cuts is shared with media@colbrae-retail.example, not the launcher" },
    { id: "A12", folder: "Winter drop", assets: [["winter_flatlay_4x5.jpg", "4:5"]], place: ["Feed"], tag: "plain launch", expect: "launch" },
  ];
  // Launch templates with ad set budgets (daily, cents).
  const BUDGETS = [
    { id: "B01", campaign: "Winter drop creative test", total: 25000, sets: ["Broad", "Lookalike 2%", "Retargeting 30d"], tag: "budget split", expect: "launch" },
    { id: "B02", campaign: "Evergreen UGC", total: 9999, sets: ["Broad", "Interest stack", "Lookalike 1%", "Retargeting 7d"], tag: "budget split", expect: "launch" },
  ];

  const OPTIONS = {
    aspect: [["check", "Check every placement has a fitting ratio"], ["off", "Do not check"]],
    names: [["safe", "Drop emoji, keep letters in any script"], ["raw", "Use file names as they are"], ["ascii", "Keep only A to Z, 0 to 9, _ and -"]],
    post: [["check", "Look up Post IDs before launch"], ["off", "Do not check"]],
    partner: [["check", "Check partnership permission"], ["off", "Do not check"]],
    drive: [["check", "Check folder sharing first"], ["off", "Do not check"]],
    copy: [["name", "Match sheet rows by file name"], ["row", "Match sheet rows by row order"]],
    budget: [["cents", "Split in cents, spread the leftover cents"], ["round", "Round each ad set to the cent"]],
  };
  const LABEL = { aspect: "Aspect ratio", names: "File names", post: "Post IDs", partner: "Partnership ads", drive: "Drive and Dropbox", copy: "Copy sheet", budget: "Budget split" };
  const RELEASES = {
    "Release 1": { aspect: "off", names: "raw", post: "check", partner: "off", drive: "off", copy: "name", budget: "round" },
    "Release 2": { aspect: "check", names: "safe", post: "check", partner: "check", drive: "check", copy: "row", budget: "cents" },
  };
  const custom = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, OPTIONS[k][0][0]]));

  const EMOJI = /\p{Extended_Pictographic}/u;
  function adName(file, cfg) {
    const base = file.replace(/\.[a-z0-9]+$/i, "");
    if (cfg.names === "ascii") return base.replace(/[^A-Za-z0-9_-]/g, "");
    if (cfg.names === "safe") return base.normalize("NFC").replace(/[^\p{L}\p{N}_-]/gu, "");
    return base;
  }
  const sortNames = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  // Copy for each Spring UGC ad: by name, or by sheet row against the folder sorted by name.
  function copyFor(ad, name, cfg) {
    if (ad.folder !== "Spring UGC") return DEFAULT_COPY;
    if (cfg.copy === "name") { const r = SHEET.find(([k]) => k === name); return r ? r[1] : DEFAULT_COPY; }
    const names = ADS.filter((a) => a.folder === "Spring UGC").map((a) => adName(a.assets[0][0], cfg)).sort(sortNames);
    const i = names.indexOf(name); return SHEET[i] ? SHEET[i][1] : DEFAULT_COPY;
  }
  const goldCopy = (ad) => { if (ad.folder !== "Spring UGC") return DEFAULT_COPY; const base = ad.assets[0][0].replace(/\.[a-z0-9]+$/i, ""); return SHEET.find(([k]) => k === base)[1]; };

  // One ad through the launcher. Returns {result, name, copy}.
  function launch(ad, cfg) {
    const F = FOLDERS[ad.folder];
    if (F.sharedWith !== LAUNCHER) return { result: cfg.drive === "check" ? `block: folder ${ad.folder} is shared with ${F.sharedWith}, not the launcher` : "fails quietly: 0 assets read from the folder" };
    if (ad.post) {
      if (DELETED_POSTS.includes(ad.post)) return { result: cfg.post === "check" ? `block: Post ID ${ad.post} no longer exists` : "fails quietly: Post ID not found at launch" };
      return { result: "launch", name: "post_" + ad.post, copy: "(copy from the existing post)" };
    }
    const file = ad.assets[0][0];
    if (cfg.names === "raw" && EMOJI.test(file)) return { result: "fails quietly: upload rejected the file name" };
    const name = adName(file, cfg);
    for (const p of ad.place) {
      if (!ad.assets.some(([, r]) => PLACE[p].includes(r))) {
        const ratios = ad.assets.map(([, r]) => r).join(", ");
        return { result: cfg.aspect === "check" ? `block: no ${PLACE[p].join(" or ")} asset for ${p}` : `launches wrong: ${ratios} video letterboxed in ${p}`, name };
      }
    }
    if (ad.partner && !PERMISSIONS.includes(ad.partner)) return { result: cfg.partner === "check" ? `block: no partnership permission from ${ad.partner}` : "fails quietly: partnership ad rejected at launch", name };
    const copy = copyFor(ad, name, cfg);
    if (copy !== goldCopy(ad)) return { result: `launches wrong: copy ‘${copy}’`, name, copy };
    return { result: "launch", name, copy };
  }

  // Budget split into whole cents.
  function split(b, cfg) {
    const n = b.sets.length;
    if (cfg.budget === "round") return b.sets.map(() => Math.round(b.total / n));
    const base = Math.floor(b.total / n), left = b.total - base * n;
    return b.sets.map((_, i) => base + (i < left ? 1 : 0));
  }
  function runBudget(b, cfg) {
    const parts = split(b, cfg), sum = parts.reduce((t, x) => t + x, 0);
    return { parts, sum, result: sum === b.total ? "launch" : `launches wrong: ad sets add to ${money(sum)} a day, template says ${money(b.total)}` };
  }

  const kindOf = (r) => r.split(":")[0];
  function evaluate(cfg) {
    const rows = ADS.map((a) => ({ c: a, out: launch(a, cfg) })).concat(BUDGETS.map((b) => ({ c: b, out: runBudget(b, cfg) })));
    rows.forEach((r) => (r.ok = r.out.result === r.c.expect));
    const count = (k) => rows.filter((r) => kindOf(r.out.result) === k).length;
    return { rows, passed: rows.filter((r) => r.ok).length, launched: count("launch"), blocked: count("block"), quiet: count("fails quietly"), wrong: count("launches wrong") };
  }

  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const pillOf = (r) => ({ launch: "good", block: "info", "fails quietly": "bad", "launches wrong": "bad" }[kindOf(r)]);

  function render() {
    $("blq-tabs").innerHTML = Object.keys(RELEASES).concat(["Custom"]).map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("blq-custom").style.display = ver === "Custom" ? "" : "none";
    const cfg = cfgOf(ver), R = evaluate(cfg), base = evaluate(RELEASES["Release 1"]);
    $("blq-stats").innerHTML = [
      ["Cases as expected", `${R.passed}<small> of ${R.rows.length}</small>`],
      ["Launched", `${R.launched}`],
      ["Blocked with a reason", `${R.blocked}`],
      ["Failed quietly or launched wrong", `${R.quiet + R.wrong}`],
    ].map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    if (ver === "Release 1") $("blq-reg").textContent = "Release 1 is the baseline for regressions.";
    else {
      const fixed = R.rows.filter((r, i) => r.ok && !base.rows[i].ok).map((r) => r.c.id), broke = R.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.c.id);
      $("blq-reg").textContent = `Against Release 1: fixed ${fixed.length} (${fixed.join(", ") || "none"}), newly broken ${broke.length} (${broke.join(", ") || "none"}).`;
    }
    const rows = R.rows.filter((r) => !onlyBad || !r.ok);
    const adRows = rows.filter((r) => !r.c.sets), bRows = rows.filter((r) => r.c.sets);
    $("blq-ads").innerHTML = adRows.length ? `<table><thead><tr><th>Ad</th><th>Source and assets</th><th>Placements</th><th>Expected</th><th>${esc(ver)}</th></tr></thead><tbody>${adRows.map((r) => {
      const a = r.c, src = a.post ? `Post ID ${a.post}` : a.assets.map(([f, ra]) => `${esc(f)} (${ra})`).join("<br>");
      return `<tr><td class="small"><b>${a.id}</b><br><span class="pill info">${esc(a.tag)}</span></td><td class="small">${esc(FOLDERS[a.folder].source)}: ${esc(a.folder)}<br><span class="mono">${src}</span>${a.partner ? `<br>Partner: ${esc(a.partner)}` : ""}</td><td class="small">${esc(a.place.join(", "))}</td>
        <td class="small">${esc(a.expect)}</td><td class="small"><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "as expected" : "differs"}</span> <span class="pill ${pillOf(r.out.result)}">${esc(kindOf(r.out.result))}</span><br>${esc(r.out.result)}${r.out.name ? `<br><span class="note mono">ad name ${esc(r.out.name)}</span>` : ""}</td></tr>`;
    }).join("")}</tbody></table>` : '<p class="note" style="padding:12px">Every ad launches as expected for this release.</p>';
    $("blq-budget").innerHTML = bRows.length ? bRows.map((r) => `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><b>${r.c.id} · ${esc(r.c.campaign)}: ${money(r.c.total)} a day over ${r.c.sets.length} ad sets</b><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "as expected" : "differs"}</span></div>
        <div class="blq-wrap"><table><tbody><tr>${r.c.sets.map((s) => `<th>${esc(s)}</th>`).join("")}<th>Sum</th></tr><tr>${r.out.parts.map((p) => `<td class="mono">${money(p)}</td>`).join("")}<td class="mono"><b>${money(r.out.sum)}</b></td></tr></tbody></table></div><p class="small" style="margin:4px 0 0">${esc(r.out.result)}</p></div>`).join("") : '<p class="note">Every budget split adds up for this release.</p>';
  }

  function renderStatic() {
    $("blq-custom").innerHTML = `<div class="label">Build your own launcher behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="blq-c-${k}" style="max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("blq-setup").innerHTML = `<div class="label">Sandbox setup</div><ul class="small" style="margin:0;padding-left:18px"><li>Launcher account: <span class="mono">${esc(LAUNCHER)}</span></li>${Object.entries(FOLDERS).map(([n, f]) => `<li>${esc(f.source)} folder ${esc(n)}: shared with <span class="mono">${esc(f.sharedWith)}</span></li>`).join("")}<li>Deleted Post IDs: ${esc(DELETED_POSTS.join(", "))}</li><li>Partnership permission granted by: ${esc(PERMISSIONS.join(", "))}</li><li>Placements: ${Object.entries(PLACE).map(([p, r]) => `${esc(p)} takes ${r.join(" or ")}`).join("; ")}</li></ul>`;
    $("blq-sheet").innerHTML = `<div class="label">Copy sheet for Spring UGC, in typed order</div><ol class="small" style="margin:0;padding-left:18px">${SHEET.map(([k, v]) => `<li><span class="mono">${esc(k)}</span>: ${esc(v)}</li>`).join("")}</ol><p class="note" style="margin:8px 0 0">Other folders use the template copy ‘${esc(DEFAULT_COPY)}’. Brand, files and IDs are invented.</p>`;
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("blq-tabs")) return;
    renderStatic();
    $("blq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("blq-filter").onchange = () => { onlyBad = $("blq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("blq-c-" + k).onchange = () => { custom[k] = $("blq-c-" + k).value; render(); }));
    render();
  });
})();
