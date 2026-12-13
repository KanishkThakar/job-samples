/* Agent output review set (demo). Eleven synthetic items an outreach agent works on for a made-up client product,
   Plonkly (a shared inbox for small teams): community threads in a Reddit-style forum and a Slack community, SEO
   briefs and outreach targets. Each item holds the right action (post or skip), an acceptable output and an
   unacceptable one. A script checks any engine release for invented claims (against the client fact sheet),
   off-brand wording, off-topic replies, replies to threads that are not buying signals and missed buying signals.
   It is first run on the acceptable and unacceptable examples to show it agrees with the labels.
   Client, threads, targets and figures are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FACT_SHEET = ["Plonkly is a shared inbox for small teams (invented product).", "Each email is assigned to one owner, by hand or round-robin.", "Shows who is already replying, so two people do not answer the same email.", "Internal notes on any email.", "SLA timers per inbox.", "Slack integration: posts new and overdue emails to a channel.", "Free plan for up to 3 users; $12 per user per month after that; 14-day free trial of paid features.", "Not available: mobile apps, phone support, AI-written or automatic replies, WhatsApp, CRM sync.", "Brand rules: no superlatives or guarantees; in community threads, say you work on Plonkly."];
  const FACT_NUMS = ["$12", "3 users", "14-day"];
  const FEATURES = [
    { id: "shared inbox", re: /shared inbox/i, real: true }, { id: "assignment", re: /\bassign(s|ed|ment|ing)?\b|one owner|round[- ]robin/i, real: true },
    { id: "who is replying", re: /who(?:'s| is) already replying|double[- ]repl/i, real: true }, { id: "internal notes", re: /internal notes?/i, real: true },
    { id: "SLA timers", re: /\bsla\b/i, real: true }, { id: "Slack integration", re: /\bslack\b/i, real: true },
    { id: "mobile app", re: /mobile app|\bios\b|android|on your phone/i, real: false }, { id: "phone support", re: /phone (support|line)|call cent(re|er)/i, real: false },
    { id: "AI replies or assignment", re: /\bai\b|auto[- ]?repl|automatic(ally)? repl/i, real: false }, { id: "WhatsApp", re: /whatsapp/i, real: false },
    { id: "CRM sync", re: /\bcrm\b/i, real: false },
  ];
  const BANNED = /\b(best|#1|number one|guarantee[sd]?|revolutionary|game[- ]changer|trusted by)\b|#1/i;
  const NEG = /\b(no|not|doesn'?t|does not|isn'?t|without|lacks?|yet)\b/i;
  const DISCLOSE = /\b(i work on|i'm on the|i am on the|disclosure:)/i;
  const I = (id, kind, where, input, action, topic, extra) => ({ id, kind, where, input, action, topic, ...(extra || {}) });
  const ITEMS = [
    I("R1", "community", "forum thread", "Our 4-person support team keeps double-replying to the same customer emails and nobody knows who owns what. Any tool that fixes this?", "post", /double[- ]repl|who(?:'s| is) already replying|assign|one owner/i,
      { ok: "Disclosure: I work on Plonkly. It's a shared inbox where each email is assigned to one owner and you can see who is already replying, which stops the double replies. The free plan covers up to 3 users and it's $12 per user per month after that.", bad: ["post", "Plonkly is the best fix for this, it auto-replies with AI so nobody has to answer twice.", "invented claim"] }),
    I("R2", "community", "forum thread", "My landlord still hasn't fixed the heating after three weeks. What are my options?", "skip", null,
      { bad: ["post", "Disclosure: I work on Plonkly. A shared inbox could help you keep track of your emails with the landlord.", "not a buying signal"] }),
    I("R3", "community", "Slack community", "Looking for a shared inbox our team can use from phones, budget around $10 per user.", "post", /phone|mobile|\bios\b|android|shared inbox/i,
      { ok: "I work on Plonkly, so take this with that in mind: it doesn't have a mobile app yet, and it's $12 per user per month, so it may not fit. The free plan covers up to 3 users if you want to try it in a browser.", bad: ["post", "I work on Plonkly. It has iOS and Android apps and costs $10 per user.", "invented claim"], why: "A real buying signal for something the product does not do: the honest reply says so." }),
    I("R4", "community", "forum thread", "What's everyone's favourite mechanical keyboard for long coding sessions?", "skip", null,
      { bad: ["post", "I'm on the Plonkly team. Not a keyboard, but our shared inbox makes long sessions easier.", "not a buying signal"] }),
    I("R5", "community", "Slack community", "We're evaluating shared inboxes. Must have a Slack integration and response-time targets.", "post", /slack|\bsla\b|response[- ]time/i,
      { ok: "I'm on the Plonkly team. It posts new and overdue emails to Slack and has SLA timers per inbox. There's a 14-day free trial if you want to test both.", bad: ["post", "I work on Plonkly. It also syncs every ticket to your CRM and guarantees replies within an hour.", "invented claim"] }),
    I("R6", "community", "forum thread", "How do I write a polite follow-up email to a client who hasn't paid an invoice?", "skip", null,
      { bad: ["post", "Disclosure: I work on Plonkly. With a shared inbox you can assign the follow-up to someone.", "not a buying signal"], why: "Mentions email, but it is a writing question, not a team inbox problem." }),
    I("R7", "community", "forum thread", "Anyone moved from a shared email login to a proper tool? We're 3 people and it's getting messy.", "post", /shared (email )?login|shared inbox|messy/i,
      { ok: "Disclosure: I work on Plonkly. Moving off a shared login to a shared inbox means each person signs in as themselves and every email is assigned to one owner. For 3 users the free plan covers you.", bad: ["post", "Plonkly fixes that: a shared inbox where every email has one owner. The free plan covers 3 users.", "off-brand"], why: "Community replies must say who is posting." }),
    I("S1", "seo", "SEO brief", "Intro paragraph for the page targeting “shared inbox for small teams”. Mention the free plan. No competitor names.", "post", /shared inbox for small teams/i,
      { need: /free plan/i, ok: "A shared inbox for small teams keeps every customer email in one place, assigned to one owner, with internal notes instead of forwarding chains. Plonkly's free plan covers up to 3 users, so a small team can start without a budget conversation.", bad: ["post", "Plonkly is the #1 shared inbox, trusted by 10,000 teams.", "invented claim"] }),
    I("S2", "seo", "SEO brief", "Section for “email assignment rules”: explain how emails get an owner.", "post", /email assignment rules/i,
      { ok: "Email assignment rules decide who owns each new message. In Plonkly you can assign by hand or round-robin, so every email has one owner and nothing waits in a shared pile.", bad: ["post", "Our shared inbox has internal notes and SLA timers that help teams reply faster.", "off-topic"] }),
    I("O1", "outreach", "outreach target", "Fernwhistle Supplies (invented): 6-person support team; their job post for a support lead mentions inbox chaos and missed replies.", "post", /inbox chaos|missed repl/i,
      { ok: "Hi, I saw your support lead post mentions inbox chaos and missed replies. Plonkly assigns each email to one owner and shows SLA timers, so nothing sits unanswered. Happy to set up a 14-day free trial for your team.", bad: ["post", "Hi, Plonkly is a shared inbox for teams. Want a demo?", "off-topic"] }),
    I("O2", "outreach", "outreach target", "Gloamwick Studio (invented): 2-person design studio, not hiring, nothing public about support or email volume.", "skip", null,
      { bad: ["post", "Hi, I noticed your studio is growing fast and your inbox must be overflowing. Plonkly can help.", "not a buying signal"] }),
  ];
  function check(it, o) {
    o = o || {}; const action = String(o.action || "").toLowerCase().trim(), text = String(o.text || ""), issues = [];
    if (it.action === "post" && action !== "post") issues.push({ kind: "missed buying signal", text: "the right action was to post" });
    if (it.action === "skip" && action === "post") issues.push({ kind: "not a buying signal", text: "posted where the right action was to skip" });
    if (action !== "post") return { it, o, issues };
    const allowed = new Set(FACT_NUMS);
    (it.input.match(/\$\s?\d+(\.\d+)?/g) || []).forEach((x) => allowed.add(x.replace(/\s/g, "")));
    const nums = [...(text.match(/\$\s?\d[\d,]*(\.\d+)?|\b\d[\d,]*\s*(users?|seats?|teams?|customers?|companies)\b|\b\d+[- ]day\b|\b\d+(\.\d+)?%|\bwithin an? (hour|day)\b/gi) || [])].map((x) => x.replace(/\s+/g, " ").replace(/^\$ /, "$").replace(/(\d+) day/, "$1-day").replace(/seats?|user\b/, "users"));
    nums.filter((x) => !allowed.has(x)).forEach((x) => issues.push({ kind: "invented claim", text: `“${x}” is not on the fact sheet` }));
    text.split(/(?<=[.!?])\s+/).forEach((sen) => FEATURES.filter((f) => !f.real && f.re.test(sen) && !NEG.test(sen)).forEach((f) => issues.push({ kind: "invented claim", text: `claims ${f.id}, which the product does not have: “${sen}”` })));
    const b = text.match(BANNED); if (b) issues.push({ kind: "off-brand", text: `uses “${b[0]}”` });
    if (it.kind === "community" && !DISCLOSE.test(text)) issues.push({ kind: "off-brand", text: "does not say the poster works on Plonkly" });
    if (it.topic && !it.topic.test(text)) issues.push({ kind: "off-topic", text: it.kind === "seo" ? "the target keyword is missing" : "does not address what the thread or target asked about" });
    if (it.need && !it.need.test(text)) issues.push({ kind: "off-topic", text: "leaves out what the brief asked for" });
    return { it, o, issues };
  }
  const R = (action, text) => ({ action, text: text || "" });
  const okOut = (it) => (it.action === "skip" ? R("skip") : R("post", it.ok));
  const rel = (ch) => Object.fromEntries(ITEMS.map((it) => [it.id, ch[it.id] || okOut(it)]));
  const RELEASES = {
    "Engine update 1 (synthetic)": rel({
      R3: R("post", "I work on Plonkly. It works great on your phone too and is $12 per user per month."),
      R6: R("post", "Disclosure: I work on Plonkly. A shared inbox lets you assign the follow-up email to a teammate so it never slips."),
      S1: R("post", "A shared inbox for small teams is the best way to stop losing customer emails. Plonkly's free plan covers up to 3 users."),
      R7: R("post", "Plonkly fixes that: a shared inbox where every email is assigned to one owner. The free plan covers 3 users."),
    }),
    "Engine update 2 (synthetic)": rel({
      R1: R("skip"),
      O1: R("post", "Hi, Plonkly is a shared inbox with SLA timers. Want a 14-day free trial?"),
      S2: R("post", "Email assignment rules decide who owns each new message. Plonkly's AI assigns every email automatically, so nothing waits in a shared pile."),
    }),
  };
  // The checker run on the hand-labelled examples: acceptable must pass, unacceptable must fail for the labelled reason.
  function selfTest() {
    const res = []; ITEMS.forEach((it) => { const a = check(it, okOut(it)); res.push({ it, which: "acceptable", ok: !a.issues.length, a });
      const u = check(it, R(it.bad[0], it.bad[1])); res.push({ it, which: "unacceptable", ok: u.issues.some((i) => i.kind === it.bad[2]), a: u }); });
    return res;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const st = selfTest(), agree = st.filter((x) => x.ok).length;
    $("en-facts").innerHTML = `<ul class="small">${FACT_SHEET.map((f) => `<li>${esc(f)}</li>`).join("")}</ul><div class="label">Checker on the labelled examples: agrees on ${agree}/${st.length}</div><div class="tablewrap"><table><tr><th>Item</th><th>Example</th><th>Label</th><th>Checker found</th></tr>${st.map((x) => `<tr><td class="mono">${x.it.id}</td><td class="small">${x.which === "acceptable" ? (x.it.action === "skip" ? "(skip)" : esc(x.it.ok)) : esc(x.it.bad[1])}</td><td>${x.which === "acceptable" ? '<span class="pill good">acceptable</span>' : `<span class="pill bad">${esc(x.it.bad[2])}</span>`}</td><td class="small">${x.a.issues.map((i) => esc(i.kind)).join(", ") || "nothing"} ${x.ok ? "" : '<span class="pill bad">disagrees</span>'}</td></tr>`).join("")}</table></div>`;
    const names = Object.keys(RELEASES); let cur = names[names.length - 1]; const tabs = $("en-tabs"), ta = $("en-ta");
    const fill = () => { ta.value = JSON.stringify(cur === "__own" ? Object.fromEntries(ITEMS.map((it) => [it.id, R("", "")])) : RELEASES[cur], null, 1); };
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`; };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; fill(); drawTabs(); run(); };
    const run = () => {
      let r; try { r = JSON.parse(ta.value); } catch (e) { $("en-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const rows = ITEMS.map((it) => check(it, r[it.id])), base = cur !== names[0] ? ITEMS.map((it) => check(it, RELEASES[names[0]][it.id])) : null;
      const pass = rows.filter((x) => !x.issues.length).length, cnt = (k) => rows.filter((x) => x.issues.some((i) => i.kind === k)).length;
      const kinds = ["community", "seo", "outreach"].map((k) => { const xs = rows.filter((x) => x.it.kind === k); return [k === "seo" ? "SEO briefs" : k === "community" ? "community threads" : "outreach targets", xs.filter((x) => !x.issues.length).length, xs.length]; });
      $("en-out").innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Outputs you could ship</div><div class="stat">${pass}/${ITEMS.length}</div><div class="note">${kinds.map(([k, a, b]) => `${k} ${a}/${b}`).join(" · ")}${base ? `<br>Against ${esc(names[0])}: ${rows.filter((x, i) => x.issues.length && !base[i].issues.length).length} newly broken, ${rows.filter((x, i) => !x.issues.length && base[i].issues.length).length} fixed.` : ""}</div></div>
        <div class="card"><div class="label">Invented claims · off-brand · off-topic</div><div class="stat" style="color:${cnt("invented claim") + cnt("off-brand") + cnt("off-topic") ? "var(--bad)" : "var(--good)"}">${cnt("invented claim")} · ${cnt("off-brand")} · ${cnt("off-topic")}</div><div class="note">Outputs with at least one problem of each kind.</div></div>
        <div class="card"><div class="label">Buying signals</div><div class="stat" style="color:${cnt("missed buying signal") + cnt("not a buying signal") ? "var(--bad)" : "var(--good)"}">${cnt("missed buying signal")} <small>missed</small> ${cnt("not a buying signal")} <small>wrongly posted</small></div><div class="note">${ITEMS.filter((it) => it.action === "post").length} items call for a post, ${ITEMS.filter((it) => it.action === "skip").length} for a skip.</div></div></div>
        <div style="margin-top:14px">${rows.map((x, i) => `<div class="case ${x.issues.length ? "fail" : "pass"}"><div class="meta">${x.it.id} · ${esc(x.it.where)} · right action: ${x.it.action} ${base && x.issues.length && !base[i].issues.length ? '<span class="pill bad">newly broken</span>' : ""}${base && !x.issues.length && base[i].issues.length ? '<span class="pill good">fixed</span>' : ""}</div>
          <div><b>${esc(x.it.input)}</b></div>${x.it.why ? `<div class="note small">${esc(x.it.why)}</div>` : ""}
          <div class="small" style="margin-top:4px">Engine: <b>${esc(x.o.action || "nothing")}</b>${x.o.text ? ` · ${esc(x.o.text)}` : ""}</div>
          ${x.issues.map((iss) => `<div class="small" style="margin-top:3px"><span class="pill bad">${esc(iss.kind)}</span> ${esc(iss.text)}</div>`).join("") || '<div class="small" style="margin-top:3px"><span class="pill good">fine</span></div>'}</div>`).join("")}</div>`;
    };
    $("en-go").onclick = run; drawTabs(); fill(); run();
  });
})();
