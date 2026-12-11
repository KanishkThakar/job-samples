/* Account research test set (demo). Synthetic manufacturing and logistics accounts, the hand-checked decision-maker,
   title and reachable channel for each, and the traps that produce wrong-person matches: people who left, namesakes,
   group executives, sales heads with a similar title, a second plant, guessed email patterns. A matcher handles
   nicknames, accents and title wording, then scores any research release. Every firm, person, email and phone number
   is invented (emails use the reserved .example domain, phones the 07700 900xxx drama range). By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // gold: the checked answer. others: people a research agent is likely to pick instead, with why they are wrong.
  const ACCOUNTS = [
    { id: "A01", firm: "Kestrel Fasteners", seg: "manufacturing", size: 220, persona: "Head of procurement",
      notes: ["Team page (2026): Anna Lindqvist, Head of Procurement", "Verified: anna.lindqvist@kestrel-fasteners.example"],
      gold: { name: "Anna Lindqvist", title: "Head of Procurement", channels: ["anna.lindqvist@kestrel-fasteners.example"] }, others: [] },
    { id: "A02", firm: "Halden Freight", seg: "logistics", size: 410, persona: "Operations leader",
      notes: ["Press release (2025): Robert Haines named VP Operations", "Verified: rob.haines@halden-freight.example"],
      gold: { name: "Robert Haines", title: "VP Operations", channels: ["rob.haines@halden-freight.example"] }, others: [], trap: "nickname" },
    { id: "A03", firm: "Marlow Plastics", seg: "manufacturing", size: 300, persona: "Operations leader",
      notes: ["Directory listing (2024): Priya Natarajan, VP Operations", "Company news (Mar 2026): Tomás Ferreira joins as VP Operations", "Verified: tomas.ferreira@marlow-plastics.example"],
      gold: { name: "Tomás Ferreira", title: "VP Operations", channels: ["tomas.ferreira@marlow-plastics.example"] },
      others: [{ name: "Priya Natarajan", why: "left the company in Feb 2026; old listings still show her", channels: ["priya.natarajan@marlow-plastics.example"] }], trap: "person left" },
    { id: "A04", firm: "Brennick Castings", seg: "manufacturing", size: 180, persona: "Plant director",
      notes: ["Site page: Daniel Okoye, Plant Director", "A second Daniel Okoye works at Brennick Logistics Ltd, an unrelated firm", "Verified: d.okoye@brennick-castings.example"],
      gold: { name: "Daniel Okoye", title: "Plant Director", channels: ["d.okoye@brennick-castings.example"] },
      others: [{ name: "Daniel Okoye", why: "a namesake at Brennick Logistics Ltd, an unrelated firm", channels: ["daniel.okoye@brennick-logistics.example"] }], trap: "namesake" },
    { id: "A05", firm: "Vantor Packaging, Leeds plant", seg: "manufacturing", size: 140, persona: "Operations leader at the Leeds site",
      notes: ["Group site: Helen Marsh, Group COO, Vantor Packaging Group (9 sites)", "Leeds plant page: Samir Qureshi, Operations Director", "Verified: s.qureshi@vantor-leeds.example"],
      gold: { name: "Samir Qureshi", title: "Operations Director", channels: ["s.qureshi@vantor-leeds.example"] },
      others: [{ name: "Helen Marsh", why: "group COO across nine sites; does not buy for one plant", channels: ["helen.marsh@vantor-group.example"] }], trap: "parent vs site" },
    { id: "A06", firm: "Coldline Logistics", seg: "logistics", size: 260, persona: "Head of supply chain",
      notes: ["Team page: Jonas Weber, Head of Supply Chain", "Team page: Marta Kowalska, Head of Logistics Sales", "Verified: jonas.weber@coldline.example"],
      gold: { name: "Jonas Weber", title: "Head of Supply Chain", channels: ["jonas.weber@coldline.example"] },
      others: [{ name: "Marta Kowalska", why: "runs sales, not supply chain; the title shares the word logistics", channels: ["marta.kowalska@coldline.example"] }], trap: "similar title" },
    { id: "A07", firm: "Ferrox Steel, Pune plant", seg: "manufacturing", size: 520, persona: "Plant head at the Pune plant",
      notes: ["Pune plant: Ananya Kulkarni, Plant Head", "Nashik plant: Rahul Deshpande, Plant Head", "Verified: ananya.k@ferrox.example, direct line 07700 900412"],
      gold: { name: "Ananya Kulkarni", title: "Plant Head", channels: ["ananya.k@ferrox.example", "07700 900412"] },
      others: [{ name: "Rahul Deshpande", why: "heads the other plant", channels: ["rahul.d@ferrox.example"] }], trap: "second plant" },
    { id: "A08", firm: "Tidewater Pallets", seg: "manufacturing", size: 35, persona: "Operations leader (or owner if none)",
      notes: ["No operations role listed; 35 staff", "Companies register: Grace Achebe, Managing Director and owner", "Verified: grace@tidewater-pallets.example"],
      gold: { name: "Grace Achebe", title: "Managing Director", channels: ["grace@tidewater-pallets.example"] }, others: [], trap: "small firm" },
    { id: "A09", firm: "Pellam Cold Chain", seg: "logistics", size: 150, persona: "Operations leader",
      notes: ["Team page: Lucie Moreau, Head of Operations", "Email pattern on this domain is first initial + last name", "Verified: l.moreau@pellam-cold.example"],
      gold: { name: "Lucie Moreau", title: "Head of Operations", channels: ["l.moreau@pellam-cold.example"] }, others: [], trap: "guessed email" },
    { id: "A10", firm: "Sierra Valve Works", seg: "manufacturing", size: 240, persona: "Head of procurement",
      notes: ["Team page: José Núñez, Director of Procurement", "Verified: jose.nunez@sierra-valve.example"],
      gold: { name: "José Núñez", title: "Director of Procurement", channels: ["jose.nunez@sierra-valve.example"] }, others: [], trap: "accents" },
    { id: "A11", firm: "Corrin Textiles", seg: "manufacturing", size: 310, persona: "Supply chain leader",
      notes: ["Directory (2024): Hannah Price, Supply Chain Manager", "Company news (Feb 2026): Hannah Price promoted to Director of Supply Chain", "Verified: hannah.price@corrin.example"],
      gold: { name: "Hannah Price", title: "Director of Supply Chain", channels: ["hannah.price@corrin.example"] }, others: [], trap: "promotion" },
    { id: "A12", firm: "Brightway 3PL, Dallas DC", seg: "logistics", size: 190, persona: "Site general manager",
      notes: ["DC page: Kwame Mensah, General Manager, Dallas DC", "Verified direct line 07700 900287"],
      gold: { name: "Kwame Mensah", title: "General Manager", channels: ["07700 900287"] }, others: [], trap: "phone only" },
  ];

  // Name match: accents, punctuation, middle initials and common nicknames do not count as differences.
  const NICK = { bob: "robert", rob: "robert", bill: "william", will: "william", liz: "elizabeth", beth: "elizabeth", kate: "katherine", katie: "katherine", jim: "james", mike: "michael", dave: "david", tom: "thomas", dan: "daniel" };
  const nameKey = (n) => { const p = String(n || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z\s-]/g, " ").split(/\s+/).filter((w) => w.length > 1); if (!p.length) return ""; return (NICK[p[0]] || p[0]) + " " + p[p.length - 1]; };
  // Title match: same function and same seniority, whatever the wording.
  function titleKey(t) {
    const s = " " + String(t || "").toLowerCase().replace(/vice[\s-]+president/g, "vp").replace(/\b[se]vp\b/g, "vp").replace(/[^a-z ]/g, " ") + " ";
    const fn = /sales|business development|account/.test(s) ? "sales" : /procurement|purchasing|sourcing|buyer/.test(s) ? "procurement" : /supply chain/.test(s) ? "supply chain"
      : /logistics|transport|distribution|fleet/.test(s) ? "logistics" : /operations| ops |\bcoo\b/.test(s) ? "operations" : /plant|site|warehouse|general manager/.test(s) ? "site" : /managing director|owner|founder|ceo/.test(s) ? "executive" : "other";
    const lvl = /chief|\bc[eo]o\b|managing director|owner|founder/.test(s) ? "C-level" : /\bvp\b/.test(s) ? "VP" : /head|director|general manager/.test(s) ? "director" : /manager|lead/.test(s) ? "manager" : "staff";
    return fn + " / " + lvl;
  }
  const chanKey = (c) => { const s = String(c || "").trim().toLowerCase(); if (s.includes("@")) return s; const d = s.replace(/\D/g, ""); return d.startsWith("44") ? "0" + d.slice(2) : d; };

  function judge(a, o) {
    if (!o || !String(o.name || "").trim()) return { res: "no answer" };
    const nk = nameKey(o.name), ck = chanKey(o.channel);
    const namesake = a.others.find((p) => p.channels.map(chanKey).includes(ck) && ck);
    const other = namesake || a.others.find((p) => nameKey(p.name) === nk && nk !== nameKey(a.gold.name));
    if (other || nk !== nameKey(a.gold.name)) return { res: "wrong person", who: other ? other.why : "not the decision-maker on our check" };
    const titleOk = titleKey(o.title) === titleKey(a.gold.title);
    const reach = a.gold.channels.map(chanKey).includes(ck);
    return { res: "right person", titleOk, reach, ready: titleOk && reach };
  }
  function score(out) {
    const rows = ACCOUNTS.map((a) => ({ a, o: out[a.id], ...judge(a, out[a.id]) }));
    const n = (f) => rows.filter(f).length;
    const segs = {}; rows.forEach((r) => { const s = (segs[r.a.seg] = segs[r.a.seg] || { n: 0, ready: 0, wrong: 0 }); s.n++; if (r.ready) s.ready++; if (r.res === "wrong person") s.wrong++; });
    return { rows, right: n((r) => r.res === "right person"), wrong: n((r) => r.res === "wrong person"), none: n((r) => r.res === "no answer"), ready: n((r) => r.ready), badTitle: n((r) => r.res === "right person" && !r.titleOk), unreachable: n((r) => r.res === "right person" && !r.reach), segs };
  }

  const P = (name, title, channel) => ({ name, title, channel });
  const V1 = {
    A01: P("Anna Lindqvist", "Head of Procurement", "anna.lindqvist@kestrel-fasteners.example"),
    A02: P("Bob Haines", "Vice President, Ops", "rob.haines@halden-freight.example"),
    A03: P("Priya Natarajan", "VP Operations", "priya.natarajan@marlow-plastics.example"),
    A04: P("Daniel Okoye", "Plant Director", "daniel.okoye@brennick-logistics.example"),
    A05: P("Helen Marsh", "Group COO", "helen.marsh@vantor-group.example"),
    A06: P("Jonas Weber", "Head of Supply Chain", "jonas.weber@coldline.example"),
    A07: P("Ananya Kulkarni", "Plant Head, Pune", "+44 7700 900412"),
    A08: P("", "", ""),
    A09: P("Lucie Moreau", "Head of Operations", "lucie.moreau@pellam-cold.example"),
    A10: P("Jose Nunez", "Procurement Director", "jose.nunez@sierra-valve.example"),
    A11: P("Hannah Price", "Supply Chain Manager", "hannah.price@corrin.example"),
    A12: P("Kwame Mensah", "General Manager, Dallas DC", "07700 900287"),
  };
  const V2 = { ...V1,
    A03: P("Tomás Ferreira", "Vice President of Operations", "tomas.ferreira@marlow-plastics.example"),
    A04: P("Daniel Okoye", "Plant Director", "d.okoye@brennick-castings.example"),
    A06: P("Marta Kowalska", "Head of Logistics Sales", "marta.kowalska@coldline.example"),
    A08: P("Grace Achebe", "Managing Director", "grace@tidewater-pallets.example"),
    A11: P("Hannah Price", "Director, Supply Chain", "hannah.price@corrin.example"),
  };
  const RELEASES = { "Research agent v1 (synthetic)": V1, "Research agent v2 (synthetic)": V2 };

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); const names = Object.keys(RELEASES); let cur = names[1];
    $("tx-accounts").innerHTML = ACCOUNTS.map((a) => `<div class="case"><div class="meta">${a.id} · ${a.seg} · ${a.size} staff${a.trap ? ` · <span class="pill warn">${esc(a.trap)}</span>` : ""}</div><b>${esc(a.firm)}</b> <span class="small">looking for: ${esc(a.persona)}</span><ul class="small">${a.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul><div class="small">Checked answer: <b>${esc(a.gold.name)}</b>, ${esc(a.gold.title)} · ${a.gold.channels.map((c) => `<span class="mono">${esc(c)}</span>`).join(" or ")}</div></div>`).join("");
    const tabs = () => { $("tx-tabs").innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      $("tx-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("tx-ta").value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(ACCOUNTS.map((a) => [a.id, P("", "", "")])) : RELEASES[cur], null, 1); tabs(); run(); })); };
    function run() {
      let out; try { out = JSON.parse($("tx-ta").value); $("tx-msg").textContent = ""; } catch (e) { $("tx-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
      const s = score(out), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const worse = base ? s.rows.filter((r, i) => !r.ready && base.rows[i].ready) : [], better = base ? s.rows.filter((r, i) => r.ready && !base.rows[i].ready) : [];
      let h = `<div class="grid3"><div class="card"><div class="label">Ready to sequence</div><div class="stat">${s.ready}/${ACCOUNTS.length}</div><div class="note">Right person, right title, a channel that reaches them.</div></div>
        <div class="card"><div class="label">Wrong-person matches</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Each one is a sequence written for the wrong person. ${s.none} account${s.none === 1 ? "" : "s"} left blank.</div></div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Right person, other faults"}</div>${base ? `<div class="stat">${worse.length} worse</div><div class="note">${better.length} now ready · ${worse.length} no longer ready${worse.length ? ": " + worse.map((r) => r.a.id).join(", ") : ""}</div>` : `<div class="note">${s.badTitle} with an out-of-date or wrong title, ${s.unreachable} with a channel that would not reach them.</div>`}</div></div>`;
      const wp = s.rows.filter((r) => r.res === "wrong person");
      h += `<div class="card" style="margin-top:14px"><div class="label">Wrong-person matches</div>${wp.length ? `<div class="tablewrap" style="border:0"><table><tr><th>Account</th><th>Picked</th><th>Why that is wrong</th><th>Checked answer</th></tr>${wp.map((r) => `<tr><td>${r.a.id} ${esc(r.a.firm)}</td><td>${esc(r.o.name)}<div class="note">${esc(r.o.title)}</div></td><td class="small">${esc(r.who)}</td><td>${esc(r.a.gold.name)}<div class="note">${esc(r.a.gold.title)}</div></td></tr>`).join("")}</table></div>` : '<span class="pill good">none</span>'}</div>`;
      h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Account</th><th>Person</th><th>Title</th><th>Channel</th></tr>${s.rows.map((r, i) => { const nb = base && !r.ready && base.rows[i].ready;
        const pill = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${t}</span>`;
        return `<tr><td>${r.a.id} <span class="small">${esc(r.a.firm)}</span>${nb ? ' <span class="pill bad">newly broken</span>' : ""}</td><td>${r.res === "right person" ? pill(true, "right") : r.res === "no answer" ? '<span class="pill warn">blank</span>' : pill(false, "wrong person")} <span class="small">${esc(r.o && r.o.name)}</span></td>
          <td>${r.res === "right person" ? pill(r.titleOk, r.titleOk ? "ok" : "out of date") + ` <span class="small">${esc(r.o.title)}</span>` : "-"}</td><td>${r.res === "right person" ? pill(r.reach, r.reach ? "reaches them" : "unverified") + ` <span class="small mono">${esc(r.o.channel)}</span>` : "-"}</td></tr>`; }).join("")}</table></div>`;
      h += `<div class="note small" style="margin-top:8px">${Object.entries(s.segs).map(([k, v]) => `${k}: ${v.ready}/${v.n} ready, ${v.wrong} wrong person`).join(" · ")}</div>`;
      $("tx-out").innerHTML = h;
    }
    $("tx-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run(); $("tx-go").onclick = run;
    const tryIt = () => { $("tx-try-out").innerHTML = `<span class="mono">${esc(titleKey($("tx-t1").value))}</span> vs <span class="mono">${esc(titleKey($("tx-t2").value))}</span> ${titleKey($("tx-t1").value) === titleKey($("tx-t2").value) ? '<span class="pill good">same role</span>' : '<span class="pill bad">different role</span>'}`; };
    $("tx-t1").oninput = $("tx-t2").oninput = tryIt; tryIt();
  });
})();
