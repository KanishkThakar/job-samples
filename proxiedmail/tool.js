/* Email forwarding regression test suite (demo). Seven invented raw messages sent to a proxy address, with hard cases
   planted on purpose: a sender with a strict DMARC policy and a signed body, a calendar invite with an RSVP, an
   attachment with a non-Latin file name, a signed message with a nested message inside, a long thread, a reply that
   quotes the forwarded headers, and plain text. Each message is marked by hand with what must arrive after forwarding
   and after a reply. Each release forwards the parsed message with its own rules; the tool re-checks a simplified
   DKIM-style body hash and DMARC alignment at the inbox and reports what was dropped, altered or leaked.
   All addresses are on .example domains; IPs are from RFC 5737. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const ALIAS = "shop-7f3k@proxy.example", REAL = "dara.voss@inbox.example", RELAY_IP = "192.0.2.25";
  // Simplified sender DNS: DMARC policy and SPF-allowed IPs.
  const DNS = { "plainpost.example": { p: "none", spf: ["198.51.100.7"] }, "bankwell.example": { p: "reject", spf: ["198.51.100.20"] }, "teamcal.example": { p: "quarantine", spf: ["198.51.100.31"] },
    "docuvault.example": { p: "none", spf: ["198.51.100.44"] }, "signet.example": { p: "reject", spf: ["198.51.100.52"] }, "forum.example": { p: "none", spf: ["198.51.100.60"] } };
  const LONG = "Your statement for November is ready. Sign in to view the balance, the payments made this month and any changes to your terms.";
  const refs = Array.from({ length: 14 }, (_, i) => `<m${9000 + i}@forum.example>`).join(" ");
  const MSGS = [
    { id: "M1", tag: "plain text", raw: `From: Ivo Plainer <ivo@plainpost.example>\nTo: ${ALIAS}\nSubject: Lunch on Friday?\nContent-Type: text/plain; charset=utf-8\n\nAre you free for lunch on Friday at one?\n` },
    { id: "M2", tag: "strict DMARC sender", raw: `From: Bankwell Notices <notices@bankwell.example>\nTo: ${ALIAS}\nSubject: Your November statement\nX-Demo-Signature: d=bankwell.example; bh={BH}\nContent-Type: text/plain; charset=utf-8\n\n${LONG}\n` },
    { id: "M3", tag: "calendar invite", raw: `From: Rota Bot <rota@teamcal.example>\nTo: ${ALIAS}\nSubject: Invitation: Planning call\nContent-Type: multipart/alternative; boundary="b3"\n\n--b3\nContent-Type: text/plain\n\nPlanning call, Tuesday 10:00.\n--b3\nContent-Type: text/calendar; method=REQUEST\n\nBEGIN:VEVENT\nORGANIZER:mailto:rota@teamcal.example\nATTENDEE:mailto:${ALIAS}\nSUMMARY:Planning call\nEND:VEVENT\n--b3--\n`,
      rsvp: true },
    { id: "M4", tag: "non-Latin attachment name", raw: `From: Docuvault <files@docuvault.example>\nTo: ${ALIAS}\nSubject: Your file\nContent-Type: multipart/mixed; boundary="b4"\n\n--b4\nContent-Type: text/plain\n\nYour file is attached.\n--b4\nContent-Type: application/pdf\nContent-Disposition: attachment; filename*=UTF-8''%D0%BE%D1%82%D1%87%D1%91%D1%82.pdf\n\n(binary)\n--b4--\n` },
    { id: "M5", tag: "signed and nested message", raw: `From: Signet Desk <desk@signet.example>\nTo: ${ALIAS}\nSubject: Fwd: Contract wording\nX-Demo-Signature: d=signet.example; bh={BH}\nContent-Type: multipart/mixed; boundary="b5"\n\n--b5\nContent-Type: text/plain\n\nSee the message below. The wording in clause four changed after legal review and needs your sign-off by Monday please.\n--b5\nContent-Type: message/rfc822\n\nFrom: Legal <legal@signet.example>\nSubject: Contract wording\n\nClause four now reads as agreed.\n--b5--\n` },
    { id: "M6", tag: "very long thread", raw: `From: Forum Digest <digest@forum.example>\nTo: ${ALIAS}\nSubject: Re: Re: Re: Bike rack ideas\nIn-Reply-To: <m9013@forum.example>\nReferences: ${refs}\nContent-Type: text/plain\n\nFourteen replies so far; latest below.\n` },
    { id: "M7", tag: "reply quotes headers", raw: `From: Ivo Plainer <ivo@plainpost.example>\nTo: ${ALIAS}\nSubject: Fwd: receipts\nContent-Type: text/plain\n\nCan you send me the receipts?\n`, quoteHeaders: true }
  ];
  const SENDER_IP = { M1: "198.51.100.7", M2: "198.51.100.20", M3: "198.51.100.31", M4: "198.51.100.44", M5: "198.51.100.52", M6: "198.51.100.60", M7: "198.51.100.7" };

  // FNV-1a body hash: a simplified stand-in for a DKIM body hash.
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  function parse(raw) {
    const cut = raw.indexOf("\n\n"), head = raw.slice(0, cut), body = raw.slice(cut + 2), headers = {}, names = {};
    head.split("\n").forEach((l) => { const i = l.indexOf(":"), k = l.slice(0, i).toLowerCase(); names[k] = l.slice(0, i); headers[k] = l.slice(i + 1).trim(); });
    const ct = headers["content-type"] || "text/plain", b = ct.match(/boundary="([^"]+)"/), msg = { headers, names, body, parts: null };
    if (b) msg.parts = body.split("--" + b[1]).slice(1, -1).map((p) => parse(p.replace(/^\n/, "")));
    return msg;
  }
  const sign = (raw) => raw.replace("{BH}", fnv(parse(raw.replace("{BH}", "x")).body));
  MSGS.forEach((m) => { m.raw = sign(m.raw); });
  const typeOf = (m) => (m.headers["content-type"] || "text/plain").split(";")[0];
  const fileOf = (m) => { const d = m.headers["content-disposition"] || "", x = d.match(/filename\*=UTF-8''([^;\s]+)/); return x ? decodeURIComponent(x[1]) : (d.match(/filename="?([^";]+)/) || [])[1] || null; };
  function build(m) {
    const h = Object.keys(m.headers).map((k) => (m.names[k] || k.replace(/(^|-)([a-z])/g, (x, a, c) => a + c.toUpperCase())) + ": " + m.headers[k]).join("\n");
    if (!m.parts) return h + "\n\n" + m.body;
    const b = m.headers["content-type"].match(/boundary="([^"]+)"/)[1];
    return h + "\n\n" + m.parts.map((p) => "--" + b + "\n" + build(p)).join("") + "--" + b + "--\n";
  }
  const wrap = (t, n) => t.split("\n").map((l) => { const out = []; let cur = ""; l.split(" ").forEach((w) => { if (cur && (cur + " " + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }); out.push(cur); return out.join("\n"); }).join("\n");

  const OPTIONS = {
    wrap: [["keep", "leave body bytes alone"], ["rewrap", "re-wrap text lines at 78 characters"]],
    from: [["rewrite", "rewrite From to the proxy, sender in Reply-To"], ["keep", "keep the original From"]],
    fname: [["keep", "keep encoded attachment names"], ["ascii", "decode names to ASCII"]],
    refs: [["keep", "keep the full References header"], ["trim", "trim References to the last 10"]],
    cal: [["alias", "RSVP as the proxy address"], ["real", "RSVP as the real address"]],
    quote: [["scrub", "replace the real address in quoted text"], ["asis", "send quoted text as is"]]
  };
  const LABEL = { wrap: "Body", from: "From header", fname: "File names", refs: "Threads", cal: "Calendar replies", quote: "Quoted replies" };
  const RELEASES = {
    "Release A": { wrap: "rewrap", from: "keep", fname: "ascii", refs: "keep", cal: "alias", quote: "asis" },
    "Release B": { wrap: "keep", from: "rewrite", fname: "keep", refs: "trim", cal: "alias", quote: "scrub" }
  };
  const custom = { wrap: "keep", from: "rewrite", fname: "keep", refs: "keep", cal: "alias", quote: "scrub" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const WRAP = 78, MAX_REFS = 10;

  function forward(msg, o) {
    const src = parse(msg.raw), m = JSON.parse(JSON.stringify(src)), dom = src.headers.from.match(/@([^>]+)>/)[1];
    if (o.wrap === "rewrap") { if (!m.parts) m.body = wrap(m.body, WRAP); else m.parts.forEach((p) => { if (typeOf(p) === "text/plain") p.body = wrap(p.body, WRAP); }); }
    if (o.fname === "ascii") (m.parts || []).forEach((p) => { const f = fileOf(p); if (f) p.headers["content-disposition"] = `attachment; filename="${f.replace(/[^\x20-\x7e]/g, "_")}"`; });
    if (o.refs === "trim" && m.headers.references) m.headers.references = m.headers.references.split(" ").slice(-MAX_REFS).join(" ");
    if (o.from === "rewrite") { m.headers["reply-to"] = src.headers.from; m.headers.from = `"${src.headers.from.split(" <")[0]} via proxy" <relay@proxy.example>`; }
    m.headers.to = REAL;
    const out = build(m), got = parse(out);
    // Inbox checks: simplified DKIM-style body hash, SPF from the relay IP, DMARC alignment and policy.
    const sig = (src.headers["x-demo-signature"] || "").match(/bh=(\w+)/);
    const dkim = sig ? fnv(got.body) === sig[1] : false, fromDom = got.headers.from.match(/@([^>]+)>/)[1];
    const spf = fromDom === "proxy.example" || (DNS[fromDom] && DNS[fromDom].spf.includes(RELAY_IP));
    const dmarc = fromDom === "proxy.example" || dkim || spf, policy = DNS[dom].p;
    const delivered = dmarc || policy === "none";
    // The owner replies from the real inbox; the proxy sends it on.
    let reply = `From: ${ALIAS}\nTo: ${src.headers.from}\nSubject: Re: ${src.headers.subject}\n\nThanks, will do.\n`;
    if (msg.quoteHeaders) reply += `\n> From: ${src.headers.from}\n> To: ${REAL}\n> ${src.body.trim()}\n`;
    if (msg.rsvp) reply += `\nBEGIN:VEVENT\nMETHOD:REPLY\nATTENDEE;PARTSTAT=ACCEPTED:mailto:${o.cal === "alias" ? ALIAS : REAL}\nEND:VEVENT\n`;
    if (o.quote === "scrub") reply = reply.split(REAL).join(ALIAS);
    return { out, got, src, dkim, spf, dmarc, policy, delivered, reply, hadSig: !!sig };
  }
  function grade(msg, r) {
    const issues = [], s = r.src, g = r.got;
    if (!r.delivered) { issues.push({ cat: "dropped", detail: `${r.policy === "reject" ? "rejected at the inbox" : "sent to spam"}: DMARC fails (body hash ${r.hadSig ? "broken" : "absent"}, SPF fails from ${RELAY_IP}) and the sender's policy is p=${r.policy}` }); return issues; }
    const sp = s.parts || [s], gp = g.parts || [g];
    sp.forEach((p, i) => {
      const q = gp[i];
      if (!q || typeOf(q) !== typeOf(p)) { issues.push({ cat: "dropped", detail: `${typeOf(p)} part missing` }); return; }
      if (q.body !== p.body) issues.push({ cat: "altered", detail: `${typeOf(p)} body changed` });
      if (fileOf(p) !== fileOf(q)) issues.push({ cat: "altered", detail: `attachment name ‘${fileOf(p)}’ arrived as ‘${fileOf(q)}’` });
    });
    if (r.hadSig && !r.dkim) issues.push({ cat: "altered", detail: "signature body hash no longer matches" });
    if (s.headers.references) { const a = s.headers.references.split(" ").length, b = (g.headers.references || "").split(" ").filter(Boolean).length; if (a !== b) issues.push({ cat: "altered", detail: `References header cut from ${a} to ${b} ids, so the thread can split` }); }
    if (!(g.headers.from.includes(s.headers.from) || (g.headers["reply-to"] || "") === s.headers.from)) issues.push({ cat: "altered", detail: "original sender not reachable" });
    if (r.reply.includes(REAL)) issues.push({ cat: "leaked", detail: "the reply shows the real inbox address" });
    return issues;
  }
  const runAll = (o) => MSGS.map((c) => { const out = forward(c, o); return { c, out, issues: grade(c, out) }; });
  const API = { MSGS, RELEASES, custom, parse, forward, grade, runAll, fnv };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["dropped", "Dropped"], ["altered", "Altered"], ["leaked", "Leaked"]];
  let ver = "Release A", sel = "M1";
  function render() {
    $("pzw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("pzw-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("pzw-stats").innerHTML = st("Messages intact", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", "findings")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.detail)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("pzw-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("pzw-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.out.src.headers.subject)}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " finding" + (r.issues.length > 1 ? "s" : "") : "intact"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), o = r.out;
    $("pzw-detail").innerHTML = `<div class="label">${r.c.id}: ${esc(r.c.tag)}</div>
      <p class="small">Inbox checks: body hash ${o.hadSig ? (o.dkim ? '<span class="pill good">matches</span>' : '<span class="pill bad">broken</span>') : "none"}, SPF ${o.spf ? '<span class="pill good">pass</span>' : '<span class="pill warn">fail</span>'}, DMARC ${o.dmarc ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'} (sender policy p=${o.policy}), ${o.delivered ? "delivered" : "<b>" + (o.policy === "reject" ? "rejected" : "sent to spam") + "</b>"}</p>
      <div class="grid2 pzw-pair"><div style="min-width:0"><div class="label">Raw message in</div><pre class="mono small pzw-pre">${esc(r.c.raw)}</pre></div><div style="min-width:0"><div class="label">After forwarding</div><pre class="mono small pzw-pre">${esc(o.out)}</pre></div></div>
      <div class="label">Reply as the proxy sends it</div><pre class="mono small pzw-pre">${esc(o.reply)}</pre>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.cat)}: ${esc(i.detail)}</span>`).join(" ")}</p>` : '<p class="note">Delivered with every part, header and body as marked, and the reply shows only the proxy address.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("pzw-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="pzw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("pzw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("pzw-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("pzw-c-" + k).onchange = () => { custom[k] = $("pzw-c-" + k).value; render(); }));
    render();
  });
})();
