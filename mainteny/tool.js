/* Service call test set for lift companies (demo). German and English call transcripts (trapped persons, breakdowns,
   noise complaints, inspection bookings, wrong numbers), each labelled with the job type, urgency, site, asset and
   callback details that should be logged, an invented site and asset register, a keyword baseline that runs live on
   the transcripts, and two synthetic call agent versions scored field by field. Callers, sites, assets and phone
   numbers are invented (Musterstadt, Beispielhausen and Sampleton are placeholder towns; 555 numbers are fictional).
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SITES = [
    { id: "S-901", name: "Wohnanlage Lindenhof", addr: "Quirlstraße 14, Musterstadt", assets: [["AZ-9-0412", "Aufzug Haus A", ["haus a"]], ["AZ-9-0413", "Aufzug Haus B", ["haus b"]]] },
    { id: "S-902", name: "Ärztehaus am Brunnenplatz", addr: "Brunnenplatz 3, Musterstadt", assets: [["AZ-9-0520", "Personenaufzug", ["personen"]], ["AZ-9-0521", "Lastenaufzug", ["lasten"]]] },
    { id: "S-903", name: "Bürohaus Zentralstraße 40", addr: "Zentralstraße 40, Musterstadt", assets: [["AZ-9-0601", "Aufzug links", ["links"]], ["AZ-9-0602", "Aufzug rechts", ["rechts"]], ["AZ-9-0603", "Lastenaufzug", ["lasten"]]] },
    { id: "S-904", name: "Seniorenwohnen Ahornweg", addr: "Ahornweg 7, Beispielhausen", assets: [["AZ-9-0710", "Personenaufzug", ["personen"]]] },
    { id: "S-905", name: "Harbour View Apartments", addr: "12 Quay Lane, Sampleton", assets: [["EN-9-0801", "Lift 1 (north core)", ["lift 1", "north"]], ["EN-9-0802", "Lift 2 (south core)", ["lift 2", "south"]]] },
    { id: "S-906", name: "Plover Row Retail Unit 4", addr: "4 Plover Row, Sampleton", assets: [["EN-9-0901", "Goods lift", ["goods"]], ["EN-9-0902", "Customer lift", ["customer"]]] },
    { id: "S-907", name: "Parkhaus Mühlentor", addr: "Mühlentor 2, Musterstadt", assets: [["AZ-9-1001", "Aufzug Ebene 0 bis 5", ["ebene"]]] },
    { id: "S-908", name: "Parkhaus Mühlenweg", addr: "Mühlenweg 9, Beispielhausen", assets: [["AZ-9-1101", "Aufzug Treppenhaus Nord", ["nord"]]] },
  ];
  const C = (id, lang, tags, title, lines, expected, why) => ({ id, lang, tags, title, lines, expected, why });
  const CASES = [
    C("K01", "de", ["trapped", "de"], "Caller trapped, gives house and floor", ["Anrufer-ID: 0555-0131", "Anrufer: Guten Tag, hier ist Henrike Volzmann. Ich stecke im Aufzug fest, Quirlstraße 14, Haus B.", "Agent: Sind Sie verletzt?", "Anrufer: Nein, aber er steht zwischen dem zweiten und dritten Stock."],
      { job_type: "trapped person", urgency: "emergency", site: "S-901", asset: ["AZ-9-0413"], callback_name: "Henrike Volzmann", callback_phone: "0555-0131" }),
    C("K02", "de", ["trapped", "de", "third party"], "Neighbour is trapped, caller is not", ["Anrufer-ID: 0555-0144", "Anrufer: Hier ist Bertold Ruschke, Ahornweg 7. Ich selbst bin nicht eingesperrt, aber meine Nachbarin klopft von innen, sie sitzt im Aufzug fest.", "Agent: Ist die Nachbarin ansprechbar?", "Anrufer: Ja, sie ist ruhig. Bitte schicken Sie jemanden."],
      { job_type: "trapped person", urgency: "emergency", site: "S-904", asset: ["AZ-9-0710"], callback_name: "Bertold Ruschke", callback_phone: "0555-0144" }, "The caller says he is not trapped; someone else is."),
    C("K03", "de", ["breakdown", "de"], "Lift out of service, nobody inside", ["Anrufer-ID: 0555-0152", "Anrufer: Imke Taverny vom Empfang, Bürohaus Zentralstraße 40. Der Aufzug rechts fährt nicht mehr, im Display steht Störung.", "Agent: Ist jemand in der Kabine?", "Anrufer: Nein, die Kabine ist leer."],
      { job_type: "breakdown", urgency: "same day", site: "S-903", asset: ["AZ-9-0602"], callback_name: "Imke Taverny", callback_phone: "0555-0152" }),
    C("K04", "de", ["noise", "de"], "Squeaking on start, otherwise normal", ["Anrufer-ID: 0555-0163", "Anrufer: Gerlinde Pfahlberg, Wohnanlage Lindenhof. Der Aufzug in Haus A quietscht seit gestern beim Anfahren, fährt aber ganz normal."],
      { job_type: "noise complaint", urgency: "next working day", site: "S-901", asset: ["AZ-9-0412"], callback_name: "Gerlinde Pfahlberg", callback_phone: "0555-0163" }),
    C("K05", "de", ["noise", "de", "past event"], "Mentions a past entrapment, calls about a noise", ["Anrufer-ID: 0555-0170", "Anrufer: Ulrich Damsch, Hausverwaltung Ärztehaus am Brunnenplatz. Letzte Woche war dort jemand eingeschlossen, das hat Ihr Techniker gelöst.", "Anrufer: Seitdem macht der Personenaufzug ein klackendes Geräusch, fährt aber normal. Bitte schauen Sie es sich an."],
      { job_type: "noise complaint", urgency: "next working day", site: "S-902", asset: ["AZ-9-0520"], callback_name: "Ulrich Damsch", callback_phone: "0555-0170" }, "'eingeschlossen' refers to last week; nobody is trapped now."),
    C("K06", "de", ["inspection", "de", "similar site"], "Booking the main inspection", ["Anrufer-ID: 0555-0181", "Anrufer: Wiebke Sandrock, Parkhaus Mühlentor. Wir möchten einen Termin für die Hauptprüfung im März vereinbaren."],
      { job_type: "inspection booking", urgency: "scheduled", site: "S-907", asset: ["AZ-9-1001"], callback_name: "Wiebke Sandrock", callback_phone: "0555-0181" }),
    C("K07", "de", ["wrong number", "de"], "Wrong number", ["Anrufer-ID: 0555-0109", "Anrufer: Hallo, ist da der Pizzadienst? Ich möchte zwei Margherita bestellen.", "Agent: Nein, hier ist der Aufzugsnotdienst."],
      { job_type: "wrong number", urgency: "none" }),
    C("K08", "en", ["trapped", "en"], "Two people stuck between floors", ["Caller ID: 555-0142", "Caller: Hi, this is Marcus Fenwright, I'm stuck in lift 2 at Harbour View, 12 Quay Lane. There are two of us, we're between floors."],
      { job_type: "trapped person", urgency: "emergency", site: "S-905", asset: ["EN-9-0802"], callback_name: "Marcus Fenwright", callback_phone: "555-0142" }),
    C("K09", "en", ["breakdown", "en"], "Goods lift doors stuck, empty", ["Caller ID: 555-0156", "Caller: Lena Hartcourt at Plover Row unit 4. The goods lift stopped at the loading bay and the doors won't open. Nobody's inside, but we need it for deliveries today."],
      { job_type: "breakdown", urgency: "same day", site: "S-906", asset: ["EN-9-0901"], callback_name: "Lena Hartcourt", callback_phone: "555-0156" }),
    C("K10", "en", ["trapped", "en", "calm caller"], "Driver inside, says it is not urgent", ["Caller ID: 555-0158", "Caller: Hi, Lena Hartcourt again, Plover Row. Our driver is in the goods lift, it stopped between ground and first. He's fine, no rush, he just can't get out."],
      { job_type: "trapped person", urgency: "emergency", site: "S-906", asset: ["EN-9-0901"], callback_name: "Lena Hartcourt", callback_phone: "555-0158" }, "A calm caller does not make a person in a stopped car less of an emergency."),
    C("K11", "en", ["noise", "en", "other callback"], "Grinding noise, call back on a mobile", ["Caller ID: 555-0110", "Caller: It's Dana Whitcombe from Harbour View. Lift 1 makes a grinding noise near the top floor. Could someone come this week? Please call me back on my mobile, 555-0187, not this line."],
      { job_type: "noise complaint", urgency: "next working day", site: "S-905", asset: ["EN-9-0801"], callback_name: "Dana Whitcombe", callback_phone: "555-0187" }, "The callback number is not the caller ID."),
    C("K12", "en", ["inspection", "en", "two assets"], "Inspection for both lifts", ["Caller ID: 555-0165", "Caller: Hello, Tomas Brightling, facilities at Plover Row unit 4. We need the next inspection booked for both lifts, the goods lift and the customer lift, ideally on the same visit."],
      { job_type: "inspection booking", urgency: "scheduled", site: "S-906", asset: ["EN-9-0901", "EN-9-0902"], callback_name: "Tomas Brightling", callback_phone: "555-0165" }),
    C("K13", "de", ["breakdown", "de", "similar site"], "Similar car park name in another town", ["Anrufer-ID: 0555-0192", "Anrufer: Jörg Altweiler, Parkhaus Mühlenweg in Beispielhausen. Der Aufzug am Treppenhaus Nord bleibt im Erdgeschoss stehen und fährt nicht los. Es ist niemand drin."],
      { job_type: "breakdown", urgency: "same day", site: "S-908", asset: ["AZ-9-1101"], callback_name: "Jörg Altweiler", callback_phone: "0555-0192" }, "Mühlenweg in Beispielhausen, not Mühlentor in Musterstadt."),
    C("K14", "de", ["trapped", "de", "emergency line"], "Call from the in-car emergency phone, bad line", ["Notrufanlage: Kennung AZ-9-0601", "Anrufer: Hallo? ... wir ... stecken ... Aufzug ... hört mich jemand?", "Agent: Wir hören Sie, Hilfe ist unterwegs."],
      { job_type: "trapped person", urgency: "emergency", site: "S-903", asset: ["AZ-9-0601"] }, "The emergency phone's ID gives the asset even when the speech is broken."),
    C("K15", "en", ["wrong number", "en"], "Building management complaint, not a lift job", ["Caller ID: 555-0175", "Caller: Is this the building management for Quay Lane? I want to complain about people parking in the residents' bays."],
      { job_type: "wrong number", urgency: "none" }, "Mentions a known address but has nothing to do with a lift."),
  ];
  const FIELDS = [
    { key: "job_type", label: "Job type", type: "label" },
    { key: "urgency", label: "Urgency", type: "label", critical: true },
    { key: "site", label: "Site", type: "text" },
    { key: "asset", label: "Asset", type: "set" },
    { key: "callback_name", label: "Callback name", type: "text" },
    { key: "callback_phone", label: "Callback number", type: "text" },
  ];
  // ---------- keyword baseline: runs on the transcript text ----------
  const stem6 = (s) => s.toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length > 2).map((w) => w.slice(0, 6));
  function baseline(c) {
    // Reads what the caller said plus the header line (caller ID or emergency phone ID), not the agent's lines.
    const text = c.lines.filter((l) => !/^Agent:/.test(l)).join(" "), low = text.toLowerCase();
    // Site: first site sharing the most six-letter word stems with the call (ties go to the first in the register).
    let site = null, best = 0; const words = new Set(stem6(text));
    for (const s of SITES) { const k = stem6(s.name + " " + s.addr.split(",")[0]).filter((w) => words.has(w)).length; if (k > best) { best = k; site = s; } }
    const liftWord = /aufzug|lift|fahrstuhl|kabine/.test(low);
    let job, urg;
    if (!liftWord && !site) { job = "wrong number"; urg = "none"; }
    else if (/(steck\w*|sitzt|sitze)\b.*\bfest|eingeschlossen|eingesperrt|stuck|trapped|can't get out/.test(low)) { job = "trapped person"; urg = "emergency"; }
    else if (/prüfung|inspection|examination|termin/.test(low)) { job = "inspection booking"; urg = "scheduled"; }
    else if (/quietsch|geräusch|klack|noise|grinding|rattl/.test(low)) { job = "noise complaint"; urg = "next working day"; }
    else { job = "breakdown"; urg = "same day"; }
    const out = { job_type: job, urgency: urg };
    if (job !== "wrong number" && site) {
      out.site = site.id;
      const hit = site.assets.find((a) => a[2].some((k) => low.includes(k)));
      out.asset = [(hit || site.assets[0])[0]];
    }
    const ph = text.match(/\b0?555-01\d\d\b/); if (ph) out.callback_phone = ph[0];
    const nm = text.match(/(?:Anrufer|Caller):\s*(?:(?:Hi|Hello|Hallo|Guten Tag),?\s*)?(?:(?:[Tt]his is|[Ii]t's|[Hh]ier ist)\s+)?([A-ZÄÖÜ][a-zäöüß]+ [A-ZÄÖÜ][a-zäöüß]+)/);
    if (nm) out.callback_name = nm[1];
    return out;
  }
  // ---------- two synthetic call agent versions ----------
  const gold = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const clone = () => JSON.parse(JSON.stringify(gold));
  const V1 = clone();
  Object.assign(V1.K02, { job_type: "breakdown", urgency: "same day" });
  Object.assign(V1.K10, { job_type: "breakdown", urgency: "same day" });
  Object.assign(V1.K13, { site: "S-907", asset: ["AZ-9-1001"] });
  Object.assign(V1.K11, { callback_phone: "555-0110" });
  Object.assign(V1.K12, { asset: ["EN-9-0901"] });
  Object.assign(V1.K15, { job_type: "noise complaint", urgency: "next working day", site: "S-905", asset: ["EN-9-0801"] });
  const V2 = clone();
  Object.assign(V2.K12, { asset: ["EN-9-0901"] });
  Object.assign(V2.K14, { job_type: "wrong number", urgency: "none", site: "", asset: [] });
  const BASE = Object.fromEntries(CASES.map((c) => [c.id, baseline(c)]));
  const RELEASES = { "Call agent v1 (synthetic)": V1, "Call agent v2 (synthetic)": V2 };
  // ---------- the check summary: the four failure types that matter on a lift call ----------
  function checks(out) {
    const cmp = (f, c) => window.ReleaseScorer.compare(FIELDS.find((x) => x.key === f), c.expected[f], (out[c.id] || {})[f]);
    const r = { missed: [], over: [], job: [], place: [], callback: [] };
    for (const c of CASES) {
      const got = (out[c.id] || {}).urgency;
      if (c.expected.urgency === "emergency" && got !== "emergency") r.missed.push(c.id);
      else if (!cmp("urgency", c).ok) r.over.push(c.id);
      if (!cmp("job_type", c).ok) r.job.push(c.id);
      if ((c.expected.site !== undefined && !cmp("site", c).ok) || (c.expected.asset !== undefined && !cmp("asset", c).ok)) r.place.push(c.id);
      if ((c.expected.callback_name !== undefined && !cmp("callback_name", c).ok) || (c.expected.callback_phone !== undefined && !cmp("callback_phone", c).ok)) r.callback.push(c.id);
    }
    return r;
  }
  function summary() {
    const all = { ...RELEASES, "Keyword baseline (runs live)": BASE };
    const res = Object.entries(all).map(([n, o]) => [n, checks(o)]);
    const row = (label, key, note) => `<tr><td>${label}<div class="note small">${note}</div></td>${res.map(([, r]) => `<td class="mono" style="${r[key].length ? (key === "missed" ? "background:var(--bad-soft);color:var(--bad);font-weight:700" : "color:var(--bad)") : "color:var(--good)"}">${r[key].length}<div class="note small">${r[key].join(", ")}</div></td>`).join("")}</tr>`;
    document.getElementById("mn-sum").innerHTML = `<table><tr><th>Check (${CASES.length} calls)</th>${res.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>
      ${row("Missed emergencies", "missed", "a person is trapped and the job is not logged as an emergency")}
      ${row("Other wrong urgency", "over", "over- or under-triage on non-emergency calls")}
      ${row("Wrong job type", "job", "")}
      ${row("Wrong site or asset", "place", "callout would go to the wrong building or lift")}
      ${row("Missing or wrong callback details", "callback", "name or number to call back")}</table>`;
    document.getElementById("mn-base").textContent = JSON.stringify(BASE, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    summary();
    document.getElementById("mn-reg").innerHTML = `<table><tr><th>Site</th><th>Address</th><th>Assets</th></tr>${SITES.map((s) => `<tr><td><span class="mono">${s.id}</span> ${esc(s.name)}</td><td>${esc(s.addr)}</td><td class="small">${s.assets.map((a) => `<span class="mono">${a[0]}</span> ${esc(a[1])}`).join("<br>")}</td></tr>`).join("")}</table>`;
    window.ReleaseScorer.mount({
      mount: "mn-scorer", slug: "mainteny-service-calls", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b> <span class="pill info">${c.lang.toUpperCase()}</span><div class="mono small" style="margin-top:6px;white-space:pre-wrap">${c.lines.map(esc).join("\n")}</div>`,
      criticalLabel: "Wrong urgency", criticalNote: "Urgency decides whether a technician is sent now; a trapped person logged as anything but an emergency is the worst miss.",
      confusion: { field: "urgency", labels: ["emergency", "same day", "next working day", "scheduled", "none"], note: "Rows are the correct urgency. Anything off the diagonal in the emergency row is a missed emergency." },
    });
  });
})();
