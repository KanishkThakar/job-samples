/* Race listing data checks (demo). Twenty-four synthetic race listings, each with the previous edition's date and a
   saved copy of what the organiser's page says. The checks flag duplicate events (same town, close dates, similar
   names once years, ordinals, sponsors and distance words are removed, at least one shared distance), dates that look
   carried over from the previous edition, distances and surfaces that do not match the organiser's page or the
   distance's own label, and listings with no usable ticket link. Then they write a weekly report grouped by
   organiser. Towns, races, organisers and sponsors are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const WEEK = "2026-12-14"; // the Monday this report is for
  const MAR = 42.195, HALF = 21.0975; // km, as defined for road running
  const DAY = 864e5, toD = (s) => new Date(s + "T00:00:00Z"), iso = (t) => new Date(t).toISOString().slice(0, 10), addDays = (s, n) => iso(toD(s).getTime() + n * DAY);
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], wd = (s) => WD[toD(s).getUTCDay()];
  const lab = (km) => (km === MAR ? "Marathon" : km === HALF ? "Half marathon" : `${km}K`);
  const D = (...kms) => kms.map((km) => ({ label: lab(km), km }));
  const ORGS = { "ORG-901": "Trotwhistle Events", "ORG-902": "Quibbleton Harriers", "ORG-903": "Vartok Run Co", "ORG-904": "Snorhaven Trail Club", "ORG-905": "Pacewick Promotions", "ORG-906": "Oxwamble Joggers", "ORG-907": "Ferngrumble Outdoors", "ORG-908": "Zippity Racing" };
  // id, name, town, date, distances, surface, organiser, ticket, overrides {prev, page}
  const L = (id, name, town, date, dist, surface, org, o = {}) => {
    const x = { id, name, town, date, distances: dist, surface, organiser: org, ticket_url: o.ticket !== undefined ? o.ticket : `https://tickets.example/${id.toLowerCase()}`, prev_edition: o.prev || addDays(date, -364) };
    x.organiser_page = Object.assign({ date: x.date, distances_km: dist.map((d) => d.km), surface }, o.page || {});
    return x;
  };
  const LIST = [
    L("EV-9101", "Zelmore Riverside 10K", "Zelmore", "2027-01-17", D(10), "road", "ORG-901"),
    L("EV-9102", "Quibbleton Winter Half", "Quibbleton", "2027-02-07", D(HALF), "road", "ORG-902"),
    L("EV-9103", "Vartok City Marathon", "Vartok", "2027-04-11", D(10, HALF), "road", "ORG-903", { page: { distances_km: [10, HALF, MAR] } }),
    L("EV-9104", "Snorhaven Lakes Trail 25K", "Snorhaven", "2027-03-13", D(25, 12), "trail", "ORG-904"),
    L("EV-9105", "Glimbury Harbour Half Marathon", "Glimbury", "2027-05-09", D(HALF, 5), "road", "ORG-905"),
    L("EV-9106", "Oxwamble Spring 5K", "Oxwamble", "2027-03-27", D(5), "mixed", "ORG-906"),
    L("EV-9107", "Zelmore Hills Ultra", "Zelmore", "2027-06-12", D(50), "trail", "ORG-901"),
    L("EV-9108", "Quibbleton Bridges 10K", "Quibbleton", "2027-06-21", D(10), "road", "ORG-902", { prev: "2026-06-21", page: { date: "2027-06-20" } }),
    L("EV-9109", "Vartok Track 5000", "Vartok", "2027-07-03", D(5), "track", "ORG-903"),
    L("EV-9110", "Snorhaven Forest 15K", "Snorhaven", "2027-08-15", D(15), "road", "ORG-904", { page: { surface: "trail" } }),
    L("EV-9111", "Vartok Forest 10K 2027", "Vartok", "2027-09-05", D(10), "trail", "ORG-907"),
    L("EV-9112", "Quibbleton Night 5K", "Quibbleton", "2027-09-18", D(5), "road", "ORG-902"),
    L("EV-9113", "Quibbleton Hills Trail 30K", "Quibbleton", "2027-09-19", D(30), "trail", "ORG-908"),
    L("EV-9114", "Glimbury New Year 10K", "Glimbury", "2026-01-01", D(10), "road", "ORG-905", { prev: "2026-01-01", page: { date: "2027-01-01" } }),
    L("EV-9115", "Oxwamble Canal Half", "Oxwamble", "2027-10-10", D(HALF, 10), "road", "ORG-906"),
    L("EV-9116", "Zelmore Autumn Marathon", "Zelmore", "2027-10-24", D(MAR, HALF), "road", "ORG-901", { ticket: "" }),
    L("EV-9117", "Snorhaven Coastal Half", "Snorhaven", "2027-11-07", [{ label: "Half marathon", km: 10 }], "road", "ORG-904", { page: { distances_km: [HALF] } }),
    L("EV-9118", "Glimbury Christmas Day 5K", "Glimbury", "2027-12-25", D(5), "road", "ORG-905", { prev: "2026-12-25" }),
    L("EV-9119", "Vartok Valley Trail 40K", "Vartok", "2027-05-22", D(40, 20), "trail", "ORG-907"),
    L("EV-9120", "Snorkatek Glimbury Harbour Half", "Glimbury", "2027-05-09", D(HALF), "road", "ORG-905"),
    L("EV-9121", "Oxwamble Parkland 5K", "Oxwamble", "2027-06-26", D(5), "mixed", "ORG-906"),
    L("EV-9122", "Zelmore Summer Mile", "Zelmore", "2027-07-17", [{ label: "Mile", km: 1.609 }], "track", "ORG-908", { ticket: "tbc" }),
    L("EV-9123", "Quibbleton Riverside 10K", "Quibbleton", "2027-04-25", D(10), "road", "ORG-902"),
    L("EV-9124", "10th Vartok Forest 10K", "Vartok", "2027-09-04", D(10), "trail", "ORG-907"),
  ];
  const SPONSORS = ["snorkatek"]; // sponsor names seen in titles, kept as a list your team maintains
  const PLANTED = [{ ids: ["EV-9105", "EV-9120"], type: "duplicate" }, { ids: ["EV-9111", "EV-9124"], type: "duplicate" }, { ids: ["EV-9108"], type: "date" }, { ids: ["EV-9114"], type: "date" },
    { ids: ["EV-9103"], type: "distance" }, { ids: ["EV-9117"], type: "distance" }, { ids: ["EV-9110"], type: "surface" }, { ids: ["EV-9116"], type: "ticket" }, { ids: ["EV-9122"], type: "ticket" }];
  const GENERIC = new Set(["the", "run", "race", "road", "half", "marathon", "ultra", "trail", "annual", "k"]);
  const toks = (e) => new Set(e.name.toLowerCase().replace(/\b\d+(st|nd|rd|th)\b/g, " ").replace(/\b(19|20)\d\d\b/g, " ").replace(/\b\d+(\.\d+)?k\b/g, " ").split(/[^a-z]+/).filter((w) => w && !GENERIC.has(w) && !SPONSORS.includes(w) && w !== e.town.toLowerCase()));
  const jac = (a, b) => { const A = toks(a), B = toks(b), i = [...A].filter((x) => B.has(x)).length; return A.size + B.size - i ? i / (A.size + B.size - i) : 0; };
  const near = (a, b) => Math.abs(a - b) <= 0.15;
  function labelKm(label) { const l = label.toLowerCase(); if (/half/.test(l)) return HALF; if (/^marathon/.test(l)) return MAR; const m = l.match(/^(\d+(\.\d+)?)k$/); return m ? +m[1] : null; }
  function check(list, P) {
    const flags = Object.fromEntries(list.map((e) => [e.id, []])), add = (id, type, sev, text) => flags[id] && flags[id].push({ type, sev, text });
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; if (a.town !== b.town) continue;
      const gap = Math.abs(toD(a.date) - toD(b.date)) / DAY, sim = jac(a, b), shared = a.distances.some((x) => b.distances.some((y) => near(x.km, y.km)));
      if (gap <= P.days && sim >= P.sim && shared) { const t = `${a.id} and ${b.id} look like one event: ‘${a.name}’ / ‘${b.name}’, ${gap ? gap + " day" + (gap > 1 ? "s" : "") + " apart" : "same date"}, name similarity ${sim.toFixed(2)}`; add(a.id, "duplicate", "high", t); add(b.id, "duplicate", "high", t); }
    }
    for (const e of list) {
      const pg = e.organiser_page, p = e.prev_edition;
      if (e.date <= p) add(e.id, "date", "high", `listed date ${e.date} is not after the previous edition (${p})${pg && pg.date !== e.date ? `; organiser page says ${pg.date}` : ""}`);
      else if (e.date.slice(5) === p.slice(5) && wd(e.date) !== wd(p)) {
        if (!pg) add(e.id, "date", "review", `same day and month as the previous edition but the weekday moved from ${wd(p)} to ${wd(e.date)}; no organiser page to confirm`);
        else if (pg.date !== e.date) add(e.id, "date", "high", `looks carried over: same day and month as the previous edition (${p}, ${wd(p)}) with the year changed, now a ${wd(e.date)}; organiser page says ${pg.date} (${wd(pg.date)})`);
      } else if (pg && pg.date !== e.date) add(e.id, "date", "high", `listed ${e.date}, organiser page says ${pg.date}`);
      if (e.date < WEEK && !(e.date <= p)) add(e.id, "date", "review", `date ${e.date} has passed but the listing is still live`);
      for (const d of e.distances) { const k = labelKm(d.label); if (k != null && !near(k, d.km)) add(e.id, "distance", "high", `distance labelled ‘${d.label}’ is entered as ${d.km} km`); }
      if (pg) {
        const miss = pg.distances_km.filter((k) => !e.distances.some((d) => near(d.km, k))), extra = e.distances.filter((d) => !pg.distances_km.some((k) => near(d.km, k)));
        if (miss.length || extra.length) add(e.id, "distance", "high", [miss.length ? `organiser page also has ${miss.map((k) => lab(k) + (lab(k).endsWith("K") ? "" : ` (${k} km)`)).join(", ")}` : "", extra.length ? `listing has ${extra.map((d) => `${d.label} ${d.km} km`).join(", ")} not on the organiser page` : ""].filter(Boolean).join("; "));
        if (pg.surface !== e.surface) add(e.id, "surface", "high", `listed as ${e.surface}, organiser page says ${pg.surface}`);
      }
      if (!/^https:\/\/[^\s/]+\.[^\s/]+\/\S*/.test(e.ticket_url || "")) add(e.id, "ticket", "high", e.ticket_url ? `ticket link ‘${e.ticket_url}’ is not a usable URL` : "no ticket link");
    }
    return flags;
  }
  function timeline(list, flags) {
    const towns = [...new Set(list.map((e) => e.town))].sort(), W = 680, Lm = 86, R = 12, t0 = toD("2026-12-01").getTime(), t1 = toD("2028-01-01").getTime(), H = 26 + towns.length * 26;
    const x = (s) => Lm + Math.max(0, Math.min(1, (toD(s).getTime() - t0) / (t1 - t0))) * (W - Lm - R);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Listings by date and town">`;
    for (let m = 0; m <= 13; m++) { const d = iso(Date.UTC(2026, 11 + m, 1)); s += `<line x1="${x(d)}" x2="${x(d)}" y1="4" y2="${H - 20}" stroke="#ecebe5"/>${m < 13 ? `<text x="${x(d) + 3}" y="${H - 6}" font-size="10" fill="#5d6170">${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][(11 + m) % 12]}</text>` : ""}`; }
    s += `<line x1="${x(WEEK)}" x2="${x(WEEK)}" y1="4" y2="${H - 20}" stroke="#2f5bea" stroke-dasharray="3 2"/>`;
    towns.forEach((tw, i) => { const y = 18 + i * 26; s += `<text x="${Lm - 8}" y="${y + 4}" font-size="11.5" text-anchor="end" fill="#17181c">${tw}</text>`;
      list.filter((e) => e.town === tw).forEach((e) => { const f = flags[e.id], c = f.some((z) => z.sev === "high") ? "#b3261e" : f.length ? "#c08a2c" : "#1f7a4d"; s += `<circle cx="${x(e.date)}" cy="${y}" r="5.5" fill="${c}" fill-opacity=".8"><title>${esc(e.id)} ${esc(e.name)} ${e.date}${f.length ? ": " + esc(f.map((z) => z.type).join(", ")) : ""}</title></circle>`; }); });
    return s + `</svg><div class="row small" style="gap:14px"><span style="color:#1f7a4d">● clean</span><span style="color:#b3261e">● needs a fix</span><span style="color:#c08a2c">● needs a look</span><span style="color:#2f5bea">┆ report week</span></div>`;
  }
  let LAST = null;
  function run() {
    const $ = (id) => document.getElementById(id);
    let list; try { list = JSON.parse($("ra-ta").value); if (!Array.isArray(list)) throw new Error("expected a JSON array of listings"); } catch (e) { $("ra-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    list.forEach((e) => { e.distances = e.distances || []; e.name = e.name || ""; e.town = e.town || ""; });
    const P = { days: +$("ra-days").value, sim: +$("ra-sim").value }, flags = check(list, P);
    const types = ["duplicate", "date", "distance", "surface", "ticket"], cnt = Object.fromEntries(types.map((t) => [t, list.filter((e) => flags[e.id].some((f) => f.type === t)).length]));
    const bad = list.filter((e) => flags[e.id].length);
    const caught = PLANTED.filter((p) => p.ids.every((id) => flags[id] && flags[id].some((f) => f.type === p.type))).length;
    const falseF = list.filter((e) => flags[e.id].some((f) => !PLANTED.some((p) => p.type === f.type && p.ids.includes(e.id)))).length;
    LAST = { list, flags };
    $("ra-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Listings that need attention</div><div class="stat" style="color:var(--bad)">${bad.length} <small>of ${list.length}</small></div><div class="note">${types.map((t) => `${cnt[t]} ${t}`).join(" · ")}</div></div>
      <div class="card"><div class="label">Planted problems caught</div><div class="stat">${caught}/${PLANTED.length}</div><div class="note">${falseF} listing${falseF === 1 ? "" : "s"} flagged with no planted problem.</div></div>
      <div class="card"><div class="label">Organisers to contact</div><div class="stat">${new Set(bad.map((e) => e.organiser)).size} <small>of ${new Set(list.map((e) => e.organiser)).size}</small></div><div class="note">One message per organiser, grouped below.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Listings by date and town</div>${timeline(list, flags)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Listing</th><th>Date</th><th>Distances</th><th>Surface</th><th>Flags</th></tr>${list.map((e) => `<tr><td><b class="mono">${esc(e.id)}</b> ${esc(e.name)} <span class="note">${esc(e.town)}</span></td><td class="mono">${esc(e.date)} <span class="note">${wd(e.date)}</span></td><td class="small">${e.distances.map((d) => esc(d.label)).join(", ")}</td><td>${esc(e.surface)}</td><td>${flags[e.id].length ? flags[e.id].map((f) => `<div class="small"><span class="pill ${f.sev === "high" ? "bad" : "warn"}">${f.type}</span> ${esc(f.text)}</div>`).join("") : '<span class="pill good">clean</span>'}</td></tr>`).join("")}</table></div>`;
    const byOrg = {}; bad.forEach((e) => (byOrg[e.organiser] = byOrg[e.organiser] || []).push(e));
    const lines = [`Race listing checks, week of ${WEEK}`, `${list.length} listings checked, ${bad.length} need attention (${types.map((t) => `${cnt[t]} ${t}`).join(", ")}).`, ""];
    Object.keys(byOrg).sort().forEach((o) => { lines.push(`${o} ${ORGS[o] || ""} (${byOrg[o].length} listing${byOrg[o].length > 1 ? "s" : ""})`); byOrg[o].forEach((e) => flags[e.id].forEach((f) => lines.push(`  ${e.id} ${e.name}: [${f.type}] ${f.text}`))); lines.push(""); });
    $("ra-report").textContent = lines.join("\n");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ra-ta").value = JSON.stringify(LIST, null, 1);
    ["ra-days", "ra-sim"].forEach((id) => ($(id).oninput = run)); $("ra-go").onclick = run;
    $("ra-dl").onclick = () => { if (!LAST) return; const q = (s) => `"${String(s).replace(/"/g, '""')}"`, rows = [["listing", "name", "organiser", "check", "severity", "detail"].join(",")]; LAST.list.forEach((e) => LAST.flags[e.id].forEach((f) => rows.push([e.id, e.name, e.organiser, f.type, f.sev, f.text].map(q).join(",")))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); a.download = `race-listing-checks-${WEEK}.csv`; a.click(); };
    run();
  });
})();
