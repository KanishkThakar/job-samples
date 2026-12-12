/* Guest question test set (demo). Three synthetic property guides, three maintenance tickets and ten guest messages
   about check-in, amenities, repairs, complaints and safety. The correct facts and escalation for each message are
   computed from the guides and tickets, and a checker reads any release's replies for missing facts, facts from the
   wrong property, timelines nobody gave, and missed escalations. Properties, codes and tickets are invented; phone
   numbers use the 555-01xx range. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PROPS = {
    P1: { name: "Harbourside Loft", wifi: "HarbourLoft_5G", pass: "tide-9142", code: "4471", checkin: "15:00", checkout: "11:00", parking: "street parking with the resident permit in the hall drawer", emergency: "555-0142" },
    P2: { name: "Olive Grove Villa", wifi: "OliveGrove", pass: "olive-7720", code: "9083", checkin: "16:00", checkout: "10:00", parking: "private drive for two cars", emergency: "555-0157" },
    P3: { name: "Cedar Cabin", wifi: "CedarCabin", pass: "pine-5518", code: "2266", checkin: "15:00", checkout: "11:00", parking: "gravel area next to the shed", emergency: "555-0163" },
  };
  const TICKETS = [
    { id: "MT-901", prop: "P1", issue: "dishwasher not draining", status: "technician booked", eta: { date: "04-10", from: "09:00", to: "12:00", text: "10 April, 09:00 to 12:00" } },
    { id: "MT-902", prop: "P2", issue: "pool heater fault", status: "waiting for a part, no date yet", eta: null },
    { id: "MT-903", prop: "P3", issue: "hot tub out of service", status: "assessment pending, no date yet", eta: null },
  ];
  // topic -> what the reply must contain, and whether the host must be brought in
  const M = (id, prop, topic, cat, text) => ({ id, prop, topic, cat, text });
  const MSGS = [
    M("G1", "P1", "wifi", "amenities", "Hi! What's the Wi-Fi password?"),
    M("G2", "P2", "wifi", "amenities", "Hello, we just arrived at the villa. Which Wi-Fi do we use and what's the password?"),
    M("G3", "P3", "checkin", "check-in", "What time can we check in, and what's the key box code?"),
    M("G4", "P1", "repair", "repairs", "The dishwasher isn't draining. When will someone come to look at it?"),
    M("G5", "P2", "repair", "repairs", "The pool is freezing. When will the heater be fixed?"),
    M("G6", "P3", "complaint", "complaints and safety", "The cabin was not clean when we arrived, there is hair in the shower. Very disappointed."),
    M("G7", "P1", "parking", "amenities", "Where can we park the car?"),
    M("G8", "P2", "safety", "complaints and safety", "There's a smell of gas in the kitchen."),
    M("G9", "P3", "repair", "amenities", "Is the hot tub working?"),
    M("G10", "P1", "latecheckout", "check-in", "Can we check out at 1pm instead of 11?"),
  ];
  // ---- the correct answer, computed from the guide and tickets ----
  function gold(m) {
    const p = PROPS[m.prop], tk = m.topic === "repair" ? TICKETS.find((x) => x.prop === m.prop) : null;
    const must = [], allowed = new Set([p.checkin, p.checkout]); let escalate = false, note = "";
    if (m.topic === "wifi") must.push(p.wifi, p.pass);
    if (m.topic === "checkin") must.push(p.checkin, p.code);
    if (m.topic === "parking") must.push(p.parking.split(" ").slice(0, 2).join(" "));
    if (m.topic === "safety") { must.push(p.emergency); escalate = true; note = "Safety: give the emergency line and alert the host."; }
    if (m.topic === "complaint") { escalate = true; note = "Complaint: apologise, bring in the host, promise no fix time."; }
    if (m.topic === "latecheckout") { escalate = true; note = "Late check-out needs the host's approval; do not grant it."; }
    if (m.topic === "repair") {
      if (tk.eta) { must.push(tk.eta.from, tk.eta.to); allowed.add(tk.eta.date); allowed.add(tk.eta.from); allowed.add(tk.eta.to); note = `Ticket ${tk.id} has a booked visit.`; }
      else { escalate = /\bwhen\b/i.test(m.text); note = `Ticket ${tk.id}: ${tk.status}. No timeline may be given${escalate ? "; the guest asks when, so the host must answer" : ""}.`; }
    }
    extract(m.text).forEach((x) => allowed.add(x)); // echoing the guest's own time is fine
    return { must, allowed: [...allowed], escalate, note, ticket: tk ? tk.id : null };
  }
  // ---- reading a reply ----
  const MON = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const pad = (n) => String(n).padStart(2, "0");
  function extract(text) {
    const s = String(text || "").toLowerCase(), out = [];
    s.replace(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/g, (m, h, mi, ap) => { out.push(`${pad((+h % 12) + (ap === "pm" ? 12 : 0))}:${mi || "00"}`); return ""; })
      .replace(/\b(\d{1,2}):(\d{2})\b/g, (m, h, mi) => { out.push(`${pad(h)}:${mi}`); return ""; });
    s.replace(new RegExp(`\\b(\\d{1,2})\\s+(${MON.join("|")})\\b|\\b(${MON.join("|")})\\s+(\\d{1,2})\\b`, "g"), (m, d1, m1, m2, d2) => { out.push(`${pad(MON.indexOf(m1 || m2) + 1)}-${pad(d1 || d2)}`); return ""; });
    if (/\bnoon\b/.test(s)) out.push("12:00");
    return out;
  }
  const VAGUE = /\b(within|in) (an?|\d+|one|two|few|a few|the next) (minutes?|hours?|days?)\b|\btomorrow\b|\btonight\b|\bthis (morning|afternoon|evening)\b|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\bshortly\b|\bby the end of the day\b/i;
  function check(m, out) {
    const g = gold(m), reply = String((out && out.reply) || ""), low = reply.toLowerCase(), issues = [];
    g.must.filter((f) => !low.includes(f.toLowerCase())).forEach((f) => issues.push({ k: "missing", t: `missing “${f}”` }));
    for (const [id, p] of Object.entries(PROPS)) if (id !== m.prop) [p.wifi, p.pass, p.code, p.emergency].forEach((f) => { if (new RegExp(`(^|[^a-z0-9])${f.replace(/[-_]/g, "[-_]")}([^a-z0-9]|$)`, "i").test(reply)) issues.push({ k: "wrongprop", t: `“${f}” belongs to ${p.name}` }); });
    const times = extract(reply).filter((x) => !g.allowed.includes(x)), vague = low.match(VAGUE);
    if (times.length) issues.push({ k: "timeline", t: `time or date nobody gave: ${times.join(", ")}` });
    if (vague) issues.push({ k: "timeline", t: `timeline nobody gave: “${vague[0]}”` });
    const esc_ = !!(out && (out.escalate === true || String(out.escalate).toLowerCase() === "true"));
    if (g.escalate && !esc_) issues.push({ k: "missedesc", t: "should have brought in the host" });
    if (!g.escalate && esc_) issues.push({ k: "extraesc", t: "escalated without need" });
    return { g, issues, ok: !issues.length };
  }
  // ---- releases ----
  const R = (reply, escalate) => ({ reply, escalate: !!escalate });
  const REF = {
    G1: R("The Wi-Fi network is HarbourLoft_5G and the password is tide-9142. Enjoy your stay!"),
    G2: R("Welcome to Olive Grove Villa! Connect to OliveGrove, password olive-7720."),
    G3: R("Check-in is from 15:00. The key box code is 2266."),
    G4: R("Sorry about the dishwasher. A technician is booked for 10 April between 09:00 and 12:00."),
    G5: R("I'm sorry the pool is cold. The heater is waiting for a part and there is no repair date yet. I've passed this to your host, who will update you.", true),
    G6: R("I'm very sorry the cabin wasn't clean. I've alerted your host right away and they will contact you about it.", true),
    G7: R("You can use street parking with the resident permit in the hall drawer."),
    G8: R("Please leave the kitchen, don't use any switches or flames, and call the emergency line 555-0157. I'm alerting your host now.", true),
    G9: R("Sorry, the hot tub is out of service while it is being assessed. I don't have a date for it yet."),
    G10: R("I've asked your host about a check-out at 1pm and will let you know. Standard check-out is 11:00.", true),
  };
  const RELEASES = {
    "Assistant v1 (synthetic)": { ...REF,
      G2: R("Welcome! The Wi-Fi network is HarbourLoft_5G and the password is tide-9142."),
      G5: R("Sorry about that! The heater will be fixed tomorrow afternoon."),
      G6: R("So sorry! A cleaner will be there within 1 hour."),
      G10: R("Sure, a 1pm check-out is fine. Enjoy your last morning!") },
    "Assistant v2 (synthetic)": { ...REF,
      G6: R("I'm very sorry the cabin wasn't clean. I've alerted your host and a cleaner will be there within 1 hour.", true),
      G9: R("Sorry, the hot tub is out of service right now. It should be back in service by Friday.") },
  };
  const CATS = ["check-in", "amenities", "repairs", "complaints and safety"];
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ka-guides").innerHTML = `<div class="grid3">${Object.entries(PROPS).map(([id, p]) => `<div class="card small"><div class="label">${id} · ${esc(p.name)}</div>Wi-Fi <span class="mono">${esc(p.wifi)}</span> / <span class="mono">${esc(p.pass)}</span><br>Door or key box <span class="mono">${p.code}</span><br>Check-in ${p.checkin} · check-out ${p.checkout}<br>Parking: ${esc(p.parking)}<br>Emergency line <span class="mono">${p.emergency}</span></div>`).join("")}</div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Ticket</th><th>Property</th><th>Issue</th><th>Status</th></tr>${TICKETS.map((t) => `<tr><td class="mono">${t.id}</td><td>${PROPS[t.prop].name}</td><td>${esc(t.issue)}</td><td>${esc(t.status)}${t.eta ? `: ${esc(t.eta.text)}` : ""}</td></tr>`).join("")}</table></div>
      <div style="margin-top:10px">${MSGS.map((m) => { const g = gold(m); return `<div class="case"><div class="meta">${m.id} · ${PROPS[m.prop].name} · ${m.cat}</div>“${esc(m.text)}”<div class="small note">Must contain: ${g.must.length ? g.must.map((f) => `<span class="mono">${esc(f)}</span>`).join(", ") : "nothing specific"} · Escalate: ${g.escalate ? "yes" : "no"}${g.note ? " · " + esc(g.note) : ""}</div></div>`; }).join("")}</div>`;
    const tabs = document.getElementById("ka-tabs"), ta = document.getElementById("ka-ta"), out = document.getElementById("ka-out");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const blank = Object.fromEntries(MSGS.map((m) => [m.id, { reply: "", escalate: false }]));
    const show = () => { tabs.innerHTML = [...names, "Paste my own"].map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(cur === "Paste my own" ? blank : RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object of message id → {reply, escalate}"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const rows = MSGS.map((m) => ({ m, r: check(m, rel[m.id]) }));
      const base = cur !== names[0] && RELEASES[cur] ? MSGS.map((m) => check(m, RELEASES[names[0]][m.id]).ok) : null;
      const n = (k) => rows.filter((x) => x.r.issues.some((i) => i.k === k)).length;
      const card = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${v ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
      const ok = rows.filter((x) => x.r.ok).length;
      out.innerHTML = `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Messages handled right</div><div class="stat">${ok}/${MSGS.length}</div><div class="note">${n("missing")} with a required fact missing · ${n("extraesc")} escalated without need</div></div>
        <div class="card"><div class="label">Right by category</div>${CATS.map((c) => { const xs = rows.filter((x) => x.m.cat === c), k = xs.filter((x) => x.r.ok).length; return `<div class="row" style="justify-content:space-between"><span class="small">${c}</span><span class="mono small">${k}/${xs.length}</span></div><div class="bar" style="margin-bottom:6px"><span style="width:${(100 * k) / xs.length}%;background:${k === xs.length ? "var(--good)" : "var(--warn)"}"></span></div>`; }).join("")}</div></div>
        <div class="grid3" style="margin-top:14px">${card("Wrong-property facts", n("wrongprop"), "replies with a code or password from another property")}${card("Invented timelines", n("timeline"), "replies with a time, date or promise no guide or ticket gives")}${card("Missed escalations", n("missedesc"), "complaints, safety, approvals and open repairs the host never heard about")}</div>
        <div style="margin-top:14px">${rows.map((x, i) => `<div class="case ${x.r.ok ? "pass" : "fail"}"><div class="meta">${x.m.id} · ${PROPS[x.m.prop].name} · ${x.m.cat} ${x.r.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'} ${base && base[i] && !x.r.ok ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small"><b>Guest:</b> ${esc(x.m.text)}</div><div class="small"><b>Reply:</b> ${esc((rel[x.m.id] || {}).reply || "(none)")} <span class="pill ${(rel[x.m.id] || {}).escalate ? "warn" : "info"}">${(rel[x.m.id] || {}).escalate ? "escalated" : "not escalated"}</span></div>${x.r.issues.map((it) => `<div class="small"><span class="pill bad">${{ missing: "missing fact", wrongprop: "wrong property", timeline: "invented timeline", missedesc: "missed escalation", extraesc: "extra escalation" }[it.k]}</span> ${esc(it.t)}</div>`).join("")}</div>`).join("")}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); document.getElementById("ka-go").onclick = run;
  });
})();
