/* Ideal-client lead match test set (demo). An invented agency sets one ideal client profile and watches its
   competitors, its own team and an industry expert. Eighteen invented engagement signals (profile views, post likes
   and comments, new followers, phrase matches) carry hard cases planted on purpose: a recruiter with a buyer title in
   the headline, a competitor's employee, a student with a founder title, Dutch and German job titles, two people who
   changed company last month, odd but real buyer titles, and plain fits and misses. Each signal is marked by hand as
   fit or not fit with the reason. Each matcher release is a set of rules; the rules run on every signal and the
   result is compared with the hand marks. All people, companies and profiles are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s === null || s === undefined ? "(no value)" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // The invented radar owner and its ideal client profile.
  const OWNER = { name: "Morrowtide Studio", staff: "Morrowtide Studio", customers: ["Fennick Goods"], competitors: ["Plenkly", "Draxwell Growth"] };
  const ICP = {
    sentence: "Founders, owners and sales or growth leaders at 10 to 200 person companies in the Netherlands, Belgium or Germany.",
    sizeMin: 10, sizeMax: 200, countries: ["NL", "BE", "DE"],
  };

  // Signals. cur = company on the live profile; cached = company in the radar's stored record (differs only after a
  // recent job change). fit and why are the hand marks.
  const S = [
    { id: "S01", name: "Wessel Brandhorst", src: "Liked a competitor's post", head: "Founder | Wrenfield Socks", cur: ["Wrenfield Socks", 24, "NL"], fit: true, why: "Founder at a 24 person Dutch company", tag: "plain fit" },
    { id: "S02", name: "Katrin Oberfeld", src: "Commented on an industry expert", head: "Head of Growth | Tallowby", cur: ["Tallowby", 60, "DE"], fit: true, why: "Growth leader at a 60 person German company", tag: "plain fit" },
    { id: "S03", name: "Romy Vandersteen", src: "Viewed your profile", head: "Recruiter for e-commerce, ex-Head of Sales | Kestrow Goods", cur: ["Kestrow Goods", 80, "DE"], fit: false, why: "Recruiter; the buyer title is a past role", tag: "recruiter" },
    { id: "S04", name: "Joris Plekkenpol", src: "Liked your colleague's post", head: "Head of Growth | Plenkly", cur: ["Plenkly", 35, "NL"], fit: false, why: "Works at a competitor", tag: "competitor staff" },
    { id: "S05", name: "Lotte Graafsma", src: "Commented on your post", head: "Head of Growth | Morrowtide Studio", cur: ["Morrowtide Studio", 22, "NL"], fit: false, why: "Your own staff", tag: "own staff" },
    { id: "S06", name: "Bas Tuinstra", src: "New follower", head: "Founder | Fennick Goods", cur: ["Fennick Goods", 31, "NL"], fit: false, why: "Already a customer", tag: "existing customer" },
    { id: "S07", name: "Mees Okkerhout", src: "Liked an industry expert's post", head: "Founder at Pebblenook Prints | BBA student, looking for internships", cur: ["Pebblenook Prints", 11, "NL"], fit: false, why: "Student; the company is a study project", tag: "student founder" },
    { id: "S08", name: "Femke Hulshorst", src: "Commented on a competitor's post", head: "Oprichter | Grutterhof Thee", cur: ["Grutterhof Thee", 18, "NL"], fit: true, why: "Oprichter means founder", tag: "non-English title" },
    { id: "S09", name: "Henrik Saalbeck", src: "Posted your phrase", head: "Geschäftsführer | Holzwerk Brannau", cur: ["Holzwerk Brannau", 45, "DE"], fit: true, why: "Geschäftsführer means managing director", tag: "non-English title" },
    { id: "S10", name: "Ilse Verhoeckx", src: "Liked a competitor's post", head: "Commercieel directeur | Vlinderkist", cur: ["Vlinderkist", 90, "BE"], fit: true, why: "Commercieel directeur means commercial director", tag: "non-English title" },
    { id: "S11", name: "Ties Ravelinck", src: "Viewed your profile", head: "Head of Sales | Tarnwick Bikes", cur: ["Tarnwick Bikes", 70, "NL"], cached: ["Quorrafield Systems", 900, "US"], fit: true, why: "Joined a 70 person Dutch company last month", tag: "recent job change" },
    { id: "S12", name: "Nadine Holtkamp", src: "Commented on an industry expert", head: "Head of Growth | Kolvenby Logistics", cur: ["Kolvenby Logistics", 2400, "DE"], cached: ["Sippelhaus Kaffee", 30, "DE"], fit: false, why: "Moved last month to a 2400 person company", tag: "recent job change" },
    { id: "S13", name: "Arjen Moskamp", src: "Liked your colleague's post", head: "Chief Revenue Officer | Mossgate Audio", cur: ["Mossgate Audio", 120, "DE"], fit: true, why: "Owns revenue at a 120 person company", tag: "odd buyer title" },
    { id: "S14", name: "Noor Dapperveld", src: "New follower", head: "Owner | Dapplewood Candles", cur: ["Dapplewood Candles", 14, "BE"], fit: true, why: "Owner of a 14 person Belgian company", tag: "odd buyer title" },
    { id: "S15", name: "Pim Gaasterhof", src: "Liked a post in your market", head: "Art Director | Tallowby", cur: ["Tallowby", 60, "DE"], fit: false, why: "Creative role, not a buyer", tag: "title trap" },
    { id: "S16", name: "Yara Grandvelt", src: "Liked a competitor's post", head: "Founder | Grandvale Retail Group", cur: ["Grandvale Retail Group", 5200, "NL"], fit: false, why: "Company has 5200 staff", tag: "plain miss" },
    { id: "S17", name: "Caleb Pinewright", src: "Commented on a competitor's post", head: "CEO | Pinecrest Outdoor Co", cur: ["Pinecrest Outdoor Co", 40, "US"], fit: false, why: "Outside NL, BE and DE", tag: "plain miss" },
    { id: "S18", name: "Sem Wolterink", src: "Posted your phrase", head: "Co-founder | Lumbrook Labs", cur: ["Lumbrook Labs", 9, "NL"], fit: false, why: "Company has 9 staff, under the floor of 10", tag: "plain miss" },
  ];

  // Title words. Non-English words are a short invented sample list, not a full translation table.
  const TITLES = {
    strict: ["founder", "co-founder", "ceo", "head of sales", "head of growth"],
    named: ["owner", "managing director", "chief revenue officer", "commercial director", "sales director", "vp sales"],
    multi: ["oprichter", "eigenaar", "algemeen directeur", "commercieel directeur", "gründer", "geschäftsführer", "inhaber", "leiter vertrieb", "hoofd verkoop"],
  };
  const LOOSE = /(^|[^a-zäöüß])(director|head|lead|chief)([^a-zäöüß]|$)/;
  const STUDENT = /(student|intern|internship|stagiair|werkstudent)/;
  const RECRUITER = /(recruiter|talent acquisition|werving)/;
  const hasWord = (text, w) => new RegExp("(^|[^a-zäöüß])" + w.replace(/[-]/g, "\\-") + "([^a-zäöüß]|$)").test(text);

  const OPTIONS = {
    lang: [["multi", "English, Dutch and German titles"], ["en", "English titles only"]],
    scope: [["named", "Named buyer titles"], ["strict", "Founder, CEO, head of sales or growth only"], ["loose", "Any director, head, lead or chief"]],
    recruiters: [["block", "Block recruiter headlines"], ["allow", "Do not check"]],
    students: [["headline", "Block if student words appear anywhere"], ["title", "Block only if the job title says student"]],
    competitors: [["block", "Block competitors' staff"], ["allow", "Do not check"]],
    profile: [["current", "Live profile company"], ["cached", "Stored company record"]],
  };
  const LABEL = { lang: "Title languages", scope: "Buyer titles", recruiters: "Recruiters", students: "Students", competitors: "Competitors' staff", profile: "Company data" };
  const RELEASES = {
    "Release 1": { lang: "en", scope: "strict", recruiters: "block", students: "title", competitors: "block", profile: "cached" },
    "Release 2": { lang: "multi", scope: "loose", recruiters: "block", students: "headline", competitors: "allow", profile: "current" },
  };
  const custom = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, OPTIONS[k][0][0]]));

  // The matcher. Returns {fit, reason}.
  function match(s, cfg) {
    const h = s.head.toLowerCase(), title = h.split("|")[0].trim();
    const co = cfg.profile === "cached" && s.cached ? s.cached : s.cur;
    if (co[0] === OWNER.staff) return { fit: false, reason: "own staff" };
    if (OWNER.customers.includes(co[0])) return { fit: false, reason: "existing customer" };
    if (cfg.competitors === "block" && OWNER.competitors.includes(co[0])) return { fit: false, reason: "competitor staff" };
    if (cfg.recruiters === "block" && RECRUITER.test(h)) return { fit: false, reason: "recruiter" };
    if (STUDENT.test(cfg.students === "headline" ? h : title)) return { fit: false, reason: "student" };
    let words = TITLES.strict.slice();
    if (cfg.scope !== "strict") words = words.concat(TITLES.named);
    if (cfg.lang === "multi") words = words.concat(TITLES.multi);
    const titleOk = words.some((w) => hasWord(title, w)) || (cfg.scope === "loose" && LOOSE.test(title));
    if (!titleOk) return { fit: false, reason: "title not a buyer" };
    if (co[1] < ICP.sizeMin || co[1] > ICP.sizeMax) return { fit: false, reason: "size " + co[1] };
    if (!ICP.countries.includes(co[2])) return { fit: false, reason: "country " + co[2] };
    return { fit: true, reason: "matches profile" };
  }

  function evaluate(cfg) {
    const rows = S.map((s) => { const m = match(s, cfg); return { s, m, ok: m.fit === s.fit, kind: m.fit === s.fit ? "ok" : m.fit ? "wrong fit" : "missed buyer" }; });
    const tp = rows.filter((r) => r.m.fit && r.s.fit).length, fp = rows.filter((r) => r.m.fit && !r.s.fit).length, fn = rows.filter((r) => !r.m.fit && r.s.fit).length;
    return { rows, tp, fp, fn, correct: rows.filter((r) => r.ok).length, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null };
  }
  const pct = (x) => (x === null ? "none" : Math.round(x * 100) + "%");

  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function render() {
    $("zlx-tabs").innerHTML = Object.keys(RELEASES).concat(["Custom"]).map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("zlx-custom").style.display = ver === "Custom" ? "" : "none";
    const R = evaluate(cfgOf(ver)), base = evaluate(RELEASES["Release 1"]);
    const list = R.rows.filter((r) => r.m.fit).map((r) => r.s.name);
    $("zlx-stats").innerHTML = [
      ["Signals marked right", `${R.correct}<small> of ${S.length}</small>`],
      ["Wrong fits on the list", `${R.fp}`],
      ["Real buyers left out", `${R.fn}`],
      ["Morning list precision", pct(R.precision) + `<small> recall ${pct(R.recall)}</small>`],
    ].map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    if (ver === "Release 1") $("zlx-reg").textContent = "Release 1 is the baseline for regressions.";
    else {
      const fixed = R.rows.filter((r, i) => r.ok && !base.rows[i].ok).map((r) => r.s.id), broke = R.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.s.id);
      $("zlx-reg").textContent = `Against Release 1: fixed ${fixed.length} (${fixed.join(", ") || "none"}), newly broken ${broke.length} (${broke.join(", ") || "none"}).`;
    }
    $("zlx-list").innerHTML = `<div class="label">Morning list this release would send (${list.length})</div><p class="small" style="margin:0">${list.length ? list.map(esc).join(", ") : "none"}</p>`;
    const tagStats = {};
    R.rows.forEach((r) => { const t = (tagStats[r.s.tag] = tagStats[r.s.tag] || [0, 0]); t[1]++; if (r.ok) t[0]++; });
    $("zlx-tags").innerHTML = `<div class="label">Pass rate by planted case</div>` + Object.entries(tagStats).map(([t, [a, n]]) => `<div class="row small" style="justify-content:space-between;margin:3px 0"><span>${esc(t)}</span><span class="pill ${a === n ? "good" : "bad"}">${a} of ${n}</span></div>`).join("");
    const rows = R.rows.filter((r) => !onlyBad || !r.ok);
    $("zlx-table").innerHTML = rows.length ? `<table><thead><tr><th>Signal</th><th>Person and headline</th><th>Company</th><th>Hand mark</th><th>${esc(ver)}</th></tr></thead><tbody>${rows.map((r) => {
      const co = r.s.cur, ca = r.s.cached;
      return `<tr><td class="small">${r.s.id}<br><span class="note">${esc(r.s.src)}</span></td><td><b>${esc(r.s.name)}</b><br><span class="small">${esc(r.s.head)}</span><br><span class="pill info">${esc(r.s.tag)}</span></td>
        <td class="small">${esc(co[0])}, ${co[1]} staff, ${co[2]}${ca ? `<br><span class="note">stored record: ${esc(ca[0])}, ${ca[1]} staff, ${ca[2]}</span>` : ""}</td>
        <td class="small"><span class="pill ${r.s.fit ? "good" : "warn"}">${r.s.fit ? "fit" : "not fit"}</span><br>${esc(r.s.why)}</td>
        <td class="small"><span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? (r.m.fit ? "fit" : "not fit") : r.kind}</span><br>${esc(r.m.reason)}</td></tr>`;
    }).join("")}</tbody></table>` : '<p class="note" style="padding:12px">Every signal matches its hand mark for this release.</p>';
  }

  function renderStatic() {
    $("zlx-icp").innerHTML = `<div class="label">Ideal client, set once</div><p class="small" style="margin:0 0 6px">${esc(ICP.sentence)}</p><p class="small" style="margin:0">Never gets through: recruiters, students, ${esc(OWNER.staff)} staff, customers (${esc(OWNER.customers.join(", "))}), competitors' staff (${esc(OWNER.competitors.join(", "))}).</p><p class="note" style="margin:8px 0 0">An invented agency and invented profile.</p>`;
    $("zlx-custom").innerHTML = `<div class="label">Build your own matcher rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="zlx-c-${k}" style="max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!$("zlx-tabs")) return;
    renderStatic();
    $("zlx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("zlx-filter").onchange = () => { onlyBad = $("zlx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("zlx-c-" + k).onchange = () => { custom[k] = $("zlx-c-" + k).value; render(); }));
    render();
  });
})();
