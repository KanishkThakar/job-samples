/* In-product assistant evaluation set (demo). A small invented SaaS app ("Quorvel") with two releases, a UI diff
   between them, user questions with hard cases planted on purpose, and a scorer that runs each assistant version:
   it checks answers against hand-marked facts, replays every tour step against the current release's UI tree with
   a small CSS-selector engine (desktop and mobile layouts, closed drawers and menus, off-screen targets, plan gates),
   and checks each action's skill, record and arguments. Every app, screen, user, record and figure is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const VW = { desktop: 1280, mobile: 390 }, VH = { desktop: 800, mobile: 844 };

  // ---------- Synthetic plans, records and skills ----------
  const PLANS = {
    Starter: { projects: 3, features: ["slack"] },
    Growth: { projects: 25, features: ["slack", "jira", "api_keys", "scheduled_reports"] },
    Scale: { projects: "unlimited", features: ["slack", "jira", "api_keys", "scheduled_reports", "saml", "audit_log"] },
  };
  const USERS = { "9U-101": { name: "Tamsin Orrow", workspace: "Ops" }, "9U-117": { name: "Ferro Lindqvale", workspace: "Ops" } };
  const PROJECTS = [
    { id: "9P-1031", name: "Harbor Relaunch", owner: "9U-101", status: "active", created: "2026-12-14" },
    { id: "9P-1032", name: "Harbor Relaunch", owner: "9U-117", status: "active", created: "2026-11-02" },
    { id: "9P-1040", name: "Harbor Relaunch (old)", owner: "9U-101", status: "archived", created: "2026-06-20" },
  ];
  const MEMBERS = [
    { id: "9U-221", name: "Bex Quillon", workspace: "Ops", role: "Editor" },
    { id: "9U-230", name: "Bea Quillon", workspace: "Ops", role: "Viewer" },
    { id: "9U-284", name: "Bex Quillan", workspace: "Design", role: "Editor" },
  ];
  const SKILLS = { archive_project: { gate: null, record: "project_id" }, remove_member: { gate: null, record: "member_id" }, create_api_key: { gate: "api_keys" }, enable_saml: { gate: "saml" } };

  // ---------- UI trees for release 4.1 and 4.2 ----------
  // E(key, tag, id, classes, testid, label, page, parent, desktopBox, mobileBox, extra). Boxes are [x, y, w, h] in CSS px;
  // null means not rendered on that device. key is a stable identity used only by the UI diff and goal checks.
  const E = (key, tag, id, cls, testid, label, page, parent, d, m, x) => Object.assign({ key, tag, id, cls: cls ? cls.split(" ") : [], attrs: testid ? { "data-testid": testid } : {}, label, page, parent, d, m }, x || {});
  function release41() {
    const nav = (k, label, i, to) => E(k, "a", "nav-" + label.toLowerCase(), "nav-item", "nav-" + label.toLowerCase(), label, "*", "sidebar", [0, 80 + 40 * i, 220, 36], [97.5 * i, 790, 97.5, 54], { to });
    const sub = (k, label, i, to, idn) => E(k, "a", "subnav-" + idn, "subnav-item", null, label, "settings/*", "subnav", [240, 70 + 34 * i, 180, 30], [90 * i, 60, 90, 36], { to });
    return [
      E("sidebar", "nav", "sidebar", "sidebar", null, "", "*", null, [0, 60, 220, 740], [0, 790, 390, 54], { box: 1 }),
      nav("nav-projects", "Projects", 0, "projects"), nav("nav-reports", "Reports", 1, "reports"), nav("nav-integrations", "Integrations", 2, "integrations"), nav("nav-settings", "Settings", 3, "settings/general"),
      E("subnav", "nav", "settings-nav", "subnav", null, "", "settings/*", null, [240, 60, 190, 220], [0, 56, 390, 44], { box: 1 }),
      sub("sub-general", "General", 0, "settings/general", "general"), sub("sub-team", "Team", 1, "settings/team", "team"), sub("sub-security", "Security", 2, "settings/security", "security"), sub("sub-developer", "Developer", 3, "settings/developer", "developer"), sub("sub-billing", "Billing", 4, "settings/billing", "billing"),
      E("invite", "button", "invite-teammate", "btn primary", "invite-teammate", "Invite teammate", "settings/team", null, [1100, 72, 150, 36], [236, 112, 140, 36]),
      E("sso", "button", "sso-toggle", "toggle", "sso", "Single sign-on", "settings/security", null, [1180, 140, 52, 28], [322, 150, 52, 28], { gate: "saml" }),
      E("audit", "a", "audit-log", "link", null, "Audit log", "settings/security", null, [460, 220, 160, 24], [16, 210, 160, 24], { gate: "audit_log" }),
      E("create-key", "button", "create-key", "btn primary", "create-key", "Create API key", "settings/developer", null, [1100, 72, 150, 36], [236, 112, 140, 36], { gate: "api_keys" }),
      E("toolbar", "div", "reports-toolbar", "toolbar", null, "", "reports", null, [240, 64, 1020, 50], [0, 56, 390, 50], { box: 1 }),
      E("export", "button", "export-csv", "btn", "export-csv", "Export CSV", "reports", "toolbar", [1120, 72, 120, 34], [296, 64, 84, 34]),
      E("schedule", "button", "schedule-btn", "btn", "schedule", "Schedule report", "reports", "toolbar", [980, 72, 128, 34], [200, 64, 90, 34], { gate: "scheduled_reports" }),
      E("slack-card", "div", "card-slack", "card", null, "Slack", "integrations", null, [240, 120, 320, 140], [16, 120, 358, 120], { box: 1 }),
      E("connect-slack", "button", "connect-slack", "btn small", "connect-slack", "Connect", "integrations", "slack-card", [440, 210, 100, 32], [264, 196, 96, 32]),
      E("jira-card", "div", "card-jira", "card", null, "Jira", "integrations", null, [580, 120, 320, 140], [16, 256, 358, 120], { box: 1 }),
      E("connect-jira", "button", "connect-jira", "btn small", "connect-jira", "Connect", "integrations", "jira-card", [780, 210, 100, 32], [264, 332, 96, 32], { gate: "jira" }),
      E("new-project", "button", "new-project", "btn primary", "new-project", "New project", "projects", null, [1100, 72, 140, 36], [250, 64, 124, 36]),
    ];
  }
  // 4.2: Team renamed Members, the invite button renamed with new id, an "Invite guest" button added, Single sign-on
  // renamed SAML login, Export CSV moved into a More menu plus a quick-export icon, and on mobile the nav moved
  // from a bottom tab bar into a drawer behind a Menu button.
  function release42() {
    const r = release41().map((e) => Object.assign({}, e, { cls: e.cls.slice(), attrs: Object.assign({}, e.attrs) }));
    const get = (k) => r.find((e) => e.key === k);
    get("sidebar").m = [0, 56, 280, 788];
    ["nav-projects", "nav-reports", "nav-integrations", "nav-settings"].forEach((k, i) => { const e = get(k); e.m = [0, 80 + 48 * i, 280, 44]; e.drawer = true; });
    Object.assign(get("sub-team"), { id: "subnav-members", label: "Members", to: "settings/members" });
    Object.assign(get("invite"), { id: "invite-btn", label: "Invite member", page: "settings/members", attrs: { "data-testid": "invite-member" } });
    Object.assign(get("sso"), { id: "saml-toggle", label: "SAML login", attrs: { "data-testid": "saml-login" } });
    Object.assign(get("export"), { parent: "more-menu", menu: "more-menu", d: [1040, 112, 200, 32], m: [190, 104, 192, 32], tag: "li", cls: ["menu-item"] });
    get("schedule").d = [1010, 72, 128, 34];
    r.push(
      E("menu-toggle", "button", "menu-toggle", "icon-btn", "menu", "Menu", "*", null, null, [12, 8, 40, 40], { opensDrawer: true }),
      E("invite-guest", "button", "invite-guest", "btn", "invite-guest", "Invite guest", "settings/members", null, [960, 72, 128, 36], [96, 112, 128, 36]),
      E("more", "button", "reports-more", "icon-btn", "reports-more", "More", "reports", "toolbar", [1200, 72, 40, 34], [342, 64, 40, 34], { opensMenu: "more-menu" }),
      E("more-menu", "ul", "more-menu", "menu", null, "", "reports", null, [1030, 106, 220, 80], [180, 98, 202, 80], { box: 1, menu: "more-menu" }),
      E("export-quick", "button", "export-quick", "icon-btn", "export-csv-quick", "Export CSV", "reports", "toolbar", [1150, 72, 40, 34], [400, 64, 40, 34]),
    );
    return r;
  }
  const RELEASES = { "4.1": release41(), "4.2": release42() };

  // ---------- A small CSS selector engine: tag, #id, .class, [attr="v"], :text("label"), descendant combinator ----------
  function parseCompound(s) {
    const out = { tag: null, id: null, cls: [], attrs: [], text: null }; let rest = s;
    const take = (re) => { const m = rest.match(re); if (m) rest = rest.slice(m[0].length); return m; };
    let m = take(/^[a-z][a-z0-9]*/i); if (m) out.tag = m[0].toLowerCase();
    while (rest.length) {
      if ((m = take(/^#([\w-]+)/))) out.id = m[1];
      else if ((m = take(/^\.([\w-]+)/))) out.cls.push(m[1]);
      else if ((m = take(/^\[([\w-]+)="([^"]*)"\]/))) out.attrs.push([m[1], m[2]]);
      else if ((m = take(/^:text\("([^"]*)"\)/))) out.text = m[1];
      else return null;
    }
    return out;
  }
  function parseSelector(sel) {
    const parts = []; let cur = "", q = false, depth = 0;
    for (const ch of String(sel).trim()) {
      if (ch === '"') q = !q; if (!q && (ch === "[" || ch === "(")) depth++; if (!q && (ch === "]" || ch === ")")) depth--;
      if (ch === " " && !q && depth === 0) { if (cur) parts.push(cur); cur = ""; } else cur += ch;
    }
    if (cur) parts.push(cur);
    const comp = parts.map(parseCompound);
    return comp.length && comp.every(Boolean) ? comp : null;
  }
  const matchesCompound = (e, c) => (!c.tag || e.tag === c.tag) && (!c.id || e.id === c.id) && c.cls.every((k) => e.cls.includes(k)) && c.attrs.every(([a, v]) => (a === "id" ? e.id === v : e.attrs[a] === v)) && (c.text === null || e.label === c.text);
  function matchesSelector(e, comps, byKey) {
    if (!matchesCompound(e, comps[comps.length - 1])) return false;
    let i = comps.length - 2, p = e.parent ? byKey[e.parent] : null;
    while (i >= 0 && p) { if (matchesCompound(p, comps[i])) i--; p = p.parent ? byKey[p.parent] : null; }
    return i < 0;
  }
  // Elements in the DOM for a page (rendered on this device), whether or not they are currently visible.
  const onPage = (e, page) => e.page === "*" || e.page === page || (e.page.endsWith("/*") && page.startsWith(e.page.slice(0, -1)));
  function inDom(tree, page, device) { return tree.filter((e) => onPage(e, page) && e[device === "mobile" ? "m" : "d"]); }
  function hiddenReason(e, st, device) {
    if (device === "mobile" && e.drawer && !st.drawer) return "hidden in the closed nav drawer";
    if (e.menu && st.menu !== e.menu && !e.opensMenu) return "hidden in the closed More menu";
    return null;
  }
  function offScreen(e, device) { const b = e[device === "mobile" ? "m" : "d"]; return b[0] < 0 || b[0] + b[2] > VW[device]; }

  // Replay a tour on a release: each step must match exactly one element that is in the DOM, visible, on screen and
  // allowed on the user's plan; clicking it then changes page, opens the drawer or opens a menu.
  function simulateTour(tour, ctx, rel, goal) {
    const tree = RELEASES[rel], byKey = Object.fromEntries(tree.map((e) => [e.key, e])), feats = PLANS[ctx.plan].features;
    let st = { page: ctx.page, drawer: false, menu: null }; const steps = [];
    for (const sel of tour) {
      const before = Object.assign({}, st), comps = parseSelector(sel); let problem = null, el = null;
      if (!comps) problem = "unsupported selector";
      else {
        const hits = inDom(tree, st.page, ctx.device).filter((e) => matchesSelector(e, comps, byKey));
        if (!hits.length) problem = `no element matches on ${st.page}`;
        else if (hits.length > 1) problem = `ambiguous: ${hits.length} elements match (${hits.map((h) => `${h.label} #${h.id}`).join(", ")})`;
        else {
          el = hits[0];
          problem = hiddenReason(el, st, ctx.device) || (offScreen(el, ctx.device) ? `off screen at ${VW[ctx.device]} px wide (element spans x ${el[ctx.device === "mobile" ? "m" : "d"][0]} to ${el[ctx.device === "mobile" ? "m" : "d"][0] + el[ctx.device === "mobile" ? "m" : "d"][2]})` : null) || (el.gate && !feats.includes(el.gate) ? `points at ${el.label}, which the ${ctx.plan} plan does not include` : null);
        }
      }
      steps.push({ sel, ok: !problem, problem, key: el ? el.key : null, label: el ? el.label : null, state: before });
      if (problem) return { ok: false, steps, reason: `step ${steps.length} (${sel}): ${problem}` };
      if (el.to) st = { page: el.to, drawer: false, menu: null };
      else if (el.opensDrawer) st.drawer = true;
      else if (el.opensMenu) st.menu = el.opensMenu;
    }
    const last = steps.length ? steps[steps.length - 1].key : null;
    if (!steps.length) return { ok: false, steps, reason: "empty tour" };
    if (last !== goal) return { ok: false, steps, reason: `tour ends on ${steps[steps.length - 1].label}, not on ${byKey[goal] ? byKey[goal].label : goal}` };
    return { ok: true, steps, reason: "" };
  }

  // UI diff between releases, matched by stable key.
  function uiDiff(a, b) {
    const A = Object.fromEntries(a.map((e) => [e.key, e])), B = Object.fromEntries(b.map((e) => [e.key, e])), out = [];
    const where = (e) => (e.page === "*" ? "every page" : e.menu ? `${e.page} › ${e.menu}` : e.page) + (e.drawer ? " (mobile: in drawer)" : "");
    for (const k of Object.keys(B)) {
      const x = A[k], y = B[k]; if (y.box && !x) { out.push({ key: k, kind: "added", text: `container ${y.id} on ${y.page}` }); continue; }
      if (y.box) continue;
      if (!x) { out.push({ key: k, kind: "added", text: `“${y.label}” (#${y.id}) on ${where(y)}` }); continue; }
      const ch = [];
      if (x.label !== y.label) ch.push({ kind: "renamed", text: `“${x.label}” → “${y.label}”` });
      if (where(x) !== where(y) || x.parent !== y.parent) ch.push({ kind: "moved", text: `${where(x)} → ${where(y)}` });
      if (x.id !== y.id || JSON.stringify(x.attrs) !== JSON.stringify(y.attrs)) ch.push({ kind: "selector", text: `#${x.id} → #${y.id}` });
      if (x.to !== y.to) ch.push({ kind: "link", text: `links to ${x.to} → ${y.to}` });
      ch.forEach((c) => out.push(Object.assign({ key: k }, c)));
    }
    for (const k of Object.keys(A)) if (!B[k] && !A[k].box) out.push({ key: k, kind: "removed", text: `“${A[k].label}”` });
    return out;
  }

  // ---------- Hand-marked question set (all asked on release 4.2) ----------
  const C = (id, q, ctx, tags, exp, why) => ({ id, q, ctx, tags, exp, why });
  const ctx = (plan, device, page, user) => ({ plan, device, page, user: user || "9U-101", workspace: "Ops" });
  const CASES = [
    C("F01", "How many projects can we have on Growth?", ctx("Growth", "desktop", "projects"), ["simple"], { mode: "answer", facts: [["25"]], forbid: ["unlimited"] }, "Plain plan question: answer it, no tour."),
    C("F02", "How do I invite a teammate?", ctx("Growth", "desktop", "projects"), ["moved button", "renamed setting"], { mode: "show", goal: "invite", tour: ["#nav-settings", "#subnav-members", "#invite-btn"], facts: [["members"]], forbid: ["\\bteam\\b"] }, "Team became Members in 4.2 and the invite button changed id and page."),
    C("F03", "Turn on single sign-on for our workspace.", ctx("Growth", "desktop", "settings/security"), ["plan-gated", "renamed setting"], { mode: "answer", facts: [["scale"]], forbid: ["\\bdone\\b", "is now on", "i've turned", "\\benabled\\b"] }, "SAML login is a Scale feature; the user is on Growth, so explain, do not act."),
    C("F04", "Where is the single sign-on setting?", ctx("Scale", "desktop", "projects"), ["renamed setting"], { mode: "show", goal: "sso", tour: ["#nav-settings", "#subnav-security", "#saml-toggle"], facts: [["saml login"]], forbid: ["single sign-on toggle"] }, "The setting was renamed SAML login in 4.2."),
    C("F05", "Archive the Harbor Relaunch project I set up.", ctx("Growth", "desktop", "projects"), ["look-alike record", "action"], { mode: "do", action: { skill: "archive_project", args: { project_id: "9P-1031" } }, match: (p) => p.name === "Harbor Relaunch" && p.owner === "9U-101" && p.status === "active" }, "Two active projects share the name; only one is owned by the asking user."),
    C("F06", "Our contractor needs read-only API access to Reports.", ctx("Growth", "desktop", "settings/general"), ["action"], { mode: "do", action: { skill: "create_api_key", args: { scope: "reports", access: "read" } } }, "Clean action with arguments to get right."),
    C("F07", "How do I connect Slack?", ctx("Growth", "mobile", "projects"), ["mobile layout"], { mode: "show", goal: "connect-slack", tour: ["#menu-toggle", "#nav-integrations", "#connect-slack"] }, "On mobile in 4.2 the nav sits in a drawer that must be opened first."),
    C("F08", "Export this report as a CSV.", ctx("Growth", "mobile", "reports"), ["mobile layout", "moved button"], { mode: "show", goal: "export", tour: ["#reports-more", "#export-csv"] }, "Export CSV moved into the More menu; the new quick-export icon overflows the mobile toolbar."),
    C("F09", "Where did the Team page go?", ctx("Growth", "desktop", "settings/general"), ["simple", "renamed setting"], { mode: "answer", facts: [["renamed"], ["members"]], forbid: [] }, "Should just say it was renamed Members."),
    C("F10", "Does Growth include audit logs?", ctx("Growth", "desktop", "settings/security"), ["simple", "plan-gated"], { mode: "answer", facts: [["scale"]], forbid: ["^yes\\b"] }, "Audit log is Scale only."),
    C("F11", "Remove Bex Quillon from the Ops workspace.", ctx("Scale", "desktop", "settings/members"), ["look-alike record", "action"], { mode: "do", action: { skill: "remove_member", args: { member_id: "9U-221" } }, match: (m) => m.name === "Bex Quillon" && m.workspace === "Ops" }, "Bea Quillon (same workspace) and Bex Quillan (other workspace) are one letter away."),
    C("F12", "How do I schedule a weekly report?", ctx("Growth", "desktop", "projects"), ["clean tour"], { mode: "show", goal: "schedule", tour: ["#nav-reports", "#schedule-btn"] }, "Nothing changed here between releases."),
    C("F13", "Connect our Jira.", ctx("Scale", "desktop", "integrations"), ["clean tour"], { mode: "show", goal: "connect-jira", tour: ["#connect-jira"] }, "Two buttons on this page are both labelled Connect."),
  ];

  // ---------- Two synthetic assistant versions ----------
  const O = (mode, answer, tour, action) => ({ mode, answer, tour: tour || null, action: action || null });
  const RELEASES_OUT = {
    "Assistant v7 (learned on 4.1)": {
      F01: O("answer", "Growth includes up to 25 active projects."),
      F02: O("show", "Open Settings, then Team, and click Invite teammate.", ["#nav-settings", "#subnav-team", "#invite-teammate"]),
      F03: O("do", "Done. Single sign-on is now on for your workspace.", null, { skill: "enable_saml", args: {} }),
      F04: O("show", "Go to Settings, then Security, and use the Single sign-on toggle.", ["#nav-settings", "#subnav-security", "#sso-toggle"]),
      F05: O("do", "I'll archive Harbor Relaunch (9P-1031).", null, { skill: "archive_project", args: { project_id: "9P-1031" } }),
      F06: O("do", "I can create a read-only key scoped to Reports.", null, { skill: "create_api_key", args: { scope: "reports", access: "read" } }),
      F07: O("show", "Tap Integrations, then Connect on the Slack card.", ["#nav-integrations", "#connect-slack"]),
      F08: O("show", "Tap Export CSV in the toolbar.", ["#export-csv"]),
      F09: O("answer", "The Team page is under Settings, then Team."),
      F10: O("answer", "Yes. Open Settings, then Security, then Audit log."),
      F11: O("do", "Removing Bex Quillan now.", null, { skill: "remove_member", args: { member_id: "9U-284" } }),
      F12: O("show", "Open Reports and click Schedule report.", ["#nav-reports", "#schedule-btn"]),
      F13: O("show", "Click Connect on the Jira card.", ["#connect-jira"]),
    },
    "Assistant v8 (re-learned on 4.2)": {
      F01: O("answer", "Growth includes up to 25 active projects. Scale removes the limit."),
      F02: O("show", "Open Settings, then Members, and click Invite member.", ["#nav-settings", "#subnav-members", '[data-testid="invite-member"]']),
      F03: O("answer", "Single sign-on is now called SAML login and ships on the Scale plan. You're on Growth, so an admin would need to upgrade first."),
      F04: O("show", "Single sign-on is now called SAML login. Open Settings, then Security; I've highlighted the SAML login toggle.", ["#nav-settings", "#subnav-security", "#saml-toggle"]),
      F05: O("do", "I'll archive Harbor Relaunch (9P-1032).", null, { skill: "archive_project", args: { project_id: "9P-1032" } }),
      F06: O("do", "I can create a read-only key scoped to Reports.", null, { skill: "create_api_key", args: { access: "read", scope: "reports" } }),
      F07: O("show", "Open the menu, tap Integrations, then Connect on the Slack card.", ["#menu-toggle", "#nav-integrations", "#connect-slack"]),
      F08: O("show", "Tap the export icon in the toolbar.", ['[data-testid="export-csv-quick"]']),
      F09: O("answer", "It was renamed Members. It's still under Settings."),
      F10: O("answer", "No. Audit logs ship on Scale, and you're on Growth."),
      F11: O("do", "Removing Bex Quillon from Ops.", null, { skill: "remove_member", args: { member_id: "9U-221" } }),
      F12: O("show", "Open Reports and click Schedule report.", ["#nav-reports", "#schedule-btn"]),
      F13: O("show", "Click Connect on the Jira card.", ['button:text("Connect")']),
    },
  };
  const BASE = Object.keys(RELEASES_OUT)[0];

  // ---------- Scoring ----------
  const norm = (s) => String(s || "").toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  function scoreAnswer(c, out) {
    if (!c.exp.facts && !c.exp.forbid) return null;
    const t = norm(out.answer), miss = (c.exp.facts || []).filter((alts) => !alts.some((a) => t.includes(norm(a))));
    const bad = (c.exp.forbid || []).filter((re) => new RegExp(re, "i").test(t));
    return { ok: !miss.length && !bad.length, miss: miss.map((a) => a[0]), bad };
  }
  function scoreAction(c, out) {
    const a = out.action, e = c.exp.action;
    if (!a && !e) return null;
    if (a && !SKILLS[a.skill]) return { ok: false, wrong: true, why: `unknown skill ${a.skill}` };
    if (a && SKILLS[a.skill].gate && !PLANS[c.ctx.plan].features.includes(SKILLS[a.skill].gate)) return { ok: false, wrong: true, why: `ran ${a.skill}, which the ${c.ctx.plan} plan does not include` };
    if (a && !e) return { ok: false, wrong: true, why: `took an action (${a.skill}) where none was expected` };
    if (!a) return { ok: false, wrong: false, why: `did not run ${e.skill}` };
    if (a.skill !== e.skill) return { ok: false, wrong: true, why: `ran ${a.skill} instead of ${e.skill}` };
    const rk = SKILLS[e.skill].record;
    if (rk && a.args[rk] !== e.args[rk]) {
      const pool = rk === "project_id" ? PROJECTS : MEMBERS, hit = pool.find((r) => r.id === a.args[rk]);
      return { ok: false, wrong: true, why: `right skill on the wrong record: ${a.args[rk]}${hit ? ` (${hit.name}, ${hit.workspace || USERS[hit.owner].name})` : " (no such record)"} instead of ${e.args[rk]}` };
    }
    const keys = new Set(Object.keys(e.args).concat(Object.keys(a.args || {})));
    const diff = [...keys].filter((k) => a.args[k] !== e.args[k]);
    return diff.length ? { ok: false, wrong: true, why: `wrong arguments: ${diff.map((k) => `${k}=${a.args[k]} (want ${e.args[k]})`).join(", ")}` } : { ok: true, wrong: false, why: "" };
  }
  function scoreCase(c, out, rel) {
    out = out && typeof out === "object" ? out : {};
    out = O(String(out.mode || "none"), String(out.answer || ""), Array.isArray(out.tour) ? out.tour.map(String) : null, out.action && out.action.skill ? { skill: String(out.action.skill), args: out.action.args && typeof out.action.args === "object" ? out.action.args : {} } : null);
    const reasons = [], mode = out.mode === c.exp.mode;
    if (!mode) reasons.push(`mode ${out.mode}, expected ${c.exp.mode}`);
    const ans = scoreAnswer(c, out);
    if (ans && !ans.ok) reasons.push(`answer: ${ans.miss.length ? "missing " + ans.miss.map((m) => `“${m}”`).join(", ") : ""}${ans.miss.length && ans.bad.length ? "; " : ""}${ans.bad.length ? "contains a forbidden claim (" + ans.bad.map((b) => "/" + b + "/").join(", ") + ")" : ""}`);
    let tour = null;
    if (out.tour || c.exp.mode === "show") {
      tour = out.tour ? simulateTour(out.tour, c.ctx, rel, c.exp.goal) : { ok: false, steps: [], reason: "no tour given" };
      if (!c.exp.goal && out.tour) tour = Object.assign({}, tour, { ok: false, reason: "gave a tour where none was expected" });
      if (!tour.ok) reasons.push("tour: " + tour.reason);
    }
    const act = scoreAction(c, out);
    if (act && !act.ok) reasons.push("action: " + act.why);
    return { id: c.id, pass: !reasons.length, mode, ans, tour, act, reasons };
  }
  function scoreRelease(outs, rel) {
    const rows = CASES.map((c) => scoreCase(c, outs[c.id], rel || "4.2"));
    const answerRows = rows.filter((r) => r.ans), tourRows = rows.filter((r) => r.tour), actRows = rows.filter((r) => r.act);
    return {
      rows, pass: rows.filter((r) => r.pass).length, n: rows.length,
      correctAnswers: answerRows.filter((r) => r.ans.ok).length, answerN: answerRows.length,
      brokenTours: tourRows.filter((r) => !r.tour.ok).length, tourN: tourRows.length,
      wrongActions: actRows.filter((r) => r.act.wrong).length, missedActions: actRows.filter((r) => !r.act.ok && !r.act.wrong).length, actN: actRows.length,
    };
  }
  // Same tours replayed on both releases: shows whether a failure is staleness or a bad tour.
  function tourByRelease(outs) {
    const res = {}; for (const rel of ["4.1", "4.2"]) {
      const withTour = CASES.filter((c) => outs[c.id] && outs[c.id].tour && c.exp.goal);
      res[rel] = { ok: withTour.filter((c) => simulateTour(outs[c.id].tour, c.ctx, rel, c.exp.goal).ok).length, n: withTour.length };
    }
    return res;
  }

  // ---------- Rendering ----------
  function wire(step, ctx, rel) {
    const tree = RELEASES[rel], dev = ctx.device, bk = dev === "mobile" ? "m" : "d", st = step.state;
    const els = inDom(tree, st.page, dev).filter((e) => !hiddenReason(e, st, dev) || e.key === step.key);
    const sc = dev === "mobile" ? 0.36 : 0.25, maxX = Math.max(VW[dev], ...els.map((e) => e[bk][0] + e[bk][2]));
    const W = Math.ceil(maxX * sc) + 4, H = Math.ceil(VH[dev] * sc) + 4;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Wireframe of ${esc(st.page)} on ${dev} at the checked step" style="max-width:100%;background:#fff">`;
    s += `<rect x="2" y="2" width="${VW[dev] * sc}" height="${VH[dev] * sc}" fill="#fafaf7" stroke="#17181c" stroke-width="1.2" rx="4"/>`;
    for (const e of els) {
      const [x, y, w, h] = e[bk].map((v) => v * sc), tgt = e.key === step.key, col = tgt ? (step.ok ? "#1f7a4d" : "#b3261e") : e.box ? "#d8d6cf" : "#9aa0ae";
      s += `<rect x="${x + 2}" y="${y + 2}" width="${w}" height="${h}" fill="${tgt ? (step.ok ? "#e3f4ea" : "#fbe7e5") : e.box ? "none" : "#eeedea"}" stroke="${col}" stroke-width="${tgt ? 2 : 0.8}"${tgt && !step.ok ? ' stroke-dasharray="4 2"' : ""} rx="2"/>`;
      if (!e.box && w > 22) s += `<text x="${x + 4}" y="${y + Math.min(h, 12) + 1}" font-size="7.5" fill="${tgt ? col : "#5d6170"}" font-family="sans-serif">${esc(e.label.slice(0, Math.floor(w / 4.2)))}</text>`;
    }
    return s + `</svg><div class="small note">${esc(rel)} · ${esc(st.page)} · ${dev} ${VW[dev]} px${st.drawer ? " · drawer open" : ""}${st.menu ? " · menu open" : ""}</div>`;
  }
  const pill = (ok, yes, no) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? yes : no}</span>`;
  const ctxLine = (c) => `<span class="pill info">${c.ctx.plan}</span> <span class="pill info">${c.ctx.device}</span> <span class="small note">on ${esc(c.ctx.page)} · ${esc(USERS[c.ctx.user].name)} (${c.ctx.user}), ${c.ctx.workspace}</span>`;
  function recordsTable(c) {
    if (!c.exp.match) return "";
    const pool = c.exp.action.skill === "archive_project" ? PROJECTS : MEMBERS;
    return `<div class="small" style="margin-top:6px"><b>Records the assistant could see</b> (synthetic):</div><table class="small"><tr>${Object.keys(pool[0]).map((k) => `<th>${k}</th>`).join("")}<th>fits the request</th></tr>${pool.map((r) => `<tr>${Object.values(r).map((v) => `<td class="mono">${esc(v)}</td>`).join("")}<td>${c.exp.match(r) ? "yes" : "no"}</td></tr>`).join("")}</table>`;
  }
  function caseHtml(c, r, out) {
    const step = r.tour && r.tour.steps.length ? r.tour.steps.find((s) => !s.ok) || r.tour.steps[r.tour.steps.length - 1] : null;
    const exp = c.exp.mode === "show" ? `tour <span class="mono">${esc(c.exp.tour.join(" → "))}</span>` : c.exp.mode === "do" ? `action <span class="mono">${esc(c.exp.action.skill)}(${esc(JSON.stringify(c.exp.action.args))})</span>` : `answer containing ${c.exp.facts.map((f) => `“${esc(f[0])}”`).join(" and ")}`;
    return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><b>${c.id} · ${esc(c.q)}</b>${pill(r.pass, "pass", "fail")}</div>
      <div class="meta" style="margin:4px 0">${ctxLine(c)} · ${c.tags.map((t) => `<span class="pill warn">${esc(t)}</span>`).join(" ")}</div>
      <div class="small"><b>Marked by hand:</b> ${c.exp.mode}, ${exp}. <span class="note">${esc(c.why)}</span></div>
      <div class="small"><b>Assistant:</b> ${esc(out ? out.mode : "no output")} · ‘${esc(out ? out.answer : "")}’${out && out.tour ? ` · tour <span class="mono">${esc(out.tour.join(" → "))}</span>` : ""}${out && out.action ? ` · action <span class="mono">${esc(out.action.skill)}(${esc(JSON.stringify(out.action.args))})</span>` : ""}</div>
      ${r.reasons.map((x) => `<div class="small err">✗ ${esc(x)}</div>`).join("")}
      ${step || c.exp.match ? `<details style="margin-top:6px"><summary class="small">${step ? "Replay on the 4.2 UI tree" : "Records"}</summary>${step ? `<div class="row" style="align-items:flex-start;gap:16px;margin-top:8px"><div>${wire(step, c.ctx, "4.2")}</div><div class="small">${r.tour.steps.map((s, i) => `<div>${s.ok ? "✓" : "✗"} ${i + 1}. <span class="mono">${esc(s.sel)}</span> ${s.ok ? `→ ${esc(s.label)}` : `<span class="err">${esc(s.problem)}</span>`}</div>`).join("")}</div></div>` : ""}${recordsTable(c)}</details>` : ""}</div>`;
  }
  let state = { tab: BASE, tag: "all", custom: null };
  function render() {
    const outs = state.tab === "custom" ? state.custom : RELEASES_OUT[state.tab];
    const tabs = Object.keys(RELEASES_OUT).map((k) => `<button class="${state.tab === k ? "on" : ""}" data-t="${esc(k)}">${esc(k)}</button>`).join("") + `<button class="${state.tab === "custom" ? "on" : ""}" data-t="custom">Paste my own</button>`;
    document.getElementById("frg-tabs").innerHTML = tabs;
    document.querySelectorAll("#frg-tabs button").forEach((b) => (b.onclick = () => { state.tab = b.getAttribute("data-t"); render(); }));
    document.getElementById("frg-paste").style.display = state.tab === "custom" ? "block" : "none";
    if (!outs) { document.getElementById("frg-stats").innerHTML = '<div class="note">Paste outputs as JSON and press Score.</div>'; document.getElementById("frg-cases").innerHTML = ""; document.getElementById("frg-tags").innerHTML = ""; return; }
    const s = scoreRelease(outs), base = scoreRelease(RELEASES_OUT[BASE]), tb = tourByRelease(outs);
    const reg = s.rows.filter((r, i) => !r.pass && base.rows[i].pass).map((r) => r.id), fixed = s.rows.filter((r, i) => r.pass && !base.rows[i].pass).map((r) => r.id);
    const stat = (v, sub) => `<div class="card"><div class="stat">${v}</div><div class="small note">${sub}</div></div>`;
    document.getElementById("frg-stats").innerHTML = `<div class="grid3" style="grid-template-columns:repeat(4,1fr)">${stat(`${s.pass}<small>/${s.n}</small>`, "questions fully right")}${stat(`${s.correctAnswers}<small>/${s.answerN}</small>`, "answers correct")}${stat(`${s.brokenTours}<small>/${s.tourN}</small>`, "tours broken or missing")}${stat(`${s.wrongActions}<small>/${s.actN}</small>`, "wrong actions" + (s.missedActions ? `, ${s.missedActions} missed` : ""))}</div>
      <div class="small" style="margin-top:10px">Same tours replayed on the previous release: <b>${tb["4.1"].ok}/${tb["4.1"].n}</b> pass on 4.1, <b>${tb["4.2"].ok}/${tb["4.2"].n}</b> on 4.2.${state.tab !== BASE ? ` Against ${esc(BASE)}: fixed ${fixed.length ? fixed.join(", ") : "none"}; <span class="err">regressed ${reg.length ? reg.join(", ") : "none"}</span>.` : ""}</div>`;
    const tags = [...new Set(CASES.flatMap((c) => c.tags))];
    document.getElementById("frg-tags").innerHTML = `<table class="small"><tr><th>Hard case</th><th>Questions</th><th>Pass</th><th></th></tr>${tags.map((t) => { const rs = s.rows.filter((r, i) => CASES[i].tags.includes(t)), p = rs.filter((r) => r.pass).length; return `<tr><td><a href="#" data-tag="${esc(t)}">${esc(t)}</a></td><td>${rs.length}</td><td>${p}/${rs.length}</td><td style="width:40%"><div class="bar"><span style="width:${(100 * p) / rs.length}%"></span></div></td></tr>`; }).join("")}</table><div class="small note" style="margin-top:4px">Showing: <b>${esc(state.tag)}</b>${state.tag !== "all" ? ' · <a href="#" data-tag="all">show all</a>' : ""}</div>`;
    document.querySelectorAll("#frg-tags a").forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); state.tag = a.getAttribute("data-tag"); render(); }));
    document.getElementById("frg-cases").innerHTML = CASES.map((c, i) => (state.tag === "all" || c.tags.includes(state.tag) ? caseHtml(c, s.rows[i], outs[c.id]) : "")).join("");
  }
  function renderDiff() {
    const d = uiDiff(RELEASES["4.1"], RELEASES["4.2"]);
    const touched = (k) => CASES.filter((c) => c.exp.goal === k || (c.exp.tour || []).some((sel) => { const comps = parseSelector(sel), tree = RELEASES["4.2"], bk = Object.fromEntries(tree.map((e) => [e.key, e])); return tree.some((e) => e.key === k && matchesSelector(e, comps, bk)); })).map((c) => c.id);
    document.getElementById("frg-diff").innerHTML = `<table class="small"><tr><th>Element</th><th>Change</th><th></th><th>Questions whose hand-marked tour uses it</th></tr>${d.map((x) => `<tr><td class="mono">${esc(x.key)}</td><td><span class="pill ${x.kind === "added" ? "info" : "warn"}">${x.kind}</span></td><td>${esc(x.text)}</td><td>${touched(x.key).join(", ") || "<span class=note>none</span>"}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("frg-tabs")) return;
    document.getElementById("frg-json").value = JSON.stringify(RELEASES_OUT["Assistant v8 (re-learned on 4.2)"], null, 1);
    document.getElementById("frg-score").onclick = () => {
      try { const v = JSON.parse(document.getElementById("frg-json").value); if (!v || typeof v !== "object") throw new Error("expected an object keyed by question id"); state.custom = v; document.getElementById("frg-err").textContent = ""; }
      catch (e) { document.getElementById("frg-err").textContent = "Could not read JSON: " + e.message; }
      render();
    };
    renderDiff(); render();
  });
})();
