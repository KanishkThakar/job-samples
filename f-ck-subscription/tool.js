/* Cross-app regression suite (demo). Eight small apps share one set of helpers: sign-in sessions, the bundle
   licence check, text cleaning, a length limit, time zone formatting, URL encoding and the status page cache.
   Each app has a main-path test plus hard cases planted on purpose (time zones, long non-English text, emoji,
   expired sessions, bundle versus single-app licences). A release is a set of shared-helper versions; the suite
   runs every app against it and lists which app broke and at which step. All users, text and data are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Shared helpers, each with the correct version and one plausible broken version.
  const OPTIONS = {
    session: [["keep", "expired session: ask to sign in, keep the draft"], ["silent", "expired session: report saved, drop the draft"]],
    licence: [["kind", "bundle grants every app"], ["list", "check the licence app list only"]],
    clean: [["keep", "keep every character"], ["bmp", "strip characters outside the basic plane"]],
    limit: [["chars", "cut at 500 characters"], ["bytes", "cut at 500 bytes"]],
    tz: [["invitee", "show the slot in the invitee's zone"], ["host", "show the slot in the host's zone"]],
    url: [["encode", "percent-encode every value"], ["ascii", "drop non-ASCII, then encode"]],
    cache: [["60", "status page cache 60 seconds"], ["86400", "status page cache 1 day"]],
  };
  const LABEL = { session: "Sign-in session", licence: "Licence check", clean: "Text cleaning", limit: "Length limit", tz: "Time zone format", url: "URL encoding", cache: "Status cache" };
  const RELEASES = {
    "Release A": { session: "keep", licence: "kind", clean: "keep", limit: "chars", tz: "host", url: "encode", cache: "60" },
    "Release B": { session: "keep", licence: "list", clean: "bmp", limit: "chars", tz: "invitee", url: "encode", cache: "60" },
  };

  // Standard UTC offsets in minutes for January (no daylight saving in effect for these zones then).
  const OFFSET = { "Europe/Paris": 60, "Asia/Kolkata": 330, "America/Chicago": -360 };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const utf8len = (ch) => { const c = ch.codePointAt(0); return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; };

  function helpers(cfg) {
    return {
      save(draft, sess) {
        if (!sess.expired) return { saved: draft, kept: true };
        return cfg.session === "keep" ? { saved: null, kept: true, signIn: true } : { saved: null, kept: false, reportedOk: true };
      },
      canOpen(lic, app) { return cfg.licence === "kind" ? lic.kind === "bundle" || lic.app === app : (lic.apps || [lic.app]).includes(app); },
      clean(s) { return cfg.clean === "keep" ? s : s.replace(/[\u{10000}-\u{10FFFF}]/gu, ""); },
      limit(s) {
        const cps = [...s];
        if (cfg.limit === "chars") return cps.slice(0, 500).join("");
        let b = 0, out = "";
        for (const ch of cps) { b += utf8len(ch); if (b > 500) break; out += ch; }
        return out;
      },
      slot(utcIso, host, invitee) {
        const zone = cfg.tz === "invitee" ? invitee : host, t = new Date(Date.parse(utcIso) + OFFSET[zone] * 60000);
        const p = (n) => String(n).padStart(2, "0");
        return `${t.getUTCDate()} ${MON[t.getUTCMonth()]} ${t.getUTCFullYear()}, ${p(t.getUTCHours())}:${p(t.getUTCMinutes())} ${zone}`;
      },
      link(base, params) {
        return base + "?" + Object.entries(params).map(([k, v]) => k + "=" + encodeURIComponent(cfg.url === "encode" ? v : v.replace(/[^\x00-\x7f]/g, ""))).join("&");
      },
      statusPage(builtAt, cachedText, freshText, viewAt) { return viewAt - builtAt < Number(cfg.cache) ? cachedText : freshText; },
    };
  }

  // Invented users and text. Non-English strings are written by the demo author and not native-checked.
  // The bundle record lists the apps that were in the bundle when it was bought; LimeQR joined later.
  const BUNDLE = { kind: "bundle", apps: ["MangoForm", "PeachCalendar", "GrapeLink", "GuavaTeam", "KiwiProof", "DurianStatus", "FigVote"], user: "ivo@example.com" }, SINGLE = { kind: "single", app: "GrapeLink", user: "rhea@example.com" };
  const HINDI = "नई टीम बोर्ड पर यह कार्ड अगले सप्ताह की ग्राहक सूची के लिए है ".repeat(10);
  const JAPANESE = "予約がとても簡単で、毎週の打ち合わせが楽になりました。".repeat(15);
  const sess = { expired: false }, expired = { expired: true };
  const sv = (r) => (r.saved !== null ? "saved: " + r.saved : r.signIn ? "sign-in asked, draft kept" : r.reportedOk ? "reported saved, draft lost" : "draft lost");
  const cp = (s) => [...s].length;
  const gate = (H, lic, app, then) => (H.canOpen(lic, app) ? then() : { step: "licence check", got: "locked out of " + app });

  const CASES = [
    { id: "mf-1", app: "MangoForm", tag: "main path", title: "Create a form, collect a plain answer", expected: "saved: Yes, Tuesday works",
      run: (H) => gate(H, BUNDLE, "MangoForm", () => ({ step: "save answer", got: sv(H.save(H.limit(H.clean("Yes, Tuesday works")), sess)) })) },
    { id: "mf-2", app: "MangoForm", tag: "emoji", title: "Answer with an emoji in it", expected: "saved: Love it 🍑 see you then",
      run: (H) => gate(H, BUNDLE, "MangoForm", () => ({ step: "save answer", got: sv(H.save(H.limit(H.clean("Love it 🍑 see you then")), sess)) })) },
    { id: "mf-3", app: "MangoForm", tag: "expired session", title: "Session expires while editing a form", expected: "sign-in asked, draft kept",
      run: (H) => ({ step: "save form draft", got: sv(H.save("Intake form v2", expired)) }) },
    { id: "pc-1", app: "PeachCalendar", tag: "main path", title: "Book a slot, host and invitee in the same zone", expected: "14 Jan 2027, 10:30 Europe/Paris",
      run: (H) => gate(H, BUNDLE, "PeachCalendar", () => ({ step: "confirmation email", got: H.slot("2027-01-14T09:30:00Z", "Europe/Paris", "Europe/Paris") })) },
    { id: "pc-2", app: "PeachCalendar", tag: "time zone", title: "Invitee in India books a host in Paris", expected: "14 Jan 2027, 15:00 Asia/Kolkata",
      run: (H) => gate(H, BUNDLE, "PeachCalendar", () => ({ step: "confirmation email", got: H.slot("2027-01-14T09:30:00Z", "Europe/Paris", "Asia/Kolkata") })) },
    { id: "pc-3", app: "PeachCalendar", tag: "time zone", title: "Invitee in Chicago, slot crosses midnight UTC", expected: "13 Jan 2027, 18:15 America/Chicago",
      run: (H) => gate(H, BUNDLE, "PeachCalendar", () => ({ step: "confirmation email", got: H.slot("2027-01-14T00:15:00Z", "Europe/Paris", "America/Chicago") })) },
    { id: "gl-1", app: "GrapeLink", tag: "main path", title: "Single-app buyer adds a link", expected: "saved: Book a call",
      run: (H) => gate(H, SINGLE, "GrapeLink", () => ({ step: "save link title", got: sv(H.save(H.clean("Book a call"), sess)) })) },
    { id: "gl-2", app: "GrapeLink", tag: "bundle licence", title: "Bundle buyer adds a link with an emoji title", expected: "saved: 🎧 New episode",
      run: (H) => gate(H, BUNDLE, "GrapeLink", () => ({ step: "save link title", got: sv(H.save(H.clean("🎧 New episode"), sess)) })) },
    { id: "gl-3", app: "GrapeLink", tag: "single licence", title: "Single-app GrapeLink buyer tries to open FigVote", expected: "locked out of FigVote",
      run: (H) => gate(H, SINGLE, "FigVote", () => ({ step: "licence check", got: "opened FigVote" })) },
    { id: "gt-1", app: "GuavaTeam", tag: "main path", title: "Move a card from New to Booked", expected: "saved: Booked",
      run: (H) => gate(H, BUNDLE, "GuavaTeam", () => ({ step: "save card column", got: sv(H.save("Booked", sess)) })) },
    { id: "gt-2", app: "GuavaTeam", tag: "long non-English", title: "Card with a long Hindi title (" + cp(HINDI) + " characters)", expected: "500 characters kept",
      run: (H) => gate(H, BUNDLE, "GuavaTeam", () => ({ step: "save card title", got: cp(H.limit(H.clean(HINDI))) + " characters kept" })) },
    { id: "gt-3", app: "GuavaTeam", tag: "expired session", title: "Session expires before a card move is saved", expected: "sign-in asked, draft kept",
      run: (H) => ({ step: "save card column", got: sv(H.save("Call done", expired)) }) },
    { id: "kp-1", app: "KiwiProof", tag: "main path", title: "Collect a plain testimonial", expected: "saved: Clear and quick to set up.",
      run: (H) => gate(H, BUNDLE, "KiwiProof", () => ({ step: "save testimonial", got: sv(H.save(H.limit(H.clean("Clear and quick to set up.")), sess)) })) },
    { id: "kp-2", app: "KiwiProof", tag: "long non-English", title: "Japanese testimonial (" + cp(JAPANESE) + " characters)", expected: cp(JAPANESE) + " characters kept",
      run: (H) => gate(H, BUNDLE, "KiwiProof", () => ({ step: "save testimonial", got: cp(H.limit(H.clean(JAPANESE))) + " characters kept" })) },
    { id: "kp-3", app: "KiwiProof", tag: "emoji", title: "Testimonial that ends in emoji", expected: "saved: Worth it 🙌🙌",
      run: (H) => gate(H, BUNDLE, "KiwiProof", () => ({ step: "save testimonial", got: sv(H.save(H.limit(H.clean("Worth it 🙌🙌")), sess)) })) },
    { id: "ds-1", app: "DurianStatus", tag: "main path", title: "Post an incident, first view of the page", expected: "Degraded: sign-in slow",
      run: (H) => gate(H, BUNDLE, "DurianStatus", () => ({ step: "public status page", got: H.statusPage(-1e9, "All systems operational", "Degraded: sign-in slow", 0) })) },
    { id: "ds-2", app: "DurianStatus", tag: "cache", title: "Incident posted 1 minute after the page was cached, viewed 5 minutes later", expected: "Degraded: sign-in slow",
      run: (H) => gate(H, BUNDLE, "DurianStatus", () => ({ step: "public status page", got: H.statusPage(0, "All systems operational", "Degraded: sign-in slow", 300) })) },
    { id: "ds-3", app: "DurianStatus", tag: "expired session", title: "Session expires while writing an incident update", expected: "sign-in asked, draft kept",
      run: (H) => ({ step: "save incident update", got: sv(H.save("Fix deployed, monitoring", expired)) }) },
    { id: "lq-1", app: "LimeQR", tag: "main path", title: "Make a QR code for a plain URL", expected: "https://menu.example/?table=12",
      run: (H) => gate(H, BUNDLE, "LimeQR", () => ({ step: "encode QR payload", got: H.link("https://menu.example/", { table: "12" }) })) },
    { id: "lq-2", app: "LimeQR", tag: "non-English", title: "QR code for a URL with an accented value", expected: "https://menu.example/?dish=cr%C3%A8me%20br%C3%BBl%C3%A9e",
      run: (H) => gate(H, BUNDLE, "LimeQR", () => ({ step: "encode QR payload", got: H.link("https://menu.example/", { dish: "crème brûlée" }) })) },
    { id: "lq-3", app: "LimeQR", tag: "bundle licence", title: "Bundle buyer opens LimeQR for the first time", expected: "opened LimeQR",
      run: (H) => gate(H, BUNDLE, "LimeQR", () => ({ step: "licence check", got: "opened LimeQR" })) },
    { id: "fv-1", app: "FigVote", tag: "main path", title: "Cast a vote on a request", expected: "saved: +1 Dark mode",
      run: (H) => gate(H, BUNDLE, "FigVote", () => ({ step: "save vote", got: sv(H.save("+1 " + H.clean("Dark mode"), sess)) })) },
    { id: "fv-2", app: "FigVote", tag: "emoji", title: "Vote on a request titled with an emoji", expected: "saved: +1 🌙 Dark mode",
      run: (H) => gate(H, BUNDLE, "FigVote", () => ({ step: "save vote", got: sv(H.save("+1 " + H.clean("🌙 Dark mode"), sess)) })) },
    { id: "fv-3", app: "FigVote", tag: "bundle licence", title: "Bundle buyer opens the FigVote board", expected: "opened FigVote",
      run: (H) => gate(H, BUNDLE, "FigVote", () => ({ step: "licence check", got: "opened FigVote" })) },
  ];
  const APPS = ["MangoForm", "PeachCalendar", "GrapeLink", "GuavaTeam", "KiwiProof", "DurianStatus", "LimeQR", "FigVote"];
  const USES = { MangoForm: ["licence", "clean", "limit", "session"], PeachCalendar: ["licence", "tz"], GrapeLink: ["licence", "clean", "session"], GuavaTeam: ["licence", "limit", "session"],
    KiwiProof: ["licence", "clean", "limit", "session"], DurianStatus: ["licence", "cache", "session"], LimeQR: ["licence", "url"], FigVote: ["licence", "clean", "session"] };

  function runSuite(cfg) {
    const H = helpers(cfg);
    return CASES.map((c) => { const r = c.run(H); return { c, step: r.step, got: r.got, ok: r.got === c.expected }; });
  }

  let rel = "Release A", custom = Object.assign({}, RELEASES["Release B"]), onlyBad = false;
  const cfgOf = (r) => (r === "Custom" ? custom : RELEASES[r]);

  function render() {
    $("fqk-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((r) => `<button class="${r === rel ? "on" : ""}" data-r="${r}">${r}</button>`).join("");
    $("fqk-custom").style.display = rel === "Custom" ? "" : "none";
    const cfg = cfgOf(rel), res = runSuite(cfg), base = runSuite(RELEASES["Release A"]);
    const fails = res.filter((x) => !x.ok), broken = APPS.filter((a) => res.some((x) => x.c.app === a && !x.ok));
    const changed = Object.keys(LABEL).filter((k) => cfg[k] !== RELEASES["Release A"][k]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("fqk-stats").innerHTML = stat(`${res.length - fails.length}<small> / ${res.length}</small>`, "tests passed", fails.length)
      + stat(`${broken.length}<small> / ${APPS.length}</small>`, broken.length === 1 ? "app broken" : "apps broken", broken.length)
      + stat(fails.length, fails.length === 1 ? "failing test" : "failing tests", fails.length)
      + `<div class="card"><div class="stat" style="color:var(--muted)">${changed.length}</div><div class="small note">shared helpers changed since Release A</div></div>`;
    if (rel === "Release A") $("fqk-reg").textContent = "Release A is the build that is live now; other releases are compared with it.";
    else {
      const fixed = res.filter((x, i) => x.ok && !base[i].ok).map((x) => x.c.id), broke = res.filter((x, i) => !x.ok && base[i].ok).map((x) => x.c.id);
      $("fqk-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; newly breaks <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("fqk-apps").innerHTML = APPS.map((a) => {
      const xs = res.filter((x) => x.c.app === a), p = xs.filter((x) => x.ok).length;
      return `<div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><b class="small">${a}</b><span class="pill ${p === xs.length ? "good" : "bad"}">${p}/${xs.length}</span></div><div class="bar" style="margin-top:8px"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div></div>`;
    }).join("");
    const lines = fails.length ? ["Pre-deploy run: " + rel + "  BLOCKED", ""].concat(fails.map((x) => `FAIL  ${x.c.app.padEnd(13)} ${x.c.id}  at "${x.step}"\n      expected: ${x.c.expected}\n      got:      ${x.got}`))
      : ["Pre-deploy run: " + rel + "  OK to deploy", "", `All ${res.length} tests across ${APPS.length} apps passed.`];
    $("fqk-report").textContent = lines.join("\n");
    $("fqk-cases").innerHTML = res.filter((x) => !onlyBad || !x.ok).map((x) => `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b class="small">${x.c.id} · ${esc(x.c.app)} · ${esc(x.c.title)}</b><span><span class="pill info">${esc(x.c.tag)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
      <div class="meta">step: ${esc(x.step)}</div><div class="small mono" style="overflow-wrap:anywhere">expected: ${esc(x.c.expected)}<br>got: ${esc(x.got)}</div></div>`).join("") || '<p class="note">No failing tests for this release.</p>';
  }
  function renderStatic() {
    $("fqk-custom").innerHTML = `<div class="label">Pick each shared helper version</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="fqk-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const keys = Object.keys(LABEL);
    $("fqk-matrix").innerHTML = `<table><thead><tr><th>App</th>${keys.map((k) => `<th>${LABEL[k]}</th>`).join("")}</tr></thead><tbody>${APPS.map((a) => `<tr><td><b>${a}</b></td>${keys.map((k) => `<td>${USES[a].includes(k) ? "uses" : ""}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("fqk-tabs").onclick = (e) => { const r = e.target.getAttribute && e.target.getAttribute("data-r"); if (r) { rel = r; render(); } };
    $("fqk-filter").onchange = () => { onlyBad = $("fqk-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("fqk-c-" + k).onchange = () => { custom[k] = $("fqk-c-" + k).value; render(); }));
    render();
  });
})();
