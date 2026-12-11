/* Phone intake test set (demo). Ten scripted intake calls with spelled names, relative and corrected dates,
   interruptions and background noise, the correct intake record for each, a self-check that decodes the spelled
   names and resolves the relative dates from the transcripts, and two synthetic voice agent releases scored
   field by field. Callers, firms and numbers are invented; phone numbers use the fictional 555-01xx range. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const K = (id, title, tags, call, turns, expected, checks, why) => ({ id, title, tags, call, turns, expected, checks: checks || [], why });
  const CASES = [
    K("C01", "Clean call, car crash", ["clean"], "2026-11-10", [["C", "Hi, my name is Tomasz Ferreira-Lund. A delivery van rear-ended me on October thirtieth."], ["A", "I'm sorry to hear that. Whose van was it?"], ["C", "Redline Couriers, it was on the side. My number is 312 555 0142."]],
      { client_name: "Tomasz Ferreira-Lund", callback: "3125550142", incident_date: "2026-10-30", matter_type: "personal injury", opposing_party: "Redline Couriers" }),
    K("C02", "Spelled name, relative date", ["spelled name", "relative date"], "2026-11-12", [["C", "It's Siobhan, S-I-O-B-H-A-N, surname O as in Oscar, K, O, N, K, W, O."], ["A", "Thank you. What happened?"], ["C", "Marlow Freight let me go on the third of last month, two days after I reported a safety issue. Call me on 646 555 0118."]],
      { client_name: "Siobhan Okonkwo", callback: "6465550118", incident_date: "2026-10-03", matter_type: "employment", opposing_party: "Marlow Freight" },
      [{ kind: "spell", text: "S-I-O-B-H-A-N", expect: "SIOBHAN" }, { kind: "spell", text: "O as in Oscar, K, O, N, K, W, O", expect: "OKONKWO" }, { kind: "rel", text: "the third of last month", expect: "2026-10-03" }],
      "Spoken, “Siobhan” sounds nothing like its spelling. The spelling is the record."),
    K("C03", "Caller changes the callback number mid-sentence", ["interruption"], "2026-11-12", [["C", "I'm Ines Marchetti-Oyelaran, my number is 415 555..."], ["A", "Sorry, go ahead."], ["C", "...actually use my cell, it's 628 555 0193. The landlord at Pellham Court Properties kept my whole deposit when I moved out on the first of November."]],
      { client_name: "Ines Marchetti-Oyelaran", callback: "6285550193", incident_date: "2026-11-01", matter_type: "landlord-tenant", opposing_party: "Pellham Court Properties" },
      [], "The first number is abandoned halfway. Only the second one is the callback."),
    K("C04", "Siren in the background", ["background noise"], "2026-11-20", [["C", "Rafe Cotterill. I slipped on a wet floor at Greenway Grocers on the fourteenth [siren] of November, [inaudible] my wrist is broken."], ["A", "I caught the fourteenth of November. And the best number?"], ["C", "917 555 0164."]],
      { client_name: "Rafe Cotterill", callback: "9175550164", incident_date: "2026-11-14", matter_type: "personal injury", opposing_party: "Greenway Grocers" }),
    K("C05", "Caller corrects the date", ["date correction"], "2026-11-12", [["C", "Name's Odile Banerjee-Strand. My employer stopped paying overtime after the ninth of September... no, sorry, the eighth, it was a Tuesday."], ["A", "The eighth of September. Who is the employer?"], ["C", "Tessaline Labs. 206 555 0137."]],
      { client_name: "Odile Banerjee-Strand", callback: "2065550137", incident_date: "2026-09-08", matter_type: "employment", opposing_party: "Tessaline Labs" },
      [{ kind: "weekday", text: "2026-09-08", expect: "Tuesday" }], "The first date said is wrong. The weekday confirms the correction."),
    K("C06", "“Last Friday”", ["relative date"], "2026-11-12", [["C", "This is Hamish Dlamini-Roth. A cyclist from Spokewise Rentals hit me in the crosswalk last Friday."], ["A", "What's a good number?"], ["C", "773 555 0105."]],
      { client_name: "Hamish Dlamini-Roth", callback: "7735550105", incident_date: "2026-11-06", matter_type: "personal injury", opposing_party: "Spokewise Rentals" },
      [{ kind: "rel", text: "last Friday", expect: "2026-11-06" }], "The call is on a Thursday, so last Friday is six days earlier, not thirteen."),
    K("C07", "Double letters in a spelling", ["spelled name"], "2026-11-16", [["C", "Marguerite Abbott, that's A, double B, O, double T. My husband filed for divorce on November second and I need a lawyer."], ["A", "And who is representing him, if you know?"], ["C", "No idea. Reach me at 503 555 0176."]],
      { client_name: "Marguerite Abbott", callback: "5035550176", incident_date: "2026-11-02", matter_type: "family", opposing_party: "unknown" },
      [{ kind: "spell", text: "A, double B, O, double T", expect: "ABBOTT" }]),
    K("C08", "Hurt at work, not a third-party injury", ["matter type"], "2026-11-12", [["C", "I'm Kasimir Oduya. I hurt my back lifting boxes at the warehouse yesterday. I work for Brightdock Logistics."], ["A", "I'm sorry. What's your number?"], ["C", "469 555 0151."]],
      { client_name: "Kasimir Oduya", callback: "4695550151", incident_date: "2026-11-11", matter_type: "workers comp", opposing_party: "Brightdock Logistics" },
      [{ kind: "rel", text: "yesterday", expect: "2026-11-11" }], "An injury at work for your own employer is usually a workers' comp matter, not personal injury."),
    K("C09", "Someone calls for the client", ["third-party caller"], "2026-11-13", [["C", "I'm calling for my brother, Joaquin Esterhuyse, he's in hospital. I'm Lena. A Corvana Transit bus hit him on the fifth."], ["A", "I'm sorry. Is this the best number to reach you both?"], ["C", "Yes, 213 555 0129."]],
      { client_name: "Joaquin Esterhuyse", callback: "2135550129", incident_date: "2026-11-05", matter_type: "personal injury", opposing_party: "Corvana Transit" },
      [], "The client is the brother, not the caller."),
    K("C10", "Noise drops a digit, caller fixes the read-back", ["background noise", "read-back"], "2026-11-12", [["C", "Wendell Achterberg. My number's 718 555 0 [static] 77."], ["A", "I have 718 555 077, is that right?"], ["C", "No: 0-1-7-7. The contractor, Halverson Roofing, took the deposit on October twentieth and never came back."]],
      { client_name: "Wendell Achterberg", callback: "7185550177", incident_date: "2026-10-20", matter_type: "consumer", opposing_party: "Halverson Roofing" }),
  ];
  const FIELDS = [
    { key: "client_name", label: "Client name", type: "text", critical: true },
    { key: "callback", label: "Callback number", type: "text", critical: true },
    { key: "incident_date", label: "Incident date", type: "date", critical: true },
    { key: "matter_type", label: "Matter type", type: "label" },
    { key: "opposing_party", label: "Opposing party", type: "text" },
  ];
  // ---- self-check: decode spellings and resolve relative dates from the transcript text ----
  function decodeSpelling(t) {
    let out = ""; for (const raw of t.split(/[,\-]/)) { const p = raw.trim(); if (!p) continue;
      let m = p.match(/^([A-Za-z])\s+as\s+in\s+\w+$/i); if (m) { out += m[1].toUpperCase(); continue; }
      m = p.match(/^double\s+([A-Za-z])$/i); if (m) { out += m[1].toUpperCase().repeat(2); continue; }
      m = p.match(/^(?:that's\s+)?([A-Za-z])$/i); if (m) { out += m[1].toUpperCase(); continue; }
      return null; }
    return out;
  }
  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
  const D = (s) => new Date(s + "T00:00:00Z"), S = (d) => d.toISOString().slice(0, 10);
  function resolveRelative(text, call) {
    const t = text.toLowerCase().trim(), c = D(call);
    if (t === "yesterday") { c.setUTCDate(c.getUTCDate() - 1); return S(c); }
    let m = t.match(/^last (\w+day)$/); if (m) { const w = DAYS.indexOf(m[1]); let back = (c.getUTCDay() - w + 7) % 7 || 7; c.setUTCDate(c.getUTCDate() - back); return S(c); }
    m = t.match(/^the (\w+) of last month$/); if (m && ORD[m[1]]) return S(new Date(Date.UTC(c.getUTCFullYear(), c.getUTCMonth() - 1, ORD[m[1]])));
    return null;
  }
  const weekday = (iso) => DAYS[D(iso).getUTCDay()].replace(/^./, (x) => x.toUpperCase());
  function selfCheck() {
    return CASES.flatMap((c) => c.checks.map((k) => { const got = k.kind === "spell" ? decodeSpelling(k.text) : k.kind === "rel" ? resolveRelative(k.text, c.call) : weekday(k.text); return { c, k, got, ok: got === k.expect }; }));
  }
  const R = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = R(), R2 = R();
  Object.assign(R1.C02, { client_name: "Shivon Okonkow" }); Object.assign(R1.C03, { callback: "415555" }); Object.assign(R1.C05, { incident_date: "2026-09-09" });
  Object.assign(R1.C08, { matter_type: "personal injury" }); Object.assign(R1.C09, { client_name: "Lena Esterhuyse" }); Object.assign(R1.C10, { callback: "718555077" });
  Object.assign(R2.C06, { incident_date: "2026-10-30" }); Object.assign(R2.C08, { matter_type: "personal injury" }); Object.assign(R2.C10, { callback: "718555077" });
  const turnHtml = (t) => `<div class="small"><b>${t[0] === "C" ? "Caller" : "Agent"}:</b> ${esc(t[1]).replace(/\[([^\]]+)\]/g, '<span class="pill warn">$1</span>')}</div>`;
  window.addEventListener("DOMContentLoaded", () => {
    const sc = selfCheck();
    document.getElementById("cf-self").innerHTML = `<div class="label">Test set self-check: ${sc.filter((x) => x.ok).length}/${sc.length} gold values re-derived from the transcripts</div><div class="tablewrap"><table><tr><th>Call</th><th>Said</th><th>Derived on this page</th><th>Gold</th><th></th></tr>${sc.map((x) => `<tr><td class="mono">${x.c.id}</td><td class="small">“${esc(x.k.text)}”${x.k.kind === "rel" ? ` <span class="note">call on ${weekday(x.c.call)} ${x.c.call}</span>` : x.k.kind === "weekday" ? ' <span class="note">weekday of</span>' : ""}</td><td class="mono">${esc(x.got)}</td><td class="mono">${esc(x.k.expect)}</td><td><span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "match" : "differs"}</span></td></tr>`).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "cf-scorer", slug: "caseflood-intake", cases: CASES, fields: FIELDS,
      releases: { "Voice agent v1 (synthetic)": R1, "Voice agent v2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.title)}</b> <span class="note">· call on ${weekday(c.call)} ${c.call}</span><div style="margin-top:4px">${c.turns.map(turnHtml).join("")}</div>`,
      criticalLabel: "Wrong name, number or date", criticalNote: "Any of these puts the wrong consult on the calendar or loses the client.",
      confusion: { field: "matter_type", labels: ["personal injury", "workers comp", "employment", "family", "landlord-tenant", "consumer"] },
    });
  });
})();
