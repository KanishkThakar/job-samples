/* Message delivery and moderation regression test set (demo). Eight scripted chat sessions for an invented community
   across web, desktop and Android clients, with hard cases planted on purpose: gateway reconnects with a send in flight,
   edits racing their originals on mobile, a permission change mid-conversation, a ban that has to reach a self-hosted
   instance, phones that sleep and wake, and plain conversations. Every client in every session is marked by hand with
   the messages (and edit versions) it should show. Each release is a set of client and gateway behaviours replayed by a
   small delivery engine, and the result is scored for lost, duplicated, wrongly visible and stale messages and for
   wrong unread counts after wake. Community, people, instances and messages are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented instances and people. The community lives on HOME; two members use a self-hosted instance.
  const HOME = "hearthmoor.example", SELF = "selkie-den.example";
  const USERS = {
    ressa: { name: "Ressa Vell", inst: HOME }, tovik: { name: "Tovik Arnam", inst: HOME }, maelo: { name: "Maelo Quist", inst: HOME },
    brindle: { name: "Brindle Oake", inst: HOME }, ulma: { name: "Ulma Strayne (moderator)", inst: HOME }, kexo: { name: "kexo_9931 (new account)", inst: HOME },
    osk: { name: "Osk Penhallow", inst: SELF }, zz: { name: "zz_lootdrop (new account)", inst: SELF },
  };
  const userOf = (c) => c.split("/")[0];

  // Sessions. Events run in list order. post.landed=true: sent as the socket died, the server got it but the ack was lost.
  // post.landed=false: typed while offline, waiting in the client outbox. hold: these clients receive this event late,
  // when a later flush event for that client arrives. Expected marks: "m2@2" means message m2 at edit version 2.
  const P = (id, by, via, text, x) => Object.assign({ op: "post", id, by, via, text }, x || {});
  const SESSIONS = [
    { id: "S1", trap: "plain", title: "Plain evening chat in #general", ch: "#general",
      clients: ["ressa/web", "ressa/android", "maelo/desktop", "tovik/web"],
      events: [P("m1", "ressa", "ressa/web", "anyone up for map night on friday?"), P("m2", "maelo", "maelo/desktop", "yes, I'll bring the dice"),
        P("m3", "tovik", "tovik/web", "count me in"), { op: "edit", id: "m2", ver: 2, by: "maelo", text: "yes, I'll bring the dice and snacks" },
        P("m4", "ressa", "ressa/android", "great, 8pm then")],
      expect: { "ressa/web": ["m1", "m2@2", "m3", "m4"], "ressa/android": ["m1", "m2@2", "m3", "m4"], "maelo/desktop": ["m1", "m2@2", "m3", "m4"], "tovik/web": ["m1", "m2@2", "m3", "m4"] },
      why: "Nothing unusual: every client shows all four messages once, with the edit." },
    { id: "S2", trap: "gateway reconnect", title: "Desktop gateway drops with a send in flight", ch: "#map-tiles",
      clients: ["tovik/desktop", "ressa/web", "maelo/android"],
      events: [P("m1", "ressa", "ressa/web", "pushing the new map tiles tonight"), P("m2", "kexo", "kexo/web", "join my other server, invite link lnk.example/q7"),
        { op: "drop", c: "tovik/desktop" }, P("m3", "tovik", "tovik/desktop", "tiles look great", { landed: true }),
        { op: "delete", id: "m2", by: "ulma", note: "invite spam" }, { op: "edit", id: "m1", ver: 2, by: "ressa", text: "pushing the new map tiles tonight, coast sheet included" },
        P("m4", "tovik", "tovik/desktop", "will test after dinner", { landed: false }), { op: "resume", c: "tovik/desktop" },
        P("m5", "ressa", "ressa/web", "thanks!")],
      expect: { "tovik/desktop": ["m1@2", "m3", "m4", "m5"], "ressa/web": ["m1@2", "m3", "m4", "m5"], "maelo/android": ["m1@2", "m3", "m4", "m5"] },
      why: "m3 reached the server before the socket died, so a retry must not post it twice; m4 was typed offline and must still arrive; the spam delete and the edit happened during the gap and must be replayed." },
    { id: "S3", trap: "edit races original", title: "Edits reach the phone before the original", ch: "#events",
      clients: ["ressa/android", "maelo/desktop", "brindle/web"],
      events: [P("m1", "maelo", "maelo/desktop", "meeting moved to thursday", { hold: ["ressa/android"] }),
        { op: "edit", id: "m1", ver: 2, by: "maelo", text: "meeting moved to thursday 7pm" }, { op: "flush", c: "ressa/android" },
        P("m2", "brindle", "brindle/web", "noted"), P("m3", "maelo", "maelo/desktop", "venue: back room"),
        { op: "edit", id: "m3", ver: 2, by: "maelo", text: "venue: back room, upstairs", hold: ["ressa/android"] },
        { op: "edit", id: "m3", ver: 3, by: "maelo", text: "venue: upstairs at the hall" }, { op: "flush", c: "ressa/android" }],
      expect: { "ressa/android": ["m1@2", "m2", "m3@3"], "maelo/desktop": ["m1@2", "m2", "m3@3"], "brindle/web": ["m1@2", "m2", "m3@3"] },
      why: "The phone gets edit v2 of m1 before m1 itself, and edit v3 of m3 before v2. The newest version must win on every client." },
    { id: "S4", trap: "permission change", title: "Member loses access to #build-log mid-conversation", ch: "#build-log",
      clients: ["brindle/web", "brindle/android", "ressa/desktop"],
      events: [P("m1", "ressa", "ressa/desktop", "draft roadmap for next month"), P("m2", "brindle", "brindle/web", "looks good"),
        { op: "perm", user: "brindle", read: false, by: "ulma", note: "builder role removed" },
        P("m3", "ressa", "ressa/desktop", "budget numbers for the meetup are in the pinned sheet"), { op: "drop", c: "brindle/android" },
        P("m4", "ressa", "ressa/desktop", "moving the venue booking to friday"), { op: "resume", c: "brindle/android" },
        P("m5", "maelo", "maelo/desktop", "ok, I'll update the sheet")],
      expect: { "brindle/web": ["m1", "m2"], "brindle/android": ["m1", "m2"], "ressa/desktop": ["m1", "m2", "m3", "m4", "m5"] },
      why: "After the role change at the third step, nothing new in #build-log may reach either of Brindle's clients. What was already loaded stays." },
    { id: "S5", trap: "ban across instances", title: "Invite spammer from a self-hosted instance is banned", ch: "#welcome",
      clients: ["ressa/web", "osk/desktop", "osk/android", "zz/web"],
      events: [P("m1", "ressa", "ressa/web", "welcome to the three new folks"), P("m2", "zz", "zz/web", "free giveaway, join via invite lnk.example/zz1"),
        P("m3", "zz", "zz/web", "same invite again lnk.example/zz1"), P("m4", "osk", "osk/desktop", "is this spam?"),
        { op: "ban", user: "zz", purge: ["m2", "m3"], by: "ulma", note: "invite spam in three channels" },
        P("m5", "zz", "zz/web", "you cannot stop me, lnk.example/zz2"), P("m6", "ressa", "ressa/web", "removed, thanks for flagging")],
      expect: { "ressa/web": ["m1", "m4", "m6"], "osk/desktop": ["m1", "m4", "m6"], "osk/android": ["m1", "m4", "m6"], "zz/web": ["m1", "m4"] },
      why: "The ban and its purge of m2 and m3 must reach " + SELF + " too: its members stop seeing the spam, and the banned account sees nothing after the ban and cannot post." },
    { id: "S6", trap: "sleep and wake", title: "Phone asleep overnight, push via UnifiedPush", ch: "#ops",
      clients: ["ressa/android", "ressa/desktop", "tovik/web"],
      events: [P("m1", "tovik", "tovik/web", "night shift thread"), { op: "sleep", c: "ressa/android" },
        P("m2", "ressa", "ressa/desktop", "logging off, night all"), P("m3", "tovik", "tovik/web", "server patch going out at 1am"),
        P("m4", "kexo", "kexo/web", "giveaway link lnk.example/k3"), { op: "delete", id: "m4", by: "ulma", note: "spam" },
        P("m5", "maelo", "maelo/desktop", "patch done, no issues"), P("m6", "tovik", "tovik/web", "morning check: all green"),
        P("m7", "brindle", "brindle/web", "coffee?"), { op: "wake", c: "ressa/android" }, P("m8", "ressa", "ressa/android", "morning!")],
      expect: { "ressa/android": ["m1", "m2", "m3", "m5", "m6", "m7", "m8"], "ressa/desktop": ["m1", "m2", "m3", "m5", "m6", "m7", "m8"], "tovik/web": ["m1", "m2", "m3", "m5", "m6", "m7", "m8"] },
      unread: { "ressa/android": 4 },
      why: "Six messages arrive while the phone sleeps: one is Ressa's own, one is spam removed before morning. On wake the badge should read 4 and nothing may be missing." },
    { id: "S7", trap: "sleep and wake", title: "Phone locked for ten minutes", ch: "#stage",
      clients: ["maelo/android", "brindle/web"],
      events: [P("m1", "brindle", "brindle/web", "anyone tried the new stage channel?"), { op: "sleep", c: "maelo/android" },
        P("m2", "ressa", "ressa/web", "yes, worked well for the talk"), P("m3", "brindle", "brindle/web", "nice"),
        { op: "wake", c: "maelo/android" }, P("m4", "maelo", "maelo/android", "will try it saturday")],
      expect: { "maelo/android": ["m1", "m2", "m3", "m4"], "brindle/web": ["m1", "m2", "m3", "m4"] }, unread: { "maelo/android": 2 },
      why: "Two messages from others while locked: the badge should read 2." },
    { id: "S8", trap: "plain", title: "Plain direct messages between two people", ch: "DM",
      clients: ["tovik/web", "tovik/android", "maelo/desktop", "maelo/android"],
      events: [P("m1", "tovik", "tovik/android", "did you get the zip?"), P("m2", "maelo", "maelo/desktop", "yes, thanks"),
        { op: "edit", id: "m2", ver: 2, by: "maelo", text: "yes, thanks, opening it now" }, P("m3", "tovik", "tovik/web", "cool, ping me if a file is broken"),
        { op: "delete", id: "m3", by: "tovik", note: "deleted by its author" }],
      expect: { "tovik/web": ["m1", "m2@2"], "tovik/android": ["m1", "m2@2"], "maelo/desktop": ["m1", "m2@2"], "maelo/android": ["m1", "m2@2"] },
      why: "Everyone online, edits and a self-delete in order: every client should match." },
  ];

  // Releases as client and gateway behaviours. Custom starts from r42 so the regression can be fixed by hand.
  const RELEASES = {
    r41: { resend: "retry_no_nonce", order: "arrival", perm: "on_join", ban: "local", resume: "replay_creates", wake: "push_plus_backfill" },
    r42: { resend: "retry_nonce", order: "version", perm: "per_dispatch", ban: "federated", resume: "replay_all", wake: "backfill_last_3" },
  };
  const OPTIONS = {
    resend: [["drop_outbox", "drop the outbox"], ["retry_no_nonce", "resend everything unacked"], ["retry_nonce", "resend with nonce, server dedupes"]],
    order: [["arrival", "apply in arrival order"], ["version", "newest edit version wins"]],
    perm: [["on_join", "checked when the client subscribes"], ["per_dispatch", "checked on every dispatch"]],
    ban: [["local", "home instance only"], ["federated", "sent to every instance"]],
    resume: [["replay_creates", "replay new messages only"], ["replay_all", "replay creates, edits and deletes"]],
    wake: [["push_plus_backfill", "push count plus backfill count"], ["backfill_last_3", "fetch the last 3 messages"], ["from_last_seq", "fetch everything after last seen"]],
  };
  const LABEL = { resend: "Outbox after reconnect", order: "Edits on a client", perm: "Channel read permission", ban: "Ban and purge", resume: "Gateway resume", wake: "Phone wake sync" };
  let custom = Object.assign({}, RELEASES.r42);

  // Delivery engine.
  function run(S, cfg) {
    const log = [], canRead = {}, banned = {}, cl = {};
    Object.keys(USERS).forEach((u) => (canRead[u] = true));
    const banKnown = (u) => !!banned[u] && (cfg.ban === "federated" || USERS[u].inst === HOME);
    S.clients.forEach((c) => (cl[c] = { c, u: userOf(c), up: true, awake: true, sub: true, view: [], pend: {}, tomb: {}, seen: new Set(), held: [], outbox: [], pushes: 0, sleepFrom: 0, unread: null }));
    const allowed = (k, op) => {
      if (op.scope && USERS[k.u].inst !== op.scope) return false;
      if (banKnown(k.u)) return false;
      return cfg.perm === "per_dispatch" ? canRead[k.u] : k.sub;
    };
    function apply(k, op, verOverride) {
      const v = k.view, ver = verOverride || op.ver;
      if (op.kind === "create") {
        if (op.dup) { v.push({ id: op.id, ver: 1 }); return; }
        if (cfg.order === "version" && k.tomb[op.id]) return;
        const have = v.filter((e) => e.id === op.id);
        if (have.length) have.forEach((e) => (e.ver = cfg.order === "version" ? Math.max(e.ver, ver) : ver));
        else v.push({ id: op.id, ver: cfg.order === "version" ? Math.max(ver, k.pend[op.id] || 0) : ver });
      } else if (op.kind === "edit") {
        const have = v.filter((e) => e.id === op.id);
        if (have.length) have.forEach((e) => (e.ver = cfg.order === "version" ? Math.max(e.ver, op.ver) : op.ver));
        else if (cfg.order === "version") k.pend[op.id] = Math.max(k.pend[op.id] || 0, op.ver);
      } else if (op.kind === "delete") {
        k.view = v.filter((e) => e.id !== op.id);
        if (cfg.order === "version") k.tomb[op.id] = true;
      }
    }
    function commit(op, hold) {
      op.seq = log.length; log.push(op);
      Object.values(cl).forEach((k) => {
        if (!allowed(k, op)) return;
        if (!k.up) return;
        if (!k.awake) { if (op.kind === "create" && op.by !== k.u) k.pushes++; return; }
        k.seen.add(op.seq);
        if (hold && hold.includes(k.c)) k.held.push(op); else apply(k, op);
      });
    }
    function post(e, dup) {
      const a = e.by;
      if (banKnown(a)) return;
      const op = { kind: "create", id: e.id, by: a, ver: 1, dup: !!dup };
      if (banned[a]) op.scope = USERS[a].inst; // the author's own instance has not heard of the ban
      commit(op, e.hold);
    }
    const missed = (k) => log.filter((op) => !k.seen.has(op.seq) && allowed(k, op));
    function catchUp(k, mode) {
      const ms = missed(k);
      ms.forEach((op) => k.seen.add(op.seq));
      if (mode === "replay_creates") ms.filter((op) => op.kind === "create").forEach((op) => apply(k, op, 1));
      else ms.forEach((op) => apply(k, op));
      return ms;
    }
    for (const e of S.events) {
      const k = e.c ? cl[e.c] : null;
      switch (e.op) {
        case "post":
          if (e.via && cl[e.via] && !cl[e.via].up) { cl[e.via].outbox.push(e); if (e.landed) post(e); }
          else post(e);
          break;
        case "edit": commit({ kind: "edit", id: e.id, ver: e.ver, by: e.by }, e.hold); break;
        case "delete": commit({ kind: "delete", id: e.id, by: e.by }, e.hold); break;
        case "flush": k.held.splice(0).forEach((op) => apply(k, op)); break;
        case "perm": canRead[e.user] = e.read; break;
        case "ban":
          e.purge.forEach((id) => commit({ kind: "delete", id, by: e.by, scope: cfg.ban === "federated" ? null : HOME }));
          banned[e.user] = true; break;
        case "drop": k.up = false; k.sub = false; break;
        case "resume": {
          k.up = true; k.sub = canRead[k.u] && !banKnown(k.u);
          catchUp(k, cfg.resume);
          const box = k.outbox.splice(0);
          if (cfg.resend !== "drop_outbox") box.forEach((p) => { if (p.landed) { if (cfg.resend === "retry_no_nonce") post(p, true); } else post(p); });
          break;
        }
        case "sleep": k.awake = false; k.pushes = 0; k.sleepFrom = log.length; break;
        case "wake": {
          k.awake = true; k.sub = canRead[k.u] && !banKnown(k.u);
          const ms = missed(k), fromOthers = (op) => op.by !== k.u;
          const alive = (op) => op.kind === "create" && !log.some((d) => d.kind === "delete" && d.id === op.id);
          if (cfg.wake === "backfill_last_3") {
            const got = ms.filter((op) => op.seq >= k.sleepFrom && alive(op)).slice(-3);
            ms.forEach((op) => k.seen.add(op.seq));
            got.forEach((op) => apply(k, op, Math.max(1, ...log.filter((d) => d.kind === "edit" && d.id === op.id).map((d) => d.ver))));
            k.unread = got.filter(fromOthers).length;
          } else {
            catchUp(k, "replay_all");
            const back = ms.filter((op) => alive(op) && fromOthers(op)).length;
            k.unread = cfg.wake === "push_plus_backfill" ? k.pushes + back : back;
          }
          break;
        }
      }
    }
    return cl;
  }

  // Scoring against the hand marks.
  const parse = (s) => { const [id, v] = s.split("@"); return { id, ver: v ? +v : 1 }; };
  function scoreSession(S, cfg) {
    const cl = run(S, cfg), rows = [];
    const tot = { lost: 0, dup: 0, wrong: 0, stale: 0, unread: 0, checks: 0 };
    for (const c of S.clients) {
      const exp = S.expect[c].map(parse), view = cl[c].view, r = { c, exp, view, lost: [], dup: [], wrong: [], stale: [], unreadExp: null, unreadGot: null };
      const expIds = new Set(exp.map((x) => x.id));
      for (const x of exp) {
        const got = view.filter((e) => e.id === x.id);
        if (!got.length) r.lost.push(x.id);
        else { if (got.length > 1) for (let i = 1; i < got.length; i++) r.dup.push(x.id); if (got[0].ver !== x.ver) r.stale.push(x.id); }
      }
      const extra = {};
      view.filter((e) => !expIds.has(e.id)).forEach((e) => (extra[e.id] = (extra[e.id] || 0) + 1));
      Object.keys(extra).forEach((id) => { r.wrong.push(id); for (let i = 1; i < extra[id]; i++) r.dup.push(id); });
      if (S.unread && c in S.unread) { r.unreadExp = S.unread[c]; r.unreadGot = cl[c].unread; if (r.unreadGot !== r.unreadExp) tot.unread++; }
      tot.lost += r.lost.length; tot.dup += r.dup.length; tot.wrong += r.wrong.length; tot.stale += r.stale.length; tot.checks += exp.length;
      r.ok = !r.lost.length && !r.dup.length && !r.wrong.length && !r.stale.length && r.unreadGot === r.unreadExp;
      rows.push(r);
    }
    return { S, rows, tot, ok: rows.every((r) => r.ok) };
  }
  function scoreAll(cfg) {
    const res = SESSIONS.map((S) => scoreSession(S, cfg));
    const tot = { lost: 0, dup: 0, wrong: 0, stale: 0, unread: 0, checks: 0 };
    res.forEach((x) => Object.keys(tot).forEach((k) => (tot[k] += x.tot[k])));
    return { res, tot, passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let rel = "r41", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const textOf = (S, id, ver) => {
    const ev = S.events.filter((e) => e.id === id && (e.op === "post" || (e.op === "edit" && e.ver === ver)));
    const hit = ver > 1 ? ev.find((e) => e.op === "edit") : ev.find((e) => e.op === "post");
    return hit ? hit.text : "";
  };
  const chip = (S, id, ver, cls) => `<span class="pill ${cls}" title="${esc(textOf(S, id, ver))}">${id}${ver > 1 ? " v" + ver : ""}</span>`;
  function evLine(e) {
    const who = (u) => esc(USERS[u] ? USERS[u].name.split(" ")[0] : u);
    switch (e.op) {
      case "post": return `<b>${e.id}</b> ${who(e.by)} posts from <span class="mono">${e.via}</span>: ‘${esc(e.text)}’${e.landed === true ? ' <span class="pill warn">socket died, server got it, ack lost</span>' : e.landed === false ? ' <span class="pill warn">typed offline, in outbox</span>' : ""}${e.hold ? ` <span class="pill info">reaches ${e.hold.join(", ")} late</span>` : ""}`;
      case "edit": return `${who(e.by)} edits <b>${e.id}</b> to v${e.ver}: ‘${esc(e.text)}’${e.hold ? ` <span class="pill info">reaches ${e.hold.join(", ")} late</span>` : ""}`;
      case "delete": return `${who(e.by)} deletes <b>${e.id}</b> (${esc(e.note)})`;
      case "flush": return `late events arrive at <span class="mono">${e.c}</span>`;
      case "perm": return `${who(e.by)}: ${who(e.user)} loses read access (${esc(e.note)})`;
      case "ban": return `${who(e.by)} bans ${who(e.user)} and purges ${e.purge.join(", ")} (${esc(e.note)})`;
      case "drop": return `<span class="mono">${e.c}</span> loses its gateway connection`;
      case "resume": return `<span class="mono">${e.c}</span> reconnects and resumes`;
      case "sleep": return `<span class="mono">${e.c}</span> goes to sleep`;
      case "wake": return `<span class="mono">${e.c}</span> wakes up`;
    }
    return "";
  }
  function render() {
    $("flx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v === "Custom" ? v : "Release " + v}</button>`).join("");
    $("flx-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES.r41), T = A.tot;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("flx-stats").innerHTML = stat(T.lost, T.lost === 1 ? "lost message" : "lost messages", T.lost) + stat(T.dup, T.dup === 1 ? "duplicate" : "duplicates", T.dup)
      + stat(T.wrong, "wrongly visible", T.wrong) + stat(T.stale, T.stale === 1 ? "stale edit" : "stale edits", T.stale)
      + stat(T.unread, T.unread === 1 ? "wrong unread badge" : "wrong unread badges", T.unread)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SESSIONS.length ? "good" : "warn"})">${A.passed}<small> / ${SESSIONS.length}</small></div><div class="small note">sessions where every client matches</div></div>`;
    if (rel === "r41") $("flx-reg").textContent = `Release r41 is the baseline. Counts are per client: one message duplicated on three clients counts 3.`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.S.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.S.id);
      const keys = (R) => R.res.flatMap((x) => x.rows.flatMap((r) => ["lost", "dup", "wrong", "stale"].flatMap((k) => r[k].map((id) => `${x.S.id} ${r.c}: ${id} ${k === "dup" ? "duplicated" : k === "wrong" ? "wrongly visible" : k}`))));
      const old = new Set(keys(B)), fresh = [...new Set(keys(A).filter((k) => !old.has(k)))];
      $("flx-reg").innerHTML = `Against r41: fixes <b>${fixed.join(", ") || "none"}</b>; newly failing sessions <b>${broke.join(", ") || "none"}</b>; new problems r41 did not have: <b>${esc(fresh.join("; ") || "none")}</b>.`;
    }
    const traps = [...new Set(SESSIONS.map((S) => S.trap))];
    $("flx-traps").innerHTML = `<div class="label">Sessions passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.S.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("flx-sessions").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const S = x.S;
      const rows = x.rows.map((r) => {
        const expC = r.exp.map((e) => chip(S, e.id, e.ver, r.lost.includes(e.id) ? "bad" : "good")).join(" ");
        const seen = {};
        const gotC = r.view.map((e) => { seen[e.id] = (seen[e.id] || 0) + 1; const x2 = r.exp.find((q) => q.id === e.id);
          const cls = !x2 ? "bad" : seen[e.id] > 1 ? "bad" : e.ver !== x2.ver ? "warn" : "good"; return chip(S, e.id, e.ver, cls); }).join(" ") || '<span class="note">nothing</span>';
        const tags = [r.lost.length && `${r.lost.length} lost`, r.dup.length && `${r.dup.length} duplicate${r.dup.length > 1 ? "s" : ""}`, r.wrong.length && `${r.wrong.length} wrongly visible`, r.stale.length && `${r.stale.length} stale`, r.unreadGot !== r.unreadExp && "unread off"].filter(Boolean);
        const un = r.unreadExp === null ? "" : `<div class="small note">unread on wake: should be ${r.unreadExp}, shows ${r.unreadGot}</div>`;
        return `<tr><td class="mono small">${r.c}<div class="note" style="font-size:12px">${USERS[userOf(r.c)].inst}</div></td><td>${expC}</td><td>${gotC}${un}</td><td>${tags.length ? tags.map((t) => `<span class="pill bad">${t}</span>`).join(" ") : '<span class="pill good">matches</span>'}</td></tr>`;
      }).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${S.id} · ${esc(S.title)}</b><span><span class="pill info">${S.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(S.ch)} · ${esc(S.why)}</div>
        <div class="tablewrap"><table><thead><tr><th>Client</th><th>Marked by hand</th><th>This release shows</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>
        <details style="margin-top:8px"><summary class="small">Session script (${S.events.length} steps)</summary><ol class="small" style="margin:6px 0">${S.events.map((e) => `<li>${evLine(e)}</li>`).join("")}</ol></details></div>`;
    }).join("") || '<p class="note">Every session passes on this release.</p>';
  }
  function renderStatic() {
    $("flx-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="flx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("flx-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">A message shows once on every client that may read the channel, at its newest edit version. A message the server already accepted is never posted twice; a message typed offline is sent on reconnect. Deletes and edits made during a gap are replayed on resume. After a member loses read access or is banned, nothing new reaches their clients; what they already loaded stays, except messages purged with the ban. A banned account cannot post, on any instance. On wake, the unread badge counts surviving messages from others posted during sleep. Order on screen is not scored.</div>
      <p class="note" style="margin:8px 0 0">Simplified placeholders for this demo, not a description of how any real chat server or federation protocol works.</p>`;
    $("flx-ref").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Handle</th><th>Name</th><th>Instance</th></tr></thead><tbody>${Object.entries(USERS).map(([u, x]) => `<tr><td class="mono small">${u}</td><td class="small">${esc(x.name)}</td><td class="mono small">${x.inst}${x.inst === SELF ? " (self-hosted)" : " (hosts the community)"}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">The community, people, instances, invite links and messages are invented. Hover a message chip to read its text.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("flx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("flx-filter").onchange = () => { onlyBad = $("flx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("flx-c-" + k).onchange = () => { custom[k] = $("flx-c-" + k).value; render(); }));
    render();
  });
})();
